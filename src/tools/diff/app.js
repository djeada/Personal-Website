// Comparing while the visitor types stays quick up to this many characters in both texts.
const LIVE_LIMIT = 20000;

document.addEventListener('DOMContentLoaded', () => {
    const boxes = [document.getElementById('text1'), document.getElementById('text2')];
    const status = document.getElementById('example-status');
    let timer = 0;

    document.getElementById('compare').addEventListener('click', compareTexts);
    document.getElementById('clear').addEventListener('click', () => {
        boxes.forEach(box => box.value = '');
        compareTexts();
        status.textContent = 'Paste the older version into the first box and the newer one into the second.';
        boxes[0].focus();
    });
    document.getElementById('load-example').addEventListener('click', () => {
        boxes.forEach(box => box.value = box.defaultValue);
        compareTexts();
        status.textContent = 'Example loaded and processed. Change it to see what happens.';
    });
    boxes.forEach(box => {
        box.addEventListener('input', () => {
            clearTimeout(timer);
            const live = boxes[0].value.length + boxes[1].value.length <= LIVE_LIMIT;
            status.textContent = live ? 'Your text stays in this browser.' : 'Press Compare to update the result.';
            if (live) timer = setTimeout(compareTexts, 200);
        });
        // The first click into the untouched example selects it, so pasting replaces it.
        let offered = false;
        box.addEventListener('click', () => {
            if (offered || box.value !== box.defaultValue) return;
            offered = true;
            if (box.selectionStart === box.selectionEnd) box.select();
        });
    });
    // A browser may bring back typed text after a reload, and the result has to match it.
    compareTexts();
});

function compareTexts() {
    const text1 = document.getElementById('text1').value;
    const text2 = document.getElementById('text2').value;
    const empty = !text1 && !text2;
    const diffs = empty ? [] : getLineDiffs(text1, text2);
    document.getElementById('diff-result').innerHTML = generateDiffHtml(diffs);
    document.getElementById('diff-summary').textContent = empty ? '' : summarize(diffs);
}

function summarize(diffs) {
    const count = type => diffs.filter(diff => diff.type === type).length;
    const parts = ['changed', 'removed', 'added']
        .map(type => [count(type), type])
        .filter(([n]) => n)
        .map(([n, type]) => `${n} ${n === 1 ? 'line' : 'lines'} ${type}`);
    return parts.length ? `${parts.join(', ')}.` : 'The two texts are the same.';
}

function generateDiffHtml(diffs) {
    const marks = {
        added: '+',
        removed: '-'
    };
    return diffs.map(diff => {
        const text = diff.type === 'changed' ? generateCharDiffHtml(diff.value1, diff.value2) : escapeHtml(diff.value);
        return `<div class="line${diff.type === 'equal' ? '' : ` ${diff.type}`}"><span class="line-number">${diff.lineNumber}</span><span class="line-mark">${marks[diff.type] || ''}</span><span class="line-text">${text}</span></div>`;
    }).join('');
}

function getLineDiffs(text1, text2) {
    const lines1 = text1.split('\n');
    const lines2 = text2.split('\n');

    const dp = [];
    for (let i = 0; i <= lines1.length; i++) {
        dp[i] = [];
        for (let j = 0; j <= lines2.length; j++) {
            dp[i][j] = 0;
        }
    }

    for (let i = 1; i <= lines1.length; i++) {
        for (let j = 1; j <= lines2.length; j++) {
            if (lines1[i - 1] === lines2[j - 1]) {
                dp[i][j] = dp[i - 1][j - 1] + 1;
            } else {
                dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
            }
        }
    }

    const result = [];
    let i = lines1.length;
    let j = lines2.length;

    while (i > 0 && j > 0) {
        if (lines1[i - 1] === lines2[j - 1]) {
            result.unshift({
                type: 'equal',
                value: lines1[i - 1],
                lineNumber: i
            });
            i--;
            j--;
        } else if (dp[i - 1][j] >= dp[i][j - 1]) {
            result.unshift({
                type: 'removed',
                value: lines1[i - 1],
                lineNumber: i
            });
            i--;
        } else {
            result.unshift({
                type: 'added',
                value: lines2[j - 1],
                lineNumber: j
            });
            j--;
        }
    }

    while (i > 0) {
        result.unshift({
            type: 'removed',
            value: lines1[i - 1],
            lineNumber: i
        });
        i--;
    }

    while (j > 0) {
        result.unshift({
            type: 'added',
            value: lines2[j - 1],
            lineNumber: j
        });
        j--;
    }

    const mergedResult = [];
    for (let k = 0; k < result.length;) {
        if (result[k].type === 'equal') {
            mergedResult.push(result[k++]);
            continue;
        }
        const removed = [];
        const added = [];
        for (; k < result.length && result[k].type !== 'equal'; k++) (result[k].type === 'removed' ? removed : added).push(result[k]);
        mergedResult.push(...pairEditedLines(removed, added));
    }

    return mergedResult;
}

