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
      const run = (kind, roll) => {
        const confirm = window.showCustomConfirm,
          random = gameSession.random
        try {
          document
            .querySelector('#contentRevolution [data-kind="' + kind + '"]')
            .click()
          window.showCustomConfirm = (_, yes) => {
            gameSession.random = () => roll
            yes()
          }
          document.querySelector('#contentRevolution [data-act="go"]').click()
          const entry = HemiRevolution.log[0]
          return [
            entry.success,
            HemiEconomy.state.sys,
            entry.effects.at(-1).split(' → ').at(-1),
          ]
        } finally {
          window.showCustomConfirm = confirm
          gameSession.random = random
        }
      }
      const red = run('communist', 0)
      const saved = JSON.parse(JSON.stringify(getAppState()))
      HemiEconomy.setValue('sys', 0.9)
      setAppState(saved)
      const restored = HemiEconomy.state.sys
      const failed = run('democratic', 0.99)
      const blue = run('democratic', 0)
      HemiEconomy.setValue('sys', 0.5)
      refreshUI()
      return {
        red,
        restored,
        failed,
        blue,
        manual: HemiEconomy.state.sys,
        labels: [i18n('econ.ui.16'), i18n('econ.ui.18')],
      }
    })
    assert.deepEqual(result.red, [true, 0.35, result.labels[0]])
    assert.equal(result.restored, 0.35)
    assert.deepEqual(result.failed.slice(0, 2), [false, 0.35])
    assert.deepEqual(result.blue, [true, 0.65, result.labels[1]])
    assert.equal(result.manual, 0.5)
    assert.deepEqual(errors, [])
    console.log('혁명과 경제 체제 전환 통과')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
