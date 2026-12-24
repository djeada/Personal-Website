"use strict";

/*
 * One toolbar, one drawing, one account of what happened.
 *
 * operations.js works an operation out as a list of steps before anything moves. This file shows
 * those steps one at a time: showStep() puts the data of a step on the page, and playing, going
 * back and going forward all end up there. The Disjoint Set has its own frames, further down.
 *
 * Recorders and tests drive the page through the top-level names state, render, setHighlight and
 * cancelAnimation, through window.DisjointSetLab, and through the address:
 *   ?structure=graph  ?structure=dsu&preset=tall&run=1&step=4&play=all&speed=260  ?op=union&a=1&b=2
 */

const Ops = window.StructureOperations;
const FILMED = "__reelDraws" in window;

const structureSelect = document.getElementById("structure-select");
const valueInput = document.getElementById("value-input");
const secondaryInput = document.getElementById("secondary-input");
const valueLabel = document.getElementById("value-label");
const secondaryLabel = document.getElementById("secondary-label");
const valueTypeSelect = document.getElementById("value-type");
const typeField = document.getElementById("type-field");
const traversalSelect = document.getElementById("graph-traversal");
const traversalField = document.getElementById("traversal-field");
const primaryField = document.getElementById("primary-field");
const secondaryField = document.getElementById("secondary-field");
const inputError = document.getElementById("input-error");
const operationButtons = Array.from(document.querySelectorAll("[data-operation]"));
const executeOperationButton = document.getElementById("execute-operation");
const algorithmName = document.getElementById("algorithm-name");
const algorithmDetail = document.getElementById("algorithm-detail");

const visualStage = document.getElementById("visual-stage");
const visual = document.getElementById("structure-visual");
const animationStatus = document.getElementById("animation-status");
const comparisonBubble = document.getElementById("comparison-bubble");
const sizePill = document.getElementById("size-pill");
const stepBackButton = document.getElementById("step-back");
const stepForwardButton = document.getElementById("step-forward");
const replayAnimationButton = document.getElementById("replay-animation");
const randomizeButton = document.getElementById("randomize");
const resetButton = document.getElementById("reset");
const animationSpeed = document.getElementById("animation-speed");

const resultBanner = document.getElementById("result-banner");
const resultState = document.getElementById("result-state");
const resultTitle = document.getElementById("result-title");
const resultDetail = document.getElementById("result-detail");
const resultSteps = document.getElementById("result-steps");
const resultValue = document.getElementById("result-value");
const resultGrowth = document.getElementById("result-growth");
const stepList = document.getElementById("step-list");

const selectedCard = document.getElementById("selected-card");
const selectedLabel = document.getElementById("selected-label");
const selectedFields = document.getElementById("selected-fields");
const editValueLabel = document.getElementById("edit-value-label");
const editValueInput = document.getElementById("edit-value-input");
const editSecondaryField = document.getElementById("edit-secondary-field");
const editSecondaryInput = document.getElementById("edit-secondary-input");
const editError = document.getElementById("edit-error");
const updateSelectedButton = document.getElementById("update-selected");
const clearSelectedButton = document.getElementById("clear-selected");

const structureName = document.getElementById("structure-name");
const structureSummary = document.getElementById("structure-summary");
const bestFor = document.getElementById("best-for");
const watchOut = document.getElementById("watch-out");
const memoryNote = document.getElementById("memory-note");
const complexityList = document.getElementById("complexity-list");
const comparisonTitle = document.getElementById("comparison-title");
const comparisonList = document.getElementById("comparison-list");
const modelView = document.getElementById("model-view");
const commandPreview = document.getElementById("command-preview");
const operationPlan = document.getElementById("operation-plan");
const traceList = document.getElementById("trace-list");
const lastOperation = document.getElementById("last-operation");
const lastTouched = document.getElementById("last-touched");
const lastMeasured = document.getElementById("last-measured");
const lastGrowth = document.getElementById("last-growth");
const operationBar = document.getElementById("operation-bar");

const DSU_PRESETS = {
    redundant: {
        title: "Redundant Connection",
        listTitle: "Edges in order",
        noun: "edge",
        answerMode: true,
        elements: ["1", "2", "3", "4", "5"],
        parent: {},
        items: [["union", "1", "2"], ["union", "2", "3"], ["union", "3", "4"], ["union", "1", "4"], ["union", "1", "5"]]
    },
    tall: {
        title: "Tall tree",
        listTitle: "Operations",
        noun: "operation",
        answerMode: false,
        elements: ["1", "2", "3", "4", "5", "6", "7"],
        parent: { "2": "1", "3": "2", "4": "3", "5": "4", "7": "6" },
        items: [["find", "5"], ["union", "7", "5"]]
    },
    singletons: {
        title: "Five singletons",
        listTitle: "Operations",
        noun: "operation",
        answerMode: false,
        elements: ["1", "2", "3", "4", "5"],
        parent: {},
        items: []
    }
};

/* tabs: the short names on the buttons, in the order add, search, remove, special.
   operations: name, cost at best, on average, at worst, and why. */
const STRUCTURES = {
    array: {
        name: "Array",
        kind: "array",
        summary: "A row of numbered slots, side by side in memory.",
        best: "Reading by position, and going through all items in order.",
        caution: "Adding or removing near the front moves every item behind it.",
        memory: "O(n): one slot for each item, with nothing in between.",
        initial: ["12", "7", "19", "3", "15", "8"],
        findValue: "15",
        sampleValues: ["4", "11", "20", "6", "17"],
        secondaryLabel: "Index",
        secondValue: "2",
        tabs: ["Append", "Search", "Remove", "Access"],
        operations: {
            add: ["Append", "O(1)", "O(1)", "O(n)", "A full array has to be copied to a bigger place now and then."],
            search: ["Search", "O(1)", "O(n)", "O(n)", "At best the first slot holds the value."],
            remove: ["Remove", "O(1)", "O(n)", "O(n)", "Finding the value takes a scan, and then the items behind it move."],
            special: ["Access", "O(1)", "O(1)", "O(1)", "The place of a slot is worked out from its index."]
        }
    },
    linkedList: {
        name: "Linked List",
        kind: "list",
        summary: "Nodes that each point to the next one.",
        best: "Many insertions and removals at a place you already hold.",
        caution: "There is no way to jump into the middle: every search starts at the head.",
        memory: "O(n), plus one pointer for each node.",
        initial: ["8", "13", "21", "34", "55"],
        findValue: "34",
        sampleValues: ["5", "89", "2", "144"],
        secondaryLabel: "After",
        tabs: ["Append", "Search", "Remove", "Read head"],
        operations: {
            add: ["Append", "O(1)", "O(1)", "O(1)", "The list keeps a pointer to its last node."],
            search: ["Search", "O(1)", "O(n)", "O(n)", "The search starts at the head and follows the pointers."],
            remove: ["Remove", "O(1)", "O(n)", "O(n)", "Finding the node takes time. Taking it out changes one pointer."],
            special: ["Read head", "O(1)", "O(1)", "O(1)", "The head pointer leads straight to the first node."]
        }
    },
    stack: {
        name: "Stack",
        kind: "stack",
        summary: "Last in, first out: only the top can be reached.",
        best: "Undo, function calls, brackets that must match, going back a step.",
        caution: "Only the top item can be reached directly.",
        memory: "O(n): one place for each item.",
        initial: ["main", "parse", "eval", "return"],
        findValue: "parse",
        sampleValues: ["call", "save", "undo", "frame"],
        secondaryLabel: "Unused",
        tabs: ["Push", "Search", "Pop", "Peek"],
        operations: {
            add: ["Push", "O(1)", "O(1)", "O(1)", "The new item goes on top."],
            search: ["Search", "O(1)", "O(n)", "O(n)", "A stack is not made for looking things up."],
            remove: ["Pop", "O(1)", "O(1)", "O(1)", "The top item comes off."],
            special: ["Peek", "O(1)", "O(1)", "O(1)", "The top is read and stays where it is."]
        }
    },
    queue: {
        name: "Queue",
        kind: "queue",
        summary: "First in, first out, like people waiting in line.",
        best: "Work that is done in the order it arrives, and breadth-first search.",
        caution: "Items in the middle can only be found by looking at all before them.",
        memory: "O(n): one place for each item.",
        initial: ["A", "B", "C", "D", "E"],
        findValue: "D",
        sampleValues: ["F", "G", "H", "I"],
        secondaryLabel: "Unused",
        tabs: ["Enqueue", "Search", "Dequeue", "Peek"],
        operations: {
            add: ["Enqueue", "O(1)", "O(1)", "O(1)", "The new item goes to the back."],
            search: ["Search", "O(1)", "O(n)", "O(n)", "At best the front item is the one."],
            remove: ["Dequeue", "O(1)", "O(1)", "O(1)", "The front item leaves."],
            special: ["Peek", "O(1)", "O(1)", "O(1)", "The front is read and stays where it is."]
        }
    },
    deque: {
        name: "Deque",
        kind: "deque",
        summary: "A queue that is open at both ends.",
        best: "Sliding windows, and work that is taken from both ends.",
        caution: "Finding an item in the middle still takes a scan.",
        memory: "O(n): one place for each item.",
        initial: ["4", "9", "16", "25", "36"],
        findValue: "25",
        sampleValues: ["49", "64", "81", "100"],
        secondaryLabel: "End: front or back",
        tabs: ["Push", "Search", "Remove", "Pop front"],
        operations: {
            add: ["Push", "O(1)", "O(1)", "O(1)", "Type front or back to pick the end. Both take one step."],
            search: ["Search", "O(1)", "O(n)", "O(n)", "The search goes from the front to the back."],
            remove: ["Remove value", "O(1)", "O(n)", "O(n)", "A value in the middle has to be found first."],
            special: ["Pop front", "O(1)", "O(1)", "O(1)", "The front item leaves."]
        }
    },
    hashTable: {
        name: "Hash Table",
        kind: "buckets",
        summary: "A formula turns each value into the number of its bucket.",
        best: "Finding an item by its exact value, whatever the size.",
        caution: "Two values can land in the same bucket. Full tables get slow.",
        memory: "O(n + m) for n entries and m buckets.",
        initial: ["red", "blue", "green", "gold", "cyan"],
        findValue: "gold",
        sampleValues: ["violet", "black", "white", "lime"],
        secondaryLabel: "Value",
        tabs: ["Insert", "Look up", "Delete", "Load"],
        operations: {
            add: ["Insert", "O(1)", "O(1)", "O(n)", "At worst every value is in the same bucket."],
            search: ["Lookup", "O(1)", "O(1)", "O(n)", "Work out the bucket, then look only there."],
            remove: ["Delete", "O(1)", "O(1)", "O(n)", "The same way as a lookup."],
            special: ["Load check", "O(n)", "O(n)", "O(n)", "Every entry is counted once."]
        }
    },
    set: {
        name: "Set",
        kind: "buckets",
        summary: "Each value at most once, with a quick answer to: is it in there?",
        best: "Removing doubles, and remembering what was seen before.",
        caution: "The values have no order you can rely on.",
        memory: "O(n), plus the buckets.",
        initial: ["dog", "cat", "owl", "fox", "bee"],
        findValue: "fox",
        sampleValues: ["ant", "eel", "yak", "cow"],
        secondaryLabel: "Unused",
        tabs: ["Add", "Has", "Delete", "Toggle"],
        operations: {
            add: ["Add", "O(1)", "O(1)", "O(n)", "A value that is already there is not stored again."],
            search: ["Check", "O(1)", "O(1)", "O(n)", "This is what a set is made for."],
            remove: ["Delete", "O(1)", "O(1)", "O(n)", "The value goes if it is there."],
            special: ["Toggle", "O(1)", "O(1)", "O(n)", "Delete the value if it is there, add it if not."]
        }
    },
    map: {
        name: "Map",
        kind: "buckets",
        summary: "Pairs of key and value, found by the key.",
        best: "Looking up something by name, and remembering results.",
        caution: "A key must not change after it was stored.",
        memory: "O(n) pairs, plus the buckets.",
        initial: [{ key: "id", value: "42" }, { key: "name", value: "Ada" }, { key: "role", value: "admin" }],
        findValue: "name",
        sampleValues: ["team", "lang", "score", "city"],
        specialValue: "name",
        secondaryLabel: "Value",
        secondValue: "blue",
        tabs: ["Set", "Has key", "Delete", "Get"],
        operations: {
            add: ["Set", "O(1)", "O(1)", "O(n)", "Stores a new key, or changes the value of a known one."],
            search: ["Key check", "O(1)", "O(1)", "O(n)", "Checks whether the key is there."],
            remove: ["Delete", "O(1)", "O(1)", "O(n)", "Removes the key and its value."],
            special: ["Get", "O(1)", "O(1)", "O(n)", "Returns the value of a key."]
        }
    },
    bst: {
        name: "Binary Search Tree",
        kind: "tree",
        summary: "Smaller keys are on the left of a node, bigger ones on the right.",
        best: "Data that stays in order, and questions such as: all keys from 20 to 40.",
        caution: "Keys that arrive already in order make one long chain, as slow as a list.",
        memory: "O(n) nodes with two pointers each.",
        initial: ["50", "30", "70", "20", "40", "60", "80"],
        findValue: "60",
        sampleValues: ["10", "35", "65", "90"],
        secondaryLabel: "Unused",
        tabs: ["Insert", "Search", "Delete", "In order"],
        operations: {
            add: ["Insert", "O(1)", "O(log n)", "O(n)", "Paths stay short while the tree is balanced."],
            search: ["Search", "O(1)", "O(log n)", "O(n)", "Each comparison rules out one whole side."],
            remove: ["Delete", "O(1)", "O(log n)", "O(n)", "A node with two children is replaced by the next bigger key."],
            special: ["Traverse", "O(n)", "O(n)", "O(n)", "Every node is visited once, in order."]
        }
    },
    heap: {
        name: "Heap",
        kind: "heap",
        summary: "A tree in which every parent is smaller than its children.",
        best: "Always taking the smallest item next, such as the most urgent task.",
        caution: "Only the smallest item is quick to find.",
        memory: "O(n): the tree is stored in one array.",
        initial: ["3", "7", "5", "12", "10", "18", "9", "20"],
        findValue: "10",
        sampleValues: ["1", "6", "14", "2"],
        secondaryLabel: "Unused",
        tabs: ["Insert", "Search", "Remove", "Extract min"],
        operations: {
            add: ["Insert", "O(1)", "O(log n)", "O(log n)", "The new item swaps upwards until its parent is smaller."],
            search: ["Search", "O(1)", "O(n)", "O(n)", "The order does not tell on which side a value is."],
            remove: ["Remove value", "O(1)", "O(n)", "O(n)", "The value has to be found first. The repair is short."],
            special: ["Extract min", "O(1)", "O(log n)", "O(log n)", "The last item moves to the root and swaps downwards."]
        }
    },
    graph: {
        name: "Graph",
        kind: "graph",
        summary: "Vertices, and edges that connect them.",
        best: "Networks, routes, and everything where the connections matter.",
        caution: "A search has to look at vertices and at edges.",
        memory: "O(V + E): a list of neighbours for each vertex.",
        initial: {
            nodes: ["A", "B", "C", "D", "E", "F"],
            edges: [["A", "B"], ["A", "C"], ["B", "D"], ["C", "E"], ["D", "F"]]
        },
        findValue: "F",
        sampleValues: ["G", "H", "I", "J"],
        specialValue: "E",
        secondValue: "F",
        secondaryLabel: "Connect to",
        tabs: ["Add vertex", "Search", "Remove", "Add edge"],
        operations: {
            add: ["Add vertex", "O(1)", "O(1)", "O(1)", "A new vertex with an empty list of neighbours."],
            search: ["BFS search", "O(1)", "O(V + E)", "O(V + E)", "Visits everything one edge away, then two edges away, and so on."],
            remove: ["Remove vertex", "O(V)", "O(V + E)", "O(V + E)", "Its edges have to go too."],
            special: ["Add edge", "O(1)", "O(1)", "O(1)", "Each end goes into the list of the other."]
        }
    },
    disjointSet: {
        name: "Disjoint Set",
        kind: "dsu",
        summary: "Also called Union-Find. Each group is a tree of parent pointers, named by its root.",
        best: "Groups that only ever merge: is there a connection, how many groups are left, which edge closes a cycle.",
        caution: "It cannot split a group or tell the path between two elements.",
        memory: "O(n): one array for the parents and one for the sizes.",
        initial: null,
        sampleValues: ["1", "2", "3", "4", "5"],
        secondaryLabel: "Second element",
        secondValue: "3",
        tabs: ["Union", "Find", "Make set", "Connected"],
        operations: {
            add: ["Union", "O(1)", "~O(1)", "O(log n)", "Find both roots and hang the smaller tree under the bigger one."],
            search: ["Find", "O(1)", "~O(1)", "O(log n)", "Walk up to the root, then let the whole path point at it."],
            remove: ["Make set", "O(1)", "O(1)", "O(1)", "A new element is its own parent: one more group."],
            special: ["Connected", "O(1)", "~O(1)", "O(log n)", "Two elements are connected when both have the same root."]
        }
    },
    trie: {
        name: "Trie",
        kind: "trie",
        summary: "A tree of letters. Words with the same start share a path.",
        best: "Completing words while someone types, and dictionaries.",
        caution: "Many short, different words need more memory than a set.",
        memory: "O(all letters): at most one node for each letter.",
        initial: ["car", "cat", "cart", "dog", "dot"],
        findValue: "cart",
        sampleValues: ["care", "door", "can", "dove"],
        secondaryLabel: "Prefix",
        secondValue: "ca",
        tabs: ["Insert", "Search", "Delete", "Prefix"],
        operations: {
            add: ["Insert word", "O(k)", "O(k)", "O(k)", "k is the number of letters in the word."],
            search: ["Search word", "O(k)", "O(k)", "O(k)", "One step for each letter."],
            remove: ["Delete word", "O(k)", "O(k)", "O(k)", "Letters that no other word needs go too."],
            special: ["Prefix search", "O(k)", "O(k + m)", "O(k + m)", "Find the start, then collect the m words below it."]
        }
    }
};

