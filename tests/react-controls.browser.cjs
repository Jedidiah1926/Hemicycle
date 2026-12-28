const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000'
;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.goto(base + '/main.html')
    await page.evaluate(() => startFromPresetOnBoot('builtin:korea'))
    await page.waitForFunction(() => !!activeSlotId && parties.length > 3)
    const result = await page.evaluate(() => {
      const node = document.createElement('div')
      node.id = 'filter-test'
      document.body.append(node)
      const tag = "O'Brien <법안>"
      let selected = null
      const draw = () => renderTagFilter(node.id, [tag], selected, key => {
        selected = key === selected ? null : key
        draw()
      })
      draw()
      const states = [node.textContent]
      for (let i = 0; i < 2; i++) {
        node.firstElementChild.click()
        states.push(node.firstElementChild.getAttribute('aria-pressed'))
      }
      renderTagFilter(node.id, [], null, () => {})
      states.push(node.childElementCount)
      return states
    })
    assert.deepEqual(result, ["# O'Brien <법안>", 'true', 'false', 0])
    assert.deepEqual(errors, [])
    console.log('법안 필터 선택, 해제, 초기화 통과')
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
