(function() {
    "use strict";

    const matrixTable = document.getElementById("matrix-input");
    const sizeSelect = document.getElementById("matrix-size");
    const sizeLabel = document.getElementById("matrix-size-label");
    const methodStatus = document.getElementById("method-status");
    const inputStatus = document.getElementById("input-status");
    const resultSummary = document.getElementById("result-summary");
    const resultCards = document.getElementById("result-cards");
    const clearButton = document.getElementById("clear");
    const exactButton = document.getElementById("calculate-analytical");
    const powerButton = document.getElementById("calculate-power");
    const eigenInsight = document.getElementById("eigen-insight");
    const eigenMetrics = document.getElementById("eigen-metrics");
    const transformationCanvas = document.getElementById("transformation-canvas");
    const transformationContext = transformationCanvas.getContext("2d");
    const vectorInputs = Array.from(document.querySelectorAll("#plot-vector-inputs input"));
    const transformEquation = document.getElementById("transform-equation");
    const projectionNote = document.getElementById("projection-note");
    const plotMode = document.getElementById("plot-mode");
    const plotEigenpair = document.getElementById("plot-eigenpair");
    const eigenpairControl = document.getElementById("eigenpair-control");
    const vectorControl = document.getElementById("vector-control");
    const transformDescription = document.getElementById("transform-description");
    const plotMatrix = document.getElementById("plot-matrix");
    const vectorReadout = document.getElementById("vector-readout");
    let plottedEigenpairs = [];

    const exactValuesOutput = document.getElementById("output-eigenvalues-analytical");
    const exactVectorsOutput = document.getElementById("output-eigenvectors-analytical");
    const powerValueOutput = document.getElementById("output-eigenvalue-power");
    const powerVectorOutput = document.getElementById("output-eigenvector-power");

    const inputs = Array.from(matrixTable.querySelectorAll("input"));
    const grid = Array.from({
        length: 4
    }, (_, row) => inputs.slice(row * 4, row * 4 + 4));

    const presets = {
        diagonal: {
            size: 3,
            matrix: [
                [4, 0, 0],
                [0, 2, 0],
                [0, 0, -1]
            ]
        },
        symmetric: {
            size: 3,
            matrix: [
                [4, 1, 1],
                [1, 3, 0],
                [1, 0, 2]
            ]
        },
        rotation: {
            size: 2,
            matrix: [
                [0, -1],
                [1, 0]
            ]
        },
        spiral: {
            size: 4,
            matrix: [
                [0.9, -0.4, 0, 0],
                [0.4, 0.9, 0, 0],
                [0, 0, 2, 1],
                [0, 0, 1, 2]
            ]
        },
        markov: {
            size: 3,
            matrix: [
                [0.8, 0.2, 0.1],
                [0.1, 0.7, 0.3],
                [0.1, 0.1, 0.6]
            ]
        }
    };

    function selectedSize() {
        return Number(sizeSelect.value);
    }

    function formatNumber(value) {
        if (!Number.isFinite(value)) return "NaN";
        if (value && Math.abs(value) < 1e-6) return Number(value.toPrecision(5)).toString();
        return Number(value.toFixed(6)).toString();
    }

    function formatVector(vector) {
        return `[${vector.map(formatNumber).join(", ")}]`;
    }

    function setStatus(message, type = "info") {
        inputStatus.textContent = message;
        inputStatus.classList.toggle("is-error", type === "error");
        inputStatus.classList.toggle("is-success", type === "success");
    }

    function setTeaching(message, metrics) {
        eigenInsight.textContent = message;
        Array.from(eigenMetrics.children).forEach((node, index) => node.textContent = metrics[index] || "—");
    }

    function setEmptyState(title, detail) {
        resultCards.innerHTML = "";
        const card = document.createElement("article");
        card.className = "empty-state";
        card.innerHTML = `<strong></strong><span></span>`;
        card.querySelector("strong").textContent = title;
        card.querySelector("span").textContent = detail;
        resultCards.appendChild(card);
        resultSummary.textContent = detail;
    }

    function clearOutputs() {
        exactValuesOutput.value = "";
        exactVectorsOutput.value = "";
        powerValueOutput.value = "";
        powerVectorOutput.value = "";
        setPlottedEigenpairs([], []);
        document.getElementById("working-steps").parentElement.hidden = true;
        setTeaching("Run a method to find directions that the matrix preserves.", ["Method: not run", "Real eigenpairs: —", "Dominant value: —", "Convergence: —"]);
    }

    function updateSizeUI() {
        const size = selectedSize();
        sizeLabel.textContent = `${size}x${size} matrix`;
        methodStatus.textContent = "Finds every real and complex eigenvalue.";

        grid.forEach((row, rowIndex) => {
            row.forEach((input, columnIndex) => {
                const active = rowIndex < size && columnIndex < size;
                input.classList.toggle("is-inactive", !active);
                input.disabled = !active;
                input.setAttribute("aria-disabled", String(!active));
                input.classList.remove("has-error");
                input.removeAttribute("aria-invalid");
            });
        });
        vectorInputs.forEach((input, index) => {
            const active = index < size;
            input.classList.toggle("is-inactive", !active);
            input.disabled = !active || plotMode.value === "eigenvector";
        });
        projectionNote.textContent = size === 2 ? "2D transformation" : `Coordinates x and y of ${size}D`;
    }

    function readMatrixQuietly() {
        const size = selectedSize();
        const matrix = [];
        for (let row = 0; row < size; row++) {
            const values = [];
            for (let column = 0; column < size; column++) {
                const raw = grid[row][column].value.trim();
                const value = window.MatrixInput.parseNumber(raw);
                if (raw === "" || !Number.isFinite(value)) return null;
                values.push(value);
            }
            matrix.push(values);
        }
        return matrix;
    }

    function readPlotVector() {
        return vectorInputs.slice(0, selectedSize()).map(input => {
            const value = Number(input.value);
            return Number.isFinite(value) ? value : 0;
        });
    }

    function setPlottedEigenpairs(values, vectors) {
        plottedEigenpairs = values.map((value, index) => ({
            value,
            vector: vectors[index]
        }));
        plotEigenpair.innerHTML = "";
        plotMode.querySelector('[value="eigenvector"]').disabled = !plottedEigenpairs.length;
        plottedEigenpairs.forEach((pair, index) => {
            const option = document.createElement("option");
            option.value = String(index);
            option.textContent = `λ${index + 1} = ${formatNumber(pair.value)}`;
            plotEigenpair.appendChild(option);
        });
        if (plottedEigenpairs.length) plotMode.value = "eigenvector";
        else if (plotMode.value === "eigenvector") plotMode.value = "arbitrary";
        syncPlotControls();
    }

    function syncPlotControls() {
        const mode = plotMode.value;
        const pair = plottedEigenpairs[Number(plotEigenpair.value) || 0];
        eigenpairControl.hidden = mode !== "eigenvector";
        vectorControl.hidden = mode !== "arbitrary";
        vectorInputs.forEach(input => input.disabled = mode === "eigenvector" || input.classList.contains("is-inactive"));
        document.querySelectorAll(".basis-legend").forEach(item => item.hidden = mode !== "basis");
        document.querySelectorAll(".vector-legend").forEach(item => item.hidden = mode === "basis");
        if (mode === "eigenvector" && pair) {
            pair.vector.forEach((value, index) => {
                vectorInputs[index].value = formatNumber(value);
            });
            transformDescription.textContent = "Both v and Av lie on the dashed line. A negative eigenvalue reverses the direction.";
        } else if (mode === "basis") {
            transformDescription.textContent = "The first two matrix columns show where the coordinate basis vectors move.";
        } else if (!Math.hypot(...readPlotVector().slice(0, 2))) {
            // Left over from an eigenvector along another axis: nothing would show.
            ["1", "0.5"].forEach((value, index) => { vectorInputs[index].value = value; });
        }
        drawTransformation();
    }

    /* Turning v by hand shows what an eigenvector is: the moment when Av falls in line with it. */
    function describeOwnVector(v, result) {
        const lengths = Math.hypot(...v) * Math.hypot(...result);
        const aligned = lengths > 0 && Math.abs(v.reduce((sum, value, i) => sum + value * result[i], 0)) / lengths > Math.cos(1.5 * Math.PI / 180);
        transformDescription.textContent = aligned ?
            "Av is in line with v, so this is an eigenvector." :
            "Drag the tip of v. Where Av falls in line with it, v is an eigenvector.";
    }

    let plotView = null;
    let dragging = false;

    function connectDragging() {
        const point = event => {
            const box = transformationCanvas.getBoundingClientRect();
            return [event.clientX - box.left, event.clientY - box.top];
        };
        const onTip = event => {
            if (!plotView || !plotView.tip) return false;
            const [x, y] = point(event);
            return Math.hypot(x - plotView.tip[0], y - plotView.tip[1]) < (event.pointerType === "mouse" ? 16 : 30);
        };
        transformationCanvas.addEventListener("touchstart", event => {
            const touch = event.touches[0];
            if (event.touches.length === 1 && onTip({ clientX: touch.clientX, clientY: touch.clientY })) event.preventDefault();
        }, { passive: false });
        transformationCanvas.addEventListener("pointerdown", event => {
            if (!onTip(event)) return;
            if (plotMode.value === "eigenvector") {
                if (plotView.plane[1] !== 1) return;
                plotMode.value = "arbitrary";
                syncPlotControls();
            }
            dragging = true;
            transformationCanvas.setPointerCapture(event.pointerId);
        });
        transformationCanvas.addEventListener("pointermove", event => {
            if (!dragging) {
                transformationCanvas.style.cursor = onTip(event) && plotView.plane[1] === 1 ? "grab" : "";
                return;
            }
            const [x, y] = point(event);
            const { originX, originY, scale } = plotView;
            const limit = plotView.extent;
            const read = value => String(Math.round(Math.max(-limit, Math.min(limit, value)) * 100) / 100);
            vectorInputs[0].value = read((x - originX) / scale);
            vectorInputs[1].value = read((originY - y) / scale);
            drawTransformation();
        });
        const drop = () => {
            if (!dragging) return;
            dragging = false;
            drawTransformation();
        };
        transformationCanvas.addEventListener("pointerup", drop);
        transformationCanvas.addEventListener("pointercancel", drop);
    }

    function plotPalette() {
        const colors = window.ToolShared ? window.ToolShared.palette() : {};
        return {
            canvas: colors.canvas || "#ffffff",
            grid: colors.ruleStrong || "#9aa6b5",
            text: colors.ink3 || "#5b6676",
            vector: colors.gold || "#1f4fd1",
            result: colors.verdigris || "#0f6c4b",
            basisOne: colors.moon || "#6d4fd0",
            basisTwo: colors.ember || "#9c4c08"
        };
    }

    // The page's root font size grows on large monitors, and canvas text follows it.
    const textScale = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;

    function drawArrow(ctx, originX, originY, endX, endY, color, label, width = 3, options = {}) {
        const angle = Math.atan2(endY - originY, endX - originX);
        const length = Math.hypot(endX - originX, endY - originY);
        if (length < 1) return;
        const head = Math.max(10, Math.min(15, length * .16));
        ctx.save();
        const offset = options.offset || 0;
        const offsetX = -Math.sin(angle) * offset;
        const offsetY = Math.cos(angle) * offset;
        originX += offsetX;
        originY += offsetY;
        endX += offsetX;
        endY += offsetY;
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = "butt";
        ctx.lineJoin = "miter";
        if (options.dashed) ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(originX, originY);
        ctx.lineTo(endX, endY);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(endX, endY);
        ctx.lineTo(endX - head * Math.cos(angle - Math.PI / 6), endY - head * Math.sin(angle - Math.PI / 6));
        ctx.lineTo(endX - head * Math.cos(angle + Math.PI / 6), endY - head * Math.sin(angle + Math.PI / 6));
        ctx.closePath();
        ctx.fill();
        ctx.setLineDash([]);
        ctx.font = `500 ${14 * textScale()}px 'IBM Plex Mono', ui-monospace, monospace`;
        // The label stands past the tip, or beside it when another arrow runs on in the same direction.
        const side = options.labelOffset || 0;
        const beyond = Math.abs(side) > 9 ? 0 : 9 + ctx.measureText(label).width / 2;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const labelX = endX + beyond * Math.cos(angle) - Math.sin(angle) * side;
        const labelY = endY + beyond * Math.sin(angle) + Math.cos(angle) * side;
        ctx.lineJoin = "round";
        ctx.lineWidth = 4;
        ctx.strokeStyle = plotPalette().canvas;
        ctx.strokeText(label, labelX, labelY);
        ctx.fillText(label, labelX, labelY);
        ctx.restore();
    }

    function nicePlotExtent(value) {
        const padded = Math.max(1.2, value * 1.2);
        const magnitude = 10 ** Math.floor(Math.log10(padded));
        return [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(step => step * magnitude >= padded * (1 - 1e-9)) * magnitude;
    }

    /* A round distance between grid lines, about five to each side. */
    function niceTick(extent) {
        const raw = extent / 6;
        const magnitude = 10 ** Math.floor(Math.log10(raw));
        return [1, 2, 2.5, 5, 10].find(step => step * magnitude >= raw * (1 - 1e-9)) * magnitude;
    }

    function matrixPlotExtent(matrix, mode, vector) {
        const drawn = mode === "basis" ? [
            [1, 0],
            [0, 1],
            [matrix[0][0], matrix[1]?.[0] || 0],
            [matrix[0][1] || 0, matrix[1]?.[1] || 0]
        ] : [vector, multiplyMatrixVector(matrix, vector)].map(item => item.slice(0, 2));
        return nicePlotExtent(Math.max(...drawn.flat().map(value => Math.abs(value) || 0)));
    }

    function drawTransformation() {
        const matrix = readMatrixQuietly();
        const mode = plotMode.value;
        const pair = plottedEigenpairs[Number(plotEigenpair.value) || 0];
        const vector = mode === "eigenvector" && pair ? pair.vector.slice() : readPlotVector();
        const wrap = transformationCanvas.parentElement;
        const cssWidth = Math.max(240, wrap.clientWidth);
        const cssHeight = Math.max(280, parseFloat(getComputedStyle(transformationCanvas).height) || 370);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        transformationCanvas.width = Math.round(cssWidth * dpr);
        transformationCanvas.height = Math.round(cssHeight * dpr);
        transformationCanvas.style.width = `${cssWidth}px`;
        transformationCanvas.style.height = `${cssHeight}px`;
        transformationContext.setTransform(dpr, 0, 0, dpr, 0, 0);

        const ctx = transformationContext;
        const width = cssWidth;
        const height = cssHeight;
        const colors = plotPalette();
        const surface = colors.canvas;
        const gridColor = colors.grid;
        const textColor = colors.text;
        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = surface;
        ctx.fillRect(0, 0, width, height);

        if (!matrix) {
            delete transformationCanvas.dataset.vector;
            delete transformationCanvas.dataset.result;
            ctx.fillStyle = textColor;
            ctx.font = "14px 'IBM Plex Sans', system-ui, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText("Enter a complete numeric matrix to draw the transformation.", width / 2, height / 2);
            transformEquation.textContent = "Enter a valid matrix to plot Av.";
            plotMatrix.textContent = "A = —";
            vectorReadout.innerHTML = "<span><strong>v</strong> = —</span><span><strong>Av</strong> = —</span>";
            return;
        }

        plotMatrix.textContent = `A = [${matrix.map(row => `[${row.map(formatNumber).join(", ")}]`).join(", ")}]`;

        const result = multiplyMatrixVector(matrix, vector);
        const lambdaReadout = mode === "eigenvector" && pair ? `<span><strong>λ</strong> = ${formatNumber(pair.value)}</span>` : "";
        vectorReadout.innerHTML = `<span><strong>v</strong> = ${formatVector(vector)}</span><span><strong>Av</strong> = ${formatVector(result)}</span>${lambdaReadout}`;
        const basis1 = [matrix[0][0], matrix[1]?.[0] || 0];
        const basis2 = [matrix[0][1] || 0, matrix[1]?.[1] || 0];
        const plane = mode === "eigenvector" ? window.EigenMath.viewPlane(vector) : [0, 1];
        const [across, up] = plane.map(index => "xyzw"[index]);
        const projectedVector = plane.map(index => vector[index] || 0);
        const projectedResult = plane.map(index => result[index] || 0);
        if (matrix.length > 2) projectionNote.textContent = `Coordinates ${across} and ${up} of ${matrix.length}D`;

        const projectedLength = Math.hypot(...projectedVector);
        const displayBoost = mode === "eigenvector" && projectedLength > 1e-10 ? 1 / projectedLength : 1;
        const displayVector = projectedVector.map(value => value * displayBoost);
        const displayResult = projectedResult.map(value => value * displayBoost);
        // The scale stays put while v is being dragged.
        const extent = dragging ? plotView.extent : mode === "eigenvector" ?
            nicePlotExtent(Math.max(...displayVector.concat(displayResult).map(value => Math.abs(value)))) :
            matrixPlotExtent(matrix, mode, vector);
        const scale = Math.min((width - 30) / (2 * extent), (height - 30) / (2 * extent));
        const originX = width / 2;
        const originY = height / 2;
        const map = ([x, y]) => [originX + x * scale, originY - y * scale];
        plotView = { originX, originY, scale, extent, plane, tip: mode === "basis" ? null : map(displayVector) };
        if (mode === "arbitrary") describeOwnVector(vector, result);

        const tick = niceTick(extent);
        const step = tick * scale;
        const text = textScale();
        ctx.lineWidth = 1;
        ctx.fillStyle = textColor;
        ctx.font = `${12 * text}px 'IBM Plex Mono', ui-monospace, monospace`;
        // Lines cover the whole plot; labels skip ticks where they would touch.
        const everyColumn = Math.ceil((ctx.measureText(formatNumber(-4 * tick)).width + 8) / step);
        const everyRow = Math.ceil(18 * text / step);
        const gridLine = (axis, x1, y1, x2, y2) => {
            ctx.strokeStyle = axis ? textColor : gridColor;
            ctx.globalAlpha = axis ? .7 : .3;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
            ctx.globalAlpha = 1;
        };
        const columns = Math.floor(originX / step);
        for (let i = -columns; i <= columns; i++) gridLine(i === 0, originX + i * step, 0, originX + i * step, height);
        const rows = Math.floor(originY / step);
        for (let i = -rows; i <= rows; i++) gridLine(i === 0, 0, originY - i * step, width, originY - i * step);
        ctx.textAlign = "center";
        for (let i = -columns; i <= columns; i++) {
            const px = originX + i * step;
            if (i !== 0 && i % everyColumn === 0 && px > 20 && px < width - 34) ctx.fillText(formatNumber(i * tick), px, originY + 16 * text);
        }
        ctx.textAlign = "right";
        for (let i = -rows; i <= rows; i++) {
            const py = originY - i * step;
            if (i !== 0 && i % everyRow === 0 && py > 24 * text && py < height - 8) ctx.fillText(formatNumber(i * tick), originX - 7, py + 4 * text);
        }
        ctx.font = `italic ${15 * text}px 'IBM Plex Sans', 'Helvetica Neue', Arial, sans-serif`;
        ctx.fillText(across, width - 8, originY - 8);
        ctx.textAlign = "left";
        ctx.fillText(up, originX + 8, 14 * text);

        const basisColor = colors.basisOne;
        const basisTwoColor = colors.basisTwo;
        const vectorColor = colors.vector;
        const resultColor = colors.result;
        if (mode === "basis") {
            [
                [1, 0],
                [0, 1]
            ].forEach((basis, index) => {
                const [endX, endY] = map(basis);
                drawArrow(ctx, originX, originY, endX, endY, textColor, `e${index + 1}`, 2, {
                    dashed: true,
                    labelOffset: index === 0 ? 5 : -5
                });
            });
            [basis1, basis2].forEach((basis, index) => {
                const [endX, endY] = map(basis);
                drawArrow(ctx, originX, originY, endX, endY, index === 0 ? basisColor : basisTwoColor, `Ae${index + 1}`, 4);
            });
        }
        ctx.globalAlpha = 1;
        const [vectorX, vectorY] = map(displayVector);
        const [resultX, resultY] = map(displayResult);
        if (mode === "eigenvector" && pair && projectedLength > 1e-10) {
            const dx = vectorX - originX;
            const dy = vectorY - originY;
            const length = Math.hypot(dx, dy) || 1;
            ctx.save();
            ctx.strokeStyle = textColor;
            ctx.globalAlpha = .7;
            ctx.lineWidth = 1;
            ctx.setLineDash([7, 6]);
            ctx.beginPath();
            ctx.moveTo(originX - dx / length * width, originY - dy / length * width);
            ctx.lineTo(originX + dx / length * width, originY + dy / length * width);
            ctx.stroke();
            ctx.restore();
        }
        if (mode !== "basis") {
            const collinearOffset = mode === "eigenvector" ? 4 : 0;
            drawArrow(ctx, originX, originY, resultX, resultY, resultColor, "Av", 4, {
                offset: collinearOffset,
                labelOffset: collinearOffset
            });
            drawArrow(ctx, originX, originY, vectorX, vectorY, vectorColor, "v", 3, {
                dashed: mode === "eigenvector",
                offset: -collinearOffset,
                labelOffset: mode === "eigenvector" ? -18 : 0
            });
        }

        const projectionWarning = selectedSize() > 2 ? ` Plot shows the ${across}-${up} projection only.` : "";
        transformEquation.textContent = mode === "basis" ?
            `Ae₁ = ${formatVector(matrix.map(row => row[0]))}; Ae₂ = ${formatVector(matrix.map(row => row[1]))}.${projectionWarning}` :
            mode === "eigenvector" && pair ?
            `Av = ${formatNumber(pair.value)}v; λ = ${formatNumber(pair.value)}.${projectionWarning}` :
            `A ${formatVector(vector)} = ${formatVector(result)}.${projectionWarning}`;
        transformationCanvas.dataset.vector = JSON.stringify(vector);
        transformationCanvas.dataset.result = JSON.stringify(result);
    }

    function readMatrix() {
        const size = selectedSize();
        const matrix = [];
        const errors = [];

        grid.forEach(row => row.forEach(input => input.classList.remove("has-error")));

        for (let row = 0; row < size; row++) {
            const values = [];
            for (let column = 0; column < size; column++) {
                const input = grid[row][column];
                const raw = input.value.trim();
                const value = window.MatrixInput.parseNumber(raw);
                if (raw === "" || !Number.isFinite(value)) {
                    input.classList.add("has-error");
                    input.setAttribute("aria-invalid", "true");
                    errors.push(`a${row + 1}${column + 1}`);
                }
                values.push(value);
            }
            matrix.push(values);
        }

        if (errors.length > 0) {
            return {
                matrix: null,
                error: `Fill numeric values for ${errors.slice(0, 4).join(", ")}${errors.length > 4 ? "..." : ""}.`
            };
        }



        const scale = Math.max(...matrix.flat().map(Math.abs)) || 1;
        return {
            matrix: matrix.map(row => row.map(value => value / scale)),
            scale
        };
    }

    function writeMatrix(matrix) {
        const size = matrix.length;
        sizeSelect.value = String(size);
        grid.forEach(row => row.forEach(input => {
            input.value = "";
            input.classList.remove("has-error");
            input.removeAttribute("aria-invalid");
        }));
        matrix.forEach((row, rowIndex) => {
            row.forEach((value, columnIndex) => {
                grid[rowIndex][columnIndex].value = String(value);
            });
        });
        updateSizeUI();
    }

    function characteristicPolynomial2x2(A) {
        const [
            [a, b],
            [c, d]
        ] = A;
        const trace = a + d;
        const determinant = a * d - b * c;
        return [1, -trace, determinant];
    }

    function characteristicPolynomial3x3(A) {
        const [a, b, c] = A[0];
        const [d, e, f] = A[1];
        const [g, h, i] = A[2];
        const trace = a + e + i;
        const second = (a * e + e * i + a * i) - (b * d + c * g + f * h);
        const determinant = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
        return [1, -trace, second, -determinant];
    }

    function findQuadraticRealRoots([, p2, p3]) {
        const discriminant = p2 * p2 - 4 * p3;
        if (discriminant < -1e-12) return [];
        if (Math.abs(discriminant) <= 1e-12) return [-p2 / 2];
        const root = Math.sqrt(discriminant);
        return [(-p2 + root) / 2, (-p2 - root) / 2].sort((a, b) => a - b);
    }

    function findCubicRealRoots([p1, p2, p3, p4]) {
        if (p1 !== 1) {
            p2 /= p1;
            p3 /= p1;
            p4 /= p1;
        }

        const A = p2;
        const B = p3;
        const C = p4;
        const shift = A / 3;
        const a = B - (A * A) / 3;
        const b = (2 * A * A * A) / 27 - (A * B) / 3 + C;
        const Q = a / 3;
        const R = b / 2;
        const D = Q * Q * Q + R * R;
        const roots = [];

        if (Math.abs(D) < 1e-14) {
            if (Math.abs(R) < 1e-14 && Math.abs(Q) < 1e-14) {
                roots.push(-shift);
            } else {
                const t = Math.cbrt(-R);
                roots.push(2 * t - shift, -t - shift);
            }
        } else if (D > 0) {
            const S = Math.cbrt(-R + Math.sqrt(D));
            const T = Math.cbrt(-R - Math.sqrt(D));
            roots.push(S + T - shift);
        } else {
            const theta = Math.acos(Math.max(-1, Math.min(1, -R / Math.sqrt(-Q * Q * Q))));
            const radius = Math.sqrt(-Q);
            roots.push(
                2 * radius * Math.cos(theta / 3) - shift,
                2 * radius * Math.cos((theta + 2 * Math.PI) / 3) - shift,
                2 * radius * Math.cos((theta + 4 * Math.PI) / 3) - shift
            );
        }

        return roots.map(root => Math.abs(root) < 1e-14 ? 0 : root).sort((a, b) => a - b);
    }

    function gaussJordanElimination(matrix) {
        const rows = matrix.length;
        const cols = matrix[0].length;
        let r = 0;
        for (let c = 0; c < cols - 1 && r < rows; c++) {
            let pivot = r;
            for (let i = r + 1; i < rows; i++) {
                if (Math.abs(matrix[i][c]) > Math.abs(matrix[pivot][c])) pivot = i;
            }
            if (Math.abs(matrix[pivot][c]) < 1e-12) continue;
            [matrix[r], matrix[pivot]] = [matrix[pivot], matrix[r]];
            const pv = matrix[r][c];
            for (let j = c; j < cols; j++) matrix[r][j] /= pv;
            for (let i = 0; i < rows; i++) {
                if (i === r) continue;
                const factor = matrix[i][c];
                for (let j = c; j < cols; j++) matrix[i][j] -= factor * matrix[r][j];
            }
            r++;
        }
    }

    function findEigenvector(A, lambda) {
        const size = A.length;
        const augmented = A.map((row, rowIndex) =>
            row.map((value, columnIndex) => rowIndex === columnIndex ? value - lambda : value).concat([0])
        );
        gaussJordanElimination(augmented);

        const pivotCols = [];
        for (let row = 0; row < size; row++) {
            for (let column = 0; column < size; column++) {
                if (Math.abs(augmented[row][column]) > 1e-10) {
                    pivotCols.push(column);
                    break;
                }
            }
        }

        const freeCols = Array.from({
            length: size
        }, (_, index) => index).filter(column => !pivotCols.includes(column));
        const vector = Array(size).fill(0);
        if (freeCols.length === 0) return vector;
        vector[freeCols[0]] = 1;

        for (let row = size - 1; row >= 0; row--) {
            let pivotCol = -1;
            for (let column = 0; column < size; column++) {
                if (Math.abs(augmented[row][column]) > 1e-10) {
                    pivotCol = column;
                    break;
                }
            }
            if (pivotCol < 0) continue;
            let sum = 0;
            for (let column = pivotCol + 1; column < size; column++) {
                sum += augmented[row][column] * vector[column];
            }
            vector[pivotCol] = -sum;
        }

        const norm = Math.hypot(...vector);
        return norm < 1e-12 ? vector : vector.map(value => value / norm);
    }

    function multiplyMatrixVector(matrix, vector) {
        return matrix.map(row => row.reduce((sum, value, index) => sum + value * vector[index], 0));
    }

    function dot(a, b) {
        return a.reduce((sum, value, index) => sum + value * b[index], 0);
    }

    function normalize(vector) {
        const norm = Math.hypot(...vector);
        if (norm < 1e-14) return null;
        return vector.map(value => value / norm);
    }

    function residual(Av, vector, eigenvalue) {
        return Math.hypot(...Av.map((value, i) => value - eigenvalue * vector[i]));
    }

    function powerIteration(matrix, maxIterations = 1000, tolerance = 1e-10) {
        const size = matrix.length;
        let vector = normalize(Array.from({
            length: size
        }, (_, index) => index + 1));

        for (let iteration = 1; iteration <= maxIterations; iteration++) {
            const next = multiplyMatrixVector(matrix, vector);
            const normalized = normalize(next);
            if (!normalized) {
                throw new Error("Power iteration reached the zero vector.");
            }
            vector = normalized;
            const Av = multiplyMatrixVector(matrix, vector);
            const eigenvalue = dot(vector, Av) / dot(vector, vector);

            if (residual(Av, vector, eigenvalue) < tolerance) {
                return {
                    eigenvalue,
                    eigenvector: vector,
                    iterations: iteration
                };
            }
        }
        throw new Error(`Power iteration did not converge in ${maxIterations} steps. The matrix may have no single dominant real direction.`);
    }

    function uniqueRoots(roots) {
        return roots.filter((value, index, all) => index === 0 || Math.abs(value - all[index - 1]) > 1e-9);
    }

    function renderExactResults(roots, vectors) {
        resultCards.innerHTML = "";
        roots.forEach((root, index) => {
            const card = document.createElement("article");
            card.className = "result-card";
            card.innerHTML = `
                <header>
                    <h3>Eigenpair ${index + 1}</h3>
                    <span class="lambda-pill"></span>
                </header>
                <div class="vector-row"></div>
            `;
            card.querySelector(".lambda-pill").textContent = `λ${"₁₂₃₄"[index]} = ${formatNumber(root)}`;
            const vectorRow = card.querySelector(".vector-row");
            vectors[index].forEach(value => {
                const cell = document.createElement("span");
                cell.className = "vector-cell";
                cell.textContent = formatNumber(value);
                vectorRow.appendChild(cell);
            });
            resultCards.appendChild(card);
        });
    }

    function renderPowerResult(result) {
        resultCards.innerHTML = "";
        const card = document.createElement("article");
        card.className = "result-card";
        card.innerHTML = `
            <header>
                <h3>Dominant eigenpair</h3>
                <span class="lambda-pill"></span>
            </header>
            <div class="vector-row"></div>
        `;
        card.querySelector(".lambda-pill").textContent = `λ ≈ ${formatNumber(result.eigenvalue)}`;
        const vectorRow = card.querySelector(".vector-row");
        result.eigenvector.forEach(value => {
            const cell = document.createElement("span");
            cell.className = "vector-cell";
            cell.textContent = formatNumber(value);
            vectorRow.appendChild(cell);
        });
        resultCards.appendChild(card);
    }

    function precisionFailed() {
        setStatus("Could not verify the eigenpairs at this precision.", "error");
        setEmptyState("Numerical limit", "Try power iteration to estimate a dominant eigenpair.");
    }

    function formatComplex([re, im], both = false) {
        const real = formatNumber(re),
            size = formatNumber(Math.abs(im));
        if (Number(size) === 0) return real;
        return `${Number(real) === 0 ? "" : `${real} `}${both ? (Number(real) === 0 ? "±" : "± ") : im < 0 ? (Number(real) === 0 ? "-" : "- ") : Number(real) === 0 ? "" : "+ "}${size}i`;
    }

    function renderComplexResults(pairs) {
        pairs.forEach(({
            value,
            vector
        }) => {
            const card = document.createElement("article");
            card.className = "result-card";
            card.innerHTML = `<header><h3>Complex pair</h3><span class="lambda-pill"></span></header><div class="vector-row"></div><p class="complex-note"></p>`;
            card.querySelector(".lambda-pill").textContent = `λ = ${formatComplex(value, true)}`;
            card.querySelector(".vector-row").append(...vector.map(part => {
                const cell = document.createElement("span");
                cell.className = "vector-cell";
                cell.textContent = formatComplex(part);
                return cell;
            }));
            const angle = Math.atan2(value[1], value[0]) * 180 / Math.PI;
            card.querySelector(".complex-note").textContent = `The vector is for the + sign. In the plane of this pair, the matrix turns vectors by ${formatNumber(Number(angle.toFixed(2)))}° and scales them by ${formatNumber(Math.hypot(...value))}.`;
            resultCards.appendChild(card);
        });
    }

    function polynomialText(coefficients) {
        const degree = coefficients.length - 1,
            power = ["", "λ", "λ²", "λ³", "λ⁴"];
        return coefficients.map((value, index) => {
            const size = formatNumber(Math.abs(value)),
                name = power[degree - index];
            if (Number(size) === 0) return "";
            const sign = index === 0 ? "" : value < 0 ? " − " : " + ";
            return `${sign}${size === "1" && name ? "" : size}${name}`;
        }).join("");
    }

    function showWorking(matrix, pairs) {
        const list = document.getElementById("working-steps"),
            size = matrix.length,
            coefficients = window.EigenMath.characteristic(matrix),
            line = (title, ...parts) => {
                const item = document.createElement("li"),
                    heading = document.createElement("b");
                heading.textContent = title;
                item.append(heading, ...parts);
                return item;
            },
            solution = vector => {
                const text = document.createElement("span");
                text.append("times v = 0, so ", code(`v = ${formatVector(vector)}`), " or any multiple of it.");
                return text;
            },
            code = text => Object.assign(document.createElement("code"), {
                textContent: text
            }),
            table = (rows, end) => {
                const wrap = document.createElement("div"),
                    body = document.createElement("table");
                body.className = "working-matrix";
                rows.forEach(row => {
                    const tr = body.insertRow();
                    row.forEach(cell => {
                        tr.insertCell().textContent = cell;
                    });
                });
                wrap.className = "working-row";
                wrap.append(body, end);
                return wrap;
            },
            minus = (value, text) => Number(formatNumber(value)) === 0 ? `−${text}` : `${formatNumber(value)} − ${text}`;
        const values = pairs.map(({
            value,
            multiplicity
        }) => `${formatComplex(value)}${multiplicity > 1 ? ` (${multiplicity} times)` : ""}`).join(",  ");
        const trace = matrix.reduce((sum, row, index) => sum + row[index], 0),
            determinant = (size % 2 ? -1 : 1) * coefficients[size];
        list.replaceChildren(
            line("Subtract λ from the diagonal", table(matrix.map((row, i) => row.map((value, j) => i === j ? minus(value, "λ") : formatNumber(value))), "")),
            line("Set its determinant to zero", code(`${polynomialText(coefficients)} = 0`)),
            line("Solve for λ", code(values)),
            line("Check the answer", `The eigenvalues must add up to the trace, ${formatNumber(trace)}, and multiply to the determinant, ${formatNumber(determinant)}.`),
            ...pairs.filter(pair => pair.value[1] === 0).map(({
                value,
                vector
            }) => line(`Find a vector for λ = ${formatNumber(value[0])}`, table(matrix.map((row, i) => row.map((cell, j) => formatNumber(i === j ? cell - value[0] : cell))), solution(vector.map(part => part[0])))))
        );
        list.parentElement.hidden = false;
    }

    function calculateExact() {
        const {
            matrix,
            scale,
            error
        } = readMatrix();
        clearOutputs();
        if (!matrix) {
            setStatus(error, "error");
            setEmptyState("Input needs attention", error);
            return;
        }

        const size = matrix.length;


        const every = window.EigenMath.solve(matrix);
        if (!every) return precisionFailed();
        const complexPairs = every.filter(pair => pair.value[1] > 0).map(pair => ({
            ...pair,
            value: pair.value.map(part => part * scale)
        }));
        showWorking(matrix.map(row => row.map(value => value * scale)), every.map(pair => ({
            ...pair,
            value: pair.value.map(part => part * scale)
        })));

        const shift = matrix[0][0];
        const centered = matrix.map((row, i) => row.map((value, j) => i === j ? value - shift : value));
        const spread = Math.max(...centered.flat().map(Math.abs)) || 1;
        const reduced = centered.map(row => row.map(value => value / spread));
        const realRoots = size === 4 ? every.filter(pair => pair.value[1] === 0).map(pair => (pair.value[0] - shift) / spread) :
            size === 2 ? findQuadraticRealRoots(characteristicPolynomial2x2(reduced)) :
            findCubicRealRoots(characteristicPolynomial3x3(reduced));
        const scaledRoots = uniqueRoots(realRoots).map(root => {
            const value = root * spread + shift;
            return Math.abs(value) < 1e-14 ? 0 : value;
        });
        if (scaledRoots.length === 0) {
            const count = 2 * complexPairs.reduce((sum, pair) => sum + pair.multiplicity, 0);
            exactValuesOutput.value = complexPairs.map(pair => formatComplex(pair.value, true)).join(", ");
            exactVectorsOutput.value = complexPairs.map(pair => `λ=${formatComplex(pair.value)} → [${pair.vector.map(value => formatComplex(value)).join(", ")}]`).join("\n");
            resultCards.innerHTML = "";
            renderComplexResults(complexPairs);
            resultSummary.textContent = "Every eigenvalue is complex, so no real direction is preserved.";
            setStatus("Exact calculation complete.", "success");
            setTeaching("This matrix turns every nonzero real vector off its original line.", ["Method: exact", "Real eigenpairs: 0", `Complex eigenvalues: ${count}`, "Real directions: none"]);
            return;
        }

        const vectors = size === 4 ? every.filter(pair => pair.value[1] === 0).map(pair => pair.vector.map(value => value[0])) :
            scaledRoots.map(root => findEigenvector(matrix, root));
        const roots = scaledRoots.map(root => root * scale);
        if (vectors.some((v, i) => !Number.isFinite(roots[i]) || !Math.hypot(...v) ||
                residual(multiplyMatrixVector(matrix, v), v, scaledRoots[i]) > 1e-8)) return precisionFailed();
        setPlottedEigenpairs(roots, vectors);
        exactValuesOutput.value = [...roots.map(formatNumber), ...complexPairs.map(pair => formatComplex(pair.value, true))].join(", ");
        exactVectorsOutput.value = roots.map((root, index) =>
            `λ=${formatNumber(root)} → ${formatVector(vectors[index])}`
        ).join("\n");
        renderExactResults(roots, vectors);
        renderComplexResults(complexPairs);
        resultSummary.textContent = `${roots.length} distinct real eigenvalue${roots.length === 1 ? "" : "s"}${complexPairs.length ? ` and ${complexPairs.length} complex pair${complexPairs.length === 1 ? "" : "s"}` : ""}. One eigenvector is shown for each.`;
        const dominant = roots.reduce((best, value) => Math.abs(value) > Math.abs(best) ? value : best, roots[0]);
        const signs = roots.map(Math.sign);
        const behavior = signs.every(sign => sign > 0) ? "Every real eigenvalue is positive, so invariant directions keep their orientation." :
            signs.some(sign => sign < 0) ? "A negative eigenvalue reverses at least one invariant direction." : "A zero eigenvalue collapses at least one invariant direction.";
        setTeaching(behavior, ["Method: exact", `Real eigenpairs: ${roots.length}`, `Largest real magnitude: ${formatNumber(Math.abs(dominant))}`, "Convergence: not iterative"]);
        setStatus("Exact calculation complete.", "success");
    }

    function calculatePower() {
        const {
            matrix,
            scale,
            error
        } = readMatrix();
        clearOutputs();
        if (!matrix) {
            setStatus(error, "error");
            setEmptyState("Input needs attention", error);
            return;
        }

        try {
            const result = powerIteration(matrix);
            result.eigenvalue *= scale;
            if (!Number.isFinite(result.eigenvalue)) throw new Error("The eigenvalue is too large to display.");
            setPlottedEigenpairs([result.eigenvalue], [result.eigenvector]);
            powerValueOutput.value = formatNumber(result.eigenvalue);
            powerVectorOutput.value = formatVector(result.eigenvector);
            renderPowerResult(result);
            resultSummary.textContent = `Converged after ${result.iterations} iterations.`;
            setTeaching("Power iteration estimates a dominant eigenpair. It can miss other directions, especially when magnitudes are tied.", ["Method: power iteration", "Real eigenpairs: 1 estimate", `Estimated value: ${formatNumber(result.eigenvalue)}`, `Iterations: ${result.iterations}`]);
            setStatus("Power iteration complete.", "success");
        } catch (error) {
            setStatus(error.message, "error");
            setEmptyState("No verified eigenpair", error.message);
            setTeaching("Power iteration needs a direction that settles onto an invariant line. For a 2×2 or 3×3 matrix, try exact eigenpairs.", ["Method: power iteration", "Real eigenpairs: —", "Dominant value: —", "Convergence: not reached"]);
        }
    }

    function clearAll() {
        markPreset();
        grid.forEach(row => row.forEach(input => {
            input.value = "";
            input.classList.remove("has-error");
            input.removeAttribute("aria-invalid");
        }));
        clearOutputs();
        setEmptyState("No calculation yet", "Enter a matrix or choose a preset.");
        setStatus("Cleared.");
    }

    sizeSelect.addEventListener("change", () => {
        markPreset();
        updateSizeUI();
        clearOutputs();
        setEmptyState("Size changed", "Run a method to calculate with the active cells.");
        setStatus(`${selectedSize()}x${selectedSize()} mode active.`);
    });

    inputs.forEach(input => {
        input.addEventListener("input", () => {
            markPreset();
            input.classList.remove("has-error");
            input.removeAttribute("aria-invalid");
            clearOutputs();
            setEmptyState("Matrix edited", "Run a method to refresh results.");
            setStatus("Matrix edited.");
        });
        input.addEventListener("keydown", event => {
            if (event.key === "Enter") calculateExact();
        });
        input.addEventListener("paste", event => {
            const rows = window.MatrixInput.parseTable(event.clipboardData.getData("text"));
            if (!rows) return;
            event.preventDefault();
            if (rows.length !== rows[0].length || rows.length < 2 || rows.length > 4) {
                setStatus(`The pasted table is ${rows.length}x${rows[0].length}. Paste a square matrix from 2x2 to 4x4.`, "error");
                return;
            }
            markPreset();
            writeMatrix(rows);
            calculateExact();
        });
    });

    vectorInputs.forEach(input => input.addEventListener("input", drawTransformation));
    connectDragging();
    plotMode.addEventListener("change", syncPlotControls);
    plotEigenpair.addEventListener("change", syncPlotControls);
    window.addEventListener("resize", drawTransformation);
    if (window.ToolShared && window.ToolShared.onThemeChange) window.ToolShared.onThemeChange(drawTransformation);
    document.addEventListener("DOMContentLoaded", drawTransformation);

    function markPreset(name) {
        document.querySelectorAll("[data-preset]").forEach(button => {
            button.setAttribute("aria-pressed", String(button.dataset.preset === name));
        });
    }

    document.querySelectorAll("[data-preset]").forEach(button => {
        button.addEventListener("click", () => {
            writeMatrix(presets[button.dataset.preset].matrix);
            markPreset(button.dataset.preset);
            calculateExact();
        });
    });

    clearButton.addEventListener("click", clearAll);
    exactButton.addEventListener("click", calculateExact);
    powerButton.addEventListener("click", calculatePower);

    markPreset("symmetric");
    writeMatrix(presets.symmetric.matrix);
    calculateExact();
})();