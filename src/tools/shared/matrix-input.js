/* Numbers and pasted tables for the matrix calculators. */
(function(root) {
    "use strict";

    /* Reads "3", "-0.5", "2e3" and fractions such as "1/3". Anything else is NaN. */
    function parseNumber(text) {
        const raw = String(text).trim().replace(/\u2212/g, "-");
        if (raw === "") return NaN;
        const parts = raw.split("/");
        if (parts.length > 2 || parts.some((p) => p.trim() === "")) return NaN;
        const [top, bottom = 1] = parts.map(Number);
        return bottom === 0 ? NaN : top / bottom;
    }

    /* Reads a table copied from a spreadsheet, NumPy, MATLAB or plain text. Returns
       rows of cell texts, or null when it is a single value or not a full table. */
    function parseTable(text) {
        const rows = text.trim()
            .replace(/\]\s*,?\s*\[/g, "\n")
            .replace(/[[\](){}]|array|matrix/g, " ")
            .split(/[\n;]+/)
            .map((row) => row.trim().replace(/,\s*$/, "").split(/\s*,\s*|\s+/).filter(Boolean))
            .filter((row) => row.length);
        if (!rows.length || (rows.length === 1 && rows[0].length === 1)) return null;
        if (rows.some((row) => row.length !== rows[0].length || row.some((cell) => !Number.isFinite(parseNumber(cell))))) return null;
        return rows;
    }

    const api = {
        parseNumber,
        parseTable
    };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else root.MatrixInput = api;
})(typeof window !== "undefined" ? window : this);
