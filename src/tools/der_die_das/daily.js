(function(root, factory) {
    const api = factory();
    if (typeof module === "object" && module.exports) module.exports = api;
    else root.DDDDaily = api;
})(typeof self !== "undefined" ? self : this, function() {
    "use strict";

    const SIZE = 10;
    const MIX = [
        [1, 4],
        [2, 3],
        [3, 3]
    ];
    const MIN_PER_GENDER = 2;
    const DAY_MS = 86400000;
    const KEY = /^\d{4}-\d{2}-\d{2}$/;
    const MARKS = /^[mfnMFN]{1,10}$/;

    function dateKey(now = new Date()) {
        const two = (n) => String(n).padStart(2, "0");
        return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
    }

    function dayBefore(key) {
        return new Date(Date.parse(`${key}T00:00:00Z`) - DAY_MS).toISOString().slice(0, 10);
    }

    function hash(text) {
        let h = 2166136261;
        for (let i = 0; i < text.length; i++) {
            h ^= text.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return h >>> 0;
    }

    function generator(seed) {
        let a = seed;
        return () => {
            a = (a + 0x6d2b79f5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function draw(items, count, random) {
        const rest = items.slice();
        const out = [];
        while (out.length < count && rest.length) out.push(rest.splice(Math.floor(random() * rest.length), 1)[0]);
        return out;
    }

    function pick(entries, key) {
        const pool = entries
            .filter((entry) => entry.articles.length === 1 && !entry.homograph && !(entry.variants && entry.variants.length))
            .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
        const levels = MIX.map(([level, count]) => [pool.filter((entry) => entry.level === level), count]);
        const random = generator(hash(`der-die-das:${key}`));
        let words = [];
        for (let tries = 0; tries < 200; tries++) {
            words = levels.flatMap(([items, count]) => draw(items, count, random));
            if (["m", "f", "n"].every((gender) => words.filter((entry) => entry.articles === gender).length >= MIN_PER_GENDER)) break;
        }
        return draw(words, words.length, random);
    }

    function clean(raw) {
        const log = {};
        const source = raw && typeof raw === "object" && raw.log && typeof raw.log === "object" ? raw.log : {};
        Object.keys(source).forEach((key) => {
            if (KEY.test(key) && typeof source[key] === "string" && MARKS.test(source[key])) log[key] = source[key];
        });
        return {
            log
        };
    }

    function merge(current, imported) {
        const log = Object.assign({}, clean(imported).log);
        Object.entries(clean(current).log).forEach(([key, marks]) => {
            if (!log[key] || marks.length >= log[key].length) log[key] = marks;
        });
        return {
            log
        };
    }

    function record(daily, key, gender, correct) {
        const marks = daily.log[key] || "";
        if (marks.length >= SIZE) return false;
        daily.log[key] = marks + (correct ? gender.toLowerCase() : gender.toUpperCase());
        return true;
    }

    function answers(daily, key) {
        return (daily.log[key] || "").split("").map((mark) => ({
            gender: mark.toLowerCase(),
            correct: mark === mark.toLowerCase()
        }));
    }

    function status(daily, key) {
        const given = answers(daily, key);
        return {
            answered: given.length,
            right: given.filter((answer) => answer.correct).length,
            done: given.length >= SIZE
        };
    }

    function streak(daily, key) {
        let cursor = status(daily, key).done ? key : dayBefore(key);
        let count = 0;
        while (status(daily, cursor).done) {
            count += 1;
            cursor = dayBefore(cursor);
        }
        return count;
    }

    function played(daily) {
        return Object.keys(daily.log).filter((key) => status(daily, key).done).length;
    }

    function days(count) {
        return `${count} ${count === 1 ? "day" : "days"}`;
    }

    function shareText(daily, key, url) {
        const row = answers(daily, key).map((answer) => (answer.correct ? "+" : "-")).join(" ");
        const result = status(daily, key);
        return [
            `Der Die Das, daily ten, ${key}`,
            `${result.right}/${SIZE}   ${row}`,
            `Streak: ${days(streak(daily, key))}`,
            url
        ].join("\n");
    }

    return {
        SIZE,
        answers,
        clean,
        dateKey,
        dayBefore,
        days,
        merge,
        pick,
        played,
        record,
        shareText,
        status,
        streak
    };
});