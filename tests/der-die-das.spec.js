const { test, expect } = require("@playwright/test");
const fs = require("fs");
const { words } = require("../src/tools/der_die_das/words.json");
const Daily = require("../src/tools/der_die_das/daily.js");

const tool = "/tools/der_die_das/";
const LANE = { m: 0, f: 1, n: 2 };
const snapshot = (page) => page.evaluate(() => window.DDDGame.snapshot());

test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1(?::|\/))/, (route) => route.abort());
});

async function open(page, settings) {
  if (settings) {
    await page.addInitScript((value) => {
      if (!sessionStorage.getItem("ddd-seeded")) {
        localStorage.setItem("ddd:v2", JSON.stringify({ v: 2, settings: value }));
        sessionStorage.setItem("ddd-seeded", "1");
      }
    }, Object.assign({ sound: false, pace: "fast", meaning: "show" }, settings));
  }
  await page.goto(tool, { waitUntil: "domcontentloaded" });
  await expect(page.locator("#startButton")).toBeEnabled();
}

const mode = (page, name) => page.locator("#modeControl .ddd-mode-name").getByText(name, { exact: true }).click();
const openSettings = (page) => page.locator("#settings").evaluate((node) => { node.open = true; });
const waiting = (page) => page.evaluate(() => window.DDDGame.ready());

async function nextWord(page) {
  await page.waitForFunction(() => {
    const s = window.DDDGame && window.DDDGame.snapshot();
    return s && s.status === "playing" && s.word;
  });
  return snapshot(page);
}

// Answers the falling word with the keyboard; returns the word and whether the answer was right.
async function answer(page, { right }) {
  const s = await nextWord(page);
  const lane = right ? LANE[s.articles[0]] : [0, 1, 2].find((i) => !s.articles.includes("mfn"[i]));
  const before = s.answers;
  await page.keyboard.press(String(lane + 1));
  await page.waitForFunction((n) => window.DDDGame.snapshot().answers > n, before);
  return s;
}

test("a right answer scores and explains the word; a miss shows the right box and costs a life", async ({ page }) => {
  await open(page, { mode: "classic", bonus: false });
  await page.locator("#startButton").click();

  const first = await answer(page, { right: true });
  const entry = words.find((row) => row[0] === first.word);
  await expect(page.locator("#lastVerdict")).toHaveText("Right");
  await expect(page.locator("#lastAnswer")).toContainText(first.word);
  await expect(page.locator("#lastAnswer")).toContainText(entry[3]);
  await expect(page.locator("#lastRule")).not.toBeEmpty();
  expect((await snapshot(page)).score).toBeGreaterThan(0);

  const missed = await answer(page, { right: false });
  const state = await snapshot(page);
  expect(state.status).toBe("frozen");
  expect(state.lives).toBe(2);
  await expect(page.locator("#lastVerdict")).toHaveText(/^Not (der|die|das)$/);
  await expect(page.locator("#lastAnswer")).toContainText(missed.word);
  await page.keyboard.press("Space");
  await expect.poll(async () => (await snapshot(page)).status).toBe("playing");
});

test("three misses end a classic game with the words to remember and a replay of them", async ({ page }) => {
  await open(page, { mode: "classic", bonus: false });
  await page.locator("#startButton").click();
  const missed = [];
  for (let i = 0; i < 3; i++) {
    missed.push((await answer(page, { right: false })).word);
    await page.keyboard.press("Enter");
  }
  await expect(page.locator("#overScreen")).toBeVisible();
  await expect(page.locator("#overReason")).toContainText("Out of lives");
  for (const word of missed) await expect(page.locator("#overMissed")).toContainText(word);
  await expect(page.locator("#recap .ddd-mark.is-wrong")).toHaveCount(new Set(missed).size);

  await page.locator("#mistakesButton").click();
  const s = await nextWord(page);
  expect(missed).toContain(s.word);
});

test("a missed word comes back a few words later until it is answered right", async ({ page }) => {
  await open(page, { mode: "practice" });
  await page.locator("#startButton").click();
  const missed = await answer(page, { right: false });
  await page.keyboard.press("Space");
  let comeback = null;
  for (let i = 0; i < 7 && !comeback; i++) {
    const s = await nextWord(page);
    if (s.word === missed.word) comeback = s;
    await answer(page, { right: true });
  }
  expect(comeback).not.toBeNull();
  expect(comeback.source).toBe("retry");
});

test("a plural bonus round follows seven right answers and a right plural adds a life", async ({ page }) => {
  await open(page, { mode: "classic", bonus: true });
  await page.locator("#startButton").click();
  await answer(page, { right: false });
  await page.keyboard.press("Space");
  let bonus = null;
  for (let i = 0; i < 20 && !bonus; i++) {
    await answer(page, { right: true });
    const s = await snapshot(page);
    if (s.status === "bonus") bonus = s;
  }
  expect(bonus).not.toBeNull();
  await expect(page.locator("#bonusForm")).toBeVisible();
  await page.locator("#bonusInput").fill(bonus.bonus);
  await page.keyboard.press("Enter");
  await expect(page.locator("#bonusFeedback")).toHaveClass(/is-right/);
  await expect.poll(async () => (await snapshot(page)).lives).toBe(3);
  await expect.poll(async () => (await snapshot(page)).status).toBe("playing");
});

