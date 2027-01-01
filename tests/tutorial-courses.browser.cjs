// 튜토리얼 모든 과정 — 과정마다 새 게임에서 시작해, 실습은 화면을 직접 눌러 끝까지 해 본다 (js/tutorial.js)
//  단계마다: 비출 곳이 화면에 있음 · 말풍선이 화면 안에 있음 · 글자가 키 그대로 나오지 않음
//   python3 -m http.server 8000 & node tests/tutorial-courses.browser.cjs [과정 id …]
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', only = process.argv.slice(2);

// 실습 단계에서 할 일 — [과정 id][단계 번호]. 허용한 곳만 눌리므로 실제 마우스 · 키보드로 한다
const $ = (p, sel, text) => p.locator(sel, text ? { hasText: text } : undefined).first();
const click = (sel, text) => p => $(p, sel, text).click();
const type = (sel, v) => async p => { const f = $(p, sel); await f.fill(v); await f.press('Tab'); };
const ok = async p => { const b = p.locator('.hemi-dialog-overlay .hemi-dialog-btn.ok'); for (let i = 0; i < 4; i++) { await p.waitForTimeout(150); if (!(await b.count())) return; await b.first().click(); } };
const nav = (group, item) => async p => { const g = $(p, `#sideNav .mn-group[data-main="${group}"]`), it = g.locator('.mn-item', { hasText: item }).first(); if (!(await it.isVisible())) await g.locator('button').first().click(); await it.click(); };
const all = (...f) => async p => { for (const x of f) await x(p); };
const ACT = {
    tour: { 1: nav('setup', '정당'), 2: async p => { const b = await p.evaluate(() => { const c = document.getElementById('houseCanvas'), r = c.getBoundingClientRect(), d = localState.dotCache.house[5]; return { x: r.left + d.x * r.width / c.offsetWidth, y: r.top + d.y * r.height / c.offsetHeight }; }); await p.mouse.click(b.x, b.y); } },
    parties: {
        0: click('#partyAddCard'),
        1: async p => { const f = p.locator('#partyInfoList [data-party-field="name"]').last(); await f.fill('새나라당'); await f.press('Tab'); },
        2: async p => { const f = $(p, '#houseTotal'); await f.fill(String(+(await f.inputValue()) + 20)); await f.press('Tab'); },
        3: async p => { const id = await p.evaluate(() => parties.find(x => x.name === '새나라당').id), f = $(p, `#partyListHouse [data-pid="${id}"] input[type="number"]`); await f.fill('10'); await f.press('Tab'); },
    },
    law: { 0: all(type('#newBillTitle', '시험 법안'), click('#contentBill button[onclick="addBill()"]')) },
    election: { 0: type('#elecInputList .elec-prob', '40'), 1: click('#elecRunBtn'), 2: async () => {}, 3: async p => { await p.waitForFunction(() => !elecRunning, null, { timeout: 40000 }); await $(p, '#elecPostBtns button', '의회에 반영').click(); } },
    cabinet: { 1: async p => { const id = await p.evaluate(() => pmAutoSource().partyId); await type(`#partyInfoList [data-party-card="${id}"] [data-party-field="leaderName"]`, '헬무트 콜')(p); }, 2: click('#addCabinetMemberBtn') },
    country: { 1: nav('economy', '개요') },
    date: { 0: click('#dispInfoBar button', '▶') },
    save: { 0: click('#saveTabSaveBtn') },
    partypol: { 2: async p => { const c = '#contentPartypol '; await $(p, c + '[data-a="contest"][data-v="leader"]').click(); for (const n of ['가후보', '나후보']) { await $(p, '#ppCand').fill(n); await $(p, c + '[data-a="addCand"]').click(); } }, 3: all(click('#contentPartypol [data-a="runContest"]'), click('#contentPartypol [data-a="applyContest"]')) },
    opinion: { 1: async p => { await $(p, '#elecSubArticles [data-new]').click(); await $(p, '#elecSubArticles [data-f="title"]').fill('시험 기사'); await $(p, '#elecSubArticles [data-save-pub]').click(); }, 4: all(click('#elecSubPolls [data-new]'), click('#elecSubPolls [data-save]')) },
    civil: { 1: click('#elecSubCivil [data-a="new"]') },
    localgov: { 1: click('#contentLocalgov [data-a="makeAll"]') },
    compact: { 1: click('#contentCompact [data-a="new"]'), 2: all(type('#contentCompact [id^="cpItem_"]', '최저임금'), click('#contentCompact [data-a="addItem"]')) },
    campaigning: { 0: click('#elecSubCampaigning [data-a="new"]'), 1: click('#elecSubCampaigning [data-a="begin"]'), 2: click('#elecSubCampaigning [data-a="rally"]') },
    politicians: { 0: click('#contentPoliticians [data-a="begin"]'), 1: click('#contentPoliticians [data-a="open"]') },
    judiciary: { 0: click('#contentSupreme [data-a="fill"]') },
    annals: { 0: click('#contentAnnals [data-a="begin"]') },
    links: { 0: click('#contentLinks button.nw-primary') },
    network: { 1: click('#contentNetwork button.nw-primary') },
    eras: { 0: click('#contentEra [data-a="begin"]') },
    issues: { 0: click('#elecSubIssues [data-a="raise"]'), 1: click('#elecSubIssues [data-a="choose"]') },
    war: { 0: async p => { await $(p, '#contentWar [data-a="turn"]').click(); const s = p.locator('#contentWar [data-a="sketch"]'); if (await s.count()) await s.click(); }, 1: click('#contentWar [data-a="select"]') },
    history: { 0: click('#contentTimeline .hist-actions button') },
    wiki: { 1: click('#contentWikibox [data-wch="both"]') },
    unrecovered: { 3: click('#contentUnrecovered .teaser-unify') },
    economy: { 1: click('#contentEcoOverview .econ-next'), 9: click('#contentEcoEvents button', '이벤트 추가') },
    vassals: { 1: click('#contentVassals [data-act="add"]'), 3: all(click('#contentVassals button', '본국 정당 가져오기'), click('#contentVassals button', '선거 실시')) },
    people: { 1: click('#contentPeople [data-act="import"]') },
    citizens: { 1: type('#districtListPanel input.people-cit', '1000'), 2: click('#peopleMigrantCard .people-mig-kind') },
    world: { 2: click('#contentRanking .hist-re-list [data-step="1"]') },
    electoral: { 0: click('#presElecModeElectoralBtn'), 3: click('#presElecRunBtn') },
    districts: { 0: click('#contentDistricting [data-a="generate"][data-v="rebalance"]') },
    union: { 1: click('#contentElecCandidates button[onclick^="addCandidateUnion"]'), 2: async p => { for (const i of [0, 1]) await $(p, '#candidateUnionList .cand-union').locator('label').nth(i).click(); } },
    fraud: { 1: click('#fraudPartyList label') },
    coup: { 1: click('#contentMilitary [data-act="seed"]'), 3: click('#contentCoup [data-act="go"]') },
    revolution: { 2: click('#contentRevolution [data-act="go"]') },
    royal: { 1: click('#contentRoyal [data-act="seed"]'), 2: all(click('#contentRoyal button', '쿠데타'), click('#contentRoyal [data-act="restore"]')) },
    siege: { 1: async p => { await p.locator('.sub-tab-content.active button, [id$="EmergencyPowers"] button').filter({ hasText: '계엄령 선포' }).first().click(); }, 3: click('#contentSiege [data-act="break"]') },
    econbloc: { 1: async p => { await $(p, '#weNewName').fill('루르 공업권'); await $(p, '#weAdd').click(); } },
};
module.exports = { ACT };

