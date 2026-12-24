const { test, expect } = require("@playwright/test");

const COURSE = "/courses/kurs_podstaw_pythona/";

test.beforeEach(async ({ page }) => {
  await page.route(/googlesyndication|cse\.google/, route => route.abort());
});

const visibleTasks = page => page.locator("#pyk-course .pyk-task-grid > li:not([hidden]) .pyk-task-title");

for (const [name, viewport] of [["a laptop", { width: 1366, height: 800 }], ["a phone", { width: 390, height: 844 }]]) {
  test(`the first task can be started without scrolling on ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto(COURSE);
    await expect(page.locator("#pyk-continue")).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await page.locator("#pyk-continue").click();
    await expect(page).toHaveURL(/01_interakcja_z_konsola_zad_01/);
  });
}

for (const path of ["", "matura.html"]) {
  test(`task cards are laid out in rows on ${path || "the course page"}`, async ({ page }) => {
    await page.goto(COURSE + path);
    const card = page.locator(".pyk-task-card").first();
    await expect(card).toHaveCSS("display", "grid");
    const [title, meta, box, heading] = await Promise.all([
      card.locator(".pyk-task-title").boundingBox(),
      card.locator(".pyk-task-meta").boundingBox(),
      card.boundingBox(),
      page.locator("h1").boundingBox(),
    ]);
    expect(meta.y).toBeGreaterThanOrEqual(title.y + title.height);
    expect(Math.abs(box.x - heading.x)).toBeLessThanOrEqual(1);
  });
}

test("search ignores Polish letters and endings", async ({ page }) => {
  await page.goto(COURSE);
  await page.fill("#pyk-filter-text", "silnia");
  await expect(visibleTasks(page)).toHaveText(["Obliczanie silni liczby", "Silnia"]);
  await page.fill("#pyk-filter-text", "petla");
  const plain = await visibleTasks(page).count();
  await page.fill("#pyk-filter-text", "pętle");
  expect(await visibleTasks(page).count()).toBe(plain);
  expect(plain).toBeGreaterThan(20);
  await page.fill("#pyk-filter-text", "xyzq");
  await expect(page.locator("#pyk-filter-status")).toContainText("Brak zadań");
  await page.locator("#pyk-filter button[type=reset]").click();
  await expect(page.locator(".pyk-chapter:visible")).toHaveCount(26);
  await expect(page.locator(".pyk-chapter[open]")).toHaveCount(1);
});

test("a returning visitor continues where they stopped", async ({ page }) => {
  await page.goto(COURSE);
  await page.evaluate(() => {
    localStorage.setItem("pyk:solved", JSON.stringify(["01_interakcja_z_konsola_zad_01", "04_petla_wprowadzenie_zad_01"]));
    localStorage.setItem("pyk:last", "04_petla_wprowadzenie_zad_01");
  });
  await page.reload();
  await expect(page.locator("#pyk-progress-text")).toHaveText("Rozwiązane: 2 z 324 zadań.");
  await expect(page.locator("#pyk-continue")).toContainText("4.2");
  await expect(page.locator("#rozdzial-4")).toHaveAttribute("open", "");
  await expect(page.locator("#rozdzial-4 .pyk-toc-count")).toHaveText("1/10");
  await page.selectOption("#pyk-filter-level", "1");
  await page.check("#pyk-filter-unsolved");
  await expect(page.locator('#pyk-course li:not([hidden]) [data-slug="04_petla_wprowadzenie_zad_01"]')).toHaveCount(0);
});

test("a chapter link opens that chapter", async ({ page }) => {
  await page.goto(COURSE + "#rozdzial-20");
  await expect(page.locator("#rozdzial-20")).toHaveAttribute("open", "");
  await expect(page.locator("#rozdzial-20 h3")).toBeInViewport();
});

test("the exam page shares progress with the course", async ({ page }) => {
  await page.goto(COURSE + "matura.html");
  await expect(page.locator("h1")).toHaveText("Matura z informatyki w Pythonie");
  await page.evaluate(() => localStorage.setItem("pyk:solved", JSON.stringify(["07_petla_algorytmy_matematyczne_zad_08"])));
  await page.reload();
  await expect(page.locator("#pyk-progress-text")).toContainText("Rozwiązane: 1 z");
  await expect(page.locator(".pyk-task-card.is-solved")).toHaveCount(1);
});

test("a solution is loaded only when asked for", async ({ page }) => {
  const asked = [];
  page.on("request", request => request.url().includes("/solutions/") && asked.push(request.url()));
  await page.goto(COURSE + "tasks/04_petla_wprowadzenie_zad_01.html");
  await page.locator("#pyk-solution > summary").click();
  await expect(page.locator("#pyk-solution-show")).toBeVisible();
  expect(asked).toHaveLength(0);
  await page.locator("#pyk-solution-show").click();
  await expect(page.locator("#pyk-solution-code")).toContainText("while liczba != 7:");
  await expect(page.locator("#pyk-solution-show")).toBeHidden();
});

test("a solution that cannot load says so and can be retried", async ({ page }) => {
  await page.route("**/solutions/**", route => route.abort());
  await page.goto(COURSE + "tasks/04_petla_wprowadzenie_zad_01.html");
  await page.locator("#pyk-solution > summary").click();
  await page.locator("#pyk-solution-show").click();
  await expect(page.locator("#pyk-solution-note")).toContainText("Nie udało się");
  await page.unroute("**/solutions/**");
  await page.locator("#pyk-solution-show").click();
  await expect(page.locator("#pyk-solution-code")).toBeVisible();
});

test.describe("class sets", () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });
  const clipboard = page => page.evaluate(() => navigator.clipboard.readText());

  test("a teacher builds a set and a student works through it", async ({ page }) => {
    await page.goto(COURSE);
    await page.getByRole("link", { name: "Ułóż zestaw dla klasy" }).click();
    await expect(page.locator("#pyk-set-copy")).toBeDisabled();
    await page.fill("#pyk-set-name", "Pętle & <b>listy</b>, klasa 2b");
    await page.fill("#pyk-filter-text", "warunek kończący");
    await page.getByRole("checkbox", { name: /Dodaj do zestawu: 4\.1/ }).check();
    await page.locator("#pyk-filter button[type=reset]").click();
    await page.locator("#rozdzial-1 .pyk-set-pick input").first().check();
    await page.locator("#rozdzial-26 > summary").click();
    await page.locator("#rozdzial-26 .pyk-set-pick input").first().check();
    await expect(page.locator("#pyk-set-status")).toHaveText("3 zadania w zestawie.");
    await page.click("#pyk-set-copy");
    await expect(page.locator("#pyk-set-copy")).toHaveText("Skopiowano");
    const link = await clipboard(page);
    expect(link).toContain("?zestaw=01-01_04-01_26-01&nazwa=");

    await page.evaluate(() => localStorage.clear());
    await page.goto(link);
    await expect(page.locator("h1")).toHaveText("Pętle & <b>listy</b>, klasa 2b");
    await expect(page.locator(".pyk-task-card")).toHaveCount(3);
    await expect(page.locator("#pyk-filter, #zestaw-dla-klasy, .pyk-chapter")).toHaveCount(0);
    await expect(page.locator("#pyk-progress-text")).toContainText("3 zadania.");
    await page.click("#pyk-continue");
    await expect(page.locator(".pyk-set-strip")).toContainText("zadanie 1 z 3");
    await expect(page.locator(".pyk-pager-prev")).toHaveCount(0);
    await page.locator(".pyk-pager-next").click();
    await expect(page.locator("h1")).toHaveText("Warunek kończący pętlę");
    // The links carry the set once the page's script has run.
    await expect(page.locator(".pyk-set-strip")).toContainText("zadanie 2 z 3");

    await page.evaluate(() => localStorage.setItem("pyk:solved", JSON.stringify(["04_petla_wprowadzenie_zad_01", "01_interakcja_z_konsola_zad_01"])));
    await page.locator(".pyk-pager-up").click();
    await expect(page.locator("#pyk-progress-text")).toHaveText("Rozwiązane: 2 z 3 zadań.");
    await expect(page.locator("#pyk-continue")).toContainText("26.1");
    await page.click("#pyk-set-result");
    const result = (await clipboard(page)).split("\n");
    expect(result[1]).toBe("Rozwiązane: 2 z 3");
    expect(result[4]).toBe("[ ] 26.1 Sito Eratostenesa");
  });

  test("ordinary visits and broken set links show the whole course", async ({ page }) => {
    for (const search of ["", "?zestaw=99-99", "?zestaw=%3Cscript%3E", "?zestaw="]) {
      await page.goto(COURSE + search);
      await expect(page.locator(".pyk-task-card")).toHaveCount(324);
      await expect(page.getByText("Ten link nie zawiera żadnego zadania")).toHaveCount(search ? 1 : 0);
    }
    await page.goto(COURSE + "tasks/04_petla_wprowadzenie_zad_01.html?zestaw=01-01");
    await expect(page.locator(".pyk-set-strip")).toHaveCount(0);
    await expect(page.locator(".pyk-pager-next")).toContainText("4.2");
  });

  test("the draft survives a look at a task, and a set has a size limit", async ({ page }) => {
    await page.goto(COURSE + "#zestaw-dla-klasy");
    await page.fill("#pyk-set-name", "Powtórka");
    await page.locator("#rozdzial-1 .pyk-set-pick input").first().check();
    await page.locator(".pyk-task-card").first().click();
    await page.goBack();
    await expect(page.locator("#pyk-set-status")).toHaveText("1 zadanie w zestawie.");
    await expect(page.locator("#pyk-set-name")).toHaveValue("Powtórka");
    await page.evaluate(() => [...document.querySelectorAll(".pyk-set-pick input")].slice(1, 61).forEach(box => box.click()));
    await expect(page.locator("#pyk-set-status")).toContainText("najwyżej 60 zadań");
    await expect(page.locator("#pyk-set-copy")).toBeDisabled();
  });

  test("without clipboard access the link can be copied by hand", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(COURSE + "#zestaw-dla-klasy");
    await page.locator("#rozdzial-1 .pyk-set-pick input").first().check();
    await page.click("#pyk-set-copy");
    await expect(page.locator("#pyk-set-link")).toBeFocused();
    expect(await page.evaluate(() => getSelection().toString() || document.activeElement.value.slice(document.activeElement.selectionStart, document.activeElement.selectionEnd))).toContain("?zestaw=01-01");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
});
