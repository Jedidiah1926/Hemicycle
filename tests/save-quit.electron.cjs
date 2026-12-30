// 앱을 닫을 때 자동저장 주기 전의 변경이 저장 폴더에 남는지 (electron/main.js saveBeforeClose)
//   xvfb-run -a node tests/save-quit.electron.cjs
const { _electron } = require('playwright'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const root = path.join(__dirname, '..');
(async () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hemi-quit-'));
    const launch = () => _electron.launch({ executablePath: require(path.join(root, 'node_modules/electron')), args: ['--no-sandbox', `--user-data-dir=${path.join(home, 'data')}`, root], env: { ...process.env, HOME: home } });
    const open = async app => {
        const page = await app.firstWindow();
        await page.waitForLoadState();
        await page.evaluate(() => { location.href = 'main.html'; });
        await page.waitForURL(/main\.html/);
        await page.waitForFunction(() => typeof localState !== 'undefined' && localState.FRESH_STATE_JSON);
        return page;
    };
    try {
        let app = await launch(), page = await open(app);
        const dir = await page.evaluate(() => hemicycleDesktop.saves.dir());
        assert.ok(dir.startsWith(home), '시험용 폴더에서만: ' + dir);
        await page.evaluate(() => { setAutosaveInterval(600); createNamedSlotFromCurrentState('종료 시험'); });
        await page.evaluate(() => { document.getElementById('nationNameInput').value = '닫기 직전'; noteStateTouched(); setSaveDirty(true); });
        await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
        await app.waitForEvent('close').catch(() => {});
        const file = path.join(dir, '종료 시험', 'save.json');
        const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
        assert.equal(saved.config.nationName, '닫기 직전');
        assert.equal(saved.meta.schema, 1);
        // 덮기 전의 내용은 backup/에
        const olds = fs.readdirSync(path.join(dir, '종료 시험', 'backup'));
        assert.equal(olds.length, 1);
        // 깨뜨린 뒤 다시 열면 백업에서 되살린다
        fs.writeFileSync(file, '{');
        app = await launch(); page = await open(app);
        assert.equal(await page.evaluate(() => namedSaves().map(s => s.name).join()), '종료 시험');
        assert.ok(fs.readdirSync(path.join(dir, '종료 시험')).some(f => f.startsWith('save.corrupt-')));
        const list = await page.evaluate(async () => (await listSaveBackups(namedSaves()[0].id)).length);
        assert.equal(list, 1);
        console.log('PASS save-quit: 닫기 직전 저장 · 백업 · 깨진 save.json 복구');
        // 자동저장이 꺼져 있으면 확인 창 — 취소하면 그대로, "저장하지 않고 끝내기"면 저장하지 않는다
        await page.evaluate(() => switchToSaveTab(namedSaves()[0].id));
        await page.evaluate(() => { setAutosaveEnabled(false); document.getElementById('nationNameInput').value = '버릴 값'; noteStateTouched(); setSaveDirty(true); });
        await app.evaluate(({ dialog }) => { global.asked = 0; global.answer = 2; dialog.showMessageBox = async () => { global.asked++; return { response: global.answer }; }; });
        const closeIt = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
        await closeIt(); await page.waitForTimeout(800);
        assert.equal(await app.evaluate(() => global.asked), 1);
        assert.equal(await page.evaluate(() => document.getElementById('nationNameInput').value), '버릴 값', '취소하면 창이 남는다');
        const before = fs.readFileSync(file, 'utf8');
        await app.evaluate(() => { global.answer = 1; });
        const closed = app.waitForEvent('close').catch(() => {});
        await closeIt(); await closed;
        assert.equal(fs.readFileSync(file, 'utf8'), before);
        console.log('PASS save-quit: 확인 창의 취소 · 저장하지 않고 끝내기');
    } finally { fs.rmSync(home, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });
