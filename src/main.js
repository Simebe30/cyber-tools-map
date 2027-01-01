/**
 * Application bootstrap.
 *
 * Flow: load the data files and locales, precompute the lookups the views need,
 * create the single state store, mount the three views, and re-render whenever
 * the state changes. Nothing here holds DOM state of its own — the DOM is always
 * a pure function of the store.
 */
import { createStore } from "./state.js";
import { loadLocales, t } from "./i18n.js";
import { buildIndex } from "./search.js";
import { buildGlossaryMatcher } from "./glossary.js";
import { renderHeaderControls, renderToolbar } from "./views/controls.js";
import { renderFilters, renderLegend } from "./views/filters.js";
import { renderMap } from "./views/map.js";
import { renderTree, subKey } from "./views/tree.js";
import { renderPanel } from "./views/panel.js";

const LOCALES = ["es", "en"];
const DEFAULT_LOCALE = "es";

async function boot() {
  // Fetch everything in parallel. The glossary is optional: if the file is
  // missing or fails, we fall back to an empty list so the app still works.
  const [taxonomy, tools, glossaryTerms, howto] = await Promise.all([
    fetch("data/taxonomy.json").then((r) => r.json()),
    fetch("data/tools.json").then((r) => r.json()),
    fetch("data/glossary.json").then((r) => (r.ok ? r.json() : [])).catch(() => []),
    // Optional "how it works" steps per subcategory; empty object if absent.
    fetch("data/howto.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
    loadLocales(LOCALES), // resolves to undefined; only its side effect matters
  ]);

  // --- Derived lookups, computed once so the views never scan the arrays ---

  // Fast "id -> tool" access for the detail panel and related links.
  const toolsById = new Map(tools.map((tl) => [tl.id, tl]));

  // Group tools under "category/subcategory" so the tree can list each branch.
  const toolsBySub = new Map();
  for (const tl of tools) {
    const key = subKey(tl.category, tl.subcategory);
    if (!toolsBySub.has(key)) toolsBySub.set(key, []);
    toolsBySub.get(key).push(tl);
  }

  // Which zone (offensive / defensive / cross-cutting) each category belongs to.
  const zoneByCategory = new Map(
    taxonomy.categories.map((c) => [c.id, c.zone]),
  );

  // Everything the views read, bundled so we pass one object around.
  const data = {
    taxonomy,
    toolsById,
    toolsBySub,
    howto,
    glossary: buildGlossaryMatcher(glossaryTerms),
    // The search index also includes the localized category/subcategory labels,
    // so searching "geolocalización" finds the tools under that subcategory.
    index: buildIndex(tools, LOCALES, (tool, loc) => [
      t(loc, `category.${tool.category}`),
      t(loc, `subcategory.${tool.subcategory}`),
    ]),
    zoneOf: (categoryId) => zoneByCategory.get(categoryId),
  };

  // Single source of truth. Views read it; interactions dispatch changes to it.
  const store = createStore({
    locale: DEFAULT_LOCALE,
    locales: LOCALES,
    theme: "dark",
    view: "map", // "map" (hub overview) or "tree" (accordion); mobile forces tree via CSS
    mapCategory: null, // map drill-down: selected category (level 1)
    mapSubcategory: null, // map drill-down: selected subcategory (level 2)
    branchMode: "single", // "single" = opening a category closes the others
    mapFocus: false, // focus mode: show only the search + an enlarged map
    query: "",
    filtersOpen: false, // whether the filter panel is expanded
    filters: {
      license: new Set(),
      platform: new Set(),
      level: new Set(),
      zone: new Set(),
      github: false,
      flagship: false,
    },
    openCategories: new Set(),
    openSubcategories: new Set(),
    selectedToolId: null,
  });

  const mounts = {
    controls: document.getElementById("controls"),
    toolbar: document.getElementById("toolbar"),
    filters: document.getElementById("filters"),
    legend: document.getElementById("legend"),
    map: document.getElementById("map"),
    tree: document.getElementById("tree"),
    panel: document.getElementById("panel"),
  };

  // Re-render on every state change, and keep <html> in sync for theme/lang
  // (CSS and screen readers read those attributes).
  store.subscribe((state) => {
    document.documentElement.dataset.theme = state.theme;
    document.documentElement.dataset.view = state.view;
    document.documentElement.dataset.focus = state.mapFocus && state.view === "map" ? "on" : "off";
    document.documentElement.lang = state.locale;
    render(store, data, mounts);
  });

  // Leave focus mode with Escape; on mobile, also close the ficha sheet.
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (store.get().mapFocus) store.set({ mapFocus: false });
    else if (store.get().selectedToolId) store.set({ selectedToolId: null });
  });

  // Mobile ficha sheet: tapping the dimmed backdrop (the #panel itself, not the
  // card inside it) closes the ficha.
  mounts.panel.addEventListener("click", (e) => {
    if (e.target === mounts.panel) store.set({ selectedToolId: null });
  });

  render(store, data, mounts); // first paint
  document.documentElement.dataset.theme = "dark";
  document.documentElement.dataset.view = store.get().view;
  document.documentElement.dataset.focus = "off";
}

/** Rebuilds the three views from the current state. */
function render(store, data, mounts) {
  const { locale } = store.get();

  // Every render rebuilds the controls from scratch, which would drop focus
  // from the search box after each keystroke. Remember whether it was focused
  // (and the caret) so we can restore it once the new input is mounted.
  const active = document.activeElement;
  const searchWasFocused = active?.classList?.contains("search");
  const caret = searchWasFocused ? active.selectionStart : null;

  // Fill the static text nodes in index.html (subtitle, disclaimer) for the
  // active language.
  for (const node of document.querySelectorAll("[data-i18n]")) {
    node.textContent = t(locale, node.dataset.i18n);
  }

  replace(mounts.controls, renderHeaderControls(store));
  replace(mounts.toolbar, renderToolbar(store, data));
  replace(mounts.filters, renderFilters(store, data));
  replace(mounts.legend, renderLegend(store, data));
  replace(mounts.map, renderMap(store, data));
  replace(mounts.tree, renderTree(store, data));
  replace(mounts.panel, renderPanel(store, data));

  if (searchWasFocused) {
    const input = mounts.toolbar.querySelector(".search");
    if (input) {
      input.focus();
      // type="search" rejects setSelectionRange in some browsers; ignore then.
      try {
        const pos = caret ?? input.value.length;
        input.setSelectionRange(pos, pos);
      } catch {}
    }
  }
}

/** Swap a mount point's single child without losing the container element. */
function replace(mount, node) {
  mount.replaceChildren(node);
}

// Glossary tooltips: hover and keyboard focus are handled purely in CSS, but
// touch screens have no hover, so a tap must "pin" the tooltip open. One
// delegated listener covers every term, even after the panel re-renders:
// tapping a term toggles it; tapping anywhere else closes any open one.
document.addEventListener("click", (e) => {
  const term = e.target.closest(".term");
  document.querySelectorAll(".term.open").forEach((t) => {
    if (t !== term) t.classList.remove("open");
  });
  if (term) term.classList.toggle("open");
});

// If the data files cannot be loaded (e.g. opened as a file:// page instead of
// through a local server), show a clear message instead of a blank screen.
boot().catch((err) => {
  console.error(err);
  document.getElementById("tree").textContent =
    "No se pudieron cargar los datos. Sirve el proyecto con un servidor local.";
});
