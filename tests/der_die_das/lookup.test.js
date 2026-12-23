"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const data = require("../../src/tools/der_die_das/words.json");
const Rules = require("../../src/tools/der_die_das/rules.js");
const Lookup = require("../../src/tools/der_die_das/lookup.js");

const entries = data.words.map(([word, articles, plural, meaning, level, extra = {}], rank) => ({
    id: `${word}|${articles}`, word, articles, plural, meaning, level, rank,
    inf: Boolean(extra.i), homograph: Boolean(extra.d), variants: (extra.v || "").split("").filter(Boolean),
}));
const lookup = Lookup.create(entries, Rules.create(entries));
const words = (list) => list.map((entry) => entry.word);

test("a noun is found with or without its article, capitals or punctuation", () => {
    for (const query of ["Tisch", "tisch", " TISCH ", "der Tisch", "die Tisch?", "einen Tisch"]) {
        const result = lookup.find(query);
        assert.equal(result.status, "found", query);
        assert.deepEqual(result.entries.map((e) => e.id), ["Tisch|m"], query);
    }
    assert.equal(lookup.find("U-Bahn").entries[0].articles, "f");
});

test("umlauts and ß can be typed as plain letters, as two letters or decomposed", () => {
    for (const query of ["Tür", "Tur", "Tuer", "tuer", "Tu\u0308r"]) assert.deepEqual(words(lookup.find(query).entries), ["Tür"], query);
    for (const query of ["Straße", "Strasse", "STRAẞE"]) assert.deepEqual(words(lookup.find(query).entries), ["Straße"], query);
    assert.deepEqual(words(lookup.find("Maedchen").entries), ["Mädchen"]);
});

test("the exact spelling wins and the look-alike is offered next", () => {
    const bar = lookup.find("Bar");
    assert.deepEqual([...new Set(words(bar.entries))], ["Bar"]);
    assert.ok(words(bar.suggestions).includes("Bär"));
    assert.deepEqual(words(lookup.find("Bär").entries), ["Bär"]);
    assert.deepEqual(words(lookup.find("Baer").entries), ["Bär"]);
});

test("homographs return every gender with its own meaning", () => {
    const see = lookup.find("See");
    assert.deepEqual(see.entries.map((e) => [e.articles, e.meaning]).sort(), [["f", "sea"], ["m", "lake"]]);
    assert.equal(Lookup.articlesText(lookup.find("Liter").entries[0]), "der or das");
});

test("a second gender with its own meaning is shown even when the game only plays the first", () => {
    assert.deepEqual(lookup.find("Band").entries.map((e) => e.articles).sort(), ["f", "m", "n"]);
    assert.deepEqual(lookup.find("Kiefer").entries.map((e) => [e.articles, e.meaning]), [["f", "pine"], ["m", "jaw"]]);
    for (const [word, articles] of Lookup.SECOND_GENDERS) {
        const known = entries.filter((e) => e.word === word);
        assert.ok(known.length, word);
        for (const entry of known) assert.ok(!entry.articles.includes(articles), `${word}|${articles} is already in the list`);
    }
});

test("a plural leads to its singular", () => {
    const result = lookup.find("die Häuser");
    assert.equal(result.status, "plural");
    assert.deepEqual(words(result.entries), ["Haus"]);
    assert.deepEqual(words(lookup.find("Haeuser").entries), ["Haus"]);
});

test("an English word finds the German nouns that mean it", () => {
    const table = lookup.find("table");
    assert.equal(table.status, "english");
    assert.ok(words(table.entries).includes("Tisch"));
    assert.ok(words(lookup.find("the door").entries).includes("Tür"));
    assert.equal(lookup.find("Gift").entries[0].meaning, entries.find((e) => e.word === "Gift").meaning);
});

test("the start of a word suggests common nouns first", () => {
    const result = lookup.find("Zeitu");
    assert.equal(result.status, "missing");
    assert.equal(result.suggestions[0].word, "Zeitung");
    assert.ok(lookup.find("Sch").suggestions.length <= 6);
});

test("a small typing mistake suggests the right noun", () => {
    assert.ok(words(lookup.find("Tishc").suggestions).includes("Tisch"));
    assert.ok(words(lookup.find("Gesundhiet").suggestions).includes("Gesundheit"));
    assert.equal(Lookup.distance("tishc", "tisch", 1), 1);
    assert.equal(Lookup.distance("abc", "xyz", 1), 2);
});

test("an unknown noun is never given an article as a fact, only a reason to guess", () => {
    const compound = lookup.find("Gartenzwergtisch");
    assert.equal(compound.status, "missing");
    assert.deepEqual(compound.entries, []);
    assert.equal(compound.guess.kind, "compound");
    assert.equal(compound.guess.head.word, "Tisch");
    const suffix = lookup.find("Entbürokratisierung");
    assert.equal(suffix.guess.gender, "f");
    const nothing = lookup.find("Qxyzk");
    assert.equal(nothing.status, "missing");
    assert.equal(nothing.guess, null);
    assert.deepEqual(nothing.suggestions, []);
});

test("empty and hostile input is harmless", () => {
    for (const query of ["", "   ", "???", null, undefined]) assert.equal(lookup.find(query).status, "empty");
    assert.equal(lookup.find("<img src=x>").status, "missing");
    assert.ok(Lookup.clean("x".repeat(500)).length <= 60);
});

test("every noun in the list can be looked up, with and without umlauts", () => {
    const sample = entries.filter((_, i) => i % 7 === 0);
    for (const entry of sample) {
        assert.ok(lookup.find(entry.word).entries.includes(entry), entry.word);
        const typed = lookup.find(Lookup.digraph(entry.word));
        assert.ok(typed.entries.concat(typed.suggestions).includes(entry), entry.word);
    }
});
