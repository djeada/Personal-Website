const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../../src/tools/cache_simulator/model.js");
const base = { ram: 256, blk: 4, lines: 16, assoc: 1, policy: "lru", prefetch: 0 };
const last = (cfg, a) => C.run({ ...base, ...cfg }, a).steps.at(-1).count;
const P = (name, extra) => C.patterns[name]({ ...base, stride: 2, ...extra });

test("textbook LRU and FIFO reference strings", () => {
    const refs = [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5]; // Belady's example
    const misses = (policy, lines) => last({ ram: 8, blk: 1, lines, assoc: lines, policy }, refs).misses;
    assert.equal(misses("fifo", 3), 9);
    assert.equal(misses("fifo", 4), 10);
    assert.equal(misses("lru", 3), 10);
    assert.equal(misses("lru", 4), 8);
});
test("patterns behave as the page says", () => {
    assert.equal(last({}, P("sequential")).hits, 192);
    assert.equal(last({}, P("rows")).hits, 192);
    assert.equal(last({}, P("columns")).hits, 0);
    assert.equal(last({}, P("strided", { stride: 4 })).hits, 0);
    assert.equal(last({}, P("two")).hits, 0);
    assert.equal(last({}, P("two")).conflict, 192);
    assert.equal(last({ assoc: 2 }, P("two")).hits, 192);
    assert.equal(last({}, P("loop")).capacity, 32);
});
test("prefetching the next block halves sequential misses", () => {
    assert.equal(last({ prefetch: 1 }, P("sequential")).misses, 32);
});
test("miss kinds add up, a full cache has no conflicts, addresses stay in memory", () => {
    for (const name of Object.keys(C.patterns)) for (const ram of [64, 128, 256, 512]) for (const assoc of [1, 2, 4, 16]) for (const prefetch of [0, 1, 4]) {
        const cfg = { ...base, ram, assoc, prefetch };
        const a = C.patterns[name]({ ...cfg, stride: 3 });
        assert.ok(a.length && a.every((x) => Number.isInteger(x) && x >= 0 && x < ram), `${name} ${ram}`);
        const r = C.run(cfg, a);
        for (const s of r.steps) {
            assert.equal(s.count.compulsory + s.count.capacity + s.count.conflict, s.count.misses);
            if (prefetch < assoc) assert.equal(s.tags[s.line], s.tag);
            assert.equal(s.tag * 2 ** (r.bits.set + r.bits.offset) + s.set * 2 ** r.bits.offset + s.offset, s.addr);
        }
        if (assoc === 16 && !prefetch) assert.equal(r.steps.at(-1).count.conflict, 0);
    }
});
