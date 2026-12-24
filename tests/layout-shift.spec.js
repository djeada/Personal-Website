const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

// Late fonts and scripts must not move what a visitor is reading.
const pages = [
  '/', '/core/tools.html', '/core/projects.html', '/courses/algorithms_and_data_structures/',
  '/articles/numerical_methods/3_differentiation/central_difference.html',
  '/articles/numerical_methods/7_ordinary_differential_equations/heuns_method.html',
  '/articles/statistics_notes/joint_distributions_and_covariance/correlation.html',
  '/articles/kurs_podstaw_pythona/01_podstawy/05_petle.html',
  '/tools/polarization/', '/tools/filters/', '/tools/searching/', '/tools/sorting/', '/tools/cache_simulator/',
  '/tools/correlation_visualizer/', '/tools/spread_visualizer/',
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


// A slow phone paints a page several times while it arrives, so it shows blocks that a script fills or removes later.
const tools = fs.readdirSync(path.join(__dirname, '../src/tools')).filter(name => fs.existsSync(path.join(__dirname, '../src/tools', name, 'index.html')));

for (const tool of tools) {
  test(`${tool} opens without jumping on a slow phone`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    await page.route('**/*', async route => {
      const request = new URL(route.request().url());
      if (!['127.0.0.1', 'localhost'].includes(request.hostname)) return route.abort();
      if (/\.(woff2|js|json)$/.test(request.pathname)) await new Promise(resolve => setTimeout(resolve, 250));
      return route.continue();
    });
    await page.addInitScript(() => {
      window.shifts = [];
      new PerformanceObserver(list => list.getEntries().forEach(entry => window.shifts.push([entry.value, entry.sources.map(source => source.node && (source.node.id || source.node.className)).join()])))
        .observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto(`/tools/${tool}/`);
    await page.waitForTimeout(1200);
    const shifts = await page.evaluate(() => window.shifts);
    expect(shifts.reduce((sum, [value]) => sum + value, 0), JSON.stringify(shifts)).toBeLessThan(0.03);
  });
}
