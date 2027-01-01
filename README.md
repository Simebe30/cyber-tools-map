# Cyber Tools Map

An interactive, bilingual (ES / EN) map of cybersecurity tools, grouped by zone
(offensive / defensive / cross-cutting), category and subcategory. Every tool
opens a card with a plain-language summary, a legitimate-use example, its
licence and platforms, and a link to the official site.

Built as an educational portfolio project. Only use the listed tools on your own
systems or with explicit authorization.

![Cyber Tools Map — map overview](assets/screenshot.png)

## Features

- **Map view** — a pannable, zoomable canvas: a central hub branches to the 16
  categories; opening one drills down to its subcategories and tools, and each
  tool opens a detail card.
- **Tree view** — the same content as a collapsible accordion, used on small
  screens and available on desktop.
- **Zones by colour** — offensive, defensive and cross-cutting are colour-coded
  throughout; the map frame reflects the zone you are in.
- **Search** — accent-insensitive, over names, tags and descriptions; selecting
  a result navigates the map straight to the tool.
- **Filters** — by licence, platform, level, zone, GitHub presence and flagship.
- **Focus mode** — hides the chrome and enlarges the map, leaving only the
  search and the canvas.
- **Glossary tooltips** — jargon inside the cards is underlined and explained on
  hover, with 165 bilingual terms.
- **Bilingual and themed** — full ES / EN content, plus light and dark modes.

Content: 207 verified tools, a 165-term glossary, and original "how it works"
illustrations for every subcategory.

## Screenshots

|  |  |
| --- | --- |
| **Category drill-down** — subcategories, an illustrated "how it works" and a tool card | **Tree view** — the same content as an accordion |
| ![Category drill-down](assets/screenshot-detail.png) | ![Tree view](assets/screenshot-tree.png) |
| **Search** — grouped, colour-coded results that jump to the tool on the map | **Filters** — by licence, platform, level, zone, GitHub and flagship |
| ![Search](assets/shot-search.png) | ![Filters](assets/shot-filters.png) |
| **Focus mode** — just the search and an enlarged map | **Mobile** — the tool card opens as a bottom sheet |
| ![Focus mode](assets/shot-focus.png) | ![Mobile](assets/shot-mobile.png) |

## Stack

Plain HTML, CSS and vanilla JavaScript (native ES modules). No build step and no
runtime dependencies — it is served as static files and deploys to GitHub Pages
as-is. The only external asset is the Space Mono webfont (Google Fonts).

## Project layout

```
index.html              Entry point; mounts the app and inlines the icon sprite
src/
  main.js               Bootstrap: loads data, builds lookups, mounts views
  state.js              Tiny observable store (single source of truth)
  i18n.js               Locale loading and key resolution
  search.js             Accent-insensitive index over name, tags and text
  glossary.js           Wraps glossary terms in free text with tooltips
  views/
    controls.js         Header controls and the search / filter toolbar
    map.js              Map view: overview, category drill-down, filtered view
    tree.js             Category -> subcategory -> tool accordion
    filters.js          Filter panel, legend and active-filter chips
    panel.js            Tool detail card
styles/
  tokens.css            Design tokens: colour, type, spacing (per theme)
  app.css               Component styles
data/
  taxonomy.json         Zones -> categories -> subcategories (structure only)
  tools.json            Tool records with inline ES / EN free text
  glossary.json         Glossary terms with ES / EN definitions
  howto.json            "How it works" steps and scenes per subcategory
  i18n/{es,en}.json     UI strings and localized labels
assets/
  icons.svg             UI icon sprite (<use href="#icon-...">)
  illustrations.svg     Per-category illustrations
  howto-scenes.svg      Scenes for the "how it works" strips
  howto-icons.svg       Small icons used inside the how-it-works steps
```

## Running locally

ES modules and `fetch` need an HTTP origin, so open the project through a local
server rather than `file://`. In VS Code the *Live Server* extension works; or:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## Adding a tool

Add one record to `data/tools.json`. Identifiers and enumerated fields
(`license`, `level`, `platforms`, `status`) are not translated — their labels
live in `data/i18n/`. Only the free-text blocks (`summary`, `legitimateUse`,
and the optional price note) are written per language under `i18n.{es,en}`.
Technical fields (licence, ports, CVEs, prices) are checked against the official
source and carry a `verifiedAt` date.

## Ethics

This map is for learning and for defensive, authorized use. Some things are
deliberately excluded: people-profiling tools are kept out of the public map
(documented separately, with a risks-and-defence field, in a private
repository), and stalkerware, RATs, malware generators and ready-made phishing
kits are never listed. Legitimate-use examples are framed around testing your
own infrastructure, accounts or web apps.

## Credits

- Icons and illustrations are original SVG work — no third-party logos or
  copyrighted imagery.
- Typeface: [Space Mono](https://fonts.google.com/specimen/Space+Mono) (SIL Open
  Font License), served via Google Fonts.

## Deploy

GitHub Pages → *Settings → Pages → Deploy from a branch → `main` / `root`*.

## License

Released under the [MIT License](LICENSE).

