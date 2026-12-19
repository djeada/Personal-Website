const { test, expect } = require("@playwright/test");

test("exact eigenpairs handle repeated eigenvalues and clear on edits", async ({ page }) => {
  await page.goto("/tools/eigenvalues/", { waitUntil: "domcontentloaded" });
  await page.locator('[data-preset="diagonal"]').click();
  await page.getByLabel("Row 2 column 2").fill("1");
  await page.getByLabel("Row 3 column 3").fill("1");
  await page.locator("#calculate-analytical").click();
  await expect(page.locator("#output-eigenvalues-analytical")).toHaveValue("1, 4");
  await page.locator("#plot-eigenpair").selectOption("1");
  const pair = await page.locator("#transformation-canvas").evaluate(canvas => ({
    v: JSON.parse(canvas.dataset.vector),
    Av: JSON.parse(canvas.dataset.result),
  }));
  expect(Math.hypot(...pair.v)).toBeCloseTo(1);
  expect(pair.Av).toEqual(pair.v.map(x => 4 * x));

  await page.getByLabel("Row 1 column 1").fill("5");
  await expect(page.locator("#result-cards .result-card")).toHaveCount(0);
  await expect(page.locator("#plot-eigenpair option")).toHaveCount(0);
  await expect(page.locator("#eigen-metrics")).toContainText("Method: not run");
});

test("power iteration rejects a pure rotation but finds the dominant diagonal entry", async ({ page }) => {
  await page.goto("/tools/eigenvalues/", { waitUntil: "domcontentloaded" });
  await page.locator('[data-preset="rotation"]').click();
  await page.locator("#calculate-power").click();
  await expect(page.locator("#input-status")).toContainText("did not converge");
  await expect(page.locator("#output-eigenvalue-power")).toHaveValue("");
  await expect(page.locator("#plot-mode")).toHaveValue("arbitrary");
  await page.locator('[data-preset="diagonal"]').click();
  await page.locator("#calculate-power").click();
  await expect(page.locator("#output-eigenvalue-power")).toHaveValue("4");
  await page.locator("#matrix-size").selectOption("2");
  await expect(page.locator("#plot-eigenpair option")).toHaveCount(0);
});

test("SVD preserves both axes and EVD distinguishes repeated eigenvalues", async ({ page }) => {
  await page.goto("/tools/matrix_decompositions/", { waitUntil: "domcontentloaded" });
  await page.locator("#m00").fill("1000000000");
  await page.locator("#m01").fill("0");
  await page.locator("#m10").fill("0");
  await page.locator("#run-analysis").click();
  await expect(page.locator("#result-grid pre")).toHaveText(["[1, 0]\n[0, 1]", "[1, 0]\n[0, 1]"]);
  await page.locator("#m00").fill("3");
  await page.locator('[data-mode="evd"]').click();
  await expect(page.locator("#decomposition-metrics")).toContainText("Independent eigenvectors: 2");
  await page.locator("#m01").fill("1");
  await expect(page.locator("#result-summary")).toContainText("not diagonalizable");
  await expect(page.locator("#decomposition-metrics")).not.toContainText("NaN");
});

test("PCA finds vertical spread and removes stale results on invalid data", async ({ page }) => {
  await page.goto("/tools/matrix_decompositions/", { waitUntil: "domcontentloaded" });
  await page.locator('[data-mode="pca"]').click();
  await page.locator("#dataset-input").fill("0,1\n0,2\n0,3");
  await expect(page.locator("#result-summary")).toContainText("PC1 points along [0, 1]");
  await expect(page.locator("#decomposition-metrics")).toContainText("PC1 variance: 100%");
  await page.locator("#dataset-input").fill("0,1\n0,");
  await expect(page.locator("#status-message")).toHaveClass(/is-error/);
  await expect(page.locator("#result-grid")).toBeEmpty();
  await expect(page.locator("#legend-row")).toBeEmpty();
});