test("the bonus accepts every noun's plural, also with ae, oe, ue and ss, but not without its umlaut", async ({ page }) => {
  await open(page, {});
  const plurals = words.map((row) => row[2]).filter((plural) => plural && plural !== "-");
  const refused = await page.evaluate((list) => {
    const spell = (text) => text.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue").replace(/ß/g, "ss");
    return list.filter((plural) => ![plural, `die ${plural}`, spell(plural), plural.toLowerCase()].every((guess) => window.DDDGame.samePlural(guess, plural)));
  }, plurals);
  expect(plurals).toContain("Frauen");
  expect(refused).toEqual([]);
  expect(await page.evaluate(() => window.DDDGame.samePlural("Hauser", "Häuser"))).toBe(false);
});

test("time attack shows the clock and a wrong box costs three seconds", async ({ page }) => {
  await open(page, { mode: "time", bonus: false });
  await page.locator("#startButton").click();
  await expect(page.locator("#hudTimeBox")).toBeVisible();
  const before = (await nextWord(page)).clock;
  await answer(page, { right: false });
  const after = (await snapshot(page)).clock;
  expect(before - after).toBeGreaterThanOrEqual(3);
  expect(before - after).toBeLessThan(6);
});

test("a practice round ends after twenty words with a summary", async ({ page }) => {
  test.slow(); // plays a whole round
  await open(page, { mode: "practice", bonus: false });
  await page.locator("#startButton").click();
  for (let i = 0; i < 20; i++) await answer(page, { right: true });
  await expect(page.locator("#overScreen")).toBeVisible();
  await expect(page.locator("#overReason")).toContainText("Practice complete");
  await expect(page.locator("#recap .ddd-recap-list > li")).toHaveCount(20);
});

test("time attack ends when the clock runs out", async ({ page }) => {
  test.slow(); // plays a whole round
  await page.clock.install();
  await open(page, { mode: "time", bonus: false });
  await page.locator("#startButton").click();
  // The clock stops while a correction is on screen, so 60 seconds of play take longer.
  for (let i = 0; i < 20 && !(await page.locator("#overScreen").isVisible()); i++) await page.clock.runFor(10000);
  await expect(page.locator("#overScreen")).toBeVisible();
  await expect(page.locator("#overReason")).toContainText("Time's up");
});

test("pausing stops the word and Escape resumes it", async ({ page }) => {
  await open(page, { mode: "classic" });
  await page.locator("#startButton").click();
  await nextWord(page);
  await page.keyboard.press("Escape");
  await expect(page.locator("#pauseScreen")).toBeVisible();
  const paused = await snapshot(page);
  await page.waitForTimeout(400);
  expect((await snapshot(page)).word).toBe(paused.word);
  expect((await snapshot(page)).status).toBe("paused");
  await page.keyboard.press("Escape");
  await expect(page.locator("#pauseScreen")).toBeHidden();
  expect((await snapshot(page)).status).toBe("playing");
});

test("progress and best scores survive a reload", async ({ page }) => {
  await open(page, { mode: "classic", bonus: false });
  await page.locator("#startButton").click();
  for (let i = 0; i < 3; i++) await answer(page, { right: true });
  await page.keyboard.press("Escape");
  await page.locator("#quitButton").click();
  const score = Number(await page.locator("#overTitle").textContent());
  expect(score).toBeGreaterThan(0);
  await page.reload();
  await expect(page.locator("#startButton")).toBeEnabled();
  await expect(page.locator("#modeBest")).toHaveText(`Best ${score}`);
  await expect(page.locator("#progressView .ddd-figures dd").first()).toHaveText("3");
});

test("practising a rule plays the words of that rule", async ({ page }) => {
  await open(page, {});
  await page.locator(".ddd-rule").filter({ hasText: "-ung" }).getByRole("button", { name: "Practise -ung" }).click();
  const s = await nextWord(page);
  const exceptions = new Set(["Sprung", "Ursprung", "Schwung", "Vorsprung", "Aufschwung", "Absprung"]);
  expect(s.word.endsWith("ung") || exceptions.has(s.word)).toBe(true);
});

test("on a phone, tapping a box answers and nothing overflows", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.route(/^https?:\/\/(?!127\.0\.0\.1(?::|\/))/, (route) => route.abort());
  await open(page, { mode: "classic" });
  await page.locator("#startButton").tap();
  const s = await nextWord(page);
  // Start scrolls the board into view; the tap comes when it has stopped.
  let box = null;
  await expect.poll(async () => {
    const last = box && box.y;
    box = await page.locator("#gameCanvas").boundingBox();
    return box.y === last;
  }, { intervals: [120] }).toBe(true);
  const lane = LANE[s.articles[0]];
  await page.touchscreen.tap(box.x + (box.width / 3) * (lane + 0.5), box.y + box.height - 30);
  await expect.poll(async () => (await snapshot(page)).answers).toBe(1);
  expect((await snapshot(page)).right).toBe(1);
  const width = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(width[0]).toBeLessThanOrEqual(width[1] + 1);
  await context.close();
});

test("the page loads without errors in light and dark mode", async ({ page, context }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => message.type() === "error" && !/ERR_FAILED|net::/.test(message.text()) && errors.push(message.text()));
  await open(page, {});
  await expect(page.locator(".ddd-rule").first()).toBeVisible();
  await context.addCookies([{ name: "darkMode", value: "true", url: "http://127.0.0.1:8000" }]);
  await page.reload();
  await expect(page.locator("body")).toHaveClass(/dark-mode/);
  await page.locator("#startButton").click();
  await nextWord(page);
  expect(errors).toEqual([]);
});

async function answerSentence(page, { right = true } = {}) {
  const s = await snapshot(page);
  const chosen = right ? s.sentence.answer : (s.sentence.family === "definite" ? ["der", "die", "das", "den", "dem", "des"] : ["ein", "eine", "einen", "einem", "einer", "eines"]).find((article) => article !== s.sentence.answer);
  await page.locator("#sentenceInput").fill(chosen);
  await page.locator("#sentenceCheck").click();
  await expect.poll(async () => (await snapshot(page)).answers).toBe(s.answers + 1);
  return s;
}

