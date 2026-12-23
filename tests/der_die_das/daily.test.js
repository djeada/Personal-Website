"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const data = require("../../src/tools/der_die_das/words.json");
const Daily = require("../../src/tools/der_die_das/daily.js");

const entries = data.words.map(([word, articles, plural, meaning, level, extra = {}]) => ({
    id: `${word}|${articles}`, word, articles, level, homograph: Boolean(extra.d), variants: (extra.v || "").split("").filter(Boolean),
}));
const ids = (key, list = entries) => Daily.pick(list, key).map((entry) => entry.id);
const calendar = (from, count) => Array.from({ length: count }, (_, i) => new Date(Date.parse(`${from}T00:00:00Z`) + i * 86400000).toISOString().slice(0, 10));

test("the date alone decides the ten nouns, whatever order the list is in", () => {
    const today = ids("2026-12-23");
    assert.equal(new Set(today).size, 10);
    assert.deepEqual(ids("2026-12-23"), today);
    assert.deepEqual(ids("2026-12-23", entries.slice().reverse()), today);
    assert.notDeepEqual(ids("2026-12-24"), today);
});

test("the draw itself never changes, so everyone gets the same nouns", () => {
    const list = Array.from({ length: 90 }, (_, i) => ({ id: `w${String(i).padStart(2, "0")}`, articles: "mfn"[i % 3], level: 1 + Math.floor(i / 30) }));
    assert.deepEqual(ids("2027-01-01", list), PINNED);
});
const PINNED = ["w89", "w10", "w78", "w11", "w45", "w21", "w70", "w52", "w38", "w19"];

test("a year of days is fair: ten nouns, every gender, no ambiguous words, an easy start", () => {
    const seen = new Set();
    for (const key of calendar("2027-01-01", 365)) {
        const words = Daily.pick(entries, key);
        assert.equal(words.length, 10, key);
        assert.equal(new Set(words).size, 10, key);
        for (const gender of "mfn") assert.ok(words.filter((w) => w.articles === gender).length >= 2, `${key} ${gender}`);
        assert.deepEqual([1, 2, 3].map((level) => words.filter((w) => w.level === level).length), [4, 3, 3], key);
        for (const word of words) assert.ok(word.articles.length === 1 && !word.homograph && !word.variants.length, word.id);
        seen.add(words.map((w) => w.id).join());
    }
    assert.equal(seen.size, 365);
});

test("the day follows the local calendar and steps back over months, years and leap days", () => {
    assert.equal(Daily.dateKey(new Date(2027, 0, 5, 0, 1)), "2027-01-05");
    assert.equal(Daily.dateKey(new Date(2027, 0, 5, 23, 59)), "2027-01-05");
    assert.equal(Daily.dayBefore("2027-01-01"), "2026-12-31");
    assert.equal(Daily.dayBefore("2028-03-01"), "2028-02-29");
});

test("a day takes ten answers and no more", () => {
    const daily = Daily.clean(null);
    for (let i = 0; i < 10; i++) assert.equal(Daily.record(daily, "2027-01-05", "m", i !== 3), true);
    assert.equal(Daily.record(daily, "2027-01-05", "m", true), false);
    assert.deepEqual(Daily.status(daily, "2027-01-05"), { answered: 10, right: 9, done: true });
    assert.equal(Daily.answers(daily, "2027-01-05")[3].correct, false);
});

test("the streak needs finished days in a row and survives until today is played", () => {
    const full = "mfnmfnmfnm";
    const daily = Daily.clean({ log: { "2026-12-30": full, "2026-12-31": full, "2027-01-01": full, "2027-01-03": full, "2027-01-04": "mf" } });
    assert.equal(Daily.streak(daily, "2027-01-01"), 3);
    assert.equal(Daily.streak(daily, "2027-01-02"), 3);
    assert.equal(Daily.streak(daily, "2027-01-04"), 1);
    assert.equal(Daily.streak(daily, "2027-01-05"), 0);
    assert.equal(Daily.played(daily), 4);
});

test("the shared text gives the score and the streak but no words or articles", () => {
    const daily = Daily.clean({ log: { "2027-01-05": "mfNmfnmfnM" } });
    const text = Daily.shareText(daily, "2027-01-05", "https://example.com/?daily=1");
    assert.equal(text, "Der Die Das, daily ten, 2027-01-05\n8/10   + + - + + + + + + -\nStreak: 1 day\nhttps://example.com/?daily=1");
    assert.match(text, /^[\x20-\x7e\n]+$/);
    for (const entry of Daily.pick(entries, "2027-01-05")) assert.ok(!text.includes(entry.word), entry.word);
});

test("damaged saves are ignored and an import never undoes a day already played here", () => {
    assert.deepEqual(Daily.clean({ log: { "2027-01-05": "mfx", nope: "mf", "2027-01-06": 7, "2027-01-07": "mF" } }), { log: { "2027-01-07": "mF" } });
    for (const raw of [undefined, null, 5, "x", { log: null }, []]) assert.deepEqual(Daily.clean(raw), { log: {} });
    const here = { log: { "2027-01-05": "mfnmfnmfnm", "2027-01-06": "m" } };
    const file = { log: { "2027-01-05": "MFNMFNMFNM", "2027-01-06": "mfn", "2027-01-04": "mfnmfnmfnm" } };
    assert.deepEqual(Daily.merge(here, file), { log: { "2027-01-05": "mfnmfnmfnm", "2027-01-06": "mfn", "2027-01-04": "mfnmfnmfnm" } });
    assert.deepEqual(Daily.merge(here, undefined), here);
});
