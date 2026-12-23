const { test, expect } = require("@playwright/test");

// The grid view's first screen, its Python listing and the table that compares the four searches.
const MUD = "?algo=bfs&size=15&density=25&mud=20&seed=82&speed=10";
const canvas = (page) => page.locator("#maze-canvas");
const snapshot = (page) => page.evaluate(() => window.GraphsDebug.snapshot());
const lit = (page) => page.locator("#code .is-current").allTextContents();

async function open(page, query) {
  await page.route(/google|googlesyndication/, (route) => route.abort());
  await page.goto(`/tools/graphs/${query}`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.GraphsDebug && document.getElementById("maze-canvas").dataset.state);
}

function collectErrors(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

const table = (page) => page.locator("#compare-body tr").evaluateAll((rows) => Object.fromEntries(rows.map((row) => [
  row.querySelector("[data-run]").dataset.run,
  [...row.querySelectorAll("td")].map((cell) => cell.textContent),
])));

test.describe("graphs: first screen", () => {
  test("a bare visit opens on BFS, part way through a maze that has a path", async ({ page }) => {
    const errors = collectErrors(page);
    await open(page, "");
    await expect(canvas(page)).toHaveAttribute("data-state", "running");
    await expect(page.locator("#algorithm")).toHaveValue("bfs");
    const first = await snapshot(page);
    expect(first.visited).toBeGreaterThanOrEqual(60);
    await expect.poll(async () => (await snapshot(page)).visited).toBeGreaterThan(first.visited);
    await expect(page.locator(".toast")).toHaveCount(0);

    await page.click("#pause");
    await expect(canvas(page)).toHaveAttribute("data-state", "paused");
    await expect(page.locator("#pause")).toHaveText("Resume");
    expect(errors).toEqual([]);
  });

  test("a click beside it pauses it, a click on the grid starts afresh with that wall", async ({ page }) => {
    await open(page, "");
    await page.locator("h1").click();
    await expect(canvas(page)).toHaveAttribute("data-state", "paused");

    await open(page, "");
    const before = await snapshot(page);
    const box = await canvas(page).boundingBox();
    const cell = box.width / before.size;
    await canvas(page).click({ position: { x: cell * 1.5, y: cell * 0.5 } });
    await expect(canvas(page)).toHaveAttribute("data-state", "idle");
    const after = await snapshot(page);
    expect(after.visited).toBe(0);
    expect(after.walls[0][1]).toBe(before.walls[0][1] === "#" ? "." : "#");
  });

  test("with reduced motion the finished search is there at once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "");
    await expect(canvas(page)).toHaveAttribute("data-state", "done");
    expect((await snapshot(page)).pathLength).toBe(42);
  });

  test("a link with any setting waits for Start", async ({ page }) => {
    for (const query of ["?algo=dfs", "?seed=7", "?size=15&density=25"]) {
      await open(page, query);
      await page.waitForTimeout(300);
      await expect(canvas(page)).toHaveAttribute("data-state", "idle");
    }
  });

  test("for the course recorder the grid stays alone, at the size it was filmed", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.addInitScript(() => { window.__reelDraws = 0; });
    await open(page, "?size=15&density=25&seed=7&algo=bfs");
    await expect(canvas(page)).toHaveAttribute("data-state", "idle");
    await expect(page.locator("#code-panel")).toBeHidden();
    await expect(page.locator("#grid-compare")).toBeHidden();
    expect((await canvas(page).boundingBox()).width).toBeGreaterThanOrEqual(750);
    await open(page, "");
    await expect(canvas(page)).toHaveAttribute("data-state", "idle");
  });
});

