const { test, expect } = require("@playwright/test");

test("polynomial roots follow the coefficients, plot view and keyboard cursor", async ({ page }) => {
  await page.goto("/tools/roots/", { waitUntil: "domcontentloaded" });
  const input = page.locator("#coefficients");
  const graph = page.locator("#canvas");
  const roots = page.locator("#output-roots li");
  await input.fill("0, 2, -10, 12");
  await expect(roots).toHaveCount(0);
  await input.press("Enter");
  await expect(page.locator("#plot-heading")).toHaveText("P(x) = 2x² − 10x + 12");
  await expect(roots).toHaveText(["2 Real", "3 Real"]);
  await graph.press("Home");
  expect(Number(await graph.getAttribute("aria-valuenow"))).toBeLessThan(2);
  await graph.press("End");
  expect(Number(await graph.getAttribute("aria-valuenow"))).toBeGreaterThan(3);

  await page.getByRole("button", { name: "Double root" }).click();
  await expect(roots).toHaveText(["1 Real · ×2"]);
  await expect(page.locator("#roots-metrics dd")).toHaveText(["2", "2", "0", "1"]);
  await input.fill("1, 0, 1");
  await input.press("Enter");
  await expect(roots).toHaveText(["i Non-real", "-i Non-real"]);
  await expect(page.locator('[data-view="plane"]')).toHaveAttribute("aria-pressed", "true");
  await expect(graph).toHaveRole("img");
  await page.locator('[data-view="curve"]').click();
  await expect(graph).toHaveRole("slider");
  await expect(page.locator("#complex-key")).toBeHidden();
});

test("clearing or entering malformed coefficients removes stale answers", async ({ page }) => {
  await page.goto("/tools/roots/", { waitUntil: "domcontentloaded" });
  const input = page.locator("#coefficients");
  await input.fill("1, -3xyz, 2");
  await page.locator("#calculate").click();
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#root-status")).toContainText("coefficient 2");
  await expect(page.locator("#output-roots")).toBeEmpty();
  await expect(page.locator("#copy-roots")).toBeDisabled();
  await page.getByRole("button", { name: "Quartic" }).click();
  await expect(page.locator("#output-roots li")).toHaveCount(4);
  await page.locator("#clear").click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");
  await expect(page.locator("#roots-metrics dd")).toHaveText(["–", "–", "–", "–"]);
});

test("matrix navigation and edits during playback work on a phone", async ({ page }) => {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tools/matrix_multiplication/", { waitUntil: "domcontentloaded" });
  await page.locator('[data-preset="standard"]').click();
  await page.locator(".result-cell").first().press("ArrowDown");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".result-cell:focus")).toHaveText("154");
  await expect(page.locator("#breakdown-card")).toContainText("4 × 8 + 5 × 10 + 6 × 12 = 154");
  const play = page.locator("#play-geometry");
  await expect(play).toBeDisabled();
  await page.locator('[data-preset="geometric"]').click();
  await play.click();
  await page.locator("#matrix-a input").first().fill("2");
  await expect(page.locator("#matrix-result tbody")).toBeEmpty();
  await expect(page.locator("#multiplication-metrics")).toContainText("Output shape: —");
  await page.locator("#submit").click();
  await expect(play).toBeEnabled();
  expect(await page.locator(".geometry-canvas-wrap").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(errors).toEqual([]);
});

for (const [tool, field, invalid] of [
  ["spread_visualizer", "#dataset-a", "1, 3, nope, 4"],
  ["correlation_visualizer", "#dataset-points", "1,2\n3,4\n5,6\n7"],
]) {
  test(`${tool} rejects malformed data and recovers with a generated dataset`, async ({ page }) => {
    await page.goto(`/tools/${tool}/`, { waitUntil: "domcontentloaded" });
    await page.locator(field).fill(invalid);
    await page.locator(".draw-button").click();
    await expect(page.locator("#preset-select")).toHaveValue("custom");
    await expect(page.locator(field)).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#stats-grid")).toBeEmpty();
    await page.locator(".generator-panel summary").click();
    await page.locator("#generate-button").click();
    await expect(page.locator(field)).not.toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#stats-grid")).not.toBeEmpty();
  });
}
