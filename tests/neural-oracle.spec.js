const path = require('path');
const { test, expect } = require('@playwright/test');
const { Network, Game } = require('../src/tools/neural_oracle/model.js');

test('network learns repetition and a switch produces real surprise', () => {
    const game = new Game('learning');
    for (let i = 0; i < 20; i++) game.play(0);
    const before = game.network.forward(game.input()).probabilities;
    expect(before[0]).toBeGreaterThan(.9);
    const result = game.play(1);
    expect(result.escaped).toBe(true);
    expect(result.loss).toBeGreaterThan(2);
    expect(result.points).toBeGreaterThan(90);
    expect(result.snapshot.probabilities).toEqual(before);
    expect(game.network.forward(result.snapshot.input).probabilities[1]).toBeGreaterThan(before[1]);
});

test('backpropagation matches numerical gradients for both layers and biases', () => {
    const model = new Network('gradient');
    const input = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    const checks = [
        [model.w1[0], 0], [model.w1[7], 4], [model.w2[1], 0], [model.w2[2], 7],
        [model.b1, 0], [model.b2, 1],
    ];
    const loss = () => -Math.log(model.forward(input).probabilities[1]);
    const expected = checks.map(([array, index]) => {
        const original = array[index], epsilon = 1e-5;
        array[index] = original + epsilon; const plus = loss();
        array[index] = original - epsilon; const minus = loss();
        array[index] = original;
        return original - .22 * (plus - minus) / (2 * epsilon);
    });
    model.train(input, 1);
    checks.forEach(([array, index], i) => expect(array[index]).toBeCloseTo(expected[i], 8));
});

test('challenge is deterministic, bounded, and immutable after 30 moves', () => {
    const first = new Game('oracle-v1:2026-10-09');
    const second = new Game('oracle-v1:2026-10-09');
    for (let i = 0; i < 30; i++) {
        const a = first.play(i % 3), b = second.play(i % 3);
        expect(a).toEqual(b);
        expect(a.snapshot.probabilities.reduce((x, y) => x + y, 0)).toBeCloseTo(1, 12);
        expect(a.points).toBeGreaterThanOrEqual(0);
        expect(a.points).toBeLessThanOrEqual(100);
    }
    const previous = JSON.stringify(first);
    for (const choice of [0, -1, 3, NaN, .5]) expect(first.play(choice)).toBeNull();
    expect(JSON.stringify(first)).toBe(previous);
});

test.describe('browser interaction', () => {
// Keep CDN URLs and SRI aligned with the locked npm version; browser integrity
// checks still apply when these local files are served to render math offline.
const katexDist = path.dirname(require.resolve('katex/dist/katex.min.js'));
const katexVersion = require('katex/package.json').version;
const katexPrefix = `/ajax/libs/KaTeX/${katexVersion}/`;

test.beforeEach(async ({ page }) => {
    await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.hostname === '127.0.0.1') return route.continue();
        if (url.hostname === 'cdnjs.cloudflare.com' && url.pathname.startsWith(katexPrefix)) {
            return route.fulfill({ path: path.join(katexDist, url.pathname.slice(katexPrefix.length)), headers: { 'Access-Control-Allow-Origin': '*' } });
        }
        return route.abort();
    });
});

