(function() {
    "use strict";

    const MAX_SIZE = 6;
    const rowsASelect = document.getElementById("rows-a");
    const colsASelect = document.getElementById("cols-a");
    const rowsBSelect = document.getElementById("rows-b");
    const colsBSelect = document.getElementById("cols-b");
    const compatibilityMessage = document.getElementById("compatibility-message");
    const matrixATable = document.getElementById("matrix-a").querySelector("tbody");
    const matrixBTable = document.getElementById("matrix-b").querySelector("tbody");
    const resultTable = document.getElementById("matrix-result").querySelector("tbody");
    const matrixASize = document.getElementById("matrix-a-size");
    const matrixBSize = document.getElementById("matrix-b-size");
    const resultSize = document.getElementById("result-size");
    const dimensionEquation = document.getElementById("dimension-equation");
    const operationCount = document.getElementById("operation-count");
    const statusMessage = document.getElementById("status-message");
    const breakdownCard = document.getElementById("breakdown-card");
    const multiplicationInsight = document.getElementById("multiplication-insight");
    const multiplicationMetrics = document.getElementById("multiplication-metrics");
    const geometryCanvas = document.getElementById("matrix-geometry-canvas");
    const geometryContext = geometryCanvas.getContext("2d");
    const geometryMessage = document.getElementById("geometry-message");
    const stageButtons = document.querySelectorAll("[data-geometry-stage]");
    const presetButtons = document.querySelectorAll("[data-preset]");
    const playButton = document.getElementById("play-geometry");
    const playLabel = playButton.textContent;
    const workingPanel = document.getElementById("working");
    const workingList = document.getElementById("working-steps");
    const copyButton = document.getElementById("copy-result");
    let lastResult = null;
    let geometryStage = 0;
    let geometryTweenMatrix = null;
    let geometryAnimationFrame = 0;
    let lastProductPlot = null;

    const presets = {
        geometric: {
            dims: [2, 2, 2, 2],
            A: [
                [1, -0.65],
                [0.45, 1]
            ],
            B: [
                [1.4, 0.35],
                [0, 0.75]
            ]
        },
        standard: {
            dims: [2, 3, 3, 2],
            A: [
                [1, 2, 3],
                [4, 5, 6]
            ],
            B: [
                [7, 8],
                [9, 10],
                [11, 12]
            ]
        },
        transform: {
            dims: [2, 2, 2, 3],
            A: [
                [0, -1],
                [1, 0]
            ],
            B: [
                [1, 2, 3],
                [2, 1, -1]
            ]
        },
        identity: {
            dims: [3, 3, 3, 3],
            A: [
                [1, 0, 0],
                [0, 1, 0],
                [0, 0, 1]
            ],
            B: [
                [3, 1, 4],
                [1, 5, 9],
                [2, 6, 5]
            ]
        },
        wide: {
            dims: [1, 4, 4, 1],
            A: [
                [2, -1, 3, 4]
            ],
            B: [
                [5],
                [0],
                [-2],
                [1]
            ]
        }
    };

    function dims() {
        return {
            rowsA: Number(rowsASelect.value),
            colsA: Number(colsASelect.value),
            rowsB: Number(rowsBSelect.value),
            colsB: Number(colsBSelect.value)
        };
    }

    function fmt(value) {
        if (value !== 0 && Math.abs(value) < 1e-6) return Number(value.toPrecision(6)).toString();
        return Number(value.toFixed(6)).toString();
    }

    function setStatus(message, type = "info") {
        statusMessage.textContent = message;
        statusMessage.classList.toggle("is-error", type === "error");
        statusMessage.classList.toggle("is-success", type === "success");
    }

    function setTeaching(message, metrics) {
        multiplicationInsight.textContent = message;
        Array.from(multiplicationMetrics.children).forEach((node, index) => node.textContent = metrics[index] || "—");
    }

    function createInput(tableName, row, col) {
        const input = document.createElement("input");
        input.type = "text";
        input.inputMode = "decimal";
        input.autocomplete = "off";
        input.placeholder = `${tableName}${row + 1}${col + 1}`;
        input.setAttribute("aria-label", `Matrix ${tableName} row ${row + 1} column ${col + 1}`);
        input.dataset.row = String(row);
        input.dataset.col = String(col);
        input.addEventListener("input", () => {
            input.classList.remove("has-error");
            input.removeAttribute("aria-invalid");
            clearResult("Matrix edited. Multiply again to refresh the result.");
        });
        input.addEventListener("keydown", event => {
            if (event.key === "Enter") processMatrices();
        });
        input.addEventListener("paste", event => {
            const rows = window.MatrixInput.parseTable(event.clipboardData.getData("text"));
            if (!rows) return;
            event.preventDefault();
            if (rows.length > MAX_SIZE || rows[0].length > MAX_SIZE) {
                setStatus(`The pasted table is ${rows.length} × ${rows[0].length}. The largest size is ${MAX_SIZE} × ${MAX_SIZE}.`, "error");
                return;
            }
            const first = tableName === "A";
            (first ? rowsASelect : rowsBSelect).value = String(rows.length);
            (first ? colsASelect : colsBSelect).value = String(rows[0].length);
            updateActiveCells();
            writeMatrix(first ? matrixATable : matrixBTable, rows);
            if (dims().colsA === dims().rowsB) processMatrices();
        });
        return input;
    }

    function buildInputGrid(table, tableName) {
        table.innerHTML = "";
        for (let row = 0; row < MAX_SIZE; row++) {
            const tr = document.createElement("tr");
            for (let col = 0; col < MAX_SIZE; col++) {
                const td = document.createElement("td");
                td.appendChild(createInput(tableName, row, col));
                tr.appendChild(td);
            }
            table.appendChild(tr);
        }
    }

    function forEachInput(table, callback) {
        Array.from(table.querySelectorAll("input")).forEach(input => {
            callback(input, Number(input.dataset.row), Number(input.dataset.col));
        });
    }

    function updateActiveCells() {
        const {
            rowsA,
            colsA,
            rowsB,
            colsB
        } = dims();
        const compatible = colsA === rowsB;
        matrixASize.textContent = `${rowsA} row${rowsA === 1 ? "" : "s"} × ${colsA} column${colsA === 1 ? "" : "s"}`;
        matrixBSize.textContent = `${rowsB} row${rowsB === 1 ? "" : "s"} × ${colsB} column${colsB === 1 ? "" : "s"}`;
        resultSize.textContent = `${rowsA} row${rowsA === 1 ? "" : "s"} × ${colsB} column${colsB === 1 ? "" : "s"}`;
        dimensionEquation.textContent = compatible ? `A ${rowsA}×${colsA} · B ${rowsB}×${colsB} = C ${rowsA}×${colsB}` : `A ${rowsA}×${colsA} cannot multiply B ${rowsB}×${colsB}`;
        operationCount.textContent = compatible ? `${rowsA * colsA * colsB} scalar multiplications` : "Inner dimensions do not match";
        compatibilityMessage.textContent = compatible ? `A has ${colsA} column${colsA === 1 ? "" : "s"} and B has ${rowsB} row${rowsB === 1 ? "" : "s"}. The matrices are compatible.` : `A has ${colsA} column${colsA === 1 ? "" : "s"}, but B has ${rowsB} row${rowsB === 1 ? "" : "s"}. These must match.`;
        compatibilityMessage.classList.toggle("is-error", !compatible);
        document.getElementById("submit").disabled = !compatible;
        document.getElementById("swap").disabled = !compatible;

        matrixATable.style.setProperty("--cols", colsA);
        matrixBTable.style.setProperty("--cols", colsB);
        forEachInput(matrixATable, (input, row, col) => {
            const active = row < rowsA && col < colsA;
            input.disabled = !active;
            input.classList.toggle("is-inactive", !active);
            input.classList.remove("has-error");
            input.removeAttribute("aria-invalid");
            if (!active) input.value = "";
        });
        forEachInput(matrixBTable, (input, row, col) => {
            const active = row < rowsB && col < colsB;
            input.disabled = !active;
            input.classList.toggle("is-inactive", !active);
            input.classList.remove("has-error");
            input.removeAttribute("aria-invalid");
            if (!active) input.value = "";
        });

        clearResult(compatible ? "Dimensions changed. Multiply to calculate the product." : "Incompatible dimensions: A columns must equal B rows.");
    }

    function readMatrix(table, rows, cols, name) {
        const matrix = [];
        const errors = [];
        for (let row = 0; row < rows; row++) {
            const values = [];
            for (let col = 0; col < cols; col++) {
                const input = table.querySelector(`input[data-row="${row}"][data-col="${col}"]`);
                const raw = input.value.trim();
                const value = raw === "" ? 0 : window.MatrixInput.parseNumber(raw);
                if (!Number.isFinite(value)) {
                    input.classList.add("has-error");
                    input.setAttribute("aria-invalid", "true");
                    errors.push(`${name}${row + 1}${col + 1}`);
                }
                values.push(value);
            }
            matrix.push(values);
        }
        if (errors.length > 0) {
            throw new Error(`Enter numeric values for ${errors.slice(0, 4).join(", ")}${errors.length > 4 ? "..." : ""}.`);
        }
        return matrix;
    }

    function multiply(A, B) {
        return A.map(row => B[0].map((_, colIndex) =>
            row.reduce((sum, value, innerIndex) => sum + value * B[innerIndex][colIndex], 0)
        ));
    }

    function drawGeometricProduct() {
        const width = geometryCanvas.clientWidth;
        const height = geometryCanvas.clientHeight;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (geometryCanvas.width !== Math.round(width * dpr)) geometryCanvas.width = Math.round(width * dpr);
        if (geometryCanvas.height !== Math.round(height * dpr)) geometryCanvas.height = Math.round(height * dpr);
        geometryContext.setTransform(dpr, 0, 0, dpr, 0, 0);
        const ctx = geometryContext;
        const colors = window.ToolShared ? window.ToolShared.palette() : {};
        const surface = colors.canvas || "#ffffff";
        const border = colors.rule || "#dce1e8";
        const text = colors.ink || "#0e1218";
        const muted = colors.ink3 || "#5b6676";
        const accent = colors.gold || "#1f4fd1";
        const accentSoft = colors.goldSoft || "rgba(31, 79, 209, 0.1)";
        const gridLine = colors.grid || "rgba(14, 18, 24, 0.08)";
        const firstColor = colors.rose || "#c23b3b";
        const secondColor = colors.verdigris || "#0f6c4b";
        const displayFont = "'IBM Plex Sans', 'Helvetica Neue', Arial, sans-serif";
        const monoFont = "'IBM Plex Mono', ui-monospace, monospace";
        const sansFont = "'IBM Plex Sans', system-ui, sans-serif";
        // The page's root font size grows on large monitors, and the drawing follows it.
        const u = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = surface;
        ctx.fillRect(0, 0, width, height);
        if (!lastProductPlot?.available) {
            ctx.fillStyle = muted;
            ctx.font = `${14 * u}px ${sansFont}`;
            ctx.textAlign = "center";
            ctx.fillText("Multiply two 2 × 2 matrices to plot.", width / 2, height / 2, width - 12);
            return;
        }

        const {
            B,
            C
        } = lastProductPlot;
        const apply = (M, point) => [M[0][0] * point[0] + M[0][1] * point[1], M[1][0] * point[0] + M[1][1] * point[1]];
        const stages = [{
                title: "1. Input",
                matrix: [
                    [1, 0],
                    [0, 1]
                ],
                formula: "x",
                note: "unit square"
            },
            {
                title: "2. Apply B",
                matrix: B,
                formula: "Bx",
                note: "B acts first"
            },
            {
                title: "3. Apply A",
                matrix: C,
                formula: "A(Bx) = ABx",
                note: "the final product"
            }
        ];
        const panelGap = 36 * u;
        const singleStage = width < 820;
        const panelWidth = singleStage ? width : (width - panelGap * 2) / 3;
        const plotTop = 84 * u;
        const plotHeight = height - 166 * u;


        const shapePoints = [
            [0, 0],
            [1, 0],
            [0, 1],
            [1, 1]
        ];
        const determinant = M => M[0][0] * M[1][1] - M[0][1] * M[1][0];
        const drawArrow = (from, to, color, offset = 0) => {
            if (Math.hypot(to[0] - from[0], to[1] - from[1]) < 1) return;
            const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
            const normal = [-Math.sin(angle) * offset, Math.cos(angle) * offset];
            from = [from[0] + normal[0], from[1] + normal[1]];
            to = [to[0] + normal[0], to[1] + normal[1]];
            ctx.save();
            ctx.strokeStyle = color;
            ctx.fillStyle = color;
            ctx.lineWidth = 2.5;
            ctx.lineCap = "butt";
            ctx.lineJoin = "miter";
            ctx.beginPath();
            ctx.moveTo(...from);
            ctx.lineTo(...to);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(...to);
            ctx.lineTo(to[0] - 12 * Math.cos(angle - .42), to[1] - 12 * Math.sin(angle - .42));
            ctx.lineTo(to[0] - 12 * Math.cos(angle + .42), to[1] - 12 * Math.sin(angle + .42));
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        };
        stages.forEach((stage, index) => {
            if (singleStage && index !== geometryStage) return;
            const matrix = index === geometryStage && geometryTweenMatrix ? geometryTweenMatrix : stage.matrix;
            const left = singleStage ? 0 : index * (panelWidth + panelGap);
            const origin = [left + panelWidth / 2, plotTop + plotHeight / 2];


            const stageExtent = Math.max(.72, ...shapePoints.flatMap(point =>
                apply(matrix, point).map(Math.abs)
            )) * 1.24;
            const scale = Math.min((panelWidth - 42) / (2 * stageExtent), (plotHeight - 24) / (2 * stageExtent));
            const mapRaw = p => [origin[0] + p[0] * scale, origin[1] - p[1] * scale];
            const map = p => mapRaw(apply(matrix, p));
            ctx.fillStyle = index === geometryStage ? accentSoft : surface;
            ctx.strokeStyle = index === geometryStage ? accent : border;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.rect(left + .5, .5, panelWidth - 1, height - 1);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = text;
            ctx.font = `600 ${20 * u}px ${displayFont}`;
            ctx.textAlign = "center";
            ctx.fillText(stage.title, left + panelWidth / 2, 28 * u);
            ctx.fillStyle = index === geometryStage ? accent : text;
            ctx.font = `500 ${14 * u}px ${monoFont}`;
            ctx.fillText(stage.formula, left + panelWidth / 2, 52 * u);
            ctx.fillStyle = muted;
            ctx.font = `${13 * u}px ${sansFont}`;
            ctx.fillText(`${stage.note}, scaled to fit`, left + panelWidth / 2, 72 * u);
            ctx.save();
            ctx.beginPath();
            ctx.rect(left + 7, plotTop, panelWidth - 14, plotHeight);
            ctx.clip();
            for (let k = -6; k <= 6; k++) {
                let p1 = map([k, -6]),
                    p2 = map([k, 6]);
                ctx.strokeStyle = k === 0 ? secondColor : gridLine;
                ctx.globalAlpha = k === 0 ? .45 : 1;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(...p1);
                ctx.lineTo(...p2);
                ctx.stroke();
                p1 = map([-6, k]);
                p2 = map([6, k]);
                ctx.strokeStyle = k === 0 ? firstColor : gridLine;
                ctx.globalAlpha = k === 0 ? .45 : 1;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(...p1);
                ctx.lineTo(...p2);
                ctx.stroke();
            }
            ctx.globalAlpha = 1;
            const vertices = [
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 1]
            ].map(map);
            ctx.save();
            ctx.fillStyle = accent;
            ctx.strokeStyle = accent;
            ctx.lineWidth = 2;
            ctx.lineJoin = "miter";
            ctx.beginPath();
            ctx.moveTo(...vertices[0]);
            vertices.slice(1).forEach(p => ctx.lineTo(...p));
            ctx.closePath();
            ctx.globalAlpha = .16;
            ctx.fill();
            ctx.globalAlpha = 1;
            ctx.stroke();
            ctx.restore();
            vertices.forEach(p => {
                ctx.save();
                ctx.fillStyle = accent;
                ctx.strokeStyle = surface;
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.arc(p[0], p[1], 4, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.restore();
            });
            const firstEnd = map([1, 0]);
            const secondEnd = map([0, 1]);
            const cross = Math.abs((firstEnd[0] - origin[0]) * (secondEnd[1] - origin[1]) - (firstEnd[1] - origin[1]) * (secondEnd[0] - origin[0]));
            const nearlyOverlapping = cross < 900;
            drawArrow(origin, firstEnd, firstColor, nearlyOverlapping ? -5 : 0);
            drawArrow(origin, secondEnd, secondColor, nearlyOverlapping ? 5 : 0);
            ctx.restore();

            const det = determinant(matrix);
            const first = apply(matrix, [1, 0]);
            const second = apply(matrix, [0, 1]);
            const prefix = index === 0 ? "" : index === 1 ? "B" : "AB";
            ctx.font = `500 ${13 * u}px ${monoFont}`;
            ctx.textAlign = "center";
            ctx.fillStyle = firstColor;
            ctx.fillText(`${prefix}e₁ = (${fmt(first[0])}, ${fmt(first[1])})`, left + panelWidth / 2, height - 58 * u, panelWidth - 14);
            ctx.fillStyle = secondColor;
            ctx.fillText(`${prefix}e₂ = (${fmt(second[0])}, ${fmt(second[1])})`, left + panelWidth / 2, height - 38 * u, panelWidth - 14);
            ctx.fillStyle = Math.abs(det) < 1e-8 ? accent : muted;
            ctx.font = `${13 * u}px ${sansFont}`;
            const area = det === 0 ? "The square collapses (area = 0)" : `Area = |det| = ${fmt(Math.abs(det))}`;
            ctx.fillText(area, left + panelWidth / 2, height - 16 * u, panelWidth - 14);
            if (!singleStage && index < 2) {
                const middle = plotTop + plotHeight / 2;
                drawArrow([left + panelWidth + 7 * u, middle], [left + panelWidth + panelGap - 7 * u, middle], accent);
            }
        });
    }

    function setProductPlot(A, B, C) {
        const available = Boolean(A && A.length === 2 && A[0].length === 2 && B.length === 2 && B[0].length === 2);
        lastProductPlot = A ? {
            B,
            C,
            available
        } : null;
        geometryCanvas.parentElement.classList.toggle("is-unavailable", !available);
        geometryCanvas.dataset.available = String(available);
        if (available) {
            geometryCanvas.dataset.product = JSON.stringify(C);
        } else {
            delete geometryCanvas.dataset.product;
            delete geometryCanvas.dataset.stage;
            geometryMessage.textContent = lastProductPlot ?
                "This product is valid, but its input and output spaces cannot all be drawn on one 2D plane." :
                "Choose the 2D geometry preset or multiply two 2 × 2 matrices.";
        }
        stageButtons.forEach(button => button.disabled = !available);
        setGeometryStage(0);
    }

    function renderResult(result, A, B) {
        resultTable.innerHTML = "";
        result.forEach((row, rowIndex) => {
            const tr = document.createElement("tr");
            row.forEach((value, colIndex) => {
                const td = document.createElement("td");
                const cell = document.createElement("button");
                cell.className = "result-cell";
                cell.type = "button";
                cell.textContent = fmt(value);
                cell.setAttribute("aria-label", `Result row ${rowIndex + 1} column ${colIndex + 1}, ${fmt(value)}. Show calculation`);
                cell.addEventListener("click", () => showBreakdown(rowIndex, colIndex, A, B, result));
                cell.addEventListener("keydown", event => {
                    const offset = {
                        ArrowUp: [-1, 0],
                        ArrowDown: [1, 0],
                        ArrowLeft: [0, -1],
                        ArrowRight: [0, 1]
                    } [event.key];
                    if (!offset) return;
                    event.preventDefault();
                    const next = resultTable.rows[rowIndex + offset[0]]?.cells[colIndex + offset[1]]?.querySelector(".result-cell");
                    next?.focus();
                    next?.click();
                });
                td.appendChild(cell);
                tr.appendChild(td);
            });
            resultTable.appendChild(tr);
        });
        showBreakdown(0, 0, A, B, result);
        workingList.replaceChildren(...result.flatMap((row, r) => row.map((value, c) => {
            const item = document.createElement("li"),
                name = document.createElement("b");
            name.textContent = `C${r + 1}${c + 1}`;
            item.append(name, `${dotProduct(A, B, r, c)} = ${fmt(value)}`);
            return item;
        })));
        workingPanel.hidden = false;
        copyButton.hidden = false;
        lastResult = result;
        setProductPlot(A, B, result);
    }

    function dotProduct(A, B, row, col) {
        const factor = value => value < 0 ? `(${fmt(value)})` : fmt(value);
        return A[row].map((value, index) => `${factor(value)} × ${factor(B[index][col])}`).join(" + ");
    }

    function showBreakdown(row, col, A, B, result) {
        const selected = resultTable.rows[row].cells[col].querySelector(".result-cell");
        resultTable.querySelectorAll(".result-cell").forEach(cell => {
            cell.classList.toggle("is-highlighted", cell === selected);
            cell.setAttribute("aria-pressed", String(cell === selected));
        });
        forEachInput(matrixATable, input => input.classList.remove("is-contributor"));
        forEachInput(matrixBTable, input => input.classList.remove("is-contributor"));

        A[row].forEach((_, innerIndex) => {
            matrixATable
                .querySelector(`input[data-row="${row}"][data-col="${innerIndex}"]`)
                ?.classList.add("is-contributor");
            matrixBTable
                .querySelector(`input[data-row="${innerIndex}"][data-col="${col}"]`)
                ?.classList.add("is-contributor");
        });

        const expression = dotProduct(A, B, row, col);
        breakdownCard.innerHTML = `
            <strong>C${row + 1}${col + 1} = row ${row + 1} of A dot column ${col + 1} of B</strong>
            <span>${expression} = ${fmt(result[row][col])}</span>
        `;
    }

    function clearResult(message = "Ready.") {
        resultTable.innerHTML = "";
        workingPanel.hidden = true;
        copyButton.hidden = true;
        forEachInput(matrixATable, input => input.classList.remove("is-contributor"));
        forEachInput(matrixBTable, input => input.classList.remove("is-contributor"));
        breakdownCard.innerHTML = "<strong>Dot product preview</strong><span>Run multiplication to see how a result cell is formed.</span>";
        setStatus(message);
        presetButtons.forEach(button => button.setAttribute("aria-pressed", "false"));
        setTeaching("Each output cell pairs one row of A with one column of B. Multiply to inspect a dot product.", ["Output shape: —", "Dot products: —", "Terms per cell: —", "Scalar operations: —"]);
        setProductPlot();
    }

    function processMatrices() {
        try {
            forEachInput(matrixATable, input => input.classList.remove("has-error"));
            forEachInput(matrixBTable, input => input.classList.remove("has-error"));
            const {
                rowsA,
                colsA,
                rowsB,
                colsB
            } = dims();
            if (colsA !== rowsB) throw new Error(`Cannot multiply: A has ${colsA} columns while B has ${rowsB} rows.`);
            const A = readMatrix(matrixATable, rowsA, colsA, "A");
            const B = readMatrix(matrixBTable, rowsB, colsB, "B");
            const result = multiply(A, B);
            if (result.some(row => row.some(value => !Number.isFinite(value)))) {
                throw new Error("The product is too large to represent. Try smaller values.");
            }
            renderResult(result, A, B);
            const scalarMultiplications = rowsA * colsA * colsB;
            setTeaching(`The ${rowsA} by ${colsB} product contains ${rowsA * colsB} dot products. Select any result cell to see its calculation.`, [`Output shape: ${rowsA} × ${colsB}`, `Dot products: ${rowsA * colsB}`, `Terms per cell: ${colsA}`, `Scalar operations: ${scalarMultiplications} multiply, ${rowsA * colsB * Math.max(0, colsA - 1)} add`]);
            setStatus("Multiplication complete. Select a result or use the arrow keys to inspect it.", "success");
            return true;
        } catch (error) {
            clearResult(error.message);
            setStatus(error.message, "error");
            document.querySelector(".matrix input.has-error")?.focus();
            return false;
        }
    }

    function writeMatrix(table, values) {
        forEachInput(table, input => {
            const row = Number(input.dataset.row);
            const col = Number(input.dataset.col);
            input.value = values[row]?.[col] ?? "";
            input.classList.remove("has-error");
            input.removeAttribute("aria-invalid");
        });
    }

    function applyPreset(name) {
        const preset = presets[name];
        rowsASelect.value = String(preset.dims[0]);
        colsASelect.value = String(preset.dims[1]);
        rowsBSelect.value = String(preset.dims[2]);
        colsBSelect.value = String(preset.dims[3]);
        updateActiveCells();
        writeMatrix(matrixATable, preset.A);
        writeMatrix(matrixBTable, preset.B);
        processMatrices();
        presetButtons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.preset === name)));
    }

    function selectStage(stage) {
        geometryStage = stage;
        if (lastProductPlot?.available) {
            geometryCanvas.dataset.stage = String(stage);
            geometryMessage.textContent = [
                "The blue unit square has area 1.",
                "B acts first. Its columns show where the two basis vectors land.",
                "A acts on Bx. The result is the single transformation C = AB."
            ][stage];
        }
        stageButtons.forEach(button => {
            const active = !button.disabled && Number(button.dataset.geometryStage) === stage;
            button.classList.toggle("is-active", active);
            button.setAttribute("aria-pressed", String(active));
        });
    }

    function setGeometryStage(stage) {
        cancelAnimationFrame(geometryAnimationFrame);
        geometryTweenMatrix = null;
        playButton.disabled = !lastProductPlot?.available;
        playButton.textContent = playLabel;
        selectStage(stage);
        drawGeometricProduct();
    }

    function animateGeometry() {
        if (!lastProductPlot?.available) return;
        cancelAnimationFrame(geometryAnimationFrame);
        playButton.disabled = true;
        playButton.textContent = "Animating…";
        const identity = [
            [1, 0],
            [0, 1]
        ];
        const stages = [identity, lastProductPlot.B, lastProductPlot.C];
        let transition = 0;
        let started = performance.now();
        const duration = 2600;
        const frame = now => {
            const raw = Math.max(0, Math.min(1, (now - started) / duration));
            const t = raw * raw * (3 - 2 * raw);
            if (geometryStage !== transition + 1) selectStage(transition + 1);
            geometryTweenMatrix = stages[transition].map((row, r) => row.map((value, c) => value + (stages[transition + 1][r][c] - value) * t));
            drawGeometricProduct();
            if (raw < 1) geometryAnimationFrame = requestAnimationFrame(frame);
            else if (transition === 0) {
                transition = 1;
                started = now + 900;
                geometryAnimationFrame = requestAnimationFrame(frame);
            } else {
                setGeometryStage(2);
                playButton.textContent = "Replay I → B → AB";
            }
        };
        geometryAnimationFrame = requestAnimationFrame(frame);
    }

    function clearAll() {
        writeMatrix(matrixATable, []);
        writeMatrix(matrixBTable, []);
        clearResult("Cleared. Empty active cells count as zero.");
    }

    function transposeProduct() {
        const {
            rowsA,
            colsA,
            rowsB,
            colsB
        } = dims();
        if (colsA !== rowsB) throw new Error("Transpose operation requires a valid A × B product first.");
        const A = readMatrix(matrixATable, rowsA, colsA, "A");
        const B = readMatrix(matrixBTable, rowsB, colsB, "B");
        rowsASelect.value = String(colsB);
        colsASelect.value = String(rowsB);
        rowsBSelect.value = String(colsA);
        colsBSelect.value = String(rowsA);
        updateActiveCells();
        writeMatrix(matrixATable, B[0].map((_, col) => B.map(row => row[col])));
        writeMatrix(matrixBTable, A[0].map((_, col) => A.map(row => row[col])));
        if (processMatrices()) setStatus("Swapped and transposed the inputs to calculate (A × B)ᵀ.", "success");
    }

    buildInputGrid(matrixATable, "A");
    buildInputGrid(matrixBTable, "B");

    [rowsASelect, colsASelect, rowsBSelect, colsBSelect].forEach(select => {
        select.addEventListener("change", updateActiveCells);
    });

    document.getElementById("submit").addEventListener("click", processMatrices);
    copyButton.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(lastResult.map(row => row.map(fmt).join("\t")).join("\n"));
            setStatus("Result copied. It pastes into a spreadsheet or back into this page.", "success");
        } catch {
            setStatus("Your browser blocked copying. Select the values instead.", "error");
        }
    });
    document.getElementById("reset").addEventListener("click", clearAll);
    document.getElementById("swap").addEventListener("click", () => {
        try {
            transposeProduct();
        } catch (error) {
            setStatus(error.message, "error");
        }
    });
    presetButtons.forEach(button => {
        button.addEventListener("click", () => applyPreset(button.dataset.preset));
    });
    stageButtons.forEach(button =>
        button.addEventListener("click", () => setGeometryStage(Number(button.dataset.geometryStage)))
    );
    playButton.addEventListener("click", animateGeometry);

    window.addEventListener("resize", drawGeometricProduct);
    if (window.ToolShared && window.ToolShared.onThemeChange) window.ToolShared.onThemeChange(drawGeometricProduct);

    applyPreset("geometric");
})();