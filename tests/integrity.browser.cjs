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
      HemiKit.mods.links.go('now')
    })
    await p.addLocatorHandler(
      p.locator('.hemi-dialog-overlay').last(),
      async () => p.locator('.hemi-dialog-overlay button').last().click(),
    )
    const root = p.locator('#integrityReport')
    await root.locator('summary').first().click()
    assert.match(await root.innerText(), /식량 생산 추정지수/)
    const food = await p.evaluate(() => {
      const {D,api}=HemiKit.mods.links
      const before=D.uncertain
      D.uncertain=true
      const actual=HemiEconomy.state.nat.foodIndex
      const report=api.governance().reports.find(r=>r.id==='food')
      D.uncertain=before
      return [actual,report.actual,HemiEconomy.state.nat.foodIndex]
    })
    assert.deepEqual(food,[100,100,100])
    const staff = root.locator('[data-set="d/integrity/cabinet/staff"]')
    await staff.fill('70')
    await staff.press('Tab')
    await p.waitForFunction(() => HemiKit.mods.links.D.integrity.cabinet.staff === 70)
    await root.evaluate(el => el.open = true)
    const level = root.locator('[data-set="d/integrity/election/level"]')
    await level.fill('90')
    await level.press('Tab')
    const initial = await p.evaluate(() => {
      const m = HemiKit.mods.links
      return [
        m.D.integrity.election.pending,
        m.D.integrity.election.published,
        HemiNews.state.articles.filter((a) => a.status === 'published').length,
      ]
    })
    assert.equal(initial[0], 14)
    assert.ok(initial[1] && initial[2])
    const result = await p.evaluate(() => {
      const m = HemiKit.mods.links
      const rng = gameSession.random
      try {
        gameSession.random = () => 0.1
        PopVote.renderLocal()
        document.getElementById('pvLocalDoDistrict').checked = true
        const a = m.D.integrity.election
        const voters = () => PopVote.getState().local.last.levels.flatMap(l=>l.results).reduce((sum,x)=>sum+x.voters,0)
        a.level=15
        PopVote.runLocal()
        const normal=voters()
        a.level=55
        PopVote.runLocal()
        const shortage=PopVote.getState().local.last.perception.incident
        const reduced=voters()
        a.level=90
        PopVote.runLocal()
        const incident = PopVote.getState().local.last.perception.incident
        const premature = m.D.integrityLog.some((e) => e.kind === 'confirmed')
        m.load(m.dump())
        advanceNationDate(14)
        return {
          incident, normal,reduced,shortage,
          premature,
          log: m.D.integrityLog,
          office: m.D.integrity.election,
        }
      } finally {
        gameSession.random = rng
      }
    })
    assert.equal(result.shortage.kind,'shortage')
    assert.ok(result.reduced>0 && result.reduced<result.normal)
    assert.equal(result.incident.kind, 'roll')
    assert.equal(result.premature, false)
    assert.equal(result.log.filter((e) => e.kind === 'confirmed').length, 1)
    assert.equal(result.office.finding, 'breach')
    await p.evaluate(() => HemiKit.mods.links.go('now'))
    await root.evaluate((el) => (el.open = true))
    await root.locator('[data-a="remedy"][data-v="election"]').click()
    assert.equal(
      await p.evaluate(() => HemiKit.mods.links.D.integrity.election.crisis),
      false,
    )
    const sentence = await p.evaluate(() => {
      const m = HemiKit.mods.links
      m.load(m.dump())
      advanceNationDate(65)
      return [m.D.integrity.election.staff, m.D.integrity.election.cases.length,
        m.D.integrityLog.some(e => e.kind === 'dismissal' && e.id === 'election')]
    })
    assert.deepEqual(sentence, [95, 0, true])
    const effects = await p.evaluate(()=>{
      const m=HemiKit.mods.links
      const initial=HemiEconomy.state.nat.debt
      const s=m.D.integrity
      for(const a of [s.treasury,s.audit]){a.level=98;a.burden=99}
      s.cabinet.pending=7
      advanceNationDate(1)
      return [s.treasury.disruption,HemiEconomy.state.nat.debt-initial,s.cabinet.pending]
    })
    assert.ok(effects[0]>0 && effects[1]>0 && effects[2]>7,JSON.stringify(effects))
    assert.deepEqual(errors, [])
    await ctx.close()
    console.log(
      'Election office, independent news, investigation, confirmation and remedy passed',
    )
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
