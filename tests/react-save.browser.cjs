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
    await page.evaluate(() => createNamedSlotFromCurrentState('React A'))
    page.setDefaultTimeout(6000)
    await page.evaluate(() => {
      createNamedSlotFromCurrentState('React B')
      openSavePanel()
    })
    const name = page.locator('.save-current-name')
    assert.equal(await name.textContent(), 'React B')
    await page.locator('#saveCurrentCard .dup-btn').last().click()
    const editor = name.locator('input')
    await editor.fill('<새 이름>')
    await page.evaluate(() => {
      setSaveDirty(true)
      renderSaveTabUI()
    })
    assert.equal(await editor.inputValue(), '<새 이름>')
    await editor.press('Enter')
    assert.equal(await name.textContent(), '<새 이름>')
    assert.equal(
      await page.locator('.save-tab.active .save-tab-name').textContent(),
      '<새 이름>',
    )
    const search = page.locator('#saveSlotSearchInput')
    await search.fill('새 이름')
    assert.equal(await page.locator('#saveSlotList .sl-row').count(), 1)
    await page.locator('#saveSlotList .sl-fav').click()
    await search.fill('')
    assert.equal(
      await page.locator('#saveSlotList .save-slot-name').first().textContent(),
      '<새 이름>',
    )
    await page
      .locator('#saveSlotList .sl-row.on .sl-tool:not(.sl-fav,.sl-del)')
      .click()
    await page.locator('.save-slot-name input').press('Escape')
    assert.equal(
      await page.locator('.sl-row.on .save-slot-name').textContent(),
      '<새 이름>',
    )
    await page.evaluate(() => {
      saveCurrentNow()
      closeSavePanel()
    })
    await page.locator('.save-tab.active').dblclick()
    await page.locator('.save-tab-name input').fill('React C')
    await page.locator('.save-tab-name input').press('Enter')
    await page.locator('.save-tab:not(.active)').first().click()
    await page.locator('.save-tab').filter({ hasText: 'React C' }).click()
    assert.equal(await name.textContent(), 'React C')
    const offset = await page.evaluate(() => {
      const bar = document.querySelector('.save-tab-list')
      bar.style.maxWidth = '60px'
      bar.scrollLeft = 20
      const before = bar.scrollLeft
      renderSaveTabUI()
      return [before, document.querySelector('.save-tab-list').scrollLeft]
    })
    assert.ok(offset[0] > 0)
    assert.equal(offset[0], offset[1])
    assert.deepEqual(errors, [])
    console.log('React save UI passed')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
