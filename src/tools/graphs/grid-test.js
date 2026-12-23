(function() {
    "use strict";

    // "Test yourself" on the grid: the search stops, and the learner clicks the cell that is visited next.
    // The questions and the texts come from quiz.js, the steps from pathfinding.js.
    const Quiz = window.GridQuiz;
    const Search = window.GridSearch;
    const NAMES = ["count", "score", "leave", "prompt", "note", "show", "result", "next", "missed", "cell"];
    const TRAVEL_MS = 1500;
    const SMALLEST = 6;

    function mount({
        visualizer,
        setCanvasSize,
        showToast,
        reduceMotion,
        inputs,
        player
    }) {
        const canvas = document.getElementById("maze-canvas");
        const button = document.getElementById("grid-test");
        const area = document.querySelector(".canvas-area");
        const box = document.getElementById("grid-ask");
        const ask = Object.fromEntries(NAMES.map((name) => [name, document.getElementById(`grid-ask-${name}`)]));
        // A finger needs a bigger cell than a mouse.
        const smallest = () => (window.matchMedia("(pointer: coarse)").matches ? 30 : 22);
        let timer = null;
        let quiz = null;
        // The visitor's own grid, while the test runs on a smaller one.
        let kept = null;

        const question = () => quiz.list[quiz.at];
        const same = (a, b) => a[0] === b[0] && a[1] === b[1];

        function keepGrid() {
            const {
                gridSize,
                seed,
                maze,
                plain,
                startNode,
                endNode,
                sources
            } = visualizer;
            kept = {
                gridSize,
                seed,
                maze,
                plain,
                startNode,
                endNode,
                sources
            };
        }

        function giveBack() {
            if (!kept) return;
            Object.assign(visualizer, kept);
            kept = null;
            inputs.size.value = visualizer.gridSize;
            inputs.seed.value = visualizer.seed;
        }

        function plan() {
            const algorithm = visualizer.mode();
            const steps = Search.record(algorithm, visualizer.gridText());
            return {
                algorithm,
                steps,
                list: Quiz.plan(algorithm, steps)
            };
        }

        // The first maze of this size, from the current seed on, with a way through and enough to ask.
        function smallGrid(size) {
            const seed = visualizer.seed;
            visualizer.gridSize = size;
            let made = null;
            for (let tries = 0; tries < 200; tries++) {
                visualizer.seed = seed + tries > 2147483646 ? 1 + tries : seed + tries;
                visualizer.initializeMaze();
                made = plan();
                if (made.list.length >= 5 && same(made.steps[made.steps.length - 1].cell, [visualizer.endNode.y, visualizer.endNode.x])) break;
            }
            inputs.size.value = size;
            inputs.seed.value = visualizer.seed;
            return made;
        }

        // keep: the grid is the same as before, only the algorithm changed.
        function start(keep) {
            if (!Search.ORDER.includes(visualizer.mode())) {
                leave();
                return;
            }
            stop();
            visualizer.stopSearch();
            if (!keep) kept = null;
            visualizer.test = api;
            quiz = null;
            box.hidden = false;
            area.classList.add("is-testing");
            const room = setCanvasSize();
            let made = null;
            if (visualizer.cellSize < smallest()) {
                keepGrid();
                made = smallGrid(Math.max(SMALLEST, Math.floor(room / smallest())));
                showToast(`Smaller cells are hard to hit, so the test uses a ${visualizer.gridSize} by ${visualizer.gridSize} grid. Yours comes back after it.`, "info");
            } else made = plan();
            if (!made.list.length) {
                leave();
                showToast("This grid leaves nothing to ask about. Try a new maze or fewer walls.", "info");
                return;
            }
            quiz = Object.assign(made, {
                at: 0,
                right: 0,
                missed: [],
                state: "run",
                picked: null,
                shown: 0,
                cursor: null
            });
            visualizer.clearSearchState();
            visualizer.updateModeUI();
            reserve();
            setCanvasSize();
            visualizer.writeUrl();
            toQuestion(0);
            if (canvas.getBoundingClientRect().bottom > window.innerHeight) box.scrollIntoView({
                behavior: reduceMotion ? "auto" : "smooth",
                block: "start"
            });
        }

        function stop() {
            if (timer) clearTimeout(timer);
            timer = null;
        }

        function leave() {
            if (!visualizer.test) return;
            stop();
            visualizer.test = null;
            quiz = null;
            giveBack();
            box.hidden = true;
            area.classList.remove("is-testing");
            ["tabindex", "role", "aria-label", "aria-describedby"].forEach((name) => canvas.removeAttribute(name));
            lock(false);
            visualizer.clearToIdle();
            visualizer.updateModeUI();
            setCanvasSize();
            visualizer.writeUrl();
        }

        function lock(on) {
            button.disabled = on;
            player.forEach((el) => {
                if (el) el.disabled = on;
            });
        }

        // Put the grid in the state just before a step. The number of steps itself is the finished search.
        function show(at) {
            const {
                steps,
                algorithm
            } = quiz;
            const cellAt = ([r, c]) => visualizer.maze[r][c];
            const next = steps[Math.min(at, steps.length - 1)];
            const over = at >= steps.length;
            quiz.shown = at;
            visualizer.clearSearchState();
            steps.slice(0, at).forEach((step) => {
                const cell = cellAt(step.cell);
                cell.visited = true;
                cell.distance = step.total;
                cell.previous = step.from ? cellAt(step.from) : null;
                visualizer.markClosed(cell);
            });
            if (next.stack && !over) {
                visualizer.stackCells = next.stack.map(cellAt);
                visualizer.stackCells.forEach((cell) => {
                    cell.onStack = true;
                });
            } else if (!over) next.waiting.forEach((entry) => {
                cellAt(entry.cell).frontier = true;
            });
            visualizer.currentCell = at && !over ? cellAt(steps[at - 1].cell) : null;
            const last = cellAt(steps[steps.length - 1].cell);
            visualizer.lit = over ? [last === visualizer.endNode ? "goal" : "none"] : quiz.state === "told" ? (algorithm === "dfs" ? (question().own.pops ? ["pop", "push"] : ["push"]) : ["take"]) : [];
            if (over && last === visualizer.endNode) visualizer.buildPath(last);
            visualizer.setStatus(`${at} ${at === 1 ? "cell" : "cells"} visited${over ? ", and the search is finished" : ""}.`);
            visualizer.updateStats();
            visualizer.drawMaze();
        }

        function toQuestion(at) {
            const over = at >= quiz.list.length;
            quiz.at = Math.min(at, quiz.list.length - 1);
            quiz.state = "run";
            quiz.picked = null;
            sync();
            ask.prompt.focus({
                preventScroll: true
            });
            const target = over ? quiz.steps.length : quiz.list[at].step;
            const from = Math.min(quiz.shown, target);
            const stride = Math.max(1, Math.ceil((target - from) / 40));
            const pace = Math.min(180, TRAVEL_MS / Math.max(1, (target - from) / stride));
            const next = (k) => {
                timer = null;
                show(k);
                if (k < target) {
                    timer = setTimeout(() => next(Math.min(target, k + stride)), pace);
                    return;
                }
                quiz.state = over ? "over" : "ask";
                const [r, c] = quiz.steps[Math.max(0, target - 1)].cell;
                quiz.cursor = null;
                quiz.home = [r, c];
                sync();
                show(target);
                (over ? ask.next : canvas).focus({
                    preventScroll: true
                });
            };
            stop();
            next(reduceMotion ? target : from);
        }

        function kindOf([r, c]) {
            const cell = visualizer.maze[r][c];
            return cell.wall ? "wall" : cell.closed ? "visited" : "open";
        }

        function pick(r, c) {
            if (!quiz || quiz.state !== "ask") return;
            const q = question();
            const cell = [r, c];
            const verdict = Quiz.judge(q, cell);
            if (verdict === "none") {
                ask.result.textContent = Quiz.hint(q, cell, kindOf(cell));
                return;
            }
            answer(cell, verdict === "right");
        }

        // cell: the pick, or null for "Show me".
        function answer(cell, right) {
            quiz.state = "told";
            quiz.picked = cell;
            if (right) quiz.right++;
            else quiz.missed.push(quiz.at);
            sync();
            show(question().step);
            ask.next.focus({
                preventScroll: true
            });
        }

        // After the test: a missed question again, with its answer.
        function review(at) {
            quiz.at = at;
            quiz.picked = null;
            quiz.state = "told";
            show(question().step);
            quiz.state = "over";
            ask.result.textContent = `Question ${at + 1}: ${Quiz.explain(question(), null)}`;
            visualizer.drawMaze();
        }

        function verdict() {
            const q = question();
            if (!quiz.picked) return `It is ${Quiz.name(q.cell)}.`;
            return Quiz.judge(q, quiz.picked) === "right" ? "Right." : "Not quite.";
        }

        function sync() {
            const {
                state,
                list,
                at,
                algorithm
            } = quiz;
            const told = state === "told";
            const over = state === "over";
            const asked = at + (told || over ? 1 : 0);
            box.dataset.state = state;
            box.dataset.verdict = told ? (quiz.picked && Quiz.judge(question(), quiz.picked) === "right" ? "right" : "wrong") : "";
            ask.count.textContent = over ? "Test finished" : `Question ${at + 1} of ${list.length}`;
            ask.score.textContent = asked ? `${quiz.right} of ${asked} right` : "";
            ask.prompt.textContent = over ? `You got ${quiz.right} of ${list.length} right.` : state === "run" ? "The search goes on to the next question." : Quiz.PROMPT[algorithm];
            ask.note.textContent = over ? (quiz.missed.length ? "Look at these questions again:" : "Every cell was right. Try another algorithm or a new maze.") :
                state === "run" ? "" : Quiz.note(algorithm, visualizer.hasMud() ? visualizer.gridText().mudCost : 0);
            ask.show.hidden = state !== "ask";
            ask.next.hidden = !told && !over;
            ask.next.textContent = over ? "Test again" : at + 1 < list.length ? "Next question" : "See the result";
            ask.result.textContent = "";
            if (told) {
                const strong = document.createElement("strong");
                strong.textContent = verdict();
                ask.result.append(strong, ` ${Quiz.explain(question(), quiz.picked)}`);
            }
            ask.missed.replaceChildren(...(over ? quiz.missed : []).map((missed) => {
                const again = document.createElement("button");
                again.type = "button";
                again.className = "action-btn";
                again.textContent = `Question ${missed + 1}`;
                again.addEventListener("click", () => review(missed));
                return again;
            }));
            ask.cell.textContent = "";
            lock(!over);
            visualizer.setRunState("testing");
            canvas.tabIndex = 0;
            canvas.setAttribute("role", "application");
            canvas.setAttribute("aria-label", `Grid of ${visualizer.gridSize} rows and columns. Arrow keys move, Enter picks the cell.`);
            canvas.setAttribute("aria-describedby", "grid-ask-prompt grid-ask-note");
        }

        // The box gets the height of its tallest text, so the grid under it stays where it is.
        function reserve() {
            const before = Object.assign({}, quiz);
            box.style.minHeight = "";
            let height = 0;
            before.list.forEach((q, at) => {
                const behind = q.waiting.find((entry) => Quiz.judge(q, entry.cell) === "wrong").cell;
                [
                    ["ask", null],
                    ["told", q.cell],
                    ["told", behind]
                ].forEach(([state, picked]) => {
                    Object.assign(quiz, {
                        at,
                        state,
                        picked
                    });
                    sync();
                    height = Math.max(height, box.offsetHeight);
                });
            });
            Object.assign(quiz, before);
            box.style.minHeight = `${height}px`;
        }

        // What a cell shows as text: only what the question gives away.
        function labels() {
            const {
                algorithm,
                steps,
                shown,
                state
            } = quiz;
            const out = [];
            const told = state === "told" || (state === "over" && shown < steps.length);
            if (algorithm === "bfs" || algorithm === "dijkstra") steps.slice(0, shown).forEach((step, k) => out.push([step.cell, algorithm === "bfs" ? k + 1 : step.total]));
            if (shown < steps.length) {
                const {
                    waiting
                } = steps[shown];
                if (algorithm === "dijkstra" && told) waiting.forEach((entry) => out.push([entry.cell, entry.total]));
                if (algorithm === "astar") waiting.forEach((entry) => out.push([entry.cell, told ? entry.total + entry.left : entry.total]));
            }
            return out;
        }

        function draw(ctx, size, colors) {
            if (!quiz) return;
            const q = question();
            const told = quiz.shown === q.step && (quiz.state === "told" || quiz.state === "over");
            const at = ([r, c]) => [c * size, r * size];
            if (told) {
                const [x, y] = at(q.cell);
                ctx.fillStyle = colors.path;
                ctx.fillRect(x + 1, y + 1, size - 1, size - 1);
            }
            const mono = getComputedStyle(document.body).getPropertyValue("--g-font-mono").trim() || "monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            labels().forEach(([cell, value]) => {
                const [r, c] = cell;
                const [x, y] = at(cell);
                const node = visualizer.maze[r][c];
                const solid = node.onPath || node === visualizer.startNode || node === visualizer.endNode || (told && same(cell, q.cell));
                const text = String(value);
                ctx.font = `600 ${Math.max(9, Math.round(size * (text.length > 2 ? 0.32 : 0.38)))}px ${mono}`;
                ctx.fillStyle = solid ? colors.onSolid : colors.ink;
                ctx.fillText(text, x + size / 2, y + size / 2 + 1);
            });
            const picked = told && quiz.picked;
            if (picked && !same(picked, q.cell)) {
                const [x, y] = at(picked);
                const line = Math.max(2, size * 0.1);
                const right = Quiz.judge(q, picked) === "right";
                ctx.strokeStyle = right ? colors.start : colors.end;
                ctx.lineWidth = line;
                ctx.strokeRect(x + line / 2, y + line / 2, size - line, size - line);
                if (!right) {
                    const pad = size * 0.26;
                    ctx.beginPath();
                    ctx.moveTo(x + pad, y + pad);
                    ctx.lineTo(x + size - pad, y + size - pad);
                    ctx.moveTo(x + size - pad, y + pad);
                    ctx.lineTo(x + pad, y + size - pad);
                    ctx.stroke();
                }
            }
            if (quiz.cursor && quiz.state === "ask") {
                const [x, y] = at(quiz.cursor);
                ctx.strokeStyle = colors.ink;
                ctx.lineWidth = Math.max(2, size * 0.1);
                ctx.setLineDash([size * 0.2, size * 0.12]);
                ctx.strokeRect(x + 1, y + 1, size - 2, size - 2);
                ctx.setLineDash([]);
            }
        }

        // For a screen reader: the cell under the keyboard cursor.
        function describe(cell) {
            const [r, c] = cell;
            const node = visualizer.maze[r][c];
            const label = labels().find(([other]) => same(other, cell));
            const parts = [Quiz.name(cell)];
            if (node === visualizer.startNode) parts.push("start");
            if (node === visualizer.endNode) parts.push("target");
            if (node.wall) parts.push("wall");
            else if (node.cost > 1) parts.push("mud");
            if (node.onStack) parts.push(visualizer.stackCells[visualizer.stackCells.length - 1] === node ? "top of the stack" : "on the stack");
            else if (node.closed) parts.push("visited");
            else if (node.frontier) parts.push("in the queue");
            else if (!node.wall) parts.push("not visited");
            if (label) parts.push(quiz.algorithm === "bfs" ? `visit ${label[1]}` : `cost ${label[1]}`);
            return parts.join(", ");
        }

        const MOVES = {
            ArrowUp: [-1, 0],
            ArrowRight: [0, 1],
            ArrowDown: [1, 0],
            ArrowLeft: [0, -1]
        };
        canvas.addEventListener("keydown", (event) => {
            if (!quiz || quiz.state !== "ask" || event.altKey || event.ctrlKey || event.metaKey) return;
            const move = MOVES[event.key];
            if (move) {
                const [r, c] = quiz.cursor || quiz.home;
                const last = visualizer.gridSize - 1;
                quiz.cursor = [Math.min(last, Math.max(0, r + move[0])), Math.min(last, Math.max(0, c + move[1]))];
                ask.cell.textContent = describe(quiz.cursor);
                visualizer.drawMaze();
            } else if (event.key === "Enter" || event.key === " ") {
                if (quiz.cursor) pick(...quiz.cursor);
                else ask.result.textContent = "Move to a cell with the arrow keys first.";
            } else return;
            event.preventDefault();
            event.stopPropagation();
        });

        button.addEventListener("click", () => start());
        ask.leave.addEventListener("click", () => {
            leave();
            button.focus({
                preventScroll: true
            });
        });
        ask.show.addEventListener("click", () => {
            if (quiz.state === "ask") answer(null, false);
        });
        ask.next.addEventListener("click", () => {
            if (quiz.state === "over") start(true);
            else toQuestion(quiz.at + 1);
        });
        // When the test is over the player works again, and using it closes the test.
        player.forEach((el) => el && el.addEventListener("click", () => {
            if (quiz && quiz.state === "over") leave();
        }, true));

        const api = {
            pick,
            draw,
            leave,
            restart: (keep) => start(keep),
            get over() {
                return Boolean(quiz) && quiz.state === "over";
            },
            // The room the box takes above the grid. On a wide screen it stands beside it.
            above: () => (box.offsetTop < canvas.closest(".grid-container").offsetTop ? box.offsetHeight : 0),
            state: () => (quiz ? {
                state: quiz.state,
                at: quiz.at,
                total: quiz.list.length,
                right: quiz.right,
                missed: quiz.missed.slice(),
                step: quiz.shown,
                accepted: question().accepted,
                waiting: question().waiting.map((entry) => entry.cell)
            } : null)
        };
        return start;
    }

    window.GridTest = {
        mount
    };
})();