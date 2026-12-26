# Neural networks and Outclick the Oracle

The [walkthrough](https://adamdjellouli.com/tools/neural_oracle/) starts with one neuron controlling a lamp. Each chapter builds on the last, from switches through the three-symbol Oracle to language models. Everything runs locally in plain JavaScript.

## One neuron

Flip the two switches and watch the output change. Keep the inputs fixed, then change one [weight](https://adamdjellouli.com/tools/neural_oracle/#lesson-guide/weights). Try a negative weight and see how ReLU clips the result when only B is on.

## Small networks

[Add a hidden layer](https://adamdjellouli.com/tools/neural_oracle/#lesson-guide/hidden) to light the lamp when exactly one switch is on. Compare all four inputs with and without ReLU. [Train one weight](https://adamdjellouli.com/tools/neural_oracle/#lesson-guide/learning) on a fixed example. Each step halves the gap between the output and the target.

In [Symbols](https://adamdjellouli.com/tools/neural_oracle/#lesson-guide/symbols), the Oracle uses nine switches to represent three moves. Pick a symbol and compare the probabilities on the same nine inputs. Choose **Use my move** to update the history. The daily game keeps its own state.

## Language models

“The sky is” and “The grass is” both end with “is”. How can a model use the last position to predict different colors?

Choose your answer, then follow the characters into token IDs and embedding rows. In [Attention](https://adamdjellouli.com/tools/neural_oracle/#lesson-guide/attention), hide the middle word from “is” and switch between sentences. Both predictions become identical. Restore the word, select a hidden neuron and see how the final row produces twelve scores.

## Generating text

In [Generation](https://adamdjellouli.com/tools/neural_oracle/#lesson-guide/generation), append a word and a period. Check whether punctuation stops the model. In [Training](https://adamdjellouli.com/tools/neural_oracle/#lesson-guide/training), replay eight snapshots from the training run to see how the weights and predictions changed. The last two steps use an illustrative billion-parameter architecture and a scripted conversation to show how the same ideas apply to chat.

## Explore further

1. **[Oracle game](https://adamdjellouli.com/tools/neural_oracle/#lesson-play).** Pick Orbit four times, then switch to Prism. Compare **Before training** and **After training**. Both passes use the three slots from before the click. The ticks on the second set of bars mark the original predictions. Select a hidden neuron to see its incoming and outgoing connections. Game history and scoring include the new click.
2. **[Replay](https://adamdjellouli.com/tools/neural_oracle/#lesson-trace).** Replay any completed move. Without a game the lab uses a separate six-move example. Step through the nine one-hot inputs, the hidden layer, the three output probabilities and the gradient update. Use **Explain neuron** to follow a highlighted neuron into the replay. Adjust a bias in an isolated copy or inspect the original weight tables. The before/after comparison holds the input constant.
3. **[Text lab](https://adamdjellouli.com/tools/neural_oracle/#lesson-text).** Compare “The sky is” with “The grass is”. Select “is” to compare a one-hot row with its dense embedding. Inspect the attention distribution and the logits. Try different temperatures or sample a token. Step past the period to see EOS, then reset with a one-token limit. This time only the context changes.
4. **[1B parameters](https://adamdjellouli.com/tools/neural_oracle/#lesson-scale).** Change prompt length, model width and depth independently. Compare learned parameters, working values and the key-value cache. The numbers are an architecture calculation. The site does not load a billion-weight checkpoint.

Use the left and right arrow keys on lesson tabs and 1, 2 or 3 in the game. The daily challenge, result chart, habit analysis, share text, PNG score card and sound toggle are part of the game. Reduced motion disables the network pulses. If KaTeX 0.18.2 fails to load, the equations fall back to text.

## What runs

- `basics.js` computes two hidden activations, `max(0, A − B)` and `max(0, B − A)`. Their sum implements exclusive OR on binary inputs. The learning example resets the second output weight to zero and uses gradient descent on half the squared error with a learning rate of 0.5. The other five weights stay fixed.
- `symbol-scene.js` uses a separate instance of the game with three starter moves. The fixed seed makes before and after comparisons reproducible.
- `model.js` implements the daily network. The hidden layer has 9 × 8 weights and 8 biases. The output layer has 8 × 3 weights and 3 biases. Training uses tanh, softmax, cross-entropy and one gradient descent step at learning rate 0.22 after each scored pick. The first update affects only biases because all inputs and hidden activations are zero.
- `diagram.js` draws a responsive SVG from either pass over a completed move. The line thickness represents the magnitude of the input or activation multiplied by the weight. The area of the inner dot represents the magnitude of the hidden activation. `app.js` handles play, replay and the math inspector. Replay tables and equations are rendered on demand. On replay the next snapshot supplies the post-update weights, or the current game supplies them for its latest move. Each result also records a second forward pass on the same input after training.
- `decoder.js` implements a one-block causal decoder. It has 12 tokens, width 8, one attention head, fixed sinusoidal positions, two residual additions and a width-16 ReLU network. Separate embedding and output matrices contribute 96 parameters each. Attention and feed-forward contribute 256 each. There are no biases or normalization parameters. This educational model recomputes its prefix. Its four training sentences give it very limited coverage.
- `guide.js` uses the decoder’s actual forward pass, including the optional attention experiment. Blocking the middle key only for the final query preserves all three positions. The training slider reads `checkpoints.js`. Its probabilities use the same rounding as the deployed weights after each recorded update.
- `language.js` tokenizes words and periods, accepts up to eight prompt tokens and generates up to eight new tokens. It shows the real forward pass, including the causal mask. EOS stops generation and stays out of the visible text.
- `scale.js` counts a hypothetical model with a shared embedding and output matrix, 16 attention heads, four full-width attention matrices and two feed-forward matrices per block. It excludes normalization and bias parameters. The cache count assumes one key and one value per head and position with no sharing across heads.

## Reproducibility

Daily seeds use UTC. A link with `?challenge=YYYY-MM-DD&beat=1500` preserves the starting network and sets a target. Restart resets the game. Changing the scoring or prediction rules requires a new seed/storage version and a decision about existing challenges. Only the best score and sound setting persist locally.

Points per move are `round(100 × (1 − p(chosen symbol)))`. An escape means the pick differs from the highest-probability prediction. Ties use the first tied output. Streaks have no multiplier. Uniform random clicks average about 2,000 points across 30 moves.

From the repository root, install the locked development dependencies and Playwright Chromium, then run

```sh
npx playwright test tests/neural-oracle*.spec.js
node scripts/train_oracle_decoder.js
node scripts/train_oracle_decoder.js --checkpoints > src/tools/neural_oracle/checkpoints.js
```

The second command prints the fixed weights used by the decoder. The third regenerates the training snapshots. Training uses 80 full-batch Adam updates, 8% label smoothing and final rounding to hundredths. The tests reproduce the deployed trace and check both models’ gradients against finite differences. Browser tests serve the locked KaTeX assets locally with integrity checks enabled. Update the CDN URLs and hashes together when changing versions.

To regenerate the two site preview images, serve `src` on port 8000 and run `node scripts/make_tool_previews.mjs neural_oracle`. The capture script selects the Oracle game tab before taking the screenshots.
