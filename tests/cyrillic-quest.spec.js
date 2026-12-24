const { test, expect } = require("@playwright/test");

const tool = "/tools/cyrillic_quest/";

test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
});

async function open(page, category) {
  await page.goto(tool);
  await expect(page.locator("#word-list button").first()).toBeVisible();
  if (category) await page.click(`[data-category="${category}"]`);
}

const word = (page) => page.locator("#hero-word").evaluate((node) =>
  [...node.querySelectorAll(".hero-part")].map((part) => [...part.querySelectorAll("b")].map((b) => b.textContent).join("")).join(" "));

async function type(page, answer) {
  await page.fill("#answer", answer);
  await page.press("#answer", "Enter");
}

const lit = (page) => page.locator(".alphabet-table tr.is-needed").evaluateAll((rows) => rows.map((row) => row.dataset.letter).join(""));

test("one word at a time: Enter checks, shows the meaning and goes on", async ({ page }) => {
  await open(page);
  expect(await word(page)).toBe("кот");
  await expect(page.locator("#answer")).toBeFocused();
  expect(await lit(page)).toBe("кот");
  await page.keyboard.type("kot");
  await page.keyboard.press("Enter");
  await expect(page.locator("#feedback")).toHaveText("Correct. kot means cat.");
  await expect(page.locator(".hero-letter.is-right")).toHaveCount(3);
  await page.keyboard.press("Enter");
  await expect(page.locator("#answer")).toHaveValue("");
  expect(await word(page)).toBe("атом");
  // Without Enter the next word comes by itself.
  await type(page, "atom");
  await expect(page.locator("#feedback")).toHaveText(/means atom/);
  await expect.poll(() => word(page), { timeout: 4000 }).toBe("мама");
  // Typing on also starts the next word, with the letter that was typed.
  await type(page, "mama");
  await page.keyboard.type("k");
  expect(await word(page)).toBe("какао");
  await expect(page.locator("#answer")).toHaveValue("k");
});

test("the reader can stop the word from going on by itself", async ({ page }) => {
  await open(page);
  await page.uncheck("#auto-next");
  await type(page, "kot");
  await page.waitForTimeout(2300);
  expect(await word(page)).toBe("кот");
  await page.click("#check");
  expect(await word(page)).toBe("атом");
});

test("a wrong answer shows letter by letter what was off, and keeps the word", async ({ page }) => {
  await open(page, "food");
  await page.locator("#word-list button", { hasText: "сыр" }).click();
  await type(page, "cyp");
  await expect(page.locator(".hero-letter.is-wrong b")).toHaveText(["с", "р"]);
  await expect(page.locator(".hero-letter i")).toHaveText(["c", "y", "p"]);
  await expect(page.locator("#feedback")).toHaveText("Not yet. с reads s, not c; р reads r, not p.");
  await expect(page.locator(".alphabet-table tr.is-off")).toHaveCount(2);
  await expect(page.locator("#answer")).toHaveValue("cyp");
  await page.fill("#answer", "sy");
  await expect(page.locator(".hero-letter.is-wrong")).toHaveCount(0);
  await type(page, "syr");
  await expect(page.locator("#feedback")).toHaveText("Correct. syr means cheese.");
  await expect(page.locator("#correct-count")).toHaveText("0");
  await expect(page.locator("#incorrect-count")).toHaveText("1");
});

test("empty and Cyrillic answers get advice and do not count", async ({ page }) => {
  await open(page);
  await page.click("#check");
  await expect(page.locator("#feedback")).toHaveText(/Type the word first/);
  await type(page, "кот");
  await expect(page.locator("#feedback")).toHaveText(/Use Latin letters/);
  await expect(page.locator("#correct-count")).toBeHidden();
  await expect(page.locator("#incorrect-count")).toBeHidden();
});

test("a hint writes the answer, and the word comes back for repeating", async ({ page }) => {
  await open(page);
  await page.click("#hint");
  await expect(page.locator("#answer")).toHaveValue("kot");
  await expect(page.locator("#feedback")).toHaveText("It means cat. Press Check to go on.");
  await page.keyboard.press("Enter");
  await expect(page.locator("#incorrect-count")).toHaveText("1");
  await expect(page.locator(".progress-track .is-helped")).toHaveCount(1);
});

test("the help can be switched off and stays off", async ({ page }) => {
  await open(page);
  await page.uncheck("#help-letters");
  expect(await lit(page)).toBe("");
  await page.reload();
  await expect(page.locator("#help-letters")).not.toBeChecked();
  expect(await lit(page)).toBe("");
});

