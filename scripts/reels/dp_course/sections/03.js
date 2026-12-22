"use strict";

/*
 * Section 3: Grids, two strings and the cheat sheet. One entry per "## Beat N"
 * in scripts/03-grids-strings-cheat-sheet.md. DP Lab step counts (see the step
 * table at the top of src/tools/dynamic_programming/app.js) are in STEPS below.
 * Beat 7 also films the site's diff tool, and beat 8 builds the cheat sheet in a
 * side card over short clips of every DP Lab preset in the course.
 */

const { dp, DP, steps, dpStep, TOAST_CSS } = require("../pages");

const FULL = [.04, .07, .96, .85];   // clear of the corner title and the captions
const CLIP = [.02, .07, .6, .85];    // beside the cheat sheet on the right
// Grids: step 1 the top row, step 2 the left column, then one interior cell per step (12 on 3 x 7).
// LCS and edit: step 1 the borders, then 15 inner cells; edit with trace=1 adds 7 steps walking back.
const STEPS = { paths: 12, obstacles: 12, minpath: 9, lcs: 15, editFill: 16, trace: 7, count: 9, coins: 6, partition: 4, robber: 5, kadane: 8, direction: 3 };
const one = (at, page) => ({ ...(page ? { page } : {}), at, act: "run", fn: dpStep, args: [1] });

const BEFORE = ["def ways(n):", "    # slow: 331,160,281 calls for n = 40", "    if n <= 1:", "        return 1", "    return ways(n - 1) + ways(n - 2)"].join("\n");
const AFTER = ["from functools import cache", "", "@cache", "def ways(n):", "    if n <= 1:", "        return 1", "    return ways(n - 1) + ways(n - 2)"].join("\n");

const ROWS = [
    ["how many ways → add, dp[0] = 1", "How many ways:", "count"],
    ["fewest or most → ∞, then min or max", "Fewest or most:", "coins"],
    ["is it possible → or", "Is it possible:", "partition"],
    ["can't take neighbors → rob or skip", "Can't take neighbors:", "robber"],
    ["contiguous maximum → best ending here", "Contiguous maximum:", "kadane"],
    ["used once → loop down · reusable → loop up", "Used once, loop down,", "direction"],
    ["order doesn't matter → items outside", "Order doesn't matter:", "split"],
    ["two strings → (m+1) × (n+1) table on prefixes", "Two strings:", "lcs"],
    ["return the actual answer → walk back", "Return the actual answer:", "edit"]
];
const clipAt = i => ({ word: ROWS[i][1], offset: -.5 });
const run = (i, count) => steps({ word: ROWS[i][1], offset: -.2 }, i + 1 < ROWS.length ? { word: ROWS[i + 1][1], offset: -.9 } : { s: -.5 }, count, ROWS[i][2]);

