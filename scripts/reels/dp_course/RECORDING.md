# Dynamic Programming for LeetCode: recording sheet

Narration only, all three sections. Record one file per section, named like the heading (for example `01-recursion-to-table.mp3`), and put it in `voice/`. Read each beat as one take and leave a clear pause before the next beat; the renderer cuts the recording on those pauses. If you stumble, pause, then restart the whole beat. The beat headings are for you, don't read them.

Shots, code panels and on-screen text are in the full scripts in `scripts/`. This sheet is generated from them by `python3 recording_sheet.py scripts`, so edit the scripts, not this file.

## 01-recursion-to-table: From recursion to a table

About 633 words, roughly 4.5 minutes.

**Beat 1.** Dynamic programming has a reputation as the hardest topic on LeetCode. It isn't magic, though. It's recursion that refuses to do the same work twice, and in three short parts you'll learn to write it on purpose. Start with Climbing Stairs. You climb n steps, one or two at a time, and count the different ways to reach the top. For five steps, there are eight.

**Beat 2.** Don't try to list them all. Look at the last move instead. You reached step five either from step four, with one step, or from step three, with two. Those two groups never overlap, and together they cover everything. So the ways to reach five are the ways to reach four plus the ways to reach three. Add the smallest cases, one way to stand at the bottom and one way to reach step one, and the recursion is complete.

**Beat 3.** Here's that recursion running for six steps. Watch the colors. Ways of three is computed three separate times, ways of two five times, and every copy rebuilds its whole subtree. Six steps cost twenty-five calls. The tree grows by more than half with every extra step, so forty steps take over three hundred and thirty million calls. And there are only forty-one different questions in there.

**Beat 4.** That gap between calls and questions is the whole idea of dynamic programming. Keep a notebook. The first time you compute ways of k, write it down. Every later time, read it instead of recursing. Now each value is computed once, the tree collapses, and forty steps take seventy-nine calls instead of three hundred million. That's memoization, or top-down DP.

**Beat 5.** In Python, one decorator adds the notebook. You can also turn it around and fill the notebook from the bottom: start with the base cases and walk upward, each cell reading the two before it. That's tabulation, or bottom-up DP. There's no recursion and no stack limit. And since each cell only looks two back, two variables are enough.

**Beat 6.** Every problem in this video follows the same four steps. First, the state: say in one sentence what dp of i means. Here, it's the number of ways to reach step i. Second, the transition: look at the last decision, and add up or take the best of its options. Third, the base cases. Fourth, the order: fill each cell after the cells it reads, and know which cell holds the answer.

**Beat 7.** Let's use the steps on House Robber. You can't rob two neighboring houses, so what's the most you can take? State: the best total from the first i houses. Last decision: rob house i, or skip it. Skip it, and you keep the best up to the house before. Rob it, and you add its money to the best from two houses back. Take the larger: two, seven, eleven, eleven, twelve. If the houses stand in a circle, run it twice, once without the first house and once without the last.

**Beat 8.** Sometimes the obvious state doesn't work. Maximum Subarray wants the largest sum of a contiguous piece, and that piece could end anywhere. So define the state as the best sum ending exactly at i. That piece either extends the one ending just before, or starts fresh at i. Keep a separate best, because the answer is the largest of these, not the last one. That's Kadane's algorithm, and it's DP too.

**Beat 9.** So how do you spot DP in a statement? It asks for a number of ways, a minimum or maximum, or whether something is possible, and the choices lead back to the same smaller questions. When you see that, write the four steps. Next, the index stops being a position and becomes an amount, like money or capacity, and the order of two loops decides what you're counting.

## 02-knapsack-and-loop-order: Knapsack: coins, subsets and loop order

About 622 words, roughly 4.4 minutes.

**Beat 1.** Coin Change. You get coin values and an amount, and you want the fewest coins that add up to it. The natural move is greedy: always take the biggest coin that fits. With coins of one, three and four, and an amount of six, greedy takes four, then one, then one. Three coins. But three plus three is two. Taking the best-looking coin now can block a better answer later, so we have to try every choice.

**Beat 2.** Use the four steps. State: dp of a is the fewest coins that make amount a. Last decision: which coin went in last. If it was coin c, the rest is the best way to make a minus c, so dp of a is one plus the smallest of those. Base case: zero coins make zero. Every other cell starts at infinity, meaning not possible yet. Fill upward, and dp of six is two.

**Beat 3.** Here it is in code. If the amount can't be made, its cell stays at infinity, and the problem wants minus one. That's the pattern for every minimum or maximum question: start unreachable states at infinity, take a min or a max, and translate infinity at the end. It runs in coins times amount, which is why the amounts in these problems stay small.

