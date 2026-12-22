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
