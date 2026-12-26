const { test, expect } = require('@playwright/test');
const { Game } = require('../src/tools/neural_oracle/model.js');
const decoder = require('../src/tools/neural_oracle/decoder.js');
const checkpoints = require('../src/tools/neural_oracle/checkpoints.js');

const path = '/tools/neural_oracle/';
const percent = value => (value * 100).toFixed(1) + '%';

test.beforeEach(async ({ page }) => {
    await page.route('**/*', route =>
        new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('a switch is an input and a weight changes its effect with both inputs fixed', async ({ page }) => {
    await page.goto(path);
    const output = page.locator('.circuit-readout strong');
    const a = page.getByRole('button', { name: 'Switch A' });
    const b = page.getByRole('button', { name: 'Switch B' });
    await expect(output).toHaveText('1');
    await b.press('Enter');
    await expect(b).toBeFocused();
    await expect(output).toHaveText('2');
    await a.click();
    await expect(output).toHaveText('1');
    await b.click();
    await expect(output).toHaveText('0');
    await page.locator('#guide-next').click();
    for (const [w, value] of [[1, 2], [0, 1], [-1, 0]]) {
        await page.locator(`[data-weight="${w}"]`).click();
        await expect(page.locator('.terminal')).toHaveText(['A = 1', 'B = 1']);
        await expect(output).toHaveText(String(value));
    }
    await page.locator('#guide-back').click();
    await expect(output).toHaveText('0');
    await expect(page.locator('#guide-back')).toBeDisabled();
});

test('one detector recognizes A alone, then two detectors solve all four cases', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto(path + '#lesson-guide/activation');
    const output = page.locator('.circuit-readout strong');
    const a = page.locator('[data-switch="A"]');
    const b = page.locator('[data-switch="B"]');
    for (const topic of ['activation', 'hidden']) {
        await expect(page.locator('#guide-page')).toHaveValue(topic);
        for (const [x, y] of [[0, 1], [1, 1], [1, 0], [0, 0]]) {
            if (await a.getAttribute('aria-pressed') !== String(!!x)) await a.click();
            if (await b.getAttribute('aria-pressed') !== String(!!y)) await b.click();
            const expected = topic === 'activation' ? Math.max(0, x - y) : Number(x !== y);
            await expect(output).toHaveText(String(expected));
            if (topic === 'hidden') {
                const expectedNodes = [Math.max(0, x - y), Math.max(0, y - x), expected];
                await expect(page.locator('.circuit-node text')).toHaveText(expectedNodes.map(String));
            }
        }
        await page.locator('#guide-next').click();
    }
    await expect(page.locator('.switch-table .match')).toHaveCount(4);
    await page.locator('[data-relu="off"]').click();
    await expect(page.locator('.switch-table .miss')).toHaveCount(2);
    await page.locator('[data-relu="on"]').click();
    await expect(page.locator('.switch-table .match')).toHaveCount(4);
});

test('training shrinks the gap on one fixed example and resets independently', async ({ page }) => {
    await page.goto(path + '#lesson-guide/learning');
    const numbers = page.locator('.learning-bars b');
    const train = page.locator('#learn-step');
    for (let i = 0; i <= 5; i++) {
        const gap = 2 ** -i;
        await expect(numbers).toHaveText(['1', String(1 - gap), String(gap)]);
        if (i < 5) await train.click();
    }
    await expect(train).toBeDisabled();
    await page.locator('#learn-reset').click();
    await expect(numbers).toHaveText(['1', '0', '1']);
    await page.locator('#guide-next').click();
    await expect(page.locator('.symbol-bits .on')).toHaveCount(3);
    await page.locator('#guide-next').click();
    await expect(page.locator('[data-guess="blue"]')).toBeVisible();
    await expect(page.locator('#guide-next')).toBeDisabled();
});

test('chapter links lead from one neuron to text and old attention links still work', async ({ page }) => {
    await page.goto(path + '?challenge=2026-10-09');
    await page.locator('#tab-guide').click();
    const jump = page.locator('#guide-page');
    for (const [chapter, slug] of [['Small networks', 'hidden'], ['Language models', 'next-word'],
        ['Generating text', 'prediction'], ['One neuron', 'neuron']]) {
        const control = page.getByRole('button', { name: chapter, exact: true });
        await control.click();
        await expect(control).toHaveAttribute('aria-current', 'step');
        await expect(jump).toHaveValue(slug);
        await page.reload();
        await expect(jump).toHaveValue(slug);
        await expect(page.locator('#guide')).toBeVisible();
    }
    await page.goto(path + '#lesson-guide/attention');
    await expect(jump).toHaveValue('attention');
    await expect(page.getByRole('button', { name: 'Language models' })).toHaveAttribute('aria-current', 'step');
    await expect(page.locator('#round')).toHaveText('0 / 30');
});

test('a first visit starts with one neuron and the word puzzle stays independent of the game', async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('#tab-guide')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#guide')).toBeVisible();
    await expect(page.locator('#play')).toBeHidden();
    const stage = page.locator('#guide-page');
    await expect(stage).toHaveValue('neuron');
    await stage.selectOption('next-word');
    await page.locator('[data-guess="blue"]').press('Enter');
    const scene = page.locator('#guide-scene');
    await expect(scene).toContainText('91.2%');
    await expect(scene).toContainText('92.6%');
    await page.locator('#guide-next').click();
    await expect(stage).toHaveValue('tokens');
    await page.locator('#tab-play').click();
    await expect(page.locator('#round')).toHaveText('0 / 30');
    await page.keyboard.press('1');
    await page.locator('#tab-guide').click();
    await page.keyboard.press('2');
    await expect(page.locator('#round')).toHaveText('1 / 30');
    await expect(stage).toHaveValue('tokens');
    await page.locator('#guide-back').click();
    await expect(scene).toContainText('91.2%');
});

test('the symbols lesson trains on the same inputs before advancing and leaves the daily game alone', async ({ page }) => {
    const game = new Game('next-symbol');
    [2, 1, 0].forEach(i => game.play(i));
    const initial = game.input();
    const before = game.network.forward(initial);
    await page.goto(path);
    await page.locator('#guide-page').selectOption('symbols');
    const scene = page.locator('#guide-scene');
    const bits = scene.locator('.symbol-bits span');
    const odds = scene.locator('.symbol-odds span');
    await expect(bits).toHaveText(initial.map(String));
    await expect(scene.locator('.guide-cells span')).toHaveText(before.hidden.map(v => v.toFixed(2)));
    await expect(odds).toHaveText(before.probabilities.map(percent));

    await scene.locator('details summary').click();
    await expect(scene.locator('details')).toContainText('107 parameters');
    const result = game.play(1);
    await scene.locator('[data-symbol-pick="1"]').click();
    await expect(bits).toHaveText(initial.map(String));
    await expect(odds).toHaveText(result.recheck.map(percent));
    await expect(scene.locator('.guide-result')).toContainText(percent(before.probabilities[1]));
    await expect(scene.locator('.guide-result')).toContainText(percent(result.recheck[1]));
    await scene.locator('[data-symbol-next]').click();
    await expect(bits).toHaveText(game.input().map(String));
    await expect(odds).toHaveText(game.network.forward(game.input()).probabilities.map(percent));

    await scene.locator('[data-symbol-pick="0"]').click();
    await scene.locator('[data-symbol-reset]').click();
    await expect(bits).toHaveText(initial.map(String));
    await expect(odds).toHaveText(before.probabilities.map(percent));
    await scene.locator('[data-open="play"]').click();
    await expect(page.locator('#play')).toBeVisible();
    await expect(page.locator('#round')).toHaveText('0 / 30');
});

test('game and daily challenge links still start at the board', async ({ page }) => {
    for (const suffix of ['#lesson-play', '?challenge=2026-10-09']) {
        await page.goto(path + suffix);
        await expect(page.locator('#tab-play')).toHaveAttribute('aria-selected', 'true');
        await expect(page.locator('#network')).toBeVisible();
        await expect(page.locator('#guide')).toBeHidden();
    }
});

test('a token ID selects the corresponding learned row, independent of position', async ({ page }) => {
    await page.goto(path);
    await page.locator('#guide-page').selectOption('embeddings');
    const rows = decoder.forward(decoder.tokenize('The sky is'));
    for (const index of [1, 2]) {
        await page.locator(`[data-lookup="${index}"]`).click();
        const { id, embedding } = rows[index];
        const bits = Array(decoder.vocab.length).fill('0');
        bits[id] = '1';
        await expect(page.locator('#guide-hot span')).toHaveText(bits);
        await expect(page.locator('#guide-vector span')).toHaveText(embedding.map(v => v.toFixed(2)));
    }
});

test('changing the subject carries through attention, scoring, generation and EOS', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    const stage = page.locator('#guide-page');
    const scene = page.locator('#guide-scene');
    await stage.selectOption('attention');
    await scene.locator('[data-subject="sky"]').click();
    await expect(scene).toContainText('89.7%');
    await scene.locator('[data-subject="grass"]').click();
    await expect(scene).toContainText('96.6%');
    await stage.selectOption('prediction');
    await expect(scene).toContainText('92.6%');
    await scene.locator('[data-subject="sky"]').click();
    await expect(scene).toContainText('91.2%');
    await scene.locator('[data-subject="grass"]').click();
    await stage.selectOption('generation');

    const context = page.locator('#guide-context');
    const append = page.locator('#guide-append');
    await expect(context).toHaveText('The grass is');
    await append.click();
    await expect(context).toHaveText('The grass is green');
    await append.click();
    await expect(context).toHaveText('The grass is green.');
    await scene.locator('[data-stop="continue"]').click();
    await append.click();
    await expect(append).toBeDisabled();
    await expect(context).toHaveText('The grass is green.');
    await expect(scene).toContainText('EOS');
    await page.locator('#guide-rewind').click();
    await expect(context).toHaveText('The grass is');
    await expect(append).toBeEnabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('training slider replays measured answer probabilities at early and late updates', async ({ page }) => {
    await page.goto(path);
    await page.locator('#guide-page').selectOption('training');
    const slider = page.locator('#guide-training');
    for (const [key, index] of [['Home', 0], ['ArrowRight', 1], ['End', checkpoints.length - 1]]) {
        await slider.press(key);
        await expect(slider).toHaveValue(String(index));
        await expect(page.locator('#guide-scene')).toContainText(percent(checkpoints[index].examples[0].answer));
    }
});

test('hiding the only differing word makes the predictions identical and shares a reloadable step', async ({ page }) => {
    await page.goto(path + '#lesson-guide/attention');
    const scene = page.locator('#guide-scene');
    const mask = page.locator('#guide-mask');
    const finalRow = scene.locator('.guide-cells').last();
    const before = await finalRow.textContent();
    await mask.click();
    await expect(scene).toContainText('83.7%');
    const hidden = await finalRow.textContent();
    expect(hidden).not.toEqual(before);
    await scene.locator('[data-subject="grass"]').click();
    await expect(finalRow).toHaveText(hidden);
    await expect(scene).toContainText('83.7%');
    await mask.click();
    await expect(scene).toContainText('92.6%');
    await expect(finalRow).not.toHaveText(hidden);
    await page.locator('#guide-next').click();
    await expect(page).toHaveURL(/#lesson-guide\/layers$/);
    await page.reload();
    await expect(page.locator('#guide-page')).toHaveValue('layers');
    await scene.locator('[data-neuron="6"]').click();
    await expect(scene).toContainText('Inside neuron 7');
    await page.locator('#guide-next').click();
    await scene.locator('[data-score="6"]').click();
    const row = decoder.forward(decoder.tokenize('The sky is')).at(-1);
    await expect(scene).toContainText(row.logits[6].toFixed(2));
});

test('one additional token grows input values, then a scripted chat checks what carries over', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path + '#lesson-guide/parameters');
    const totals = page.locator('.guide-totals strong');
    await expect(totals).toHaveText(['6,144', '971,505,664']);
    await page.locator('[data-grow="weights"]').click();
    await expect(totals).toHaveText(['8,192', '971,505,664']);
    await page.locator('#guide-shrink').click();
    await expect(totals).toHaveText(['6,144', '971,505,664']);
    await page.locator('[data-grow="inputs"]').click();
    await page.locator('#guide-next').click();
    await page.locator('#chat-step').click();
    await expect(page.locator('.reply')).toHaveText('Air');
    await page.locator('#chat-finish').click();
    await expect(page.locator('.reply')).toContainText('End of turn');
    await page.locator('[data-answer="train"]').click();
    await expect(page.locator('#guide-next')).toBeDisabled();
    await page.locator('[data-answer="context"]').click();
    await page.locator('#guide-next').click();
    await expect(page.locator('#text')).toBeVisible();
    await page.locator('#tab-guide').click();
    await expect(page).toHaveURL(/#lesson-guide\/chat$/);
    await page.locator('#chat-reset').click();
    await expect(page.locator('#chat-step')).toBeEnabled();
});

test('masking changes only the final attention calculation and leaves the original weights alone', () => {
    const sky = decoder.tokenize('The sky is');
    const grass = decoder.tokenize('The grass is');
    const [normal, masked, other] = [decoder.forward(sky), decoder.forward(sky, 1, undefined, 1),
        decoder.forward(grass, 1, undefined, 1)];
    expect(normal.slice(0, -1)).toEqual(masked.slice(0, -1));
    expect(masked.at(-1).attention[1]).toBe(0);
    expect(masked.at(-1).probabilities).toEqual(other.at(-1).probabilities);
    expect(normal.at(-1).probabilities).not.toEqual(masked.at(-1).probabilities);
    const row = normal.at(-1);
    const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
    row.hidden.forEach((v, i) => expect(Math.max(0, dot(decoder.neuronWeights(i), row.residual))).toBeCloseTo(v, 12));
    row.logits.forEach((v, i) => expect(dot(decoder.tokenWeights(i), row.output)).toBeCloseTo(v, 12));
    decoder.tokenWeights(0).fill(0);
    decoder.neuronWeights(0).fill(0);
    expect(decoder.forward(sky)).toEqual(normal);
});
