// 본편 프리셋은 튜토리얼과 미국뿐 — 예전에 다른 프리셋으로 시작한 세이브는 그대로 열리고, 없는 프리셋으로 시작하는 시나리오는 까닭을 알려 준다.
//   node tools/run-tests.cjs preset-lineup.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const ARCHIVED = ['japan', 'germany', 'korea', 'korea2024', 'korea2000', 'uk'].map(x => 'builtin:' + x);
(async () => {
    const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true }), errors = [];
    // shipped: 본편 그대로 (보관 폴더는 없는 것으로) · 아니면 보관한 프리셋을 더한 예전 목록
    const serve = (ctx, extra) => ctx.route('**/js/presets.js', r => r.fulfill({ contentType: 'text/javascript; charset=utf-8', body: extra + read('js/presets.js') }));
    const release = async ctx => { await ctx.unroute('**/js/presets.js'); await serve(ctx, ''); await ctx.route('**/presets-archive/**', r => { errors.push('본편이 보관 폴더를 부름: ' + r.request().url()); r.abort(); }); };
    const context = async shipped => {
        const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
        if (shipped) await release(ctx); else await serve(ctx, read('presets-archive/list.js') + '\n');
        const p = await ctx.newPage(); p.setDefaultTimeout(60000); p.on('pageerror', e => errors.push(e.message));
        return { ctx, p };
    };
    const ready = p => p.waitForFunction(() => typeof activeSlotId !== 'undefined' && activeSlotId && !document.getElementById('hemiLoad'));
    const look = p => p.evaluate(() => { const s = getAppState(); return JSON.stringify([s.config, s.parliament, s.legislation, s.election]); });
    try {
        // 1. 시작 화면의 목록과 미국 시작 (한국어 · 영어)
        for (const lang of ['kr', 'en']) {
            const { ctx, p } = await context(true); await ctx.addInitScript(l => localStorage.setItem('hemiLang', l), lang);
            await p.goto(base + '/index.html');
            assert.deepEqual(await p.evaluate(async () => (await HemiPresets.list()).map(x => x.id)), ['builtin:tutorial', 'builtin:usa']);
            await p.waitForFunction(() => document.getElementById('presetSelectList')); await p.evaluate(() => renderPresetSelectList());
            assert.equal(await p.evaluate(() => document.querySelectorAll('#presetSelectList .preset-card').length), 2);
            await p.evaluate(() => startFromPreset(1)); await p.waitForURL(/main\.html/); await ready(p);
            assert.ok(await p.evaluate(() => parties.length > 1 && getAppState().config.cabinetMembers.some(m => /Rollins|롤린스/.test(m.name) && /^data:image\/jpeg/.test(m.photo))), lang + ' 롤린스 사진');
            await ctx.close();
        }
        // 2. 예전 프리셋으로 시작한 세이브 여섯 개가 본편에서 그대로 열린다
        await Promise.all([0, 1].map(async k => {
            for (const id of ARCHIVED.filter((x, i) => i % 2 === k)) {
                // 같은 컴퓨터에서 업데이트한 것처럼, 같은 저장소를 두고 프리셋 목록만 본편 것으로 바꾼다
                const { ctx, p } = await context(false); await p.goto(base + '/main.html'); await p.waitForFunction(() => typeof startFromPresetOnBoot === 'function');
                await p.evaluate(x => startFromPresetOnBoot(x, '예전 세이브'), id); await ready(p);
                assert.ok(await p.evaluate(() => saveActiveNow(true)), id); const want = await look(p), slot = await p.evaluate(() => activeSlotId);
                await release(ctx); await p.goto(base + '/index.html'); assert.equal(await p.evaluate(async () => (await HemiPresets.list()).length), 2);
                await p.evaluate(x => sessionStorage.setItem('hemiBootLoadSlotId', x), slot);
                await p.goto(base + '/main.html'); await ready(p); assert.equal(await p.evaluate(() => activeSlotId), slot, id);
                assert.ok(await look(p) === want, id + ' — 다시 연 내용이 저장한 것과 같다'); assert.ok(await p.evaluate(() => saveActiveNow(true)), id + ' 다시 저장'); await ctx.close();
            }
        }));
        // 3. 없는 프리셋으로 시작하려 하면 안내하고, 빈 세이브를 만들지 않는다
        for (const [lang, text] of [['kr', '이 프리셋은 지금 게임에 들어 있지 않습니다.'], ['en', 'This preset is not included in the game.']]) {
            const { ctx, p } = await context(true); await ctx.addInitScript(l => localStorage.setItem('hemiLang', l), lang);
            await p.goto(base + '/index.html'); await p.evaluate(() => { sessionStorage.setItem('hemiBootPresetId', 'builtin:korea'); sessionStorage.setItem('hemiBootNewSaveName', '없는 프리셋'); });
            await p.goto(base + '/main.html'); await p.getByText(text).first().waitFor();
            assert.deepEqual(await p.evaluate(() => [activeSlotId, namedSaves().length]), [null, 0]); await ctx.close();
        }
        assert.deepEqual(errors, []); console.log('본편 프리셋 구성 통과');
    } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
