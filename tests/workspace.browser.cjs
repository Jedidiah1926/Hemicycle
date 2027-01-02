// Desktop workspace: cached game data, real navigation, keyboard focus and long lists.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
(async () => {
    const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium'});
    try {
        const p = await browser.newPage({viewport:{width:1280,height:720}});
        p.setDefaultTimeout(10000);
        const errors = [];
        p.on('pageerror', e => errors.push(e.message));
        await p.route('https://**', r => r.abort());
        await p.addInitScript(() => {
            localStorage.hemiThemeMode = 'light';
            localStorage.hemiMenuMode = 'full';
            localStorage.hemiPartyUi = 'card';
        });
        await p.goto(base + '/main.html');
        await p.evaluate(() => startFromPresetOnBoot('builtin:korea'));
        await p.waitForFunction(() => !!activeSlotId && !document.querySelector('#hemiLoad'));
        for (const menuMode of ["simple", "full"]) {
            await p.evaluate(menuMode => changeSaveView({ menuMode }), menuMode);
            await p.locator("#nationalEconomy").waitFor({ state: menuMode === "simple" ? "hidden" : "visible" });
            assert.equal(await p.locator(".national-stat:visible").count(), menuMode === "simple" ? 4 : 5);
        }
        await p.evaluate(() => switchSubTab('setup','party'));
        await p.waitForSelector('#partyJump');
        await p.focus('#partyJump');
        const last = await p.locator('#partyJump option').last().getAttribute('value');
        assert.ok(last);
        await p.selectOption('#partyJump',last);
        assert.equal(await p.evaluate(() => document.activeElement.dataset.partyIndex), last);
        await p.waitForFunction(() => document.querySelector('.controls-content').scrollTop > 0);
        await p.click('#panelTop');
        await p.waitForFunction(() => document.querySelector('.controls-content').scrollTop === 0);
        await p.click('#nationalApproval');
        await p.waitForSelector('#elecSubApproval');
        assert.equal(await p.locator('#nationalApproval strong').textContent(),
            await p.evaluate(() => Math.round(HemiNews.approval('cabinet'))+'%'));
        await p.fill('#mnSearchInput','전쟁');
        await p.press('#mnSearchInput','Enter');
        await p.waitForFunction(() => document.activeElement.closest('#contentWar'));
        await p.keyboard.press('Tab');
        assert.ok(await p.evaluate(() => !!document.activeElement.closest('#contentWar')));
        await p.evaluate(() => {
            HemiEconomy.state.budgetBill = {id:'test',status:'pending'};
            HemiProcedures.refresh();
        });
        await p.click('#budgetReview');
        assert.equal(await p.evaluate(() => viewState.currentMainTab), 'economy');
        assert.deepEqual(errors, []);
        console.log('workspace: ok');
    } finally { await browser.close(); }
})().catch(e => {console.error(e); process.exitCode=1;});
