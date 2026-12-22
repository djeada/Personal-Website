const { test, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "../src/tools");
// learn_to_read is a children's app with its own design.
const tools = fs.readdirSync(root).filter((name) =>
    name !== "learn_to_read" && fs.existsSync(path.join(root, name, "index.html")));

test.beforeEach(async ({ page }) => {
    await page.route("**/*", (route) =>
        ["127.0.0.1", "localhost"].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
});

for (const tool of tools) {
    test(`${tool} uses the shared page header`, async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(`/tools/${tool}/`, { waitUntil: "load" });
        const found = await page.evaluate(() => {
            const h1 = document.querySelector("main h1");
            const crumbs = document.querySelector("main .breadcrumbs");
            const shown = [...document.querySelectorAll("main *")].filter((el) => el.offsetParent);
            return {
                size: getComputedStyle(h1).fontSize,
                offset: Math.abs(h1.getBoundingClientRect().left - crumbs.getBoundingClientRect().left),
                caps: shown.filter((el) => getComputedStyle(el).textTransform === "uppercase" ||
                    getComputedStyle(el).fontVariantCaps === "small-caps").map((el) => el.className || el.tagName),
            };
        });
        expect(found.size).toBe("36px");
        expect(found.offset).toBeLessThanOrEqual(1);
        expect(found.caps).toEqual([]);
    });
}

test("stylesheets take font sizes from the type scale", () => {
    const files = [];
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) { if (entry.name !== "learn_to_read") walk(file); }
        else if (entry.name.endsWith(".css")) files.push(file);
    });
    walk(root);
    walk(path.join(__dirname, "../src/resources/assets"));
    const literal = files.flatMap((file) =>
        (fs.readFileSync(file, "utf8").match(/font-size:\s*[\d.]+rem/g) || []).map((rule) => `${path.basename(path.dirname(file))}: ${rule}`));
    expect(literal).toEqual([]);
});
