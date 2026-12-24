const { test, expect } = require('@playwright/test');
const M = require('../src/tools/moment_of_inertia/model.js');

test('standard centered moments and parallel-axis results match closed-form solutions', () => {
    const cases = [
        ['rod', 0, 0, 2 / 3], ['rod', 0, 1, 8 / 3], ['rod', 90, 0, 0],
        ['disk', 0, 0, 1], ['disk', 90, 0, 0.5], ['hoop', 0, 0, 2],
        ['hoop', 90, 0, 1], ['plate', 0, 0, 5 / 6], ['plate', 90, 0, 1 / 6],
        ['cylinder', 0, 0, 1], ['cylinder', 90, 0, 7 / 6],
        ['sphere', 0, 0, 0.8], ['sphere', 65, 0, 0.8], ['sphere', 65, -0.5, 1.3],
    ];
    for (const [shape, tilt, offset, expected] of cases) {
        expect(M.evaluate({ ...M.DEFAULTS, shape, tilt, offset }).exact.total).toBeCloseTo(expected, 12);
    }
});

test('changing mass and size has the correct linear and squared effects', () => {
    for (const shape of Object.keys(M.SHAPES)) {
        const c = { ...M.DEFAULTS, shape, tilt: 35, offset: 0.3 };
        const original = M.evaluate(c).exact.total;
        expect(M.evaluate({ ...c, mass: c.mass * 2 }).exact.total).toBeCloseTo(2 * original, 12);
        const doubled = { ...c, radius: c.radius * 2, length: c.length * 2, width: c.width * 2, height: c.height * 2, offset: c.offset * 2 };
        expect(M.evaluate(doubled).exact.total).toBeCloseTo(4 * original, 12);
    }
});

test('mass elements preserve mass and center, and finite sums converge for tilted shifted axes', () => {
    for (const shape of Object.keys(M.SHAPES)) {
        let previousError = Infinity;
        for (const resolution of [4, 8, 16]) {
            const d = M.evaluate({ ...M.DEFAULTS, shape, tilt: 35, offset: 0.3, resolution });
            expect(d.points.reduce((sum, p) => sum + p.dm, 0)).toBeCloseTo(d.config.mass, 10);
            for (const coord of ['x', 'y', 'z']) expect(d.points.reduce((sum, p) => sum + p[coord] * p.dm, 0)).toBeCloseTo(0, 10);
            const error = Math.abs(d.numerical - d.exact.total);
            expect(error).toBeLessThanOrEqual(previousError + 1e-10);
            previousError = error;
            expect(d.cumulative[0]).toBe(0);
            expect(d.cumulative.at(-1)).toBeCloseTo(d.numerical, 12);
            expect(Math.abs(d.bins.reduce((sum, b) => sum + b.inertia, 0) - d.exact.total)).toBeLessThanOrEqual(0.01 * d.exact.total + 1e-12);
            expect(d.bins.reduce((sum, b) => sum + b.mass, 0)).toBeCloseTo(d.config.mass, 10);
            for (const p of d.points) expect(p.contribution).toBeCloseTo(p.dm * p.r2, 12);
        }
    }
});

test('perpendicular distance uses the full axis line and stays invariant during rigid rotation', () => {
    const c = M.normalize({ shape: 'cylinder', tilt: 40, offset: -0.6 });
    const { n, point: a } = M.axis(c);
    for (const p of M.sample(c).filter((_, i) => i % 17 === 0)) {
        const v = [p.x - a[0], p.y, p.z - a[2]];
        const dot = v.reduce((sum, value, i) => sum + value * n[i], 0);
        const r2 = v.reduce((sum, value) => sum + value * value, 0) - dot * dot;
        expect(M.distanceSquared(p, c)).toBeCloseTo(r2, 12);
        const shiftedAlongAxis = { x: p.x + 3 * n[0], y: p.y, z: p.z + 3 * n[2] };
        expect(M.distanceSquared(shiftedAlongAxis, c)).toBeCloseTo(r2, 12);
        expect(M.distanceSquared(M.rotate(p, c, 1.7), c)).toBeCloseTo(r2, 12);
    }
});

test('distance bands describe the physical body without sampling gaps', () => {
    const disk = M.evaluate({ ...M.DEFAULTS, resolution: 4 });
    disk.bins.forEach((b, i) => expect(b.mass / disk.config.mass).toBeCloseTo((2 * i + 1) / 100, 3));
    const rod = M.evaluate({ ...M.DEFAULTS, shape: 'rod' });
    rod.bins.forEach(b => expect(b.mass / rod.config.mass).toBeCloseTo(0.1, 10));
    const sphere = M.evaluate({ ...M.DEFAULTS, shape: 'sphere' });
    sphere.bins.forEach(b => {
        const exact = (1 - (b.from / 1) ** 2) ** 1.5 - (1 - (b.to / 1) ** 2) ** 1.5;
        expect(Math.abs(b.mass / sphere.config.mass - exact)).toBeLessThan(0.01);
    });
    M.evaluate({ ...M.DEFAULTS, shape: 'sphere', tilt: 35 }).bins.forEach((b, i) => expect(b.mass).toBeCloseTo(sphere.bins[i].mass, 10));
});

test('the farthest point bounds every mass element and tracks the swinging end', () => {
    const end = M.farthestPoint(M.normalize({ shape: 'rod', offset: 1 }));
    expect([end.x, end.y, end.z, end.r]).toEqual([-1, 0, 0, 2]);
    expect(M.farthestPoint(M.normalize({ shape: 'sphere', tilt: 35, offset: -0.4 })).r).toBeCloseTo(1.4, 12);
    for (const shape of Object.keys(M.SHAPES)) {
        const c = M.normalize({ shape, tilt: 35, offset: 0.3, resolution: 16 });
        const far = M.farthestPoint(c);
        expect(M.distanceSquared(far, c)).toBeCloseTo(far.r ** 2, 12);
        for (const p of M.sample(c)) expect(Math.sqrt(p.r2)).toBeLessThanOrEqual(far.r + 1e-9);
    }
});