// Between two unchanged lines, an old and a new line that still look alike are one edited line.
function pairEditedLines(removed, added) {
    const paired = [];
    let next = 0;
    removed.forEach(line => {
        const match = added.findIndex((other, index) => index >= next && similarity(line.value, other.value) >= 0.4);
        if (match < 0) {
            paired.push(line);
            return;
        }
        paired.push(...added.slice(next, match), {
            type: 'changed',
            value1: line.value,
            value2: added[match].value,
            lineNumber: line.lineNumber
        });
        next = match + 1;
    });
    return paired.concat(added.slice(next));
}

// Share of letter pairs that two lines have in common, from 0 to 1.
function similarity(line1, line2) {
    const pairs = line => {
        const text = line.trim().toLowerCase();
        return Array.from({
            length: Math.max(0, text.length - 1)
        }, (_, i) => text.slice(i, i + 2));
    };
    const left = pairs(line1);
    const right = pairs(line2);
    if (!left.length || !right.length) return 0;
    const counts = new Map();
    left.forEach(pair => counts.set(pair, (counts.get(pair) || 0) + 1));
    let shared = 0;
    right.forEach(pair => {
        const n = counts.get(pair) || 0;
        if (n) {
            shared++;
            counts.set(pair, n - 1);
        }
    });
    return 2 * shared / (left.length + right.length);
}

function generateCharDiffHtml(line1, line2) {
    const mark = (type, value) => value ? `<span${type === 'equal' ? '' : ` class="char-${type}"`}>${escapeHtml(value)}</span>` : '';
    let html = '';
    let removed = '';
    let added = '';
    const flush = () => {
        html += mark('removed', removed) + mark('added', added);
        removed = added = '';
    };
    getCharDiffs(line1, line2).forEach(diff => {
        if (diff.type === 'removed') removed += diff.value;
        else if (diff.type === 'added') added += diff.value;
        else {
            flush();
            html += mark('equal', diff.value);
        }
    });
    flush();
    return html;
}

// Whole words, spaces and single signs, because lines mixed letter by letter are hard to read.
function splitLine(line) {
    return line.match(/[\p{L}\p{M}\p{N}_]+|\s+|[^\p{L}\p{M}\p{N}_\s]/gu) || [];
}

function getCharDiffs(line1, line2) {
    const chars1 = splitLine(line1);
    const chars2 = splitLine(line2);

    const dp = [];
    for (let i = 0; i <= chars1.length; i++) {
        dp[i] = [];
        for (let j = 0; j <= chars2.length; j++) {
            dp[i][j] = 0;
        }
    }

    for (let i = 1; i <= chars1.length; i++) {
        for (let j = 1; j <= chars2.length; j++) {
            if (chars1[i - 1] === chars2[j - 1]) {
                dp[i][j] = dp[i - 1][j - 1] + 1;
            } else {
                dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
            }
        }
    }

    const result = [];
    let i = chars1.length;
    let j = chars2.length;

    while (i > 0 && j > 0) {
        if (chars1[i - 1] === chars2[j - 1]) {
            result.unshift({
                type: 'equal',
                value: chars1[i - 1]
            });
            i--;
            j--;
        } else if (dp[i - 1][j] >= dp[i][j - 1]) {
            result.unshift({
                type: 'removed',
                value: chars1[i - 1]
            });
            i--;
        } else {
            result.unshift({
                type: 'added',
                value: chars2[j - 1]
            });
            j--;
        }
    }

    while (i > 0) {
        result.unshift({
            type: 'removed',
            value: chars1[i - 1]
        });
        i--;
    }

    while (j > 0) {
        result.unshift({
            type: 'added',
            value: chars2[j - 1]
        });
        j--;
    }

    return result;
}

function escapeHtml(unsafe) {
    return unsafe.replace(/[&<>"']/g, m => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    } [m]));
}