/* What the operation on the chosen tab does, before it runs. */
const ALGORITHMS = {
    array: {
        add: ["Append to an array", "Write the value into the first free slot behind the last item."],
        search: ["Linear scan", "Compare from slot 0 on, and stop at the first match."],
        remove: ["Scan, then close the gap", "Find the value, take it out, and move everything behind it one slot forward."],
        special: ["Direct access", "Work out the place of the slot from its index, without looking at any other."]
    },
    linkedList: {
        add: ["Append at the tail", "Let the last node point to a new one, and remember the new tail."],
        search: ["Follow the pointers", "Start at the head and go from node to node until the value or the end is reached."],
        remove: ["Unlink a node", "Find the node, then let the one before it point to the one behind it."],
        special: ["Read the head", "The list always knows its first node."]
    },
    stack: {
        add: ["Push", "Put the item on top. Everything below stays where it is."],
        search: ["Scan from the top", "Compare downwards from the top until the value is found."],
        remove: ["Pop", "Take the top item off. It is always the one that came last."],
        special: ["Peek", "Read the top item and leave it there."]
    },
    queue: {
        add: ["Enqueue", "Put the item at the back, behind everything that waits."],
        search: ["Scan from the front", "Compare from the front to the back until the value is found."],
        remove: ["Dequeue", "Take the front item. It is always the one that waited longest."],
        special: ["Peek", "Read the front item and leave it there."]
    },
    deque: {
        add: ["Push at either end", "Type front or back. Both ends take one step."],
        search: ["Scan from the front", "Compare from the front to the back until the value is found."],
        remove: ["Scan, then close the gap", "Find the value, take it out, and move the items behind it forward."],
        special: ["Pop the front", "Take the front item, as a queue does."]
    },
    hashTable: {
        add: ["Hashing with chains", "Work out the bucket from the letters, look through its chain, and add the value at the end."],
        search: ["Hashing with chains", "Work out the bucket from the letters, then look through that one chain."],
        remove: ["Hashing with chains", "Work out the bucket, find the value in its chain, and take it out."],
        special: ["Load factor", "Count the entries and divide by the number of buckets. A full table has long chains."]
    },
    set: {
        add: ["Hashing with chains", "Look in the one bucket where the value belongs, and add it only if it is new."],
        search: ["Hashing with chains", "Look only in the one bucket where the value belongs."],
        remove: ["Hashing with chains", "Look in the one bucket where the value belongs, and take it out."],
        special: ["Toggle", "Delete the value if it is there, add it if it is not."]
    },
    map: {
        add: ["Set a key", "Work out the bucket from the key. Change its value if the key is known, add the pair if not."],
        search: ["Look for a key", "Work out the bucket from the key, then look through that one chain."],
        remove: ["Delete a key", "Find the key in its bucket and take out the pair."],
        special: ["Get a value", "Find the key in its bucket and return the value next to it."]
    },
    bst: {
        add: ["Insert as a leaf", "Go left for smaller and right for bigger keys until there is a free place."],
        search: ["Binary search in a tree", "Compare at each node: smaller goes left, bigger goes right. The other side is skipped."],
        remove: ["Delete with a successor", "Find the key. If it has two children, the next bigger key takes its place."],
        special: ["In-order traversal", "Visit the left part, then the node, then the right part. The keys come out in order."]
    },
    heap: {
        add: ["Insert and move up", "Add the item at the end, then swap it with its parent while it is smaller."],
        search: ["Linear scan", "Only parents and children are in order, so every item may have to be compared."],
        remove: ["Remove and repair", "Put the last item in the gap, then move it up or down until the order is right."],
        special: ["Take the smallest", "Take the root, put the last item there, and swap it down with its smaller child."]
    },
    graph: {
        add: ["Add a vertex", "Create a vertex with an empty list of neighbours."],
        search: ["Breadth-first search (BFS)", "Visit the neighbours of the start first, then their neighbours. A queue keeps the order."],
        remove: ["Remove a vertex", "Take the vertex out, and take it out of every list of neighbours."],
        special: ["Add an edge", "Write each end into the other one's list of neighbours, unless it is there already."]
    },
    disjointSet: {
        add: ["Union by size", "Find both roots and hang the smaller tree under the bigger one. The same root means already connected."],
        search: ["Find with path compression", "Follow the parents up to the root, then let every node on the path point straight at it."],
        remove: ["Make set", "Add an element that is its own parent, with size 1."],
        special: ["Compare the roots", "Two elements are in the same group when find gives the same root for both."]
    },
    trie: {
        add: ["Insert letter by letter", "Follow the letters that are there, add nodes for the rest, and mark the end of the word."],
        search: ["Follow the letters", "One step for each letter. No other branch is looked at."],
        remove: ["Unmark and tidy up", "Remove the mark at the last letter, and every node that no other word needs."],
        special: ["Prefix search", "Follow the letters of the prefix, then collect every word below."]
    }
};
const DEPTH_FIRST = ["Depth-first search (DFS)", "Follow one path as deep as it goes, then step back to the last fork. A stack keeps the way back."];
const GRAPH_DFS_SEARCH = ["DFS search", "O(1)", "O(V + E)", "O(V + E)", "Follows one path to its end before it tries the next."];
const OPERATIONS = ["add", "search", "remove", "special"];

let currentKey = "array";
let state = cloneInitial(STRUCTURES[currentKey].initial);
let activeOperation = null;
let highlight = {};
let trace = [];
let sampleCursor = 0;
let selectedRef = null;
let invalid = null;
let lastMetrics = { label: "Load", touched: 0, measured: 0, growth: "O(1)", plan: [] };

/* The operation on show. "reached" is the furthest step seen so far: later ones stay blank in the list. */
let run = null;
let stepIndex = 0;
let playing = false;
let playTimer = 0;

function cloneInitial(value) {
    return JSON.parse(JSON.stringify(value));
}

function normalizeValue(value) {
    return String(value ?? "").trim();
}

function escapeHTML(value) {
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function reducedMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function addTrace(message) {
    if (trace[0] === message) return;
    trace.unshift(message);
    trace = trace.slice(0, 8);
}

function graphTraversal() {
    return traversalSelect.value === "dfs" ? "dfs" : "bfs";
}

function operationConfig(operation) {
    if (currentKey === "graph" && operation === "search" && graphTraversal() === "dfs") return GRAPH_DFS_SEARCH;
    return STRUCTURES[currentKey].operations[operation] || STRUCTURES[currentKey].operations.add;
}

function algorithmFor(key, operation) {
    const [name, detail] = key === "graph" && operation === "search" && graphTraversal() === "dfs" ? DEPTH_FIRST : ALGORITHMS[key][operation];
    return { name, detail };
}

function structureSize() {
    const kind = STRUCTURES[currentKey].kind;
    if (kind === "dsu") return state.elements.length;
    return kind === "graph" ? state.nodes.length : state.length;
}

/* Which inputs an operation reads. Only those are on show. */
function fieldsFor(key, operation) {
    const kind = STRUCTURES[key].kind;
    if (kind === "dsu") return { primary: operation === "remove" ? "optional" : "required", secondary: ["add", "special"].includes(operation) ? "required" : null };
    if (key === "graph") return { primary: operation === "search" ? "optional" : "required", secondary: operation === "special" ? "required" : null };
    if (["array", "trie"].includes(key) && operation === "special") return { primary: null, secondary: "required" };
    if (["stack", "queue"].includes(key) && operation === "remove") return { primary: null, secondary: null };
    if (["linkedList", "stack", "queue", "deque", "hashTable", "bst", "heap"].includes(key) && operation === "special") return { primary: null, secondary: null };
    if (key === "map" && operation === "add") return { primary: "required", secondary: "required" };
    return { primary: "required", secondary: key === "deque" && operation === "add" ? "optional" : null };
}

/* A chosen type only counts where a value is typed in that can have one. */
function readsType(key, operation) {
    return !["graph", "trie", "disjointSet"].includes(key) && Boolean(fieldsFor(key, operation).primary);
}

/* ---- the toolbar ---- */

/* A value to start with: a new one to add, and a stored one to find or remove, so the first run shows a hit. */
function suggestedValue(operation) {
    const config = STRUCTURES[currentKey];
    return (["search", "remove"].includes(operation) && config.findValue) || (operation === "special" && config.specialValue) || config.sampleValues[0] || "";
}

/* Changing the operation swaps the suggestion, but never a value that was typed in. */
function chooseOperation(operation) {
    const untouched = valueInput.value === suggestedValue(activeOperation || "search");
    if (untouched && STRUCTURES[currentKey].kind !== "dsu") valueInput.value = suggestedValue(operation);
    clearInputError();
    setOperation(operation);
    renderComplexity();
    renderComparison();
    if (!run && !(dsuFrame && currentKey === "disjointSet")) showAccount();
}

function setOperation(operation) {
    activeOperation = operation;
    operationButtons.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.operation === operation)));
    if (operation) updateCommandUI();
}

function updateStructureUI() {
    const config = STRUCTURES[currentKey];
    structureName.textContent = config.name;
    structureSummary.textContent = config.summary;
    bestFor.textContent = config.best;
    watchOut.textContent = config.caution;
    memoryNote.textContent = config.memory;
    operationButtons.forEach((button) => {
        button.querySelector("span").textContent = config.tabs[OPERATIONS.indexOf(button.dataset.operation)];
    });
    updateCommandUI();
    renderComplexity();
}

function callText(operation) {
    const fields = fieldsFor(currentKey, operation);
    const args = [];
    if (fields.primary) args.push(normalizeValue(valueInput.value));
    if (fields.secondary) args.push(currentKey === "deque" ? Ops.dequeEnd(secondaryInput.value) : normalizeValue(secondaryInput.value));
    return `${operationConfig(operation)[0].toLowerCase().replace(/\s+/g, "_")}(${args.filter((item) => item !== "").join(", ")})`;
}

function updateCommandUI() {
    const config = STRUCTURES[currentKey];
    const operation = activeOperation || "search";
    const op = operationConfig(operation);
    const fields = fieldsFor(currentKey, operation);
    const dsu = config.kind === "dsu";
    const graphSearch = currentKey === "graph" && operation === "search";
    const subject = config.kind === "graph" ? "Vertex" : currentKey === "map" ? "Key" : config.kind === "trie" ? "Word" : "Value";

    valueLabel.textContent = dsu ? {
        add: "First element",
        search: "Element to find",
        remove: "New element",
        special: "First element"
    }[operation] : {
        add: `${subject} to add`,
        search: `${subject} to find`,
        remove: `${subject} to remove`,
        special: currentKey === "graph" ? "Edge from" : currentKey === "map" ? "Key to read" : `${subject} to toggle`
    }[operation];
    if (currentKey === "map" && operation === "add") valueLabel.textContent = "Key";
    secondaryLabel.textContent = currentKey === "graph" ? "to vertex" : currentKey === "map" ? "Value to store" : currentKey === "trie" ? "Start of a word" : config.secondaryLabel;
    valueInput.placeholder = graphSearch ? "empty: visit all" : dsu && operation === "remove" ? "empty: next number" : "";
    secondaryInput.placeholder = currentKey === "deque" ? "back" : "";

    primaryField.hidden = !fields.primary;
    secondaryField.hidden = !fields.secondary;
    traversalField.hidden = !graphSearch;
    typeField.hidden = !readsType(currentKey, operation);
    executeOperationButton.querySelector("span").textContent = `Run ${op[0].replace(/\b[A-Z][a-z]+/g, (word) => word.toLowerCase())}`;

    const algorithm = algorithmFor(currentKey, operation);
    algorithmName.textContent = algorithm.name;
    algorithmDetail.textContent = algorithm.detail;
    commandPreview.innerHTML = `<code>${escapeHTML(callText(operation))}</code><span>${escapeHTML(op[4])}</span>`;
}

/* ---- checking the input ---- */

function clearInputError() {
    if (!invalid) return;
    invalid = null;
    inputError.hidden = true;
    [primaryField, secondaryField].forEach((field) => field.classList.remove("is-invalid"));
    [valueInput, secondaryInput].forEach((input) => input.removeAttribute("aria-invalid"));
    showAccount();
}

function showInputError(field, input, title, detail) {
    clearInputError();
    invalid = { title, detail };
    field.classList.add("is-invalid");
    input.setAttribute("aria-invalid", "true");
    inputError.hidden = false;
    inputError.textContent = `${title} ${detail}`;
    showAccount();
    animationStatus.textContent = "Waiting for input";
    input.focus();
    return false;
}

/* The checked input of an operation, or false after saying what is missing. */
function readInput(operation) {
    const fields = fieldsFor(currentKey, operation);
    const second = normalizeValue(secondaryInput.value);
    let value = fields.primary ? normalizeValue(valueInput.value) : "";

    if (fields.primary === "required" && !value) {
        return showInputError(primaryField, valueInput, currentKey === "map" ? "Enter a key first." : currentKey === "trie" ? "Enter a word first." : currentKey === "graph" ? "Enter a vertex first." : "Enter a value first.", "Then run it again.");
    }
    if (value && readsType(currentKey, operation)) {
        const typed = Ops.readTyped(value, valueTypeSelect.value);
        if (typed.error) return showInputError(primaryField, valueInput, typed.error, "Change it, or set the input type to automatic under More options.");
        value = typed.value;
    }
    if (fields.secondary === "required" && !second) {
        const [title, detail] = {
            array: ["Enter an index first.", state.length ? `Use a whole number from 0 to ${state.length - 1}.` : "The array is empty, so there is no slot to read."],
            map: ["Enter the value to store.", "A map keeps a key and a value together."],
            graph: ["Enter the second vertex.", "An edge connects two of them."],
            trie: ["Enter the start of a word.", "One letter is enough."]
        }[currentKey];
        return showInputError(secondaryField, secondaryInput, title, detail);
    }
    if (currentKey === "array" && operation === "special") {
        const index = Number(second);
        if (!Number.isInteger(index) || index < 0 || index >= state.length) {
            return showInputError(secondaryField, secondaryInput, `Index ${second} is outside the array.`, state.length ? `Use a whole number from 0 to ${state.length - 1}.` : "The array is empty, so there is no slot to read.");
        }
    }
    return { value, second, traversal: graphTraversal() };
}

/* ---- running an operation ---- */

function setMetrics(operation, detail = {}) {
    const op = operationConfig(operation);
    lastMetrics = {
        label: op[0],
        touched: detail.touched ?? structureSize(),
        measured: detail.measured || 0,
        growth: op[2],
        plan: detail.plan || planForOperation(operation, detail.primary || valueInput.value || "value", detail.secondary || secondaryInput.value || "second value")
    };
}

/* Marks in the drawing without an operation behind them. Whatever ran before is over. */
function setHighlight(next) {
    highlight = next || {};
    run = null;
}

function performOperation(operation, opening = false) {
    stopPlaying();
    clearInputError();
    const dsu = STRUCTURES[currentKey].kind === "dsu";
    if (dsu && !dsuValidate(operation)) return;
    if (!dsu) finishRun();
    const input = dsu || readInput(operation);
    if (!input) return;
    if (activeOperation !== operation) setOperation(operation);
    if (!opening) showStage();
    if (dsu) {
        dsuRunCommand(operation);
        return;
    }
    const started = performance.now();
    const result = Ops.record(currentKey, state, operation, input);
    setMetrics(operation, {
        touched: result.touched,
        measured: performance.now() - started,
        primary: input.value,
        secondary: input.second
    });
    run = { operation, label: operationConfig(operation)[0], call: callText(operation), result, reached: 0, logged: false };
    selectedRef = null;
    playRun();
}

/* An unfinished operation still counts: its last step is the state everything goes on from. */
function finishRun() {
    if (!run) return;
    stepIndex = run.result.steps.length - 1;
    run.reached = stepIndex;
    state = cloneInitial(run.result.after);
    highlight = run.result.steps[stepIndex];
    logRun();
}

function logRun() {
    if (run.logged) return;
    run.logged = true;
    if (run.result.note) addTrace(run.result.note);
    addTrace(run.result.trace);
}