test("sentence mode switches settings and accepts typed articles with readable feedback", async ({ page }) => {
  await open(page, {});
  await page.locator("#modeControl .ddd-mode-name").filter({ hasText: /^Sentences$/ }).click();
  await openSettings(page);
  await expect(page.locator("#nounSettings")).toBeHidden();
  await expect(page.locator("#sentenceSettings")).toBeVisible();
  await expect(page.locator("#startSummary")).toContainText("48 sentences available");
  await page.locator("#startButton").click();
  await expect(page.locator("#gameCanvas")).toBeHidden();
  await expect(page.locator("#sentenceChoices button")).toHaveCount(6);
  const first = await snapshot(page);
  await page.locator("#sentenceInput").fill("hello");
  await page.keyboard.press("Enter");
  await expect(page.locator("#sentenceValidation")).toContainText("article forms");
  expect((await snapshot(page)).answers).toBe(0);
  await page.locator("#sentenceInput").fill(` ${first.sentence.answer.toUpperCase()} `);
  await page.keyboard.press("Enter");
  await expect(page.locator("#sentenceVerdict")).toHaveText("Right");
  await expect(page.locator("#sentenceExplanation")).toContainText(first.sentence.case[0].toUpperCase() + first.sentence.case.slice(1));
  await expect(page.locator("#sentenceCheck")).toBeDisabled();
  await expect(page.locator("#bonusForm")).toBeHidden();
  expect((await snapshot(page)).score).toBe(10);
  await page.keyboard.press("Enter");
  await expect(page.locator("#sentenceInput")).toBeFocused();
  expect((await snapshot(page)).sentence.id).not.toBe(first.sentence.id);
});

test("sentence mistakes return after three intervening sentences and can be replayed", async ({ page }) => {
  await open(page, { mode: "sentences" });
  await page.locator("#startButton").click();
  const missed = await answerSentence(page, { right: false });
  await expect(page.locator("#sentenceVerdict")).toContainText(`The answer is ${missed.sentence.answer}`);
  await page.locator("#sentenceNext").click();
  for (let i = 0; i < 3; i++) {
    expect((await snapshot(page)).sentence.id).not.toBe(missed.sentence.id);
    await answerSentence(page);
    await page.locator("#sentenceNext").click();
  }
  expect((await snapshot(page)).sentence.id).toBe(missed.sentence.id);
  expect((await snapshot(page)).source).toBe("retry");
  await answerSentence(page);
  await page.keyboard.press("Escape");
  await page.locator("#quitButton").click();
  await expect(page.locator("#overMissed")).toContainText("One sentence to remember");
  await page.locator("#mistakesButton").click();
  expect((await snapshot(page)).mode).toBe("sentences");
  expect((await snapshot(page)).sentence.id).toBe(missed.sentence.id);
  expect((await snapshot(page)).budget).toBe(1);
  await answerSentence(page);
  await page.locator("#sentenceNext").click();
  await expect(page.locator("#overReason")).toContainText("Round complete");
});

test("case and article filters persist, a round completes and noun progress stays separate", async ({ page }) => {
  await open(page, { mode: "sentences", articleType: "indefinite", grammaticalCase: "genitive" });
  await expect(page.locator("#startSummary")).toContainText("9 sentences available");
  await page.locator("#startButton").click();
  for (let i = 0; i < 9; i++) {
    const s = await snapshot(page);
    expect(s.sentence.case).toBe("genitive");
    expect(s.sentence.family).toBe("indefinite");
    expect(s.sentence.gender).not.toBe("p");
    await page.locator(`#sentenceChoices button[data-article="${s.sentence.answer}"]`).click();
    await page.locator("#sentenceNext").click();
  }
  await expect(page.locator("#overScreen")).toBeVisible();
  await expect(page.locator("#overReason")).toContainText("Round complete");
  await expect(page.locator("#recap .ddd-recap-list > li")).toHaveCount(9);
  await expect(page.locator("#progressView .ddd-figures dd").first()).toHaveText("0");
  await expect(page.locator("#sentenceProgressSummary")).toContainText("9 answers · 100% accuracy");
  const score = (await snapshot(page)).score;
  await page.reload();
  await expect(page.locator('input[name="mode"][value="sentences"]')).toBeChecked();
  await expect(page.locator("#caseControl")).toHaveValue("genitive");
  await expect(page.locator("#modeBest")).toHaveText(`Best ${score}`);
  await expect(page.locator("#sentenceProgressSummary")).toContainText("9 answers");
  await openSettings(page);
  await page.locator("#articleControl").getByText("Definite", { exact: true }).click();
  await expect(page.locator("#modeBest")).toBeEmpty();
  await expect(page.locator("#startSummary")).toContainText("12 sentences available");
  await page.locator("#modeControl .ddd-mode-name").filter({ hasText: /^Classic$/ }).click();
  await expect(page.locator("#nounSettings")).toBeVisible();
  await expect(page.locator("#sentenceSettings")).toBeHidden();
});

test("a mixed sentence round covers every case and ends after twenty distinct sentences", async ({ page }) => {
  test.slow(); // plays a whole round
  await open(page, { mode: "sentences", articleType: "mixed" });
  await page.locator("#startButton").click();
  await expect(page.locator("#sentenceChoices button")).toHaveCount(12);
  const cases = new Set();
  const families = new Set();
  const ids = new Set();
  for (let i = 0; i < 20; i++) {
    const s = await answerSentence(page);
    cases.add(s.sentence.case);
    families.add(s.sentence.family);
    ids.add(s.sentence.id);
    await page.locator("#sentenceNext").click();
  }
  expect(cases.size).toBe(4);
  expect(families.size).toBe(2);
  expect(ids.size).toBe(20);
  await expect(page.locator("#overScreen")).toBeVisible();
  await expect(page.locator("#recap .ddd-recap-list > li")).toHaveCount(20);
  await expect(page.locator("#mistakesButton")).toBeHidden();
});