test.describe("graphs: Python beside the grid", () => {
  test("the lit lines follow BFS and DFS step by step", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, "?algo=bfs&size=8&density=0&seed=1");
    const [grid, code] = [await page.locator(".grid-container").boundingBox(), await page.locator("#code-panel").boundingBox()];
    expect(code.x).toBeGreaterThanOrEqual(grid.x + grid.width);
    expect(await lit(page)).toEqual(["    queue = deque([start])", "    parent = {start: None}"]);
    await page.click("#step");
    await expect(canvas(page)).toHaveAttribute("data-state", "paused");
    expect(await lit(page)).toEqual([
      "        cell = queue.popleft()", "            if n not in parent:", "                parent[n] = cell", "                queue.append(n)",
    ]);

    // A two-cell dead end below the start: DFS goes in, then pops.
    await page.selectOption("#algorithm", "dfs");
    await page.click("#step");
    expect(await lit(page)).toEqual(["    stack, seen = [start], {start}"]);
    await page.click("#step");
    await expect.poll(() => lit(page)).toContain("            stack.append(new[0])");
    await page.locator("#speed").fill("10");
    await page.click("#start");
    await expect(canvas(page)).toHaveAttribute("data-state", "done", { timeout: 15_000 });
    expect(await lit(page)).toEqual(["        if cell == goal:", "            return stack"]);
  });

  test("DFS lights the pop when it backs out of a dead end, and an unreachable target ends on return None", async ({ page }) => {
    await open(page, "?algo=dfs&size=10&density=30&seed=9&speed=10");
    let popped = false;
    for (let i = 0; i < 200 && !popped; i++) {
      await page.click("#step");
      await page.waitForFunction(() => ["paused", "done"].includes(document.getElementById("maze-canvas").dataset.state));
      const state = await snapshot(page);
      if (state.state === "done") break;
      popped = /pop and backtrack/.test(state.status);
      if (popped) expect(await lit(page)).toEqual(["        else:", "            stack.pop()"]);
    }
    expect(popped).toBe(true);

    await open(page, "?algo=astar&size=5&density=0&seed=1&speed=10");
    const box = await canvas(page).boundingBox();
    const cell = box.width / 5;
    await canvas(page).click({ position: { x: cell * 0.5, y: cell * 1.5 } });
    await canvas(page).click({ position: { x: cell * 1.5, y: cell * 0.5 } });
    await expect(page.locator("#compare-note")).toContainText("can't be reached");
    await page.click("#start");
    await expect(canvas(page)).toHaveAttribute("data-state", "done");
    expect(await lit(page)).toEqual(["    return None"]);
  });

  test("Copy code gives a program with this grid in it", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page, MUD);
    await page.click("#copy-code");
    const text = await page.evaluate(() => navigator.clipboard.readText());
    const state = await snapshot(page);
    const rows = state.walls.map((row, r) => [...row].map((c, k) => (c === "#" ? "#" : state.mud[r][k])).join(""));
    for (const row of rows) expect(text).toContain(`"${row}",`);
    expect(text).toContain("print(bfs(grid, (0, 0), (14, 14)))");
  });
});

