const { test, expect } = require("@playwright/test");

// DP Lab (src/tools/dynamic_programming). Every preset is checked against the numbers
// the "Dynamic Programming for LeetCode" narration states for it.

const lab = "/tools/dynamic_programming/";
const INF = Infinity;

function collectErrors(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

async function open(page, query) {
  await page.route(/google|googlesyndication/, (route) => route.abort());
  await page.goto(`${lab}${query}`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.DPLab && document.getElementById("dp-canvas").dataset.steps);
}

const dp = (page, method, ...args) => page.evaluate(([m, a]) => window.DPLab[m](...a), [method, args]);

// Every frame of the run, as plain data (the run is precomputed, so this is cheap).
async function allFrames(page) {
  return page.evaluate(() => {
    const api = window.DPLab;
    api.reset();
    const frames = [api.state()];
    while (!frames[frames.length - 1].done && frames.length < 200) frames.push(api.step());
    return frames;
  });
}

const canvas = (page) => page.locator("#dp-canvas");

test.describe("DP Lab: tree mode", () => {
  test("Climbing Stairs, n = 6: 25 calls, ways(3) three times, ways(2) five times, then the n = 40 readout", async ({ page }) => {
    const errors = collectErrors(page);
    await open(page, "?mode=tree&preset=stairs");
    await expect(canvas(page)).toHaveAttribute("data-state", "idle");
    await expect(canvas(page)).toHaveAttribute("data-mode", "tree");
    await expect(canvas(page)).toHaveAttribute("data-steps", "26");

    const frames = await allFrames(page);
    expect(frames).toHaveLength(27);
    // One call per step, in preorder: ways(6), ways(5), ways(4), ways(3), ways(2), ways(1), ways(0), ...
    expect(frames.slice(1, 8).map((f) => f.current.arg)).toEqual([6, 5, 4, 3, 2, 1, 0]);
    frames.slice(1, 26).forEach((f, i) => expect(f.calls).toBe(i + 1));
    // A node shows its value when it returns: ways(2) = 2 comes back in step 7, with ways(0).
    expect(frames[6].nodes.find((n) => n.arg === 2).value).toBe(null);
    expect(frames[7].values[2]).toBe(2);
    expect(frames[7].status).toBe("ways(0) = 1, a base case; ways(2) = 1 + 1 = 2 returns");
    // The readout waits for the summary step.
    expect(frames[25].readout.shown).toBe(false);
    expect(frames[25].done).toBe(false);

    const end = frames[26];
    expect(end.done).toBe(true);
    expect(end.calls).toBe(25);
    expect(end.counts).toEqual({ 0: 5, 1: 8, 2: 5, 3: 3, 4: 2, 5: 1, 6: 1 });
    expect(end.values).toEqual([1, 1, 2, 3, 5, 8, 13]);
    expect(end.result).toBe("13");
    expect(end.readout).toEqual({ shown: true, n: 40, naive: 331160281, memo: 79, ways: 165580141 });
    await expect(canvas(page)).toHaveAttribute("data-state", "done");
    await expect(canvas(page)).toHaveAttribute("data-result", "13");
    await expect(canvas(page)).toHaveAttribute("data-calls", "25");
    await expect(page.locator("#dp-panel")).toContainText("331,160,281 calls");
    await expect(page.locator("#dp-panel")).toContainText("ways(40) = 165,580,141");
    await expect(page.locator("#dp-canvas .tree-key.t3")).toHaveText("ways(3) ×3");
    await expect(page.locator("#dp-canvas .tree-key.t2")).toHaveText("ways(2) ×5");
    await expect(page.locator("#dp-canvas .node")).toHaveCount(25);
    await expect(page.locator("#dp-canvas .node.t3")).toHaveCount(3);
    await expect(page.locator("#dp-canvas .node.t2")).toHaveCount(5);
    expect(errors).toEqual([]);
  });

  test("with the memo: 11 calls, each value once in the notebook, repeats are grey reads, 79 calls for n = 40", async ({ page }) => {
    await open(page, "?mode=tree&preset=stairs&memo=1");
    await expect(canvas(page)).toHaveAttribute("data-steps", "12");
    const frames = await allFrames(page);
    expect(frames).toHaveLength(13);
    // Calls 1-7 compute ways(6) down to ways(0); calls 8-11 read 1, 2, 3, 4 from the notebook.
    expect(frames.slice(1, 12).map((f) => [f.current.arg, f.current.read])).toEqual([
      [6, false], [5, false], [4, false], [3, false], [2, false], [1, false], [0, false],
      [1, true], [2, true], [3, true], [4, true],
    ]);
    expect(frames[6].notebook).toEqual([null, 1, null, null, null, null, null]);
    expect(frames[7].notebook).toEqual([1, 1, 2, null, null, null, null]);
    expect(frames[9].status).toBe("ways(2) is in the notebook: read 2; ways(4) = 3 + 2 = 5, into the notebook");

    const end = frames[12];
    expect(end.calls).toBe(11);
    expect(end.reads).toBe(4);
    expect(end.computed).toEqual({ 0: 1, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 });
    expect(end.notebook).toEqual([1, 1, 2, 3, 5, 8, 13]);
    expect(end.result).toBe("13");
    await expect(page.locator("#dp-canvas .node.read")).toHaveCount(4);
    await expect(page.locator("#dp-canvas .node")).toHaveCount(11);
    await expect(page.locator("#dp-panel")).toContainText("79 calls");
    await expect(page.locator("#dp-panel")).toContainText("instead of 331,160,281");
    await expect(canvas(page)).toHaveAttribute("data-calls", "11");
  });

  test("n = 7: 41 calls plain, 13 with the memo", async ({ page }) => {
    await open(page, "?mode=tree&preset=stairs&n=7&steps=end");
    expect(await dp(page, "state")).toMatchObject({ calls: 41, result: "21", steps: 42 });
    await open(page, "?mode=tree&preset=stairs&n=7&memo=1&steps=end");
    expect(await dp(page, "state")).toMatchObject({ calls: 13, reads: 5, result: "21", steps: 14 });
    await open(page, "?mode=tree&preset=stairs&n=99&steps=end");
    expect((await dp(page, "state")).options.n).toBe(7);
  });
});

test.describe("DP Lab: row mode", () => {
  test("Climbing Stairs row: 1, 1, 2, 3, 5, 8, 13 with two arrows per cell", async ({ page }) => {
    await open(page, "?mode=row&preset=stairs");
    const frames = await allFrames(page);
    expect(frames).toHaveLength(6);
    expect(frames[0].values).toEqual([1, 1, null, null, null, null, null]);
    frames.slice(1).forEach((f, k) => {
      expect(f.current).toBe(k + 2);
      expect(f.arrows.map((a) => a.from).sort()).toEqual([k, k + 1]);
    });
    expect(frames[3].status).toBe("dp[4] = dp[3] + dp[2] = 3 + 2 = 5");
    expect(frames[5].values).toEqual([1, 1, 2, 3, 5, 8, 13]);
    expect(frames[5].result).toBe("13");
  });

  test("rolling=1: two sliding variables, older cells faded", async ({ page }) => {
    await open(page, "?mode=row&preset=stairs&rolling=1");
    const frames = await allFrames(page);
    expect(frames.map((f) => [f.prev2, f.prev1])).toEqual([[1, 1], [1, 2], [2, 3], [3, 5], [5, 8], [8, 13]]);
    await dp(page, "goto", 4);
    await expect(page.locator("#dp-canvas .cell.faded")).toHaveCount(4);
    await expect(page.locator("#dp-canvas .tag")).toHaveText(["prev2", "prev1"]);
  });

  test("House Robber: 2, 7, 11, 11, 12 with skip and rob arrows", async ({ page }) => {
    await open(page, "?mode=row&preset=robber");
    const frames = await allFrames(page);
    expect(frames).toHaveLength(6);
    expect(frames.slice(1).map((f) => f.values[f.current])).toEqual([2, 7, 11, 11, 12]);
    // From house 2 on: "skip" from i - 1 and "rob" from i - 2, the winner lit.
    expect(frames[3].arrows).toEqual([
      { from: 1, to: 2, label: "skip", win: false },
      { from: 0, to: 2, label: "rob", win: true },
    ]);
    expect(frames[4].arrows.find((a) => a.label === "skip").win).toBe(true);
    const end = frames[5];
    expect(end.values).toEqual([2, 7, 11, 11, 12]);
    expect(end.result).toBe("12");
    expect(end.robbed).toEqual([0, 2, 4]);
    await expect(page.locator("#dp-canvas .arc .arc-label")).toHaveText(["skip", "rob"]);
    await expect(page.locator("#dp-canvas .drop .arc-label")).toHaveText("+1");
  });

  test("Kadane: best ending here -2, 1, -2, 4, 3, 5, 6, 1, 5 and a best-so-far marker at 6", async ({ page }) => {
    await open(page, "?mode=row&preset=kadane");
    const frames = await allFrames(page);
    expect(frames).toHaveLength(9);
    expect(frames[0].values).toEqual([-2, null, null, null, null, null, null, null, null]);
    expect(frames.map((f) => f.best)).toEqual([-2, 1, 1, 4, 4, 5, 6, 6, 6]);
    const end = frames[8];
    expect(end.values).toEqual([-2, 1, -2, 4, 3, 5, 6, 1, 5]);
    expect(end.bestAt).toBe(6);
    expect(end.result).toBe("6");
    await expect(page.locator("#dp-canvas .mark-label")).toHaveText("best 6");
  });

  test("Coin Change: 0 and infinity, three arrows reaching back 1, 3, 4, fills 0, 1, 2, 1, 1, 2, 2", async ({ page }) => {
    const errors = collectErrors(page);
    await open(page, "?mode=row&preset=coins");
    const frames = await allFrames(page);
    expect(frames).toHaveLength(7);
    expect(frames[0].values).toEqual([0, INF, INF, INF, INF, INF, INF]);
    expect(frames[4].status).toBe("dp[4] = min(dp[3], dp[1], dp[0]) + 1 = 1");
    expect(frames[4].arrows).toEqual([
      { from: 3, to: 4, label: "-1", win: false },
      { from: 1, to: 4, label: "-3", win: false },
      { from: 0, to: 4, label: "-4", win: true },
    ]);
    expect(frames[1].arrows).toHaveLength(1); // only coin 1 fits in amount 1
    const end = frames[6];
    expect(end.values).toEqual([0, 1, 2, 1, 1, 2, 2]);
    expect(end.coinsUsed).toEqual([3, 3]);
    await expect(canvas(page)).toHaveAttribute("data-result", "2");
    await dp(page, "reset");
    await expect(page.locator("#dp-canvas .inf")).toHaveCount(6);
    expect(errors).toEqual([]);
  });

  test("Partition: 1, 5, 11, 5 sweep down to a true reach[11]", async ({ page }) => {
    await open(page, "?mode=row&preset=partition");
    const frames = await allFrames(page);
    expect(frames).toHaveLength(5);
    expect(frames.slice(1).map((f) => f.applying)).toEqual([1, 5, 11, 5]);
    expect(frames.slice(1).map((f) => f.fresh)).toEqual([[1], [5, 6], [11], [10]]);
    const end = frames[4];
    expect(end.target).toBe(11);
    expect(end.values.map((v, s) => (v ? s : null)).filter((s) => s !== null)).toEqual([0, 1, 5, 6, 10, 11]);
    expect(end.result).toBe("true");
    await expect(page.locator("#dp-canvas .chip.current")).toHaveText("5");
  });

  test("Direction: up turns cell 4 true with the 2 used twice, down leaves it false", async ({ page }) => {
    await open(page, "?mode=row&preset=direction&order=up");
    const up = await allFrames(page);
    expect(up).toHaveLength(4);
    expect(up.map((f) => f.values)).toEqual([
      [true, false, false, false, false],
      [true, false, true, false, false],
      [true, false, true, false, false],
      [true, false, true, false, true],
    ]);
    expect(up[3].twice).toBe(true);
    expect(up[3].arrows).toEqual([{ from: 2, to: 4, label: "+2", win: true }]);
    expect(up[3].result).toBe("true");
    await expect(page.locator("#dp-canvas .tag.warn")).toHaveText("2 used twice");

    await open(page, "?mode=row&preset=direction&order=down");
    const down = await allFrames(page);
    expect(down[1].status).toContain("reach[2], read before this 2 changes it: false");
    expect(down[1].values[4]).toBe(false);
    expect(down[3].values).toEqual([true, false, true, false, false]);
    expect(down[3].twice).toBe(false);
    expect(down[3].result).toBe("false");

    await open(page, "?mode=row&preset=direction&split=1");
    const split = await allFrames(page);
    expect(split).toHaveLength(4);
    expect(split[3].up).toEqual([true, false, true, false, true]);
    expect(split[3].down).toEqual([true, false, true, false, false]);
    expect(split[3].result).toBe("up: true, down: false");
    await expect(page.locator("#dp-canvas .cell")).toHaveCount(10);
  });

  test("Count: items outside fills 1, 1, 2, 3, 4; target outside fills 1, 1, 2, 4, 7", async ({ page }) => {
    await open(page, "?mode=row&preset=count&loop=items");
    const items = await allFrames(page);
    expect(items).toHaveLength(10);
    expect(items[0].values).toEqual([1, 0, 0, 0, 0]);
    expect(items.slice(1).map((f) => [f.update.x, f.update.t])).toEqual([[1, 1], [1, 2], [1, 3], [1, 4], [2, 2], [2, 3], [2, 4], [3, 3], [3, 4]]);
    expect(items[9].values).toEqual([1, 1, 2, 3, 4]);
    expect(items[9].ways).toEqual(["1+1+1+1", "1+1+2", "2+2", "1+3"]);
    expect(items[9].result).toBe("4");
    await expect(page.locator("#dp-canvas")).toContainText("the empty way");

    await open(page, "?mode=row&preset=count&loop=target");
    const target = await allFrames(page);
    expect(target).toHaveLength(10);
    expect(target.slice(1).map((f) => [f.update.t, f.update.x])).toEqual([[1, 1], [2, 1], [2, 2], [3, 1], [3, 2], [3, 3], [4, 1], [4, 2], [4, 3]]);
    expect(target[9].values).toEqual([1, 1, 2, 4, 7]);
    expect(target[9].ways).toEqual(["1+1+1+1", "1+2+1", "2+1+1", "3+1", "1+1+2", "2+2", "1+3"]);
    expect(target[9].result).toBe("7");

    await open(page, "?mode=row&preset=count&split=1");
    const split = await allFrames(page);
    expect(split).toHaveLength(10); // both orders make 9 updates, in lockstep
    expect(split[9].items).toEqual([1, 1, 2, 3, 4]);
    expect(split[9].target).toEqual([1, 1, 2, 4, 7]);
    expect(split[9].ways.items).toHaveLength(4);
    expect(split[9].ways.target).toHaveLength(7);
    await expect(canvas(page)).toHaveAttribute("data-result", "items: 4, target: 7");
    await expect(page.locator("#dp-panel")).toContainText("2+1+1");
  });
});

test.describe("DP Lab: table mode", () => {
  test("Unique Paths 3 x 7: borders of 1, top + left, 28", async ({ page }) => {
    await open(page, "?mode=table&preset=paths");
    const frames = await allFrames(page);
    expect(frames).toHaveLength(15);
    expect(frames[1].values[0]).toEqual([1, 1, 1, 1, 1, 1, 1]);
    expect(frames[2].values.map((row) => row[0])).toEqual([1, 1, 1]);
    expect(frames[3].current).toEqual([1, 1]);
    expect(frames[3].arrows.map((a) => a.from)).toEqual([[0, 1], [1, 0]]);
    expect(frames[14].values).toEqual([
      [1, 1, 1, 1, 1, 1, 1],
      [1, 2, 3, 4, 5, 6, 7],
      [1, 3, 6, 10, 15, 21, 28],
    ]);
    expect(frames[14].result).toBe("28");
  });

  test("Unique Paths II: blocked cells are 0 and the first row after the block is flagged not 1", async ({ page }) => {
    await open(page, "?mode=table&preset=obstacles");
    const frames = await allFrames(page);
    expect(frames[1].values[0]).toEqual([1, 1, 1, 0, 0, 0, 0]);
    expect(frames[1].flags).toEqual(["0,4", "0,5", "0,6"]);
    const end = frames[frames.length - 1];
    expect(end.values).toEqual([
      [1, 1, 1, 0, 0, 0, 0],
      [1, 0, 1, 1, 1, 1, 1],
      [1, 1, 2, 3, 4, 5, 6],
    ]);
    expect(end.result).toBe("6");
    await expect(page.locator("#dp-canvas .cell.block")).toHaveCount(2);
    await expect(page.locator("#dp-canvas .flag")).toHaveText(["not 1", "not 1", "not 1"]);
  });

  test("Minimum Path Sum: cost + min(top, left), ends at 7", async ({ page }) => {
    await open(page, "?mode=table&preset=minpath&steps=end");
    const end = await dp(page, "state");
    expect(end.values).toEqual([[1, 4, 5], [2, 7, 6], [6, 8, 7]]);
    expect(end.result).toBe("7");
    expect(end.path).toEqual([[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]]);
    expect(end.arrows).toEqual([
      { from: [1, 2], to: [2, 2], label: "", win: true },
      { from: [2, 1], to: [2, 2], label: "", win: false },
    ]);
    await expect(page.locator("#dp-canvas .cost")).toHaveCount(9);
  });

  test("LCS of abcde and ace: empty-prefix border, diagonal +1 on a match, 3", async ({ page }) => {
    await open(page, "?mode=table&preset=lcs");
    await expect(page.locator("#dp-canvas .head-empty")).toHaveCount(4); // "empty" / "prefix" on row 0 and column 0
    const frames = await allFrames(page);
    expect(frames).toHaveLength(17);
    expect(frames[1].values.map((row) => row[0])).toEqual([0, 0, 0, 0, 0, 0]);
    expect(frames[1].values[0]).toEqual([0, 0, 0, 0]);
    expect(frames[2].arrows).toEqual([{ from: [0, 0], to: [1, 1], label: "+1", win: true }]);
    const ce = frames.find((f) => f.current && f.current[0] === 3 && f.current[1] === 2);
    expect(ce.status).toBe("'c' = 'c': dp[3][2] = diagonal + 1 = 1 + 1 = 2");
    const end = frames[16];
    expect(end.values).toEqual([[0, 0, 0, 0], [0, 1, 1, 1], [0, 1, 1, 1], [0, 1, 2, 2], [0, 1, 2, 2], [0, 1, 2, 3]]);
    expect(end.result).toBe("3");
    expect(end.lcs).toBe("ace");
  });

  test("Edit Distance horse to ros: borders 0-5 and 0-3, ends at 3", async ({ page }) => {
    await open(page, "?mode=table&preset=edit");
    const frames = await allFrames(page);
    expect(frames).toHaveLength(17);
    expect(frames[1].values.map((row) => row[0])).toEqual([0, 1, 2, 3, 4, 5]);
    expect(frames[1].values[0]).toEqual([0, 1, 2, 3]);
    expect(frames[2].arrows.map((a) => [a.label, a.win])).toEqual([["replace", true], ["delete", false], ["insert", false]]);
    const oo = frames.find((f) => f.current && f.current[0] === 2 && f.current[1] === 2);
    expect(oo.arrows).toEqual([{ from: [1, 1], to: [2, 2], label: "free", win: true }]);
    const end = frames[16];
    expect(end.values).toEqual([[0, 1, 2, 3], [1, 1, 2, 3], [2, 2, 1, 2], [3, 2, 2, 2], [4, 3, 3, 2], [5, 4, 4, 3]]);
    expect(end.done).toBe(true);
    expect(end.result).toBe("3");
  });

  test("Edit Distance traceback: walks back to (0, 0) and lists the edits in forward order", async ({ page }) => {
    await open(page, "?mode=table&preset=edit&trace=1");
    await expect(canvas(page)).toHaveAttribute("data-steps", "23");
    const frames = await allFrames(page);
    expect(frames).toHaveLength(24);
    expect(frames[16].done).toBe(false);
    expect(frames[17].status).toBe("Walk back from dp[5][3] = 3: which neighbor produced it?");
    expect(frames.slice(18, 23).map((f) => f.walked[f.walked.length - 1])).toEqual(["delete e", "keep s", "delete r", "keep o", "replace h → r"]);
    expect(frames[18].edits).toEqual(["delete e"]);
    expect(frames[20].edits).toEqual(["delete r", "keep s", "delete e"]);
    const end = frames[23];
    expect(end.done).toBe(true);
    expect(end.path).toEqual([[5, 3], [4, 3], [3, 2], [2, 2], [1, 1], [0, 0]]);
    expect(end.edits).toEqual(["replace h → r", "keep o", "delete r", "keep s", "delete e"]);
    expect(end.status).toBe("3 edits, in order: replace h → r, keep o, delete r, keep s, delete e");
    await expect(page.locator("#dp-canvas .cell.path")).toHaveCount(6);
    // Path arrows are drawn in walk order, from the answer back to (0, 0).
    await expect(page.locator("#dp-canvas .arc-label")).toHaveText(["delete", "keep", "delete", "keep", "replace"]);
    await expect(canvas(page)).toHaveAttribute("data-result", "3");
  });
});

test.describe("DP Lab: URL, API and page", () => {
  test("steps=N opens on step N, steps=end on the answer, and the URL keeps the preset", async ({ page }) => {
    const errors = collectErrors(page);
    await open(page, "?mode=row&preset=coins&steps=4");
    await expect(canvas(page)).toHaveAttribute("data-step", "4");
    await expect(canvas(page)).toHaveAttribute("data-state", "paused");
    await expect(canvas(page)).toHaveAttribute("data-result", "");
    await expect(page.locator("#dp-status")).toHaveText("dp[4] = min(dp[3], dp[1], dp[0]) + 1 = 1");
    expect(page.url()).toContain("mode=row");
    expect(page.url()).toContain("preset=coins");
    expect(page.url()).not.toContain("steps=");

    await open(page, "?mode=table&preset=edit&trace=1&steps=end");
    await expect(canvas(page)).toHaveAttribute("data-step", "23");
    await expect(canvas(page)).toHaveAttribute("data-state", "done");
    expect(page.url()).toContain("trace=1");

    await open(page, "?mode=row&preset=robber&steps=99");
    await expect(canvas(page)).toHaveAttribute("data-step", "5");
    await expect(canvas(page)).toHaveAttribute("data-state", "done");

    // No mode: taken from the preset. An unknown preset falls back to the mode's first.
    await open(page, "?preset=kadane");
    await expect(canvas(page)).toHaveAttribute("data-mode", "row");
    await open(page, "?mode=table&preset=nope");
    await expect(canvas(page)).toHaveAttribute("data-preset", "paths");
    await open(page, "");
    await expect(canvas(page)).toHaveAttribute("data-mode", "tree");
    await expect(canvas(page)).toHaveAttribute("data-preset", "stairs");
    expect(errors).toEqual([]);
  });

  test("the API moves through the same frames: step, back, goto, end, reset, load", async ({ page }) => {
    await open(page, "?mode=row&preset=coins");
    expect((await dp(page, "step", 3)).step).toBe(3);
    expect((await dp(page, "back")).step).toBe(2);
    expect((await dp(page, "goto", 5)).values).toEqual([0, 1, 2, 1, 1, 2, INF]);
    expect((await dp(page, "end")).state).toBe("done");
    expect((await dp(page, "toEnd")).step).toBe(6);
    expect((await dp(page, "reset")).state).toBe("idle");

    const loaded = await dp(page, "load", { mode: "row", preset: "count", loop: "target", steps: "end" });
    expect(loaded).toMatchObject({ mode: "row", preset: "count", options: { loop: "target", split: false }, result: "7" });
    const positional = await dp(page, "load", "table", "edit", { trace: 1 });
    expect(positional).toMatchObject({ preset: "edit", options: { trace: true }, step: 0, steps: 23 });
    expect(page.url()).toContain("trace=1");
    expect((await dp(page, "load", { mode: "tree", preset: "stairs", memo: true, steps: 3 })).calls).toBe(3);
    expect(await dp(page, "presets")).toEqual({
      tree: ["stairs"],
      row: ["stairs", "robber", "kadane", "coins", "partition", "direction", "count", "lis", "wordbreak"],
      table: ["paths", "obstacles", "minpath", "lcs", "edit", "knapsack", "lps"],
    });
  });

  test("Play runs to the end; Step, Back and the preset picker drive the page", async ({ page }) => {
    const errors = collectErrors(page);
    await open(page, "?mode=row&preset=stairs&speed=10");
    await page.click("#dp-play");
    await expect(canvas(page)).toHaveAttribute("data-state", "done", { timeout: 10_000 });
    await expect(page.locator("#dp-stat-answer")).toHaveText("13");

    await page.click("#dp-reset");
    await page.click("#dp-forward");
    await page.click("#dp-forward");
    await expect(canvas(page)).toHaveAttribute("data-step", "2");
    await page.click("#dp-back");
    await expect(canvas(page)).toHaveAttribute("data-step", "1");

    await page.selectOption("#dp-preset", "table/lcs");
    await expect(canvas(page)).toHaveAttribute("data-mode", "table");
    await expect(page.locator('input[name="dp-mode"][value="table"]')).toBeChecked();
    expect(page.url()).toContain("preset=lcs");

    await page.click('.mode-card label:has(input[value="tree"])');
    await expect(canvas(page)).toHaveAttribute("data-mode", "tree");
    await page.click('label:has(#dp-memo)');
    expect(page.url()).toContain("memo=1");
    await page.locator("#dp-canvas").focus();
    await page.keyboard.press("ArrowRight");
    await expect(canvas(page)).toHaveAttribute("data-step", "1");
    expect(errors).toEqual([]);
  });

  test("every preset fits the 1280 x 720 film frame", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    // The course recorder (scripts/reels/graphs_course/record.js) sets this before the page loads.
    await page.addInitScript(() => { window.__reelDraws = 0; });
    const combos = [
      "mode=tree&preset=stairs", "mode=tree&preset=stairs&memo=1", "mode=tree&preset=stairs&n=7&memo=1",
      "mode=row&preset=stairs&rolling=1", "mode=row&preset=robber", "mode=row&preset=kadane", "mode=row&preset=coins",
      "mode=row&preset=partition", "mode=row&preset=direction&split=1", "mode=row&preset=count&split=1",
      "mode=table&preset=paths", "mode=table&preset=obstacles", "mode=table&preset=minpath", "mode=table&preset=lcs",
      "mode=table&preset=edit&trace=1", "mode=row&preset=lis", "mode=row&preset=wordbreak", "mode=table&preset=knapsack",
    ];
    await open(page, "");
    await expect(page.locator("#dp-listing")).toBeHidden();
    await expect(canvas(page)).toHaveAttribute("data-state", "idle");
    for (const query of combos) {
      const sizes = await page.evaluate((q) => {
        const params = Object.fromEntries(new URLSearchParams(q));
        window.DPLab.load(params);
        const out = [];
        const steps = window.DPLab.state().steps;
        for (const i of [0, Math.floor(steps / 2), steps]) {
          window.DPLab.goto(i);
          const box = document.getElementById("dp-container").getBoundingClientRect();
          out.push([Math.round(box.width), Math.round(box.height)]);
        }
        return out;
      }, query);
      for (const [w, h] of sizes) {
        expect(w, query).toBeLessThanOrEqual(1280);
        expect(h, query).toBeLessThanOrEqual(720);
      }
      // The block keeps its size while it steps, so the camera can hold its framing.
      expect(new Set(sizes.map(([, h]) => h)).size, query).toBe(1);
    }
  });

  test("the page keeps its height while a run plays", async ({ page }) => {
    for (const width of [1366, 390]) {
      await page.setViewportSize({ width, height: 844 });
      for (const query of ["?preset=coins", "?preset=knapsack", "?preset=wordbreak", "?preset=lps", "?mode=tree&memo=1", "?preset=edit&trace=1"]) {
        await open(page, query);
        await page.evaluate(() => document.fonts.ready);
        const heights = await page.evaluate(() => {
          const out = new Set();
          for (let i = 0; i <= window.DPLab.state().steps; i++) {
            window.DPLab.goto(i);
            out.add(document.getElementById("dp-container").offsetHeight);
          }
          return [...out];
        });
        expect(heights, `${query} at ${width}`).toHaveLength(1);
      }
    }
  });

  test("the drawing follows the light and dark themes", async ({ page, context }) => {
    await open(page, "?mode=row&preset=coins");
    const light = await page.locator("#dp-canvas").evaluate((svg) => getComputedStyle(svg).backgroundColor);
    await context.addCookies([{ name: "darkMode", value: "true", domain: "127.0.0.1", path: "/" }]);
    await open(page, "?mode=row&preset=coins");
    const dark = await page.locator("#dp-canvas").evaluate((svg) => getComputedStyle(svg).backgroundColor);
    expect(light).toBe("rgb(255, 255, 255)");
    expect(dark).toBe("rgb(18, 24, 32)");
    const base = await page.locator("#dp-canvas .cell.base rect").first().evaluate((rect) => getComputedStyle(rect).fill);
    expect(base).toBe("rgb(30, 39, 50)");
  });
});

