const { test, expect } = require("@playwright/test");

test.beforeEach(async ({ page }) => {
    await page.route("**/*", (route) => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
});

const frames = (page) => page.locator(".hm-bench").evaluate((el) => Number(el.dataset.frames || 0));

async function ready(page) {
    await page.setViewportSize({ width: 480, height: 560 });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/");
    await page.locator(".hm-bench").scrollIntoViewIfNeeded();
    await expect(page.locator("[data-optics-controls]")).toBeVisible({ timeout: 20000 });
    await expect(page.locator(".hm-bench")).toHaveClass(/is-live/, { timeout: 20000 });
    return errors;
}

test("the bench traces light, switches scenes and lights real pixels", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const errors = await ready(page);
    for (const [scene, words] of [["lens", /lens/], ["diamond", /fire/], ["prism", /violet/]]) {
        const before = await frames(page);
        await page.locator(`[data-optics-scene=${scene}]`).click();
        await expect(page.locator(`[data-optics-scene=${scene}]`)).toHaveAttribute("aria-pressed", "true");
        await expect(page.locator("[data-optics-caption]")).toContainText(words);
        await expect.poll(() => frames(page)).toBeGreaterThan(before);
        const spread = await page.locator(".hm-bench canvas").evaluate(async (canvas) => {
            const copy = document.createElement("canvas");
            copy.width = 160; copy.height = 90;
            const context = copy.getContext("2d");
            await new Promise((done) => setTimeout(done, 200));
            context.drawImage(canvas, 0, 0, 160, 90);
            const { data } = context.getImageData(0, 0, 160, 90);
            let bright = 0, coloured = 0;
            for (let i = 0; i < data.length; i += 4) {
                const high = Math.max(data[i], data[i + 1], data[i + 2]), low = Math.min(data[i], data[i + 1], data[i + 2]);
                bright += high > 150;
                coloured += high - low > 40;
            }
            return { bright, coloured };
        });
        expect(spread.bright).toBeGreaterThan(20);
        expect(spread.coloured).toBeGreaterThan(5);
    }
    expect(errors).toEqual([]);
});

test("reduced motion starts still, and Play and Pause work", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await ready(page);
    const turn = page.locator("[data-optics-turn]");
    await expect(page.locator("[data-optics-pause]")).toHaveText("Play");
    await expect(turn).toHaveValue("0");
    await page.locator("[data-optics-pause]").click();
    await expect(turn).not.toHaveValue("0", { timeout: 15000 });
    await page.locator("[data-optics-pause]").click();
    const held = await turn.inputValue();
    await page.waitForTimeout(500);
    await expect(turn).toHaveValue(held);
});

test("dragging moves the light, and a still bench does no work", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const errors = await ready(page);
    const box = await page.locator(".hm-bench canvas").boundingBox();
    const before = await frames(page);
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.6, { steps: 4 });
    await page.mouse.up();
    await expect.poll(() => frames(page)).toBeGreaterThan(before);
    await page.waitForTimeout(400);
    const still = await frames(page);
    await page.waitForTimeout(500);
    expect(await frames(page)).toBe(still);
    expect(errors).toEqual([]);
});

test("without WebGL a still image and its caption remain, with no dead controls", async ({ page }) => {
    await page.addInitScript(() => { window.Worker = undefined; HTMLCanvasElement.prototype.getContext = () => null; });
    await page.goto("/", { waitUntil: "load" });
    await page.locator(".hm-bench").scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    await expect(page.locator("[data-optics-caption]")).toBeVisible();
    await expect(page.locator("[data-optics-controls]")).toBeHidden();
    expect(await page.locator(".hm-bench-view").evaluate((el) => getComputedStyle(el).backgroundImage)).toContain("poster");
    for (const name of ["poster", "poster-phone"]) {
        const bright = await page.evaluate(async (src) => {
            const image = new Image();
            image.src = src;
            await image.decode();
            const bitmap = new OffscreenCanvas(80, 60).getContext("2d");
            bitmap.drawImage(image, 0, 0, 80, 60);
            return bitmap.getImageData(0, 0, 80, 60).data.filter((v, i) => i % 4 !== 3 && v > 130).length;
        }, `/resources/home-optics/${name}.webp`);
        expect(bright).toBeGreaterThan(20);
    }
});
