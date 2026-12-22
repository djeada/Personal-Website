const test = require("node:test");
const assert = require("node:assert/strict");
const o = require("../../src/resources/home-optics.js");

const near = (a, b, tolerance, label) => assert.ok(Math.abs(a - b) <= tolerance, `${label ?? ""} ${a} is not within ${tolerance} of ${b}`);
const DEG = 180 / Math.PI;

// Follows one ray of one wavelength, reflecting only at the bounce numbers listed.
function follow(glass, nm, x, y, angle, reflectAt = []) {
    const surfaces = o.buildSurfaces(glass);
    const n = o.refractiveIndex(glass.medium, nm);
    let dx = Math.cos(angle), dy = Math.sin(angle);
    for (let bounce = 0; bounce < 8; bounce++) {
        const hit = {};
        const t = o.nearestHit(surfaces, x, y, dx, dy, hit);
        if (t === Infinity) return { x, y, dx, dy, bounce };
        x += dx * t; y += dy * t;
        let { nx, ny } = hit, c = -(dx * nx + dy * ny);
        const entering = c > 0;
        if (!entering) { nx = -nx; ny = -ny; c = -c; }
        const eta = entering ? 1 / n : n;
        const sinT2 = eta * eta * (1 - c * c);
        if (sinT2 >= 1 || reflectAt.includes(bounce)) { dx += 2 * c * nx; dy += 2 * c * ny; }
        else { const k = eta * c - Math.sqrt(1 - sinT2); dx = eta * dx + k * nx; dy = eta * dy + k * ny; }
    }
    throw new Error("ray never left");
}

test("indices match the published values at the sodium/helium d line", () => {
    near(o.refractiveIndex("sf11", 587.6), 1.78472, 1e-4, "SF11");
    near(o.refractiveIndex("bk7", 587.6), 1.5168, 1e-4, "N-BK7");
    near(o.refractiveIndex("diamond", 589.3), 2.417, 1e-3, "diamond");
    near(o.refractiveIndex("diamond", 430.8) - o.refractiveIndex("diamond", 686.7), 0.044, 1e-3, "diamond's fire");
});

const fresnel = (n1, n2, cosI) => o.reflectance(n1, n2, cosI, {});

test("Fresnel reflectance: normal incidence, Brewster's angle and total reflection", () => {
    near(fresnel(1, 1.5, 1).s, 0.04, 1e-12);
    near(fresnel(1, 1.5, 1).p, 0.04, 1e-12);
    const brewster = Math.atan(1.5);
    near(fresnel(1, 1.5, Math.cos(brewster)).p, 0, 1e-12, "no reflection along the plane at Brewster's angle");
    near(fresnel(1, 1.5, Math.cos(brewster)).s, Math.pow(Math.sin(brewster - Math.asin(Math.sin(brewster) / 1.5)), 2), 1e-12);
    assert.deepEqual(fresnel(1.5, 1, Math.cos(45 / DEG)), { s: 1, p: 1 });
});

test("sunlight follows Planck's law: brightest near 502 nm", () => {
    let peak = 0;
    for (let nm = 400; nm < 700; nm++) if (o.sunlight(nm) > o.sunlight(peak || 400)) peak = nm;
    near(peak, 502, 1);
});

test("the prism deviates light by the textbook minimum angle, violet more than red", () => {
    const glass = { shape: "prism", medium: "sf11", x: 0, y: 0, angle: 0, size: 0.25 };
    const deviation = nm => {
        const incidence = Math.asin(o.refractiveIndex("sf11", nm) / 2);
        const angle = incidence - 30 / DEG;
        const x = -glass.size / Math.sqrt(3);
        const out = follow(glass, nm, x - Math.cos(angle), -Math.sin(angle), angle);
        assert.equal(out.bounce, 2);
        const found = angle - Math.atan2(out.dy, out.dx);
        near(found, 2 * incidence - 60 / DEG, 1e-9);
        return found;
    };
    assert.ok(deviation(420) > deviation(550) && deviation(550) > deviation(680));
});

test("diamond traps light beyond about 24.4 degrees", () => {
    const n = o.refractiveIndex("diamond", 589.3);
    near(Math.asin(1 / n) * DEG, 24.4, 0.1);
    assert.ok(fresnel(n, 1, Math.cos(24 / DEG)).s < 1);
    assert.equal(fresnel(n, 1, Math.cos(25 / DEG)).s, 1);
});

test("the lens focuses blue closer than red and edge rays closer than central rays", () => {
    const glass = { shape: "lens", medium: "sf11", x: 0, y: 0, angle: 0, size: 0.24 };
    const focus = (nm, h) => { const r = follow(glass, nm, -1, h, 0); return r.x - r.y * r.dx / r.dy; };
    assert.ok(focus(430, 0.02) < focus(660, 0.02));
    assert.ok(focus(550, 0.18) < focus(550, 0.02));
});

test("the whole spectrum adds up to white", () => {
    const table = o.spectrumTable("sf11");
    for (let k = 0; k < 3; k++) {
        let sum = 0;
        for (let i = k; i < table.length; i += 4) sum += table[i];
        near(sum / (table.length / 4), 1, 1e-9);
    }
});

// Every beam as an object; those longer than the bench have left the glass.
function beams(name, turn = 0) {
    const scene = o.makeScene(name, 1.93);
    scene.glass.angle += turn / DEG;
    const out = new Float32Array(300000);
    const floats = o.traceBeams(scene, out);
    assert.ok(floats < out.length, "the buffer is large enough");
    const { lamp } = scene;
    const lx = Math.cos(lamp.angle), ly = Math.sin(lamp.angle);
    const list = [];
    for (let i = 0; i < floats; i += 10) {
        const [x1, y1, x2, y2, r, g, b, A, B, C] = out.subarray(i, i + 10);
        const length = Math.hypot(x2 - x1, y2 - y1);
        const dx = (x2 - x1) / length, dy = (y2 - y1) / length;
        const atLamp = Math.abs((x1 - lamp.x) * lx + (y1 - lamp.y) * ly) < 1e-5 && dx * lx + dy * ly > 0.999999;
        list.push({ dx, dy, power: 0.2126 * r + 0.7152 * g + 0.0722 * b, atLamp, leaves: !atLamp && length > 5.9, A, B, C });
    }
    return list;
}
const total = list => list.reduce((sum, beam) => sum + beam.power, 0);

for (const name of ["prism", "lens", "diamond"]) {
    test(`${name}: the light that leaves equals the light that arrives, at any angle`, () => {
        for (let turn = -30; turn <= 30; turn += 5) {
            const all = beams(name, turn);
            near(total(all.filter(b => b.leaves)) / total(all.filter(b => b.atLamp)), 1, 0.02, `turned ${turn} degrees`);
        }
    });

    test(`${name}: every beam is finite and has a real width`, () => {
        for (let turn = -60; turn <= 60; turn += 5) {
            for (const beam of beams(name, turn)) {
                assert.ok(Object.values(beam).every(v => typeof v === "boolean" || Number.isFinite(v)));
                assert.ok(beam.A >= 0 && beam.C >= 0 && beam.B * beam.B <= 4.001 * 3 * beam.A * beam.C + 1e-9);
            }
        }
    });
}

test("the diamond returns most of the light through its top while it sways", () => {
    for (let turn = -6; turn <= 6; turn++) {
        const left = beams("diamond", turn).filter(b => b.leaves);
        const share = total(left.filter(b => b.dy > 0)) / total(left);
        assert.ok(share > 0.7, `${share} at ${turn} degrees`);
    }
});
