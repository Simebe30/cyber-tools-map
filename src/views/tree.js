import { t } from "../i18n.js";
import { matchesFilters, anyActive } from "./filters.js";

/**
 * Renders the category -> subcategory -> tool tree.
 * Open/closed state and the selected tool live in the store; this view only
 * reads them and emits intents, so the DOM is always a function of state.
 */
export function renderTree(store, data) {
  const { taxonomy, toolsBySub } = data;
  const { locale, openCategories, openSubcategories, filters } = store.get();
  const active = anyActive(filters);

  const tree = document.createElement("div");
  tree.className = "tree";

  for (const cat of taxonomy.categories) {
    const accent = taxonomy.zones[cat.zone].accent;
    const isOpen = openCategories.has(cat.id);

    // Apply active filters: keep only matching tools per subcategory, and drop
    // branches that end up empty so the tree shows just what matches.
    const subs = cat.subcategories.map((s) => ({
      sub: s,
      tools: (toolsBySub.get(subKey(cat.id, s.id)) ?? []).filter((tl) =>
        matchesFilters(tl, filters, data.zoneOf),
      ),
    }));
    const visibleSubs = active ? subs.filter((x) => x.tools.length) : subs;
    const toolCount = visibleSubs.reduce((n, x) => n + x.tools.length, 0);
    if (active && toolCount === 0) continue;

    const node = document.createElement("div");
    node.className = "category";
    node.style.setProperty("--zone", accent);
    node.dataset.open = isOpen;

    node.innerHTML = `
      <button type="button" class="category__head" aria-expanded="${isOpen}">
        <svg class="icon category__icon"><use href="#icon-${cat.icon}"></use></svg>
        <span style="flex:1">${t(locale, `category.${cat.id}`)}</span>
        <span class="category__count">${toolCount}</span>
        <svg class="icon category__chevron" viewBox="0 0 14 14" fill="none"
             stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
          <path d="M3 5 L7 9 L11 5"/></svg>
      </button>
      <div class="category__body"></div>`;

    node.querySelector(".category__head").addEventListener("click", () =>
      toggleCategory(store, cat.id),
    );

    const body = node.querySelector(".category__body");
    body.insertAdjacentHTML(
      "beforeend",
      `<div class="category__intro">
        <svg class="category__illu" aria-hidden="true"><use href="#illu-${cat.id}"></use></svg>
        <p class="category__desc">${t(locale, `categoryDesc.${cat.id}`)}</p>
      </div>`,
    );
    for (const { sub, tools } of visibleSubs) {
      body.appendChild(renderSubcategory(store, data, cat, sub, accent, tools));
    }
    tree.appendChild(node);
  }
  return tree;
}

export function renderSubcategory(store, data, cat, sub, accent, tools, forceOpen = false) {
  const { locale, openSubcategories } = store.get();
  const key = subKey(cat.id, sub.id);
  const isOpen = forceOpen || openSubcategories.has(key);

  const node = document.createElement("div");
  node.className = "subcategory";
  node.dataset.open = isOpen;
  node.style.setProperty("--zone", accent);
  node.innerHTML = `
    <button type="button" class="subcategory__head" aria-expanded="${isOpen}">
      <span class="subcategory__name">${t(locale, `subcategory.${sub.id}`)}</span>
      <span class="subcategory__count">${tools.length}</span>
      <span class="subcategory__toggle" aria-hidden="true">${isOpen ? "–" : "+"}</span>
    </button>
    <div class="subcategory__tools"></div>`;

  node.querySelector(".subcategory__head").addEventListener("click", () =>
    toggleSubcategory(store, key),
  );

  const list = node.querySelector(".subcategory__tools");
  list.insertAdjacentHTML(
    "beforeend",
    `<p class="subcategory__desc">${t(locale, `subcategoryDesc.${sub.id}`)}</p>`,
  );

  const how = data.howto?.[key] ?? data.howto?.[sub.id];
  const steps = how ? how[locale] ?? how.en : null;
  if (steps?.length) {
    // A subcategory can carry rich per-step "scenes" (illustrations) or the
    // simpler per-step "icons"; scenes take precedence when present.
    const scenes = how.scenes;
    const illustrated = Array.isArray(scenes);
    const icons = how.icons ?? [];
    // Some subcategories show one representative path among several real
    // approaches; flag those with a small "typical flow" pill.
    const flag = how.typical
      ? `<p class="howto__flag"><span class="howto__pill">${t(locale, "app.typicalFlow")}</span></p>`
      : "";
    list.insertAdjacentHTML(
      "beforeend",
      `${flag}<ol class="howto${illustrated ? " howto--scenes" : ""}" aria-label="${t(locale, "app.howItWorks")}">
        ${steps
          .map((s, i) => {
            const art = illustrated
              ? `<svg class="howto__scene" aria-hidden="true"><use href="#${scenes[i]}"></use></svg>`
              : icons[i]
                ? `<svg class="howto__icon" aria-hidden="true"><use href="#${icons[i]}"></use></svg>`
                : "";
            const num = illustrated ? "" : `<span class="howto__num">${i + 1}</span>`;
            const step = `<li class="howto__step">${num}${art}<span class="howto__txt">${s}</span></li>`;
            return i > 0 ? `<li class="howto__arrow" aria-hidden="true">→</li>${step}` : step;
          })
          .join("")}
      </ol>`,
    );
  }

  for (const tool of tools) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tool-link";
    btn.innerHTML = `
      <span class="tool-link__dot tool-link__dot--${tool.license}"
            title="${t(locale, `license.${tool.license}`)}" aria-hidden="true"></span>
      <span class="tool-link__name">${tool.name}</span>
      ${tool.flagship ? '<span class="tool-link__flag">★</span>' : ""}`;
    btn.addEventListener("click", () => store.set({ selectedToolId: tool.id }));
    list.appendChild(btn);
  }
  return node;
}

/* ---- intents ---- */

function toggleCategory(store, id) {
  const { openCategories, branchMode } = store.get();
  const next = new Set(branchMode === "single" ? [] : openCategories);
  openCategories.has(id) ? next.delete(id) : next.add(id);
  store.set({ openCategories: next });
}

function toggleSubcategory(store, key) {
  const { openSubcategories } = store.get();
  const next = new Set(openSubcategories);
  next.has(key) ? next.delete(key) : next.add(key);
  store.set({ openSubcategories: next });
}

export const subKey = (catId, subId) => `${catId}/${subId}`;
