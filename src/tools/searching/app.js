document.addEventListener("DOMContentLoaded", () => {
    "use strict";
    const $ = (id) => document.getElementById(id),
        algorithms = window.SearchTraces,
        ui = {
            algorithm: $("algorithm"),
            target: $("search-target"),
            note: $("sorted-note")
        },
        sorted = (v) => v.slice().sort((a, b) => a - b),
        spread = (n, i) => Math.round(5 + 94 * i / Math.max(1, n - 1)),
        inks = {
            linear: "ink3",
            binary: "gold",
            jump: "ember",
            interpolation: "moon"
        };
    /* Room for the numbers on the left of the cost chart. */
    const AXIS = 34;
    let target = 0,
        lab = null,
        wanted = null,
        data = [];

    const pick = (values) => values[Math.floor(Math.random() * values.length)];

    function setTarget(value) {
        target = value;
        ui.target.value = value;
        $("target-value").textContent = value;
    }

    /* Checks needed for every value in the array, and for one that is missing. */
    function costs() {
        const order = sorted(data);
        return Object.entries(algorithms).map(([key, a]) => {
            const checks = order.map((t) => a.trace(a.sorted ? order : data, t).checks);
            const gaps = [-1, 1000];
            for (let i = 1; i < order.length; i++)
                if (order[i] - order[i - 1] > 1) gaps.push(order[i - 1] + 1, order[i] - 1);
            const missing = Math.max(...gaps.map((t) => a.trace(a.sorted ? order : data, t).checks));
            return {
                key,
                name: a.name,
                checks,
                missing,
                average: checks.reduce((x, y) => x + y, 0) / checks.length,
                worst: Math.max(...checks)
            };
        });
    }
    let table = [];

    function compare() {
        table = costs();
        $("compare-body").replaceChildren(...table.map((row) => {
            const tr = document.createElement("tr"),
                th = document.createElement("th"),
                key = document.createElement("i");
            th.scope = "row";
            key.className = "key";
            key.style.setProperty("--c", `var(--g-${{ink3: "ink-3"}[inks[row.key]] || inks[row.key]})`);
            th.append(key, row.name);
            tr.append(th, ...[row.average.toFixed(1), row.worst, row.missing].map((v) => {
                const td = document.createElement("td");
                td.textContent = v;
                return td;
            }));
            return tr;
        }));
        drawCosts();
    }

    function drawCosts() {
        if (!table.length) return;
        const {
            ctx,
            w,
            h,
            u
        } = window.ArrayLab.fit($("cost-chart")), c = window.ArrayLab.palette(),
            n = data.length,
            left = AXIS * u,
            bottom = h - 40 * u,
            top = 10 * u,
            max = Math.max(...table.map((r) => r.worst)),
            slot = (w - left - 8) / n,
            y = (v) => bottom - (bottom - top) * v / max;
        ctx.clearRect(0, 0, w, h);
        ctx.font = `400 ${12 * u}px "IBM Plex Mono", monospace`;
        ctx.textAlign = "right";
        const step = Math.max(1, Math.ceil(max / 5));
        for (let v = 0; v <= max; v += step) {
            ctx.fillStyle = c.rule;
            ctx.fillRect(left, Math.round(y(v)), w - left - 8, 1);
            ctx.fillStyle = c.ink3;
            ctx.fillText(v, left - 7 * u, y(v) + 4 * u);
        }
        ctx.textAlign = "center";
        ctx.fillText("Target, from smallest to largest value", left + (w - left) / 2, h - 5 * u);
        const order = sorted(data),
            every = Math.ceil(28 * u / slot);
        order.forEach((v, i) => {
            if (i % every === 0) ctx.fillText(v, left + slot * (i + .5), bottom + 17 * u);
        });
        const at = order.indexOf(target);
        if (at >= 0) {
            ctx.globalAlpha = .18;
            ctx.fillStyle = c.gold;
            ctx.fillRect(left + slot * at, top, slot, bottom - top);
            ctx.globalAlpha = 1;
        }
        table.forEach((row) => {
            const now = row.key === ui.algorithm.value;
            ctx.strokeStyle = c[inks[row.key]];
            ctx.lineWidth = now ? 3 : 1.5;
            ctx.beginPath();
            row.checks.forEach((v, i) => {
                ctx.lineTo(left + slot * i, y(v));
                ctx.lineTo(left + slot * (i + 1), y(v));
            });
            ctx.stroke();
        });
    }

    function retarget() {
        const text = ui.target.value.trim(),
            value = Number(text);
        if (text === "") setTarget(pick(data));
        else if (Number.isInteger(value) && value >= 0 && value <= 999) setTarget(value);
        else {
            window.ToolShared.showToast("Enter a whole number from 0 to 999", "error");
            ui.target.value = target;
            return;
        }
        lab.load();
    }

    lab = window.ArrayLab.create({
        canvas: "searching-canvas",
        algorithms,
        first: "binary",
        target: () => target,
        run(a, values) {
            ui.note.textContent = a.sorted ? "This search needs sorted data, so your array is shown sorted." : "This search works in any order, so your array is shown as entered.";
            return a.trace(a.sorted ? sorted(values) : values, target);
        },
        data(l) {
            data = l.original;
            setTarget(wanted ?? pick(data));
            wanted = null;
            compare();
        },
        changed: drawCosts,
        theme: compare,
        link: () => ({
            target
        }),
        open(q) {
            const t = q.get("target");
            wanted = t !== null && /^\d{1,3}$/.test(t) ? Number(t) : null;
        },
        presets: {
            sorted: (n) => Array.from({
                length: n
            }, (_, i) => spread(n, i)),
            clustered: (n) => Array.from({
                length: n
            }, (_, i) => i < n - 2 ? 1 + i : [600, 990][i - n + 2]),
            duplicates: (n) => Array.from({
                length: n
            }, () => pick([15, 30, 45, 60, 75, 90]))
        }
    });
    ui.target.addEventListener("change", retarget);
    $("missing-target").addEventListener("click", () => {
        const order = sorted(data),
            gaps = [];
        for (let i = 1; i < order.length; i++)
            if (order[i] - order[i - 1] > 1) gaps.push(order[i - 1] + 1);
        setTarget(gaps.length ? pick(gaps) : Math.min(999, order.at(-1) + 1));
        lab.load();
    });
    $("cost-chart").addEventListener("click", (e) => {
        const box = e.currentTarget.getBoundingClientRect(),
            left = AXIS * parseFloat(getComputedStyle(document.documentElement).fontSize) / 16,
            slot = (box.width - left - 8) / data.length,
            i = Math.floor((e.clientX - box.left - left) / slot);
        if (i < 0 || i >= data.length) return;
        setTarget(sorted(data)[i]);
        lab.load();
    });
    new ResizeObserver(drawCosts).observe($("cost-chart"));
});
