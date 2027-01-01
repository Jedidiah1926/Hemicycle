// 절대군주제 — 친위 쿠데타로 세운 뒤 예산 · 왕위 계승 · 언론 · 사법 · 경제 · 저장이 체제 벡터장과 이어지는지 본다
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
        await p.evaluate(() => {
            changeSaveView({ menuMode: 'full' });
            const st = JSON.parse(JSON.stringify(getAppState())), pid = simState.parties.find(x => x.isRuling).id;
            st.royal = {
                dynasties: [{ id: 'd1', name: 'A', color: '#7a1f2b', rule: 'male', claimants: [{ id: 'c1', name: 'K', gender: 'm', partyIds: [pid] }, { id: 'c2', name: 'H', gender: 'm', partyIds: [] }] },
                    { id: 'd2', name: 'B', color: '#1f3a7a', rule: 'male', claimants: [{ id: 'c3', name: 'R', gender: 'm', partyIds: [] }] }],
                monarchy: { kind: 'constitutional', claimantId: 'c1', dynastyId: 'd1', title: '국왕', since: '', banned: [] }, dispute: null, log: [],
            };
            setAppState(st);
            const confirm = window.showCustomConfirm, random = gameSession.random;
            switchMainTab('cabinet'); switchSubTab('cabinet', 'royal');
            try { window.showCustomConfirm = (_, yes) => { gameSession.random = () => 0; yes(); }; document.querySelector('#contentRoyal [data-act="selfcoup"]').click(); }
            finally { window.showCustomConfirm = confirm; gameSession.random = random; }
        });
        const tax = async v => {
            await p.evaluate(() => { switchMainTab('economy'); switchSubTab('economy', 'fiscal'); });
            await p.locator('#contentEcoFiscal [data-path="taxes.income"]').evaluate((e, v) => { e.value = v; for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); }, v);
            return p.evaluate(() => ({ tax: HemiEconomy.state.taxes.income, submit: !!document.querySelector('#contentEcoFiscal [data-act="submit"]') }));
        };
        assert.equal(await p.evaluate(() => HemiRegime.id()), 'absolute');
        assert.deepEqual(await tax(30), { tax: 30, submit: false }, '의회 정지 중에는 칙령으로 바로 시행');
        await p.evaluate(() => { simState.emergencyPowers.martialLaw.active = simState.emergencyPowers.martialLaw.suspendParliament = false; });
        assert.deepEqual(await tax(35), { tax: 30, submit: true }, '의회가 열리면 예산안을 낸다');
        const out = await p.evaluate(async () => {
            const wait = () => new Promise(r => setTimeout(r, 0)), links = HemiKit.mods.links, api = links.api, r = {};
            const run = async n => { for (let i = 0; i < n; i++) { const now = HemiKit.nowKey(); links.def.day({ days: 30, months: 0, before: now, now }); await wait(); } };
            const read = () => { const g = api.governance(), e = api.regimeEffects(); return { control: g.control, royal: g.pillars.find(x => x.id === 'royal').backing, conf: e.level.confidence, tension: e.level.tension, own: Object.fromEntries(Object.entries(api.fieldState()).filter(([k]) => k.startsWith('own.'))), states: { ...links.D.regime.states } }; };
            Object.assign(simState.emergencyPowers.martialLaw, { active: true, suspendParliament: true });
            // 미국 프리셋에는 재판관이 없어 사법 독립이 움직이지 않는다
            HemiKit.mods.court.D.judges.push({ id: 'j1', name: 'J', lean: 50, pid: '', chief: true, start: HemiKit.nowKey(), end: null, status: 'on' });
            const press = HemiMedia.state.press.freedom, courts = HemiKit.mods.court.D.indep;
            await run(12);
            r.free = HemiMedia.state.press.freedom - press; r.indep = HemiKit.mods.court.D.indep - courts;
            // 지나온 길은 같게 두고 계승만 바꾼다
            const same = JSON.stringify(getAppState());
            r.calm = read();
            const change = async f => { const st = JSON.parse(same); f(st.royal); setAppState(st); await wait(); return read(); };
            r.dispute = await change(s => { s.dispute = { rivalId: 'c3', since: '' }; });
            await run(18); r.later = read();
            r.distant = await change(s => { s.dynasties[0].claimants.length = 1; });
            r.none = await change(s => { s.dynasties[0].claimants.length = 1; s.dynasties.length = 1; });
            r.back = await change(() => {});
            links.go('now'); await wait(); r.panel = document.querySelector('#regimeField')?.textContent || '';
            return r;
        });
        console.log(JSON.stringify(out));
        assert.deepEqual(out.calm.own, { 'own.heir': 1, 'own.dispute': 0 });
        assert.equal(out.distant.own['own.heir'], 0); assert.equal(out.none.own['own.heir'], -1);
        assert(out.dispute.control < out.calm.control && out.dispute.royal < out.calm.royal && out.dispute.conf < out.calm.conf, '계승 분쟁이 장악력 · 왕실 지지 · 경제 신뢰를 낮춘다');
        assert(out.none.control < out.calm.control && out.none.royal < out.calm.royal, '후계가 끊기면 장악력이 낮아진다');
        assert(out.later.states.throne < out.calm.states.throne && out.later.tension > out.calm.tension, '분쟁이 이어지면 정통성이 무너진다');
        assert(out.free < 0 && out.indep < 0, '언론 자유와 사법 독립이 천천히 낮아진다');
        assert.deepEqual(out.back.states, out.calm.states, '저장했다 열어도 같다');
        assert(out.panel.length > 50 && !/sim\.|undefined|NaN/.test(out.panel), out.panel);
        const credits = await browser.newPage();
        credits.on('pageerror', e => errors.push(e.message));
        await credits.route('https://fonts.g*/**', r => r.abort());
        await credits.goto(base + '/index.html');
        await credits.waitForFunction(() => window.HemiCredits); await credits.evaluate(() => HemiCredits.open());
        const works = await credits.locator('a[href^="https://doi.org/"]').evaluateAll(a => a.map(e => e.getAttribute('href').slice(16)));
        for (const doi of await p.evaluate(() => HemiElection.regimeProfiles.profiles.absolute.references.map(r => r.doi)))
            assert.equal(works.filter(d => d === doi).length, 1, '크레딧에 한 번씩: ' + doi);
        assert.deepEqual(errors, []);
        console.log('절대군주제 연동 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
