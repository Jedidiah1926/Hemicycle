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
      for (const id of ['army', 'labor', 'ruling', 'press', 'court']) {
        m.D.groupTraits[id] = { priority: 0, secondary: 0, loyalty: 25 }
      }
      advanceNationDate(30)
      m.go('now')
    })
    await p.addLocatorHandler(
      p.locator('.hemi-dialog-overlay').last(),
      async () => {
        await p.locator('.hemi-dialog-overlay button').last().click()
      },
    )
    const click = (v) =>
      p.locator('[data-a="bargain"][data-v="' + v + '"]').click()
    await click('labor:offer')
    assert.equal(
      await p.evaluate(() => {
        const m = HemiKit.mods.links
        m.load(m.dump())
        m.go('now')
        return m.D.politics.labor.counter
      }),
      true,
    )
    await click('labor:reject')
    await click('army:reject')
    await click('ruling:reject')
    await click('press:accept')
    const r = await p.evaluate(() => {
      const { links: m, civil } = HemiKit.mods
      const strikes = civil.api
        .active()
        .filter((x) => x.kind === 'strike').length
      const history = m.D.groupHistory.length
      m.load(m.dump())
      const saved = m.D.groupHistory.length
      advanceNationDate(14)
      return {
        strikes,
        history,
        saved,
        results: ['labor', 'army', 'ruling', 'press', 'court'].map(
          (k) => m.D.politics[k].result,
        ),
        count: m.D.groupHistory.filter(
          (e) => e.id === 'labor' && e.kind === 'strike',
        ).length,
      }
    })
    assert.deepEqual(r.results, [
      'strike',
      'revolt',
      'purge',
      'deal',
      'walkout',
    ])
    assert.ok(r.strikes >= 1)
    assert.equal(r.saved, r.history)
    assert.equal(r.count, 1)
    assert.deepEqual(errors, [])
    await ctx.close()
    console.log('Group negotiations, save/load, expiry and four events passed')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
