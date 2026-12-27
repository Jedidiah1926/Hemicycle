const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000'
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium',
  })
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('https://fonts.g*/**', (r) => r.abort())
    await page.goto(base + '/main.html')
    await page.evaluate(() => startFromPresetOnBoot('builtin:korea'))
    await page.waitForFunction(
      () =>
        !!activeSlotId &&
        parties.length > 3 &&
        document.querySelector('#contentRevolution [data-kind]'),
    )
    const result = await page.evaluate(() => {
      HemiEconomy.ensureInit()
      const t = gameSession.timeline
      const name = parties[0].name
      const sys = HemiEconomy.state.sys
      t.start(42)
      const first = gameSession.random()
      HemiEconomy.state.sys = .35
      simState.parties[0].name = 'changed'
      HemiKit.mods.civil.log('test', 'test')
      t.capture('after')
      const snap = JSON.parse(JSON.stringify(getAppState()))
      const next = gameSession.random()
      t.replay(0)
      const before = parties[0].name === name && HemiEconomy.state.sys === sys && gameSession.random() === first
      t.replay(1)
      const after = parties[0].name === 'changed' && HemiEconomy.state.sys === .35 && gameSession.random() === next
      const logged = t.list()[1].events.some(e => e.entry?.title === 'test')
      setAppState(snap)
      return { before, after, logged, count: t.list().length }
    })
    assert.deepEqual(result, {before:true, after:true, logged:true, count:0})
    assert.deepEqual(errors, [])
    console.log('session: ok')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
