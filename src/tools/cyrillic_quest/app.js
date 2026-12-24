document.addEventListener("DOMContentLoaded", () => {
    "use strict";

    const Quest = window.CyrillicQuest;
    const $ = (id) => document.getElementById(id);
    const STORE = "cyrillicQuest";
    const NEXT_DELAY = 1900;

    const quest = $("quest");
    const stage = $("quest-stage");
    const play = $("quest-play");
    const finish = $("quest-finish");
    const answer = $("answer");
    const check = $("check");
    const feedback = $("feedback");
    const hero = $("hero-word");
    const wordList = $("word-list");
    const alphabet = Array.from(document.querySelectorAll(".alphabet-table tr[data-letter]"));
    const categoryButtons = Array.from(document.querySelectorAll("[data-category]"));

    let words = {};
    let saved = load();
    let category = saved.category;
    let list = [];
    let round = null;
    let index = 0;
    let helped = false;
    let solved = false;
    let timer = 0;

    function load() {
        let data = null;
        try {
            data = JSON.parse(localStorage.getItem(STORE));
        } catch (error) {
            data = null;
        }
        const clean = data && typeof data === "object" ? data : {};
        return {
            category: typeof clean.category === "string" ? clean.category : "first words",
            done: clean.done && typeof clean.done === "object" ? clean.done : {},
            letters: clean.letters !== false,
            auto: clean.auto !== false
        };
    }

    function save() {
        saved.category = category;
        try {
            localStorage.setItem(STORE, JSON.stringify(saved));
        } catch (error) {
            return false;
        }
        return true;
    }

    const done = () => saved.done[category] || (saved.done[category] = {});
    const active = () => (round ? round.words : list);
    const current = () => active()[index];
    const title = (name) => name.charAt(0).toUpperCase() + name.slice(1);
    const latin = (word) => word.transliteration;
    const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

    function element(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    /* The word, one box per letter, with room below each letter for what was typed. */
    function drawWord() {
        const word = current().cyrillic;
        const parts = word.split(" ");
        const longest = Math.max(...parts.map((part) => part.length));
        hero.replaceChildren(...parts.map((part) => {
            const box = element("span", "hero-part");
            Array.from(part).forEach((letter) => {
                const cell = element("span", "hero-letter");
                cell.append(element("b", "", letter), element("i"));
                box.append(cell);
            });
            return box;
        }));
        hero.style.setProperty("--letters", Math.max(longest, parts.length > 1 ? Math.ceil(word.length / 2) : 0, 3));
        hero.classList.toggle("is-phrase", parts.length > 1);
    }

    function showMarks(marks) {
        const cells = Array.from(hero.querySelectorAll(".hero-letter"));
        const letters = marks ? marks.filter((mark) => mark.letter !== " ") : [];
        cells.forEach((cell, position) => {
            const mark = letters[position];
            const slot = cell.querySelector("i");
            cell.classList.toggle("is-right", Boolean(mark && mark.ok && !mark.surplus));
            cell.classList.toggle("is-wrong", Boolean(mark && (!mark.ok || mark.surplus)));
            slot.textContent = !mark ? "" : mark.ok ? (mark.got || mark.reading) + mark.surplus : (mark.got + mark.surplus) || "?";
        });
        const off = new Set(letters.filter((mark) => !mark.ok).map((mark) => mark.letter));
        alphabet.forEach((row) => row.classList.toggle("is-off", off.has(row.dataset.letter)));
        $("needed").querySelectorAll("li").forEach((item) => item.classList.toggle("is-off", off.has(item.dataset.letter)));
    }

    function showLetters() {
        const letters = Quest.lettersOf(current().cyrillic);
        document.body.classList.toggle("letters-off", !saved.letters);
        alphabet.forEach((row) => row.classList.toggle("is-needed", saved.letters && letters.includes(row.dataset.letter)));
        $("needed").replaceChildren(...letters.map((letter) => {
            const item = element("li", Quest.kind(letter));
            item.dataset.letter = letter;
            const sign = element("b", "", letter);
            sign.lang = "ru";
            item.append(sign, element("span", "", Quest.RULES[letter]));
            return item;
        }));
    }

    function say(text, tone = "", strong = "") {
        feedback.className = `feedback ${tone}`.trim();
        feedback.replaceChildren(...(strong ? [element("strong", "", strong), document.createTextNode(` ${text}`)] : [document.createTextNode(text)]));
    }

    function showProgress() {
        const state = done();
        const total = active().length;
        const read = round ? round.read : Quest.summary(list, state).read;
        $("progress-track").replaceChildren(...active().map((word, position) => {
            const status = round ? round.status[word.cyrillic] : state[word.cyrillic];
            const mark = element("i", !status || status === Quest.OPEN ? "" : status === Quest.HELPED ? "is-helped" : "is-read");
            if (position === index && finish.hidden) mark.classList.add("is-current");
            return mark;
        }));
        $("progress-text").textContent = finish.hidden ?
            `${round ? "Repeat, word" : "Word"} ${index + 1} of ${total}${read ? `, ${read} read` : ""}` : `${read} of ${total} read`;
    }

    function showStats() {
        const result = Quest.summary(list, done());
        $("total-words").textContent = result.total;
        $("correct-count").textContent = result.first;
        $("incorrect-count").textContent = result.missed;
        $("accuracy").textContent = `${result.accuracy}%`;
        $("stats-bar").toggleAttribute("data-empty", result.first + result.missed === 0);
        $("start-again").hidden = result.first + result.missed === 0;
        $("list-title").textContent = `All words in ${title(category)}`;
    }

    function showList() {
        const state = done();
        wordList.replaceChildren(...list.map((word, position) => {
            const status = state[word.cyrillic];
            const read = Quest.isRead(status);
            const tile = element("button", `word-tile ${read ? (status === Quest.HELPED ? "is-helped" : "is-read") : status === Quest.OPEN ? "is-open" : ""}`.trim());
            tile.type = "button";
            tile.dataset.word = position;
            const name = element("span", "cyrillic-word", word.cyrillic);
            name.lang = "ru";
            const meaning = element("span", "word-meaning", read ? `${latin(word)}, ${word.translation}` : "");
            tile.append(name, meaning);
            if (finish.hidden && word === current()) tile.setAttribute("aria-current", "true");
            return tile;
        }));
    }

    function refresh() {
        showProgress();
        showStats();
        showList();
    }

    function stopTimer() {
        window.clearTimeout(timer);
        timer = 0;
        check.classList.remove("is-counting");
    }

    /* On a touch screen the keyboard only opens when the reader taps the box, never by itself. */
    function focusAnswer(force) {
        if (!force && window.matchMedia("(pointer: coarse)").matches) return;
        answer.focus({ preventScroll: true });
    }

    function open(position, focus = true) {
        stopTimer();
        index = position;
        helped = false;
        solved = false;
        play.hidden = false;
        finish.hidden = true;
        $("quest-options").hidden = false;
        stage.classList.remove("is-finished");
        answer.value = "";
        answer.className = "transliteration-input";
        check.textContent = "Check";
        $("hint").disabled = false;
        $("skip").disabled = false;
        drawWord();
        showLetters();
        showMarks(null);
        say(position === 0 && !Object.keys(done()).length && !round ? "Read the word and type it in Latin letters." : "Type it in Latin letters.");
        refresh();
        if (focus) focusAnswer(true);
    }

    function next() {
        stopTimer();
        const words = active();
        const state = round ? round.status : done();
        const position = Quest.nextOpen(words, state, index + 1);
        if (position < 0) showFinish();
        else open(position);
    }

    function setStatus(right) {
        const name = current().cyrillic;
        const state = done();
        if (!round) {
            state[name] = Quest.record(state[name], right, helped);
        } else {
            round.status[name] = Quest.record(round.status[name], right, helped);
            if (right) {
                round.read = round.words.filter((word) => Quest.isRead(round.status[word.cyrillic])).length;
                if (round.status[name] === Quest.FIRST) state[name] = Quest.CLEARED;
            }
        }
        save();
    }

    function checkAnswer() {
        if (solved) {
            next();
            return;
        }
        const typed = answer.value.trim();
        if (!typed) {
            say("Type the word first, or press Hint if you are stuck.");
            answer.focus({ preventScroll: true });
            return;
        }
        if (Quest.hasCyrillic(typed)) {
            say("Use Latin letters, the ones on an English keyboard.", "is-wrong");
            answer.focus({ preventScroll: true });
            return;
        }
        const word = current();
        const result = Quest.compare(word.cyrillic, typed);
        setStatus(result.ok);
        showMarks(result.marks);
        answer.classList.toggle("input-success", result.ok);
        answer.classList.toggle("input-failure", !result.ok);
        if (result.ok) {
            solved = true;
            say(`${latin(word)} means ${word.translation}.`, "is-right", "Correct.");
            check.textContent = "Next";
            $("hint").disabled = true;
            $("skip").disabled = true;
            if (saved.auto) {
                check.classList.add("is-counting");
                timer = window.setTimeout(next, NEXT_DELAY);
            }
        } else {
            const lines = Quest.explain(result.marks);
            const shown = lines.slice(0, 2).join("; ");
            say(`${shown}${lines.length > 2 ? `; and ${lines.length - 2} more` : ""}.`, "is-wrong", "Not yet.");
        }
        refresh();
        answer.focus({ preventScroll: true });
    }

    function hint() {
        if (solved) return;
        const word = current();
        helped = true;
        answer.value = latin(word).toLowerCase();
        answer.className = "transliteration-input";
        showMarks(Quest.compare(word.cyrillic, answer.value).marks);
        say(`It means ${word.translation}. Press Check to go on.`);
        answer.focus({ preventScroll: true });
    }

    function button(text, primary, action) {
        const node = element("button", primary ? "primary" : "", text);
        node.type = "button";
        node.addEventListener("click", action);
        return node;
    }

    function showFinish() {
        const result = Quest.summary(list, done());
        const wasRound = Boolean(round);
        play.hidden = true;
        finish.hidden = false;
        $("quest-options").hidden = true;
        stage.classList.add("is-finished");
        const names = categoryButtons.map((item) => item.dataset.category);
        const openCategory = names.slice(names.indexOf(category) + 1).concat(names).find((name) =>
            name !== category && words[name] && Quest.summary(words[name], saved.done[name] || {}).read < words[name].length);

        const heading = element("h2", "", wasRound ?
            (result.repeat.length ? "Repeat round finished" : "Nothing left to repeat") :
            `${title(category)} finished`);
        const line = element("p", "finish-line", wasRound ?
            `${plural(round.words.length, "word", "words")} read again, ${round.words.filter((word) => round.status[word.cyrillic] === Quest.FIRST).length} right at once.` :
            `You read all ${result.total} words, ${result.first} of them right at once.`);
        const parts = [heading, line];
        const actions = element("div", "finish-actions");
        if (result.repeat.length) {
            parts.push(element("h3", "", result.repeat.length === 1 ? "Word to repeat" : `${result.repeat.length} words to repeat`));
            const repeat = element("ul", "repeat-list");
            result.repeat.forEach((word) => {
                const item = element("li");
                const name = element("b", "", word.cyrillic);
                name.lang = "ru";
                item.append(name, element("span", "", `${latin(word)}, ${word.translation}`));
                repeat.append(item);
            });
            parts.push(repeat);
            actions.append(button(result.repeat.length === 1 ? "Repeat this word" : `Repeat these ${result.repeat.length} words`, true, () => startRound(result.repeat)));
        }
        if (openCategory) actions.append(button(`Next: ${title(openCategory)}`, !result.repeat.length, () => choose(openCategory)));
        actions.append(button("Start again", !result.repeat.length && !openCategory, restart));
        if (!openCategory) parts.push(element("p", "finish-line", "Every category is finished."));
        parts.push(actions);
        finish.replaceChildren(...parts);
        round = null;
        alphabet.forEach((row) => row.classList.remove("is-needed", "is-off"));
        document.body.classList.add("letters-off");
        refresh();
        actions.querySelector("button").focus({ preventScroll: true });
    }

    function startRound(repeat) {
        round = { words: repeat, status: {}, read: 0 };
        open(0);
    }

    function restart() {
        saved.done[category] = {};
        save();
        round = null;
        open(0);
    }

    function choose(name, focus = true) {
        if (!words[name]) return;
        category = name;
        round = null;
        list = words[name];
        save();
        categoryButtons.forEach((item) => item.setAttribute("aria-pressed", String(item.dataset.category === name)));
        const row = $("category");
        const tab = row.querySelector('[aria-pressed="true"]');
        if (tab) row.scrollLeft = tab.offsetLeft - row.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2;
        const position = Quest.nextOpen(list, done(), 0);
        if (position < 0) showFinish();
        else open(position, focus);
    }

    /* With the keyboard open there is room for little else, so the word moves up under the menu bar. */
    function makeRoom() {
        const height = window.visualViewport ? window.visualViewport.height : window.innerHeight;
        if (document.activeElement !== answer || window.innerWidth >= 700 || height > 620) return;
        const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        stage.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" });
    }

    $("answer-form").addEventListener("submit", (event) => {
        event.preventDefault();
        checkAnswer();
    });
    $("hint").addEventListener("click", hint);
    $("skip").addEventListener("click", () => {
        if (!solved) next();
    });
    answer.addEventListener("beforeinput", (event) => {
        /* Typing on after a right answer starts the next word. */
        if (solved && event.inputType.startsWith("insert") && event.data) next();
    });
    answer.addEventListener("input", () => {
        if (solved) return;
        answer.className = "transliteration-input";
        if (hero.querySelector(".is-wrong, .is-right")) showMarks(null);
    });
    answer.addEventListener("focus", () => window.setTimeout(makeRoom, 60));
    if (window.visualViewport) window.visualViewport.addEventListener("resize", makeRoom);

    categoryButtons.forEach((item) => item.addEventListener("click", () => choose(item.dataset.category)));
    wordList.addEventListener("click", (event) => {
        const tile = event.target.closest("[data-word]");
        if (!tile) return;
        round = null;
        open(Number(tile.dataset.word));
        const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
        const top = quest.getBoundingClientRect().top;
        if (top < 60) quest.scrollIntoView({ block: "start", behavior });
    });
    $("start-again").addEventListener("click", () => {
        restart();
        quest.scrollIntoView({ block: "start" });
    });
    $("help-letters").checked = saved.letters;
    $("auto-next").checked = saved.auto;
    $("help-letters").addEventListener("change", (event) => {
        saved.letters = event.target.checked;
        save();
        const off = Array.from(alphabet).filter((row) => row.classList.contains("is-off")).map((row) => row.dataset.letter);
        showLetters();
        $("needed").querySelectorAll("li").forEach((item) => item.classList.toggle("is-off", off.includes(item.dataset.letter)));
    });
    $("auto-next").addEventListener("change", (event) => {
        saved.auto = event.target.checked;
        save();
        if (!saved.auto) stopTimer();
    });

    $("cyrillic-input").addEventListener("input", () => {
        $("latin-output").value = Quest.transliterate($("cyrillic-input").value);
    });

    /* The first word stands in the page already, so it can be typed before the lists have arrived. */
    list = [{ cyrillic: "кот", transliteration: "kot", translation: "cat" }];
    if (category === "first words" && !Object.keys(done()).length) showLetters();
    else stage.classList.add("is-loading");

    fetch("words.json")
        .then((response) => {
            if (!response.ok) throw new Error(`HTTP error, status ${response.status}`);
            return response.json();
        })
        .then((data) => {
            Object.keys(data).forEach((name) => {
                words[name] = Quest.easiestFirst(data[name]);
            });
            if (!words[category]) category = "first words";
            const typed = answer.value;
            stage.classList.remove("is-loading");
            choose(category, false);
            if (typed && !play.hidden) answer.value = typed;
            if (!play.hidden) focusAnswer(false);
        })
        .catch((error) => {
            console.error("The word list did not load:", error);
            stage.classList.remove("is-loading");
            say("The word list did not load. Please reload the page.", "is-wrong");
        });
});
