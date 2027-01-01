// Long runs of the real economy screen, before and after, and with one coefficient changed at a time.
//   node tools/empirical/simulate.cjs OLD_CORE.js [--write]
// OLD_CORE.js is the engine to compare with: git show <commit>:js/election-core.js > /tmp/old.js
// Same presets, seeds, and quarters in every variant, independent central bank, nobody changing the budget.
'use strict'
const fs = require('node:fs'), path = require('node:path'), http = require('node:http')
const { chromium } = require('playwright')
const root = path.join(__dirname, '../..'), YEARS = 100, SEEDS = 12
const old = process.argv[2]
const text = fs.readFileSync(path.join(root, 'js/election-core.js'), 'utf8')
// The bundle keeps the exported object, so a variant changes it before the page reads anything.
const change = (js) => text + `;(()=>{const v=HemiElection.empirical.values;${js}})();`
const variants = {
  previous: fs.readFileSync(old, 'utf8'), shipped: text,
  'unemployment return as before (0.8)': change('v.jobsReturn=.8'),
  'money as before (0.45 above 2)': text.replace('moneyInflation(m - pot)', '.45 * (m - pot - 2)'),
  'potential growth as before (1.6)': change('v.ageGrowth.intercept=1.6;v.ageGrowth.slope=0'),
  'unemployment return -50%': change('v.jobsReturn*=.5'), 'unemployment return +50%': change('v.jobsReturn*=1.5'),
  'money -50%': change('for(const k in v.moneyPrices)v.moneyPrices[k]*=.5'), 'money +50%': change('for(const k in v.moneyPrices)v.moneyPrices[k]*=1.5'),
  'age slope -50%': change('v.ageGrowth.slope*=.5'), 'age slope +50%': change('v.ageGrowth.slope*=1.5'),
  // The size of the cycle was picked from this grid: closest to annual growth in five countries, 1970-2007.
  ...Object.fromEntries([1, 1.5, 1.75, 2.25, 2.6, 3].map((x) => [x === 1.5 ? 'cycle as before (1.5)' : `cycle ${x}`, change(`v.cycle=${x}`)])),
}
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' }
const server = http.createServer((q, r) => {
  const name = decodeURIComponent(new URL(q.url, 'http://x').pathname), file = path.join(root, name)
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return r.writeHead(404).end()
  const body = name === '/js/presets.js' ? fs.readFileSync(path.join(root, 'presets-archive/list.js'), 'utf8') + '\n' + fs.readFileSync(file, 'utf8') : fs.readFileSync(file)
  r.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' }).end(body)
})
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2 }
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))) }
const ac = (a) => { const m = mean(a), v = mean(a.map((x) => (x - m) ** 2)); return mean(a.slice(1).map((x, i) => (x - m) * (a[i] - m))) / v }
;(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const base = 'http://127.0.0.1:' + server.address().port
  const browser = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {})
  const out = []
  const jobs = ['builtin:korea', 'builtin:usa', 'builtin:japan'].flatMap((p) => Object.keys(variants).map((v) => [p, v]))
  const work = async () => {
    for (let job; (job = jobs.shift());) {
      const [preset, name] = job, ctx = await browser.newContext()
      await ctx.route('https://**/*', (r) => r.abort())
      await ctx.route('**/election-core.js*', (r) => r.fulfill({ body: variants[name], contentType: 'text/javascript' }))
      const page = await ctx.newPage()
      await page.goto(base + '/index.html')
      await page.evaluate((id) => sessionStorage.setItem('hemiBootPresetId', id), preset)
      await page.goto(base + '/main.html')
      await page.waitForFunction(() => typeof activeSlotId !== 'undefined' && (activeSlotId || unsavedPlay) && !document.getElementById('hemiLoad'), null, { timeout: 60000 })
      const runs = await page.evaluate(({ YEARS, SEEDS }) => {
        HemiEconomy.ensureInit()
        const play = (seed, shock) => {
          let s = seed * 7919 + 1
          const random = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296
          const e = JSON.parse(JSON.stringify(HemiEconomy.state)), years = []; let output = 0
          e.unit = 'quarter'; e.settings.indep = true
          if (shock) { e.wave = -9; e.cost = 6 } // deepest slump and cost shock the engine allows
          for (let t = 0; t < YEARS * 4; t++) { HemiEconomy.step(e, seed ? random : null); e.turn++; output += e.nat.gdp; if (t % 4 === 3) { years.push([e.nat.growth, e.nat.infl, e.nat.unemp, e.nat.debt, output]); output = 0 } }
          return years
        }
        // JSON would turn NaN and Infinity into null
        return [...Array.from({ length: SEEDS }, (_, i) => play(i)), play(0, true)].map((r) => r.map((y) => y.map((x) => Number.isFinite(x) ? x : 'x')))
      }, { YEARS, SEEDS })
      await ctx.close()
      const shock = runs.pop(), calm = runs.shift()
      const bad = runs.filter((r) => r.flat().includes('x')).length, col = (r, k, n = 30) => r.slice(0, n).map((y) => y[k])
      const row = { preset, variant: name, runs: runs.length, runs_overflowed: bad }
      for (const [k, label] of ['growth', 'inflation', 'unemployment'].entries()) {
        row[label + '_mean'] = mean(runs.flatMap((r) => col(r, k))); row[label + '_sd'] = median(runs.map((r) => sd(col(r, k)))); row[label + '_autocorrelation'] = median(runs.map((r) => ac(col(r, k))))
      }
      // Year on year, as national accounts measure it. The first two years settle.
      const annual = runs.map((r) => r.slice(2, 32).map((y, i) => 100 * (y[4] / r[i + 1][4] - 1)))
      row.annual_growth_sd = mean(annual.map(sd)); row.contraction_share = mean(annual.flat().map((x) => x < 0 ? 1 : 0))
      for (const y of [10, 50, 100]) { const d = runs.map((r) => r[y - 1][3]); row[`debt_median_year${y}`] = d.includes('x') ? (d.filter((x) => x === 'x').length > d.length / 2 ? 'overflow' : median(d.map((x) => x === 'x' ? Infinity : x))) : median(d) }
      const u = (r, y) => r[y - 1][2]
      row.slump_unemployment_peak = Math.max(...Array.from({ length: 10 }, (_, i) => u(shock, i + 1) - u(calm, i + 1)))
      for (const y of [5, 10]) row[`slump_unemployment_left_year${y}`] = u(shock, y) - u(calm, y)
      out.push(row)
    }
  }
  await Promise.all([work(), work(), work(), work()])
  await browser.close(); server.close()
  const order = Object.keys(variants); out.sort((a, b) => a.preset.localeCompare(b.preset) || order.indexOf(a.variant) - order.indexOf(b.variant))
  const show = (v) => typeof v === 'number' ? (Number.isInteger(v) ? v : Math.abs(v) > 1e6 ? v.toExponential(1) : +v.toFixed(3)) : v
  const goal = JSON.parse(fs.readFileSync(path.join(root, 'docs/evidence/empirical/estimates.json'), 'utf8')).benchmarks.cycle
  for (const [years, want] of Object.entries(goal)) console.log(years, JSON.stringify(want), order.filter((v) => /cycle|shipped|previous/.test(v)).map((v) => {
    const q = out.filter((r) => r.variant === v), gap = (k, w) => (mean(q.map((r) => r[k])) / w - 1) ** 2
    return `${v}: ${(gap('annual_growth_sd', want.growth_sd) + gap('contraction_share', want.contraction_share)).toFixed(3)}`
  }).join(', '))
  const csv = [Object.keys(out[0]).join(','), ...out.map((r) => Object.values(r).map(show).join(','))].join('\n') + '\n'
  console.log(csv)
  if (process.argv.includes('--write')) fs.writeFileSync(path.join(root, 'docs/evidence/empirical/long-run.csv'), csv)
})().catch((e) => { console.error(e); process.exit(1) })