test.describe("graphs: all four on one grid", () => {
  test("the table's numbers are the ones each search reaches on the page", async ({ page }) => {
    const errors = collectErrors(page);
    for (const query of [MUD, "?algo=bfs&size=15&density=25&seed=7&speed=10", "?algo=bfs&size=12&density=20&mud=40&seed=6&speed=10", "?algo=bfs&size=12&density=20&mud=40&seed=5&speed=10"]) {
      await open(page, query);
      await expect(page.locator("#compare-body tr")).toHaveCount(4);
      const numbers = await table(page);
      for (const algo of ["bfs", "dfs", "dijkstra", "astar"]) {
        await page.click(`[data-run="${algo}"]`);
        await expect(canvas(page)).toHaveAttribute("data-algorithm", algo);
        await expect(canvas(page)).toHaveAttribute("data-state", "done", { timeout: 20_000 });
        const run = await snapshot(page);
        const reached = [run.visited, ...(run.path.length ? [run.pathLength, run.pathCost] : ["no path", "no path"])];
        expect(reached.map(String), `${algo} on ${query}`).toEqual(numbers[algo]);
      }
    }
    expect(errors).toEqual([]);
  });

  test("on the course's mud grid it says BFS pays 56 and Dijkstra 36", async ({ page }) => {
    await open(page, MUD);
    await expect(page.locator("#compare-note")).toContainText("BFS takes the fewest steps (28) but walks through mud and pays 56. Dijkstra and A* take 36 steps and pay only 36.");
    await expect(page.locator("#grid-compare")).toContainText("No promise: it returns the first path it runs into.");
    await expect(page.locator("#compare-mud")).toBeHidden();
  });

  test("it follows walls, mud and new mazes, and New maze always has a way through", async ({ page }) => {
    await open(page, "?algo=bfs&size=20&density=30&seed=470");
    const first = await table(page);
    expect(first.bfs[1]).toBe("42");
    await page.click("#compare-mud");
    await expect(page.locator("#mud-density-value")).toHaveText("20%");
    await expect.poll(async () => (await table(page)).dfs[2]).not.toBe(first.dfs[2]);
    for (let i = 0; i < 5; i++) {
      await page.click("#new-maze");
      await expect(page.locator("#compare-note")).not.toContainText("can't be reached");
    }
  });

  test("modes without a listing or a target hide both", async ({ page }) => {
    await open(page, "?algo=islands&seed=3");
    await expect(page.locator("#code-panel")).toBeHidden();
    await expect(page.locator("#grid-compare")).toBeHidden();
    await page.selectOption("#algorithm", "dijkstra");
    await expect(page.locator("#code-panel")).toBeVisible();
    await expect(page.locator("#grid-compare")).toBeVisible();
    await page.locator('label:has(input[name="graph-view"][value="network"])').click();
    await expect(page.locator("#code-panel")).toBeHidden();
    await expect(page.locator("#grid-compare")).toBeHidden();
    await expect(page.locator("#network-container")).toBeVisible();
  });
});

test("graphs on a phone: picker, player and grid come first and nothing overflows", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "");
  const seen = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    tableOverflow: document.getElementById("grid-compare").scrollWidth - document.getElementById("grid-compare").clientWidth,
    grid: document.getElementById("maze-canvas").getBoundingClientRect(),
    settings: document.querySelector(".options-sidebar").getBoundingClientRect().top,
  }));
  expect(seen.overflow).toBeLessThanOrEqual(0);
  expect(seen.tableOverflow).toBeLessThanOrEqual(0);
  expect(seen.grid.top).toBeLessThan(700);
  expect(seen.grid.width).toBeGreaterThan(320);
  expect(seen.settings).toBeGreaterThan(seen.grid.top);
});

// ------------------------------------------------------------- "Test yourself"

const quiz = (page) => page.evaluate(() => window.GraphsDebug.quiz());
const waits = (page) => expect.poll(async () => (await quiz(page))?.state, { timeout: 8000 }).toBe("ask");

async function clickCell(page, [r, c]) {
  const { size } = await snapshot(page);
  const box = await canvas(page).boundingBox();
  const cell = box.width / size;
  await canvas(page).click({ position: { x: cell * (c + 0.5), y: cell * (r + 0.5) } });
}

const isIn = (list, cell) => list.some((other) => other[0] === cell[0] && other[1] === cell[1]);

