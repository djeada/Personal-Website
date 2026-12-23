(function() {
    "use strict";

    const Inputs = typeof require === "function" && typeof module !== "undefined" ? require("./inputs.js") : window.DPInputs;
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
            },
            lis: {
                title: "Longest Increasing Subsequence",
                problem: "LeetCode 300"
            },
            wordbreak: {
                title: "Word Break",
                problem: "LeetCode 139"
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
            },
            knapsack: {
                title: "0/1 Knapsack",
                problem: "Classic problem"
            },
            lps: {
                title: "Longest Palindromic Subsequence",
                problem: "LeetCode 516"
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
                code: o.code || ["start"],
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
                code: [node.read ? "read" : node.arg <= 1 ? "base" : "call"].concat(parents.length ? ["back"] : []),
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

    function rowStairs(opt, input) {
        const n = input.n;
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
                code: i === null ? ["init"] : ["fill"].concat(done ? ["done"] : []),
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

    function rowRobber(opt, input) {
        const h = input.houses;
        const lastHouse = h.length - 1;
        const dp = h.map(() => null);
        const frames = [];

        function plan() {
            const robbed = [];
            for (let k = lastHouse; k >= 0;) {
                if (k > 0 && dp[k] === dp[k - 1]) k -= 1;
                else {
                    robbed.unshift(k);
                    k -= 2;
                }
            }
            return robbed;
        }

        function push(i, status, arcs, drops, choice, code) {
            const done = i === lastHouse;
            const robbed = done ? plan() : null;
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
                code: code.concat(i === null ? [] : ["fill"], done ? ["done"] : []),
                done,
                result: String(dp[lastHouse]),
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
                    answerRow(done, String(dp[lastHouse]), robbed ? `houses ${robbed.map((k) => h[k]).join(" + ")}` : "", `dp[${lastHouse}]`)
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

        push(null, `Houses ${h.join(", ")}: two neighbors can't both be robbed`, [], [], [], ["init"]);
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
            }], ["rob"]);
        if (h.length > 1) dp[1] = Math.max(dp[0], h[1]);
        if (h.length > 1) push(1, `dp[1] = max(skip: dp[0] = ${dp[0]}, rob: ${h[1]}) = ${dp[1]}`,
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
            }], [h[1] >= dp[0] ? "rob" : "skip"]);
        for (let i = 2; i < h.length; i++) {
            const skip = dp[i - 1];
            const rob = dp[i - 2] + h[i];
            dp[i] = Math.max(skip, rob);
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
                }], [rob >= skip ? "rob" : "skip"]);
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

    function rowKadane(opt, input) {
        const nums = input.nums;
        const cur = nums.map(() => null);
        const frames = [];
        cur[0] = nums[0];
        let best = nums[0];
        let bestAt = 0;
        let start = 0;
        let bestRange = [0, 0];

        function push(i, status, arcs, drops, choice, code) {
            const done = i === nums.length - 1;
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
                code: code.concat(done ? ["done"] : []),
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
        }], ["init"]);
        for (let i = 1; i < nums.length; i++) {
            const x = nums[i];
            const ext = cur[i - 1] + x;
            cur[i] = Math.max(x, ext);
            if (x > ext) start = i;
            let tail;
            const improved = cur[i] > best;
            if (improved) {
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
                improved ? ["fill", "best"] : ["fill"]);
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

    function greedy(coins, amount) {
        const used = [];
        let left = amount;
        coins.slice().reverse().forEach((c) => {
            for (; left >= c; left -= c) used.push(c);
        });
        return left ? null : used;
    }

    function rowCoins(opt, input) {
        const coins = input.coins;
        const amount = input.amount;
        const dp = [0].concat(new Array(amount).fill(INF));
        const filled = [true].concat(new Array(amount).fill(false));
        const frames = [];

        function verdict(used) {
            if (dp[amount] === INF) return `dp[${amount}] is still ∞: these coins can't make ${amount}, so the code returns -1`;
            const quick = greedy(coins, amount);
            const sum = `${amount} = ${used.join(" + ")}`;
            if (!quick) return `${sum}. Greedy, largest coin first, gets stuck here`;
            return quick.length > used.length ? `${sum}. Greedy takes ${quick.join(" + ")}: ${quick.length} coins` : sum;
        }

        function push(a, status, arcs, tried, done, used) {
            const tones = {};
            dp.forEach((v, k) => {
                tones[k] = k === 0 ? "base" : filled[k] ? "filled" : "pending";
            });
            if (a !== null) tones[a] = "current";
            frames.push({
                status,
                code: [a === null ? "init" : arcs.length ? "fill" : "stuck"].concat(done ? ["done"] : []),
                done,
                result: dp[amount] === INF ? "-1" : String(dp[amount]),
                view: {
                    strips: {
                        dp: strip(dp, tones)
                    },
                    arcs
                },
                panel: [{
                        label: "RECURRENCE",
                        text: `dp[a] = 1 + min(dp[a - c]) for c in ${coins.join(", ")}`
                    },
                    {
                        label: "TRIED",
                        chips: tried,
                        empty: "dp[0] = 0, the rest ∞"
                    },
                    answerRow(done, dp[amount] === INF ? "-1" : String(dp[amount]), done ? verdict(used) : "", `dp[${amount}]`)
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
                tone: x.val === best && best < INF ? "win" : "lose"
            }));
            const tried = coins.map((c) => {
                const hit = cands.find((x) => x.c === c);
                return hit ? {
                    text: `-${c}: dp[${hit.from}] + 1 = ${show(hit.val)}`,
                    tone: hit.val === best && best < INF ? "win" : "lose"
                } : {
                    text: `-${c}: too big`,
                    tone: "muted"
                };
            });
            const status = !cands.length ? `dp[${a}] stays ∞: every coin is bigger than ${a}` : cands.length === 1 ?
                `dp[${a}] = dp[${cands[0].from}] + 1 = ${show(best)}` :
                `dp[${a}] = min(${cands.map((x) => `dp[${x.from}]`).join(", ")}) + 1 = ${show(best)}`;
            let used = null;
            if (a === amount && best < INF) {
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

    function subsetsMaking(nums, target) {
        const found = [];
        (function walk(i, left, taken) {
            if (left === 0) {
                const text = taken.join(" + ");
                if (!found.includes(text)) found.push(text);
                return;
            }
            for (let k = i; k < nums.length && found.length < 2; k++) {
                if (nums[k] <= left) walk(k + 1, left - nums[k], taken.concat(nums[k]));
            }
        })(0, target, []);
        return found;
    }

    function rowPartition(opt, input) {
        const nums = input.nums;
        const total = nums.reduce((s, x) => s + x, 0);
        const odd = total % 2 === 1;
        const target = Math.floor(total / 2);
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
                code: k === null ? [odd ? "odd" : "init"] : ["sweep", "fill"].concat(done ? ["done"] : []),
                done,
                result: String(!odd && reach[target]),
                view: {
                    strips: {
                        nums: strip(nums, numTones),
                        reach: strip(reach, tones)
                    },
                    arcs,
                    sweep: k === null || nums[k] > target ? null : {
                        strip: "reach",
                        from: target,
                        to: nums[k],
                        label: `s = ${target} down to ${nums[k]}`
                    }
                },
                panel: [{
                        label: "RECURRENCE",
                        text: `reach[s] = reach[s] or reach[s - x], s from ${target} down to x`
                    },
                    {
                        label: "REACHABLE",
                        chips: reach.map((v, s) => (v ? {
                            text: String(s),
                            tone: fresh.includes(s) ? "win" : s === target ? "accent" : ""
                        } : null)).filter(Boolean)
                    },
                    answerRow(done, String(!odd && reach[target]), odd ? `${total} is odd` : reach[target] ? `some subset makes ${target}: ${subsetsMaking(nums, target).join(", or ")}` : `no subset makes ${target}`, `reach[${target}]`)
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

        push(null, odd ? `The total is ${total}, an odd number, so no split into two equal halves exists: false` :
            `reach[0] = true: the empty subset makes 0. The total is ${total}, so the target is ${target}`, [], [], odd);
        if (!odd) nums.forEach((x, k) => {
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
            const status = (x > target ? `x = ${x} is bigger than ${target}, so it changes nothing` : `x = ${x}: s from ${target} down to ${x}, reach[s] = reach[s] or reach[s - ${x}]: ${fresh.length ? `new ${fresh.join(", ")}` : "nothing new"}`) +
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
                code: [k === null ? "init" : "fill"].concat(done ? ["done"] : []),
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

    function rowCount(opt, input) {
        const nums = input.nums;
        const target = input.target;
        const MOST_WAYS = 12;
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
            items: `for x in nums: for t in x..${target}: dp[t] += dp[t - x]`,
            target: `for t in 1..${target}: for x in nums: dp[t] += dp[t - x]`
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
            if (k === null) status = `dp[0] = 1: the empty way, the one way to make 0. Numbers ${nums.join(", ")} and target ${target}`;
            else status = parts.join("  |  ") + (done ? (split ? "" : `. ${value(loops[0])} ways`) : "");
            const chips = (l) => ways[l].slice(0, MOST_WAYS).concat(ways[l].length > MOST_WAYS ? `and ${ways[l].length - MOST_WAYS} more` : []).map((w) => ({
                text: w,
                tone: ""
            }));
            const waysRow = (l, label) => ({
                label,
                chips: done ? chips(l) : [],
                text: done ? null : loopText[l],
                note: done ? `${ways[l].length} ${l === "items" ? "combinations" : "orderings"}` : ""
            });
            frames.push({
                status,
                code: [k === null ? "init" : "fill"].concat(done ? ["done"] : []),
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
                        chips: done ? chips(loops[0]) : [],
                        empty: "listed when the row is full"
                    },
                    answerRow(done, String(value(loops[0])), loops[0] === "items" ? "combinations: order ignored" : "orderings: 1+3 and 3+1 both count", `dp[${target}]`)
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
            code: (o.code || []).concat(o.done ? ["done"] : []),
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

    function tablePaths(withBlocks, input) {
        const R = withBlocks ? input.grid.length : input.rows,
            C = withBlocks ? input.grid[0].length : input.cols;
        const blocks = [];
        if (withBlocks) input.grid.forEach((row, r) => row.forEach((cell, c) => {
            if (cell) blocks.push([r, c]);
        }));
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
        const spots = blocks.map(([r, c]) => `(${r}, ${c})`);
        const blockText = !spots.length ? "no blocks" : spots.length === 1 ? `a block at ${spots[0]}` :
            spots.length > 4 ? `${spots.length} blocks` : `blocks at ${spots.slice(0, -1).join(", ")} and ${spots[spots.length - 1]}`;

        frames.push(tableFrame(dp, {
            status: withBlocks ? `${R} x ${C} grid with ${blockText}. A block holds 0: no path ends there` : `${R} x ${C} grid. A robot moves only right or down: dp[i][j] = top + left`,
            code: ["init"],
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
        const topBlock = blocks.filter(([r]) => r === 0).map(([, c]) => c)[0];
        const topText = topBlock === undefined ? "Top row: no block, so one path to each cell: 1" :
            topBlock === 0 ? "The start is blocked, so no path begins and every cell is 0" :
            `Top row: ${new Array(topBlock).fill(1).join(", ")}, then the block holds 0${topBlock < C - 1 ? ", and every cell after it stays 0, not 1" : ""}`;
        frames.push(tableFrame(dp, {
            status: withBlocks ? topText : "Top row: one path to each cell, straight right: 1",
            code: ["top"],
            tones: filledTones(dp, top),
            flags: Object.assign({}, flags),
            panel: panel([{
                text: withBlocks ? dp[0].join(" ") : "all 1",
                tone: "accent"
            }], false),
            data: data(),
            result: ""
        }));

        const left = {};
        for (let r = 1; r < R; r++) {
            dp[r][0] = blocked(r, 0) ? 0 : dp[r - 1][0];
            left[key(r, 0)] = "current";
            if (withBlocks && dp[r][0] === 0 && !blocked(r, 0)) flags[key(r, 0)] = "not 1";
        }
        const side = range(1, R - 1).map((r) => dp[r][0]);
        const leftText = topBlock === 0 ? "Left column: the start is blocked, so 0 all the way down" :
            side.includes(0) ? "Left column: the block holds 0, and every cell below it stays 0" : `Left column: no block below the start, so ${side.join(", ")}`;
        frames.push(tableFrame(dp, {
            status: withBlocks ? leftText : "Left column: one path to each cell, straight down: 1",
            code: ["left"],
            tones: filledTones(dp, left),
            flags: Object.assign({}, flags),
            panel: panel([{
                text: side.join(" "),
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
                    code: [blocked(r, c) ? "block" : "fill"],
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

    function tableMinPath(opt, input) {
        const cost = input.grid;
        const R = cost.length,
            C = cost[0].length;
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
            answerRow(done, String(dp[R - 1][C - 1]), note || "", `dp[${R - 1}][${C - 1}]`)
        ];
        frames.push(tableFrame(dp, {
            code: ["init"],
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
                    code: [r && c ? "fill" : r ? "left" : c ? "top" : "start"],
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
            layout: C > 5 ? "column" : "side",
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

    function tableLcs(opt, input) {
        const {
            a,
            b
        } = input;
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
            code: ["init"],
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
            code: ["init"],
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
                    code: [a[i - 1] === b[j - 1] ? "match" : "differ"],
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
            layout: C > 5 ? "column" : "side",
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

    function tableEdit(opt, input) {
        const {
            a,
            b
        } = input;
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
            code: ["init"],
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
            code: ["border"],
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
                    code: [a[i - 1] === b[j - 1] ? "match" : "differ"],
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
                code: ["walk"],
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
                    code: [m.op],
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
                status: `${changes} edit${changes === 1 ? "" : "s"}, in order: ${edits.map((e) => e.text).join(", ")}`,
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
            layout: C > 5 ? "column" : "side",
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



    function rowLis(opt, input) {
        const nums = input.nums;
        const n = nums.length;
        const dp = nums.map(() => 1);
        const from = nums.map(() => null);
        const frames = [];
        let bestAt = 0;

        function chain(end) {
            const out = [];
            for (let k = end; k !== null; k = from[k]) out.unshift(k);
            return out;
        }

        function push(i, status, arcs, tried, code) {
            const done = i === n - 1;
            const tones = {};
            const numTones = {};
            dp.forEach((_, k) => {
                tones[k] = i !== null && k < i ? "filled" : "pending";
            });
            if (i !== null) {
                tones[i] = "current";
                numTones[i] = "current";
            }
            const picked = done ? chain(bestAt) : null;
            if (done) picked.forEach((k) => {
                numTones[k] = "win";
            });
            frames.push({
                status,
                code: code.concat(done ? ["done"] : []),
                done,
                result: String(dp[bestAt]),
                view: {
                    strips: {
                        nums: strip(nums, numTones),
                        dp: strip(dp, tones)
                    },
                    arcs,
                    marks: i === null ? [] : [{
                        strip: "dp",
                        at: bestAt,
                        text: `best ${dp[bestAt]}`
                    }]
                },
                panel: [{
                        label: "RECURRENCE",
                        text: "dp[i] = 1 + max(dp[j]) for j < i with nums[j] < nums[i]"
                    },
                    {
                        label: "EXTENDS",
                        chips: tried,
                        empty: i === null ? "each number alone has length 1" : "nothing smaller before it: starts fresh"
                    },
                    answerRow(done, String(dp[bestAt]), done ? picked.map((k) => nums[k]).join(" < ") : "", "the largest dp[i]")
                ],
                data: {
                    nums: nums.slice(),
                    values: dp.slice(),
                    current: i,
                    bestAt,
                    arrows: arcData(arcs),
                    picked
                }
            });
        }

        push(null, "dp[i] = length of the longest increasing subsequence that ends at nums[i]. Every number alone: 1", [], [], ["init"]);
        for (let i = 0; i < n; i++) {
            const smaller = range(0, i - 1).filter((j) => nums[j] < nums[i]);
            const top = smaller.length ? Math.max(...smaller.map((j) => dp[j])) : 0;
            const pick = smaller.find((j) => dp[j] === top);
            dp[i] = top + 1;
            if (smaller.length) from[i] = pick;
            if (dp[i] > dp[bestAt]) bestAt = i;
            const arcs = smaller.map((j) => ({
                strip: "dp",
                from: j,
                to: i,
                label: "",
                tone: j === pick ? "win" : "lose"
            }));
            const tried = smaller.map((j) => ({
                text: `${nums[j]}: ${dp[j]} + 1`,
                tone: j === pick ? "win" : "lose"
            }));
            const status = smaller.length ?
                `dp[${i}] = 1 + max(${smaller.map((j) => `dp[${j}]`).join(", ")}) = ${dp[i]}: ${nums[i]} extends ${nums[pick]}` :
                `dp[${i}] = 1: nothing before ${nums[i]} is smaller`;
            push(i, status, arcs, tried, smaller.length ? ["look", "fill"] : ["look"]);
        }
        return {
            layout: "column",
            scene: {
                kind: "row",
                cell: 60,
                gap: 12,
                strips: [{
                        id: "nums",
                        type: "items",
                        look: "input",
                        label: "nums",
                        count: n
                    },
                    {
                        id: "dp",
                        type: "cells",
                        label: "longest\nending here",
                        count: n,
                        arc: "below",
                        index: "i"
                    }
                ]
            },
            frames
        };
    }

    function rowWordBreak(opt, input) {
        const {
            s,
            words
        } = input;
        const n = s.length;
        const dp = [true].concat(new Array(n).fill(false));
        const lastWord = new Array(n + 1).fill(null);
        const known = [true].concat(new Array(n).fill(false));
        const letters = [null].concat(s.split(""));
        const frames = [];

        function pieces() {
            const out = [];
            for (let i = n; i > 0; i -= lastWord[i].length) out.unshift(lastWord[i]);
            return out;
        }

        function push(i, status, arcs, tried, code) {
            const done = i === n;
            const tones = {};
            dp.forEach((v, k) => {
                tones[k] = !known[k] ? "pending" : v ? "true" : "false";
            });
            const letterTones = {
                0: "hidden"
            };
            if (i !== null) {
                tones[i] = "current";
                const reach = Math.max(1, ...arcs.map((a) => a.to - a.from));
                for (let k = i - reach + 1; k <= i; k++) letterTones[k] = "current";
            }
            const split = done && dp[n] ? pieces() : null;
            if (done) range(1, n).forEach((k) => {
                letterTones[k] = dp[n] ? "win" : "";
            });
            frames.push({
                status,
                code: code.concat(done ? ["done"] : []),
                done,
                result: String(dp[n]),
                view: {
                    strips: {
                        s: strip(letters, letterTones),
                        dp: strip(dp.map((v, k) => (known[k] ? v : null)), tones)
                    },
                    arcs
                },
                panel: [{
                        label: "RECURRENCE",
                        text: "dp[i] = dp[i - len(w)] for some word w that ends at i"
                    },
                    {
                        label: "WORDS",
                        chips: tried
                    },
                    answerRow(done, String(dp[n]), done ? (split ? split.join(" + ") : `no way to split "${s}"`) : "", `dp[${n}]`)
                ],
                data: {
                    s,
                    words: words.slice(),
                    values: dp.slice(),
                    current: i,
                    arrows: arcData(arcs),
                    split
                }
            });
        }

        push(null, "dp[i] is true if the first i letters split into words. dp[0] = true: nothing left to split", [], words.map((w) => ({
            text: w,
            tone: ""
        })), ["init"]);
        for (let i = 1; i <= n; i++) {
            const ending = words.filter((w) => s.slice(0, i).endsWith(w));
            const good = ending.filter((w) => dp[i - w.length]);
            dp[i] = good.length > 0;
            known[i] = true;
            if (good.length) lastWord[i] = good[0];
            const arcs = ending.map((w) => ({
                strip: "dp",
                from: i - w.length,
                to: i,
                label: w,
                tone: dp[i - w.length] ? "win" : "lose"
            }));
            const tried = words.map((w) => (ending.includes(w) ? {
                text: `${w}: dp[${i - w.length}] is ${dp[i - w.length]}`,
                tone: dp[i - w.length] ? "win" : "lose"
            } : {
                text: w,
                tone: "muted"
            }));
            const prefix = s.slice(0, i);
            const status = good.length ? `"${prefix}" ends with "${good[0]}" and dp[${i - good[0].length}] is true: dp[${i}] = true` :
                ending.length ? `"${prefix}" ends with "${ending[0]}", but dp[${i - ending[0].length}] is false: dp[${i}] = false` :
                `No word ends at "${prefix}": dp[${i}] = false`;
            push(i, status, arcs, tried, ending.length ? ["look", "fill"] : ["look"]);
        }
        return {
            layout: "column",
            scene: {
                kind: "row",
                cell: 54,
                gap: 12,
                strips: [{
                        id: "s",
                        type: "items",
                        look: "input",
                        label: "text",
                        count: n + 1
                    },
                    {
                        id: "dp",
                        type: "cells",
                        bool: true,
                        label: "splits",
                        count: n + 1,
                        arc: "below",
                        index: "length i"
                    }
                ]
            },
            frames
        };
    }

    function tableKnapsack(opt, input) {
        const {
            weights,
            values,
            capacity
        } = input;
        const R = weights.length + 1,
            C = capacity + 1;
        const dp = emptyGrid(R, C);
        const frames = [];
        const panel = (cell, done, note) => [{
                label: "RECURRENCE",
                text: "dp[i][c] = max(dp[i - 1][c], dp[i - 1][c - w] + v)"
            },
            {
                label: "CHOICE",
                chips: cell,
                empty: "-"
            },
            answerRow(done, String(dp[R - 1][C - 1]), note || "", `dp[${R - 1}][${C - 1}]`)
        ];
        frames.push(tableFrame(dp, {
            status: `dp[i][c] = most value from the first i items with weight at most c. Each item is used once at most`,
            code: ["init"],
            panel: panel([], false),
            result: ""
        }));
        const border = {};
        for (let i = 0; i < R; i++) {
            dp[i][0] = 0;
            border[key(i, 0)] = "current";
        }
        for (let c = 0; c < C; c++) {
            dp[0][c] = 0;
            border[key(0, c)] = "current";
        }
        frames.push(tableFrame(dp, {
            status: "Row 0: no items, no value. Column 0: no room, no value",
            code: ["init"],
            tones: filledTones(dp, border),
            panel: panel([{
                text: "all 0",
                tone: "accent"
            }], false),
            result: ""
        }));

        function chosen() {
            const items = [];
            const path = [
                [R - 1, C - 1]
            ];
            for (let i = R - 1, c = C - 1; i > 0; i--) {
                if (dp[i][c] !== dp[i - 1][c]) {
                    items.unshift(i);
                    c -= weights[i - 1];
                }
                path.push([i - 1, c]);
            }
            return {
                items,
                path
            };
        }
        for (let i = 1; i < R; i++) {
            const w = weights[i - 1],
                v = values[i - 1];
            for (let c = 1; c < C; c++) {
                const skip = dp[i - 1][c];
                const fits = w <= c;
                const take = fits ? dp[i - 1][c - w] + v : null;
                dp[i][c] = fits ? Math.max(skip, take) : skip;
                const arrows = [{
                    from: [i - 1, c],
                    to: [i, c],
                    label: "",
                    tone: dp[i][c] === skip ? "win" : "lose"
                }];
                if (fits) arrows.push({
                    from: [i - 1, c - w],
                    to: [i, c],
                    label: "",
                    tone: dp[i][c] === take ? "win" : "lose"
                });
                const cell = [{
                    text: `skip: ${skip}`,
                    tone: dp[i][c] === skip ? "win" : "lose"
                }, fits ? {
                    text: `take: ${dp[i - 1][c - w]} + ${v} = ${take}`,
                    tone: dp[i][c] === take ? "win" : "lose"
                } : {
                    text: `take: weight ${w} doesn't fit in ${c}`,
                    tone: "muted"
                }];
                const done = i === R - 1 && c === C - 1;
                const tones = filledTones(dp, {
                    [key(i, c)]: "current"
                });
                const plan = done ? chosen() : null;
                if (done) plan.path.slice(1).forEach(([r, k]) => {
                    tones[key(r, k)] = "path";
                });
                frames.push(tableFrame(dp, {
                    status: fits ? `Item ${i} (weight ${w}, value ${v}), room ${c}: max(skip ${skip}, take ${dp[i - 1][c - w]} + ${v}) = ${dp[i][c]}` : `Item ${i} (weight ${w}, value ${v}) doesn't fit in ${c}: dp[${i}][${c}] = ${skip}`,
                    code: fits ? ["skip", "fits"] : ["skip"],
                    arrows,
                    current: [i, c],
                    done,
                    tones,
                    panel: panel(cell, done, done ? (plan.items.length ? `take ${plan.items.map((k) => `item ${k}`).join(", ")}: weight ${plan.items.reduce((sum, k) => sum + weights[k - 1], 0)}, value ${plan.items.map((k) => values[k - 1]).join(" + ")}` : "no item helps") : ""),
                    data: done ? {
                        items: plan.items
                    } : {},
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
                corner: "room c",
                headWidth: 86,
                rowHead: [{
                    text: "no items"
                }].concat(weights.map((w, k) => ({
                    text: `item ${k + 1}`,
                    note: `w ${w}, v ${values[k]}`
                }))),
                colHead: range(0, C - 1).map((c) => ({
                    text: String(c)
                }))
            },
            frames
        };
    }

    function tableLps(opt, input) {
        const s = input.s;
        const n = s.length;
        const dp = emptyGrid(n, n);
        const frames = [];
        const unused = [];
        range(0, n - 1).forEach((i) => range(0, i - 1).forEach((j) => unused.push([i, j])));
        const at = (i, j) => (i > j ? 0 : dp[i][j]);

        function palindrome() {
            let i = 0,
                j = n - 1,
                left = "",
                right = "";
            while (i < j) {
                if (s[i] === s[j]) {
                    left += s[i++];
                    right = s[j--] + right;
                } else if (dp[i + 1][j] >= dp[i][j - 1]) i++;
                else j--;
            }
            return left + (i === j ? s[i] : "") + right;
        }
        const panel = (cell, done) => [{
                label: "RECURRENCE",
                text: "ends match: dp[i + 1][j - 1] + 2, else max(dp[i + 1][j], dp[i][j - 1])"
            },
            {
                label: "CELL",
                chips: cell,
                empty: "-"
            },
            answerRow(done, String(dp[0][n - 1]), done ? `palindrome "${palindrome()}"` : "", `dp[0][${n - 1}]`)
        ];
        frames.push(tableFrame(dp, {
            status: `dp[i][j] = longest palindrome inside letters i to j of "${s}". Rows fill from the bottom up`,
            code: ["init"],
            panel: panel([], false),
            result: ""
        }));
        for (let i = n - 1; i >= 0; i--) {
            dp[i][i] = 1;
            frames.push(tableFrame(dp, {
                status: `dp[${i}][${i}] = 1: the single letter '${s[i]}' is a palindrome`,
                code: ["single"],
                current: [i, i],
                done: n === 1,
                tones: filledTones(dp, {
                    [key(i, i)]: "current"
                }),
                panel: panel([{
                    text: `'${s[i]}' alone: 1`,
                    tone: "accent"
                }], n === 1),
                data: n === 1 ? {
                    palindrome: s
                } : {},
                result: String(dp[0][n - 1])
            }));
            for (let j = i + 1; j < n; j++) {
                const match = s[i] === s[j];
                let status, arrows, cell;
                if (match) {
                    const inner = at(i + 1, j - 1);
                    dp[i][j] = inner + 2;
                    status = `'${s[i]}' = '${s[j]}': dp[${i}][${j}] = inside + 2 = ${inner} + 2 = ${dp[i][j]}`;
                    arrows = i + 1 <= j - 1 ? [{
                        from: [i + 1, j - 1],
                        to: [i, j],
                        label: "+2",
                        tone: "win"
                    }] : [];
                    cell = [{
                        text: `ends match '${s[i]}'`,
                        tone: "accent"
                    }, {
                        text: `inside ${inner} + 2`,
                        tone: "win"
                    }];
                } else {
                    const down = dp[i + 1][j],
                        left = dp[i][j - 1];
                    dp[i][j] = Math.max(down, left);
                    status = `'${s[i]}' != '${s[j]}': dp[${i}][${j}] = max(drop first ${down}, drop last ${left}) = ${dp[i][j]}`;
                    arrows = [{
                        from: [i + 1, j],
                        to: [i, j],
                        tone: down === dp[i][j] ? "win" : "lose"
                    }, {
                        from: [i, j - 1],
                        to: [i, j],
                        tone: left === dp[i][j] ? "win" : "lose"
                    }];
                    cell = [{
                        text: `'${s[i]}' != '${s[j]}'`,
                        tone: "muted"
                    }, {
                        text: `drop '${s[i]}': ${down}`,
                        tone: down === dp[i][j] ? "win" : "lose"
                    }, {
                        text: `drop '${s[j]}': ${left}`,
                        tone: left === dp[i][j] ? "win" : "lose"
                    }];
                }
                const done = i === 0 && j === n - 1;
                frames.push(tableFrame(dp, {
                    status,
                    code: [match ? "match" : "differ"],
                    arrows,
                    current: [i, j],
                    done,
                    tones: filledTones(dp, {
                        [key(i, j)]: "current"
                    }),
                    panel: panel(cell, done),
                    data: done ? {
                        palindrome: palindrome()
                    } : {},
                    result: String(dp[0][n - 1])
                }));
            }
        }
        const head = s.split("").map((ch, i) => ({
            text: ch,
            sub: String(i)
        }));
        return {
            layout: n > 5 ? "column" : "side",
            scene: {
                kind: "table",
                rows: n,
                cols: n,
                labelled: true,
                unused,
                rowHead: head,
                colHead: head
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
            count: rowCount,
            lis: rowLis,
            wordbreak: rowWordBreak
        },
        table: {
            paths: (opt, input) => tablePaths(false, input),
            obstacles: (opt, input) => tablePaths(true, input),
            minpath: tableMinPath,
            lcs: tableLcs,
            edit: tableEdit,
            knapsack: tableKnapsack,
            lps: tableLps
        }
    };

    function build(mode, preset, rawOptions) {
        const where = resolve(mode, preset);
        const options = normalize(where.mode, where.preset, rawOptions);
        const info = CATALOG[where.mode][where.preset];
        const id = `${where.mode}/${where.preset}`;
        const read = Inputs.read(id, rawOptions);
        const input = read.ok ? read.values : Inputs.example(id);
        const run = BUILDERS[where.mode][where.preset](options, input);
        run.scene.mode = where.mode;
        return Object.assign({
            mode: where.mode,
            preset: where.preset,
            id,
            options,
            input,
            inputErrors: read.errors,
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