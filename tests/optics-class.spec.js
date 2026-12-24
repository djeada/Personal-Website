const { test, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");

const ORDER = ["geometric_optics", "em_waves", "fresnel", "polarization", "interference", "standing_waves", "interferometers", "thin_films", "double_slit", "diffraction", "aperture_propagation", "diffraction_grating", "fourier_optics", "radiometry", "gaussian_beams", "fabry_perot", "laser_cavity", "dispersion_pulses", "waveguides", "holography", "nonlinear_optics", "quantum_optics", "electro_optics"];
const WORKSHEETS = ["geometric_optics", "fresnel", "polarization", "interference", "standing_waves", "interferometers", "thin_films", "double_slit", "diffraction", "diffraction_grating"];
const SITE = "https://adamdjellouli.com/tools/";
const answers = require("./optics/worksheet-answers.js");

test.use({ reducedMotion: "reduce" });

// Ads are answered here, so the tests can tell whether a third-party script ran.
async function guard(page) {
  await page.route((url) => !["127.0.0.1", "localhost"].includes(url.hostname), (route) =>
    route.request().resourceType() === "script" ? route.fulfill({ contentType: "text/javascript", body: "window.thirdPartyRan = true;" }) : route.abort());
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

for (const tool of ORDER) {
  test(`${tool}: an embed in another site's page shows only the working simulation`, async ({ page, baseURL }) => {
    const errors = await guard(page);
    const port = new URL(baseURL).port;
    await page.goto(`http://localhost:${port}/robots.txt`);
    await page.setContent(`<iframe src="http://127.0.0.1:${port}/tools/${tool}/?embed=1" width="800" height="600" style="max-width:100%"></iframe>`);
    const frame = page.frameLocator("iframe");
    await expect(frame.locator(".optics-embed-bar a")).toBeVisible();
    for (const hidden of ["body > nav", "footer", ".optics-guide", ".optics-class", ".tool-header"]) await expect(frame.locator(hidden).first()).toBeHidden();
    await expect(frame.locator(".stats-bar")).toBeVisible();
    await expect(frame.locator(".canvas-area canvas").first()).toBeVisible();
    const state = await page.frames()[1].evaluate(() => ({
      canonical: document.querySelector("link[rel=canonical]").href,
      ran: !!window.thirdPartyRan,
      over: document.documentElement.scrollWidth - innerWidth,
      canvasTop: document.querySelector(".canvas-area canvas").getBoundingClientRect().top,
      home: document.querySelector(".optics-embed-bar a").href,
      target: document.querySelector(".optics-embed-bar a").target,
    }));
    expect(state.canonical).toBe(SITE + tool + "/");
    expect(state.ran).toBe(false);
    expect(state.over).toBeLessThanOrEqual(0);
    expect(state.canvasTop).toBeLessThan(400);
    expect(state.home).not.toContain("embed");
    expect(state.target).toBe("_blank");
    expect(errors).toEqual([]);
  });

  test(`${tool}: "Use in class" gives a link and a frame with the current setup`, async ({ page }) => {
    const errors = await guard(page);
    await page.goto(`/tools/${tool}/`);
    const link = page.locator("#optics-class-link");
    const before = await link.inputValue();
    expect(before.startsWith(SITE + tool + "/?")).toBe(true);
    const slider = page.locator(".options-sidebar input[type=range]:visible:enabled").first();
    await slider.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(link).not.toHaveValue(before);
    // Read both boxes at one moment: the page may fill them again after the second key press.
    const { query, embed } = await page.evaluate(() => {
      const box = document.createElement("template");
      box.innerHTML = document.getElementById("optics-class-code").value;
      const frame = box.content.querySelector("iframe");
      return {
        query: new URL(document.getElementById("optics-class-link").value).search,
        embed: { src: frame.getAttribute("src"), title: frame.title, width: frame.width, height: frame.height },
      };
    });
    expect(embed).toEqual({ src: `${SITE}${tool}/?embed=1&${query.slice(1)}`, title: (await page.locator("h1").innerText()).trim(), width: "800", height: "600" });
    for (const url of [`/tools/${tool}/${query}`, `/tools/${tool}/?embed=1&${query.slice(1)}`]) {
      await page.goto(url);
      await expect.poll(() => page.evaluate(() => "?" + window.OpticsUI.pageState().query())).toBe(query);
    }
    expect(errors).toEqual([]);
  });
}

test("the copy buttons work from the keyboard and say what they did", async ({ page, context }) => {
  await guard(page);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/tools/double_slit/?lam=633");
  for (const [name, field] of [["Copy link", "#optics-class-link"], ["Copy embed code", "#optics-class-code"]]) {
    await page.locator(".optics-class").getByRole("button", { name }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".optics-class-status")).not.toHaveText("");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await page.locator(field).inputValue());
  }
  await expect(page.locator(".optics-class-more a")).toHaveCount(2);
});

