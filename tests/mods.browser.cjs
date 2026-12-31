// 모드 목록 · 의존성 · 세이브별 기록 · 오류 격리를 실제 게임 화면에서 확인한다.
//   python3 -m http.server 8000 & node tests/mods.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
const example = n => JSON.parse(fs.readFileSync(path.join(__dirname, '../docs/example-mods', n, 'script.json'), 'utf8'));
const script = (id, more) => ({ format: 'hemicycle-script@1', id, name: id, version: '1.0', ...more });
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
    const errors = [];
    // 앱이 넘겨주는 모드 목록을 흉내 낸 가상 자료 — 실제 창작마당은 부르지 않는다
    async function open({ mods = [], workshop = [], modItems = [], off = [], lang = 'kr', theme = 'tno' } = {}) {
        const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } }), p = await ctx.newPage();
        p.setDefaultTimeout(20000);
        p.on('pageerror', e => errors.push(e.message));
        p.on('console', m => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) errors.push(m.text()); });
        await p.addInitScript(({ mods, workshop, modItems, off, lang, theme }) => {
            if (!localStorage.getItem('seeded')) {
                localStorage.setItem('seeded', '1');
                localStorage.setItem('hemiLang', lang); localStorage.setItem('hemiThemeMode', theme);
                localStorage.setItem('hemicycleScriptMods', JSON.stringify(mods.map(data => ({ data, importedAt: 1 }))));
                localStorage.setItem('hemicycleScriptModsOff', JSON.stringify(off));
            }
            if (workshop.length || modItems.length) window.hemicycleDesktop = { modScripts: workshop, modItems };
        }, { mods, workshop, modItems, off, lang, theme });
        await p.goto(base + '/main.html');
        await p.waitForFunction(() => typeof startFromPresetOnBoot === 'function' && window.HemiScriptMods);
        await p.evaluate(() => startFromPresetOnBoot('builtin:tutorial'));
        await p.waitForFunction(() => !!activeSlotId && parties.length > 3);
        await p.waitForTimeout(500);
        return p;
    }
    const plan = p => p.evaluate(() => HemiScriptMods.plan().map(m => [m.id, m.status, m.issues.map(i => i.code).join()]));
    const tab = async p => { await p.evaluate(() => { switchMainTab('nation'); switchSubTab('nation', 'decisions'); }); await p.locator('#contentDecisions [data-tab="mods"]').click(); };

    async function listAndOrder() {
        const p = await open({ mods: [example('addon'), example('rival'), example('base')] });
        assert.deepEqual(await plan(p), [['example.forum-plus', 'blocked', 'dependency-blocked'], ['example.closed-house', 'active', ''], ['example.forum', 'blocked', 'conflict']]);
        await tab(p);
        const card = id => p.locator(`.sm-mod[data-mod="${id}"]`);
        assert.match(await card('example.forum').locator('.sm-issues').innerText(), /닫힌 의회/);
        // 순서를 바꾸면 남길 모드가 바뀌고 초점은 누른 버튼에 남는다
        await card('example.forum').locator('[data-move="-1"]').click();
        assert.deepEqual(await p.evaluate(() => HemiScriptMods.loadOrder()), ['example.forum', 'example.forum-plus']);
        assert.equal(await p.evaluate(() => document.activeElement.closest('.sm-mod')?.dataset.mod), 'example.forum');
        // 켜고 꺼도 카드 자리는 그대로
        const ids = () => p.locator('.sm-mod').evaluateAll(l => l.map(c => c.dataset.mod));
        const before = await ids();
        await card('example.forum').locator('[data-toggle]').click();
        assert.deepEqual(await ids(), before);
        assert.deepEqual(await p.evaluate(() => HemiScriptMods.loadOrder()), ['example.closed-house']);
        // 다시 열어도 순서와 끈 모드가 유지된다
        await p.reload(); await p.waitForFunction(() => window.HemiScriptMods);
        assert.deepEqual((await plan(p)).map(m => m[0]), before);
        await p.context().close();
    }

    async function saves() {
        const p = await open({ mods: [example('base'), example('addon')] });
        await p.evaluate(() => HemiScriptMods.take('example.forum', 'open_forum'));
        // 같은 이름의 변수라도 모드마다 따로
        assert.deepEqual(await p.evaluate(() => [HemiScriptMods.vars('example.forum').trust, HemiScriptMods.vars('example.forum-plus').trust]), [60, 5]);
        const save = await p.evaluate(() => JSON.parse(JSON.stringify(getAppState())));
        assert.deepEqual(save.contentUse, { v: 1, mods: [{ id: 'example.forum', version: '1.2.0', name: '예시: 공론장' }, { id: 'example.forum-plus', version: '1.0.0', name: '예시: 공론장 확장' }] });
        await p.context().close();

        // 모드가 없는 곳에서 열기 → 안내, 저장해도 자료와 기록 보존
        const q = await open();
        assert.equal(await q.evaluate(() => 'contentUse' in getAppState()), false, '모드를 쓰지 않는 세이브에는 새 칸이 없다');
        await q.evaluate(s => applyStateFromScratch(s), save);
        await q.waitForFunction(() => /공론장 확장/.test(document.body.innerText));
        assert.equal(await q.getByText('이 세이브가 쓰던 모드 가운데', { exact: false }).count() > 0, true);
        const again = await q.evaluate(() => JSON.parse(JSON.stringify(getAppState())));
        assert.deepEqual(again.contentUse, save.contentUse); assert.deepEqual(again.scriptMods, save.scriptMods);
        await q.keyboard.press('Escape'); await q.keyboard.press('Enter'); await q.waitForTimeout(200);
        assert.deepEqual(await q.evaluate(() => HemiScriptMods.missing().map(d => d.kind)), ['missing', 'missing']);
        // 모드를 다시 넣으면 이어진다
        await q.evaluate(m => HemiScriptMods.importMod(m), example('base'));
        assert.equal(await q.evaluate(() => HemiScriptMods.vars('example.forum').trust), 60);
        // 기록이 없던 예전 세이브도 남은 자료로 알아낸다
        const legacy = (s, flags) => { const old = JSON.parse(JSON.stringify(s)); delete old.contentUse; old.scriptMods.flags['example.forum-plus'] = flags; applyStateFromScratch(old); return HemiScriptMods.missing().map(d => d.id); };
        assert.deepEqual(await q.evaluate(`(${legacy})(${JSON.stringify(save)}, { used: true })`), ['example.forum-plus']);
        // 처음 값의 변수만 남은 세이브(기본 프리셋에도 있다)는 알리지 않는다
        assert.deepEqual(await q.evaluate(`(${legacy})(${JSON.stringify(save)}, {})`), []);
        // 손상된 기록
        for (const bad of [5, 'x', { mods: [null, { id: '__proto__' }] }]) await q.evaluate(([s, bad]) => applyStateFromScratch({ ...s, scriptMods: null, contentUse: bad }), [save, bad]);
        await q.context().close();
    }

    async function isolation() {
        const boom = script('test.boom', { events: [null, { id: 'loop', hidden: true, trigger_only: true, options: [null, { effects: [{ fire_event: 'loop' }, { fire_event: 'loop' }] }] }, { id: 'bad', trigger: { var: null, party_seats: null } }],
            decisions: [{ id: 'd', visible: { party_status: null }, effects: [{ support: null }, { set_var: null }, { set_var: { name: 'x', value: '1e999' } }, { set_flag: 'end' }] }] });
        const p = await open({ mods: [script('__proto__'), script('constructor'), script('campaign.take'), boom, script('test.good', { variables: { n: 1 }, events: [{ id: 'tick', hidden: true, once: false, options: [{ effects: [{ add_var: { name: 'n', value: 1 } }] }] }] })] });
        assert.deepEqual((await plan(p)).map(m => m[0]), ['test.boom', 'test.good']);
        await p.evaluate(() => { HemiScriptMods.checkEvents('date'); HemiScriptMods.fire('test.boom', 'loop'); HemiScriptMods.take('test.boom', 'd'); });
        assert.deepEqual(await p.evaluate(() => [HemiScriptMods.vars('test.good').n, HemiScriptMods.vars('test.boom').x, HemiScriptMods.flags('test.boom').end, ({}).n === undefined && !('vars' in Object)]), [2, 0, true, true]);
        assert.ok(await p.evaluate(() => HemiScriptMods.mods.find(m => m.id === 'test.boom').log.some(l => /200/.test(l))));
        await tab(p); assert.equal(await p.locator('.sm-mod').count(), 2);
        await p.context().close();
    }

    async function looks() {
        const work = [{ source: 'workshop', folder: '1', title: 'W', data: script('w.one', { name: 'Workshop one' }), item: { gameVersion: '>=99' } }, null];
        await Promise.all(['kr', 'en'].flatMap(lang => ['tno', 'dark', 'light'].map(async theme => {
            const p = await open({ lang, theme, workshop: work, mods: [example('base'), example('addon')], off: ['example.forum'] });
            await tab(p);
            const text = await p.locator('#contentDecisions').innerText();
            assert.doesNotMatch(text, /mods\.(issue|use|meta)|\{[a-z]+\}|undefined/);
            assert.match(text, lang === 'kr' ? /지원하는 게임 버전: >=99/ : /Supports game version >=99/);
            assert.ok(await p.locator('#contentDecisions .sm-wrap').evaluate(e => e.scrollWidth <= e.clientWidth + 1), lang + theme + ' overflow');
            if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/mods-${lang}-${theme}.png` });
            await p.context().close();
        })));
    }
    // 언어 팩 · 테마 · 폰트 · 프리셋 모드는 앱이 정한 상태를 받는다 (electron/mod-items.js)
    async function assets() {
        const meta = id => ({ id, name: id, version: '1.0', dependencies: [], conflicts: [], loadAfter: [], description: '', author: '' });
        const p = await open({ modItems: [{ meta: meta('look.on'), status: 'active' }, { meta: meta('look.off'), status: 'off' }], mods: [script('a', { dependencies: ['look.on'] }), script('b', { dependencies: ['look.off'] })] });
        assert.deepEqual(await p.evaluate(() => [HemiScriptMods.loadOrder(), HemiScriptMods.plan().map(m => [m.id, m.issues.map(i => i.code)])]), [['a'], [['a', []], ['b', ['dependency-off']]]]);
        await p.context().close();
        const item = (id, more) => ({ meta: { ...meta(id), name: 'Mod ' + id }, kinds: ['theme'], source: 'local', folder: id, status: 'active', duplicate: false, issues: [], ...more });
        await Promise.all(['kr', 'en'].flatMap(lang => ['tno', 'dark', 'light'].map(async theme => {
            const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } }), s = await ctx.newPage();
            s.on('pageerror', e => errors.push(e.message));
            await s.addInitScript(([lang, theme, list]) => {
                localStorage.setItem('hemiLang', lang); localStorage.setItem('hemiThemeMode', theme);
                window.hemicycleDesktop = { modLanguagePacks: [{ source: 'local', folder: 'fr', pack: { format: 'hemicycle-lang@2', code: 'fr', name: 'FR', keys: { a: '<b>' } } }], openModsFolder() {}, listModItems: async () => list, onDisplayModeChange() {}, getDisplayMode: async () => 'windowed',
                    setModOn: async (id, on) => { if (id === 'z') throw Error('disk'); return list = list.map(m => m.meta.id === id ? { ...m, status: on ? 'active' : 'off' } : m); } };
            }, [lang, theme, [item('x'), item('y', { status: 'blocked', issues: [{ code: 'conflict', vars: { id: 'x', name: 'Mod x' } }] }), item('z')]]);
            await s.goto(base + '/settings.html#mods');
            assert.ok(await s.evaluate(() => HemiLang.list().some(l => l.code === 'fr')), '언어 팩 모드가 있어도 화면이 열린다');
            const row = id => s.locator(`#modItems [data-id="${id}"]`);
            assert.match(await row('y').innerText(), lang === 'kr' ? /함께 쓸 수 없는 모드: Mod x/ : /Cannot be used with: Mod x/);
            await row('x').getByRole('switch').click();
            assert.equal(await row('x').getByRole('switch').getAttribute('aria-checked'), 'false');
            assert.ok(await s.locator('#modItems .set-actions button').isVisible(), '바꾸면 적용 단추가 나온다');
            if (process.env.SHOTS) await s.screenshot({ path: `${process.env.SHOTS}/setmods-${lang}-${theme}.png` });
            await row('z').getByRole('switch').click(); await s.locator('.hemi-dialog-msg').waitFor();
            assert.equal(await row('z').getByRole('switch').getAttribute('aria-checked'), 'true');
            assert.ok(await s.locator('#setPanel').evaluate(e => e.scrollWidth <= e.clientWidth + 1));
            assert.doesNotMatch(await s.locator('#modItems').innerText(), /settings\.|mods\.|undefined/);
            await ctx.close();
        })));
        const web = await (await browser.newContext()).newPage(); await web.goto(base + '/settings.html'); assert.ok(await web.locator('#navMods').isHidden(), '웹에서는 숨긴다'); await web.context().close();
    }
    try {
        await assets();
        await Promise.all([listAndOrder(), saves(), isolation()]);
        await looks();
        assert.deepEqual(errors, []);
        console.log('PASS: mod order, conflicts, per-save record, missing mod notice, isolation, asset mods in settings, 6 language/theme views');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