test.describe("graphs: test yourself", () => {
  test("the questions follow the very order the animated searches visit cells in", async ({ page }) => {
    test.setTimeout(90_000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const query of ["size=12&density=20&mud=40&seed=6", "size=15&density=25&mud=20&seed=82", "size=14&density=30&seed=9", "size=10&density=15&seed=3&start=4,5&end=9,0"]) {
      for (const algo of ["bfs", "dfs", "dijkstra", "astar"]) {
        await open(page, `?algo=${algo}&${query}&speed=10`);
        await page.click("#start");
        await expect(canvas(page)).toHaveAttribute("data-state", "done", { timeout: 20_000 });
        const run = await snapshot(page);
        const recorded = await page.evaluate((x) => window.GridSearch.record(x.algorithm, x).map((step) => step.cell), run);
        expect(recorded, `${algo} on ${query}`).toEqual(run.order);
      }
    }
  });

  test("right, tied, wrong and impossible cells, and the score at the end", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const errors = collectErrors(page);
    let tied = 0;
    for (const algo of ["bfs", "dfs", "dijkstra", "astar"]) {
      await open(page, `?algo=${algo}&size=15&density=25&mud=20&seed=82`);
      await page.click("#grid-test");
      await waits(page);
      await expect(page.locator("#start")).toBeDisabled();
      expect(page.url()).toContain("quiz=1");
      const { total } = await quiz(page);
      expect(total).toBeGreaterThanOrEqual(5);
      expect(total).toBeLessThanOrEqual(7);
      for (let i = 0; i < total; i++) {
        await waits(page);
        const q = await quiz(page);
        const behind = q.waiting.find((cell) => !isIn(q.accepted, cell));
        if (i === 0) {
          // A wall and the start can't be the answer, so they cost nothing.
          const { walls } = await snapshot(page);
          const wall = walls.flatMap((row, r) => [...row].map((x, c) => [r, c, x])).find((x) => x[2] === "#");
          await clickCell(page, wall.slice(0, 2));
          await expect(page.locator("#grid-ask-result")).toContainText("is a wall");
          await clickCell(page, [0, 0]);
          await expect(page.locator("#grid-ask-result")).toContainText("already visited");
          expect((await quiz(page)).state).toBe("ask");
          await clickCell(page, behind);
          await expect(page.locator("#grid-ask-result")).toContainText(`Not quite. ${algo === "dfs" ? "" : `(${behind.join(", ")})`}`);
          await expect(page.locator("#grid-ask-score")).toHaveText("0 of 1 right");
        } else {
          // Of tied cells take the last one, which often is not the one this run goes on with.
          await clickCell(page, q.accepted[q.accepted.length - 1]);
          await expect(page.locator("#grid-ask-result")).toContainText("Right.");
          if (q.accepted.length > 1) {
            tied += 1;
            await expect(page.locator("#grid-ask-result")).toContainText("can go first. This run takes");
          }
        }
        await page.click("#grid-ask-next");
      }
      await expect(page.locator("#grid-ask-prompt")).toHaveText(`You got ${total - 1} of ${total} right.`);
      expect((await snapshot(page)).pathLength).toBeGreaterThan(0);
      await page.locator("#grid-ask-missed button").click();
      await expect(page.locator("#grid-ask-result")).toContainText("Question 1:");
      // Start works again and closes the test.
      await page.click("#start");
      await expect(page.locator("#grid-ask")).toBeHidden();
      await expect(canvas(page)).toHaveAttribute("data-state", "running");
    }
    expect(tied).toBeGreaterThan(3);
    expect(errors).toEqual([]);
  });

  test("with the keyboard alone: arrows move, Enter picks, and the cell is read out", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "?algo=dijkstra&size=8&density=20&mud=20&seed=5&quiz=1");
    const { total } = await quiz(page);
    for (let i = 0; i < total; i++) {
      await waits(page);
      await expect(canvas(page)).toBeFocused();
      const [r, c] = (await quiz(page)).accepted[0];
      // To the corner first, then to the cell, so the way there is known.
      for (let k = 0; k < 7; k++) await page.keyboard.press("ArrowUp");
      for (let k = 0; k < 7; k++) await page.keyboard.press("ArrowLeft");
      for (let k = 0; k < r; k++) await page.keyboard.press("ArrowDown");
      for (let k = 0; k < c; k++) await page.keyboard.press("ArrowRight");
      await expect(page.locator("#grid-ask-cell")).toContainText(`(${r}, ${c})`);
      await expect(page.locator("#grid-ask-cell")).toContainText("in the queue");
      await page.keyboard.press(i % 2 ? "Space" : "Enter");
      await expect(page.locator("#grid-ask-next")).toBeFocused();
      await page.keyboard.press("Enter");
    }
    expect(await quiz(page)).toMatchObject({ state: "over", right: total });
  });

  test("it can be left at any time and follows the algorithm and the grid", async ({ page }) => {
    await open(page, "?algo=bfs&size=15&density=25&seed=7");
    await page.click("#grid-test");
    await waits(page);
    const first = (await quiz(page)).step;
    await page.click("#grid-ask-show");
    await expect(page.locator("#grid-ask-result")).toContainText("It is (");
    await page.click("#grid-ask-next");
    await waits(page);
    expect((await quiz(page)).step).toBeGreaterThan(first);

    await page.selectOption("#algorithm", "dfs");
    await waits(page);
    await expect(page.locator("#grid-ask-prompt")).toHaveText("Which cell does DFS visit next?");
    await page.click("#new-maze");
    await waits(page);
    expect((await quiz(page)).at).toBe(0);
    await page.click("#grid-ask-leave");
    await expect(page.locator("#grid-ask")).toBeHidden();
    await expect(canvas(page)).toHaveAttribute("data-state", "idle");
    await expect(page.locator("#grid-test")).toBeFocused();
    expect(page.url()).not.toContain("quiz=1");

    await page.click("#grid-test");
    await waits(page);
    await page.selectOption("#algorithm", "islands");
    await expect(page.locator("#grid-ask")).toBeHidden();
    await expect(page.locator("#grid-test")).toBeHidden();
  });

  test("a grid with nothing to ask about says so", async ({ page }) => {
    await open(page, "?algo=bfs&size=5&density=0&seed=1&cells=0,1w;1,0w");
    await page.click("#grid-test");
    await expect(page.locator(".toast")).toContainText("nothing to ask about");
    await expect(page.locator("#grid-ask")).toBeHidden();
    await expect(page.locator("#start")).toBeEnabled();
  });

  test("the course recorder never sees it", async ({ page }) => {
    await page.addInitScript(() => { window.__reelDraws = 0; });
    await open(page, "?algo=bfs&size=15&density=25&seed=7&quiz=1");
    await expect(page.locator("#grid-test")).toBeHidden();
    await expect(page.locator("#grid-ask")).toBeHidden();
    await expect(page.locator(".share-box")).toHaveCount(0);
    await expect(canvas(page)).toHaveAttribute("data-state", "idle");
  });
});

