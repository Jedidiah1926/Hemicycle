const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const file = require('node:fs').readFileSync(__dirname + '/../docs/example-scenario/steam.hemicmp');
const data = JSON.parse(require('node:zlib').gunzipSync(file));
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium' });
    try {
        for (const route of data.focus) {
            const event = data.events.find(e => e.id === route.event);
            for (const [index, choice] of event.options.entries()) {
                const page = await browser.newPage();
                page.setDefaultTimeout(15000);
                await page.goto((process.env.STUDIO_TEST_URL || 'http://localhost:8000') + '/main.html');
                await page.evaluate(() => startFromPresetOnBoot('builtin:tutorial'));
                await page.waitForFunction(() => !!activeSlotId && parties.length > 3);
                const turn = () => page.evaluate(() => HemiCampaign.nextTurn());
                await page.evaluate(d => HemiCampaign.attach(d, 's1'), data);
                await page.locator('.cp-overlay .cp-primary').click();
                await page.evaluate(id => HemiCampaign.startFocus(id), route.id);
                await turn();
                await page.waitForSelector('.sm-narrative');
                assert.match(await page.locator('.sm-narrative').innerText(), new RegExp(event.title));
                await page.locator('.sm-ev-opt').nth(index).click();
                await turn();
                const ending = data.endings.find(e => e.condition.flag === choice.effects[0].set_flag);
                assert.equal(await page.locator('.cp-overlay .cp-super-title').innerText(), ending.title);
                console.log('PASS', ending.title);
                await page.close();
            }
        }
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
