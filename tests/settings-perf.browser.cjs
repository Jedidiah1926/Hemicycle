// 게임 안에서 설정 창을 여닫기만 할 때는 세이브 상태를 다시 글자로 만들지 않고 화면도 다시 그리지 않는다.
// 설정을 실제로 바꾸면 닫을 때 다시 그린다 (docs/qa/SETTINGS_PERFORMANCE.md)
//   python3 -m http.server 8000 & node tests/settings-perf.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict')
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000'
;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' })
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    await ctx.route('https://fonts.g*/**', (r) => r.abort())
    const p = await ctx.newPage(), errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto(base + '/main.html')
    await p.waitForFunction(() => typeof startFromPresetOnBoot === 'function')
    await p.evaluate(() => startFromPresetOnBoot('builtin:tutorial'))
    await p.waitForFunction(() => !!activeSlotId && parties.length > 3)
    await p.waitForTimeout(3000)
    await p.evaluate(() => {
      window.__count = { state: 0, refresh: 0 }
      const get = window.getAppState, refresh = window.refreshUI
      window.getAppState = (...a) => (__count.state++, get(...a))
      window.refreshUI = (...a) => (__count.refresh++, refresh(...a))
    })
    const frame = p.frameLocator('#settingsPanelLayer iframe')
    const cycle = async (act) => {
      await p.click('#workspaceMenu')
      await p.click('#saveTabSettingsBtn')
      await frame.locator('#settingsNav').waitFor()
      if (act) await act()
      await p.waitForTimeout(1200) // 실행 취소 묶음(600ms) · 기준점 갱신(1.2초)이 돌 시간
      await p.click('#settingsPanelLayer .settings-frame-close')
      await p.waitForTimeout(2000)
      return p.evaluate(() => { const c = { ...__count }; __count.state = __count.refresh = 0; return c })
    }
    for (let i = 0; i < 2; i++) assert.deepEqual(await cycle(), { state: 0, refresh: 0 })
    // 저장소에 쓰는 설정 (테마)
    const changed = await cycle(async () => {
      await frame.locator('.mn-item[data-section="theme"]').click()
      await frame.locator('.theme-card[data-mode="dark"]').click()
    })
    assert.equal(changed.refresh, 1)
    // 이 게임만의 설정 — 저장소가 아니라 게임에 바로 들어간다
    const own = await cycle(async () => {
      await frame.locator('.mn-item[data-section="play"]').click()
      await frame.locator('#voteStyleClassic').click()
    })
    assert.equal(own.refresh, 1)
    assert.ok(own.state > 0, '게임 설정을 바꾸면 저장할 상태를 만든다')
    assert.equal(await p.evaluate(() => HemiPlay.get('vote')), 'classic')
    assert.deepEqual(errors, [])
    console.log('PASS: opening and closing settings neither serializes nor re-renders; real changes still do')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
