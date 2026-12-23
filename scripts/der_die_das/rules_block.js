"use strict";
// The gender rules on the game page as plain HTML, so they can be read and found without JavaScript.
// The shares are measured on words.json. build_pages.js writes them.
const fs = require("fs");
const path = require("path");
const Rules = require("../../src/tools/der_die_das/rules.js");
const Lists = require("../../src/tools/der_die_das/lists.js");

const TOOL = path.join(__dirname, "../../src/tools/der_die_das");
const PAGE = path.join(TOOL, "index.html");
const NAME = { m: "masculine", f: "feminine", n: "neuter" };
const { ARTICLE, percent } = Rules;

const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const noun = (entry, gender) => `<b class="ddd-a-${gender}">${ARTICLE[gender]}</b> ${escape(entry.word)}`;
const byLevel = (list) => list.slice().sort((a, b) => a.level - b.level || a.rank - b.rank);

function load() {
    const data = JSON.parse(fs.readFileSync(path.join(TOOL, "words.json"), "utf8"));
    return data.words.map(([word, articles, plural, meaning, level, extra = {}], rank) => ({
        id: `${word}|${articles}`, word, articles, plural, meaning: Lists.meaning(`${word}|${articles}`, meaning), level, rank, inf: Boolean(extra.i),
        genders: articles.split(""), homograph: Boolean(extra.d), variants: (extra.v || "").split("").filter(Boolean), variantNote: extra.vn || "",
    }));
}

function row(item, gender) {
    const examples = byLevel(item.words).slice(0, 4).map((entry) => noun(entry, gender)).join(", ");
    const except = byLevel(item.exceptions).slice(0, 3).map((entry) => noun(entry, entry.articles[0])).join(", ");
    return `<div class="ddd-rule">
<div class="ddd-rule-head"><span class="ddd-rule-name">${escape(item.name)}</span><span class="ddd-rule-share">${item.share}</span><a aria-label="List: ${escape(item.name)}" class="la-link ddd-rule-list" href="${Lists.link(item.id)}">List</a><button aria-label="Practise ${escape(item.name)}" class="la-link ddd-rule-go" data-rule="${item.id}" disabled="" type="button">Practise</button></div>
<p class="ddd-rule-examples" lang="de">${examples}${except ? `<span class="ddd-except"><span lang="en">but</span> ${except}</span>` : ""}</p>
</div>`;
}

function render(entries) {
    const rules = Rules.create(entries);
    const only = (gender) => entries.filter((entry) => entry.articles === gender).length;
    const share = (count) => percent(count / entries.length);
    const kinds = entries.map((entry) => rules.explain(entry).kind);
    const covered = kinds.filter((kind) => ["suffix", "group", "infinitive", "compound"].includes(kind)).length;
    const lead = `<p class="ddd-section-lead" id="rulesLead">Of the ${entries.length.toLocaleString("en")} common nouns in this game, ${share(only("m"))} are der, ${share(only("f"))} are die and ${share(only("n"))} are das. ` +
        `For ${share(covered)} of them the ending, the last part of a compound or the meaning gives the gender away. The number next to each ending is how often it is right, counted on these nouns. The <a href="lists/index.html">noun lists</a> show every word, with its plural and meaning.</p>`;
    const groups = ["f", "n", "m"].map((gender) => {
        const items = rules.rules().filter((rule) => rule.gender === gender).map((rule) => ({
            id: rule.suffix, name: `-${rule.suffix}`, share: `${percent(rule.share)} of ${rule.total}`, words: rule.words, exceptions: rule.exceptions,
        }));
        rules.groups().filter((group) => group.gender === gender && group.entries.length).forEach((group) => items.push({
            id: group.id, name: group.title, share: `${group.entries.length} nouns`, words: group.entries, exceptions: [],
        }));
        if (gender === "n") items.push({ id: "infinitive", name: "Verbs used as nouns", share: "always", words: rules.wordsForRule("infinitive"), exceptions: [] });
        return `<section class="ddd-rule-group ddd-a-${gender}">
<h3><span lang="de">${ARTICLE[gender]}</span> <small>${NAME[gender]}</small></h3>
${items.map((item) => row(item, gender)).join("\n")}
</section>`;
    });
    return { lead, groups: groups.join("\n") };
}

// The site formatter re-indents pages, so compare without the space between tags.
const squash = (html) => html.replace(/\s+/g, " ").replace(/> </g, "><").trim();
const LEAD = /<p class="ddd-section-lead" id="rulesLead">[\s\S]*?<\/p>/;
const VIEW = /(<div class="ddd-rules" id="rulesView">)([\s\S]*?)(<\/div>\s*<p class="ddd-credit">)/;

function apply(page) {
    const { lead, groups } = render(load());
    if (!LEAD.test(page) || !VIEW.test(page)) throw new Error("The rules block is missing from index.html");
    if (squash(page.match(LEAD)[0]) === squash(lead) && squash(page.match(VIEW)[2]) === squash(groups)) return page;
    return page.replace(LEAD, () => lead).replace(VIEW, (_, open, body, close) => `${open}\n${groups}\n${close}`);
}

module.exports = { PAGE, TOOL, apply, escape, load, squash };
