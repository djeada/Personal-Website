const {
    MIN_POINTS,
    summarize,
    correlationWithout,
    describeCorrelation,
    formatCorrelation,
    readPoints,
    formatPoints,
    niceStep,
    roundTo,
    axisRange,
    ticks,
    scientific,
    scatterDomain,
    freeSpot
} = window.CorrelationMath;

/* `ring` is the point that is picked when the example opens. */
const DATASETS = {
    "study-hours": {
        points: [
            [1, 41],
            [1.5, 48],
            [2, 44],
            [2.5, 55],
            [3, 50],
            [3.5, 61],
            [4, 57],
            [4.5, 66],
            [5, 60],
            [5.5, 71],
            [6, 67],
            [7, 79],
            [7.5, 74],
            [8.5, 31]
        ],
        names: ["Hours of study", "Test score"],
        ring: 13,
        note: "14 students. Drag the ringed point up to the others and watch r."
    },
    "positive-linear": {
        points: [
            [12, 18],
            [16, 21],
            [20, 26],
            [24, 31],
            [28, 33],
            [32, 37],
            [36, 42],
            [40, 44],
            [44, 49],
            [48, 53],
            [52, 55],
            [56, 62],
            [60, 65],
            [64, 68],
            [68, 73],
            [72, 75]
        ],
        note: "Positive covariance: x and y go up together. Pull one point off the line and r drops."
    },
    "negative-linear": {
        points: [
            [12, 78],
            [16, 75],
            [20, 70],
            [24, 68],
            [28, 63],
            [32, 59],
            [36, 55],
            [40, 52],
            [44, 48],
            [48, 45],
            [52, 39],
            [56, 36],
            [60, 32],
            [64, 28],
            [68, 24],
            [72, 20]
        ],
        note: "Negative covariance: large x values go with small y values."
    },
    "near-zero": {
        points: [
            [12, 41],
            [16, 58],
            [20, 48],
            [24, 61],
            [28, 37],
            [32, 55],
            [36, 45],
            [40, 64],
            [44, 40],
            [48, 53],
            [52, 47],
            [56, 60],
            [60, 38],
            [64, 56],
            [68, 44],
            [72, 51]
        ],
        note: "No direction at all, so r is close to zero."
    },
    "curved": {
        points: [
            [-8, 72],
            [-7, 63],
            [-6, 55],
            [-5, 47],
            [-4, 40],
            [-3, 35],
            [-2, 31],
            [-1, 29],
            [0, 28],
            [1, 29],
            [2, 32],
            [3, 36],
            [4, 42],
            [5, 49],
            [6, 56],
            [7, 65],
            [8, 75]
        ],
        note: "A clear curve, yet r is close to zero. Pearson r only sees straight lines."
    },
    "monotonic-curve": {
        points: [
            [0, 1],
            [39366, 3],
            [52488, 9],
            [56862, 27],
            [58320, 81],
            [58806, 243],
            [58968, 729],
            [59022, 2187],
            [59040, 6561],
            [59046, 19683],
            [59048, 59049]
        ],
        note: "y always rises with x, so Spearman is 1. Pearson r is only 0.22, because the rise is not straight."
    },
    "outlier-leverage": {
        points: [
            [24, 32],
            [27, 35],
            [30, 34],
            [33, 37],
            [36, 36],
            [39, 38],
            [42, 40],
            [45, 41],
            [48, 39],
            [51, 42],
            [54, 43],
            [57, 41],
            [60, 44],
            [63, 43],
            [66, 45],
            [118, 92]
        ],
        ring: 15,
        note: "One far point steers the line. Drag it down and watch r fall."
    },
    "clusters": {
        points: [
            [18, 28],
            [20, 32],
            [22, 31],
            [24, 34],
            [26, 29],
            [28, 33],
            [52, 58],
            [54, 61],
            [56, 57],
            [58, 63],
            [60, 60],
            [62, 64],
            [78, 38],
            [80, 42],
            [82, 39],
            [84, 44],
            [86, 41],
            [88, 45]
        ],
        note: "Three groups. One r for all of them hides what happens inside each group."
    }
};

const $ = id => document.getElementById(id);
const byX = (a, b) => state.points[a].x - state.points[b].x || a - b;

const state = {
    points: [],
    names: ["x", "y"],
    selected: null,
    hover: null,
    invite: false,
    summary: null,
    view: null,
    residualTop: 1,
    before: null,
    drag: null,
    press: null,
    history: [],
    lastChange: "",
    lastChangeAt: 0
};

let COLORS = {};

const FONT = '"IBM Plex Sans", "Helvetica Neue", Arial, sans-serif';

function withAlpha(color, alpha) {
    const hex = String(color || "").trim().replace("#", "");
    if (!/^[0-9a-fA-F]{6}$/.test(hex)) return color;
    const value = parseInt(hex, 16);
    return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
}

function refreshTheme() {
    const palette = window.ToolShared.palette();
    COLORS = {
        canvas: palette.canvas,
        ink: palette.ink,
        text: palette.ink2,
        muted: palette.ink3,
        axis: palette.ruleStrong,
        frame: palette.rule,
        grid: palette.grid,
        point: palette.moon,
        line: palette.gold,
        lineBefore: withAlpha(palette.gold, 0.45),
        ellipse: palette.verdigris,
        plus: palette.verdigris,
        minus: palette.rose,
        plusWash: withAlpha(palette.verdigris, palette.isDark ? 0.1 : 0.08),
        minusWash: withAlpha(palette.rose, palette.isDark ? 0.1 : 0.07),
        error: palette.rose,
        rank: palette.ember
    };
}

/* Numbers */

function withMinus(text) {
    return text.replace("-", "\u2212");
}

function formatNumber(value) {
    if (!Number.isFinite(value)) return "n/a";
    if (Math.abs(value) >= 1e7) return scientific(value, 2);
    const decimals = Math.abs(value) >= 1000 ? 0 : Math.abs(value) >= 100 ? 1 : 3;
    const text = value.toFixed(decimals);
    return Number(text) === 0 ? "0" : withMinus(decimals ? text.replace(/\.?0+$/, "") : text);
}

/* Three figures are enough beside the chart. */
function formatShort(value) {
    if (!Number.isFinite(value)) return "n/a";
    if (value !== 0 && (Math.abs(value) >= 1e6 || Math.abs(value) < 1e-4)) return scientific(value, 1);
    return withMinus(String(Number(value.toPrecision(Math.abs(value) >= 1000 ? 4 : 3))));
}

function formatDetailedNumber(value) {
    if (!Number.isFinite(value)) return "undefined";
    if (Math.abs(value) < 1e-10) return "0";
    if (Math.abs(value) >= 100000) return scientific(value, 4);
    return value.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
}

function latexNumber(value) {
    if (!Number.isFinite(value)) return "\\text{undefined}";
    if (Math.abs(value) >= 100000) return value.toExponential(4).replace(/e\+?(.+)/, "\\times10^{$1}");
    return formatDetailedNumber(value);
}

/* A negative number that follows another sign needs brackets. */
function latexFactor(value) {
    return value < 0 ? `(${latexNumber(value)})` : latexNumber(value);
}

function clampNumber(value, min, max, fallback) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(max, Math.max(min, parsed));
}

/* Data that comes from outside the chart: an example, the generator, the text box, undo */

function setData(points, {
    names = ["x", "y"],
    selected = null,
    preset = "custom",
    note = "",
    keepText = false
} = {}) {
    state.points = points.map(point => ({
        x: point.x ?? point[0],
        y: point.y ?? point[1]
    }));
    state.names = names;
    state.selected = selected;
    state.hover = null;
    state.before = null;
    state.view = null;
    $("preset-select").value = preset;
    $("plot-note").textContent = note || "Drag any point. Click or tap an empty spot to add one.";
    if (!keepText) writeData();
    showDataMessage("");
    update();
}

function applyPreset(key) {
    const preset = DATASETS[key];
    if (!preset) return;
    setData(preset.points, {
        names: preset.names,
        selected: preset.ring ?? null,
        preset: key,
        note: preset.note
    });
}

function writeData() {
    $("dataset-points").value = formatPoints(state.points);
}

function showDataMessage(error) {
    const box = $("dataset-points");
    const message = $("input-message");
    message.classList.toggle("error", Boolean(error));
    if (error) {
        box.setAttribute("aria-invalid", "true");
        message.textContent = `${error} The chart keeps the last good data.`;
    } else {
        box.removeAttribute("aria-invalid");
        message.textContent = `${state.points.length} points. You can paste two columns from a spreadsheet.`;
    }
}

let readTimer;

function readDataBox() {
    clearTimeout(readTimer);
    const {
        points,
        error
    } = readPoints($("dataset-points").value);
    // A half-typed number is not a mistake yet, so an error waits until the typing stops.
    if (error) {
        readTimer = setTimeout(() => showDataMessage(error), 600);
        return;
    }
    remember("text");
    setData(points, {
        keepText: true
    });
}

/* Undo */

