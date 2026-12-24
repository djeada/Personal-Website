const { test, expect } = require("@playwright/test");

test("polynomial roots follow the coefficients, plot view and keyboard cursor", async ({ page }) => {
  await page.goto("/tools/roots/", { waitUntil: "domcontentloaded" });
  const input = page.locator("#coefficients");
  const graph = page.locator("#canvas");
  const roots = page.locator("#output-roots li");
  await input.fill("0, 2, -10, 12");
  await expect(roots).toHaveCount(0);
  await input.press("Enter");
  await expect(page.locator("#plot-heading")).toHaveText("P(x) = 2x² − 10x + 12");
  await expect(roots).toHaveText(["2 Real", "3 Real"]);
  await graph.press("Home");
  expect(Number(await graph.getAttribute("aria-valuenow"))).toBeLessThan(2);
  await graph.press("End");
  expect(Number(await graph.getAttribute("aria-valuenow"))).toBeGreaterThan(3);

  await page.getByRole("button", { name: "Double root" }).click();
  await expect(roots).toHaveText(["1 Real · ×2"]);
  await expect(page.locator("#roots-metrics dd")).toHaveText(["2", "2", "0", "1"]);
  await input.fill("1, 0, 1");
  await input.press("Enter");
  await expect(roots).toHaveText(["i Non-real", "-i Non-real"]);
  await expect(page.locator('[data-view="plane"]')).toHaveAttribute("aria-pressed", "true");
  await expect(graph).toHaveRole("img");
  await page.locator('[data-view="curve"]').click();
  await expect(graph).toHaveRole("slider");
  await expect(page.locator("#complex-key")).toBeHidden();
});

test("clearing or entering malformed coefficients removes stale answers", async ({ page }) => {
  await page.goto("/tools/roots/", { waitUntil: "domcontentloaded" });
  const input = page.locator("#coefficients");
  await input.fill("1, -3xyz, 2");
  await page.locator("#calculate").click();
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#root-status")).toContainText("coefficient 2");
  await expect(page.locator("#output-roots")).toBeEmpty();
  await expect(page.locator("#copy-roots")).toBeDisabled();
  await page.getByRole("button", { name: "Quartic" }).click();
  await expect(page.locator("#output-roots li")).toHaveCount(4);
  await page.locator("#clear").click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");
  await expect(page.locator("#roots-metrics dd")).toHaveText(["–", "–", "–", "–"]);
});

test("matrix navigation and edits during playback work on a phone", async ({ page }) => {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tools/matrix_multiplication/", { waitUntil: "domcontentloaded" });
  await page.locator('[data-preset="standard"]').click();
  await page.locator(".result-cell").first().press("ArrowDown");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".result-cell:focus")).toHaveText("154");
  await expect(page.locator("#breakdown-card")).toContainText("4 × 8 + 5 × 10 + 6 × 12 = 154");
  const play = page.locator("#play-geometry");
  await expect(play).toBeDisabled();
  await page.locator('[data-preset="geometric"]').click();
  await play.click();
  await page.locator("#matrix-a input").first().fill("2");
  await expect(page.locator("#matrix-result tbody")).toBeEmpty();
  await expect(page.locator("#multiplication-metrics")).toContainText("Output shape: —");
  await page.locator("#submit").click();
  await expect(play).toBeEnabled();
  expect(await page.locator(".geometry-canvas-wrap").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(errors).toEqual([]);
});

for (const [tool, field, invalid, message, reason] of [
  ["spread_visualizer", "#dataset-a", "1, 3, nope, 4", "#message-a", '"nope" is not a number.'],
  ["correlation_visualizer", "#dataset-points", "1,2\n3,4\n5,6\n7", "#input-message", "Line 4 has only one number."],
]) {
  test(`${tool} rejects malformed data and recovers with a generated dataset`, async ({ page }) => {
    await page.goto(`/tools/${tool}/`, { waitUntil: "domcontentloaded" });
    await expect(page.locator("#stats-grid")).not.toBeEmpty();
    const lastGood = await page.locator("#stats-grid").textContent();
    await page.locator(field).fill(invalid);
    await expect(page.locator(field)).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator(message)).toContainText(reason);
    expect(await page.locator("#stats-grid").textContent()).toBe(lastGood);
    await page.locator(".generator-panel summary").click();
    await page.locator("#generate-button").click();
    await expect(page.locator(field)).not.toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#stats-grid")).not.toHaveText(lastGood);
    await expect(page.locator("#preset-select")).toHaveValue("custom");
  });
}

