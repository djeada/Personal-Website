(function() {
    'use strict';
    const model = window.OracleDecoder;
    const { prompts, vocab, eos, counts, width } = model;
    const $ = id => document.getElementById(id);
    // Only IDs from this closed vocabulary enter rendered markup.
    const word = id => id === eos ? 'EOS' : vocab[id];
    const probability = p => p > 0 && p < .0005 ? '<0.1%' : (p * 100).toFixed(1) + '%';
    const number = n => (Math.abs(n) < .005 ? 0 : n).toFixed(2);
    $('text').innerHTML = `
        <div class="language-lab">
            <div class="language-heading">
                <h2>One token at a time</h2>
                <p>This tiny transformer learned four sentences. It treats each word or period as one token. Switch “sky” to “grass” and watch what follows “is”.</p>
            </div>
            <div class="language-controls">
                <label>Prompt
                    <select id="prompt-choice">${prompts.map((prompt, i) => `<option value="${i}">${prompt}</option>`).join('')}<option value="custom">Custom</option></select>
                </label>
                <label>Pick the next token
                    <select id="token-policy"><option value="greedy">Most likely</option><option value="sample">Sample</option></select>
                </label>
                <label>Temperature
                    <select id="token-temp"><option>0.5</option><option selected>1</option><option>1.5</option><option>2</option></select>
                </label>
                <label>Output limit
                    <select id="token-limit"><option value="1">1 token</option><option value="2">2 tokens</option><option value="4">4 tokens</option><option value="8" selected>8 tokens</option></select>
                </label>
            </div>
            <form id="prompt-form" hidden>
                <label for="prompt-words">Use up to eight tokens from this vocabulary, matching the case shown.</label>
                <p>${vocab.slice(0, eos).join(' / ')}</p>
                <input id="prompt-words" type="text" maxlength="80" required autocomplete="off" value="The sky is">
                <button type="submit">Use prompt</button>
                <p id="prompt-error" role="alert"></p>
            </form>
            <div class="language-board">
                <div class="token-sequence">
                    <div class="oracle-row"><h3>Current context</h3><span id="context-size"></span></div>
                    <div id="token-tiles"></div>
                    <div class="tile-legend"><span>Prompt</span><span>Generated</span></div>
                    <div class="step-actions">
                        <button class="primary" id="advance-token" type="button">Generate one token</button>
                        <button id="undo-token" type="button">Undo</button>
                        <button id="reset-tokens" type="button">Reset</button>
                    </div>
                    <p id="token-status" role="status" aria-atomic="true"></p>
                </div>
                <div class="token-distribution">
                    <div class="oracle-row"><h3 id="distribution-title">Next token</h3><span>${vocab.length} possible tokens</span></div>
                    <div class="score-row"><span>Token</span><span>Logit</span><span>Probability</span></div>
                    <div id="top-tokens"></div>
                    <details><summary id="remaining-title"></summary><div id="remaining-tokens"></div></details>
                    <p id="policy-note"></p>
                </div>
            </div>
            <div class="loop-note">
                <svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M5 16V9h22m-6-6 6 6-6 6M27 16v7H5m6 6-6-6 6-6"/>
                </svg>
                <p><strong>Generation changes the context.</strong> The model scores all 12 tokens at every position. The program picks one ID from the last position and appends ordinary tokens. Unless it picks EOS or hits a limit, it feeds the longer sequence back in. All ${counts.total} parameters stay fixed. In the Oracle game, each click changes the history <em>and</em> trains the network.</p>
            </div>
            <div class="language-trace">
                <div class="oracle-row">
                    <h2>Follow a token through the model</h2>
                    <label>Inspect position <select id="position-choice"></select></label>
                </div>
                <div class="trace-pair">
                    <div>
                        <h3>From an ID to a dense vector</h3>
                        <p id="lookup-note"></p>
                        <div id="lookup-rows"></div>
                        <p>One-hot encoding would also work. Multiplying that sparse row by the embedding table selects exactly the same row. Looking it up directly skips the zeros.</p>
                    </div>
                    <div>
                        <h3>Which positions can it use?</h3>
                        <p id="attention-note"></p>
                        <div id="attention-map"></div>
                        <p>Each token has a query (what to look for), a key (what it matches) and a value (what it contributes). Softmax turns those scores into attention weights. They tell the model how much of each value vector to mix into this position.</p>
                    </div>
                </div>
                <details>
                    <summary>Trace the arithmetic inside this block</summary>
                    <div class="trace-pair">
                        <div>
                            <h3>Position and attention</h3>
                            <p>This model adds a position signal to each embedding. Three learned matrices turn that sum into a query, a key and a value.</p>
                            <div id="attention-vectors"></div>
                            <p id="attention-example"></p>
                        </div>
                        <div>
                            <h3>From eight numbers to sixteen and back</h3>
                            <p>Project the mixed values back to width 8 and add the original input. The feed-forward network expands that sum to 16, sets negative values to zero (ReLU), then compresses to 8. Another addition carries the earlier sum forward.</p>
                            <div id="hidden-vectors"></div>
                            <p id="output-note"></p>
                        </div>
                    </div>
                </details>
                <details>
                    <summary>What did it learn, and when does it stop?</summary>
                    <div class="trace-pair">
                        <div>
                            <h3>Training</h3>
                            <p>Its entire training set was “The sky is blue.”, “The grass is green.”, “The sun is bright.” and “The snow is white.” Each position learned to predict the next ID, including an end-of-sequence token (EOS) after each period. A causal mask keeps future answers out of sight.</p>
                            <p>The toy tokenizer splits on spaces and periods. A large language model (LLM) may split one word into several pieces or include a space in a token. The toy has only 12 IDs. New combinations can produce nonsense.</p>
                        </div>
                        <div>
                            <h3>Generation</h3>
                            <p>The model gives EOS a score like any other token. If the program selects EOS, it stops without displaying it as text. A period alone won’t stop it. An output limit can end the loop earlier.</p>
                            <p>This demonstration recomputes all positions. A key-value cache can save earlier keys and values so only the newest token needs processing. The weights stay fixed either way.</p>
                            <p>Here, 96 embedding weights + 256 attention weights + 256 feed-forward weights + 96 output weights = 704. The larger example shares its input and output weights.</p>
                        </div>
                    </div>
                </details>
                <button type="button" class="primary" data-open="scale">Explore a billion parameters</button>
            </div>
        </div>`;

    let prompt = model.tokenize(prompts[0]);
    let generated = [];
    let rows = [];
    const sequence = () => prompt.concat(generated.filter(id => id !== eos));

    function vector(label, values, discrete = false) {
        const cells = values.map(value => {
            const color = value < 0 ? 'var(--g-ember)' : 'var(--g-accent)';
            const alpha = Math.min(1, Math.abs(value)) * 20;
            return `<span style="--cell:${color};--tint:${alpha}%">${discrete ? value : number(value)}</span>`;
        });
        return `<div class="vector"><span>${label}</span><div class="v${values.length}">${cells.join('')}</div></div>`;
    }

    function inspectPosition() {
        const i = Number($('position-choice').value);
        const row = rows[i];
        const name = word(row.id);
        $('lookup-note').textContent = `“${name}” has ID ${row.id}. That integer selects a row of ${width} learned numbers from a ${vocab.length} × ${width} embedding table. Counting starts at zero.`;
        $('lookup-rows').innerHTML =
            vector('Equivalent one-hot row', vocab.map((_, k) => Number(k === row.id)), true) +
            vector('Actual embedding', row.embedding);
        $('attention-note').textContent = `“${name}” at position ${i + 1} can attend to itself and earlier tokens. Select an earlier position to see which later tokens are blocked.`;
        $('attention-map').innerHTML = rows.map((source, j) => {
            const p = row.attention[j];
            return `<div class="attention-row"><span>${j + 1}. ${word(source.id)}</span><div class="track"><i style="width:${(p || 0) * 100}%"></i></div><b>${p === undefined ? 'Blocked' : probability(p)}</b></div>`;
        }).join('');
        $('attention-vectors').innerHTML = [
            vector('Position', row.position), vector('Input = embedding + position', row.input),
            vector('Query', row.query), vector('Key', row.key), vector('Value', row.value),
            vector('Mixed values', row.context)
        ].join('');
        const best = row.attention.indexOf(Math.max(...row.attention));
        const score = row.query.reduce((sum, q, d) => sum + q * rows[best].key[d], 0) / Math.sqrt(width);
        $('attention-example').textContent = `For the key at position ${best + 1} (“${word(rows[best].id)}”), the query–key dot product divided by √8 is ${number(score)}. After softmax that position gets ${probability(row.attention[best])} of the mix.`;
        $('hidden-vectors').innerHTML = [
            vector('After the first addition', row.residual), vector('Expanded and clipped at zero', row.hidden),
            vector('After the second addition', row.output)
        ].join('');
        $('output-note').textContent = `Each position gets ${vocab.length} logits. After “${model.decode(rows.slice(0, i + 1).map(r => r.id))}” the highest score is ${number(row.logits[row.next])} for “${word(row.next)}”. Generation uses only the last position. Values shown are rounded.`;
    }

    function display() {
        const ids = sequence();
        const ended = generated.at(-1) === eos;
        const limited = !ended && generated.length >= Number($('token-limit').value);
        const sample = $('token-policy').value === 'sample';
        rows = model.forward(ids, Number($('token-temp').value));
        const last = rows.at(-1);
        const sorted = last.probabilities.map((p, id) => ({ id, p, logit: last.logits[id] })).sort((a, b) => b.p - a.p);
        $('context-size').textContent = `${ids.length} ${ids.length === 1 ? 'token' : 'tokens'} × ${width} values`;
        $('token-tiles').innerHTML = ids.map((id, i) =>
            `<span class="${i < prompt.length ? 'prompt' : 'generated'}"><strong>${word(id)}</strong><small>ID ${id}</small></span>`
        ).join('') + (ended ? '<span class="stop"><strong>EOS</strong><small>Stop</small></span>' : '');
        $('advance-token').disabled = ended || limited;
        $('undo-token').disabled = !generated.length;
        $('token-temp').disabled = ended;
        $('token-policy').disabled = ended;
        const sentence = model.decode(ids);
        let message = '';
        if (ended) message = `“${sentence}” The program selected EOS. The program stopped without appending the control token to the text.`;
        else if (limited) message = `“${sentence}” The program reached your output limit before EOS. ${generated.length < 8 ? 'Raise the limit to continue.' : 'Undo or reset to try another continuation.'}`;
        else {
            const next = sample ? 'The program will draw a token at random using the displayed probabilities.' :
                last.next === eos ? `${ids.at(-1) === vocab.indexOf('.') ? 'A period is just another token. ' : ''}The next pick is EOS (end of sequence), which will stop the loop.` :
                `Append “${word(last.next)}” to score the longer input.`;
            message = `${next} Current text is “${sentence}”`;
        }
        $('token-status').textContent = message;
        $('distribution-title').textContent = ended ? 'Final prediction' : limited ? 'What would come next?' : 'Next token';
        const scores = sorted.map(({ id, p, logit }) => `<div class="score-row">
            <strong>${word(id)}</strong><span>${number(logit)}</span>
            <div class="track"><i style="width:${p * 100}%"></i></div><b>${probability(p)}</b>
        </div>`);
        $('top-tokens').innerHTML = scores.slice(0, 4).join('');
        $('remaining-title').textContent = `Other ${scores.length - 4} tokens (${probability(sorted.slice(4).reduce((s, item) => s + item.p, 0))})`;
        $('remaining-tokens').innerHTML = scores.slice(4).join('');
        $('policy-note').textContent = 'Softmax converts scores (logits) to probabilities. Higher temperature spreads them out. ' +
            (sample ? 'Sampling can pick a less likely token.' : 'The highest logit still wins.');
        $('position-choice').replaceChildren(...ids.map((id, i) => new Option(`${i + 1}. ${word(id)}`, i)));
        $('position-choice').value = String(ids.length - 1);
        inspectPosition();
    }

    function restart(ids) {
        prompt = ids;
        generated = [];
        display();
    }
    $('position-choice').addEventListener('change', inspectPosition);
    $('prompt-choice').addEventListener('change', event => {
        const custom = event.target.value === 'custom';
        $('prompt-form').hidden = !custom;
        $('prompt-error').textContent = '';
        if (custom) {
            $('prompt-words').value = model.decode(prompt);
            $('prompt-words').focus();
        } else restart(model.tokenize(prompts[Number(event.target.value)]));
    });
    $('prompt-form').addEventListener('submit', event => {
        event.preventDefault();
        try {
            const ids = model.tokenize($('prompt-words').value);
            if (!ids.length || ids.length > 8 || ids.includes(eos)) throw new RangeError();
            $('prompt-error').textContent = '';
            restart(ids);
        } catch (error) {
            if (!(error instanceof RangeError)) throw error;
            $('prompt-error').textContent = 'Choose 1 to 8 tokens from the list above. The previous context is still active.';
        }
    });
    $('advance-token').addEventListener('click', () => {
        const row = rows.at(-1);
        let next = row.next;
        if ($('token-policy').value === 'sample') {
            let draw = Math.random();
            next = row.probabilities.findIndex(p => (draw -= p) < 0);
            if (next < 0) next = vocab.length - 1;
        }
        generated.push(next);
        display();
    });
    $('undo-token').addEventListener('click', () => {
        generated.pop();
        display();
    });
    $('reset-tokens').addEventListener('click', () => restart(prompt));
    $('token-limit').addEventListener('change', () => {
        generated = generated.slice(0, Number($('token-limit').value));
        display();
    });
    for (const id of ['token-temp', 'token-policy']) $(id).addEventListener('change', display);
    display();
})();