if (require.main === module) (async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true }), failed = [];
    try {
        const open = async (lesson, lang) => {
            const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }), p = await ctx.newPage(), errors = [];
            p.setDefaultTimeout(12000); p.on('pageerror', e => errors.push(e.message)); await ctx.route('https://fonts.g*/**', r => r.abort());
            await p.goto(base + '/maker.html'); await p.evaluate(([id, lang]) => { if (lang) localStorage.setItem('hemiLang', lang); sessionStorage.setItem('hemiBootPresetId', 'builtin:tutorial'); sessionStorage.setItem('hemiBootNewSaveName', '시험'); if (id) sessionStorage.setItem('hemiTutorialStartLesson', id); }, [lesson, lang]);
            await p.goto(base + '/main.html'); await p.waitForFunction(() => window.HemiTutorial && !document.getElementById('hemiLoad') && document.querySelector('#sideNav .mn-item')); await p.waitForTimeout(300);
            return { ctx, p, errors };
        };
        const first = await open(null), groups = await first.p.evaluate(() => HemiTutorial.lessonGroups()); await first.ctx.close();
        assert.equal(new Set(groups.map(g => g.id)).size, groups.length);
        const queue = groups.map((g, i) => ({ ...g, i })).filter(g => !only.length || only.includes(g.id));
        const course = async g => {
            const { ctx, p, errors } = await open(g.id); let step = 0;
            try {
                if (!(await p.evaluate(() => HemiTutorial.isActive()))) await p.evaluate(i => HemiTutorial.start(i), g.i);
                assert.equal(await p.evaluate(() => HemiTutorial.state().lesson), g.i);
                for (; step < g.steps; step++) {
                    await p.waitForFunction(s => HemiTutorial.state().step === s && HemiTutorial.state().mode === 'step', step); await p.waitForTimeout(350);
                    const at = await p.evaluate(() => { const l = document.querySelector('.tut-layer'), b = l.querySelector('.tut-bubble').getBoundingClientRect(); return { lost: l.classList.contains('tut-no-target'), text: l.querySelector('.tut-bubble').innerText, inside: b.left >= 0 && b.top >= 0 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1, task: l.classList.contains('tut-is-task'), done: HemiTutorial.state().taskDone }; });
                    if (g.targets[step]) assert.equal(at.lost, false, '비출 곳이 없음');
                    assert.equal(at.inside, true, '말풍선이 화면 밖'); assert.doesNotMatch(at.text, /tut\.\w+\.\w|undefined|\{\w+\}/, '번역 안 된 글자');
                    if (at.task && !at.done) {
                        const act = (ACT[g.id] || {})[step]; assert.ok(act, '실습 방법이 시험에 없음'); await act(p); await ok(p);
                        await p.waitForFunction(s => HemiTutorial.state().taskDone || HemiTutorial.state().step !== s || HemiTutorial.state().mode !== 'step', step, { timeout: 40000 });
                    }
                    await p.waitForTimeout(100);
                    // 저절로 넘어가는 단계는 「다음」이 잠긴 채 넘어가므로 누르지 않는다
                    const how = await p.waitForFunction(s => { const t = HemiTutorial.state(); return t.mode !== 'step' || t.step !== s ? 'moved' : !document.querySelector('.tut-next').disabled && 'ready'; }, step, { timeout: 40000 });
                    if (await how.jsonValue() === 'ready') await p.locator('.tut-next').click();
                }
                await p.waitForFunction(() => HemiTutorial.state().mode === 'complete');
                assert.ok((await p.evaluate(() => JSON.parse(localStorage.getItem('hemiTutorialDoneIds')))).includes(g.id), '마친 기록'); assert.deepEqual(errors, []);
                console.log(`  ${g.id} ${g.steps}단계`);
            } catch (e) { failed.push(`${g.id} ${step}: ${e.message.split('\n').slice(0, 3).join(' ')}${errors.length ? ' / ' + errors : ''}`); console.log('✗ ' + failed.at(-1)); if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}-${g.id}-${step}.png` }); } finally { await ctx.close(); }
        };
        await Promise.all([0, 1, 2].map(async () => { for (let g; (g = queue.shift());) await course(g); }));
        assert.deepEqual(failed, []); console.log('튜토리얼 모든 과정 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
