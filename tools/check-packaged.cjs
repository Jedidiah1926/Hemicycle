#!/usr/bin/env node
// 묶은 앱 폴더(win-unpacked · linux-unpacked)가 인터넷 없이 켜지고, 새 게임을 시작해 세이브를 파일로 남기는지 확인한다.
//   npx electron-builder --linux dir --publish never && xvfb-run -a node tools/check-packaged.cjs dist/linux-unpacked/hemicycle
//   Windows: node tools/check-packaged.cjs dist/win-unpacked/Hemicycle.exe
// 설치 프로그램은 만들지 않는다. 사용자 폴더는 임시 폴더로 바꿔 켠다 (Windows의 문서 폴더는 바꿀 수 없어 CI에서만 쓴다).
'use strict';
const { spawn } = require('node:child_process'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), net = require('node:net');
const { chromium } = require('playwright');
const exe = path.resolve(process.argv[2] || 'dist/linux-unpacked/hemicycle'), dir = path.dirname(exe), wait = ms => new Promise(r => setTimeout(r, ms));
const freePort = () => new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
if (process.platform === 'win32' && !process.env.CI) { console.error('Windows에서는 진짜 문서 폴더에 세이브를 쓰므로 CI에서만 실행합니다'); process.exit(2); }
(async () => {
    const files = fs.readdirSync(dir);
    for (const f of ['THIRD_PARTY_NOTICES.txt', 'LICENSES.chromium.html']) assert.ok(files.includes(f), f);
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hemi-packaged-')), port = await freePort();
    const args = [`--remote-debugging-port=${port}`, '--proxy-server=127.0.0.1:9', '--inspect=0', ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-gpu'] : [])];
    const app = spawn(exe, args, { env: { ...process.env, HOME: home, XDG_CONFIG_HOME: path.join(home, '.config'), APPDATA: path.join(home, 'AppData') } });
    let log = ''; app.stdout.on('data', c => { log += c; }); app.stderr.on('data', c => { log += c; });
    const errors = [];
    try {
        let browser = null;
        for (let i = 0; i < 60 && !browser; i++) { try { browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); } catch (e) { await wait(500); } }
        assert.ok(browser, '앱이 켜지지 않음\n' + log);
        const page = () => browser.contexts().flatMap(c => c.pages()).find(p => /\.html/.test(p.url()));
        for (let i = 0; i < 40 && !page(); i++) await wait(250);
        const p = page(); p.on('pageerror', e => errors.push(e.message)); await p.waitForLoadState();
        assert.match(p.url(), /app\.asar\/index\.html$/);
        const version = await p.evaluate(() => [hemicycleDesktop.packagedVersion, HemiRelease.version]); assert.match(version[0], /^\d+\.\d+\.\d+/); assert.equal(version[0], version[1]);
        await p.evaluate(() => { sessionStorage.setItem('hemiBootPresetId', 'builtin:germany'); sessionStorage.setItem('hemiBootNewSaveName', '묶음 시험'); location.href = 'main.html'; });
        await p.waitForURL(/main\.html/); await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && activeSlotId && !document.getElementById('hemiLoad'), null, { timeout: 60000 });
        await p.evaluate(() => { document.getElementById('nationNameInput').value = '묶은 앱'; saveActiveNow(true); });
        const save = path.join(await p.evaluate(() => hemicycleDesktop.saves.dir()), '묶음 시험', 'save.json');
        for (let i = 0; i < 50 && !(fs.existsSync(save) && fs.readFileSync(save, 'utf8').includes('묶은 앱')); i++) await wait(100);
        assert.ok(fs.readFileSync(save, 'utf8').includes('묶은 앱'));
        await wait(1000); const st = await p.evaluate(() => hemicycleDesktop.getUpdateState()); assert.equal(st.block, false, '인터넷이 없어도 막지 않는다');
        assert.doesNotMatch(log, /Debugger listening/, '배포판에는 Node 디버거가 열리지 않는다'); assert.deepEqual(errors, []);
        console.log(`묶은 앱 통과 — ${version[0]}, 업데이트 상태 ${st.mode}/${st.status}`);
        await browser.close();
    } finally { app.kill(); await wait(1000); if (app.exitCode === null && app.signalCode === null) app.kill('SIGKILL'); fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
    process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