test("an embed fits a phone and keeps the shared setup", async ({ page }) => {
  await guard(page);
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto("/tools/double_slit/?embed=1&lam=633&d=400");
  await expect(page.locator(".stats-bar")).toContainText("1.58 mm");
  await expect(page.locator(".optics-dock")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  const href = await page.locator(".optics-embed-bar a").getAttribute("href");
  expect(href).toContain("lam=633&d=400");
});

test("the normal page still loads ads, and only the embed blocks them", async ({ page }) => {
  await guard(page);
  await page.goto("/tools/double_slit/");
  await expect.poll(() => page.evaluate(() => !!window.thirdPartyRan)).toBe(true);
  await page.goto("/tools/double_slit/?embed=1");
  await page.waitForLoadState("load");
  expect(await page.evaluate(() => !!window.thirdPartyRan)).toBe(false);
});

test("the hub fills a wide screen with pictures that are large and sharp", async ({ page }) => {
  await guard(page);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/tools/optics/");
  const cards = await page.locator(".hub-list > li").evaluateAll((list) => list.map((li) => { const r = li.getBoundingClientRect(), img = li.querySelector("img"); return { left: r.left, right: r.right, picture: img.clientWidth, natural: img.complete ? img.naturalWidth : null }; }));
  expect(Math.max(...cards.map((c) => c.right)) - Math.min(...cards.map((c) => c.left))).toBeGreaterThan(1300);
  for (const card of cards) {
    expect(card.picture).toBeGreaterThan(360);
    if (card.natural) expect(card.natural).toBeGreaterThan(card.picture);
  }
});

test("the hub lists the 23 tools in the order of the tools page, with pictures and what to know first", async ({ page }) => {
  await guard(page);
  await page.goto("/tools/optics/");
  const items = await page.locator(".hub-list > li").evaluateAll((list) => list.map((li) => ({ id: li.id, n: li.querySelector(".hub-n").textContent, href: li.querySelector("h3 a").getAttribute("href"), picture: li.querySelector("img").getAttribute("src"), first: [...li.querySelectorAll(".hub-facts a[href^='#']")].map((a) => a.hash.slice(1)) })));
  expect(items.map((i) => i.id)).toEqual(ORDER);
  items.forEach((item, i) => {
    expect(item.n).toBe(String(i + 1));
    expect(item.href).toBe(`../${item.id}/`);
    for (const first of item.first) expect(ORDER.indexOf(first), `${item.id} needs ${first}`).toBeLessThan(i);
  });
  const toolsPage = fs.readFileSync(path.join(__dirname, "../src/core/tools.html"), "utf8");
  const listed = [...new Set([...toolsPage.matchAll(/tools\/(\w+)\//g)].map((m) => m[1]).filter((t) => ORDER.includes(t)))];
  expect(listed).toEqual(ORDER);
  const links = await page.locator("main a[href]").evaluateAll((list) => [...new Set(list.map((a) => a.href.split("#")[0]))].filter((h) => h.startsWith(location.origin)));
  const pictures = items.map((i) => new URL(i.picture, page.url()).href);
  for (const url of [...links, ...pictures]) expect((await page.request.get(url)).status(), url).toBe(200);
  for (const tool of WORKSHEETS) {
    await expect(page.locator(`#${tool} a[href="worksheets/${tool}.html"]`)).toHaveCount(1);
    await expect(page.locator(`#teaching a[href="worksheets/${tool}_answers.html"]`)).toHaveCount(1);
  }
});

for (const tool of WORKSHEETS) {
  test(`${tool} worksheet: every setup link opens exactly that setup, and the labels it names exist`, async ({ page }) => {
    const errors = await guard(page);
    await page.goto(`/tools/optics/worksheets/${tool}.html`);
    const setups = await page.locator("a[data-setup]").evaluateAll((list) => [...new Set(list.map((a) => a.href))]);
    const labels = await page.locator(".ws-part").evaluateAll((parts) => parts.flatMap((p) => [...p.innerText.matchAll(/“([^”]+)”/g)].map((m) => m[1])));
    expect(labels.length).toBeGreaterThan(2);
    let text = "";
    for (const url of setups) {
      await page.goto(url);
      await expect.poll(() => page.evaluate(() => "?" + window.OpticsUI.pageState().query())).toBe(new URL(url).search);
      text += await page.evaluate(() => document.querySelector("main").textContent.replace(/\s+/g, " ").toLowerCase());
    }
    for (const label of labels) expect(text, label).toContain(label.toLowerCase());
    expect(errors).toEqual([]);
  });

  test(`${tool} worksheet: prints without site chrome, in dark mode too`, async ({ page, context, baseURL }) => {
    await guard(page);
    await context.addCookies([{ name: "darkMode", value: "true", url: baseURL }]);
    for (const name of [tool, tool + "_answers"]) {
      await page.emulateMedia({ media: "screen" });
      await page.goto(`/tools/optics/worksheets/${name}.html`);
      await expect(page.locator("body")).toHaveClass(/dark-mode/);
      await page.emulateMedia({ media: "print" });
      for (const hidden of ["body > nav", "footer", ".breadcrumbs", ".ws-actions"]) await expect(page.locator(hidden).first()).toBeHidden();
      await expect(page.locator(".ws-table").first()).toBeVisible();
      const colours = await page.evaluate(() => ["body", "h1", ".ws-table td", ".ws-questions p"].map((s) => { const c = getComputedStyle(document.querySelector(s)); return [c.color, s === "body" ? c.backgroundColor : ""]; }));
      expect(colours[0]).toEqual(["rgb(0, 0, 0)", "rgb(255, 255, 255)"]);
      for (const [colour] of colours) expect(colour).toBe("rgb(0, 0, 0)");
    }
  });
}

// The tool's own screen must show what the key says, not only the model behind it.
const READINGS = [
  ["double_slit", "B", { L: "2" }, "Fringe spacing", (a) => a["dyL-2"]],
  ["double_slit", "C", { a: "125" }, "Missing orders", (a) => a["miss-2"]],
  ["diffraction", "A", { a: "200" }, "First minimum", (a) => a["y1-2"]],
  ["diffraction", "B", {}, "First minimum", (a) => a["c-circle"]],
  ["diffraction_grating", "A", { lpm: "600" }, "θm of λc", (a) => a["th-1"]],
  ["diffraction_grating", "B", { m: "2", N: "250" }, "Dip, ideal grating", () => "→ unresolved"],
  ["diffraction_grating", "B", { m: "2", N: "500" }, "Dip, ideal grating", () => "→ resolved"],
  ["thin_films", "A", { lam: "450" }, "Reflectance", (a) => a["Rl-1"]],
  ["thin_films", "D", {}, "Reflectance", (a) => a["Rb-2"]],
  ["geometric_optics", "A", { so: "120" }, "Image distance", (a) => a["si-4"]],
  ["geometric_optics", "C", {}, "Angular magnification", (a) => a["M-1"]],
  ["fresnel", "A", { th: "40" }, "Refraction", (a) => a["t2-1"]],
  ["fresnel", "B", { n1: "2.42" }, "Critical angle", (a) => a["tc-2"]],
  ["fresnel", "B", { th: "41.5" }, "Reflectance", (a) => a["R-2"]],
  ["fresnel", "B", { th: "42" }, "Refraction", () => "TIR"],
  ["fresnel", "A", { th: "70" }, "Rs (s reflection)", (a) => a["Rs-3"]],
  ["fresnel", "A", { th: "70" }, "Rp (p reflection)", (a) => a["Rp-3"]],
  ["polarization", "A", { b: "P~30" }, "Output I/I₀", (a) => a["I-1"]],
  ["polarization", "B", { b: "P~45" }, "Output DoP", (a) => a["uD-1"]],
  ["polarization", "C", { b: "P~0_P~20_P~90" }, "Output I/I₀", (a) => a["mI-1"]],
  ["polarization", "D", { b: "H~22.5" }, "Orientation θ", (a) => a["hO-2"]],
  ["interference", "A", { ph: "60" }, "Detector reading", (a) => a["I-1"]],
  ["interference", "A", { a2: "0.8" }, "Detected Imax / Imin", (a) => `${a["max-1"]} / ${a["min-1"]}`],
  ["interference", "B", { lr: "1.05" }, "Beat |Δf|, period", (a) => a["T-1"]],
  ["interference", "B", { T: "16.5" }, "Visibility V", (a) => a["VT-3"]],
  ["standing_waves", "A", { m: "3" }, "Frequency", (a) => a["nu-2"]],
  ["standing_waves", "A", { m: "3" }, "Nodes", (a) => a["nodes-2"]],
  ["standing_waves", "A", { L: "4" }, "Frequency", (a) => a["nuL-2"]],
  ["standing_waves", "A", { n: "2.42" }, "Frequency", (a) => a["nun-3"]],
  ["standing_waves", "B", { rm: "0.2" }, "|E| max", (a) => a["max-2"]],
  ["standing_waves", "B", { rm: "0.2" }, "|E| min", (a) => a["min-2"]],
  ["interferometers", "A", { d: "100" }, "Fringe order Δ/λ₀", (a) => a["N-2"] + "."],
  ["interferometers", "C", { d: "75" }, "Visibility", (a) => a["Vn-1"]],
  ["interferometers", "C", { d: "145.4" }, "Visibility", (a) => a["Vn-2"]],
  ["interferometers", "D", {}, "Coherence length", (a) => a["lc-0"]],
  ["interferometers", "F", {}, "Coherence length", (a) => a["lc-2"]],
];
for (const [tool, key, change, label, expected] of READINGS) {
  test(`${tool} setup ${key} ${JSON.stringify(change)} shows the key's reading for "${label}"`, async ({ page }) => {
    await guard(page);
    await page.goto(`/tools/optics/worksheets/${tool}.html`);
    const setups = await page.locator("a[data-setup]").evaluateAll((list) => Object.fromEntries(list.map((a) => [a.dataset.setup, a.href])));
    const { answer } = answers[tool](Object.fromEntries(Object.entries(setups).map(([k, url]) => [k, Object.fromEntries(new URL(url).searchParams)])));
    const url = new URL(setups[key]);
    for (const [name, value] of Object.entries(change)) url.searchParams.set(name, value);
    await page.goto(url.href);
    const readings = () => page.evaluate((wanted) => [...document.querySelectorAll(".stats-bar > *, .optics-readouts > div, .intensity-row")].map((e) => e.innerText.replace(/\s+/g, " ")).filter((t) => t.toLowerCase().includes(wanted)).join(" | "), label.toLowerCase());
    await expect.poll(readings).toContain(expected(answer));
  });
}

test("the Michelson step button gives the key's port powers", async ({ page }) => {
  await guard(page);
  await page.goto("/tools/optics/worksheets/interferometers.html");
  const setups = await page.locator("a[data-setup]").evaluateAll((list) => Object.fromEntries(list.map((a) => [a.dataset.setup, a.href])));
  const { answer } = answers.interferometers(Object.fromEntries(Object.entries(setups).map(([k, url]) => [k, Object.fromEntries(new URL(url).searchParams)])));
  await page.goto(setups.B);
  const powers = page.locator(".optics-readouts > div").filter({ hasText: "P₁ / P₂" });
  await expect(powers).toContainText(`${answer["P1-0"]} / ${answer["P2-0"]}`);
  for (let i = 1; i <= 4; i++) {
    const step = page.getByRole("button", { name: "Step +λ/16" });
    await step.click();
    await step.click();
    await expect(powers).toContainText(`${answer["P1-" + i]} / ${answer["P2-" + i]}`);
  }
});

test("a worksheet keeps typed answers on reload, only in this tab, and prints long ones in full", async ({ page, context }) => {
  await guard(page);
  await page.goto("/tools/optics/worksheets/fresnel.html");
  const cell = page.locator(".ws-table input").first(), answer = page.locator(".ws-questions textarea").first();
  const long = "A long answer that a student types into the box. ".repeat(12).trim();
  await cell.fill("13.18");
  await answer.fill(long);
  await page.reload();
  await expect(cell).toHaveValue("13.18");
  await expect(answer).toHaveValue(long);
  await page.emulateMedia({ media: "print" });
  const printed = page.locator(".ws-written").first();
  await expect(answer).toBeHidden();
  await expect(printed).toHaveText(long);
  expect(await printed.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);
  await expect(page.locator(".ws-questions textarea").nth(1)).toBeVisible();
  const other = await context.newPage();
  await guard(other);
  await other.goto("/tools/optics/worksheets/fresnel.html");
  await expect(other.locator(".ws-table input").first()).toHaveValue("");
});

test("a double-slit link keeps the playback speed", async ({ page }) => {
  await guard(page);
  await page.goto("/tools/double_slit/");
  await page.locator("#speed").selectOption("0.25");
  const link = page.locator("#optics-class-link");
  await expect(link).toHaveValue(/[?&]sp=0\.25/);
  const query = new URL(await link.inputValue()).search;
  await page.goto("/tools/double_slit/" + query);
  await expect(page.locator("#speed")).toHaveValue("0.25");
});