/* ---- playing, back and forward ---- */

function stepDelay(text) {
    const interval = Number(animationSpeed.value) || 500;
    return interval * Math.min(2.4, Math.max(0.8, text.length / 32));
}

function showStep(index) {
    const steps = run.result.steps;
    stepIndex = Math.max(0, Math.min(steps.length - 1, index));
    run.reached = Math.max(run.reached, stepIndex);
    highlight = steps[stepIndex];
    state = cloneInitial(highlight.state);
    if (stepIndex === steps.length - 1) {
        playing = false;
        logRun();
    }
    render();
}

function playRun() {
    window.clearTimeout(playTimer);
    if (reducedMotion()) {
        run.reached = run.result.steps.length - 1;
        showStep(run.reached);
        return;
    }
    playing = true;
    showStep(0);
    queueNextStep();
}

function queueNextStep() {
    window.clearTimeout(playTimer);
    if (!playing) return;
    playTimer = window.setTimeout(() => {
        showStep(stepIndex + 1);
        queueNextStep();
    }, stepDelay(highlight.text));
}

function stopPlaying() {
    window.clearTimeout(playTimer);
    playing = false;
    dsuStopTimer();
}

/* Stops the clock and nothing else: the recorders call it before they set up a scene. */
function cancelAnimation() {
    stopPlaying();
    showAccount();
}

function canStep(direction) {
    if (currentKey === "disjointSet") return direction < 0 ? dsuPast.length > 0 : dsuMore();
    if (!run) return false;
    return direction < 0 ? stepIndex > 0 : stepIndex < run.result.steps.length - 1;
}

function step(direction) {
    if (!canStep(direction)) return;
    stopPlaying();
    if (currentKey === "disjointSet") {
        if (direction < 0) dsuBack();
        else dsuStep();
    } else showStep(stepIndex + direction);
}

function goToStep(index) {
    stopPlaying();
    if (currentKey !== "disjointSet") {
        if (run) showStep(index);
        return;
    }
    if (!dsuFrame) return;
    for (let moves = dsuFrame.total; moves > 0 && dsuFrame.index !== index + 1; moves -= 1) {
        if (dsuFrame.index > index + 1 ? !dsuBack() : !dsuStep()) break;
    }
}

function playOrPause() {
    if (currentKey === "disjointSet") {
        if (dsuPlaying) dsuStopTimer();
        else if (dsuMore()) dsuPlay(dsuLastWasCommand && dsuPending.length > 0);
        else dsuReplay();
    } else if (!run) {
        performOperation(activeOperation || "search");
        return;
    } else if (playing) {
        stopPlaying();
    } else if (canStep(1)) {
        playing = true;
        queueNextStep();
    } else playRun();
    showAccount();
}

/* The first thing to see is the lab at work: a search that changes nothing, or the queued edges of a Disjoint Set. */
function playOpening() {
    if (FILMED) return;
    if (currentKey !== "disjointSet") {
        performOperation("search", true);
    } else dsuPlay(false);
}

/* After Run the drawing has to be in view. It only moves when it is not, and never under the menu bar. */
function showStage() {
    // A smooth scroll that is still under way would swallow this one, so it stops first.
    window.scrollTo({ top: window.scrollY, behavior: "instant" });
    visualStage.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
}

/* ---- data to work on ---- */

function resetState() {
    stopPlaying();
    const config = STRUCTURES[currentKey];
    state = config.kind === "dsu" ? dsuPresetState(dsuPresetKey) : cloneInitial(config.initial);
    dsuResetPlayer();
    clearInputError();
    trace = [`Loaded ${config.kind === "dsu" ? `${config.name}: ${state.title}` : config.name}.`];
    setHighlight({});
    selectedRef = null;
    setOperation("search");
    sampleCursor = 0;
    valueInput.value = suggestedValue("search");
    secondaryInput.value = config.secondValue || "";
    lastMetrics = { label: "Load", touched: structureSize(), measured: 0, growth: "O(1)", plan: [`Loaded the example for ${config.name}.`] };
    updateStructureUI();
    render();
}

const WORD_POOL = ["amber", "anchor", "bison", "brick", "cedar", "cider", "delta", "ember", "fable", "grove", "harbor", "indigo", "jasper", "kelp", "lumen", "maple", "nectar", "onyx", "pearl", "quartz", "river", "slate", "tulip", "umber", "violet", "willow"];
const TRIE_STEMS = ["ca", "co", "do", "ba", "st", "pl", "tr"];
const TRIE_TAILS = ["r", "t", "b", "p", "ne", "rt", "ll", "ck", "re", "ve", "sh"];

function randomInt(min, max) {
    return min + Math.floor(Math.random() * (max - min + 1));
}

