// 체제 벡터장의 공통 연결 — 시험용 계수를 끼워 경제 · 언론 · 긴장 · 권력집단에 닿는지, 저장과 체제 해제 뒤에도 맞는지 본다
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
            const wait = () => new Promise(r => setTimeout(r, 0)), links = HemiKit.mods.links, api = links.api, r = {};
            const day = n => { const now = HemiKit.nowKey(); return { days: n, months: 0, before: now, now }; };
            HemiEconomy.ensureInit();
            r.civil = [HemiRegime.id(), HemiRegime.rules().budgetVote, api.regimeEffects()];
            // 규칙: 군정이면 예산 표결 · 지방 자치가 멈춘다
            const own = Object.getOwnPropertyDescriptor(HemiCoup, 'junta');
            Object.defineProperty(HemiCoup, 'junta', { configurable: true, get: () => ({}) });
            r.junta = [HemiRegime.id(), HemiRegime.rules().budgetVote, HemiRegime.rules().localAutonomy];
            const profile = HemiElection.regimeProfiles.profiles.junta, saved = { ...profile };
            Object.assign(profile, {
                states: { grip: { tau: 3 } }, inputs: ['heir'], replaces: ['unrest'],
                terms: [
                    { to: 'gain.monetary', on: ['own.heir'], w: 1, basis: 'design' },
                    { to: 'inflation', on: ['inflation+'], w: 0, basis: 'design' },
                    { to: 'growth', on: [], w: 3, basis: 'design' }, { to: 'freedom', on: [], w: -3, basis: 'design' },
                    { to: 'tension', on: [], w: 2, basis: 'design' }, { to: 'gain.press', on: [], w: -2, basis: 'design' },
                    { to: 'group.labor', on: [], w: -2, basis: 'design' }, { to: 'state.grip', on: [], w: 1, basis: 'design' },
                    { to: 'gain.fiscal', on: ['state.grip', 'origin.freedom'], w: 1, basis: 'design' },
                ],
            });
            (window.HemiRegimeInputs ??= {}).junta = () => ({ heir: 1 });
            const labor = () => api.governance().groups.find(g => g.id === 'labor').satisfaction;
            const freedom = HemiMedia.state.press.freedom, before = labor();
            links.D.regime.days = 3650; links.D.regime.model = '';
            links.def.day(day(1)); await wait();
            links.D.regime.days = 3650;
            for (let i = 0; i < 12; i++) links.def.day(day(30));
            await wait();
            const e = api.regimeEffects();
            r.level = e.level.growth; r.press = e.gain.press; r.fiscal = e.gain.fiscal; r.own = e.gain.monetary; r.labor = labor() - before; r.freedom = HemiMedia.state.press.freedom - freedom;
            r.grip = links.D.regime.states.grip; r.origin = links.D.regime.origin.freedom;
            HemiKit.mods.civil.def.day(day(20)); r.tension = HemiKit.mods.civil.D.tension;
            // 예측용 사본에서도 같은 효과가 성장 분해에 들어간다
            const copy = JSON.parse(JSON.stringify(HemiEconomy.state)), dec = HemiEconomy.step(copy, null).dec.g.pot;
            links.D.off.regime = true; r.off = api.regimeEffects();
            const plain = HemiEconomy.step(JSON.parse(JSON.stringify(HemiEconomy.state)), null).dec.g.pot;
            r.growth = dec - plain; delete links.D.off.regime;
            links.go('now'); await wait(); r.panel = document.querySelector('#regimeField')?.textContent || '';
            const kept = JSON.stringify(links.D.regime);
            setAppState(JSON.parse(JSON.stringify(getAppState()))); r.saved = JSON.stringify(links.D.regime) === kept;
            // 체제가 끝나면 밀려난 만큼 돌아온다
            Object.defineProperty(HemiCoup, 'junta', own || { configurable: true, value: null });
            for (let i = 0; i < 40; i++) links.def.day(day(30));
            r.back = HemiMedia.state.press.freedom - freedom; r.left = [links.D.regime.model, Object.keys(links.D.regime.sent).length];
            Object.keys(profile).forEach(k => delete profile[k]); Object.assign(profile, saved);
            return r;
        });
        console.log(JSON.stringify(out));
        assert.deepEqual(out.civil, ['civil', true, null]);
        assert.deepEqual(out.junta, ['junta', false, false]);
        assert(out.level > 2 && Math.abs(out.growth - out.level) < 0.01, '성장이 경제 계산에 닿는다');
        assert(out.press < 0.6 && out.fiscal > 1 && out.own > 1.5 && out.labor < -15 && out.freedom <= -5);
        assert(out.grip > 0.7 && Number.isFinite(out.origin) && out.tension >= 5);
        assert.equal(out.off, null);
        assert(out.panel.length > 50 && !/sim\.(?!field\.(state|own))|undefined|NaN/.test(out.panel), out.panel);
        assert.equal(out.saved, true, '저장했다 열어도 같다');
        assert(Math.abs(out.back) <= 1, '되돌아온다'); assert.deepEqual(out.left, ['', 0]);
        assert.deepEqual(errors, []);
        console.log('체제 벡터장 공통 연결 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
