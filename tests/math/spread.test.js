const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../../src/tools/spread_visualizer/spread-math.js");

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const TRAIN = [42, 44, 45, 46, 48, 49, 50, 51, 52, 54, 55, 56, 58];
const CAR = [30, 34, 38, 42, 46, 49, 50, 51, 54, 58, 62, 66, 70];

test("mean, median, quartiles and the sample standard deviation", () => {
    const s = S.summarize([7, 2, 4, 4, 5, 5, 9, 4]);
    near(s.mean, 5);
    near(s.median, 4.5);
    near(s.std, Math.sqrt(32 / 7));
    near(s.q1, 4);
    near(s.q3, 5.5);
    assert.deepEqual([s.min, s.max, s.n], [2, 9, 8]);
    assert.deepEqual(s.outliers, [9]);
    assert.equal(s.upperWhisker, 7);
    assert.equal(S.summarize([0.1, 0.1, 0.1]).std, 0);
});

test("pulling the highest value out moves mean and sigma but not the median or the quartiles", () => {
    const before = S.summarize(TRAIN);
    const after = S.summarize([...TRAIN.slice(0, -1), 500]);
    assert.equal(after.median, before.median);
    assert.equal(after.q1, before.q1);
    assert.equal(after.q3, before.q3);
    near(after.mean - before.mean, 442 / 13);
    assert.ok(after.std > 20 * before.std);
    assert.deepEqual(after.outliers, [500]);
});

test("text is read with any separator, and mistakes are named", () => {
    assert.deepEqual(S.readValues(" 1, 2.5;-3\n4e1\t5 ").values, [1, 2.5, -3, 40, 5]);
    assert.equal(S.readValues("1, 3, nope, 4").error, '"nope" is not a number.');
    assert.equal(S.readValues("1, 3, nope, 4").values, null);
    assert.match(S.readValues("8").error, /At least 2 values are needed\. There is 1 now\./);
    assert.match(S.readValues("  ").error, /There are none now\./);
    assert.match(S.readValues("1, Infinity").error, /not a number/);
    assert.deepEqual(S.readValues(S.formatValues([0.1 + 0.2, -7, 1e-7])).values, [0.3, -7, 1e-7]);
});

test("the bars together have the area 1, like the normal curve", () => {
    for (const values of [TRAIN, CAR, [1, 1, 1, 2], [0.01, 0.02, 0.05]]) {
        const summary = S.summarize(values);
        const width = S.binWidth([summary], S.valueRange([summary]));
        const bars = S.histogram(values, width);
        near(bars.reduce((sum, bar) => sum + bar.density * (bar.end - bar.start), 0), 1, 1e-9);
        assert.equal(bars.reduce((sum, bar) => sum + bar.count, 0), values.length);
        for (const value of values) assert.ok(bars.some(bar => value >= bar.start - 1e-12 && value <= bar.end + 1e-12));
    }
    let area = 0;
    for (let x = -10; x < 10; x += 0.001) area += S.gaussian(x, 1, 1.5) * 0.001;
    near(area, 1, 1e-6);
});

test("the axis leaves room on both sides to pull a value out", () => {
    const range = S.valueRange([S.summarize(TRAIN), S.summarize(CAR)]);
    assert.deepEqual([range.min, range.max, range.compressed], [20, 80, false]);
    for (const values of [[5, 5], [0, 0, 0], [-3, 1e6], [1e-6, 2e-6], [-1e9, 1e9]]) {
        const { min, max, focusMin, focusMax } = S.valueRange([S.summarize(values)]);
        assert.ok(min < Math.min(...values) && max > Math.max(...values), `${values}: ${min} to ${max}`);
        assert.ok(min <= focusMin && focusMin < focusMax && focusMax <= max);
    }
});

test("a very far value squeezes only its own end of the axis", () => {
    const values = [12, 14, 15, 15, 16, 17, 18, 950];
    const range = S.valueRange([S.summarize(values)]);
    assert.equal(range.compressed, true);
    assert.equal(range.min, range.focusMin);
    assert.ok(range.focusMax < 950 && range.max > 950);
    const scale = S.valueScale(range, 50, 850);
    assert.equal(scale.breaks.length, 1);
    assert.ok(scale.pixel(18) - scale.pixel(12) > 10);
});