for (const width of [390, 1280]) {
    test(`play, inspect, share, restart at ${width}px`, async ({ page }) => {
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto('/tools/neural_oracle/?challenge=2026-10-09');
        await page.locator('#tab-trace').click();
        await expect(page.locator('#weights-one tbody td')).toHaveCount(80);
        await expect(page.locator('#weights-two tbody td')).toHaveCount(27);
        const initialWeights = await page.locator('#weights-two').textContent();
        await page.locator('#tab-play').click();
        await expect(page.locator('#game-stats')).not.toHaveAttribute('open');
        await page.locator('#game-stats summary').click();
        await expect(page.locator('#history').getByRole('img')).toHaveCount(0);
        await expect(page.locator('#network')).toHaveAccessibleName(/Nine inputs.*Orbit 33.3%/);
        await page.getByRole('button', { name: 'Choose Orbit' }).click();
        await expect(page.locator('#round')).toHaveText('1 / 30');
        await expect(page.locator('#verdict')).toHaveText(/^(Escaped|Predicted)$/);
        await expect(page.locator('#memory li').first()).toHaveText('◯');
        await expect(page.locator('#history').getByRole('img')).toHaveCount(1);
        await expect(page.locator('#accuracy')).toHaveText(/^\d+%$/);
        await page.locator('#trace-link').click();
        await expect(page.locator('#lesson')).toContainText('Only the biases');
        await expect(page.locator('#loss-values')).toContainText('1.099');
        await expect(page.locator('#gradient-equation')).toContainText('New weight');
        await expect(page.locator('#gradient-tex .katex')).toHaveCount(1);
        await expect(page.locator('#gradient-tex .katex')).toHaveCSS('font-family', /KaTeX_Main/);
        await expect(page.locator('#input-values .katex')).toHaveCount(1);
        await expect(page.locator('#tanh-plot circle')).toHaveCount(8);
        await expect(page.locator('.oracle-lab .katex-error')).toHaveCount(0);
        await page.locator('#tab-play').click();
        for (let i = 1; i < 30; i++) await page.keyboard.press(String(i % 3 + 1));
        await expect(page.locator('#round')).toHaveText('30 / 30');
        await expect(page.locator('#result')).toBeVisible();
        await expect(page.locator('[data-choice="0"]')).toBeDisabled();
        await expect(page.locator('#result-title')).toBeFocused();
        const score = await page.locator('#score').textContent();
        await page.keyboard.press('1');
        await expect(page.locator('#score')).toHaveText(score);
        await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('blocked'); } } }));
        await page.getByRole('button', { name: 'Copy challenge & score' }).click();
        await expect(page.locator('#share-fallback')).toBeVisible();
        await expect(page.locator('#share-fallback')).toHaveValue(/challenge=2026-10-09&beat=\d+/);
        expect(await page.locator('#habits li').count()).toBeGreaterThanOrEqual(3);
        await expect(page.locator('#result-rank')).toContainText('Experiment complete:');
        await expect(page.locator('#history .escaped, #history .caught')).toHaveCount(30);
        await page.keyboard.press('2');
        await expect(page.locator('#round')).toHaveText('30 / 30');
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await page.locator('#restart').click();
        await expect(page.locator('#round')).toHaveText('0 / 30');
        await expect(page.locator('#result')).toBeHidden();
        await page.locator('#tab-trace').click();
        await expect(page.locator('#weights-two')).toHaveText(initialWeights);
        await page.locator('#tab-play').click();
        await expect(page.locator('#best')).toContainText(score);
        await page.getByRole('button', { name: 'Choose Prism' }).focus();
        await page.keyboard.press('Enter');
        await expect(page.locator('#round')).toHaveText('1 / 30');
        await page.locator('#tab-trace').click();
        await page.locator('#math-detail summary').click();
        await page.locator('#inspect-output').selectOption('2');
        await expect(page.locator('#neuron-equation .katex')).toContainText('Spark');
        await expect(page.locator('#votes-title')).toHaveText('Who voted for Spark?');
        await expect(page.locator('#contributions .oracle-vote')).toHaveCount(9);
        await expect(page.locator('.oracle-lab .katex-error')).toHaveCount(0);
        expect(errors).toEqual([]);
        await page.screenshot({ path: `screenshots/neural-oracle-${width}.png`, fullPage: true });
    });
}