test.describe("DP Lab: first screen", () => {
  test("a bare visit opens mid-way and plays; Pause, a click or a key takes over", async ({ page }) => {
    const errors = collectErrors(page);
    await open(page, "");
    await expect(canvas(page)).toHaveAttribute("data-state", "running");
    expect(Number(await canvas(page).getAttribute("data-step"))).toBeGreaterThanOrEqual(7);
    await expect(page.locator("#dp-canvas .node").first()).toBeVisible();
    await expect(page.locator("#dp-canvas .ghost").first()).toBeAttached();
    expect(new URL(page.url()).search).toBe("");
    await expect(canvas(page)).toHaveAttribute("data-step", "8", { timeout: 4000 });

    await page.click("#dp-pause");
    await expect(canvas(page)).toHaveAttribute("data-state", "paused");

    await open(page, "?utm_source=x");
    await expect(canvas(page)).toHaveAttribute("data-state", "running");
    await page.locator("h1").click();
    await expect(canvas(page)).toHaveAttribute("data-state", "paused");

    await open(page, "");
    await page.keyboard.press("Space");
    await expect(canvas(page)).toHaveAttribute("data-state", "paused");

    // A click that lands on Play keeps it going.
    await open(page, "");
    await page.click("#dp-play");
    await expect(canvas(page)).toHaveAttribute("data-state", "running");
    expect(errors).toEqual([]);
  });

  test("with reduced motion it shows the finished tree and nothing moves", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "");
    await expect(canvas(page)).toHaveAttribute("data-state", "done");
    await expect(page.locator("#dp-canvas .node")).toHaveCount(25);
  });

  test("a link that names a preset never starts by itself", async ({ page }) => {
    await open(page, "?preset=coins");
    await page.waitForTimeout(1800);
    await expect(canvas(page)).toHaveAttribute("data-state", "idle");
    await expect(canvas(page)).toHaveAttribute("data-step", "0");
  });
});