test.describe("graphs: test yourself on a phone", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 640 } });

  test("cells are big enough to hit, nothing overflows, and the drawn grid comes back", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "?algo=bfs&size=20&density=30&seed=470&cells=0,1w;5,5w");
    const own = (await snapshot(page)).walls;
    for (const algo of ["bfs", "dfs", "dijkstra", "astar"]) {
      await page.selectOption("#algorithm", algo);
      if (algo === "bfs") await page.tap("#grid-test");
      await waits(page);
      const { size } = await snapshot(page);
      const box = await canvas(page).boundingBox();
      expect(box.width / size).toBeGreaterThanOrEqual(28);
      const wide = await page.evaluate(() => {
        const ask = document.getElementById("grid-ask");
        return [document.documentElement.scrollWidth - window.innerWidth, ask.scrollWidth - ask.clientWidth];
      });
      expect(wide).toEqual([0, 0]);
      const q = await quiz(page);
      const [r, c] = q.waiting.find((cell) => !isIn(q.accepted, cell));
      await canvas(page).tap({ position: { x: box.width / size * (c + 0.5), y: box.height / size * (r + 0.5) } });
      await expect(page.locator("#grid-ask-result")).toContainText("Not quite.");
    }
    await page.tap("#grid-ask-leave");
    expect((await snapshot(page)).walls).toEqual(own);
    await expect(page.locator("#grid-size")).toHaveValue("20");
  });
});

