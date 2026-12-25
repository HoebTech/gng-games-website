// Playable demo checks, run one PART at a time by run.js.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const U = process.env.U, PART = process.env.PART;
let pass = 0, fail = 0;
const ok = (name, good, extra = '') => { good ? pass++ : fail++; if (!good) console.log('FAIL', name, extra); };
const same = (name, got, want) => ok(name, got === want, `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

(async () => {
    const browser = await chromium.launch();
    async function page(w = 390, h = 844, opt = {}) {
        const context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 1100, reducedMotion: 'reduce', ...opt });
        const p = await context.newPage();
        p.setDefaultTimeout(5000);
        p.errs = [];
        p.on('pageerror', e => p.errs.push(e.message));
        p.sent = [];
        p.on('request', r => p.sent.push(r.url()));
        p.on('websocket', s => p.sent.push(s.url()));
        await p.route('**/*', r => /^(localhost|fonts\.(googleapis|gstatic)\.com)$/.test(new URL(r.request().url()).hostname) ? r.continue() : r.abort());
        if (!opt.wait) { await p.goto(U); await p.evaluate(() => document.fonts.ready); }
        return p;
    }
    const D = p => p.locator('#demo');
    const open = (p, game) => p.click(`[data-demo="${game}"]`);
    const status = async p => (await p.locator('#demo-status').textContent()).replace(/\u00a0/g, '');
    const score = async p => Number((await p.locator('#demo-score').textContent()).match(/\d+$/)[0]);
    const active = p => p.evaluate(() => { const e = document.activeElement; return e.id || e.dataset.demo || e.textContent.trim() || e.getAttribute('aria-label'); });
    const heading = p => p.locator('.d-end h3').textContent();
    const result = p => p.locator('.d-result').textContent();
    const again = p => p.getByRole('button', { name: 'Play again' }).click();
    const close = p => p.context().close();

    if (PART === 'linked') {
        const p = await page(), I = p.locator('.d-chain input');
        await open(p, 'linked');
        same('six words', await p.locator('.d-link').count(), 6);
        same('four to find', await I.count(), 4);
        same('first and last shown', (await p.locator('.d-link.end .d-word').allTextContents()).join(), 'Coffee,Mate');
        same('no submit', await p.locator('#demo [type=submit]').count(), 0);
        const example = (await p.locator('#how-it-works, #example').first().textContent()).toLowerCase();
        ok('chain differs from the worked example', !['coffee', 'table', 'tennis', 'ball', 'mate'].some(w => new RegExp(`\\b${w}\\b`).test(example)));
        await I.nth(0).pressSequentially('tabl');
        same('part word does not lock', await score(p), 0);
        await I.nth(0).press('Enter');
        same('Enter does not lock a part word', await score(p), 0);
        await I.nth(0).pressSequentially('e');
        same('locks on last letter', await score(p), 100);
        ok('locked field is read-only', await I.nth(0).evaluate(e => e.readOnly));
        ok('focus moves to next word', await I.nth(1).evaluate(e => e === document.activeElement));
        await I.nth(1).fill('soccer');
        ok('wrong word flagged', await I.nth(1).getAttribute('aria-invalid') === 'true' && /Not in this chain/.test(await status(p)));
        same('wrong word costs nothing', await score(p), 100);
        await I.nth(1).fill('club');
        same('short word not flagged while typing', await I.nth(1).getAttribute('aria-invalid'), null);
        await I.nth(1).press('Tab');
        same('short wrong word flagged on leaving', await I.nth(1).getAttribute('aria-invalid'), 'true');
        await I.nth(1).fill('');
        same('flag clears', await I.nth(1).getAttribute('aria-invalid'), null);
        await I.nth(3).fill('  ROOM ');
        same('any order, case and spaces', await score(p), 200);
        ok('focus wraps to an unsolved word', await I.nth(1).evaluate(e => e === document.activeElement));
        await p.getByRole('button', { name: 'Show first letters' }).click();
        ok('first letters shown free', /^T, 6/.test(await I.nth(1).getAttribute('placeholder')) && await score(p) === 200);
        await I.nth(1).pressSequentially('Tennis');
        await I.nth(2).pressSequentially('ball');
        same('complete', await heading(p), 'Chain complete!');
        same('full score', await result(p), '400 of 400 demo points.');
        same('focus on result', await active(p), 'Chain complete!');
        await again(p);
        ok('replay is clean', await score(p) === 0 && (await I.evaluateAll(l => l.every(e => !e.value && !e.readOnly))) && await p.locator('.d-end').count() === 0);
        await I.nth(2).fill('ball');
        await p.getByRole('button', { name: 'Reveal the chain' }).click();
        same('reveal keeps earned points only', await result(p), '100 of 400 demo points.');
        same('reveal fills the chain', (await I.evaluateAll(l => l.map(e => e.value))).join(), 'Table,Tennis,Ball,Room');
        await again(p);
        await I.nth(0).fill('table');
        await p.getByRole('button', { name: 'Start over' }).click();
        same('start over resets', await score(p), 0);
        ok('no page errors', !p.errs.length, p.errs);
        await close(p);
    }

    if (PART === 'top') {
        const p = await page(), I = p.locator('#d-pack'), row = n => p.locator('.d-slot').nth(n - 1), hint = n => row(n).locator('.d-hint');
        const type = t => I.pressSequentially(t);
        await open(p, 'off-the-top');
        same('seven answers', await p.locator('.d-slot').count(), 7);
        same('first letters', (await p.locator('.d-mask').allTextContents()).map(t => t[0]).join(''), 'TCSMUPD');
        same('no submit button', await p.locator('#demo [type=submit]').count(), 0);
        await type('toothbrus');
        same('part answer does not lock', await score(p), 0);
        await type('h');
        same('locks as typed', await score(p), 100);
        same('field clears', await I.inputValue(), '');
        await type('es');
        await p.waitForTimeout(900);
        await type('my SOCKS');
        same('plural tail, pause and "my" are forgiven', await score(p), 200);
        await I.fill('');
        await type('socks');
        ok('duplicate scores nothing', await score(p) === 200 && /already locked/.test(await status(p)));
        await I.fill('surfboard');
        await I.press('Enter');
        ok('wrong guess is free', await score(p) === 200 && /No points lost/.test(await status(p)) && await I.inputValue() === '');
        await I.press('Enter');
        ok('empty guess', /Type an answer/.test(await status(p)));
        await hint(2).click();
        ok('hint shows a letter and costs 20', /^c h _/i.test(await row(2).locator('.d-mask').textContent()) && await row(2).locator('.d-worth').textContent() === '80');
        same('hint alone never lowers the score', await score(p), 200);
        ok('hint keeps focus', await hint(2).evaluate(e => e === document.activeElement));
        await type('phone charger');
        same('alias at hint price', await score(p), 280);
        for (let i = 0; i < 6; i++) await hint(6).click({ force: true });
        ok('hints stop at 20 points', await row(6).locator('.d-worth').textContent() === '20' && await hint(6).getAttribute('aria-disabled') === 'true');
        ok('hints never finish the word', (await row(6).locator('.d-mask').textContent()).includes('_'));
        await type('pjs');
        same('floor price', await score(p), 300);
        await type('meds'); await type('undies'); await type('deodorant');
        same('cleared', await heading(p), 'You cleared the board!');
        same('final score', await result(p), '7 of 7 answers. 600 of 700 demo points.');
        same('focus on result', await active(p), 'You cleared the board!');
        await again(p);
        ok('replay is clean', await score(p) === 0 && await p.locator('.d-slot.locked').count() === 0 && await row(6).locator('.d-worth').textContent() === '100');
        for (const w of ['toothbrush', 'charger', 'socks', 'medicine', 'underwear', 'pajamas', 'deodorant']) await type(w);
        same('perfect score', await result(p), '7 of 7 answers. 700 of 700 demo points.');
        await again(p);
        await type('sock');
        await p.getByRole('button', { name: 'Reveal the rest' }).click();
        same('reveal', await result(p), '1 of 7 answers. 100 of 700 demo points.');
        ok('board revealed', !(await p.locator('.d-slots').textContent()).includes('_'));
        await again(p);
        await p.waitForTimeout(3000);
        same('nothing happens on a timer', await p.locator('.d-end').count(), 0);
        ok('no page errors', !p.errs.length, p.errs);
        await close(p);
    }

    if (PART === 'survey') {
        const p = await page(), I = p.locator('.d-guesses input'), go = p.getByRole('button', { name: 'Submit guesses' });
        const fill = async (...t) => { for (let i = 0; i < 3; i++) await I.nth(i).fill(t[i]); };
        const play = async (...t) => { await fill(...t); await go.click(); const r = await result(p); await again(p); return r; };
        await open(p, 'survey');
        same('three guesses', await I.count(), 3);
        ok('answers hidden until submit', !/restart|complain/i.test(await p.locator('.d-board').textContent()));
        ok('simulated data labelled', /Simulated data.*made up.*not taken from a real survey/.test(await p.locator('.d-sim').textContent()));
        await go.click();
        ok('empty guesses refused', await p.locator('.d-end').count() === 0 && (await p.locator('.d-error').allTextContents()).every(t => t === 'Type a guess here.'));
        ok('focus on first problem', await I.nth(0).evaluate(e => e === document.activeElement));
        await fill('read', '!!!', 'complain');
        await go.click();
        same('symbols are not a guess', await p.locator('.d-error').nth(1).textContent(), 'Type a guess here.');
        await fill('restart the router', 'read', 'Reboot the modem!');
        await go.click();
        ok('alias duplicate refused', /Same idea as guess 1/.test(await p.locator('.d-error').nth(2).textContent()) && await p.locator('.d-end').count() === 0);
        await fill('bake', 'read', ' BAKE ');
        await go.click();
        ok('off-board duplicate refused', /Same idea as guess 1/.test(await p.locator('.d-error').nth(2).textContent()));
        await I.nth(2).fill('yell at the router box');
        same('error clears on typing', await p.locator('.d-error').nth(2).textContent(), '');
        await I.nth(2).press('Enter');
        same('mixed result', await result(p), '2 of 3 guesses on the board. 31 of a possible 72 demo points.');
        same('ranked reveal', (await p.locator('.d-points').allTextContents()).map(parseFloat).join(), '34,22,16,12,9,7');
        ok('miss listed', /“bake”/.test(await p.locator('.d-end').textContent()));
        same('two matches marked', await p.locator('.d-rank.hit').count(), 2);
        same('focus on result', await active(p), 'Survey says…');
        await again(p);
        ok('replay is clean', await score(p) === 0 && (await I.evaluateAll(l => l.every(e => !e.value))) && await p.locator('.d-rank.shown').count() === 0);
        same('best three', await play('unplug it', 'freak out', 'use my phone'), '3 of 3 guesses on the board. 72 of a possible 72 demo points.');
        same('lower three', await play('Monopoly', 'book', 'go for a walk'), '3 of 3 guesses on the board. 28 of a possible 72 demo points.');
        same('lookalikes do not score', await play('play video games', 'call the phone company', 'fix dinner'), '0 of 3 guesses on the board. 0 of a possible 72 demo points.');
        await fill('<img src=x onerror=alert(1)>', 'nap', 'cook');
        await go.click();
        ok('typed HTML stays text', await p.locator('#demo img').count() === 0 && (await p.locator('.d-end').textContent()).includes('<img src=x'));
        ok('no page errors', !p.errs.length, p.errs);
        await close(p);
    }

    if (PART === 'trivia') {
        const p = await page(), C = p.locator('.d-choice'), submit = p.getByRole('button', { name: 'Submit answer' });
        const answer = async i => { await C.nth(i).click(); await submit.click(); };
        const next = () => p.getByRole('button', { name: /Next question|See final score/ }).click();
        await open(p, 'trivia');
        same('four choices', await C.count(), 4);
        await submit.click();
        ok('needs a choice', /Pick an answer first/.test(await p.locator('.d-error').textContent()) && await score(p) === 0);
        await C.nth(0).click();
        same('error clears', await p.locator('.d-error').textContent(), '');
        same('no feedback before submit', await p.locator('.d-feedback').count(), 0);
        await C.nth(1).click(); await submit.click();
        ok('right answer feedback', /Correct! 100 points/.test(await p.locator('.d-feedback').textContent()) && await score(p) === 100);
        same('answers lock after submit', await p.locator('.d-choice input:disabled').count(), 4);
        same('focus on next', await active(p), 'Next question');
        await next();
        ok('question 2 focused', /Question 2 of 3/.test(await active(p)));
        await answer(0);
        ok('wrong answer feedback names the answer', /Not this time. It’s Maine/.test(await p.locator('.d-feedback').textContent()) && await score(p) === 100);
        await next(); await answer(0);
        same('last button', await active(p), 'See final score');
        await next();
        same('final score', await result(p), '2 of 3 correct. 200 of 300 demo points.');
        same('recap', await p.locator('.d-recap li').count(), 3);
        same('focus on result', await active(p), 'Final score.');
        await again(p);
        ok('replay is clean', await score(p) === 0 && await p.locator('.d-choice input:checked').count() === 0 && /Question 1/.test(await p.locator('legend').textContent()));
        for (const i of [1, 2, 0]) { await answer(i); await next(); }
        same('perfect', await heading(p), 'Perfect round!');
        await again(p);
        await answer(1);
        await p.getByRole('button', { name: 'Start over' }).click();
        ok('start over resets', await score(p) === 0 && /Question 1/.test(await p.locator('legend').textContent()));
        ok('no page errors', !p.errs.length, p.errs);
        await close(p);
    }

    if (PART === 'dialog') {
        for (const w of [390, 1440]) for (const g of ['linked', 'off-the-top', 'survey', 'trivia']) {
            const p = await page(w), B = p.locator(`[data-demo="${g}"]`), t = `${g} @${w} `;
            await B.focus();
            const y = await p.evaluate(() => scrollY);
            await p.keyboard.press('Enter');
            ok(t + 'opens by key as a named modal', await p.getByRole('dialog', { name: /Linked Up|Off the Top|Survey Says|Trivia/ }).isVisible() && await p.evaluate(() => document.querySelector('#demo').matches(':modal')));
            same(t + 'focus starts on title', await active(p), 'demo-title');
            ok(t + 'has instructions and demo label', /How to play/.test(await D(p).textContent()) && /Simplified demo.*demo scoring, not a live game/.test(await D(p).textContent()));
            let escaped = false, ringless = [];
            for (let i = 0; i < 40; i++) {
                await p.keyboard.press(i < 25 ? 'Tab' : 'Shift+Tab');
                const s = await p.evaluate(() => { const e = document.activeElement, r = e.matches('.d-choice input') ? e.parentElement : e, c = getComputedStyle(r); return { out: e !== document.body && !e.closest('#demo'), ring: e === document.body || e.matches('#demo, .demo-body') || (c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) >= 2), name: e.className }; });
                escaped ||= s.out; if (!s.ring) ringless.push(s.name);
            }
            ok(t + 'Tab never reaches the page behind', !escaped);
            ok(t + 'focus ring everywhere', !ringless.length, ringless);
            await p.keyboard.press('Escape');
            ok(t + 'Escape closes, focus and scroll return', !await D(p).isVisible() && await active(p) === g && await p.evaluate(() => scrollY) === y);
            await p.waitForFunction(() => !document.querySelector('#demo-stage > *')).catch(() => {});
            same(t + 'content cleared on close', await p.locator('#demo-stage > *').count(), 0);
            await p.keyboard.press('Space');
            await p.click('#demo-close');
            ok(t + 'close button returns focus', !await D(p).isVisible() && await active(p) === g);
            await close(p);
        }
        // Keyboard only, start to finish
        const p = await page(1440), K = p.keyboard;
        const tabTo = async re => { for (let i = 0; i < 30; i++) { await K.press('Tab'); if (re.test(await active(p) || '')) return; } throw new Error('cannot tab to ' + re); };
        const field = async () => { for (let i = 0; i < 30; i++) { await K.press('Tab'); if (await p.evaluate(() => document.activeElement.matches('#demo-stage input'))) return; } };
        await p.locator('[data-demo=linked]').focus(); await K.press('Enter'); await field();
        for (const w of ['table', 'tennis', 'ball', 'room']) await K.type(w);
        same('keyboard: linked up', await result(p), '400 of 400 demo points.');
        await tabTo(/Close demo/); await K.press('Enter');
        same('keyboard: focus back', await active(p), 'linked');
        await p.locator('[data-demo=off-the-top]').focus(); await K.press('Enter'); await field();
        for (const w of ['charger', 'socks', 'toothbrush', 'medicine', 'underwear', 'pajamas', 'deodorant']) await K.type(w);
        same('keyboard: off the top', await result(p), '7 of 7 answers. 700 of 700 demo points.'); await K.press('Escape');
        await p.locator('[data-demo=survey]').focus(); await K.press('Enter'); await field();
        await K.type('reboot'); await K.press('Tab'); await K.type('cry'); await K.press('Tab'); await K.type('hotspot'); await K.press('Enter');
        same('keyboard: survey', await result(p), '3 of 3 guesses on the board. 72 of a possible 72 demo points.'); await K.press('Escape');
        await p.locator('[data-demo=trivia]').focus(); await K.press('Enter');
        for (const n of [1, 2, 0]) { await field(); await K.press('Space'); for (let i = 0; i < n; i++) await K.press('ArrowDown'); await K.press('Enter'); await K.press('Enter'); }
        same('keyboard: trivia', await result(p), '3 of 3 correct. 300 of 300 demo points.');
        await K.press('Escape');
        // Close and reopen in the same moment: the late close event must not wipe the new game
        await p.evaluate(() => { document.querySelector('[data-demo=linked]').click(); document.querySelector('#demo-close').click(); document.querySelector('[data-demo=survey]').click(); });
        await p.waitForTimeout(300);
        const kept = await p.locator('.d-guesses input').count() === 3 && await active(p) === 'demo-title';
        await p.evaluate(() => { document.querySelector('#demo-close').click(); document.querySelector('[data-demo=trivia]').focus(); });
        await p.waitForTimeout(300);
        same('late close event never steals focus', await active(p), 'trivia');
        // Safari does not focus a button on click, so nothing is restored natively there
        await p.evaluate(() => { document.activeElement.blur(); document.querySelector('[data-demo=linked]').click(); document.querySelector('#demo-close').click(); });
        await p.waitForTimeout(300);
        same('focus returns even if the button never had it', await active(p), 'linked');
        ok('instant reopen keeps the new game', kept);
        await close(p);

        const q = await page(1440);
        same('four demo buttons', await q.locator('[data-demo]:visible').count(), 4);
        same('none on Music Bingo or Karaoke', await q.locator(':is(#bingo, #karaoke) :is(button, input)').count(), 0);
        for (const [id, name] of [['linked', 'Linked Up'], ['off-the-top', 'Off the Top'], ['survey', 'Survey Says'], ['trivia', 'Trivia']])
            same(`${name} button is on its own card`, await q.locator(`.card#${id}, .card:has(#${id})`).locator('[data-demo]').getAttribute('aria-label'), 'Play demo: ' + name);
        await close(q);
        const n = await page(390, 844, { javaScriptEnabled: false, wait: true });
        await n.goto(U);
        ok('no JavaScript: no dead demo buttons, all cards and booking links', await n.locator('[data-demo]:visible').count() === 0 && !await D(n).isVisible() && await n.locator('.card:visible').count() === 6 && await n.locator('.card a.pick:visible').count() === 6);
        await close(n);
        const m = await page(390, 844, { reducedMotion: 'no-preference' });
        await open(m, 'linked');
        ok('motion on by default', await D(m).evaluate(e => getComputedStyle(e).animationName) === 'd-in');
        await close(m);
        const s = await page(390);
        await open(s, 'survey');
        await s.locator('.d-guesses input').nth(0).fill('a'); await s.locator('.d-guesses input').nth(1).fill('b'); await s.locator('.d-guesses input').nth(2).fill('c');
        await s.getByRole('button', { name: 'Submit guesses' }).click();
        same('reduced motion: nothing animates', await s.evaluate(() => document.querySelector('#demo').getAnimations({ subtree: true }).length), 0);
        await close(s);
    }

    // Each game at its start, partway and finished state
    const STATES = [
        ['linked', async () => {}], ['linked', async p => { await p.locator('.d-chain input').first().fill('wrongs'); }],
        ['linked', async p => { await p.locator('.d-chain input').first().fill('table'); await p.click('text=Reveal the chain'); }],
        ['off-the-top', async p => { for (let i = 0; i < 4; i++) for (let n = 0; n < 7; n++) await p.locator('.d-hint').nth(n).click({ force: true }); }],
        ['off-the-top', async p => { await p.locator('#d-pack').fill('socks'); await p.locator('.d-hint').nth(0).click(); }],
        ['off-the-top', async p => { await p.locator('#d-pack').fill('socks'); await p.click('text=Reveal the rest'); }],
        ['survey', async () => {}], ['survey', async p => { await p.click('text=Submit guesses'); }],
        ['survey', async p => { const I = p.locator('.d-guesses input'); await I.nth(0).fill('restart ' + 'w'.repeat(32)); await I.nth(1).fill('m'.repeat(40)); await I.nth(2).fill('read'); await p.click('text=Submit guesses'); }],
        ['trivia', async p => { await p.click('text=Submit answer'); }],
        ['trivia', async p => { await p.locator('.d-choice').first().click(); await p.click('text=Submit answer'); }],
        ['trivia', async p => { for (let i = 0; i < 3; i++) { await p.locator('.d-choice').nth(3).click(); await p.click('text=Submit answer'); await p.click(i < 2 ? 'text=Next question' : 'text=See final score'); } }],
    ];

    if (PART === 'layout') await Promise.all([[320, 568], [360, 640], [390, 844], [430, 932], [760, 900], [761, 900], [820, 1180], [1440, 900], [740, 360]].map(async ([w, h]) => {
        const p = await page(w, h);
        for (const [i, [g, setup]] of STATES.entries()) {
            await open(p, g);
            await setup(p);
            const bad = await p.evaluate(() => {
                const box = document.querySelector('#demo').getBoundingClientRect(), out = [];
                if (box.left < -1 || box.right > innerWidth + 1 || box.top < -1 || box.bottom > innerHeight + 1) out.push('dialog off screen');
                for (const e of document.querySelectorAll('#demo *')) {
                    if (e.closest('.sr') || e.closest('svg')) continue;
                    const r = e.getBoundingClientRect();
                    if (!r.width) continue;
                    if (r.left < box.left - 1 || r.right > box.right + 1) out.push('spills: ' + e.className);
                    if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' && !e.matches('input')) out.push(`clips: ${e.className} ${e.scrollWidth}>${e.clientWidth}`);
                    if (e.matches('button, a, input') && r.height < 44) out.push('small target: ' + e.textContent);
                    if (e.matches('input[type=text]') && parseFloat(getComputedStyle(e).fontSize) < 16) out.push('iOS would zoom: ' + e.className);
                }
                return [...new Set(out)];
            });
            ok(`${g} state ${i} fits ${w}x${h}`, !bad.length, bad.join('; '));
            const last = p.locator('#demo .demo-note');
            await last.scrollIntoViewIfNeeded();
            ok(`${g} state ${i} scrolls to the end ${w}x${h}`, await last.evaluate(e => e.getBoundingClientRect().bottom <= innerHeight + 1));
            await p.keyboard.press('Escape');
        }
        ok(`no page errors ${w}`, !p.errs.length, p.errs);
        await close(p);
    }));

    if (PART === 'axe') await Promise.all([[320, 568], [390, 844], [1440, 900]].map(async ([w, h]) => {
        const p = await page(w, h);
        await p.evaluate(fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'));
        for (const [i, [g, setup]] of STATES.entries()) {
            await open(p, g);
            await setup(p);
            const r = await p.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
            ok(`axe ${g} state ${i} @${w}`, !r.violations.length, JSON.stringify(r.violations.map(v => [v.id, v.nodes.length, v.nodes[0].html.slice(0, 160), v.nodes[0].failureSummary.slice(0, 240)])));
            await p.keyboard.press('Escape');
        }
        await close(p);
    }));

    if (PART === 'privacy') {
        // Play all four games with recognisable typing. Returns the strings that must never leave the page.
        const secrets = ['zqxlinked', 'zqxpack', 'zqxsurvey'];
        const dialogOnly = ['Name something people forget to pack', 'How many keys does a standard'];
        async function playAll(p) {
            const type = (l, t) => l.pressSequentially(t);
            await open(p, 'linked'); await type(p.locator('.d-chain input').first(), secrets[0]); await p.click('text=Reveal the chain'); await p.click('text=Play again'); await p.keyboard.press('Escape');
            await open(p, 'off-the-top'); await p.locator('.d-hint').first().click(); await type(p.locator('#d-pack'), secrets[1]); await p.keyboard.press('Enter'); await type(p.locator('#d-pack'), 'socks'); await p.click('text=Reveal the rest'); await p.keyboard.press('Escape');
            await open(p, 'survey'); const I = p.locator('.d-guesses input'); await type(I.nth(0), secrets[2]); await type(I.nth(1), 'reboot'); await type(I.nth(2), 'nap'); await I.nth(0).selectText(); await p.keyboard.press('Control+C'); await p.click('text=Submit guesses'); await p.click('#demo-close');
            await open(p, 'trivia'); await p.locator('.d-choice').first().click(); await p.click('text=Submit answer'); await p.keyboard.press('Escape');
        }
        // 1. The demos themselves make no requests and store nothing
        let p = await page();
        await p.waitForLoadState('load'); await p.waitForTimeout(300);
        const store = () => p.evaluate(async () => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie, location.href, (await indexedDB.databases()).length]));
        const before = await store(), count = p.sent.length;
        await playAll(p);
        await p.waitForTimeout(300);
        same('playing makes no requests', p.sent.slice(count).join(), '');
        same('playing stores nothing', await store(), before);
        ok('no page errors', !p.errs.length, p.errs);
        await close(p);
        const src = fs.readFileSync(path.join(__dirname, '../demos.js'), 'utf8');
        ok('no network, storage or analytics calls in demos.js', !/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|\.cookie|posthog\.|innerHTML/.test(src));

        // 2. The real PostHog library with autocapture and session replay switched on, answered locally
        // PostHog ignores automated browsers, so look like an ordinary one
        p = await page(390, 844, { wait: true, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36' });
        await p.addInitScript(() => {
            Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
            Object.defineProperty(Navigator.prototype, 'userAgentData', { get: () => undefined });
            // Record every body handed to the network, including binary ones the test runner cannot read
            window.__sent = [];
            const keep = async body => { if (body) { const b = new Uint8Array(await new Response(body).arrayBuffer()); let s = ''; for (const x of b) s += String.fromCharCode(x); window.__sent.push(btoa(s)); } };
            const { fetch, XMLHttpRequest: X } = window, send = X.prototype.send, beacon = navigator.sendBeacon;
            window.fetch = function (url, o) { keep(o && o.body); return fetch.apply(this, arguments); };
            X.prototype.send = function (body) { keep(body); return send.apply(this, arguments); };
            Navigator.prototype.sendBeacon = function (url, body) { keep(body); return beacon.apply(this, arguments); };
        });
        const dist = path.join(path.dirname(require.resolve('posthog-js/package.json')), 'dist');
        const files = new Set();
        await p.route(/posthog\.com/, r => {
            const url = new URL(r.request().url()), name = path.basename(url.pathname), file = path.join(dist, name);
            const head = { 'access-control-allow-origin': '*' };
            if (url.pathname.includes('/static/') && fs.existsSync(file)) { files.add(name); return r.fulfill({ contentType: 'text/javascript', headers: head, body: fs.readFileSync(file) }); }
            const config = { supportedCompression: [], autocapture_opt_out: false, heatmaps: true, captureDeadClicks: true, sessionRecording: { endpoint: '/s/', recorderVersion: 'v2', scriptConfig: null, sampleRate: null, minimumDurationMilliseconds: 0, consoleLogRecordingEnabled: true }, featureFlags: {}, flags: {}, siteApps: [] };
            if (url.pathname.endsWith('config.js')) return r.fulfill({ contentType: 'text/javascript', headers: head, body: `(window._POSTHOG_REMOTE_CONFIG=window._POSTHOG_REMOTE_CONFIG||{})[${JSON.stringify(url.pathname.split('/')[2])}]={config:${JSON.stringify(config)},siteApps:[]}` });
            return r.fulfill({ json: config, headers: head });
        });
        await p.goto(U);
        await p.waitForFunction(() => window.posthog && posthog.__loaded && posthog.sessionRecordingStarted(), null, { timeout: 15000 }).catch(() => {});
        // Control: the same typing outside the dialog must be seen, or this test proves nothing
        await p.evaluate(() => { const d = document.createElement('div'); d.innerHTML = '<p id="ctl">controltext</p>'; document.querySelector('main').prepend(d); });
        await p.click('#formats-toggle');
        await playAll(p);
        await p.waitForTimeout(1200);
        // Replay data is compressed per event, so read what the recorder and event queue hold too
        await p.evaluate(() => window.dispatchEvent(new Event('beforeunload')));
        await p.waitForTimeout(4000);
        const inflate = s => s.replace(/"((?:\\u001f|\x1f)\\?.(?:[^"\\]|\\.)*)"/g, q => { try { return zlib.gunzipSync(Buffer.from(JSON.parse(q), 'latin1')).toString('utf8'); } catch { return q; } });
        const bodies = (await p.evaluate(() => window.__sent)).map(s => {
            const raw = Buffer.from(s, 'base64');
            try { return zlib.gunzipSync(raw).toString('utf8'); } catch { /* sent uncompressed */ }
            const text = raw.toString('utf8'), data = text.match(/^data=([^&]+)/);
            return data ? Buffer.from(decodeURIComponent(data[1]), 'base64').toString('utf8') : text;
        });
        const seen = bodies.map(inflate).join('\n');
        ok('control: autocapture is on', seen.includes('$autocapture') && seen.includes('View Tournament Formats'), [...files]);
        ok('control: replay is on and readable', seen.includes('$snapshot') && seen.includes('controltext'), [[...files], seen.length]);
        for (const s of [...secrets, ...dialogOnly]) ok(`PostHog never receives "${s}"`, !seen.includes(s));
        ok('no page errors with PostHog', !p.errs.length, p.errs);
        await close(p);
    }

    console.log(`[demos ${PART}] ${pass} passed, ${fail} failed`);
    await browser.close();
    process.exit(fail ? 1 : 0);
})().catch(e => { console.log(`FAIL ${PART} stopped:`, e.message); console.log(`[demos ${PART}] ${pass} passed, ${fail + 1} failed`); process.exit(1); });