test.describe("DP Lab: Python beside the drawing", () => {
  const lit = (page) => page.locator("#dp-code .is-current").allTextContents();

  test("the lit line is the one that made the step", async ({ page }) => {
    await open(page, "?preset=coins");
    expect(await lit(page)).toEqual(["    dp = [0] + [INF] * amount"]);
    await page.click("#dp-forward");
    expect(await lit(page)).toEqual(["                dp[a] = min(dp[a], dp[a - c] + 1)"]);
    await page.click("#dp-end");
    expect(await lit(page)).toContain("    return dp[amount] if dp[amount] < INF else -1");
    await expect(page.locator("#dp-code")).toContainText("print(coin_change([1, 3, 4], 6))");
    await expect(page.locator("#dp-leetcode")).toHaveAttribute("href", "https://leetcode.com/problems/coin-change/");

    await open(page, "?preset=lcs");
    await dp(page, "goto", 2);
    expect(await lit(page)).toEqual(["            if a[i - 1] == b[j - 1]:", "                dp[i][j] = dp[i - 1][j - 1] + 1"]);
    await dp(page, "goto", 3);
    expect(await lit(page)).toEqual(["                dp[i][j] = max(dp[i - 1][j], dp[i][j - 1])"]);
  });

  test("switching an option switches the listing", async ({ page }) => {
    await open(page, "?mode=tree&preset=stairs");
    await expect(page.locator("#dp-time")).toHaveText("O(1.618^n)");
    await page.click("label:has(#dp-memo)");
    await expect(page.locator("#dp-code")).toContainText("if n in memo:");
    await expect(page.locator("#dp-time")).toHaveText("O(n)");
  });

  test("every lesson link points at a page that exists", async ({ page, request }) => {
    await open(page, "");
    const hrefs = await page.evaluate(() => {
      const out = new Set();
      Object.entries(window.DPLab.presets()).forEach(([mode, presets]) => presets.forEach((preset) => {
        window.DPLab.load(mode, preset);
        const lesson = document.getElementById("dp-lesson");
        if (!lesson.hidden) out.add(lesson.getAttribute("href"));
      }));
      return [...out];
    });
    expect(hrefs.length).toBeGreaterThan(7);
    for (const href of hrefs) expect((await request.get(href)).status(), href).toBe(200);
  });
});

