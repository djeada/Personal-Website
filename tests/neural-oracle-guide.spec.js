const { test, expect } = require('@playwright/test');
const decoder = require('../src/tools/neural_oracle/decoder.js');
const checkpoints = require('../src/tools/neural_oracle/checkpoints.js');

const path = '/tools/neural_oracle/';
const percent = value => (value * 100).toFixed(1) + '%';

test.beforeEach(async ({ page }) => {
    await page.route('**/*', route =>
        new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('a first visit starts the puzzle and keeps the game independent', async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('#tab-guide')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#guide')).toBeVisible();
    await expect(page.locator('#play')).toBeHidden();
    await page.locator('[data-guess="blue"]').press('Enter');
    const scene = page.locator('#guide-scene');
    await expect(scene).toContainText('91.2%');
    await expect(scene).toContainText('92.6%');
    await page.locator('#guide-next').click();
    await expect(page.locator('#guide-page')).toHaveValue('1');
    await page.locator('#tab-play').click();
    await expect(page.locator('#round')).toHaveText('0 / 30');
    await page.keyboard.press('1');
    await page.locator('#tab-guide').click();
    await page.keyboard.press('2');
    await expect(page.locator('#round')).toHaveText('1 / 30');
    await expect(page.locator('#guide-page')).toHaveValue('1');
    await page.locator('#guide-back').click();
    await expect(scene).toContainText('91.2%');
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
    await page.locator('#guide-page').selectOption('2');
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
    await stage.selectOption('3');
    await scene.locator('[data-subject="sky"]').click();
    await expect(scene).toContainText('89.7%');
    await scene.locator('[data-subject="grass"]').click();
    await expect(scene).toContainText('96.6%');
    await stage.selectOption('5');
    await expect(scene).toContainText('92.6%');
    await scene.locator('[data-subject="sky"]').click();
    await expect(scene).toContainText('91.2%');
    await scene.locator('[data-subject="grass"]').click();
    await stage.selectOption('6');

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
    await page.locator('#guide-page').selectOption('7');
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
    await expect(page.locator('#guide-page')).toHaveValue('4');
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
