# Section 2: Knapsack: coins, subsets and loop order

Target length 4:40, about 630 spoken words. Read each beat as one take and leave a clear pause before the next one.

The running examples are Coin Change with coins 1, 3, 4 and amount 6, Partition Equal Subset Sum with 1, 5, 11, 5, and Coin Change II next to Combination Sum IV, both on 1, 2, 3 with target 4. All tool shots are DP Lab in Row mode. Problem statements on screen are short paraphrases, not LeetCode's text.

## Beat 1

On screen (card): "Coins of value 1, 3 and 4. Make 6 with as few coins as possible." The greedy attempt plays: 4, then 1, then 1, three coins, which is crossed out. Then 3 + 3, two coins.

Coin Change. You get coin values and an amount, and you want the fewest coins that add up to it. The natural move is greedy: always take the biggest coin that fits. With coins of one, three and four, and an amount of six, greedy takes four, then one, then one. Three coins. But three plus three is two. Taking the best-looking coin now can block a better answer later, so we have to try every choice.

## Beat 2

On screen (tool): DP Lab, Row mode, Coin Change preset. Cells 0 to 6. Cell 0 holds 0 and the rest hold ∞. For each cell, three arrows reach back by 1, 3 and 4, and the smallest plus one wins. The row fills 0, 1, 2, 1, 1, 2, 2.

Use the four steps. State: dp of a is the fewest coins that make amount a. Last decision: which coin went in last. If it was coin c, the rest is the best way to make a minus c, so dp of a is one plus the smallest of those. Base case: zero coins make zero. Every other cell starts at infinity, meaning not possible yet. Fill upward, and dp of six is two.

## Beat 3

On screen (card): the code panel, with float("inf") and the final -1 highlighted.

```python
def coin_change(coins, amount):
    INF = float("inf")
    dp = [0] + [INF] * amount
    for coin in coins:
        for a in range(coin, amount + 1):
            dp[a] = min(dp[a], dp[a - coin] + 1)
    return dp[amount] if dp[amount] != INF else -1
```

Here it is in code. If the amount can't be made, its cell stays at infinity, and the problem wants minus one. That's the pattern for every minimum or maximum question: start unreachable states at infinity, take a min or a max, and translate infinity at the end. It runs in coins times amount, which is why the amounts in these problems stay small.

## Beat 4

On screen (card, then tool): "Can these numbers be split into two groups with equal sums?" 1, 5, 11, 5. The total is 22, so the target is 11. Then a Boolean row from 0 to 11. Each number lights new reachable cells, and cell 11 ends true.

Now each item may be used only once. Partition Equal Subset Sum: can you split the numbers into two groups with the same sum? The total is twenty-two, so the real question is whether some subset adds up to eleven. That's a true-or-false table, where cell s says whether some subset makes s. Each number either joins a subset or it doesn't. One, five, eleven, five, and eleven lights up.

## Beat 5

On screen (tool): the Direction preset, with a single number 2 and target 4. Upward sweep: cell 2 turns true, then cell 4 reads that new cell 2 and turns true, flagged "2 used twice". Downward sweep: cell 4 reads cell 2 before it changes and stays false.

Careful, though. Both problems use the same one-dimensional row, and only the loop direction tells them apart. Suppose the only number is two. Sweep upward, and cell two turns true, then cell four reads that fresh cell two and turns true as well. You've used the two twice. Sweep downward, and cell four reads cell two before this number touched it. So if each item is used once, loop down. If items can be reused, loop up, which is exactly what Coin Change did.

## Beat 6

On screen (card): the partition code, with the downward range highlighted.

```python
def can_partition(nums):
    total = sum(nums)
    if total % 2:
        return False
    target = total // 2
    reach = [True] + [False] * target
    for x in nums:
        for s in range(target, x - 1, -1):
            reach[s] = reach[s] or reach[s - x]
    return reach[target]
```

Here's partition with that downward loop. An odd total can't be split, so it returns early. Notice that it's the same shape as Coin Change, with or instead of min. Whether the question is possible, fewest, most or how many, the shape stays the same. Only the way you combine the options changes.

## Beat 7

On screen (card): two cards side by side, "Coin Change II: how many combinations make the amount?" and "Combination Sum IV: how many sequences add up to the target?" The same input sits under both: 1, 2, 3 and target 4. The answers are 4 and 7. The left card lists 1+1+1+1, 1+1+2, 2+2 and 1+3, and the right card lists all seven orderings.

Counting ways has one more trap. These two problems look the same: numbers you can reuse, and you count the ways to reach a target. With one, two and three, and a target of four, the first answer is four and the second is seven. The difference is order. One plus three and three plus one are the same combination, but they're two different sequences.

## Beat 8

On screen (tool): the Count preset, split view, with two rows filling side by side. Left, items outside: the row is swept once per number and ends 1, 1, 2, 3, 4. Right, target outside: each cell sums over every last number and ends 1, 1, 2, 4, 7. Cell 0 holds 1 in both, labelled "the empty way".

The code differs only in which loop is outside. Put the items outside, and you decide how many ones, then how many twos, then how many threes, so each combination is built exactly once. Put the target outside, and each cell sums over every possible last number, so every order counts. In both, dp of zero is one. There's exactly one way to make nothing, and every count grows from it.

## Beat 9

On screen (card): a checklist builds: "fewest or most → ∞ and min or max", "how many → add, dp[0] = 1", "possible → or", "used once → loop down", "reusable → loop up", "order doesn't matter → items outside", "order matters → target outside".

So: fewest or most means infinity, plus a min or a max. How many means addition, starting from one way to do nothing, often with a modulo. Possible means or. If each item is used once, loop down. If it's reusable, loop up. And when order doesn't matter, the items go outside. Next, we add a second dimension: grids, and problems with two strings.
