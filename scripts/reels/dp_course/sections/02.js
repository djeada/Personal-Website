"use strict";

/*
 * Section 2: Knapsack: coins, subsets and loop order. One entry per "## Beat N"
 * in scripts/02-knapsack-and-loop-order.md. DP Lab step counts (see the step
 * table at the top of src/tools/dynamic_programming/app.js) are in STEPS below.
 */

const { dp, DP, steps } = require("../pages");

const FULL = [.04, .07, .96, .85];   // clear of the corner title and the captions
// Coins: one amount per step. Partition: one number per step. Direction: one cell update per step.
const STEPS = { coins: 6, partition: 4, up: 3, down: 3, count: 9 };

function build(beats) {
    const COINS = beats[2].code[0].lines, PARTITION = beats[5].code[0].lines;
    return {
        part: 2,
        title: "Knapsack: coins, subsets and loop order",
        next: "Part 3 · Grids, two strings and the cheat sheet",
        pages: {
            coins: dp("mode=row&preset=coins"),
            partition: dp("mode=row&preset=partition"),
            up: dp("mode=row&preset=direction&order=up"),
            down: dp("mode=row&preset=direction&order=down"),
            both: dp("mode=row&preset=direction&split=1&steps=end"),
            count: dp("mode=row&preset=count&split=1"),
            grid: dp("mode=table&preset=paths&steps=end")
        },
        beats: [
            { // 1. Coin Change: greedy takes 4 + 1 + 1, the answer is 3 + 3.
                page: "coins", veil: .93,
                shots: [{ at: 0, target: DP, box: FULL }],
                cards: [
                    { id: "coins", type: "problems", place: "high", from: { s: .2 }, to: 1,
                        items: [{ tag: "LEETCODE 322", title: "Coin Change", text: "Coins of value 1, 3 and 4. Make 6 with as few coins as possible.", keys: ["as few coins as possible"] }],
                        marks: [{ item: 0, key: 0, at: "the fewest coins" }] },
                    { id: "greedy", type: "fix", place: "low", title: "greedy: the biggest coin that fits", from: { word: "greedy takes four,", offset: -.3 }, to: 1,
                        wrong: { text: "4 + 1 + 1    # 3 coins", at: "But three plus three" },
                        right: { text: "3 + 3        # 2 coins", at: "But three plus three" },
                        note: { text: "a good-looking coin now can block a better answer → try every choice", at: "Taking the best-looking coin" } }
                ]
            },
            { // 2. The row over amounts: three arrows back, the smallest plus one wins.
                page: "coins",
                shots: [{ at: 0, target: DP, box: FULL }],
                actions: [steps({ word: "If it was coin c,", offset: 0 }, { word: "dp of six is two.", offset: 0 }, STEPS.coins)]
            },
            { // 3. The code: infinity in, -1 out.
                page: "coins", veil: .93,
                cards: [{
                    id: "coins-code", type: "code", place: "center", title: "coin change · fewest coins", lines: COINS, from: { s: .2 }, to: 1,
                    typing: { from: { s: .3 }, to: { word: "If the amount", offset: .3 } },
                    highlights: [
                        { line: 3, at: "stays at infinity,", until: "That's the pattern" },
                        { line: 7, at: "wants minus one.", until: "That's the pattern" },
                        { line: 3, at: "start unreachable states", until: "take a min" },
                        { line: 6, at: "take a min", until: "translate infinity" },
                        { line: 7, at: "translate infinity" },
                        { line: 4, at: "coins times amount" },
                        { line: 5, at: "coins times amount" }
                    ]
                }]
            },
            { // 4. Partition Equal Subset Sum: is there a subset making 11?
                page: "partition", veil: .93,
                veils: [{ at: { word: "That's a true-or-false table,", offset: -.3 }, level: 0 }],
                shots: [{ at: 0, target: DP, box: FULL }],
                actions: [steps({ word: "One, five, eleven,", offset: 0 }, { word: "and eleven lights up.", offset: -.3 }, STEPS.partition)],
                cards: [{ id: "partition", type: "problems", from: { s: .2 }, to: { word: "That's a true-or-false table,", offset: -.4 },
                    items: [{ tag: "LEETCODE 416", title: "Partition Equal Subset Sum", text: "Can these numbers be split into two groups with equal sums? 1, 5, 11, 5", keys: ["two groups with equal sums"] }],
                    marks: [{ item: 0, key: 0, at: "two groups with the same sum?" }],
                    labels: [{ item: 0, text: "total 22 → is there a subset making 11?", at: "so the real question" }] }]
            },
            { // 5. Loop direction: upward uses the 2 twice, downward doesn't.
                page: "up",
                shots: [
                    { at: 0, target: DP, box: FULL },
                    { at: { word: "Sweep downward,", offset: -.4 }, page: "down", target: DP, box: FULL },
                    { at: { word: "So if each item", offset: -.4 }, page: "both", target: DP, box: FULL }
                ],
                actions: [
                    steps({ word: "Sweep upward,", offset: .3 }, { word: "turns true as well.", offset: 0 }, STEPS.up),
                    { page: "down", ...steps({ word: "Sweep downward,", offset: .3 }, { word: "touched it.", offset: 0 }, STEPS.down) }
                ]
            },
            { // 6. The partition code with its downward loop.
                page: "both", veil: .93,
                cards: [{
                    id: "partition-code", type: "code", place: "center", title: "partition · each number once", lines: PARTITION, from: { s: .2 }, to: 1,
                    typing: { from: { s: .3 }, to: { word: "An odd total", offset: .2 } },
                    highlights: [
                        { line: 8, at: { s: .3 }, until: "An odd total" },
                        { line: 3, at: "An odd total", until: "Notice that" },
                        { line: 4, at: "An odd total", until: "Notice that" },
                        { line: 9, at: "with or instead of min." }
                    ]
                }]
            },
            { // 7. Coin Change II against Combination Sum IV: 4 against 7.
                page: "count", veil: .93,
                cards: [{
                    id: "orders", type: "compare", from: { s: .2 }, to: 1,
                    columns: [
                        { tag: "LEETCODE 518", title: "Coin Change II", sample: "coins = [1, 2, 3], amount = 4", items: ["how many combinations?"], at: { s: .3 },
                            notes: [{ text: "4: 1+1+1+1 · 1+1+2 · 2+2 · 1+3", at: "the first answer is four" }] },
                        { tag: "LEETCODE 377", title: "Combination Sum IV", sample: "nums = [1, 2, 3], target = 4", items: ["how many sequences?"], at: { s: 1.2 },
                            notes: [{ text: "7: 1+1+1+1 · 1+1+2 · 1+2+1 · 2+1+1 · 2+2 · 1+3 · 3+1", at: "the second is seven." }] }
                    ]
                }]
            },
            { // 8. The same row, two loop orders: 1, 1, 2, 3, 4 and 1, 1, 2, 4, 7.
                page: "count",
                shots: [{ at: 0, target: DP, box: FULL }],
                actions: [steps({ word: "Put the items outside,", offset: .2 }, { word: "so every order counts.", offset: 0 }, STEPS.count)]
            },
            { // 9. The recap, then a glimpse of part 3's grid.
                page: "count", veil: .93,
                veils: [{ at: { word: "grids,", offset: -.3 }, level: 0 }],
                shots: [
                    { at: 0, target: DP, box: FULL },
                    { at: { word: "grids,", offset: -.3 }, page: "grid", target: DP, box: FULL }
                ],
                cards: [{
                    id: "recap", type: "sheet", title: "knapsack decisions", from: { s: .2 }, to: { word: "grids,", offset: -.4 },
                    rows: [
                        { text: "fewest or most → ∞, then min or max", at: "fewest or most" },
                        { text: "how many → add, dp[0] = 1", at: "How many means" },
                        { text: "is it possible → or", at: "Possible means or." },
                        { text: "each item once → loop down", at: "If each item is used once," },
                        { text: "reusable → loop up", at: "If it's reusable," },
                        { text: "order doesn't matter → items outside", at: "And when order" },
                        { text: "order matters → target outside", at: { word: "the items go outside.", offset: 0 } }
                    ]
                }]
            }
        ]
    };
}

module.exports = { script: "02-knapsack-and-loop-order.md", build };
