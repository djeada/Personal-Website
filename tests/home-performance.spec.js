const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  // Keep layout and loader assertions independent of third-party availability.
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' ? route.continue() : route.abort();
  });
});

test('the light simulation loads once, only near the viewport, with no library', async ({ page }) => {
  const requests = [];
  page.on('request', request => {
    if (/home-optics\.js|three/.test(request.url())) requests.push(new URL(request.url()).pathname);
  });
  await page.goto('/');
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(requests).toEqual([]);
  await page.locator('.hm-bench').scrollIntoViewIfNeeded();
  await expect.poll(() => [...new Set(requests)]).toEqual(['/resources/home-optics.js']);
  // The page asks for the script once, and its worker once more.
  await expect(page.locator('.hm-bench')).toHaveClass(/is-live/, { timeout: 15000 });
  const loaded = requests.length;
  expect(loaded).toBeLessThanOrEqual(2);
  await page.locator('h1').scrollIntoViewIfNeeded();
  await page.locator('.hm-bench').scrollIntoViewIfNeeded();
  expect(requests).toHaveLength(loaded);
});

for (const width of [320, 390, 768]) {
  test(`simulation fits its content container at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    const layout = await page.locator('.hm-bench').evaluate(el => {
      const parent = el.parentElement;
      const rect = el.getBoundingClientRect();
      const outer = parent.getBoundingClientRect();
      const css = getComputedStyle(parent);
      return {
        left: rect.left, right: rect.right,
        contentLeft: outer.left + parseFloat(css.paddingLeft),
        contentRight: outer.right - parseFloat(css.paddingRight),
        pageWidth: document.documentElement.scrollWidth,
        viewport: document.documentElement.clientWidth,
        overflowing: [...document.body.querySelectorAll('*')].filter(node => {
          const box = node.getBoundingClientRect();
          return getComputedStyle(node).visibility !== 'hidden' && box.right > innerWidth + 1;
        }).slice(0, 12).map(node => ({
          tag: node.tagName, id: node.id, className: node.className,
          right: node.getBoundingClientRect().right,
        })),
      };
    });
    expect(layout.left).toBeGreaterThanOrEqual(layout.contentLeft - 1);
    expect(layout.right).toBeLessThanOrEqual(layout.contentRight + 1);
    expect(layout.pageWidth, JSON.stringify(layout.overflowing)).toBeLessThanOrEqual(layout.viewport + 1);
  });
}

test('navigation exposes desktop links and clears the mobile scroll lock on resize', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  const menu = page.locator('#main-menu');
  await expect(menu).toHaveAttribute('aria-hidden', 'false');
  expect(await menu.evaluate(el => el.inert)).toBe(false);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(menu).toHaveAttribute('aria-hidden', 'true');
  expect(await menu.evaluate(el => el.inert)).toBe(true);
  const toggle = page.locator('#navbar-toggle');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(menu).toHaveAttribute('aria-hidden', 'false');
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(menu).toHaveAttribute('aria-hidden', 'false');
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(menu).toHaveAttribute('aria-hidden', 'true');
  await toggle.click();
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();
  await expect(menu).toHaveAttribute('aria-hidden', 'true');
});

test('tall revealed content becomes readable when less than ten percent is visible', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const section = document.createElement('div');
    section.id = 'tall-content';
    section.className = 'reveal';
    section.style.height = '20000px';
    section.textContent = 'Long content';
    document.body.appendChild(section);
    initScrollReveal();
    window.scrollTo({ top: section.offsetTop + 1000, behavior: 'instant' });
  });
  await expect(page.locator('#tall-content')).toHaveClass(/revealed/);
});

test('reading progress uses a finite transform and updates after content resizes', async ({ page }) => {
  await page.goto('/articles/parallel_and_concurrent_programming/08_designing_parallel_programs.html');
  const progress = page.locator('#reading-progress');
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  await expect.poll(() => progress.evaluate(el => el.style.transform)).toBe('scaleX(1)');
  await page.evaluate(() => {
    const spacer = document.createElement('div');
    spacer.style.height = '10000px';
    document.body.appendChild(spacer);
  });
  await expect.poll(() => progress.evaluate(el => Number(el.style.transform.match(/scaleX\((.*)\)/)[1]))).toBeLessThan(1);
  expect(await progress.evaluate(el => el.style.width)).toBe('');
});