test("sentence input pauses with Escape, resumes intact, and fits a phone in both themes", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, { mode: "sentences", articleType: "mixed" });
  for (const dark of [false, true]) {
    await context.addCookies([{ name: "darkMode", value: String(dark), url: "http://127.0.0.1:8000" }]);
    await page.reload();
    await page.locator("#startButton").click();
    const s = await snapshot(page);
    await page.locator("#sentenceInput").fill("dem");
    await page.keyboard.press("Escape");
    await expect(page.locator("#pauseScreen")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#sentenceInput")).toBeFocused();
    await expect(page.locator("#sentenceInput")).toHaveValue("dem");
    expect((await snapshot(page)).sentence.id).toBe(s.sentence.id);
    await page.locator(".ddd-article-reference summary").click();
    await expect(page.locator("#articleReference table")).toHaveCount(2);
    const width = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(width[0]).toBeLessThanOrEqual(width[1] + 1);
  }
});

// The ten nouns of a day, worked out here from the word list as every visitor's browser does.
const entries = words.map(([word, articles, , , level, extra = {}]) => ({
  id: `${word}|${articles}`, word, articles, level, homograph: Boolean(extra.d), variants: (extra.v || "").split("").filter(Boolean),
}));
const dailyWords = (key) => Daily.pick(entries, key).map((entry) => entry.word);
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("ddd:v2")));

async function playDaily(page, count, wrongAt = []) {
  const played = [];
  for (let i = 0; i < count; i++) {
    const s = await answer(page, { right: !wrongAt.includes(i) });
    played.push(s.word);
    if (wrongAt.includes(i)) await page.keyboard.press("Space");
  }
  return played;
}

for (const [width, height] of [[390, 664], [360, 740], [820, 1180], [1024, 768], [1366, 768], [1920, 1080], [2560, 1440]]) {
  test(`the first ${width}x${height} screen is the game: a word waits above the three boxes`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(tool, { waitUntil: "domcontentloaded" });
    await expect(page.locator("#startButton")).toBeEnabled();
    await expect(page.locator("#startButton")).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".ddd-mode")).toHaveCount(5);
    for (const tab of await page.locator(".ddd-mode").all()) await expect(tab).toBeInViewport({ ratio: 1 });
    await expect(page.locator("#settings")).not.toHaveAttribute("open");
    await expect(page.getByRole("heading", { name: /^Der Die Das/ })).toHaveCount(1);
    await expect.poll(async () => (await waiting(page)).settled).toBe(true);
    const seen = await page.evaluate(() => {
      const stage = document.getElementById("stage").getBoundingClientRect();
      const title = document.getElementById("startTitle").getBoundingClientRect();
      const { card, bins } = window.DDDGame.ready();
      return { stageBottom: stage.bottom, cardTop: card[0], gap: title.top - stage.top - card[1], share: (stage.height - bins) / stage.height, wide: stage.width / window.innerWidth };
    });
    expect(seen.stageBottom).toBeLessThanOrEqual(height);
    expect(seen.cardTop).toBeGreaterThanOrEqual(0);
    expect(seen.gap).toBeGreaterThanOrEqual(0);
    expect(seen.share).toBeGreaterThan(0.1);
    expect(seen.wide).toBeGreaterThan(0.55);
  });
}

test("a click on a box answers the waiting word and starts the game", async ({ page }) => {
  await page.goto(tool, { waitUntil: "domcontentloaded" });
  await expect.poll(() => waiting(page)).not.toBeNull();
  const first = await waiting(page);
  const box = await page.locator("#gameCanvas").boundingBox();
  await page.mouse.click(box.x + box.width * (LANE[first.articles[0]] + 0.5) / 3, box.y + box.height - 30);
  await expect.poll(async () => { const s = await snapshot(page); return s && s.right; }).toBe(1);
  await expect(page.locator("#lastAnswer")).toContainText(first.word);
  await expect(page.locator("#modeControl")).toBeHidden();
});

test("the number keys answer the waiting word, also in today's ten", async ({ page }) => {
  await open(page, { mode: "daily" });
  const first = await waiting(page);
  expect(first.word).toBe(dailyWords(Daily.dateKey())[0]);
  await page.keyboard.press(String(LANE[first.articles[0]] + 1));
  await expect.poll(async () => { const s = await snapshot(page); return s && [s.mode, s.answers, s.right]; }).toEqual(["daily", 1, 1]);
});

test("a first visit starts gently and keeps a returning player's settings", async ({ page }) => {
  await page.goto(tool, { waitUntil: "domcontentloaded" });
  const starters = new Set();
  for (let i = 0; i < 6; i++) {
    await page.reload();
    await expect.poll(() => waiting(page)).not.toBeNull();
    starters.add((await waiting(page)).word);
  }
  const easy = "Mann Frau Haus Hund Katze Kind Tisch Tür Buch Apfel Milch Auto Vater Mutter".split(" ");
  expect([...starters].filter((word) => !easy.includes(word))).toEqual([]);
  await openSettings(page);
  await expect(page.locator("#paceControl input:checked")).toHaveValue("relaxed");
  await expect(page.locator("#meaningControl input:checked")).toHaveValue("show");
  await expect(page.locator("#optBonus")).not.toBeChecked();

  await page.evaluate(() => localStorage.setItem("ddd:v2", JSON.stringify({ v: 2, settings: { mode: "time", pace: "fast", meaning: "off", bonus: true } })));
  await page.reload();
  await openSettings(page);
  await expect(page.locator("#paceControl input:checked")).toHaveValue("fast");
  await expect(page.locator("#optBonus")).toBeChecked();
  await expect(page.locator('#modeControl input:checked')).toHaveValue("time");
});

