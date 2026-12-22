const { test, expect } = require('@playwright/test');

// Late fonts and scripts must not move what a visitor is reading.
const pages = [
  '/', '/core/tools.html', '/core/projects.html', '/courses/algorithms_and_data_structures/',
  '/articles/numerical_methods/3_differentiation/central_difference.html',
  '/articles/numerical_methods/7_ordinary_differential_equations/heuns_method.html',
  '/articles/statistics_notes/joint_distributions_and_covariance/correlation.html',
  '/articles/kurs_podstaw_pythona/01_podstawy/05_petle.html',
  '/tools/polarization/', '/tools/filters/', '/tools/searching/', '/tools/sorting/', '/tools/cache_simulator/',
];

for (const width of [390, 1366]) for (const url of pages) {
  test(`${url} stays still at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 768 });
    await page.route('**/*', async route => {
      const request = new URL(route.request().url());
      if (!['127.0.0.1', 'localhost'].includes(request.hostname)) return route.abort();
      if (/\.(woff2|js|svg|webp)$/.test(request.pathname)) await new Promise(resolve => setTimeout(resolve, 250));
      return route.continue();
    });
    await page.addInitScript(() => {
      window.shifts = [];
      new PerformanceObserver(list => list.getEntries().forEach(entry => window.shifts.push(entry.value)))
        .observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto(url);
    await page.waitForTimeout(700);
    for (let i = 0; i < 4; i++) {
      await page.mouse.wheel(0, 700);
      await page.waitForTimeout(120);
    }
    const total = await page.evaluate(() => window.shifts.reduce((sum, value) => sum + value, 0));
    expect(total).toBeLessThan(0.03);
  });
}
