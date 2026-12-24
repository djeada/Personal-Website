const { test, expect } = require("@playwright/test");

/* Correlation and Covariance, and Mean and Standard Deviation: moving, adding and removing points. */

const frame = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
const number = async (locator) => Number((await locator.textContent()).replace("\u2212", "-"));

async function open(page, tool) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`/tools/${tool}/`, { waitUntil: "domcontentloaded" });
  await expect(page.locator("#stats-grid")).not.toBeEmpty();
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  await frame(page);
  return errors;
}

/* A finger that goes down, moves in steps and stays down until `up` is called. */
async function finger(page) {
  const client = await page.context().newCDPSession(page);
  const send = (type, points) => client.send("Input.dispatchTouchEvent", { type, touchPoints: points });
  return {
    async drag(from, to) {
      await send("touchStart", [from]);
      for (let i = 1; i <= 8; i++) {
        await send("touchMove", [{ x: from.x + (to.x - from.x) * i / 8, y: from.y + (to.y - from.y) * i / 8 }]);
      }
    },
    up: () => send("touchEnd", []),
  };
}

test.describe("correlation", () => {
  const r = (page) => number(page.locator("#r-value"));
  const points = (page) => page.evaluate(() => window.CovarianceLabDebug.points());
  const spot = (page, x, y) => page.evaluate(([px, py]) => window.CovarianceLabDebug.spot(px, py), [x, y]);
  const box = (page) => page.locator("#dataset-points");

  test("dragging a point changes r, the text box and the tables while the button is down", async ({ page }) => {
    const errors = await open(page, "correlation_visualizer");
    const before = await r(page);
    const stats = await page.locator("#stats-grid").textContent();
    const from = await spot(page, 8.5, 31);
    const to = await spot(page, 8.5, 80);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 6 });
    await frame(page);
    expect(await r(page)).toBeGreaterThan(before + 0.3);
    await expect(page.locator("#r-was")).toContainText(String(before));
    expect(await page.locator("#stats-grid").textContent()).not.toBe(stats);
    const moved = (await points(page)).at(-1);
    expect(moved.x).toBeCloseTo(8.5, 0);
    expect(moved.y).toBeGreaterThan(75);
    await expect(box(page)).toHaveValue(new RegExp(`${moved.x}, ?${moved.y}$`));
    await page.mouse.up();
    await page.locator("#undo").click();
    await frame(page);
    expect(await r(page)).toBe(before);
    expect(errors).toEqual([]);
  });

  test("a click on an empty spot adds a point, and it can be removed again", async ({ page }) => {
    await open(page, "correlation_visualizer");
    const count = (await points(page)).length;
    const at = await spot(page, 2, 85);
    await page.mouse.click(at.x, at.y);
    await expect.poll(async () => (await points(page)).length).toBe(count + 1);
    const added = (await points(page)).at(-1);
    expect(added.x).toBeCloseTo(2, 0);
    expect(Math.abs(added.y - 85)).toBeLessThan(1);
    await page.locator("#remove-point").click();
    await expect.poll(async () => (await points(page)).length).toBe(count);
    await page.locator("#add-point").click();
    await expect.poll(async () => (await points(page)).length).toBe(count + 1);
  });

  test("keys move, pick and remove a point", async ({ page }) => {
    await open(page, "correlation_visualizer");
    const start = await points(page);
    await page.locator("#canvas").focus();
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Shift+ArrowUp");
    const moved = await points(page);
    expect(moved.at(-1).y).toBeGreaterThan(start.at(-1).y);
    expect(moved.slice(0, -1)).toEqual(start.slice(0, -1));
    await page.keyboard.press("PageUp");
    await page.keyboard.press("Delete");
    expect((await points(page)).length).toBe(start.length - 1);
    await page.keyboard.press("Control+z");
    await page.keyboard.press("Control+z");
    expect(await points(page)).toEqual(start);
  });

  test("the text box draws by itself, and a mistake keeps the last good picture", async ({ page }) => {
    await open(page, "correlation_visualizer");
    await box(page).fill("1, 1\n2, 2\n3, 3");
    await expect(page.locator("#r-value")).toHaveText("1.00");
    await expect(page.locator("#preset-select")).toHaveValue("custom");
    await box(page).fill("1, 1\n2, 2\n3, x");
    await expect(page.locator("#input-message")).toContainText('Line 3: "x" is not a number.');
    await expect(box(page)).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#r-value")).toHaveText("1.00");
    expect(await points(page)).toHaveLength(3);
    await box(page).fill("1, 3\n2, 2\n3, 1");
    await expect(page.locator("#r-value")).toHaveText("\u22121.00");
    await expect(box(page)).not.toHaveAttribute("aria-invalid", "true");
  });

  test("every example can be chosen and gives a result", async ({ page }) => {
    const errors = await open(page, "correlation_visualizer");
    const keys = await page.locator("#preset-select option:not([disabled])").evaluateAll((all) => all.map((option) => option.value));
    expect(keys.length).toBeGreaterThanOrEqual(8);
    for (const key of keys) {
      await page.locator("#preset-select").selectOption(key);
      await frame(page);
      expect(Math.abs(await r(page)), key).toBeLessThanOrEqual(1);
    }
    expect(errors).toEqual([]);
  });
});

