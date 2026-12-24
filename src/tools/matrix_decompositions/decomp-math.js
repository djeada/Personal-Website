/* The mathematics of the Matrix Decomposition Lab, and the geometry of its plot. No page needed. */
(function(root) {
    "use strict";

    const TOO_LARGE = "Values are too large. Try smaller numbers.";

    const transpose = (A) => A[0].map((_, column) => A.map((row) => row[column]));
    const matVec = (A, v) => A.map((row) => row.reduce((sum, value, i) => sum + value * v[i], 0));
    const matMul = (A, B) => transpose(transpose(B).map((column) => matVec(A, column)));
    const norm = (v) => Math.hypot(...v);
    const perpendicular = (v) => [-v[1], v[0]];

    function normalize(v) {
        const length = norm(v);
        return length === 0 ? [0, 0] : v.map((value) => value / length);
    }

    /* A direction and its opposite are the same axis. The one closer to `before` is chosen, so that an
       arrow does not jump to the other side while something is dragged. */
    function align(v, before) {
        return before && v[0] * before[0] + v[1] * before[1] < 0 ? v.map((value) => 0 - value) : v;
    }

    function symmetricEigen(A) {
        const a = A[0][0],
            b = (A[0][1] + A[1][0]) / 2,
            d = A[1][1],
            trace = a + d,
            delta = Math.hypot(a - d, 2 * b);
        if (!Number.isFinite(trace + delta)) throw new Error(TOO_LARGE);
        const first = (trace + delta) / 2;
        const primary = delta === 0 ? [1, 0] : normalize(a >= d ? [first - d, b] : [b, first - a]);
        return {
            values: [first, Math.max(0, (trace - delta) / 2)],
            vectors: [primary, perpendicular(primary)]
        };
    }

    /* Real eigenvalues and eigenvectors. A repeated eigenvalue with one direction gives one pair. */
    function eigen(A, before = []) {
        const [
            [a, b],
            [c, d]
        ] = A, trace = a + d, discriminant = (a - d) ** 2 + 4 * b * c;
        if (!Number.isFinite(discriminant) || !Number.isFinite(trace)) throw new Error(TOO_LARGE);
        if (discriminant < 0) return {
            real: false,
            values: [],
            vectors: []
        };
        if (a === d && b === 0 && c === 0) return {
            real: true,
            values: [a, a],
            vectors: [
                [1, 0],
                [0, 1]
            ]
        };
        const root = Math.sqrt(discriminant),
            values = root === 0 ? [trace / 2] : [(trace + root) / 2, (trace - root) / 2];
        return {
            real: true,
            values,
            vectors: values.map((lambda, i) => {
                const row1 = [a - lambda, b],
                    row2 = [c, d - lambda];
                // Without an earlier direction, to the right, or straight up.
                return align(normalize(perpendicular(norm(row1) > norm(row2) ? row1 : row2)), before[i] || [1, 1e-9]);
            })
        };
    }

    /* Columns of U and V as lists of vectors. */
    function svd(A, before = []) {
        const V = symmetricEigen(matMul(transpose(A), A)).vectors.map((v, i) => align(v, before[i])),
            images = V.map((v) => matVec(A, v)),
            singularValues = images.map(norm),
            U = images.map(normalize);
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

    function pca(points, before = []) {
        const mean = [0, 1].map((axis) => points.reduce((sum, point) => sum + point[axis], 0) / points.length),
            centered = points.map((point) => [point[0] - mean[0], point[1] - mean[1]]),
            covariance = [0, 1].map((i) => [0, 1].map((j) =>
                centered.reduce((sum, point) => sum + point[i] * point[j], 0) / Math.max(points.length - 1, 1))),
            {
                values,
                vectors
            } = symmetricEigen(covariance),
            total = values[0] + values[1];
        if (!total) throw new Error("All points are in the same place. Move one of them to measure variance.");
        return {
            points,
            mean,
            covariance,
            values,
            vectors: vectors.map((v, i) => align(v, before[i])),
            explained: values.map((value) => value / total)
        };
    }

    /* About three or four digits, without zeros at the end. */
    function format(value) {
        if (!Number.isFinite(value)) return "NaN";
        const size = Math.abs(value);
        return String(Number(value.toPrecision(size >= 1000 ? 6 : size >= 1 ? 4 : 3)) || 0);
    }

    /* The same for a vector: entries that are only rounding noise next to the others become 0. */
    function formatAll(values) {
        const largest = Math.max(...values.map(Math.abs));
        return values.map((value) => format(Math.abs(value) < 1e-9 * largest ? 0 : value));
    }

    const percent = (share) => `${Number((100 * share).toFixed(share > 0.999 && share < 1 || share < 0.001 ? 3 : 1))}%`;

    /* The smallest of 1, 2, 5, 10, 20, 50 and so on (or 0.5, 0.2, 0.1) that is at least `least`. */
    function niceStep(least) {
        const magnitude = 10 ** Math.floor(Math.log10(least));
        return Number(([1, 2, 5, 10].find((factor) => factor * magnitude >= least * (1 - 1e-9)) * magnitude).toPrecision(1));
    }

    const snap = (value, step) => Number((Math.round(value / step) * step).toPrecision(10)) || 0;

    /* A view shows the point `center` in the middle of the frame, at `scale` pixels per unit.
       A frame has a left, a top, a width and a height, in pixels. */
    function fitView(box, frame) {
        const width = box.right - box.left,
            height = box.top - box.bottom,
            scale = Math.min(frame.width / width, frame.height / height);
        return {
            scale: Number.isFinite(scale) && scale > 0 ? scale : 60,
            center: [(box.left + box.right) / 2, (box.top + box.bottom) / 2]
        };
    }

    const toScreen = (point, view, frame) => [
        frame.left + frame.width / 2 + (point[0] - view.center[0]) * view.scale,
        frame.top + frame.height / 2 - (point[1] - view.center[1]) * view.scale
    ];
    const toPlane = (pixel, view, frame) => [
        view.center[0] + (pixel[0] - frame.left - frame.width / 2) / view.scale,
        view.center[1] - (pixel[1] - frame.top - frame.height / 2) / view.scale
    ];

    function boxAround(points) {
        const xs = points.map((point) => point[0]),
            ys = points.map((point) => point[1]);
        return {
            left: Math.min(...xs),
            right: Math.max(...xs),
            bottom: Math.min(...ys),
            top: Math.max(...ys)
        };
    }

    /* A view is kept as long as the content stays inside it and does not shrink to a small spot. */
    function viewStillFits(view, box, frame) {
        const [left, top] = toScreen([box.left, box.top], view, frame),
            [right, bottom] = toScreen([box.right, box.bottom], view, frame);
        return left >= frame.left - 1 && right <= frame.left + frame.width + 1 &&
            top >= frame.top - 1 && bottom <= frame.top + frame.height + 1 &&
            Math.max((right - left) / frame.width, (bottom - top) / frame.height) > 0.6;
    }

    /* How many pixels of a line run through a rectangle. */
    function lengthInside([x1, y1, x2, y2], left, top, right, bottom) {
        let from = 0,
            to = 1;
        const dx = x2 - x1,
            dy = y2 - y1;
        for (const [move, room] of [
                [-dx, x1 - left],
                [dx, right - x1],
                [-dy, y1 - top],
                [dy, bottom - y1]
            ]) {
            if (move === 0) {
                if (room < 0) return 0;
            } else if (move < 0) from = Math.max(from, room / move);
            else to = Math.min(to, room / move);
        }
        return from < to ? (to - from) * Math.hypot(dx, dy) : 0;
    }

    /* Puts each label next to its anchor, where it covers as little as possible.
       labels: { x, y, width, height, gap, angle, last }. `angle` is the side where the label would like to
       be, and `last` the choice it made before, which it keeps unless another one is clearly better.
       obstacles: { points: [[x, y, radius]], lines: [[x1, y1, x2, y2]] }. bounds: a frame.
       Returns the middle of each label and its choice. */
    function placeLabels(labels, obstacles, bounds) {
        const sides = 16,
            placed = [];
        labels.forEach((label) => {
            let best = null;
            for (let choice = 0; choice < 2 * sides; choice++) {
                const angle = label.angle + (choice % sides) * 2 * Math.PI / sides,
                    away = label.gap * (choice < sides ? 1 : 2.2),
                    reach = away + Math.abs(Math.cos(angle)) * label.width / 2 + Math.abs(Math.sin(angle)) * label.height / 2,
                    x = label.x + Math.cos(angle) * reach,
                    y = label.y + Math.sin(angle) * reach,
                    left = x - label.width / 2,
                    right = x + label.width / 2,
                    top = y - label.height / 2,
                    bottom = y + label.height / 2;
                const turned = Math.min(choice % sides, sides - choice % sides) / (sides / 2);
                let cost = 14 * turned + (choice < sides ? 0 : 10) - (choice === label.last ? 8 : 0);
                cost += 50 * (Math.max(0, bounds.left - left) + Math.max(0, right - bounds.left - bounds.width) +
                    Math.max(0, bounds.top - top) + Math.max(0, bottom - bounds.top - bounds.height));
                placed.forEach((other) => {
                    const across = Math.min(right, other.right) - Math.max(left, other.left),
                        down = Math.min(bottom, other.bottom) - Math.max(top, other.top);
                    if (across > -3 && down > -1) cost += 200 + (across + 3) * (down + 1);
                });
                obstacles.points.forEach(([px, py, radius]) => {
                    const near = Math.hypot(px - Math.max(left, Math.min(right, px)), py - Math.max(top, Math.min(bottom, py)));
                    if (near < radius) cost += 60 + 5 * (radius - near);
                });
                obstacles.lines.forEach((line) => {
                    const inside = lengthInside(line, left, top, right, bottom);
                    if (inside) cost += 8 + inside * (line[4] ?? 1);
                });
                if (!best || cost < best.cost) best = {
                    x,
                    y,
                    choice,
                    cost,
                    left,
                    right,
                    top,
                    bottom
                };
            }
            placed.push(best);
        });
        return placed;
    }

    const api = {
        boxAround,
        eigen,
        fitView,
        format,
        formatAll,
        matMul,
        matVec,
        niceStep,
        norm,
        pca,
        percent,
        placeLabels,
        snap,
        svd,
        toPlane,
        toScreen,
        transpose,
        viewStillFits
    };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else root.DecompMath = api;
})(typeof window !== "undefined" ? window : this);
