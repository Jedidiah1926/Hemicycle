// 성능 측정 공용 도구 — tests/perf/*.cjs가 함께 쓴다.
//   PERF_URLS="base=http://127.0.0.1:8212,after=http://127.0.0.1:8202" 처럼 비교할 서버를 준다.
//   같은 컴퓨터의 잡음을 줄이려고 반복마다 순서를 번갈아 잰다 (base → after, after → base …)
let playwright
try { playwright = require('playwright') } catch (e) { playwright = require('/opt/node-tools/node_modules/playwright') }
const { chromium } = playwright

const urls = () => (process.env.PERF_URLS || 'after=http://127.0.0.1:8202').split(',').map((s) => {
  const i = s.indexOf('=')
  return { name: s.slice(0, i), url: s.slice(i + 1) }
})
const launch = () => chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium',
  args: ['--enable-precise-memory-info', '--js-flags=--expose-gc'],
})
function stats(values) {
  if (!values.length) return { n: 0 }
  const s = [...values].sort((a, b) => a - b)
  const at = (q) => s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)]
  const r = (v) => Math.round(v * 10) / 10
  return { n: s.length, mean: r(s.reduce((a, b) => a + b, 0) / s.length), median: r(at(0.5)), p95: r(at(0.95)), max: r(s[s.length - 1]) }
}
// 긴 작업(50ms 이상) 수집 — 창(iframe)에서 일어난 것도 바깥 화면의 관찰자가 받는다
const LONG_TASKS = () => {
  if (window !== window.top) return
  window.__long = []
  new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(e.duration))).observe({ entryTypes: ['longtask'] })
}
async function newPage(browser, base, { theme = 'light', lang = 'kr', storage = {}, viewport = { width: 1440, height: 900 }, cpu = 1 } = {}) {
  const ctx = await browser.newContext({ viewport })
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort())
  const page = await ctx.newPage()
  page.setDefaultTimeout(120000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(([theme, lang, storage]) => {
    if (window !== window.top || sessionStorage.getItem('__perfInit')) return
    sessionStorage.setItem('__perfInit', '1')
    localStorage.setItem('hemiThemeMode', theme)
    localStorage.setItem('hemiLang', lang)
    for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v)
  }, [theme, lang, storage])
  await page.addInitScript(LONG_TASKS)
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Performance.enable')
  if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu })
  return { ctx, page, cdp, errors, base }
}
async function metrics(cdp) {
  return Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]))
}
// GC 뒤의 남은 메모리 · DOM 노드 · 리스너 수
async function retained(cdp) {
  await cdp.send('HeapProfiler.collectGarbage')
  await cdp.send('HeapProfiler.collectGarbage')
  const m = await metrics(cdp)
  return { heapMB: Math.round(m.JSHeapUsedSize / 104857.6) / 10, nodes: m.Nodes, listeners: m.JSEventListeners, documents: m.Documents }
}
const takeLong = (page) => page.evaluate(() => window.__long.splice(0))
const twoFrames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
async function openGame(browser, base, preset = 'builtin:korea', opts) {
  const s = await newPage(browser, base, opts)
  await s.page.goto(base + '/index.html')
  await s.page.evaluate((id) => sessionStorage.setItem('hemiBootPresetId', id), preset)
  await s.page.goto(base + '/main.html')
  await s.page.waitForFunction(() => typeof localState !== 'undefined' && (localState.activeSlotId || localState.unsavedPlay) && !document.getElementById('hemiLoad'), null, { timeout: 120000 })
  await s.page.waitForTimeout(1500)
  return s
}
module.exports = { chromium, urls, launch, stats, newPage, openGame, metrics, retained, takeLong, twoFrames }
