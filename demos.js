/*
 * Playable mini demos for Linked Up, Off the Top, Survey Says and Trivia.
 *
 * Everything here runs in the page. There are no requests, no storage and no
 * live game sessions. The <dialog id="demo"> element carries the
 * "ph-no-capture" class, which tells PostHog autocapture and session replay to
 * ignore it, so typed answers stay in the browser. Keep that class.
 *
 * All prompts, answers and survey numbers are sample content made up for this page.
 */
(function () {
    'use strict';

    const dialog = document.getElementById('demo');
    // Without <dialog> support the Play demo buttons stay hidden and the page reads as before
    if (!dialog || typeof dialog.showModal !== 'function') return;

    const title = document.getElementById('demo-title');
    const stage = document.getElementById('demo-stage');
    const score = document.getElementById('demo-score');
    const status = document.getElementById('demo-status');
    const CONTACT = 'https://gamenightguild.net/#contact';

    /* ============ HELPERS ============ */

    // Builds an element. Strings always become text nodes, never HTML.
    function el(tag, attrs, ...children) {
        const node = document.createElement(tag);
        for (const [key, value] of Object.entries(attrs || {})) {
            if (key === 'on') for (const [type, fn] of Object.entries(value)) node.addEventListener(type, fn);
            else if (value === true) node.setAttribute(key, '');
            else if (value !== false && value != null) node.setAttribute(key, value);
        }
        node.append(...children.filter(c => c != null));
        return node;
    }
    const button = (label, className, onClick, attrs) => el('button', { type: 'button', class: className, on: { click: onClick }, ...attrs }, label);
    const textInput = attrs => el('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', maxlength: '40', ...attrs });
    const lower = s => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/['\u2019]/g, '');
    const squash = s => lower(s).replace(/[^a-z0-9]/g, '');
    const words = s => lower(s).split(/[^a-z0-9]+/).filter(Boolean);

    function say(message) {
        // A trailing space makes a repeated message count as new for screen readers
        status.textContent = status.textContent === message ? message + '\u00a0' : message;
    }
    const setScore = points => { score.textContent = 'Demo score ' + points; };

    function howTo(...lines) {
        return el('div', { class: 'd-how' }, el('h3', {}, 'How to play'), ...lines.map(l => el('p', {}, l)));
    }

    // Shared end panel: result, optional details, then retry, booking and close
    function finish(game, heading, result, details) {
        const h = el('h3', { tabindex: '-1' }, heading);
        const panel = el('div', { class: 'd-end' },
            h,
            el('p', { class: 'd-result' }, result),
            details,
            el('div', { class: 'd-actions' },
                button('Play again', 'pick d-again', () => start(game)),
                el('a', { href: CONTACT, class: 'mini outline' }, 'Book ' + GAMES[game].title),
                button('Close demo', 'mini outline', () => dialog.close())));
        stage.querySelector('.d-controls')?.remove();
        stage.append(panel);
        h.focus({ preventScroll: true });
        panel.scrollIntoView({ block: 'nearest' });
        say(heading + ' ' + result);
    }

    /* ============ LINKED UP ============ */

    const CHAIN = ['Coffee', 'Table', 'Tennis', 'Ball', 'Room', 'Mate'];
    const PAIRS = ['coffee table', 'table tennis', 'tennis ball', 'ballroom', 'roommate'];

    function linkedUp() {
        const found = new Set();
        const inputs = {};
        const first = 1, last = CHAIN.length - 2;
        let over = false;

        function lock(i, input) {
            found.add(i);
            input.value = CHAIN[i];
            input.readOnly = true;
            input.removeAttribute('aria-invalid');
            input.setAttribute('aria-label', `Word ${i + 1} of 6, locked in`);
            input.closest('li').className = 'd-link locked';
            setScore(found.size * 100);
            if (found.size === last) return end();
            say(`${CHAIN[i]} locked in. 100 points.`);
            for (let step = 1; step <= last; step++) {
                const next = first + (i - first + step) % last;
                if (!found.has(next)) return inputs[next].focus();
            }
        }
        function check(i, input, done) {
            if (over || input.readOnly) return;
            const guess = squash(input.value), answer = squash(CHAIN[i]);
            if (guess === answer) return lock(i, input);
            // Only speak up once a whole word is there or the player moves on, not on every keystroke
            const miss = guess && (done || guess.length >= answer.length);
            if (miss) { input.setAttribute('aria-invalid', 'true'); say('Not in this chain. Try another word.'); }
            else input.removeAttribute('aria-invalid');
        }
        function end() {
            over = true;
            const solved = found.size;
            for (let i = first; i <= last; i++) if (!found.has(i)) {
                inputs[i].value = CHAIN[i];
                inputs[i].readOnly = true;
                inputs[i].removeAttribute('aria-invalid');
                inputs[i].setAttribute('aria-label', `Word ${i + 1} of 6, revealed`);
                inputs[i].closest('li').className = 'd-link revealed';
            }
            finish('linked', solved === last ? 'Chain complete!' : 'Here’s the chain.',
                `${solved * 100} of ${last * 100} demo points.`,
                el('p', { class: 'd-pairs' }, PAIRS.join(' · ')));
        }

        stage.append(
            howTo('Each word pairs with the one above it and the one below it. Find the four in the middle.',
                'Correct words lock in as you type. There’s no Submit. Each one is worth 100 points.'),
            el('ol', { class: 'd-chain' }, ...CHAIN.map((word, i) => {
                if (i < first || i > last) return el('li', { class: 'd-link end' }, el('span', { class: 'd-n', 'aria-hidden': 'true' }, String(i + 1)), el('span', { class: 'd-word' }, word));
                inputs[i] = textInput({
                    class: 'd-word', placeholder: `${word.length} letters`, enterkeyhint: 'next',
                    'aria-label': `Word ${i + 1} of 6, ${word.length} letters`,
                    on: {
                        input: e => { if (!e.isComposing) check(i, e.target); },
                        compositionend: e => check(i, e.target),
                        change: e => check(i, e.target, true),
                    },
                });
                return el('li', { class: 'd-link' }, el('span', { class: 'd-n', 'aria-hidden': 'true' }, String(i + 1)), inputs[i]);
            })),
            el('div', { class: 'd-controls d-actions' },
                button('Show first letters', 'mini outline', e => {
                    for (let i = first; i <= last; i++) if (!found.has(i)) {
                        inputs[i].placeholder = `${CHAIN[i][0]}, ${CHAIN[i].length} letters`;
                        inputs[i].setAttribute('aria-label', `Word ${i + 1} of 6, starts with ${CHAIN[i][0]}, ${CHAIN[i].length} letters`);
                    }
                    e.currentTarget.setAttribute('aria-disabled', 'true');
                    say('First letters shown. No points lost.');
                }),
                button('Reveal the chain', 'mini outline', end),
                button('Start over', 'mini outline', () => start('linked'))));
        say('Coffee to Mate. Four words to find.');
    }

    /* ============ OFF THE TOP ============ */

    const PACK = [
        ['Toothbrush', ['toothbrushes']],
        ['Charger', ['chargers', 'phone charger', 'charging cable', 'charging cord', 'phone cable', 'phone cord']],
        ['Socks', ['sock']],
        ['Medicine', ['meds', 'medication', 'medications', 'medicines', 'pills']],
        ['Underwear', ['undies', 'underpants']],
        ['Pajamas', ['pajama', 'pyjamas', 'pyjama', 'pjs']],
        ['Deodorant', ['deodorants', 'antiperspirant']],
    ].map(([answer, aliases]) => ({ answer, forms: [answer, ...aliases].map(squash) }));
    const FULL = 100, HINT = 20, FLOOR = 20;

    function offTheTop() {
        // hints never uncover the last letter, and never take an answer below 20 points
        const slots = PACK.map(p => ({ ...p, hints: 0, max: Math.min((FULL - FLOOR) / HINT, p.answer.length - 2), locked: false }));
        let total = 0, over = false, leftovers = [];
        const value = s => FULL - s.hints * HINT;

        function draw(s, i) {
            const open = s.answer.slice(0, 1 + s.hints);
            const letters = s.locked || over ? s.answer : open + '_'.repeat(s.answer.length - open.length);
            s.mask.textContent = [...letters].join(s.locked || over ? '' : ' ');
            s.worth.textContent = s.locked ? `+${value(s)}` : over ? '0' : `${value(s)}`;
            s.spoken.textContent = s.locked ? `Answer ${i + 1}: ${s.answer}, locked in, ${value(s)} points`
                : over ? `Answer ${i + 1}: ${s.answer}, revealed, 0 points`
                : `Answer ${i + 1}: ${open.length > 1 ? 'begins' : 'starts with'} ${[...open.toUpperCase()].join(' ')}, ${s.answer.length} letters, worth ${value(s)} points`;
            s.row.className = 'd-slot' + (s.locked ? ' locked' : over ? ' revealed' : '');
            const spent = s.hints >= s.max;
            s.hint.hidden = s.locked || over;
            s.hint.textContent = spent ? 'No hints' : `Hint −${HINT}`;
            s.hint.setAttribute('aria-label', spent ? `No hints left for answer ${i + 1}` : `Hint −${HINT}, answer ${i + 1}`);
            if (spent) s.hint.setAttribute('aria-disabled', 'true');
        }
        function hint(s, i) {
            if (s.locked || over || s.hints >= s.max) return;
            s.hints++;
            draw(s, i);
            say(`Answer ${i + 1} now begins ${[...s.answer.slice(0, 1 + s.hints).toUpperCase()].join(' ')}. Worth ${value(s)} points.`);
        }
        // The text as typed, without a leading "a", "my" and so on, or without the tail of the last
        // answer: "sock" locks before the final "s" of "socks" arrives.
        function readings(text) {
            const raw = lower(text).trimStart();
            return ['', ...leftovers].filter(l => raw.startsWith(l)).flatMap(l => {
                const rest = raw.slice(l.length);
                return [squash(rest), squash(rest.replace(/^\s*(a|an|the|my|your|their|some)\s+/, ''))];
            });
        }
        function check() {
            if (over) return;
            const tries = readings(input.value);
            const i = slots.findIndex(s => s.forms.some(f => tries.includes(f)));
            if (i < 0) return;
            const s = slots[i];
            const typed = s.forms.find(f => tries.includes(f));
            leftovers = s.forms.filter(f => f !== typed && f.startsWith(typed)).map(f => f.slice(typed.length));
            input.value = '';
            if (s.locked) return say(`${s.answer} is already locked in.`);
            s.locked = true;
            total += value(s);
            draw(s, i);
            setScore(total);
            say(`${s.answer} locked in. ${value(s)} points.`);
            if (slots.every(x => x.locked)) end();
        }
        function end() {
            over = true;
            slots.forEach(draw);
            form.remove();
            const n = slots.filter(s => s.locked).length;
            finish('off-the-top', n === slots.length ? 'You cleared the board!' : 'Here’s the board.',
                `${n} of 7 answers. ${total} of ${FULL * slots.length} demo points.`);
        }

        const input = textInput({
            id: 'd-pack', class: 'd-field', enterkeyhint: 'done',
            on: { input: e => { if (!e.isComposing) check(); }, compositionend: check },
        });
        const form = el('form', {
            class: 'd-entry',
            on: { submit: e => {
                e.preventDefault();
                if (!squash(input.value)) return say('Type an answer first.');
                const tail = leftovers.includes(squash(input.value));
                input.value = '';
                if (!tail) say('Not on this board. No points lost.');
            } },
        }, el('label', { for: 'd-pack' }, 'Type any answer'), input);

        stage.append(
            howTo('Seven sample survey answers, shown by first letter. Type them in any order.',
                'Correct answers lock in as you type for 100 points. A hint shows one more letter and takes 20 off that answer. Wrong guesses cost nothing. No clock here, so take your time.'),
            el('p', { class: 'd-prompt' }, 'Name something people forget to pack'),
            form,
            el('ol', { class: 'd-slots' }, ...slots.map((s, i) => {
                s.mask = el('span', { class: 'd-mask', 'aria-hidden': 'true' });
                s.worth = el('span', { class: 'd-worth', 'aria-hidden': 'true' });
                s.spoken = el('span', { class: 'sr' });
                s.hint = button('', 'd-hint', () => hint(s, i));
                s.row = el('li', {}, s.spoken, s.mask, s.worth, s.hint);
                draw(s, i);
                return s.row;
            })),
            el('div', { class: 'd-controls d-actions' },
                button('Reveal the rest', 'mini outline', end),
                button('Start over', 'mini outline', () => start('off-the-top'))));
        say('Seven answers to find.');
    }

    /* ============ SURVEY SAYS ============ */

    // [answer, sample count out of 100, phrases that mean the same thing, words that rule it out]
    const BOARD = [
        ['Restart the router', 34, ['restart', 'router', 'reset', 'reboot', 'modem', 'unplug', 'unplugged', 'turn off on', 'troubleshoot', 'fix it', 'fix wifi', 'fix wi fi', 'fix internet']],
        ['Complain', 22, ['complain', 'complaining', 'yell', 'scream', 'panic', 'curse', 'swear', 'cry', 'whine', 'rant', 'get mad', 'get angry', 'get upset', 'freak out']],
        ['Use phone data', 16, ['data', 'hotspot', 'hot spot', 'tether', 'use phone', 'on phone', 'use cell', 'on cell', 'cellular', '5g', '4g', 'lte']],
        ['Play a board game', 12, ['board game', 'board games', 'play game', 'play games', 'cards', 'card game', 'puzzle', 'monopoly'], ['video', 'online', 'computer', 'phone']],
        ['Read a book', 9, ['read', 'reading', 'book', 'books', 'magazine']],
        ['Go outside', 7, ['outside', 'outdoors', 'walk', 'fresh air', 'yard', 'park']],
    ].map(([answer, points, phrases, not = []]) => ({ answer, points, not, phrases: phrases.map(p => p.split(' ')) }));

    // Finds the board answer a guess means. When two could fit, the one mentioned first wins.
    function matchSurvey(guess) {
        const tokens = words(guess);
        let best = -1, bestAt = Infinity, bestLength = 0;
        BOARD.forEach((entry, i) => entry.phrases.forEach(phrase => {
            if (entry.not.some(w => tokens.includes(w))) return;
            const at = phrase.map(w => tokens.indexOf(w));
            if (at.includes(-1)) return;
            const start = Math.min(...at);
            if (start < bestAt || (start === bestAt && phrase.length > bestLength)) { best = i; bestAt = start; bestLength = phrase.length; }
        }));
        return best;
    }

    function surveySays() {
        const guesses = [0, 1, 2].map(i => {
            const error = el('span', { id: `d-err-${i}`, class: 'd-error' });
            const input = textInput({ id: `d-guess-${i}`, class: 'd-field', 'aria-describedby': `d-err-${i}`, enterkeyhint: i < 2 ? 'next' : 'done', on: { input: () => clear(i) } });
            return { input, error };
        });
        function clear(i) {
            guesses[i].error.textContent = '';
            guesses[i].input.removeAttribute('aria-invalid');
        }
        function submit(e) {
            e.preventDefault();
            const texts = guesses.map(g => g.input.value.trim());
            const matches = texts.map(matchSurvey);
            const problems = texts.map((t, i) => {
                if (!squash(t)) return 'Type a guess here.';
                for (let j = 0; j < i; j++) {
                    if (squash(t) === squash(texts[j]) || (matches[i] >= 0 && matches[i] === matches[j])) return `Same idea as guess ${j + 1}. Try something different.`;
                }
                return '';
            });
            guesses.forEach((g, i) => {
                clear(i);
                if (problems[i]) { g.error.textContent = problems[i]; g.input.setAttribute('aria-invalid', 'true'); }
            });
            const bad = problems.findIndex(Boolean);
            if (bad >= 0) { guesses[bad].input.focus(); return say(`Guess ${bad + 1}: ${problems[bad]}`); }
            reveal(texts, matches);
        }
        function reveal(texts, matches) {
            const total = matches.reduce((sum, m) => sum + (m < 0 ? 0 : BOARD[m].points), 0);
            const best = BOARD.slice(0, 3).reduce((sum, b) => sum + b.points, 0);
            setScore(total);
            form.remove();
            board.replaceChildren(...BOARD.map((b, i) => {
                const who = matches.indexOf(i);
                return el('li', { class: 'd-rank shown' + (who >= 0 ? ' hit' : '') },
                    el('b', { 'aria-hidden': 'true' }, String(i + 1)),
                    el('span', { class: 'd-answer' }, b.answer, who >= 0 ? el('small', {}, `Matches your guess “${texts[who]}”`) : null),
                    el('span', { class: 'd-points' }, String(b.points), el('span', { class: 'sr' }, ' points')));
            }));
            const misses = texts.filter((t, i) => matches[i] < 0);
            finish('survey', total === best ? 'Top of the board!' : 'Survey says…',
                `${3 - misses.length} of 3 guesses on the board. ${total} of a possible ${best} demo points.`,
                misses.length ? el('p', {}, 'Not on the board: ' + misses.map(m => `“${m}”`).join(', ')) : null);
        }

        const form = el('form', { class: 'd-guesses', novalidate: true, on: { submit } },
            ...guesses.map((g, i) => el('div', {}, el('label', { for: g.input.id }, `Guess ${i + 1}`), g.input, g.error)),
            el('button', { type: 'submit', class: 'pick' }, 'Submit guesses'));
        const board = el('ol', { class: 'd-board' }, ...BOARD.map((b, i) => el('li', { class: 'd-rank' },
            el('b', { 'aria-hidden': 'true' }, String(i + 1)), el('span', { class: 'd-answer', 'aria-hidden': 'true' }, '? ? ?'), el('span', { class: 'sr' }, `Answer ${i + 1} is hidden`))));

        stage.append(
            howTo('Six popular answers are hidden. Make three different guesses, then submit to reveal the board.',
                'Each match scores its number on the board. Close wording counts.'),
            el('p', { class: 'd-prompt' }, 'Name something people do when the Wi-Fi goes out'),
            el('div', { class: 'd-survey' }, form, board),
            el('p', { class: 'd-sim' }, 'Simulated data. These answers and numbers were made up for this demo, not taken from a real survey.'),
            el('div', { class: 'd-controls d-actions' }, button('Start over', 'mini outline', () => start('survey'))));
        say('Three guesses to make.');
    }

    /* ============ TRIVIA ============ */

    const QUESTIONS = [
        { theme: 'Music', ask: 'How many keys does a standard full-size piano have?', choices: ['76', '88', '92', '104'], answer: 1, why: 'That’s 52 white keys and 36 black keys.' },
        { theme: 'Geography', ask: 'Which U.S. state shares a border with only one other state?', choices: ['Florida', 'Washington', 'Maine', 'Delaware'], answer: 2, why: 'Maine’s only state neighbor is New Hampshire.' },
        { theme: 'Food', ask: 'Which nut goes into marzipan?', choices: ['Almond', 'Pecan', 'Cashew', 'Walnut'], answer: 0, why: 'Marzipan is mostly ground almonds and sugar.' },
    ];

    function trivia() {
        const picks = [];
        const round = el('div', { class: 'd-round' });
        const right = () => picks.filter((p, i) => p === QUESTIONS[i].answer).length;

        function ask(n) {
            const q = QUESTIONS[n];
            const error = el('p', { id: 'd-pick-error', class: 'd-error' });
            const options = q.choices.map((c, i) => {
                const input = el('input', { type: 'radio', name: 'd-choice', value: String(i), on: { change: () => { error.textContent = ''; } } });
                return { input, label: el('label', { class: 'd-choice' }, input, el('b', { 'aria-hidden': 'true' }, 'ABCD'[i]), el('span', {}, c)) };
            });
            const submit = el('button', { type: 'submit', class: 'pick' }, 'Submit answer');
            const legend = el('legend', { tabindex: '-1' }, el('span', { class: 'd-step' }, `Question ${n + 1} of ${QUESTIONS.length} · ${q.theme}`), q.ask);
            const form = el('form', { on: { submit: e => {
                e.preventDefault();
                const pick = options.findIndex(o => o.input.checked);
                if (pick < 0) { error.textContent = 'Pick an answer first.'; options[0].input.focus(); return say('Pick an answer first.'); }
                picks[n] = pick;
                const good = pick === q.answer;
                options.forEach((o, i) => {
                    o.input.disabled = true;
                    if (i === q.answer) o.label.append(el('em', {}, 'Correct answer'));
                    else if (i === pick) o.label.append(el('em', {}, 'Your answer'));
                    o.label.classList.toggle('good', i === q.answer);
                    o.label.classList.toggle('bad', i === pick && !good);
                });
                setScore(right() * 100);
                const message = `${good ? 'Correct! 100 points.' : `Not this time. It’s ${q.choices[q.answer]}.`} ${q.why}`;
                const more = n + 1 < QUESTIONS.length;
                const next = button(more ? 'Next question' : 'See final score', 'pick', () => more ? ask(n + 1) : end());
                submit.replaceWith(el('p', { class: 'd-feedback' + (good ? ' good' : '') }, message), next);
                next.focus({ preventScroll: true });
                next.scrollIntoView({ block: 'nearest' });
                say(message);
            } } }, el('fieldset', { 'aria-describedby': 'd-pick-error' }, legend, ...options.map(o => o.label)), error, submit);
            round.replaceChildren(form);
            if (n) { legend.focus({ preventScroll: true }); round.scrollIntoView({ block: 'nearest' }); say(`Question ${n + 1} of ${QUESTIONS.length}.`); }
        }
        function end() {
            round.remove();
            const n = right();
            finish('trivia', n === 3 ? 'Perfect round!' : 'Final score.', `${n} of 3 correct. ${n * 100} of 300 demo points.`,
                el('ul', { class: 'd-recap' }, ...QUESTIONS.map((q, i) => el('li', { class: picks[i] === q.answer ? 'good' : '' },
                    el('span', {}, q.ask), el('strong', {}, `${q.choices[q.answer]} (${picks[i] === q.answer ? 'you got it' : `you said ${q.choices[picks[i]]}`})`)))));
        }

        stage.append(
            howTo('Three questions, 100 points each. Pick an answer, submit it, then see how you did.'),
            round,
            el('div', { class: 'd-controls d-actions' }, button('Start over', 'mini outline', () => start('trivia'))));
        ask(0);
        say('Question 1 of 3.');
    }

    /* ============ DIALOG ============ */

    const GAMES = {
        'linked': { title: 'Linked Up', play: linkedUp },
        'off-the-top': { title: 'Off the Top', play: offTheTop },
        'survey': { title: 'Survey Says', play: surveySays },
        'trivia': { title: 'Trivia', play: trivia },
    };
    let opener = null;

    function start(game) {
        stage.replaceChildren();
        status.textContent = '';
        setScore(0);
        title.textContent = GAMES[game].title;
        dialog.className = `demo ph-no-capture g-${game}`;
        GAMES[game].play();
        dialog.scrollTop = 0;
        document.getElementById('demo-body').scrollTop = 0;
        // Focus the title, not a field, so phones show the instructions before the keyboard
        title.focus({ preventScroll: true });
    }

    // Rotating or folding reflows the dialog. Keep the field being typed in on screen. Nothing is
    // redrawn, so the game carries on where it was.
    function keepFieldVisible() {
        requestAnimationFrame(() => {
            const field = document.activeElement;
            // A trivia choice is drawn by its label, which is a little bigger than the radio inside it
            if (dialog.open && field?.matches('input') && dialog.contains(field)) (field.closest('label') || field).scrollIntoView({ block: 'nearest' });
        });
    }
    window.addEventListener('resize', keepFieldVisible);
    for (const axis of ['horizontal', 'vertical']) window.matchMedia(`(${axis}-viewport-segments: 2)`).addEventListener?.('change', keepFieldVisible);

    document.querySelectorAll('[data-demo]').forEach(b => {
        b.hidden = false;
        b.addEventListener('click', () => {
            opener = b;
            dialog.showModal();
            start(b.dataset.demo);
        });
    });
    document.getElementById('demo-close').addEventListener('click', () => dialog.close());
    // Escape closes a modal dialog natively. However it closes, clear what was typed and return focus.
    dialog.addEventListener('close', () => {
        if (dialog.open) return; // the event arrives late, and another demo may already be open
        stage.replaceChildren();
        status.textContent = '';
        // Browsers usually restore focus themselves. Step in only if they didn't, and never move it off something newer.
        if (document.activeElement === document.body) opener?.focus({ preventScroll: true });
        opener = null;
    });
})();
