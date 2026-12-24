/* SVD and EVD of a 2×2 matrix and PCA of a few points, in one plot whose arrows and points can be dragged. */
(function() {
    "use strict";
    const M = window.DecompMath;
    const $ = (id) => document.getElementById(id);
    const SANS = '"IBM Plex Sans", system-ui, sans-serif';
    const MONO = '"IBM Plex Mono", ui-monospace, monospace';

    const canvas = $("decomposition-canvas"),
        ctx = canvas.getContext("2d"),
        fields = [
            [$("m00"), $("m01")],
            [$("m10"), $("m11")]
        ],
        dataset = $("dataset-input"),
        modeButtons = document.querySelectorAll(".mode-tab"),
        presetButtons = document.querySelectorAll("[data-preset]"),
        calm = window.matchMedia("(prefers-reduced-motion: reduce)");

    const matrices = {
        stretch: [
            [2, 1],
            [1, 3]
        ],
        shear: [
            [1, 1.4],
            [0.2, 1]
        ],
        rotation: [
            [0, -1],
            [1, 0]
        ]
    };
    const clouds = {
        cloud: "-2, -1\n-1, -0.4\n0, 0.2\n1, 0.8\n2, 1.2\n3, 2.3\n4, 2.8",
        round: "2, 0.3\n1.2, 1.7\n-0.4, 1.9\n-1.8, 1\n-2, -0.6\n-0.8, -1.8\n0.9, -1.6\n0.3, 0.4",
        outlier: "-2, -0.9\n-1, -0.6\n0, 0.1\n1, 0.3\n2, 1.1\n3, 1.4\n0, 4"
    };

    const texts = {
        svd: {
            visual: "Before and after applying A",
            hint: "Drag the tip of <i>Ae</i>₁ or <i>Ae</i>₂ to change the matrix.",
            story: ["Unit circle", "Your matrix A", "Ellipse and its axes"],
            formula: "A = UΣVᵀ"
        },
        pca: {
            visual: "Points and main directions",
            hint: window.matchMedia("(pointer: coarse)").matches ? "Drag a point. Tap to add one, double-tap to remove one." :
                "Drag a point, click to add one, double-click to remove one.",
            story: ["Your points", "Center, then measure the spread", "Main directions"],
            formula: "C = XᵀX / (n − 1)"
        },
        evd: {
            visual: "Before and after applying A",
            hint: "Drag the tip of <i>Ae</i>₁ or <i>Ae</i>₂ to change the matrix.",
            story: ["Unit square", "Your matrix A", "Its image, and the lines that stay"],
            formula: "A = VΛV⁻¹"
        }
    };

    let mode = "svd";
    /* What is on screen: the matrix or the points, the result, and the message if there is none. */
    let state = {};
    /* The directions found last, so that arrows do not flip while something is dragged. */
    let steady = [];
    let view = null;
    let frame = null;
    let handles = [];
    let selected = null;
    let hovered = null;
    let drag = null;
    let press = null;
    let lastTap = null;
    let choices = {};
    let timer = 0;
    let painting = 0;
    let gliding = 0;
    const hidden = new Set();

    /* ---------- Input ---------- */

    const number = (string) => string.trim() === "" ? NaN : Number(string.trim().replace(/^−/, "-"));

    function readMatrix() {
        const A = fields.map((row) => row.map((field) => number(field.value)));
        if (!A.flat().every(Number.isFinite)) throw new Error("Enter a number in each of the four cells.");
        return A;
    }

    function readPoints() {
        const points = dataset.value.split("\n").map((line) => line.trim()).filter(Boolean)
            .map((line) => line.split(/\s*[,;]\s*|\s+/).map(number));
        if (points.length < 2 || points.some((point) => point.length !== 2 || !point.every(Number.isFinite))) {
            throw new Error("Enter at least two points, like 1, 2.");
        }
        return points;
    }

    function writeMatrix(A) {
        A.forEach((row, i) => row.forEach((value, j) => {
            fields[i][j].value = String(value);
        }));
    }

    function writePoints(points) {
        dataset.value = points.map((point) => point.join(", ")).join("\n");
    }

    /* ---------- Results ---------- */

    const vector = (v) => `[${M.formatAll(v).join(", ")}]`;

    /* A matrix as text, with its columns lined up. */
    function matrix(A) {
        const largest = Math.max(...A.flat().map(Math.abs)),
            cells = A.map((row) => row.map((value) => M.format(Math.abs(value) < 1e-9 * largest ? 0 : value))),
            widths = cells[0].map((_, j) => Math.max(...cells.map((row) => row[j].length)));
        return cells.map((row) => `[${row.map((cell, j) => cell.padStart(widths[j])).join(", ")}]`).join("\n");
    }

    function element(tag, className, ...content) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        node.append(...content);
        return node;
    }

    const card = (title, tag, text) => element("article", "result-card", element("h3", "", title), element(tag, "", text));
    const numbers = (title, rows) => element("article", "result-card", element("h3", "", title),
        element("div", "metric-list", ...rows.map(([label, value]) => element("div", "", element("span", "", label), element("strong", "", value)))));

    function show(summary, cards, insight, metrics, note) {
        $("result-summary").textContent = summary;
        $("result-grid").replaceChildren(...cards);
        $("decomposition-insight").textContent = insight;
        $("decomposition-metrics").replaceChildren(...metrics.map((text) => element("span", "", text)));
        $("plot-note").textContent = note;
    }

    function matrixNote(A) {
        const image = (j) => `(${M.format(A[0][j])}, ${M.format(A[1][j])})`;
        return `A sends e₁ = (1, 0) to ${image(0)}, the orange arrow, and e₂ = (0, 1) to ${image(1)}, the grey arrow.`;
    }

    function showSvd({
        A,
        result
    }) {
        const [first, second] = result.singularValues,
            ratio = first / second;
        show("Each singular value says how far A stretches one input direction.", [
                numbers("How much A stretches", [
                    ["σ₁", M.format(first)],
                    ["σ₂", M.format(second)]
                ]),
                card("Output directions (U)", "pre", matrix(M.transpose(result.U))),
                card("Input directions (V)", "pre", matrix(M.transpose(result.V)))
            ],
            first === 0 ? "The zero matrix sends every point to the origin." :
            second === 0 ? "The second singular value is zero: A presses the whole plane onto a line." :
            ratio < 1.0005 ? "Both directions are stretched equally, so the circle stays a circle." :
            `The first direction is stretched ${M.format(ratio)} times as much as the second.`,
            ["Mode: SVD", `Primary strength: ${M.format(first)}`, `Secondary strength: ${M.format(second)}`,
                `Condition ratio: ${first === 0 ? "none" : second === 0 ? "infinite" : M.format(ratio)}`
            ], matrixNote(A));
    }

    function showEvd({
        A,
        result
    }) {
        const {
            real,
            values,
            vectors
        } = result;
        if (!real) {
            show("No real eigenvectors for this matrix.", [
                    card("No real answer", "p", "The eigenvalues are complex numbers, so no direction of the plane stays on its line."),
                    card("Your matrix A", "pre", matrix(A))
                ], "Every arrow leaves its own line, as in a rotation. Try SVD to see the stretch instead.",
                ["Mode: EVD", "Real eigenvalues: none", "Eigenvectors: complex", "Acts like: a rotation"], matrixNote(A));
            return;
        }
        const defective = vectors.length === 1;
        show(defective ? "The repeated eigenvalue has only one independent eigenvector. The matrix is not diagonalizable." :
            "These are the directions that A stretches or flips without turning them.", [
                numbers("Scale on each direction", values.map((value, i) => [`λ${"₁₂" [i]}`, M.format(value)])),
                card("Directions that stay on their line", "pre", vectors.map((v, i) => `v${"₁₂" [i]} = ${vector(v)}`).join("\n")),
                card("Your matrix A", "pre", matrix(A))
            ],
            defective ? "A full decomposition needs two independent eigenvectors. Try SVD to see how this matrix stretches the plane." :
            values[0] === values[1] ? "Every direction stays on its line. The two axes are one possible choice." :
            "The arrows on the dashed lines keep their line. The eigenvalue is the length factor, and a negative one flips the arrow.",
            ["Mode: EVD", `Eigenvalue 1: ${M.format(values[0])}`, `Eigenvalue 2: ${M.format(values[1] ?? values[0])}`,
                `Independent eigenvectors: ${vectors.length}`
            ], matrixNote(A));
    }

    function showPca({
        points,
        result
    }) {
        const [first, second] = result.explained.map(M.percent);
        show(`PC1 points along ${vector(result.vectors[0])} and PC2 along ${vector(result.vectors[1])}.`, [
                numbers("Share of the variance", [
                    ["PC1", first],
                    ["PC2", second]
                ]),
                card("Mean of the points", "pre", vector(result.mean)),
                card("Covariance matrix", "pre", matrix(result.covariance))
            ], `PC1 explains ${first} of the variance. The closer this is to 100%, the more nearly the points lie on one line.`,
            ["Mode: PCA", `PC1 variance: ${first}`, `PC2 variance: ${second}`, `Samples: ${points.length}`],
            "The arrows start at the mean and are two standard deviations long. Thin lines show how far each point is from the PC1 axis.");
    }

    /* Reads the fields, computes, and writes the results. Directions stay on their side only if `keep`. */
    function compute(keep = false) {
        clearTimeout(timer);
        const before = keep ? steady : [];
        state = {
            mode
        };
        try {
            if (mode === "pca") {
                state.points = readPoints();
                state.result = M.pca(state.points, before);
                steady = state.result.vectors;
                showPca(state);
            } else {
                state.A = readMatrix();
                state.result = mode === "svd" ? M.svd(state.A, before) : M.eigen(state.A, before);
                steady = mode === "svd" ? state.result.V : state.result.vectors;
                (mode === "svd" ? showSvd : showEvd)(state);
            }
        } catch (error) {
            state.result = null;
            state.error = error.message;
            show(error.message, [], error.message, [`Mode: ${mode.toUpperCase()}`], "The plot follows as soon as the input is complete.");
        }
        $("status-message").textContent = state.error || "";
        $("status-message").classList.toggle("is-error", Boolean(state.error));
        const count = state.points ? state.points.length : state.A ? 2 : 0;
        if (selected !== null && selected >= count) selected = null;
        hovered = null;
        $("remove-point").disabled = !state.points || count <= 2;
        presetButtons.forEach((button) => {
            const name = button.dataset.preset;
            const active = matrices[name] ? JSON.stringify(matrices[name]) === JSON.stringify(state.A) : clouds[name] === dataset.value.trim();
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
        });
        legend();
    }

    /* ---------- The parts of the plot ---------- */

    /* key, colour, kind of line, name. The key of a part is also what its switch turns off. */
    function parts() {
        if (state.error && !state.points) return [];
        if (mode === "pca") return state.result ? [
            ["points", "moon", "dot", "Points"],
            ["pc1", "rose", "line", "PC1"],
            ["pc2", "verdigris", "line", "PC2"],
            ["distance", "ink3", "thin", "Distance to PC1"]
        ] : [
            ["points", "moon", "dot", "Points"]
        ];
        const columns = [
            ["column1", "ember", "line", "Ae₁"],
            ["column2", "ink2", "line", "Ae₂"]
        ];
        return mode === "svd" ? [
            ["before", "moon", "dash", "Unit circle"],
            ["after", "rose", "line", "After A"],
            ...columns,
            ["inputs", "verdigris", "line", "v₁, v₂ (input)"],
            ["outputs", "gold", "line", "σ₁u₁, σ₂u₂ (axes)"]
        ] : [
            ["before", "moon", "dash", "Unit square"],
            ["after", "rose", "line", "After A"],
            ...columns,
            ...state.result.vectors.map((_, i) => [`eigen${i + 1}`, i ? "verdigris" : "gold", "line", `Eigenvector ${i + 1}`])
        ];
    }

    const visible = (key) => !hidden.has(key);

    function legend() {
        const items = parts(),
            row = $("legend-row"),
            names = items.map(([key]) => mode + key).join();
        if (row.dataset.names === names) return;
        row.dataset.names = names;
        row.replaceChildren(...items.map(([key, colour, kind, name]) => {
            const swatch = element("span", `legend-swatch is-${kind}`),
                button = element("button", "legend-item", swatch, element("span", "", name));
            swatch.style.color = `var(--g-${colour === "gold" ? "accent" : colour.replace(/(\d)/, "-$1")})`;
            button.type = "button";
            button.setAttribute("aria-pressed", String(visible(key)));
            button.addEventListener("click", () => {
                if (!hidden.delete(key)) hidden.add(key);
                button.setAttribute("aria-pressed", String(visible(key)));
                paint();
            });
            return button;
        }));
    }

    /* ---------- View ---------- */

    const unit = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;

    function measure() {
        const u = unit(),
            width = canvas.clientWidth,
            height = canvas.clientHeight;
        frame = {
            left: 42 * u,
            top: 10 * u,
            width: width - 54 * u,
            height: height - 38 * u
        };
        return {
            u,
            width,
            height
        };
    }

    const square = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1]
    ];
    const tip = (v, length) => v.map((value) => value * length);

    /* Everything that should be on screen, as a box in the plane. */
    function content() {
        if (mode === "pca") {
            const {
                points,
                result
            } = state;
            const tips = result ? result.vectors.map((v, i) => tip(v, 2 * Math.sqrt(result.values[i])).map((x, axis) => x + result.mean[axis])) : [];
            const box = M.boxAround([...points, ...tips]);
            if (box.left === box.right && box.top === box.bottom) return {
                left: box.left - 1,
                right: box.right + 1,
                bottom: box.bottom - 1,
                top: box.top + 1
            };
            return box;
        }
        const {
            A,
            result
        } = state;
        if (mode === "svd") {
            const [x, y] = A.map((row) => Math.max(1, M.norm(row)));
            return {
                left: -x,
                right: x,
                bottom: -y,
                top: y
            };
        }
        const corners = [...square, ...square.map((corner) => M.matVec(A, corner)), ...result.vectors.flatMap((v, i) => [tip(v, result.values[i]), tip(v, -result.values[i])])];
        return M.boxAround(corners);
    }

    function fit(force) {
        if (drag || (!state.points && !state.A) || (!state.result && !state.points)) return;
        const {
            u
        } = measure(), room = {
            left: frame.left + 22 * u,
            top: frame.top + 22 * u,
            width: frame.width - 44 * u,
            height: frame.height - 40 * u
        }, box = content();
        if (room.width <= 0 || room.height <= 0) return;
        if (!force && view && M.viewStillFits(view, box, room)) return;
        const target = M.fitView(box, room);
        // The room is not in the middle of the frame, so the center moves a little.
        const middle = M.toPlane([frame.left + frame.width / 2, frame.top + frame.height / 2], target, room);
        target.center = middle;
        cancelAnimationFrame(gliding);
        if (!view || force === "now" || calm.matches) {
            view = target;
            return;
        }
        const from = view,
            start = performance.now();
        const glide = (now) => {
            const t = Math.min(1, (now - start) / 260),
                s = t * t * (3 - 2 * t);
            view = {
                scale: from.scale * (target.scale / from.scale) ** s,
                center: from.center.map((value, i) => value + (target.center[i] - value) * s)
            };
            if (t === 1) view = target;
            else gliding = requestAnimationFrame(glide);
            draw();
        };
        gliding = requestAnimationFrame(glide);
    }

    /* ---------- Drawing ---------- */

    function paint() {
        cancelAnimationFrame(painting);
        painting = requestAnimationFrame(draw);
    }

    function refresh(force) {
        fit(force);
        paint();
    }

    function draw() {
        const {
            u,
            width,
            height
        } = measure();
        if (!width || !height) return;
        const pal = window.ToolShared.palette(),
            dpr = window.devicePixelRatio || 1;
        if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
            canvas.width = Math.round(width * dpr);
            canvas.height = Math.round(height * dpr);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);
        if (!view) view = {
            scale: 60 * u,
            center: [0, 0]
        };
        grid(pal, u);

        handles = [];
        const at = (point) => M.toScreen(point, view, frame),
            origin = at(state.result && mode === "pca" ? state.result.mean : [0, 0]);
        const arrows = [],
            obstacles = {
                points: [],
                lines: []
            };
        const outline = (points, colour, dash = []) => {
            ctx.setLineDash(dash);
            ctx.beginPath();
            points.forEach((point) => ctx.lineTo(...at(point)));
            ctx.closePath();
            ctx.strokeStyle = colour;
            ctx.lineWidth = 2 * u;
            ctx.stroke();
            ctx.setLineDash([]);
            points.forEach((point, i) => obstacles.lines.push([...at(point), ...at(points[(i + 1) % points.length]), 0.6]));
        };
        /* A line through the origin or the mean, across the whole plot. */
        const axis = (v, colour) => {
            const far = (width + height) / view.scale,
                start = mode === "pca" ? state.result.mean : [0, 0];
            ctx.setLineDash([5 * u, 5 * u]);
            ctx.lineWidth = 1.25 * u;
            ctx.strokeStyle = colour;
            ctx.beginPath();
            ctx.moveTo(...at(start.map((value, i) => value - far * v[i])));
            ctx.lineTo(...at(start.map((value, i) => value + far * v[i])));
            ctx.stroke();
            ctx.setLineDash([]);
        };
        const arrow = (key, end, colour, label, thickness = 2.5) => {
            if (visible(key)) arrows.push({
                end: at(end),
                colour,
                label,
                thickness: thickness * u
            });
        };

        ctx.save();
        ctx.beginPath();
        ctx.rect(frame.left, frame.top, frame.width, frame.height);
        ctx.clip();
        if (mode === "pca" && state.points) {
            const {
                points,
                result
            } = state;
            if (result) {
                const [first, second] = result.vectors;
                if (visible("distance")) {
                    ctx.strokeStyle = pal.ink3;
                    ctx.lineWidth = u;
                    points.forEach((point) => {
                        const along = (point[0] - result.mean[0]) * first[0] + (point[1] - result.mean[1]) * first[1];
                        ctx.beginPath();
                        ctx.moveTo(...at(point));
                        ctx.lineTo(...at(result.mean.map((value, i) => value + along * first[i])));
                        ctx.stroke();
                    });
                }
                if (visible("pc1")) axis(first, pal.rose);
                if (visible("pc2")) axis(second, pal.verdigris);
                [
                    [first, "pc1", pal.rose, "PC1"],
                    [second, "pc2", pal.verdigris, "PC2"]
                ].forEach(([v, key, colour, label], i) =>
                    arrow(key, tip(v, 2 * Math.sqrt(result.values[i])).map((value, j) => value + result.mean[j]), colour, label, 3));
            }
            points.forEach((point) => handles.push(at(point)));
        } else if (state.result) {
            const {
                A,
                result
            } = state;
            const shape = mode === "evd" ? square : Array.from({
                length: 120
            }, (_, i) => [Math.cos(i * Math.PI / 60), Math.sin(i * Math.PI / 60)]);
            // The dashed shape is on top: where both agree, both can be seen.
            if (visible("after")) outline(shape.map((point) => M.matVec(A, point)), pal.rose);
            if (visible("before")) outline(shape, pal.moon, [8 * u, 5 * u]);
            if (mode === "svd") {
                [1, 0].forEach((i) => {
                    arrow("outputs", tip(result.U[i], result.singularValues[i]), pal.gold, `σ${"₁₂" [i]}u${"₁₂" [i]}`, i ? 1.75 : 2.5);
                    arrow("inputs", result.V[i], pal.verdigris, `v${"₁₂" [i]}`, i ? 1.75 : 2.5);
                });
            } else result.vectors.forEach((v, i) => {
                const colour = i ? pal.verdigris : pal.gold;
                if (visible(`eigen${i + 1}`)) axis(v, colour);
                arrow(`eigen${i + 1}`, tip(v, result.values[i]), colour, `λ${"₁₂" [i]}v${"₁₂" [i]}`);
            });
            [0, 1].forEach((j) => {
                arrow(`column${j + 1}`, A.map((row) => row[j]), j ? pal.ink2 : pal.ember, `Ae${"₁₂" [j]}`);
                handles.push(at(A.map((row) => row[j])));
            });
        }

        // Long arrows first, so that a short one on the same line stays visible.
        const length = ({
            end
        }) => Math.hypot(end[0] - origin[0], end[1] - origin[1]);
        const halo = (index, colour) => {
            const [x, y] = handles[index],
                active = index === selected || index === hovered;
            ctx.beginPath();
            ctx.arc(x, y, 13 * u, 0, 2 * Math.PI);
            ctx.globalAlpha = active ? 0.3 : 0.16;
            ctx.fillStyle = colour;
            ctx.fill();
            ctx.globalAlpha = 1;
            if (index !== selected || (!drag && document.activeElement !== canvas)) return;
            ctx.strokeStyle = colour;
            ctx.lineWidth = 1.5 * u;
            ctx.stroke();
        };
        if (mode !== "pca" && handles.length) [pal.ember, pal.ink2].forEach((colour, i) => visible(`column${i + 1}`) && halo(i, colour));
        [...arrows].sort((a, b) => length(b) - length(a)).forEach((item) => drawArrow(origin, item, u));
        if (mode === "pca" && handles.length) {
            const radius = (handles.length > 80 ? 3.5 : 6) * u;
            [hovered, selected].forEach((index) => index !== null && handles[index] && visible("points") && halo(index, pal.moon));
            if (visible("points")) handles.forEach(([x, y]) => {
                ctx.beginPath();
                ctx.arc(x, y, radius, 0, 2 * Math.PI);
                ctx.fillStyle = pal.moon;
                ctx.strokeStyle = pal.canvas;
                ctx.lineWidth = 1.5 * u;
                ctx.fill();
                ctx.stroke();
                obstacles.points.push([x, y, radius + 3 * u]);
            });
            if (state.result) {
                ctx.fillStyle = pal.ink;
                ctx.fillRect(origin[0] - 3.5 * u, origin[1] - 3.5 * u, 7 * u, 7 * u);
            }
        }
        ctx.restore();

        arrows.forEach(({
            end
        }) => obstacles.lines.push([...origin, ...end, 2]));
        const labels = arrows.filter((item) => length(item) > 14 * u).map((item) => ({
            text: item.label,
            colour: item.colour,
            x: item.end[0],
            y: item.end[1],
            gap: 8 * u,
            angle: Math.atan2(item.end[1] - origin[1], item.end[0] - origin[0])
        }));
        if (mode === "pca" && state.result) labels.push({
            text: "mean",
            colour: pal.ink,
            x: origin[0],
            y: origin[1],
            gap: 9 * u,
            angle: Math.PI / 2
        });
        if (mode === "pca" && selected !== null && handles[selected] && visible("points")) labels.push({
            text: `(${state.points[selected].map(M.format).join(", ")})`,
            colour: pal.ink,
            x: handles[selected][0],
            y: handles[selected][1],
            gap: 16 * u,
            angle: -Math.PI / 2
        });
        const placed = drawLabels(labels, obstacles, pal, u);

        if (state.error && !state.points) {
            ctx.font = `500 ${15 * u}px ${SANS}`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            const wide = ctx.measureText(state.error).width + 24 * u,
                x = frame.left + frame.width / 2,
                y = frame.top + frame.height / 2;
            ctx.fillStyle = pal.canvas;
            ctx.fillRect(x - wide / 2, y - 18 * u, wide, 36 * u);
            ctx.fillStyle = pal.ink2;
            ctx.fillText(state.error, x, y, frame.width - 12 * u);
        }
        canvas.dataset.plot = JSON.stringify({
            scale: view.scale,
            handles,
            frame,
            labels: placed
        });
    }

    function grid(pal, u) {
        const {
            left,
            top,
            width,
            height
        } = frame, right = left + width, bottom = top + height, step = M.niceStep(50 * u / view.scale);
        ctx.font = `${12 * u}px ${MONO}`;
        ctx.fillStyle = pal.ink3;
        const [x0, y1] = M.toPlane([left, top], view, frame),
            [x1, y0] = M.toPlane([right, bottom], view, frame);
        const rule = (from, to, zero) => {
            ctx.strokeStyle = zero ? pal.ruleStrong : pal.rule;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(...from.map((value) => Math.round(value) + 0.5));
            ctx.lineTo(...to.map((value) => Math.round(value) + 0.5));
            ctx.stroke();
        };
        const lines = (from, to, each) => {
            for (let i = Math.ceil(from / step); i <= Math.floor(to / step); i++) each(i * step, i === 0);
        };
        // The zero lines are drawn last, over the others.
        for (const zero of [false, true]) {
            lines(x0, x1, (value, isZero) => {
                const [x] = M.toScreen([value, 0], view, frame);
                if (isZero === zero) rule([x, top], [x, bottom], zero);
            });
            lines(y0, y1, (value, isZero) => {
                const [, y] = M.toScreen([0, value], view, frame);
                if (isZero === zero) rule([left, y], [right, y], zero);
            });
        }
        const name = (value) => M.format(M.snap(value, step));
        ctx.textBaseline = "middle";
        ctx.textAlign = "center";
        let free = left;
        lines(x0, x1, (value) => {
            const [x] = M.toScreen([value, 0], view, frame),
                half = ctx.measureText(name(value)).width / 2;
            if (x - half < free || x + half > right + 10 * u) return;
            free = x + half + 6 * u;
            ctx.fillText(name(value), x, bottom + 14 * u);
        });
        ctx.textAlign = "right";
        lines(y0, y1, (value) => {
            const [, y] = M.toScreen([0, value], view, frame);
            if (y > top + 6 * u && y < bottom - 4 * u) ctx.fillText(name(value), left - 7 * u, y, left - 9 * u);
        });
    }

    function drawArrow([x0, y0], {
        end: [x, y],
        colour,
        thickness
    }, u) {
        const length = Math.hypot(x - x0, y - y0);
        if (length < 1) return;
        const angle = Math.atan2(y - y0, x - x0),
            head = Math.min(length, (6 + 2.6 * thickness / u) * u);
        ctx.strokeStyle = ctx.fillStyle = colour;
        ctx.lineWidth = thickness;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x - 0.8 * head * Math.cos(angle), y - 0.8 * head * Math.sin(angle));
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (const side of [-1, 1]) ctx.lineTo(x - head * Math.cos(angle + side * 0.42), y - head * Math.sin(angle + side * 0.42));
        ctx.fill();
    }

    /* Letters are italic and small digits hang below the line, as in the formulas. */
    function runs(text, u) {
        if (!/[₁₂]/.test(text)) return [
            [text, `600 ${14 * u}px ${SANS}`, 0]
        ];
        return [...text].map((letter) => /[₁₂]/.test(letter) ? ["12" ["₁₂".indexOf(letter)], `600 ${11 * u}px ${SANS}`, 4 * u] : [letter, `italic 600 ${16 * u}px ${SANS}`, 0]);
    }

    function drawLabels(labels, obstacles, pal, u) {
        const wide = ([text, font]) => {
            ctx.font = font;
            return ctx.measureText(text).width;
        };
        labels.forEach((label) => {
            label.runs = runs(label.text, u);
            label.width = label.runs.reduce((sum, run) => sum + wide(run), 0) + 4 * u;
            label.height = 18 * u;
            label.last = choices[label.text];
        });
        const placed = M.placeLabels(labels, obstacles, frame);
        choices = {};
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
        ctx.lineJoin = "round";
        labels.forEach((label, i) => {
            choices[label.text] = placed[i].choice;
            // An outline in the color of the plot keeps the label readable where it crosses a line.
            for (const outline of [true, false]) {
                let x = placed[i].left + 2 * u;
                label.runs.forEach((run) => {
                    const width = wide(run);
                    ctx.lineWidth = 5 * u;
                    ctx.strokeStyle = pal.canvas;
                    ctx.fillStyle = label.colour;
                    if (outline) ctx.strokeText(run[0], x, placed[i].y + 5 * u + run[2]);
                    else ctx.fillText(run[0], x, placed[i].y + 5 * u + run[2]);
                    x += width;
                });
            }
        });
        return placed.map(({
            left,
            right,
            top,
            bottom
        }, i) => ({
            text: labels[i].text,
            left,
            right,
            top,
            bottom
        }));
    }

    /* ---------- Moving things ---------- */

    const step = () => M.niceStep(4 * unit() / view.scale);
    const position = (index) => mode === "pca" ? state.points[index] : state.A.map((row) => row[index]);
    const nameOf = (index) => `${mode === "pca" ? "Point" : "Column"} ${index + 1}: (${position(index).map(M.format).join(", ")})`;

    function move(index, point) {
        if (mode === "pca") writePoints(state.points.map((old, i) => i === index ? point : old));
        else writeMatrix(state.A.map((row, i) => row.map((value, j) => j === index ? point[i] : value)));
        compute(true);
        paint();
    }

    function addPoint(point) {
        writePoints([...state.points, point]);
        selected = state.points.length;
        compute(true);
        refresh();
        $("plot-status").textContent = `Added ${nameOf(selected).toLowerCase()}`;
    }

    function removePoint(index) {
        if (state.points.length <= 2) {
            $("status-message").textContent = "PCA needs at least two points.";
            return;
        }
        writePoints(state.points.filter((_, i) => i !== index));
        selected = null;
        compute(true);
        refresh();
        $("plot-status").textContent = `Removed point ${index + 1}. ${state.points.length} points are left.`;
    }

    const pixel = (event) => {
        const box = canvas.getBoundingClientRect();
        return [event.clientX - box.left, event.clientY - box.top];
    };

    function handleAt([x, y], reach) {
        let best = null,
            least = reach * unit();
        handles.forEach((handle, i) => {
            if (!visible(mode === "pca" ? "points" : `column${i + 1}`)) return;
            const distance = Math.hypot(handle[0] - x, handle[1] - y);
            if (distance <= least) {
                least = distance;
                best = i;
            }
        });
        return best;
    }

    const inside = ([x, y]) => x >= frame.left && x <= frame.left + frame.width && y >= frame.top && y <= frame.top + frame.height;

    // A finger on a handle drags it. Everywhere else it scrolls the page as usual.
    canvas.addEventListener("touchstart", (event) => {
        if (event.touches.length === 1 && handleAt(pixel(event.touches[0]), 26) !== null) event.preventDefault();
    }, {
        passive: false
    });

    canvas.addEventListener("pointerdown", (event) => {
        if (event.button || drag) return;
        const point = pixel(event),
            index = handleAt(point, event.pointerType === "mouse" ? 15 : 26);
        cancelAnimationFrame(gliding);
        if (index === null) {
            press = mode === "pca" && state.points && inside(point) ? {
                id: event.pointerId,
                point
            } : null;
            selected = null;
            paint();
            return;
        }
        drag = {
            id: event.pointerId,
            index,
            point,
            offset: [handles[index][0] - point[0], handles[index][1] - point[1]],
            moved: false
        };
        selected = index;
        canvas.setPointerCapture(event.pointerId);
        canvas.style.cursor = "grabbing";
        paint();
    });

    canvas.addEventListener("pointermove", (event) => {
        const point = pixel(event);
        if (!drag) {
            if (event.pointerType !== "mouse") return;
            const index = handleAt(point, 15);
            canvas.style.cursor = index !== null ? "grab" : mode === "pca" && inside(point) ? "copy" : "";
            if (index !== hovered) {
                hovered = index;
                paint();
            }
            return;
        }
        if (event.pointerId !== drag.id) return;
        if (!drag.moved && Math.hypot(point[0] - drag.point[0], point[1] - drag.point[1]) < 3) return;
        drag.moved = true;
        const clamp = (value, from, size) => Math.max(from, Math.min(from + size, value));
        const target = M.toPlane([
            clamp(point[0] + drag.offset[0], frame.left, frame.width),
            clamp(point[1] + drag.offset[1], frame.top, frame.height)
        ], view, frame).map((value) => M.snap(value, step()));
        if (target.join() !== position(drag.index).join()) move(drag.index, target);
    });

    function drop(event) {
        if (press && event.pointerId === press.id) {
            const point = pixel(event);
            if (event.type === "pointerup" && Math.hypot(point[0] - press.point[0], point[1] - press.point[1]) < 6) {
                addPoint(M.toPlane(point, view, frame).map((value) => M.snap(value, step())));
            }
            press = null;
        }
        if (!drag || event.pointerId !== drag.id) return;
        const {
            index,
            moved
        } = drag;
        drag = null;
        canvas.style.cursor = event.pointerType === "mouse" ? "grab" : "";
        // Two quick taps on the same point remove it.
        const now = performance.now(),
            again = lastTap && lastTap.index === index && now - lastTap.time < 450;
        lastTap = moved || again ? null : {
            index,
            time: now
        };
        if (again && mode === "pca") removePoint(index);
        else refresh();
        if (moved) $("plot-status").textContent = nameOf(index);
    }
    canvas.addEventListener("pointerup", drop);
    canvas.addEventListener("pointercancel", drop);
    canvas.addEventListener("pointerleave", () => {
        if (hovered === null) return;
        hovered = null;
        paint();
    });

    canvas.addEventListener("focus", () => {
        if (selected === null && handles.length && canvas.matches(":focus-visible")) selected = 0;
        paint();
    });
    canvas.addEventListener("blur", paint);
    canvas.addEventListener("keydown", (event) => {
        if (!handles.length || event.ctrlKey || event.metaKey || event.altKey) return;
        const turn = {
            ArrowLeft: [-1, 0],
            ArrowRight: [1, 0],
            ArrowUp: [0, 1],
            ArrowDown: [0, -1]
        } [event.key];
        if (turn) {
            const by = step() * (event.shiftKey ? 5 : 1);
            selected ??= 0;
            move(selected, position(selected).map((value, i) => turn[i] ? M.snap(value + turn[i] * by, step()) : value));
            refresh();
        } else if (event.key === "Enter") {
            selected = selected === null ? 0 : (selected + (event.shiftKey ? handles.length - 1 : 1)) % handles.length;
            paint();
        } else if ((event.key === "Delete" || event.key === "Backspace") && mode === "pca" && selected !== null) {
            event.preventDefault();
            const next = Math.min(selected, state.points.length - 2);
            removePoint(selected);
            selected = next;
            paint();
            return;
        } else return;
        event.preventDefault();
        $("plot-status").textContent = nameOf(selected);
    });

    /* ---------- Buttons and fields ---------- */

    function setMode(next) {
        mode = next;
        selected = null;
        view = null;
        modeButtons.forEach((button) => {
            const active = button.dataset.mode === mode;
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
        });
        const data = mode === "pca";
        $("matrix-editor").classList.toggle("is-hidden", data);
        $("matrix-presets").classList.toggle("is-hidden", data);
        $("dataset-editor").classList.toggle("is-hidden", !data);
        $("data-presets").classList.toggle("is-hidden", !data);
        $("input-heading").textContent = data ? "Your points" : "Your matrix A";
        $("input-description").innerHTML = data ? "PCA finds the directions in which they spread out most." :
            "It moves every point of the plane. Its columns are the arrows <i>Ae</i>₁ and <i>Ae</i>₂.";
        const text = texts[mode];
        $("visual-heading").textContent = text.visual;
        $("visual-description").innerHTML = text.hint;
        ["story-input", "story-action", "story-output"].forEach((id, i) => {
            $(id).textContent = text.story[i];
        });
        $("decomposition-formula").textContent = text.formula;
        canvas.setAttribute("aria-label", data ? "Plot of the points and their main directions" : "Plot of what the matrix does");
        compute();
        refresh("now");
    }

    function later() {
        clearTimeout(timer);
        timer = setTimeout(() => {
            compute();
            refresh();
        }, 180);
    }

    function now(force) {
        compute();
        refresh(force);
    }

    modeButtons.forEach((button) => button.addEventListener("click", () => setMode(button.dataset.mode)));
    presetButtons.forEach((button) => button.addEventListener("click", () => {
        const name = button.dataset.preset;
        if (matrices[name]) writeMatrix(matrices[name]);
        else dataset.value = clouds[name];
        selected = null;
        now(true);
    }));
    $("run-analysis").addEventListener("click", () => now(true));
    $("reset-input").addEventListener("click", () => {
        if (mode === "pca") dataset.value = clouds.cloud;
        else writeMatrix(matrices.stretch);
        selected = null;
        now(true);
    });
    $("add-point").addEventListener("click", () => {
        if (!state.points) return;
        // Next to the middle of the plot, on a free spot.
        const by = step() * 5,
            start = view.center.map((value) => M.snap(value, step()));
        let point = start;
        for (let i = 1; state.points.some((other) => Math.hypot(other[0] - point[0], other[1] - point[1]) < by); i++) {
            point = [M.snap(start[0] + by * i * Math.cos(2.4 * i), step()), M.snap(start[1] + by * i * Math.sin(2.4 * i), step())];
        }
        addPoint(point);
    });
    $("remove-point").addEventListener("click", () => state.points && removePoint(selected ?? state.points.length - 1));

    fields.flat().forEach((field) => {
        field.addEventListener("input", later);
        field.addEventListener("keydown", (event) => {
            if (event.key === "Enter") now(true);
        });
    });
    dataset.addEventListener("input", later);

    new ResizeObserver(() => refresh("now")).observe(canvas);
    window.ToolShared.onThemeChange(paint);
    if (document.fonts) Promise.all([
        document.fonts.load(`italic 600 16px ${SANS}`, "Aeuv"),
        document.fonts.load(`italic 600 16px ${SANS}`, "σλ"),
        document.fonts.ready
    ]).then(paint, () => {});
    setMode("svd");
})();
