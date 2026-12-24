# Optics tool developer guide

This guide covers the shared foundation for the optics tools: `core.js` (numerics), `ui.js` (browser helpers) and the classes in `../optics-lab-theme.css`. Read the header comment of each file for the full API. Physics models stay pure and DOM-free. Everything else is page glue.

## 1. Page skeleton

Copy `src/tools/fresnel/index.html` into `src/tools/<tool>/index.html` and keep these parts verbatim, changing only the text:

- `<head>`: `<script src="../shared/optics/early.js"></script>` (first line, before the ads), the adsbygoogle `<script async>`, `<title>`, meta description and keywords, icon, font preconnects, the stylesheets **in this order**: `../../resources/style.css`, `../shared/base.css`, `../shared/simulation.css`, `style.css`, `../shared/array-visualizer-theme.css`, `../shared/optics-lab-theme.css`, `../shared/grimoire.css` (always last), then the viewport meta, the canonical link `https://adamdjellouli.com/tools/<tool>/` and the JSON-LD `structured-data` block.
- `<body class="tool-page tool-simulation tool-array-visualizer tool-optics-lab">`, the whole `<nav>` (including `#dark-mode-button` and the Google CSE), and the whole `<footer>`, which contains the copyright script and `<script src="/app.js">`. `/app.js` adds `body.dark-mode` from the cookie and runs the theme toggle.
- Do not use a `<nav>` element inside `<main>` (e.g. for related-tool links): the site-wide `nav` styles apply to it and break layout. The related tools are the last child of `<main>`: `<section aria-labelledby="related-h" class="optics-related">` with an `h2` and a list of `<li><a>Name</a><span>what it adds</span></li>`. `lab.css` styles it; do not add rules for it in the tool.
- `<main class="tool-main">` → `header.tool-header`, `.stats-bar`, then `section.tool-content` with `aside.options-sidebar` (controls) and `div.canvas-area` (plots), then `.help-box` and the teaching and explanation sections.
- Scripts at the end of `<body>`, after the footer, in this order:

```html
<script src="../shared/base.js"></script>
<script src="../shared/optics/core.js"></script>      <!-- window.OpticsModels.core -->
<script src="../shared/optics/ui.js"></script>        <!-- window.OpticsUI -->
<script src="../shared/optics/<model>.js"></script>   <!-- window.OpticsModels.<model> -->
<script src="app.js"></script>
```

A model that needs core should use `const core = (typeof require === "function" && typeof module === "object") ? require("./core.js") : self.OpticsModels.core;` inside its UMD factory. Load core.js before the model.

## 2. Plot panels

```html
<div class="optics-plot-grid">                     <!-- 2 cols; add .cols-3; stacks < 760 px -->
  <div class="optics-panel wide">                  <!-- .wide / .span-all = full row -->
    <h3 class="optics-panel-title">Detector line cut <span class="optics-badge">paraxial</span></h3>
    <canvas id="cutCanvas" class="optics-canvas"></canvas>
    <p class="optics-caption">What is plotted, normalisation, what is schematic.</p>
  </div>
</div>
<p class="optics-warning" id="regimeWarn" hidden>Fresnel number ≈ 0.5: far-field model not valid.</p>
<dl class="optics-readouts"><div><dt>Fringe spacing</dt><dd id="rSpacing">—</dd></div></dl>
<div class="optics-table-scroll"><table class="optics-data-table">…</table></div>
<div id="exportHost"></div>
```

- Use `class="optics-canvas"` on new canvases. Do not use a bare `.canvas-container > canvas`: the legacy rule caps it at 760 px with margins. Canvases are **always dark** in both site themes. Draw them with `OpticsUI.palette().canvas` (`CANVAS_PALETTE`), never with DOM text tokens. It is the grimoire night palette: background `#0c0d10` (plot panel `#0e0f13`), grid hairlines in bone at low alpha, axes and labels in bone (`#e9e4d8`, muted `#a7a294`), cursor and markers in candle gold `#c8a55a`, warnings in ember, and `scrim` behind in-plot labels and legends. `series` runs gold, verdigris, moonlight, rose, ember, heather, lichen; pair it with `dashes` so curves stay distinct without colour. The CSS background of `.optics-canvas` is `--optics-canvas-bg`, which matches it. No glows, gradients or rounded frames on canvases; wavelength colours from `wavelengthToRGB` are physical data and stay as they are.
- `setupCanvas` calls `draw` **immediately**, so declare everything `draw` reads (state, describeCanvas handles) before you call it.

