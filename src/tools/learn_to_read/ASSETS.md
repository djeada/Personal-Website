# Phonics Adventure assets

| Path | What it is | Source and licence |
| --- | --- | --- |
| `assets/finn.webp` | Finn the fox, the guide | Original artwork made for this project. |
| `pics/*.webp` | Every picture card, sticker and map mark | [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) by Microsoft, colour vector version, MIT licence. Drawn at 512 px and recentred on equal square canvases by `scripts/phonics/fetch_pictures.py`. |
| `audio/en/*.mp3` | English words, letter names, instructions, sentences and stories | Recorded with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), voice `af_heart`, Apache-2.0. |
| `audio/de/*.mp3` | German words, letter names, instructions, sentences and stories | Recorded with [kikiri-tts/kikiri-german-victoria](https://huggingface.co/kikiri-tts/kikiri-german-victoria), a Kokoro fine-tune, Apache-2.0. |
| `audio/ar/*.mp3` | Arabic words, letter names, instructions, sentences and stories | Recorded with [Chatterbox Multilingual](https://github.com/resemble-ai/chatterbox) by Resemble AI, MIT licence. Lone words and letter names are recorded before a short carrier sentence, cut at the pause, and checked letter by letter with [wav2vec2-large-xlsr-53-arabic](https://huggingface.co/jonatasgrosman/wav2vec2-large-xlsr-53-arabic) (Apache-2.0, used only while recording). |
| `audio/manifest.js` | Clip file names, lengths and word timings for sentences and stories. Missing-word clips (`cz:`) are the sentence recordings with the answer word silenced. | Written by `scripts/phonics/generate_audio.py`. |

All pictures come from one illustration family on purpose, so cards keep the same size and style. Add a new word by naming its picture in `content.js` (and in `fetch_pictures.py` if it is new), then run both scripts. The audio script records only clips whose text changed and checks each clip with Whisper.

The game plays clips through the Web Audio API (one shared context, unlocked by the first tap) and skips any clip that is not ready within 1.5 seconds, so blocked or slow audio never holds up a task.

The German and Arabic pages and everything under `worksheets/` (letter sheets, name tracing, little books) are built from `index.html`, `strings.js` and `content.js`. After changing any of them, or `scripts/phonics/pages.json`, run `node scripts/phonics/build_pages.mjs`. Do not edit `de/`, `ar/` or `worksheets/` by hand.
