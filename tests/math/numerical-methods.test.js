const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const E = require("../../src/tools/numerical_methods/expression.js");
const M = require("../../src/tools/numerical_methods/methods.js");
const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol * (1 + Math.abs(b)), `${a} vs ${b}`);
const value = (text, x = 0, y = 0) => E.compile(E.parse(text, "xy"))(x, y);

test("formulas follow the usual rules", () => {
  const cases = [["2x^2", 3, 18], ["-x^2", 3, -9], ["2^3^2", 0, 512], ["2^-1", 0, 0.5], ["1/2x", 4, 2], ["3sin(x)cos(x)", 1, 3 * Math.sin(1) * Math.cos(1)], ["(x+1)(x-1)", 5, 24], ["e^x", 1, Math.E], ["2pi", 0, 2 * Math.PI], ["x²−1", 3, 8], ["x*-2", 3, -6], ["1e-3x", 2, 0.002], ["2e", 0, 2 * Math.E], ["√(x)", 9, 3], ["ln(e^2)", 0, 2], ["t+1", 2, 3], ["x**2", 3, 9], ["log10(1000)", 0, 3], ["10-4-3", 0, 3]];
  for (const [text, x, want] of cases) near(value(text, x), want);
  near(value("y(1-y)", 0, 0.1), 0.09); near(value("xy", 2, 3), 6);
});
test("bad formulas are refused with a reason", () => {
  for (const text of ["", "x+", "(x", "sinx", "x)", "foo(x)", "x;alert(1)", "constructor", "*x", "1..2.3)"]) assert.throws(() => E.parse(text, "xy"), Error, text);
  assert.throws(() => E.parse("x+y", "x"), /only x/);
});
test("slopes from the formula are exact", () => {
  for (const text of ["sin(x^2)", "x^x", "ln(x)/x", "exp(-x)*tan(x)", "sqrt(1+x)", "atan(x)+asin(x/3)-acos(x/4)", "tanh(x)cosh(x)-sinh(x)", "2^x", "log10(x)", "abs(x-3)"]) {
    const tree = E.parse(text), f = E.compile(tree), h = 1e-5;
    near(E.dual(tree, 1.2)[1], (f(1.2 + h) - f(1.2 - h)) / (2 * h), 1e-6);
  }
  assert.ok(Number.isNaN(E.dual(E.parse("abs(x)"), 0)[1]));
  assert.equal(E.dual(E.parse("x^2"), 0)[1], 0);
});

const problems = {
  derivative: { tree: E.parse("ln(x)"), x: 2, h: 0.4 },
  integral: { tree: E.parse("1/x"), a: 1, b: 2, n: 4 },
  equation: { tree: E.parse("y(1-y)", "xy"), a: 0, b: 2, y0: 0.1, n: 2 },
};
test("runs match the worked examples in the articles", () => {
  assert.match(M.run("central", problems.derivative).frames[3].text, /slope is 0\.506831/);
  const simpson = M.run("simpson", problems.integral);
  near(simpson.total, 0.6932539682539682, 1e-12); near(simpson.exact, Math.LN2, 1e-12);
  assert.deepEqual(simpson.rows.map((r) => r.cells[3]), [1, 4, 2, 4, 1]);
  const heun = M.run("heun", problems.equation);
  assert.match(heun.frames[1].text, /k₁ = 0\.09\. .* 0\.19\./); assert.match(heun.frames[2].text, /k₂ = 0\.1539/); assert.match(heun.frames[3].text, /y = 0\.22195\. Off by 0\.01\./);
  near(heun.truth.at(1), 1 / (1 + 9 * Math.exp(-1)), 1e-11);
  const picard = M.run("picard", { tree: E.parse("x+y", "xy"), a: 0, b: 1, y0: 1, n: 3 });
  assert.deepEqual(picard.rows.map((r) => r.cells[4]), ["1", "1 + x + x²/2", "1 + x + x² + x³/6", "1 + x + x² + x³/3 + x⁴/24"]);
});
test("Picard formulas agree with the numerical curve away from x = 0", () => {
  const r = M.run("picard", { tree: E.parse("x-y^2/2", "xy"), a: 1, b: 1.5, y0: 0.5, n: 2 });
  let p = [0.5];
  const tree = E.parse("x-y^2/2", "xy");
  const g = E.polynomial(tree, p);
  near(g[0], -0.125); near(g[1], 1);
  assert.notEqual(r.rows[2].cells[4], "–");
  near(r.total, r.exact, 0.02);
});
test("measured orders are the textbook ones", () => {
  const want = { forward: 1, backward: 1, central: 2, midpoint: 2, trapezoid: 2, simpson: 4, euler: 1, heun: 2, rk4: 4 };
  for (const [kind, p] of Object.entries(problems)) for (const { key, points } of M.convergence(kind, p)) {
    const usable = kind === "derivative" ? points.filter(([h]) => h > 1e-4) : points;
    near(M.order(usable), want[key], 0.06);
  }
});
test("awkward problems end with a message, not a crash", () => {
  assert.throws(() => M.run("trapezoid", { tree: E.parse("1/x"), a: 0, b: 1, n: 4 }), /no finite value at x = 0/);
  assert.equal(M.run("midpoint", { tree: E.parse("1/x"), a: 0, b: 1, n: 4 }).exact, null);
  const blow = { tree: E.parse("y^2", "xy"), a: 0, b: 3, y0: 1, n: 20 };
  for (const key of ["euler", "heun", "rk4", "picard"]) { const r = M.run(key, blow); assert.equal(r.exact, null); assert.ok(r.stopped, key); }
  assert.equal(M.run("central", { tree: E.parse("abs(x)"), x: 0, h: 1 }).exact, null);
});
test("every highlighted line exists, and the Python shown gives the same answers", () => {
  const script = ["from math import log, exp, sin"], want = [];
  for (const [key, m] of Object.entries(M.METHODS)) {
    const p = problems[m.kind], r = M.run(key, p);
    for (const f of r.frames) assert.ok(m.code[f.line], `${key} line ${f.line}`);
    script.push(m.code.join("\n"));
    const name = /def (\w+)/.exec(m.code[0])[1];
    if (m.kind === "derivative") { script.push(`print(${name}(log, 2, 0.4))`); want.push(r.frames[3].result); }
    else if (m.kind === "integral") { script.push(`print(${name}(lambda x: 1 / x, 1, 2, 4))`); want.push(r.total); }
    else { script.push(`print(${name}(lambda x, y: y * (1 - y), 0, 0.1, 2, 2))`); want.push(r.total); }
  }
  execFileSync("python3", ["-c", script.join("\n")], { encoding: "utf8" }).trim().split("\n").forEach((line, i) => near(Number(line), want[i], 1e-12));
});
