// 세계 › 외교 · 국제경제 — 화면, 의회 비준, 경제와의 연결, 저장, 복잡도, 언어 · 테마
//   python3 -m http.server 8000 & node tests/foreign.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict')
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', shots = process.env.SHOTS
const VIEWS = ['relations', 'treaties', 'orgs', 'subjects', 'trade', 'supply', 'sanctions', 'record']
;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true }), errors = []
  const open = async (theme, lang, preset = 'builtin:germany') => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: shots ? 2 : 1 })
    await ctx.route('https://fonts.g*/**', (r) => r.abort())
    await ctx.addInitScript(([t, l]) => { if (t) localStorage.setItem('hemiThemeMode', t); if (l) localStorage.setItem('hemiLang', l) }, [theme, lang])
    const p = await ctx.newPage()
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|404/.test(m.text())) errors.push(m.text()) })
    await p.goto(base + '/index.html')
    await p.evaluate((id) => sessionStorage.setItem('hemiBootPresetId', id), preset)
    await p.goto(base + '/main.html')
    await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && (activeSlotId || unsavedPlay) && !document.getElementById('hemiLoad'), null, { timeout: 60000 })
    await p.evaluate(() => {
      [['nationDateYear', 2024], ['nationDateMonth', 1], ['nationDateDay', 1]].forEach(([i, v]) => { document.getElementById(i).value = v })
      updateDispInfoBar(); HemiEconomy.ensureInit()
    })
    p.setDefaultTimeout(8000)
    return { ctx, p }
  }
  const clear = (p) => p.evaluate(() => document.querySelectorAll('.hemi-dialog-overlay button').forEach((b) => b.click()))
  const flow = async () => {
    const { ctx, p } = await open()
    // 열기 전에는 저장 칸도, 경제에 주는 영향도 없다
    assert.deepEqual(await p.evaluate(() => [getAppState().pvForeign ?? null, HemiForeign.economy(0.25), HemiForeign.cost(0.25)]), [null, null, 0])
    await p.evaluate(() => HemiKit.mods.foreign.go('relations'))
    assert.ok((await p.locator('#contentForeign [data-a="act"]').count()) >= 15)
    // 사이드바에서 고른다. 패널 안에 탭 줄은 없다
    assert.equal(await p.evaluate(() => HemiSideViews.subTabForeign.list().length), 8)
    // 이름을 바꿔도 결과가 같다
    assert.ok(await p.evaluate(() => {
      const w = HemiForeign.world, X = HemiElection.international, id = HemiKit.mods.foreign.ui.at, r = () => JSON.stringify(X.response(w, 'summit', w.home, id)), before = r()
      HemiHistory.ranking.rows.find((x) => String(x.id) === id).name = '전혀 다른 이름'; HemiForeign.rows()
      return before === r()
    }))
    // 서명한 조약은 의회가 통과시켜야 발효한다
    const bill = await p.evaluate(() => {
      const M = HemiKit.mods.foreign, X = HemiElection.international, w = HemiForeign.world, id = M.ui.at
      const make = () => {
        const t = X.propose(w, w.home, [w.home, id], 'trade').treaty
        t.parties.forEach((k) => X.agree(t, k)); t.stage = 'agreed'; t.signed = {}; t.parties.forEach((k) => X.sign(w, t, k))
        X.ratify(w, t, id, X.nextStep(t, id), true); while (X.nextStep(t, id)) X.ratify(w, t, id, X.nextStep(t, id), true)
        return t
      }
      const finish = (t, pass) => {
        M.api.submit(t); const b = bills.find((x) => x.id === M.D.bills[t.id]), before = t.stage
        b.houseStatus = b.senateStatus = b.thirdStatus = pass ? 'pass' : 'fail'; if (pass) b.vetoStatus = 'signed'
        HemiKit.settle(); return [before, t.stage, b.threshold, getBillOverallStatus(b)]
      }
      return [finish(make(), false), finish(make(), true)]
    })
    assert.deepEqual(bill[0].slice(0, 2), ['ratifying', 'rejected'])
    assert.deepEqual(bill[1].slice(0, 2), ['ratifying', 'force'], JSON.stringify(bill))
    // 단추로 조약을 제안하고 화면에 뜨는지
    await p.evaluate(() => HemiKit.mods.foreign.go('treaties'))
    await p.locator('#contentForeign summary', { hasText: '새 조약 제안' }).click()
    await p.locator('#contentForeign [data-set="u/treaty/kind"]').selectOption('nonaggression')
    await p.locator('#contentForeign [data-a="propose"]').click()
    assert.ok((await p.locator('#contentForeign [data-treaty]').count()) >= 2)
    // 날짜를 넘기면 세계도 움직이고, 충격이 없으면 경제에 주는 영향도 거의 없다
    const quiet = await p.evaluate(() => { const w = HemiForeign.world, m = w.month; HemiForeign.advance(6); return [w.month - m, HemiForeign.economy(0.25), HemiKit.mods.foreign.D.passed] })
    assert.equal(quiet[0], 6); assert.ok(Math.abs(quiet[1].output) < 2, JSON.stringify(quiet))
    // 큰 제재를 받으면 생산 충격이 한 번만 경제로 넘어간다
    const shock = await p.evaluate(() => {
      const w = HemiForeign.world, X = HemiElection.international
      X.impose(w, Object.keys(w.countries).filter((k) => k !== w.home), w.home, [{ type: 'import', level: 100 }, { type: 'export', level: 100 }])
      HemiForeign.advance(3); const first = HemiForeign.economy(0.25); HemiForeign.afterTurn(0.25); const again = HemiForeign.economy(0.25)
      return { first, again, trade: X.conditions(w, w.home).exports }
    })
    assert.ok(shock.trade < -20, JSON.stringify(shock)); assert.equal(shock.again.level, 0); assert.ok(shock.first.confidence <= 0)
    // 표결판과 기구
    await p.evaluate(() => {
      const w = HemiForeign.world, X = HemiElection.international, ids = Object.keys(w.countries), o = X.found(w, w.home, 'security', { name: '시험 기구', invite: ids.slice(0, 6) })
      X.motion(w, o, w.home, { kind: 'statement', title: '시험 결의' }); HemiKit.mods.foreign.ui.org = o.id; HemiKit.mods.foreign.go('orgs')
    })
    await p.locator('#contentForeign [data-a="vote"][data-v$="|nay"]').click()
    await p.locator('#contentForeign [data-a="disp"]').first().click()
    await p.locator('#pvDispForeign [data-seat]').first().waitFor()
    // 외부 권력집단과 순위의 관계 — 순위에 적은 값은 그대로 두고 덧씌운다
    assert.ok(await p.evaluate(() => {
      const before = JSON.stringify(HemiHistory.ranking.rows), org = HemiKit.mods.links.api.governance().groups.find((g) => g.id === 'org')
      return org.active && JSON.stringify(HemiHistory.ranking.rows) === before
    }))
    // 저장하고 다시 읽어도 같다. 예전 세이브(칸 없음)도 열린다
    const same = await p.evaluate(() => {
      const st = JSON.parse(JSON.stringify(getAppState())), X = HemiElection.international; setAppState(st)
      const flat = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, flat(v[k])])) : Array.isArray(v) ? v.map(flat) : v)
      const a = JSON.stringify(flat(getAppState().pvForeign.world)) === JSON.stringify(flat(st.pvForeign.world)), n = HemiForeign.world.treaties.length
      const D = HemiKit.mods.foreign.D; HemiPlay.setOwn('depth_diplomacy', 'auto'); HemiPlay.setOwn('depth_diplomacy', 'guided'); HemiPlay.setOwn('depth_diplomacy', null)
      const kept = D === HemiKit.mods.foreign.D && HemiForeign.world.treaties.length === n
      const before = HemiForeign.world.log.length
      delete st.pvForeign; setAppState(st); const old = !HemiForeign.world || (before > 0 && HemiForeign.world.treaties.every((t) => t.kind !== 'nonaggression' || t.parties[0] !== HemiForeign.world.home)); HemiForeign.advance(1)
      return [a, kept, old, Object.keys(HemiForeign.world.countries).length === HemiHistory.ranking.rows.length, X.warView(HemiForeign.world).allies(HemiForeign.world.home).length >= 0]
    })
    assert.deepEqual(same, [true, true, true, true, true])
    // 최소 단계에서는 조작이 숨고 자료는 남는다
    await clear(p)
    await p.evaluate(() => { HemiPlay.setOwn('depth_diplomacy', 'auto'); HemiKit.mods.foreign.go('relations') })
    assert.equal(await p.locator('#contentForeign [data-a="act"]').count(), 0)
    // 나라를 순위에서 지우면 외교에서도 빠진다
    assert.ok(await p.evaluate(() => { const r = HemiHistory.ranking, id = String(r.rows.find((x) => !x.self).id); r.rows = r.rows.filter((x) => String(x.id) !== id); HemiForeign.advance(1); return !JSON.stringify(HemiForeign.world).includes('"' + id + '"') }))
    await ctx.close()
  }
  const look = async (theme, lang) => {
    const { ctx, p } = await open(theme, lang)
    // Germany has no English preset. Give the editable country name an English fixture.
    if (lang === "en") await p.evaluate(() => { document.getElementById("nationNameInput").value = "Federal Republic of Germany" })
    await p.evaluate(() => {
      const M = HemiKit.mods.foreign, X = HemiElection.international; M.go('relations'); const w = HemiForeign.world, ids = Object.keys(w.countries).filter((k) => k !== w.home)
      X.found(w, ids[0], 'universal', { invite: [w.home, ...ids.slice(1, 7)] }); X.motion(w, w.organizations[0], ids[1], { kind: 'sanction', target: ids[7], measures: [{ type: 'arms', level: 100 }] })
      X.link(w, w.home, ids[8], 'protectorate'); X.propose(w, ids[2], [ids[2], w.home], 'alliance'); X.impose(w, [ids[3], ids[4]], w.home, [{ type: 'finance', level: 60 }]); HemiForeign.advance(8); M.showDisp()
    })
    for (const v of VIEWS) {
      await p.evaluate((x) => { document.querySelectorAll('.hemi-dialog-overlay button').forEach((b) => b.click()); HemiKit.mods.foreign.go(x); document.querySelectorAll('#contentForeign details').forEach((d) => { d.open = true }) }, v)
      if (v === 'sanctions') await p.locator('#contentForeign [data-a="estimate"]').click()
      await p.waitForTimeout(60)
      const bad = await p.evaluate(() => {
        const boxes = [document.getElementById('contentForeign'), document.getElementById('pvDispForeign')], text = boxes.map((b) => b.innerText).join('\n')
        const wide = boxes.flatMap((b) => [...b.querySelectorAll('button,.pp-card,h3,.nw-row')].filter((n) => n.offsetParent && !n.closest('.pvk-scroll,.fx-matrix') && n.getBoundingClientRect().right > b.getBoundingClientRect().right + 2).map((n) => n.className + ':' + n.textContent.slice(0, 40)))
        return { keys: text.match(/(?:pv|sim)\.[a-zA-Z.]+_?\w*/g) || [], odd: text.match(/undefined|NaN|\[object|\{[a-z]+\}/g) || [], hangul: document.documentElement.lang === 'en' ? (document.getElementById('contentForeign').innerText.match(/[가-힣]{2,}/g) || []).slice(0, 5) : [], wide }
      })
      assert.deepEqual({ v, theme, lang, ...bad }, { v, theme, lang, keys: [], odd: [], hangul: [], wide: [] })
      if (shots) await p.screenshot({ path: `${shots}/${theme}-${lang}-${v}.png` })
    }
    for (const mode of ['matrix', 'compare', 'network']) {
      await p.evaluate((m) => { const M = HemiKit.mods.foreign; M.go('relations'); M.ui.mode = m; M.drawDisp() }, mode)
      await p.waitForTimeout(40)
      if (shots) await p.screenshot({ path: `${shots}/${theme}-${lang}-${mode}.png` })
    }
    // 나라를 골라도 카드 자리는 그대로다
    const spots = () => p.locator('#pvDispForeign [data-node]').evaluateAll((l) => l.map((n) => [n.dataset.node, n.getAttribute('transform')]))
    const before = await spots()
    await p.locator('#pvDispForeign [data-node]').nth(3).click()
    assert.deepEqual(await spots(), before)
    await ctx.close()
  }
  try {
    const only = process.argv[2]
    if (!only || only === 'flow') await flow()
    if (!only || only === 'look') await Promise.all([['tno', 'kr'], ['dark', 'en'], ['light', 'kr']].map((x) => look(...x)))
    if (!only || only === 'look2') await Promise.all([['tno', 'en'], ['dark', 'kr'], ['light', 'en']].map((x) => look(...x)))
    assert.deepEqual(errors, [])
    console.log('Foreign affairs passed: ' + (only || 'all'))
  } finally { await browser.close() }
})().catch((e) => { console.error(e); process.exitCode = 1 })
