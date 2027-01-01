import { t } from "../i18n.js";

/**
 * Filtering. The filter panel (renderFilters) is toggled from the toolbar and
 * only rendered when open. The legend row (renderLegend) always shows the
 * licence colour key and, when filters are active, the active filters as
 * removable chips. Filters combine AND across groups, OR within a group.
 */

const PAID = "#D6409F"; // magenta — distinct from the zone colours
const FACETS = [
  { key: "license", values: ["free", "freemium", "paid"], dots: { free: "#2BBE8E", freemium: "#E0952B", paid: PAID } },
  { key: "platform", values: ["cli", "web", "desktop", "mobile", "browser"] },
  { key: "level", values: ["beginner", "intermediate", "advanced"] },
  { key: "zone", values: ["offensive", "defensive", "transversal"], zoneDots: true },
];

export function matchesFilters(tool, f, zoneOf) {
  if (f.license.size && !f.license.has(tool.license)) return false;
  if (f.platform.size && !tool.platforms.some((p) => f.platform.has(p))) return false;
  if (f.level.size && !f.level.has(tool.level)) return false;
  if (f.zone.size && !f.zone.has(zoneOf(tool.category))) return false;
  if (f.github && !tool.github) return false;
  if (f.flagship && !tool.flagship) return false;
  return true;
}

export function anyActive(f) {
  return (
    f.license.size || f.platform.size || f.level.size || f.zone.size || f.github || f.flagship
  );
}

/** Number of individual filter values currently selected (for the toolbar badge). */
export function countActive(f) {
  return (
    f.license.size +
    f.platform.size +
    f.level.size +
    f.zone.size +
    (f.github ? 1 : 0) +
    (f.flagship ? 1 : 0)
  );
}

/** The collapsible filter panel. Empty (hidden) unless filtersOpen is true. */
export function renderFilters(store, data) {
  const { locale, filters, filtersOpen } = store.get();
  if (!filtersOpen) return document.createElement("div");

  const allTools = [...data.toolsById.values()];
  const total = allTools.length;
  const shown = allTools.filter((tl) => matchesFilters(tl, filters, data.zoneOf)).length;

  const chip = (label, on, attrs, dot) =>
    `<button type="button" class="fchip${on ? " fchip--on" : ""}" ${attrs}>` +
    `${dot ? `<span class="fchip__dot" style="background:${dot}"></span>` : ""}${label}</button>`;

  const facetRows = FACETS.map((facet) => {
    const activeSet = filters[facet.key];
    const chips = facet.values
      .map((v) => {
        const dot = facet.zoneDots ? data.taxonomy.zones[v].accent : facet.dots?.[v];
        return chip(
          t(locale, `${facet.key}.${v}`),
          activeSet.has(v),
          `data-facet="${facet.key}" data-value="${v}"`,
          dot,
        );
      })
      .join("");
    return `<div class="fgroup"><span class="fgroup__label">${t(locale, `filter.${facet.key}`)}</span>
      <div class="fgroup__chips">${chips}</div></div>`;
  }).join("");

  const otherRow = `<div class="fgroup"><span class="fgroup__label">${t(locale, "filter.other")}</span>
    <div class="fgroup__chips">
      ${chip(t(locale, "filter.github"), filters.github, 'data-bool="github"')}
      ${chip(t(locale, "filter.flagship"), filters.flagship, 'data-bool="flagship"')}
    </div></div>`;

  const el = document.createElement("section");
  el.className = "filters-panel";
  el.setAttribute("aria-label", t(locale, "filter.title"));
  el.innerHTML = `
    <div class="filters-panel__head">
      <span class="filters-panel__count">${shown} ${t(locale, "filter.of")} ${total} ${t(locale, "filter.results")}</span>
      <span class="filters-panel__actions">
        ${anyActive(filters) ? `<button type="button" class="filters-panel__clear" data-clear>${t(locale, "filter.clear")}</button>` : ""}
        <button type="button" class="filters-panel__close" data-filters-close aria-label="${t(locale, "filter.close")}">
          <svg class="icon" aria-hidden="true"><use href="#icon-close"></use></svg>
        </button>
      </span>
    </div>
    ${facetRows}
    ${otherRow}`;

  wireToggles(el, store);
  el.querySelector("[data-clear]")?.addEventListener("click", () => clearFilters(store));
  el.querySelector("[data-filters-close]")?.addEventListener("click", () =>
    store.set({ filtersOpen: false }),
  );
  return el;
}

/** Licence legend, plus active-filter chips (removable) when any are active. */
export function renderLegend(store, data) {
  const { locale, filters } = store.get();

  const activeChips = [];
  for (const facet of FACETS) {
    for (const v of filters[facet.key]) {
      const dot = facet.zoneDots ? data.taxonomy.zones[v].accent : facet.dots?.[v];
      activeChips.push(
        `<button type="button" class="achip" data-facet="${facet.key}" data-value="${v}">` +
          `${dot ? `<span class="achip__dot" style="background:${dot}"></span>` : ""}` +
          `${t(locale, `${facet.key}.${v}`)}<span class="achip__x" aria-hidden="true">×</span></button>`,
      );
    }
  }
  for (const key of ["github", "flagship"]) {
    if (filters[key]) {
      activeChips.push(
        `<button type="button" class="achip" data-bool="${key}">${t(locale, `filter.${key}`)}<span class="achip__x" aria-hidden="true">×</span></button>`,
      );
    }
  }

  const legendItems = ["free", "freemium", "paid"]
    .map(
      (l) =>
        `<span class="legend__item"><span class="tool-link__dot tool-link__dot--${l}"></span>${t(locale, `license.${l}`)}</span>`,
    )
    .join("");

  const el = document.createElement("div");
  el.className = "legend";
  el.innerHTML = `
    <div class="legend__active">${activeChips.join("")}</div>
    <div class="legend__key"><span class="legend__title">${t(locale, "filter.license")}</span>${legendItems}</div>`;

  wireToggles(el, store);
  return el;
}

/* ---- intents ---- */

function wireToggles(root, store) {
  root.querySelectorAll("[data-facet]").forEach((btn) =>
    btn.addEventListener("click", () => toggleFacet(store, btn.dataset.facet, btn.dataset.value)),
  );
  root.querySelectorAll("[data-bool]").forEach((btn) =>
    btn.addEventListener("click", () => toggleBool(store, btn.dataset.bool)),
  );
}

function toggleFacet(store, facet, value) {
  const f = store.get().filters;
  const next = new Set(f[facet]);
  next.has(value) ? next.delete(value) : next.add(value);
  store.set({ filters: { ...f, [facet]: next } });
}

function toggleBool(store, key) {
  const f = store.get().filters;
  store.set({ filters: { ...f, [key]: !f[key] } });
}

function clearFilters(store) {
  store.set({
    filters: {
      license: new Set(),
      platform: new Set(),
      level: new Set(),
      zone: new Set(),
      github: false,
      flagship: false,
    },
  });
}
