# Design system

Technical Editorial: modern software documentation crossed with a research
notebook. It should read as precise, intelligent and understated, never as a
SaaS landing page or a hacker terminal. Light mode is paper, ink and cobalt;
dark mode is graphite and ice blue. The site and the tools share one palette
and one type family.

## Rules for every page

- No rounded corners. `border-radius: 0`. The only exception is something that
  is a circle by meaning: a dot, a graph node, a radio button, a status light.
- No gradients in UI: none on backgrounds, text, borders or buttons. Data
  colour scales drawn on a canvas, like heatmaps and spectra, are fine.
- No drop shadows and no glows. Separate things with space and 1px rules.
- No glassmorphism and no `backdrop-filter`.
- No emoji used as icons or decoration in the UI chrome. Use text labels,
  short mono glyphs (`>_`, `SQL`, `µ`), or small marks drawn in CSS or SVG.
- No luxury ornament: no gold, no serif display type, no corner clasps, no
  diamonds, no ruler ticks or registration marks.
- No template tells. No small label above a heading (an "eyebrow" or
  "kicker"), no all-caps or small-caps text, no letter-spaced labels, no
  decorative `01 / 02 / 03`, no typed arrows after links, no chains of middle
  dots, no single phrase recoloured inside a headline. Number things only when
  the order matters, such as the steps of a lesson.
- A note, warning or result is a plain 1px box. No thick coloured bar down one
  side. Diff lines, the current row and the active table of contents entry
  keep theirs, because there the bar marks a position.
- Motion is restrained. Hover changes colour, underline or border. Cards and
  tiles that lead somewhere may also rise 2px (`translateY(-2px)`) and their
  arrow may move 2px; nothing scales, bounces or springs. Transitions run 120
  to 180ms and are linear or `ease`. Respect `prefers-reduced-motion`.
- Headings are left-aligned. The breadcrumb, the title and the content below
  share one left edge.
- Keyboard focus is always visible. Never remove an outline without a
  replacement.
- Colours come from tokens. Do not hard-code hex values in components.
- Every style must work in light and in dark mode. Dark mode is
  `.dark-mode` on `<html>` and `<body>`, driven by the `darkMode` cookie.

### Every screen size

- Look at each page at 390, 820, 1366, 1920 and 2560 px wide, in both themes, before calling it done.
- Large monitors: from 1700 px and again from 2200 px wide, the page width and the root font size grow
  together. `01_general.css` does it for the site (`--content-max`) and `grimoire.css` for the tools
  (`--roomy`, which multiplies `--shell`). Change both files together, or the menu bar jumps between pages.
  Write sizes in `rem` or the `--type-*` tokens so they grow too.
- A board, canvas or picture fills the space it has. Give it one unit worked out from its own width and
  height and size everything on it in that unit, so text, icons and touch targets keep their proportions.
- Touch targets are at least 44 px high. Set that as a size; do not rely on the height of the font.

### Start with the thing itself

The first screen of a tool or game is the tool or game, already showing something and ready to use. A new
visitor starts at the easiest level with everything helpful switched on. Modes are one row of names.
Settings, rules, progress and reference text come below it, closed or further down the page.

### Help under a tool

- "How to use it" is `<section class="text-help">` or `<div class="help-box">`: an `h2` and one flat list. The notes from
  `scripts/seo/tools.json` (`.tool-notes`) follow. Both stand in columns across the full page, each entry under a hairline.
  The style lives in `20_site_experience.css`; tools do not restyle it.
- Say what is not obvious. No line for a button that explains itself.
- Points, arrows and handles in a drawing can be dragged where that teaches something, and the numbers follow at once.
  A drawing is never empty: pick the scale, the plane or the starting values so that the first look shows something.

## Type

IBM Plex Sans for headings, text, labels and UI; IBM Plex Mono only for code,
data and measured values. Both load once, from `01_general.css`. Headings are
Plex Sans 600 with tight tracking (-0.01em to -0.035em).

