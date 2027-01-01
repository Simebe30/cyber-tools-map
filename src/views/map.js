import { t } from "../i18n.js";
import { subKey } from "./tree.js";
import { matchesFilters, anyActive } from "./filters.js";

/**
 * Map view.
 *   Overview: central hub + the categories branching to both sides.
 *   Category: the category (with its illustration and description) on the left,
 *             its subcategories in the middle, and — once a subcategory is
 *             picked — that subcategory's tools on the right. Picking a tool
 *             opens the floating ficha. Breadcrumbs and a pannable/zoomable
 *             canvas throughout.
 */

const W = 1000;
const NODE_H = 44;
const ROW_H = 74;
const TOP = 56;
const LIC_COLOR = { free: "#2BBE8E", freemium: "#E0952B", paid: "#D6409F" };

/** Estimated box width: a fixed minimum that grows only when the label is long. */
const nodeWidth = (label, { lead = 42, min = 170 } = {}) =>
  Math.max(min, Math.round(lead + (label ? label.length : 0) * 8.8 + 16));

/** The map frame: the three zone colours, or a single zone when one is open. */
const zoneGradient = (data) => {
  const z = data.taxonomy.zones;
  return `linear-gradient(90deg, ${z.transversal.accent}, ${z.defensive.accent}, ${z.offensive.accent})`;
};
const frameWrap = (frame, inner) =>
  `<div class="map-frame" style="--frame:${frame}"><div class="map-canvas">${inner}</div></div>`;

const escapeHtml = (s) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export function renderMap(store, data) {
  const { mapCategory, filters } = store.get();
  if (mapCategory) return renderCategoryLevel(store, data);
  if (anyActive(filters)) return renderFilteredExpanded(store, data);
  return renderOverview(store, data);
}

/* ---- overview ---- */