test.describe("DP Lab: your own input", () => {
  test("type coins, press Enter: it plays, the link carries them, and the link opens the same run", async ({ page, context }) => {
    const errors = collectErrors(page);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page, "?preset=coins&speed=10");
    await page.getByLabel("Coins").fill("2 5");
    await page.getByLabel("Amount").fill("11");
    await page.getByLabel("Amount").press("Enter");
    await expect(canvas(page)).toHaveAttribute("data-state", "done", { timeout: 15_000 });
    await expect(canvas(page)).toHaveAttribute("data-result", "4"); // 5 + 2 + 2 + 2
    await expect(page.locator("#dp-code")).toContainText("print(coin_change([2, 5], 11))");
    expect(page.url()).toContain("coins=2,5");
    expect(page.url()).toContain("amount=11");

    await dp(page, "goto", 7);
    await page.click("#dp-copy-link");
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toMatch(/coins=2,5&amount=11&steps=7$/);
    await open(page, new URL(link).search);
    await expect(canvas(page)).toHaveAttribute("data-step", "7");
    await expect(page.getByLabel("Coins")).toHaveValue("2, 5");

    await page.click("#dp-example");
    await expect(page.getByLabel("Coins")).toHaveValue("1, 3, 4");
    expect(page.url()).not.toContain("coins=2");
    expect(errors).toEqual([]);
  });

  test("a grid and two words work the same way", async ({ page }) => {
    await open(page, "?preset=obstacles");
    await page.getByLabel("Grid").fill("000\n010\n000");
    await page.click("#dp-apply");
    await dp(page, "end");
    await expect(canvas(page)).toHaveAttribute("data-result", "2");
    expect(page.url()).toContain("grid=000/010/000");
    await page.selectOption("#dp-preset", "table/edit");
    await page.getByLabel("From").fill("kitten");
    await page.getByLabel("To", { exact: true }).and(page.locator("input")).fill("sitting");
    await page.click("#dp-apply");
    await dp(page, "end");
    await expect(canvas(page)).toHaveAttribute("data-result", "3");
    // Coming back to a problem finds the input it had.
    await page.selectOption("#dp-preset", "table/obstacles");
    await expect(page.getByLabel("Grid")).toHaveValue("000\n010\n000");
  });

  test("bad input says what is wrong and leaves the drawing alone", async ({ page }) => {
    await open(page, "?preset=coins&steps=3");
    await page.getByLabel("Coins").fill("1, three");
    await page.click("#dp-apply");
    await expect(page.locator("#dp-error-coins")).toHaveText('"three" is not a whole number.');
    await expect(page.getByLabel("Coins")).toBeFocused();
    await expect(page.getByLabel("Coins")).toHaveAttribute("aria-invalid", "true");
    await expect(canvas(page)).toHaveAttribute("data-step", "3");

    // In a link: the example is drawn, and the field keeps the text with the reason.
    await open(page, "?preset=coins&amount=500");
    await expect(page.locator("#dp-error-amount")).toHaveText("500 is out of range. Use whole numbers from 1 to 16.");
    await expect(page.getByLabel("Amount")).toHaveValue("500");
    expect((await dp(page, "end")).result).toBe("2");
  });
});