test('a sampled solid sphere fills its volume and approaches 2MR²/5 rather than the shell formula', () => {
    const d = M.evaluate({ ...M.DEFAULTS, shape: 'sphere', resolution: 16 });
    expect(d.points.some(p => Math.hypot(p.x, p.y, p.z) < 0.3)).toBe(true);
    expect(d.points.every(p => Math.hypot(p.x, p.y, p.z) < d.config.radius)).toBe(true);
    expect(Math.abs(d.numerical - 0.8) / 0.8).toBeLessThan(0.01);
    expect(d.numerical).toBeLessThan(2 * d.config.mass * d.config.radius ** 2 / 3);
});

test('torque motion obeys acceleration, angular kinematics, and the work-energy relationship', () => {
    const motion = M.motion(2, 3, 2);
    expect(motion).toEqual({ alpha: 1.5, omega: 3, angle: 3, energy: 9 });
    expect(motion.energy).toBe(3 * motion.angle);
    expect(M.motion(0, 1, 2)).toBeNull();
    expect(M.motion(1, 0, 2)).toEqual({ alpha: 0, omega: 0, angle: 0, energy: 0 });
    expect(M.motion(4, 3, 2).alpha).toBe(motion.alpha / 2);
});

test('invalid configurations cannot inject shapes or create non-finite geometry', () => {
    const d = M.evaluate({ shape: '__proto__', mass: Infinity, radius: -5, tilt: NaN, offset: -100, resolution: 123 });
    expect(d.config.shape).toBe('disk');
    expect(d.config.radius).toBe(0.2);
    expect(d.config.offset).toBe(-2);
    expect(d.points.every(p => Number.isFinite(p.contribution) && p.dm > 0)).toBe(true);
});

test('redistributing a disk into a hoop preserves mass and reaches both exact limits', () => {
    for (const tilt of [0, 35, 90]) {
        for (const offset of [0, -0.4]) {
            const config = { ...M.DEFAULTS, tilt, offset };
            for (const [hollow, shape] of [[0, 'disk'], [1, 'hoop']]) {
                const ring = M.evaluate({ ...config, shape: 'annulus', hollow });
                const limit = M.evaluate({ ...config, shape });
                expect(ring.exact.total).toBeCloseTo(limit.exact.total, 12);
                expect(ring.numerical).toBeCloseTo(limit.numerical, 12);
                expect(Number.isFinite(ring.density.value)).toBe(true);
            }
        }
    }
    for (const hollow of [0.25, 0.5, 0.9, 0.9999]) {
        const ring = M.evaluate({ shape: 'annulus', hollow, resolution: 16 });
        expect(ring.exact.total).toBeCloseTo(1 + hollow ** 2, 12);
        expect(ring.points.reduce((sum, p) => sum + p.dm, 0)).toBeCloseTo(2, 10);
        expect(ring.points.every(p => Math.hypot(p.x, p.y) > hollow && Math.hypot(p.x, p.y) < 1)).toBe(true);
        expect(Math.abs(ring.numerical - ring.exact.total)).toBeLessThan(0.002);
    }
});

test('pieces are visited in nested-sum order: rings inside slices, pieces inside rings', () => {
    const levels = { rod: 1, hoop: 1, disk: 2, annulus: 2, plate: 2, cylinder: 3, sphere: 3 };
    for (const [shape, depth] of Object.entries(levels)) {
        const d = M.evaluate({ ...M.DEFAULTS, shape });
        expect(d.build).toHaveLength(d.points.length);
        expect(new Set(d.build)).toEqual(new Set(d.points));
        d.build.forEach((p, i) => {
            expect(p.idx).toHaveLength(depth);
            if (i) {
                const prev = d.build[i - 1].idx, cur = p.idx;
                const first = cur.findIndex((v, k) => v !== prev[k]);
                expect(first).toBeGreaterThanOrEqual(0);
                expect(cur[first]).toBeGreaterThan(prev[first]);
            }
        });
        expect(d.build.reduce((sum, p) => sum + p.contribution, 0)).toBeCloseTo(d.numerical, 12);
    }
    // A cylinder ring has 2n pieces and all of them sit at the same distance from its own axis.
    const cylinder = M.evaluate({ ...M.DEFAULTS, shape: 'cylinder' });
    const ring = cylinder.build.filter(p => p.idx[0] === 1 && p.idx[1] === 3);
    expect(ring).toHaveLength(16);
    ring.forEach(p => expect(p.r2).toBeCloseTo(ring[0].r2, 12));
    expect(M.evaluate({ ...M.DEFAULTS, shape: 'annulus', hollow: 1 }).build[0].idx).toHaveLength(1);
});

