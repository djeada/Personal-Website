"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const Rules = require("../../src/tools/der_die_das/rules.js");
const Lookup = require("../../src/tools/der_die_das/lookup.js");
const Lists = require("../../src/tools/der_die_das/lists.js");
const { TOOL, load } = require("../../scripts/der_die_das/rules_block.js");

const SITE = path.join(TOOL, "../..");
const entries = load();
const rules = Rules.create(entries);
const { second } = Lookup.create(entries, rules);
const known = new Map(entries.concat(second).map((entry) => [entry.id, entry]));
const ARTICLE = { der: "m", die: "f", das: "n" };
const pages = fs.readdirSync(path.join(TOOL, "lists")).filter((name) => name.endsWith(".html"))
    .map((name) => ({ name, html: fs.readFileSync(path.join(TOOL, "lists", name), "utf8") }));
const text = (html) => html.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const one = (html, pattern) => (html.match(pattern) || [])[1];

function rows(html) {
    return Array.from(html.matchAll(/<tr>\s*<th lang="de" scope="row">([\s\S]*?)<\/th>\s*<td class="dl-plural"[^>]*>([\s\S]*?)<\/td>\s*<td class="dl-meaning">([\s\S]*?)<\/td>/g), (match) => {
        const words = text(match[1]).split(" ").filter((word) => word !== "or");
        const word = words.pop();
        return { word, id: `${word}|${words.map((article) => ARTICLE[article]).join("")}`, plural: text(match[2]), meaning: text(match[3]) };
    });
}

test("there is an index and one page for each list", () => {
    assert.deepEqual(pages.map((page) => page.name).sort(), Lists.LISTS.map((list) => `${list.id}.html`).concat("index.html").sort());
});

test("every reliable ending and every group belongs to exactly one list", () => {
    const wanted = rules.rules().map((rule) => rule.suffix).concat(rules.groups().map((group) => group.id), "infinitive").sort();
    assert.deepEqual(Lists.LISTS.flatMap(Lists.parts).sort(), wanted);
});

test("each page shows exactly the nouns that its practice link plays, with the right article", () => {
    Lists.LISTS.forEach((list) => {
        const { html } = pages.find((page) => page.name === `${list.id}.html`);
        const shown = rows(html);
        const ids = new Set(shown.map((row) => row.id));
        const expected = Lists.words(list, entries, rules, second).map((entry) => entry.id);
        assert.ok(expected.length >= 40, `${list.id} has only ${expected.length} nouns`);
        assert.deepEqual(expected.filter((id) => !ids.has(id)), [], list.id);
        shown.forEach((row) => {
            const entry = known.get(row.id);
            assert.ok(entry, `${list.id}: ${row.id} is not in the word list`);
            assert.ok(row.meaning && row.plural, `${list.id}: ${row.id} has an empty cell`);
        });
        if (!list.pairs) assert.equal(shown.length, expected.length, `${list.id} repeats a noun`);
        assert.ok(html.includes(`href="../index.html?list=${list.id}"`), list.id);
    });
});

test("shares in the text are the measured ones", () => {
    const ung = rules.rules().find((rule) => rule.suffix === "ung");
    const lead = text(one(pages.find((page) => page.name === "ung.html").html, /<p class="subtitle">([\s\S]*?)<\/p>/));
    assert.ok(lead.startsWith(`${ung.hits} of ${ung.total} nouns ending in -ung are die (${Rules.percent(ung.share)})`), lead);
    assert.equal(ung.exceptions.length, ung.total - ung.hits);
});

test("titles and descriptions are unique and fit a search result", () => {
    const titles = pages.map(({ html }) => text(one(html, /<title>([^<]*)<\/title>/)));
    const descriptions = pages.map(({ html }) => text(one(html, /<meta[^>]*content="([^"]*)"[^>]*name="description"/) || one(html, /<meta[^>]*name="description"[^>]*content="([^"]*)"/)));
    assert.equal(new Set(titles).size, pages.length);
    assert.equal(new Set(descriptions).size, pages.length);
    titles.forEach((title) => assert.ok(title.length <= 60, `${title.length}: ${title}`));
    descriptions.forEach((line) => assert.ok(line.length >= 80 && line.length <= 160, `${line.length}: ${line}`));
});

