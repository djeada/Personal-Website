/* Small circuits made of the seven gates: what they compute and where their parts stand. */
(function(root) {
    "use strict";

    const LOGIC = {
        AND: (a, b) => a && b,
        OR: (a, b) => a || b,
        NOT: (a) => !a,
        NAND: (a, b) => !(a && b),
        NOR: (a, b) => !(a || b),
        XOR: (a, b) => a !== b,
        XNOR: (a, b) => a === b
    };

    const count = (values) => values.filter(Boolean).length;
    const digit = (value) => (value ? "1" : "0");

    /* Gates are listed in the order in which the signal reaches them.
       x is the back edge of a gate, y its middle. `lanes` holds, for each wire into the gate,
       the x at which it turns up or down; null means the wire runs straight. */
    const CIRCUITS = {
        "half-adder": {
            name: "Half adder",
            size: [800, 320],
            inputs: [{ name: "A", y: 65 }, { name: "B", y: 255 }],
            gates: [
                { id: "sum", type: "XOR", x: 370, y: 90, from: ["A", "B"], lanes: [null, 270] },
                { id: "carry", type: "AND", x: 370, y: 230, from: ["A", "B"], lanes: [210, null] }
            ],
            outputs: [{ name: "Sum", from: "sum" }, { name: "Carry", from: "carry" }],
            text: "Adds two bits. XOR gives the digit that stays, AND gives the digit to carry.",
            formula: "\\(S=A\\oplus B,\\quad C=A\\land B\\)",
            read: ([a, b], [sum, carry]) => `${digit(a)} + ${digit(b)} = ${count([a, b])}, in binary ${digit(carry)}${digit(sum)}.`
        },
        "full-adder": {
            name: "Full adder",
            size: [800, 430],
            inputs: [{ name: "A", y: 60 }, { name: "B", y: 160 }, { name: "Carry in", y: 265 }],
            gates: [
                { id: "half", type: "XOR", x: 200, y: 85, from: ["A", "B"], lanes: [null, 120] },
                { id: "sum", type: "XOR", x: 430, y: 110, from: ["half", "Carry in"], lanes: [null, 385] },
                { id: "both", type: "AND", x: 430, y: 240, from: ["half", "Carry in"], lanes: [335, null] },
                { id: "pair", type: "AND", x: 430, y: 370, from: ["A", "B"], lanes: [155, 120] },
                { id: "carry", type: "OR", x: 590, y: 305, from: ["both", "pair"], lanes: [550, 550] }
            ],
            outputs: [{ name: "Sum", from: "sum" }, { name: "Carry out", from: "carry" }],
            text: "Adds two bits and the carry from the column before. A chain of these adds whole numbers.",
            formula: "\\(S=A\\oplus B\\oplus C_{in}\\)",
            read: ([a, b, c], [sum, carry]) => `${digit(a)} + ${digit(b)} + ${digit(c)} = ${count([a, b, c])}, in binary ${digit(carry)}${digit(sum)}.`
        },
        "xor-from-nand": {
            name: "XOR from NAND",
            size: [800, 300],
            inputs: [{ name: "A", y: 60 }, { name: "B", y: 240 }],
            gates: [
                { id: "first", type: "NAND", x: 215, y: 150, from: ["A", "B"], lanes: [145, 145] },
                { id: "top", type: "NAND", x: 405, y: 85, from: ["A", "first"], lanes: [null, 355] },
                { id: "low", type: "NAND", x: 405, y: 215, from: ["first", "B"], lanes: [355, null] },
                { id: "out", type: "NAND", x: 580, y: 150, from: ["top", "low"], lanes: [540, 540] }
            ],
            outputs: [{ name: "Output", from: "out" }],
            text: "Four NAND gates do the job of one XOR. Every gate can be built from NAND in this way.",
            formula: "\\(Y=A\\oplus B\\)",
            read: ([a, b]) => (a === b ? "The inputs match, so the output is 0." : "The inputs differ, so the output is 1.")
        },
        selector: {
            name: "Selector",
            size: [800, 390],
            inputs: [{ name: "A", y: 60 }, { name: "B", y: 210 }, { name: "Select", y: 320 }],
            gates: [
                { id: "not", type: "NOT", x: 205, y: 110, from: ["Select"], lanes: [135] },
                { id: "a", type: "AND", x: 385, y: 85, from: ["A", "not"], lanes: [null, null] },
                { id: "b", type: "AND", x: 385, y: 235, from: ["B", "Select"], lanes: [null, 135] },
                { id: "out", type: "OR", x: 570, y: 160, from: ["a", "b"], lanes: [525, 525] }
            ],
            outputs: [{ name: "Output", from: "out" }],
            text: "Select decides which input reaches the output. Engineers call it a multiplexer.",
            formula: "\\(Y=(A\\land\\lnot S)\\lor(B\\land S)\\)",
            read: ([a, b, select], [out]) => `Select is ${digit(select)}, so the output follows ${select ? "B" : "A"}: ${digit(out)}.`
        }
    };

    /* Every signal of a circuit by name: its inputs and the output of each gate. */
    function signals(circuit, inputs) {
        const values = {};
        circuit.inputs.forEach((input, index) => { values[input.name] = Boolean(inputs[index]); });
        for (const gate of circuit.gates) values[gate.id] = Boolean(LOGIC[gate.type](...gate.from.map((name) => values[name])));
        return values;
    }

    const outputs = (circuit, inputs) => {
        const values = signals(circuit, inputs);
        return circuit.outputs.map((output) => values[output.from]);
    };

    /* All rows, counting up in binary with the first input as the leading digit. */
    function rows(inputCount, compute) {
        return Array.from({ length: 2 ** inputCount }, (_, row) => {
            const inputs = Array.from({ length: inputCount }, (_, i) => Boolean((row >> (inputCount - 1 - i)) & 1));
            return { inputs, outputs: compute(inputs) };
        });
    }

    /* Points where one wire splits, so that they get a dot and plain crossings do not. */
    function junctions(paths) {
        const steps = paths.flatMap((points) => points.slice(1).map((to, i) => [points[i], to]));
        const seen = new Map();
        for (const [x, y] of paths.flat()) {
            const directions = new Set();
            for (const [[x1, y1], [x2, y2]] of steps) {
                if (y1 === y2 && y === y1) {
                    if (x > Math.min(x1, x2) && x <= Math.max(x1, x2)) directions.add("left");
                    if (x < Math.max(x1, x2) && x >= Math.min(x1, x2)) directions.add("right");
                }
                if (x1 === x2 && x === x1) {
                    if (y > Math.min(y1, y2) && y <= Math.max(y1, y2)) directions.add("up");
                    if (y < Math.max(y1, y2) && y >= Math.min(y1, y2)) directions.add("down");
                }
            }
            if (directions.size > 2) seen.set(`${x} ${y}`, [x, y]);
        }
        return [...seen.values()];
    }

    const api = { LOGIC, CIRCUITS, signals, outputs, rows, junctions };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else root.LogicCircuits = api;
})(typeof window !== "undefined" ? window : this);
