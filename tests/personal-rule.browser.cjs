// 개인 독재 — 친위 쿠데타로 들어가 예산 · 재판 · 언론 · 경제 · 권력집단에 닿고, 저장 · 해제 뒤에도 맞는지 본다
const assert = require('node:assert/strict'), { chromium } = require('playwright');
const base = process.env.HEMI_BASE || 'http://127.0.0.1:8000';
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }), errors = [];
    try {
        const p = await (await browser.newContext({ viewport: { width: 1500, height: 1000 } })).newPage();
        p.setDefaultTimeout(8000);
        p.on('pageerror', e => errors.push(e.message));
        await p.route('https://fonts.g*/**', r => r.abort());
        await p.goto(base + '/index.html'); await p.evaluate(() => sessionStorage.setItem('hemiBootPresetId', 'builtin:usa'));
        await p.goto(base + '/main.html'); await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && !!activeSlotId && !document.getElementById('hemiLoad'), null, { timeout: 60000 });
        await p.evaluate(() => {
            document.querySelectorAll('.hemi-dialog-overlay button').forEach(b => b.click());
            HemiEconomy.ensureInit(); HemiKit.mods.court.def.on.fill();
            simState.president.name ||= '시험 대통령'; simState.president.partyId ??= simState.parties[0].id;
            window.showCustomConfirm = (_, ok) => ok();
            Object.defineProperty(gameSession, 'random', { configurable: true, value: () => 0 });
            switchSubTab('cabinet', 'coup');
        });
        const coup = async (type) => {
            await p.evaluate(t => { document.querySelector(`#contentCoup [data-type="${t}"]`).click(); }, type);
        };
        const go = () => p.evaluate(() => document.querySelector('#contentCoup [data-act="go"]').click());
        const state = () => p.evaluate(() => ({ id: HemiRegime.id(), rules: HemiRegime.rules(), model: HemiKit.mods.links.D.powerModel, fx: HemiCoup.log[0]?.effects || [] }));
        // 전환을 끄면 예전과 같다
        await coup('self');
        await p.evaluate(() => { const c = document.querySelector('#contentCoup [data-pick="personal"]'); c.checked = false; c.dispatchEvent(new Event('change')); });
        await go();
        const plain = await state();
        assert.deepEqual([plain.id, plain.model, plain.rules.budgetVote], ['civil', 'auto', true]);
        await coup('self');
        await p.evaluate(() => { const c = document.querySelector('#contentCoup [data-pick="personal"]'); c.checked = true; c.dispatchEvent(new Event('change')); });
        await go();
        const inside = await state();
        assert.equal(inside.id, 'personal'); assert.equal(inside.rules.budgetVote, false); assert.equal(inside.rules.fairCourts, false);
        assert.equal(inside.fx.length, 3);
        const out = await p.evaluate(async () => {
            const wait = () => new Promise(r => setTimeout(r, 0)), links = HemiKit.mods.links, api = links.api, r = {};
            const run = n => { for (let i = 0; i < n; i++) { const now = HemiKit.nowKey(); links.def.day({ days: 30, months: 0, before: now, now }); } };
            simState.emergencyPowers.martialLaw.active = false;
            r.fraud = [HemiFraudRegime.regime(), HemiKit.regime()];
            const start = getAppState(), pick = () => ({ freedom: HemiMedia.state.press.freedom, courts: HemiKit.mods.court.D.indep, tension: HemiKit.mods.civil.D.tension, grip: links.D.regime.states.grip, e: api.regimeEffects() });
            const play = (intel, army, tension) => {
                setAppState(JSON.parse(JSON.stringify(start)));
                links.D.powerModel = 'personal';
                HemiKit.mods.civil.D.tension = tension;
                HemiCoup.military.forEach(m => { m.loyalty = army; });
                links.D.groupTraits.intel = { loyalty: intel, priority: intel, secondary: intel };
                const was = pick(); run(12); const now = pick();
                return { was: was.freedom, wasCourts: was.courts, ...now };
            };
            r.strong = play(90, 85, 20); r.weak = play(10, 30, 60);
            r.growth = HemiEconomy.step(JSON.parse(JSON.stringify(HemiEconomy.state)), null).dec.g.pot; links.D.off.regime = true;
            r.growth -= HemiEconomy.step(JSON.parse(JSON.stringify(HemiEconomy.state)), null).dec.g.pot; delete links.D.off.regime;
            links.go('now'); await wait(); r.panel = document.querySelector('#regimeField')?.textContent || '';
            const kept = JSON.stringify(links.D.regime); setAppState(JSON.parse(JSON.stringify(getAppState())));
            r.saved = JSON.stringify(links.D.regime) === kept && HemiRegime.id() === 'personal';
            // 체제 칸이 없던 예전 세이브
            const old = JSON.parse(JSON.stringify(getAppState())); delete old.pvLinks.regime; setAppState(old); run(1);
            r.old = [HemiRegime.id(), links.D.regime.model];
            switchSubTab('cabinet', 'coup');
            return r;
        });
        console.log(JSON.stringify(out));
        assert.deepEqual(out.fraud, ['personal', 'personal']);
        assert(out.strong.freedom < out.strong.was && out.strong.courts < out.strong.wasCourts, '언론과 사법이 밀린다');
        assert(out.strong.e.gain.protest < 1 && out.weak.e.gain.protest > 1, '진압력에 따라 방향이 갈린다');
        assert(out.weak.grip > 0.3, '진압력이 약해도 체제의 효과는 이어진다');
        assert(out.weak.e.level.tension > out.strong.e.level.tension + 1, '약한 진압은 긴장을 남긴다');
        assert(out.growth < -0.05, '성장이 경제 계산에 닿는다');
        assert(out.panel.length > 50 && !/sim\.|undefined|NaN/.test(out.panel), out.panel);
        assert.equal(out.saved, true); assert.deepEqual(out.old, ['personal', 'personal']);
        // 정당 쿠데타와 다른 정당의 집권은 체제를 끝낸다
        await coup('party'); await go();
        const after = await state();
        assert.deepEqual([after.id, after.model], ['civil', 'auto']); assert.equal(after.fx.length, 4);
        assert.deepEqual(await p.evaluate(() => {
            const D = HemiKit.mods.links.D, [a, b] = HemiKit.realParties(), res = [];
            window.showCustomAlert = () => {};
            for (const next of [a, b]) {
                D.powerModel = 'personal'; simState.president.partyId = a.id;
                simState.presElectionLastResult = { winnerPartyId: next.id }; applyPresidentialWinner(); res.push(D.powerModel);
            }
            return res;
        }), ['personal', 'auto']);
        assert.deepEqual(errors, []);
        console.log('개인 독재 연동 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