test.describe("logic gates", () => {
  const truth = { AND: "0001", OR: "0111", NAND: "1110", NOR: "1000", XOR: "0110", XNOR: "1001" };

  for (const width of [360, 1366, 2560]) {
    test(`every wire reaches its circle and its gate at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/tools/logic_gates/", { waitUntil: "domcontentloaded" });
      for (const gate of ["AND", "OR", "NOT", "NAND", "NOR", "XOR", "XNOR"]) {
        await page.locator(`[data-gate="${gate}"]`).click();
        const joints = await page.locator("#gateDiagram").evaluate((svg) => {
          const box = (element) => element.getBoundingClientRect();
          const outline = [...svg.querySelectorAll(".gate-symbol .gate-outline")];
          // Distance from a point to the drawn outline, in screen pixels.
          const toOutline = (x, y) => Math.min(...outline.flatMap((path) => {
            const matrix = path.getScreenCTM();
            const total = path.getTotalLength();
            return Array.from({ length: 401 }, (_, i) => {
              const at = path.getPointAtLength((total * i) / 400).matrixTransform(matrix);
              return Math.hypot(at.x - x, at.y - y);
            });
          }));
          return [...svg.querySelectorAll(".gate-input, #gateOutput")].map((group) => {
            const wire = box(group.querySelector(".wire"));
            const port = box(group.querySelector(".port"));
            const y = wire.top + wire.height / 2;
            const isOutput = group.id === "gateOutput";
            return {
              port: Math.abs(isOutput ? wire.right - port.left : wire.left - port.right),
              gate: toOutline(isOutput ? wire.left : wire.right, y),
              size: port.width,
            };
          });
        });
        expect(joints).toHaveLength(gate === "NOT" ? 2 : 3);
        for (const joint of joints) {
          expect(joint.port).toBeLessThanOrEqual(1);
          expect(joint.gate).toBeLessThanOrEqual(3);
          expect(joint.size).toBeGreaterThanOrEqual(44);
        }
      }
    });
  }

  test("inputs, output and truth table agree for every gate", async ({ page }) => {
    await page.goto("/tools/logic_gates/", { waitUntil: "domcontentloaded" });
    const output = page.locator("#gateOutput .port-value");
    for (const [gate, expected] of Object.entries(truth)) {
      await page.locator(`[data-gate="${gate}"]`).click();
      await page.locator("#resetButton").click();
      for (const [row, a, b] of [[0, 0, 0], [1, 0, 1], [3, 1, 1], [2, 1, 0]]) {
        for (const [id, wanted] of [["#input1", a], ["#input2", b]]) {
          const input = page.locator(id);
          if (await input.getAttribute("aria-pressed") !== String(Boolean(wanted))) await input.press("Space");
        }
        await expect(output).toHaveText(expected[row]);
        await expect(page.locator("#truthTable tr.is-current td")).toHaveText([String(a), String(b), expected[row]]);
      }
    }
    await page.locator('[data-gate="NOT"]').click();
    await expect(output).toHaveText("0");
    await page.locator("#input1").click();
    await expect(output).toHaveText("1");
  });

  for (const width of [390, 1366]) {
    test(`circuits carry the signal from every input to every output at ${width}px`, async ({ page }) => {
      const { CIRCUITS, outputs, rows } = require("../src/tools/logic_gates/circuits.js");
      await page.setViewportSize({ width, height: 768 });
      await page.goto("/tools/logic_gates/", { waitUntil: "domcontentloaded" });
      for (const [key, circuit] of Object.entries(CIRCUITS)) {
        await page.locator(`[data-circuit="${key}"]`).click();
        await expect(page.locator(".gate-choice[aria-pressed=true], .circuit-choice[aria-pressed=true]")).toHaveText([circuit.name]);
        const stage = await page.locator("#gateDiagram").evaluate((svg) => {
          const box = svg.getBoundingClientRect();
          const texts = [...svg.querySelectorAll("text")].map((text) => text.getBoundingClientRect());
          const inside = (rect) => rect.left >= box.left - 1 && rect.right <= box.right + 1 && rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1;
          const smallest = Math.min(...[...svg.querySelectorAll("text")].map((text) => parseFloat(getComputedStyle(text).fontSize) * text.getScreenCTM().a));
          return { inside: texts.every(inside), smallest, bottom: box.bottom };
        });
        expect(stage.inside, `${key}: all text inside the picture`).toBe(true);
        expect(stage.smallest).toBeGreaterThanOrEqual(10);
        if (width === 1366) expect(stage.bottom).toBeLessThanOrEqual(768);
        for (const { inputs } of rows(circuit.inputs.length, () => [])) {
          for (const [index, wanted] of inputs.entries()) {
            const input = page.locator(`#input${index + 1}`);
            if (await input.getAttribute("aria-pressed") !== String(wanted)) await input.click();
          }
          const expected = outputs(circuit, inputs).map((value) => (value ? "1" : "0"));
          await expect(page.locator(".gate-lamp .port-value")).toHaveText(expected);
          await expect(page.locator("#truthTable tr.is-current td")).toHaveText([...inputs.map((value) => (value ? "1" : "0")), ...expected]);
        }
      }
      await page.locator('[data-gate="XOR"]').click();
      await expect(page.locator("#gateOutput")).toHaveCount(1);
      await expect(page.locator(".circuit-choice[aria-pressed=true]")).toHaveCount(0);
    });
  }

  test("resizing the window keeps the inputs", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/tools/logic_gates/", { waitUntil: "domcontentloaded" });
    await page.locator("#input2").click();
    await expect(page.locator("#gateOutput .port-value")).toHaveText("1");
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.locator("#gateOutput .port-value")).toHaveText("1");
  });
});

