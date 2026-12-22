// Preview images for shared links: a screenshot of every tool and a card per notes section.
// Needs the site on http://127.0.0.1:8000. Run it after a visible change to a tool:
//   node scripts/make_social_images.mjs [tool ...]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const src = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src");
const out = path.join(src, "resources/social");
const only = process.argv.slice(2);
const size = { width: 1200, height: 630 };
fs.mkdirSync(path.join(out, "tools"), { recursive: true });

const isTool = name => fs.existsSync(path.join(src, "tools", name, "index.html"));
const tools = fs.readdirSync(path.join(src, "tools")).filter(isTool).filter(name => !only.length || only.includes(name));
const titles = JSON.parse(fs.readFileSync(path.join(src, "../scripts/seo/articles.json"), "utf8")).titles;
const heading = file => fs.readFileSync(file, "utf8").match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)[1].replace(/<[^>]+>|\s+/g, " ").trim();
const sections = only.length ? [] : fs.readdirSync(path.join(src, "articles"), { withFileTypes: true })
    .filter(entry => entry.isDirectory()).map(entry => [entry.name, (titles[entry.name] || heading(path.join(src, "articles", `${entry.name}.html`))).split(": ")[0]]);
if (!only.length) sections.push(["default", "Courses, notes and interactive tools"]);

const browser = await chromium.launch();
const local = route => new URL(route.request().url()).hostname === "127.0.0.1" || /fonts|mathjax|cdnjs|jsdelivr|unpkg/.test(route.request().url()) ? route.continue() : route.abort();
const work = [
    ...tools.map(name => async page => {
        await page.goto(`http://127.0.0.1:8000/tools/${name}/`);
        await page.addStyleTag({ content: "body > nav, .skip-link, .adsbygoogle, .optics-path { display: none !important } .breadcrumbs { visibility: hidden } main { padding-top: 0 !important }" });
        await page.waitForTimeout(1800);
        await page.screenshot({ path: path.join(out, "tools", `${name}.jpg`), type: "jpeg", quality: 78 });
    }),
    ...sections.map(([name, title]) => async page => {
        await page.setContent(`<body style="margin:0;width:1200px;height:630px;box-sizing:border-box;padding:72px 80px;background:#0e1218;color:#e9eef5;font-family:'IBM Plex Sans',sans-serif;display:flex;flex-direction:column;justify-content:space-between">
            <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;600&display=block">
            <div style="display:flex;align-items:center;gap:18px;font-size:30px;font-weight:600"><i style="width:22px;height:22px;background:#8ac2ff"></i>Adam Djellouli</div>
            <div style="font-size:84px;line-height:1.08;font-weight:600;letter-spacing:-0.02em;max-width:1000px;text-wrap:balance">${title}</div>
            <div style="font-size:28px;color:#b3bfcd;border-top:1px solid #303c4c;padding-top:28px">adamdjellouli.com</div></body>`);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(300);
        await page.screenshot({ path: path.join(out, `${name}.jpg`), type: "jpeg", quality: 85 });
    }),
];
await Promise.all(Array.from({ length: 5 }, async () => {
    const page = await browser.newPage({ viewport: size });
    await page.route("**/*", local);
    while (work.length) await work.shift()(page);
}));
await browser.close();
console.log(`${tools.length} tools, ${sections.length} sections`);