Sizes come from one scale in `01_general.css`. Pick by role:

| token | size | use |
| --- | --- | --- |
| `--type-xs` | 0.75rem | captions, metadata; nothing is smaller |
| `--type-sm` | 0.875rem | controls, labels, secondary text |
| `--type-base` | 1rem | body |
| `--type-md` | 1.125rem | leads, card titles |
| `--type-lg` | 1.375rem | small section titles |
| `--type-xl` | 1.75rem | statistics, subsections |
| `--type-2xl` | 2.25rem | tool titles |
| `--type-section` | fluid, up to 2.5rem | section titles on site pages |
| `--type-page` | fluid, up to 4rem | page titles |

`tests/design-consistency.spec.js` fails on a literal `rem` font size, on
capitals set in CSS, and on a tool whose title leaves the shared size or edge.
`learn_to_read` is exempt: it is a children's app with its own design.

Google's Latin subset of Plex Mono covers ASCII and Latin-1 only, so glyphs
and labels stick to those characters (`±`, `µ`, `>_`). Arrows and other
symbols are drawn as SVG masks, not typed, so they never fall back to another
font.

## Palette

The palette is defined once, as `--g-*` in `src/resources/assets/01_general.css`.
The site names in the first column are aliases for the same values.

| site token | palette token | light | dark | use |
| --- | --- | --- | --- | --- |
| `--surface-0` | `--g-bg` | `#f7f8fa` | `#0e1218` | page |
| | `--g-panel` | `#ffffff` | `#171e27` | panels, tiles |
| `--surface-1` | `--g-panel-2` | `#eef1f5` | `#1e2732` | quiet band, code, table head |
| `--surface-2` | `--g-hover` | `#e3e8ef` | `#263140` | hover fill |
| `--text-primary` | `--g-ink` | `#0e1218` | `#e9eef5` | ink |
| `--text-secondary` | `--g-ink-2` | `#3a4452` | `#b3bfcd` | body copy |
| `--text-muted` | `--g-ink-3` | `#5b6676` | `#8f9cae` | meta, captions |
| `--border-default` | `--g-rule` | `#dce1e8` | `#303c4c` | hairline |
| `--border-hover` | `--g-rule-strong` | `#9aa6b5` | `#4b5b70` | hover hairline |
| `--accent` | `--g-accent` | `#1f4fd1` | `#8ac2ff` | cobalt / ice blue |
| | `--g-verdigris` | `#137a55` | `#63c79c` | success, second series |
| | `--g-moon` | `#6d4fd0` | `#b9a8ff` | info, third series |
| | `--g-ember` | `#b25a0c` | `#f0a35a` | warning, numbers in code |
| | `--g-rose` | `#c23b3b` | `#ff8f8f` | error |

The accent is rare: active nav item, link hover, the focus
ring, the selected tile, the primary button. It is never a large fill.

Syntax highlighting (`11_code_block.css`, and `learning.css` for the quiz and
flashcard apps): keywords in the accent, strings green, numbers orange,
functions violet on the site and bold ink in the apps, comments muted.

## Site layer (`src/resources/assets/*.css`)

`style.css` is a bundle of the assets folder; rebuild it with
`cd scripts && python bundle_css.py` after editing any asset.

- Section header: a 2px `--rule-strong` line, then the heading on the left and
  one sentence on the right. They stack on a phone.
- Card: no box. An image with a 1px hairline frame, a title and one
  line of text. On hover the title turns accent and is underlined.
- List row: full-width, 1px hairline between rows, a meta column on the
  right.
- Button: rectangle, 1px `--text-primary` border, transparent fill. Hover
  inverts it (ink fill, page-colour text). The primary button starts filled.
- Inputs: rectangle, 1px `--border-hover`. On focus the border turns
  `--text-primary` and an accent outline appears.
- Banners: no stock photos. A typographic band with a big title and a hairline
  under it.

