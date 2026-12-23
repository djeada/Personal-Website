(function() {
    'use strict';

    const root = document.querySelector('.pyk-index');
    if (!root) return;

    const PREFIX = 'pyk:';
    const cards = Array.from(root.querySelectorAll('.pyk-task-card'));
    const chapters = Array.from(root.querySelectorAll('.pyk-chapter'));
    const $ = (id) => document.getElementById(id);

    function read(key) {
        try {
            return window.localStorage.getItem(PREFIX + key);
        } catch (err) {
            return null;
        }
    }

    function migrate() {
        const progress = JSON.parse(root.dataset.progress || 'null');
        if (!progress) return;
        try {
            const store = window.localStorage;
            if (store.getItem(PREFIX + 'version') === String(progress.version)) return;
            const stale = (slug) => progress.reset.some((prefix) => String(slug).startsWith(prefix));
            const solved = JSON.parse(store.getItem(PREFIX + 'solved') || '[]');
            if (Array.isArray(solved)) store.setItem(PREFIX + 'solved', JSON.stringify(solved.filter((slug) => !stale(slug))));
            if (stale(store.getItem(PREFIX + 'last') || '')) store.removeItem(PREFIX + 'last');
            Object.keys(store).forEach((key) => {
                if (key.startsWith(PREFIX + 'code:') && stale(key.slice(PREFIX.length + 5))) store.removeItem(key);
            });
            store.setItem(PREFIX + 'version', String(progress.version));
        } catch (err) {
            return;
        }
    }

    function solvedSet() {
        try {
            const list = JSON.parse(read('solved') || '[]');
            return new Set(Array.isArray(list) ? list : []);
        } catch (err) {
            return new Set();
        }
    }

    function nextCard(done, lastIndex) {
        if (lastIndex >= 0 && !done.has(cards[lastIndex].dataset.slug)) return cards[lastIndex];
        const open = (card) => !done.has(card.dataset.slug);
        return cards.slice(Math.max(lastIndex, 0)).find(open) || cards.find(open) || null;
    }

    function showProgress() {
        const done = solvedSet();
        const last = read('last');
        const lastIndex = cards.findIndex((card) => card.dataset.slug === last);
        cards.forEach((card) => card.classList.toggle('is-solved', done.has(card.dataset.slug)));
        const count = cards.filter((card) => card.classList.contains('is-solved')).length;
        if (!count && lastIndex < 0) return null;

        chapters.forEach((chapter) => {
            const label = chapter.querySelector('.pyk-toc-count');
            if (!label) return;
            const all = chapter.querySelectorAll('.pyk-task-card').length;
            const ok = chapter.querySelectorAll('.pyk-task-card.is-solved').length;
            label.textContent = ok + '/' + all;
            label.classList.toggle('is-complete', ok === all);
        });
        const text = $('pyk-progress-text');
        const button = $('pyk-continue');
        const target = nextCard(done, lastIndex);
        text.textContent = target ? 'Rozwiązane: ' + count + ' z ' + cards.length + ' zadań.' : 'Wszystkie zadania rozwiązane. Gratulacje!';
        $('pyk-progress-bar').hidden = false;
        $('pyk-progress-fill').style.width = (100 * count / cards.length) + '%';
        if (target) {
            button.href = target.href;
            button.textContent = 'Kontynuuj: ' + target.querySelector('.pyk-task-num').textContent + ' ' + target.querySelector('.pyk-task-title').textContent;
        } else {
            button.hidden = true;
        }
        return target;
    }

    function openOnly(chapter) {
        chapters.forEach((item) => {
            item.open = item === chapter;
        });
    }

    function openFromHash() {
        const chapter = chapters.find((item) => '#' + item.id === window.location.hash);
        if (!chapter) return false;
        chapter.open = true;
        chapter.scrollIntoView();
        return true;
    }


    const plain = (text) => text.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    // Polish endings change (pętla, pętle, pętli), so a word is compared without its last vowels.
    const stem = (word) => (word.length > 3 ? word.replace(/[aeiouy]+$/, '') : word);

    function setUpFilter() {
        const form = $('pyk-filter');
        if (!form) return;
        const query = $('pyk-filter-text');
        const level = $('pyk-filter-level');
        const unsolved = $('pyk-filter-unsolved');
        const status = $('pyk-filter-status');
        const index = cards.map((card) => plain([
            card.closest('.pyk-chapter').querySelector('h3').textContent,
            card.querySelector('.pyk-task-num').textContent,
            card.querySelector('.pyk-task-title').textContent,
            card.querySelector('.pyk-task-summary').textContent,
            card.dataset.tags || '',
        ].join(' ')));
        let before = null;

        function apply() {
            const words = plain(query.value).split(/\s+/).filter(Boolean).map(stem);
            const active = words.length > 0 || level.value !== '' || unsolved.checked;
            if (active && !before) before = chapters.map((chapter) => chapter.open);
            let found = 0;
            cards.forEach((card, idx) => {
                const match = words.every((word) => index[idx].includes(word)) &&
                    (level.value === '' || card.dataset.level === level.value) &&
                    (!unsolved.checked || !card.classList.contains('is-solved'));
                card.parentElement.hidden = !match;
                if (match) found += 1;
            });
            chapters.forEach((chapter, idx) => {
                const any = Array.from(chapter.querySelectorAll('.pyk-task-grid > li')).some((item) => !item.hidden);
                chapter.hidden = active && !any;
                if (active) chapter.open = any;
                else if (before) chapter.open = before[idx];
            });
            if (!active) before = null;
            root.classList.toggle('is-filtered', active);
            status.textContent = !active ? '' : found ? 'Znalezione zadania: ' + found + '.' : 'Brak zadań pasujących do filtra. Spróbuj innego słowa, np. „pętla” albo „sortowanie”.';
        }

        form.hidden = false;
        form.addEventListener('input', apply);
        form.addEventListener('submit', (ev) => ev.preventDefault());
        form.addEventListener('reset', () => window.setTimeout(apply));
        apply();
    }

    migrate();
    const target = showProgress();
    if (chapters.length && !openFromHash() && target) openOnly(target.closest('.pyk-chapter'));
    window.addEventListener('hashchange', openFromHash);
    window.addEventListener('pageshow', (ev) => {
        if (ev.persisted) showProgress();
    });
    setUpFilter();
})();