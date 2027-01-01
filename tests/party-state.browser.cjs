// 당-국가 체제의 전체 연동 — 언론 · 지방 · 국민투표 · 찬반 선거 · 경제 · 권력집단에 닿는지, 저장과 체제 붕괴 뒤에도 맞는지 본다
const assert = require('node:assert/strict'), { chromium } = require('playwright');
const base = process.env.HEMI_BASE || 'http://127.0.0.1:8000';
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }), errors = [];
    try {
        const p = await (await browser.newContext({ viewport: { width: 1500, height: 1000 } })).newPage();
        p.on('pageerror', e => errors.push(e.message));
        await p.route('https://fonts.g*/**', r => r.abort());
        await p.goto(base + '/index.html'); await p.evaluate(() => sessionStorage.setItem('hemiBootPresetId', 'builtin:korea'));
        await p.goto(base + '/main.html'); await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && !!activeSlotId && !document.getElementById('hemiLoad'));
        const out = await p.evaluate(async () => {
            const wait = () => new Promise(r => setTimeout(r, 0)), links = HemiKit.mods.links, api = links.api, gov = HemiKit.mods.localgov.api, r = {};
            const day = n => { const now = HemiKit.nowKey(); return { days: n, months: 0, before: now, now }; };
            const q = s => document.querySelector('#contentRevolution ' + s), alert = [];
            HemiEconomy.ensureInit(); changeSaveView({ menuMode: 'full' });
            if (!gov.list().length) gov.make(HemiKit.areas()[0]);
            r.areas = gov.list().length; r.freedom = HemiMedia.state.press.freedom;
            const confirm = window.showCustomConfirm, random = gameSession.random; window.showCustomAlert = t => alert.push(t);
            q('[data-kind="communist"]').click(); q('[data-coal]:not(:disabled)').click(); q('[data-regime="vanguard"]').click();
            window.showCustomConfirm = (_, yes) => { gameSession.random = () => 0; yes(); gameSession.random = random; }; q('[data-act="go"]').click(); window.showCustomConfirm = confirm;
            const ps = HemiRevolution.partyState, front = [ps.partyId, ...ps.allies].map(String), inFront = id => front.includes(String(id));
            r.allies = ps.allies.length; r.rules = [HemiRegime.id(), HemiRegime.rules().fairCourts, HemiKit.regime()];
            r.press = HemiMedia.state.press.freedom;
            r.heads = gov.list().every(x => String(x.u.head.pid) === String(ps.partyId) && Object.entries(x.u.comp).every(([id, n]) => !n || inFront(id)));
            gov.electAll(); r.again = gov.list().every(x => inFront(x.u.head.pid));
            r.shares = Object.keys(HemiRevolution.frontShares({ 999: 1 })).every(inFront);
            const pop = PopVote.getState(); pop.ref.question = 'x'; PopVote.setState(pop);
            // 찬반 선거: 지지가 무너지면 공표치와 실제가 벌어지고 대가를 치른다
            q('[data-act="yesno"]').click(); r.calm = HemiRevolution.log[0].effects;
            HemiKit.addAppr(-100); const low = HemiKit.appr(); q('[data-act="yesno"]').click(); r.crisis = HemiRevolution.log[0].effects; r.low = low; HemiKit.addAppr(45);
            r.path = [];
            for (let y = 0; y < 5; y++) {
                for (let i = 0; i < 12; i++) links.def.day(day(30));
                await wait(); const e = api.regimeEffects(), f = n => Math.round(n * 100) / 100;
                r.path.push({ ...Object.fromEntries(Object.entries(e.level).map(([k, v]) => [k, f(v)])), ...Object.fromEntries(Object.entries(e.gain).map(([k, v]) => [k, f(v)])), sent: { ...links.D.regime.sent }, courts: links.D.regime.stock.courts, states: Object.fromEntries(Object.entries(links.D.regime.states).map(([k, v]) => [k, f(v)])) });
            }
            links.go('now'); await wait(); r.panel = document.querySelector('#regimeField')?.textContent || '';
            const state = JSON.parse(JSON.stringify(getAppState())); delete state.revolution.partyState.mode; const kept = JSON.stringify(links.D.regime);
            setAppState(state); r.kept = [JSON.parse(kept), JSON.parse(JSON.stringify(links.D.regime))]; r.saved = HemiRegime.id();
            const before = HemiMedia.state.press.freedom; HemiRevolution.dissolve(); r.restored = HemiMedia.state.press.freedom - before; r.end = [HemiRegime.id(), HemiKit.regime()];
            r.open = HemiRevolution.frontShares({ 999: 1 }); r.alert = alert;
            return r;
        });
        console.log(JSON.stringify(out.path));
        assert(out.allies > 0 && out.areas > 0); assert.deepEqual(out.rules, ['party', false, 'party']);
        assert.equal(out.press, 30); assert(out.heads && out.again && out.shares);
        assert.equal(out.crisis.length, out.calm.length + 1, '위기에서만 대가를 치른다');
        const last = out.path.at(-1);
        assert(last.states.legacy < 0.8 && last.states.legacy > 0.6 && last.states.distortion > 0);
        for (const y of out.path) for (const v of Object.values(y).filter(Number.isFinite)) assert(Math.abs(v) < 25);
        assert(last.vote < 0.8 && last.courts < 0);
        assert(out.panel.length > 50 && !/sim\.|undefined|NaN/.test(out.panel), out.panel);
        assert.deepEqual(out.kept[0], out.kept[1], '저장했다 열어도 같다'); assert.equal(out.saved, 'party', 'mode가 없는 예전 세이브도 당-국가다');
        assert.equal(out.restored, out.freedom - 30); assert.deepEqual(out.end, ['civil', '']); assert.deepEqual(out.open, { 999: 1 });
        assert.deepEqual(errors, []);
        console.log('당-국가 체제 연동 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
