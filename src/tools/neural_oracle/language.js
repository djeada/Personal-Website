(function() {
    'use strict';
    const model = window.OracleDecoder;
    const { prompts, vocab, eos, counts, width } = model;
    const $ = id => document.getElementById(id);
    // Only IDs from this closed vocabulary enter rendered markup.
    const word = id => id === eos ? 'EOS' : vocab[id];
    const label = id => word(id) === '.' ? 'period' : word(id);
    const probability = p => p > 0 && p < .0005 ? '<0.1%' : (p * 100).toFixed(1) + '%';
    const number = n => (Math.abs(n) < .005 ? 0 : n).toFixed(2);
    $('text').innerHTML = `
        <div class="language-board">
            <div class="token-sequence">
                <div class="oracle-row">
                    <h2>Input tokens</h2>
                    <select id="prompt-choice" aria-label="Change prompt">
                        <option hidden disabled selected value="">Change prompt</option>
                        ${prompts.map((prompt, i) => `<option value="${i}">${prompt}</option>`).join('')}
                        <option value="custom">Custom</option>
                    </select>
                </div>
                <form id="prompt-form" hidden>
                    <label for="prompt-words">Use up to eight tokens, matching the case below.</label>
                    <p>${vocab.slice(0, eos).join(' / ')}</p>
                    <input id="prompt-words" type="text" maxlength="80" required autocomplete="off">
                    <button type="submit">Use prompt</button>
                    <p id="prompt-error" role="alert"></p>
                </form>
                <div id="token-tiles" role="group" aria-label="Select a token to inspect it"></div>
                <p class="token-caption"><span id="context-size"></span> Select a token to inspect it.</p>
                <div class="step-actions">
                    <button class="primary" id="advance-token" type="button">Generate token</button>
                    <button id="undo-token" type="button">Undo</button>
                    <button id="reset-tokens" type="button">Reset</button>
                </div>
            </div>
            <div class="token-distribution">
                <h2 id="distribution-title">Next token</h2>
                <div id="top-tokens"></div>
                <details id="all-scores">
                    <summary>See all ${vocab.length} scores</summary>
                    <div class="score-row"><span>Token</span><span>Logit</span><span>Probability</span></div>
                    <div id="remaining-tokens"></div>
                    <p>Each position gets ${vocab.length} scores called logits. The program uses softmax to turn the final position’s scores into probabilities.</p>
                </details>
            </div>
        </div>
        <div class="loop-note">
            <svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M5 16V9h22m-6-6 6 6-6 6M27 16v7H5m6 6-6-6 6-6"/>
            </svg>
            <p id="token-status" role="status" aria-atomic="true"></p>
        </div>
        <details id="generation-settings">
            <summary>Generation settings</summary>
            <div class="language-controls">
                <label>Selection
                    <select id="token-policy"><option value="greedy">Most likely</option><option value="sample">Sample</option></select>
                </label>
                <label>Temperature
                    <select id="token-temp"><option>0.5</option><option selected>1</option><option>1.5</option><option>2</option></select>
                </label>
                <label>Output limit
                    <select id="token-limit"><option value="1">1 token</option><option value="2">2 tokens</option><option value="4">4 tokens</option><option value="8" selected>8 tokens</option></select>
                </label>
            </div>
            <p id="policy-note"></p>
        </details>
        <details id="token-trace">
            <summary id="trace-token-title">How do tokens become numbers?</summary>
            <label>Inspect token <select id="position-choice"></select></label>
            <div class="trace-pair">
                <div>
                    <h3>Look up the embedding</h3>
                    <p id="lookup-note"></p>
                    <div id="lookup-rows"></div>
                    <p>The one-hot row shows the same choice with one switch per token. Multiplying it by the embedding table selects the same row. The model skips the zeros by using the ID directly.</p>
                </div>
                <div>
                    <h3>Mix information with attention</h3>
                    <p id="attention-note"></p>
                    <div id="attention-map"></div>
                    <p>Attention decides how much of each token’s information to mix in here. Try swapping “sky” for “grass”. Even with the same final token “is”, the prediction changes.</p>
                </div>
            </div>
            <details>
                <summary>Follow the calculation through one transformer block</summary>
                <div class="trace-pair">
                    <div>
                        <h3>Position and attention</h3>
                        <p>The model adds a position signal to the embedding. Three learned matrices turn that sum into a query (what to look for), a key (what it matches) and a value (what it contributes).</p>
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
        </details>
        <details>
            <summary>How did it learn when to stop?</summary>
            <div class="trace-pair">
                <div>
                    <h3>Training changes weights</h3>
                    <p>This tiny transformer trained on just four sentences. It learned “The sky is blue.”, “The grass is green.”, “The sun is bright.” and “The snow is white.” At every position the model learned to predict the next token. After each period the target was EOS, short for end of sequence.</p>
                    <p>Here, one word or period is a token. A large language model can split a word into several pieces or include a space in a token. New word combinations may confuse this tiny model.</p>
                </div>
                <div>
                    <h3>Generation grows the input</h3>
                    <p>EOS gets a score like every other token. Choosing it stops the loop. A period alone keeps the loop going. An output limit can also stop generation early.</p>
                    <p>Each step here runs the full input again. Large models often save earlier keys and values in a cache and compute only the newest position.</p>
                    <p>The Oracle learns from your clicks. During text generation all ${counts.total} weights stay fixed. Embeddings use ${counts.embedding}, attention uses ${counts.attention}, the feed-forward layer uses ${counts.mlp} and the output uses ${counts.output}.</p>
                </div>
            </div>
        </details>
        <button type="button" data-open="scale">Explore a billion parameters</button>`;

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

    function markPosition() {
        for (const tile of $('token-tiles').querySelectorAll('button')) {
            tile.setAttribute('aria-pressed', tile.dataset.position === $('position-choice').value && $('token-trace').open);
        }
    }

    function inspectPosition() {
        const i = Number($('position-choice').value);
        const row = rows[i];
        const name = word(row.id);
        markPosition();
        $('lookup-note').textContent = `The token “${name}” has ID ${row.id}. That ID selects a row of ${width} learned numbers from a ${vocab.length} × ${width} embedding table. Row IDs start at zero.`;
        $('lookup-rows').innerHTML =
            vector('Dense embedding', row.embedding) +
            vector('Equivalent one-hot row', vocab.map((_, k) => Number(k === row.id)), true);
        $('attention-note').textContent = `“${name}” at position ${i + 1} can use itself and earlier tokens. A causal mask blocks later tokens to keep future answers hidden.`;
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
        let marker = '';
        if (ended) marker = '<span class="stop"><strong>EOS</strong><small>Stop</small></span>';
        else if (!limited) marker = '<span class="next" aria-hidden="true"><strong>?</strong><small>Next</small></span>';
        $('token-tiles').innerHTML = ids.map((id, i) => {
            const original = i < prompt.length;
            return `<button class="${original ? 'prompt' : 'generated'}" type="button" data-position="${i}" aria-controls="token-trace"
                aria-label="Inspect ${original ? 'prompt' : 'generated'} token ${i + 1}, ${label(id)}, ID ${id}">
                <strong>${word(id)}</strong><small>ID ${id}</small></button>`;
        }).join('') + marker;
        $('advance-token').disabled = ended || limited;
        $('advance-token').textContent = ended || limited ? 'Stopped' : sample ? 'Sample token' :
            last.next === eos ? 'Select EOS' : word(last.next) === '.' ? 'Add period' : `Add “${word(last.next)}”`;
        $('undo-token').disabled = $('reset-tokens').disabled = !generated.length;
        $('token-temp').disabled = $('token-policy').disabled = ended;
        let message;
        if (ended) message = `“${model.decode(ids)}” The program chose EOS and stopped. This control token stays out of the text.`;
        else if (limited) message = `You reached the output limit before EOS. ${generated.length < 8 ? 'Raise the limit in settings to continue.' : 'Undo or reset to try another continuation.'}`;
        else if (!sample && last.next === eos) {
            const period = ids.at(-1) === vocab.indexOf('.') ? 'A period is just another token. ' : '';
            message = period + 'The next pick is EOS (end of sequence), which stops generation.';
        } else if (generated.length) {
            message = `“${word(ids.at(-1))}” is now part of the input. The model scores all ${vocab.length} tokens again with the same ${counts.total} weights.`;
        } else if (sample) {
            message = 'Sampling draws one token using these probabilities. The program adds it to the input unless it draws EOS and stops.';
        } else {
            message = `The game learns from each pick. This transformer has already trained. Add a token to grow its input while the weights stay fixed.`;
        }
        $('token-status').textContent = message;
        $('distribution-title').textContent = ended ? 'Final probabilities' : limited ? 'What would come next?' : 'Next token';
        $('top-tokens').innerHTML = sorted.slice(0, 3).map(({ id, p }) => `<div class="score-row">
            <strong>${label(id)}</strong><div class="track"><i style="width:${p * 100}%"></i></div><b>${probability(p)}</b>
        </div>`).join('');
        $('remaining-tokens').innerHTML = sorted.map(({ id, p, logit }) => `<div class="score-row">
            <strong>${label(id)}</strong><span>${number(logit)}</span><b>${probability(p)}</b>
        </div>`).join('');
        $('policy-note').textContent = 'Higher temperature spreads the probabilities out. ' +
            (sample ? 'Sampling can pick a less likely token.' : 'In this mode, the highest score still wins.');
        $('position-choice').replaceChildren(...ids.map((id, i) => new Option(`${i + 1}. ${word(id)}`, i)));
        $('position-choice').value = String(ids.length - 1);
        inspectPosition();
    }

    function restart(ids) {
        prompt = ids;
        generated = [];
        display();
    }
    $('token-tiles').addEventListener('click', event => {
        const token = event.target.closest('button');
        if (!token) return;
        if (token.getAttribute('aria-pressed') === 'true') {
            $('token-trace').open = false;
            return;
        }
        $('position-choice').value = token.dataset.position;
        $('token-trace').open = true;
        inspectPosition();
        $('trace-token-title').focus({ preventScroll: true });
        $('token-trace').scrollIntoView({ block: 'start' });
    });
    $('token-trace').addEventListener('toggle', markPosition);
    $('position-choice').addEventListener('change', inspectPosition);
    $('prompt-choice').addEventListener('change', event => {
        const custom = event.target.value === 'custom';
        $('prompt-form').hidden = !custom;
        $('prompt-error').textContent = '';
        if (custom) {
            $('prompt-words').value = model.decode(prompt);
            $('prompt-words').focus();
        } else restart(model.tokenize(prompts[Number(event.target.value)]));
        event.target.value = '';
    });
    $('prompt-form').addEventListener('submit', event => {
        event.preventDefault();
        try {
            const ids = model.tokenize($('prompt-words').value);
            if (!ids.length || ids.length > 8 || ids.includes(eos)) throw new RangeError();
            $('prompt-error').textContent = '';
            $('prompt-form').hidden = true;
            restart(ids);
            $('prompt-choice').focus();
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