function renderOverview(store, data) {
  const { locale } = store.get();
  const cats = data.taxonomy.categories;
  // Offensive categories on the right; transversal (then defensive) on the
  // left, keeping each zone's own order — matches the reference layout.
  const zoneRank = { transversal: 0, defensive: 1 };
  const right = cats.filter((c) => c.zone === "offensive");
  const left = cats
    .map((c, i) => ({ c, i }))
    .filter((o) => o.c.zone !== "offensive")
    .sort((a, b) => zoneRank[a.c.zone] - zoneRank[b.c.zone] || a.i - b.i)
    .map((o) => o.c);
  const rows = Math.max(left.length, right.length);
  const H = TOP * 2 + ROW_H * (rows - 1) + NODE_H;
  const hubY = H / 2;
  const rowY = (i) => TOP + NODE_H / 2 + i * ROW_H;
  const MINW = 170;
  const LEFT_X = 110;
  const RIGHT_X = 675;
  const HUB_W = 184;
  const HUB_H = 72;
  const HUB_L = (W - HUB_W) / 2;
  const HUB_R = HUB_L + HUB_W;
  const SPINE_L = HUB_L - 42;
  const SPINE_R = HUB_R + 42;

  const node = (c, i, side) => {
    const accent = data.taxonomy.zones[c.zone].accent;
    const label = t(locale, `category.${c.id}`);
    const w = nodeWidth(label, { min: MINW });
    const x = side === "left" ? LEFT_X : RIGHT_X;
    const y = rowY(i);
    return `<g class="map-node" data-category="${c.id}" style="--zone:${accent}"
               role="button" tabindex="0" aria-label="${escapeHtml(label)}">
      <rect class="map-node__box" x="${x}" y="${y - NODE_H / 2}" width="${w}" height="${NODE_H}" rx="10"/>
      <use class="map-node__ico" href="#icon-${c.icon}" x="${x + 16}" y="${y - 9}" width="18" height="18" style="color:${accent}"/>
      <text class="map-node__label" x="${x + 42}" y="${y + 4}">${escapeHtml(label)}</text>
    </g>`;
  };
  const link = (c, i, side) => {
    const y = rowY(i);
    const w = nodeWidth(t(locale, `category.${c.id}`), { min: MINW });
    const d =
      side === "left"
        ? `M${HUB_L} ${hubY} H${SPINE_L} V${y} H${LEFT_X + w}`
        : `M${HUB_R} ${hubY} H${SPINE_R} V${y} H${RIGHT_X}`;
    return `<path class="map-link map-link--bus" d="${d}"/>`;
  };

  const z = data.taxonomy.zones;
  const svg = `<svg class="map-svg map-overview" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="hubStroke" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="${z.transversal.accent}"/>
        <stop offset="0.5" stop-color="${z.defensive.accent}"/>
        <stop offset="1" stop-color="${z.offensive.accent}"/>
      </linearGradient>
    </defs>
    ${left.map((c, i) => link(c, i, "left")).join("")}
    ${right.map((c, i) => link(c, i, "right")).join("")}
    <g class="map-hub map-hub--root">
      <rect class="map-hub__box" x="${HUB_L}" y="${hubY - HUB_H / 2}" width="${HUB_W}" height="${HUB_H}" rx="16"/>
      <text class="map-hub__title" x="${W / 2}" y="${hubY - 4}" text-anchor="middle">${escapeHtml(t(locale, "view.root"))}</text>
      <text class="map-hub__sub" x="${W / 2}" y="${hubY + 16}" text-anchor="middle">${cats.length} ${t(locale, "view.categories")}</text>
    </g>
    ${left.map((c, i) => node(c, i, "left")).join("")}
    ${right.map((c, i) => node(c, i, "right")).join("")}
  </svg>`;

  const el = wrap(`${frameWrap(zoneGradient(data), svg)}
    <p class="map-hint">${t(locale, "view.hint")}</p>`);
  const pz = panZoom(el.querySelector(".map-canvas"));
  el.querySelectorAll("[data-category]").forEach((g) =>
    activate(g, () => store.set({ mapCategory: g.dataset.category, mapSubcategory: null }), pz),
  );
  return el;
}

/* ---- category: category · subcategories · tools ---- */

