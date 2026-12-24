document.addEventListener("DOMContentLoaded", () => {
    "use strict";
    const $ = (id) => document.getElementById(id),
        C = window.CacheModel,
        toast = window.ToolShared.showToast,
        RATES = [1, 2, 3, 5, 8, 14, 25, 45, 90, 180],
        DEFAULTS = {
            ramSize: 256,
            blkSize: 4,
            lines: 16,
            assoc: "1",
            policy: "lru",
            pfDist: 0
        },
        kinds = {
            compulsory: "First visit: this block was never loaded before, so no cache could have had it.",
            capacity: "Capacity miss: the program uses more blocks than the whole cache can hold.",
            conflict: "Conflict miss: there was room elsewhere, but blocks that share this set pushed it out."
        },
        code = {
            sequential: "for i in range(n):\n    use(a[i])",
            reverse: "for i in reversed(range(n)):\n    use(a[i])",
            strided: "for i in range(0, n, stride):\n    use(a[i])",
            random: "for i in shuffled(range(n)):\n    use(a[i])",
            loop: "for repeat in range(2):\n    for i in range(n // 2):\n        use(a[i])",
            rows: "for row in range(n):\n    for col in range(n):\n        use(m[row][col])",
            columns: "for col in range(n):\n    for row in range(n):\n        use(m[row][col])",
            two: "for i in range(n // 2):\n    use(a[i])\n    use(b[i])",
            custom: "Your own list of addresses"
        };
    let pattern = "sequential",
        custom = [0, 16, 0, 16, 1, 17],
        addresses = [],
        result = null,
        at = 0,
        playing = false,
        debt = 0,
        clock = 0,
        rows = [],
        blocks = [],
        ticks = [];

    function config() {
        const lines = +$("lines").value;
        return {
            ram: +$("ramSize").value,
            blk: +$("blkSize").value,
            lines,
            assoc: $("assoc").value === "full" ? lines : Math.min(lines, +$("assoc").value),
            policy: $("policy").value,
            prefetch: +$("pfDist").value
        };
    }
    const make = (tag, cls, text) => {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text !== undefined) e.textContent = text;
        return e;
    };

    function load(keep) {
        playing = false;
        const cfg = config();
        if (!keep) addresses = pattern === "custom" ? custom.filter((a) => a < cfg.ram) : C.patterns[pattern](Object.assign({
            stride: Math.max(1, Math.min(64, +$("stride").value || 1))
        }, cfg));
        if (!addresses.length) addresses = [0];
        result = C.run(cfg, addresses);
        at = 0;
        build(cfg);
        designs(cfg);
        render();
    }

    function build(cfg) {
        const head = make("tr"),
            body = $("cache").tBodies[0];
        ["Set", "Tag"].forEach((t) => head.append(make("th", "", t)));
        for (let i = 0; i < cfg.blk; i++) head.append(make("th", "", `+${i}`));
        $("cache").tHead.replaceChildren(head);
        rows = Array.from({
            length: cfg.lines
        }, (_, i) => {
            const tr = make("tr", i % cfg.assoc === 0 ? "is-set" : "");
            const set = make("td", "set", i % cfg.assoc === 0 ? Math.floor(i / cfg.assoc) : "");
            const tag = make("td"),
                words = Array.from({
                    length: cfg.blk
                }, () => make("td"));
            tr.append(set, tag, ...words);
            return {
                tr,
                tag,
                words
            };
        });
        body.replaceChildren(...rows.map((r) => r.tr));
        blocks = Array.from({
            length: cfg.ram / cfg.blk
        }, (_, b) => {
            const box = make("div", "ram-block");
            box.title = `Block ${b}: addresses ${b * cfg.blk} to ${(b + 1) * cfg.blk - 1}`;
            box.append(make("small", "", b * cfg.blk));
            const words = Array.from({
                length: cfg.blk
            }, () => make("i"));
            const cells = make("span");
            cells.append(...words);
            box.append(cells);
            return {
                box,
                words
            };
        });
        /* A power of two per row, so blocks of the same set line up in columns. */
        $("ramView").style.setProperty("--cols", cfg.blk > 8 ? 4 : 8);
        $("ramView").replaceChildren(...blocks.map((b) => b.box));
        ticks = result.steps.map((s, i) => {
            const t = make("button", s.hit ? "hit" : s.kind);
            t.type = "button";
            t.tabIndex = -1;
            t.title = `${i + 1}. Address ${s.addr}: ${s.hit ? "hit" : `${s.kind} miss`}`;
            return t;
        });
        $("timeline").replaceChildren(...ticks);
        $("scrub").max = addresses.length;
        $("pattern-code").textContent = code[pattern];
    }

    function bits(s) {
        const total = result.bits.tag + result.bits.set + result.bits.offset,
            text = s ? s.addr.toString(2).padStart(total, "0") : "",
            parts = [
                ["tag", result.bits.tag, s && s.tag],
                ["set", result.bits.set, s && s.set],
                ["offset", result.bits.offset, s && s.offset]
            ];
        let from = 0;
        $("bits").replaceChildren(...parts.map(([name, width, value]) => {
            const box = make("div", `bit-${name}`);
            const digits = width ? (s ? text.slice(from, from + width) : "-".repeat(width)) : "none";
            from += width;
            box.append(make("b", "", digits), make("span", "", s && width ? `${name} ${value}` : name));
            return box;
        }));
    }

    function describe(s) {
        if (!s) return "The cache is empty. Press Play, or Step to follow one access at a time.";
        const one = result.cfg.assoc === result.cfg.lines,
            where = one ? "It may be in any line" : `It belongs in set ${s.set}`;
        if (s.hit) return `Address ${s.addr} is in block ${s.block}. ${where}, and it is there: a hit.`;
        const gone = s.evicted === null ? "" : ` Block ${s.evicted} is removed to make room.`,
            more = s.fetched.length ? ` The cache also prefetches block ${s.fetched.join(" and ")}.` : "";
        return `Address ${s.addr} is in block ${s.block}. ${where}, but it is not there: a miss.${gone}${more}`;
    }

    /* Keep the line and the block in use visible when their lists are long enough to scroll. */
    function follow(el) {
        const view = el.closest(".cache-scroll"),
            top = el.offsetTop;
        if (top < view.scrollTop + 40 || top + el.offsetHeight > view.scrollTop + view.clientHeight) view.scrollTop = top - view.clientHeight / 2;
    }

    function render() {
        const s = at ? result.steps[at - 1] : null,
            cfg = result.cfg,
            n = s ? s.count : {
                hits: 0,
                misses: 0,
                prefetches: 0,
                compulsory: 0,
                capacity: 0,
                conflict: 0
            };
        const inCache = new Map();
        rows.forEach((r, i) => {
            const tag = s ? s.tags[i] : null,
                set = Math.floor(i / cfg.assoc),
                block = tag === null ? null : tag * result.sets + set,
                now = s && s.line === i,
                fresh = block !== null && s.fetched.includes(block);
            if (block !== null) inCache.set(block, now ? "now" : fresh ? "fresh" : "held");
            r.tr.className = `${i % cfg.assoc === 0 ? "is-set" : ""}${s && s.set === set ? " in-set" : ""}${now ? (s.hit ? " hit" : " miss") : ""}${fresh ? " prefetch" : ""}`;
            r.tag.textContent = tag === null ? "" : tag;
            r.words.forEach((w, k) => {
                w.textContent = block === null ? "" : block * cfg.blk + k;
                w.className = now && s.offset === k ? "word" : "";
            });
        });
        blocks.forEach((b, i) => {
            const state = inCache.get(i);
            b.box.className = `ram-block${state ? " held" : ""}${state === "fresh" ? " prefetch" : ""}`;
            b.words.forEach((w, k) => {
                w.className = s && s.block === i && s.offset === k ? (s.hit ? "hit" : "miss") : "";
            });
        });
        ticks.forEach((t, i) => {
            t.classList.toggle("seen", i < at);
            t.classList.toggle("now", i === at - 1);
        });
        if (s) {
            follow(rows[s.line].tr);
            follow(blocks[s.block].box);
        }
        bits(s);
        $("operation-label").textContent = describe(s);
        $("why").textContent = s && !s.hit ? kinds[s.kind] : "";
        $("hits").textContent = n.hits;
        $("misses").textContent = n.misses;
        $("prefetches").textContent = n.prefetches;
        $("rate").textContent = at ? `${(100 * n.hits / at).toFixed(1)}%` : "0%";
        $("time").textContent = at ? `${((n.hits * C.HIT_NS + n.misses * C.MISS_NS) / at).toFixed(1)} ns` : "0 ns";
        ["compulsory", "capacity", "conflict"].forEach((k) => {
            $(`n-${k}`).textContent = n[k];
        });
        $("step-count").textContent = `${at} / ${addresses.length}`;
        $("scrub").value = at;
        $("step-back").disabled = at === 0;
        $("step").disabled = at === addresses.length;
        $("play").textContent = playing ? "Pause" : at === addresses.length ? "Replay" : "Play";
        document.querySelectorAll(".pattern-option").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.pattern === pattern)));
    }

    /* The same program on every design with the same amount of storage. */
    function designs(cfg) {
        const words = cfg.blk * cfg.lines,
            sizes = [1, 2, 4, 8, 16].filter((b) => words / b >= 2 && words / b <= 128 && b <= cfg.ram),
            head = make("tr");
        head.append(make("th", "", "Lines per set"));
        sizes.forEach((b) => head.append(make("th", "", `${b}-word blocks`)));
        $("designs").tHead.replaceChildren(head);
        const list = [];
        [1, 2, 4, 8, "full"].forEach((ways) => {
            const cells = sizes.map((blk) => {
                const lines = words / blk,
                    assoc = ways === "full" ? lines : ways;
                return assoc > lines || (ways !== "full" && assoc === lines) ? null : {
                    blk,
                    lines,
                    ways,
                    rate: C.rate(Object.assign({}, cfg, {
                        blk,
                        lines,
                        assoc
                    }), addresses)
                };
            });
            list.push({
                ways,
                cells
            });
        });
        const best = Math.max(...list.flatMap((r) => r.cells.filter(Boolean).map((c) => c.rate)));
        $("designs").tBodies[0].replaceChildren(...list.map((row) => {
            const tr = make("tr"),
                th = make("th", "", row.ways === 1 ? "1 (direct mapped)" : row.ways === "full" ? "Any (fully associative)" : `${row.ways}`);
            th.scope = "row";
            tr.append(th);
            row.cells.forEach((c) => {
                const td = make("td");
                if (c) {
                    const b = make("button", c.rate === best ? "best" : "", `${(100 * c.rate).toFixed(0)}%`);
                    b.type = "button";
                    b.style.setProperty("--rate", `${(100 * c.rate).toFixed(0)}%`);
                    const mine = c.blk === cfg.blk && (c.ways === "full" ? cfg.assoc === cfg.lines : cfg.assoc === c.ways && cfg.assoc !== cfg.lines);
                    b.setAttribute("aria-pressed", String(mine));
                    b.setAttribute("aria-label", `${c.blk}-word blocks, ${c.ways === "full" ? "fully associative" : `${c.ways} per set`}: ${(100 * c.rate).toFixed(0)}% hits`);
                    b.onclick = () => {
                        $("blkSize").value = c.blk;
                        $("lines").value = c.lines;
                        $("assoc").value = c.ways;
                        load(true);
                    };
                    td.append(b);
                } else td.textContent = "";
                tr.append(td);
            });
            return tr;
        }));
    }

    function go(i) {
        at = Math.max(0, Math.min(addresses.length, i));
        if (at === addresses.length) playing = false;
        render();
    }

    function tick(now) {
        if (!playing) return;
        debt += Math.min(100, now - clock) * RATES[$("speed").value - 1] / 1000;
        clock = now;
        const jump = Math.floor(debt);
        if (jump) {
            debt -= jump;
            go(at + jump);
        }
        if (playing) requestAnimationFrame(tick);
    }

    function play() {
        if (playing) {
            playing = false;
            return render();
        }
        if (at === addresses.length) at = 0;
        playing = true;
        debt = 1;
        clock = performance.now();
        render();
        requestAnimationFrame(tick);
    }
    const steer = (by) => () => {
        playing = false;
        go(at + by);
    };
    $("play").onclick = play;
    $("step").onclick = steer(1);
    $("step-back").onclick = steer(-1);
    $("regen").onclick = () => {
        playing = false;
        go(0);
    };
    $("scrub").oninput = (e) => {
        playing = false;
        go(+e.target.value);
    };
    $("timeline").onclick = (e) => {
        const i = ticks.indexOf(e.target);
        if (i < 0) return;
        playing = false;
        go(i + 1);
    };
    ["lines", "blkSize", "assoc", "policy", "pfDist"].forEach((id) => {
        $(id).onchange = () => load(true);
    });
    $("ramSize").onchange = () => load();
    $("stride").onchange = () => load();
    document.querySelectorAll(".pattern-option").forEach((b) => {
        b.onclick = () => {
            pattern = b.dataset.pattern;
            $("strideControl").hidden = pattern !== "strided";
            $("customControl").hidden = pattern !== "custom";
            load();
        };
    });
    $("use-custom").onclick = () => {
        const list = $("custom").value.trim().split(/[\s,;]+/).filter(Boolean).map(Number),
            ram = +$("ramSize").value;
        if (!list.length || list.length > 512 || list.some((a) => !Number.isInteger(a) || a < 0 || a >= ram)) {
            toast(`Enter up to 512 whole addresses from 0 to ${ram - 1}`, "error");
            return;
        }
        custom = list;
        load();
    };
    $("reset-config").onclick = () => {
        Object.entries(DEFAULTS).forEach(([id, v]) => {
            $(id).value = v;
        });
        $("stride").value = 4;
        pattern = "sequential";
        $("strideControl").hidden = $("customControl").hidden = true;
        load();
    };
    document.addEventListener("keydown", (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest("input, textarea, select, button, a, summary")) return;
        if (e.code === "Space") {
            e.preventDefault();
            play();
        } else if (e.code === "ArrowRight") $("step").click();
        else if (e.code === "ArrowLeft") $("step-back").click();
    });
    load();
    /* Open on the first block after a full one: three hits and two misses are already on show. */
    go(5);
});