function snapshot() {
    return {
        points: state.points.map(point => ({
            ...point
        })),
        names: state.names,
        selected: state.selected,
        preset: $("preset-select").value,
        note: $("plot-note").textContent
    };
}

/* Typing and arrow keys come in bursts, and one undo takes back the whole burst. */
function remember(kind, saved = snapshot()) {
    const now = Date.now();
    const sameBurst = ["text", "key"].includes(kind) && kind === state.lastChange && now - state.lastChangeAt < 1200;
    state.lastChange = kind;
    state.lastChangeAt = now;
    if (sameBurst || !saved.points.length) return;
    state.history.push(saved);
    if (state.history.length > 100) state.history.shift();
    $("undo").disabled = false;
}

function undo() {
    const saved = state.history.pop();
    if (!saved) return;
    state.lastChange = "";
    $("undo").disabled = state.history.length === 0;
    setData(saved.points, saved);
}

/* Changes made on the chart */

/* The dataset is the visitor's own from here on. The names of the axes still fit it. */
function chartChanged(refit) {
    if ($("preset-select").value !== "custom") {
        $("preset-select").value = "custom";
        $("plot-note").textContent = "Drag any point. Click or tap an empty spot to add one.";
    }
    state.invite = false;
    writeData();
    showDataMessage("");
    update({
        refit
    });
}

function rememberResult() {
    state.before = {
        r: state.summary.r,
        slope: state.summary.slope,
        intercept: state.summary.intercept
    };
}

function movePoint(index, x, y, refit) {
    state.points[index] = {
        x,
        y
    };
    chartChanged(refit);
}

function addPoint(x, y) {
    remember("add");
    rememberResult();
    state.points.push({
        x,
        y
    });
    state.selected = state.points.length - 1;
    chartChanged(true);
}

function removeSelected() {
    if (state.selected === null || state.points.length <= MIN_POINTS) return;
    remember("remove");
    rememberResult();
    state.points.splice(state.selected, 1);
    state.selected = null;
    state.hover = null;
    chartChanged(true);
}

/* Steps that keep the numbers in the data box short: about a pixel when dragging, more for the keys. */
function dragSteps() {
    return {
        x: niceStep((state.view.maxX - state.view.minX) / 900),
        y: niceStep((state.view.maxY - state.view.minY) / 500)
    };
}

/* Generator */

function randomNormal() {
    const u1 = Math.max(Math.random(), Number.EPSILON);
    const u2 = Math.random();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function generateDataset(shape, count, centerX, centerY, slope, noise, outliers) {
    const points = [];
    const baseCount = Math.max(3, count - outliers);

    for (let i = 0; i < baseCount; i++) {
        const t = baseCount === 1 ? 0 : (i / (baseCount - 1) - 0.5) * 70;
        const jitterX = randomNormal() * 4;
        let x = centerX + t + jitterX;
        let y;

        if (shape === "negative-linear") {
            y = centerY - Math.abs(slope) * t + randomNormal() * noise;
        } else if (shape === "curved") {
            y = centerY + Math.pow(t / 12, 2) * Math.max(2, Math.abs(slope) * 3) + randomNormal() * noise;
        } else if (shape === "clusters") {
            const group = i % 3;
            x = centerX + (group - 1) * 28 + randomNormal() * 4;
            y = centerY + (group === 0 ? -14 : group === 1 ? 14 : -2) + randomNormal() * noise * 0.65;
        } else if (shape === "near-zero") {
            y = centerY + randomNormal() * Math.max(8, noise * 1.6);
        } else {
            y = centerY + slope * t + randomNormal() * noise;
        }

        points.push([Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
    }

    for (let i = 0; i < outliers; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        points.push([
            Math.round((centerX + side * (42 + Math.random() * 24)) * 10) / 10,
            Math.round((centerY + side * slope * 42 + randomNormal() * noise * 2.2) * 10) / 10
        ]);
    }

    return points;
}

function generateFromControls() {
    const field = (name, min, max, fallback) => clampNumber($(`generate-${name}`).value, min, max, fallback);
    const shape = $("generate-shape");
    const points = generateDataset(
        shape.value,
        Math.round(field("count", 5, 120, 32)),
        field("center-x", -500, 500, 50),
        field("center-y", -500, 500, 50),
        field("slope", -10, 10, 1),
        field("noise", 0, 80, 8),
        Math.round(field("outliers", 0, 12, 1))
    );
    remember("generate");
    setData(points, {
        note: `Random points, shape: ${shape.selectedOptions[0].textContent.toLowerCase()}. Generate again for new ones.`
    });
}

/* The view: which part of the plane the chart shows */

function measures() {
    return {
        spearman: $("measure-spearman").checked,
        kendall: $("measure-kendall").checked,
        distance: $("measure-distance").checked
    };
}

function fittedView() {
    const domain = scatterDomain(state.summary, $("show-ellipse").checked);
    const across = axisRange(domain.minX, domain.maxX);
    const up = axisRange(domain.minY, domain.maxY, 6);
    return {
        minX: across.min,
        maxX: across.max,
        minY: up.min,
        maxY: up.max
    };
}

/* The axes stay as they are while the data still fits well, so a small move does not shake the picture. */
function neededView() {
    const view = state.view;
    const fitted = fittedView();
    const domain = scatterDomain(state.summary, $("show-ellipse").checked);
    const keep = (low, high) => {
        const span = view[high] - view[low];
        const edge = span * 0.03;
        return domain[low] >= view[low] + edge && domain[high] <= view[high] - edge &&
            fitted[high] - fitted[low] >= span * 0.6;
    };
    const across = keep("minX", "maxX") ? view : fitted;
    const up = keep("minY", "maxY") ? view : fitted;
    return {
        minX: across.minX,
        maxX: across.maxX,
        minY: up.minY,
        maxY: up.maxY
    };
}

let viewFrame = 0;

function moveView(target) {
    cancelAnimationFrame(viewFrame);
    const from = {
        ...state.view
    };
    const keys = Object.keys(target);
    if (keys.every(key => from[key] === target[key])) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        state.view = target;
        return;
    }
    const started = performance.now();
    const step = now => {
        const t = Math.min(1, Math.max(0, (now - started) / 180));
        const eased = t * (2 - t);
        state.view = t === 1 ? target : Object.fromEntries(keys.map(key => [key, from[key] + (target[key] - from[key]) * eased]));
        paint();
        if (t < 1) viewFrame = requestAnimationFrame(step);
    };
    viewFrame = requestAnimationFrame(step);
}

/* Residuals that are only rounding noise count as zero. */
function cleanResiduals() {
    const noise = 1e-9 * Math.max(Math.abs(state.summary.maxY), Math.abs(state.summary.minY), 1e-300);
    return state.summary.residuals.map(value => Math.abs(value) < noise ? 0 : value);
}

function fitResiduals(refit) {
    const largest = Math.max(...cleanResiduals().map(Math.abs)) || (state.view.maxY - state.view.minY) / 20;
    const step = niceStep(largest * 0.55);
    const wanted = roundTo(Math.ceil(largest * 1.1 / step) * step, step);
    if (wanted > state.residualTop || (refit && wanted < state.residualTop * 0.6)) state.residualTop = wanted;
}

function update({
    refit = true
} = {}) {
    state.summary = summarize(state.points, measures());
    if (!state.view) {
        cancelAnimationFrame(viewFrame);
        state.view = fittedView();
        state.residualTop = 0;
    } else if (refit) {
        moveView(neededView());
    }
    fitResiduals(refit);
    render();
    settleSoon();
}

let renderFrame = 0;

function render() {
    if (renderFrame) return;
    renderFrame = requestAnimationFrame(() => {
        renderFrame = 0;
        paint();
        renderResult();
        renderPointBar();
        renderStats();
        renderContributions();
        renderRankGuide();
    });
}

/* Slow or talkative parts wait until the hand rests. */
let settleTimer;

function settleSoon() {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
        renderSteps();
        if (state.before) announce();
    }, 280);
}

function announce() {
    const point = state.points[state.selected];
    const reading = describeCorrelation(state.summary.r);
    $("live-status").textContent = `${point ? `${pointName(state.selected)}: ${coordinates(point)}. ` : ""}r ${formatCorrelation(state.summary.r)}, ${reading.words}.`;
}

/* Drawing */

