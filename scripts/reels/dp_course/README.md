# Dynamic Programming for LeetCode

The second long-form video: three sections of at most five minutes, a vertical reel per section, and the joined full video. The plan is in [PLAN.md](./PLAN.md), the task list in [TASKS.md](./TASKS.md), the scripts in [`scripts/`](./scripts/), and the narration-only sheet for recording in [RECORDING.md](./RECORDING.md) (`python3 recording_sheet.py scripts` regenerates it).

Everything is filmed on DP Lab ([`src/tools/dynamic_programming/`](../../../src/tools/dynamic_programming/)) and, in part 3, the site's diff tool. The renderer is the Graphs course's, run with `--course dp_course` ([../graphs_course/README.md](../graphs_course/README.md) documents shots, cards and flags):

```bash
node scripts/reels/graphs_course/build.js 01 --course dp_course --list            # beat timings (Kokoro scratch voice)
node scripts/reels/graphs_course/build.js 01 --course dp_course --stills 20,60     # framing check
node scripts/reels/graphs_course/build.js 01 --course dp_course                    # scratch-voice draft
node scripts/reels/graphs_course/build.js 01 --course dp_course --voice scripts/reels/dp_course/voice/01-recursion-to-table.mp3 --silence-min 2
node scripts/reels/graphs_course/reel.js 01 --course dp_course                     # vertical reel
node scripts/reels/graphs_course/join.js --course dp_course                        # full video + chapters.txt
```

Outputs go to `scripts/reels/out/dp-course/` and working files to `scripts/reels/frames/dp-course/` (both gitignored). Recorded takes go in `voice/` (gitignored), named after the scripts.

- `course.json`: the title (also the kicker on title cards), the output folder slug and the full video's file name.
- `pages.js`: DP Lab helpers. `dp(query)` is a page, `steps(from, until, count)` steps the precomputed run evenly between two cues and never past its end.
- `sections/01–03.js`: one entry per beat. The DP Lab step counts each one relies on are in `STEPS` at the top of the file.
- `reels/01–03.js`: "331 million calls, or 79", "Swap two loops, count something else" and "horse → ros in three edits".

**After recording.** Drop the takes in `voice/` as `01-recursion-to-table.mp3`, `02-knapsack-and-loop-order.mp3` and `03-grids-strings-cheat-sheet.mp3`. In take 3 beats 8 and 9 run together, so that one gets an extra boundary at 300.27 s. Keep the voice at 100%: slowing it (tried with rubberband at 80%) sounds robotic.

```bash
b="node scripts/reels/graphs_course/build.js"; v=scripts/reels/dp_course/voice
$b 01 --course dp_course --voice $v/01-recursion-to-table.mp3 --silence-min 2
$b 02 --course dp_course --voice $v/02-knapsack-and-loop-order.mp3 --silence-min 2
$b 03 --course dp_course --voice $v/03-grids-strings-cheat-sheet.mp3 --silence-min 2 --split-at 300.27
node scripts/reels/graphs_course/join.js --course dp_course
```

Then copy the new `chapters.txt` into `out/dp-course/youtube-description.txt`.