test.describe("DP Lab: the added problems", () => {
  for (const [query, result, note] of [
    ["?preset=lis", "4", "2 < 5 < 7 < 101"],
    ["?preset=wordbreak", "true", "cats + and + dog"],
    ["?preset=wordbreak&s=catsandog", "false", 'no way to split "catsandog"'],
    ["?preset=knapsack", "9", "take item 2, item 3: weight 7, value 4 + 5"],
    ["?preset=lps", "5", 'palindrome "abdba"'],
    ["?preset=lps&s=bbbab", "4", 'palindrome "bbbb"'],
  ]) {
    test(`${query} answers ${result}`, async ({ page }) => {
      const errors = collectErrors(page);
      await open(page, `${query}&steps=end`);
      await expect(canvas(page)).toHaveAttribute("data-result", result);
      await expect(page.locator("#dp-panel")).toContainText(note);
      expect(errors).toEqual([]);
    });
  }
});

test.describe("DP Lab: phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the drawing comes before the settings, nothing overflows, and text stays readable", async ({ page }) => {
    await open(page, "?preset=coins");
    const presets = await dp(page, "presets");
    for (const [mode, names] of Object.entries(presets)) {
      for (const preset of names) {
        await page.evaluate(([m, p]) => window.DPLab.load({ mode: m, preset: p, steps: "end" }), [mode, preset]);
        const seen = await page.evaluate(() => {
          const svg = document.getElementById("dp-canvas");
          const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
          const sizes = [...svg.querySelectorAll("text")].map((el) => parseFloat(getComputedStyle(el).fontSize) * scale);
          return {
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            smallest: Math.min(...sizes),
            drawing: document.getElementById("dp-container").getBoundingClientRect().top,
            settings: document.getElementById("dp-settings").getBoundingClientRect().top,
          };
        });
        expect(seen.overflow, preset).toBeLessThanOrEqual(0);
        expect(seen.smallest, preset).toBeGreaterThanOrEqual(11.9);
        expect(seen.drawing, preset).toBeLessThan(seen.settings);
      }
    }
  });
});

