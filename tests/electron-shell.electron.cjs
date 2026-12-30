// 실제 앱에서: 닫기 · 표시 방식 전환 · 새로고침이 저장하지 않은 변경을 잃지 않는지, 앱이 하나만 켜지는지, 창이 앱 화면을 벗어나지 않는지,
// 인터넷 없이 시작 · 새 게임 · 저장 · 다시 열기가 되는지
//   xvfb-run -a node tests/electron-shell.electron.cjs   (또는 node tools/run-tests.cjs electron-shell.electron.cjs)
const { _electron } = require('playwright'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs'), os = require('os'), { spawnSync } = require('child_process');
const root = path.join(__dirname, '..'), bin = process.env.HEMI_APP || require('electron'), args = [...(process.env.HEMI_APP ? [] : [root]), '--no-sandbox', '--disable-gpu'];
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hemi-shell-')), errors = [];
// 설치판(HEMI_APP)은 HEMICYCLE_DATA_DIR을 무시하므로 HOME도 함께 옮긴다. 프록시를 닫힌 포트로 돌려 인터넷을 끊는다
const envOf = name => ({ ...process.env, HOME: path.join(home, name), XDG_CONFIG_HOME: path.join(home, name, '.config'), HEMICYCLE_DATA_DIR: path.join(home, name, 'data') });
const launch = async (name, offline = true) => {
    fs.mkdirSync(path.join(home, name), { recursive: true });
    const app = await _electron.launch({ executablePath: bin, args: args.concat(offline ? ['--proxy-server=127.0.0.1:9'] : []), env: envOf(name) });
    const p = await app.firstWindow(); watch(p); await p.waitForLoadState();
    // 확인 창은 뜨지 않게 하고, 무엇을 물었는지 적어 둔 뒤 정해 둔 답을 준다
    await app.evaluate(({ dialog, shell }) => {
        globalThis.__asked = []; globalThis.__answer = 0; globalThis.__opened = [];
        const say = (...a) => { const o = a.pop(); globalThis.__asked.push([o.message, o.buttons.length]); return globalThis.__answer; };
        dialog.showMessageBox = async (...a) => ({ response: say(...a) }); dialog.showMessageBoxSync = say; shell.openExternal = async u => { globalThis.__opened.push(u); };
    });
    return { app, p };
};
const watch = p => { p.on('pageerror', e => errors.push(e.message)); p.on('dialog', () => { /* 떠나기 확인은 앱이 직접 묻는다 — Playwright가 답하지 않게 */ }); };
const ready = p => p.waitForFunction(() => typeof activeSlotId !== 'undefined' && activeSlotId && !document.getElementById('hemiLoad'), null, { timeout: 60000 });
const newGame = async p => {
    await p.evaluate(() => { sessionStorage.setItem('hemiBootPresetId', 'builtin:germany'); sessionStorage.setItem('hemiBootNewSaveName', '시험'); location.href = 'main.html'; });
    await p.waitForURL(/main\.html/); await ready(p); await p.waitForTimeout(800);
};
const edit = (p, v) => p.evaluate(v => { const i = document.getElementById('nationNameInput'); i.dispatchEvent(new FocusEvent('focusin', { bubbles: true })); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }, v);
const saveOf = async p => path.join(await p.evaluate(() => hemicycleDesktop.saves.dir()), '시험', 'save.json');
const has = (f, v) => fs.readFileSync(f, 'utf8').includes(v);
const manual = p => p.evaluate(() => { localState.autosaveEnabled = false; });
const dirty = p => p.waitForFunction(() => localState.saveDirty, null, { timeout: 15000 });
const asked = app => app.evaluate(() => globalThis.__asked.splice(0));
const answer = (app, n) => app.evaluate((e, n) => { globalThis.__answer = n; }, n);
const closeWin = app => app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close(); }).catch(() => {});
const gone = app => app.waitForEvent('close', { timeout: 20000 });

