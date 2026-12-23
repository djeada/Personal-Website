(function(root, factory) {
    const api = factory();
    if (typeof module === "object" && module.exports) module.exports = api;
    else root.DDDLookup = api;
})(typeof self !== "undefined" ? self : this, function() {
    "use strict";

    const ARTICLE = {
        m: "der",
        f: "die",
        n: "das"
    };
    const PLAIN = {
        "ä": "a",
        "ö": "o",
        "ü": "u",
        "ß": "ss"
    };
    const DIGRAPH = {
        "ä": "ae",
        "ö": "oe",
        "ü": "ue",
        "ß": "ss"
    };
    const SECOND_GENDERS = [
        ["Band", "n", "Bänder", "ribbon, tape"],
        ["Band", "m", "Bände", "volume, book of a series"],
        ["Bar", "n", "Bar", "bar (unit of pressure)"],
        ["Bund", "n", "Bunde", "bunch, bundle"],
        ["Ekel", "n", "Ekel", "nasty person"],
        ["Elf", "m", "Elfen", "elf"],
        ["Erbe", "m", "Erben", "heir"],
        ["Erkenntnis", "n", "Erkenntnisse", "court decision"],
        ["Flur", "f", "Fluren", "open fields, farmland"],
        ["Gang", "f", "Gangs", "gang"],
        ["Gefallen", "n", "-", "pleasure"],
        ["Golf", "n", "-", "golf"],
        ["Heide", "m", "Heiden", "heathen, pagan"],
        ["Hut", "f", "-", "guard, care"],
        ["Junge", "n", "Jungen", "young animal, cub"],
        ["Kiefer", "m", "Kiefer", "jaw"],
        ["Korn", "m", "Korn", "grain schnapps"],
        ["Kristall", "n", "-", "crystal glass"],
        ["Kunde", "f", "", "news, tidings"],
        ["Marsch", "f", "Marschen", "marshland"],
        ["Maß", "f", "Maß", "litre of beer"],
        ["Militär", "m", "Militärs", "military officer"],
        ["Plastik", "f", "Plastiken", "sculpture"],
        ["Pony", "m", "Ponys", "fringe, bangs"],
        ["Single", "m", "Singles", "single person"],
        ["Tee", "n", "Tees", "golf tee"],
        ["Tor", "m", "Toren", "fool"],
        ["Treff", "m", "Treffs", "meeting point"],
        ["Verdienst", "m", "Verdienste", "earnings, income"],
        ["Weise", "m", "Weisen", "wise man"]
    ];
    const MAX_SUGGESTIONS = 6;
    const MAX_ENGLISH = 4;
    const MIN_HEAD = 4;

    function plain(text) {
        return text.toLowerCase().replace(/[äöüß]/g, (letter) => PLAIN[letter]);
    }

    function digraph(text) {
        return text.toLowerCase().replace(/[äöüß]/g, (letter) => DIGRAPH[letter]);
    }

    function clean(text) {
        return String(text || "")
            .normalize("NFC")
            .replace(/[\u00ad\u200b-\u200d\ufeff]/g, "")
            .replace(/ẞ/g, "ß")
            .replace(/[?!.,;:"'“”„‚‘’()]/g, " ")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 60)
            .replace(/^(?:der|die|das|den|dem|des|eine?[nmrs]?)\s+/i, "");
    }

    function distance(a, b, limit) {
        if (Math.abs(a.length - b.length) > limit) return limit + 1;
        let before = [];
        let previous = Array.from({
            length: b.length + 1
        }, (_, j) => j);
        for (let i = 1; i <= a.length; i++) {
            const row = [i];
            let best = i;
            for (let j = 1; j <= b.length; j++) {
                const cost = a[i - 1] === b[j - 1] ? 0 : 1;
                row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + cost);
                if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
                best = Math.min(best, row[j]);
            }
            if (best > limit) return limit + 1;
            before = previous;
            previous = row;
        }
        return previous[b.length];
    }

    function articlesText(entry) {
        return entry.articles.split("").map((gender) => ARTICLE[gender]).join(" or ");
    }

    function create(entries, rules) {
        const forms = (text) => ({
            exact: text.toLowerCase(),
            digraph: digraph(text),
            plain: plain(text)
        });
        const words = new Set(entries.map((entry) => entry.word));
        const second = SECOND_GENDERS.filter(([word]) => words.has(word)).map(([word, articles, plural, meaning]) => ({
            id: `${word}|${articles}`,
            word,
            articles,
            genders: [articles],
            variants: [],
            variantNote: "",
            plural,
            meaning,
            level: 4,
            homograph: true,
            inf: false,
            rank: entries.length
        }));
        const index = entries.concat(second).map((entry) => ({
            entry,
            word: forms(entry.word),
            plural: entry.plural && entry.plural !== "-" ? forms(entry.plural) : null,
            terms: entry.meaning.toLowerCase().split(/[,;]/).map((term) => term.trim())
        }));

        function matches(query, field) {
            const lower = query.toLowerCase();
            const folded = plain(query);
            const tiers = [
                (form) => form.exact === lower,
                (form) => form.digraph === lower,
                (form) => form.plain === lower,
                (form) => form.plain === folded
            ];
            const found = [];
            const taken = new Set();
            tiers.forEach((test, tier) => index.forEach((row) => {
                if (!row[field] || taken.has(row.entry) || !test(row[field])) return;
                taken.add(row.entry);
                found.push({
                    entry: row.entry,
                    tier
                });
            }));
            const best = found.length ? found[0].tier : -1;
            return {
                tier: best,
                best: found.filter((row) => row.tier === best).map((row) => row.entry),
                rest: found.filter((row) => row.tier !== best).map((row) => row.entry)
            };
        }

        function startingWith(query, skip) {
            if (query.length < 2) return [];
            const a = plain(query);
            const b = digraph(query);
            return index
                .filter((row) => !skip.has(row.entry) && (row.word.plain.startsWith(a) || row.word.digraph.startsWith(b)))
                .map((row) => row.entry)
                .sort((x, y) => x.level - y.level || x.rank - y.rank);
        }

        function closeTo(query) {
            const word = plain(query);
            if (word.length < 4) return [];
            const limit = word.length >= 8 ? 2 : 1;
            return index
                .map((row) => ({
                    entry: row.entry,
                    gap: Math.min(distance(word, row.word.plain, limit), distance(word, row.word.digraph, limit))
                }))
                .filter((row) => row.gap <= limit)
                .sort((x, y) => x.gap - y.gap || x.entry.level - y.entry.level || x.entry.rank - y.entry.rank)
                .map((row) => row.entry);
        }

        function inEnglish(query) {
            const wanted = query.toLowerCase().replace(/^(?:the|an?)\s+/, "");
            return index
                .filter((row) => row.terms.includes(wanted))
                .map((row) => row.entry)
                .sort((x, y) => x.level - y.level || x.rank - y.rank)
                .slice(0, MAX_ENGLISH);
        }

        function guess(query) {
            const word = query.toLowerCase();
            const folded = plain(query);
            let head = null;
            index.forEach((row) => {
                const size = row.word.exact.length;
                if (size < MIN_HEAD || word.length - size < 3 || row.entry.articles.length !== 1 || row.entry.homograph) return;
                if (!word.endsWith(row.word.exact) && !folded.endsWith(row.word.plain) && !word.endsWith(row.word.digraph)) return;
                if (!head || size > head.word.length) head = row.entry;
            });
            if (head) return {
                kind: "compound",
                gender: head.articles,
                head
            };
            const match = rules.matchSuffix(query);
            const rule = match && rules.rules().find((item) => item.suffix === match.suffix);
            return rule ? {
                kind: "suffix",
                gender: rule.gender,
                rule
            } : null;
        }

        function find(text) {
            const query = clean(text);
            const result = {
                query,
                status: "empty",
                entries: [],
                suggestions: [],
                guess: null
            };
            if (!query) return result;
            const singular = matches(query, "word");
            const plural = matches(query, "plural");
            const byPlural = plural.best.length > 0 && (!singular.best.length || (singular.tier === 3 && plural.tier < 3));
            const english = byPlural || singular.best.length ? [] : inEnglish(query);
            result.entries = byPlural ? plural.best : singular.best.length ? singular.best : english;
            result.status = byPlural ? "plural" : singular.best.length ? "found" : english.length ? "english" : "missing";
            const skip = new Set(result.entries);
            const lookalikes = byPlural ? singular.best.concat(singular.rest) : singular.rest;
            const related = lookalikes.concat(startingWith(query, skip)).filter((entry) => !skip.has(entry));
            if (result.status === "missing" && !related.length) related.push(...closeTo(query));
            result.suggestions = Array.from(new Set(related)).slice(0, MAX_SUGGESTIONS);
            if (result.status === "missing" && query.length >= 3) result.guess = guess(query);
            return result;
        }

        return {
            find,
            second
        };
    }

    return {
        SECOND_GENDERS,
        articlesText,
        clean,
        create,
        digraph,
        distance,
        plain
    };
});