test('the first scene keeps the ball and its square inside the picture at every size', () => {
    for (const [width, height] of [[300, 350], [342, 390], [700, 420], [733, 376], [1100, 640]]) {
        const { x, y, reach, scene, panel, wide } = M.primerLayout(width, height);
        expect(wide).toBe(width >= 560);
        expect(wide ? scene.width + panel.width : scene.height + panel.height).toBeCloseTo(wide ? width : height, 9);
        const outside = [];
        for (const r of [0.25, 0.5, 1, 1.2]) {
            expect(M.armRadius(M.armLength(r, reach), reach)).toBeCloseTo(r, 12);
            for (let angle = -Math.PI; angle < Math.PI; angle += 0.05) {
                const R = M.armLength(r, reach), side = M.squareSide(angle);
                const corners = [[1, 0], [1, 1], [0, 1]].map(([along, across]) => [
                    x + R * (along * Math.cos(angle) + side * across * Math.sin(angle)),
                    y + R * (along * Math.sin(angle) - side * across * Math.cos(angle))
                ]);
                outside.push(...corners.filter(([cx, cy]) => cx <= 0 || cx >= scene.width || cy <= 0 || cy >= scene.height));
            }
        }
        expect(outside).toEqual([]);
    }
});

test('the labels of the first scene stay clear of the balls, of each other and of the edge', () => {
    const length = { width: 66, height: 15 }, mass = { width: 42, height: 15 };
    const hits = (at, size, circle) => Math.hypot(Math.max(0, Math.abs(circle.x - at.x) - size.width / 2), Math.max(0, Math.abs(circle.y - at.y) - size.height / 2)) < circle.radius;
    const bad = [];
    for (const [width, height] of [[294, 360], [342, 390], [733, 376], [900, 520]]) {
        const { x, y, reach, scene } = M.primerLayout(width, height);
        for (const r of [0.25, 0.35, 0.5, 0.7, 1, 1.2]) for (const m of [0.5, 1, 2, 4]) for (let turn = 0; turn < 72; turn++) {
            const angle = turn * Math.PI / 36, side = M.squareSide(angle), arm = M.armLength(r, reach), start = arm * 0.5 / r;
            const on = (d, radius) => ({ x: x + d * Math.cos(angle), y: y + d * Math.sin(angle), radius });
            const ball = 12 * Math.sqrt(m), grey = on(start, 12);
            const at = M.primerLabels({ x, y, angle, side, arm, ball, grey, bounds: scene }, length, mass);
            const outside = [[at.length, length], [at.mass, mass]].some(([p, s]) => p.x < s.width / 2 || p.x > scene.width - s.width / 2 || p.y < s.height / 2 || p.y > scene.height - s.height / 2);
            const overlap = Math.abs(at.mass.x - at.length.x) < 54 && Math.abs(at.mass.y - at.length.y) < 15;
            const end = on(arm, ball);
            if (outside || overlap || hits(at.length, length, end) || hits(at.mass, mass, end) || hits(at.length, length, grey) || hits(at.mass, mass, grey)) bad.push([width, r, m, turn * 5, outside, overlap]);
        }
    }
    expect(bad).toEqual([]);
});

test('the square changes sides only when the other one is clearly better, and the scale fits the largest bar', () => {
    expect(M.squareSide(0.2)).toBe(1);
    expect(M.squareSide(-0.2)).toBe(-1);
    expect(M.squareSide(-0.05, 1)).toBe(1);
    expect(M.squareSide(-0.6, 1)).toBe(-1);
    expect([0.13, 4, 4.1, 8, 15.9, 23.04].map(M.comparisonEnd)).toEqual([4, 4, 8, 8, 16, 24]);
});