test("a finger can scroll past the waiting board, and an answered word lands quickly at every pace", async ({ page }) => {
  await open(page, { mode: "classic", pace: "relaxed" });
  expect(await page.locator("#gameCanvas").evaluate((node) => getComputedStyle(node).touchAction)).not.toBe("none");
  const first = await waiting(page);
  const start = Date.now();
  await page.keyboard.press(String(LANE[first.articles[0]] + 1));
  await expect.poll(async () => (await snapshot(page)).answers, { intervals: [50] }).toBe(1);
  expect(Date.now() - start).toBeLessThan(1500);
});

test("looking a noun up gives its article, plural, meaning and rule without starting a game", async ({ page }) => {
  await open(page, {});
  const result = page.locator("#lookupResult");
  await page.locator("#lookupInput").fill("Tuer");
  await expect(result.locator(".ddd-lookup-answer")).toHaveText("die Tür");
  await expect(result).toContainText("door");
  await expect(result).toContainText("Plural: die Türen");
  await expect(result).toContainText("No reliable pattern");
  await expect(page).toHaveURL(/\?wort=T%C3%BCr$/);

  await page.locator("#lookupInput").fill("Zeitung");
  await page.keyboard.press("Enter");
  await expect(result.locator(".ddd-lookup-answer")).toHaveText("die Zeitung");
  await expect(result).toContainText("Nouns ending in -ung are feminine");
  await expect(page.locator("#startScreen")).toBeVisible();
  expect(await snapshot(page)).toBeNull();

  await page.locator("#lookupInput").fill("");
  await expect(result).toBeHidden();
  await expect(page).toHaveURL(/der_die_das\/$/);
});

test("the lookup shows every gender of a word, finds plurals and English, and admits what it does not know", async ({ page }) => {
  await open(page, {});
  const result = page.locator("#lookupResult");
  const input = page.locator("#lookupInput");
  await input.fill("See");
  await expect(result.locator(".ddd-lookup-answer")).toHaveCount(2);
  await expect(result).toContainText("lake");
  await expect(result).toContainText("sea");
  await input.fill("Liter");
  await expect(result.locator(".ddd-lookup-answer").first()).toHaveText("der or das Liter");
  await input.fill("die Häuser");
  await expect(result).toContainText("Häuser is a plural");
  await expect(result.locator(".ddd-lookup-answer")).toHaveText("das Haus");
  await input.fill("table");
  await expect(result.locator(".ddd-lookup-answer").first()).toHaveText("der Tisch");
  await input.fill("Gartenzwergtisch");
  await expect(result).toContainText("not among the 6,000 nouns");
  await expect(result).toContainText("If it is a compound that ends in Tisch, it is der");
  await expect(result.locator(".ddd-lookup-answer")).toHaveCount(0);
  await input.fill("Tishc");
  await result.getByRole("button", { name: "Tisch", exact: true }).click();
  await expect(result.locator(".ddd-lookup-answer")).toHaveText("der Tisch");
  await input.fill("<b>x</b>");
  await expect(result.locator("b")).toHaveCount(0);
});

test("a link to a word opens its answer, and its rule can be practised from there", async ({ page }) => {
  await page.goto(`${tool}?wort=Zeitung`, { waitUntil: "domcontentloaded" });
  await expect(page.locator("#lookupInput")).toHaveValue("Zeitung");
  await expect(page.locator("#lookupResult .ddd-lookup-answer")).toHaveText("die Zeitung");
  await page.locator("#lookupResult").getByRole("button", { name: "Practise -ung" }).click();
  expect((await nextWord(page)).mode).toBe("practice");
});

test("using the lookup during a game pauses the falling word", async ({ page }) => {
  await open(page, { mode: "classic" });
  await page.locator("#startButton").click();
  await nextWord(page);
  await page.locator("#lookupInput").focus();
  expect((await snapshot(page)).status).toBe("paused");
  await page.keyboard.type("Tisch 1");
  await expect(page.locator("#lookupInput")).toHaveValue("Tisch 1");
  expect((await snapshot(page)).answers).toBe(0);
});

test("the daily ten plays the day's nouns once, scores them and can be shared", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.clock.setFixedTime(new Date(2027, 0, 5, 10, 0));
  await open(page, { mode: "daily" });
  await expect(page.locator("#startButton")).toHaveText("Start today's ten");
  await openSettings(page);
  await expect(page.locator("#paceControl")).toBeVisible();
  await expect(page.locator("#levelControl")).toBeHidden();
  await page.locator("#startButton").click();
  const played = await playDaily(page, 10, [2, 9]);
  expect(played).toEqual(dailyWords("2027-01-05"));

  await expect(page.locator("#overTitle")).toHaveText("8/10");
  await expect(page.locator("#bonusForm")).toBeHidden();
  await expect(page.locator("#againButton")).toBeHidden();
  await page.locator("#shareButton").click();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toBe("Der Die Das, daily ten, 2027-01-05\n8/10   + + - + + + + + + -\nStreak: 1 day\nhttps://adamdjellouli.com/tools/der_die_das/?daily=1");
  for (const word of played) expect(text).not.toContain(word);

  // A second try on the same day only shows the result again.
  await page.reload();
  await expect(page.locator("#modeBest")).toHaveText("Today 8/10, streak 1");
  await page.locator("#startButton").click();
  await expect(page.locator("#overTitle")).toHaveText("8/10");
  await expect(page.locator("#recap .ddd-mark.is-wrong")).toHaveCount(2);
  expect((await saved(page)).daily.log["2027-01-05"]).toHaveLength(10);

  // The next day brings new nouns and keeps the streak.
  await page.clock.setFixedTime(new Date(2027, 0, 6, 0, 1));
  await page.reload();
  await expect(page.locator("#modeBest")).toHaveText("Not played today, streak 1");
  await page.locator("#startButton").click();
  expect((await nextWord(page)).word).toBe(dailyWords("2027-01-06")[0]);
});

