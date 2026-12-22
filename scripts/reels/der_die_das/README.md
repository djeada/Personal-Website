# Der Die Das quiz reel

A 21.6 s beat-the-clock quiz for the [Der Die Das Game](../../../src/tools/der_die_das/):
**wrong article, wrong word**. Five German nouns change meaning with their article.
Each round asks for one meaning (*See*, the lake), a big 3-2-1 counts down, then the
answer's colour floods the screen, *der* fills the slot and the twist appears:
*die See = the sea*. The outro recaps all five, asks "How many did you get?", closes
on *Play 6,000 nouns free* with the link and fades back into the first frame, so the
reel loops.

Nothing here is a one-off renderer. The video is a job for VideoGenome's reusable
[`social.quiz-challenge`](https://github.com/djeada/VideoGenome/tree/main/templates/social/quiz-challenge)
template (genome `quiz-challenge`, scene `scene.quiz-challenge`). This folder holds
only what is specific to this app:

| file | what it is |
| --- | --- |
| [`brief.txt`](./brief.txt) | The brief. Every word, answer, translation and reason on screen is copied from it |
| [`job.json`](./job.json) | The filled template (`videogenome validate` checks it) |
| [`render.sh`](./render.sh) | Renders every format into `../out/der_die_das/` (gitignored) |

[`tests/der_die_das/reel.test.js`](../../../tests/der_die_das/reel.test.js) checks
every fact on screen against `words.json`: each noun is a homograph with one article per
meaning, each answer is the article of the meaning the hint asks for, and each twist
names the other article with its own meaning. It also checks the 6,000-noun claim and
the canonical link. If the word data changes, `npm run test:der-die-das` fails before a
wrong reel is posted.

## Render

Install VideoGenome once (Python 3.10+, FFmpeg, `fonts-inter`):

```bash
pip install 'videogenome[procedural,browser] @ git+https://github.com/djeada/VideoGenome'
playwright install chromium-headless-shell
```

Then:

```bash
scripts/reels/der_die_das/render.sh          # 9:16, 16:9 and 1:1 (~3 min)
scripts/reels/der_die_das/render.sh 9x16     # one format
```

Each format writes, in `scripts/reels/out/der_die_das/`:

| file | use |
| --- | --- |
| `der-die-das.9x16.mp4` | Reels, Shorts, TikTok, with ticks, chimes and the music bed (-14 LUFS) |
| `der-die-das.9x16.silent.mp4` | The same picture with no audio, to post with in-app trending sound |
| `der-die-das.16x9.mp4`, `.1x1.mp4` | YouTube or the site, and square feeds |
| `*.poster.jpg` | Cover frame: the "Wrong article, wrong word" hook over the boxes |
| `*.contact.jpg`, `*.review.html` | The countdown, each reveal with its twist and the outro on one sheet; gates and receipt |

The loudness, true-peak and dead-picture gates are measured on every render. The
`answer_accuracy` and `claims_review` gates stay `not_evaluated` until a person
checks them. Add their ids to `approved_gates` in `job.json` once someone has.

To make another reel, copy `brief.txt`, change the five words, hints and twists, and run
`videogenome create social.quiz-challenge --pipeline procedural-writer --brief "$(cat brief.txt)" -o job.json`,
or edit `job.json` by hand. Then update the test so the new facts are checked too.

## Posting

Why this format: every viewer plays along and gets a score (comments: "3/5, Steuer got
me"), the twist teaches something even fluent speakers mix up (shares), the 1.6 s
countdown and the loop earn rewatches, and the recap card is a cheat sheet (saves).

* **Cover:** the poster frame. The hook is legible as a thumbnail and on the first frame.
* **Title (YouTube):** `Wrong Article, Wrong Word: German Der Die Das Quiz (5 Nouns)`
* **Caption:** `Wrong article = wrong word. 5 German nouns that change meaning with der, die or das. Comment your score 👇 #learngerman #germanarticles #derdiedas #deutschlernen #germangrammar`
* **Pinned comment:** `der See is a lake, die See is the sea. Practise 6,000 nouns free: adamdjellouli.com/tools/der_die_das`
* **Sound:** post the mastered cut first. On TikTok or Reels, try the silent cut under
  a trending sound as a second post and compare retention.
* **Series:** the template takes any five nouns; homographs, false friends and
  "even Germans argue" nouns (*der/das Joghurt*) each make an episode from one brief.
