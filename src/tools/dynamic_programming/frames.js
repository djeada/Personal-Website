(function() {
    "use strict";

    const INF = Infinity;
    const range = (a, b) => Array.from({
        length: Math.max(0, b - a + 1)
    }, (_, i) => a + i);
    const plus = (a, b) => `${a} + ${b < 0 ? `(${b})` : b}`;
    const commas = (x) => String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    const show = (v) => (v === INF ? "∞" : v === true ? "T" : v === false ? "F" : v === null || v === undefined ? "" : String(v));
    const key = (r, c) => `${r},${c}`;

    function fib(k) {
        let a = 0,
            b = 1;
        for (let i = 0; i < k; i++) {
            const t = a + b;
            a = b;
            b = t;
        }
        return a;
    }



    const CATALOG = {
        tree: {
            stairs: {
                title: "Climbing Stairs",
                problem: "LeetCode 70",
                options: {
                    n: 6,
                    memo: false
                }
            }
        },
        row: {
            stairs: {
                title: "Climbing Stairs",
                problem: "LeetCode 70",
                options: {
                    rolling: false
                }
            },
            robber: {
                title: "House Robber",
                problem: "LeetCode 198"
            },
            kadane: {
                title: "Maximum Subarray",
                problem: "LeetCode 53"
            },
            coins: {
                title: "Coin Change",
                problem: "LeetCode 322"
            },
            partition: {
                title: "Partition Equal Subset Sum",
                problem: "LeetCode 416"
            },
            direction: {
                title: "Loop direction",
                problem: "416 vs 322",
                options: {
                    order: "up",
                    split: false
                }
            },
            count: {
                title: "Combinations or orderings",
                problem: "518 vs 377",
                options: {
                    loop: "items",
                    split: false
                }
            }
        },
        table: {
            paths: {
                title: "Unique Paths",
                problem: "LeetCode 62"
            },
            obstacles: {
                title: "Unique Paths II",
                problem: "LeetCode 63"
            },
            minpath: {
                title: "Minimum Path Sum",
                problem: "LeetCode 64"
            },
            lcs: {
                title: "Longest Common Subsequence",
                problem: "LeetCode 1143"
            },
            edit: {
                title: "Edit Distance",
                problem: "LeetCode 72",
                options: {
                    trace: false
                }
            }
        }
    };
    const MODES = ["tree", "row", "table"];
    const CHOICES = {
        order: ["up", "down"],
        loop: ["items", "target"]
    };
    const LIMITS = {
        n: [1, 7]
    };

    function bool(v) {
        if (typeof v === "boolean") return v;
        if (typeof v === "number") return v !== 0;
        return !/^(0|false|off|no|)$/i.test(String(v).trim());
    }



    function resolve(mode, preset) {
        mode = String(mode || "").toLowerCase();
        preset = String(preset || "").toLowerCase();
        if (CATALOG[mode]) return {
            mode,
            preset: CATALOG[mode][preset] ? preset : Object.keys(CATALOG[mode])[0]
        };
        const found = MODES.find((m) => CATALOG[m][preset]);
        return found ? {
            mode: found,
            preset
        } : {
            mode: "tree",
            preset: "stairs"
        };
    }


    function normalize(mode, preset, raw) {
        const defaults = CATALOG[mode][preset].options || {};
        const out = {};
        Object.keys(defaults).forEach((name) => {
            const d = defaults[name];
            const v = raw ? raw[name] : undefined;
            if (v === undefined || v === null || v === "") out[name] = d;
            else if (typeof d === "boolean") out[name] = bool(v);
            else if (typeof d === "number") {
                const k = parseInt(v, 10);
                out[name] = Number.isFinite(k) ? Math.max(LIMITS[name][0], Math.min(LIMITS[name][1], k)) : d;
            } else {
                const s = String(v).toLowerCase();
                out[name] = CHOICES[name].includes(s) ? s : d;
            }
        });
        return out;
    }




    const SPLIT_ROWS = ["up", "down", "items", "target"];
    const arcData = (arcs) => arcs.map((a) => Object.assign(SPLIT_ROWS.includes(a.strip) ? {
        row: a.strip
    } : {}, {
        from: a.from,
        to: a.to,
        label: a.label || "",
        win: a.tone === "win" || a.tone === "on"
    }));
    const tableArrowData = (arrows) => arrows.map((a) => ({
        from: a.from.slice(),
        to: a.to.slice(),
        label: a.label || "",
        win: a.tone === "win" || a.tone === "on" || a.tone === "path"
    }));
    const answerRow = (done, big, note, pending) => ({
        label: "ANSWER",
        big: done ? big : "?",
        note: done ? note : (pending || ""),
        muted: !done
    });



    function buildTree(opt) {
        const n = opt.n;
        const memo = opt.memo;



        const place = {};
        let slots = 0;
        (function lay(arg, path, depth) {
            if (arg <= 1) {
                place[path] = {
                    x: slots++,
                    depth
                };
                return place[path];
            }
            const a = lay(arg - 1, path + "0", depth + 1);
            const b = lay(arg - 2, path + "1", depth + 1);
            place[path] = {
                x: (a.x + b.x) / 2,
                depth
            };
            return place[path];
        })(n, "r", 0);

        const nodes = [];
        const events = [];
        const book = new Array(n + 1).fill(null);
        (function call(arg, parent, path) {
            const node = {
                id: nodes.length,
                arg,
                parent: parent ? parent.id : null,
                kids: [],
                read: false,
                value: null,
                x: place[path].x,
                depth: place[path].depth
            };
            nodes.push(node);
            if (parent) parent.kids.push(node.id);
            events.push({
                type: "call",
                node
            });
            if (memo && book[arg] !== null) {
                node.read = true;
                node.value = book[arg];
                events.push({
                    type: "return",
                    node
                });
                return node.value;
            }
            const value = arg <= 1 ? 1 : call(arg - 1, node, path + "0") + call(arg - 2, node, path + "1");
            node.value = value;
            if (memo) book[arg] = value;
            events.push({
                type: "return",
                node
            });
            return value;
        })(n, null, "r");

        const readout = {
            n: 40,
            naive: 2 * fib(41) - 1,
            memo: 2 * 40 - 1,
            ways: fib(41)
        };
        const shown = [];
        const returned = {};
        const counts = {};
        const computed = {};
        const notebook = new Array(n + 1).fill(null);
        let calls = 0;
        let reads = 0;
        const frames = [];

        function snap(status, o) {
            const viewNodes = shown.map((id) => {
                const node = nodes[id];
                const back = returned[id] !== undefined;
                return {
                    id,
                    arg: node.arg,
                    read: node.read,
                    state: node.read ? "read" : back ? "returned" : "active",
                    value: back ? node.value : null,
                    current: id === o.current,
                    fresh: id === o.current,
                    freshValue: (o.back || []).includes(id)
                };
            });
            const values = range(0, n).map((k) => {
                const hit = nodes.find((nd) => nd.arg === k && returned[nd.id] !== undefined);
                return hit ? hit.value : null;
            });
            const rootValue = returned[0] !== undefined ? nodes[0].value : null;


            const legend = range(0, n).reverse().map((k) => {
                const c = (memo ? computed[k] : counts[k]) || 0;
                return {
                    k,
                    count: c,
                    tint: `t${k}`,
                    text: `ways(${k}) ×${c}`
                };
            });
            if (memo) legend.push({
                k: null,
                count: reads,
                tint: "read",
                text: `read ×${reads}`
            });
            const callNote = [memo ? `${reads} read from the notebook` : "", rootValue !== null ? `ways(${n}) = ${rootValue}` : ""].filter(Boolean).join(" · ");
            const panel = [{
                    label: "CALLS",
                    big: String(calls),
                    note: callNote
                },

                !o.done ? {
                    label: "n = 40",
                    big: "?",
                    note: memo ? "calls with the memo" : "calls for ways(40)",
                    muted: true
                } :
                memo ? {
                    label: "n = 40",
                    big: `${readout.memo} calls`,
                    text: `instead of ${commas(readout.naive)}`,
                    note: `ways(40) = ${commas(readout.ways)}`
                } : {
                    label: "n = 40",
                    big: `${commas(readout.naive)} calls`,
                    note: `ways(40) = ${commas(readout.ways)}`
                }
            ];
            frames.push({
                status,
                done: Boolean(o.done),
                result: String(nodes[0].value),
                view: {
                    kind: "tree",
                    nodes: viewNodes,
                    calls,
                    legend,
                    notebook: memo ? notebook.slice() : null,
                    wrote: o.wrote || [],
                    readArg: o.readArg === undefined ? null : o.readArg,
                    link: o.link || null
                },
                panel,
                data: {
                    n,
                    memo,
                    calls,
                    reads,
                    counts: Object.assign({}, counts),
                    computed: Object.assign({}, computed),
                    values,
                    notebook: memo ? notebook.slice() : null,
                    current: o.current === undefined ? null : {
                        arg: nodes[o.current].arg,
                        read: nodes[o.current].read
                    },
                    nodes: viewNodes.map((v) => ({
                        arg: v.arg,
                        value: v.value,
                        read: v.read
                    })),
                    readout: Object.assign({
                        shown: Boolean(o.done)
                    }, readout)
                }
            });
        }

        snap(memo ?
            `Same recursion, plus a notebook: look ways(k) up before computing it` :
            `ways(${n}) = ways(${n - 1}) + ways(${n - 2}), with ways(0) = ways(1) = 1`, {});

        let i = 0;
        while (i < events.length) {
            const node = events[i++].node;
            shown.push(node.id);
            calls++;
            counts[node.arg] = (counts[node.arg] || 0) + 1;
            if (node.read) reads++;
            else computed[node.arg] = (computed[node.arg] || 0) + 1;
            const back = [];
            while (i < events.length && events[i].type === "return") back.push(events[i++].node);
            const wrote = [];
            back.forEach((b) => {
                returned[b.id] = b.value;
                if (memo && !b.read) {
                    notebook[b.arg] = b.value;
                    wrote.push(b.arg);
                }
            });

            let text;
            if (node.read) text = `ways(${node.arg}) is in the notebook: read ${node.value}`;
            else if (node.arg <= 1) text = `ways(${node.arg}) = 1, a base case${memo ? ", into the notebook" : ""}`;
            else text = `call ways(${node.arg}) = ways(${node.arg - 1}) + ways(${node.arg - 2})`;
            const parents = back.filter((b) => b !== node);
            if (parents.length === 1) {
                const p = parents[0];
                const [a, b] = p.kids.map((id) => nodes[id].value);
                text += `; ways(${p.arg}) = ${a} + ${b} = ${p.value}${memo ? ", into the notebook" : " returns"}`;
            } else if (parents.length > 1) {
                text += `; returning ${parents.map((p) => `ways(${p.arg}) = ${p.value}`).join(", ")}`;
            }
            snap(text, {
                current: node.id,
                back: back.map((b) => b.id),
                wrote,
                readArg: node.read ? node.arg : null,
                link: node.read ? {
                    arg: node.arg,
                    node: node.id
                } : null
            });
        }

        snap(memo ?
            `${calls} calls for ways(${n}) = ${nodes[0].value}. For n = 40: ${readout.memo} calls instead of ${commas(readout.naive)}` :
            `${calls} calls for ways(${n}) = ${nodes[0].value}. For n = 40: ${commas(readout.naive)} calls`, {
                done: true
            });

        return {
            layout: "column",
            scene: {
                kind: "tree",
                n,
                memo,
                slots,
                maxDepth: Math.max(0, n - 1),
                nodes: nodes.map((nd) => ({
                    id: nd.id,
                    arg: nd.arg,
                    parent: nd.parent,
                    x: nd.x,
                    depth: nd.depth,
                    read: nd.read
                }))
            },
            frames
        };
    }




    const strip = (values, tones, tags) => ({
        values: values.slice(),
        tones: tones || {},
        tags: tags || {}
    });

    function rowStairs(opt) {
        const n = 6;
        const rolling = opt.rolling;
        const dp = [1, 1].concat(new Array(n - 1).fill(null));
        const frames = [];

        function push(i, status, arcs, done) {
            const tones = {};
            const tags = {};
            dp.forEach((v, k) => {
                if (v !== null) tones[k] = k <= 1 ? "base" : "filled";
            });
            if (i !== null) tones[i] = "current";
            const live = i === null ? 1 : i;
            if (rolling) {
                for (let k = 0; k < live - 1; k++) tones[k] = "faded";
                tags[live - 1] = [{
                    text: "prev2",
                    tone: "accent"
                }];
                tags[live] = [{
                    text: "prev1",
                    tone: "accent"
                }];
            }
            frames.push({
                status,
                done,
                result: String(dp[n]),
                view: {
                    strips: {
                        dp: strip(dp, tones, tags)
                    },
                    arcs
                },
                panel: [{
                        label: "RECURRENCE",
                        text: rolling ? "prev2, prev1 = prev1, prev1 + prev2" : "dp[i] = dp[i - 1] + dp[i - 2]"
                    },
                    rolling ? {
                        label: "VARIABLES",
                        chips: [{
                            text: `prev2 = ${dp[live - 1]}`,
                            tone: "accent"
                        }, {
                            text: `prev1 = ${dp[live]}`,
                            tone: "accent"
                        }],
                        note: "two numbers, not a row"
                    } : {
                        label: "BASE CASES",
                        text: "dp[0] = dp[1] = 1",
                        note: "one way to stand still, one way to climb 1"
                    },
                    answerRow(done, String(dp[n]), `ways(${n}) = ${dp[n]}`, `dp[${n}]`)
                ],
                data: Object.assign({
                    values: dp.slice(),
                    current: i,
                    arrows: arcData(arcs)
                }, rolling ? {
                    prev2: dp[live - 1],
                    prev1: dp[live]
                } : {})
            });
        }

        push(null, rolling ?
            "prev2 = dp[0] = 1, prev1 = dp[1] = 1: the base cases" :
            "dp[0] = dp[1] = 1: the base cases", [], false);
        for (let i = 2; i <= n; i++) {
            const a = dp[i - 1],
                b = dp[i - 2];
            dp[i] = a + b;
            const arcs = [{
                strip: "dp",
                from: i - 1,
                to: i,
                tone: "on"
            }, {
                strip: "dp",
                from: i - 2,
                to: i,
                tone: "on"
            }];
            push(i, rolling ?
                `prev1 + prev2 = ${a} + ${b} = ${dp[i]}; now prev2 = ${a}, prev1 = ${dp[i]}` :
                `dp[${i}] = dp[${i - 1}] + dp[${i - 2}] = ${a} + ${b} = ${dp[i]}`, arcs, i === n);
        }
        return {
            layout: "column",
            scene: {
                kind: "row",
                cell: 64,
                gap: 12,
                strips: [{
                    id: "dp",
                    type: "cells",
                    label: "ways",
                    count: n + 1,
                    arc: "above",
                    index: "step"
                }]
            },
            frames
        };
    }

    function rowRobber() {
        const h = [2, 7, 9, 3, 1];
        const dp = h.map(() => null);
        const frames = [];

        function push(i, status, arcs, drops, choice, done, robbed) {
            const tones = {};
            dp.forEach((v, k) => {
                if (v !== null) tones[k] = "filled";
            });
            if (i !== null) tones[i] = "current";
            const houseTones = {};
            if (i !== null) houseTones[i] = "current";
            (robbed || []).forEach((k) => {
                houseTones[k] = "win";
            });
            frames.push({
                status,
                done,
                result: String(dp[h.length - 1]),
                view: {
                    strips: {
                        house: strip(h, houseTones),
                        dp: strip(dp, tones)
                    },
                    arcs,
                    drops
                },
                panel: [{
                        label: "RECURRENCE",
                        text: "dp[i] = max(dp[i - 1], dp[i - 2] + house[i])"
                    },
                    {
                        label: "CHOICE",
                        chips: choice,
                        empty: "-"
                    },
                    answerRow(done, String(dp[h.length - 1]), robbed ? `houses ${robbed.map((k) => h[k]).join(" + ")}` : "", "dp[4]")
                ],
                data: {
                    houses: h.slice(),
                    values: dp.slice(),
                    current: i,
                    arrows: arcData(arcs),
                    robbed: robbed ? robbed.slice() : null
                }
            });
        }

        push(null, "Houses 2, 7, 9, 3, 1: two neighbors can't both be robbed", [], [], [], false);
        dp[0] = h[0];
        push(0, `dp[0] = ${h[0]}: one house, rob it`, [], [{
                from: "house",
                to: "dp",
                at: 0,
                label: "rob",
                tone: "win"
            }],
            [{
                text: `rob: ${h[0]}`,
                tone: "win"
            }], false);
        dp[1] = Math.max(dp[0], h[1]);
        push(1, `dp[1] = max(skip: dp[0] = ${dp[0]}, rob: ${h[1]}) = ${dp[1]}`,
            [{
                strip: "dp",
                from: 0,
                to: 1,
                label: "skip",
                tone: dp[0] >= h[1] ? "win" : "lose"
            }],
            [{
                from: "house",
                to: "dp",
                at: 1,
                label: "rob",
                tone: h[1] >= dp[0] ? "win" : "lose"
            }],
            [{
                text: `skip: ${dp[0]}`,
                tone: dp[0] >= h[1] ? "win" : "lose"
            }, {
                text: `rob: ${h[1]}`,
                tone: h[1] >= dp[0] ? "win" : "lose"
            }], false);
        for (let i = 2; i < h.length; i++) {
            const skip = dp[i - 1];
            const rob = dp[i - 2] + h[i];
            dp[i] = Math.max(skip, rob);
            const last = i === h.length - 1;
            let robbed = null;
            if (last) {
                robbed = [];
                for (let k = i; k >= 0;) {
                    if (k > 0 && dp[k] === dp[k - 1]) k -= 1;
                    else {
                        robbed.unshift(k);
                        k -= 2;
                    }
                }
            }
            push(i, `dp[${i}] = max(skip: dp[${i - 1}] = ${skip}, rob: dp[${i - 2}] + ${h[i]} = ${rob}) = ${dp[i]}`,
                [{
                        strip: "dp",
                        from: i - 1,
                        to: i,
                        label: "skip",
                        tone: skip >= rob ? "win" : "lose"
                    },
                    {
                        strip: "dp",
                        from: i - 2,
                        to: i,
                        label: "rob",
                        tone: rob >= skip ? "win" : "lose"
                    }
                ],
                [{
                    from: "house",
                    to: "dp",
                    at: i,
                    label: `+${h[i]}`,
                    tone: rob >= skip ? "win" : "lose"
                }],
                [{
                    text: `skip: ${skip}`,
                    tone: skip >= rob ? "win" : "lose"
                }, {
                    text: `rob: ${dp[i - 2]} + ${h[i]} = ${rob}`,
                    tone: rob >= skip ? "win" : "lose"
                }],
                last, robbed);
        }
        return {
            layout: "column",
            scene: {
                kind: "row",
                cell: 64,
                gap: 16,
                strips: [{
                        id: "house",
                        type: "items",
                        look: "house",
                        label: "house",
                        count: h.length
                    },
                    {
                        id: "dp",
                        type: "cells",
                        label: "best",
                        count: h.length,
                        arc: "below",
                        index: "i",
                        dropsAbove: true
                    }
                ]
            },
            frames
        };
    }

    function rowKadane() {
        const nums = [-2, 1, -3, 4, -1, 2, 1, -5, 4];
        const cur = nums.map(() => null);
        const frames = [];
        cur[0] = nums[0];
        let best = nums[0];
        let bestAt = 0;
        let start = 0;
        let bestRange = [0, 0];

        function push(i, status, arcs, drops, choice, done) {
            const tones = {};
            cur.forEach((v, k) => {
                if (v !== null) tones[k] = "filled";
            });
            tones[i] = "current";
            const xTones = {
                [i]: "current"
            };
            if (done)
                for (let k = bestRange[0]; k <= bestRange[1]; k++) xTones[k] = "win";
            frames.push({
                status,
                done,
                result: String(best),
                view: {
                    strips: {
                        x: strip(nums, xTones),
                        cur: strip(cur, tones)
                    },
                    arcs,
                    drops,
                    marks: [{
                        strip: "cur",
                        at: bestAt,
                        text: `best ${best}`
                    }]
                },
                panel: [{
                        label: "RECURRENCE",
                        text: "cur = max(x, cur + x); best = max(best, cur)"
                    },
                    {
                        label: "CHOICE",
                        chips: choice,
                        empty: "-"
                    },
                    {
                        label: "BEST SO FAR",
                        big: String(best),
                        note: done ? `subarray ${nums.slice(bestRange[0], bestRange[1] + 1).join(", ")}` : `ends at index ${bestAt}`
                    }
                ],
                data: {
                    nums: nums.slice(),
                    values: cur.slice(),
                    best,
                    bestAt,
                    current: i,
                    arrows: arcData(arcs)
                }
            });
        }

        push(0, `cur = best = nums[0] = ${nums[0]}`, [], [{
            from: "x",
            to: "cur",
            at: 0,
            label: "start",
            tone: "win"
        }], [{
            text: `start: ${nums[0]}`,
            tone: "win"
        }], false);
        for (let i = 1; i < nums.length; i++) {
            const x = nums[i];
            const ext = cur[i - 1] + x;
            cur[i] = Math.max(x, ext);
            if (x > ext) start = i;
            let tail;
            if (cur[i] > best) {
                best = cur[i];
                bestAt = i;
                bestRange = [start, i];
                tail = `; best = ${best}`;
            } else tail = `; best stays ${best}`;
            push(i, `cur[${i}] = max(fresh ${x}, extend ${plus(cur[i - 1], x)} = ${ext}) = ${cur[i]}${tail}`,
                [{
                    strip: "cur",
                    from: i - 1,
                    to: i,
                    label: "extend",
                    tone: ext >= x ? "win" : "lose"
                }],
                [{
                    from: "x",
                    to: "cur",
                    at: i,
                    label: "fresh",
                    tone: x >= ext ? "win" : "lose"
                }],
                [{
                    text: `fresh: ${x}`,
                    tone: x >= ext ? "win" : "lose"
                }, {
                    text: `extend: ${plus(cur[i - 1], x)} = ${ext}`,
                    tone: ext >= x ? "win" : "lose"
                }],
                i === nums.length - 1);
        }
        return {
            layout: "column",
            scene: {
                kind: "row",
                cell: 60,
                gap: 12,
                strips: [{
                        id: "x",
                        type: "items",
                        look: "input",
                        label: "nums",
                        count: nums.length
                    },
                    {
                        id: "cur",
                        type: "cells",
                        label: "best ending\nhere",
                        count: nums.length,
                        arc: "below",
                        index: "i",
                        dropsAbove: true
                    }
                ]
            },
            frames
        };
    }

    function rowCoins() {
        const coins = [1, 3, 4];
        const amount = 6;
        const dp = [0].concat(new Array(amount).fill(INF));
        const filled = [true].concat(new Array(amount).fill(false));
        const frames = [];

        function push(a, status, arcs, tried, done, used) {
            const tones = {};
            dp.forEach((v, k) => {
                tones[k] = k === 0 ? "base" : filled[k] ? "filled" : "pending";
            });
            if (a !== null) tones[a] = "current";
            frames.push({
                status,
                done,
                result: String(dp[amount]),
                view: {
                    strips: {
                        dp: strip(dp, tones)
                    },
                    arcs
                },
                panel: [{
                        label: "RECURRENCE",
                        text: "dp[a] = 1 + min(dp[a - c]) for c in 1, 3, 4"
                    },
                    {
                        label: "TRIED",
                        chips: tried,
                        empty: "dp[0] = 0, the rest ∞"
                    },
                    answerRow(done, String(dp[amount]), used ? `${amount} = ${used.join(" + ")}. Greedy takes 4 + 1 + 1: 3 coins` : "", `dp[${amount}]`)
                ],
                data: {
                    coins: coins.slice(),
                    values: dp.slice(),
                    current: a,
                    arrows: arcData(arcs),
                    coinsUsed: used || null
                }
            });
        }

        push(null, "dp[0] = 0: no coins make 0. Every other amount starts at ∞, not possible yet", [], [], false);
        for (let a = 1; a <= amount; a++) {
            const cands = coins.filter((c) => c <= a).map((c) => ({
                c,
                from: a - c,
                val: dp[a - c] + 1
            }));
            const best = Math.min(...cands.map((x) => x.val));
            dp[a] = best;
            filled[a] = true;
            const arcs = cands.map((x) => ({
                strip: "dp",
                from: x.from,
                to: a,
                label: `-${x.c}`,
                tone: x.val === best ? "win" : "lose"
            }));
            const tried = coins.map((c) => {
                const hit = cands.find((x) => x.c === c);
                return hit ? {
                    text: `-${c}: dp[${hit.from}] + 1 = ${show(hit.val)}`,
                    tone: hit.val === best ? "win" : "lose"
                } : {
                    text: `-${c}: too big`,
                    tone: "muted"
                };
            });
            const status = cands.length === 1 ?
                `dp[${a}] = dp[${cands[0].from}] + 1 = ${show(best)}` :
                `dp[${a}] = min(${cands.map((x) => `dp[${x.from}]`).join(", ")}) + 1 = ${show(best)}`;
            let used = null;
            if (a === amount) {
                used = [];
                for (let k = amount; k > 0;) {
                    const c = coins.find((cc) => cc <= k && dp[k - cc] + 1 === dp[k]);
                    used.push(c);
                    k -= c;
                }
            }
            push(a, status, arcs, tried, a === amount, used);
        }
        return {
            layout: "column",
            scene: {
                kind: "row",
                cell: 64,
                gap: 14,
                strips: [{
                    id: "dp",
                    type: "cells",
                    label: "fewest\ncoins",
                    count: amount + 1,
                    arc: "above",
                    index: "amount"
                }]
            },
            frames
        };
    }

    function rowPartition() {
        const nums = [1, 5, 11, 5];
        const target = nums.reduce((s, x) => s + x, 0) / 2;
        const reach = [true].concat(new Array(target).fill(false));
        const frames = [];

        function push(k, status, arcs, fresh, done) {
            const tones = {};
            reach.forEach((v, s) => {
                tones[s] = v ? "true" : "false";
            });
            fresh.forEach((s) => {
                tones[s] = "current";
            });
            const numTones = {};
            nums.forEach((_, j) => {
                numTones[j] = k === null || j > k ? "" : j === k ? "current" : "used";
            });
            frames.push({
                status,
                done,
                result: String(reach[target]),
                view: {
                    strips: {
                        nums: strip(nums, numTones),
                        reach: strip(reach, tones)
                    },
                    arcs,
                    sweep: k === null ? null : {
                        strip: "reach",
                        from: target,
                        to: nums[k],
                        label: `s = ${target} down to ${nums[k]}`
                    }
                },
                panel: [{
                        label: "RECURRENCE",
                        text: "reach[s] = reach[s] or reach[s - x], s from 11 down to x"
                    },
                    {
                        label: "REACHABLE",
                        chips: reach.map((v, s) => (v ? {
                            text: String(s),
                            tone: fresh.includes(s) ? "win" : s === target ? "accent" : ""
                        } : null)).filter(Boolean)
                    },
                    answerRow(done, String(reach[target]), "some subset makes 11: 1 + 5 + 5, or 11", `reach[${target}]`)
                ],
                data: {
                    nums: nums.slice(),
                    target,
                    values: reach.slice(),
                    applying: k === null ? null : nums[k],
                    fresh: fresh.slice(),
                    arrows: arcData(arcs)
                }
            });
        }

        push(null, `reach[0] = true: the empty subset makes 0. The total is 22, so the target is ${target}`, [], [], false);
        nums.forEach((x, k) => {
            const fresh = [];
            for (let s = target; s >= x; s--) {
                if (!reach[s] && reach[s - x]) fresh.push(s);
                reach[s] = reach[s] || reach[s - x];
            }
            fresh.reverse();
            const arcs = fresh.map((s) => ({
                strip: "reach",
                from: s - x,
                to: s,
                label: `+${x}`,
                tone: "win"
            }));
            const last = k === nums.length - 1;
            const status = `x = ${x}: s from ${target} down to ${x}, reach[s] = reach[s] or reach[s - ${x}]: ${fresh.length ? `new ${fresh.join(", ")}` : "nothing new"}` +
                (last ? `. reach[${target}] is ${reach[target]}` : "");
            push(k, status, arcs, fresh, last);
        });
        return {
            layout: "column",
            scene: {
                kind: "row",
                cell: 54,
                gap: 8,
                strips: [{
                        id: "nums",
                        type: "chips",
                        label: "nums",
                        count: nums.length
                    },
                    {
                        id: "reach",
                        type: "cells",
                        bool: true,
                        label: "reach",
                        count: target + 1,
                        arc: "above",
                        index: "sum s",
                        sweep: true
                    }
                ]
            },
            frames
        };
    }


    function directionSweep(order) {
        const reach = [true, false, false, false, false];
        const sums = order === "up" ? [2, 3, 4] : [4, 3, 2];
        const setBy = {};
        return sums.map((s, k) => {
            const src = s - 2;
            const before = reach[s];
            const srcValue = reach[src];
            const fresh = setBy[src] !== undefined;
            reach[s] = reach[s] || reach[src];
            const became = reach[s] && !before;
            if (became) setBy[s] = k;
            return {
                s,
                src,
                srcValue,
                became,
                fresh,
                twice: became && fresh,
                reach: reach.slice()
            };
        });
    }

    function rowDirection(opt) {
        const split = opt.split;
        const orders = split ? ["up", "down"] : [opt.order];
        const runs = {};
        orders.forEach((o) => {
            runs[o] = directionSweep(o);
        });
        const initial = [true, false, false, false, false];
        const frames = [];
        const label = (o) => (o === "up" ? "loop up" : "loop down");
        const sums = (o) => (o === "up" ? "s = 2, 3, 4" : "s = 4, 3, 2");

        function line(o, st) {
            if (o === "up") {
                if (st.twice) return `s = 4: reach[4] = reach[4] or reach[2], and this 2 just set reach[2]: true, 2 used twice`;
                return `s = ${st.s}: reach[${st.s}] = reach[${st.s}] or reach[${st.src}] = ${st.reach[st.s]}`;
            }
            if (st.s === 4) return "s = 4: reach[4] = reach[4] or reach[2], read before this 2 changes it: false";
            return `s = ${st.s}: reach[${st.s}] = reach[${st.s}] or reach[${st.src}] = ${st.reach[st.s]}${st.s === 2 ? ". reach[4] stays false" : ""}`;
        }
        const short = (o, st) => `${o}: reach[${st.s}] = ${st.reach[st.s]}${st.twice ? " (2 used twice)" : ""}`;

        function push(k) {
            const view = {
                strips: {},
                arcs: [],
                sweeps: []
            };
            const data = {
                number: 2,
                target: 4
            };
            orders.forEach((o) => {
                const id = split ? o : "reach";
                const st = k === null ? null : runs[o][k];
                const values = st ? st.reach : initial;
                const tones = {};
                values.forEach((v, s) => {
                    tones[s] = v ? "true" : "false";
                });
                const tags = {};
                if (st) {
                    tones[st.s] = "current";
                    view.arcs.push({
                        strip: id,
                        from: st.src,
                        to: st.s,
                        label: "+2",
                        tone: st.became ? "win" : st.reach[st.s] ? "on" : "lose"
                    });
                    if (st.twice) {
                        tags[st.s] = [{
                            text: "2 used twice",
                            tone: "warn"
                        }];
                        tags[st.src] = [{
                            text: "just set",
                            tone: "accent"
                        }];
                    } else if (o === "down" && st.s === 4) {
                        tags[st.src] = [{
                            text: "not yet set",
                            tone: "muted"
                        }];
                    }
                }
                view.strips[id] = strip(values, tones, tags);
                view.sweeps.push({
                    strip: id,
                    from: o === "up" ? 2 : 4,
                    to: o === "up" ? 4 : 2,
                    label: label(o)
                });
                if (split) data[o] = values.slice();
                else data.values = values.slice();
                if (!split) data.order = o;
            });
            const done = k === 2;
            const result = split ? `up: ${runs.up[2].reach[4]}, down: ${runs.down[2].reach[4]}` : String(runs[orders[0]][2].reach[4]);
            let status;
            if (k === null) status = split ? "One number, 2, and target 4. reach[0] = true. Up: s = 2, 3, 4. Down: s = 4, 3, 2" : `One number, 2, and target 4. reach[0] = true. Loop ${orders[0]}: ${sums(orders[0])}`;
            else status = split ? orders.map((o) => short(o, runs[o][k])).join("  |  ") : line(orders[0], runs[orders[0]][k]);
            data.arrows = arcData(view.arcs);
            data.twice = orders.some((o) => k !== null && runs[o].slice(0, k + 1).some((st) => st.twice));
            frames.push({
                status,
                done,
                result,
                view,
                panel: [{
                        label: "RECURRENCE",
                        text: `reach[s] = reach[s] or reach[s - 2], ${split ? "both orders" : sums(orders[0])}`
                    },
                    split ? {
                        label: "reach[4]",
                        big: done ? `${runs.up[2].reach[4]} / ${runs.down[2].reach[4]}` : "?",
                        note: done ? "up counts the 2 twice; down uses it once" : "up / down",
                        muted: !done
                    } : {
                        label: "reach[4]",
                        big: done ? String(runs[orders[0]][2].reach[4]) : "?",
                        note: done ? (orders[0] === "up" ? "the 2 was used twice: wrong for each-item-once" : "each number used at most once") : "",
                        muted: !done
                    }
                ],
                data
            });
        }

        push(null);
        [0, 1, 2].forEach(push);
        return {
            layout: "column",
            scene: {
                kind: "row",
                cell: 64,
                gap: 14,
                strips: orders.map((o) => ({
                    id: split ? o : "reach",
                    type: "cells",
                    bool: true,
                    label: label(o),
                    count: 5,
                    arc: "above",
                    index: "sum s",
                    sweep: true
                }))
            },
            frames
        };
    }


    function listWays(nums, target, ordered) {
        const out = [];
        (function walk(left, seq) {
            if (left === 0) {
                out.push(seq.slice());
                return;
            }
            nums.forEach((x) => {
                if (x > left) return;
                if (!ordered && seq.length && x < seq[seq.length - 1]) return;
                seq.push(x);
                walk(left - x, seq);
                seq.pop();
            });
        })(target, []);


        const last = (s) => s[s.length - 1];
        out.sort((a, b) => (last(a) - last(b)) || (a.join() < b.join() ? -1 : 1));
        return out.map((s) => s.join("+"));
    }

    function countUpdates(loop, nums, target) {
        const list = [];
        if (loop === "items") nums.forEach((x) => {
            for (let t = x; t <= target; t++) list.push({
                x,
                t
            });
        });
        else
            for (let t = 1; t <= target; t++) nums.forEach((x) => {
                if (x <= t) list.push({
                    x,
                    t
                });
            });
        const dp = [1].concat(new Array(target).fill(0));
        return list.map((u) => {
            const old = dp[u.t];
            const add = dp[u.t - u.x];
            dp[u.t] += add;
            return Object.assign({
                old,
                add,
                value: dp[u.t],
                dp: dp.slice(),
                group: loop === "items" ? u.x : u.t
            }, u);
        });
    }

    function rowCount(opt) {
        const nums = [1, 2, 3];
        const target = 4;
        const split = opt.split;
        const loops = split ? ["items", "target"] : [opt.loop];
        const runs = {};
        loops.forEach((l) => {
            runs[l] = countUpdates(l, nums, target);
        });
        const ways = {
            items: listWays(nums, target, false),
            target: listWays(nums, target, true)
        };
        const total = runs[loops[0]].length;
        const initial = [1].concat(new Array(target).fill(0));
        const frames = [];
        const loopText = {
            items: "for x in nums: for t in x..4: dp[t] += dp[t - x]",
            target: "for t in 1..4: for x in nums: dp[t] += dp[t - x]"
        };
        const name = {
            items: "items\noutside",
            target: "target\noutside"
        };

        function push(k) {
            const done = k === total - 1;
            const view = {
                strips: {},
                arcs: []
            };
            const data = {
                nums: nums.slice(),
                target
            };
            const parts = [];
            loops.forEach((l) => {
                const id = split ? l : "dp";
                const u = k === null ? null : runs[l][k];
                const values = u ? u.dp : initial;
                const tones = {};
                values.forEach((v, t) => {
                    tones[t] = t === 0 ? "base" : v ? "filled" : "pending";
                });
                if (u) {
                    tones[u.t] = "current";
                    runs[l].slice(0, k + 1).forEach((w, j) => {
                        if (w.group === u.group) view.arcs.push({
                            strip: id,
                            from: w.t - w.x,
                            to: w.t,
                            label: `+${w.x}`,
                            tone: j === k ? "win" : "muted"
                        });
                    });
                    parts.push(split ?
                        `${l}: dp[${u.t}] += dp[${u.t - u.x}] = ${u.value}` :
                        (l === "items" ? `x = ${u.x}, t = ${u.t}` : `t = ${u.t}, x = ${u.x}`) + `: dp[${u.t}] += dp[${u.t - u.x}]: ${u.old} + ${u.add} = ${u.value}`);
                }
                view.strips[id] = strip(values, tones);
                if (split) data[l] = values.slice();
                else {
                    data.values = values.slice();
                    data.loop = l;
                }
                if (u) data[split ? `${l}Update` : "update"] = {
                    x: u.x,
                    t: u.t
                };
            });
            data.updates = k === null ? 0 : k + 1;
            data.arrows = arcData(view.arcs);
            if (done) data.ways = split ? {
                items: ways.items.slice(),
                target: ways.target.slice()
            } : ways[loops[0]].slice();
            const value = (l) => runs[l][total - 1].value;
            let status;
            if (k === null) status = "dp[0] = 1: the empty way, the one way to make 0. Numbers 1, 2, 3 and target 4";
            else status = parts.join("  |  ") + (done ? (split ? "" : `. ${value(loops[0])} ways`) : "");
            const waysRow = (l, label) => ({
                label,
                chips: done ? ways[l].map((w) => ({
                    text: w,
                    tone: ""
                })) : [],
                text: done ? null : loopText[l],
                note: done ? `${ways[l].length} ${l === "items" ? "combinations" : "orderings"}` : ""
            });
            frames.push({
                status,
                done,
                result: split ? `items: ${value("items")}, target: ${value("target")}` : String(value(loops[0])),
                view,
                data,
                panel: split ? [waysRow("items", "ITEMS OUTSIDE"), waysRow("target", "TARGET OUTSIDE")] : [{
                        label: "LOOP",
                        text: loopText[loops[0]]
                    },
                    {
                        label: "WAYS",
                        chips: done ? ways[loops[0]].map((w) => ({
                            text: w,
                            tone: ""
                        })) : [],
                        empty: "listed when the row is full"
                    },
                    answerRow(done, String(value(loops[0])), loops[0] === "items" ? "combinations: order ignored" : "orderings: 1+3 and 3+1 both count", "dp[4]")
                ]
            });
        }

        push(null);
        for (let k = 0; k < total; k++) push(k);
        return {
            layout: "column",
            scene: {
                kind: "row",
                cell: 64,
                gap: 14,
                strips: loops.map((l) => ({
                    id: split ? l : "dp",
                    type: "cells",
                    label: split ? name[l] : "ways",
                    count: target + 1,
                    arc: "above",
                    index: "target t",
                    sub: {
                        0: "the empty way"
                    }
                }))
            },
            frames
        };
    }



    const emptyGrid = (rows, cols) => Array.from({
        length: rows
    }, () => new Array(cols).fill(null));
    const gridCopy = (g) => g.map((row) => row.slice());

    function tableFrame(grid, o) {
        return {
            status: o.status,
            done: Boolean(o.done),
            result: o.result,
            view: {
                grid: gridCopy(grid),
                tones: o.tones || {},
                arrows: o.arrows || [],
                flags: o.flags || {}
            },
            panel: o.panel,
            data: Object.assign({
                values: gridCopy(grid),
                current: o.current || null,
                arrows: tableArrowData(o.arrows || [])
            }, o.data || {})
        };
    }


    function filledTones(grid, extra) {
        const tones = {};
        grid.forEach((row, r) => row.forEach((v, c) => {
            if (v !== null) tones[key(r, c)] = "filled";
        }));
        return Object.assign(tones, extra || {});
    }

    function tablePaths(withBlocks) {
        const R = 3,
            C = 7;
        const blocks = withBlocks ? [
            [0, 3],
            [1, 1]
        ] : [];
        const blocked = (r, c) => blocks.some(([a, b]) => a === r && b === c);
        const dp = emptyGrid(R, C);
        const frames = [];
        const flags = {};
        const recurrence = withBlocks ? "dp[i][j] = dp[i - 1][j] + dp[i][j - 1], and 0 on a block" : "dp[i][j] = dp[i - 1][j] + dp[i][j - 1]";
        const panel = (cell, done) => [{
                label: "RECURRENCE",
                text: recurrence
            },
            {
                label: "CELL",
                chips: cell,
                empty: "-"
            },
            answerRow(done, String(dp[R - 1][C - 1]), `dp[${R - 1}][${C - 1}]: ${dp[R - 1][C - 1]} paths`, `dp[${R - 1}][${C - 1}]`)
        ];
        const data = () => ({
            blocks: blocks.map((b) => b.slice()),
            flags: Object.keys(flags)
        });

        frames.push(tableFrame(dp, {
            status: withBlocks ? "3 x 7 grid with blocks at (0, 3) and (1, 1). A block holds 0: no path ends there" : "3 x 7 grid. A robot moves only right or down: dp[i][j] = top + left",
            panel: panel([], false),
            data: data(),
            result: ""
        }));

        const top = {};
        for (let c = 0; c < C; c++) {
            dp[0][c] = blocked(0, c) ? 0 : c === 0 ? 1 : dp[0][c - 1];
            top[key(0, c)] = "current";
            if (withBlocks && dp[0][c] === 0 && !blocked(0, c)) flags[key(0, c)] = "not 1";
        }
        frames.push(tableFrame(dp, {
            status: withBlocks ? "Top row: 1, 1, 1, then the block holds 0, and every cell after it stays 0, not 1" : "Top row: one path to each cell, straight right: 1",
            tones: filledTones(dp, top),
            flags: Object.assign({}, flags),
            panel: panel([{
                text: withBlocks ? "1 1 1 0 0 0 0" : "all 1",
                tone: "accent"
            }], false),
            data: data(),
            result: ""
        }));

        const left = {};
        for (let r = 1; r < R; r++) {
            dp[r][0] = blocked(r, 0) ? 0 : dp[r - 1][0];
            left[key(r, 0)] = "current";
        }
        frames.push(tableFrame(dp, {
            status: withBlocks ? "Left column: no block below the start, so 1, 1" : "Left column: one path to each cell, straight down: 1",
            tones: filledTones(dp, left),
            flags: Object.assign({}, flags),
            panel: panel([{
                text: "1 1",
                tone: "accent"
            }], false),
            data: data(),
            result: ""
        }));

        for (let r = 1; r < R; r++) {
            for (let c = 1; c < C; c++) {
                const done = r === R - 1 && c === C - 1;
                let status, arrows = [],
                    cell;
                if (blocked(r, c)) {
                    dp[r][c] = 0;
                    status = `dp[${r}][${c}] = 0: blocked, no path ends here`;
                    cell = [{
                        text: "blocked: 0",
                        tone: "warn"
                    }];
                } else {
                    const t = dp[r - 1][c],
                        l = dp[r][c - 1];
                    dp[r][c] = t + l;
                    status = `dp[${r}][${c}] = top + left = ${t} + ${l} = ${dp[r][c]}`;
                    arrows = [{
                        from: [r - 1, c],
                        to: [r, c],
                        tone: "on"
                    }, {
                        from: [r, c - 1],
                        to: [r, c],
                        tone: "on"
                    }];
                    cell = [{
                        text: `top ${t}`,
                        tone: "win"
                    }, {
                        text: `left ${l}`,
                        tone: "win"
                    }, {
                        text: `= ${dp[r][c]}`,
                        tone: "accent"
                    }];
                }
                frames.push(tableFrame(dp, {
                    status,
                    arrows,
                    current: [r, c],
                    done,
                    tones: filledTones(dp, {
                        [key(r, c)]: "current"
                    }),
                    flags: Object.assign({}, flags),
                    panel: panel(cell, done),
                    data: data(),
                    result: String(dp[R - 1][C - 1])
                }));
            }
        }
        return {
            layout: "column",
            scene: {
                kind: "table",
                rows: R,
                cols: C,
                labelled: false,
                rowHead: range(0, R - 1).map((i) => ({
                    text: String(i)
                })),
                colHead: range(0, C - 1).map((j) => ({
                    text: String(j)
                })),
                blocks: blocks.map((b) => b.slice())
            },
            frames
        };
    }

    function tableMinPath() {
        const cost = [
            [1, 3, 1],
            [1, 5, 1],
            [4, 2, 1]
        ];
        const R = 3,
            C = 3;
        const dp = emptyGrid(R, C);
        const frames = [];
        const panel = (cell, done, note) => [{
                label: "RECURRENCE",
                text: "dp[i][j] = cost[i][j] + min(dp[i - 1][j], dp[i][j - 1])"
            },
            {
                label: "CELL",
                chips: cell,
                empty: "-"
            },
            answerRow(done, String(dp[R - 1][C - 1]), note || "", "dp[2][2]")
        ];
        frames.push(tableFrame(dp, {
            status: "Each cell has a cost (small number). dp[i][j] = cheapest path sum to reach it",
            panel: panel([], false),
            data: {
                costs: cost.map((r) => r.slice())
            },
            result: ""
        }));
        for (let r = 0; r < R; r++) {
            for (let c = 0; c < C; c++) {
                const k = cost[r][c];
                let status, arrows = [],
                    cell;
                if (r === 0 && c === 0) {
                    dp[r][c] = k;
                    status = `dp[0][0] = ${k}: the start pays its own cost`;
                    cell = [{
                        text: `cost ${k}`,
                        tone: "accent"
                    }];
                } else if (r === 0 || c === 0) {
                    const from = r === 0 ? [r, c - 1] : [r - 1, c];
                    const prev = dp[from[0]][from[1]];
                    dp[r][c] = k + prev;
                    status = `dp[${r}][${c}] = ${k} + ${r === 0 ? "left" : "top"} ${prev} = ${dp[r][c]}`;
                    arrows = [{
                        from,
                        to: [r, c],
                        tone: "win"
                    }];
                    cell = [{
                        text: `${r === 0 ? "left" : "top"} ${prev}`,
                        tone: "win"
                    }, {
                        text: `+ cost ${k}`,
                        tone: "accent"
                    }];
                } else {
                    const t = dp[r - 1][c],
                        l = dp[r][c - 1];
                    const m = Math.min(t, l);
                    dp[r][c] = k + m;
                    status = `dp[${r}][${c}] = ${k} + min(top ${t}, left ${l}) = ${dp[r][c]}`;
                    arrows = [{
                        from: [r - 1, c],
                        to: [r, c],
                        tone: t === m ? "win" : "lose"
                    }, {
                        from: [r, c - 1],
                        to: [r, c],
                        tone: l === m ? "win" : "lose"
                    }];
                    cell = [{
                        text: `top ${t}`,
                        tone: t === m ? "win" : "lose"
                    }, {
                        text: `left ${l}`,
                        tone: l === m ? "win" : "lose"
                    }, {
                        text: `+ cost ${k}`,
                        tone: "accent"
                    }];
                }
                const done = r === R - 1 && c === C - 1;
                const tones = filledTones(dp, {
                    [key(r, c)]: "current"
                });
                let note = "",
                    path = null;
                if (done) {
                    path = [
                        [R - 1, C - 1]
                    ];
                    for (let i = R - 1, j = C - 1; i > 0 || j > 0;) {
                        if (i > 0 && (j === 0 || dp[i - 1][j] <= dp[i][j - 1])) i -= 1;
                        else j -= 1;
                        path.unshift([i, j]);
                    }
                    path.forEach(([i, j]) => {
                        if (i !== r || j !== c) tones[key(i, j)] = "path";
                    });
                    note = `path ${path.map(([i, j]) => cost[i][j]).join(" + ")} = ${dp[R - 1][C - 1]}`;
                }
                frames.push(tableFrame(dp, {
                    status,
                    arrows,
                    current: [r, c],
                    done,
                    tones,
                    panel: panel(cell, done, note),
                    data: {
                        costs: cost.map((row) => row.slice()),
                        path
                    },
                    result: String(dp[R - 1][C - 1])
                }));
            }
        }
        return {
            layout: "side",
            scene: {
                kind: "table",
                rows: R,
                cols: C,
                labelled: false,
                costs: cost.map((r) => r.slice()),
                rowHead: range(0, R - 1).map((i) => ({
                    text: String(i)
                })),
                colHead: range(0, C - 1).map((j) => ({
                    text: String(j)
                }))
            },
            frames
        };
    }


    const stringHead = (s) => [{
        text: "empty",
        sub: "prefix",
        empty: true
    }].concat(s.split("").map((ch, i) => ({
        text: ch,
        sub: String(i + 1)
    })));

    function tableLcs() {
        const a = "abcde",
            b = "ace";
        const R = a.length + 1,
            C = b.length + 1;
        const dp = emptyGrid(R, C);
        const frames = [];
        const panel = (cell, done) => [{
                label: "RECURRENCE",
                text: "match: dp[i - 1][j - 1] + 1, else max(dp[i - 1][j], dp[i][j - 1])"
            },
            {
                label: "CELL",
                chips: cell,
                empty: "-"
            },
            answerRow(done, String(dp[R - 1][C - 1]), done ? `common subsequence "${lcsString()}"` : "", `dp[${R - 1}][${C - 1}]`)
        ];

        function lcsString() {
            let i = R - 1,
                j = C - 1,
                out = "";
            while (i > 0 && j > 0) {
                if (a[i - 1] === b[j - 1]) {
                    out = a[i - 1] + out;
                    i--;
                    j--;
                } else if (dp[i - 1][j] >= dp[i][j - 1]) i--;
                else j--;
            }
            return out;
        }
        frames.push(tableFrame(dp, {
            status: `dp[i][j] = LCS of the first i letters of "${a}" and the first j of "${b}"`,
            panel: panel([], false),
            result: ""
        }));
        const border = {};
        for (let i = 0; i < R; i++) {
            dp[i][0] = 0;
            border[key(i, 0)] = "current";
        }
        for (let j = 0; j < C; j++) {
            dp[0][j] = 0;
            border[key(0, j)] = "current";
        }
        frames.push(tableFrame(dp, {
            status: "Row 0 and column 0: an empty prefix shares nothing, so 0",
            tones: filledTones(dp, border),
            panel: panel([{
                text: "empty prefix: 0",
                tone: "accent"
            }], false),
            result: ""
        }));
        for (let i = 1; i < R; i++) {
            for (let j = 1; j < C; j++) {
                let status, arrows, cell;
                if (a[i - 1] === b[j - 1]) {
                    const d = dp[i - 1][j - 1];
                    dp[i][j] = d + 1;
                    status = `'${a[i - 1]}' = '${b[j - 1]}': dp[${i}][${j}] = diagonal + 1 = ${d} + 1 = ${dp[i][j]}`;
                    arrows = [{
                        from: [i - 1, j - 1],
                        to: [i, j],
                        label: "+1",
                        tone: "win"
                    }];
                    cell = [{
                        text: `match '${a[i - 1]}'`,
                        tone: "accent"
                    }, {
                        text: `diagonal ${d} + 1`,
                        tone: "win"
                    }];
                } else {
                    const u = dp[i - 1][j],
                        l = dp[i][j - 1];
                    dp[i][j] = Math.max(u, l);
                    status = `'${a[i - 1]}' != '${b[j - 1]}': dp[${i}][${j}] = max(up ${u}, left ${l}) = ${dp[i][j]}`;
                    arrows = [{
                        from: [i - 1, j],
                        to: [i, j],
                        tone: u === dp[i][j] ? "win" : "lose"
                    }, {
                        from: [i, j - 1],
                        to: [i, j],
                        tone: l === dp[i][j] ? "win" : "lose"
                    }];
                    cell = [{
                        text: `'${a[i - 1]}' != '${b[j - 1]}'`,
                        tone: "muted"
                    }, {
                        text: `up ${u}`,
                        tone: u === dp[i][j] ? "win" : "lose"
                    }, {
                        text: `left ${l}`,
                        tone: l === dp[i][j] ? "win" : "lose"
                    }];
                }
                const done = i === R - 1 && j === C - 1;
                frames.push(tableFrame(dp, {
                    status,
                    arrows,
                    current: [i, j],
                    done,
                    tones: filledTones(dp, {
                        [key(i, j)]: "current"
                    }),
                    panel: panel(cell, done),
                    data: done ? {
                        lcs: lcsString()
                    } : {},
                    result: String(dp[R - 1][C - 1])
                }));
            }
        }
        return {
            layout: "side",
            scene: {
                kind: "table",
                rows: R,
                cols: C,
                labelled: true,
                rowHead: stringHead(a),
                colHead: stringHead(b),
                rowWord: a,
                colWord: b
            },
            frames
        };
    }

    function tableEdit(opt) {
        const a = "horse",
            b = "ros";
        const R = a.length + 1,
            C = b.length + 1;
        const trace = opt.trace;
        const dp = emptyGrid(R, C);
        const frames = [];
        let edits = [];
        const editsRow = () => ({
            label: "EDITS",
            chips: edits.map((e) => ({
                text: e.text,
                tone: e.op === "keep" ? "muted" : "accent"
            })),
            empty: "walk back from the answer cell"
        });
        const panel = (cell, done, note) => [{
                label: "RECURRENCE",
                text: "match: dp[i - 1][j - 1], else 1 + min(replace, delete, insert)"
            },
            {
                label: "CELL",
                chips: cell,
                empty: "-"
            },
            answerRow(done, String(dp[R - 1][C - 1]), note || (done ? `${a} → ${b} in ${dp[R - 1][C - 1]} edits` : ""), `dp[${R - 1}][${C - 1}]`)
        ].concat(trace ? [editsRow()] : []);
        const result = () => String(dp[R - 1][C - 1]);

        frames.push(tableFrame(dp, {
            status: `dp[i][j] = fewest edits to turn the first i letters of "${a}" into the first j of "${b}"`,
            panel: panel([], false),
            result: ""
        }));
        const border = {};
        for (let i = 0; i < R; i++) {
            dp[i][0] = i;
            border[key(i, 0)] = "current";
        }
        for (let j = 0; j < C; j++) {
            dp[0][j] = j;
            border[key(0, j)] = "current";
        }
        frames.push(tableFrame(dp, {
            status: "Borders: i letters into nothing takes i deletes, nothing into j letters takes j inserts",
            tones: filledTones(dp, border),
            panel: panel([{
                text: "dp[i][0] = i",
                tone: "accent"
            }, {
                text: "dp[0][j] = j",
                tone: "accent"
            }], false),
            result: ""
        }));
        for (let i = 1; i < R; i++) {
            for (let j = 1; j < C; j++) {
                let status, arrows, cell;
                const d = dp[i - 1][j - 1],
                    u = dp[i - 1][j],
                    l = dp[i][j - 1];
                if (a[i - 1] === b[j - 1]) {
                    dp[i][j] = d;
                    status = `'${a[i - 1]}' = '${b[j - 1]}': free, dp[${i}][${j}] = diagonal = ${d}`;
                    arrows = [{
                        from: [i - 1, j - 1],
                        to: [i, j],
                        label: "free",
                        tone: "win"
                    }];
                    cell = [{
                        text: `match '${a[i - 1]}'`,
                        tone: "accent"
                    }, {
                        text: `diagonal ${d}, free`,
                        tone: "win"
                    }];
                } else {
                    const m = Math.min(d, u, l);
                    dp[i][j] = 1 + m;
                    status = `'${a[i - 1]}' != '${b[j - 1]}': dp[${i}][${j}] = 1 + min(replace ${d}, delete ${u}, insert ${l}) = ${dp[i][j]}`;
                    arrows = [{
                            from: [i - 1, j - 1],
                            to: [i, j],
                            label: "replace",
                            tone: d === m ? "win" : "lose"
                        },
                        {
                            from: [i - 1, j],
                            to: [i, j],
                            label: "delete",
                            tone: u === m ? "win" : "lose"
                        },
                        {
                            from: [i, j - 1],
                            to: [i, j],
                            label: "insert",
                            tone: l === m ? "win" : "lose"
                        }
                    ];
                    cell = [{
                            text: `replace ${d}`,
                            tone: d === m ? "win" : "lose"
                        },
                        {
                            text: `delete ${u}`,
                            tone: u === m ? "win" : "lose"
                        },
                        {
                            text: `insert ${l}`,
                            tone: l === m ? "win" : "lose"
                        }
                    ];
                }
                const done = !trace && i === R - 1 && j === C - 1;
                frames.push(tableFrame(dp, {
                    status,
                    arrows,
                    current: [i, j],
                    done,
                    tones: filledTones(dp, {
                        [key(i, j)]: "current"
                    }),
                    panel: panel(cell, i === R - 1 && j === C - 1),
                    result: result()
                }));
            }
        }

        if (trace) {


            const moves = [];
            let i = R - 1,
                j = C - 1;
            while (i > 0 || j > 0) {
                let move;
                if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) move = {
                    op: "keep",
                    to: [i - 1, j - 1],
                    text: `keep ${a[i - 1]}`,
                    how: `'${a[i - 1]}' = '${b[j - 1]}', diagonal for free`
                };
                else if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + 1) move = {
                    op: "replace",
                    to: [i - 1, j - 1],
                    text: `replace ${a[i - 1]} → ${b[j - 1]}`,
                    how: `1 + diagonal ${dp[i - 1][j - 1]}`
                };
                else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) move = {
                    op: "delete",
                    to: [i - 1, j],
                    text: `delete ${a[i - 1]}`,
                    how: `1 + up ${dp[i - 1][j]}`
                };
                else move = {
                    op: "insert",
                    to: [i, j - 1],
                    text: `insert ${b[j - 1]}`,
                    how: `1 + left ${dp[i][j - 1]}`
                };
                move.from = [i, j];
                moves.push(move);
                [i, j] = move.to;
            }
            const pathCells = [
                [R - 1, C - 1]
            ];
            const traceTones = (current) => {
                const tones = filledTones(dp);
                pathCells.forEach(([r, c]) => {
                    tones[key(r, c)] = "path";
                });
                if (current) tones[key(current[0], current[1])] = "current";
                return tones;
            };
            const pathArrows = (upto) => moves.slice(0, upto).map((m) => ({
                from: m.to.slice(),
                to: m.from.slice(),
                label: m.op,
                tone: "path"
            }));
            const traceData = (upto) => ({
                path: pathCells.map((p) => p.slice()),
                edits: edits.map((e) => e.text),
                ops: edits.map((e) => e.op),
                walked: moves.slice(0, upto).map((m) => m.text)
            });
            edits = [];
            frames.push(tableFrame(dp, {
                status: `Walk back from dp[${R - 1}][${C - 1}] = ${dp[R - 1][C - 1]}: which neighbor produced it?`,
                tones: traceTones([R - 1, C - 1]),
                current: [R - 1, C - 1],
                panel: panel([{
                    text: `start at dp[${R - 1}][${C - 1}]`,
                    tone: "accent"
                }], true),
                data: traceData(0),
                result: result()
            }));
            moves.forEach((m, k) => {
                pathCells.push(m.to.slice());
                edits.unshift({
                    op: m.op,
                    text: m.text
                });
                frames.push(tableFrame(dp, {
                    status: m.op === "keep" ?
                        `dp[${m.from[0]}][${m.from[1]}] = ${dp[m.from[0]][m.from[1]]}: ${m.how}, so ${m.text}` : `dp[${m.from[0]}][${m.from[1]}] = ${dp[m.from[0]][m.from[1]]} = ${m.how}, so ${m.text}`,
                    tones: traceTones(m.to),
                    current: m.to.slice(),
                    arrows: pathArrows(k + 1),
                    panel: panel([{
                        text: m.op,
                        tone: m.op === "keep" ? "muted" : "accent"
                    }, {
                        text: m.text,
                        tone: "win"
                    }], true),
                    data: traceData(k + 1),
                    result: result()
                }));
            });
            const changes = edits.filter((e) => e.op !== "keep").length;
            frames.push(tableFrame(dp, {
                status: `${changes} edits, in order: ${edits.map((e) => e.text).join(", ")}`,
                tones: traceTones(null),
                arrows: pathArrows(moves.length),
                done: true,
                panel: panel([{
                    text: `${changes} edits`,
                    tone: "accent"
                }], true, `${a} → ${b} in ${changes} edits`),
                data: traceData(moves.length),
                result: result()
            }));
        }
        return {
            layout: "side",
            scene: {
                kind: "table",
                rows: R,
                cols: C,
                labelled: true,
                rowHead: stringHead(a),
                colHead: stringHead(b),
                rowWord: a,
                colWord: b
            },
            frames
        };
    }



    const BUILDERS = {
        tree: {
            stairs: buildTree
        },
        row: {
            stairs: rowStairs,
            robber: rowRobber,
            kadane: rowKadane,
            coins: rowCoins,
            partition: rowPartition,
            direction: rowDirection,
            count: rowCount
        },
        table: {
            paths: () => tablePaths(false),
            obstacles: () => tablePaths(true),
            minpath: tableMinPath,
            lcs: tableLcs,
            edit: tableEdit
        }
    };

    function build(mode, preset, rawOptions) {
        const where = resolve(mode, preset);
        const options = normalize(where.mode, where.preset, rawOptions);
        const info = CATALOG[where.mode][where.preset];
        const run = BUILDERS[where.mode][where.preset](options);
        run.scene.mode = where.mode;
        return Object.assign({
            mode: where.mode,
            preset: where.preset,
            options,
            title: info.title,
            problem: info.problem
        }, run);
    }

    const api = {
        CATALOG,
        MODES,
        build,
        normalize,
        resolve,
        fib,
        show
    };
    if (typeof window !== "undefined") window.DPFrames = api;
    if (typeof module !== "undefined" && module.exports) module.exports = api;
})();