test('comparing training passes holds history fixed and never spends another move', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/tools/neural_oracle/?challenge=2026-10-09');
    const oracle = new Game('oracle-v1:2026-10-09');
    const graph = page.locator('#network');
    const percentages = values => values.map(p => (p * 100).toFixed(1) + '%');
    const odds = graph.locator('text').filter({ hasText: /%$/ });
    await expect(page.locator('#compare')).toBeHidden();
    for (const k of [0, 0, 0, 0, 1]) {
        oracle.play(k);
        await page.keyboard.press(String(k + 1));
    }
    const result = oracle.results[4];
    const input = result.snapshot.input.join(', ');
    await expect(odds).toHaveText(percentages(result.snapshot.probabilities));
    await expect(graph).toHaveAccessibleName(new RegExp(input));
    await page.getByRole('button', { name: 'After training' }).click();
    await expect(odds).toHaveText(percentages(result.recheck));
    await expect(graph).toHaveAccessibleName(new RegExp(input));
    await expect(page.locator('#recap')).toContainText('13.1% to 41.9%');
    const unit = page.getByLabel('Highlight a hidden neuron');
    await unit.selectOption('4');
    const trained = oracle.network.forward(result.snapshot.input);
    await expect(page.locator('#neuron-caption')).toContainText('Neuron 5');
    await expect(page.locator('#neuron-caption')).toContainText(trained.hidden[4].toFixed(3));
    await expect(odds).toHaveText(percentages(result.recheck));
    await page.getByRole('button', { name: 'Before training' }).click();
    await expect(page.locator('#neuron-caption')).toContainText(result.snapshot.hidden[4].toFixed(3));
    await expect(odds).toHaveText(percentages(result.snapshot.probabilities));
    await page.getByRole('button', { name: 'Explain neuron 5' }).click();
    await expect(page.locator('#hidden-unit')).toHaveValue('4');
    await expect(page.locator('.neuron-result strong')).toHaveText(result.snapshot.hidden[4].toFixed(3));
    await page.locator('#tab-play').click();
    await expect(page.locator('#round')).toHaveText('5 / 30');
    await expect(page.locator('#score')).toHaveText(oracle.score.toLocaleString());
    await page.getByRole('button', { name: 'Choose Spark' }).click();
    const next = oracle.play(2);
    await expect(unit).toHaveValue('-1');
    await expect(odds).toHaveText(percentages(next.snapshot.probabilities));
    await expect(page.locator('#score')).toHaveText(oracle.score.toLocaleString());
});

test('replay distinguishes the original input, training update and following move', async ({ page }) => {
    const expected = new Game('oracle-v1:2026-10-09');
    const moves = [0, 0, 0, 0, 1, 2];
    await page.goto('/tools/neural_oracle/?challenge=2026-10-09');
    await page.locator('#trace-link').click();
    await expect(page.locator('#lesson')).toContainText('Example move');
    await page.keyboard.press('2');
    await expect(page.locator('#round')).toHaveText('0 / 30');
    await page.locator('#tab-play').click();
    for (const move of moves) {
        const result = expected.play(move);
        await page.keyboard.press(String(move + 1));
        expect(result.recheck).toEqual(expected.network.forward(result.snapshot.input).probabilities);
    }
    await page.locator('#trace-link').click();
    await page.locator('#move-select').selectOption('4');
    await expect(page.locator('#switches .on')).toHaveCount(3);
    await expect(page.locator('#switches b')).toHaveText(['Orbit', 'Orbit', 'Orbit']);
    await page.locator('#next-stage').click();
    await page.locator('#hidden-unit').selectOption('6');
    const original = await page.locator('#bias-result').textContent();
    await page.locator('#bias-offset').press('End');
    await expect(page.locator('#bias-result')).toContainText('h7 changes');
    await page.locator('#bias-reset').click();
    await expect(page.locator('#bias-result')).toHaveText(original);
    await page.locator('[data-stage="3"]').click();
    const fifth = expected.results[4];
    const actual = await page.locator('#rerun meter').evaluateAll(nodes => nodes.map(n => n.value));
    expect(actual).toEqual([fifth.snapshot.probabilities[1], fifth.recheck[1]]);
    await page.locator('#move-select').selectOption('0');
    await expect(page.locator('#update-note')).toContainText('11 of 107');
    await page.locator('#tab-play').click();
    await page.locator('#trace-link').click();
    await expect(page.locator('#move-select')).toHaveValue('5');
    await expect(page.locator('#switches b')).toHaveText(['Prism', 'Orbit', 'Orbit']);
    await page.locator('#tab-play').click();
    await page.keyboard.press('1');
    const next = expected.play(0);
    await expect(page.locator('#points-pop')).toHaveText('+' + next.points + ' points');
    await expect(page.locator('#round')).toHaveText('7 / 30');
});

