const { test, expect } = require("@playwright/test");

// Layout and guided tour shared by every optics tool (src/tools/shared/optics/lab.js).
// LAB_TOOLS=interference,fresnel limits the run while working on a few tools.
const ALL = ["geometric_optics", "em_waves", "fresnel", "polarization", "interference", "standing_waves", "interferometers",
  "thin_films", "double_slit", "diffraction", "aperture_propagation", "diffraction_grating", "fourier_optics", "radiometry",
  "gaussian_beams", "fabry_perot", "laser_cavity", "dispersion_pulses", "waveguides", "holography", "nonlinear_optics",
  "quantum_optics", "electro_optics"];
const TOOLS = process.env.LAB_TOOLS ? process.env.LAB_TOOLS.split(",") : ALL;

test.describe.configure({ mode: "parallel" });

async function open(page, tool, query = "") {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
  await page.clock.install();
  await page.goto(`/tools/${tool}/${query}`, { waitUntil: "load" });
  await page.clock.runFor(300);
  return errors;
}
const press = (page, name) => page.evaluate((n) => document.querySelector(`[data-guide=${n}]`).click(), name);

for (const tool of TOOLS) {
  test.describe(tool, () => {
    test("the lab is on the first screen and explained in plain words", async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const errors = await open(page, tool);
      const top = await page.evaluate(() => Math.min(...[...document.querySelectorAll(".canvas-area canvas")]
        .filter((c) => c.offsetParent).map((c) => c.getBoundingClientRect().top)));
      expect(top, "top of the first plot").toBeLessThan(620);
      await expect(page.locator(".keyboard-hint")).toHaveCount(0);
      expect((await page.locator(".tool-header .subtitle").innerText()).length).toBeLessThan(170);
      expect(await page.locator(".optics-idea p").count()).toBeGreaterThanOrEqual(3);
      await expect(page.locator(".optics-idea .idea-trap")).toHaveCount(1);
      expect(errors).toEqual([]);
    });

    for (const width of [1440, 390]) {
      test(`the tour runs to the end without moving the plots at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        const errors = await open(page, tool);
        const count = await page.locator("[data-optics-guide] li").count();
        expect(count).toBeGreaterThanOrEqual(4);
        expect(count).toBeLessThanOrEqual(6);
        const heights = new Set();
        for (let i = 0; i < count; i++) {
          const step = await page.evaluate(() => {
            const li = document.querySelector("li.is-current");
            return {
              title: li.querySelector("h2").textContent,
              view: !li.dataset.view || !!document.querySelector(li.dataset.view)?.offsetParent,
              preset: !li.dataset.use || !!document.querySelector(`[data-preset="${li.dataset.use}"]`),
              sweep: OpticsLab.parseSweep(li.dataset.sweep),
            };
          });
          expect(step.preset, `${step.title}: preset exists`).toBe(true);
          await press(page, "show");
          // A few frames at the start and the end; drawing every frame between them only costs time.
          await page.clock.runFor(100);
          await page.clock.fastForward((step.sweep ? step.sweep.seconds * 1000 : 0) + 500);
          await page.clock.runFor(100);
          expect(await page.evaluate(() => OpticsLab.isMoving()), `${step.title}: sweep finished`).toBe(false);
          if (step.sweep) {
            const [value, pitch] = await page.evaluate((id) => { const r = document.getElementById(id); return [Number(r.value), Number(r.step) || 1e-6]; }, step.sweep.id);
            expect(Math.abs(value - step.sweep.to), `${step.title}: sweep reached its end`).toBeLessThanOrEqual(pitch);
          }
          expect(await page.evaluate((sel) => !sel || !!document.querySelector(sel).offsetParent, await page.locator("li.is-current").getAttribute("data-view")), `${step.title}: plot is visible`).toBe(true);
          heights.add(await page.evaluate(() => Math.round(document.querySelector("[data-optics-guide]").getBoundingClientRect().height)));
          if (i < count - 1) await press(page, "next");
        }
        expect(heights.size, "tour height never changes").toBe(1);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
        expect(errors).toEqual([]);
      });
    }
  });
}

test("a sweep animates a slider and a hand on the slider stops it", async ({ page }) => {
  await open(page, "interference");
  const slider = page.locator("#idphase"), sweep = page.locator(".control-group", { has: slider }).locator(".optics-sweep");
  await sweep.click();
  await page.clock.runFor(2000);
  const moving = Number(await slider.inputValue());
  expect(moving).toBeGreaterThan(20);
  await slider.dispatchEvent("pointerdown");
  await expect(sweep).toHaveAttribute("aria-pressed", "false");
  await page.clock.runFor(1000);
  expect(Number(await slider.inputValue())).toBe(Number(await page.evaluate(() => document.getElementById("idphase").value)));
  expect(await page.evaluate(() => OpticsLab.isMoving())).toBe(false);
});

test("a shared link keeps its settings when the page starts", async ({ page }) => {
  await open(page, "interference", "?ph=90&a2=0.5");
  await expect(page.locator("#idphase")).toHaveValue("90");
  await expect(page.locator("#idamp")).toHaveValue("0.5");
});

test("reduced motion: nothing starts by itself and tour steps jump to their result", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "interference");
  await expect(page.locator("#startStopBtn")).toHaveText(/Start/);
  await press(page, "next");
  await press(page, "show");
  await expect(page.locator("#stat-intensity")).toHaveText("0.000 I₁");
});

test("phone: controls open over the plots and Escape closes them", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "interference");
  const toggle = page.locator(".optics-dock-toggle");
  await expect(page.locator(".options-sidebar")).toBeHidden();
  await toggle.click();
  await expect(page.locator(".options-sidebar")).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  expect((await page.locator(".options-sidebar").boundingBox()).height).toBeLessThan(844 * 0.5);
  await page.keyboard.press("Escape");
  await expect(page.locator(".options-sidebar")).toBeHidden();
  await expect(toggle).toBeFocused();
});

for (const tool of TOOLS) {
  test(`phone: ${tool} shows its first drawing without scrolling, and the tour is one tap away`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/tools/${tool}/`);
    const dock = page.locator(".optics-dock");
    await expect(dock).toBeVisible();
    const seen = await page.evaluate(() => {
      const canvas = [...document.querySelectorAll(".canvas-area canvas")].find((c) => c.offsetParent).getBoundingClientRect();
      return Math.min(canvas.bottom, document.querySelector(".optics-dock").getBoundingClientRect().top) - canvas.top;
    });
    expect(seen).toBeGreaterThan(140);
    await dock.getByRole("button", { name: "Go to the guided tour" }).click();
    const guide = page.locator("[data-optics-guide]");
    await expect(guide.locator("[data-guide=show]")).toBeFocused();
    await expect.poll(async () => {
      const box = await guide.boundingBox(), limit = await dock.boundingBox();
      return box.y >= 0 && box.y + box.height <= limit.y;
    }).toBe(true);
  });
}

