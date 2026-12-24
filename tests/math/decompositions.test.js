const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../../src/tools/matrix_decompositions/decomp-math.js");

const near = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not ${b}`);
const nearAll = (a, b, tolerance) => a.flat().forEach((value, i) => near(value, b.flat()[i], tolerance));

test("SVD: U Σ Vᵀ gives the matrix back, and U and V are orthonormal", () => {
    const matrices = [
        [[2, 1], [1, 3]],
        [[1, 1.4], [0.2, 1]],
        [[0, -1], [1, 0]],
        [[1, 2], [2, 4]],
        [[-3, 0.5], [0, 0.01]],
        [[0, 0], [0, 0]],
        [[1e9, 0], [0, 3]]
    ];
    for (const A of matrices) {
        const { singularValues, U, V } = M.svd(A);
        const stretched = U.map((u, i) => u.map((value) => value * singularValues[i]));
        nearAll(M.matMul(M.transpose(stretched), V), A, 1e-6);
        for (const pair of [U, V]) {
            near(M.norm(pair[0]), 1);
            near(M.norm(pair[1]), 1);
            near(pair[0][0] * pair[1][0] + pair[0][1] * pair[1][1], 0, 1e-6);
        }
        assert.ok(singularValues[0] >= singularValues[1]);
    }
});

test("eigen: pairs satisfy Av = λv; rotations have none, a shear only one", () => {
    const A = [[1, 1.4], [0.2, 1]];
    const { values, vectors } = M.eigen(A);
    vectors.forEach((v, i) => nearAll(M.matVec(A, v), v.map((x) => x * values[i])));
    assert.equal(M.eigen([[0, -1], [1, 0]]).real, false);
    assert.equal(M.eigen([[3, 1], [0, 3]]).vectors.length, 1);
    assert.equal(M.eigen([[3, 0], [0, 3]]).vectors.length, 2);
});

test("PCA: main direction, shares and mean", () => {
    const { mean, vectors, explained } = M.pca([[1, 1], [2, 2], [3, 3], [4, 4]]);
    nearAll(mean, [2.5, 2.5]);
    nearAll(vectors[0], [Math.SQRT1_2, Math.SQRT1_2]);
    near(explained[0], 1);
    assert.throws(() => M.pca([[1, 1], [1, 1]]), /same place/);
});

test("directions stay on their side while the data turns", () => {
    let before;
    for (let turn = 0; turn <= 360; turn += 3) {
        const angle = turn * Math.PI / 180;
        const points = [-2, -1, 0, 1, 2].map((t) => [t * Math.cos(angle) - 0.1 * (t % 2) * Math.sin(angle), t * Math.sin(angle)]);
        const { vectors } = M.pca(points, before);
        if (before) assert.ok(vectors[0][0] * before[0][0] + vectors[0][1] * before[0][1] > 0.9, `jump at ${turn}`);
        before = vectors;
    }
});

test("numbers have few digits and no noise", () => {
    assert.equal(M.format(3.6180339), "3.618");
    assert.equal(M.format(0.52573111), "0.526");
    assert.equal(M.format(-0.0000123456), "-0.0000123");
    assert.equal(M.format(1000000000), "1000000000");
    assert.equal(M.format(-0), "0");
    assert.equal(M.format(123.456), "123.5");
    assert.deepEqual(M.formatAll([6e-17, 1]), ["0", "1"]);
    assert.equal(M.percent(0.98765), "98.8%");
    assert.equal(M.percent(1), "100%");
    assert.equal(M.percent(0.99996), "99.996%");
});

test("steps are 1, 2 or 5 times a power of ten", () => {
    assert.deepEqual([0.07, 0.1, 0.11, 0.3, 1, 1.2, 4, 7, 30].map(M.niceStep), [0.1, 0.1, 0.2, 0.5, 1, 2, 5, 10, 50]);
    assert.equal(M.snap(0.30000000004, 0.1), 0.3);
    assert.equal(M.snap(-0.04, 0.1), 0);
    assert.ok(Object.is(M.snap(-0.04, 0.1), 0));
});

test("a view shows the whole box, and is kept while the content still fits well", () => {
    const frame = { left: 40, top: 10, width: 600, height: 300 };
    const box = M.boxAround([[-2, -1], [4, 2.8], [1, 1]]);
    const view = M.fitView(box, frame);
    const [left, top] = M.toScreen([box.left, box.top], view, frame);
    const [right, bottom] = M.toScreen([box.right, box.bottom], view, frame);
    assert.ok(left >= 40 && right <= 640 && top >= 10 - 1e-9 && bottom <= 310 + 1e-9);
    near(Math.max((right - left) / 600, (bottom - top) / 300), 1);
    nearAll(M.toPlane(M.toScreen([1.5, -0.3], view, frame), view, frame), [1.5, -0.3]);
    assert.equal(M.viewStillFits(view, box, frame), true);
    assert.equal(M.viewStillFits(view, { left: 0, right: 1, bottom: 0, top: 1 }, frame), false);
    assert.equal(M.viewStillFits(view, { ...box, right: 40 }, frame), false);
});

test("labels leave each other, the points and the edges alone", () => {
    const bounds = { left: 0, top: 0, width: 400, height: 300 };
    const size = { width: 40, height: 18, gap: 8 };
    const labels = [
        // Four arrows that end in nearly the same place, and one at the edge.
        { x: 200, y: 100, angle: -1, ...size },
        { x: 203, y: 102, angle: -1, ...size },
        { x: 198, y: 96, angle: -1, ...size },
        { x: 206, y: 99, angle: -1, ...size },
        { x: 398, y: 4, angle: -0.7, ...size }
    ];
    const points = [[230, 80, 6], [190, 80, 6], [240, 110, 6]];
    const placed = M.placeLabels(labels, { points, lines: [[200, 100, 100, 250]] }, bounds);
    placed.forEach((a, i) => {
        assert.ok(a.left >= 0 && a.right <= 400 && a.top >= 0 && a.bottom <= 300, `label ${i} leaves the plot`);
        placed.slice(i + 1).forEach((b) => assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top));
        points.forEach(([x, y]) => assert.ok(x < a.left || x > a.right || y < a.top || y > a.bottom));
    });
    // The same picture again: nobody moves.
    const again = M.placeLabels(labels.map((label, i) => ({ ...label, last: placed[i].choice })), { points, lines: [[200, 100, 100, 250]] }, bounds);
    assert.deepEqual(again.map((label) => label.choice), placed.map((label) => label.choice));
});
