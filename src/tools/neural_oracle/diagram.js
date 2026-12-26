// Draw either pass over a completed move. Resizing or isolating a neuron
// only affects the display, never the values used to score a guess.
(function() {
    'use strict';
    const svg = document.getElementById('network');
    const icons = Array.from(document.querySelectorAll('[data-choice] svg'), el => el.innerHTML);
    const names = ['Orbit', 'Prism', 'Spark'];
    const symbol = i => `var(--oracle-sym-${i})`;
    const ink = 'var(--g-ink)', muted = 'var(--g-ink-2)', paper = 'var(--g-panel)';
    const focus = document.getElementById('isolate');
    const caption = document.getElementById('neuron-caption');
    focus.add(new Option('8 hidden neurons', -1));
    for (let j = 0; j < 8; j++) focus.add(new Option('Neuron ' + (j + 1), j));
    focus.addEventListener('change', () => draw());
    const text = (x, y, label, size, color = ink, anchor = 'middle', mono = false) =>
        `<text x="${x}" y="${y}" text-anchor="${anchor}" dy=".35em" font-size="${size}" font-family="var(--g-font-${mono ? 'mono' : 'sans'})" font-weight="${mono ? 500 : 600}" fill="${color}">${label}</text>`;
    const icon = (i, x, y, s) =>
        `<g transform="translate(${x - s / 2} ${y - s / 2}) scale(${s / 48})" fill="none" style="color:${symbol(i)}" stroke="currentColor" stroke-width="3.6" stroke-linejoin="round">${icons[i]}</g>`;
    const circle = (x, y, r, stroke, fill = paper, width = 1.5) =>
        `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;

    let view;
    function draw(animate = false) {
        if (!view || !svg.clientWidth) return;
        const { input, hidden, probabilities, weights, baseline, choice } = view;
        const unit = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
        const w = svg.clientWidth / unit, h = svg.clientHeight / unit;
        const small = w < 520, tiny = w < 345;
        const left = small ? w * .19 : Math.min(175, w * .2);
        const mid = w * (small ? .43 : .45);
        const right = w - (small ? Math.min(w * .345, 135) : Math.min(w * .30, 290));
        const first = 41, last = h - 15, step = (last - first) / 8.8;
        const cy = i => first + (1 + i * 3.4) * step;
        const hx = i => first + i * (last - first) / 7;
        const ax = i => cy(Math.floor(i / 3)) + (i % 3 - 1) * step;
        const size = small ? 12 : 14;
        const selected = Number(focus.value);
        focus.options[0].text = small ? '8 hidden' : '8 hidden neurons';
        focus.classList.toggle('compact', small);
        focus.style.left = (mid / w) * 100 + '%';
        caption.hidden = selected === -1;
        document.getElementById('recap').hidden = !caption.hidden;
        if (selected !== -1) {
            const bias = weights.b1[selected];
            const active = weights.w1[selected].filter((_, i) => input[i]);
            const sum = active.reduce((s, v) => s + v, bias);
            const terms = active.map(v => v.toFixed(3)).join(' + ').replaceAll('+ -', '− ');
            caption.textContent = `Neuron ${selected + 1} adds ${terms || 'zero'} from the inputs and a bias of ${bias.toFixed(3)}. Its output is tanh(${sum.toFixed(3)}) ≈ ${hidden[selected].toFixed(3)}. All eight neurons still contribute to the prediction.`;
        }
        const neutral = 'var(--g-rule-strong)', accent = 'var(--g-accent)';
        const heading = (x, label) => text(x, 12, label, size, muted);
        svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
        const parts = [
            heading(left * .65, '9 inputs'),
            heading(right + (w - right) * .38, '3 outputs')
        ];

        // Paint active connections over the idle ones. Line thickness on
        // both sides uses the magnitude of the signal times the weight.
        const active = [], pulses = [];
        function route(x, y, x2, y2, amount, color, delay) {
            const bend = (x2 - x) * .45;
            const d = `M${x} ${y} C${x + bend} ${y} ${x2 - bend} ${y2} ${x2} ${y2}`;
            const strength = Math.min(1, Math.abs(amount) / .32);
            const idle = selected !== -1 ? .7 : delay ? .38 : .18;
            const path = `<path d="${d}" fill="none" stroke="${color}" stroke-width="${amount ? .9 + strength * 1.6 : 1}" opacity="${amount ? .2 + strength * .6 : idle}"/>`;
            if (!amount) parts.push(path);
            else active.push(path);
            if (animate && strength > .4) pulses.push(`<path d="${d}" pathLength="1" class="flow" style="animation-delay:${delay}ms"/>`);
        }

        hidden.forEach((v, j) => {
            if (selected !== -1 && j !== selected) return;
            input.forEach((bit, i) => {
                if (small && !bit && input.includes(1) && selected === -1) return;
                const value = bit * weights.w1[j][i];
                route(left, ax(i), mid, hx(j), value, value ? symbol(i % 3) : neutral, 0);
            });
            weights.w2.forEach((row, k) => {
                const value = row[j] * v;
                route(mid, hx(j), right, cy(k), value, value ? symbol(k) : neutral, 260);
            });
        });
        parts.push(...active, ...pulses);

        for (let group = 0; group < 3; group++) {
            const y = cy(group);
            const i = input.slice(group * 3, group * 3 + 3).indexOf(1);
            const x = small ? left * .36 : left - 34;
            const align = small ? 'middle' : 'end';
            const label = small ? ['Last', '−2', '−3'][group] : ['Last pick', '2 picks ago', '3 picks ago'][group];
            parts.push(text(x, y - 12, label, size, muted, align));
            if (i === -1) parts.push(text(x, y + 11, '—', 16, muted, align));
            else if (small) parts.push(icon(i, x, y + 11, 20));
            else {
                parts.push(icon(i, x - 60, y + 11, 21));
                parts.push(text(x, y + 11, names[i], 16, symbol(i), 'end'));
            }
            for (let j = 0; j < 3; j++) {
                const on = i === j;
                parts.push(circle(left, ax(group * 3 + j), small ? 7 : 9, on ? symbol(j) : neutral, on ? symbol(j) : paper));
                if (!small) parts.push(text(left, ax(group * 3 + j), +on, 12, on ? 'var(--g-on-accent)' : muted, 'middle', true));
            }
        }
        hidden.forEach((v, j) => {
            const x = mid, y = hx(j), r = small ? 9 : 12;
            const dimmed = selected !== -1 && j !== selected;
            parts.push(`<g opacity="${dimmed ? .25 : 1}"><title>Neuron ${j + 1} = ${v.toFixed(3)}</title>`, circle(x, y, r, accent));
            if (v !== 0) parts.push(circle(x, y, Math.max(1, Math.sqrt(Math.abs(v)) * (r - 1)), 'none', accent));
            parts.push('</g>');
        });
        probabilities.forEach((p, i) => {
            const y = cy(i), color = symbol(i), r = tiny ? 11 : small ? 14 : 21;
            const x = right + r + (tiny ? 6 : small ? 10 : 18);
            const width = w - x - 2;
            parts.push(circle(right, y, r, color, paper, 1.8), icon(i, right, y, r * 1.36));
            if (i === choice) parts.push(circle(right, y, r + 4, color, 'none'));
            const stacked = width < 138;
            parts.push(text(x, y - (stacked ? 17 : 10), names[i], small ? 12 : 16, color, 'start'));
            parts.push(text(stacked ? x : x + width, y + (stacked ? 2 : -10), (100 * p).toFixed(1) + '%', tiny ? 13 : small ? 15 : 18, ink, stacked ? 'start' : 'end', true));
            const bar = y + (stacked ? 16 : 9);
            parts.push(`<rect x="${x}" y="${bar}" width="${width}" height="6" fill="var(--g-panel-2)"/><rect x="${x}" y="${bar}" width="${width * p}" height="6" fill="${color}"/>`);
            if (baseline) parts.push(`<rect x="${x + width * baseline[i] - 1}" y="${bar - 4}" width="2" height="14" fill="${ink}"/>`);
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
