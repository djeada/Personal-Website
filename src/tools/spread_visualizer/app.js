const {
    MIN_VALUES,
    gaussian,
    summarize,
    readValues,
    formatValues,
    niceStep,
    roundTo,
    ticks,
    valueRange,
    valueScale,
    binWidth,
    histogram,
    stackDots,
    distributeLabels,
    resultDecimals,
    formatFixed,
    compareSpread,
    describePull
} = window.SpreadMath;

/* `ring` is the dot that is picked when the example opens: its dataset and its place in the list. */
const DATASETS = {
    "same-center-different-spread": {
        a: [42, 44, 45, 46, 48, 49, 50, 51, 52, 54, 55, 56, 58],
        b: [30, 34, 38, 42, 46, 49, 50, 51, 54, 58, 62, 66, 70],
        axis: "Minutes",
        ring: ["a", 12],
        note: "Minutes to work: A by train, B by car. Drag the ringed dot far to the right and see what the median does."
    },
    "same-mean-different-median": {
        a: [35, 42, 45, 47, 49, 50, 51, 53, 55, 58, 65],
        b: [30, 32, 34, 36, 38, 40, 42, 44, 46, 104, 104],
        note: "Both means are 50, but half of B lies at 40 or below. Two high values make up for it."
    },
    "outlier-effect": {
        a: [45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55],
        b: [45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 95],
        ring: ["b", 10],
        note: "One high value pulls up the mean and σ of B. The median and the box hardly notice. Drag it back and compare."
    },
    "skewed-vs-symmetric": {
        a: [34, 38, 42, 46, 48, 50, 52, 54, 58, 62, 66],
        b: [30, 33, 35, 36, 38, 40, 42, 47, 55, 68, 86],
        note: "A is symmetric, so mean and median agree. B has a long tail to the right, and the mean moves toward it."
    },
    "same-iqr-different-range": {
        a: [38, 42, 44, 46, 48, 50, 52, 54, 56, 58, 62],
        b: [12, 42, 44, 46, 48, 50, 52, 54, 56, 58, 88],
        note: "The boxes, which hold the middle half, are the same. The two far values of B show up in the range and in σ."
    }
};

const KEYS = ["a", "b"];
const OWN_DATA_NOTE = "Drag any dot. Click or tap beside the dots to add a value.";
const $ = id => document.getElementById(id);
const nameOf = key => key.toUpperCase();

const state = {
    values: {
        a: [],
        b: []
    },
    axis: "Value",
    selected: null,
    hover: null,
    invite: false,
    summaries: null,
    view: null,
    densityTop: 0,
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
    const series = color => ({
        solid: color,
        bar: withAlpha(color, palette.isDark ? 0.26 : 0.2),
        box: withAlpha(color, palette.isDark ? 0.24 : 0.17),
        band: [0.22, 0.13, 0.075].map(alpha => withAlpha(color, alpha * (palette.isDark ? 1.15 : 1)))
    });
    COLORS = {
        canvas: palette.canvas,
        ink: palette.ink,
        text: palette.ink2,
        muted: palette.ink3,
        axis: palette.ruleStrong,
        frame: palette.rule,
        grid: palette.grid,
        a: series(palette.gold),
        b: series(palette.verdigris)
    };
}

function clampNumber(value, min, max, fallback) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(max, Math.max(min, parsed));
}

function plainNumber(value) {
    return String(Number(value.toPrecision(7))).replace("-", "\u2212");
}

/* Data that comes from outside the chart: an example, the generator, a text box, undo */

function setData(values, {
    axis = "Value",
    selected = null,
    preset = "custom",
    note = OWN_DATA_NOTE,
    keepText = null
} = {}) {
    KEYS.forEach(key => {
        state.values[key] = values[key].slice();
        if (key !== keepText) writeBox(key);
    });
    state.axis = axis;
    state.selected = selected;
    state.hover = null;
    state.before = null;
    state.view = null;
    $("preset-select").value = preset;
    $("plot-note").textContent = note;
    update();
}

function applyPreset(key) {
    const preset = DATASETS[key];
    if (!preset) return;
    setData(preset, {
        axis: preset.axis,
        selected: preset.ring ? {
            key: preset.ring[0],
            index: preset.ring[1]
        } : null,
        preset: key,
        note: preset.note
    });
}

/* The box shows the data again, so an old mistake in it is gone. */
function writeBox(key) {
    clearTimeout(readTimers[key]);
    $(`dataset-${key}`).value = formatValues(state.values[key]);
    showMessage(key, "");
}

function showMessage(key, error) {
    const box = $(`dataset-${key}`);
    const message = $(`message-${key}`);
    message.classList.toggle("error", Boolean(error));
    if (error) {
        box.setAttribute("aria-invalid", "true");
        message.textContent = `${error} The chart keeps the last good data.`;
    } else {
        box.removeAttribute("aria-invalid");
        message.textContent = `${state.values[key].length} values`;
    }
}

const readTimers = {};

function readBox(key) {
    clearTimeout(readTimers[key]);
    const {
        values,
        error
    } = readValues($(`dataset-${key}`).value);
    // A half-typed number is not a mistake yet, so an error waits until the typing stops.
    if (error) {
        readTimers[key] = setTimeout(() => showMessage(key, error), 600);
        return;
    }
    remember("text");
    state.values[key] = values;
    showMessage(key, "");
    state.selected = null;
    state.before = null;
    state.hover = null;
    state.view = null;
    state.axis = "Value";
    $("preset-select").value = "custom";
    $("plot-note").textContent = OWN_DATA_NOTE;
    update();
}

/* Undo */

