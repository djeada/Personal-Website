// The projects page: its clips, its section menu and the anchors other pages link to.
const fs = require("node:fs");
const path = require("node:path");
const { expect, test } = require("@playwright/test");

const PAGE = "/core/projects.html";
const playing = page => page.evaluate(() => [...document.querySelectorAll(".pj video")].filter(video => !video.paused).length);

test("clips are added only when they scroll into view, and one button stops them all", async ({ page }) => {
  await page.goto(PAGE);
  await expect.poll(() => playing(page)).toBeGreaterThan(0);
  expect(await page.locator(".pj video").count()).toBeLessThan(4);

  const button = page.locator("#pj-motion");
  await expect(button).toHaveText("Pause clips");
  await button.click();
  await expect(button).toHaveText("Play clips");
  await expect.poll(() => playing(page)).toBe(0);

  await page.locator("#games").scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  expect(await playing(page)).toBe(0);

  await button.click();
  await expect.poll(() => playing(page)).toBeGreaterThan(0);
});

test("with reduced motion nothing plays until it is asked to", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(PAGE);
  await expect(page.locator("#pj-motion")).toHaveText("Play clips");
  await page.waitForTimeout(400);
  expect(await page.locator(".pj video").count()).toBe(0);
  await page.locator("#pj-motion").click();
  await expect.poll(() => playing(page)).toBeGreaterThan(0);
});

test("a clip starts on the same picture as its still, and both exist", async ({ page }) => {
  await page.goto(PAGE);
  const clips = await page.locator("img[data-clip]").evaluateAll(images => images.map(image => [image.getAttribute("src"), image.dataset.clip]));
  expect(clips.length).toBeGreaterThan(8);
  for (const [still, clip] of clips) {
    expect(clip).toBe(still.replace(".webp", ".mp4"));
    const size = fs.statSync(path.join(__dirname, "../src/core", clip)).size;
    expect(size, clip).toBeLessThan(2.5 * 1024 * 1024);
  }
});

test("the menu marks the section in view and starts at its first entry on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(PAGE);
  expect(await page.locator(".pj-bar ul").evaluate(list => list.scrollLeft)).toBe(0);
  await page.locator('.pj-bar a[href="#archive"]').click();
  await expect(page.locator('.pj-bar a[href="#archive"]')).toHaveAttribute("aria-current", "true");
  await expect(page.locator(".pj-bar [aria-current]")).toHaveCount(1);
});

test("old links into the page still land on a project", async ({ page }) => {
  await page.goto(PAGE);
  for (const id of ["ai", "ai-tempobench", "ai-marklign", "ai-videogenome", "ai-blender", "ai-paraview", "ai-llm-queries", "engine", "standard-of-iron", "courses", "tools", "games", "archive"]) {
    await expect(page.locator(`[id="${id}"]`), id).toHaveCount(1);
  }
});

for (const width of [390, 820, 1366, 2560]) {
  test(`every picture has text for it and nothing sticks out at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(PAGE);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    // the small pictures of the browser games stand beside their own names
    expect(await page.locator('.pj img[alt=""]').evaluateAll(images => images.filter(image => !image.closest(".pj-tiny")).length)).toBe(0);
    const clipped = await page.locator(".pj h2, .pj h3, .pj-text, .pj-links, .pj-code pre").evaluateAll(elements =>
      elements.filter(element => element.scrollWidth > element.clientWidth + 1).map(element => element.textContent.trim().slice(0, 40)));
    expect(clipped).toEqual([]);
  });
}
