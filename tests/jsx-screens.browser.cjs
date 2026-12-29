const { chromium } = require('playwright')
const assert = require('node:assert/strict')
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  })
  try {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.stack))
    await p.goto(
      (process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000') + '/main.html',
    )
    await p.evaluate(() => startFromPresetOnBoot('builtin:korea'))
    await p.waitForFunction(
      () =>
        !!activeSlotId &&
        parties.length > 3 &&
        !document.getElementById('hemiLoad'),
    )
    const tabs = await p.evaluate(() => {
      changeSaveView({ menuMode: 'full' })
      return [...document.querySelectorAll('.sub-tab-btn[onclick]')]
        .map((el) =>
          el
            .getAttribute('onclick')
            .match(/switchSubTab\('([\w-]+)',\s*'([\w-]+)'\)/)
            ?.slice(1),
        )
        .filter(Boolean)
    })
    assert(tabs.length >= 10)
    for (const tab of tabs) {
      const bad = await p.evaluate(async ([main, sub]) => {
        switchSubTab(main, sub)
        await new Promise((r) => requestAnimationFrame(r))
        return [...document.querySelectorAll('.sub-tab-content.active')]
          .filter((el) => el.textContent.includes('[object Object]'))
          .map((el) => el.id)
      }, tab)
      if (bad.length) errors.push([tab, bad])
    }
    console.log(tabs.length, 'tabs')
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})()