test.describe("spread", () => {
  const values = (page) => page.evaluate(() => window.SpreadLabDebug.values());
  const dot = (page, key, index) => page.evaluate(([k, i]) => window.SpreadLabDebug.dot(k, i), [key, index]);
  const screenX = (page, value) => page.evaluate((v) => window.SpreadLabDebug.screenX(v), value);
  const result = async (page, key) => {
    const cells = page.locator(`#result-table [data-series="${key}"] b`);
    return { mean: await number(cells.nth(0)), median: await number(cells.nth(1)), std: await number(cells.nth(2)) };
  };

  test("pulling one dot far out moves mean and sigma while the median stays", async ({ page }) => {
    const errors = await open(page, "spread_visualizer");
    const before = await result(page, "a");
    const other = await result(page, "b");
    expect(before).toEqual({ mean: 50, median: 50, std: 4.9 });
    const from = await dot(page, "a", 12);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(await screenX(page, 78), from.y + 40, { steps: 8 });
    await frame(page);
    const after = await result(page, "a");
    expect(after.median).toBe(50);
    expect(after.mean).toBeGreaterThan(51);
    expect(after.std).toBeGreaterThan(8);
    expect(await result(page, "b")).toEqual(other);
    const small = page.locator('#result-table [data-series="a"] small');
    await expect(small.nth(1)).toHaveText("same");
    await expect(small.nth(0)).toHaveText(/^\+1\.\d$/);
    const moved = (await values(page)).a[12];
    expect(Math.abs(moved - 78)).toBeLessThan(0.5);
    await expect(page.locator("#dataset-a")).toHaveValue(new RegExp(`, ${moved}$`));
    await page.mouse.up();
    await frame(page);
    await page.locator("#undo").click();
    await frame(page);
    expect(await result(page, "a")).toEqual(before);
    await expect(page.locator("#preset-select")).toHaveValue("same-center-different-spread");
    expect(errors).toEqual([]);
  });

  test("the axis stands still while a dot is held", async ({ page }) => {
    await open(page, "spread_visualizer");
    const range = () => page.evaluate(() => window.SpreadLabDebug.range());
    const before = await range();
    const from = await dot(page, "b", 12);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 400, from.y, { steps: 5 });
    expect(await range()).toEqual(before);
    expect((await values(page)).b[12]).toBe(before.max);
    await page.mouse.up();
    // Once released there is room again to pull further.
    await expect.poll(async () => (await range()).max).toBeGreaterThan(before.max);
  });

  test("a click beside the dots adds a value to that dataset, and it can be removed", async ({ page }) => {
    await open(page, "spread_visualizer");
    const at = await dot(page, "b", 0);
    await page.mouse.click(await screenX(page, 74), at.y);
    await expect.poll(async () => (await values(page)).b.length).toBe(14);
    expect(Math.abs((await values(page)).b[13] - 74)).toBeLessThan(0.5);
    expect((await values(page)).a).toHaveLength(13);
    await expect(page.locator("#message-b")).toHaveText("14 values");
    await page.locator("#remove-point").click();
    await expect.poll(async () => (await values(page)).b.length).toBe(13);
    await page.locator("#add-point").click();
    await expect.poll(async () => Object.values(await values(page)).flat().length).toBe(27);
  });

  test("keys move, pick and remove a dot", async ({ page }) => {
    await open(page, "spread_visualizer");
    const start = await values(page);
    await page.locator("#canvas").focus();
    await page.keyboard.press("ArrowRight");
    expect((await values(page)).a[12]).toBeGreaterThan(58);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Shift+ArrowLeft");
    const moved = await values(page);
    expect(moved.b).not.toEqual(start.b);
    await page.keyboard.press("Delete");
    expect((await values(page)).b).toHaveLength(12);
    for (let i = 0; i < 4; i++) await page.keyboard.press("Control+z");
    expect(await values(page)).toEqual(start);
  });

  test("the text boxes draw by themselves, and a mistake keeps the last good picture", async ({ page }) => {
    await open(page, "spread_visualizer");
    await page.locator("#dataset-a").fill("1 2 3 4 90");
    await expect(page.locator('#result-table [data-series="a"] b').nth(0)).toHaveText("20.0");
    await page.locator("#dataset-a").fill("1 2 3 four 90");
    await expect(page.locator("#message-a")).toContainText('"four" is not a number.');
    expect((await values(page)).a).toEqual([1, 2, 3, 4, 90]);
    await page.locator("#dataset-a").fill("7");
    await expect(page.locator("#message-a")).toContainText("At least 2 values are needed. There is 1 now.");
    await page.locator("#dataset-a").fill("7, 9");
    await expect(page.locator("#message-a")).toHaveText("2 values");
    await expect(page.locator("#remove-point")).toBeDisabled();
  });

  test("the legend shows and hides each part", async ({ page }) => {
    const errors = await open(page, "spread_visualizer");
    const picture = () => page.locator("#canvas").evaluate((canvas) => canvas.toDataURL());
    for (const id of ["mean", "median", "std", "normal", "points", "iqr", "dataset-a"]) {
      const before = await picture();
      await page.locator(`label:has(#show-${id})`).click();
      await frame(page);
      expect(await picture(), id).not.toBe(before);
    }
    await expect(page.locator("#stats-grid th[scope=col]")).toHaveText(["B", "B", "B"]);
    await page.locator("label:has(#show-dataset-b)").click();
    await expect(page.locator("#stats-grid")).toBeEmpty();
    expect(errors).toEqual([]);
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  for (const [tool, find] of [
    ["correlation_visualizer", () => ({ at: window.CovarianceLabDebug.spot(8.5, 31), data: JSON.stringify(window.CovarianceLabDebug.points()) })],
    ["spread_visualizer", () => ({ at: window.SpreadLabDebug.dot("a", 12), data: JSON.stringify(window.SpreadLabDebug.values()) })],
  ]) {
    test(`${tool}: a finger moves a point without scrolling the page`, async ({ page }) => {
      await open(page, tool);
      await page.locator("#canvas").evaluate((canvas) => canvas.scrollIntoView({ block: "center", behavior: "instant" }));
      await frame(page);
      const { at, data } = await page.evaluate(find);
      const scroll = await page.evaluate(() => scrollY);
      const hand = await finger(page);
      await hand.drag(at, { x: at.x + 40, y: at.y - 90 });
      await frame(page);
      expect((await page.evaluate(find)).data).not.toBe(data);
      expect(await page.evaluate(() => scrollY)).toBe(scroll);
      await hand.up();
    });

    test(`${tool}: a finger beside the points scrolls the page`, async ({ page }) => {
      await open(page, tool);
      await page.locator("#canvas").evaluate((canvas) => canvas.scrollIntoView({ block: "center", behavior: "instant" }));
      await frame(page);
      const box = await page.locator("#canvas").boundingBox();
      const scroll = await page.evaluate(() => scrollY);
      const hand = await finger(page);
      await hand.drag({ x: box.x + 12, y: box.y + 200 }, { x: box.x + 12, y: box.y + 60 });
      await hand.up();
      await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(scroll + 40);
    });

    test(`${tool}: every control is large enough and nothing sticks out`, async ({ page }) => {
      await open(page, tool);
      const small = await page.locator(".lab-layout :is(button, select, summary, .legend-toggle)").evaluateAll((all) => all
        .filter((el) => el.checkVisibility() && el.getBoundingClientRect().height < 43.5)
        .map((el) => `${el.id || el.textContent.trim()} ${el.getBoundingClientRect().height}`));
      expect(small).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    });
  }
});

for (const tool of ["correlation_visualizer", "spread_visualizer"]) {
  test(`${tool}: chart and result fit on one screen, and nothing moves during a change`, async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await open(page, tool);
    for (const part of [".result-panel", "#canvas", ".point-bar"]) {
      const box = await page.locator(part).boundingBox();
      expect(box.y + box.height, part).toBeLessThanOrEqual(768);
    }
    await page.evaluate(() => {
      window.__moved = 0;
      new PerformanceObserver((list) => list.getEntries().forEach((entry) => { window.__moved += entry.value; })).observe({ type: "layout-shift" });
    });
    await page.locator("#canvas").focus();
    for (let i = 0; i < 12; i++) await page.keyboard.press("Shift+ArrowRight");
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => window.__moved)).toBeLessThan(0.001);
  });
}
