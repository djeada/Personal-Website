const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../../src/tools/correlation_visualizer/correlation-math.js");

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const at = (xs, ys) => xs.map((x, i) => ({ x, y: ys[i] }));

test("covariance, correlation and the best line of a small example", () => {
    const s = C.summarize(at([1, 2, 3, 4, 5], [2, 4, 5, 4, 5]));
    near(s.cov, 1.5);
    near(s.r, 6 / Math.sqrt(60));
    near(s.slope, 0.6);
    near(s.intercept, 2.2);
});

test("correlation is 1 or -1 on a line and not defined without spread", () => {
    near(C.correlation(at([1, 2, 3], [10, 20, 30])), 1);
    near(C.correlation(at([1, 2, 3], [3, 2, 1])), -1);
    assert.ok(Number.isNaN(C.correlation(at([1, 2, 3], [0.1, 0.1, 0.1]))));
    assert.ok(Number.isNaN(C.correlation(at([4, 4, 4], [1, 2, 3]))));
});

test("the correlation without one point is that of the others", () => {
    const points = at([1, 2, 3, 4, 9], [1, 2, 3, 4, -20]);
    near(C.correlationWithout(points, 4), 1);
    near(C.correlationWithout(points, 0), C.correlation(points.slice(1)));
});

test("ranks share the average place, and Kendall's tau handles ties", () => {
    assert.deepEqual(C.ranks([10, 20, 20, 5]), [2, 3.5, 3.5, 1]);
    near(C.kendallTauB([1, 2, 3, 4], [1, 2, 3, 4]).value, 1);
    near(C.kendallTauB([1, 2, 3, 4], [4, 3, 2, 1]).value, -1);
    near(C.kendallTauB([1, 2, 2, 3], [1, 2, 3, 4]).value, 5 / Math.sqrt(5 * 6));
});

test("distance correlation sees a curve that r misses", () => {
    const xs = [-3, -2, -1, 0, 1, 2, 3];
    const ys = xs.map(x => x * x);
    near(C.correlation(at(xs, ys)), 0);
    assert.ok(C.distanceCorrelation(xs, ys).value > 0.4);
    near(C.distanceCorrelation([1, 2, 3, 4], [3, 5, 7, 9]).value, 1);
});

test("points are read from common formats, and mistakes are named with their line", () => {
    assert.deepEqual(C.readPoints("1, 2\n3; 4\n5\t6").points, at([1, 3, 5], [2, 4, 6]));
    assert.equal(C.readPoints("hours, score\n1,2\n3,4\n5,6").points.length, 3);
    assert.match(C.readPoints("1,2\n3,4\n5,6\n7").error, /^Line 4 has only one number/);
    assert.match(C.readPoints("1,2\n3,4\n4x,6").error, /^Line 3: "4x" is not a number/);
    assert.match(C.readPoints("1,2\n3,4").error, /At least 3 points are needed/);
    const points = at([0.1 + 0.2, -4, 5], [1e-7, 2, 3]);
    assert.deepEqual(C.readPoints(C.formatPoints(points)).points, at([0.3, -4, 5], [1e-7, 2, 3]));
});

test("r is described in the words of the article", () => {
    const words = [[0.05, /almost none/i], [-0.2, /weak/i], [0.5, /moderate/i], [0.8, /strong/i], [-0.95, /very strong/i], [1, /perfect/i], [NaN, /not defined/i]];
    for (const [r, pattern] of words) assert.match(JSON.stringify(C.describeCorrelation(r)), pattern);
    assert.match(JSON.stringify(C.describeCorrelation(-0.8)), /negative/i);
    assert.match(JSON.stringify(C.describeCorrelation(0.8)), /positive/i);
});

test("the axes hold every point and the ellipse, with room around them", () => {
    for (const points of [at([1, 2, 3], [5, 5, 5]), at([-1e6, 0, 1e6], [1e-6, 2e-6, 3e-6]), at([2, 2, 2], [1, 2, 3])]) {
        for (const ellipse of [true, false]) {
            const domain = C.scatterDomain(C.summarize(points), ellipse);
            for (const [axis, low, high] of [["x", domain.minX, domain.maxX], ["y", domain.minY, domain.maxY]]) {
                const { min, max } = C.axisRange(low, high);
                for (const point of points) assert.ok(min < point[axis] && point[axis] < max, `${point[axis]} in ${min} to ${max}`);
                assert.ok(min <= low && high <= max);
            }
        }
    }
});

test("a new point gets a free place inside the view", () => {
    const points = at([5, 5, 5, 2, 8], [5, 4, 6, 5, 5]);
    const spot = C.freeSpot(points, { minX: 0, maxX: 10, minY: 0, maxY: 10 });
    assert.ok(spot.x > 0 && spot.x < 10 && spot.y > 0 && spot.y < 10);
    for (const point of points) assert.ok(Math.hypot(point.x - spot.x, point.y - spot.y) > 0.8);
});
