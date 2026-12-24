/* Mean, median, standard deviation and quartiles, and the helpers that read data and lay out the axis. */
(function(root) {
    "use strict";

    const MINUS = "\u2212";
    const MIN_VALUES = 2;
    const sum = values => values.reduce((total, value) => total + value, 0);

    function mean(values) {
        return sum(values) / values.length;
    }

    /* Sample standard deviation: the squared distances are divided by n - 1. */
    function sampleStd(values, avg = mean(values)) {
        // Equal values have no spread, whatever rounding does to their mean.
        if (values.length < 2 || values.every(value => value === values[0])) return 0;
        return Math.sqrt(sum(values.map(value => (value - avg) ** 2)) / (values.length - 1));
    }

    function gaussian(x, avg, std) {
        if (std <= 0) return 0;
        return Math.exp(-0.5 * ((x - avg) / std) ** 2) / (std * Math.sqrt(2 * Math.PI));
    }

    function quantile(sortedValues, p) {
        const index = (sortedValues.length - 1) * p;
        const lower = Math.floor(index);
        const weight = index - lower;
        return weight === 0 ? sortedValues[lower] : sortedValues[lower] * (1 - weight) + sortedValues[lower + 1] * weight;
    }

    function summarize(values) {
        const sorted = values.slice().sort((a, b) => a - b);
        const avg = mean(sorted);
        const q1 = quantile(sorted, 0.25);
        const q3 = quantile(sorted, 0.75);
        const iqr = q3 - q1;
        const lowFence = q1 - 1.5 * iqr;
        const highFence = q3 + 1.5 * iqr;
        const inside = sorted.filter(value => value >= lowFence && value <= highFence);
        const typical = inside.length ? inside : sorted;
        return {
            values,
            sorted,
            n: sorted.length,
            min: sorted[0],
            max: sorted[sorted.length - 1],
            mean: avg,
            std: sampleStd(sorted, avg),
            q1,
            median: quantile(sorted, 0.5),
            q3,
            iqr,
            lowFence,
            highFence,
            lowerWhisker: typical[0],
            upperWhisker: typical[typical.length - 1],
            outliers: sorted.filter(value => value < lowFence || value > highFence)
        };
    }

    /* Reads one text box. Returns { values, error }: values is null when the text cannot be used. */
    function readValues(raw) {
        const parts = String(raw).split(/[\s,;]+/).filter(Boolean);
        const wrong = parts.find(part => !Number.isFinite(Number(part)));
        if (wrong !== undefined) {
            const shown = wrong.length > 16 ? `${wrong.slice(0, 16)}...` : wrong;
            return {
                values: null,
                error: `"${shown}" is not a number.`
            };
        }
        if (parts.length < MIN_VALUES) {
            return {
                values: null,
                error: `At least ${MIN_VALUES} values are needed. There ${parts.length === 1 ? "is 1" : "are none"} now.`
            };
        }
        return {
            values: parts.map(Number),
            error: ""
        };
    }

    function formatValues(values) {
        return values.map(value => String(Number(value.toPrecision(12)))).join(", ");
    }

    /* The next step of 1, 2 or 5 times a power of ten that is not smaller than the given one. */
    function niceStep(rawStep) {
        if (!Number.isFinite(rawStep) || rawStep <= 0) return 1;
        const power = Math.floor(Math.log10(rawStep) + 1e-9);
        const lead = rawStep / 10 ** power;
        const digit = lead <= 1 + 1e-9 ? 1 : lead <= 2 + 1e-9 ? 2 : lead <= 5 + 1e-9 ? 5 : 10;
        return power < 0 ? digit / 10 ** -power : digit * 10 ** power;
    }

    function stepDecimals(step) {
        return Math.min(12, Math.max(0, -Math.floor(Math.log10(step) + 1e-9)));
    }

    function roundTo(value, step) {
        const rounded = Number((Math.round(value / step) * step).toFixed(stepDecimals(step)));
        return rounded === 0 ? 0 : rounded;
    }

    /* 71000000 as 7.1 × 10⁷, which reads better than 7.1e+7. */
    function scientific(value, digits) {
        const [lead, power] = value.toExponential(digits).replace("-", MINUS).split("e");
        const raised = String(Number(power.replace(MINUS, "-"))).replace(/[-\d]/g, sign => "⁻⁰¹²³⁴⁵⁶⁷⁸⁹" ["-0123456789".indexOf(sign)]);
        return `${lead}×10${raised}`;
    }

    function ticks(min, max, targetCount) {
        const step = niceStep((max - min) / Math.max(1, targetCount));
        const decimals = stepDecimals(step);
        const values = [];
        for (let i = Math.ceil(min / step - 1e-9); i * step <= max + step * 1e-9; i++) {
            const value = roundTo(i * step, step);
            values.push({
                value,
                label: Math.abs(value) >= 1e7 ? scientific(value) : value.toFixed(decimals).replace("-", MINUS)
            });
        }
        return values;
    }

    const ROOM = 0.2;
    const TAIL_SHARE = 0.15;

    /* The part of the number line that the chart shows. There is room at both ends to pull a value further
       out. When single values lie so far away that the rest would shrink to a stripe, the middle keeps
       most of the width and the far ends are squeezed. The chart marks the two breaks. */
    function valueRange(summaries) {
        const rawMin = Math.min(...summaries.map(item => item.min));
        const rawMax = Math.max(...summaries.map(item => item.max));
        const spread = rawMax - rawMin || Math.abs(rawMax) * 0.1 || 1;
        const step = niceStep(spread * (1 + 2 * ROOM) / 8);
        const min = roundTo(Math.floor((rawMin - spread * ROOM) / step + 1e-9) * step, step);
        const max = roundTo(Math.ceil((rawMax + spread * ROOM) / step - 1e-9) * step, step);

        const middle = summaries.flatMap(item => [item.lowerWhisker, item.upperWhisker, item.mean, item.median, item.q1, item.q3]);
        const low = Math.min(...middle);
        const high = Math.max(...middle);
        const pad = (high - low) * 0.22 || spread * 0.03;
        const focusMin = Math.max(min, low - pad);
        const focusMax = Math.min(max, high + pad);
        const compressed = spread / (focusMax - focusMin) > 5;
        if (!compressed) {
            return {
                min,
                max,
                compressed,
                focusMin: min,
                focusMax: max
            };
        }
        // Only a side with far values gets a squeezed end. The other side stops where the data stops.
        return {
            min: focusMin > rawMin ? min : focusMin,
            max: focusMax < rawMax ? max : focusMax,
            compressed,
            focusMin,
            focusMax
        };
    }

    /* Pixels for values and back. With a break the line has up to three pieces, each with its own scale. */
    function valueScale(range, left, right) {
        const width = right - left;
        const lowTail = range.focusMin > range.min ? width * TAIL_SHARE : 0;
        const highTail = range.focusMax < range.max ? width * TAIL_SHARE : 0;
        const pieces = [
            [range.min, range.focusMin, left, left + lowTail],
            [range.focusMin, range.focusMax, left + lowTail, right - highTail],
            [range.focusMax, range.max, right - highTail, right]
        ].filter(([from, to]) => to > from);
        const pixel = value => {
            const [from, to, start, end] = pieces.find(piece => value <= piece[1]) || pieces[pieces.length - 1];
            return start + (value - from) / (to - from) * (end - start);
        };
        const value = px => {
            const [from, to, start, end] = pieces.find(piece => px <= piece[3]) || pieces[pieces.length - 1];
            return from + (px - start) / (end - start) * (to - from);
        };
        return {
            pixel,
            value,
            breaks: pieces.slice(1).map(piece => piece[2])
        };
    }

    /* Bars of one width, each centered on a multiple of that width. */
    function binWidth(summaries, range) {
        const n = Math.max(...summaries.map(item => item.n));
        const count = Math.max(8, Math.min(18, Math.ceil(Math.sqrt(n) * 3)));
        const low = Math.max(range.focusMin, Math.min(...summaries.map(item => item.min)));
        const high = Math.min(range.focusMax, Math.max(...summaries.map(item => item.max)));
        return niceStep((high - low) / count || (range.max - range.min) / count);
    }

    /* The area of all bars together is 1, like the area under the normal curve. */
    function histogram(values, width) {
        const counts = new Map();
        values.forEach(value => {
            const place = Math.floor(value / width + 0.5);
            counts.set(place, (counts.get(place) || 0) + 1);
        });
        return [...counts].sort((a, b) => a[0] - b[0]).map(([place, count]) => ({
            start: (place - 0.5) * width,
            end: (place + 0.5) * width,
            count,
            density: count / values.length / width
        }));
    }

    /* Rows for dots that would overlap: each dot takes the lowest row where it has room. */
    function stackDots(positions, size) {
        const rows = [];
        const levels = Array(positions.length);
        positions
            .map((px, index) => [px, index])
            .sort((a, b) => a[0] - b[0] || a[1] - b[1])
            .forEach(([px, index]) => {
                let level = rows.findIndex(last => px - last >= size);
                if (level < 0) level = rows.length;
                rows[level] = px;
                levels[index] = level;
            });
        return levels;
    }

    /* Moves labels sideways until they no longer overlap, and keeps their order. */
    function distributeLabels(labels, minX, maxX, gap = 6) {
        const ordered = labels
            .map((label, index) => ({
                ...label,
                index,
                x: Math.max(minX + label.width / 2, Math.min(maxX - label.width / 2, label.targetX))
            }))
            .sort((a, b) => a.targetX - b.targetX || a.index - b.index);
        const distance = (a, b) => (a.width + b.width) / 2 + gap;
        for (let i = 1; i < ordered.length; i++) {
            ordered[i].x = Math.max(ordered[i].x, ordered[i - 1].x + distance(ordered[i - 1], ordered[i]));
        }
        const last = ordered[ordered.length - 1];
        if (last) last.x = Math.min(last.x, maxX - last.width / 2);
        for (let i = ordered.length - 2; i >= 0; i--) {
            ordered[i].x = Math.min(ordered[i].x, ordered[i + 1].x - distance(ordered[i], ordered[i + 1]));
        }
        return ordered.sort((a, b) => a.index - b.index);
    }

    /* How many decimals the results need: enough to see the standard deviation change. */
    function resultDecimals(summaries) {
        const spreads = summaries.map(item => item.std).filter(std => std > 0);
        const size = spreads.length ? Math.min(...spreads) : 1;
        if (size >= 100) return 0;
        return size >= 1 ? 1 : Math.min(6, 1 - Math.floor(Math.log10(size)));
    }

    function formatFixed(value, decimals) {
        if (!Number.isFinite(value)) return "n/a";
        if (Math.abs(value) >= 1e6) return scientific(value, 1);
        const text = value.toFixed(decimals);
        return Number(text) === 0 ? (0).toFixed(decimals) : text.replace("-", MINUS);
    }

    /* The two datasets compared in one sentence. */
    function compareSpread(a, b, decimals = resultDecimals([a, b])) {
        const show = value => formatFixed(value, decimals);
        const larger = Math.max(a.std, b.std);
        const smaller = Math.min(a.std, b.std);
        const gap = b.mean - a.mean;
        const sameMean = Math.abs(gap) <= larger * 0.05;
        const center = sameMean ?
            (show(a.mean) === show(b.mean) ? "Same mean" : "Almost the same mean") :
            `The mean of B is ${show(Math.abs(gap))} ${gap > 0 ? "higher" : "lower"}`;
        const ratio = smaller > 0 ? larger / smaller : Infinity;
        if (larger === 0) return `${center}, and neither has any spread.`;
        if (ratio < 1.1) return `${center}, and both are spread out about equally.`;
        const wide = b.std > a.std ? "B" : "A";
        const narrow = wide === "B" ? "A" : "B";
        const joined = sameMean ? "but" : "and";
        if (ratio === Infinity) return `${center}, ${joined} only ${wide} has any spread.`;
        const times = ratio >= 10 ? ratio.toFixed(0) : ratio.toFixed(1).replace(".0", "");
        return `${center}, ${joined} ${wide} is ${times} times as spread out as ${narrow}.`;
    }

    /* Where single high or low values pull the mean away from the median. */
    function describePull(name, summary) {
        const gap = summary.mean - summary.median;
        if (summary.std === 0 || Math.abs(gap) < 0.2 * summary.std) return "";
        return `In ${name}, ${gap > 0 ? "high" : "low"} values pull the mean ${gap > 0 ? "above" : "below"} the median.`;
    }

    const api = {
        MIN_VALUES,
        mean,
        sampleStd,
        gaussian,
        quantile,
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
        scientific,
        describePull
    };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else root.SpreadMath = api;
})(typeof window !== "undefined" ? window : this);
