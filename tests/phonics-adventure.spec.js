const { execFileSync } = require("node:child_process");
const path = require("node:path");
const { test, expect } = require("@playwright/test");
const audit = require("./helpers/contrast-audit.js");

const tool = "/tools/learn_to_read/";
const key = "phonicsAdventure.v4";
const save = (page) => page.evaluate((storageKey) => JSON.parse(localStorage.getItem(storageKey)), key);
const exact = (text) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);

// Keep these tests independent of third-party ads, fonts, and analytics.
test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1(?::|\/))/, (route) => route.abort());
});

async function start(page, { muted = true } = {}) {
  await page.goto(tool, { waitUntil: "domcontentloaded" });
  await expect(page.locator(".pa-path-tab")).toHaveCount(3);
  if (muted) await page.locator("#sound-toggle").click();
}
async function unlockAll(page) {
  await page.locator("#grownups summary").click();
  await page.locator("#unlock-all").check();
}
// Every language has its own page, so switching loads one.
async function switchTo(page, language) {
  await page.locator(`.pa-language [data-language="${language}"]`).click();
  await page.waitForURL(`**${tool}${language === "en" ? "" : `${language}/`}`, { waitUntil: "domcontentloaded" });
  await expect(page.locator("#phonics-app")).toHaveAttribute("lang", language);
  await expect(page.locator(".pa-path-tab")).toHaveCount(3);
}
const taskType = (page) => page.locator("#stage").evaluate((stage) => (stage.className.match(/pa-task-(\w+)/) || [])[1]);

// Answers whatever task is on screen correctly, checks it offered real choices, and waits for the next one.
async function solve(page, { fast = false } = {}) {
  const type = await taskType(page);
  const before = await page.locator("#play-progress").getAttribute("aria-valuenow");
  if (type === "build" || type === "order") {
    const target = (await page.locator("#slots").getAttribute("data-target")).split("|");
    for (const piece of target) await page.locator(".pa-tile:not(:disabled)").filter({ hasText: exact(piece) }).first().click();
  } else if (type === "hunt") {
    await expect(page.locator(".pa-hunt-cell")).toHaveCount(8);
    for (const cell of await page.locator(".pa-hunt-cell[data-answer='true']").all()) await cell.click();
  } else if (type === "story") {
    await page.locator("#story-next").click();
  } else {
    await expect(page.locator("#stage [data-option]"), `${type} offers three choices`).toHaveCount(3);
    const options = await page.locator("#stage [data-option]").evaluateAll((nodes) => nodes.map((node) => node.dataset.option));
    expect(new Set(options).size, type).toBe(3);
    await page.locator("#stage [data-answer='true']").first().click();
  }
  if (fast) await page.clock.fastForward(1000);
  await expect(page.locator("#play-progress")).not.toHaveAttribute("aria-valuenow", before, { timeout: 8000 });
  return type;
}
async function playLevel(page, options) {
  const types = [];
  while ((await taskType(page)) !== "reward") types.push(await solve(page, options));
  return types;
}
async function openLevel(page, path, level) {
  await page.locator(`[data-path="${path}"]`).click();
  await page.locator(`[data-level="${level}"]`).click();
  await expect(page.locator("#play")).toBeVisible();
}

test("the letters path starts with capitals, rewards three stars and unlocks the next level", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await start(page);
  await expect(page.locator(".pa-path-tab[aria-selected='true']")).toHaveAttribute("data-path", "letters");
  await expect(page.locator(".pa-node.is-current")).toHaveCount(1);
  await page.locator("#play-next").click();
  await expect(page.locator(".pa-big-letter")).toHaveText("S");
  await expect(page.locator(".pa-letter-option")).toHaveCount(3);
  const types = await playLevel(page);
  expect(types.slice(0, 3)).toEqual(["meet", "meet", "meet"]);
  expect(types).toContain("hunt");
  await expect(page.locator(".pa-stars-big i.is-on")).toHaveCount(3);
  await expect(page.locator(".pa-reward-sticker")).toBeVisible();
  expect((await save(page)).journeys.en.paths.letters).toEqual({ 0: 3 });
  await page.locator("#reward-map").click();
  await expect(page.locator(".pa-node").nth(1)).toHaveClass(/is-current/);
  await expect(page.locator("#sticker-book .pa-sticker.is-won")).toHaveCount(1);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("#play-next-label")).toContainText("Play level 2");
  expect(errors).toEqual([]);
});

test("the sticker book opens with one tap from the map, during a round and after a reward", async ({ page }) => {
  await start(page);
  await page.locator(".pa-header [data-open-stickers]").click();
  await expect(page.locator("#sticker-dialog")).toBeVisible();
  await expect(page.locator(".pa-sticker-group")).toHaveCount(3);
  await page.keyboard.press("Escape");
  await expect(page.locator("#sticker-dialog")).toBeHidden();
  await expect(page.locator(".pa-header [data-open-stickers]")).toBeFocused();
  await page.locator("#play-next").click();
  await page.locator(".pa-play-top [data-open-stickers]").click();
  await expect(page.locator("#sticker-dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#sticker-dialog")).toBeHidden();
  await expect(page.locator("#play")).toBeVisible();
  await playLevel(page);
  await page.locator("#reward-stickers").click();
  await expect(page.locator("#sticker-dialog .pa-sticker.is-won")).toHaveCount(1);
  await expect(page.locator(".pa-header .pa-sticker-count")).toHaveText("1");
  await page.locator("#close-stickers").click();
  await expect(page.locator("#reward-map")).toBeVisible();
});

test("a new letter is shown, named and found on one page, with a glowing hint after two misses", async ({ page }) => {
  await start(page);
  await page.locator("#play-next").click();
  await expect(page.locator("#meet-picture")).toBeVisible();
  const wrong = page.locator(".pa-letter-option[data-answer='false']");
  await wrong.nth(0).click();
  await wrong.nth(1).click();
  await expect(page.locator(".pa-letter-option[data-answer='true']")).toHaveClass(/is-hint/);
  await playLevel(page);
  await expect(page.locator(".pa-stars-big i.is-on")).toHaveCount(2);
  expect((await save(page)).journeys.en.stats.s.w).toBe(1);
});

test("rounds come in a different order each time they are played", async ({ page }) => {
  await page.clock.install();
  await start(page);
  const orders = new Set();
  for (let run = 0; run < 4; run += 1) {
    await page.locator("#play-next").click();
    const order = [];
    while ((await taskType(page)) !== "reward") {
      order.push(`${await taskType(page)}:${await page.locator("#stage").innerText()}`);
      await solve(page, { fast: true });
    }
    orders.add(order.join("|"));
    await page.locator("#reward-map").click();
    await page.evaluate((storageKey) => localStorage.removeItem(storageKey), key);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("#sound-toggle").click();
  }
  expect(orders.size).toBeGreaterThan(1);
});

test("small letters arrive after the capitals and later levels use lowercase", async ({ page }) => {
  await start(page);
  await unlockAll(page);
  await openLevel(page, "letters", 10);
  await expect(page.locator(".pa-big-letter")).toHaveText(/^[A-Z]+$/);
  const options = await page.locator(".pa-letter-option").allTextContents();
  options.forEach((option) => expect(option).toBe(option.toLowerCase()));
  await page.locator("#close-play").click();
  await openLevel(page, "letters", 13);
  await expect(page.locator(".pa-big-letter")).toHaveText("Sh sh");
  await page.locator("#close-play").click();
  await openLevel(page, "words", 0);
  await expect(page.locator("#stage")).toContainText(/[A-Z]/);
  expect(await page.locator("#stage").innerText()).not.toMatch(/[a-z]/);
  await page.locator("#close-play").click();
  await openLevel(page, "stories", 4);
  const tiles = await page.locator(".pa-tile").allTextContents();
  expect(tiles.some((tile) => /[a-z]/.test(tile))).toBe(true);
});

test("word building returns wrong tiles, accepts the keyboard and fills missing letters", async ({ page }) => {
  await start(page);
  await unlockAll(page);
  await openLevel(page, "words", 4);
  const seen = new Set();
  for (let guard = 0; guard < 30 && !(seen.has("build") && seen.has("missing")); guard += 1) {
    const type = await taskType(page);
    if (type === "reward") { await page.locator("#reward-again").click(); continue; }
    const before = await page.locator("#play-progress").getAttribute("aria-valuenow");
    if (type === "build" && !seen.has("build")) {
      seen.add("build");
      const target = (await page.locator("#slots").getAttribute("data-target")).split("|");
      for (const tile of [...target].reverse()) await page.locator(".pa-tile:not(:disabled)").filter({ hasText: exact(tile) }).first().click();
      if (target.join("") !== [...target].reverse().join("")) {
        await expect(page.locator(".pa-slot.is-wrong").first()).toBeVisible();
        await expect(page.locator(".pa-slot:not(.is-filled)").first()).toBeVisible({ timeout: 3000 });
        await page.locator(".pa-slot.is-filled").evaluateAll((slots) => slots.forEach((slot) => slot.click()));
        await page.keyboard.type(target.join("").toLowerCase());
        await expect(page.locator(".pa-slot.is-right")).toHaveCount(target.length);
      }
    } else if (type === "missing" && !seen.has("missing")) {
      seen.add("missing");
      await expect(page.locator("#missing-slot")).toHaveText("");
      await page.locator(".pa-letter-option[data-answer='true']").click();
      await expect(page.locator("#missing-slot")).not.toHaveText("");
    } else {
      await solve(page);
      continue;
    }
    await expect(page.locator("#play-progress")).not.toHaveAttribute("aria-valuenow", before, { timeout: 8000 });
  }
  expect([...seen].sort()).toEqual(["build", "missing"]);
});

test("in capitals, tiles that look the same are interchangeable (MAMA, THE ... THE)", async ({ page }) => {
  await start(page);
  await switchTo(page, "de");
  await unlockAll(page);
  for (let run = 0; run < 3; run += 1) {
    await openLevel(page, "words", 0);
    await playLevel(page);
    await page.locator("#reward-map").click();
  }
});