function shuffled(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = randomInt(0, i);
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function distinctRandom(count, make) {
    const seen = new Set();
    let guard = 0;
    while (seen.size < count && guard < count * 40) {
        seen.add(make());
        guard += 1;
    }
    return Array.from(seen);
}

function randomDataset(key) {
    const config = STRUCTURES[key];
    const count = randomInt(5, 8);
    if (config.kind === "dsu") return dsuRandomState();
    if (config.kind === "graph") {
        const vertices = Array.from({
            length: randomInt(5, 7)
        }, (unused, index) => String.fromCharCode(65 + index));
        const edges = vertices.slice(1).map((vertex, index) => [vertices[randomInt(0, index)], vertex]);
        for (let extra = randomInt(1, 2); extra > 0; extra -= 1) {
            const a = vertices[randomInt(0, vertices.length - 1)];
            const b = vertices[randomInt(0, vertices.length - 1)];
            if (a !== b && !edges.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) edges.push([a, b]);
        }
        return {
            nodes: vertices,
            edges
        };
    }
    if (key === "map") {
        return shuffled(WORD_POOL).slice(0, count).map((word) => ({
            key: word,
            value: String(randomInt(1, 99))
        }));
    }
    if (key === "trie") {
        const stems = shuffled(TRIE_STEMS).slice(0, randomInt(2, 3));
        return distinctRandom(count, () => stems[randomInt(0, stems.length - 1)] + TRIE_TAILS[randomInt(0, TRIE_TAILS.length - 1)]);
    }
    const numeric = cloneInitial(config.initial).every((value) => Ops.isNumeric(value));
    if (numeric) return distinctRandom(count, () => String(randomInt(1, 99)));
    return shuffled(WORD_POOL).slice(0, count);
}

/* A search, or a removal, starts with a value that is in there. */
function randomizeState() {
    stopPlaying();
    clearInputError();
    const config = STRUCTURES[currentKey];
    const operation = activeOperation || "search";
    state = randomDataset(currentKey);
    if (config.kind === "heap") Ops.heapify(state);
    dsuResetPlayer();
    addTrace(`Random data for ${config.name}: ${Ops.plural(structureSize(), "item")}.`);
    setHighlight({});
    selectedRef = null;
    sampleCursor = 0;
    lastMetrics = { label: "Random data", touched: structureSize(), measured: 0, growth: "O(n)", plan: [`Made a new example for ${config.name}.`] };
    if (config.kind !== "dsu" && ["search", "remove"].includes(operation) && normalizeValue(valueInput.value)) {
        const items = config.kind === "graph" ? state.nodes.slice(1) : state.map(Ops.entryKey);
        valueInput.value = items[randomInt(0, items.length - 1)];
        updateCommandUI();
    }
    render();
}

/* ---- the account: result, numbers and the list of steps ---- */

/* What the panel says right now, whichever structure is on show. */
function accountNow() {
    const growth = operationConfig(activeOperation || "search")[2];
    if (invalid) return { tone: "is-failure", state: "Input required", title: invalid.title, detail: invalid.detail, steps: "0", value: "not run", growth };
    if (currentKey === "disjointSet") {
        if (!dsuFrame) return { tone: "is-idle", state: "Ready", title: state.title, detail: dsuIdleCaption(), steps: "-", value: "-", growth };
        const frame = dsuFrame;
        const cost = operationConfig(frame.operation)[2];
        if (!frame.outcome) return { tone: "is-running", state: `Step ${frame.index} of ${frame.total}`, title: frame.opText, detail: "The caption above the drawing says what happens now.", steps: `${frame.index} / ${frame.total}`, value: "...", growth: cost };
        const { tone, status, title, detail, steps, returned } = frame.outcome;
        return { tone, state: status, title, detail, steps: String(steps), value: returned, growth: cost };
    }
    if (!run) {
        return { tone: "is-idle", state: "Ready", title: `Press ${executeOperationButton.textContent.trim()}.`, detail: algorithmDetail.textContent, steps: "-", value: "-", growth };
    }
    const { result } = run;
    const cost = operationConfig(run.operation)[2];
    const last = result.steps.length - 1;
    if (stepIndex < last) {
        return { tone: "is-running", state: `Step ${stepIndex + 1} of ${last + 1}`, title: run.call, detail: "The result follows after the last step.", steps: String(highlight.cost), value: "...", growth: cost };
    }
    return { tone: result.tone, state: result.status, title: result.title, detail: result.detail, steps: String(result.touched), value: result.returned, growth: cost };
}

function showAccount() {
    const account = accountNow();
    resultBanner.className = `result-banner ${account.tone}`;
    [[resultState, account.state], [resultTitle, account.title], [resultDetail, account.detail], [resultSteps, account.steps], [resultValue, account.value], [resultGrowth, account.growth]].forEach(([node, text]) => {
        if (node.textContent !== text) node.textContent = text;
    });

    const dsu = currentKey === "disjointSet";
    if (dsu) {
        animationStatus.textContent = !dsuFrame ? "Ready" : dsuFrame.outcome ? `${operationConfig(dsuFrame.operation)[0]} complete` : `${operationConfig(dsuFrame.operation)[0]}, step ${dsuFrame.index} of ${dsuFrame.total}`;
    } else {
        const last = run ? run.result.steps.length - 1 : 0;
        animationStatus.textContent = !run ? "Ready" : stepIndex < last ? `${run.label}, step ${stepIndex + 1} of ${last + 1}` : `${run.label} complete`;
    }
    comparisonBubble.hidden = dsu || !highlight.text;
    comparisonBubble.textContent = dsu ? "" : highlight.text || "";
    comparisonBubble.setAttribute("aria-live", playing ? "off" : "polite");
    visualStage.classList.toggle("is-playing", playing || dsuPlaying);

    const steps = dsu ? (dsuFrame ? dsuLastRun.frames.map((frame) => frame.caption) : []) : run ? run.result.steps.map((item) => item.text) : [];
    const current = dsu ? (dsuFrame ? dsuFrame.index - 1 : 0) : stepIndex;
    showSteps(steps, current, dsu ? (dsuLastRun ? dsuLastRun.reached : 0) : run ? run.reached : 0);

    const running = playing || dsuPlaying;
    const fresh = !dsu && !run;
    const caption = running ? "Pause" : canStep(1) || fresh ? "Play" : "Replay";
    if (replayAnimationButton.textContent !== caption) replayAnimationButton.textContent = caption;
    stepBackButton.setAttribute("aria-disabled", String(!canStep(-1)));
    stepForwardButton.setAttribute("aria-disabled", String(!canStep(1)));
}

/* All steps keep their place from the start, so the panel does not grow while they appear one by one. */
function showSteps(steps, current, reached) {
    const key = steps.join("\n");
    if (stepList.dataset.steps !== key) {
        stepList.dataset.steps = key;
        stepList.innerHTML = steps.map((text, index) => `<li><button data-step="${index}" type="button">${escapeHTML(text)}</button></li>`).join("");
    }
    Array.from(stepList.children).forEach((item, index) => {
        item.classList.toggle("is-current", index === current);
        item.classList.toggle("is-ahead", index > reached);
        if (index === current) item.setAttribute("aria-current", "step");
        else item.removeAttribute("aria-current");
    });
    const now = stepList.children[current];
    if (!now) return;
    const top = now.offsetTop - stepList.offsetTop;
    if (top < stepList.scrollTop) stepList.scrollTop = Math.max(0, top - 8);
    else if (top + now.offsetHeight > stepList.scrollTop + stepList.clientHeight) stepList.scrollTop = top + now.offsetHeight - stepList.clientHeight + 8;
}

/* ---- the reference below the lab ---- */

function planForOperation(operation, primary, secondary) {
    const config = STRUCTURES[currentKey];
    const opName = operationConfig(operation)[0];
    if (config.kind === "dsu") {
        if (operation === "add") return [`find(${primary}) and find(${secondary}) walk up to their roots.`, "Same root: union returns False, the edge closes a cycle.", "Otherwise hang the smaller root under the bigger one and add the sizes."];
        if (operation === "search") return [`Walk from ${primary} up to the root.`, "On the way back, point every node on the path at the root.", "Return the root."];
        if (operation === "special") return [`find(${primary}) and find(${secondary}).`, "Compare the two roots.", "The same root means connected."];
        return ["Append the new element.", "parent[x] = x and size[x] = 1.", "One more group."];
    }
    if (config.kind === "graph") {
        const start = state.nodes[0] || "the first vertex";
        if (operation === "search" && graphTraversal() === "dfs") return [`Put ${start} on the stack and mark it as visited.`, "Go to the first neighbour that is new. Step back where there is none.", "A visited neighbour that is not the parent closes a cycle."];
        if (operation === "search") return [`Put ${start} into the queue.`, "Take the front vertex, and put its new neighbours at the back.", "Stop when the vertex is found or the queue is empty."];
        if (operation === "special") return [`Make sure ${primary} and ${secondary} exist.`, "Check whether the edge is there already.", "Write each end into the other one's list."];
        if (operation === "remove") return [`Find ${primary}.`, "Take it out of the list of vertices.", "Remove all its edges."];
        return [`Check that ${primary} is new.`, "Add it with an empty list of neighbours."];
    }
    if (config.kind === "trie") return ["Start at the root and read one letter at a time.", operation === "add" ? "Follow the letter, or add a node for it." : "Follow the letter, or stop if it is missing.", operation === "remove" ? "Remove the mark, and nodes nobody else needs." : operation === "special" ? "Collect every word below." : "Look for the mark at the last letter."];
    if (config.kind === "buckets") return currentKey === "hashTable" && operation === "special" ? ["Go through all buckets.", "Count the entries.", "Divide by the number of buckets."] : [`Turn ${primary} into a bucket number.`, "Look only through the chain in that bucket.", `${opName}: change that chain if needed.`];
    if (config.kind === "tree") return operation === "special" ? ["Visit the left part.", "Write down the key of the node.", "Visit the right part."] : [`Compare ${primary} with the current node.`, "Go left if it is smaller, right if it is bigger.", `${opName} when the place is reached.`];
    if (config.kind === "heap") return operation === "special" ? ["Take out the root.", "Move the last item to the root.", "Swap it downwards until the order is right."] : operation === "add" ? [`Put ${primary} at the end.`, "Compare it with its parent.", "Swap upwards while it is smaller."] : [`Compare the items one by one with ${primary}.`, operation === "remove" ? "Put the last item in its place, then repair the order." : "Stop at the first match."];
    if (currentKey === "array" && operation === "special") return [`Work out where slot ${secondary} starts.`, "Read it. No scan is needed."];
    if (operation === "add") return ["Go to the end that is open.", `Write ${primary} there.`];
    if (operation === "special" || (operation === "remove" && ["stack", "queue"].includes(currentKey))) return ["Go straight to the end that is known.", `${opName}: one step.`];
    return [currentKey === "stack" ? "Start at the top." : "Start at the first item.", `Compare one item after the other with ${primary}.`, operation === "remove" ? "Take it out and close the gap." : "Stop at the first match."];
}

function renderComplexity() {
    complexityList.innerHTML = OPERATIONS.map((key) => {
        const op = operationConfig(key);
        return `
        <article class="complexity-card${(activeOperation || "search") === key ? " active" : ""}">
            <div><strong>${op[0]}</strong><p>${op[4]}</p></div>
            <span><small>Best</small>${op[1]}</span>
            <span><small>Average</small>${op[2]}</span>
            <span><small>Worst</small>${op[3]}</span>
        </article>`;
    }).join("");
}

function complexityWeight(bigO, n) {
    if (bigO.includes("V + E")) return n * 1.8;
    if (bigO.includes("k + m")) return Math.max(1, String(valueInput.value || "").length + 2);
    if (bigO.includes("log")) return Math.log2(n + 1);
    if (bigO.includes("n") && !bigO.startsWith("~")) return n;
    if (bigO.includes("k")) return Math.max(1, String(valueInput.value || "").length);
    return 1;
}

function renderMetrics() {
    const touched = Math.max(0, lastMetrics.touched);
    lastOperation.textContent = lastMetrics.label;
    lastTouched.textContent = Ops.plural(touched, "item");
    lastMeasured.textContent = `${lastMetrics.measured.toFixed(3)} ms`;
    lastGrowth.textContent = lastMetrics.growth;
    operationBar.style.width = `${Math.min(100, Math.max(5, (touched / Math.max(1, structureSize())) * 100))}%`;
    operationPlan.innerHTML = lastMetrics.plan.map((item) => `<li>${escapeHTML(item)}</li>`).join("");
}

function renderComparison() {
    const operation = activeOperation || "search";
    const n = Math.max(1, structureSize());
    comparisonTitle.textContent = operation === "special" ? "Special operations of other structures" : "The same operation elsewhere";
    const rows = Object.entries(STRUCTURES)
        .filter(([key, config]) => config.kind !== "dsu" || key === currentKey)
        .map(([key, config]) => {
            const op = config.operations[operation];
            return { key, name: `${config.name}: ${op[0].toLowerCase()}`, growth: op[2], score: complexityWeight(op[2], n) };
        })
        .sort((a, b) => a.score - b.score);
    const top = rows.slice(0, 6);
    if (!top.some((row) => row.key === currentKey)) top.splice(5, 1, rows.find((row) => row.key === currentKey));
    const maxScore = Math.max(...top.map((row) => row.score), 1);
    comparisonList.innerHTML = top.map((row) => `
        <div class="comparison-row${row.key === currentKey ? " active" : ""}">
            <div><strong>${row.name}</strong><span>${row.growth}</span></div>
            <div aria-hidden="true" class="comparison-track"><span style="width:${Math.max(8, (row.score / maxScore) * 100)}%"></span></div>
        </div>`).join("");
}

function graphModelHTML() {
    const rows = state.nodes.map((node) => {
        const neighbors = neighborsOf(node);
        return `<span class="adj-row"><b>${escapeHTML(node)}:</b> <span>${neighbors.length ? neighbors.map(escapeHTML).join(", ") : "<i>none</i>"}</span></span>`;
    }).join("");
    const edges = state.edges.map((edge) => `${escapeHTML(edge[0])}-${escapeHTML(edge[1])}`).join("  ");
    return `<span class="model-heading">Adjacency list</span>${rows}` +
        `<span class="model-heading">Edges (${state.edges.length})</span><span class="adj-edges">${edges || "<i>none</i>"}</span>`;
}

function neighborsOf(node) {
    return Ops.neighborsOf(state, node);
}

function typedModel() {
    if (currentKey === "map") {
        return state.map((entry) => ({ key: entry.key, keyType: Ops.inferType(entry.key), value: entry.value, valueType: Ops.inferType(entry.value) }));
    }
    return state.map((value, index) => ({ index, value, type: currentKey === "trie" ? "word" : Ops.inferType(value) }));
}

function renderModel() {
    const kind = STRUCTURES[currentKey].kind;
    const custom = kind === "dsu" ? dsuModelHTML() : kind === "graph" ? graphModelHTML() : null;
    modelView.classList.toggle("is-adjacency", custom !== null);
    if (custom !== null) modelView.innerHTML = custom;
    else modelView.textContent = state.length ? `[\n${typedModel().map((row) => `  ${JSON.stringify(row)}`).join(",\n")}\n]` : "[]";
}

/* ---- the selected item ---- */

function trieWordFor(prefix) {
    return state.includes(prefix) ? prefix : state.find((word) => String(word).startsWith(prefix)) || "";
}

function selectionLabel(ref) {
    if (ref.kind === "dsu") return dsuSelectionLabel(ref.value);
    if (ref.kind === "map") return `Key ${ref.key} with the value ${ref.value}`;
    if (ref.kind === "graph") {
        const neighbors = neighborsOf(ref.value);
        return neighbors.length ? `Vertex ${ref.value}, ${Ops.plural(neighbors.length, "neighbour")}: ${neighbors.join(", ")}` : `Vertex ${ref.value}, without neighbours`;
    }
    if (ref.kind === "trie") {
        if (!ref.value) return `The root. ${Ops.plural(state.length, "word")} below it`;
        const below = state.filter((word) => word.startsWith(ref.value));
        return state.includes(ref.value) && below.length === 1 ? `The word ${ref.value}` : `The start ${ref.value}, for ${below.join(", ")}`;
    }
    const type = Ops.inferType(ref.value);
    if (currentKey === "heap") {
        const children = [ref.index * 2 + 1, ref.index * 2 + 2].filter((index) => index < state.length).map((index) => state[index]);
        const parent = ref.index ? `parent ${state[Math.floor((ref.index - 1) / 2)]}` : "the root";
        return `${ref.value} at index ${ref.index}: ${parent}, ${children.length ? `${children.length > 1 ? "children" : "child"} ${children.join(" and ")}` : "no children"}`;
    }
    if (["hashTable", "set"].includes(currentKey)) return `${ref.value} in bucket ${Ops.hashValue(ref.value, Ops.bucketCountFor(currentKey))}, a ${type}`;
    if (currentKey === "bst") return `Key ${ref.value}, a ${type}`;
    if (currentKey === "stack") return `${ref.value}, ${state.length - 1 - ref.index ? `${state.length - 1 - ref.index} below the top` : "on top"}, a ${type}`;
    return `${ref.value} at ${currentKey === "array" ? "index" : "position"} ${ref.index}, a ${type}`;
}

/* The same item again after the data has changed, or nothing if it is gone. */
function locateSelected() {
    const ref = selectedRef;
    if (!ref) return null;
    if (ref.kind === "dsu") return state.elements && state.elements.includes(ref.value) ? ref : null;
    if (ref.kind === "graph") return state.nodes && state.nodes.includes(ref.value) ? { ...ref, index: state.nodes.indexOf(ref.value) } : null;
    if (!Array.isArray(state)) return null;
    if (ref.kind === "map") {
        const entry = state.find((item) => item.key === ref.key);
        return entry ? { ...ref, value: entry.value, index: state.indexOf(entry) } : null;
    }
    if (ref.kind === "trie") return !ref.value || state.some((word) => word.startsWith(ref.value)) ? ref : null;
    if (String(state[ref.index]) === String(ref.value)) return ref;
    const index = state.findIndex((item) => String(item) === String(ref.value));
    return index < 0 ? null : { ...ref, index };
}

function renderSelection(changed = false) {
    selectedRef = locateSelected();
    const ref = selectedRef;
    const editable = Boolean(ref) && ref.kind !== "dsu" && !(ref.kind === "trie" && !ref.value);
    selectedCard.classList.toggle("has-selection", Boolean(ref));
    selectedLabel.textContent = ref ? selectionLabel(ref) : "Click an item to look at it or change it.";
    selectedFields.hidden = !ref;
    updateSelectedButton.hidden = !editable;
    editValueInput.closest("label").hidden = !editable;
    editSecondaryField.hidden = !ref || ref.kind !== "map";
    if (!ref || !changed) return;
    editError.hidden = true;
    editValueLabel.textContent = ref.kind === "map" ? "Key" : ref.kind === "trie" ? `Change ${trieWordFor(ref.value)} to` : ref.kind === "graph" ? "New name" : "New value";
    editValueInput.value = ref.kind === "map" ? ref.key : ref.kind === "trie" ? trieWordFor(ref.value) : ref.value;
    editSecondaryInput.value = ref.kind === "map" ? ref.value : "";
}

function selectRenderedItem(target) {
    const item = target.closest(".selectable");
    if (!item) return;
    if (playing) stopPlaying();
    const kind = item.dataset.kind;
    selectedRef = { kind, index: Number(item.dataset.index), value: item.dataset.value };
    if (kind === "map") selectedRef.key = item.dataset.key;
    render();
    renderSelection(true);
    if (matchMedia("(max-width: 960px)").matches) selectedCard.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
}

function clearSelection() {
    selectedRef = null;
    render();
}

function updateSelected() {
    if (!selectedRef || selectedRef.kind === "dsu") return;
    const fail = (text) => {
        editError.textContent = text;
        editError.hidden = false;
        editValueInput.focus();
    };
    // Steps can be looked at in any order, but only the finished data can be changed.
    stopPlaying();
    finishRun();
    const wanted = selectedRef;
    const ref = locateSelected();
    if (!ref) {
        render();
        selectedRef = null;
        return;
    }
    const typed = Ops.readTyped(editValueInput.value, readsType(currentKey, "add") ? valueTypeSelect.value : "auto");
    if (typed.error) return fail(typed.error);
    let next = typed.value;
    if (!next) return fail("Enter a new value first.");
    if (ref.kind === "graph") next = next.toUpperCase();
    if (ref.kind === "trie") next = next.toLowerCase();
    const old = ref.kind === "map" ? ref.key : ref.kind === "trie" ? trieWordFor(ref.value) : String(ref.value);
    const taken = ref.kind === "graph" ? state.nodes : state.map(Ops.entryKey);
    if (next !== old && taken.includes(next) && !["array", "linkedList", "stack", "queue", "deque", "heap"].includes(currentKey)) return fail(`${next} is already in there.`);

    if (ref.kind === "graph") {
        const rename = (node) => node === old ? next : node;
        state = { nodes: state.nodes.map(rename), edges: state.edges.map((edge) => edge.map(rename)) };
    } else if (ref.kind === "map") {
        state[ref.index] = { key: next, value: normalizeValue(editSecondaryInput.value) || state[ref.index].value };
    } else if (ref.kind === "trie") {
        state = state.map((word) => word === old ? next : word);
    } else {
        state[ref.index] = next;
        if (currentKey === "heap") Ops.heapify(state);
    }
    const index = ref.kind === "graph" ? state.nodes.indexOf(next) : state.findIndex((item) => Ops.entryKey(item) === next);
    selectedRef = { ...wanted, index: ["array", "linkedList", "stack", "queue", "deque"].includes(currentKey) ? ref.index : index, value: ref.kind === "map" ? state[ref.index].value : next };
    if (ref.kind === "map") selectedRef.key = next;
    const text = ref.kind === "map" ? `The pair is now ${next} with the value ${state[ref.index].value}.` : `Changed ${old} to ${next}.${currentKey === "heap" ? " The heap was put in order again." : ""}`;
    addTrace(text);
    setMetrics("special", { touched: 1, plan: ["Go to the selected item.", "Write the new value.", "Draw the structure again."] });
    lastMetrics.label = "Change";
    setHighlight({ hit: [ref.kind === "graph" || ref.kind === "trie" ? next : selectedRef.index], text });
    render({ moving: true });
    renderSelection(true);
}

/* ---- drawing ---- */

function render({ moving = false } = {}) {
    const config = STRUCTURES[currentKey];
    const size = structureSize();
    sizePill.textContent = `n = ${size}`;
    if (config.kind !== "dsu") dsuClearAttributes();
    traceList.innerHTML = trace.map((item) => `<li>${escapeHTML(item).replace(/-&gt;/g, '<span class="trace-arrow">-&gt;</span>')}</li>`).join("");
    renderModel();
    renderSelection();
    renderComplexity();
    renderMetrics();
    renderComparison();
    drawStructure(moving);
    showAccount();
}

const DRAWINGS = {
    array: drawArray,
    list: drawLinkedList,
    stack: drawStack,
    queue: drawLane,
    deque: drawLane,
    buckets: drawBuckets,
    tree: () => drawTree(false),
    heap: () => drawTree(true),
    graph: drawGraph,
    trie: drawTrie,
    dsu: () => renderDisjointSet()
};

/* Items that stay keep their identity between two drawings, so they can slide to their new place. */
function drawnItems() {
    const seen = new Map();
    return Array.from(visual.querySelectorAll(".selectable")).map((node) => {
        const name = `${node.classList[0]}|${node.dataset.key || node.dataset.value}`;
        const count = (seen.get(name) || 0) + 1;
        seen.set(name, count);
        return [`${name}|${count}`, node];
    });
}

function drawStructure(moving) {
    const config = STRUCTURES[currentKey];
    const slide = moving && config.kind !== "dsu" && !reducedMotion();
    const places = new Map();
    if (slide) drawnItems().forEach(([name, node]) => places.set(name, node.getBoundingClientRect()));
    const focused = visual.contains(document.activeElement) ? document.activeElement.closest(".selectable") : null;
    const focusName = focused && (drawnItems().find(([, node]) => node === focused) || [])[0];

    visualStage.dataset.kind = config.kind;
    if (!structureSize() && !highlight.ghost) visual.innerHTML = `<div class="empty-state"><strong>The ${escapeHTML(config.name.toLowerCase())} is empty.</strong><span>Add an item, or press Reset for the example.</span></div>`;
    else DRAWINGS[config.kind]();

    const items = drawnItems();
    if (focusName) {
        const again = items.find(([name]) => name === focusName);
        if (again) again[1].focus({ preventScroll: true });
    }
    if (slide) items.forEach(([name, node]) => {
        const before = places.get(name);
        if (!before) return;
        const now = node.getBoundingClientRect();
        const dx = before.left - now.left;
        const dy = before.top - now.top;
        if (Math.abs(dx) + Math.abs(dy) > 1) node.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], { duration: 240, easing: "ease-out" });
    });
    keepMarkInView();
}

/* Only a big structure is larger than the stage. The item in question is then scrolled to, inside the stage. */
function keepMarkInView() {
    if (visual.scrollWidth <= visual.clientWidth + 1 && visual.scrollHeight <= visual.clientHeight + 1) return;
    const mark = visual.querySelector(".animation-focus, .animation-result, .animation-miss, .is-fresh, .is-gone");
    if (!mark) return;
    const box = visual.getBoundingClientRect();
    const node = mark.getBoundingClientRect();
    if (node.left < box.left || node.right > box.right) visual.scrollLeft += node.left + node.width / 2 - box.left - box.width / 2;
    if (node.top < box.top || node.bottom > box.bottom) visual.scrollTop += node.top + node.height / 2 - box.top - box.height / 2;
}

/* The space for a drawing, and how much bigger than on a laptop things may get. */
function drawingBox() {
    const style = getComputedStyle(visual);
    const w = Math.max(240, visual.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight));
    const h = Math.max(180, visual.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom));
    return { w, h, grow: Math.max(1, Math.min(2.1, w / 860, h / 290)), rem: parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 };
}

/* Used by the Disjoint Set, whose drawing sets its own height. */
function stageScale() {
    return Math.max(1, Math.min(1.7, visualStage.clientWidth / 800));
}

function availableStageWidth() {
    return Math.max(280, visual.clientWidth - 32);
}

const listed = (names, name) => Boolean(names) && names.includes(name);

/* How an item is marked in the step on show. A selected item keeps its frame on top of that. */
function markClass(name, selected) {
    const marks = highlight;
    const mark = listed(marks.hit, name) ? "is-hit animation-result" :
        listed(marks.miss, name) ? "animation-miss" :
        listed(marks.gone, name) ? "is-gone" :
        listed(marks.fresh, name) ? "is-fresh" :
        listed(marks.focus, name) ? "animation-focus" :
        listed(marks.wait, name) ? "is-wait" :
        listed(marks.seen, name) ? "animation-done" : "";
    return `${mark}${selected ? " is-selected" : ""}`;
}

/* The value that is looked for travels with the item it is compared with. */
function needleData(name) {
    const { needle, focus, hit, miss, gone } = highlight;
    return needle && [focus, hit, miss, gone].some((names) => listed(names, name)) ? ` data-needle="${escapeHTML(needle)}"` : "";
}

function isSelected(kind, name) {
    if (!selectedRef || selectedRef.kind !== kind) return false;
    return kind === "linear" ? selectedRef.index === name : kind === "map" ? selectedRef.key === name : selectedRef.value === name;
}

/* The type is worth a line only where a structure mixes several. */
function typeBadge(value) {
    return Ops.hasMixedTypes(state) ? `<span class="type-badge">${escapeHTML(Ops.inferType(value))}</span>` : "";
}

function itemButton(classes, item, index, { style = "", inside = "", hint = "" } = {}) {
    return `<button class="${classes} selectable ${markClass(index, isSelected("linear", index))}" data-index="${index}" data-kind="linear" data-value="${escapeHTML(item)}"${needleData(index)}${style ? ` style="${style}"` : ""} title="${escapeHTML(item)}, ${Ops.inferType(item)}${hint}" type="button">${inside}<span>${escapeHTML(item)}</span>${typeBadge(item)}</button>`;
}

const longest = (items) => Math.max(1, ...items.map((item) => String(item).length));

/* Rows of equal cells: as few rows as possible, unless another one makes the text clearly bigger. */
function fitCells(count, letters, { w, h, grow, rem }, { label = 0, beside = 0, max = 150 } = {}) {
    let best = null;
    for (let rows = 1; rows <= Math.max(1, Math.min(count, 12)); rows += 1) {
        const columns = Math.ceil(count / rows);
        const slot = Math.min((w - 2) / columns, max * grow * (1 + beside));
        const width = slot / (1 + beside);
        const height = Math.min(h / rows - label * rem, width, max * grow);
        if (height < 26) break;
        const font = Math.max(11, Math.min(height * 0.36, (width - 12) / (letters * 0.62), 38 * grow));
        if (!best || font > best.font * 1.22) best = { rows, columns, width: Math.floor(width), height: Math.floor(height), font: Math.round(font * 10) / 10 };
    }
    if (best) return best;
    const width = Math.max(44, letters * 7 + 12);
    return { rows: 0, columns: Math.max(1, Math.floor(w / (width * (1 + beside)))), width, height: 34, font: 12 };
}