### Readable in every state

Text needs a contrast of at least 4.5 at rest, on hover, on focus, while pressed and when selected, in
both themes. `tests/contrast.spec.js` checks every page. Selected text has one style, set in
`01_general.css`; do not add another `::selection`. Do not fade text with `opacity` below 0.9: use
`--g-ink-3`. On phones, standalone links and fields follow the rules at the end of `20_site_experience.css`.

### The projects page (`core/projects.html`)

- Every project is a picture, its name, one to three plain sentences and its links. No tags, ratings, counters or slogans.
  Say what it does and what is special about it, and check each claim against the project's current README.
- The picture shows the project itself in use: a recording or a screenshot, never a logo, a banner or a stock photo.
- A clip is a pair in `resources/project-previews`: `name.webp`, the still, and `name.mp4`, 16:9 at 1280 x 720, silent, 6 to 12
  seconds, H.264, under 2.5 MB. The still is the clip's first frame, so start the clip on a frame that explains the project.
  In the page it is `<img data-clip="name.mp4">` with a width, a height and an `alt`; `showcase.js` adds the video when the picture
  scrolls into view. One button in the section menu stops all of them, and they start stopped under reduced motion.
- Text in a screenshot must be readable at 380 px wide: enlarge the font of the program, do not shrink the picture.
- Stars are shown from five upwards, live from GitHub, with the number in the HTML as a fallback.
- Other pages link to the ids in this page (`#ai-blender`, `#engine`, `#tools` and so on). `tests/projects-page.spec.js` keeps them.

### The home page bench (`src/resources/home-optics.js`)

"Light through glass" is a live 2D beam tracer (prism, lens, diamond), dark in both themes. Glass data,
Fresnel reflection for both polarisations, sunlight and colour matching are real, and
`tests/home/optics.test.js` checks them against published values, so change the look through exposure
and layout, not through the physics. Nothing is random: each beam carries its own width, so every frame
is complete and free of noise. Do not bring back averaging over frames, which leaves trails when things move.
It loads near the viewport, pauses off screen and starts still under reduced motion or without a
graphics card. Without WebGL it shows `home-optics/poster.webp` (`poster-phone.webp` on phones).

## Tool layer (`src/tools/shared/base.css` and `grimoire.css`)

The same palette and type, with a few instrument-like details:

- Page shell: `main` sets the width and the gutter once in `grimoire.css`. A
  narrow tool sets `--shell` at the top of its own `style.css` and nothing else.
  The shell grows on large monitors, and the menu bar is never narrower than on the rest of the site.
- A `section` directly inside `main` does not limit the width of what is in it.
  Limit the text itself (`max-width` in `ch` or `rem`), not the block around it.
- Header: breadcrumb, title, one sentence, then the key hints, all left-aligned.
- Panels are plain 1px boxes on `--g-panel`. Panel headings are Plex Sans 600;
  control group labels are small and sentence case.
- Range thumbs are small squares. Tracks are a 2px line.
- Optics canvases stay dark in both themes. They use the graphite palette from
  `shared/optics/ui.js`.
- Canvas and SVG drawings read their colours from the `--g-*` tokens through
  `getComputedStyle`, so drawings follow the theme.

### Quiz and flashcard apps (`shared/learning.css`)

- Subject tiles show a mono glyph (the `glyph` field in the generated
  `categories.json`), a Plex Sans 600 name, a description, and a metadata row
  that ends in a small arrow. The selected tile has an accent border with a
  2px accent edge along the top.
- An unfinished session is a quiet strip with an accent left edge, a small
  primary Resume button and a text-only Discard button.

### How the tool layer is wired

- `shared/base.css` (first tool sheet on every tool page) defines the `--g-*`
  tokens. `--g-gold`, `--g-gold-soft` and `--g-on-gold` are historical names
  for the accent, kept as aliases because many tools use them; new code uses
  `--g-accent`, `--g-accent-soft` and `--g-on-accent`. The `--tool-*` tokens
  are aliases too. Aliases are redeclared under `.dark-mode` so they follow
  the theme.