function surface(id) {
    const canvas = $(id);
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    const pixelWidth = Math.round(width * dpr);
    const pixelHeight = Math.round(height * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
    ctx.fillStyle = COLORS.canvas;
    ctx.fillRect(0, 0, width, height);
    const thin = Math.max(1, Math.round(dpr)) / dpr;
    const shift = Math.round(thin * dpr) % 2 ? 0.5 : 0;
    return {
        ctx,
        width,
        height,
        // Text and dots grow with the chart, but slower than the chart does.
        unit: Math.max(0.93, Math.min(1.4, Math.sqrt(width / 900))),
        thin,
        // Puts a thin line on whole screen pixels, so that it stays sharp.
        sharp: value => (Math.round(value * dpr - shift) + shift) / dpr
    };
}

function setFont(chart, size = 13, weight = 400) {
    chart.ctx.font = `${weight} ${size * chart.unit}px ${FONT}`;
}

function line(chart, x1, y1, x2, y2) {
    const {
        ctx
    } = chart;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
}

function thinLine(chart, x1, y1, x2, y2) {
    chart.ctx.lineWidth = chart.thin;
    if (x1 === x2) line(chart, chart.sharp(x1), y1, chart.sharp(x1), y2);
    else line(chart, x1, chart.sharp(y1), x2, chart.sharp(y1));
}

function dot(chart, x, y, radius, fill, edge = COLORS.canvas) {
    const {
        ctx
    } = chart;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 1.25 * chart.unit;
    ctx.strokeStyle = edge;
    ctx.stroke();
}

function ring(chart, x, y, radius, color, width = 1.75) {
    const {
        ctx
    } = chart;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.lineWidth = width * chart.unit;
    ctx.strokeStyle = color;
    ctx.stroke();
}

/* Text with an edge in the colour of the background, so that lines do not cut through it. */
function edgedText(chart, text, x, y, color) {
    const {
        ctx
    } = chart;
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineWidth = 4 * chart.unit;
    ctx.strokeStyle = COLORS.canvas;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
}

/* A frame with a scale on both sides, grid lines, numbers and the names of the axes. */
function plotFrame(chart, view, {
    left,
    xName = "",
    yName = "",
    xNumbers = true,
    xTicks,
    yTicks
}) {
    const {
        ctx,
        width,
        height,
        unit
    } = chart;
    setFont(chart);
    const area = {
        left,
        right: width - 22 * unit,
        top: (yName ? 36 : 12) * unit,
        bottom: height - (xName ? 50 : xNumbers ? 28 : 12) * unit
    };
    xTicks = xTicks || ticks(view.minX, view.maxX, Math.max(3, Math.min(10, (area.right - area.left) / (86 * unit))));
    yTicks = yTicks || yAxisTicks(chart, view, area.bottom - area.top);
    const lastLabel = xTicks[xTicks.length - 1];
    area.right = Math.min(area.right, width - ctx.measureText(lastLabel.label).width / 2 - 8 * unit);
    const x = value => area.left + (value - view.minX) / (view.maxX - view.minX) * (area.right - area.left);
    const y = value => area.bottom - (value - view.minY) / (view.maxY - view.minY) * (area.bottom - area.top);

    ctx.strokeStyle = COLORS.grid;
    xTicks.forEach(tick => thinLine(chart, x(tick.value), area.top, x(tick.value), area.bottom));
    yTicks.forEach(tick => thinLine(chart, area.left, y(tick.value), area.right, y(tick.value)));
    ctx.strokeStyle = COLORS.axis;
    thinLine(chart, area.left, area.top, area.left, area.bottom);
    thinLine(chart, area.left, area.bottom, area.right, area.bottom);

    ctx.fillStyle = COLORS.text;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    yTicks.forEach(tick => ctx.fillText(tick.label, area.left - 9 * unit, y(tick.value)));
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    if (xNumbers) xTicks.forEach(tick => ctx.fillText(tick.label, x(tick.value), area.bottom + 19 * unit));
    setFont(chart, 13, 600);
    ctx.fillStyle = COLORS.ink;
    if (xName) ctx.fillText(xName, (area.left + area.right) / 2, area.bottom + 41 * unit);
    if (yName) {
        ctx.textAlign = "left";
        ctx.fillText(yName, 14 * unit, 20 * unit);
    }
    setFont(chart);
    return {
        ...area,
        x,
        y,
        view
    };
}

function yAxisTicks(chart, view, height) {
    return ticks(view.minY, view.maxY, Math.max(2, Math.min(8, height / (48 * chart.unit))));
}

/* The scatter plot and the residual plot share their left edge, so that a point stands above its residual. */
function leftMargin(chart, ...tickSets) {
    setFont(chart);
    const widest = Math.max(...tickSets.flat().map(tick => chart.ctx.measureText(tick.label).width));
    return Math.max(40 * chart.unit, Math.ceil((widest + 23 * chart.unit) / 8) * 8);
}

let plot = null;

function residualTicks() {
    return ticks(-state.residualTop, state.residualTop, 4);
}

function paint() {
    if (!state.summary) return;
    const chart = surface("canvas");
    if (!chart.width) return;
    const showResiduals = $("show-residuals").checked;
    const yTicks = yAxisTicks(chart, state.view, chart.height - 86 * chart.unit);
    const left = leftMargin(chart, yTicks, showResiduals ? residualTicks() : []);
    plot = plotFrame(chart, state.view, {
        left,
        xName: state.names[0],
        yName: state.names[1],
        yTicks
    });
    paintScatter(chart, plot);
    if (showResiduals) paintResiduals(left);
    if (measures().spearman) paintRanks();
}

function paintScatter(chart, area) {
    const {
        ctx,
        unit
    } = chart;
    const {
        summary
    } = state;
    const meanX = area.x(summary.meanX);
    const meanY = area.y(summary.meanY);
    ctx.save();
    ctx.beginPath();
    ctx.rect(area.left, area.top, area.right - area.left, area.bottom - area.top);
    ctx.clip();

    if ($("show-quadrants").checked) {
        /* A point adds to the covariance when both values are above their means, or both below:
           the upper right and the lower left. The other two quadrants take away from it. */
        ctx.fillStyle = COLORS.plusWash;
        ctx.fillRect(meanX, area.top, area.right - meanX, meanY - area.top);
        ctx.fillRect(area.left, meanY, meanX - area.left, area.bottom - meanY);
        ctx.fillStyle = COLORS.minusWash;
        ctx.fillRect(area.left, area.top, meanX - area.left, meanY - area.top);
        ctx.fillRect(meanX, meanY, area.right - meanX, area.bottom - meanY);
        quadrantSigns(chart, area, meanX, meanY);
    }
    if ($("show-mean-lines").checked) {
        ctx.strokeStyle = COLORS.muted;
        ctx.setLineDash([6 * unit, 5 * unit]);
        thinLine(chart, meanX, area.top, meanX, area.bottom);
        thinLine(chart, area.left, meanY, area.right, meanY);
        ctx.setLineDash([]);
    }
    if ($("show-ellipse").checked) paintEllipse(chart, area);
    if ($("show-residual-lines").checked) {
        ctx.strokeStyle = COLORS.error;
        ctx.lineWidth = 1.5 * unit;
        summary.points.forEach((point, index) =>
            line(chart, area.x(point.x), area.y(point.y), area.x(point.x), area.y(summary.fittedValues[index])));
    }
    if ($("show-regression").checked) {
        if (state.drag && state.before) {
            ctx.strokeStyle = COLORS.lineBefore;
            ctx.lineWidth = 1.5 * unit;
            ctx.setLineDash([4 * unit, 5 * unit]);
            fittedLine(chart, area, state.before.slope, state.before.intercept);
            ctx.setLineDash([]);
        }
        ctx.strokeStyle = COLORS.line;
        ctx.lineWidth = 2.5 * unit;
        fittedLine(chart, area, summary.slope, summary.intercept);
    }
    if ($("show-mean-lines").checked) meanLabels(chart, area, meanX, meanY);
    paintPoints(chart, area);
    ctx.restore();
}

function quadrantSigns(chart, area, meanX, meanY) {
    const {
        ctx,
        unit
    } = chart;
    const inset = 15 * unit;
    const arm = 4.5 * unit;
    const sign = (x, y, plus, roomX, roomY) => {
        if (roomX < 3 * inset || roomY < 3 * inset) return;
        ctx.strokeStyle = plus ? COLORS.plus : COLORS.minus;
        ctx.lineWidth = 1.75 * unit;
        line(chart, x - arm, y, x + arm, y);
        if (plus) line(chart, x, y - arm, x, y + arm);
    };
    const wide = [meanX - area.left, area.right - meanX];
    const high = [meanY - area.top, area.bottom - meanY];
    sign(area.left + inset, area.top + inset, false, wide[0], high[0]);
    sign(area.right - inset, area.top + inset, true, wide[1], high[0]);
    sign(area.left + inset, area.bottom - inset, true, wide[0], high[1]);
    sign(area.right - inset, area.bottom - inset, false, wide[1], high[1]);
}

/* The label stands on the first side of its line where neither a point nor the best line is in the way. */
function meanLabels(chart, area, meanX, meanY) {
    const {
        ctx,
        unit
    } = chart;
    const {
        summary
    } = state;
    // The height of the best line at a place across the chart.
    const {
        minX,
        maxX
    } = state.view;
    const bestLine = px => area.y(summary.intercept + summary.slope * (minX + (px - area.left) / (area.right - area.left) * (maxX - minX)));
    const crosses = (start, end, y) => $("show-regression").checked &&
        Math.min(bestLine(start), bestLine(end)) < y + 5 * unit && Math.max(bestLine(start), bestLine(end)) > y - 14 * unit;
    const place = (text, spots) => {
        const width = ctx.measureText(text).width;
        const free = spots.find(([x, y, align]) => {
            const start = align === "right" ? x - width : x;
            if (start < area.left + 4 || start + width > area.right - 4 || crosses(start, start + width, y)) return false;
            return summary.points.every(point => {
                const px = area.x(point.x);
                const py = area.y(point.y);
                return px < start - 9 * unit || px > start + width + 9 * unit || py < y - 18 * unit || py > y + 9 * unit;
            });
        }) || spots[0];
        ctx.textAlign = free[2];
        ctx.textBaseline = "alphabetic";
        edgedText(chart, text, free[0], free[1], COLORS.muted);
    };
    const gap = 7 * unit;
    const top = area.top + 17 * unit;
    const low = area.bottom - 9 * unit;
    setFont(chart, 12.5);
    place(`mean ${formatShort(summary.meanX)}`, [
        [meanX + gap, top, "left"],
        [meanX - gap, top, "right"],
        [meanX + gap, low, "left"],
        [meanX - gap, low, "right"]
    ]);
    place(`mean ${formatShort(summary.meanY)}`, [
        [area.left + gap, meanY - gap, "left"],
        [area.right - gap, meanY - gap, "right"],
        [area.left + gap, meanY + 17 * unit, "left"],
        [area.right - gap, meanY + 17 * unit, "right"]
    ]);
    setFont(chart);
}

function fittedLine(chart, area, slope, intercept) {
    const {
        minX,
        maxX
    } = area.view;
    line(chart, area.x(minX), area.y(slope * minX + intercept), area.x(maxX), area.y(slope * maxX + intercept));
}

function paintEllipse(chart, area) {
    const {
        ctx,
        unit
    } = chart;
    const {
        meanX,
        meanY,
        ellipse
    } = state.summary;
    const cos = Math.cos(ellipse.angle);
    const sin = Math.sin(ellipse.angle);
    ctx.beginPath();
    for (let i = 0; i <= 160; i++) {
        const along = Math.cos(i / 80 * Math.PI) * ellipse.radius1;
        const across = Math.sin(i / 80 * Math.PI) * ellipse.radius2;
        ctx.lineTo(area.x(meanX + along * cos - across * sin), area.y(meanY + along * sin + across * cos));
    }
    ctx.strokeStyle = COLORS.ellipse;
    ctx.lineWidth = 2 * unit;
    ctx.setLineDash([8 * unit, 5 * unit]);
    ctx.stroke();
    ctx.setLineDash([]);
}

function paintPoints(chart, area) {
    const {
        ctx,
        unit
    } = chart;
    const radius = (state.points.length > 60 ? 4.5 : 6) * unit;
    const spots = state.points.map(point => [area.x(point.x), area.y(point.y)]);
    if (state.drag?.moved) {
        const start = state.drag.from;
        ctx.setLineDash([3 * unit, 3 * unit]);
        ring(chart, area.x(start.x), area.y(start.y), radius, COLORS.muted, 1.25);
        ctx.setLineDash([]);
    }
    spots.forEach(([x, y], index) => {
        if (index !== state.selected) dot(chart, x, y, index === state.hover ? radius * 1.25 : radius, COLORS.point);
    });
    if ($("show-labels").checked) {
        setFont(chart, 12.5);
        // The number goes on the side the fitted line does not run through.
        const side = state.summary.slope >= 0 ? -1 : 1;
        ctx.textAlign = side < 0 ? "right" : "left";
        ctx.textBaseline = "alphabetic";
        spots.forEach(([x, y], index) => edgedText(chart, String(index + 1), x + side * (radius + 3 * unit), y - radius * 0.7, COLORS.text));
    }
    if (state.selected !== null) {
        const [x, y] = spots[state.selected];
        dot(chart, x, y, radius * 1.1, COLORS.point);
        ring(chart, x, y, radius * 1.1 + 4 * unit, COLORS.ink);
        if (state.invite) inviteArrows(chart, x, y, radius * 1.1 + 9 * unit);
    }
    const named = state.drag ? state.drag.index : state.hover ?? (keysInUse() ? state.selected : null);
    if (named !== null && spots[named]) valueTag(chart, area, spots[named], coordinates(state.points[named]), radius);
}

/* Four small arrows around a point say that it can be moved. */
function inviteArrows(chart, x, y, reach) {
    const {
        ctx,
        unit
    } = chart;
    const size = 5 * unit;
    ctx.fillStyle = COLORS.ink;
    [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0]
    ].forEach(([dx, dy]) => {
        ctx.beginPath();
        ctx.moveTo(x + dx * (reach + size), y + dy * (reach + size));
        ctx.lineTo(x + dx * reach + dy * size, y + dy * reach + dx * size);
        ctx.lineTo(x + dx * reach - dy * size, y + dy * reach - dx * size);
        ctx.fill();
    });
}

