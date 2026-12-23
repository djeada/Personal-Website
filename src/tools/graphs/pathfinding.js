(function() {
    "use strict";

    // The four path searches as plain functions over a snapshot of the grid. They break ties
    // the way the animated searches in app.js do, so the counts agree with the counter on the page.
    // grid: { walls: ["..#"], mud: ["..~"], mudCost, start: [row, col], end: [row, col] }

    const AROUND = [
        [-1, 0],
        [0, 1],
        [1, 0],
        [0, -1]
    ];

    function open(grid) {
        const rows = grid.walls.length;
        const cols = grid.walls[0].length;
        const id = ([r, c]) => r * cols + c;
        const place = (k) => [Math.floor(k / cols), k % cols];
        const around = (k) => {
            const [r, c] = place(k);
            return AROUND.map(([dr, dc]) => [r + dr, c + dc])
                .filter(([y, x]) => y >= 0 && x >= 0 && y < rows && x < cols && grid.walls[y][x] !== "#").map(id);
        };
        const cost = (k) => {
            const [r, c] = place(k);
            return grid.mud && grid.mud[r][c] === "~" ? grid.mudCost : 1;
        };
        return {
            start: id(grid.start),
            end: id(grid.end),
            place,
            around,
            cost
        };
    }

    function pathTo(parent, k) {
        const out = [];
        for (let at = k; at !== null; at = parent.get(at)) out.unshift(at);
        return out;
    }

    // watch, when given, hears about every cell just before it is visited, with what is waiting at that moment.
    const SEARCH = {
        dfs(g, watch) {
            const seen = new Set([g.start]);
            const stack = [g.start];
            let line = [];
            if (watch) watch({
                at: g.start,
                stack: line
            });
            line = [g.start];
            while (stack.length) {
                const at = stack[stack.length - 1];
                if (at === g.end) return {
                    path: stack,
                    visited: seen.size
                };
                const next = g.around(at).find((n) => !seen.has(n));
                if (next === undefined) stack.pop();
                else {
                    if (watch) watch({
                        at: next,
                        stack: line
                    });
                    seen.add(next);
                    stack.push(next);
                    if (watch) line = stack.slice();
                }
            }
            return {
                path: null,
                visited: seen.size
            };
        },

        bfs(g, watch) {
            const parent = new Map([
                [g.start, null]
            ]);
            const queue = [g.start];
            for (let head = 0; head < queue.length; head++) {
                if (watch) watch({
                    at: queue[head],
                    waiting: queue.slice(head),
                    parent
                });
                if (queue[head] === g.end) return {
                    path: pathTo(parent, g.end),
                    visited: head + 1
                };
                g.around(queue[head]).forEach((n) => {
                    if (parent.has(n)) return;
                    parent.set(n, queue[head]);
                    queue.push(n);
                });
            }
            return {
                path: null,
                visited: queue.length
            };
        },

        dijkstra: (g, watch) => cheapest(g, () => 0, true, watch),

        astar(g, watch) {
            const [r, c] = g.place(g.end);
            return cheapest(g, (k) => {
                const [y, x] = g.place(k);
                return Math.abs(y - r) + Math.abs(x - c);
            }, false, watch);
        }
    };

    // rowOrder: cells that enter the queue together stand in reading order, as they do in app.js's Dijkstra.
    function cheapest(g, guess, rowOrder, watch) {
        const best = new Map([
            [g.start, 0]
        ]);
        const parent = new Map([
            [g.start, null]
        ]);
        const done = new Set();
        const waiting = [g.start];
        const rank = (k) => best.get(k) + guess(k);
        while (waiting.length) {
            waiting.sort((a, b) => rank(a) - rank(b));
            if (watch) watch({
                at: waiting[0],
                waiting: waiting.slice(),
                parent
            });
            const at = waiting.shift();
            done.add(at);
            if (at === g.end) return {
                path: pathTo(parent, at),
                visited: done.size
            };
            const fresh = [];
            g.around(at).forEach((n) => {
                const total = best.get(at) + g.cost(n);
                if (done.has(n) || total >= (best.has(n) ? best.get(n) : Infinity)) return;
                if (!best.has(n)) fresh.push(n);
                best.set(n, total);
                parent.set(n, at);
            });
            if (rowOrder) fresh.sort((a, b) => a - b);
            waiting.push(...fresh);
        }
        return {
            path: null,
            visited: done.size
        };
    }

    function search(algorithm, grid) {
        const g = open(grid);
        const found = SEARCH[algorithm](g);
        return {
            algorithm,
            visited: found.visited,
            path: found.path ? found.path.map(g.place) : null,
            length: found.path ? found.path.length - 1 : null,
            cost: found.path ? found.path.slice(1).reduce((sum, k) => sum + g.cost(k), 0) : null
        };
    }

    // The whole search, one entry per visited cell: the cell, the cell it was reached from, and what waited
    // just before. An entry in waiting has its cost so far (total), the rows and columns left to the
    // target (left), and the number of the visit that put it there (turn). DFS has no queue: there waiting
    // holds the unvisited cells beside the stack, and turn is the place in the stack they touch.
    function record(algorithm, grid) {
        const g = open(grid);
        const [r, c] = g.place(g.end);
        const visit = new Map();
        const total = new Map();
        const paid = algorithm === "dijkstra" || algorithm === "astar";
        const out = [];
        SEARCH[algorithm](g, ({
            at,
            waiting,
            parent,
            stack
        }) => {
            const entry = (k, from, turn) => {
                const [y, x] = g.place(k);
                return {
                    cell: [y, x],
                    from: from === null ? null : g.place(from),
                    total: from === null ? 0 : total.get(from) + (paid ? g.cost(k) : 1),
                    left: Math.abs(y - r) + Math.abs(x - c),
                    turn
                };
            };
            let list;
            if (stack) {
                const touched = new Map();
                stack.forEach((k, turn) => g.around(k).forEach((n) => {
                    if (!visit.has(n)) touched.set(n, [k, turn]);
                }));
                list = stack.length ? Array.from(touched, ([k, [from, turn]]) => entry(k, from, turn)) : [entry(at, null, -1)];
            } else list = waiting.map((k) => entry(k, parent.get(k), parent.get(k) === null ? -1 : visit.get(parent.get(k))));
            const [y, x] = g.place(at);
            const own = list.find((e) => e.cell[0] === y && e.cell[1] === x);
            visit.set(at, out.length);
            total.set(at, own.total);
            out.push(Object.assign({}, own, {
                waiting: list,
                stack: stack ? stack.map(g.place) : null
            }));
        });
        return out;
    }

    const ORDER = ["bfs", "dfs", "dijkstra", "astar"];
    const compare = (grid) => ORDER.map((algorithm) => search(algorithm, grid));

    // What each search promises on any grid where a step costs 1 or more.
    const PROMISE = {
        bfs: "Always the fewest steps. The cheapest path only when every cell costs the same.",
        dfs: "No promise: it returns the first path it runs into.",
        dijkstra: "Always the cheapest path.",
        astar: "Always the cheapest path, because its estimate is never more than the real cost."
    };

    const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

    // One or two sentences on what this grid shows.
    function summary(results) {
        const by = Object.fromEntries(results.map((r) => [r.algorithm, r]));
        if (!by.bfs.path) return `The target can't be reached on this grid. Every search stops after the ${plural(by.bfs.visited, "cell")} it can get to.`;
        const out = [];
        if (by.bfs.cost > by.dijkstra.cost) {
            out.push(`BFS takes the fewest steps (${by.bfs.length}) but walks through mud and pays ${by.bfs.cost}. Dijkstra and A* take ${by.dijkstra.length === by.astar.length ? plural(by.dijkstra.length, "step") : `${by.dijkstra.length} and ${by.astar.length} steps`} and pay only ${by.dijkstra.cost}.`);
        } else if (by.bfs.length === by.dijkstra.length && by.bfs.length === by.astar.length) {
            out.push(`BFS, Dijkstra and A* agree here: ${plural(by.bfs.length, "step")}, cost ${by.bfs.cost}.`);
        } else out.push(`BFS, Dijkstra and A* all pay ${by.bfs.cost} here, on paths of ${by.bfs.length}, ${by.dijkstra.length} and ${by.astar.length} steps.`);
        if (by.dfs.length > by.bfs.length) out.push(`DFS wanders for ${by.dfs.length} steps.`);
        if (by.astar.visited < by.dijkstra.visited) out.push(`A* visits ${by.astar.visited} cells where Dijkstra needs ${by.dijkstra.visited}.`);
        return out.join(" ");
    }

    // ------------------------------------------------------------------ Python
    // A line that ends in "  #@ tag" is lit while a step carries that tag.

    const NEIGHBORS = `
def neighbors(grid, cell):
    r, c = cell
    for y, x in (r - 1, c), (r, c + 1), (r + 1, c), (r, c - 1):
        inside = 0 <= y < len(grid) and 0 <= x < len(grid[0])
        if inside and grid[y][x] != "#":
            yield y, x
`;
    const PATH_TO = `
def path_to(parent, cell):
    path = []
    while cell is not None:
        path.append(cell)
        cell = parent[cell]
    return path[::-1]
`;
    const COST = `
def cost(grid, cell):
    return 5 if grid[cell[0]][cell[1]] == "~" else 1
`;
    const GUESS = `
def guess(cell, goal):
    return abs(cell[0] - goal[0]) + abs(cell[1] - goal[1])
`;

    const LISTINGS = {
        dfs: {
            call: "dfs",
            time: "O(cells)",
            space: "O(cells)",
            leetcode: ["flood-fill", "Flood Fill"],
            code: `
def dfs(grid, start, goal):
    stack, seen = [start], {start}  #@ init
    while stack:
        cell = stack[-1]
        if cell == goal:  #@ goal
            return stack  #@ goal
        new = [n for n in neighbors(grid, cell)
               if n not in seen]
        if new:  #@ push
            seen.add(new[0])  #@ push
            stack.append(new[0])  #@ push
        else:  #@ pop
            stack.pop()  #@ pop
    return None  #@ none
${NEIGHBORS}`
        },
        bfs: {
            call: "bfs",
            time: "O(cells)",
            space: "O(cells)",
            leetcode: ["shortest-path-in-binary-matrix", "Shortest Path in Binary Matrix"],
            code: `
from collections import deque

def bfs(grid, start, goal):
    queue = deque([start])  #@ init
    parent = {start: None}  #@ init
    while queue:
        cell = queue.popleft()  #@ take
        if cell == goal:  #@ goal
            return path_to(parent, goal)  #@ goal
        for n in neighbors(grid, cell):
            if n not in parent:  #@ push
                parent[n] = cell  #@ push
                queue.append(n)  #@ push
    return None  #@ none
${NEIGHBORS}${PATH_TO}`
        },
        dijkstra: {
            call: "dijkstra",
            time: "O(cells × log cells)",
            space: "O(cells)",
            leetcode: ["path-with-minimum-effort", "Path With Minimum Effort"],
            code: `
from heapq import heappop, heappush

def dijkstra(grid, start, goal):
    heap, done = [(0, start)], set()  #@ init
    best, parent = {start: 0}, {start: None}  #@ init
    while heap:
        total, cell = heappop(heap)  #@ take
        if cell in done:
            continue
        done.add(cell)  #@ take
        if cell == goal:  #@ goal
            return path_to(parent, goal)  #@ goal
        for n in neighbors(grid, cell):
            new = total + cost(grid, n)
            if new < best.get(n, float("inf")):  #@ push
                best[n], parent[n] = new, cell  #@ push
                heappush(heap, (new, n))  #@ push
    return None  #@ none
${NEIGHBORS}${COST}${PATH_TO}`
        },
        astar: {
            call: "a_star",
            time: "O(cells × log cells)",
            space: "O(cells)",
            leetcode: null,
            code: `
from heapq import heappop, heappush

def a_star(grid, start, goal):
    heap, done = [(guess(start, goal), start)], set()  #@ init
    best, parent = {start: 0}, {start: None}  #@ init
    while heap:
        _, cell = heappop(heap)  #@ take
        if cell in done:
            continue
        done.add(cell)  #@ take
        if cell == goal:  #@ goal
            return path_to(parent, goal)  #@ goal
        for n in neighbors(grid, cell):
            new = best[cell] + cost(grid, n)
            if new < best.get(n, float("inf")):  #@ push
                best[n], parent[n] = new, cell  #@ push
                heappush(heap, (new + guess(n, goal), n))  #@ push
    return None  #@ none
${NEIGHBORS}${GUESS}${COST}${PATH_TO}`
        }
    };

    function gridRows(grid) {
        return grid.walls.map((row, r) => Array.from(row, (cell, c) => (cell === "#" ? "#" : grid.mud && grid.mud[r][c] === "~" ? "~" : ".")).join(""));
    }

    function listing(algorithm, grid) {
        const spec = LISTINGS[algorithm];
        const point = ([r, c]) => `(${r}, ${c})`;
        const call = `print(${spec.call}(grid, ${point(grid.start)}, ${point(grid.end)}))`;
        const code = spec.code.trim().split("\n").map((raw) => {
            const [text, tags] = raw.split(/\s*#@ /);
            return {
                text,
                tags: tags ? tags.trim().split(/\s+/) : []
            };
        });
        const plain = (text) => ({
            text,
            tags: []
        });
        const rows = gridRows(grid).map((row) => `    "${row}",`).join("\n");
        return {
            lines: code.concat([plain(""), plain("grid = [...]"), plain(call)]),
            source: `${code.map((line) => line.text).join("\n")}\n\ngrid = [\n${rows}\n]\n${call}\n`,
            time: spec.time,
            space: spec.space,
            leetcode: spec.leetcode ? {
                url: `https://leetcode.com/problems/${spec.leetcode[0]}/`,
                name: spec.leetcode[1]
            } : null
        };
    }

    const api = {
        ORDER,
        PROMISE,
        search,
        record,
        compare,
        summary,
        listing
    };
    if (typeof window !== "undefined") window.GridSearch = api;
    if (typeof module !== "undefined" && module.exports) module.exports = api;
})();