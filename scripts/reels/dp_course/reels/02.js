"use strict";

/*
 * Reel 2: Swap two loops, count something else. The same counting row with the
 * items outside and with the target outside (part 2 beat 8: 4 against 7), then
 * the loop direction that decides whether a number is reused (beat 5).
 */

const { steps } = require("../pages");

const DPFRAME = { target: "#dp-canvas", spot: "#dp-canvas", pad: 10 };

module.exports = {
    title: "Swap two loops, count something else",
    cover: 12,
    end: {
        kicker: "DP FOR LEETCODE · PART 2",
        title: "Knapsack and<br>loop order",
        line: "∞ for impossible · down for once · up for reuse",
        list: "Coin Change · Partition Equal Subset Sum<br>Coin Change II · Combination Sum IV",
        url: "adamdjellouli.com/tools/dynamic_programming",
        small: "FULL VIDEO ON YOUTUBE · FREE TOOLS"
    },
    clips: [
        { // Both loop orders side by side.
            section: "02", beat: 8, length: 18, frame: DPFRAME,
            override: { actions: [steps({ s: 1.6 }, { s: -5 }, 9)] },
            captions: [
                { lines: ["How many ways to make 4", "from 1, 2 and 3?"], sub: "every number can be reused" },
                { lines: ["Same row, same code.", "Only the two loops <em>swap</em>."], sub: "top: numbers outside · bottom: target outside" },
                { lines: ["<b>4</b> combinations,", "or <b>7</b> orderings."], sub: "1+3 and 3+1: one combination, two sequences" }
            ]
        },
        { // Loop direction, upward: the 2 is used twice.
            section: "02", beat: 5, length: 7.5, frame: DPFRAME,
            override: { shots: [{ at: 0, target: "#dp-canvas" }], actions: [steps({ s: 1.2 }, { s: 4.8 }, 3)] },
            captions: [{ lines: ["One more loop decision:", "which <em>direction</em>?"], sub: "sweep up: the 2 is used twice" }]
        },
        { // Loop direction, downward: cell 4 stays false.
            section: "02", beat: 5, length: 7.5, frame: DPFRAME,
            override: { page: "down", shots: [{ at: 0, target: "#dp-canvas" }], actions: [steps({ s: 1.2 }, { s: 4.8 }, 3)] },
            captions: [{ lines: ["Sweep down, and each", "number counts <b>once</b>."], sub: "once → down · reusable → up" }]
        }
    ]
};
