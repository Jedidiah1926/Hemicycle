// 국가 › 시대와 체제 — 꺼져 있을 때 그대로인지, 시작 · 진행 · 개혁 · 기술 · 저장 · 되돌리기, 모드와 시나리오, 예전 세이브, 언어 · 테마
//   node tools/run-tests.cjs tests/era.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', shots = process.env.SHOTS
const VIEWS = ['overview', 'order', 'economy', 'tech', 'paths', 'record', 'content']
const dir = path.join(__dirname, 'fixtures/eras'), pack = (f) => JSON.parse(fs.readFileSync(path.join(dir, f + '.json'), 'utf8'))
;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true }), errors = []
  const open = async (theme, lang, { mods = [], campaign = null } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: shots ? 2 : 1 })
    await ctx.route('https://fonts.g*/**', (r) => r.abort())
    await ctx.addInitScript(([t, l, m]) => { if (t) localStorage.setItem('hemiThemeMode', t); if (l) localStorage.setItem('hemiLang', l); if (m.length && !localStorage.getItem('hemicycleScriptMods')) localStorage.setItem('hemicycleScriptMods', JSON.stringify(m.map((data) => ({ data, importedAt: 1 })))) }, [theme, lang, mods])
    const p = await ctx.newPage()
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|404/.test(m.text())) errors.push(m.text()) })
    await p.goto(base + '/index.html')
    await p.evaluate((c) => { sessionStorage.setItem('hemiBootPresetId', 'builtin:tutorial'); if (c) sessionStorage.setItem('hemiBootCampaign', JSON.stringify(c)) }, campaign)
    await p.goto(base + '/main.html')
    await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && (activeSlotId || unsavedPlay) && !document.getElementById('hemiLoad'), null, { timeout: 60000 })
    p.setDefaultTimeout(8000)
    await p.evaluate(() => { HemiEconomy.ensureInit(); HemiKit.mods.issues.D.freq = 0 })
    return { ctx, p }
  }
  const clear = (p) => p.evaluate(() => { for (let i = 0; i < 5; i++) document.querySelectorAll('.hemi-dialog-overlay').forEach((o) => [...o.querySelectorAll('button')].at(-1)?.click()) })
  const date = (p, y, m = 1, d = 1) => p.evaluate((v) => { ['Year', 'Month', 'Day'].forEach((k, i) => { document.getElementById('nationDate' + k).value = v[i] }); updateDispInfoBar() }, [y, m, d])
  const go = (p, v) => p.evaluate((x) => HemiKit.mods.era.go(x), v)
  const months = (p, n) => p.evaluate((k) => { for (let i = 0; i < k; i++) advanceNationDate(1, 'month') }, n)
  // 키 순서와 화면에만 있는 값을 빼고 견준다
  const flat = `const flat=(v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,flat(v[k])])):Array.isArray(v)?v.map(flat):v;`

  const flow = async () => {
    const { ctx, p } = await open()
    await date(p, 2024)
    // 켜기 전에는 저장 칸도, 경제 · 예산 · 메뉴에 주는 영향도 없다
    assert.deepEqual(await p.evaluate(() => [getAppState().pvEra?.state ?? null, HemiEra.economy(0.25), HemiEra.cost(), HemiEra.state, HemiEra.allowed('elections'), HemiEra.gate('issue-fuel'), HemiEra.military()]), [null, null, 0, null, true, null, null])
    assert.equal(await p.locator('#eraStepBtn').count(), 0)
    assert.equal(await p.evaluate(() => i18n('sim.sidenav.nation') !== '' && HemiSideViews.subTabEra.list().length), 7)
    // 화면에서 시작한다
    await go(p, 'overview')
    await p.locator('#contentEra [data-set="u/start/id"]').selectOption('medieval')
    await p.locator('#contentEra [data-a="begin"]').click()
    assert.deepEqual(await p.evaluate(() => [HemiEra.state.countries[HemiEra.state.home].era, simState.govType, document.getElementById('subTabReferendum').hidden, HemiEra.gate('issue-fuel')]), ['medieval', 'monarchy', true, false])
    assert.ok((await p.evaluate(() => i18n('era.v_order'))) === '정부와 제도')
    assert.match(await p.locator('#sideNav, .snav, nav').first().innerText(), /귀족회의/)
    // 날짜가 흐르면 달마다 움직이고, 시간 단위 단추는 한 계절씩 넘긴다
    await months(p, 3)
    assert.equal(await p.evaluate(() => HemiEra.state.month), 3)
    await clear(p)
    await p.locator('#eraStepBtn').click()
    assert.equal(await p.evaluate(() => HemiEra.state.month), 6)
    await clear(p)
    // 국가 사업은 예산에 잡힌다
    await go(p, 'overview')
    const cost = await p.evaluate(() => { const c = HemiEra.state.countries[HemiEra.state.home], a = HemiEra.cost(); c.policies.transport = 60; return HemiEra.cost() - a })
    assert.ok(Math.abs(cost - 0.9) < 1e-9)
    // 집중 연구
    await go(p, 'tech')
    await p.locator('#contentEra [data-a="tech"]').first().click()
    await p.locator('#contentEra [data-a="focus"]').click()
    assert.ok(await p.evaluate(() => HemiEra.state.countries[HemiEra.state.home].focus))
    // 개혁안은 회의체를 거친다. 통과하면 시작되고, 부결되면 없던 일이 된다
    const bill = await p.evaluate(() => {
      const M = HemiKit.mods.era, me = () => HemiEra.state.countries[HemiEra.state.home], E = HemiElection.eras
      const pick = () => E.options(HemiEra.content(), me()).find((o) => !o.missing.length && o.slot === 'tax').id
      const vote = (pass) => {
        M.api.propose(pick()); const b = bills.find((x) => x.id === M.D.bill || String(x.id) === String(M.D.bill))
        if (!b) return ['no bill', M.D.bill]
        b.houseStatus = b.senateStatus = b.thirdStatus = pass ? 'pass' : 'fail'; if (pass) b.vetoStatus = 'signed'
        HemiKit.settle(); return !!me().reform
      }
      return [vote(false), vote(true)]
    })
    assert.deepEqual(bill, [false, true])
    // 회의체는 임기 없이 다시 구성할 수 있고 자리 수는 그대로다
    assert.ok(await p.evaluate(() => { const k = seatKeyFor('house'), n = () => parties.reduce((a, x) => a + (+x[k] || 0), 0), a = n(); HemiKit.mods.era.api.seat(); return a > 0 && n() === a }))
    // 저장하고 다시 읽어도 같고, 그 뒤의 진행도 같다
    const same = await p.evaluate(`(() => { ${flat}
      const st = JSON.parse(JSON.stringify(getAppState())), text = () => JSON.stringify(flat(getAppState().pvEra)), a = text()
      setAppState(JSON.parse(JSON.stringify(st))); const b = text()
      HemiEra.advance(12); const one = JSON.stringify(flat(getAppState().pvEra.state.countries)); setAppState(JSON.parse(JSON.stringify(st))); HemiEra.advance(12)
      return [a === b, one === JSON.stringify(flat(getAppState().pvEra.state.countries))] })()`)
    assert.deepEqual(same, [true, true])
    // 최소 단계에서는 정부가 스스로 정하고 결과는 그대로 나타난다
    await p.evaluate(() => { HemiPlay.setOwn('depth_politics', 'auto'); HemiKit.mods.era.go('order') })
    assert.equal(await p.locator('#contentEra [data-a="propose"]').count(), 0)
    await p.evaluate(() => { HemiEra.advance(24); HemiPlay.setOwn('depth_politics', null) })
    // 전쟁 시스템에 넘기는 자료
    assert.ok(await p.evaluate(() => { const w = HemiEra.military(), home = HemiEra.state.home; return w.catalog().units.length > 10 && w.access(home).includes('knights') && !w.access(home).includes('armoured') && w.modifiers(home).organization > 0 }))
    // 끄면 메뉴 · 글자 · 시간 단위가 돌아온다
    await p.evaluate(() => { HemiEra.stop(); refreshUI() })
    assert.deepEqual(await p.evaluate(() => [getAppState().pvEra?.state ?? null, document.getElementById('subTabReferendum').hidden, !!document.getElementById('eraStepBtn'), HemiEra.economy(1)]), [null, false, false, null])
    await ctx.close()
  }

  // 이미 하던 게임: 시대 칸이 없는 세이브는 켜지지 않고, 켰다가 예전 세이브를 열어도 남지 않는다
  const old = async () => {
    const { ctx, p } = await open()
    const saves = fs.readdirSync(path.join(__dirname, 'fixtures/saves')).map((f) => fs.readFileSync(path.join(__dirname, 'fixtures/saves', f), 'utf8'))
    for (const s of saves) assert.deepEqual(await p.evaluate((t) => { HemiEra.begin('ancient'); applyStateSafely(JSON.parse(t)); return [HemiEra.on(), HemiEra.economy(1), i18n('sim.sidenav.search') !== '', document.getElementById('subTabReferendum').hidden] }, s), [false, null, true, false])
    await ctx.close()
  }

  // 모드로 넣은 자료 — 고를 수 있고, 모드를 끄면 이름을 알려 주고, 다시 켜면 돌아온다. 모드가 스스로 켜지는 않는다
  const mods = async () => {
    const { ctx, p } = await open(null, 'kr', { mods: [pack('ancient-republic'), pack('steampunk-works')] })
    assert.equal(await p.evaluate(() => HemiEra.on()), false)
    assert.deepEqual(await p.evaluate(() => HemiEra.load().issues), [])
    await p.evaluate(() => HemiEra.begin('ancient-republic', { market: true }))
    // 기원전 날짜와 연호
    assert.equal(await p.evaluate(() => +document.getElementById('nationDateYear').value), -43)
    assert.match(await p.locator('#dispDateText, .dib-date, #dispInfoBar').first().innerText(), /건국 710년 3월 15일/)
    await months(p, 2)
    assert.deepEqual(await p.evaluate(() => [HemiEra.state.month, +document.getElementById('nationDateYear').value]), [2, -43])
    await months(p, 9)
    assert.equal(await p.evaluate(() => +document.getElementById('nationDateYear').value), -42)
    await clear(p)
    await p.evaluate(() => { HemiEra.stop(); HemiEra.begin('steampunk-works', { market: true }); HemiForeign.advance(1) })
    assert.ok(await p.evaluate(() => HemiForeign.world.goods.some((g) => g.id === 'pressure-cells') && !HemiForeign.world.goods.some((g) => g.id === 'oil')))
    await p.evaluate(() => { HemiEra.state.countries[HemiEra.state.home].techs.push('gone'); localStorage.setItem('hemicycleScriptMods', '[]'); HemiScriptMods.reload(); HemiEra.refresh(); HemiKit.mods.era.go('overview') })
    assert.match(await p.locator('#contentEra').innerText(), /지금 모드에 없는 항목/)
    await p.evaluate(() => HemiEra.advance(6))
    await ctx.close()
  }

  // 시나리오에 넣은 자료 — 묻지 않고 시작하고, 다시 열어도 처음으로 돌아가지 않는다
  const scenario = async () => {
    const era = pack('medieval-realm').era
    const campaign = { format: 'hemicycle-campaign@1', id: 'era-campaign', title: 'T', author: '', version: '1', description: '', starts: [{ id: 's', kind: 'preset', preset: 'builtin:tutorial' }], focus: [], articles: [], events: [], decisions: [], crises: [], endings: [], variables: {}, time: { mode: 'turn', startDate: '1180-04-01' }, era, _startId: 's' }
    const { ctx, p } = await open(null, null, { campaign })
    await p.waitForFunction(() => HemiEra.on())
    assert.deepEqual(await p.evaluate(() => [HemiEra.state.start, +document.getElementById('nationDateYear').value]), ['medieval-realm', 1180])
    await p.evaluate(() => { HemiEra.advance(5); setAppState(JSON.parse(JSON.stringify(getAppState()))) })
    assert.equal(await p.evaluate(() => HemiEra.state.month), 5)
    await ctx.close()
  }

  // 되돌리기와, 저장한 뒤 창을 새로 열기
  const undo = async () => {
    const { ctx, p } = await open()
    await date(p, 2024)
    await go(p, 'overview')
    await p.waitForTimeout(400)
    const gov = await p.evaluate(() => simState.govType)
    await p.locator('#contentEra [data-set="u/start/id"]').selectOption('modern')
    await p.locator('#contentEra [data-a="begin"]').click()
    assert.ok(await p.evaluate(() => HemiEra.on()))
    await p.waitForTimeout(900)
    await p.evaluate(() => performUndo())
    await p.waitForFunction(() => !HemiEra.on())
    assert.deepEqual(await p.evaluate(() => [simState.govType, document.getElementById('subTabReferendum').hidden, !!document.getElementById('eraStepBtn')]), [gov, false, false])
    await p.evaluate(() => performRedo())
    await p.waitForFunction(() => HemiEra.on())
    await p.evaluate(() => { HemiEra.advance(7); createNamedSlotFromCurrentState('era'); saveActiveNow(true) })
    const before = await p.evaluate(() => JSON.stringify(HemiEra.state.countries[HemiEra.state.home].metrics))
    await p.waitForTimeout(600)
    await p.reload()
    await p.waitForFunction(() => window.HemiEra?.on() && !document.getElementById('hemiLoad'), null, { timeout: 60000 })
    assert.deepEqual(await p.evaluate(() => [JSON.stringify(HemiEra.state.countries[HemiEra.state.home].metrics), HemiEra.state.month]), [before, 7])
    await ctx.close()
  }

  // 오래 두기 — 경제와 함께 30년. 수치가 깨지거나 끝에 붙지 않는다
  const long = async (start = 'modern', year = 1871, years = 30) => {
    const { ctx, p } = await open()
    await date(p, year)
    await p.evaluate((id) => { HemiKit.mods.issues.D.freq = 0; HemiEra.begin(id, { alternate: true, market: true, sectors: true }) }, start)
    let low = 0, strikes = 0
    for (let y = 0; y < years; y++) {
      const [g, n] = await p.evaluate(() => {
        for (let i = 0; i < 4; i++) advanceNationDate(3, 'month')
        const names = HemiKit.mods.civil.D.protests.filter((x) => x.status === 'active' && x.kind === 'strike').map((x) => x.name)
        return [HemiEconomy.state.nat.growth, names.length - new Set(names).size]
      })
      low = Math.min(low, g); strikes = Math.max(strikes, n)
      await clear(p)
    }
    const r = await p.evaluate(() => {
      const s = HemiEra.state, seen = [], walk = (v) => { if (typeof v === 'number') seen.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(walk) }, st = getAppState(), n = HemiEconomy.state.nat
      walk(s); walk(st.economy)
      return { month: s.month, bad: seen.filter((v) => !Number.isFinite(v)).length, ends: Object.values(s.countries[s.home].metrics).filter((v) => v <= 1 || v >= 99).length, gdp: n.gdp, mood: n.mood, unemp: n.unemp, infl: n.infl, debt: n.debt }
    })
    if (process.env.SHOW) console.log(r, low, strikes)
    assert.equal(r.month, years * 12); assert.equal(r.bad, 0); assert.ok(r.ends < 4, JSON.stringify(r))
    // 경제가 끝없이 무너지거나 부풀지 않는다. 같은 집단의 파업도 겹쳐 쌓이지 않는다
    assert.ok(low > -15 && r.gdp > 2000 && r.gdp < 2e5 && r.mood > -20 && r.unemp < 30 && Math.abs(r.infl) < 40 && r.debt < 300, JSON.stringify({ ...r, low }))
    assert.equal(strikes, 0)
    await ctx.close()
  }

  const look = async (theme, lang) => {
    const { ctx, p } = await open(theme, lang)
    await date(p, 1880)
    await p.evaluate(() => { HemiEra.begin('modern', { alternate: true, market: true }); HemiEra.advance(40); const s = HemiEra.state; s.incidents.push({ id: 'i', month: s.month, path: 'steampunk', rivalry: 'mill-strike', a: 'industrialists', b: 'unions', heat: 0.6 }); HemiPlay.setOwn('depth_politics', 'full'); HemiKit.mods.era.showDisp() })
    for (const v of VIEWS) {
      await clear(p)
      await go(p, v)
      await p.evaluate(() => document.querySelectorAll('#contentEra details').forEach((d) => { d.open = true }))
      await p.waitForTimeout(60)
      const bad = await p.evaluate(() => {
        const boxes = [document.getElementById('contentEra'), document.querySelector('.era-board')], text = boxes.map((b) => b.innerText).join('\n')
        const wide = boxes.flatMap((b) => [...b.querySelectorAll('button,.pp-card,h3,.nw-row,td')].filter((n) => n.offsetParent && !n.closest('.pvk-scroll,.era-tree') && n.getBoundingClientRect().right > b.getBoundingClientRect().right + 2).map((n) => n.className + ':' + n.textContent.slice(0, 40)))
        // 나라 이름은 프리셋이 적은 글이라 영어 화면에서도 한국어로 남을 수 있다
        const own = HemiHistory.ranking.rows.map((r) => r.name), words = (text.match(/[가-힣]{2,}/g) || []).filter((w) => !own.some((n) => String(n).includes(w)) && !document.getElementById('nationNameInput').value.includes(w))
        return { keys: text.match(/(?:\bera|pv|sim)\.[a-zA-Z_.]+/g) || [], odd: text.match(/undefined|NaN|\[object|\{[a-z]+\}/g) || [], hangul: document.documentElement.lang === 'en' ? words.slice(0, 5) : [], wide }
      })
      assert.deepEqual({ v, theme, lang, ...bad }, { v, theme, lang, keys: [], odd: [], hangul: [], wide: [] })
      if (shots) await p.screenshot({ path: `${shots}/${theme}-${lang}-${v}.png` })
    }
    // 기술 지도에서 고르면 왼쪽에 설명이 나온다
    await go(p, 'tech')
    await p.locator('.era-tech.known').first().click()
    assert.ok(await p.locator('#contentEra .pp-card').count())
    await ctx.close()
  }
  try {
    const only = process.env.ONLY?.split(','), jobs = { flow, old, mods, scenario, undo, long, decades: () => long('contemporary', 2026, 60), look: async () => { for (const [t, l] of [['dark', 'kr'], ['light', 'en'], ['tno', 'kr'], ['tno', 'en'], ['light', 'kr'], ['dark', 'en']]) await look(t, l) } }
    for (const [k, f] of Object.entries(jobs)) if (!only || only.includes(k)) { await f(); console.log('PASS', k) }
    assert.deepEqual([...new Set(errors)], [])
  } finally { await browser.close() }
})().catch((e) => { console.error(e); process.exit(1) })
