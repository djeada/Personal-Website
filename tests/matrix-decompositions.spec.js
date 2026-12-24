const { test, expect } = require("@playwright/test");

const url = "/tools/matrix_decompositions/";
const canvas = "#decomposition-canvas";

/* What the plot drew: handles and labels in pixels of the canvas, and where the canvas is. */
async function plot(page) {
    await page.locator(canvas).scrollIntoViewIfNeeded();
    const box = await page.locator(canvas).boundingBox();
    const data = JSON.parse(await page.locator(canvas).getAttribute("data-plot"));
    return { ...data, box, at: (i) => [box.x + data.handles[i][0], box.y + data.handles[i][1]] };
}

const drag = async (page, from, by) => {
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(from[0] + by[0], from[1] + by[1], { steps: 6 });
};

const matrix = async (page) => Promise.all(["m00", "m01", "m10", "m11"].map(async (id) => Number(await page.locator(`#${id}`).inputValue())));
const lines = async (page) => (await page.locator("#dataset-input").inputValue()).split("\n").map((line) => line.split(",").map(Number));

function expectTidyLabels({ labels, frame }, where) {
    labels.forEach((a, i) => {
        expect(a.left, `${where}: ${a.text}`).toBeGreaterThanOrEqual(frame.left - 1);
        expect(a.right, `${where}: ${a.text}`).toBeLessThanOrEqual(frame.left + frame.width + 1);
        labels.slice(i + 1).forEach((b) => {
            const overlap = Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0;
            expect(overlap, `${where}: ${a.text} over ${b.text}`).toBe(false);
        });
    });
}

