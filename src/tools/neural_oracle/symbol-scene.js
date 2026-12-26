// Use a separate game so the lesson never scores a move in the daily challenge.
window.OracleSymbols = helpers => {
    'use strict';
    const { layout, percent } = helpers;
    const names = ['Orbit', 'Prism', 'Spark'];
    const initial = [2, 1, 0];
    let game, result;

    function reset() {
        game = new window.NeuralOracle.Game('next-symbol');
        initial.forEach(i => game.play(i));
        result = null;
    }
    reset();

    function view() {
        // After a click the game has already advanced its history. Hold the
        // old inputs still to isolate what the weight update changed.
        const input = result ? result.snapshot.input : game.input();
        const { hidden, probabilities } = game.network.forward(input);
        const best = probabilities.indexOf(Math.max(...probabilities));
        const moves = [0, 3, 6].map(start => {
            const bits = input.slice(start, start + 3);
            return `<div><b>${names[bits.indexOf(1)]}</b>
                <div class="symbol-bits">${bits.map(bit => `<span class="${bit ? 'on' : ''}">${bit}</span>`).join('')}</div>
            </div>`;
        }).join('');
        const values = hidden.map(v => `<span style="--ink-cell:var(--g-${v < 0 ? 'ember' : 'accent'});--density:${Math.abs(v) * 21}%">${Math.abs(v) < .005 ? '0.00' : v.toFixed(2)}</span>`).join('');
        const outputs = probabilities.map((p, i) => `<div${i === best ? ' class="symbol-best"' : ''}>
            <b>${names[i]}</b><span>${percent(p)}</span>
            <div class="symbol-track"><i style="width:${100 * p}%"></i></div>
        </div>`).join('');
        const visual = `<div class="guide-key">9 inputs · newest move first</div>
            <div class="symbol-row">${moves}</div>
            <span class="guide-down symbol-arrow"></span>
            <div class="guide-key">8 hidden neurons · a different activation, tanh, keeps values between −1 and 1</div>
            <div class="guide-cells">${values}</div>
            <span class="guide-down symbol-arrow"></span>
            <div class="guide-key">3 outputs · ${result ? 'same inputs after training' : 'chances of the next move'}</div>
            <div class="symbol-row symbol-odds">${outputs}</div>
            <p class="guide-caption">Each output scores one symbol. Softmax turns those scores into probabilities that add up to 100%.</p>
            <details><summary>How many numbers can it learn?</summary>
                <p class="guide-caption">9 × 8 + 8 × 3 gives 96 connection weights. Each of the 8 hidden and 3 output neurons also learns a starting value called a bias. That makes <b>107 parameters</b>. The same 107 numbers work for every pattern of moves.</p>
            </details>`;

        const finished = game.results.length === 30;
        const controls = result ?
            `${finished ? '' : '<button type="button" class="primary" data-symbol-next>Use my move</button>'}
             <button type="button" data-symbol-reset>Reset</button>` :
            names.map((name, i) => `<button type="button" data-symbol-pick="${i}">${name}</button>`).join('');
        const explanation = result ?
            `Training changed the chance of <b>${names[result.choice]}</b> from <b>${percent(result.snapshot.probabilities[result.choice])}</b> to <b>${percent(result.recheck[result.choice])}</b> for the same three moves.` :
            `The Oracle favors <b>${names[best]}</b> at <b>${percent(probabilities[best])}</b>. Your click tells it the correct answer.`;
        return layout('Can it predict your next move?',
            'The lamp had one output. The Oracle has three, one per symbol. Its inputs describe your last three moves. Each move turns on one of three switches for Orbit, Prism or Spark.',
            visual,
            `<h3>${finished ? 'Practice complete.' : result ? 'Move your pick into the input.' : 'Pick the next symbol.'}</h3>
             <div class="guide-choices">${controls}</div>`,
            `${explanation} What if the choices were words?
             <button type="button" data-open="play" class="symbol-game">Play the Oracle game</button>`);
    }

    function act(control) {
        const data = control.dataset;
        if (data.symbolPick != null && !result) {
            result = game.play(Number(data.symbolPick));
            return game.results.length < 30 ? '[data-symbol-next]' : '[data-symbol-reset]';
        }
        if (data.symbolNext != null) result = null;
        else if (data.symbolReset != null) reset();
        else return null;
        return '[data-symbol-pick="0"]';
    }
    return { view, act };
};
