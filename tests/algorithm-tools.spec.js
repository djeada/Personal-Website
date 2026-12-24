const { test, expect } = require("@playwright/test");

test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) => (new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()));
  page.errors = [];
  page.on("pageerror", (error) => page.errors.push(error.message));
});
test.afterEach(async ({ page }) => {
  expect(page.errors).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("sorting plays to the end, steps back and scrubs", async ({ page }) => {
  await page.goto("/tools/sorting/#algorithm=quick&values=5,2,9,1");
  await expect(page.locator("#algorithm-name")).toHaveText("Quick Sort");
  await expect(page.locator("#array-values")).toHaveValue("5, 2, 9, 1");
  await expect(page.locator("#step-back")).toBeDisabled();
  await page.locator("#step").click();
  await expect(page.locator("#operation-label")).toContainText("1, as the pivot");
  await expect(page.locator("#code .is-current")).toHaveText("    pivot = a[hi]");
  await page.locator("#step-back").click();
  await expect(page.locator("#step-count")).toHaveText(/^0 \//);
  await page.locator("#speed").fill("10");
  await page.locator("#start").click();
  await expect(page.locator("#operation-label")).toHaveAttribute("data-done", "true");
  await expect(page.locator("#start")).toHaveText("Replay");
  await expect(page.locator("#step")).toBeDisabled();
});

test("sorting race finishes and a lane loads its algorithm", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/tools/sorting/");
  await page.locator("#race-start").click();
  await expect(page.locator("#race-start")).toHaveText("Race again");
  await expect(page.locator(".lab-lane", { hasText: "1st" }).first()).toBeVisible();
  await page.locator(".lab-lane", { hasText: "Heap" }).click();
  await expect(page.locator("#algorithm")).toHaveValue("heap");
  await expect(page.locator("#code")).toContainText("def heap_sort(a):");
});

test("invalid values are refused and the array is kept", async ({ page }) => {
  await page.goto("/tools/sorting/#algorithm=merge&values=3,1,2");
  await page.locator("#array-values").fill("3, x, 1000");
  await page.locator("#apply-values").click();
  await expect(page.locator(".toast")).toContainText("whole numbers from 0 to 999");
  await page.locator("#algorithm").selectOption("bubble");
  await expect(page.locator("#array-size")).toHaveValue("3");
});

test("searching finds, misses and compares", async ({ page }) => {
  await page.goto("/tools/searching/#algorithm=binary&values=8,2,6,4&target=6");
  await page.locator("#scrub").evaluate((bar) => { bar.value = bar.max; bar.dispatchEvent(new Event("input")); });
  await expect(page.locator("#operation-label")).toHaveText("Found 6 at index 2 after 2 checks.");
  await expect(page.locator("#compare-body tr").nth(1)).toContainText("Binary Search");
  await expect(page.locator("#compare-body tr").nth(1).locator("td")).toHaveText(["2.0", "3", "3"]);
  await page.locator("#missing-target").click();
  await page.locator("#scrub").evaluate((bar) => { bar.value = bar.max; bar.dispatchEvent(new Event("input")); });
  await expect(page.locator("#operation-label")).toContainText("is not in the array");
  await page.locator("#algorithm").selectOption("linear");
  await expect(page.locator("#sorted-note")).toContainText("as entered");
});

test("cache simulator explains misses and loads a better design", async ({ page }) => {
  await page.goto("/tools/cache_simulator/");
  await page.locator('[data-pattern="two"]').click();
  await page.locator("#step").click();
  await expect(page.locator("#why")).toContainText("First visit");
  await page.locator("#scrub").evaluate((bar) => { bar.value = bar.max; bar.dispatchEvent(new Event("input")); });
  await expect(page.locator("#rate")).toHaveText("0.0%");
  await expect(page.locator("#why")).toContainText("Conflict miss");
  await page.getByRole("button", { name: "4-word blocks, 2 per set: 75% hits" }).click();
  await expect(page.locator("#assoc")).toHaveValue("2");
  await page.locator("#scrub").evaluate((bar) => { bar.value = bar.max; bar.dispatchEvent(new Event("input")); });
  await expect(page.locator("#rate")).toHaveText("75.0%");
  await page.locator('[data-pattern="custom"]').click();
  await page.locator("#custom").fill("0, 999");
  await page.locator("#use-custom").click();
  await expect(page.locator(".toast")).toContainText("from 0 to 255");
});

const paste = (page, selector, text) => page.locator(selector).first().evaluate((input, value) => {
  const data = new DataTransfer();
  data.setData("text", value);
  input.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
}, text);

test("eigenvalues: complex pairs, 4x4 matrices, fractions and the working", async ({ page }) => {
  await page.goto("/tools/eigenvalues/");
  await page.locator('[data-preset="rotation"]').click();
  await expect(page.locator(".lambda-pill")).toHaveText("λ = ±1i");
  await expect(page.locator(".complex-note")).toContainText("by 90°");
  await paste(page, "#matrix-input input", "1/2\t0\t0\t0\n0\t2\t0\t0\n0\t0\t3\t0\n0\t0\t0\t4");
  await expect(page.locator("#output-eigenvalues-analytical")).toHaveValue("0.5, 2, 3, 4");
  await expect(page.locator("#working-steps")).toContainText("add up to the trace, 9.5, and multiply to the determinant, 12");
  await paste(page, "#matrix-input input", "1 2 3\n4 5 6");
  await expect(page.locator("#input-status")).toContainText("square matrix");
});

test("matrix multiplication: 6 by 6 fits a phone and shows every cell", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tools/matrix_multiplication/");
  const identity = Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, j) => (i === j ? 1 : 0)).join("\t")).join("\n");
  const counting = Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, j) => 6 * i + j + 1).join("\t")).join("\n");
  await paste(page, "#matrix-a input", identity);
  await paste(page, "#matrix-b input", counting);
  await expect(page.locator("#matrix-result .result-cell")).toHaveText(counting.split(/\s/));
  await expect(page.locator("#working-steps li")).toHaveCount(36);
});