// Answers the question on screen: "right", "wrong" or "show".
async function answer(page, how = "right") {
  const q = await page.evaluate(() => {
    const at = window.DPLab.quiz();
    const { mode, preset, options } = window.DPLab.state();
    const raw = Object.assign({}, options, Object.fromEntries(new URLSearchParams(window.location.search)));
    const { answer: value, kind } = window.DPQuiz.plan(window.DPFrames.build(mode, preset, raw))[at.at];
    return { value: value === Infinity ? "inf" : value, kind };
  });
  if (how === "show") return page.click("#dp-ask-show");
  if (q.kind === "truth") return page.click((how === "right") === q.value ? "#dp-ask-true" : "#dp-ask-false");
  await page.fill("#dp-ask-value", String(how === "right" ? q.value : q.value === "inf" ? 7 : q.value + 1));
  return page.click("#dp-ask-check");
}
const quiz = (page) => page.evaluate(() => window.DPLab.quiz());
const waits = (page) => expect.poll(async () => (await quiz(page)).state, { timeout: 8000 }).toBe("ask");

test.describe("DP Lab: test yourself", () => {
  test("an answer being typed survives a resize, such as the keyboard of a phone opening", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, "?mode=table&preset=edit&quiz=1");
    await waits(page);
    await page.locator("#dp-ask-value").pressSequentially("1");
    for (const size of [{ width: 390, height: 460 }, { width: 844, height: 390 }]) {
      const before = await page.locator("#dp-ask").evaluate((box) => box.style.minHeight);
      await page.setViewportSize(size);
      if (size.width !== 390) await expect.poll(() => page.locator("#dp-ask").evaluate((box) => box.style.minHeight)).not.toBe(before);
      await page.waitForTimeout(400);
      await expect(page.locator("#dp-ask-value")).toHaveValue("1");
      await expect(page.locator("#dp-ask-value")).toBeFocused();
    }
    await page.fill("#dp-ask-value", "");
    await page.click("#dp-ask-check");
    await expect(page.locator("#dp-ask-result")).toHaveText("Type a number first.");
  });

  for (const mode of ["tree and row", "table"]) {
    test(`every ${mode} problem can be answered to the end`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.emulateMedia({ reducedMotion: "reduce" });
      const errors = collectErrors(page);
      await open(page, "?preset=coins");
      const presets = await page.evaluate(() => Object.entries(window.DPLab.presets()).flatMap(([m, list]) => list.map((preset) => ({ mode: m, preset }))));
      for (const preset of presets.filter((x) => (x.mode === "table") === (mode === "table"))) {
        await open(page, `?mode=${preset.mode}&preset=${preset.preset}&quiz=1`);
        await waits(page);
        const { total } = await quiz(page);
        expect(total, preset.preset).toBeGreaterThanOrEqual(3);
        expect(total).toBeLessThanOrEqual(7);
        for (let i = 0; i < total; i++) {
          await expect(page.locator("#dp-canvas .ask").first()).toBeAttached();
          await answer(page);
          await expect(page.locator("#dp-ask-result")).toContainText("Right.");
          await page.click("#dp-ask-next");
        }
        expect(await quiz(page), preset.preset).toMatchObject({ state: "over", right: total, missed: [] });
        await expect(page.locator("#dp-ask-prompt")).toHaveText(`You got ${total} of ${total} right.`);
      }
      expect(errors).toEqual([]);
    });
  }

  test("a wrong value is explained with the cells it came from, and the score keeps up", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "?preset=coins&coins=2,5&amount=9");
    await page.click("#dp-test");
    await waits(page);
    expect(page.url()).toContain("quiz=1");
    // The player rests while a question waits, and the code gives nothing away.
    await expect(page.locator("#dp-play")).toBeDisabled();
    await expect(page.locator("#dp-code .is-current")).toHaveCount(0);

    await page.click("#dp-ask-check");
    await expect(page.locator("#dp-ask-result")).toHaveText("Type a number first.");
    expect((await quiz(page)).state).toBe("ask");

    const { total } = await quiz(page);
    await answer(page, "wrong");
    await expect(page.locator("#dp-ask-result")).toContainText("Not quite. It is");
    await expect(page.locator("#dp-ask-score")).toHaveText("0 of 1 right");
    await page.click("#dp-ask-next");
    await waits(page);
    await answer(page, "show");
    await expect(page.locator("#dp-ask-score")).toHaveText("0 of 2 right");
    await page.click("#dp-ask-next");
    for (let i = 2; i < total; i++) {
      await waits(page);
      await answer(page);
      await page.click("#dp-ask-next");
    }
    await expect(page.locator("#dp-ask-prompt")).toHaveText(`You got ${total - 2} of ${total} right.`);
    await expect(page.locator("#dp-ask-missed button")).toHaveCount(2);
    // A missed value opens its own step again, and the player closes the test.
    await page.locator("#dp-ask-missed button").first().click();
    await expect(canvas(page)).not.toHaveAttribute("data-step", "0");
    await page.click("#dp-reset");
    await expect(page.locator("#dp-ask")).toBeHidden();
    expect(page.url()).not.toContain("quiz=1");
  });

  test("it can be left at any time, follows the problem, and says when an input is too small", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "?preset=lcs&quiz=1");
    await waits(page);
    await page.click("#dp-ask-leave");
    await expect(page.locator("#dp-ask")).toBeHidden();
    await expect(page.locator("#dp-status")).toBeVisible();
    await expect(page.locator("#dp-play")).toBeEnabled();
    await expect(page.locator("#dp-test")).toBeFocused();

    await page.click("#dp-test");
    await page.selectOption("#dp-preset", "row/robber");
    await waits(page);
    await expect(page.locator("#dp-ask-prompt")).toContainText("dp[");
    await page.fill("#dp-field-houses", "5");
    await page.locator("#dp-input button[type=submit]").click();
    await expect(page.locator(".toast")).toContainText("too small to ask about");
    await expect(page.locator("#dp-ask")).toBeHidden();
  });

  test("with the keyboard alone: Enter answers and goes on, T and F answer true or false", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "?preset=stairs&mode=row&quiz=1");
    await waits(page);
    await expect(page.locator("#dp-ask-value")).toBeFocused();
    const { total } = await quiz(page);
    for (let i = 0; i < total; i++) {
      await waits(page);
      await page.keyboard.type("3");
      await page.keyboard.press("Enter");
      await expect(page.locator("#dp-ask-next")).toBeFocused();
      await page.keyboard.press("Enter");
    }
    expect(await quiz(page)).toMatchObject({ state: "over", right: 1 });

    await open(page, "?preset=wordbreak&quiz=1");
    await waits(page);
    await page.keyboard.press("t");
    expect((await quiz(page)).state).toBe("told");
  });

  test("without reduced motion the run plays on to the next question", async ({ page }) => {
    await open(page, "?preset=knapsack&quiz=1");
    await waits(page);
    const before = Number(await canvas(page).getAttribute("data-step"));
    await answer(page);
    await page.click("#dp-ask-next");
    await waits(page);
    expect(Number(await canvas(page).getAttribute("data-step"))).toBeGreaterThan(before);
  });

  test("the course recorder never sees it", async ({ page }) => {
    await page.addInitScript(() => { window.__reelDraws = 0; });
    await open(page, "?preset=coins&quiz=1");
    await expect(page.locator("#dp-test")).toBeHidden();
    await expect(page.locator("#dp-ask")).toBeHidden();
    await expect(page.locator(".share-box")).toHaveCount(0);
  });
});

