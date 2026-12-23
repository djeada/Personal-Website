(function() {
    "use strict";

    const inputs = typeof require === "function" && typeof module !== "undefined" ? require("./inputs.js") : window.DPInputs;

    // Each listing is the program the frames show. A line that ends in "  #@ tag" is the
    // one lit while a frame carries that tag; tests/array_lab/dp.test.js runs every listing.
    const LISTINGS = {
        "tree/stairs": (o) => (o.memo ? `
memo = {}

def ways(n):
    if n in memo:  #@ read
        return memo[n]  #@ read
    if n <= 1:  #@ base
        memo[n] = 1  #@ base
    else:
        memo[n] = ways(n - 1) + ways(n - 2)  #@ call
    return memo[n]  #@ back

print(ways(${o.n}))  #@ start` : `
def ways(n):
    if n <= 1:  #@ base
        return 1  #@ base
    return ways(n - 1) + ways(n - 2)  #@ call back

print(ways(${o.n}))  #@ start`),

        "row/stairs": (o, v) => (o.rolling ? `
def climb_stairs(n):
    prev2, prev1 = 1, 1  #@ init
    for i in range(2, n + 1):
        prev2, prev1 = prev1, prev1 + prev2  #@ fill
    return prev1  #@ done

print(climb_stairs(${v.n}))` : `
def climb_stairs(n):
    dp = [1] * (n + 1)  #@ init
    for i in range(2, n + 1):
        dp[i] = dp[i - 1] + dp[i - 2]  #@ fill
    return dp[n]  #@ done

print(climb_stairs(${v.n}))`),

        "row/robber": (o, v) => `
def rob(house):
    dp = [0] * len(house)  #@ init
    for i in range(len(house)):
        skip = dp[i - 1] if i > 0 else 0  #@ skip
        take = dp[i - 2] if i > 1 else 0  #@ rob
        dp[i] = max(skip, take + house[i])  #@ fill
    return dp[-1]  #@ done

print(rob(${py(v.houses)}))`,

        "row/kadane": (o, v) => `
def max_subarray(nums):
    cur = best = nums[0]  #@ init
    for x in nums[1:]:
        cur = max(x, cur + x)  #@ fill
        best = max(best, cur)  #@ best
    return best  #@ done

print(max_subarray(${py(v.nums)}))`,

        "row/coins": (o, v) => `
def coin_change(coins, amount):
    INF = float("inf")
    dp = [0] + [INF] * amount  #@ init
    for a in range(1, amount + 1):
        for c in coins:
            if c <= a:  #@ stuck
                dp[a] = min(dp[a], dp[a - c] + 1)  #@ fill
    return dp[amount] if dp[amount] < INF else -1  #@ done

print(coin_change(${py(v.coins)}, ${v.amount}))`,

        "row/partition": (o, v) => `
def can_partition(nums):
    if sum(nums) % 2:  #@ odd
        return False  #@ odd
    target = sum(nums) // 2
    reach = [True] + [False] * target  #@ init
    for x in nums:
        for s in range(target, x - 1, -1):  #@ sweep
            reach[s] = reach[s] or reach[s - x]  #@ fill
    return reach[target]  #@ done

print(can_partition(${py(v.nums)}))`,

        "row/direction": (o) => {
            const loop = (order) => `
def loop_${order}(x, target):
    reach = [True] + [False] * target  #@ init
    for s in ${order === "up" ? "range(x, target + 1)" : "range(target, x - 1, -1)"}:
        reach[s] = reach[s] or reach[s - x]  #@ fill
    return reach[target]  #@ done
`;
            return o.split ? `${loop("up")}${loop("down")}
print(loop_up(2, 4), loop_down(2, 4))` : `${loop(o.order)}
print(loop_${o.order}(2, 4))`;
        },

        "row/count": (o, v) => {
            const items = `
def combinations(nums, target):
    dp = [1] + [0] * target  #@ init
    for x in nums:
        for t in range(x, target + 1):
            dp[t] += dp[t - x]  #@ fill
    return dp[target]  #@ done
`;
            const target = `
def orderings(nums, target):
    dp = [1] + [0] * target  #@ init
    for t in range(1, target + 1):
        for x in nums:
            if x <= t:
                dp[t] += dp[t - x]  #@ fill
    return dp[target]  #@ done
`;
            const call = `(${py(v.nums)}, ${v.target})`;
            if (o.split) return `${items}${target}
print(combinations${call})
print(orderings${call})`;
            return o.loop === "items" ? `${items}
print(combinations${call})` : `${target}
print(orderings${call})`;
        },

        "row/lis": (o, v) => `
def length_of_lis(nums):
    dp = [1] * len(nums)  #@ init
    for i in range(len(nums)):
        for j in range(i):  #@ look
            if nums[j] < nums[i]:  #@ look
                dp[i] = max(dp[i], dp[j] + 1)  #@ fill
    return max(dp)  #@ done

print(length_of_lis(${py(v.nums)}))`,

        "row/wordbreak": (o, v) => `
def word_break(s, words):
    dp = [True] + [False] * len(s)  #@ init
    for i in range(1, len(s) + 1):
        for w in words:
            if s[:i].endswith(w):  #@ look
                dp[i] = dp[i] or dp[i - len(w)]  #@ fill
    return dp[len(s)]  #@ done

print(word_break(${py(v.s)}, ${py(v.words)}))`,

        "table/paths": (o, v) => `
def unique_paths(rows, cols):
    dp = [[1] * cols for _ in range(rows)]  #@ init top left
    for i in range(1, rows):
        for j in range(1, cols):
            dp[i][j] = dp[i - 1][j] + dp[i][j - 1]  #@ fill
    return dp[-1][-1]  #@ done

print(unique_paths(${v.rows}, ${v.cols}))`,

        "table/obstacles": (o, v) => {
            const rows = v.grid.map((row) => "    " + py(row)).join(",\n");
            return `
def unique_paths_with_obstacles(grid):
    rows, cols = len(grid), len(grid[0])
    dp = [[0] * cols for _ in range(rows)]  #@ init
    dp[0][0] = 1 - grid[0][0]  #@ init
    for j in range(1, cols):
        dp[0][j] = 0 if grid[0][j] else dp[0][j - 1]  #@ top
    for i in range(1, rows):
        dp[i][0] = 0 if grid[i][0] else dp[i - 1][0]  #@ left
    for i in range(1, rows):
        for j in range(1, cols):
            if not grid[i][j]:  #@ block
                dp[i][j] = dp[i - 1][j] + dp[i][j - 1]  #@ fill
    return dp[-1][-1]  #@ done

print(unique_paths_with_obstacles([
${rows}
]))`;
        },

        "table/minpath": (o, v) => `
def min_path_sum(cost):
    rows, cols = len(cost), len(cost[0])
    dp = [row[:] for row in cost]  #@ init start
    for i in range(rows):
        for j in range(cols):
            if i and j:
                dp[i][j] += min(dp[i - 1][j], dp[i][j - 1])  #@ fill
            elif i:
                dp[i][j] += dp[i - 1][j]  #@ left
            elif j:
                dp[i][j] += dp[i][j - 1]  #@ top
    return dp[-1][-1]  #@ done

print(min_path_sum(${py(v.grid)}))`,

        "table/knapsack": (o, v) => `
def knapsack(weights, values, capacity):
    n = len(weights)
    dp = [[0] * (capacity + 1) for _ in range(n + 1)]  #@ init
    for i in range(1, n + 1):
        w, v = weights[i - 1], values[i - 1]
        for c in range(1, capacity + 1):
            dp[i][c] = dp[i - 1][c]  #@ skip
            if w <= c:  #@ fits
                dp[i][c] = max(dp[i][c], dp[i - 1][c - w] + v)  #@ fits
    return dp[n][capacity]  #@ done

print(knapsack(${py(v.weights)}, ${py(v.values)}, ${v.capacity}))`,

        "table/lcs": (o, v) => `
def longest_common_subsequence(a, b):
    m, n = len(a), len(b)
    dp = [[0] * (n + 1) for _ in range(m + 1)]  #@ init
    for i in range(1, m + 1):
        for j in range(1, n + 1):
            if a[i - 1] == b[j - 1]:  #@ match
                dp[i][j] = dp[i - 1][j - 1] + 1  #@ match
            else:
                dp[i][j] = max(dp[i - 1][j], dp[i][j - 1])  #@ differ
    return dp[m][n]  #@ done

print(longest_common_subsequence(${py(v.a)}, ${py(v.b)}))`,

        "table/edit": (o, v) => {
            const fill = `
    m, n = len(a), len(b)
    dp = [[0] * (n + 1) for _ in range(m + 1)]  #@ init
    for i in range(m + 1):
        dp[i][0] = i  #@ border
    for j in range(n + 1):
        dp[0][j] = j  #@ border
    for i in range(1, m + 1):
        for j in range(1, n + 1):
            if a[i - 1] == b[j - 1]:  #@ match
                dp[i][j] = dp[i - 1][j - 1]  #@ match
            else:
                dp[i][j] = 1 + min(dp[i - 1][j - 1],  #@ differ
                                   dp[i - 1][j],  #@ differ
                                   dp[i][j - 1])  #@ differ`;
            return o.trace ? `
def edit_script(a, b):${fill}
    i, j, edits = m, n, []  #@ walk
    while i or j:
        if i and j and a[i - 1] == b[j - 1]:  #@ keep
            edits.append(f"keep {a[i - 1]}")  #@ keep
            i, j = i - 1, j - 1  #@ keep
        elif i and j and dp[i][j] == dp[i - 1][j - 1] + 1:  #@ replace
            edits.append(f"replace {a[i - 1]} with {b[j - 1]}")  #@ replace
            i, j = i - 1, j - 1  #@ replace
        elif i and dp[i][j] == dp[i - 1][j] + 1:  #@ delete
            edits.append(f"delete {a[i - 1]}")  #@ delete
            i -= 1  #@ delete
        else:
            edits.append(f"insert {b[j - 1]}")  #@ insert
            j -= 1  #@ insert
    return edits[::-1]  #@ done

print(edit_script(${py(v.a)}, ${py(v.b)}))` : `
def edit_distance(a, b):${fill}
    return dp[m][n]  #@ done

print(edit_distance(${py(v.a)}, ${py(v.b)}))`;
        },

        "table/lps": (o, v) => `
def longest_palindrome_subseq(s):
    n = len(s)
    dp = [[0] * n for _ in range(n)]  #@ init
    for i in range(n - 1, -1, -1):
        dp[i][i] = 1  #@ single
        for j in range(i + 1, n):
            if s[i] == s[j]:  #@ match
                dp[i][j] = dp[i + 1][j - 1] + 2  #@ match
            else:
                dp[i][j] = max(dp[i + 1][j], dp[i][j - 1])  #@ differ
    return dp[0][n - 1]  #@ done

print(longest_palindrome_subseq(${py(v.s)}))`
    };

    const COST = {
        "tree/stairs": (o) => (o.memo ? ["O(n)", "O(n)"] : ["O(1.618^n)", "O(n) for the call stack"]),
        "row/stairs": (o) => ["O(n)", o.rolling ? "O(1)" : "O(n)"],
        "row/robber": () => ["O(n)", "O(n), or O(1) with two variables"],
        "row/kadane": () => ["O(n)", "O(1)"],
        "row/coins": () => ["O(amount × coins)", "O(amount)"],
        "row/partition": () => ["O(numbers × target)", "O(target)"],
        "row/direction": () => ["O(target) per number", "O(target)"],
        "row/count": () => ["O(target × numbers)", "O(target)"],
        "row/lis": () => ["O(n²)", "O(n)"],
        "row/wordbreak": () => ["O(length × words × word length)", "O(length)"],
        "table/paths": () => ["O(rows × columns)", "O(rows × columns), or one row"],
        "table/obstacles": () => ["O(rows × columns)", "O(rows × columns), or one row"],
        "table/minpath": () => ["O(rows × columns)", "O(rows × columns), or one row"],
        "table/knapsack": () => ["O(items × capacity)", "O(items × capacity), or one row"],
        "table/lcs": () => ["O(m × n)", "O(m × n), or two rows"],
        "table/edit": () => ["O(m × n)", "O(m × n), or two rows"],
        "table/lps": () => ["O(n²)", "O(n²)"]
    };

    const LEETCODE = {
        "tree/stairs": "climbing-stairs",
        "row/stairs": "climbing-stairs",
        "row/robber": "house-robber",
        "row/kadane": "maximum-subarray",
        "row/coins": "coin-change",
        "row/partition": "partition-equal-subset-sum",
        "row/count": (o) => (o.loop === "target" && !o.split ? "combination-sum-iv" : "coin-change-ii"),
        "row/lis": "longest-increasing-subsequence",
        "row/wordbreak": "word-break",
        "table/paths": "unique-paths",
        "table/obstacles": "unique-paths-ii",
        "table/minpath": "minimum-path-sum",
        "table/lcs": "longest-common-subsequence",
        "table/edit": "edit-distance",
        "table/lps": "longest-palindromic-subsequence"
    };

    const LESSONS = {
        "tree/stairs": "20_climbing_stairs_leetcode_70_python",
        "row/stairs": "20_climbing_stairs_leetcode_70_python",
        "row/robber": "42_house_robber_leetcode_198_python",
        "row/kadane": "14_maximum_subarray_leetcode_53_python",
        "row/coins": "61_coin_change_leetcode_322_python",
        "row/lis": "60_longest_increasing_subsequence_leetcode_300_python",
        "row/wordbreak": "35_word_break_leetcode_139_python",
        "table/paths": "19_unique_paths_leetcode_62_python",
        "table/lcs": "75_longest_common_subsequence_leetcode_1143_python"
    };

    function py(value) {
        if (Array.isArray(value)) return `[${value.map(py).join(", ")}]`;
        return typeof value === "string" ? `"${value}"` : String(value);
    }

    function listing(id, options, values) {
        const lines = LISTINGS[id](options || {}, values || inputs.example(id)).replace(/^\n/, "").split("\n").map((raw) => {
            const [text, tags] = raw.split(/\s*#@ /);
            return {
                text,
                tags: tags ? tags.trim().split(/\s+/) : []
            };
        });
        const slug = LEETCODE[id];
        const [time, space] = COST[id](options || {});
        return {
            lines,
            source: lines.map((line) => line.text).join("\n") + "\n",
            time,
            space,
            leetcode: slug ? `https://leetcode.com/problems/${typeof slug === "function" ? slug(options || {}) : slug}/` : null,
            lesson: LESSONS[id] ? `/courses/algorithms_and_data_structures/lessons/${LESSONS[id]}.html` : null
        };
    }

    const api = {
        listing
    };
    if (typeof window !== "undefined") window.DPCode = api;
    if (typeof module !== "undefined" && module.exports) module.exports = api;
})();