for (const language of ["en", "de", "ar"]) {
  for (const type of ["build", "order"]) {
    test(`${language} ${type} checks every full answer after repeated mistakes`, async ({ page }) => {
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await start(page);
      await switchTo(page, language);
      await unlockAll(page);
      await openLevel(page, type === "build" ? "words" : "stories", 4);
      while ((await taskType(page)) !== type) await solve(page);
      const before = await page.locator("#play-progress").getAttribute("aria-valuenow");
      const target = (await page.locator("#slots").getAttribute("data-target")).split("|");
      const wrong = [...target];
      const other = wrong.findIndex((piece) => piece !== wrong[0]);
      expect(other).toBeGreaterThan(0);
      [wrong[0], wrong[other]] = [wrong[other], wrong[0]];
      const clear = async () => {
        while (await page.locator(".pa-slot.is-filled").count()) await page.locator(".pa-slot.is-filled").first().click();
      };
      const fill = async (pieces) => {
        for (const piece of pieces) await page.locator(".pa-tile:not(:disabled)").filter({ hasText: exact(piece) }).first().click();
      };
      // A correct answer after two misses used to crash in the hint lookup before being checked.
      for (let attempt = 0; attempt < 3; attempt += 1) {
        await clear();
        await fill(wrong);
        await expect(page.locator(".pa-slot.is-wrong").first()).toBeVisible();
        await expect(page.locator(".pa-slot:not(.is-filled)")).toHaveCount(2);
        await expect(page.locator("#play-progress")).toHaveAttribute("aria-valuenow", before);
      }
      await clear();
      await fill(target);
      await expect(page.locator(".pa-slot.is-right")).toHaveCount(target.length);
      await expect(page.locator("#play-progress")).not.toHaveAttribute("aria-valuenow", before);
      expect(errors).toEqual([]);
    });
  }
}

test("the last letter locks a correct answer before rapid taps or backspace can change it", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "AudioContext", { value: undefined });
    Object.defineProperty(window, "webkitAudioContext", { value: undefined });
    HTMLMediaElement.prototype.play = function () {
      setTimeout(() => this.onended && this.onended(), 5);
      return Promise.resolve();
    };
  });
  await start(page, { muted: false });
  await unlockAll(page);
  await openLevel(page, "words", 4);
  while ((await taskType(page)) !== "build") await solve(page);
  const before = await page.locator("#play-progress").getAttribute("aria-valuenow");
  const size = await page.evaluate(() => {
    const target = document.querySelector("#slots").dataset.target.split("|");
    for (const text of target) [...document.querySelectorAll(".pa-tile")].find((tile) => !tile.disabled && tile.textContent === text).click();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Backspace", bubbles: true }));
    document.querySelector(".pa-slot").click();
    return target.length;
  });
  await expect(page.locator(".pa-slot.is-right.is-filled")).toHaveCount(size);
  await expect(page.locator("[data-slot]:enabled, [data-tile]:enabled")).toHaveCount(0);
  await expect(page.locator("#play-progress")).not.toHaveAttribute("aria-valuenow", before, { timeout: 8000 });
});

test("stories read along, ask questions about what happened and finish with stars", async ({ page }) => {
  await start(page);
  await unlockAll(page);
  await openLevel(page, "stories", 1);
  await expect(page.locator(".pa-sentence")).toHaveText("A DOG SAT.");
  await expect(page.locator(".pa-word[data-answer]")).toHaveCount(0);
  await page.locator(".pa-word").first().click();
  await expect(page.locator("#play-progress")).toHaveAttribute("aria-valuenow", "0");
  await expect(page.locator("#story-next")).toBeEnabled();
  const types = await playLevel(page);
  expect(types).toEqual(["story", "story", "story", "question", "question"]);
  await expect(page.locator(".pa-stars-big i.is-on")).toHaveCount(3);
});

for (const language of ["en", "de", "ar"]) {
  test(`${language} stories separate reading from comprehension without revealing answers`, async ({ page }) => {
    await start(page);
    await switchTo(page, language);
    await unlockAll(page);
    await openLevel(page, "stories", 1);
    while ((await taskType(page)) === "story") {
      await expect(page.locator(".pa-word[data-answer], #find-hint, .is-hint, .is-right")).toHaveCount(0);
      const before = await page.locator("#play-progress").getAttribute("aria-valuenow");
      await page.locator(".pa-word").last().click();
      await expect(page.locator("#play-progress")).toHaveAttribute("aria-valuenow", before);
      await solve(page);
    }
    expect(await taskType(page)).toBe("question");
    await expect(page.locator(".pa-question")).toBeVisible();
    await expect(page.locator("[data-option]")).toHaveCount(3);
    await expect(page.locator("[data-answer='true']")).not.toHaveClass(/is-hint|is-right/);
    const before = await page.locator("#play-progress").getAttribute("aria-valuenow");
    await page.locator("[data-answer='false']").first().click();
    await expect(page.locator("#play-progress")).toHaveAttribute("aria-valuenow", before);
    await expect(page.locator("[data-answer='false']:disabled")).toHaveCount(1);
    await page.locator("[data-answer='false']:enabled").click();
    await expect(page.locator("#play-progress")).toHaveAttribute("aria-valuenow", before);
    await playLevel(page);
    await expect(page.locator(".pa-stars-big i.is-on")).toHaveCount(2);
  });
}

test("story pages advance when narration stalls and closing a page cancels its continuation", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(window, "AudioContext", { value: undefined });
    Object.defineProperty(window, "webkitAudioContext", { value: undefined });
    HTMLMediaElement.prototype.play = () => new Promise(() => {});
  });
  await start(page, { muted: false });
  await switchTo(page, "ar");
  await unlockAll(page);
  await openLevel(page, "stories", 1);
  await page.locator("#story-next").click();
  await expect(page.locator("#play-progress")).toHaveAttribute("aria-valuenow", "1");
  await page.locator("#close-play").click();
  await openLevel(page, "words", 0);
  const type = await taskType(page);
  await page.waitForTimeout(1800);
  expect(await taskType(page)).toBe(type);
  expect(errors).toEqual([]);
});

test("sentence levels match pictures, fill gaps and put words in order", async ({ page }) => {
  await start(page);
  await unlockAll(page);
  for (const [level, type] of [[0, "sentencePic"], [2, "cloze"], [4, "order"]]) {
    await openLevel(page, "stories", level);
    const types = await playLevel(page);
    expect(new Set(types)).toEqual(new Set([type]));
    await page.locator("#reward-map").click();
  }
});

for (const language of ["en", "de", "ar"]) {
  for (const path of ["letters", "words", "stories"]) {
    test(`every level of the ${language} ${path} path can be played to the end`, async ({ page }) => {
      test.setTimeout(300000);
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      // Exercise the whole curriculum without spending CI minutes on each success animation.
      // The individual interaction and narration tests keep using real time.
      await page.clock.install();
      await page.emulateMedia({ reducedMotion: "reduce" });
      await start(page);
      if (language !== "en") await switchTo(page, language);
      await page.locator(`[data-path="${path}"]`).click();
      const count = await page.locator(".pa-node").count();
      expect(count).toBeGreaterThan(8);
      for (let level = 0; level < count; level += 1) {
        await page.locator("#play-next").click();
        await playLevel(page, { fast: true });
        await page.locator("#reward-map").click();
      }
      await expect(page.locator(".pa-node.is-done")).toHaveCount(count);
      expect(errors).toEqual([]);
    });
  }
}

test("languages keep separate progress and resetting one keeps the other", async ({ page }) => {
  await start(page);
  await page.locator("#play-next").click();
  await playLevel(page);
  await page.locator("#reward-map").click();
  await switchTo(page, "de");
  await expect(page.locator("#phonics-app")).toHaveAttribute("lang", "de");
  await expect(page.locator("#stat-stars")).toHaveText("0");
  await page.locator("#play-next").click();
  await expect(page.locator(".pa-big-letter")).toHaveText("M");
  await playLevel(page);
  await page.locator("#reward-map").click();
  await page.locator("#grownups summary").click();
  await expect(page.locator(".pa-mastery-item")).toHaveCount(3);
  page.once("dialog", (dialog) => dialog.accept());
  await page.locator("#reset-progress").click();
  await expect(page.locator("#stat-stars")).toHaveText("0");
  await switchTo(page, "en");
  await expect(page.locator("#stat-stars")).toHaveText("3");
  const saved = await save(page);
  expect(saved.journeys.de.paths.letters).toEqual({});
  expect(saved.journeys.en.paths.letters).toEqual({ 0: 3 });
});

test("progress from earlier versions carries over into the new paths", async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("phonicsAdventure.v3", JSON.stringify({
      version: 3, language: "en", journeys: { en: { done: { 0: 3, 1: 3, 2: 2, 3: 3, 4: 3, 5: 3 }, stats: { s: { c: 4, w: 1 } } }, de: { done: {} } }
    }));
  });
  await page.goto(tool, { waitUntil: "domcontentloaded" });
  const saved = await save(page);
  expect(saved.journeys.en.paths.letters).toEqual({ 0: 2, 1: 2, 2: 2 });
  expect(saved.journeys.en.paths.words).toEqual({ 0: 2, 1: 2 });
  expect(saved.journeys.en.paths.stories).toEqual({ 1: 2 });
  expect(saved.journeys.en.stats.s).toEqual({ c: 4, w: 1 });
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("phonicsAdventure.v2", JSON.stringify({ version: 2, language: "en", journeys: { en: { sounds: ["s", "a", "t", "p", "i", "n"], words: ["pin", "tin"] } } }));
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  expect((await save(page)).journeys.en.paths.letters).toEqual({ 0: 2, 1: 2 });
});

for (const broken of ["invalid-json", "invalid-shape", "unavailable-storage", "no-audio"]) {
  test(`play works with ${broken}`, async ({ page }) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(({ kind, storageKey }) => {
      if (kind === "invalid-json") localStorage.setItem(storageKey, "{");
      if (kind === "invalid-shape") localStorage.setItem(storageKey, JSON.stringify({ version: 4, path: "nowhere", language: "xx", journeys: { en: { paths: { letters: { 0: 99, 50: 2, "<x>": 1 }, words: null }, stats: { s: null, a: { c: -4 } } } } }));
      if (kind === "unavailable-storage") Object.defineProperty(window, "localStorage", { get() { throw new Error("Storage blocked"); } });
      if (kind === "no-audio") {
        Object.defineProperty(window, "speechSynthesis", { value: undefined });
        Object.defineProperty(window, "AudioContext", { value: undefined });
        HTMLMediaElement.prototype.play = function () { return Promise.reject(new Error("blocked")); };
        Object.defineProperty(window, "webkitAudioContext", { value: undefined });
      }
    }, { kind: broken, storageKey: key });
    await page.goto(tool, { waitUntil: "domcontentloaded" });
    if (broken === "invalid-shape") await expect(page.locator(".pa-node.is-done")).toHaveCount(1);
    await page.locator("#play-next").click();
    await solve(page);
    await solve(page);
    if (broken === "unavailable-storage") await expect(page.locator("#save-note")).toContainText("could not be saved");
    expect(errors).toEqual([]);
  });
}

