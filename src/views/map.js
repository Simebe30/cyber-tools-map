import { t } from "../i18n.js";
import { subKey, renderSubcategory } from "./tree.js";
import { matchesFilters, anyActive } from "./filters.js";

/**
 * Map view with drill-down navigation:
 *   level 0 — overview: central hub + the 16 categories branching to both sides.
 *   level 1 — a category: that category as a hub + its subcategories branching.
 *   level 2 — a subcategory: its how-it-works and tool list (reusing the tree's
 *             subcategory renderer, forced open); picking a tool opens the ficha.
 * A "back" control steps up one level.
 */

const W = 1000;
const NODE_H = 44;
const ROW_H = 74;
const TOP = 56;

const escapeHtml = (s) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export function renderMap(store, data) {
  const { mapCategory, mapSubcategory } = store.get();
  if (!mapCategory) return renderOverview(store, data);
  if (!mapSubcategory) return renderCategoryLevel(store, data);
  return renderSubcategoryLevel(store, data);
}

/* ---- level 0: overview ---- */

function renderOverview(store, data) {
  const { locale } = store.get();
  const cats = data.taxonomy.categories;
  const right = cats.filter((c) => c.zone === "offensive");
  const left = cats.filter((c) => c.zone !== "offensive");
  const rows = Math.max(left.length, right.length);
  const H = TOP * 2 + ROW_H * (rows - 1) + NODE_H;
  const hubY = H / 2;
  const rowY = (i) => TOP + NODE_H / 2 + i * ROW_H;
  const NODE_W = 215;
  const LEFT_X = 110;
  const RIGHT_X = W - LEFT_X - NODE_W;
  const HUB_W = 184;
  const HUB_H = 72;

  const node = (c, i, side) => {
    const accent = data.taxonomy.zones[c.zone].accent;
    const x = side === "left" ? LEFT_X : RIGHT_X;
    const y = rowY(i);
    return `<g class="map-node" data-category="${c.id}" style="--zone:${accent}"
               role="button" tabindex="0" aria-label="${escapeHtml(t(locale, `category.${c.id}`))}">
      <rect class="map-node__box" x="${x}" y="${y - NODE_H / 2}" width="${NODE_W}" height="${NODE_H}" rx="10"/>
      <circle class="map-node__dot" cx="${x + 16}" cy="${y}" r="4"/>
      <text class="map-node__label" x="${x + 30}" y="${y + 4}">${escapeHtml(t(locale, `category.${c.id}`))}</text>
    </g>`;
  };
  const link = (c, i, side) => {
    const accent = data.taxonomy.zones[c.zone].accent;
    const y = rowY(i);
    const [x1, x2] = side === "left" ? [408, LEFT_X + NODE_W] : [W - 408, RIGHT_X];
    return `<path class="map-link" style="stroke:${accent}" d="M${x1} ${hubY} L${x2} ${y}"/>`;
  };

  const svg = `<svg class="map-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
    ${left.map((c, i) => link(c, i, "left")).join("")}
    ${right.map((c, i) => link(c, i, "right")).join("")}
    <g class="map-hub">
      <rect class="map-hub__box" x="${(W - HUB_W) / 2}" y="${hubY - HUB_H / 2}" width="${HUB_W}" height="${HUB_H}" rx="14"/>
      <text class="map-hub__title" x="${W / 2}" y="${hubY - 4}" text-anchor="middle">Cyber Tools Map</text>
      <text class="map-hub__sub" x="${W / 2}" y="${hubY + 16}" text-anchor="middle">${cats.length} ${t(locale, "view.categories")}</text>
    </g>
    ${left.map((c, i) => node(c, i, "left")).join("")}
    ${right.map((c, i) => node(c, i, "right")).join("")}
  </svg>`;

  const el = wrap(`<div class="map-canvas">${svg}</div>
    <p class="map-hint">${t(locale, "view.hint")}</p>`);
  el.querySelectorAll("[data-category]").forEach((g) =>
    activate(g, () => store.set({ mapCategory: g.dataset.category, mapSubcategory: null })),
  );
  return el;
}

/* ---- level 1: a category and its subcategories ---- */

