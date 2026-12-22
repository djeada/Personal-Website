// Render the TeX in the articles once, at build time, so formulas neither load late nor move the text.
// Runs after every other generator. A page keeps MathJax only if KaTeX cannot read one of its formulas.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import katex from "katex";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "src");
const dist = path.join(root, "node_modules/katex/dist");
const assets = path.join(src, "resources/katex");

const TOKEN = /<!--[\s\S]*?-->|<(script|style|pre|code|textarea)\b[\s\S]*?<\/\1>|<[^>]+>|[^<]+/g;
const TEX = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|(\\begin\{([a-z]+\*?)\}[\s\S]+?\\end\{\5\})|(?<!\\)\$((?:\\[\s\S]|[^$\\])+?)\$/g;
const LOADER = /[ \t]*<script\b[^>]*(?:text\/x-mathjax-config|id="MathJax-script")[^>]*>[\s\S]*?<\/script>\n?/g;
const HEAD = `<link href="/resources/katex/katex.min.css" rel="stylesheet" data-math=""/>
    <link as="font" crossorigin="" href="/resources/katex/fonts/KaTeX_Main-Regular.woff2" rel="preload" type="font/woff2"/>
    <link as="font" crossorigin="" href="/resources/katex/fonts/KaTeX_Math-Italic.woff2" rel="preload" type="font/woff2"/>
`;
const ENTITIES = { lt: "<", gt: ">", quot: '"', nbsp: " ", amp: "&" };
const decode = text => text.replace(/<br\s*\/?>/g, "\n")
    .replace(/&(lt|gt|quot|nbsp|amp);/g, (m, name) => ENTITIES[name])
    .replace(/&#(x?)([0-9a-f]+);/gi, (m, hex, code) => String.fromCodePoint(parseInt(code, hex ? 16 : 10)));

export function renderText(text) {
    return text.replace(TEX, (m, block, bracket, inline, environment, name, dollar) => {
        const tex = decode(block || bracket || inline || environment || dollar);
        return katex.renderToString(tex, { displayMode: Boolean(block || bracket || environment), strict: "ignore", throwOnError: true });
    }).replace(/\\\$/g, "$");
}

export function renderPage(html) {
    const start = html.indexOf("<body");
    let out = "";
    let run = "";
    const flush = () => {
        out += renderText(run);
        run = "";
    };
    for (const [token] of html.slice(start).matchAll(TOKEN)) {
        // MathJax joins text across line breaks, and nothing else.
        if (token[0] !== "<" || /^<br\b/.test(token)) run += token;
        else {
            flush();
            out += token;
        }
    }
    flush();
    return (html.slice(0, start).replace("</head>", `${HEAD}</head>`) + out).replace(LOADER, "");
}

function pages(folder) {
    return fs.readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
        const file = path.join(folder, entry.name);
        return entry.isDirectory() ? pages(file) : file.endsWith(".html") ? [file] : [];
    });
}

function main() {
    fs.mkdirSync(path.join(assets, "fonts"), { recursive: true });
    // Only woff2 is copied, so the older formats are dropped from the stylesheet as well.
    const css = fs.readFileSync(path.join(dist, "katex.min.css"), "utf8")
        .replace(/,url\([^)]*\.(?:woff|ttf)\) format\("(?:woff|truetype)"\)/g, "");
    fs.writeFileSync(path.join(assets, "katex.min.css"), css);
    for (const font of fs.readdirSync(path.join(dist, "fonts")).filter(name => name.endsWith(".woff2"))) {
        fs.copyFileSync(path.join(dist, "fonts", font), path.join(assets, "fonts", font));
    }
    let rendered = 0;
    for (const file of pages(path.join(src, "articles"))) {
        const html = fs.readFileSync(file, "utf8");
        if (!html.includes('id="MathJax-script"')) continue;
        try {
            fs.writeFileSync(file, renderPage(html));
            rendered++;
        } catch (error) {
            console.warn(`${path.relative(src, file)} keeps MathJax: ${error.message.slice(0, 160)}`);
        }
    }
    console.log(`Formulas rendered on ${rendered} pages`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