```js
const UI = OpticsUI, core = OpticsModels.core;
let map;
const cut = UI.setupCanvas(document.getElementById("cutCanvas"), { aspect: 2.2, minHeight: 220, draw(ctx, w, h) {
  map = UI.plot(ctx, { x: 0, y: 0, w, h }, { x: { min: -15, max: 15, label: "y", unit: "mm" }, y: { min: 0, max: 1.05, label: "I/I₀" },
    series: [{ xs, ys, label: "model" }, { xs, ys: ref, label: "reference", dash: [7, 4] }], cursor: { x: cx, label: "…" }, markers: [{ x: y1, label: "1st zero" }] });
}});
canvas.addEventListener("pointermove", e => { const p = UI.pointer(e, canvas);   // never getBoundingClientRect: the drawing may be enlarged
  if (map.contains(p.x, p.y)) { cx = map.pxToX(p.x); cut.redraw(); } });
```

- **Size**: `setupCanvas` enlarges the whole drawing on large screens, so 12px text in `draw` grows with the plot. Read positions with `UI.pointer(event, canvas)`, which returns drawing coordinates.
- **Text**: `ctx.fillText` keeps labels inside the canvas, gives light text a dark outline, and writes `n_eff` with a real subscript. `lab.js` does the same subscripts in notes, readouts and tables, so write `n_eff` in both.
- **Key and labels**: `UI.plot` puts the key above the frame. Marker and cursor labels move to a spot that covers no curve. A tool that writes its own names on the curves passes their boxes in `keepClear(map)`, and `avoid` lists x values of its own vertical lines. While a drawing moves, a label stays in place. Bars or bands behind the curves go into `under(map)`; do not call `plot` twice for one frame.
- Plots next to each other need the same `aspect`, `minHeight` and `maxHeight`.

Keep the plot data in the units of the axis labels (for example mm). Convert from SI at that boundary.

## 3. Controls, state, export, accessibility

```js
UI.enhanceAllSliders(document.querySelector(".options-sidebar"));   // or UI.enhanceSlider(el, {unit:"nm", format, parse})
const ctl = UI.bindControls({ lambda: "#lambdaSlider", n2: "#n2Slider", pol: "radio:pol", log: "#logBox" }, () => { url.update(); render(); });
const url = UI.urlState({ get: ctl.get, set: ctl.set });            // restores in a microtask; url.ready is a Promise
UI.addExportBar(document.getElementById("exportHost"), { name: "fresnel", url, getState: ctl.get,
  getCSV: () => ({ headers: ["theta (deg)", "Rs", "Rp"], rows }), canvases: [cut.canvas], caption: () => "n1 = 1, n2 = 1.5" });
const desc = UI.describeCanvas(canvas, "summary text", { label: "Short name of the figure" }); desc.update("Quantitative summary …");
const loop = UI.createLoop((dt, t) => { phase += omegaDisplay * dt; draw(); }, { onChange: running => setButton(running) });
if (UI.prefersReducedMotion()) { /* do not autostart; keep Start + Step (loop.stepOnce()) + Reset */ }
UI.onThemeChange(() => { /* redraw DOM-coloured things */ });
```

- The number box syncs when code does `slider.value = x`, because `enhanceSlider` wraps the setter. Committing a value in the box fires `input` and `change` on the slider, so existing listeners keep working.
- URL keys are the `bindControls` keys, so keep them short and stable. State lives in the query string, which leaves `#anchors` free.
- Put the export bar and readouts **outside** the canvas. Every plotted quantity needs a text equivalent through describeCanvas or readouts.

## 4. Teaching section (markup and classes)

```html
<section class="optics-teaching" aria-labelledby="learn-h">
  <h2 id="learn-h">Learn with this tool</h2>
  <div class="optics-teaching-grid">
    <div class="optics-objectives"><h3>Learning objectives</h3><ul><li>…</li></ul></div>
    <div class="optics-prereqs"><h3>Prerequisites</h3><ul><li><a href="../fresnel/">Fresnel coefficients</a></li></ul></div>
  </div>
  <div class="optics-model"><h3>Model</h3><p>…</p>
    <dl class="optics-symbols"><dt>λ₀</dt><dd>vacuum wavelength</dd></dl>
    <details class="optics-derivation"><summary>Derivation</summary>…</details></div>
  <div class="optics-exercise-list">
    <article class="optics-exercise"><h4>Exercise 1 — …</h4>
      <ol class="optics-steps">
        <li class="optics-step" data-step="predict">…</li><li class="optics-step" data-step="test">…</li>
        <li class="optics-step" data-step="measure">…</li><li class="optics-step" data-step="explain">…</li>
      </ol>
      <details class="optics-answer"><summary>Show answer</summary>…</details></article>
  </div>
  <div class="optics-worked-example"><h3>Worked example</h3>…</div>
  <div class="optics-limits"><h3>When the model fails</h3>…</div>
  <div class="optics-references"><h3>References</h3>…</div>
</section>
```

Include at least one limiting-case exercise. State what the solver models and what the prose only mentions.