function renderCategoryLevel(store, data) {
  const { locale, mapCategory, mapSubcategory, selectedToolId, filters } = store.get();
  const cat = data.taxonomy.categories.find((c) => c.id === mapCategory);
  const accent = data.taxonomy.zones[cat.zone].accent;

  const subs = cat.subcategories
    .map((s) => ({
      sub: s,
      tools: (data.toolsBySub.get(subKey(cat.id, s.id)) ?? []).filter((tl) =>
        matchesFilters(tl, filters, data.zoneOf),
      ),
    }))
    .filter((x) => !anyActive(filters) || x.tools.length);

  const selIndex = subs.findIndex((x) => x.sub.id === mapSubcategory);
  const tools = selIndex >= 0 ? subs[selIndex].tools : [];

  // layout
  const MW = 1180;
  const NH = 40;
  const GAP = 14;
  const T = 28;
  const CAT_X = 30;
  const CAT_W = 250;
  const SUB_X = 400;
  const TOOL_X = 810;
  const SPINE1 = 365;
  const SPINE2 = 775;
  const BOX_H = 152;
  const MID = NH / 2;
  const catDesc = t(locale, `categoryDesc.${cat.id}`);
  const catCardH = Math.max(140, 62 + Math.ceil(catDesc.length / 26) * 18);
  const hubMid = T + catCardH / 2;

  // Stack the subcategories; the selected one gets a detail box inserted right
  // below it, pushing the rest down.
  let y = T;
  for (const x of subs) {
    x.y = y;
    x.w = nodeWidth(t(locale, `subcategory.${x.sub.id}`), { min: 190 });
    y += NH + GAP;
    if (x.sub.id === mapSubcategory) {
      x.boxY = y;
      y += BOX_H + GAP;
    }
  }
  const subBottom = y;
  const sel = selIndex >= 0 ? subs[selIndex] : null;
  const toolY = (i) => (sel ? sel.y : T) + i * (NH + GAP);
  const toolW = (tool) => nodeWidth(`${tool.name}${tool.flagship ? " *" : ""}`, { lead: 30, min: 190 });

  const subLinks = subs
    .map(
      (x) =>
        `<path class="map-link" style="stroke:${accent}" d="M${CAT_X + CAT_W} ${hubMid} H${SPINE1} V${x.y + MID} H${SUB_X}"/>`,
    )
    .join("");
  const toolLinks = sel
    ? tools
        .map(
          (_, i) =>
            `<path class="map-link" style="stroke:${accent}" d="M${SUB_X + sel.w} ${sel.y + MID} H${SPINE2} V${toolY(i) + MID} H${TOOL_X}"/>`,
        )
        .join("")
    : "";

  const catCard = `<foreignObject x="${CAT_X}" y="${T}" width="${CAT_W}" height="${catCardH}">
      <div xmlns="http://www.w3.org/1999/xhtml" class="map-catcard" style="--zone:${accent}">
        <div class="map-catcard__head">
          <span class="map-catcard__ico"><svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><use href="#icon-${cat.icon}"></use></svg></span>
          <div class="map-catcard__meta">
            <p class="map-catcard__name">${escapeHtml(t(locale, `category.${cat.id}`))}</p>
            <p class="map-catcard__count">${cat.subcategories.length} ${t(locale, "view.subcategories")}</p>
          </div>
        </div>
        <p class="map-catcard__desc">${escapeHtml(catDesc)}</p>
      </div>
    </foreignObject>`;

  const subNodes = subs
    .map((x) => {
      const on = x.sub.id === mapSubcategory;
      return `<g class="map-node${on ? " map-node--on" : ""}" data-subcategory="${x.sub.id}"
                 style="--zone:${accent}" role="button" tabindex="0"
                 aria-label="${escapeHtml(t(locale, `subcategory.${x.sub.id}`))}">
        <rect class="map-node__box" x="${SUB_X}" y="${x.y}" width="${x.w}" height="${NH}" rx="10"/>
        <use class="map-node__ico" href="#icon-${cat.icon}" x="${SUB_X + 14}" y="${x.y + MID - 9}" width="18" height="18" style="color:${accent}"/>
        <text class="map-node__label" x="${SUB_X + 40}" y="${x.y + MID + 4}">${escapeHtml(t(locale, `subcategory.${x.sub.id}`))}</text>
        <text class="map-node__count" x="${SUB_X + x.w - 14}" y="${x.y + MID + 4}" text-anchor="end">${x.tools.length}</text>
      </g>`;
    })
    .join("");

  const subBox = sel
    ? `<foreignObject x="${SUB_X}" y="${sel.boxY}" width="${Math.max(sel.w, 300)}" height="${BOX_H}">
        <div xmlns="http://www.w3.org/1999/xhtml" class="map-subbox" style="--zone:${accent}">
          <p class="map-illo-desc">${escapeHtml(t(locale, `subcategoryDesc.${sel.sub.id}`))}</p>
          ${howtoStrip(data, cat, sel.sub, locale)}
        </div>
      </foreignObject>`
    : "";

  const toolNodes = tools
    .map((tool, i) => {
      const on = tool.id === selectedToolId;
      return `<g class="map-node${on ? " map-node--on" : ""}" data-tool="${tool.id}"
                 style="--zone:${accent}" role="button" tabindex="0" aria-label="${escapeHtml(tool.name)}">
        <rect class="map-node__box" x="${TOOL_X}" y="${toolY(i)}" width="${toolW(tool)}" height="${NH}" rx="10"/>
        <circle cx="${TOOL_X + 16}" cy="${toolY(i) + MID}" r="4.5" fill="${LIC_COLOR[tool.license] || "#888"}"/>
        <text class="map-node__label map-tool__label" x="${TOOL_X + 30}" y="${toolY(i) + MID + 4}">${escapeHtml(tool.name)}${tool.flagship ? " ★" : ""}</text>
      </g>`;
    })
    .join("");

  const H = Math.max(subBottom, sel ? toolY(tools.length) : 0, T + catCardH) + 24;
  const svg = `<svg class="map-svg" viewBox="0 0 ${MW} ${H}" xmlns="http://www.w3.org/2000/svg">
    ${subLinks}${toolLinks}${catCard}${subNodes}${subBox}${toolNodes}
  </svg>`;

  const crumb = `<nav class="map-crumbs" style="--zone:${accent}" aria-label="breadcrumb">
      <button type="button" data-crumb="overview">${t(locale, "view.root")}</button>
      <span class="map-crumbs__sep">›</span>
      <button type="button" data-crumb="category"${mapSubcategory ? "" : ' class="map-crumbs__cur"'}>${escapeHtml(t(locale, `category.${cat.id}`))}</button>
      ${mapSubcategory ? `<span class="map-crumbs__sep">›</span><span class="map-crumbs__cur">${escapeHtml(t(locale, `subcategory.${mapSubcategory}`))}</span>` : ""}
    </nav>`;

  const el = wrap(`${crumb}${frameWrap(accent, svg)}`);
  el.querySelector('[data-crumb="overview"]').addEventListener("click", () =>
    store.set({ mapCategory: null, mapSubcategory: null }),
  );
  el.querySelector('[data-crumb="category"]').addEventListener("click", () =>
    store.set({ mapSubcategory: null }),
  );
  const pz = panZoom(el.querySelector(".map-canvas"));
  el.querySelectorAll("[data-subcategory]").forEach((g) =>
    activate(g, () => store.set({ mapSubcategory: g.dataset.subcategory }), pz),
  );
  el.querySelectorAll("[data-tool]").forEach((g) =>
    activate(g, () => store.set({ selectedToolId: g.dataset.tool }), pz),
  );

  // The card height is only an estimate; once it's laid out, measure the real
  // content height and grow the box (and the canvas) so the text never clips.
  requestAnimationFrame(() => {
    const card = el.querySelector(".map-catcard");
    const fo = card?.closest("foreignObject");
    const svgEl = el.querySelector(".map-svg");
    if (!card || !fo || !svgEl) return;
    const need = Math.ceil(card.scrollHeight) + 2;
    if (need <= Number(fo.getAttribute("height"))) return;
    fo.setAttribute("height", String(need));
    const vb = svgEl.getAttribute("viewBox").split(" ");
    const bottom = T + need + 24;
    if (bottom > Number(vb[3])) {
      vb[3] = String(bottom);
      svgEl.setAttribute("viewBox", vb.join(" "));
    }
  });

  return el;
}