/* The values of a point in a small box above it, or below it at the top edge. */
function valueTag(chart, area, [x, y], text, radius) {
    const {
        ctx,
        unit
    } = chart;
    setFont(chart, 13, 600);
    const width = ctx.measureText(text).width + 14 * unit;
    const height = 23 * unit;
    const reach = radius + (state.drag?.touch ? 34 : 11) * unit;
    const left = Math.max(area.left + 3, Math.min(area.right - width - 3, x - width / 2));
    const top = y - reach - height > area.top + 2 ? y - reach - height : y + reach;
    ctx.fillStyle = COLORS.canvas;
    ctx.fillRect(left, top, width, height);
    ctx.strokeStyle = COLORS.axis;
    ctx.lineWidth = chart.thin;
    ctx.strokeRect(chart.sharp(left), chart.sharp(top), width, height);
    ctx.fillStyle = COLORS.ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, left + width / 2, top + height / 2 + unit * 0.5);
    setFont(chart);
}

function paintResiduals(left) {
    const chart = surface("residual-canvas");
    if (!chart.width) return;
    const {
        ctx,
        unit
    } = chart;
    const area = plotFrame(chart, {
        minX: state.view.minX,
        maxX: state.view.maxX,
        minY: -state.residualTop,
        maxY: state.residualTop
    }, {
        left,
        xNumbers: false,
        yTicks: residualTicks()
    });
    const zero = area.y(0);
    ctx.strokeStyle = COLORS.line;
    ctx.lineWidth = 2 * unit;
    line(chart, area.left, chart.sharp(zero), area.right, chart.sharp(zero));
    const radius = (state.points.length > 60 ? 3.5 : 4.5) * unit;
    cleanResiduals().forEach((residual, index) => {
        const x = area.x(state.points[index].x);
        const y = area.y(residual);
        ctx.strokeStyle = COLORS.error;
        ctx.lineWidth = 1.5 * unit;
        line(chart, x, zero, x, y);
        dot(chart, x, y, radius, COLORS.point);
        if (index === state.selected) ring(chart, x, y, radius + 3 * unit, COLORS.ink, 1.5);
    });
}

function paintRanks() {
    const chart = surface("rank-canvas");
    if (!chart.width) return;
    const {
        ctx,
        unit
    } = chart;
    const {
        summary
    } = state;
    $("rank-canvas").dataset.spearman = summary.spearman;
    $("rank-canvas").dataset.rankPoints = JSON.stringify(summary.rankX.map((rank, index) => [rank, summary.rankY[index]]));
    const room = Math.max(0.5, summary.n * 0.05);
    const view = {
        minX: 1 - room,
        maxX: summary.n + room,
        minY: 1 - room,
        maxY: summary.n + room
    };
    const rankTicks = pixels => ticks(1, summary.n, Math.min(summary.n - 1, 8, pixels / (48 * unit))).filter(tick => Number.isInteger(tick.value));
    const yTicks = rankTicks(chart.height - 86 * unit);
    const area = plotFrame(chart, view, {
        left: leftMargin(chart, yTicks),
        xName: `Rank of ${state.names[0]}`,
        yName: `Rank of ${state.names[1]}`,
        xTicks: rankTicks(chart.width - 60 * unit),
        yTicks
    });
    ctx.save();
    ctx.beginPath();
    ctx.rect(area.left, area.top, area.right - area.left, area.bottom - area.top);
    ctx.clip();
    if (Number.isFinite(summary.spearman)) {
        ctx.strokeStyle = COLORS.rank;
        ctx.lineWidth = 2.5 * unit;
        fittedLine(chart, area, summary.rankSlope, summary.rankIntercept);
    }
    const radius = (summary.n > 60 ? 4 : 5.5) * unit;
    const stacked = new Map();
    summary.rankX.forEach((rank, index) => {
        const key = `${rank}|${summary.rankY[index]}`;
        stacked.set(key, (stacked.get(key) || 0) + 1);
        dot(chart, area.x(rank), area.y(summary.rankY[index]), radius, COLORS.rank);
    });
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    setFont(chart, 12.5);
    if ($("show-labels").checked) {
        summary.rankX.forEach((rank, index) => edgedText(chart, String(index + 1), area.x(rank) + radius + (index === exampleIndex() ? 7 : 3) * unit, area.y(summary.rankY[index]) + 14 * unit, COLORS.text));
    } else {
        stacked.forEach((count, key) => {
            const [x, y] = key.split("|").map(Number);
            if (count > 1) edgedText(chart, `${count} points`, area.x(x) + radius + 3 * unit, area.y(y) + 14 * unit, COLORS.text);
        });
    }
    const index = exampleIndex();
    ring(chart, area.x(summary.rankX[index]), area.y(summary.rankY[index]), radius + 4 * unit, COLORS.ink);
    ctx.restore();
}

