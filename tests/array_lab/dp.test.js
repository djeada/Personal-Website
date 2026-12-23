"use strict";

// DP Lab (src/tools/dynamic_programming): every preset, on its example and on random
// input, against a brute-force answer that shares no code with the lab. The Python
// shown beside the drawing is run too, and has to print the same answer.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const lab = "../../src/tools/dynamic_programming";
const Frames = require(`${lab}/frames.js`);
const Inputs = require(`${lab}/inputs.js`);
const Code = require(`${lab}/code.js`);
const Quiz = require(`${lab}/quiz.js`);

let seed = 20261223;
const random = (a, b) => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return a + Math.floor((seed / 2147483648) * (b - a + 1));
};
const many = (count, make) => Array.from({ length: count }, make);
const text = (length, letters) => many(length, () => letters[random(0, letters.length - 1)]).join("");

// ------------------------------------------------------------- brute force

const subsets = (n) => many(2 ** n, (_, mask) => many(n, (_, i) => i).filter((i) => mask & (1 << i)));
const sum = (list) => list.reduce((a, b) => a + b, 0);
const best = (list) => list.reduce((a, b) => Math.max(a, b));

function fewestCoins(coins, amount) {
  let level = new Set([0]);
  for (let used = 0; used <= amount; used++) {
    if (level.has(amount)) return used;
    level = new Set([...level].flatMap((made) => coins.map((c) => made + c)).filter((made) => made <= amount));
  }
  return -1;
}

function sequences(nums, target) {
  if (target === 0) return [[]];
  return nums.filter((x) => x <= target).flatMap((x) => sequences(nums, target - x).map((rest) => [x, ...rest]));
}

function gridPaths(rows, cols, visit) {
  const out = [];
  (function walk(r, c, path) {
    if (r === rows || c === cols || !visit(r, c)) return;
    const here = path.concat([[r, c]]);
    if (r === rows - 1 && c === cols - 1) out.push(here);
    else {
      walk(r + 1, c, here);
      walk(r, c + 1, here);
    }
  })(0, 0, []);
  return out;
}

const isSubsequence = (small, big) => {
  let i = 0;
  for (const ch of big) if (ch === small[i]) i++;
  return i === small.length;
};
const picks = (s) => subsets(s.length).map((idx) => idx.map((i) => s[i]).join(""));

function edits(a, b) {
  if (!a || !b) return a.length + b.length;
  if (a[0] === b[0]) return edits(a.slice(1), b.slice(1));
  return 1 + Math.min(edits(a.slice(1), b.slice(1)), edits(a.slice(1), b), edits(a, b.slice(1)));
}

const splits = (s, words) => s === "" || words.some((w) => s.startsWith(w) && splits(s.slice(w.length), words));

const BRUTE = {
  "tree/stairs": (v, o) => sequences([1, 2], o.n).length,
  "row/stairs": (v) => sequences([1, 2], v.n).length,
  "row/robber": (v) => best(subsets(v.houses.length).filter((s) => s.every((i, k) => !k || i - s[k - 1] > 1)).map((s) => sum(s.map((i) => v.houses[i])))),
  "row/kadane": (v) => best(v.nums.flatMap((_, i) => v.nums.slice(i).map((_, k) => sum(v.nums.slice(i, i + k + 1))))),
  "row/coins": (v) => fewestCoins(v.coins, v.amount),
  "row/partition": (v) => subsets(v.nums.length).some((s) => 2 * sum(s.map((i) => v.nums[i])) === sum(v.nums)),
  "row/direction": (v, o) => (o.split ? "up: true, down: false" : o.order === "up"),
  "row/count": (v, o) => {
    const orderings = sequences(v.nums, v.target);
    const combinations = new Set(orderings.map((s) => s.slice().sort((a, b) => a - b).join())).size;
    return o.split ? `items: ${combinations}, target: ${orderings.length}` : o.loop === "items" ? combinations : orderings.length;
  },
  "row/lis": (v) => best(subsets(v.nums.length).filter((s) => s.every((i, k) => !k || v.nums[i] > v.nums[s[k - 1]])).map((s) => s.length)),
  "row/wordbreak": (v) => splits(v.s, v.words),
  "table/paths": (v) => gridPaths(v.rows, v.cols, () => true).length,
  "table/obstacles": (v) => gridPaths(v.grid.length, v.grid[0].length, (r, c) => !v.grid[r][c]).length,
  "table/minpath": (v) => Math.min(...gridPaths(v.grid.length, v.grid[0].length, () => true).map((path) => sum(path.map(([r, c]) => v.grid[r][c])))),
  "table/knapsack": (v) => best(subsets(v.weights.length).filter((s) => sum(s.map((i) => v.weights[i])) <= v.capacity).map((s) => sum(s.map((i) => v.values[i])))),
  "table/lcs": (v) => best(picks(v.a).filter((p) => isSubsequence(p, v.b)).map((p) => p.length)),
  "table/edit": (v) => edits(v.a, v.b),
  "table/lps": (v) => best(picks(v.s).filter((p) => p === [...p].reverse().join("")).map((p) => p.length)),
};

