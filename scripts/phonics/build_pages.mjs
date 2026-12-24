/*
 * Builds the German and Arabic pages of Phonics Adventure, and in every language the pages to print:
 * worksheets, name tracing and little books.
 *
 *   node scripts/phonics/build_pages.mjs           write the pages
 *   node scripts/phonics/build_pages.mjs --check   only report pages that are out of date
 *
 * Sources, all other pages are output:
 *   src/tools/learn_to_read/index.html    markup of the game page (and the site's menu and footer)
 *   src/tools/learn_to_read/strings.js    every word on the pages, in each language
 *   src/tools/learn_to_read/content.js    letters, words and stories, for the numbers in the text
 *   scripts/phonics/pages.json            search titles, descriptions and breadcrumbs
 *
 * The text in index.html is refreshed from strings.js as well, so it never goes stale. In a full site
 * build this runs after every step that rewrites pages and before the sitemap.
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TOOL = path.resolve(HERE, "../../src/tools/learn_to_read");
const URL_ROOT = "https://adamdjellouli.com/tools/learn_to_read/";
const SUFFIX = " | Adam Djellouli";
const check = process.argv.includes("--check");

const read = (file) => fs.readFileSync(file, "utf8");
const sandbox = { window: {} };
for (const file of ["content.js", "strings.js"]) vm.runInNewContext(read(path.join(TOOL, file)), sandbox);
const { PhonicsContent: content, PhonicsStrings: strings } = sandbox.window;
const pages = JSON.parse(read(path.join(HERE, "pages.json")));
const template = read(path.join(TOOL, "index.html"));

const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const folder = (language) => (language === "en" ? "" : `${language}/`);
const isRtl = (language) => Boolean(content[language].rtl);
const words = (language, key, vars = {}) => {
    const text = strings[language][key];
    if (text === undefined) throw new Error(`strings.js has no "${key}" in ${language}`);
    return text.replace(/\{(\w+)\}/g, (_, name) => vars[name] ?? "");
};

// Every replacement must find its place: a silent miss would leave English text on a German page.
function swap(html, pattern, replacement, what) {
    const matches = html.match(new RegExp(pattern.source, `${pattern.flags.replace("g", "")}g`));
    if (!matches) throw new Error(`index.html: cannot find ${what}`);
    return html.replace(pattern, replacement);
}
const setById = (html, id, text) => swap(html, new RegExp(`(<(\\w+)\\b[^>]*\\bid="${id}"[^>]*>)[^<]*(</\\2>)`), (_, open, tag, close) => open + escape(text) + close, `#${id}`);

// Replaces the content of the tag that has the given attribute, whatever the order of its attributes.
function setTag(html, tag, having, attribute, value) {
    let found = false;
    const out = html.replace(new RegExp(`<${tag}\\b[^>]*>`, "g"), (markup) => {
        if (found || !markup.includes(having)) return markup;
        found = true;
        return markup.replace(new RegExp(`\\b${attribute}="[^"]*"`), () => `${attribute}="${escape(value)}"`);
    });
    if (!found) throw new Error(`index.html: cannot find <${tag}> with ${having}`);
    return out;
}

function translateText(html, language) {
    const facts = content.facts(language);
    let out = html.replace(/(<(\w+)\b[^>]*\bdata-i18n="(\w+)"[^>]*>)[^<]*(<\/\2>)/g, (_, open, tag, key, close) => open + escape(words(language, key, facts)) + close);
    const total = content[language].paths.letters.levels.length;
    out = setById(out, "sound-label", words(language, "soundOn"));
    out = setById(out, "stat-level", "0");
    out = setById(out, "stat-level-label", words(language, "levelsDone", { total }));
    out = setById(out, "play-next-label", `${words(language, "path_letters")} · ${words(language, "playLevel", { n: 1 })}`);
    out = setById(out, "path-hint", words(language, "pathHint_letters"));
    return setById(out, "map-title", `${words(language, "mapTitle")}: ${words(language, "path_letters")}`);
}

// Links and files in index.html are relative to its own folder.
const deeper = (html, levels) => html.replace(/\b(href|src)="(?!https?:|\/|#|data:|mailto:)([^"]*)"/g, (_, name, value) => `${name}="${"../".repeat(levels)}${value}"`);

function head(html, { language, title, description, address, versions }) {
    const url = URL_ROOT + address;
    const full = (title + SUFFIX).length <= 65 ? title + SUFFIX : title;
    let out = swap(html, /<title>[^<]*<\/title>/, `<title>${escape(full)}</title>`, "<title>");
    out = setTag(out, "meta", 'name="description"', "content", description);
    out = setTag(out, "meta", 'property="og:title"', "content", title);
    out = setTag(out, "meta", 'property="og:description"', "content", description);
    out = setTag(out, "meta", 'property="og:url"', "content", url);
    out = setTag(out, "link", 'rel="canonical"', "href", url);
    out = out.replace(/[ \t]*<link\b[^>]*\bhreflang="[^"]*"[^>]*>\n?/g, "");
    const alternates = [...content.languages.map((code) => [code, code]), ["x-default", "en"]]
        .map(([code, target]) => `    <link href="${URL_ROOT}${versions(target)}" hreflang="${code}" rel="alternate" />\n`).join("");
    out = swap(out, /([ \t]*<link\b[^>]*rel="canonical"[^>]*>\n)/, (line) => line + alternates, "the canonical link");
    const data = {
        "@context": "https://schema.org",
        "@type": "WebPage",
        name: title,
        url,
        description,
        inLanguage: language
    };
    out = swap(out, /(<script\b[^>]*id="structured-data"[^>]*>)[\s\S]*?(<\/script>)/, (_, open, close) => open + JSON.stringify(data) + close, "the structured data");
    return swap(out, /<html\b[^>]*>/, `<html${isRtl(language) ? ' dir="rtl"' : ""} lang="${language}">`, "<html>");
}

// The site's own menu and footer are English on every page.
const siteParts = (html) => html.replace(/<nav\b(?![^>]*\blang=)/, '<nav lang="en"').replace(/<footer>/, '<footer lang="en">');

function breadcrumbs(language, trail) {
    const items = [
        `<a href="/index.html">${escape(pages[language].home)}</a>`,
        `<a href="/core/tools.html">${escape(pages[language].tools)}</a>`,
        ...trail.slice(0, -1).map(([name, href]) => `<a href="${href}">${escape(name)}</a>`),
        `<span aria-current="page">${escape(trail.at(-1)[0])}</span>`
    ];
    return `<div aria-label="${escape(pages[language].breadcrumb)}" class="breadcrumbs" role="navigation">
            <ol>
${items.map((item) => `                <li>${item}</li>`).join("\n")}
            </ol>
        </div>`;
}
const setBreadcrumbs = (html, markup) => swap(html, /<div\b[^>]*class="breadcrumbs"[^>]*>[\s\S]*?<\/div>/, () => markup, "the breadcrumb");

function languageLinks(language, target) {
    const names = { en: "English", de: "Deutsch", ar: "العربية" };
    return `<div aria-label="${escape(words(language, "learningLanguage"))}" class="pa-language" role="group">
${content.languages.map((code) => `                        <a${code === language ? ' aria-current="true"' : ""} data-language="${code}"${isRtl(code) ? ' dir="rtl"' : ""} href="${target(code)}" hreflang="${code}" lang="${code}">${names[code]}</a>`).join("\n")}
                    </div>`;
}
// Text added to the English page for search (scripts/seo/tools.json) is not translated, so it stays there.
const withoutSearchBlocks = (html) => html.replace(/[ \t]*<(section|aside)\b[^>]*\bdata-search-block\b[\s\S]*?<\/\1>[ \t]*\n?/g, "");

function gamePage(language) {
    let html = deeper(withoutSearchBlocks(template), 1);
    html = head(html, { language, ...pages[language], address: folder(language), versions: folder });
    html = translateText(html, language);
    html = setBreadcrumbs(html, breadcrumbs(language, [[strings[language].title]]));
    html = swap(html, /<div\b[^>]*class="pa-language"[^>]*>[\s\S]*?<\/div>/, () => languageLinks(language, (code) => (code === language ? "./" : `../${folder(code)}`)), "the language links");
    html = swap(html, /<div\b[^>]*id="phonics-app"[^>]*>/, `<div data-base="../" data-page-language="${language}"${isRtl(language) ? ' dir="rtl"' : ""} id="phonics-app" lang="${language}">`, "#phonics-app");
    html = html.replace(/(<a\b[^>]*\bdata-sheets="([^"]*)"[^>]*\bhref=")[^"]*"/g, '$1worksheets/$2"');
    html = swap(html, /(<noscript>\s*<p>)[^<]*/, (_, open) => open + escape(words(language, "noScript")), "the note for browsers without scripts");
    return siteParts(html);
}