test("a category ends with the words to repeat, and only those come back", async ({ page }) => {
  await open(page);
  await page.uncheck("#auto-next");
  const readings = await page.evaluate(() => fetch("words.json").then((r) => r.json()).then((d) =>
    Object.fromEntries(d["first words"].map((w) => [w.cyrillic, w.transliteration]))));
  const total = Object.keys(readings).length;
  const missed = [];
  for (let i = 0; i < total; i += 1) {
    const now = await word(page);
    if (i % 5 === 1) {
      missed.push(now);
      await type(page, "zzz");
    }
    await type(page, readings[now]);
    await page.press("#answer", "Enter");
  }
  await expect(page.locator("#quest-finish h2")).toHaveText("First words finished");
  await expect(page.locator(".finish-line").first()).toHaveText(`You read all ${total} words, ${total - missed.length} of them right at once.`);
  await expect(page.locator(".repeat-list b")).toHaveText(missed);
  await expect(page.locator(".finish-actions button")).toHaveText([`Repeat these ${missed.length} words`, "Next: Food", "Start again"]);

  // The end is remembered too.
  await page.reload();
  await expect(page.locator("#quest-finish h2")).toHaveText("First words finished");

  await page.click(".finish-actions .primary");
  await expect(page.locator("#progress-text")).toHaveText(`Repeat, word 1 of ${missed.length}`);
  const seen = [];
  for (let i = 0; i < missed.length; i += 1) {
    const now = await word(page);
    seen.push(now);
    await type(page, readings[now]);
    await page.press("#answer", "Enter");
  }
  expect(seen).toEqual(missed);
  await expect(page.locator("#quest-finish h2")).toHaveText("Nothing left to repeat");
  await page.click(".finish-actions .primary");
  await expect(page.locator('[data-category="food"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#answer")).toBeFocused();
});

test("progress and category survive a reload, and starting again clears them", async ({ page }) => {
  await open(page, "animals");
  await type(page, "koshka");
  await page.press("#answer", "Enter");
  await page.reload();
  await expect(page.locator('[data-category="animals"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#progress-text")).toHaveText("Word 2 of 20, 1 read");
  await expect(page.locator("#word-list button").first()).toHaveText("кошкаkoshka, cat");
  await page.click("#start-again");
  await expect(page.locator("#progress-text")).toHaveText("Word 1 of 20");
  expect(await word(page)).toBe("кошка");
});

test("damaged saved progress does not stop the page", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("cyrillicQuest", '{"category":"gone","done":7'));
  await open(page);
  expect(await word(page)).toBe("кот");
  await page.addInitScript(() => localStorage.setItem("cyrillicQuest", '{"category":"gone","done":{"food":{"сыр":1}}}'));
  await open(page);
  expect(await word(page)).toBe("кот");
});

test("with a phone's keyboard open the word, the box and its letters are all in view", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 480 });
  await open(page, "activities");
  // The longest text of the tool.
  await page.locator("#word-list button", { hasText: "катание на велосипеде" }).click();
  await page.focus("#answer");
  await page.waitForTimeout(700);
  const boxes = await page.evaluate(() => {
    const menu = document.querySelector("nav").getBoundingClientRect().bottom;
    return ["#hero-word", "#answer", "#needed"].map((id) => {
      const box = document.querySelector(id).getBoundingClientRect();
      return [id, box.top - menu, innerHeight - box.bottom];
    });
  });
  for (const [id, above, below] of boxes) {
    expect(above, `${id} is under the menu bar`).toBeGreaterThanOrEqual(0);
    expect(below, `${id} is below the fold`).toBeGreaterThanOrEqual(0);
  }
});

for (const [width, height] of [[390, 844], [820, 1180], [1366, 768], [1920, 1080], [2560, 1440]]) {
  test(`every word fits its box at ${width} px, and the game is on the first screen`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    const box = await page.locator("#quest-play").boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    for (const category of ["activities", "colors", "countries"]) {
      await page.click(`[data-category="${category}"]`);
      const count = await page.locator("#word-list button").count();
      const clipped = await page.evaluate((total) => {
        const bad = [];
        for (let i = 0; i < total; i += 1) {
          document.querySelectorAll("#word-list button")[i].click();
          document.querySelector("#hint").click();
          const outer = document.querySelector("#hero-word").getBoundingClientRect();
          document.querySelectorAll(".hero-letter").forEach((node) => {
            const inner = node.getBoundingClientRect();
            if (inner.left < outer.left - 1 || inner.right > outer.right + 1 || inner.top < outer.top - 2 || inner.bottom > outer.bottom + 2) bad.push(`${i} ${node.textContent}`);
          });
        }
        return bad;
      }, count);
      expect(clipped, category).toEqual([]);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}

test("the transliterator still turns any text into Latin letters", async ({ page }) => {
  await open(page);
  await page.fill("#cyrillic-input", "Щука и ёж");
  await expect(page.locator("#latin-output")).toHaveValue("Shchuka i yozh");
});
