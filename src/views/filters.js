import { t } from "../i18n.js";

/**
 * Filter bar. Lets the user narrow the tree by licence, platform, level, zone,
 * and two flags (GitHub, flagship). Filters combine with AND across groups and
 * OR within a group (e.g. "Terminal OR Web"). State lives in store.filters; this
 * view only reads it and dispatches toggles.
 */

// Set-valued facets and the values each offers. Labels reuse the existing
// license/platform/level/zone i18n namespaces.
const FACETS = [
  { key: "license", values: ["free", "freemium", "paid"], dots: { free: "#2BBE8E", freemium: "#E0952B", paid: "#6b7180" } },
  { key: "platform", values: ["cli", "web", "desktop", "mobile", "browser"] },
  { key: "level", values: ["beginner", "intermediate", "advanced"] },
  { key: "zone", values: ["offensive", "defensive", "transversal"], zoneDots: true },
];

/** True when a tool passes every active filter. */
export function matchesFilters(tool, f, zoneOf) {
  if (f.license.size && !f.license.has(tool.license)) return false;
  if (f.platform.size && !tool.platforms.some((p) => f.platform.has(p))) return false;
  if (f.level.size && !f.level.has(tool.level)) return false;
  if (f.zone.size && !f.zone.has(zoneOf(tool.category))) return false;
  if (f.github && !tool.github) return false;
  if (f.flagship && !tool.flagship) return false;
  return true;
}

/** Whether any filter is active (so the tree should hide non-matches). */
export function anyActive(f) {
  return (
    f.license.size || f.platform.size || f.level.size || f.zone.size || f.github || f.flagship
  );
}

export function renderFilters(store, data) {
  const { locale, filters } = store.get();

  const allTools = [...data.toolsById.values()];
  const total = allTools.length;
  const shown = allTools.filter((tl) => matchesFilters(tl, filters, data.zoneOf)).length;

  const chip = (label, on, attrs, dot) =>
    `<button type="button" class="fchip${on ? " fchip--on" : ""}" ${attrs}>` +
    `${dot ? `<span class="fchip__dot" style="background:${dot}"></span>` : ""}${label}</button>`;

  const facetRows = FACETS.map((facet) => {
    const active = filters[facet.key];
    const chips = facet.values
      .map((v) => {
        const dot = facet.zoneDots
          ? data.taxonomy.zones[v].accent
          : facet.dots?.[v];
        return chip(
          t(locale, `${facet.key}.${v}`),
          active.has(v),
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
  el.className = "filters";
  el.setAttribute("aria-label", t(locale, "filter.title"));
  el.innerHTML = `
    <div class="filters__head">
      <span class="filters__title">${t(locale, "filter.title")}</span>
      <span class="filters__count">${shown} ${t(locale, "filter.of")} ${total} ${t(locale, "filter.results")}</span>
      ${anyActive(filters) ? `<button type="button" class="filters__clear" data-clear>${t(locale, "filter.clear")}</button>` : ""}
    </div>
    ${facetRows}
    ${otherRow}`;

  el.querySelectorAll("[data-facet]").forEach((btn) =>
    btn.addEventListener("click", () => toggleFacet(store, btn.dataset.facet, btn.dataset.value)),
  );
  el.querySelectorAll("[data-bool]").forEach((btn) =>
    btn.addEventListener("click", () => toggleBool(store, btn.dataset.bool)),
  );
  el.querySelector("[data-clear]")?.addEventListener("click", () => clearFilters(store));

  return el;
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
