(function() {
    "use strict";

    const F = window.DPFrames;
    const D = window.DPDraw;
    const Inputs = window.DPInputs;
    const Code = window.DPCode;
    const Quiz = window.DPQuiz;
    // The course recorder sets this before the page loads: it films #dp-container at a fixed size.
    const FILMED = "__reelDraws" in window;
    const FIRST_LOOK = {
        step: 7,
        delay: 1500
    };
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
        OPTION_NAMES.concat(Inputs.NAMES).forEach((name) => {
            if (params.has(name)) options[name] = params.get(name);
        });
        return {
            bare: !["mode", "preset", "steps", "speed", "quiz"].some((name) => params.has(name)) && !Object.keys(options).length,
            quiz: params.get("quiz") === "1",
            mode: params.get("mode"),
            preset: params.get("preset"),
            options,
            steps: steps === null ? null : (/^(end|done|last)$/i.test(steps) ? "end" : Math.max(0, parseInt(steps, 10) || 0)),
            speed: params.has("speed") ? Math.min(10, Math.max(1, parseInt(params.get("speed"), 10) || 5)) : null
        };
    }


    function describe(run) {
        const o = run.options;
        const v = run.input;
        const list = (values) => values.join(", ");
        switch (run.id) {
            case "tree/stairs":
                return `ways(${o.n}), ${o.memo ? "with a notebook (memo)" : "plain recursion"}`;
            case "row/stairs":
                return `n = ${v.n}${o.rolling ? ", two rolling variables" : ""}`;
            case "row/robber":
                return `houses ${list(v.houses)}`;
            case "row/kadane":
            case "row/lis":
                return `nums ${list(v.nums)}`;
            case "row/coins":
                return `coins ${list(v.coins)}; amount ${v.amount}`;
            case "row/wordbreak":
                return `"${v.s}"; words ${list(v.words)}`;
            case "row/partition": {
                const total = v.nums.reduce((sum, x) => sum + x, 0);
                return `nums ${list(v.nums)}; ${total % 2 ? `total ${total}` : `target ${total / 2}`}`;
            }
            case "row/direction":
                return `number 2; target 4; ${o.split ? "both orders" : `loop ${o.order}`}`;
            case "row/count":
                return `nums ${list(v.nums)}; target ${v.target}; ${o.split ? "both loop orders" : o.loop === "items" ? "items outside (Coin Change II)" : "target outside (Combination Sum IV)"}`;
            case "table/paths":
                return `${v.rows} × ${v.cols} grid`;
            case "table/obstacles": {
                const blocks = v.grid.flatMap((row, r) => row.map((cell, c) => (cell ? `(${r}, ${c})` : "")).filter(Boolean));
                const size = `${v.grid.length} × ${v.grid[0].length} grid`;
                if (!blocks.length) return `${size}; no blocks`;
                if (blocks.length > 4) return `${size}; ${blocks.length} blocks`;
                return `${size}; ${blocks.length === 1 ? `block at ${blocks[0]}` : `blocks at ${list(blocks.slice(0, -1))} and ${blocks[blocks.length - 1]}`}`;
            }
            case "table/minpath":
                return `costs [${list(v.grid.map((row) => `[${list(row)}]`))}]`;
            case "table/knapsack":
                return `${v.weights.length} item${v.weights.length === 1 ? "" : "s"}; capacity ${v.capacity}`;
            case "table/lcs":
                return `"${v.a}" and "${v.b}"`;
            case "table/edit":
                return `"${v.a}" → "${v.b}"${o.trace ? "; with traceback" : ""}`;
            case "table/lps":
                return `"${v.s}"`;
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
        if (k === "row/wordbreak") items.push(["cell-true", "T: this many letters split into words"], ["cell-false", "F: they don't"]);
        if (k === "row/count") items.push(["edge-muted", "earlier updates in the same pass"]);
        if (k === "row/stairs" && o.rolling) items.push(["cell-faded", "forgotten: only prev2 and prev1 are kept"]);
        if (k === "row/kadane" || k === "row/lis") items.push(["mark", "best so far"]);
        if (k === "row/lis") items.push(["cell-robbed", "numbers in the longest subsequence"]);
        if (k === "row/robber") items.push(["cell-robbed", "houses in the best plan"]);
        if ((run.mode === "row" && k !== "row/lis" && k !== "row/wordbreak") || k === "table/lcs" || k === "table/edit" || k === "table/paths") items.push(["cell-base", "a base case"]);
        if (k === "table/obstacles") items.push(["cell-block", "blocked: holds 0"], ["flag", "after a block: 0, not 1"]);
        if (k === "table/minpath") items.push(["cost", "small number: the cell's own cost"], ["cell-path", "the cheapest path"]);
        if (k === "table/knapsack") items.push(["cell-path", "where the answer came from, item by item"]);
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
        const scrub = document.getElementById("dp-scrub");
        const form = document.getElementById("dp-input");
        const fieldsEl = document.getElementById("dp-fields");
        const listingEl = document.getElementById("dp-listing");
        const codeEl = document.getElementById("dp-code");
        const work = document.getElementById("dp-work");
        const ask = Object.fromEntries(["count", "score", "leave", "prompt", "note", "form", "value", "check", "never", "true", "false", "show", "result", "on", "next", "missed"]
            .map((name) => [name, document.getElementById(`dp-ask-${name}`)]));
        ask.box = document.getElementById("dp-ask");
        const player = ["play", "pause", "back", "forward", "end", "reset", "scrub"].map((name) => document.getElementById(`dp-${name}`));
        const testBtn = document.getElementById("dp-test");
        const toast = (message, type) => window.ToolShared && window.ToolShared.showToast(message, type);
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
            lastPreset: {},
            inputs: {},
            listing: null,
            lines: [],
            width: 0,
            firstLook: false,
            quiz: null
        };
        // On camera the page keeps the order the course was filmed in: drawing first, buttons under it.
        if (FILMED) work.after(document.querySelector(".dp-bar"));
        work.classList.toggle("is-filmed", FILMED);
        listingEl.hidden = FILMED;
        testBtn.hidden = FILMED;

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
            document.getElementById("dp-options-card").hidden = Object.keys(o).length === 0;
            document.querySelectorAll("[data-dp-card]").forEach((card) => {
                card.classList.toggle("is-current", card.dataset.dpCard.split(/\s+/).includes(id));
            });
            container.dataset.mode = run.mode;
            titleEl.textContent = run.title;
            subEl.innerHTML = D.rich(`${run.problem}; ${describe(run)}`);
            legendEl.innerHTML = legendFor(run).map(([kind, label]) =>
                `<div class="legend-item"><span class="dp-key ${kind}"></span><span class="legend-label">${D.rich(label)}</span></div>`).join("");
        }



        function load(mode, preset, options, quiet) {
            stop();
            const run = F.build(mode, preset, options || {});
            st.run = run;
            st.index = 0;
            st.lastPreset[run.mode] = run.preset;
            st.inputs[run.id] = Inputs.link(run.id, run.input);
            syncControls();
            syncFields(options || {});
            syncListing();
            // A test goes on with the run that was just picked.
            if (st.quiz) startQuiz();
            else {
                fit();
                renderAll(false);
            }
            if (!quiet) writeUrl();
        }

        // What the controls ask of a preset: its own options, and the input last used with it.
        function wanted(mode, preset) {
            const controls = readControls();
            const names = Object.keys(F.CATALOG[mode][preset].options || {});
            return Object.assign({}, st.inputs[`${mode}/${preset}`], Object.fromEntries(names.map((name) => [name, controls[name]])));
        }

        function fieldText(name) {
            return form.elements[`dp-field-${name}`].value;
        }

        function showErrors(errors) {
            const specs = Inputs.SPECS[st.run.id] || [];
            specs.forEach((spec) => {
                const field = form.elements[`dp-field-${spec.name}`];
                const note = document.getElementById(`dp-error-${spec.name}`);
                const message = errors[spec.name] || "";
                field.setAttribute("aria-invalid", String(Boolean(message)));
                note.textContent = message;
                note.hidden = !message;
            });
            return specs.find((spec) => errors[spec.name]);
        }

        // Fields come from the rules in inputs.js. Text that could not be used stays in its field, next to the reason.
        function syncFields(raw) {
            const run = st.run;
            const specs = Inputs.SPECS[run.id] || [];
            document.getElementById("dp-input-card").hidden = !specs.length;
            fieldsEl.innerHTML = specs.map((spec) => {
                const id = `dp-field-${spec.name}`;
                const about = `aria-describedby="dp-help-${spec.name} dp-error-${spec.name}" autocomplete="off" id="${id}" name="${id}" spellcheck="false"`;
                const control = spec.type === "grid" ? `<textarea ${about} rows="${run.input[spec.name].length}"></textarea>` :
                    `<input ${about} type="text"${spec.type === "int" ? ' inputmode="numeric"' : ""}/>`;
                return `<div class="input-group"><label for="${id}">${spec.label}</label>${control}<p class="dp-error" hidden id="dp-error-${spec.name}" role="alert"></p><p class="input-note" id="dp-help-${spec.name}">${Inputs.help(spec)}</p></div>`;
            }).join("");
            const failed = Object.keys(run.inputErrors).length > 0;
            specs.forEach((spec) => {
                const given = raw[spec.name];
                form.elements[`dp-field-${spec.name}`].value = failed && given !== undefined ? String(given).split("/").join("\n") : Inputs.show(spec, run.input[spec.name]);
            });
            if (failed) {
                showErrors(run.inputErrors);
                toast("That input can't be drawn, so this is the example. The reason is next to the field.", "error");
            }
        }

        function applyFields() {
            const run = st.run;
            const raw = Object.fromEntries((Inputs.SPECS[run.id] || []).map((spec) => [spec.name, fieldText(spec.name)]));
            const read = Inputs.read(run.id, raw);
            const wrong = showErrors(read.errors);
            if (wrong) {
                form.elements[`dp-field-${wrong.name}`].focus();
                return;
            }
            load(run.mode, run.preset, Object.assign(wanted(run.mode, run.preset), raw));
            if (!st.quiz) play();
        }

        function syncListing() {
            const listing = Code.listing(st.run.id, st.run.options, st.run.input);
            st.listing = listing;
            codeEl.textContent = "";
            st.lines = listing.lines.map((line) => {
                const el = document.createElement("span");
                const indent = line.text.length - line.text.trimStart().length;
                el.style.setProperty("--in", String(indent));
                el.textContent = line.text;
                codeEl.append(el);
                return el;
            });
            document.getElementById("dp-time").textContent = listing.time;
            document.getElementById("dp-space").textContent = listing.space;
            const leetcode = document.getElementById("dp-leetcode");
            const lesson = document.getElementById("dp-lesson");
            leetcode.hidden = !listing.leetcode;
            if (listing.leetcode) leetcode.href = listing.leetcode;
            lesson.hidden = !listing.lesson;
            if (listing.lesson) lesson.href = listing.lesson;
        }

        function lightCode() {
            const tags = asking() ? [] : st.run.frames[st.index].code;
            st.listing.lines.forEach((line, k) => {
                const on = line.tags.some((tag) => tags.includes(tag));
                st.lines[k].classList.toggle("is-current", on);
                if (on) st.lines[k].setAttribute("aria-current", "true");
                else st.lines[k].removeAttribute("aria-current");
            });
        }

        // Choose the drawing's shape for the room there is. Filmed pages keep the natural size.
        function fit() {
            const natural = D.layout(st.run);
            if (FILMED) {
                stage.classList.toggle("side", st.run.layout === "side");
                st.geo = natural;
                return;
            }
            const box = getComputedStyle(stage);
            st.width = stage.clientWidth;
            const room = st.width - parseFloat(box.paddingLeft) - parseFloat(box.paddingRight) - 2;
            const side = st.run.layout === "side" && natural.width + 320 <= room;
            stage.classList.toggle("side", side);
            st.geo = D.layout(st.run, {
                width: side ? natural.width : room,
                ghosts: true
            });
            // The drawing grows into the width and height a larger screen has to spare.
            const wide = (side ? room - 356 : room) / st.geo.width;
            const high = window.innerHeight * 0.56 / st.geo.height;
            st.geo.zoom = st.geo.compact ? 1 : Math.max(1, Math.min(1.8, wide, high));
            reserve();
        }

        // Give the status line and each panel row the height of their tallest step, so nothing jumps while it plays.
        function reserve() {
            statusEl.hidden = false;
            statusEl.style.minHeight = "";
            ["--row-1", "--row-2", "--row-3", "--row-4"].forEach((name) => panelEl.style.removeProperty(name));
            let status = 0;
            const rows = [];
            st.run.frames.forEach((frame) => {
                statusEl.innerHTML = `<span class="dp-status-text">${D.rich(frame.status)}</span>`;
                D.panel(panelEl, frame.panel);
                status = Math.max(status, statusEl.offsetHeight);
                Array.from(panelEl.children).forEach((row, k) => {
                    rows[k] = Math.max(rows[k] || 0, row.offsetHeight);
                });
            });
            statusEl.style.minHeight = `${status}px`;
            rows.forEach((height, k) => panelEl.style.setProperty(`--row-${k + 1}`, `${height}px`));
            statusEl.hidden = Boolean(st.quiz);
            if (st.quiz) reserveAsk();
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
            if (st.firstLook) return FIRST_LOOK.delay;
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

        function endFirstLook() {
            st.firstLook = false;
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
            svg.setAttribute("aria-label", `${run.title}, step ${st.index} of ${steps}`);
            statusEl.setAttribute("aria-live", st.playing ? "off" : "polite");
            scrub.max = String(steps);
            scrub.value = String(st.index);
            scrub.setAttribute("aria-valuetext", `step ${st.index} of ${steps}`);
            if (run.mode === "tree") svg.dataset.calls = String(frame.data.calls);
            else delete svg.dataset.calls;
            statusEl.dataset.state = state;
            countEl.textContent = `step ${st.index} / ${steps}`;
            if (!FILMED) countEl.style.minWidth = `${`step ${steps} / ${steps}`.length}ch`;
            document.getElementById("dp-stat-step").textContent = `${st.index} / ${steps}`;
            document.getElementById("dp-stat-mode").textContent = MODE_NAMES[run.mode];
            document.getElementById("dp-stat-problem").textContent = /^LeetCode /.test(run.problem) ? run.problem.replace("LeetCode ", "") : "-";
            document.getElementById("dp-stat-answer").textContent = frame.done ? frame.result : "-";
            pauseBtn.textContent = st.playing ? "Pause" : state === "paused" ? "Resume" : "Pause";
            playBtn.querySelector(".btn-text").textContent = state === "done" ? "Replay" : "Play";
        }

        function renderAll(animate) {
            const frame = st.run.frames[st.index];
            D.render(svg, st.run, st.geo, asking() ? Quiz.picture(st.run, asking()) : frame);
            D.panel(panelEl, frame.panel);
            statusEl.innerHTML = `<span class="dp-status-text">${D.rich(frame.status)}</span>`;
            lightCode();
            follow();
            renderMeta();
            if (animate && !reduceMotion) fadeIn();
            else cancelTween();
        }

        // A drawing wider than the screen scrolls along with the call or cell of this step.
        function follow() {
            const box = svg.parentElement;
            if (box.scrollWidth <= box.clientWidth) return;
            const now = svg.querySelector(".node.current, .cell.current") || svg.querySelector(".node, .cell");
            if (!now) return;
            const at = now.getBoundingClientRect();
            box.scrollLeft += at.left + at.width / 2 - box.getBoundingClientRect().left - box.clientWidth / 2;
        }

        // ---------------------------------------------------------------- test yourself

        // The question on screen, while it waits for an answer.
        function asking() {
            const quiz = st.quiz;
            return quiz && quiz.state === "ask" ? quiz.list[quiz.at] : null;
        }

        function startQuiz() {
            stop();
            const list = Quiz.plan(st.run);
            if (!list.length) {
                const was = st.quiz;
                st.quiz = null;
                if (was) syncAsk();
                fit();
                renderAll(false);
                writeUrl();
                toast("This input is too small to ask about. Try a longer one.", "info");
                return;
            }
            st.quiz = {
                list,
                at: 0,
                right: 0,
                missed: [],
                state: "ask",
                said: null
            };
            st.index = 0;
            fit();
            writeUrl();
            toQuestion(0);
            // The question and the drawing under it should both be on screen.
            if (stage.getBoundingClientRect().bottom > window.innerHeight) ask.box.scrollIntoView({
                behavior: reduceMotion ? "auto" : "smooth",
                block: "start"
            });
        }

        function leaveQuiz() {
            if (!st.quiz) return;
            stop();
            const {
                index
            } = st;
            st.quiz = null;
            syncAsk();
            fit();
            go(index, false);
            renderAll(false);
            writeUrl();
        }

        // Run on to a step. Skipped steps go by quickly, and not at all with reduced motion.
        function travel(target, then) {
            const pace = Math.max(60, Math.min(420, 1800 / Math.max(1, target - st.index)));
            const next = () => {
                st.timer = null;
                if (st.index >= target) then();
                else {
                    go(st.index + 1, true);
                    st.timer = setTimeout(next, pace);
                }
            };
            stop();
            if (reduceMotion) st.index = target;
            next();
        }

        function toQuestion(at) {
            const quiz = st.quiz;
            const over = at >= quiz.list.length;
            quiz.at = Math.min(at, quiz.list.length - 1);
            quiz.state = "run";
            quiz.said = null;
            syncAsk();
            ask.prompt.focus({
                preventScroll: true
            });
            travel(over ? st.run.frames.length - 1 : quiz.list[at].frame - 1, () => {
                quiz.state = over ? "over" : "ask";
                renderAll(false);
                syncAsk();
                if (over) ask.next.focus({
                    preventScroll: true
                });
                // On a touch screen the keyboard would cover the drawing, so it waits for a tap.
                else if (window.matchMedia("(pointer: coarse)").matches) ask.prompt.focus({
                    preventScroll: true
                });
                else(asking().kind === "truth" ? ask.true : ask.value).focus({
                    preventScroll: true
                });
            });
        }

        // value: what the learner said, or null for "Show me".
        function answer(value) {
            const q = asking();
            const quiz = st.quiz;
            if (!q) return;
            quiz.said = value;
            quiz.state = "told";
            if (value === q.answer) quiz.right++;
            else quiz.missed.push(q);
            go(q.frame, true);
            syncAsk();
            ask.next.focus({
                preventScroll: true
            });
        }

        function submit() {
            const read = Quiz.read(asking(), ask.value.value);
            if (read.error) {
                ask.result.textContent = read.error;
                ask.value.setAttribute("aria-invalid", "true");
                ask.value.focus();
            } else answer(read.value);
        }

        function result(q, said) {
            const verdict = said === null ? `It is ${Quiz.say(q.answer)}.` : said === q.answer ? "Right." : `Not quite. It is ${Quiz.say(q.answer)}, you said ${Quiz.say(said)}.`;
            return `<strong>${D.rich(verdict)}</strong> ${D.rich(Quiz.explain(q))}`;
        }

        function syncAsk() {
            const quiz = st.quiz;
            ask.box.hidden = !quiz;
            statusEl.hidden = Boolean(quiz);
            testBtn.disabled = Boolean(quiz) && quiz.state !== "over";
            player.forEach((el) => {
                el.disabled = testBtn.disabled;
            });
            if (!quiz) {
                ask.box.style.minHeight = "";
                return;
            }
            const q = quiz.list[quiz.at];
            const {
                state
            } = quiz;
            const waiting = state === "ask";
            const truth = q.kind === "truth";
            const asked = quiz.at + (state === "told" || state === "over" ? 1 : 0);
            ask.box.dataset.state = state;
            ask.box.dataset.verdict = state !== "told" ? "" : quiz.said === q.answer ? "right" : "wrong";
            ask.count.textContent = state === "over" ? "Test finished" : `Question ${quiz.at + 1} of ${quiz.list.length}`;
            ask.score.textContent = asked ? `${quiz.right} of ${asked} right` : "";
            ask.prompt.textContent = state === "over" ? `You got ${quiz.right} of ${quiz.list.length} right.` : state === "run" ? "The run goes on to the next question." : q.prompt;
            ask.note.innerHTML = state === "over" ? (quiz.missed.length ? "Look at these steps again:" : "Every value was right. Try your own input or another problem.") : waiting || state === "told" ? D.rich(q.meaning) : "";
            ask.form.hidden = !waiting;
            [ask.value, ask.check].forEach((el) => {
                el.hidden = truth;
            });
            ask.never.hidden = truth || st.run.id !== "row/coins";
            [ask.true, ask.false].forEach((el) => {
                el.hidden = !truth;
            });
            if (!waiting) ask.value.value = "";
            ask.value.setAttribute("aria-invalid", "false");
            ask.value.inputMode = st.run.id === "row/kadane" ? "text" : "numeric";
            if (state === "told") ask.result.innerHTML = result(q, quiz.said);
            else ask.result.textContent = "";
            ask.on.hidden = state !== "told" && state !== "over";
            ask.next.textContent = state === "over" ? "Test again" : quiz.at + 1 < quiz.list.length ? "Next question" : "See the result";
            ask.missed.textContent = "";
            if (state === "over") quiz.missed.forEach((miss) => {
                const button = document.createElement("button");
                button.type = "button";
                button.className = "action-btn";
                button.textContent = miss.name;
                button.addEventListener("click", () => go(miss.frame, true));
                ask.missed.append(button);
            });
        }

        // The tallest question or answer sets the height, so the drawing stays where it is.
        function reserveAsk() {
            const keep = Object.assign({}, st.quiz);
            // Showing the other questions to measure them would wipe an answer that is being typed.
            const typed = ask.value.value;
            const note = keep.state === "ask" ? ask.result.textContent : "";
            ask.box.style.minHeight = "";
            let height = 0;
            keep.list.forEach((q, at) => ["ask", "told"].forEach((state) => {
                Object.assign(st.quiz, {
                    at,
                    state,
                    said: typeof q.answer === "boolean" ? !q.answer : 88
                });
                syncAsk();
                height = Math.max(height, ask.box.offsetHeight);
            }));
            Object.assign(st.quiz, keep);
            syncAsk();
            if (keep.state === "ask") ask.value.value = typed;
            if (note) {
                ask.result.textContent = note;
                ask.value.setAttribute("aria-invalid", "true");
            }
            ask.box.style.minHeight = `${height}px`;
        }

        // The address of this run: the problem, its options and input, and whether a test is on.
        function query(extra) {
            const params = new URLSearchParams(window.location.search);
            ["mode", "preset", "steps", "quiz"].concat(OPTION_NAMES, Inputs.NAMES).forEach((name) => params.delete(name));
            params.set("mode", st.run.mode);
            params.set("preset", st.run.preset);
            const defaults = F.CATALOG[st.run.mode][st.run.preset].options || {};
            Object.keys(st.run.options).forEach((name) => {
                const value = st.run.options[name];
                if (value === defaults[name]) return;
                params.set(name, typeof value === "boolean" ? (value ? "1" : "0") : String(value));
            });
            Object.entries(st.inputs[st.run.id]).forEach(([name, text]) => params.set(name, text));
            if (st.quiz) params.set("quiz", "1");
            if (extra) extra(params);
            return params.toString().replace(/%2C/g, ",").replace(/%2F/g, "/");
        }

        function writeUrl() {
            if (!window.history || !window.history.replaceState) return;
            window.history.replaceState(null, "", `${window.location.pathname}?${query()}${window.location.hash}`);
        }

        // What a link to share carries: this step too, and never the frame it was copied in.
        const shared = () => query((params) => {
            params.delete("embed");
            if (st.index && !st.quiz) params.set("steps", String(st.index));
        });

        async function copy(text, message, fallback) {
            try {
                await navigator.clipboard.writeText(text);
                toast(message, "success");
            } catch (error) {
                fallback();
            }
        }



        document.querySelectorAll('input[name="dp-mode"]').forEach((radio) => radio.addEventListener("change", () => {
            const mode = radio.value;
            const preset = st.lastPreset[mode] || Object.keys(F.CATALOG[mode])[0];
            load(mode, preset, wanted(mode, preset));
        }));
        presetSelect.addEventListener("change", () => {
            const [mode, preset] = presetSelect.value.split("/");
            load(mode, preset, wanted(mode, preset));
        });
        input.n.addEventListener("input", () => {
            input.nValue.textContent = input.n.value;
        });
        [input.n, input.memo, input.rolling, input.split, input.trace].forEach((el) => el.addEventListener("change", () => load(st.run.mode, st.run.preset, wanted(st.run.mode, st.run.preset))));
        document.querySelectorAll('input[name="dp-order"], input[name="dp-loop"]').forEach((radio) => radio.addEventListener("change", () => load(st.run.mode, st.run.preset, wanted(st.run.mode, st.run.preset))));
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
        scrub.addEventListener("input", () => {
            stop();
            go(Number(scrub.value), false);
        });

        testBtn.addEventListener("click", startQuiz);
        ask.leave.addEventListener("click", () => {
            leaveQuiz();
            testBtn.focus({
                preventScroll: true
            });
        });
        ask.form.addEventListener("submit", (event) => {
            event.preventDefault();
            if (asking().kind === "number") submit();
        });
        ask.never.addEventListener("click", () => answer(Infinity));
        ask.true.addEventListener("click", () => answer(true));
        ask.false.addEventListener("click", () => answer(false));
        ask.show.addEventListener("click", () => answer(null));
        ask.next.addEventListener("click", () => {
            if (st.quiz.state === "over") startQuiz();
            else toQuestion(st.quiz.at + 1);
        });
        // When the test is over the player works again, and using it closes the test.
        player.forEach((el) => ["click", "input"].forEach((type) => el.addEventListener(type, () => {
            if (st.quiz && st.quiz.state === "over") leaveQuiz();
        }, true)));

        form.addEventListener("submit", (event) => {
            event.preventDefault();
            applyFields();
        });
        document.getElementById("dp-example").addEventListener("click", () => {
            const run = st.run;
            load(run.mode, run.preset, Object.assign({}, run.options));
        });
        document.getElementById("dp-copy-code").addEventListener("click", () => copy(st.listing.source, "Python copied, with your input in it.", () => {
            window.getSelection().selectAllChildren(codeEl);
            toast("The code is selected: press Ctrl+C to copy it.", "info");
        }));
        document.getElementById("dp-copy-link").addEventListener("click", () => {
            writeUrl();
            const text = `${window.location.origin}${window.location.pathname}?${shared()}`;
            copy(text, st.quiz ? "Link copied. It opens this test." : "Link copied. It opens this input at this step.", () => {
                if (window.ToolShare.embedded) {
                    toast("The browser blocked copying. Open the full page to copy the link there.", "info");
                    return;
                }
                window.history.replaceState(null, "", text);
                toast("The link is now in the address bar.", "info");
            });
        });

        // The opening run is only a preview: touching the page anywhere but the player stops it.
        document.addEventListener("pointerdown", (event) => {
            if (!st.firstLook) return;
            endFirstLook();
            if (st.playing && !(event.target.closest && event.target.closest(".action-bar"))) pause();
        }, true);
        document.addEventListener("keydown", (event) => {
            if (!st.firstLook) return;
            endFirstLook();
            const button = event.target.closest && event.target.closest(".action-bar");
            if (st.playing && event.code !== "Space" && !button) pause();
        }, true);

        // A button reached with Tab keeps Space for itself. After a mouse click Space goes on being the
        // shortcut, although the clicked button still has the focus.
        let tabbed = false;
        let taken = false;
        document.addEventListener("pointerdown", () => {
            tabbed = false;
        }, true);
        document.addEventListener("keydown", (event) => {
            if (event.key === "Tab") tabbed = true;
        }, true);
        window.addEventListener("keyup", (event) => {
            if (event.code === "Space" && taken) event.preventDefault();
            taken = false;
        });
        window.addEventListener("keydown", (event) => {
            const tag = (event.target && event.target.tagName) || "";
            if (/^(INPUT|SELECT|TEXTAREA)$/.test(tag) || event.metaKey || event.ctrlKey || event.altKey) return;
            if (st.quiz && st.quiz.state !== "over") {
                if (asking() && asking().kind === "truth" && /^[tf]$/i.test(event.key)) answer(event.key.toLowerCase() === "t");
                return;
            }
            if (event.code === "Space") {
                if (tabbed && /^(BUTTON|A|SUMMARY)$/.test(tag) && event.target !== playBtn) return;
                event.preventDefault();
                taken = true;
                if (event.repeat) return;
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
            quiz: () => (st.quiz ? {
                state: st.quiz.state,
                at: st.quiz.at,
                total: st.quiz.list.length,
                right: st.quiz.right,
                missed: st.quiz.missed.map((q) => q.name)
            } : null),
            presets: () => Object.fromEntries(F.MODES.map((mode) => [mode, Object.keys(F.CATALOG[mode])]))
        };
        window.DPLab = api;



        const where = F.resolve(setup.mode, setup.preset);
        load(where.mode, where.preset, setup.options, setup.bare);
        if (setup.steps === "end") go(st.run.frames.length - 1, false);
        else if (setup.steps) go(setup.steps, false);
        if (setup.quiz && !FILMED) startQuiz();
        if (!FILMED) window.ToolShare.mount(shared, "Set up the problem above first. Both boxes always hold what you see now: the problem, your input and the step, or the test if one is open.");

        if (!FILMED) {
            const refit = () => {
                if (Math.abs(stage.clientWidth - st.width) < 1) return;
                fit();
                renderAll(false);
            };
            if ("ResizeObserver" in window) new ResizeObserver(refit).observe(stage);
            else window.addEventListener("resize", refit);
            // Text is measured again whenever another font file has arrived.
            const remeasure = () => {
                fit();
                renderAll(false);
            };
            if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", remeasure);
            if (setup.bare && reduceMotion) go(st.run.frames.length - 1, false);
            else if (setup.bare) {
                go(FIRST_LOOK.step, false);
                st.firstLook = true;
                play();
            }
        }
    }

    init();
})();