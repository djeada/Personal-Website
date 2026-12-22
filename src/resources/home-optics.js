(function(root) {
    "use strict";




    const MEDIA = {
        sf11: {
            offset: 1,
            b: [1.73759695, 0.313747346, 1.89878101],
            c: [0.013188707, 0.0623068142, 155.23629]
        },
        bk7: {
            offset: 1,
            b: [1.03961212, 0.231792344, 1.01046945],
            c: [0.00600069867, 0.0200179144, 103.560653]
        },
        diamond: {
            offset: 1,
            b: [0.3306, 4.3356],
            c: [0.030625, 0.011236]
        }
    };
    const LAMBDA_MIN = 395;
    const LAMBDA_MAX = 695;

    function refractiveIndex(medium, nm) {
        const m = MEDIA[medium];
        const l2 = nm * nm * 1e-6;
        let n2 = m.offset;
        for (let i = 0; i < m.b.length; i++) n2 += m.b[i] * l2 / (l2 - m.c[i]);
        return Math.sqrt(n2);
    }



    function reflectance(n1, n2, cosI, out) {
        const sinT2 = (n1 / n2) * (n1 / n2) * (1 - cosI * cosI);
        if (sinT2 >= 1) {
            out.s = out.p = 1;
            return out;
        }
        const cosT = Math.sqrt(1 - sinT2);
        const s = (n1 * cosI - n2 * cosT) / (n1 * cosI + n2 * cosT);
        const p = (n1 * cosT - n2 * cosI) / (n1 * cosT + n2 * cosI);
        out.s = s * s;
        out.p = p * p;
        return out;
    }


    const sunlight = nm => Math.pow(nm / 560, -5) / (Math.exp(14387768.8 / (nm * 5772)) - 1);

    const lobe = (l, mu, a, b) => Math.exp(-0.5 * Math.pow((l - mu) / (l < mu ? a : b), 2));


    function spectralRGB(l) {
        const x = 1.056 * lobe(l, 599.8, 37.9, 31) + 0.362 * lobe(l, 442, 16, 26.7) - 0.065 * lobe(l, 501.1, 20.4, 26.2);
        const y = 0.821 * lobe(l, 568.8, 46.9, 40.5) + 0.286 * lobe(l, 530.9, 16.3, 31.1);
        const z = 1.217 * lobe(l, 437, 11.8, 36) + 0.681 * lobe(l, 459, 26, 13.8);
        return [
            3.2406 * x - 1.5372 * y - 0.4986 * z,
            -0.9689 * x + 1.8758 * y + 0.0415 * z,
            0.0557 * x - 0.204 * y + 1.057 * z
        ];
    }


    const STEPS = 512;
    const tables = {};

    function spectrumTable(medium) {
        if (tables[medium]) return tables[medium];
        const table = new Float64Array(STEPS * 4);
        const mean = [0, 0, 0];
        for (let i = 0; i < STEPS; i++) {
            const nm = LAMBDA_MIN + (LAMBDA_MAX - LAMBDA_MIN) * (i + 0.5) / STEPS;
            const power = sunlight(nm);
            const rgb = spectralRGB(nm).map(v => v * power);
            for (let k = 0; k < 3; k++) {
                table[i * 4 + k] = rgb[k];
                mean[k] += rgb[k] / STEPS;
            }
            table[i * 4 + 3] = refractiveIndex(medium, nm);
        }
        for (let i = 0; i < STEPS; i++)
            for (let k = 0; k < 3; k++) table[i * 4 + k] /= mean[k];
        return (tables[medium] = table);
    }



    const OUTLINES = {
        prism: [
            [0, 1],
            [-Math.sqrt(3) / 2, -0.5],
            [Math.sqrt(3) / 2, -0.5]
        ],
        diamond: [
            [0.57, 0.6],
            [-0.57, 0.6],
            [-1, 0.3045],
            [-1, 0.2645],
            [0, -0.5975],
            [1, 0.2645],
            [1, 0.3045]
        ]
    };


    function buildSurfaces(glass) {
        const cos = Math.cos(glass.angle);
        const sin = Math.sin(glass.angle);
        const at = (x, y) => [glass.x + x * cos - y * sin, glass.y + x * sin + y * cos];
        const polygon = points => points.map((p, i) => {
            const q = points[(i + 1) % points.length];
            const a = at(p[0], p[1]);
            const b = at(q[0], q[1]);
            const ex = b[0] - a[0];
            const ey = b[1] - a[1];
            const len = Math.hypot(ex, ey);
            return {
                line: true,
                ax: a[0],
                ay: a[1],
                ex,
                ey,
                nx: ey / len,
                ny: -ex / len
            };
        });
        if (OUTLINES[glass.shape]) return polygon(OUTLINES[glass.shape].map(([x, y]) => [x * glass.size, y * glass.size]));
        const {
            half,
            radius,
            offset
        } = lensGeometry(glass.size);
        const limit = Math.sqrt(1 - (half / radius) * (half / radius));
        const left = at(offset, 0);
        const right = at(-offset, 0);
        const edge = Math.sqrt(radius * radius - half * half) - offset;
        const rims = polygon([
            [-edge, half],
            [-edge, -half],
            [edge, -half],
            [edge, half]
        ]);
        return [{
                line: false,
                cx: left[0],
                cy: left[1],
                r: radius,
                ux: -cos,
                uy: -sin,
                limit
            },
            {
                line: false,
                cx: right[0],
                cy: right[1],
                r: radius,
                ux: cos,
                uy: sin,
                limit
            },
            rims[1], rims[3]
        ];
    }


    function lensGeometry(size) {
        const radius = size * 1.55;
        return {
            half: size,
            radius,
            offset: radius - size * 0.42
        };
    }

    const EPS = 1e-6;

    function nearestHit(surfaces, ox, oy, dx, dy, hit) {
        let best = Infinity;
        for (let i = 0; i < surfaces.length; i++) {
            const s = surfaces[i];
            if (s.line) {
                const det = dx * s.ey - dy * s.ex;
                if (Math.abs(det) < 1e-12) continue;
                const rx = s.ax - ox;
                const ry = s.ay - oy;
                const t = (rx * s.ey - ry * s.ex) / det;
                const u = (rx * dy - ry * dx) / det;
                if (t > EPS && t < best && u >= 0 && u <= 1) {
                    best = t;
                    hit.nx = s.nx;
                    hit.ny = s.ny;
                    hit.s = s;
                }
                continue;
            }
            const rx = ox - s.cx;
            const ry = oy - s.cy;
            const b = rx * dx + ry * dy;
            const disc = b * b - (rx * rx + ry * ry - s.r * s.r);
            if (disc <= 0) continue;
            const q = Math.sqrt(disc);
            for (let k = -1; k <= 1; k += 2) {
                const t = -b + k * q;
                if (t <= EPS || t >= best) continue;
                const nx = (rx + t * dx) / s.r;
                const ny = (ry + t * dy) / s.r;
                if (nx * s.ux + ny * s.uy < s.limit) continue;
                best = t;
                hit.nx = nx;
                hit.ny = ny;
                hit.s = s;
                break;
            }
        }
        return best;
    }



    const RAD = Math.PI / 180;
    const HOUSING = 0.07;
    const TEXT = {
        prism: "White light through a flint glass prism. Glass slows violet more than red, so violet bends most and the colours separate.",
        lens: "Nine parallel beams through one thick lens. The outer beams cross sooner than the inner ones, and blue sooner than red. Camera lenses combine several glasses to fix both.",
        diamond: "White light in a brilliant cut diamond. It bends light so strongly that most of it bounces around inside and leaves through the top, split into the colours called fire."
    };


    function makeScene(name, aspect) {
        const s = Math.min(1, aspect / 1.5);
        if (name === "lens") {
            const glass = {
                shape: "lens",
                medium: "sf11",
                x: aspect * 0.46,
                y: 0.5,
                angle: 0,
                size: 0.31 * s
            };
            return {
                glass,
                exposure: 1.05,
                scale: s,
                lamp: {
                    x: glass.x - 0.46 * s,
                    y: glass.y,
                    angle: 0,
                    half: 0.184 * s,
                    spread: 0.001,
                    slits: 9,
                    open: 0.13,
                    strips: 2
                }
            };
        }
        if (name === "diamond") {
            const glass = {
                shape: "diamond",
                medium: "diamond",
                x: aspect * 0.5,
                y: 0.33,
                angle: 0,
                size: 0.4 * s
            };
            const angle = -72 * RAD;
            const far = 0.2 * s;
            const top = glass.y + glass.size * 0.6;
            return {
                glass,
                exposure: 1.7,
                scale: s,
                lamp: {
                    x: glass.x - Math.cos(angle) * far,
                    y: top - Math.sin(angle) * far,
                    angle,
                    half: 0.17 * s,
                    spread: 0.001,
                    slits: 5,
                    open: 0.07,
                    strips: 2
                }
            };
        }
        const glass = {
            shape: "prism",
            medium: "sf11",
            x: aspect * 0.5,
            y: 0.54,
            angle: 0,
            size: 0.31 * s
        };
        const angle = 33 * RAD;
        const far = 0.6 * s;
        const inX = glass.x - glass.size / Math.sqrt(3);
        return {
            glass,
            exposure: 1.9,
            scale: s,
            lamp: {
                x: inX - Math.cos(angle) * far,
                y: glass.y - Math.sin(angle) * far,
                angle,
                half: 0.0065 * s,
                spread: 0.0015,
                strips: 5
            }
        };
    }

    const MAX_BOUNCES = 24;
    const FAR = 6;
    const FLOATS = 10;
    const WAVES = 48;


    const bandTables = {};

    function bands(medium) {
        if (bandTables[medium]) return bandTables[medium];
        const table = spectrumTable(medium);
        const per = STEPS / WAVES;
        const out = new Float64Array(WAVES * 5);
        for (let w = 0; w < WAVES; w++) {
            const from = Math.floor(w * per);
            const to = Math.floor((w + 1) * per);
            for (let k = 0; k < 3; k++) {
                let sum = 0;
                for (let i = from; i < to; i++) sum += table[i * 4 + k];
                out[w * 5 + k] = sum / STEPS;
            }
            const width = (LAMBDA_MAX - LAMBDA_MIN) / WAVES;
            const nm = LAMBDA_MIN + width * (w + 0.5);
            out[w * 5 + 3] = refractiveIndex(medium, nm);
            out[w * 5 + 4] = refractiveIndex(medium, nm + width / 2) - refractiveIndex(medium, nm - width / 2);
        }
        return (bandTables[medium] = out);
    }


    function followNeighbour(ray, s, t, n, entering) {
        let px, py, nx, ny;
        if (s.line) {
            const det = ray.dx * s.ey - ray.dy * s.ex;
            const u = ((s.ax - ray.x) * s.ey - (s.ay - ray.y) * s.ex) / det;
            px = ray.x + ray.dx * u;
            py = ray.y + ray.dy * u;
            nx = s.nx;
            ny = s.ny;
        } else {
            const rx = ray.x - s.cx;
            const ry = ray.y - s.cy;
            const b = rx * ray.dx + ry * ray.dy;
            const q = Math.sqrt(Math.max(0, b * b - (rx * rx + ry * ry - s.r * s.r)));
            const u = Math.abs(-b - q - t) < Math.abs(-b + q - t) ? -b - q : -b + q;
            px = ray.x + ray.dx * u;
            py = ray.y + ray.dy * u;
            nx = (px - s.cx) / s.r;
            ny = (py - s.cy) / s.r;
        }
        if (!entering) {
            nx = -nx;
            ny = -ny;
        }
        const c = -(ray.dx * nx + ray.dy * ny);
        const eta = entering ? 1 / n : n;
        const k = eta * c - Math.sqrt(Math.max(0, 1 - eta * eta * (1 - c * c)));
        ray.x = px;
        ray.y = py;
        ray.rx = ray.dx + 2 * c * nx;
        ray.ry = ray.dy + 2 * c * ny;
        ray.tx = eta * ray.dx + k * nx;
        ray.ty = eta * ray.dy + k * ny;
    }

    const newRay = () => ({
        x: 0,
        y: 0,
        dx: 0,
        dy: 0,
        rx: 0,
        ry: 0,
        tx: 0,
        ty: 0
    });
    const copyRay = (a, b) => {
        a.x = b.x;
        a.y = b.y;
        a.dx = b.dx;
        a.dy = b.dy;
        a.rx = b.rx;
        a.ry = b.ry;
        a.tx = b.tx;
        a.ty = b.ty;
    };


    function traceBeams(scene, out) {
        const {
            lamp,
            glass
        } = scene;
        const surfaces = buildSurfaces(glass);
        const table = bands(glass.medium);
        const lx = Math.cos(lamp.angle);
        const ly = Math.sin(lamp.angle);
        const slits = lamp.slits || 1;
        const strips = lamp.strips;
        const open = lamp.open || 1;
        const pitch = 2 * lamp.half * open / slits / strips;
        const angular = lamp.spread / 4;
        const merge = glass.shape === "diamond" ? 7 : 2;
        const f = {
            s: 0,
            p: 0
        };
        const main = newRay();
        const near = [newRay(), newRay(), newRay()];
        const first = {
            main: newRay(),
            near: [newRay(), newRay(), newRay()]
        };
        const limit = out.length - FLOATS;
        let o = 0;
        let group = 1;

        const emit = (length, r, g, b, reach) => {
            if (o > limit) return;
            const {
                x,
                y,
                dx,
                dy
            } = main;
            let A = 0;
            let B = 0;
            let C = 0;
            for (let i = 0; i < reach; i++) {
                const m = near[i];
                const scale = i === 2 ? group : 1;
                const gap = (dx * (m.y - y) - dy * (m.x - x)) * scale;
                const slope = (dx * m.dy - dy * m.dx) * scale * length;
                A += gap * gap;
                B += 2 * gap * slope;
                C += slope * slope;
            }
            out[o] = x;
            out[o + 1] = y;
            out[o + 2] = x + dx * length;
            out[o + 3] = y + dy * length;
            out[o + 4] = r * pitch;
            out[o + 5] = g * pitch;
            out[o + 6] = b * pitch;
            out[o + 7] = A;
            out[o + 8] = B;
            out[o + 9] = C;
            o += FLOATS;
        };
        const take = (ray, kind) => {
            ray.dx = kind === "r" ? ray.rx : ray.tx;
            ray.dy = kind === "r" ? ray.ry : ray.ty;
        };
        const hit = {
            nx: 0,
            ny: 0,
            s: null
        };

        for (let slit = 0; slit < slits; slit++)
            for (let strip = 0; strip < strips; strip++) {
                const u = (strip + 0.5) / strips * 2 - 1;
                const weight = 1 - Math.pow(Math.abs(u), 8);
                const across = (((slit + 0.5 + u * open / 2) / slits) * 2 - 1) * lamp.half;
                main.x = lamp.x - ly * across;
                main.y = lamp.y + lx * across;
                main.dx = lx;
                main.dy = ly;
                for (const m of near) copyRay(m, main);
                near[0].x -= ly * pitch * 0.5;
                near[0].y += lx * pitch * 0.5;
                near[1].dx = Math.cos(lamp.angle + angular);
                near[1].dy = Math.sin(lamp.angle + angular);


                const t = nearestHit(surfaces, main.x, main.y, lx, ly, hit);
                if (t === Infinity) {
                    emit(FAR, weight, weight, weight, 2);
                    continue;
                }
                emit(t, weight, weight, weight, 2);
                const start = hit.s;
                const cosI = -(lx * hit.nx + ly * hit.ny);
                if (cosI <= 0) continue;
                copyRay(first.main, main);
                near.forEach((m, i) => copyRay(first.near[i], m));
                let mr = 0;
                let mg = 0;
                let mb = 0;

                for (let w = 0; w < WAVES; w++) {
                    const n = table[w * 5 + 3];
                    const dn = table[w * 5 + 4] * 0.5;
                    copyRay(main, first.main);
                    near.forEach((m, i) => copyRay(m, first.near[i]));
                    followNeighbour(main, start, t, n, true);
                    near.forEach((m, i) => followNeighbour(m, start, t, i === 2 ? n + dn : n, true));
                    reflectance(1, n, cosI, f);
                    let cr = table[w * 5] * weight;
                    let cg = table[w * 5 + 1] * weight;
                    let cb = table[w * 5 + 2] * weight;
                    group = 1;
                    const back = (f.s + f.p) / 2;
                    mr += cr * back;
                    mg += cg * back;
                    mb += cb * back;
                    let ps = (1 - f.s) / 2;
                    let pp = (1 - f.p) / 2;
                    take(main, "t");
                    for (const m of near) take(m, "t");

                    for (let bounce = 0; bounce < MAX_BOUNCES; bounce++) {

                        if (bounce === merge) {
                            if (w % 3 !== 1) break;
                            group = 3;
                            cr = (table[w * 5 - 5] + table[w * 5] + table[w * 5 + 5]) * weight;
                            cg = (table[w * 5 - 4] + table[w * 5 + 1] + table[w * 5 + 6]) * weight;
                            cb = (table[w * 5 - 3] + table[w * 5 + 2] + table[w * 5 + 7]) * weight;
                        }
                        const d = nearestHit(surfaces, main.x, main.y, main.dx, main.dy, hit);
                        if (d === Infinity) break;
                        const inside = ps + pp;
                        emit(d, cr * inside, cg * inside, cb * inside, 3);
                        const s = hit.s;
                        reflectance(n, 1, main.dx * hit.nx + main.dy * hit.ny, f);
                        followNeighbour(main, s, d, n, false);
                        near.forEach((m, i) => followNeighbour(m, s, d, i === 2 ? n + dn : n, false));
                        const leaving = ps * (1 - f.s) + pp * (1 - f.p);
                        if (leaving > 0.0015) {
                            take(main, "t");
                            for (const m of near) take(m, "t");
                            emit(FAR, cr * leaving, cg * leaving, cb * leaving, 3);
                        }
                        ps *= f.s;
                        pp *= f.p;
                        if (ps + pp < 0.003) break;
                        take(main, "r");
                        for (const m of near) take(m, "r");
                    }
                }


                copyRay(main, first.main);
                near.forEach((m, i) => copyRay(m, first.near[i]));
                followNeighbour(main, start, t, table[3], true);
                near.forEach(m => followNeighbour(m, start, t, table[3], true));
                take(main, "r");
                for (const m of near) take(m, "r");
                emit(FAR, mr, mg, mb, 2);
            }
        return o;
    }

    const physics = {
        MEDIA,
        refractiveIndex,
        reflectance,
        sunlight,
        spectralRGB,
        spectrumTable,
        buildSurfaces,
        lensGeometry,
        nearestHit,
        traceBeams,
        makeScene,
        OUTLINES,
        WAVES
    };
    if (typeof module === "object" && module.exports) {
        module.exports = physics;
        return;
    }



    const QUAD = `#version 300 es
out vec2 uv;
void main() {
    vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    uv = p;
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

    const BEAM_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 ends;
layout(location = 1) in vec3 colour;
layout(location = 2) in vec3 spread;
uniform vec2 size;
out vec2 place;
flat out vec3 light;
flat out vec3 wide;
void main() {
    vec2 a = ends.xy * size.y;
    vec2 b = ends.zw * size.y;
    vec2 along = normalize(b - a);
    float t = float(gl_VertexID >> 1);
    wide = spread * size.y * size.y;
    float sigma = sqrt(max(wide.x + t * (wide.y + t * wide.z), 0.0) + 0.3);
    float side = float(gl_VertexID & 1) * 2.0 - 1.0;
    float reach = sigma * 2.7;
    vec2 p = mix(a, b, t) + vec2(-along.y, along.x) * side * reach;
    place = vec2(t, side * reach);
    light = colour * size.y * 0.3989423;
    gl_Position = vec4(p / size * 2.0 - 1.0, 0.0, 1.0);
}`;

    const BEAM_FRAGMENT = `#version 300 es
precision highp float;
in vec2 place;
flat in vec3 light;
flat in vec3 wide;
out vec4 o;
void main() {
    float v = max(wide.x + place.x * (wide.y + place.x * wide.z), 0.0) + 0.3;
    o = vec4(light * inversesqrt(v) * exp(-0.5 * place.y * place.y / v), 1.0);
}`;

    const DOWN = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D image;
out vec4 o;
void main() {
    vec2 t = 1.0 / vec2(textureSize(image, 0));
    o = vec4((texture(image, uv - t).rgb + texture(image, uv + t).rgb
        + texture(image, uv + vec2(t.x, -t.y)).rgb + texture(image, uv + vec2(-t.x, t.y)).rgb) * 0.25, 1.0);
}`;

    const UP = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D image;
out vec4 o;
void main() {
    vec2 t = 1.0 / vec2(textureSize(image, 0));
    vec3 c = texture(image, uv).rgb * 4.0;
    c += (texture(image, uv + vec2(t.x, 0)).rgb + texture(image, uv - vec2(t.x, 0)).rgb
        + texture(image, uv + vec2(0, t.y)).rgb + texture(image, uv - vec2(0, t.y)).rgb) * 2.0;
    c += texture(image, uv + t).rgb + texture(image, uv - t).rgb
        + texture(image, uv + vec2(t.x, -t.y)).rgb + texture(image, uv + vec2(-t.x, t.y)).rgb;
    o = vec4(c / 16.0, 1.0);
}`;

    const BENCH = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D beams;
uniform sampler2D bloom;
uniform vec2 size;
uniform float exposure;
uniform vec4 glass;
uniform int sides;
uniform vec3 planes[7];
uniform vec3 lens;
uniform vec4 lamp;
uniform vec2 housing;
out vec4 o;

vec2 turn(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x + s * p.y, -s * p.x + c * p.y); }
float glassDistance(vec2 w) {
    vec2 p = turn(w - glass.xy, glass.z);
    if (sides > 0) {
        float d = -10.0;
        for (int i = 0; i < sides; i++) d = max(d, dot(p, planes[i].xy) - planes[i].z);
        return d;
    }
    return max(max(length(p - vec2(lens.z, 0)) - lens.y, length(p + vec2(lens.z, 0)) - lens.y), abs(p.y) - lens.x);
}
float box(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
vec3 film(vec3 x) { return clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 real(vec3 c) { return max(c - min(min(c.r, min(c.g, c.b)), 0.0) * 0.7, 0.0); }
float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))) - 0.5; }

