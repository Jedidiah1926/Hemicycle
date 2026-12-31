// 저장 폴더의 백업과 깨진 save.json 복구 (창을 닫을 때의 저장은 electron-shell 시험이 맡는다)
//   xvfb-run -a node tests/save-recovery.electron.cjs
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
        await page.evaluate(() => { document.getElementById('nationNameInput').value = '닫기 직전'; noteStateTouched(); setSaveDirty(true); if (!saveActiveNow(true)) throw Error('save'); });
        await page.waitForTimeout(1000);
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
        console.log('PASS save-recovery: 백업 · 깨진 save.json 복구');
        await app.close();
    } finally { fs.rmSync(home, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });
