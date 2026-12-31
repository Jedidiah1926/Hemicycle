// 앱 껍데기(electron/)의 계산과 판정 — 창 상태 파일, 화면 크기 맞춤, 이동 · 권한 · 인터넷 제한, 닫기 전 저장 확인, 앱 창 글자
//   node --test tests/electron-shell.test.cjs
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { pathToFileURL } = require('node:url');
const W = require('../electron/window-state'), S = require('../electron/security'), T = require('../electron/texts'), L = require('../electron/leave');
const root = path.join(__dirname, '..'), url = f => pathToFileURL(path.join(root, f)).href;

test('창 상태 파일이 깨져도 직전 상태(세이브 폴더 위치)를 되찾는다', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hemi-window-')), f = path.join(dir, 'window-state.json');
    try {
        assert.deepEqual(W.readState(f), {});
        assert.equal(W.writeState(f, { saveDir: 'D:/saves', width: 1 }), true); W.writeState(f, { saveDir: 'D:/saves', width: 2 });
        assert.equal(W.readState(f).width, 2); assert.deepEqual(fs.readdirSync(dir).sort(), ['window-state.json', 'window-state.json.bak']);
        for (const broken of ['', '{"saveDir":"D:/sa', 'null', '[]']) { fs.writeFileSync(f, broken); assert.deepEqual(W.readState(f), { saveDir: 'D:/saves', width: 1 }, broken); }
        // 깨진 파일로 .bak을 덮지 않는다
        W.writeState(f, { width: 3 }); assert.equal(W.readState(f).width, 3); assert.equal(JSON.parse(fs.readFileSync(f + '.bak', 'utf8')).saveDir, 'D:/saves');
        assert.equal(W.writeState(path.join(dir, '없음', 'x.json'), {}), false);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('창은 화면보다 크지 않고, 들어가는 창은 건드리지 않는다', () => {
    const min = { width: 960, height: 640 }, want = { width: 1280, height: 820 };
    const fit = (w, area) => W.fitWindow(w, { x: 0, y: 0, ...area }, min);
    assert.deepEqual(fit(want, { width: 1920, height: 1040 }), { ...want, minWidth: 960, minHeight: 640 });
    assert.deepEqual(fit(want, { width: 1366, height: 728 }), { width: 1280, height: 728, minWidth: 960, minHeight: 640 }); // 1366×768
    assert.deepEqual(fit(want, { width: 960, height: 500 }), { width: 960, height: 500, minWidth: 960, minHeight: 500 }); // 1920×1080 · 200%
    assert.deepEqual(fit({ width: 100, height: 100 }, { width: 1920, height: 1040 }), { ...min, minWidth: 960, minHeight: 640 });
    const edge = fit({ ...want, x: -200, y: 5 }, { width: 1920, height: 1040 }); assert.deepEqual([edge.x, edge.y], [-200, 5]);
    const pulled = W.fitWindow({ width: 3000, height: 820, x: 2500, y: 10 }, { x: 1920, y: 0, width: 1366, height: 728 }, min); assert.deepEqual([pulled.x, pulled.y, pulled.width, pulled.height], [1920, 0, 1366, 728]);
});
test('앱 화면만 앱 기능과 권한을 쓴다', () => {
    for (const f of ['index.html', 'main.html?live=1', 'roadmap.html#updates']) assert.equal(S.isAppPage(url('') + '/' + f), true, f);
    for (const u of ['https://example.com/index.html', url('js/main.js'), url('docs/x.html'), 'file:///tmp/index.html', url('../index.html'), 'file://server/share/index.html', 'about:blank', 'data:text/html,x', '', null]) assert.equal(S.isAppPage(u), false, String(u));
    assert.equal(S.isExternal('https://youtu.be/x'), true);
    for (const u of ['file:///C:/x.exe', 'javascript:alert(1)', 'ms-settings:', 'steam://run/1', 'x']) assert.equal(S.isExternal(u), false, u);
    assert.equal(S.allowsPermission('local-fonts', url('settings.html')), true); assert.equal(S.allowsPermission('fullscreen', 'https://example.com/'), false);
    for (const p of ['geolocation', 'media', 'notifications', 'clipboard-read', 'openExternal']) assert.equal(S.allowsPermission(p, url('index.html')), false, p);
    assert.deepEqual(['image', 'script', 'xhr', 'subFrame', 'mainFrame', 'webSocket', 'other'].filter(S.allowsRequest), ['image']);
});
test('닫기 전 확인 — 저장 · 버리기 · 취소 · 저장 실패 · 멈춘 화면', async () => {
    const run = async (checks, answer, save = true, auto = false) => {
        const log = [], contents = { isDestroyed: () => false, isCrashed: () => false, executeJavaScript: async code => { if (code === L.SAVES_ITSELF) return auto; log.push(code === L.CHECK ? 'check' : 'save'); const v = code === L.CHECK ? checks.shift() : save; return v === 'hang' ? new Promise(() => {}) : v; } };
        const ok = await L.leave(contents, { ask: async () => { log.push('ask'); return answer; }, failed: async () => { log.push('failed'); }, timeout: 30 });
        return [ok, log.join()];
    };
    assert.deepEqual(await run([false]), [true, 'check']);
    assert.deepEqual(await run([true, false], 'save'), [true, 'check,ask,save,check']);
    assert.deepEqual(await run([true], 'discard'), [true, 'check,ask']);
    assert.deepEqual(await run([true], 'cancel'), [false, 'check,ask']);
    assert.deepEqual(await run([true], 'save', false), [false, 'check,ask,save,failed']);
    assert.deepEqual(await run([true, true], 'save'), [false, 'check,ask,save,check,failed']);
    assert.deepEqual(await run(['hang']), [true, 'check']);
    // 스스로 저장하는 화면(맵 메이커)은 저장이 끝나면 묻지 않는다
    assert.deepEqual(await run([true, false], 'cancel', true, true), [true, 'check,save,check']);
    assert.deepEqual(await run([true, true], 'cancel', true, true), [false, 'check,save,check,ask']);
});
test('앱 창 글자는 언어 팩에서 온다', () => {
    assert.deepEqual([T.codeOf('kr'), T.codeOf('en', 'ko-KR'), T.codeOf('fr'), T.codeOf(undefined, 'ko-KR'), T.codeOf(undefined, 'de')], ['kr', 'en', 'en', 'kr', 'en']);
    assert.equal(T.i18n('kr', 'desktop.update.version', { from: '1.0.0', to: '1.0.1' }), '지금 버전 1.0.0 → 새 버전 1.0.1');
    const src = fs.readdirSync(path.join(root, 'electron')).filter(f => f.endsWith('.js')).map(f => fs.readFileSync(path.join(root, 'electron', f), 'utf8')).join('\n');
    const keys = [...src.matchAll(/\bt\('(desktop\.[\w.]*\w)'/g)].map(m => m[1]).concat(src.match(/const GATE_TEXTS = \[(.*?)\]/)[1].match(/\w+/g).map(k => 'desktop.update.' + k));
    assert.ok(keys.length > 15);
    for (const code of ['kr', 'en']) for (const k of keys) { const v = T.i18n(code, k); assert.notEqual(v, k, code + ' ' + k); if (code === 'en') assert.doesNotMatch(v, /[가-힣]/, k); }
});
