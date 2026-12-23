"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { PAGE, TOOL } = require("../../scripts/der_die_das/rules_block.js");
const { stale } = require("../../scripts/der_die_das/build_pages.js");
const Lists = require("../../src/tools/der_die_das/lists.js");

const page = fs.readFileSync(PAGE, "utf8");
const start = page.indexOf('id="rulesView"');
const view = page.slice(start, page.indexOf("ddd-credit", start));

test("the rules and the list pages match the word list (else run node scripts/der_die_das/build_pages.js)", () => {
    assert.deepEqual(stale(), []);
});

test("the rules read as text without scripts, with their shares, examples and exceptions", () => {
    const text = view.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    for (const part of ["-ung 99% of", "-keit", "-chen", "-ismus", "Days, months and seasons", "Verbs used as nouns", "but"]) assert.ok(text.includes(part), part);
    assert.ok(!text.includes("das Orange"), "die Orange is the fruit, not a neuter colour");
});

test("every rule on the page links to its place in a list", () => {
    const rules = Array.from(view.matchAll(/data-rule="([^"]+)"/g), (match) => match[1]);
    const links = Array.from(view.matchAll(/href="(lists\/[^"]+)"/g), (match) => match[1]);
    assert.ok(rules.length > 30);
    assert.deepEqual(links, rules.map(Lists.link));
    links.forEach((href) => {
        const [file, id] = href.split("#");
        const html = fs.readFileSync(path.join(TOOL, file), "utf8");
        if (id) assert.ok(html.includes(`id="${id}"`), href);
    });
});
