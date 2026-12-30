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
    if (process.env.BASELINE_CORE) await ctx.route('**/election-core.js*', r =>
      r.fulfill({path:process.env.BASELINE_CORE, contentType:'application/javascript'}))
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
      HemiEconomy.ensureInit()
    })
    return { ctx, p }
  }
  try {
    for (const preset of ['builtin:korea','builtin:usa','builtin:japan']) {
      const {ctx,p} = await open(preset)
      const results = await p.evaluate(baseline => {
        const runs=[]
        for (const [unit,n] of [['quarter',4],['year',1],['month',12]]) {
          for(let seed=0;seed<5;seed++){
            let s=seed
            const random=()=> (s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296
            const e=JSON.parse(JSON.stringify(HemiEconomy.state))
            e.unit=unit
            e.settings.indep=true
            const a=e.nat
            const start=a.gdp
            for(let t=0;t<30*n;t++){
              HemiEconomy.step(e,seed?random:null)
              e.turn++
              if(!baseline && !(Number.isFinite(a.foodIndex) && a.foodIndex>0)) throw Error('Invalid food index')
              if(![a.gdp,a.growth,a.infl,a.unemp,a.debt].every(Number.isFinite)||a.gdp<=0||a.debt<0||a.unemp<0||a.unemp>100) throw Error([unit,seed,t,JSON.stringify(a)].join(' '))
            }
            runs.push([unit,seed,...[100*((a.gdp/start)**(1/30)-1),a.infl,a.unemp,a.debt].map(x=>+x.toFixed(2))])
          }
        }
        return runs
      }, Boolean(process.env.BASELINE_CORE))
      const stable=results.filter(r=>r[1]===0)
      for(const r of stable){
        assert.ok(Math.abs(r[2]-stable[0][2])<0.5 && Math.abs(r[3]-stable[0][3])<1)
        assert.ok(r[2]>-2 && r[2]<6 && r[3]>-3 && r[3]<10 && r[4]<20 && r[5]<300)
      }
      console.log(preset,JSON.stringify(results))
      await ctx.close()
    }
    assert.deepEqual(errors,[])
  } finally { await browser.close() }
})().catch(e=>{ console.error(e);process.exitCode=1 })
