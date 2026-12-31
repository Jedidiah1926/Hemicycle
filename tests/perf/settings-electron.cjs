// Electron 개발 실행에서 설정 창 열기 · 닫기 · 설정 바꾸기 (앱의 저장 폴더 · IPC 포함)
//   PERF_APPS=base=/경로/수정전,after=/경로/수정후 xvfb-run -a node tests/perf/settings-electron.cjs
//   APP 폴더에는 node_modules가 있어야 한다. 사용자 데이터는 임시 폴더를 쓴다.
const fs = require('fs'), os = require('os'), path = require('path')
let playwright
try { playwright = require('playwright') } catch (e) { playwright = require('/opt/node-tools/node_modules/playwright') }
const L = require('./lib.cjs')
const REPS = Number(process.env.REPS || 5)
const apps = (process.env.PERF_APPS || 'after=' + path.resolve(__dirname, '../..')).split(',').map((s) => ({ name: s.split('=')[0], dir: s.split('=')[1] }))
const sum = (a) => a.reduce((x, y) => x + y, 0)

async function one(dir) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hemi-el-'))
  const app = await playwright._electron.launch({
    executablePath: require(path.join(dir, 'node_modules/electron')),
    args: ['--no-sandbox', dir],
    env: { ...process.env, HOME: home, XDG_CONFIG_HOME: path.join(home, '.config') },
  })
  try {
    const page = await app.firstWindow()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.waitForLoadState('load')
    await page.evaluate(() => sessionStorage.setItem('hemiBootPresetId', 'builtin:korea'))
    await page.evaluate(() => { location.href = 'main.html' })
    await page.waitForFunction(() => typeof localState !== 'undefined' && (localState.activeSlotId || localState.unsavedPlay) && !document.getElementById('hemiLoad'), null, { timeout: 120000 })
    await page.evaluate(() => {
      window.__long = []
      new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(e.duration))).observe({ entryTypes: ['longtask'] })
      window.__count = { state: 0, refresh: 0 }
      const g = window.getAppState, r = window.refreshUI
      window.getAppState = (...a) => (__count.state++, g(...a))
      window.refreshUI = (...a) => (__count.refresh++, r(...a))
    })
    const cdp = await page.context().newCDPSession(page)
    if (process.env.CPU) await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.CPU) })
    await page.waitForTimeout(8000)
    const out = {}
    const phase = async (name, fn, wait) => {
      await page.evaluate(() => { __long.length = 0; __count.state = __count.refresh = 0 })
      const ms = fn && await fn()
      await page.waitForTimeout(wait)
      const r = await page.evaluate(() => ({ long: __long.slice(), ...__count }))
      out[name + '.longSum'] = sum(r.long)
      out[name + '.longMax'] = r.long.length ? Math.max(...r.long) : 0
      out[name + '.serialize'] = r.state
      out[name + '.refreshUI'] = r.refresh
      if (ms != null) out[name + '.ms'] = ms
    }
    const open = async () => {
      const t = Date.now()
      await page.click('#saveTabSettingsBtn')
      await page.frameLocator('#settingsPanelLayer iframe').locator('#settingsNav').waitFor()
      return Date.now() - t
    }
    const close = async () => {
      const t = Date.now()
      await page.click('#settingsPanelLayer .settings-frame-close')
      return Date.now() - t
    }
    await phase('firstOpen', open, 3000)
    await phase('idle20s', null, 20000)
    await phase('close', close, 3000)
    await phase('reopen', open, 3000)
    await phase('change', async () => {
      await page.frameLocator('#settingsPanelLayer iframe').locator('.theme-card[data-mode="dark"]').click()
    }, 3000)
    // 앱에서도 저장소에 쓴 설정이 바깥 화면에 storage 이벤트로 오는지 — 닫을 때 다시 그려야 한다
    await phase('closeAfterChange', close, 3000)
    if (errors.length) throw new Error(errors.join('\n'))
    return out
  } finally {
    await app.close()
    fs.rmSync(home, { recursive: true, force: true })
  }
}

;(async () => {
  const data = {}
  for (let r = 0; r < REPS; r++)
    for (const a of r % 2 ? [...apps].reverse() : apps)
      for (const [k, v] of Object.entries(await one(a.dir))) ((data[k] ||= {})[a.name] ||= []).push(v)
  for (const [k, v] of Object.entries(data)) console.log(k.padEnd(26), JSON.stringify(Object.fromEntries(Object.entries(v).map(([n, x]) => [n, L.stats(x)]))))
})().catch((e) => { console.error(e); process.exit(1) })