// ------------------------------------------------------------- links, embeds and the bugs found with them

test.describe("graphs: in class", () => {
  test("the link carries the grid with the walls and mud drawn on it", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page, "?algo=bfs&size=10&density=20&seed=4");
    await clickCell(page, [5, 5]);
    await clickCell(page, [6, 6]);
    await page.locator("#click-mode-card label", { hasText: "Mud" }).click();
    await clickCell(page, [2, 7]);
    const drawn = await snapshot(page);
    await page.locator(".share-box").getByRole("button", { name: "Copy link" }).click();
    await expect(page.locator(".share-status")).toHaveText("Link copied.");
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toContain("https://adamdjellouli.com/tools/graphs/?algo=bfs&size=10&density=20&seed=4&cells=");
    // The address bar holds the same, and so does the frame.
    expect(new URL(page.url()).search).toBe(new URL(link).search);
    await page.click("text=Copy embed code");
    const code = await page.evaluate(() => navigator.clipboard.readText());
    expect(code).toContain(`<iframe src="${link.replace("?", "?embed=1&").replace(/&/g, "&amp;")}" title="Graph Algorithm Visualization"`);

    await open(page, new URL(link).search);
    const again = await snapshot(page);
    expect([again.walls, again.mud]).toEqual([drawn.walls, drawn.mud]);
  });

  test("?embed=1 shows the grid alone, without ads, with a way to the full page", async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 600 });
    await page.route(/googlesyndication/, (route) => route.fulfill({ contentType: "text/javascript", body: "window.__ad = true" }));
    await page.goto("/tools/graphs/?embed=1&algo=dijkstra&size=12&density=25&mud=20&seed=8", { waitUntil: "load" });
    expect(await page.evaluate(() => window.__ad)).toBeUndefined();
    for (const hidden of ["nav", "footer", ".breadcrumbs", ".help-box", ".explanation-section"]) await expect(page.locator(hidden).first()).toBeHidden();
    await expect(page.locator(".share-box")).toHaveCount(0);
    await expect(canvas(page)).toBeVisible();
    await expect(page.locator("link[rel=canonical]")).toHaveAttribute("href", "https://adamdjellouli.com/tools/graphs/");
    const full = page.getByRole("link", { name: "Open the full page: Graph Algorithm Visualization" });
    await page.selectOption("#algorithm", "astar");
    await full.focus();
    await expect(full).toHaveAttribute("href", "https://adamdjellouli.com/tools/graphs/?algo=astar&size=12&density=25&mud=20&seed=8");
    expect(page.url()).toContain("embed=1");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

    // The network view gives its own link, with the step.
    await page.goto("/tools/graphs/?embed=1&mode=network&preset=triangle", { waitUntil: "load" });
    await page.click("#step");
    await full.focus();
    await expect(full).toHaveAttribute("href", "https://adamdjellouli.com/tools/graphs/?mode=network&preset=triangle&algo=bipartite&steps=1");
  });
});

