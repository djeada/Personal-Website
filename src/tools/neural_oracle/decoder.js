(function(root) {
    'use strict';

    // One small decoder block. Every matrix is stored as rows of output weights.
    // Rebuild these fixed weights with node scripts/train_oracle_decoder.js.
    const vocab = ['The', 'sky', 'grass', 'sun', 'snow', 'is', 'blue', 'green', 'bright', 'white', '.', '<EOS>'];
    const eos = vocab.indexOf('<EOS>');
    const prompts = ['The sky is', 'The grass is', 'The sun is', 'The snow is', 'The', 'The sky'];
    const width = 8, inner = 16, maxContext = 16;
    const counts = {
        embedding: vocab.length * width,
        attention: 4 * width * width,
        mlp: 2 * width * inner,
        output: width * vocab.length
    };
    counts.total = Object.values(counts).reduce((a, b) => a + b, 0);

    // Embeddings and readout are separate matrices. All values rounded to hundredths.
    const weights = {
        embedding: [
            [-0.20, -0.89, 0.14, -0.16, 0.20, -0.40, -0.31, -0.84],
            [0.27, 0.62, 0.49, 0.17, 0.11, 0.52, 0.52, -0.49],
            [-0.88, 0.70, 0.35, 0.59, 0.19, 0.01, 0.76, 0.38],
            [0.36, 0.94, -0.35, 0.34, -0.31, -0.04, -0.01, 0.68],
            [-0.23, 0.85, 0.13, -0.49, -0.19, 0.55, 0.50, 0.13],
            [0.96, 0.02, -0.74, -0.51, -0.34, -0.81, -0.25, 0.12],
            [0.29, -0.49, 0.20, 0.37, -0.33, -0.19, -0.42, 0.57],
            [0.72, -0.66, 0.66, 0.28, -0.10, 0.07, -0.22, 0.32],
            [-0.25, -0.18, 0.72, 0.05, 0.04, 0.02, -0.44, 0.38],
            [0.06, -0.49, 0.43, 0.54, -0.04, -0.13, -0.06, 0.46],
            [0.07, 0.90, 0.01, 0.29, 0.23, -0.94, -0.47, -0.45],
            [0.19, 0.60, -0.09, 0.30, -0.09, -0.56, -0.52, 0.40]
        ],
        query: [
            [0.38, -0.01, -0.33, -0.23, -0.32, 0.21, 0.31, 0.73],
            [-0.55, -0.30, 0.03, -0.45, 0.43, -0.51, 0.24, -0.31],
            [-0.26, -0.10, 0.22, 0.10, 0.49, -0.04, -0.22, -0.49],
            [-0.06, 0.10, -0.70, 0.03, 0.15, 0.47, 0.78, -0.62],
            [-0.47, -0.09, 0.17, 0.52, 0.66, 0.34, 0.42, -0.19],
            [0.41, 0.23, -0.70, -0.03, -0.65, 0.17, 0.37, -0.32],
            [0.23, -0.43, -0.44, -0.21, -0.22, -0.24, 0.46, -0.15],
            [-0.86, 0.51, 0.65, 0.63, 0.87, 0.12, 0.58, 0.66]
        ],
        key: [
            [-0.13, 0.48, -0.07, 0.54, 0.48, -0.12, 0.08, -0.39],
            [0.70, -0.05, -0.33, -0.07, -0.09, -0.49, 0.29, 0.77],
            [-0.52, -0.16, -0.49, -0.34, -0.12, -0.08, 0.09, 0.40],
            [0.13, 0.07, -0.16, 0.30, -0.22, 0.43, 0.01, 0.38],
            [0.19, 0.09, 0.08, -0.34, -0.49, -0.49, -0.79, -0.80],
            [0.18, 0.20, 0.06, 0.36, -0.28, 0.40, -0.03, 0.22],
            [0.21, 0.36, 0.36, 0.22, -0.07, 0.17, 0.49, 0.55],
            [0.27, -0.65, 0.16, -0.05, 0.10, -0.83, -0.33, -1.39]
        ],
        value: [
            [0.67, -0.27, -0.51, 0.50, 0.28, 0.26, -0.52, 0.03],
            [0.05, 0.54, -0.36, -0.63, 0.37, 0.30, 0.42, -0.78],
            [-0.30, 0.29, 0.62, 0.69, -0.11, -0.81, -0.08, 0.44],
            [0.18, 0.13, 0.85, 0.55, -0.09, -0.20, 0.13, -0.41],
            [-0.17, -0.14, -0.36, -0.46, -0.15, -0.81, 0.35, 0.37],
            [-0.33, -0.20, -0.21, 0.63, 0.17, -0.25, -0.20, -0.35],
            [-0.74, 0.09, -0.42, -0.27, 0.40, 0.11, 0.55, 0.15],
            [-0.25, 0.21, 0.23, -0.10, 0.05, -0.70, -0.42, 0.48]
        ],
        project: [
            [0.21, 0.31, -0.17, -0.99, 0.95, 0.05, 0.48, -0.14],
            [0.43, -0.16, 0.28, -0.01, -0.49, 0.11, -0.10, -0.49],
            [0.19, -0.44, 0.14, 0.29, -0.27, -0.39, 0.57, -0.07],
            [-0.12, -0.17, 0.39, -0.54, -0.10, 0.01, 0.05, 0.56],
            [-0.55, -0.22, 0.52, -0.01, -0.47, 0.60, 0.87, -0.02],
            [-0.29, 0.78, -0.48, -0.30, 0.23, 0.19, -0.10, -0.31],
            [0.36, 0.25, 0.45, 0.69, -0.37, 0.41, -0.56, -0.17],
            [-0.46, 0.41, -0.45, -0.09, -0.53, -0.41, 0.53, 0.18]
        ],
        expand: [
            [0.31, 0.61, 0.52, 0.31, -0.07, 0.78, 0.00, 0.53],
            [-0.27, 0.55, -0.36, 0.34, -0.45, 0.60, -0.54, 0.21],
            [0.43, -0.06, 0.32, -0.55, -0.34, 0.55, -0.59, -0.05],
            [-0.41, -0.53, 0.84, -0.01, -0.73, 0.23, -0.02, 0.82],
            [0.34, 0.20, -0.61, 0.45, 0.43, 0.19, 0.73, 0.14],
            [-0.17, -0.55, 0.49, -0.49, -0.19, -0.31, -0.05, -0.47],
            [0.37, 0.21, 0.13, 0.38, -0.32, -0.83, -0.35, -0.22],
            [0.22, -0.51, -0.51, 0.27, -0.41, 0.49, -0.24, 0.59],
            [0.37, -0.08, -0.84, 0.63, 0.58, -0.36, 0.14, 0.42],
            [-0.87, -0.80, 0.57, -0.06, -0.07, -0.15, -0.67, 0.37],
            [-0.71, -0.35, 0.67, -0.03, 0.04, -0.12, 0.20, -0.65],
            [0.47, -0.68, -0.56, 0.62, -0.77, -0.45, -0.46, -0.02],
            [0.46, -0.49, -0.91, -0.25, -0.23, -0.01, -0.48, -0.16],
            [0.24, -0.04, -0.18, -0.44, 0.35, -0.34, 0.82, 0.37],
            [0.71, 0.64, -0.30, 0.15, -0.63, 0.07, 0.16, 0.40],
            [0.24, -0.51, -0.01, -0.27, 0.38, 0.12, 0.14, -0.99]
        ],
        contract: [
            [-0.31, 0.03, -0.09, 0.03, -0.09, 0.09, 0.19, 0.10, 0.01, 0.56, -0.33, 0.48, 0.30, 0.16, -0.47, -0.61],
            [-0.04, -0.21, 0.31, -0.50, -0.17, -0.34, 0.58, -0.20, -0.11, -0.66, 0.02, -0.44, 0.01, -0.39, -0.24, -0.22],
            [0.71, 0.19, 0.39, 0.34, 0.29, -0.34, -0.07, -0.13, 0.34, 0.28, -0.53, 0.30, -0.16, -0.31, 0.12, -0.82],
            [0.49, 0.23, -0.11, 0.74, -0.57, 0.02, -0.43, 0.41, -0.63, 0.08, 0.45, 0.20, -0.48, -0.64, 0.26, -0.48],
            [0.42, 0.64, -0.05, 0.52, -0.60, -0.10, 0.14, 0.23, 0.62, 0.62, -0.24, -0.55, -0.55, -0.37, -0.73, 0.29],
            [-0.08, 0.77, 0.76, -0.54, 0.35, 0.39, -0.44, 0.48, 0.22, -0.21, 0.44, 0.11, 0.75, 0.09, 0.16, 0.62],
            [0.52, 0.43, -0.10, 0.16, 0.12, -0.29, -0.18, -0.28, 0.56, -0.43, 0.14, -0.55, -0.49, 0.11, 0.38, -0.56],
            [-0.44, -0.42, 0.39, 0.07, 0.13, 0.09, -0.42, -0.10, -0.28, -0.38, 0.26, -0.32, -0.05, 0.48, -0.14, -0.40]
        ],
        readout: [
            [0.10, -0.02, 0.31, -0.28, -0.37, -0.23, -0.33, 0.56],
            [-0.51, -0.61, -0.25, -0.55, -0.19, 0.03, -0.39, -0.19],
            [0.09, -0.47, -0.63, -0.35, 0.01, 0.25, -0.05, -0.38],
            [-0.22, -0.36, -0.34, -0.58, 0.01, 0.30, -0.39, -0.30],
            [-0.41, -0.52, -0.31, -0.48, -0.13, 0.12, -0.38, -0.18],
            [0.03, 0.73, 0.54, 0.32, -0.03, 0.58, 0.81, 0.58],
            [0.41, -0.46, -0.75, -0.36, -0.95, -0.44, 0.65, 1.18],
            [0.65, -0.43, -0.04, -0.92, 0.54, -0.61, 0.54, 0.08],
            [0.83, -0.26, 0.12, -0.51, -1.13, -0.40, -0.09, -0.48],
            [0.72, -0.30, 0.31, -0.11, -0.75, 0.58, -0.40, 0.44],
            [0.35, -0.68, 0.93, 0.73, 0.57, -0.56, -0.27, -0.01],
            [-0.12, 1.05, 0.19, 0.20, 0.24, -0.94, -0.22, -0.69]
        ]
    };

    // Intentionally tiny, case-sensitive vocabulary. A period is a separate token.
    function tokenize(text) {
        const words = text.replace(/\./g, ' . ').trim().split(/\s+/).filter(Boolean);
        return words.map(word => {
            const id = vocab.indexOf(word);
            if (id < 0) throw new RangeError('Unknown token ' + word);
            return id;
        });
    }

    function decode(ids) {
        return ids.slice(0, ids.includes(eos) ? ids.indexOf(eos) : ids.length)
            .map(id => vocab[id]).join(' ').replace(/ \./g, '.');
    }

    const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
    const linear = (matrix, x) => matrix.map(row => dot(row, x));
    const add = (a, b) => a.map((v, i) => v + b[i]);

    function softmax(scores, temperature = 1) {
        const max = Math.max(...scores);
        const exp = scores.map(s => Math.exp((s - max) / temperature));
        const total = exp.reduce((sum, e) => sum + e, 0);
        return exp.map(e => e / total);
    }

    // The training script can supply its own matrices. The browser only reads weights.
    function forward(ids, temperature = 1, model = weights, blockedSource = -1) {
        if (!ids.length || ids.length > maxContext) throw new RangeError('Expected 1 to 16 tokens');
        if (!(temperature > 0) || !Number.isFinite(temperature)) throw new RangeError('Expected positive temperature');
        const rows = [];
        for (const id of ids) {
            if (!Number.isInteger(id) || !model.embedding[id]) throw new RangeError('Invalid token ID');
            const t = rows.length;
            const embedding = model.embedding[id].slice();
            const position = embedding.map((_, i) => {
                const angle = t / 10000 ** (2 * Math.floor(i / 2) / width);
                return 0.3 * (i % 2 ? Math.cos(angle) : Math.sin(angle));
            });
            const input = add(embedding, position);
            const query = linear(model.query, input);
            const key = linear(model.key, input);
            const value = linear(model.value, input);
            const row = { id, embedding, position, input, query, key, value };
            rows.push(row);

            // Causal by construction. The only keys and values here belong to positions 0…t.
            // The guide can hide one earlier key from the last position.
            // Keep the self connection, so there is always a valid source.
            const scores = rows.map(r => dot(query, r.key) / Math.sqrt(width));
            if (t === ids.length - 1 && Number.isInteger(blockedSource) && blockedSource >= 0 && blockedSource < t) {
                scores[blockedSource] = -Infinity;
            }
            const attention = softmax(scores);
            const context = value.map((_, i) => rows.reduce((sum, r, j) => sum + attention[j] * r.value[i], 0));
            const residual = add(input, linear(model.project, context));
            const hidden = linear(model.expand, residual).map(x => Math.max(0, x));
            const output = add(residual, linear(model.contract, hidden));
            const logits = linear(model.readout, output);
            const probabilities = softmax(logits, temperature);
            const next = logits.indexOf(Math.max(...logits));
            Object.assign(row, { attention, context, residual, hidden, output, logits, probabilities, next });
        }
        return rows;
    }

    // The walkthrough can show the actual multipliers without giving the UI
    // mutable references to the trained model.
    const neuronWeights = j => weights.expand[j].slice();
    const tokenWeights = id => weights.readout[id].slice();
    const api = { vocab, eos, prompts, width, inner, maxContext, counts, tokenize, decode, forward,
        neuronWeights, tokenWeights };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.OracleDecoder = api;
})(typeof window !== 'undefined' ? window : globalThis);
