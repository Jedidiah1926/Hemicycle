const assert = require('node:assert/strict')
const { chromium } = require('playwright')
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  })
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
    })
    const errors = []
    page.on('pageerror', (err) => errors.push(err.message))
    await page.goto(
      (process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000') +
        '/scenario.html',
    )
    await page.waitForFunction(() => !!window.HemiCampaignEditor)
    await page.evaluate(() => {
      const s = HemiCampaignTools.starter('pages')
      s.events = Array.from({ length: 17 }, (_, i) => ({
        id: 'evt' + i,
        title: 'Event ' + i,
        options: [{ text: 'ok', effects: [] }],
      }))
      HemiCampaignEditor.data = s
      HemiCampaignEditor.setTab('events')
    })
    const pager = page.locator('[data-script-pages="events"]')
    const field = (i) =>
      page.locator('[data-script-field="events.' + i + '.title"]')
    assert.equal(await page.locator('.cpg-script').count(), 8)
    await pager.locator('button').last().click()
    await field(8).fill('수정한 제목')
    await pager.locator('select').selectOption('16')
    assert.equal(await field(16).inputValue(), 'Event 16')
    await page.locator('[data-list-remove="events"][data-index="16"]').click()
    assert.equal(await field(8).inputValue(), '수정한 제목')
    await page.locator('[data-script-add="events"]').click()
    assert.equal(await field(16).count(), 1)
    const ids = await page.evaluate(() =>
      HemiCampaignEditor.data.events.map((e) => e.id),
    )
    assert.equal(ids.length, 17)
    assert.deepEqual(
      ids.slice(0, 16),
      Array.from({ length: 16 }, (_, i) => 'evt' + i),
    )
    assert.notEqual(ids[16], 'evt16')
    assert.deepEqual(errors, [])
    console.log('시나리오 페이지 전환, 편집, 삭제, 추가 통과')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
