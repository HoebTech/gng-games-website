// Cover screens, foldable hinges and rotation, run one PART at a time by run.js.
// Hinges are simulated in Chromium as a 20px display feature across the middle of the screen.
// page.screenshot() and page.setViewportSize() drop that feature, so it has to be set again after either.
const { chromium } = require('playwright');
const U = process.env.U, PART = process.env.PART;
let pass = 0, fail = 0;
const ok = (name, good, extra = '') => { good ? pass++ : fail++; if (!good || process.env.V) console.log(good ? 'PASS' : 'FAIL', name, good ? '' : JSON.stringify(extra)); };
const HINGE = 20;

(async () => {
    const browser = await chromium.launch();

    async function page(w, h, opt = {}) {
        const context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 1100, reducedMotion: 'reduce', ...opt });
        const p = await context.newPage();
        p.setDefaultTimeout(5000);
        p.setDefaultNavigationTimeout(30000);
        p.errs = [];
        p.on('pageerror', e => p.errs.push(e.message));
        await p.route('**/*', r => /^(localhost|fonts\.(googleapis|gstatic)\.com)$/.test(new URL(r.request().url()).hostname) ? r.continue() : r.abort());
        p.cdp = await context.newCDPSession(p);
        await p.goto(U);
        await p.evaluate(() => document.fonts.ready);
        return p;
    }
    // 'book' has a vertical hinge (left and right panes), 'table' a horizontal one (top and bottom)
    async function posture(p, kind, w, h) {
        const size = kind === 'book' ? w : h, from = Math.floor((size - HINGE) / 2);
        await p.cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false,
            displayFeature: { orientation: kind === 'book' ? 'vertical' : 'horizontal', offset: from, maskLength: HINGE } });
        p.hinge = { from, to: from + HINGE };
        const query = `(${kind === 'book' ? 'horizontal' : 'vertical'}-viewport-segments: 2)`;
        await p.waitForFunction(q => matchMedia(q).matches, query);
    }
    const close = p => p.context().close();

    // Every run of text and every control, in the page or the open demo, that lies across a vertical hinge
    const acrossBook = p => p.evaluate(({ from, to }) => {
        const root = document.querySelector('#demo[open]') || document.body, out = [];
        const shown = e => !e.closest('.sr, .sprite, .skip, svg, [aria-hidden="true"]') && getComputedStyle(e).visibility !== 'hidden' && e.getClientRects().length;
        const across = r => r.width && r.left < to - .5 && r.right > from + .5;
        const text = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n; (n = text.nextNode());) {
            if (!n.textContent.trim() || !shown(n.parentElement)) continue;
            const range = document.createRange();
            range.selectNodeContents(n);
            if ([...range.getClientRects()].some(across)) out.push('text: ' + n.textContent.trim().slice(0, 40));
        }
        const boxes = 'a, button, input, label, [role="img"], h1, h2, h3, h4, .demo-head, .card, .step, .formats li, .faq li, .bring-list li, .t-art, .cmp-cards li, .d-rank, .d-slot';
        for (const e of root.querySelectorAll(boxes)) if (shown(e) && across(e.getBoundingClientRect())) out.push('box: ' + (e.className || e.tagName));
        return [...new Set(out)].slice(0, 10);
    }, p.hinge);

    const box = (p, selector) => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height }; }, selector);
    const headline = p => p.evaluate(() => {
        const h1 = document.querySelector('.hero h1'), walk = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT), tops = [];
        for (let n; (n = walk.nextNode());) {
            const range = document.createRange();
            range.selectNodeContents(n);
            for (const r of range.getClientRects()) if (r.width > 1 && !tops.some(t => Math.abs(t - r.top) < 8)) tops.push(r.top);
        }
        return { size: parseFloat(getComputedStyle(h1).fontSize), h2: parseFloat(getComputedStyle(document.querySelector('.games .h2')).fontSize), lines: tops.length };
    });
    const overflow = p => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const columns = (p, s) => p.evaluate(sel => new Set([...document.querySelectorAll(sel)].map(e => Math.round(e.getBoundingClientRect().left))).size, s);

    // Each game at its start, partway and finished
    const GAMES = [
        ['linked', async p => { await p.locator('.d-chain input').first().fill('table'); }, async p => { await p.click('text=Reveal the chain'); }],
        ['off-the-top', async p => { await p.locator('#d-pack').fill('socks'); await p.locator('.d-hint').first().click(); }, async p => { await p.click('text=Reveal the rest'); }],
        ['survey', async p => { await p.click('text=Submit guesses'); }, async p => { const I = p.locator('.d-guesses input'); await I.nth(0).fill('restart ' + 'w'.repeat(32)); await I.nth(1).fill('m'.repeat(40)); await I.nth(2).fill('read'); await p.click('text=Submit guesses'); }],
        ['trivia', async p => { await p.locator('.d-choice').first().click(); await p.click('text=Submit answer'); }, async p => { for (const last of [false, true]) { await p.click(last ? 'text=See final score' : 'text=Next question'); if (!last) { await p.locator('.d-choice').nth(1).click(); await p.click('text=Submit answer'); await p.click('text=Next question'); await p.locator('.d-choice').nth(0).click(); await p.click('text=Submit answer'); } } }],
    ];

    /* ============ NO HINGE: hero hierarchy, cover screens, header button ============ */
    if (PART === 'hero') {
        for (const [w, h] of [[640, 800], [673, 841], [700, 800], [720, 640], [760, 900]]) {
            const p = await page(w, h), t = await headline(p);
            ok(`headline is 8vw @${w}`, Math.abs(t.size - w * .08) < .6, t);
            ok(`section heading clamp @${w}`, Math.abs(t.h2 - Math.min(52, Math.max(40, w * .065))) < .6, t);
            ok(`headline leads the section heading @${w}`, t.size > t.h2, t);
            ok(`headline under four lines @${w}`, t.lines <= 3, t);
            ok(`two card columns @${w}`, await columns(p, '.card') === 2);
            await close(p);
        }
        for (const [w, h] of [[280, 653], [320, 568], [344, 882], [390, 844], [673, 841], [720, 640], [820, 1180], [884, 344], [1114, 720], [1440, 900]]) {
            const p = await page(w, h), t = await headline(p);
            ok(`headline under four lines @${w}x${h}`, t.lines <= 3, t);
            const sizes = await p.evaluate(() => [...document.querySelectorAll('.hero .buzz')].map(b => parseFloat(getComputedStyle(b).fontSize)));
            if (w < 480) ok(`28px hero button labels @${w}`, sizes.every(s => s === 28), sizes);
            if (w <= 1080) ok(`header booking button at least 48px tall @${w}`, (await box(p, '.header-cta .solid')).height >= 48);
            const header = await p.evaluate(() => { const row = document.querySelector('.header-row').getBoundingClientRect(); return [...document.querySelectorAll('.header-row > :first-child, .header-cta > *')].filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect()).every(r => r.left >= row.left - 1 && r.right <= row.right + 1); });
            ok(`header fits @${w}`, header);
            ok(`no sideways overflow @${w}x${h}`, await overflow(p) <= 0);
            await p.click('#formats-toggle');
            ok(`no sideways overflow with formats open @${w}x${h}`, await overflow(p) <= 0);
            await close(p);
        }
        // Resizing and rotating with the menu open
        const p = await page(390, 844);
        await p.tap('#menu-toggle');
        await p.setViewportSize({ width: 390, height: 700 });
        ok('menu survives a height-only change (browser toolbar)', await p.locator('#mobile-menu').isVisible());
        await p.setViewportSize({ width: 844, height: 390 });
        await p.waitForTimeout(100);
        ok('menu closes on rotate', !await p.locator('#mobile-menu').isVisible() && await p.getAttribute('#menu-toggle', 'aria-expanded') === 'false');
        await close(p);
    }

    /* ============ BOOK POSTURE ============ */
    if (PART === 'book') await Promise.all([[673, 841], [720, 540], [884, 1104], [884, 344], [1114, 720], [1440, 900]].map(async ([w, h]) => {
        const p = await page(w, h), at = `@${w}x${h}`;
        await posture(p, 'book', w, h);
        const t = await headline(p);
        if (h > 480) ok(`headline is 14% of a pane ${at}`, Math.abs(t.size - p.hinge.from * .14) < .6, t);
        ok(`headline under four lines ${at}`, t.lines <= 3, t);
        ok(`headline leads the section heading ${at}`, h <= 480 || t.size > t.h2, t);
        const book = await box(p, '.hero .buzz.yellow');
        ok(`hero Book an Event in first view ${at}`, book.bottom <= h, book);
        let bad = await acrossBook(p);
        ok(`page clear of hinge ${at}`, !bad.length, bad);
        ok(`two card columns ${at}`, await columns(p, '.card') === 2);
        ok(`no sideways overflow ${at}`, await overflow(p) <= 0);
        await p.click('#formats-toggle');
        bad = await acrossBook(p);
        ok(`tournament formats clear of hinge ${at}`, !bad.length, bad);
        await p.click('#formats-close');
        ok(`View Tournament Formats regains focus off the hinge ${at}`, await p.evaluate(() => document.activeElement.id === 'formats-toggle'));
        await p.evaluate(() => scrollTo(0, 0));
        ok(`drawer replaces the link row ${at}`, !await p.locator('.nav').isVisible() && await p.locator('#menu-toggle').isVisible());
        await p.click('#menu-toggle');
        bad = await acrossBook(p);
        ok(`menu clear of hinge ${at}`, !bad.length, bad);
        await p.locator('#mobile-menu').getByRole('link', { name: 'Tournaments' }).click();
        ok(`menu link navigates and closes ${at}`, p.url().endsWith('#tournaments') && !await p.locator('#mobile-menu').isVisible());
        for (const [game, middle, end] of GAMES) {
            await p.click(`[data-demo="${game}"]`);
            for (const [stage, step] of [['start', null], ['partway', middle], ['finished', end]]) {
                if (step) await step(p);
                bad = await acrossBook(p);
                const d = await box(p, '#demo');
                ok(`${game} ${stage} stays in one pane ${at}`, !bad.length && d.right <= p.hinge.from + .5 && d.bottom <= h + .5, [bad, d]);
            }
            await p.click('#demo-close');
        }
        // Keyboard: every stop is off the hinge
        await p.evaluate(() => { scrollTo(0, 0); document.getElementById('tournament-formats').classList.add('open'); document.activeElement.blur(); });
        const stops = [];
        for (let i = 0; i < 45; i++) {
            await p.keyboard.press('Tab');
            const r = await p.evaluate(() => { const e = document.activeElement, b = e.getBoundingClientRect(); return e === document.body ? null : [b.left, b.right, e.textContent.trim().slice(0, 30)]; });
            if (r && r[0] < p.hinge.to && r[1] > p.hinge.from) stops.push(r);
        }
        ok(`Tab never lands across the hinge ${at}`, !stops.length, stops);
        ok(`no page errors ${at}`, !p.errs.length, p.errs);
        await close(p);
    }));

    /* ============ TABLETOP POSTURE ============ */
    if (PART === 'tabletop') await Promise.all([[280, 653], [320, 568], [884, 344], [344, 882], [390, 844], [673, 841], [720, 720], [820, 1180], [884, 1104], [1114, 720], [1440, 900]].map(async ([w, h]) => {
        const p = await page(w, h), at = `@${w}x${h}`;
        await posture(p, 'table', w, h);
        const { from, to } = p.hinge;
        const clear = r => r.bottom <= from + .5 || r.top >= to - .5;
        // A very short screen has no room for the whole hero above the hinge: the rest sits wholly below it
        const short = h <= 480;
        for (const s of ['.site-header', '.hero h1 span', '.hero .lead', '.hero .buzz.cyan', '.hero .buzz.yellow']) {
            const r = await box(p, s), top = !short || s === '.site-header' || s === '.hero h1 span';
            ok(`${s} ${top ? 'above' : 'clear of'} the hinge at load ${at}`, top ? r.bottom <= from + .5 : clear(r) && r.bottom <= h, r);
        }
        if (!short) ok(`hero artwork starts below the hinge ${at}`, (await box(p, '.sign')).top >= to - .5);
        const t = await headline(p);
        ok(`headline under four lines ${at}`, t.lines <= 3, t);
        ok(`no sideways overflow ${at}`, await overflow(p) <= 0);
        if (await p.locator('#menu-toggle').isVisible()) {
            await p.click('#menu-toggle');
            const m = await box(p, '#mobile-menu');
            ok(`menu above the hinge ${at}`, m.bottom <= from + .5, m);
            const last = p.locator('#mobile-menu a').last();
            await last.focus();
            await last.scrollIntoViewIfNeeded();
            const l = await box(p, '#mobile-menu li:last-child a');
            ok(`last menu link reachable above the hinge ${at}`, l.bottom <= from + .5, l);
            await p.keyboard.press('Escape');
        }
        await p.click('#formats-toggle');
        ok(`formats title lands above the hinge ${at}`, clear(await box(p, '#formats-title')) && (await box(p, '#formats-title')).bottom <= from, await box(p, '#formats-title'));
        await p.click('#formats-close');
        ok(`View Tournament Formats returns above the hinge ${at}`, (await box(p, '#formats-toggle')).bottom <= from + .5, await box(p, '#formats-toggle'));
        for (const [game, middle, end] of GAMES) {
            await p.click(`[data-demo="${game}"]`);
            for (const [stage, step] of [['start', null], ['partway', middle], ['finished', end]]) {
                if (step) await step(p);
                const d = await box(p, '#demo');
                ok(`${game} ${stage} dialog above the hinge ${at}`, d.bottom <= from + .5, d);
                await p.locator('#demo .demo-note').scrollIntoViewIfNeeded();
                await p.locator('#demo').evaluate(e => { e.scrollTop = e.scrollHeight; });
                const c = await box(p, '#demo-close'), head = await box(p, '#demo .demo-head'), note = await box(p, '#demo .demo-note');
                ok(`${game} ${stage} compact Close header stays put ${at}`, c.top >= 0 && c.bottom <= from && head.height <= 64, [c, head]);
                ok(`${game} ${stage} scrolls to the end ${at}`, note.bottom <= from + .5, note);
            }
            await p.tap('#demo-close').catch(() => p.click('#demo-close'));
            ok(`${game} closes ${at}`, !await p.locator('#demo').isVisible());
        }
        await p.evaluate(() => { scrollTo(0, 0); document.getElementById('tournament-formats').classList.add('open'); document.activeElement.blur(); });
        const stops = [];
        for (let i = 0; i < 45; i++) {
            await p.keyboard.press('Tab');
            await p.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
            const r = await p.evaluate(() => { const e = document.activeElement, b = e.getBoundingClientRect(); return e === document.body ? null : { top: b.top, bottom: b.bottom, name: e.textContent.trim().slice(0, 30) }; });
            if (r && !clear(r)) stops.push(r);
        }
        ok(`Tab never leaves focus on the hinge ${at}`, !stops.length, stops);
        ok(`no page errors ${at}`, !p.errs.length, p.errs);
        await close(p);
    }));

    /* ============ ROTATING AND FOLDING MID-GAME ============ */
    if (PART === 'rotate') {
        const FIELDS = [
            ['linked', async p => { const I = p.locator('.d-chain input'); await I.nth(0).fill('table'); await I.nth(3).pressSequentially('roo'); return I.nth(3); }],
            ['off-the-top', async p => { await p.locator('#d-pack').fill('socks'); await p.locator('#d-pack').pressSequentially('charg'); return p.locator('#d-pack'); }],
            ['survey', async p => { const I = p.locator('.d-guesses input'); await I.nth(0).fill('reboot'); await I.nth(2).pressSequentially('read a'); return I.nth(2); }],
            ['trivia', async p => { await p.locator('.d-choice').nth(1).click(); await p.click('text=Submit answer'); await p.click('text=Next question'); await p.locator('.d-choice').nth(3).click(); return p.locator('.d-choice input').nth(3); }],
        ];
        // Portrait, rotated, portrait with the keyboard up, then half folded both ways and flat again
        const STEPS = [
            ['landscape', p => p.setViewportSize({ width: 844, height: 390 })],
            ['portrait again', p => p.setViewportSize({ width: 390, height: 844 })],
            ['keyboard height', p => p.setViewportSize({ width: 390, height: 430 })],
            ['unfolded', p => p.setViewportSize({ width: 884, height: 1104 })],
            ['tabletop', p => posture(p, 'table', 884, 1104)],
            ['book', async p => { await p.setViewportSize({ width: 1104, height: 884 }); await posture(p, 'book', 1104, 884); }],
            ['short book', async p => { await p.setViewportSize({ width: 884, height: 344 }); await posture(p, 'book', 884, 344); }],
            ['cover screen', async p => { await p.cdp.send('Emulation.clearDeviceMetricsOverride'); await p.setViewportSize({ width: 344, height: 882 }); }],
        ];
        for (const [game, setup] of FIELDS) {
            const p = await page(390, 844);
            await p.click(`[data-demo="${game}"]`);
            const field = await setup(p);
            await field.focus();
            const state = () => p.evaluate(() => JSON.stringify([
                document.getElementById('demo-score').textContent,
                [...document.querySelectorAll('#demo input')].map(i => [i.value, i.checked, i.readOnly]),
                document.querySelector('#demo-stage').textContent,
            ]));
            const before = await state();
            for (const [name, change] of STEPS) {
                await change(p);
                await p.waitForTimeout(150);
                const seen = await p.evaluate(() => {
                    const field = document.activeElement, d = document.getElementById('demo'), body = document.getElementById('demo-body');
                    const r = (field.type === 'radio' ? field.closest('label') : field).getBoundingClientRect();
                    // The visible area is the dialog, below its header and bar, or its sticky header
                    const scrollsWhole = getComputedStyle(d).overflowY === 'auto';
                    const top = scrollsWhole ? d.querySelector('.demo-head').getBoundingClientRect().bottom : body.getBoundingClientRect().top;
                    const bottom = Math.min(innerHeight, (scrollsWhole ? d : body).getBoundingClientRect().bottom);
                    return { input: field.matches('input'), visible: r.top >= top - 1 && r.bottom <= bottom + 1, r: [r.top, r.bottom], area: [top, bottom] };
                });
                ok(`${game} field focused and on screen: ${name}`, seen.input && seen.visible, seen);
                ok(`${game} progress kept: ${name}`, await state() === before);
            }
            await p.keyboard.press('Escape');
            ok(`${game} closes after all that`, !await p.locator('#demo').isVisible());
            ok(`${game} no page errors`, !p.errs.length, p.errs);
            await close(p);
        }
    }

    console.log(`[fold ${PART}] ${pass} passed, ${fail} failed`);
    await browser.close();
    process.exit(fail ? 1 : 0);
})().catch(e => { console.log(`FAIL ${PART} stopped:`, e.message); console.log(`[fold ${PART}] ${pass} passed, ${fail + 1} failed`); process.exit(1); });