const cellStyle = (fit) => `--cols:${fit.columns}; --cell-w:${fit.width}px; --cell-h:${fit.height}px; --cell-font:${fit.font}px`;
const ghostLetters = () => run && highlight.ghost ? String(run.result.returned) : "";

function drawArray() {
    const fit = fitCells(state.length + (highlight.ghost ? 1 : 0), longest([...state, ghostLetters()]), drawingBox(), { label: 37, max: 150 });
    const slot = (index, inside) => `<div class="array-item"><div class="index-label">${index}</div>${inside}</div>`;
    visual.innerHTML = `<div class="array-row" style="${cellStyle(fit)}">${state.map((item, index) => slot(index, itemButton("ds-cell", item, index))).join("")}${highlight.ghost ? slot(state.length, '<div class="ds-ghost"></div>') : ""}</div>`;
}

const POINTER = '<svg aria-hidden="true" class="pointer" viewBox="0 0 28 12"><path d="M0 6h26M20 1l6 5-6 5"/></svg>';

function endLabel(index, first, last) {
    if (state.length === 1) return `${first} and ${last}`;
    return index === 0 ? first : index === state.length - 1 ? last : "&nbsp;";
}

function drawLinkedList() {
    const count = state.length + 1 + (highlight.ghost ? 1 : 0);
    const fit = fitCells(count, longest([...state, "null", ghostLetters()]), drawingBox(), { label: 37, beside: 0.42, max: 112 });
    visual.innerHTML = `<div class="list-row" style="${cellStyle(fit)}">${state.map((item, index) => `
        <div class="list-link"><div class="array-item"><div class="role-label">${endLabel(index, "head", "tail")}</div>${itemButton("ds-node", item, index)}</div><span class="arrow">${highlight.ghost && index === state.length - 1 ? "" : POINTER}</span></div>`).join("")}
        ${highlight.ghost ? '<div class="list-link"><div class="array-item"><div class="role-label">&nbsp;</div><div class="ds-ghost"></div></div><span class="arrow"></span></div>' : ""}
        <div class="list-link"><div class="array-item"><div class="role-label">&nbsp;</div><span class="null-terminator">null</span></div></div>
    </div>`;
}

/* Queue and deque: a lane that is open where items come and go. */
function drawLane() {
    const deque = currentKey === "deque";
    const fit = fitCells(state.length + (highlight.ghost ? 1 : 0), longest([...state, ghostLetters()]), drawingBox(), { label: 50, max: 140 });
    const ghost = '<div class="array-item"><div class="role-label">&nbsp;</div><div class="ds-ghost"></div></div>';
    visual.innerHTML = `<div class="${deque ? "deque-row" : "queue-row"} lane" style="${cellStyle(fit)}">${highlight.ghost === "front" ? ghost : ""}${state.map((item, index) => `
        <div class="array-item"><div class="role-label">${endLabel(index, "front", "back")}</div>${itemButton("ds-node", item, index)}</div>`).join("")}${highlight.ghost === "back" ? ghost : ""}</div>`;
}

function drawStack() {
    const box = drawingBox();
    const count = state.length + (highlight.ghost ? 1 : 0);
    const height = Math.floor(Math.max(26, Math.min((box.h - 12) / Math.max(4, count), 58 * box.grow)));
    const width = Math.floor(Math.min(box.w - 130, 300 * box.grow));
    const font = Math.max(12, Math.min(height * 0.42, (width - 24) / (longest([...state, ghostLetters()]) * 0.62), 30 * box.grow));
    visual.innerHTML = `<div class="stack-column" style="--cell-w:${width}px; --cell-h:${height}px; --cell-font:${font.toFixed(1)}px">
        ${state.map((item, index) => `<div class="stack-item"><small class="slot-index">${index}</small>${itemButton("ds-cell stack-cell", item, index)}<span class="role-label">${index === state.length - 1 ? "top" : index === 0 ? "bottom" : ""}</span></div>`).join("")}
        ${highlight.ghost ? '<div class="stack-item"><small class="slot-index"></small><div class="ds-ghost"></div><span class="role-label"></span></div>' : ""}
    </div>`;
}

function drawBuckets() {
    const box = drawingBox();
    const isMap = currentKey === "map";
    const count = Ops.bucketCountFor(currentKey);
    const buckets = Array.from({ length: count }, () => []);
    state.forEach((entry, index) => buckets[Ops.hashValue(Ops.entryKey(entry), count)].push({ entry, index }));
    const height = Math.floor(Math.max(32, Math.min(box.h / count, 74 * box.grow)));
    const longestChain = Math.max(1, ...buckets.map((bucket) => bucket.length));
    const letters = longest(state.map((entry) => isMap ? `${entry.key}${entry.value}==` : entry));
    const room = (box.w - 64) / longestChain - 34;
    const font = Math.max(11, Math.min((height - 10) * 0.46, (room - 22) / (letters * 0.62), 26 * box.grow));
    visual.innerHTML = `<div class="bucket-table" style="--row-h:${height}px; --cell-font:${font.toFixed(1)}px">
        ${buckets.map((bucket, number) => `
        <div class="bucket-row${highlight.bucket === number ? " is-active-bucket" : ""}">
            <div class="bucket-label">${number}</div>
            <div class="bucket-chain">${bucket.length ? bucket.map(({ entry, index }) => {
                const name = Ops.entryKey(entry);
                const text = isMap ? `<span>${escapeHTML(name)}</span><small class="entry-value">${escapeHTML(entry.value)}</small>` : `<span>${escapeHTML(name)}</span>${typeBadge(entry)}`;
                const value = isMap ? entry.value : entry;
                return `<button class="ds-node selectable ${markClass(index, isSelected(isMap ? "map" : "linear", isMap ? name : index))}" data-index="${index}" data-key="${escapeHTML(name)}" data-kind="${isMap ? "map" : "linear"}" data-value="${escapeHTML(value)}" title="${escapeHTML(isMap ? `${name}: ${value}` : `${name}, ${Ops.inferType(name)}`)}" type="button">${text}</button>`;
            }).join(`<span class="arrow">${POINTER}</span>`) : '<span class="role-label">empty</span>'}</div>
        </div>`).join("")}
    </div>`;
}

/* ---- trees ---- */

function drawTree(isHeap) {
    const box = drawingBox();
    const entries = [];
    let columns = 0;
    let depth = 0;
    if (isHeap) {
        depth = Math.floor(Math.log2(state.length));
        columns = 2 ** depth;
        state.forEach((value, index) => {
            const level = Math.floor(Math.log2(index + 1));
            entries.push({ value, index, level, column: (index + 1.5 - 2 ** level) * (columns / 2 ** level), parent: index ? Math.floor((index - 1) / 2) : null });
        });
    } else {
        const places = new Map(state.map((value, index) => [String(value), index]));
        (function place(node, level, parent, side) {
            if (!node) return;
            depth = Math.max(depth, level);
            const entry = { value: node.value, index: places.get(String(node.value)), level, parent, side };
            place(node.left, level + 1, entry, "left");
            entry.column = columns + 0.5;
            columns += 1;
            entries.push(entry);
            place(node.right, level + 1, entry, "right");
        })(Ops.buildBST(state), 0, null, "");
        entries.sort((a, b) => a.level - b.level || a.column - b.column);
    }

    const letters = longest(state);
    const strip = isHeap ? 58 * Math.min(1.5, box.grow) : 0;
    const free = box.h - strip;
    const level = Math.max(isHeap ? 46 : 50, free / (depth + 1));
    const slot = Math.max(30, Math.min(box.w / columns, 190 * box.grow));
    const nodeHeight = Math.round(Math.max(26, Math.min(level * 0.62, 62 * box.grow)));
    const nodeWidth = Math.round(Math.min(slot * 0.94, Math.max(nodeHeight * 1.5, letters * nodeHeight * 0.3 + 24)));
    const font = Math.max(11, Math.min(nodeHeight * 0.46, (nodeWidth - 8) / (letters * 0.62), 30 * box.grow));
    const width = Math.round(Math.max(columns * slot, nodeWidth));
    const height = Math.floor((depth + 1) * level);
    entries.forEach((entry) => {
        entry.x = entry.column * slot;
        entry.y = (entry.level + 0.5) * level;
    });

    const onPath = (entry) => highlight.needle && [highlight.seen, highlight.focus, highlight.hit, highlight.miss, highlight.gone].some((names) => listed(names, entry.index));
    const chips = !isHeap && level - nodeHeight >= 22;
    const links = entries.filter((entry) => entry.parent !== null).map((entry) => {
        const from = isHeap ? entries[entry.parent] : entry.parent;
        const walked = !isHeap && onPath(entry) && onPath(from);
        const [y1, y2] = [from.y + nodeHeight / 2, entry.y - nodeHeight / 2];
        const [x, y] = [(from.x + entry.x) / 2, (y1 + y2) / 2];
        return `<line class="${walked ? "is-walked" : ""}" x1="${from.x.toFixed(1)}" x2="${entry.x.toFixed(1)}" y1="${y1.toFixed(1)}" y2="${y2.toFixed(1)}" />${chips ? `<circle class="edge-chip" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="10" /><text class="edge-label${walked ? " is-walked" : ""}" x="${x.toFixed(1)}" y="${y.toFixed(1)}">${entry.side === "left" ? "&lt;" : "&gt;"}</text>` : ""}`;
    });

    const cell = Math.min(box.w / state.length, 64 * box.grow);
    visual.innerHTML = `<div class="tree-canvas" style="width:${width}px; height:${height}px; --node-w:${nodeWidth}px; --node-h:${nodeHeight}px; --cell-font:${font.toFixed(1)}px">
        <svg aria-hidden="true" class="link-layer" viewBox="0 0 ${width} ${height}">${links.join("")}</svg>
        ${entries.map((entry) => itemButton("tree-node", entry.value, entry.index, { style: `left:${(entry.x - nodeWidth / 2).toFixed(1)}px; top:${(entry.y - nodeHeight / 2).toFixed(1)}px` })).join("")}
    </div>${isHeap ? `<div aria-label="The same heap as an array" class="heap-array" role="group" style="--cell-w:${Math.floor(cell)}px; --cell-h:${Math.floor(strip * 0.56)}px; --cell-font:${Math.max(11, Math.min(strip * 0.28, (cell - 8) / (letters * 0.62))).toFixed(1)}px">
        ${state.map((item, index) => `<div class="heap-slot"><small class="slot-index">${index}</small>${itemButton("ds-cell", item, index, { hint: index ? `, parent at ${Math.floor((index - 1) / 2)}` : ", the root" })}</div>`).join("")}</div>` : ""}`;
}

/* A word reads from left to right, one node for each letter. */
function drawTrie() {
    const box = drawingBox();
    const nodes = [];
    let rows = 0;
    let depth = 0;
    (function place(node, level, parent) {
        depth = Math.max(depth, level);
        const entry = { node, level, parent };
        nodes.push(entry);
        const children = Object.values(node.children).map((child) => place(child, level + 1, entry));
        entry.row = children.length ? (children[0].row + children[children.length - 1].row) / 2 : (rows += 1) - 0.5;
        return entry;
    })(Ops.buildTrie(state), 0, null);

    const rowHeight = Math.max(34, Math.min(box.h / rows, 150 * box.grow));
    const tagged = rowHeight >= 48;
    const slot = Math.min(box.w / (depth + 1), 210 * box.grow);
    const size = Math.round(Math.min(rowHeight - (tagged ? 24 : 6), slot * 0.62, 60 * box.grow));
    const width = Math.round((depth + 1) * slot);
    const height = Math.floor(rows * rowHeight);
    nodes.forEach((entry) => {
        entry.x = (entry.level + 0.5) * slot;
        entry.y = entry.row * rowHeight - (tagged ? 9 : 0);
    });
    const marked = (entry) => [highlight.seen, highlight.focus, highlight.hit].some((names) => listed(names, entry.node.wordPrefix));
    visual.innerHTML = `<div class="trie-canvas" style="width:${width}px; height:${height}px; --node-w:${size}px; --node-h:${size}px; --cell-font:${Math.max(12, size * 0.46).toFixed(1)}px">
        <svg aria-hidden="true" class="link-layer" viewBox="0 0 ${width} ${height}">${nodes.filter((entry) => entry.parent).map((entry) => `<line class="${marked(entry) && marked(entry.parent) ? "is-walked" : ""}" x1="${(entry.parent.x + size / 2).toFixed(1)}" x2="${(entry.x - size / 2).toFixed(1)}" y1="${entry.parent.y.toFixed(1)}" y2="${entry.y.toFixed(1)}" />`).join("")}</svg>
        ${nodes.map(({ node, x, y }, index) => {
            const prefix = node.wordPrefix;
            const title = node.root ? "The root" : `${prefix}${node.terminal ? ", a word" : ""}`;
            return `<button class="trie-node selectable ${node.terminal ? "is-terminal " : ""}${node.root ? "is-root " : ""}${markClass(prefix, isSelected("trie", prefix))}" data-index="${index}" data-kind="trie" data-value="${escapeHTML(prefix)}" style="left:${(x - size / 2).toFixed(1)}px; top:${(y - size / 2).toFixed(1)}px" title="${escapeHTML(title)}" type="button"><span>${node.root ? "&#9679;" : escapeHTML(node.char)}</span></button>${tagged && node.terminal ? `<small class="word-tag" style="left:${x.toFixed(1)}px; top:${(y + size / 2 + 2).toFixed(1)}px">${escapeHTML(prefix)}</small>` : ""}`;
        }).join("")}
    </div>`;
}

/* ---- graphs ---- */

/* The parts of the graph, each as layers: the start, everything one edge away, two edges away, ... */
function graphLayers() {
    const seen = new Set();
    const parts = [];
    state.nodes.forEach((root) => {
        if (seen.has(root)) return;
        const layers = [];
        let frontier = [root];
        seen.add(root);
        while (frontier.length) {
            layers.push(frontier);
            const next = [];
            frontier.forEach((node) => neighborsOf(node).forEach((neighbor) => {
                if (seen.has(neighbor)) return;
                seen.add(neighbor);
                next.push(neighbor);
            }));
            frontier = next;
        }
        parts.push(layers);
    });
    return parts;
}

/* Layers from left to right or from top to bottom, whichever leaves more room, or a ring for a crowd. */
function graphLayout(box) {
    const parts = graphLayers();
    const wide = parts.map((layers) => Math.max(...layers.map((layer) => layer.length)));
    const deep = parts.map((layers) => layers.length);
    const sum = (values) => values.reduce((total, value) => total + value, 0);
    const across = { columns: sum(deep), rows: Math.max(...wide), sideways: true };
    const down = { columns: sum(wide), rows: Math.max(...deep), sideways: false };
    const room = ({ columns, rows }) => Math.min(box.w / columns, box.h / rows);
    const plan = room(across) >= room(down) ? across : down;
    const positions = new Map();
    if (room(plan) >= 56) {
        const stepX = Math.min(box.w / plan.columns, 230 * box.grow);
        const stepY = Math.min(box.h / plan.rows, 170 * box.grow);
        const [width, height] = [stepX * plan.columns, stepY * plan.rows];
        let offset = 0;
        parts.forEach((layers, part) => {
            const lanes = plan.sideways ? plan.rows : wide[part];
            layers.forEach((layer, depth) => layer.forEach((node, place) => {
                const lane = (lanes - layer.length) / 2 + place + 0.5;
                positions.set(node, plan.sideways ? { x: (offset + depth + 0.5) * stepX, y: lane * stepY } : { x: (offset + lane) * stepX, y: (depth + 0.5) * stepY });
            }));
            offset += plan.sideways ? deep[part] : wide[part];
        });
        return { positions, width, height, radius: Math.round(Math.min(room(plan) * 0.31, 40 * box.grow)) };
    }
    const count = state.nodes.length;
    const radius = 17;
    const reach = Math.max(box.h / 2 - radius - 4, 24 / Math.sin(Math.PI / count));
    const [width, height] = [Math.max(Math.min(box.w, reach * 3.4), (reach + radius) * 2 + 4), (reach + radius) * 2 + 4];
    state.nodes.forEach((node, index) => {
        const angle = -Math.PI / 2 + (index / count) * Math.PI * 2;
        positions.set(node, { x: width / 2 + Math.cos(angle) * (width / 2 - radius - 2), y: height / 2 + Math.sin(angle) * reach });
    });
    return { positions, width, height, radius };
}