/* ---------- The pages to print ---------- */
const PAPER = {
    sheets: { address: "worksheets/", script: "worksheets.js", link: "sheetsLink" },
    name: { address: "worksheets/name/", script: "names.js", link: "nameLink" },
    books: { address: "worksheets/books/", script: "books.js", link: "booksLink" }
};
const radios = (s, name, options) => options.map(([value, key], i) => `<label class="pa-chip"><input${i ? "" : ' checked=""'} name="${name}" type="radio" value="${value}" /><span>${s(key)}</span></label>`).join("\n                        ");
const field = (legend, content) => `<fieldset>
                    ${legend}
                    ${content}
                </fieldset>`;
const choices = (s) => `<div class="pa-chips" id="choice"></div>
                    <p class="pa-sheets-all"><button id="choose-all" type="button">${s("sheetsAll")}</button><button id="choose-none" type="button">${s("sheetsNone")}</button></p>`;
const tips = (s, keys) => `<h2>${s("sheetsTipsTitle")}</h2>
${keys.map((key) => `                <p>${s(key)}</p>`).join("\n")}`;

// How the folded page looks after each step, from above; the thick line is the cut.
const foldPictures = [
    '<path d="M10 20h140v70H10z"/><path d="M45 20v70M80 20v70M115 20v70M10 55h140" stroke-dasharray="5 4"/>',
    '<path d="M45 20h70v70H45z"/><path d="M80 20v70M80 55h35" stroke-dasharray="5 4"/><path d="M45 55h35" stroke-width="6"/><path d="M41 20v70" stroke-width="2"/>',
    '<path d="M22 55h28l30-24 30 24h28M50 55l30 24 30-24"/><path d="M2 55h12m-5-5 5 5-5 5M158 55h-12m5-5-5 5 5 5"/>',
    '<path d="M52 18h50v74H52zM102 24h5v74H57v-6M107 30h5v74H62v-6"/><path d="M64 36h26M64 46h18"/>'
];

