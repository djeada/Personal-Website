const test = require("node:test");
const assert = require("node:assert/strict");
const F = require("../../src/tools/filters/filter-math.js");
const FS = 200;
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test("harmonic amplitudes match a numerical Fourier integral of the drawn waveform", () => {
    const N = 40000;
    for (const wave of ["sine", "square", "triangle", "sawtooth", "pulse"]) for (const duty of [0.5, 0.25]) for (let n = 1; n <= 6; n++) {
        let c = 0, s = 0, peak = 0;
        for (let k = 0; k < N; k++) {
            const angle = 2 * Math.PI * (k + 0.5) / N, y = F.sample(wave, angle, 0.8, duty);
            c += y * Math.cos(n * angle); s += y * Math.sin(n * angle); peak = Math.max(peak, Math.abs(y));
        }
        near(2 * Math.hypot(c, s) / N, F.harmonic(wave, n, 0.8, duty), 1e-3);
        near(peak, 0.8, 1e-3);
    }
});
test("gain at the cutoff equals Q, and pass and stop bands are where they should be", () => {
    for (const Q of [0.5, 0.707, 1, 4]) for (const type of ["lowpass", "highpass"]) near(F.response(F.coefficients(type, 1.5, Q, FS), 1.5, FS).gain, Q, 1e-9);
    const g = (type, f) => F.response(F.coefficients(type, 2, 1, FS), f, FS).gain;
    near(g("lowpass", 0.001), 1, 1e-3); near(g("highpass", 0.001), 0, 1e-3);
    near(g("bandpass", 2), 1, 1e-9); near(g("bandstop", 2), 0, 1e-9);
});
test("the response formula predicts what filtering the samples really does", () => {
    for (const type of ["none", "lowpass", "highpass", "bandpass", "bandstop"]) for (const f of [0.5, 1.3, 3]) for (const Q of [0.7, 5]) {
        const k = F.coefficients(type, 1.1, Q, FS), { gain, phase } = F.response(k, f, FS), start = F.settle(1.1, Q, FS);
        let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
        for (let i = 0; i < start + 400; i++) {
            const angle = 2 * Math.PI * f * i / FS, x = Math.sin(angle);
            const y = k.b[0] * x + k.b[1] * x1 + k.b[2] * x2 - k.a[1] * y1 - k.a[2] * y2;
            [x2, x1, y2, y1] = [x1, x, y1, y];
            if (i > start) near(y, gain * Math.sin(angle + phase), 0.02);
        }
    }
});

test("the average level and the power share match a numerical average of the drawn wave", () => {
    const N = 4000, mean = (f) => { let sum = 0; for (let i = 0; i < N; i++) sum += f((i + 0.5) / N * 2 * Math.PI); return sum / N; };
    for (const wave of ["sine", "square", "triangle", "sawtooth", "pulse"]) near(mean((a) => F.sample(wave, a, 0.8, 0.25)), F.average(wave, 0.8, 0.25), 1e-3);
    near(F.powerKept("square", 0.5, F.coefficients("none"), FS), 1, 1e-12);
    // A high-pass far below the wave removes only the average level of the pulse: 0.25 squared out of 0.25.
    near(F.powerKept("pulse", 4, F.coefficients("highpass", 0.01, 0.7, FS), FS, 0.25), 0.75, 0.01);
    // The exact share for a square wave through a 1.5 Hz low-pass with Q = 1, summed over 10,000 harmonics.
    near(F.powerKept("square", 0.5, F.coefficients("lowpass", 1.5, 1, FS), FS), 0.9958, 2e-4);
    // A sharp low-pass between the first two parts of a square wave leaves 8/pi^2 of its power.
    near(F.powerKept("square", 0.5, F.coefficients("lowpass", 0.8, 0.8, FS), FS), 8 / Math.PI ** 2, 0.03);
});
test("the peak of the output is gain times amplitude for a sine", () => {
    for (const [f, Q] of [[0.5, 1], [1.5, 8], [4, 0.6]]) {
        const k = F.coefficients("lowpass", 1.5, Q, FS);
        near(F.peak({ wave: "sine", f, A: 0.9 }, k, FS, F.settle(1.5, Q, FS)), 0.9 * F.response(k, f, FS).gain, 0.02);
    }
});
test("band edges lie one bandwidth apart, at 71% gain, and dragging one gives the bandwidth back", () => {
    for (const [center, width] of [[2, 1], [1.5, 0.5], [0.6, 3], [5, 5]]) {
        const [low, high] = F.bandEdges(center, width);
        near(high - low, width, 1e-12); near(low * high, center * center, 1e-9);
        for (const edge of [low, high]) {
            near(F.bandwidthAt(center, edge), width, 1e-9);
            // Sampling at 200 Hz bends the scale a little at the highest edge.
            near(F.response(F.coefficients("bandpass", center, center / width, FS), edge, FS).gain, Math.SQRT1_2, 0.005);
        }
    }
});
test("snapping stays on the slider, and an axis always holds its value", () => {
    assert.equal(F.snap(1.4449, 0.1, 5, 0.1), 1.4);
    assert.equal(F.snap(-3, 0.1, 5, 0.1), 0.1);
    assert.equal(F.snap(99, 0.1, 5, 0.1), 5);
    for (let value = 0.2; value < 14; value += 0.13) {
        const { top, step } = F.axis(value);
        assert.ok(top > value && step < top && top / step < 6, `${value}: ${top} / ${step}`);
    }
});
test("the drawn output has settled, even when the band is very wide", () => {
    for (const [type, f0, Q] of [["bandpass", 0.1, 0.02], ["bandstop", 0.3, 0.06], ["highpass", 0.1, 0.5], ["lowpass", 0.1, 10]]) {
        const signal = { wave: "pulse", f: 1, A: 1, duty: 0.25 }, k = F.coefficients(type, f0, Q, FS), wait = F.settle(f0, Q, FS);
        const now = F.run(signal, k, FS, 0, 400, wait).output, later = F.run(signal, k, FS, 0, 400, wait + 60000).output;
        now.forEach((y, i) => near(y, later[i], 0.02));
    }
});
