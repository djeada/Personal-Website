"use strict";

/*
 * Page-side helpers for DP Lab (src/tools/dynamic_programming/). Each function is
 * serialized and run inside the page (actions with act: "run"), so it must be
 * self-contained. Every run in DP Lab is precomputed into frames, so step n of a
 * given URL is always the same picture (the step tables are at the top of the
 * lab's app.js and of each section file).
 */

const TOAST_CSS = ".toast-container { display: none !important; }";

function dpStep(count = 1) {
    if (!window.DPLab) throw new Error("window.DPLab not found (see dp_course/pages.js)");
    window.DPLab.step(count);
}

function dpGoto(index) {
    if (!window.DPLab) throw new Error("window.DPLab not found (see dp_course/pages.js)");
    window.DPLab.goto(index);
}

function dpEnd() {
    if (!window.DPLab) throw new Error("window.DPLab not found (see dp_course/pages.js)");
    window.DPLab.end();
}

// A DP Lab page by URL query (mode, preset and the preset's options).
const dp = query => ({ path: `/tools/dynamic_programming/?${query}`, css: TOAST_CSS });
const DP = "#dp-container";
const DP_DONE = "document.querySelector('#dp-canvas').dataset.state === 'done'";

// `count` steps spread evenly from one time to another, never past the end of the run.
const steps = (from, until, count, on) => ({ ...(on ? { page: on } : {}), at: from, until, count, act: "run", fn: dpStep, args: [1], unless: DP_DONE });

module.exports = { TOAST_CSS, dpStep, dpGoto, dpEnd, dp, DP, DP_DONE, steps };
