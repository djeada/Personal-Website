"use strict";

/*
 * Reel 1: 331 million calls, or 79. The Climbing Stairs call tree for six steps
 * (part 1 beat 3), the same tree with a notebook (beat 4), then the row filled
 * from the bottom (beat 5). DP Lab runs are re-paced to land on the captions.
 */

const { steps } = require("../pages");

// DP Lab's drawing only: the call counter and legend are inside it, and the data panel would shrink it.
const DPFRAME = { target: "#dp-canvas", spot: "#dp-canvas", pad: 10 };

module.exports = {
    title: "331 million calls, or 79",
    cover: 9,
    end: {
        kicker: "DP FOR LEETCODE · PART 1",
        title: "From recursion<br>to a table",
        line: "recursion + a notebook · four steps",
        list: "Climbing Stairs · House Robber<br>Maximum Subarray",
        url: "adamdjellouli.com/tools/dynamic_programming",
        small: "FULL VIDEO ON YOUTUBE · FREE TOOLS"
    },
    clips: [
        { // The naive call tree: repeats tinted, 25 calls.
            section: "01", beat: 3, length: 14, frame: DPFRAME,
            override: { actions: [steps({ s: .8 }, { s: -2.2 }, 25)] },
            captions: [
                { lines: ["How many ways up 6 stairs,", "1 or 2 at a time?"], sub: "ways(n) = ways(n - 1) + ways(n - 2)" },
                { lines: ["The recursion asks the", "<em>same</em> questions again."], sub: "ways(3) three times · ways(2) five times" }
            ]
        },
        { // With a notebook: 11 calls.
            section: "01", beat: 4, length: 12, frame: DPFRAME,
            override: { actions: [steps({ s: .8 }, { s: -3 }, 12)] },   // 11 calls, then the n = 40 readout
            captions: [
                { lines: ["Write each answer down", "the first time."], sub: "every repeat becomes a lookup" },
                { lines: ["25 calls become <b>11</b>.", "For 40 stairs: <b>331,160,281</b> → <b>79</b>."] }
            ]
        },
        { // The same notebook filled from the bottom.
            section: "01", beat: 5, length: 9, frame: DPFRAME,
            override: { shots: [{ at: 0, target: "#dp-canvas" }], actions: [steps({ s: .8 }, { s: -1.2 }, 5)] },
            captions: [
                { lines: ["Or fill it from the bottom:", "each cell adds the two before."], sub: "that's dynamic programming" }
            ]
        }
    ]
};
