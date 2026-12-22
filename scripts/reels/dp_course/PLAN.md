# Dynamic Programming for LeetCode: video plan

The second full-length video, after Graphs for LeetCode. It teaches the dynamic programming you actually need for LeetCode, in three sections of at most five minutes each (about 14 minutes in total). As with the graphs video, each section is a standalone video with its own vertical reel, and the three sections joined together make the full video, with YouTube chapters at each section start.

## The idea

Most DP tutorials start with a definition and a Fibonacci formula. This one starts with a question you can count by hand, shows the recursion tree exploding on screen, and then shows the same tree collapsing once a notebook is added. From there, everything is one recipe used over and over:

1. **State:** say in one sentence what `dp[i]` means.
2. **Transition:** look at the last decision, and combine its options.
3. **Base cases.**
4. **Order:** fill each cell after the cells it reads, and know which cell holds the answer.

Each section adds one dimension to the table the viewer watches fill: a row indexed by position, then a row indexed by an amount, then a grid and a two-string table. The last minute is a cheat sheet that maps statement phrases to code decisions, matching the "Reading the Problem Statement" table in the notes.

The hook throughout is that **DP bugs are decisions you can see**. Loop direction, which loop is outside, dp[0] = 1 and the extra row for the empty prefix each get an animation that shows the wrong version failing, not just a rule.

## Sections

The scripts are written at about 140 words per minute. From the graphs recordings, 560 words became a 4:04 section, 611 words became 4:30, and 660 or more had to be squeezed to 4:59, so each script here is kept to about 600–640 words.

| # | Section | Length | What the viewer must leave with | LeetCode problems named |
| --- | --- | --- | --- | --- |
| 1 | From recursion to a table | 4:40 | DP is recursion that never repeats work. Climbing Stairs explodes to 331 million calls for n = 40, and a memo cuts it to 79. Then the four steps, bottom-up tables and two rolling variables. House Robber is take or skip. Kadane's state is "best ending here". | 70, 198, 213, 53 |
| 2 | Knapsack: coins, subsets and loop order | 4:40 | Greedy fails on coins 1, 3, 4. Coin Change is a row over amounts with ∞ for impossible. Each item once means looping down, reuse means looping up. Combinations put the items outside and orderings put the target outside, with dp[0] = 1. | 322, 416, 518, 377 |
| 3 | Grids, two strings and the cheat sheet | 4:40 | A grid cell is top plus left, obstacles break the "first row is all ones" habit, and min replaces plus for costs. Two strings get an (m+1) × (n+1) table on prefixes with diagonal, up and left moves. Edit Distance plus a traceback, the way a diff tool works. Then the phrase cheat sheet and what the constraints say about the state size. | 62, 63, 64, 1143, 72 |

Left for a second DP video (all in the notes, each with its own visual): Longest Increasing Subsequence with patience sorting, interval DP (palindromes, Burst Balloons), the stock state machines, DP on trees and bitmask DP. Section 3 names them in its closing line so the viewer knows where to look.

## Script format

The format is the same as the graphs course. Each script in [`scripts/`](./scripts/) is split into numbered beats, and each beat has an "On screen" line followed by the narration. "Tool" shots are filmed on the real DP Lab page. "Card" shots are drawn by the overlay: a problem statement, a code panel or a checklist on top of the dimmed page. Problem statements on screen are short paraphrases, not LeetCode's text.

Record one file per section with a clear pause between beats (your graphs takes, with 3–50 s pauses, split cleanly at a 2 s threshold). Name the files after the scripts, for example `01-recursion-to-table.mp3`, and drop them into `voice/`. [RECORDING.md](./RECORDING.md) is the narration-only sheet, generated with `python3 recording_sheet.py scripts`.

## Reels

Each reel is 35–55 seconds, vertical, and takes the single most surprising idea from its section and shows it on the tool.

| # | Reel | The idea it shows |
| --- | --- | --- |
| 1 | 331 million calls, or 79 | the Climbing Stairs call tree for n = 6 with repeated subtrees tinted, then the same tree with a memo, and both call counts for n = 40 |
| 2 | Swap two loops, count something else | coins 1, 2, 3 and target 4: items outside gives 4, target outside gives 7, with the ways listed under each |
| 3 | horse → ros in three edits | the Edit Distance table fills, then the traceback lights the path and spells out replace, delete, delete |

Alternative for reel 2, if the loop-order reel feels too abstract: "Greedy gives 3 coins. The answer is 2." (coins 1, 3, 4 and amount 6).

## Tool work needed first

There is no DP visual on the site today. The diff tool computes an LCS table internally but never draws it. The video needs a new tool, **DP Lab** at `src/tools/dynamic_programming/`, with three modes: a recursion tree, a one-dimensional row and a two-dimensional table. All three get dependency arrows, presets that match the scripts, and the same `steps=` and debug-API conventions as the graphs network mode, so the recorder can film it deterministically. The detailed list is in [TASKS.md](./TASKS.md).

## Build

The pipeline is the same as the graphs video, reused rather than copied:

1. Build DP Lab with tests, then merge and deploy it.
2. You review these scripts.
3. You record the three voice files.
4. Write the shot lists (`sections/01–03.js`) and reels (`reels/01–03.js`) against the DP Lab presets, and build with silence-detected beats, -16 LUFS voice and ducked music.
5. Join the full video and write `chapters.txt` and `youtube-description.txt`.

Output: `scripts/reels/out/dp-course/section-0N.mp4`, `reel-0N.mp4`, `dynamic-programming-for-leetcode.mp4` and `chapters.txt`.

## Before publishing

The website's notes page (`src/articles/algorithms_and_data_structures/dynamic_programming.html`) was generated before PR #32 in Algorithms-And-Data-Structures. It has none of the "Common DP Patterns" sections or the "Reading the Problem Statement" table that section 3 points to. The graphs notes page has the same gap. Both video descriptions link to these pages, so the site content has to be regenerated before either video goes public.