const RANDOM = {
  "row/stairs": () => ({ n: random(2, 12), rolling: random(0, 1) }),
  "row/robber": () => ({ houses: many(random(1, 10), () => random(0, 20)).join(" ") }),
  "row/kadane": () => ({ nums: many(random(1, 12), () => random(-9, 9)).join(", ") }),
  "row/coins": () => ({ coins: many(random(1, 5), () => random(1, 9)).join(","), amount: random(1, 16) }),
  "row/partition": () => ({ nums: many(random(2, 8), () => random(1, 9)).join(",") }),
  "row/count": () => ({ nums: ["1", "2,3", "1,2", "1,2,4", "2,4", "3,5,8,1"][random(0, 5)], target: random(2, 8), loop: ["items", "target"][random(0, 1)], split: random(0, 1) }),
  "row/lis": () => ({ nums: many(random(1, 10), () => random(-5, 12)).join(",") }),
  "row/wordbreak": () => ({ s: text(random(1, 10), "ab"), words: many(random(1, 5), () => text(random(1, 3), "ab")).join(",") }),
  "table/paths": () => ({ rows: random(2, 6), cols: random(2, 7) }),
  "table/obstacles": () => {
    const cols = random(2, 7);
    return { grid: many(random(2, 5), () => many(cols, () => (random(0, 4) ? 0 : 1)).join("")).join("/") };
  },
  "table/minpath": () => {
    const cols = random(2, 6);
    return { grid: many(random(2, 5), () => many(cols, () => random(0, 9)).join(",")).join("/") };
  },
  "table/knapsack": () => {
    const items = random(1, 5);
    return { weights: many(items, () => random(1, 6)).join(","), values: many(items, () => random(0, 9)).join(","), capacity: random(1, 10) };
  },
  "table/lcs": () => ({ a: text(random(1, 8), "abc"), b: text(random(1, 8), "abc") }),
  "table/edit": () => ({ a: text(random(1, 6), "abc"), b: text(random(1, 6), "abc"), trace: random(0, 1) }),
  "table/lps": () => ({ s: text(random(1, 8), "abc") }),
};

const FIXED = {
  "tree/stairs": [1, 2, 3, 4, 5, 6, 7].flatMap((n) => [{ n }, { n, memo: 1 }]),
  "row/stairs": [{}, { rolling: 1 }],
  "row/coins": [{}, { coins: "5", amount: 3 }, { coins: "3,7", amount: 16 }, { coins: "1,5,10", amount: 15 }],
  "row/partition": [{}, { nums: "1,2" }, { nums: "2,30" }, { nums: "3,3" }],
  "row/direction": [{ order: "up" }, { order: "down" }, { split: 1 }],
  "row/count": [{ loop: "items" }, { loop: "target" }, { split: 1 }, { nums: "1,2,3,4", target: 8, loop: "target" }],
  "table/obstacles": [{}, { grid: "10/00" }, { grid: "01/10" }, { grid: "000/100/000" }, { grid: "0000\n0000" }],
  "table/edit": [{}, { trace: 1 }, { a: "a", b: "b", trace: 1 }, { a: "abc", b: "abc", trace: 1 }],
};