void main() {
    float px = 1.0 / size.y;
    vec2 w = uv * size * px;
    vec2 key = vec2(-0.5, 0.866);
    vec3 light = real(texture(beams, uv).rgb) * exposure;
    vec3 glow = real(texture(bloom, uv).rgb) * exposure;

    vec2 centre = vec2(size.x * px * 0.5, 0.55);
    vec3 col = mix(vec3(0.0085, 0.0105, 0.0145), vec3(0.0025, 0.003, 0.0042), smoothstep(0.0, 1.15, length((w - centre) * vec2(0.8, 1.0))));
    float d = glassDistance(w);
    col *= 1.0 - 0.6 * exp(-max(glassDistance(w + key * 0.018), 0.0) * 36.0) * step(0.0, d);
    col += light * 0.9;

    if (d < px * 2.0) {
        vec2 e = vec2(max(px, 0.0015), 0.0);
        vec2 n = normalize(vec2(glassDistance(w + e.xy) - glassDistance(w - e.xy), glassDistance(w + e.yx) - glassDistance(w - e.yx)) + 1e-6);
        float facing = dot(n, key);
        vec2 q = turn(w - glass.xy, glass.z) / glass.w;
        float sheen = smoothstep(-0.7, 0.9, dot(q, normalize(vec2(-0.45, 1.0))));
        float band = smoothstep(0.02, 0.05, dot(q, vec2(0.80, 0.60)) + 0.30) * smoothstep(0.22, 0.17, dot(q, vec2(0.80, 0.60)) + 0.10);
        vec3 body = vec3(0.006, 0.009, 0.013) + vec3(0.011, 0.016, 0.023) * sheen + vec3(0.006, 0.008, 0.011) * band * (0.4 + 0.6 * sheen);
        float bevel = smoothstep(-0.020, -0.004, d);
        body += bevel * (vec3(0.05, 0.062, 0.078) * smoothstep(-0.2, 1.0, facing) + vec3(0.012, 0.015, 0.02));
        body += bevel * real(textureLod(bloom, uv - n * 0.012, 0.0).rgb) * exposure * 0.55;
        body += light * 0.62 + glow * 0.05;
        float rim = smoothstep(px * 2.2, 0.0, abs(d + px * 1.1));
        body += rim * (vec3(0.16, 0.19, 0.23) * (0.35 + 0.65 * smoothstep(-0.6, 1.0, facing)) + glow * 0.7);
        col = mix(col, body, smoothstep(px, -px, d));
    }

    vec2 q = turn(w - lamp.xy, lamp.z) + vec2(housing.x, 0.0);
    float hb = box(q, housing, housing.y * 0.12);
    if (hb < 0.06) {
        col *= 1.0 - 0.6 * exp(-max(box(turn(w + key * 0.014 - lamp.xy, lamp.z) + vec2(housing.x, 0.0), housing, 0.0), 0.0) * 50.0) * step(0.0, hb);
        float across = clamp(q.y / housing.y, -1.0, 1.0);
        float round = sqrt(1.0 - across * across * 0.96);
        float shine = exp(-pow((across - 0.42) * 4.5, 2.0)) + 0.25 * exp(-pow((across + 0.6) * 6.0, 2.0));
        vec3 metal = vec3(0.020, 0.024, 0.030) * round + vec3(0.075, 0.085, 0.10) * shine;
        float ring = smoothstep(px, -px, abs(q.x - housing.x * 0.62) - housing.x * 0.02) + smoothstep(px, -px, abs(q.x + housing.x * 0.72) - housing.x * 0.02);
        metal *= 1.0 - 0.75 * min(ring, 1.0);
        metal *= mix(1.0, 1.5, smoothstep(housing.x * 0.64, housing.x * 0.66, q.x));
        col = mix(col, metal, smoothstep(px, -px, hb));
    }

    col += glow * 0.075;
    col = film(col * 1.2);
    col = mix(col * 12.92, 1.055 * pow(max(col, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
    o = vec4(col + dither(gl_FragCoord.xy) / 255.0, 1.0);
}`;

    async function createRenderer(canvas) {
        const options = {
            alpha: false,
            antialias: false,
            depth: false,
            stencil: false,
            powerPreference: "high-performance"
        };
        let gl = canvas.getContext("webgl2", {
            ...options,
            failIfMajorPerformanceCaveat: true
        });
        const software = !gl;
        gl = gl || canvas.getContext("webgl2", options);
        if (!gl || (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float"))) return null;

        const parallel = gl.getExtension("KHR_parallel_shader_compile");
        const compile = (vertex, fragment) => {
            const p = gl.createProgram();
            for (const [type, source] of [
                    [gl.VERTEX_SHADER, vertex],
                    [gl.FRAGMENT_SHADER, fragment]
                ]) {
                const shader = gl.createShader(type);
                gl.shaderSource(shader, source);
                gl.compileShader(shader);
                gl.attachShader(p, shader);
            }
            gl.linkProgram(p);
            return p;
        };
        const finish = p => {
            if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join("\n"));
            const u = {};
            for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
                const {
                    name
                } = gl.getActiveUniform(p, i);
                u[name] = gl.getUniformLocation(p, name);
            }
            return {
                p,
                u
            };
        };
        const programs = [
            [BEAM_VERTEX, BEAM_FRAGMENT],
            [QUAD, DOWN],
            [QUAD, UP],
            [QUAD, BENCH]
        ].map(pair => compile(...pair));
        while (parallel && !gl.isContextLost() && !programs.every(p => gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR))) await new Promise(done => setTimeout(done, 16));
        const [beams, down, up, bench] = programs.map(finish);

        const quad = gl.createVertexArray();
        const strips = gl.createVertexArray();
        const buffer = gl.createBuffer();
        gl.bindVertexArray(strips);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        [
            [4, 0],
            [3, 16],
            [3, 28]
        ].forEach(([count, offset], i) => {
            gl.enableVertexAttribArray(i);
            gl.vertexAttribPointer(i, count, gl.FLOAT, false, FLOATS * 4, offset);
            gl.vertexAttribDivisor(i, 1);
        });

        let light = null;
        let bloom = [];
        const target = (width, height) => {
            const texture = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, width, height);
            for (const [k, v] of [
                    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
                    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
                    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
                    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]
                ]) gl.texParameteri(gl.TEXTURE_2D, k, v);
            const fbo = gl.createFramebuffer();
            gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
            return {
                texture,
                fbo,
                width,
                height
            };
        };

        function resize(width, height) {
            if (light && canvas.width === width && canvas.height === height) return;
            for (const t of light ? [light, ...bloom] : []) {
                gl.deleteTexture(t.texture);
                gl.deleteFramebuffer(t.fbo);
            }
            canvas.width = width;
            canvas.height = height;
            light = target(width, height);
            bloom = [];
            for (let i = 1; i <= 7 && (height >> i) > 3; i++) bloom.push(target(Math.max(2, width >> i), height >> i));
        }

        const into = t => {
            gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null);
            gl.viewport(0, 0, t ? t.width : canvas.width, t ? t.height : canvas.height);
        };
        const read = (t, unit = 0) => {
            gl.activeTexture(gl.TEXTURE0 + unit);
            gl.bindTexture(gl.TEXTURE_2D, t.texture);
        };

        function draw(scene, data, floats) {
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.ONE, gl.ONE);
            into(light);
            gl.clearColor(0, 0, 0, 1);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.useProgram(beams.p);
            gl.uniform2f(beams.u.size, canvas.width, canvas.height);
            gl.bindVertexArray(strips);
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, floats), gl.STREAM_DRAW);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, floats / FLOATS);

            gl.bindVertexArray(quad);
            gl.disable(gl.BLEND);
            gl.useProgram(down.p);
            bloom.forEach((level, i) => {
                into(level);
                read(i ? bloom[i - 1] : light);
                gl.drawArrays(gl.TRIANGLES, 0, 3);
            });
            gl.enable(gl.BLEND);
            gl.useProgram(up.p);
            for (let i = bloom.length - 2; i >= 0; i--) {
                into(bloom[i]);
                read(bloom[i + 1]);
                gl.drawArrays(gl.TRIANGLES, 0, 3);
            }
            gl.disable(gl.BLEND);

            into(null);
            const {
                glass,
                lamp,
                scale
            } = scene;
            const {
                u
            } = bench;
            const lens = lensGeometry(glass.size);
            gl.useProgram(bench.p);
            read(light, 0);
            read(bloom[0], 1);
            gl.uniform1i(u.beams, 0);
            gl.uniform1i(u.bloom, 1);
            gl.uniform2f(u.size, canvas.width, canvas.height);
            gl.uniform1f(u.exposure, scene.exposure);
            gl.uniform4f(u.glass, glass.x, glass.y, glass.angle, glass.size);
            const outline = OUTLINES[glass.shape] || [];
            gl.uniform1i(u.sides, outline.length);
            if (outline.length) gl.uniform3fv(u["planes[0]"], outline.flatMap((a, i) => {
                const b = outline[(i + 1) % outline.length];
                const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
                const x = (b[1] - a[1]) / length;
                const y = (a[0] - b[0]) / length;
                return [x, y, (x * a[0] + y * a[1]) * glass.size];
            }));
            gl.uniform3f(u.lens, lens.half, lens.radius, lens.offset);
            gl.uniform4f(u.lamp, lamp.x, lamp.y, lamp.angle, lamp.half);
            gl.uniform2f(u.housing, HOUSING * scale, Math.max(0.034 * scale, lamp.half + 0.014 * scale));
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        }

        return {
            gl,
            software,
            resize,
            draw
        };
    }


    async function createPainter(canvas) {
        const renderer = await createRenderer(canvas);
        if (!renderer) return null;
        const data = new Float32Array(20000 * FLOATS);
        return {
            software: renderer.software,
            paint(scene, width, height) {
                renderer.resize(width, height);
                renderer.draw(scene, data, traceBeams(scene, data));
            }
        };
    }

    if (typeof window === "undefined") {
        let painter = null;
        root.onmessage = async ({
            data
        }) => {
            if (!data.canvas) {
                painter.paint(data.scene, data.width, data.height);
                root.postMessage({
                    painted: true
                });
                return;
            }
            try {
                data.canvas.addEventListener("webglcontextlost", () => root.postMessage({
                    lost: true
                }));
                painter = await createPainter(data.canvas);
            } catch (error) {
                console.warn("Home optics:", error);
            }
            root.postMessage({
                ready: !!painter,
                software: painter?.software
            });
        };
        return;
    }




    function connect(canvas, painted, lost) {
        if (!window.Worker || !canvas.transferControlToOffscreen) {
            canvas.addEventListener("webglcontextlost", lost);
            return createPainter(canvas).then(painter => painter && {
                software: painter.software,
                paint(...frame) {
                    painter.paint(...frame);
                    painted();
                }
            });
        }
        return new Promise((resolve, reject) => {
            const worker = new Worker(SCRIPT);
            const offscreen = canvas.transferControlToOffscreen();
            worker.onerror = reject;
            worker.onmessage = ({
                data
            }) => {
                if (data.painted) painted();
                else if (data.lost) lost();
                else resolve(data.ready ? {
                    software: data.software,
                    paint: (scene, width, height) => worker.postMessage({
                        scene,
                        width,
                        height
                    })
                } : null);
            };
            worker.postMessage({
                canvas: offscreen
            }, [offscreen]);
        });
    }

    async function start(stage) {
        const canvas = stage.querySelector("canvas");
        const view = stage.querySelector("[data-optics-view]");
        const caption = stage.querySelector("[data-optics-caption]");
        const slider = stage.querySelector("[data-optics-turn]");
        const pause = stage.querySelector("[data-optics-pause]");
        const buttons = [...stage.querySelectorAll("[data-optics-scene]")];
        let painter;
        let busy = false;
        let waiting = false;
        let drawn = 0;
        let visible = true;
        const painted = () => {
            busy = false;
            stage.dataset.frames = ++drawn;
            if (drawn === 1) stage.classList.add("is-live");
            if (waiting) redraw();
        };
        const lost = () => {
            visible = false;
            stage.classList.remove("is-live", "is-ready");
        };
        try {
            painter = await connect(canvas, painted, lost);
        } catch (error) {
            console.warn("Home optics:", error);
        }
        if (!painter) return;

        const calm = matchMedia("(prefers-reduced-motion: reduce)").matches || painter.software;
        let quality = painter.software ? 0.6 : 1;
        let name = "prism";
        let scene;
        let base;
        let playing = !calm;
        let clock = 0;
        let last = 0;
        let request = 0;
        let slow = 0;
        const size = {
            width: 0,
            height: 0
        };

        const aspect = () => view.clientWidth / view.clientHeight;
        const redraw = () => {
            if (!request && visible && !document.hidden) request = requestAnimationFrame(tick);
        };
        const fit = () => {
            const dpr = painter.software ? 1 : Math.min(devicePixelRatio || 1, 2);
            const pixels = view.clientWidth * view.clientHeight * dpr * dpr;
            const scale = dpr * quality * Math.min(1, Math.sqrt(2.4e6 / pixels));
            size.width = Math.max(16, Math.round(view.clientWidth * scale));
            size.height = Math.max(16, Math.round(view.clientHeight * scale));
        };
        const hold = () => {
            base = scene.glass.angle;
            clock = 0;
        };
        const play = on => {
            if (on) hold();
            playing = on;
            last = 0;
            pause.textContent = on ? "Pause" : "Play";
            redraw();
        };
        const load = next => {
            name = next;
            scene = makeScene(name, aspect());
            hold();
            slider.value = "0";
            caption.textContent = TEXT[name];
            buttons.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.opticsScene === name)));
            redraw();
        };

        function tick(now) {
            request = 0;
            if (busy) {
                waiting = true;
                return;
            }
            waiting = false;
            if (playing) {
                const dt = last ? now - last : 16;
                slow = dt > 24 ? slow + Math.min(6, dt / 24) : Math.max(0, slow - 0.5);
                if (slow > 14 && quality > 0.3) {
                    quality *= 0.75;
                    slow = 0;
                    fit();
                }
                clock += Math.min(dt, 50) / 1000;
                const swing = Math.sin(clock * 0.45);
                scene.glass.angle = base + swing * (name === "diamond" ? 6 : 8) * RAD;
                slider.value = String(Math.round(scene.glass.angle / RAD));
                last = now;
            }
            busy = true;
            painter.paint(scene, size.width, size.height);
            if (playing) redraw();
        }


        let drag = null;
        const point = event => {
            const box = canvas.getBoundingClientRect();
            return {
                x: (event.clientX - box.left) / box.height,
                y: 1 - (event.clientY - box.top) / box.height
            };
        };
        const grab = p => {
            const {
                glass,
                lamp,
                scale
            } = scene;
            const hx = lamp.x - Math.cos(lamp.angle) * HOUSING * scale;
            const hy = lamp.y - Math.sin(lamp.angle) * HOUSING * scale;
            if (Math.hypot(p.x - hx, p.y - hy) < Math.max(0.1 * scale, lamp.half * 1.1)) return lamp;
            return Math.hypot(p.x - glass.x, p.y - glass.y) < glass.size ? glass : null;
        };
        canvas.addEventListener("pointerdown", event => {
            const p = point(event);
            const item = event.button ? null : grab(p);
            if (!item) return;
            play(false);
            const {
                glass,
                lamp
            } = scene;
            const reach = (glass.x - lamp.x) * Math.cos(lamp.angle) + (glass.y - lamp.y) * Math.sin(lamp.angle);
            drag = {
                item,
                dx: item.x - p.x,
                dy: item.y - p.y,
                ax: lamp.x + Math.cos(lamp.angle) * reach,
                ay: lamp.y + Math.sin(lamp.angle) * reach
            };
            canvas.setPointerCapture(event.pointerId);
            canvas.style.cursor = "grabbing";
        });
        canvas.addEventListener("pointermove", event => {
            const p = point(event);
            if (!drag) {
                canvas.style.cursor = grab(p) ? "grab" : "";
                return;
            }
            const {
                item
            } = drag;
            const {
                glass,
                lamp
            } = scene;
            const other = item === glass ? lamp : glass;
            let x = Math.min(aspect() - 0.04, Math.max(0.04, p.x + drag.dx));
            let y = Math.min(0.96, Math.max(0.04, p.y + drag.dy));

            const gap = Math.hypot(x - other.x, y - other.y);
            const least = glass.size * 1.06;
            if (gap < least) {
                const k = least / (gap || 1);
                x = other.x + (x - other.x) * k;
                y = other.y + (y - other.y) * k;
            }
            item.x = x;
            item.y = y;
            if (item === lamp) lamp.angle = Math.atan2(drag.ay - y, drag.ax - x);
            redraw();
        });
        for (const type of ["pointerup", "pointercancel"]) canvas.addEventListener(type, () => {
            drag = null;
            canvas.style.cursor = "";
        });
        slider.addEventListener("input", () => {
            const angle = Number(slider.value) * RAD;
            if (playing) play(false);
            scene.glass.angle = angle;
            redraw();
        });
        buttons.forEach(b => b.addEventListener("click", () => load(b.dataset.opticsScene)));
        pause.addEventListener("click", () => play(!playing));
        let seen = "";
        new ResizeObserver(() => {
            const next = `${view.clientWidth}x${view.clientHeight}`;
            if (next === seen || !view.clientHeight) return;
            seen = next;
            fit();
            load(name);
        }).observe(view);
        new IntersectionObserver(entries => {
            visible = entries[entries.length - 1].isIntersecting;
            last = 0;
            redraw();
        }).observe(view);
        document.addEventListener("visibilitychange", () => {
            last = 0;
            redraw();
        });
        seen = `${view.clientWidth}x${view.clientHeight}`;
        fit();
        load(name);
        play(playing);
        stage.classList.add("is-ready");
    }

    const SCRIPT = document.currentScript.src;
    const stage = document.querySelector("[data-home-optics]");
    if (stage) start(stage);
})(typeof window === "undefined" ? globalThis : window);