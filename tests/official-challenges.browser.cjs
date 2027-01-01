// 공식 챌린지 — 정의가 온전한지(한국어 · 영어), 시작 화면 목록에서 시작하고 잠금이 걸리는지, 손 놓고 있으면 지고 대응하면 이기는지, 저장했다 열어도 이어지는지.
//   node tools/run-tests.cjs official-challenges.browser.cjs        SHOTS=폴더면 목록 화면을 언어 2 × 테마 3으로 저장
const { chromium } = require('playwright'), assert = require('node:assert/strict'), path = require('node:path');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', IDS = ['hundred', 'autumn', 'jobs', 'line', 'comeback'];
(async () => {
    const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true }), errors = [];
    const open = async (lang = 'kr', theme, size = { width: 1366, height: 768 }) => {
        const ctx = await b.newContext({ viewport: size });
        // 본편 그대로 — 보관한 프리셋 없이
        await ctx.route('**/js/presets.js', async r => r.continue({ url: r.request().url() + '?release' }));
        await ctx.addInitScript(([l, t]) => { localStorage.setItem('hemiLang', l); if (t) localStorage.setItem('hemiThemeMode', t); }, [lang, theme]);
        const p = await ctx.newPage(); p.setDefaultTimeout(30000); p.on('pageerror', e => errors.push(e.message));
        return { ctx, p };
    };
    const showList = async p => { await p.goto(base + '/index.html'); await p.evaluate(() => { openSaveSelectModal(); switchSaveSelectTab('stories'); }); await p.waitForSelector('#officialChallengeList .och-card'); };
    const start = async (p, id) => {
        await showList(p);
        await p.locator('#officialChallengeList [data-play]').nth(IDS.indexOf(id)).click();
        await p.waitForURL('**/main.html'); await p.locator('.sc-overlay .sc-primary').click();
    };
    // 일주일씩 넘긴다. act가 있으면 이슈와 시위에 답하고 사건마다 고른 선택지를, 없으면 이슈를 내버려 두고 마지막 선택지를 누른다
    const play = (p, picks) => p.evaluate(async picks => {
        const M = HemiKit.mods, wait = ms => new Promise(r => setTimeout(r, ms)), SC = () => HemiChallenge.state, seen = [];
        for (let n = 0; n < 220 && SC().status === 'playing'; n++) {
            advanceNationDate(7, 'day'); await wait(5);
            for (let k = 0; k < 8; k++) {
                const win = [...document.querySelectorAll('.sm-overlay')].pop();
                if (!win) { if (!HemiScriptMods.state.queue.length) break; await wait(70); continue; }
                const ev = SC().data.events.find(e => !e.hidden && win.innerText.includes(e.title)), opts = [...win.querySelectorAll('.sm-ev-opt')];
                if (ev) { seen.push(ev.id); if (opts.length !== ev.options.length) throw Error(ev.id + ' 선택지 수'); }
                opts[ev && picks ? picks[ev.id] : opts.length - 1].click(); await wait(65);
            }
            if (!picks) continue;
            for (const x of M.issues.D.live.filter(x => x.st === 'open')) {
                let best = 0, top = -9;
                for (let i = 0, o; (o = M.issues.api.opt(x, i)); i++) { const v = o.pop * 1.6 * (o.x.bill ? 0.5 : 1) + 2.4 * o.ok - (o.x.bill ? 1 : 0); if (v > top) { top = v; best = i; } }
                M.issues.api.choose(x, best);
            }
            for (const q of M.civil.api.active()) M.civil.api.respond(q, q.stance === 'talk' ? 'offer' : 'talk');
        }
        return { status: SC().status, seen, issues: M.issues.D.past.length + M.issues.D.live.length };
    }, picks || null);
    try {
        // 1. 정의 — 두 언어에서 빠진 글이 없고, 조건 · 효과를 게임이 모두 알아듣는다
        for (const lang of ['kr', 'en']) {
            const { ctx, p } = await open(lang); await p.goto(base + '/main.html'); await p.waitForFunction(() => window.HemiOfficialChallenges && window.HemiElection && window.HemiScriptMods); await p.addScriptTag({ url: base + '/js/campaign-tools.js' });
            const bad = await p.evaluate(async () => {
                const out = [], presets = (await HemiPresets.list()).map(x => x.id);
                for (const it of HemiOfficialChallenges.list()) {
                    const d = it.data, text = JSON.stringify(d);
                    if (/"och\.|\{\w+\}|"@/.test(text)) out.push(it.id + ' 빠진 글');
                    if (getLang() === 'en' && /[가-힣]/.test(text)) out.push(it.id + ' 영어 글에 한글');
                    if (!presets.includes(d.start.preset)) out.push(it.id + ' 없는 프리셋');
                    HemiContent.files.inspectChallenge(d).concat(HemiCampaignTools.validateChallenge(d).filter(x => x.level === 'error')).forEach(x => out.push(it.id + ' ' + (x.message || x.code)));
                    if (new Set(d.events.map(e => e.id)).size !== d.events.length) out.push(it.id + ' 겹친 이벤트');
                }
                return out;
            });
            assert.deepEqual(bad, [], lang);
            assert.deepEqual(await p.evaluate(() => HemiOfficialChallenges.list().map(x => x.id)), IDS.map(x => 'official_' + x));
            await showList(p);
            assert.equal(await p.locator('#officialChallengeList :is([data-edit],[data-delete])').count(), 0, '공식 챌린지는 고치거나 지울 수 없다');
            await p.fill('#storySearch', lang === 'kr' ? '백일' : 'hundred'); await p.waitForFunction(() => document.querySelectorAll('.och-card').length === 1);
            await ctx.close();
        }
        // 2. 언어 2 × 테마 3 · 다섯 해상도 — 카드 안의 글이 넘치지 않는다
        for (const lang of ['kr', 'en']) for (const theme of ['tno', 'light', 'dark']) {
            const { ctx, p } = await open(lang, theme); await showList(p);
            for (const [width, height] of [[1280, 720], [1366, 768], [1500, 1000], [1920, 1080], [2560, 1440]]) {
                await p.setViewportSize({ width, height });
                const over = await p.evaluate(() => [...document.querySelectorAll('.och-card, .och-card *')].filter(e => e.scrollWidth > e.clientWidth + 1 && e.clientWidth).map(e => e.className || e.tagName));
                assert.deepEqual(over, [], `${lang}/${theme} ${width}`);
            }
            if (process.env.SHOTS) { await p.setViewportSize({ width: 1366, height: 768 }); await p.screenshot({ path: path.join(process.env.SHOTS, `och-${lang}-${theme}.png`) }); }
            await ctx.close();
        }
        // 3. 첫 백일 — 잠금, 합의, 승리, 달성 표시, 저장과 다시 열기
        {
            const { ctx, p } = await open(); await start(p, 'hundred');
            const press = code => p.evaluate(c => { document.getElementById('ochTest')?.remove(); const x = document.createElement('button'); x.id = 'ochTest'; x.textContent = 'x'; x.style.cssText = 'position:fixed;left:0;top:0;z-index:99999'; x.onclick = new Function(c); document.body.append(x); }, code).then(() => p.click('#ochTest'));
            const seats = () => p.evaluate(() => parties.find(x => x.abbr === 'SPD').seatsHouse);
            assert.equal(await p.evaluate(() => viewState.menuMode), 'full', '목표에 쓰는 화면이 메뉴에 보인다');
            await press("setPartySeats(parties.find(x=>x.abbr==='SPD').id,'house',400)"); assert.equal(await seats(), 202, '의석 직접 수정은 막힌다');
            await p.getByText('이 챌린지에서는 의석과 의원을 직접 수정할 수 없습니다.').filter({ visible: true }).first().waitFor();
            assert.ok(await p.evaluate(() => { const C = HemiKit.mods.compact.api, t = C.newTalk({}); C.join(t, String(parties.find(x => x.abbr === 'FDP').id)); C.share(t); const stop = C.blockers(t); if (stop.length) return false; C.settle(t); return true; }), '연정 합의');
            // 저장했다 다시 열어도 목표와 잠금이 남는다
            assert.ok(await p.evaluate(() => saveActiveNow(true))); const slot = await p.evaluate(() => activeSlotId);
            await p.evaluate(s => sessionStorage.setItem('hemiBootLoadSlotId', s), slot); await p.goto(base + '/main.html');
            await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && activeSlotId && !document.getElementById('hemiLoad') && HemiChallenge.state);
            assert.deepEqual(await p.evaluate(() => [HemiChallenge.state.data.id, HemiChallenge.state.status, !!HemiCampaign.lockReason('seats')]), ['official_hundred', 'playing', true]);
            const r = await play(p, { speech: 0, leak: 0 });
            assert.deepEqual([r.status, r.seen, r.issues], ['won', ['speech', 'leak'], 2]);
            await p.locator('.sc-title.won').waitFor(); await p.locator('.sc-overlay .sc-primary').click();
            assert.equal(await p.evaluate(() => HemiCampaign.lockReason('seats')), null, '끝나면 잠금이 풀린다');
            await showList(p); assert.equal(await p.locator('.och-won').count(), 1); assert.match(await p.locator('.och-card').first().innerText(), /달성/);
            await ctx.close();
        }
        // 4. 손 놓고 있으면 지고(다섯 모두), 사건이 빠짐없이 일어난다
        await Promise.all([['hundred', 'autumn'], ['line'], ['jobs'], ['comeback']].map(async list => {
            for (const id of list) {
                const { ctx, p } = await open(); await start(p, id);
                await p.evaluate(() => { HemiChallenge.state.data.failures = []; }); // 실패 조건으로 일찍 끝나면 뒤의 사건을 볼 수 없다 — 마감일까지 가서 지는지 본다
                const r = await play(p);
                assert.equal(r.status, 'lost', id);
                const want = await p.evaluate(() => HemiChallenge.state.data.events.filter(e => !e.hidden && e.id !== 'allies').map(e => e.id));
                assert.deepEqual(r.seen.filter(x => x !== 'allies'), want, id);
                assert.deepEqual(await p.evaluate(() => HemiScriptMods.mods.flatMap(m => m.log || [])), [], id + ' 알아듣지 못한 조건 · 효과');
                await ctx.close();
            }
        }));
        // 5. 뜨거운 가을 — 집회법을 조이면 이길 수 없다 · 사민당의 귀환 — 결정이 지지율과 선거 자금을 움직인다
        {
            const { ctx, p } = await open('en'); await start(p, 'autumn');
            await p.evaluate(() => { HemiKit.mods.civil.D.law.assembly = 2; HemiChallenge.check(); });
            assert.ok(!(await p.evaluate(() => Object.keys(HemiChallenge.state.done))).includes('g2'));
            await ctx.close();
            const q = await open('en'); await start(q.p, 'comeback');
            const moved = await q.p.evaluate(() => { const S = parties.find(x => x.abbr === 'SPD'), at = () => [elecStore.house[S.id].prob, HemiKit.mods.campaigning.api.purse(S.id).cash], a = at(); HemiScriptMods.take('challenge.official_comeback', 'tour'); const c = at(); return [+(c[0] - a[0]).toFixed(1), c[1] - a[1]]; });
            assert.deepEqual(moved, [0.5, -300]);
            assert.equal(await q.p.evaluate(() => HemiCampaign.lockReason('government')), null, '연정은 열려 있다');
            await q.ctx.close();
            // 일자리와 물가 — 경제 지표는 잠가도 통화 · 재정 정책은 열려 있다
            const j = await open('kr'); await start(j.p, 'jobs');
            for (const [tab, id] of [['monetary', 'contentEcoMonetary'], ['fiscal', 'contentEcoFiscal']]) {
                await j.p.evaluate(t => { switchMainTab('economy'); switchSubTab('economy', t); }, tab);
                assert.deepEqual(await j.p.evaluate(x => { const h = document.getElementById(x); return [!!h && !!h.querySelector('input,button'), h ? h.querySelectorAll('[data-hemi-locked]').length : -1]; }, id), [true, 0], tab);
            }
            await j.ctx.close();
        }
        assert.deepEqual(errors, []); console.log('공식 챌린지 통과');
    } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
