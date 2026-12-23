// The game's stories as little books: one side of one A4 page, folded into eight pages with a single cut.
document.addEventListener("DOMContentLoaded", async () => {
    "use strict";

    const root = document.getElementById("phonics-sheets");
    const language = root.dataset.pageLanguage;
    const base = root.dataset.base;
    const lang = window.PhonicsContent[language];
    const strings = window.PhonicsStrings[language];
    const rtl = Boolean(lang.rtl);
    const $ = (id) => document.getElementById(id);
    const t = (key, vars = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => vars[name]);
    const {
        WIDTH,
        HEIGHT,
        INK,
        escape,
        create,
        print
    } = window.PhonicsPaper;
    const paper = create({
        rtl,
        base,
        t
    });
    const {
        measure,
        text
    } = paper;

    // The sheet lies on its side: two rows of four pages.
    const W = HEIGHT / 4;
    const H = WIDTH / 2;
    const MIDDLE = W / 2;
    const INSET = 75;
    const ROOM = W - 2 * INSET;
    // Seen from the printed side. The upper row stands on its head, so it is upright once it is folded behind the lower one.
    // A book in Arabic opens from the other side, so its rows run the other way.
    const ROWS = [
        [7, 6, 5, 4],
        [8, 1, 2, 3]
    ].map((row) => (rtl ? [...row].reverse() : row));

    const stories = Object.values(lang.stories);
    const chosen = new Set([0]);
    const pictureOf = (word) => lang.pictures[word] ?? lang.pictures[Object.keys(lang.pictures).find((key) => key.toLowerCase() === word.toLowerCase())];

    function wrap(value, size, room = ROOM) {
        return value.split(" ").reduce((lines, word) => {
            const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
            if (lines.length && measure(longer).width * size <= room) lines[lines.length - 1] = longer;
            else lines.push(word);
            return lines;
        }, []);
    }
    // Lines of text around a middle height.
    function block(value, middle, size, options) {
        const lines = wrap(value, size);
        const step = size * (rtl ? 1.6 : 1.4);
        return lines.map((words, i) => text(words, MIDDLE, middle + size * 0.33 + (i - (lines.length - 1) / 2) * step, size, options)).join("");
    }
    const image = (src, x, y, size) => `<image href="${base}${src}" x="${Math.round(x)}" y="${Math.round(y)}" width="${size}" height="${size}"/>`;
    // Pictures side by side in reading order.
    function row(names, top, size, gap = 20) {
        const width = names.length * size + (names.length - 1) * gap;
        return names.map((name, i) => image(`pics/${name}.webp`, MIDDLE - width / 2 + (rtl ? names.length - 1 - i : i) * (size + gap), top, size)).join("");
    }

    /* ---------- The eight pages ---------- */
    const cover = (story) => block(story.title, 250, 92, {
        weight: 700
    }) + row([story.cover], 420, 420) + text(t("title"), MIDDLE, 935, 34, {
        fill: "#666"
    });
    const storyPage = (page) => row(page.pics, page.pics.length > 1 ? 190 : 130, page.pics.length > 1 ? 285 : 400) + block(page.text, 740, 70);

    function questionBlock(item, top, room, turn) {
        const names = [item.answer, ...item.others].map(pictureOf);
        const mixed = names.map((_, i) => names[(i + turn) % names.length]);
        const large = room > 500;
        return block(item.text, top + (large ? 170 : 85), large ? 60 : 48) + row(mixed, top + (large ? 370 : 190), 175, 30);
    }

    function questionPage(items, first) {
        const room = 830 / items.length;
        return text(t("bookCircle"), MIDDLE, 125, 38, {
            fill: "#555"
        }) + items.map((item, i) => questionBlock(item, 140 + i * room, room, (first + i) % 3)).join("");
    }
    const drawPage = () => block(t("bookDraw"), 125, 46) + `<rect x="${INSET}" y="200" width="${ROOM}" height="720" rx="30" fill="none" stroke="#8a8a8a" stroke-width="4"/>`;
    const backPage = () => `<image href="${base}assets/finn.webp" x="${MIDDLE - 160}" y="190" width="320" height="293"/>` +
        text(t("bookOwner"), MIDDLE, 610, 46) +
        `<line x1="${INSET + 30}" x2="${W - INSET - 30}" y1="740" y2="740" stroke="#444" stroke-width="4"/>` +
        text("adamdjellouli.com/tools/learn_to_read", MIDDLE, 960, 29, {
            fill: "#666",
            direction: "ltr",
            family: '"Andika", sans-serif'
        });

    // The answer sits in a different place in each story.
    function pagesOf(story, index) {
        const pages = [cover(story), ...story.pages.map(storyPage)];
        // Cover, story, questions, drawing and back always add up to eight.
        const left = 6 - pages.length;
        if (left > 1) story.questions.forEach((item, i) => pages.push(questionPage([item], index + i)));
        else pages.push(questionPage(story.questions, index));
        return [...pages, drawPage(), backPage()];
    }

    function sheet(index) {
        const story = stories[index];
        const pages = pagesOf(story, index);
        const placed = ROWS.flatMap((numbers, line) => numbers.map((number, column) => {
            const place = line ? `translate(${column * W} ${H})` : `translate(${(column + 1) * W} ${H}) rotate(180)`;
            const own = number > 1 && number < 8 ? text(number, MIDDLE, H - 65, 34, {
                fill: "#666"
            }) : "";
            return `<g data-page="${number}" transform="${place}">${pages[number - 1]}${own}</g>`;
        })).join("");
        const fold = (x1, y1, x2, y2) => `<line class="pa-fold-line" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#a8a8a8" stroke-width="3" stroke-dasharray="16 14"/>`;
        const lines = [1, 2, 3].map((i) => fold(i * W, 0, i * W, WIDTH)).join("") + fold(0, H, W, H) + fold(3 * W, H, HEIGHT, H) +
            `<line class="pa-cut-line" x1="${W}" y1="${H}" x2="${3 * W}" y2="${H}" stroke="${INK}" stroke-width="7"/>`;
        return `<div class="pa-wide"><svg class="pa-sheet pa-book-sheet" viewBox="0 0 ${HEIGHT} ${WIDTH}" role="img" aria-label="${escape(t("sheetAlt_book", { items: story.title }))}"><rect width="${HEIGHT}" height="${WIDTH}" fill="#fff"/>${lines}${placed}</svg></div>`;
    }

    /* ---------- Choosing ---------- */
    function readAddress() {
        const items = new URLSearchParams(location.hash.slice(1)).get("items");
        if (items === null) return;
        chosen.clear();
        items.split(",").map((item) => Number(item) - 1).filter((index) => stories[index]).forEach((index) => chosen.add(index));
    }
    const inOrder = () => [...chosen].sort((a, b) => a - b);

    function draw() {
        const sheets = inOrder().map(sheet);
        $("sheets").innerHTML = sheets.join("") || `<p class="pa-sheets-empty">${escape(t("sheetsEmpty"))}</p>`;
        $("print-sheets").disabled = !sheets.length;
        $("print-label").textContent = sheets.length === 1 ? t("sheetsPrintOne") : t("sheetsPrint", {
            n: sheets.length
        });
    }

    function show() {
        $("choice").innerHTML = stories.map((story, index) => `<label class="pa-chip"><input type="checkbox" value="${index}"${chosen.has(index) ? " checked" : ""}><span>${escape(story.title)}</span></label>`).join("");
        draw();
    }

    function change() {
        $("choice").querySelectorAll("input").forEach((input) => chosen[input.checked ? "add" : "delete"](Number(input.value)));
        history.replaceState(null, "", `#items=${inOrder().map((index) => index + 1).join(",")}`);
        draw();
    }
    $("choice").addEventListener("change", change);
    const setAll = (on) => {
        $("choice").querySelectorAll("input").forEach((input) => {
            input.checked = on;
        });
        change();
    };
    $("choose-all").onclick = () => setAll(true);
    $("choose-none").onclick = () => setAll(false);
    $("print-sheets").onclick = () => print($("sheets"), $("print-sheets"));
    window.addEventListener("hashchange", () => {
        readAddress();
        show();
    });
    readAddress();
    show();
    // Break the lines again once the learning font has arrived.
    try {
        await paper.loadFont();
        draw();
    } catch {
        /* The first drawing with the device font stays. */
    }
});