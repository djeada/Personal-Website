// Tracing sheets for any name or short phrase, one page per line of the text box.
// Names are personal: they are drawn on this page only, never saved, never put in the address.
document.addEventListener("DOMContentLoaded", async () => {
    "use strict";

    const root = document.getElementById("phonics-sheets");
    const language = root.dataset.pageLanguage;
    const strings = window.PhonicsStrings[language];
    const $ = (id) => document.getElementById(id);
    const t = (key, vars = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => vars[name]);
    const {
        HEIGHT,
        LEFT,
        RIGHT,
        create,
        print
    } = window.PhonicsPaper;
    // A name is drawn in its own script and direction, whatever the language of the page.
    const papers = Object.fromEntries([true, false].map((rtl) => [rtl, create({
        rtl,
        base: root.dataset.base,
        t
    })]));
    const frame = papers[Boolean(window.PhonicsContent[language].rtl)];
    const isRtl = (name) => /[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(name);

    const MOST_NAMES = 40;
    const MOST_LETTERS = 60;
    const ROWS = {
        big: 6,
        small: 9
    };
    const TOP = 300;
    const BOTTOM = HEIGHT - 160;
    const ROOM = RIGHT - LEFT - 40;

    // Control characters and direction overrides would garble the page; the joiners that Persian names need stay.
    const clean = (line) => [...line.normalize("NFC")
        .replace(/[\p{Cc}\p{Cs}\u200B\u200E\u200F\u2028-\u202E\u2060-\u2069\uFEFF]/gu, " ")
        .replace(/(\p{M}{3})\p{M}+/gu, "$1")
        .replace(/\s+/g, " ").trim()
    ].slice(0, MOST_LETTERS).join("").trim();
    const isName = (line) => /[\p{L}\p{N}]/u.test(line);
    // German capitals have their own sharp s.
    const capitals = (name) => name.replace(/ß/g, "ẞ").toUpperCase();
    const inFont = (name) => !/\p{Extended_Pictographic}/u.test(name) &&
        (isRtl(name) ? /^[\p{Script=Arabic}\p{Script=Common}\p{Script=Inherited}]*$/u : /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Common}\p{Script=Inherited}]*$/u).test(name);

    // One line if the letters stay large enough, otherwise words and hyphenated parts on lines of their own.
    function layout(name, paper, rows, rowHeight) {
        const {
            heights,
            measure
        } = paper;
        const box = measure(name);
        const size = Math.min(rowHeight * 0.72 / (heights.tall + heights.deep), rowHeight * 0.94 / (Math.max(box.up, heights.tall) + Math.max(box.down, heights.deep)));
        const whole = Math.min(size, ROOM / box.width);
        if (whole >= size * 0.6) return {
            lines: [name],
            size: whole
        };
        const parts = name.match(/[^\s-]+-*\s*|-+\s*/g);
        for (let scale = 1;; scale *= 0.92) {
            const lines = [];
            for (const part of parts) {
                const longer = (lines.at(-1) ?? "") + part;
                if (lines.length && measure(longer.trim()).width * size * scale <= ROOM) lines[lines.length - 1] = longer;
                else lines.push(part);
            }
            const fits = lines.every((line) => measure(line.trim()).width * size * scale <= ROOM);
            if (fits && lines.length <= Math.floor(rows / 3)) return {
                lines: lines.map((line) => line.trim()),
                size: size * scale
            };
        }
    }

    function sheet(name, rows) {
        const paper = papers[isRtl(name)];
        const rowHeight = (BOTTOM - TOP) / rows;
        const {
            lines,
            size
        } = layout(name, paper, rows, rowHeight);
        const {
            heights
        } = paper;
        const above = (rowHeight - (heights.tall + heights.deep) * size) / 2 + heights.tall * size;
        // The last lines stay empty, so the child can write without help.
        const traced = Math.floor(rows / lines.length) * lines.length - Math.max(lines.length, rows === ROWS.small ? 2 : 1);
        return frame.page("name", [name], Array.from({
            length: rows
        }, (_, i) => {
            const baseline = TOP + i * rowHeight + above;
            return i < Math.max(traced, lines.length) ? paper.tracingRow(lines[i % lines.length], baseline, size, {
                model: i < lines.length
            }) : paper.guides(baseline, size, LEFT, RIGHT);
        }).join(""), {
            fields: false
        });
    }

    const setText = (node, value) => {
        if (node.textContent !== value) node.textContent = value;
    };
    const checked = (name) => root.querySelector(`[name="${name}"]:checked`)?.value;

    function draw() {
        const typed = $("names").value.split(/\r?\n/).map(clean).filter(isName);
        const names = typed.slice(0, MOST_NAMES);
        // Without a name, a sample shows what the sheet will look like.
        const shown = (names.length ? names : [t("nameSample")]).map((name) => (checked("name-case") === "upper" ? capitals(name) : name));
        $("sheets").innerHTML = shown.map((name) => sheet(name, ROWS[checked("name-lines")])).join("");
        $("sheets").classList.toggle("is-sample", !names.length);
        $("print-sheets").disabled = !names.length;
        setText($("print-label"), !names.length ? t("nameEmpty") : names.length === 1 ? t("sheetsPrintOne") : t("sheetsPrint", {
            n: names.length
        }));
        setText($("name-note"), [
            typed.length > MOST_NAMES ? t("nameLimit", {
                n: MOST_NAMES
            }) : "",
            shown.every(inFont) ? "" : t("nameFont")
        ].filter(Boolean).join(" "));
    }

    $("names").addEventListener("input", draw);
    root.querySelectorAll('[type="radio"]').forEach((input) => {
        input.onchange = draw;
    });
    $("print-sheets").onclick = () => print($("sheets"), $("print-sheets"));
    // Some browsers refill text boxes after a reload or a step back; names should not come back by themselves.
    window.addEventListener("pagehide", () => {
        $("names").value = "";
    });
    window.addEventListener("pageshow", draw);
    draw();
    // Draw again once the learning fonts have arrived, because the lines follow their letter heights.
    await Promise.allSettled(Object.values(papers).map((paper) => paper.loadFont()));
    draw();
});