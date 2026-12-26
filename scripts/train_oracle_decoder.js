// Print the weights declaration for src/tools/neural_oracle/decoder.js.
// No training runs in the browser. Run with Node.js, no packages required.
'use strict';

const { width, inner, vocab, tokenize, eos, forward } = require('../src/tools/neural_oracle/decoder.js');
const examples = ['The sky is blue.', 'The grass is green.', 'The sun is bright.', 'The snow is white.'];
const size = vocab.length;
const shapes = {
    embedding: [size, width], query: [width, width], key: [width, width],
    value: [width, width], project: [width, width], expand: [inner, width],
    contract: [width, inner], readout: [size, width]
};

function matrices(init = () => 0) {
    const model = {};
    for (const [name, [rows, cols]] of Object.entries(shapes)) {
        model[name] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => init(cols)));
    }
    return model;
}

function accumulate(model, grads, sentence) {
    // Teacher forcing. Every position predicts the token immediately to its right.
    const ids = tokenize(sentence);
    const rows = forward(ids, 1, model);
    const targets = ids.slice(1).concat(eos);

    // For y = W x, accumulate dW = dy xᵀ and return dx = Wᵀ dy.
    function backward(name, x, dy) {
        const dx = x.map(() => 0);
        for (let i = 0; i < dy.length; i++) {
            for (let j = 0; j < x.length; j++) {
                grads[name][i][j] += dy[i] * x[j];
                dx[j] += dy[i] * model[name][i][j];
            }
        }
        return dx;
    }

    function addTo(dest, source) {
        source.forEach((v, i) => { dest[i] += v; });
    }

    rows.forEach((row, t) => {
        // Cross-entropy with 8% label smoothing to leave alternative tokens visible.
        const dLogits = row.probabilities.map((p, id) => p - 0.08 / size - (id === targets[t] ? 0.92 : 0));
        const dOut = backward('readout', row.output, dLogits);
        const dHidden = backward('contract', row.hidden, dOut).map((v, i) => row.hidden[i] > 0 ? v : 0);
        const dRes = backward('expand', row.residual, dHidden);
        addTo(dRes, dOut);
        const dContext = backward('project', row.context, dRes);
        addTo(grads.embedding[row.id], dRes);

        // Back through the weighted average and its softmax, including each earlier key and value.
        row.attention.forEach((a, j) => {
            const source = rows[j];
            const dScore = a * dContext.reduce((sum, v, i) => sum + v * (source.value[i] - row.context[i]), 0);
            const dQuery = source.key.map(k => dScore * k / Math.sqrt(width));
            const dKey = row.query.map(q => dScore * q / Math.sqrt(width));
            addTo(grads.embedding[row.id], backward('query', row.input, dQuery));
            addTo(grads.embedding[source.id], backward('key', source.input, dKey));
            addTo(grads.embedding[source.id], backward('value', source.input, dContext.map(v => v * a)));
        });
    });
}

function gradients(model) {
    const g = matrices();
    examples.forEach(sentence => accumulate(model, g, sentence));
    return g;
}

function train(seed = 42, steps = 80) {
    const model = matrices(cols => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return (2 * seed / 2 ** 32 - 1) * Math.sqrt(3 / cols);
    });
    const m = matrices(), v = matrices();

    // Full-batch Adam. The loss is the sum over all 20 next-token predictions.
    for (let step = 1; step <= steps; step++) {
        const g = gradients(model);
        for (const [name, matrix] of Object.entries(model)) {
            matrix.forEach((row, i) => row.forEach((w, j) => {
                const grad = g[name][i][j];
                m[name][i][j] = 0.9 * m[name][i][j] + 0.1 * grad;
                v[name][i][j] = 0.999 * v[name][i][j] + 0.001 * grad * grad;
                const mHat = m[name][i][j] / (1 - 0.9 ** step);
                const vHat = v[name][i][j] / (1 - 0.999 ** step);
                row[j] = w - 0.03 * mHat / (Math.sqrt(vHat) + 1e-8);
                if (step === steps) row[j] = Math.round(row[j] * 100) / 100;
            }));
        }
    }
    return model;
}

// Each run starts from the same seed. train rounds weights to hundredths only
// after its final update. Step zero uses the unrounded random initialization.
function checkpoints() {
    return [0, 1, 2, 5, 10, 20, 40, 80].map(step => {
        const model = train(42, step);
        const predictions = examples.map(sentence => {
            const ids = tokenize(sentence);
            const rows = forward(ids, 1, model);
            // Causal attention makes the row at "is" blind to the answer.
            return {
                answer: rows.at(-3).probabilities[ids.at(-2)],
                end: rows.at(-1).probabilities[eos]
            };
        });
        return { step, weight: model.readout[6][0], examples: predictions };
    });
}

if (require.main === module && process.argv.includes('--checkpoints')) {
    console.log(`// Regenerate with node scripts/train_oracle_decoder.js --checkpoints > src/tools/neural_oracle/checkpoints.js
// Prompts in order: sky, grass, sun, snow. Probabilities use the trained
// weights rounded to hundredths except for the initial random model.
(function() {
    const data = [
${checkpoints().map(point => '        ' + JSON.stringify(point)).join(',\n')}
    ];
    if (typeof module !== 'undefined' && module.exports) module.exports = data;
    else window.OracleCheckpoints = data;
})();`);
} else if (require.main === module) {
    const entries = Object.entries(train()).map(([name, matrix]) => {
        const rows = matrix.map(row => '            [' + row.map(x => x.toFixed(2)).join(', ') + ']');
        return '        ' + name + ': [\n' + rows.join(',\n') + '\n        ]';
    });
    console.log('    const weights = {\n' + entries.join(',\n') + '\n    };');
}
module.exports = { train, examples, gradients };
