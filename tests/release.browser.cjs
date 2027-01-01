// 정식판 메뉴·강좌·시나리오 통합 검사
//   python3 -m http.server 8000 & node tests/release.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', SHOT = process.env.SHOT, CODE = '22zsze7nlqm';
const TABS = { 79: ['annals', 'issues', 'links'] }, LOCKED = { 79: ['elecSubTabIssues', 'subTabAnnals', 'subTabLinks'] }, MAIN = ['civil', 'foreign', 'localgov', 'compact', 'campaigning', 'politicians', 'court', 'review', 'impeach', 'network', 'war', 'districting', 'electionlaw', 'era', 'geography', 'cartography', 'tech'];
const LESSONS = { annals: '1.7.9', links: '1.7.9', issues: '1.7.9' }, pages = Object.keys(TABS), GROUPS = ['시민사회', '지방정부', '연정 협상', '선거운동', '정치인', '사법'];
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    const errors = [];
    const open = async dev => { const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } }); await ctx.route('https://fonts.googleapis.com/**', r => r.abort()); if (dev) await ctx.addInitScript(c => localStorage.setItem('hemicycleDevMode', c), CODE); const p = await ctx.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(e.message)); return { ctx, p }; };
    const boot = async (p, page, preset = 'builtin:germany') => { await p.goto(base + '/index.html'); await p.evaluate(id => sessionStorage.setItem('hemiBootPresetId', id), preset); await p.goto(`${base}/${page}`); await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && !!activeSlotId && !document.getElementById('hemiLoad')); };
    const lockIds = p => p.evaluate(() => [...document.querySelectorAll('#sideNav [data-locked-id]')].map(e => e.dataset.lockedId).sort());
    const page = async n => {
        const { ctx, p } = await open(false); await boot(p, 'main.html'); const upto = pages.filter(x => x <= n), keys = [...MAIN, ...upto.flatMap(x => TABS[x])];
        assert.deepEqual(await p.evaluate(() => HemiKit.order.map(m => m.key).sort()), keys.slice().sort(), n); assert.deepEqual(await lockIds(p), pages.filter(x => x > n).flatMap(x => LOCKED[x]).sort(), n);
        for (const k of TABS[n]) for (const v of await p.evaluate(k => HemiKit.mods[k].def.views, k)) { const t = await p.evaluate(([k, v]) => { const m = HemiKit.mods[k]; m.go(v); const id = (m.def.main === 'election' ? 'elecSub' : 'content') + m.def.sub[0].toUpperCase() + m.def.sub.slice(1), b = document.getElementById(id); return { on: b.classList.contains('active'), text: b.innerText, wide: b.scrollWidth - b.clientWidth }; }, [k, v]); assert.ok(t.on, `${k} ${v}`); await p.waitForFunction(v => { const on = [...document.querySelectorAll('#sideNav .mn-item.active')]; return on.length === 1 && (on[0].dataset.sideView || '').split('/')[1] === v; }, v, { timeout: 5000 }).catch(() => assert.fail(`${k} ${v} 사이드바 하위 항목`)); assert.doesNotMatch(t.text, /pv\.\w|undefined|NaN|\[object/, `${k} ${v}`); assert.ok(t.wide <= 1, `${k} ${v} 넘침 ${t.wide}`); }
        const s = await p.evaluate(() => { const clean = Object.keys(getAppState()).filter(k => /^pv/.test(k)); return clean; }); assert.deepEqual(s, [], '쓰지 않은 미리보기는 세이브에 남지 않는다');
        // 고치면 남는다 — 아직 세이브에 없던 자리도
        if (n === '79') { await p.evaluate(() => { HemiPeople.people.push({ id: 'pv1', name: '시험 인물' }); HemiKit.mods.politicians.set('d/ex/pv1/fame', 77); HemiKit.mods.campaigning.set(`d/funds/${parties[0].id}/cash`, 1234); }); assert.deepEqual(await p.evaluate(() => { const a = JSON.parse(JSON.stringify(getAppState())); setAppState(a); const M = HemiKit.mods; return [M.politicians.D.ex.pv1.fame, M.campaigning.D.funds[parties[0].id].cash, Object.keys(a).filter(k => /^pv/.test(k)).sort()]; }), [77, 1234, ['pvCampaigning', 'pvPoliticians']]); }
        assert.deepEqual(await p.evaluate(() => (HemiLang.missing ? [...HemiLang.missing()] : [])), []); await ctx.close();
    };
    const ACT = {
        annals: { 0: ['[data-a="begin"]'] }, links: { 0: ['[data-a="disp"]'] }, issues: { 0: ['[data-a="raise"]'], 1: ['[data-a="choose"]'] },
    };
    const lesson = async id => {
        const { ctx, p } = await open(false); await p.goto(base + '/index.html'); await p.evaluate(() => openSaveSelectModal('tutorial')); await p.locator('#tutDetailList [data-folder="next"]').click(); await p.locator(`#tutDetailList [data-lesson="${id}"]`).click(); await p.waitForURL(/main\.html/);
        await p.waitForFunction(() => window.HemiTutorial && HemiTutorial.isActive() && HemiTutorial.state().mode === 'step' && !document.getElementById('hemiLoad')); const nx = p.locator('.tut-next'), n = await p.evaluate(() => HemiTutorial.lessons[HemiTutorial.state().lesson].steps);
        for (let i = 0; i < n; i++) {
            const s = await p.evaluate(() => [HemiTutorial.catalog()[HemiTutorial.state().lesson].id, HemiTutorial.state().step]); assert.deepEqual(s, [id, i]); await p.waitForTimeout(150); assert.equal(await p.evaluate(() => document.querySelector('.tut-layer').classList.contains('tut-no-target')), false, `${id} ${i}`);
            const acts = ACT[id][i]; if (acts) { assert.equal(await nx.isDisabled(), true, `${id} ${i} 실습 전에는 막힘`); const box = p.locator('.sub-content.active, .elec-sub-content.active, [id^="content"].active, [id^="elecSub"].active'); for (const a of acts) { if (a === '확인') await p.locator('.hemi-dialog-overlay button').first().click(); else if (Array.isArray(a)) await p.locator(a[0]).fill(a[1]); else await box.locator(a).first().click(); } }
            await p.waitForFunction(() => !document.querySelector('.tut-next').disabled); if (SHOT && i < 2) await p.screenshot({ path: `${SHOT}-${id}${i}.png` }); await nx.click(); await p.waitForTimeout(100);
        }
        assert.equal(await p.evaluate(() => HemiTutorial.state().mode), 'complete', id); await ctx.close();
    };
    const challenge = async () => {
        const { ctx, p } = await open(false); await p.goto(base + '/challenge.html'); await p.waitForFunction(() => !!window.HemiChallengeEditor); await p.locator('[data-f="title"]').fill('시위 시험'); while (await p.locator('[data-list="goals"] [data-del]').count()) await p.locator('[data-list="goals"] [data-del]').first().click();
        await p.locator('[data-add="goals"]').click(); const row = p.locator('[data-list="goals"]').first(); await row.locator('[data-kind]').selectOption('pv:regime_count'); await row.locator('[data-p="n"]').fill('1'); assert.match(await row.locator('[data-text]').getAttribute('placeholder'), /거쳐 간 정권 수 1/); assert.doesNotMatch(await row.innerText(), /1\.7\.9 미리보기 화면/); if (SHOT) await p.screenshot({ path: SHOT + '-chl.png' });
        assert.deepEqual(await p.evaluate(() => HemiChallengeEditor.data.goals[0].condition), { regime_count: { gte: 1 } });
        await p.locator('#scnPlay').click(); await p.waitForURL(/main\.html/); await p.waitForFunction(() => window.HemiChallenge && HemiChallenge.state && !document.getElementById('hemiLoad')); assert.equal(await p.evaluate(() => HemiScriptMods.test({ regime_count: { gte: 1 } })), false); await ctx.close();
    };
    const scenario = async () => {
        const { ctx, p } = await open(false); await p.goto(base + '/scenario.html'); await p.waitForSelector('[data-starter]'); await p.locator('[data-starter]').click(); await p.locator('[data-node="dialogue"]').click(); const eff = p.locator('[data-guide="focus.1.effects"]'), r = eff.locator('[data-gr="0"]'), at = () => p.evaluate(() => HemiCampaignEditor.data.focus[1].effects[0]);
        await r.locator('[data-gf="type"]').selectOption('history_note'); await r.locator('[data-gf="pf:title"]').fill('개헌'); await r.locator('[data-gf="pf:text"]').fill('새 헌법'); assert.deepEqual(await at(), { history_note: { title: '개헌', text: '새 헌법' } }); assert.doesNotMatch(await eff.innerText(), /1\.7\.9 미리보기 화면/); if (SHOT) await p.screenshot({ path: SHOT + '-scn.png' });
        assert.deepEqual(await p.evaluate(() => HemiCampaignTools.validate(HemiCampaignEditor.data).filter(x => /history_note/.test(x.path + x.message)).length), 0); assert.ok(await p.evaluate(() => { const d = JSON.parse(JSON.stringify(HemiCampaignEditor.data)); d.focus[1].effects[0].history_note.oops = 'x'; return HemiCampaignTools.validate(d).some(x => x.level === 'error' && /history_note/.test(x.path)); }));
        // 조건 · 효과마다 기본값이 검사를 통과하고 편집 칸으로 그려진다
        for (const kind of ['eff', 'cond']) for (const k of await p.evaluate(k => HemiFeatureRules.list(k), kind)) { const box = await p.evaluate(([k, kind]) => { const v = { [k]: HemiFeatureRules.defaults(k, kind) }; return [HemiFeatureRules.check(k, v[k], kind), (() => { const box = document.createElement('div'); box.append(HemiGameUI.nativeNodes(HemiCampaignGuide.rules('x', 'x', kind, [v], HemiCampaignEditor.data))); return box.outerHTML; })()]; }, [k, kind]); assert.equal(box[0], '', k); assert.match(box[1], /data-gf=/, k); assert.doesNotMatch(box[1], /cpg-custom|undefined|pv\.rule/, k); }
        // 미리보기마다 규칙이 실제로 등록돼 있다
        await boot(p, 'main.html'); assert.deepEqual(await p.evaluate(() => [...HemiFeatureRules.list('cond').filter(k => !HemiKit.ruleFns.cond[k]), ...HemiFeatureRules.list('eff').filter(k => !HemiKit.ruleFns.eff[k])]), []);
        await p.evaluate(() => { HemiFeatureRules.list('cond').forEach(k => HemiKit.ruleFns.cond[k](HemiFeatureRules.defaults(k, 'cond'))); HemiFeatureRules.list('eff').forEach(k => HemiKit.ruleFns.eff[k](HemiFeatureRules.defaults(k, 'eff'))); }); await ctx.close();
    };
    try {
        const jobs = [challenge, scenario, ...pages.map(n => () => page(n)), ...Object.keys(LESSONS).map(id => () => lesson(id))]; const bad = [];
        await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await jobs.shift()().catch(e => bad.push(e.stack)); })); assert.deepEqual([...bad, ...errors], []); console.log('정식판 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
