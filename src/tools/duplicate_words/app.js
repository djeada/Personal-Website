document.addEventListener('DOMContentLoaded', function() {
    const textInput = document.getElementById('textInput');
    const textDisplay = document.getElementById('textDisplay');
    const duplicateTable = document.getElementById('duplicateTable');
    const minLengthInput = document.getElementById('minLength');
    const minOccurrencesInput = document.getElementById('minOccurrences');
    const prefixTrackingInput = document.getElementById('matchPrefixes');
    const clearButton = document.getElementById('clearButton');
    const copyButton = document.getElementById('copyButton');
    const downloadButton = document.getElementById('downloadButton');
    const selectAllButton = document.getElementById('selectAllButton');
    const deselectAllButton = document.getElementById('deselectAllButton');
    const statsDisplay = document.getElementById('statsDisplay');

    let checkboxStates = {};
    let debounceTimer = null;
    let currentSort = {
        column: 'count',
        direction: 'desc'
    };

    let lastDuplicates = null;

    textInput.addEventListener('input', debounceUpdate);
    minLengthInput.addEventListener('input', debounceUpdate);
    minOccurrencesInput.addEventListener('input', debounceUpdate);
    prefixTrackingInput.addEventListener('change', updateContent);

    clearButton.addEventListener('click', clearAll);
    copyButton.addEventListener('click', copyResults);
    downloadButton.addEventListener('click', downloadResults);
    selectAllButton.addEventListener('click', selectAllWords);
    deselectAllButton.addEventListener('click', deselectAllWords);

    // The first click into the untouched example selects it, so pasting replaces it.
    let offered = false;
    textInput.addEventListener('click', () => {
        if (offered || textInput.value !== textInput.defaultValue) return;
        offered = true;
        if (textInput.selectionStart === textInput.selectionEnd) textInput.select();
    });

    updateContent();

    function debounceUpdate() {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(updateContent, 300);
    }

    function clearAll() {
        textInput.value = '';
        checkboxStates = {};
        updateContent();
        textInput.focus();
    }

    function copyResults() {
        const text = textInput.value;
        const normalizedText = normalizeText(text);
        const wordCounts = getWordCounts(normalizedText);
        const duplicates = getDuplicates(wordCounts);

        let result = 'Duplicate Words Analysis\n';
        result += '========================\n\n';

        const sortedDuplicates = [...duplicates].sort((a, b) => wordCounts[b] - wordCounts[a]);
        sortedDuplicates.forEach(word => {
            result += `${word}: ${wordCounts[word]}\n`;
        });

        navigator.clipboard.writeText(result).then(() => {
            showNotification('Results copied to clipboard!');
        }).catch(() => {
            showNotification('Failed to copy results', 'error');
        });
    }

    function downloadResults() {
        const text = textInput.value;
        const normalizedText = normalizeText(text);
        const wordCounts = getWordCounts(normalizedText);
        const duplicates = getDuplicates(wordCounts);

        const data = {
            timestamp: new Date().toISOString(),
            settings: {
                minLength: parseInt(minLengthInput.value, 10),
                minOccurrences: parseInt(minOccurrencesInput.value, 10),
                prefixTracking: prefixTrackingInput.checked
            },
            duplicates: duplicates.map(word => ({
                word: word,
                count: wordCounts[word]
            })).sort((a, b) => b.count - a.count)
        };

        const blob = new Blob([JSON.stringify(data, null, 2)], {
            type: 'application/json'
        });
        const link = document.createElement('a');
        const blobUrl = URL.createObjectURL(blob);
        link.href = blobUrl;
        link.download = 'duplicate-words-analysis.json';
        link.click();
        URL.revokeObjectURL(blobUrl);
        showNotification('Results downloaded!');
    }

    function selectAllWords() {
        const text = textInput.value;
        const normalizedText = normalizeText(text);
        const wordCounts = getWordCounts(normalizedText);
        const duplicates = getDuplicates(wordCounts);

        duplicates.forEach(word => {
            checkboxStates[word] = true;
        });
        updateContent();
    }

    function deselectAllWords() {
        const text = textInput.value;
        const normalizedText = normalizeText(text);
        const wordCounts = getWordCounts(normalizedText);
        const duplicates = getDuplicates(wordCounts);

        duplicates.forEach(word => {
            checkboxStates[word] = false;
        });
        updateContent();
    }

    function showNotification(message, type = 'success') {
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.textContent = message;
        document.body.appendChild(notification);
        setTimeout(() => {
            notification.style.animation = 'slideOut 0.3s ease-out';
            setTimeout(() => notification.remove(), 300);
        }, 3000);
    }

    function updateContent() {
        const text = textInput.value;
        const normalizedText = normalizeText(text);
        const wordCounts = getWordCounts(normalizedText);
        const duplicates = getDuplicates(wordCounts);

        lastDuplicates = duplicates;

        updateStats(text, normalizedText, wordCounts, duplicates);
        updateDuplicateTable(wordCounts, duplicates);
        highlightText(text, duplicates);
    }

    function updateStats(originalText, normalizedText, wordCounts, duplicates) {
        const words = normalizedText.match(/\w+/g) || [];
        const totalWords = words.length;
        const uniqueWords = Object.keys(wordCounts).length;
        const duplicateWords = duplicates.length;


        let totalDuplicateOccurrences = 0;
        duplicates.forEach(word => {
            totalDuplicateOccurrences += wordCounts[word];
        });

        const duplicatePercentage = totalWords > 0 ? ((totalDuplicateOccurrences / totalWords) * 100).toFixed(1) : 0;

        statsDisplay.innerHTML = `
            <div class="stats-grid">
                <div class="stat-item">
                    <span class="stat-label">Words in the text</span>
                    <span class="stat-value">${totalWords}</span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">Different words</span>
                    <span class="stat-value">${uniqueWords}</span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">Repeated words</span>
                    <span class="stat-value">${duplicateWords}</span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">Share that is repeated</span>
                    <span class="stat-value">${duplicatePercentage}%</span>
                </div>
            </div>
        `;
    }

    function normalizeText(text) {

        let normalized = text.normalize("NFD");

        const customReplacements = {
            'ł': 'l',
            'ø': 'o',
            'ğ': 'g',
            'ß': 'ss',
            'ñ': 'n',
            'ç': 'c',

        };

        normalized = Array.from(normalized).map(char =>
            customReplacements[char] || char
        ).join('');


        normalized = normalized.replace(/\p{M}/gu, '');


        return normalized.toLowerCase();
    }

    function getWordCounts(text) {
        const minWordLength = parseInt(document.getElementById('minLength').value, 10) || 3;
        const words = text.match(/\w+/g) || [];
        const trackPrefixes = prefixTrackingInput.checked;

        return words.reduce((counts, word) => {
            if (word.length >= minWordLength) {
                counts[word] = (counts[word] || 0) + 1;


                if (trackPrefixes) {
                    for (let i = minWordLength; i < word.length; i++) {
                        const prefix = word.substring(0, i);
                        counts[prefix] = (counts[prefix] || 0) + 1;
                    }
                }
            }
            return counts;
        }, {});
    }


    function getDuplicates(wordCounts) {
        const minOccurrences = parseInt(minOccurrencesInput.value, 10) || 2;
        return Object.keys(wordCounts).filter(word => wordCounts[word] >= minOccurrences);
    }

    function highlightText(text, duplicates) {
        const listed = new Set(duplicates);
        const marked = word => listed.has(word) && checkboxStates[word] !== false;
        const beginnings = prefixTrackingInput.checked ?
            duplicates.filter(marked).sort((a, b) => b.length - a.length) : [];

        textDisplay.innerHTML = text.split(/([\p{L}\p{M}\p{N}_]+)/u).map((part, index) => {
            if (index % 2 === 0) return escapeHtml(part);
            const word = normalizeText(part);
            if (!prefixTrackingInput.checked) return marked(word) ? highlight(part) : escapeHtml(part);
            const beginning = beginnings.find(start => word.startsWith(start));
            if (!beginning) return escapeHtml(part);
            // Letters such as ß become two, so the original word can only be cut when the lengths agree.
            const shown = word.length === part.length ? part : word;
            return highlight(shown.slice(0, beginning.length)) + escapeHtml(shown.slice(beginning.length));
        }).join('');
    }

    function highlight(text) {
        return `<span class="highlight">${escapeHtml(text)}</span>`;
    }

    function updateDuplicateTable(wordCounts, duplicates) {
        let sortedDuplicates = [...duplicates];

        if (currentSort.column === 'word') {
            sortedDuplicates.sort((a, b) => {
                return currentSort.direction === 'asc' ?
                    a.localeCompare(b) :
                    b.localeCompare(a);
            });
        } else {
            sortedDuplicates.sort((a, b) => {
                return currentSort.direction === 'asc' ?
                    wordCounts[a] - wordCounts[b] :
                    wordCounts[b] - wordCounts[a];
            });
        }

        const heading = (column, label) => {
            const order = currentSort.column !== column ? 'none' : currentSort.direction === 'asc' ? 'ascending' : 'descending';
            return `<th aria-sort="${order}"><button class="sort-button" data-column="${column}" type="button">${label}</button></th>`;
        };
        let html = `<thead><tr>${heading('word', 'Word')}${heading('count', 'Count')}<th>Marked</th></tr></thead><tbody>`;

        sortedDuplicates.forEach((duplicate, index) => {
            const isChecked = checkboxStates[duplicate] !== false;
            const escapedWord = escapeHtml(duplicate);
            html += `<tr>
                <td>${escapedWord}</td>
                <td>${wordCounts[duplicate]}</td>
                <td><input type="checkbox" class="word-checkbox" aria-label="Mark ${escapedWord}" data-index="${index}" ${isChecked ? 'checked' : ''}></td>
            </tr>`;
        });

        html += '</tbody>';
        duplicateTable.innerHTML = html;


        duplicateTable.querySelectorAll('.sort-button').forEach(header => {
            header.addEventListener('click', function() {
                const column = this.dataset.column;
                if (currentSort.column === column) {
                    currentSort.direction = currentSort.direction === 'asc' ? 'desc' : 'asc';
                } else {
                    currentSort.column = column;
                    currentSort.direction = 'desc';
                }
                updateContent();
            });
        });


        duplicateTable.querySelectorAll('.word-checkbox').forEach(checkbox => {
            checkbox.addEventListener('change', function() {
                const index = parseInt(this.dataset.index, 10);
                const word = sortedDuplicates[index];
                checkboxStates[word] = this.checked;

                if (lastDuplicates) highlightText(textInput.value, lastDuplicates);
            });
        });
    }

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
});