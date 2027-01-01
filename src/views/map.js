import { t } from "../i18n.js";
import { subKey, renderSubcategory } from "./tree.js";
import { matchesFilters, anyActive } from "./filters.js";

/**
 * Map view: a central hub ("Herramientas · N categorías") with the categories
 * branching to both sides, coloured by zone — offensive on the right, the rest
 * on the left. Clicking a category opens its detail (its subcategories, how-it-
 * works and tools, reusing the tree's subcategory renderer) beside the map.
 */

const W = 1000;
const NODE_W = 215;
const NODE_H = 44;
const ROW_H = 74;
const TOP = 56;
const LEFT_X = 110;
const RIGHT_X = W - LEFT_X - NODE_W; // 675
const HUB_W = 184;
const HUB_H = 72;

export function renderMap(store, data) {
  const { locale, mapCategory, filters } = store.get();
  const cats = data.taxonomy.categories;
  const right = cats.filter((c) => c.zone === "offensive");
  const left = cats.filter((c) => c.zone !== "offensive");

  const rows = Math.max(left.length, right.length);
  const H = TOP * 2 + ROW_H * (rows - 1) + NODE_H;
  const hubY = H / 2;
  const rowY = (i) => TOP + NODE_H / 2 + i * ROW_H;

  const node = (c, i, side) => {
    const accent = data.taxonomy.zones[c.zone].accent;
    const x = side === "left" ? LEFT_X : RIGHT_X;
    const y = rowY(i);
    const on = c.id === mapCategory;
    return `<g class="map-node${on ? " map-node--on" : ""}" data-category="${c.id}"
               style="--zone:${accent}" role="button" tabindex="0"
               aria-label="${escapeHtml(t(locale, `category.${c.id}`))}">
      <rect class="map-node__box" x="${x}" y="${y - NODE_H / 2}" width="${NODE_W}" height="${NODE_H}" rx="10"/>
      <circle class="map-node__dot" cx="${x + 16}" cy="${y}" r="4"/>
      <text class="map-node__label" x="${x + 30}" y="${y + 4}">${escapeHtml(t(locale, `category.${c.id}`))}</text>
    </g>`;
  };

  const link = (c, i, side) => {
    const accent = data.taxonomy.zones[c.zone].accent;
    const y = rowY(i);
    const [x1, x2] =
      side === "left" ? [408, LEFT_X + NODE_W] : [W - 408, RIGHT_X];
    return `<path class="map-link" style="stroke:${accent}" d="M${x1} ${hubY} L${x2} ${y}"/>`;
  };

  const svg = `<svg class="map-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="group">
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

  const el = document.createElement("div");
  el.className = "map-view";
  el.innerHTML = `<div class="map-canvas">${svg}</div>
    <div class="map-detail" id="map-detail"></div>`;

  // Clicking (or Enter/Space on) a node opens that category's detail.
  el.querySelectorAll("[data-category]").forEach((g) => {
    const open = () => store.set({ mapCategory: g.dataset.category });
    g.addEventListener("click", open);
    g.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        open();
      }
    });
  });

  const detail = el.querySelector("#map-detail");
  if (!mapCategory) {
    detail.innerHTML = `<p class="map-hint">${t(locale, "view.hint")}</p>`;
    return el;
  }

  const cat = cats.find((c) => c.id === mapCategory);
  const accent = data.taxonomy.zones[cat.zone].accent;
  detail.style.setProperty("--zone", accent);
  detail.insertAdjacentHTML(
    "beforeend",
    `<div class="map-detail__head">
       <h2 class="map-detail__title">${escapeHtml(t(locale, `category.${cat.id}`))}</h2>
       <p class="map-detail__desc">${escapeHtml(t(locale, `categoryDesc.${cat.id}`))}</p>
     </div>`,
  );
  for (const sub of cat.subcategories) {
    const tools = (data.toolsBySub.get(subKey(cat.id, sub.id)) ?? []).filter((tl) =>
      matchesFilters(tl, filters, data.zoneOf),
    );
    if (anyActive(filters) && !tools.length) continue;
    detail.appendChild(renderSubcategory(store, data, cat, sub, accent, tools));
  }
  return el;
}

const escapeHtml = (s) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
