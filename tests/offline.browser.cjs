// 인터넷 없이 — 모든 화면이 바깥 주소를 부르지 않고 열리고, 프리셋으로 시작한 게임을 저장해 다시 열 수 있고, 내보낸 SVG에 글꼴이 들어 있다
const { chromium } = require('playwright'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', root = path.join(__dirname, '..');
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true }), errors = [], outside = [], missing = [];
    const open = async lang => {
        const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, acceptDownloads: true });
        await ctx.addInitScript(l => localStorage.setItem('hemiLang', l), lang);
        await ctx.route(u => u.origin !== base, r => { if (/^(https?|wss?):/.test(r.request().url())) outside.push(r.request().url()); return r.abort(); });
        const p = await ctx.newPage(); p.setDefaultTimeout(60000); p.on('pageerror', e => errors.push(e.message)); p.on('response', r => { if (r.status() >= 400 && !/favicon\.ico$/.test(r.url())) missing.push(r.url()); });
        return { ctx, p };
    };
    const ready = p => p.waitForFunction(() => typeof activeSlotId !== 'undefined' && activeSlotId && !document.getElementById('hemiLoad'));
    const screens = async lang => {
        const { ctx, p } = await open(lang);
        for (const f of fs.readdirSync(root).filter(f => f.endsWith('.html') && f !== 'main.html')) { await p.goto(`${base}/${f}`); await p.waitForTimeout(300); assert.ok((await p.evaluate(() => document.body.innerText)).trim().length > 20, f); assert.deepEqual(await p.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter(x => x.status === 'error').map(x => x.family); }), [], f); }
        await ctx.close();
    };
    const play = async preset => {
        const { ctx, p } = await open('kr'); await p.goto(base + '/index.html'); await p.evaluate(id => sessionStorage.setItem('hemiBootPresetId', id), preset); await p.goto(base + '/main.html'); await ready(p);
        const [id, n] = await p.evaluate(() => { document.getElementById('nationNameInput').value = '끊긴 나라'; return [saveActiveNow(true) && activeSlotId, parties.length]; }); assert.ok(id && n);
        await p.goto(base + '/index.html'); await p.evaluate(id => sessionStorage.setItem('hemiBootLoadSlotId', id), id); await p.goto(base + '/main.html'); await ready(p);
        assert.deepEqual(await p.evaluate(() => [document.getElementById('nationNameInput').value, parties.length]), ['끊긴 나라', n], preset);
        if (preset === 'builtin:germany') {
            const [file] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => { const c = [...document.querySelectorAll('.chamber-box canvas')].find(x => x.offsetWidth > 100); return exportVisualElement(c, true, 'svg'); })]);
            const svg = fs.readFileSync(await file.path(), 'utf8');
            assert.match(svg, /@font-face \{ font-family: 'NeoDunggeunmo'; src: local\('NeoDunggeunmo'\), url\('data:font\/woff2;base64,/); assert.ok(!/@import|jsdelivr|googleapis/.test(svg));
            // 파일에 든 글꼴 자료가 실제로 읽힌다
            const q = await ctx.newPage(); await q.setContent('<style>' + svg.match(/@font-face \{[^}]*\}/)[0].replace("local('NeoDunggeunmo'), ", '') + '</style>'); assert.equal(await q.evaluate(async () => (await document.fonts.load("20px 'NeoDunggeunmo'", '국회')).length), 1);
        }
        await ctx.close();
    };
    try { await Promise.all([screens('kr'), screens('en'), play('builtin:germany').then(() => play('builtin:korea'))]); assert.deepEqual([outside, missing, errors], [[], [], []]); console.log('인터넷 없이 통과'); }
    finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
