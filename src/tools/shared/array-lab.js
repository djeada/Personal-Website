/* Player shared by the sorting and searching visualizers. An algorithm is a
   recorded list of frames (see traces.js in each tool), so every control, from
   the scrub bar to stepping back, is only a change of position in that list. */
(function() {
    "use strict";

    const $ = (id) => document.getElementById(id);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const palette = () => window.ToolShared.palette();
    const RATES = [1, 2, 4, 7, 12, 20, 35, 60, 120, 240];

    const parseValues = (text, json = false) => {
        if (json) {
            const p = JSON.parse(text);
            return (Array.isArray(p) ? p : p?.values || []).map(Number);
        }
        return text.trim().split(/[\s,;]+/).filter(Boolean).map(Number);
    };
    const valid = (v) => v.length >= 2 && v.length <= 60 && v.every((x) => Number.isInteger(x) && x >= 0 && x <= 999);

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
        return {
            ctx,
            w,
            h,
            /* Text and margins follow the page's font size, which grows on large monitors. */
            u: parseFloat(getComputedStyle(document.documentElement).fontSize) / 16
        };
    }

    function drawBars(canvas, trace, frame, previous, t, options = {}) {
        const {
            ctx,
            w,
            h,
            u
        } = fit(canvas);
        if (!w || !h) return;
        const c = options.colors || palette(),
            n = frame.order.length,
            small = options.small,
            row = 15 * u,
            pad = small ? 0 : 4,
            slot = (w - pad * 2) / n,
            bar = Math.max(1, slot - (small ? 1 : Math.min(6, Math.max(1, slot * .16)))),
            top = small ? 2 : 24 * u,
            base = h - (small ? 1 : 20 * u + row * 2),
            max = Math.max(...trace.values, options.target ?? 0, 1),
            from = new Array(n),
            has = (list, i) => list && list.includes(i),
            xOf = (i) => pad + i * slot + slot / 2,
            yOf = (v) => base - Math.max(2, (base - top) * v / max),
            values = !small && slot >= 20 * u,
            fontSize = Math.min(18 * u, Math.max(11 * u, slot * .42));
        (previous || frame).order.forEach((id, i) => {
            from[id] = i;
        });
        ctx.clearRect(0, 0, w, h);
        ctx.textAlign = "center";
        if (!small && frame.range && frame.range[0] <= frame.range[1]) {
            ctx.fillStyle = c.panel2;
            ctx.fillRect(pad + frame.range[0] * slot, top - 20 * u, (frame.range[1] - frame.range[0] + 1) * slot, base - top + 20 * u);
        }
        const moving = [],
            written = [];
        frame.order.forEach((id, i) => (from[id] === i || t >= 1 ? moving.unshift([id, i]) : moving.push([id, i])));
        moving.forEach(([id, i]) => {
            const v = trace.values[id],
                x = xOf(from[id] + (i - from[id]) * t),
                y = yOf(v),
                out = frame.range && (i < frame.range[0] || i > frame.range[1]) && !has(frame.done, i);
            let fill = c.ink3,
                alpha = .5;
            if (has(frame.seen, i))[fill, alpha] = [c.ink3, .8];
            if (has(frame.done, i))[fill, alpha] = [c.verdigris, 1];
            if (out)[fill, alpha] = [c.ink3, .2];
            if (has(frame.mark, i))[fill, alpha] = [c.moon, 1];
            if (has(frame.on, i))[fill, alpha] = [c.gold, 1];
            ctx.globalAlpha = alpha;
            ctx.fillStyle = fill;
            ctx.fillRect(x - bar / 2, y, bar, base - y);
            ctx.globalAlpha = 1;
            if (values) {
                ctx.fillStyle = has(frame.on, i) ? c.gold : has(frame.mark, i) ? c.moon : has(frame.done, i) ? c.verdigris : out ? c.ink3 : c.ink2;
                ctx.font = `500 ${fontSize}px "IBM Plex Mono", monospace`;
                ctx.fillText(v, x, y - 6 * u);
                written.push([x, y - 6 * u, ctx.measureText(v).width / 2 + 3 * u]);
            }
        });
        if (small) return;
        ctx.fillStyle = c.ruleStrong;
        ctx.fillRect(pad, base, w - pad * 2, 1);
        ctx.font = `400 ${11 * u}px "IBM Plex Mono", monospace`;
        ctx.fillStyle = c.ink3;
        const every = slot >= 18 * u ? 1 : slot >= 9 * u ? 2 : 5;
        for (let i = 0; i < n; i += every) ctx.fillText(i, xOf(i), base + 14 * u);
        const labels = {};
        Object.entries(frame.ptr).forEach(([name, i]) => (labels[i] = labels[i] || []).push(name));
        ctx.font = `600 ${13 * u}px "IBM Plex Mono", monospace`;
        ctx.fillStyle = c.gold;
        let lastEnd = [-99, -99];
        Object.keys(labels).map(Number).sort((a, b) => a - b).forEach((i) => {
            const text = labels[i].join(" = "),
                half = ctx.measureText(text).width / 2,
                x = Math.max(half + 1, Math.min(w - half - 1, xOf(i))),
                level = x - half > lastEnd[0] + 5 ? 0 : 1;
            ctx.fillText(text, x, base + 14 * u + row * (level + 1));
            lastEnd[level] = x + half;
        });
        if (options.target !== undefined && options.target !== null) {
            const y = Math.round(yOf(options.target)) + .5;
            ctx.strokeStyle = c.ember;
            ctx.setLineDash([5, 4]);
            ctx.beginPath();
            // The line leaves out the numbers it would strike through.
            let from = pad;
            written.filter((label) => y > label[1] - fontSize * .85 && y < label[1] + 2 * u).sort((a, b) => a[0] - b[0]).forEach(([x, , half]) => {
                if (x - half > from) {
                    ctx.moveTo(from, y);
                    ctx.lineTo(x - half, y);
                }
                from = Math.max(from, x + half);
            });
            ctx.moveTo(from, y);
            ctx.lineTo(w - pad, y);
            ctx.stroke();
            ctx.setLineDash([]);
        }
    }

    function create(options) {
        const canvas = $(options.canvas),
            ui = {
                algorithm: $("algorithm"),
                size: $("array-size"),
                speed: $("speed"),
                values: $("array-values"),
                play: $("start"),
                back: $("step-back"),
                step: $("step"),
                reset: $("reset"),
                scrub: $("scrub"),
                file: $("array-file"),
                op: $("operation-label"),
                code: $("code"),
                idea: $("idea")
            },
            toast = window.ToolShared.showToast;
        const lab = {
            original: [],
            trace: null,
            at: 0,
            playing: false
        };
        let from = null,
            t = 1,
            moveTime = 160,
            clock = 0,
            debt = 0,
            raf = 0;

        /* A phone has room for the numbers over 12 bars, not over 24. */
        const START = canvas.clientWidth < 500 ? 12 : 24;
        const algorithm = () => options.algorithms[ui.algorithm.value];
        const frame = () => lab.trace.frames[lab.at];
        const draw = () => drawBars(canvas, lab.trace, frame(), from, t * t * (3 - 2 * t), {
            target: options.target?.()
        });

        function readout() {
            const f = frame(),
                last = lab.trace.frames.length - 1;
            ui.op.textContent = f.text;
            ui.op.dataset.done = String(lab.at === last);
            $("comparisons-count").textContent = f.cmp;
            if ($("swaps-count")) $("swaps-count").textContent = f.moves;
            $("step-count").textContent = `${lab.at} / ${last}`;
            ui.scrub.max = last;
            ui.scrub.value = lab.at;
            ui.scrub.setAttribute("aria-valuetext", `Step ${lab.at} of ${last}`);
            ui.back.disabled = lab.at === 0;
            ui.step.disabled = lab.at === last;
            ui.play.textContent = lab.playing ? "Pause" : lab.at === last ? "Replay" : "Play";
            const old = ui.code.querySelector(".is-current"),
                line = ui.code.children[f.line];
            if (old !== line) {
                old?.classList.remove("is-current");
                line?.classList.add("is-current");
            }
        }

        function tick(now) {
            raf = 0;
            const dt = Math.min(100, now - clock);
            clock = now;
            t = Math.min(1, t + dt / moveTime);
            if (lab.playing) {
                debt += dt * RATES[ui.speed.value - 1] / 1000;
                const jump = Math.floor(debt);
                if (jump) {
                    debt -= jump;
                    go(lab.at + jump);
                    if (lab.at === lab.trace.frames.length - 1) {
                        lab.playing = false;
                        readout();
                    }
                }
            }
            draw();
            if (lab.playing || t < 1) wake();
        }

        function wake() {
            if (raf) return;
            if (!lab.playing && t >= 1) return draw();
            clock = clock && performance.now() - clock < 100 ? clock : performance.now();
            raf = requestAnimationFrame(tick);
        }

        function go(index, animate = true) {
            const next = Math.max(0, Math.min(lab.trace.frames.length - 1, index));
            from = frame();
            lab.at = next;
            moveTime = lab.playing ? Math.min(260, 800 / RATES[ui.speed.value - 1]) : 180;
            t = animate && !reduced.matches && moveTime > 18 ? 0 : 1;
            readout();
            wake();
        }

        function pause() {
            lab.playing = false;
        }

        function play() {
            if (lab.playing) {
                pause();
                return readout();
            }
            if (lab.at === lab.trace.frames.length - 1) go(0, false);
            lab.playing = true;
            debt = 1;
            readout();
            wake();
        }

        function load() {
            pause();
            const a = algorithm();
            lab.trace = options.run(a, lab.original);
            lab.at = 0;
            from = null;
            t = 1;
            $("algorithm-name").textContent = a.name;
            ui.idea.textContent = a.idea;
            ui.code.replaceChildren(...a.code.map((text) => {
                const line = document.createElement("span");
                line.textContent = text || " ";
                return line;
            }));
            readout();
            draw();
            options.changed?.(lab);
        }

        function setValues(values, message) {
            lab.original = values.slice();
            ui.size.value = values.length;
            ui.values.value = values.join(", ");
            options.data?.(lab);
            load();
            if (message) toast(message, "info");
        }
        const size = () => Math.max(4, Math.min(60, Math.round(Number(ui.size.value)) || 24));
        const random = () => Array.from({
            length: size()
        }, () => 5 + Math.floor(Math.random() * 95));

        const steer = (by) => () => {
            pause();
            go(lab.at + by);
        };
        ui.play.onclick = play;
        ui.step.onclick = steer(1);
        ui.back.onclick = steer(-1);
        ui.reset.onclick = () => {
            pause();
            go(0, false);
        };
        ui.scrub.oninput = () => {
            pause();
            go(Number(ui.scrub.value), false);
        };
        ui.algorithm.onchange = load;
        ui.size.onchange = () => setValues(random());
        $("randomize").onclick = () => setValues(random());
        $("apply-values").onclick = () => {
            const v = parseValues(ui.values.value);
            if (valid(v)) setValues(v, "Your values are loaded");
            else toast("Enter 2 to 60 whole numbers from 0 to 999", "error");
        };
        $("upload-array").onclick = () => ui.file.click();
        ui.file.onchange = async () => {
            const f = ui.file.files[0];
            if (!f) return;
            try {
                const v = parseValues(await f.text(), f.name.toLowerCase().endsWith(".json"));
                if (!valid(v)) throw new Error();
                setValues(v, `${f.name} loaded`);
            } catch {
                toast("Could not read this file. It needs 2 to 60 whole numbers from 0 to 999.", "error");
            }
            ui.file.value = "";
        };
        document.querySelectorAll("[data-preset]").forEach((b) => {
            b.onclick = () => setValues(options.presets[b.dataset.preset](size()));
        });
        $("reset-defaults").onclick = () => {
            ui.algorithm.value = options.first;
            ui.size.value = START;
            ui.speed.value = 4;
            options.defaults?.();
            setValues(random());
        };
        $("copy-link").onclick = async () => {
            const q = new URLSearchParams(Object.assign({
                algorithm: ui.algorithm.value,
                values: lab.original.join(",")
            }, options.link?.()));
            const url = `${location.origin}${location.pathname}#${q}`;
            try {
                await navigator.clipboard.writeText(url);
                toast("Link copied. It opens this array and algorithm.", "success");
            } catch {
                history.replaceState(null, "", url);
                toast("The link is now in the address bar.", "info");
            }
        };
        document.addEventListener("keydown", (e) => {
            if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest("input, textarea, select, button, a, summary, [role=slider]")) return;
            if (e.code === "Space") {
                e.preventDefault();
                play();
            } else if (e.code === "ArrowRight") ui.step.click();
            else if (e.code === "ArrowLeft") ui.back.click();
        });

        function open() {
            const q = new URLSearchParams(location.hash.slice(1)),
                v = parseValues(q.get("values") || "");
            if (q.get("algorithm") in options.algorithms) ui.algorithm.value = q.get("algorithm");
            options.open?.(q);
            if (!lab.original.length) ui.size.value = START;
            setValues(valid(v) ? v : lab.original.length ? lab.original : random());
        }
        window.addEventListener("hashchange", () => {
            if (location.hash.includes("algorithm=")) open();
        });
        open();
        new ResizeObserver(draw).observe(canvas);
        window.ToolShared.onThemeChange(() => {
            draw();
            options.theme?.();
        });
        document.fonts?.ready.then(draw);
        lab.load = load;
        lab.choose = (key) => {
            ui.algorithm.value = key;
            load();
        };
        return lab;
    }

    window.ArrayLab = {
        create,
        drawBars,
        fit,
        palette,
        reduced
    };
})();
