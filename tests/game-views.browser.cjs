const assert = require('node:assert/strict')
const { chromium } = require('playwright')
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  })
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.addScriptTag({ path: 'js/game-ui.js' })
    const result = await page.evaluate(() => {
      const ui = window.HemiGameUI
      const host = document.body.appendChild(document.createElement('div'))
      const t = (key) => key
      const title = '<b>한글 & "English"</b>'
      ui.storyCards(host, t, [{ title }], 'scenario', 1)
      const literal =
        host.querySelector('b').textContent === title &&
        !host.querySelector('b b')
      ui.storyStarts(host, t, [{ name: title, id: 'one' }])
      const name = host.querySelector('[data-start="0"] b').textContent
      ui.campaignPaper(
        host,
        t,
        { title, body: 'one\ntwo\n\nthree' },
        {},
        (s) => s,
      )
      const headline = host.querySelector('h1').textContent
      const paragraphs = host.querySelectorAll('.ca-body p').length
      const breaks = host.querySelectorAll('.ca-body br').length
      ui.clearView(host)
      ui.zoomButtons(host, t)
      const buttons = host.querySelectorAll('[data-z]').length
      ui.clearView(host)
      return [
        literal,
        name === title,
        headline === title,
        paragraphs,
        breaks,
        buttons,
        host.childNodes.length,
      ]
    })
    assert.deepEqual(result, [true, true, true, 2, 1, 3, 0])
    assert.deepEqual(errors, [])
    console.log('Story text, article line breaks and remount passed')
  } finally {
    await browser.close()
  }
})()