test("filters: None really turns the filter off", async ({ page }) => {
  await page.goto("/tools/filters/");
  await page.locator('[data-preset="lowpass_demo"]').click();
  await expect(page.locator("#harmonic-summary")).toContainText("Cut to under 71%");
  await page.locator("#filter").selectOption("none");
  await expect(page.locator("#harmonic-summary")).toContainText("output equals the input");
  await expect(page.locator("#harmonics tr").first().locator("td").nth(2)).toHaveText("100%");
});

const toEnd = (page) => page.locator("#scrub").evaluate((bar) => { bar.value = bar.max; bar.dispatchEvent(new Event("input")); });

test("numerical methods: every method runs, and links open the right problem", async ({ page }) => {
  await page.goto("/tools/numerical_methods/");
  await expect(page.locator("#method-name")).toHaveText("Heun's method");
  for (let i = 0; i < 3; i++) await page.locator("#step").click();
  await expect(page.locator("#operation-label")).toContainText("This gives y = 0.22195. Off by 0.01.");
  await expect(page.locator("#exact")).toHaveText("0.231969");
  await expect(page.locator("#code .is-current")).toHaveText("        y += h * (k1 + k2) / 2");
  await expect(page.locator("#values-body tr.is-current")).toContainText("0.1539");
  const answers = { euler: /y\(4\) ≈/, rk4: /y\(4\) ≈/, picard: /Pass 4/, midpoint: /estimate is 0\.69121/, trapezoid: /estimate is 0\.69702/, simpson: /estimate is 0\.6932539/, forward: /h = 0\.00625/, backward: /h = 0\.00625/, central: /h = 0\.00625/ };
  for (const [method, text] of Object.entries(answers)) {
    await page.locator("#method").selectOption(method);
    await toEnd(page);
    await expect(page.locator("#operation-label")).toHaveText(text);
    await expect(page.locator("#step")).toBeDisabled();
  }
  await page.goto("/tools/numerical_methods/#method=picard&f=x%2By&from=0&to=1&y=1&n=3");
  await expect(page.locator("#values-body tr").last()).toContainText("1 + x + x² + x³/3 + x⁴/24");
});

