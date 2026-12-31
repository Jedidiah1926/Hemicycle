// 실제 앱에서: 모드 폴더의 언어 팩 · 테마가 화면까지 오는지, 설정 › 모드에서 끈 것이 다시 불러온 뒤 적용되는지
//   xvfb-run -a node tests/mods.electron.cjs   (또는 node tools/run-tests.cjs mods.electron.cjs)
const { _electron } = require('playwright'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs'), os = require('os');
const root = path.join(__dirname, '..'), home = fs.mkdtempSync(path.join(os.tmpdir(), 'hemi-mods-app-')), data = path.join(home, 'data'), errors = [];
const put = (name, content, item) => { const d = path.join(data, 'mods', name); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'data.json'), JSON.stringify(content)); fs.writeFileSync(path.join(d, 'hemicycle-item.json'), JSON.stringify(item)); };
(async () => {
    put('sea', { format: 'hemicycle-theme@1', id: 'sea', name: 'Sea', base: 'dark', colors: {} }, { id: 'look.sea', version: '1' });
    put('fr', { format: 'hemicycle-lang@2', code: 'fr', name: 'FR', keys: { a: 'b' } }, { id: 'lang.fr', dependencies: ['look.sea'] });
    const app = await _electron.launch({ executablePath: require('electron'), args: [root, '--no-sandbox', '--disable-gpu', '--proxy-server=127.0.0.1:9'], env: { ...process.env, HOME: home, XDG_CONFIG_HOME: path.join(home, '.config'), HEMICYCLE_DATA_DIR: data } });
    try {
        const p = await app.firstWindow(); p.on('pageerror', e => errors.push(e.message));
        const see = async () => { await p.waitForFunction(() => window.openSettingsPanel && window.HemiLang && typeof listModThemes === 'function');
            return p.evaluate(() => [HemiLang.list().some(l => l.code === 'fr'), listModThemes().map(t => t.id), hemicycleDesktop.modItems.map(m => m.meta.id + ':' + m.status).sort()]); };
        assert.deepEqual(await see(), [true, ['sea'], ['lang.fr:active', 'look.sea:active']]);
        assert.deepEqual(await p.evaluate(() => hemicycleDesktop.readOwnership()), { status: 'none' }, '연결된 상점이 없다');
        await p.evaluate(() => openSettingsPanel('mods'));
        const list = p.frameLocator('#settingsPanelLayer iframe').locator('#modItems');
        await list.locator('[data-id="look.sea"]').getByRole('switch').click();
        await p.evaluate(() => { window.__before = true; });
        await list.locator('.set-actions button').click();
        await p.waitForFunction(() => !window.__before);
        assert.deepEqual(await see(), [false, [], ['lang.fr:blocked', 'look.sea:off']], '끈 테마와 그 테마가 필요한 언어 팩이 빠진다');
        assert.deepEqual(JSON.parse(fs.readFileSync(path.join(data, 'mods-off.json'), 'utf8')), ['look.sea']);
        assert.deepEqual(errors, []);
        console.log('PASS: mod folder, settings switch and reload in the real app');
    } finally { await app.evaluate(({ app }) => app.exit(0)).catch(() => {}); fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
})().catch(e => { console.error(e); process.exit(1); });
