// 권력 관계망 — 화면 접근, 관계도와 행렬, NPC의 월별 결정, 체제별 차이, 개입, 저장과 되돌리기
const assert = require('node:assert/strict'), { chromium } = require('playwright');
const base = process.env.STUDIO_TEST_URL || process.env.HEMI_BASE || 'http://127.0.0.1:8000', SHOTS = process.env.SHOTS;
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' }), errors = [];
    const open = async (preset, lang = 'kr', mode = 'light') => {
        const context = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
        await context.route(u => u.hostname !== new URL(base).hostname, r => r.abort());
        await context.addInitScript(([l, m]) => { localStorage.setItem('hemiLang', l); localStorage.setItem('hemiThemeMode', m); }, [lang, mode]);
        const p = await context.newPage();
        p.on('pageerror', e => errors.push(e.message)); p.setDefaultTimeout(15000);
        await p.goto(base + '/index.html'); await p.evaluate(id => sessionStorage.setItem('hemiBootPresetId', id), preset);
        await p.goto(base + '/main.html');
        await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && !!activeSlotId && !document.getElementById('hemiLoad'), null, { timeout: 60000 });
        await p.evaluate(() => { [['nationDateYear', 2024], ['nationDateMonth', 1], ['nationDateDay', 1]].forEach(([i, v]) => { document.getElementById(i).value = v; }); updateDispInfoBar(); HemiEconomy.ensureInit(); HemiKit.mods.court.def.on.fill(); HemiPlay.setOwn('depth_politics', 'full'); });
        return p;
    };
    const bad = s => /pv\.network|sim\.|undefined|NaN|Infinity|\{[a-z]\}/.test(s);
    const calm = p => p.evaluate(() => document.querySelectorAll('.hemi-dialog-overlay button').forEach(b => b.click()));
    const pass = s => console.log('PASS', s);
    try {
        const p = await open('builtin:korea');
        // ---- 날짜가 흐르기 전: 보기만 해서는 세이브가 바뀌지 않는다 ----
        const r0 = await p.evaluate(() => {
            const before = JSON.stringify(getAppState().config.pvNetwork ?? null), info = HemiKit.mods.links.api.governance();
            switchMainTab('nation'); switchSubTab('nation', 'network');
            const M = HemiKit.mods.network, text = {};
            for (const v of M.def.views) { M.go(v); text[v] = document.getElementById('contentNetwork').innerText; }
            return { before, after: JSON.stringify(getAppState().config.pvNetwork ?? null), text, tie: HemiPowerNetwork.tie('army', 'police'), control: info.control, menu: !!document.querySelector('[data-open="subTabNetwork"], #subTabNetwork') };
        });
        assert.equal(r0.before, 'null'); assert.equal(r0.after, 'null', '보기만 해서는 저장할 값이 없다');
        for (const [k, t] of Object.entries(r0.text)) { assert.ok(t.length > 60, k); assert.ok(!bad(t), k + '\n' + t); }
        assert.equal(r0.tie, null); assert.ok(r0.menu);
        // ---- 첫날에 통제력이 튀지 않는다 ----
        const r1 = await p.evaluate(() => {
            advanceNationDate(1, 'day');
            const g = HemiKit.mods.links.api.governance(), d = HemiKit.mods.network.D;
            return { control: g.control, clock: d.net.clock, edges: Object.keys(d.net.edges).length, ab: HemiPowerNetwork.tie('army', 'citizens'), ba: HemiPowerNetwork.tie('citizens', 'army'), office: HemiPowerNetwork.tie('cabinet', 'treasury') };
        });
        assert.equal(r1.clock, 1); assert.ok(r1.edges > 100); assert.ok(Math.abs(r1.control - r0.control) < 3, r0.control + ' → ' + r1.control);
        assert.notDeepEqual(r1.ab, r1.ba, '관계에는 방향이 있다'); assert.ok(r1.office.trust >= 0);
        pass('접근 · 미리보기 · 첫날');
        // ---- 관계도: 고르기 전에는 선이 없고, 누구를 골라도 자리는 그대로다 ----
        await p.waitForTimeout(100); await calm(p);
        await p.evaluate(() => { HemiKit.mods.network.go('map'); HemiKit.mods.network.ui.at = ''; HemiKit.mods.network.showDisp(); });
        await p.waitForSelector('#pvDispNetwork .pn-n');
        const places = () => p.$$eval('#pvDispNetwork .pn-n', l => Object.fromEntries(l.map(x => [x.dataset.v, x.getAttribute('transform')])));
        if (SHOTS) await p.screenshot({ path: SHOTS + "/first.png" });
        const first = await places();
        assert.equal(await p.locator("#nationFlagBanner").isVisible(), false);
        assert.equal(await p.evaluate(() => formatNationDate()), "2024년 1월 2일");
        assert.ok(Object.keys(first).length >= 12); assert.equal(await p.locator('#pvDispNetwork .pn-svg > path').count(), 0);
        for (const id of ['army', 'press', 'business']) {
            await p.locator(`#pvDispNetwork .pn-n[data-v="${id}"]`).click();
            assert.deepEqual(await places(), first, '자리가 움직이지 않는다');
            const lines = await p.$$eval('#pvDispNetwork .pn-svg > path', l => l.map(x => [x.dataset.from, x.dataset.to]));
            assert.ok(lines.length >= 2 && lines.length <= 16 && lines.every(x => x.includes(id)), id + ' ' + lines.length);
        }
        if (SHOTS) await p.screenshot({ path: SHOTS + '/map.png' });
        await p.locator('#pvDispNetwork .pn-n[data-v="labor"]').focus(); await p.keyboard.press('Enter');
        assert.equal(await p.locator('#pvDispNetwork .pn-n.on').getAttribute('data-v'), 'labor'); assert.equal(await p.evaluate(() => document.activeElement?.dataset?.v), 'labor');
        // ---- 행렬: 칸을 누르면 양쪽 관계와 원인이 나온다 ----
        await p.evaluate(() => { HemiKit.mods.network.go('matrix'); HemiKit.mods.network.showDisp(); });
        await p.locator('#pvDispNetwork [data-v="army>citizens"]').click();
        const pair = await p.locator('#contentNetwork').innerText();
        assert.ok(!bad(pair) && /군부 → 시민/.test(pair) && /▲|▼/.test(pair), pair);
        await p.locator('#contentNetwork [data-v="told"]').click();
        assert.ok(!bad(await p.locator('#contentNetwork').innerText()));
        await p.locator('#contentNetwork [data-v="real"]').click();
        if (SHOTS) await p.screenshot({ path: SHOTS + '/matrix.png' });
        pass('관계도 · 행렬');
        // ---- 2년: 집단이 스스로 움직이고 값이 범위 안에 있다 ----
        const r2 = await p.evaluate(() => {
            const t = performance.now();
            for (let i = 0; i < 24; i++) advanceNationDate(1, 'month');
            const d = HemiKit.mods.network.D, v = Object.values(d.net.edges).flat();
            return { ms: performance.now() - t, log: d.log.map(e => e.k), ok: v.every(n => Number.isFinite(n) && n >= 0 && n <= 100), clock: d.net.clock };
        });
        assert.ok(r2.ok && r2.clock > 700); assert.ok(r2.log.length >= 3, JSON.stringify(r2));
        console.log(JSON.stringify(r2));
        // ---- 저장 · 불러오기 · 이어서 진행 ----
        const r3 = await p.evaluate(() => {
            const d = () => JSON.stringify(HemiKit.mods.network.D), s = JSON.parse(JSON.stringify(getAppState())), a = d();
            setAppState(JSON.parse(JSON.stringify(s))); const b = d();
            const old = JSON.parse(JSON.stringify(s)); (function strip(o) { for (const k of Object.keys(o)) if (k === 'pvNetwork') delete o[k]; else if (o[k] && typeof o[k] === 'object') strip(o[k]); })(old);
            setAppState(old); const empty = HemiKit.mods.network.D.net.clock; advanceNationDate(1, 'month'); const started = HemiKit.mods.network.D.net.clock;
            const broken = JSON.parse(JSON.stringify(s)); (function spoil(o) { for (const k of Object.keys(o)) if (k === 'pvNetwork') o[k] = { net: { clock: 'x', edges: { 'army>police': [NaN, 9e9], 'a>b': 3 }, pacts: [1, null, { members: ['army'] }] }, log: [{ k: 'zzz' }, null] }; else if (o[k] && typeof o[k] === 'object') spoil(o[k]); })(broken);
            setAppState(broken); advanceNationDate(1, 'day'); const fixed = Object.values(HemiKit.mods.network.D.net.edges).flat().every(Number.isFinite);
            const diff = Object.keys(JSON.parse(a).net).filter(k => JSON.stringify(JSON.parse(a).net[k]) !== JSON.stringify(JSON.parse(b).net[k])).map(k => [k, JSON.stringify(JSON.parse(a).net[k]).slice(0, 200), JSON.stringify(JSON.parse(b).net[k]).slice(0, 200)]);
            setAppState(s); return { diff, same: a === b, empty, started, fixed, back: d() === a };
        });
        assert.deepEqual([r3.same, r3.empty, r3.started > 27, r3.fixed, r3.back], [true, 0, true, true, true], JSON.stringify(r3.diff));
        pass('저장 · 예전 세이브 · 망가진 세이브');
        // ---- 개입: 단추가 모두 움직이고 30일 쉰다 ----
        const acted = [];
        for (const k of ['favour', 'pledge', 'mediate', 'divide', 'expose', 'purge']) {
            await p.evaluate(k => { const M = HemiKit.mods.network; M.D.net.rest = 0; M.ui.at = 'police'; M.ui.to = k === 'mediate' || k === 'divide' || k === 'expose' ? 'business' : ''; M.D.net.pacts = []; M.go('now'); }, k);
            await p.locator(`#contentNetwork [data-a="act"][data-v="${k}"]`).click();
            const a = await p.evaluate(() => ({ n: HemiKit.mods.network.D.log[0].k, rest: HemiKit.mods.network.D.net.rest, off: [...document.querySelectorAll('#contentNetwork [data-a="act"]')].every(b => b.disabled), text: document.getElementById('contentNetwork').innerText }));
            assert.equal(a.rest, 30, k); assert.ok(a.off && !bad(a.text), k); acted.push(a.n);
        }
        console.log(acted.join());
        const purge = await p.evaluate(() => { const g = HemiKit.mods.links.api.governance(), n = HemiKit.mods.network.D.net; return { result: HemiKit.mods.links.D.politics.police.result, memory: n.edges['police>leader'][6], terror: n.terror, org: g.groups.find(x => x.id === 'police').organization }; });
        assert.equal(purge.result, 'purge'); assert.ok(purge.memory > 20 && purge.terror > 5, JSON.stringify(purge));
        pass('직접 개입과 숙청');
        // ---- 되돌리기 ----
        const settle = () => p.waitForTimeout(150).then(() => p.waitForFunction(() => pendingUndoSnapshot === null && !undoBatchTimer)).then(() => p.waitForTimeout(50));
        const net = () => p.evaluate(() => JSON.stringify(HemiKit.mods.network.D));
        await p.evaluate(() => { const M = HemiKit.mods.network; M.D.net.rest = 0; M.ui.at = 'labor'; M.ui.to = ''; M.go('now'); noteStateTouched(); }); await settle();
        const before = await net();
        await p.locator('#contentNetwork [data-a="act"][data-v="favour"]').click(); await settle();
        const after = await net(); assert.notEqual(before, after);
        await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press('Control+z'); await settle();
        assert.equal(await net(), before, '개입 되돌리기');
        pass('되돌리기');
        // ---- 복잡도와 연동 끄기 ----
        const levels = await p.evaluate(() => {
            const M = HemiKit.mods.network, out = {};
            for (const d of ['auto', 'guided', 'full']) { HemiPlay.setOwn('depth_politics', d); M.go('now'); out[d] = [document.querySelectorAll('#contentNetwork [data-a="act"]').length, !!document.querySelector('#contentNetwork [data-support]')]; }
            return out;
        });
        assert.deepEqual(levels, { auto: [0, true], guided: [4, true], full: [6, true] });
        pass('복잡도');
        // ---- 영어와 테마 ----
        for (const [mode, lang] of [['light', 'en'], ['dark', 'kr'], ['tno', 'kr']]) {
            const q = await open('builtin:usa', lang, mode); await q.waitForTimeout(100); await calm(q);
            await q.evaluate(() => { for (let i = 0; i < 6; i++) advanceNationDate(1, 'month'); });
            const t = await q.evaluate(() => {
                switchMainTab('nation'); switchSubTab('nation', 'network');
                const M = HemiKit.mods.network, out = {};
                for (const v of M.def.views) { M.go(v); out[v] = document.getElementById('contentNetwork').innerText; }
                M.ui.at = 'army'; M.go('map'); M.showDisp(); out.disp = document.getElementById('pvDispNetwork').textContent; return out;
            });
            for (const [k, v] of Object.entries(t)) { assert.ok(!bad(v), k + v); if (lang === 'en') assert.ok(!/[가-힣]/.test(v), k + '\n' + v); }
            if (SHOTS) { await q.screenshot({ path: `${SHOTS}/map-${mode}-${lang}.png` }); await q.evaluate(() => { HemiKit.mods.network.go('now'); }); await q.screenshot({ path: `${SHOTS}/now-${mode}-${lang}.png` }); }
            await q.context().close();
        }
        pass('영어 · 테마');
        // ---- 같은 사건, 다른 체제: 숙청이 남기는 공포는 사법이 강할수록 작다 ----
        const regimes = await p.evaluate(() => {
            const N = HemiElection.powerNetwork, s = JSON.parse(JSON.stringify(HemiKit.mods.network.D.net)), terror = law => { const c = JSON.parse(JSON.stringify(s)); c.terror = 0; N.note(c, 'purge', 'army', law); return c.terror; };
            return [terror(0.9), terror(0.1)];
        });
        assert.ok(regimes[1] > regimes[0] * 1.4, String(regimes));
        assert.deepEqual(errors, []);
        console.log('권력 관계망 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
