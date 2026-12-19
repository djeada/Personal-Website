(() => {
    "use strict";

    const root = (real, imag = 0) => ({ real, imag });
    const numericalError = () => new Error("Could not verify these roots. Try rescaling the coefficients or reducing the degree.");

    function parse(input) {
        const values = input.split(",").map((part, i) => {
            const text = part.trim().replace(/^−/, "-");
            const value = Number(text);
            if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text) || !Number.isFinite(value)) {
                throw new Error(`Enter a number for coefficient ${i + 1}. Separate values with commas.`);
            }
            if (value === 0 && /[1-9]/.test(text.split(/e/i)[0])) throw numericalError();
            return value;
        });
        const start = values.findIndex(value => value !== 0);
        if (start < 0) throw new Error("Every number solves the zero polynomial. Enter a nonzero coefficient.");
        const coefficients = values.slice(start);
        if (coefficients.length < 2) throw new Error("A constant has no roots. Enter at least two coefficients after leading zeros.");
        if (coefficients.length > 101) throw new Error("Use a polynomial of degree 100 or less.");
        return coefficients;
    }

    function monic(coefficients) {
        return coefficients.map(value => {
            const scaled = value / coefficients[0];
            if (!Number.isFinite(scaled) || (value !== 0 && scaled === 0)) throw numericalError();
            return scaled;
        });
    }

    // Divide monic polynomials, discarding only roundoff at the scale of each term.
    function divide(a, b, tolerance = 1e-12) {
        const work = a.slice();
        const scale = a.map(Math.abs);
        const count = a.length - b.length + 1;
        for (let i = 0; i < count; i++) {
            for (let j = 1; j < b.length; j++) {
                const term = work[i] * b[j];
                work[i + j] -= term;
                scale[i + j] += Math.abs(term);
            }
        }
        const first = work.findIndex((v, i) => i >= count && Math.abs(v) > tolerance * scale[i]);
        return { quotient: work.slice(0, count), remainder: first < 0 ? [] : work.slice(first) };
    }

    // Repeated roots are shared by P and P'. Split off their common factor
    // before iteration, since coincident roots make the update singular.
    function repeatedFactor(coefficients) {
        const integer = coefficients.every(Number.isSafeInteger);
        let a = coefficients;
        let b = monic(a.slice(0, -1).map((value, i) => value * (a.length - 1 - i)));
        while (b.length > 1) {
            const { remainder } = divide(a, b, integer ? 1e-9 : 1e-12);
            // A monic integer polynomial's monic GCD with its derivative is integral.
            // The caller verifies the rounded factor against the original polynomial.
            if (!remainder.length) return integer ? b.map(Math.round) : b;
            a = b;
            b = monic(remainder);
        }
        return null;
    }

    function evaluate(coefficients, { real, imag }) {
        let x = 1, y = 0, scale = 1;
        const radius = Math.hypot(real, imag);
        for (let i = 1; i < coefficients.length; i++) {
            [x, y] = [x * real - y * imag + coefficients[i], x * imag + y * real];
            scale = scale * radius + Math.abs(coefficients[i]);
        }
        return { x, y, scale };
    }

    function durandKerner(coefficients) {
        const degree = coefficients.length - 1;
        const radius = Math.max(...coefficients.slice(1).map((a, i) => Math.pow(Math.abs(a), 1 / (i + 1))));
        const roots = Array.from({ length: degree }, (_, i) => {
            // Offset the starting points so symmetric guesses do not stay on an axis.
            const angle = 2 * Math.PI * (i + 0.25) / degree;
            return root(radius * Math.cos(angle), radius * Math.sin(angle));
        });
        for (let step = 0; step < 500; step++) {
            let converged = true;
            for (const z of roots) {
                let re = 1, im = 0;
                for (const other of roots) {
                    if (other === z) continue;
                    const dx = z.real - other.real;
                    const dy = z.imag - other.imag;
                    [re, im] = [re * dx - im * dy, re * dy + im * dx];
                }
                const { x, y } = evaluate(coefficients, z);
                const norm = Math.hypot(re, im);
                if (!norm || !Number.isFinite(norm)) throw numericalError();
                re /= norm;
                im /= norm;
                const dr = (x * re + y * im) / norm;
                const di = (y * re - x * im) / norm;
                z.real -= dr;
                z.imag -= di;
                if (Math.hypot(dr, di) > 1e-12 * Math.hypot(z.real, z.imag)) converged = false;
            }
            if (converged) return roots;
        }
        throw numericalError();
    }

    function findRoots(coefficients) {
        const [, b, c] = coefficients;
        if (coefficients.length === 2) return [root(-b)];
        if (coefficients.length === 3) {
            const mid = -b / 2;
            const d = mid * mid - c;
            if (Math.abs(d) <= 8 * Number.EPSILON * Math.abs(c)) return [root(mid), root(mid)];
            if (d < 0) return [root(mid, Math.sqrt(-d)), root(mid, -Math.sqrt(-d))];
            // Use the product of the roots for the smaller one to avoid cancellation.
            const large = mid + (mid < 0 ? -1 : 1) * Math.sqrt(d);
            return [root(large), root(c / large)];
        }
        const factor = repeatedFactor(coefficients);
        if (factor) {
            const { quotient, remainder } = divide(coefficients, factor);
            if (!remainder.length) return [...findRoots(quotient), ...findRoots(factor)];
        }
        return durandKerner(coefficients);
    }

    function solve(input) {
        const coefficients = parse(input);
        const reduced = monic(coefficients);
        const roots = [];
        while (reduced.at(-1) === 0) {
            roots.push(root(0));
            reduced.pop();
        }
        if (reduced.length > 1) {
            for (const z of findRoots(reduced)) {
                if (Math.abs(z.imag) < 1e-12 * Math.abs(z.real)) z.imag = 0;
                if (Math.abs(z.real) < 1e-15 * Math.abs(z.imag)) z.real = 0;
                const { x, y, scale } = evaluate(reduced, z);
                if (!Number.isFinite(scale) || !(Math.hypot(x, y) <= 1e-10 * scale)) throw numericalError();
                roots.push(z);
            }
        }
        roots.sort((a, b) => Number(!!a.imag) - Number(!!b.imag) || a.real - b.real || b.imag - a.imag);
        return { coefficients, roots };
    }

    if (typeof module !== "undefined") module.exports = { solve };
    else window.PolynomialSolver = { solve };
})();