const ALL = Frames.MODES.flatMap((mode) => Object.keys(Frames.CATALOG[mode]).map((preset) => `${mode}/${preset}`));
const cases = ALL.flatMap((id) => (FIXED[id] || [{}]).concat(RANDOM[id] ? many(40, RANDOM[id]) : []).map((raw) => ({ id, raw })))
  .map(({ id, raw }) => ({ id, raw, run: Frames.build(...id.split("/"), raw) }));
const last = (run) => run.frames[run.frames.length - 1];

test("every preset has a brute-force answer", () => {
  assert.deepEqual(ALL.filter((id) => !BRUTE[id]), []);
});

for (const id of ALL) {
  test(`${id}: the final answer equals brute force`, () => {
    for (const { raw, run } of cases.filter((c) => c.id === id)) {
      assert.deepEqual(run.inputErrors, {}, JSON.stringify(raw));
      assert.equal(last(run).result, String(BRUTE[id](run.input, run.options)), JSON.stringify(raw));
      assert.ok(last(run).done);
      assert.equal(run.frames.filter((f) => f.done).length, 1);
    }
  });
}

test("the solutions the last step names are real solutions", () => {
  for (const { raw, run } of cases) {
    const end = last(run).data;
    const v = run.input;
    const where = `${run.id} ${JSON.stringify(raw)}`;
    if (run.id === "row/robber") {
      assert.equal(String(sum(end.robbed.map((i) => v.houses[i]))), last(run).result, where);
      assert.ok(end.robbed.every((i, k) => !k || i - end.robbed[k - 1] > 1), where);
    }
    if (run.id === "row/coins" && last(run).result !== "-1") {
      assert.equal(sum(end.coinsUsed), v.amount, where);
      assert.equal(String(end.coinsUsed.length), last(run).result, where);
      assert.ok(end.coinsUsed.every((c) => v.coins.includes(c)), where);
    }
    if (run.id === "row/lis") {
      assert.equal(String(end.picked.length), last(run).result, where);
      assert.ok(end.picked.every((i, k) => !k || (i > end.picked[k - 1] && v.nums[i] > v.nums[end.picked[k - 1]])), where);
    }
    if (run.id === "row/wordbreak" && last(run).result === "true") {
      assert.equal(end.split.join(""), v.s, where);
      assert.ok(end.split.every((w) => v.words.includes(w)), where);
    }
    if (run.id === "table/minpath") assert.equal(String(sum(end.path.map(([r, c]) => v.grid[r][c]))), last(run).result, where);
    if (run.id === "table/knapsack") {
      assert.ok(sum(end.items.map((i) => v.weights[i - 1])) <= v.capacity, where);
      assert.equal(String(sum(end.items.map((i) => v.values[i - 1]))), last(run).result, where);
    }
    if (run.id === "table/lcs") {
      assert.equal(String(end.lcs.length), last(run).result, where);
      assert.ok(isSubsequence(end.lcs, v.a) && isSubsequence(end.lcs, v.b), where);
    }
    if (run.id === "table/lps") {
      assert.equal(String(end.palindrome.length), last(run).result, where);
      assert.ok(isSubsequence(end.palindrome, v.s) && end.palindrome === [...end.palindrome].reverse().join(""), where);
    }
  }
});

test("every step lights at least one line of the listing", () => {
  for (const { run } of cases) {
    const tags = new Set(Code.listing(run.id, run.options, run.input).lines.flatMap((line) => line.tags));
    for (const frame of run.frames) {
      assert.ok(frame.code.length, `${run.id}: ${frame.status}`);
      for (const tag of frame.code) assert.ok(tags.has(tag), `${run.id}: no line for "${tag}"`);
    }
  }
});

