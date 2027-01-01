// 전쟁 · 시나리오로 영토가 바뀐 뒤 — 선거구 정리 안내 → 획정안 → 절차 → 총선, 되찾은 땅, 최소 단계, 세이브, 언어 · 테마, 기술 이름
//   node tools/run-tests.cjs district-land.browser.cjs       (SHOTS=폴더 를 주면 화면을 저장)
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', shots = process.env.SHOTS;
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true }), errors = [];
    const open = async (lang, theme, size = [1440, 950]) => {
        const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] } });
        await ctx.route('https://fonts.g*/**', (r) => r.abort());
        await ctx.addInitScript(([l, t]) => { if (l) localStorage.setItem('hemiLang', l); if (t) localStorage.setItem('hemiThemeMode', t); }, [lang, theme]);
        const p = await ctx.newPage();
        p.setDefaultTimeout(8000);
        p.on('pageerror', (e) => errors.push(e.stack.slice(0, 500)));
        await p.goto(base + '/index.html');
        await p.evaluate(() => sessionStorage.setItem('hemiBootPresetId', 'builtin:tutorial'));
        await p.goto(base + '/main.html');
        await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && (activeSlotId || unsavedPlay) && !document.getElementById('hemiLoad'), null, { timeout: 60000 });
        await p.evaluate(() => {
            [['nationDateYear', 2024], ['nationDateMonth', 1], ['nationDateDay', 1]].forEach(([i, v]) => { document.getElementById(i).value = v; });
            updateDispInfoBar();
            HemiEconomy.ensureInit();
            window.clearDialogs = () => document.querySelectorAll('.hemi-dialog-overlay button').forEach((b) => b.click());
            clearDialogs();
            window.D = HemiKit.mods.districting;
            // 세계지도 — 우리 땅은 지역구 지도의 주, 그 옆에 이웃 나라의 땅 하나. 두 지도는 이름으로 이어진다
            const rows = HemiHistory.ranking.rows, me = rows.find((r) => r.self), foe = rows.find((r) => !r.self);
            window.me = String(me.id); window.foe = String(foe.id); window.foeName = foe.name;
            const m = HemiElection.warfare.sketchMap(rows.map((r) => ({ id: String(r.id), name: r.name, weight: 1, self: !!r.self })), 7, '시험 지도');
            const keys = D.api.units('house').map((u) => u.id), box = districtSvgMapFor('house').viewBox.split(/[\s,]+/).map(Number);
            const ours = districtSvgMapFor('house').shapes.filter((s) => keys.includes(s.key)).map((s) => ({ ...JSON.parse(JSON.stringify(s)), key: 'w_' + s.key }));
            const far = { key: 'far', tag: 'rect', attrs: { x: String(box[0] + box[2]), y: String(box[1]), width: String(box[2] / 4), height: String(box[3]) } };
            m.district.svgMap = { ...m.district.svgMap, viewBox: [box[0], box[1], box[2] * 1.25, box[3]].join(' '), shapes: [...ours, far] };
            m.district.names = { house: { ...Object.fromEntries(keys.map((k) => ['w_' + k, HemiKit.nameOf(k)])), far: '먼 땅' } };
            m.worldMap.owners = { ...Object.fromEntries(keys.map((k) => ['w_' + k, me.id])), far: foe.id };
            HemiWorldMap.importData(m);
            clearDialogs();
            window.seatsNow = () => D.api.units('house').reduce((n, u) => n + (simState.districtSeatCounts[u.id]?.house || 0), 0);
            window.give = (k, to, how = 'war') => HemiWorldMap.applyOwners([{ key: k, to }], how);
        });
        return { ctx, p };
    };
    const box = '#contentDistricting';

    const play = async () => {
        const { ctx, p } = await open();
        const first = await p.evaluate(() => {
            const u = D.api.units('house');
            // 손으로 칠한 것 · 지도를 불러온 것은 안내하지 않고, 아무 일도 없으면 세이브 칸도 없다
            give('w_' + u[0].id, foe, 'manual'); const painted = D.D.land.length; give('w_' + u[0].id, me, 'manual');
            return { painted, save: getAppState().pvDistricting ?? null, lost: u[1].id, seats: seatsNow(), its: simState.districtSeatCounts[u[1].id].house, units: u.length, parl: parties.reduce((n, x) => n + (x.seatsHouse || 0), 0) };
        });
        assert.deepEqual([first.painted, first.save], [0, null]);

        // 진짜 강화 조약으로 땅을 넘긴다
        await p.evaluate(() => { HemiKit.mods.war.go('overview'); });
        await p.locator('#contentWar [data-a="turn"]').click();
        await p.waitForFunction(() => !!HemiWar.state);
        const peace = await p.evaluate((lost) => {
            clearDialogs();
            const W = HemiElection.warfare, X = HemiElection.international, M = HemiKit.mods.war, t = HemiWar.state, e = M.api.env(), out = [];
            W.declare(t, e, foe, t.home, 'claim', 'territory', out);
            const w = t.wars.at(-1);
            W.sealed(t, e, w, { ...W.noTerms(), cede: { ['w_' + lost]: foe } }, W.sideOf(w, t.home), out);
            const treaty = e.w.treaties.find((v) => v.id === w.deal.treaty), early = D.D.land.length;
            treaty.parties.forEach((k) => { while (X.nextStep(treaty, k)) X.ratify(e.w, treaty, k, X.nextStep(treaty, k), true); });
            M.api.days(31);
            M.go('overview');
            return { early, owner: HemiWorldMap.state.owners['w_' + lost] === foe, land: D.D.land.map((x) => [x.region, x.kind, x.otherName === foeName]), seats: seatsNow(), log: D.D.log.map((l) => l.kind) };
        }, first.lost);
        assert.deepEqual(peace, { early: 0, owner: true, land: [['w_' + first.lost, 'lost', true]], seats: first.seats, log: ['land'] });

        // 전쟁 화면 → 선거구 획정 → 정리
        await p.locator('#contentWar [data-a="districts"]').click();
        await p.locator(box + ' [data-a="landKeep"]').waitFor();
        assert.equal(await p.evaluate(() => HemiSideViews.subTabDistricting.list().find((v) => v.id === 'now').count), 1);
        // 정리하기 전의 세이브를 다시 읽어도 안내가 남는다
        assert.ok(await p.evaluate(() => { const a = JSON.stringify(D.D.land), s = JSON.parse(JSON.stringify(getAppState())); setAppState(s); clearDialogs(); D.go('now'); return a === JSON.stringify(D.D.land) && a.length > 10; }));
        await p.locator(box + ' [data-a="landKeep"]').click();
        const made = await p.evaluate((lost) => ({
            out: isDistrictUnrecovered(lost), view: D.ui.view, draft: D.D.drafts.length, why: D.D.drafts[0].why, sum: Object.values(D.D.drafts[0].plan.seats).reduce((a, b) => a + b, 0), has: lost in D.D.drafts[0].plan.of,
            land: D.D.land.length, parl: parties.reduce((n, x) => n + (x.seatsHouse || 0), 0), kind: getAppState().unrecovered.territories.some((t) => t.name.includes(foeName)),
        }), first.lost);
        assert.deepEqual(made, { out: true, view: 'plan', draft: 1, why: 'territory', sum: first.seats, has: false, land: 0, parl: first.parl, kind: true });

        // 기존 절차 그대로: 제출 → 의견 수렴 → 확정 → 다음 총선
        await p.evaluate(() => { D.D.rule.authority = 'commission'; D.D.rule.ratify = false; D.render(); });
        await p.locator(box + ' [data-a="submit"]').click();
        assert.deepEqual(await p.evaluate(() => [D.D.proc[0].stage, D.D.proc[0].why]), ['hearing', 'territory']);
        const vote = await p.evaluate(async (lost) => {
            advanceNationDate(60); clearDialogs();
            const next = !!D.D.next.house;
            document.querySelectorAll('[name=elecTarget]').forEach((el) => { el.checked = el.value === 'house'; });
            document.getElementById('elecModeDistrict').checked = document.getElementById('elecModeProportional').checked = true;
            setElecCountMode('auto');
            const job = elecRun(false); elecFinishNow(); await job;
            const r = simState.elecLastResults.house, keys = r.districtResults.map((x) => x.key), won = r.districtResults.length;
            elecApplyToParliament(); clearDialogs();
            return { next, lost: keys.includes(lost), won, member: Object.keys(simState.districtMembers.house).some((k) => k.replace(/#\d+$/, '') === lost), parl: parties.reduce((n, x) => n + (x.seatsHouse || 0), 0), total: Number(houseTotal.value) };
        }, first.lost);
        assert.deepEqual(vote, { next: true, lost: false, won: first.seats, member: false, parl: vote.total, total: vote.total });

        // 되찾으면 다시 넣고, 정리하기 전에 도로 잃으면 안내가 사라진다
        const back = await p.evaluate((lost) => {
            const k = 'w_' + lost, o = {};
            give(k, me); o.back = D.api.landRows().map((x) => [x.kind, x.back, x.keys.join()]);
            give(k, foe); o.undone = D.D.land.length;
            give(k, me); D.go('now');
            return o;
        }, first.lost);
        assert.deepEqual(back, { back: [['gained', true, first.lost]], undone: 0 });
        await p.locator(box + ' [data-a="landCut"]').click();
        const again = await p.evaluate((lost) => ({ out: isDistrictUnrecovered(lost), units: D.api.units('house').length, has: lost in D.D.drafts[0].plan.of, every: Object.values(D.D.drafts[0].plan.seats).every((n) => n > 0), land: D.D.land.length }), first.lost);
        assert.deepEqual(again, { out: false, units: first.units, has: true, every: true, land: 0 });
        await ctx.close();
    };

    // 이름이 맞지 않는 땅, 그대로 두기, 깨진 세이브, 마지막 지역구
    const edge = async () => {
        const { ctx, p } = await open();
        const ids = await p.evaluate(() => { const k = D.api.units('house').map((u) => u.id); HemiWorldMap.state.preset.district.names.house['w_' + k[2]] = '딴 이름'; give('w_' + k[2], foe, 'script'); give('far', me, 'script'); D.go('now'); return k; });
        const at = p.locator(box + ' .dt-land');
        assert.equal(await p.locator(box + ' [data-a="landKeep"]').isDisabled(), true);
        assert.equal(await p.locator(box + ' [data-a="landMap"]').count(), 1);
        await at.locator('select').selectOption({ label: await p.evaluate((k) => HemiKit.nameOf(k), ids[2]) });
        await at.locator('[data-a="landAdd"]').click();
        await p.locator(box + ' [data-a="landKeep"]').click();
        assert.deepEqual(await p.evaluate((k) => [isDistrictUnrecovered(k), D.D.land.map((x) => x.region)], ids[2]), [true, ['far']]); // 지역구 지도에 없는 땅의 안내는 남는다
        const r = await p.evaluate((ids) => {
            const o = {};
            D.go('now'); D.def.on.landSkip(); o.skip = D.D.land.length;
            const s = JSON.parse(JSON.stringify(getAppState()));
            s.pvDistricting = { ...s.pvDistricting, land: [null, 5, { region: 'x' }, { region: 'y', kind: 'lost', add: 'q' }], redo: { house: 'x', nope: 3 } };
            setAppState(s); clearDialogs(); D.go('now'); o.broken = [D.D.land.length, D.D.redo];
            delete s.pvDistricting; setAppState(s); clearDialogs(); o.old = [D.D.land, getAppState().pvDistricting ?? null];
            // 모든 지역구를 잃어도 선거구가 하나도 남지 않게 되지는 않는다
            ids.forEach((k) => { if (k !== ids[2]) give('w_' + k, foe); });
            D.def.on.landCut(); o.left = D.api.units('house').length;
            return o;
        }, ids);
        assert.deepEqual(r, { skip: 0, broken: [1, {}], old: [[], null], left: ids.length - 1 });
        await ctx.close();
    };

    // 최소 단계 — 날짜를 넘기면 정부가 스스로 정리하고 절차를 시작한다. 진행 중이던 절차가 있으면 끝난 뒤에 한다
    const auto = async () => {
        const { ctx, p } = await open();
        const r = await p.evaluate(() => {
            HemiPlay.setOwn('depth_politics', 'auto');
            const k = D.api.units('house').map((u) => u.id), seats = seatsNow(), o = {};
            give('w_' + k[1], foe); advanceNationDate(1); clearDialogs();
            o.first = [isDistrictUnrecovered(k[1]), D.D.land.length, D.D.proc.map((x) => x.why), Object.values(D.D.proc[0].plan.seats).reduce((a, b) => a + b, 0) === seats];
            give('w_' + k[3], foe); advanceNationDate(1); clearDialogs();
            o.wait = [isDistrictUnrecovered(k[3]), D.D.proc.length, !!D.D.redo.house, k[3] in D.D.proc[0].plan.of];
            for (let i = 0; i < 20 && D.D.redo.house; i++) { advanceNationDate(20); clearDialogs(); }
            o.after = [D.D.redo, D.D.log.filter((l) => l.kind === 'open').length >= 2];
            return o;
        });
        assert.deepEqual(r, { first: [true, 0, ['territory'], true], wait: [true, 1, true, false], after: [{}, true] });
        await ctx.close();
    };

    // 언어 · 테마 · 해상도 — 글자가 넘치지 않고 번역이 빠지지 않는다. 세 가지 기술은 이름이 서로 다르다
    const look = async ([lang, theme, size]) => {
        const { ctx, p } = await open(lang, theme, size);
        const r = await p.evaluate((lang) => {
            const k = D.api.units('house').map((u) => u.id);
            give('w_' + k[1], foe); give('far', me); D.go('now');
            const el = document.getElementById('contentDistricting'), card = el.querySelector('.dt-land').closest('.pp-card'), wide = [...card.querySelectorAll('*'), card].filter((x) => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline').map((x) => x.className || x.tagName);
            const names = [i18n('tech.tab'), i18n('sim.campaignOps.6'), i18n('econ.def.12')], text = card.innerText.replaceAll(foeName, '').replaceAll('먼 땅', '').replaceAll(HemiKit.nameOf(k[1]), '');
            return { wide, names, raw: /sim\.districting|undefined|NaN|\[object/.test(text), ko: lang === 'en' && /[가-힣]/.test(text) ? text : '', side: document.getElementById('subTabTechnology').textContent };
        }, lang);
        assert.deepEqual([r.wide, r.raw, r.ko], [[], false, ''], [lang, theme, size].join() + JSON.stringify(r));
        assert.equal(new Set(r.names).size, 3);
        assert.ok(lang === 'en' ? r.names.every((n) => /^(Era|Operations|Economic) /.test(n)) : r.names.every((n) => /^(시대|운영|경제) 기술/.test(n)), r.names.join());
        if (shots) { await p.evaluate(() => document.querySelector('#contentDistricting .dt-land').closest('.pp-card').scrollIntoView({ block: 'start' })); await p.waitForTimeout(300); await p.screenshot({ path: `${shots}/land-${lang}-${theme}-${size[0]}.png` }); }
        await ctx.close();
    };
    try {
        const jobs = [play, edge, auto, ...[['kr', 'tno', [1280, 720]], ['en', 'light', [1366, 768]], ['kr', 'dark', [1500, 1000]], ['en', 'tno', [1920, 1080]], ['kr', 'light', [2560, 1440]], ['en', 'dark', [1280, 720]]].map((x) => () => look(x))], failed = [];
        // 한꺼번에 세 화면씩
        await Promise.all([0, 1, 2].map(async () => { for (let f; (f = jobs.shift()); ) await f().catch((e) => failed.push(e)); }));
        failed.forEach((e) => console.error(e));
        assert.equal(failed.length, 0);
        assert.deepEqual(errors, []);
        console.log('ok district-land');
    } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