/* Results beside and below the chart */

function pointName(index) {
    return `Point ${index + 1}`;
}

function coordinates(point) {
    return `(${withMinus(String(Number(point.x.toPrecision(7))))}, ${withMinus(String(Number(point.y.toPrecision(7))))})`;
}

function lineEquation(summary) {
    if (summary.varianceX === 0) return "none, x never changes";
    const start = formatShort(Math.abs(summary.intercept));
    return `y = ${formatShort(summary.slope)}x ${summary.intercept < 0 ? "\u2212" : "+"} ${start}`;
}

function renderResult() {
    const {
        summary,
        before
    } = state;
    const {
        r
    } = summary;
    const reading = describeCorrelation(r);
    const text = formatCorrelation(r);
    const was = before ? formatCorrelation(before.r) : text;
    $("r-value").textContent = text;
    $("r-was").textContent = was === text ? "" : `was ${was}`;
    $("r-reading").textContent = reading.words;
    $("r-meaning").textContent = reading.meaning;
    const scale = $("r-scale");
    const place = value => `${(value + 1) / 2 * 100}%`;
    const known = Number.isFinite(r);
    scale.classList.toggle("is-empty", !known);
    scale.classList.toggle("has-before", was !== text && Number.isFinite(before?.r));
    scale.style.setProperty("--now", place(known ? r : 0));
    scale.style.setProperty("--from", place(known ? Math.min(0, r) : 0));
    scale.style.setProperty("--size", `${known ? Math.abs(r) * 50 : 0}%`);
    if (Number.isFinite(before?.r)) scale.style.setProperty("--before", place(before.r));
    $("fact-line").textContent = lineEquation(summary);
    $("fact-r2").textContent = Number.isFinite(summary.r2) ? summary.r2.toFixed(2) : "n/a";
    $("fact-covariance").textContent = formatShort(summary.cov);
    $("value-spearman").textContent = $("measure-spearman").checked ? formatCorrelation(summary.spearman) : "";
    $("value-kendall").textContent = summary.kendall ? formatCorrelation(summary.kendall.value) : "";
    $("value-distance").textContent = summary.distance ? formatCorrelation(summary.distance.value) : "";
}

function renderPointBar() {
    const index = state.selected;
    const point = state.points[index];
    const enough = state.points.length > MIN_POINTS;
    $("remove-point").disabled = !point || !enough;
    if (!point) {
        $("point-info").textContent = "Pick a point to see how much it matters.";
        return;
    }
    const without = correlationWithout(state.points, index);
    $("point-info").textContent = `${pointName(index)}: ${coordinates(point)}. ${!enough ?
        `At least ${MIN_POINTS} points are needed.` :
        Number.isFinite(without) ? `Without it, r would be ${formatCorrelation(without)}.` : "Without it, r is not defined."}`;
}

const tableRows = rows => rows.map(([name, value]) => `<tr><th scope="row">${name}</th><td>${value}</td></tr>`).join("");

function renderStats() {
    const {
        summary
    } = state;
    $("stats-grid").innerHTML = `
        <article class="stat-card">
            <h3>Best line</h3>
            <table class="stat-table"><tbody>${tableRows([
                ["Slope", formatNumber(summary.slope)],
                ["Intercept", formatNumber(summary.intercept)],
                ["R²", formatNumber(summary.r2)],
                ["Sum of squared errors", formatNumber(summary.sse)],
                ["Std deviation of residuals", formatNumber(summary.residualStd)]
            ])}</tbody></table>
        </article>
        <article class="stat-card">
            <h3>Centers and spread</h3>
            <table class="stat-table"><tbody>${tableRows([
                ["Points n", summary.n],
                ["Mean of x", formatNumber(summary.meanX)],
                ["Mean of y", formatNumber(summary.meanY)],
                ["Std deviation of x", formatNumber(summary.stdX)],
                ["Std deviation of y", formatNumber(summary.stdY)]
            ])}</tbody></table>
        </article>
        <article class="stat-card">
            <h3>Covariance matrix</h3>
            <table class="stat-table matrix-table">
                <thead><tr><td></td><th scope="col">x</th><th scope="col">y</th></tr></thead>
                <tbody>
                    <tr><th scope="row">x</th><td>${formatNumber(summary.varianceX)}</td><td class="is-shared">${formatNumber(summary.cov)}</td></tr>
                    <tr><th scope="row">y</th><td class="is-shared">${formatNumber(summary.cov)}</td><td>${formatNumber(summary.varianceY)}</td></tr>
                </tbody>
            </table>
            <p>The variances of x and y stand on the diagonal. The covariance is the same in both other cells.</p>
        </article>
    `;
}

/* The point that is followed from the scatter plot to the rank plot. */
function exampleIndex() {
    return state.selected ?? 0;
}

function renderRankGuide() {
    const on = $("measure-spearman").checked;
    $("rank-section").hidden = !on;
    if (!on) return;
    const {
        summary
    } = state;
    const index = exampleIndex();
    const point = summary.points[index];
    const gap = Math.abs(summary.r - summary.spearman);
    const comparison = !Number.isFinite(gap) ?
        "At least one of the two is not defined, because all values on one axis are the same." :
        gap < 0.03 ?
        'They are close here, because the order of these points is already almost a straight line. The example "Always rising, but not straight" shows a clear difference.' :
        `They differ by ${formatCorrelation(gap)} here, because the gaps between the values and their order describe the pattern differently.`;
    const ties = summary.rankTiesX.length + summary.rankTiesY.length > 0;
    const wasOpen = document.querySelector(".rank-mapping-details")?.open;

    $("rank-caption").textContent = `Every value is replaced by its place in the order, and 1 is the smallest.${ties ? " Equal values share an average rank." : ""}`;
    $("spearman-visual-guide").innerHTML = `
        <h3>Spearman uses positions instead of measurements</h3>
        <p>The scatter plot keeps your x and y values. The rank plot sorts x and y separately and keeps only the place in the order. The ringed point is the same one in both plots.</p>
        <div class="rank-transform">
            <div>
                <span>In the scatter plot</span>
                <strong>(x<sub>${index + 1}</sub>, y<sub>${index + 1}</sub>) = (${formatNumber(point.x)}, ${formatNumber(point.y)})</strong>
                <small>Measured values. The gaps between them matter.</small>
            </div>
            <div>
                <span>In the rank plot</span>
                <strong>(R<sub>x,${index + 1}</sub>, R<sub>y,${index + 1}</sub>) = (${formatNumber(summary.rankX[index])}, ${formatNumber(summary.rankY[index])})</strong>
                <small>Places in the order. 1 is the smallest.</small>
            </div>
            <div>
                <span>Straight line?</span>
                <strong>Pearson r = ${formatCorrelation(summary.r)}</strong>
                <small>Keeps units and distances, so a far point has a lot of weight.</small>
            </div>
            <div>
                <span>Same order?</span>
                <strong>Spearman ρ = ${formatCorrelation(summary.spearman)}</strong>
                <small>Asks if y keeps rising, or keeps falling, as x rises.</small>
            </div>
        </div>
        <p class="spearman-comparison-note">${comparison}</p>
        <details class="rank-mapping-details" ${wasOpen ? "open" : ""}>
            <summary>The rank of every point</summary>
            <div class="rank-mapping-table-wrap">
                <table class="rank-mapping-table">
                    <thead><tr><th scope="col">Point</th><th scope="col">x</th><th scope="col">y</th><th scope="col">Rank of x</th><th scope="col">Rank of y</th></tr></thead>
                    <tbody>${summary.points.map((item, i) => `
                        <tr${i === state.selected ? ' class="is-selected"' : ""}><th scope="row">${i + 1}</th><td>${formatNumber(item.x)}</td><td>${formatNumber(item.y)}</td><td>${formatNumber(summary.rankX[i])}</td><td>${formatNumber(summary.rankY[i])}</td></tr>`).join("")}
                    </tbody>
                </table>
            </div>
        </details>
    `;
}

/* The worked calculation */

let stepsWanted = 0;

/* The formulas are set aside, turned into maths there, and swapped in when they are ready. */
function renderSteps() {
    const wanted = ++stepsWanted;
    const current = $("calculation-steps");
    const next = current.cloneNode(false);
    next.innerHTML = calculationSteps(state.summary, measures());
    if (!window.MathJax || typeof window.MathJax.typesetPromise !== "function") {
        current.replaceWith(next);
        return;
    }
    next.removeAttribute("id");
    next.classList.add("is-waiting");
    current.after(next);
    const finish = () => {
        if (wanted !== stepsWanted) {
            next.remove();
            return;
        }
        const shown = $("calculation-steps");
        window.MathJax.typesetClear?.([shown]);
        next.classList.remove("is-waiting");
        next.id = "calculation-steps";
        shown.replaceWith(next);
    };
    window.MathJax.typesetPromise([next]).then(finish, finish);
}

