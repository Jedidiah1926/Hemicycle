const { chromium } = require('playwright'),
  assert = require('node:assert/strict')
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--no-sandbox'],
  })
  try {
    const p = await browser.newPage(),
      errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto(
      (process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000') + '/main.html',
    )
    await p.evaluate(() => startFromPresetOnBoot('builtin:korea'))
    await p.waitForFunction(() => !!activeSlotId && parties.length > 3)
    await p.waitForTimeout(900)
    const result = await p.evaluate(async () => {
      const check = (cond, key) => {
        if (!cond) throw Error(key)
      }
      for (const [id, v] of Object.entries({
        nationDateYear: 2024,
        nationDateMonth: 1,
        nationDateDay: 1,
      }))
        document.getElementById(id).value = v
      updateDispInfoBar()
      document
        .querySelectorAll('[name=elecTarget]')
        .forEach((el) => (el.checked = el.value === 'house'))
      document.getElementById('elecModeDistrict').checked = true
      document.getElementById('elecModeProportional').checked = true
      setElecCountMode('auto')
      const list = parties.filter((p) => partyRunsInChamber(p, 'house'))
      for (const [i, party] of list.entries())
        simState.elecStore.house[party.id] = {
          prob: [40, 35, 25][i] || 0,
          err: 0,
        }
      const incumbent = list.find((x) => HemiKit.isGov(x))
      check(incumbent, 'missing governing party')
      incumbent.fraudAttempt = {
        chamber: 'house',
        boostPct: 2,
        catchChance: 0,
        manualCatch: true,
        riggedDistricts: [],
      }
      const count = elecRun(false)
      elecFinishNow()
      await count
      const { links: m, civil } = HemiKit.mods
      check(
        m.D.costs.filter((e) => ['fraud', 'exposed'].includes(e.kind))
          .length === 1,
        'fraud event',
      )
      const protest = civil.api.start({ kind: 'rally', name: 'Test' })
      civil.api.respond(protest, 'disperse')
      check(
        m.D.costs.filter((e) => e.kind === 'crackdown').length === 1,
        'dispersal',
      )
      m.D.groupTraits.ruling = { priority: 0, secondary: 0, loyalty: 5 }
      advanceNationDate(30)
      m.def.on.bargain('ruling:reject')
      check(
        m.D.costs.some((e) => e.kind === 'purge'),
        'purge ' + JSON.stringify(m.D.politics.ruling),
      )
      simState.cabinetMembers.push({
        id: 'test40',
        name: 'Test',
        position: 'Test',
      })
      m.go('now')
      return m.api.governance().costs
    })
    assert.ok(result.coercion > 0)
    p.setDefaultTimeout(8000)
    await p.addLocatorHandler(
      p.locator('.hemi-dialog-overlay').last(),
      async () => p.locator('.hemi-dialog-overlay button').last().click(),
    )
    const mark = p.locator(
      '#contentLinks [data-a="patronage"][data-v="cm:test40"]',
    )
    await mark.evaluate((b) => (b.closest('details').open = true))
    await mark.click()
    const after = await p.evaluate(() => {
      const m = HemiKit.mods.links
      m.def.on.patronage('cm:test40')
      const state = JSON.parse(JSON.stringify(getAppState()))
      setAppState(state)
      const n = m.D.costs.filter((e) => e.kind === 'patronage').length
      advanceNationDate(180)
      return [n, m.api.governance().costs, m.D.costs.map((e) => e.age)]
    })
    assert.equal(after[0], 1)
    assert.ok(
      after[1].administration > 0 &&
        after[1].succession > 0 &&
        after[1].legitimacy > 0,
      JSON.stringify(after),
    )
    assert.deepEqual(errors, [])
    console.log(
      'Election, dispersal, purge, appointment, save/load and delayed costs passed',
    )
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
