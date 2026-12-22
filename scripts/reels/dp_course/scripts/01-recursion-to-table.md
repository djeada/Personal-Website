# Section 1: From recursion to a table

Target length 4:40, about 630 spoken words. Read each beat as one take and leave a clear pause before the next one.

The running examples are Climbing Stairs, used for the recursion tree, the memo and the table, then House Robber for take or skip, and Maximum Subarray for the "best ending here" state. Problem statements on screen are short paraphrases, not LeetCode's text.

"Tool" shots are filmed on the DP Lab page. "Card" shots are drawn by the video overlay: a problem statement, a code panel or a checklist on top of the dimmed page.

## Beat 1

On screen (card): "A staircase with n steps. Each move climbs 1 or 2 steps. In how many different ways can you reach the top?" Then a five-step staircase with its eight ways listed beside it: 1+1+1+1+1, 1+1+1+2, 1+1+2+1, 1+2+1+1, 2+1+1+1, 1+2+2, 2+1+2, 2+2+1.

Dynamic programming has a reputation as the hardest topic on LeetCode. It isn't magic, though. It's recursion that refuses to do the same work twice, and in three short parts you'll learn to write it on purpose. Start with Climbing Stairs. You climb n steps, one or two at a time, and count the different ways to reach the top. For five steps, there are eight.

## Beat 2

On screen (card): the last move of every way lights up. Five ways arrive from step 4 with a 1, and three arrive from step 3 with a 2. The formula "ways(n) = ways(n − 1) + ways(n − 2)" types in, then "ways(0) = ways(1) = 1".

Don't try to list them all. Look at the last move instead. You reached step five either from step four, with one step, or from step three, with two. Those two groups never overlap, and together they cover everything. So the ways to reach five are the ways to reach four plus the ways to reach three. Add the smallest cases, one way to stand at the bottom and one way to reach step one, and the recursion is complete.

## Beat 3

On screen (tool): DP Lab, Tree mode, ways(6). The tree grows one call at a time. Repeated calls share a tint: ways(3) appears three times and ways(2) five times. The call counter stops at 25. Then a readout: "n = 40: 331,160,281 calls".

Here's that recursion running for six steps. Watch the colors. Ways of three is computed three separate times, ways of two five times, and every copy rebuilds its whole subtree. Six steps cost twenty-five calls. The tree grows by more than half with every extra step, so forty steps take over three hundred and thirty million calls. And there are only forty-one different questions in there.

## Beat 4

On screen (tool): the same tree with the memo switched on. Each value is computed once and written into a notebook row under the tree. Every repeat becomes a grey leaf that reads the notebook. The counter stops at 11. Readout: "n = 40: 79 calls".

That gap between calls and questions is the whole idea of dynamic programming. Keep a notebook. The first time you compute ways of k, write it down. Every later time, read it instead of recursing. Now each value is computed once, the tree collapses, and forty steps take seventy-nine calls instead of three hundred million. That's memoization, or top-down DP.

## Beat 5

On screen (card, then tool): the memo code panel. Then Row mode: cells 0 to 6 fill left to right, each with two arrows from the cells it reads. Then the row shrinks to two variables that slide along, with the second code panel.

```python
from functools import cache

@cache
def ways(n):
    if n <= 1:
        return 1
    return ways(n - 1) + ways(n - 2)
```

```python
def ways(n):
    prev2, prev1 = 1, 1
    for _ in range(n - 1):
        prev2, prev1 = prev1, prev1 + prev2
    return prev1
```

In Python, one decorator adds the notebook. You can also turn it around and fill the notebook from the bottom: start with the base cases and walk upward, each cell reading the two before it. That's tabulation, or bottom-up DP. There's no recursion and no stack limit. And since each cell only looks two back, two variables are enough.

## Beat 6

On screen (card): the recipe builds line by line: "1. State: what dp[i] means, in one sentence", "2. Transition: look at the last decision", "3. Base cases", "4. Order, and which cell holds the answer".

Every problem in this video follows the same four steps. First, the state: say in one sentence what dp of i means. Here, it's the number of ways to reach step i. Second, the transition: look at the last decision, and add up or take the best of its options. Third, the base cases. Fourth, the order: fill each cell after the cells it reads, and know which cell holds the answer.

## Beat 7

On screen (card, then tool): "A row of houses with money inside. You can't rob two neighbors. What is the most you can take?" Houses 2, 7, 9, 3, 1. The row fills 2, 7, 11, 11, 12. At each house, one arrow from i − 1 is labelled "skip" and one from i − 2 is labelled "rob", and the winner lights up. Then a small card: the houses in a circle, run twice.

Let's use the steps on House Robber. You can't rob two neighboring houses, so what's the most you can take? State: the best total from the first i houses. Last decision: rob house i, or skip it. Skip it, and you keep the best up to the house before. Rob it, and you add its money to the best from two houses back. Take the larger: two, seven, eleven, eleven, twelve. If the houses stand in a circle, run it twice, once without the first house and once without the last.

## Beat 8

On screen (tool, then card): Maximum Subarray on −2, 1, −3, 4, −1, 2, 1, −5, 4. A "best ending here" row fills −2, 1, −2, 4, 3, 5, 6, 1, 5, and a separate best-so-far marker stops at 6. Then the code panel.

```python
cur = best = nums[0]
for x in nums[1:]:
    cur = max(x, cur + x)
    best = max(best, cur)
```

Sometimes the obvious state doesn't work. Maximum Subarray wants the largest sum of a contiguous piece, and that piece could end anywhere. So define the state as the best sum ending exactly at i. That piece either extends the one ending just before, or starts fresh at i. Keep a separate best, because the answer is the largest of these, not the last one. That's Kadane's algorithm, and it's DP too.

## Beat 9

On screen (card): "number of ways", "minimum or maximum" and "is it possible" stack up next to "the same smaller questions repeat". Then a teaser: the row's labels change from "step" to "amount", 0 to 11.

So how do you spot DP in a statement? It asks for a number of ways, a minimum or maximum, or whether something is possible, and the choices lead back to the same smaller questions. When you see that, write the four steps. Next, the index stops being a position and becomes an amount, like money or capacity, and the order of two loops decides what you're counting.