function snapshot() {
    return {
        values: {
            a: state.values.a.slice(),
            b: state.values.b.slice()
        },
        axis: state.axis,
        selected: state.selected && {
            ...state.selected
        },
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
    if (sameBurst || !saved.values.a.length) return;
    state.history.push(saved);
    if (state.history.length > 100) state.history.shift();
    $("undo").disabled = false;
}

function undo() {
    const saved = state.history.pop();
    if (!saved) return;
    state.lastChange = "";
    $("undo").disabled = state.history.length === 0;
    setData(saved.values, saved);
}

/* Changes made on the chart */

function chartChanged(key, refit) {
    if ($("preset-select").value !== "custom") {
        $("preset-select").value = "custom";
        $("plot-note").textContent = OWN_DATA_NOTE;
    }
    state.invite = false;
    writeBox(key);
    update({
        refit
    });
}

function rememberResult(key) {
    state.before = {
        key,
        summary: state.summaries[key]
    };
}

function moveValue({
    key,
    index
}, value, refit) {
    state.values[key][index] = value;
    chartChanged(key, refit);
}

function addValue(key, value) {
    remember("add");
    rememberResult(key);
    state.values[key].push(value);
    state.selected = {
        key,
        index: state.values[key].length - 1
    };
    chartChanged(key, true);
}

function removeSelected() {
    const {
        selected
    } = state;
    if (!selected || state.values[selected.key].length <= MIN_VALUES) return;
    remember("remove");
    rememberResult(selected.key);
    state.values[selected.key].splice(selected.index, 1);
    state.selected = null;
    state.hover = null;
    chartChanged(selected.key, true);
}

function valueStep(parts) {
    const {
        range
    } = state.view;
    return niceStep((range.focusMax - range.focusMin) / parts);
}

/* Generator */

function randomNormal() {
    const u1 = Math.max(Math.random(), Number.EPSILON);
    const u2 = Math.random();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function generateDataset(shape, count, center, spread, outlierCount) {
    const values = [];
    const baseCount = shape === "outlier" ? Math.max(2, count - outlierCount) : count;

    for (let i = 0; i < baseCount; i++) {
        let value;
        if (shape === "uniform") {
            value = center + (Math.random() * 2 - 1) * spread;
        } else if (shape === "right-skewed") {
            value = center - spread * 0.6 + Math.pow(Math.random(), 2) * spread * 2.2;
        } else if (shape === "left-skewed") {
            value = center + spread * 0.6 - Math.pow(Math.random(), 2) * spread * 2.2;
        } else if (shape === "bimodal") {
            const side = i % 2 === 0 ? -1 : 1;
            value = center + side * spread * 0.75 + randomNormal() * spread * 0.22;
        } else {
            value = center + randomNormal() * spread * 0.35;
        }
        values.push(value);
    }

    if (shape === "outlier") {
        for (let i = 0; i < outlierCount; i++) {
            const side = i % 2 === 0 ? 1 : -1;
            values.push(center + side * spread * (2.2 + Math.random() * 1.3));
        }
    }

    return values
        .slice(0, count)
        .sort((a, b) => a - b)
        .map(value => Math.round(value * 10) / 10);
}

function generateFromControls() {
    const field = (name, min, max, fallback) => clampNumber($(`generate-${name}`).value, min, max, fallback);
    const key = $("generate-target").value;
    const shape = $("generate-shape");
    const values = {
        ...state.values,
        [key]: generateDataset(
            shape.value,
            Math.round(field("count", 3, 80, 15)),
            field("center", -200, 200, 50),
            field("spread", 1, 80, 10),
            Math.round(field("outliers", 0, 6, 1))
        )
    };
    remember("generate");
    $(`show-dataset-${key}`).checked = true;
    setData(values, {
        note: `Random values for ${nameOf(key)}, shape: ${shape.selectedOptions[0].textContent.toLowerCase()}. Generate again for new ones.`
    });
}

/* The view: which part of the number line the chart shows */

function shownKeys() {
    return KEYS.filter(key => $(`show-dataset-${key}`).checked);
}

function fittedView() {
    const keys = shownKeys();
    const summaries = (keys.length ? keys : KEYS).map(key => state.summaries[key]);
    const range = valueRange(summaries);
    return {
        range,
        bin: binWidth(summaries, range)
    };
}

/* The axis stays as it is while the data still fits well, so a small move does not shake the picture. */
function neededView() {
    const {
        range
    } = state.view;
    const fitted = fittedView();
    const span = range.max - range.min;
    const values = (shownKeys().length ? shownKeys() : KEYS).flatMap(key => state.values[key]);
    const fits = Math.min(...values) >= range.min + span * 0.04 && Math.max(...values) <= range.max - span * 0.04;
    const loose = fitted.range.max - fitted.range.min < span * 0.6;
    return fits && !loose && !range.compressed && !fitted.range.compressed ? {
        range,
        bin: fitted.bin
    } : fitted;
}

let viewFrame = 0;

function moveView(target) {
    cancelAnimationFrame(viewFrame);
    const from = state.view.range;
    const to = target.range;
    const still = from.min === to.min && from.max === to.max;
    if (still || from.compressed || to.compressed || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        state.view = target;
        return;
    }
    const started = performance.now();
    const step = now => {
        const t = Math.min(1, Math.max(0, (now - started) / 180));
        const eased = t * (2 - t);
        const min = from.min + (to.min - from.min) * eased;
        const max = from.max + (to.max - from.max) * eased;
        state.view = t === 1 ? target : {
            range: {
                min,
                max,
                focusMin: min,
                focusMax: max,
                compressed: false
            },
            bin: target.bin
        };
        paint();
        if (t < 1) viewFrame = requestAnimationFrame(step);
    };
    viewFrame = requestAnimationFrame(step);
}

/* The height of the density axis only grows while a dot is held, so that a curve visibly gets flatter. */
function fitDensity(refit) {
    const tallest = Math.max(...KEYS.filter(key => shownKeys().includes(key)).flatMap(key => {
        const summary = state.summaries[key];
        return [
            ...histogram(summary.values, state.view.bin).map(bar => bar.density),
            $("show-normal").checked ? gaussian(summary.mean, summary.mean, summary.std) : 0
        ];
    }), 0) * 1.08;
    if (tallest > state.densityTop || (refit && tallest < state.densityTop * 0.75)) state.densityTop = tallest;
}

function update({
    refit = true
} = {}) {
    state.summaries = {
        a: summarize(state.values.a),
        b: summarize(state.values.b)
    };
    if (!state.view) {
        cancelAnimationFrame(viewFrame);
        state.view = fittedView();
        state.densityTop = 0;
    } else if (refit) {
        moveView(neededView());
    }
    fitDensity(refit);
    render();
    announceSoon();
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
    });
}