test("a daily ten left halfway continues at the next noun with its answers kept", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 0, 5, 10, 0));
  await page.goto(`${tool}?daily=1`, { waitUntil: "domcontentloaded" });
  await expect(page.locator("#startButton")).toHaveText("Start today's ten");
  await page.locator("#startButton").click();
  await playDaily(page, 3, [1]);
  await page.reload();
  await expect(page.locator("#startSummary")).toContainText("You have answered 3 of 10");
  await page.locator("#startButton").click();
  const s = await nextWord(page);
  expect(s.word).toBe(dailyWords("2027-01-05")[3]);
  expect([s.answers, s.right, s.score]).toEqual([3, 2, 2]);
  await page.keyboard.press("Escape");
  await page.locator("#quitButton").click();
  await expect(page.locator("#overTitle")).toHaveText("2/3");
  await expect(page.locator("#dailyShare")).toBeHidden();
  await page.locator("#againButton").click();
  expect((await nextWord(page)).word).toBe(dailyWords("2027-01-05")[3]);
});

test("old saves and old exports still load, and an export carries the daily results", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 0, 5, 10, 0));
  const old = { v: 2, settings: { sound: false }, progress: { v: 1, words: { "Tisch|m": [1, 5, 1, 1, 0, 4, 0] }, days: { 4: [1, 1] }, best: {} }, best: { "classic:1:normal": 77 }, totals: { games: 1, answers: 1, right: 1, bestStreak: 1 } };
  await page.addInitScript((value) => {
    if (sessionStorage.getItem("seeded")) return;
    localStorage.setItem("ddd:v2", JSON.stringify(value));
    sessionStorage.setItem("seeded", "1");
  }, old);
  await page.goto(tool, { waitUntil: "domcontentloaded" });
  await expect(page.locator("#modeBest")).toHaveText("Best 77");
  await expect(page.locator("#progressView .ddd-figures dd").first()).toHaveText("1");

  const file = (data) => ({ name: "progress.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(data)) });
  await page.locator("#importInput").setInputFiles(file(Object.assign({}, old, { daily: { log: { "2027-01-04": "mfnmfnmfnm", "2027-01-05": "mfnmfnmfnM" } } })));
  await mode(page, "Daily ten");
  await expect(page.locator("#modeBest")).toHaveText("Today 9/10, streak 2");
  await page.locator("#importInput").setInputFiles(file(old));
  await mode(page, "Daily ten");
  await expect(page.locator("#modeBest")).toHaveText("Today 9/10, streak 2");

  const download = page.waitForEvent("download");
  await page.locator("#exportButton").click();
  const data = JSON.parse(fs.readFileSync(await (await download).path(), "utf8"));
  expect(data.v).toBe(2);
  expect(Object.keys(data.daily.log)).toEqual(expect.arrayContaining(["2027-01-04", "2027-01-05"]));
  expect(data.progress.words["Tisch|m"]).toBeTruthy();
});

test("the gender rules can be read without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.route(/^https?:\/\/(?!127\.0\.0\.1(?::|\/))/, (route) => route.abort());
  await page.goto(tool, { waitUntil: "domcontentloaded" });
  const ung = page.locator(".ddd-rule").filter({ hasText: "-ung" }).first();
  await expect(ung).toBeVisible();
  await expect(ung).toContainText(/99% of \d+/);
  await expect(page.locator("#rulesLead")).toContainText("40% are die");
  await context.close();
});

test("lookup answers and the daily result fit a phone in both themes", async ({ page, context }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.clock.setFixedTime(new Date(2027, 0, 5, 10, 0));
  await page.addInitScript(() => localStorage.setItem("ddd:v2", JSON.stringify({ v: 2, settings: { sound: false, mode: "daily" }, daily: { log: { "2027-01-05": "mfnmfnmfnM" } } })));
  for (const dark of [false, true]) {
    await context.addCookies([{ name: "darkMode", value: String(dark), url: "http://127.0.0.1:8000" }]);
    await page.goto(`${tool}?wort=Band`, { waitUntil: "domcontentloaded" });
    await expect(page.locator("#lookupResult .ddd-lookup-answer")).toHaveCount(3);
    await page.locator("#startButton").click();
    await expect(page.locator("#shareText")).toContainText("9/10");
    const width = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(width[0]).toBeLessThanOrEqual(width[1] + 1);
  }
});

const Rules = require("../src/tools/der_die_das/rules.js");
const Lists = require("../src/tools/der_die_das/lists.js");
const Lookup = require("../src/tools/der_die_das/lookup.js");
const contrastAudit = require("./helpers/contrast-audit.js");
const { load } = require("../scripts/der_die_das/rules_block.js");

const listWords = (id) => {
  const entries = load();
  const rules = Rules.create(entries);
  return new Set(Lists.words(Lists.byId(id), entries, rules, Lookup.create(entries, rules).second).map((entry) => entry.word));
};

