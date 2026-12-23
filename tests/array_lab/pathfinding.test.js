"use strict";

// The graph visualizer's comparison table and Python listings (src/tools/graphs/pathfinding.js)
// against an independent answer: relax every cell until nothing changes.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const Grid = require("../../src/tools/graphs/pathfinding.js");
const Quiz = require("../../src/tools/graphs/quiz.js");

let seed = 7;
const random = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};

function randomGrid(k) {
  const rows = 2 + Math.floor(random() * 9);
  const cols = 2 + Math.floor(random() * 9);
  const cells = Array.from({ length: rows }, () => Array.from({ length: cols }, () => (random() < 0.28 ? "#" : k % 2 && random() < 0.35 ? "~" : ".")));
  const pick = () => [Math.floor(random() * rows), Math.floor(random() * cols)];
  const start = pick();
  let end = pick();
  while (end[0] === start[0] && end[1] === start[1]) end = pick();
  for (const [r, c] of [start, end]) cells[r][c] = ".";
  return {
    walls: cells.map((row) => row.map((c) => (c === "#" ? "#" : ".")).join("")),
    mud: cells.map((row) => row.map((c) => (c === "~" ? "~" : ".")).join("")),
    mudCost: 5,
    start,
    end,
  };
}

const around = (grid, r, c) => [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([y, x]) => grid.walls[y]?.[x] === ".");
const enter = (grid, r, c, mud) => (mud && grid.mud[r][c] === "~" ? grid.mudCost : 1);

// Bellman-Ford style: no queue, no order, just repeat until every cell is settled.
function truth(grid, mud) {
  const best = grid.walls.map((row) => Array.from(row, () => Infinity));
  best[grid.start[0]][grid.start[1]] = 0;
  for (let changed = true; changed;) {
    changed = false;
    grid.walls.forEach((row, r) => Array.from(row).forEach((cell, c) => {
      if (cell === "#") return;
      for (const [y, x] of around(grid, r, c)) {
        const total = best[y][x] + enter(grid, r, c, mud);
        if (total < best[r][c]) {
          best[r][c] = total;
          changed = true;
        }
      }
    }));
  }
  return best;
}

function checkPath(grid, path) {
  assert.deepEqual(path[0], grid.start);
  assert.deepEqual(path[path.length - 1], grid.end);
  assert.equal(new Set(path.map(String)).size, path.length, "no cell twice");
  path.slice(1).forEach(([r, c], k) => {
    assert.equal(Math.abs(r - path[k][0]) + Math.abs(c - path[k][1]), 1);
    assert.equal(grid.walls[r][c], ".");
  });
}
const costOf = (grid, path) => path.slice(1).reduce((sum, [r, c]) => sum + enter(grid, r, c, true), 0);

const grids = Array.from({ length: 400 }, (_, k) => randomGrid(k));

test("BFS takes the fewest steps, Dijkstra and A* the cheapest path, and DFS some path", () => {
  let reached = 0;
  let mudMatters = 0;
  for (const grid of grids) {
    const [r, c] = grid.end;
    const steps = truth(grid, false);
    const cheapest = truth(grid, true);
    const by = Object.fromEntries(Grid.compare(grid).map((x) => [x.algorithm, x]));
    if (steps[r][c] === Infinity) {
      const reachable = steps.flat().filter((d) => d < Infinity).length;
      for (const result of Object.values(by)) {
        assert.equal(result.path, null);
        assert.equal(result.cost, null);
        assert.equal(result.visited, reachable, `${result.algorithm} visits everything it can get to`);
      }
      continue;
    }
    reached += 1;
    for (const result of Object.values(by)) {
      checkPath(grid, result.path);
      assert.equal(result.length, result.path.length - 1);
      assert.equal(result.cost, costOf(grid, result.path));
      assert.ok(result.visited >= result.path.length);
    }
    assert.equal(by.bfs.length, steps[r][c]);
    assert.equal(by.dijkstra.cost, cheapest[r][c]);
    assert.equal(by.astar.cost, cheapest[r][c]);
    if (by.bfs.cost > by.dijkstra.cost) mudMatters += 1;
  }
  assert.ok(reached > 200, `${reached} grids have a path`);
  assert.ok(mudMatters > 20, `${mudMatters} grids where BFS pays more`);
});

