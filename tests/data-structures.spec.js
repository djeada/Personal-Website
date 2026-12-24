const { test, expect } = require("@playwright/test");

const tool = "/tools/data_structures/";

async function open(page) {
  await page.goto(`${tool}?speed=100`, { waitUntil: "domcontentloaded" });
}

async function run(page, structure, operation, primary = "", secondary = "") {
  await page.selectOption("#structure-select", structure);
  await page.click(`[data-operation="${operation}"]`);
  // Only the inputs an operation reads are on show, so a value for a hidden one is a mistake.
  for (const [selector, value] of [["#value-input", primary], ["#secondary-input", secondary]]) {
    const input = page.locator(selector);
    if (await input.isVisible()) await input.fill(value);
    else expect(value, `${operation} on ${structure} hides ${selector}`).toBe("");
  }
  await page.click("#execute-operation");
  await page.waitForFunction(
    () =>
      document.getElementById("animation-status").textContent.includes("complete") ||
      document.getElementById("result-banner").classList.contains("is-failure"),
    null,
    { timeout: 10_000 }
  );
  return page.evaluate(() => ({
    state: document.getElementById("result-state").textContent,
    title: document.getElementById("result-title").textContent,
    steps: document.getElementById("result-steps").textContent,
    value: document.getElementById("result-value").textContent,
    trace: document.querySelector("#trace-list li").textContent.trim(),
  }));
}

test("the first run finds something, and a typed value survives a change of operation", async ({ page }) => {
  await open(page);
  const keys = await page.evaluate(() => Array.from(document.querySelectorAll("#structure-select option")).map((o) => o.value));
  for (const key of keys.filter((k) => k !== "disjointSet")) {
    await page.selectOption("#structure-select", key);
    const stored = await page.locator("#model-view").textContent();
    expect(stored, `${key} holds its first search value`).toContain(await page.inputValue("#value-input"));
  }
  await page.selectOption("#structure-select", "array");
  await expect(page.locator("#secondary-input")).toBeHidden();
  await page.click('[data-operation="add"]');
  await expect(page.locator("#value-input")).toHaveValue("4");
  await page.fill("#value-input", "99");
  await page.click('[data-operation="remove"]');
  await expect(page.locator("#value-input")).toHaveValue("99");
});

test("drawings grow with the stage and cost labels stay on one line", async ({ page }) => {
  await open(page);
  const size = () => page.locator("#structure-visual .tree-node").first().evaluate((node) => node.offsetWidth);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.selectOption("#structure-select", "bst");
  const laptop = await size();
  await page.setViewportSize({ width: 2560, height: 1440 });
  await expect.poll(size).toBeGreaterThan(laptop * 1.3);
  const wrapped = await page.locator("#complexity-list span").evaluateAll((spans) => spans.filter((s) => s.scrollWidth > s.clientWidth + 1).length);
  expect(wrapped).toBe(0);
});

test("linear search reports the number of slots it actually compared", async ({ page }) => {
  await open(page);
  // Default array is 12, 7, 19, 3, 15, 8 - 15 sits at index 4.
  const found = await run(page, "array", "search", "15");
  expect(found.steps).toBe("5");
  expect(found.value).toBe("15");

  const missing = await run(page, "array", "search", "404");
  expect(missing.state).toContain("no match");
  expect(missing.steps).toBe("6");
});

test("indexed access needs only an index, and rejects an out-of-range one", async ({ page }) => {
  await open(page);
  const inside = await run(page, "array", "special", "", "2");
  expect(inside.value).toBe("19");
  expect(inside.steps).toBe("1");

  const outside = await run(page, "array", "special", "", "99");
  expect(outside.state).toBe("Input required");
  expect(outside.title).toContain("outside the array");
});

test("a stack is scanned from the top down", async ({ page }) => {
  await open(page);
  // main, parse, eval, return - "parse" is two slots below the top.
  const result = await run(page, "stack", "search", "parse");
  expect(result.steps).toBe("3");
  expect(result.trace).toContain("2 slots below the top");
});

test("a deque can push onto either end", async ({ page }) => {
  await open(page);
  await run(page, "deque", "add", "99", "front");
  const front = await page.evaluate(() => document.querySelector(".deque-row .ds-node span:not(.type-badge)").textContent);
  expect(front).toBe("99");

  await page.fill("#value-input", "77");
  await page.fill("#secondary-input", "back");
  await page.click("#execute-operation");
  await page.waitForFunction(() => document.getElementById("animation-status").textContent.includes("complete"));
  const back = await page.evaluate(() => {
    const nodes = document.querySelectorAll(".deque-row .ds-node span:not(.type-badge)");
    return nodes[nodes.length - 1].textContent;
  });
  expect(back).toBe("77");
});

