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

    /* Samples to run before drawing, so the filter's start-up has died away. A wide band (Q below 0.5)
       has one part that dies away slowly. */
    function settle(f0, Q, fs) {
        const slowest = Q > 0.5 ? f0 / (2 * Q) : f0 / (2 * Q) - f0 * Math.sqrt(1 / (4 * Q * Q) - 1);
        return Math.min(8000, Math.ceil(6 / (2 * Math.PI * slowest) * fs));
    }

    /* The part of the wave that does not change: its average level, at 0 Hz. */
    const average = (wave, A, duty = 0.5) => (wave === "pulse" ? A * duty : 0);

    /* The average of the squared wave for amplitude 1. */
    const totalPower = (wave, duty = 0.5) => ({
        sine: 1 / 2,
        square: 1,
        triangle: 1 / 3,
        sawtooth: 1 / 3,
        pulse: duty
    })[wave];

    /* Share of the wave's power that is left after the filter: harmonic by harmonic below half of fs.
       The little power above that is taken to pass like the last harmonic below it. */
    function powerKept(wave, f, k, fs, duty = 0.5) {
        const level = average(wave, 1, duty) ** 2;
        let before = level,
            after = level * response(k, 0, fs).gain ** 2,
            last = 0;
        for (let n = 1; n * f < fs / 2; n++) {
            const power = harmonic(wave, n, 1, duty) ** 2 / 2;
            before += power;
            last = response(k, n * f, fs).gain ** 2;
            after += power * last;
        }
        const total = totalPower(wave, duty);
        return (after + Math.max(0, total - before) * last) / total;
    }

    /* The wave and the filtered wave from time t0 on, one value every 1 / fs seconds. The filter runs
       "warmup" values ahead, from the state it settles in for the average level alone. */
    function run({
        wave,
        f,
        A,
        duty = 0.5,
        phase = 0
    }, k, fs, t0, count, warmup) {
        const input = new Float64Array(count),
            output = new Float64Array(count);
        let x1 = average(wave, A, duty),
            x2 = x1,
            y1 = x1 * response(k, 0, fs).gain,
            y2 = y1;
        for (let i = -warmup; i < count; i++) {
            const x = sample(wave, 2 * Math.PI * f * (t0 + i / fs) + phase, A, duty),
                y = k.b[0] * x + k.b[1] * x1 + k.b[2] * x2 - k.a[1] * y1 - k.a[2] * y2;
            [x2, x1, y2, y1] = [x1, x, y1, y];
            if (i >= 0) {
                input[i] = x;
                output[i] = y;
            }
        }
        return {
            input,
            output
        };
    }

    /* The largest value the filtered wave reaches in one period. */
    const peak = (signal, k, fs, warmup) =>
        run(signal, k, fs, 0, Math.ceil(fs / signal.f), warmup).output.reduce((top, y) => Math.max(top, Math.abs(y)), 0);

    /* The two frequencies where a band filter lets 71% through. They lie one bandwidth apart. */
    function bandEdges(center, bandwidth) {
        const root = Math.hypot(bandwidth / 2, center);
        return [root - bandwidth / 2, root + bandwidth / 2];
    }

    /* The bandwidth that puts one edge of the band at the given frequency. */
    const bandwidthAt = (center, edge) => Math.abs(edge - center * center / edge);

    /* The nearest value a slider with these limits can take. */
    function snap(value, min, max, step) {
        const steps = Math.round((Math.min(max, Math.max(min, value)) - min) / step);
        return Number(Math.min(max, min + steps * step).toFixed(6));
    }

    /* The end of an axis that holds the value with a little room, and the distance between its labels. */
    function axis(value) {
        const top = [1.1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30].find((end) => end >= value * 1.06) || value * 1.06;
        return {
            top,
            step: top <= 1.5 ? 0.5 : top <= 4 ? 1 : top <= 10 ? 2 : 5
        };
    }

    const api = {
        axis,
        average,
        bandEdges,
        bandwidthAt,
        coefficients,
        harmonic,
        peak,
        powerKept,
        response,
        run,
        sample,
        settle,
        snap
    };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else root.FilterMath = api;
})(typeof window !== "undefined" ? window : this);