/* ---- filtered: every matching category -> subcategory -> tool at once ---- */

function renderFilteredExpanded(store, data) {
  const { locale, selectedToolId, filters } = store.get();

  // Gather only what matches the active filters.
  const groups = [];
  for (const cat of data.taxonomy.categories) {
    const subs = [];
    for (const sub of cat.subcategories) {
      const tools = (data.toolsBySub.get(subKey(cat.id, sub.id)) ?? []).filter((tl) =>
        matchesFilters(tl, filters, data.zoneOf),
      );
      if (tools.length) subs.push({ sub, tools });
    }
    if (subs.length) {
      groups.push({ cat, subs, count: subs.reduce((n, s) => n + s.tools.length, 0) });
    }
  }

  const total = groups.reduce((n, g) => n + g.count, 0);

  // layout
  const MW = 1180;
  const RH = 38;
  const NH = 30;
  const T = 24;
  const CAT_X = 30;
  const CAT_W = 250;
  const SUB_X = 360;
  const SUB_W = 300;
  const TOOL_X = 740;
  const TOOL_W = 320;
  const SPINE1 = 335;
  const SPINE2 = 715;
  const rowY = (i) => T + i * RH;
  const midY = (i) => rowY(i) + NH / 2;

  const links = [];
  const nodes = [];
  let row = 0;

  for (const { cat, subs, count } of groups) {
    const accent = data.taxonomy.zones[cat.zone].accent;
    const catStart = row;
    const subMids = [];

    for (const { sub, tools } of subs) {
      const subStart = row;
      for (const tool of tools) {
        const y = rowY(row);
        const on = tool.id === selectedToolId;
        nodes.push(`<g class="map-node${on ? " map-node--on" : ""}" data-tool="${tool.id}"
             style="--zone:${accent}" role="button" tabindex="0" aria-label="${escapeHtml(tool.name)}">
          <rect class="map-node__box" x="${TOOL_X}" y="${y}" width="${TOOL_W}" height="${NH}" rx="8"/>
          <circle cx="${TOOL_X + 13}" cy="${midY(row)}" r="3.5" fill="${LIC_COLOR[tool.license] || "#888"}"/>
          <text class="map-node__label map-tool__label" x="${TOOL_X + 24}" y="${midY(row) + 4}">${escapeHtml(tool.name)}${tool.flagship ? " ★" : ""}</text>
        </g>`);
        row++;
      }
      const subMid = (subStart + row - 1) / 2;
      subMids.push(subMid);
      // subcategory node + links to its tools
      for (let r = subStart; r < row; r++) {
        links.push(`<path class="map-link" style="stroke:${accent}" d="M${SUB_X + SUB_W} ${midY(subMid)} H${SPINE2} V${midY(r)} H${TOOL_X}"/>`);
      }
      nodes.push(`<g style="--zone:${accent}">
        <rect class="map-node__box" x="${SUB_X}" y="${rowY(subMid)}" width="${SUB_W}" height="${NH}" rx="8"/>
        <text class="map-node__label" x="${SUB_X + 14}" y="${midY(subMid) + 4}">${escapeHtml(t(locale, `subcategory.${sub.id}`))}</text>
        <text class="map-node__count" x="${SUB_X + SUB_W - 12}" y="${midY(subMid) + 4}" text-anchor="end">${tools.length}</text>
      </g>`);
    }

    const catMid = (catStart + row - 1) / 2;
    for (const sm of subMids) {
      links.push(`<path class="map-link" style="stroke:${accent}" d="M${CAT_X + CAT_W} ${midY(catMid)} H${SPINE1} V${midY(sm)} H${SUB_X}"/>`);
    }
    nodes.push(`<g class="map-hub--cat" style="--zone:${accent}" role="button" tabindex="0"
         data-category="${cat.id}" aria-label="${escapeHtml(t(locale, `category.${cat.id}`))}">
      <rect class="map-node__box" x="${CAT_X}" y="${rowY(catMid) - 6}" width="${CAT_W}" height="${NH + 12}" rx="10" style="stroke-width:2"/>
      <circle class="map-node__dot" cx="${CAT_X + 16}" cy="${midY(catMid)}" r="4.5"/>
      <text class="map-hub__title" x="${CAT_X + 30}" y="${midY(catMid) + 4}" style="font-size:14px">${escapeHtml(t(locale, `category.${cat.id}`))}</text>
      <text class="map-node__count" x="${CAT_X + CAT_W - 12}" y="${midY(catMid) + 4}" text-anchor="end">${count}</text>
    </g>`);

    row += 1; // gap between categories
  }

  const H = Math.max(rowY(row), 200) + 20;
  const svg = `<svg class="map-svg" viewBox="0 0 ${MW} ${H}" xmlns="http://www.w3.org/2000/svg">
    ${links.join("")}${nodes.join("")}
  </svg>`;

  const head = `<p class="map-crumb">${t(locale, "filter.title")}: ${total} ${t(locale, "filter.results")}</p>`;
  const body = groups.length
    ? frameWrap(zoneGradient(data), svg)
    : `<p class="map-hint">${t(locale, "view.noResults")}</p>`;

  const el = wrap(head + body);
  if (!groups.length) return el;
  const pz = panZoom(el.querySelector(".map-canvas"));
  el.querySelectorAll("[data-tool]").forEach((g) =>
    activate(g, () => store.set({ selectedToolId: g.dataset.tool }), pz),
  );
  el.querySelectorAll("[data-category]").forEach((g) =>
    activate(g, () => store.set({ mapCategory: g.dataset.category, mapSubcategory: null }), pz),
  );
  return el;
}

