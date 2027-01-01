// 세계지도 그리기 성능 — 같은 지도와 같은 카메라 움직임으로 두 판(또는 두 그리기 방식)을 견준다.
//   PERF_URLS="base=http://127.0.0.1:8212,after=http://127.0.0.1:8202" node tests/perf/map-render.cjs [--sizes 100,1000] [--rounds 3] [--engines auto,canvas] [--load] [--out 파일]
//   값: 평균/P95/P99(ms) cpu=한 프레임에 브라우저 전체가 쓴 프로세서 시간(ms). 그리기는 다른 스레드에서도 일어나므로 함께 본다
//   --load: 프로세서 코어마다 계산을 하나씩 돌리면서 잰다 (병행 실행). --gpu: 브라우저가 가진 WebGL을 쓴다 (없으면 소프트웨어)
// 지도는 공간 엔진의 시험용 격자(frontend/src/core/geography/fixtures.ts)다. 실제 지리가 아니다.
// 게임 전체를 연 화면에서 재며, 프레임은 카메라를 옮긴 때부터 다음 프레임이 시작될 때까지의 시간이다 (최소 약 16.7ms)
const { launch, newPage, retained, urls } = require('./lib.cjs')
const { Worker } = require('node:worker_threads'), fs = require('node:fs'), os = require('node:os')
const opt = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] }, flag = (k) => process.argv.includes('--' + k)
const SIZES = { 100: [10, 10], 1000: [40, 25], 5000: [100, 50], 10000: [125, 80], 50000: [250, 200] }
const sizes = opt('sizes', '100,1000,5000,10000').split(',').map(Number), rounds = +opt('rounds', 3), engines = opt('engines', 'auto').split(',')
const PHASES = ['panWide', 'panNear', 'zoom', 'zoomStep', 'layer', 'simulate']
const sum = (l) => { const s = [...l].sort((a, b) => a - b), at = (q) => +s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)].toFixed(1); return { n: s.length, mean: +(s.reduce((a, b) => a + b, 0) / s.length).toFixed(1), p50: at(0.5), p95: at(0.95), p99: at(0.99), max: at(1), over120: s.filter((v) => v > 120).length } }

