// 사용자 제작 콘텐츠 파일 — 불러오기 · 내보내기 왕복, 틀린 곳 알리기, 잃어버림 막기
//   python3 -m http.server 8000 & STUDIO_TEST_URL=http://127.0.0.1:8000 node tests/content-compat.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict'), fs = require('node:fs'), zlib = require('node:zlib');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
const file = (name, v) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)) });
const unpack = f => { const b = fs.readFileSync(f); return (b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b).toString('utf8'); };
const plain = x => JSON.parse(JSON.stringify(x));
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    try {
        const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 }, acceptDownloads: true }), p = await ctx.newPage(), errors = [], asked = [];
        p.setDefaultTimeout(20000); p.on('pageerror', e => errors.push(e.message)); await ctx.route('https://fonts.g*/**', r => r.abort());
        p.on('dialog', d => { asked.push(d.type()); d.accept(); });
        const msg = p.locator('.hemi-dialog-msg').last(), ok = () => p.locator('.hemi-dialog-btn:not(.cancel)').last().click(), cancel = () => p.locator('.hemi-dialog-btn.cancel').last().click();
        const says = async re => { await msg.waitFor(); assert.match(await msg.innerText(), re); await ok(); await p.waitForFunction(() => !document.querySelector('.hemi-dialog-overlay')); };
        const down = async go => { const [d] = await Promise.all([p.waitForEvent('download'), go()]); return unpack(await d.path()); };
        const put = (sel, f) => p.locator(sel).setInputFiles(f);

        // ---- 시나리오 ----
        await p.goto(base + '/scenario.html?new=1'); await p.waitForSelector('[data-starter]');
        await p.locator('[data-starter]').click(); await p.waitForSelector('[data-node="opening"]');
        const good = plain(await p.evaluate(() => HemiCampaignEditor.data)), goodId = good.id;
        await put('#cpFile', file('a.hemicmp', '{\n "format": "hemicycle-campaign@1",\n "id" "x"\n}')); await says(/3번째 줄 7번째/);
        await put('#cpFile', file('a.hemicmp', { ...good, format: 'hemicycle-campaign@7' })); await says(/더 새 버전/);
        await put('#cpFile', file('a.hemichl', { format: 'hemicycle-challenge@1', id: 'x' })); await says(/챌린지\(\.hemichl\) 파일/);
        await put('#cpFile', file('a.hemicmp', { ...good, crises: [{ id: 'c', title: '깨진 격변', events: [null] }] })); await says(/crises\.0\.events\.0/);
        assert.deepEqual(plain(await p.evaluate(() => HemiCampaignEditor.data)), good, '거절한 파일은 지금 것을 바꾸지 않는다');
        // 참조 오류가 있는 파일은 열어서 고칠 수 있다 — 모르는 칸도 그대로
        const flawed = plain(good); Object.assign(flawed, { id: 'flawed', future: { a: [1] }, title: '고칠 시나리오' });
        flawed.focus[1].prereq = ['gone']; flawed.focus[1].custom = { deep: true }; flawed.events[0].extra = 'kept';
        for (let i = 0; i < 20; i++) flawed.events.push({ id: 'bulk_' + i, title: '사건 ' + i, trigger_only: true, options: [{ text: '확인', effects: [] }] });
        flawed.events[18].options[0].effects = [{ fire_event: 'nowhere' }];
        await put('#cpFile', file('b.hemicmp', flawed)); await says(/오류가 2건/);
        assert.equal(await p.locator('.cpe-issue-error').count(), 2);
        await p.locator('.cpe-issue-error').filter({ hasText: 'nowhere' }).click();
        assert.equal(await p.locator('.cpe-issue-target').count(), 1); assert.equal(await p.locator('[data-script-field="events.18.title"]').count(), 1);
        console.log('통과: 시나리오 — 깨진 줄 · 새 형식 · 다른 종류 · 구조 오류 안내, 오류가 든 파일 열기, 오류 자리로 이동');
        // 내보내기는 알리고 묻되 막지 않는다. 왕복해도 모르는 칸이 남는다
        await p.locator('#cpExport').click(); await msg.waitFor(); assert.match(await msg.innerText(), /오류가 2건/); await cancel();
        const text = await down(async () => { await p.locator('#cpExport').click(); await msg.waitFor(); await ok(); });
        assert.deepEqual(JSON.parse(text), flawed);
        await p.locator('#cpPlay').click(); await says(/먼저 고쳐/);
        // 많은 이벤트에서 찾기
        await p.locator('[data-script-search]').fill('bulk_19'); await p.locator('[data-script-found] button').click();
        assert.equal(await p.locator('[data-script-field="events.20.title"]').inputValue(), '사건 19');
        // 오류가 남은 채로도 JSON 전체를 고쳐 적용할 수 있다
        await p.locator('[data-tab="adv"]').click(); await p.locator('#cpStudioBar [data-mode="json"]').click();
        const whole = p.locator('[data-wholejson]'), now = await whole.inputValue();
        await whole.fill(now.slice(0, -2)); assert.match(await p.locator('[data-wholeerr]').innerText(), /번째 줄/);
        await whole.fill(now.replace('"gone"', '"opening"')); await p.locator('[data-whole-apply]').click();
        assert.deepEqual(await p.evaluate(() => HemiCampaignEditor.data.focus[1].prereq), ['opening']);
        await p.locator('#cpValidate').click(); assert.equal(await p.locator('.cpe-issue-error').count(), 1);
        console.log('통과: 시나리오 — 내보내기 확인 · 왕복 · 이벤트 찾기 · 하나씩 고치기');
        // 적용하지 않은 JSON · 저장 실패가 있으면 닫기 전에 묻는다. 없으면 묻지 않는다
        await p.waitForFunction(() => document.getElementById('cpSaveStatus').textContent.includes('자동 저장됨'));
        asked.length = 0; await p.reload(); await p.waitForSelector('[data-tab="adv"]'); assert.deepEqual(asked, []);
        await p.locator('[data-tab="adv"]').click(); await p.locator('[data-wholejson]').fill('{'); await p.reload(); await p.waitForSelector('[data-tab="adv"]'); assert.deepEqual(asked, ['beforeunload']);
        await p.evaluate(() => { HemiMakerStore.put = async () => { throw Error('가득 참'); }; HemiCampaignEditor.data.title = '못 저장한 제목'; });
        await p.locator('#cpNew').click(); await msg.waitFor(); assert.match(await msg.innerText(), /저장하지 못한/); await cancel();
        assert.equal(await p.evaluate(() => HemiCampaignEditor.data.title), '못 저장한 제목');
        asked.length = 0; await p.reload(); await p.waitForSelector('[data-tab="adv"]'); assert.deepEqual(asked, ['beforeunload']);
        console.log('통과: 시나리오 — 저장하지 않은 변경 경고');

        // ---- 챌린지 ----
        await p.goto(base + '/challenge.html?new=1'); await p.waitForSelector('#scnPreset');
        const chl = { format: 'hemicycle-scenario@1', id: 'old', title: '예전 챌린지', start: { kind: 'preset', preset: 'builtin:tutorial', memo: 1 }, deadline: '1990/1', goals: [{ id: 'g', text: '목표', condition: { ruling: '가' }, note: 'n' }, { id: 'g', text: '둘째', condition: { event_fired: 'gone' } }], failures: [], events: [{ id: 'e', title: '사건', options: [], more: true }, { id: 'e', title: '사건2' }], decisions: [], variables: { x: 1 }, future: 1 };
        await put('#scnFile', file('a.hemichl', { ...chl, goals: {} })); await says(/goals: 목록/);
        await put('#scnFile', file('a.hemichl', chl)); await says(/오류가 4건/);
        const paths = await p.locator('.cpe-issue-error').evaluateAll(b => b.map(x => x.dataset.issue));
        assert.deepEqual(paths.sort(), ['deadline', 'events.1.id', 'goals.1', 'goals.1.condition.event_fired']);
        await p.locator('[data-issue="deadline"]').click(); assert.equal(await p.evaluate(() => document.activeElement.dataset.f), 'deadline');
        await p.locator('[data-issue="goals.1"]').click(); assert.equal(await p.locator('.scn-cond[data-list="goals"][data-i="1"].cpe-issue-target').count(), 1);
        await p.locator('[data-issue="events.1.id"]').click(); assert.equal(await p.evaluate(() => document.activeElement.dataset.json), 'events');
        const out = JSON.parse(await down(async () => { await p.locator('#scnExport').click(); await msg.waitFor(); await ok(); }));
        assert.equal(out.format, 'hemicycle-challenge@1'); assert.equal(out.future, 1); assert.equal(out.start.memo, 1); assert.deepEqual(out.events, chl.events); assert.equal(out.goals[0].note, 'n'); assert.deepEqual(out.goals.map(g => g.condition), chl.goals.map(g => g.condition));
        // 아직 읽지 못하는 JSON은 화면을 다시 그려도 남고, 점검에 나오고, 닫기 전에 묻는다
        await p.locator('[data-json="events"]').fill('[{"id": "e",}]'); await p.locator('[data-add="goals"]').click();
        assert.equal(await p.locator('[data-json="events"]').inputValue(), '[{"id": "e",}]'); assert.match(await p.locator('[data-err="events"]').innerText(), /1번째 줄 13번째/);
        await p.locator('#scnCheck').click(); assert.equal(await p.locator('[data-issue="events"]').count(), 1);
        await p.waitForTimeout(900); asked.length = 0; await p.reload(); await p.waitForSelector('#scnPreset'); assert.deepEqual(asked, ['beforeunload']);
        await p.waitForTimeout(500); asked.length = 0; await p.reload(); await p.waitForSelector('#scnPreset'); assert.deepEqual(asked, []);
        console.log('통과: 챌린지 — 예전 형식 · 점검과 이동 · 왕복 · 쓰던 JSON 지키기');

        // ---- 새 메이커 — 같은 파일을 같은 규칙으로 ----
        await p.goto(base + '/studio.html?new=1'); await p.waitForFunction(() => window.HemiStudio); await p.evaluate(() => localStorage.setItem('hemiStudioLive', '0'));
        await put('#stFile', file('a.hemicmp', '{"format":')); await says(/1번째 줄 11번째/);
        await put('#stFile', file('b.hemicmp', { ...flawed, focus: [null] })); await says(/focus\.0/);
        await put('#stFile', file('b.hemicmp', { ...flawed, id: 'flawed2' })); await says(/오류가 2건/);
        assert.deepEqual(await p.evaluate(() => [HemiStudio.data.future, HemiStudio.data.focus[1].custom]), [{ a: [1] }, { deep: true }]);
        await put('#stFile', file('a.hemichl', { ...chl, id: 'old2' })); await says(/오류가 4건/);
        console.log('통과: 새 메이커 — 같은 검사');

        // ---- 제작물 목록 정렬 ----
        await p.goto(base + '/maker.html'); await p.waitForSelector('.maker-project');
        const names = () => p.locator('.maker-project h2').allInnerTexts();
        await p.locator('#makerSort').selectOption('name'); const sorted = await names(); assert.deepEqual(sorted, [...sorted].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))); assert.ok(sorted.length >= 3);
        await p.reload(); await p.waitForSelector('.maker-project'); assert.equal(await p.locator('#makerSort').inputValue(), 'name'); assert.deepEqual(await names(), sorted);
        console.log('통과: 제작물 정렬');

        // ---- 맵 메이커 ----
        const map = { format: 'hemicycle-districts', version: 1, meta: { name: '섬', license: 'CC0' }, future: { a: 1 }, district: { mapMode: 'svg', custom: 'c', names: { house: { a: '가>나', b: 'A & "B"' } }, seatCounts: { a: { house: 2 }, b: { house: 1 } }, svgMap: { viewBox: '0 0 100 50', layer: 3, shapes: [{ key: 'a', tag: 'ns0:path', terrain: 'hill', attrs: { d: 'M0 0H40V40H0ZM10 10H20V20H10Z', 'fill-rule': 'evenodd', onclick: 'window.hacked=1' } }, { key: 'b', tag: 'rect', attrs: { x: '50', y: '0', width: '40', height: '40' } }] } }, regions: { note: 'r', regions: { house: [], senate: [], third: [] }, districtRegionMap: {} } };
        await p.goto(base + '/map.html?new=1'); await p.waitForFunction(() => window.HemiMapProjects);
        await put('#fileInput', file('x.hemimap', { ...map, district: { ...map.district, svgMap: { viewBox: '0 0 9 9', shapes: [map.district.svgMap.shapes[1], map.district.svgMap.shapes[1]] } } })); await says(/겹칩니다: b/);
        await put('#fileInput', file('x.hemimap', map)); await p.waitForFunction(() => document.querySelectorAll('#elementsList .item').length === 2);
        await p.locator('#btnExportMenu').click();
        const back = JSON.parse(await down(() => p.locator('#btnExportPreset').click()));
        assert.deepEqual([back.future, back.meta.license, back.district.custom, back.district.svgMap.layer, back.regions.note, back.district.svgMap.shapes[0].terrain], [{ a: 1 }, 'CC0', 'c', 3, 'r', 'hill']);
        assert.deepEqual(back.district.names.house, map.district.names.house); assert.equal(back.district.svgMap.shapes[0].tag, 'path');
        if (await p.locator('#exportPop').isHidden()) await p.locator('#btnExportMenu').click();
        const jsx = await down(() => p.locator('#btnExportAll').click());
        await put('#fileInput', file('x.jsx', jsx)); await p.waitForFunction(() => document.querySelectorAll('#elementsList .item').length === 2);
        assert.deepEqual(await p.evaluate(() => shapes.map(s => [s.rawName, s.el.getAttribute('fill-rule')])), [['가>나', 'evenodd'], ['A & "B"', null]]);
        console.log('통과: 맵 메이커 — .hemimap 모르는 칸 · .jsx 왕복 · 겹친 키 안내');

        // ---- 게임 ----
        await p.goto(base + '/index.html'); await p.evaluate(() => { sessionStorage.setItem('hemiBootPresetId', 'builtin:tutorial'); sessionStorage.setItem('hemiBootNewSaveName', '지도 시험'); });
        await p.goto(base + '/main.html'); await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && activeSlotId && !document.getElementById('hemiLoad'), null, { timeout: 60000 });
        const game = await p.evaluate(([m, j]) => {
            const same = getAppState().election.district, bad = JSON.parse(JSON.stringify(m)); bad.district.svgMap.shapes[1].key = 'a';
            const refused = applyDistrictPreset(bad) === false && JSON.stringify(getAppState().election.district) === JSON.stringify(same);
            const done = applyDistrictPreset(m); const node = districtShapeNode(simState.districtSvgMap.shapes[0]);
            return { refused, done, tag: node.localName, on: node.hasAttribute('onclick'), rule: node.getAttribute('fill-rule'), live: document.querySelectorAll('svg [onclick*="hacked"]').length, jsx: parseDistrictJsx(j).shapes.map(s => [s.key, s.attrs['fill-rule'] || null]) };
        }, [map, jsx]);
        assert.deepEqual(game, { refused: true, done: true, tag: 'path', on: false, rule: 'evenodd', live: 0, jsx: [['가>나', 'evenodd'], ['A & "B"', null]] });
        console.log('통과: 게임 — 겹친 키 거절과 원상 유지 · 이벤트 속성 차단 · .jsx 읽기');
        assert.deepEqual(errors, []);
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