test("the tour goes back above the plots when a phone layout becomes wide, and keeps its step", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tools/double_slit/");
  const inPanel = () => page.evaluate(() => !!document.querySelector(".optics-panel [data-optics-guide]"));
  await page.locator("[data-guide=show]").click();
  await page.locator("[data-guide=next]").click();
  await expect(page.locator(".optics-guide-count")).toContainText("2 / 5");
  expect(await inPanel()).toBe(true);
  await page.setViewportSize({ width: 1200, height: 844 });
  await expect.poll(inPanel).toBe(false);
  await expect(page.locator(".optics-guide-count")).toContainText("2 / 5");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(inPanel).toBe(true);
});

for (const [tool, experiments] of [["quantum_optics", ".qo-exp"], ["electro_optics", ".eo-group"]]) {
  test(`phone: the tour follows to the visible plots when ${tool} changes its experiment`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/tools/${tool}/`);
    const select = page.locator(".options-sidebar select").first();
    for (const value of await select.locator("option").evaluateAll((list) => list.map((o) => o.value))) {
      await select.evaluate((s, v) => { s.value = v; s.dispatchEvent(new Event("input", { bubbles: true })); s.dispatchEvent(new Event("change", { bubbles: true })); }, value);
      await expect(page.locator("[data-optics-guide]"), value).toBeVisible();
    }
    expect(await page.locator(experiments).count()).toBeGreaterThan(1);
  });
}

for (const tool of TOOLS) {
  test(`phone: ${tool} doesn't jump while it loads slowly`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.hostname !== "127.0.0.1") return route.abort();
      if (/\.(woff2|js)$/.test(url.pathname)) await new Promise((resolve) => setTimeout(resolve, 150));
      return route.continue();
    });
    await page.addInitScript(() => {
      window.shifts = 0;
      new PerformanceObserver((list) => list.getEntries().forEach((entry) => { window.shifts += entry.value; })).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto(`/tools/${tool}/`);
    await page.waitForTimeout(600);
    expect(await page.evaluate(() => window.shifts)).toBeLessThan(0.03);
  });
}

test("the reel recorder gets the plots without the tour in them", async ({ page }) => {
  await page.setViewportSize({ width: 540, height: 960 });
  await page.addInitScript(() => { window.OPTICS_NO_AUTOPLAY = true; });
  await page.goto("/tools/double_slit/");
  await expect(page.locator("[data-optics-guide]")).toBeVisible();
  await expect(page.locator(".optics-panel [data-optics-guide]")).toHaveCount(0);
});
