(function() {
    "use strict";

    const $ = (id) => document.getElementById(id);
    const {
        METHODS,
        run,
        convergence,
        order,
        format
    } = window.NumericalMethods;
    const Expression = window.Expression;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const SECONDS = [2.4, 1.5, 0.9, 0.5, 0.2, 0.06];

    /* The first example of each kind is the one worked through in the articles. */
    const EXAMPLES = {
        equation: [
            ["Logistic growth", "y(1-y)", 0, 4, 0.1, 4],
            ["y′ = x + y", "x+y", 0, 1, 1, 4],
            ["Cooling", "-0.8(y-20)", 0, 5, 90, 5],
            ["Fast decay", "-5y", 0, 3, 1, 7],
            ["Oscillating rate", "y*cos(x)", 0, 6, 1, 8],
            ["Falling with drag", "9.8-0.2y^2", 0, 2, 0, 6]
        ],
        integral: [
            ["1/x", "1/x", 1, 2, 4],
            ["Sine arch", "sin(x)", 0, "3.14159265358979", 4],
            ["Bell curve", "exp(-x^2)", -2, 2, 6],
            ["Square root", "sqrt(x)", 0, 1, 4],
            ["Cubic", "x^3-2x+2", 0, 2, 2],
            ["Wavy", "2+sin(3x)", 0, 4, 8]
        ],
        derivative: [
            ["ln(x) at 2", "ln(x)", 2, 0.4],
            ["sin(x) at 1", "sin(x)", 1, 0.8],
            ["x³ at 1", "x^3", 1, 0.5],
            ["eˣ at 0", "exp(x)", 0, 1],
            ["Corner: |x| at 0", "abs(x)", 0, 1],
            ["Fast wave", "sin(8x)", 1, 0.4]
        ]
    };
    const FIELDS = {
        equation: ["formula", "from", "to", "start", "count"],
        integral: ["formula", "from", "to", "count"],
        derivative: ["formula", "point", "step-size"]
    };
    const LABEL = {
        equation: "y′ =",
        integral: "f(x) =",
        derivative: "f(x) ="
    };
    const LEGEND = {
        equation: [
            ["gold", "This method"],
            ["moon", "Slopes it tries"],
            ["verdigris", "Exact solution", true],
            ["ink-3", "Direction field"]
        ],
        integral: [
            ["ink", "f(x)"],
            ["gold", "Area counted"]
        ],
        derivative: [
            ["ink", "f(x)"],
            ["moon", "Points read"],
            ["gold", "Estimated slope"],
            ["verdigris", "Exact slope", true]
        ]
    };

    const saved = {};
    let kind = null,
        problem = null,
        trace = null,
        study = null,
        at = 0,
        t = 1,
        playing = false,
        wait = 0,
        clock = 0,
        raf = 0,
        scale = null;

    const method = () => $("method").value;
    const color = (c, name) => ({
        ink: c.ink2,
        faint: c.ruleStrong
    } [name] || c[name]);

    /* ---- Reading the form ---- */
    function read() {
        const number = (id, name) => {
            const v = $(id).value.trim() === "" ? NaN : Number($(id).value);
            if (!Number.isFinite(v) || Math.abs(v) > 1e6) throw new Error(`Enter a number for “${name}”.`);
            return v;
        };
        const p = {
            tree: Expression.parse($("formula").value, kind === "equation" ? "xy" : "x")
        };
        if (kind === "derivative") {
            p.x = number("point", "At x");
            p.h = number("step-size", "Step h");
            if (p.h <= 0) throw new Error("The step h must be larger than 0.");
            return p;
        }
        p.a = number("from", "From x");
        p.b = number("to", "To x");
        if (p.b <= p.a) throw new Error("“To x” must be larger than “From x”.");
        p.n = number("count", $("count-label").textContent);
        const most = method() === "picard" ? 12 : 60;
        if (!Number.isInteger(p.n) || p.n < 1 || p.n > most) throw new Error(`Use a whole number from 1 to ${most}.`);
        if (method() === "simpson" && p.n % 2) throw new Error("Simpson's rule needs an even number of panels.");
        if (kind === "equation") p.y0 = number("start", "Start y");
        return p;
    }

    /* ---- Plot ---- */
    function fit(canvas) {
        const w = canvas.clientWidth,
            h = canvas.clientHeight,
            r = Math.min(devicePixelRatio || 1, 2);
        if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) {
            canvas.width = Math.round(w * r);
            canvas.height = Math.round(h * r);
        }
        const ctx = canvas.getContext("2d");
        ctx.setTransform(r, 0, 0, r, 0, 0);
        ctx.clearRect(0, 0, w, h);
        return {
            ctx,
            w,
            h,
            /* Text and margins follow the page's font size, which grows on large monitors. */
            u: parseFloat(getComputedStyle(document.documentElement).fontSize) / 16
        };
    }

    function ticks(low, high, count) {
        const rough = (high - low) / count,
            base = 10 ** Math.floor(Math.log10(rough)),
            step = [1, 2, 5, 10].map((k) => k * base).find((s) => s >= rough),
            out = [];
        for (let k = Math.ceil(low / step); k * step <= high; k++) out.push(Number((k * step).toPrecision(12)));
        return out;
    }

    /* The y range: all of the true curve, and as much of the estimate as fits beside it. */
    function bounds() {
        const [x0, x1] = trace.view,
            ys = [];
        if (trace.curve)
            for (let i = 0; i <= 200; i++) ys.push(trace.curve(x0 + (x1 - x0) * i / 200));
        if (trace.truth) ys.push(...trace.truth.ys.filter((_, i) => i % 20 === 0));
        const drawn = trace.shapes.filter((s) => s.type === "point" || s.type === "line").flatMap((s) => s.points ? s.points.map((p) => p[1]) : [s.y]);
        const clean = (list) => list.filter(Number.isFinite).sort((a, b) => a - b);
        let main = clean(ys);
        if (trace.curve && main.length > 20) {
            const span = main[190] - main[10] || 1,
                wide = main[main.length - 1] - main[0] > 8 * span;
            if (wide) main = main.filter((v) => v > main[10] - span && v < main[Math.min(main.length - 1, 190)] + span);
        }
        const all = clean(drawn);
        if (!main.length) main = all;
        let low = main[0],
            high = main[main.length - 1];
        const reach = (high - low || Math.abs(high) || 1) * 3;
        if (all.length) {
            low = Math.min(low, Math.max(all[0], low - reach));
            high = Math.max(high, Math.min(all[all.length - 1], high + reach));
        }
        if (trace.zero) {
            low = Math.min(0, low);
            high = Math.max(0, high);
        }
        if (high - low < 1e-9 * (1 + Math.abs(high))) {
            low -= 1;
            high += 1;
        }
        const pad = (high - low) * 0.09;
        return [low - (trace.zero && low === 0 ? 0 : pad), high + pad];
    }

    function draw() {
        if (!trace) return;
        const canvas = $("plot"),
            {
                ctx,
                w,
                h,
                u
            } = fit(canvas);
        if (!w || !h) return;
        const c = window.ToolShared.palette(),
            [x0, x1] = trace.view,
            [y0, y1] = trace.bounds,
            box = {
                l: 52 * u,
                r: w - 10,
                t: 8,
                b: h - 28 * u
            },
            X = (x) => box.l + (x - x0) / (x1 - x0) * (box.r - box.l),
            Y = (y) => Math.max(-4000, Math.min(4000, box.b - (y - y0) / (y1 - y0) * (box.b - box.t))),
            ease = t * t * (3 - 2 * t);
        scale = {
            box,
            x0,
            x1,
            y0,
            y1
        };
        ctx.font = `400 ${12.5 * u}px "IBM Plex Sans", system-ui, sans-serif`;
        ctx.lineWidth = 1;
        ctx.textBaseline = "middle";
        for (const v of ticks(y0, y1, 6)) {
            const y = Math.round(Y(v)) + 0.5;
            ctx.strokeStyle = v === 0 ? c.ruleStrong : c.rule;
            ctx.beginPath();
            ctx.moveTo(box.l, y);
            ctx.lineTo(box.r, y);
            ctx.stroke();
            ctx.fillStyle = c.ink3;
            ctx.textAlign = "right";
            ctx.fillStyle = c.ink2;
            ctx.fillText(format(v, 4), box.l - 7 * u, y);
        }
        for (const v of ticks(x0, x1, w < 500 ? 4 : 8)) {
            const x = Math.round(X(v)) + 0.5;
            ctx.strokeStyle = c.rule;
            ctx.beginPath();
            ctx.moveTo(x, box.t);
            ctx.lineTo(x, box.b);
            ctx.stroke();
            ctx.fillStyle = c.ink3;
            ctx.textAlign = "center";
            ctx.fillStyle = c.ink2;
            ctx.fillText(format(v, 4), x, box.b + 15 * u);
        }
        ctx.save();
        ctx.beginPath();
        ctx.rect(box.l, box.t, box.r - box.l, box.b - box.t);
        ctx.clip();

        const path = (points) => {
            ctx.beginPath();
            let pen = false;
            for (const [x, y] of points) {
                if (!Number.isFinite(y)) pen = false;
                else if (pen) ctx.lineTo(X(x), Y(y));
                else {
                    ctx.moveTo(X(x), Y(y));
                    pen = true;
                }
            }
        };
        const dot = (x, y, r = 5.5 * u) => {
            ctx.beginPath();
            ctx.arc(X(x), Y(y), r, 0, 7);
            ctx.fill();
        };

        if (trace.field) {
            ctx.strokeStyle = c.ink3;
            ctx.globalAlpha = 0.8;
            ctx.lineWidth = 1.25 * u;
            const gap = (w < 500 ? 26 : 34) * u;
            ctx.beginPath();
            for (let px = box.l + gap / 2; px < box.r; px += gap)
                for (let py = box.t + gap / 2; py < box.b; py += gap) {
                    const x = x0 + (px - box.l) / (box.r - box.l) * (x1 - x0),
                        y = y0 + (box.b - py) / (box.b - box.t) * (y1 - y0),
                        k = trace.field(x, y) * (box.b - box.t) / (y1 - y0) * (x1 - x0) / (box.r - box.l);
                    if (!Number.isFinite(k)) continue;
                    const half = gap * 0.3 / Math.hypot(1, k);
                    ctx.moveTo(px - half, py + half * k);
                    ctx.lineTo(px + half, py - half * k);
                }
            ctx.stroke();
            ctx.globalAlpha = 1;
        }

        const visible = trace.shapes.filter((s) => s.from <= at && at < s.until),
            grow = (s) => (s.from === at ? ease : 1);
        for (const s of visible.filter((k) => k.type === "area")) {
            const g = grow(s),
                pts = s.points.map(([x, y]) => [x, y * g]);
            path([
                [pts[0][0], 0], ...pts, [pts[pts.length - 1][0], 0]
            ]);
            ctx.closePath();
            ctx.fillStyle = c.gold;
            ctx.globalAlpha = s.from === at ? 0.42 : 0.26;
            ctx.fill();
            ctx.globalAlpha = 1;
            ctx.strokeStyle = c.gold;
            ctx.lineWidth = 1.5 * u;
            ctx.stroke();
        }
        if (trace.curve) {
            const count = Math.round(box.r - box.l);
            path(Array.from({
                length: count + 1
            }, (_, i) => {
                const x = x0 + (x1 - x0) * i / count;
                return [x, trace.curve(x)];
            }));
            ctx.strokeStyle = c.ink2;
            ctx.lineWidth = 2.5 * u;
            ctx.stroke();
        }
        if (trace.truth || trace.tangent) {
            const g = trace.tangent,
                n = trace.truth?.ys.length - 1;
            path(g ? [
                [x0, g.y + g.slope * (x0 - g.x)],
                [x1, g.y + g.slope * (x1 - g.x)]
            ] : trace.truth.ys.map((y, i) => [trace.start[0] + (problem.b - problem.a) * i / n, y]).filter((_, i) => i % 10 === 0));
            ctx.strokeStyle = c.verdigris;
            ctx.lineWidth = 2.5 * u;
            ctx.setLineDash([6, 5]);
            ctx.stroke();
            ctx.setLineDash([]);
        }
        const layer = {
            line: 0,
            secant: 1,
            slope: 2,
            point: 3
        };
        for (const s of visible.filter((k) => k.type !== "area").sort((a, b) => (layer[a.type] - layer[b.type]) || (b.still ? 1 : 0) - (a.still ? 1 : 0))) {
            const g = s.still ? 1 : grow(s);
            ctx.strokeStyle = ctx.fillStyle = color(c, s.color);
            ctx.lineWidth = (s.color === "gold" ? 3 : 2.5) * u;
            if (s.type === "line") {
                if (s.morph) path(s.points.map(([x, y], i) => [x, s.morph[i][1] + (y - s.morph[i][1]) * g]));
                else if (s.points.length === 2) {
                    const [
                        [ax, ay],
                        [bx, by]
                    ] = s.points;
                    path([
                        [ax, ay],
                        [ax + (bx - ax) * g, ay + (by - ay) * g]
                    ]);
                } else path(s.points);
                if (s.color === "faint") ctx.lineWidth = 1.5 * u;
                if (s.dash) ctx.setLineDash([5, 4]);
                ctx.stroke();
                ctx.setLineDash([]);
            } else if (s.type === "secant") {
                path([
                    [s.x - (s.x - x0) * g, s.y - s.slope * (s.x - x0) * g],
                    [s.x + (x1 - s.x) * g, s.y + s.slope * (x1 - s.x) * g]
                ]);
                ctx.stroke();
            } else if (s.type === "slope") {
                const half = s.h * 0.3 * g;
                path([
                    [s.x - half, s.y - s.slope * half],
                    [s.x + half, s.y + s.slope * half]
                ]);
                ctx.lineWidth = 3.5 * u;
                ctx.stroke();
            } else {
                if (s.stem) {
                    ctx.lineWidth = 1;
                    ctx.setLineDash([3, 3]);
                    path([
                        [s.x, y0],
                        [s.x, s.y]
                    ]);
                    ctx.stroke();
                    ctx.setLineDash([]);
                }
                if (!s.late || g > 0.9) dot(s.x, s.y);
            }
        }
        const f = trace.frames[at];
        if (at === trace.frames.length - 1 && trace.truth && f.result !== null && !trace.stopped) {
            ctx.strokeStyle = c.ember;
            ctx.lineWidth = 2.5 * u;
            path([
                [problem.b, f.result],
                [problem.b, trace.exact]
            ]);
            ctx.stroke();
        }
        ctx.restore();
    }

    /* ---- Player ---- */
    function readout() {
        const f = trace.frames[at],
            last = trace.frames.length - 1;
        $("operation-label").textContent = f.text;
        $("operation-label").dataset.done = String(at === last);
        $("estimate").textContent = format(f.result);
        $("exact").textContent = format(f.exact === undefined ? trace.exact : f.exact);
        $("step-count").textContent = `${at} / ${last}`;
        const bar = $("scrub");
        bar.max = last;
        bar.value = at;
        bar.setAttribute("aria-valuetext", `Step ${at} of ${last}`);
        $("step-back").disabled = at === 0;
        $("step").disabled = at === last;
        $("start-run").textContent = playing ? "Pause" : at === last ? "Replay" : "Play";
        [...$("code").children].forEach((line, i) => line.classList.toggle("is-current", i === f.line));
        const rows = [...$("values-body").children];
        let current = null;
        rows.forEach((row, i) => {
            const from = trace.rows[i].from;
            row.classList.toggle("is-ahead", from > at);
            row.classList.toggle("is-current", from === at);
            if (from === at) current = row;
        });
        if (current) {
            const box = document.querySelector(".nm-values"),
                top = current.offsetTop - 40;
            if (top < box.scrollTop || current.offsetTop + current.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top;
        }
    }

    function tick(now) {
        raf = 0;
        const dt = Math.min(100, now - clock) / 1000,
            pace = SECONDS[$("speed").value - 1];
        clock = now;
        t = Math.min(1, t + dt / Math.min(0.45, pace * 0.6));
        if (playing) {
            wait -= dt;
            if (wait <= 0) {
                wait = pace;
                at++;
                t = reduced.matches ? 1 : 0;
                if (at >= trace.frames.length - 1) {
                    at = trace.frames.length - 1;
                    playing = false;
                }
                readout();
            }
        }
        draw();
        if (playing || t < 1) wake();
    }

    function wake() {
        if (raf) return;
        clock = performance.now();
        raf = requestAnimationFrame(tick);
    }

    function go(index, animate = true) {
        playing = false;
        const next = Math.max(0, Math.min(trace.frames.length - 1, index)),
            forward = next === at + 1;
        at = next;
        t = animate && forward && !reduced.matches ? 0 : 1;
        readout();
        if (t < 1) wake();
        else draw();
    }

    function play() {
        if (!trace) return;
        if (playing) {
            playing = false;
            return readout();
        }
        if (at === trace.frames.length - 1) go(0, false);
        playing = true;
        wait = 0;
        readout();
        wake();
    }

    /* ---- Tables and the error chart ---- */
    const cell = (tag, text) => {
        const el = document.createElement(tag);
        if (text !== undefined) el.textContent = text;
        return el;
    };

    function fillValues() {
        $("values-head").replaceChildren(...trace.head.map((text) => {
            const th = cell("th", text);
            th.scope = "col";
            if (text === "Formula of this pass") th.className = "is-formula";
            return th;
        }));
        $("values-body").replaceChildren(...trace.rows.map((row) => {
            const tr = cell("tr");
            row.cells.forEach((text, i) => {
                const el = cell(i ? "td" : "th", i ? text : undefined);
                if (!i) {
                    el.scope = "row";
                    const b = cell("button", text);
                    b.type = "button";
                    b.setAttribute("aria-label", `${trace.head[0]} ${text}: show this step`);
                    el.append(b);
                } else if (trace.head[i] === "Formula of this pass") el.className = "is-formula";
                tr.append(el);
            });
            tr.onclick = () => go(row.from, false);
            return tr;
        }));
        $("values-sum").textContent = trace.sum || (method() !== "picard" ? "" : trace.formulas ? "The formulas are exact. Each one is the starting value plus the integral of the pass before it." : "These passes have no short formula, so the curves are integrated numerically at 2,001 points.");
    }

    /* The chosen method is always drawn in the accent colour. */
    const tone = (key) => (key === method() ? "gold" : ["ink3", "moon"][study.filter((s) => s.key !== method()).findIndex((s) => s.key === key)]);

    function fillErrors() {
        const chosen = method(),
            picard = chosen === "picard";
        study = picard ? [{
            key: chosen,
            points: trace.errors.map((e, i) => [i, e])
        }] : convergence(kind, problem);
        const known = study.some((s) => s.points.some(([, e]) => Number.isFinite(e) && e !== null));
        $("error-note").textContent = !known ? "There is no exact value to compare with for this problem, so the error cannot be measured." : picard ? "The largest error of the whole curve after each pass. It can grow at first on a long range before it starts to fall." : kind === "derivative" ? "Each line is one method on your formula, from large steps on the right to tiny steps on the left. A steeper line is a better method. On the far left the lines rise again, because rounding takes over." : "Each line is one method on your formula, from large steps on the right to small steps on the left. A steeper line means that smaller steps pay off more.";
        const head = picard ? ["Method", "Passes", "Largest error"] : kind === "derivative" ? ["Method", "Error at your h", "Error at h/2", "Measured order", "Best error, at h ="] : ["Method", "Error at your h", "Error at h/2", "Measured order", "Formula calls at your h"];
        $("error-head").replaceChildren(...head.map((text) => {
            const th = cell("th", text);
            th.scope = "col";
            return th;
        }));
        const calls = {
            euler: (n) => n,
            heun: (n) => 2 * n,
            rk4: (n) => 4 * n,
            midpoint: (n) => n,
            trapezoid: (n) => n + 1,
            simpson: (n) => (n % 2 ? "–" : n + 1)
        };
        $("error-body").replaceChildren(...study.map((s, i) => {
            const tr = cell("tr"),
                name = cell("th"),
                key = cell("span");
            name.scope = "row";
            key.className = "key";
            key.style.setProperty("--c", `var(--g-${tone(s.key).replace("ink3", "ink-3")})`);
            name.append(key, METHODS[s.key].name);
            let values;
            if (picard) values = [s.points.length - 1, format(s.points[s.points.length - 1][1], 3)];
            else {
                const error = (half) => {
                    if (s.key === "simpson" && problem.n % 2 && !half) return NaN;
                    const p = Object.assign({}, problem, kind === "derivative" ? {
                            h: problem.h / (half ? 2 : 1)
                        } : {
                            n: problem.n * (half ? 2 : 1)
                        }),
                        r = kind === "derivative" ? convergence(kind, p)[i].points[0][1] : window.NumericalMethods.errorAt(s.key, p);
                    return r;
                };
                const smooth = kind === "derivative" ? s.points.filter(([h]) => h >= problem.h * 1e-3) : s.points,
                    measured = order(smooth);
                values = [format(error(false), 3), format(error(true), 3), measured === null ? "–" : measured.toFixed(1)];
                if (kind === "derivative") {
                    const good = s.points.filter(([, e]) => Number.isFinite(e)),
                        best = good.length ? good.reduce((a, b) => (b[1] < a[1] ? b : a)) : null;
                    values.push(best ? `${format(best[1], 2)}, at ${format(best[0], 2)}` : "–");
                } else values.push(calls[s.key](problem.n));
            }
            tr.append(name, ...values.map((v) => cell("td", v)));
            return tr;
        }));
        drawErrors();
    }

    function drawErrors() {
        if (!study) return;
        const {
            ctx,
            w,
            h,
            u
        } = fit($("error-chart"));
        if (!w) return;
        const c = window.ToolShared.palette(),
            picard = method() === "picard",
            clean = study.map((s) => s.points.filter(([, e]) => Number.isFinite(e) && e !== null).map(([x, e]) => [picard ? x : Math.log10(x), Math.log10(Math.max(e, 1e-16))])),
            all = clean.flat();
        ctx.textBaseline = "middle";
        ctx.font = `400 ${12.5 * u}px "IBM Plex Sans", system-ui, sans-serif`;
        if (!all.length) {
            ctx.fillStyle = c.ink3;
            ctx.textAlign = "center";
            ctx.fillText("No exact value to compare with", w / 2, h / 2);
            return;
        }
        const low = Math.floor(Math.min(...all.map((p) => p[1]))),
            high = Math.max(low + 1, Math.ceil(Math.max(...all.map((p) => p[1])))),
            left = Math.min(...all.map((p) => p[0])),
            right = Math.max(left + 1e-9, Math.max(...all.map((p) => p[0]))),
            box = {
                l: 52 * u,
                r: w - 14,
                t: 22 * u,
                b: h - 40 * u
            },
            X = (v) => box.l + 8 + (v - left) / (right - left) * (box.r - box.l - 16),
            Y = (v) => box.b - (v - low) / (high - low) * (box.b - box.t),
            power = (v) => format(10 ** v, 2).replace("1×", "");
        const every = Math.ceil((high - low) / 7);
        ctx.lineWidth = 1;
        for (let v = low; v <= high; v += every) {
            ctx.strokeStyle = c.rule;
            ctx.beginPath();
            ctx.moveTo(box.l, Math.round(Y(v)) + 0.5);
            ctx.lineTo(box.r, Math.round(Y(v)) + 0.5);
            ctx.stroke();
            ctx.fillStyle = c.ink3;
            ctx.textAlign = "right";
            ctx.fillText(power(v), box.l - 7 * u, Y(v));
        }
        ctx.textAlign = "center";
        const skip = picard ? 1 : Math.max(1, Math.ceil((right - left) / (w < 500 ? 4 : 8)));
        for (let v = Math.ceil(left - 1e-9); v <= right + 1e-9; v += skip) ctx.fillText(picard ? v : power(v), X(v), box.b + 14 * u);
        ctx.fillText(picard ? "Pass" : "Step size h", (box.l + box.r) / 2, h - 10 * u);
        ctx.textAlign = "left";
        ctx.fillText("Error", 4, 9 * u);
        clean.forEach((points, i) => {
            const mine = study[i].key === method();
            ctx.strokeStyle = ctx.fillStyle = c[tone(study[i].key)];
            ctx.lineWidth = (mine ? 3 : 1.5) * u;
            ctx.beginPath();
            points.forEach(([x, y], j) => ctx[j ? "lineTo" : "moveTo"](X(x), Y(y)));
            ctx.stroke();
            points.forEach(([x, y]) => {
                ctx.beginPath();
                ctx.arc(X(x), Y(y), (mine ? 3.5 : 2) * u, 0, 7);
                ctx.fill();
            });
        });
    }

    /* ---- Updating ---- */
    function showKind() {
        const next = METHODS[method()].kind;
        if (kind && kind !== next) saved[kind] = FIELDS[kind].map((id) => $(id).value);
        const changed = kind !== next;
        kind = next;
        document.querySelectorAll("[data-for]").forEach((el) => {
            el.hidden = !el.dataset.for.split(" ").includes(kind);
        });
        $("formula-label").textContent = LABEL[kind];
        $("formula-help").textContent = kind === "equation" ? "Use x and y, + − * / ^, and functions such as sin, exp, ln or sqrt." : "Use x, + − * / ^, and functions such as sin, exp, ln or sqrt.";
        $("plot").dataset.kind = kind;
        $("count-label").textContent = kind === "integral" ? "Panels" : method() === "picard" ? "Passes" : "Steps";
        const shown = LEGEND[kind].filter(([name]) => name !== "moon" || kind === "derivative" || method() === "heun" || method() === "rk4");
        if (method() === "picard") shown.splice(1, 0, ["rule-strong", "Earlier passes"]);
        $("legend").replaceChildren(...shown.map(([name, text, line]) => {
            const li = cell("li"),
                i = cell("i");
            i.style.setProperty("--c", `var(--g-${name})`);
            if (line) i.className = "is-line";
            li.append(i, text);
            return li;
        }));
        if (!changed) return;
        $("examples").replaceChildren(...EXAMPLES[kind].map(([name, ...values]) => {
            const b = cell("button", name);
            b.type = "button";
            b.className = "chip-btn";
            b.onclick = () => {
                fill(values);
                update();
            };
            return b;
        }));
        fill(saved[kind] || EXAMPLES[kind][0].slice(1));
    }

    function fill(values) {
        FIELDS[kind].forEach((id, i) => {
            $(id).value = values[i];
        });
        if (method() === "picard" && Number($("count").value) > 12) $("count").value = 12;
    }

    function update() {
        playing = false;
        const m = METHODS[method()];
        $("method-name").textContent = m.name;
        $("idea").textContent = m.idea;
        let next, p;
        try {
            p = read();
            next = run(method(), p);
        } catch (error) {
            $("problem-error").textContent = error.message;
            return;
        }
        $("problem-error").textContent = "";
        problem = p;
        trace = next;
        trace.bounds = bounds();
        at = 0;
        t = 1;
        $("code").replaceChildren(...m.code.map((text) => cell("span", text)));
        fillValues();
        readout();
        draw();
        fillErrors();
    }

    function choose() {
        showKind();
        if (method() === "simpson" && Number($("count").value) % 2) $("count").value = Number($("count").value) + 1;
        if (method() === "picard" && Number($("count").value) > 12) $("count").value = 12;
        update();
    }

    const KEYS = {
        formula: "f",
        from: "from",
        to: "to",
        start: "y",
        count: "n",
        point: "x",
        "step-size": "h"
    };

    function open() {
        const q = new URLSearchParams(location.hash.slice(1));
        if (Object.hasOwn(METHODS, q.get("method") || "")) $("method").value = q.get("method");
        showKind();
        FIELDS[kind].forEach((id) => {
            if (q.has(KEYS[id])) $(id).value = q.get(KEYS[id]).slice(0, 120);
        });
        choose();
    }

    $("method").onchange = choose;
    Object.keys(KEYS).forEach((id) => $(id).addEventListener("input", update));
    $("start-run").onclick = play;
    $("step").onclick = () => trace && go(at + 1);
    $("step-back").onclick = () => trace && go(at - 1);
    $("restart").onclick = () => trace && go(0, false);
    $("scrub").oninput = () => trace && go(Number($("scrub").value), false);
    $("reset-defaults").onclick = () => {
        Object.keys(saved).forEach((k) => delete saved[k]);
        $("speed").value = 3;
        fill(EXAMPLES[kind][0].slice(1));
        choose();
    };
    $("copy-link").onclick = async () => {
        const q = new URLSearchParams({
            method: method()
        });
        FIELDS[kind].forEach((id) => q.set(KEYS[id], $(id).value));
        const url = `${location.origin}${location.pathname}#${q}`;
        try {
            await navigator.clipboard.writeText(url);
            window.ToolShared.showToast("Link copied. It opens this problem.", "success");
        } catch {
            history.replaceState(null, "", url);
            window.ToolShared.showToast("The link is now in the address bar.", "info");
        }
    };

    /* Drag the plot: the point for derivatives, the starting value for equations. */
    const plot = $("plot");
    const drag = (e) => {
        if (!scale || kind === "integral") return;
        const {
            box,
            x0,
            x1,
            y0,
            y1
        } = drag.scale,
            r = plot.getBoundingClientRect(),
            nice = (v, span) => Number(v.toFixed(Math.max(0, 2 - Math.floor(Math.log10(span)))));
        if (kind === "derivative") $("point").value = nice(drag.from + (e.clientX - drag.at) / (box.r - box.l) * (x1 - x0), x1 - x0);
        else $("start").value = nice(y0 + (box.b - (e.clientY - r.top)) / (box.b - box.t) * (y1 - y0), y1 - y0);
        const keep = at;
        update();
        if (trace) go(Math.min(keep, trace.frames.length - 1), false);
    };
    plot.addEventListener("pointerdown", (e) => {
        if (kind === "integral" || !problem) return;
        drag.scale = scale;
        drag.at = e.clientX;
        drag.from = problem.x;
        plot.setPointerCapture(e.pointerId);
    });
    plot.addEventListener("pointermove", (e) => {
        if (plot.hasPointerCapture(e.pointerId)) drag(e);
    });
    document.addEventListener("keydown", (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest("input, textarea, select, button, a, summary, [role=slider]")) return;
        if (e.code === "Space") {
            e.preventDefault();
            play();
        } else if (e.code === "ArrowRight") $("step").click();
        else if (e.code === "ArrowLeft") $("step-back").click();
    });
    window.addEventListener("hashchange", () => {
        if (location.hash.includes("method=")) open();
    });
    const redraw = () => {
        draw();
        drawErrors();
    };
    open();
    new ResizeObserver(redraw).observe(plot);
    window.ToolShared.onThemeChange(redraw);
    document.fonts?.ready.then(redraw);
})();
