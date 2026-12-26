const { test, expect } = require('@playwright/test');
const { vocab, eos, prompts, width, inner, maxContext, counts, tokenize, decode, forward } =
    require('../src/tools/neural_oracle/decoder.js');
const { train, examples, gradients } = require('../scripts/train_oracle_decoder.js');
const checkpoints = require('../src/tools/neural_oracle/checkpoints.js');

test('words and punctuation map to IDs, and decoding stops at the control token', () => {
    const ids = tokenize('The  sky is blue.');
    expect(ids).toEqual([0, 1, 5, 6, 10]);
    expect(decode([...ids, eos, 0])).toBe('The sky is blue.');
    expect(() => tokenize('Unknown')).toThrow(RangeError);
    expect(() => forward([])).toThrow(RangeError);
    expect(() => forward([vocab.length])).toThrow(RangeError);
    expect(() => forward([0], 0)).toThrow(RangeError);
    expect(forward(Array(maxContext).fill(0))).toHaveLength(maxContext);
    expect(() => forward(Array(maxContext + 1).fill(0))).toThrow(RangeError);
});

test('each preset generates one token at a time through the period and EOS', () => {
    const expected = [...examples, 'The sun is bright.', 'The sky is blue.'];
    expect(prompts).toHaveLength(expected.length);
    prompts.forEach((prompt, i) => {
        const ids = tokenize(prompt);
        while (ids.length < maxContext) {
            const row = forward(ids).at(-1);
            expect(row.next).toBe(row.probabilities.indexOf(Math.max(...row.probabilities)));
            ids.push(row.next);
            if (row.next === eos) break;
        }
        expect(ids).toEqual([...tokenize(expected[i]), eos]);
    });
});

test('the trace is causal, includes the true attention mixture, and leaves weights unchanged', () => {
    const ids = tokenize('The sky is blue.');
    const rows = forward(ids);
    expect(rows.slice(0, 3)).toEqual(forward(ids.slice(0, 3)));
    for (const [t, row] of rows.entries()) {
        for (const vector of [row.embedding, row.position, row.input, row.query, row.key, row.value,
            row.context, row.residual, row.output]) expect(vector).toHaveLength(width);
        expect(row.hidden).toHaveLength(inner);
        expect(row.hidden.every(x => x >= 0)).toBe(true);
        expect(row.logits).toHaveLength(vocab.length);
        expect(row.probabilities).toHaveLength(vocab.length);
        expect(row.attention).toHaveLength(t + 1);
        for (const distribution of [row.attention, row.probabilities]) {
            expect(distribution.every(x => x >= 0)).toBe(true);
            expect(distribution.reduce((a, b) => a + b)).toBeCloseTo(1, 12);
        }
        row.context.forEach((v, i) => {
            const sum = row.attention.reduce((total, a, j) => total + a * rows[j].value[i], 0);
            expect(v).toBeCloseTo(sum, 12);
        });
    }
    const original = rows[0].embedding.slice();
    rows[0].embedding.fill(0);
    expect(forward(ids)[0].embedding).toEqual(original);
});

test('same last token, different context, different predictions', () => {
    const sky = forward(tokenize('The sky is')).at(-1);
    const grass = forward(tokenize('The grass is')).at(-1);
    expect(sky.input).toEqual(grass.input);
    expect(sky.attention[1]).toBeGreaterThan(0.8);
    expect(grass.attention[1]).toBeGreaterThan(0.8);
    expect(vocab[sky.next]).toBe('blue');
    expect(vocab[grass.next]).toBe('green');
    const warm = forward(tokenize('The sky is'), 2).at(-1);
    expect(warm.logits).toEqual(sky.logits);
    expect(warm.probabilities[sky.next]).toBeLessThan(sky.probabilities[sky.next]);
});

test('offline training reproduces the deployed trace and all parameter counts', () => {
    const model = train();
    const count = (...matrices) => matrices.flat(2).length;
    expect(counts).toEqual({
        embedding: count(model.embedding),
        attention: count(model.query, model.key, model.value, model.project),
        mlp: count(model.expand, model.contract),
        output: count(model.readout),
        total: count(...Object.values(model))
    });
    expect(counts.total).toBe(704);
    const ids = vocab.map((_, i) => i);
    expect(forward(ids)).toEqual(forward(ids, 1, model));
});

test('recorded training checkpoints match fresh predictions on each prompt and complete sentence', () => {
    expect(checkpoints.map(p => p.step)).toEqual([0, 1, 2, 5, 10, 20, 40, 80]);
    for (const point of checkpoints) {
        const model = train(42, point.step);
        expect(point.weight).toBeCloseTo(model.readout[vocab.indexOf('blue')][0], 12);
        expect(point.examples).toHaveLength(examples.length);
        examples.forEach((sentence, i) => {
            const prompt = tokenize(prompts[i]);
            const full = tokenize(sentence);
            expect(full.slice(0, -2)).toEqual(prompt);
            const answer = forward(prompt, 1, model).at(-1).probabilities[full[prompt.length]];
            const end = forward(full, 1, model).at(-1).probabilities[eos];
            expect(point.examples[i].answer).toBeCloseTo(answer, 12);
            expect(point.examples[i].end).toBeCloseTo(end, 12);
        });
    }
});

test('backpropagation agrees with finite differences in all eight matrices', () => {
    const model = train(42, 0);
    const grads = gradients(model);
    function loss() {
        let total = 0;
        for (const sentence of examples) {
            const ids = tokenize(sentence);
            const targets = ids.slice(1).concat(eos);
            forward(ids, 1, model).forEach(({ probabilities }, t) => {
                total -= 0.92 * Math.log(probabilities[targets[t]]);
                total -= 0.08 * probabilities.reduce((sum, p) => sum + Math.log(p), 0) / vocab.length;
            });
        }
        return total;
    }
    for (const [name, matrix] of Object.entries(model)) {
        const w = matrix[1][2], delta = 1e-5;
        matrix[1][2] = w + delta;
        const plus = loss();
        matrix[1][2] = w - delta;
        const minus = loss();
        matrix[1][2] = w;
        expect(grads[name][1][2]).toBeCloseTo((plus - minus) / (2 * delta), 7);
    }
});
