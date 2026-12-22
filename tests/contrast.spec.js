const fs = require("node:fs");
const path = require("node:path");
const { test, expect } = require("@playwright/test");
const audit = require("./helpers/contrast-audit.js");

const src = path.join(__dirname, "../src");
const core = fs.readdirSync(path.join(src, "core")).filter((f) => f.endsWith(".html")).map((f) => `/core/${f}`);
const tools = fs.readdirSync(path.join(src, "tools")).filter((d) => fs.existsSync(path.join(src, "tools", d, "index.html"))).map((d) => `/tools/${d}/`);
const pages = ["/", ...core, ...tools, "/courses/algorithms_and_data_structures/index.html"];

// Text needs a contrast of 4.5 (3 when large), in both themes. Inactive controls may go down to 3.4.
test.describe.configure({ mode: "parallel" });
for (const dark of [false, true]) {
  for (const url of pages) {
    test(`${dark ? "dark" : "light"} ${url}: text is readable in every state`, async ({ page, context, baseURL }) => {
      await context.addCookies([{ name: "darkMode", value: String(dark), url: baseURL }]);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.route("**/*", (route) => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
      await page.goto(url);
      await page.waitForTimeout(300);
      const found = await page.evaluate(audit);
      const inactive = /is-muted|is-disabled/;
      expect(found.filter(([where, { r }]) => r < (inactive.test(where) ? 3.4 : 4.5)).map(([where, v]) => `${v.r} ${where} "${v.t}"`)).toEqual([]);
    });
  }
}
