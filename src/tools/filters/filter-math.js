/* Second-order digital filters and the harmonics of the test signals. */
(function(root) {
    "use strict";

    function coefficients(type, f0, Q, fs) {
        const w = 2 * Math.PI * f0 / fs,
            c = Math.cos(w),
            alpha = Math.sin(w) / (2 * Q),
            top = {
                lowpass: [(1 - c) / 2, 1 - c, (1 - c) / 2],
                highpass: [(1 + c) / 2, -(1 + c), (1 + c) / 2],
                bandpass: [alpha, 0, -alpha],
                bandstop: [1, -2 * c, 1]
            } [type];
        return top ? {
            b: top.map((v) => v / (1 + alpha)),
            a: [1, -2 * c / (1 + alpha), (1 - alpha) / (1 + alpha)]
        } : {
            b: [1, 0, 0],
            a: [1, 0, 0]
        };
    }

    /* Gain and phase (radians) of the filter at frequency f. */
    function response({
        b,
        a
    }, f, fs) {
        const w = 2 * Math.PI * f / fs,
            sum = (k) => [k[0] + k[1] * Math.cos(w) + k[2] * Math.cos(2 * w), -(k[1] * Math.sin(w) + k[2] * Math.sin(2 * w))],
            [nr, ni] = sum(b),
            [dr, di] = sum(a);
        return {
            gain: Math.hypot(nr, ni) / Math.hypot(dr, di),
            phase: Math.atan2(ni * dr - nr * di, nr * dr + ni * di)
        };
    }

    /* Amplitude of harmonic n of each waveform with peak value A. */
    function harmonic(wave, n, A, duty = 0.5) {
        const odd = n % 2 === 1;
        switch (wave) {
            case "sine":
                return n === 1 ? A : 0;
            case "square":
                return odd ? 4 * A / (Math.PI * n) : 0;
            case "triangle":
                return odd ? 8 * A / (Math.PI * n) ** 2 : 0;
            case "sawtooth":
                return 2 * A / (Math.PI * n);
            case "pulse":
                return Math.abs(2 * A / (Math.PI * n) * Math.sin(Math.PI * n * duty));
            default:
                return 0;
        }
    }

    /* One sample of the waveform. angle is 2*pi*f*t + phase. */
    function sample(wave, angle, A, duty = 0.5) {
        const turn = ((angle / (2 * Math.PI)) % 1 + 1) % 1;
        switch (wave) {
            case "sine":
                return A * Math.sin(angle);
            case "square":
                return A * Math.sign(Math.sin(angle));
            case "triangle":
                return 2 * A / Math.PI * Math.asin(Math.sin(angle));
            case "sawtooth":
                return A * (2 * turn - 1);
            case "pulse":
                return turn < duty ? A : 0;
            default:
                return 0;
        }
    }

    /* Samples to run before drawing, so the filter's start-up has died away. */
    const settle = (f0, Q, fs) => Math.min(8000, Math.ceil(6 * Q / (Math.PI * f0) * fs));

    const api = {
        coefficients,
        response,
        harmonic,
        sample,
        settle
    };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else root.FilterMath = api;
})(typeof window !== "undefined" ? window : this);