test("BST search walks the ordered path and stops where the key would live", async ({ page }) => {
  await open(page);
  const miss = await run(page, "bst", "search", "65");
  expect(miss.state).toContain("no match");
  expect(miss.trace).toContain("50 -> 70 -> 60");
  expect(miss.steps).toBe("3");

  const hit = await run(page, "bst", "search", "40");
  expect(hit.steps).toBe("3");
  expect(hit.value).toBe("40");
});

test("BST traversal emits sorted keys and deletion keeps the order", async ({ page }) => {
  await open(page);
  await run(page, "bst", "remove", "30");
  const values = await page.evaluate(() => Array.from(document.querySelectorAll(".tree-node span")).map((n) => n.textContent));
  expect(values).not.toContain("30");

  await page.click('[data-operation="special"]');
  await page.click("#execute-operation");
  await page.waitForFunction(() => document.getElementById("animation-status").textContent.includes("complete"));
  const returned = await page.evaluate(() => document.getElementById("result-value").textContent);
  const keys = returned.split(", ").map(Number);
  expect(keys).toEqual([...keys].sort((a, b) => a - b));
});

test("heap operations report the sift work they performed", async ({ page }) => {
  await open(page);
  const inserted = await run(page, "heap", "add", "1");
  expect(inserted.trace).toContain("bubbled up");
  const root = await page.evaluate(() => document.querySelector(".tree-node span").textContent);
  expect(root).toBe("1");

  const extracted = await run(page, "heap", "special");
  expect(extracted.value).toBe("3");
  expect(extracted.trace).toContain("Extracted min 3");
});

test("BFS reports its dequeue order and distinguishes unreachable from absent", async ({ page }) => {
  await open(page);
  const found = await run(page, "graph", "search", "F");
  expect(found.trace).toContain("BFS from A dequeued A -> B -> C -> D -> E -> F");

  const absent = await run(page, "graph", "search", "Z");
  expect(absent.state).toContain("no match");
  expect(absent.trace).toContain("not in the graph");
});

test("graph edge insertion skips self-loops", async ({ page }) => {
  await open(page);
  await page.selectOption("#structure-select", "graph");
  const before = await page.evaluate(() => document.querySelectorAll(".graph-edge").length);
  expect(before).toBeGreaterThan(0);
  const result = await run(page, "graph", "special", "A", "A");
  expect(result.trace).toContain("self-loop");
  const after = await page.evaluate(() => document.querySelectorAll(".graph-edge").length);
  expect(after).toBe(before);
});

test("hash lookups show the hash and probe only one chain", async ({ page }) => {
  await open(page);
  const result = await run(page, "hashTable", "search", "gold");
  expect(result.trace).toMatch(/h\("gold"\) = \d+, \d+ mod 7 = \d+/);
  expect(Number(result.steps)).toBeLessThanOrEqual(2);
  const activeBuckets = await page.evaluate(() => document.querySelectorAll(".bucket-row.is-active-bucket").length);
  expect(activeBuckets).toBe(1);
});

test("prefix search returns the completions it found", async ({ page }) => {
  await open(page);
  const result = await run(page, "trie", "special", "", "ca");
  expect(result.value).toBe("car, cat, cart");
});

test("every structure draws inside the stage without clipping the page", async ({ page }) => {
  await open(page);
  const keys = await page.evaluate(() => Array.from(document.querySelectorAll("#structure-select option")).map((o) => o.value));
  expect(keys.length).toBe(13);

  for (const key of keys) {
    await page.selectOption("#structure-select", key);
    const layout = await page.evaluate(() => {
      const stage = document.getElementById("visual-stage");
      const nodes = Array.from(document.querySelectorAll("#structure-visual .selectable, #structure-visual .dsu-node"));
      const box = stage.getBoundingClientRect();
      return {
        nodes: nodes.length,
        pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        outside: nodes.filter((n) => {
          const r = n.getBoundingClientRect();
          return r.width === 0 || r.top < box.top - 1 || r.bottom > box.bottom + 1;
        }).length,
      };
    });
    expect(layout.nodes, `${key} renders nodes`).toBeGreaterThan(0);
    expect(layout.outside, `${key} keeps nodes inside the stage`).toBe(0);
    expect(layout.pageOverflow, `${key} does not widen the page`).toBeLessThanOrEqual(1);
  }
});

