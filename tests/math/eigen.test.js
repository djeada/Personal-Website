const test = require("node:test");
const assert = require("node:assert/strict");
const { characteristic, solve } = require("../../src/tools/eigenvalues/eigen-math.js");
const { parseNumber, parseTable } = require("../../src/tools/shared/matrix-input.js");
const near = (a, b, tol = 1e-8) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} vs ${b}`);

test("characteristic polynomials of known matrices", () => {
    assert.deepEqual(characteristic([[2, 1], [1, 2]]), [1, -4, 3]);
    assert.deepEqual(characteristic([[4, 0, 0], [0, 2, 0], [0, 0, -1]]).map((x) => x + 0), [1, -5, 2, 8]);
});
test("rotation, repeated and defective cases", () => {
    const turn = solve([[0, -1], [1, 0]]);
    assert.deepEqual(turn.map((e) => e.value.map((x) => Math.round(x * 1e9) / 1e9 + 0)), [[0, 1], [0, -1]]);
    const same = solve([[3, 0, 0, 0], [0, 3, 0, 0], [0, 0, 3, 0], [0, 0, 0, 3]]);
    assert.equal(same.length, 1);
    assert.equal(same[0].multiplicity, 4);
    for (const d of [[4, 1, 1], [4, 4, 1, 1], [7, 2, 2, 2], [-3, 0.1, 0.1]]) {
        const pairs = solve(d.map((v, i) => d.map((_, j) => (i === j ? v : 0))));
        assert.ok(pairs, d.join());
        assert.deepEqual(pairs.map((e) => +e.value[0].toFixed(9)), [...new Set(d)].sort((a, b) => a - b));
    }
    const jordan = solve([[2, 1, 0, 0], [0, 2, 0, 0], [0, 0, 5, 0], [0, 0, 0, 7]]);
    assert.deepEqual(jordan.map((e) => e.multiplicity), [2, 1, 1]);
    near(jordan[0].value[0], 2);
    const cycle = solve([[0, 0, 0, 1], [1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0]]);
    assert.equal(cycle.length, 4);
    cycle.forEach((e) => near(Math.hypot(...e.value), 1));
});
test("random matrices: every pair satisfies Av = λv, and sum and product match", () => {
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 600; k++) {
        const n = 2 + (k % 3);
        const A = Array.from({ length: n }, () => Array.from({ length: n }, () => (k % 2 ? Math.round(rand() * 10 - 5) : rand() * 10 - 5)));
        const pairs = solve(A);
        assert.ok(pairs, JSON.stringify(A));
        assert.equal(pairs.reduce((s, e) => s + e.multiplicity, 0), n);
        near(pairs.reduce((s, e) => s + e.multiplicity * e.value[0], 0), A.reduce((s, r, i) => s + r[i], 0), 1e-7);
        for (const { value: [re, im], vector } of pairs) {
            A.forEach((row, i) => {
                near(row.reduce((s, a, j) => s + a * vector[j][0], 0), re * vector[i][0] - im * vector[i][1], 1e-6);
                near(row.reduce((s, a, j) => s + a * vector[j][1], 0), re * vector[i][1] + im * vector[i][0], 1e-6);
            });
        }
    }
});
test("numbers and pasted tables", () => {
    assert.equal(parseNumber("1/4"), 0.25);
    assert.equal(parseNumber("−2"), -2);
    for (const bad of ["", "1/0", "1/2/3", "/2", "x"]) assert.ok(Number.isNaN(parseNumber(bad)));
    for (const text of ["1\t2\n3\t4", "[[1, 2], [3, 4]]", "[1 2; 3 4]", "1,2\n3,4\n", "array([[1, 2],\n       [3, 4]])"]) assert.deepEqual(parseTable(text), [["1", "2"], ["3", "4"]], text);
    for (const text of ["5", "1 2\n3", "a b\nc d", ""]) assert.equal(parseTable(text), null);
});
test("the drawing plane always shows the vector", () => {
    const { viewPlane } = require("../../src/tools/eigenvalues/eigen-math.js");
    assert.deepEqual(viewPlane([0.6, 0.8]), [0, 1]);
    assert.deepEqual(viewPlane([-0.449, 0.293, 0.844]), [0, 1]);
    assert.deepEqual(viewPlane([0, 0, 1]), [0, 2]);
    assert.deepEqual(viewPlane([0, 0, 0.7, -0.7]), [2, 3]);
    assert.deepEqual(viewPlane([0, 0.1, 0.2, 0.97]), [2, 3]);
});
