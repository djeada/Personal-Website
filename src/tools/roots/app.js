document.addEventListener("DOMContentLoaded", () => {
    "use strict";

    const input = document.getElementById("coefficients");
    const output = document.getElementById("output-roots");
    const copy = document.getElementById("copy-roots");
    const status = document.getElementById("root-status");
    const equation = document.getElementById("plot-heading");
    const hint = document.getElementById("plot-hint");
    const canvas = document.getElementById("canvas");
    const ctx = canvas.getContext("2d");
    const presets = document.querySelectorAll("[data-coefficients]");
    const views = document.querySelectorAll("[data-view]");
    // Plot margins in CSS pixels. They follow the root font size, which grows on large monitors.
    let left = 54,
        rightInset = 24;
    let solution = null;
    let plane = false;
    let cursor = null;

    const format = (n, digits = 12) => String(Number(n.toPrecision(digits)));
    const evaluate = x => solution.coefficients.reduce((y, a) => y * x + a, 0);

    function polynomial(coefficients) {
        return coefficients.map((a, i) => {
            if (!a) return "";
            const power = coefficients.length - i - 1;
            const sign = a < 0 ? (i ? " − " : "−") : (i ? " + " : "");
            const factor = power && Math.abs(a) === 1 ? "" : Math.abs(a);
            const exponent = String(power).replace(/\d/g, d => "⁰¹²³⁴⁵⁶⁷⁸⁹" [d]);
            return sign + factor + (power ? "x" : "") + (power > 1 ? exponent : "");
        }).join("");
    }

    function rootText({
        real,
        imag
    }) {
        if (!imag) return format(real);
        const sign = imag < 0 ? "-" : "+";
        const magnitude = format(Math.abs(imag));
        const term = (magnitude === "1" ? "" : magnitude) + "i";
        if (!real) return imag < 0 ? "-" + term : term;
        return format(real) + " " + sign + " " + term;
    }

    function groupRoots(roots) {
        const groups = [];
        for (const z of roots) {
            const match = groups.find(r => Math.hypot(r.real - z.real, r.imag - z.imag) <=
                1e-12 * Math.hypot(z.real, z.imag));
            if (match) match.count++;
            else groups.push({
                ...z,
                count: 1
            });
        }
        return groups;
    }

    function showResults() {
        const roots = solution?.roots || [];
        const groups = solution?.groups || [];
        const real = roots.filter(r => !r.imag).length;
        equation.textContent = solution ? "P(x) = " + polynomial(solution.coefficients) : "P(x)";
        copy.disabled = !solution;
        output.replaceChildren();
        for (const z of groups) {
            const item = document.createElement("li");
            const label = document.createElement("small");
            item.className = z.imag ? "nonreal" : "real";
            label.textContent = (z.imag ? "Non-real" : "Real") + (z.count > 1 ? " · ×" + z.count : "");
            item.append(rootText(z) + " ", label);
            output.append(item);
        }

        const metrics = [roots.length, real, roots.length - real, groups.length];
        document.querySelectorAll("#roots-metrics dd").forEach((el, i) => {
            el.textContent = solution ? metrics[i] : "–";
        });
        let insight = "A root is a value of x where P(x) equals zero.";
        if (solution) {
            if (groups.some(z => z.count > 1)) {
                insight = "The × count gives each root’s multiplicity. At a real root of even multiplicity the curve touches the axis and turns back. At an odd one it crosses.";
            } else if (real < roots.length) {
                insight = "Non-real roots come in conjugate pairs. In the complex plane they appear as reflections across the real axis.";
            } else {
                insight = "Each green point marks a zero of P(x). The curve changes sign when it crosses the horizontal axis at a simple root.";
            }
        }
        document.getElementById("roots-insight").textContent = insight;
        presets.forEach(button => button.setAttribute("aria-pressed",
            String(!!solution && input.value.replace(/\s/g, "") === button.dataset.coefficients.replace(/\s/g, ""))));
        setView(plane);
    }


    function bounds(aspect) {
        const {
            groups
        } = solution;
        if (plane) {
            const halfHeight = Math.max(...groups.map(z => Math.max(Math.abs(z.real) / aspect, Math.abs(z.imag)))) * 1.35 || 1;
            return [-halfHeight * aspect, halfHeight * aspect, -halfHeight, halfHeight];
        }
        const xs = groups.filter(z => !z.imag).map(z => z.real);
        const centers = xs.length ? xs : groups.map(z => z.real);
        const lo = Math.min(...centers);
        const hi = Math.max(...centers);
        const imagSpan = xs.length ? 0 : Math.max(...groups.map(z => Math.abs(z.imag))) * 2;
        const pad = Math.max((hi - lo) * 0.22, imagSpan) || Math.max(2, Math.abs(lo) * 0.25);
        const left = lo - pad;
        const right = hi + pad;
        let bottom = 0,
            top = 0;
        for (let i = 0; i <= 400; i++) {
            const y = evaluate(left + (right - left) * i / 400);
            bottom = Math.min(bottom, y);
            top = Math.max(top, y);
        }
        const margin = (top - bottom) * 0.13;
        return [left, right, bottom - margin, top + margin];
    }

    function ticks(min, max, count) {
        const unit = (max - min) / count;
        const scale = 10 ** Math.floor(Math.log10(unit));
        const step = [1, 2, 5, 10].find(n => n * scale >= unit) * scale;
        const first = Math.ceil(min / step);
        return Array.from({
            length: count + 1
        }, (_, i) => (first + i) * step).filter(v => v <= max);
    }

    function render() {
        const w = canvas.clientWidth,
            h = canvas.clientHeight;
        if (!w || !h) return;
        const ratio = window.devicePixelRatio || 1;
        const u = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
        left = 54 * u;
        rightInset = 24 * u;
        if (canvas.width !== Math.round(w * ratio)) canvas.width = Math.round(w * ratio);
        if (canvas.height !== Math.round(h * ratio)) canvas.height = Math.round(h * ratio);
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.clearRect(0, 0, w, h);
        ctx.setLineDash([]);
        ctx.lineWidth = 1;
        const colors = ToolShared.palette();
        ctx.font = `${13 * u}px "IBM Plex Mono", monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = colors.ink2;
        if (!solution) {
            ctx.fillText("Enter coefficients to plot the roots.", w / 2, h / 2);
            hint.textContent = "";
            return;
        }
        const right = w - rightInset,
            top = 26 * u,
            bottom = h - 32 * u;
        const width = right - left,
            height = bottom - top;
        const [x0, x1, y0, y1] = bounds(width / height);
        if (!Number.isFinite(x1 - x0) || !Number.isFinite(y1 - y0) || x1 <= x0 || y1 <= y0) {
            ctx.fillText("Outside the plot range", w / 2, h / 2);
            hint.textContent = "Try the complex plane or rescale the coefficients.";
            return;
        }
        if (!plane) {
            canvas.setAttribute("role", "slider");
            canvas.tabIndex = 0;
            canvas.setAttribute("aria-valuemin", x0);
            canvas.setAttribute("aria-valuemax", x1);
            const x = x0 + (cursor ?? 0.5) * (x1 - x0);
            canvas.setAttribute("aria-valuenow", x);
            canvas.setAttribute("aria-valuetext", "x = " + format(x, 10) + ", P(x) = " + format(evaluate(x), 6));
        }
        const X = x => left + (x - x0) / (x1 - x0) * width;
        const Y = y => bottom - (y - y0) / (y1 - y0) * height;
        const line = (x, y, endX, endY, color) => {
            ctx.strokeStyle = color;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(endX, endY);
            ctx.stroke();
        };
        ctx.fillStyle = colors.ink3;
        for (const x of ticks(x0, x1, Math.max(3, Math.floor(width / (60 * u))))) {
            line(X(x), top, X(x), bottom, x === 0 ? colors.ruleStrong : colors.grid);
            ctx.fillText(format(x), X(x), h - 14 * u, 50 * u);
        }
        ctx.textAlign = "right";
        for (const y of ticks(y0, y1, Math.floor(height / (36 * u)))) {
            line(left, Y(y), right, Y(y), y === 0 ? colors.ruleStrong : colors.grid);
            ctx.fillText(format(y, 6), left - 9, Y(y), left - 12);
        }
        ctx.fillText(plane ? "Re" : "x", w - 2, Y(0));
        ctx.fillText(plane ? "Im" : "P(x)", left - 9, 10 * u);

        if (!plane) {
            ctx.beginPath();
            for (let px = 0; px <= width; px++) {
                ctx.lineTo(left + px, Y(evaluate(x0 + px / width * (x1 - x0))));
            }
            ctx.strokeStyle = colors.gold;
            ctx.lineJoin = "round";
            ctx.lineWidth = 2.8;
            ctx.stroke();
        }

        const points = solution.groups.filter(z => plane || !z.imag);
        ctx.textAlign = "center";
        const labels = [];
        for (const z of points) {
            const x = X(z.real),
                y = Y(z.imag);
            ctx.fillStyle = z.imag ? colors.moon : colors.verdigris;
            ctx.beginPath();
            ctx.arc(x, y, 6, 0, Math.PI * 2);
            ctx.lineWidth = 2;
            ctx.strokeStyle = colors.canvas;
            ctx.fill();
            ctx.stroke();
            const text = rootText(z);
            const size = ctx.measureText(text).width + 10;
            const pos = y < 28 * u ? y + 20 * u : y - 20 * u;
            if (x + size / 2 > w || x - size / 2 < 0 || labels.some(l => Math.abs(l.x - x) < (l.size + size) / 2 && Math.abs(l.pos - pos) < 20 * u)) continue;
            labels.push({
                x,
                pos,
                size
            });
            ctx.fillStyle = colors.canvas;
            ctx.fillRect(x - size / 2, pos - 9 * u, size, 18 * u);
            ctx.fillStyle = z.imag ? colors.moon : colors.verdigris;
            ctx.fillText(text, x, pos);
        }
        if (plane) {
            hint.textContent = "Horizontal is the real part, vertical the imaginary part.";
        } else if (cursor === null) {
            hint.textContent = "Tap, hover, or use the arrow keys to inspect.";
        } else {
            const px = left + cursor * width;
            const x = x0 + (px - left) / width * (x1 - x0);
            const y = evaluate(x);
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 4]);
            line(px, top, px, bottom, colors.ink3);
            ctx.beginPath();
            ctx.arc(px, Y(y), 5, 0, Math.PI * 2);
            ctx.fillStyle = colors.gold;
            ctx.fill();
            hint.textContent = "x = " + format(x, 10) + ", P(x) = " + format(y, 5);
        }
    }

    function setView(showPlane) {
        plane = showPlane;
        cursor = null;
        views.forEach(button => {
            button.disabled = !solution;
            button.setAttribute("aria-pressed", String((button.dataset.view === "plane") === plane));
        });
        document.getElementById("curve-key").hidden = plane;
        document.getElementById("complex-key").hidden = !plane;
        canvas.setAttribute("role", "img");
        for (const attr of ["tabindex", "aria-valuemin", "aria-valuemax", "aria-valuenow", "aria-valuetext"]) {
            canvas.removeAttribute(attr);
        }
        canvas.setAttribute("aria-label", (plane ? "Complex roots of " : "Real graph of ") + equation.textContent);
        render();
    }

    function update(message, state = "") {
        status.textContent = message;
        status.className = "status-message " + state;
        input.setAttribute("aria-invalid", String(state === "is-error"));
    }

    function calculate() {
        try {
            solution = PolynomialSolver.solve(input.value);
        } catch (error) {
            solution = null;
            showResults();
            update(error.message, "is-error");
            input.focus();
            return;
        }
        solution.groups = groupRoots(solution.roots);
        plane = solution.roots.every(z => z.imag !== 0);
        showResults();
        update("Roots of " + equation.textContent + " are " + solution.roots.map(rootText).join(", "), "is-success");
    }

    document.getElementById("root-form").addEventListener("submit", event => {
        event.preventDefault();
        calculate();
    });

    function resetResults() {
        solution = null;
        plane = false;
        showResults();
        update("");
    }
    input.addEventListener("input", resetResults);
    document.getElementById("clear").addEventListener("click", () => {
        input.value = "";
        resetResults();
        input.focus();
    });
    presets.forEach(button => button.addEventListener("click", () => {
        input.value = button.dataset.coefficients;
        calculate();
    }));
    views.forEach(button => button.addEventListener("click", () => setView(button.dataset.view === "plane")));
    copy.addEventListener("click", async () => {
        const current = solution;
        try {
            await navigator.clipboard.writeText(current.roots.map(rootText).join("\n"));
            if (solution === current) update("Roots copied.");
        } catch {
            if (solution === current) update("Copy unavailable. Select the roots below to copy them.");
        }
    });

    function inspect(event) {
        if (!solution || plane) return;
        cursor = Math.min(1, Math.max(0, (event.offsetX - left) / (canvas.clientWidth - left - rightInset)));
        render();
    }

    canvas.addEventListener("keydown", event => {
        if (canvas.getAttribute("role") !== "slider") return;
        const value = cursor ?? 0.5;
        const step = event.shiftKey ? 0.1 : 0.01;
        const positions = {
            Home: 0,
            End: 1,
            ArrowLeft: value - step,
            ArrowRight: value + step,
            ArrowDown: value - step,
            ArrowUp: value + step
        };
        if (!Object.hasOwn(positions, event.key)) return;
        event.preventDefault();
        cursor = Math.min(1, Math.max(0, positions[event.key]));
        render();
    });
    canvas.addEventListener("pointerdown", inspect);
    canvas.addEventListener("pointermove", inspect);
    canvas.addEventListener("pointerleave", event => {
        if (event.pointerType === "mouse" && cursor !== null) {
            cursor = null;
            render();
        }
    });
    new ResizeObserver(render).observe(canvas);
    ToolShared.onThemeChange(render);
    calculate();
});