test("absolute-positioned drawings do not overlap each other", async ({ page }) => {
  await open(page);
  for (const key of ["bst", "heap", "trie", "graph", "disjointSet"]) {
    await page.selectOption("#structure-select", key);
    const overlaps = await page.evaluate(() => {
      const boxes = Array.from(document.querySelectorAll("#structure-visual .selectable, #structure-visual .dsu-node")).map((n) => n.getBoundingClientRect());
      let hits = 0;
      for (let i = 0; i < boxes.length; i += 1) {
        for (let j = i + 1; j < boxes.length; j += 1) {
          const a = boxes[i];
          const b = boxes[j];
          // Cells of a row share the line between them.
          if (a.left < b.right - 1.5 && b.left < a.right - 1.5 && a.top < b.bottom - 1.5 && b.top < a.bottom - 1.5) hits += 1;
        }
      }
      return hits;
    });
    expect(overlaps, `${key} nodes overlap`).toBe(0);
  }
});

test("highlight colours stay legible in both themes", async ({ page, context }) => {
  await open(page);
  await run(page, "array", "search", "15");
  const light = await page.evaluate(() => {
    const node = document.querySelector("#structure-visual .is-hit");
    const style = getComputedStyle(node);
    return { color: style.color, background: style.backgroundColor };
  });

  await page.evaluate(() => document.body.classList.add("dark-mode"));
  // Node colours transition, so the computed value only settles after the animation.
  await page.waitForTimeout(400);
  const dark = await page.evaluate(() => {
    const node = document.querySelector("#structure-visual .is-hit");
    const style = getComputedStyle(node);
    return { color: style.color, background: style.backgroundColor };
  });

  // rgb(12, 34, 56) or, for a mixed colour, color(srgb 0.1 0.2 0.3).
  const luminance = (text) => {
    const [r, g, b] = text.match(/[\d.]+/g).map((part) => Number(part) / (text.startsWith("color") ? 1 : 255));
    return 0.299 * r + 0.587 * g + 0.114 * b;
  };
  // Light theme: dark ink on a light fill. Dark theme: the other way round.
  expect(luminance(light.color)).toBeLessThan(luminance(light.background));
  expect(luminance(dark.color)).toBeGreaterThan(luminance(dark.background));
});

test("a failed search does not end on a success-coloured node", async ({ page }) => {
  await open(page);
  await run(page, "bst", "search", "65");
  const marks = await page.evaluate(() => ({
    miss: document.querySelectorAll("#structure-visual .animation-miss").length,
    hit: document.querySelectorAll("#structure-visual .animation-result").length,
  }));
  expect(marks.miss).toBe(1);
  expect(marks.hit).toBe(0);

  await run(page, "bst", "search", "60");
  const found = await page.evaluate(() => ({
    miss: document.querySelectorAll("#structure-visual .animation-miss").length,
    hit: document.querySelectorAll("#structure-visual .animation-result").length,
  }));
  expect(found.hit).toBe(1);
  expect(found.miss).toBe(0);
});