test("narration plays recorded clips in order and new letters are then found by hearing", async ({ page }) => {
  await page.addInitScript(() => {
    // These checks fake media elements, so Web Audio is switched off and the fallback path plays.
    Object.defineProperty(window, "AudioContext", { value: undefined });
    Object.defineProperty(window, "webkitAudioContext", { value: undefined });
    window.played = [];
    window.hold = false;
    HTMLMediaElement.prototype.play = function () {
      window.played.push(this.src.split("/").slice(-2).join("/"));
      const end = () => (window.hold ? setTimeout(end, 20) : this.onended && this.onended());
      setTimeout(end, 20);
      return Promise.resolve();
    };
  });
  await start(page, { muted: false });
  expect(await page.evaluate(() => window.played.length)).toBe(0);
  await page.evaluate(() => { window.hold = true; });
  await page.locator("#play-next").click();
  // While the letter is being introduced it is visible and the choices are locked.
  await expect(page.locator("#meet-letter")).toHaveText("S");
  await expect(page.locator(".pa-letter-option").first()).toBeDisabled();
  await page.evaluate(() => { window.hold = false; });
  await expect.poll(() => page.evaluate(() => window.played.join(" "))).toBe("en/line-sounds.mp3 en/in-s.mp3 en/line-findit.mp3 en/ph-s.mp3");
  // Then it hides behind a speaker, so the child finds it by its name.
  await expect(page.locator("#meet-letter")).toHaveClass(/pa-listen-card/);
  await expect(page.locator("#meet-letter")).not.toHaveText("S");
  await expect(page.locator(".pa-letter-option").first()).toBeEnabled();
  await page.locator("#meet-letter").click();
  await expect.poll(() => page.evaluate(() => window.played.at(-1))).toBe("en/ph-s.mp3");
  await page.locator("#replay").click();
  await expect.poll(() => page.evaluate(() => window.played.slice(-2).join(" "))).toBe("en/line-findit.mp3 en/ph-s.mp3");
  const before = await page.evaluate(() => window.played.length);
  await page.locator(".pa-letter-option[data-answer='true']").click();
  await expect(page.locator("#meet-letter")).toHaveText("S");
  await expect.poll(() => page.evaluate((n) => window.played.slice(n, n + 2).join(" "), before)).toMatch(/^en\/ph-s\.mp3 en\/line-praise\d\.mp3$/);
});

test("only one clip plays at a time, even when clips load slowly and the child taps around", async ({ page }) => {
  await page.addInitScript(() => {
    // These checks fake media elements, so Web Audio is switched off and the fallback path plays.
    Object.defineProperty(window, "AudioContext", { value: undefined });
    Object.defineProperty(window, "webkitAudioContext", { value: undefined });
    window.active = new Set();
    window.maxActive = 0;
    HTMLMediaElement.prototype.play = function () {
      const element = this;
      window.active.add(element);
      window.maxActive = Math.max(window.maxActive, window.active.size);
      // A slow phone connection: each clip takes over a second to start, then plays for half a second.
      setTimeout(() => {
        if (!window.active.has(element)) return;
        element.onplaying && element.onplaying();
        setTimeout(() => {
          if (!window.active.has(element)) return;
          window.active.delete(element);
          element.onended && element.onended();
        }, 500);
      }, 1200);
      return Promise.resolve();
    };
    HTMLMediaElement.prototype.pause = function () { window.active.delete(this); };
  });
  await start(page, { muted: false });
  await page.locator("#play-next").click();
  await page.waitForTimeout(1500);
  await page.locator("#meet-picture").click();
  await page.waitForTimeout(500);
  await page.locator("#meet-letter").click();
  await page.waitForTimeout(9000);
  await page.locator("#replay").click();
  await page.waitForTimeout(4000);
  expect(await page.evaluate(() => window.maxActive)).toBe(1);
});

test("picture choices have their own speaker that names the picture without answering", async ({ page }) => {
  await page.addInitScript(() => {
    // These checks fake media elements, so Web Audio is switched off and the fallback path plays.
    Object.defineProperty(window, "AudioContext", { value: undefined });
    Object.defineProperty(window, "webkitAudioContext", { value: undefined });
    window.played = [];
    HTMLMediaElement.prototype.play = function () {
      window.played.push(this.src.split("/").slice(-1)[0]);
      setTimeout(() => this.onended && this.onended(), 20);
      return Promise.resolve();
    };
  });
  await start(page, { muted: false });
  await switchTo(page, "de");
  await unlockAll(page);
  await openLevel(page, "letters", 3);
  for (let guard = 0; guard < 12 && (await taskType(page)) !== "pickPicture"; guard += 1) {
    if ((await taskType(page)) === "reward") await page.locator("#reward-again").click();
    else await solve(page);
  }
  expect(await taskType(page)).toBe("pickPicture");
  await expect(page.locator("#prompt-sound")).toHaveClass(/pa-big-letter/);
  await expect(page.locator(".pa-hear")).toHaveCount(3);
  const progress = await page.locator("#play-progress").getAttribute("aria-valuenow");
  const option = await page.locator(".pa-option").first().locator("[data-option]").getAttribute("data-option");
  await page.locator(".pa-option").first().locator(".pa-hear").click();
  await expect.poll(() => page.evaluate(() => window.played.at(-1))).toMatch(/^w-.*\.mp3$/);
  expect(await page.evaluate(() => window.played.at(-1))).toContain(option.toLowerCase().replace("ä", "ae").replace("ö", "oe").replace("ü", "ue"));
  await expect(page.locator("#play-progress")).toHaveAttribute("aria-valuenow", progress);
  await expect(page.locator("#stage [data-option]:disabled")).toHaveCount(0);
});

test("the letter hunt plays the letter instead of showing it", async ({ page }) => {
  await page.addInitScript(() => {
    // These checks fake media elements, so Web Audio is switched off and the fallback path plays.
    Object.defineProperty(window, "AudioContext", { value: undefined });
    Object.defineProperty(window, "webkitAudioContext", { value: undefined });
    HTMLMediaElement.prototype.play = function () { setTimeout(() => this.onended && this.onended(), 5); return Promise.resolve(); };
  });
  await start(page, { muted: false });
  await unlockAll(page);
  await openLevel(page, "letters", 3);
  for (let guard = 0; guard < 12 && (await taskType(page)) !== "hunt"; guard += 1) {
    if ((await taskType(page)) === "reward") await page.locator("#reward-again").click();
    else await solve(page);
  }
  expect(await taskType(page)).toBe("hunt");
  await expect(page.locator("#prompt-sound")).toHaveClass(/pa-listen-card/);
  await expect(page.locator("#prompt-sound")).toHaveText("");
});

test("real Web Audio plays the narration in order, one clip at a time, and skips clips that load too slowly", async ({ page }) => {
  await page.addInitScript(() => {
    // Record which clip each sound came from, and how many sound at once.
    window.played = [];
    window.active = 0;
    window.maxActive = 0;
    const urls = new WeakMap();
    const realFetch = window.fetch;
    window.fetch = async (url, ...rest) => {
      if (window.slow && String(url).includes("/audio/")) await new Promise((r) => setTimeout(r, 2500));
      const response = await realFetch(url, ...rest);
      const read = response.arrayBuffer.bind(response);
      response.arrayBuffer = async () => { const data = await read(); urls.set(data, String(url).split("/").slice(-1)[0]); return data; };
      return response;
    };
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = function (data, ok, fail) {
      const name = urls.get(data);
      return decode.call(this, data, (buffer) => { urls.set(buffer, name); ok && ok(buffer); }, fail);
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      const name = urls.get(this.buffer);
      if (name) {
        window.played.push(name);
        window.active += 1;
        window.maxActive = Math.max(window.maxActive, window.active);
        // A stopped source fires "ended" a moment later, so stop() counts as the end straight away.
        let over = false;
        this.over = () => { if (!over) { over = true; window.active -= 1; } };
        this.addEventListener("ended", this.over);
      }
      return start.apply(this, args);
    };
    const stop = AudioBufferSourceNode.prototype.stop;
    AudioBufferSourceNode.prototype.stop = function (...args) {
      if (this.over) this.over();
      return stop.apply(this, args);
    };
  });
  await start(page, { muted: false });
  await page.locator("#play-next").click();
  await expect.poll(() => page.evaluate(() => window.played.slice(0, 3).join(" ")), { timeout: 20000 }).toBe("line-sounds.mp3 in-s.mp3 line-findit.mp3");
  await page.locator("#meet-picture").click();
  await page.locator("#meet-letter").click();
  await expect.poll(() => page.evaluate(() => window.played.at(-1))).toBe("ph-s.mp3");
  expect(await page.evaluate(() => window.maxActive)).toBe(1);
  // When clips take too long to arrive, the game moves on without waiting for them.
  await page.evaluate(() => { window.slow = true; });
  await page.locator(".pa-letter-option[data-answer='true']").click();
  await expect(page.locator("#play-progress")).toHaveAttribute("aria-valuenow", "1", { timeout: 6000 });
  await expect(page.locator(".pa-letter-option").first()).toBeEnabled({ timeout: 9000 });
  expect(await page.evaluate(() => window.maxActive)).toBe(1);
});

test("Arabic reads right to left, uses letter shapes instead of capitals and joined words", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await start(page);
  await switchTo(page, "ar");
  await expect(page.locator("#phonics-app")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("#phonics-app")).toHaveAttribute("lang", "ar");
  await page.locator("#play-next").click();
  await expect(page.locator(".pa-big-letter")).toHaveText("أ");
  await playLevel(page);
  expect((await save(page)).journeys.ar.paths.letters).toEqual({ 0: 3 });
  await page.locator("#reward-map").click();
  await unlockAll(page);
  await openLevel(page, "letters", 13);
  const shapes = await page.locator(".pa-letter-option").allTextContents();
  shapes.forEach((shape) => expect(shape).toContain("\u0640"));
  await page.locator("#close-play").click();
  await openLevel(page, "words", 0);
  for (let guard = 0; guard < 10 && (await taskType(page)) !== "read"; guard += 1) {
    if ((await taskType(page)) === "reward") await page.locator("#reward-again").click();
    else await solve(page);
  }
  await expect(page.locator(".pa-joined")).toHaveCount(1);
  await page.locator("#close-play").click();
  await switchTo(page, "en");
  await expect(page.locator("#phonics-app")).toHaveAttribute("dir", "ltr");
  expect(errors).toEqual([]);
});