test("pixels and values convert both ways, with and without a break", () => {
    for (const values of [CAR, [12, 14, 15, 15, 16, 17, 18, 950], [-900, 1, 2, 3, 4, 5, 6, 7, 900]]) {
        const range = S.valueRange([S.summarize(values)]);
        const scale = S.valueScale(range, 40, 940);
        near(scale.pixel(range.min), 40, 1e-6);
        near(scale.pixel(range.max), 940, 1e-6);
        let last = -Infinity;
        for (let px = 40; px <= 940; px += 7) {
            const value = scale.value(px);
            assert.ok(value > last);
            last = value;
            near(scale.pixel(value), px, 1e-6);
        }
    }
});

test("ticks are round and labelled without rounding noise", () => {
    assert.deepEqual(S.ticks(20, 80, 6).map(tick => tick.label), ["20", "30", "40", "50", "60", "70", "80"]);
    assert.deepEqual(S.ticks(-0.2, 0.4, 3).map(tick => tick.label), ["\u22120.2", "0.0", "0.2", "0.4"]);
});

test("stacked dots never overlap in a row", () => {
    const positions = [10, 12, 14, 30, 30, 30, 31, 80];
    const levels = S.stackDots(positions, 10);
    positions.forEach((a, i) => positions.forEach((b, j) => {
        if (i < j && levels[i] === levels[j]) assert.ok(Math.abs(a - b) >= 10);
    }));
    assert.equal(levels[7], 0);
});

test("labels are moved apart and stay inside", () => {
    const labels = [
        { targetX: 50, width: 20 }, { targetX: 52, width: 44 }, { targetX: 54, width: 20 }
    ];
    for (const [min, max] of [[0, 400], [40, 160], [0, 100]]) {
        const placed = S.distributeLabels(labels, min, max, 6);
        for (let i = 1; i < 3; i++) {
            assert.ok(placed[i].x - placed[i - 1].x >= (placed[i].width + placed[i - 1].width) / 2 + 6 - 1e-9);
        }
        assert.ok(placed[2].x + 10 <= max + 1e-9);
    }
});

test("the comparison is written in plain words", () => {
    const say = (a, b) => S.compareSpread(S.summarize(a), S.summarize(b));
    assert.equal(say(TRAIN, CAR), "Same mean, but B is 2.5 times as spread out as A.");
    assert.equal(say(CAR, TRAIN), "Same mean, but A is 2.5 times as spread out as B.");
    assert.equal(say([1, 2, 3], [11, 12, 13]), "The mean of B is 10.0 higher, and both are spread out about equally.");
    assert.equal(say([5, 5], [5, 5]), "Same mean, and neither has any spread.");
    assert.equal(say([5, 5], [4, 6]), "Same mean, but only B has any spread.");
    assert.equal(S.describePull("B", S.summarize([1, 2, 3, 4, 100])), "In B, high values pull the mean above the median.");
    assert.equal(S.describePull("A", S.summarize(TRAIN)), "");
});

test("results keep enough decimals for small numbers and few for large ones", () => {
    assert.equal(S.resultDecimals([S.summarize(TRAIN)]), 1);
    assert.equal(S.resultDecimals([S.summarize([0.011, 0.012, 0.013])]), 4);
    assert.equal(S.resultDecimals([S.summarize([100, 900, 2000])]), 0);
    assert.equal(S.formatFixed(-0.04, 1), "0.0");
    assert.equal(S.formatFixed(-3.14, 1), "\u22123.1");
});

test("very large numbers are written with a raised power", () => {
    assert.equal(S.scientific(71000000, 1), "7.1×10⁷");
    assert.equal(S.scientific(-0.00012, 1), "\u22121.2×10⁻⁴");
    assert.equal(S.formatFixed(2.5e12, 1), "2.5×10¹²");
});