/* ---- helpers ---- */

function wrap(html) {
  const el = document.createElement("div");
  el.className = "map-view";
  el.innerHTML = html;
  return el;
}

/** The subcategory's "how it works" scene strip, for the detail box (SVG-safe). */
function howtoStrip(data, cat, sub, locale) {
  const key = subKey(cat.id, sub.id);
  const how = data.howto?.[key] ?? data.howto?.[sub.id];
  const steps = how ? how[locale] ?? how.en : null;
  if (!steps?.length || !Array.isArray(how.scenes)) return "";
  return (
    `<ol class="howto howto--scenes map-howto">` +
    steps
      .map((s, i) => {
        const step = `<li class="howto__step"><svg class="howto__scene" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><use href="#${how.scenes[i]}"></use></svg><span class="howto__txt">${escapeHtml(s)}</span></li>`;
        return i > 0 ? `<li class="howto__arrow" aria-hidden="true">→</li>${step}` : step;
      })
      .join("") +
    `</ol>`
  );
}

function activate(node, fn, pz) {
  node.addEventListener("click", () => {
    if (pz && pz.moved()) return; // ignore the click that ends a drag
    fn();
  });
  node.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fn();
    }
  });
}

/**
 * Turn a .map-canvas into a pannable / zoomable viewport: drag to move the
 * diagram, wheel to zoom. Returns a `moved()` guard so a drag doesn't trigger a
 * node click. Pan/zoom state is local (resets when the view re-renders).
 */
