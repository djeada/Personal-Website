const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
    await page.route('**/*', route =>
        new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await page.goto('/tools/neural_oracle/');
    await page.locator('#tab-scale').click();
    await expect(page.locator('#scale')).toBeVisible();
});

test('one more token changes the activations and KV cache, leaving all weights fixed', async ({ page }) => {
    await expect(page.locator('#scale-total')).toHaveText('971,505,664');
    await expect(page.locator('#scale-table')).toHaveText('65,536,000');
    await expect(page.locator('#scale-attn')).toHaveText('301,989,888');
    await expect(page.locator('#scale-mlp')).toHaveText('603,979,776');
    await expect(page.locator('#scale-values')).toHaveText('10,240');
    await expect(page.locator('#scale-cache')).toContainText('368,640 cached values');
    await page.getByRole('slider', { name: 'Prompt tokens' }).press('ArrowRight');
    await expect(page.locator('#scale-total')).toHaveText('971,505,664');
    await expect(page.locator('#scale-values')).toHaveText('12,288');
    await expect(page.locator('#scale-cache')).toContainText('442,368 cached values');
    await expect(page.locator('#scale-rows g').first().locator('rect')).toHaveCount(6);
    await page.locator('#scale-memory summary').click();
    await page.locator('#scale').getByRole('button', { name: 'KV cache' }).click();
    await expect(page.locator('#scale-feedback')).toContainText('73,728 values');
    await expect(page.locator('#round')).toHaveText('0 / 30');
});

test('width, depth and reset update all counts on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('#scale-settings summary').click();
    await page.getByLabel('Values per token').selectOption('4096');
    await page.getByRole('slider', { name: 'Transformer blocks' }).press('End');
    await expect(page.locator('#scale-total')).toHaveText('7,378,829,312');
    await expect(page.locator('#scale-values')).toHaveText('20,480');
    await expect(page.locator('#scale-hidden')).toHaveText('16,384');
    await expect(page.locator('#scale-head')).toContainText('256');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'Reset example' }).click();
    await expect(page.locator('#scale-total')).toHaveText('971,505,664');
    await expect(page.locator('#scale-hidden')).toHaveText('8,192');
    await expect(page.locator('#scale-head')).toContainText('128');
});

test('the diagram and parameter budget agree at the smallest model size', async ({ page }) => {
    await expect(page.locator('#scale details[open]')).toHaveCount(0);
    await page.getByRole('slider', { name: 'Prompt tokens' }).press('Home');
    await page.locator('#scale-settings summary').click();
    await page.getByLabel('Values per token').selectOption('256');
    await page.getByRole('slider', { name: 'Transformer blocks' }).press('Home');
    await page.locator('#scale-breakdown summary').click();

    await expect(page.locator('#scale-values')).toHaveText('256');
    await expect(page.locator('#scale-shape')).toHaveText('1 token × 256');
    await expect(page.locator('#scale-model')).toHaveText('1 block + shared table');
    await expect(page.locator('#scale-rows g rect')).toHaveCount(3);
    await expect(page.locator('#scale-hidden')).toHaveText('1,024');
    await expect(page.locator('#scale-per-block')).toContainText('786,432 weights');
    await expect(page.locator('#scale-total')).toHaveText('8,978,432');

    await page.locator('#scale-memory summary').click();
    await page.locator('#scale [data-answer="weights"]').click();
    await expect(page.locator('#scale-feedback')).toContainText('512 values');
    await page.getByRole('slider', { name: 'Prompt tokens' }).press('End');
    await expect(page.locator('#scale-rows g rect')).toHaveCount(96);
    await expect(page.locator('#scale-feedback')).toBeEmpty();
    await expect(page.locator('#scale-cache')).toContainText('16,384 cached values');
});