test("the sentence above the table matches the numbers in it", () => {
  for (const grid of grids) {
    const results = Grid.compare(grid);
    const by = Object.fromEntries(results.map((x) => [x.algorithm, x]));
    const text = Grid.summary(results);
    if (!by.bfs.path) assert.match(text, /can't be reached/);
    else if (by.bfs.cost > by.dijkstra.cost) assert.ok(text.includes(`pays ${by.bfs.cost}`) && text.includes(`pay only ${by.dijkstra.cost}`), text);
    else if (by.bfs.length === by.dijkstra.length && by.bfs.length === by.astar.length) assert.ok(text.includes(`agree here: ${by.bfs.length} step`) && text.includes(`cost ${by.dijkstra.cost}`), text);
    else assert.ok(text.includes(`all pay ${by.bfs.cost} here, on paths of ${by.bfs.length}, ${by.dijkstra.length} and ${by.astar.length} steps`), text);
    if (by.bfs.path) assert.equal(text.includes("DFS wanders"), by.dfs.length > by.bfs.length);
  }
});

test("equal cost on paths of different length is not called the same path", () => {
  const result = (algorithm, length) => ({ algorithm, visited: 9, path: [], length, cost: 54 });
  const text = Grid.summary([result("bfs", 22), result("dfs", 22), result("dijkstra", 22), result("astar", 26)]);
  assert.equal(text, "BFS, Dijkstra and A* all pay 54 here, on paths of 22, 22 and 26 steps.");
});

test("the copied Python runs and finds a path as good as the table says", (t) => {
  const some = grids.slice(0, 120);
  const programs = some.flatMap((grid) => Grid.ORDER.map((algorithm) => Grid.listing(algorithm, grid).source));
  const runner = [
    "import contextlib, io, json, sys, ast",
    "out = []",
    "for source in json.load(sys.stdin):",
    "    buffer = io.StringIO()",
    "    with contextlib.redirect_stdout(buffer):",
    "        exec(compile(source, 'listing', 'exec'), {})",
    "    out.append(ast.literal_eval(buffer.getvalue()))",
    "print(json.dumps(out))",
  ].join("\n");
  const python = spawnSync("python3", ["-I", "-c", runner], { input: JSON.stringify(programs), encoding: "utf8", maxBuffer: 1e8 });
  if (python.error) return t.skip("python3 is not installed");
  assert.equal(python.status, 0, python.stderr);
  const printed = JSON.parse(python.stdout);
  some.forEach((grid, g) => Grid.compare(grid).forEach((result, k) => {
    const path = printed[g * Grid.ORDER.length + k];
    if (!result.path) return assert.equal(path, null);
    checkPath(grid, path);
    // DFS and BFS try the neighbours in the same order as the page, so the path is the same one.
    if (["dfs", "bfs"].includes(result.algorithm)) assert.deepEqual(path, result.path);
    else assert.equal(costOf(grid, path), result.cost);
  }));
});

test("every line tag is one the animation uses", () => {
  for (const algorithm of Grid.ORDER) {
    const tags = new Set(Grid.listing(algorithm, grids[0]).lines.flatMap((line) => line.tags));
    const wanted = algorithm === "dfs" ? ["init", "push", "pop", "goal", "none"] : ["init", "take", "push", "goal", "none"];
    assert.deepEqual([...tags].sort(), wanted.sort());
  }
});

// ------------------------------------------------------------- "Test yourself"

const key = (cell) => cell.join(",");

// BFS and DFS once more, with the neighbors of each cell in whatever order "arrange" puts them.
// Gives the cells in the order they are visited.
function visits(algorithm, grid, arrange) {
  const near = (cell) => arrange(cell, around(grid, ...cell));
  const order = [];
  const seen = new Set([key(grid.start)]);
  const goal = key(grid.end);
  if (algorithm === "bfs") {
    const queue = [grid.start];
    while (queue.length) {
      const cell = queue.shift();
      order.push(key(cell));
      if (key(cell) === goal) break;
      for (const n of near(cell)) {
        if (seen.has(key(n))) continue;
        seen.add(key(n));
        queue.push(n);
      }
    }
    return order;
  }
  (function dive(cell) {
    order.push(key(cell));
    if (key(cell) === goal) return true;
    for (const n of near(cell)) {
      if (seen.has(key(n))) continue;
      seen.add(key(n));
      if (dive(n)) return true;
    }
    return false;
  })(grid.start);
  return order;
}

const small = grids.filter((grid) => grid.walls.length <= 7).slice(0, 120);

test("the recorded steps are the search: same visits, same cells, same path", () => {
  for (const grid of grids) {
    for (const result of Grid.compare(grid)) {
      const steps = Grid.record(result.algorithm, grid);
      assert.equal(steps.length, result.visited);
      assert.equal(new Set(steps.map((step) => key(step.cell))).size, steps.length);
      assert.deepEqual(steps[0].cell, grid.start);
      if (!result.path) continue;
      // Going back from the target gives the path in the table.
      const by = new Map(steps.map((step) => [key(step.cell), step]));
      const path = [];
      for (let at = grid.end; at; at = by.get(key(at)).from) path.unshift(at);
      assert.deepEqual(path, result.path);
    }
  }
});

test("BFS and DFS questions accept exactly the cells some neighbor order visits next", () => {
  let ties = 0;
  for (const algorithm of ["bfs", "dfs"]) {
    for (const grid of small) {
      const steps = Grid.record(algorithm, grid);
      const order = steps.map((step) => key(step.cell));
      for (const q of Quiz.candidates(algorithm, steps)) {
        // Neighbors already visited keep the order they had. Everything else is shuffled.
        const found = new Set();
        for (let tries = 0; tries < 60; tries++) {
          const rank = new Map(order.slice(0, q.step).map((cell, k) => [cell, k]));
          const other = visits(algorithm, grid, (cell, list) => list.map((n) => [rank.has(key(n)) ? rank.get(key(n)) : 1e6 + random(), n]).sort((a, b) => a[0] - b[0]).map((x) => x[1]));
          assert.deepEqual(other.slice(0, q.step), order.slice(0, q.step));
          found.add(other[q.step]);
        }
        assert.deepEqual([...found].sort(), q.accepted.map(key).sort(), `${algorithm} step ${q.step} on ${grid.walls.join("/")}`);
        assert.ok(found.has(order[q.step]));
        if (found.size > 1) ties += 1;
      }
    }
  }
  assert.ok(ties > 50, `${ties} questions with a real tie`);
});

test("Dijkstra and A* questions accept exactly the waiting cells with the lowest cost", () => {
  let ties = 0;
  for (const grid of grids) {
    const [r, c] = grid.end;
    for (const algorithm of ["dijkstra", "astar"]) {
      const steps = Grid.record(algorithm, grid);
      const cost = truth(grid, true);
      for (const q of Quiz.candidates(algorithm, steps)) {
        // The queue from scratch: every unvisited cell beside a visited one, at the cheapest way in so far.
        const done = new Map(steps.slice(0, q.step).map((step) => [key(step.cell), cost[step.cell[0]][step.cell[1]]]));
        const queue = grid.walls.flatMap((row, y) => Array.from(row, (_, x) => [y, x])).filter(([y, x]) => grid.walls[y][x] === "." && !done.has(key([y, x])))
          .map(([y, x]) => ({ cell: key([y, x]), total: Math.min(...around(grid, y, x).filter((n) => done.has(key(n))).map((n) => done.get(key(n)) + enter(grid, y, x, true))), left: Math.abs(y - r) + Math.abs(x - c) }))
          .filter((entry) => entry.total < Infinity);
        const rank = (entry) => entry.total + (algorithm === "astar" ? entry.left : 0);
        const low = Math.min(...queue.map(rank));
        assert.deepEqual(q.accepted.map(key).sort(), queue.filter((entry) => rank(entry) === low).map((entry) => entry.cell).sort());
        assert.deepEqual(q.waiting.map((entry) => [key(entry.cell), entry.total]).sort(), queue.map((entry) => [entry.cell, entry.total]).sort());
        if (q.accepted.length > 1) ties += 1;
      }
    }
  }
  assert.ok(ties > 500, `${ties} questions with a real tie`);
});

test("a test asks a sensible number of different questions, and none has only right answers", () => {
  for (const grid of grids) {
    for (const algorithm of Grid.ORDER) {
      const plan = Quiz.plan(algorithm, Grid.record(algorithm, grid));
      assert.ok(plan.length <= Quiz.MOST);
      const answers = plan.flatMap((q) => q.accepted.map(key));
      assert.equal(new Set(answers).size, answers.length, "no cell is the answer twice");
      plan.slice(1).forEach((q, k) => assert.ok(q.step > plan[k].step + 1));
      for (const q of plan) {
        const behind = q.waiting.filter((entry) => Quiz.judge(q, entry.cell) === "wrong");
        assert.ok(behind.length > 0);
        assert.equal(Quiz.judge(q, grid.start), "none", "a visited cell is no answer");
        for (const said of [null, ...q.accepted, ...behind.map((entry) => entry.cell)]) {
          const text = Quiz.explain(q, said);
          assert.ok(text.includes(Quiz.name(q.cell)) && !/undefined|NaN|null/.test(text), text);
          if (said && Quiz.judge(q, said) === "wrong") assert.ok(text.includes(Quiz.name(said)), text);
        }
      }
    }
  }
});

test("the reason for a wrong cell uses the numbers of the queue, the stack or the cost", () => {
  const grid = { walls: ["....", ".#..", "....", "...."], mud: [".~..", "....", "....", "...."], mudCost: 5, start: [0, 0], end: [3, 3] };
  const first = (algorithm, step) => Quiz.candidates(algorithm, Grid.record(algorithm, grid)).find((q) => q.step === step);
  const wrong = (q) => Quiz.explain(q, q.waiting.find((entry) => Quiz.judge(q, entry.cell) === "wrong").cell);
  assert.equal(wrong(first("dijkstra", 1)), "(0, 1) costs 5, but (1, 0) costs only 1. The lowest cost goes first.");
  assert.equal(wrong(first("astar", 1)), "(0, 1) has 5 + 5 = 10, but (1, 0) has 1 + 5 = 6. The lowest total goes first.");
  assert.equal(wrong(first("bfs", 2)), "(0, 2) joined the queue at visit 2, but (1, 0) joined at visit 1. First in, first out.");
  assert.equal(wrong(first("dfs", 2)), "(1, 0) is next to (0, 0), further down the stack. The top is (0, 1), so (0, 2) comes first.");
});