test("a round goes full screen so page ads cannot cover it, and the map leaves full screen", async ({ page }) => {
  await start(page);
  const supported = await page.evaluate(() => document.fullscreenEnabled);
  test.skip(!supported, "This browser has no full-screen support");
  await page.locator("#play-next").click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.id)).toBe("phonics-app");
  await expect(page.locator("#fullscreen-toggle")).toHaveAttribute("aria-pressed", "true");
  await page.locator("#fullscreen-toggle").click();
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(false);
  await page.locator("#fullscreen-toggle").click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.id)).toBe("phonics-app");
  await page.locator("#close-play").click();
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(false);
  // Grown-ups can switch the automatic full screen off.
  await page.locator("#grownups summary").click();
  await page.locator("#auto-fullscreen").uncheck();
  await page.locator("#play-next").click();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => Boolean(document.fullscreenElement))).toBe(false);
});

test("every clip, picture and answer the game needs exists", async ({ page, request }) => {
  await page.goto(tool, { waitUntil: "domcontentloaded" });
  const needed = await page.evaluate(() => {
    const issues = [];
    const files = new Set();
    const pictures = new Set(window.PhonicsContent.stickers.concat(["trophy", "lock", "openbook"]));
    for (const code of window.PhonicsContent.languages) {
      const lang = window.PhonicsContent[code];
      const clips = window.PhonicsAudio[code];
      const key = (word) => word.toLocaleLowerCase().replace(/[^\p{L}]/gu, "");
      const need = (id) => { if (!clips[id]) issues.push(`${code} missing ${id}`); else files.add(`${code}/${clips[id][0]}`); };
      const picture = (word) => {
        const pic = Object.entries(lang.pictures).find(([w]) => key(w) === key(word))?.[1];
        if (!pic) issues.push(`${code} no picture for ${word}`);
        else pictures.add(pic);
      };
      Object.keys(lang.pictures).forEach((word) => { need(`w:${key(word)}`); picture(word); });
      Object.entries(lang.sounds).forEach(([grapheme, [example]]) => { need(`in:${grapheme}`); need(`ph:${grapheme}`); picture(example); });
      Object.keys(lang.lines).forEach((name) => need(`line:${name}`));
      lang.sentences.forEach((item, i) => {
        need(`sn:${i}`); need(`cz:${i}`); picture(item.answer);
        const words = item.text.split(/\s+/).map(key);
        words.forEach((word) => need(`w:${word}`));
        if (words.filter((word) => word === key(item.answer)).length !== 1) issues.push(`${code} ${item.text}`);
        if (clips[`sn:${i}`]?.[2]?.length !== words.length) issues.push(`${code} timings sn:${i}`);
      });
      for (const [id, story] of Object.entries(lang.stories)) {
        pictures.add(story.cover);
        story.questions.forEach((item, i) => { need(`q:${id}:${i}`); [item.answer, ...item.others].forEach(picture); });
        story.pages.forEach((page, i) => {
          need(`st:${id}:${i}`);
          page.pics.forEach((pic) => pictures.add(pic));
          const words = page.text.split(/\s+/).map(key);
          words.forEach((word) => need(`w:${word}`));
          if (words.filter((word) => word === key(page.target)).length !== 1) issues.push(`${code} ${page.text}`);
          if (clips[`st:${id}:${i}`]?.[2]?.length !== words.length) issues.push(`${code} timings ${id}:${i}`);
        });
      }
      for (const [path, def] of Object.entries(lang.paths)) {
        for (const level of def.levels) {
          if (level.kind === "words") level.items.split(" ").forEach((word) => {
            picture(word);
            const teams = [...lang.teams].sort((a, b) => b.length - a.length);
            const lower = word.toLocaleLowerCase();
            for (let i = 0; i < word.length;) {
              const team = lang.tiles?.[word] ? null : teams.find((item) => lower.startsWith(item, i));
              const tile = team || lower[i];
              if (!lang.tiles?.[word]) need(`ph:${tile}`);
              i += tile.length;
            }
          });
          if (level.kind === "letters" || level.kind === "small") level.items.split(" ").forEach((item) => { if (!lang.sounds[item]) issues.push(`${code} ${path} no letter ${item}`); });
          if (level.kind === "story" && !lang.stories[level.story]) issues.push(`${code} no story ${level.story}`);
        }
      }
    }
    return { issues, files: [...files], pictures: [...pictures] };
  });
  expect(needed.issues).toEqual([]);
  for (const file of needed.files) expect((await request.head(`${tool}audio/${file}`)).status(), file).toBe(200);
  for (const pic of needed.pictures) expect((await request.head(`${tool}pics/${pic}.webp`)).status(), pic).toBe(200);
});

for (const dark of [false, true]) {
  for (const [width, height] of [[320, 640], [390, 844], [768, 1024], [1280, 800]]) {
    test(`paths and every task type fit a ${width}x${height} screen in ${dark ? "dark" : "light"} mode`, async ({ page, context }) => {
      test.setTimeout(120000);
      await context.addCookies([{ name: "darkMode", value: String(dark), domain: "127.0.0.1", path: "/" }]);
      await page.clock.install();
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height });
      await start(page);
      await unlockAll(page);
      const fits = async (label) => {
        const bounds = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, viewport: document.documentElement.clientWidth }));
        expect(bounds.page, label).toBeLessThanOrEqual(bounds.viewport + 1);
      };
      await fits(`map ${width}`);
      for (const [path, level] of [["letters", 0], ["letters", 13], ["words", 9], ["stories", 0], ["stories", 2], ["stories", 4], ["stories", 1]]) {
        await openLevel(page, path, level);
        const seen = new Set();
        for (let step = 0; step < 5 && (await taskType(page)) !== "reward"; step += 1) {
          const type = await taskType(page);
          if (!seen.has(type)) {
            seen.add(type);
            await fits(`${type} ${width}`);
            const inView = await page.locator("#stage button:not(:disabled)").evaluateAll((buttons) => buttons.every((button) => {
              const rect = button.getBoundingClientRect();
              return rect.left >= 0 && rect.right <= window.innerWidth + 1;
            }));
            expect(inView, `${type} ${width}`).toBe(true);
            await expect(page.locator("#close-play")).toBeInViewport();
          }
          await solve(page, { fast: true });
        }
        await page.locator("#close-play").click();
      }
    });
  }
}

test("a finished answer shows Next at once so spoken praise never leaves the child stuck", async ({ page }) => {
  await start(page, { muted: false });
  await unlockAll(page);
  await openLevel(page, "words", 0);
  while ((await taskType(page)) !== "build") await solve(page);
  const before = await page.locator("#play-progress").getAttribute("aria-valuenow");
  const target = (await page.locator("#slots").getAttribute("data-target")).split("|");
  for (const piece of target) await page.locator(".pa-tile:not(:disabled)").filter({ hasText: exact(piece) }).first().click();
  // The spoken celebration takes seconds; the child must not have to sit through it.
  await expect(page.locator("#task-next")).toBeVisible({ timeout: 1000 });
  await page.locator("#task-next").click();
  await expect(page.locator("#play-progress")).not.toHaveAttribute("aria-valuenow", before, { timeout: 1000 });
});

test("the translated and worksheet pages are up to date with their sources", () => {
  execFileSync("node", [path.join(__dirname, "../scripts/phonics/build_pages.mjs"), "--check"], { stdio: "pipe" });
});

