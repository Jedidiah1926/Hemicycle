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
    await p.evaluate(() => {
      ;[
        ['nationDateYear', 2024],
        ['nationDateMonth', 1],
        ['nationDateDay', 1],
      ].forEach(([i, v]) => {
        document.getElementById(i).value = v
      })
      updateDispInfoBar()
      const K = HemiKit,
        M = K.mods
      HemiEconomy.ensureInit()
      M.politicians.D.on = true
      M.civil.def.on.seedOrg()
      K.areas().forEach((a) => M.localgov.api.make(a))
      M.court.def.on.fill()
      K.realParties().forEach((x) => HemiPartyPolitics.own(x))
    })
    return { ctx, p }
  }
  try {
    const { ctx, p } = await open('builtin:korea')
    p.setDefaultTimeout(6000)
    await p.evaluate(() => {
      document
        .querySelectorAll('.hemi-dialog-overlay button')
        .forEach((b) => b.click())
      const m = HemiKit.mods.links
      m.D.powerModel = 'personal'
      m.D.groupTraits.insiders = {
        loyalty: 95,
        priority: 95,
        secondary: 95,
        organization: 90,
      }
      m.go('now')
    })
    await p.addLocatorHandler(
      p.locator('.hemi-dialog-overlay').last(),
      async () => p.locator('.hemi-dialog-overlay button').last().click(),
    )
    const panel = p.locator('#successionPanel')
    await panel.locator('summary').first().click()
    const name = panel.locator(
      '[data-set="d/transition/leaders/insiders/name"]',
    )
    await name.evaluate((el) => {
      el.closest('details').open = true
    })
    await name.fill('Lee')
    await name.press('Tab')
    assert.equal(
      await p.evaluate(
        () => HemiKit.mods.links.D.transition.leaders.insiders.name,
      ),
      'Lee',
    )
    await panel.evaluate((el) => (el.open = true))
    await panel.locator('[data-a="succession"]').click()
    const results = await p.evaluate(() => {
      const m = HemiKit.mods.links
      const check = (v, key) => {
        if (!v) throw Error(key)
      }
      check(m.D.transition.phase === 'contest', 'begin')
      m.D.transition.nominee = 'insiders'
      advanceNationDate(10)
      m.load(m.dump())
      check(m.D.transition.days === 20, 'restore')
      advanceNationDate(20)
      check(
        [simState.president, simState.pm, simState.collectiveChair].some(
          (x) => x?.name === 'Lee',
        ),
        'transfer ' + JSON.stringify(m.D.transition.history),
      )
      const s = m.D.transition
      m.D.groupTraits.army = {
        loyalty: 0,
        organization: 100,
        priority: 0,
        secondary: 0,
      }
      Object.assign(s, { cooldown: 0, phase: 'plot', days: 1 })
      advanceNationDate(1)
      check(
        HemiCoup.junta && simState.president.name === HemiCoup.junta.chairName,
        'junta ' + JSON.stringify(s.history),
      )
      const count = HemiCoup.log.length
      m.api.coupOutcome(false)
      m.api.coupOutcome(false)
      check(s.phase === 'war', 'failed coup war')
      s.balance = 1
      s.days = 1
      advanceNationDate(1)
      check(
        !HemiCoup.junta &&
          !simState.president.name &&
          !simState.pm.name &&
          !parties.some((p) => p.isRuling),
        'collapse',
      )
      check(HemiCoup.log.length === count, 'duplicate')
      return s.history.map((e) => e.kind)
    })
    console.log(results)
    assert.deepEqual(errors, [])
    await ctx.close()
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