test("a noun list opens a practice round of twenty nouns from that list", async ({ page }) => {
  await page.goto(`${tool}lists/chen.html`, { waitUntil: "domcontentloaded" });
  await page.getByRole("link", { name: "Practise these nouns" }).click();
  const wanted = listWords("chen");
  const s = await nextWord(page);
  expect([s.mode, s.budget]).toEqual(["practice", 20]);
  const played = [];
  for (let i = 0; i < 6; i++) played.push((await answer(page, { right: true })).word);
  expect(new Set(played).size).toBe(6);
  expect(played.filter((word) => !wanted.has(word))).toEqual([]);
});

test("nouns with two genders are played with their meaning, and an unknown list is ignored", async ({ page }) => {
  await page.goto(`${tool}?list=two-genders`, { waitUntil: "domcontentloaded" });
  const wanted = listWords("two-genders");
  expect(wanted.has((await nextWord(page)).word)).toBe(true);
  await expect(page.locator("#announce")).toContainText(", ");
  await page.goto(`${tool}?list=nothing`, { waitUntil: "domcontentloaded" });
  await expect(page.locator("#startButton")).toBeEnabled();
  expect(await snapshot(page)).toBeNull();
});

test("rules and lookup answers lead to the matching noun list", async ({ page }) => {
  await page.goto(`${tool}?wort=Wohnung`, { waitUntil: "domcontentloaded" });
  const result = page.locator("#lookupResult");
  await expect(result.getByRole("link", { name: "All nouns in -ung" })).toHaveAttribute("href", "lists/ung.html");
  const input = page.locator("#lookupInput");
  await input.fill("Käse");
  await expect(result.getByRole("link", { name: "All nouns in -e" })).toBeVisible();
  await input.fill("Montag");
  await expect(result.getByRole("link", { name: "See the whole list" })).toHaveAttribute("href", "lists/by-meaning.html#days");
  await input.fill("Bumsfidelität");
  await expect(result.getByRole("link", { name: "All nouns in -tät" })).toHaveAttribute("href", "lists/ion-taet.html#taet");
  await input.fill("See");
  await expect(result.getByRole("link", { name: "All nouns with two genders" })).toBeVisible();
  await page.getByRole("link", { name: "List: -schaft" }).click();
  await expect(page).toHaveURL(/lists\/heit-keit-schaft\.html#schaft$/);
  await expect(page.locator("#schaft h2")).toBeInViewport();
});

test("columns of a list can be left blank, and the list prints without the menu on A4", async ({ page }) => {
  await page.goto(`${tool}lists/chen.html`, { waitUntil: "domcontentloaded" });
  const row = page.locator("tr", { hasText: "Mädchen" }).first();
  const article = row.locator(".dl-article b");
  await expect(article).toBeVisible();
  for (const name of ["Article", "Plural", "Meaning"]) await page.getByRole("checkbox", { name }).check();
  await expect(article).toBeHidden();
  await expect(row.locator(".dl-plural span")).toBeHidden();
  await expect(row.locator(".dl-meaning span")).toBeHidden();
  await expect(row.locator("th")).toContainText("Mädchen");
  await page.getByRole("checkbox", { name: "Plural" }).uncheck();
  await expect(row.locator(".dl-plural span")).toBeVisible();

  await page.emulateMedia({ media: "print" });
  for (const part of ["nav", "footer", ".breadcrumbs", ".dl-actions", ".dl-blanks", ".dl-more"]) await expect(page.locator(part).first()).toBeHidden();
  await expect(page.locator("h1")).toBeVisible();
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString("latin1");
  const box = pdf.match(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/);
  expect([Math.round(box[1]), Math.round(box[2])]).toEqual([595, 842]);
  expect((pdf.match(/\/Type\s*\/Page\b/g) || []).length).toBeLessThanOrEqual(3);
});

for (const list of ["index", "ung", "er-erin", "by-meaning", "two-genders", "borrowed-feminine", "masculine-endings"]) {
  test(`the ${list} list page is readable and fits every screen in both themes`, async ({ page, context }) => {
    test.setTimeout(60000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    for (const [width, dark] of [[320, false], [390, true], [1366, false], [1366, true]]) {
      await context.addCookies([{ name: "darkMode", value: String(dark), url: "http://127.0.0.1:8000" }]);
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`${tool}lists/${list}.html`, { waitUntil: "domcontentloaded" });
      expect(await page.evaluate(() => document.body.classList.contains("dark-mode"))).toBe(dark);
      const layout = await page.evaluate(() => ({
        spill: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        clipped: Array.from(document.querySelectorAll("main th, main td")).filter((cell) => cell.scrollWidth > cell.clientWidth + 1).map((cell) => cell.textContent),
        lefts: Array.from(new Set(Array.from(document.querySelectorAll("main > header h1, main > section, main > .dl-actions, main .dl-part > h3, main > .dl-credit")).map((node) => Math.round(node.getBoundingClientRect().left + parseFloat(getComputedStyle(node).paddingLeft))))),
      }));
      expect(layout).toEqual({ spill: 0, clipped: [], lefts: [expect.any(Number)] });
      if (width === 1366) expect(await page.evaluate(contrastAudit)).toEqual([]);
    }
    expect(errors).toEqual([]);
  });
}

test("Enter starts the game while a mode is focused", async ({ page }) => {
  await open(page, { mode: "classic" });
  await page.locator('input[name="mode"][value="practice"]').focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("Enter");
  expect((await nextWord(page)).mode).toBe("practice");
});

test("a suggested word keeps the keyboard focus, and a screen reader hears only the finished word", async ({ page }) => {
  await page.goto(tool, { waitUntil: "domcontentloaded" });
  await expect(page.locator("#startButton")).toBeEnabled();
  await page.evaluate(() => {
    window.said = [];
    const status = document.getElementById("lookupStatus");
    new MutationObserver(() => status.textContent && window.said.push(status.textContent)).observe(status, { childList: true });
  });
  await page.locator("#lookupInput").pressSequentially("Tischen", { delay: 180 });
  await expect.poll(() => page.evaluate(() => window.said.length)).toBe(1);
  expect(await page.evaluate(() => window.said[0])).toContain("Tischen");

  await page.locator("#lookupInput").fill("Tisch");
  const suggestion = page.locator(".ddd-lookup-more button").first();
  const word = await suggestion.textContent();
  await suggestion.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".ddd-lookup-answer").first()).toBeFocused();
  await expect(page.locator(".ddd-lookup-answer").first()).toContainText(word);
});

