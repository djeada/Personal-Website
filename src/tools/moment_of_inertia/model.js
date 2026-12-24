(function(root) {
    "use strict";

    const SHAPES = {
        rod: {
            name: "Thin rod",
            dimensions: ["length"],
            kind: "line"
        },
        disk: {
            name: "Solid disk",
            dimensions: ["radius"],
            kind: "area"
        },
        annulus: {
            name: "Adjustable ring",
            dimensions: ["radius", "hollow"],
            kind: "area"
        },
        hoop: {
            name: "Thin hoop",
            dimensions: ["radius"],
            kind: "line"
        },
        plate: {
            name: "Rectangular plate",
            dimensions: ["length", "width"],
            kind: "area"
        },
        cylinder: {
            name: "Solid cylinder",
            dimensions: ["radius", "height"],
            kind: "volume"
        },
        sphere: {
            name: "Solid sphere",
            dimensions: ["radius"],
            kind: "volume"
        }
    };
    const DEFAULTS = Object.freeze({
        shape: "disk",
        mass: 2,
        radius: 1,
        length: 2,
        width: 1,
        height: 2,
        tilt: 0,
        offset: 0,
        hollow: 0.5,
        resolution: 8
    });

    function bounded(value, fallback, min, max) {
        return Number.isFinite(Number(value)) ? Math.min(max, Math.max(min, Number(value))) : fallback;
    }

    function normalize(input = {}) {
        return {
            shape: Object.hasOwn(SHAPES, input.shape) ? input.shape : DEFAULTS.shape,
            mass: bounded(input.mass, DEFAULTS.mass, 0.2, 10),
            radius: bounded(input.radius, DEFAULTS.radius, 0.2, 2),
            length: bounded(input.length, DEFAULTS.length, 0.4, 4),
            width: bounded(input.width, DEFAULTS.width, 0.4, 4),
            height: bounded(input.height, DEFAULTS.height, 0.4, 4),
            hollow: bounded(input.hollow, DEFAULTS.hollow, 0, 1),
            tilt: bounded(input.tilt, DEFAULTS.tilt, 0, 90),
            offset: bounded(input.offset, DEFAULTS.offset, -2, 2),
            resolution: [4, 8, 16].includes(Number(input.resolution)) ? Number(input.resolution) : DEFAULTS.resolution
        };
    }




    function axis(config) {
        const beta = config.tilt * Math.PI / 180;
        const sin = config.tilt === 0 ? 0 : Math.sin(beta);
        const cos = config.tilt === 90 ? 0 : Math.cos(beta);
        return {
            n: [sin, 0, cos],
            u: [cos, 0, -sin],
            point: [config.offset * cos, 0, -config.offset * sin]
        };
    }

    function distanceSquared(point, config) {
        const {
            u
        } = axis(config);
        return (point.x * u[0] + point.z * u[2] - config.offset) ** 2 + point.y ** 2;
    }

    function principalMoments(config) {
        const {
            mass: m,
            radius: r,
            length: l,
            width: w,
            height: h
        } = config;
        switch (config.shape) {
            case "rod":
                return {
                    x: 0, y: m * l * l / 12, z: m * l * l / 12
                };
            case "disk":
                return {
                    x: m * r * r / 4, y: m * r * r / 4, z: m * r * r / 2
                };
            case "annulus": {
                const z = m * r * r * (1 + config.hollow ** 2) / 2;
                return {
                    x: z / 2,
                    y: z / 2,
                    z
                };
            }
            case "hoop":
                return {
                    x: m * r * r / 2, y: m * r * r / 2, z: m * r * r
                };
            case "plate":
                return {
                    x: m * w * w / 12, y: m * l * l / 12, z: m * (l * l + w * w) / 12
                };
            case "cylinder":
                return {
                    x: m * (3 * r * r + h * h) / 12, y: m * (3 * r * r + h * h) / 12, z: m * r * r / 2
                };
            case "sphere":
                return {
                    x: 2 * m * r * r / 5, y: 2 * m * r * r / 5, z: 2 * m * r * r / 5
                };
        }
    }

    function analytic(config) {
        const p = principalMoments(config);
        const {
            n
        } = axis(config);
        const centered = p.x * n[0] ** 2 + p.z * n[2] ** 2;
        const shift = config.mass * config.offset ** 2;
        return {
            centered,
            shift,
            total: centered + shift,
            principal: p
        };
    }

    function density(config) {
        const {
            mass: m,
            radius: r,
            length: l,
            width: w,
            height: h
        } = config;
        switch (config.shape) {
            case "rod":
                return {
                    symbol: "λ", value: m / l, unit: "kg/m"
                };
            case "hoop":
                return {
                    symbol: "λ", value: m / (2 * Math.PI * r), unit: "kg/m"
                };
            case "disk":
                return {
                    symbol: "σ", value: m / (Math.PI * r * r), unit: "kg/m²"
                };
            case "annulus":
                return config.hollow === 1 ? {
                    symbol: "λ",
                    value: m / (2 * Math.PI * r),
                    unit: "kg/m"
                } : {
                    symbol: "σ",
                    value: m / (Math.PI * r * r * (1 - config.hollow ** 2)),
                    unit: "kg/m²"
                };
            case "plate":
                return {
                    symbol: "σ", value: m / (l * w), unit: "kg/m²"
                };
            case "cylinder":
                return {
                    symbol: "ρ", value: m / (Math.PI * r * r * h), unit: "kg/m³"
                };
            case "sphere":
                return {
                    symbol: "ρ", value: 3 * m / (4 * Math.PI * r ** 3), unit: "kg/m³"
                };
        }
    }

    function sample(config) {
        const {
            shape,
            mass,
            radius,
            length,
            width,
            height,
            resolution: n
        } = config;
        const points = [];


        const add = (x, y, z, weight, idx) => points.push({
            x,
            y,
            z,
            weight,
            idx,
            order: points.length
        });
        const circularSlice = (z, r, sliceWeight, radialCount, inner = 0, outer = []) => {
            for (let i = 0; i < radialCount; i++) {
                const a = inner + (r - inner) * i / radialCount,
                    b = inner + (r - inner) * (i + 1) / radialCount;
                const midpoint = (a + b) / 2;
                const weight = sliceWeight * (b * b - a * a) / (r * r - inner * inner) / (2 * n);
                for (let j = 0; j < 2 * n; j++) {
                    const phi = 2 * Math.PI * (j + 0.5) / (2 * n);
                    add(midpoint * Math.cos(phi), midpoint * Math.sin(phi), z, weight, [...outer, i, j]);
                }
            }
        };
        switch (shape === "annulus" && config.hollow === 1 ? "hoop" : shape) {
            case "rod":
                for (let i = 0; i < n; i++) add(length * ((i + 0.5) / n - 0.5), 0, 0, 1 / n, [i]);
                break;
            case "hoop":
                for (let i = 0; i < 2 * n; i++) {
                    const phi = 2 * Math.PI * (i + 0.5) / (2 * n);
                    add(radius * Math.cos(phi), radius * Math.sin(phi), 0, 1 / (2 * n), [i]);
                }
                break;
            case "disk":
                circularSlice(0, radius, 1, n);
                break;
            case "annulus":
                circularSlice(0, radius, 1, n, radius * config.hollow);
                break;
            case "plate":
                for (let i = 0; i < n; i++) {
                    for (let j = 0; j < n; j++) add(length * ((i + 0.5) / n - 0.5), width * ((j + 0.5) / n - 0.5), 0, 1 / (n * n), [i, j]);
                }
                break;
            case "cylinder":
                for (let i = 0; i < n / 2; i++) circularSlice(height * ((i + 0.5) / (n / 2) - 0.5), radius, 1 / (n / 2), n, 0, [i]);
                break;
            case "sphere":


                for (let i = 0; i < n; i++) {
                    const z = radius * (2 * (i + 0.5) / n - 1);
                    const r = Math.sqrt(radius * radius - z * z);
                    circularSlice(z, r, r * r * (2 * radius / n), n / 2, 0, [i]);
                }
                break;
        }
        const sum = points.reduce((total, p) => total + p.weight, 0);
        for (const p of points) {
            p.dm = mass * p.weight / sum;
            p.r2 = distanceSquared(p, config);
            p.contribution = p.dm * p.r2;
            delete p.weight;
        }
        return points.sort((a, b) => a.r2 - b.r2);
    }


    function extremePoints(config) {
        const {
            radius: r,
            length: l,
            width: w,
            height: h
        } = config;
        const ring = (radius, z, right = [1, 0, 0]) => Array.from({
            length: 72
        }, (_, i) => {
            const c = Math.cos(i * Math.PI / 36),
                s = Math.sin(i * Math.PI / 36);
            return {
                x: radius * (c * right[0]),
                y: radius * s,
                z: z + radius * c * right[2]
            };
        });
        switch (config.shape) {
            case "rod":
                return [{
                    x: -l / 2,
                    y: 0,
                    z: 0
                }, {
                    x: l / 2,
                    y: 0,
                    z: 0
                }];
            case "plate":
                return [
                    [-1, 1],
                    [1, 1],
                    [1, -1],
                    [-1, -1]
                ].map(([i, j]) => ({
                    x: i * l / 2,
                    y: j * w / 2,
                    z: 0
                }));
            case "cylinder":
                return [...ring(r, h / 2), ...ring(r, -h / 2)];
            case "sphere": {
                const {
                    u
                } = axis(config);
                return ring(r, 0, [-u[0], 0, -u[2]]);
            }
            default:
                return ring(r, 0);
        }
    }

    function farthestPoint(config) {
        let best = null,
            distance = -1;
        for (const p of extremePoints(config)) {
            const r2 = distanceSquared(p, config);
            if (r2 > distance + 1e-9) {
                best = p;
                distance = r2;
            }
        }
        return {
            ...best,
            r: Math.sqrt(distance)
        };
    }



    const FINE = {
        line: 80,
        area: 40,
        volume: 20
    };

    function distribution(config, count = 10) {


        const view = config.shape === "sphere" ? {
            ...config,
            tilt: 90
        } : config;
        const points = sample({
            ...view,
            resolution: FINE[SHAPES[config.shape].kind]
        });
        const max = farthestPoint(config).r;
        const bins = Array.from({
            length: count
        }, (_, i) => ({
            from: max * i / count,
            to: max * (i + 1) / count,
            mass: 0,
            inertia: 0
        }));
        for (const p of points) {
            const bin = bins[Math.min(count - 1, max > 0 ? Math.floor(count * Math.sqrt(p.r2) / max) : 0)];
            bin.mass += p.dm;
            bin.inertia += p.contribution;
        }
        return bins;
    }

    function evaluate(input) {
        const config = normalize(input);
        const exact = analytic(config);
        const points = sample(config);
        const cumulative = [0];
        for (const p of points) cumulative.push(cumulative[cumulative.length - 1] + p.contribution);
        const numerical = cumulative[cumulative.length - 1];
        const bins = distribution(config);

        const build = [...points].sort((a, b) => a.order - b.order);
        return {
            config,
            exact,
            points,
            build,
            cumulative,
            numerical,
            bins,
            density: density(config)
        };
    }

    function motion(inertia, torque, time) {
        if (!Number.isFinite(inertia) || inertia <= 1e-12) return null;
        const alpha = torque / inertia;
        return {
            alpha,
            omega: alpha * time,
            angle: 0.5 * alpha * time * time,
            energy: 0.5 * inertia * (alpha * time) ** 2
        };
    }

    function rotate(point, config, angle) {
        const {
            n,
            point: a
        } = axis(config);
        const v = [point.x - a[0], point.y - a[1], point.z - a[2]];
        const dot = v[0] * n[0] + v[2] * n[2];
        const cross = [-n[2] * v[1], n[2] * v[0] - n[0] * v[2], n[0] * v[1]];
        const c = Math.cos(angle),
            s = Math.sin(angle);
        const rotated = v.map((value, i) => a[i] + value * c + cross[i] * s + n[i] * dot * (1 - c));
        return {
            x: rotated[0],
            y: rotated[1],
            z: rotated[2]
        };
    }

    const api = {
        SHAPES,
        DEFAULTS,
        normalize,
        axis,
        distanceSquared,
        principalMoments,
        analytic,
        density,
        sample,
        farthestPoint,
        distribution,
        evaluate,
        motion,
        rotate
    };
    /* The first scene: a ball on an arm, and next to it (below it on a narrow screen) how it compares
       with the starting ball. The picture zooms with the distance, so that a short arm is still large:
       the arm grows with the square root of r. */
    const PRIMER = Object.freeze({
        start: 0.5,
        min: 0.25,
        max: 1.2
    });

    function primerLayout(width, height) {
        const wide = width >= 560,
            side = wide ? Math.min(340, Math.max(232, width * 0.36)) : 0,
            below = wide ? 0 : 128,
            scene = {
                width: width - side,
                height: height - below
            };
        return {
            wide,
            scene,
            panel: wide ? {
                x: scene.width,
                y: 0,
                width: side,
                height
            } : {
                x: 0,
                y: scene.height,
                width,
                height: below
            },
            x: scene.width / 2,
            y: scene.height / 2,
            // The square never rises above the ball, but it can reach √2 arms to the side.
            reach: Math.min(scene.height / 2 - (wide ? 34 : 28), (scene.width / 2 - 12) / Math.SQRT2)
        };
    }

    const armLength = (r, reach) => reach * Math.sqrt(r / PRIMER.max);
    const armRadius = (length, reach) => PRIMER.max * (length / reach) ** 2;

    /* The square lies on the side of the arm (1 or -1) where its far corner is closer to the horizontal
       through the axis. It changes sides only if the other one is clearly better. */
    function squareSide(angle, current) {
        const lift = side => Math.abs(Math.sin(angle - side * Math.PI / 4));
        if (current) return lift(-current) < lift(current) - 0.25 ? -current : current;
        return lift(1) <= lift(-1) + 1e-9 ? 1 : -1;
    }

    /* Does a label of this size, centered on `at`, touch a round obstacle? */
    const touches = (at, size, circle) => Math.hypot(
        Math.max(0, Math.abs(circle.x - at.x) - size.width / 2),
        Math.max(0, Math.abs(circle.y - at.y) - size.height / 2)
    ) < circle.radius;

    /* Where the length and the mass stand: the length along the middle of the arm on its free side, the
       mass around the ball, as far as possible in the direction of the arm. Neither may touch a ball, the
       square, the other label or the edge of the picture. */
    function primerLabels({
        x,
        y,
        angle,
        side,
        arm,
        ball,
        grey,
        bounds
    }, lengthSize, massSize) {
        const cos = Math.cos(angle),
            sin = Math.sin(angle),
            free = {
                x: -side * sin,
                y: side * cos
            };
        const end = {
            x: x + arm * cos,
            y: y + arm * sin,
            radius: ball + 3
        };
        const greyBall = {
            ...grey,
            radius: 15
        };
        const inside = (at, size) => at.x - size.width / 2 >= 3 && at.x + size.width / 2 <= bounds.width - 3 &&
            at.y - size.height / 2 >= 3 && at.y + size.height / 2 <= bounds.height - 3;
        const spot = (tries, accept) => tries.find(accept) || tries[0];

        const lengths = [];
        for (let away = Math.abs(free.x) * lengthSize.width / 2 + Math.abs(free.y) * lengthSize.height / 2 + 5, i = 0; i < 24; i++, away += 3) {
            for (const along of [0.5, 0.35, 0.2]) lengths.push({
                x: x + along * arm * cos + away * free.x,
                y: y + along * arm * sin + away * free.y
            });
        }
        const length = spot(lengths, at => inside(at, lengthSize) && !touches(at, lengthSize, end) && !touches(at, lengthSize, greyBall));

        const masses = [7, 18, 30, 42].flatMap(gap => [0, 20, 40, 60, 80, 100, 120, -20, -40, -60, -80, -100].map(turn => {
            const direction = angle + side * turn * Math.PI / 180,
                dx = Math.cos(direction),
                dy = Math.sin(direction),
                away = ball + gap + Math.abs(dx) * massSize.width / 2 + Math.abs(dy) * massSize.height / 2;
            return {
                x: end.x + dx * away,
                y: end.y + dy * away
            };
        }));
        const inSquare = (px, py) => {
            const along = (px - x) * cos + (py - y) * sin,
                across = -((px - x) * free.x + (py - y) * free.y);
            return along > -3 && along < arm + 3 && across > -3 && across < arm + 3;
        };
        const onGreyArm = at => [0.25, 0.4, 0.55, 0.7, 0.85].some(k => touches(at, massSize, {
            x: x + k * (grey.x - x),
            y: y + k * (grey.y - y),
            radius: 3
        }));
        const mass = spot(masses, at => {
            const w = massSize.width / 2,
                h = massSize.height / 2;
            return inside(at, massSize) && !touches(at, massSize, greyBall) && !onGreyArm(at) &&
                ![-1, 0, 1].some(i => [-1, 1].some(j => inSquare(at.x + i * w, at.y + j * h))) &&
                (Math.abs(at.x - length.x) > w + lengthSize.width / 2 + 3 || Math.abs(at.y - length.y) > h + lengthSize.height / 2 + 1);
        });
        return {
            length,
            mass
        };
    }

    /* The scale of the comparison ends at the first of these multiples that shows everything. */
    const comparisonEnd = largest => [4, 8, 16, 24].find(end => end >= largest - 1e-9) || largest;

    Object.assign(api, {
        PRIMER,
        primerLayout,
        armLength,
        armRadius,
        squareSide,
        primerLabels,
        comparisonEnd
    });
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    root.InertiaModel = api;
})(typeof window !== "undefined" ? window : globalThis);