test.describe("disjoint set (Union-Find)", () => {
  async function openDsu(page, query) {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route(/google|googlesyndication/, (route) => route.abort());
    await page.goto(`${tool}?structure=dsu&speed=60&${query}`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.DisjointSetLab && document.querySelector(".dsu-view"));
    return errors;
  }

  const snapshot = (page) => page.evaluate(() => window.DisjointSetLab.snapshot());
  const step = (page) => page.evaluate(() => window.DisjointSetLab.step());
  const row = (page, name) => page.$$eval(`.dsu-array [data-row="${name}"]`, (cells) => cells.map((cell) => cell.textContent.trim()));
  const view = (page) => page.locator(".dsu-view");

  async function nextItem(page, cursor) {
    await page.click('[data-dsu="next"]');
    await expect(view(page)).toHaveAttribute("data-cursor", String(cursor));
    await expect(view(page)).not.toHaveAttribute("data-state", "running");
  }

  test("Redundant Connection: components 5, 4, 3, 2, the parent array, and 1-4 as the answer", async ({ page }) => {
    const errors = await openDsu(page, "preset=redundant");
    await expect(view(page)).toHaveAttribute("data-state", "idle");
    await expect(view(page)).toHaveAttribute("data-components", "5");
    expect(await row(page, "parent")).toEqual(["1", "2", "3", "4", "5"]);
    await expect(page.locator(".dsu-queue li")).toHaveText([/^1-2/, /^2-3/, /^3-4/, /^1-4/, /^1-5/]);

    for (const [cursor, components] of [[1, "4"], [2, "3"], [3, "2"]]) {
      await nextItem(page, cursor);
      await expect(view(page)).toHaveAttribute("data-components", components);
      await expect(page.locator("#dsu-components")).toHaveText(components);
    }
    // Union by size with equal sizes keeps a's root, and 1's group is the larger one after that.
    expect(await row(page, "parent")).toEqual(["1", "1", "1", "1", "5"]);
    expect(await row(page, "size")).toEqual(["4", "1", "1", "1", "1"]);
    await expect(page.locator(".dsu-queue li.is-merged")).toHaveCount(3);

    await nextItem(page, 4);
    await expect(view(page)).toHaveAttribute("data-components", "2");
    await expect(view(page)).toHaveAttribute("data-answer", "1-4");
    await expect(view(page)).toHaveAttribute("data-frame", "redundant");
    await expect(page.locator(".dsu-queue li.is-answer")).toHaveText(/1-4\s*answer/i);
    await expect(page.locator('.dsu-wire.is-redundant.is-answer[data-edge="1-4"]')).toHaveCount(1);
    await expect(page.locator(".dsu-edge-label.is-answer")).toHaveText(/answer/i);
    await expect(page.locator("#result-value")).toHaveText("False");
    expect(await row(page, "parent")).toEqual(["1", "1", "1", "1", "5"]);

    await nextItem(page, 5);
    await expect(view(page)).toHaveAttribute("data-state", "done");
    await expect(view(page)).toHaveAttribute("data-components", "1");
    await expect(view(page)).toHaveAttribute("data-answer", "1-4");
    expect(await row(page, "parent")).toEqual(["1", "1", "1", "1", "1"]);
    await expect(page.locator('[data-dsu="next"]')).toBeDisabled();
    expect(errors).toEqual([]);
  });

  test("on 1-4 both finds reach root 1 before union returns False", async ({ page }) => {
    await openDsu(page, "preset=redundant&run=3");
    const frames = [];
    for (let k = 0; k < 4; k++) frames.push((await step(page)).frame);
    expect(frames.map((frame) => frame.type)).toEqual(["find-root", "find-walk", "find-root", "redundant"]);
    expect(frames.map((frame) => frame.op)).toEqual(Array(4).fill("union(1, 4)"));
    expect(frames[0].root).toBe("1");
    expect(frames[1].path).toEqual(["4"]);
    expect(frames[2].path).toEqual(["4", "1"]);
    expect(frames[2].root).toBe("1");
    expect(frames[3].redundant).toEqual(["1", "4"]);
    const done = await snapshot(page);
    expect(done.answer).toBe("1-4");
    expect(done.queue.map((item) => item.status)).toEqual(["merged", "merged", "merged", "answer", "pending"]);
    expect(done.components).toBe(2);
  });

  test("find(5) on the tall tree walks to the root, then path compression re-points the whole path", async ({ page }) => {
    await openDsu(page, "preset=tall");
    expect((await snapshot(page)).parent).toEqual(["1", "1", "2", "3", "4", "6", "6"]);
    const frames = [];
    for (let k = 0; k < 9; k++) frames.push(await step(page));
    expect(frames.map((s) => s.frame.type)).toEqual([
      "find-walk", "find-walk", "find-walk", "find-walk", "find-root",
      "compress", "compress", "compress", "compressed",
    ]);
    expect(frames[4].frame.path).toEqual(["5", "4", "3", "2", "1"]);
    // The recursive find unwinds from the node nearest the root: 3, then 4, then 5 (2 already points at 1).
    expect(frames.slice(5, 8).map((s) => s.frame.repointed)).toEqual([["3"], ["3", "4"], ["3", "4", "5"]]);
    expect(frames[5].parent).toEqual(["1", "1", "1", "3", "4", "6", "6"]);
    expect(frames[6].parent).toEqual(["1", "1", "1", "1", "4", "6", "6"]);
    expect(frames[7].parent).toEqual(["1", "1", "1", "1", "1", "6", "6"]);
    expect(frames[8].frame.caption).toBe("Path compressed: 3, 4 and 5 now point straight at 1");
    expect(await row(page, "parent")).toEqual(["1", "1", "1", "1", "1", "6", "6"]);
    await expect(page.locator(".dsu-queue li").first()).toHaveText(/find\(5\)\s*root 1/i);

    // The same find through the page's own controls.
    await openDsu(page, "preset=tall");
    await page.click('[data-operation="search"]');
    await page.fill("#value-input", "5");
    await page.click("#execute-operation");
    await expect(page.locator("#animation-status")).toHaveText("Find complete");
    await expect(page.locator("#result-title")).toHaveText("find(5) = 1");
    await expect(page.locator("#result-detail")).toHaveText("Path compression re-pointed 3, 4 and 5 straight at 1.");
    expect(await row(page, "parent")).toEqual(["1", "1", "1", "1", "1", "6", "6"]);
  });

  test("a compression frame draws the new pointer and the old one it replaces", async ({ page }) => {
    await openDsu(page, "preset=tall&step=7");
    await expect(view(page)).toHaveAttribute("data-frame", "compress");
    await expect(page.locator('.dsu-wire.is-repointed.is-fresh[data-edge="4-1"]')).toHaveCount(1);
    await expect(page.locator('.dsu-wire.is-repointed[data-edge="3-1"]')).toHaveCount(1);
    await expect(page.locator(".dsu-wire.is-ghost")).toHaveCount(1);
    await expect(page.locator('.dsu-array [data-row="parent"].is-written')).toHaveText(["1"]);
  });

  test("union by size keeps the larger root, whichever argument it came from", async ({ page }) => {
    await openDsu(page, "preset=tall&run=1");
    for (let k = 0; k < 4; k++) await step(page);
    const compare = await step(page);
    expect(compare.frame.type).toBe("compare");
    expect(compare.frame.op).toBe("union(7, 5)");
    // ra, rb = find(7), find(5) = 6, 1; size[6] = 2 < size[1] = 5, so they swap.
    expect(compare.frame.compare).toEqual(["1", "6"]);
    expect(compare.frame.caption).toContain("swap");
    await expect(page.locator(".dsu-size.is-hot")).toHaveText([/size 5/, /size 2/]);
    const link = await step(page);
    expect(link.frame.type).toBe("link");
    expect(link.frame.link).toEqual(["6", "1"]);
    expect(link.parent).toEqual(["1", "1", "1", "1", "1", "1", "6"]);
    expect(link.size[0]).toBe(7);
    expect(link.roots).toEqual(["1"]);
    expect(link.components).toBe(1);
    expect(link.state).toBe("done");

    // Typed into the controls on five singletons: union(1, 2) ties, so 1 stays the root;
    // union(3, 1) puts the single 3 under 1, although 3 is the first argument.
    await openDsu(page, "preset=singletons");
    for (const [a, b] of [["1", "2"], ["3", "1"]]) {
      await page.click('[data-operation="add"]');
      await page.fill("#value-input", a);
      await page.fill("#secondary-input", b);
      await page.click("#execute-operation");
      await expect(view(page)).toHaveAttribute("data-state", "done");
    }
    const after = await snapshot(page);
    expect(after.parent).toEqual(["1", "1", "1", "4", "5"]);
    expect(after.size[0]).toBe(3);
    expect(after.components).toBe(3);
    await expect(page.locator("#result-title")).toHaveText("union(3, 1): 3 now hangs under 1");

    // A union inside one group returns False and leaves the counter alone.
    await page.fill("#value-input", "2");
    await page.fill("#secondary-input", "3");
    await page.click("#execute-operation");
    await expect(page.locator("#result-value")).toHaveText("False");
    expect((await snapshot(page)).components).toBe(3);
  });

  test("connected, make set and input checks", async ({ page }) => {
    await openDsu(page, "preset=redundant&run=3");
    await page.click('[data-operation="special"]');
    await page.fill("#value-input", "2");
    await page.fill("#secondary-input", "4");
    await page.click("#execute-operation");
    await expect(page.locator("#result-value")).toHaveText("True");
    await page.fill("#secondary-input", "5");
    await page.click("#execute-operation");
    await expect(page.locator("#result-value")).toHaveText("False");

    await page.click('[data-operation="remove"]');
    await page.fill("#value-input", "");
    await page.click("#execute-operation");
    await expect(view(page)).toHaveAttribute("data-components", "3");
    expect((await snapshot(page)).elements).toEqual(["1", "2", "3", "4", "5", "6"]);

    await page.click('[data-operation="add"]');
    await page.fill("#value-input", "9");
    await page.fill("#secondary-input", "1");
    await page.click("#execute-operation");
    await expect(page.locator("#result-banner")).toHaveClass(/is-failure/);
    await expect(page.locator("#result-title")).toHaveText("9 is not an element.");
  });

  test("the URL reproduces the filmed frames", async ({ page }) => {
    const errors = await openDsu(page, "preset=redundant&run=3&step=4");
    await expect(view(page)).toHaveAttribute("data-frame", "redundant");
    await expect(view(page)).toHaveAttribute("data-state", "paused");
    await expect(page.locator(".dsu-caption")).toHaveText(/find\(1\) = find\(4\) = 1: already connected, union returns False/);

    await openDsu(page, "preset=redundant&play=3");
    await expect(view(page)).toHaveAttribute("data-cursor", "3");
    await expect(view(page)).toHaveAttribute("data-state", "paused");
    await expect(view(page)).toHaveAttribute("data-components", "2");

    await openDsu(page, "preset=redundant&run=all");
    await expect(view(page)).toHaveAttribute("data-state", "done");
    await expect(page.locator("#structure-select")).toHaveValue("disjointSet");
    await expect(page.locator("#animation-speed")).toHaveValue("60");
    expect(errors).toEqual([]);
  });
});

