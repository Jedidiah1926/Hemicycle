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
      // 아무도 예산을 고치지 않는 100년에도 수치가 끝없이 커지지 않는다. 중간에 저장했다 불러와도, uNorm이 없는 예전 세이브로 시작해도 이어진다
      if (!process.env.BASELINE_CORE) {
        const century = await p.evaluate(() => {
          const play = (e, seed, from, to, reload) => {
            let s = seed
            const random = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296
            for (let t = from; t < to; t++) { if (t === reload) e = JSON.parse(JSON.stringify(e)); HemiEconomy.step(e, random); e.turn++ }
            return e
          }
          const start = () => { const e = JSON.parse(JSON.stringify(HemiEconomy.state)); e.unit = 'quarter'; Object.values(e.dist).forEach(d => { delete d.uNorm }); return e }
          const key = e => JSON.stringify([e.nat, e.dist])
          const runs = [1, 2, 3].map(seed => play(start(), seed, 0, 400).nat)
          const first = start(), before = Object.values(first.dist)[0].unemp
          play(first, 9, 0, 1)
          return { runs: runs.map(n => [n.gdp, n.infl, n.unemp, n.debt, n.yield]), same: key(play(start(), 5, 0, 80)) === key(play(start(), 5, 0, 80, 37)), jump: Math.abs(Object.values(first.dist)[0].unemp - before) }
        })
        for (const run of century.runs) assert.ok(run.every(x => x === undefined || Number.isFinite(x)) && run[0] > 0 && run[2] >= 0 && run[2] < 40, JSON.stringify(run))
        assert.ok(century.same, '저장했다 불러오면 결과가 달라진다')
        assert.ok(century.jump < 2, `예전 세이브의 첫 분기 실업률이 ${century.jump}%p 움직였다`)
        console.log(preset, '100년', JSON.stringify(century))
      }
      await ctx.close()
    }
    assert.deepEqual(errors,[])
  } finally { await browser.close() }
})().catch(e=>{ console.error(e);process.exitCode=1 })
