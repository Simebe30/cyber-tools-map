import { t } from "../i18n.js";
import { search } from "../search.js";
import { subKey } from "./tree.js";

/**
 * Header controls: search box with a live results dropdown, language switch,
 * branch mode and theme toggle.
 *
 * The search reads the same query from the store that the input writes, and
 * resolves it against the precomputed index. Picking a result reveals the tool
 * in the tree (opens its category and subcategory), selects it so the panel
 * shows its card, and clears the query to close the dropdown.
 */
export function renderControls(store, data) {
  const { locale, locales, theme, branchMode, query } = store.get();

  const q = query.trim();
  const results = q ? search(data.index, query).slice(0, 12) : [];

  const el = document.createElement("div");
  el.className = "controls";
  el.innerHTML = `
    <div class="search-wrap">
      <input class="field search" type="search"
             value="${escapeAttr(query)}"
             placeholder="${t(locale, "app.searchPlaceholder")}"
             aria-label="${t(locale, "app.searchLabel")}"
             autocomplete="off" role="combobox"
             aria-expanded="${q ? "true" : "false"}" />
      ${q ? renderResults(results, locale) : ""}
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
    <div class="segmented" role="group" aria-label="${t(locale, "controls.branchMode")}">
      <button type="button" class="segmented__btn" data-branch="single"
              aria-pressed="${branchMode === "single"}">${t(locale, "controls.branchSingle")}</button>
      <button type="button" class="segmented__btn" data-branch="multi"
              aria-pressed="${branchMode === "multi"}">${t(locale, "controls.branchMulti")}</button>
    </div>
    <div class="segmented" role="group" aria-label="${t(locale, "controls.treeActions")}">
      <button type="button" class="segmented__btn" data-tree="expand">${t(locale, "controls.expandAll")}</button>
      <button type="button" class="segmented__btn" data-tree="collapse">${t(locale, "controls.collapseAll")}</button>
    </div>
    <button type="button" class="icon-btn" data-theme-toggle
            aria-label="${t(locale, theme === "dark" ? "controls.toLight" : "controls.toDark")}">
      <svg class="icon"><use href="#icon-${theme === "dark" ? "sun" : "moon"}"></use></svg>
    </button>`;

  el.querySelector(".search").addEventListener("input", (e) =>
    store.set({ query: e.target.value }),
  );
  el.querySelectorAll("[data-result-id]").forEach((btn) =>
    btn.addEventListener("click", () => selectResult(store, data, btn.dataset.resultId)),
  );
  el.querySelectorAll("[data-locale]").forEach((btn) =>
    btn.addEventListener("click", () => store.set({ locale: btn.dataset.locale })),
  );
  el.querySelectorAll("[data-branch]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const mode = btn.dataset.branch;
      const patch = { branchMode: mode };
      // Switching to "single" takes effect immediately: keep at most one
      // category open instead of waiting for the next category click.
      if (mode === "single") {
        patch.openCategories = new Set([...store.get().openCategories].slice(0, 1));
      }
      store.set(patch);
    }),
  );
  el.querySelectorAll("[data-tree]").forEach((btn) =>
    btn.addEventListener("click", () => setAll(store, data, btn.dataset.tree === "expand")),
  );
  el.querySelector("[data-theme-toggle]").addEventListener("click", () =>
    store.set({ theme: theme === "dark" ? "light" : "dark" }),
  );

  return el;
}

/** The dropdown: one clickable row per match, or an empty-state line. */
function renderResults(results, locale) {
  if (!results.length) {
    return `<div class="results-pop"><p class="results__count">${t(
      locale,
      "app.searchNoResults",
    )}</p></div>`;
  }
  return `<ul class="results-pop results" role="listbox">
    ${results
      .map(
        (tool) => `<li role="option">
          <button type="button" class="results__item" data-result-id="${tool.id}">
            <span class="results__path">${escapeHtml(
              t(locale, `category.${tool.category}`),
            )} › ${escapeHtml(t(locale, `subcategory.${tool.subcategory}`))}</span>
            <span class="results__name">${escapeHtml(tool.name)}</span>
            <span class="results__snip">${escapeHtml(
              truncate(tool.i18n[locale]?.summary ?? "", 90),
            )}</span>
          </button>
        </li>`,
      )
      .join("")}
  </ul>`;
}

/**
 * Open or close every branch at once. Expanding opens all categories and
 * subcategories; collapsing clears them. The single/multi mode is left
 * untouched — it only governs what a click on a category head does next.
 */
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

/** Reveal the chosen tool in the tree, select it and close the dropdown. */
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

const truncate = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const escapeAttr = (s) => s.replace(/"/g, "&quot;");
const escapeHtml = (s) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
