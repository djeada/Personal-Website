(function() {
    "use strict";

    const modeButtons = Array.from(document.querySelectorAll(".mode-tab"));
    const matrixEditor = document.getElementById("matrix-editor");
    const datasetEditor = document.getElementById("dataset-editor");
    const datasetInput = document.getElementById("dataset-input");
    const inputDescription = document.getElementById("input-description");
    const inputHeading = document.getElementById("input-heading");
    const visualHeading = document.getElementById("visual-heading");
    const matrixPresets = document.getElementById("matrix-presets");
    const dataPresets = document.getElementById("data-presets");
    const visualDescription = document.getElementById("visual-description");
    const resultSummary = document.getElementById("result-summary");
    const resultGrid = document.getElementById("result-grid");
    const legendRow = document.getElementById("legend-row");
    const statusMessage = document.getElementById("status-message");
    const decompositionInsight = document.getElementById("decomposition-insight");
    const decompositionMetrics = document.getElementById("decomposition-metrics");
    const canvas = document.getElementById("decomposition-canvas");
    const canvasContainer = document.getElementById("canvas-container");
    const ctx = canvas.getContext("2d");
    const readPlotColors = () => {
        const colors = window.ToolShared ? window.ToolShared.palette() : {};
        return {
            canvas: colors.canvas || "#ffffff",
            grid: colors.rule || "#dce1e8",
            axis: colors.ink3 || "#5b6676",
            text: colors.ink3 || "#5b6676",
            base: colors.moon || "#6d4fd0",
            transformed: colors.rose || "#c23b3b",
            column1: colors.ember || "#9c4c08",
            column2: colors.ink2 || "#3a4452",
            direction1: colors.verdigris || "#0f6c4b",
            direction2: colors.gold || "#1f4fd1"
        };
    };
    let plotColors = readPlotColors();
    const storyInput = document.getElementById("story-input");
    const storyAction = document.getElementById("story-action");
    const storyOutput = document.getElementById("story-output");
    const plotNote = document.getElementById("plot-note");

    const matrixInputs = [
        [document.getElementById("m00"), document.getElementById("m01")],
        [document.getElementById("m10"), document.getElementById("m11")]
    ];

    const presets = {
        stretch: {
            mode: "svd",
            matrix: [
                [2, 1],
                [1, 3]
            ]
        },
        shear: {
            mode: "svd",
            matrix: [
                [1, 1.4],
                [0.2, 1]
            ]
        },
        rotation: {
            mode: "evd",
            matrix: [
                [0, -1],
                [1, 0]
            ]
        },
        cloud: {
            mode: "pca",
            dataset: `-2, -1
-1, -0.4
0, 0.2
1, 0.8
2, 1.2
3, 2.3
4, 2.8`
        }
    };

    let currentMode = "svd";
    let updateTimer = 0;

    function n(value) {
        const parsed = Number(value);
        return value !== "" && Number.isFinite(parsed) ? parsed : null;
    }

    function fmt(value) {
        if (!Number.isFinite(value)) return "NaN";
        if (value && Math.abs(value) < 1e-5) return Number(value.toPrecision(5)).toString();
        return Number(value.toFixed(5)).toString();
    }

    function vectorFmt(v) {
        return `[${v.map(fmt).join(", ")}]`;
    }

    function matrixFmt(A) {
        return A.map(row => `[${row.map(fmt).join(", ")}]`).join("\n");
    }

    function setStatus(message, type = "info") {
        statusMessage.textContent = message;
        statusMessage.classList.toggle("is-error", type === "error");
        statusMessage.classList.toggle("is-success", type === "success");
    }

    function setTeaching(message, metrics) {
        decompositionInsight.textContent = message;
        Array.from(decompositionMetrics.children).forEach((node, index) => node.textContent = metrics[index] || "—");
    }

    function readMatrix() {
        const matrix = matrixInputs.map(row => row.map(input => n(input.value.trim())));
        if (matrix.flat().some(value => value === null)) {
            throw new Error("Enter numeric values in all four matrix cells.");
        }
        return matrix;
    }

    function writeMatrix(A) {
        A.forEach((row, i) => row.forEach((value, j) => {
            matrixInputs[i][j].value = String(value);
        }));
    }

    function parseDataset() {
        const points = datasetInput.value
            .split(/\n+/)
            .map(line => line.trim())
            .filter(Boolean)
            .map(line => line.split(/\s*,\s*|\s+/).map(n));
        if (points.length < 2 || points.some(point => point.length !== 2 || point.some(value => !Number.isFinite(value)))) {
            throw new Error("Enter at least two valid x,y points.");
        }
        return points;
    }

    function transpose(A) {
        return A[0].map((_, column) => A.map(row => row[column]));
    }

    function matMul(A, B) {
        return A.map(row => B[0].map((_, column) =>
            row.reduce((sum, value, index) => sum + value * B[index][column], 0)
        ));
    }

    function matVec(A, v) {
        return A.map(row => row.reduce((sum, value, index) => sum + value * v[index], 0));
    }

    function norm(v) {
        return Math.hypot(...v);
    }

    function normalize(v) {
        const length = norm(v);
        return length === 0 ? [0, 0] : v.map(value => value / length);
    }

    function perpendicular(v) {
        return [-v[1], v[0]];
    }

    function symmetricEigen2x2(A) {
        const a = A[0][0];
        const b = (A[0][1] + A[1][0]) / 2;
        const d = A[1][1];
        const trace = a + d;
        const delta = Math.hypot(a - d, 2 * b);
        if (!Number.isFinite(trace + delta)) throw new Error("Values are too large. Try smaller numbers.");


        const first = (trace + delta) / 2;
        const values = [first, Math.max(0, (trace - delta) / 2)];
        const direction = a >= d ? [first - d, b] : [b, first - a];
        const primary = delta === 0 ? [1, 0] : normalize(direction);
        return {
            values,
            vectors: [primary, perpendicular(primary)]
        };
    }

    function eigen2x2(A) {
        const a = A[0][0];
        const b = A[0][1];
        const c = A[1][0];
        const d = A[1][1];
        const trace = a + d;
        const discriminant = (a - d) ** 2 + 4 * b * c;
        if (!Number.isFinite(discriminant) || !Number.isFinite(trace)) throw new Error("Values are too large. Try smaller numbers.");
        if (discriminant < 0) {
            return {
                real: false,
                values: [],
                vectors: []
            };
        }
        if (a === d && b === 0 && c === 0) {
            return {
                real: true,
                values: [a, a],
                vectors: [
                    [1, 0],
                    [0, 1]
                ]
            };
        }
        const root = Math.sqrt(discriminant);
        const values = root === 0 ? [trace / 2] : [(trace + root) / 2, (trace - root) / 2];
        const vectors = values.map(lambda => {
            const row1 = [a - lambda, b];
            const row2 = [c, d - lambda];
            const row = norm(row1) > norm(row2) ? row1 : row2;
            return normalize(perpendicular(row));
        });
        return {
            real: true,
            values,
            vectors
        };
    }

    function svd2x2(A) {
        const ata = matMul(transpose(A), A);
        const eig = symmetricEigen2x2(ata);
        const V = eig.vectors;
        const images = V.map(v => matVec(A, v));
        const singularValues = images.map(norm);
        const U = images.map(normalize);
        if (singularValues[0] === 0) U[0] = [1, 0];
        if (singularValues[1] <= Number.EPSILON * 8 * singularValues[0]) {
            singularValues[1] = 0;
            U[1] = perpendicular(U[0]);
        }
        return {
            singularValues,
            U,
            V
        };
    }

    function pca2d(points) {
        const mean = [
            points.reduce((sum, point) => sum + point[0], 0) / points.length,
            points.reduce((sum, point) => sum + point[1], 0) / points.length
        ];
        const centered = points.map(point => [point[0] - mean[0], point[1] - mean[1]]);
        const denom = Math.max(points.length - 1, 1);
        const covariance = [
            [centered.reduce((sum, point) => sum + point[0] * point[0], 0) / denom, centered.reduce((sum, point) => sum + point[0] * point[1], 0) / denom],
            [centered.reduce((sum, point) => sum + point[1] * point[0], 0) / denom, centered.reduce((sum, point) => sum + point[1] * point[1], 0) / denom]
        ];
        const eig = symmetricEigen2x2(covariance);
        const total = eig.values[0] + eig.values[1];
        if (!total) throw new Error("All points coincide. Add a different point to measure variance.");
        return {
            mean,
            covariance,
            values: eig.values,
            vectors: eig.vectors,
            explained: eig.values.map(value => value / total),
            points
        };
    }

    function card(title, content, pre = false) {
        const node = document.createElement("article");
        node.className = "result-card";
        const body = pre ? `<pre>${content}</pre>` : `<p>${content}</p>`;
        node.innerHTML = `<h3>${title}</h3>${body}`;
        return node;
    }

    function metricsCard(title, rows) {
        const node = document.createElement("article");
        node.className = "result-card";
        node.innerHTML = `<h3>${title}</h3><div class="metric-list"></div>`;
        const list = node.querySelector(".metric-list");
        rows.forEach(([label, value]) => {
            const row = document.createElement("div");
            row.innerHTML = `<span></span><strong></strong>`;
            row.querySelector("span").textContent = label;
            row.querySelector("strong").textContent = value;
            list.appendChild(row);
        });
        return node;
    }

    function renderResults(nodes, summary) {
        resultGrid.innerHTML = "";
        nodes.forEach(node => resultGrid.appendChild(node));
        resultSummary.textContent = summary;
    }

    function setLegend(items) {
        legendRow.innerHTML = "";
        items.forEach(([color, label]) => {
            const item = document.createElement("span");
            item.className = "legend-item";
            item.innerHTML = `<span class="legend-swatch" style="background:${color};color:${color}"></span><span></span>`;
            item.querySelector("span:last-child").textContent = label;
            legendRow.appendChild(item);
        });
    }

    // The page's root font size grows on large monitors, and the drawing follows it.
    const textScale = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;

    function clearCanvas() {
        const width = canvasContainer.clientWidth || 280;
        const minHeight = parseFloat(getComputedStyle(canvas).minHeight) || 340;
        const height = Math.max(minHeight, Math.min(Math.round(620 * textScale()), Math.round(width * 0.68)));
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        canvasContainer.style.height = `${height}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);
        plotColors = readPlotColors();
        ctx.fillStyle = plotColors.canvas;
        ctx.fillRect(0, 0, width, height);
        return {
            width,
            height
        };
    }

    function scheduleAnalysis() {
        window.clearTimeout(updateTimer);
        setStatus("Updating…");
        updateTimer = window.setTimeout(runAnalysis, 180);
    }

    function drawGrid(width, height, scale, axisNames = ["x", "y"]) {
        const cx = width / 2;
        const cy = height / 2;
        const gridColor = plotColors.grid;
        const textColor = plotColors.text;
        ctx.save();
        ctx.globalAlpha = 0.8;
        ctx.strokeStyle = gridColor;
        ctx.lineWidth = 1;


        const text = textScale();
        const target = 44 * text / scale;
        const magnitude = 10 ** Math.floor(Math.log10(target));
        const step = [1, 2, 5, 10].find(factor => factor * magnitude >= target) * magnitude;
        const spacing = step * scale;
        const maxX = Math.floor(cx / spacing);
        const maxY = Math.floor(cy / spacing);
        for (let i = -maxX; i <= maxX; i++) {
            const x = cx + i * spacing;
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, height);
            ctx.stroke();
        }
        for (let i = -maxY; i <= maxY; i++) {
            const y = cy + i * spacing;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(width, y);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.strokeStyle = plotColors.axis;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, cy);
        ctx.lineTo(width, cy);
        ctx.moveTo(cx, 0);
        ctx.lineTo(cx, height);
        ctx.stroke();

        const tickLabel = i => Number((i * step).toPrecision(4)).toString();
        ctx.fillStyle = textColor;
        ctx.font = `${12 * text}px 'IBM Plex Mono', ui-monospace, monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        for (let value = -maxX; value <= maxX; value++) {
            if (value === 0) continue;
            const x = cx + value * spacing;
            ctx.beginPath();
            ctx.moveTo(x, cy - 4);
            ctx.lineTo(x, cy + 4);
            ctx.stroke();
            ctx.fillText(tickLabel(value), x, cy + 7, spacing - 6);
        }
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        for (let value = -maxY; value <= maxY; value++) {
            if (value === 0) continue;
            const y = cy - value * spacing;
            ctx.beginPath();
            ctx.moveTo(cx - 4, y);
            ctx.lineTo(cx + 4, y);
            ctx.stroke();
            ctx.fillText(tickLabel(value), cx - 8, y);
        }
        ctx.font = `italic ${15 * text}px 'IBM Plex Sans', 'Helvetica Neue', Arial, sans-serif`;
        ctx.textAlign = "right";
        ctx.textBaseline = "bottom";
        ctx.fillText(axisNames[0], width - 10, cy - 8);
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(axisNames[1], cx + 9, 9);
        ctx.textAlign = "left";
        ctx.fillText("0", cx + 7, cy + 7);
        ctx.restore();
    }

    function toCanvas(point, width, height, scale) {
        return [width / 2 + point[0] * scale, height / 2 - point[1] * scale];
    }

    function drawVector(vector, color, width, height, scale, label = "") {
        const [x, y] = toCanvas(vector, width, height, scale);
        const [cx, cy] = toCanvas([0, 0], width, height, scale);
        if (Math.hypot(x - cx, y - cy) < 1) return;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 2.5;
        ctx.lineCap = "butt";
        ctx.lineJoin = "miter";
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(x, y);
        ctx.stroke();
        const angle = Math.atan2(y - cy, x - cx);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 11 * Math.cos(angle - Math.PI / 7), y - 11 * Math.sin(angle - Math.PI / 7));
        ctx.lineTo(x - 11 * Math.cos(angle + Math.PI / 7), y - 11 * Math.sin(angle + Math.PI / 7));
        ctx.closePath();
        ctx.fill();
        if (label) {
            ctx.font = `500 ${14 * textScale()}px 'IBM Plex Mono', ui-monospace, monospace`;
            const metrics = ctx.measureText(label);
            const labelX = Math.min(x + 9, width - metrics.width - 6);
            const labelY = Math.max(y - 10, 16);
            // An outline in the page colour keeps the label readable without cutting the curves.
            ctx.strokeStyle = plotColors.canvas;
            ctx.lineWidth = 5;
            ctx.lineJoin = "round";
            ctx.strokeText(label, labelX, labelY);
            ctx.fillText(label, labelX, labelY);
        }
        ctx.restore();
    }

    function drawSvd(A, result) {
        const {
            width,
            height
        } = clearCanvas();
        const extent = Math.max(1.25, result.singularValues[0] * 1.18);
        const scale = Math.min(width, height) / (extent * 2);
        drawGrid(width, height, scale);
        ctx.lineWidth = 2;
        ctx.strokeStyle = plotColors.base;
        ctx.beginPath();
        for (let i = 0; i <= 180; i++) {
            const t = (i / 180) * Math.PI * 2;
            const point = [Math.cos(t), Math.sin(t)];
            const [x, y] = toCanvas(point, width, height, scale);
            i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();

        ctx.strokeStyle = plotColors.transformed;
        ctx.beginPath();
        for (let i = 0; i <= 180; i++) {
            const t = (i / 180) * Math.PI * 2;
            const point = matVec(A, [Math.cos(t), Math.sin(t)]);
            const [x, y] = toCanvas(point, width, height, scale);
            i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
        drawVector(matVec(A, [1, 0]), plotColors.column1, width, height, scale, "Ae₁");
        drawVector(matVec(A, [0, 1]), plotColors.column2, width, height, scale, "Ae₂");
        drawVector(result.V[0], plotColors.direction1, width, height, scale, "v₁");
        drawVector(result.U[0].map(value => value * result.singularValues[0]), plotColors.direction2, width, height, scale, "σ₁u₁");
        setLegend([
            [plotColors.base, "unit circle"],
            [plotColors.transformed, "A applied"],
            [plotColors.column1, "A e₁ (column 1)"],
            [plotColors.column2, "A e₂ (column 2)"],
            [plotColors.direction1, "input direction"],
            [plotColors.direction2, "output axis"]
        ]);
    }

    function drawPca(result) {
        const {
            width,
            height
        } = clearCanvas();
        const centeredExtent = result.points.reduce((extent, point) =>
            Math.max(extent, Math.abs(point[0] - result.mean[0]), Math.abs(point[1] - result.mean[1])),
            Math.sqrt(result.values[0]) * 2);
        const scale = Math.min(width, height) / (centeredExtent * 2.35);
        drawGrid(width, height, scale, ["centered x", "centered y"]);
        ctx.fillStyle = plotColors.base;
        result.points.forEach(point => {
            const centered = [point[0] - result.mean[0], point[1] - result.mean[1]];
            const [x, y] = toCanvas(centered, width, height, scale);
            ctx.beginPath();
            ctx.arc(x, y, 4, 0, Math.PI * 2);
            ctx.fill();
        });
        drawVector(result.vectors[0].map(value => value * Math.sqrt(result.values[0]) * 2), plotColors.transformed, width, height, scale, "PC1");
        drawVector(result.vectors[1].map(value => value * Math.sqrt(result.values[1]) * 2), plotColors.direction1, width, height, scale, "PC2");
        setLegend([
            [plotColors.base, "centered data"],
            [plotColors.transformed, "PC1"],
            [plotColors.direction1, "PC2"]
        ]);
    }

    function drawEvd(A, result) {
        const {
            width,
            height
        } = clearCanvas();
        const transformedCorners = [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1]
        ].map(point => matVec(A, point));
        const extent = Math.max(1.4, ...transformedCorners.flat().map(Math.abs), ...result.values.map(Math.abs));
        const scale = Math.min(width, height) / (extent * 2.35);
        drawGrid(width, height, scale);
        const square = [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
            [-1, -1]
        ];
        ctx.strokeStyle = plotColors.base;
        ctx.lineWidth = 3;
        ctx.beginPath();
        square.forEach((point, index) => {
            const [x, y] = toCanvas(point, width, height, scale);
            index === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.strokeStyle = plotColors.transformed;
        ctx.beginPath();
        square.map(point => matVec(A, point)).forEach((point, index) => {
            const [x, y] = toCanvas(point, width, height, scale);
            index === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        });
        ctx.stroke();
        drawVector(matVec(A, [1, 0]), plotColors.column1, width, height, scale, "Ae₁");
        drawVector(matVec(A, [0, 1]), plotColors.column2, width, height, scale, "Ae₂");
        if (result.real) {
            result.vectors.forEach((vector, index) => {
                drawVector(vector.map(value => value * result.values[index]), index === 0 ? plotColors.direction2 : plotColors.direction1, width, height, scale, `λ${index === 0 ? "₁" : "₂"}v${index === 0 ? "₁" : "₂"}`);
            });
        }
        setLegend([
            [plotColors.base, "unit square"],
            [plotColors.transformed, "A applied"],
            [plotColors.column1, "A e₁ (column 1)"],
            [plotColors.column2, "A e₂ (column 2)"],
            ...result.vectors.map((_, i) => [i ? plotColors.direction1 : plotColors.direction2, `eigendirection ${i + 1}`])
        ]);
    }

    function runSvd() {
        const A = readMatrix();
        plotNote.textContent = `A maps e₁=(1, 0) to (${fmt(A[0][0])}, ${fmt(A[1][0])}), the orange arrow, and e₂=(0, 1) to (${fmt(A[0][1])}, ${fmt(A[1][1])}), the grey arrow.`;
        const result = svd2x2(A);
        drawSvd(A, result);
        renderResults([
            metricsCard("How much A stretches", [
                ["σ₁", fmt(result.singularValues[0])],
                ["σ₂", fmt(result.singularValues[1])]
            ]),
            card("Output directions (U)", matrixFmt(transpose(result.U)), true),
            card("Input directions (V)", matrixFmt(transpose(result.V)), true)
        ], "Each singular value measures how far A stretches the corresponding input direction.");
        const ratio = result.singularValues[1] === 0 ? Infinity : result.singularValues[0] / result.singularValues[1];
        const insight = result.singularValues[0] === 0 ? "The zero matrix sends every point to the origin." :
            Number.isFinite(ratio) ? `The first singular direction is stretched ${fmt(ratio)} times as strongly as the second.` :
            "The second singular value is zero, so the transformation collapses the plane onto a line.";
        setTeaching(insight, ["Mode: SVD", `Primary strength: ${fmt(result.singularValues[0])}`, `Secondary strength: ${fmt(result.singularValues[1])}`, `Condition ratio: ${Number.isFinite(ratio) ? fmt(ratio) : "infinite"}`]);
        setStatus("SVD complete.", "success");
    }

    function runPca() {
        const result = pca2d(parseDataset());
        plotNote.textContent = `The axes show distance from the dataset mean (${fmt(result.mean[0])}, ${fmt(result.mean[1])}). A centered value of 0 is the mean.`;
        drawPca(result);
        renderResults([
            metricsCard("Variance along each axis", [
                ["PC1", `${fmt(result.explained[0] * 100)}%`],
                ["PC2", `${fmt(result.explained[1] * 100)}%`]
            ]),
            card("Dataset center (mean)", vectorFmt(result.mean)),
            card("Covariance matrix", matrixFmt(result.covariance), true)
        ], `PC1 points along ${vectorFmt(result.vectors[0])} and PC2 along ${vectorFmt(result.vectors[1])}.`);
        setTeaching(`PC1 explains ${fmt(result.explained[0] * 100)}% of the observed variance. The closer this is to 100%, the more nearly the data follows one line.`, ["Mode: PCA", `PC1 variance: ${fmt(result.explained[0] * 100)}%`, `PC2 variance: ${fmt(result.explained[1] * 100)}%`, `Samples: ${result.points.length}`]);
        setStatus("PCA complete.", "success");
    }

    function runEvd() {
        const A = readMatrix();
        plotNote.textContent = `A maps e₁=(1, 0) to (${fmt(A[0][0])}, ${fmt(A[1][0])}), the orange arrow, and e₂=(0, 1) to (${fmt(A[0][1])}, ${fmt(A[1][1])}), the grey arrow.`;
        const result = eigen2x2(A);
        drawEvd(A, result);
        if (!result.real) {
            renderResults([
                card("Real EVD unavailable", "This 2x2 matrix has complex eigenvalues, so no real eigenvector basis exists.")
            ], "No real eigendecomposition for this matrix.");
            setStatus("The eigenvalues form a complex conjugate pair.");
            setTeaching("Every nonzero real vector moves off its original line. Try SVD to examine the stretch instead.", ["Mode: EVD", "Real eigenvalues: none", "Eigenvectors: complex", "Interpretation: rotation-like"]);
            return;
        }
        const defective = result.vectors.length === 1;
        renderResults([
                metricsCard("Scale on each fixed direction", result.values.map((value, index) => [index === 0 ? "λ₁" : "λ₂", fmt(value)])),
                card("Directions that stay on their line", result.vectors.map((vector, index) => `v${index + 1} = ${vectorFmt(vector)}`).join("\n"), true),
                card("Your matrix A", matrixFmt(A), true)
            ], defective ? "The repeated eigenvalue has only one independent eigenvector. The matrix is not diagonalizable." :
            "These are the directions that matrix A scales without turning away from their line.");
        const insight = defective ? "A full eigendecomposition needs two independent eigenvectors. Try SVD to see how this matrix stretches the plane." :
            result.values[0] === result.values[1] ? "Every direction is invariant. The two coordinate axes are one possible basis." :
            "Each eigenvector stays on its original line after the transformation. Its eigenvalue gives the signed scale along that line.";
        setTeaching(insight, ["Mode: EVD", `Eigenvalue 1: ${fmt(result.values[0])}`, `Eigenvalue 2: ${fmt(result.values[1] ?? result.values[0])}`, `Independent eigenvectors: ${result.vectors.length}`]);
        if (defective) setStatus("Only one independent eigenvector. Full EVD unavailable.");
        else setStatus("EVD complete.", "success");
    }

    function runAnalysis() {
        window.clearTimeout(updateTimer);
        try {
            if (currentMode === "svd") runSvd();
            if (currentMode === "pca") runPca();
            if (currentMode === "evd") runEvd();
        } catch (error) {
            clearCanvas();
            setLegend([]);
            plotNote.textContent = "The plot will update when the input is valid.";
            setTeaching(error.message, [`Mode: ${currentMode.toUpperCase()}`]);
            setStatus(error.message, "error");
            renderResults([], error.message);
        }
    }

    function setMode(mode) {
        currentMode = mode;
        modeButtons.forEach(button => {
            const active = button.dataset.mode === mode;
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
        });
        matrixEditor.classList.toggle("is-hidden", mode === "pca");
        datasetEditor.classList.toggle("is-hidden", mode !== "pca");
        matrixPresets.classList.toggle("is-hidden", mode === "pca");
        dataPresets.classList.toggle("is-hidden", mode !== "pca");
        inputHeading.textContent = mode === "pca" ? "Your dataset points" : "Your transformation matrix A";
        inputDescription.textContent = mode === "pca" ?
            "Each line is one point: x, y. PCA finds the directions in which these points spread out." :
            "This matrix moves, rotates, stretches, or flips every point in the plane.";
        visualHeading.textContent = mode === "pca" ? "Your points and their main directions" : "Before and after applying matrix A";
        visualDescription.textContent = {
            svd: "Compare the violet unit circle with its image in rose. The longest axis shows the greatest stretch.",
            pca: "The violet points are centered on their mean. The rose arrow shows the direction of greatest spread.",
            evd: "Compare the original square in violet with its image in rose. Eigenvectors stay on their original lines."
        } [mode];
        const story = {
            svd: ["Unit circle", "Your matrix A", "Ellipse + stretch axes"],
            pca: ["Your dataset points", "Center + measure spread", "Principal directions"],
            evd: ["Unit square", "Your matrix A", "Transformed square"]
        } [mode];
        [storyInput.textContent, storyAction.textContent, storyOutput.textContent] = story;
        document.getElementById("decomposition-formula").textContent = {
            svd: "A = UΣVᵀ",
            pca: "C = XᵀX / (n − 1)",
            evd: "A = VΛV⁻¹"
        } [mode];
        setStatus(`${mode.toUpperCase()} mode active.`);
        runAnalysis();
    }

    document.getElementById("run-analysis").addEventListener("click", runAnalysis);
    document.getElementById("reset-input").addEventListener("click", () => {
        const preset = currentMode === "pca" ? presets.cloud : presets.stretch;
        if (preset.matrix) writeMatrix(preset.matrix);
        if (preset.dataset) datasetInput.value = preset.dataset;
        runAnalysis();
    });

    modeButtons.forEach(button => {
        button.addEventListener("click", () => setMode(button.dataset.mode));
    });

    document.querySelectorAll("[data-preset]").forEach(button => {
        button.addEventListener("click", () => {
            const preset = presets[button.dataset.preset];
            if (preset.matrix) writeMatrix(preset.matrix);
            if (preset.dataset) datasetInput.value = preset.dataset;
            setMode(preset.mode);
        });
    });

    matrixInputs.flat().forEach(input => input.addEventListener("input", scheduleAnalysis));
    datasetInput.addEventListener("input", scheduleAnalysis);
    matrixInputs.flat().forEach(input => input.addEventListener("keydown", event => {
        if (event.key === "Enter") runAnalysis();
    }));

    let resizeFrame = 0;
    const resizeVisualization = () => {
        cancelAnimationFrame(resizeFrame);
        resizeFrame = requestAnimationFrame(runAnalysis);
    };
    if ("ResizeObserver" in window) {
        new ResizeObserver(resizeVisualization).observe(canvasContainer);
    } else {
        window.addEventListener("resize", resizeVisualization);
    }

    if (window.ToolShared && window.ToolShared.onThemeChange) window.ToolShared.onThemeChange(resizeVisualization);

    setMode("svd");
})();