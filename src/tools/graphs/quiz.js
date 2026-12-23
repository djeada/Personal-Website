(function() {
    "use strict";

    // Questions about a grid search: which cell is visited next? They come from the steps that
    // pathfinding.js records, so every answer is one the search itself gives.

    const MOST = 7;
    const same = (a, b) => a[0] === b[0] && a[1] === b[1];
    const has = (list, cell) => list.some((other) => same(other, cell));
    const name = ([r, c]) => `(${r}, ${c})`;
    const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

    // What decides who goes first. The lowest rank wins, and an equal rank is a real tie:
    //   bfs       the visit that put the cell in the queue; the neighbors of one cell join in any order
    //   dijkstra  the cost so far
    //   astar     the cost so far plus the rows and columns left
    //   dfs       how far from the top of the stack the cell is; one cell's neighbors can go in any order
    const RANK = {
        bfs: (e) => e.turn,
        dijkstra: (e) => e.total,
        astar: (e) => e.total + e.left,
        dfs: (e) => -e.turn
    };

    // Steps where a common mix-up would give another cell: treating a queue as a stack, forgetting the
    // costs or the distance left, or going on from a dead end.
    const TELLING = {
        bfs: (step, before) => step.turn < before.visit && step.waiting.some((e) => e.turn === before.visit),
        dijkstra: (step) => step.waiting.some((e) => e.turn < step.turn),
        astar: (step) => step.waiting.some((e) => e.total < step.total),
        dfs: (step) => step.pops > 0
    };

    function candidates(algorithm, steps) {
        const rank = RANK[algorithm];
        const out = [];
        steps.forEach((step, at) => {
            const own = rank(step);
            const accepted = step.waiting.filter((e) => rank(e) === own);
            if (!at || accepted.length === step.waiting.length) return;
            const pops = step.stack ? step.stack.length - 1 - step.turn : 0;
            const q = {
                algorithm,
                step: at,
                cell: step.cell,
                own: Object.assign({}, step, {
                    pops
                }),
                waiting: step.waiting,
                accepted: accepted.map((e) => e.cell)
            };
            q.telling = TELLING[algorithm](q.own, {
                visit: at - 1
            });
            out.push(q);
        });
        return out;
    }

    // At most MOST questions, spread over the search. The telling steps come first and steps with only two
    // cells to choose from last. Two questions are never next to each other, and no cell is the answer twice.
    function plan(algorithm, steps) {
        const all = candidates(algorithm, steps);
        const chosen = [];
        const gap = (q) => Math.min(Infinity, ...chosen.map((other) => Math.abs(other.step - q.step)));
        const free = (q) => gap(q) > 1 && !chosen.some((other) => other.accepted.some((cell) => has(q.accepted, cell)));
        const fill = (pool, most) => {
            while (chosen.length < most) {
                const open = pool.filter(free);
                if (!open.length) return;
                chosen.push(open.reduce((best, q) => (gap(q) > gap(best) ? q : best)));
            }
        };
        fill(all.filter((q) => q.telling && q.waiting.length > 2), MOST - 2);
        fill(all.filter((q) => q.waiting.length > 2), MOST);
        fill(all, MOST);
        return chosen.sort((a, b) => a.step - b.step);
    }

    // right: any cell the search could really take now. wrong: a cell that waits behind it.
    // Anything else is not waiting at all, so it is not counted as an answer.
    function judge(q, cell) {
        if (has(q.accepted, cell)) return "right";
        return q.waiting.some((e) => same(e.cell, cell)) ? "wrong" : "none";
    }

    const PROMPT = {
        bfs: "Which cell leaves the queue next?",
        dijkstra: "Which cell leaves the queue next?",
        astar: "Which cell leaves the queue next?",
        dfs: "Which cell does DFS visit next?"
    };

    // mudCost: what a step into mud costs, or 0 on a grid without mud.
    function note(algorithm, mudCost) {
        if (algorithm === "bfs") return "The outlined cells are in the queue. The numbers show the order of the visits so far.";
        if (algorithm === "dijkstra") return `The outlined cells are in the queue. The numbers are costs from the start. A step costs 1${mudCost ? `, and ${mudCost} into mud` : ""}.`;
        if (algorithm === "astar") return "The number in a waiting cell is its cost so far. A* adds the rows and columns left to the target.";
        return "The blue line is the stack, and its loose end is the top. Any unvisited neighbor of the right cell counts.";
    }

    const sum = (e) => `${e.total} + ${e.left} = ${e.total + e.left}`;

    // Why q.cell goes next.
    function reason(q) {
        const {
            own
        } = q;
        const at = name(own.cell);
        if (q.algorithm === "bfs") return `${at} joined the queue at visit ${own.turn + 1}, before every cell that is still waiting.`;
        if (q.algorithm === "dijkstra") return `${at} costs ${own.total}, the lowest cost in the queue.`;
        if (q.algorithm === "astar") return `${at} has ${sum(own)}, the lowest total in the queue.`;
        return own.pops ?
            `DFS pops ${plural(own.pops, "cell")} with nothing new beside ${own.pops === 1 ? "it" : "them"}. Then ${name(own.from)} is on top, and ${at} is next to it.` :
            `${at} is next to ${name(own.from)}, the top of the stack.`;
    }

    function tie(q) {
        const count = q.accepted.length;
        const all = count === 2 ? "either" : "any of them";
        const run = `This run takes ${name(q.cell)}.`;
        if (q.algorithm === "bfs") return `${count} cells joined at visit ${q.own.turn + 1}, so ${all} can go first. ${run}`;
        if (q.algorithm === "dijkstra") return `${count} cells cost ${q.own.total}, the lowest, so ${all} can go first. ${run}`;
        if (q.algorithm === "astar") return `${count} cells have the lowest total, ${q.own.total + q.own.left}, so ${all} can go first. ${run}`;
        return `${name(q.own.from)} has ${count} unvisited neighbors, so ${all} can go first. ${run}`;
    }

    function wrong(q, cell) {
        const e = q.waiting.find((other) => same(other.cell, cell));
        const {
            own
        } = q;
        const [no, yes] = [name(cell), name(own.cell)];
        if (q.algorithm === "bfs") return `${no} joined the queue at visit ${e.turn + 1}, but ${yes} joined at visit ${own.turn + 1}. First in, first out.`;
        if (q.algorithm === "dijkstra") return `${no} costs ${e.total}, but ${yes} costs only ${own.total}. The lowest cost goes first.`;
        if (q.algorithm === "astar") return `${no} has ${sum(e)}, but ${yes} has ${sum(own)}. The lowest total goes first.`;
        return own.pops ?
            `Going back from the top, DFS reaches ${name(own.from)} before ${name(e.from)}, so ${yes} comes before ${no}.` :
            `${no} is next to ${name(e.from)}, further down the stack. The top is ${name(own.from)}, so ${yes} comes first.`;
    }

    // cell: what the learner picked, or null for "Show me".
    function explain(q, cell) {
        if (cell && judge(q, cell) === "wrong") return wrong(q, cell);
        return q.accepted.length > 1 ? tie(q) : reason(q);
    }

    // Why a cell that is not waiting can't be the answer. kind: "wall", "visited" or "open".
    function hint(q, cell, kind) {
        if (kind === "wall") return `${name(cell)} is a wall. Pick another cell.`;
        if (kind === "visited") return `${name(cell)} is already visited. Pick another cell.`;
        return q.algorithm === "dfs" ? `${name(cell)} doesn't touch the stack. Pick another cell.` : `${name(cell)} is not in the queue yet. Pick an outlined cell.`;
    }

    const api = {
        MOST,
        PROMPT,
        candidates,
        plan,
        judge,
        note,
        explain,
        hint,
        name
    };
    if (typeof window !== "undefined") window.GridQuiz = api;
    if (typeof module !== "undefined" && module.exports) module.exports = api;
})();