test.describe("one step at a time", () => {
  const current = (page) => page.locator("#step-list .is-current");
  const caption = (page) => page.locator("#comparison-bubble");
  const cells = (page) => page.locator("#structure-visual .selectable > span:not(.type-badge)").allTextContents();
  const done = (page) => expect(page.locator("#animation-status")).toHaveText(/complete/, { timeout: 10_000 });

  test("the lab opens with a search that plays once and ends with its result", async ({ page }) => {
    await page.goto(`${tool}?speed=250`);
    await expect(page.locator("#result-banner")).toHaveClass(/is-running/);
    await done(page);
    await expect(page.locator("#result-title")).toHaveText("Found 15");
    await expect(page.locator("#step-list li")).toHaveCount(5);
    await expect(current(page)).toHaveText("Slot 4: 15 is the value. Stop here.");
    await expect(caption(page)).toHaveText("Slot 4: 15 is the value. Stop here.");
    await expect(page.locator("#replay-animation")).toHaveText("Replay");
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });

  test("who prefers less motion gets the result at once, and can still step back", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(tool);
    await expect(page.locator("#result-title")).toHaveText("Found 15", { timeout: 500 });
    await page.click("#step-back");
    await expect(current(page)).toHaveText("Slot 3: 3 is not 15.");
    await page.selectOption("#structure-select", "disjointSet");
    await expect(page.locator(".dsu-view")).toHaveAttribute("data-state", "done", { timeout: 500 });
  });

  test("an address that asks for a certain moment does not start playing", async ({ page }) => {
    await page.goto(`${tool}?structure=bst&op=add&a=65`);
    await page.waitForTimeout(300);
    await expect(page.locator("#result-banner")).toHaveClass(/is-idle/);
    await expect(page.locator("#result-title")).toHaveText("Press Run insert.");
    await expect(page.locator("#value-input")).toHaveValue("65");
  });

  test("back, forward, the list and the arrow keys all show the data of that step", async ({ page }) => {
    await open(page);
    await run(page, "array", "remove", "19");
    expect(await cells(page)).toEqual(["12", "7", "3", "15", "8"]);
    await page.click("#step-back");
    expect(await cells(page)).toEqual(["12", "7", "19", "3", "15", "8"]);
    await expect(page.locator("#structure-visual .is-gone")).toHaveText("19");
    await expect(page.locator("#result-state")).toHaveText("Step 3 of 4");
    await page.keyboard.press("ArrowLeft");
    await expect(current(page)).toHaveText("Slot 1: 7 is not 19.");
    await page.keyboard.press("ArrowRight");
    await expect(current(page)).toHaveText("Slot 2: 19 is the value.");
    await page.locator("#step-list button").first().click();
    await expect(page.locator("#structure-visual .animation-focus")).toHaveText("12");
    await expect(page.locator("#step-back")).toHaveAttribute("aria-disabled", "true");
    await page.locator("#step-list button").last().click();
    await expect(page.locator("#result-title")).toHaveText("Removed 19");
    // In a field the arrow keys move the cursor and nothing else.
    await page.focus("#value-input");
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("#result-title")).toHaveText("Removed 19");
  });

  test("a run that is interrupted, or looked at halfway, still counts", async ({ page }) => {
    await page.goto(`${tool}?structure=stack&speed=5000`);
    await page.click('[data-operation="add"]');
    await page.fill("#value-input", "one");
    await page.click("#execute-operation");
    await page.fill("#value-input", "two");
    await page.click("#execute-operation");
    await page.click("#step-forward");
    expect(await cells(page)).toEqual(["main", "parse", "eval", "return", "one", "two"]);
    await page.click("#step-back");
    await page.click('[data-operation="remove"]');
    await page.click("#execute-operation");
    await expect(page.locator("#structure-visual .is-gone")).toHaveText("two");
    await expect(page.locator("#trace-list li").first()).toHaveText("Pushed two.");
  });

  test("play can be paused and goes on from the same step", async ({ page }) => {
    await page.goto(`${tool}?structure=heap&speed=300`);
    await expect(page.locator("#result-state")).toHaveText("Step 2 of 5");
    await page.click("#replay-animation");
    await expect(page.locator("#replay-animation")).toHaveText("Play");
    const at = await page.locator("#result-state").textContent();
    await page.waitForTimeout(700);
    await expect(page.locator("#result-state")).toHaveText(at);
    await page.click("#replay-animation");
    await done(page);
    await page.click("#replay-animation");
    await expect(page.locator("#result-state")).toHaveText("Step 1 of 5");
  });

  test("the Disjoint Set steps back and forward through its frames too", async ({ page }) => {
    await page.goto(`${tool}?structure=dsu&preset=redundant&run=3`);
    const snapshot = () => page.evaluate(() => window.DisjointSetLab.snapshot());
    const frames = [];
    for (let k = 0; k < 4; k += 1) {
      await page.click("#step-forward");
      frames.push(await snapshot());
    }
    expect(frames.at(-1).answer).toBe("1-4");
    await expect(current(page)).toHaveText(/already connected, union returns False/);
    for (const wanted of frames.slice(0, 3).reverse()) {
      await page.click("#step-back");
      expect(await snapshot()).toEqual(wanted);
    }
    await page.locator("#step-list button").nth(3).click();
    expect(await snapshot()).toEqual(frames[3]);
    for (let k = 0; k < 40 && await page.locator("#step-back").getAttribute("aria-disabled") === "false"; k += 1) await page.click("#step-back");
    const start = await snapshot();
    expect([start.state, start.components, start.cursor]).toEqual(["idle", 5, 0]);
  });
});