test('keyboard tabs, token lookup, causal attention and both stop conditions', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/tools/neural_oracle/');
    await page.locator('#tab-guide').focus();
    for (const id of ['play', 'trace', 'text']) {
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('#tab-' + id)).toBeFocused();
    }
    await page.keyboard.press('1');
    await expect(page.locator('#round')).toHaveText('0 / 30');
    const top = page.locator('#top-tokens strong').first();
    await expect(top).toHaveText('blue');
    const embedding = await page.locator('#lookup-rows').textContent();
    await page.locator('#prompt-choice').selectOption('1');
    await expect(top).toHaveText('green');
    await expect(page.locator('#lookup-rows')).toHaveText(embedding);
    const token = page.locator('#token-tiles button').first();
    await expect(page.locator('#token-trace')).not.toHaveAttribute('open', '');
    await token.press('Enter');
    await expect(page.locator('#trace-token-title')).toBeFocused();
    await expect(token).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#position-choice')).toHaveValue('0');
    await expect(page.locator('#lookup-rows .v8 span')).toHaveCount(8);
    await expect(page.locator('#lookup-rows .v12 span')).toHaveCount(12);
    await expect(page.locator('#lookup-rows .v12 span').first()).toHaveText('1');
    await expect(page.locator('#attention-map b')).toHaveText(['100.0%', 'Blocked', 'Blocked']);
    await page.locator('#position-choice').selectOption('1');
    await expect(page.locator('#lookup-note')).toContainText('“grass” has ID 2');
    await expect(page.locator('#attention-map b').last()).toHaveText('Blocked');
    await page.locator('#generation-settings summary').click();
    await page.locator('#token-limit').selectOption('1');
    await page.locator('#advance-token').click();
    await expect(page.locator('#token-status')).toContainText('output limit');
    await expect(page.locator('#advance-token')).toBeDisabled();
    await expect(page.locator('#context-size')).toHaveText('4 tokens × 8 values');
    await page.locator('#token-limit').selectOption('8');
    await page.locator('#advance-token').click();
    await expect(top).toHaveText('EOS');
    await expect(page.locator('#token-status')).toContainText('A period is just another token.');
    await expect(page.locator('#advance-token')).toHaveText('Select EOS');
    await expect(page.locator('#advance-token')).toBeEnabled();
    await page.locator('#advance-token').click();
    await expect(page.locator('#advance-token')).toBeDisabled();
    await expect(page.locator('#token-status')).toContainText('“The grass is green.”');
    await expect(page.locator('#token-tiles .generated')).toHaveCount(2);
    await expect(page.locator('#token-tiles .stop')).toHaveCount(1);
    await expect(page.locator('#token-tiles .next')).toHaveCount(0);
    await expect(page.locator('#context-size')).toHaveText('5 tokens × 8 values');
    await page.locator('#undo-token').click();
    await expect(page.locator('#advance-token')).toBeEnabled();
    await page.locator('#reset-tokens').click();
    await expect(page.locator('#token-tiles .generated')).toHaveCount(0);
    await expect(page.locator('#token-tiles .next')).toHaveCount(1);
    await page.locator('#advance-token').click();
    await expect(page.locator('#token-status')).toContainText('“green” is now part of the input');
    await expect(page.locator('#token-status')).toContainText('same 704 weights');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('a lesson link preserves the daily challenge and opens the right panel', async ({ page }) => {
    await page.goto('/tools/neural_oracle/?challenge=2026-10-09#lesson-text');
    await expect(page.locator('#text')).toBeVisible();
    await expect(page.locator('#tab-text')).toHaveAttribute('aria-selected', 'true');
    await page.locator('[data-open="scale"]').click();
    await expect(page).toHaveURL(/challenge=2026-10-09#lesson-scale$/);
    await page.reload();
    await expect(page.locator('#scale')).toBeVisible();
    await page.locator('#tab-play').click();
    await expect(page.locator('#network')).toBeVisible();
    await expect(page.locator('#network text')).not.toHaveCount(0);
    await expect(page).toHaveURL(/challenge=2026-10-09$/);
});

test('custom prompts validate the vocabulary and sampled generation obeys the cap', async ({ page }) => {
    await page.goto('/tools/neural_oracle/');
    await page.locator('#tab-text').click();
    await page.locator('#prompt-choice').selectOption('custom');
    await page.locator('#prompt-words').fill('The lake is');
    await page.locator('#prompt-words').press('Enter');
    await expect(page.locator('#prompt-error')).toContainText('1 to 8');
    await expect(page.locator('#token-tiles button strong')).toHaveText(['The', 'sky', 'is']);
    await page.locator('#prompt-words').fill('The sun is');
    await page.locator('#prompt-words').press('Enter');
    await expect(page.locator('#prompt-error')).toBeEmpty();
    const first = page.locator('#top-tokens .score-row').first();
    await expect(first.locator('strong')).toHaveText('bright');
    const cold = parseFloat(await first.locator('b').textContent());
    await page.locator('#all-scores summary').click();
    await expect(page.locator('#remaining-tokens strong')).toHaveCount(12);
    await expect(page.locator('#remaining-tokens strong').first()).toHaveText('bright');
    await page.locator('#generation-settings summary').click();
    await page.locator('#token-temp').selectOption('2');
    expect(parseFloat(await first.locator('b').textContent())).toBeLessThan(cold);
    await page.locator('#token-policy').selectOption('sample');
    await page.evaluate(() => { Math.random = () => 0; });
    for (let n = 0; n < 8; n++) await page.locator('#advance-token').click();
    await expect(page.locator('#token-tiles .generated strong')).toHaveText(Array(8).fill('The'));
    await expect(page.locator('#advance-token')).toBeDisabled();
    await expect(page.locator('#token-status')).toContainText('Undo or reset');
});

test('game works with blocked storage and clipboard success reports accurately', async ({ page }) => {
    await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.copiedText = text; } } });
    });
    await page.goto('/tools/neural_oracle/?challenge=invalid');
    await expect(page.locator('#challenge-label')).not.toContainText('invalid');
    for (let i = 0; i < 30; i++) await page.keyboard.press('1');
    await page.locator('#share').click();
    await expect(page.locator('#share-status')).toContainText('Copied!');
    expect(await page.evaluate(() => window.copiedText)).toContain('107-parameter');
});

