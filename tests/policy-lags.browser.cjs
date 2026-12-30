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
    )
  try {
    const { ctx, p } = await open()
    await p.goto(base + '/main.html')
    await p.evaluate(() => startFromPresetOnBoot('builtin:korea'))
    await ready(p)
    const result = await p.evaluate(() => {
      HemiEconomy.ensureInit()
      switchSubTab('economy', 'overview')
      const e = HemiEconomy.state
      e.settings.indep = false
      e.spend.admin += 1
      e.taxes.income += 1
      HemiEconomy.runTurns(1)
      const saved = JSON.parse(JSON.stringify(getAppState()))
      const before = JSON.stringify(e.policyMemory)
      setAppState(saved)
      const after = JSON.stringify(HemiEconomy.state.policyMemory)
      const m = HemiKit.mods.links
      m.go('all')
      const undated = document.querySelector(
        '[data-policy-context]',
      )?.textContent
      document.getElementById('nationNameInput').value='가상국'
      for (const [key, v] of Object.entries({ Year: 2000, Month: 1, Day: 1 }))
        document.getElementById('nationDate' + key).value = v
      updateDispInfoBar()
      m.go('all')
      const label = document.querySelector('[data-policy-context]')?.textContent
      delete saved.economy.policyMemory
      setAppState(saved)
      return {
        undated,
        nation: document.getElementById('nationNameInput').value,
        day: HemiKit.nowKey(),
        before,
        after,
        label,
        legacy: HemiEconomy.state.policyMemory,
      }
    })
    assert.equal(result.before, result.after)
    assert.ok(JSON.parse(result.before).spending[0] > 0)
    assert.ok(JSON.parse(result.before).taxation[0] < 0)
    assert.deepEqual(result.legacy.spending, [0, 0])
    assert.match(result.undated,/실업률 반응/)
    assert.equal(result.label,result.undated)
    assert.deepEqual(errors, [])
    console.log('Policy persistence, legacy migration and state context passed')
    await ctx.close()
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
