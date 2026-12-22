# Dynamic Programming for LeetCode: tasks

Status (2026-11-16): scripts written; DP Lab, the shared renderer (`--course dp_course`), the shot lists and the reels are built; all three voice takes are recorded, rendered and joined. Phase 3 (regenerating the notes pages) is still open.

## Phase 1: DP Lab (`src/tools/dynamic_programming/`)

1. Page scaffold in the Technical Editorial style (docs/design-system.md): a canvas, a mode switch (Tree, Row, Table), a preset picker, step and play controls, and a short explainer per preset with its recurrence written the same way as in notes/dynamic_programming.md. List the tool in `src/core/tools.html` next to Graphs.
2. Shared conventions, copied from the graphs network mode so the recorder works unchanged:
   - URL: `?mode=tree|row|table&preset=…&steps=N|end`.
   - Debug API: `window.DPLab` with `load(mode, preset, options)`, `step()`, `toEnd()` and `state()`.
   - `#dp-canvas[data-state]` updated after every step, and `prefers-reduced-motion` respected.
   - Every filled cell shows arrows from the cells it read, and the current cell is highlighted.
3. **Tree mode** (part 1, reel 1): the call tree of `ways(n)` for n ≤ 7, growing one call per step. Each repeated argument gets its own tint. A `memo=1` option computes each value once, writes it into a notebook row under the tree and draws every repeat as a grey "read" leaf. Show a call counter (25 naive and 11 memo for n = 6) and a readout for n = 40 from the closed forms: 2·F(n+1) − 1 = 331,160,281 naive and 2n − 1 = 79 memo.
4. **Row mode presets:**

   | Preset | Used in | Details |
   | --- | --- | --- |
   | `stairs` | part 1 | n = 6, two arrows per cell; a `rolling=1` option collapses the row into two sliding variables |
   | `robber` | part 1 | houses 2, 7, 9, 3, 1; arrows labelled skip (i − 1) and rob (i − 2); fills 2, 7, 11, 11, 12 |
   | `kadane` | part 1 | −2, 1, −3, 4, −1, 2, 1, −5, 4; a "best ending here" row −2, 1, −2, 4, 3, 5, 6, 1, 5 plus a best-so-far marker at 6 |
   | `coins` | part 2 | coins 1, 3, 4 and amount 6; ∞ cells; three arrows per cell; fills 0, 1, 2, 1, 1, 2, 2; a greedy overlay shows 4 + 1 + 1 |
   | `partition` | part 2 | 1, 5, 11, 5 and target 11; Boolean cells; ends true |
   | `direction` | part 2 | a single number 2 and target 4; `order=up` turns cell 4 true and flags "2 used twice", `order=down` leaves it false |
   | `count` | part 2, reel 2 | 1, 2, 3 and target 4; `loop=items` fills 1, 1, 2, 3, 4 and `loop=target` fills 1, 1, 2, 4, 7; a `split=1` view shows both rows with the ways each one counted; cell 0 labelled "the empty way" |

5. **Table mode presets:**

   | Preset | Used in | Details |
   | --- | --- | --- |
   | `paths` | part 3 | 3 × 7 grid, top + left, ends at 28 |
   | `obstacles` | part 3 | a 3 × 7 grid with one block in the first row and one inside; cells after the first-row block stay 0 and are flagged "not 1" |
   | `minpath` | part 3 | [[1,3,1],[1,5,1],[4,2,1]], cost + min(top, left), ends at 7 |
   | `lcs` | part 3 | "abcde" and "ace", with row 0 and column 0 labelled "empty prefix"; a diagonal + 1 on a match, max(up, left) otherwise; ends at 3 |
   | `edit` | part 3, reel 3 | "horse" and "ros", borders 0–5 and 0–3, ends at 3; a `trace=1` option walks back and labels replace h → r, keep o, delete r, keep s, delete e |

6. Tests in `tests/dp-lab.spec.js`: every preset's final values listed above, the direction preset in both orders, both loop orders of `count`, the n = 6 call counts and the n = 40 readout, the `edit` traceback in order, and the URL `steps=` and `end` handling.

## Phase 2: renderer

7. Done: `build.js`, `reel.js` and `join.js` take `--course dp_course` (see `graphs_course/course.js` and each folder's `course.json`). Without it they build the graphs course exactly as before (same beat timings and chapters). The overlay gained a `ways` card and an ∞ glyph.
8. Write `sections/01–03.js`, keyed to the beats in `scripts/`, plus `reels/01–03.js`. Part 3, beat 7 also films `/tools/diff/` on two short texts.
9. Build to `scripts/reels/out/dp-course/`, join the full video, and write `chapters.txt` and `youtube-description.txt` (notes and DP Lab links, chapters, and the problems by part: 70, 198, 213, 53 | 322, 416, 518, 377 | 62, 63, 64, 1143, 72).

## Phase 3: before publishing

10. Regenerate the website content so that `articles/algorithms_and_data_structures/dynamic_programming.html` and `graphs.html` include the pattern guides and "Reading the Problem Statement" tables from PR #32.
