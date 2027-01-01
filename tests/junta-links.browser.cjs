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
            HemiEconomy.ensureInit(); HemiForeign.war(); const W = HemiForeign.world, others = Object.keys(W.countries).filter(k => k !== W.home); others.forEach(k => { W.countries[k].profile.democracy = 80; }); // 추정값은 난수라 민주국으로 고정한다
            M.court.def.on.fill();
            const read = () => ({ mood: HemiKit.econ().mood, indep: M.court.D.indep, n: X.D.feed.filter(x => x.from === 'army:coup').length });
            const step = () => { advanceNationDate(1, 'day'); return read(); };
            const o = { start: step() };
            HemiCoup.installSuccessor('General', true); o.won = step(); o.world = [!!HemiForeign.world, X.D.feed.find(x => x.from === 'army:coup')?.kids.find(k => k.link === 'coupWorld')?.v];
            // 군정의 상호작용 — 언론 · 사법 · 성장 · 군이 상황에 따라 함께 움직인다
            const api = X.api, field = () => { const e = api.regimeEffects(); return { growth: e.level.growth, army: e.group.army, tension: e.level.tension, free: HemiMedia.state.press.freedom, ...X.D.regime.states }; };
            o.origin = X.D.regime.origin.freedom; o.first = field();
            for (let i = 0; i < 24; i++) advanceNationDate(15, 'day');
            o.year = field(); o.indepYear = M.court.D.indep;
            const spend = HemiEconomy.state.spend, army = spend.army;
            spend.army = army + 2; o.funded = api.regimeEffects().group.army; spend.army = army;
            X.go('now'); switchMainTab('nation'); o.panel = document.querySelector('#regimeField')?.textContent || '';
            setAppState(JSON.parse(JSON.stringify(getAppState()))); o.kept = X.D.regime.states.handover === o.year.handover; HemiCoup.log.length;
            const mid = read();
            HemiCoup.endJunta('transfer'); o.mid = mid; o.transfer = step();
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
        assert.ok(r.world[0] && r.world[1] < 0, '민주국의 신뢰가 깎인다'); assert.ok(r.origin > 0.2, '정변 전의 언론 자유를 기억한다');
        assert.ok(r.year.growth < r.first.growth - 0.3 && r.year.free <= 68 && r.indepYear < r.won.indep, '성장 · 언론 · 사법이 나빠진다');
        assert.ok(r.funded > r.year.army + 3, '국방비를 늘리면 군이 만족한다');
        assert.ok(r.year.handover !== 0 && r.year.rule !== -0.5 && r.kept, '고유 상태가 움직이고 저장된다');
        assert.ok(r.panel.length > 80 && !/sim\.|undefined|NaN/.test(r.panel), r.panel);
        assert.equal(r.transfer.n, r.mid.n, '민정 이양은 정변이 아니다'); assert.ok(r.transfer.mood > r.mid.mood - 3);
        assert.equal(r.log, false); assert.ok(Math.abs(r.failed.indep - r.transfer.indep) < 2, '실패하면 사법 독립은 그대로');
        assert.deepEqual(errors, []);
        console.log('군정 연결 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
