(function(root, factory) {
    const api = factory();
    if (typeof module === "object" && module.exports) module.exports = api;
    else root.CyrillicQuest = api;
})(typeof self !== "undefined" ? self : this, function() {
    "use strict";

    /* One reading per letter, the same as in the alphabet on the page. */
    const RULES = {
        "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "yo", "ж": "zh", "з": "z",
        "и": "i", "й": "y", "к": "k", "л": "l", "м": "m", "н": "n", "о": "o", "п": "p", "р": "r",
        "с": "s", "т": "t", "у": "u", "ф": "f", "х": "kh", "ц": "ts", "ч": "ch", "ш": "sh",
        "щ": "shch", "ъ": "\"", "ы": "y", "ь": "'", "э": "e", "ю": "yu", "я": "ya"
    };
    const SAME = "аекмот";
    const MISLEADING = "внрсух";
    const VOWELS = "аеёиоуыэюя";
    /* Latin shapes that a beginner sees in a letter. They only help to line a wrong answer up with the word. */
    const LOOKALIKES = { "в": ["b"], "н": ["h"], "р": ["p"], "с": ["c"], "у": ["y"], "х": ["x"], "ы": ["bi", "bl"], "и": ["n", "u"], "г": ["r"], "я": ["r"], "п": ["n"], "з": ["3"], "ь": ["b"], "ш": ["w"], "щ": ["w"] };

    /* What a word's status means: 1 right at the first try, 2 read but only after a mistake or a hint,
       3 tried and not read yet, 4 cleared in a repeat round. */
    const FIRST = 1;
    const HELPED = 2;
    const OPEN = 3;
    const CLEARED = 4;

    function transliterate(text) {
        return Array.from(String(text)).map((char) => {
            const lower = char.toLowerCase();
            const latin = RULES[lower];
            if (latin === undefined) return char;
            return char === lower ? latin : latin.charAt(0).toUpperCase() + latin.slice(1);
        }).join("");
    }

    function kind(letter) {
        const lower = letter.toLowerCase();
        return SAME.includes(lower) ? "same" : MISLEADING.includes(lower) ? "misleading" : "new";
    }

    function normalize(answer) {
        return String(answer).trim().toLowerCase().replace(/\s+/g, " ").replace(/[\u2018\u2019\u02bc`\u00b4]/g, "'");
    }

    /* The reading of one letter first, then the spellings that count as right too:
       the soft sign may be left out, ё may be e, й may be i, and ый and ий may end in one letter. */
    function readings(letters, index) {
        const letter = letters[index];
        const before = letters[index - 1] || " ";
        const after = letters[index + 1] || " ";
        if (letter === " ") return [" ", "", "-"];
        const rule = RULES[letter];
        if (rule === undefined) return [letter];
        if (letter === "ь") return [rule, ""];
        if (letter === "ъ") return [rule, "", "'"];
        if (letter === "ё") return "жчшщ".includes(before) ? [rule, "e", "o"] : [rule, "e"];
        if (letter === "й") return after === " " && "ыи".includes(before) ? [rule, "i", ""] : [rule, "i"];
        if (letter === "е" && (before === " " || VOWELS.includes(before) || "ьъ".includes(before))) return [rule, "ye"];
        return [rule];
    }

    /* Lines the answer up with the word and says for every letter what was typed for it. */
    function compare(word, answer) {
        const letters = Array.from(word.toLowerCase());
        const typed = normalize(answer);
        const rows = letters.length + 1;
        const cols = typed.length + 1;
        const best = Array.from({ length: rows }, () => new Array(cols).fill(null));
        best[0][0] = { cost: 0 };
        const offer = (i, j, cost, from, mark) => {
            if (!best[i][j] || cost < best[i][j].cost - 1e-9) best[i][j] = { cost, from, mark };
        };
        for (let i = 0; i < rows; i += 1) {
            for (let j = 0; j < cols; j += 1) {
                const here = best[i][j];
                if (!here) continue;
                if (j < typed.length) offer(i, j + 1, here.cost + 1.2, [i, j], { extra: typed[j] });
                if (i === letters.length) continue;
                const accepted = readings(letters, i);
                accepted.forEach((latin, rank) => {
                    if (typed.startsWith(latin, j)) offer(i + 1, j + latin.length, here.cost + rank * 0.01, [i, j], { got: latin, ok: true });
                });
                offer(i + 1, j, here.cost + 1.1, [i, j], { got: "", ok: false });
                for (let size = 1; size <= 4 && j + size <= typed.length; size += 1) {
                    const chunk = typed.slice(j, j + size);
                    /* A right reading with something behind it is a right letter and a surplus one. */
                    if (accepted.some((latin) => latin && chunk.startsWith(latin)) || (chunk.includes(" ") && letters[i] !== " ")) continue;
                    const shared = Array.from(chunk).filter((char) => accepted[0].includes(char)).length;
                    const cost = (LOOKALIKES[letters[i]] || []).includes(chunk) ? 0.8 : 1 + (size - 1) * 0.6 - shared * 0.35;
                    offer(i + 1, j + size, here.cost + cost, [i, j], { got: chunk, ok: false });
                }
            }
        }
        const marks = [];
        let cell = best[rows - 1][cols - 1];
        let i = rows - 1;
        while (cell.from) {
            if (cell.mark.extra !== undefined) marks.unshift({ extra: cell.mark.extra });
            else {
                i -= 1;
                marks.unshift({ letter: letters[i], reading: readings(letters, i)[0], got: cell.mark.got, ok: cell.mark.ok });
            }
            cell = best[cell.from[0]][cell.from[1]];
        }
        /* Surplus letters belong to the letter in front of them. */
        const joined = [];
        let pending = "";
        marks.forEach((mark) => {
            if (mark.extra === undefined) {
                joined.push({ ...mark, surplus: pending });
                pending = "";
            } else if (joined.length) joined[joined.length - 1].surplus += mark.extra;
            else pending += mark.extra;
        });
        return { ok: marks.every((mark) => mark.ok), marks: joined };
    }

    function hasCyrillic(text) {
        return /[\u0400-\u04ff]/.test(text);
    }

    /* One short sentence for each letter that was off, without repeating a letter. */
    function explain(marks) {
        const said = new Set();
        const lines = [];
        marks.forEach((mark) => {
            const name = mark.letter;
            if (!mark.ok && !said.has(name)) {
                said.add(name);
                if (name === " ") lines.push("a space is missing");
                else if (mark.got) lines.push(`${name} reads ${mark.reading}, not ${mark.got}`);
                else lines.push(`${name} is missing, it reads ${mark.reading}`);
            }
            if (mark.surplus) lines.push(`${mark.surplus} is too much`);
        });
        return lines;
    }

    /* The letters of a word, each once, in the order of the alphabet, so the list helps without giving the word away. */
    function lettersOf(word) {
        const order = Object.keys(RULES);
        return Array.from(new Set(word.toLowerCase())).filter((letter) => RULES[letter] !== undefined)
            .sort((a, b) => order.indexOf(a) - order.indexOf(b));
    }

    /* Lower is easier: short words made of letters that read as they look come first. */
    function effort(word) {
        const letters = Array.from(word.toLowerCase()).filter((letter) => RULES[letter] !== undefined);
        const cost = { same: 0, new: 2, misleading: 2.5 };
        const each = lettersOf(word).reduce((sum, letter) => sum + cost[kind(letter)] + (RULES[letter].length - 1), 0);
        return each + letters.length * 0.5;
    }

    function easiestFirst(list) {
        return list.map((item, index) => ({ item, index, effort: effort(item.cyrillic) }))
            .sort((a, b) => a.effort - b.effort || a.index - b.index).map((entry) => entry.item);
    }

    function isRead(status) {
        return status === FIRST || status === HELPED || status === CLEARED;
    }

    /* The status after an answer. Only the first try at a word can count as right at once. */
    function record(status, right, helped) {
        if (right) return isRead(status) ? status : status === OPEN || helped ? HELPED : FIRST;
        return isRead(status) ? status : OPEN;
    }

    /* The next word that is still open, looking forward from a position and then from the start. */
    function nextOpen(words, done, from) {
        for (let step = 0; step < words.length; step += 1) {
            const index = (from + step) % words.length;
            if (!isRead(done[words[index].cyrillic])) return index;
        }
        return -1;
    }

    function summary(words, done) {
        const count = (...wanted) => words.filter((word) => wanted.includes(done[word.cyrillic])).length;
        const first = count(FIRST);
        const missed = count(HELPED, OPEN, CLEARED);
        return {
            total: words.length,
            read: count(FIRST, HELPED, CLEARED),
            first,
            missed,
            accuracy: first + missed ? Math.round((first / (first + missed)) * 100) : 0,
            repeat: words.filter((word) => done[word.cyrillic] === HELPED)
        };
    }

    return {
        RULES, FIRST, HELPED, OPEN, CLEARED,
        transliterate, kind, readings, compare, explain, hasCyrillic, lettersOf, effort, easiestFirst,
        isRead, record, nextOpen, summary
    };
});