test.describe('inertia lab in the browser', () => {
    test.beforeEach(async ({ page }) => {
        await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    });

    const slider = async (page, id, value) => page.locator('#' + id).evaluate((el, value) => {
        el.value = String(value);
        el.dispatchEvent(new Event('input', { bubbles: true }));
    }, value);
    const pixels = (page, id) => page.locator('#' + id).evaluate(c => c.toDataURL());
    const scene = async page => {
        const canvas = page.locator('#primer-canvas');
        await canvas.scrollIntoViewIfNeeded();
        const box = await canvas.boundingBox();
        const { unit, reach, ...at } = JSON.parse(await canvas.getAttribute('data-scene'));
        return { box, reach: reach * unit, ax: box.x + at.ax * unit, ay: box.y + at.ay * unit, bx: box.x + at.bx * unit, by: box.y + at.by * unit };
    };
    const dragBall = async (page, target) => {
        const from = await scene(page), to = target(from);
        await page.mouse.move(from.bx, from.by);
        await page.mouse.down();
        await page.mouse.move(to.x, to.y, { steps: 6 });
        await page.mouse.up();
    };

    test('uses the shared physics-lab template and theme', async ({ page }) => {
        await page.goto('/tools/moment_of_inertia/');
        await expect(page).toHaveTitle('Moment of Inertia Simulator: Why Shape Matters | Adam Djellouli');
        await expect(page.locator('body')).toHaveClass(/tool-page tool-simulation tool-array-visualizer tool-optics-lab/);
        const sheets = await page.evaluate(() => [...document.styleSheets].map(s => (s.href || '').split('/').slice(-2).join('/')));
        expect(sheets).toEqual(expect.arrayContaining(['shared/simulation.css', 'shared/array-visualizer-theme.css', 'shared/optics-lab-theme.css']));
        await expect(page.locator('.tool-header h1')).toHaveText('Moment of Inertia Lab');
        await expect(page.locator('.stats-bar .stat-item')).toHaveCount(4);
        await expect(page.locator('.options-sidebar .option-card')).toHaveCount(4);
        await expect(page.locator('#mass + .optics-num-wrap input')).toHaveValue('2');
        for (const id of ['primer-canvas', 'specimen', 'builder', 'current-motion', 'motion-chart', 'orbit-canvas', 'shift-chart', 'distribution-chart']) {
            await expect(page.locator('#' + id)).toHaveClass(/optics-canvas/);
        }
        await expect(page.locator('.optics-exercise')).toHaveCount(4);
    });

    test('the outward-mass experiment connects geometry, explanation, and acceleration', async ({ page }) => {
        await page.goto('/tools/moment_of_inertia/');
        await page.getByRole('button', { name: 'Move mass outward', exact: true }).click();
        await expect(page.locator('#hollow')).toBeVisible();
        await expect(page.locator('#inertia-value')).toHaveText('1.000');
        await expect(page.locator('#comparison-headline')).toHaveText('Equal inertia. Equal acceleration.');
        await slider(page, 'hollow', 0.5);
        await expect(page.locator('#inertia-value')).toHaveText('1.250');
        await expect(page.locator('#current-alpha')).toHaveText('0.800');
        await expect(page.locator('#live-insight')).toContainText('same 2.00 kg');
        await expect(page.locator('[data-experiment="redistribute"]')).toHaveClass(/active/);
        await slider(page, 'hollow', 1);
        await expect(page.locator('#inertia-value')).toHaveText('2.000');
        await expect(page.locator('#density-title')).toHaveText('Linear density');
        await expect(page.locator('#integral-kind')).toHaveText('∫ single');
        await expect(page.locator('#comparison-headline')).toHaveText('The reference accelerates 2.00× as fast.');
    });

    test('dragging the ball moves it; its size and I follow mass and distance', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto('/tools/moment_of_inertia/');
        const canvas = page.locator('#primer-canvas');
        await expect(page.locator('#primer-insight')).toContainText('I is ×4.00');
        // The picture opens with the ball twice as far out as the grey one. Move it onto the grey one, then back.
        await dragBall(page, ({ ax, ay, reach }) => ({ x: ax + reach * Math.sqrt(0.5 / 1.2), y: ay }));
        await expect(page.locator('#primer-I')).toHaveText('1.0 × 0.50² = 0.250 kg·m²');
        await expect(page.locator('#primer-insight')).toContainText('This is the starting ball');
        const before = await pixels(page, 'primer-canvas');
        await dragBall(page, ({ ax, ay, reach }) => ({ x: ax, y: ay - reach * Math.sqrt(1 / 1.2) }));
        await expect(page.locator('#primer-r')).toHaveValue('1');
        await expect(page.locator('#primer-I')).toHaveText('1.0 × 1.00² = 1.000 kg·m²');
        await expect(page.locator('#primer-insight')).toContainText('r² ×4.00');
        expect(await pixels(page, 'primer-canvas')).not.toBe(before);
        const light = await pixels(page, 'primer-canvas');
        await slider(page, 'primer-m', 4);
        await expect(page.locator('#primer-insight')).toContainText('I is ×16.00');
        expect(await pixels(page, 'primer-canvas')).not.toBe(light);
        await canvas.focus();
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#primer-r')).toHaveValue('0.95');
        await page.locator('#primer-twist').click();
        await expect(page.locator('#primer-race')).toContainText('After 2 s at 1 N·m');
        await expect(page.locator('#primer-race')).toContainText('1.27 turns');
    });

    for (const [width, height] of [[320, 700], [390, 844], [820, 1180], [1366, 768], [1920, 1080], [2560, 1440]]) {
        test(`the first scene is in view and fills its box at ${width}px`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await page.goto('/tools/moment_of_inertia/');
            const { box, ax, ay, bx, by } = await scene(page);
            expect(await page.evaluate(() => scrollY)).toBeLessThan(width < 760 ? 320 : 40);
            const arm = Math.hypot(bx - ax, by - ay);
            expect(arm / Math.min(box.width, box.height)).toBeGreaterThan(0.24);
            // The number and its unit share one frame, on the same line as the name of the setting.
            for (const id of ['primer-r', 'primer-m', 'mass', 'torque']) {
                const field = await page.locator(`#${id} + .optics-num-wrap`).evaluate(wrap => {
                    const [w, i, u] = [wrap, ...wrap.children].map(e => e.getBoundingClientRect());
                    const label = wrap.parentElement.querySelector('label').getBoundingClientRect();
                    return { gap: u.left - i.right, inside: u.right <= w.right, row: Math.abs((label.top + label.bottom - w.top - w.bottom) / 2), clear: w.left - label.right };
                });
                expect(field.gap).toBeLessThan(8);
                expect(field.inside).toBe(true);
                expect(field.row).toBeLessThan(6);
                expect(field.clear).toBeGreaterThan(0);
            }
        });
    }

    test('a finger drags the ball, and scrolls the page beside it', async ({ browser }) => {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce', baseURL: 'http://127.0.0.1:8000' });
        const page = await context.newPage();
        await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
        await page.goto('/tools/moment_of_inertia/');
        const cdp = await context.newCDPSession(page);
        const swipe = async (from, to) => {
            const point = k => [{ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }];
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(0) });
            for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(i / 8) });
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            await page.waitForTimeout(150);
        };
        const s = await scene(page);
        const top = await page.evaluate(() => scrollY);
        await swipe({ x: s.bx, y: s.by }, { x: s.ax, y: s.ay - s.reach * Math.sqrt(0.5 / 1.2) });
        await expect(page.locator('#primer-r')).toHaveValue('0.5');
        expect(await page.evaluate(() => scrollY)).toBe(top);
        const next = await scene(page);
        await swipe({ x: next.box.x + 30, y: next.box.y + next.box.height - 40 }, { x: next.box.x + 30, y: next.box.y + next.box.height - 240 });
        expect(await page.evaluate(() => scrollY)).toBeGreaterThan(top + 50);
        await expect(page.locator('#primer-r')).toHaveValue('0.5');
        await context.close();
    });

    test('long background opens on request and nothing is lost', async ({ page }) => {
        await page.goto('/tools/moment_of_inertia/');
        for (const [summary, content] of [
            ['Why distance counts twice', '.lab-why ol'],
            ['Every shape in this lab', '#count-table'],
            ['The math for this body', '#integral-equation math'],
            ['What you will learn', '.optics-objectives'],
            ['The model and its symbols', '.lab-folds .optics-symbols'],
            ['Worked example', '.optics-worked-example'],
            ['When the model fails', '.optics-limits p'],
            ['References', '.optics-references a >> nth=0'],
        ]) {
            await expect(page.locator(content)).toBeHidden();
            await page.locator('summary', { hasText: summary }).click();
            await expect(page.locator(content)).toBeVisible();
        }
        const step = page.locator('#formula-table .formula-integral').first();
        await expect(step).toBeHidden();
        await page.getByRole('button', { name: 'Show every step' }).click();
        await expect(step).toBeVisible();
        await expect(page.locator('#formula-table thead')).toBeVisible();
        await page.getByRole('button', { name: 'Hide the steps' }).click();
        await expect(step).toBeHidden();
    });

    test('dragging a 3D view turns the camera; a click still picks a piece', async ({ page }) => {
        await page.goto('/tools/moment_of_inertia/');
        const canvas = page.locator('#specimen');
        await canvas.scrollIntoViewIfNeeded();
        const box = await canvas.boundingBox();
        const scale = await canvas.getAttribute('data-scale');
        const before = await pixels(page, 'specimen');
        await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, { steps: 8 });
        await page.mouse.up();
        await page.waitForTimeout(100);
        expect(await pixels(page, 'specimen')).not.toBe(before);
        await expect(canvas).toHaveAttribute('data-scale', scale);
        await page.locator('#camera').selectOption('axis');
        await page.locator('#reset-view').click();
        await expect(page.locator('#camera')).toHaveValue('perspective');
        await page.locator('#piece').evaluate(el => { el.value = '1'; el.dispatchEvent(new Event('input', { bubbles: true })); });
        await expect(page.locator('#piece-value')).toHaveText('1 / 128');
        await canvas.scrollIntoViewIfNeeded();
        const again = await canvas.boundingBox();
        await page.mouse.click(again.x + again.width / 2 + 2, again.y + again.height / 2);
        await expect(page.locator('#piece-value')).not.toHaveText('1 / 128');
    });

    test('the builder adds a triple integral as sums inside sums', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto('/tools/moment_of_inertia/');
        await page.locator('#shape').selectOption('cylinder');
        await expect(page.locator('#integral-badge')).toHaveText('3D solid · triple ∫∫∫');
        await expect(page.locator('#nest .nest-level')).toHaveCount(3);
        await expect(page.locator('#nest-formula math mo', { hasText: '∑' })).toHaveCount(3);
        await expect(page.locator('#build-inner')).toHaveText('Finish ring');
        await expect(page.locator('#build-middle')).toHaveText('Finish slice');
        await page.locator('#build-inner').click();
        await expect(page.locator('.lv-inner > .nest-head .nest-count')).toHaveText('piece 16 of 16');
        await expect(page.locator('.lv-middle > .nest-head .nest-count')).toHaveText('ring 1 of 8');
        await page.locator('#build-step').click();
        await expect(page.locator('.lv-middle > .nest-head .nest-count')).toHaveText('ring 2 of 8');
        await expect(page.locator('.lv-middle > .nest-parts')).toContainText('finished rings');
        await page.locator('#build-middle').click();
        await expect(page.locator('.lv-outer > .nest-head .nest-count')).toHaveText('slice 1 of 4');
        await expect(page.locator('.lv-middle > .nest-head .nest-count')).toHaveText('ring 8 of 8');
        await page.locator('#build-end').click();
        await expect(page.locator('.nest-done')).toContainText('All 512 pieces added');
        await expect(page.locator('#build-step')).toBeDisabled();
        await page.locator('#build-play').click();
        await expect(page.locator('.nest-done')).toContainText('Σ = 0.9922');
        await page.locator('#build-reset').click();
        await expect(page.locator('.lv-outer > .nest-value strong')).toHaveText('0.00000');
        await expect(page.locator('#convergence tbody tr')).toHaveCount(4);
        await expect(page.locator('#convergence tr.exact-row')).toContainText('1.0000');
    });

    test('a plate is a double integral: strip totals add up to the running total', async ({ page }) => {
        await page.goto('/tools/moment_of_inertia/');
        await page.getByRole('button', { name: 'Build a plate', exact: true }).click();
        await expect(page.locator('#nest .nest-level')).toHaveCount(2);
        await expect(page.locator('#build-middle')).toBeHidden();
        for (let i = 0; i < 4; i++) await page.locator('#build-inner').click();
        await expect(page.locator('.lv-outer > .nest-head .nest-count')).toHaveText('strip 4 of 4');
        await expect(page.locator('.nest-done')).toContainText('All 16 pieces added');
        await page.locator('#build-reset').click();
        for (let i = 0; i < 3; i++) await page.locator('#build-inner').click();
        await page.locator('#build-step').click();
        const parts = (await page.locator('.lv-outer > .nest-parts').textContent()).match(/[\d.]+/g).map(Number);
        expect(parts).toHaveLength(3);
        const inner = Number(await page.locator('.lv-inner > .nest-value strong').textContent());
        const total = Number(await page.locator('.lv-outer > .nest-value strong').textContent());
        expect(parts.reduce((a, b) => a + b, 0) + inner).toBeCloseTo(total, 3);
    });

    test('the builder starts by itself once it scrolls into view', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await page.goto('/tools/moment_of_inertia/');
        await expect(page.locator('.lv-outer > .nest-value strong')).toHaveText('0.00000');
        await page.locator('#builder').scrollIntoViewIfNeeded();
        await expect(page.locator('#build-play')).toHaveText('❚❚ Pause');
        await expect.poll(async () => Number(await page.locator('.lv-outer > .nest-value strong').textContent())).toBeGreaterThan(0);
        await page.locator('#build-play').click();
        await expect(page.locator('#build-play')).toHaveText('▶ Play');
    });

    test('the off-center section splits I into two motions and its curve can be dragged', async ({ page }) => {
        await page.goto('/tools/moment_of_inertia/');
        await expect(page.locator('#offcenter-insight')).toContainText('goes through the center of mass');
        await slider(page, 'offcenter-d', 0.5);
        await expect(page.locator('#offset')).toHaveValue('0.5');
        await expect(page.locator('#inertia-value')).toHaveText('1.500');
        await expect(page.locator('#offcenter-shift')).toHaveText('2.00 × 0.50² = 0.500 kg·m²');
        await expect(page.locator('#offcenter-insight')).toContainText('1.50× harder');
        const chart = page.locator('#shift-chart');
        await chart.scrollIntoViewIfNeeded();
        const box = await chart.boundingBox();
        await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width * 0.15, box.y + box.height / 2, { steps: 5 });
        await page.mouse.up();
        expect(Number(await page.locator('#offset').inputValue())).toBeLessThan(-1);
        await chart.focus();
        const d = Number(await page.locator('#offset').inputValue());
        await page.keyboard.press('ArrowRight');
        expect(Number(await page.locator('#offset').inputValue())).toBeCloseTo(d + 0.05, 6);
        await page.locator('[data-experiment-link="shift"]').click();
        await expect(page.locator('#inertia-value')).toHaveText('2.667');
        await expect(page.locator('#offcenter-insight')).toContainText('4.00× harder');
    });

    test('scrubbing synchronizes motion, graph and calculation', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await page.goto('/tools/moment_of_inertia/');
        await slider(page, 'motion-time', 1);
        await expect(page.locator('#current-omega')).toHaveText('1.000');
        await expect(page.locator('#current-angle')).toHaveText('0.500');
        await expect(page.locator('#reference-angle')).toHaveText('0.250');
        await expect(page.locator('#motion-chart')).toHaveAttribute('aria-label', /your body 1.000 rad\/s, reference 0.500 rad\/s/);
        await expect(page.locator('#motion-equation')).toContainText('θ = ½αt² = 0.500 rad');
        await page.locator('#resolution').selectOption('16');
        await expect(page.locator('#current-angle')).toHaveText('0.500');
        await page.locator('#pause-motion').click();
        await expect(page.locator('#motion-status')).toContainText('After 2.00 s');
        await expect(page.locator('#current-angle')).toHaveText('2.000');
        await slider(page, 'torque', 0);
        await expect(page.locator('#motion-time')).toHaveValue('0');
        await expect(page.locator('#comparison-headline')).toHaveText('No torque. No change in spin.');
    });

    test('reference follows custom bodies and dimensions, while pinned snapshots stay fixed', async ({ page }) => {
        await page.goto('/tools/moment_of_inertia/');
        await expect(page.locator('#reference-name')).toContainText('Thin hoop');
        await page.locator('#shape').selectOption('cylinder');
        await slider(page, 'tilt', 40);
        await slider(page, 'offset', -0.45);
        await expect(page.locator('#reference-mode')).toHaveValue('auto');
        await expect(page.locator('#reference-name')).toContainText('Solid cylinder');
        await expect(page.locator('#reference-name')).toContainText('β 0°, d 0.00 m');
        await slider(page, 'mass', 4);
        await slider(page, 'radius', 1.5);
        await slider(page, 'height', 3);
        await expect(page.locator('#reference-I')).toHaveText('4.500');
        await expect(page.locator('#reference-name')).toContainText('H 3.00 m');
        await slider(page, 'motion-time', 2);
        await expect(page.locator('#reference-angle')).toHaveText('0.444');
        await page.locator('#pin-reference').click();
        const snapshot = await page.locator('#reference-name').textContent();
        const inertia = await page.locator('#reference-I').textContent();
        await page.locator('#shape').selectOption('sphere');
        await slider(page, 'mass', 2);
        await expect(page.locator('#reference-mode')).toHaveValue('pinned');
        await expect(page.locator('#reference-name')).toHaveText(snapshot);
        await expect(page.locator('#reference-I')).toHaveText(inertia);
        await page.locator('#reference-mode').selectOption('auto');
        await expect(page.locator('#reference-name')).toContainText('Solid sphere');
        await expect(page.locator('#reference-I')).toHaveText('1.800');
        await expect(page.locator('#motion-time')).toHaveValue('0');
        await page.getByRole('button', { name: 'Center vs. end', exact: true }).click();
        await expect(page.locator('#reference-mode')).toHaveValue('experiment');
        await expect(page.locator('#reference-I')).toHaveText('0.667');
        await page.locator('#reference-mode').selectOption('auto');
        await expect(page.locator('#reference-name')).toContainText('Thin rod');
        await expect(page.locator('#reference-name')).toContainText('d 0.00 m');
    });

    test('CM target stays at the body center when the axis tilts, and follows its physical orbit', async ({ page }) => {
        await page.addInitScript(() => {
            window.cmDraws = {};
            window.offsetDraws = {};
            const proto = CanvasRenderingContext2D.prototype;
            for (const method of ['beginPath', 'moveTo', 'lineTo', 'stroke', 'fillText']) {
                const original = proto[method];
                proto[method] = function(...args) {
                    if (method === 'beginPath') this.cmPath = [];
                    if (method === 'moveTo' || method === 'lineTo') (this.cmPath ||= []).push(args);
                    if (method === 'stroke') this.cmStroke = this.cmPath;
                    if (method === 'fillText' && args[0] === 'CM') {
                        window.cmDraws[this.canvas.id] = { x: args[1] - 16, y: args[2] - 17, cross: this.cmStroke };
                    }
                    if (method === 'fillText' && args[0].startsWith('d =')) window.offsetDraws[this.canvas.id] = this.cmStroke;
                    return original.apply(this, args);
                };
            }
        });
        await page.goto('/tools/moment_of_inertia/');
        await page.locator('#shape').selectOption('cylinder');
        for (const tilt of [0, 40, 90]) {
            await slider(page, 'tilt', tilt);
            await slider(page, 'offset', -0.45);
            const result = await page.locator('#specimen').evaluate(canvas => {
                const marker = window.cmDraws.specimen;
                const c = window.InertiaModel.normalize({ tilt: document.getElementById('tilt').value, offset: -0.45 });
                const { point: a } = window.InertiaModel.axis(c);
                const scale = Number(canvas.dataset.scale), w = canvas.width / devicePixelRatio, h = canvas.height / devicePixelRatio;
                const qx = -a[0] * 0.4, qz = -a[2] * 0.4;
                return {
                    marker,
                    x: w / 2 + scale * qx * Math.cos(-0.45),
                    y: h / 2 - scale * (-qx * Math.sin(-0.45) * Math.sin(0.72) + qz * Math.cos(0.72))
                };
            });
            expect(result.marker.x).toBeCloseTo(result.x, 0);
            expect(result.marker.y).toBeCloseTo(result.y, 0);
            const expectedCross = [
                [result.marker.x - 5, result.marker.y], [result.marker.x + 5, result.marker.y],
                [result.marker.x, result.marker.y - 5], [result.marker.x, result.marker.y + 5]
            ];
            result.marker.cross.forEach((point, i) => point.forEach((coordinate, j) => {
                expect(coordinate).toBeCloseTo(expectedCross[i][j], 10);
            }));
        }
        await slider(page, 'tilt', 40);
        const initial = await page.evaluate(() => window.cmDraws['current-motion']);
        await slider(page, 'motion-time', 2);
        const moved = await page.evaluate(() => window.cmDraws['current-motion']);
        expect(Math.hypot(moved.x - initial.x, moved.y - initial.y)).toBeGreaterThan(5);
        const connector = await page.evaluate(() => window.offsetDraws['current-motion']);
        expect(connector[0][0]).toBeCloseTo(moved.x, 10);
        expect(connector[0][1]).toBeCloseTo(moved.y, 10);
        await expect(page.locator('#scene-description')).toContainText('changing the axis does not move it');
    });

    test('experiments stay active while followed, and explanations report what changed', async ({ page }) => {
        await page.goto('/tools/moment_of_inertia/');
        const redistribute = page.getByRole('button', { name: 'Move mass outward', exact: true });
        await redistribute.click();
        await slider(page, 'hollow', 0.8);
        await expect(redistribute).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('#live-insight')).toContainText('I: 1.000 → 1.640 kg·m² (×1.64)');
        await page.locator('#reset-body').click();
        await expect(page.locator('#hollow')).toHaveValue('0');
        await page.locator('#shape').selectOption('cylinder');
        await expect(redistribute).toHaveAttribute('aria-pressed', 'false');
        await slider(page, 'height', 3);
        await expect(page.locator('#live-insight')).toContainText('only along the axis');
        await slider(page, 'radius', 2);
        await expect(page.locator('#live-insight')).toContainText('doubling radius');
        await slider(page, 'mass', 4);
        await expect(page.locator('#live-insight')).toContainText('doubling mass');
        await page.getByRole('button', { name: 'A sphere’s symmetry', exact: true }).click();
        await slider(page, 'tilt', 45);
        await expect(page.locator('#live-insight')).toContainText('Nothing changed!');
    });

    test('every shape shows how many integrals it needs and loads from the table', async ({ page }) => {
        await page.goto('/tools/moment_of_inertia/');
        await expect(page.locator('#count-table tr')).toHaveCount(7);
        await expect(page.locator('#count-table tr.current-shape .sign-cell')).toHaveText('∫∫ double');
        await page.locator('#all-shapes > summary').click();
        await page.locator('[data-load-shape="sphere"]').click();
        await expect(page.locator('#specimen-title')).toHaveText('Solid sphere');
        await expect(page.locator('.dimension-cards .current-shape')).toHaveAttribute('data-dims', '3');
        await page.locator('[data-load-shape="rod"]').click();
        await expect(page.locator('#integral-badge')).toHaveText('1D line · single ∫');
        await expect(page.locator('#integral-shortcut')).toBeHidden();
        await expect(page.locator('#nest .nest-level')).toHaveCount(1);
    });

    test('the formula sheet derives every shape and each Load matches its formula', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto('/tools/moment_of_inertia/');
        const rows = page.locator('#formula-table tbody tr');
        await expect(rows).toHaveCount(17);
        expect(await page.locator('#formula-table math').count()).toBeGreaterThanOrEqual(34);
        const buttons = page.locator('#formula-table .formula-load');
        const count = await buttons.count();
        expect(count).toBe(13);
        for (let i = 0; i < count; i++) {
            const button = buttons.nth(i);
            const expected = await button.getAttribute('data-check');
            await button.click();
            await expect(page.locator('#inertia-value')).toHaveText(expected);
        }
        await page.setViewportSize({ width: 390, height: 900 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await expect(page.locator('#formula-table thead')).toBeHidden();
    });

    for (const width of [320, 390, 768, 1280]) {
        test(`every shape and axis works without overflow at ${width}px`, async ({ page }) => {
            const errors = [];
            page.on('pageerror', e => errors.push(e.message));
            await page.setViewportSize({ width, height: 900 });
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await page.goto('/tools/moment_of_inertia/');
            await page.locator('#run-motion').click();
            await expect(page.locator('#current-angle')).toHaveText('2.000');
            await expect(page.locator('#reference-angle')).toHaveText('1.000');
            await page.getByRole('button', { name: 'Center vs. end', exact: true }).click();
            await expect(page.locator('#inertia-value')).toHaveText('2.667');
            await expect(page.locator('#length')).toBeVisible();
            for (const shape of Object.keys(M.SHAPES)) {
                await page.locator('#shape').selectOption(shape);
                await slider(page, 'tilt', 35);
                await slider(page, 'offset', 0.3);
                await expect(page.locator('#specimen-title')).toHaveText(M.SHAPES[shape].name);
                await expect(page.locator('#integral-equation math')).toHaveCount(1);
                await expect(page.locator('#distribution-table tr')).toHaveCount(10);
                await page.locator('#build-end').click();
                await page.locator('#camera').selectOption('axis');
                await page.locator('#camera').selectOption('perspective');
                expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
            }
            for (const id of ['specimen', 'builder', 'current-motion', 'motion-chart']) {
                const [w, cw, dpr] = await page.locator('#' + id).evaluate(c => [c.width, c.clientWidth, devicePixelRatio]);
                expect(Math.abs(w - cw * dpr)).toBeLessThanOrEqual(2);
            }
            expect(await page.locator('#current-motion').getAttribute('data-scale')).toBe(await page.locator('#reference-motion').getAttribute('data-scale'));
            expect(errors).toEqual([]);
            await page.screenshot({ path: `screenshots/moment-of-inertia-${width}.png`, fullPage: true });
        });
    }

    test('ideal axial rod is explained, disabling invalid motion until the axis changes', async ({ page }) => {
        await page.goto('/tools/moment_of_inertia/');
        await page.locator('#shape').selectOption('rod');
        await page.getByRole('button', { name: 'x axis · 90°', exact: true }).click();
        await expect(page.locator('#inertia-value')).toHaveText('0.000');
        await expect(page.locator('#current-alpha')).toHaveText('undefined');
        await expect(page.locator('#run-motion')).toBeDisabled();
        await expect(page.locator('#motion-status')).toContainText('no finite value');
        await expect(page.locator('#live-insight')).toContainText('finite thickness');
        await slider(page, 'offset', 0.5);
        await expect(page.locator('#inertia-value')).toHaveText('0.500');
        await expect(page.locator('#run-motion')).toBeEnabled();
    });

    test('the race can pause, resume, reset, and finish with physical values', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await page.goto('/tools/moment_of_inertia/');
        await page.locator('#run-motion').click();
        await expect(page.locator('#current-omega')).not.toHaveText('0.000');
        await page.locator('#pause-motion').click();
        const angle = await page.locator('#current-angle').textContent();
        await expect(page.locator('#pause-motion')).toHaveText('Resume');
        await page.waitForTimeout(150);
        await expect(page.locator('#current-angle')).toHaveText(angle);
        await page.locator('#pause-motion').click();
        await expect(page.locator('#motion-status')).toContainText('After 2.00 s');
        await expect(page.locator('#current-angle')).toHaveText('2.000');
        await page.locator('#reset-motion').click();
        await expect(page.locator('#current-angle')).toHaveText('0.000');
        await expect(page.locator('#pause-motion')).toBeDisabled();
        await page.locator('#pin-reference').click();
        await expect(page.locator('#reference-I')).toHaveText('1.000');
    });

    test('both themes render with no errors and all external requests blocked', async ({ page, context }) => {
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await context.addCookies([{ name: 'darkMode', value: 'true', domain: '127.0.0.1', path: '/' }]);
        await page.goto('/tools/moment_of_inertia/');
        await expect(page.locator('body')).toHaveClass(/dark-mode/);
        await page.locator('#math > summary').click();
        await expect(page.locator('#integral-equation math')).toBeVisible();
        const dark = await page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--lv-outer').trim());
        await page.getByRole('button', { name: 'Toggle dark mode' }).click();
        await expect(page.locator('body')).not.toHaveClass(/dark-mode/);
        expect(await page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--lv-outer').trim())).not.toBe(dark);
        expect(errors).toEqual([]);
        await page.screenshot({ path: 'screenshots/moment-of-inertia-light.png', fullPage: true });
    });

    test('lab is discoverable through the existing tools filter and keyboard navigation', async ({ page }) => {
        await page.goto('/core/tools.html');
        await page.getByLabel('Find a tool').fill('inertia');
        await expect(page.locator('.tool-card:visible')).toHaveCount(1);
        await page.locator('.tool-card:visible').focus();
        await page.keyboard.press('Enter');
        await expect(page).toHaveTitle('Moment of Inertia Simulator: Why Shape Matters | Adam Djellouli');
        // The title is there before the scripts at the end of the page have run.
        await page.waitForLoadState('domcontentloaded');
        await page.getByRole('button', { name: 'Turn the axis', exact: true }).focus();
        await page.keyboard.press('Enter');
        await expect(page.locator('#inertia-value')).toHaveText('0.500');
        await expect(page.locator('#reference-I')).toHaveText('1.000');
    });
});
