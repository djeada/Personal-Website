// Pictures of the tools in use, dark theme:
//   resources/project-previews  960 x 600, for the cards on the home page
//   resources/tool-thumbs       320 x 200, for every tool on the tools page
// Needs the site on http://127.0.0.1:8000. Run it after a visible change to a tool:
//   node scripts/make_tool_previews.mjs [tool ...]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const resources = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/resources");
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
        tool: "neural_oracle", view: [1366, 960], area: "#network", zoom: 1.06,
        css: ".network-figure { width: 680px; margin: 1.5rem auto; } .oracle-brain #network { aspect-ratio: 8/5; height: auto; }",
        use: async page => {
            await page.locator("#tab-play").click();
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

// The other tools appear on the tools page only. Same settings; a plain string is the area alone.
const click = selector => page => page.locator(selector).first().click();
const THUMBS = {
    aperture_propagation: { area: "#intCanvas", zoom: 0.8 },
    cache_simulator: { area: "#ramView", corner: true, use: async page => {
        for (let i = 0; i < 26; i += 1) await page.locator("#step").click();
    } },
    correlation_visualizer: { area: "#canvas", zoom: 0.8 },
    cyrillic_quest: { area: "#quest-stage", zoom: 0.7 },
    data_structures: { area: "#visual-stage", use: async page => { await page.locator("#structure-select, select").first().selectOption({ label: "Binary Search Tree" }); await page.locator("button:visible", { hasText: /^Run/ }).first().click(); await page.waitForTimeout(3500); } },
    diff: { area: "#diff-result", corner: true },
    diffraction: { area: "#schematicCanvas", zoom: 0.9 },
    diffraction_grating: { area: "#waveCanvas", zoom: 0.95 },
    dispersion_pulses: { area: "#travelCanvas", zoom: 0.9 },
    duplicate_words: { area: "#textDisplay", corner: true, zoom: 0.85 },
    eigenvalues: { area: "#transformation-canvas", zoom: 0.62, use: click("button:text-is('Rotation')") },
    electro_optics: { area: "#pmSpecCanvas", zoom: 0.95 },
    em_waves: { area: "#viewCanvas", zoom: 0.95 },
    fabry_perot: { area: "#specCanvas", zoom: 0.95 },
    filters: { area: "#waveCanvas", zoom: 0.9 },
    flash_cards: { view: [620, 900], area: "#card", corner: true, use: click("#startButton") },
    fourier_optics: { area: "#specCanvas", zoom: 0.8 },
    gaussian_beams: { area: "#envCanvas", zoom: 0.95 },
    geometric_optics: { area: "#benchCanvas", zoom: 0.95 },
    holography: { area: "#recCanvas", zoom: 0.8 },
    interference: "#canvas",
    interferometers: { area: "#diagramCanvas", zoom: 0.9 },
    laser_cavity: "#cavityCanvas",
    latex_renderer: { area: "#latex-output", zoom: 0.5 },
    logic_gates: { area: "#gateDiagram", use: click("[data-circuit=half-adder]") },
    markdown_to_html: { area: "#preview", corner: true, zoom: 0.9 },
    matrix_decompositions: { area: "#decomposition-canvas", zoom: 0.7 },
    matrix_multiplication: { area: "#matrix-geometry-canvas", zoom: 0.3 },
    moment_of_inertia: "#primer-canvas",
    nonlinear_optics: "#waveCanvas",
    numerical_methods: { area: "#plot", use: async page => {
        for (let i = 0; i < 9; i += 1) await page.locator("button:has-text('Step')").first().click();
    } },
    polarization: { area: "#benchCanvas", zoom: 0.95 },
    quantum_optics: "#mzCanvas",
    quiz_app: { view: [620, 900], area: "#questionView", corner: true, use: click("#startButton") },
    radiometry: { area: "#benchCanvas", zoom: 0.95 },
    roots: { area: "#canvas", zoom: 0.8 },
    searching: { area: "#searching-canvas", use: async page => {
        for (let i = 0; i < 4; i += 1) await page.locator("button:has-text('Step')").first().click();
    } },
    snake: { area: "#canvas", zoom: 0.75, corner: true, use: async page => {
        // The long snake of the start screen, without the menu over it.
        await page.addStyleTag({ content: "#overlay { visibility: hidden !important }" });
    } },
    spread_visualizer: { area: "#canvas", zoom: 0.8 },
    standing_waves: { area: "#fieldCanvas", zoom: 0.95 },
    strip_chatgpt_fluff: { area: "#output-text", corner: true, zoom: 0.55 },
    strip_formatting: { area: "#input-text", corner: true, zoom: 0.6 },
    strip_html: { area: "#input-text", corner: true, zoom: 0.6 },
    tetris: { area: "#canvas", bottom: true, use: async page => {
        await page.locator("#play-btn").click();
        for (const [turns, side, steps] of [[1, "ArrowLeft", 5], [0, "ArrowRight", 4], [1, "ArrowLeft", 3], [0, "ArrowRight", 2], [0, "ArrowLeft", 1]]) {
            for (let i = 0; i < turns; i += 1) await page.keyboard.press("ArrowUp");
            for (let i = 0; i < steps; i += 1) await page.keyboard.press(side);
            await page.keyboard.press("Space");
            await wait(page, 250);
        }
    } },
    thin_films: "#waveCanvas",
    waveguides: { area: "#fieldCanvas", zoom: 0.95 }
};

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
const work = [
    ...Object.entries(PREVIEWS).map(([name, options]) => ({ name, ...options })),
    ...Object.entries(THUMBS).map(([tool, options]) => ({ tool, ...(typeof options === "string" ? { area: options } : options) }))
].filter(({ tool }) => !only.length || only.includes(tool));
fs.mkdirSync(path.join(resources, "tool-thumbs"), { recursive: true });

async function picture({ name, tool, view = [1366, 1000], area, zoom = 1, corner, bottom, use, light, css }) {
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
    if (use) await use(page);
    if (!name) await wait(page, 900);
    let clip = { x: 0, y: 0, width: view[0], height: view[1] };
    if (area) {
        await page.locator(area).evaluate(node => node.scrollIntoView({ block: "center", behavior: "instant" }));
        await wait(page, 150);
        const box = await page.locator(area).boundingBox();
        const width = Math.min(box.width, box.height * 1.6) * zoom;
        clip = { x: box.x + (corner ? 0 : (box.width - width) / 2), y: box.y + (corner ? 0 : (box.height - width / 1.6) / (bottom ? 1 : 2)), width, height: width / 1.6 };
    }
    const shot = await page.screenshot({ clip });
    const blank = await context.newPage();
    const save = async (file, width, height) => {
        const webp = await blank.evaluate(async ([source, width, height]) => {
            const image = new Image();
            image.src = source;
            await image.decode();
            const canvas = Object.assign(document.createElement("canvas"), { width, height });
            const ctx = canvas.getContext("2d");
            ctx.imageSmoothingQuality = "high";
            ctx.drawImage(image, 0, 0, width, height);
            return canvas.toDataURL("image/webp", 0.86).split(",")[1];
        }, [`data:image/png;base64,${shot.toString("base64")}`, width, height]);
        fs.writeFileSync(path.join(resources, file), Buffer.from(webp, "base64"));
    };
    if (name) await save(`project-previews/${name}.webp`, 960, 600);
    await save(`tool-thumbs/${tool}.webp`, 320, 200);
    await context.close();
}

await Promise.all(Array.from({ length: 4 }, async () => {
    while (work.length) {
        const job = work.shift();
        await picture(job).catch(error => { process.exitCode = 1; console.error(`${job.tool}: ${error.message.split("\n")[0]}`); });
    }
}));
await browser.close();
console.log("Previews written.");
