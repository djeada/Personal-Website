/* Two charts of one filter: the wave before and after it, and the parts of the wave with the filter
   drawn over them. The line that marks the filter can be dragged. */
document.addEventListener("DOMContentLoaded", () => {
    "use strict";
    const F = window.FilterMath;
    const $ = (id) => document.getElementById(id);

    /* The digital filter works on 200 values per second. The spectrum ends at MAX_F. */
    const FS = 200;
    const MAX_F = 6;
    const SANS = '"IBM Plex Sans", system-ui, sans-serif';
    const MONO = '"IBM Plex Mono", ui-monospace, monospace';

    const sliders = ["amplitude", "frequency", "phase", "dutyCycle", "velocity", "cutoffFrequency", "centerFrequency", "bandwidth", "filterQ"];
    const units = {
        amplitude: (v) => v.toFixed(2),
        frequency: (v) => `${v.toFixed(1)} Hz`,
        phase: (v) => `${Math.round(v * 180 / Math.PI) % 360}°`,
        dutyCycle: (v) => `${Math.round(v * 100)}%`,
        velocity: (v) => `${v.toFixed(1)}×`,
        cutoffFrequency: (v) => `${v.toFixed(1)} Hz`,
        centerFrequency: (v) => `${v.toFixed(1)} Hz`,
        bandwidth: (v) => `${v.toFixed(1)} Hz`,
        filterQ: (v) => v.toFixed(1)
    };

    const presets = {
        sine: {
            waveform: "sine",
            amplitude: 1,
            frequency: 1,
            phase: 0,
            velocity: 1,
            dutyCycle: 0.5,
            filter: "none"
        },
        lowpass_demo: {
            waveform: "square",
            amplitude: 0.8,
            frequency: 0.5,
            phase: 0,
            velocity: 1,
            dutyCycle: 0.5,
            filter: "lowpass",
            cutoffFrequency: 1.5,
            filterQ: 1
        },
        highpass_demo: {
            waveform: "sawtooth",
            amplitude: 0.7,
            frequency: 0.8,
            phase: 0,
            velocity: 1,
            dutyCycle: 0.5,
            filter: "highpass",
            cutoffFrequency: 2,
            filterQ: 1
        },
        bandpass_demo: {
            waveform: "sawtooth",
            amplitude: 0.7,
            frequency: 1.5,
            phase: 1.57,
            velocity: 1.5,
            dutyCycle: 0.5,
            filter: "bandpass",
            centerFrequency: 2,
            bandwidth: 1
        },
        notch_demo: {
            waveform: "square",
            amplitude: 0.8,
            frequency: 0.5,
            phase: 0,
            velocity: 1,
            dutyCycle: 0.5,
            filter: "bandstop",
            centerFrequency: 1.5,
            bandwidth: 0.5
        },
        pulse_pwm: {
            waveform: "pulse",
            amplitude: 0.9,
            frequency: 1,
            phase: 0,
            velocity: 1,
            dutyCycle: 0.25,
            filter: "lowpass",
            cutoffFrequency: 2.5,
            filterQ: 0.7
        }
    };

    const charts = {
        wave: $("waveCanvas"),
        spectrum: $("spectrumCanvas")
    };
    const shown = {
        wave: {
            input: true,
            output: true
        },
        spectrum: {
            input: true,
            output: true,
            filter: true
        }
    };
    const presetButtons = document.querySelectorAll(".preset-option");
    const signal = {};
    let scale = "linear";
    let filter = null;
    let parts = [];
    let waveAxis = F.axis(1);
    let time = 0;
    let playing = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let visible = true;
    let frame = 0;
    let last = 0;
    let pal = window.ToolShared.palette();
    let marks = null;
    let drag = null;

    const isBand = () => filter.type === "bandpass" || filter.type === "bandstop";
    const gainAt = (f) => F.response(filter.k, f, FS).gain;
    const toDb = (gain) => 20 * Math.log10(Math.max(gain, 1e-10));

    /* ---------- State ---------- */

    function readControls() {
        const value = Object.fromEntries(sliders.map((id) => [id, Number($(id).value)]));
        sliders.forEach((id) => {
            $(`${id}Value`).textContent = units[id](value[id]);
        });
        Object.assign(signal, {
            wave: $("waveform").value,
            f: value.frequency,
            A: value.amplitude,
            duty: value.dutyCycle,
            phase: value.phase,
            speed: value.velocity
        });

        const type = $("filter").value,
            band = type === "bandpass" || type === "bandstop",
            f0 = band ? value.centerFrequency : value.cutoffFrequency,
            Q = band ? value.centerFrequency / value.bandwidth : value.filterQ;
        filter = {
            type,
            f0,
            Q,
            width: value.bandwidth,
            k: F.coefficients(type, f0, Q, FS),
            settle: type === "none" ? 0 : F.settle(f0, Q, FS)
        };

        $("dutyCycleControl").classList.toggle("hidden", signal.wave !== "pulse");
        $("filterParameters").classList.toggle("hidden", type === "none");
        $("singleCutoff").classList.toggle("hidden", band);
        $("filterQControl").classList.toggle("hidden", band);
        $("bandParameters").classList.toggle("hidden", !band);
    }

    /* The parts of the wave: its average level, if there is one, and its harmonics. */
    function readParts() {
        parts = [];
        const level = F.average(signal.wave, signal.A, signal.duty);
        if (level > 0) parts.push({
            n: 0,
            f: 0,
            size: level
        });
        for (let n = 1; n <= 60; n++) {
            // The size at full amplitude decides whether a harmonic exists, so a silent wave keeps its parts.
            if (F.harmonic(signal.wave, n, 1, signal.duty) < 1e-6) continue;
            parts.push({
                n,
                f: n * signal.f,
                size: F.harmonic(signal.wave, n, signal.A, signal.duty)
            });
        }
        parts.forEach((part) => {
            const response = F.response(filter.k, part.f, FS);
            part.gain = response.gain;
            part.phase = response.phase;
            part.out = part.size * part.gain;
        });
    }

    const tick = (v) => Number(v.toFixed(2)).toString();
    const percent = (share) => {
        const value = 100 * share;
        const digits = (value > 99 && value < 99.95) || (value > 0.05 && value < 1) ? 1 : 0;
        return `${value.toFixed(digits)}%`;
    };

    function renderTable() {
        const rows = parts.slice(0, parts[0] && parts[0].n === 0 ? 7 : 6).map((part) => [
            part.n === 0 ? "Average level" : part.n === 1 ? "Fundamental" : `Harmonic ${part.n}`,
            `${part.f.toFixed(1)} Hz`,
            part.size.toFixed(3),
            percent(part.gain),
            part.out.toFixed(3),
            part.n === 0 || part.gain < 1e-6 ? "none" : `${(part.phase * 180 / Math.PI).toFixed(0).replace("-0", "0")}°`
        ]);
        $("harmonics").replaceChildren(...rows.map((row) => {
            const line = document.createElement("tr");
            row.forEach((text, i) => {
                const cell = document.createElement(i ? "td" : "th");
                if (!i) cell.scope = "row";
                cell.textContent = text;
                line.append(cell);
            });
            return line;
        }));
        $("harmonic-summary").textContent = summary();
    }

    function summary() {
        if (filter.type === "none") return "No filter is active, so the output equals the input. Choose a filter to change the mix.";
        const groups = {
            passes: [],
            boosted: [],
            cut: []
        };
        parts.slice(0, 6).forEach((part) => {
            const group = part.gain > 1.05 ? "boosted" : part.gain >= Math.SQRT1_2 ? "passes" : "cut";
            groups[group].push(`${part.f.toFixed(1)} Hz`);
        });
        const text = [
            [groups.passes, "Passes: "],
            [groups.boosted, "Boosted by resonance: "],
            [groups.cut, "Cut to under 71%: "]
        ].filter(([list]) => list.length).map(([list, name]) => `${name}${list.join(", ")}.`);
        const kept = F.powerKept(signal.wave, signal.f, filter.k, FS, signal.duty);
        const quality = isBand() ? ` Q, the center divided by the bandwidth, is ${filter.Q.toFixed(1)}.` : "";
        return `${text.join(" ")} ${percent(kept)} of the power of the wave comes through.${quality}`;
    }

    /* The spectrum is a slider while there is a filter to move. */
    function describeCharts() {
        const canvas = charts.spectrum;
        if (filter.type === "none") {
            canvas.setAttribute("role", "img");
            canvas.setAttribute("aria-label", "The parts of the wave. No filter is active.");
            ["aria-valuemin", "aria-valuemax", "aria-valuenow", "aria-valuetext"].forEach((name) => canvas.removeAttribute(name));
            $("drag-hint").textContent = "Without a filter every part comes through unchanged. Choose a filter to remove some of them.";
            return;
        }
        const band = isBand(),
            slider = $(band ? "centerFrequency" : "cutoffFrequency");
        canvas.setAttribute("role", "slider");
        canvas.setAttribute("aria-label", band ? "Center frequency of the filter" : "Cutoff frequency of the filter");
        canvas.setAttribute("aria-valuemin", slider.min);
        canvas.setAttribute("aria-valuemax", slider.max);
        canvas.setAttribute("aria-valuenow", String(filter.f0));
        canvas.setAttribute("aria-valuetext", `${filter.f0.toFixed(1)} hertz${band ? `, bandwidth ${filter.width.toFixed(1)} hertz` : ""}`);
        $("drag-hint").textContent = band ?
            "Drag the top handle to move the filter, or one of the small ones to change its width." :
            "Drag the marked line to move the cutoff. Under each bar stands how much of it is kept.";
    }

    const matches = (preset) => Object.entries(preset).every(([id, value]) =>
        typeof value === "string" ? $(id).value === value : Math.abs(Number($(id).value) - value) < 1e-9);

    function update() {
        readControls();
        readParts();
        waveAxis = F.axis(Math.max(1, F.peak(signal, filter.k, FS, filter.settle)));
        renderTable();
        describeCharts();
        presetButtons.forEach((button) => {
            const active = matches(presets[button.dataset.preset]);
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
        });
        redraw();
    }

    function setSlider(id, value) {
        const slider = $(id),
            next = String(F.snap(value, Number(slider.min), Number(slider.max), Number(slider.step)));
        if (slider.value === next) return;
        slider.value = next;
        update();
    }

    function applyPreset(name) {
        Object.entries(presets[name]).forEach(([id, value]) => {
            $(id).value = value;
        });
        update();
    }

    /* ---------- Drawing ---------- */

    /* Text and margins follow the page's type size, which grows on large monitors. */
    function open(canvas) {
        const dpr = window.devicePixelRatio || 1,
            width = canvas.clientWidth,
            height = canvas.clientHeight,
            u = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
        if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
            canvas.width = Math.round(width * dpr);
            canvas.height = Math.round(height * dpr);
        }
        const ctx = canvas.getContext("2d");
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);
        ctx.lineJoin = "round";
        return {
            ctx,
            width,
            height,
            u
        };
    }

    function line(ctx, x1, y1, x2, y2, color, width = 1) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        // Hairlines sit on the pixel grid.
        const half = width === 1 ? 0.5 : 0;
        ctx.moveTo(Math.round(x1) + half, Math.round(y1) + half);
        ctx.lineTo(Math.round(x2) + half, Math.round(y2) + half);
        ctx.stroke();
    }

    function text(ctx, string, x, y, color, font, align = "center") {
        ctx.fillStyle = color;
        ctx.font = font;
        ctx.textAlign = align;
        ctx.textBaseline = "middle";
        ctx.fillText(string, x, y);
    }

    function drawWave() {
        const {
            ctx,
            width,
            height,
            u
        } = open(charts.wave);
        const left = 44 * u,
            right = width - 16 * u,
            top = 10 * u,
            bottom = height - 26 * u,
            middle = (top + bottom) / 2,
            half = (bottom - top) / 2;
        const seconds = Math.min(6, Math.max(2, Math.round((right - left) / (230 * u))));
        const xOf = (t) => left + t / seconds * (right - left),
            yOf = (v) => middle - v / waveAxis.top * half;
        const mono = `${12 * u}px ${MONO}`;

        for (let t = 0; t <= seconds; t++) {
            line(ctx, xOf(t), top, xOf(t), bottom, pal.rule);
            text(ctx, t === seconds ? `${t} s` : String(t), Math.min(xOf(t), width - 14 * u), height - 12 * u, pal.ink3, mono);
        }
        for (let v = -Math.floor(waveAxis.top / waveAxis.step) * waveAxis.step; v <= waveAxis.top; v += waveAxis.step) {
            line(ctx, left, yOf(v), right, yOf(v), Math.abs(v) < 1e-9 ? pal.ruleStrong : pal.rule);
            // On a low chart every second label is enough.
            if (waveAxis.step / waveAxis.top * half < 17 * u && Math.round(v / waveAxis.step) % 2) continue;
            text(ctx, tick(v), left - 8 * u, yOf(v), pal.ink3, mono, "right");
        }

        const count = seconds * FS + 1;
        const values = F.run(signal, filter.k, FS, time - seconds, count, filter.settle);
        const curve = (points, color, thickness) => {
            ctx.beginPath();
            for (let i = 0; i < count; i++) ctx.lineTo(xOf(i / FS), yOf(points[i]));
            ctx.strokeStyle = color;
            ctx.lineWidth = thickness;
            ctx.stroke();
        };
        if (shown.wave.input) curve(values.input, pal.verdigris, 2 * u);
        if (shown.wave.output) curve(values.output, pal.gold, 3 * u);
    }

    /* Both scales share one axis: a gain of 100% stands as high as an amplitude of 1. */
    function spectrumScale() {
        const visibleParts = parts.filter((part) => part.f <= MAX_F);
        let top = 1;
        for (let i = 0; i <= 240; i++) top = Math.max(top, gainAt(i / 240 * MAX_F));
        visibleParts.forEach((part) => {
            top = Math.max(top, part.size, part.out);
        });
        if (scale === "linear") {
            const axis = F.axis(top);
            return {
                low: 0,
                high: axis.top,
                step: axis.step,
                of: (v) => v
            };
        }
        return {
            low: -40,
            high: Math.max(6, Math.ceil(toDb(top) + 2)),
            step: 10,
            of: toDb
        };
    }

    function drawSpectrum() {
        const {
            ctx,
            width,
            height,
            u
        } = open(charts.spectrum);
        const linear = scale === "linear";
        const left = 44 * u,
            right = width - (linear ? 50 : 16) * u,
            top = 30 * u,
            bottom = height - 48 * u,
            inset = 18 * u;
        const perHz = (right - left - 2 * inset) / MAX_F;
        const axis = spectrumScale();
        const xOf = (f) => left + inset + f * perHz,
            yOf = (v) => bottom - (Math.max(axis.low, axis.of(v)) - axis.low) / (axis.high - axis.low) * (bottom - top);
        const mono = `${12 * u}px ${MONO}`,
            sans = `${12 * u}px ${SANS}`;

        for (let v = axis.low; v <= axis.high + 1e-9; v += axis.step) {
            const y = bottom - (v - axis.low) / (axis.high - axis.low) * (bottom - top);
            line(ctx, left, y, right, y, v === axis.low ? pal.ruleStrong : pal.rule);
            text(ctx, tick(v), left - 8 * u, y, pal.ink3, mono, "right");
            if (linear) text(ctx, `${Math.round(v * 100)}%`, right + 7 * u, y, pal.moon, mono, "left");
        }
        text(ctx, linear ? "Size" : "dB", left - 8 * u, top - 15 * u, pal.ink3, sans, "right");
        if (linear) text(ctx, "Gain", right + 7 * u, top - 15 * u, pal.moon, sans, "left");
        for (let f = 0; f <= MAX_F; f++) text(ctx, f === MAX_F ? `${f} Hz` : String(f), xOf(f), bottom + 15 * u, pal.ink3, mono);

        /* The bars: an open one for what goes in, a solid one inside it for what comes out. */
        const drawn = parts.filter((part) => part.f <= MAX_F + 1e-9);
        const gap = Math.min(...drawn.slice(1).map((part, i) => part.f - drawn[i].f), 1) * perHz;
        const wide = Math.min(30 * u, Math.max(3, gap * 0.55));
        drawn.forEach((part) => {
            const x = xOf(part.f);
            if (shown.spectrum.input && part.size > 0) {
                const y = yOf(part.size);
                ctx.globalAlpha = 0.2;
                ctx.fillStyle = pal.verdigris;
                ctx.fillRect(x - wide / 2, y, wide, bottom - y);
                ctx.globalAlpha = 1;
                if (wide > 6) {
                    ctx.strokeStyle = pal.verdigris;
                    ctx.lineWidth = 1.5 * u;
                    ctx.strokeRect(x - wide / 2, y, wide, bottom - y);
                }
            }
            if (shown.spectrum.output && part.out > 0) {
                const y = yOf(part.out),
                    inner = shown.spectrum.input ? wide * 0.5 : wide;
                ctx.fillStyle = pal.gold;
                ctx.fillRect(x - inner / 2, y, inner, bottom - y);
            }
        });

        /* How much of each part is left, under its bar. Labels without room are left out. */
        text(ctx, linear ? "Kept" : "Gain", left - 8 * u, bottom + 34 * u, pal.ink3, sans, "right");
        ctx.font = mono;
        let free = left - 6 * u;
        drawn.forEach((part) => {
            const label = linear ? `${Math.round(100 * part.gain)}%` : part.gain < 1e-4 ? "none" : toDb(part.gain).toFixed(0).replace("-0", "0"),
                x = xOf(part.f),
                half = ctx.measureText(label).width / 2;
            if (x - half < free || x + half > width - 2) return;
            free = x + half + 7 * u;
            text(ctx, label, x, bottom + 34 * u, pal.ink, mono);
        });

        if (shown.spectrum.filter) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(left, top - 2, right - left, bottom - top + 3);
            ctx.clip();
            ctx.beginPath();
            for (let x = left + inset; x <= right; x += 1) ctx.lineTo(x, yOf(gainAt((x - left - inset) / perHz)));
            ctx.strokeStyle = pal.moon;
            ctx.lineWidth = 2.25 * u;
            ctx.stroke();
            ctx.lineTo(right, bottom);
            ctx.lineTo(left + inset, bottom);
            ctx.globalAlpha = 0.07;
            ctx.fillStyle = pal.moon;
            ctx.fill();
            ctx.restore();
        }

        marks = {
            left: left + inset,
            perHz,
            u,
            lines: []
        };
        if (filter.type === "none") {
            text(ctx, "No filter: everything passes", (left + right) / 2, top - 15 * u, pal.ink2, `500 ${13 * u}px ${SANS}`);
        } else drawMarks(ctx, xOf, yOf, top, bottom, right, u);
        charts.spectrum.dataset.plot = JSON.stringify({
            left: marks.left,
            perHz,
            lines: marks.lines
        });
    }

    /* The lines to drag, each with a handle. */
    function drawMarks(ctx, xOf, yOf, top, bottom, right, u) {
        const handle = (x, y, size, solid) => {
            ctx.fillStyle = solid ? pal.moon : pal.panel;
            ctx.strokeStyle = pal.moon;
            ctx.lineWidth = 2 * u;
            ctx.fillRect(x - size / 2, y - size / 2, size, size);
            ctx.strokeRect(x - size / 2, y - size / 2, size, size);
        };
        const add = (kind, f, y) => {
            const x = xOf(f);
            if (x > right) return;
            ctx.setLineDash([4 * u, 4 * u]);
            line(ctx, x, y, x, bottom, pal.moon, 1.5 * u);
            ctx.setLineDash([]);
            handle(x, y, (kind === "center" ? 13 : 9) * u, kind === "center");
            marks.lines.push({
                kind,
                x,
                y,
                f
            });
        };
        // The width handles sit on the curve, at the 71% that ends the band.
        const handleY = top - 15 * u;
        if (isBand()) F.bandEdges(filter.f0, filter.width).forEach((edge, i) => add(i ? "high" : "low", edge, yOf(gainAt(edge))));
        add("center", filter.f0, handleY);
        const center = xOf(filter.f0);
        // Two small arrows say which way the handle moves.
        ctx.fillStyle = pal.moon;
        for (const side of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(center + side * 16 * u, handleY);
            ctx.lineTo(center + side * 11 * u, handleY - 4 * u);
            ctx.lineTo(center + side * 11 * u, handleY + 4 * u);
            ctx.fill();
        }

        const font = `600 ${13 * u}px ${SANS}`,
            label = `${isBand() ? "Center" : "Cutoff"} ${filter.f0.toFixed(1)} Hz`;
        ctx.font = font;
        const wide = ctx.measureText(label).width,
            clear = 22 * u;
        text(ctx, label, center + clear + wide <= right ? center + clear : center - clear - wide, handleY, pal.ink, font, "left");
    }

    function draw() {
        drawWave();
        drawSpectrum();
    }

    function animate(now) {
        frame = 0;
        if (playing && last) time -= signal.speed * Math.min(0.1, (now - last) / 1000);
        last = playing ? now : 0;
        draw();
        if (playing && visible) frame = requestAnimationFrame(animate);
    }

    function redraw() {
        if (!frame) frame = requestAnimationFrame(animate);
    }

    /* ---------- Dragging the filter ---------- */

    const canvas = charts.spectrum;
    const frequencyAt = (event) => (event.clientX - canvas.getBoundingClientRect().left - marks.left) / marks.perHz;

    /* The line under the pointer. Close to a handle that handle wins, however near the next line is. */
    function nearest(event) {
        const box = canvas.getBoundingClientRect(),
            x = event.clientX - box.left,
            y = event.clientY - box.top,
            reach = (event.pointerType === "mouse" ? 10 : 24) * marks.u;
        return marks.lines.map((mark) => ({
            ...mark,
            distance: Math.min(Math.hypot(mark.x - x, mark.y - y), Math.abs(mark.x - x) + 8 * marks.u)
        })).filter((mark) => Math.abs(mark.x - x) <= reach).sort((a, b) => a.distance - b.distance)[0] || null;
    }

    function moveTo(kind, f) {
        if (kind === "center") setSlider(isBand() ? "centerFrequency" : "cutoffFrequency", f);
        else setSlider("bandwidth", F.bandwidthAt(filter.f0, Math.max(0.02, f)));
    }

    canvas.addEventListener("pointerdown", (event) => {
        if (filter.type === "none" || event.button) return;
        const mark = nearest(event);
        // A line keeps its distance to the finger. A press elsewhere brings the line there, but on a
        // touch screen only once it is clear that the page is not being scrolled.
        drag = {
            id: event.pointerId,
            kind: mark ? mark.kind : "center",
            offset: mark ? mark.f - frequencyAt(event) : 0,
            waiting: event.pointerType !== "mouse",
            x: event.clientX
        };
        canvas.setPointerCapture(event.pointerId);
        if (!drag.waiting) moveTo(drag.kind, frequencyAt(event) + drag.offset);
    });
    canvas.addEventListener("pointermove", (event) => {
        if (!drag || event.pointerId !== drag.id) return;
        if (drag.waiting && Math.abs(event.clientX - drag.x) < 4) return;
        drag.waiting = false;
        moveTo(drag.kind, frequencyAt(event) + drag.offset);
    });
    canvas.addEventListener("pointerup", (event) => {
        if (!drag || event.pointerId !== drag.id) return;
        if (drag.waiting) moveTo(drag.kind, frequencyAt(event) + drag.offset);
        drag = null;
    });
    canvas.addEventListener("pointercancel", () => {
        drag = null;
    });
    canvas.addEventListener("keydown", (event) => {
        if (filter.type === "none" || event.ctrlKey || event.metaKey || event.altKey) return;
        const slider = $(isBand() ? (event.shiftKey ? "bandwidth" : "centerFrequency") : "cutoffFrequency"),
            value = Number(slider.value);
        const next = {
            ArrowRight: value + 0.1,
            ArrowUp: value + 0.1,
            ArrowLeft: value - 0.1,
            ArrowDown: value - 0.1,
            PageUp: value + 0.5,
            PageDown: value - 0.5,
            Home: Number(slider.min),
            End: Number(slider.max)
        } [event.key];
        if (next === undefined) return;
        event.preventDefault();
        setSlider(slider.id, next);
    });

    /* ---------- Buttons ---------- */

    sliders.forEach((id) => $(id).addEventListener("input", update));
    ["waveform", "filter"].forEach((id) => $(id).addEventListener("change", update));
    presetButtons.forEach((button) => button.addEventListener("click", () => applyPreset(button.dataset.preset)));
    $("reset-defaults").addEventListener("click", () => applyPreset("lowpass_demo"));

    document.querySelectorAll(".chart-key").forEach((button) => button.addEventListener("click", () => {
        const {
            chart,
            series
        } = button.dataset;
        shown[chart][series] = !shown[chart][series];
        button.setAttribute("aria-pressed", String(shown[chart][series]));
        redraw();
    }));
    document.querySelectorAll("[data-scale]").forEach((button) => button.addEventListener("click", () => {
        scale = button.dataset.scale;
        document.querySelectorAll("[data-scale]").forEach((other) => other.setAttribute("aria-pressed", String(other === button)));
        redraw();
    }));

    const nameButton = () => {
        $("pause-btn").textContent = playing ? "Pause" : "Play";
    };
    $("pause-btn").addEventListener("click", () => {
        playing = !playing;
        nameButton();
        redraw();
    });
    $("reset-btn").addEventListener("click", () => {
        time = 0;
        redraw();
    });

    $("screenshot-btn").addEventListener("click", () => {
        draw();
        const dpr = window.devicePixelRatio || 1,
            title = Math.round(40 * dpr),
            picture = document.createElement("canvas"),
            ctx = picture.getContext("2d");
        picture.width = charts.wave.width;
        picture.height = charts.wave.height + charts.spectrum.height + 2 * title;
        ctx.fillStyle = pal.panel;
        ctx.fillRect(0, 0, picture.width, picture.height);
        const names = {
            input: ["Input", pal.verdigris],
            output: ["Output", pal.gold],
            filter: ["Filter", pal.moon]
        };
        let y = 0;
        [
            ["wave", "Input and output"],
            ["spectrum", "Spectrum and filter"]
        ].forEach(([key, name]) => {
            let x = 14 * dpr;
            text(ctx, name, x, y + title / 2, pal.ink, `600 ${15 * dpr}px ${SANS}`, "left");
            x += ctx.measureText(name).width + 24 * dpr;
            Object.keys(shown[key]).filter((series) => shown[key][series]).forEach((series) => {
                ctx.fillStyle = names[series][1];
                ctx.fillRect(x, y + title / 2 - 5 * dpr, 10 * dpr, 10 * dpr);
                text(ctx, names[series][0], x + 16 * dpr, y + title / 2, pal.ink2, `${13 * dpr}px ${SANS}`, "left");
                x += ctx.measureText(names[series][0]).width + 34 * dpr;
            });
            ctx.drawImage(charts[key], 0, y + title);
            y += title + charts[key].height;
        });
        const link = document.createElement("a");
        link.download = "signal-visualization.png";
        link.href = picture.toDataURL();
        link.click();
        $("screenshot-btn").textContent = "Saved";
        setTimeout(() => {
            $("screenshot-btn").textContent = "Save picture";
        }, 1500);
    });

    /* Space pauses, except where it already does something: in a field, or on a button reached with the keyboard. */
    document.addEventListener("keydown", (event) => {
        if (event.code !== "Space" || event.repeat) return;
        const target = document.activeElement;
        if (target.matches("input:not([type='range']), select, textarea, summary, a") || target.matches("button:focus-visible")) return;
        event.preventDefault();
        $("pause-btn").click();
    });

    /* ---------- Start ---------- */

    window.ToolShared.onThemeChange((next) => {
        pal = next;
        redraw();
    });
    const sizes = new ResizeObserver(redraw);
    Object.values(charts).forEach((chart) => sizes.observe(chart));
    new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible) redraw();
    }).observe(document.querySelector(".visualization-area"));
    if (document.fonts) document.fonts.ready.then(redraw);
    nameButton();
    update();
});
