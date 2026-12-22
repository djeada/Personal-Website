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
