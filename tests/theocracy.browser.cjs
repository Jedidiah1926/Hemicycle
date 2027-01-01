// 신정 — 종교 혁명 · 성직자의 승계로 들어가고, 각 기능에 닿고, 저장을 견디고, 민주 혁명 · 군사 정변으로 나온다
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
        const wait = () => p.waitForTimeout(150);
        const close = () => p.evaluate(() => document.querySelectorAll('.hemi-dialog-overlay').forEach(x => x.remove()));
        const state = () => p.evaluate(() => ({
            id: HemiRegime.id(), rules: HemiRegime.rules(), mode: HemiRevolution.partyState?.mode, president: simState.president.name,
            veto: simState.vetoHolder, role: effRoleLabel('president'), fraud: HemiFraudRegime.regime(), model: HemiKit.mods.links.api.governance().model,
            seats: simState.parties.reduce((n, x) => n + (x.seatsHouse || 0), 0), active: simState.parties.filter(x => !['banned', 'dissolved'].includes(x.status)).length,
        }));
        await p.evaluate(() => { HemiEconomy.ensureInit(); HemiKit.mods.links.def.day({ days: 1, months: 0, before: HemiKit.nowKey(), now: HemiKit.nowKey() }); });
        await close();
        const start = await state();
        assert.equal(start.id, 'civil');

        // 모델만 고른 세이브는 제도를 바꾸지 않는다
        await p.evaluate(() => { HemiKit.mods.links.D.powerModel = 'theocracy'; });
        assert.equal((await state()).id, 'civil');
        await p.evaluate(() => { HemiKit.mods.links.D.powerModel = 'auto'; });

        // 종교 혁명 (화면에서)
        await p.evaluate(() => { gameSession.random = () => 0; window.showCustomConfirm = (_, yes) => yes(); switchSubTab('cabinet', 'revolution'); });
        await p.locator('#contentRevolution [data-kind="clerical"]').click();
        const text = await p.locator('#contentRevolution').innerText();
        assert(!/sim\.|undefined|NaN/.test(text), text);
        await p.locator('#contentRevolution [data-act="go"]').click(); await wait(); await close();
        const won = await state();
        assert.deepEqual([won.id, won.mode, won.veto, won.fraud, won.model], ['theocracy', 'theocracy', 'president', 'theocracy', 'theocracy']);
        assert.equal(won.rules.budgetVote, true); assert.equal(won.rules.fairCourts, false);
        assert.equal(won.seats, start.seats, '총의석은 그대로');
        assert(won.active < start.active, '승인받지 못한 정당은 활동 금지');
        assert(await p.locator('#contentRevolution [data-theocracy]').count());

        // 최고지도자는 선거로 뽑지 않지만 총선은 막지 않는다
        await p.evaluate(() => runPresidentialElection()); await wait();
        assert.equal((await state()).president, won.president); await close();

        // 위기의 결과가 종교적 정당성에 따라 갈린다
        const field = await p.evaluate(async () => {
            const links = HemiKit.mods.links, api = links.api, n = HemiEconomy.state.nat, r = {};
            links.D.regime.days = 3650;
            Object.assign(n, { infl: 16, unemp: 13, growth: -4 });
            const at = async faith => { links.D.regime.states = { clergy: .7, faith }; await new Promise(f => setTimeout(f, 0)); return api.regimeEffects(); };
            links.def.day({ days: 1, months: 0, before: HemiKit.nowKey(), now: HemiKit.nowKey() });
            links.D.regime.days = 3650;
            r.firm = await at(.8); r.hollow = await at(-.8);
            const press = HemiMedia.state.press.freedom;
            for (let i = 0; i < 6; i++) links.def.day({ days: 30, months: 1, before: HemiKit.nowKey(), now: HemiKit.nowKey() });
            r.press = HemiMedia.state.press.freedom - press;
            links.go('now'); await new Promise(f => setTimeout(f, 50));
            r.panel = document.querySelector('#regimeField')?.textContent || '';
            const kept = JSON.stringify([links.D.regime, HemiRevolution.partyState]);
            setAppState(JSON.parse(JSON.stringify(getAppState())));
            r.saved = JSON.stringify([links.D.regime, HemiRevolution.partyState]) === kept; r.id = HemiRegime.id();
            return r;
        });
        assert(field.firm.level.mood > 0 && field.hollow.level.mood < 0);
        assert(field.firm.rate.approval > 0 && field.hollow.rate.approval < 0);
        assert(field.hollow.level.tension > field.firm.level.tension + 3);
        assert(field.hollow.gain.protest > field.firm.gain.protest);
        assert(field.press < 0, '언론 자유가 밀려난다');
        assert(field.saved && field.id === 'theocracy', '저장했다 열어도 신정');
        assert(field.panel.length > 50 && !/sim\.|undefined|NaN/.test(field.panel), field.panel);

        // 민주 혁명으로 끝난다
        await p.evaluate(() => { switchSubTab('cabinet', 'revolution'); });
        await p.locator('#contentRevolution [data-kind="democratic"]').click();
        await p.locator('#contentRevolution [data-act="go"]').click(); await wait(); await close();
        const free = await state();
        assert.deepEqual([free.id, free.veto, free.active], ['civil', start.veto || 'none', start.active]);

        // 신정 권력 구조에서 종교계가 승계 경쟁에서 이기면 신정이 된다. 정당과 의석은 그대로다
        const seats = (await state()).seats;
        await p.evaluate(() => {
            simState.president.name = 'Incumbent';
            const links = HemiKit.mods.links, d = links.D, key = HemiKit.nowKey();
            d.powerModel = 'theocracy';
            Object.assign(d.groupTraits, { religion: { influence: 100, organization: 100, legitimacy: 100, loyalty: 100 }, court: { influence: 5, organization: 5, legitimacy: 5 }, ruling: { influence: 5, organization: 5, legitimacy: 5 } });
            Object.assign(d.transition, { phase: 'contest', days: 1, cooldown: 0, nominee: 'religion' });
            links.def.day({ days: 1, months: 0, before: key, now: key });
            d.transition.incumbent = '';
        });
        let next = await state();
        if (next.id === 'civil') { // 현직자 이름이 정해진 다음 날 결판
            await p.evaluate(() => {
                const links = HemiKit.mods.links, key = HemiKit.nowKey();
                Object.assign(links.D.transition, { phase: 'contest', days: 1, cooldown: 0, nominee: 'religion', incumbent: simState.pm.name && simState.govType !== 'presidential' ? simState.pm.name : simState.president.name });
                links.def.day({ days: 1, months: 0, before: key, now: key });
            });
            next = await state();
        }
        assert.deepEqual([next.id, next.active, next.seats, next.veto], ['theocracy', start.active, seats, 'president']);
        assert(next.president && next.president !== 'Incumbent');
        assert.equal(await p.evaluate(() => HemiRevolution.establishTheocracy('Cleric B', null)), false, '두 번 세우지 않는다');

        // 군부가 정변으로 권력을 잡으면 끝난다
        await p.evaluate(() => { switchSubTab('cabinet', 'military'); document.querySelector('#contentMilitary [data-act="seed"]')?.click(); switchSubTab('cabinet', 'coup'); });
        await p.locator('#contentCoup [data-type="military"]').click(); await p.locator('#contentCoup [data-act="go"]').click(); await wait(); await close();
        const gone = await p.evaluate(() => [HemiRegime.id(), HemiRevolution.partyState]);
        assert.deepEqual(gone, ['junta', null]);
        assert.deepEqual(errors, []);
        console.log('신정 체제 연결 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