test("Run leaves the page where it is when the drawing is in view, and never hides it under the menu bar", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await open(page);
  await run(page, "bst", "search", "80");
  expect(await page.evaluate(() => scrollY)).toBe(0);
  for (const viewport of [{ width: 1366, height: 520 }, { width: 390, height: 640 }]) {
    await page.setViewportSize(viewport);
    await page.evaluate(() => scrollTo(0, 0));
    await run(page, "bst", "search", "20");
    // The page scrolls smoothly, so wait until it has arrived.
    await expect.poll(() => page.evaluate(() => {
      const stage = document.querySelector("#visual-stage").getBoundingClientRect();
      return Math.min(stage.top - document.querySelector("nav").getBoundingClientRect().bottom, innerHeight - stage.bottom);
    })).toBeGreaterThanOrEqual(-1);
  }
});

test("rare settings are folded away, and a chosen type is checked instead of guessed", async ({ page }) => {
  await open(page);
  await expect(page.locator("#value-type")).toBeHidden();
  await page.click("#lab-options summary");
  await page.selectOption("#value-type", "number");
  await page.click('[data-operation="add"]');
  await page.fill("#value-input", "abc");
  await page.click("#execute-operation");
  await expect(page.locator("#input-error")).toBeVisible();
  await expect(page.locator("#result-title")).toHaveText("abc is not a number.");
  await expect(page.locator("#structure-visual .selectable")).toHaveCount(6);
  await page.fill("#value-input", "007");
  await expect(page.locator("#input-error")).toBeHidden();
  await page.click("#execute-operation");
  await expect(page.locator("#result-title")).toHaveText("Appended 7 in slot 6");
});

