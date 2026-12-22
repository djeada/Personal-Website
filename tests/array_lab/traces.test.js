const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const Sort = require("../../src/tools/sorting/traces.js");
const Search = require("../../src/tools/searching/traces.js");

const rng = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const arrays = (() => {
    const rand = rng(42);
    const list = [[2, 1], [1, 1], [0, 0, 0], [999, 0], [5, 4, 3, 2, 1], [1, 2, 3, 4, 5]];
    for (let k = 0; k < 40; k++) list.push(Array.from({ length: 2 + Math.floor(rand() * 40) }, () => Math.floor(rand() * (k % 2 ? 1000 : 12))));
    return list;
})();
const sorted = (a) => a.slice().sort((x, y) => x - y);

for (const [key, algorithm] of Object.entries(Sort)) {
    test(`${key} sort: sorts, keeps every item, and only points at real code`, () => {
        for (const values of arrays) {
            const { frames } = algorithm.trace(values);
            const last = frames.at(-1);
            assert.deepEqual(last.order.map((id) => values[id]), sorted(values));
            assert.equal(last.done.length, values.length);
            let before = { cmp: 0, moves: 0 };
            for (const frame of frames) {
                assert.equal(new Set(frame.order).size, values.length, "each frame is a permutation");
                assert.ok(algorithm.code[frame.line].trim(), `line ${frame.line} exists`);
                assert.ok(frame.cmp >= before.cmp && frame.moves >= before.moves);
                for (const i of [...frame.on, ...frame.mark, ...Object.values(frame.ptr)]) assert.ok(i >= 0 && i < values.length, `${key}: index ${i}`);
                before = frame;
            }
        }
    });
    test(`${key} sort: values marked as finished never move again`, () => {
        if (["insertion", "radix"].includes(key)) return;
        for (const values of arrays) {
            const { frames } = algorithm.trace(values);
            const target = sorted(values);
            for (const frame of frames) for (const i of frame.done) assert.equal(values[frame.order[i]], target[i]);
        }
    });
}

test("stable sorts keep equal values in their original order", () => {
    for (const key of ["bubble", "insertion", "merge", "radix"]) {
        for (const values of arrays) {
            const order = Sort[key].trace(values).frames.at(-1).order;
            for (let i = 1; i < order.length; i++) if (values[order[i]] === values[order[i - 1]]) assert.ok(order[i] > order[i - 1], key);
        }
    }
});

test("known comparison counts", () => {
    const up = Array.from({ length: 20 }, (_, i) => i);
    const down = up.slice().reverse();
    const cmp = (key, a) => Sort[key].trace(a).frames.at(-1).cmp;
    assert.equal(cmp("bubble", up), 19);
    assert.equal(cmp("bubble", down), 190);
    assert.equal(cmp("selection", up), 190);
    assert.equal(cmp("insertion", up), 19);
    assert.equal(cmp("insertion", down), 190);
    assert.equal(cmp("quick", up), 190);
    assert.equal(cmp("radix", up), 0);
});

for (const [key, algorithm] of Object.entries(Search)) {
    test(`${key} search: right answer for every present and missing target`, () => {
        for (const raw of arrays) {
            const a = algorithm.sorted ? sorted(raw) : raw;
            for (const t of new Set([...a, ...a.map((x) => x + 1), -1, 1000])) {
                const result = algorithm.trace(a, t);
                if (a.includes(t)) assert.equal(a[result.found], t);
                else assert.equal(result.found, -1);
                for (const frame of result.frames) {
                    assert.ok(algorithm.code[frame.line].trim());
                    for (const i of [...frame.on, ...frame.mark, ...Object.values(frame.ptr)]) assert.ok(i >= 0 && i < a.length, `${key}: index ${i}`);
                    if (result.found >= 0 && frame.range) assert.ok(frame.range[0] <= result.found && a[frame.range[0]] <= t && a[frame.range[1]] >= t);
                }
            }
        }
    });
}

test("binary search never needs more than floor(log2 n) + 1 checks", () => {
    for (let n = 2; n <= 60; n++) {
        const a = Array.from({ length: n }, (_, i) => 2 * i);
        for (let t = -1; t <= 2 * n; t++) assert.ok(Search.binary.trace(a, t).checks <= Math.floor(Math.log2(n)) + 1);
    }
});

test("jump search counts the block-end checks", () => {
    const a = Array.from({ length: 16 }, (_, i) => i);
    assert.equal(Search.jump.trace(a, 0).checks, 2);
    assert.equal(Search.jump.trace(a, 15).checks, 8);
});

test("the Python shown on the page runs and gives the same results", () => {
    const jobs = [];
    for (const values of arrays) {
        for (const s of Object.values(Sort)) jobs.push({ code: s.code.join("\n"), call: s.call, a: values, expect: sorted(values), sort: true });
        for (const s of Object.values(Search)) {
            const a = s.sorted ? sorted(values) : values;
            for (const t of [a[0], a.at(-1), a[a.length >> 1], a[0] + 1, 2000, -5]) jobs.push({ code: s.code.join("\n"), call: s.call, a, target: t, expect: s.trace(a, t).found });
        }
    }
    const script = `import json,sys
for job in json.load(sys.stdin):
    env = {"a": list(job["a"]), "target": job.get("target")}
    exec(job["code"], env)
    result = eval(job["call"], env)
    got = env["a"] if job.get("sort") else result
    assert got == job["expect"], (job["call"], job["a"], job.get("target"), got, job["expect"])
print("ok")`;
    assert.equal(execFileSync("python3", ["-c", script], { input: JSON.stringify(jobs), encoding: "utf8", maxBuffer: 1 << 26 }).trim(), "ok");
});
