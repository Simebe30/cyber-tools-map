import { t } from "../i18n.js";
import { search } from "../search.js";
import { subKey } from "./tree.js";
import { countActive } from "./filters.js";

/**
 * Header controls (top-right of the header): language switch and theme toggle.
 * The rest of the interactive controls live in the toolbar below the header.
 */
export function renderHeaderControls(store) {
  const { locale, locales, theme, view } = store.get();

  const el = document.createElement("div");
  el.className = "header-controls";
  el.innerHTML = `
    <div class="segmented view-toggle" role="group" aria-label="${t(locale, "view.toggle")}">
      <button type="button" class="segmented__btn" data-view="map"
              aria-pressed="${view === "map"}">${t(locale, "view.map")}</button>
      <button type="button" class="segmented__btn" data-view="tree"
              aria-pressed="${view === "tree"}">${t(locale, "view.tree")}</button>
    </div>
    <div class="segmented" role="group" aria-label="${t(locale, "controls.language")}">
      ${locales
        .map(
          (loc) =>
            `<button type="button" class="segmented__btn" data-locale="${loc}"
                     aria-pressed="${loc === locale}">${loc.toUpperCase()}</button>`,
        )
        .join("")}
    </div>
    <button type="button" class="icon-btn" data-theme-toggle
            aria-label="${t(locale, theme === "dark" ? "controls.toLight" : "controls.toDark")}">
      <svg class="icon"><use href="#icon-${theme === "dark" ? "sun" : "moon"}"></use></svg>
    </button>`;

  el.querySelectorAll("[data-view]").forEach((btn) =>
    btn.addEventListener("click", () => store.set({ view: btn.dataset.view })),
  );
  el.querySelectorAll("[data-locale]").forEach((btn) =>
    btn.addEventListener("click", () => store.set({ locale: btn.dataset.locale })),
  );
  el.querySelector("[data-theme-toggle]").addEventListener("click", () =>
    store.set({ theme: theme === "dark" ? "light" : "dark" }),
  );
  return el;
}

/**
 * Toolbar: search box (with live results dropdown), the Filters toggle button,
 * and the two segmented view controls (open/close all, single/multi).
 */
export function renderToolbar(store, data) {
  const { locale, branchMode, query, filters, filtersOpen } = store.get();

  const q = query.trim();
  const tools = q ? search(data.index, query).slice(0, 10) : [];
  const subcats = q ? searchSubcats(data, q, locale) : [];
  const active = countActive(filters);

  const el = document.createElement("div");
  el.className = "toolbar";
  el.innerHTML = `
    <div class="search-wrap">
      <svg class="search-icon" aria-hidden="true"><use href="#icon-search"></use></svg>
      <input class="field search" type="search"
             value="${escapeAttr(query)}"
             placeholder="${t(locale, "app.searchPlaceholder")}"
             aria-label="${t(locale, "app.searchLabel")}"
             autocomplete="off" role="combobox"
             aria-expanded="${q ? "true" : "false"}" />
      ${q ? renderResults(subcats, tools, locale, data) : ""}
    </div>

    <button type="button" class="filters-btn${filtersOpen ? " filters-btn--open" : ""}"
            data-filters-toggle aria-expanded="${filtersOpen ? "true" : "false"}">
      <svg class="icon"><use href="#icon-filter"></use></svg>
      <span>${t(locale, "filter.title")}</span>
      ${active ? `<span class="filters-btn__badge">${active}</span>` : ""}
      <svg class="icon filters-btn__chev" viewBox="0 0 14 14" fill="none"
           stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 5 L7 9 L11 5"/></svg>
    </button>

    <div class="toolbar__views">
      <div class="segmented" role="group" aria-label="${t(locale, "controls.treeActions")}">
        <button type="button" class="segmented__btn" data-tree="expand">${t(locale, "controls.expandAll")}</button>
        <button type="button" class="segmented__btn" data-tree="collapse">${t(locale, "controls.collapseAll")}</button>
      </div>
      <div class="segmented" role="group" aria-label="${t(locale, "controls.branchMode")}">
        <button type="button" class="segmented__btn" data-branch="single"
                aria-pressed="${branchMode === "single"}">${t(locale, "controls.branchSingle")}</button>
        <button type="button" class="segmented__btn" data-branch="multi"
                aria-pressed="${branchMode === "multi"}">${t(locale, "controls.branchMulti")}</button>
      </div>
    </div>`;

  el.querySelector(".search").addEventListener("input", (e) =>
    store.set({ query: e.target.value }),
  );
  el.querySelectorAll("[data-result-id]").forEach((btn) =>
    btn.addEventListener("click", () => selectResult(store, data, btn.dataset.resultId)),
  );
  el.querySelectorAll("[data-result-sub]").forEach((btn) =>
    btn.addEventListener("click", () =>
      selectSubcat(store, btn.dataset.resultCat, btn.dataset.resultSub),
    ),
  );
  el.querySelector("[data-filters-toggle]").addEventListener("click", () =>
    store.set({ filtersOpen: !filtersOpen }),
  );
  el.querySelectorAll("[data-tree]").forEach((btn) =>
    btn.addEventListener("click", () => setAll(store, data, btn.dataset.tree === "expand")),
  );
  el.querySelectorAll("[data-branch]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const mode = btn.dataset.branch;
      const patch = { branchMode: mode };
      if (mode === "single") {
        patch.openCategories = new Set([...store.get().openCategories].slice(0, 1));
      }
      store.set(patch);
    }),
  );

  return el;
}