- `shared/grimoire.css` is the **last** stylesheet on every tool page. It:
  - forces all the older token families (`--primary-color`,
    `--surface-color`, `--reference-*`, `--visual-*`, `--optics-*`,
    `--spectrum-*`, `--arcane-*`, `--math-*` and the site's `--surface-0`,
    `--text-primary`, `--accent` and the rest) onto `--g-*` with `!important`;
  - zeroes `border-radius`, `box-shadow`, `text-shadow` and `backdrop-filter`
    on every element, at zero specificity (`:where(body.tool-page) *`). A real
    circle needs `border-radius: 50% !important` in an ordinary selector, or
    the `.g-round` class;
  - styles the shared skeleton: `.tool-header` and its `h1`, the
    `.header-icon` mark, `.stats-bar`, `.options-sidebar`, `.option-card`,
    `.canvas-container`, `.section-header`, `.explanation-card`,
    `.formula-box`, `.help-box`, buttons, inputs, selects, ranges, toggles,
    `kbd` and toasts;
  - hides the emoji icon spans `.stat-icon`, `.card-icon`,
    `.sidebar-header .icon`, `.canvas-title .icon` and `.section-header .icon`.
- Helpers for tool CSS: `.g-panel`, `.g-button`, `.g-round`,
  `var(--g-mask-rule)` and `var(--g-mask-sigil)` (SVG masks: set
  `background: var(--g-accent)` or `var(--g-rule-strong)` and
  `mask: var(--g-mask-rule) center / contain no-repeat`). `var(--g-clasp)` is
  now an empty layer kept for compatibility; `background: var(--g-clasp),
  var(--g-panel)` still works.
- Helpers for tool JS: `ToolShared.palette()` returns the current `--g-*`
  colours as camelCase keys (`gold`, `ink2`, `ruleStrong`, `canvas`, `grid`,
  and so on). `ToolShared.onThemeChange(cb)` calls `cb(palette)` when dark
  mode flips, so canvases can redraw.

## Optics lab layout

The 23 optics tools share one layout on top of this system: `src/tools/shared/optics/lab.css` (loaded just before `grimoire.css`) and `lab.js` (loaded after the tool's `app.js`), switched on by the body class `optics-lab`. The plot is on the first screen, a guided tour sits above it, and plain words come before formulas. Rules and markup: `src/tools/shared/optics/TEMPLATE.md`. Checks: `tests/optics-lab.spec.js`.

## Search text and preview images

`scripts/seo/tools.json` holds the search title, description, explanation and related articles of every
tool; `scripts/seo/articles.json` holds article titles that differ from their source notes;
`scripts/seo/video_dates.json` holds upload dates, without which a lesson gets no video markup.
`add_search_features.py` writes them into the pages at the end of `run_all.py`. A new tool needs an entry in
`tools.json` and a preview image: `node scripts/make_social_images.mjs <tool>`. `npm run test:seo` checks both.
Every tool also has a small picture of itself in use on the tools page and the projects page (`resources/tool-thumbs`), and the
tools shown on the home page have a large one (`resources/project-previews`). `node scripts/make_tool_previews.mjs [tool]`
takes both. A new tool needs an entry there; zoom in until the picture still reads at 160 px wide.

## Nothing moves while a page loads

Fonts are served from `src/resources/fonts` and the main one is preloaded; the fallbacks in `00_fonts.css`
have the same metrics. `scripts/render_math.mjs` renders the articles' TeX at build time, so articles do not
load MathJax. Every picture has a width and height. A tool whose script fills an area needs that area at its
final size in the HTML or CSS: its real first text, or a height on `:empty` or `:not([style])`. A block that a
script hides starts hidden. `tests/layout-shift.spec.js` measures this on a slow connection and, for every
tool, on a slow phone.
