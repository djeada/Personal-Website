// The same two binary inputs, first connected to one neuron and then to two.
// The output layer stays linear so its gradient is visible in the last lesson.
window.OracleBasics = function(helpers) {
    'use strict';
    const { layout, button } = helpers;
    const inputs = { neuron: [1, 0], activation: [0, 1], hidden: [0, 1] };
    let weight = 1, useRelu = true, learned = 0, updates = 0;
    const relu = x => Math.max(0, x);
    const signed = n => String(n).replace('-', '−');

    function network(a, b, clip = true, outputWeight = 1) {
        const activate = x => clip ? relu(x) : x;
        const left = activate(a - b), right = activate(b - a);
        return { left, right, output: left + outputWeight * right };
    }

    function wire(path, signal) {
        const tone = signal > 0 ? 'positive' : signal < 0 ? 'negative' : 'idle';
        return `<path class="wire ${tone}" d="${path}"/>`;
    }

    function node(x, y, value, r) {
        return `<g class="circuit-node${value ? ' active' : ''}" transform="translate(${x} ${y})">
            <circle r="${r}"/><text y="1">${value}</text></g>`;
    }

    function lamp(level) {
        return `<g transform="translate(483 138)" class="bulb${level ? ' lit' : ''}">
            <g stroke="currentColor" fill="none" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
                ${level ? Array.from({ length: 9 }, (_, i) =>
                    `<path d="M0 -43v-${level === 2 ? 18 : 8}" transform="rotate(${(i-4)*31})"/>`).join('') : ''}
                <path d="M-14 33C-14 19-33 10-33-4a33 33 0 0 1 66 0C33 10 14 19 14 33Z"
                    fill="${level ? 'var(--bulb-light)' : 'var(--g-panel)'}" fill-opacity="${level === 1 ? .45 : 1}"/>
                <path d="M-6 33l-4-38 10 8 10-8-4 38m-20 6h28m-27 6h26m-21 6h16"/>
            </g>
        </g>`;
    }

    // HTML controls sit over the two input terminals. The text below the
    // drawing gives the same calculation without relying on color or SVG.
    function circuit(topic, a, b, w, caption) {
        const hidden = topic === 'hidden';
        const raw = a + w * b;
        const { left, right, output } = network(a, b);
        const value = hidden ? output : relu(raw);
        const control = (label, signal) => {
            if (topic === 'weights') return `<div class="terminal">${label} = ${signal}</div>`;
            return `<button type="button" data-switch="${label}" aria-pressed="${!!signal}"
                        aria-label="Switch ${label}" class="terminal ${signal ? 'on' : ''}">
                <span>${label}</span><i aria-hidden="true"></i><b>${signal}</b>
            </button>`;
        };
        const single = wire('M119 88 C207 88 189 146 290 146', a) +
            wire('M119 204 C207 204 189 146 290 146', b * w) +
            wire('M290 146 H451', value) + node(290, 146, value, 42) +
            (topic === 'neuron' ? '' : `<text x="209" y="71">× 1</text><text x="209" y="229">× ${signed(w)}</text>`);
        const pair = wire('M119 88 C202 88 202 204 271 204', -a) +
            wire('M119 204 C202 204 202 88 271 88', -b) +
            wire('M119 88 H271', a) + wire('M119 204 H271', b) +
            wire('M271 88 C367 88 325 146 385 146', left) +
            wire('M271 204 C367 204 325 146 385 146', right) +
            wire('M385 146 H451', output) + node(271, 88, left, 30) +
            node(271, 204, right, 30) + node(385, 146, output, 27);
        return `<div class="circuit">
            <svg viewBox="0 0 560 268" aria-hidden="true">
                <defs><pattern id="circuit-dots" width="17" height="17" patternUnits="userSpaceOnUse">
                    <circle cx="8" cy="8" r="1" fill="var(--g-rule-strong)" opacity=".42"/>
                </pattern></defs>
                <rect width="560" height="268" fill="url(#circuit-dots)"/>
                <text x="75" y="28">Inputs</text>
                <text x="${hidden ? 271 : 290}" y="28">${hidden ? 'Hidden' : 'Neuron'}</text>
                <text x="483" y="28">Output</text>
                ${hidden ? pair : single}
                ${lamp(value)}
                <text class="brightness" x="483" y="229">${['Off', 'On', 'Bright'][value]}</text>
            </svg>
            ${control('A', a)}${control('B', b)}
        </div><div class="circuit-readout" role="status">${caption}</div>`;
    }

    function neuron() {
        const [a, b] = inputs.neuron;
        const sum = a + b;
        const readout = `${a} + ${b} = <strong>${sum}</strong>`;
        return layout('Can one neuron light a lamp?',
            'A <b>neuron</b> takes numbers in and sends one number out. This one adds two inputs. Each switch sends <b>1</b> for on or <b>0</b> for off.',
            circuit('neuron', a, b, 1, readout),
            '<h3>Flip the switches in the drawing.</h3>',
            [
                'Both inputs are 0, so the lamp is off. Turn on either switch to send a signal.',
                'One switch is on. What will the output be if you turn on both?',
                'Two signals give <b>2</b> and a brighter lamp. What if we wanted one switch to cancel the other?'
            ][sum]);
    }

    function weights() {
        const sum = 1 + weight;
        return layout('How much does each input count?',
            'Each wire has a number called a <b>weight</b>. Multiply each input by its weight, then add. Here both switches stay on and A’s weight stays at 1.',
            circuit('weights', 1, 1, weight, `1 × 1 + 1 × ${weight < 0 ? '(−1)' : weight} = <strong>${sum}</strong>`),
            `<h3>Change the weight on B.</h3>
             <div class="guide-choices" role="group" aria-label="Weight on B">
                ${[1, 0, -1].map((w, j) => button('weight', w, ['+1 Add', '0 Ignore', '−1 Subtract'][j], weight === w)).join('')}
             </div>`,
            [
                'B cancels A. The lamp goes dark even though both switches are on. What if only B is on?',
                'B still sends 1. Multiplying by zero removes its effect on the lamp.',
                'Both signals count equally. Try zero, then a negative weight. The inputs stay exactly the same.'
            ][sum]);
    }

    function activation() {
        const [a, b] = inputs.activation;
        const sum = a - b;
        return layout('What if the sum is negative?',
            'Set B’s weight to −1. A lamp cannot have negative brightness. Give the neuron one more rule called an <b>activation</b>. This one, ReLU, turns negative sums into zero and leaves the rest alone.',
            circuit('activation', a, b, -1, `${a} − ${b} = ${signed(sum)} <span>after ReLU</span> <strong>${relu(sum)}</strong>`),
            '<h3>Which switches make it light up?</h3>',
            sum > 0 ? 'Exactly. This neuron detects <b>A on its own</b>. We can build a second neuron to detect B on its own.' :
                `${sum < 0 ? 'The sum is −1. ReLU changes it to 0.' : 'The inputs cancel out.'} Try turning A on and B off.`);
    }

    function hidden() {
        const [a, b] = inputs.hidden;
        const { left, right, output } = network(a, b);
        return layout('Can we light it for either switch alone?',
            'Use two neurons. The top one checks A − B and the bottom one checks B − A. Both apply ReLU. Together they form a <b>hidden layer</b> between the inputs and output.',
            circuit('hidden', a, b, -1, `<span>A alone</span> ${left} + <span>B alone</span> ${right} = <strong>${output}</strong>`),
            '<h3>Try both switches, then just one.</h3>',
            `${output ? 'One detector fires and the other stays at zero.' : 'Neither detector fires, so the lamp stays dark.'} The output neuron adds the two results. That’s <b>2 inputs, 2 hidden neurons and 1 output</b>.`);
    }

    function cases() {
        const pairs = [[0, 0], [1, 0], [0, 1], [1, 1]];
        const rows = pairs.map(([a, b]) => {
            const { left, right, output } = network(a, b, useRelu);
            const target = Number(a !== b);
            return `<tr><th scope="row">${a}, ${b}</th><td>${signed(left)} + ${right < 0 ? '(−1)' : right}</td>
                <td>${target}</td><td class="${output === target ? 'match' : 'miss'}">${output} ${output === target ? '✓' : '✕'}</td></tr>`;
        }).join('');
        return layout('Why bother with the zero cutoff?',
            'We want light when <b>exactly one</b> switch is on. A single sum can’t do it. If each switch alone adds light, turning on both would only make it brighter.',
            `<div class="guide-key">All four possible inputs</div>
            <table class="switch-table"><thead><tr><th>A, B</th><th>Hidden sum</th><th>Target</th><th>Output</th></tr></thead>
            <tbody>${rows}</tbody></table>
            <p class="guide-caption">Target means the answer we want. Two inputs connect to each hidden neuron. Both neurons connect to the output. That’s 2 × 2 + 2 = 6 weights.</p>`,
            `<h3>Try the same network both ways.</h3><div class="guide-choices">
            ${button('relu', 'on', 'With ReLU', useRelu)}${button('relu', 'off', 'Without ReLU', !useRelu)}</div>`,
            useRelu ? 'All four cases work. ReLU blocks a negative signal from cancelling a positive one. Turn it off to see the difference.' :
                'Two cases fail. A − B and B − A always cancel. Without a rule like ReLU, even a whole stack of weighted sums acts like one weighted sum.');
    }

    const example = () => network(0, 1, true, learned);
    function learning() {
        const { output, right } = example();
        const error = 1 - output;
        const line = (label, n) => `<div><span>${label}</span><div><i style="width:${n * 100}%"></i></div><b>${n}</b></div>`;
        return layout('How does a network learn?',
            'We chose all six weights by hand. Now let the network learn one. Start the weight on the B detector’s output wire at zero. With only B on, the target is 1.',
            `<div class="guide-key">Same input every time · A off, B on</div>
            <div class="learn-equation"><div><span>B alone</span>${right}</div>×<div><span>Weight</span>${learned}</div>=<div><span>Output</span>${output}</div></div>
            <div class="learning-bars">${line('Target', 1)}${line('Output', output)}${line('Gap', error)}</div>
            <p class="guide-caption">${updates} update${updates === 1 ? '' : 's'}. A’s detector sends 0, so its wire adds nothing.</p>`,
            `<h3>Train on one example.</h3><div class="guide-choices">
                <button type="button" class="primary" id="learn-step" ${updates >= 5 ? 'disabled' : ''}>${updates >= 5 ? '5 steps done' : 'Train once'}</button>
                <button type="button" id="learn-reset" ${updates ? '' : 'disabled'}>Reset</button></div>`,
            updates >= 5 ? 'The output moved closer to 1 without changing the input. During <b>training</b> a target guides weight changes. During <b>prediction</b> we use the weights as they are.' :
                `The gap is 1 − ${output} = <b>${error}</b>. Here each update adds half that gap to the weight. ${updates ? 'The input stays fixed.' : 'Watch the gap shrink.'}`);
    }

    function act(control) {
        const data = control.dataset;
        if (data.switch) {
            const pair = inputs[control.closest('[data-topic]').dataset.topic];
            const index = data.switch === 'A' ? 0 : 1;
            pair[index] = 1 - pair[index];
            return `[data-switch="${data.switch}"]`;
        }
        if (data.weight) {
            weight = Number(data.weight);
            return `[data-weight="${weight}"]`;
        }
        if (data.relu) {
            useRelu = data.relu === 'on';
            return `[data-relu="${data.relu}"]`;
        }
        if (control.id === 'learn-step') {
            // Gradient descent on half squared error for one linear output.
            const { output, right } = example();
            learned += .5 * (1 - output) * right;
            updates++;
            return updates >= 5 ? '#learn-reset' : '#learn-step';
        }
        if (control.id === 'learn-reset') {
            learned = updates = 0;
            return '#learn-step';
        }
        return null;
    }
    return { neuron, weights, activation, hidden, cases, learning, act };
};