function panZoom(canvas) {
  const svg = canvas.querySelector("svg");
  const vb = svg.viewBox.baseVal;
  const Wv = vb.width || 1000;
  const Hv = vb.height || 700;
  Object.assign(svg.style, {
    position: "absolute",
    top: "0",
    left: "0",
    width: `${Wv}px`,
    height: `${Hv}px`,
    transformOrigin: "0 0",
  });

  let scale = 1;
  let tx = 0;
  let ty = 0;
  let moved = false;
  const apply = () => {
    svg.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
  };

  const center = () => {
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    if (!cw) return;
    scale = Math.min(1, cw / Wv);
    tx = (cw - Wv * scale) / 2;
    ty = Math.max(12, (ch - Hv * scale) / 2);
    apply();
  };
  requestAnimationFrame(center);

  canvas.addEventListener("pointerdown", (e) => {
    moved = false;
    canvas.classList.add("grabbing");
    const startX = e.clientX;
    const startY = e.clientY;
    const otx = tx;
    const oty = ty;
    const move = (ev) => {
      tx = otx + (ev.clientX - startX);
      ty = oty + (ev.clientY - startY);
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 4) moved = true;
      apply();
    };
    const up = () => {
      canvas.classList.remove("grabbing");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  });

  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const ns = Math.min(3, Math.max(0.3, scale * factor));
      tx = mx - (mx - tx) * (ns / scale);
      ty = my - (my - ty) * (ns / scale);
      scale = ns;
      apply();
    },
    { passive: false },
  );

  return { moved: () => moved };
}
