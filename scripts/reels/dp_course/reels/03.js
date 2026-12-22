"use strict";

/*
 * Reel 3: horse → ros in three edits. The Edit Distance table fills (part 3
 * beat 5), then the traceback walks from the corner and spells out the edits
 * (beat 7, without its cut to the diff tool).
 */

const { steps } = require("../pages");

const DPFRAME = { target: "#dp-canvas", spot: "#dp-canvas", pad: 10 };

module.exports = {
    title: "horse → ros in three edits",
    cover: 14,
    end: {
        kicker: "DP FOR LEETCODE · PART 3",
        title: "Grids and<br>two strings",
        line: "a table on prefixes · walk back for the answer",
        list: "Unique Paths · Longest Common Subsequence<br>Edit Distance",
        url: "adamdjellouli.com/tools/dynamic_programming",
        small: "FULL VIDEO ON YOUTUBE · FREE TOOLS"
    },
    clips: [
        { // The table fills to 3.
            section: "03", beat: 5, length: 17, frame: DPFRAME,
            override: { actions: [steps({ s: 1.2 }, { s: -2.4 }, 16)] },
            captions: [
                { lines: ["Turn <em>horse</em> into <em>ros</em>", "with the fewest edits."], sub: "insert · delete · replace" },
                { lines: ["Letters match: free.", "Otherwise 1 + the cheapest move."], sub: "diagonal = replace · up = delete · left = insert" },
                { lines: ["The corner says <b>3</b>."] }
            ]
        },
        { // Walk back from the corner.
            section: "03", beat: 7, length: 14, frame: DPFRAME,
            override: { shots: [{ at: 0, target: "#dp-canvas" }], actions: [steps({ s: 1.2 }, { s: -3 }, 7)] },
            captions: [
                { lines: ["Walk back to see", "<em>which</em> three."], sub: "each step: which neighbor made this cell?" },
                { lines: ["Replace h → r,", "delete r, delete e."], sub: "a diff tool does the same walk" }
            ]
        }
    ]
};