function build(beats) {
    const EDIT = beats[5].code[0].lines;
    return {
        part: 3,
        title: "Grids, two strings and the cheat sheet",
        closing: { title: "The notes, with code for every pattern", url: "adamdjellouli.com/articles/algorithms_and_data_structures/dynamic_programming.html", small: "Thanks for watching", hold: 6 },
        pages: {
            paths: dp("mode=table&preset=paths"),
            obstacles: dp("mode=table&preset=obstacles"),
            minpath: dp("mode=table&preset=minpath"),
            lcs: dp("mode=table&preset=lcs"),
            edit: dp("mode=table&preset=edit&trace=1"),
            diff: { path: "/tools/diff/", css: TOAST_CSS, setup: [
                { act: "set", target: "#text1", value: BEFORE },
                { act: "set", target: "#text2", value: AFTER },
                { act: "click", target: "#compare" }
            ] },
            // Cheat-sheet clips (beat 8), each run from the start during its row.
            count: dp("mode=row&preset=count&loop=items"),
            coins: dp("mode=row&preset=coins"),
            partition: dp("mode=row&preset=partition"),
            robber: dp("mode=row&preset=robber"),
            kadane: dp("mode=row&preset=kadane"),
            direction: dp("mode=row&preset=direction&split=1"),
            split: dp("mode=row&preset=count&split=1")
        },
        beats: [
            { // 1. Unique Paths: top plus left, 28.
                page: "paths", veil: .93,
                veils: [{ at: { word: "State: the number", offset: -.3 }, level: 0 }],
                shots: [{ at: 0, target: DP, box: FULL }],
                actions: [one("The top row"), one("the left column"), steps({ word: "Fill row by row,", offset: 0 }, { word: "twenty-eight.", offset: 0 }, STEPS.paths)],
                cards: [{ id: "paths", type: "problems", from: { s: .2 }, to: { word: "State: the number", offset: -.4 },
                    items: [{ tag: "LEETCODE 62", title: "Unique Paths", text: "A robot starts in the top-left corner of an m × n grid and moves only right or down. How many paths reach the bottom-right corner?", keys: ["only right or down", "How many paths"] }],
                    marks: [{ item: 0, key: 0, at: "moves only right or down," }, { item: 0, key: 1, at: "How many paths" }] }]
            },
            { // 2. Obstacles (and the first-row trap), then the cheapest path with min.
                page: "obstacles",
                shots: [
                    { at: 0, target: DP, box: FULL },
                    { at: { word: "And if the cells have costs", offset: -.4 }, page: "minpath", target: DP, box: FULL }
                ],
                actions: [
                    one("Watch the first row:"), one({ word: "every cell after the block", offset: .6 }),
                    steps({ word: "so don't fill the border", offset: 0 }, { word: "out of habit.", offset: .4 }, STEPS.obstacles),
                    { page: "minpath", ...steps({ word: "keep the same table,", offset: 0 }, { word: "optimize with min.", offset: 0 }, STEPS.minpath) }
                ]
            },
            { // 3. Longest Common Subsequence: the empty table on prefixes.
                page: "lcs", veil: .93,
                veils: [{ at: { word: "The state works on prefixes:", offset: -.3 }, level: 0 }],
                shots: [{ at: 0, target: DP, box: FULL }],
                actions: [one("Add a row and a column")],
                cards: [{ id: "lcs", type: "problems", from: { s: .2 }, to: { word: "The state works on prefixes:", offset: -.4 },
                    items: [{ tag: "LEETCODE 1143", title: "Longest Common Subsequence", text: "Two strings. How long is the longest sequence of characters that appears in both, in order, but not necessarily next to each other?", keys: ["in order", "not necessarily next to each other"] }],
                    marks: [{ item: 0, key: 0, at: "in order," }, { item: 0, key: 1, at: "not necessarily side by side." }],
                    labels: [{ item: 0, text: "abcde and ace → 3 (a, c, e)", at: "it's three." }] }]
            },
            { // 4. The LCS table fills: diagonal + 1 on a match, else the better of up and left.
                page: "lcs",
                shots: [{ at: 0, target: DP, box: FULL }],
                actions: [steps({ word: "If they match,", offset: 0 }, { word: "holds the answer.", offset: 0 }, STEPS.lcs)]
            },
            { // 5. Edit Distance: horse → ros, 3.
                page: "edit", veil: .93,
                veils: [{ at: { word: "Matching last characters", offset: -.3 }, level: 0 }],
                shots: [{ at: 0, target: DP, box: FULL }],
                actions: [steps({ word: "Matching last characters", offset: .2 }, { word: "The answer is three.", offset: 0 }, STEPS.editFill)],
                cards: [{ id: "edit", type: "problems", from: { s: .2 }, to: { word: "Matching last characters", offset: -.4 },
                    items: [{ tag: "LEETCODE 72", title: "Edit Distance", text: "Turn one word into another using inserts, deletes and replacements. What is the fewest number of operations?", keys: ["inserts, deletes and replacements"] }],
                    marks: [{ item: 0, key: 0, at: "the fewest inserts," }],
                    labels: [{ item: 0, text: "horse → ros", at: "turn horse into ros" }] }]
            },
            { // 6. The code: the table is one bigger than the strings.
                page: "edit", veil: .93,
                cards: [{
                    id: "edit-code", type: "code", place: "center", title: "edit distance", lines: EDIT, from: { s: .2 }, to: 1,
                    typing: { from: { s: .2 }, to: { word: "so cell i, j", offset: 0 } },
                    highlights: [
                        { line: 3, at: "one extra row", until: "so cell i, j" },
                        { line: 10, at: "so cell i, j" }
                    ]
                }]
            },
            { // 7. Walk back: replace h → r, keep o, delete r, keep s, delete e. Then the diff tool.
                page: "edit",
                shots: [
                    { at: 0, target: DP, box: FULL },
                    { at: { word: "A diff tool,", offset: -.4 }, page: "diff", target: "#diff-result", box: FULL, pad: 16 }
                ],
                actions: [steps({ word: "At each cell,", offset: 0 }, { word: "delete e.", offset: 0 }, STEPS.trace)]
            },
            { // 8. The cheat sheet, a row per phrase, each over a clip of its preset.
                page: "count",
                shots: [
                    { at: 0, target: DP, box: CLIP },
                    ...ROWS.slice(1).map(([, , page], k) => ({ at: clipAt(k + 1), page, target: DP, box: CLIP }))
                ],
                actions: [
                    steps({ s: .4 }, { word: ROWS[1][1], offset: -.9 }, STEPS.count, "count"),
                    run(1, STEPS.coins), run(2, STEPS.partition), run(3, STEPS.robber), run(4, STEPS.kadane),
                    run(5, STEPS.direction), run(6, STEPS.count)
                ],
                cards: [{
                    id: "sheet-side", type: "sheet", place: "side", title: "cheat sheet", limit: 5, cue: false, from: { s: .2 }, to: { s: -.3 },
                    rows: ROWS.map(([text, word]) => ({ text, at: { word, offset: -.2 } }))
                }]
            },
            { // 9. What the constraints say, the shapes left for the notes, then the closing card.
                page: "edit", veil: .93,
                cards: [
                    { id: "constraints", type: "constraints", title: "the constraints give the state size", from: { s: .2 }, to: { word: "Those other shapes,", offset: -.4 },
                        lines: [
                            { text: "n ≤ 20", note: "a state per subset: bitmask DP" },
                            { text: "n ≤ 500", note: "O(n³): usually interval DP" },
                            { text: "n ≤ a few thousand", note: "O(n²)" },
                            { text: "n ≤ 10⁵", note: "O(n) or O(n log n): one pass" }
                        ],
                        show: ["With up to twenty items,", "Up to five hundred", "A few thousand", "A hundred thousand"],
                        notes: ["a state for every subset,", "usually an interval problem.", "allows n squared.", "means one pass."] },
                    { id: "more", type: "sheet", kicker: "also in the notes", title: "same four steps every time", focus: false, from: { word: "Those other shapes,", offset: -.2 }, to: 1,
                        questions: { items: ["state", "last decision", "base cases", "order"], at: "the same four steps:" },
                        rows: [
                            { text: "increasing subsequence → patience sorting", at: "increasing subsequences," },
                            { text: "palindromes, burst balloons → interval DP", at: "intervals," },
                            { text: "cooldown, fee, k transactions → a state machine", at: "stock trading" },
                            { text: "binary tree → post-order DFS, a tuple per node", at: "and trees," }
                        ] }
                ]
            }
        ]
    };
}

module.exports = { script: "03-grids-strings-cheat-sheet.md", build };