**Beat 4.** Now each item may be used only once. Partition Equal Subset Sum: can you split the numbers into two groups with the same sum? The total is twenty-two, so the real question is whether some subset adds up to eleven. That's a true-or-false table, where cell s says whether some subset makes s. Each number either joins a subset or it doesn't. One, five, eleven, five, and eleven lights up.

**Beat 5.** Careful, though. Both problems use the same one-dimensional row, and only the loop direction tells them apart. Suppose the only number is two. Sweep upward, and cell two turns true, then cell four reads that fresh cell two and turns true as well. You've used the two twice. Sweep downward, and cell four reads cell two before this number touched it. So if each item is used once, loop down. If items can be reused, loop up, which is exactly what Coin Change did.

**Beat 6.** Here's partition with that downward loop. An odd total can't be split, so it returns early. Notice that it's the same shape as Coin Change, with or instead of min. Whether the question is possible, fewest, most or how many, the shape stays the same. Only the way you combine the options changes.

**Beat 7.** Counting ways has one more trap. These two problems look the same: numbers you can reuse, and you count the ways to reach a target. With one, two and three, and a target of four, the first answer is four and the second is seven. The difference is order. One plus three and three plus one are the same combination, but they're two different sequences.

**Beat 8.** The code differs only in which loop is outside. Put the items outside, and you decide how many ones, then how many twos, then how many threes, so each combination is built exactly once. Put the target outside, and each cell sums over every possible last number, so every order counts. In both, dp of zero is one. There's exactly one way to make nothing, and every count grows from it.

**Beat 9.** So: fewest or most means infinity, plus a min or a max. How many means addition, starting from one way to do nothing, often with a modulo. Possible means or. If each item is used once, loop down. If it's reusable, loop up. And when order doesn't matter, the items go outside. Next, we add a second dimension: grids, and problems with two strings.

## 03-grids-strings-cheat-sheet: Grids, two strings and the cheat sheet

About 628 words, roughly 4.5 minutes.

**Beat 1.** Two dimensions work the same way. In Unique Paths, a robot moves only right or down, from the top-left corner of a grid to the bottom-right one. How many paths are there? State: the number of paths to cell i, j. Last move: it came from above or from the left, so add those two cells. The top row and the left column have one path each. Fill row by row, and a three by seven grid has twenty-eight.

**Beat 2.** Obstacles change one thing. A blocked cell holds zero, because no path ends there. Watch the first row: every cell after the block is zero too, so don't fill the border with ones out of habit. And if the cells have costs and you want the cheapest path, keep the same table, but take the smaller neighbor and add the cell's cost. Count with plus, and optimize with min.

**Beat 3.** The second big shape has two strings. Longest Common Subsequence asks for the longest sequence of characters that appears in both, in order, but not necessarily side by side. For a b c d e and a c e, it's three. The state works on prefixes: dp of i, j is the answer for the first i characters of one string and the first j of the other. Add a row and a column of zeros for the empty prefix.

**Beat 4.** Now look at the last character of both prefixes. If they match, use them both: one plus the diagonal cell. If they don't, at least one of them isn't in the answer, so drop one, and take the better of the cell above and the cell to the left. That gives three moves, diagonal, up and left, and the bottom-right corner holds the answer.

**Beat 5.** Almost every two-string problem is that same table with different prices. Edit Distance asks you to turn horse into ros with the fewest inserts, deletes and replacements. Matching last characters are free, so take the diagonal. Otherwise, pay one, plus the cheapest of three moves: replace is the diagonal, delete is the cell above, and insert is the cell to the left. The borders now count up, because turning i characters into nothing takes i deletes. The answer is three.

**Beat 6.** In code, watch the indices. The table has one extra row and one extra column, so cell i, j compares character i minus one with character j minus one. Mixing those up is the most common bug in this whole family.

**Beat 7.** When a problem asks for the actual changes, not just how many, walk back from the answer cell. At each cell, ask which neighbor produced it, and step there. Here, that reads: replace h with r, keep o, delete r, keep s, delete e. Three edits. A diff tool, like this one, does the same walk on a longest-common-subsequence table, line by line.

**Beat 8.** Let's put everything on one page, as phrases you'll read in problem statements. How many ways: add, starting from one. Fewest or most: infinity, and min or max. Is it possible: or. Can't take neighbors: rob or skip. Contiguous maximum: best ending here. Used once, loop down, and reusable, loop up. Order doesn't matter: items outside. Two strings: a table on prefixes. Return the actual answer: walk back.

**Beat 9.** The constraints tell you how big the state can be. With up to twenty items, you can afford a state for every subset, which is bitmask DP. Up to five hundred allows n cubed, usually an interval problem. A few thousand allows n squared. A hundred thousand means one pass. Those other shapes, increasing subsequences, intervals, stock trading and trees, are in the notes linked below, and each one uses the same four steps: state, last decision, base cases and order. Thanks for watching.