const jobs = {
    async '자동 저장 — 고치자마자 닫아도 남는다'() {
        const { app, p } = await launch('auto'); await newGame(p); const f = await saveOf(p);
        await edit(p, '닫기 직전'); const end = gone(app); await closeWin(app); await end; assert.ok(has(f, '닫기 직전'));
        // 인터넷이 끊긴 채 다시 켜서 이어 하기 — 저장한 내용 그대로
        const b = await launch('auto'); await b.p.evaluate(() => { sessionStorage.setItem('hemiBootLoadSlotId', loadSaveSlotsForMenu()[0].id); location.href = 'main.html'; });
        await b.p.waitForURL(/main\.html/); await ready(b.p); assert.equal(await b.p.evaluate(() => document.getElementById('nationNameInput').value), '닫기 직전');
        // 테두리 없는 전체 화면으로 바꾸면 창을 새로 만든다 — 방금 고친 것도 새 창에 보인다
        await edit(b.p, '전환 직전'); const w = b.app.waitForEvent('window'); b.p.evaluate(() => hemicycleDesktop.setDisplayMode('borderless')).catch(() => {});
        const q = await w; watch(q); await q.waitForURL(/main\.html/); await ready(q); assert.equal(await q.evaluate(() => document.getElementById('nationNameInput').value), '전환 직전'); assert.ok(has(f, '전환 직전'));
        // Windows가 꺼질 때 (알림만 흉내 낸다)
        await edit(q, '끄기 직전'); await b.app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].emit('query-session-end', {}); }); for (let i = 0; i < 50 && !has(f, '끄기 직전'); i++) await q.waitForTimeout(100); assert.ok(has(f, '끄기 직전'));
        assert.deepEqual(await asked(b.app), []); const end2 = gone(b.app); await closeWin(b.app); await end2;
    },
    async '자동 저장 끔 — 묻고, 답한 대로 한다'() {
        const { app, p } = await launch('manual'); await newGame(p); await manual(p); const f = await saveOf(p); await edit(p, '저장 안 함'); await dirty(p);
        // 취소: 창이 남고 저장하지 않는다
        await answer(app, 2); await closeWin(app); await p.waitForTimeout(1500); assert.equal(p.isClosed(), false); assert.deepEqual((await asked(app)).map(x => x[1]), [3]); assert.ok(!has(f, '저장 안 함'));
        // 다른 화면으로 — 머무르기, 그다음 나가기
        await answer(app, 0); await p.evaluate(() => { location.href = 'index.html'; }); await p.waitForTimeout(1000); assert.match(p.url(), /main\.html/); assert.deepEqual((await asked(app)).map(x => x[1]), [2]);
        // 표시 방식 전환 취소 — 그대로 창 모드
        await answer(app, 2); assert.equal(await p.evaluate(() => hemicycleDesktop.setDisplayMode('borderless')), 'windowed'); assert.equal((await asked(app)).length, 1); assert.equal(await p.evaluate(() => hemicycleDesktop.getDisplayMode()), 'windowed');
        // 저장에 실패하면 닫지 않는다
        await answer(app, 0); await p.evaluate(() => { window.__save = saveActiveNow; window.saveActiveNow = () => false; }); await closeWin(app); await p.waitForTimeout(1500); assert.equal(p.isClosed(), false); assert.deepEqual((await asked(app)).map(x => x[1]), [3, 1]);
        await p.evaluate(() => { window.saveActiveNow = window.__save; });
        // 저장하고 닫기
        const end = gone(app); await closeWin(app); await end; assert.ok(has(f, '저장 안 함'));
    },
    async '자동 저장 끔 — 저장하지 않고 닫기 · 나가기'() {
        const { app, p } = await launch('discard'); await newGame(p); await manual(p); const f = await saveOf(p); await edit(p, '버릴 것'); await dirty(p);
        await answer(app, 1); await p.evaluate(() => { location.href = 'index.html'; }); await p.waitForURL(/index\.html/); await p.waitForLoadState(); assert.ok(!has(f, '버릴 것')); await asked(app);
        const end = gone(app); await closeWin(app); await end; assert.ok(!has(f, '버릴 것'));
    },
    async '앱 하나 · 바깥으로 나가지 않음 · 권한'() {
        const { app, p } = await launch('guard');
        if (!process.env.HEMI_APP) {
            const main = await app.evaluate(({ app }) => app.getPath('userData')); assert.equal(main, envOf('guard').HEMICYCLE_DATA_DIR);
        }
        await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].minimize());
        const second = spawnSync(bin, args, { env: envOf('guard'), timeout: 20000, encoding: 'utf8' }); assert.equal(second.status, 0, second.stderr); assert.equal(app.windows().length, 1);
        await p.waitForTimeout(500); assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMinimized()), false);
        const here = p.url(), outside = path.join(home, 'outside.html'); fs.writeFileSync(outside, '<title>밖</title>');
        for (const u of [require('url').pathToFileURL(outside).href, 'https://example.com/']) { await p.evaluate(u => { location.href = u; }, u); await p.waitForTimeout(400); assert.equal(p.url(), here, u); }
        await p.evaluate(() => { window.open('https://example.com/a'); window.open('file:///etc/passwd'); }); await p.waitForTimeout(300);
        assert.deepEqual(await app.evaluate(() => globalThis.__opened), ['https://example.com/', 'https://example.com/a']); assert.equal(app.windows().length, 1);
        assert.deepEqual(await p.evaluate(async () => [Notification.permission === 'granted' || await Notification.requestPermission(), (await navigator.permissions.query({ name: 'geolocation' })).state, (await navigator.permissions.query({ name: 'local-fonts' })).state, typeof require, typeof process]), ['denied', 'denied', 'granted', 'undefined', 'undefined']);
        const size = await app.evaluate(({ BrowserWindow, screen }) => [BrowserWindow.getAllWindows()[0].getBounds(), screen.getPrimaryDisplay().workArea]); assert.ok(size[0].width <= size[1].width && size[0].height <= size[1].height, JSON.stringify(size));
        const end = gone(app); await closeWin(app); await end;
    },
    async '화면마다 인터넷 없이 열리고 바깥에 요청하지 않는다'() {
        const { app, p } = await launch('offline');
        await app.evaluate(({ session }) => { globalThis.__net = []; session.defaultSession.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, (d, done) => { if (/^(https?|wss?):/.test(d.url)) globalThis.__net.push(d.url); done({}); }); });
        const failed = []; p.on('requestfailed', r => { if (r.url().startsWith('file:') && !/ERR_ABORTED/.test(r.failure().errorText)) failed.push(r.url()); });
        for (const page of fs.readdirSync(root).filter(f => f.endsWith('.html'))) {
            await p.evaluate(u => { location.href = u; }, page); await p.waitForURL(u => u.href.includes(page)); await p.waitForLoadState('load'); await p.waitForTimeout(400);
            await p.evaluate(() => document.fonts.ready.then(() => [...document.fonts].filter(f => f.status === 'error').map(f => f.family))).then(bad => assert.deepEqual(bad, [], page));
        }
        assert.deepEqual(failed, []); assert.deepEqual(await app.evaluate(() => globalThis.__net), []);
        const end = gone(app); await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].destroy()).catch(() => {}); await end;
    },
};
(async () => {
    const bad = [], only = process.env.ONLY;
    try { for (const [name, job] of Object.entries(jobs)) { if (only && !name.includes(only)) continue; const at = Date.now(); try { await job(); console.log('통과', name, Date.now() - at + 'ms'); } catch (e) { bad.push(name); console.error('실패', name, e); } } }
    finally { fs.rmSync(home, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }); } // Windows는 앱이 꺼진 뒤에도 잠깐 파일을 잡고 있다
    assert.deepEqual(bad, []); assert.deepEqual(errors, []); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