function calculationSteps(summary, chosen) {
    const nMinusOne = summary.n - 1;
    const reading = describeCorrelation(summary.r);
    const covarianceDirection = summary.cov > 1e-10 ?
        "positive: the points in the plus quadrants outweigh the others" :
        summary.cov < -1e-10 ?
        "negative: the points in the minus quadrants outweigh the others" :
        "zero: the plus and minus quadrants cancel out";
    const regressionFormula = summary.varianceX === 0 ?
        String.raw`\[\sum(x_i-\bar{x})^2=0\quad\Longrightarrow\quad b_1\text{ is undefined}\]
            \[\text{Shown instead: }\widehat{y}=\bar{y}=${latexNumber(summary.meanY)}\]` :
        String.raw`\[b_1=\frac{${latexNumber(summary.sumCrossProducts)}}{${latexNumber(summary.sumSquaresX)}}=${latexNumber(summary.slope)}\]
            \[b_0=${latexNumber(summary.meanY)}-${latexFactor(summary.slope)}\cdot ${latexFactor(summary.meanX)}=${latexNumber(summary.intercept)}\]
            \[\widehat{y}=${latexNumber(summary.intercept)}${summary.slope < 0 ? "-" : "+"}${latexNumber(Math.abs(summary.slope))}\,x\]`;
    const regressionExplanation = summary.varianceX === 0 ?
        "All x values are the same, so there is no best slope. The plot shows the mean of y instead." :
        "The slope is the same sum of products, divided by the squared deviations of x. The intercept makes the line pass through the point \\((\\bar{x},\\bar{y})\\).";
    const rankSumX = chosen.spearman ? summary.rankX.reduce((sum, value) => sum + value, 0) : Number.NaN;
    const rankSumY = chosen.spearman ? summary.rankY.reduce((sum, value) => sum + value, 0) : Number.NaN;
    const rankTieBadges = chosen.spearman ? [
        ...summary.rankTiesX.map(group => `<span>x = ${formatDetailedNumber(group.value)} occurs ${group.count} times, average rank ${formatDetailedNumber(group.averageRank)}</span>`),
        ...summary.rankTiesY.map(group => `<span>y = ${formatDetailedNumber(group.value)} occurs ${group.count} times, average rank ${formatDetailedNumber(group.averageRank)}</span>`)
    ] : [];
    const rankTieSummary = rankTieBadges.length > 0 ?
        `<div class="measure-counts rank-tie-counts">${rankTieBadges.join("")}</div>` :
        '<div class="measure-counts rank-tie-counts"><span>No ties: ranks are 1 through n in each variable</span></div>';
    const spearmanShortcutFormula = rankTieBadges.length > 0 ?
        String.raw`\[\text{Ties are present, so do not use }1-\frac{6\sum d_i^2}{n(n^2-1)}.\]` :
        String.raw`\[d_i=R_{x,i}-R_{y,i},\qquad \sum_{i=1}^{n}d_i^2=${latexNumber(summary.sumRankDifferencesSquared)}\]
            \[\rho_s=1-\frac{6\sum_{i=1}^{n}d_i^2}{n(n^2-1)}
            =1-\frac{6(${latexNumber(summary.sumRankDifferencesSquared)})}{${summary.n}(${summary.n}^2-1)}=${latexNumber(summary.spearmanShortcut)}\]`;
    let nextStepNumber = 7;
    const optionalSteps = [];
    if (chosen.spearman) {
        optionalSteps.push(String.raw`
            <article class="calculation-step optional-measure-step" data-measure="spearman">
                <span class="step-number">${nextStepNumber++}</span>
                <div>
                    <h3>Compute Spearman rank correlation</h3>
                    <p>Sort each variable independently. Assign rank 1 to its smallest value and rank n to its largest. If positions a through b are tied, every tied value receives the average rank \((a+b)/2\).</p>
                    ${rankTieSummary}
                    <div class="live-formula">
                        \[\bar R_x=\frac{\sum_{i=1}^{n}R_{x,i}}{n}=\frac{${latexNumber(rankSumX)}}{${summary.n}}=${latexNumber(summary.rankMeanX)},\qquad
                        \bar R_y=\frac{\sum_{i=1}^{n}R_{y,i}}{n}=\frac{${latexNumber(rankSumY)}}{${summary.n}}=${latexNumber(summary.rankMeanY)}\]
                        \[\widehat{\sigma}_{R_xR_y}=\frac{\sum_{i=1}^{n}(R_{x,i}-\bar R_x)(R_{y,i}-\bar R_y)}{n-1}
                        =\frac{${latexNumber(summary.sumRankCrossProducts)}}{${nMinusOne}}=${latexNumber(summary.rankCov)}\]
                        \[\widehat{\sigma}_{R_x}=\sqrt{\frac{\sum_{i=1}^{n}(R_{x,i}-\bar R_x)^2}{n-1}}
                        =\sqrt{\frac{${latexNumber(summary.sumRankSquaresX)}}{${nMinusOne}}}=${latexNumber(summary.rankStdX)}\]
                        \[\widehat{\sigma}_{R_y}=\sqrt{\frac{\sum_{i=1}^{n}(R_{y,i}-\bar R_y)^2}{n-1}}
                        =\sqrt{\frac{${latexNumber(summary.sumRankSquaresY)}}{${nMinusOne}}}=${latexNumber(summary.rankStdY)}\]
                        \[\rho_s=\frac{\widehat{\sigma}_{R_xR_y}}{\widehat{\sigma}_{R_x}\widehat{\sigma}_{R_y}}
                        =\frac{${latexNumber(summary.rankCov)}}{${latexNumber(summary.rankStdX)}\cdot ${latexNumber(summary.rankStdY)}}=${latexNumber(summary.spearman)}\]
                        \[\rho_s=\frac{\sum_{i=1}^{n}(R_{x,i}-\bar R_x)(R_{y,i}-\bar R_y)}
                        {\sqrt{\sum_{i=1}^{n}(R_{x,i}-\bar R_x)^2}\sqrt{\sum_{i=1}^{n}(R_{y,i}-\bar R_y)^2}}
                        =\frac{${latexNumber(summary.sumRankCrossProducts)}}{\sqrt{${latexNumber(summary.sumRankSquaresX)}}\sqrt{${latexNumber(summary.sumRankSquaresY)}}}=${latexNumber(summary.spearman)}\]
                    </div>
                    <p>Each \(n-1\) factor appears once in the rank covariance and under both rank-standard-deviation square roots, so those factors cancel in the final centered-sum formula. The expanded contribution table below shows every centered rank, rank product, and \(d_i^2\) term used in these sums.</p>
                    <p><strong>Shortcut check:</strong> the formula below is valid only when neither variable contains ties. The general average-rank calculation above is always the one used by this tool.</p>
                    <div class="live-formula spearman-shortcut-formula">
                        ${spearmanShortcutFormula}
                    </div>
                    <p class="result-meaning"><strong>Use it for:</strong> monotonic relationships where values generally move in one direction, even when the pattern is not a straight line.</p>
                </div>
            </article>`);
    }
    if (chosen.kendall) {
        optionalSteps.push(String.raw`
            <article class="calculation-step optional-measure-step" data-measure="kendall">
                <span class="step-number">${nextStepNumber++}</span>
                <div>
                    <h3>Count pairs for Kendall τ<sub>b</sub></h3>
                    <p>Among ${summary.kendall.totalPairs} unordered pairs, count concordant, discordant, and tied comparisons.</p>
                    <div class="measure-counts">
                        <span>C = ${summary.kendall.concordant}</span><span>D = ${summary.kendall.discordant}</span>
                        <span>T<sub>x</sub> = ${summary.kendall.tiesX}</span><span>T<sub>y</sub> = ${summary.kendall.tiesY}</span>
                        <span>T<sub>both</sub> = ${summary.kendall.tiesBoth}</span>
                    </div>
                    <div class="live-formula">
                        \[\tau_b=\frac{C-D}{\sqrt{(C+D+T_x)(C+D+T_y)}}\]
                        \[\tau_b=\frac{${summary.kendall.concordant}-${summary.kendall.discordant}}{${latexNumber(summary.kendall.denominator)}}=${latexNumber(summary.kendall.value)}\]
                    </div>
                    <p class="result-meaning"><strong>Use it for:</strong> ordinal or small datasets, especially when pair ordering and ties should be explicit.</p>
                </div>
            </article>`);
    }
    if (chosen.distance) {
        optionalSteps.push(String.raw`
            <article class="calculation-step optional-measure-step" data-measure="distance">
                <span class="step-number">${nextStepNumber++}</span>
                <div>
                    <h3>Double-center distances for distance correlation</h3>
                    <p>Form all ${summary.distance.nSquared} ordered pairwise distances, subtract row and column means, add the grand mean, and combine the centered matrices.</p>
                    <div class="live-formula">
                        \[\sum_{i,j}A_{ij}B_{ij}=${latexNumber(summary.distance.crossSum)},\quad \sum_{i,j}A_{ij}^2=${latexNumber(summary.distance.squareSumX)},\quad \sum_{i,j}B_{ij}^2=${latexNumber(summary.distance.squareSumY)}\]
                        \[\mathcal{V}_n^2(X,Y)=\frac{${latexNumber(summary.distance.crossSum)}}{${summary.distance.nSquared}}=${latexNumber(summary.distance.covarianceSquared)}\]
                        \[\mathcal{R}_n=\sqrt{\frac{${latexNumber(summary.distance.covarianceSquared)}}{\sqrt{${latexNumber(summary.distance.varianceXSquared)}\cdot ${latexNumber(summary.distance.varianceYSquared)}}}}=${latexNumber(summary.distance.value)}\]
                    </div>
                    <p class="result-meaning"><strong>Use it for:</strong> linear or nonlinear dependence. Distance correlation has magnitude only, so it does not report a positive or negative direction.</p>
                </div>
            </article>`);
    }
    const ellipseStepNumber = nextStepNumber;

    return String.raw`
            <article class="calculation-step">
                <span class="step-number">1</span>
                <div>
                    <h3>Compute the means</h3>
                    <p>Add each column and divide by the number of pairs.</p>
                    <div class="live-formula">
                        \[\bar{x}=\frac{\sum x_i}{n}=\frac{${latexNumber(summary.sumX)}}{${summary.n}}=${latexNumber(summary.meanX)}\]
                        \[\bar{y}=\frac{\sum y_i}{n}=\frac{${latexNumber(summary.sumY)}}{${summary.n}}=${latexNumber(summary.meanY)}\]
                    </div>
                </div>
            </article>
            <article class="calculation-step">
                <span class="step-number">2</span>
                <div>
                    <h3>Build and average the cross-products</h3>
                    <p>Each row contributes \((x_i-\bar{x})(y_i-\bar{y})\). The contribution table shows every value used in this sum.</p>
                    <div class="live-formula">
                        \[\sum_{i=1}^{${summary.n}}(x_i-\bar{x})(y_i-\bar{y})=${latexNumber(summary.sumCrossProducts)}\]
                        \[\widehat{\sigma}_{xy}=\frac{${latexNumber(summary.sumCrossProducts)}}{${nMinusOne}}=${latexNumber(summary.cov)}\]
                    </div>
                    <p class="result-meaning"><strong>Meaning:</strong> The covariance is ${covarianceDirection}. Its units depend on the units of x and y.</p>
                </div>
            </article>
            <article class="calculation-step">
                <span class="step-number">3</span>
                <div>
                    <h3>Find each sample standard deviation</h3>
                    <p>Square each deviation, add the squares, divide by \(n-1\), then take the square root.</p>
                    <div class="live-formula">
                        \[\widehat{\sigma}_x^2=\frac{${latexNumber(summary.sumSquaresX)}}{${nMinusOne}}=${latexNumber(summary.varianceX)},\qquad \widehat{\sigma}_x=\sqrt{${latexNumber(summary.varianceX)}}=${latexNumber(summary.stdX)}\]
                        \[\widehat{\sigma}_y^2=\frac{${latexNumber(summary.sumSquaresY)}}{${nMinusOne}}=${latexNumber(summary.varianceY)},\qquad \widehat{\sigma}_y=\sqrt{${latexNumber(summary.varianceY)}}=${latexNumber(summary.stdY)}\]
                    </div>
                </div>
            </article>
            <article class="calculation-step">
                <span class="step-number">4</span>
                <div>
                    <h3>Standardize covariance to get Pearson r</h3>
                    <p>The direct-sum form below avoids rounding the covariance and standard deviations before division.</p>
                    <div class="live-formula">
                        \[r=\frac{${latexNumber(summary.sumCrossProducts)}}{\sqrt{${latexNumber(summary.sumSquaresX)}\cdot ${latexNumber(summary.sumSquaresY)}}}=${latexNumber(summary.r)}\]
                    </div>
                    <p class="result-meaning"><strong>Interpretation:</strong> ${reading.words}. ${reading.meaning} This shows a pattern, not a cause.</p>
                </div>
            </article>
            <article class="calculation-step">
                <span class="step-number">5</span>
                <div>
                    <h3>Fit the least-squares line</h3>
                    <p>${regressionExplanation}</p>
                    <div class="live-formula">
                        ${regressionFormula}
                    </div>
                </div>
            </article>
            <article class="calculation-step">
                <span class="step-number">6</span>
                <div>
                    <h3>Measure residual error and explained variation</h3>
                    <p>For every point, subtract its fitted value from its observed y. Squaring prevents positive and negative residuals from cancelling.</p>
                    <div class="live-formula">
                        \[\mathrm{SSE}=\sum e_i^2=${latexNumber(summary.sse)},\qquad \mathrm{SST}=\sum(y_i-\bar{y})^2=${latexNumber(summary.sst)}\]
                        \[R^2=1-\frac{${latexNumber(summary.sse)}}{${latexNumber(summary.sst)}}=${latexNumber(summary.r2)}\]
                    </div>
                </div>
            </article>
            ${optionalSteps.join("")}
            <article class="calculation-step">
                <span class="step-number">${ellipseStepNumber}</span>
                <div>
                    <h3>Turn the covariance matrix into the plotted ellipse</h3>
                    <p>The covariance matrix stores x variance, y variance, and their covariance. Its eigenvalues give the principal variances; the plot uses twice their square roots as the two semi-axis lengths.</p>
                    <div class="live-formula">
                        \[\widehat{\boldsymbol{\Sigma}}=\begin{bmatrix}\widehat{\sigma}_x^2&\widehat{\sigma}_{xy}\\\widehat{\sigma}_{xy}&\widehat{\sigma}_y^2\end{bmatrix}=\begin{bmatrix}${latexNumber(summary.varianceX)}&${latexNumber(summary.cov)}\\${latexNumber(summary.cov)}&${latexNumber(summary.varianceY)}\end{bmatrix}\]
                        \[\lambda_1=${latexNumber(summary.ellipse.lambda1)},\qquad \lambda_2=${latexNumber(summary.ellipse.lambda2)},\qquad \theta=${latexNumber(summary.ellipse.angleDegrees)}^{\circ}\]
                        \[a=2\sqrt{\lambda_1}=${latexNumber(summary.ellipse.radius1)},\qquad b=2\sqrt{\lambda_2}=${latexNumber(summary.ellipse.radius2)}\]
                    </div>
                    <p class="result-meaning"><strong>Important:</strong> This is a two-standard-deviation shape ellipse. It visualizes spread and orientation; it is not automatically a 95% confidence region.</p>
                </div>
            </article>
    `;
}