test("the type of a value is written under it only when types are mixed", async ({ page }) => {
  await open(page);
  await expect(page.locator(".type-badge")).toHaveCount(0);
  await run(page, "array", "add", "seven");
  await expect(page.locator(".type-badge")).toHaveText(["number", "number", "number", "number", "number", "number", "string"]);
  await page.selectOption("#structure-select", "map");
  await expect(page.locator(".type-badge")).toHaveCount(0);
});

test("an empty structure says so for every operation, and fills again", async ({ page }) => {
  await open(page);
  for (const [key, ...taking] of [["stack", "remove"], ["queue", "remove"], ["heap", "special"]]) {
    await page.selectOption("#structure-select", key);
    await page.click(`[data-operation="${taking[0]}"]`);
    for (let left = await page.locator("#structure-visual .selectable[data-index]").count(); left > 0; left -= 1) await page.click("#execute-operation");
    await page.click("#execute-operation");
    await expect(page.locator("#result-title")).toHaveText(new RegExp("is empty$"));
    await expect(page.locator("#structure-visual .empty-state")).toBeVisible();
    await run(page, key, "add", "5");
  }
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const key of ["array", "linkedList", "deque", "hashTable", "set", "map", "bst", "graph", "trie"]) {
    await page.selectOption("#structure-select", key);
    await page.evaluate((graph) => {
      cancelAnimation();
      state = graph ? { nodes: [], edges: [] } : [];
      setHighlight({});
      render();
    }, key === "graph");
    await expect(page.locator("#structure-visual .empty-state")).toBeVisible();
    for (const operation of ["search", "remove", "special", "add"]) {
      await page.click(`[data-operation="${operation}"]`);
      await page.click("#execute-operation");
      await expect(page.locator("#animation-status")).toHaveText(/complete|Waiting for input/, { timeout: 6000 });
    }
    await expect(page.locator("#structure-visual .selectable").first()).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("a clicked item can be read and changed, but not into a double", async ({ page }) => {
  await open(page);
  await page.selectOption("#structure-select", "heap");
  await expect(page.locator("#edit-value-input")).toBeHidden();
  await page.locator(".tree-node", { hasText: /^12$/ }).click();
  await expect(page.locator("#selected-label")).toHaveText("12 at index 3: parent 7, child 20");
  await page.fill("#edit-value-input", "1");
  await page.click("#update-selected");
  await expect(page.locator(".tree-node").first()).toHaveText("1");
  await page.selectOption("#structure-select", "bst");
  await page.locator(".tree-node", { hasText: /^40$/ }).click();
  await page.fill("#edit-value-input", "50");
  await page.click("#update-selected");
  await expect(page.locator("#edit-error")).toHaveText("50 is already in there.");
  await page.fill("#edit-value-input", "41");
  await page.press("#edit-value-input", "Enter");
  await expect(page.locator(".tree-node", { hasText: /^41$/ })).toHaveCount(1);
  await page.click("#clear-selected");
  await expect(page.locator("#edit-value-input")).toBeHidden();
});

test("on a phone the editor opens under the drawing, with both in view", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await page.locator("#structure-visual .selectable").nth(1).click();
  await expect(page.locator("#update-selected")).toBeInViewport({ ratio: 1 });
  await expect(page.locator("#structure-visual .is-selected")).toBeInViewport({ ratio: 1 });
});

test("opening the options leaves the button that opened them in place", async ({ page }) => {
  await open(page);
  const summary = page.locator("#lab-options summary");
  const before = await summary.boundingBox();
  await summary.click();
  await expect(page.locator("#animation-speed")).toBeVisible();
  expect(await summary.boundingBox()).toEqual(before);
  await summary.click();
  await expect(page.locator("#animation-speed")).toBeHidden();
});

for (const [width, height] of [[390, 844], [820, 1180], [1366, 768], [1920, 1080], [2560, 1440]]) {
  test(`at ${width} px every drawing fits its stage and no text is cut`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    const box = await page.locator("#visual-stage").boundingBox();
    expect(box.y + box.height, "the drawing is on the first screen").toBeLessThanOrEqual(height);
    const keys = await page.evaluate(() => Array.from(document.querySelectorAll("#structure-select option")).map((o) => o.value));
    const cutTexts = () => page.evaluate(() => {
      const visual = document.querySelector("#structure-visual");
      const found = [];
      if (visual.scrollWidth > visual.clientWidth + 1) found.push("the drawing is too wide");
      if (visual.scrollHeight > visual.clientHeight + 1) found.push(`the drawing is too high: ${visual.scrollHeight} in ${visual.clientHeight}`);
      for (const node of document.querySelectorAll(".operation-tab, .execute-action, .transport button, .utility-row button, .field-label, .selectable > span, .result-stats dt, .result-stats dd, .ds-tool select")) {
        if (!node.offsetParent || node.closest("details:not([open])") || getComputedStyle(node).display === "inline") continue;
        if (node.scrollWidth > node.clientWidth + 1) found.push(node.textContent.trim());
      }
      return found;
    });
    for (const key of keys) {
      await page.selectOption("#structure-select", key);
      expect(await cutTexts(), key).toEqual([]);
    }
    await page.selectOption("#structure-select", "map");
    await page.click("#lab-options summary");
    await page.locator("#structure-visual .selectable").first().click();
    expect(await cutTexts(), "with the options and the editor open").toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}
