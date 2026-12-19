const test = require("node:test");
const assert = require("node:assert/strict");
const { solve } = require("../../src/tools/roots/solver.js");

function expectRoots(input, expected) {
    const { roots } = solve(input);
    assert.equal(roots.length, expected.length);
    expected.forEach(([real, imag = 0], index) => {
        const actual = roots[index];
        const error = Math.hypot(actual.real - real, actual.imag - imag);
        assert.ok(error <= 1e-10 * Math.hypot(real, imag), `${input}, root ${index + 1} has error ${error}`);
        if (imag === 0) assert.equal(actual.imag, 0);
    });
}

test("removes leading zeros and keeps the original coefficient scale for plotting", () => {
    const input = "0, 0, −2.5e-1, .5";
    assert.deepEqual(solve(input).coefficients, [-0.25, 0.5]);
    expectRoots(input, [[2]]);
});

test("normalizes non-monic polynomials and returns real roots first", () => {
    expectRoots("2, -10, 12", [[2], [3]]);
    expectRoots("-2, 12, -22, 12", [[1], [2], [3]]);
    expectRoots("3, 0, 0, 0, -3", [[-1], [1], [0, 1], [0, -1]]);
});

test("preserves multiplicity for zero, real and complex roots", () => {
    expectRoots("1, 0, 0, 0", [[0], [0], [0]]);
    expectRoots("1, 0, -3, 2, 0, 0", [[-2], [0], [0], [1], [1]]);
    expectRoots("1, -3, 3, -1", [[1], [1], [1]]);
    expectRoots("1, -.2, .01", [[0.1], [0.1]]);
    expectRoots("1, 0, 2, 0, 1", [[0, 1], [0, 1], [0, -1], [0, -1]]);
});

test("retains small roots and resolves conjugate pairs", () => {
    expectRoots("1, -1e16, 1", [[1e-16], [1e16]]);
    expectRoots("1, 0, 1e-16", [[0, 1e-8], [0, -1e-8]]);
    expectRoots("1, 0, 0, 1", [[-1], [0.5, Math.sqrt(3) / 2], [0.5, -Math.sqrt(3) / 2]]);
});

test("rejects malformed entries, constants and unrepresentable scales", () => {
    for (const input of ["", "1, 2a", "1, .", "1,,2", "1, ", "1, Infinity", "1, 0x10", "1, 1e999"]) {
        assert.throws(() => solve(input), /coefficient/);
    }
    assert.throws(() => solve("0,0,0"), /zero polynomial/);
    assert.throws(() => solve("0,0,1"), /constant/);
    assert.throws(() => solve("1e-300,1e300"), /rescaling/);
    assert.throws(() => solve("1,1e-999"), /rescaling/);
    assert.throws(() => solve("1,".repeat(101) + "0"), /degree/);
});
