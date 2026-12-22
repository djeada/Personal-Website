# Section 3: Grids, two strings and the cheat sheet

Target length 4:40, about 630 spoken words. Read each beat as one take and leave a clear pause before the next one.

The running examples are Unique Paths on a 3 × 7 grid, the obstacle and minimum-cost versions, Longest Common Subsequence on "abcde" and "ace", and Edit Distance on "horse" and "ros" with its traceback. Beat 7 also shows the site's diff tool. The second half is the cheat sheet, built row by row over short clips from all three parts. Problem statements on screen are short paraphrases, not LeetCode's text.

## Beat 1

On screen (card, then tool): "A robot starts in the top-left corner of an m × n grid and moves only right or down. How many paths reach the bottom-right corner?" Then DP Lab, Table mode, Unique Paths on 3 × 7. The first row and column fill with 1s, then each cell fills as top plus left, with two arrows, ending at 28.

Two dimensions work the same way. In Unique Paths, a robot moves only right or down, from the top-left corner of a grid to the bottom-right one. How many paths are there? State: the number of paths to cell i, j. Last move: it came from above or from the left, so add those two cells. The top row and the left column have one path each. Fill row by row, and a three by seven grid has twenty-eight.

## Beat 2

On screen (tool): the Obstacles preset. Each blocked cell holds 0, and in the first row every cell after the block stays 0, flagged "not 1". Then the Minimum Path Sum preset on [[1,3,1],[1,5,1],[4,2,1]]: each cell is its own cost plus the smaller of top and left, ending at 7.

Obstacles change one thing. A blocked cell holds zero, because no path ends there. Watch the first row: every cell after the block is zero too, so don't fill the border with ones out of habit. And if the cells have costs and you want the cheapest path, keep the same table, but take the smaller neighbor and add the cell's cost. Count with plus, and optimize with min.

## Beat 3

On screen (card, then tool): "Two strings. How long is the longest sequence of characters that appears in both, in order, but not necessarily next to each other?" "abcde" and "ace". Then the LCS preset: the empty table, with row 0 and column 0 labelled "empty prefix".

The second big shape has two strings. Longest Common Subsequence asks for the longest sequence of characters that appears in both, in order, but not necessarily side by side. For a b c d e and a c e, it's three. The state works on prefixes: dp of i, j is the answer for the first i characters of one string and the first j of the other. Add a row and a column of zeros for the empty prefix.

## Beat 4

On screen (tool): the LCS table fills row by row. On a match, a diagonal arrow and "+1". Otherwise, arrows from above and from the left, and the larger one wins. The bottom-right cell reads 3.

Now look at the last character of both prefixes. If they match, use them both: one plus the diagonal cell. If they don't, at least one of them isn't in the answer, so drop one, and take the better of the cell above and the cell to the left. That gives three moves, diagonal, up and left, and the bottom-right corner holds the answer.

## Beat 5

On screen (card, then tool): "Turn one word into another using inserts, deletes and replacements. What is the fewest number of operations?" horse → ros. Then the Edit Distance preset: the borders count 0 to 5 down and 0 to 3 across, and the table fills to 3.

Almost every two-string problem is that same table with different prices. Edit Distance asks you to turn horse into ros with the fewest inserts, deletes and replacements. Matching last characters are free, so take the diagonal. Otherwise, pay one, plus the cheapest of three moves: replace is the diagonal, delete is the cell above, and insert is the cell to the left. The borders now count up, because turning i characters into nothing takes i deletes. The answer is three.

## Beat 6

On screen (card): the edit distance code, with "a[i - 1] == b[j - 1]" highlighted.

```python
def edit_distance(a, b):
    m, n = len(a), len(b)
    dp = [[0] * (n + 1) for _ in range(m + 1)]
    for i in range(m + 1):
        dp[i][0] = i
    for j in range(n + 1):
        dp[0][j] = j
    for i in range(1, m + 1):
        for j in range(1, n + 1):
            if a[i - 1] == b[j - 1]:
                dp[i][j] = dp[i - 1][j - 1]
            else:
                dp[i][j] = 1 + min(dp[i - 1][j - 1],
                                   dp[i - 1][j],
                                   dp[i][j - 1])
    return dp[m][n]
```

In code, watch the indices. The table has one extra row and one extra column, so cell i, j compares character i minus one with character j minus one. Mixing those up is the most common bug in this whole family.

## Beat 7

On screen (tool, then tool): the traceback starts at the bottom-right cell and walks back to 0, 0, lighting the path. The edits are then listed in forward order: replace h with r, keep o, delete r, keep s, delete e. Then the site's Diff tool compares two short texts, showing the removed and added lines.

When a problem asks for the actual changes, not just how many, walk back from the answer cell. At each cell, ask which neighbor produced it, and step there. Here, that reads: replace h with r, keep o, delete r, keep s, delete e. Three edits. A diff tool, like this one, does the same walk on a longest-common-subsequence table, line by line.

## Beat 8

On screen (card + clips): the cheat sheet builds row by row over short clips from all three parts: "how many ways → add, dp[0] = 1", "fewest or most → ∞ and min or max", "is it possible → or", "can't take neighbors → rob or skip", "contiguous maximum → best ending here", "used once → loop down, reusable → loop up", "order doesn't matter → items outside", "two strings → (m+1) × (n+1) table on prefixes", "return the actual answer → walk back".

Let's put everything on one page, as phrases you'll read in problem statements. How many ways: add, starting from one. Fewest or most: infinity, and min or max. Is it possible: or. Can't take neighbors: rob or skip. Contiguous maximum: best ending here. Used once, loop down, and reusable, loop up. Order doesn't matter: items outside. Two strings: a table on prefixes. Return the actual answer: walk back.

## Beat 9

On screen (card): the constraint rows: "n ≤ 20 → bitmask DP", "n ≤ 500 → O(n³), interval DP", "n up to a few thousand → O(n²)", "n ≥ 10⁵ → O(n) or O(n log n)". Then the four steps from part 1, and a closing card with a link to the notes.

The constraints tell you how big the state can be. With up to twenty items, you can afford a state for every subset, which is bitmask DP. Up to five hundred allows n cubed, usually an interval problem. A few thousand allows n squared. A hundred thousand means one pass. Those other shapes, increasing subsequences, intervals, stock trading and trees, are in the notes linked below, and each one uses the same four steps: state, last decision, base cases and order. Thanks for watching.