test("each page has its own address, breadcrumbs from the site root and links that lead somewhere", () => {
    pages.forEach(({ name, html }) => {
        const address = `https://adamdjellouli.com/tools/der_die_das/lists/${name.replace(/(index)?\.html$/, "")}`;
        assert.ok(html.match(/<link[^>]*rel="canonical"[^>]*>/)[0].includes(`href="${address}"`), name);
        const crumbs = one(html, /<div aria-label="Breadcrumb"([\s\S]*?)<\/div>/);
        Array.from(crumbs.matchAll(/href="([^"]+)"/g)).forEach(([, href]) => {
            assert.ok(href.startsWith("/") && href.endsWith(".html"), href);
            assert.ok(fs.existsSync(path.join(SITE, href)), href);
        });
        Array.from(html.matchAll(/\b(?:href|src)="([^"]+)"/g)).forEach(([, href]) => {
            if (/^(https?:|mailto:|data:)/.test(href)) return;
            const [file, id] = href.replace(/\?[^#]*/, "").split("#");
            const target = file ? path.join(file.startsWith("/") ? SITE : path.join(TOOL, "lists"), file) : path.join(TOOL, "lists", name);
            assert.ok(fs.existsSync(target), `${name}: ${href}`);
            if (id && target.endsWith(".html")) assert.ok(fs.readFileSync(target, "utf8").includes(`id="${id}"`), `${name}: ${href}`);
        });
    });
});

test("groups hold only nouns of their gender", () => {
    rules.groups().forEach((group) => group.entries.forEach((entry) => assert.equal(entry.articles, group.gender, entry.word)));
    assert.equal(rules.explain(known.get("Orange|f")).kind, "suffix");
    assert.equal(rules.explain(known.get("Welpe|m")).kind, "exception");
});

test("slurs and obscenities stay out of the word data", () => {
    const words = JSON.parse(fs.readFileSync(path.join(TOOL, "words.json"), "utf8")).words;
    const banned = /^(schlitzaug|fotz|nigger|neger|kanak|zigeuner|hure|nutte|schwuchtel|spast|krüppel|polack|itaker|fick|wichs|arsch|scheiß|scheiss|muschi|titte|schlampe|missgeburt|hurensohn|bastard)/i;
    assert.deepEqual(words.map((row) => row[0]).filter((word) => banned.test(word)), []);
    assert.equal(words.length, 6000);
});

test("meanings read as whole words", () => {
    const raw = new Set(JSON.parse(fs.readFileSync(path.join(TOOL, "words.json"), "utf8")).words.map((row) => `${row[0]}|${row[1]}`));
    const source = fs.readFileSync(path.join(TOOL, "lists.js"), "utf8");
    const clearer = Array.from(source.slice(source.indexOf("CLEARER = {"), source.indexOf("};")).matchAll(/"([^"|]+\|[mfn]+)":/g), (match) => match[1]);
    assert.ok(clearer.length > 100);
    assert.deepEqual(clearer.filter((id) => !raw.has(id)), []);
    assert.equal(Lists.meaning("Tüte|f", "usually"), "bag");
    assert.equal(Lists.meaning("Freitag|m", "friday"), "Friday");
    assert.equal(Lists.meaning("Marsch|m", "march"), "march");
    const fragments = /^(usually|term|any|pair|thin)$|\b(especially|particularly|principally|usually|typically|sometimes|synonym of|equivalent)\b/;
    pages.forEach(({ html }) => rows(html).forEach((row) => assert.ok(!fragments.test(row.meaning), `${row.id}: ${row.meaning}`)));
});

test("list links point to the page and section of a rule", () => {
    assert.equal(Lists.link("ung"), "lists/ung.html");
    assert.equal(Lists.link("tät"), "lists/ion-taet.html#taet");
    assert.equal(Lists.link("infinitive"), "lists/by-meaning.html#infinitive");
    assert.equal(Lists.link("xyz"), "");
    assert.equal(Lists.link(undefined), "");
    assert.ok(Lists.hasPair("See", entries, second));
    assert.ok(!Lists.hasPair("Wohnung", entries, second));
});
