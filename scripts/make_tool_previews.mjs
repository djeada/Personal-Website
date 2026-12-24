// Pictures of the tools for the cards on the home page and the projects page: each tool in use, 960 x 600, dark theme.
// Needs the site on http://127.0.0.1:8000. Run it after a visible change to one of these tools:
//   node scripts/make_tool_previews.mjs [file name without .webp ...]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/resources/project-previews");
const only = process.argv.slice(2);
const wait = (page, ms) => page.waitForTimeout(ms);

// view: window size. area: the part to show, cut to 16:10 around its centre. zoom: how much of it to keep, to leave out
// labels at the edges. css: changes for the picture only. use: what to do first.
const PREVIEWS = {
    "tool-phonics-adventure": {
        tool: "learn_to_read", view: [960, 600], light: true, use: async page => {
            await page.locator("#sound-toggle").click();
            await page.locator("#auto-fullscreen").evaluate(box => { if (box.checked) box.click(); });
            await page.locator("#play-next").click();
            await wait(page, 1500);
        }
    },
    "game-der-die-das": {
        tool: "der_die_das", view: [1000, 870], area: "#stage", use: async page => {
            const lane = await page.evaluate(() => "mfn".indexOf(window.DDDGame.ready().articles[0]) + 1);
            await page.keyboard.press(String(lane));
            await page.waitForFunction(() => window.DDDGame.snapshot().answers === 1);
            await wait(page, 3300);
        }
    },
    "tool-dp-lab": { tool: "dynamic_programming", view: [1500, 1000], area: "#dp-canvas", use: page => wait(page, 9000) },
    "tool-pathfinding": {
        tool: "graphs", view: [1500, 1000], area: "#maze-canvas", use: async page => {
            await page.waitForFunction(() => Number(document.getElementById("path-length").textContent) > 0, null, { timeout: 40000 });
            await wait(page, 600);
        }
    },
    "tool-double-slit": { tool: "double_slit", view: [1500, 1000], area: "#schemCanvas", zoom: 0.88, use: page => wait(page, 1500) },
    "tool-fresnel": { tool: "fresnel", view: [1300, 1100], area: "#canvas", zoom: 0.78, use: page => wait(page, 1500) },
    "tool-sorting": {
        tool: "sorting", view: [1366, 1100], area: "#sorting-canvas", css: "#sorting-canvas { width: 880px !important; height: 550px !important }", use: async page => {
            await page.locator("#scrub").evaluate(slider => {
                slider.value = Math.round(slider.max * 0.62);
                slider.dispatchEvent(new Event("input", { bubbles: true }));
            });
            await wait(page, 400);
        }
    },
    "game-neural-oracle": {
        tool: "neural_oracle", view: [1366, 900], area: "#network", use: async page => {
            for (const key of "1231321") { await page.keyboard.press(key); await wait(page, 900); }
        }
    },
    "game-ant-colony": { tool: "ant_colony", view: [1300, 1000], area: "#canvas", use: page => wait(page, 12000) },
    "game-flappy-bird": {
        tool: "flappy_bird", view: [1366, 900], area: "#canvas", use: async page => {
            await page.getByRole("button", { name: /Begin flight/ }).click();
            for (let i = 0; i < 8; i += 1) { await page.keyboard.press("Space"); await wait(page, 710); }
        }
    },
    "game-futuristic-city": { tool: "futuristic_city", view: [1300, 1000], area: "#canvas-container canvas", use: page => wait(page, 3500), css: ".city-hud { display: none !important }" }
};

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
const work = Object.entries(PREVIEWS).filter(([name]) => !only.length || only.includes(name));

async function picture([name, { tool, view, area, zoom = 1, use, light, css }]) {
    const context = await browser.newContext({ viewport: { width: view[0], height: view[1] }, deviceScaleFactor: 1.5 });
    if (!light) await context.addCookies([{ name: "darkMode", value: "true", url: "http://127.0.0.1:8000" }]);
    const page = await context.newPage();
    await page.route("**/*", route => /127\.0\.0\.1|jsdelivr|unpkg|cdnjs|fonts\.g/.test(route.request().url()) ? route.continue() : route.abort());
    await page.goto(`http://127.0.0.1:8000/tools/${tool}/`, { waitUntil: "load" });
    await wait(page, 1200);
    if (css) {
        await page.addStyleTag({ content: css });
        await page.evaluate(() => window.dispatchEvent(new Event("resize")));
        await wait(page, 300);
    }
    await use(page);
    let clip = { x: 0, y: 0, width: view[0], height: view[1] };
    if (area) {
        await page.locator(area).evaluate(node => node.scrollIntoView({ block: "center", behavior: "instant" }));
        await wait(page, 150);
        const box = await page.locator(area).boundingBox();
        const width = Math.min(box.width, box.height * 1.6) * zoom;
        clip = { x: box.x + (box.width - width) / 2, y: box.y + (box.height - width / 1.6) / 2, width, height: width / 1.6 };
    }
    const shot = await page.screenshot({ clip });
    const blank = await context.newPage();
    const webp = await blank.evaluate(async source => {
        const image = new Image();
        image.src = source;
        await image.decode();
        const canvas = Object.assign(document.createElement("canvas"), { width: 960, height: 600 });
        const ctx = canvas.getContext("2d");
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(image, 0, 0, 960, 600);
        return canvas.toDataURL("image/webp", 0.86).split(",")[1];
    }, `data:image/png;base64,${shot.toString("base64")}`);
    fs.writeFileSync(path.join(out, `${name}.webp`), Buffer.from(webp, "base64"));
    await context.close();
}

await Promise.all(Array.from({ length: 4 }, async () => {
    while (work.length) await picture(work.shift());
}));
await browser.close();
console.log("Previews written.");
