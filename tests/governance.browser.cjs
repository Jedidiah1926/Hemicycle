const assert = require('node:assert/strict')
const { chromium } = require('playwright')
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  })
  try {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto(process.env.STUDIO_TEST_URL + '/main.html')
    await p.evaluate(() => startFromPresetOnBoot('builtin:korea'))
    await p.waitForFunction(
      () =>
        !!activeSlotId &&
        parties.length > 3 &&
        !document.getElementById('hemiLoad'),
    )
    const result = await p.evaluate(() => {
      const links = HemiKit.mods.links
      links.def.on.turn()
      const read = links.api.governance
      const martial = simState.emergencyPowers.martialLaw
      martial.active = true
      HemiCoup.military.push({ id: 'test', name: 'test', loyalty: 0 })
      const low = read()
      HemiCoup.military.at(-1).loyalty = 100
      const high = read()
      martial.active = false
      const normal = read()
      links.D.on = false
      const off = read()
      links.D.on = true
      links.go('now')
      return { low, high, normal, off }
    })
    assert(result.low.crowdFactor > result.high.crowdFactor)
    assert.equal(result.normal.crowdFactor, 1)
    assert.equal(result.off, null)
    await p.locator('#contentLinks [data-set="d/uncertain"]').check()
    assert(await p.evaluate(() => HemiKit.mods.links.D.uncertain))
    assert.deepEqual(errors, [])
    console.log('Korea power report, martial law, loyalty and opt-out passed')
  } finally {
    await browser.close()
  }
})()
