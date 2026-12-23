(function() {
    "use strict";

    // "Test yourself": the questions of a run, read from its recorded frames. A question about frame k is
    // asked on the picture of frame k - 1, so what the learner needs is there and the answer is not.

    const MOST = 7;
    const INF = Infinity;
    const say = (v) => (v === INF ? "∞" : v === true ? "true" : v === false ? "false" : String(v));
    const list = (parts) => (parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);
    const known = (v) => (v === null || v === undefined ? INF : v);
    const cellName = ([r, c]) => `dp[${r}][${c}]`;
    const lettersOf = (word) => (word ? `"${word}"` : "nothing");

    // ------------------------------------------------------------------ one row

    // Cells of a row that is filled left to right, one cell per frame.
    const inOrder = (dp, meaning, o = {}) => (run, k) => {
        const {
            data,
            code
        } = run.frames[k];
        const i = data.current;
        if (i === null || i === undefined || i < (o.from || 0)) return null;
        const arrow = (a) => ({
            name: `${dp}[${a.from}]`,
            value: known(data.values[a.from]),
            label: a.label
        });
        return {
            place: {
                strip: dp,
                at: i
            },
            name: `${dp}[${i}]`,
            meaning: meaning(run.input, i),
            answer: known(data.values[i]),
            reads: data.arrows.filter((a) => a.win).map(arrow),
            lost: data.arrows.filter((a) => !a.win).map(arrow),
            alone: o.alone,
            group: code.filter((tag) => tag !== "done" && tag !== "best").join("+")
        };
    };

    // A sweep changes many sums at once, so ask about one: a sum that turns true, or, in turn, the sum
    // that would turn true if the same number could be used twice.
    function sweep(run, k) {
        const x = run.frames[k].data.applying;
        const before = run.frames[k - 1].data.values;
        const {
            values: after,
            fresh,
            target
        } = run.frames[k].data;
        const last = k === run.frames.length - 1;
        const open = after.map((_, s) => s).filter((s) => s >= x && !before[s]);
        const stays = open.filter((s) => !after[s]);
        const twice = stays.filter((s) => fresh.includes(s - x));
        const grown = fresh.filter((s) => s > x);
        const yes = grown.length ? grown[grown.length - 1] : fresh[0];
        const no = twice.length ? twice[0] : stays[stays.length - 1];
        const s = last && open.includes(target) ? target : (k % 2 ? [yes, no] : [no, yes]).find((at) => at !== undefined);
        if (s === undefined) return null;
        const used = run.input.nums.slice(0, k);
        const double = !after[s] && fresh.includes(s - x);
        return {
            place: {
                strip: "reach",
                at: s
            },
            name: `reach[${s}]`,
            meaning: `The sweep for x = ${x} runs from ${target} down to ${x}. ${used.length > 1 ? `Can some of ${list(used)} add up to ${s}?` : `Does ${x} alone make ${s}?`}`,
            answer: after[s],
            reads: [{
                name: `reach[${s - x}]`,
                value: before[s - x]
            }],
            why: after[s] ? `reach[${s - x}] was already true, and ${s - x} + ${x} = ${s}` : double ? `reach[${s - x}] turns true only later in this sweep, so ${x} is not used twice` : `reach[${s}] and reach[${s - x}] were both false before this sweep`,
            told: true,
            group: `${after[s]}${double ? " twice" : ""} ${k}`
        };
    }

    function direction(run, k) {
        const {
            data
        } = run.frames[k];
        const rows = run.options.split ? ["up", "down"] : ["reach"];
        // Side by side, the row that reaches the target is the one worth asking about.
        const arrows = rows.map((row) => Object.assign({
            row
        }, data.arrows.find((a) => !run.options.split || a.row === row)));
        const a = arrows.find((arrow) => arrow.to === data.target) || arrows[0];
        const values = run.options.split ? data[a.row] : data.values;
        const order = run.options.split ? a.row : run.options.order;
        return {
            place: {
                strip: a.row,
                at: a.to
            },
            name: `reach[${a.to}]`,
            meaning: `The loop runs ${order} and is at s = ${a.to}. The cell turns true if reach[${a.from}] is true at this moment.`,
            why: run.options.split ? run.frames[k].status.split("|").map((part) => part.trim()).find((part) => part.startsWith(`${a.row}:`)) : "",
            answer: values[a.to],
            reads: [{
                name: `reach[${a.from}]`,
                value: run.frames[k - 1].data[run.options.split ? a.row : "values"][a.from]
            }],
            group: `${a.to}`
        };
    }

    function count(run, k) {
        const {
            data
        } = run.frames[k];
        const before = run.frames[k - 1].data;
        const split = run.options.split;
        const loop = split ? (k % 2 ? "target" : "items") : run.options.loop;
        const row = split ? loop : "dp";
        const now = split ? data[`${loop}Update`] : data.update;
        const old = split ? before[loop] : before.values;
        const values = split ? data[loop] : data.values;
        if (!now) return null;
        const {
            x,
            t
        } = now;
        return {
            place: {
                strip: row,
                at: t
            },
            name: `dp[${t}]`,
            meaning: `${split ? `Row "${loop} outside": n` : "N"}umber ${x}, target ${t}. dp[${t}] is ${old[t]} so far, and this step adds dp[${t - x}].`,
            answer: values[t],
            reads: [{
                name: `dp[${t}]`,
                value: old[t],
                note: "before"
            }, {
                name: `dp[${t - x}]`,
                value: old[t - x]
            }],
            why: `${old[t]} + ${old[t - x]} = ${values[t]}`,
            group: `${loop}${old[t] ? " add" : " first"}`
        };
    }

    // ------------------------------------------------------------------ a table

    const inTable = (meaning, o = {}) => (run, k) => {
        const {
            data,
            code
        } = run.frames[k];
        const before = run.frames[k - 1].data.values;
        if (!data.current) return null;
        const [r, c] = data.current;
        if (before[r][c] !== null || (o.skip && code.includes(o.skip))) return null;
        const arrow = (a) => ({
            name: cellName(a.from),
            value: data.values[a.from[0]][a.from[1]],
            label: a.label
        });
        return {
            place: {
                at: [r, c]
            },
            name: cellName([r, c]),
            meaning: meaning(run.input, r, c),
            answer: data.values[r][c],
            reads: data.arrows.filter((a) => a.win).map(arrow),
            lost: data.arrows.filter((a) => !a.win).map(arrow),
            alone: o.alone,
            group: code.filter((tag) => tag !== "done").join("+")
        };
    };

    // ------------------------------------------------------------------ the call tree

    // One question per argument: the first time its call returns. Repeats return the same value again.
    function tree(run, k) {
        const old = run.frames[k - 1].view.nodes;
        const nodes = run.frames[k].view.nodes;
        const returned = nodes.filter((node) => node.arg > 1 && !node.read && node.value !== null && old[node.id] && old[node.id].value === null);
        const node = returned.find((nd) => !old.some((other) => other.arg === nd.arg && other.value !== null));
        if (!node) return null;
        const [a, b] = run.scene.nodes.filter((nd) => nd.parent === node.id).map((nd) => nodes[nd.id]);
        return {
            place: {
                node: node.id
            },
            name: `ways(${node.arg})`,
            meaning: `ways(${a.arg}) came back with ${a.value}. The call to ways(${b.arg}) is next, and then ways(${node.arg}) returns.`,
            answer: node.value,
            reads: [a, b].map((nd) => ({
                name: `ways(${nd.arg})`,
                value: nd.value
            })),
            why: `${a.value} + ${b.value} = ${node.value}`,
            group: "return"
        };
    }

    const ASK = {
        "tree/stairs": tree,
        "row/stairs": inOrder("dp", (v, i) => `The number of ways to climb ${i} steps, one or two at a time.`),
        "row/robber": inOrder("dp", (v, i) => `The most money from houses 0 to ${i}, never two neighbors. House ${i} holds ${v.houses[i]}.`, {
            from: 1,
            alone: "This house alone is worth more than everything before it."
        }),
        "row/kadane": inOrder("cur", (v, i) => `The best sum of a run of numbers that ends at index ${i}, where the number is ${v.nums[i]}.`, {
            alone: "It starts fresh: the sum before it would only pull it down."
        }),
        "row/coins": inOrder("dp", (v, i) => `The fewest coins that make ${i}. The coins are ${list(v.coins)}.`, {
            alone: "No smaller amount that can be made leads here."
        }),
        "row/partition": sweep,
        "row/direction": direction,
        "row/count": count,
        "row/lis": inOrder("dp", (v, i) => `The longest increasing subsequence that ends at index ${i}, where the number is ${v.nums[i]}.`, {
            from: 1,
            alone: "So it starts a new sequence."
        }),
        "row/wordbreak": inOrder("dp", (v, i) => `Can "${v.s.slice(0, i)}" be split into the words ${list(v.words)}?`, {
            alone: "No word that ends here starts where a split already works."
        }),
        "table/paths": inTable((v, r, c) => `The number of paths from the top left to row ${r}, column ${c}, moving right or down.`),
        "table/obstacles": inTable((v, r, c) => `The number of paths from the top left to row ${r}, column ${c}, going around the blocks.`, {
            alone: "No path may end on a block."
        }),
        "table/minpath": inTable((v, r, c) => `The cheapest path to row ${r}, column ${c}. The cell itself costs ${v.grid[r][c]}.`, {
            skip: "start"
        }),
        "table/lcs": inTable((v, r, c) => `The longest common subsequence of ${lettersOf(v.a.slice(0, r))} and ${lettersOf(v.b.slice(0, c))}.`),
        "table/edit": inTable((v, r, c) => `The fewest edits that turn ${lettersOf(v.a.slice(0, r))} into ${lettersOf(v.b.slice(0, c))}.`),
        "table/knapsack": inTable((v, r, c) => `The most value from the first ${r === 1 ? "item" : `${r} items`} with room for ${c}. Item ${r} weighs ${v.weights[r - 1]} and is worth ${v.values[r - 1]}.`),
        "table/lps": inTable((v, r, c) => `The longest palindromic subsequence inside "${v.s.slice(r, c + 1)}".`, {
            skip: "single",
            alone: "The two letters match around nothing."
        })
    };

    // The same rule applied to the same numbers is a repeat, wherever it happens.
    const values = (reads) => (reads || []).map((read) => `${say(read.value)}${read.label || ""}`).sort().join(",");
    const signature = (q) => [q.group, values(q.reads), values(q.lost), say(q.answer)].join("|");

    // At most MOST questions: the last cell, one of every kind of step, then the widest gaps.
    function choose(all) {
        const last = all.length - 1;
        if (last < 0) return [];
        const seen = new Set([signature(all[last])]);
        const left = all.filter((q, k) => {
            const mark = signature(q);
            if (k === last) return true;
            if (seen.has(mark)) return false;
            seen.add(mark);
            return true;
        });
        const kept = [left[left.length - 1]];
        left.forEach((q) => {
            if (kept.length < MOST && !kept.some((other) => other.group === q.group)) kept.push(q);
        });
        const gap = (q) => Math.min(...kept.map((other) => Math.abs(other.frame - q.frame)));
        while (kept.length < Math.min(MOST, left.length)) kept.push(left.filter((q) => !kept.includes(q)).reduce((best, q) => (gap(q) > gap(best) ? q : best)));
        return kept.sort((a, b) => a.frame - b.frame);
    }

    function candidates(run) {
        const ask = ASK[run.id];
        return run.frames.map((frame, k) => {
            const q = k ? ask(run, k) : null;
            if (!q) return null;
            const kind = typeof q.answer === "boolean" ? "truth" : "number";
            return Object.assign(q, {
                frame: k,
                kind,
                prompt: run.mode === "tree" ? `What does ${q.name} return?` : kind === "truth" ? `Is ${q.name} true or false?` : `What goes in ${q.name}?`,
                why: q.why || frame.status
            });
        }).filter(Boolean);
    }

    function explain(q) {
        const from = q.reads.map((read) => `${read.name} = ${say(read.value)}${read.note ? ` ${read.note}` : ""}`);
        if (q.told) return `${q.why}.`;
        return `${q.why}. ${from.length ? `It came from ${list(from)}.` : q.alone || "It reads no earlier cell."}`;
    }

    // What the learner typed, as a value of the table.
    function read(q, text) {
        const raw = String(text).trim().replace(/^[−–]/, "-");
        if (!raw) return {
            error: "Type a number first."
        };
        if (/^(∞|inf|infinity)$/i.test(raw)) return {
            value: INF
        };
        if (!/^[+-]?\d{1,9}$/.test(raw)) return {
            error: "Type a whole number, for example 3."
        };
        return {
            value: Number(raw)
        };
    }

    // The picture a question is asked on: the frame before, without its arrows, with a ? in the asked cell.
    function picture(run, q) {
        const old = run.frames[q.frame - 1];
        const next = run.frames[q.frame];
        if (run.mode === "tree") {
            return Object.assign({}, old, {
                view: Object.assign({}, old.view, {
                    nodes: old.view.nodes.map((node) => Object.assign({}, node, {
                        current: false,
                        fresh: false,
                        freshValue: false,
                        ask: node.id === q.place.node
                    })),
                    wrote: [],
                    link: null,
                    readArg: null
                })
            });
        }
        if (run.mode === "table") {
            const tones = Object.fromEntries(Object.entries(old.view.tones).map(([at, tone]) => [at, tone === "current" ? "filled" : tone]));
            tones[q.place.at.join(",")] = "ask";
            return Object.assign({}, old, {
                view: Object.assign({}, old.view, {
                    tones,
                    arrows: []
                })
            });
        }
        const strips = {};
        run.scene.strips.forEach((st) => {
            const row = old.view.strips[st.id];
            if (!row) return;
            // The input shows what this step is about; the table still shows what was known before it.
            if (st.type !== "cells") {
                strips[st.id] = next.view.strips[st.id];
                return;
            }
            const tones = {};
            row.values.forEach((value, i) => {
                const tone = row.tones[i];
                tones[i] = tone !== "current" ? tone : st.bool ? String(value) : "filled";
            });
            if (st.id === q.place.strip) tones[q.place.at] = "ask";
            strips[st.id] = {
                values: row.values,
                tones,
                tags: row.tags
            };
        });
        return Object.assign({}, old, {
            view: {
                strips,
                arcs: [],
                marks: old.view.marks
            }
        });
    }

    const api = {
        MOST,
        candidates,
        plan: (run) => choose(candidates(run)),
        picture,
        explain,
        read,
        say
    };
    if (typeof window !== "undefined") window.DPQuiz = api;
    if (typeof module !== "undefined" && module.exports) module.exports = api;
})();