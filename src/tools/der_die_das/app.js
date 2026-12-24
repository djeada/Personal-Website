(function() {
    "use strict";

    const Rules = window.DDDRules;
    const Srs = window.DDDSrs;
    const Sentences = window.DDDSentences;
    const Lookup = window.DDDLookup;
    const Daily = window.DDDDaily;
    const Lists = window.DDDLists;
    const $ = (id) => document.getElementById(id);

    const GENDERS = ["m", "f", "n"];
    const ARTICLE = {
        m: "der",
        f: "die",
        n: "das"
    };
    const GENDER_NAME = {
        m: "masculine",
        f: "feminine",
        n: "neuter"
    };
    const LEVELS = [{
        id: 1,
        name: "Essentials"
    }, {
        id: 2,
        name: "Core"
    }, {
        id: 3,
        name: "Expanding"
    }, {
        id: 4,
        name: "Advanced"
    }];
    const MODES = {
        classic: {
            name: "Classic",
            lives: 3,
            ramp: true,
            freeze: 1700
        },
        time: {
            name: "Time attack",
            clock: 60,
            penalty: 3,
            ramp: true,
            freeze: 900
        },
        practice: {
            name: "Practice",
            words: 20,
            wait: true
        },
        sentences: {
            name: "Sentences",
            words: 20,
            wait: true,
            sentences: true
        },
        daily: {
            name: "Daily ten",
            words: Daily.SIZE,
            wait: true,
            daily: true
        }
    };
    const PACES = {
        relaxed: {
            label: "Relaxed",
            fall: 9500
        },
        normal: {
            label: "Normal",
            fall: 6800
        },
        fast: {
            label: "Fast",
            fall: 4800
        }
    };
    const MEANINGS = {
        show: "Shown",
        tap: "Tap to reveal",
        off: "Off"
    };
    const MODE_ABOUT = {
        classic: "Three lives. Words fall a little faster at every level.",
        daily: "The same ten nouns for everyone. One try a day.",
        time: "One minute. A miss costs three seconds.",
        practice: "Twenty words, no lives and no clock. After a miss you read why.",
        sentences: "Fill the blank with the right article. No clock."
    };
    // A new player meets these first: things everyone knows, der, die and das in turn.
    const STARTERS = ("Mann Frau Haus Hund Katze Kind Tisch Tür Buch Apfel Milch Auto Vater Mutter Wasser " +
        "Baum Sonne Brot Stuhl Blume Bett Fisch Schule Fenster Tag Nacht Jahr Zug Lampe Zimmer").split(" ");
    const ENTER_MS = 800;
    const WORDS_PER_LEVEL = 8;
    const MAX_LIVES = 5;
    const RAMP = 0.88;
    const MIN_FALL = 1900;
    const DROP_SPEED = 7;
    const DROP_MS = 420; // an answered word lands at once, however slow the pace
    const BONUS_EVERY = 7;
    const STORE_KEY = "ddd:v2";
    const PAGE_URL = "https://adamdjellouli.com/tools/der_die_das/";
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const coarse = window.matchMedia("(pointer: coarse)");

    const els = {
        stage: $("stage"),
        canvas: $("gameCanvas"),
        announce: $("announce"),
        start: $("startScreen"),
        pause: $("pauseScreen"),
        over: $("overScreen"),
        bonus: $("bonusForm"),
        startButton: $("startButton"),
        pauseButton: $("pauseButton"),
        soundButton: $("soundButton")
    };
    const ctx = els.canvas.getContext("2d");


    function readStore() {
        try {
            const data = JSON.parse(window.localStorage.getItem(STORE_KEY) || "null");
            return data && data.v === 2 ? data : null;
        } catch (error) {
            return null;
        }
    }

    const saved = readStore() || {};
    // A first visit starts gently: slow words, meanings on the card and no typing rounds. Settings change all three.
    const firstVisit = !saved.settings;
    const state = {
        settings: Object.assign({
            mode: "classic",
            levels: [1],
            pace: firstVisit ? "relaxed" : "normal",
            meaning: firstVisit ? "show" : "tap",
            bonus: !firstVisit,
            speak: false,
            patterns: false,
            sound: true,
            articleType: "definite",
            grammaticalCase: "all"
        }, saved.settings || {}),
        ...results(saved)
    };
    let storeFailed = false;

    // Everything a player has earned, taken from this browser, another tab or an imported file. Damaged parts start empty.
    function results(data) {
        const numbers = (raw) => Object.fromEntries(Object.entries(raw && typeof raw === "object" ? raw : {}).filter(([, value]) => Number.isFinite(value)));
        return {
            progress: Srs.clean(data.progress),
            sentenceProgress: Srs.clean(data.sentenceProgress),
            best: numbers(data.best),
            totals: Object.assign({
                games: 0,
                answers: 0,
                right: 0,
                bestStreak: 0
            }, numbers(data.totals)),
            daily: Daily.clean(data.daily)
        };
    }

    function persist() {
        try {
            window.localStorage.setItem(STORE_KEY, JSON.stringify({
                v: 2,
                settings: state.settings,
                progress: state.progress,
                sentenceProgress: state.sentenceProgress,
                best: state.best,
                totals: state.totals,
                daily: state.daily
            }));
            storeFailed = false;
        } catch (error) {
            if (!storeFailed) ToolShared.showToast("This browser is not saving your progress. Its storage is full or blocked.", "error");
            storeFailed = true;
        }
    }

    // Another tab saved: take over its results, or this tab would overwrite them with older ones.
    function syncFromStore() {
        const data = readStore();
        if (!data) return;
        Object.assign(state, results(data));
        if (!entries.length) return;
        if (game && game.mode.daily && Daily.answers(state.daily, game.date).length !== game.answers) {
            if (game.status !== "over") ToolShared.showToast("You went on with today's ten in another tab.");
            leaveDaily();
        }
        renderProgress();
        refreshDay();
    }


    let entries = [];
    let byId = new Map();
    let rules = null;
    let lookup = null;

    function parseWords(data) {
        entries = data.words.map((row, rank) => {
            const [word, articles, plural, meaning, level, extra = {}] = row;
            const id = `${word}|${articles}`;
            return {
                id,
                word,
                articles,
                genders: articles.split(""),
                variants: (extra.v || "").split("").filter(Boolean),
                variantNote: extra.vn || "",
                plural,
                meaning: Lists.meaning(id, meaning),
                level,
                homograph: Boolean(extra.d),
                inf: Boolean(extra.i),
                rank
            };
        });
        byId = new Map(entries.map((entry) => [entry.id, entry]));
        rules = Rules.create(entries);
        lookup = Lookup.create(entries, rules);
    }

    function judge(entry, gender) {
        if (entry.genders.includes(gender)) return "right";
        if (entry.variants.includes(gender)) return "variant";
        return "wrong";
    }

    function phrase(entry, gender) {
        return `${ARTICLE[gender || entry.genders[0]]} ${entry.word}`;
    }

    function pluralText(entry) {
        if (entry.plural === "-") return "no plural";
        if (!entry.plural) return "";
        return `die ${entry.plural}`;
    }

    function levelName(id) {
        return (LEVELS.find((level) => level.id === id) || LEVELS[0]).name;
    }


    const Sound = (() => {
        let audio = null;

        function context() {
            const Context = window.AudioContext || window.webkitAudioContext;
            if (!Context) return null;
            if (!audio) audio = new Context();
            if (audio.state === "suspended") audio.resume();
            return audio;
        }

        function tone(freq, start, duration, type = "triangle", gain = 0.07, endFreq = 0) {
            if (!state.settings.sound) return;
            const audioContext = context();
            if (!audioContext) return;
            const t = audioContext.currentTime + start;
            const osc = audioContext.createOscillator();
            const amp = audioContext.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, t);
            if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + duration);
            amp.gain.setValueAtTime(0.0001, t);
            amp.gain.exponentialRampToValueAtTime(gain, t + 0.012);
            amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
            osc.connect(amp);
            amp.connect(audioContext.destination);
            osc.start(t);
            osc.stop(t + duration + 0.03);
        }

        return {
            unlock() {
                if (state.settings.sound) context();
            },
            right(streak) {
                const base = 523.25 * Math.pow(2, Math.min(streak, 12) / 24);
                tone(base, 0, 0.09);
                tone(base * 1.5, 0.07, 0.15);
            },
            wrong() {
                tone(220, 0, 0.26, "square", 0.045, 110);
            },
            level() {
                [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => tone(freq, i * 0.07, 0.18));
            },
            bonus() {
                [659.25, 987.77, 1318.5].forEach((freq, i) => tone(freq, i * 0.06, 0.16));
            },
            tick() {
                tone(1320, 0, 0.035, "square", 0.02);
            },
            over() {
                [392, 329.63, 261.63].forEach((freq, i) => tone(freq, i * 0.17, 0.28, "square", 0.035));
            }
        };
    })();


    const Speech = (() => {
        const synth = window.speechSynthesis;
        const listeners = [];
        let voice = null;

        function pick() {
            if (!synth) return;
            const voices = synth.getVoices();
            voice = voices.find((v) => /^de[-_]DE/i.test(v.lang) && /google|natural|premium|enhanced|neural/i.test(v.name)) ||
                voices.find((v) => /^de[-_]DE/i.test(v.lang)) ||
                voices.find((v) => /^de/i.test(v.lang)) || null;
            listeners.forEach((fn) => fn(Boolean(voice)));
        }

        if (synth && window.SpeechSynthesisUtterance) {
            pick();
            if (synth.addEventListener) synth.addEventListener("voiceschanged", pick);
        }

        return {
            onChange(fn) {
                listeners.push(fn);
                fn(Boolean(voice));
            },
            say(text) {
                if (!voice || !text) return;
                synth.cancel();
                const utterance = new SpeechSynthesisUtterance(text);
                utterance.voice = voice;
                utterance.lang = voice.lang;
                utterance.rate = 0.92;
                synth.speak(utterance);
            }
        };
    })();


    let W = 0;
    let H = 0;
    let dpr = 1;
    let colors = {};
    let background = null;

    function readColors() {
        const p = ToolShared.palette();
        const style = getComputedStyle(document.body);
        const font = (name, fallback) => style.getPropertyValue(name).trim() || fallback;
        colors = {
            canvas: p.canvas,
            grid: p.grid,
            panel: p.panel,
            panel2: p.panel2,
            rule: p.rule,
            ruleStrong: p.ruleStrong,
            ink: p.ink,
            ink2: p.ink2,
            ink3: p.ink3,
            accent: p.gold,
            onAccent: p.onGold,
            rose: p.rose,
            verdigris: p.verdigris,
            m: p.gold,
            f: p.rose,
            n: p.verdigris,
            sans: font("--g-font-sans", "sans-serif"),
            mono: font("--g-font-mono", "monospace")
        };
        background = null;
    }

    // Everything on the board grows and shrinks with it.
    function layout() {
        const compact = W < 560;
        const unit = compact ? Math.max(0.9, Math.min(1.3, W / 366, H / 470)) : Math.max(0.82, Math.min(1.7, W / 860, H / 540));
        const px = (size) => Math.round(size * unit);
        return {
            compact,
            unit,
            px,
            binH: px(compact ? 88 : 108),
            pad: px(compact ? 5 : 10),
            laneW: W / 3,
            binTop: H - px(compact ? 88 : 108),
            wordSize: px(compact ? 27 : 38),
            meaningSize: px(compact ? 14 : 17),
            metaSize: px(compact ? 12 : 13)
        };
    }

    // The game being played, or the one whose first word is waiting on the board.
    function scene() {
        return els.start.hidden ? game : ready;
    }

    function laneCenter(lane) {
        return (lane + 0.5) * (W / 3);
    }

    function laneAt(x) {
        return Math.max(0, Math.min(2, Math.floor(x / (W / 3))));
    }

    function resize() {
        const rect = els.stage.getBoundingClientRect();
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        const oldW = W;
        W = Math.max(1, Math.round(rect.width));
        H = Math.max(1, Math.round(rect.height));
        els.canvas.width = Math.round(W * dpr);
        els.canvas.height = Math.round(H * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        background = null;
        const shown = scene();
        if (shown && shown.word && oldW) {
            const scale = W / oldW;
            shown.word.x *= scale;
            shown.word.targetX *= scale;
        }
        const L = layout();
        els.stage.style.setProperty("--ddd-bins", `${L.binH}px`);
        els.stage.style.setProperty("--ddd-unit", L.unit.toFixed(3));
        placeReady(performance.now());
        draw(performance.now());
    }

    function drawBackground(L) {
        // The lanes appear with the falling word; before that they would run through the question.
        const lanes = els.start.hidden;
        if (!background || background.w !== W || background.h !== H || background.lanes !== lanes) {
            const off = document.createElement("canvas");
            off.width = Math.round(W * dpr);
            off.height = Math.round(H * dpr);
            const g = off.getContext("2d");
            g.setTransform(dpr, 0, 0, dpr, 0, 0);
            g.fillStyle = colors.canvas;
            g.fillRect(0, 0, W, H);
            g.strokeStyle = colors.grid;
            g.lineWidth = 1;
            for (let i = 1; lanes && i < 3; i++) {
                const x = Math.round(i * L.laneW) + 0.5;
                g.beginPath();
                g.moveTo(x, 0);
                g.lineTo(x, L.binTop);
                g.stroke();
            }
            background = {
                canvas: off,
                lanes,
                w: W,
                h: H
            };
        }
        ctx.drawImage(background.canvas, 0, 0, W, H);
    }

    function drawPattern(index, x, y, w, h, color) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip();
        ctx.globalAlpha = 0.22;
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 1;
        if (index === 0) {
            for (let i = 8; i < w; i += 10) {
                ctx.beginPath();
                ctx.moveTo(x + i + 0.5, y);
                ctx.lineTo(x + i + 0.5, y + h);
                ctx.stroke();
            }
        } else if (index === 1) {
            for (let dy = 6; dy < h; dy += 12) {
                for (let dx = 6; dx < w; dx += 12) ctx.fillRect(x + dx - 1.5, y + dy - 1.5, 3, 3);
            }
        } else {
            for (let i = -h; i < w + h; i += 12) {
                ctx.beginPath();
                ctx.moveTo(x + i, y);
                ctx.lineTo(x + i + h, y + h);
                ctx.stroke();
            }
        }
        ctx.restore();
    }

    function drawBins(L, now) {
        const g = scene();
        const word = g && g.word;
        const targetLane = word && g.status === "playing" ? laneAt(word.targetX) : -1;
        GENDERS.forEach((gender, i) => {
            const x = i * L.laneW + L.pad;
            const y = L.binTop + L.pad / 2;
            const w = L.laneW - L.pad * 2;
            const h = L.binH - L.pad;
            const color = colors[gender];
            const flash = g && g.flash && g.flash.lane === i && now < g.flash.until ? g.flash : null;
            const reveal = g && g.reveal && g.reveal.lane === i && now < g.reveal.until;
            const flashColor = flash ? (flash.ok ? colors.verdigris : colors.rose) : "";
            const hovered = i === hoverLane;
            const under = i === targetLane;

            ctx.fillStyle = colors.panel;
            ctx.fillRect(x, y, w, h);
            if (flash || hovered || reveal) {
                ctx.globalAlpha = flash ? 0.16 : 0.09;
                ctx.fillStyle = flash ? flashColor : reveal ? colors.verdigris : color;
                ctx.fillRect(x, y, w, h);
                ctx.globalAlpha = 1;
            } else if (under) {
                // Neutral on purpose: a coloured box under the word would look like a hint at the answer.
                ctx.fillStyle = colors.panel2;
                ctx.fillRect(x, y, w, h);
            }
            if (state.settings.patterns) drawPattern(i, x, y, w, h, color);
            ctx.strokeStyle = flash ? flashColor : reveal ? colors.verdigris : hovered ? color : under ? colors.ruleStrong : colors.rule;
            ctx.lineWidth = reveal ? 2 : 1;
            ctx.strokeRect(x + (reveal ? 1 : 0.5), y + (reveal ? 1 : 0.5), w - (reveal ? 2 : 1), h - (reveal ? 2 : 1));
            ctx.lineWidth = 1;
            ctx.fillStyle = color;
            ctx.fillRect(x, y, w, L.px(hovered || flash ? 5 : 3));

            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillStyle = colors.ink;
            ctx.font = `600 ${L.px(L.compact ? 27 : 36)}px ${colors.sans}`;
            ctx.fillText(ARTICLE[gender], x + w / 2, y + h / 2 - L.px(L.compact ? 8 : 11));
            ctx.font = `400 ${L.metaSize}px ${colors.sans}`;
            ctx.fillStyle = flash ? flashColor : reveal ? colors.verdigris : colors.ink3;
            const name = GENDER_NAME[gender];
            const label = flash ? (flash.ok ? "Right" : "Not here") : reveal ? "Here" : name[0].toUpperCase() + name.slice(1);
            ctx.fillText(label, x + w / 2, y + h / 2 + L.px(L.compact ? 18 : 23));
            if (!L.compact && !coarse.matches) {
                ctx.textAlign = "left";
                ctx.font = `500 ${L.metaSize}px ${colors.mono}`;
                ctx.fillStyle = colors.ink3;
                ctx.fillText(String(i + 1), x + L.px(11), y + L.px(19));
            }
        });
    }

    function meaningLine(word) {
        const entry = word.entry;
        if (entry.homograph) return entry.meaning;
        if (state.settings.meaning === "off") return "";
        if (state.settings.meaning === "show" || word.revealed) return entry.meaning;
        return coarse.matches ? "Tap for the meaning" : "Press M for the meaning";
    }

    function cardBox(word, L) {
        const meaning = meaningLine(word);
        ctx.font = `600 ${L.wordSize}px ${colors.sans}`;
        const wordW = ctx.measureText(word.entry.word).width;
        ctx.font = `400 ${L.meaningSize}px ${colors.sans}`;
        const meaningW = meaning ? ctx.measureText(meaning).width : 0;
        const padX = L.px(L.compact ? 16 : 26);
        const meta = SOURCE_LABEL[word.source] ? L.metaSize + L.px(6) : 0;
        const inner = Math.max(wordW, meaningW, L.px(L.compact ? 96 : 140));
        const w = Math.min(W - 12, inner + padX * 2);
        const h = L.px(L.compact ? 24 : 32) + meta + L.wordSize + (meaning ? L.meaningSize + L.px(9) : 0);
        return {
            w,
            h,
            meta,
            meaning
        };
    }

    function clampX(x, w) {
        return Math.max(w / 2 + 6, Math.min(W - w / 2 - 6, x));
    }

    function truncate(text, max) {
        if (ctx.measureText(text).width <= max) return text;
        let cut = text;
        while (cut.length > 4 && ctx.measureText(`${cut}…`).width > max) cut = cut.slice(0, -1);
        return `${cut}…`;
    }

    // Said on the card only when a word is there for a reason.
    const SOURCE_LABEL = {
        due: "Review",
        retry: "One more time",
        mistake: "You missed this one"
    };

    function drawCard(word, L, now) {
        const box = cardBox(word, L);
        word.w = box.w;
        word.h = box.h;
        const cx = clampX(word.x, box.w);
        const left = Math.round(cx - box.w / 2);
        const top = Math.round(word.y - box.h / 2);

        if (scene().status === "playing" && !calm.matches) {
            const lane = laneAt(word.targetX);
            ctx.save();
            ctx.strokeStyle = colors.ruleStrong;
            ctx.setLineDash([3, 5]);
            ctx.beginPath();
            ctx.moveTo(Math.round(laneCenter(lane)) + 0.5, top + box.h + 4);
            ctx.lineTo(Math.round(laneCenter(lane)) + 0.5, L.binTop - 2);
            ctx.stroke();
            ctx.restore();
        }

        ctx.fillStyle = colors.panel;
        ctx.fillRect(left, top, box.w, box.h);
        ctx.strokeStyle = colors.ruleStrong;
        ctx.lineWidth = 1;
        ctx.strokeRect(left + 0.5, top + 0.5, box.w - 1, box.h - 1);

        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        let y = top + L.px(L.compact ? 11 : 15);
        if (box.meta) {
            ctx.font = `400 ${L.metaSize}px ${colors.sans}`;
            ctx.fillStyle = word.source === "due" ? colors.ink3 : colors.rose;
            ctx.fillText(SOURCE_LABEL[word.source], cx, y);
            y += box.meta;
        }
        ctx.fillStyle = colors.ink;
        ctx.font = `600 ${L.wordSize}px ${colors.sans}`;
        ctx.fillText(truncate(word.entry.word, box.w - 16), cx, y);
        if (box.meaning) {
            ctx.font = `400 ${L.meaningSize}px ${colors.sans}`;
            const placeholder = !word.revealed && state.settings.meaning === "tap" && !word.entry.homograph;
            ctx.fillStyle = placeholder ? colors.ink3 : colors.ink2;
            ctx.fillText(truncate(box.meaning, box.w - 16), cx, y + L.wordSize + L.px(7));
        }
    }

    function drawCorrection(L) {
        const c = game.correction;
        const entry = c.entry;
        const gender = entry.genders[0];
        const text = phrase(entry, gender);
        ctx.font = `600 ${L.wordSize}px ${colors.sans}`;
        const textW = ctx.measureText(text).width;
        const sub = [pluralText(entry), entry.meaning].filter(Boolean).join(", ");
        ctx.font = `400 ${L.meaningSize}px ${colors.sans}`;
        const subW = ctx.measureText(sub).width;
        const w = Math.min(W - 12, Math.max(textW, subW) + L.px(44));
        const h = L.wordSize + L.meaningSize + L.metaSize + L.px(L.compact ? 34 : 44);
        const cx = clampX(laneCenter(c.lane), w);
        const top = Math.round(L.binTop - h - L.px(L.compact ? 14 : 22));
        const left = Math.round(cx - w / 2);
        ctx.fillStyle = colors.panel;
        ctx.fillRect(left, top, w, h);
        ctx.strokeStyle = colors.verdigris;
        ctx.strokeRect(left + 0.5, top + 0.5, w - 1, h - 1);
        ctx.fillStyle = colors.verdigris;
        ctx.fillRect(left, top, w, 2);

        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.font = `400 ${L.metaSize}px ${colors.sans}`;
        ctx.fillStyle = colors.ink3;
        ctx.fillText(game.mode.wait ? (coarse.matches ? "Tap to go on" : "Press Space or click to go on") : "It is", cx, top + L.px(11));
        const wordY = top + L.px(L.compact ? 16 : 19) + L.metaSize;
        ctx.font = `600 ${L.wordSize}px ${colors.sans}`;
        const articleW = ctx.measureText(`${ARTICLE[gender]} `).width;
        const start = cx - textW / 2;
        ctx.textAlign = "left";
        ctx.fillStyle = colors[gender];
        ctx.fillText(`${ARTICLE[gender]} `, start, wordY);
        ctx.fillStyle = colors.ink;
        ctx.fillText(entry.word, start + articleW, wordY);
        ctx.textAlign = "center";
        ctx.font = `400 ${L.meaningSize}px ${colors.sans}`;
        ctx.fillStyle = colors.ink2;
        ctx.fillText(truncate(sub, w - 20), cx, wordY + L.wordSize + L.px(8));
    }

    function drawEffects(g, L, now) {
        g.particles = g.particles.filter((p) => now - p.born < p.life);
        g.particles.forEach((p) => {
            const t = (now - p.born) / 1000;
            const k = 1 - (now - p.born) / p.life;
            ctx.globalAlpha = Math.max(0, k);
            ctx.fillStyle = p.color;
            ctx.fillRect(p.x + p.vx * t, p.y + p.vy * t + 260 * t * t, p.size, p.size);
        });
        ctx.globalAlpha = 1;

        g.floaters = g.floaters.filter((f) => now - f.born < 900);
        g.floaters.forEach((f) => {
            const k = (now - f.born) / 900;
            ctx.globalAlpha = 1 - k;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.font = `600 ${L.px(L.compact ? 17 : 21)}px ${colors.mono}`;
            ctx.fillStyle = f.color;
            ctx.fillText(f.text, f.x, f.y - (calm.matches ? 0 : L.px(38) * k));
        });
        ctx.globalAlpha = 1;

        if (g.banner && now < g.banner.until) {
            const k = (g.banner.until - now) / 1400;
            ctx.globalAlpha = Math.min(1, k * 3);
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.font = `600 ${L.px(L.compact ? 32 : 46)}px ${colors.sans}`;
            ctx.fillStyle = colors.ink;
            ctx.fillText(g.banner.text, W / 2, H * 0.3);
            ctx.globalAlpha = 1;
        }

        if (g.mode.clock) {
            const share = Math.max(0, g.clock / g.mode.clock);
            ctx.fillStyle = g.clock < 10 ? colors.rose : colors.accent;
            ctx.fillRect(0, 0, W * share, L.px(3));
        }
    }

    function drawHint(g, L) {
        if (g.status !== "playing" || g.correction || state.totals.answers > 3 || g.answers > 3) return;
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.font = `400 ${L.metaSize}px ${colors.sans}`;
        ctx.fillStyle = colors.ink3;
        const text = coarse.matches ? "Tap the box it belongs in" : "Click a box, or press 1, 2 or 3";
        const w = ctx.measureText(text).width + L.px(20);
        ctx.fillStyle = colors.canvas;
        ctx.fillRect((W - w) / 2, L.binTop - L.px(14) - L.metaSize, w, L.metaSize + L.px(8));
        ctx.fillStyle = colors.ink3;
        ctx.fillText(text, W / 2, L.binTop - L.px(10));
    }

    function draw(now) {
        const g = scene();
        if (g && g.mode.sentences) return;
        if (!W || !H || !colors.canvas) return;
        const L = layout();
        ctx.clearRect(0, 0, W, H);
        if (!els.start.hidden && isPlainStart()) {
            ctx.fillStyle = colors.canvas;
            ctx.fillRect(0, 0, W, H);
            return;
        }
        drawBackground(L);
        if (g && g.correction) drawCorrection(L);
        else if (g && g.word) drawCard(g.word, L, now);
        drawBins(L, now);
        if (g) {
            drawHint(g, L);
            drawEffects(g, L, now);
        }
    }


    let game = null;
    let ready = null;
    let hoverLane = -1;
    let rafId = 0;
    let lastFrame = 0;

    function buildPool(options) {
        const day = Srs.today();
        let pool;
        if (options.words) {
            pool = options.words.slice();
        } else {
            const levels = new Set(state.settings.levels);
            pool = entries.filter((entry) => levels.has(entry.level));
        }
        const due = [];
        const fresh = [];
        const seen = [];
        pool.forEach((entry) => {
            const card = Srs.card(state.progress, entry.id);
            if (!card) fresh.push(entry);
            else if (card.due <= day) due.push([entry, card]);
            else seen.push([entry, card]);
        });
        if (!options.words) {
            const rank = (entry) => {
                const place = entry.level === 1 ? STARTERS.indexOf(entry.word) : -1;
                return place < 0 ? STARTERS.length : place;
            };
            fresh.sort((a, b) => rank(a) - rank(b));
        }
        due.sort((a, b) => a[1].due - b[1].due || b[1].wrong - a[1].wrong);
        seen.sort((a, b) => a[1].step - b[1].step || a[1].due - b[1].due);
        return {
            pool,
            due: due.map(([entry]) => entry),
            fresh,
            seen: seen.map(([entry]) => entry),
            fixed: options.words && !options.adaptive ? Srs.shuffle(options.words) : null
        };
    }

    function newGame(options = {}) {
        const modeKey = MODES[options.mode || state.settings.mode] ? options.mode || state.settings.mode : "classic";
        const mode = MODES[modeKey];
        const sentencePool = mode.sentences ? options.sentences || Sentences.pool(state.settings.articleType, state.settings.grammaticalCase) : [];
        const today = Daily.dateKey();
        const dailyWords = mode.daily ? Daily.pick(entries, today) : [];
        const pools = mode.daily ? {
            pool: dailyWords,
            fixed: dailyWords.slice()
        } : mode.sentences ? {
            pool: sentencePool,
            fixed: Sentences.deck(sentencePool)
        } : buildPool(options);
        if (!pools.pool.length) return null;
        const fresh = {
            key: modeKey,
            mode,
            label: options.label || mode.name,
            source: options.source || "",
            bestKey: mode.daily ? "" : scoreKey(modeKey),
            date: mode.daily ? today : "",
            articleType: state.settings.articleType,
            pools,
            status: "playing",
            score: 0,
            lives: mode.lives || 0,
            clock: mode.clock || 0,
            streak: 0,
            bestStreak: 0,
            level: 1,
            levelProgress: 0,
            answers: 0,
            right: 0,
            spawned: 0,
            unique: new Set(),
            budget: mode.sentences ? Math.min(sentencePool.length, mode.words) : options.words ? Math.min(options.words.length, 20) : mode.words || Infinity,
            retry: [],
            recent: [],
            history: [],
            missed: new Map(),
            sinceBonus: 0,
            word: null,
            sentence: null,
            correction: null,
            flash: null,
            reveal: null,
            banner: null,
            particles: [],
            floaters: [],
            nextAt: performance.now() + 450,
            freezeUntil: 0,
            pausedAt: 0,
            started: Date.now()
        };
        if (mode.daily) restoreDaily(fresh);
        return fresh;
    }

    function restoreDaily(g) {
        Daily.answers(state.daily, g.date).forEach((answer) => {
            const entry = g.pools.fixed.shift();
            g.answers += 1;
            g.spawned += 1;
            g.unique.add(entry.id);
            g.right += answer.correct ? 1 : 0;
            g.streak = answer.correct ? g.streak + 1 : 0;
            g.bestStreak = Math.max(g.bestStreak, g.streak);
            g.history.push({
                entry,
                chosen: answer.gender,
                correct: answer.correct,
                verdict: answer.correct ? "right" : "wrong",
                source: "daily"
            });
            if (!answer.correct) g.missed.set(entry.id, {
                entry,
                chosen: answer.gender
            });
        });
        g.score = g.right;
    }

    function fallTime() {
        const base = PACES[state.settings.pace].fall;
        if (!game.mode.ramp) return base;
        return Math.max(MIN_FALL, base * Math.pow(RAMP, game.level - 1));
    }

    function pickEntry(g) {
        const pools = g.pools;
        const due = g.retry.findIndex((item) => item.at <= g.spawned);
        if (due >= 0) return {
            entry: g.retry.splice(due, 1)[0].entry,
            source: "retry"
        };
        if (g.unique.size >= g.budget) {
            if (g.retry.length) return {
                entry: g.retry.shift().entry,
                source: "retry"
            };
            return null;
        }
        const recent = new Set(g.recent);
        const lastGenders = g.recent.slice(-3).map((id) => (byId.get(id) || {}).articles);
        const ok = (entry) => entry && !recent.has(entry.id) &&
            !(lastGenders.length === 3 && lastGenders.every((a) => a === entry.articles));
        const take = (list, window) => {
            for (let tries = 0; tries < 8 && list.length; tries++) {
                const index = Math.floor(Math.random() * Math.min(window, list.length));
                if (ok(list[index]) || tries === 7) return list.splice(index, 1)[0];
            }
            return null;
        };

        if (g.mode.daily) {
            const entry = pools.fixed.shift();
            return entry ? {
                entry,
                source: "daily"
            } : null;
        }
        if (pools.fixed) {
            const entry = take(pools.fixed, pools.fixed.length);
            return entry ? {
                entry,
                source: g.source || "review"
            } : null;
        }
        if (pools.due.length && (Math.random() < 0.45 || !pools.fresh.length)) {
            const entry = take(pools.due, 4);
            if (entry) return {
                entry,
                source: "due"
            };
        }
        if (pools.fresh.length && (Math.random() < 0.75 || !pools.seen.length)) {
            const entry = take(pools.fresh, 14);
            if (entry) return {
                entry,
                source: "new"
            };
        }
        if (pools.seen.length) {
            const entry = take(pools.seen, 12);
            if (entry) {
                pools.seen.push(entry);
                return {
                    entry,
                    source: "review"
                };
            }
        }
        const any = take(pools.pool.slice(), pools.pool.length);
        return any ? {
            entry: any,
            source: "review"
        } : null;
    }

    function deal(g, pick, lane, now) {
        const word = {
            entry: pick.entry,
            source: pick.source,
            x: laneCenter(lane),
            targetX: laneCenter(lane),
            y: 0,
            w: 0,
            h: 0,
            revealed: false,
            dropping: false,
            answeredAt: null,
            born: now
        };
        const box = cardBox(word, layout());
        word.y = -box.h / 2;
        word.w = box.w;
        word.h = box.h;
        g.word = word;
        g.spawned += 1;
        g.unique.add(pick.entry.id);
        g.recent.push(pick.entry.id);
        if (g.recent.length > 12) g.recent.shift();
    }

    function announceWord(entry) {
        const meaning = entry.homograph || state.settings.meaning === "show" ? `, ${entry.meaning}` : "";
        announce(`${entry.word}${meaning}`);
    }

    function spawn(now) {
        const pick = pickEntry(game);
        if (!pick) {
            endGame("done");
            return;
        }
        deal(game, pick, Math.floor(Math.random() * 3), now);
        announceWord(pick.entry);
    }


    // Sentences have no board, and today's ten may already be played: then the start is text and a button.
    function isPlainStart() {
        const mode = state.settings.mode;
        return mode === "sentences" || (mode === "daily" && Daily.status(state.daily, Daily.dateKey()).done);
    }

    // Puts the first word of the next game on the board. Answering it starts the game.
    function prepare() {
        ready = null;
        if (entries.length && !isPlainStart()) {
            const g = newGame();
            const pick = g && pickEntry(g);
            if (pick) {
                g.status = "ready";
                g.enterAt = performance.now();
                deal(g, pick, 1, g.enterAt);
                ready = g;
            }
        }
        renderReady();
    }

    // The waiting word hangs in the space above the question and the start button.
    function placeReady(now) {
        if (!ready || els.start.hidden) return false;
        const word = ready.word;
        const L = layout();
        const box = cardBox(word, L);
        const free = L.binTop - els.start.offsetHeight;
        const rest = Math.max(box.h / 2 + L.px(10), free / 2 + L.px(6));
        const k = calm.matches ? 1 : Math.min(1, (now - ready.enterAt) / ENTER_MS);
        word.y = -box.h / 2 + (rest + box.h / 2) * (1 - Math.pow(1 - k, 3));
        return k < 1;
    }

    function renderReady() {
        if (els.start.hidden) return;
        const mode = state.settings.mode;
        const pick = coarse.matches ? "Tap" : "Click";
        const title = $("startTitle");
        const text = $("startText");
        els.start.classList.toggle("is-plain", isPlainStart());
        if (mode === "sentences") {
            const sample = Sentences.pool(state.settings.articleType, state.settings.grammaticalCase)[0];
            title.textContent = "Which article is missing?";
            text.textContent = "";
            if (sample) {
                const line = document.createElement("span");
                line.lang = "de";
                line.className = "ddd-ready-sample";
                line.textContent = `${sample.before}___${sample.after}`;
                text.append(line);
            }
        } else if (mode === "daily") {
            const now = Daily.status(state.daily, Daily.dateKey());
            title.textContent = now.done ? `You scored ${now.right} of ${Daily.SIZE} today` : `Noun ${now.answered + 1} of ${Daily.SIZE}: which box?`;
            text.textContent = now.done ? "Ten new nouns come after midnight." : `${pick} der, die or das. Your first answer counts.`;
        } else {
            title.textContent = "Which box does it belong in?";
            text.textContent = `${pick} der, die or das to begin.`;
        }
        $("startHint").hidden = coarse.matches || !ready;
        els.stage.classList.toggle("is-waiting", Boolean(ready));
        kick();
    }

    function steer(lane, drop) {
        if (!game || game.status !== "playing" || !game.word || game.word.landed) return;
        const word = game.word;
        word.targetX = laneCenter(lane);
        if (calm.matches) word.x = word.targetX;
        if (drop) dropWord();
    }

    function nudge(direction) {
        if (!game || !game.word) return;
        steer(Math.max(0, Math.min(2, laneAt(game.word.targetX) + direction)), false);
    }

    function dropWord() {
        if (!game || game.status !== "playing" || !game.word) return;
        const word = game.word;
        if (!word.dropping) {
            word.dropping = true;
            word.answeredAt = Math.max(0, word.y) / Math.max(1, layout().binTop);
        }
    }

    function update(dt, now) {
        const g = game;
        if (g.status === "frozen") {
            if (!g.mode.wait && now >= g.freezeUntil) resumeAfterCorrection(now);
            return;
        }
        if (g.status !== "playing") return;

        if (g.mode.clock) {
            const before = Math.ceil(g.clock);
            g.clock -= dt / 1000;
            if (Math.ceil(g.clock) !== before && g.clock < 5.5 && g.clock > 0) Sound.tick();
            if (g.clock <= 0) {
                g.clock = 0;
                updateHud();
                endGame("time");
                return;
            }
            updateClock();
        }

        if (!g.word) {
            if (now >= g.nextAt) spawn(now);
            return;
        }

        const L = layout();
        const word = g.word;
        if (!word.dragging) {
            const k = calm.matches ? 1 : Math.min(1, dt / 70);
            word.x += (word.targetX - word.x) * k;
            if (Math.abs(word.targetX - word.x) < 0.5) word.x = word.targetX;
        }
        const travel = L.binTop + word.h / 2;
        const fall = fallTime();
        word.y += travel * dt / (word.dropping ? Math.min(fall / DROP_SPEED, DROP_MS) : fall);
        if (word.y + word.h / 2 >= L.binTop) {
            word.y = L.binTop - word.h / 2;
            land(now);
        }
    }

    function multiplier(streak) {
        return Math.min(4, 1 + Math.floor(streak / 5));
    }

    function burst(x, y, color) {
        if (calm.matches) return;
        for (let i = 0; i < 12; i++) {
            const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
            const speed = 120 + Math.random() * 180;
            game.particles.push({
                x,
                y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                size: 3 + Math.random() * 3,
                color,
                born: performance.now(),
                life: 600 + Math.random() * 300
            });
        }
    }

    function land(now) {
        const g = game;
        const word = g.word;
        const entry = word.entry;
        const lane = laneAt(word.targetX);
        const gender = GENDERS[lane];
        const verdict = judge(entry, gender);
        const correct = verdict !== "wrong";
        const L = layout();
        const day = Srs.today();

        g.answers += 1;
        state.totals.answers += 1;
        Srs.record(state.progress, entry.id, correct, day);
        if (g.mode.daily) Daily.record(state.daily, g.date, gender, correct);
        g.history.push({
            entry,
            chosen: gender,
            correct,
            verdict,
            source: word.source
        });
        g.word = null;

        if (correct) {
            g.right += 1;
            state.totals.right += 1;
            g.streak += 1;
            g.bestStreak = Math.max(g.bestStreak, g.streak);
            const speedBonus = word.answeredAt === null ? 0 : Math.round(10 * (1 - Math.min(1, word.answeredAt)));
            const points = g.mode.daily ? 1 : (10 + speedBonus) * multiplier(g.streak);
            g.score += points;
            g.flash = {
                lane,
                ok: true,
                until: now + 520
            };
            g.floaters.push({
                text: `+${points}`,
                x: laneCenter(lane),
                y: L.binTop - 18,
                color: colors.verdigris,
                born: now
            });
            burst(laneCenter(lane), L.binTop, colors[gender]);
            Sound.right(g.streak);
            g.sinceBonus += 1;
            if (g.mode.ramp) {
                g.levelProgress += 1;
                if (g.levelProgress >= WORDS_PER_LEVEL) levelUp(now);
            }
            g.nextAt = now + 260;
            showLast(entry, gender, verdict);
            announce(`Right. ${phrase(entry, gender)}.`);
            if (state.settings.speak) Speech.say(phrase(entry, gender));
            updateHud();
            persist();
            if (state.settings.bonus && !g.mode.daily && g.sinceBonus >= BONUS_EVERY && entry.plural && entry.plural !== "-") {
                g.sinceBonus = 0;
                openBonus(entry);
            }
            return;
        }

        g.streak = 0;
        if (g.mode.lives) g.lives -= 1;
        if (g.mode.penalty) g.clock = Math.max(0, g.clock - g.mode.penalty);
        const correctLane = GENDERS.indexOf(entry.genders[0]);
        const hold = g.mode.wait ? 1e12 : g.mode.freeze;
        g.flash = {
            lane,
            ok: false,
            until: now + Math.min(hold, 1800)
        };
        g.reveal = {
            lane: correctLane,
            until: now + hold
        };
        if (g.mode.penalty) {
            g.floaters.push({
                text: `-${g.mode.penalty}s`,
                x: laneCenter(lane),
                y: L.binTop - 18,
                color: colors.rose,
                born: now
            });
        }
        const record = g.missed.get(entry.id) || {
            entry,
            chosen: gender
        };
        g.missed.set(entry.id, record);
        if (!g.mode.daily) g.retry.push({
            entry,
            at: g.spawned + 3 + Math.floor(Math.random() * 3)
        });
        g.correction = {
            entry,
            lane: correctLane
        };
        g.status = "frozen";
        g.freezeUntil = now + hold;
        Sound.wrong();
        showLast(entry, gender, verdict);
        announce(`Not ${ARTICLE[gender]}. It is ${phrase(entry)}. ${rules.explain(entry).text}`);
        if (state.settings.speak) Speech.say(phrase(entry));
        updateHud();
        persist();
    }

    function resumeAfterCorrection(now) {
        const g = game;
        if (!g || g.status !== "frozen") return;
        g.correction = null;
        g.reveal = null;
        g.flash = null;
        if (g.mode.lives && g.lives <= 0) {
            endGame("lives");
            return;
        }
        if (g.mode.clock && g.clock <= 0) {
            endGame("time");
            return;
        }
        g.status = "playing";
        g.nextAt = now + 200;
    }

    function levelUp(now) {
        game.level += 1;
        game.levelProgress = 0;
        game.banner = {
            text: `Level ${game.level}`,
            until: now + 1400
        };
        Sound.level();
        announce(`Level ${game.level}. Words fall faster.`);
    }


    function openBonus(entry) {
        game.status = "bonus";
        game.bonusEntry = entry;
        $("bonusTitle").innerHTML = "";
        $("bonusTitle").append("Plural of ");
        const word = document.createElement("span");
        word.lang = "de";
        word.className = `ddd-a-${entry.genders[0]}`;
        word.textContent = phrase(entry);
        $("bonusTitle").append(word, "?");
        $("bonusInput").value = "";
        $("bonusFeedback").textContent = "";
        $("bonusFeedback").className = "ddd-bonus-feedback";
        els.bonus.hidden = false;
        els.bonus.querySelector('button[type="submit"]').disabled = false;
        window.setTimeout(() => $("bonusInput").focus({
            preventScroll: true
        }), 30);
        updateHud();
    }

    // ae, oe, ue and ss count as ä, ö, ü and ß. Both words are spelled out, because Frauen has a real "ue".
    function normalisePlural(text) {
        return text.trim().replace(/^die\s+/i, "").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
    }

    const samePlural = (guess, plural) => normalisePlural(guess) === normalisePlural(plural);

    function closeBonus() {
        els.bonus.hidden = true;
        if (!game || game.status !== "bonus") return;
        game.status = "playing";
        game.nextAt = performance.now() + 300;
        els.stage.focus({
            preventScroll: true
        });
        updateHud();
        kick();
    }

    function submitBonus(event) {
        event.preventDefault();
        if (!game || game.status !== "bonus") return;
        const entry = game.bonusEntry;
        const guess = $("bonusInput").value;
        if (!normalisePlural(guess)) return;
        const right = samePlural(guess, entry.plural);
        const feedback = $("bonusFeedback");
        els.bonus.querySelector('button[type="submit"]').disabled = true;
        if (right) {
            game.score += 25 * multiplier(game.streak);
            let reward = "";
            if (game.mode.lives) {
                game.lives = Math.min(MAX_LIVES, game.lives + 1);
                reward = " and a life";
            } else if (game.mode.clock) {
                game.clock += 5;
                reward = " and five seconds";
            }
            feedback.textContent = `Right: die ${entry.plural}. Bonus points${reward}.`;
            feedback.className = "ddd-bonus-feedback is-right";
            Sound.bonus();
        } else {
            feedback.textContent = `It is die ${entry.plural}.`;
            feedback.className = "ddd-bonus-feedback is-wrong";
            Sound.wrong();
        }
        updateHud();
        window.setTimeout(closeBonus, right ? 900 : 1800);
    }


    function nextSentence() {
        const g = game;
        if (!g || !g.mode.sentences || !["playing", "frozen"].includes(g.status)) return;
        const due = g.retry.findIndex((item) => item.at <= g.spawned);
        let pick;
        if (due >= 0) pick = {
            entry: g.retry.splice(due, 1)[0].entry,
            source: "retry"
        };
        else if (g.unique.size < g.budget && g.pools.fixed.length) pick = {
            entry: g.pools.fixed.shift(),
            source: g.source || "new"
        };
        else if (g.retry.length) pick = {
            entry: g.retry.shift().entry,
            source: "retry"
        };
        else {
            endGame("done");
            return;
        }

        g.status = "playing";
        g.sentence = pick;
        g.spawned += 1;
        g.unique.add(pick.entry.id);
        const entry = pick.entry;
        $("sentenceCount").textContent = `${pick.source === "retry" ? "Review · " : ""}${g.unique.size} / ${g.budget}`;
        $("sentenceInstruction").textContent = `Complete the German sentence with ${entry.family === "definite" ? "a definite article (the)" : "an indefinite article (a / an)"}.`;
        const blank = document.createElement("span");
        blank.className = "ddd-sentence-blank";
        blank.id = "sentenceBlank";
        blank.setAttribute("aria-label", "missing article");
        blank.textContent = "…";
        $("sentencePrompt").replaceChildren(entry.before, blank, entry.after);
        $("sentenceTranslation").textContent = entry.translation;
        $("sentenceInput").value = "";
        $("sentenceInput").disabled = false;
        $("sentenceInput").removeAttribute("aria-invalid");
        $("sentenceCheck").disabled = false;
        $("sentenceValidation").textContent = "";
        $("sentenceFeedback").hidden = true;
        $("sentenceNext").hidden = true;
        $("sentenceNext").textContent = "Next sentence";
        const choices = $("sentenceChoices");
        choices.replaceChildren();
        Sentences.choices(g.articleType).forEach((article) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "btn ddd-sentence-choice";
            button.lang = "de";
            button.dataset.article = article;
            button.textContent = article;
            choices.appendChild(button);
        });
        updateHud();
        $("sentenceInput").focus({
            preventScroll: true
        });
        announce(`${entry.before}blank${entry.after} ${entry.translation}`);
    }

    function submitSentence(event) {
        if (event) event.preventDefault();
        const g = game;
        if (!g || !g.mode.sentences || g.status !== "playing" || !g.sentence) return;
        const input = $("sentenceInput");
        const chosen = input.value.trim().toLowerCase();
        if (!Sentences.choices(g.articleType).includes(chosen)) {
            $("sentenceValidation").textContent = "Type or choose one of the article forms below.";
            input.setAttribute("aria-invalid", "true");
            input.focus({
                preventScroll: true
            });
            return;
        }
        const {
            entry,
            source
        } = g.sentence;
        const correct = chosen === entry.answer;
        g.answers += 1;
        state.totals.answers += 1;
        g.history.push({
            entry,
            chosen,
            correct,
            source
        });
        Srs.record(state.sentenceProgress, entry.id, correct, Srs.today());
        if (correct) {
            g.right += 1;
            state.totals.right += 1;
            g.streak += 1;
            g.bestStreak = Math.max(g.bestStreak, g.streak);
            g.score += 10 * multiplier(g.streak);
            Sound.right(g.streak);
        } else {
            g.streak = 0;
            if (!g.missed.has(entry.id)) g.missed.set(entry.id, {
                entry,
                chosen
            });
            g.retry.push({
                entry,
                at: g.spawned + 3
            });
            Sound.wrong();
        }

        g.status = "frozen";
        $("sentenceBlank").textContent = Sentences.displayAnswer(entry);
        $("sentenceBlank").removeAttribute("aria-label");
        const verdict = $("sentenceVerdict");
        verdict.className = `ddd-last-verdict ${correct ? "is-right" : "is-wrong"}`;
        verdict.textContent = correct ? "Right" : `You chose ${chosen}. The answer is ${entry.answer}.`;
        $("sentenceExplanation").textContent = Sentences.explain(entry);
        $("sentenceFeedback").hidden = false;
        input.removeAttribute("aria-invalid");
        $("sentenceValidation").textContent = "";
        input.disabled = true;
        $("sentenceCheck").disabled = true;
        $("sentenceChoices").querySelectorAll("button").forEach((button) => {
            button.disabled = true;
        });
        $("sentenceNext").hidden = false;
        if (g.unique.size >= g.budget && !g.retry.length) $("sentenceNext").textContent = "See results";
        $("sentenceNext").focus({
            preventScroll: true
        });
        updateHud();
        renderRecap();
        persist();
        announce(`${verdict.textContent} ${Sentences.sentence(entry)} ${Sentences.explain(entry)}`);
    }

    function renderArticleReference() {
        const reference = $("articleReference");
        reference.replaceChildren();
        Object.entries(Sentences.FORMS).forEach(([family, cases]) => {
            const table = document.createElement("table");
            const caption = document.createElement("caption");
            caption.textContent = family === "definite" ? "Definite articles · the" : "Indefinite articles · a / an";
            table.appendChild(caption);
            const head = table.createTHead().insertRow();
            ["Case", "Masc.", "Fem.", "Neuter", "Plural"].forEach((name) => {
                const cell = document.createElement("th");
                cell.scope = "col";
                cell.textContent = name;
                head.appendChild(cell);
            });
            const body = table.createTBody();
            Object.entries(cases).forEach(([grammaticalCase, genders]) => {
                const row = body.insertRow();
                const heading = document.createElement("th");
                heading.scope = "row";
                heading.textContent = Sentences.CASES[grammaticalCase];
                row.appendChild(heading);
                ["m", "f", "n", "p"].forEach((gender) => {
                    const cell = row.insertCell();
                    cell.lang = "de";
                    cell.textContent = genders[gender] || "–";
                });
            });
            reference.appendChild(table);
        });
    }

    function pauseGame(reason, keepFocus) {
        if (!game || (game.status !== "playing" && game.status !== "frozen")) return;
        game.pausedFrom = game.status;
        game.pausedAt = performance.now();
        game.status = "paused";
        $("pauseText").textContent = reason || `${game.label} · score ${game.score}. Your game waits here.`;
        els.pause.hidden = false;
        $("sentencePanel").inert = true;
        if (!keepFocus) $("resumeButton").focus({
            preventScroll: true
        });
        updateHud();
    }

    function resumeGame() {
        if (!game || game.status !== "paused") return;
        const away = performance.now() - game.pausedAt;
        game.status = game.pausedFrom;
        game.nextAt += away;
        game.freezeUntil += away;
        if (game.flash) game.flash.until += away;
        if (game.reveal) game.reveal.until += away;
        els.pause.hidden = true;
        $("sentencePanel").inert = false;
        const focus = game.mode.sentences ? $(game.status === "frozen" ? "sentenceNext" : "sentenceInput") : els.stage;
        focus.focus({
            preventScroll: true
        });
        updateHud();
        kick();
    }


    // Without options the waiting game begins; a lane answers its first word at once.
    function startGame(options, lane) {
        if (!entries.length) return;
        Sound.unlock();
        if (!options && ready && ready.date && ready.date !== Daily.dateKey()) prepare();
        const waiting = options ? null : ready;
        const fresh = waiting || newGame(options);
        if (!fresh) return;
        ready = null;
        hoverLane = -1;
        game = fresh;
        game.options = options || {};
        if (waiting) {
            game.status = "playing";
            game.bestKey = game.mode.daily ? "" : scoreKey(game.key);
            game.word.born = performance.now();
            game.started = Date.now();
        }
        els.stage.classList.remove("is-waiting");
        $("game").classList.remove("is-setup");
        if (game.mode.daily && Daily.status(state.daily, game.date).done) {
            showDailyResult();
            return;
        }
        els.start.hidden = true;
        els.over.hidden = true;
        els.pause.hidden = true;
        els.bonus.hidden = true;
        els.stage.classList.remove("is-static");
        els.stage.classList.add("is-playing");
        const sentences = Boolean(game.mode.sentences);
        els.stage.classList.toggle("is-sentences", sentences);
        $("sentencePanel").hidden = !sentences;
        $("sentencePanel").inert = false;
        $("lastWord").hidden = sentences;
        $("keyHints").hidden = sentences;
        $("sentenceKeyHints").hidden = !sentences;
        $("hudLevelLabel").textContent = sentences ? "Sentence" : game.mode.daily ? "Word" : "Level";
        $("hudLevelBar").parentElement.hidden = sentences || Boolean(game.mode.daily);
        resize();
        $("hudLivesBox").hidden = sentences;
        $("hudTimeBox").hidden = !game.mode.clock;
        resetLast();
        renderRecap();
        updateHud();
        scrollToGame();
        if (rafId) window.cancelAnimationFrame(rafId);
        rafId = 0;
        if (sentences) {
            nextSentence();
            return;
        }
        els.stage.focus({
            preventScroll: true
        });
        if (waiting && lane !== undefined) steer(lane, true);
        else if (waiting) announceWord(game.word.entry);
        lastFrame = performance.now();
        if (!rafId) rafId = window.requestAnimationFrame(loop);
    }

    function showDailyResult() {
        game.status = "over";
        els.start.hidden = true;
        $("hudLevelLabel").textContent = "Word";
        $("hudLevelBar").parentElement.hidden = true;
        $("hudLivesBox").hidden = false;
        $("hudTimeBox").hidden = true;
        $("lastWord").hidden = true;
        $("keyHints").hidden = true;
        $("sentenceKeyHints").hidden = true;
        resetLast();
        showOver("done", 0, false);
        scrollToGame();
    }

    function endGame(reason) {
        const g = game;
        if (!g || g.status === "over") return;
        g.status = "over";
        g.word = null;
        g.correction = null;
        els.stage.classList.remove("is-playing");
        els.bonus.hidden = true;
        els.pause.hidden = true;
        $("sentencePanel").hidden = true;
        $("sentencePanel").inert = false;
        els.stage.classList.remove("is-sentences");
        state.totals.games += 1;
        state.totals.bestStreak = Math.max(state.totals.bestStreak, g.bestStreak);
        const bestKey = g.options && (g.options.words || g.options.sentences) ? "" : g.bestKey;
        const previous = bestKey ? state.best[bestKey] || 0 : 0;
        const isBest = bestKey && g.answers > 0 && g.score > previous;
        if (isBest) state.best[bestKey] = g.score;
        persist();
        if (reason !== "quit") Sound.over();
        showOver(reason, previous, isBest);
    }

    function dailyNote(g, daily) {
        const run = `Streak: ${Daily.days(Daily.streak(state.daily, g.date))}.`;
        if (g.date !== Daily.dateKey()) return daily.done ? `${run} Midnight has passed and today's ten are ready.` : "Midnight has passed, so this set is closed. Today's ten are ready.";
        if (daily.done) return `${run} Ten new nouns after midnight.`;
        if (!daily.answered) return "Nothing answered yet. Today's ten stay open until midnight.";
        return storeFailed ? "This browser cannot save your answers, so finish the ten before you leave this page." : "Your answers are kept. Finish the ten before midnight to score.";
    }

    function openSetup() {
        els.over.hidden = true;
        els.pause.hidden = true;
        els.start.hidden = false;
        $("game").classList.add("is-setup");
        els.stage.classList.remove("is-playing", "is-static", "is-sentences");
        renderSummary();
        renderModeBests();
        resize();
        prepare();
    }

    // The saved answers changed underneath today's run, so what is on screen no longer matches them.
    function leaveDaily() {
        if (!game || !game.mode.daily || !els.start.hidden) return;
        game = null;
        openSetup();
        resetLast();
        renderRecap();
        updateHud();
        draw(performance.now());
    }

    function showOver(reason, previous, isBest, again) {
        const g = game;
        const bestKey = g.options && (g.options.words || g.options.sentences) ? "" : g.bestKey;
        const daily = g.mode.daily ? Daily.status(state.daily, g.date) : null;
        const reasons = {
            lives: "Out of lives",
            time: "Time's up",
            done: daily ? g.date : g.mode.sentences ? "Round complete" : g.mode.wait || g.options.words ? "Practice complete" : "Every word played",
            quit: daily && !daily.done ? `${daily.answered} of ${Daily.SIZE} answered` : "Game ended"
        };
        $("overReason").textContent = `${reasons[reason] || "Game over"} · ${g.label}`;
        $("overTitle").textContent = daily ? `${g.right}/${daily.done ? Daily.SIZE : daily.answered || Daily.SIZE}` : String(g.score);
        const best = $("overBest");
        best.className = "ddd-over-best" + (isBest ? " is-new" : "");
        if (daily) best.textContent = dailyNote(g, daily);
        else best.textContent = !bestKey ? "Points this round" : isBest ? (previous ? `New best, up from ${previous}` : "Your first score on this setting") : `Best ${previous}`;
        const accuracy = g.answers ? Math.round((g.right / g.answers) * 100) : 0;
        const newWords = g.history.filter((h) => h.source === "new" && h.correct).length;
        fillStats($("overStats"), [
            ["Accuracy", g.answers ? `${accuracy}%` : "–"],
            [g.mode.sentences ? "Sentences" : "Words", String(g.unique.size)],
            ["Best streak", String(g.bestStreak)],
            daily ? ["Days played", String(Daily.played(state.daily))] : [g.mode.sentences ? "Cases" : g.mode.ramp ? "Level" : "New words", g.mode.sentences ? String(new Set(g.history.map((row) => row.entry.case)).size) : g.mode.ramp ? String(g.level) : String(newWords)]
        ]);
        const missed = $("overMissed");
        missed.innerHTML = "";
        const list = Array.from(g.missed.values());
        if (list.length) {
            const heading = document.createElement("h3");
            heading.textContent = list.length === 1 ? `One ${g.mode.sentences ? "sentence" : "word"} to remember` : `${list.length} ${g.mode.sentences ? "sentences" : "words"} to remember`;
            const ul = document.createElement("ul");
            list.slice(0, 6).forEach(({
                entry
            }) => {
                const li = document.createElement("li");
                const word = document.createElement("span");
                word.lang = "de";
                if (g.mode.sentences) word.textContent = Sentences.sentence(entry);
                else word.append(articleNode(entry.genders[0]), ` ${entry.word}`);
                const rule = document.createElement("span");
                rule.textContent = g.mode.sentences ? Sentences.explain(entry) : `${entry.meaning}. ${rules.explain(entry).text}`;
                li.append(word, rule);
                ul.appendChild(li);
            });
            missed.append(heading, ul);
        }
        $("mistakesButton").hidden = !list.length || Boolean(daily && !daily.done);
        const finished = Boolean(daily && daily.done);
        $("dailyShare").hidden = !finished;
        $("shareButton").hidden = !finished;
        $("shareText").textContent = finished ? Daily.shareText(state.daily, g.date, `${PAGE_URL}?daily=1`) : "";
        const newDay = Boolean(daily && g.date !== Daily.dateKey());
        $("againButton").hidden = finished && !newDay;
        $("againButton").textContent = newDay ? "Play today's ten" : !daily ? "Play again" : daily.answered ? "Continue" : "Start";
        $("setupButton").textContent = daily ? "Play another mode" : "Modes and settings";
        els.over.hidden = false;
        els.stage.classList.add("is-static");
        renderProgress();
        renderModeBests();
        updateHud();
        if (again) return;
        renderRecap();
        window.setTimeout(() => $("overTitle").focus({
            preventScroll: true
        }), 30);
        announce(`${reasons[reason] || "Game over"}. Score ${g.score}.`);
    }

    function loop(now) {
        rafId = 0;
        if (els.start.hidden && game && game.mode.sentences) return;
        const dt = Math.min(64, now - lastFrame || 16);
        lastFrame = now;
        if (els.start.hidden && game && game.status !== "over") update(dt, now);
        const entering = placeReady(now);
        draw(now);
        const animating = entering || els.start.hidden && game && (game.status === "playing" || game.status === "frozen" ||
            game.particles.length || game.floaters.length || (game.banner && now < game.banner.until));
        if (animating && !document.hidden) rafId = window.requestAnimationFrame(loop);
    }

    function kick() {
        if (els.start.hidden && game && game.mode.sentences) return;
        if (!rafId) {
            lastFrame = performance.now();
            rafId = window.requestAnimationFrame(loop);
        }
    }


    function articleNode(gender) {
        const b = document.createElement("b");
        b.className = `ddd-a-${gender}`;
        b.textContent = ARTICLE[gender];
        return b;
    }

    function fillStats(dl, rows) {
        dl.innerHTML = "";
        rows.forEach(([label, value]) => {
            const box = document.createElement("div");
            const dt = document.createElement("dt");
            const dd = document.createElement("dd");
            dt.textContent = label;
            dd.textContent = value;
            box.append(dt, dd);
            dl.appendChild(box);
        });
    }

    function announce(text) {
        els.announce.textContent = "";
        window.setTimeout(() => {
            els.announce.textContent = text;
        }, 20);
    }

    function updateHud() {
        const g = game;
        $("hudScore").textContent = g ? String(g.score) : "0";
        const lives = $("hudLives");
        lives.innerHTML = "";
        lives.classList.toggle("is-infinite", Boolean(g && !g.mode.lives));
        if (!g || g.mode.lives) {
            const count = g ? g.lives : 3;
            const slots = Math.max(3, count);
            for (let i = 0; i < slots; i++) {
                const life = document.createElement("span");
                life.className = "ddd-life" + (i >= count ? " is-lost" : "");
                lives.appendChild(life);
            }
            lives.setAttribute("aria-label", `${count} ${count === 1 ? "life" : "lives"}`);
        } else {
            lives.setAttribute("aria-label", "No limit");
        }
        $("hudStreak").textContent = g ? String(g.streak) : "0";
        const mult = g && !g.mode.daily ? multiplier(g.streak) : 1;
        $("hudMult").textContent = mult > 1 ? `x${mult}` : "";
        $("hudLevel").textContent = g ? String(g.mode.sentences || g.mode.daily ? Math.max(1, g.unique.size) : g.level) : "1";
        $("hudLevelBar").style.width = g && g.mode.ramp ? `${(g.levelProgress / WORDS_PER_LEVEL) * 100}%` : "0";
        $("hudAccuracy").textContent = g && g.answers ? `${Math.round((g.right / g.answers) * 100)}%` : "–";
        updateClock();
        const active = Boolean(g && ["playing", "frozen", "paused"].includes(g.status));
        els.pauseButton.disabled = !active;
        els.pauseButton.textContent = g && g.status === "paused" ? "Resume" : "Pause";
    }

    function updateClock() {
        const g = game;
        const time = $("hudTime");
        if (!g || !g.mode.clock) return;
        time.textContent = String(Math.ceil(g.clock));
        time.classList.toggle("is-low", g.clock < 10);
    }

    function resetLast() {
        $("lastEmpty").hidden = false;
        ["lastVerdict", "lastAnswer", "lastRule"].forEach((id) => {
            $(id).textContent = "";
        });
        $("speakButton").hidden = true;
    }

    let lastSpoken = "";

    function explainWord(entry) {
        const notes = [rules.explain(entry).text];
        if (entry.variants.length) {
            const variant = entry.variants.map((g) => ARTICLE[g]).join(", ");
            notes.push(`Standard German says ${ARTICLE[entry.genders[0]]}; ${variant} is also used (${entry.variantNote}).`);
        }
        return notes.join(" ");
    }

    function showLast(entry, chosen, verdict) {
        $("lastEmpty").hidden = true;
        const right = verdict !== "wrong";
        const verdictEl = $("lastVerdict");
        verdictEl.className = "ddd-last-verdict " + (right ? "is-right" : "is-wrong");
        verdictEl.textContent = right ? (verdict === "variant" ? "Right, regionally" : "Right") : `Not ${ARTICLE[chosen]}`;

        const answer = $("lastAnswer");
        answer.innerHTML = "";
        const gender = right ? chosen : entry.genders[0];
        const main = document.createElement("span");
        main.lang = "de";
        main.append(articleNode(gender), ` ${entry.word}`);
        answer.appendChild(main);
        const plural = pluralText(entry);
        if (plural) {
            const sep = document.createElement("span");
            sep.className = "ddd-sep";
            sep.textContent = "·";
            const pl = document.createElement("span");
            pl.lang = "de";
            pl.textContent = plural;
            answer.append(sep, pl);
        }
        const sep = document.createElement("span");
        sep.className = "ddd-sep";
        sep.textContent = "·";
        const meaning = document.createElement("span");
        meaning.className = "ddd-meaning";
        meaning.textContent = entry.meaning;
        answer.append(sep, meaning);

        $("lastRule").textContent = explainWord(entry);
        lastSpoken = phrase(entry, gender);
        $("speakButton").hidden = !speechReady;
    }


    let speechReady = false;

    function renderSetup() {
        const s = state.settings;
        document.querySelectorAll('input[name="mode"]').forEach((input) => {
            input.checked = input.value === s.mode;
        });

        const levelControl = $("levelControl");
        levelControl.innerHTML = "";
        LEVELS.forEach((level) => {
            const count = entries.filter((entry) => entry.level === level.id).length;
            const label = document.createElement("label");
            const input = document.createElement("input");
            input.type = "checkbox";
            input.value = String(level.id);
            input.checked = s.levels.includes(level.id);
            input.addEventListener("change", () => {
                const chosen = Array.from(levelControl.querySelectorAll("input:checked")).map((box) => Number(box.value));
                if (!chosen.length) {
                    input.checked = true;
                    return;
                }
                s.levels = chosen;
                persist();
                renderSummary();
                renderModeBests();
                prepare();
            });
            const span = document.createElement("span");
            span.textContent = level.name;
            const small = document.createElement("small");
            small.textContent = count.toLocaleString("en");
            span.appendChild(small);
            label.append(input, span);
            levelControl.appendChild(label);
        });

        segmented($("paceControl"), "pace", Object.entries(PACES).map(([value, pace]) => [value, pace.label]), s.pace, (value) => {
            s.pace = value;
            persist();
            renderSummary();
            renderModeBests();
        });
        segmented($("meaningControl"), "meaning", Object.entries(MEANINGS), s.meaning, (value) => {
            s.meaning = value;
            persist();
            draw(performance.now());
        });
        segmented($("articleControl"), "articleType", [
            ["definite", "Definite"],
            ["indefinite", "Indefinite"],
            ["mixed", "Mixed"]
        ], s.articleType, (value) => {
            s.articleType = value;
            persist();
            renderSummary();
            renderModeBests();
            renderReady();
        });
        $("caseControl").value = s.grammaticalCase;
        $("optBonus").checked = s.bonus;
        $("optSpeak").checked = s.speak;
        $("optPatterns").checked = s.patterns;
        renderSound();
        renderSummary();
        renderModeBests();
    }

    function renderSound() {
        els.soundButton.setAttribute("aria-pressed", String(state.settings.sound));
        $("optSound").checked = state.settings.sound;
    }

    function setSound(on) {
        state.settings.sound = on;
        renderSound();
        if (on) Sound.unlock();
        persist();
    }

    function segmented(container, name, options, current, onChange) {
        container.innerHTML = "";
        options.forEach(([value, text]) => {
            const label = document.createElement("label");
            const input = document.createElement("input");
            input.type = "radio";
            input.name = name;
            input.value = value;
            input.checked = value === current;
            input.addEventListener("change", () => onChange(value));
            const span = document.createElement("span");
            span.textContent = text;
            label.append(input, span);
            container.appendChild(label);
        });
    }

    function renderSummary() {
        if (!entries.length) return;
        const sentences = state.settings.mode === "sentences";
        const daily = state.settings.mode === "daily";
        $("nounSettings").hidden = sentences;
        $("nounSettings").classList.toggle("is-daily", daily);
        $("sentenceSettings").hidden = !sentences;
        $("modeAbout").textContent = MODE_ABOUT[state.settings.mode];
        els.startButton.textContent = sentences ? "Start sentences" : "Start game";
        if (daily) {
            const today = Daily.dateKey();
            const now = Daily.status(state.daily, today);
            const run = Daily.streak(state.daily, today);
            els.startButton.textContent = now.done ? "See today's result" : now.answered ? "Continue today's ten" : "Start today's ten";
            const parts = now.done ? [`You scored ${now.right} of ${Daily.SIZE} today. Ten new nouns come after midnight.`] :
                now.answered ? [`You have answered ${now.answered} of ${Daily.SIZE}. Your answers so far count.`] : ["Some are easy and some harder."];
            if (run) parts.push(`Streak: ${Daily.days(run)}.`);
            $("startSummary").textContent = parts.join(" ");
            return;
        }
        if (sentences) {
            const pool = Sentences.pool(state.settings.articleType, state.settings.grammaticalCase);
            const scope = state.settings.grammaticalCase === "all" ? "all four cases" : Sentences.CASES[state.settings.grammaticalCase].toLowerCase();
            $("startSummary").textContent = `${pool.length} sentences available, ${Math.min(20, pool.length)} per round, in ${scope}. Each answer explains the case; missed sentences come back.`;
            return;
        }
        const levels = new Set(state.settings.levels);
        const pool = entries.filter((entry) => levels.has(entry.level));
        const day = Srs.today();
        let due = 0;
        let fresh = 0;
        pool.forEach((entry) => {
            const card = Srs.card(state.progress, entry.id);
            if (!card) fresh += 1;
            else if (card.due <= day) due += 1;
        });
        if (firstVisit && !Object.keys(state.progress.words).length && state.settings.levels.join() === "1") {
            $("startSummary").textContent = "You start with the most common words. Missed words come back a few words later.";
            return;
        }
        const names = LEVELS.filter((level) => levels.has(level.id)).map((level) => level.name);
        const summary = $("startSummary");
        summary.innerHTML = "";
        const strong = document.createElement("strong");
        strong.textContent = `${pool.length.toLocaleString("en")} nouns`;
        summary.append(strong, ` from ${names.join(" and ")}. `);
        const parts = [];
        if (due) parts.push(`${due} due for review`);
        parts.push(`${fresh.toLocaleString("en")} you have not met yet`);
        summary.append(`${parts.join(", ")}. Missed words come back a few words later.`);
    }

    function scoreKey(mode) {
        return mode === "sentences" ? `sentences:${state.settings.articleType}:${state.settings.grammaticalCase}` : `${mode}:${state.settings.levels.join("")}:${state.settings.pace}`;
    }

    function bestFor(mode) {
        return state.best[scoreKey(mode)] || 0;
    }

    function renderModeBests() {
        const mode = state.settings.mode;
        if (mode !== "daily") {
            const best = bestFor(mode);
            $("modeBest").textContent = best ? `Best ${best}` : "";
            return;
        }
        const today = Daily.dateKey();
        const daily = Daily.status(state.daily, today);
        const run = Daily.streak(state.daily, today);
        const streak = run ? `, streak ${run}` : "";
        $("modeBest").textContent = (daily.done ? `Today ${daily.right}/${Daily.SIZE}` : daily.answered ? `${daily.answered} of ${Daily.SIZE} answered` : "Not played today") + streak;
    }


    function renderRecap() {
        const recap = $("recap");
        recap.innerHTML = "";
        $("recapSection").hidden = !(game && game.history.length);
        if (game && game.mode.sentences) {
            renderSentenceRecap(recap);
            return;
        }
        const history = game ? game.history : [];
        if (!history.length) return;
        const seen = new Map();
        history.forEach((item) => {
            const known = seen.get(item.entry.id);
            if (!known) seen.set(item.entry.id, Object.assign({}, item, {
                firstWrong: !item.correct
            }));
            else if (!item.correct) known.firstWrong = true;
        });
        const rows = Array.from(seen.values()).sort((a, b) => Number(b.firstWrong) - Number(a.firstWrong));
        const wrong = rows.filter((row) => row.firstWrong).length;

        const tools = document.createElement("div");
        tools.className = "ddd-recap-tools";
        const count = document.createElement("span");
        count.textContent = `${rows.length} words · ${rows.length - wrong} right first time · ${wrong} missed`;
        const pdf = document.createElement("button");
        pdf.type = "button";
        pdf.className = "la-link";
        pdf.textContent = "Download as PDF";
        pdf.addEventListener("click", exportPdf);
        tools.append(count, pdf);

        const list = document.createElement("ol");
        list.className = "ddd-recap-list";
        rows.forEach((row) => {
            const entry = row.entry;
            const li = document.createElement("li");
            const mark = document.createElement("span");
            mark.className = "ddd-mark" + (row.firstWrong ? " is-wrong" : "");
            mark.textContent = row.firstWrong ? "Missed" : "Right";
            const word = document.createElement("span");
            word.className = "ddd-recap-word";
            word.lang = "de";
            word.append(articleNode(entry.genders[0]), ` ${entry.word}`);
            const small = document.createElement("small");
            small.lang = "en";
            small.textContent = [pluralText(entry), entry.meaning].filter(Boolean).join(" · ");
            word.appendChild(small);
            const rule = document.createElement("span");
            rule.className = "ddd-recap-rule";
            if (row.firstWrong) {
                const chose = document.createElement("span");
                chose.className = "ddd-chose";
                chose.textContent = `You chose ${ARTICLE[row.chosen]}`;
                rule.appendChild(chose);
            }
            rule.append(rules.explain(entry).text);
            li.append(mark, word, rule);
            list.appendChild(li);
        });
        recap.append(tools, list);
    }

    function renderSentenceRecap(recap) {
        const seen = new Map();
        game.history.forEach((row) => {
            const previous = seen.get(row.entry.id);
            if (!previous || (!row.correct && previous.correct)) seen.set(row.entry.id, row);
        });
        if (!seen.size) {
            const empty = document.createElement("p");
            empty.className = "la-empty";
            empty.textContent = "Your completed sentences and their case explanations will appear here.";
            recap.appendChild(empty);
            return;
        }
        const rows = Array.from(seen.values()).sort((a, b) => Number(a.correct) - Number(b.correct));
        const count = document.createElement("p");
        const missed = rows.filter((row) => !row.correct).length;
        count.className = "ddd-recap-tools";
        count.textContent = `${rows.length} sentences · ${rows.length - missed} right first time · ${missed} missed`;
        const list = document.createElement("ol");
        list.className = "ddd-recap-list";
        rows.forEach((row) => {
            const li = document.createElement("li");
            const mark = document.createElement("span");
            mark.className = `ddd-mark${row.correct ? "" : " is-wrong"}`;
            mark.textContent = row.correct ? "Right" : "Missed";
            const sentence = document.createElement("span");
            sentence.className = "ddd-recap-word";
            sentence.lang = "de";
            sentence.textContent = Sentences.sentence(row.entry);
            const translation = document.createElement("small");
            translation.lang = "en";
            translation.textContent = row.entry.translation;
            sentence.appendChild(translation);
            const explanation = document.createElement("span");
            explanation.className = "ddd-recap-rule";
            explanation.textContent = `${row.correct ? "" : `You chose ${row.chosen}. `}${Sentences.explain(row.entry)}`;
            li.append(mark, sentence, explanation);
            list.appendChild(li);
        });
        recap.append(count, list);
    }

    function renderProgress() {
        const view = $("progressView");
        view.innerHTML = "";
        if (!entries.length) return;
        const day = Srs.today();
        let seen = 0;
        let known = 0;
        let due = 0;
        const perLevel = LEVELS.map((level) => ({
            level,
            total: 0,
            known: 0,
            learning: 0,
            weak: 0
        }));
        entries.forEach((entry) => {
            const row = perLevel[entry.level - 1];
            row.total += 1;
            const card = Srs.card(state.progress, entry.id);
            if (!card) return;
            seen += 1;
            if (card.due <= day) due += 1;
            const status = Srs.status(state.progress, entry.id, day);
            if (status === "known") {
                known += 1;
                row.known += 1;
            } else if (status === "difficult") {
                row.weak += 1;
            } else {
                row.learning += 1;
            }
        });
        const started = seen > 0 || Object.keys(state.sentenceProgress.words).length > 0;
        [$("replayMistakes"), $("exportButton"), $("resetButton")].forEach((button) => {
            button.hidden = !started;
        });
        if (!started) {
            const empty = document.createElement("p");
            empty.className = "ddd-section-lead";
            empty.textContent = "Play a round and the words you know, are learning or have missed are kept here, in this browser.";
            view.appendChild(empty);
            return;
        }
        const figures = document.createElement("dl");
        figures.className = "ddd-figures";
        fillStats(figures, [
            ["Words met", seen.toLocaleString("en")],
            ["Known", known.toLocaleString("en")],
            ["Due today", due.toLocaleString("en")],
            ["Day streak", String(Srs.streak(state.progress, day))]
        ]);
        view.appendChild(figures);

        const bars = document.createElement("div");
        bars.className = "la-bars";
        perLevel.forEach((row) => {
            const line = document.createElement("div");
            line.className = "la-bar-row";
            const name = document.createElement("span");
            name.className = "la-bar-name";
            name.textContent = `${row.level.name}`;
            const stack = document.createElement("span");
            stack.className = "ddd-stack";
            stack.setAttribute("role", "img");
            stack.setAttribute("aria-label", `${row.known} known, ${row.learning} learning, ${row.weak} recently missed, of ${row.total}`);
            [
                ["is-known", row.known],
                ["is-learning", row.learning],
                ["is-weak", row.weak]
            ].forEach(([cls, value]) => {
                const part = document.createElement("span");
                part.className = cls;
                part.style.width = `${(value / Math.max(1, row.total)) * 100}%`;
                stack.appendChild(part);
            });
            const value = document.createElement("span");
            value.className = "la-bar-value";
            value.textContent = `${row.known} / ${row.total.toLocaleString("en")}`;
            line.append(name, stack, value);
            bars.appendChild(line);
        });
        view.appendChild(bars);

        const legend = document.createElement("p");
        legend.className = "ddd-legend";
        [
            ["is-known", "Known: right several times, next review in two weeks or more"],
            ["is-learning", "Learning"],
            ["is-weak", "Missed recently"]
        ].forEach(([cls, text]) => {
            const span = document.createElement("span");
            span.className = cls;
            span.textContent = text;
            legend.appendChild(span);
        });
        view.appendChild(legend);
        const sentenceCards = Object.keys(state.sentenceProgress.words).map((id) => Srs.card(state.sentenceProgress, id));
        if (sentenceCards.length) {
            const answers = sentenceCards.reduce((sum, card) => sum + card.right + card.wrong, 0);
            const right = sentenceCards.reduce((sum, card) => sum + card.right, 0);
            const summary = document.createElement("p");
            summary.id = "sentenceProgressSummary";
            summary.className = "ddd-section-lead";
            summary.textContent = `Sentences: ${sentenceCards.length} practised · ${answers} answers · ${answers ? Math.round(right / answers * 100) : 0}% accuracy.`;
            view.appendChild(summary);
        }
        $("replayMistakes").disabled = !Srs.weakest(entries, state.progress, 1).length;
    }

    function enableRules() {
        document.querySelectorAll("#rulesView [data-rule]").forEach((button) => {
            button.disabled = false;
        });
    }

    function byLevel(list) {
        return list.slice().sort((a, b) => a.level - b.level || a.rank - b.rank);
    }

    function practiseList(id) {
        const list = Lists.byId(id);
        if (!list) return;
        const words = Lists.words(list, entries, rules, lookup.second);
        startGame({
            mode: "practice",
            // A noun with two genders is only a fair question when its meaning is on the card.
            words: byLevel(list.pairs ? words.map((entry) => Object.assign({}, entry, {
                homograph: true
            })) : words),
            adaptive: true,
            label: `Practice ${list.name}`
        });
    }

    function practiseRule(id) {
        const rule = rules.rules().find((item) => item.suffix === id);
        const group = rules.groups().find((item) => item.id === id);
        const words = rule ? rule.words : rules.wordsForRule(id);
        const exceptions = rule ? rule.exceptions : [];
        startGame({
            mode: "practice",
            words: Srs.shuffle(byLevel(words).slice(0, 40)).slice(0, 16).concat(byLevel(exceptions).slice(0, 4)),
            source: "rule",
            label: `Practice ${rule ? `-${id}` : group ? group.title : "verbs used as nouns"}`
        });
    }


    async function copyText(text, done) {
        try {
            await navigator.clipboard.writeText(text);
            ToolShared.showToast(done, "success");
        } catch (error) {
            const focused = document.activeElement;
            const box = document.createElement("textarea");
            box.value = text;
            box.className = "la-sr";
            document.body.appendChild(box);
            box.select();
            const copied = document.execCommand("copy");
            box.remove();
            if (focused) focused.focus({
                preventScroll: true
            });
            ToolShared.showToast(copied ? done : "Copying is blocked here. Select the text and copy it.", copied ? "success" : "error");
        }
    }

    function textNode(tag, className, text, lang) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (lang) node.lang = lang;
        node.textContent = text;
        return node;
    }

    function linkButton(text, onClick, lang) {
        const button = textNode("button", "la-link", text, lang);
        button.type = "button";
        button.addEventListener("click", onClick);
        return button;
    }

    function listLink(rule, href) {
        const link = textNode("a", "la-link", rule.suffix ? `All nouns in -${rule.suffix}` : "See the whole list");
        link.href = href;
        return link;
    }

    function lookupCard(entry) {
        const card = document.createElement("div");
        card.className = "ddd-lookup-card";
        const answer = document.createElement("p");
        answer.className = "ddd-lookup-answer";
        answer.lang = "de";
        answer.tabIndex = -1;
        entry.genders.forEach((gender, i) => {
            if (i) answer.append(textNode("span", "ddd-lookup-or", " or ", "en"));
            answer.append(articleNode(gender));
        });
        answer.append(` ${entry.word}`);
        const facts = document.createElement("p");
        facts.className = "ddd-lookup-facts";
        facts.append(textNode("span", "", entry.meaning));
        const plural = pluralText(entry);
        if (plural === "no plural") facts.append(textNode("span", "", "No plural"));
        else if (plural) {
            const box = textNode("span", "", "Plural: ");
            box.append(textNode("span", "", plural, "de"));
            facts.append(box);
        }
        const rule = rules.explain(entry);
        const notes = textNode("p", "ddd-lookup-rule", explainWord(entry));
        const actions = document.createElement("p");
        actions.className = "ddd-lookup-actions";
        if (speechReady) actions.append(linkButton("Hear it", () => Speech.say(phrase(entry))));
        if (rule.kind === "suffix") actions.append(linkButton(`Practise -${rule.rule.suffix}`, () => practiseRule(rule.rule.suffix)));
        if (rule.kind === "group") actions.append(linkButton(`Practise ${rule.group.title.toLowerCase()}`, () => practiseRule(rule.group.id)));
        const about = rule.rule || rule.group || {};
        const list = rule.kind === "infinitive" ? Lists.link("infinitive") : Lists.link(about.suffix || about.id);
        if (list) actions.append(listLink(about, list));
        card.append(answer, facts, notes);
        if (actions.childNodes.length) card.append(actions);
        return card;
    }

    function guessText(result) {
        const guess = result.guess;
        if (!guess) return "";
        if (guess.kind === "compound") return `If it is a compound that ends in ${guess.head.word}, it is ${ARTICLE[guess.gender]}, like ${phrase(guess.head)}.`;
        return `A guess from its ending: nouns in -${guess.rule.suffix} are ${ARTICLE[guess.gender]} in ${Rules.percent(guess.rule.share)} of ${guess.rule.total} cases here.`;
    }

    function setWordInUrl(word) {
        const url = new URL(window.location.href);
        if (word) url.searchParams.set("wort", word);
        else url.searchParams.delete("wort");
        if (url.href === window.location.href) return;
        window.history.replaceState(null, "", url);
    }

    let statusTimer = 0;

    // While someone types, a screen reader hears the answer once they pause, not after every letter.
    function sayLookup(text, wait) {
        window.clearTimeout(statusTimer);
        $("lookupStatus").textContent = "";
        statusTimer = window.setTimeout(() => {
            $("lookupStatus").textContent = text;
        }, wait);
    }

    function runLookup(typing) {
        if (!lookup) return;
        const result = lookup.find($("lookupInput").value);
        const view = $("lookupResult");
        view.innerHTML = "";
        view.hidden = result.status === "empty";
        const found = result.entries;
        const word = found.length ? found[0].word : "";
        const several = result.status !== "english" && new Set(found.map((entry) => entry.word)).size === 1 && new Set(found.map((entry) => entry.articles)).size > 1;
        let lead = "";
        if (result.status === "plural") lead = `${result.query} is a plural. All plurals take die; the singular is:`;
        if (result.status === "english") lead = `German for ${result.query}:`;
        if (several) lead = `${word} means something else with each article:`;
        if (result.status === "missing" && result.query.length >= 3) lead = `${result.query} is not among the 6,000 nouns here.`;
        if (lead) view.append(textNode("p", "ddd-lookup-lead", lead));
        const guess = result.suggestions.length && result.query.length < 5 ? "" : guessText(result);
        if (guess) {
            const line = textNode("p", "ddd-lookup-rule", guess);
            if (result.guess.kind === "suffix") line.append(" ", listLink(result.guess.rule, Lists.link(result.guess.rule.suffix)));
            view.append(line);
        }
        if (found.length) {
            const cards = document.createElement("div");
            cards.className = "ddd-lookup-cards";
            found.forEach((entry) => cards.append(lookupCard(entry)));
            view.append(cards);
        }
        if (result.suggestions.length) {
            const more = document.createElement("p");
            more.className = "ddd-lookup-more";
            more.append(textNode("span", "", found.length ? "See also" : "Did you mean"));
            result.suggestions.forEach((entry) => more.append(linkButton(entry.word, () => {
                $("lookupInput").value = entry.word;
                runLookup();
                const answer = view.querySelector(".ddd-lookup-answer");
                if (answer) answer.focus();
            }, "de")));
            view.append(more);
        }
        if (result.status === "found") {
            const link = document.createElement("p");
            link.className = "ddd-lookup-more";
            link.append(linkButton("Copy a link to this word", () => copyText(`${PAGE_URL}?wort=${encodeURIComponent(word)}`, "Link copied.")));
            if (Lists.hasPair(word, entries, lookup.second)) {
                const pairs = textNode("a", "la-link", "All nouns with two genders");
                pairs.href = "lists/two-genders.html";
                link.append(pairs);
            }
            view.append(link);
        }
        sayLookup(result.status === "missing" ? `${lead} ${guess}`.trim() :
            found.map((entry) => `${Lookup.articlesText(entry)} ${entry.word}, ${entry.meaning}`).join("; "), typing ? 700 : 50);
        setWordInUrl(result.status === "found" ? word : "");
    }

    function openLinks() {
        const params = new URLSearchParams(window.location.search);
        const word = params.get("wort");
        if (word) $("lookupInput").value = word;
        if ($("lookupInput").value) runLookup();
        if (params.has("daily")) {
            state.settings.mode = "daily";
            renderSetup();
            prepare();
        }
        if (params.has("list")) practiseList(params.get("list"));
    }

    // Midnight may have passed, or another tab may have played, while this page was open.
    function refreshDay() {
        if (!entries.length) return;
        if (!els.over.hidden && game && game.mode.daily) {
            showOver(Daily.status(state.daily, game.date).done ? "done" : "quit", 0, false, true);
            return;
        }
        if (els.start.hidden) return;
        const today = Daily.dateKey();
        renderSummary();
        renderModeBests();
        const kept = Daily.answers(state.daily, today).length;
        if (state.settings.mode === "daily" && (ready ? ready.date !== today || ready.answers !== kept : !isPlainStart())) prepare();
        else renderReady();
    }


    function loadScript(src) {
        return new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = src;
            script.onload = resolve;
            script.onerror = reject;
            document.head.appendChild(script);
        });
    }

    function latin(text) {
        return String(text).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/…/g, "...").replace(/[^\x20-\xff]/g, "");
    }

    async function exportPdf() {
        if (!game || !game.history.length) return;
        try {
            if (!window.jspdf) await loadScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js");
        } catch (error) {
            ToolShared.showToast("The PDF library could not be loaded. Check your connection and try again.", "error");
            return;
        }
        const doc = new window.jspdf.jsPDF();
        const g = game;
        const accuracy = g.answers ? Math.round((g.right / g.answers) * 100) : 0;
        doc.setFont("helvetica", "bold");
        doc.setFontSize(20);
        doc.text("Der Die Das", 20, 22);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.setTextColor(90);
        doc.text(latin(`${g.label} - ${new Date().toLocaleString("en-GB")}`), 20, 29);
        doc.text(`Score ${g.score}   Accuracy ${accuracy}%   Best streak ${g.bestStreak}   Words ${g.unique.size}`, 20, 35);
        let y = 48;
        const seen = new Map();
        g.history.forEach((item) => {
            const row = seen.get(item.entry.id) || {
                entry: item.entry,
                wrong: false,
                chosen: item.chosen
            };
            if (!item.correct) row.wrong = true;
            seen.set(item.entry.id, row);
        });
        const rows = Array.from(seen.values()).sort((a, b) => Number(b.wrong) - Number(a.wrong));
        rows.forEach((row) => {
            if (y > 275) {
                doc.addPage();
                y = 20;
            }
            const entry = row.entry;
            doc.setTextColor(row.wrong ? 180 : 20, row.wrong ? 50 : 110, row.wrong ? 50 : 70);
            doc.setFontSize(8);
            doc.text(row.wrong ? "Missed" : "Right", 20, y);
            doc.setTextColor(20);
            doc.setFontSize(11);
            doc.setFont("helvetica", "bold");
            doc.text(latin(phrase(entry)), 40, y);
            doc.setFont("helvetica", "normal");
            doc.setFontSize(9);
            doc.setTextColor(80);
            doc.text(latin([pluralText(entry), entry.meaning].filter(Boolean).join(" - ")), 95, y);
            const rule = doc.splitTextToSize(latin(rules.explain(entry).text), 150);
            doc.setTextColor(120);
            doc.text(rule, 40, y + 5);
            y += 9 + rule.length * 4;
        });
        doc.setFontSize(8);
        doc.setTextColor(150);
        doc.text("adamdjellouli.com/tools/der_die_das", 20, 290);
        doc.save(`der-die-das-${new Date().toISOString().slice(0, 10)}.pdf`);
    }

    function exportProgress() {
        const blob = new Blob([JSON.stringify({
            v: 2,
            exported: new Date().toISOString(),
            settings: state.settings,
            progress: state.progress,
            sentenceProgress: state.sentenceProgress,
            best: state.best,
            totals: state.totals,
            daily: state.daily
        })], {
            type: "application/json"
        });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = `der-die-das-progress-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    }

    function importProgress(file) {
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const data = JSON.parse(String(reader.result));
                if (!data || data.v !== 2 || !data.progress || !data.progress.words || typeof data.progress.words !== "object") throw new Error("format");
                const daily = Daily.merge(state.daily, data.daily);
                Object.assign(state, results(data), {
                    daily
                });
                leaveDaily();
                persist();
                renderProgress();
                renderSummary();
                renderModeBests();
                prepare();
                ToolShared.showToast(`Imported progress for ${Object.keys(state.progress.words).length} words and ${Object.keys(state.sentenceProgress.words).length} sentences.`, "success");
            } catch (error) {
                ToolShared.showToast("That file is not a Der Die Das progress export.", "error");
            }
        };
        reader.readAsText(file);
    }

    function resetProgress() {
        if (!window.confirm("Forget your word and sentence progress, best scores, daily results and streak? This cannot be undone.")) return;
        Object.assign(state, results({}));
        leaveDaily();
        persist();
        renderProgress();
        renderSummary();
        renderModeBests();
        prepare();
    }


    function scrollToGame() {
        const nav = document.querySelector("nav");
        const offset = (nav ? nav.getBoundingClientRect().height : 0) + 12;
        const top = $("hud").getBoundingClientRect().top + window.scrollY - offset;
        if (Math.abs(window.scrollY - top) > 4) {
            window.scrollTo({
                top: Math.max(0, top),
                behavior: calm.matches ? "auto" : "smooth"
            });
        }
    }

    function isTyping(target) {
        return target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable);
    }

    function onKey(event) {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.target && event.target.closest && event.target.closest("#lookup")) return;
        const key = event.key;
        if (!els.bonus.hidden) {
            if (key === "Escape") {
                event.preventDefault();
                closeBonus();
            }
            return;
        }
        if (game && game.mode.sentences && els.start.hidden && els.over.hidden) {
            if (key === "Escape") {
                event.preventDefault();
                if (game.status === "paused") resumeGame();
                else pauseGame();
                return;
            }
            if (game.status !== "paused") {
                const nativeControl = event.target && event.target.closest("button, a, summary");
                if (key === "Enter" && !event.repeat && game.status === "frozen" && !nativeControl) {
                    event.preventDefault();
                    nextSentence();
                }
                return;
            }
        }
        const lane = {
            "1": 0,
            "2": 1,
            "3": 2
        } [key];
        const choosing = !els.start.hidden && (key === "Enter" || lane !== undefined) && $("game").contains(event.target) && /^(radio|checkbox)$/.test(event.target.type);
        if (isTyping(event.target) && !choosing) return;
        const onButton = event.target && event.target.closest && event.target.closest("button, a, label, summary");

        if (!els.start.hidden) {
            if (lane !== undefined && ready) {
                event.preventDefault();
                startGame(undefined, lane);
                return;
            }
            if (key === "Enter" && (choosing || !onButton) && !els.startButton.disabled) {
                event.preventDefault();
                startGame();
            }
            return;
        }
        if (!els.over.hidden) {
            if (key === "Enter" && !onButton) {
                event.preventDefault();
                startGame(game && game.options);
            }
            return;
        }
        if (!game) return;
        if (game.status === "paused") {
            if (["Escape", "p", "P", " ", "Enter"].includes(key) && !(onButton && (key === " " || key === "Enter"))) {
                event.preventDefault();
                resumeGame();
            }
            return;
        }
        if (game.status === "frozen") {
            if ([" ", "Enter", "1", "2", "3", "ArrowDown"].includes(key)) {
                event.preventDefault();
                resumeAfterCorrection(performance.now());
                return;
            }
        }
        if (lane !== undefined) {
            event.preventDefault();
            steer(lane, true);
            return;
        }
        switch (key) {
            case "ArrowLeft":
                event.preventDefault();
                nudge(-1);
                break;
            case "ArrowRight":
                event.preventDefault();
                nudge(1);
                break;
            case "ArrowDown":
            case " ":
                event.preventDefault();
                dropWord();
                break;
            case "m":
            case "M":
                if (game.word) game.word.revealed = true;
                break;
            case "s":
            case "S":
                if (game.word) Speech.say(game.word.entry.word);
                break;
            case "Escape":
            case "p":
            case "P":
                event.preventDefault();
                pauseGame();
                break;
        }
    }

    let pointer = null;
    let lastTap = 0;

    function pointerPos(event) {
        const rect = els.canvas.getBoundingClientRect();
        return {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top
        };
    }

    function setHover(lane) {
        if (lane === hoverLane) return;
        hoverLane = lane;
        els.canvas.classList.toggle("is-over-box", lane >= 0);
        if (!rafId) draw(performance.now());
    }

    function onHover(event) {
        if (event.pointerType !== "mouse") return;
        const p = pointerPos(event);
        const live = els.start.hidden ? game && game.status === "playing" : ready;
        setHover(live && p.y >= layout().binTop ? laneAt(p.x) : -1);
    }

    // On the waiting board a click answers, so a finger can still scroll the page past it.
    function onBoardClick(event) {
        if (els.start.hidden || !ready) return;
        const p = pointerPos(event);
        const word = ready.word;
        if (p.y >= layout().binTop) {
            startGame(undefined, laneAt(p.x));
        } else if (Math.abs(p.x - word.x) <= word.w / 2 && Math.abs(p.y - word.y) <= word.h / 2) {
            word.revealed = true;
            draw(performance.now());
        }
    }

    function onPointerDown(event) {
        if (!game || !els.start.hidden) return;
        if (game.status === "frozen") {
            resumeAfterCorrection(performance.now());
            return;
        }
        if (game.status !== "playing") return;
        const p = pointerPos(event);
        const L = layout();
        if (p.y >= L.binTop) {
            steer(laneAt(p.x), true);
            return;
        }
        const word = game.word;
        const now = performance.now();
        const onCard = word && Math.abs(p.x - clampX(word.x, word.w)) <= word.w / 2 && Math.abs(p.y - word.y) <= word.h / 2 + 6;
        pointer = {
            id: event.pointerId,
            x: p.x,
            y: p.y,
            t: now,
            onCard,
            offset: onCard ? p.x - word.x : 0,
            moved: false
        };
        if (now - lastTap < 300 && !onCard) dropWord();
        lastTap = now;
        els.canvas.setPointerCapture(event.pointerId);
    }

    function onPointerMove(event) {
        if (!pointer || pointer.id !== event.pointerId || !game || !game.word || game.status !== "playing") return;
        const p = pointerPos(event);
        const dx = p.x - pointer.x;
        const dy = p.y - pointer.y;
        if (Math.abs(dx) > 6 || Math.abs(dy) > 6) pointer.moved = true;
        if (pointer.onCard && pointer.moved) {
            const word = game.word;
            word.dragging = true;
            word.x = clampX(p.x - pointer.offset, word.w);
            word.targetX = laneCenter(laneAt(p.x));
        }
        if (dy > 50 && dy > Math.abs(dx) * 1.5 && performance.now() - pointer.t < 400) dropWord();
    }

    function onPointerUp(event) {
        if (!pointer || pointer.id !== event.pointerId) return;
        const p = pointerPos(event);
        const word = game && game.word;
        if (word && game.status === "playing") {
            const dx = p.x - pointer.x;
            const dy = p.y - pointer.y;
            if (pointer.onCard && !pointer.moved) {
                word.revealed = true;
            } else if (word.dragging) {
                word.dragging = false;
            } else if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) && performance.now() - pointer.t < 500) {
                nudge(dx > 0 ? 1 : -1);
            }
        }
        pointer = null;
    }


    function bind() {
        $("modeControl").addEventListener("change", (event) => {
            if (event.target.name !== "mode") return;
            state.settings.mode = event.target.value;
            persist();
            renderSummary();
            renderModeBests();
            prepare();
        });
        $("caseControl").addEventListener("change", (event) => {
            state.settings.grammaticalCase = event.target.value;
            persist();
            renderSummary();
            renderModeBests();
            renderReady();
        });
        $("sentenceForm").addEventListener("submit", submitSentence);
        $("sentenceNext").addEventListener("click", nextSentence);
        $("sentenceChoices").addEventListener("click", (event) => {
            const button = event.target.closest("button[data-article]");
            if (!button || button.disabled) return;
            $("sentenceInput").value = button.dataset.article;
            submitSentence();
        });
        $("optBonus").addEventListener("change", (event) => {
            state.settings.bonus = event.target.checked;
            persist();
        });
        $("optSpeak").addEventListener("change", (event) => {
            state.settings.speak = event.target.checked;
            persist();
        });
        $("optPatterns").addEventListener("change", (event) => {
            state.settings.patterns = event.target.checked;
            persist();
            draw(performance.now());
        });
        els.startButton.addEventListener("click", () => startGame());
        els.pauseButton.addEventListener("click", () => {
            if (game && game.status === "paused") resumeGame();
            else pauseGame();
        });
        els.soundButton.addEventListener("click", () => setSound(!state.settings.sound));
        $("optSound").addEventListener("change", (event) => setSound(event.target.checked));
        $("shareButton").addEventListener("click", () => copyText($("shareText").textContent, "Result copied. Paste it anywhere."));
        $("rulesView").addEventListener("click", (event) => {
            const button = event.target.closest("[data-rule]");
            if (button) practiseRule(button.dataset.rule);
        });
        $("lookupForm").addEventListener("submit", (event) => {
            event.preventDefault();
            runLookup();
        });
        $("lookupInput").addEventListener("input", ToolShared.debounce(() => runLookup(true), 120));
        $("lookupInput").addEventListener("focus", () => pauseGame("Paused while you look up a word.", true));
        window.addEventListener("focus", refreshDay);
        window.addEventListener("storage", (event) => {
            if (event.key === STORE_KEY) syncFromStore();
        });
        window.addEventListener("pageshow", (event) => {
            if (event.persisted) syncFromStore();
        });
        $("resumeButton").addEventListener("click", resumeGame);
        $("quitButton").addEventListener("click", () => endGame("quit"));
        $("againButton").addEventListener("click", () => startGame(game && game.options));
        $("mistakesButton").addEventListener("click", () => {
            if (!game) return;
            if (game.mode.sentences) {
                startGame({
                    mode: "sentences",
                    sentences: Array.from(game.missed.values()).map((item) => item.entry),
                    source: "mistake",
                    label: "Sentence mistakes"
                });
                return;
            }
            const words = Array.from(game.missed.values()).map((item) => item.entry);
            startGame({
                mode: "practice",
                words,
                source: "mistake",
                label: "Your mistakes"
            });
        });
        $("setupButton").addEventListener("click", () => {
            openSetup();
            els.startButton.focus({
                preventScroll: true
            });
        });
        $("replayMistakes").addEventListener("click", () => {
            const words = Srs.weakest(entries, state.progress, 20);
            if (!words.length) return;
            startGame({
                mode: "practice",
                words,
                source: "mistake",
                label: "Your mistakes"
            });
        });
        $("speakButton").addEventListener("click", () => Speech.say(lastSpoken));
        els.bonus.addEventListener("submit", submitBonus);
        $("bonusSkip").addEventListener("click", closeBonus);
        $("exportButton").addEventListener("click", exportProgress);
        $("importInput").addEventListener("change", (event) => {
            const file = event.target.files && event.target.files[0];
            if (file) importProgress(file);
            event.target.value = "";
        });
        $("resetButton").addEventListener("click", resetProgress);

        window.addEventListener("keydown", onKey);
        els.canvas.addEventListener("pointerdown", onPointerDown);
        els.canvas.addEventListener("pointermove", onPointerMove);
        els.canvas.addEventListener("pointermove", onHover);
        els.canvas.addEventListener("pointerleave", () => setHover(-1));
        els.canvas.addEventListener("click", onBoardClick);
        els.canvas.addEventListener("pointerup", onPointerUp);
        els.canvas.addEventListener("pointercancel", onPointerUp);
        els.stage.tabIndex = -1;

        document.addEventListener("visibilitychange", () => {
            if (document.hidden) pauseGame("Paused while you were away.");
            else refreshDay();
        });
        window.addEventListener("blur", () => pauseGame("Paused while you were away."));
        const onResize = ToolShared.debounce(resize, 80);
        window.addEventListener("resize", onResize);
        if ("ResizeObserver" in window) new ResizeObserver(onResize).observe(els.stage);
        ToolShared.onThemeChange(() => {
            readColors();
            draw(performance.now());
        });
        Speech.onChange((ready) => {
            speechReady = ready;
            $("optSpeakRow").hidden = !ready;
            if (!ready && state.settings.speak) state.settings.speak = false;
            if ($("lastAnswer").textContent) $("speakButton").hidden = !ready;
            if ($("lookupInput").value) runLookup();
        });
        const kickLoop = () => {
            if (game && game.status !== "over") kick();
        };
        document.addEventListener("visibilitychange", kickLoop);
        let day = Daily.dateKey();
        window.setInterval(() => {
            if (day !== Daily.dateKey()) {
                day = Daily.dateKey();
                refreshDay();
            }
            if (game && (game.status === "playing" || game.status === "frozen") && !rafId) kick();
        }, 500);
    }

    async function init() {
        readColors();
        resize();
        bind();
        updateHud();
        try {
            const response = await fetch("words.json");
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            parseWords(await response.json());
        } catch (error) {
            $("loadState").textContent = "The word list could not be loaded. Refresh the page to try again.";
            $("lookupResult").hidden = false;
            $("lookupResult").textContent = "The word list could not be loaded. Refresh the page to try again.";
            return;
        }
        $("loadState").hidden = true;
        els.startButton.disabled = false;
        renderSetup();
        renderArticleReference();
        renderProgress();
        enableRules();
        prepare();
        openLinks();
    }

    window.DDDGame = {
        samePlural,
        ready: () => ready ? {
            word: ready.word.entry.word,
            articles: ready.word.entry.articles,
            card: [ready.word.y - ready.word.h / 2, ready.word.y + ready.word.h / 2],
            bins: layout().binTop,
            settled: calm.matches || performance.now() - ready.enterAt > ENTER_MS
        } : null,
        snapshot() {
            if (!game) return null;
            return {
                mode: game.key,
                status: game.status,
                word: game.word ? game.word.entry.word : null,
                articles: game.word ? game.word.entry.articles : null,
                source: game.word ? game.word.source : game.sentence ? game.sentence.source : null,
                sentence: game.mode.sentences && game.sentence ? {
                    id: game.sentence.entry.id,
                    prompt: `${game.sentence.entry.before}___${game.sentence.entry.after}`,
                    answer: game.sentence.entry.answer,
                    case: game.sentence.entry.case,
                    gender: game.sentence.entry.gender,
                    family: game.sentence.entry.family
                } : null,
                budget: game.budget,
                score: game.score,
                lives: game.lives,
                clock: game.clock,
                streak: game.streak,
                level: game.level,
                answers: game.answers,
                right: game.right,
                bonus: game.status === "bonus" ? game.bonusEntry.plural : null
            };
        }
    };

    init();
})();