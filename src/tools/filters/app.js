document.addEventListener("DOMContentLoaded", function() {

    const inputCanvas = document.getElementById('inputCanvas');
    const filteredCanvas = document.getElementById('filteredCanvas');
    const spectrumCanvas = document.getElementById('spectrumCanvas');
    const responseCanvas = document.getElementById('responseCanvas');
    const inputCtx = inputCanvas.getContext('2d');
    const filteredCtx = filteredCanvas.getContext('2d');
    const spectrumCtx = spectrumCanvas.getContext('2d');
    const responseCtx = responseCanvas.getContext('2d');


    const waveformSelect = document.getElementById('waveform');
    const amplitudeSlider = document.getElementById('amplitude');
    const frequencySlider = document.getElementById('frequency');
    const phaseSlider = document.getElementById('phase');
    const dutyCycleSlider = document.getElementById('dutyCycle');
    const filterSelect = document.getElementById('filter');
    const cutoffFrequencySlider = document.getElementById('cutoffFrequency');
    const centerFrequencySlider = document.getElementById('centerFrequency');
    const bandwidthSlider = document.getElementById('bandwidth');
    const filterQSlider = document.getElementById('filterQ');
    const velocitySlider = document.getElementById('velocity');

    const amplitudeValue = document.getElementById('amplitudeValue');
    const frequencyValue = document.getElementById('frequencyValue');
    const phaseValue = document.getElementById('phaseValue');
    const dutyCycleValue = document.getElementById('dutyCycleValue');
    const cutoffFrequencyValue = document.getElementById('cutoffFrequencyValue');
    const centerFrequencyValue = document.getElementById('centerFrequencyValue');
    const bandwidthValue = document.getElementById('bandwidthValue');
    const filterQValue = document.getElementById('filterQValue');
    const velocityValue = document.getElementById('velocityValue');

    const filterParameters = document.getElementById('filterParameters');
    const singleCutoff = document.getElementById('singleCutoff');
    const bandParameters = document.getElementById('bandParameters');
    const filterQControl = document.getElementById('filterQControl');
    const dutyCycleControl = document.getElementById('dutyCycleControl');

    const waveformDisplay = document.getElementById('waveform-display');
    const amplitudeDisplay = document.getElementById('amplitude-display');
    const frequencyDisplay = document.getElementById('frequency-display');
    const filterDisplay = document.getElementById('filter-display');
    const cutoffDisplay = document.getElementById('cutoff-display');
    const qDisplay = document.getElementById('q-display');

    const pauseBtn = document.getElementById('pause-btn');
    const resetBtn = document.getElementById('reset-btn');
    const screenshotBtn = document.getElementById('screenshot-btn');
    const resetDefaults = document.getElementById('reset-defaults');
    const presetButtons = document.querySelectorAll('.preset-option');


    let amplitude = parseFloat(amplitudeSlider.value);
    let frequency = parseFloat(frequencySlider.value);
    let phase = parseFloat(phaseSlider.value);
    let dutyCycle = parseFloat(dutyCycleSlider.value);
    let cutoffFrequency = parseFloat(cutoffFrequencySlider.value);
    let centerFrequency = parseFloat(centerFrequencySlider.value);
    let bandwidth = parseFloat(bandwidthSlider.value);
    let filterQ = parseFloat(filterQSlider.value);
    let velocity = parseFloat(velocitySlider.value);

    let time = 0;
    let isPaused = false;
    let animationId = null;


    function resizeCanvas(canvas) {
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        const w = Math.round(rect.width);
        const h = Math.round(rect.height);
        if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
            canvas.width = w * dpr;
            canvas.height = h * dpr;
            const ctx = canvas.getContext('2d');
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
    }

    function resizeAllCanvases() {
        [inputCanvas, filteredCanvas, spectrumCanvas, responseCanvas].forEach(resizeCanvas);
    }

    window.addEventListener('resize', resizeAllCanvases);
    resizeAllCanvases();


    class Filter {
        constructor(type, cutoffFrequency, Q) {
            this.type = type;
            this.cutoffFrequency = cutoffFrequency;
            this.Q = Q;
            this.reset();
        }

        reset() {
            this.x1 = this.x2 = 0;
            this.y1 = this.y2 = 0;
        }

        updateParameters(type, cutoffFrequency, Q) {
            this.type = type;
            this.cutoffFrequency = cutoffFrequency;
            this.Q = Q || 1;
            this.reset();
        }

        apply(input, dt) {
            if (this.type === 'none') return input;
            const {
                b,
                a
            } = this.coefficients || (this.coefficients = window.FilterMath.coefficients(this.type, this.cutoffFrequency, this.Q, 1 / dt));
            const output = b[0] * input + b[1] * this.x1 + b[2] * this.x2 - a[1] * this.y1 - a[2] * this.y2;
            this.x2 = this.x1;
            this.x1 = input;
            this.y2 = this.y1;
            this.y1 = output;
            return output;
        }

        responseAt(f, fs) {
            return window.FilterMath.response(window.FilterMath.coefficients(this.type, this.cutoffFrequency, this.Q, fs), f, fs);
        }

        magnitudeAt(f, fs) {
            return this.responseAt(f, fs).gain;
        }
    }

    let filter = new Filter(filterSelect.value, cutoffFrequency || centerFrequency, filterQ);


    function showToast(message, type) {
        window.ToolShared.showToast(message, type || "info");
    }


    var pal = window.ToolShared.palette();
    var SANS = '"IBM Plex Sans", system-ui, sans-serif';
    var MONO = '"IBM Plex Mono", ui-monospace, monospace';

    window.ToolShared.onThemeChange(function(next) {
        pal = next;
        drawFrame();
    });


    function generateSignal(t) {
        return window.FilterMath.sample(waveformSelect.value, 2 * Math.PI * frequency * t + phase, amplitude, dutyCycle);
    }


    var timeScale = 0.005;

    function buildBuffers(numPoints) {
        var WARMUP = filter.type === 'none' ? 0 : window.FilterMath.settle(filter.cutoffFrequency, filter.Q, 1 / timeScale);
        var inputBuf = new Float64Array(WARMUP + numPoints);
        var filteredBuf = new Float64Array(WARMUP + numPoints);
        var dt = timeScale;


        var fCopy = new Filter(filter.type, filter.cutoffFrequency, filter.Q);

        for (var i = 0; i < WARMUP + numPoints; i++) {
            var t = time - (WARMUP + numPoints - i) * dt;
            inputBuf[i] = generateSignal(t, dt);
            filteredBuf[i] = fCopy.apply(inputBuf[i], dt);
        }

        return {
            input: inputBuf.subarray(WARMUP),
            filtered: filteredBuf.subarray(WARMUP)
        };
    }


    function cssWidth(canvas) {
        return canvas.getBoundingClientRect().width;
    }

    function cssHeight(canvas) {
        return canvas.getBoundingClientRect().height;
    }

    function getChartMetrics(canvas, padding) {
        var width = cssWidth(canvas);
        var height = cssHeight(canvas);
        var metrics = {
            width: width,
            height: height,
            left: padding.left,
            right: width - padding.right,
            top: padding.top,
            bottom: height - padding.bottom
        };
        metrics.plotWidth = Math.max(1, metrics.right - metrics.left);
        metrics.plotHeight = Math.max(1, metrics.bottom - metrics.top);
        metrics.midY = metrics.top + metrics.plotHeight / 2;
        return metrics;
    }

    function clamp(value, min, max) {
        return Math.min(Math.max(value, min), max);
    }

    function getChartFontSizes(width) {
        return {
            axis: Math.max(13, Math.min(15, width / 36)),
            tick: Math.max(11, Math.min(13, width / 44)),
            marker: Math.max(11, Math.min(13, width / 42))
        };
    }

    function formatDbLabel(value) {
        var normalized = Math.abs(value) < 0.05 ? 0 : value;
        return normalized.toFixed(1) + ' dB';
    }

    function drawAxes(ctx, canvas) {
        var metrics = getChartMetrics(canvas, {
            left: 52,
            right: 18,
            top: 18,
            bottom: 28
        });
        var axisColor = pal.ruleStrong;
        var labelColor = pal.ink3;
        var fonts = getChartFontSizes(metrics.width);

        ctx.save();
        ctx.strokeStyle = axisColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(metrics.left, metrics.midY);
        ctx.lineTo(metrics.right, metrics.midY);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(metrics.left, metrics.top);
        ctx.lineTo(metrics.left, metrics.bottom);
        ctx.stroke();

        ctx.fillStyle = labelColor;
        ctx.font = fonts.axis + 'px ' + SANS;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText('Time', metrics.right, metrics.height - 8);
        ctx.save();
        ctx.translate(18, metrics.top + metrics.plotHeight / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Amplitude', 0, 0);
        ctx.restore();
        ctx.restore();
    }

    function drawSpectrumAxes(ctx, canvas) {
        var metrics = getChartMetrics(canvas, {
            left: 52,
            right: 18,
            top: 18,
            bottom: 34
        });
        var axisColor = pal.ruleStrong;
        var labelColor = pal.ink3;
        var fonts = getChartFontSizes(metrics.width);

        ctx.save();
        ctx.strokeStyle = axisColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(metrics.left, metrics.bottom);
        ctx.lineTo(metrics.right, metrics.bottom);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(metrics.left, metrics.top);
        ctx.lineTo(metrics.left, metrics.bottom);
        ctx.stroke();

        ctx.fillStyle = labelColor;
        ctx.font = fonts.axis + 'px ' + SANS;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'alphabetic';
        ctx.save();
        ctx.translate(18, metrics.top + metrics.plotHeight / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Amplitude', 0, 0);
        ctx.restore();
        ctx.restore();
    }

    function amplitudeMax() {
        return Math.max(Math.abs(amplitude), 1);
    }


    function drawTimeDomain(ctx, canvas, buf, color) {
        var metrics = getChartMetrics(canvas, {
            left: 52,
            right: 18,
            top: 18,
            bottom: 28
        });
        var midY = metrics.midY;
        var yScale = Math.max(1, metrics.plotHeight / 2 - 12) / amplitudeMax();

        ctx.save();
        ctx.beginPath();
        for (var x = 0; x < buf.length; x++) {
            var px = metrics.left + (x / Math.max(1, buf.length - 1)) * metrics.plotWidth;
            var py = midY - buf[x] * yScale;
            if (x === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
    }

    /* The exact size of each harmonic, before and after the filter. */
    function drawSpectrum(ctx, canvas) {
        var metrics = getChartMetrics(canvas, {
            left: 52,
            right: 18,
            top: 18,
            bottom: 34
        });
        var fonts = getChartFontSizes(metrics.width);
        var maxFreq = 6;
        var parts = [];
        var largest = 0.001;
        for (var n = 1; n * frequency <= maxFreq; n++) {
            var size = window.FilterMath.harmonic(waveformSelect.value, n, amplitude, dutyCycle);
            var out = size * filter.magnitudeAt(n * frequency, 1 / timeScale);
            largest = Math.max(largest, size, out);
            parts.push([n * frequency, size, out]);
        }
        var barWidth = Math.max(2, Math.min(7, frequency / maxFreq * metrics.plotWidth * 0.3));

        ctx.save();
        parts.forEach(function(part) {
            var px = metrics.left + part[0] / maxFreq * metrics.plotWidth;
            [
                [pal.verdigris, part[1], -barWidth],
                [pal.gold, part[2], 0]
            ].forEach(function(bar) {
                var barH = bar[1] / largest * metrics.plotHeight;
                ctx.fillStyle = bar[0];
                ctx.fillRect(px + bar[2], metrics.bottom - barH, barWidth, barH);
            });
        });
        ctx.fillStyle = pal.ink3;
        ctx.font = fonts.tick + 'px ' + MONO;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (var f = 1; f <= 5; f++) {
            ctx.fillText(f + ' Hz', metrics.left + f / maxFreq * metrics.plotWidth, metrics.bottom + 14);
        }
        ctx.restore();
    }

    function drawFilterResponse(ctx, canvas) {
        var metrics = getChartMetrics(canvas, {
            left: 76,
            right: 18,
            top: 28,
            bottom: 36
        });
        var fonts = getChartFontSizes(metrics.width);
        var fs = 1 / timeScale;
        var maxFreq = 6;
        var numPoints = Math.round(metrics.plotWidth);

        var responseColor = pal.moon;
        var markerColor = pal.gold;
        var axisColor = pal.ruleStrong;
        var gridColor = pal.rule;
        var labelColor = pal.ink3;

        ctx.save();

        ctx.strokeStyle = axisColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(metrics.left, metrics.bottom);
        ctx.lineTo(metrics.right, metrics.bottom);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(metrics.left, metrics.top);
        ctx.lineTo(metrics.left, metrics.bottom);
        ctx.stroke();


        ctx.fillStyle = labelColor;
        ctx.font = fonts.axis + 'px ' + SANS;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('Gain (dB)', metrics.left, 14);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'alphabetic';


        ctx.font = fonts.tick + 'px ' + MONO;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (var f = 1; f <= 5; f++) {
            var lx = metrics.left + (f / maxFreq) * metrics.plotWidth;
            ctx.fillText(f + ' Hz', lx, metrics.bottom + 14);
        }


        var dbMin = -40;
        var dbMax = 6;
        var dbRange = dbMax - dbMin;


        ctx.strokeStyle = gridColor;
        ctx.lineWidth = 1;
        for (var db = 0; db >= dbMin; db -= 10) {
            var gy = metrics.top + (1 - (db - dbMin) / dbRange) * metrics.plotHeight;
            ctx.beginPath();
            ctx.moveTo(metrics.left, gy);
            ctx.lineTo(metrics.right, gy);
            ctx.stroke();
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            ctx.fillText(db + ' dB', metrics.left - 8, gy);
        }


        if (filter.type !== 'none') {
            ctx.save();
            ctx.beginPath();
            ctx.rect(metrics.left, metrics.top, metrics.plotWidth, metrics.plotHeight);
            ctx.clip();
            ctx.beginPath();
            for (var i = 0; i < numPoints; i++) {
                var f = (i / numPoints) * maxFreq + 0.001;
                var mag = filter.magnitudeAt(f, fs);
                var db = 20 * Math.log10(Math.max(mag, 1e-10));
                var px = metrics.left + (i / Math.max(1, numPoints - 1)) * metrics.plotWidth;
                var py = metrics.top + (1 - (db - dbMin) / dbRange) * metrics.plotHeight;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.strokeStyle = responseColor;
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.restore();


            for (var n = 1; n * frequency <= maxFreq && n <= 60; n++) {
                if (window.FilterMath.harmonic(waveformSelect.value, n, 1, dutyCycle) < 1e-6) continue;
                var gain = Math.max(filter.magnitudeAt(n * frequency, fs), 1e-10);
                var hx = metrics.left + (n * frequency / maxFreq) * metrics.plotWidth;
                var hy = metrics.top + (1 - (Math.max(dbMin, Math.min(dbMax, 20 * Math.log10(gain))) - dbMin) / dbRange) * metrics.plotHeight;
                ctx.fillStyle = pal.verdigris;
                ctx.fillRect(hx - 1, hy, 2, metrics.bottom - hy);
                ctx.fillRect(hx - 3, hy - 3, 6, 6);
            }

            var markerFreq = filter.cutoffFrequency;
            var markerMag = filter.magnitudeAt(markerFreq, fs);
            var markerDb = 20 * Math.log10(Math.max(markerMag, 1e-10));
            var mx = metrics.left + (markerFreq / maxFreq) * metrics.plotWidth;
            var my = metrics.top + (1 - (markerDb - dbMin) / dbRange) * metrics.plotHeight;

            ctx.beginPath();
            ctx.arc(mx, my, 4, 0, 2 * Math.PI);
            ctx.fillStyle = markerColor;
            ctx.fill();
            ctx.strokeStyle = markerColor;
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(mx, metrics.top);
            ctx.lineTo(mx, metrics.bottom);
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.fillStyle = labelColor;
            ctx.font = '500 ' + fonts.marker + 'px ' + MONO;
            var labelLine1 = 'fc=' + markerFreq.toFixed(1) + ' Hz';
            var labelLine2 = markerDb < -100 ? 'removed' : formatDbLabel(markerDb);
            var lineGap = 14;
            var labelWidth = Math.max(ctx.measureText(labelLine1).width, ctx.measureText(labelLine2).width);
            var labelPaddingX = 6;
            var labelPaddingY = 5;
            var labelBoxWidth = labelWidth + labelPaddingX * 2;
            var labelBoxHeight = lineGap * 2 + labelPaddingY * 2 - 2;
            var preferRight = mx < metrics.left + metrics.plotWidth * 0.62;
            var markerLabelX = preferRight ? mx + 10 : mx - 10 - labelBoxWidth;
            markerLabelX = clamp(markerLabelX, metrics.left + 6, metrics.right - labelBoxWidth - 4);
            var markerLabelY = clamp(my - labelBoxHeight - 8, metrics.top + 6, metrics.bottom - labelBoxHeight - 4);

            ctx.fillStyle = pal.panel;
            ctx.fillRect(markerLabelX, markerLabelY, labelBoxWidth, labelBoxHeight);
            ctx.strokeStyle = pal.rule;
            ctx.lineWidth = 1;
            ctx.strokeRect(markerLabelX, markerLabelY, labelBoxWidth, labelBoxHeight);

            ctx.fillStyle = pal.ink2;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(labelLine1, markerLabelX + labelPaddingX, markerLabelY + labelPaddingY + 5);
            ctx.fillText(labelLine2, markerLabelX + labelPaddingX, markerLabelY + labelPaddingY + 5 + lineGap);
        } else {

            var py0 = metrics.top + (1 - (0 - dbMin) / dbRange) * metrics.plotHeight;
            ctx.beginPath();
            ctx.moveTo(metrics.left, py0);
            ctx.lineTo(metrics.right, py0);
            ctx.strokeStyle = responseColor;
            ctx.lineWidth = 2;
            ctx.stroke();

            ctx.fillStyle = labelColor;
            ctx.font = fonts.tick + 'px ' + MONO;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('No filter active (flat 0 dB)', metrics.left + metrics.plotWidth / 2, py0 - 12);
        }
        ctx.restore();
    }


    function animate() {
        if (isPaused) {
            animationId = requestAnimationFrame(animate);
            return;
        }

        drawFrame();

        time -= (velocity / 60);
        animationId = requestAnimationFrame(animate);
    }

    function drawFrame() {
        resizeAllCanvases();


        var cW, cH;
        cW = cssWidth(inputCanvas);
        cH = cssHeight(inputCanvas);
        inputCtx.clearRect(0, 0, cW, cH);
        cW = cssWidth(filteredCanvas);
        cH = cssHeight(filteredCanvas);
        filteredCtx.clearRect(0, 0, cW, cH);
        cW = cssWidth(spectrumCanvas);
        cH = cssHeight(spectrumCanvas);
        spectrumCtx.clearRect(0, 0, cW, cH);
        cW = cssWidth(responseCanvas);
        cH = cssHeight(responseCanvas);
        responseCtx.clearRect(0, 0, cW, cH);


        var numPoints = Math.max(256, Math.round(cssWidth(inputCanvas)));
        var bufs = buildBuffers(numPoints);


        drawAxes(inputCtx, inputCanvas);
        drawTimeDomain(inputCtx, inputCanvas, bufs.input, pal.verdigris);

        drawAxes(filteredCtx, filteredCanvas);
        drawTimeDomain(filteredCtx, filteredCanvas, bufs.filtered, pal.gold);


        drawSpectrumAxes(spectrumCtx, spectrumCanvas);
        drawSpectrum(spectrumCtx, spectrumCanvas);


        drawFilterResponse(responseCtx, responseCanvas);
    }


    /* What the filter does to each part of the signal. */
    function updateHarmonics() {
        var fs = 1 / timeScale,
            rows = [],
            kept = [],
            weakened = [],
            boosted = [];
        for (var n = 1; n <= 40 && rows.length < 6; n++) {
            var size = window.FilterMath.harmonic(waveformSelect.value, n, amplitude, dutyCycle);
            if (size < 1e-6 && !(amplitude === 0 && n === 1)) continue;
            var f = n * frequency,
                r = filter.responseAt(f, fs),
                name = f.toFixed(1) + ' Hz';
            rows.push([n === 1 ? 'Fundamental' : 'Harmonic ' + n, f.toFixed(2) + ' Hz', size.toFixed(3), (100 * r.gain).toFixed(0) + '%', (size * r.gain).toFixed(3), (r.phase * 180 / Math.PI).toFixed(0) + '°']);
            (r.gain > 1.05 ? boosted : r.gain >= Math.SQRT1_2 ? kept : weakened).push(name);
        }
        var body = document.getElementById('harmonics');
        body.replaceChildren.apply(body, rows.map(function(row) {
            var tr = document.createElement('tr');
            row.forEach(function(text, i) {
                var cell = document.createElement(i ? 'td' : 'th');
                if (!i) cell.scope = 'row';
                cell.textContent = text;
                tr.append(cell);
            });
            return tr;
        }));
        var text = 'No filter is active, so the output equals the input. Choose a filter to change the mix.';
        if (filter.type !== 'none') {
            text = [
                [kept, 'Passes: '],
                [boosted, 'Boosted by resonance: '],
                [weakened, 'Cut to under 71%: ']
            ].filter(function(part) {
                return part[0].length;
            }).map(function(part) {
                return part[1] + part[0].join(', ') + '.';
            }).join(' ');
        }
        document.getElementById('harmonic-summary').textContent = text;
    }

    function updateStats() {
        updateHarmonics();
        var waveformNames = {
            'sine': 'Sine',
            'square': 'Square',
            'triangle': 'Triangle',
            'sawtooth': 'Sawtooth',
            'pulse': 'Pulse'
        };
        var filterNames = {
            'none': 'None',
            'lowpass': 'Low-Pass',
            'highpass': 'High-Pass',
            'bandpass': 'Band-Pass',
            'bandstop': 'Band-Stop'
        };

        waveformDisplay.textContent = waveformNames[waveformSelect.value] || 'Sine';
        amplitudeDisplay.textContent = amplitude.toFixed(2);
        frequencyDisplay.textContent = frequency.toFixed(2) + ' Hz';
        filterDisplay.textContent = filterNames[filterSelect.value] || 'None';

        var ft = filterSelect.value;
        if (ft === 'none') {
            cutoffDisplay.textContent = '—';
            qDisplay.textContent = '—';
        } else if (ft === 'lowpass' || ft === 'highpass') {
            cutoffDisplay.textContent = cutoffFrequency.toFixed(2) + ' Hz';
            qDisplay.textContent = filterQ.toFixed(2);
        } else {
            cutoffDisplay.textContent = centerFrequency.toFixed(2) + ' Hz';
            qDisplay.textContent = (centerFrequency / bandwidth).toFixed(2);
        }
    }

    function updateValues() {
        amplitude = parseFloat(amplitudeSlider.value);
        frequency = parseFloat(frequencySlider.value);
        phase = parseFloat(phaseSlider.value);
        dutyCycle = parseFloat(dutyCycleSlider.value);
        velocity = parseFloat(velocitySlider.value);

        amplitudeValue.textContent = amplitude.toFixed(2);
        frequencyValue.textContent = frequency.toFixed(2);
        phaseValue.textContent = phase.toFixed(2);
        dutyCycleValue.textContent = (dutyCycle * 100).toFixed(0) + '%';
        velocityValue.textContent = velocity.toFixed(2);


        if (waveformSelect.value === 'pulse') {
            dutyCycleControl.classList.remove('hidden');
        } else {
            dutyCycleControl.classList.add('hidden');
        }

        updateStats();
    }

    function updateFilterValues() {
        var filterType = filterSelect.value;

        if (filterType === 'none') {
            filterParameters.classList.add('hidden');
            filter.updateParameters('none', cutoffFrequency, 1);
        } else {
            filterParameters.classList.remove('hidden');

            if (filterType === 'lowpass' || filterType === 'highpass') {
                singleCutoff.classList.remove('hidden');
                bandParameters.classList.add('hidden');
                filterQControl.classList.remove('hidden');
                cutoffFrequency = parseFloat(cutoffFrequencySlider.value);
                cutoffFrequencyValue.textContent = cutoffFrequency.toFixed(2);
                filterQ = parseFloat(filterQSlider.value);
                filterQValue.textContent = filterQ.toFixed(2);
                filter.updateParameters(filterType, cutoffFrequency, filterQ);
            } else if (filterType === 'bandpass' || filterType === 'bandstop') {
                singleCutoff.classList.add('hidden');
                bandParameters.classList.remove('hidden');
                filterQControl.classList.add('hidden');
                centerFrequency = parseFloat(centerFrequencySlider.value);
                bandwidth = parseFloat(bandwidthSlider.value);
                centerFrequencyValue.textContent = centerFrequency.toFixed(2);
                bandwidthValue.textContent = bandwidth.toFixed(2);
                filterQ = centerFrequency / bandwidth;
                filterQValue.textContent = filterQ.toFixed(2);
                filter.updateParameters(filterType, centerFrequency, filterQ);
            }
        }

        updateStats();
    }


    var presets = {
        sine: {
            waveform: 'sine',
            amplitude: 1,
            frequency: 1,
            phase: 0,
            velocity: 1,
            dutyCycle: 0.5,
            filter: 'none'
        },
        lowpass_demo: {
            waveform: 'square',
            amplitude: 0.8,
            frequency: 0.5,
            phase: 0,
            velocity: 1,
            dutyCycle: 0.5,
            filter: 'lowpass',
            cutoff: 1.5,
            filterQ: 1
        },
        highpass_demo: {
            waveform: 'sawtooth',
            amplitude: 0.7,
            frequency: 0.8,
            phase: 0,
            velocity: 1,
            dutyCycle: 0.5,
            filter: 'highpass',
            cutoff: 2,
            filterQ: 1
        },
        bandpass_demo: {
            waveform: 'sawtooth',
            amplitude: 0.7,
            frequency: 1.5,
            phase: 1.57,
            velocity: 1.5,
            dutyCycle: 0.5,
            filter: 'bandpass',
            centerFrequency: 2,
            bandwidth: 1
        },
        notch_demo: {
            waveform: 'square',
            amplitude: 0.8,
            frequency: 0.5,
            phase: 0,
            velocity: 1,
            dutyCycle: 0.5,
            filter: 'bandstop',
            centerFrequency: 1.5,
            bandwidth: 0.5
        },
        pulse_pwm: {
            waveform: 'pulse',
            amplitude: 0.9,
            frequency: 1,
            phase: 0,
            velocity: 1,
            dutyCycle: 0.25,
            filter: 'lowpass',
            cutoff: 2.5,
            filterQ: 0.7
        }
    };

    function formatPresetName(name) {
        return name.replace(/_/g, ' ').replace(/\b\w/g, function(l) {
            return l.toUpperCase();
        });
    }

    function applyPreset(presetName) {
        var preset = presets[presetName];
        if (!preset) return;

        waveformSelect.value = preset.waveform;
        amplitudeSlider.value = preset.amplitude;
        frequencySlider.value = preset.frequency;
        phaseSlider.value = preset.phase;
        velocitySlider.value = preset.velocity;
        dutyCycleSlider.value = preset.dutyCycle;
        filterSelect.value = preset.filter;

        if (preset.cutoff) {
            cutoffFrequencySlider.value = preset.cutoff;
        }
        if (preset.filterQ) {
            filterQSlider.value = preset.filterQ;
        }
        if (preset.centerFrequency) {
            centerFrequencySlider.value = preset.centerFrequency;
        }
        if (preset.bandwidth) {
            bandwidthSlider.value = preset.bandwidth;
        }

        updateValues();
        updateFilterValues();

        presetButtons.forEach(function(btn) {
            btn.classList.toggle('active', btn.dataset.preset === presetName);
        });

        showToast(formatPresetName(presetName) + ' preset applied', 'success');
    }


    document.querySelectorAll('.card-toggle').forEach(function(toggle) {
        toggle.addEventListener('click', function() {
            var expanded = toggle.getAttribute('aria-expanded') === 'true';
            toggle.setAttribute('aria-expanded', !expanded);
        });
    });

    waveformSelect.addEventListener('change', updateValues);
    amplitudeSlider.addEventListener('input', updateValues);
    frequencySlider.addEventListener('input', updateValues);
    phaseSlider.addEventListener('input', updateValues);
    dutyCycleSlider.addEventListener('input', updateValues);
    velocitySlider.addEventListener('input', updateValues);

    filterSelect.addEventListener('change', updateFilterValues);
    cutoffFrequencySlider.addEventListener('input', updateFilterValues);
    centerFrequencySlider.addEventListener('input', updateFilterValues);
    bandwidthSlider.addEventListener('input', updateFilterValues);
    filterQSlider.addEventListener('input', updateFilterValues);

    presetButtons.forEach(function(btn) {
        btn.addEventListener('click', function() {
            applyPreset(btn.dataset.preset);
        });
    });

    resetDefaults.addEventListener('click', function() {
        applyPreset('sine');
    });

    pauseBtn.addEventListener('click', function() {
        isPaused = !isPaused;
        pauseBtn.innerHTML = isPaused ?
            '<span class="btn-text">Resume</span>' :
            '<span class="btn-text">Pause</span>';
        showToast(isPaused ? 'Animation paused' : 'Animation resumed', 'info');
    });

    resetBtn.addEventListener('click', function() {
        time = 0;
        filter.reset();
        showToast('Animation reset', 'success');
    });

    screenshotBtn.addEventListener('click', function() {
        var dpr = window.devicePixelRatio || 1;
        var w = inputCanvas.width;
        var singleH = inputCanvas.height;
        var gap = Math.round(20 * dpr);
        var combinedCanvas = document.createElement('canvas');
        combinedCanvas.width = w;
        combinedCanvas.height = singleH * 4 + gap * 3;
        var ctx = combinedCanvas.getContext('2d');

        ctx.fillStyle = pal.canvas;
        ctx.fillRect(0, 0, combinedCanvas.width, combinedCanvas.height);

        ctx.drawImage(inputCanvas, 0, 0);
        ctx.drawImage(filteredCanvas, 0, singleH + gap);
        ctx.drawImage(spectrumCanvas, 0, (singleH + gap) * 2);
        ctx.drawImage(responseCanvas, 0, (singleH + gap) * 3);

        ctx.fillStyle = pal.ink;
        ctx.font = '600 ' + Math.round(14 * dpr) + 'px ' + SANS;
        ctx.fillText('Input Signal', 10 * dpr, 20 * dpr);
        ctx.fillText('Filtered Output', 10 * dpr, singleH + gap + 20 * dpr);
        ctx.fillText('Frequency Spectrum', 10 * dpr, (singleH + gap) * 2 + 20 * dpr);
        ctx.fillText('Filter Response', 10 * dpr, (singleH + gap) * 3 + 20 * dpr);

        var link = document.createElement('a');
        link.download = 'signal-visualization.png';
        link.href = combinedCanvas.toDataURL();
        link.click();

        showToast('Screenshot saved', 'success');
    });

    document.addEventListener('keydown', function(e) {
        var activeElement = document.activeElement;
        var isInteractiveElement = activeElement.tagName === 'INPUT' ||
            activeElement.tagName === 'SELECT' ||
            activeElement.tagName === 'TEXTAREA' ||
            activeElement.isContentEditable;

        if (e.code === 'Space' && !isInteractiveElement) {
            e.preventDefault();
            pauseBtn.click();
        }
    });


    var learnToggle = document.getElementById('learn-toggle');
    if (learnToggle) {
        learnToggle.addEventListener('click', function() {
            var expanded = learnToggle.getAttribute('aria-expanded') === 'true';
            learnToggle.setAttribute('aria-expanded', !expanded);
            var content = document.getElementById('explanation-content');
            if (content) {
                content.classList.toggle('collapsed', expanded);
            }
        });
    }


    updateValues();
    updateFilterValues();
    animate();
});