function renderContributions() {
    const details = $("contribution-details");
    $("contribution-title").textContent = `All ${state.summary.n} points in the sums`;
    if (!details.open) return;
    const {
        summary
    } = state;
    const withRanks = $("measure-spearman").checked;
    const total = values => values.reduce((sum, value) => sum + value, 0);
    const cells = values => values.map(value => `<td>${withMinus(formatDetailedNumber(value))}</td>`).join("");
    const heads = ["x", "y", "x − x̄", "y − ȳ", "Product", "(x − x̄)²", "(y − ȳ)²",
        ...(withRanks ? ["Rank of x", "Rank of y", "Rank of x − mean", "Rank of y − mean", "Rank product", "dᵢ²"] : []),
        "Line at x", "Residual"
    ];
    const rows = summary.deviations.map((row, index) => {
        const rank = summary.rankDeviations[index];
        return `<tr${index === state.selected ? ' class="is-selected"' : ""}><th scope="row">${index + 1}</th>${cells([
            row.x, row.y, row.dx, row.dy, row.crossProduct, row.squareX, row.squareY,
            ...(withRanks ? [summary.rankX[index], summary.rankY[index], rank.dx, rank.dy, rank.crossProduct, rank.differenceSquared] : []),
            summary.fittedValues[index], summary.residuals[index]
        ])}</tr>`;
    }).join("");
    const sums = cells([
        summary.sumX, summary.sumY, 0, 0, summary.sumCrossProducts, summary.sumSquaresX, summary.sumSquaresY,
        ...(withRanks ? [total(summary.rankX), total(summary.rankY), 0, 0, summary.sumRankCrossProducts, summary.sumRankDifferencesSquared] : []),
        total(summary.fittedValues), total(summary.residuals)
    ]);
    $("contribution-table").innerHTML = `
        <table class="calculation-table${withRanks ? " with-ranks" : ""}">
            <thead><tr><th scope="col">Point</th>${heads.map(head => `<th scope="col">${head}</th>`).join("")}</tr></thead>
            <tbody>${rows}</tbody>
            <tfoot><tr><th scope="row">Sum</th>${sums}</tr></tfoot>
        </table>
    `;
}

