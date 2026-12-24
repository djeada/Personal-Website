/* Correlation, covariance, regression and rank measures, and the helpers that read data and lay out axes. */
(function(root) {
    "use strict";

    const MINUS = "\u2212";
    const MIN_POINTS = 3;

    function mean(values) {
        return values.reduce((sum, value) => sum + value, 0) / values.length;
    }

    function sampleVariance(values, avg) {
        // Equal values have no spread, whatever rounding does to their mean.
        if (values.length < 2 || values.every(value => value === values[0])) return 0;
        return values.reduce((sum, value) => sum + Math.pow(value - avg, 2), 0) / (values.length - 1);
    }

    function sampleStd(values, avg) {
        return Math.sqrt(sampleVariance(values, avg));
    }

    function sampleCovariance(xs, ys, meanX, meanY) {
        if (xs.length < 2) return 0;
        let total = 0;
        for (let i = 0; i < xs.length; i++) {
            total += (xs[i] - meanX) * (ys[i] - meanY);
        }
        return total / (xs.length - 1);
    }

    function pearson(cov, stdX, stdY) {
        if (stdX === 0 || stdY === 0) return Number.NaN;
        return cov / (stdX * stdY);
    }

    function ranks(values) {
        const ordered = values
            .map((value, index) => ({
                value,
                index
            }))
            .sort((a, b) => a.value - b.value);
        const result = Array(values.length);

        for (let i = 0; i < ordered.length;) {
            let j = i + 1;
            while (j < ordered.length && ordered[j].value === ordered[i].value) j++;
            const avgRank = (i + 1 + j) / 2;
            for (let k = i; k < j; k++) result[ordered[k].index] = avgRank;
            i = j;
        }

        return result;
    }

    function tiedRankGroups(values, assignedRanks) {
        const groups = new Map();
        values.forEach((value, index) => {
            if (!groups.has(value)) groups.set(value, []);
            groups.get(value).push(index);
        });
        return [...groups.entries()]
            .filter(([, indices]) => indices.length > 1)
            .map(([value, indices]) => ({
                value,
                count: indices.length,
                averageRank: assignedRanks[indices[0]]
            }));
    }

    function kendallTauB(xs, ys) {
        let concordant = 0;
        let discordant = 0;
        let tiesX = 0;
        let tiesY = 0;
        let tiesBoth = 0;

        for (let i = 0; i < xs.length - 1; i++) {
            for (let j = i + 1; j < xs.length; j++) {
                const dx = xs[j] - xs[i];
                const dy = ys[j] - ys[i];
                if (dx === 0 && dy === 0) tiesBoth++;
                else if (dx === 0) tiesX++;
                else if (dy === 0) tiesY++;
                else if (dx * dy > 0) concordant++;
                else discordant++;
            }
        }

        const denominator = Math.sqrt(
            (concordant + discordant + tiesX) * (concordant + discordant + tiesY)
        );
        return {
            value: denominator === 0 ? Number.NaN : (concordant - discordant) / denominator,
            concordant,
            discordant,
            tiesX,
            tiesY,
            tiesBoth,
            denominator,
            totalPairs: xs.length * (xs.length - 1) / 2
        };
    }

    function doubleCenteredDistances(values) {
        const n = values.length;
        const distances = Array.from({
                length: n
            }, (_, i) =>
            Array.from({
                length: n
            }, (_, j) => Math.abs(values[i] - values[j]))
        );
        const rowMeans = distances.map(row => row.reduce((sum, value) => sum + value, 0) / n);
        const grandMean = rowMeans.reduce((sum, value) => sum + value, 0) / n;
        const centered = distances.map((row, i) =>
            row.map((value, j) => value - rowMeans[i] - rowMeans[j] + grandMean)
        );
        return {
            distances,
            rowMeans,
            grandMean,
            centered
        };
    }

    function distanceCorrelation(xs, ys) {
        const centeredX = doubleCenteredDistances(xs);
        const centeredY = doubleCenteredDistances(ys);
        const nSquared = xs.length * xs.length;
        let crossSum = 0;
        let squareSumX = 0;
        let squareSumY = 0;

        for (let i = 0; i < xs.length; i++) {
            for (let j = 0; j < xs.length; j++) {
                const a = centeredX.centered[i][j];
                const b = centeredY.centered[i][j];
                crossSum += a * b;
                squareSumX += a * a;
                squareSumY += b * b;
            }
        }

        const covarianceSquared = Math.max(0, crossSum / nSquared);
        const varianceXSquared = Math.max(0, squareSumX / nSquared);
        const varianceYSquared = Math.max(0, squareSumY / nSquared);
        const denominator = Math.sqrt(varianceXSquared * varianceYSquared);
        const correlationSquared = denominator === 0 ?
            Number.NaN :
            Math.max(0, Math.min(1, covarianceSquared / denominator));

        return {
            value: Number.isFinite(correlationSquared) ? Math.sqrt(correlationSquared) : Number.NaN,
            correlationSquared,
            covarianceSquared,
            varianceXSquared,
            varianceYSquared,
            crossSum,
            squareSumX,
            squareSumY,
            nSquared,
            grandMeanX: centeredX.grandMean,
            grandMeanY: centeredY.grandMean
        };
    }

    function summarize(points, measures = {}) {
        const xs = points.map(point => point.x);
        const ys = points.map(point => point.y);
        const sumX = xs.reduce((sum, value) => sum + value, 0);
        const sumY = ys.reduce((sum, value) => sum + value, 0);
        const meanX = mean(xs);
        const meanY = mean(ys);
        const deviations = points.map((point, index) => {
            const dx = point.x - meanX;
            const dy = point.y - meanY;
            return {
                index,
                x: point.x,
                y: point.y,
                dx,
                dy,
                crossProduct: dx * dy,
                squareX: dx * dx,
                squareY: dy * dy
            };
        });
        const sumCrossProducts = deviations.reduce((sum, row) => sum + row.crossProduct, 0);
        const sumSquaresX = deviations.reduce((sum, row) => sum + row.squareX, 0);
        const sumSquaresY = deviations.reduce((sum, row) => sum + row.squareY, 0);
        const varianceX = sampleVariance(xs, meanX);
        const varianceY = sampleVariance(ys, meanY);
        const stdX = Math.sqrt(varianceX);
        const stdY = Math.sqrt(varianceY);
        const cov = sampleCovariance(xs, ys, meanX, meanY);
        const r = pearson(cov, stdX, stdY);
        const slope = varianceX === 0 ? 0 : cov / varianceX;
        const intercept = meanY - slope * meanX;
        const fittedValues = points.map(point => slope * point.x + intercept);
        const residuals = points.map((point, index) => point.y - fittedValues[index]);
        const residualMean = mean(residuals);
        const sse = residuals.reduce((sum, value) => sum + value * value, 0);
        const sst = ys.reduce((sum, value) => sum + Math.pow(value - meanY, 2), 0);
        const r2 = sst === 0 ? Number.NaN : 1 - sse / sst;
        let rankX = [];
        let rankY = [];
        let rankMeanX = Number.NaN;
        let rankMeanY = Number.NaN;
        let rankCov = Number.NaN;
        let rankStdX = Number.NaN;
        let rankStdY = Number.NaN;
        let rankSlope = Number.NaN;
        let rankIntercept = Number.NaN;
        let spearman = Number.NaN;
        let spearmanShortcut = Number.NaN;
        let rankDeviations = [];
        let rankTiesX = [];
        let rankTiesY = [];
        let sumRankCrossProducts = Number.NaN;
        let sumRankSquaresX = Number.NaN;
        let sumRankSquaresY = Number.NaN;
        let sumRankDifferencesSquared = Number.NaN;
        if (measures.spearman) {
            rankX = ranks(xs);
            rankY = ranks(ys);
            rankMeanX = mean(rankX);
            rankMeanY = mean(rankY);
            rankTiesX = tiedRankGroups(xs, rankX);
            rankTiesY = tiedRankGroups(ys, rankY);
            rankDeviations = rankX.map((value, index) => {
                const dx = value - rankMeanX;
                const dy = rankY[index] - rankMeanY;
                const difference = value - rankY[index];
                return {
                    dx,
                    dy,
                    crossProduct: dx * dy,
                    squareX: dx * dx,
                    squareY: dy * dy,
                    difference,
                    differenceSquared: difference * difference
                };
            });
            sumRankCrossProducts = rankDeviations.reduce((sum, row) => sum + row.crossProduct, 0);
            sumRankSquaresX = rankDeviations.reduce((sum, row) => sum + row.squareX, 0);
            sumRankSquaresY = rankDeviations.reduce((sum, row) => sum + row.squareY, 0);
            sumRankDifferencesSquared = rankDeviations.reduce((sum, row) => sum + row.differenceSquared, 0);
            rankCov = sampleCovariance(rankX, rankY, rankMeanX, rankMeanY);
            rankStdX = sampleStd(rankX, rankMeanX);
            rankStdY = sampleStd(rankY, rankMeanY);
            const rankVarianceX = rankStdX * rankStdX;
            rankSlope = rankVarianceX === 0 ? 0 : rankCov / rankVarianceX;
            rankIntercept = rankMeanY - rankSlope * rankMeanX;
            spearman = pearson(rankCov, rankStdX, rankStdY);
            if (rankTiesX.length === 0 && rankTiesY.length === 0) {
                spearmanShortcut = 1 - (6 * sumRankDifferencesSquared) / (points.length * (points.length * points.length - 1));
            }
        }
        const ellipseTrace = varianceX + varianceY;
        const ellipseDelta = Math.sqrt(Math.pow(varianceX - varianceY, 2) + 4 * cov * cov);
        const ellipseLambda1 = Math.max(0, (ellipseTrace + ellipseDelta) / 2);
        const ellipseLambda2 = Math.max(0, (ellipseTrace - ellipseDelta) / 2);
        const ellipseAngle = 0.5 * Math.atan2(2 * cov, varianceX - varianceY);
        const ellipse = {
            trace: ellipseTrace,
            delta: ellipseDelta,
            lambda1: ellipseLambda1,
            lambda2: ellipseLambda2,
            angle: ellipseAngle,
            angleDegrees: ellipseAngle * 180 / Math.PI,
            radius1: 2 * Math.sqrt(ellipseLambda1),
            radius2: 2 * Math.sqrt(ellipseLambda2)
        };
        const kendall = measures.kendall ? kendallTauB(xs, ys) : null;
        const distance = measures.distance ? distanceCorrelation(xs, ys) : null;

        return {
            points,
            xs,
            ys,
            n: points.length,
            sumX,
            sumY,
            meanX,
            meanY,
            deviations,
            sumCrossProducts,
            sumSquaresX,
            sumSquaresY,
            varianceX,
            varianceY,
            stdX,
            stdY,
            cov,
            r,
            r2,
            slope,
            intercept,
            fittedValues,
            residuals,
            residualMean,
            residualStd: sampleStd(residuals, residualMean),
            sse,
            sst,
            rankX,
            rankY,
            rankMeanX,
            rankMeanY,
            rankCov,
            rankStdX,
            rankStdY,
            rankSlope,
            rankIntercept,
            rankDeviations,
            rankTiesX,
            rankTiesY,
            sumRankCrossProducts,
            sumRankSquaresX,
            sumRankSquaresY,
            sumRankDifferencesSquared,
            spearman,
            spearmanShortcut,
            kendall,
            distance,
            ellipse,
            minX: Math.min(...xs),
            maxX: Math.max(...xs),
            minY: Math.min(...ys),
            maxY: Math.max(...ys)
        };
    }

    /* r of the points without point number `index`, or NaN when too few are left. */
    function correlationWithout(points, index) {
        const rest = points.filter((_, i) => i !== index);
        return rest.length < 3 ? Number.NaN : correlation(rest);
    }

    function correlation(points) {
        const xs = points.map(point => point.x);
        const ys = points.map(point => point.y);
        const meanX = mean(xs);
        const meanY = mean(ys);
        return pearson(
            sampleCovariance(xs, ys, meanX, meanY),
            Math.sqrt(sampleVariance(xs, meanX)),
            Math.sqrt(sampleVariance(ys, meanY))
        );
    }

    /* r in words. The limits 0.3 and 0.7 are the ones used in the article on correlation. */
    function describeCorrelation(r) {
        if (!Number.isFinite(r)) {
            return {
                strength: "undefined",
                direction: "none",
                words: "Not defined",
                meaning: "All values on one axis are the same."
            };
        }
        const size = Math.abs(r);
        const up = r > 0;
        if (size < 0.1) {
            return {
                strength: "none",
                direction: "none",
                words: "Almost none",
                meaning: "No straight-line pattern. There may still be a curve."
            };
        }
        const strength = size > 1 - 1e-9 ? "perfect" :
            size >= 0.9 ? "very strong" :
            size >= 0.7 ? "strong" :
            size >= 0.3 ? "moderate" :
            "weak";
        const how = {
            perfect: "always",
            "very strong": "almost always",
            strong: "usually",
            moderate: "often",
            weak: "only sometimes"
        } [strength];
        return {
            strength,
            direction: up ? "positive" : "negative",
            words: `${strength[0].toUpperCase()}${strength.slice(1)}, ${up ? "positive" : "negative"}`,
            meaning: `When x goes up, y ${how} goes ${up ? "up" : "down"}.`
        };
    }

    /* Two decimals, or as many more as it takes not to show 1 for a value that is not quite 1. */
    function formatCorrelation(r) {
        if (!Number.isFinite(r)) return "n/a";
        let decimals = 2;
        while (decimals < 5 && Math.abs(r) < 1 - 1e-9 && Math.abs(Number(r.toFixed(decimals))) === 1) decimals++;
        const text = r.toFixed(decimals);
        return Number(text) === 0 ? (0).toFixed(decimals) : text.replace("-", MINUS);
    }

    /* Reads the text box. Returns { points, error }: points is null when the text cannot be used. */
    function readPoints(raw) {
        const fail = error => ({
            points: null,
            error
        });
        const split = line => line.split(/[\s,;]+/).filter(Boolean);
        let lines = String(raw)
            .split(/\r?\n/)
            .map((line, index) => ({
                number: index + 1,
                parts: split(line)
            }))
            .filter(line => line.parts.length);
        // A copied table often starts with the names of its columns.
        if (lines.length > 1 && lines[0].parts.every(part => !/\d/.test(part))) lines = lines.slice(1);

        for (const line of lines) {
            const wrong = line.parts.find(part => !Number.isFinite(Number(part)));
            if (wrong !== undefined) {
                const shown = wrong.length > 16 ? `${wrong.slice(0, 16)}...` : wrong;
                return fail(`Line ${line.number}: "${shown}" is not a number.`);
            }
        }

        const pairLines = lines.filter(line => line.parts.length === 2).length;
        if (lines.length > 1 && pairLines * 2 >= lines.length) {
            const odd = lines.find(line => line.parts.length !== 2);
            if (odd) {
                return fail(`Line ${odd.number} has ${odd.parts.length === 1 ? "only one number" : `${odd.parts.length} numbers`}. Each line needs x and y.`);
            }
        }

        const numbers = lines.flatMap(line => line.parts.map(Number));
        if (numbers.length % 2) return fail("One number has no partner. Each point needs x and y.");
        const points = [];
        for (let i = 0; i < numbers.length; i += 2) {
            points.push({
                x: numbers[i],
                y: numbers[i + 1]
            });
        }
        if (points.length < MIN_POINTS) {
            return fail(`At least ${MIN_POINTS} points are needed. There ${points.length === 1 ? "is 1" : `are ${points.length}`} now.`);
        }
        return {
            points,
            error: ""
        };
    }

    function plainNumber(value) {
        return String(Number(value.toPrecision(12)));
    }

    function formatPoints(points) {
        return points.map(point => `${plainNumber(point.x)}, ${plainNumber(point.y)}`).join("\n");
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

    /* An axis from min to max with some room at both ends, starting and ending on a round number. */
    function axisRange(minValue, maxValue, tickCount = 7, room = 0.06) {
        let min = minValue;
        let max = maxValue;
        if (!(max - min > Math.abs(max) * 1e-9)) {
            const half = Math.abs(max) * 0.1 || 1;
            min -= half;
            max += half;
        }
        const span = max - min;
        const step = niceStep(span * (1 + 2 * room) / tickCount);
        return {
            min: roundTo(Math.floor((min - span * room) / step + 1e-9) * step, step),
            max: roundTo(Math.ceil((max + span * room) / step - 1e-9) * step, step)
        };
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

    /* What the plot has to show: every point and, when it is drawn, the ellipse of two standard deviations. */
    function scatterDomain(summary, withEllipse = true) {
        const reachX = withEllipse ? 2 * summary.stdX : 0;
        const reachY = withEllipse ? 2 * summary.stdY : 0;
        return {
            minX: Math.min(summary.minX, summary.meanX - reachX),
            maxX: Math.max(summary.maxX, summary.meanX + reachX),
            minY: Math.min(summary.minY, summary.meanY - reachY),
            maxY: Math.max(summary.maxY, summary.meanY + reachY)
        };
    }

    /* A place inside the view, near its middle, that keeps clear of the points already there. */
    function freeSpot(points, view) {
        const width = view.maxX - view.minX;
        const height = view.maxY - view.minY;
        const places = [];
        for (let i = 1; i < 12; i++)
            for (let j = 1; j < 12; j++) {
                const x = i / 12;
                const y = j / 12;
                const clear = Math.min(1, ...points.map(point =>
                    Math.hypot((point.x - view.minX) / width - x, (point.y - view.minY) / height - y)));
                places.push({
                    x: view.minX + x * width,
                    y: view.minY + y * height,
                    cost: Math.hypot(x - 0.5, y - 0.5) + (clear < 0.07 ? 10 - clear : 0)
                });
            }
        return places.reduce((best, place) => place.cost < best.cost ? place : best);
    }

    const api = {
        MIN_POINTS,
        mean,
        ranks,
        kendallTauB,
        distanceCorrelation,
        summarize,
        correlation,
        correlationWithout,
        describeCorrelation,
        formatCorrelation,
        readPoints,
        formatPoints,
        niceStep,
        stepDecimals,
        roundTo,
        axisRange,
        ticks,
        scientific,
        scatterDomain,
        freeSpot
    };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else root.CorrelationMath = api;
})(typeof window !== "undefined" ? window : this);
