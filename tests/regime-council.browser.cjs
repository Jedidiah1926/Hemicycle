// 평의회 체제 — 혁명으로 들어가 경제 · 언론 · 노조 · 시위가 상황에 따라 달라지는지, 화면 · 크레딧 · 저장을 본다
const assert = require('node:assert/strict'), { chromium } = require('playwright');
const base = process.env.HEMI_BASE || 'http://127.0.0.1:8000';
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }), errors = [];
    try {
        const p = await (await browser.newContext({ viewport: { width: 1500, height: 1000 } })).newPage();
        p.on('pageerror', e => errors.push(e.message));
        await p.route('https://fonts.g*/**', r => r.abort());
        await p.goto(base + '/index.html'); await p.evaluate(() => sessionStorage.setItem('hemiBootPresetId', 'builtin:korea'));
        await p.evaluate(() => HemiCredits.open()); await p.waitForSelector('#researchCredits');
        assert.match(await p.textContent('#researchCredits'), /Who owns the media.*Worker participation and productivity/s);
        assert.equal(await p.evaluate(() => [...document.querySelectorAll('#researchCredits a[href*="10.2307/2111378"]')].length), 1, '겹치는 논문은 한 번만');
        await p.goto(base + '/main.html'); await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && !!activeSlotId && !document.getElementById('hemiLoad'));
        const out = await p.evaluate(async () => {
            const wait = () => new Promise(r => setTimeout(r, 0)), links = HemiKit.mods.links, api = links.api, r = {};
            const day = n => { const now = HemiKit.nowKey(); return { days: n, months: 0, before: now, now }; };
            HemiEconomy.ensureInit();
            const q = s => document.querySelector('#contentRevolution ' + s), confirm = window.showCustomConfirm, random = gameSession.random;
            q('[data-kind="communist"]').click(); q('[data-coal]:not(:disabled)').click(); q('[data-regime="council"]').click();
            try { window.showCustomConfirm = (_, yes) => { gameSession.random = () => 0; yes(); }; q('[data-act="go"]').click(); }
            finally { window.showCustomConfirm = confirm; gameSession.random = random; }
            r.id = HemiRegime.id(); r.vote = HemiRegime.rules().budgetVote; r.model = api.governance().model;
            for (let i = 0; i < 24; i++) links.def.day(day(30));
            await wait();
            r.states = { ...links.D.regime.states };
            // 같은 체제, 다른 경기
            const nat = growth => { const c = JSON.parse(JSON.stringify(HemiEconomy.state)); c.nat.growth = growth; return api.regimeEffects(c).level; };
            r.slump = nat(-5).unemployment; r.boom = nat(8).unemployment;
            // 같은 체제, 다른 언론
            const before = api.regimeEffects();
            HemiMedia.state.press.freedom = 10; HemiMedia.state.press.censor.on = true; await wait();
            for (let i = 0; i < 24; i++) links.def.day(day(30));
            await wait();
            const after = api.regimeEffects();
            r.participation = links.D.regime.states.participation; r.labor = [before.group.labor, after.group.labor]; r.press = [before.gain.press, after.gain.press]; r.growth = [before.level.growth, after.level.growth];
            // 화면을 넘겨 8턴 — 숫자가 깨지지 않는다
            for (let i = 0; i < 8; i++) HemiEconomy.nextTurn();
            r.finite = Object.values(HemiEconomy.state.nat).every(v => typeof v !== 'number' || Number.isFinite(v)); r.infl = HemiEconomy.state.nat.infl;
            r.kept = JSON.parse(JSON.stringify(links.D.regime));
            setAppState(JSON.parse(JSON.stringify(getAppState()))); r.saved = JSON.parse(JSON.stringify(links.D.regime)); r.again = HemiRegime.id();
            switchMainTab('nation'); links.go('now'); await wait();
            const d = document.querySelector('#regimeField'); d.open = true; r.panel = d.textContent;
            return r;
        });
        if (process.env.SHOT) await p.locator('#regimeField').screenshot({ path: process.env.SHOT });
        Object.assign(out, await p.evaluate(async () => {
            const r = {}, wait = () => new Promise(r => setTimeout(r, 0)), api = HemiKit.mods.links.api;
            // 체제를 떠나면 효과가 끝난다
            HemiRevolution.dissolve(); await wait(); r.left = [HemiRegime.id(), api.regimeEffects()];
            return r;
        }));
        console.log(JSON.stringify({ ...out, kept: 0, saved: 0, panel: out.panel.length }));
        assert.deepEqual([out.id, out.vote, out.model, out.again], ['council', true, 'council', 'council']);
        assert(out.states.participation > 0 && Number.isFinite(out.states.coordination));
        assert(out.slump < out.boom - 1, '침체 때는 고용을 지키고 호황 때는 덜 뽑는다');
        assert(out.participation < out.states.participation - 0.3, '언론을 막으면 참여가 식는다');
        for (const k of ['labor', 'press', 'growth']) assert(out[k][1] < out[k][0], k);
        assert(out.finite && out.infl < 60);
        assert.deepEqual(out.saved, out.kept, '저장했다 열어도 같다');
        assert(!/sim\.|undefined|NaN/.test(out.panel), out.panel);
        assert.deepEqual(out.left, ['civil', null]);
        assert.deepEqual(errors, []);
        console.log('평의회 체제 연동 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
