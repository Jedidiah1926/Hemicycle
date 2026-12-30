// 설정 창 열기 · 닫기 · 대기 · 설정 바꾸기 · 100번 여닫기
//   PERF_URLS=base=http://127.0.0.1:8212,after=http://127.0.0.1:8202 node tests/perf/settings.cjs
//   WHERE(기본 menu,game) REPS(기본 8) CPU(기본 4, CDP 속도 낮추기 배율) CYCLES(기본 100)
const L = require('./lib.cjs')
const REPS = Number(process.env.REPS || 8), CPU = Number(process.env.CPU || 4), CYCLES = Number(process.env.CYCLES || 100)
const sum = (a) => a.reduce((x, y) => x + y, 0)

const openOnce = (page) => page.evaluate(async () => {
  const t = performance.now()
  openSettingsPanel('theme')
  const f = document.querySelector('#settingsPanelLayer iframe')
  await Promise.race([
    new Promise((r) => f.addEventListener('load', r, { once: true })),
    new Promise((r) => { const check = () => f.contentDocument?.documentElement?.dataset.settingsReady ? r() : requestAnimationFrame(check); check() }),
  ])
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  return performance.now() - t
})
const closeOnce = (page) => page.evaluate(async () => {
  const t = performance.now()
  closeSettingsPanel()
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  return performance.now() - t
})

async function one(browser, url, game) {
  const s = game ? await L.openGame(browser, url, 'builtin:korea', { cpu: CPU }) : await L.newPage(browser, url, { cpu: CPU })
  const { page, cdp } = s
  if (!game) await page.goto(url + '/index.html')
  await page.waitForTimeout(game ? 6000 : 3000)
  const out = {}
  const busy = async () => (await L.metrics(cdp)).TaskDuration * 1000
  const phase = async (name, fn, wait) => {
    await L.takeLong(page)
    const a = await busy()
    const ms = await fn()
    await page.waitForTimeout(wait)
    const long = await L.takeLong(page)
    out[name + '.longSum'] = sum(long)
    out[name + '.longMax'] = long.length ? Math.max(...long) : 0
    out[name + '.cpu'] = (await busy()) - a
    if (ms != null) out[name + '.ms'] = ms
  }
  await phase('firstOpen', () => openOnce(page), 2500)
  await phase('idle5s', async () => null, 5000)
  await phase('change', () => page.evaluate(async () => {
    const w = document.querySelector('#settingsPanelLayer iframe').contentWindow, t = performance.now()
    await w.selectThemeMode('dark')
    return performance.now() - t
  }), 2000)
  await phase('close', () => closeOnce(page), 2500)
  await phase('reopen', () => openOnce(page), 2500)
  await phase('reclose', () => closeOnce(page), 2500)
  if (s.errors.length) throw new Error(url + ' ' + s.errors.join('\n'))
  await s.ctx.close()
  return out
}

async function cycles(browser, url, game) {
  const s = game ? await L.openGame(browser, url, 'builtin:korea') : await L.newPage(browser, url)
  const { page, cdp } = s
  if (!game) await page.goto(url + '/index.html')
  await page.waitForTimeout(3000)
  const marks = [], open = [], close = []
  for (let i = 1; i <= CYCLES; i++) {
    open.push(await openOnce(page))
    close.push(await closeOnce(page))
    await page.waitForFunction(() => document.querySelector('#settingsPanelLayer iframe').contentWindow.location.href === 'about:blank')
    if (i === 1 || i === 10 || i % 50 === 0) {
      await page.waitForTimeout(1500)
      marks.push({ i, ...(await L.retained(cdp)) })
    }
  }
  await s.ctx.close()
  return { open: L.stats(open), close: L.stats(close), marks }
}

;(async () => {
  const browser = await L.launch()
  const result = {}
  for (const game of (process.env.WHERE || 'menu,game').split(',').map((w) => w === 'game')) {
    const where = game ? 'game(korea)' : 'menu'
    const data = {}
    for (let r = 0; r < REPS; r++) {
      const order = r % 2 ? [...L.urls()].reverse() : L.urls()
      for (const u of order) {
        const o = await one(browser, u.url, game)
        for (const [k, v] of Object.entries(o)) ((data[u.name] ||= {})[k] ||= []).push(v)
      }
    }
    for (const [name, d] of Object.entries(data))
      for (const [k, v] of Object.entries(d)) ((result[where] ||= {})[k] ||= {})[name] = L.stats(v)
    console.log('=====', where, `cpu x${CPU}, reps ${REPS}`)
    for (const [k, v] of Object.entries(result[where])) console.log(k.padEnd(18), JSON.stringify(v))
    if (CYCLES) for (const u of L.urls()) console.log('cycles', where, u.name, JSON.stringify(await cycles(browser, u.url, game)))
  }
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })
