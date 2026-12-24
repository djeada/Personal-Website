"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Ops = require("../../src/tools/data_structures/operations.js");

const ARRAY = ["12", "7", "19", "3", "15", "8"];
const LIST = ["8", "13", "21", "34", "55"];
const WORDS = ["red", "blue", "green", "gold", "cyan"];
const PAIRS = [{ key: "id", value: "42" }, { key: "name", value: "Ada" }, { key: "role", value: "admin" }];
const TREE = ["50", "30", "70", "20", "40", "60", "80"];
const HEAP = ["3", "7", "5", "12", "10", "18", "9", "20"];
const GRAPH = { nodes: ["A", "B", "C", "D", "E", "F"], edges: [["A", "B"], ["A", "C"], ["B", "D"], ["C", "E"], ["D", "F"]] };
const TRIE = ["car", "cat", "cart", "dog", "dot"];
const START = { array: ARRAY, linkedList: LIST, stack: LIST, queue: LIST, deque: LIST, hashTable: WORDS, set: WORDS, map: PAIRS, bst: TREE, heap: HEAP, graph: GRAPH, trie: TRIE };

const texts = (result) => result.steps.map((step) => step.text);
const sizeOf = (data) => Array.isArray(data) ? data.length : data.nodes.length;
const isHeap = (items) => items.every((value, i) => i === 0 || Number(items[Math.floor((i - 1) / 2)]) <= Number(value));

test("every operation on every structure explains itself, and leaves the given data alone", () => {
    for (const [key, data] of Object.entries(START)) {
        for (const start of [data, key === "graph" ? { nodes: [], edges: [] } : []]) {
            for (const operation of ["add", "search", "remove", "special"]) {
                if (key === "array" && operation === "special" && !sizeOf(start)) continue; // the page asks for a valid index first
                for (const value of ["7", "zzz", key === "graph" ? "A" : key === "map" ? "id" : String(data[0])]) {
                    const before = JSON.stringify(start);
                    const result = Ops.record(key, start, operation, { value, second: key === "array" ? "0" : "ca", traversal: "dfs" });
                    const name = `${operation} ${value} on ${sizeOf(start) ? "" : "an empty "}${key}`;
                    assert.equal(JSON.stringify(start), before, `${name} changes its input`);
                    assert.ok(result.steps.length > 0, name);
                    assert.ok(result.title && result.trace && result.returned, `${name} has a result`);
                    assert.deepEqual(result.after, result.steps.at(-1).state, name);
                    for (const text of texts(result)) {
                        assert.match(text, /[.]$/, `${name}: ${text}`);
                        assert.doesNotMatch(text, /undefined|NaN|\[object|\u2014|\u2013/, `${name}: ${text}`);
                    }
                    const costs = result.steps.map((step) => step.cost);
                    assert.deepEqual(costs, [...costs].sort((a, b) => a - b), `${name}: the count only grows`);
                    assert.equal(costs.at(-1), result.touched, name);
                }
            }
        }
    }
});

test("marks point at items that are there", () => {
    for (const [key, data] of Object.entries(START)) {
        for (const operation of ["add", "search", "remove", "special"]) {
            for (const value of ["7", "gold", "cart", "zzz", "C", "50"]) {
                for (const step of Ops.record(key, data, operation, { value, second: key === "array" ? "2" : "do" }).steps) {
                    for (const kind of ["focus", "seen", "wait", "hit", "miss", "fresh", "gone"]) {
                        for (const name of step[kind]) {
                            const found = key === "graph" ? step.state.nodes.includes(name) :
                                key === "trie" ? name === "" || step.state.some((word) => word.startsWith(name)) :
                                Number.isInteger(name) && name >= 0 && name < step.state.length;
                            assert.ok(found, `${key} ${operation} ${value}: ${kind} ${name} in "${step.text}"`);
                        }
                    }
                }
            }
        }
    }
});

test("a scan compares one item at a time and counts them", () => {
    const hit = Ops.record("array", ARRAY, "search", { value: "15" });
    assert.equal(hit.touched, 5);
    assert.deepEqual(texts(hit), ["Slot 0: 12 is not 15.", "Slot 1: 7 is not 15.", "Slot 2: 19 is not 15.", "Slot 3: 3 is not 15.", "Slot 4: 15 is the value. Stop here."]);
    const miss = Ops.record("array", ARRAY, "search", { value: "404" });
    assert.deepEqual([miss.success, miss.touched, miss.returned], [false, 6, "not found"]);
    assert.equal(Ops.record("stack", ["main", "parse", "eval", "return"], "search", { value: "parse" }).touched, 3, "a stack is read from the top");
});

test("removing from an array moves the rest, from a linked list it changes one pointer", () => {
    const array = Ops.record("array", ARRAY, "remove", { value: "19" });
    assert.deepEqual(array.after, ["12", "7", "3", "15", "8"]);
    assert.equal(array.touched, 3 + 3);
    const list = Ops.record("linkedList", LIST, "remove", { value: "21" });
    assert.equal(list.touched, 3);
    assert.doesNotMatch(list.trace, /shift/);
    assert.match(texts(list).at(-1), /Let 13 point to 34/);
    assert.match(texts(Ops.record("linkedList", LIST, "remove", { value: "8" })).at(-1), /head pointer on to 13/);
    assert.match(texts(Ops.record("linkedList", LIST, "remove", { value: "55" })).at(-1), /34 points to null/);
});

test("the ends of stack, queue and deque", () => {
    const after = (key, operation, input) => Ops.record(key, ["a", "b", "c"], operation, input).after.join("");
    assert.equal(after("stack", "add", { value: "x" }), "abcx");
    assert.equal(after("stack", "remove"), "ab");
    assert.equal(after("stack", "special"), "abc");
    assert.equal(after("queue", "add", { value: "x" }), "abcx");
    assert.equal(after("queue", "remove"), "bc");
    assert.equal(after("deque", "add", { value: "x", second: "front" }), "xabc");
    assert.equal(after("deque", "add", { value: "x", second: "" }), "abcx");
    assert.equal(after("deque", "special"), "bc");
    const empty = Ops.record("queue", [], "remove");
    assert.deepEqual([empty.success, empty.tone, empty.returned], [false, "is-info", "empty"]);
});

test("hash tables look at one chain only", () => {
    const bucket = Ops.hashValue("gold", 7);
    const chain = WORDS.filter((word) => Ops.hashValue(word, 7) === bucket).length;
    const hit = Ops.record("hashTable", WORDS, "search", { value: "gold" });
    assert.ok(hit.touched <= chain);
    assert.ok(hit.steps.every((step) => step.bucket === bucket));
    assert.match(hit.trace, /h\("gold"\) = \d+, \d+ mod 7 = \d/);
    assert.equal(Ops.record("hashTable", WORDS, "special").returned, "0.71");
    assert.deepEqual(Ops.record("set", WORDS, "add", { value: "gold" }).after, WORDS, "a set keeps one of each");
    assert.equal(Ops.record("set", WORDS, "special", { value: "gold" }).after.length, 4);
    assert.equal(Ops.record("set", WORDS, "special", { value: "pink" }).after.length, 6);
    const changed = Ops.record("map", PAIRS, "add", { value: "id", second: "7" });
    assert.deepEqual(changed.after[0], { key: "id", value: "7" });
    assert.equal(changed.after.length, 3);
    assert.equal(Ops.record("map", PAIRS, "special", { value: "name" }).returned, "Ada");
});

test("the search tree stays in order through random work", () => {
    let seed = 7;
    const random = (n) => (seed = (seed * 48271) % 2147483647) % n;
    let keys = [];
    for (let turn = 0; turn < 400; turn += 1) {
        const value = String(random(60));
        const operation = random(2) ? "add" : "remove";
        const known = keys.includes(value);
        const result = Ops.record("bst", keys, operation, { value });
        const expected = operation === "add" ? (known ? keys.length : keys.length + 1) : known ? keys.length - 1 : keys.length;
        assert.equal(result.after.length, expected);
        const order = Ops.inorder(Ops.buildBST(result.after)).map(Number);
        assert.deepEqual(order, [...order].sort((a, b) => a - b));
        assert.equal(new Set(order).size, order.length);
        keys = result.after;
    }
});

test("a search in the tree follows one path", () => {
    const miss = Ops.record("bst", TREE, "search", { value: "65" });
    assert.equal(miss.touched, 3);
    assert.match(miss.trace, /50 -> 70 -> 60/);
    const removed = Ops.record("bst", TREE, "remove", { value: "50" });
    assert.equal(removed.after[0], "60", "the next bigger key takes the place of the root");
    assert.equal(Ops.record("bst", TREE, "special").returned, "20, 30, 40, 50, 60, 70, 80");
});

test("the heap keeps its order through random work", () => {
    let seed = 11;
    const random = (n) => (seed = (seed * 48271) % 2147483647) % n;
    let items = HEAP;
    for (let turn = 0; turn < 400; turn += 1) {
        const choice = random(5);
        const value = choice === 0 && items.length ? items[random(items.length)] : String(random(90));
        const operation = choice === 0 ? "remove" : choice < 3 ? "add" : "special";
        const smallest = Math.min(...items.map(Number));
        const result = Ops.record("heap", items, operation, { value });
        assert.ok(isHeap(result.after), `${operation} ${value} on ${items}`);
        if (operation === "special" && items.length) assert.equal(Number(result.returned), smallest);
        items = result.after;
    }
    assert.ok(isHeap(Ops.heapify(["9", "8", "7", "6", "5", "4", "3", "2", "1"])));
});

test("BFS goes level by level, DFS goes deep and reports a cycle only where there is one", () => {
    const bfs = Ops.record("graph", GRAPH, "search", { value: "f", traversal: "bfs" });
    assert.equal(bfs.trace, "BFS from A dequeued A -> B -> C -> D -> E -> F and found F.");
    const dfs = Ops.record("graph", GRAPH, "search", { value: "", traversal: "dfs" });
    assert.equal(dfs.trace, "DFS from A visited A -> B -> D -> F -> C -> E.");
    assert.match(dfs.note, /no cycle/);
    assert.equal(dfs.steps.some((step) => step.cycle), false);
    const loop = Ops.record("graph", { ...GRAPH, edges: [...GRAPH.edges, ["E", "F"]] }, "search", { value: "", traversal: "dfs" });
    assert.equal(loop.returned, "cycle");
    assert.deepEqual(loop.steps.find((step) => step.cycle).cycle, ["C", "A"]);
    const apart = { nodes: ["A", "B", "C"], edges: [["A", "B"]] };
    assert.match(Ops.record("graph", apart, "search", { value: "C" }).title, /cannot be reached/);
    assert.match(Ops.record("graph", apart, "search", { value: "Z" }).title, /not in the graph/);
    assert.match(Ops.record("graph", GRAPH, "remove", { value: "D" }).trace, /2 incident edges. The graph now has 2 components/);
    assert.match(Ops.record("graph", GRAPH, "special", { value: "A", second: "a" }).trace, /self-loop/);
    assert.deepEqual(Ops.record("graph", GRAPH, "special", { value: "B", second: "A" }).after, GRAPH, "an edge is stored once");
});

test("a trie shares starts and only drops what no other word needs", () => {
    assert.equal(Ops.record("trie", TRIE, "special", { second: "ca" }).returned, "car, cat, cart");
    assert.equal(Ops.record("trie", TRIE, "search", { value: "ca" }).success, false);
    assert.equal(Ops.record("trie", TRIE, "search", { value: "CART" }).touched, 4);
    assert.deepEqual(Ops.record("trie", TRIE, "add", { value: "care" }).steps.at(-1).fresh, ["care"]);
    const cart = Ops.record("trie", TRIE, "remove", { value: "cart" });
    assert.deepEqual(cart.steps.at(-2).gone, ["cart"]);
    assert.match(texts(Ops.record("trie", TRIE, "remove", { value: "car" })).at(-2), /only the mark goes/);
});

test("types: shown only when they differ, and a wrong input is an error, not a silent zero", () => {
    assert.equal(Ops.hasMixedTypes(["1", "2"]), false);
    assert.equal(Ops.hasMixedTypes(["1", "two"]), true);
    assert.equal(Ops.hasMixedTypes(PAIRS), false);
    assert.deepEqual(["7", "true", "{\"a\":1}", "[1", "x", "1e3", " "].map(Ops.inferType), ["number", "boolean", "json", "string", "string", "number", "empty"]);
    assert.deepEqual(Ops.readTyped("007", "number"), { value: "7" });
    assert.match(Ops.readTyped("abc", "number").error, /not a number/);
    assert.deepEqual(Ops.readTyped("yes", "boolean"), { value: "true" });
    assert.match(Ops.readTyped("maybe", "boolean").error, /neither/);
    assert.deepEqual(Ops.readTyped("[1, 2]", "json"), { value: "[1,2]" });
    assert.match(Ops.readTyped("{", "json").error, /not valid JSON/);
    assert.deepEqual(Ops.readTyped(" abc ", "auto"), { value: "abc" });
    assert.deepEqual(["b", "10", "9", "a"].sort(Ops.compareValues), ["9", "10", "a", "b"]);
});

test("an edge bends only when a vertex is in its way", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 200, y: 0 };
    assert.match(Ops.edgePath(a, b, [{ x: 100, y: 90 }], 20), /^M[^Q]+L/);
    assert.match(Ops.edgePath(a, b, [{ x: 100, y: 0 }], 20), /Q/);
});
