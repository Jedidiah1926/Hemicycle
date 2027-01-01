// 시대 메이커(era.html) — 만들기 · 점검 · 되돌리기 · 저장 · 내보내기와 불러오기 · 게임에 넣기 · 시나리오에 넣기, 언어 · 테마
//   node tools/run-tests.cjs tests/era-maker.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', shots = process.env.SHOTS
;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true }), errors = []
  const open = async (theme, lang, url = '/era.html?new=1') => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, acceptDownloads: true })
    await ctx.route('https://fonts.g*/**', (r) => r.abort())
    await ctx.addInitScript(([t, l]) => { if (t) localStorage.setItem('hemiThemeMode', t); if (l) localStorage.setItem('hemiLang', l) }, [theme, lang])
    const p = await ctx.newPage()
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|404/.test(m.text())) errors.push(m.text()) })
    p.setDefaultTimeout(8000)
    await p.goto(base + url)
    await p.waitForSelector(url.startsWith('/era') ? '.era-editor' : 'body')
    return { ctx, p }
  }
  const data = (p) => p.evaluate(() => JSON.parse(JSON.stringify(HemiEraEditor.data)))
  const part = (p, name) => p.locator('.era-part', { hasText: name }).first().click()
  const field = (p, k) => p.locator(`.era-form [data-at="${k}"]`)
  const okBox = async (p) => { const b = p.locator('.hemi-dialog-overlay button').last(); await b.click() }
  try {
    const { ctx, p } = await open(null, 'kr')
    await p.locator('[data-meta="name"]').fill('강의 나라')
    // 새 기술: 이름, 선행 조건, 영향
    await part(p, '기술')
    await p.getByRole('button', { name: '+ 새 항목' }).click()
    await field(p, 'id').locator('input').fill('river-locks'); await p.keyboard.press('Enter')
    await field(p, 'name').locator('input').first().fill('갑문'); await p.keyboard.press('Tab')
    await field(p, 'requires').locator('select').selectOption('tech')
    await field(p, 'requires').locator('select').nth(1).selectOption('masonry')
    await field(p, 'effects').locator('select').selectOption('transport')
    assert.deepEqual((await data(p)).era.techs, [{ id: 'river-locks', name: { kr: '갑문' }, requires: { tech: 'masonry' }, effects: { transport: 0.3 } }])
    assert.match(await p.locator('.era-form').innerText(), /오류 없음/)
    // 되돌리기 · 다시 하기
    await p.getByRole('button', { name: '되돌리기' }).click()
    assert.equal((await data(p)).era.techs[0].effects, undefined)
    await p.getByRole('button', { name: '다시 하기' }).click()
    assert.deepEqual((await data(p)).era.techs[0].effects, { transport: 0.3 })
    // 순환은 점검에 나오고, 누르면 그 자리로 간다
    await p.getByRole('button', { name: '복제' }).click()
    await field(p, 'requires').locator('select').nth(1).selectOption('river-locks')
    await p.locator('.era-item').first().click()
    await field(p, 'requires').locator('select').nth(1).selectOption('river-locks-2')
    await p.waitForSelector('.era-issue.error')
    assert.match(await p.locator('.era-issue.error').first().innerText(), /서로를 물고/)
    await p.locator('.era-issue.error').last().click()
    await p.getByRole('button', { name: '되돌리기' }).click()
    assert.equal(await p.locator('.era-issue.error').count(), 0)
    // JSON으로 고치다 틀리면 자리를 알려 주고 바꾸지 않는다
    await p.getByRole('button', { name: 'JSON으로 보기' }).click()
    const kept = JSON.stringify((await data(p)).era)
    await p.locator('.era-form textarea').fill('{ "id": '); await p.locator('.era-side').click({ position: { x: 5, y: 5 } })
    assert.ok((await p.locator('.era-form [role="alert"]').innerText()).length > 3)
    assert.equal(JSON.stringify((await data(p)).era), kept)
    // 시작 상태를 가져와 새 기술을 넣고 돌려 본다
    await part(p, '시작 조건')
    await p.locator('.era-list select').selectOption('ancient')
    await field(p, 'techs').locator('select').selectOption('river-locks')
    await p.getByRole('button', { name: '돌려 보기' }).click()
    assert.equal(await p.locator('.era-table tbody tr').count(), 11)
    // 저장되어 다시 열린다
    await p.waitForTimeout(600)
    const saved = await data(p)
    await p.reload(); await p.waitForSelector('.era-editor')
    assert.deepEqual(await data(p), saved)
    // 내보낸 파일을 불러오면 같다
    const [file] = await Promise.all([p.waitForEvent('download'), p.locator('#eraExport').click()]), at = await file.path(), text = fs.readFileSync(at, 'utf8')
    assert.deepEqual(JSON.parse(text), saved)
    await p.locator('#eraFile').setInputFiles({ name: 'a.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...saved, name: '둘째', events: [{ id: 'keep' }] })) })
    await p.waitForFunction(() => HemiEraEditor.data.name === '둘째')
    assert.deepEqual((await data(p)).events, [{ id: 'keep' }])
    await p.locator('#eraFile').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"hemicycle-theme@1"}') })
    await p.waitForSelector('.hemi-dialog-overlay'); await okBox(p)
    assert.equal((await data(p)).name, '둘째')
    // 게임에 넣으면 게임의 시작 상태에 나온다
    await p.locator('#eraInstall').click(); await p.waitForSelector('.hemi-dialog-overlay'); await okBox(p)
    await p.evaluate(() => sessionStorage.setItem('hemiBootPresetId', 'builtin:tutorial'))
    await p.goto(base + '/main.html')
    await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && (activeSlotId || unsavedPlay) && !document.getElementById('hemiLoad'), null, { timeout: 60000 })
    assert.deepEqual(await p.evaluate(() => [HemiEra.on(), HemiEra.load().issues, HemiEra.nameOf('techs', 'river-locks'), HemiEra.begin('ancient'), HemiEra.state.countries[HemiEra.state.home].techs.includes('river-locks')]), [false, [], '갑문', true, true])
    // 시나리오 편집기에 넣고 시작 상태를 정한다
    await p.goto(base + '/scenario.html?new=1')
    await p.waitForFunction(() => !!window.HemiCampaignEditor || document.querySelector('[data-tab]'))
    await p.locator('[data-tab="adv"]').click()
    await p.waitForFunction(() => document.querySelectorAll('[data-era-item] option').length === 3)
    await p.locator('[data-era-item]').selectOption({ index: 1 })
    await p.locator('[data-era-auto]').selectOption('medieval')
    await p.waitForTimeout(900)
    const camp = await p.evaluate(async () => { const t = await HemiMakerStore.titles('campaign'); return (await HemiMakerStore.get('campaign', t[0].id)).data.era })
    assert.ok(camp.techs.length && camp.starts.find((s) => s.id === 'medieval')?.auto === true)
    // 잘못된 시대 자료는 시나리오 점검에도 나온다
    assert.deepEqual(await p.evaluate(() => HemiCampaignTools.validate({ format: 'hemicycle-campaign@1', id: 'x', starts: [{ id: 's', kind: 'preset', preset: 'x' }], era: { techs: [{ id: 'q', name: 'q', requires: { tech: 'none' } }] } }).filter((x) => x.path.startsWith('era')).map((x) => [x.path, x.level])), [['era.techs.0.requires', 'error']])
    await ctx.close()
    console.log('PASS: 만들기 · 점검 · 되돌리기 · 파일 · 게임 · 시나리오')

    for (const [theme, lang] of [['dark', 'kr'], ['light', 'en'], ['tno', 'en']]) {
      const { ctx, p } = await open(theme, lang)
      for (let i = 0; i < (await p.locator('.era-part').count()); i++) {
        await p.locator('.era-part').nth(i).click()
        const copy = p.locator('.era-list .scn-row select')
        if (await copy.count() && (await copy.locator('option').count()) > 1) await copy.selectOption({ index: (await copy.locator('option').count()) > 3 ? 3 : 1 })
        else await p.locator('.era-list .scn-row .scn-btn').first().click()
        const bad = await p.evaluate(() => {
          const b = document.querySelector('.era-editor'), text = b.innerText, form = document.querySelector('.era-form').getBoundingClientRect()
          return { keys: text.match(/(?:maker|era)\.(?:era|b|sec|issue|[a-z]_)[\w.]*/g) || [], odd: text.match(/undefined|NaN|\[object/g) || [], hangul: document.documentElement.lang === 'en' ? (text.match(/[가-힣]{2,}/g) || []).slice(0, 5) : [], wide: [...b.querySelectorAll('.era-form input,.era-form select,.era-form button')].filter((n) => n.offsetParent && n.getBoundingClientRect().right > form.right + 1).map((n) => n.getAttribute('aria-label')), errors: [...b.querySelectorAll('.era-issue.error')].map((n) => n.innerText) }
        })
        // 글자 바꾸기 칸의 안내에는 언어 키의 예가 들어 있다
        if (i !== 17) assert.deepEqual({ i, theme, lang, ...bad }, { i, theme, lang, keys: [], odd: [], hangul: [], wide: [], errors: [] })
      }
      if (shots) await p.screenshot({ path: `${shots}/maker-${theme}-${lang}.png`, fullPage: true })
      await ctx.close()
    }
    console.log('PASS: 모든 종류의 칸 · 언어 · 테마')
    assert.deepEqual([...new Set(errors)], [])
  } finally { await browser.close() }
})().catch((e) => { console.error(e); process.exit(1) })
