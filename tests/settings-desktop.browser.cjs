const { chromium } = require('playwright')
const assert = require('node:assert/strict')
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  })
  try {
    for (const lang of ['kr', 'en'])
      for (const theme of ['tno', 'light', 'dark']) {
        const p = await browser.newPage({
          viewport: { width: 1440, height: 900 },
        })
        const errors = []
        p.on('pageerror', (e) => errors.push(e.message))
        await p.addInitScript(
          ([lang, theme]) => {
            localStorage.setItem('hemiLang', lang)
            localStorage.setItem('hemiThemeMode', theme)
          },
          [lang, theme],
        )
        await p.goto(process.env.STUDIO_TEST_URL + '/index.html')
        const c = await p.context().newCDPSession(p)
        await c.send('Performance.enable')
        const samples = []
        for (let i = 0; i < 4; i++) {
          const ms = await p.evaluate(async () => {
            const t = performance.now()
            openSettingsPanel('play')
            const frame = document.querySelector('#settingsPanelLayer iframe')
            await Promise.race([
              new Promise((resolve) => frame.addEventListener('load', resolve, { once: true })),
              new Promise((resolve) => {
                const check = () => frame.contentDocument?.documentElement?.dataset.settingsReady ? resolve() : requestAnimationFrame(check)
                check()
              }),
            ])
            await new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            )
            return Math.round(performance.now() - t)
          })
          const f = p.frameLocator('#settingsPanelLayer iframe')
          assert.equal(
            await f.locator('html').getAttribute('data-theme-mode'),
            theme,
          )
          assert.equal(
            (await f.locator('#voteStyleClassic').innerText()).trim(),
            lang === 'kr' ? '바로 표시' : 'Instant',
          )
          await f.locator('#voteStyleClassic').click({ timeout: 6000 })
          assert.equal(
            await f.locator('#voteStyleClassic').getAttribute('aria-pressed'),
            'true',
          )
          assert.equal(await f.locator('#settingsNav').isVisible(), true)
          await p.evaluate(() => closeSettingsPanel())
          await p.waitForFunction(
            () =>
              document.querySelector('#settingsPanelLayer iframe').contentWindow
                .location.href === 'about:blank',
          )
          // Let pagehide, focus restoration and pending frame callbacks finish before sampling.
          await p.evaluate(() => new Promise(resolve =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
          await c.send('HeapProfiler.collectGarbage')
          const { metrics } = await c.send('Performance.getMetrics')
          const get = (k) => metrics.find((x) => x.name === k).value
          samples.push([
            ms,
            Math.round(get('JSHeapUsedSize') / 1024),
            get('Nodes'),
            get('JSEventListeners'),
          ])
        }
        console.log(lang, theme, JSON.stringify(samples))
        for (const [, , nodes, listeners] of samples.slice(2)) {
          assert.ok(nodes <= samples[1][2] + 100)
          assert.ok(listeners <= samples[1][3] + 10)
        }
        assert.deepEqual(errors, [])
        await p.context().close()
      }
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
