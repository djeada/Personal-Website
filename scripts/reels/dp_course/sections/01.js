"use strict";

/*
 * Section 1: From recursion to a table. One entry per "## Beat N" in
 * scripts/01-recursion-to-table.md. DP Lab step counts (see the step table at
 * the top of src/tools/dynamic_programming/app.js) are in STEPS below.
 */

const { dp, DP, steps, dpStep } = require("../pages");

const FULL = [.04, .07, .96, .85];   // clear of the corner title and the captions
// Tree: one call per step, then a summary step with the n = 40 readout. Row presets fill one cell per step.
const STEPS = { treeNaive: 25, treeMemo: 11, stairs: 5, rolling: 5, robber: 5, kadane: 8 };

const WAYS = ["1+1+1+1+1", "1+1+1+2", "1+1+2+1", "1+2+1+1", "2+1+1+1", "1+2+2", "2+1+2", "2+2+1"];

function build(beats) {
    const MEMO = beats[4].code[0].lines, KADANE = beats[7].code[0].lines;
    return {
        part: 1,
        title: "From recursion to a table",
        next: "Part 2 · Knapsack: coins, subsets and loop order",
        pages: {
            tree: dp("mode=tree&preset=stairs&n=6&memo=0"),
            memo: dp("mode=tree&preset=stairs&n=6&memo=1"),
            stairs: dp("mode=row&preset=stairs"),
            rolling: dp("mode=row&preset=stairs&rolling=1"),
            robber: dp("mode=row&preset=robber"),
            kadane: dp("mode=row&preset=kadane"),
            coins: dp("mode=row&preset=coins")
        },
        beats: [
            { // 1. Climbing Stairs, then its eight ways for five steps.
                page: "tree", veil: .93,
                shots: [{ at: 0, target: DP, box: FULL }],
                cards: [
                    { id: "stairs", type: "problems", from: { s: .2 }, to: { word: "For five steps,", offset: -.4 },
                        items: [{ tag: "LEETCODE 70", title: "Climbing Stairs", text: "A staircase with n steps. Each move climbs 1 or 2 steps. In how many different ways can you reach the top?", keys: ["how many different ways"] }],
                        marks: [{ item: 0, key: 0, at: "count the different ways" }] },
                    { id: "ways", type: "ways", tag: "LEETCODE 70 · N = 5", title: "8 ways to climb 5 steps",
                        from: { word: "For five steps,", offset: -.2 }, to: { beat: 2, at: { word: "the recursion is complete.", offset: .6 } },
                        items: WAYS, show: WAYS.map((_, k) => ({ word: "For five steps,", offset: .1 + k * .14 })),
                        groups: [
                            { end: "1", text: "5 ways end with +1 → they came from step 4", at: { beat: 2, at: "either from step four," } },
                            { end: "2", text: "3 ways end with +2 → they came from step 3", at: { beat: 2, at: "or from step three," } }
                        ],
                        formula: [
                            { text: "ways(n) = ways(n - 1) + ways(n - 2)", at: { beat: 2, at: "So the ways to reach five" } },
                            { text: "ways(0) = ways(1) = 1", at: { beat: 2, at: "Add the smallest cases," } }
                        ] }
                ]
            },
            { // 2. The last move splits the ways in two (the ways card runs on from beat 1).
                page: "tree", veil: .93
            },
            { // 3. The call tree for six steps: 25 calls, repeats tinted, then 331 million for forty.
                page: "tree",
                veils: [{ at: { word: "so forty steps", offset: -.3 }, level: .93 }],
                shots: [{ at: 0, target: DP, box: FULL }],
                actions: [steps({ word: "Here's that recursion", offset: .3 }, { word: "Six steps cost", offset: -.2 }, STEPS.treeNaive),
                    { at: { word: "so forty steps", offset: -.4 }, act: "run", fn: dpStep, args: [1] }],
                cards: [{
                    id: "forty", type: "big", from: { word: "so forty steps", offset: -.2 }, to: 1,
                    lines: [{ text: "40 steps", at: { word: "so forty steps", offset: -.1 } }, { text: "{n} calls", count: 331160281, at: "over three hundred" }],
                    note: { text: "for only 41 different questions", at: "And there are only" }
                }]
            },
            { // 4. The same tree with a notebook: 11 calls, then 79 for forty steps.
                page: "memo",
                veils: [{ at: { word: "and forty steps take", offset: -.3 }, level: .93 }],
                shots: [{ at: 0, target: DP, box: FULL }],
                actions: [steps({ word: "Keep a notebook.", offset: .2 }, { word: "the tree collapses,", offset: .2 }, STEPS.treeMemo),
                    { at: { word: "and forty steps take", offset: -.4 }, act: "run", fn: dpStep, args: [1] }],
                cards: [{
                    id: "seventy-nine", type: "big", from: { word: "and forty steps take", offset: -.2 }, to: 1,
                    lines: [{ text: "331,160,281 calls", at: { word: "and forty steps take", offset: -.1 } }, { text: "{n} calls", count: 79, at: "seventy-nine calls" }],
                    note: { text: "memoization · top-down DP", at: "That's memoization," }
                }]
            },
            { // 5. The memo code, then the table filled from the bottom, then two variables (the lab's panel shows the update).
                page: "stairs", veil: .93,
                veils: [{ at: { word: "You can also turn it around", offset: -.3 }, level: 0 }],
                shots: [
                    { at: 0, target: DP, box: FULL },
                    { at: { word: "And since each cell", offset: -.4 }, page: "rolling", target: DP, box: FULL }
                ],
                actions: [
                    steps({ word: "start with the base cases", offset: 0 }, { word: "That's tabulation,", offset: .2 }, STEPS.stairs),
                    { page: "rolling", ...steps({ word: "And since each cell", offset: .2 }, { s: -.4 }, STEPS.rolling) }
                ],
                cards: [
                    { id: "memo-code", type: "code", place: "center", title: "top-down: a cache", lines: MEMO, from: { s: .2 }, to: { word: "You can also turn it around", offset: -.4 },
                        typing: { from: { s: .4 }, to: { word: "adds the notebook.", offset: 0 } },
                        highlights: [{ line: 3, at: "one decorator", until: "You can also" }] }
                ]
            },
            { // 6. The four steps.
                page: "stairs", veil: .93,
                cards: [{
                    id: "recipe", type: "checklist", place: "center", title: "every DP, four steps",
                    items: ["State: what dp[i] means, in one sentence", "Transition: look at the last decision", "Base cases", "Order, and which cell holds the answer"],
                    show: ["First, the state:", "Second, the transition:", "Third, the base cases.", "Fourth, the order:"],
                    from: { s: .2 }, to: 1
                }]
            },
            { // 7. House Robber: rob or skip, 2, 7, 11, 11, 12; then the circle.
                page: "robber", veil: .93,
                veils: [{ at: { word: "State: the best total", offset: -.3 }, level: 0 }, { at: { word: "If the houses stand", offset: -.3 }, level: .8 }],
                shots: [{ at: 0, target: DP, box: FULL }],
                actions: [steps({ word: "Take the larger:", offset: .4 }, { word: "twelve.", offset: 0 }, STEPS.robber)],
                cards: [
                    { id: "robber", type: "problems", from: { s: .2 }, to: { word: "State: the best total", offset: -.4 },
                        items: [{ tag: "LEETCODE 198", title: "House Robber", text: "A row of houses with money inside. You can't rob two neighbors. What is the most you can take?", keys: ["can't rob two neighbors", "the most"] }],
                        marks: [{ item: 0, key: 0, at: "You can't rob" }, { item: 0, key: 1, at: "what's the most" }] },
                    { id: "circle", type: "problems", place: "right", from: { word: "If the houses stand", offset: -.2 }, to: 1,
                        items: [{ tag: "LEETCODE 213", title: "House Robber II", text: "The same houses, standing in a circle: the first and the last are neighbors.", keys: ["in a circle"] }],
                        labels: [{ item: 0, text: "run it twice: without the first house, then without the last", at: "run it twice," }] }
                ]
            },
            { // 8. Maximum Subarray: best ending here, plus a separate best.
                page: "kadane", veil: .93,
                veils: [{ at: { word: "So define the state", offset: -.3 }, level: 0 }, { at: { word: "That's Kadane's", offset: -.3 }, level: .93 }],
                shots: [{ at: 0, target: DP, box: FULL }],
                actions: [steps({ word: "So define the state", offset: .3 }, { word: "not the last one.", offset: 0 }, STEPS.kadane)],
                cards: [
                    { id: "subarray", type: "problems", from: { s: .2 }, to: { word: "So define the state", offset: -.4 },
                        items: [{ tag: "LEETCODE 53", title: "Maximum Subarray", text: "An array of integers. Find the contiguous piece with the largest sum.", keys: ["contiguous"] }],
                        marks: [{ item: 0, key: 0, at: "a contiguous piece," }] },
                    { id: "kadane-code", type: "code", place: "center", title: "kadane's algorithm", lines: KADANE, from: { word: "That's Kadane's", offset: -.2 }, to: 1,
                        typing: { from: { word: "That's Kadane's", offset: 0 }, to: { s: -.6 } } }
                ]
            },
            { // 9. How to spot DP, then a glimpse of part 2's row.
                page: "kadane", veil: .93,
                veils: [{ at: { word: "Next, the index", offset: -.3 }, level: 0 }],
                shots: [
                    { at: 0, target: DP, box: FULL },
                    { at: { word: "Next, the index", offset: -.3 }, page: "coins", target: DP, box: FULL }
                ],
                cards: [{
                    id: "spot", type: "checklist", place: "center", title: "spot DP in a statement",
                    items: ["a number of ways", "a minimum or a maximum", "is it possible?", "the same smaller questions repeat"],
                    show: ["a number of ways,", "a minimum or maximum,", "whether something is possible,", "lead back to the same"],
                    from: { s: .2 }, to: { word: "Next, the index", offset: -.4 }
                }]
            }
        ]
    };
}

module.exports = { script: "01-recursion-to-table.md", build };
