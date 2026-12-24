const test = require("node:test");
const assert = require("node:assert/strict");
const { CIRCUITS, LOGIC, signals, outputs, rows, junctions } = require("../../src/tools/logic_gates/circuits.js");

const table = (name) => rows(CIRCUITS[name].inputs.length, (inputs) => outputs(CIRCUITS[name], inputs));

test("both adders count their inputs", () => {
    for (const name of ["half-adder", "full-adder"]) {
        for (const { inputs, outputs: [sum, carry] } of table(name)) {
            assert.equal(sum + 2 * carry, inputs.filter(Boolean).length, `${name} ${inputs}`);
        }
    }
});
test("four NAND gates equal one XOR, and the selector picks", () => {
    assert.ok(CIRCUITS["xor-from-nand"].gates.every((gate) => gate.type === "NAND"));
    for (const { inputs, outputs: [out] } of table("xor-from-nand")) assert.equal(out, LOGIC.XOR(...inputs));
    for (const { inputs: [a, b, select], outputs: [out] } of table("selector")) assert.equal(out, select ? b : a);
});
test("rows count up in binary", () => {
    assert.deepEqual(rows(2, () => []).map((row) => row.inputs.map(Number).join("")), ["00", "01", "10", "11"]);
});
test("every wire comes from an input or an earlier gate, and every reading is a sentence", () => {
    for (const [name, circuit] of Object.entries(CIRCUITS)) {
        const known = new Set(circuit.inputs.map((input) => input.name));
        for (const gate of circuit.gates) {
            for (const from of gate.from) assert.ok(known.has(from), `${name}: ${gate.id} reads ${from}`);
            assert.equal(gate.lanes.length, gate.from.length);
            known.add(gate.id);
        }
        for (const output of circuit.outputs) assert.ok(known.has(output.from));
        for (const { inputs, outputs: values } of table(name)) {
            assert.match(circuit.read(inputs, values), /^\S.*\.$/);
            assert.equal(Object.keys(signals(circuit, inputs)).length, known.size);
        }
    }
    assert.equal(CIRCUITS["full-adder"].read([true, true, true], [true, true]), "1 + 1 + 1 = 3, in binary 11.");
});
test("a dot appears only where a wire splits", () => {
    assert.deepEqual(junctions([[[0, 0], [10, 0]], [[0, 0], [5, 0], [5, 8], [10, 8]]]), [[5, 0]]);
    assert.deepEqual(junctions([[[0, 0], [5, 0], [5, 8], [10, 8]]]), []);
    assert.deepEqual(junctions([[[0, 0], [5, 0], [5, -4], [9, -4]], [[0, 0], [5, 0], [5, 8], [9, 8]]]), [[5, 0]]);
});