/* ---- search dropdown ---- */

function renderResults(subcats, tools, locale, data) {
  if (!subcats.length && !tools.length) {
    return `<div class="results-pop"><p class="results__count">${t(
      locale,
      "app.searchNoResults",
    )}</p></div>`;
  }

  const subSection = subcats.length
    ? `<p class="results__group">${t(locale, "app.searchGroupSubcats")}</p>
       ${subcats
         .map((s) => {
           const accent = data.taxonomy.zones[s.zone].accent;
           return `<button type="button" class="results__item" role="option"
                     data-result-sub="${s.subId}" data-result-cat="${s.catId}">
             <span class="results__row">
               <span class="results__dot" style="background:${accent}"></span>
               <span class="results__name">${escapeHtml(s.label)}</span>
               <span class="results__badge">${s.count}</span>
             </span>
           </button>`;
         })
         .join("")}`
    : "";

  const toolSection = tools.length
    ? `<p class="results__group">${t(locale, "app.searchGroupTools")}</p>
       ${tools
         .map(
           (tool) => `<button type="button" class="results__item" role="option" data-result-id="${tool.id}">
             <span class="results__path">${escapeHtml(
               t(locale, `category.${tool.category}`),
             )} › ${escapeHtml(t(locale, `subcategory.${tool.subcategory}`))}</span>
             <span class="results__name">${escapeHtml(tool.name)}</span>
             <span class="results__snip">${escapeHtml(
               truncate(tool.i18n[locale]?.summary ?? "", 90),
             )}</span>
           </button>`,
         )
         .join("")}`
    : "";

  return `<div class="results-pop" role="listbox">${subSection}${toolSection}</div>`;
}

function searchSubcats(data, query, locale) {
  const needle = normalize(query);
  const out = [];
  for (const cat of data.taxonomy.categories) {
    for (const sub of cat.subcategories ?? []) {
      const label = t(locale, `subcategory.${sub.id}`);
      if (normalize(label).includes(needle)) {
        out.push({
          catId: cat.id,
          subId: sub.id,
          label,
          zone: cat.zone,
          count: (data.toolsBySub.get(subKey(cat.id, sub.id)) ?? []).length,
        });
      }
    }
  }
  return out.slice(0, 6);
}

function selectResult(store, data, id) {
  const tool = data.toolsById.get(id);
  if (!tool) return;
  const { branchMode, openCategories, openSubcategories } = store.get();
  const openCats =
    branchMode === "single"
      ? new Set([tool.category])
      : new Set(openCategories).add(tool.category);
  const openSubs = new Set(openSubcategories).add(subKey(tool.category, tool.subcategory));
  store.set({
    selectedToolId: id,
    openCategories: openCats,
    openSubcategories: openSubs,
    query: "",
  });
}

function selectSubcat(store, catId, subId) {
  const { branchMode, openCategories, openSubcategories } = store.get();
  const openCats =
    branchMode === "single" ? new Set([catId]) : new Set(openCategories).add(catId);
  const openSubs = new Set(openSubcategories).add(subKey(catId, subId));
  store.set({ openCategories: openCats, openSubcategories: openSubs, query: "" });
}

/** Open or close every branch at once (leaves the single/multi mode untouched). */
function setAll(store, data, open) {
  if (!open) {
    store.set({ openCategories: new Set(), openSubcategories: new Set() });
    return;
  }
  const openCats = new Set();
  const openSubs = new Set();
  for (const cat of data.taxonomy.categories) {
    openCats.add(cat.id);
    for (const sub of cat.subcategories ?? []) openSubs.add(subKey(cat.id, sub.id));
  }
  store.set({ openCategories: openCats, openSubcategories: openSubs });
}

const truncate = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const escapeAttr = (s) => s.replace(/"/g, "&quot;");
const escapeHtml = (s) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const normalize = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