test("the Python beside the drawing prints the answer the drawing reaches", (t) => {
  const programs = cases.map(({ run }) => Code.listing(run.id, run.options, run.input).source);
  const runner = [
    "import contextlib, io, json, sys",
    "out = []",
    "for source in json.load(sys.stdin):",
    "    buffer = io.StringIO()",
    "    with contextlib.redirect_stdout(buffer):",
    "        exec(compile(source, 'listing', 'exec'), {})",
    "    out.append(buffer.getvalue().strip())",
    "print(json.dumps(out))",
  ].join("\n");
  const python = spawnSync("python3", ["-I", "-c", runner], { input: JSON.stringify(programs), encoding: "utf8" });
  if (python.error) return t.skip("python3 is not installed");
  assert.equal(python.status, 0, python.stderr);
  const printed = JSON.parse(python.stdout);
  cases.forEach(({ raw, run }, k) => {
    const end = last(run);
    let expected = end.result;
    if (expected === "true" || expected === "false") expected = expected === "true" ? "True" : "False";
    if (run.id === "row/direction" && run.options.split) expected = "True False";
    if (run.id === "row/count" && run.options.split) expected = expected.replace(/items: (\d+), target: (\d+)/, "$1\n$2");
    if (run.id === "table/edit" && run.options.trace) expected = `[${end.data.edits.map((e) => `'${e.replace("→", "with")}'`).join(", ")}]`;
    assert.equal(printed[k], expected, `${run.id} ${JSON.stringify(raw)}`);
  });
});

test("bad input is named, and the example is drawn instead", () => {
  const cases = [
    ["row", "coins", { coins: "1,x" }, "coins", /"x" is not a whole number/],
    ["row", "coins", { coins: "0,2" }, "coins", /out of range/],
    ["row", "coins", { amount: "17" }, "amount", /from 1 to 16/],
    ["row", "robber", { houses: "1,2,3,4,5,6,7,8,9,10,11" }, "houses", /11 numbers are too many/],
    ["row", "count", { nums: "5", target: "3" }, "nums", /3 or less/],
    ["row", "wordbreak", { s: "a b" }, "s", /letters a to z/],
    ["table", "lcs", { a: "" }, "a", /at least one letter/],
    ["table", "lcs", { a: "abcdefghi" }, "a", /at most 8/],
    ["table", "minpath", { grid: "1,2/3" }, "grid", /Row 2 has 1 cells but row 1 has 2/],
    ["table", "obstacles", { grid: "012/000" }, "grid", /only 0 for open/],
    ["table", "knapsack", { weights: "1,2" }, "values", /2 weights and 4 values/],
  ];
  for (const [mode, preset, raw, field, message] of cases) {
    const run = Frames.build(mode, preset, raw);
    assert.match(run.inputErrors[field], message);
    assert.deepEqual(run.input, Inputs.example(`${mode}/${preset}`));
  }
});

test("a link carries only what differs from the example, and reads back the same", () => {
  for (const { id, run } of cases) {
    const carried = Inputs.link(id, run.input);
    assert.deepEqual(Inputs.read(id, carried).values, run.input, id);
    for (const spec of Inputs.SPECS[id] || []) {
      assert.deepEqual(Inputs.read(id, { ...carried, [spec.name]: Inputs.show(spec, run.input[spec.name]) }).values[spec.name], run.input[spec.name]);
    }
  }
  assert.deepEqual(Inputs.link("row/coins", Inputs.example("row/coins")), {});
});

// ------------------------------------------------------------- "Test yourself"

// The value a frame holds in the place a question asks about.
function held(run, frame, place) {
  const show = (v) => (v === null || v === undefined ? Infinity : v);
  if ("node" in place) return frame.view.nodes.find((node) => node.id === place.node)?.value ?? null;
  if (place.strip) return show(frame.view.strips[place.strip].values[place.at]);
  return show(frame.view.grid[place.at[0]][place.at[1]]);
}

const tone = (run, frame, place) => ("node" in place ? (frame.view.nodes.find((node) => node.id === place.node).ask ? "ask" : "") :
  place.strip ? frame.view.strips[place.strip].tones[place.at] : frame.view.tones[place.at.join(",")]);

