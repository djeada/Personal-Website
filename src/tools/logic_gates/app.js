(() => {
    "use strict";

    const GATES = {
        AND: {
            out: (a, b) => a && b,
            formula: "\\(Y=A\\land B\\)",
            text: "AND is true only when every input is true. It models requirements that must all be satisfied."
        },
        OR: {
            out: (a, b) => a || b,
            formula: "\\(Y=A\\lor B\\)",
            text: "OR is true when at least one input is true. It models alternative sufficient conditions."
        },
        NOT: {
            out: (a) => !a,
            formula: "\\(Y=\\lnot A\\)",
            text: "NOT inverts its single input, turning true into false and false into true."
        },
        NAND: {
            out: (a, b) => !(a && b),
            formula: "\\(Y=\\lnot(A\\land B)\\)",
            text: "NAND is the inverse of AND. It is false only when every input is true and is functionally complete."
        },
        NOR: {
            out: (a, b) => !(a || b),
            formula: "\\(Y=\\lnot(A\\lor B)\\)",
            text: "NOR is the inverse of OR. It is true only when every input is false and is functionally complete."
        },
        XOR: {
            out: (a, b) => a !== b,
            formula: "\\(Y=A\\oplus B\\)",
            text: "XOR is true when the inputs differ. It models exclusive choice and one-bit addition without carry."
        },
        XNOR: {
            out: (a, b) => a === b,
            formula: "\\(Y=\\lnot(A\\oplus B)\\)",
            text: "XNOR is true when the inputs match. It acts as a one-bit equality test."
        }
    };

    // Standard distinctive shapes, 200 units high with the back edge at x = 0.
    // `pin` is where an input wire meets the back edge, `tip` where the output leaves.
    const AND_SHAPE = { body: "M0 0H100A100 100 0 0 1 100 200H0Z", pin: 0, tip: 200, name: 92 };
    const OR_SHAPE = { body: "M0 0H50Q150 0 215 100Q150 200 50 200H0Q50 100 0 0Z", pin: 16, tip: 215, name: 108 };
    const XOR_SHAPE = { ...OR_SHAPE, back: "M-24 0Q26 100 -24 200", pin: -8 };
    const SHAPES = {
        AND: AND_SHAPE,
        NAND: { ...AND_SHAPE, inverted: true },
        OR: OR_SHAPE,
        NOR: { ...OR_SHAPE, inverted: true },
        XOR: XOR_SHAPE,
        XNOR: { ...XOR_SHAPE, inverted: true },
        NOT: { body: "M0 10L170 100L0 190Z", pin: 0, tip: 170, name: 58, inverted: true }
    };
    const BUBBLE = 13;
    const PORT = 38;

    const NS = "http://www.w3.org/2000/svg";
    const byId = (id) => document.getElementById(id);
    const diagram = byId("gateDiagram");
    const narrow = window.matchMedia("(max-width: 580px)");
    const state = { gate: "AND", inputs: [true, false] };

    const inputCount = (gate) => (gate === "NOT" ? 1 : 2);
    const activeInputs = () => state.inputs.slice(0, inputCount(state.gate));
    const output = () => Boolean(GATES[state.gate].out(...state.inputs));
    const digit = (value) => (value ? "1" : "0");

    function node(name, attributes, parent, text) {
        const element = document.createElementNS(NS, name);
        for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
        if (text !== undefined) element.textContent = text;
        if (parent) parent.append(element);
        return element;
    }

    function drawSymbol(parent, gate) {
        const shape = SHAPES[gate];
        if (shape.back) node("path", { d: shape.back, class: "gate-outline" }, parent);
        node("path", { d: shape.body, class: "gate-outline gate-body" }, parent);
        if (shape.inverted) {
            node("circle", { cx: shape.tip + BUBBLE, cy: 100, r: BUBBLE, class: "gate-outline gate-body g-round" }, parent);
        }
    }

    function drawPort(parent, { x, y, name, below }) {
        node("circle", { cx: x, cy: y, r: PORT, class: "port" }, parent);
        node("text", { x, y, class: "port-value", "text-anchor": "middle", "dominant-baseline": "central" }, parent);
        node("text", { x, y: below ? y + PORT + 24 : y - PORT - 12, class: "port-name", "text-anchor": "middle" }, parent, name);
    }

    function drawDiagram() {
        const compact = narrow.matches;
        const width = compact ? 470 : 720;
        const shape = SHAPES[state.gate];
        const left = compact ? 134 : 250;
        const top = 60;
        const tip = left + shape.tip + (shape.inverted ? 2 * BUBBLE : 0);
        const lampX = width - PORT - 8;
        const pinRows = inputCount(state.gate) === 1 ? [160] : [100, 220];

        diagram.setAttribute("viewBox", `0 22 ${width} 276`);
        diagram.setAttribute("aria-label", `${state.gate} gate`);
        diagram.replaceChildren();

        pinRows.forEach((y, index) => {
            const letter = "AB"[index];
            const group = node("g", { id: `input${index + 1}`, class: "gate-input", role: "button", tabindex: 0 }, diagram);
            node("rect", { x: 1, y: y - 57, width: left - 1, height: 114, class: "gate-hit" }, group);
            node("path", { d: `M${46 + PORT} ${y}H${left + shape.pin}`, class: "wire" }, group);
            drawPort(group, { x: 46, y, name: compact ? letter : `Input ${letter}`, below: index === 1 });
            const toggle = () => {
                state.inputs[index] = !state.inputs[index];
                update();
            };
            group.addEventListener("click", toggle);
            group.addEventListener("keydown", (event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                toggle();
            });
        });

        const lamp = node("g", { id: "gateOutput", role: "status" }, diagram);
        node("path", { d: `M${tip} 160H${lampX - PORT}`, class: "wire" }, lamp);
        drawPort(lamp, { x: lampX, y: 160, name: "Output" });

        const symbol = node("g", { transform: `translate(${left} ${top})`, class: "gate-symbol" }, diagram);
        drawSymbol(symbol, state.gate);
        node("text", { x: shape.name, y: 100, class: "gate-name", "text-anchor": "middle", "dominant-baseline": "central" }, symbol, state.gate);
    }

    function truthRows(gate) {
        return Array.from({ length: 2 ** inputCount(gate) }, (_, index) => {
            const inputs = inputCount(gate) === 1 ? [index === 1] : [index > 1, index % 2 === 1];
            return [...inputs, Boolean(GATES[gate].out(...inputs))];
        });
    }

    function drawTruthTable() {
        const rows = truthRows(state.gate);
        const names = inputCount(state.gate) === 1 ? ["Input A", "Output"] : ["Input A", "Input B", "Output"];
        const current = activeInputs();
        byId("truthTable").innerHTML = `<h2>Truth table for ${state.gate}</h2><table><thead><tr>${
            names.map((name) => `<th scope="col">${name}</th>`).join("")}</tr></thead><tbody>${
            rows.map((row) => {
                const here = current.every((value, index) => row[index] === value);
                return `<tr${here ? ' class="is-current" aria-current="true"' : ""}>${
                    row.map((value) => `<td class="truth-value-${value}">${digit(value)}</td>`).join("")}</tr>`;
            }).join("")}</tbody></table>`;
    }

    function setPort(group, on, label) {
        group.classList.toggle("is-on", on);
        group.querySelector(".port-value").textContent = digit(on);
        group.setAttribute("aria-label", `${label}: ${digit(on)}`);
    }

    function update() {
        activeInputs().forEach((value, index) => {
            const group = byId(`input${index + 1}`);
            setPort(group, value, `Input ${"AB"[index]}`);
            group.setAttribute("aria-pressed", String(value));
        });
        setPort(byId("gateOutput"), output(), "Output");
        drawTruthTable();

        const rows = truthRows(state.gate);
        const metrics = [
            `Gate: ${state.gate}`,
            `Inputs: ${inputCount(state.gate)}`,
            `True cases: ${rows.filter((row) => row.at(-1)).length} of ${rows.length}`,
            `Current output: ${digit(output())}`
        ];
        [...byId("logic-metrics").children].forEach((item, index) => { item.textContent = metrics[index]; });
    }

    function chooseGate(gate) {
        state.gate = gate;
        document.querySelectorAll(".gate-choice").forEach((button) => {
            button.setAttribute("aria-pressed", String(button.dataset.gate === gate));
        });
        byId("logic-insight").textContent = GATES[gate].text;
        const formula = byId("logic-formula");
        formula.textContent = GATES[gate].formula;
        if (window.MathJax && window.MathJax.typesetPromise) window.MathJax.typesetPromise([formula]);
        drawDiagram();
        update();
    }

    document.querySelectorAll(".gate-choice").forEach((button) => {
        drawSymbol(button.querySelector("svg"), button.dataset.gate);
        button.addEventListener("click", () => chooseGate(button.dataset.gate));
    });
    byId("resetButton").addEventListener("click", () => {
        state.inputs = [false, false];
        update();
    });
    narrow.addEventListener("change", () => {
        drawDiagram();
        update();
    });

    drawDiagram();
    update();
})();
