/* Formula reader for the simulator. Formulas are parsed, never run as code.
   A parsed formula can be evaluated with plain numbers, with [value, slope]
   pairs (exact derivatives) or with polynomials in x (exact Picard passes). */
(function(root) {
    "use strict";

    const FUNCTIONS = {
        sin: [Math.sin, Math.cos],
        cos: [Math.cos, (u) => -Math.sin(u)],
        tan: [Math.tan, (u) => 1 / Math.cos(u) ** 2],
        asin: [Math.asin, (u) => 1 / Math.sqrt(1 - u * u)],
        acos: [Math.acos, (u) => -1 / Math.sqrt(1 - u * u)],
        atan: [Math.atan, (u) => 1 / (1 + u * u)],
        sinh: [Math.sinh, Math.cosh],
        cosh: [Math.cosh, Math.sinh],
        tanh: [Math.tanh, (u) => 1 - Math.tanh(u) ** 2],
        exp: [Math.exp, Math.exp],
        ln: [Math.log, (u) => 1 / u],
        log: [Math.log, (u) => 1 / u],
        log10: [Math.log10, (u) => 1 / (u * Math.LN10)],
        sqrt: [Math.sqrt, (u) => 0.5 / Math.sqrt(u)],
        abs: [Math.abs, (u) => (u === 0 ? NaN : Math.sign(u))]
    };
    const CONSTANTS = {
        pi: Math.PI,
        e: Math.E
    };
    const NAMES = [...Object.keys(FUNCTIONS), ...Object.keys(CONSTANTS), "x", "y", "t"].sort((a, b) => b.length - a.length);

    function tokens(text) {
        const s = text.toLowerCase().replace(/[−–]/g, "-").replace(/[×·]/g, "*").replace(/÷/g, "/").replace(/π/g, "pi").replace(/√/g, "sqrt").replace(/²/g, "^2").replace(/³/g, "^3").replace(/\*\*/g, "^"),
            out = [];
        let i = 0;
        while (i < s.length) {
            if (/\s/.test(s[i])) {
                i++;
                continue;
            }
            const number = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/.exec(s.slice(i));
            if (number) {
                out.push({
                    n: Number(number[0])
                });
                i += number[0].length;
            } else if ("+-*/^()".includes(s[i])) out.push({
                op: s[i++]
            });
            else {
                const name = NAMES.find((k) => s.startsWith(k, i));
                if (!name) throw new Error(`“${s[i]}” is not something this tool knows.`);
                out.push({
                    name
                });
                i += name.length;
            }
        }
        return out;
    }

    function parse(text, variables = "x") {
        if (!text.trim()) throw new Error("Enter a formula.");
        if (text.length > 120) throw new Error("Keep the formula under 120 characters.");
        const list = tokens(text);
        let at = 0;
        const peek = (op) => list[at]?.op === op,
            node = (op, a, b) => ({
                op,
                a,
                b
            });

        function sum() {
            let left = product();
            while (peek("+") || peek("-")) left = node(list[at++].op, left, product());
            return left;
        }

        function product() {
            let left = unary();
            for (;;) {
                const next = list[at];
                if (peek("*") || peek("/")) left = node(list[at++].op, left, unary());
                else if (next && (next.name || next.n !== undefined || next.op === "(")) left = node("*", left, power());
                else return left;
            }
        }

        function unary() {
            if (peek("-")) {
                at++;
                return node("-", {
                    n: 0
                }, unary());
            }
            if (peek("+")) {
                at++;
                return unary();
            }
            return power();
        }

        function power() {
            const base = atom();
            if (!peek("^")) return base;
            at++;
            return node("^", base, unary());
        }

        function atom() {
            const token = list[at++];
            if (!token) throw new Error("The formula ends too early.");
            if (token.n !== undefined) return token;
            if (token.op === "(") {
                const inside = sum();
                if (!peek(")")) throw new Error("A closing bracket is missing.");
                at++;
                return inside;
            }
            if (token.name in FUNCTIONS) {
                if (!peek("(")) throw new Error(`Write ${token.name} with brackets: ${token.name}(x).`);
                return {
                    fn: token.name,
                    a: atom()
                };
            }
            if (token.name in CONSTANTS) return {
                n: CONSTANTS[token.name]
            };
            if (token.name) {
                const v = token.name === "t" ? "x" : token.name;
                if (!variables.includes(v)) throw new Error("Use only x in this formula.");
                return {
                    v
                };
            }
            throw new Error(`“${token.op}” is in an unexpected place.`);
        }
        const tree = sum();
        if (at < list.length) throw new Error(`“${list[at].op || list[at].name}” is in an unexpected place.`);
        return tree;
    }

    /* Plain numbers, compiled to a closure. */
    function compile(k) {
        if (k.n !== undefined) return () => k.n;
        if (k.v) return k.v === "x" ? (x) => x : (x, y) => y;
        const a = compile(k.a);
        if (k.fn) {
            const f = FUNCTIONS[k.fn][0];
            return (x, y) => f(a(x, y));
        }
        const b = compile(k.b);
        return {
            "+": (x, y) => a(x, y) + b(x, y),
            "-": (x, y) => a(x, y) - b(x, y),
            "*": (x, y) => a(x, y) * b(x, y),
            "/": (x, y) => a(x, y) / b(x, y),
            "^": (x, y) => Math.pow(a(x, y), b(x, y))
        } [k.op];
    }

    /* Exact [value, derivative] at x. */
    function dual(k, x) {
        if (k.n !== undefined) return [k.n, 0];
        if (k.v) return [x, 1];
        const [u, du] = dual(k.a, x);
        if (k.fn) return [FUNCTIONS[k.fn][0](u), du === 0 ? 0 : FUNCTIONS[k.fn][1](u) * du];
        const [v, dv] = dual(k.b, x);
        switch (k.op) {
            case "+":
                return [u + v, du + dv];
            case "-":
                return [u - v, du - dv];
            case "*":
                return [u * v, du * v + u * dv];
            case "/":
                return [u / v, (du * v - u * dv) / (v * v)];
            default: {
                const p = Math.pow(u, v),
                    base = du === 0 || v === 0 ? 0 : v * Math.pow(u, v - 1) * du;
                return [p, dv === 0 ? base : base + p * Math.log(u) * dv];
            }
        }
    }

    const MAX_DEGREE = 40;
    const trim = (p) => {
        while (p.length > 1 && p[p.length - 1] === 0) p.pop();
        return p;
    };
    const timesPoly = (a, b) => {
        if (a.length + b.length - 2 > MAX_DEGREE) return null;
        const out = new Array(a.length + b.length - 1).fill(0);
        a.forEach((u, i) => b.forEach((v, j) => {
            out[i + j] += u * v;
        }));
        return trim(out);
    };

    /* The formula as coefficients in x when y is the polynomial given, or null. */
    function polynomial(k, y) {
        if (k.n !== undefined) return [k.n];
        if (k.v) return k.v === "x" ? [0, 1] : y;
        const a = polynomial(k.a, y);
        if (!a) return null;
        if (k.fn) return a.length === 1 ? [FUNCTIONS[k.fn][0](a[0])] : null;
        const b = polynomial(k.b, y);
        if (!b) return null;
        if (k.op === "*") return timesPoly(a, b);
        if (k.op === "/") return b.length === 1 && b[0] !== 0 ? a.map((v) => v / b[0]) : null;
        if (k.op === "^") {
            if (b.length > 1) return null;
            if (a.length === 1) return [Math.pow(a[0], b[0])];
            if (!Number.isInteger(b[0]) || b[0] < 0 || b[0] > 12) return null;
            let out = [1];
            for (let i = 0; i < b[0] && out; i++) out = timesPoly(out, a);
            return out;
        }
        const sign = k.op === "+" ? 1 : -1;
        return trim(Array.from({
            length: Math.max(a.length, b.length)
        }, (_, i) => (a[i] || 0) + sign * (b[i] || 0)));
    }

    const api = {
        parse,
        compile,
        dual,
        polynomial
    };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else root.Expression = api;
})(typeof window !== "undefined" ? window : this);
