"use strict";
// The promo reel (scripts/reels/der_die_das) teaches five pairs of nouns whose meaning
// changes with the article. Every fact on screen is checked here against the game's own
// word data, so the reel cannot drift from what the game teaches.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const data = require("../../src/tools/der_die_das/words.json");
const Rules = require("../../src/tools/der_die_das/rules.js");

const dir = path.join(__dirname, "../../scripts/reels/der_die_das");
const job = JSON.parse(fs.readFileSync(path.join(dir, "job.json"), "utf8"));
const brief = fs.readFileSync(path.join(dir, "brief.txt"), "utf8");
const inputs = job.inputs;
const entries = data.words.map(([word, articles, plural, meaning, level, extra = {}]) => ({ word, articles, plural, meaning, level, inf: Boolean(extra.i), extra }));
// A homograph: one spelling, one entry per article, each with its own meaning.
const senses = (word) => entries.filter((e) => e.word === word);
const meanings = (entry) => entry.meaning.split(/,\s*/);
const rounds = [1, 2, 3, 4, 5].map((i) => ({ prompt: inputs[`prompt_${i}`], answer: inputs[`answer_${i}`], hint: inputs[`hint_${i}`], note: inputs[`note_${i}`] }));

test("the reel uses VideoGenome's quiz template with the three articles as answers", () => {
    assert.equal(job.template, "social.quiz-challenge");
    assert.deepEqual([inputs.option_1, inputs.option_2, inputs.option_3], ["der", "die", "das"]);
    assert.equal(inputs.option_4, undefined);
    assert.equal(inputs.answer_style, "prefix");
});

test("every prompt is a noun whose meaning changes with its article", () => {
    for (const { prompt } of rounds) {
        const found = senses(prompt);
        assert.ok(found.length >= 2, `${prompt} must have two meanings in words.json`);
        assert.ok(found.every((e) => e.extra.d), `${prompt} must be marked as a homograph`);
        assert.equal(new Set(found.map((e) => e.articles)).size, found.length, `${prompt}: each meaning has its own article`);
    }
});

test("every answer is the article of the meaning the hint asks for", () => {
    for (const round of rounds) {
        const [, meaning] = round.hint.match(/^the (.+)$/) || [];
        const entry = senses(round.prompt).find((e) => meanings(e).includes(meaning));
        assert.ok(entry, `${round.prompt}: no meaning "${meaning}"`);
        assert.equal(round.answer, Rules.ARTICLE[entry.articles], round.prompt);
    }
});

test("every twist names the other article and its meaning", () => {
    for (const round of rounds) {
        const [, art, word, meaning] = round.note.match(/^(der|die|das) (\S+) = (?:the|a) (.+)$/) || [];
        assert.equal(word, round.prompt, round.note);
        assert.notEqual(art, round.answer, `${round.note} must use the other article`);
        const entry = senses(word).find((e) => Rules.ARTICLE[e.articles] === art);
        assert.ok(entry && meanings(entry).includes(meaning), `${round.note} vs words.json`);
    }
});

test("the call to action and link are true", () => {
    assert.match(inputs.cta, /6,000/);
    assert.ok(entries.length >= 6000, `the game has ${entries.length} nouns`);
    const page = fs.readFileSync(path.join(__dirname, "../../src/tools/der_die_das/index.html"), "utf8");
    assert.ok(page.includes(`https://${inputs.link}/`), "link must be the page's canonical URL");
});

test("every verbatim fact in the job appears in the brief, so `videogenome create` can rebuild it", () => {
    const verbatim = Object.entries(inputs).filter(([key]) => /^(option|prompt|answer|hint|note)_\d$|^(cta|link)$/.test(key));
    for (const [key, value] of verbatim) assert.ok(brief.includes(value), `${key}: "${value}" is not in brief.txt`);
});