const PAGES = { en: "", de: "de/", ar: "ar/" };
const FIRST_LETTER = { en: "S", de: "M", ar: "\u0623" };
for (const language of ["en", "de", "ar"]) {
  for (const width of [320, 1280]) {
    test(`the ${language} page speaks its own language and works at ${width}px`, async ({ page }) => {
      const errors = [];
      const missing = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("response", (response) => { if (response.status() >= 400) missing.push(response.url()); });
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`${tool}${PAGES[language]}`, { waitUntil: "load" });
      const html = page.locator("html");
      await expect(html).toHaveAttribute("lang", language);
      if (language === "ar") await expect(html).toHaveAttribute("dir", "rtl");
      const own = `https://adamdjellouli.com${tool}${PAGES[language]}`;
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", own);
      const versions = await page.locator('link[rel="alternate"][hreflang]').evaluateAll((links) => links.map((link) => [link.hreflang, link.href]));
      expect(versions).toEqual([...Object.entries(PAGES).map(([code, path]) => [code, `https://adamdjellouli.com${tool}${path}`]), ["x-default", `https://adamdjellouli.com${tool}`]]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
      // The breadcrumb and the title share one edge.
      const edge = (selector) => page.locator(selector).evaluate((node, rtl) => { const box = node.getBoundingClientRect(); return Math.round(rtl ? box.right : box.left); }, language === "ar");
      expect(Math.abs((await edge(".breadcrumbs li:first-child")) - (await edge("h1")))).toBeLessThanOrEqual(1);
      await page.locator("#sound-toggle").click();
      await page.locator("#play-next").click();
      await expect(page.locator(".pa-big-letter")).toHaveText(FIRST_LETTER[language]);
      expect(await page.locator("#meet-picture img").evaluate((image) => image.decode().then(() => image.naturalWidth))).toBeGreaterThan(0);
      await solve(page);
      expect(missing).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}

test("the translated pages carry their text in the HTML, without scripts", async ({ request }) => {
  const visible = async (path) => (await (await request.get(`${tool}${path}`)).text()).match(/<main[\s\S]*<\/main>/)[0].replace(/<noscript>[\s\S]*?<\/noscript>/g, "").replace(/<[^>]+>/g, " ");
  const german = await visible("de/");
  expect(german).toContain("Für Eltern und Lehrkräfte");
  expect(german).not.toMatch(/For parents|Letters so far|Play level|\{\w+\}/);
  const arabic = await visible("ar/");
  expect(arabic).toContain("للآباء والمعلمين");
  expect(arabic).not.toMatch(/For parents|Letters so far|Play level|\{\w+\}/);
  expect(await visible("")).not.toMatch(/22 levels|\{\w+\}/);
});

test("progress survives moving between language pages, the Back button and a second tab", async ({ page, context }) => {
  // Progress saved before the German page existed, with German as the last language used.
  await page.addInitScript((storageKey) => {
    if (localStorage.getItem(storageKey)) return;
    localStorage.setItem(storageKey, JSON.stringify({ version: 4, language: "de", path: "letters", sound: false, journeys: { en: { paths: { letters: { 0: 3 } } }, de: { paths: { letters: { 0: 2, 1: 3 } } }, ar: {} } }));
  }, key);
  await page.goto(tool, { waitUntil: "domcontentloaded" });
  await expect(page.locator("#phonics-app")).toHaveAttribute("lang", "de");
  await expect(page.locator("#stat-stars")).toHaveText("5");
  await page.locator('.pa-language [data-language="en"]').click();
  await expect(page.locator("#phonics-app")).toHaveAttribute("lang", "en");
  await expect(page.locator("#stat-stars")).toHaveText("3");
  const other = await context.newPage();
  await other.route(/^https?:\/\/(?!127\.0\.0\.1(?::|\/))/, (route) => route.abort());
  await other.goto(`${tool}de/`, { waitUntil: "domcontentloaded" });
  await expect(other.locator("#stat-stars")).toHaveText("5");
  await other.locator("#play-next").click();
  await playLevel(other);
  // The first tab still remembers the old German progress, and must not write it back.
  await page.locator("#sound-toggle").click();
  expect((await save(page)).journeys.de.paths.letters).toEqual({ 0: 2, 1: 3, 2: 3 });
  await page.goto(`${tool}de/`, { waitUntil: "domcontentloaded" });
  await expect(page.locator("#stat-stars")).toHaveText("8");
  await page.goBack({ waitUntil: "domcontentloaded" });
  await page.locator("#sound-toggle").click();
  const saved = await save(page);
  expect(saved.journeys.de.paths.letters).toEqual({ 0: 2, 1: 3, 2: 3 });
  expect(saved.journeys.en.paths.letters).toEqual({ 0: 3 });
});

test("worksheets are one tap away in the grown-ups section, in the child's language", async ({ page }) => {
  for (const language of ["en", "de", "ar"]) {
    await page.goto(`${tool}${PAGES[language]}`, { waitUntil: "domcontentloaded" });
    await page.locator("#grownups summary").click();
    await page.locator(`#grownups [data-sheets=""]`).click();
    await page.waitForURL(`**${tool}${PAGES[language]}worksheets/`);
    await expect(page.locator("html")).toHaveAttribute("lang", language);
    await expect(page.locator(".pa-sheet")).toHaveCount(3);
  }
});

for (const language of ["en", "de", "ar"]) {
  test(`${language} worksheets cover every letter and word, stay on the paper and print one per page`, async ({ page, request }) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const address = `${tool}${PAGES[language]}worksheets/`;
    await page.goto(address, { waitUntil: "domcontentloaded" });
    const expected = await page.evaluate((code) => {
      const lang = window.PhonicsContent[code];
      const letters = window.PhonicsContent.itemsOf(code, "letters", "letters").flat();
      return { letters: letters.length, words: window.PhonicsContent.itemsOf(code, "words", "words").flat().map((word) => lang.spelling?.[word] ?? word) };
    }, language);
    await page.locator("#choose-all").click();
    await expect(page.locator(".pa-sheet")).toHaveCount(expected.letters);
    const problems = async () => page.locator(".pa-sheet").evaluateAll((sheets) => sheets.flatMap((sheet) => [...sheet.querySelectorAll("text, image, line, circle")].filter((node) => {
      const box = node.getBBox();
      return box.width && (box.x < 60 || box.x + box.width > 2040 || box.y < 60 || box.y + box.height > 2930);
    }).map((node) => `${sheet.dataset.items}: ${node.textContent || node.getAttribute("href") || node.tagName}`)));
    expect(await problems()).toEqual([]);
    const pictures = new Set(await page.locator(".pa-sheet image").evaluateAll((images) => images.map((image) => image.getAttribute("href"))));
    const pdf = await page.pdf({ preferCSSPageSize: true });
    expect(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)).toHaveLength(expected.letters);
    for (const type of ["write", "match"]) {
      await page.locator(`[name="sheet-type"][value="${type}"]`).check();
      await page.locator("#choose-all").click();
      const items = (await page.locator(".pa-sheet").evaluateAll((sheets) => sheets.map((sheet) => sheet.dataset.items))).flatMap((list) => list.split("|"));
      expect(items).toEqual(expected.words);
      expect(await problems()).toEqual([]);
      (await page.locator(".pa-sheet image").evaluateAll((images) => images.map((image) => image.getAttribute("href")))).forEach((src) => pictures.add(src));
      if (type === "match") {
        // No pair may sit on the same row, or the sheet answers itself.
        const given = await page.locator(".pa-sheet").evaluateAll((sheets, code) => sheets.flatMap((sheet) => {
          const lang = window.PhonicsContent[code];
          const shown = sheet.dataset.items.split("|");
          const names = [...sheet.querySelectorAll("image")].map((image) => image.getAttribute("href").match(/(\w+)\.webp/)[1]);
          const expectedNames = shown.map((word) => lang.pictures[Object.keys(lang.pictures).find((item) => (lang.spelling?.[item] ?? item) === word)]);
          return names.length !== shown.length || new Set(names).size !== names.length || names.some((name, i) => name === expectedNames[i]) ? [sheet.dataset.items] : [];
        }), language);
        expect(given).toEqual([]);
      }
    }
    for (const src of pictures) expect((await request.head(new URL(src, `http://127.0.0.1:8000${address}`).href)).status(), src).toBe(200);
    // A link opens the same sheets again.
    const link = page.url();
    const count = await page.locator(".pa-sheet").count();
    await page.goto("about:blank");
    await page.goto(link, { waitUntil: "domcontentloaded" });
    await expect(page.locator(".pa-sheet")).toHaveCount(count);
    await page.locator("#choose-none").click();
    await expect(page.locator(".pa-sheet")).toHaveCount(0);
    await expect(page.locator("#print-sheets")).toBeDisabled();
    expect(errors).toEqual([]);
  });
}

test("Arabic tracing sheets show only the shapes a letter really takes", async ({ page }) => {
  await page.goto(`${tool}ar/worksheets/#type=trace&items=${encodeURIComponent("\u0628,\u062f,\u0629")}`, { waitUntil: "domcontentloaded" });
  await expect(page.locator(".pa-sheet")).toHaveCount(3);
  const shapes = await page.locator(".pa-sheet").evaluateAll((sheets) => sheets.map((sheet) => [...new Set([...sheet.querySelectorAll("text")].map((node) => node.textContent).filter((text) => text.replace(/\u0640/g, "").length === 1))].sort()));
  const forms = (letter, joins) => [letter, `\u0640${letter}`, ...(joins ? [`${letter}\u0640`, `\u0640${letter}\u0640`] : [])].sort();
  expect(shapes).toEqual([forms("\u0628", true), forms("\u062f", false), forms("\u0629", false)]);
});

for (const dark of [false, true]) {
  test(`the worksheet page works by keyboard and fits a phone in ${dark ? "dark" : "light"} mode`, async ({ page, context }) => {
    await context.addCookies([{ name: "darkMode", value: String(dark), domain: "127.0.0.1", path: "/" }]);
    await page.setViewportSize({ width: 320, height: 640 });
    for (const language of ["en", "ar"]) {
      await page.goto(`${tool}${PAGES[language]}worksheets/`, { waitUntil: "domcontentloaded" });
      await page.locator('[name="sheet-type"]:checked').focus();
      await page.keyboard.press("ArrowDown");
      await expect(page.locator('[name="sheet-type"][value="write"]')).toBeChecked();
      await page.keyboard.press("Tab");
      await expect(page.locator("#choice input").first()).toBeFocused();
      await page.keyboard.press("Space");
      await expect(page.locator(".pa-sheet")).toHaveCount(0);
      await page.keyboard.press("Space");
      await expect(page.locator(".pa-sheet")).toHaveCount(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
    }
  });
}

for (const dark of [false, true]) {
  for (const address of ["de/", "ar/", ...["", "name/", "books/"].flatMap((kind) => Object.values(PAGES).map((path) => `${path}worksheets/${kind}`))]) {
    test(`text on ${address} is readable in every state in ${dark ? "dark" : "light"} mode`, async ({ page, context }) => {
      await context.addCookies([{ name: "darkMode", value: String(dark), domain: "127.0.0.1", path: "/" }]);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(`${tool}${address}`, { waitUntil: "load" });
      await page.evaluate(() => document.querySelectorAll("details").forEach((node) => { node.open = true; }));
      const found = await page.evaluate(audit);
      const inactive = /is-muted|is-disabled/;
      expect(found.filter(([where, { r }]) => r < (inactive.test(where) ? 3.4 : 4.5)).map(([where, v]) => `${v.r} ${where} "${v.t}"`)).toEqual([]);
    });
  }
}

/* ---------- The first screen on a phone ---------- */
const everyLevel = Object.fromEntries(["letters", "words", "stories"].map((path) => [path, Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i, 3]))]));
for (const language of ["en", "de", "ar"]) {
  for (const returning of [false, true]) {
    test(`the ${language} Play button is on a phone's first screen for a ${returning ? "returning" : "new"} child`, async ({ page }) => {
      if (returning) await page.addInitScript(([storageKey, paths]) => {
        const journey = { paths, stats: {} };
        localStorage.setItem(storageKey, JSON.stringify({ version: 4, language: "en", path: "stories", sound: true, journeys: { en: journey, de: journey, ar: journey } }));
      }, [key, everyLevel]);
      for (const [width, height] of [[390, 844], [360, 740]]) {
        await page.setViewportSize({ width, height });
        await page.goto(`${tool}${PAGES[language]}`, { waitUntil: "load" });
        await expect(page.locator("#stat-level")).toHaveText(returning ? "10" : "0");
        await expect(page.locator("#play-next")).toBeInViewport({ ratio: 1 });
        // Fonts differ between devices, so the size must not come from the height of the text.
        await page.addStyleTag({ content: ".pa .pa-language a { line-height: 1 !important; }" });
        // Everything a finger should hit is at least 44 px in both directions, and its text stays inside.
        const small = await page.locator(".pa-language a, #sound-toggle, .pa-tools .pa-sticker-button, .pa-path-tab, #play-next").evaluateAll((nodes) => nodes.filter((node) => {
          const box = node.getBoundingClientRect();
          return box.width < 44 || box.height < 44 || node.scrollWidth > node.clientWidth + 1 || box.left < 0 || box.right > innerWidth;
        }).map((node) => node.id || node.className));
        expect(small).toEqual([]);
      }
      await page.locator('[data-path="words"]').click();
      await expect(page.locator("#path-hint")).toBeVisible();
      await expect(page.locator("#path-hint")).toHaveText(await page.locator('[data-path="words"] small').textContent());
    });
  }
}

