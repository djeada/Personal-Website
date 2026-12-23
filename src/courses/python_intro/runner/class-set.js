(function() {
    'use strict';

    // A class set is only a link: ?zestaw=04-01_15-07a&nazwa=... lists the chapter and task numbers.
    // Runs before course-index.js, which then counts progress over the cards that are left.
    const root = document.getElementById('pyk-course');
    if (!root) return;

    const MAX_TASKS = 60;
    const DRAFT = 'pyk:set-draft';
    const $ = (id) => document.getElementById(id);
    const cards = Array.from(root.querySelectorAll('.pyk-task-card'));
    const codeOf = (card) => card.dataset.slug.replace(/^(\d+)_.*_zad_(\w+)$/, '$1-$2');
    const text = (card, part) => card.querySelector('.pyk-task-' + part).textContent.trim();

    function plural(n, one, few, many) {
        if (n === 1) return one;
        return n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many;
    }

    function read(key) {
        try {
            return JSON.parse(window.localStorage.getItem(key) || 'null');
        } catch (err) {
            return null;
        }
    }

    function write(key, value) {
        try {
            window.localStorage.setItem(key, JSON.stringify(value));
        } catch (err) {
            return;
        }
    }

    function query(codes, name) {
        return '?zestaw=' + codes.join('_') + (name ? '&nazwa=' + encodeURIComponent(name) : '');
    }

    async function copy(value, button, field) {
        const label = button.dataset.label || button.textContent;
        button.dataset.label = label;
        try {
            await navigator.clipboard.writeText(value);
            button.textContent = 'Skopiowano';
            window.setTimeout(() => {
                button.textContent = label;
            }, 2000);
        } catch (err) {
            field.hidden = false;
            field.focus();
            field.select();
        }
    }

    function showSet(codes, name) {
        const wanted = new Set(codes);
        const chosen = cards.filter((card) => wanted.has(codeOf(card))).slice(0, MAX_TASKS);
        if (!chosen.length) return false;
        const title = name || 'Zestaw zadań';
        const search = query(chosen.map(codeOf), name);

        const intro = document.querySelector('.tools-intro');
        intro.querySelector('h1').textContent = title;
        document.title = title + ' | Kurs Podstaw Pythona';
        const lead = intro.querySelectorAll('p');
        lead[0].textContent = 'Zestaw zadań z Pythona od nauczyciela. Piszesz program w przeglądarce, a testy od razu pokazują, co działa, a co nie. Nie potrzebujesz konta.';
        for (let i = 1; i < lead.length; i += 1) lead[i].remove();
        const link = document.createElement('a');
        link.href = './index.html';
        link.textContent = 'Zobacz cały kurs';
        const more = document.createElement('p');
        more.append(link);
        intro.append(more);

        const list = document.createElement('ol');
        list.className = 'pyk-task-grid pyk-set-tasks';
        chosen.forEach((card) => {
            card.href += search;
            list.append(card.parentElement);
        });
        root.querySelector('.pyk-chapters').replaceWith(list);
        ['pyk-filter', 'zestaw-dla-klasy'].forEach((id) => $(id).remove());
        // Everything after the tasks (notes, projects) belongs to the whole course.
        const section = root.closest('.tool-category');
        while (section.nextElementSibling) section.nextElementSibling.remove();

        const first = chosen[0];
        $('pyk-continue').href = first.href;
        $('pyk-continue').textContent = 'Zacznij: ' + text(first, 'num') + ' ' + text(first, 'title');
        $('pyk-progress-text').textContent = chosen.length + ' ' + plural(chosen.length, 'zadanie', 'zadania', 'zadań') + '. Postęp zapisuje się na tym urządzeniu.';

        const box = document.createElement('div');
        box.className = 'pyk-set-result';
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'pyk-btn';
        button.id = 'pyk-set-result';
        button.textContent = 'Kopiuj wynik';
        const note = document.createElement('p');
        note.className = 'pyk-note';
        note.textContent = 'Skopiowany wynik wyślij nauczycielowi. Strona sama niczego nie wysyła.';
        const field = document.createElement('textarea');
        field.className = 'pyk-set-link';
        field.readOnly = true;
        field.rows = Math.min(chosen.length + 3, 12);
        field.setAttribute('aria-label', 'Twój wynik');
        field.hidden = true;
        box.append(button, note, field);
        list.after(box);
        button.addEventListener('click', () => {
            const done = chosen.filter((card) => card.classList.contains('is-solved')).length;
            field.value = [title, 'Rozwiązane: ' + done + ' z ' + chosen.length]
                .concat(chosen.map((card) => (card.classList.contains('is-solved') ? '[x] ' : '[ ] ') + text(card, 'num') + ' ' + text(card, 'title')))
                .join('\n');
            copy(field.value, button, field);
        });

        // Task pages read this to show the way through the set.
        write('pyk:set', {
            search,
            name: title,
            tasks: chosen.map((card) => ({
                slug: card.dataset.slug,
                label: text(card, 'num'),
                title: text(card, 'title')
            })),
        });
        return true;
    }

    function setUpBuilder() {
        const panel = $('zestaw-dla-klasy');
        if (!panel) return;
        const name = $('pyk-set-name');
        const link = $('pyk-set-link');
        const status = $('pyk-set-status');
        const boxes = new Map();
        const draft = read(DRAFT) || {};

        function update() {
            const codes = cards.filter((card) => boxes.get(card).checked).map(codeOf);
            const n = codes.length;
            const over = n > MAX_TASKS;
            const url = new URL('./index.html' + query(codes, name.value.trim()), window.location.href).href;
            link.value = url;
            link.hidden = !n || over;
            $('pyk-set-open').hidden = !n || over;
            $('pyk-set-open').href = url;
            $('pyk-set-copy').disabled = !n || over;
            $('pyk-set-clear').hidden = !n;
            status.textContent = !n ? 'Nie zaznaczono żadnych zadań.' :
                over ? 'Zestaw może mieć najwyżej ' + MAX_TASKS + ' zadań. Zaznaczono ' + n + '.' :
                n + ' ' + plural(n, 'zadanie', 'zadania', 'zadań') + ' w zestawie.';
            write(DRAFT, {
                codes,
                name: name.value
            });
        }

        function start() {
            if (boxes.size) return;
            const chosen = new Set(Array.isArray(draft.codes) ? draft.codes : []);
            name.value = typeof draft.name === 'string' ? draft.name.slice(0, name.maxLength) : '';
            cards.forEach((card) => {
                const label = document.createElement('label');
                label.className = 'pyk-set-pick';
                const box = document.createElement('input');
                box.type = 'checkbox';
                box.checked = chosen.has(codeOf(card));
                box.setAttribute('aria-label', 'Dodaj do zestawu: ' + text(card, 'num') + ' ' + text(card, 'title'));
                box.addEventListener('change', update);
                label.append(box, 'do zestawu');
                boxes.set(card, box);
                card.after(label);
            });
            update();
        }

        panel.hidden = false;
        panel.addEventListener('toggle', () => {
            if (panel.open) start();
            root.classList.toggle('is-picking', panel.open);
        });
        name.addEventListener('input', update);
        link.addEventListener('focus', () => link.select());
        $('pyk-set-copy').addEventListener('click', () => copy(link.value, $('pyk-set-copy'), link));
        $('pyk-set-clear').addEventListener('click', () => {
            boxes.forEach((box) => {
                box.checked = false;
            });
            update();
            name.focus();
        });

        function openFromHash() {
            if (window.location.hash !== '#' + panel.id) return;
            panel.open = true;
            panel.scrollIntoView();
        }
        openFromHash();
        window.addEventListener('hashchange', openFromHash);
    }

    const params = new URLSearchParams(window.location.search);
    const codes = (params.get('zestaw') || '').toLowerCase().split('_').filter((code) => /^\d{2}-\d{2}[a-z]?$/.test(code));
    const shown = codes.length > 0 && showSet(codes, (params.get('nazwa') || '').trim().slice(0, 80));
    if (!shown) {
        setUpBuilder();
        if (params.has('zestaw')) {
            const note = document.createElement('p');
            note.className = 'pyk-note';
            note.setAttribute('role', 'status');
            note.textContent = 'Ten link nie zawiera żadnego zadania z kursu. Poproś nauczyciela o nowy albo wybierz zadanie z listy.';
            root.prepend(note);
        }
    }
})();