/* Mouse, touch and keys */

const TOUCH_REACH = 24;

function chartPosition(event) {
    const box = $("canvas").getBoundingClientRect();
    return {
        x: event.clientX - box.left,
        y: event.clientY - box.top
    };
}

function pointAt({
    x,
    y
}, touch) {
    if (!plot) return null;
    let best = null;
    let nearest = touch ? TOUCH_REACH : 14;
    state.points.forEach((point, index) => {
        const distance = Math.hypot(plot.x(point.x) - x, plot.y(point.y) - y) - (index === state.selected ? 2 : 0);
        if (distance <= nearest) {
            nearest = distance;
            best = index;
        }
    });
    return best;
}

function valuesAt({
    x,
    y
}) {
    const steps = dragSteps();
    const inside = (value, low, high) => Math.max(low, Math.min(high, value));
    const {
        view
    } = state;
    const acrossShare = (x - plot.left) / (plot.right - plot.left);
    const upShare = (plot.bottom - y) / (plot.bottom - plot.top);
    return {
        x: roundTo(inside(view.minX + acrossShare * (view.maxX - view.minX), view.minX, view.maxX), steps.x),
        y: roundTo(inside(view.minY + upShare * (view.maxY - view.minY), view.minY, view.maxY), steps.y)
    };
}

function isInside({
    x,
    y
}) {
    return plot && x >= plot.left && x <= plot.right && y >= plot.top && y <= plot.bottom;
}

function select(index) {
    if (state.selected === index) return;
    state.selected = index;
    state.invite = false;
    render();
}

function startDrag(event, index, at) {
    const point = state.points[index];
    state.drag = {
        id: event.pointerId,
        index,
        touch: event.pointerType !== "mouse",
        saved: snapshot(),
        from: {
            ...point
        },
        // The point keeps its distance from the finger instead of jumping under it.
        offsetX: plot.x(point.x) - at.x,
        offsetY: plot.y(point.y) - at.y,
        start: at,
        moved: false
    };
    state.selected = index;
    $("canvas").setPointerCapture(event.pointerId);
    $("canvas").style.cursor = "grabbing";
    render();
}

function drag(at) {
    const move = state.drag;
    if (!move.moved) {
        if (Math.hypot(at.x - move.start.x, at.y - move.start.y) < 3) return;
        move.moved = true;
        remember("drag", move.saved);
        rememberResult();
    }
    const to = valuesAt({
        x: at.x + move.offsetX,
        y: at.y + move.offsetY
    });
    movePoint(move.index, to.x, to.y, false);
}

function endDrag() {
    const move = state.drag;
    state.drag = null;
    $("canvas").style.cursor = "";
    if (move.moved) update();
    else render();
}

function cancelDrag() {
    const move = state.drag;
    if (!move) return;
    state.drag = null;
    $("canvas").style.cursor = "";
    if (move.moved) undo();
    else render();
}

function pickNeighbour(step) {
    const order = state.points.map((_, index) => index).sort(byX);
    const place = order.indexOf(state.selected);
    select(order[place < 0 ? 0 : (place + step + order.length) % order.length]);
}

const ARROWS = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, 1],
    ArrowDown: [0, -1]
};

function keysInUse() {
    return $("canvas").matches(":focus-visible");
}

function onKey(event) {
    if (event.altKey || (event.ctrlKey || event.metaKey) && event.key.toLowerCase() !== "z") return;
    if (event.key.toLowerCase() === "z") {
        if (!event.ctrlKey && !event.metaKey) return;
        undo();
    } else if (event.key === "Escape") {
        if (!state.drag) return;
        cancelDrag();
    } else if (event.key === "PageDown" || event.key === "PageUp") {
        pickNeighbour(event.key === "PageDown" ? 1 : -1);
        announceSoon();
    } else if (event.key === "Delete" || event.key === "Backspace") {
        removeSelected();
    } else if (ARROWS[event.key]) {
        if (state.selected === null) pickNeighbour(1);
        const [across, up] = ARROWS[event.key];
        const size = event.shiftKey ? 10 : 1;
        const {
            view
        } = state;
        const point = state.points[state.selected];
        const stepX = niceStep((view.maxX - view.minX) / 200);
        const stepY = niceStep((view.maxY - view.minY) / 200);
        if (state.lastChange !== "key" || Date.now() - state.lastChangeAt > 1200) rememberResult();
        remember("key");
        movePoint(
            state.selected,
            across ? roundTo(point.x + across * size * stepX, stepX) : point.x,
            up ? roundTo(point.y + up * size * stepY, stepY) : point.y,
            true
        );
    } else {
        return;
    }
    event.preventDefault();
}

function announceSoon() {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(announce, 280);
}

function connectChart() {
    const canvas = $("canvas");
    // A finger on a point moves the point. A finger anywhere else scrolls the page as usual.
    canvas.addEventListener("touchstart", event => {
        if (event.touches.length === 1 && pointAt(chartPosition(event.touches[0]), true) !== null) event.preventDefault();
    }, {
        passive: false
    });
    canvas.addEventListener("pointerdown", event => {
        if (event.button !== 0 || state.drag || !event.isPrimary) return;
        const at = chartPosition(event);
        const index = pointAt(at, event.pointerType !== "mouse");
        if (index !== null) startDrag(event, index, at);
        else state.press = at;
    });
    canvas.addEventListener("pointermove", event => {
        const at = chartPosition(event);
        if (state.drag) {
            if (event.pointerId === state.drag.id) drag(at);
            return;
        }
        if (event.pointerType !== "mouse") return;
        const hover = pointAt(at, false);
        canvas.style.cursor = hover !== null ? "grab" : isInside(at) ? "copy" : "default";
        if (hover !== state.hover) {
            state.hover = hover;
            render();
        }
    });
    canvas.addEventListener("pointerup", event => {
        if (state.drag) {
            if (event.pointerId === state.drag.id) endDrag();
            return;
        }
        const at = chartPosition(event);
        const {
            press
        } = state;
        state.press = null;
        if (!press || !isInside(at) || Math.hypot(at.x - press.x, at.y - press.y) > 8) return;
        const to = valuesAt(at);
        addPoint(to.x, to.y);
    });
    canvas.addEventListener("pointercancel", () => {
        state.press = null;
        if (state.drag) endDrag();
    });
    canvas.addEventListener("pointerleave", () => {
        if (state.drag || state.hover === null) return;
        state.hover = null;
        render();
    });
    canvas.addEventListener("keydown", onKey);
    canvas.addEventListener("focus", render);
    canvas.addEventListener("blur", render);

    $("add-point").addEventListener("click", () => {
        const steps = dragSteps();
        const spot = freeSpot(state.points, state.view);
        addPoint(roundTo(spot.x, steps.x), roundTo(spot.y, steps.y));
    });
    $("remove-point").addEventListener("click", removeSelected);
    $("undo").addEventListener("click", undo);
}

function connectOptions() {
    $("preset-select").addEventListener("change", event => {
        remember("example", {
            ...snapshot(),
            preset: "custom"
        });
        applyPreset(event.target.value);
    });
    $("dataset-points").addEventListener("input", readDataBox);
    $("generate-button").addEventListener("click", generateFromControls);
    ["show-regression", "show-mean-lines", "show-quadrants", "show-residual-lines", "show-labels"].forEach(id =>
        $(id).addEventListener("change", render));
    ["show-ellipse", "measure-spearman", "measure-kendall", "measure-distance"].forEach(id =>
        $(id).addEventListener("change", () => {
            $("rank-section").hidden = !$("measure-spearman").checked;
            update();
        }));
    $("show-residuals").addEventListener("change", event => {
        $("residual-plot").hidden = !event.target.checked;
        render();
    });
    $("contribution-details").addEventListener("toggle", renderContributions);
}

document.addEventListener("DOMContentLoaded", () => {
    refreshTheme();
    connectChart();
    connectOptions();
    // A browser may bring back old choices when the page is opened again.
    $("residual-plot").hidden = !$("show-residuals").checked;
    applyPreset(DATASETS[$("preset-select").value] ? $("preset-select").value : "study-hours");
    state.invite = state.selected !== null;
    paint();
    renderSteps();

    window.ToolShared.onThemeChange(() => {
        refreshTheme();
        paint();
    });
    new ResizeObserver(paint).observe($("canvas").parentElement);
    window.addEventListener("resize", paint);
    // Numbers drawn before the font arrived are drawn again with it.
    document.fonts?.addEventListener?.("loadingdone", paint);
    document.fonts?.ready.then(paint);
});

/* For the tests: the numbers behind the picture and where a value is on the screen. */
window.CovarianceLabDebug = {
    summarize,
    scatterDomain,
    createLinearScale: (min, max) => axisRange(min, max),
    points: () => state.points.map(point => ({
        ...point
    })),
    spot(x, y) {
        const box = $("canvas").getBoundingClientRect();
        return {
            x: box.left + plot.x(x),
            y: box.top + plot.y(y)
        };
    }
};
