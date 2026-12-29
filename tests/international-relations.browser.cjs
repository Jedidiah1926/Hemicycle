const { chromium } = require('playwright'),
  assert = require('node:assert/strict')
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000'
;(async () => {
  const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium',
      headless: true,
    }),
    errors = []
  const open = async (preset) => {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 950 },
    })
    await ctx.route('https://fonts.g*/**', (r) => r.abort())
    const p = await ctx.newPage()
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto(base + '/index.html')
    await p.evaluate(
      (id) => sessionStorage.setItem('hemiBootPresetId', id),
      preset,
    )
    await p.goto(base + '/main.html')
    await p.waitForFunction(
      () =>
        typeof activeSlotId !== 'undefined' &&
        (activeSlotId || unsavedPlay) &&
        !document.getElementById('hemiLoad'),
      null,
      { timeout: 60000 },
    )
    return { ctx, p }
  }
  try {
    const { ctx, p } = await open('builtin:korea')
    p.setDefaultTimeout(6000)
    await p.addLocatorHandler(
      p.locator('.hemi-dialog-overlay').last(),
      async () => {
        await p.locator('.hemi-dialog-overlay button').last().click()
      },
    )
    const openWorld = () => p.evaluate(() => switchSubTab('world', 'ranking'))
    const active = () =>
      p.evaluate(() =>
        HemiKit.mods.links.api
          .governance()
          .groups.filter((g) => g.category === 'external' && g.active)
          .map((g) => g.id),
      )
    const field = (key) => p.locator('#contentRanking [data-rf="' + key + '"]')
    await openWorld()
    assert.deepEqual(await active(), [])
    await field('defenseBloc').check()
    assert.deepEqual(await active(), ['ally'])
    await field('defenseBloc').uncheck()
    await field('relation').first().selectOption('overlord')
    await field('relation').nth(1).selectOption('war')
    await field('relation').nth(2).selectOption('ally')
    await field('investor').first().check()
    await field('memberships').fill('UN, WTO')
    await field('memberships').press('Tab')
    const all = ['suzerain', 'ally', 'enemy', 'org', 'capital']
    assert.deepEqual(await active(), all)
    await p.evaluate(() =>
      setAppState(JSON.parse(JSON.stringify(getAppState()))),
    )
    assert.deepEqual(await active(), all)
    await p.evaluate(() => HemiKit.mods.links.go('now'))
    assert.match(await p.locator('#contentLinks').textContent(), /UN, WTO/)
    await openWorld()
    await field('relation').first().selectOption('subject')
    await field('relation').nth(1).selectOption('neutral')
    await field('relation').nth(2).selectOption('')
    await field('investor').first().uncheck()
    await field('memberships').fill('')
    await field('memberships').press('Tab')
    assert.deepEqual(await active(), [])
    assert.deepEqual(errors, [])
    await ctx.close()
    console.log('External groups, treaty, save/load and withdrawal passed')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
