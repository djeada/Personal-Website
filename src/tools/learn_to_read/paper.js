// The drawing tools of every printable page: letters on writing lines, pictures and the page frame.
// Lengths are tenths of a millimetre, so one SVG is both the preview and the print.
window.PhonicsPaper = (() => {
    "use strict";

    const WIDTH = 2100;
    const HEIGHT = 2970;
    const LEFT = 130;
    const RIGHT = WIDTH - LEFT;
    const INK = "#1b1b1b";
    const TRACE = "#b4b4b4";
    const LINE = "#8a8a8a";
    const escape = (value) => String(value).replace(/[&<>"]/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;"
    } [char]));
    const pen = document.createElement("canvas").getContext("2d");

    // One set of tools per writing direction; `t` gives the words printed around the letters.
    function create({
        rtl,
        base,
        t
    }) {
        const FONT = rtl ? '"Noto Naskh Arabic", "Traditional Arabic", serif' : '"Andika", "Trebuchet MS", sans-serif';
        // From the side where reading starts, so one drawing serves both directions.
        const at = (x) => (rtl ? WIDTH - x : x);
        const measure = (text) => {
            pen.font = `1000px ${FONT}`;
            const box = pen.measureText(text);
            return {
                width: box.width / 1000,
                up: box.actualBoundingBoxAscent / 1000,
                down: box.actualBoundingBoxDescent / 1000
            };
        };
        const heights = {};

        function measureFont() {
            const tall = Math.max(...(rtl ? ["أ", "ل", "ك"] : ["H", "l"]).map((letter) => measure(letter).up));
            Object.assign(heights, {
                tall,
                small: rtl ? 0 : measure("x").up,
                deep: Math.max(...(rtl ? ["ج", "ع", "م"] : ["g", "p"]).map((letter) => measure(letter).down))
            });
        }
        const text = (value, x, y, size, {
            fill = INK,
            anchor = "middle",
            family = FONT,
            weight = 400,
            direction = rtl ? "rtl" : "ltr"
        } = {}) => `<text x="${Math.round(x)}" y="${Math.round(y)}" font-size="${Math.round(size)}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" direction="${direction}" font-family='${family}'>${escape(value)}</text>`;
        // "start" and "end" follow the text direction in SVG, so the reading side is always "start".
        const label = (value, x, y, size = 46, fill = "#555") => text(value, at(x), y, size, {
            fill,
            anchor: "start"
        });
        const line = (y, x1, x2, {
            dash = "",
            width = 3,
            stroke = LINE
        } = {}) => `<line x1="${Math.round(x1)}" x2="${Math.round(x2)}" y1="${Math.round(y)}" y2="${Math.round(y)}" stroke="${stroke}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;

        function guides(baseline, size, x1, x2) {
            const [from, to] = [at(x1), at(x2)].sort((a, b) => a - b);
            return line(baseline - heights.tall * size, from, to) +
                (heights.small ? line(baseline - heights.small * size, from, to, {
                    dash: "14 12"
                }) : "") +
                line(baseline, from, to, {
                    width: 5,
                    stroke: "#444"
                }) +
                line(baseline + heights.deep * size, from, to);
        }
        const picture = (name, x, y, size) => `<image href="${base}pics/${name}.webp" x="${Math.round(rtl ? WIDTH - x - size : x)}" y="${Math.round(y)}" width="${size}" height="${size}"/>`;

        function page(kind, items, body, {
            fields = true
        } = {}) {
            const width = RIGHT - LEFT;
            const names = !fields ? "" : [
                ["sheetName", LEFT, LEFT + width * 0.63],
                ["sheetDate", LEFT + width * 0.68, RIGHT]
            ].map(([key, from, to]) => {
                const name = `${t(key)}:`;
                const ends = [at(from + measure(name).width * 54 + 25), at(to)].sort((a, b) => a - b);
                return label(name, from, 185, 54, INK) + line(192, ...ends);
            }).join("");
            return `<svg class="pa-sheet" data-items="${escape(items.join("|"))}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${escape(t(`sheetAlt_${kind}`, { items: items.join(", ") }))}">
                <rect width="${WIDTH}" height="${HEIGHT}" fill="#fff"/>${names}${label(t(`sheetHint_${kind}`), LEFT, fields ? 310 : 200, 58, INK)}${body}
                ${text("adamdjellouli.com/tools/learn_to_read", WIDTH / 2, HEIGHT - 95, 36, { fill: "#777", direction: "ltr", family: '"Andika", sans-serif' })}</svg>`;
        }

        // One writing row: a black model first, then grey copies to trace; without a model the rest stays free for writing.
        function tracingRow(value, baseline, size, {
            model = true,
            copies = Infinity
        } = {}) {
            const width = measure(value).width * size;
            const step = Math.max(width + 70, 170);
            const room = Math.max(1, Math.floor((RIGHT - LEFT - 40 + step - width) / step));
            const shown = Math.min(room, 9, copies);
            const spread = copies === Infinity && room <= 9 && room > 1 ? (RIGHT - LEFT - 40 - width) / (room - 1) : step;
            return guides(baseline, size, LEFT, RIGHT) + Array.from({
                length: shown
            }, (_, i) => text(value, at(LEFT + 20 + width / 2 + i * spread), baseline, size, {
                fill: model && i === 0 ? INK : TRACE
            })).join("");
        }

        measureFont();
        return {
            at,
            heights,
            measure,
            measureFont,
            text,
            label,
            line,
            guides,
            picture,
            page,
            tracingRow,
            loadFont: () => document.fonts.load(`100px ${FONT}`, rtl ? "أبت" : "Hxgä").then(measureFont)
        };
    }

    // Prints once every picture has arrived, because one still on its way would print as a gap.
    async function print(sheets, button) {
        button.disabled = true;
        const names = new Set([...sheets.querySelectorAll("image")].map((image) => image.getAttribute("href")));
        await Promise.all([...names].map((src) => {
            const image = new Image();
            image.src = src;
            return image.decode().catch(() => {});
        }));
        button.disabled = false;
        window.print();
    }

    // worksheets.css needs the height of the choices to keep them beside the preview while the page scrolls.
    document.addEventListener("DOMContentLoaded", () => {
        const controls = document.querySelector(".pa-sheets-controls");
        if (controls && window.ResizeObserver) new ResizeObserver(() => controls.style.setProperty("--tall", `${controls.offsetHeight}px`)).observe(controls);
    });

    return {
        WIDTH,
        HEIGHT,
        LEFT,
        RIGHT,
        INK,
        TRACE,
        escape,
        create,
        print
    };
})();