// 체제별 예산안 — 평의회 체제는 최고평의회의 표결을 거치고, 당-국가 체제 · 군정은 바로 반영한다
const assert = require('node:assert/strict'), { chromium } = require('playwright');
const base = process.env.HEMI_BASE || 'http://127.0.0.1:8000';
const boot = async (browser, errors) => {
    const p = await (await browser.newContext({ viewport: { width: 1500, height: 1000 } })).newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.route('https://fonts.g*/**', r => r.abort());
    await p.goto(base + '/index.html'); await p.evaluate(() => sessionStorage.setItem('hemiBootPresetId', 'builtin:korea'));
    await p.goto(base + '/main.html'); await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && !!activeSlotId && !document.getElementById('hemiLoad'));
    await p.evaluate(() => changeSaveView({ menuMode: 'full' }));
    return p;
};
// 혁명 연합으로 공산주의 혁명에 성공해 고른 체제를 세운다
const revolt = (p, mode) => p.evaluate(mode => {
    const q = s => document.querySelector('#contentRevolution ' + s), confirm = window.showCustomConfirm, random = gameSession.random;
    q('[data-kind="communist"]').click();
    q('[data-coal]:not(:disabled)').click();
    q(`[data-regime="${mode}"]`).click();
    try { window.showCustomConfirm = (_, yes) => { gameSession.random = () => 0; yes(); }; q('[data-act="go"]').click(); }
    finally { window.showCustomConfirm = confirm; gameSession.random = random; }
    return HemiRevolution.partyState?.mode;
}, mode);
const setTax = async (p, value) => {
    await p.evaluate(() => { switchMainTab('economy'); switchSubTab('economy', 'fiscal'); });
    await p.locator('#contentEcoFiscal [data-path="taxes.income"]').evaluate((e, v) => { e.value = v; for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); }, value);
    await p.waitForTimeout(200);
    return p.evaluate(() => ({ tax: HemiEconomy.state.taxes.income, draft: HemiEconomy.state.draft?.taxes.income ?? null, submit: !!document.querySelector('#contentEcoFiscal [data-act="submit"]') }));
};
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }), errors = [];
    try {
        await Promise.all([
            (async () => {
                const p = await boot(browser, errors);
                assert.equal(await revolt(p, 'council'), 'council');
                // 저장했다 불러와도 같은 체제로 다룬다
                await p.evaluate(() => setAppState(JSON.parse(JSON.stringify(getAppState()))));
                assert.deepEqual(await setTax(p, 30), { tax: 25, draft: 30, submit: true });
                const count = await p.evaluate(() => bills.length);
                await p.click('#contentEcoFiscal [data-act="submit"]');
                assert.deepEqual(await p.evaluate(() => [bills.length, bills.at(-1).econBudget, HemiEconomy.state.taxes.income]), [count + 1, true, 25], '가결 전에는 그대로');
                assert.equal(await p.evaluate(() => { const b = bills.at(-1); b.houseStatus = b.senateStatus = b.thirdStatus = 'pass'; b.vetoStatus = 'signed'; HemiEconomy.checkBudgetBill(); return HemiEconomy.state.taxes.income; }), 30, '가결되면 반영');
            })(),
            (async () => {
                const p = await boot(browser, errors);
                assert.equal(await revolt(p, 'vanguard'), 'vanguard');
                assert.deepEqual(await setTax(p, 30), { tax: 30, draft: null, submit: false });
                // mode가 없는 옛 기록은 당-국가 체제다
                await p.evaluate(() => { delete HemiRevolution.partyState.mode; });
                assert.deepEqual(await setTax(p, 35), { tax: 35, draft: null, submit: false });
            })(),
            (async () => {
                const p = await boot(browser, errors);
                await p.evaluate(() => { Object.defineProperty(HemiCoup, 'junta', { configurable: true, get: () => ({}) }); });
                assert.equal((await setTax(p, 30)).tax, 30);
            })(),
        ]);
        assert.deepEqual(errors, []);
        console.log('체제별 예산안 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
