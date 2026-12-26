(function() {
    'use strict';

    const panel = document.getElementById('scale');
    const vocabulary = 32000;
    const heads = 16;
    const format = value => value.toLocaleString('en-US');
    const byId = name => document.getElementById('scale-' + name);
    const set = (name, value) => { byId(name).textContent = value; };

    panel.innerHTML = `
        <h2>What does 1B mean?</h2>
        <p>About a billion learned parameters. Drag to add tokens. Each token adds a row and reuses the same weights.</p>
        <div class="scale-demo">
            <div class="scale-counts">
                <label for="scale-tokens">Prompt tokens <span id="scale-length" aria-hidden="true"></span></label>
                <input type="range" id="scale-tokens" min="1" max="32" value="5">
                <dl>
                    <div>
                        <dt>Input values</dt>
                        <dd id="scale-values"></dd>
                        <dd id="scale-shape"></dd>
                    </div>
                    <div>
                        <dt>Learned weights</dt>
                        <dd id="scale-total"></dd>
                        <dd id="scale-model"></dd>
                    </div>
                </dl>
            </div>
            <figure>
                <figcaption>Values per token inside one block</figcaption>
                <div class="scale-labels">
                    <span>Input <strong id="scale-in"></strong></span>
                    <span>Feed-forward <strong id="scale-hidden"></strong></span>
                    <span>Output <strong id="scale-out"></strong></span>
                </div>
                <svg id="scale-rows" aria-hidden="true" viewBox="0 0 480 128" preserveAspectRatio="none"></svg>
                <p>Each cell represents 256 values. The block widens each row, then shrinks it back. After the final block, the <b>last&nbsp;row</b> predicts the next token.</p>
            </figure>
        </div>
        <details id="scale-settings">
            <summary>Change model width and depth</summary>
            <div class="scale-controls">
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
            <p>Try doubling the width. Each block needs four times as many weights because its tables grow in both directions. Adding a block adds a fresh set of weights.</p>
        </details>
        <details id="scale-breakdown">
            <summary>Where do the weights come from?</summary>
            <p>The Oracle learns 96 weights and 11 biases. This language model stores its weights in three kinds of tables. Multiply rows by columns to count one table.</p>
            <div class="scale-stack" aria-hidden="true">
                <span class="scale-embed"></span><span class="scale-attention"></span><span class="scale-ff"></span>
            </div>
            <dl>
                <div class="scale-embed">
                    <dt>Shared embedding</dt>
                    <dd id="scale-table"></dd>
                    <dd id="scale-table-math"></dd>
                    <dd>One row per token ID. The model also uses this table to score all 32,000 possible next tokens.</dd>
                </div>
                <div class="scale-attention">
                    <dt>Attention</dt>
                    <dd id="scale-attn"></dd>
                    <dd id="scale-attn-math"></dd>
                    <dd>Attention mixes information across rows. Each block has four tables for queries, keys, values and output.</dd>
                </div>
                <div class="scale-ff">
                    <dt>Feed-forward</dt>
                    <dd id="scale-mlp"></dd>
                    <dd id="scale-mlp-math"></dd>
                    <dd>Two tables per block expand each row and bring it back to its original width.</dd>
                </div>
            </dl>
            <p id="scale-per-block"></p>
        </details>
        <details id="scale-memory">
            <summary>What grows with each new token?</summary>
            <div class="scale-question" role="group" aria-labelledby="scale-quiz">
                <h3 id="scale-quiz">Choose one answer</h3>
                <div>
                    <button type="button" data-answer="weights">Weight count</button>
                    <button type="button" data-answer="cache">KV cache</button>
                    <button type="button" data-answer="vocab">Vocabulary</button>
                </div>
                <p id="scale-feedback" role="status"></p>
            </div>
            <p>Each block can save a key and a value per token in a <strong>key-value (KV) cache</strong>. This lets the next token use earlier context without recomputing it.</p>
            <p>Here, 16 attention heads split each row into <span id="scale-head"></span> values per head. Count the keys and values across all blocks and tokens to get the cache size.</p>
            <p id="scale-cache"></p>
        </details>
        <span class="scale-sr" id="scale-summary" role="status" aria-atomic="true"></span>`;

    const answers = panel.querySelectorAll('[data-answer]');

    // Keep cells equally wide in each of the three matrices. The last row
    // stays highlighted because generation reads that position.
    function drawRows(tokens, columns) {
        const height = Math.min(20, 128 / tokens);
        const top = (128 - tokens * height) / 2;
        const shapes = [[12, 64, columns], [112, 256, 4 * columns], [404, 64, columns]];
        byId('rows').innerHTML = shapes.map(([x, width, count]) => {
            const rows = Array.from({ length: tokens }, (_, i) =>
                `<rect x="${x}" y="${top + i * height}" width="${width}" height="${height - 1}" />`);
            const lines = Array.from({ length: count - 1 }, (_, i) => {
                const boundary = x + (i + 1) * width / count;
                return `<path d="M ${boundary} ${top} V ${128 - top}"/>`;
            });
            return `<g>${rows.join('')}${lines.join('')}</g>`;
        }).join('') + '<path class="scale-arrow" d="M85 64h18l-5 -5m5 5l-5 5 M377 64h18l-5 -5m5 5l-5 5"/>';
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
        set('model', `${blocks} ${blocks === 1 ? 'block' : 'blocks'} + shared table`);
        set('table', format(embedding));
        set('table-math', `${format(vocabulary)} × ${d}`);
        set('attn', format(attention));
        set('attn-math', `${blocks} × 4 × ${d} × ${d}`);
        set('mlp', format(feedForward));
        set('mlp-math', `${blocks} × 2 × ${d} × ${format(inner)}`);
        set('per-block', `Each block accounts for ${format((attention + feedForward) / blocks)} weights. This estimate excludes biases and normalization parameters.`);
        panel.querySelector('.scale-stack').style.gridTemplateColumns =
            `${embedding}fr ${attention}fr ${feedForward}fr`;

        set('values', format(activations));
        set('shape', `${tokens} ${tokens === 1 ? 'token' : 'tokens'} × ${d}`);
        set('in', d);
        set('hidden', format(inner));
        set('out', d);
        drawRows(tokens, width / 256);
        set('head', `${d} ÷ ${heads} = ${width / heads}`);
        set('cache', `2 × ${blocks} × ${tokens} × ${d} = ${format(cached)} cached values`);
        set('summary', `${format(activations)} input values. ${format(total)} learned weights. ${format(cached)} cached values.`);
        set('feedback', '');
        answers.forEach(button => button.setAttribute('aria-pressed', 'false'));
    }

    panel.addEventListener('input', update);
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