test("numerical methods: mistakes are explained and the last result stays", async ({ page }) => {
  await page.goto("/tools/numerical_methods/#method=simpson");
  await page.locator("#count").fill("5");
  await expect(page.locator("#problem-error")).toContainText("even number");
  await page.locator("#count").fill("6");
  await expect(page.locator("#problem-error")).toBeEmpty();
  await page.locator("#formula").fill("1/(x-1)");
  await expect(page.locator("#problem-error")).toContainText("no finite value at x = 1");
  await page.locator("#formula").fill("sinx");
  await expect(page.locator("#problem-error")).toContainText("sin(x)");
  await expect(page.locator("#values-body tr")).toHaveCount(7);
});

test("numerical methods: plays to the end and the plot can be dragged", async ({ page }) => {
  await page.goto("/tools/numerical_methods/#method=central");
  await page.locator("#speed").fill("6");
  await page.locator("#start-run").click();
  await expect(page.locator("#operation-label")).toHaveAttribute("data-done", "true");
  await expect(page.locator("#start-run")).toHaveText("Replay");
  await page.locator("#plot").evaluate((plot) => plot.scrollIntoView({ block: "center", behavior: "instant" }));
  const box = await page.locator("#plot").boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + 100, { steps: 5 });
  await page.mouse.up();
  expect(Number(await page.locator("#point").inputValue())).toBeGreaterThan(2.1);
});

test("filters: opens on a worked example with a filter that changes the wave", async ({ page }) => {
  await page.goto("/tools/filters/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#filter")).toHaveValue("lowpass");
  await expect(page.locator('[data-preset="lowpass_demo"]')).toHaveClass(/active/);
  await expect(page.locator("#harmonic-summary")).toContainText("Cut to under 71%");
  await page.locator('[data-preset="notch_demo"]').click();
  await page.locator("#reset-defaults").click();
  await expect(page.locator("#filter")).toHaveValue("lowpass");
});

test("cache simulator: opens with memory reads already in the table", async ({ page }) => {
  await page.goto("/tools/cache_simulator/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#cache tbody tr").nth(1).locator("td")).toHaveText(["1", "0", "4", "5", "6", "7"]);
  await expect(page.locator("#hits")).toHaveText("3");
  // The page itself holds the opening step, so nothing moves when the script runs.
  await expect(page.locator("#operation-label")).toHaveText("Address 4 is in block 1. It belongs in set 1, but it is not there: a miss.");
  const file = await (await page.request.get("/tools/cache_simulator/")).text();
  expect(file).toContain("Address 4 is in block 1. It belongs in set 1, but it is not there: a miss.");
});

test.describe("drawings use a 2560px monitor", () => {
  test.use({ viewport: { width: 2560, height: 1440 } });

  // The Python code stands beside the first three pictures, so they take three fifths of the panel.
  for (const [tool, drawing, frame, share, minHeight] of [
    ["sorting", "#sorting-canvas", ".canvas-container", 0.6, 480],
    ["searching", "#searching-canvas", ".canvas-container", 0.6, 480],
    ["numerical_methods", "#plot", ".canvas-container", 0.6, 480],
    ["correlation_visualizer", "canvas", ".visual-panel", 0.9, 700],
    ["spread_visualizer", "canvas", ".visual-panel", 0.9, 500],
  ]) {
    test(`${tool} fills its panel`, async ({ page }) => {
      await page.goto(`/tools/${tool}/`);
      const size = () => page.evaluate(([inner, outer]) => {
        const box = document.querySelector(inner).getBoundingClientRect();
        return { share: box.width / document.querySelector(outer).getBoundingClientRect().width, height: box.height };
      }, [drawing, frame]);
      await expect.poll(async () => (await size()).share).toBeGreaterThanOrEqual(share);
      expect((await size()).height).toBeGreaterThanOrEqual(minHeight);
    });
  }

  test("graph grid and DP drawing grow with the window", async ({ page }) => {
    await page.goto("/tools/graphs/");
    await expect.poll(() => page.locator("#maze-canvas").evaluate((grid) => grid.getBoundingClientRect().height)).toBeGreaterThan(900);
    await page.goto("/tools/dynamic_programming/?preset=coins&steps=9");
    const text = page.locator("#dp-stage svg text").first();
    await expect.poll(() => text.evaluate((label) => label.getBoundingClientRect().height)).toBeGreaterThan(18);
  });
});