function drawGraph() {
    const { positions, width, height, radius } = graphLayout(drawingBox());
    const pairKey = (edge) => edge ? [...edge].sort().join("\u0000") : null;
    const cycle = pairKey(highlight.cycle);
    const active = pairKey(highlight.edge);
    const lost = (highlight.goneEdges || []).map(pairKey);
    const order = highlight.order || [];
    const edges = state.edges.map((edge) => {
        const [a, b] = edge.map((node) => positions.get(node));
        const others = state.nodes.filter((node) => !edge.includes(node)).map((node) => positions.get(node));
        const key = pairKey(edge);
        const classes = ["graph-edge", key === active ? "is-active-edge" : "", key === cycle ? "is-cycle-edge" : "", lost.includes(key) ? "is-gone-edge" : ""].filter(Boolean).join(" ");
        return `<path class="${classes}" d="${Ops.edgePath(a, b, others, radius)}" data-edge="${escapeHTML(edge[0])}-${escapeHTML(edge[1])}" />`;
    });
    visual.innerHTML = `<div class="graph-canvas" style="width:${Math.round(width)}px; height:${Math.floor(height)}px; --node-w:${radius * 2}px; --node-h:${radius * 2}px; --cell-font:${Math.max(12, Math.min(radius * 0.72, (radius * 2 - 8) / (longest(state.nodes) * 0.62))).toFixed(1)}px">
        <svg aria-hidden="true" class="link-layer" viewBox="0 0 ${Math.round(width)} ${Math.round(height)}">${edges.join("")}</svg>
        ${state.nodes.map((node, index) => {
            const { x, y } = positions.get(node);
            const degree = neighborsOf(node).length;
            const visit = order.indexOf(node) + 1;
            return `<button class="graph-node selectable ${markClass(node, isSelected("graph", node))}" data-index="${index}" data-kind="graph" data-value="${escapeHTML(node)}" style="left:${(x - radius).toFixed(1)}px; top:${(y - radius).toFixed(1)}px" title="${escapeHTML(node)}, ${Ops.plural(degree, "neighbour")}" type="button"><span>${escapeHTML(node)}</span>${visit ? `<small class="visit-badge" title="Visited as number ${visit}">${visit}</small>` : ""}<small class="degree-badge">${degree}</small></button>`;
        }).join("")}
    </div>`;
}

/* ---- Disjoint Set: its own frames and its own player ---- */

const DSU_RADIUS = 27;
const DSU_SLOT = 96;
const DSU_LEVEL = 90;
const DSU_QUEUE_WIDTH = 188;
const DSU_OPERATION_FOR = {
    union: "add",
    find: "search",
    connected: "special",
    makeset: "remove"
};

let dsuPresetKey = "redundant";
let dsuPending = [];
let dsuFrame = null;
let dsuTimer = 0;
let dsuPlaying = false;
let dsuStopAtItemEnd = false;
let dsuItemsLeft = Infinity;
let dsuLastWasCommand = false;
let dsuLastRun = null;
let dsuPast = [];
let dsuStart = null;
let dsuDepthLevels = 0;

function dsuItemLabel(preset, op, a, b) {
    if (op === "union" && preset.noun === "edge") return `${a}-${b}`;
    if (op === "union" || op === "connected") return `${op}(${a}, ${b})`;
    return `${op}(${a})`;
}

function dsuBuildState(key, preset) {
    const elements = preset.elements.slice();
    const parent = elements.map((label, index) => {
        const target = preset.parent[label];
        return target !== undefined && elements.includes(target) ? elements.indexOf(target) : index;
    });
    const size = elements.map(() => 1);
    elements.forEach((unused, index) => {
        let node = index;
        let guard = 0;
        while (parent[node] !== node && guard < elements.length) {
            node = parent[node];
            size[node] += 1;
            guard += 1;
        }
    });
    return {
        preset: key,
        title: preset.title,
        listTitle: preset.listTitle,
        noun: preset.noun,
        answerMode: Boolean(preset.answerMode),
        elements,
        parent,
        size,
        components: parent.filter((p, index) => p === index).length,
        queue: preset.items.map(([op, a, b]) => ({
            op,
            a,
            b,
            label: dsuItemLabel(preset, op, a, b),
            status: "pending"
        })),
        cursor: 0,
        answer: null,
        answerPair: null
    };
}

function dsuPresetState(key) {
    const name = DSU_PRESETS[key] ? key : "redundant";
    return dsuBuildState(name, DSU_PRESETS[name]);
}

function dsuRandomState() {
    const n = randomInt(6, 8);
    const elements = Array.from({
        length: n
    }, (unused, index) => String(index + 1));
    const edges = elements.slice(1).map((label, index) => [elements[randomInt(0, index)], label]);
    for (let guard = 0; guard < 20; guard += 1) {
        const a = randomInt(1, n);
        const b = randomInt(1, n);
        if (a !== b && !edges.some(([x, y]) => (x === String(a) && y === String(b)) || (x === String(b) && y === String(a)))) {
            edges.push([String(Math.min(a, b)), String(Math.max(a, b))]);
            break;
        }
    }
    return dsuBuildState("random", {
        title: "Random edges",
        listTitle: "Edges in order",
        noun: "edge",
        answerMode: true,
        elements,
        parent: {},
        items: shuffled(edges).map(([a, b]) => ["union", a, b])
    });
}

function dsuRootOf(work, index) {
    let node = index;
    let guard = 0;
    while (work.parent[node] !== node && guard <= work.parent.length) {
        node = work.parent[node];
        guard += 1;
    }
    return node;
}

