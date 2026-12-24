(() => {
    "use strict";

    const { LOGIC, CIRCUITS, signals, outputs, rows, junctions } = window.LogicCircuits;
    const GATES = {
        AND: {
            formula: "\\(Y=A\\land B\\)",
            text: "AND is true only when every input is true. It models requirements that must all be satisfied."
        },
        OR: {
            formula: "\\(Y=A\\lor B\\)",
            text: "OR is true when at least one input is true. It models alternative sufficient conditions."
        },
        NOT: {
            formula: "\\(Y=\\lnot A\\)",
            text: "NOT inverts its single input, turning true into false and false into true."
        },
        NAND: {
            formula: "\\(Y=\\lnot(A\\land B)\\)",
            text: "NAND is the inverse of AND. It is false only when every input is true and is functionally complete."
        },
        NOR: {
            formula: "\\(Y=\\lnot(A\\lor B)\\)",
            text: "NOR is the inverse of OR. It is true only when every input is false and is functionally complete."
        },
        XOR: {
            formula: "\\(Y=A\\oplus B\\)",
            text: "XOR is true when the inputs differ. It models exclusive choice and one-bit addition without carry."
        },
        XNOR: {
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
    const state = { gate: "AND", circuit: null, inputs: [true, false, false] };
    const CIRCUIT_PORT = 27;
    const CIRCUIT_SCALE = 0.42;

    const inputCount = (gate) => (gate === "NOT" ? 1 : 2);
    const circuit = () => CIRCUITS[state.circuit];
    const inputNames = () => (circuit() ? circuit().inputs.map((input) => input.name) : ["Input A", "Input B"].slice(0, inputCount(state.gate)));
    const outputNames = () => (circuit() ? circuit().outputs.map((item) => item.name) : ["Output"]);
    const activeInputs = () => state.inputs.slice(0, inputNames().length);
    const compute = (inputs) => (circuit() ? outputs(circuit(), inputs) : [Boolean(LOGIC[state.gate](...inputs))]);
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

    function drawPort(parent, { x, y, name, below, radius = PORT, anchor = "middle" }) {
        const nameX = { start: x - radius, middle: x, end: x + radius }[anchor];
        node("circle", { cx: x, cy: y, r: radius, class: "port" }, parent);
        node("text", { x, y, class: "port-value", "text-anchor": "middle", "dominant-baseline": "central" }, parent);
        node("text", { x: nameX, y: below ? y + radius + 24 : y - radius - 12, class: "port-name", "text-anchor": anchor }, parent, name);
    }

    function makeSwitch(group, index) {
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
    }

    function setView(width, top, height, label) {
        diagram.setAttribute("viewBox", `0 ${top} ${width} ${height}`);
        diagram.style.aspectRatio = circuit() ? `${width} / ${height}` : "";
        diagram.classList.toggle("is-circuit", Boolean(circuit()));
        diagram.setAttribute("aria-label", label);
        diagram.replaceChildren();
    }

    /* Wires first, then gates and ports, so that nothing is drawn across a gate. */
    function drawCircuit() {
        const { name, size: [width, height], inputs, gates, outputs: results } = circuit();
        setView(width, -8, height + 8, `${name} circuit`);
        const wires = node("g", { class: "circuit-wires" }, diagram);
        const left = CIRCUIT_PORT + 8;
        const right = width - CIRCUIT_PORT - 8;
        const start = {};
        const paths = {};
        const wire = (from, x, y, lane) => {
            const [sx, sy] = start[from];
            const points = lane === null || sy === y ? [[sx, sy], [x, y]] : [[sx, sy], [lane, sy], [lane, y], [x, y]];
            (paths[from] ??= []).push(points);
        };
        for (const input of inputs) start[input.name] = [left + CIRCUIT_PORT, input.y];
        for (const gate of gates) {
            const shape = SHAPES[gate.type];
            const scale = gate.type === "NOT" ? 0.32 : CIRCUIT_SCALE;
            const rows = gate.from.length === 1 ? [gate.y] : [gate.y - 25, gate.y + 25];
            rows.forEach((y, i) => wire(gate.from[i], gate.x + shape.pin * scale, y, gate.lanes[i]));
            start[gate.id] = [gate.x + (shape.tip + (shape.inverted ? 2 * BUBBLE : 0)) * scale, gate.y];
            const symbol = node("g", { transform: `translate(${gate.x} ${gate.y - 100 * scale}) scale(${scale})`, class: "gate-symbol" }, diagram);
            drawSymbol(symbol, gate.type);
            if (gate.type !== "NOT") {
                node("text", { x: shape.name, y: 100, class: "gate-name", "text-anchor": "middle", "dominant-baseline": "central" }, symbol, gate.type);
            }
        }
        results.forEach((result, index) => {
            const [, y] = start[result.from];
            wire(result.from, right - CIRCUIT_PORT, y, null);
            const lamp = node("g", { id: `output${index + 1}`, class: "gate-lamp", role: "status" }, diagram);
            drawPort(lamp, { x: right, y, name: result.name, radius: CIRCUIT_PORT, anchor: "end" });
        });
        for (const [from, list] of Object.entries(paths)) {
            const net = node("g", { "data-net": from }, wires);
            for (const points of list) node("path", { d: `M${points.map((point) => point.join(" ")).join("L")}`, class: "wire" }, net);
            for (const [x, y] of junctions(list)) node("circle", { cx: x, cy: y, r: 6, class: "junction" }, net);
        }
        inputs.forEach((input, index) => {
            const group = node("g", { id: `input${index + 1}`, class: "gate-input", role: "button", tabindex: 0 }, diagram);
            node("rect", { x: 0, y: input.y - 50, width: 110, height: 100, class: "gate-hit" }, group);
            drawPort(group, { x: left, y: input.y, name: input.name, radius: CIRCUIT_PORT, anchor: "start" });
            makeSwitch(group, index);
        });
    }

    function drawDiagram() {
        if (circuit()) {
            drawCircuit();
            return;
        }
        const compact = narrow.matches;
        const width = compact ? 470 : 720;
        const shape = SHAPES[state.gate];
        const left = compact ? 134 : 250;
        const top = 60;
        const tip = left + shape.tip + (shape.inverted ? 2 * BUBBLE : 0);
        const lampX = width - PORT - 8;
        const pinRows = inputCount(state.gate) === 1 ? [160] : [100, 220];

        setView(width, 22, 276, `${state.gate} gate`);

        pinRows.forEach((y, index) => {
            const letter = "AB"[index];
            const group = node("g", { id: `input${index + 1}`, class: "gate-input", role: "button", tabindex: 0 }, diagram);
            node("rect", { x: 1, y: y - 57, width: left - 1, height: 114, class: "gate-hit" }, group);
            node("path", { d: `M${46 + PORT} ${y}H${left + shape.pin}`, class: "wire" }, group);
            drawPort(group, { x: 46, y, name: compact ? letter : `Input ${letter}`, below: index === 1 });
            makeSwitch(group, index);
        });

        const lamp = node("g", { id: "gateOutput", role: "status" }, diagram);
        node("path", { d: `M${tip} 160H${lampX - PORT}`, class: "wire" }, lamp);
        drawPort(lamp, { x: lampX, y: 160, name: "Output" });

        const symbol = node("g", { transform: `translate(${left} ${top})`, class: "gate-symbol" }, diagram);
        drawSymbol(symbol, state.gate);
        node("text", { x: shape.name, y: 100, class: "gate-name", "text-anchor": "middle", "dominant-baseline": "central" }, symbol, state.gate);
    }

    function drawTruthTable(table) {
        const names = [...inputNames(), ...outputNames()];
        const current = activeInputs();
        const cell = (value, extra = "") => `<td class="truth-value-${value}${extra}">${digit(value)}</td>`;
        byId("truthTable").classList.toggle("is-long", table.length > 4);
        byId("truthTable").innerHTML = `<h2>Truth table for ${circuit() ? circuit().name.replace(/^[A-Z](?=[a-z])/, (letter) => `the ${letter.toLowerCase()}`) : state.gate}</h2><table><thead><tr>${
            names.map((name) => `<th scope="col">${name}</th>`).join("")}</tr></thead><tbody>${
            table.map((row) => {
                const here = current.every((value, index) => row.inputs[index] === value);
                return `<tr${here ? ' class="is-current" aria-current="true"' : ""}>${
                    row.inputs.map((value) => cell(value)).join("")}${row.outputs.map((value) => cell(value)).join("")}</tr>`;
            }).join("")}</tbody></table>`;
    }

    function setPort(group, on, label) {
        group.classList.toggle("is-on", on);
        group.querySelector(".port-value").textContent = digit(on);
        group.setAttribute("aria-label", `${label}: ${digit(on)}`);
    }

    function update() {
        const inputs = activeInputs();
        const results = compute(inputs);
        const table = rows(inputs.length, compute);
        inputs.forEach((value, index) => {
            const group = byId(`input${index + 1}`);
            setPort(group, value, inputNames()[index]);
            group.setAttribute("aria-pressed", String(value));
        });
        if (circuit()) {
            const values = signals(circuit(), inputs);
            diagram.querySelectorAll("[data-net]").forEach((net) => net.classList.toggle("is-on", values[net.dataset.net]));
            results.forEach((value, index) => setPort(byId(`output${index + 1}`), value, outputNames()[index]));
        } else {
            setPort(byId("gateOutput"), results[0], "Output");
        }
        byId("gate-hint").textContent = circuit() ? circuit().read(inputs, results) : "Click an input to switch it between 0 and 1.";
        drawTruthTable(table);

        const metrics = circuit() ? [
            `Circuit: ${circuit().name}`,
            `Gates: ${circuit().gates.length}`,
            `Input combinations: ${table.length}`,
            `Now: ${results.map((value, index) => `${outputNames()[index]} ${digit(value)}`).join(", ")}`
        ] : [
            `Gate: ${state.gate}`,
            `Inputs: ${inputs.length}`,
            `True cases: ${table.filter((row) => row.outputs[0]).length} of ${table.length}`,
            `Current output: ${digit(results[0])}`
        ];
        [...byId("logic-metrics").children].forEach((item, index) => { item.textContent = metrics[index]; });
    }

    /* `name` is a gate such as XOR or a circuit such as half-adder. */
    function choose(name) {
        state.circuit = name in CIRCUITS ? name : null;
        if (!state.circuit) state.gate = name;
        document.querySelectorAll(".gate-choice, .circuit-choice").forEach((button) => {
            button.setAttribute("aria-pressed", String((button.dataset.gate || button.dataset.circuit) === name));
        });
        const about = circuit() || GATES[state.gate];
        byId("logic-insight-heading").textContent = circuit() ? "What this circuit does" : "How this gate behaves";
        byId("logic-insight").textContent = about.text;
        const formula = byId("logic-formula");
        formula.textContent = about.formula;
        if (window.MathJax && window.MathJax.typesetPromise) window.MathJax.typesetPromise([formula]);
        drawDiagram();
        update();
    }

    document.querySelectorAll(".gate-choice").forEach((button) => {
        drawSymbol(button.querySelector("svg"), button.dataset.gate);
        button.addEventListener("click", () => choose(button.dataset.gate));
    });
    document.querySelectorAll(".circuit-choice").forEach((button) => {
        button.addEventListener("click", () => choose(button.dataset.circuit));
    });
    byId("resetButton").addEventListener("click", () => {
        state.inputs = [false, false, false];
        update();
    });
    narrow.addEventListener("change", () => {
        drawDiagram();
        update();
    });

    drawDiagram();
    update();
})();
