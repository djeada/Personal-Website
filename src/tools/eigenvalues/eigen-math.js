/* Characteristic polynomial and all eigenvalues, real and complex, of a small matrix. */
(function(root) {
    "use strict";

    const add = (a, b) => [a[0] + b[0], a[1] + b[1]],
        sub = (a, b) => [a[0] - b[0], a[1] - b[1]],
        mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]],
        abs = (a) => Math.hypot(a[0], a[1]),
        div = (a, b) => {
            const d = b[0] * b[0] + b[1] * b[1];
            return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
        };

    /* Faddeev-LeVerrier: coefficients of det(xI - A), highest power first. */
    function characteristic(A) {
        const n = A.length,
            c = [1];
        let M = A.map((row) => row.map(() => 0));
        for (let k = 1; k <= n; k++) {
            M = M.map((row, i) => row.map((v, j) => A[i].reduce((s, a, m) => s + a * M[m][j], 0) + (i === j ? c[k - 1] : 0)));
            let trace = 0;
            for (let i = 0; i < n; i++)
                for (let j = 0; j < n; j++) trace += A[i][j] * M[j][i];
            c.push(-trace / k);
        }
        return c;
    }

    function roots(c) {
        const n = c.length - 1,
            radius = 1 + Math.max(...c.slice(1).map(Math.abs));
        const value = (z) => c.reduce((s, a) => add(mul(s, z), [a, 0]), [0, 0]);
        let z = Array.from({
            length: n
        }, (_, k) => {
            const angle = 2 * Math.PI * k / n + .4;
            return [radius * .6 * Math.cos(angle), radius * .6 * Math.sin(angle)];
        });
        for (let step = 0; step < 600; step++) {
            let change = 0;
            z = z.map((x, i) => {
                let d = [1, 0];
                z.forEach((y, j) => {
                    if (i !== j) d = mul(d, sub(x, y));
                });
                if (abs(d) < 1e-300) return [x[0] + 1e-9, x[1] + 1e-9];
                const move = div(value(x), d);
                change = Math.max(change, abs(move));
                return sub(x, move);
            });
            if (change < 1e-15) break;
        }
        return z;
    }

    /* A root repeated m times is a simple root of the (m-1)th derivative, where a few
       Newton steps recover the digits lost to the repetition. */
    function polish(c, z, m) {
        const derivative = (k) => k.slice(0, -1).map((v, i) => v * (k.length - 1 - i)),
            at = (k, x) => k.reduce((s, a) => add(mul(s, x), [a, 0]), [0, 0]);
        for (let i = 1; i < m; i++) c = derivative(c);
        const slope = derivative(c);
        for (let i = 0; i < 4; i++) {
            const d = at(slope, z);
            if (abs(d) < 1e-12) break;
            z = sub(z, div(at(c, z), d));
        }
        return z;
    }

    /* Solves Mx = b by elimination with row swaps. */
    function linear(M, b) {
        const n = b.length;
        M = M.map((row, i) => [...row, b[i]]);
        for (let c = 0; c < n; c++) {
            let p = c;
            for (let i = c + 1; i < n; i++)
                if (abs(M[i][c]) > abs(M[p][c])) p = i;
            [M[c], M[p]] = [M[p], M[c]];
            if (abs(M[c][c]) < 1e-18) M[c][c] = [1e-18, 0];
            for (let i = c + 1; i < n; i++) {
                const f = div(M[i][c], M[c][c]);
                for (let j = c; j <= n; j++) M[i][j] = sub(M[i][j], mul(f, M[c][j]));
            }
        }
        const x = [];
        for (let i = n - 1; i >= 0; i--) {
            let s = M[i][n];
            for (let j = i + 1; j < n; j++) s = sub(s, mul(M[i][j], x[j]));
            x[i] = div(s, M[i][i]);
        }
        const size = Math.hypot(...x.map(abs));
        return x.map((v) => [v[0] / size, v[1] / size]);
    }

    /* The unit vector that A - value shrinks the most, and what is left of it. This
       is the smallest singular vector, which stays accurate for repeated values. */
    function eigenvector(A, value) {
        const n = A.length,
            M = A.map((row, i) => row.map((v, j) => i === j ? sub([v, 0], value) : [v, 0])),
            H = M.map((_, i) => M.map((row) => [row[i][0], -row[i][1]]));
        let x = Array.from({
            length: n
        }, (_, i) => [1 + i * .37, i * .11]);
        for (let pass = 0; pass < 4; pass++) x = linear(M, linear(H, x));
        /* Turn the vector so its largest part is real and positive. */
        const big = x.reduce((a, b) => abs(b) > abs(a) + 1e-9 ? b : a),
            turn = [big[0] / abs(big), -big[1] / abs(big)];
        x = x.map((v) => mul(v, turn).map((part) => Math.abs(part) < 1e-13 ? 0 : part));
        const residual = Math.hypot(...A.map((row, i) => abs(sub(row.reduce((s, a, j) => add(s, [a * x[j][0], a * x[j][1]]), [0, 0]), mul(value, x[i])))));
        return {
            vector: x,
            residual
        };
    }

    /* Distinct eigenvalues as [real, imaginary], each with its multiplicity and a
       unit eigenvector, or null when they cannot be verified at this precision. */
    function solve(A) {
        const n = A.length,
            shift = A.reduce((s, row, i) => s + row[i], 0) / n,
            centred = A.map((row, i) => row.map((v, j) => i === j ? v - shift : v)),
            scale = Math.max(...centred.flat().map(Math.abs)) || 1,
            B = centred.map((row) => row.map((v) => v / scale)),
            polynomial = characteristic(B),
            all = roots(polynomial);
        for (const tolerance of [1e-2, 1e-3, 1e-4, 1e-6, 1e-8, 1e-11]) {
            const groups = [];
            for (const z of all) {
                const group = groups.find((g) => g.some((y) => abs(sub(y, z)) < tolerance));
                if (group) group.push(z);
                else groups.push([z]);
            }
            const found = groups.map((g) => {
                const value = polish(polynomial, g.reduce(add).map((v) => v / g.length), g.length);
                if (Math.abs(value[1]) < 1e-9) value[1] = 0;
                return Object.assign({
                    value,
                    multiplicity: g.length
                }, eigenvector(B, value));
            });
            if (found.every((f) => f.residual < 1e-10)) {
                return found.map((f) => ({
                    value: [f.value[0] * scale + shift, f.value[1] * scale].map((v) => Math.abs(v) < 1e-12 * (scale + Math.abs(shift)) ? 0 : v),
                    multiplicity: f.multiplicity,
                    vector: f.vector
                })).sort((a, b) => a.value[0] - b.value[0] || b.value[1] - a.value[1]);
            }
        }
        return null;
    }

    /* The two coordinates that show a vector best: x and y when they carry a fair part of it,
       otherwise the two largest. A flat drawing of (0, 0, 1) on x and y would be empty. */
    function viewPlane(vector) {
        const length = Math.hypot(...vector);
        if (vector.length < 3 || !length || Math.hypot(vector[0], vector[1]) >= length / 3) return [0, 1];
        const bySize = vector.map((value, i) => i).sort((a, b) => Math.abs(vector[b]) - Math.abs(vector[a]) || a - b);
        return bySize.slice(0, 2).sort((a, b) => a - b);
    }

    const api = {
        viewPlane,
        characteristic,
        solve
    };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else root.EigenMath = api;
})(typeof window !== "undefined" ? window : this);