test.describe("Matrix Decomposition Lab", () => {
    test.beforeEach(async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.setViewportSize({ width: 1366, height: 768 });
        await page.goto(url);
        await expect(page.locator(canvas)).toHaveAttribute("data-plot", /handles/);
    });

    test("the plot, its legend and the results are on the first screen", async ({ page }) => {
        for (const id of [canvas, "#legend-row"]) {
            const box = await page.locator(id).boundingBox();
            expect(box.y + box.height).toBeLessThanOrEqual(768);
        }
        await expect(page.locator("#result-grid")).toBeInViewport();
    });

    test("dragging the tip of a column changes the matrix and everything that follows", async ({ page }) => {
        for (const [mode, index] of [["svd", 0], ["evd", 1]]) {
            await page.click(`[data-mode="${mode}"]`);
            await page.click("#reset-input");
            const { at, scale } = await plot(page);
            await drag(page, at(index), [-scale, scale]);
            // One to the left and one down, while the pointer is still held.
            const expected = index ? [2, 0, 1, 2] : [1, 1, 0, 3];
            expect(await matrix(page)).toEqual(expected);
            await page.mouse.up();
            expect(await matrix(page)).toEqual(expected);
            await expect(page.locator("#plot-note")).toContainText(index ? "(0, 2)" : "(1, 0)");
        }
        await expect(page.locator("#result-grid")).toContainText("λ₁2");
    });

    test("the view adapts once the arrow is dropped", async ({ page }) => {
        const before = await plot(page);
        await drag(page, before.at(1), [-10, before.at(0)[1] - before.at(1)[1]]);
        expect((await plot(page)).scale).toBe(before.scale);
        await page.mouse.up();
        await expect.poll(async () => (await plot(page)).scale).toBeGreaterThan(before.scale * 1.2);
        for (const [x, y] of (await plot(page)).handles) {
            expect(x).toBeGreaterThan(before.frame.left);
            expect(y).toBeGreaterThan(before.frame.top);
        }
    });

    test("PCA points can be dragged, added and removed", async ({ page }) => {
        await page.click('[data-mode="pca"]');
        const { at, scale, frame, box } = await plot(page);
        // The points fill the plot instead of huddling in its middle.
        const width = at(6)[0] - at(0)[0];
        expect(width / frame.width).toBeGreaterThan(0.6);

        await expect(page.locator("#result-summary")).toContainText("PC1 points along [0.843, 0.538]");
        await drag(page, at(0), [0, -2 * scale]);
        const moved = (await lines(page))[0];
        expect(moved[0]).toBeCloseTo(-2, 1);
        expect(moved[1]).toBeCloseTo(1, 1);
        await expect(page.locator("#result-summary")).not.toContainText("[0.843, 0.538]");
        await page.mouse.up();

        await page.mouse.click(box.x + frame.left + frame.width - 60, box.y + frame.top + frame.height - 40);
        expect(await lines(page)).toHaveLength(8);
        await expect(page.locator("#decomposition-metrics")).toContainText("Samples: 8");
        await page.waitForTimeout(500);
        const after = await plot(page);
        await page.mouse.dblclick(...after.at(7));
        expect(await lines(page)).toHaveLength(7);

        await page.click("#add-point");
        expect(await lines(page)).toHaveLength(8);
        await page.click("#remove-point");
        expect(await lines(page)).toHaveLength(7);
        await page.fill("#dataset-input", "0, 0\n1, 1");
        await expect(page.locator("#remove-point")).toBeDisabled();
    });

    test("the keyboard moves the columns and the points", async ({ page }) => {
        await page.locator(canvas).focus();
        await page.keyboard.press("ArrowRight");
        expect(await matrix(page)).toEqual([2.1, 1, 1, 3]);
        await page.keyboard.press("Enter");
        await page.keyboard.press("ArrowDown");
        expect(await matrix(page)).toEqual([2.1, 1, 1, 2.9]);
        await expect(page.locator("#plot-status")).toHaveText("Column 2: (1, 2.9)");
        await page.click('[data-mode="pca"]');
        await page.locator(canvas).focus();
        await page.keyboard.press("Enter");
        await page.keyboard.press("Delete");
        expect(await lines(page)).toHaveLength(6);
    });

    test("labels never sit on each other", async ({ page }) => {
        for (const width of [390, 1366]) {
            await page.setViewportSize({ width, height: 800 });
            for (const mode of ["svd", "evd"]) {
                await page.click(`[data-mode="${mode}"]`);
                for (const values of [[2, 1, 1, 3], [1, 1.4, 0.2, 1], [0, -1, 1, 0], [2, 0, 0, 2], [3, 0, 0, 1], [1, 1, 1, 1.05], [-2, 0.1, 0.1, 2]]) {
                    for (const [i, id] of ["m00", "m01", "m10", "m11"].entries()) await page.fill(`#${id}`, String(values[i]));
                    await page.click("#run-analysis");
                    await page.waitForTimeout(60);
                    expectTidyLabels(await plot(page), `${mode} ${values} at ${width}`);
                }
            }
            await page.click('[data-mode="pca"]');
            for (const preset of ["cloud", "round", "outlier"]) {
                await page.click(`[data-preset="${preset}"]`);
                await page.waitForTimeout(60);
                const drawn = await plot(page);
                expectTidyLabels(drawn, `${preset} at ${width}`);
                for (const label of drawn.labels) {
                    for (const [x, y] of drawn.handles) {
                        expect(x > label.left && x < label.right && y > label.top && y < label.bottom, `${preset}: ${label.text} on a point`).toBe(false);
                    }
                }
            }
        }
    });

    test("an example keeps the mode, and legend entries are switches", async ({ page }) => {
        await page.click('[data-mode="evd"]');
        await page.click('[data-preset="shear"]');
        await expect(page.locator('[data-mode="evd"]')).toHaveAttribute("aria-pressed", "true");
        await page.locator(".legend-item", { hasText: "Ae₁" }).click();
        await expect.poll(async () => (await plot(page)).labels.map((label) => label.text)).not.toContain("Ae₁");
        await page.fill("#m00", "x");
        await expect(page.locator("#status-message")).toHaveClass(/is-error/);
        await page.click("#reset-input");
        await expect(page.locator("#status-message")).toHaveText("");
    });
});

test.describe("Matrix Decomposition Lab by touch", () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test("a finger drags a tip, scrolls elsewhere, and taps to add a point", async ({ page }) => {
        await page.goto(url);
        await expect(page.locator(canvas)).toHaveAttribute("data-plot", /handles/);
        const touch = await page.context().newCDPSession(page);
        const send = (type, point) => touch.send("Input.dispatchTouchEvent", { type, touchPoints: point ? [{ x: point[0], y: point[1] }] : [] });
        const { at, scale, box, frame } = await plot(page);
        const from = await page.evaluate(() => scrollY);
        const start = at(1);
        await send("touchStart", start);
        for (let i = 1; i <= 6; i++) await send("touchMove", [start[0], start[1] + scale * i / 6]);
        await send("touchEnd");
        const [, , , d] = await matrix(page);
        expect(d).toBeCloseTo(2, 1);
        expect(await page.evaluate(() => scrollY)).toBe(from);

        await send("touchStart", [box.x + 60, box.y + 250]);
        for (let i = 1; i <= 8; i++) await send("touchMove", [box.x + 60, box.y + 250 - 20 * i]);
        await send("touchEnd");
        await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(from + 50);

        await page.locator('[data-mode="pca"]').tap();
        await page.waitForTimeout(100);
        const { box: now } = await plot(page);
        await page.touchscreen.tap(now.x + frame.left + frame.width - 40, now.y + frame.top + frame.height - 40);
        expect(await lines(page)).toHaveLength(8);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    });
});
