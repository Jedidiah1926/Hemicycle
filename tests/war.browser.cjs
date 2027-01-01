// 세계 › 전쟁 — 대전략 켜기, 의회 승인, 지도 명령, 전선, 저장, 강화와 영토 이전, 복잡도, 끄기, 언어 · 테마
//   node tools/run-tests.cjs tests/war.browser.cjs        (묶음만: node tests/war.browser.cjs flow | rule | long | big | look)
const { chromium } = require('playwright'), assert = require('node:assert/strict')
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', shots = process.env.SHOTS
const VIEWS = ['overview', 'forces', 'fronts', 'supply', 'politics', 'peace', 'province', 'record']
;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true }), errors = []
  const open = async (theme, lang, preset = 'builtin:germany') => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: shots ? 2 : 1 })
    await ctx.route('https://fonts.g*/**', (r) => r.abort())
    await ctx.addInitScript(([t, l]) => { if (t) localStorage.setItem('hemiThemeMode', t); if (l) localStorage.setItem('hemiLang', l) }, [theme, lang])
    const p = await ctx.newPage()
    p.on('pageerror', (e) => errors.push(e.stack || e.message))
    p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|404/.test(m.text())) errors.push(m.text()) })
    await p.goto(base + '/index.html')
    await p.evaluate((id) => sessionStorage.setItem('hemiBootPresetId', id), preset)
    await p.goto(base + '/main.html')
    await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && (activeSlotId || unsavedPlay) && !document.getElementById('hemiLoad'), null, { timeout: 60000 })
    await p.evaluate(() => {
      [['nationDateYear', 2024], ['nationDateMonth', 1], ['nationDateDay', 1]].forEach(([i, v]) => { document.getElementById(i).value = v })
      updateDispInfoBar(); HemiEconomy.ensureInit()
      window.W = HemiElection.warfare; window.war = () => HemiKit.mods.war
      window.clearDialogs = () => document.querySelectorAll('.hemi-dialog-overlay button, .sm-overlay button').forEach((b) => b.click())
      // 객체 키의 차례와 상관없이 견준다
      window.flat = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, flat(v[k])])) : Array.isArray(v) ? v.map(flat) : v)
      window.finite = (v, at = '') => { if (typeof v === 'number' && !Number.isFinite(v)) throw Error('not finite: ' + at); if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => finite(x, at + '/' + k)) }
    })
    p.setDefaultTimeout(8000)
    return { ctx, p }
  }
  const start = async (p) => {
    await p.evaluate(() => war().go('overview'))
    await p.locator('#contentWar [data-a="turn"]').click()
    await p.locator('#contentWar [data-a="sketch"]').click()
    await p.waitForFunction(() => !!HemiWar.state?.units.length)
  }
  const open2 = (p) => p.evaluate(() => { document.querySelectorAll('#contentWar details').forEach((d) => { d.open = true }) })

  const flow = async () => {
    const { ctx, p } = await open()
    // 켜기 전에는 저장 칸도 비용도 없다
    assert.deepEqual(await p.evaluate(() => [getAppState().pvWar ?? null, HemiWar.cost(0.25), HemiWar.on, HemiWar.state]), [null, 0, false, null])
    await start(p)
    const first = await p.evaluate(() => ({ home: HemiWar.state.home, near: HemiWar.state.units.filter((u) => u.owner !== HemiWar.state.home).length, mine: HemiWar.state.units.filter((u) => u.owner === HemiWar.state.home).length }))
    assert.ok(first.near > 0 && first.mine > 3, JSON.stringify(first))
    await p.locator('.wr-unit').first().waitFor()

    // ----- 의회에 낸 개전 동의안 -----
    await p.locator('#contentWar details[data-k="declare"] summary').first().click()
    await p.locator('#contentWar [data-a="declare"][data-v="bill"]').click()
    const vote = await p.evaluate(() => {
      const settle = (pass) => { const b = bills.find((x) => x.pv?.mod === 'war' && !x.pv.done) || bills[bills.length - 1]; b.houseStatus = b.senateStatus = b.thirdStatus = pass ? 'pass' : 'fail'; if (pass) b.vetoStatus = 'signed'; HemiKit.settle() }
      settle(false); const no = HemiWar.state.wars.length
      const M = war(); M.def.on.declare('bill'); settle(true)
      return [no, HemiWar.state.wars.length, HemiWar.state.wars[0]?.vote]
    })
    assert.deepEqual(vote, [0, 1, 0])
    // 날짜를 넘기면 전선이 생긴다
    await p.evaluate(() => { clearDialogs(); for (let i = 0; i < 20; i++) advanceNationDate(1, 'day') })
    const front = await p.evaluate(() => { const t = HemiWar.state; finite(t); return { day: t.day, fronts: t.fronts.length } })
    assert.equal(front.day, 20); assert.ok(front.fronts > 0, JSON.stringify(front))

    // ----- 지도에서 부대를 고르고 오른쪽 클릭으로 보낸다 -----
    await p.evaluate(() => { HemiPlay.setOwn('depth_military', 'full'); war().go('forces'); HemiWorldMap.show() })
    const plan = await p.evaluate(() => {
      const t = HemiWar.state, e = war().api.env(), x = W.index(t, e)
      for (const u of t.units.filter((v) => v.owner === t.home && !v.sea && e.c.unit(v.type).branch === 'land' && v.orders === 'hold')) {
        const j = e.g.list[e.g.at.get(u.at)].land.find((k) => x.ctl[k] === t.home)
        if (j != null) return { id: u.id, from: u.at, to: e.g.list[j].key }
      }
      return null
    })
    assert.ok(plan)
    await p.waitForTimeout(150)
    const key = (k) => `[data-wm-key="${k}"]`
    await p.locator(`.wr-unit[data-war-stack="${plan.from}"][data-owner="${first.home}"][data-sea="0"]`).first().click()
    assert.ok((await p.evaluate(() => war().ui.units)).includes(plan.id))
    await p.locator(key(plan.to)).first().dispatchEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 })
    assert.deepEqual(await p.evaluate((id) => { const u = HemiWar.state.units.find((v) => v.id === id); return [u.path, u.auto] }, plan.id), [[plan.to], false])
    // 명령 취소, 그리고 목록으로 보내기
    await p.locator('#contentWar [data-a="halt"]').click()
    assert.deepEqual(await p.evaluate((id) => HemiWar.state.units.find((v) => v.id === id).path, plan.id), [])
    await p.locator('#contentWar [data-set="u/to"]').selectOption(plan.to)
    await p.locator('#contentWar [data-a="send"]').click()
    await p.evaluate(() => advanceNationDate(12, 'day'))
    assert.equal(await p.evaluate((id) => HemiWar.state.units.find((v) => v.id === id)?.at, plan.id), plan.to)

    // ----- 부대 만들기 · 해산, 동원 -----
    const raised = await p.evaluate(() => { const M = war(), n = HemiWar.state.units.length, due = HemiWar.state.forces[HemiWar.state.home].due; M.def.on.raise(); return [HemiWar.state.units.length - n, HemiWar.state.forces[HemiWar.state.home].due > due] })
    assert.deepEqual(raised, [1, true])
    const level = await p.evaluate(() => { const M = war(), f = () => HemiWar.state.forces[HemiWar.state.home]; M.def.on.level('1'); const a = f().target; M.def.on.level('3'); const b = f().target, bill = bills.find((x) => x.pv?.mod === 'war' && !x.pv.done); bill.houseStatus = bill.senateStatus = bill.thirdStatus = 'pass'; bill.vetoStatus = 'signed'; HemiKit.settle(); return [a, b, f().target, M.D.law] })
    assert.deepEqual(level, [1, 1, 3, 3])

    // ----- 전쟁 비용은 예산으로 한 번만 나간다 -----
    const cost = await p.evaluate(() => { const c = HemiWar.cost(0.25); HemiWar.afterTurn(); return [c, HemiWar.cost(0.25)] })
    assert.ok(cost[0] > 0 && cost[1] === 0, JSON.stringify(cost))

    // ----- 전쟁 중 저장 · 다시 읽기. 다시 읽은 판도 같은 길을 간다 -----
    const again = await p.evaluate(() => {
      const st = JSON.parse(JSON.stringify(getAppState())), text = () => JSON.stringify(flat(W.saved(HemiWar.state)))
      const before = text(); setAppState(JSON.parse(JSON.stringify(st))); const loaded = text()
      const run = () => { war().api.days(45); return text() }
      const a = run(); setAppState(JSON.parse(JSON.stringify(st))); const b = run()
      return { same: before === loaded, path: a === b, size: JSON.stringify(st.pvWar).length }
    })
    assert.equal(again.same, true); assert.equal(again.path, true); assert.ok(again.size < 400000, String(again.size))

    // ----- 강화: 점령지를 요구하고, 비준해야 지도가 바뀐다 -----
    const peace = await p.evaluate(() => {
      const t = HemiWar.state, e = war().api.env(), x = W.index(t, e), w = t.wars.find((v) => v.status === 'active'), foe = W.sideOf(w, t.home) === 'a' ? w.b[0] : w.a[0]
      const i = x.own.findIndex((o) => o === foe), key = e.g.list[i].key, out = []
      if (x.ctl[i] !== t.home) W.seize(t, x, i, t.home)
      const M = war(); M.ui.cede = { [key]: true }; const terms = M.api.terms()
      W.sealed(t, e, w, terms, W.sideOf(w, t.home), out)
      const treaty = e.w.treaties.find((v) => v.id === w.deal.treaty), stage = [treaty.kind, treaty.stage, w.status]
      const gdp = HemiEconomy.state.nat.gdp, before = HemiWorldMap.state.owners[key]
      HemiKit.mods.foreign.api.submit(treaty); const b = bills.find((v) => v.id === HemiKit.mods.foreign.D.bills[treaty.id])
      if (b) { b.houseStatus = b.senateStatus = b.thirdStatus = 'pass'; b.vetoStatus = 'signed'; HemiKit.settle() }
      const X = HemiElection.international; e.w.treaties.filter((v) => v.id === treaty.id).forEach((v) => v.parties.forEach((k) => { while (X.nextStep(v, k)) X.ratify(e.w, v, k, X.nextStep(v, k), true) }))
      const force = treaty.stage; M.api.days(31)
      return { stage, force, before, foe, home: t.home, after: HemiWorldMap.state.owners[key], status: w.status, grown: HemiEconomy.state.nat.gdp > gdp, held: Object.keys(HemiWar.state.control).filter((k) => HemiWar.state.control[k] === t.home).length, log: HemiKit.mods.foreign.D.log.some((l) => l.how === 'war:peace') }
    })
    assert.equal(peace.stage[1], 'ratifying'); assert.equal(peace.before, peace.foe)
    assert.deepEqual([peace.force, peace.after, peace.status, peace.grown, peace.held, peace.log], ['force', peace.home, 'ended', true, 0, true], JSON.stringify(peace))

    // ----- 복잡도를 바꿔도 전쟁 상태는 그대로다 -----
    const depth = await p.evaluate(() => {
      const t = HemiWar.state, text = JSON.stringify(W.saved(t)), list = () => HemiSideViews.subTabWar.list().length, out = []
      for (const d of ['auto', 'guided', 'full']) { HemiPlay.setOwn('depth_military', d); out.push(list(), war().api.env().delegate, war().api.env().direct) }
      return [HemiWar.state === t && JSON.stringify(W.saved(HemiWar.state)) === text, out]
    })
    assert.deepEqual(depth, [true, [4, true, false, 8, false, false, 8, false, true]])

    // ----- 구역 편집은 지도와 함께 저장된다 -----
    const place = await p.evaluate(() => { const M = war(), k = war().api.env().g.list[3].key; M.ui.at = k; M.def.changed('u/prov/terrain', 'mountain'); const a = war().api.env().g.list[3].terrain; const st = JSON.parse(JSON.stringify(getAppState())); setAppState(st); return [a, war().api.env().g.list[3].terrain] })
    assert.deepEqual(place, ['mountain', 'mountain'])
    // 지도 편집기에 적은 지형 · 고도를 읽되, 전쟁 화면에서 정한 지형이 먼저다
    assert.deepEqual(await p.evaluate(() => {
      const S = HemiWorldMap.state, l = S.preset.district.svgMap.shapes, old = S.extra; l.slice(5, 7).forEach((s) => { delete s.province?.terrain })
      S.extra = { ...old, provinceGeography: { [l[3].key]: { terrain: 'desert' }, [l[5].key]: { terrain: 'wetland' }, [l[6].key]: { terrain: '', elevation: 1800 } } }
      war().api.board.show(true); const r = [3, 5, 6].map((i) => war().api.env().g.list[i].terrain); S.extra = old; war().api.board.show(true); return r
    }), ['mountain', 'marsh', 'mountain'])

    // ----- 끄면 영향이 모두 사라지고, 예전 세이브(칸 없음)도 열린다 -----
    const off = await p.evaluate(async () => {
      const M = war(); M.def.on.turn(); document.querySelector('.hemi-dialog-overlay .hemi-dialog-btn.ok').click(); await new Promise((r) => setTimeout(r, 50))
      const w = HemiForeign.world, r = [HemiWar.on, HemiWar.cost(0.25), !!w.strain, !!w.engaged]; const day = HemiWar.state.day; advanceNationDate(3)
      const st = JSON.parse(JSON.stringify(getAppState())); delete st.pvWar; setAppState(st)
      return [...r, day, HemiWar.on, HemiWar.state, getAppState().pvWar ?? null]
    })
    assert.deepEqual([off[0], off[1], off[2], off[3], off[5], off[6], off[7]], [false, 0, false, false, false, null, null], JSON.stringify(off))
    await ctx.close()
  }

  // 의회를 거치지 않은 전쟁, 군정, 정권의 반작용
  const rule = async () => {
    const { ctx, p } = await open()
    await start(p)
    const urgent = await p.evaluate(async () => {
      const M = war(); M.def.on.declare('urgent'); document.querySelector('.hemi-dialog-overlay .hemi-dialog-btn.ok').click(); await new Promise((r) => setTimeout(r, 50))
      const w = HemiWar.state.wars[0], b = bills[bills.length - 1]; const vote = w.vote - HemiWar.state.day
      b.houseStatus = b.senateStatus = b.thirdStatus = 'fail'; HemiKit.settle()
      const barred = HemiWar.state.barred.includes(w.id), f = HemiWar.state.forces[HemiWar.state.home]
      // 공격이 막힌 전쟁에서는 명령도 거절된다
      M.api.days(60)
      // 빼앗긴 우리 땅을 되찾는 반격은 막지 않는다. 남의 땅을 치는 명령만 센다
      const e = M.api.env(), x = W.index(HemiWar.state, e), abroad = (u) => x.own[e.g.at.get(u.path[0].replace(/^[~^]/, ''))] !== HemiWar.state.home
      return { vote, barred, posture: f.posture, attacking: HemiWar.state.units.filter((u) => u.owner === HemiWar.state.home && u.orders === 'attack' && abroad(u)).length }
    })
    assert.deepEqual(urgent, { vote: 30, barred: true, posture: 'defend', attacking: 0 })
    // 군정은 표결 없이 시작하지만, 장교가 등을 돌리면 명령이 먹히지 않는다
    const junta = await p.evaluate(async () => {
      const t = HemiWar.state, M = war(), old = Object.getOwnPropertyDescriptor(HemiCoup, 'junta')
      Object.defineProperty(HemiCoup, 'junta', { configurable: true, get: () => ({ chairName: '의장' }) })
      const keep = HemiCoup.military.map((o) => o.loyalty), n = t.wars.length
      M.ui.war0 = null; HemiCoup.military.forEach((o) => { o.loyalty = 10 }); M.def.on.declare('rule'); const refused = document.querySelectorAll('.hemi-dialog-overlay').length
      HemiCoup.military.forEach((o) => { o.loyalty = 70 }); M.def.on.declare('rule'); document.querySelector('.hemi-dialog-overlay .hemi-dialog-btn.ok')?.click(); await new Promise((r) => setTimeout(r, 50))
      const r = [HemiCoup.military.length > 0 ? refused : 0, t.wars.length - n, HemiCoup.military.length === 0 || HemiCoup.military.some((o) => o.loyalty < 70)]
      HemiCoup.military.forEach((o, i) => { o.loyalty = keep[i] }); if (old) Object.defineProperty(HemiCoup, 'junta', old); return r
    })
    assert.deepEqual(junta, [0, 1, true])
    // 지지가 무너지면 반전 시위가 실제 시위 목록에 오른다
    const street = await p.evaluate(() => {
      const t = HemiWar.state, f = t.forces[t.home]; let n = 0
      for (let i = 0; i < 6; i++) { f.support = 12; f.dead += 60000; war().api.days(30) }
      n = HemiKit.mods.civil.D.protests.filter((x) => /전쟁|반전/.test(x.name)).length
      return n
    })
    assert.ok(street > 0)
    // 최소 단계 — 참모부가 알아서 치르고, 정치적 결정만 보인다
    await p.evaluate(() => { clearDialogs(); HemiPlay.setOwn('depth_military', 'auto'); war().go('forces') })
    assert.equal(await p.locator('#contentWar [data-a="level"]').count(), 0)
    assert.equal(await p.evaluate(() => HemiSideViews.subTabWar.list().map((v) => v.id).join()), 'overview,politics,peace,record')
    // 시대 확장이 부대를 바꾸는 자리
    const era = await p.evaluate(() => {
      const t = HemiWar.state, n = t.units.length
      HemiWar.useCatalog({ id: 'test', catalog: () => ({ version: 1, units: [{ id: 'legion', name: 'Legion', branch: 'land', men: 1, gear: 0.3, attack: 1, defense: 1, speed: 1, supply: 0.5 }] }), access: () => null })
      const a = HemiWar.catalog; war().api.days(10); finite(t); HemiWar.useCatalog(null)
      return [a.id, a.units, t.units.length >= n - 3, HemiWar.catalog.units.length]
    })
    assert.deepEqual(era, ['test', ['legion'], true, 8])
    await ctx.close()
  }

  // 플레이어가 손대지 않는 10년. 값이 모두 유한하고 한곳에 붙어 있지 않아야 한다
  const long = async () => {
    const { ctx, p } = await open()
    await start(p)
    const r = await p.evaluate(() => {
      HemiPlay.setOwn('depth_military', 'auto'); HemiPlay.setOwn('depth_diplomacy', 'auto')
      const M = war(), t = HemiWar.state; M.ui.war0 = { at: '', cause: 'none', goal: 'territory' }
      const e = M.api.live(), near = M.api.beside(e)[0]; M.api.begin({ at: near, cause: 'none', goal: 'punish' }, 0)
      const gdp = HemiEconomy.state.nat.gdp, seen = [], from = performance.now(); let worst = 0
      for (let i = 0; i < 120; i++) { const s = performance.now(); advanceNationDate(30); if (i % 3 === 2) HemiEconomy.turn?.(); worst = Math.max(worst, performance.now() - s); finite(HemiWar.state, 'war'); finite(HemiEconomy.state.nat, 'nat'); const f = HemiWar.state.forces[t.home]; seen.push([Math.round(f.support), Math.round(f.exhaustion), HemiWar.state.wars.filter((w) => w.status !== 'ended').length]); clearDialogs() }
      return { ms: Math.round(performance.now() - from), worst: Math.round(worst), ratio: HemiEconomy.state.nat.gdp / gdp, day: HemiWar.state.day, units: HemiWar.state.units.length, wars: HemiWar.state.wars.length, end: HemiWar.state.wars.map((w) => [w.status, w.result, w.end - w.start]), support: new Set(seen.map((v) => v[0])).size, log: HemiWar.state.log.length, slot: JSON.stringify(getAppState().pvWar).length }
    })
    console.log('10년', JSON.stringify(r))
    assert.ok(r.day >= 3600 - 30 && r.ratio > 0.2 && r.ratio < 10 && r.support > 3 && r.units < 1500 && r.slot < 900000, JSON.stringify(r))
    await ctx.close()
  }

  // 구역 1,000개 · 나라 40개. 하루 계산과 지도 다시 그리기를 잰다
  const big = async () => {
    const { ctx, p } = await open()
    await start(p)
    const r = await p.evaluate(async () => {
      const list = HemiHistory.ranking.rows; for (let i = list.length; i < 40; i++) list.push({ ...list[1], id: 'big' + i, name: '가상국 ' + i, self: false })
      const ids = list.map((v) => String(v.id)).sort((a, b) => (b === HemiWar.state.home) - (a === HemiWar.state.home)), C = 40, R = 25
      const m = W.sketchMap(ids.map((id) => ({ id, name: id, weight: 1, self: id === HemiWar.state.home })), 7, '큰 지도')
      const shapes = [], owners = {}
      for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) { const key = 'b' + x + '_' + y; shapes.push({ key, tag: 'rect', attrs: { x: String(x * 30), y: String(y * 30), width: '30', height: '30' } }); owners[key] = ids[Math.floor(y / 5) * 8 + Math.floor(x / 5)] }
      Object.assign(m.district.svgMap, { viewBox: `0 0 ${C * 30} ${R * 30}`, shapes }); m.worldMap.owners = owners; if (m.district.names) m.district.names.house = {}
      HemiWorldMap.importData(m); clearDialogs()
      const M = war(), t = HemiWar.state, near = M.api.beside(M.api.live()); near.slice(0, 3).forEach((at) => M.api.begin({ at, cause: 'none', goal: 'punish' }, 0))
      M.go('fronts'); HemiWorldMap.show(); await new Promise((f) => setTimeout(f, 300))
      const days = []; for (let i = 0; i < 60; i++) { const s = performance.now(); M.api.days(1); days.push(performance.now() - s); if (i % 10 === 9) await new Promise(requestAnimationFrame) }
      // 그리기 한 번: 칠하기와 부대 · 전선 표시를 모두 새로 한다
      const frames = []; for (let i = 0; i < 12; i++) { const s = performance.now(); M.api.board.show(true); await new Promise(requestAnimationFrame); await new Promise((f) => setTimeout(f)); frames.push(performance.now() - s) }
      const mid = (l) => +[...l].sort((a, b) => a - b)[l.length >> 1].toFixed(1)
      return { provinces: M.api.env().g.list.length, countries: new Set(Object.values(HemiWorldMap.state.owners)).size, units: t.units.length, fronts: t.fronts.length, day: mid(days), worst: +Math.max(...days).toFixed(1), frame: mid(frames), drawn: document.querySelectorAll('.wr-unit').length }
    })
    console.log('큰 지도', JSON.stringify(r))
    assert.ok(r.provinces === 1000 && r.fronts > 0 && r.drawn > 0 && r.day < 30 && r.frame < 120, JSON.stringify(r))
    await ctx.close()
  }

  const look = async (theme, lang) => {
    const { ctx, p } = await open(theme, lang)
    // 언어와 테마 간 같은 지형과 전선을 비교한다. 무작위 지도에서는 40일 전에 전쟁이 끝날 수 있다.
    await p.evaluate(() => {
      let seed = 42
      gameSession.random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296)
    })
    if (lang === 'en') await p.evaluate(() => { document.getElementById('nationNameInput').value = 'Federal Republic of Germany' })
    await start(p)
    await p.evaluate(() => {
      HemiPlay.setOwn('depth_military', 'full')
      const M = war(), t = HemiWar.state, e = M.api.live(), foe = M.api.beside(e)[0]
      M.api.begin({ at: foe, cause: 'none', goal: 'territory' }, 0); M.api.days(40)
      const x = W.index(t, M.api.env()), w = t.wars[0], i = x.own.indexOf(foe)
      W.seize(t, x, i, t.home); t.damage[e.g.list[i].key] = 0.4; t.calls.push({ war: w.id, by: foe, side: 'b', until: t.day + 20 })
      t.payments.push({ from: t.home, to: foe, percent: 0.5, until: e.w.month + 20 })
      w.offer = { by: 'b', terms: { ...W.noTerms(), percent: 1, months: 24, payer: foe, disarm: foe }, day: t.day }
      M.ui.units = [t.units.find((u) => u.owner === t.home && e.c.unit(u.type).branch === 'land').id]; M.ui.at = e.g.list[i].key; clearDialogs(); M.showDisp?.(); HemiWorldMap.show()
    })
    for (const v of VIEWS) {
      await p.evaluate((x) => { clearDialogs(); war().go(x) }, v); await open2(p); await p.waitForTimeout(80)
      const bad = await p.evaluate(() => {
        const box = document.getElementById('contentWar'), text = simState.parties.reduce((s, x) => s.split(x.name).join(''), box.innerText) // 정당 이름은 프리셋 자료다
        const wide = [...box.querySelectorAll('button,.pp-card,h3,.nw-row,select,input')].filter((n) => n.offsetParent && !n.closest('.wr-list,.pvk-scroll') && n.getBoundingClientRect().right > box.getBoundingClientRect().right + 2).map((n) => n.className + ':' + n.textContent.slice(0, 40))
        return { keys: text.match(/(?:pv|sim)\.[a-zA-Z.]+_?\w*/g) || [], odd: text.match(/undefined|NaN|Infinity|\[object|\{[a-z]+\}/g) || [], hangul: document.documentElement.lang === 'en' ? (text.match(/[가-힣]{2,}/g) || []).slice(0, 5) : [], wide, empty: text.length < 40 }
      })
      assert.deepEqual({ v, theme, lang, ...bad }, { v, theme, lang, keys: [], odd: [], hangul: [], wide: [], empty: false })
      if (shots) await p.screenshot({ path: `${shots}/${theme}-${lang}-${v}.png` })
    }
    assert.ok((await p.locator('.wr-line line').count()) > 0); assert.ok((await p.locator('.wr-shade > *').count()) > 0)
    for (const m of ['supply', 'terrain', 'damage', 'control']) {
      await p.evaluate((x) => { war().go('overview'); document.querySelector(`#contentWar [data-a="mode"][data-v="${x}"]`).click() }, m); await p.waitForTimeout(60)
      if (shots && m !== 'control') await p.screenshot({ path: `${shots}/${theme}-${lang}-map-${m}.png` })
    }
    await ctx.close()
  }
  try {
    const only = process.argv[2], on = (k) => !only || only === k
    await Promise.all([on('flow') && flow(), on('rule') && rule(), on('long') && long(), on('big') && big()])
    if (on('look')) for (const set of [[['tno', 'kr'], ['dark', 'en'], ['light', 'kr']], [['tno', 'en'], ['dark', 'kr'], ['light', 'en']]]) await Promise.all(set.map((x) => look(...x)))
    assert.deepEqual([...new Set(errors)], [])
    console.log('War passed: ' + (only || 'all'))
  } finally { await browser.close() }
})().catch((e) => { console.error(e); process.exitCode = 1 })
