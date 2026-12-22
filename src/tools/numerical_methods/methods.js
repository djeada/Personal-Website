/* The numerical methods. Each run is recorded as frames (what to say and which
   line of code is running), shapes to draw and rows of the worked table. */
(function(root) {
    "use strict";

    const Expression = root.Expression || require("./expression.js");

    const SUPER = "⁰¹²³⁴⁵⁶⁷⁸⁹";
    const raise = (n) => String(n).replace("-", "⁻").replace(/\d/g, (d) => SUPER[d]);

    function format(v, digits = 6) {
        if (v === null || v === undefined || Number.isNaN(v)) return "–";
        if (!Number.isFinite(v)) return v > 0 ? "∞" : "−∞";
        if (v === 0) return "0";
        const size = Math.abs(v);
        if (size >= 1e6 || size < 1e-4) {
            const [m, e] = v.toExponential(Math.min(3, digits - 1)).split("e");
            return `${Number(m)}×10${raise(Number(e))}`.replace("-", "−");
        }
        return String(Number(v.toPrecision(digits))).replace("-", "−");
    }

    /* ---- The rules themselves ---- */
    const difference = {
        forward: (f, x, h) => (f(x + h) - f(x)) / h,
        backward: (f, x, h) => (f(x) - f(x - h)) / h,
        central: (f, x, h) => (f(x + h) - f(x - h)) / (2 * h)
    };
    const quadrature = {
        midpoint(f, a, b, n) {
            const h = (b - a) / n;
            let total = 0;
            for (let i = 0; i < n; i++) total += h * f(a + (i + 0.5) * h);
            return total;
        },
        trapezoid(f, a, b, n) {
            const h = (b - a) / n;
            let total = (f(a) + f(b)) / 2;
            for (let i = 1; i < n; i++) total += f(a + i * h);
            return total * h;
        },
        simpson(f, a, b, n) {
            const h = (b - a) / n;
            let total = f(a) + f(b);
            for (let i = 1; i < n; i++) total += (i % 2 ? 4 : 2) * f(a + i * h);
            return total * h / 3;
        }
    };
    const slopes = {
        euler: (f, x, y) => [f(x, y)],
        heun(f, x, y, h) {
            const k1 = f(x, y);
            return [k1, f(x + h, y + h * k1)];
        },
        rk4(f, x, y, h) {
            const k1 = f(x, y),
                k2 = f(x + h / 2, y + h * k1 / 2),
                k3 = f(x + h / 2, y + h * k2 / 2);
            return [k1, k2, k3, f(x + h, y + h * k3)];
        }
    };
    const average = {
        euler: (k) => k[0],
        heun: (k) => (k[0] + k[1]) / 2,
        rk4: (k) => (k[0] + 2 * k[1] + 2 * k[2] + k[3]) / 6
    };

    function solve(method, f, x0, y0, end, n) {
        const h = (end - x0) / n;
        let y = y0;
        for (let i = 0; i < n; i++) y += h * average[method](slopes[method](f, x0 + i * h, y, h));
        return y;
    }

    const PICARD_POINTS = 2001;

    function picardPass(f, xs, ys, y0) {
        const h = (xs[xs.length - 1] - xs[0]) / (xs.length - 1),
            out = [y0];
        let before = f(xs[0], ys[0]);
        for (let i = 1; i < xs.length; i++) {
            const now = f(xs[i], ys[i]);
            out.push(out[i - 1] + h * (before + now) / 2);
            before = now;
        }
        return out;
    }

    /* ---- Reference answers ---- */
    const GAUSS = [
        [0, 128 / 225],
        [Math.sqrt(5 - 2 * Math.sqrt(10 / 7)) / 3, (322 + 13 * Math.sqrt(70)) / 900],
        [Math.sqrt(5 + 2 * Math.sqrt(10 / 7)) / 3, (322 - 13 * Math.sqrt(70)) / 900]
    ];

    function gauss(f, a, b, n) {
        const half = (b - a) / n / 2;
        let total = 0;
        for (let i = 0; i < n; i++) {
            const mid = a + (2 * i + 1) * half;
            for (const [u, w] of GAUSS) total += w * (u ? f(mid - u * half) + f(mid + u * half) : f(mid));
        }
        return total * half;
    }

    /* Two resolutions must agree, otherwise there is no trustworthy reference. */
    function agreed(fine, coarse, tolerance) {
        return Number.isFinite(fine) && Math.abs(fine - coarse) <= tolerance * (1 + Math.abs(fine)) ? fine : null;
    }
    const trueIntegral = (f, a, b) => agreed(gauss(f, a, b, 4000), gauss(f, a, b, 2000), 1e-5);

    function trueSolution(f, x0, y0, end) {
        const n = 4000,
            h = (end - x0) / n,
            ys = [y0];
        for (let i = 0; i < n; i++) ys.push(ys[i] + h * average.rk4(slopes.rk4(f, x0 + i * h, ys[i], h)));
        if (agreed(ys[n], solve("rk4", f, x0, y0, end, n / 2), 1e-7) === null) return null;
        return {
            ys,
            at(x) {
                const p = Math.max(0, Math.min(n, (x - x0) / h)),
                    i = Math.min(n - 1, Math.floor(p + 1e-9)),
                    u = p - i;
                if (u < 1e-6) return ys[i];
                if (u > 1 - 1e-6) return ys[i + 1];
                const x1 = x0 + i * h,
                    d0 = h * f(x1, ys[i]),
                    d1 = h * f(x1 + h, ys[i + 1]);
                return ys[i] * (1 + 2 * u) * (1 - u) ** 2 + d0 * u * (1 - u) ** 2 + ys[i + 1] * u * u * (3 - 2 * u) + d1 * u * u * (u - 1);
            }
        };
    }

    /* ---- Recording ---- */
    function recorder() {
        const frames = [],
            shapes = [],
            rows = [];
        return {
            frames,
            shapes,
            rows,
            frame(line, text, result = null, exact) {
                frames.push({
                    line,
                    text,
                    result,
                    exact
                });
                return frames.length - 1;
            },
            draw(shape, until = Infinity) {
                shapes.push(Object.assign({
                    from: frames.length - 1,
                    until
                }, shape));
                return shapes[shapes.length - 1];
            },
            row(cells) {
                rows.push({
                    from: frames.length - 1,
                    cells
                });
            }
        };
    }
    const off = (value, exact) => (exact === null ? "" : Math.abs(value - exact) < 1e-14 * (1 + Math.abs(exact)) ? " That is exact, up to rounding." : ` Off by ${format(Math.abs(value - exact), 3)}.`);
    const miss = (value, exact) => (exact === null ? null : Math.abs(value - exact));

    function stopIfBroken(value, where) {
        if (!Number.isFinite(value)) throw new Error(`The formula has no finite value at x = ${format(where)}.`);
        return value;
    }

    function derivative(key, {
        tree,
        x,
        h
    }) {
        const f = Expression.compile(tree),
            slope = Expression.dual(tree, x)[1],
            exact = Number.isFinite(slope) ? slope : null,
            r = recorder(),
            left = key === "forward" ? 0 : -1,
            right = key === "backward" ? 0 : 1,
            name = (side) => (side === 0 ? "f(x)" : side > 0 ? "f(x + h)" : "f(x − h)");
        const fx = stopIfBroken(f(x), x);
        r.frame(0, exact === null ? `The curve has no single slope at x = ${format(x)}. Watch what the formula reports anyway.` : `We want the slope of the curve at x = ${format(x)}. The dashed line has the exact slope, ${format(exact)}.`);
        r.draw({
            type: "point",
            x,
            y: fx,
            color: "ink"
        });
        let before = null;
        for (let k = 0; k < 7; k++) {
            const step = h / 2 ** k,
                a = x + left * step,
                b = x + right * step,
                fa = stopIfBroken(f(a), a),
                fb = stopIfBroken(f(b), b),
                value = difference[key](f, x, step),
                secant = {
                    type: "secant",
                    x: a,
                    y: fa,
                    slope: value,
                    color: "gold"
                },
                error = miss(value, exact);
            if (k === 0) {
                r.frame(1, `Read the curve at x = ${format(a)}: ${name(left)} = ${format(fa)}.`);
                const shared = [{
                    type: "point",
                    x: a,
                    y: fa,
                    color: "moon",
                    stem: true
                }];
                const first = r.draw(shared[0]);
                r.frame(2, `Read it again at x = ${format(b)}: ${name(right)} = ${format(fb)}.`);
                const second = r.draw({
                    type: "point",
                    x: b,
                    y: fb,
                    color: "moon",
                    stem: true
                });
                r.frame(3, `Divide the rise, ${format(fb - fa)}, by the run, ${format(b - a)}. The slope is ${format(value)}.${off(value, exact)}`, value);
                first.until = second.until = r.frames.length;
            } else {
                const ratio = error > 0 && before > 0 ? before / error : null;
                r.frame(3, `Halve the step to h = ${format(step)}. The slope is ${format(value)}.${off(value, exact)}${ratio && ratio > 1.05 ? ` The error is ${format(ratio, 2)} times smaller.` : ""}`, value);
                for (const [px, py] of [
                        [a, fa],
                        [b, fb]
                    ]) r.draw({
                    type: "point",
                    x: px,
                    y: py,
                    color: "moon",
                    stem: true
                }, r.frames.length);
            }
            r.draw(secant, k === 6 ? Infinity : r.frames.length);
            r.row([format(step), format(fa, 8), format(fb, 8), format(value, 8), format(error, 3), before && error ? format(before / error, 3) : "–"]);
            before = error;
        }
        return Object.assign(r, {
            exact,
            head: ["h", name(left), name(right), "Slope", "Error", "Error shrank by"],
            view: [x - 2.6 * h, x + 2.6 * h],
            curve: f,
            tangent: exact === null ? null : {
                x,
                y: fx,
                slope: exact
            }
        });
    }

    function integral(key, {
        tree,
        a,
        b,
        n
    }) {
        const f = Expression.compile(tree),
            exact = trueIntegral(f, a, b),
            h = (b - a) / n,
            r = recorder(),
            at = (i) => (i === n ? b : a + i * h),
            read = (x) => stopIfBroken(f(x), x);
        r.frame(1, `Split the range from ${format(a)} to ${format(b)} into ${n} panels, each h = ${format(h)} wide.`);
        let total = 0;
        const weight = (i) => (key === "simpson" ? (i === 0 || i === n ? 1 : i % 2 ? 4 : 2) : i === 0 || i === n ? 1 : 2),
            node = (i) => r.row([i, format(at(i)), format(read(at(i))), weight(i), format(weight(i) * read(at(i)))]);
        if (key !== "midpoint") node(0);
        for (let i = 0; i < n; i += key === "simpson" ? 2 : 1) {
            const x0 = at(i);
            let area, text, points, marks;
            if (key === "midpoint") {
                const m = a + (i + 0.5) * h,
                    y = read(m);
                area = h * y;
                points = [
                    [x0, y],
                    [at(i + 1), y]
                ];
                marks = [
                    [m, y]
                ];
                text = `Panel ${i + 1}: the height at the middle, x = ${format(m)}, is ${format(y)}.`;
            } else if (key === "trapezoid") {
                const y0 = read(x0),
                    y1 = read(at(i + 1));
                area = h * (y0 + y1) / 2;
                points = marks = [
                    [x0, y0],
                    [at(i + 1), y1]
                ];
                text = `Panel ${i + 1}: join the heights ${format(y0)} and ${format(y1)} with a straight line.`;
            } else {
                const m = at(i + 1),
                    y0 = read(x0),
                    y1 = read(m),
                    y2 = read(at(i + 2));
                area = h / 3 * (y0 + 4 * y1 + y2);
                marks = [
                    [x0, y0],
                    [m, y1],
                    [at(i + 2), y2]
                ];
                points = Array.from({
                    length: 25
                }, (_, j) => {
                    const u = j / 12 - 1;
                    return [m + u * h, y1 + u * (y2 - y0) / 2 + u * u * (y0 - 2 * y1 + y2) / 2];
                });
                text = `Panels ${i + 1} and ${i + 2}: pass a parabola through the three heights ${format(y0)}, ${format(y1)} and ${format(y2)}.`;
            }
            total += area;
            r.frame(5, `${text} Its area is ${format(area)}, and the total so far is ${format(total)}.`, total);
            r.draw({
                type: "area",
                points,
                color: "gold"
            });
            for (const [px, py] of marks) r.draw({
                type: "point",
                x: px,
                y: py,
                color: "gold"
            });
            if (key === "midpoint") r.row([i + 1, format(a + (i + 0.5) * h), format(read(a + (i + 0.5) * h)), format(area), format(total)]);
            else {
                node(i + 1);
                if (key === "simpson") node(i + 2);
            }
        }
        r.frame(6, `The estimate is ${format(total, 8)}.${off(total, exact)}`, total);
        return Object.assign(r, {
            exact,
            total,
            head: key === "midpoint" ? ["Panel", "Middle x", "f(x)", "Area", "Total so far"] : ["i", "xᵢ", "f(xᵢ)", "Weight", "Weight × f(xᵢ)"],
            sum: key === "midpoint" ? null : key === "simpson" ? `Add the last column, then multiply by h/3 = ${format(h / 3)}: ${format(total, 8)}.` : `Add the last column, then multiply by h/2 = ${format(h / 2)}: ${format(total, 8)}.`,
            view: [a - (b - a) * 0.06, b + (b - a) * 0.06],
            curve: f,
            zero: true
        });
    }

    function equation(key, {
        tree,
        a: x0,
        b: end,
        y0,
        n
    }) {
        const f = Expression.compile(tree),
            truth = trueSolution(f, x0, y0, end),
            exactAt = (x) => (truth ? truth.at(x) : null),
            r = recorder(),
            view = [x0 - (end - x0) * 0.04, end + (end - x0) * 0.04];
        const base = {
            truth,
            field: f,
            view,
            exact: exactAt(end),
            start: [x0, y0]
        };
        if (key === "picard") return picard(r, base, tree, f, x0, y0, end, n);
        const h = (end - x0) / n,
            K = "₁₂₃₄";
        r.frame(1, `Start at the known point: y = ${format(y0)} at x = ${format(x0)}. Each step is h = ${format(h)} long.`, y0, truth ? y0 : null);
        r.draw({
            type: "point",
            x: x0,
            y: y0,
            color: "gold"
        });
        const blanks = {
            euler: 1,
            heun: 2,
            rk4: 4
        } [key];
        r.row([0, format(x0), format(y0), ...Array(blanks).fill("–"), format(y0), truth ? "0" : "–"]);
        let y = y0;
        for (let i = 0; i < n; i++) {
            const x = x0 + i * h,
                k = slopes[key](f, x, y, h),
                next = y + h * average[key](k),
                x1 = i === n - 1 ? end : x0 + (i + 1) * h;
            if (!Number.isFinite(next) || Math.abs(next) > 1e12) {
                r.frame(3, `The values grow without limit after x = ${format(x)}, so the run stops here. Try more steps or a shorter range.`, y, exactAt(x));
                r.stopped = true;
                break;
            }
            const scratch = [],
                guide = (shape) => scratch.push(r.draw(Object.assign({
                    color: "moon"
                }, shape)));
            if (key === "euler") r.frame(3, `Step ${i + 1}: the slope at (${format(x)}, ${format(y)}) is ${format(k[0])}. Follow it to y = ${format(next)}.${off(next, exactAt(x1))}`, next, exactAt(x1));
            else if (key === "heun") {
                const guess = y + h * k[0];
                r.frame(3, `Step ${i + 1}, predict: the slope here is k₁ = ${format(k[0])}. Following it would reach ${format(guess)}.`, y, exactAt(x));
                guide({
                    type: "line",
                    points: [
                        [x, y],
                        [x1, guess]
                    ],
                    dash: true
                });
                guide({
                    type: "point",
                    x: x1,
                    y: guess
                });
                r.frame(4, `Step ${i + 1}, look ahead: the slope at the predicted point is k₂ = ${format(k[1])}.`, y, exactAt(x));
                guide({
                    type: "slope",
                    x: x1,
                    y: guess,
                    slope: k[1],
                    h
                });
                r.frame(5, `Step ${i + 1}, correct: use the average slope, ${format(average.heun(k))}. This gives y = ${format(next)}.${off(next, exactAt(x1))}`, next, exactAt(x1));
            } else {
                const spots = [
                        [x, y],
                        [x + h / 2, y + h * k[0] / 2],
                        [x + h / 2, y + h * k[1] / 2],
                        [x1, y + h * k[2]]
                    ],
                    where = ["at the start", "half way, reached with k₁", "half way again, reached with k₂", "at the end, reached with k₃"];
                spots.forEach(([px, py], j) => {
                    r.frame(3 + j, `Step ${i + 1}, slope ${j + 1} of 4: ${where[j]}, k${K[j]} = ${format(k[j])}.`, y, exactAt(x));
                    guide({
                        type: "slope",
                        x: px,
                        y: py,
                        slope: k[j],
                        h
                    });
                    guide({
                        type: "point",
                        x: px,
                        y: py
                    });
                });
                r.frame(7, `Step ${i + 1}: average the four slopes, counting the middle two twice. This gives ${format(average.rk4(k))}, so y = ${format(next)}.${off(next, exactAt(x1))}`, next, exactAt(x1));
            }
            r.draw({
                type: "line",
                points: [
                    [x, y],
                    [x1, next]
                ],
                color: "gold"
            });
            r.draw({
                type: "point",
                x: x1,
                y: next,
                color: "gold",
                late: true
            });
            scratch.forEach((s) => {
                s.until = r.frames.length;
            });
            r.row([i + 1, format(x1), format(y), ...k.map((v) => format(v)), format(next), format(miss(next, exactAt(x1)), 3)]);
            y = next;
        }
        if (!r.stopped) r.frame(key === "rk4" ? 9 : key === "heun" ? 7 : 5, `After ${n} steps, y(${format(end)}) ≈ ${format(y, 8)}.${off(y, base.exact)}`, y);
        return Object.assign(r, base, {
            total: y,
            head: ["Step", "x", "Old y", ...(key === "euler" ? ["Slope"] : Array.from({
                length: blanks
            }, (_, i) => `k${K[i]}`)), "New y", "Error"]
        });
    }

    const gcd = (a, b) => (b ? gcd(b, a % b) : a);

    function fraction(v) {
        for (let d = 1; d <= 50400; d = d < 60 ? d + 1 : d + 60) {
            const n = Math.round(v * d);
            if (Math.abs(v * d - n) < 1e-9 * Math.max(1, Math.abs(n)) && Math.abs(n) < 1e5 && n !== 0) {
                const g = gcd(Math.abs(n), d);
                return [n / g, d / g];
            }
        }
        return null;
    }

    /* Coefficients as text: [1, 1, 0.5] becomes 1 + x + x²/2. */
    function showPolynomial(c, limit = 7) {
        const terms = c.map((v, i) => [v, i]).filter(([v]) => Math.abs(v) > 1e-12);
        if (!terms.length) return "0";
        const text = terms.slice(0, limit).map(([v, i], at) => {
            const power = i === 0 ? "" : i === 1 ? "x" : `x${raise(i)}`,
                q = fraction(Math.abs(v)),
                size = q ? (power ? `${q[0] === 1 ? "" : q[0]}${power}${q[1] === 1 ? "" : `/${q[1]}`}` : q[1] === 1 ? `${q[0]}` : `${q[0]}/${q[1]}`) : `${format(Math.abs(v), 4)}${power ? ` ${power}` : ""}`;
            return `${v < 0 ? (at ? " − " : "−") : at ? " + " : ""}${size}`;
        }).join("");
        return terms.length > limit ? `${text} + …` : text;
    }

    function integrate(c, x0, y0) {
        const out = [0, ...c.map((v, i) => v / (i + 1))];
        out[0] = y0 - out.reduceRight((s, v) => s * x0 + v, 0);
        return out;
    }

    function picard(r, base, tree, f, x0, y0, end, n) {
        const xs = Array.from({
                length: PICARD_POINTS
            }, (_, i) => x0 + (end - x0) * i / (PICARD_POINTS - 1)),
            truth = xs.map((x) => (base.truth ? base.truth.at(x) : null)),
            thin = (ys) => xs.map((x, i) => [x, ys[i]]).filter((_, i) => i % 10 === 0);
        let ys = xs.map(() => y0),
            poly = [y0];
        const worst = (values) => (base.truth ? values.reduce((m, v, i) => Math.max(m, Math.abs(v - truth[i])), 0) : null);
        r.frame(3, `Pass 0: guess that y never changes, so y = ${format(y0)} everywhere.`, y0);
        let last = r.draw({
            type: "line",
            points: thin(ys),
            color: "gold"
        });
        r.draw({
            type: "point",
            x: x0,
            y: y0,
            color: "gold"
        });
        r.row([0, format(y0), "–", format(worst(ys), 3), showPolynomial(poly)]);
        r.errors = [worst(ys)];
        for (let k = 1; k <= n; k++) {
            const next = picardPass(f, xs, ys, y0);
            if (!next.every((v) => Number.isFinite(v) && Math.abs(v) < 1e12)) {
                r.frame(5, `Pass ${k} no longer gives finite values. Picard iteration only works close enough to the start, so try a shorter range.`, ys[ys.length - 1]);
                r.stopped = true;
                break;
            }
            const inside = poly && Expression.polynomial(tree, poly);
            poly = inside && inside.every(Number.isFinite) ? integrate(inside, x0, y0) : null;
            if (poly && poly.length > 41) poly = null;
            const change = next.reduce((m, v, i) => Math.max(m, Math.abs(v - ys[i])), 0),
                value = next[next.length - 1],
                worstNow = worst(next);
            r.frame(8, `Pass ${k}: put the last curve into the formula and integrate it. y(${format(end)}) ≈ ${format(value)}.${worstNow === null ? "" : ` The curve is now off by at most ${format(worstNow, 3)}.`}`, value);
            last.until = r.frames.length - 1;
            r.draw({
                type: "line",
                points: last.points,
                color: "faint",
                still: true
            });
            last = r.draw({
                type: "line",
                points: thin(next),
                color: "gold",
                morph: last.points
            });
            r.row([k, format(value), format(change, 3), format(worstNow, 3), poly ? showPolynomial(poly) : "–"]);
            r.errors.push(worstNow);
            ys = next;
        }
        r.formulas = r.rows.some((row, i) => i && row.cells[4] !== "–");
        return Object.assign(r, base, {
            total: ys[ys.length - 1],
            head: ["Pass", `y(${format(end)})`, "Largest change", "Largest error", "Formula of this pass"]
        });
    }

    /* ---- Error against step size ---- */
    function convergence(kind, p) {
        const f = Expression.compile(p.tree);
        if (kind === "derivative") {
            const exact = Expression.dual(p.tree, p.x)[1];
            return Object.keys(difference).map((key) => ({
                key,
                points: Array.from({
                    length: 29
                }, (_, i) => p.h * 10 ** (-i / 2)).map((h) => [h, Math.abs(difference[key](f, p.x, h) - exact)])
            }));
        }
        const range = p.b - p.a,
            sizes = Array.from({
                length: 10
            }, (_, i) => 2 ** (i + 1));
        if (kind === "integral") {
            const exact = trueIntegral(f, p.a, p.b);
            return Object.keys(quadrature).map((key) => ({
                key,
                points: sizes.map((n) => [range / n, exact === null ? NaN : Math.abs(quadrature[key](f, p.a, p.b, n) - exact)])
            }));
        }
        const truth = trueSolution(f, p.a, p.y0, p.b);
        return Object.keys(slopes).map((key) => ({
            key,
            points: sizes.map((n) => [range / n, truth ? Math.abs(solve(key, f, p.a, p.y0, p.b, n) - truth.ys[truth.ys.length - 1]) : NaN])
        }));
    }

    /* Error of one rule at the settings chosen on the page. */
    function errorAt(key, p) {
        const f = Expression.compile(p.tree);
        if (METHODS[key].kind === "integral") {
            const exact = trueIntegral(f, p.a, p.b);
            return exact === null ? NaN : Math.abs(quadrature[key](f, p.a, p.b, p.n) - exact);
        }
        const truth = trueSolution(f, p.a, p.y0, p.b);
        return truth ? Math.abs(solve(key, f, p.a, p.y0, p.b, p.n) - truth.ys[truth.ys.length - 1]) : NaN;
    }

    /* The order seen in the data: how many times the error halves when h halves. */
    function order(points, floor = 1e-10) {
        const good = points.filter(([, e]) => Number.isFinite(e) && e > floor);
        if (good.length < 3) return null;
        const [a, b] = good.slice(-2);
        return Math.log(a[1] / b[1]) / Math.log(a[0] / b[0]);
    }

    const code = (text) => text.trim().split("\n");
    const METHODS = {
        forward: {
            kind: "derivative",
            name: "Forward difference",
            idea: "Compare the point with one a small step ahead.",
            code: code(`
def forward_difference(f, x, h):
    a = f(x)
    b = f(x + h)
    return (b - a) / h`)
        },
        backward: {
            kind: "derivative",
            name: "Backward difference",
            idea: "Compare the point with one a small step behind.",
            code: code(`
def backward_difference(f, x, h):
    a = f(x - h)
    b = f(x)
    return (b - a) / h`)
        },
        central: {
            kind: "derivative",
            name: "Central difference",
            idea: "Step both ways. The largest errors of the two sides cancel.",
            code: code(`
def central_difference(f, x, h):
    a = f(x - h)
    b = f(x + h)
    return (b - a) / (2 * h)`)
        },
        midpoint: {
            kind: "integral",
            name: "Midpoint rule",
            idea: "Give each panel the height of the curve at its middle.",
            code: code(`
def midpoint_rule(f, a, b, n):
    h = (b - a) / n
    total = 0
    for i in range(n):
        x = a + (i + 0.5) * h
        total += h * f(x)
    return total`)
        },
        trapezoid: {
            kind: "integral",
            name: "Trapezoidal rule",
            idea: "Join neighbouring points with straight lines.",
            code: code(`
def trapezoidal_rule(f, a, b, n):
    h = (b - a) / n
    total = 0
    for i in range(n):
        x = a + i * h
        total += h * (f(x) + f(x + h)) / 2
    return total`)
        },
        simpson: {
            kind: "integral",
            name: "Simpson's rule",
            idea: "Pass a parabola through each group of three points. The number of panels must be even.",
            code: code(`
def simpsons_rule(f, a, b, n):
    h = (b - a) / n
    total = 0
    for i in range(0, n, 2):
        x = a + i * h
        total += h / 3 * (f(x) + 4 * f(x + h) + f(x + 2 * h))
    return total`)
        },
        euler: {
            kind: "equation",
            name: "Euler's method",
            idea: "Follow the slope at the start of each step.",
            code: code(`
def euler(f, x, y, end, n):
    h = (end - x) / n
    for i in range(n):
        y += h * f(x, y)
        x += h
    return y`)
        },
        heun: {
            kind: "equation",
            name: "Heun's method",
            idea: "Predict with one slope, look at the slope there, then use the average.",
            code: code(`
def heun(f, x, y, end, n):
    h = (end - x) / n
    for i in range(n):
        k1 = f(x, y)
        k2 = f(x + h, y + h * k1)
        y += h * (k1 + k2) / 2
        x += h
    return y`)
        },
        rk4: {
            kind: "equation",
            name: "Runge-Kutta 4",
            idea: "Combine four slopes: one at the start, two half way and one at the end.",
            code: code(`
def rk4(f, x, y, end, n):
    h = (end - x) / n
    for i in range(n):
        k1 = f(x, y)
        k2 = f(x + h / 2, y + h * k1 / 2)
        k3 = f(x + h / 2, y + h * k2 / 2)
        k4 = f(x + h, y + h * k3)
        y += h * (k1 + 2 * k2 + 2 * k3 + k4) / 6
        x += h
    return y`)
        },
        picard: {
            kind: "equation",
            name: "Picard iteration",
            idea: "Guess the whole curve, integrate the formula along it, and repeat with the better curve.",
            code: code(`
def picard(f, x0, y0, end, passes, points=2001):
    h = (end - x0) / (points - 1)
    xs = [x0 + i * h for i in range(points)]
    ys = [y0] * points
    for _ in range(passes):
        slopes = [f(x, y) for x, y in zip(xs, ys)]
        ys = [y0]
        for i in range(points - 1):
            ys.append(ys[-1] + h * (slopes[i] + slopes[i + 1]) / 2)
    return ys[-1]`)
        }
    };
    const RUN = {
        derivative,
        integral,
        equation
    };
    const run = (key, problem) => RUN[METHODS[key].kind](key, problem);

    const api = {
        METHODS,
        run,
        convergence,
        errorAt,
        order,
        format,
        showPolynomial
    };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else root.NumericalMethods = api;
})(typeof window !== "undefined" ? window : this);
