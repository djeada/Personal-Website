"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Lab = require("../../src/tools/shared/optics/lab.js");

test("ease starts at 0, ends at 1 and never goes backwards", () => {
    assert.equal(Lab.easeInOut(0), 0);
    assert.equal(Lab.easeInOut(1), 1);
    for (let i = 1; i <= 100; i++) assert.ok(Lab.easeInOut(i / 100) >= Lab.easeInOut((i - 1) / 100));
});

test("a sweep starts where the slider is, reaches both ends and stays inside the range", () => {
    assert.equal(Lab.pingPong(0, 360, 90, 7, 0), 90);
    const seen = Array.from({ length: 1401 }, (_, i) => Lab.pingPong(-5, 5, 2, 7, i / 100));
    assert.ok(Math.max(...seen) <= 5 && Math.min(...seen) >= -5);
    assert.ok(Math.max(...seen) > 4.98 && Math.min(...seen) < -4.98);
    assert.ok(Math.abs(seen.at(-1) - 2) < 1e-9, "one period later it is back at the start");
    assert.equal(Lab.pingPong(3, 3, 3, 7, 1), 3);
});

test("tour attributes parse, and mistakes are reported", () => {
    assert.deepEqual(Lab.parseSet("idphase=180, idan=on"), [["idphase", "180"], ["idan", "on"]]);
    assert.deepEqual(Lab.parseSet(""), []);
    assert.deepEqual(Lab.parseSweep("dS:-1:1:4"), { id: "dS", from: -1, to: 1, seconds: 4 });
    assert.equal(Lab.parseSweep("dS:0:1").seconds, 5);
    assert.equal(Lab.parseSweep(undefined), null);
    assert.throws(() => Lab.parseSet("idphase"));
    assert.throws(() => Lab.parseSweep("dS:0:x"));
    assert.throws(() => Lab.parseSweep("dS:0:1:0"));
});

test("a caption folds after its first sentence, not after an abbreviation or a decimal", () => {
    const first = (text) => text.slice(0, Lab.firstSentence(text)).trim();
    assert.equal(first("The light on the screen, seen face-on. Bright bands are crests."), "The light on the screen, seen face-on.");
    assert.equal(first("The highest peak is 0.5 at 1.2 mm. It moves."), "The highest peak is 0.5 at 1.2 mm.");
    assert.equal(first("The light in three places, e.g. On axis. It moves."), "The light in three places, e.g. On axis.");
    assert.equal(first("A side view. The light moves to the right. It is slowed down."), "A side view. The light moves to the right.", "a very short sentence takes the next one along");
    assert.equal(first("Can two colours be told apart? The dip decides."), "Can two colours be told apart?");
    assert.equal(first("No full stop at all"), "No full stop at all");
});
