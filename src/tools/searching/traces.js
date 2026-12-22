(function(root) {
    "use strict";

    /* Each search is run once and recorded. "cmp" counts the positions looked at,
       including the block-end checks that Jump Search makes before it scans. */
    function recorder(values, target) {
        const frames = [],
            seen = [],
            order = values.map((_, i) => i);
        let cmp = 0;
        const rec = {
            look(i, line, text, extra) {
                cmp++;
                rec.add(line, text, Object.assign({
                    on: [i]
                }, extra));
                if (!seen.includes(i)) seen.push(i);
            },
            add(line, text, extra = {}) {
                frames.push(Object.assign({
                    order,
                    done: [],
                    on: [],
                    mark: [],
                    seen: seen.slice(),
                    range: null,
                    ptr: {},
                    line,
                    text,
                    cmp,
                    moves: 0
                }, extra));
            },
            end(index, line, text) {
                const looks = `${cmp} ${cmp === 1 ? "check" : "checks"}`;
                rec.add(line, text || (index >= 0 ? `Found ${target} at index ${index} after ${looks}.` : `${target} is not in the array. It took ${looks} to be sure.`), index >= 0 ? {
                    done: [index],
                    range: [index, index]
                } : {
                    range: [1, 0]
                });
                return {
                    values: values.slice(),
                    frames,
                    found: index,
                    checks: cmp
                };
            }
        };
        rec.add(0, `Looking for ${target}.`);
        return rec;
    }

    const A = {};

    A.linear = {
        name: "Linear Search",
        sorted: false,
        idea: "Look at every item in turn. It works on any array, sorted or not.",
        call: "linear_search(a, target)",
        code: [
            "def linear_search(a, target):",
            "    for i in range(len(a)):",
            "        if a[i] == target:",
            "            return i",
            "    return -1"
        ],
        trace(a, t) {
            const r = recorder(a, t);
            for (let i = 0; i < a.length; i++) {
                r.look(i, 2, a[i] === t ? `${a[i]} matches.` : `${a[i]} is not ${t}. Move to the next item.`, {
                    ptr: {
                        i
                    }
                });
                if (a[i] === t) return r.end(i, 3);
            }
            return r.end(-1, 4);
        }
    };

    A.binary = {
        name: "Binary Search",
        sorted: true,
        idea: "Look at the middle item and throw away the half that cannot hold the target. Repeat.",
        call: "binary_search(a, target)",
        code: [
            "def binary_search(a, target):",
            "    lo, hi = 0, len(a) - 1",
            "    while lo <= hi:",
            "        mid = (lo + hi) // 2",
            "        if a[mid] == target:",
            "            return mid",
            "        if a[mid] < target:",
            "            lo = mid + 1",
            "        else:",
            "            hi = mid - 1",
            "    return -1"
        ],
        trace(a, t) {
            const r = recorder(a, t);
            let lo = 0,
                hi = a.length - 1;
            r.add(1, `The target could be anywhere from ${lo} to ${hi}.`, {
                range: [lo, hi],
                ptr: {
                    lo,
                    hi
                }
            });
            while (lo <= hi) {
                const mid = (lo + hi) >> 1,
                    x = a[mid];
                r.look(mid, 4, x === t ? `The middle item, ${x}, matches.` : `The middle item is ${x}. ${t} is ${x < t ? "larger" : "smaller"}.`, {
                    range: [lo, hi],
                    ptr: {
                        lo,
                        mid,
                        hi
                    }
                });
                if (x === t) return r.end(mid, 5);
                const before = hi - lo + 1;
                if (x < t) lo = mid + 1;
                else hi = mid - 1;
                const left = hi - lo + 1;
                r.add(x < t ? 7 : 9, `Rule out ${before - left} of ${before} items. ${left} ${left === 1 ? "item remains" : "items remain"}.`, {
                    range: [lo, hi],
                    ptr: lo <= hi ? {
                        lo,
                        hi
                    } : {}
                });
            }
            return r.end(-1, 10);
        }
    };

    A.jump = {
        name: "Jump Search",
        sorted: true,
        idea: "Jump ahead one block at a time until the block must contain the target, then scan that block.",
        call: "jump_search(a, target)",
        code: [
            "def jump_search(a, target):",
            "    n = len(a)",
            "    step = int(n ** 0.5)",
            "    start = 0",
            "    while a[min(start + step, n) - 1] < target:",
            "        start += step",
            "        if start >= n:",
            "            return -1",
            "    for i in range(start, min(start + step, n)):",
            "        if a[i] == target:",
            "            return i",
            "    return -1"
        ],
        trace(a, t) {
            const r = recorder(a, t),
                n = a.length,
                step = Math.max(1, Math.floor(Math.sqrt(n)));
            let start = 0;
            r.add(2, `The array has ${n} items, so jump ${step} at a time.`);
            for (;;) {
                const end = Math.min(start + step, n) - 1;
                r.look(end, 4, a[end] < t ? `The block ends at ${a[end]}, which is less than ${t}. Skip the whole block.` : `The block ends at ${a[end]}. If ${t} exists, it is in this block.`, {
                    range: [start, n - 1],
                    ptr: {
                        start,
                        end
                    }
                });
                if (a[end] >= t) break;
                start += step;
                if (start >= n) return r.end(-1, 7);
            }
            const stop = Math.min(start + step, n);
            for (let i = start; i < stop; i++) {
                r.look(i, 9, a[i] === t ? `${a[i]} matches.` : `${a[i]} is not ${t}. Keep scanning the block.`, {
                    range: [start, stop - 1],
                    ptr: {
                        i
                    }
                });
                if (a[i] === t) return r.end(i, 10);
            }
            return r.end(-1, 11);
        }
    };

    A.interpolation = {
        name: "Interpolation Search",
        sorted: true,
        idea: "Guess the position from the value, as you would in a phone book. Excellent on evenly spread data, poor on clustered data.",
        call: "interpolation_search(a, target)",
        code: [
            "def interpolation_search(a, target):",
            "    lo, hi = 0, len(a) - 1",
            "    while lo <= hi and a[lo] <= target <= a[hi]:",
            "        if a[lo] == a[hi]:",
            "            pos = lo",
            "        else:",
            "            pos = lo + (hi - lo) * (target - a[lo]) // (a[hi] - a[lo])",
            "        if a[pos] == target:",
            "            return pos",
            "        if a[pos] < target:",
            "            lo = pos + 1",
            "        else:",
            "            hi = pos - 1",
            "    return -1"
        ],
        trace(a, t) {
            const r = recorder(a, t);
            let lo = 0,
                hi = a.length - 1;
            while (lo <= hi && a[lo] <= t && t <= a[hi]) {
                const flat = a[lo] === a[hi],
                    share = flat ? 0 : (t - a[lo]) / (a[hi] - a[lo]),
                    pos = flat ? lo : lo + Math.floor((hi - lo) * (t - a[lo]) / (a[hi] - a[lo]));
                r.add(flat ? 4 : 6, flat ? `Every remaining value is ${a[lo]}, so look at the first.` : `${t} is ${Math.round(share * 100)}% of the way from ${a[lo]} to ${a[hi]}, so guess index ${pos}.`, {
                    range: [lo, hi],
                    mark: [pos],
                    ptr: {
                        lo,
                        pos,
                        hi
                    }
                });
                r.look(pos, 7, a[pos] === t ? `${a[pos]} matches.` : `${a[pos]} is too ${a[pos] < t ? "small, so look to the right" : "large, so look to the left"}.`, {
                    range: [lo, hi],
                    ptr: {
                        lo,
                        pos,
                        hi
                    }
                });
                if (a[pos] === t) return r.end(pos, 8);
                if (a[pos] < t) lo = pos + 1;
                else hi = pos - 1;
            }
            return r.end(-1, 13);
        }
    };

    if (typeof module !== "undefined" && module.exports) module.exports = A;
    else root.SearchTraces = A;
})(typeof window !== "undefined" ? window : this);