// What an asked cell stands for, as a smaller problem that brute force can solve.
const SMALLER = {
  "row/stairs": (v, { at }) => ["row/stairs", { n: at }],
  "row/robber": (v, { at }) => ["row/robber", { houses: v.houses.slice(0, at + 1) }],
  "row/coins": (v, { at }) => ["row/coins", { coins: v.coins, amount: at }],
  "row/wordbreak": (v, { at }) => ["row/wordbreak", { s: v.s.slice(0, at), words: v.words }],
  "table/paths": (v, { at: [r, c] }) => ["table/paths", { rows: r + 1, cols: c + 1 }],
  "table/obstacles": (v, { at: [r, c] }) => ["table/obstacles", { grid: v.grid.slice(0, r + 1).map((row) => row.slice(0, c + 1)) }],
  "table/minpath": (v, { at: [r, c] }) => ["table/minpath", { grid: v.grid.slice(0, r + 1).map((row) => row.slice(0, c + 1)) }],
  "table/knapsack": (v, { at: [i, c] }) => ["table/knapsack", { weights: v.weights.slice(0, i), values: v.values.slice(0, i), capacity: c }],
  "table/lcs": (v, { at: [i, j] }) => ["table/lcs", { a: v.a.slice(0, i), b: v.b.slice(0, j) }],
  "table/edit": (v, { at: [i, j] }) => ["table/edit", { a: v.a.slice(0, i), b: v.b.slice(0, j) }],
};

for (const id of ALL) {
  test(`${id}: every test question has the answer the recorded run gives`, () => {
    let asked = 0;
    for (const { raw, run } of cases.filter((c) => c.id === id)) {
      const where = JSON.stringify(raw);
      const all = Quiz.candidates(run);
      const plan = Quiz.plan(run);
      asked += plan.length;
      assert.ok(plan.length <= Quiz.MOST, where);
      assert.deepEqual(plan.map((q) => q.frame), [...new Set(plan.map((q) => q.frame))].sort((a, b) => a - b), where);
      if (all.length) assert.equal(plan[plan.length - 1].frame, all[all.length - 1].frame, `${where}: the last value is always asked`);
      for (const q of all) {
        const what = `${where} ${q.name} at frame ${q.frame}`;
        assert.equal(held(run, run.frames[q.frame], q.place), q.answer, what);
        assert.equal(q.kind, typeof q.answer === "boolean" ? "truth" : "number", what);
        // While it is asked, the cell shows a question mark and nothing newer than the step before.
        const picture = Quiz.picture(run, q);
        assert.equal(tone(run, picture, q.place), "ask", what);
        assert.deepEqual(picture.view.arrows || picture.view.arcs || [], [], what);
        assert.deepEqual(held(run, picture, q.place), held(run, run.frames[q.frame - 1], q.place), what);
        // The answer reads back, whether it is typed or shown.
        if (q.kind === "number") assert.equal(Quiz.read(q, Quiz.say(q.answer)).value, q.answer, what);
        const words = Quiz.explain(q);
        assert.ok(words.length > 20 && !/undefined|null|NaN|\[object/.test(words + q.prompt + q.meaning), `${what}: ${words}`);
      }
      const smaller = SMALLER[id];
      if (smaller) plan.forEach((q) => {
        const [problem, input] = smaller(run.input, q.place);
        const truth = BRUTE[problem](input, run.options);
        assert.equal(q.answer === Infinity ? -1 : q.answer, truth, `${where} ${q.name} by brute force`);
      });
    }
    assert.ok(asked > 0);
  });
}

test("the values a question names as its sources were on screen before it", () => {
  for (const { raw, run } of cases) {
    for (const q of Quiz.candidates(run)) {
      for (const read of [...q.reads, ...q.lost || []]) {
        const at = /^(\w+)((?:\[\d+\])+)$/.exec(read.name);
        if (!at) continue;
        const index = at[2].match(/\d+/g).map(Number);
        const place = index.length === 2 ? { at: index } : { strip: q.place.strip, at: index[0] };
        assert.equal(held(run, run.frames[q.frame - 1], place), read.value, `${run.id} ${JSON.stringify(raw)} ${q.name} reads ${read.name}`);
      }
    }
  }
});

test("typed answers: whole numbers, a minus sign from any keyboard, infinity, and a reason for the rest", () => {
  const read = (typed) => Quiz.read({}, typed);
  assert.equal(read(" 12 ").value, 12);
  assert.equal(read("\u22123").value, -3);
  assert.equal(read("inf").value, Infinity);
  assert.match(read("").error, /Type a number/);
  assert.match(read("2.5").error, /whole number/);
  assert.match(read("three").error, /whole number/);
});