test("capitals do not depend on the language of the device", async ({ page }) => {
  // On a Turkish device the locale-aware functions turn i into a dotted capital and I into a dotless letter.
  await page.addInitScript(() => {
    for (const name of ["toLocaleUpperCase", "toLocaleLowerCase"]) {
      const original = String.prototype[name];
      String.prototype[name] = function (locale) { return original.call(this, locale ?? "tr"); };
    }
  });
  await start(page);
  await expect(page.locator(".pa-node-label").nth(1)).toHaveText("P I N");
  await page.goto(`${tool}worksheets/#type=trace&items=i`, { waitUntil: "domcontentloaded" });
  await expect(page.locator(".pa-sheet")).toHaveAttribute("data-items", "I i|insect");
  await page.goto(`${tool}worksheets/name/`, { waitUntil: "domcontentloaded" });
  await page.locator('[name="name-case"][value="upper"]').check();
  await page.locator("#names").fill("Mia");
  await expect(page.locator(".pa-sheet")).toHaveAttribute("data-items", "MIA");
});

/* ---------- Name tracing ---------- */
const drawnOutside = (page) => page.locator(".pa-sheet").evaluateAll((sheets) => sheets.flatMap((sheet) => {
  const paper = sheet.getBoundingClientRect();
  const edge = paper.width * 0.025;
  return [...sheet.querySelectorAll("text, image")].filter((node) => {
    const box = node.getBoundingClientRect();
    return box.left < paper.left + edge || box.right > paper.right - edge || box.top < paper.top || box.bottom > paper.bottom;
  }).map((node) => node.textContent || node.getAttribute("href"));
}));

for (const language of ["en", "de", "ar"]) {
  test(`${language} name sheets handle every kind of name and never save or send one`, async ({ page, context }) => {
    const errors = [];
    const requests = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("dialog", (dialog) => { errors.push("dialog"); dialog.dismiss(); });
    await page.goto(`${tool}${PAGES[language]}worksheets/name/`, { waitUntil: "load" });
    await expect(page.locator("html")).toHaveAttribute("lang", language);
    await expect(page.locator("#print-sheets")).toBeDisabled();
    await expect(page.locator(".pa-sheet")).toHaveCount(1);
    const before = { address: page.url(), stored: await page.evaluate(() => JSON.stringify([localStorage, sessionStorage])), cookies: await context.cookies() };
    page.on("request", (request) => requests.push(request.url()));
    const names = ["Emma", "J\u00fcrgen Wei\u00df", "Anna-Lena", "Maximilian Alexander von Hohenstein", "Donaudampfschifffahrtsgesellschaftskapit\u00e4n", "\u0645\u062d\u0645\u062f", "\u0641\u0627\u0637\u0645\u0629 \u0627\u0644\u0632\u0647\u0631\u0627\u0621", '<img src=x onerror="alert(1)">', "O'Brien & 'Co\"", "I"];
    await page.locator("#names").fill(`  ${names.join("  \n\n ")}\n   \n!!!\n\u200b\u202e\n`);
    await expect(page.locator(".pa-sheet")).toHaveCount(names.length);
    await expect(page.locator("#print-sheets")).toBeEnabled();
    expect(await page.locator(".pa-sheet").evaluateAll((sheets) => sheets.map((sheet) => sheet.dataset.items))).toEqual(names);
    expect(await page.locator("#sheets img, #sheets script, #sheets [onerror]").count()).toBe(0);
    for (const size of ["big", "small"]) {
      await page.locator(`[name="name-lines"][value="${size}"]`).check();
      expect(await drawnOutside(page)).toEqual([]);
      // Every sheet shows the whole name in black once, grey copies, and free lines at the end.
      const sheets = await page.locator(".pa-sheet").evaluateAll((all) => all.map((sheet) => {
        const texts = [...sheet.querySelectorAll("text")].slice(1, -1);
        const text = (fill) => texts.filter((node) => node.getAttribute("fill") === fill);
        const lowest = Math.max(...texts.map((node) => Number(node.getAttribute("y"))));
        return { model: text("#1b1b1b").map((node) => node.textContent).join(" "), copies: text("#b4b4b4").length, direction: texts[0].getAttribute("direction"), free: [...sheet.querySelectorAll('line[stroke="#444"]')].filter((line) => Number(line.getAttribute("y1")) > lowest).length };
      }));
      sheets.forEach((sheet, i) => {
        expect(sheet.model.replace(/- /g, "-")).toBe(names[i]);
        expect(sheet.copies, names[i]).toBeGreaterThan(0);
        expect(sheet.free, names[i]).toBeGreaterThan(0);
        expect(sheet.direction).toBe(/[\u0600-\u06ff]/.test(names[i]) ? "rtl" : "ltr");
      });
    }
    // Arabic letters stay in one piece of text, so the browser joins them.
    expect(await page.locator('.pa-sheet[data-items="\u0645\u062d\u0645\u062f"] text[direction="rtl"]').nth(language === "ar" ? 1 : 0).textContent()).toBe("\u0645\u062d\u0645\u062f");
    if (language !== "ar") {
      await page.locator('[name="name-case"][value="upper"]').check();
      await expect(page.locator(".pa-sheet").nth(1)).toHaveAttribute("data-items", "J\u00dcRGEN WEI\u1e9e");
    }
    const pdf = await page.pdf({ preferCSSPageSize: true });
    expect(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)).toHaveLength(names.length);
    // A name in letters the font lacks says so; a normal one does not.
    await page.locator("#names").fill("Emma");
    await expect(page.locator("#name-note")).toBeEmpty();
    await page.locator("#names").fill("\u039d\u03af\u03ba\u03bf\u03c2");
    await expect(page.locator("#name-note")).not.toBeEmpty();
    // A whole class, and one line too many.
    await page.locator("#names").fill(Array.from({ length: 41 }, (_, i) => `Kim ${i + 1}`).join("\n"));
    await expect(page.locator(".pa-sheet")).toHaveCount(40);
    await expect(page.locator("#name-note")).toContainText("40");
    expect({ address: page.url(), stored: await page.evaluate(() => JSON.stringify([localStorage, sessionStorage])), cookies: await context.cookies() }).toEqual(before);
    expect(requests.filter((url) => !url.startsWith("data:") && !/fonts\.(googleapis|gstatic)\.com/.test(url))).toEqual([]);
    await page.reload({ waitUntil: "load" });
    await expect(page.locator("#names")).toHaveValue("");
    await page.locator("#names").fill("Emma");
    await page.goto(`${tool}${PAGES[language]}worksheets/`, { waitUntil: "load" });
    await page.goBack({ waitUntil: "load" });
    await expect(page.locator("#names")).toHaveValue("");
    await expect(page.locator("#print-sheets")).toBeDisabled();
    // A browser may keep the whole page in memory for the Back button; it must be empty then too.
    await page.locator("#names").fill("Emma");
    await page.evaluate(() => { window.dispatchEvent(new Event("pagehide")); window.dispatchEvent(new Event("pageshow")); });
    await expect(page.locator("#names")).toHaveValue("");
    await expect(page.locator("#print-sheets")).toBeDisabled();
    expect(errors).toEqual([]);
  });
}

/* ---------- Little books ---------- */
for (const language of ["en", "de", "ar"]) {
  test(`${language} little books have their pages in order once the paper is folded`, async ({ page, request }) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const address = `${tool}${PAGES[language]}worksheets/books/`;
    await page.goto(address, { waitUntil: "load" });
    await expect(page.locator("html")).toHaveAttribute("lang", language);
    await expect(page.locator(".pa-book-sheet")).toHaveCount(1);
    await page.locator("#choose-all").click();
    const stories = await page.evaluate((code) => Object.values(window.PhonicsContent[code].stories).map((story) => ({ title: story.title, pages: story.pages.map((item) => item.text), questions: story.questions.map((item) => item.text) })), language);
    await expect(page.locator(".pa-book-sheet")).toHaveCount(stories.length);
    // Where every page really lies on the paper, measured from the drawing.
    const sheets = await page.locator(".pa-book-sheet").evaluateAll((all) => all.map((sheet) => {
      const paper = sheet.getBoundingClientRect();
      return [...sheet.querySelectorAll("[data-page]")].map((group) => {
        const matrix = group.getCTM();
        const box = group.getBoundingClientRect();
        const column = ((box.left + box.right) / 2 - paper.left) / paper.width * 4;
        const row = ((box.top + box.bottom) / 2 - paper.top) / paper.height * 2;
        const inside = box.left >= paper.left + Math.floor(column) * paper.width / 4 + 2 && box.right <= paper.left + Math.ceil(column) * paper.width / 4 - 2 && box.top >= paper.top + Math.floor(row) * paper.height / 2 && box.bottom <= paper.top + Math.ceil(row) * paper.height / 2;
        const lines = [];
        group.querySelectorAll("text").forEach((node) => lines.push(node.textContent));
        return { number: Number(group.dataset.page), column: Math.floor(column), row: Math.floor(row), upsideDown: matrix.a < 0 && matrix.d < 0, inside, text: lines.join(" ") };
      });
    }));
    sheets.forEach((places, index) => {
      expect(places.filter((place) => !place.inside), stories[index].title).toEqual([]);
      const at = (row, column) => places.find((place) => place.row === row && place.column === column);
      // The cut frees the two middle pages of each row, so the eight pages form a ring: along the lower row,
      // over the fold at its end, back along the upper row and over the fold at the start. Reading walks that ring.
      const ring = [[1, 0], [1, 1], [1, 2], [1, 3], [0, 3], [0, 2], [0, 1], [0, 0]].map(([row, column]) => at(row, column));
      const walk = language === "ar" ? [...ring].reverse() : ring;
      const cover = walk.findIndex((place) => place.number === 1);
      expect([...walk.slice(cover), ...walk.slice(0, cover)].map((place) => place.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      // The cover lies in the middle of the ring, so the fold beside it becomes the spine.
      expect(at(1, language === "ar" ? 2 : 1).number).toBe(1);
      // Folded lengthwise, the upper row hangs behind the lower one: only there must it stand on its head.
      places.forEach((place) => expect(place.upsideDown).toBe(place.row === 0));
      // An open book shows 2-3, 4-5 and 6-7, the earlier page on the side where reading starts.
      for (const first of [2, 4, 6]) {
        const [left, right] = [first, first + 1].map((number) => places.find((place) => place.number === number));
        if (left.row !== right.row) continue;
        const forward = (right.column - left.column) * (left.row === 0 ? -1 : 1);
        expect(forward).toBe(language === "ar" ? -1 : 1);
      }
      // The pages hold the story in order.
      const text = (number) => places.find((place) => place.number === number).text;
      expect(text(1)).toContain(stories[index].title);
      stories[index].pages.forEach((words, i) => expect(text(i + 2)).toContain(words));
      const rest = Array.from({ length: 6 - stories[index].pages.length - 1 }, (_, i) => text(stories[index].pages.length + 2 + i)).join(" ");
      stories[index].questions.forEach((words) => expect(rest).toContain(words));
    });
    // The cut runs exactly between the four middle pages and touches no other.
    const cut = await page.locator(".pa-cut-line").first().evaluate((line) => ["x1", "x2", "y1", "y2"].map((name) => Number(line.getAttribute(name))));
    expect(cut).toEqual([742.5, 2227.5, 1050, 1050]);
    const pictures = new Set(await page.locator(".pa-book-sheet image").evaluateAll((images) => images.map((image) => image.getAttribute("href"))));
    for (const src of pictures) expect((await request.head(new URL(src, `http://127.0.0.1:8000${address}`).href)).status(), src).toBe(200);
    const pdf = await page.pdf({ preferCSSPageSize: true });
    expect(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)).toHaveLength(stories.length);
    // On paper the drawing fills the upright page exactly, whatever page size the browser supports.
    await page.emulateMedia({ media: "print" });
    const printed = await page.locator(".pa-wide").first().evaluate((wide) => {
      const paper = wide.getBoundingClientRect();
      const sheet = wide.firstElementChild.getBoundingClientRect();
      return ["left", "top", "right", "bottom"].map((side) => Math.abs(paper[side] - sheet[side]));
    });
    printed.forEach((gap) => expect(gap).toBeLessThan(1));
    await page.emulateMedia({ media: "screen" });
    await page.goto(`${address}#items=2,4`, { waitUntil: "load" });
    await page.reload({ waitUntil: "load" });
    await expect(page.locator(".pa-book-sheet")).toHaveCount(2);
    await page.locator("#choose-none").click();
    await expect(page.locator("#print-sheets")).toBeDisabled();
    expect(errors).toEqual([]);
  });
}

