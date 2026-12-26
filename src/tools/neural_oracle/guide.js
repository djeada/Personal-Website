(function() {
    'use strict';
    const model = window.OracleDecoder;
    const checkpoints = window.OracleCheckpoints;
    const { vocab, eos, counts, tokenize, decode, forward, width } = model;
    const $ = id => document.getElementById(id);
    const scene = $('guide-scene');
    const page = $('guide-page');
    const next = $('guide-next');
    const percent = p => p > 0 && p < .0005 ? '<0.1%' : (100 * p).toFixed(1) + '%';
    const decimal = x => Math.abs(x) < .005 ? '0.00' : x.toFixed(2);
    const number = x => x.toLocaleString('en-US');
    const name = id => id === eos ? 'EOS' : vocab[id];
    const label = id => name(id) === '.' ? 'period' : name(id);
    const prompt = subject => 'The ' + subject + ' is';
    const subjects = ['sky', 'grass'];
    const examples = subjects.map(word => forward(tokenize(prompt(word))));
    const state = {
        index: 0, guess: '', subject: 0, masked: false, lookup: 2, unit: 13, score: null,
        generated: [], stop: '', checkpoint: 0, scale: '', chat: 0, answer: ''
    };
    const rows = () => examples[state.subject];
    const subject = () => subjects[state.subject];
    const last = () => rows().at(-1);
    const token = () => name(last().next);

    // Every control here uses a fixed label or an ID in the decoder vocabulary.
    function button(action, value, text, pressed, primary = false) {
        const selected = pressed == null ? '' : ` aria-pressed="${pressed}"`;
        return `<button type="button" data-${action}="${value}"${selected}${primary ? ' class="primary"' : ''}>${text}</button>`;
    }
    function chooseSubject() {
        return `<div class="guide-choices" role="group" aria-label="Change the subject">
            ${subjects.map((s, i) => button('subject', s, prompt(s), state.subject === i)).join('')}
        </div>`;
    }
    function cells(values, id = '') {
        return `<div ${id ? `id="${id}"` : ''} class="guide-cells">${values.map(x =>
            `<span style="--ink-cell:var(--g-${x < 0 ? 'ember' : 'accent'});--density:${Math.min(1, Math.abs(x)) * 21}%" title="${decimal(x)}">${decimal(x)}</span>`).join('')}</div>`;
    }
    function meter(text, p) {
        return `<div class="guide-meter"><span>${text}</span><div><i style="width:${100 * p}%"></i></div><b>${percent(p)}</b></div>`;
    }
    function layout(question, introduction, visual, action, result = '') {
        return `<div class="guide-copy"><h2 tabindex="-1">${question}</h2><p>${introduction}</p></div>
            <div class="guide-demo">${visual}</div>
            <div class="guide-action">${action}<p class="guide-result" role="status">${result}</p></div>`;
    }

    // One picture pairs two prefixes which end with the same word.
    function landscape() {
        const blades = Array.from({ length: 42 }, (_, i) => {
            const x = (i * 193) % 596, y = 313 - ((i * 13) % 36);
            const h = 7 + (i * 7) % 13;
            return `<path d="M${x - 6} ${y - h * .7}q4 2 6 ${h * .7}q0 -${h * .6} 6 -${h}"/>`;
        });
        return `<svg class="guide-landscape" viewBox="0 0 600 320" preserveAspectRatio="none" aria-hidden="true">
            <g stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round">
                <g style="color:var(--g-ember)">
                    <circle cx="505" cy="68" r="31" fill="currentColor" fill-opacity=".12"/>
                    ${Array.from({ length: 16 }, (_, i) => `<path d="M505 27v-10" transform="rotate(${22.5 * i} 505 68)"/>`).join('')}
                </g>
                <g style="color:var(--g-accent)">
                    <path d="M381 101h142a14 14 0 0 0-14-14h-7a26 26 0 0 0-49-9 24 24 0 0 0-43 9h-10q-19 0-19 14Z" fill="var(--g-panel)"/>
                    <path d="M403 109h46m9 0h8M23 27h66m-51 8h20m310 84h142m17 0h14M273 136h60m-208-5h71"/>
                    <path d="M285 31q8-2 14 6 4-10 14-10m23 21q6-1 10 5 3-7 11-7"/>
                </g>
                <g style="color:var(--g-verdigris)">
                    <path d="M-1 161Q96 118 282 165T601 137V321H-1Z" fill="var(--g-panel)"/>
                    <path d="M-1 161Q96 118 282 165T601 137V321H-1Z" fill="currentColor" fill-opacity=".065"/>
                    <path d="M-1 185Q114 156 238 174C406 202 478 115 601 161M-1 190q66-16 136-14M398 173q83-23 142-18M416 181q77-20 119-19"/>
                    <path d="M-1 278Q119 251 280 269T601 230V321H-1Z" fill="currentColor" fill-opacity=".05"/>
                    <path d="M516 261q-3-37 16-70m-17 42q-3-24-25-32 6 20 25 32Zm3-17q22-3 29-20-19 1-29 20ZM465 273q3-28-9-56m8 31q-1-18-18-24 2 16 18 24Zm2 5q16-10 18-25-17 7-18 25Zm90-7q0-24 9-37m-9 31q8-17 20-18-3 10-20 18Z"/>
                    ${blades.join('')}
                </g>
            </g>
        </svg>`;
    }
    function opening() {
        const guessed = state.guess;
        const pairs = examples.map((r, i) => {
            const row = r.at(-1);
            return `<div class="guide-phrase">${prompt(subjects[i])} <strong>${guessed ? name(row.next) : '?'}</strong>
                ${guessed ? `<small>${percent(row.probabilities[row.next])}</small>` : ''}</div>`;
        }).join('');
        const words = ['blue', 'green', 'white'];
        const feedback = guessed ?
            `${guessed === 'blue' ? 'You and the model picked blue.' : 'You picked ' + guessed + '. The model favors blue.'} Both sentences end in <b>is</b>. How did it know which color to pick?`
            : 'Try predicting a word before our tiny model does. It trained on just four sentences.';
        return layout('Can you predict the next word?',
            'The Oracle scored three possible moves. A language model scores possible pieces of text. A large language model (LLM) does this on a much bigger scale.',
            `<div class="guide-picture ${guessed ? 'answered' : ''}">${landscape()}${pairs}</div>`,
            `<h3>What comes after “The sky is”?</h3>
             <div class="guide-choices">${words.map(w => button('guess', w, w, guessed === w)).join('')}</div>`,
            feedback);
    }

    function split() {
        const text = prompt(subject());
        const words = rows().map(({ id }) => name(id));
        const pieces = words.map((w, i) => `<div>
            <span class="guide-letters">${[...w].map(c => `<b>${c}</b>`).join('')}</span>
            <span class="guide-down"></span>
            <strong>${w}</strong><span class="guide-down"></span>
            <code>ID ${rows()[i].id}</code></div>`).join('');
        return layout('What goes into the network?',
            'First a tokenizer splits your text into pieces called <b>tokens</b>. This tiny one uses whole words and punctuation. It looks up each piece in a numbered list, its vocabulary.',
            `<div class="guide-tokens">${pieces}</div>
             <p class="guide-caption">${text.length} characters including spaces. ${words.length} tokens. ${words.length} IDs.</p>`,
            chooseSubject(),
            'Switch the noun. The middle ID changes. A real tokenizer might split “playing” into “play” and “ing”, or keep a space with a word.');
    }

    function lookup() {
        const { id, embedding } = rows()[state.lookup];
        const hot = vocab.map((_, i) => `<span class="${i === id ? 'picked' : ''}">${+(i === id)}</span>`).join('');
        const options = rows().map((r, i) => button('lookup', i, `${name(r.id)} <small>ID ${r.id}</small>`, i === state.lookup)).join('');
        return layout('Is the input mostly zeros?',
            'An ID selects a row in a table, counting from zero. Each row holds a list of numbers, or vector. The model learns this vector during training. It’s called an <b>embedding</b>.',
            `<div class="guide-choices lookup-choices" role="group" aria-label="Choose a token">${options}</div>
             <div class="guide-key">One-hot notation for ID ${id}</div><div id="guide-hot">${hot}</div>
             <p class="guide-caption">Just like the Oracle, one switch per choice. Only “${name(id)}” is on.</p>
             <div class="guide-key">What the model reads from row ${id}</div>
             ${cells(embedding, 'guide-vector')}
             <p class="guide-caption">8 learned numbers for “${name(id)}”. This is a dense vector.</p>`,
            '<h3>Pick a token to look it up.</h3>',
            'The zeros are one way to write the ID on paper. The model skips them. Three tokens give us <b>3 rows × 8 numbers = 24 input values</b>.');
    }

    function attention() {
        // Keep all three positions. Change only whether the final query
        // can use the middle word, so the two prompts can be compared.
        const row = state.masked ? forward(tokenize(prompt(subject())), 1, undefined, 1).at(-1) : last();
        const flows = row.attention.map((a, i) => {
            if (!a) return '';
            const x = 50 + 100 * i;
            return `<path d="M${x} 3 C${x} 51 150 36 150 83" fill="none" stroke="var(--g-${i === 1 ? 'accent' : 'rule-strong'})" stroke-width="${1 + a * 16}"/>`;
        }).join('');
        return layout('How does “is” get context?',
            '<b>Attention</b> mixes information from the current and earlier tokens. The model compares a request from “is” (a query) with a key from each token. The closer the match, the more of that token’s information (its value) goes into the mix.',
            `<div class="guide-sources${state.masked ? ' mask' : ''}">${rows().map((r, i) => `<div><strong>${name(r.id)}</strong><small>${percent(row.attention[i])}</small></div>`).join('')}</div>
             <svg class="guide-stream" viewBox="0 0 300 86" preserveAspectRatio="none" aria-hidden="true">${flows}</svg>
             <div class="guide-destination">“is” with context</div>
             <div class="guide-key">First add a position signal to the embedding for “is”</div>${cells(row.input)}
             <div class="guide-key">After mixing and adding back the input</div>${cells(row.residual)}`,
            chooseSubject() + `<button id="guide-mask" type="button" aria-pressed="${state.masked}">${state.masked ? 'Restore the middle word' : 'Hide the middle word from “is”'}</button>`,
            state.masked
                ? `Now switch between the two sentences. Both give <b>“${name(row.next)}” at ${percent(row.probabilities[row.next])}</b>. With the only different word blocked, “is” gets exactly the same information.`
                : `“${subject()}” contributes <b>${percent(row.attention[1])}</b> of the mix. After the rest of the network runs, it predicts <b>“${name(row.next)}” at ${percent(row.probabilities[row.next])}</b>. Try hiding the middle word.`);
    }
    function layers() {
        const row = last();
        const j = state.unit;
        const weights = model.neuronWeights(j);
        const sum = row.residual.reduce((s, v, i) => s + v * weights[i], 0);
        const neurons = row.hidden.map((value, i) => button('neuron', i, decimal(value), j === i)).join('');
        return layout('Do all layers have the same size?',
            'After attention, a small neural network works on each row separately. Here it expands 8 numbers to 16, then reduces them to 8. Together, attention and this network form a <b>transformer block</b>.',
            `<div class="guide-key">8 numbers for “is” after attention</div>${cells(row.residual)}
             <div class="guide-key">Select one of the 16 neurons</div><div class="guide-neurons">${neurons}</div>
             <div class="guide-key">8 numbers after shrinking and adding back the earlier row</div>${cells(row.output)}`,
            `<h3>Inside neuron ${j + 1}</h3>
             <p>As with the two switches, multiply each input by its weight, then add all 8 products.</p>
             <div class="guide-mini">First term ≈ ${decimal(row.residual[0])} × ${decimal(weights[0])}</div>`,
            `All 8 products sum to <b>${decimal(sum)}</b>. The same ReLU we used for the lamp gives <b>${decimal(row.hidden[j])}</b>. In a stack of blocks, these 8 numbers feed the next block. Each block has its own weights.`);
    }

    function scores() {
        const row = last();
        const best = row.next;
        const id = state.score ?? best;
        const parts = model.tokenWeights(id);
        const ranking = row.probabilities.map((p, i) => ({ p, i })).sort((a, b) => b.p - a.p);
        const options = ranking.map(({ p, i }) => button('score', i,
            `<span>${label(i)}</span><b>${percent(p)}</b><i style="width:${100 * p}%"></i>`, id === i)).join('');
        return layout('How do numbers become a word?',
            `The last row now carries context from “${prompt(subject())}”. Each of the 12 possible next tokens has its own set of 8 weights. Multiply and add again to get a score for each token.`,
            `<div class="guide-key">Final row for “is”</div>${cells(row.output)}
             <div class="guide-key">Select a token to see its score</div>
             <div class="guide-scores">${options}</div>
             <p class="guide-caption">For “${label(id)}”, the sum starts with ${decimal(row.output[0])} × ${decimal(parts[0])}. All 8 products add up to ${decimal(row.logits[id])}.</p>`,
            chooseSubject(),
            `<b>Softmax</b> turns all the scores into probabilities totaling 100%. Our program picks the most likely token, “${token()}”. A chat app can also sample a less likely token. Either way, only one gets added.`);
    }

    function loopData() {
        const prefix = tokenize(prompt(subject()));
        const ids = prefix.concat(state.generated.filter(id => id !== eos));
        const row = forward(ids).at(-1);
        return { ids, row, stopped: state.generated.at(-1) === eos };
    }

    function loop() {
        const { ids, row, stopped } = loopData();
        const end = row.next === eos;
        let action = '', result = '';
        if (stopped) {
            action = '<h3>Generation stopped.</h3>';
            result = 'The program read the end-of-sequence token (EOS) and kept it out of the sentence. A token limit could also have stopped the loop earlier.';
        } else if (end) {
            action = `<h3>Does the period end the loop?</h3>
                <div class="guide-choices">${button('stop', 'stop', 'Yes, stop', state.stop === 'stop')}
                ${button('stop', 'continue', 'Run it again', state.stop === 'continue')}</div>`;
            if (state.stop) result = (state.stop === 'continue' ? 'Right, predict again. ' : 'There’s one more pass. ') +
                'The period is ordinary text. The model still gets another turn. It now favors EOS, a special end-of-sequence token.';
        } else {
            action = `<h3>${ids.length === 3 ? 'Try the first pass.' : 'The input just grew.'}</h3>`;
            result = ids.length === 3
                ? 'Add the chosen word. Watch the input count and the weight count.'
                : 'Here we run all four tokens again. In a larger model, a cache can save the earlier tokens’ keys and values. Then only the newest token needs a fresh calculation.';
        }
        const waiting = end && !stopped && !state.stop;
        const choice = end ? 'EOS' : label(row.next);
        const nextLabel = stopped ? 'Stopped' : waiting ? 'Answer first' : end ? 'Read EOS' : row.next === vocab.indexOf('.') ? 'Add period' : `Add “${choice}”`;
        const pieces = ids.map((id, i) => (i && name(id) !== '.' ? ' ' : '') +
            (i < 3 ? name(id) : `<strong>${name(id)}</strong>`)).join('');
        return layout('Where is the feedback loop?',
            'The program appends the chosen token to the input and runs the same model again. This is called <b>autoregressive generation</b>. The weights stay fixed.',
            `<div class="guide-cycle ${stopped ? 'ended' : ''}">
                <div>
                    <div class="guide-key">Input for pass ${ids.length - 2}</div>
                    <div id="guide-context">${pieces}</div>
                    <p class="guide-caption">${ids.length} tokens × ${width} = ${ids.length * width} input values</p>
                </div>
                <span class="guide-down"></span>
                <div class="cycle-model">Same network <b>${counts.total} weights</b></div>
                <span class="guide-down"></span>
                <div class="cycle-pick">${stopped ? 'Stop token' : waiting ? 'Next prediction' : 'Highest probability'}
                    <b>${waiting ? '?' : `${choice} &nbsp; ${percent(row.probabilities[row.next])}`}</b>
                </div>
                <svg aria-hidden="true" viewBox="0 0 42 160" preserveAspectRatio="none">
                    <path d="M1 157H36V4H3m6 5-6-5 6-4" vector-effect="non-scaling-stroke"/>
                </svg>
            </div>
            <div class="guide-choices">
                <button type="button" class="primary" id="guide-append"${stopped || waiting ? ' disabled' : ''}>${nextLabel}</button>
                <button type="button" id="guide-rewind"${ids.length === 3 ? ' disabled' : ''}>Reset loop</button>
            </div>`, action, result);
    }

    function training() {
        const c = checkpoints[state.checkpoint];
        const example = c.examples[state.subject];
        const prefix = prompt(subject());
        return layout('How did it learn to do that?',
            'Training starts with text that already has an answer. At each position, the next token is the target. Here the last target, after the period, is EOS.',
            `<div class="guide-key">Known training example</div>
             <div class="training-example">${prefix} <strong>${token()}</strong>. <strong>EOS</strong></div>
             <label class="checkpoint-label" for="guide-training">Replay training <b id="training-count">${c.step} of 80 updates</b></label>
             <input id="guide-training" type="range" min="0" max="${checkpoints.length - 1}" step="1" value="${state.checkpoint}" aria-valuetext="${c.step} updates">
             <div id="training-result" role="status">${trainingResult(c, example)}</div>`,
            '<h3>Drag from 0 to 80 updates.</h3>',
            'For the lamp we changed one weight. Here a low probability for the target means a large error. Backpropagation tells us how each weight affects it, so we can adjust many weights together. During generation those weights stay fixed.');
    }
    function trainingResult(c, example) {
        return `${meter('“' + token() + '” after “is”', example.answer)}${meter('EOS after “.”', example.end)}
            <p class="guide-caption">The first weight used to score “blue” is <b>${c.weight.toFixed(3)}</b>. These snapshots come from training on four sentences. Some updates improve one prediction at the expense of another.</p>`;
    }

    function scale() {
        const grew = !!state.scale;
        const length = grew ? 4 : 3;
        const d = 2048, blocks = 18, vocabulary = 32000;
        const perBlock = 4 * d * d + 2 * d * (4 * d);
        const total = vocabulary * d + blocks * perBlock;
        const input = (prompt(subject()) + (grew ? ' ' + token() : '')).split(' ');
        const choices = [['inputs', 'More input values'], ['weights', 'More weights']];
        return layout('A billion of what?',
            'The lamp had 6 weights. The Oracle has 107 parameters and our tiny language model has 704. A <b>parameter</b> is a number learned in training. A “1B” model has about a billion. In this example each of the 18 blocks reuses its own weights for every token.',
            `<div class="guide-key">Example with 2,048 numbers per token</div>
             <div class="guide-length">${input.map(word => `<div><b>${word}</b><span>${'<i></i>'.repeat(16)}</span></div>`).join('')}</div>
             <p class="guide-caption">Each square stands for 128 numbers.</p>
             <div class="guide-totals">
                <div>Input values<strong>${number(length * d)}</strong>${length} × 2,048</div>
                <div>Learned weights<strong>${number(total)}</strong>18 blocks and one shared table</div>
             </div>
             <div class="guide-budget" style="--table-ratio:${vocabulary * d / perBlock}" aria-hidden="true">${'<i></i>'.repeat(blocks)}</div>
             <p class="guide-caption">The token table stores ${number(vocabulary * d)} weights. Each of the 18 blocks adds ${number(perBlock)} more to mix tokens and transform each row.</p>`,
            `<h3>What grows when we add “${token()}”?</h3>
            <div class="guide-choices">${choices.map(([v, text]) => button('grow', v, text, state.scale === v)).join('')}</div>`,
            grew ? `${state.scale === 'inputs' ? 'Right.' : 'The weight count stayed fixed.'} We added 2,048 input values. The model reused all its weights. <button type="button" id="guide-shrink">Remove the token</button>` :
                'This is a size calculation for a larger model. We’ll use the same token split as before.');
    }

    const reply = ['Air', ' scat', 'ters', ' blue', ' light', ' more', ' than', ' red', '.', 'End of turn'];
    function chat() {
        const stopped = state.chat === reply.length;
        const pieces = reply.slice(0, Math.min(state.chat, reply.length - 1));
        const feedback = {
            context: 'Exactly. Earlier messages help only if the app includes them, or a saved summary, in the new context. The learned weights can stay the same.',
            train: 'The model can answer without retraining. The app supplies earlier messages as part of the input. Try the other answer.'
        };
        const visual = `<div class="guide-key">Illustrative chat · possible token split</div>
            <div class="chat-line"><b>You</b><span>Why is the sky blue?</span></div>
            <div class="chat-line"><b>Assistant</b><div class="reply">${pieces.map(t => `<span>${t}</span>`).join('')}${stopped ? '<small>End of turn</small>' : '<i></i>'}</div></div>
            ${stopped ? '<div class="chat-line"><b>You</b><span>What about at sunset?</span></div>' : ''}
            <div class="guide-choices">
                <button type="button" id="chat-step" class="primary" ${stopped ? 'disabled' : ''}>${stopped ? 'Stopped' : 'Generate one token'}</button>
                ${stopped ? '' : '<button type="button" id="chat-finish">Finish reply</button>'}
                <button type="button" id="chat-reset">Reset</button>
            </div>
            <p class="guide-caption">This is a scripted illustration. The four-sentence model cannot answer this question.</p>`;
        return layout('What happens in a real chat?',
            'The app formats the instructions, earlier messages and your question into one input, with markers for who said what. Models trained on examples of conversations can learn to continue in the assistant’s role.',
            visual,
            stopped ? `<h3>How can it answer the follow-up?</h3><div class="guide-choices">
                ${button('answer', 'train', 'Train again', state.answer === 'train')}
                ${button('answer', 'context', 'Include the chat', state.answer === 'context')}</div>` :
                '<h3>Build the reply one piece at a time.</h3>',
            stopped ? feedback[state.answer] || 'The app saw an end-of-turn token and stopped. The new question leaves out the word “sky”.' :
                'Each piece joins the input. Even a single word like “scatters” can take two steps. The app can stop at an end-of-turn token or a length limit.');
    }
    const basics = window.OracleBasics({ layout, button });
    const symbols = window.OracleSymbols({ layout, percent });
    const chapters = [
        ['One neuron', 'Neuron', [
            ['neuron', 'Inputs', basics.neuron, 'Try weights'],
            ['weights', 'Weights', basics.weights, 'Try a negative sum'],
            ['activation', 'Activation', basics.activation, 'Add a layer']
        ]],
        ['Small networks', 'Network', [
            ['hidden', 'Hidden layer', basics.hidden, 'Test all inputs'],
            ['cases', 'Four cases', basics.cases, 'Teach the network'],
            ['learning', 'Learning', basics.learning, 'Predict a symbol'],
            ['symbols', 'Symbols', symbols.view, 'Predict a word']
        ]],
        ['Language models', 'Language', [
            ['next-word', 'Next word', opening, 'Split the sentence'],
            ['tokens', 'Tokens', split, 'Look up an ID'],
            ['embeddings', 'Embeddings', lookup, 'Mix the words'],
            ['attention', 'Attention', attention, 'Follow one layer'],
            ['layers', 'Layers', layers, 'Score the words']
        ]],
        ['Generating text', 'Generation', [
            ['prediction', 'Prediction', scores, 'Run the loop'],
            ['generation', 'Generation', loop, 'See training'],
            ['training', 'Training', training, 'Scale up to 1B'],
            ['parameters', 'Parameters', scale, 'Try a chat'],
            ['chat', 'Chat', chat, 'Open text lab']
        ]]
    ];
    const steps = [];
    const chapterBar = $('guide-chapters');
    chapters.forEach(([title, short, pages], chapter) => {
        const jump = document.createElement('button');
        jump.type = 'button';
        jump.innerHTML = `<b>${chapter + 1}</b><span>${title}</span><span>${short}</span>`;
        jump.setAttribute('aria-label', title);
        const first = steps.length;
        jump.addEventListener('click', () => moveTo(first));
        chapterBar.append(jump);
        const group = document.createElement('optgroup');
        group.label = title;
        pages.forEach(([slug, name, view, action]) => {
            steps.push({ slug, view, action, chapter });
            group.append(new Option(name, slug));
        });
        page.append(group);
    });

    function render(focus) {
        const { slug, view, action, chapter } = steps[state.index];
        scene.dataset.topic = slug;
        scene.innerHTML = view();
        page.value = slug;
        Array.from(chapterBar.children).forEach((el, i) => {
            if (i === chapter) el.setAttribute('aria-current', 'step');
            else el.removeAttribute('aria-current');
        });
        $('guide-back').disabled = state.index === 0;
        $('guide-position').textContent = `${state.index + 1} of ${steps.length}`;
        $('guide-progress').style.setProperty('--progress', (state.index + 1) / steps.length * 100 + '%');
        next.textContent = slug === 'attention' && state.masked ? 'Restore and continue' : action;
        next.disabled = (slug === 'next-word' && !state.guess) ||
            (slug === 'generation' && !loopData().stopped) ||
            (slug === 'chat' && state.answer !== 'context');
        if (slug === 'chat') next.dataset.open = 'text';
        else next.removeAttribute('data-open');
        $('guide').dataset.step = state.index ? '/' + slug : '';
        if (focus === 'heading') {
            const url = new URL(location.href);
            url.hash = state.index || url.searchParams.has('challenge') ? 'lesson-guide' + $('guide').dataset.step : '';
            try { history.replaceState(history.state, '', url); } catch (_) { /* sandboxed preview */ }
            scene.querySelector('h2').focus({ preventScroll: true });
            if ($('guide').getBoundingClientRect().top < 65) $('guide').scrollIntoView({ block: 'start' });
        } else if (focus) {
            const target = scene.querySelector(focus);
            if (target && !target.disabled) target.focus({ preventScroll: true });
            else if (!next.disabled) next.focus({ preventScroll: true });
        }
    }

    function moveTo(index) {
        state.masked = false;
        state.index = Math.max(0, Math.min(index, steps.length - 1));
        render('heading');
    }
    const indexOfStep = topic => steps.findIndex(step => step.slug === topic);
    page.addEventListener('change', () => moveTo(indexOfStep(page.value)));
    $('guide-back').addEventListener('click', () => moveTo(state.index - 1));
    next.addEventListener('click', event => {
        if (state.index === steps.length - 1) return;
        // The last step changes this button into a link to the text lab.
        // Only a subsequent click should activate that link.
        event.stopPropagation();
        moveTo(state.index + 1);
    });

    scene.addEventListener('input', event => {
        if (event.target.id !== 'guide-training') return;
        state.checkpoint = Number(event.target.value);
        const snapshot = checkpoints[state.checkpoint];
        event.target.setAttribute('aria-valuetext', snapshot.step + ' updates');
        $('training-count').textContent = snapshot.step + ' of 80 updates';
        $('training-result').innerHTML = trainingResult(snapshot, snapshot.examples[state.subject]);
    });

    function resetLoop() {
        state.generated = [];
        state.stop = '';
    }
    scene.addEventListener('click', event => {
        const control = event.target.closest('button');
        if (!control) return;
        const refocus = basics.act(control) || symbols.act(control);
        if (refocus) return render(refocus);
        const { id, dataset: data } = control;
        let focus = id ? '#' + id : null;
        if (data.guess) state.guess = data.guess;
        else if (id === 'guide-mask') state.masked = !state.masked;
        else if (data.subject) {
            if (subject() !== data.subject) {
                state.subject = subjects.indexOf(data.subject);
                state.score = null;
                state.scale = '';
                resetLoop();
            }
        } else if (data.lookup) state.lookup = Number(data.lookup);
        else if (data.neuron) state.unit = Number(data.neuron);
        else if (data.score) state.score = Number(data.score);
        else if (data.stop) {
            state.stop = data.stop;
            focus = '#guide-append';
        } else if (id === 'guide-append') {
            const { row } = loopData();
            state.generated.push(row.next);
            if (loopData().row.next === eos && row.next !== eos) focus = '[data-stop="stop"]';
        } else if (id === 'guide-rewind') {
            resetLoop();
            focus = '#guide-append';
        } else if (data.grow) state.scale = data.grow;
        else if (id === 'guide-shrink') {
            state.scale = '';
            focus = '[data-grow="inputs"]';
        } else if (id === 'chat-step' || id === 'chat-finish') {
            state.chat = id === 'chat-finish' ? reply.length : state.chat + 1;
            if (state.chat === reply.length) focus = '[data-answer="train"]';
        } else if (id === 'chat-reset') {
            state.chat = 0;
            state.answer = '';
        } else if (data.answer) state.answer = data.answer;
        else return;
        if (!focus) {
            const [k, v] = Object.entries(data)[0];
            focus = `[data-${k}="${v}"]`;
        }
        render(focus);
    });
    function followLink() {
        const topic = location.hash.split('/')[1];
        const i = indexOfStep(topic);
        state.index = i < 0 ? 0 : i;
        state.masked = false;
        render();
    }
    window.addEventListener('hashchange', () => {
        if (location.hash.startsWith('#lesson-guide') || !location.hash) followLink();
    });
    followLink();
})();