/* A screen reader hears the result once, when the hand rests. */
let announceTimer;

function announceSoon() {
    clearTimeout(announceTimer);
    announceTimer = setTimeout(() => {
        const {
            selected,
            before
        } = state;
        const key = selected?.key ?? before?.key;
        if (!key || (!before && !keysInUse())) return;
        const summary = state.summaries[key];
        const decimals = resultDecimals(Object.values(state.summaries));
        const dot = selected ? `${nameOf(key)}: ${plainNumber(state.values[key][selected.index])}. ` : `${nameOf(key)}: `;
        $("live-status").textContent = `${dot}Mean ${formatFixed(summary.mean, decimals)}, median ${formatFixed(summary.median, decimals)}, standard deviation ${formatFixed(summary.std, decimals)}.`;
    }, 280);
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

let plot = null;

/* From top to bottom: the bars and curves, then one lane per dataset with its dots and its box plot. */
function layout(chart, keys) {
    const {
        width,
        height,
        unit
    } = chart;
    const top = 34 * unit;
    const bottom = height - 28 * unit;
    const room = bottom - top;
    const lanes = Math.max(1, keys.length);
    const lane = Math.min(150 * unit, room * (lanes === 1 ? 0.4 : 0.6) / lanes);
    const barsBottom = bottom - lane * lanes;
    // Lane heights are given for a lane of 100.
    const part = lane / 100;
    return {
        top,
        bottom,
        barsBottom,
        left: 62 * unit,
        right: width - 24 * unit,
        lanes: keys.map((key, index) => {
            const start = barsBottom + index * lane;
            return {
                key,
                top: start,
                bottom: start + lane,
                labels: start + 15 * part,
                dotsTop: start + 18 * part,
                dotsBase: start + 49 * part,
                boxTop: start + 62 * part,
                boxHeight: 17 * part,
                names: start + 92 * part
            };
        })
    };
}

function paint() {
    if (!state.summaries) return;
    const chart = surface("canvas");
    if (!chart.width) return;
    const {
        ctx,
        unit
    } = chart;
    const keys = shownKeys();
    const area = layout(chart, keys);
    if (!keys.length) {
        plot = null;
        setFont(chart, 14);
        ctx.fillStyle = COLORS.text;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("Both datasets are hidden. Switch one on below.", chart.width / 2, chart.height / 2);
        return;
    }
    const {
        range,
        bin
    } = state.view;
    setFont(chart, 13, 600);
    const nameWidth = ctx.measureText(state.axis).width;
    setFont(chart);
    const densityTicks = ticks(0, state.densityTop, Math.max(3, Math.min(6, (area.barsBottom - area.top) / (24 * unit))));
    densityTicks[0].label = "0";
    const widest = Math.max(...densityTicks.map(tick => ctx.measureText(tick.label).width), nameWidth + 9 * unit);
    area.left = Math.max(44 * unit, Math.ceil((widest + 24 * unit) / 8) * 8);
    const scale = valueScale(range, area.left, area.right);
    plot = {
        ...area,
        scale,
        dots: []
    };
    const x = scale.pixel;
    const y = density => area.barsBottom - density / state.densityTop * (area.barsBottom - area.top);

    paintAxes(chart, area, scale, densityTicks, y);
    keys.forEach(key => paintBars(chart, histogram(state.values[key], bin), key, x, y, area));
    if ($("show-normal").checked) keys.forEach(key => paintCurve(chart, key, scale, y, area));
    area.lanes.forEach(lane => paintLane(chart, lane, x, area));
    if ($("show-points").checked) paintNamedDot(chart, area);
}

function paintAxes(chart, area, scale, densityTicks, y) {
    const {
        ctx,
        unit
    } = chart;
    const x = scale.pixel;
    ctx.strokeStyle = COLORS.grid;
    const valueTicks = axisTicks(chart, scale, area);
    valueTicks.forEach(tick => thinLine(chart, x(tick.value), area.top, x(tick.value), area.bottom));
    densityTicks.forEach(tick => thinLine(chart, area.left, y(tick.value), area.right, y(tick.value)));
    ctx.strokeStyle = COLORS.axis;
    thinLine(chart, area.left, area.top, area.left, area.barsBottom);
    thinLine(chart, area.left, area.bottom, area.right, area.bottom);
    ctx.strokeStyle = COLORS.frame;
    area.lanes.forEach(lane => thinLine(chart, 0, lane.top, chart.width, lane.top));
    ctx.strokeStyle = COLORS.axis;
    thinLine(chart, area.left, area.barsBottom, area.right, area.barsBottom);

    ctx.fillStyle = COLORS.text;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    densityTicks.forEach(tick => ctx.fillText(tick.label, area.left - 9 * unit, y(tick.value)));
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    valueTicks.forEach(tick => ctx.fillText(tick.label, x(tick.value), area.bottom + 19 * unit));
    setFont(chart, 13, 600);
    ctx.fillStyle = COLORS.ink;
    ctx.textAlign = "left";
    ctx.fillText("Density", 14 * unit, 20 * unit);
    ctx.fillText(state.axis, 14 * unit, area.bottom + 19 * unit);
    setFont(chart);
    scale.breaks.forEach(px => {
        [area.barsBottom, area.bottom].forEach(line => paintBreak(chart, px, line));
    });
}

/* Two slanted strokes: the scale changes here. */
function paintBreak(chart, px, py) {
    const {
        ctx,
        unit
    } = chart;
    ctx.fillStyle = COLORS.canvas;
    ctx.fillRect(px - 3 * unit, py - 2 * unit, 6 * unit, 4 * unit);
    ctx.strokeStyle = COLORS.muted;
    ctx.lineWidth = 1.4 * unit;
    [-3, 3].forEach(shift => line(chart, px + (shift - 2) * unit, py + 6 * unit, px + (shift + 2) * unit, py - 6 * unit));
}

/* Numbers under the axis, thinned out until no two of them touch. */
function axisTicks(chart, scale, area) {
    const {
        range
    } = state.view;
    const {
        ctx,
        unit
    } = chart;
    const wanted = Math.max(3, Math.min(12, (area.right - area.left) / (74 * unit)));
    const all = ticks(range.focusMin, range.focusMax, wanted);
    if (range.compressed) {
        // One number for each squeezed end.
        const oneTick = (min, max) => [1, 2, 3, 4].map(count => ticks(min, max, count)).find(list => list.length) || [];
        if (range.min < range.focusMin) all.unshift(...oneTick(range.min, range.focusMin).slice(0, 1));
        if (range.max > range.focusMax) all.push(...oneTick(range.focusMax, range.max).slice(-1));
    }
    let end = -Infinity;
    return all.filter(tick => {
        const half = ctx.measureText(tick.label).width / 2;
        const px = scale.pixel(tick.value);
        if (px - half < end + 8 * unit || px + half > chart.width - 2) return false;
        end = px + half;
        return true;
    });
}

function paintBars(chart, bars, key, x, y, area) {
    const {
        ctx,
        unit
    } = chart;
    bars.forEach(bar => {
        const left = Math.max(area.left, x(bar.start));
        const right = Math.min(area.right, x(bar.end));
        const top = y(bar.density);
        ctx.fillStyle = COLORS[key].bar;
        ctx.fillRect(left + 1, top, Math.max(1, right - left - 2), area.barsBottom - top);
        ctx.strokeStyle = COLORS[key].solid;
        ctx.lineWidth = 1.5 * unit;
        line(chart, left + 1, top, Math.max(left + 2, right - 1), top);
    });
}

function paintCurve(chart, key, scale, y, area) {
    const {
        ctx,
        unit
    } = chart;
    const {
        mean,
        std
    } = state.summaries[key];
    if (std <= 0) return;
    const {
        min,
        max
    } = state.view.range;
    ctx.beginPath();
    // Even steps across the width, and small steps near the mean, where the curve bends.
    const places = Array.from({
        length: 121
    }, (_, i) => scale.value(area.left + (area.right - area.left) * i / 120));
    for (let i = -60; i <= 60; i++) places.push(mean + i / 15 * std);
    places.filter(value => value >= min && value <= max).sort((a, b) => a - b).forEach(value =>
        ctx.lineTo(scale.pixel(value), y(gaussian(value, mean, std))));
    ctx.strokeStyle = COLORS[key].solid;
    ctx.lineWidth = 2.25 * unit;
    ctx.stroke();
}

function paintLane(chart, lane, x, area) {
    const {
        ctx,
        unit
    } = chart;
    const {
        key
    } = lane;
    const summary = state.summaries[key];
    const color = COLORS[key];
    const inside = value => Math.max(area.left, Math.min(area.right, x(value)));

    ctx.save();
    ctx.beginPath();
    ctx.rect(area.left, area.top, area.right - area.left + 1, area.bottom - area.top);
    ctx.clip();
    if ($("show-std").checked && summary.std > 0) {
        [3, 2, 1].forEach(times => {
            const left = inside(summary.mean - times * summary.std);
            const right = inside(summary.mean + times * summary.std);
            ctx.fillStyle = color.band[times - 1];
            ctx.fillRect(left, lane.dotsTop, right - left, lane.dotsBase - lane.dotsTop);
        });
        ctx.strokeStyle = color.solid;
        [-1, 1].forEach(times => thinLine(chart, x(summary.mean + times * summary.std), lane.dotsTop, x(summary.mean + times * summary.std), lane.dotsBase));
    }
    if ($("show-mean").checked) {
        ctx.strokeStyle = color.solid;
        ctx.lineWidth = 1.5 * unit;
        line(chart, x(summary.mean), area.top, x(summary.mean), area.barsBottom);
    }
    if ($("show-median").checked) {
        ctx.strokeStyle = COLORS.ink;
        ctx.lineWidth = 1.5 * unit;
        ctx.setLineDash([4 * unit, 5 * unit]);
        line(chart, x(summary.median), area.top, x(summary.median), area.barsBottom);
        ctx.setLineDash([]);
    }
    ctx.restore();

    ctx.strokeStyle = COLORS.axis;
    thinLine(chart, area.left, lane.dotsBase, area.right, lane.dotsBase);
    if ($("show-std").checked) paintSigmaNames(chart, lane, summary, x, area);
    paintBox(chart, lane, summary, x, area);
    if ($("show-mean").checked) paintMean(chart, lane, summary, x, area);
    if ($("show-points").checked) paintDots(chart, lane, x);

    setFont(chart, 16, 600);
    ctx.fillStyle = color.solid;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(nameOf(key), 14 * unit, (lane.dotsTop + lane.dotsBase) / 2);
    setFont(chart);
}

function paintSigmaNames(chart, lane, summary, x, area) {
    const {
        ctx,
        unit
    } = chart;
    setFont(chart, 12);
    ctx.fillStyle = COLORS.text;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    if (summary.std === 0) {
        ctx.fillText("σ = 0", x(summary.mean), lane.labels);
        return;
    }
    const placed = [];
    const named = namedDot();
    if (named?.key === lane.key && $("show-points").checked) {
        // The value of the dot in hand stands here.
        const value = state.values[named.key][named.index];
        placed.push({
            px: x(value),
            half: ctx.measureText(plainNumber(value)).width / 2 + 10 * unit
        });
    }
    const touches = (a, b) => Math.abs(a.px - b.px) < a.half + b.half + 6 * unit;
    // From the inside out, always both sides, until the names no longer fit side by side.
    for (const times of [1, 2, 3]) {
        const pair = [-times, times].map(way => {
            const text = `${way < 0 ? "\u2212" : "+"}${times === 1 ? "" : times}σ`;
            return {
                text,
                value: summary.mean + way * summary.std,
                px: x(summary.mean + way * summary.std),
                half: ctx.measureText(text).width / 2
            };
        });
        const inner = placed.filter(name => name.text);
        if (touches(...pair) || pair.some(name => inner.some(other => touches(name, other)))) return;
        pair.forEach(name => {
            const inRange = name.value >= state.view.range.min && name.value <= state.view.range.max;
            const inPlot = name.px - name.half >= area.left && name.px + name.half <= area.right;
            if (!inRange || !inPlot || placed.some(other => touches(name, other))) return;
            placed.push(name);
            ctx.fillText(name.text, name.px, lane.labels);
        });
    }
}

/* The mean is the point where the dots would balance, so it is drawn as the support under them. */
function paintMean(chart, lane, summary, x, area) {
    const {
        ctx,
        unit
    } = chart;
    const px = x(summary.mean);
    const size = Math.min(8 * unit, (lane.boxTop - lane.dotsBase) * 0.75);
    ctx.beginPath();
    ctx.moveTo(px, lane.dotsBase);
    ctx.lineTo(px + size * 0.8, lane.dotsBase + size);
    ctx.lineTo(px - size * 0.8, lane.dotsBase + size);
    ctx.closePath();
    ctx.fillStyle = COLORS[lane.key].solid;
    ctx.fill();
    setFont(chart, 12);
    ctx.textBaseline = "middle";
    const width = ctx.measureText("mean").width;
    const right = px + size + 5 * unit + width < area.right;
    ctx.textAlign = right ? "left" : "right";
    edgedText(chart, "mean", px + (right ? 1 : -1) * (size + 3 * unit), lane.dotsBase + size * 0.75, COLORS.text);
}

function paintBox(chart, lane, summary, x, area) {
    const {
        ctx,
        unit
    } = chart;
    const color = COLORS[lane.key];
    const {
        boxTop,
        boxHeight
    } = lane;
    const middle = boxTop + boxHeight / 2;
    const left = x(summary.q1);
    const right = Math.max(left + 1, x(summary.q3));
    ctx.strokeStyle = color.solid;
    ctx.lineWidth = 1.75 * unit;
    line(chart, x(summary.lowerWhisker), middle, left, middle);
    line(chart, right, middle, x(summary.upperWhisker), middle);
    [summary.lowerWhisker, summary.upperWhisker].forEach(value =>
        line(chart, x(value), middle - boxHeight * 0.32, x(value), middle + boxHeight * 0.32));
    ctx.fillStyle = COLORS.canvas;
    ctx.fillRect(left, boxTop, right - left, boxHeight);
    ctx.fillStyle = color.box;
    ctx.fillRect(left, boxTop, right - left, boxHeight);
    ctx.strokeRect(left, boxTop, right - left, boxHeight);
    summary.outliers.forEach(value => ring(chart, x(value), middle, 4 * unit, color.solid, 1.5));
    const showMedian = $("show-median").checked;
    if (showMedian) {
        ctx.strokeStyle = COLORS.ink;
        ctx.lineWidth = 3 * unit;
        line(chart, x(summary.median), boxTop - 1.5 * unit, x(summary.median), boxTop + boxHeight + 1.5 * unit);
    }

    setFont(chart, 12);
    const showIqr = $("show-iqr").checked;
    const decimals = resultDecimals(Object.values(state.summaries));
    const names = [
        ["Q1", left, COLORS.text],
        showIqr ? [`IQR ${formatFixed(summary.iqr, decimals)}`, (left + right) / 2, color.solid] : showMedian ? ["median", x(summary.median), COLORS.ink] : null,
        ["Q3", right, COLORS.text]
    ].filter(Boolean).map(([text, targetX, ink]) => ({
        text,
        targetX,
        ink,
        width: ctx.measureText(text).width
    }));
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    const placed = distributeLabels(names, area.left, area.right, 7 * unit);
    placed.forEach(name => edgedText(chart, name.text, name.x, lane.names, name.ink));
    if (showIqr) {
        // The arrow runs through the box, from Q1 to Q3.
        const y = middle;
        const head = 4.5 * unit;
        ctx.strokeStyle = ctx.fillStyle = color.solid;
        ctx.lineWidth = 1.5 * unit;
        line(chart, left + 1, y, right - 1, y);
        if (right - left > 3 * head) {
            [
                [left, 1],
                [right, -1]
            ].forEach(([tip, way]) => {
                ctx.beginPath();
                ctx.moveTo(tip, y);
                ctx.lineTo(tip + way * head * 1.5, y - head * 0.7);
                ctx.lineTo(tip + way * head * 1.5, y + head * 0.7);
                ctx.fill();
            });
        }
    }
    setFont(chart);
}

/* Dots that would cover each other stand on top of each other. The dot that is being moved does not
   push the others around: they keep the places they have without it. */
function paintDots(chart, lane, x) {
    const {
        unit
    } = chart;
    const {
        key
    } = lane;
    const values = state.values[key];
    const height = lane.dotsBase - lane.dotsTop;
    const held = state.drag?.moved && state.drag.dot.key === key ? state.drag.dot.index : -1;
    const others = values.map((value, index) => index).filter(index => index !== held);
    const positions = others.map(index => x(values[index]));
    let radius = Math.min(6.5 * unit, height * 0.24);
    let levels;
    // Smaller dots when the highest pile would not fit into the lane.
    for (;;) {
        levels = stackDots(positions, radius * 1.9);
        if ((Math.max(0, ...levels) + 1) * radius * 1.9 <= height + radius * 0.5 || radius < 2.2 * unit) break;
        radius *= 0.9;
    }
    const step = Math.min(radius * 1.9, (height - radius * 1.9) / Math.max(1, ...levels));
    const spots = others.map((index, i) => ({
        key,
        index,
        x: positions[i],
        y: lane.dotsBase - radius - 1.5 * unit - levels[i] * step,
        radius
    }));
    if (held >= 0) {
        const px = x(values[held]);
        const size = Math.max(radius, 5 * unit);
        spots.push({
            key,
            index: held,
            x: px,
            y: lane.dotsBase - size - 1.5 * unit,
            radius: size
        });
        const startX = x(state.drag.from);
        chart.ctx.setLineDash([3 * unit, 3 * unit]);
        ring(chart, startX, state.drag.startY, radius, COLORS.muted, 1.25);
        chart.ctx.setLineDash([]);
    }
    spots.forEach(spot => {
        const hovered = isSame(spot, state.hover) && !state.drag;
        dot(chart, spot.x, spot.y, spot.radius * (hovered ? 1.2 : 1), COLORS[key].solid);
    });
    plot.dots.push(...spots);
}

function isSame(spot, other) {
    return Boolean(other) && spot.key === other.key && spot.index === other.index;
}

/* The dot whose value is written beside it: the one in hand, under the mouse or moved with the keys. */
function namedDot() {
    return state.drag?.dot ?? state.hover ?? (keysInUse() ? state.selected : null);
}

/* The ring around the chosen dot and the value of the dot in hand, above everything else. */
function paintNamedDot(chart, area) {
    const {
        unit
    } = chart;
    const chosen = plot.dots.find(spot => isSame(spot, state.selected));
    if (chosen) {
        dot(chart, chosen.x, chosen.y, chosen.radius * 1.08, COLORS[chosen.key].solid);
        ring(chart, chosen.x, chosen.y, chosen.radius + 4 * unit, COLORS.ink);
        if (state.invite) inviteArrows(chart, chosen.x, chosen.y, chosen.radius + 9 * unit);
    }
    const named = namedDot();
    const spot = named && plot.dots.find(item => isSame(item, named));
    if (spot) valueTag(chart, area, spot, plainNumber(state.values[spot.key][spot.index]));
}

/* Two small arrows beside a dot say that it can be moved. */
function inviteArrows(chart, x, y, reach) {
    const {
        ctx,
        unit
    } = chart;
    const size = 5 * unit;
    ctx.fillStyle = COLORS.ink;
    [-1, 1].forEach(way => {
        const covered = plot.dots.some(spot => (spot.x - x) * way > 0 && Math.abs(spot.x - x) < reach + size + spot.radius && Math.abs(spot.y - y) < spot.radius);
        if (covered) return;
        ctx.beginPath();
        ctx.moveTo(x + way * (reach + size), y);
        ctx.lineTo(x + way * reach, y - size);
        ctx.lineTo(x + way * reach, y + size);
        ctx.fill();
    });
}

/* The value of a dot in a small box above it. */
function valueTag(chart, area, spot, text) {
    const {
        ctx,
        unit
    } = chart;
    setFont(chart, 13, 600);
    const width = ctx.measureText(text).width + 14 * unit;
    const height = 23 * unit;
    const reach = spot.radius + (state.drag?.touch ? 34 : 11) * unit;
    const left = Math.max(area.left + 3, Math.min(area.right - width - 3, spot.x - width / 2));
    const top = spot.y - reach - height;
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

/* Results beside and below the chart */

function renderResult() {
    const {
        summaries,
        before
    } = state;
    const decimals = resultDecimals(Object.values(summaries));
    const show = value => formatFixed(value, decimals);
    const shown = shownKeys();
    let longest = 0;
    KEYS.forEach(key => {
        const row = document.querySelector(`#result-table [data-series="${key}"]`);
        row.classList.toggle("is-hidden", !shown.includes(key));
        ["mean", "median", "std"].forEach((name, i) => {
            const cell = row.cells[i + 1];
            const text = show(summaries[key][name]);
            cell.firstElementChild.textContent = text;
            longest = Math.max(longest, text.length);
            let change = "";
            if (before?.key === key) {
                const difference = Number(show(summaries[key][name]).replace("\u2212", "-")) - Number(show(before.summary[name]).replace("\u2212", "-"));
                const size = formatFixed(Math.abs(difference), decimals);
                change = !Number.isFinite(difference) ? "" : Number(size) === 0 ? "same" : `${difference > 0 ? "+" : "\u2212"}${size}`;
            }
            cell.lastElementChild.textContent = change;
            cell.lastElementChild.classList.toggle("is-change", change !== "" && change !== "same");
        });
    });
    // All numbers of the table have one size, and it depends on the longest one.
    $("result-table").classList.toggle("has-long", longest === 5 || longest === 6);
    $("result-table").classList.toggle("has-longest", longest > 6);
    const {
        a,
        b
    } = summaries;
    if (shown.length === 1) {
        const only = summaries[shown[0]];
        $("result-reading").textContent = `${nameOf(shown[0])} has ${only.n} values between ${plainNumber(only.min)} and ${plainNumber(only.max)}.`;
    } else {
        $("result-reading").textContent = compareSpread(a, b, decimals);
    }
    const listed = shown.length ? shown : KEYS;
    const pull = listed.map(key => describePull(nameOf(key), summaries[key])).filter(Boolean)[0];
    const distances = listed.map(key => `${show(summaries[key].std)} in ${nameOf(key)}`).join(" and ");
    $("result-meaning").textContent = pull || `σ is the typical distance from the mean: about ${distances}.`;
}

function renderPointBar() {
    const {
        selected
    } = state;
    const values = selected && state.values[selected.key];
    const enough = values && values.length > MIN_VALUES;
    $("remove-point").disabled = !enough;
    $("add-point").disabled = shownKeys().length === 0;
    if (!selected) {
        $("point-info").textContent = "Pick a dot to see how much it matters.";
        return;
    }
    const decimals = resultDecimals(Object.values(state.summaries));
    const start = `${nameOf(selected.key)}: ${plainNumber(values[selected.index])}.`;
    if (!enough) {
        $("point-info").textContent = `${start} At least ${MIN_VALUES} values are needed.`;
        return;
    }
    const rest = summarize(values.filter((_, index) => index !== selected.index));
    $("point-info").textContent = `${start} Without it, mean ${formatFixed(rest.mean, decimals)} and σ ${formatFixed(rest.std, decimals)}.`;
}

function renderStats() {
    const decimals = Math.min(6, resultDecimals(Object.values(state.summaries)) + 1);
    const show = value => formatFixed(value, decimals);
    const exact = value => plainNumber(Number(value.toFixed(Math.max(decimals, 4))));
    const keys = shownKeys();
    const head = keys.map(key => `<th scope="col"><i class="swatch-${key}"></i>${nameOf(key)}</th>`).join("");
    const card = (title, rows, note = "") => `
        <article class="stat-card">
            <h3>${title}</h3>
            <table class="stat-table">
                <thead><tr><td></td>${head}</tr></thead>
                <tbody>${rows.map(([name, read]) => `<tr><th scope="row">${name}</th>${keys.map(key => `<td>${read(state.summaries[key])}</td>`).join("")}</tr>`).join("")}</tbody>
            </table>
            ${note ? `<p>${note}</p>` : ""}
        </article>`;
    $("stats-grid").innerHTML = !keys.length ? "" : card("Center", [
        ["Number of values n", s => s.n],
        ["Mean", s => show(s.mean)],
        ["Median", s => show(s.median)],
        ["Mean − σ", s => show(s.mean - s.std)],
        ["Mean + σ", s => show(s.mean + s.std)]
    ]) + card("Five numbers of the box plot", [
        ["Smallest value", s => exact(s.min)],
        ["Q1, a quarter lies below", s => show(s.q1)],
        ["Median, half lies below", s => show(s.median)],
        ["Q3, three quarters lie below", s => show(s.q3)],
        ["Largest value", s => exact(s.max)]
    ]) + card("Spread", [
        ["Standard deviation σ", s => show(s.std)],
        ["Range, largest − smallest", s => exact(s.max - s.min)],
        ["IQR, Q3 − Q1", s => show(s.iqr)],
        ["Outliers", s => s.outliers.length ? s.outliers.map(exact).join("<br />") : "none"]
    ], "σ is the sample standard deviation, which divides by n − 1.");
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

function dotAt({
    x,
    y
}, touch) {
    let best = null;
    let nearest = touch ? TOUCH_REACH : 12;
    (plot?.dots || []).forEach(spot => {
        const distance = Math.hypot(spot.x - x, spot.y - y) - (isSame(spot, state.selected) ? 2 : 0);
        if (distance <= nearest) {
            nearest = distance;
            best = spot;
        }
    });
    return best;
}

/* The lane of dots at this height, where a click adds a value. */
function laneAt({
    x,
    y
}) {
    if (!plot || !$("show-points").checked || x < plot.left || x > plot.right) return null;
    return plot.lanes.find(lane => y >= lane.dotsTop - 6 && y <= lane.dotsBase + 4) || null;
}

function valueAt(px) {
    const inside = Math.max(plot.left, Math.min(plot.right, px));
    return roundTo(plot.scale.value(inside), valueStep(900));
}

function select(spot) {
    state.selected = {
        key: spot.key,
        index: spot.index
    };
    state.invite = false;
    render();
}

function startDrag(event, spot, at) {
    state.drag = {
        id: event.pointerId,
        dot: {
            key: spot.key,
            index: spot.index
        },
        touch: event.pointerType !== "mouse",
        saved: snapshot(),
        from: state.values[spot.key][spot.index],
        startY: spot.y,
        // The dot keeps its distance from the finger instead of jumping under it.
        offset: spot.x - at.x,
        start: at,
        moved: false
    };
    state.selected = {
        ...state.drag.dot
    };
    $("canvas").setPointerCapture(event.pointerId);
    $("canvas").style.cursor = "grabbing";
    render();
}

function drag(at) {
    const move = state.drag;
    if (!move.moved) {
        if (Math.abs(at.x - move.start.x) < 3) return;
        move.moved = true;
        remember("drag", move.saved);
        rememberResult(move.dot.key);
    }
    moveValue(move.dot, valueAt(at.x + move.offset), false);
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

/* All visible dots in reading order: dataset A from left to right, then dataset B. */
function pickNeighbour(step) {
    const order = shownKeys().flatMap(key => state.values[key]
        .map((value, index) => ({
            key,
            index,
            value
        }))
        .sort((a, b) => a.value - b.value || a.index - b.index));
    if (!order.length) return;
    const place = order.findIndex(spot => isSame(spot, state.selected));
    select(order[place < 0 ? 0 : (place + step + order.length) % order.length]);
    announceSoon();
}

/* The dot of the other dataset that is nearest to the chosen one. */
function pickOtherSet() {
    const {
        selected
    } = state;
    const other = shownKeys().find(key => key !== selected?.key);
    if (!selected || !other) return pickNeighbour(1);
    const value = state.values[selected.key][selected.index];
    const distances = state.values[other].map(item => Math.abs(item - value));
    select({
        key: other,
        index: distances.indexOf(Math.min(...distances))
    });
    announceSoon();
}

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
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        pickOtherSet();
    } else if (event.key === "Delete" || event.key === "Backspace") {
        removeSelected();
    } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        if (!state.selected || !shownKeys().includes(state.selected.key)) pickNeighbour(1);
        if (!state.selected) return;
        const {
            key,
            index
        } = state.selected;
        const step = valueStep(100);
        const way = (event.key === "ArrowRight" ? 1 : -1) * (event.shiftKey ? 10 : 1);
        if (state.lastChange !== "key" || Date.now() - state.lastChangeAt > 1200 || state.before?.key !== key) rememberResult(key);
        remember("key");
        moveValue(state.selected, roundTo(state.values[key][index] + way * step, step), true);
    } else {
        return;
    }
    event.preventDefault();
}

function connectChart() {
    const canvas = $("canvas");
    // A finger on a dot moves the dot. A finger anywhere else scrolls the page as usual.
    canvas.addEventListener("touchstart", event => {
        if (event.touches.length === 1 && dotAt(chartPosition(event.touches[0]), true)) event.preventDefault();
    }, {
        passive: false
    });
    canvas.addEventListener("pointerdown", event => {
        if (event.button !== 0 || state.drag || !event.isPrimary) return;
        const at = chartPosition(event);
        const spot = dotAt(at, event.pointerType !== "mouse");
        if (spot) startDrag(event, spot, at);
        else state.press = at;
    });
    canvas.addEventListener("pointermove", event => {
        const at = chartPosition(event);
        if (state.drag) {
            if (event.pointerId === state.drag.id) drag(at);
            return;
        }
        if (event.pointerType !== "mouse") return;
        const hover = dotAt(at, false);
        canvas.style.cursor = hover ? "grab" : laneAt(at) ? "copy" : "default";
        if (Boolean(hover) !== Boolean(state.hover) || (hover && !isSame(hover, state.hover))) {
            state.hover = hover && {
                key: hover.key,
                index: hover.index
            };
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
        if (!press || Math.hypot(at.x - press.x, at.y - press.y) > 8) return;
        const lane = laneAt(at);
        if (lane) addValue(lane.key, valueAt(at.x));
    });
    canvas.addEventListener("pointercancel", () => {
        state.press = null;
        if (state.drag) endDrag();
    });
    canvas.addEventListener("pointerleave", () => {
        if (state.drag || !state.hover) return;
        state.hover = null;
        render();
    });
    canvas.addEventListener("keydown", onKey);
    canvas.addEventListener("focus", render);
    canvas.addEventListener("blur", render);

    $("add-point").addEventListener("click", () => {
        const shown = shownKeys();
        const key = shown.includes(state.selected?.key) ? state.selected.key : shown[0];
        const {
            range
        } = state.view;
        // Half way from the mean to the end of the axis: far enough to see what one value does.
        addValue(key, roundTo(state.summaries[key].mean + (range.focusMax - state.summaries[key].mean) * 0.5, valueStep(100)));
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
    KEYS.forEach(key => {
        $(`dataset-${key}`).addEventListener("input", () => readBox(key));
        $(`show-dataset-${key}`).addEventListener("change", () => {
            if (state.selected && !shownKeys().includes(state.selected.key)) state.selected = null;
            state.view = null;
            update();
        });
    });
    $("generate-button").addEventListener("click", generateFromControls);
    ["show-mean", "show-median", "show-std", "show-points", "show-iqr"].forEach(id => $(id).addEventListener("change", render));
    $("show-normal").addEventListener("change", () => update());
}

document.addEventListener("DOMContentLoaded", () => {
    refreshTheme();
    connectChart();
    connectOptions();
    // A browser may bring back old choices when the page is opened again.
    applyPreset(DATASETS[$("preset-select").value] ? $("preset-select").value : "same-center-different-spread");
    state.invite = state.selected !== null;
    paint();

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

/* For the tests: the data, and where the dots are on the screen. */
window.SpreadLabDebug = {
    values: () => ({
        a: state.values.a.slice(),
        b: state.values.b.slice()
    }),
    range: () => state.view.range,
    dot(key, index) {
        const box = $("canvas").getBoundingClientRect();
        const spot = plot.dots.find(item => item.key === key && item.index === index);
        return {
            x: box.left + spot.x,
            y: box.top + spot.y
        };
    },
    screenX: value => $("canvas").getBoundingClientRect().left + plot.scale.pixel(value)
};