test("covariance quadrants: upper right and lower left are the positive ones", async ({ page }) => {
  await page.addInitScript(() => {
    window.__fills = [];
    const fillRect = CanvasRenderingContext2D.prototype.fillRect;
    CanvasRenderingContext2D.prototype.fillRect = function (x, y, width, height) {
      window.__fills.push({ colour: String(this.fillStyle), x, y, width, height });
      return fillRect.call(this, x, y, width, height);
    };
  });
  await page.goto("/tools/correlation_visualizer/");
  await page.locator("#show-quadrants").check();
  const quadrants = await page.evaluate(() => {
    const washes = window.__fills.filter((fill) => fill.colour.startsWith("rgba") && fill.width > 40 && fill.height > 40).slice(-4);
    const left = Math.min(...washes.map((fill) => fill.x));
    const top = Math.min(...washes.map((fill) => fill.y));
    return washes.map((fill) => {
      const [red, green] = fill.colour.match(/\d+/g).map(Number);
      return { sameSide: (fill.x > left) === (fill.y === top), positive: green > red };
    });
  });
  expect(quadrants).toHaveLength(4);
  for (const quadrant of quadrants) expect(quadrant.positive).toBe(quadrant.sameSide);
});

for (const [tool, panels] of [
  ["eigenvalues", ".matrix-panel, .transform-panel, .working-panel, .teaching-panel"],
  ["matrix_decompositions", ".visual-panel, .results-panel, .teaching-panel"],
  ["matrix_multiplication", ".geometry-plot-panel, .working-panel, .teaching-panel"],
  ["roots", ".teaching-panel"],
]) {
  test(`${tool}: panels share the page's left edge and stay on the page`, async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto(`/tools/${tool}/`);
    const { edge, right, boxes } = await page.evaluate((selector) => {
      const crumb = document.querySelector(".breadcrumbs").getBoundingClientRect();
      return {
        edge: crumb.left,
        right: crumb.right,
        boxes: [...document.querySelectorAll(selector)].filter((panel) => panel.offsetWidth).map((panel) => panel.getBoundingClientRect().toJSON()),
      };
    }, panels);
    expect(boxes.length).toBeGreaterThan(0);
    for (const box of boxes) expect(box.right).toBeLessThanOrEqual(right + 1);
    expect(Math.min(...boxes.map((box) => box.left))).toBeCloseTo(edge, 0);
    expect(Math.max(...boxes.map((box) => box.right))).toBeCloseTo(right, 0);
  });
}

test("mean and standard deviation: bars have the height the density axis says", async ({ page }) => {
  await page.addInitScript(() => {
    window.__drawn = [];
    for (const name of ["fillRect", "fillText"]) {
      const draw = CanvasRenderingContext2D.prototype[name];
      CanvasRenderingContext2D.prototype[name] = function (...args) {
        window.__drawn.push({ name, args, align: this.textAlign, colour: String(this.fillStyle) });
        return draw.apply(this, args);
      };
    }
  });
  await page.goto("/tools/spread_visualizer/");
  await page.evaluate(() => { window.__drawn = []; });
  await page.locator("#dataset-a").fill("42, 44, 45, 46, 48, 49, 50, 51, 52, 54, 55, 56, 58");
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const area = await page.evaluate(() => {
    const last = window.__drawn;
    const ticks = last.filter((item) => item.name === "fillText" && /^[\d.]+$/.test(item.args[0]));
    const density = ticks.filter((item) => item.align === "right").map(({ args }) => [Number(args[0]), args[2]]);
    const values = ticks.filter((item) => item.align === "center").map(({ args }) => [Number(args[0]), args[1]]);
    const perUnit = (pairs) => {
      const [low, high] = [pairs[0], pairs.find((pair) => pair[0] > pairs[0][0])];
      return Math.abs((high[1] - low[1]) / (high[0] - low[0]));
    };
    // The axes are drawn first, so the bars of the last picture come after its last axis name.
    const start = last.findLastIndex((item) => item.name === "fillText" && item.args[0] === "Density");
    const bars = last.slice(start).filter((item) => item.name === "fillRect" && item.colour.startsWith("rgba") && item.args[3] > 1);
    const base = ({ args }) => Math.round(args[1] + args[3]);
    const first = bars.filter((item) => item.colour === bars[0].colour && base(item) === base(bars[0]));
    // Each bar is drawn 2 px narrower than its bin.
    return first.reduce((sum, { args }) => sum + (args[2] + 2) * args[3], 0) / perUnit(density) / perUnit(values);
  });
  expect(area).toBeGreaterThan(0.97);
  expect(area).toBeLessThan(1.03);
});
