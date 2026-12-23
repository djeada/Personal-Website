(function() {
    "use strict";

    const list = (name, label, example, o) => Object.assign({
        name,
        label,
        example,
        type: "ints",
        minCount: 1,
        maxCount: 10,
        min: 0,
        max: 99
    }, o);
    const int = (name, label, example, min, max) => ({
        name,
        label,
        example,
        type: "int",
        min,
        max
    });
    const word = (name, label, example, maxLength) => ({
        name,
        label,
        example,
        type: "word",
        maxLength
    });
    const grid = (name, label, example, o) => Object.assign({
        name,
        label,
        example,
        type: "grid",
        maxRows: 6,
        maxCols: 9
    }, o);

    const TWO_WORDS = [word("a", "First word", "abcde", 8), word("b", "Second word", "ace", 8)];

    const SPECS = {
        "row/stairs": [int("n", "Steps n", "6", 2, 12)],
        "row/robber": [list("houses", "Money in each house", "2, 7, 9, 3, 1")],
        "row/kadane": [list("nums", "Numbers", "-2, 1, -3, 4, -1, 2, 1, -5, 4", {
            maxCount: 12,
            min: -99
        })],
        "row/coins": [
            list("coins", "Coins", "1, 3, 4", {
                maxCount: 5,
                min: 1,
                max: 20,
                unique: true
            }),
            int("amount", "Amount", "6", 1, 16)
        ],
        "row/partition": [list("nums", "Numbers", "1, 5, 11, 5", {
            minCount: 2,
            maxCount: 8,
            min: 1,
            max: 30
        })],
        "row/count": [
            list("nums", "Numbers", "1, 2, 3", {
                maxCount: 4,
                min: 1,
                max: 9,
                unique: true
            }),
            int("target", "Target", "4", 1, 8)
        ],
        "row/lis": [list("nums", "Numbers", "10, 9, 2, 5, 3, 7, 101, 18", {
            min: -99,
            max: 999
        })],
        "row/wordbreak": [
            word("s", "Text", "catsanddog", 12),
            {
                name: "words",
                label: "Words",
                example: "cat, cats, and, sand, dog",
                type: "words",
                maxCount: 6,
                maxLength: 8
            }
        ],
        "table/paths": [int("rows", "Rows", "3", 2, 6), int("cols", "Columns", "7", 2, 9)],
        "table/obstacles": [grid("grid", "Grid", "0001000\n0100000\n0000000", {
            digits: true
        })],
        "table/minpath": [grid("grid", "Costs", "1 3 1\n1 5 1\n4 2 1", {
            maxCols: 7,
            max: 99
        })],
        "table/knapsack": [
            list("weights", "Weights", "1, 3, 4, 5", {
                maxCount: 5,
                min: 1,
                max: 12
            }),
            list("values", "Values", "1, 4, 5, 7", {
                maxCount: 5
            }),
            int("capacity", "Capacity", "7", 1, 10)
        ],
        "table/lcs": TWO_WORDS,
        "table/edit": [word("a", "From", "horse", 8), word("b", "To", "ros", 8)],
        "table/lps": [word("s", "Word", "agbdba", 8)]
    };

    const CHECKS = {
        "row/count": (v) => (v.nums[0] > v.target ? {
            nums: `At least one number must be ${v.target} or less, or there is nothing to add up.`
        } : null),
        "table/knapsack": (v) => (v.weights.length !== v.values.length ? {
            values: `Every item needs a weight and a value: you have ${v.weights.length} weights and ${v.values.length} values.`
        } : null)
    };

    const split = (text) => String(text).trim().split(/[\s,;]+/).filter(Boolean);

    function help(spec) {
        const between = (s) => `from ${s.min} to ${s.max}`;
        const count = (s) => (s.minCount > 1 ? `${s.minCount} to ${s.maxCount}` : `Up to ${s.maxCount}`);
        if (spec.type === "int") return `A whole number ${between(spec)}.`;
        if (spec.type === "ints") return `${count(spec)} ${spec.unique ? "different " : ""}whole numbers ${between(spec)}.`;
        if (spec.type === "word") return `1 to ${spec.maxLength} letters or digits.`;
        if (spec.type === "words") return `Up to ${spec.maxCount} words of up to ${spec.maxLength} letters.`;
        return spec.digits ?
            `One row per line, 0 for open and 1 for blocked. 2 to ${spec.maxRows} rows, 2 to ${spec.maxCols} columns.` :
            `One row per line, costs from 0 to ${spec.max}. 2 to ${spec.maxRows} rows, 2 to ${spec.maxCols} columns.`;
    }

    function whole(token, spec) {
        if (!/^[-+]?\d{1,6}$/.test(token)) throw new Error(`"${token.slice(0, 12)}" is not a whole number.`);
        const value = parseInt(token, 10);
        if (value < spec.min || value > spec.max) throw new Error(`${value} is out of range. Use whole numbers from ${spec.min} to ${spec.max}.`);
        return value;
    }

    function letters(token, spec) {
        if (!/^[A-Za-z0-9]+$/.test(token)) throw new Error("Use the letters a to z and digits only, without spaces.");
        if (token.length > spec.maxLength) throw new Error(`"${token.slice(0, 12)}" is too long. Use at most ${spec.maxLength} letters.`);
        return token;
    }

    const READ = {
        int(text, spec) {
            const parts = split(text);
            if (parts.length !== 1) throw new Error(`Enter one whole number from ${spec.min} to ${spec.max}.`);
            return whole(parts[0], spec);
        },
        ints(text, spec) {
            const parts = split(text);
            if (parts.length < spec.minCount) throw new Error(`Enter at least ${spec.minCount === 1 ? "one number" : `${spec.minCount} numbers`}.`);
            if (parts.length > spec.maxCount) throw new Error(`${parts.length} numbers are too many to draw. Use at most ${spec.maxCount}.`);
            const values = parts.map((part) => whole(part, spec));
            return spec.unique ? Array.from(new Set(values)).sort((a, b) => a - b) : values;
        },
        word(text, spec) {
            const token = String(text).trim();
            if (!token) throw new Error("Enter at least one letter.");
            return letters(token, spec);
        },
        words(text, spec) {
            const parts = Array.from(new Set(split(text)));
            if (!parts.length) throw new Error("Enter at least one word.");
            if (parts.length > spec.maxCount) throw new Error(`${parts.length} words are too many to draw. Use at most ${spec.maxCount}.`);
            return parts.map((part) => letters(part, spec));
        },
        grid(text, spec) {
            const rows = String(text).trim().split(/[\n/]+/).map((row) => row.trim()).filter(Boolean);
            const cells = rows.map((row) => (spec.digits ? row.replace(/[\s,]+/g, "").split("") : split(row)));
            if (rows.length < 2 || rows.length > spec.maxRows) throw new Error(`The grid needs 2 to ${spec.maxRows} rows, one per line.`);
            const cols = cells[0].length;
            const odd = cells.findIndex((row) => row.length !== cols);
            if (odd > 0) throw new Error(`Row ${odd + 1} has ${cells[odd].length} cells but row 1 has ${cols}.`);
            if (cols < 2 || cols > spec.maxCols) throw new Error(`Each row needs 2 to ${spec.maxCols} cells.`);
            return cells.map((row) => row.map((cell) => {
                if (!spec.digits) return whole(cell, {
                    min: 0,
                    max: spec.max
                });
                if (cell !== "0" && cell !== "1") throw new Error("Use only 0 for open and 1 for blocked.");
                return Number(cell);
            }));
        }
    };


    function show(spec, value) {
        if (spec.type === "ints" || spec.type === "words") return value.join(", ");
        if (spec.type === "grid") return value.map((row) => row.join(spec.digits ? "" : " ")).join("\n");
        return String(value);
    }

    function toLink(spec, value) {
        if (spec.type === "grid") return value.map((row) => row.join(spec.digits ? "" : ",")).join("/");
        return show(spec, value).replace(/\s+/g, "");
    }

    function read(id, raw) {
        const specs = SPECS[id] || [];
        const values = {};
        const errors = {};
        specs.forEach((spec) => {
            const given = raw ? raw[spec.name] : undefined;
            const text = Array.isArray(given) ? (Array.isArray(given[0]) ? given.map((row) => row.join(" ")).join("\n") : given.join(",")) : given;
            try {
                values[spec.name] = READ[spec.type](text === undefined || text === null ? spec.example : text, spec);
            } catch (error) {
                errors[spec.name] = error.message;
            }
        });
        if (!Object.keys(errors).length && CHECKS[id]) Object.assign(errors, CHECKS[id](values) || {});
        return {
            values,
            errors,
            ok: Object.keys(errors).length === 0
        };
    }

    const example = (id) => read(id, null).values;

    // What a link has to carry: only the fields that differ from the example.
    function link(id, values) {
        const usual = example(id);
        const out = {};
        (SPECS[id] || []).forEach((spec) => {
            const text = toLink(spec, values[spec.name]);
            if (text !== toLink(spec, usual[spec.name])) out[spec.name] = text;
        });
        return out;
    }

    const NAMES = Array.from(new Set(Object.values(SPECS).flat().map((spec) => spec.name)));

    const api = {
        SPECS,
        NAMES,
        read,
        example,
        show,
        help,
        link
    };
    if (typeof window !== "undefined") window.DPInputs = api;
    if (typeof module !== "undefined" && module.exports) module.exports = api;
})();