test.describe("DP Lab: in class", () => {
  test("the link and the embed code hold the problem, the input and the step", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page, "?preset=coins&coins=2,5&amount=11");
    await page.click("#dp-forward");
    await page.click("#dp-forward");
    const clip = () => page.evaluate(() => navigator.clipboard.readText());
    await page.getByRole("button", { name: "Copy link" }).last().click();
    await expect(page.locator(".share-status")).toHaveText("Link copied.");
    expect(await clip()).toBe("https://adamdjellouli.com/tools/dynamic_programming/?mode=row&preset=coins&coins=2,5&amount=11&steps=2");
    await page.click("text=Copy embed code");
    await expect(page.locator(".share-status")).toContainText("Embed code copied");
    expect(await clip()).toContain('<iframe src="https://adamdjellouli.com/tools/dynamic_programming/?embed=1&amp;mode=row&amp;preset=coins&amp;coins=2,5&amp;amount=11&amp;steps=2" title="DP Lab"');
  });

  test("?embed=1 shows the lab alone, without ads, with a way to the full page", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize({ width: 800, height: 600 });
    await page.route(/googlesyndication/, (route) => route.fulfill({ contentType: "text/javascript", body: "window.__ad = true" }));
    await page.goto(`${lab}?embed=1&preset=coins&amount=8&steps=3`, { waitUntil: "load" });
    expect(await page.evaluate(() => window.__ad)).toBeUndefined();
    for (const hidden of ["nav", "footer", ".breadcrumbs", ".help-box", ".explanation-section"]) await expect(page.locator(hidden).first()).toBeHidden();
    await expect(page.locator(".share-box")).toHaveCount(0);
    await expect(canvas(page)).toBeVisible();
    await expect(page.locator("link[rel=canonical]")).toHaveAttribute("href", "https://adamdjellouli.com/tools/dynamic_programming/");
    const full = page.getByRole("link", { name: "Open the full page: DP Lab" });
    await page.click("#dp-forward");
    await full.focus();
    await expect(full).toHaveAttribute("href", "https://adamdjellouli.com/tools/dynamic_programming/?mode=row&preset=coins&amount=8&steps=4");
    await expect(full).toHaveAttribute("target", "_blank");
    // Copy link inside the frame gives the full page too, and the frame stays a frame when it reloads.
    await page.click("#dp-copy-link");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/dynamic_programming\/\?mode=row&preset=coins&amount=8&steps=4$/);
    expect(page.url()).toContain("embed=1");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
});

