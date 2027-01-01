// 사용자 콘텐츠의 안내와 복구를 실제 화면에서 — 읽지 못한 모드 파일, 파일로 넣기, 깨진 목록, 끈 모드의 대기 이벤트, 버전이 내려간 모드,
// 시작 화면의 필요 조건 확인, 세이브 · 언어 팩 · 지도 파일의 까닭. 실제 창작마당과 상점은 부르지 않는다.
//   python3 -m http.server 8000 & node tests/mods-recovery.browser.cjs      SHOTS=폴더 를 주면 화면을 남긴다
const { chromium } = require('playwright'), assert = require('node:assert/strict'), zlib = require('node:zlib'), fs = require('node:fs'), path = require('node:path');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', shots = process.env.SHOTS;
const file = (name, v) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.isBuffer(v) ? v : Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)) });
const script = (id, more) => ({ format: 'hemicycle-script@1', id, name: id, version: '1.0', ...more });
const LOOKS = ['kr', 'en'].flatMap(lang => ['tno', 'dark', 'light'].map(theme => [lang, theme]));
const PROBLEMS = [
    { source: 'local', itemId: null, folder: '나의 모드', file: '스크립트.json', level: 'error', code: 'json', values: { line: 3, column: 14 } },
    { source: 'workshop', itemId: '123456', folder: 'w', file: 'font.ttf', level: 'warning', code: 'badFont', values: {} },
    { source: 'local', itemId: null, folder: 'unzipped', file: '', level: 'error', code: 'nested', values: { name: 'inner' } },
];
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' }), errors = [];
    async function page(url, { lang = 'kr', theme = 'light', store = {}, desktop = null, size = { width: 1280, height: 720 }, route } = {}) {
        const ctx = await browser.newContext({ viewport: size }), p = await ctx.newPage(); p.setDefaultTimeout(20000);
        p.on('pageerror', e => errors.push(e.message)); await ctx.route('https://fonts.g*/**', r => r.abort()); if (route) await route(p);
        await p.addInitScript(([lang, theme, store, desktop]) => {
            if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); localStorage.setItem('hemiLang', lang); localStorage.setItem('hemiThemeMode', theme); for (const k in store) localStorage.setItem(k, store[k]); }
            if (desktop) window.hemicycleDesktop = { openModsFolder() {}, onDisplayModeChange() {}, getDisplayMode: async () => 'windowed', setModOn: async () => [], listModItems: async () => desktop.modItems || [], listModProblems: async () => desktop.modProblems || [], ...desktop };
        }, [lang, theme, store, desktop]);
        await p.goto(base + url);
        p.box = p.locator('.hemi-dialog-msg').last(); p.ok = () => p.locator('.hemi-dialog-btn:not(.cancel)').last().click(); p.no = () => p.locator('.hemi-dialog-btn.cancel').last().click();
        p.says = async (...want) => { await p.box.waitFor(); const text = await p.box.innerText(); for (const re of want) assert.match(text, re); assert.doesNotMatch(text, /compat\.[a-z]|maker\.content|\{[a-z]+\}|undefined/); await p.ok(); await p.waitForFunction(() => !document.querySelector('.hemi-dialog-overlay')); };
        return p;
    }
    async function game(opt = {}) {
        const p = await page('/main.html', opt); await p.waitForFunction(() => typeof startFromPresetOnBoot === 'function' && window.HemiScriptMods);
        await p.evaluate(() => startFromPresetOnBoot('builtin:tutorial')); await p.waitForFunction(() => !!activeSlotId && parties.length > 3);
        p.tab = async () => { await p.evaluate(() => { switchMainTab('nation'); switchSubTab('nation', 'decisions'); }); await p.locator('#contentDecisions [data-tab="mods"]').click(); };
        p.put = f => p.locator('#contentDecisions [data-file]').setInputFiles(f);
        p.ids = () => p.evaluate(() => HemiScriptMods.mods.map(m => m.id));
        return p;
    }
    const overflow = (p, sel) => p.locator(sel).evaluate(e => e.scrollWidth <= e.clientWidth + 1);

    async function importing() {
        const p = await game({ store: { hemicycleScriptMods: '[{"data":{"id":"lost' }, desktop: { modScripts: [{ source: 'local', folder: '공식 폴더', title: 'F', data: script('in.folder'), item: {} }], modProblems: PROBLEMS } });
        await p.tab(); const list = p.locator('[data-load-errors]');
        const lines = await list.innerText(); assert.match(lines, /목록이 깨져/); assert.match(lines, /나의 모드 › 스크립트\.json: 3번째 줄 14번째/);
        assert.equal(await p.evaluate(() => localStorage.getItem('hemiQuarantine:hemicycleScriptMods')), '[{"data":{"id":"lost', '깨진 목록의 원래 글을 남긴다');
        assert.deepEqual(await p.ids(), ['in.folder'], '목록이 깨져도 폴더의 모드는 쓴다');
        await p.put(file('깨진 모드.json', '{"format":"hemicycle-script@1",\n"id" 1}')); await p.says(/깨진 모드\.json: 2번째 줄 6번째/);
        await p.put(file('a.json', { format: 'hemicycle-theme@1' })); await p.says(/테마 파일/);
        await p.put(file('a.json', { ...script('x.y'), format: 'hemicycle-script@3' })); await p.says(/업데이트/);
        await p.put(file('a.json', script('in.folder'))); await p.says(/같은 id\(in\.folder\)/, /모드 폴더|공식 폴더/);
        const cp949 = Buffer.concat([Buffer.from('{"format":"hemicycle-script@1","id":"old.text","name":"'), Buffer.from([0xb0, 0xa1]), Buffer.from('"}')]);
        await p.put(file('옛글.json', cp949)); await p.box.waitFor(); assert.match(await p.box.innerText(), /UTF-8이 아닌/); await p.no(); await p.says(/UTF-8로 고른 뒤/);
        assert.deepEqual(await p.ids(), ['in.folder'], '거절한 파일은 넣지 않는다');
        await p.put(file('좋은 모드 ①.json', script('my.mod', { version: '2', events: [{ id: 'a', trigger: { event_fired: 'gone' } }, { id: 'a' }] })));
        await p.waitForFunction(() => HemiScriptMods.mods.some(m => m.id === 'my.mod'));
        const notes = await p.locator('.sm-mod[data-mod="my.mod"] [data-notes]').innerText(); assert.match(notes, /events\.1: ID가 1번째/); assert.match(notes, /없는 이벤트를 가리킵니다: gone/);
        assert.doesNotMatch(await list.innerText(), /목록이 깨져/, '새로 넣으면 안내가 사라진다');
        await p.reload(); await p.waitForFunction(() => window.HemiScriptMods); assert.deepEqual((await p.ids()).sort(), ['in.folder', 'my.mod'], '다시 열어도 남는다');
        await p.context().close();
    }
    async function disabledQueue() {
        const ev = { id: 'wait', title: '기다리는 사건', desc: '다시 켜면 보인다', trigger_only: true, options: [{ text: '확인', effects: [{ set_flag: 'seen' }] }] };
        const mod = script('q.mod', { version: '2.0', events: [ev] }), other = script('q.other', { events: [{ ...ev, id: 'two', title: '다른 모드의 사건' }] });
        const p = await game({ store: { hemicycleScriptMods: JSON.stringify([{ data: mod }, { data: other }]) } });
        const save = await p.evaluate(() => { const s = JSON.parse(JSON.stringify(getAppState())); s.scriptMods.queue = [{ mod: 'q.mod', ev: 'wait' }, { mod: 'gone.mod', ev: 'x' }, { mod: 'q.other', ev: 'two' }, null]; s.scriptMods.flags['q.mod'] = { used: true }; return s; });
        await p.evaluate(() => localStorage.setItem('hemicycleScriptModsOff', '["q.mod"]'));
        await p.evaluate(s => { HemiScriptMods.reload(); applyStateFromScratch(s); }, save);
        await p.getByText('다른 모드의 사건').first().waitFor(); // 꺼진 모드의 사건에 막히지 않는다
        const seen = await p.evaluate(() => getAppState().scriptMods.queue.map(q => q.mod)); assert.deepEqual(seen, ['q.mod', 'gone.mod', 'q.other'], '끈 모드와 없는 모드의 사건을 지우지 않는다');
        // 모드를 다시 켜고 저장한 것을 열면 이어진다
        const later = await p.evaluate(() => JSON.parse(JSON.stringify(getAppState()))); later.scriptMods.queue = later.scriptMods.queue.filter(q => q.mod !== 'q.other');
        await p.evaluate(s => { localStorage.setItem('hemicycleScriptModsOff', '[]'); HemiScriptMods.reload(); applyStateFromScratch(s); }, later);
        await p.getByText('기다리는 사건').first().waitFor();
        await p.context().close();

        // 같은 세이브를 예전 버전 · 새 세대의 모드로 열면 창으로 알린다
        for (const [version, want] of [['1.9', /예전 버전 \(2\.0 → 1\.9\)/], ['3.0', /새 세대의 버전으로 바뀜 \(2\.0 → 3\.0\)/]]) {
            const q = await game({ store: { hemicycleScriptMods: JSON.stringify([{ data: { ...mod, version } }]) } });
            later.scriptMods.queue = []; later.contentUse = { v: 1, mods: [{ id: 'q.mod', version: '2.0', name: '대기 모드' }] };
            await q.evaluate(s => applyStateFromScratch(s), later); await q.says(want, /파일로 내보내/);
            assert.equal(await q.evaluate(() => HemiScriptMods.flags('q.mod').used), true); await q.context().close();
        }
    }
    async function startWindow() {
        const ch = (id, more) => ({ id, title: id, updatedAt: 1, data: { format: 'hemicycle-challenge@1', id, title: id, start: { kind: 'preset', preset: 'builtin:tutorial' }, goals: [{ id: 'g', condition: { ruling: 'ruling' } }], failures: [], variables: {}, events: [], decisions: [], ...more } });
        const dlc = await page('/index.html', { store: { hemicycleScriptMods: JSON.stringify([{ data: script('have.mod', { version: '1.0' }) }]) } }), p = dlc;
        await p.evaluate(async list => { for (const x of list) await HemiMakerStore.put('challenge', x); }, [
            ch('needs', { gameVersion: '>=99', dependencies: [{ id: 'have.mod', version: '>=2' }, 'no.mod'], requiresContent: ['dlc.none'] }), ch('broken', { goals: 'x' }), ch('fine')]);
        const go = async id => p.evaluate(async id => { try { await HemiStoryLibrary.launch('challenge', await HemiMakerStore.get('challenge', id)); } catch (e) { HemiUI.alert(e.message); } }, id);
        go('needs').catch(() => {}); await p.box.waitFor(); const text = await p.box.innerText();
        for (const re of [/"needs"에 필요한 것/, />=99/, /no\.mod/, /have\.mod \(필요 >=2, 지금 1\.0\)/, /dlc\.none: 이 게임 버전에 없는 콘텐츠/, /그래도 시작할까요/]) assert.match(text, re);
        if (shots) await p.screenshot({ path: shots + '/start-needs.png' });
        await p.no(); await p.waitForTimeout(200); assert.match(p.url(), /index\.html/, '취소하면 시작하지 않는다');
        go('broken').catch(() => {}); await p.says(/자료가 깨져/, /goals: 목록/);
        // 세이브 파일
        const save = f => p.locator('#saveFileInput').setInputFiles(f);
        await save(file('진행.hemi', '{"parliament":')); await p.says(/진행\.hemi: 1번째 줄 15번째/); await save(file('a.hemi', { format: 'hemicycle-campaign@1' })); await p.says(/시나리오\(\.hemicmp\) 파일/);
        await save(file('a.hemi', zlib.gzipSync('{"a":1}').subarray(0, 14))); await p.says(/압축이 도중에 끊겼/); await save(file('a.hemi', 'null')); await p.says(/의회 자료가/);
        await save(file('big.hemi', zlib.gzipSync(Buffer.alloc(258 * 1024 * 1024, 32)))); await p.says(/압축을 풀면 256MB를 넘어/);
        // 언어 팩 — 쓸 수 있으면 넣고 고칠 곳을 알린다
        const lang = f => p.locator('#langPackFileInput').setInputFiles(f), pack = { format: 'hemicycle-lang@2', code: 'fr', name: 'Français', keys: { 'home.lang.imported': '{nom} ok', 'no.such.key': 'x' } };
        await lang(file('é 언어.json', { ...pack, code: 'en' })); await p.says(/"en"는 기본 언어/); await lang(file('a.json', { ...pack, format: 'hemicycle-lang@9' })); await p.says(/더 새 버전/);
        await lang(file('a.json', pack)); await p.box.waitFor(); assert.match(await p.box.innerText(), /Français[\s\S]*home\.lang\.imported[\s\S]*no\.such\.key[\s\S]*번역하지 않은/); await p.no();
        assert.ok(await p.evaluate(() => HemiLang.list().some(l => l.code === 'fr')));
        await go('fine'); await p.waitForURL(/main\.html/); await p.waitForFunction(() => window.HemiScriptMods && typeof parties !== 'undefined' && parties.length > 3);
        await p.context().close();
    }
    async function maps() {
        const p = await page('/map.html'), shape = (key, d) => ({ key, tag: 'path', attrs: { d } });
        const map = { format: 'hemicycle-districts', version: 1, meta: { name: 'm' }, district: { mapMode: 'svg', svgMap: { viewBox: '0 0 10 10', shapes: [shape('a', 'M0 0H5V5Z'), shape('선', 'M0 0L5 5')] }, seatCounts: { a: { house: 1 } }, population: { house: { a: -1 } } }, regions: { regions: { house: [] }, districtRegionMap: { house: { a: 'gone' } } } };
        const open = (f, geo) => p.evaluate(([name, text, geo]) => { openPresetFile(new File([text], name), null, geo); }, [f.name, f.buffer.toString(), geo]);
        await open(file('지도.hemimap', map)); await p.says(/지도를 열었습니다. 확인할 곳이 3건/, /구역 선의 모양에 넓이가 없/, /구역 a의 인구/, /없는 권역\(gone\)/);
        assert.equal(await p.evaluate(() => shapes.length), 2);
        await open(file('a.hemimap', { ...map, district: { ...map.district, svgMap: { shapes: [shape('a', 'M0 0H5V5Z'), shape('a', 'M0 0H5V5Z')] } } })); await p.says(/지역구 지도 파일을 열지 못했습니다/, /겹칩니다: a/);
        const poly = ring => ({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: '북쪽' }, geometry: { type: 'Polygon', coordinates: [ring] } }] });
        await open(file('a.geojson', poly([[0, 0], [5, 0], [5, 5], [0, 5]])), true); await p.says(/1번째 지역\(북쪽\)의 경계가 닫히지/);
        await open(file('a.geojson', poly([[0, 0], ['x', 0], [5, 5], [0, 0]])), true); await p.says(/좌표가 숫자 두 개가/);
        await open(file('a.geojson', { type: 'Point', coordinates: [0, 0] }), true); await p.says(/다각형이 아닌 도형/, /Point/); await open(file('a.geojson', '{'), true); await p.says(/1번째 줄 2번째/);
        assert.equal(await p.evaluate(() => shapes.length), 2, '열지 못한 파일은 지금 지도를 바꾸지 않는다');
        assert.equal(await p.evaluate(() => i18n('map.page.30')), '전체', '종류 거르기의 글은 그대로');
        await p.context().close();
    }
    // 데이터가 어긋난 세이브 — 열고, 고치지 않고, 어디인지 알린다
    async function oddSave() {
        const p = await game(), s = await p.evaluate(() => JSON.parse(JSON.stringify(getAppState()))), last = s.parliament.coalitions.length;
        s.parliament.coalitions.push({ id: 'odd', name: '끊긴 연정', members: [987654], externalSupporters: [] });
        await p.evaluate(text => loadJSONFromFile(new File([text], '어긋난 세이브.hemi')), JSON.stringify(s)); await p.says(/확인할 곳이 1건/, /coalition:odd\.members:987654/);
        assert.ok(await p.evaluate(() => getAppState().parliament.coalitions.some(c => c.id === 'odd' && c.members.includes(987654))), '값을 고치지 않는다'); assert.ok(last >= 0); await p.context().close();
    }
    async function looks() {
        const SIZES = [[1280, 720], [1366, 768], [1500, 1000], [1920, 1080], [2560, 1440]].map(([width, height]) => ({ width, height }));
        const fits = async (p, sel, what) => { for (const size of SIZES) { await p.setViewportSize(size); await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); assert.ok(await overflow(p, sel), `${what} ${size.width} 넘침`); } };
        await Promise.all(LOOKS.map(async ([lang, theme]) => {
            const themes = [{ source: 'local', folder: 'bad theme', theme: { format: 'hemicycle-theme@1', id: 'sea', name: 'Sea', base: 'blue' } }, { source: 'local', folder: 'css', theme: { format: 'hemicycle-theme@1', id: 'ok', name: 'Ok', base: 'dark', colors: { '--m-bg': '\\75rl(x)' }, css: 'body{background:\\75\\72\\6c("http://x/")} a{background-image:image-set("http://x/a.png" 1x)} @font-face{src:url(http://x/f' } }];
            const s = await page('/settings.html#mods', { lang, theme, size: lang === 'en' ? { width: 1280, height: 720 } : { width: 1920, height: 1080 }, desktop: { modProblems: PROBLEMS, modThemes: themes, modLanguagePacks: [{ source: 'local', folder: 'lang', pack: { format: 'hemicycle-lang@2', code: '??', name: 'x', keys: { a: 'b' } } }] } });
            const box = s.locator('#modProblems'); await box.locator('.compat-problem').nth(6).waitFor(); const text = await box.innerText();
            for (const re of lang === 'kr' ? [/나의 모드 › 스크립트\.json: 3번째 줄 14번째/, /창작마당 123456 › w › font\.ttf/, /안쪽 폴더 "inner"/, /bad theme: 바탕 테마/, /css: 바깥 파일/, /lang: 언어 코드/] : [/스크립트\.json: .*line 3/i, /123456 › w › font\.ttf: Not a font/, /inner folder "inner"/, /bad theme: Cannot read the base/, /css: CSS that loads/, /lang: Cannot read the language code/]) assert.match(text, re);
            assert.doesNotMatch(text, /compat\.|maker\.|undefined|\{[a-z]+\}/); await fits(s, '#setPanel', lang + theme);
            const seen = await box.locator('.compat-problem').first().evaluate(e => { // 글자와 바탕의 대비
                const rgb = c => { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data]; }, lum = c => { const [r, g, b] = c.map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
                let bg = e; while (bg && rgb(getComputedStyle(bg).backgroundColor)[3] < 250) bg = bg.parentElement; const a = lum(rgb(getComputedStyle(e).color)), b = lum(bg ? rgb(getComputedStyle(bg).backgroundColor) : theme === 'light' ? [255, 255, 255] : [0, 0, 0]); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); });
            assert.ok(seen >= 4, `${lang} ${theme} 대비 ${seen.toFixed(1)}`);
            // 걸러 낸 css에는 바깥 주소를 부르는 함수가 남지 않는다
            await s.evaluate(() => setThemeMod('ok')); assert.doesNotMatch(await s.evaluate(() => document.getElementById('hemiModThemeStyle').textContent), /(?<!-)\b(url|image-set|src)\s*\(|\\75/i); await s.evaluate(m => setThemeMode(m), theme);
            if (shots) { await box.scrollIntoViewIfNeeded(); await s.screenshot({ path: `${shots}/settings-${lang}-${theme}.png` }); }
            await s.context().close();
            const g = await game({ lang, theme, store: { hemicycleScriptMods: JSON.stringify([{ data: script('odd.mod', { name: 'Odd', requiresContent: ['dlc.none'], events: [{ id: 'a', chance: 999, check: 'soon' }] }) }]) }, desktop: { modScripts: [], modProblems: PROBLEMS } });
            await g.tab(); const all = await g.locator('#contentDecisions').innerText(); assert.doesNotMatch(all, /compat\.|dlc\.reason|undefined|\{[a-z]+\}/);
            for (const re of lang === 'kr' ? [/dlc\.none: 이 게임 버전에 없는 콘텐츠/, /events\.0\.chance: 숫자/, /저절로 일어나지/] : [/dlc\.none/, /events\.0\.chance: Not a number/, /never fires/]) assert.match(all, re);
            await fits(g, '#contentDecisions .sm-wrap', lang + theme); if (shots) await g.screenshot({ path: `${shots}/game-${lang}-${theme}.png` });
            await g.context().close();
        }));
    }
    try {
        const only = process.env.ONLY, jobs = { importing, disabledQueue, startWindow, maps, oddSave };
        await Promise.all(Object.entries(jobs).filter(([k]) => !only || only === k).map(([k, f]) => f().catch(e => { e.message = k + ': ' + e.message; throw e; })));
        if (!only || only === 'looks') await looks();
        assert.deepEqual(errors, []);
        console.log('PASS: skipped files, imports, damaged list, retained events, version changes, start window needs, save/language/map reasons, 6 language/theme views');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