function dsuListText(labels) {
    if (labels.length <= 1) return labels.join("");
    return `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
}

function dsuRecorder(work) {
    const frames = [];
    return {
        frames,
        push(focus, caption) {
            frames.push({
                state: cloneInitial(work),
                focus,
                caption
            });
        }
    };
}

function dsuFindFrames(work, rec, x, opText, extra = {}) {
    const L = (index) => work.elements[index];
    const layout = work.parent.slice();
    const path = [x];
    let node = x;
    for (let guard = 0; guard <= work.parent.length; guard += 1) {
        const parent = work.parent[node];
        if (parent === node) {
            rec.push({
                ...extra,
                type: "find-root",
                op: opText,
                path: path.slice(),
                current: node,
                root: node,
                layout,
                read: [node]
            }, path.length === 1 ? `find(${L(x)}): parent[${L(node)}] = ${L(node)}, so ${L(node)} is its own root` : `find(${L(x)}): parent[${L(node)}] = ${L(node)}, so ${L(node)} is the root`);
            break;
        }
        rec.push({
            ...extra,
            type: "find-walk",
            op: opText,
            path: path.slice(),
            current: node,
            layout,
            read: [node]
        }, `find(${L(x)}): parent[${L(node)}] = ${L(parent)}, walk up to ${L(parent)}`);
        node = parent;
        path.push(node);
    }
    const root = node;
    const repointed = [];
    for (let k = path.length - 3; k >= 0; k -= 1) {
        const target = path[k];
        const old = work.parent[target];
        work.parent[target] = root;
        repointed.push(target);
        rec.push({
            ...extra,
            type: "compress",
            op: opText,
            path: path.slice(),
            root,
            layout,
            repointed: repointed.slice(),
            newRepoint: target,
            ghost: [target, old],
            written: [target]
        }, `parent[${L(target)}] = find(${L(old)}) = ${L(root)}, it was ${L(old)}`);
    }
    if (repointed.length) {
        rec.push({
            ...extra,
            type: "compressed",
            op: opText,
            root,
            repointed: repointed.slice(),
            settled: true
        }, `Path compressed: ${dsuListText(repointed.map(L))} now point${repointed.length === 1 ? "s" : ""} straight at ${L(root)}`);
    }
    return {
        root,
        reads: path.length,
        repointed
    };
}

function dsuUnionFrames(work, rec, a, b, opText) {
    const L = (index) => work.elements[index];
    const first = dsuFindFrames(work, rec, a, opText);
    const second = dsuFindFrames(work, rec, b, opText, {
        found: [first.root],
        tags: {
            [first.root]: "ra"
        }
    });
    const reads = first.reads + second.reads;
    if (first.root === second.root) {
        rec.push({
            type: "redundant",
            op: opText,
            root: first.root,
            found: [first.root],
            redundant: [a, b],
            tags: {
                [first.root]: "ra = rb"
            }
        }, `find(${L(a)}) = find(${L(b)}) = ${L(first.root)}: already connected, union returns False`);
        return {
            merged: false,
            root: first.root,
            reads,
            repointed: first.repointed.concat(second.repointed)
        };
    }
    let ra = first.root;
    let rb = second.root;
    const sizeA = work.size[ra];
    const sizeB = work.size[rb];
    const swap = sizeA < sizeB;
    if (swap) [ra, rb] = [rb, ra];
    const compare = swap ?
        `size[${L(first.root)}] = ${sizeA} < size[${L(second.root)}] = ${sizeB}: swap, so the smaller root ${L(rb)} goes under ${L(ra)}` :
        sizeA === sizeB ?
        `size[${L(ra)}] = ${sizeA}, size[${L(rb)}] = ${sizeB}: equal, so ${L(rb)} goes under ${L(ra)}` :
        `size[${L(ra)}] = ${sizeA} > size[${L(rb)}] = ${sizeB}: the smaller root ${L(rb)} goes under ${L(ra)}`;
    rec.push({
        type: "compare",
        op: opText,
        compare: [ra, rb],
        found: [ra, rb],
        tags: {
            [ra]: "ra",
            [rb]: "rb"
        },
        readSize: [ra, rb]
    }, compare);
    const moved = work.parent.map((unused, index) => index).filter((index) => dsuRootOf(work, index) === rb);
    work.parent[rb] = ra;
    work.size[ra] += work.size[rb];
    work.components -= 1;
    rec.push({
        type: "link",
        op: opText,
        link: [rb, ra],
        moved,
        root: ra,
        found: [ra],
        tags: {
            [ra]: "ra",
            [rb]: "rb"
        },
        written: [rb],
        writtenSize: [ra],
        counter: true
    }, `parent[${L(rb)}] = ${L(ra)}, size[${L(ra)}] = ${work.size[ra]}. Components ${work.components + 1} to ${work.components}`);
    return {
        merged: true,
        ra,
        rb,
        swap,
        reads,
        repointed: first.repointed.concat(second.repointed)
    };
}

function dsuOperationFrames(source, op, aLabel, bLabel, index) {
    const work = cloneInitial(source);
    const rec = dsuRecorder(work);
    const L = (i) => work.elements[i];
    const item = index === null ? null : work.queue[index];
    if (item) item.status = "current";
    const opText = item && op === "union" && work.noun === "edge" ? `union(${aLabel}, ${bLabel})` : op === "makeset" ? `make_set(${aLabel})` : op === "union" || op === "connected" ? `${op}(${aLabel}, ${bLabel})` : `find(${aLabel})`;
    const a = work.elements.indexOf(aLabel);
    const b = work.elements.indexOf(bLabel);
    let outcome;
    let status = "done";

    if (op === "makeset") {
        work.elements.push(aLabel);
        work.parent.push(work.elements.length - 1);
        work.size.push(1);
        work.components += 1;
        const added = work.elements.length - 1;
        rec.push({
            type: "make-set",
            op: opText,
            current: added,
            written: [added],
            writtenSize: [added],
            counter: true
        }, `parent[${aLabel}] = ${aLabel}, size[${aLabel}] = 1: a new group of one. Components ${work.components - 1} to ${work.components}`);
        outcome = {
            tone: "is-success",
            status: "Element added",
            title: `make_set(${aLabel}): ${aLabel} is its own root`,
            detail: `Components ${work.components - 1} to ${work.components}.`,
            returned: aLabel,
            steps: 1,
            trace: `make_set(${aLabel}): new group {${aLabel}}. Components ${work.components}.`
        };
    } else if (op === "find") {
        const result = dsuFindFrames(work, rec, a, opText);
        const compressed = result.repointed.map(L);
        outcome = {
            tone: "is-success",
            status: "Root found",
            title: `find(${aLabel}) = ${L(result.root)}`,
            detail: compressed.length ? `Path compression re-pointed ${dsuListText(compressed)} straight at ${L(result.root)}.` : `${aLabel} was ${result.reads === 1 ? "a root already" : "one step from its root"}: nothing to compress.`,
            returned: L(result.root),
            steps: result.reads,
            trace: compressed.length ? `find(${aLabel}) walked ${result.reads - 1} steps to ${L(result.root)} and re-pointed ${dsuListText(compressed)}.` : `find(${aLabel}) = ${L(result.root)} after ${result.reads} ${result.reads === 1 ? "read" : "reads"}.`
        };
        status = `root ${L(result.root)}`;
    } else if (op === "connected") {
        const first = dsuFindFrames(work, rec, a, opText);
        const second = dsuFindFrames(work, rec, b, opText, {
            found: [first.root],
            tags: {
                [first.root]: "ra"
            }
        });
        const same = first.root === second.root;
        rec.push({
            type: "connected",
            op: opText,
            found: same ? [first.root] : [first.root, second.root],
            tags: same ? {
                [first.root]: "ra = rb"
            } : {
                [first.root]: "ra",
                [second.root]: "rb"
            },
            pair: [a, b],
            connected: same
        }, same ? `find(${aLabel}) = find(${bLabel}) = ${L(first.root)}: connected, True` : `find(${aLabel}) = ${L(first.root)}, find(${bLabel}) = ${L(second.root)}: different roots, False`);
        outcome = {
            tone: same ? "is-success" : "is-info",
            status: same ? "Same group" : "Different groups",
            title: `connected(${aLabel}, ${bLabel}) = ${same ? "True" : "False"}`,
            detail: same ? `Both finds return ${L(first.root)}.` : `find(${aLabel}) = ${L(first.root)} but find(${bLabel}) = ${L(second.root)}.`,
            returned: same ? "True" : "False",
            steps: first.reads + second.reads,
            trace: `connected(${aLabel}, ${bLabel}): roots ${L(first.root)} and ${L(second.root)}, ${same ? "True" : "False"}.`
        };
        status = same ? "True" : "False";
    } else {
        const result = dsuUnionFrames(work, rec, a, b, opText);
        if (result.merged) {
            outcome = {
                tone: "is-success",
                status: "union returned True",
                title: `${opText}: ${L(result.rb)} now hangs under ${L(result.ra)}`,
                detail: `size[${L(result.ra)}] = ${work.size[result.ra]}. Components ${work.components + 1} to ${work.components}.`,
                returned: "True",
                steps: result.reads,
                trace: `${opText}: ${L(result.rb)} hangs under ${L(result.ra)} (size ${work.size[result.ra]}). Components ${work.components}.`
            };
            status = "merged";
        } else {
            const isAnswer = Boolean(item) && work.answerMode && !work.answer;
            const edge = `${aLabel}-${bLabel}`;
            if (isAnswer) {
                work.answer = edge;
                work.answerPair = [a, b];
            }
            outcome = {
                tone: "is-info",
                status: isAnswer ? "Redundant edge found" : "union returned False",
                title: `${opText} returned False: ${aLabel} and ${bLabel} already share root ${L(result.root)}`,
                detail: isAnswer ? `Edge ${edge} closes a cycle, so it is the answer: [${aLabel}, ${bLabel}].` : "Both ends were already in one group, so nothing was merged.",
                returned: "False",
                steps: result.reads,
                trace: isAnswer ? `${opText} returned False: same root ${L(result.root)}. Redundant edge ${edge}.` : `${opText} returned False: same root ${L(result.root)}.`
            };
            status = isAnswer ? "answer" : item && work.answerMode ? "cycle" : "same root";
        }
    }

    const frames = rec.frames;
    const last = frames[frames.length - 1];
    if (item) {
        last.state.queue[index].status = status;
        last.state.cursor = index + 1;
        last.state.answer = work.answer;
        last.state.answerPair = work.answerPair;
        if (last.state.cursor === last.state.queue.length && last.state.answer) {
            outcome.detail += ` All ${last.state.queue.length} ${last.state.noun}s processed; the answer is [${last.state.answer.replace("-", ", ")}].`;
        }
    }
    frames.forEach((frame, position) => {
        frame.index = position + 1;
        frame.total = frames.length;
        frame.operation = DSU_OPERATION_FOR[op];
        frame.opText = opText;
    });
    last.outcome = outcome;
    return frames;
}

function dsuItemFrames(index) {
    const item = state.queue[index];
    return dsuOperationFrames(state, item.op, item.a, item.b, index);
}

function dsuInterval() {
    return Math.max(60, Number(animationSpeed.value) || 500);
}

function dsuStopTimer() {
    window.clearTimeout(dsuTimer);
    dsuTimer = 0;
    if (dsuPlaying) {
        dsuPlaying = false;
        dsuSync();
    }
}

function dsuResetPlayer() {
    window.clearTimeout(dsuTimer);
    dsuTimer = 0;
    dsuPlaying = false;
    dsuPending = [];
    dsuFrame = null;
    dsuLastWasCommand = false;
    dsuLastRun = null;
    dsuPast = [];
    dsuStart = STRUCTURES[currentKey].kind === "dsu" ? cloneInitial(state) : null;
    dsuDepthLevels = dsuStart ? dsuDeepest() : 0;
}

/* The deepest tree on the way through the queue, so the drawing keeps its height while it plays. */
function dsuDeepest() {
    let work = state;
    let deepest = dsuForestLayout(work.parent).maxDepth;
    state.queue.forEach((item, index) => {
        dsuOperationFrames(work, item.op, item.a, item.b, index).forEach((frame) => {
            work = frame.state;
            deepest = Math.max(deepest, dsuForestLayout(work.parent).maxDepth);
        });
    });
    return deepest;
}

/* A record of the page before each frame, for going back. The first frame of a run is recorded where the run is made. */
function dsuMidRun() {
    return Boolean(dsuLastRun) && dsuLastRun.frames.includes(dsuFrame);
}

function dsuRemember() {
    dsuPast.push({ state, frame: dsuFrame, pending: dsuPending.slice(), lastRun: dsuLastRun, command: dsuLastWasCommand });
    if (dsuPast.length > 600) dsuPast.shift();
}

function dsuBack() {
    const past = dsuPast.pop();
    if (!past) return false;
    state = past.state;
    dsuFrame = past.frame;
    dsuPending = past.pending;
    dsuLastRun = past.lastRun;
    dsuLastWasCommand = past.command;
    if (dsuFrame && activeOperation !== dsuFrame.operation) setOperation(dsuFrame.operation);
    render();
    return true;
}

function dsuMore() {
    return dsuPending.length > 0 || state.cursor < state.queue.length;
}

function dsuMode() {
    if (dsuPlaying) return "running";
    if (dsuPending.length) return "paused";
    if (!dsuFrame) return "idle";
    if (!dsuLastWasCommand && state.cursor < state.queue.length) return "paused";
    return "done";
}

function dsuBeginNextItem() {
    if (state.cursor >= state.queue.length) return false;
    const frames = dsuItemFrames(state.cursor);
    dsuRemember();
    dsuLastRun = { before: cloneInitial(state), frames: frames.slice(), command: false, reached: 0 };
    dsuLastWasCommand = false;
    dsuPending = frames;
    return true;
}

function dsuApply(frame) {
    state = cloneInitial(frame.state);
    dsuFrame = frame;
    dsuLastRun.reached = Math.max(dsuLastRun.reached, frame.index - 1);
    if (activeOperation !== frame.operation) setOperation(frame.operation);
    if (frame.outcome && !frame.logged) dsuLogOutcome(frame);
    render();
}

function dsuLogOutcome(frame) {
    frame.logged = true;
    addTrace(frame.outcome.trace);
    const args = ((frame.opText.match(/\(([^)]*)\)/) || [])[1] || "").split(", ");
    setMetrics(frame.operation, {
        touched: frame.outcome.steps,
        plan: planForOperation(frame.operation, args[0] || "a", args[1] || "b")
    });
}

function dsuStep() {
    if (!dsuPending.length) {
        if (!dsuBeginNextItem()) {
            dsuSync();
            return false;
        }
    } else if (dsuMidRun()) dsuRemember();
    dsuApply(dsuPending.shift());
    return true;
}

function dsuPlay(untilItemEnd = false, items = Infinity) {
    window.clearTimeout(dsuTimer);
    if (!dsuMore()) {
        dsuSync();
        return false;
    }
    if (reducedMotion()) {
        const paused = dsuPending.length > 0;
        dsuFinishPending();
        if (!dsuLastWasCommand || !paused) dsuRunInstant(untilItemEnd ? Number(!paused) : items);
        return true;
    }
    dsuPlaying = true;
    dsuStopAtItemEnd = untilItemEnd;
    dsuItemsLeft = items;
    dsuTick();
    return true;
}

function dsuTick() {
    dsuTimer = 0;
    const moved = dsuStep();
    const itemEnded = !dsuPending.length;
    if (moved && itemEnded) dsuItemsLeft -= 1;
    if (!moved || (itemEnded && (dsuStopAtItemEnd || dsuItemsLeft <= 0 || dsuLastWasCommand || state.cursor >= state.queue.length))) {
        dsuPlaying = false;
        dsuSync();
        return;
    }
    dsuSync();
    dsuTimer = window.setTimeout(dsuTick, dsuInterval());
}

function dsuFinishPending() {
    if (!dsuPending.length) return;
    dsuRemember();
    const last = dsuPending[dsuPending.length - 1];
    dsuPending = [];
    dsuApply(last);
}

function dsuRunInstant(count) {
    dsuStopTimer();
    dsuFinishPending();
    let done = 0;
    while (done < count && dsuBeginNextItem()) {
        while (dsuPending.length) {
            if (dsuMidRun()) dsuRemember();
            dsuFrame = dsuPending.shift();
            state = cloneInitial(dsuFrame.state);
        }
        dsuLastRun.reached = dsuFrame.index - 1;
        setOperation(dsuFrame.operation);
        dsuLogOutcome(dsuFrame);
        done += 1;
    }
    if (done) render();
    return done;
}

function dsuRunCommand(operation) {
    dsuStopTimer();
    dsuFinishPending();
    const op = Object.keys(DSU_OPERATION_FOR).find((key) => DSU_OPERATION_FOR[key] === operation);
    const a = normalizeValue(valueInput.value) || (op === "makeset" ? dsuNextLabel() : "");
    const b = normalizeValue(secondaryInput.value);
    const frames = dsuOperationFrames(state, op, a, b, null);
    dsuRemember();
    dsuLastRun = { before: cloneInitial(state), frames: frames.slice(), command: true, reached: 0 };
    dsuLastWasCommand = true;
    dsuPending = frames;
    dsuPlay(true);
}

/* Shows the last command again, or the whole queue from its start. */
function dsuReplay() {
    if (!dsuLastRun) return;
    dsuStopTimer();
    if (dsuLastRun.command) {
        const { before, frames } = dsuLastRun;
        while (dsuPast.length && dsuPast[dsuPast.length - 1].lastRun === dsuLastRun) dsuPast.pop();
        dsuFrame = null;
        state = cloneInitial(before);
        dsuPending = frames.slice();
        dsuPlay(true);
        return;
    }
    state = cloneInitial(dsuStart);
    dsuResetPlayer();
    dsuPlay(false);
}

function dsuNextLabel() {
    const numbers = state.elements.map(Number).filter(Number.isFinite);
    return String((numbers.length ? Math.max(...numbers) : 0) + 1);
}

function dsuLoadPreset(key) {
    if (!DSU_PRESETS[key] && key !== "random") return false;
    if (currentKey !== "disjointSet") {
        currentKey = "disjointSet";
        structureSelect.value = currentKey;
    }
    if (key === "random") {
        resetState();
        randomizeState();
        return true;
    }
    dsuPresetKey = key;
    resetState();
    return true;
}

function dsuValidate(operation) {
    const a = normalizeValue(valueInput.value);
    const b = normalizeValue(secondaryInput.value);
    const has = (label) => state.elements.includes(label);
    const list = `Elements: ${state.elements.join(", ")}.`;
    if (operation === "remove") {
        if (a && has(a)) return showInputError(primaryField, valueInput, `${a} is already an element.`, "Make set adds a new group of one; leave the field empty for the next number.");
        return true;
    }
    if (!a) return showInputError(primaryField, valueInput, "Enter an element first.", list);
    if (!has(a)) return showInputError(primaryField, valueInput, `${a} is not an element.`, `${list} Use Make set to add a new one.`);
    if (operation === "add" || operation === "special") {
        if (!b) return showInputError(secondaryField, secondaryInput, "Enter the second element.", `${operation === "add" ? "Union" : "Connected"} takes two elements. ${list}`);
        if (!has(b)) return showInputError(secondaryField, secondaryInput, `${b} is not an element.`, `${list} Use Make set to add a new one.`);
    }
    return true;
}

function dsuHandleClick(event) {
    const action = event.target.closest("[data-dsu]");
    if (action) {
        dsuPlay(true);
        return true;
    }
    const node = event.target.closest(".dsu-node");
    if (!node) return Boolean(event.target.closest(".dsu-view"));
    selectedRef = {
        kind: "dsu",
        index: Number(node.dataset.index),
        value: node.dataset.value
    };
    if (valueInput.closest("label").hidden === false) valueInput.value = node.dataset.value;
    updateCommandUI();
    render();
    return true;
}

function dsuSelectionLabel(label) {
    const index = state.elements ? state.elements.indexOf(label) : -1;
    if (index < 0) return `element ${label}`;
    const parent = state.parent[index];
    const root = dsuRootOf(state, index);
    const members = state.elements.filter((unused, i) => dsuRootOf(state, i) === root).length;
    return parent === index ?
        `element ${label}: a root, its group has ${members} ${members === 1 ? "element" : "elements"}` :
        `element ${label}: parent ${state.elements[parent]}, root ${state.elements[root]}`;
}

function dsuGroups() {
    const groups = new Map();
    state.elements.forEach((label, index) => {
        const root = dsuRootOf(state, index);
        if (!groups.has(root)) groups.set(root, []);
        groups.get(root).push(label);
    });
    return Array.from(groups.values());
}

function dsuModelHTML() {
    const rows = state.elements.map((label, index) => {
        const root = state.parent[index] === index;
        return `<span class="adj-row"><b>${escapeHTML(label)}:</b> <span>${root ? "root" : `parent ${escapeHTML(state.elements[state.parent[index]])}`}, size ${state.size[index]}</span></span>`;
    }).join("");
    const groups = dsuGroups().map((group) => `{${group.map(escapeHTML).join(", ")}}`).join("  ");
    return `<span class="model-heading">parent and size</span>${rows}` +
        `<span class="model-heading">Groups (${state.components})</span><span class="adj-edges">${groups}</span>`;
}

function dsuForestLayout(parent) {
    const n = parent.length;
    const children = parent.map(() => []);
    const roots = [];
    parent.forEach((p, index) => {
        if (p === index) roots.push(index);
        else if (p >= 0 && p < n) children[p].push(index);
    });
    const smallest = (root) => {
        let min = root;
        const stack = [root];
        while (stack.length) {
            const node = stack.pop();
            min = Math.min(min, node);
            stack.push(...children[node]);
        }
        return min;
    };
    roots.sort((x, y) => smallest(x) - smallest(y));
    const col = new Array(n);
    const depth = new Array(n);
    let cursor = 0;
    let maxDepth = 0;
    const place = (node, d) => {
        depth[node] = d;
        maxDepth = Math.max(maxDepth, d);
        const kids = children[node];
        if (!kids.length || d > n) {
            col[node] = cursor;
            cursor += 1;
            return;
        }
        kids.forEach((kid) => place(kid, d + 1));
        col[node] = (col[kids[0]] + col[kids[kids.length - 1]]) / 2;
    };
    roots.forEach((root, k) => {
        if (k) cursor += 0.5;
        place(root, 0);
    });
    return {
        col,
        depth,
        columns: Math.max(1, cursor),
        maxDepth
    };
}

function dsuArrowHead(tip, ux, uy, size = 9) {
    const bx = tip.x - ux * size;
    const by = tip.y - uy * size;
    const px = -uy * size * 0.5;
    const py = ux * size * 0.5;
    return `<path class="dsu-arrow" d="M${tip.x.toFixed(1)} ${tip.y.toFixed(1)}L${(bx + px).toFixed(1)} ${(by + py).toFixed(1)}L${(bx - px).toFixed(1)} ${(by - py).toFixed(1)}Z" />`;
}

function dsuStraight(from, to, radius, className, data) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy) || 1;
    const ux = dx / length;
    const uy = dy / length;
    const tip = {
        x: to.x - ux * (radius + 2),
        y: to.y - uy * (radius + 2)
    };
    return `<g class="dsu-wire ${className}" ${data}><line x1="${(from.x + ux * radius).toFixed(1)}" y1="${(from.y + uy * radius).toFixed(1)}" x2="${(tip.x - ux * 7).toFixed(1)}" y2="${(tip.y - uy * 7).toFixed(1)}" />${dsuArrowHead(tip, ux, uy)}</g>`;
}

function dsuCurveGeometry(from, to, bowScale = 1, outer = false) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy) || 1;
    let nx = -dy / length;
    let ny = dx / length;
    const flip = outer ?
        (Math.abs(ny) > 0.2 ? ny > 0 : nx < 0) :
        (Math.abs(nx) > 0.2 ? nx > 0 : ny > 0);
    if (flip) {
        nx = -nx;
        ny = -ny;
    }
    const bow = (24 + length * 0.3) * bowScale;
    return {
        control: {
            x: (from.x + to.x) / 2 + nx * bow,
            y: (from.y + to.y) / 2 + ny * bow
        },
        length
    };
}

function dsuCurve(from, to, radius, className, data, arrow = true, bowScale = 1) {
    const { control } = dsuCurveGeometry(from, to, bowScale, !arrow);
    const sx = control.x - from.x;
    const sy = control.y - from.y;
    const sLength = Math.hypot(sx, sy) || 1;
    const start = {
        x: from.x + (sx / sLength) * radius,
        y: from.y + (sy / sLength) * radius
    };
    const ex = to.x - control.x;
    const ey = to.y - control.y;
    const eLength = Math.hypot(ex, ey) || 1;
    const ux = ex / eLength;
    const uy = ey / eLength;
    const tip = {
        x: to.x - ux * (radius + 2),
        y: to.y - uy * (radius + 2)
    };
    const end = arrow ? {
        x: tip.x - ux * 7,
        y: tip.y - uy * 7
    } : tip;
    return `<g class="dsu-wire ${className}" ${data}><path class="dsu-line" d="M${start.x.toFixed(1)} ${start.y.toFixed(1)}Q${control.x.toFixed(1)} ${control.y.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}" />${arrow ? dsuArrowHead(tip, ux, uy) : ""}</g>`;
}

function dsuCurveMidpoint(from, to, bowScale = 1) {
    const { control } = dsuCurveGeometry(from, to, bowScale, true);
    return {
        x: 0.25 * from.x + 0.5 * control.x + 0.25 * to.x,
        y: 0.25 * from.y + 0.5 * control.y + 0.25 * to.y
    };
}

function dsuIdleCaption() {
    if (state.queue.length && state.cursor === 0) {
        if (state.noun === "edge") return `${state.elements.length} elements, each its own root. Add the ${state.queue.length} edges in order: press Play, or Forward for one step.`;
        return `Queued: ${state.queue.map((item) => item.label).join(", ")}. Press Play, or Forward for one step.`;
    }
    return `${state.elements.length} elements in ${state.components} ${state.components === 1 ? "group" : "groups"}. Run a union or a find from the bar above.`;
}

function renderDisjointSet() {
    const frame = dsuFrame || {
        focus: {},
        caption: ""
    };
    const focus = frame.focus || {};
    const n = state.elements.length;
    const L = (index) => state.elements[index];
    const layoutParent = focus.layout && focus.layout.length === n ? focus.layout : state.parent;
    const layout = dsuForestLayout(layoutParent);
    dsuDepthLevels = Math.max(dsuDepthLevels, layout.maxDepth);
    const hasQueue = state.queue.length > 0;
    const forestWidth = Math.max(260, Math.round(availableStageWidth() - (hasQueue ? DSU_QUEUE_WIDTH + 20 : 0)));
    const scale = stageScale();
    const levelGap = DSU_LEVEL * scale;
    const slot = Math.max(46, Math.min(DSU_SLOT * scale, (forestWidth - 36) / layout.columns));
    const radius = Math.round(Math.max(17, Math.min(DSU_RADIUS * scale, slot * 0.3)));
    const top = radius + 36;
    const height = Math.round(top + Math.max(1, dsuDepthLevels) * levelGap + radius + 26);
    const offset = (forestWidth - layout.columns * slot) / 2;
    const pos = state.elements.map((unused, index) => ({
        x: offset + ((layout.col[index] ?? layout.columns) + 0.5) * slot,
        y: top + (layout.depth[index] ?? 0) * levelGap
    }));

    const path = focus.path || [];
    const walked = new Set();
    const lastOnPath = focus.current !== undefined ? path.indexOf(focus.current) : path.length - 1;
    for (let k = 0; k < Math.max(0, lastOnPath); k += 1) walked.add(`${path[k]}>${path[k + 1]}`);
    const repointed = new Set(focus.repointed || []);
    const moved = new Set(focus.moved || []);
    const found = new Set(focus.found || []);
    if (focus.root !== undefined) found.add(focus.root);

    const redundant = focus.redundant || null;
    const answerPair = redundant ? state.answerPair || null : null;

    const wires = [];
    if (focus.ghost) {
        const [child, old] = focus.ghost;
        wires.push(dsuStraight(pos[child], pos[old], radius, "is-ghost", ""));
    }
    state.parent.forEach((parent, index) => {
        if (parent === index) return;
        const data = `data-edge="${escapeHTML(L(index))}-${escapeHTML(L(parent))}"`;
        if (parent === layoutParent[index]) {
            let className = "";
            if (walked.has(`${index}>${parent}`)) className = "is-walk";
            else if (focus.link && focus.link[0] === index) className = "is-link";
            else if (focus.settled && repointed.has(index)) className = "is-repointed";
            wires.push(dsuStraight(pos[index], pos[parent], radius, className, data));
        } else {
            wires.push(dsuCurve(pos[index], pos[parent], radius, `is-repointed${focus.newRepoint === index ? " is-fresh" : ""}`, data));
        }
    });
    const labels = [];
    const pair = redundant || answerPair;
    if (pair && pair[0] !== pair[1]) {
        const [a, b] = pair;
        const tone = redundant && !(answerPair && answerPair[0] === a && answerPair[1] === b) ? "is-cycle" : "is-answer";
        wires.push(dsuCurve(pos[a], pos[b], radius, `is-redundant ${tone}${redundant ? " is-fresh" : ""}`, `data-edge="${escapeHTML(L(a))}-${escapeHTML(L(b))}"`, false, 1.9));
        const mid = dsuCurveMidpoint(pos[a], pos[b], 1.9);
        labels.push(`<span class="dsu-edge-label ${tone}" style="left:${mid.x.toFixed(1)}px; top:${mid.y.toFixed(1)}px">${tone === "is-answer" ? "answer" : "same root"}</span>`);
    }
    if (focus.pair && focus.type === "connected") {
        const [a, b] = focus.pair;
        if (a !== b) {
            wires.push(dsuCurve(pos[a], pos[b], radius, `is-query ${focus.connected ? "is-yes" : "is-no"}`, "", false, 1.9));
            const mid = dsuCurveMidpoint(pos[a], pos[b], 1.9);
            labels.push(`<span class="dsu-edge-label ${focus.connected ? "is-yes" : "is-no"}" style="left:${mid.x.toFixed(1)}px; top:${mid.y.toFixed(1)}px">${focus.connected ? "connected" : "not connected"}</span>`);
        }
    }

    const nodes = state.elements.map((label, index) => {
        const classes = ["dsu-node"];
        if (state.parent[index] === index) classes.push("is-root");
        if (focus.current === index) classes.push("is-current");
        else if (found.has(index)) classes.push("is-found");
        else if (path.includes(index) && (lastOnPath < 0 || path.indexOf(index) <= lastOnPath)) classes.push("is-path");
        if (focus.newRepoint === index) classes.push("is-repointing");
        if (moved.has(index) && focus.type === "link") classes.push("is-moved");
        if ((redundant && redundant.includes(index)) || (focus.pair && focus.pair.includes(index))) classes.push("is-endpoint");
        if (selectedRef && selectedRef.kind === "dsu" && selectedRef.value === label) classes.push("is-selected");
        const point = pos[index];
        return `<button class="${classes.join(" ")}" data-kind="dsu" data-index="${index}" data-value="${escapeHTML(label)}" style="left:${(point.x - radius).toFixed(1)}px; top:${(point.y - radius).toFixed(1)}px" title="${escapeHTML(dsuSelectionLabel(label))}" type="button"><span>${escapeHTML(label)}</span></button>`;
    }).join("");
    const tags = state.elements.map((label, index) => {
        const point = pos[index];
        const tag = focus.tags && focus.tags[index] ? `<b class="dsu-tag">${escapeHTML(focus.tags[index])}</b>` : "";
        if (state.parent[index] !== index) return tag ? `<span class="dsu-size" style="left:${(point.x + radius + 6).toFixed(1)}px; top:${point.y.toFixed(1)}px; transform:translateY(-50%)">${tag}</span>` : "";
        const compare = focus.compare && focus.compare.includes(index);
        const grown = focus.writtenSize && focus.writtenSize.includes(index) && focus.type === "link";
        return `<span class="dsu-size${compare || grown ? " is-hot" : ""}" style="left:${point.x.toFixed(1)}px; top:${(point.y - radius - 9).toFixed(1)}px">size ${state.size[index]}${tag}</span>`;
    }).join("");

    const cell = (row, classes, text, title = "") => `<span class="dsu-cell ${classes}" data-row="${row}"${title ? ` title="${escapeHTML(title)}"` : ""}>${escapeHTML(text)}</span>`;
    const read = new Set(focus.read || []);
    const written = new Set(focus.written || []);
    const readSize = new Set(focus.readSize || []);
    const writtenSize = new Set(focus.writtenSize || []);
    const arrayRows = [
        `<span class="dsu-row-head">i</span>${state.elements.map((label, index) => cell("i", `is-index${focus.current === index ? " is-current" : ""}`, label)).join("")}`,
        `<span class="dsu-row-head">parent[i]</span>${state.parent.map((parent, index) => cell("parent", [
            parent === index ? "is-self" : "",
            written.has(index) ? "is-written" : read.has(index) ? "is-read" : ""
        ].join(" "), L(parent))).join("")}`,
        `<span class="dsu-row-head">size[i]</span>${state.size.map((size, index) => cell("size", [
            state.parent[index] === index ? "" : "is-stale",
            writtenSize.has(index) ? "is-written" : readSize.has(index) ? "is-read" : ""
        ].join(" "), String(size), state.parent[index] === index ? "" : "Only read at a root")).join("")}`
    ].join("");

    const queue = hasQueue ? `<aside class="dsu-queue" aria-label="${escapeHTML(state.listTitle)}">
            <h4>${escapeHTML(state.listTitle)}</h4>
            <ol>${state.queue.map((item, index) => {
                const status = item.status === "pending" ? "" : item.status === "current" ? "now" : item.status;
                const tone = item.status === "pending" ? "is-pending" : item.status === "current" ? "is-current" : item.status === "merged" ? "is-merged" : item.status === "answer" ? "is-answer" : item.status === "cycle" ? "is-cycle" : "is-done";
                return `<li class="${tone}" data-item="${index}"><code>${escapeHTML(item.label)}</code><em>${escapeHTML(status)}</em></li>`;
            }).join("")}</ol>
        </aside>` : "";

    const counterHot = focus.counter ? " is-hot" : "";
    const caption = dsuFrame ? `<code>${escapeHTML(dsuFrame.opText || "")}</code><span>${escapeHTML(dsuFrame.caption)}</span>` : `<code>${escapeHTML(state.title)}</code><span>${escapeHTML(dsuIdleCaption())}</span>`;
    const stats = `<div class="dsu-stat${counterHot}"><span>Components</span><strong id="dsu-components">${state.components}</strong></div>` +
        (state.answer ? `<div class="dsu-stat is-answer"><span>Redundant edge</span><strong>${escapeHTML(state.answer)}</strong></div>` : "");
    const body = `<div class="dsu-forest" style="width:${forestWidth}px; height:${height}px; --dsu-node:${radius * 2}px">
                <svg class="dsu-wires" width="${forestWidth}" height="${height}" viewBox="0 0 ${forestWidth} ${height}" aria-hidden="true">${wires.join("")}</svg>
                ${nodes}${tags}${labels.join("")}
            </div>${queue}`;

    let view = visual.querySelector(".dsu-view");
    if (!view) {
        visual.innerHTML = `<div class="dsu-view">
        <div class="dsu-head">
            <div class="dsu-stats"></div>
            <div class="dsu-controls">
                <label class="dsu-preset-field"><span>Example</span><select class="dsu-preset" aria-label="Disjoint Set preset"></select></label>
                <button class="dsu-button" data-dsu="next" type="button">Next</button>
            </div>
        </div>
        <p class="dsu-caption"></p>
        <div class="dsu-body"></div>
        <div class="dsu-array" aria-label="Parent and size arrays"></div>
        <div class="dsu-legend" aria-hidden="true">
            <span><i class="sw-root"></i>root</span>
            <span><i class="sw-current"></i>find is here</span>
            <span><i class="sw-path"></i>path walked</span>
            <span><i class="sw-found"></i>root found</span>
            <span><i class="sw-repointed"></i>re-pointed at the root</span>
            <span><i class="sw-link"></i>new link</span>
            <span><i class="sw-answer"></i>redundant edge</span>
        </div>
    </div>`;
        view = visual.querySelector(".dsu-view");
    }
    const select = view.querySelector(".dsu-preset");
    const presetKeys = Object.keys(DSU_PRESETS).concat(["random"]);
    if (select.options.length !== presetKeys.length) {
        select.innerHTML = presetKeys.map((key) => `<option value="${key}">${escapeHTML(DSU_PRESETS[key] ? DSU_PRESETS[key].title : "Random edges")}</option>`).join("");
    }
    if (select.value !== state.preset) select.value = state.preset;
    view.querySelector(".dsu-stats").innerHTML = stats;
    const captionNode = view.querySelector(".dsu-caption");
    captionNode.className = `dsu-caption${focus.type === "redundant" ? " is-answer" : ""}`;
    captionNode.innerHTML = caption;
    view.querySelector(".dsu-body").innerHTML = body;
    const array = view.querySelector(".dsu-array");
    array.style.setProperty("--dsu-cols", String(n));
    array.innerHTML = arrayRows;
    view.querySelector('[data-dsu="next"]').textContent = `Next ${state.noun || "operation"}`;
    dsuSync();
}

function dsuAttributes() {
    const focus = dsuFrame ? dsuFrame.focus : {};
    return {
        state: dsuMode(),
        components: String(state.components),
        cursor: String(state.cursor),
        total: String(state.queue.length),
        answer: state.answer || "",
        frame: focus.type || "",
        preset: state.preset || ""
    };
}

function dsuSync() {
    if (STRUCTURES[currentKey].kind !== "dsu" || !state || !state.elements) return;
    const attributes = dsuAttributes();
    const view = visual.querySelector(".dsu-view");
    Object.entries(attributes).forEach(([key, value]) => {
        visual.dataset[key] = value;
        if (view) view.dataset[key] = value;
    });
    if (view) view.querySelector('[data-dsu="next"]').disabled = !dsuMore();
    showAccount();
}

function dsuClearAttributes() {
    ["state", "components", "cursor", "total", "answer", "frame", "preset"].forEach((key) => {
        delete visual.dataset[key];
    });
}

function dsuSnapshot() {
    if (STRUCTURES[currentKey].kind !== "dsu") return null;
    const L = (index) => state.elements[index];
    const focus = dsuFrame ? dsuFrame.focus : null;
    const list = (value) => (value || []).map(L);
    return {
        state: dsuMode(),
        preset: state.preset,
        elements: state.elements.slice(),
        parent: state.parent.map(L),
        size: state.size.slice(),
        roots: state.elements.filter((unused, index) => state.parent[index] === index),
        components: state.components,
        queue: state.queue.map((item) => ({
            label: item.label,
            op: item.op,
            status: item.status
        })),
        cursor: state.cursor,
        answer: state.answer,
        pendingFrames: dsuPending.length,
        frame: focus ? {
            type: focus.type,
            op: dsuFrame.opText,
            caption: dsuFrame.caption,
            index: dsuFrame.index,
            total: dsuFrame.total,
            path: list(focus.path),
            current: focus.current !== undefined ? L(focus.current) : null,
            root: focus.root !== undefined ? L(focus.root) : null,
            repointed: list(focus.repointed),
            link: focus.link ? list(focus.link) : null,
            compare: focus.compare ? list(focus.compare) : null,
            redundant: focus.redundant ? list(focus.redundant) : null
        } : null
    };
}
/* ---- controls ---- */

structureSelect.innerHTML = Object.entries(STRUCTURES).map(([key, config]) => `<option value="${key}">${config.name}</option>`).join("");

function openStructure(key) {
    currentKey = key;
    structureSelect.value = key;
    resetState();
}

structureSelect.addEventListener("change", () => {
    openStructure(structureSelect.value);
    playOpening();
});
operationButtons.forEach((button) => button.addEventListener("click", () => chooseOperation(button.dataset.operation)));
executeOperationButton.addEventListener("click", () => performOperation(activeOperation || "search"));
traversalSelect.addEventListener("change", () => {
    updateCommandUI();
    renderComplexity();
});
[valueInput, secondaryInput].forEach((input) => {
    input.addEventListener("input", () => {
        clearInputError();
        updateCommandUI();
    });
    input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") performOperation(activeOperation || "search");
    });
});
valueTypeSelect.addEventListener("change", clearInputError);

stepBackButton.addEventListener("click", () => step(-1));
stepForwardButton.addEventListener("click", () => step(1));
replayAnimationButton.addEventListener("click", playOrPause);
stepList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-step]");
    if (button) goToStep(Number(button.dataset.step));
});
document.addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight"].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.target.closest?.("input, select, textarea, nav, [contenteditable]")) return;
    const box = visualStage.getBoundingClientRect();
    if (box.bottom < 0 || box.top > window.innerHeight) return;
    step(event.key === "ArrowLeft" ? -1 : 1);
});

randomizeButton.addEventListener("click", () => {
    randomizeState();
    if (currentKey === "disjointSet" || activeOperation === "search") playOpening();
});
resetButton.addEventListener("click", () => {
    resetState();
    playOpening();
});
visual.addEventListener("click", (event) => {
    if (currentKey === "disjointSet" && dsuHandleClick(event)) return;
    selectRenderedItem(event.target);
});
visual.addEventListener("change", (event) => {
    if (!event.target.matches(".dsu-preset")) return;
    dsuLoadPreset(event.target.value);
    playOpening();
});
updateSelectedButton.addEventListener("click", updateSelected);
clearSelectedButton.addEventListener("click", clearSelection);
[editValueInput, editSecondaryInput].forEach((input) => input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") updateSelected();
}));

/* ---- the address, and the recorder API (see the comment at the top of this file) ---- */

const STRUCTURE_ALIASES = {
    dsu: "disjointSet",
    unionfind: "disjointSet",
    disjointset: "disjointSet",
    disjointsetunion: "disjointSet",
    linkedlist: "linkedList",
    list: "linkedList",
    hashtable: "hashTable",
    hash: "hashTable",
    binarysearchtree: "bst"
};

const OPERATION_ALIASES = {
    union: "add",
    find: "search",
    makeset: "remove",
    connected: "special",
    add: "add",
    search: "search",
    remove: "remove",
    special: "special"
};

function resolveStructureKey(raw) {
    const plain = (text) => String(text || "").toLowerCase().replace(/[^a-z]/g, "");
    const wanted = plain(raw);
    if (!wanted) return null;
    return STRUCTURE_ALIASES[wanted] || Object.keys(STRUCTURES).find((key) => key.toLowerCase() === wanted || plain(STRUCTURES[key].name) === wanted) || null;
}

function setAnimationSpeed(raw) {
    const named = { slow: "850", normal: "500", fast: "260" };
    const value = named[String(raw).toLowerCase()] || (Number(raw) > 0 ? String(Math.round(Number(raw))) : null);
    if (!value) return;
    if (!Array.from(animationSpeed.options).some((option) => option.value === value)) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = `${value} ms`;
        animationSpeed.appendChild(option);
    }
    animationSpeed.value = value;
}

function applyUrlSetup() {
    const params = new URLSearchParams(window.location.search);
    const key = resolveStructureKey(params.get("structure") || params.get("ds")) || currentKey;
    const presetName = (params.get("preset") || "").toLowerCase();
    if (params.has("speed")) setAnimationSpeed(params.get("speed"));
    if (STRUCTURES[key].kind === "dsu" && DSU_PRESETS[presetName]) dsuPresetKey = presetName;
    openStructure(key);
    if (currentKey === "disjointSet" && presetName === "random") randomizeState();
    const operation = OPERATION_ALIASES[(params.get("op") || "").toLowerCase().replace(/[^a-z]/g, "")];
    if (operation) setOperation(operation);
    if (params.has("a")) valueInput.value = params.get("a");
    if (params.has("b")) secondaryInput.value = params.get("b");
    if (operation || params.has("a") || params.has("b")) updateCommandUI();
    // An address that asks for a certain moment gets exactly that. Everyone else sees the lab at work.
    if (!["op", "a", "b", "preset", "run", "step", "play"].some((name) => params.has(name))) {
        playOpening();
        return;
    }
    showAccount();
    if (currentKey !== "disjointSet") return;
    const wanted = params.get("run");
    if (wanted) dsuRunInstant(wanted === "all" ? Infinity : Math.max(0, Number(wanted) || 0));
    for (let left = Math.max(0, Number(params.get("step")) || 0); left > 0 && dsuStep(); left -= 1);
    const play = (params.get("play") || "").toLowerCase();
    if (play === "item" || play === "next") dsuPlay(true);
    else if (play === "all") dsuPlay(false);
    else if (Number(play) > 0) dsuPlay(false, Number(play));
}

// For recorders and tests. Every call returns the snapshot afterwards.
window.DisjointSetLab = {
    load(preset = "redundant") {
        dsuLoadPreset(preset);
        return dsuSnapshot();
    },
    step() {
        if (STRUCTURES[currentKey].kind !== "dsu") return null;
        dsuStopTimer();
        dsuStep();
        dsuSync();
        return dsuSnapshot();
    },
    next() {
        if (STRUCTURES[currentKey].kind === "dsu") dsuPlay(true);
        return dsuSnapshot();
    },
    play(items = Infinity) {
        if (STRUCTURES[currentKey].kind === "dsu") dsuPlay(false, items);
        return dsuSnapshot();
    },
    pause() {
        dsuStopTimer();
        return dsuSnapshot();
    },
    runItems(count = Infinity) {
        if (STRUCTURES[currentKey].kind === "dsu") dsuRunInstant(count);
        return dsuSnapshot();
    },
    snapshot: () => dsuSnapshot()
};

applyUrlSetup();

/* The drawing is measured in pixels, so it is made again whenever the stage changes its size. */
let stageSize = `${visual.clientWidth}x${currentKey === "disjointSet" ? "" : visual.clientHeight}`;
new ResizeObserver(() => {
    const size = `${visual.clientWidth}x${currentKey === "disjointSet" ? "" : visual.clientHeight}`;
    if (size === stageSize) return;
    stageSize = size;
    drawStructure(false);
}).observe(visual);