test("DP Lab: after a click on Play, Space pauses; a button reached with Tab keeps Space", async ({ page }) => {
  await open(page, "?preset=knapsack");
  await page.click("#dp-play");
  await expect(canvas(page)).not.toHaveAttribute("data-step", "0");
  await expect(canvas(page)).toHaveAttribute("data-state", "running");
  await page.keyboard.press("Space");
  await expect(canvas(page)).toHaveAttribute("data-state", "paused");
  const step = Number(await canvas(page).getAttribute("data-step"));
  await page.focus("#dp-back");
  await page.keyboard.press("Tab");
  await expect(page.locator("#dp-forward")).toBeFocused();
  await page.keyboard.press("Space");
  await expect(canvas(page)).toHaveAttribute("data-step", String(step + 1));
  await expect(canvas(page)).toHaveAttribute("data-state", "paused");
});

test("DP Lab at 320 px: a test and its answer fit without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const query of ["?preset=coins&quiz=1", "?preset=wordbreak&quiz=1", "?preset=edit&quiz=1", "?preset=stairs&mode=tree&quiz=1"]) {
    await open(page, query);
    await waits(page);
    for (const how of ["ask", "told"]) {
      if (how === "told") await answer(page, "wrong");
      const seen = await page.evaluate(() => {
        const box = document.getElementById("dp-ask");
        return { page: document.documentElement.scrollWidth - window.innerWidth, box: box.scrollWidth - box.clientWidth };
      });
      expect(seen, `${query} ${how}`).toEqual({ page: 0, box: 0 });
    }
  }
});
