const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000'
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  })
  try {
    const p = await browser.newPage({ viewport: { width: 1150, height: 800 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.setDefaultTimeout(9000)
    await p.goto(base + '/index.html')
    await p.evaluate(() => localStorage.setItem('hemiThemeMode', 'tno'))
    await p.setViewportSize({ width: 375, height: 812 })
    await p.reload()
    await p.click('#homeUpdates')
    const frame = p.frameLocator('#roadmapLayer iframe')
    await frame.locator('a[href="#plan"]').click()
    const cards = frame.locator('.path .rd-card')
    await cards.first().waitFor()
    assert.deepEqual(await frame.locator('.deluxe small').allTextContents(), ['Expansion 1', 'Expansion 2', 'Expansion 3'])
    if (process.env.SHOT) await p.screenshot({ path: '/tmp/neon.png' })
    assert.equal(await cards.first().evaluate(el => getComputedStyle(el).borderRadius), '0px')
    assert.match(await cards.first().locator('.mark').evaluate(el => getComputedStyle(el).fontFamily), /NeoDunggeunmo/)
    assert.ok(await cards.evaluateAll(items => items[4].offsetLeft > items[0].offsetLeft))
    await cards.last().scrollIntoViewIfNeeded()
    assert.equal(await frame.locator('.mystery svg').count(), 3)
    for (const i of [1, 2, 3]) {
      await cards.nth(i).click()
      const detail = await frame.locator('dialog[open]').innerText()
      if (i === 3) assert.match(detail, /선택형 대체 역사 · 스팀펑크/)
      for (const label of ['Deluxe Pack I', '무료 업데이트', '선제 콘텐츠', '독점 콘텐츠', '무료 테마']) assert.ok(detail.includes(label), label)
      await p.keyboard.press('Escape')
    }
    await cards.first().click()
    await frame.locator('dialog[open]').waitFor()
    await p.keyboard.press('Escape')
    await frame.locator('a[href="#updates"]').click()
    for (const version of ['0.31.0', '0.30.0']) {
      const mark = frame.getByText(version, { exact: true })
      await mark.evaluate(el => el.scrollIntoView({ block: 'center' }))
      assert.ok(await mark.evaluate(el => {
        const date = el.parentElement.querySelector('time')
        return el.scrollWidth <= el.clientWidth &&
          el.clientHeight <= parseFloat(getComputedStyle(el).lineHeight) + 1 &&
          date.getBoundingClientRect().top >= el.getBoundingClientRect().bottom
      }))
    }
    if (process.env.SHOT) await p.screenshot({ path: '/tmp/log-neon.png' })
    await frame.locator('.filters input').fill('혼합(계획)')
    assert.equal(await frame.locator('.entry').count(), 1)
    await frame.locator('.entry').click()
    await frame.locator('dialog[open]').waitFor()
    assert.match(await frame.locator('dialog').innerText(), /혼합\(계획\)/)
    await p.keyboard.press('Escape')
    await frame.locator('dialog').waitFor({ state: 'detached' })
    await p.setViewportSize({ width: 1150, height: 800 })
    await p.goto(base + '/roadmap.html')
    await p.locator('.launch').waitFor()
    if (process.env.SHOT) await p.screenshot({ path: '/tmp/hub.png' })
    assert.deepEqual(await p.locator('.path .mark').allTextContents(), Array.from({length:7}, (_,i)=>'1.'+i+'.0'))
    assert.equal(await p.locator('.path button.deluxe').count(), 3)
    assert.equal(await p.locator('.path article.mystery').count(), 3)
    assert.equal(
      await p.evaluate(() => window.HemiRelease.version),
      require('../package.json').version,
    )
    assert.equal(await p.locator('nav a:not(.rd-alone)').count(),2)
    assert.ok((await p.locator('.mark').allTextContents()).every(v=>/^1[.]/.test(v)))
    await p.locator('a[href="#updates"]').click()
    assert.equal(await p.locator('.mark').first().textContent(),'0.73.0')
    assert.equal(await p.locator(".milestone").nth(2).locator("details .mark").last().textContent(),"0.71.6")
    assert.ok((await p.locator('.mark').allTextContents()).every(v=>/^0[.]/.test(v)))
    await p.locator('input[type=search]').fill('1.7.8')
    assert.equal(
      await p.locator('.mark', { hasText: '0.55.11' }).isVisible(),
      true,
    )
    await p.fill('input[type=search]', '0.50.12')
    await p.locator('.mark', { hasText: '0.50.12' }).click()
    assert.match(await p.locator('dialog').innerText(), /1.7.3 업데이트 12/)
    await p.keyboard.press('Escape')
    await p.fill('input[type=search]', '0.3.2')
    assert.ok(await p.locator('.mark', { hasText: '0.48.0' }).count())
    await p.fill('input[type=search]', 'ZZZ-NoResults')
    await p.locator('.empty button').click()
    assert.equal(await p.locator('.entry:visible').count(), 73)
    await p.locator('.filters select').selectOption('We the People')
    assert.equal(await p.locator('.milestone').count(), 10)
    const group = p
      .locator('.milestone')
      .filter({ has: p.getByText('0.50.0', { exact: true }) })
    await group.locator('summary').click()
    assert.equal(await group.locator('details .entry:visible').count(), 12)
    assert.equal(
      await group.locator('details .mark').last().textContent(),
      '0.50.12',
    )
    if (process.env.SHOT) await p.screenshot({ path: '/tmp/hub-archive.png' })
    await p.goto(base+'/roadmap.html#archive')
    await p.locator('a[href="#updates"][aria-current="page"]').waitFor()
    await p.setViewportSize({ width: 375, height: 812 })
    for (const hash of ['updates', 'plan']) {
      await p.click('a[href="#' + hash + '"]')
      await p.locator('[aria-current=page][href="#' + hash + '"]').waitFor()
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      )
    }
    await p.evaluate(() => {
      localStorage.setItem('hemiLang', 'en')
      localStorage.setItem('hemiThemeMode', 'light')
    })
    await p.reload()
    await p.getByRole('heading', { name: 'Full Release 1.0', exact: true }).waitFor()
    if (process.env.SHOT) await p.screenshot({ path: '/tmp/hub-mobile.png' })
    await p.addInitScript(() => {
      window.hemicycleDesktop = { packagedVersion: '1.0.0' }
    })
    await p.goto(base + '/index.html')
    assert.equal(await p.locator('#homeVersion').innerText(), 'v1.0')
    await p.setViewportSize({ width: 1150, height: 800 })
    await p.goto(base + '/roadmap.html')
    await p.getByRole('heading', { name: 'Full Release 1.0', exact: true }).waitFor()
    assert.equal(
      await p.locator('.entry.current .stage').innerText(),
      'Released',
    )
    await p.click('a[href="#updates"]')
    await p.locator('.mark').first().click()
    assert.match(await p.locator('dialog').innerText(), /Responses to institutions and economic conditions/)
    assert.deepEqual(errors, [])
    console.log('Roadmap, history, archive, English and mobile passed')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