### Readable math and results

- Keep the readouts as a `dl.optics-readouts`, with a `div` around each `dt`/`dd` pair. The shared theme stacks the label above the value in a card; put context such as the measurement plane in a separate `.optics-readout-note` span. Group long result lists under descriptive headings.
- Wrap each glossary `dt`/`dd` pair in `div.optics-symbol`. The theme separates rows and stacks the term and definition on phones.
- Author math in LaTeX using `<span class="optics-inline" data-tex="...">` for inline symbols and short expressions, or `<div class="optics-equation" data-tex="...">` for display equations. Escape HTML attribute characters, including `&` in matrix column separators. Group related display equations in `.optics-equation-card` with a `.optics-equation-label`.
- Run `npm run math:optics` after changing a formula. It uses the locked KaTeX dependency to write native MathML into each marked element, keeping its LaTeX source in `data-tex`. Commit the rendered HTML. No runtime CDN, font download or JavaScript renderer is needed. Unknown TeX commands fail the render command rather than reaching the page.
- Split long formulas into named steps. Display equations can scroll within their own container on narrow screens; the page itself must stay within the viewport. Keep explanatory paragraphs short and define symbols beside the model.

## 5. Conventions (identical across all tools)

- **SI internally** (m, s, rad, W). Convert nm, mm and degrees only at the UI boundary with `core.units`, and format output with `core.formatSI(v, "m")`.
- **Time convention** `E(r,t) = Re{E₀ exp[i(k·r − ωt)]}`. A decaying wave has `Im k > 0`, and a principal `complex.sqrt` with the `Im kz ≥ 0` branch is chosen explicitly (see fresnel.js). λ always means the vacuum wavelength λ₀. The medium wavelength is `λ₀/n`, and the frequency is the same in every medium.
- **s/p bases** (fresnel.js): s means E ∥ ŷ; p means H ∥ ŷ with `ê_p = (ŷ × k̂)`, so `r_p = −r_s` at normal incidence. The interface is z = 0 and the plane of incidence is x–z. Power transmission uses the flux factor: `T = Re(kz2)/kz1 · |t|²`.
- **Jones/Stokes** (polarization.js): `J = [Ex, Ey]`, `S3 = 2 Im(Ex* Ey)`. `S3 > 0` means counter-clockwise rotation when looking toward the source. This tool calls it *right-handed* (IEEE/helicity). Say so wherever you name a handedness. A retarder adds phase `e^{iΓ}` on the slow axis, and global phases are dropped.
- **Beams**: `w` is the 1/e² intensity radius, `zR = π n w0²/λ0`, and `q = z + i zR`. ABCD for rays `[y, θ]` uses `core.mat2`, and `mat2.chain([Mlast, …, Mfirst])` is the product as written.
- **Amplitudes**: fields are peak phasor amplitudes, so the time-averaged intensity is `I = n ε0 c |E0|²/2`. Label any RMS value explicitly. Label every plot as peak-normalised, power-normalised or absolute.
- **FFT**: forward `Σ x e^{−2πikn/N}` is unnormalised and inverse has 1/N (numpy). Use `fftFreq(N, dx)` in unshifted order, and apply `fftshift` only for display. 2D arrays are row-major `a[iy*nx+ix]`. `imageFromArray` draws iy = 0 at the **bottom** by default.
- **Colour**: `viridis` or `inferno` for intensity, `diverging` for signed fields (use symmetric ±max), and `twilight`/`hsv` for phase, with NaN masking where the amplitude is ≈ 0. Always draw a colourbar. With log scaling, give the floor in the label.
- **Randomness**: use `core.createRng(seed)`, never `Math.random`, for anything shown as a result.

## 6. Tests and checks

- Pure tests go in `tests/optics/<tool>.test.js` (node:test and assert/strict, requiring `../../src/tools/shared/optics/<model>.js`). Test analytic benchmarks, conservation, symmetry, limits and convergence, not copies of the formulas. Run them with `npm run test:optics`, which must stay green.
- Check the browser with Playwright (`@playwright/test` is installed, and the server is `python3 -m http.server 8000 --directory src`). Test at 390, 768 and 1440 px and at deviceScaleFactor 2 in both themes: set the cookie `darkMode=true` for dark. Check for no console errors, no horizontal scroll (`scrollWidth ≤ clientWidth`), and `canvas.width ≈ clientWidth × dpr`. Also check presets, reset and pause, URL restore, and that readouts match the rendered minima and peaks. Look at the screenshots.
- `npx playwright test tests/tool-layout.spec.js` must still pass.
- **Do not edit `src/core/tools.html` or the sitemap.** The lead registers new tools there.


## Lab layout and guided tour (`lab.css`, `lab.js`)

