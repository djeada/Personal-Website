// The play view always draws the prediction *before* training. Redraw it on
// resize without advancing the game or sampling another choice.
(function() {
    'use strict';
    const svg = document.getElementById('network');
    const icons = Array.from(document.querySelectorAll('[data-choice] svg'), el => el.innerHTML);
    const names = ['Orbit', 'Prism', 'Spark'];
    const symbol = i => `var(--oracle-sym-${i})`;
    const ink = 'var(--g-ink)', muted = 'var(--g-ink-2)', paper = 'var(--g-panel)';
    const sign = n => n >= 0 ? 'var(--pos)' : 'var(--neg)';
    const text = (x, y, label, size, color = ink, anchor = 'middle', mono = false) =>
        `<text x="${x}" y="${y}" text-anchor="${anchor}" dy=".35em" font-size="${size}" font-family="var(--g-font-${mono ? 'mono' : 'sans'})" font-weight="${mono ? 500 : 600}" fill="${color}">${label}</text>`;
    const icon = (i, x, y, s) =>
        `<g transform="translate(${x - s / 2} ${y - s / 2}) scale(${s / 48})" fill="none" style="color:${symbol(i)}" stroke="currentColor" stroke-width="3.6" stroke-linejoin="round">${icons[i]}</g>`;
    const circle = (x, y, r, stroke, fill = paper, width = 1.5) =>
        `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;

    let view;
    function draw(animate = false) {
        if (!view || !svg.clientWidth) return;
        const { input, hidden, probabilities, weights, after, choice, prediction } = view;
        const unit = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
        const w = svg.clientWidth / unit, h = svg.clientHeight / unit;
        const compact = w < 520;
        const x = compact ? [49, w * .46, w - 80] : [106, w * .46, w - Math.min(w * .25, 200)];
        const radius = compact ? 12 : Math.min(16, h / 24);
        const size = compact ? 12 : 14;
        const top = 43, end = h - 20;
        const y = [
            input.map((_, i) => top + (i + Math.floor(i / 3) * .54) * (end - top) / 9.08),
            hidden.map((_, i) => top + i * (end - top) / 7),
            probabilities.map((_, i) => top + (i + .5) * (end - top) / 3)
        ];
        svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
        const parts = [
            text(x[0] - (compact ? 12 : 28), 11, '9 inputs', size),
            text(x[1], 11, compact ? '8 hidden' : '8 hidden neurons', size),
            text(x[2] + (w - x[2]) * .32, 11, '3 outputs', size)
        ];
        const flow = [];
        [weights.w1, weights.w2].forEach((matrix, layer) => {
            const from = layer ? hidden : input;
            const updated = layer ? after.w2 : after.w1;
            const x1 = x[layer], x2 = x[layer + 1], dx = (x2 - x1) * .45;
            matrix.forEach((row, j) => row.forEach((weight, i) => {
                const start = y[layer][i], finish = y[layer + 1][j];
                const d = `M${x1} ${start} C${x1 + dx} ${start} ${x2 - dx} ${finish} ${x2} ${finish}`;
                const magnitude = Math.min(1, Math.abs(weight) / .55);
                const active = Math.abs(from[i]) > .001;
                const opacity = (active ? .36 : choice == null ? .16 : .06) + magnitude * (active ? .6 : .32);
                parts.push(`<path d="${d}" stroke="${sign(weight)}" opacity="${opacity}" stroke-width="${.55 + magnitude * 2.2}" fill="none"/>`);
                if (!animate) return;
                const pulse = (reverse, delay) => flow.push(`<path d="${d}" pathLength="1" class="flow${reverse ? ' reverse' : ''}" style="animation-delay:${delay}ms"/>`);
                if (Math.abs(weight * from[i]) > .035) pulse(false, layer * 270);
                if (Math.abs(weight - updated[j][i]) > .002) pulse(true, 650 + (1 - layer) * 270);
            }));
        });
        parts.push(...flow);
        input.forEach((v, i) => {
            const k = i % 3, cy = y[0][i], color = symbol(k);
            if (k === 1) {
                const group = Math.floor(i / 3);
                parts.push(text(compact ? 9 : 0, cy, compact ? ['−1', '−2', '−3'][group] : ['Last pick', '2 back', '3 back'][group], size, muted, compact ? 'middle' : 'start'));
            }
            parts.push(icon(k, x[0] - (compact ? 21 : 29), cy, compact ? 14 : 18));
            parts.push(circle(x[0], cy, compact ? 9 : 11, v ? color : 'var(--g-rule-strong)', v ? color : paper));
            parts.push(text(x[0], cy, v, size, v ? 'var(--g-on-accent)' : muted, 'middle', true));
        });
        hidden.forEach((v, i) => {
            const cy = y[1][i];
            parts.push(circle(x[1], cy, radius, 'var(--g-accent)', paper));
            if (v !== 0) parts.push(`<circle cx="${x[1]}" cy="${cy}" r="${radius - 2}" fill="${sign(v)}" fill-opacity="${Math.abs(v) * .28}"/>`);
            parts.push(text(x[1], cy, 'h' + (i + 1), size, ink, 'middle', true));
        });
        probabilities.forEach((p, i) => {
            const cy = y[2][i], color = symbol(i), r = compact ? 14 : 21;
            const left = x[2] + r + (compact ? 7 : 14), width = w - left - 3;
            parts.push(circle(x[2], cy, r, color, paper, 2), icon(i, x[2], cy, r * 1.24));
            if (prediction === i) parts.push(circle(x[2], cy, r + 4, color, 'none'));
            parts.push(text(left, cy - 15, names[i], size, color, 'start'));
            parts.push(text(left, cy + 3, (p * 100).toFixed(1) + '%', compact ? 13 : 19, ink, 'start', true));
            parts.push(`<rect x="${left}" y="${cy + 18}" width="${width}" height="5" fill="var(--g-panel-2)"/><rect x="${left}" y="${cy + 18}" width="${width * p}" height="5" fill="${color}"/>`);
            if (choice === i) parts.push(text(left, cy + 35, 'Your pick', 12, muted, 'start'));
        });
        svg.innerHTML = parts.join('');
    }
    new ResizeObserver(() => draw()).observe(svg);
    window.drawOracle = function(snapshot, animate) {
        view = snapshot;
        draw(animate);
        const odds = snapshot.probabilities.map((p, i) => `${names[i]} ${(100 * p).toFixed(1)}%`);
        document.getElementById('graph-alt').textContent =
            `Nine inputs, newest group first: ${snapshot.input.join(', ')}. Eight hidden activations: ${snapshot.hidden.map(v => v.toFixed(2)).join(', ')}. ${odds.join(', ')}.`;
    };
})();
