// 군정과 연결 — 성공 · 실패한 쿠데타와 민정 이양을 구별한다
const assert = require('node:assert/strict'), { chromium } = require('playwright');
const base = process.env.HEMI_BASE || 'http://127.0.0.1:8000';
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }), errors = [];
    try {
        const p = await (await browser.newContext({ viewport: { width: 1500, height: 1000 } })).newPage();
        p.on('pageerror', e => errors.push(e.message));
        await p.route('https://fonts.g*/**', r => r.abort());
        await p.goto(base + '/index.html'); await p.evaluate(() => sessionStorage.setItem('hemiBootPresetId', 'builtin:usa'));
        await p.goto(base + '/main.html'); await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && !!activeSlotId && !document.getElementById('hemiLoad'));
        const r = await p.evaluate(() => {
            const M = HemiKit.mods, X = M.links, confirm = window.showCustomConfirm, random = gameSession.random;
            HemiEconomy.ensureInit(); M.court.def.on.fill();
            const read = () => ({ mood: HemiKit.econ().mood, indep: M.court.D.indep, n: X.D.feed.filter(x => x.from === 'army:coup').length });
            const step = () => { advanceNationDate(1, 'day'); return read(); };
            const o = { start: step() };
            HemiCoup.installSuccessor('General', true); o.won = step();
            HemiCoup.endJunta('transfer'); o.transfer = step();
            // 실패 — 화면의 실제 단추로 일으킨다
            switchMainTab('cabinet'); switchSubTab('cabinet', 'coup');
            document.querySelector('#contentCoup [data-type="self"]')?.click();
            simState.president.name = 'President';
            try { window.showCustomConfirm = (_, yes) => { gameSession.random = () => 0.999; yes(); }; document.querySelector('#contentCoup .coup-go').click(); }
            finally { window.showCustomConfirm = confirm; gameSession.random = random; }
            o.log = HemiCoup.log[0].success; o.failed = step(); return o;
        });
        console.log(JSON.stringify(r));
        assert.equal(r.won.n, r.start.n + 1); assert.ok(r.won.indep <= r.start.indep - 11, '성공하면 사법 독립이 깎인다');
        assert.equal(r.transfer.n, r.won.n, '민정 이양은 정변이 아니다'); assert.ok(r.transfer.mood > r.won.mood - 2);
        assert.equal(r.log, false); assert.ok(Math.abs(r.failed.indep - r.transfer.indep) < 2, '실패하면 사법 독립은 그대로');
        assert.deepEqual(errors, []);
        console.log('군정 연결 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