function renderCategoryLevel(store, data) {
  const { locale, mapCategory, filters } = store.get();
  const cat = data.taxonomy.categories.find((c) => c.id === mapCategory);
  const accent = data.taxonomy.zones[cat.zone].accent;

  // Visible subcategories (respecting active filters).
  const subs = cat.subcategories
    .map((s) => ({
      sub: s,
      count: (data.toolsBySub.get(subKey(cat.id, s.id)) ?? []).filter((tl) =>
        matchesFilters(tl, filters, data.zoneOf),
      ).length,
    }))
    .filter((x) => !anyActive(filters) || x.count > 0);

  const rows = Math.max(subs.length, 1);
  const H = TOP * 2 + ROW_H * (rows - 1) + NODE_H;
  const hubY = H / 2;
  const rowY = (i) => TOP + NODE_H / 2 + i * ROW_H;
  const HUB_X = 60;
  const HUB_W = 230;
  const SUB_X = 380;
  const SUB_W = 540;

  const svg = `<svg class="map-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="--zone:${accent}">
    ${subs
      .map(
        (_, i) =>
          `<path class="map-link" style="stroke:${accent}" d="M${HUB_X + HUB_W} ${hubY} L${SUB_X} ${rowY(i)}"/>`,
      )
      .join("")}
    <g class="map-hub map-hub--cat">
      <rect class="map-node__box" x="${HUB_X}" y="${hubY - 34}" width="${HUB_W}" height="68" rx="12" style="stroke-width:2.5"/>
      <circle class="map-node__dot" cx="${HUB_X + 18}" cy="${hubY}" r="5"/>
      <text class="map-hub__title" x="${HUB_X + 34}" y="${hubY + 5}">${escapeHtml(t(locale, `category.${cat.id}`))}</text>
    </g>
    ${subs
      .map(({ sub, count }, i) => {
        const y = rowY(i);
        return `<g class="map-node" data-subcategory="${sub.id}" style="--zone:${accent}"
                   role="button" tabindex="0" aria-label="${escapeHtml(t(locale, `subcategory.${sub.id}`))}">
          <rect class="map-node__box" x="${SUB_X}" y="${y - NODE_H / 2}" width="${SUB_W}" height="${NODE_H}" rx="10"/>
          <circle class="map-node__dot" cx="${SUB_X + 16}" cy="${y}" r="4"/>
          <text class="map-node__label" x="${SUB_X + 30}" y="${y + 4}">${escapeHtml(t(locale, `subcategory.${sub.id}`))}</text>
          <text class="map-node__count" x="${SUB_X + SUB_W - 16}" y="${y + 4}" text-anchor="end">${count}</text>
        </g>`;
      })
      .join("")}
  </svg>`;

  const el = wrap(
    `<button type="button" class="map-back" data-back="overview">← ${t(locale, "view.backMap")}</button>
     <div class="map-canvas">${svg}</div>`,
  );
  el.querySelector("[data-back]").addEventListener("click", () =>
    store.set({ mapCategory: null, mapSubcategory: null }),
  );
  el.querySelectorAll("[data-subcategory]").forEach((g) =>
    activate(g, () => store.set({ mapSubcategory: g.dataset.subcategory })),
  );
  return el;
}

/* ---- level 2: a subcategory's how-it-works and tools ---- */

function renderSubcategoryLevel(store, data) {
  const { locale, mapCategory, mapSubcategory, filters } = store.get();
  const cat = data.taxonomy.categories.find((c) => c.id === mapCategory);
  const sub = cat.subcategories.find((s) => s.id === mapSubcategory);
  const accent = data.taxonomy.zones[cat.zone].accent;
  const tools = (data.toolsBySub.get(subKey(cat.id, sub.id)) ?? []).filter((tl) =>
    matchesFilters(tl, filters, data.zoneOf),
  );

  const el = wrap(
    `<button type="button" class="map-back" data-back="category">← ${escapeHtml(t(locale, `category.${cat.id}`))}</button>
     <p class="map-crumb">${escapeHtml(t(locale, `category.${cat.id}`))} › ${escapeHtml(t(locale, `subcategory.${sub.id}`))}</p>
     <div class="map-detail" id="map-detail"></div>`,
  );
  el.querySelector("[data-back]").addEventListener("click", () =>
    store.set({ mapSubcategory: null }),
  );

  const detail = el.querySelector("#map-detail");
  detail.style.setProperty("--zone", accent);
  if (anyActive(filters) && !tools.length) {
    detail.innerHTML = `<p class="map-hint">${t(locale, "view.noResults")}</p>`;
    return el;
  }
  detail.appendChild(renderSubcategory(store, data, cat, sub, accent, tools, true));
  return el;
}

/* ---- helpers ---- */

function wrap(html) {
  const el = document.createElement("div");
  el.className = "map-view";
  el.innerHTML = html;
  return el;
}

function activate(node, fn) {
  node.addEventListener("click", fn);
  node.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fn();
    }
  });
}
