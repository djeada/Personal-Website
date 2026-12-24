// Draws the preview pictures of src/tools/optics/index.html from the tools' own canvases.
// Run after a tool's main drawing changes, with the site served on port 8000:
//   node tests/optics/make-hub-pictures.js [tool ...]
const fs = require("fs");
const path = require("path");
const { chromium } = require("@playwright/test");

// crop: [middle x, middle y, width] as fractions of the canvas, for square pictures whose axes would leave the sides empty.
const PICTURES = {
  geometric_optics: { canvas: "benchCanvas" },
  em_waves: { canvas: "viewCanvas" },
  fresnel: { canvas: "canvas" },
  polarization: { canvas: "benchCanvas", preset: "three" },
  interference: { canvas: "canvas" },
  standing_waves: { canvas: "fieldCanvas" },
  interferometers: { canvas: "diagramCanvas" },
  thin_films: { canvas: "waveCanvas" },
  double_slit: { canvas: "schemCanvas" },
  diffraction: { canvas: "schematicCanvas" },
  aperture_propagation: { canvas: "intCanvas", crop: [0.49, 0.47, 0.5] },
  diffraction_grating: { canvas: "waveCanvas" },
  fourier_optics: { canvas: "imgCanvas", crop: [0.46, 0.47, 0.4] },
  radiometry: { canvas: "benchCanvas" },
  gaussian_beams: { canvas: "envCanvas" },
  fabry_perot: { canvas: "bounceCanvas", preset: "glass", play: true },
  laser_cavity: { canvas: "cavityCanvas", preset: "above", play: true },
  dispersion_pulses: { canvas: "travelCanvas" },
  waveguides: { canvas: "fieldCanvas" },
  holography: { canvas: "recCanvas", click: "#focusBackBtn", crop: [0.47, 0.45, 0.6] },
  nonlinear_optics: { canvas: "waveCanvas", crop: [0.5, 0.25, 1] },
  quantum_optics: { canvas: "mzCanvas" },
  electro_optics: { canvas: "pmSpecCanvas" },
};
const OUT = path.join(__dirname, "../../src/tools/optics/pictures");

async function draw(context, tool) {
  const { canvas, preset, play, click, crop } = PICTURES[tool];
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:8000/tools/${tool}/`);
  await page.waitForTimeout(800);
  if (preset) await page.evaluate((p) => document.querySelector(`[data-preset="${p}"]`).click(), preset);
  if (play) {
    await page.evaluate(() => {
      const button = [...document.querySelectorAll(".action-bar button")][0];
      if (!/pause|stop/i.test(button.textContent)) button.click();
    });
    await page.waitForTimeout(2500);
  }
  if (click) await page.locator(click).click();
  const picture = page.locator("#" + canvas);
  await picture.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const url = await picture.evaluate((source, crop) => {
    const out = document.createElement("canvas");
    out.width = 960;
    out.height = 540;
    const ctx = out.getContext("2d");
    const flat = document.createElement("canvas");
    flat.width = flat.height = 1;
    const dot = flat.getContext("2d");
    dot.fillStyle = getComputedStyle(source).backgroundColor;
    dot.fillRect(0, 0, 1, 1);
    dot.drawImage(source, 1, 1, 1, 1, 0, 0, 1, 1);
    const [r, g, b] = dot.getImageData(0, 0, 1, 1).data;
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, 0, 960, 540);
    ctx.imageSmoothingQuality = "high";
    if (crop) {
      const width = crop[2] * source.width, height = width * 9 / 16;
      const top = Math.max(0, crop[1] * source.height - height / 2);
      ctx.drawImage(source, crop[0] * source.width - width / 2, top, width, height, 0, 0, 960, 540);
      return out.toDataURL("image/webp", 0.85);
    }
    const scale = Math.min(960 / source.width, 540 / source.height);
    const w = source.width * scale, h = source.height * scale;
    ctx.drawImage(source, (960 - w) / 2, (540 - h) / 2, w, h);
    return out.toDataURL("image/webp", 0.85);
  }, crop);
  fs.writeFileSync(path.join(OUT, tool + ".webp"), Buffer.from(url.split(",")[1], "base64"));
  await page.close();
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const jobs = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(PICTURES);
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 600, height: 900 }, deviceScaleFactor: 2 });
  await context.route("**/*", (route) => (new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()));
  const work = async () => { for (let tool; (tool = jobs.shift()); ) await draw(context, tool); };
  await Promise.all([work(), work(), work()]);
  await browser.close();
})();
