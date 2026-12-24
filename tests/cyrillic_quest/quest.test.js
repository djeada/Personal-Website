"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Quest = require("../../src/tools/cyrillic_quest/quest.js");

const folder = path.join(__dirname, "../../src/tools/cyrillic_quest");
const words = JSON.parse(fs.readFileSync(path.join(folder, "words.json"), "utf8"));
const page = fs.readFileSync(path.join(folder, "index.html"), "utf8");
const marks = (word, answer) => Quest.compare(word, answer).marks.map((m) => `${m.letter}:${m.got}${m.ok ? "" : "!"}${m.surplus ? `+${m.surplus}` : ""}`).join(" ");

test("every word follows the alphabet of the page, and appears once in its category", () => {
    for (const [category, list] of Object.entries(words)) {
        assert.equal(new Set(list.map((w) => w.cyrillic)).size, list.length, `${category} has no double word`);
        for (const word of list) {
            assert.equal(word.transliteration, Quest.transliterate(word.cyrillic), word.cyrillic);
            assert.match(word.cyrillic, /^[А-Яа-яЁё ]+$/, `${word.cyrillic} has no Latin letters in it`);
            assert.ok(word.translation.trim());
            assert.ok(Quest.compare(word.cyrillic, word.transliteration).ok);
        }
    }
});

test("the alphabet on the page and the rules agree on every reading and colour", () => {
    const rows = [...page.matchAll(/<tr(?: class="(\w+)")? data-letter="(.)">\s*<td class="cyrillic-letter">(.)<small>(.)<\/small><\/td>\s*<td class="latin-letter">([^<]+)<\/td>/g)];
    assert.equal(rows.length, 33);
    for (const [, group, letter, upper, lower, latin] of rows) {
        assert.equal(latin.toLowerCase(), Quest.RULES[letter]);
        assert.equal(upper.toLowerCase(), letter);
        assert.equal(lower, letter);
        assert.equal(group || "new", Quest.kind(letter));
    }
});

test("the category buttons of the page are the categories of the word list", () => {
    assert.deepEqual([...page.matchAll(/data-category="([^"]+)"/g)].map((m) => m[1]), Object.keys(words));
});

test("spellings that counted as right before still do", () => {
    const old = { "чай": "chai", "картофель": "kartofel", "самолёт": "samolet", "поезд": "poyezd", "красный": "krasny",
        "зелёный": "zelyony", "жёлтый": "zhelty", "чёрный": "cherny", "серый": "seryy", "синий": "siniy", "США": "SSHA",
        "Египет": "Yegipet", "апельсин": "apel'sin", "свинья": "svin'ya", "игра на гитаре": "igra  na gitare" };
    for (const [word, answer] of Object.entries(old)) assert.ok(Quest.compare(word, answer).ok, `${answer} for ${word}`);
    assert.ok(Quest.compare("апельсин", "apelsin").ok, "the soft sign may be left out");
    assert.ok(Quest.compare("апельсин", "apel\u2019sin").ok, "a curly apostrophe from a phone counts");
});

test("a wrong answer is lined up with the word letter by letter", () => {
    assert.equal(marks("ресторан", "pectopah"), "р:p! е:e с:c! т:t о:o р:p! а:a н:h!");
    assert.equal(marks("сыр", "cbip"), "с:c! ы:bi! р:p!");
    assert.equal(marks("вода", "boda"), "в:b! о:o д:d а:a");
    assert.equal(marks("кот", "ko"), "к:k о:o т:!");
    assert.equal(marks("хлеб", "hleb"), "х:h! л:l е:e б:b");
    assert.equal(Quest.compare("кот", "kott").ok, false);
    assert.deepEqual(Quest.explain(Quest.compare("ресторан", "pectopah").marks), ["р reads r, not p", "с reads s, not c", "н reads n, not h"]);
    assert.deepEqual(Quest.explain(Quest.compare("кот", "ko").marks), ["т is missing, it reads t"]);
    assert.deepEqual(Quest.explain(Quest.compare("кот", "kott").marks), ["t is too much"]);
});

test("any answer gives one mark for each letter", () => {
    for (const word of words.food.concat(words.activities)) {
        for (const answer of ["x", "", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "shchzhkh", `${word.translation}q`]) {
            const result = Quest.compare(word.cyrillic, answer);
            assert.equal(result.marks.length, word.cyrillic.length);
            assert.equal(result.ok, false, `${answer} is not ${word.cyrillic}`);
        }
    }
});

test("the first words are the easiest, and each category goes from easy to hard", () => {
    const first = Quest.easiestFirst(words["first words"]).map((w) => w.cyrillic);
    for (const word of first.slice(0, 6)) assert.ok(Quest.lettersOf(word).every((letter) => Quest.kind(letter) === "same"), `${word} reads as it looks`);
    for (const list of Object.values(words)) {
        const effort = Quest.easiestFirst(list).map((w) => Quest.effort(w.cyrillic));
        assert.deepEqual(effort, effort.slice().sort((a, b) => a - b));
    }
    assert.deepEqual(Quest.lettersOf("метро"), ["е", "м", "о", "р", "т"], "help lists the letters in the order of the alphabet, not of the word");
});

test("only the first try counts as right at once, and a finished word stays finished", () => {
    const { FIRST, HELPED, OPEN, CLEARED, record } = Quest;
    assert.equal(record(undefined, true, false), FIRST);
    assert.equal(record(undefined, true, true), HELPED);
    assert.equal(record(undefined, false, false), OPEN);
    assert.equal(record(OPEN, true, false), HELPED);
    for (const status of [FIRST, HELPED, CLEARED]) {
        assert.equal(record(status, false, false), status);
        assert.equal(record(status, true, true), status);
    }
    const list = ["а", "б", "в", "г"].map((cyrillic) => ({ cyrillic }));
    const done = { "а": FIRST, "б": HELPED, "г": OPEN };
    assert.equal(Quest.nextOpen(list, done, 0), 2);
    assert.equal(Quest.nextOpen(list, done, 3), 3);
    assert.equal(Quest.nextOpen(list, { ...done, "г": CLEARED }, 3), 2, "the search goes round to the start");
    assert.equal(Quest.nextOpen(list, { "а": 1, "б": 1, "в": 2, "г": 4 }, 0), -1);
    const result = Quest.summary(list, done);
    assert.deepEqual([result.read, result.first, result.missed, result.accuracy, result.repeat.length], [2, 1, 2, 33, 1]);
});