test.describe("graphs: changes to a grid", () => {
  test("Add mud keeps the walls drawn by hand", async ({ page }) => {
    await open(page, "?algo=bfs&size=12&density=20&seed=6");
    for (const cell of [[6, 5], [6, 6], [6, 7]]) await clickCell(page, cell);
    const { walls } = await snapshot(page);
    await page.click("#compare-mud");
    const after = await snapshot(page);
    expect(after.walls).toEqual(walls);
    expect(after.mud.join("")).toContain("~");
  });

  test("a new wall clears the old search, during a run and after it", async ({ page }) => {
    await open(page, "?algo=bfs&size=10&density=0&seed=1&speed=10");
    await page.click("#start");
    await expect(canvas(page)).toHaveAttribute("data-state", "done", { timeout: 15_000 });
    const { path } = await snapshot(page);
    await clickCell(page, path[3]);
    await expect(canvas(page)).toHaveAttribute("data-state", "idle");
    expect(await snapshot(page)).toMatchObject({ visited: 0, pathLength: 0 });
    // The start and the target can't be changed, so a click on them clears nothing.
    await page.click("#start");
    await expect(canvas(page)).toHaveAttribute("data-state", "done", { timeout: 15_000 });
    await clickCell(page, [0, 0]);
    await expect(canvas(page)).toHaveAttribute("data-state", "done");
    await page.locator("#speed").fill("1");
    await page.click("#start");
    await clickCell(page, [5, 5]);
    await expect(canvas(page)).toHaveAttribute("data-state", "idle");
  });

  test("Space on a button reached with Tab presses that button; after a mouse click it pauses", async ({ page }) => {
    await open(page, "?algo=bfs&size=15&density=25&seed=7&speed=1");
    await page.focus("#pause");
    await page.keyboard.press("Tab");
    await expect(page.locator("#step")).toBeFocused();
    await page.keyboard.press("Space");
    await expect(canvas(page)).toHaveAttribute("data-state", "paused");
    expect((await snapshot(page)).visited).toBe(1);
    await page.click("#start");
    await expect(canvas(page)).toHaveAttribute("data-state", "running");
    await page.keyboard.press("Space");
    await expect(page.locator("#pause")).toHaveText("Resume");
  });

  test("a size out of range is corrected when the field is left", async ({ page }) => {
    await open(page, "?algo=bfs&size=15&density=25&seed=7");
    await page.locator("#grid-size").fill("99");
    await page.locator("#grid-size").blur();
    await expect(page.locator("#grid-size")).toHaveValue("50");
    expect((await snapshot(page)).size).toBe(50);
  });

  test("a grid search waits while the network view is open", async ({ page }) => {
    await open(page, "?algo=bfs&size=15&density=10&seed=7&speed=3");
    await page.click("#start");
    await page.locator('label:has(input[name="graph-view"][value="network"])').click();
    const status = await page.locator("#search-status").textContent();
    const { visited } = await snapshot(page);
    await page.waitForTimeout(600);
    await expect(page.locator("#search-status")).toHaveText(status);
    expect((await snapshot(page)).visited - visited).toBeLessThanOrEqual(1);
    await page.locator('label:has(input[name="graph-view"][value="grid"])').click();
    await expect(page.locator("#pause")).toHaveText("Resume");
    expect(page.url()).toContain("algo=bfs");
  });
});

test.describe("graphs: your own network", () => {
  const network = (page) => page.evaluate(() => window.GraphsDebug.network.state());

  test("a link with only edges opens that graph with an algorithm that fits it", async ({ page }) => {
    for (const [edges, algo] of [["a-b,b-c,c-a", "bipartite"], ["a>b,b>c", "kahn"], ["a-b:3,b-c:2,a-c:9", "kruskal"], ["a>b:3,b>c:2", "dijkstra"]]) {
      await open(page, `?edges=${edges}`);
      await page.waitForFunction(() => window.GraphsDebug.network);
      expect(await network(page), edges).toMatchObject({ mode: "network", preset: "custom", algo });
    }
  });

  test("an algorithm that needs arrows keeps your graph, and nodes without edges stay in the link", async ({ page }) => {
    await open(page, "?mode=network&edges=a-b,b-c,z&algo=bipartite");
    await page.waitForFunction(() => window.GraphsDebug.network);
    expect((await network(page)).nodes.map((node) => node.label)).toEqual(["a", "b", "c", "z"]);
    await page.selectOption("#net-algo", "kahn");
    const state = await network(page);
    expect(state.preset).toBe("custom");
    expect(state.edges.map((e) => e.edge)).toEqual(["a>b", "b>c"]);
    expect(decodeURIComponent(page.url())).toContain("edges=a>b,b>c,z&algo=kahn");
  });
});