test("printing waits until every picture of the book has arrived", async ({ page }) => {
  let arrived = 0;
  await page.route(/\/pics\/\w+\.webp$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.continue();
  });
  page.on("requestfinished", (request) => { if (/\/pics\//.test(request.url())) arrived += 1; });
  await page.exposeFunction("printed", () => arrived);
  await page.goto(`${tool}worksheets/books/#items=4`, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => { window.print = async () => { window.arrivedAtPrint = await window.printed(); }; });
  await page.locator("#print-sheets").click();
  expect(await page.evaluate(() => window.arrivedAtPrint)).toBeUndefined();
  await page.waitForFunction(() => window.arrivedAtPrint !== undefined);
  const needed = await page.locator(".pa-book-sheet image").evaluateAll((images) => new Set(images.map((image) => image.getAttribute("href")).filter((src) => src.includes("pics/"))).size);
  expect(await page.evaluate(() => window.arrivedAtPrint)).toBeGreaterThanOrEqual(needed);
});

test("names and little books are linked from the game and between the pages to print", async ({ page }) => {
  for (const language of ["en", "de", "ar"]) {
    for (const [target, count] of [["name/", 1], ["books/", 1]]) {
      await page.goto(`${tool}${PAGES[language]}`, { waitUntil: "domcontentloaded" });
      await page.locator("#grownups summary").click();
      await page.locator(`#grownups [data-sheets="${target}"]`).click();
      await page.waitForURL(`**${tool}${PAGES[language]}worksheets/${target}`);
      await expect(page.locator(".pa-sheet")).toHaveCount(count);
      const own = `https://adamdjellouli.com${tool}${PAGES[language]}worksheets/${target}`;
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", own);
      expect(await page.locator('link[rel="alternate"][hreflang]').evaluateAll((links) => links.map((link) => link.href))).toEqual([...Object.values(PAGES), ""].map((path) => `https://adamdjellouli.com${tool}${path}worksheets/${target}`));
      expect(await page.locator('script[src*="adsbygoogle"]').count()).toBe(0);
      const links = await page.locator("main a").evaluateAll((all) => all.map((link) => link.href));
      for (const link of links) expect((await page.request.head(link)).status(), link).toBe(200);
      expect(links.filter((link) => link.endsWith(`${tool}${PAGES[language]}worksheets/`)).length).toBeGreaterThan(0);
    }
  }
});

test("no picture on the map or in the header is missing", async ({ page }) => {
  for (const address of ["", "de/", "ar/"]) {
    await page.goto(`${tool}${address}`, { waitUntil: "load" });
    await expect(page.locator(".pa-node-finn")).toHaveCount(1);
    const broken = await page.locator("#phonics-app img").evaluateAll((images) => Promise.all(images.map((image) => { image.loading = "eager"; return image.decode().then(() => "", () => image.getAttribute("src")); })));
    expect(broken.filter(Boolean)).toEqual([]);
  }
});

/* ---------- One size for everything: the app grows and shrinks with the screen ---------- */
const SCREENS = [[360, 740], [390, 844], [844, 390], [820, 1180], [1024, 768], [1366, 768], [1920, 1080], [2560, 1440]];
const BOARD = "#stage :is(.pa-card, .pa-big-letter, .pa-letter-option, .pa-hunt-cell, .pa-word-option, .pa-slot, .pa-tile, .pa-read-tile, .pa-sentence, .pa-question, .pa-stars-big, .pa-sticker, .pa-reward p, .pa-reward h2)";
// How far the pieces reach across the room they have, and whether each stays inside it.
const board = (page) => page.locator(BOARD).evaluateAll((nodes) => {
  const room = document.querySelector("#stage").getBoundingClientRect();
  const boxes = nodes.map((node) => node.getBoundingClientRect()).filter((box) => box.width);
  const reach = (from, to) => Math.max(...boxes.map((box) => box[to])) - Math.min(...boxes.map((box) => box[from]));
  const play = document.querySelector("#play");
  return {
    wide: reach("left", "right") / room.width,
    high: reach("top", "bottom") / room.height,
    outside: boxes.filter((box) => box.left < room.left - 1 || box.right > room.right + 1 || box.top < room.top - 1 || box.bottom > room.bottom + 1).length,
    scrolls: play.scrollHeight > play.clientHeight + 1 || play.scrollWidth > play.clientWidth + 1,
    smallest: Math.min(...[...document.querySelectorAll("#stage button:not(.pa-word), #play-foot button")].map((node) => Math.min(node.offsetWidth, node.offsetHeight)))
  };
});

for (const language of ["en", "de", "ar"]) {
  test(`${language}: every kind of task fills the screen at every size without scrolling`, async ({ page }) => {
    test.setTimeout(120000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${tool}${PAGES[language]}`, { waitUntil: "load" });
    await page.locator("#sound-toggle").click();
    await unlockAll(page);
    // A window in full screen cannot be resized.
    await page.locator("#auto-fullscreen").uncheck();
    const small = await page.evaluate((code) => window.PhonicsContent[code].paths.letters.levels.findIndex((level) => level.kind === "small"), language);
    const seen = new Set();
    for (const [path, level] of [["letters", 1], ["letters", small], ["words", 9], ["words", 10], ["stories", 0], ["stories", 2], ["stories", 4], ["stories", 1]]) {
      await openLevel(page, path, level);
      for (let guard = 0; guard < 12; guard += 1) {
        const type = await taskType(page);
        if (!seen.has(type)) {
          seen.add(type);
          for (const [width, height] of SCREENS) {
            await page.setViewportSize({ width, height });
            await expect.poll(async () => {
              const found = await board(page);
              return found.outside === 0 && !found.scrolls && found.smallest >= 44 && Math.max(found.wide, found.high) > 0.85 ? "fills" : JSON.stringify(found);
            }, { message: `${type} at ${width}x${height}`, timeout: 4000 }).toBe("fills");
          }
        }
        if (type === "reward") break;
        await solve(page);
      }
      await page.locator("#close-play").click();
    }
    expect([...seen].sort()).toEqual(["build", "cloze", "hunt", "match", "matchCase", "meet", "missing", "order", "pickLetter", "pickPicture", "question", "read", "reward", "sentencePic", "story"]);
  });
}

test("icons, stones and text of the start page grow together with the screen", async ({ page }) => {
  const sizes = async (width, height) => {
    await page.setViewportSize({ width, height });
    await page.goto(tool, { waitUntil: "load" });
    return page.evaluate(() => Object.fromEntries([".pa-path-icon", ".pa-welcome-finn", ".pa-node:not(.is-current) button", ".pa-lock", "#play-next", ".pa-header h1", ".pa-map"].map((selector) => [selector, document.querySelector(selector).getBoundingClientRect().height])));
  };
  const laptop = await sizes(1280, 720);
  const monitor = await sizes(2560, 1440);
  for (const [selector, height] of Object.entries(laptop)) expect(monitor[selector] / height, selector).toBeCloseTo(2, 1);
});

test("Finn stands beside his bubble, and both share the edges of the page", async ({ page }) => {
  for (const language of ["en", "ar"]) {
    for (const [width, height] of [[390, 844], [1366, 768], [2560, 1440]]) {
      await page.setViewportSize({ width, height });
      await page.goto(`${tool}${PAGES[language]}`, { waitUntil: "load" });
      const gap = await page.evaluate(() => {
        const [finn, bubble] = [".pa-welcome-finn", ".pa-bubble"].map((selector) => document.querySelector(selector).getBoundingClientRect());
        return Math.max(bubble.left - finn.right, finn.left - bubble.right) / Math.min(innerWidth, innerHeight);
      });
      expect(gap, `${language} ${width}`).toBeGreaterThan(0);
      expect(gap, `${language} ${width}`).toBeLessThan(0.06);
    }
  }
});

for (const language of ["en", "de", "ar"]) {
  test(`${language}: the map says where the child is and nothing covers the signs`, async ({ page }) => {
    // The child stands at the edges and in the middle of the map, and on lower rows below the stars of others.
    for (const finished of [0, 2, 3, 5, 13]) {
      await page.addInitScript(([storageKey, count]) => {
        const paths = { letters: Object.fromEntries(Array.from({ length: count }, (_, i) => [i, 2])), words: {}, stories: {} };
        const journey = { paths, stats: {} };
        localStorage.setItem(storageKey, JSON.stringify({ version: 4, language: "en", path: "letters", sound: true, journeys: { en: journey, de: journey, ar: journey } }));
      }, [key, finished]);
      for (const [width, height] of [[320, 640], [390, 844], [820, 1180], [1366, 768], [2560, 1440]]) {
        await page.setViewportSize({ width, height });
        await page.goto(`${tool}${PAGES[language]}`, { waitUntil: "load" });
        await expect(page.locator(".pa-node.is-current")).toHaveCount(1);
        await expect(page.locator(".pa-node.is-current .pa-node-here")).toHaveText({ en: "You are here", de: "Du bist hier", ar: "أنت هنا" }[language]);
        await expect(page.locator(`[data-level="${finished}"]`)).toHaveAttribute("aria-current", "step");
        // A computer that blocks web fonts may show the signs in a much wider letter.
        if (finished === 13 && width >= 820) await page.addStyleTag({ content: '.pa .pa-node-label { font-family: "DejaVu Sans", Verdana, sans-serif !important; letter-spacing: .02em }' });
        const covered = await page.evaluate(() => [...document.querySelectorAll(".pa-node button")].filter((stone) => {
          const number = stone.querySelector(".pa-node-number").getBoundingClientRect();
          return [...stone.querySelectorAll(".pa-node-letters > span")].some((letters) => {
            const box = letters.getBoundingClientRect();
            // Letters have air around them in their box, so only a clear overlap counts.
            const size = stone.offsetWidth;
            return Math.min(box.right, number.right) - Math.max(box.left, number.left) > size * 0.04 && Math.min(box.bottom, number.bottom) - Math.max(box.top, number.top) > size * 0.07;
          });
        }).map((stone) => stone.getAttribute("aria-label")));
        expect(covered, `letters under a number at ${width}`).toEqual([]);
        const clash = await page.evaluate(() => {
          const map = document.querySelector("#level-map").getBoundingClientRect();
          // The words themselves count, not the box around them: a long word can stick out of its box.
          const box = (node) => {
            if (!node.matches(".pa-node-label, .pa-node-here")) return node.getBoundingClientRect();
            const range = document.createRange();
            range.selectNodeContents(node);
            return range.getBoundingClientRect();
          };
          const meets = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
          const here = document.querySelector(".pa-node.is-current");
          const signs = [here.querySelector(".pa-node-here"), here.querySelector(".pa-node-finn"), ...document.querySelectorAll(".pa-node-label, .is-done .pa-stars")].filter((node) => node.offsetWidth || node.width);
          return signs.flatMap((sign) => {
            const found = [];
            if (box(sign).left < map.left || box(sign).right > map.right || box(sign).top < map.top) found.push(`${sign.className} leaves the map`);
            for (const stone of document.querySelectorAll(".pa-node button, .pa-node-number")) {
              if (!sign.parentElement.contains(stone) && meets(box(sign), box(stone))) found.push(`${sign.className} meets ${stone.className || stone.dataset.level}`);
            }
            if (sign.matches(".pa-node-finn")) for (const other of signs) {
              if (!sign.parentElement.contains(other) && meets(box(sign), box(other))) found.push(`Finn covers ${other.className}`);
            }
            return found;
          });
        });
        expect(clash, `${finished} finished at ${width}`).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
      }
    }
  });
}

test("on a phone held sideways every button of the start page is on the screen", async ({ page }) => {
  for (const language of ["en", "de", "ar"]) {
    for (const [width, height] of [[667, 375], [740, 360], [844, 390], [932, 430]]) {
      await page.setViewportSize({ width, height });
      await page.goto(`${tool}${PAGES[language]}`, { waitUntil: "load" });
      for (const control of await page.locator(".pa-language a, #sound-toggle, .pa-tools .pa-sticker-button, .pa-path-tab, .pa-welcome .pa-play-button").all()) {
        const box = await control.boundingBox();
        expect(box.x, `${language} ${width}`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `${language} ${width}`).toBeLessThanOrEqual(width);
        expect(box.y, `${language} ${width}`).toBeLessThan(height - 40);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    }
  }
});

test("when a whole path is done, Finn stands at the castle at the end of the road", async ({ page }) => {
  await page.addInitScript((storageKey) => {
    const every = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [i, 3]));
    const journey = { paths: { letters: every, words: every, stories: every }, stats: {} };
    localStorage.setItem(storageKey, JSON.stringify({ version: 4, language: "en", path: "letters", sound: true, journeys: { en: journey, de: journey, ar: journey } }));
  }, key);
  await page.goto(`${tool}${PAGES.ar}`, { waitUntil: "load" });
  await expect(page.locator(".pa-node.is-current")).toHaveCount(0);
  await expect(page.locator(".pa-scene.is-goal .pa-node-finn")).toHaveCount(1);
  // Arabic has no capitals, so its map shows a joined letter where the others show "Aa".
  await expect(page.locator(".pa-kind-small .pa-node-letters").first()).toHaveText("\u0640\u0628\u0640");
});

test("the board stays still when an answer is right, and Next appears below it", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await start(page);
  await unlockAll(page);
  await openLevel(page, "words", 9);
  const places = () => page.locator("#stage .pa-card, #stage .pa-slot, #stage .pa-tile").evaluateAll((nodes) => nodes.map((node) => [node.offsetLeft, node.offsetTop, node.offsetWidth].join()));
  while ((await taskType(page)) !== "build") await solve(page);
  const before = await places();
  const target = (await page.locator("#slots").getAttribute("data-target")).split("|");
  for (const piece of target) await page.locator(".pa-tile:not(:disabled)").filter({ hasText: exact(piece) }).first().click();
  await expect(page.locator("#play-foot #task-next")).toBeInViewport({ ratio: 1 });
  expect(await places()).toEqual(before);
});

test("the speaker on a picture card shows its icon", async ({ page }) => {
  await start(page);
  await openLevel(page, "letters", 0);
  while ((await taskType(page)) !== "pickPicture") await solve(page);
  for (const icon of await page.locator(".pa-hear > span").all()) expect((await icon.boundingBox()).width).toBeGreaterThan(15);
});

test("the pictures are large enough for a card on a big monitor", async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1440 });
  await page.goto(tool, { waitUntil: "load" });
  await page.locator("#sound-toggle").click();
  await unlockAll(page);
  await openLevel(page, "words", 0);
  while ((await taskType(page)) !== "match") {
    if ((await taskType(page)) === "reward") await page.locator("#reward-again").click();
    else await solve(page);
  }
  const image = page.locator("#prompt-picture img");
  await image.evaluate((node) => node.decode());
  // A little enlargement does not show; more than that looks blurred.
  expect(await image.evaluate((node) => node.clientWidth / node.naturalWidth)).toBeLessThan(1.5);
});

test("the preview stands beside the choices on a wide screen and below them on a phone", async ({ page }) => {
  for (const kind of ["", "name/", "books/"]) {
    for (const [width, beside] of [[390, false], [1366, true], [2560, true]]) {
      await page.setViewportSize({ width, height: Math.round(width * (beside ? 0.5625 : 2)) });
      await page.goto(`${tool}worksheets/${kind}`, { waitUntil: "load" });
      await expect(page.locator(".pa-sheet").first()).toBeVisible();
      const [controls, sheet] = await Promise.all([".pa-sheets-controls", ".pa-sheet"].map((selector) => page.locator(selector).first().boundingBox()));
      if (beside) expect(sheet.x, `${kind} ${width}`).toBeGreaterThan(controls.x + controls.width);
      else expect(sheet.y, `${kind} ${width}`).toBeGreaterThan(controls.y + controls.height);
    }
  }
});

test("on a wide screen the button to print is in view at every point of the page", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  for (const language of ["en", "de", "ar"]) {
    await page.goto(`${tool}${PAGES[language]}worksheets/`, { waitUntil: "load" });
    await page.locator("#choose-all").click();
    await expect(page.locator(".pa-sheet").nth(20)).toBeAttached();
    for (const at of [0, 0.02, 0.1, 0.5, 0.9]) {
      await page.evaluate((part) => window.scrollTo(0, part * document.querySelector("#sheets").getBoundingClientRect().height), at);
      await expect(page.locator("#print-sheets"), `${language} ${at}`).toBeInViewport({ ratio: 1 });
    }
    // At the end of the page the choices stop above the text for parents.
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
    const [panel, about] = await Promise.all([".pa-sheets-controls", ".pa-about"].map((selector) => page.locator(selector).boundingBox()));
    expect(panel.y + panel.height).toBeLessThanOrEqual(about.y);
    await page.evaluate(() => window.scrollTo({ top: document.querySelector("#sheets").offsetHeight / 2, behavior: "instant" }));
    // Every choice can be reached: with the page scrolled a little, the last one stands above the button.
    const [last, button] = await Promise.all(["#choice .pa-chip:last-child", "#print-sheets"].map((selector) => page.locator(selector).boundingBox()));
    expect(last.y + last.height).toBeLessThanOrEqual(button.y);
    expect(last.y).toBeGreaterThanOrEqual(0);
  }
  // Short choices stay below the menu of the site.
  await page.goto(`${tool}worksheets/books/`, { waitUntil: "load" });
  await page.locator("#choose-all").click();
  await page.evaluate(() => window.scrollTo({ top: 900, behavior: "instant" }));
  const [menu, books] = await Promise.all(["body > nav", ".pa-sheets-controls"].map((selector) => page.locator(selector).boundingBox()));
  expect(books.y).toBeGreaterThanOrEqual(menu.y + menu.height);
});

test("nothing on the page moves while fonts, pictures and scripts are still loading", async ({ browser }) => {
  test.setTimeout(90000);
  // The same limit as in layout-shift.spec.js.
  for (const address of ["", "de/", "ar/", "worksheets/", "de/worksheets/books/", "ar/worksheets/name/"]) {
    for (const [width, height] of [[390, 844], [844, 390], [1366, 768]]) {
      const page = await browser.newPage({ viewport: { width, height } });
      await page.route("**/*", async (route) => {
        const request = new URL(route.request().url());
        if (!["127.0.0.1", "localhost"].includes(request.hostname)) return route.abort();
        if (/\.(woff2|js|svg|webp)$/.test(request.pathname)) await new Promise((resolve) => setTimeout(resolve, 250));
        return route.continue();
      });
      await page.addInitScript(() => {
        window.shifts = [];
        new PerformanceObserver((list) => list.getEntries().forEach((entry) => window.shifts.push(entry.value))).observe({ type: "layout-shift", buffered: true });
      });
      await page.goto(`${tool}${address}`);
      await page.waitForTimeout(900);
      expect(await page.evaluate(() => window.shifts.reduce((sum, value) => sum + value, 0)), `${address} ${width}`).toBeLessThan(0.03);
      await page.close();
    }
  }
});
