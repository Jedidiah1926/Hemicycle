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
    await p.evaluate(() => {
      const m = HemiKit.mods.links
      const check = (v, key) => {
        if (!v) throw Error(key)
      }
      const E = HemiEconomy.state
      E.spend.admin = 1.5
      const total = HemiEconomy.budget().totalSpend
      m.api.governance()
      check(Math.abs(m.D.integrity.election.coverage - 50) < 0.01, 'fiscal')
      check(HemiEconomy.budget().totalSpend === total, 'double counting')
      HemiPlay.setOwn('econ', false)
      m.api.governance()
      check(m.D.integrity.election.coverage === undefined, 'disabled economy')
      HemiPlay.setOwn('econ', true)
      E.spend.admin = 3
      setPmDirectElectionEnabled(true)
      simState.presElectionMode = 'runoff'
      runPresidentialElection()
      m.go('now')
    })
    const panel = p.locator('#commissionReport')
    await panel.locator('summary').first().click()
    await panel.locator('[data-a="rejectVote"]').first().click()
    const proof = await p.evaluate(() => {
      const m = HemiKit.mods.links
      const check = (v, key) => {
        if (!v) throw Error(key)
      }
      const tick = (days) =>
        m.def.day({
          days,
          before: HemiKit.nowKey(),
          now: HemiKit.keyAdd(HemiKit.nowKey(), days),
          months: 0,
        })
      check(m.api.lastBallot('president').state === 'refused', 'rejection')
      tick(14)
      const b = m.api.lastBallot('president')
      check(
        b.rally &&
          HemiKit.mods.civil.api.active().some((x) => x.id === b.rally),
        'rally',
      )
      m.def.on.acceptVote(b.id)
      check(
        !HemiKit.mods.civil.api.active().some((x) => x.id === b.rally),
        'settlement',
      )
      m.def.on.sueVote(b.id)
      tick(21)
      check(b.review.status === 'upheld', 'clean')
      const rng = gameSession.random
      try {
        for (const office of ['president', 'pm', 'local']) {
          m.D.integrity.election.level = 95
          gameSession.random = () => 0.1
          if (office === 'local') {
            PopVote.renderLocal()
            document.getElementById('pvLocalDoDistrict').checked = true
            PopVote.runLocal()
          } else if (office === 'president') runPresidentialElection()
          else runPmElection()
          const ballot = m.api.lastBallot(office)
          check(ballot?.incident?.kind === 'roll', office + ' incident')
          m.def.on.sueVote(ballot.id)
          tick(10)
          setAppState(JSON.parse(JSON.stringify(getAppState())))
          check(m.api.lastBallot(office).review.days === 11, office + ' reload')
          tick(11)
          const result = () =>
            office === 'local'
              ? PopVote.getState().local.last
              : office === 'president'
                ? simState.presElectionLastResult
                : simState.pmElectionLastResult
          check(result().perception.voided, office + ' void')
          check(
            m.api.lastBallot(office).review.status === 'voided',
            office + ' verdict',
          )
          const oldCount = simState.presElectionRecords.length
          if (office === 'local') {
            PopVote.applyLocal(result().id)
            check(!result().applied, 'void local result applied')
          } else {
            if (office === 'pm') applyPmElectionWinner()
            else applyPresidentialWinner()
            check(
              simState.presElectionRecords.length === oldCount,
              'void winner applied',
            )
          }
          m.def.on.remedy('election')
          m.D.integrity.election.level = 10
          m.def.on.repeatVote(ballot.id)
          check(
            m.api.lastBallot(office).replaces === ballot.id &&
              !result().perception.voided,
            office + ' repeat',
          )
        }
      } finally {
        gameSession.random = rng
      }
      return m.D.ballots.map((x) => x.kind)
    })
    console.log(proof)
    assert.deepEqual(errors, [])
    await ctx.close()
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
