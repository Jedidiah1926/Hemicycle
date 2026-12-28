const { chromium } = require('playwright'),
  assert = require('node:assert/strict')
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--no-sandbox'],
  })
  try {
    const p = await browser.newPage(),
      errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto(
      (process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000') + '/main.html',
    )
    await p.evaluate(() => startFromPresetOnBoot('builtin:korea'))
    await p.waitForFunction(() => !!activeSlotId && parties.length > 3)
    p.setDefaultTimeout(10000)
    await p.evaluate(() => switchSubTab('setup', 'settings'))
    const seat = p.locator('#partyListHouse input[data-party-index]:not([value="0"]):enabled').first()
    const idx = Number(await seat.getAttribute('data-party-index'))
    const read = () => p.evaluate((i) => simState.parties[i].seatsHouse, idx)
    const initial = await read()
    assert.ok(initial > 0)
    await seat.fill(String(initial - 1))
    await seat.press('Tab')
    assert.equal(await read(), initial - 1)
    await seat.fill(String(initial + 1000))
    await seat.press('Tab')
    assert.equal(await read(), Number(await seat.getAttribute('max')))
    assert.equal(await seat.inputValue(), String(await read()))
    for (const ns of ['members', 'list']) {
      await p.evaluate((ns) => switchSubTab('setup', ns), ns)
      await p.locator('#' + ns + 'FilterBtn').click()
      const popup = p.locator('#' + ns + 'FilterPopup')
      const first = popup.locator('input').first()
      await first.check()
      assert.equal(
        await p.evaluate(
          (ns) => viewState.memberFilterState[ns].partyIds.size,
          ns,
        ),
        1,
      )
      await popup.locator('input').last().check()
      assert.equal(
        await p.evaluate(
          (ns) => viewState.memberFilterState[ns].ideologyIds.size,
          ns,
        ),
        1,
      )
      await popup.locator('button').click()
      assert.equal(await popup.locator(':checked').count(), 0)
    }
    assert.deepEqual(errors, [])
    console.log('Chamber seats and both member filters passed')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
