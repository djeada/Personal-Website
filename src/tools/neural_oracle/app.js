(function() {
    'use strict';
    const $ = id => document.getElementById(id);
    const names = ['Orbit', 'Prism', 'Spark'];
    const symbols = ['◯', '△', 'ϟ'];
    const symbolVar = i => `var(--oracle-sym-${i})`;
    const readPalette = () => window.ToolShared.palette();
    let pal = readPalette();
    const MONO = '"IBM Plex Mono", ui-monospace, Menlo, monospace';
    const SANS = '"IBM Plex Sans", "Helvetica Neue", Arial, sans-serif';
    const DISPLAY = '"IBM Plex Sans", "Helvetica Neue", Arial, sans-serif';
    const params = new URLSearchParams(location.search);
    const raw = params.get('challenge') || '';
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(raw) && Number.isFinite(Date.parse(raw)) && new Date(raw).toISOString().slice(0, 10) === raw;
    const challenge = validDate ? raw : new Date().toISOString().slice(0, 10);
    const rawBeat = params.get('beat') || '';
    const rival = validDate && /^\d{1,4}$/.test(rawBeat) && Number(rawBeat) <= 3000 ? Number(rawBeat) : null;
    const seed = `oracle-v1:${challenge}`;
    const storageKey = 'neural-oracle-v1-best';
    const soundKey = 'neural-oracle-sound';
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let game, last, after, best = 0;
    const example = new NeuralOracle.Game('oracle-example-v1');
    [0, 1, 2, 0, 1, 0].forEach(i => example.play(i));

    try {
        best = Math.max(0, Math.min(3000, Number(localStorage.getItem(storageKey)) || 0));
    } catch (_) {}
    $('challenge-label').textContent = `Challenge ${challenge}`;
    const fixed = value => value.toFixed(3);
    const signed = value => `${value >= 0 ? '+' : ''}${fixed(value)}`;
    const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
    const motion = () => !reducedMotion.matches && !document.hidden;

    const sound = (() => {
        let audio = null,
            master = null,
            enabled = true;
        try {
            enabled = localStorage.getItem(soundKey) !== 'off';
        } catch (_) {}

        function ready() {
            if (!enabled) return null;
            try {
                if (!audio) {
                    const AudioContext = window.AudioContext || window.webkitAudioContext;
                    if (!AudioContext) return null;
                    audio = new AudioContext();
                    master = audio.createDynamicsCompressor();
                    const volume = audio.createGain();
                    volume.gain.value = .5;
                    master.connect(volume).connect(audio.destination);
                }
                if (audio.state === 'suspended') audio.resume();
            } catch (_) {
                return null;
            }
            return audio;
        }

        function tone(frequency, start, duration, {
            type = 'sine',
            gain = .3,
            slide = 1,
            attack = .006,
            cutoff = 0
        } = {}) {
            const a = ready();
            if (!a) return;
            const t = a.currentTime + start;
            const osc = a.createOscillator(),
                amp = a.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(frequency, t);
            if (slide !== 1) osc.frequency.exponentialRampToValueAtTime(frequency * slide, t + duration);
            amp.gain.setValueAtTime(.0001, t);
            amp.gain.exponentialRampToValueAtTime(gain, t + attack);
            amp.gain.exponentialRampToValueAtTime(.0001, t + duration);
            let node = osc;
            if (cutoff) {
                const filter = a.createBiquadFilter();
                filter.type = 'lowpass';
                filter.frequency.value = cutoff;
                node = node.connect(filter);
            }
            node.connect(amp).connect(master);
            osc.start(t);
            osc.stop(t + duration + .03);
        }

        function hiss(start, duration, gain, frequency) {
            const a = ready();
            if (!a) return;
            const t = a.currentTime + start;
            const buffer = a.createBuffer(1, Math.ceil(a.sampleRate * duration), a.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
            const source = a.createBufferSource(),
                filter = a.createBiquadFilter(),
                amp = a.createGain();
            source.buffer = buffer;
            filter.type = 'bandpass';
            filter.frequency.setValueAtTime(frequency, t);
            filter.frequency.exponentialRampToValueAtTime(frequency * 3, t + duration);
            amp.gain.value = gain;
            source.connect(filter).connect(amp).connect(master);
            source.start(t);
        }
        return {
            get enabled() {
                return enabled;
            },
            set(on) {
                enabled = on;
                try {
                    localStorage.setItem(soundKey, on ? 'on' : 'off');
                } catch (_) {}
                if (on) this.click(0);
            },
            click(choice) {
                tone([523.25, 659.25, 783.99][choice], 0, .09, {
                    type: 'triangle',
                    gain: .25
                });
            },
            escape(streak, points) {
                const root = 440 * 2 ** (Math.min(streak - 1, 9) / 12);
                [0, 4, 7, 12].forEach((step, i) => tone(root * 2 ** (step / 12), .06 + i * .05, .2, {
                    type: 'square',
                    gain: .07,
                    cutoff: 3200
                }));
                hiss(.02, .28, .12, 1800);
                if (points >= 85) tone(root * 4, .28, .5, {
                    gain: .08,
                    slide: 1.02
                });
            },
            caught(confidence) {
                tone(165, .04, .36, {
                    type: 'sawtooth',
                    gain: .2,
                    slide: .5,
                    cutoff: 900
                });
                tone(82, .04, .42, {
                    gain: .35 + confidence * .2,
                    slide: .6
                });
            },
            finish(won) {
                const notes = won ? [0, 4, 7, 12, 16, 19, 24] : [7, 3, 0, -5];
                notes.forEach((step, i) => tone(392 * 2 ** (step / 12), i * .09, won ? .32 : .45, {
                    type: won ? 'square' : 'sawtooth',
                    gain: won ? .07 : .12,
                    cutoff: 2400
                }));
                if (won) hiss(.55, .6, .1, 3000);
            }
        };
    })();

    function syncSoundButton() {
        $('sound').setAttribute('aria-pressed', String(sound.enabled));
        $('sound').querySelector('span').textContent = sound.enabled ? 'Sound on' : 'Sound off';
    }

    // The lesson has an independent cursor. Replaying a move cannot train
    // the live game or leak the weights for a later move into its explanation.
    const state = () => ({ ...last.snapshot, weights: last.before });
    const percentage = p => (100 * p).toFixed(1) + '%';
    const tabs = Array.from(document.querySelectorAll('.oracle-tabs button'));
    const defaultTab = params.has('challenge') ? 'play' : 'guide';
    const headings = {
        guide: 'Neural networks', text: 'Text generation lab', scale: 'Counting parameters',
        play: 'Outclick the Oracle', trace: 'Inside the Oracle'
    };
    function openTab(id, focus = true) {
        const tab = tabs.find(el => el.getAttribute('aria-controls') === id);
        if (!tab) return;
        $('oracle-title').textContent = headings[id];
        tabs.forEach(el => {
            el.tabIndex = el === tab ? 0 : -1;
            el.setAttribute('aria-selected', String(el === tab));
            $(el.getAttribute('aria-controls')).hidden = el !== tab;
        });
        if (focus) {
            tab.focus({ preventScroll: true });
            if (tab.getBoundingClientRect().top < 65) tab.scrollIntoView({ block: 'start' });
            const url = new URL(location.href);
            const step = id === 'guide' ? $('guide').dataset.step : '';
            url.hash = id === defaultTab && !step ? '' : 'lesson-' + id + step;
            try { history.replaceState(history.state, '', url); } catch (_) { /* sandboxed preview */ }
        }
        if (id === 'trace' && !last) replay();
        if (id === 'play' && !$('result').hidden) chart();
    }

    tabs.forEach((tab, i) => {
        tab.addEventListener('click', () => openTab(tab.getAttribute('aria-controls')));
        tab.addEventListener('keydown', event => {
            const index = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[event.key];
            if (index == null) return;
            event.preventDefault();
            openTab(tabs[(index + tabs.length) % tabs.length].getAttribute('aria-controls'));
        });
    });
    document.querySelector('.oracle').addEventListener('click', event => {
        const link = event.target.closest('[data-open]');
        if (link) {
            if (link.id === 'trace-link') {
                $('move-select').selectedIndex = $('move-select').options.length - 1;
                const neuron = Number($('isolate').value);
                const followNeuron = game.results.length > 0 && neuron >= 0;
                if (followNeuron) $('hidden-unit').value = String(neuron);
                replay();
                selectStage(followNeuron ? 1 : 0);
            }
            openTab(link.dataset.open);
        }
    });

    let stage = 0;
    function selectStage(i, scroll = false) {
        stage = i;
        document.querySelectorAll('[data-stage]').forEach((el, j) => el.setAttribute('aria-pressed', String(j === i)));
        document.querySelectorAll('.oracle-stage').forEach((el, j) => el.hidden = i !== j);
        $('previous-stage').textContent = i ? 'Previous' : 'Back to game';
        $('next-stage').textContent = ['Follow one neuron', 'See the guess', 'See the update', 'Generate text'][i];
        if (scroll) {
            const current = document.querySelector('[data-stage="' + stage + '"]');
            current.focus({ preventScroll: true });
            if (current.getBoundingClientRect().top < 65) current.scrollIntoView({ block: 'start' });
        }
    }
    document.querySelectorAll('[data-stage]').forEach((button, i) => button.addEventListener('click', () => selectStage(i)));
    $('previous-stage').addEventListener('click', () => stage ? selectStage(stage - 1, true) : openTab('play'));
    $('next-stage').addEventListener('click', () => stage === 3 ? openTab('text') : selectStage(stage + 1, true));

    const texOptions = {
        throwOnError: false,
        strict: 'ignore',
        trust: context => context.command === '\\htmlClass'
    };
    const narrow = matchMedia('(max-width: 640px)');
    const texClass = ['tx-o', 'tx-p', 'tx-s'];
    const tint = (name, body) => `\\htmlClass{${name}}{${body}}`;
    const num = (value, digits = 3) => (Math.abs(value) < .5 * 10 ** -digits ? 0 : value).toFixed(digits);
    const factor = (value, digits) => (value < 0 && num(value, digits) !== num(0, digits) ? `(${num(value, digits)})` : num(value, digits));
    const sign = value => (value >= 0 ? 'tx-pos' : 'tx-neg');
    const percent = p => `${(p * 100).toFixed(1)}\\%`;

    function tex(element, source, fallback) {
        if (window.katex) window.katex.render(source, element, {
            ...texOptions,
            displayMode: element.tagName === 'DIV'
        });
        else element.textContent = fallback;
    }

    function renderStaticTex() {
        document.querySelectorAll('[data-tex]').forEach(element => tex(element, element.dataset.tex, element.textContent));
    }

    function logits(current) {
        return current.weights.w2.map((row, k) => row.reduce((sum, weight, j) => sum + weight * current.hidden[j], current.weights.b2[k]));
    }

    function tanhPlot(current) {
        const z = current.weights.w1.map((row, j) => row.reduce((sum, weight, i) => sum + weight * current.input[i], current.weights.b1[j]));
        const range = Math.max(3, ...z.map(Math.abs));
        const x = value => 140 + value * 126 / range,
            y = value => 64 - value * 46;
        const curve = Array.from({
            length: 61
        }, (_, i) => range * (i / 30 - 1)).map((v, i) => `${i ? 'L' : 'M'}${x(v).toFixed(1)} ${y(Math.tanh(v)).toFixed(1)}`).join('');
        const selected = Number($('hidden-unit').value);
        const dots = current.hidden.map((h, j) => {
            const cx = x(z[j]).toFixed(1), cy = y(h).toFixed(1);
            return `<g class="${h >= 0 ? 'pos' : 'neg'}"><circle cx="${cx}" cy="${cy}" r="3.5"/></g>`;
        });
        dots.push(`<rect x="${x(z[selected]) - 6}" y="${y(current.hidden[selected]) - 6}" width="12" height="12" fill="none" stroke="var(--g-accent)" stroke-width="1.5"/>`);
        $('tanh-plot').innerHTML = `<line class="axis" x1="14" y1="64" x2="266" y2="64"/><line class="axis" x1="140" y1="8" x2="140" y2="120"/>` +
            `<line class="guide" x1="14" y1="18" x2="266" y2="18"/><line class="guide" x1="14" y1="110" x2="266" y2="110"/>` +
            `<text class="tick" x="144" y="15">+1</text><text class="tick" x="144" y="124">−1</text><text class="tick" x="262" y="78">z</text>` +
            `<path class="curve" d="${curve}"/>${dots.join('')}`;
    }

    function matrix(id, weights, biases, updated, updatedBiases, columns, rows, groups) {
        let largest = 0,
            strongest = 1e-9;
        weights.forEach((row, j) => [...row, biases[j]].forEach((weight, i) => {
            largest = Math.max(largest, Math.abs((i === row.length ? updatedBiases[j] : updated[j][i]) - weight));
            strongest = Math.max(strongest, Math.abs(weight));
        }));

        const groupRow = groups ? `<tr class="oracle-groups"><th></th>${groups.map(group => `<th scope="colgroup" colspan="3">${group}</th>`).join('')}<th></th></tr>` : '';
        $(id).innerHTML = `<thead>${groupRow}<tr><th scope="col" class="oracle-corner">Unit / input</th>${columns.map(label => `<th scope="col">${label}</th>`).join('')}<th scope="col">bias</th></tr></thead><tbody>${weights.map((row, j) => `<tr><th scope="row">${rows[j]}</th>${[...row, biases[j]].map((weight, i) => {
            const change = (i === row.length ? updatedBiases[j] : updated[j][i]) - weight;
            const big = largest > 1e-9 && Math.abs(change) >= largest * .6 ? ' big-change' : '';
            const still = Math.abs(change) < .0005 ? ' still' : '';
            return `<td class="${weight >= 0 ? 'positive' : 'negative'}${big}${still}" style="--strength:${Math.round(Math.abs(weight) / strongest * 100)}%">${signed(weight)}<small>Δ ${signed(change)}</small></td>`;
        }).join('')}</tr>`).join('')}</tbody>`;
    }

    function inspect() {
        const current = state();
        const k = Number($('inspect-output').value);
        const row = current.weights.w2[k];
        const a = logits(current);
        const name = `\\text{${names[k]}}`;
        const perLine = narrow.matches ? 2 : 3;
        const terms = row.map((weight, j) => tint(sign(weight * current.hidden[j]), `${factor(weight)}\\cdot${factor(current.hidden[j])}`));
        const lines = [];
        for (let i = 0; i < terms.length; i += perLine) lines.push(terms.slice(i, i + perLine).join(' + '));
        lines[lines.length - 1] += ` + ${tint(sign(current.weights.b2[k]), factor(current.weights.b2[k]))}`;
        tex($('neuron-equation'), `\\begin{aligned}
            a_{${name}} &= \\sum_{j=1}^{8} W^{(2)}_{${names[k][0]}j}\\,h_j + b^{(2)}_{${names[k][0]}} \\\\
            &= ${lines.join(' \\\\ &\\quad + ')} \\\\
            &= ${tint(texClass[k], num(a[k]))} \\\\[4pt]
            p_{${name}} &= \\frac{e^{${num(a[k])}}}{${a.map(value => `e^{${num(value)}}`).join(' + ')}} = ${tint(texClass[k], percent(current.probabilities[k]))}
        \\end{aligned}`, `a(${names[k]}) = ${row.map((weight, j) => `(${fixed(weight)} × ${fixed(current.hidden[j])})`).join(' + ')} + (${fixed(current.weights.b2[k])}) = ${fixed(a[k])} → softmax = ${(current.probabilities[k] * 100).toFixed(1)}%`);

        const votes = [...row.map((weight, j) => ({
            label: `h<sub>${j + 1}</sub>`,
            value: weight * current.hidden[j]
        })), {
            label: 'bias',
            value: current.weights.b2[k]
        }];
        const loudest = Math.max(1e-9, ...votes.map(vote => Math.abs(vote.value)));
        $('votes-title').textContent = `Who voted for ${names[k]}?`;
        $('contributions').innerHTML = votes.map(vote => `<div class="oracle-vote"><span>${vote.label}</span><span class="oracle-vote-track"><i class="${vote.value >= 0 ? 'pos' : 'neg'}" style="--size:${(Math.abs(vote.value) / loudest * 50).toFixed(1)}%"></i></span><b class="${vote.value >= 0 ? 'pos' : 'neg'}">${signed(vote.value)}</b></div>`).join('');

        const target = Number(last.choice === k);
        const error = current.probabilities[k] - target;

        const j = current.hidden.reduce((top, h, i) => (Math.abs(h) > Math.abs(current.hidden[top]) ? i : top), 0);
        const gradient = error * current.hidden[j];
        const sub = `${names[k][0]}${j + 1}`;
        tex($('gradient-tex'), `\\begin{aligned}
            \\frac{\\partial L}{\\partial W^{(2)}_{${sub}}} &= (p_{${name}} - y_{${name}})\\,h_{${j + 1}} \\\\
            &= (${num(current.probabilities[k])} - ${target})\\cdot${factor(current.hidden[j])} = ${num(gradient)} \\\\
            W^{(2)}_{${sub}} &\\leftarrow ${num(row[j])} - 0.22\\cdot${factor(gradient)} = ${tint('tx-gold', num(after.w2[k][j]))} \\\\[4pt]
            b^{(2)}_{${names[k][0]}} &\\leftarrow ${num(current.weights.b2[k])} - 0.22\\cdot${factor(error)} = ${tint('tx-gold', num(after.b2[k]))}
        \\end{aligned}`, `∂L/∂W²(${names[k]}, h${j + 1}) = (p − y) × h${j + 1} = (${fixed(current.probabilities[k])} − ${target}) × ${fixed(current.hidden[j])} = ${fixed(gradient)}`);
        const direction = `The target y is ${target} for ${names[k]}. The bias moves ${target ? "up" : "down"} by 0.22 times the error magnitude.`;
        $('gradient-equation').textContent = `New weight ${fixed(after.w2[k][j])} (Δ ${signed(after.w2[k][j] - row[j])}), new bias ${fixed(after.b2[k])}. ${direction}${current.hidden[j] === 0 ? ' With no history every h is 0, so only the bias can move.' : ''}`;
    }

    function updateLab() {
        const current = state();
        const a = logits(current);
        const slot = ['\\text{newest}', '\\text{previous}', '\\text{oldest}'];
        tex($('input-values'), `\\mathbf{x} = \\big[\\;${[0, 1, 2].map(g => `\\underbrace{${current.input.slice(g * 3, g * 3 + 3).map((on, i) => (on ? tint(texClass[i], '\\mathbf{1}') : tint('tx-muted', '0'))).join('\\;')}}_{${slot[g]}}`).join('\\;\\big|\\;')}\\;\\big]`,
            `x = [${current.input.join(', ')}]`);
        const half = from => current.hidden.slice(from, from + 4).map(h => tint(sign(h), num(h, 2))).join(',\\ ');
        tex($('hidden-values'), `\\begin{aligned} (h_1, \\dots, h_4) &= \\big(${half(0)}\\big) \\\\ (h_5, \\dots, h_8) &= \\big(${half(4)}\\big) \\end{aligned}`, `h = [${current.hidden.map(fixed).join(', ')}]`);
        tex($('probability-values'), `\\begin{aligned} \\mathbf{a} &= \\big(${a.map((value, i) => tint(texClass[i], num(value, 2))).join(',\\ ')}\\big) \\\\ \\mathbf{p} = \\operatorname{softmax}(\\mathbf{a}) &= \\big(${current.probabilities.map((p, i) => tint(texClass[i], percent(p))).join(',\\ ')}\\big) \\end{aligned}`,
            current.probabilities.map((p, i) => `${names[i]} ${(p * 100).toFixed(1)}%`).join(', '));
        $('probability-bars').replaceChildren(...current.probabilities.map((p, i) => {
            const bar = document.createElement('span');
            bar.style.setProperty('--p', `${(p * 100).toFixed(1)}%`);
            bar.style.setProperty('--c', symbolVar(i));
            if (last.choice === i) bar.className = 'chosen';
            bar.innerHTML = `<b>${symbols[i]}</b>${names[i]}<em>${(p * 100).toFixed(1)}%</em>`;
            return bar;
        }));
        const error = current.probabilities.map((p, i) => p - Number(i === last.choice));
        tex($('loss-tex'), `\\begin{aligned} L &= -\\ln p_{\\text{${names[last.choice]}}} = -\\ln(${num(current.probabilities[last.choice])}) = ${tint('tx-gold', num(last.loss))} \\\\ \\mathbf{p} - \\mathbf{y} &= \\big(${error.map((e, i) => tint(texClass[i], num(e))).join(',\\ ')}\\big) \\end{aligned}`,
            `L = −ln(${fixed(current.probabilities[last.choice])}) = ${fixed(last.loss)}`);
        $('loss-values').textContent = `Loss is ${fixed(last.loss)} in natural log units. Game points use a different rule. Using the unrounded probability p, 100 × (1 − p) gives ${last.points} points after rounding.`;
        const i = Number($('move-select').value);
        const intro = game.results.length ? 'You chose' : 'Example move. The player chose';
        const empty = i === 0;
        $('lesson').textContent = `${intro} ${names[last.choice]}. The Oracle guessed ${names[last.prediction]}.` +
            (empty ? ' Only the biases change on the first move.' : '');
        const switches = [0, 1, 2].map(n => {
            const bits = current.input.slice(n * 3, n * 3 + 3);
            return `<div><span>${['Last pick', '2 picks ago', '3 picks ago'][n]}</span><b>${names[bits.indexOf(1)] || 'Empty'}</b>${bits.map((bit, j) =>
                `<span class="${bit ? 'on' : ''}" style="--symbol:${symbolVar(j)}">${bit}</span>`).join('')}</div>`;
        });
        $('switches').innerHTML = '<div><span>History</span><span>Pick</span><span>Orbit</span><span>Prism</span><span>Spark</span></div>' + switches.join('');
        const active = current.input.reduce((x, y) => x + y);
        $('encoding-note').textContent = `Here, ${active} of 9 switches are on. ${active < 3 ? "Empty slots stay at zero. " : ""}The player’s new pick, ${names[last.choice]}, is still hidden from the network.`;
        $('bet-note').textContent = `The Oracle picked ${names[last.prediction]} at ${percentage(current.probabilities[last.prediction])}. ${empty ? "All three scores tie, so the first symbol wins." : "It picks the highest probability."}`;
        $('rerun-title').textContent = `Chance of ${names[last.choice]} on the same input`;
        $('rerun').innerHTML = [current.probabilities, last.recheck].map((p, index) =>
            `<div><span>${index ? 'After' : 'Before'}</span><meter min="0" max="1" value="${p[last.choice]}" aria-label="${index ? 'After' : 'Before'} training"></meter><b>${percentage(p[last.choice])}</b></div>`).join('');
        const changed = key => {
            const next = after[key].flat();
            return current.weights[key].flat().filter((v, j) => v !== next[j]).length;
        };
        const count = changed('w1') + changed('b1') + changed('w2') + changed('b2');
        $('update-note').textContent = `${count} of 107 parameters changed. ${empty ? 'The inputs and hidden activations were all zero, so every weight gradient was zero.' : 'An input of zero gives its outgoing weights zero gradient.'}`;
        explainNeuron();
        const symbolHeads = symbols.map((symbol, i) => `<span class="sym-${i}" title="${names[i]}">${symbol}</span>`);
        const hiddenLabels = Array.from({
            length: 8
        }, (_, i) => `h<sub>${i + 1}</sub>`);
        matrix('weights-one', current.weights.w1, current.weights.b1, after.w1, after.b1, [0, 1, 2].flatMap(() => symbolHeads), hiddenLabels, ['newest click', 'previous', 'oldest']);
        matrix('weights-two', current.weights.w2, current.weights.b2, after.w2, after.b2, hiddenLabels, symbolHeads.map((head, i) => `${head} ${names[i]}`));
        inspect();
    }

    function updateMemory() {
        const recent = game.history.slice(-3).reverse();
        $('memory').replaceChildren(...[0, 1, 2].map(i => {
            const slot = document.createElement('li');
            const choice = recent[i];
            slot.textContent = choice === undefined ? '' : symbols[choice];
            slot.style.color = choice === undefined ? '' : symbolVar(choice);
            if (choice !== undefined) slot.dataset.symbol = String(choice);
            slot.setAttribute('aria-label', choice === undefined ? 'empty' : `${i === 0 ? 'newest' : i === 1 ? 'previous' : 'oldest'}: ${names[choice]}`);
            return slot;
        }));
    }

    function explainNeuron() {
        $('bias-offset').value = '0';
        testBias();
    }

    // Only the active switches have non-zero inputs. Each contributes
    // 1 × its weight. Include the bias even on an empty first round.
    function drawNeuron({ input, weights, hidden }, j) {
        const products = [];
        const sum = input.reduce((total, bit, i) => {
            if (!bit) return total;
            const weight = weights.w1[j][i];
            const slot = ['Last', '2 back', '3 back'][Math.floor(i / 3)];
            products.push(`<div><span>${slot}</span><b class="sym-${i % 3}">${names[i % 3]}</b><span>1 × ${factor(weight)}</span></div>`);
            return total + weight;
        }, weights.b1[j]);
        const zeroes = input.length - products.length;
        $('neuron-path').innerHTML = `
            <div class="neuron-inputs">
                ${products.join('')}
                <div><span>${zeroes} off</span><span>0</span></div>
                <div><strong>Bias</strong><span>${signed(weights.b1[j])}</span></div>
            </div>
            <svg aria-hidden="true" viewBox="0 0 42 100" preserveAspectRatio="none">
                ${Array.from({ length: products.length + 2 }, (_, n) =>
                    `<path d="M0 ${100 * (n + .5) / (products.length + 2)} C22 ${100 * (n + .5) / (products.length + 2)} 20 50 42 50" vector-effect="non-scaling-stroke"/>`).join('')}
            </svg>
            <div class="neuron-result">
                <span>Sum</span><b>${num(sum)}</b>
                <span>tanh</span><strong>${num(hidden[j])}</strong>
            </div>`;
    }

    // Isolate a single parameter without mutating either the history or the game.
    function testBias() {
        const { weights, input, hidden, probabilities } = state();
        const j = Number($('hidden-unit').value);
        const offset = Number($('bias-offset').value);
        const b1 = weights.b1.slice();
        b1[j] += offset;
        const copy = { ...weights, b1 };
        const whatIf = NeuralOracle.Network.evaluate(copy, input);
        drawNeuron({ ...whatIf, weights: copy }, j);
        tanhPlot({ ...whatIf, weights: copy });
        const k = last.choice;
        $('bias-offset').setAttribute('aria-valuetext', `Bias ${fixed(b1[j])}, offset ${signed(offset)}`);
        $('bias-result').textContent = offset === 0 ?
            `The chance of ${names[k]} starts at ${percentage(probabilities[k])}. Drag the slider to see how much this one number matters.` :
            `h${j + 1} changes from ${fixed(hidden[j])} to ${fixed(whatIf.hidden[j])}. ${names[k]} goes from ${percentage(probabilities[k])} to ${percentage(whatIf.probabilities[k])}.`;
    }
    $('bias-offset').addEventListener('input', testBias);
    $('bias-reset').addEventListener('click', () => {
        $('bias-offset').value = '0';
        testBias();
    });
    $('hidden-unit').replaceChildren(...Array.from({ length: 8 }, (_, j) => new Option('h' + (j + 1), j)));
    $('hidden-unit').addEventListener('change', explainNeuron);

    function replay() {
        const source = game.results.length ? game : example;
        const index = Number($('move-select').value);
        last = source.results[index];
        // The next prediction starts with exactly the weights this move left.
        after = source.results[index + 1]?.before || source.network;
        $('inspect-output').value = String(last.choice);
        updateLab();
    }
    $('move-select').addEventListener('change', replay);
    // Hold the history fixed. Re-evaluating the trained weights here must
    // neither train a second time nor reveal the next round's prediction.
    function showPrediction(trained, animate) {
        const round = game.results.length;
        const result = game.results[round - 1];
        const network = game.network;
        const initial = result?.snapshot ?? network.forward(game.input());
        const snapshot = trained ? network.forward(initial.input) : initial;
        $('compare').hidden = !result;
        $('before').setAttribute('aria-pressed', String(!trained));
        $('after').setAttribute('aria-pressed', String(trained));
        $('graph-title').innerHTML = result
            ? `<span class="title-prefix">Prediction for </span><span class="title-move">move ${round}</span>`
            : 'First prediction';
        window.drawOracle({
            ...snapshot,
            weights: trained || !result ? network : result.before,
            baseline: trained ? initial.probabilities : null,
            choice: result?.choice
        }, animate && motion());
        if (!result) {
            $('recap').textContent = 'No past clicks yet. All nine inputs are off, so each symbol starts with the same chance.';
            return;
        }
        const k = result.choice;
        const before = percentage(initial.probabilities[k]);
        const updated = percentage(result.recheck[k]);
        $('recap').textContent = trained
            ? `Same input, updated parameters. ${names[k]} went from ${before} to ${updated}. Ticks mark the original predictions.`
            : `The Oracle gave ${names[k]} a ${before} chance. Select “After training” to see what your click changed.`;
    }
    $('isolate').addEventListener('change', () => {
        if (!game.results.length) return;
        const j = Number($('isolate').value);
        $('trace-link').textContent = j < 0 ? `Explain move ${game.results.length}` : `Explain neuron ${j + 1}`;
    });
    $('before').addEventListener('click', () => showPrediction(false, false));
    $('after').addEventListener('click', () => showPrediction(true, true));

    function refresh(animate) {
        const round = game.results.length;
        const result = game.results[round - 1];
        $('isolate').value = '-1';
        showPrediction(false, animate);
        $('trace-link').textContent = result ? `Explain move ${round}` : 'Walk through an example';
        $('memory-label').textContent = round === 30 ? 'Final history' : 'Next input';
        updateMemory();
        const list = result ? game.results : example.results;
        $('move-select').replaceChildren(...list.map((r, i) => new Option(
            `${result ? 'Move' : 'Example'} ${i + 1} (${names[r.choice]})`, i)));
        $('move-select').value = String(list.length - 1);
        // Keep the game responsive. Rebuild the 107 table cells and
        // typeset the equations only when someone actually opens the replay.
        last = null;
    }

    function rank(score) {
        if (score >= 2450) return ['Oracle breaker', 'Well above the random average.'];
        if (score >= 2200) return ['Chaos agent', 'Above the random average.'];
        if (score >= 1950) return ['Hard to read', 'Near the average for uniform random picks.'];
        if (score >= 1650) return ['Creature of habit', 'It found a pattern and leaned on it.'];
        return ['Open book', 'The Oracle read you like a book.'];
    }

    function habits() {
        const results = game.results;
        const counts = [0, 1, 2].map(k => results.filter(r => r.choice === k).length);
        const lines = [];
        const favorite = counts.indexOf(Math.max(...counts));
        lines.push(counts[favorite] >= 14 ?
            `You picked ${symbols[favorite]} ${names[favorite]} ${counts[favorite]} of 30 times. A frequently repeated pick can become a useful signal.` :
            `Your picks were balanced: ${counts.map((c, k) => `${symbols[k]} ${c}`).join(', ')}. Balance alone is not unpredictability.`);
        const repeats = results.slice(1).filter((r, i) => r.choice === results[i].choice).length;
        const repeatRate = Math.round(repeats / 29 * 100);
        lines.push(repeatRate < 22 ?
            `You repeated your previous pick only ${repeatRate}% of the time. A random clicker repeats about 33%. Avoiding repeats is a habit too.` :
            repeatRate > 45 ? `You repeated your previous pick ${repeatRate}% of the time (random: about 33%). Streaks of the same symbol are easy to learn.` :
            `You repeated your previous pick ${repeatRate}% of the time, close to the 33% a random clicker would.`);
        let strongest = null;
        [0, 1, 2].forEach(from => {
            const next = results.slice(1).filter((r, i) => results[i].choice === from).map(r => r.choice);
            if (next.length < 4) return;
            [0, 1, 2].forEach(to => {
                const share = next.filter(choice => choice === to).length / next.length;
                if (!strongest || share > strongest.share) strongest = {
                    from,
                    to,
                    share,
                    hits: next.filter(choice => choice === to).length,
                    total: next.length
                };
            });
        });
        if (strongest && strongest.share >= .5) lines.push(`After ${symbols[strongest.from]} you went ${symbols[strongest.to]} ${strongest.hits} of ${strongest.total} times. That is exactly the kind of rule its 3-click memory can learn.`);
        const early = results.slice(0, 10).filter(r => !r.escaped).length,
            late = results.slice(-10).filter(r => !r.escaped).length;
        lines.push(late > early ?
            `It caught you ${early}/10 times in the first 10 moves and ${late}/10 in the last 10. Compare the same inputs before and after training to isolate what it learned.` :
            `It caught you ${early}/10 times early and ${late}/10 late. Hit rate alone can miss changes in confidence.`);
        $('habits').replaceChildren(...lines.map(line => {
            const item = document.createElement('li');
            item.textContent = line;
            return item;
        }));
    }

    function chart() {
        const chartCanvas = $('confidence-chart');
        const ctx = chartCanvas.getContext('2d');
        if (!ctx) return;
        const {
            width,
            height
        } = chartCanvas.getBoundingClientRect();
        if (!width) return;
        const dpr = Math.min(devicePixelRatio || 1, 2);
        chartCanvas.width = Math.round(width * dpr);
        chartCanvas.height = Math.round(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);
        const pad = 8,
            slot = (width - pad * 2) / 30,
            base = height - 22;
        game.results.forEach((r, i) => {
            const p = r.snapshot.probabilities[r.choice];
            ctx.fillStyle = r.escaped ? pal.verdigris : pal.rose;
            ctx.fillRect(pad + i * slot + slot * .15, base - p * (base - 8), slot * .7, p * (base - 8));
        });
        ctx.strokeStyle = pal.ink2;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.globalAlpha = .8;
        ctx.beginPath();
        ctx.moveTo(pad, base - (base - 8) / 3);
        ctx.lineTo(width - pad, base - (base - 8) / 3);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
        ctx.fillStyle = pal.ink3;
        ctx.font = `${Math.round(clamp(width / 42, 11, 16))}px ${SANS}`;
        ctx.fillText('Move 1', pad, height - 5);
        ctx.textAlign = 'end';
        ctx.fillText('Move 30', width - pad, height - 5);
        ctx.textAlign = 'start';
    }

    function shareUrl() {
        const url = new URL(location.pathname, location.origin);
        url.searchParams.set('challenge', challenge);
        if (game.results.length === 30) url.searchParams.set('beat', String(game.score));
        return url.href;
    }

    function shareText() {
        const escaped = game.results.filter(result => result.escaped).length;
        const pattern = game.results.map(result => result.escaped ? '🟩' : '🟪');
        return `OUTCLICK THE ORACLE · ${challenge} · v1\n${game.score}/3000 surprise points · ${escaped}/30 escapes · ${rank(game.score)[0]}\n${[0, 10, 20].map(start => pattern.slice(start, start + 10).join('')).join('\n')}\nA 107-parameter neural net tried to predict me. Can you beat my score against the same starting brain?\n${shareUrl()}`;
    }

    function scoreCard() {
        const card = document.createElement('canvas');
        card.width = 1080;
        card.height = 1350;
        const ctx = card.getContext('2d');
        ctx.fillStyle = pal.canvas;
        ctx.fillRect(0, 0, 1080, 1350);
        ctx.strokeStyle = pal.rule;
        ctx.lineWidth = 2;
        ctx.strokeRect(40, 40, 1000, 1270);
        ctx.fillStyle = pal.gold;
        [
            [40, 40, 1, 1],
            [1040, 1310, -1, -1]
        ].forEach(([x, y, dx, dy]) => {
            ctx.fillRect(dx > 0 ? x : x - 56, y - (dy > 0 ? 0 : 2), 56, 2);
            ctx.fillRect(x - (dx > 0 ? 0 : 2), dy > 0 ? y : y - 56, 2, 56);
        });
        ctx.textAlign = 'center';
        ctx.fillStyle = pal.ink3;
        ctx.font = `500 28px ${MONO}`;
        ctx.fillText('A neural network tried to predict me', 540, 140);
        ctx.fillStyle = pal.ink;
        ctx.font = `600 104px ${DISPLAY}`;
        ctx.fillText('Outclick the Oracle', 540, 250);
        ctx.font = `500 200px ${MONO}`;
        ctx.fillStyle = pal.gold;
        ctx.fillText(game.score.toLocaleString('en-US'), 540, 470);
        ctx.font = `500 36px ${MONO}`;
        ctx.fillStyle = pal.ink2;
        ctx.fillText('of 3,000 surprise points', 540, 565);
        ctx.font = `600 80px ${DISPLAY}`;
        ctx.fillStyle = pal.ink;
        ctx.fillText(rank(game.score)[0], 540, 680);
        const size = 78,
            gap = 12,
            left = 540 - (10 * size + 9 * gap) / 2;
        game.results.forEach((r, i) => {
            const x = left + (i % 10) * (size + gap),
                y = 750 + Math.floor(i / 10) * (size + gap);
            ctx.fillStyle = r.escaped ? pal.verdigris : pal.rose;
            ctx.fillRect(x, y, size, size);
            ctx.fillStyle = pal.canvas;
            ctx.font = `600 40px ${SANS}`;
            ctx.fillText(symbols[r.choice], x + size / 2, y + size / 2 + 14);
        });
        const escapes = game.results.filter(r => r.escaped).length;
        ctx.font = `500 32px ${MONO}`;
        ctx.fillStyle = pal.ink2;
        ctx.fillText(`${escapes} of 30 escapes, best streak ${game.bestStreak}, brain ${challenge}`, 540, 1090);
        ctx.font = `600 56px ${DISPLAY}`;
        ctx.fillStyle = pal.ink;
        ctx.fillText('Think you are less predictable?', 540, 1190);
        ctx.font = `500 30px ${MONO}`;
        ctx.fillStyle = pal.gold;
        ctx.fillText('adamdjellouli.com/tools/neural_oracle', 540, 1250);
        return card;
    }

    function finish() {
        document.querySelectorAll('[data-choice]').forEach(button => {
            button.disabled = true;
        });
        const escapes = game.results.filter(result => result.escaped).length;
        const [title, line] = rank(game.score);
        $('result-rank').textContent = `Experiment complete: ${title}`;
        $('result-title').textContent = `${game.score.toLocaleString()} points. ${line}`;
        let summary = `${escapes} of 30 picks escaped it, up to ${game.bestStreak} in a row. Clicking truly at random averages about 2,000.`;
        if (rival !== null) summary += game.score > rival ? ` You beat your friend’s ${rival.toLocaleString()} by ${(game.score - rival).toLocaleString()}.` : ` Your friend’s ${rival.toLocaleString()} still stands. Restart the same brain and try again.`;
        $('result-summary').textContent = summary;
        $('native-share').hidden = typeof navigator.share !== 'function';
        $('result').hidden = false;
        habits();
        chart();
        $('result-title').focus({
            preventScroll: true
        });
        $('result').scrollIntoView({
            behavior: motion() ? 'smooth' : 'auto',
            block: 'start'
        });
        sound.finish(game.score >= 2000);
        if (game.score > best) {
            best = game.score;
            try {
                localStorage.setItem(storageKey, String(best));
            } catch (_) {}
        }
        $('best').textContent = `Best on this device: ${best.toLocaleString()}`;
    }

    function play(choice) {
        const result = game.play(choice);
        if (!result) return;
        const caught = game.results.filter(r => !r.escaped).length;
        $('score').textContent = game.score.toLocaleString();
        $('round').textContent = `${game.results.length} / 30`;
        $('streak').textContent = String(game.streak);
        $('accuracy').textContent = `${Math.round(caught / game.results.length * 100)}%`;
        $('verdict').textContent = result.escaped ? 'Escaped' : 'Predicted';
        $('verdict').className = result.escaped ? 'escaped' : 'caught';
        $('points-pop').textContent = `+${result.points} points`;
        const p = result.snapshot.probabilities;
        $('feedback').textContent = game.results.length === 1
            ? `The Oracle picked Orbit to break the tie. You chose ${names[choice]}.`
            : result.escaped ? `It guessed ${names[result.prediction]}. You chose ${names[choice]}.` : `It guessed ${names[choice]} correctly.`;
        const n = game.results.length;
        if (n <= 4 && game.history.every(pick => pick === 0)) {
            $('feedback').textContent = n === 1 ? 'Orbit won the opening tie. Pick it three more times.'
                : n < 4 ? `Orbit had a ${percentage(p[0])} chance. Pick it ${n === 2 ? 'twice' : 'once'} more.`
                : `Orbit had a ${percentage(p[0])} chance. Now try Prism.`;
        }
        const marker = $('history').children[n - 1];
        marker.className = result.escaped ? 'escaped' : 'caught';
        marker.title = `Move ${game.results.length}: ${names[choice]}, ${result.escaped ? 'escaped' : 'predicted'}, +${result.points}`;
        marker.setAttribute('role', 'img');
        marker.setAttribute('aria-label', marker.title);
        marker.removeAttribute('aria-hidden');
        sound.click(choice);
        if (result.escaped) sound.escape(game.streak, result.points);
        else sound.caught(p[result.prediction]);
        if (sound.enabled && !result.escaped && navigator.vibrate) navigator.vibrate(35);
        refresh(true);
        if (game.results.length === 30) finish();
    }

    function reset() {
        game = new NeuralOracle.Game(seed);
        selectStage(0);
        $('verdict').textContent = '';
        $('verdict').className = '';
        $('points-pop').textContent = '';
        $('feedback').textContent = 'Try Orbit four times, then switch to Prism.';
        $('score').textContent = '0';
        $('round').textContent = '0 / 30';
        $('streak').textContent = '0';
        $('accuracy').textContent = '—';
        $('result').hidden = true;
        $('share-fallback').hidden = true;
        $('share-status').textContent = '';
        $('best').textContent = `Best on this device: ${best ? best.toLocaleString() : '—'}`;
        $('history').replaceChildren(...Array.from({
            length: 30
        }, () => {
            const marker = document.createElement('span');
            marker.setAttribute('aria-hidden', 'true');
            return marker;
        }));
        document.querySelectorAll('[data-choice]').forEach(button => {
            button.disabled = false;
        });
        refresh(false);
    }

    async function copy(text) {
        try {
            await navigator.clipboard.writeText(text);
            $('share-status').textContent = 'Copied! Paste it into a post or send it to a friend.';
        } catch (_) {
            $('share-fallback').value = text;
            $('share-fallback').hidden = false;
            $('share-fallback').focus();
            $('share-fallback').select();
            $('share-status').textContent = 'Clipboard unavailable. Copy the selected challenge below.';
        }
    }

    if (rival !== null) {
        $('rival').hidden = false;
        $('rival').textContent = `A friend scored ${rival.toLocaleString()} against this exact brain. Beat it.`;
    }
    syncSoundButton();
    document.querySelectorAll('[data-choice]').forEach(button => button.addEventListener('click', () => play(Number(button.dataset.choice))));
    document.addEventListener('keydown', event => {
        if ($('play').hidden || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
        if (/^[123]$/.test(event.key) && game.results.length < 30) {
            event.preventDefault();
            play(Number(event.key) - 1);
        }
    });
    ['restart', 'play-again'].forEach(id => $(id).addEventListener('click', () => {
        reset();
        $('tab-play').scrollIntoView({block: 'nearest'});
        document.querySelector('[data-choice]').focus({
            preventScroll: true
        });
    }));
    $('sound').addEventListener('click', () => {
        sound.set(!sound.enabled);
        syncSoundButton();
    });
    $('inspect-output').addEventListener('change', inspect);
    narrow.addEventListener('change', () => { if (last) inspect(); });
    if (window.katex) renderStaticTex();
    else if ($('katex-script')) $('katex-script').addEventListener('load', () => {
        renderStaticTex();
        if (last) updateLab();
    });
    $('share').addEventListener('click', () => copy(shareText()));
    $('native-share').addEventListener('click', async () => {
        try {
            await navigator.share({
                title: 'Outclick the Oracle',
                text: shareText().split('\n').slice(0, 5).join('\n'),
                url: shareUrl()
            });
        } catch (error) {
            if (error.name !== 'AbortError') copy(shareText());
        }
    });
    $('card').addEventListener('click', () => {
        scoreCard().toBlob(blob => {
            if (!blob) {
                $('share-status').textContent = 'Could not create the image in this browser.';
                return;
            }
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = `outclick-the-oracle-${challenge}-${game.score}.png`;
            document.body.append(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(link.href), 4000);
            $('share-status').textContent = 'Score card saved. Post it with your challenge link.';
        }, 'image/png');
    });
    new ResizeObserver(() => {
        if (!$('result').hidden) chart();
    }).observe($('confidence-chart'));
    window.ToolShared.onThemeChange(() => {
        pal = readPalette();
        if (!$('result').hidden) chart();
    });
    reset();
    function readLessonLink() {
        if (location.hash && !location.hash.startsWith('#lesson-')) return;
        const id = location.hash ? location.hash.slice(8).split('/')[0] : defaultTab;
        openTab(Object.hasOwn(headings, id) ? id : defaultTab, false);
    }
    readLessonLink();
    window.addEventListener('hashchange', readLessonLink);
})();
