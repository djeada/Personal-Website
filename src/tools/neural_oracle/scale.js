(function() {
    'use strict';

    const panel = document.getElementById('scale');
    const vocabulary = 32000;
    const heads = 16;
    const format = value => value.toLocaleString('en-US');
    const byId = name => document.getElementById('scale-' + name);
    const set = (name, value) => { byId(name).textContent = value; };

    panel.innerHTML = `
        <div class="scale-top">
            <h2>Where do a billion parameters go?</h2>
            <p>The Oracle has 9 inputs, 8 hidden neurons and 3 outputs. Its weights and biases add up to
                <span class="scale-formula">(9 × 8 + 8) + (8 × 3 + 3) = 107</span> parameters.
                This example language model starts at about 972 million. Try a longer prompt.</p>
        </div>
        <div class="scale-controls">
            <div>
                <label for="scale-tokens">Prompt tokens <span id="scale-length" aria-hidden="true"></span></label>
                <input type="range" id="scale-tokens" min="1" max="32" value="5">
            </div>
            <div>
                <label for="scale-width">Values per token</label>
                <select id="scale-width">
                    <option value="256">256</option>
                    <option value="512">512</option>
                    <option value="1024">1,024</option>
                    <option value="2048" selected>2,048</option>
                    <option value="4096">4,096</option>
                </select>
            </div>
            <div>
                <label for="scale-blocks">Transformer blocks <span id="scale-depth" aria-hidden="true"></span></label>
                <input type="range" id="scale-blocks" min="1" max="36" value="18">
            </div>
            <button type="button" id="scale-reset">Reset example</button>
        </div>
        <div class="scale-sides">
            <div class="scale-weights">
                <h3>Learned parameters</h3>
                <strong id="scale-total" class="scale-count"></strong>
                <p>Each transformer block has its own set of weights. It reuses them at every token position.</p>
            </div>
            <div class="scale-values">
                <h3>Values entering each block</h3>
                <strong id="scale-values" class="scale-count"></strong>
                <p><span id="scale-shape"></span> Each position gets a row of temporary values called activations.</p>
            </div>
            <div class="scale-breakdown">
                <h3>Where the weights live</h3>
                <p>A matrix is a table of numbers. Multiply rows by columns to count its weights, then multiply by the number of copies.</p>
                <div class="scale-stack" aria-hidden="true">
                    <span class="scale-embed"></span><span class="scale-attention"></span><span class="scale-ff"></span>
                </div>
                <dl>
                    <div class="scale-embed">
                        <dt>Shared embedding</dt>
                        <dd id="scale-table"></dd>
                        <dd><span class="scale-formula" id="scale-table-math"></span> <span>One row per token ID, shared by input and output</span></dd>
                    </div>
                    <div class="scale-attention">
                        <dt>Attention</dt>
                        <dd id="scale-attn"></dd>
                        <dd><span class="scale-formula" id="scale-attn-math"></span> <span>Four matrices per block for queries, keys, values and output</span></dd>
                    </div>
                    <div class="scale-ff">
                        <dt>Feed-forward</dt>
                        <dd id="scale-mlp"></dd>
                        <dd><span class="scale-formula" id="scale-mlp-math"></span> <span>Two matrices per block to expand and shrink each row</span></dd>
                    </div>
                </dl>
                <p class="scale-note">This example counts just those matrices, excluding biases and normalization parameters.</p>
            </div>
            <div class="scale-flow">
                <h3>What happens inside one block?</h3>
                <p>Attention mixes each token with its earlier context. The feed-forward network then expands and shrinks each row.</p>
                <figure>
                    <div class="scale-labels">
                        <span>After attention<strong id="scale-in"></strong></span>
                        <span>Inside feed-forward<strong id="scale-hidden"></strong></span>
                        <span>Block output<strong id="scale-out"></strong></span>
                    </div>
                    <svg id="scale-rows" aria-hidden="true" viewBox="0 0 480 112" preserveAspectRatio="none"></svg>
                    <figcaption>Each row is one token. Each cell represents 256 values. To predict the next token, the model compares the final block’s <b>last row</b> with all 32,000 embeddings. That adds no new weights.</figcaption>
                </figure>
                <h3>What does the key-value (KV) cache store?</h3>
                <p>The 16 attention heads split the width (<span id="scale-head"></span> values each). Caching each head’s key and value vectors for every token saves work on the next step.</p>
                <p class="scale-formula" id="scale-cache"></p>
            </div>
        </div>
        <div class="scale-question" role="group" aria-labelledby="scale-quiz">
            <h3 id="scale-quiz">Append one token. What grows?</h3>
            <div>
                <button type="button" data-answer="weights">Weight count</button>
                <button type="button" data-answer="cache">KV cache</button>
                <button type="button" data-answer="vocab">Vocabulary</button>
            </div>
            <p id="scale-feedback" role="status"></p>
        </div>
        <span class="scale-sr" id="scale-summary" role="status" aria-atomic="true"></span>`;

    const answers = panel.querySelectorAll('[data-answer]');

    // Use the same column unit across the three shapes at every width.
    // The final row is highlighted because generation reads that position.
    function drawRows(tokens, columns) {
        const height = Math.min(19, 112 / tokens);
        const top = (112 - tokens * height) / 2;
        const shapes = [[12, 68, columns], [104, 272, 4 * columns], [400, 68, columns]];
        byId('rows').innerHTML = shapes.map(([x, width, count]) => {
            const rows = Array.from({ length: tokens }, (_, i) =>
                `<rect x="${x}" y="${top + i * height}" width="${width}" height="${height - 1}" />`);
            const lines = Array.from({ length: count - 1 }, (_, i) => {
                const boundary = x + (i + 1) * width / count;
                return `<path d="M ${boundary} 0 V 112"/>`;
            });
            return `<g>${rows.join('')}${lines.join('')}</g>`;
        }).join('') + '<path class="scale-arrow" d="M85 56h14l-5 -5m5 5l-5 5 M381 56h14l-5 -5m5 5l-5 5"/>';
    }

    function update() {
        const tokens = Number(byId('tokens').value);
        const width = Number(byId('width').value);
        const blocks = Number(byId('blocks').value);
        const inner = 4 * width;
        const embedding = vocabulary * width;
        const attention = blocks * 4 * width * width;
        const feedForward = blocks * 2 * width * inner;
        const total = embedding + attention + feedForward;
        const activations = tokens * width;
        const cached = 2 * blocks * activations;
        const d = format(width);

        set('length', tokens);
        set('depth', blocks);
        set('total', format(total));
        set('table', format(embedding));
        set('table-math', `${format(vocabulary)} × ${d}`);
        set('attn', format(attention));
        set('attn-math', `${blocks} × 4 × ${d} × ${d}`);
        set('mlp', format(feedForward));
        set('mlp-math', `${blocks} × 2 × ${d} × ${format(inner)}`);
        panel.querySelector('.scale-stack').style.gridTemplateColumns =
            `${embedding}fr ${attention}fr ${feedForward}fr`;

        set('values', format(activations));
        set('shape', `${tokens} ${tokens === 1 ? 'token' : 'tokens'} × ${d} values.`);
        set('in', d);
        set('hidden', format(inner));
        set('out', d);
        drawRows(tokens, width / 256);
        set('head', `${d} ÷ ${heads} = ${width / heads}`);
        set('cache', `2 × ${blocks} × ${tokens} × ${d} = ${format(cached)} cached values`);
        set('summary', `${format(total)} learned parameters. ${format(activations)} activations between blocks. ${format(cached)} cached values.`);
        set('feedback', '');
        answers.forEach(button => button.setAttribute('aria-pressed', 'false'));
    }

    panel.querySelector('.scale-controls').addEventListener('input', update);
    byId('reset').addEventListener('click', () => {
        byId('tokens').value = '5';
        byId('width').value = '2048';
        byId('blocks').value = '18';
        update();
    });
    answers.forEach(button => {
        button.addEventListener('click', () => {
            answers.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
            const extra = 2 * Number(byId('blocks').value) * Number(byId('width').value);
            const feedback = {
                weights: 'The model reuses its weights at every position.',
                cache: 'Right. Every block saves a new key and value for each head.',
                vocab: 'The token already has an ID in the 32,000-entry vocabulary.'
            };
            set('feedback', `${feedback[button.dataset.answer]} The KV cache grows by ${format(extra)} values.`);
        });
    });
    update();
})();
