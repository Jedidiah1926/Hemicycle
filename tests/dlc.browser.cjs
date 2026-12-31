// DLC 소유권 · 세이브 안내 · 모드 연결을 실제 게임 화면에서 확인한다. 상점과 DLC는 모두 가상이다.
// 게임 파일에 시험용 통로를 두지 않고, js/dlc-setup.js의 목록과 상점만 가상으로 바꿔 넣는다.
//   python3 -m http.server 8000 & node tests/dlc.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
const CATALOG = { packs: [], dlcs: [{ id: 'exp', kind: 'expansion', name: { kr: '가상 확장팩', en: 'Sample expansion' } }],
    content: [{ id: 'exp.era', kind: 'era', tier: 'exclusive', dlc: 'exp', name: { kr: '가상 시대', en: 'Sample era' } }] };
const real = require('fs').readFileSync(require('path').join(__dirname, '../js/dlc-setup.js'), 'utf8');
function setup(owned) {
    const swap = (src, from, to) => { assert.ok(from.test(src), String(from)); return src.replace(from, to); };
    return swap(swap(real, /dlc\.CURRENT/, JSON.stringify(CATALOG)), /provider: .*,\n/,
        `provider: { platform: 'test', read: () => new Promise(d => setTimeout(d, 600)).then(() => ({ status: 'ok', owned: ${JSON.stringify(owned)} })) },\n`);
}
const mod = { format: 'hemicycle-script@1', id: 'test.era', name: 'Era mod', version: '1', requiresContent: ['exp.era'], variables: { n: 1 } };
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
    const errors = [];
    async function open({ owned = null, lang = 'kr', mods = [] } = {}) {
        const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } }), p = await ctx.newPage();
        p.setDefaultTimeout(20000); p.on('pageerror', e => errors.push(e.message));
        if (owned) await p.route('**/js/dlc-setup.js', r => r.fulfill({ contentType: 'text/javascript', body: setup(owned) }));
        await p.addInitScript(([lang, mods]) => { localStorage.setItem('hemiLang', lang); localStorage.setItem('hemicycleScriptMods', JSON.stringify(mods.map(data => ({ data })))); }, [lang, mods]);
        await p.goto(base + '/main.html'); await p.waitForFunction(() => typeof startFromPresetOnBoot === 'function' && window.HemiScriptMods);
        await p.evaluate(() => startFromPresetOnBoot('builtin:tutorial')); await p.waitForFunction(() => !!activeSlotId && parties.length > 3);
        await p.evaluate(() => HemiDlc.ready);
        return p;
    }
    const snapshot = p => p.evaluate(() => JSON.parse(JSON.stringify(getAppState())));
    try {
        const owner = await open({ owned: ['exp'], mods: [mod] });
        assert.deepEqual(await owner.evaluate(() => HemiScriptMods.loadOrder()), ['test.era'], '소유권 확인이 끝나면 모드가 켜진다');
        assert.equal(await owner.evaluate(() => HemiDlc.use('exp.era')), true);
        const save = await snapshot(owner);
        assert.deepEqual(save.contentUse.content.map(c => c.id), ['exp.era']);
        await owner.evaluate(s => applyStateFromScratch(s), save); await owner.waitForTimeout(1000);
        assert.equal(await owner.locator('.hemi-dialog-overlay').count(), 0, '소유자에게는 알리지 않는다');

        await Promise.all([['kr', /가상 시대: DLC 가상 확장팩에 들어 있음/], ['en', /Sample era: part of the DLC Sample expansion/]].map(async ([lang, text]) => {
            const p = await open({ owned: [], lang, mods: [mod] });
            assert.deepEqual(await p.evaluate(() => HemiScriptMods.plan()[0].issues), [{ code: 'content', id: 'exp.era' }]);
            await p.evaluate(s => applyStateFromScratch(s), save);
            await p.locator('.hemi-dialog-msg').waitFor();
            assert.match(await p.locator('.hemi-dialog-msg').innerText(), text);
            const again = await snapshot(p);
            assert.deepEqual(again.contentUse, save.contentUse, '저장해도 기록이 남는다');
            assert.deepEqual(again.parliament.parties.length, save.parliament.parties.length, 'DLC가 없어도 세이브는 열린다');
        }));

        // 설정 › DLC: 소유한 것만 켜고 끄며, 게임 화면이 새로고침 없이 따라온다
        await owner.evaluate(() => openSettingsPanel('dlc'));
        const row = owner.frameLocator('#settingsPanelLayer iframe').locator('#dlcItems [data-id="exp"]');
        await row.getByText(/소유함/).waitFor(); assert.match(await row.innerText(), /들어 있는 콘텐츠: 가상 시대/);
        if (process.env.SHOTS) await owner.screenshot({ path: process.env.SHOTS + '/setdlc-kr.png' });
        await row.getByRole('switch').click();
        await owner.waitForFunction(() => HemiDlc.access('exp.era').reason === 'off' && !HemiScriptMods.loadOrder().length);
        await row.getByRole('switch').click();
        await owner.waitForFunction(() => HemiDlc.available('exp.era') && HemiScriptMods.loadOrder().length === 1);
        const guest = await open({ owned: [], lang: 'en' });
        await guest.goto(base + '/settings.html#dlc');
        const other = guest.locator('#dlcItems [data-id="exp"]'); await other.getByText(/Not owned/).waitFor();
        assert.ok(await other.getByRole('switch').isDisabled());

        // 실제 게임: 등록된 DLC가 없고, 체험판 제한도 없다
        const p = await open();
        assert.deepEqual(await p.evaluate(() => [HemiDlc.catalog.content.size, HemiDlc.list().length, 'contentUse' in getAppState()]), [0, 0, false]);
        assert.equal(await p.evaluate(async () => (await HemiPresets.list()).filter(x => x.comingSoon).length), 0);
        assert.notEqual(await p.locator('label[for="districtSvgFileInput"]').evaluate(e => getComputedStyle(e).display), 'none');
        await p.evaluate(() => { const st = JSON.parse(JSON.stringify(getAppState())); st.config.houseTotal = 1000; const one = st.parliament.parties[0];
            for (let i = 0; i < 20; i++) st.parliament.parties.push({ ...one, id: 9000 + i, name: 'P' + i, seatsHouse: 20, seatsSenate: 0, factions: [] }); applyStateFromScratch(st); });
        assert.deepEqual(await p.evaluate(() => [document.getElementById('houseTotal').value, parties.filter(x => /^P\d+$/.test(x.name)).length]), ['1000', 20]);
        await p.goto(base + '/settings.html#dlc'); await p.waitForFunction(() => window.HemiDlc); assert.ok(await p.locator('#navDlc').isHidden(), '등록된 DLC가 없으면 DLC 분류를 숨긴다');
        await p.goto(base + '/maker.html');
        assert.ok(await p.locator('[data-new="map"]').getAttribute('href'));
        assert.deepEqual(errors, []);
        console.log('PASS: DLC ownership, save notice in two languages, settings list, mods using DLC content, no demo limits in the full game');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