Every optics tool has `optics-lab` in its body class, loads `../shared/optics/lab.css` just before `grimoire.css`, and loads `../shared/optics/lab.js` right after `app.js`. The rules:

- **The lab is on the first screen.** The header is a title and one plain sentence (`.subtitle`, no formulas, no bold). There is no `.keyboard-hint`; put such tips in the "How to use this tool" `<details class="help-box">`.
- `.canvas-area` starts with the guided tour, then the `.action-bar` with the play button when the main plot is animated, then the main plot. On a 1440 x 900 screen the first canvas starts above 620 px.
- The play button carries `data-play`. Add `data-autoplay` when the animation only moves time. Never autoplay something that changes a setting. Autoplay respects reduced motion.
- **The sidebar is short.** Each group is a `<details class="option-card">` with `<summary><h3>Name</h3><span class="group-hint">what is inside</span></summary>`. Leave open only the experiments and the one or two groups a beginner needs. The hint of a closed group must name every control that a worksheet names. `lab.js` opens a closed group when a tour step uses it, when a shared link changed something in it, and when the visitor comes from a worksheet.
- Experiments are one list with one line each. Units stand in the number box, not in the label too.
- **Captions**: the first sentence says what the plot shows. The rest folds behind "More" when the caption is long. A second caption for the same plot has `data-continues` and opens with the first.
- Every slider with a number box gets a sweep button by itself. `data-no-sweep` on the range opts out (random seeds, sample counts, animation speed).

### Tour markup

Copy it from `interference/index.html`. Four to six `<li>` steps, each with an `h2`, a `.guide-ask` and a `.guide-see`:

| attribute on `<li>` | meaning |
| --- | --- |
| `data-use="beating"` | press this preset first (not `data-preset`: the tools treat every such element as a button) |
| `data-set="id=value, box=on"` | then set these controls (range, select, or checkbox with `on`/`off`) |
| `data-sweep="id:from:to:seconds"` | then glide this slider once, 3 to 7 seconds |
| `data-view="#canvasId"` | the plot to watch; it is scrolled into view when it is off screen |

`.guide-ask` sets up one change and asks for a prediction, without giving the answer away. `.guide-see` says what happened, with the number the reader can find on the page, and why. Both are two or three short sentences for a curious reader who has not met the symbols yet: say what a thing is before you name it. Every number must match a readout in that state. The answer replaces the question when the reader presses "Show me". All steps share one grid cell, so the panel keeps the height of its longest step.

### `.optics-idea`

The first block after the "What is going on" heading: two or three short paragraphs in plain words, no formulas, and one `.idea-trap` paragraph with the most common mistake. The formal objectives, model, exercises, limits and references follow.

## Embeds, "Use in class" and worksheets

All of this comes from the shared files. A tool only needs the `early.js` line in its head, one `OpticsUI.urlState({get, set})` call, and `.stats-bar` and `.tool-content` as direct children of `<main>`.

- **`?embed=1`** hides the navigation, footer, header, tour and explanations, and adds a title bar with an "Open full page" link that carries the current setup. `early.js` must run before the ads tag: it adds a content policy that stops scripts from other sites, so an embed shows no ads. The canonical link stays the full page. Don't test for an empty `location.search` to find out whether a setup was given; use the return value of `url.load()`, because `embed=1` can stand alone.
- **"Use in class"** is added by `lab.js` below `.tool-content`. It holds the link to the current setup and the iframe code, both refreshed by the `optics:state` event of `ui.js`. Hide new page chrome in the `html.optics-embed` rules of `lab.css`.
- **The hub** is `src/tools/optics/index.html`. A new tool needs an entry there, in the order of the tools page, and a picture: `node tests/optics/make-hub-pictures.js <tool>` with the site on port 8000.
- **Worksheets** are `src/tools/optics/worksheets/<tool>.html` with the key in `<tool>_answers.html`. A setup link has `data-setup="A"` and the full state in its address. Numbers a student sets are marked `data-given="id"`, expected results `data-answer="id"`. `tests/optics/worksheet-answers.js` computes both from the setup links with the tools' own models, and `tests/optics/worksheets.test.js` fails when a page shows anything else. List a new worksheet in `WORKSHEETS` in `lab.js`, in the hub, and in the two test files. Words in “curly quotes” in the steps must be labels that exist in the tool. Each worksheet prints on two A4 pages. `src/tools/optics/worksheet.js` keeps typed answers when the tab is reloaded and prints long ones in full.
- **Phones**: `early.js` puts the tour right under the first drawing at 620 px and below, so that the simulation is on the first screen, and the bar at the bottom has a "Tour" button. The first `.optics-panel` with a canvas is the one it uses.
- `tests/optics-class.spec.js` checks embeds, copied links, the hub and the worksheets for all tools.
