(function(root) {
    "use strict";

    const HIT_NS = 10,
        MISS_NS = 100;
    const log2 = (n) => Math.round(Math.log2(n));

    /* Runs a list of word addresses through one cache design and records the state
       after every access. cfg: words of memory, words per block, number of lines,
       lines per set, policy "lru" or "fifo", and blocks to prefetch after a miss. */
    function run(cfg, addresses) {
        const {
            blk,
            lines,
            assoc,
            ram,
            policy = "lru",
            prefetch = 0
        } = cfg,
        sets = lines / assoc;
        const tags = new Array(lines).fill(null),
            used = new Array(lines).fill(0),
            loaded = new Array(lines).fill(0);
        const known = new Set(),
            ideal = [];
        const count = {
            hits: 0,
            misses: 0,
            prefetches: 0,
            compulsory: 0,
            capacity: 0,
            conflict: 0
        };
        let clock = 0;
        const find = (block) => {
            const set = block % sets,
                tag = Math.floor(block / sets);
            for (let i = set * assoc; i < (set + 1) * assoc; i++)
                if (tags[i] === tag) return i;
            return -1;
        };
        const place = (block) => {
            const first = (block % sets) * assoc,
                age = policy === "fifo" ? loaded : used;
            let line = first;
            for (let i = first; i < first + assoc; i++) {
                if (tags[i] === null) {
                    line = i;
                    break;
                }
                if (age[i] < age[line]) line = i;
            }
            const evicted = tags[line] === null ? null : tags[line] * sets + block % sets;
            tags[line] = Math.floor(block / sets);
            used[line] = loaded[line] = ++clock;
            return {
                line,
                evicted
            };
        };
        const steps = addresses.map((addr) => {
            const block = Math.floor(addr / blk),
                set = block % sets,
                tag = Math.floor(block / sets);
            /* The comparison cache for the three kinds of miss: same size, LRU, but any
               block may go in any line. */
            const at = ideal.indexOf(block),
                idealHit = at >= 0;
            if (idealHit) ideal.splice(at, 1);
            ideal.push(block);
            if (ideal.length > lines) ideal.shift();

            let line = find(block),
                evicted = null,
                kind = null;
            const hit = line >= 0,
                fetched = [];
            if (hit) {
                count.hits++;
                used[line] = ++clock;
            } else {
                kind = !known.has(block) ? "compulsory" : idealHit ? "conflict" : "capacity";
                count.misses++;
                count[kind]++;
                ({
                    line,
                    evicted
                } = place(block));
                for (let d = 1; d <= prefetch && (block + d) * blk < ram; d++) {
                    if (find(block + d) >= 0) continue;
                    place(block + d);
                    fetched.push(block + d);
                    count.prefetches++;
                }
                if (tags[line] !== tag) line = find(block);
            }
            known.add(block);
            return {
                addr,
                block,
                set,
                tag,
                offset: addr % blk,
                hit,
                kind,
                line,
                evicted,
                fetched,
                tags: tags.slice(),
                used: used.slice(),
                loaded: loaded.slice(),
                count: Object.assign({}, count)
            };
        });
        return {
            cfg,
            sets,
            steps,
            bits: {
                offset: log2(blk),
                set: log2(sets),
                tag: Math.max(0, log2(ram) - log2(blk) - log2(sets))
            }
        };
    }

    const range = (n, f = (i) => i) => Array.from({
        length: n
    }, (_, i) => f(i));

    /* Side of the largest square matrix, with a power of two per side, that fits. */
    const side = (ram) => 2 ** Math.floor(Math.log2(ram) / 2);

    const patterns = {
        sequential: ({
            ram
        }) => range(Math.min(ram, 256)),
        reverse: ({
            ram
        }) => range(Math.min(ram, 256), (i) => Math.min(ram, 256) - 1 - i),
        strided: ({
            ram,
            stride
        }) => range(Math.ceil(Math.min(ram, 256) / stride), (i) => i * stride),
        random({
            ram
        }) {
            const a = range(Math.min(ram, 256));
            for (let i = a.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [a[i], a[j]] = [a[j], a[i]];
            }
            return a;
        },
        loop: ({
            ram
        }) => {
            const n = Math.min(ram / 2, 128);
            return range(2 * n, (i) => i % n);
        },
        rows: ({
            ram
        }) => range(Math.min(256, side(ram) ** 2)),
        columns({
            ram
        }) {
            const n = Math.min(16, side(ram));
            return range(n * n, (i) => (i % n) * n + Math.floor(i / n));
        },
        two: ({
            ram
        }) => range(Math.min(ram, 256), (i) => (i % 2) * (ram / 2) + (i >> 1))
    };

    function rate(cfg, addresses) {
        const last = run(cfg, addresses).steps.at(-1);
        return last ? last.count.hits / addresses.length : 0;
    }

    const model = {
        run,
        patterns,
        rate,
        HIT_NS,
        MISS_NS
    };
    if (typeof module !== "undefined" && module.exports) module.exports = model;
    else root.CacheModel = model;
})(typeof window !== "undefined" ? window : this);
