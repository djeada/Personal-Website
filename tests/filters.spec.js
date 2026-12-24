const { test, expect } = require("@playwright/test");

const url = "/tools/filters/";
const spectrum = "#spectrumCanvas";

/* Where the chart drew its lines, in page coordinates. */
async function plot(page) {
    await page.locator(spectrum).scrollIntoViewIfNeeded();
    const box = await page.locator(spectrum).boundingBox();
    const data = JSON.parse(await page.locator(spectrum).getAttribute("data-plot"));
    return {
        x: (f) => box.x + data.left + f * data.perHz,
        middle: box.y + box.height / 2,
        line: (kind) => {
            const mark = data.lines.find((line) => line.kind === kind);
            return { x: box.x + mark.x, y: box.y + mark.y };
        }
    };
}

/* Counts the pixels of a chart that differ from its background. */
const inked = (page, id) => page.locator(id).evaluate((canvas) => {
    const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
    let count = 0;
    for (let i = 3; i < data.length; i += 4) count += data[i] > 0;
    return count;
});

test.describe("Signal Processing Visualizer", () => {
    test.beforeEach(async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.setViewportSize({ width: 1366, height: 768 });
        await page.goto(url);
    });

    test("both charts are on the first screen of a laptop", async ({ page }) => {
        for (const id of ["#waveCanvas", spectrum]) {
            const box = await page.locator(id).boundingBox();
            expect(box.y + box.height).toBeLessThanOrEqual(768);
            expect(box.height).toBeGreaterThan(150);
        }
    });

    test("the cutoff follows the mouse and the slider follows the cutoff", async ({ page }) => {
        const chart = await plot(page);
        const start = chart.line("center");
        await page.mouse.move(start.x, start.y);
        await page.mouse.down();
        await page.mouse.move(chart.x(3), chart.middle, { steps: 5 });
        await expect(page.locator("#cutoffFrequency")).toHaveValue("3");
        await expect(page.locator("#cutoffFrequencyValue")).toHaveText("3.0 Hz");
        await expect(page.locator(spectrum)).toHaveAttribute("aria-valuenow", "3");
        await page.mouse.up();
        await page.mouse.move(chart.x(1), chart.middle);
        await expect(page.locator("#cutoffFrequency")).toHaveValue("3");
        // The settings no longer are those of the example.
        await expect(page.locator(".preset-option.active")).toHaveCount(0);
        await page.click("#reset-defaults");
        await expect(page.locator("#cutoffFrequency")).toHaveValue("1.5");
    });

    test("a band filter has handles for its center and its width", async ({ page }) => {
        await page.click('[data-preset="bandpass_demo"]');
        await expect(page.locator("#harmonic-summary")).toContainText("is 2.0.");
        let chart = await plot(page);
        const edge = chart.line("high");
        await page.mouse.move(edge.x, edge.y);
        await page.mouse.down();
        await page.mouse.move(chart.x(4), edge.y, { steps: 5 });
        await page.mouse.up();
        // The other edge lies at 2 * 2 / 4 = 1 Hz, so the band is 3 Hz wide.
        await expect(page.locator("#bandwidth")).toHaveValue("3");
        await expect(page.locator("#centerFrequency")).toHaveValue("2");
        chart = await plot(page);
        const center = chart.line("center");
        await page.mouse.move(center.x, center.y);
        await page.mouse.down();
        await page.mouse.move(chart.x(2.5), center.y, { steps: 5 });
        await page.mouse.up();
        await expect(page.locator("#centerFrequency")).toHaveValue("2.5");
        await expect(page.locator("#bandwidth")).toHaveValue("3");
    });

    test("the spectrum works as a slider with the keyboard", async ({ page }) => {
        const chart = page.locator(spectrum);
        await expect(chart).toHaveAttribute("role", "slider");
        await chart.focus();
        await page.keyboard.press("ArrowRight");
        await expect(page.locator("#cutoffFrequency")).toHaveValue("1.6");
        await page.keyboard.press("PageDown");
        await expect(page.locator("#cutoffFrequency")).toHaveValue("1.1");
        await page.keyboard.press("Home");
        await expect(chart).toHaveAttribute("aria-valuetext", "0.1 hertz");
        await page.click('[data-preset="notch_demo"]');
        await chart.focus();
        await page.keyboard.press("Shift+ArrowRight");
        await expect(page.locator("#bandwidth")).toHaveValue("0.6");
        await page.click('[data-preset="sine"]');
        await expect(chart).toHaveAttribute("role", "img");
    });

    test("legend entries hide and show what they name", async ({ page }) => {
        for (const [chart, id] of [["wave", "#waveCanvas"], ["spectrum", spectrum]]) {
            for (const button of await page.locator(`.chart-key[data-chart="${chart}"]`).all()) {
                await expect(button).toHaveAttribute("aria-pressed", "true");
                const before = await inked(page, id);
                await button.click();
                await expect(button).toHaveAttribute("aria-pressed", "false");
                await expect.poll(() => inked(page, id)).toBeLessThan(before);
                await button.click();
                await expect.poll(() => inked(page, id)).toBe(before);
            }
        }
    });

    test("nothing pops up over the charts, and the folds open", async ({ page }) => {
        await page.click('[data-preset="pulse_pwm"]');
        await expect(page.locator("#harmonics tr").first()).toContainText("Average level");
        await page.waitForTimeout(200);
        await expect(page.locator(".toast.show, .toast.visible, #toast:visible")).toHaveCount(0);
        const fold = page.locator("#wave-card .card-toggle");
        await fold.click();
        await expect(fold).toHaveAttribute("aria-expanded", "false");
        await expect(page.locator("#amplitude")).toBeHidden();
        await fold.click();
        await expect(page.locator("#amplitude")).toBeVisible();
        const details = page.locator("details.explanation-card").first();
        await details.locator("summary").click();
        await expect(details.locator("math").first()).toBeVisible();
    });

    test("the wave stands still until Play, and Space pauses it", async ({ page }) => {
        const picture = () => page.locator("#waveCanvas").evaluate((canvas) => canvas.toDataURL());
        await expect(page.locator("#pause-btn")).toHaveText("Play");
        const first = await picture();
        await page.waitForTimeout(150);
        expect(await picture()).toBe(first);
        await page.keyboard.press("Space");
        await expect(page.locator("#pause-btn")).toHaveText("Pause");
        await expect.poll(picture).not.toBe(first);
        await page.keyboard.press("Space");
        await expect(page.locator("#pause-btn")).toHaveText("Play");
        // A slider still changes the picture of the paused wave.
        const held = await picture();
        await page.locator("#amplitude").fill("0.4");
        await expect.poll(picture).not.toBe(held);
    });
});

test.describe("Signal Processing Visualizer by touch", () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test("a sideways drag moves the cutoff, a downward one scrolls the page", async ({ page }) => {
        await page.goto(url);
        const chart = await plot(page);
        const start = chart.line("center");
        const touch = await page.context().newCDPSession(page);
        const send = (type, x, y) => touch.send("Input.dispatchTouchEvent", {
            type,
            touchPoints: type === "touchEnd" ? [] : [{ x, y }]
        });
        await send("touchStart", start.x, chart.middle);
        for (let i = 1; i <= 5; i++) await send("touchMove", start.x + (chart.x(3) - start.x) * i / 5, chart.middle);
        await send("touchEnd");
        await expect(page.locator("#cutoffFrequency")).toHaveValue("3");

        const from = await page.evaluate(() => scrollY);
        await send("touchStart", chart.x(5), chart.middle);
        for (let i = 1; i <= 8; i++) await send("touchMove", chart.x(5), chart.middle - 20 * i);
        await send("touchEnd");
        await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(from + 50);
        await expect(page.locator("#cutoffFrequency")).toHaveValue("3");
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    });
});
