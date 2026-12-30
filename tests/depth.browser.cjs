const { chromium } = require('playwright'),
  assert = require('node:assert/strict')
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000'
;(async () => {
  const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium',
      headless: true,
    }),
    errors = []
  const open = async () => {
    const ctx = await browser.newContext({
      viewport: { width: 1400, height: 950 },
    })
    await ctx.route('https://fonts.g*/**', (r) => r.abort())
    const p = await ctx.newPage()
    p.setDefaultTimeout(15000)
    p.on('pageerror', (e) => errors.push(e.message))
    return { ctx, p }
  }
  const ready = (p) =>
      p.waitForFunction(
        () =>
          typeof activeSlotId !== 'undefined' &&
          activeSlotId &&
          !document.getElementById('hemiLoad'),
        null,
        { timeout: 60000 },
      ),
    frame = (p) => p.frameLocator('#settingsPanelLayer iframe')
  try {
    const { ctx, p } = await open()
    await p.goto(base + '/main.html')
    await p.evaluate(() => startFromPresetOnBoot('builtin:korea'))
    await ready(p)
    await p.waitForTimeout(700)
    await p.evaluate(() => openSettingsPanel('play'))
    const f = frame(p)
    await f.locator('#playScopeGame.active').waitFor()
    const panel = f.locator('#simulationDepth')
    await panel.waitFor()
    assert.equal(
      await panel.locator('[aria-pressed=true][data-level=full]').count(),
      5,
    )
    for (const [field, level] of Object.entries({
      economy: 'auto',
      politics: 'guided',
      administration: 'auto',
      diplomacy: 'guided',
      military: 'auto',
    }))
      await panel
        .locator('[data-depth=' + field + '][data-level=' + level + ']')
        .click()
    await p.evaluate(() => closeSettingsPanel())
    await p.evaluate(() => {
      const check = (c, k) => {
        if (!c) throw Error(k)
      }
      const play = HemiPlay
      const snapshot = JSON.parse(JSON.stringify(getAppState()))
      check(snapshot.ui.play.depth_politics === 'guided', 'persisted')
      play.load({ depth_military: 'wrong' })
      check(
        play.depth('economy') === 'full' && play.depth('military') === 'full',
        'invalid depth',
      )
      setAppState(snapshot)
      check(
        play.depth('economy') === 'auto' && play.depth('politics') === 'guided',
        'restore',
      )
      HemiEconomy.ensureInit()
      switchSubTab('economy', 'overview')
      const E = HemiEconomy.state
      E.settings.indep = false
      E.nat.rate = 39
      const before = E.turn
      HemiEconomy.runTurns(1)
      check(
        E.turn === before + 1 && !E.settings.indep && E.nat.rate !== 39,
        'rate automation',
      )
      const m = HemiKit.mods.links
      const x = m.D.integrity.court
      x.level = 60
      m.D.groups.ally = true
      for (const id of ['army', 'ruling', 'ally', 'bureau']) {
        m.D.groupTraits[id] = { priority: 5, secondary: 5 }
        m.D.politics[id] = { hard: 70, waiting: 13 }
      }
      const tick = (days) =>
        m.def.day({
          days,
          before: HemiKit.nowKey(),
          now: HemiKit.keyAdd(HemiKit.nowKey(), days),
          months: 0,
        })
      tick(1)
      check(x.pending === 13, 'auto audit ' + x.pending)
      check(
        m.D.politics.bureau.result === 'deal' &&
          m.D.politics.army.result === 'deal',
        'auto demands',
      )
      check(
        m.D.politics.ally.waiting === 12 && m.D.politics.ruling.waiting === 12,
        'manual demands',
      )
      tick(13)
      check(
        x.finding === 'fixed' && x.cases.length,
        'independent investigation',
      )
      check(document.querySelector('[data-brief-military=auto]'), 'military')
      check(
        document.querySelector('[data-brief-diplomacy=guided]'),
        'foreign affairs',
      )
    })
    assert.ok(await p.locator('[data-brief-economy=auto]').count())
    await p.evaluate(() => HemiPlay.setOwn('depth_economy', 'guided'))
    const input = p
      .locator('[data-brief-economy=guided] [data-path="spend.admin"]')
      .first()
    await input.fill('4')
    await input.press('Tab')
    assert.equal(
      await p.evaluate(() => {
        const E = HemiEconomy.state
        return (E.draft || E).spend.admin
      }),
      4,
    )
    await p.evaluate(() => HemiPlay.setOwn('depth_economy', 'full'))
    assert.equal(
      await p.locator('#contentEcoOverview [data-brief-economy]').count(),
      0,
    )
    assert.deepEqual(errors, [])
    await ctx.close()
    console.log(
      'Five independent levels, overrides, fallback, decisions and save round-trip passed',
    )
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