test("a word copied with soft hyphens is found", async ({ page }) => {
  await page.goto(tool, { waitUntil: "domcontentloaded" });
  await page.locator("#lookupInput").fill("Woh\u00adnung");
  await expect(page.locator(".ddd-lookup-answer")).toHaveText("die Wohnung");
});

test("a second tab keeps the answers given in the first and closes its own run", async ({ context, page }) => {
  await page.goto(`${tool}?daily=1`, { waitUntil: "domcontentloaded" });
  const other = await context.newPage();
  await other.route(/^https?:\/\/(?!127\.0\.0\.1(?::|\/))/, (route) => route.abort());
  await other.goto(`${tool}?daily=1`, { waitUntil: "domcontentloaded" });
  await other.locator("#startButton").click();
  await nextWord(other);
  await page.bringToFront();
  await page.locator("#startButton").click();
  await answer(page, { right: true });
  await answer(page, { right: true });
  await expect(other.locator("#startScreen")).toBeVisible();
  await expect(other.locator("#startSummary")).toContainText("You have answered 2 of 10");
  await other.evaluate(() => document.getElementById("optPatterns").click());
  const kept = await saved(page);
  expect(Object.values(kept.daily.log)[0]).toHaveLength(2);
  expect(Object.keys(kept.progress.words)).toHaveLength(2);
  expect(kept.settings.patterns).toBe(true);
});

test("forgetting progress during the daily ten starts it again from the first noun", async ({ page }) => {
  await page.goto(`${tool}?daily=1`, { waitUntil: "domcontentloaded" });
  page.on("dialog", (dialog) => dialog.accept());
  await page.locator("#startButton").click();
  const first = (await answer(page, { right: true })).word;
  await answer(page, { right: true });
  await page.locator("#resetButton").evaluate((button) => button.click());
  await expect(page.locator("#startScreen")).toBeVisible();
  await expect(page.locator("#startButton")).toHaveText("Start today's ten");
  await page.locator("#startButton").click();
  const s = await nextWord(page);
  expect([s.word, s.answers]).toEqual([first, 0]);
});

test("a damaged save or export cannot break the page", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("seeded")) localStorage.setItem("ddd:v2", '{"v":2,"progress":{"words":null},"sentenceProgress":7,"best":[],"totals":null,"daily":{"log":null}}');
    sessionStorage.setItem("seeded", "1");
  });
  await page.goto(tool, { waitUntil: "domcontentloaded" });
  await expect(page.locator("#startButton")).toBeEnabled();
  await page.locator("#importInput").setInputFiles({ name: "a.json", mimeType: "application/json", buffer: Buffer.from('{"v":2,"progress":{"words":null}}') });
  await expect(page.locator(".toast").last()).toContainText("not a Der Die Das progress export");
  await page.reload();
  await expect(page.locator("#progressView")).toContainText("Play a round");
  expect(await waiting(page)).not.toBeNull();
  expect(errors).toEqual([]);
});

test("the page says so when the browser cannot save", async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await page.goto(`${tool}?daily=1`, { waitUntil: "domcontentloaded" });
  await page.locator("#startButton").click();
  await answer(page, { right: true });
  await expect(page.locator(".toast")).toHaveCount(1);
  await expect(page.locator(".toast")).toContainText("not saving your progress");
  await page.locator("#pauseButton").click();
  await page.locator("#quitButton").click();
  await expect(page.locator("#overBest")).toContainText("cannot save your answers");
});

test("the daily result turns to the next ten at midnight, and quitting before an answer reads 0/10", async ({ page }) => {
  await page.clock.install({ time: new Date(2027, 0, 5, 23, 50) });
  await page.addInitScript(() => localStorage.setItem("ddd:v2", JSON.stringify({ v: 2, settings: { sound: false, mode: "daily" }, daily: { log: { "2027-01-05": "mfnmfnmfnM" } } })));
  await page.goto(tool, { waitUntil: "domcontentloaded" });
  await page.locator("#startButton").click();
  await expect(page.locator("#overBest")).toHaveText("Streak: 1 day. Ten new nouns after midnight.");
  await expect(page.locator("#againButton")).toBeHidden();
  await page.clock.runFor(11 * 60 * 1000);
  await expect(page.locator("#overBest")).toHaveText("Streak: 1 day. Midnight has passed and today's ten are ready.");
  await page.locator("#againButton").click();
  await page.clock.runFor(1000);
  expect((await snapshot(page)).word).toBe(dailyWords("2027-01-06")[0]);
  await page.locator("#pauseButton").click();
  await page.locator("#quitButton").click();
  await expect(page.locator("#overTitle")).toHaveText("0/10");
  await expect(page.locator("#overBest")).toContainText("Nothing answered yet");
});
