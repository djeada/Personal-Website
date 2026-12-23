// Printable sheets made from the game's own letters, words and pictures.
document.addEventListener("DOMContentLoaded", async () => {
    "use strict";

    const root = document.getElementById("phonics-sheets");
    const language = root.dataset.pageLanguage;
    const base = root.dataset.base;
    const all = window.PhonicsContent;
    const lang = all[language];
    const strings = window.PhonicsStrings[language];
    const rtl = Boolean(lang.rtl);
    const $ = (id) => document.getElementById(id);
    const t = (key, vars = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => vars[name]);
    const {
        LEFT,
        RIGHT,
        INK,
        TRACE,
        escape
    } = window.PhonicsPaper;
    const paper = window.PhonicsPaper.create({
        rtl,
        base,
        t
    });
    const {
        at,
        heights,
        measure,
        text,
        label,
        guides,
        picture,
        page,
        tracingRow
    } = paper;

    const letters = all.itemsOf(language, "letters", "letters").flat();
    const groups = all.itemsOf(language, "words", "words");
    const spelled = (word) => lang.spelling?.[word] ?? word;
    const TYPES = ["trace", "write", "match"];
    const choice = {
        type: "trace",
        letters: new Set(all.itemsOf(language, "letters", "letters")[0]),
        groups: new Set([0])
    };

    /* ---------- The three kinds of sheet ---------- */
    function traceSheet(letter) {
        const [word, position] = lang.sounds[letter];
        const rows = [];
        const add = (value, options = {}) => rows.push({
            value,
            options
        });
        let title = letter;
        if (rtl) {
            // The shapes a letter takes when it joins its neighbours. Some letters never join the next one.
            const joins = !lang.nonJoining.includes(letter);
            add(letter, {
                name: "form_alone"
            });
            if (joins) {
                add(`${letter}\u0640`, {
                    name: "form_start"
                });
                add(`\u0640${letter}\u0640`, {
                    name: "form_middle"
                });
            }
            add(`\u0640${letter}`, {
                name: "form_end"
            });
            add(letter, {
                model: false,
                copies: 3
            });
            if (!joins) add(`\u0640${letter}`, {
                model: false,
                copies: 3
            });
        } else {
            // Letter groups that never start a word have no capital.
            const capital = letter.length === 1 || position === "start" ? letter[0].toUpperCase() + letter.slice(1) : "";
            if (capital) {
                title = `${capital} ${letter}`;
                add(capital);
                add(capital, {
                    model: false,
                    copies: 3
                });
            }
            add(letter);
            if (!capital) add(letter, {
                model: false
            });
            add(letter, {
                model: false,
                copies: 3
            });
        }
        add(spelled(word));
        while (rows.length < 7) add("");
        const size = (rtl ? 215 : 205) / (heights.tall + heights.deep);
        const first = 850 + heights.tall * size;
        const titleBox = measure(title);
        const titleSize = Math.min(rtl ? 330 : 400, 900 / titleBox.width);
        return page("trace", [title, spelled(word)],
            text(title, at(LEFT + 40), 690, titleSize, {
                anchor: "start"
            }) +
            picture(lang.pictures[word], RIGHT - 380, 340, 330) +
            text(spelled(word), at(RIGHT - 215), 760, 92) +
            rows.map((row, i) => {
                const baseline = first + i * 285;
                const name = row.options.name ? label(t(row.options.name), LEFT, baseline - heights.tall * size - 16, 40) : "";
                return name + (row.value ? tracingRow(row.value, baseline, size, row.options) : guides(baseline, size, LEFT, RIGHT));
            }).join(""));
    }

    function writeSheet(words) {
        const fit = 700 / Math.max(...words.map((word) => measure(spelled(word)).width));
        const size = Math.min(230 / (heights.tall + heights.deep), fit);
        return page("write", words.map(spelled), words.map((word, i) => {
            const top = 400 + i * 400;
            const baseline = top + 60 + heights.tall * size;
            return picture(lang.pictures[word], LEFT, top, 310) +
                guides(baseline, size, LEFT + 370, RIGHT) +
                text(spelled(word), at(LEFT + 400), baseline, size, {
                    fill: TRACE,
                    anchor: "start"
                });
        }).join(""));
    }

    function matchSheet(words) {
        const size = Math.min(150, 760 / Math.max(...words.map((word) => measure(spelled(word)).width)));
        // A fixed mix without a pair on the same row, so a shared link always prints the same sheet.
        const half = Math.ceil(words.length / 2);
        const mixed = words.map((_, i) => words[(i * (words.length % 2 ? 2 : 1) + half) % words.length]);
        const order = new Set(mixed).size === words.length && mixed.every((word, i) => word !== words[i]) ? mixed : [...words.slice(1), words[0]];
        const dot = (x, y) => `<circle cx="${at(x)}" cy="${y}" r="14" fill="${INK}"/>`;
        return page("match", words.map(spelled), words.map((word, i) => {
            const middle = 560 + i * 400;
            return text(spelled(word), at(LEFT + 20), middle + size * 0.3, size, {
                    anchor: "start"
                }) +
                dot(LEFT + 880, middle) +
                dot(RIGHT - 400, middle) +
                picture(lang.pictures[order[i]], RIGHT - 340, middle - 160, 320);
        }).join(""));
    }
    // Splits the words evenly, so the last page never holds a single leftover.
    function pagesOf(words, most = 6) {
        const pages = Math.ceil(words.length / most);
        return Array.from({
            length: pages
        }, (_, i) => words.slice(Math.round((i * words.length) / pages), Math.round(((i + 1) * words.length) / pages)));
    }

    /* ---------- Choosing ---------- */
    function readAddress() {
        const params = new URLSearchParams(location.hash.slice(1));
        if (TYPES.includes(params.get("type"))) choice.type = params.get("type");
        if (!params.has("items")) return;
        const items = params.get("items").split(",").filter(Boolean);
        if (choice.type === "trace") choice.letters = new Set(items.filter((item) => letters.includes(item)));
        else choice.groups = new Set(items.map((item) => Number(item) - 1).filter((index) => groups[index]));
    }

    function writeAddress() {
        const items = choice.type === "trace" ? letters.filter((letter) => choice.letters.has(letter)) : [...choice.groups].sort((a, b) => a - b).map((index) => index + 1);
        history.replaceState(null, "", `#type=${choice.type}&items=${items.map(encodeURIComponent).join(",")}`);
    }

    function draw() {
        const words = [...choice.groups].sort((a, b) => a - b).flatMap((index) => groups[index]);
        const sheets = choice.type === "trace" ? letters.filter((letter) => choice.letters.has(letter)).map(traceSheet) :
            words.length ? pagesOf(words).map(choice.type === "write" ? writeSheet : matchSheet) : [];
        $("sheets").innerHTML = sheets.join("") || `<p class="pa-sheets-empty">${escape(t("sheetsEmpty"))}</p>`;
        $("print-sheets").disabled = !sheets.length;
        $("print-label").textContent = sheets.length === 1 ? t("sheetsPrintOne") : t("sheetsPrint", {
            n: sheets.length
        });
    }

    function chips() {
        const tracing = choice.type === "trace";
        $("choice-title").textContent = t(tracing ? "sheetsLetters" : "sheetsWords");
        const items = tracing ? letters.map((letter) => [letter, letter, choice.letters.has(letter)]) :
            groups.map((words, index) => [index, words.map(spelled).join(rtl ? "، " : ", "), choice.groups.has(index)]);
        $("choice").className = `pa-chips${tracing ? "" : " is-words"}`;
        $("choice").innerHTML = items.map(([value, name, on]) => `<label class="pa-chip"><input type="checkbox" value="${escape(value)}"${on ? " checked" : ""}><span>${escape(name)}</span></label>`).join("");
    }

    function update() {
        writeAddress();
        draw();
    }
    const chosen = () => (choice.type === "trace" ? choice.letters : choice.groups);
    const valueOf = (input) => (choice.type === "trace" ? input.value : Number(input.value));
    $("choice").addEventListener("change", (event) => {
        if (event.target.checked) chosen().add(valueOf(event.target));
        else chosen().delete(valueOf(event.target));
        update();
    });
    const setAll = (on) => {
        $("choice").querySelectorAll("input").forEach((input) => {
            input.checked = on;
            if (on) chosen().add(valueOf(input));
            else chosen().delete(valueOf(input));
        });
        update();
    };
    $("choose-all").onclick = () => setAll(true);
    $("choose-none").onclick = () => setAll(false);
    root.querySelectorAll('[name="sheet-type"]').forEach((input) => {
        input.onchange = () => {
            choice.type = input.value;
            chips();
            update();
        };
    });
    $("print-sheets").onclick = () => window.PhonicsPaper.print($("sheets"), $("print-sheets"));

    function show() {
        root.querySelector(`[name="sheet-type"][value="${choice.type}"]`).checked = true;
        chips();
        draw();
    }
    window.addEventListener("hashchange", () => {
        readAddress();
        show();
    });
    readAddress();
    show();
    // Draw again once the learning font has arrived, because the lines follow its letter heights.
    try {
        await paper.loadFont();
        draw();
    } catch {
        /* The first drawing with the device font stays. */
    }
});