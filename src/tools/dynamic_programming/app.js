(function() {
    "use strict";

    const F = window.DPFrames;
    const D = window.DPDraw;
    const TWEEN_MS = 200;
    const OPTION_NAMES = ["n", "memo", "rolling", "order", "split", "loop", "trace"];
    const MODE_NAMES = {
        tree: "Tree",
        row: "Row",
        table: "Table"
    };

    function readSetup() {
        const params = new URLSearchParams(window.location.search);
        const steps = params.get("steps");
        const options = {};
        OPTION_NAMES.forEach((name) => {
            if (params.has(name)) options[name] = params.get(name);
        });
        return {
            mode: params.get("mode"),
            preset: params.get("preset"),
            options,
            steps: steps === null ? null : (/^(end|done|last)$/i.test(steps) ? "end" : Math.max(0, parseInt(steps, 10) || 0)),
            speed: params.has("speed") ? Math.min(10, Math.max(1, parseInt(params.get("speed"), 10) || 5)) : null
        };
    }


    function describe(run) {
        const o = run.options;
        switch (`${run.mode}/${run.preset}`) {
            case "tree/stairs":
                return `ways(${o.n}), ${o.memo ? "with a notebook (memo)" : "plain recursion"}`;
            case "row/stairs":
                return o.rolling ? "n = 6, two rolling variables" : "n = 6";
            case "row/robber":
                return "houses 2, 7, 9, 3, 1";
            case "row/kadane":
                return "nums -2, 1, -3, 4, -1, 2, 1, -5, 4";
            case "row/coins":
                return "coins 1, 3, 4 · amount 6";
            case "row/partition":
                return "nums 1, 5, 11, 5 · target 11";
            case "row/direction":
                return `number 2 · target 4 · ${o.split ? "both orders" : `loop ${o.order}`}`;
            case "row/count":
                return `nums 1, 2, 3 · target 4 · ${o.split ? "both loop orders" : o.loop === "items" ? "items outside (Coin Change II)" : "target outside (Combination Sum IV)"}`;
            case "table/paths":
                return "3 × 7 grid";
            case "table/obstacles":
                return "3 × 7 grid · blocks at (0, 3) and (1, 1)";
            case "table/minpath":
                return "costs [[1, 3, 1], [1, 5, 1], [4, 2, 1]]";
            case "table/lcs":
                return "\"abcde\" and \"ace\"";
            case "table/edit":
                return `"horse" → "ros"${o.trace ? " · with traceback" : ""}`;
            default:
                return "";
        }
    }


    function legendFor(run) {
        const k = `${run.mode}/${run.preset}`;
        const o = run.options;
        if (run.mode === "tree") {
            return [
                ["node-current", "the call made this step"],
                ["node-open", "called, waiting for its two calls"],
                ["node-back", "returned: its value sits in the corner"],
                ["node-tint", "one tint per argument k (counts in the panel)"]
            ].concat(o.memo ? [
                ["node-read", "read from the notebook, not recomputed"],
                ["cell-write", "written into the notebook this step"]
            ] : []);
        }
        const items = [
            ["cell-current", "the cell filled this step"],
            ["edge-win", "a cell it read: the winning (or added) value"],
            ["edge-lose", "a cell it read that lost"]
        ];
        if (k === "row/coins") items.push(["glyph-inf", "∞: not possible yet"]);
        if (k === "row/partition" || k === "row/direction") items.push(["cell-true", "T: this sum is reachable"], ["cell-false", "F: not reachable (yet)"]);
        if (k === "row/count") items.push(["edge-muted", "earlier updates in the same pass"]);
        if (k === "row/stairs" && o.rolling) items.push(["cell-faded", "forgotten: only prev2 and prev1 are kept"]);
        if (k === "row/kadane") items.push(["mark", "best so far"]);
        if (k === "row/robber") items.push(["cell-robbed", "houses in the best plan"]);
        if (run.mode === "row" || k === "table/lcs" || k === "table/edit" || k === "table/paths") items.push(["cell-base", "a base case"]);
        if (k === "table/obstacles") items.push(["cell-block", "blocked: holds 0"], ["flag", "after a block: 0, not 1"]);
        if (k === "table/minpath") items.push(["cost", "small number: the cell's own cost"], ["cell-path", "the cheapest path"]);
        if (k === "table/edit" && o.trace) items.push(["cell-path", "the traceback path, read in forward order"]);
        return items;
    }

    function init() {
        const setup = readSetup();
        const svg = document.getElementById("dp-canvas");
        const container = document.getElementById("dp-container");
        const stage = document.getElementById("dp-stage");
        const statusEl = document.getElementById("dp-status");
        const panelEl = document.getElementById("dp-panel");
        const titleEl = document.getElementById("dp-title");
        const subEl = document.getElementById("dp-sub");
        const countEl = document.getElementById("dp-step-count");
        const presetSelect = document.getElementById("dp-preset");
        const legendEl = document.getElementById("dp-legend");
        const speedInput = document.getElementById("dp-speed");
        const speedValue = document.getElementById("dp-speed-value");
        const playBtn = document.getElementById("dp-play");
        const pauseBtn = document.getElementById("dp-pause");
        const input = {
            n: document.getElementById("dp-n"),
            nValue: document.getElementById("dp-n-value"),
            memo: document.getElementById("dp-memo"),
            rolling: document.getElementById("dp-rolling"),
            split: document.getElementById("dp-split"),
            trace: document.getElementById("dp-trace")
        };
        if (!svg || !container) return;
        const reduceMotion = Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

        const st = {
            run: null,
            geo: null,
            index: 0,
            playing: false,
            timer: null,
            tween: null,
            lastPreset: {}
        };

        if (setup.speed !== null) speedInput.value = setup.speed;
        speedValue.textContent = speedInput.value;



        function readControls() {
            const radio = (name) => (document.querySelector(`input[name="${name}"]:checked`) || {}).value;
            return {
                n: input.n.value,
                memo: input.memo.checked,
                rolling: input.rolling.checked,
                order: radio("dp-order"),
                loop: radio("dp-loop"),
                split: input.split.checked,
                trace: input.trace.checked
            };
        }

        function syncControls() {
            const run = st.run;
            const o = run.options;
            const id = `${run.mode}/${run.preset}`;
            document.querySelectorAll('input[name="dp-mode"]').forEach((radio) => {
                radio.checked = radio.value === run.mode;
            });
            presetSelect.value = id;
            if (o.n !== undefined) {
                input.n.value = o.n;
                input.nValue.textContent = String(o.n);
            }
            if (o.memo !== undefined) input.memo.checked = o.memo;
            if (o.rolling !== undefined) input.rolling.checked = o.rolling;
            if (o.split !== undefined) input.split.checked = o.split;
            if (o.trace !== undefined) input.trace.checked = o.trace;
            if (o.order !== undefined) document.querySelectorAll('input[name="dp-order"]').forEach((radio) => {
                radio.checked = radio.value === o.order;
            });
            if (o.loop !== undefined) document.querySelectorAll('input[name="dp-loop"]').forEach((radio) => {
                radio.checked = radio.value === o.loop;
            });
            document.querySelectorAll("[data-dp-for]").forEach((el) => {
                el.hidden = !el.dataset.dpFor.split(/\s+/).includes(id);
            });

            document.querySelectorAll("[data-dp-single]").forEach((el) => {
                el.classList.toggle("is-off", Boolean(o.split));
            });
            document.getElementById("dp-no-options").hidden = Object.keys(o).length > 0;
            document.querySelectorAll("[data-dp-card]").forEach((card) => {
                card.classList.toggle("is-current", card.dataset.dpCard.split(/\s+/).includes(id));
            });
            stage.classList.toggle("side", run.layout === "side");
            container.dataset.mode = run.mode;
            titleEl.textContent = run.title;
            subEl.innerHTML = D.rich(`${run.problem} · ${describe(run)}`);
            legendEl.innerHTML = legendFor(run).map(([kind, label]) =>
                `<div class="legend-item"><span class="dp-key ${kind}"></span><span class="legend-label">${D.rich(label)}</span></div>`).join("");
        }



        function load(mode, preset, options) {
            stop();
            st.run = F.build(mode, preset, options || {});
            st.geo = D.layout(st.run);
            st.index = 0;
            st.lastPreset[st.run.mode] = st.run.preset;
            syncControls();
            renderAll(false);
            writeUrl();
        }

        function runState() {
            const frames = st.run.frames;
            const last = frames.length - 1;
            if (st.index >= last && frames[last].done) return "done";
            if (st.playing) return "running";
            return st.index === 0 ? "idle" : "paused";
        }

        function stop() {
            st.playing = false;
            if (st.timer) clearTimeout(st.timer);
            st.timer = null;
        }

        function delay() {
            const speed = parseInt(speedInput.value, 10) || 5;
            return Math.round(1800 - ((speed - 1) / 9) * (1800 - 220));
        }

        function tick() {
            st.timer = null;
            if (!st.playing) return;
            if (st.index < st.run.frames.length - 1) go(st.index + 1, true);
            if (st.index >= st.run.frames.length - 1) {
                st.playing = false;
                renderMeta();
                return;
            }
            st.timer = setTimeout(tick, delay());
        }

        function play() {
            if (st.index >= st.run.frames.length - 1) go(0, false);
            st.playing = true;
            renderMeta();
            if (st.timer) clearTimeout(st.timer);
            st.timer = setTimeout(tick, st.index === 0 ? 60 : delay());
        }

        function pause() {
            stop();
            renderMeta();
        }

        function go(index, animate) {
            const target = Math.max(0, Math.min(st.run.frames.length - 1, Number(index) || 0));
            const changed = target !== st.index;
            st.index = target;
            renderAll(animate && changed);
        }



        function cancelTween() {
            if (st.tween) cancelAnimationFrame(st.tween);
            st.tween = null;
        }


        function fadeIn() {
            cancelTween();
            const items = Array.from(svg.querySelectorAll(".fresh"));
            if (!items.length) return;
            items.forEach((el) => {
                el.style.opacity = "0";
            });
            const start = performance.now();
            const step = () => {
                const k = Math.min(1, (performance.now() - start) / TWEEN_MS);
                const eased = k * (2 - k);
                items.forEach((el) => {
                    el.style.opacity = k >= 1 ? "" : eased.toFixed(3);
                });
                st.tween = k < 1 ? requestAnimationFrame(step) : null;
            };
            st.tween = requestAnimationFrame(step);
        }

        function renderMeta() {
            const run = st.run;
            const frame = run.frames[st.index];
            const state = runState();
            const steps = run.frames.length - 1;
            svg.dataset.state = state;
            svg.dataset.mode = run.mode;
            svg.dataset.preset = run.preset;
            svg.dataset.step = String(st.index);
            svg.dataset.steps = String(steps);
            svg.dataset.result = frame.done ? frame.result : "";
            if (run.mode === "tree") svg.dataset.calls = String(frame.data.calls);
            else delete svg.dataset.calls;
            statusEl.dataset.state = state;
            countEl.textContent = `step ${st.index} / ${steps}`;
            document.getElementById("dp-stat-step").textContent = `${st.index} / ${steps}`;
            document.getElementById("dp-stat-mode").textContent = MODE_NAMES[run.mode];
            document.getElementById("dp-stat-problem").textContent = run.problem.replace("LeetCode ", "");
            document.getElementById("dp-stat-answer").textContent = frame.done ? frame.result : "-";
            pauseBtn.textContent = st.playing ? "Pause" : state === "paused" ? "Resume" : "Pause";
            playBtn.querySelector(".btn-text").textContent = state === "done" ? "Replay" : "Play";
        }

        function renderAll(animate) {
            const frame = st.run.frames[st.index];
            D.render(svg, st.run, st.geo, frame);
            D.panel(panelEl, frame.panel);
            statusEl.innerHTML = `<span class="dp-status-text">${D.rich(frame.status)}</span>`;
            renderMeta();
            if (animate && !reduceMotion) fadeIn();
            else cancelTween();
        }

        function writeUrl() {
            if (!window.history || !window.history.replaceState) return;
            const params = new URLSearchParams(window.location.search);
            ["mode", "preset", "steps"].concat(OPTION_NAMES).forEach((name) => params.delete(name));
            params.set("mode", st.run.mode);
            params.set("preset", st.run.preset);
            const defaults = F.CATALOG[st.run.mode][st.run.preset].options || {};
            Object.keys(st.run.options).forEach((name) => {
                const value = st.run.options[name];
                if (value === defaults[name]) return;
                params.set(name, typeof value === "boolean" ? (value ? "1" : "0") : String(value));
            });
            const query = params.toString();
            window.history.replaceState(null, "", `${window.location.pathname}${query ? "?" + query : ""}${window.location.hash}`);
        }



        document.querySelectorAll('input[name="dp-mode"]').forEach((radio) => radio.addEventListener("change", () => {
            const mode = radio.value;
            load(mode, st.lastPreset[mode] || Object.keys(F.CATALOG[mode])[0], readControls());
        }));
        presetSelect.addEventListener("change", () => {
            const [mode, preset] = presetSelect.value.split("/");
            load(mode, preset, readControls());
        });
        input.n.addEventListener("input", () => {
            input.nValue.textContent = input.n.value;
        });
        [input.n, input.memo, input.rolling, input.split, input.trace].forEach((el) => el.addEventListener("change", () => load(st.run.mode, st.run.preset, readControls())));
        document.querySelectorAll('input[name="dp-order"], input[name="dp-loop"]').forEach((radio) => radio.addEventListener("change", () => load(st.run.mode, st.run.preset, readControls())));
        speedInput.addEventListener("input", () => {
            speedValue.textContent = speedInput.value;
        });

        playBtn.addEventListener("click", () => play());
        pauseBtn.addEventListener("click", () => {
            if (st.playing) pause();
            else if (st.index > 0 && runState() !== "done") play();
        });
        document.getElementById("dp-forward").addEventListener("click", () => {
            stop();
            go(st.index + 1, true);
        });
        document.getElementById("dp-back").addEventListener("click", () => {
            stop();
            go(st.index - 1, false);
        });
        document.getElementById("dp-end").addEventListener("click", () => {
            stop();
            go(st.run.frames.length - 1, false);
        });
        document.getElementById("dp-reset").addEventListener("click", () => {
            stop();
            go(0, false);
        });
        document.getElementById("reset-defaults").addEventListener("click", () => load(st.run.mode, st.run.preset, {}));

        window.addEventListener("keydown", (event) => {
            const tag = (event.target && event.target.tagName) || "";
            if (/^(INPUT|SELECT|TEXTAREA)$/.test(tag) || event.metaKey || event.ctrlKey || event.altKey) return;
            if (tag === "BUTTON" && (event.code === "Space" || event.code === "Enter")) return;
            if (event.code === "Space") {
                event.preventDefault();
                if (st.playing) pause();
                else play();
            } else if (event.code === "ArrowRight") {
                event.preventDefault();
                stop();
                go(st.index + 1, true);
            } else if (event.code === "ArrowLeft") {
                event.preventDefault();
                stop();
                go(st.index - 1, false);
            }
        });



        function snapshot() {
            const run = st.run;
            const frame = run.frames[st.index];
            return Object.assign({
                mode: run.mode,
                preset: run.preset,
                options: Object.assign({}, run.options),
                title: run.title,
                step: st.index,
                steps: run.frames.length - 1,
                state: runState(),
                status: frame.status,
                done: frame.done,
                result: frame.done ? frame.result : ""
            }, structuredClone(frame.data));
        }

        const api = {
            state: snapshot,
            step(n = 1) {
                stop();
                go(st.index + n, n === 1);
                return snapshot();
            },
            back(n = 1) {
                stop();
                go(st.index - n, false);
                return snapshot();
            },
            goto(i) {
                stop();
                go(i, false);
                return snapshot();
            },
            end() {
                stop();
                go(st.run.frames.length - 1, false);
                return snapshot();
            },
            toEnd() {
                return api.end();
            },
            reset() {
                stop();
                go(0, false);
                return snapshot();
            },
            play() {
                play();
                return snapshot();
            },
            pause() {
                pause();
                return snapshot();
            },


            load(a, b, c) {
                const spec = a && typeof a === "object" ? Object.assign({}, a) : Object.assign({}, c || {}, {
                    mode: a,
                    preset: b
                });
                const steps = spec.steps;
                const mode = spec.mode || (spec.preset ? null : st.run.mode);
                const preset = spec.preset || (spec.mode ? null : st.run.preset);
                delete spec.steps;
                delete spec.mode;
                delete spec.preset;
                load(mode, preset, spec);
                if (steps === "end") go(st.run.frames.length - 1, false);
                else if (steps) go(steps, false);
                return snapshot();
            },
            statuses: () => st.run.frames.map((frame) => frame.status),
            presets: () => Object.fromEntries(F.MODES.map((mode) => [mode, Object.keys(F.CATALOG[mode])]))
        };
        window.DPLab = api;



        const where = F.resolve(setup.mode, setup.preset);
        load(where.mode, where.preset, setup.options);
        if (setup.steps === "end") go(st.run.frames.length - 1, false);
        else if (setup.steps) go(setup.steps, false);
    }

    init();
})();