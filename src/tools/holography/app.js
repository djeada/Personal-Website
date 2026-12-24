(function() {
    "use strict";
    const UI = window.OpticsUI,
        core = window.OpticsModels.core,
        HG = window.OpticsModels.holography;
    const $ = (id) => document.getElementById(id);
    const TH = UI.CANVAS_PALETTE;
    const tint = UI.withAlpha;

    const FS = 12;
    const DEG = Math.PI / 180;
    const fmt = (v, d = 3) => (Number.isFinite(v) ? Number(v.toPrecision(d)).toString() : "—");
    const cpm = (f, d = 3) => (Number.isFinite(f) ? fmt(f * 1e-3, d) + " cycles/mm" : "—");
    const um = (m, d = 3) => (Number.isFinite(m) ? fmt(m * 1e6, d) + " µm" : "—");
    const degs = (r, d = 2) => (Number.isFinite(r) ? (r / DEG).toFixed(d) + "°" : "—");
    const setText = (id, t) => {
        const el = $(id);
        if (el) el.textContent = t;
    };


    const DEFAULTS = Object.freeze({
        obj: "letters",
        phi: 1.5,
        nao: 0.012,
        z: 12,
        lam: 633,
        geo: "offaxis",
        th: 2.6,
        az: "0",
        beta: 0.6,
        px: 5,
        N: "256",
        ff: 1,
        bits: "0",
        meth: "filter",
        rw: 1,
        pse: 0,
        zr: 1,
        view: "amp",
        gsp: "fresnel",
        gss: "flat",
        gsn: 150,
        hview: "holo",
        zoom: "1"
    });
    const PRESETS = {
        offaxis: {
            v: {},
            note: "Off-axis reference at θ = 2.61°. Expect three separate discs in the spectrum (DC, +1, −1) and a Fourier-filtered reconstruction with ρ ≈ 0.999. The unfiltered reconstruction (method table) gets only ρ ≈ 0.39."
        },
        gabor: {
            v: {
                geo: "inline",
                meth: "direct"
            },
            note: "In-line (Gabor): every order sits at DC. Expect “HOLO” surrounded by a ringing halo, the twin image defocused by 2z, and ρ ≈ 0.77. A spatial filter cannot help."
        },
        twinFocus: {
            v: {
                geo: "inline",
                meth: "direct",
                zr: -1
            },
            note: "Back-propagate to z_r = −z. Now the conjugate (twin) wave is in focus and the true image is blurred by 2z. The twin is a real image on the other side of the hologram."
        },
        ps4: {
            v: {
                geo: "inline",
                meth: "ps4"
            },
            note: "Four in-line exposures with the reference phase stepped by π/2. DC and twin cancel exactly: ρ = 1.0000 on the ideal sensor (exact to machine precision with point sampling)."
        },
        psError: {
            v: {
                geo: "inline",
                meth: "ps4",
                pse: 10,
                bits: "8"
            },
            note: "A 10° error per phase step and an 8-bit sensor. A weak residual twin returns and ρ drops to ≈ 0.996. Set ε = 0 and bit depth ‘Ideal’ to recover 1.0000."
        },
        tooSmall: {
            v: {
                th: 1.2
            },
            note: "θ = 1.19°: the carrier |f_c| = 32.8 cycles/mm is below 3B = 56.9 cycles/mm, so the +1 disc overlaps the |O|² halo. A warning appears and ρ falls to ≈ 0.91."
        },
        aliased: {
            v: {
                th: 6,
                zoom: "8"
            },
            note: "θ = 5.99° > θ_max = 3.63°: the fringe period is 1.21 px and the carrier aliases to −35 cycles/mm, onto the DC halo. Expect overlap warnings and ρ ≈ 0.58. Compare θ = 5.0°, which aliases to a clean spot (ρ ≈ 0.99)."
        },
        diagonal: {
            v: {
                nao: 0.02,
                az: "45",
                th: 3.48
            },
            note: "NA_o = 0.02 (B = 31.6 cycles/mm) cannot be separated along x because 3B > f_N − B. Along the diagonal the orders just fit: ρ ≈ 0.998. Switch the carrier direction to ‘Along x’ to see them collide."
        },
        intensity: {
            v: {
                obj: "phase",
                meth: "intensity"
            },
            note: "Phase object recorded WITHOUT a reference. Back-propagating √I with zero phase gives ρ ≈ 0.70 because the camera recorded intensity, not amplitude. The hologram of the same object (method table, first row) gives ρ ≈ 1.000."
        },
        bits: {
            v: {
                bits: "2",
                zoom: "8"
            },
            note: "2-bit sensor (4 grey levels). The coarse fringes still encode the carrier and the reconstruction stays recognisable, ρ ≈ 0.82. With 8 bits ρ is back above 0.99."
        },
        gs: {
            v: {
                obj: "phase",
                meth: "gs",
                z: 17,
                gsp: "fresnel",
                gss: "flat"
            },
            note: "Gerchberg–Saxton from one defocused intensity (z = 17 mm) plus the known object amplitude. E_M decreases monotonically to ≈ 0.02 and the true error to ≈ 0.3 after 150 iterations: the phase features appear, but not perfectly. A random start stalls near E_M ≈ 0.2."
        },
        gsFourier: {
            v: {
                obj: "points",
                meth: "gs",
                gsp: "fourier",
                gss: "random"
            },
            note: "Fourier-plane GS for the point scatterers with known amplitude |o|, from a random phase. It converges: E_M and the true error both fall below 10⁻² within about 100 iterations."
        }
    };

    const ctl = UI.bindControls({
        obj: "#objSelect",
        phi: "#phiSlider",
        nao: "#naoSlider",
        z: "#zSlider",
        lam: "#lamSlider",
        geo: "radio:geo",
        th: "#thSlider",
        az: "#azSelect",
        beta: "#betaSlider",
        px: "#pxSlider",
        N: "#nSelect",
        ff: "#ffSlider",
        bits: "#bitsSelect",
        meth: "#methSelect",
        rw: "#rwSlider",
        pse: "#pseSlider",
        zr: "#zrSlider",
        view: "#viewSelect",
        gsp: "#gspSelect",
        gss: "#gssSelect",
        gsn: "#gsnSlider",
        hview: "#hviewSelect",
        zoom: "#zoomSelect"
    }, () => {
        url.update();
        schedule();
    });
    const sliderOpts = {
        phiSlider: {
            unit: "rad"
        },
        naoSlider: {
            unit: ""
        },
        zSlider: {
            unit: "mm"
        },
        lamSlider: {
            unit: "nm"
        },
        thSlider: {
            unit: "°"
        },
        betaSlider: {
            unit: "log₁₀β"
        },
        pxSlider: {
            unit: "µm"
        },
        ffSlider: {
            unit: ""
        },
        rwSlider: {
            unit: "× B"
        },
        pseSlider: {
            unit: "°"
        },
        zrSlider: {
            unit: "× z"
        },
        gsnSlider: {
            unit: ""
        }
    };
    UI.enhanceAllSliders(document.querySelector(".options-sidebar"), sliderOpts);
    const url = UI.urlState({
        get: ctl.get,
        set: ctl.set
    });

    function toParams(s) {
        const z = s.z * 1e-3;
        return {
            N: Number(s.N) || 256,
            dx: s.px * 1e-6,
            lambda: s.lam * 1e-9,
            z,
            object: HG.OBJECTS.includes(s.obj) ? s.obj : "letters",
            NAo: s.nao,
            phi: s.phi,
            geometry: s.geo === "inline" ? "inline" : "offaxis",
            theta: s.th * DEG,
            azimuth: Number(s.az) * DEG,
            beta: Math.pow(10, s.beta),
            fill: s.ff,
            bits: Number(s.bits) || 0,
            method: HG.METHODS.includes(s.meth) ? s.meth : "filter",
            rw: s.rw,
            zr: s.zr * z,
            psError: s.pse * DEG,
            gsPlane: s.gsp === "fourier" ? "fourier" : "fresnel",
            gsStart: s.gss === "random" ? "random" : "flat"
        };
    }


    let res = null,
        prep = null,
        lastMs = 0;
    let gs = null,
        gsKey = "";
    let cutRow = -1;
    let pending = 0;

    let moving = false,
        settle = 0;

    let live = null,
        focusZr = NaN;

    document.querySelector(".options-sidebar").addEventListener("input", (e) => {
        if (e.target.type !== "range") return;
        moving = true;
        clearTimeout(settle);
        settle = setTimeout(() => {
            moving = false;
            refresh();
        }, 160);
    }, true);


    function schedule() {
        leaveFocus();
        refresh();
    }

    function refresh() {
        if (pending) return;
        if (!moving) setText("computeStatus", "Computing…");
        pending = requestAnimationFrame(() => {
            pending = 0;
            if (moving && res) {
                const p = toParams(ctl.get());
                const what = quickCompute(p);
                if (what) {
                    updateText(ctl.get(), p);
                    for (const k of what) cv[k].redraw();
                    return;
                }
            }
            compute();
            drawAll();
        });
    }


    let specs = null;

    function halfBand(re, im, N) {
        const M = N / 2,
            out = {
                re: new Float64Array(M * M),
                im: new Float64Array(M * M)
            };
        for (let y = 0; y < M; y++)
            for (let x = 0; x < M; x++) {
                const k = (y < M / 2 ? y : y + M) * N + (x < M / 2 ? x : x + M);
                out.re[y * M + x] = re[k];
                out.im[y * M + x] = im[k];
            }
        return out;
    }
    const energy = (u) => {
        let e = 0;
        for (let k = 0; k < u.re.length; k++) e += u.re[k] * u.re[k] + u.im[k] * u.im[k];
        return e;
    };

    function makeSpecs(sensor, truth, N) {
        const eS = energy(sensor),
            eT = energy(truth);
        const s = halfBand(sensor.re, sensor.im, N),
            t = halfBand(truth.re, truth.im, N);
        const fits = energy(s) > 0.995 * eS && energy(t) > 0.995 * eT;
        return {
            of: res,
            M: fits ? N / 2 : N,
            N,
            sensor: fits ? s : sensor,
            truth: fits ? t : truth,
            corr: HG.correlation(sensor, truth)
        };
    }

    function specsOfRes() {
        if (specs && specs.of === res) return specs;
        const N = res.grid.N;
        const f = (u) => {
            const v = {
                re: Float64Array.from(u.re),
                im: Float64Array.from(u.im)
            };
            core.fft2(v.re, v.im, N, N, false);
            return v;
        };
        specs = makeSpecs(f(res.recon.sensor), f(res.recon.truth), N);
        return specs;
    }

    function refocus(zr, withTruth) {
        const sp = specsOfRes(),
            M = sp.M,
            df = res.grid.df,
            il2 = 1 / (res.params.lambda * res.params.lambda),
            gain = (M * M) / (sp.N * sp.N);
        const run = (src) => {
            const u = {
                re: new Float64Array(M * M),
                im: new Float64Array(M * M)
            };
            for (let y = 0; y < M; y++) {
                const fy = (y < M / 2 ? y : y - M) * df;
                for (let x = 0; x < M; x++) {
                    const k = y * M + x,
                        fx = (x < M / 2 ? x : x - M) * df,
                        a = src.re[k],
                        b = src.im[k],
                        g = il2 - fx * fx - fy * fy;
                    if ((a === 0 && b === 0) || g < 0) continue;
                    const ph = -2 * Math.PI * Math.sqrt(g) * zr,
                        c = Math.cos(ph) * gain,
                        s = Math.sin(ph) * gain;
                    u.re[k] = a * c - b * s;
                    u.im[k] = a * s + b * c;
                }
            }
            core.fft2(u.re, u.im, M, M, true);
            return u;
        };
        return {
            n: M,
            dx: res.grid.L / M,
            zr,
            u: HG.dephase(run(sp.sensor), sp.corr.phase),
            truth: withTruth ? run(sp.truth) : null,
            rho: sp.corr.rho
        };
    }


    function quickCompute(p) {
        const old = res.params;
        if (!res.recon || p.method !== old.method || ["N", "fill", "bits", "gsPlane", "gsStart"].some((k) => p[k] !== old[k])) return null;
        const sameObject = ["dx", "lambda", "z", "object", "NAo", "phi"].every((k) => p[k] === old[k]);
        const same = sameObject && ["geometry", "theta", "azimuth", "beta", "rw", "psError"].every((k) => p[k] === old[k]);
        if (!same) {
            if ((p.method !== "filter" && p.method !== "direct") || p.psError !== old.psError) return null;
            if (!sameObject) {
                if (ctl.get().hview === "obj") return null;
                prep = HG.prepare(p);
            }
            const {
                grid,
                O,
                spectra
            } = prep, N = grid.N;
            const A = Math.sqrt(p.beta * prep.meanI);
            const car = HG.carrier(grid, p.lambda, p.geometry === "inline" ? 0 : p.theta, p.geometry === "inline" ? 0 : p.azimuth);
            const ref = {
                A,
                psi: 0,
                c: car.c
            };
            const H0 = HG.record(O, grid, ref, {
                fill: p.fill,
                spectra
            });
            let Hs = 0;
            for (let i = 0; i < H0.length; i++) Hs = Math.max(Hs, H0[i]);
            const H = HG.quantize(H0, p.bits, Hs);
            const F = {
                re: Float64Array.from(H),
                im: new Float64Array(N * N)
            };
            core.fft2(F.re, F.im, N, N, false);
            const rw = p.rw * prep.obj.B,
                win = p.method === "filter" ? rw * rw : Infinity,
                f = grid.f;
            const mag = new Float64Array(N * N),
                sensor = {
                    re: new Float64Array(N * N),
                    im: new Float64Array(N * N)
                },
                truth = win < Infinity ? {
                    re: new Float64Array(N * N),
                    im: new Float64Array(N * N)
                } : spectra.Oh;
            const cx = ((car.c[0] % N) + N) % N,
                cy = ((car.c[1] % N) + N) % N;
            for (let k = 0; k < N * N; k++) mag[k] = Math.hypot(F.re[k], F.im[k]);
            F.re[0] -= A * A * N * N;
            for (let y = 0; y < N; y++)
                for (let x = 0; x < N; x++) {
                    if (f[x] * f[x] + f[y] * f[y] > win) continue;
                    const k = y * N + x,
                        j = ((y + cy) % N) * N + (x + cx) % N;
                    sensor.re[k] = F.re[j] / A;
                    sensor.im[k] = F.im[j] / A;
                    if (win < Infinity) {
                        truth.re[k] = spectra.Oh.re[k];
                        truth.im[k] = spectra.Oh.im[k];
                    }
                }
            res = Object.assign({}, res, {
                prep,
                grid,
                O,
                obj: prep.obj,
                meanI: prep.meanI,
                B: prep.obj.B,
                A,
                ref,
                car,
                layout: HG.orderLayout(grid, p.lambda, car, prep.obj.B),
                rw,
                H,
                Hs,
                spectrum: core.fftshift2(mag, N, N)
            });
            specs = makeSpecs(sensor, truth, N);
        } else {
            specsOfRes();
            res = Object.assign({}, res);
            specs.of = res;
        }
        res.params = Object.assign({}, old, p);
        live = refocus(p.zr, true);
        res.recon = Object.assign({}, res.recon, {
            corr: specs.corr
        });
        return same ? ["rec", "cut"] : (sameObject ? [] : ["obj"]).concat("holo", "spec", "rec", "cut", "sweep");
    }



    let focusT = 0;


    function focusPath() {
        const p = [
            [0, 0],
            [3, 1],
            [4.4, 1],
            [6, 1.5],
            [6.3, 1.5],
            [7.9, 1],
            [9.3, 1],
            [12.3, 0]
        ];
        return res.params.method === "direct" && res.layout.inline ? p.concat([
            [15.3, -1],
            [16.7, -1],
            [18.3, -1.5],
            [18.6, -1.5],
            [23.6, 0]
        ]) : p;
    }

    function focusAt(t) {
        const p = focusPath(),
            T = t % p[p.length - 1][0];
        const i = p.findIndex((q) => q[0] > T);
        const [t0, a] = p[i - 1], [t1, b] = p[i];
        const x = (T - t0) / (t1 - t0);
        return (a + (b - a) * x * x * (3 - 2 * x)) * res.params.z;
    }

    function showFocus() {
        focusZr = focusAt(focusT);
        live = refocus(focusZr, false);
        setText("recBadge", "moving focus");
        cv.rec.redraw();
    }


    function leaveFocus() {
        focusLoop.stop();
        if (!Number.isFinite(focusZr)) return false;
        focusZr = NaN;
        live = null;
        return true;
    }
    const focusLoop = UI.createLoop((dt) => {
        if (!res || !res.recon) return;
        focusT += dt;
        showFocus();
    }, {
        onChange: () => paintPlay()
    });
    const isGS = () => ctl.get().meth === "gs";

    function paintPlay() {
        const on = isGS() ? loop.isRunning() : focusLoop.isRunning();
        $("playBtn").textContent = on ? "Pause" : "Start";
        $("playBtn").setAttribute("aria-pressed", String(on));
        $("focusBackBtn").disabled = isGS();
    }
    $("playBtn").addEventListener("click", () => {
        if (isGS()) $("gsRun").click();
        else focusLoop.toggle();
    });
    $("focusStepBtn").addEventListener("click", () => {
        if (isGS()) return $("gsStep").click();
        if (!res || !res.recon) return;
        focusLoop.stop();
        focusT += 0.25;
        showFocus();
    });
    $("focusBackBtn").addEventListener("click", () => {
        if (!leaveFocus()) return;
        updateStatsRho();
        cv.rec.redraw();
    });

    function compute() {
        const s = ctl.get(),
            p = toParams(s);
        const t0 = performance.now(),
            old = res;
        try {

            res = HG.simulate(p, prep, moving && old ? {
                table: false,
                sweep: false
            } : {});
            if (!res.table) res.table = old.table;
            if (!res.sweep) res.sweep = old.sweep;
        } catch (err) {
            setText("computeStatus", "Error: " + (err && err.message || err));
            return;
        }
        live = null;
        prep = res.prep;
        lastMs = performance.now() - t0;
        if (cutRow < 0 || cutRow >= p.N) cutRow = p.N / 2;
        const key = [prep.key, p.fill, p.bits, p.gsPlane, p.gsStart].join("|");
        if (key !== gsKey) {
            gsKey = key;
            resetGS(p);
        }
        updateText(s, p);
        paintPlay();
        if (!moving) setText("computeStatus", "Computed in " + Math.round(lastMs) + " ms on a " + p.N + " × " + p.N + " sensor.");
    }


    function resetGS(p) {
        const was = loop.isRunning();
        loop.stop();
        gs = HG.gsFromParams(p || toParams(ctl.get()), prep).state;
        updateGSText();
        if (was && p && p.method === "gs") loop.start();
    }

    let gsDue = 0;
    const loop = UI.createLoop((dt) => {
        if (!gs) return;
        const target = ctl.get().gsn;
        gsDue = Math.min(3, gsDue + dt * 25);
        if (gsDue < 1) return;
        const t0 = performance.now();
        while (gsDue >= 1 && gs.iter < target && performance.now() - t0 < 14) {
            HG.gsStep(gs, 1, prep.obj);
            gsDue--;
        }
        if (gs.iter >= target) loop.stop();
        gsChanged();
    }, {
        onChange: (running) => {
            $("gsRun").textContent = running ? "Pause" : "Run";
            paintPlay();
            updateGSText();
        }
    });

    function gsChanged() {
        cv.gs.redraw();
        if (res && res.params.method === "gs") {
            cv.rec.redraw();
            cv.cut.redraw();
            updateStatsRho();
            fillTable();
        }
        updateGSText();
    }

    function gsTruthRho() {
        return gs && gs.truthErr.length ? Math.sqrt(Math.max(0, 1 - Math.pow(gs.truthErr[gs.truthErr.length - 1], 2))) : NaN;
    }

    function updateGSText() {
        if (!gs) return;
        const n = gs.iter,
            eM = gs.errMeas[n - 1],
            eT = gs.truthErr[n - 1];
        setText("gsBadge", n + " iteration" + (n === 1 ? "" : "s"));
        setText("gsStatus", n ?
            "Iteration " + n + ": E_M = " + fmt(eM, 3) + ", true error √(1 − ρ²) = " + fmt(eT, 3) + (loop.isRunning() ? " (running)" : "") + "." :
            "Ready: " + (gs.plane === "fourier" ? "Fourier-plane" : "sensor-plane (Fresnel)") + " intensity plus the object amplitude |o|. Press Run or Step.");
        if (descs.gs) descs.gs.update("Gerchberg–Saxton after " + n + " iterations: measurement-plane error " + fmt(eM, 3) + ", true error " + fmt(eT, 3) + ".");
    }
    $("gsRun").addEventListener("click", () => {
        if (loop.isRunning()) {
            loop.stop();
            return;
        }
        if (ctl.get().meth !== "gs") ctl.set({
            meth: "gs"
        });
        if (gs && gs.iter >= ctl.get().gsn) resetGS();
        loop.start();
    });
    $("gsStep").addEventListener("click", () => {
        loop.stop();
        if (gs) {
            HG.gsStep(gs, 1, prep.obj);
            gsChanged();
        }
    });
    $("gsReset").addEventListener("click", () => {
        loop.stop();
        resetGS();
        gsChanged();
    });


    const cv = {},
        maps = {};
    let descs = {};

    function setup(id, key, aspect, draw, minHeight = 240) {
        cv[key] = UI.setupCanvas($(id), {
            aspect,
            minHeight,
            maxHeight: 560,
            draw
        });
    }

    function drawAll() {
        for (const k in cv) cv[k].redraw();
    }


    function drawMap(ctx, w, h, o) {
        const l = FS * 4.2,
            rr = 74,
            t = 24,
            b = FS * 3.4;
        const size = Math.max(60, Math.min(w - l - rr, h - t - b));
        const x0 = Math.max(0, (w - (l + size + rr)) / 2);
        const map = UI.plot(ctx, {
            x: x0,
            y: 0,
            w: l + size + rr,
            h: t + size + b
        }, {
            x: {
                min: o.ext[0],
                max: o.ext[1],
                label: o.xlabel,
                unit: o.unit
            },
            y: {
                min: o.ext[0],
                max: o.ext[1],
                label: o.ylabel,
                unit: o.unit
            },
            series: [],
            legend: false,
            margin: {
                l,
                r: rr,
                t,
                b
            }
        });
        const P = map.plot;
        ctx.fillStyle = TH.panel;
        ctx.fillRect(P.x, P.y, P.w, P.h);
        const norm = UI.imageFromArray(ctx, o.data, o.n, o.n, P, o.cmap, Object.assign({
            smooth: false
        }, o.norm || {}));
        ctx.strokeStyle = TH.axis;
        ctx.lineWidth = 1;
        ctx.strokeRect(P.x + 0.5, P.y + 0.5, P.w - 1, P.h - 1);
        if (o.overlay) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(P.x, P.y, P.w, P.h);
            ctx.clip();
            o.overlay(ctx, map);
            ctx.restore();
        }
        const cb = {
            x: P.x + P.w + 10,
            y: P.y,
            w: 12,
            h: P.h
        };
        UI.drawColorbar(ctx, cb, o.cmap, Object.assign({
            min: norm.min,
            max: norm.max,
            log: norm.log
        }, o.cb || {}));
        if (o.cbLabel) {
            ctx.font = FS + "px " + TH.font;
            ctx.fillStyle = TH.text;
            ctx.textAlign = "right";
            ctx.textBaseline = "top";
            ctx.fillText(o.cbLabel, Math.min(w - 2, cb.x + 64), 4);
        }
        return map;
    }

    function tag(ctx, text, x, y, color, align = "left") {
        ctx.font = FS + "px " + TH.font;
        const tw = ctx.measureText(text).width;
        const x0 = align === "right" ? x - tw : align === "center" ? x - tw / 2 : x;
        ctx.fillStyle = tint(TH.background, 0.8);
        ctx.fillRect(x0 - 3, y - 2, tw + 6, FS + 5);
        ctx.fillStyle = color || TH.text;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(text, x0, y);
    }
    const spatialExt = (N, dx, off = 0, n = N) => [((off - N / 2) - 0.5) * dx * 1e3, ((off + n - 1 - N / 2) + 0.5) * dx * 1e3];

    function ampPhase(u, n, mode, maskRel = 0.05) {
        const out = new Float64Array(n * n);
        let mx = 0;
        for (let k = 0; k < n * n; k++) mx = Math.max(mx, Math.hypot(u.re[k], u.im[k]));
        for (let k = 0; k < n * n; k++) {
            const a = Math.hypot(u.re[k], u.im[k]);
            out[k] = mode === "phase" ? (a > maskRel * mx ? Math.atan2(u.im[k], u.re[k]) : NaN) : a;
        }
        return {
            data: out,
            max: mx
        };
    }

    function truthScale() {
        let mx = 0;
        const o = prep.obj;
        for (let k = 0; k < o.re.length; k++) mx = Math.max(mx, Math.hypot(o.re[k], o.im[k]));
        return mx;
    }

    function mapOpts(mode, amax) {
        return mode === "phase" ? {
            cmap: "twilight",
            norm: {
                min: -Math.PI,
                max: Math.PI
            },
            cb: {
                ticks: [-Math.PI, 0, Math.PI],
                format: (v) => (v === 0 ? "0" : (v > 0 ? "π" : "−π"))
            },
            cbLabel: "arg u (rad)"
        } : {
            cmap: "viridis",
            norm: {
                min: 0,
                max: amax
            },
            cbLabel: "|u| (illum.)"
        };
    }

    function cutOverlay(ctx, map) {
        const y = (cutRow - res.grid.N / 2) * res.grid.dx * 1e3;
        const py = map.yToPx(y);
        ctx.strokeStyle = TH.marker;
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(map.plot.x, py);
        ctx.lineTo(map.plot.x + map.plot.w, py);
        ctx.stroke();
        ctx.setLineDash([]);
    }


    function currentRecon() {
        if (!res) return null;
        if (res.params.method === "gs") {
            if (!gs) return null;
            const c = HG.correlation(gs.g, prep.obj);
            return {
                n: res.grid.N,
                dx: res.grid.dx,
                u: HG.dephase(gs.g, c.phase),
                truth: prep.obj,
                rho: gs.iter ? c.rho : NaN,
                label: "GS estimate, object plane"
            };
        }
        if (live && live.truth) return live;
        return {
            n: res.grid.N,
            dx: res.grid.dx,
            zr: res.params.zr,
            u: res.recon.object,
            truth: res.recon.truthObject,
            rho: res.recon.corr.rho,
            label: "z_r = " + fmt(res.params.zr * 1e3, 3) + " mm"
        };
    }


    function drawObject(ctx, w, h) {
        if (!res) return;
        const g = res.grid,
            mode = ctl.get().view;
        const ap = ampPhase(prep.obj, g.N, mode);
        maps.obj = drawMap(ctx, w, h, Object.assign({
            data: ap.data,
            n: g.N,
            ext: spatialExt(g.N, g.dx),
            xlabel: "x",
            ylabel: "y",
            unit: "mm",
            overlay: cutOverlay
        }, mapOpts(mode, truthScale())));
    }

    function drawHolo(ctx, w, h) {
        if (!res) return;
        const g = res.grid,
            s = ctl.get(),
            N = g.N;
        const zoom = Math.max(1, Math.min(N / 8, Number(s.zoom) || 1)),
            n = N / zoom,
            off = N / 2 - n / 2;
        const src = s.hview === "obj" ? res.Iobj : res.H;
        const bits = res.params.bits;
        let scale = 1,
            label = s.hview === "obj" ? "|O|² (I_illum)" : "H (I_illum)";
        if (bits > 0) {
            let mx = 0;
            for (let i = 0; i < src.length; i++) mx = Math.max(mx, src[i]);
            scale = (Math.pow(2, bits) - 1) / (mx || 1);
            label = "ADU (" + bits + "-bit)";
        }
        const data = new Float64Array(n * n);
        let mn = Infinity,
            mx = -Infinity;
        for (let y = 0; y < n; y++)
            for (let x = 0; x < n; x++) {
                const v = src[(y + off) * N + x + off] * scale;
                data[y * n + x] = v;
                if (v < mn) mn = v;
                if (v > mx) mx = v;
            }
        const ext = spatialExt(N, g.dx, off, n);
        maps.holo = drawMap(ctx, w, h, {
            data,
            n,
            ext,
            xlabel: "x",
            ylabel: "y",
            unit: "mm",
            cmap: "inferno",
            norm: {
                min: Math.min(0, mn),
                max: mx > 0 ? mx : 1
            },
            cbLabel: label,
            overlay: (c, map) => {
                if (zoom >= 8) tag(c, n + " × " + n + " pixels shown", map.plot.x + 6, map.plot.y + 6, TH.textMuted);
            }
        });
    }

    function drawSpectrum(ctx, w, h) {
        if (!res) return;
        const g = res.grid,
            N = g.N,
            L = res.layout,
            B = res.B;
        let mx = 0;
        for (let i = 0; i < res.spectrum.length; i++) mx = Math.max(mx, res.spectrum[i]);
        const df = g.df * 1e-3,
            ext = [(-N / 2 - 0.5) * df, (N / 2 - 0.5) * df],
            period = N * df;
        const specN = res.spectrum.map((v) => v / (mx || 1));
        maps.spec = drawMap(ctx, w, h, {
            data: specN,
            n: N,
            ext,
            xlabel: "f_x",
            ylabel: "f_y",
            unit: "cycles/mm",
            cmap: "inferno",
            norm: {
                log: true,
                min: 1e-6,
                max: 1
            },
            cbLabel: "|Ĥ|/max",
            overlay: (c, map) => {
                const circ = (fx, fy, r, color, dash, label, labelBelow) => {
                    for (const kx of [-1, 0, 1])
                        for (const ky of [-1, 0, 1]) {
                            const cx = fx * 1e-3 + kx * period,
                                cy = fy * 1e-3 + ky * period;
                            const p = map.toPx(cx, cy),
                                rp = Math.abs(map.xToPx(r * 1e-3) - map.xToPx(0));
                            c.strokeStyle = color;
                            c.lineWidth = 1.8;
                            c.setLineDash(dash);
                            c.beginPath();
                            c.arc(p.x, p.y, rp, 0, 2 * Math.PI);
                            c.stroke();
                            c.setLineDash([]);
                            if (kx === 0 && ky === 0 && label) tag(c, label, p.x, labelBelow ? p.y + rp + 3 : p.y - rp - FS - 5, color, "center");
                        }
                };
                circ(0, 0, 2 * B, TH.textMuted, [5, 4], "DC (2B)", true);
                circ(L.minus[0], L.minus[1], B, TH.series[2], [], L.inline ? "" : "−1 twin", false);
                circ(L.plus[0], L.plus[1], B, TH.series[0], [], L.inline ? "±1 at DC" : "+1 (O)", false);
                if (res.params.method === "filter") circ(L.plus[0], L.plus[1], res.rw, TH.series[1], [3, 3], "", false);
            }
        });
    }

    function drawRecon(ctx, w, h) {
        const r = Number.isFinite(focusZr) && live ? live : currentRecon();
        if (!r) return;
        const mode = ctl.get().view;
        const ap = ampPhase(r.u, r.n, mode);
        maps.rec = drawMap(ctx, w, h, Object.assign({
            data: ap.data,
            n: r.n,
            ext: spatialExt(r.n, r.dx),
            xlabel: "x",
            ylabel: "y",
            unit: "mm",
            overlay: (c, map) => {
                if (!Number.isFinite(focusZr)) cutOverlay(c, map);
                if (Number.isFinite(r.zr)) distanceScale(c, map, r.zr);
                else if (gs) tag(c, "round " + gs.iter, map.plot.x + 6, map.plot.y + 6);
            }
        }, mapOpts(mode, truthScale())));
    }


    function distanceScale(c, map, zr) {
        const P = map.plot,
            z = res.params.z,
            twin = zr < 0 || (res.params.method === "direct" && res.layout.inline);
        const lo = twin ? -1.5 * z : 0,
            hi = 1.5 * z;
        const x0 = P.x + 26,
            x1 = P.x + P.w - 18,
            y = P.y + P.h - 14;
        const X = (v) => x0 + (x1 - x0) * (v - lo) / (hi - lo);
        c.fillStyle = tint(TH.background, 0.8);
        c.fillRect(P.x, P.y + P.h - 40, P.w, 40);
        c.strokeStyle = TH.textMuted;
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(x0, y);
        c.lineTo(x1, y);
        c.font = FS + "px " + TH.font;
        c.fillStyle = TH.textMuted;
        c.textAlign = "center";
        c.textBaseline = "alphabetic";
        for (const [v, name] of [
                [0, "camera"],
                [z, "object"]
            ].concat(twin ? [
                [-z, "twin"]
            ] : [])) {
            c.moveTo(X(v), y - 5);
            c.lineTo(X(v), y + 5);
            c.fillText(name, X(v), y - 11);
        }
        c.stroke();
        c.fillStyle = TH.marker;
        c.fillRect(X(Math.max(lo, Math.min(hi, zr))) - 4, y - 4, 8, 8);
        tag(c, "focus at " + (zr * 1e3).toFixed(1).replace("-", "−") + " mm", P.x + 6, P.y + 6);
    }

    function cutData() {
        const r = currentRecon();
        if (!r) return null;
        const N = r.n,
            mode = ctl.get().view,
            row = Math.min(N - 1, Math.round(cutRow * N / res.grid.N));
        const xs = [],
            ys = [],
            yt = [];
        for (let i = 0; i < N; i++) {
            const k = row * N + i;
            xs.push((i - N / 2) * r.dx * 1e3);
            if (mode === "phase") {
                const a = Math.hypot(r.u.re[k], r.u.im[k]),
                    at = Math.hypot(r.truth.re[k], r.truth.im[k]);
                ys.push(a > 1e-3 ? Math.atan2(r.u.im[k], r.u.re[k]) : NaN);
                yt.push(at > 1e-3 ? Math.atan2(r.truth.im[k], r.truth.re[k]) : NaN);
            } else {
                ys.push(Math.hypot(r.u.re[k], r.u.im[k]));
                yt.push(Math.hypot(r.truth.re[k], r.truth.im[k]));
            }
        }
        return {
            xs,
            ys,
            yt,
            mode,
            y: (row - N / 2) * r.dx
        };
    }

    function drawCut(ctx, w, h) {
        const c = cutData();
        if (!c) return;
        const phase = c.mode === "phase";
        maps.cut = UI.plot(ctx, {
            x: 0,
            y: 0,
            w,
            h
        }, {
            x: {
                min: c.xs[0],
                max: c.xs[c.xs.length - 1],
                label: "x",
                unit: "mm"
            },
            y: phase ? {
                min: -Math.PI - 0.2,
                max: Math.PI + 0.2,
                label: "arg u",
                unit: "rad"
            } : {
                min: 0,
                label: "|u|",
                unit: "illum. amplitude"
            },
            series: [{
                xs: c.xs,
                ys: c.ys,
                label: "reconstruction",
                color: TH.series[0]
            }, {
                xs: c.xs,
                ys: c.yt,
                label: "ground truth",
                color: TH.series[1],
                dash: [7, 4]
            }]
        });
    }

    function drawSweep(ctx, w, h) {
        if (!res || !res.sweep) return;
        const L = res.layout,
            xs = res.sweep.thetas.map((t) => t / DEG);
        const markers = [];
        if (Number.isFinite(L.thetaSep)) markers.push({
            x: L.thetaSep / DEG,
            label: "3B",
            color: TH.textMuted,
            dash: [4, 4]
        });
        if (Number.isFinite(L.thetaClean) && L.thetaClean > 0) markers.push({
            x: L.thetaClean / DEG,
            label: "f_N − B",
            color: TH.series[4],
            dash: [4, 4]
        });
        if (Number.isFinite(L.thetaNyquist)) markers.push({
            x: L.thetaNyquist / DEG,
            label: "θ_max",
            color: TH.warning,
            dash: [2, 3]
        });
        const cursor = res.params.geometry === "offaxis" ? {
            x: res.car.theta / DEG,
            label: "θ = " + degs(res.car.theta)
        } : null;
        maps.sweep = UI.plot(ctx, {
            x: 0,
            y: 0,
            w,
            h
        }, {
            x: {
                min: 0,
                max: xs[xs.length - 1],
                label: "reference tilt θ",
                unit: "°"
            },
            y: {
                min: 0,
                max: 1.05,
                label: "ρ"
            },
            series: [{
                xs,
                ys: res.sweep.rho,
                label: "filtered +1 order",
                color: TH.series[0]
            }],
            markers,
            cursor,
            legend: false
        });
    }

    function drawGS(ctx, w, h) {
        if (!gs) return;
        const n = Math.max(gs.iter, 1),
            target = Math.max(ctl.get().gsn, n);
        const it = Array.from({
            length: gs.iter
        }, (_, i) => i + 1);
        let lo = 1;
        for (const v of gs.errMeas)
            if (v > 0) lo = Math.min(lo, v);
        for (const v of gs.truthErr)
            if (v > 0) lo = Math.min(lo, v);
        const ymin = Math.pow(10, Math.floor(Math.log10(Math.max(lo, 1e-8)) - 0.2));
        maps.gs = UI.plot(ctx, {
            x: 0,
            y: 0,
            w,
            h
        }, {
            x: {
                min: 0,
                max: target,
                label: "iteration"
            },
            y: {
                min: ymin,
                max: 3,
                log: true,
                label: "error"
            },
            series: [{
                    xs: it,
                    ys: gs.errMeas,
                    label: "E_M (measured plane)",
                    color: TH.series[0]
                },
                {
                    xs: it,
                    ys: gs.truthErr,
                    label: "true error",
                    color: TH.series[2],
                    dash: [7, 4]
                }
            ]
        });
        if (!gs.iter) {
            ctx.font = FS + "px " + TH.font;
            ctx.fillStyle = TH.textMuted;
            ctx.textAlign = "center";
            ctx.fillText("Press Run or Step under “Phase retrieval (GS)”", w / 2, h / 2);
        }
    }


    const readoutEl = $("readouts");

    function updateStatsRho() {
        const r = currentRecon();
        setText("statRho", r && Number.isFinite(r.rho) ? r.rho.toFixed(4) : "—");
        if (r) setText("recBadge", ({
            filter: "filtered +1",
            direct: "all orders",
            ps4: "4-step PS",
            intensity: "√I, no phase",
            gs: "GS"
        })[res.params.method] + " · ρ = " + (Number.isFinite(r.rho) ? r.rho.toFixed(3) : "—"));
    }

    function fillTable() {
        if (!res) return;
        const tb = $("methodTable").querySelector("tbody");
        const exp = {
            filter: "1",
            direct: "1",
            gabor: "1",
            ps4: "4",
            intensity: "1 (no reference)"
        };
        const rows = res.table.map((t) => ({
            id: t.id,
            label: t.label,
            exp: exp[t.id],
            rho: t.rho,
            err: t.relErr
        }));
        if (gs && gs.iter) {
            const rho = gsTruthRho();
            rows.push({
                id: "gs",
                label: "Gerchberg–Saxton, " + gs.iter + " iterations (object plane)",
                exp: "1 intensity + |o|",
                rho,
                err: gs.truthErr[gs.iter - 1]
            });
        }
        const cur = res.params.method === "direct" && res.layout.inline ? "direct" : res.params.method;
        tb.innerHTML = rows.map((r) => "<tr" + (r.id === cur ? ' class="ho-current"' : "") + "><td>" + r.label + (r.id === cur ? " ◀" : "") + "</td><td>" + r.exp + "</td><td>" + r.rho.toFixed(4) + "</td><td>" + fmt(r.err, 3) + "</td></tr>").join("");
    }

    function updateText(s, p) {
        const g = res.grid,
            L = res.layout,
            B = res.B;
        setText("phiValue", s.phi.toFixed(2) + " rad");
        setText("naoValue", s.nao.toFixed(4) + " → B = " + fmt(B * 1e-3) + " /mm");
        setText("zValue", s.z + " mm");
        setText("lamValue", s.lam + " nm");
        setText("thValue", p.geometry === "inline" ? "0 (in-line)" : degs(res.car.theta) + " (asked " + s.th.toFixed(2) + "°)");
        setText("betaValue", fmt(p.beta, 3));
        setText("pxValue", s.px.toFixed(1) + " µm");
        setText("ffValue", s.ff.toFixed(2));
        setText("rwValue", s.rw.toFixed(2) + " → " + cpm(res.rw));
        setText("pseValue", s.pse + "°");
        setText("zrValue", s.zr.toFixed(2) + " → " + fmt(p.zr * 1e3, 3) + " mm");
        setText("gsnValue", String(s.gsn));
        $("thSlider").disabled = p.geometry === "inline";
        document.querySelectorAll("[data-for]").forEach((el) => {
            el.hidden = !el.dataset.for.split(" ").includes(p.object);
        });
        document.querySelectorAll("[data-meth]").forEach((el) => {
            el.hidden = !el.dataset.meth.split(" ").includes(p.method);
        });

        setText("statTheta", p.geometry === "inline" ? "0° (in-line)" : degs(res.car.theta));
        setText("statPeriod", L.inline ? "∞ (in-line)" : um(L.fringePeriod) + " = " + L.periodPx.toFixed(2) + " px");
        setText("statThetaMax", degs(L.thetaNyquist));
        setText("statOrders", L.inline ? "overlapping (in-line)" : L.overlap ? "OVERLAP" + (L.aliased ? " (aliased)" : "") : (L.aliased ? "separate (aliased)" : "separate"));
        updateStatsRho();

        const host = $("warnHost");
        host.innerHTML = "";
        for (const w of res.warnings) {
            const el = document.createElement("p");
            el.className = "optics-warning";
            el.textContent = w;
            host.appendChild(el);
        }

        const pixC = HG.pixelMTF(res.car.fc[0], res.car.fc[1], p.fill * p.dx);
        const V = 2 * Math.sqrt(p.beta) / (1 + p.beta);
        const rows = [
            ["Object bandwidth B = NA_o/λ", cpm(B) + " (resolution ≈ 1/(2B) = " + um(1 / (2 * B)) + ")"],
            ["Nyquist f_N = 1/(2Δx)", cpm(g.fN) + " · sensor " + fmt(g.L * 1e3, 3) + " mm"],
            ["Carrier f_c (snapped)", L.inline ? "0 (in-line)" : cpm(res.car.fcAbs) + " = (" + res.car.c[0] + ", " + res.car.c[1] + ") bins"],
            ["Aliased carrier position", L.inline ? "—" : "(" + fmt(L.alias[0] * 1e-3) + ", " + fmt(L.alias[1] * 1e-3) + ") cycles/mm" + (L.aliased ? " (ALIASED)" : "")],
            ["Separation needs |f_c| ≥ 3B", cpm(3 * B) + " → θ ≥ " + degs(L.thetaSep)],
            ["Clean upper edge f_N − B (this direction)", cpm(L.fCleanDir) + " → θ ≤ " + degs(L.thetaClean)],
            ["Sampling limit θ_max (2-px fringes)", degs(L.thetaNyquist) + (Number(s.az) ? " (along x: " + degs(L.thetaNyquistX) + ")" : "")],
            ["Distance of +1 from DC / from −1", L.inline ? "0 / 0" : cpm(L.dDC) + " / " + cpm(L.dTwin)],
            ["Pixel MTF at the carrier", L.inline ? "1" : fmt(pixC, 3) + " (fringe contrast factor)"],
            ["Mean fringe visibility 2√β/(1+β)", fmt(V, 3) + " × pixel MTF"],
            ["Reference amplitude |R| (β = " + fmt(p.beta, 3) + ")", fmt(res.A, 4) + " · ⟨|O|²⟩ = " + fmt(res.meanI, 4)],
            ["Largest z for this B: L/(2λB)", fmt(res.zMax * 1e3, 3) + " mm"],
            ["Selected reconstruction ρ", res.recon ? res.recon.corr.rho.toFixed(5) + " (residual " + fmt(res.recon.corr.relErr, 3) + ")" : "GS: see panel 7"]
        ];
        readoutEl.innerHTML = rows.map(([k, v]) => "<div><dt>" + k + "</dt><dd>" + v + "</dd></div>").join("");
        fillTable();

        setText("objBadge", s.view === "phase" ? "arg o" : "|o|");
        setText("objCaption", "What the computer should find: " + prep.obj.info + ", band-limited to |f| ≤ B = " + cpm(B) + ". Unit plane-wave illumination; " + (s.view === "phase" ? "phase masked where |o| < 5 % of max." : "amplitude in units of the illumination amplitude."));
        setText("holoBadge", s.hview === "obj" ? "|O|² only" : "|O + R|²");
        setText("holoCaption", (s.hview === "obj" ?
                "Intensity of the object wave alone, |O|², as a camera without a reference would record it. Its phase is gone." :
                "The raw picture from the camera, with stripes where the two beams overlap. Hologram H = |O + R|²: a real, non-negative intensity per pixel (" + (p.fill > 0 ? "pixel fill " + p.fill.toFixed(2) : "point sampling") + (p.bits ? ", " + p.bits + "-bit" : ", unquantised") + "). The phase of O is encoded in the fringe positions.") +
            (Number(s.zoom) > 1 ? " Centre " + (100 / Number(s.zoom)).toFixed(1) + " % of the sensor shown, nearest-pixel rendering." : ""));
        setText("recCaption", p.method === "gs" ?
            "Gerchberg–Saxton estimate in the object plane (global phase aligned to the truth). Same colour scale as panel 4." :
            "The picture after tracing the light back from the camera. Shown at z_r = " + fmt(p.zr * 1e3, 3) + " mm (" + (s.zr === 1 ? "the object plane" : s.zr.toFixed(2) + " z") + "); global phase aligned to the truth. Same colour scale as panel 4; values above it saturate.");
        setText("cutBadge", "y = " + fmt((cutRow - p.N / 2) * p.dx * 1e3, 3) + " mm · " + (s.view === "phase" ? "phase" : "amplitude"));
        setText("sweepCaption", "How well the picture comes back for each tilt of the reference beam: 1 is perfect. ρ of the Fourier-filtered off-axis reconstruction versus tilt along the " + (Number(s.az) === 45 ? "diagonal" : Number(s.az) === 90 ? "y axis" : "x axis") + " (same object and sensor, no quantisation). Markers: 3B (orders clear DC), f_N − B (+1 still inside the band), θ_max (2-px fringes). Click or use ←/→ to set θ.");

        if (descs.obj) {
            descs.obj.update("Ground truth " + p.object + " object, bandwidth " + cpm(B) + ".");
            descs.holo.update((s.hview === "obj" ? "Object intensity only" : "Hologram") + ": fringe period " + (L.inline ? "infinite (in-line)" : um(L.fringePeriod) + " = " + L.periodPx.toFixed(2) + " pixels") + ", mean intensity " + fmt(res.A * res.A + res.meanI, 3) + ".");
            descs.spec.update("Hologram spectrum: DC disc radius " + cpm(2 * B) + "; +1 order at (" + fmt(L.plus[0] * 1e-3) + ", " + fmt(L.plus[1] * 1e-3) + ") cycles/mm; " + (L.overlap ? "orders overlap." : "orders separated."));
            const r = currentRecon();
            descs.rec.update("Reconstruction by " + p.method + ": correlation with the truth " + (r && Number.isFinite(r.rho) ? r.rho.toFixed(4) : "not yet available") + ".");
            descs.sweep.update("Correlation versus reference angle: plateau between " + degs(L.thetaSep) + " and " + degs(L.thetaClean) + "; sampling limit " + degs(L.thetaNyquist) + "; current θ " + degs(res.car.theta) + ".");
            descs.cut.update("Line cut at y = " + fmt((cutRow - p.N / 2) * p.dx * 1e3, 3) + " mm comparing reconstruction and truth.");
        }
    }


    compute();
    // As high as a square picture needs, with its axes (see drawMap).
    const square = (w) => w / (w - 59);
    setup("objCanvas", "obj", square, drawObject);
    setup("holoCanvas", "holo", square, drawHolo);
    setup("specCanvas", "spec", square, drawSpectrum);
    setup("recCanvas", "rec", square, drawRecon);
    setup("cutCanvas", "cut", 3.2, drawCut, 230);
    setup("sweepCanvas", "sweep", 1.45, drawSweep, 260);
    setup("gsCanvas", "gs", 1.45, drawGS, 260);
    descs = {
        obj: UI.describeCanvas($("objCanvas"), "Object", {
            label: "Ground-truth object amplitude or phase"
        }),
        holo: UI.describeCanvas($("holoCanvas"), "Hologram", {
            label: "Recorded sensor intensity"
        }),
        spec: UI.describeCanvas($("specCanvas"), "Spectrum", {
            label: "Hologram spectrum with DC, +1 and −1 orders"
        }),
        rec: UI.describeCanvas($("recCanvas"), "Reconstruction", {
            label: "Reconstructed field amplitude or phase"
        }),
        cut: UI.describeCanvas($("cutCanvas"), "Line cut", {
            label: "Line cut through reconstruction and truth"
        }),
        sweep: UI.describeCanvas($("sweepCanvas"), "Angle sweep", {
            label: "Reconstruction correlation versus reference angle"
        }),
        gs: UI.describeCanvas($("gsCanvas"), "GS error", {
            label: "Gerchberg–Saxton error versus iteration"
        })
    };
    if (res) updateText(ctl.get(), toParams(ctl.get()));
    updateGSText();


    for (const key of ["obj", "rec"]) {
        const el = cv[key].canvas;
        el.addEventListener("click", (e) => {
            const m = maps[key];
            if (!m || !res) return;
            const r = UI.pointer(e, el),
                px = r.x,
                py = r.y;
            if (!m.contains(px, py)) return;
            cutRow = Math.max(0, Math.min(res.grid.N - 1, Math.round(m.pxToY(py) * 1e-3 / res.grid.dx + res.grid.N / 2)));
            updateText(ctl.get(), toParams(ctl.get()));
            cv.obj.redraw();
            cv.rec.redraw();
            cv.cut.redraw();
        });
        el.addEventListener("keydown", (e) => {
            if (!res || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
            e.preventDefault();
            cutRow = Math.max(0, Math.min(res.grid.N - 1, cutRow + (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 8 : 1)));
            updateText(ctl.get(), toParams(ctl.get()));
            cv.obj.redraw();
            cv.rec.redraw();
            cv.cut.redraw();
        });
    }

    const sweepEl = cv.sweep.canvas;
    const setTheta = (deg) => {
        const th = $("thSlider");
        ctl.set({
            geo: "offaxis",
            th: Math.max(Number(th.min), Math.min(Number(th.max), Math.round(deg * 100) / 100))
        });
    };
    sweepEl.addEventListener("click", (e) => {
        const m = maps.sweep;
        if (!m) return;
        const r = UI.pointer(e, sweepEl),
            px = r.x,
            py = r.y;
        if (m.contains(px, py)) setTheta(m.pxToX(px));
    });
    sweepEl.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        setTheta(ctl.get().th + (e.key === "ArrowRight" ? 1 : -1) * (e.shiftKey ? 0.5 : 0.05));
    });

    function applyPreset(name) {
        const pr = PRESETS[name];
        if (!pr) return;
        loop.stop();
        leaveFocus();
        clearTimeout(settle);
        moving = false;
        cutRow = -1;
        ctl.set(Object.assign({}, DEFAULTS, pr.v));
        document.querySelectorAll("[data-preset]").forEach((b) => b.classList.toggle("active", b.dataset.preset === name));
        setText("presetNote", pr.note);
        if (pr.v.meth === "gs") {

            if (pending) {
                cancelAnimationFrame(pending);
                pending = 0;
            }
            compute();
            resetGS();
            drawAll();
            if (!UI.prefersReducedMotion()) loop.start();
        }
    }
    document.querySelectorAll("[data-preset]").forEach((b) => b.addEventListener("click", () => applyPreset(b.dataset.preset)));
    $("resetBtn").addEventListener("click", () => {
        loop.stop();
        cutRow = -1;
        ctl.set(Object.assign({}, DEFAULTS));
        document.querySelectorAll("[data-preset]").forEach((b) => b.classList.remove("active"));
        setText("presetNote", "Reset to the default off-axis hologram of the letters “HOLO” (λ = 633 nm, Δx = 5 µm, z = 12 mm).");
    });

    UI.addExportBar($("exportHost"), {
        name: "holography",
        url,
        getState: () => Object.assign({}, ctl.get(), res ? {
            results: {
                thetaSnappedDeg: res.car.theta / DEG,
                carrierBins: res.car.c,
                fringePeriodPx: res.layout.periodPx,
                thetaMaxDeg: res.layout.thetaNyquist / DEG,
                overlap: res.layout.overlap,
                aliased: res.layout.aliased,
                bandwidthCyclesPerMm: res.B * 1e-3,
                table: res.table,
                warnings: res.warnings,
                gs: gs ? {
                    iterations: gs.iter,
                    errMeas: gs.errMeas,
                    truthErr: gs.truthErr
                } : null,
                sweep: res.sweep ? {
                    thetaDeg: res.sweep.thetas.map((t) => t / DEG),
                    rho: res.sweep.rho
                } : null
            }
        } : {}),
        getCSV: () => {
            const c = cutData();
            const rows = c ? c.xs.map((x, i) => [x, c.ys[i], c.yt[i]]) : [];
            const q = c && c.mode === "phase" ? "arg u (rad)" : "|u| (illumination amplitude)";
            return {
                headers: ["x (mm) at y = " + (c ? fmt(c.y * 1e3, 4) : "0") + " mm", "reconstruction " + q, "ground truth " + q],
                rows
            };
        },
        canvases: [cv.obj.canvas, cv.holo.canvas, cv.spec.canvas, cv.rec.canvas, cv.cut.canvas, cv.sweep.canvas, cv.gs.canvas],
        caption: () => {
            if (!res) return "Holography";
            const p = res.params;
            return "Holography: " + p.object + ", " + p.geometry + (p.geometry === "offaxis" ? " θ = " + degs(res.car.theta) : "") + ", method " + p.method + ", λ = " + Math.round(p.lambda * 1e9) + " nm, Δx = " + fmt(p.dx * 1e6) + " µm, z = " + fmt(p.z * 1e3) + " mm";
        }
    });
    UI.onThemeChange(() => drawAll());
    url.ready.then(() => schedule());
})();