async function measure(browser, target, engine, n, preset) {
  const { ctx, page: p, cdp, errors } = await newPage(browser, target.url, { theme: 'dark', viewport: { width: 1440, height: 900 } })
  await p.goto(target.url + '/main.html')
  await p.waitForFunction(() => !!window.HemiWorldMap && !document.getElementById('hemiLoad'), null, { timeout: 60000 })
  await p.evaluate((e) => { createNamedSlotFromCurrentState('지도 성능'); [['nationDateYear', 2024], ['nationDateMonth', 1], ['nationDateDay', 1]].forEach(([i, v]) => { document.getElementById(i).value = v }); updateDispInfoBar(); HemiEconomy.ensureInit(); window.HemiMapView?.setEngine?.(e); switchMainTab('world'); switchSubTab('world', 'worldmap'); window.frame = () => new Promise((r) => requestAnimationFrame(r)); window.settle = async () => { await frame(); await HemiWorldMap.ready?.(); await frame(); await frame() } }, engine)
  const empty = await retained(cdp)
  const bcdp = await browser.newBrowserCDPSession(), cpuNow = async () => (await bcdp.send('SystemInfo.getProcessInfo')).processInfo.reduce((m, x) => m + x.cpuTime, 0) * 1000
  const r = await p.evaluate(async ({ preset, n }) => {
    const id = HemiHistory.ranking.rows.map((v) => String(v.id)), out = {}
    const own = {}; for (const [k, v] of Object.entries(preset.worldMap.owners)) own[k] = id[+v.slice(1) % id.length]
    const data = { ...preset, worldMap: { ...preset.worldMap, owners: own } }
    await frame()
    let t = performance.now(); HemiWorldMap.importData(data); out.import = performance.now() - t; HemiWorldMap.show(); await settle(); out.load = performance.now() - t
    const [x, y, w, h] = preset.district.svgMap.viewBox.split(' ').map(Number), W = HemiWorldMap
    window.benchData = data
    window.steps = n > 5000 ? 40 : 60
    const run = async (f) => { const l = []; let last = await frame(); for (let i = 0; i < steps; i++) { f(i / steps); const now = await frame(); l.push(now - last); last = now } return l }
    const pan = (z) => (t) => W.center(x + w * (0.3 + 0.4 * t), y + h * (0.5 + 0.15 * Math.sin(t * 6)), z)
    const repeat = async (f) => { const l = []; for (let i = 0; i < 6; i++) { const t = performance.now(); f(i); await settle(); l.push(performance.now() - t) } return l }
    window.phases = {
      panWide: () => run(pan(1)), panNear: () => run(pan(6)),
      zoom: () => run((t) => W.center(x + w / 2, y + h / 2, Math.exp(Math.sin(t * Math.PI) * Math.log(16)))),
      zoomStep: () => repeat((i) => W.center(x + w / 2, y + h / 2, i % 2 ? 1 : 4)), // 확대 한 번에 화면이 선명하게 다시 그려질 때까지
      layer: () => repeat((i) => switchSubTab('world', i % 2 ? 'worldmap' : 'econblocs')),
      simulate: () => run((t) => { pan(2)(t); advanceNationDate(1) }), // 하루씩 진행하면서 지도를 움직인다
    }
    return out
  }, { preset, n })
  r.cpu = {}
  for (const k of PHASES) {
    await p.evaluate(async () => { HemiWorldMap.fit(); await settle() })
    const from = await cpuNow(); r[k] = await p.evaluate((k) => phases[k](), k)
    await p.waitForTimeout(100); r.cpu[k] = ((await cpuNow()) - from) / r[k].length
  }
  await p.evaluate(() => document.querySelectorAll('.hemi-dialog-overlay button').forEach((b) => b.click())); r.engine = await p.evaluate(() => window.HemiMapView?.engine || 'svg')
  const loaded = await retained(cdp)
  // 지도를 다섯 번 바꾼 뒤와, 작은 지도로 바꾼 뒤
  await p.evaluate(async () => { for (let i = 0; i < 5; i++) { HemiWorldMap.importData(benchData); await settle() } })
  const swapped = await retained(cdp)
  const gpu = await p.evaluate(() => window.HemiMapView?.stats?.() ?? null)
  await ctx.close()
  if (errors.length) console.error(target.name, n, errors.slice(0, 3))
  return { ...r, empty, loaded, swapped, gpu }
}
;(async () => {
  const { grid } = await import('../../frontend/src/core/geography/fixtures.ts')
  const busy = flag('load') ? os.cpus().map(() => new Worker('for(;;)Math.sqrt(Math.random())', { eval: true })) : []
  const args = flag('gpu') ? [] : undefined, browser = await launch(args), all = []
  try {
    for (const n of sizes) {
      const w = grid(...SIZES[n], { detail: 3 })
      const preset = { format: 'hemicycle-districts', version: 1, meta: { name: '시험용 격자 ' + n }, district: { mapMode: 'svg', names: { house: {} }, svgMap: { viewBox: w.viewBox.join(' '), shapes: w.shapes } }, worldMap: { version: 1, countries: [], owners: w.owners } }
      const runs = {}, targets = urls().flatMap((u) => (u.name === 'base' ? [{ ...u, engine: 'auto' }] : engines.map((engine) => ({ ...u, engine, label: u.name + '/' + engine }))))
      for (let i = 0; i < rounds; i++) for (const t of i % 2 ? [...targets].reverse() : targets) (runs[t.label || t.name] ||= []).push(await measure(browser, t, t.engine, n, preset))
      for (const [name, l] of Object.entries(runs)) {
        const mid = (f) => +sum(l.map(f)).p50.toFixed(1), row = { n, name, engine: l[0].engine, rounds, load: mid((r) => r.load), import: mid((r) => r.import) }
        for (const k of PHASES) row[k] = { ...sum(l.flatMap((r) => r[k])), cpu: mid((r) => r.cpu[k]) }
        Object.assign(row, { heap: { empty: mid((r) => r.empty.heapMB), loaded: mid((r) => r.loaded.heapMB), swapped: mid((r) => r.swapped.heapMB) }, nodes: { empty: l[0].empty.nodes, loaded: l[0].loaded.nodes, swapped: l[0].swapped.nodes }, gpu: l[0].gpu })
        all.push(row)
        console.log(n, name, row.engine, 'load', row.load, ...PHASES.map((k) => `${k} ${row[k].mean}/${row[k].p95}/${row[k].p99} cpu${row[k].cpu}`), 'heap', Object.values(row.heap).join('→'), 'nodes', Object.values(row.nodes).join('→'))
      }
    }
  } finally { await browser.close(); busy.forEach((b) => b.terminate()) }
  if (opt('out')) fs.writeFileSync(opt('out'), JSON.stringify({ date: new Date().toISOString().slice(0, 10), cpu: os.cpus()[0].model, cores: os.cpus().length, load: flag('load'), rows: all }, null, 1))
})().catch((e) => { console.error(e); process.exitCode = 1 })