test('lab math falls back to readable text when KaTeX cannot load', async ({ page }) => {
    await page.route('**/cdnjs.cloudflare.com/**', route => route.abort());
    await page.goto('/tools/neural_oracle/?challenge=2026-10-09');
    await page.keyboard.press('1');
    await page.locator('#trace-link').click();
    await expect(page.locator('#loss-tex')).toContainText('L = −ln(0.333) = 1.099');
    await expect(page.locator('#neuron-equation')).toContainText('a(Orbit) =');
    await expect(page.locator('.oracle-lab .katex')).toHaveCount(0);
});

test('friend challenge links show the score to beat and report the outcome', async ({ page }) => {
    await page.goto('/tools/neural_oracle/?challenge=2026-10-09&beat=1500');
    await expect(page.locator('#rival')).toContainText('1,500');
    for (let i = 0; i < 30; i++) await page.keyboard.press(String(i % 3 + 1));
    await expect(page.locator('#result-summary')).toContainText(/friend’s 1,500/);
    const download = page.waitForEvent('download');
    await page.locator('#card').click();
    expect((await download).suggestedFilename()).toMatch(/^outclick-the-oracle-2026-10-09-\d+\.png$/);
});

test('invalid beat values are ignored and sound preference persists', async ({ page }) => {
    await page.goto('/tools/neural_oracle/?challenge=2026-10-09&beat=99999');
    await expect(page.locator('#rival')).toBeHidden();
    await expect(page.locator('#sound')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#sound').click();
    await expect(page.locator('#sound')).toHaveText('Sound off');
    await page.reload();
    await expect(page.locator('#sound')).toHaveAttribute('aria-pressed', 'false');
});

test('game is discoverable through the existing tools filter', async ({ page }) => {
    await page.goto('/core/tools.html');
    await page.getByLabel('Find a tool').fill('oracle');
    await expect(page.locator('.tool-card:visible')).toHaveCount(1);
    await page.locator('.tool-card:visible').click();
    await expect(page).toHaveTitle('Can You Beat a Neural Network? Outclick the Oracle');
});

});
