const { test, expect } = require("@playwright/test");

// What a first-time visitor sees: the tool at work, with the main action on the first screen.
test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
});

const open = (page, name) => page.goto(`/tools/${name}/`, { waitUntil: "load" });

for (const [name, input, output, expected] of [
  ["strip_html", "#input-text", "#output-text", /^Hello Berlin/],
  ["strip_formatting", "#input-text", "#output-text", /Berlin/],
  ["strip_chatgpt_fluff", "#editor-text", "#output-text", /^Weekend in Berlin/],
  ["markdown_to_html", "#input-text", "#output-text", /<h[12]/],
]) {
  test(`${name} opens with a processed example that is easy to replace`, async ({ page }) => {
    await open(page, name);
    const result = page.locator(output);
    const read = () => result.evaluate((element) => ("value" in element ? element.value : element.textContent));
    await expect.poll(read).toMatch(expected);

    // The first click selects the untouched example, so typing replaces it.
    const editor = page.locator(input);
    await editor.click();
    await page.keyboard.type("My own words");
    await expect(editor).toHaveValue("My own words");
    await page.locator("body").click({ position: { x: 5, y: 400 } });
    await editor.click();
    await page.keyboard.press("End");
    await page.keyboard.type(" stay");
    await expect(editor).toHaveValue("My own words stay");
  });
}

test("text compare marks an edited line as changed, not as removed and added", async ({ page }) => {
  await open(page, "diff");
  await page.locator("#text1").fill("one\nthe quick brown fox\nthree");
  await page.locator("#text2").fill("one\nthe slow brown fox\nthree");
  await page.locator("#compare").click();
  await expect(page.locator("#diff-summary")).toHaveText(/1 line changed/);
  await expect(page.locator("#diff-summary")).not.toHaveText(/removed|added/);
});

test("pasting HTML keeps it in the first box and shows its text in the second", async ({ page }) => {
  await open(page, "strip_html");
  await page.locator("#input-text").fill("");
  await page.locator("#input-text").evaluate((box) => {
    box.focus();
    const data = new DataTransfer();
    data.setData("text/plain", "<p>Guten <b>Tag</b></p>");
    const paste = new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true });
    if (box.dispatchEvent(paste)) document.execCommand("insertText", false, data.getData("text/plain"));
  });
  await expect(page.locator("#input-text")).toHaveValue("<p>Guten <b>Tag</b></p>");
  await expect(page.locator("#output-text")).toHaveValue("Guten Tag");
});

test("marked words keep their capital letters", async ({ page }) => {
  await open(page, "duplicate_words");
  await page.locator("#textInput").fill("Berlin is big. Berlin is green.");
  await expect(page.locator("#textDisplay")).toHaveText("Berlin is big. Berlin is green.");
  await expect(page.locator("#duplicateTable tbody tr").first()).toContainText("2");
});

test("the text cleaner leaves times, decimals and web addresses alone", async ({ page }) => {
  await open(page, "strip_chatgpt_fluff");
  await page.locator("#editor-text").fill("Meet at 10:00,then pay 1,000 or 3.14, e.g. at example.com.Yes!");
  await page.locator("#process").click();
  await expect(page.locator("#output-text")).toHaveValue("Meet at 10:00, then pay 1,000 or 3.14, e.g. at example.com. Yes!");
});

test("LaTeX line numbers stay level with their lines on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "latex_renderer");
  await expect(page.locator("#latex-input")).not.toHaveValue("");
  const [text, number] = await page.evaluate(() => [
    parseFloat(getComputedStyle(document.querySelector("#latex-input")).lineHeight),
    document.querySelector("#line-numbers div").getBoundingClientRect().height,
  ]);
  expect(Math.abs(text - number)).toBeLessThan(0.5);
});

for (const [name, board] of [["snake", "#board"], ["tetris", "#board"], ["flappy_bird", "#canvas"], ["ant_colony", "#canvas"], ["futuristic_city", "#canvas-container"]]) {
  test(`${name} fills the height of a large monitor and fits on a laptop`, async ({ page }) => {
    await page.setViewportSize({ width: 2560, height: 1440 });
    await open(page, name);
    expect((await page.locator(board).boundingBox()).height).toBeGreaterThan(1440 * 0.6);
    await page.setViewportSize({ width: 1366, height: 768 });
    await open(page, name);
    const box = await page.locator(board).boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(768);
  });
}

for (const [name, action] of [
  ["neural_oracle", "[data-choice='0']"],
  ["quiz_app", "#startButton"],
  ["flash_cards", "#startButton"],
  ["cyrillic_quest", ".transliteration-input >> nth=0"],
  ["strip_chatgpt_fluff", "#process"],
  ["latex_renderer", "#render-btn"],
]) {
  test(`${name} shows its main action on the first screen of a laptop`, async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await open(page, name);
    await expect(page.locator(action)).toBeInViewport({ ratio: 1 });
  });
}

test("Cyrillic Quest starts without a message and without empty statistics", async ({ page }) => {
  await open(page, "cyrillic_quest");
  const first = page.locator(".transliteration-input").first();
  await expect(first).toBeVisible();
  await expect(page.locator(".toast")).toHaveCount(0);
  await expect(page.locator("#correct-count")).toBeHidden();
  await first.fill("yabloko");
  await first.press("Enter");
  await expect(page.locator("#correct-count")).toBeVisible();
  await expect(page.locator(".result-message").first()).toHaveText("Correct, apple");
  await expect(page.locator(".transliteration-input").nth(1)).toBeFocused();
});