const paperBody = {
    sheets: (s) => ({
        controls: [
            field(`<legend>${s("sheetsType")}</legend>`, `<div class="pa-chips is-words">
                        ${radios(s, "sheet-type", ["trace", "write", "match"].map((type) => [type, `sheet_${type}`]))}
                    </div>`),
            field(`<legend id="choice-title">${s("sheetsLetters")}</legend>`, choices(s))
        ],
        print: s("sheetsPrint", { n: 3 }),
        about: tips(s, ["sheetsTipPdf", "sheetsTipLink", "sheetsTipOrder"])
    }),
    name: (s, language) => ({
        controls: [
            `<div class="pa-names">
                    <label for="names">${s("nameLabel")}</label>
                    <textarea aria-describedby="name-private" autocapitalize="words" autocomplete="off" autocorrect="off" data-gramm="false" id="names" placeholder="${s("nameSample")}" rows="3" spellcheck="false" translate="no"></textarea>
                    <p class="pa-note" id="name-private">${s("namePrivate")}</p>
                </div>`,
            field(`<legend>${s("nameLines")}</legend>`, `<div class="pa-chips is-words">
                        ${radios(s, "name-lines", [["big", "nameBig"], ["small", "nameSmall"]])}
                    </div>`),
            // Arabic letters have no capitals.
            content[language].caseless ? "" : field(`<legend>${s("nameCase")}</legend>`, `<div class="pa-chips is-words">
                        ${radios(s, "name-case", [["typed", "nameTyped"], ["upper", "nameUpper"]])}
                    </div>`)
        ],
        print: s("nameEmpty"),
        note: '<p class="pa-note" id="name-note" role="status"></p>',
        about: tips(s, ["sheetsTipPdf", "nameTipLong"])
    }),
    books: (s) => ({
        controls: [field(`<legend>${s("booksChoose")}</legend>`, choices(s).replace('class="pa-chips"', 'class="pa-chips is-words"'))],
        print: s("sheetsPrintOne"),
        hint: s("booksUpside"),
        about: `<h2>${s("booksFold")}</h2>
                <ol class="pa-fold">
${foldPictures.map((drawing, i) => `                    <li><svg aria-hidden="true" fill="none" height="110" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" viewBox="0 0 160 110" width="160">${drawing}</svg><p>${s(`booksStep${i + 1}`)}</p></li>`).join("\n")}
                </ol>`
    })
};

function paperPage(language, kind) {
    const s = (key, vars) => escape(words(language, key, vars));
    const { address, script } = PAPER[kind];
    const up = address.split("/").length - 1 + (language === "en" ? 0 : 1);
    const toTool = "../".repeat(up);
    const own = toTool + folder(language);
    const body = paperBody[kind](s, language);
    const site = `/tools/learn_to_read/${folder(language)}`;
    const crumbs = [[strings[language].title, site], ...(kind === "sheets" ? [] : [[strings[language].sheetsCrumb, `${site}worksheets/`]]), [strings[language][`${kind}Crumb`]]];
    const others = Object.values(PAPER).filter((page) => page !== PAPER[kind]).map((page) => `<a class="pa-paper-link" href="${own}${page.address}">${s(page.link)}</a>`);
    const main = `<main class="tool-main pa" id="main-content" tabindex="-1">
        ${breadcrumbs(language, crumbs)}
        <div data-base="${toTool}" data-page-language="${language}"${isRtl(language) ? ' dir="rtl"' : ""} id="phonics-sheets" lang="${language}">
            <header class="pa-header pa-sheets-ui">
                <div>
                    <h1>${s(`${kind}Title`)}</h1>
                    <p class="pa-intro">${s(`${kind}Intro`)}</p>
                </div>
                <div class="pa-tools">
                    ${languageLinks(language, (code) => (code === language ? "./" : `${toTool}${folder(code)}${address}`))}
                    <div class="pa-paper-links">
                        ${[...others, `<a class="pa-paper-link" href="${own}">${s("sheetsBack")}</a>`].join("\n                        ")}
                    </div>
                </div>
            </header>
            <div class="pa-sheets-desk">
            <section class="pa-sheets-controls pa-sheets-ui">
                ${body.controls.filter(Boolean).join("\n                ")}
                <div class="pa-sheets-go"><button class="pa-play-button" id="print-sheets" type="button"><span aria-live="polite" id="print-label">${body.print}</span></button></div>${body.note ? `\n                ${body.note}` : ""}
            </section>
            <h2 class="pa-sheets-ui">${s("sheetsPreview")}</h2>${body.hint ? `\n            <p class="pa-section-hint pa-sheets-ui">${body.hint}</p>` : ""}
            <div class="pa-sheets${kind === "books" ? " is-wide" : ""}" id="sheets"></div>
            </div>
            <section class="pa-about pa-sheets-ui">
                ${body.about}
            </section>
            <noscript>
                <p>${s("noScript")}</p>
            </noscript>
        </div>
    </main>`;
    let html = withoutSearchBlocks(template);
    // Ads placed between the sheets would end up on paper, so the pages to print load none.
    html = html.replace(/[ \t]*<script\b[^>]*adsbygoogle\.js[^>]*><\/script>\n?/, "");
    html = deeper(html, up);
    html = head(html, { language, ...pages[language][kind], address: folder(language) + address, versions: (code) => folder(code) + address });
    html = swap(html, /<main\b[\s\S]*<\/main>/, () => main, "<main>");
    html = swap(html, /<body class="([^"]*)"/, '<body class="$1 phonics-sheets-page"', "<body>");
    html = swap(html, /([ \t]*)(<link\b[^>]*href="[^"]*learn_to_read\/style\.css"[^>]*>|<link\b[^>]*href="(?:\.\.\/)+style\.css"[^>]*>)/, (_, indent, link) => `${indent}${link}\n${indent}<link href="${toTool}worksheets.css" rel="stylesheet" type="text/css" />`, "the tool's style sheet");
    html = html.replace(/[ \t]*<script src="[^"]*audio\/manifest\.js"><\/script>\n?/, "");
    html = swap(html, /([ \t]*)<script src="((?:\.\.\/)+)app\.js"><\/script>/, (_, indent, tool) => `${indent}<script src="${tool}paper.js"></script>\n${indent}<script src="${tool}${script}"></script>`, "the game script");
    return siteParts(html);
}

const output = { "index.html": translateText(template, "en") };
for (const language of content.languages) {
    if (language !== "en") output[`${language}/index.html`] = gamePage(language);
    for (const kind of Object.keys(PAPER)) output[`${folder(language)}${PAPER[kind].address}index.html`] = paperPage(language, kind);
}
const stale = Object.entries(output).filter(([file, html]) => {
    const target = path.join(TOOL, file);
    return !fs.existsSync(target) || read(target) !== html;
});
if (check) {
    stale.forEach(([file]) => console.error(`Out of date: ${file}`));
    if (stale.length) console.error("Run: node scripts/phonics/build_pages.mjs");
    process.exitCode = stale.length ? 1 : 0;
} else {
    for (const [file, html] of stale) {
        fs.mkdirSync(path.dirname(path.join(TOOL, file)), { recursive: true });
        fs.writeFileSync(path.join(TOOL, file), html);
    }
    console.log(`Phonics pages: ${stale.length} written, ${Object.keys(output).length - stale.length} unchanged.`);
}
