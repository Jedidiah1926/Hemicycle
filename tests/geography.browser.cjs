// 세계 › 지리 — 공간 엔진을 화면에서 쓰고, 저장하고, 전쟁 · 경제권 · 선거구 · 외교와 같은 자료를 보는지 확인한다
//   node tools/run-tests.cjs tests/geography.browser.cjs        (묶음만: node tests/geography.browser.cjs flow | link | old | size | look)
// 지도와 숫자는 모두 시험용이다. 실제 나라의 통계가 아니다
const { chromium } = require('playwright'), assert = require('node:assert/strict')
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', shots = process.env.SHOTS
const VIEWS = ['overview', 'province', 'admin', 'layers', 'network', 'history']
;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true }), errors = []
  const open = async (theme, lang, size = [1440, 950]) => {
    const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, acceptDownloads: true })
    await ctx.route('https://fonts.g*/**', (r) => r.abort())
    await ctx.addInitScript(([t, l]) => { if (t) localStorage.setItem('hemiThemeMode', t); if (l) localStorage.setItem('hemiLang', l) }, [theme, lang])
    const p = await ctx.newPage()
    p.on('pageerror', (e) => errors.push(e.stack || e.message))
    p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|404/.test(m.text())) errors.push(m.text()) })
    await p.goto(base + '/index.html')
    await p.evaluate(() => sessionStorage.setItem('hemiBootPresetId', 'builtin:germany'))
    await p.goto(base + '/main.html')
    await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && (activeSlotId || unsavedPlay) && !document.getElementById('hemiLoad'), null, { timeout: 60000 })
    await p.evaluate(() => {
      [['nationDateYear', 2024], ['nationDateMonth', 1], ['nationDateDay', 1]].forEach(([i, v]) => { document.getElementById(i).value = v })
      updateDispInfoBar(); HemiEconomy.ensureInit()
      window.G = HemiGeography; window.geo = () => HemiKit.mods.geography
      window.clearDialogs = () => document.querySelectorAll('.hemi-dialog-overlay button, .sm-overlay button').forEach((b) => b.click())
      window.flat = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, flat(v[k])])) : Array.isArray(v) ? v.map(flat) : v)
      // 되돌리기와 저장을 견줄 때 쓰는 공간 자료 전체
      window.spatial = () => { const a = G.atlas; return JSON.stringify(flat({ doc: a.save(), owners: a.keys().map((k) => [k, a.owner(k), a.name(k)]), shapes: a.shapes() })) }
      // 여섯 나라의 밑그림 지도
      window.sketch = () => {
        const l = HemiHistory.ranking.rows, own = l.find((r) => r.self), rows = [own, ...l.filter((r) => r !== own).slice(0, 5)]
        HemiWorldMap.importData(HemiElection.warfare.sketchMap(rows.map((r) => ({ id: String(r.id), name: r.name, weight: 1, self: !!r.self })), 7, '시험 지도')); clearDialogs()
        window.me = String(HemiHistory.ranking.rows.find((r) => r.self).id)
        const a = G.atlas, mine = a.members('owner', me)
        // 국경에 닿은 우리 땅과 그 너머
        for (const k of mine) for (const q of a.borders(k).keys()) if (a.owner(q) && a.owner(q) !== me) return { me, near: k, over: q, foe: a.owner(q), mine }
      }
    })
    p.setDefaultTimeout(8000)
    return { ctx, p }
  }
  const go = (p, v) => p.evaluate((x) => { geo().go(x); document.querySelectorAll('#contentGeography details').forEach((d) => { d.open = true }) }, v)
  const box = '#contentGeography '
  const click = (p, a, v) => p.locator(`${box}[data-a="${a}"]` + (v == null ? '' : `[data-v="${v}"]`)).first().click()
  const pick = (p, k, o) => p.locator(`#contentDispWorldmap [data-wm-key="${k}"], [data-wm-key="${k}"]`).first().click({ force: true, ...o })

  const flow = async () => {
    const { ctx, p } = await open()
    await go(p, 'overview'); await p.locator(box + '[data-a="openMap"]').waitFor() // 지도가 없을 때
    const at = await p.evaluate(() => { const r = sketch(); HemiPlay.setOwn('depth_administration', 'full'); return r })
    assert.ok(at)
    // 읽기만 하면 세이브에 아무것도 더하지 않는다
    await go(p, 'overview'); await p.evaluate(() => HemiWorldMap.show()); await p.waitForTimeout(150)
    assert.equal(await p.evaluate(() => getAppState().worldMap.extra?.geography ?? null), null)

    // ----- 지도에서 고르기 -----
    await pick(p, at.near); await pick(p, at.over, { modifiers: ['Shift'] })
    assert.deepEqual(await p.evaluate(() => [geo().ui.view, [...geo().ui.set].sort()]), ['province', [at.near, at.over].sort()])
    await pick(p, at.over)
    assert.equal(await p.evaluate(() => document.querySelectorAll('.gg-pick > *').length >= 0 && geo().ui.at), at.over)

    // ----- 점령: 법적 영유국은 그대로 -----
    await go(p, 'province'); const start = await p.evaluate(() => spatial())
    await p.locator(box + '[data-set="u/set1/occupy"]').selectOption(at.me)
    assert.deepEqual(await p.evaluate((k) => [G.atlas.owner(k), G.atlas.controller(k), G.atlas.occupier(k), G.atlas.history().at(-1).kind], at.over), [at.foe, at.me, at.me, 'occupation'])
    await p.locator(box + '[data-set="u/mode"]').selectOption('controller')
    await p.waitForFunction(([k, id]) => document.querySelector(`[data-wm-key="${k}"]`).getAttribute('fill') === HemiWorldMap.colorOf(id) || getComputedStyle(document.querySelector(`[data-wm-key="${k}"]`)).fill === (() => { const d = document.createElement('i'); d.style.color = HemiWorldMap.colorOf(id); document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c })(), [at.over, at.me])
    await click(p, 'undo'); assert.equal(await p.evaluate(() => spatial()), start)
    await click(p, 'redo'); assert.equal(await p.evaluate((k) => G.atlas.occupier(k), at.over), at.me)

    // ----- 양도: 지도의 영토와 함께 바뀐다 -----
    await p.locator(box + '[data-set="u/set1/transfer"]').selectOption(at.me)
    assert.deepEqual(await p.evaluate((k) => [HemiWorldMap.state.owners[k], G.atlas.owner(k), G.atlas.history().at(-1).kind], at.over), [at.me, at.me, 'cession'])

    // ----- 자료 없음과 0 -----
    const pop = p.locator(box + '[data-set="u/rec/population"]'), put = async (n, v) => { await p.waitForTimeout(60); await n.fill(v); await n.press('Tab'); await p.waitForTimeout(60) }
    await put(pop, '0')
    assert.deepEqual(await p.evaluate((k) => [G.atlas.value(k, 'population').value, G.atlas.record(k).population], at.over), [0, 0])
    await put(pop, '')
    assert.equal(await p.evaluate((k) => G.atlas.record(k).population ?? null, at.over), null)
    await put(pop, '12,345')
    await p.locator(box + '[data-set="u/rec/climate"]').selectOption('temperate')
    const bad = p.locator(box + '[data-set="u/rec/urban"]')
    await put(bad, '900')
    assert.deepEqual(await p.evaluate((k) => [G.atlas.record(k).population, G.atlas.record(k).climate, G.atlas.record(k).urban ?? null], at.over), [12345, 'temperate', null])

    // ----- 나누기 · 합치기 -----
    const before = await p.evaluate((k) => ({ n: G.atlas.keys().length, pop: HemiElection.geography.stats(G.atlas, G.atlas.keys()).population.value, area: G.atlas.topology.site(k).geo.area }), at.over)
    await click(p, 'split')
    const cut = await p.evaluate((k) => { const a = G.atlas, e = a.history().at(-1), [x] = e.structure.added; return { kind: e.kind, x, n: a.keys().length, drawn: document.querySelectorAll(`[data-wm-key="${x}"]`).length, owner: HemiWorldMap.state.owners[x], pop: HemiElection.geography.stats(a, a.keys()).population.value, area: a.topology.site(k).geo.area + a.topology.site(x).geo.area } }, at.over)
    assert.deepEqual([cut.kind, cut.n, cut.drawn > 0, cut.owner, cut.pop], ['split', before.n + 1, true, at.me, before.pop]); assert.ok(Math.abs(cut.area / before.area - 1) < 1e-6)
    await pick(p, at.over); await pick(p, cut.x, { modifiers: ['Shift'] }); await go(p, 'province'); await click(p, 'merge')
    assert.deepEqual(await p.evaluate((k) => [G.atlas.keys().length, G.atlas.record(k).population, G.atlas.history().at(-1).kind], at.over), [before.n, 12345, 'merge'])
    await click(p, 'undo'); assert.equal(await p.evaluate(() => G.atlas.keys().length), before.n + 1)
    await click(p, 'redo')

    // ----- 행정구역: 세계 › 지도의 주 이름에도 적힌다 -----
    await p.evaluate((k) => { geo().ui.at = k; geo().ui.set = [] }, at.near); await go(p, 'admin')
    await p.locator(box + '[data-set="u/newUnit/level"]').selectOption('state')
    await p.locator(box + '[data-set="u/newUnit/name"]').fill('갑주'); await p.keyboard.press('Tab')
    await click(p, 'addUnit')
    assert.deepEqual(await p.evaluate((k) => [HemiWorldMap.province(k).state, G.atlas.place(k).units.map((u) => u.name), HemiWorldMap.state.owners[k]], at.near), ['갑주', ['갑주'], at.me])

    // ----- 겹치는 선거구: 행정구역은 그대로 -----
    await go(p, 'layers')
    const admin = await p.evaluate(() => JSON.stringify(G.atlas.keys().map((k) => G.atlas.facet('admin', k))))
    await p.locator(box + '[data-set="u/newLayer/name"]').fill('시험 선거구'); await p.keyboard.press('Tab')
    await p.locator(box + '[data-set="u/newLayer/mixed"]').check(); await click(p, 'addLayer'); await go(p, 'layers')
    for (const n of ['제1구', '제2구']) { await p.locator(box + '[data-set="u/newZone"]').fill(n); await p.keyboard.press('Tab'); await click(p, 'addZone'); await go(p, 'layers') }
    await p.evaluate(() => { const l = G.atlas.layer(geo().ui.layer); geo().ui.zone = Object.keys(l.zones)[0]; geo().render() }); await go(p, 'layers')
    await p.locator(box + '[data-set="u/part"]').fill('30'); await p.keyboard.press('Tab'); await click(p, 'zonePart')
    assert.deepEqual(await p.evaluate((k) => G.atlas.zones(k, geo().ui.layer).map((x) => +x[1].toFixed(6)).sort(), at.near), [0.3, 0.7])
    assert.equal(await p.evaluate(() => JSON.stringify(G.atlas.keys().map((k) => G.atlas.facet('admin', k)))), admin)

    // ----- 경로: 출발지를 고르고 오른쪽 클릭 -----
    const far = at.mine.find((k) => k !== at.near && k !== at.over)
    await pick(p, at.near); await pick(p, far, { button: 'right' }); await p.locator('.gg-route').waitFor({ state: 'attached' })
    assert.deepEqual(await p.evaluate(() => [geo().ui.view, geo().ui.to]), ['network', far])
    await go(p, 'network'); await click(p, 'addLink')
    assert.equal(await p.evaluate(() => G.atlas.links().length), 1)
    await p.locator('.gg-link').waitFor({ state: 'attached' })

    // ----- 지난 날의 지도: 그사이 날짜가 가도 그대로 -----
    await p.evaluate(() => { advanceNationDate(40) }); for (let i = 0; i < 12; i++) { await p.evaluate(() => clearDialogs()); await p.waitForTimeout(50) }
    assert.equal(await p.evaluate(() => G.canUndo), false) // 날짜가 지나면 되돌리지 않는다
    await go(p, 'history'); const first = await p.evaluate(() => G.atlas.history().find((e) => e.kind === 'occupation').id)
    await click(p, 'entry', first); await p.waitForTimeout(80)
    assert.deepEqual(await p.evaluate((k) => { const a = G.atlas, v = a.at(a.history().find((e) => e.kind === 'occupation').day - 1); return [v.facet('owner', k), v.controller(k), a.owner(k)] }, at.over), [at.foe, at.foe, at.me])

    // ----- 세이브와 지도 파일 -----
    const saved = await p.evaluate(() => { const was = spatial(), s = JSON.parse(JSON.stringify(getAppState())); setAppState(s); clearDialogs(); return [was === spatial(), JSON.stringify(flat(getAppState().worldMap.extra.geography)) === JSON.stringify(flat(s.worldMap.extra.geography)), s.worldMap.extra.geography.version] })
    assert.deepEqual(saved, [true, true, 1])
    const file = await Promise.all([p.waitForEvent('download'), p.evaluate(() => document.getElementById('wmExport').click())]).then((r) => r[0].path())
    const was = await p.evaluate(() => spatial())
    await p.evaluate(() => { sketch() }); assert.notEqual(await p.evaluate(() => spatial()), was)
    await p.evaluate(() => { window.HemiUI.confirm = async () => true })
    await p.locator('#wmFile').setInputFiles({ name: 'a.hemimap', mimeType: 'application/octet-stream', buffer: require('node:fs').readFileSync(file) })
    await p.waitForFunction((x) => spatial() === x, was)
    await ctx.close()
  }

  // 같은 공간 자료를 다른 기능이 읽고 쓴다
  const link = async () => {
    const { ctx, p } = await open()
    const at = await p.evaluate(() => { HemiPlay.setOwn('depth_administration', 'full'); return sketch() })
    // ----- 전쟁: 점령의 원본은 하나 -----
    await p.evaluate(() => HemiKit.mods.war.go('overview')); await p.locator('#contentWar [data-a="turn"]').click(); await p.waitForFunction(() => !!HemiWar.state?.units.length)
    assert.equal(await p.evaluate(({ over, me }) => { const r = G.edit({ do: 'occupy', keys: [over], to: me }); return r.ok && HemiWar.state.control[over] }, at), at.me)
    await p.evaluate(({ over }) => { const W = HemiElection.warfare, t = HemiWar.state, e = HemiKit.mods.war.api.env(), x = W.index(t, e), i = e.g.at.get(over); W.seize(t, x, i, x.own[i]) }, at)
    assert.deepEqual(await p.evaluate(({ over }) => [G.atlas.occupier(over), G.atlas.history().at(-1).kind, G.atlas.history().at(-1).source], at), ['', 'liberation', 'war'])
    await p.evaluate(({ over, me }) => HemiWorldMap.applyOwners([{ key: over, to: me }], 'war'), at)
    assert.deepEqual(await p.evaluate(({ over }) => [G.atlas.owner(over), G.atlas.history().at(-1).kind, G.atlas.history().at(-1).source], at), [at.me, 'cession', 'war'])
    // 전쟁 지도도 지형과 기반시설을 공간 자료에서 읽고, 나눈 땅을 바로 안다
    const war = await p.evaluate(({ near }) => {
      const r = G.edit([{ do: 'record', keys: [near], patch: { infra: 91 } }]), r2 = G.edit({ do: 'split', key: near, line: (() => { const s = G.atlas.topology.site(near); return [[s.x - 0.3, s.y - 1e4], [s.x - 0.3, s.y + 1e4]] })() }), g = HemiKit.mods.war.api.env().g
      HemiKit.mods.war.api.days(3)
      return { ok: [r.ok, r2.ok], infra: g.list[g.at.get(near)].infra, has: g.at.has(r2.created[0]), stand: HemiWar.state.units.every((u) => G.atlas.has(u.at)), undo: G.canUndo }
    }, at)
    assert.deepEqual(war, { ok: [true, true], infra: 91, has: true, stand: true, undo: false })

    // ----- 경제권과 지역구 -----
    const two = await p.evaluate(() => HemiEconomy.districts().slice(0, 2)), mine = await p.evaluate(({ near, over }) => G.atlas.members('owner', me).filter((k) => k !== near && k !== over).slice(0, 2), at)
    // 경제권에 기록한 기반시설이 실제 지리 엔진을 거쳐 기술 보급에 쓰인다.
    const econ = await p.evaluate(([keys, d]) => {
      const rec = (link) => ({ pop: null, gdp: null, ind: null, infra: 64, link, est: false })
      HemiEconZones.write(keys.map((k, i) => [k, rec(d[i])]))
      const a = G.atlas, before = a.keys().map((k) => a.facet('admin', k)).join(), r = { pop: a.value(keys[0], 'population')?.value === HemiEconomy.state.dist[d[0]].pop, infra: a.value(keys[0], 'infra')?.value, dist: G.district(keys[0]), zones: Object.keys(a.layer('ext.electoral.house')?.zones || {}).length, no: G.edit({ do: 'record', keys: [keys[0]], patch: { population: 5 } }).code, cut: G.edit({ do: 'split', key: keys[0], line: [[0, 0], [1, 1]] }).code }
      if (!HemiTech.regions().some(region => region.roads === 1)) throw Error("기술 보급에 지역 기반시설이 반영되지 않았습니다")
      // 선거구만 바꾼다
      HemiKit.mods.districting.D.active.house = { of: { [d[1]]: d[0] }, names: { [d[0]]: '합친 선거구' } }
      return new Promise((f) => setTimeout(() => { const b = G.atlas, l = b.layer('ext.electoral.house'); f({ ...r, merged: Object.values(l.zones).map((z) => z.name), same: b.zones(keys[0], l.id)[0][0] === b.zones(keys[1], l.id)[0][0], admin: b.keys().map((k) => b.facet('admin', k)).join() === before }) }, 20))
    }, [mine, two])
    assert.deepEqual(econ, { pop: true, infra: 64, dist: two[0], zones: 2, no: 'managed', cut: 'managed', merged: ['합친 선거구'], same: true, admin: true })

    // ----- 다리: 선거구의 이어진 땅, 외교의 이웃 -----
    const bridge = await p.evaluate(([k]) => {
      const a = G.atlas, other = a.keys().find((q) => a.owner(q) && a.owner(q) !== me && !HemiGeography.network.neighbours(me).has(a.owner(q)))
      if (!other) return 'none'
      const r = G.edit({ do: 'link.add', link: { kind: 'bridge', a: k, b: other } })
      return [r.ok, G.crossings().flat().includes(a.owner(other)), G.network.neighbours(me).has(a.owner(other)), G.network.route(k, other, { mode: 'land' }).steps.length, (advanceNationDate(31), clearDialogs(), HemiForeign.world.countries[me].neighbors.includes(a.owner(other)))]
    }, mine)
    assert.deepEqual(bridge, [true, true, false, 2, true]) // neighbours는 맞닿은 국경만 센다
    assert.deepEqual(await p.evaluate(([a, b]) => { G.edit({ do: 'link.add', link: { kind: 'ferry', a, b } }); return G.bridges() }, mine), [two])

    // ----- 시나리오 조건과 효과 -----
    const rule = await p.evaluate(({ over, foe }) => {
      const name = HemiHistory.ranking.rows.find((r) => String(r.id) === foe).name
      const c = (type, o) => HemiKit.ruleFns.cond[type](o), give = { place: over, name, of: 'cede' }
      const was = c('geo_hold', { place: over, name, of: 'legal', gte: 100 }); HemiKit.ruleFns.eff.geo_give(give)
      return [was, c('geo_hold', { place: over, name, of: 'legal', gte: 100 }), c('geo_parts', { name, gte: 1 }), G.atlas.history().at(-1).source]
    }, at).catch((e) => String(e))
    assert.deepEqual(rule, [false, true, true, 'script'])
    await ctx.close()
  }

  // 예전 세이브 · 망가진 자료 · 새 버전 자료
  const old = async () => {
    const { ctx, p } = await open()
    await p.evaluate(() => sketch())
    const r = await p.evaluate(() => {
      const s = JSON.parse(JSON.stringify(getAppState())), out = {}, load = (g, more) => { const c = JSON.parse(JSON.stringify(s)); c.worldMap.extra = { ...(c.worldMap.extra || {}), ...(g === undefined ? {} : { geography: g }), ...more }; setAppState(c); clearDialogs(); return G.atlas }
      out.plain = [load().keys().length, getAppState().worldMap.extra?.geography ?? null]
      // 예전 지도의 권역 · 주 글자는 행정구역이 된다
      const k = G.atlas.keys()[0]; HemiWorldMap.applyProvinces([[k, { region: '북부', state: '을주' }]]); G.touch('provinces')
      out.text = G.atlas.place(k).units.map((u) => [u.level, u.name])
      out.broken = [5, 'x', [], { version: 1, units: [null], layers: { a: 7 }, records: { [k]: { population: 'NaN', urban: -4 }, zz: { population: 3 } }, control: { [k]: {} }, history: [{}, null, { id: 1 }] }, { version: 1, __proto__: null, levels: 'q' }].map((g) => load(g).keys().length)
      out.keep = (load({ version: 99, secret: { a: 1 } }), getAppState().worldMap.extra.geography)
      out.edit = G.edit({ do: 'claim', keys: [k], by: me, on: true }).ok
      out.still = getAppState().worldMap.extra.geography
      return out
    })
    const n = r.plain[0]
    assert.ok(n > 30); assert.deepEqual(r, { plain: [n, null], text: [['region', '북부'], ['state', '을주']], broken: [n, n, n, n, n], keep: { version: 99, secret: { a: 1 } }, edit: false, still: { version: 99, secret: { a: 1 } } })
    await go(p, 'province'); assert.match(await p.locator(box).innerText(), /더 새로운 버전/)
    await ctx.close()
  }

  // 구역 2,000개를 열고 고치고 저장한다. 되풀이해도 지도 조각이 쌓이지 않아야 한다
  const size = async () => {
    const { ctx, p } = await open()
    await p.evaluate(() => sketch())
    const r = await p.evaluate(async () => {
      const ids = HemiHistory.ranking.rows.slice(0, 20).map((v) => String(v.id)), C = 50, R = 40, out = {}
      const m = HemiElection.warfare.sketchMap(ids.map((id) => ({ id, name: id, weight: 1, self: id === me })), 7, '큰 지도'), shapes = [], owners = {}
      for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) { const key = 'b' + x + '_' + y; shapes.push({ key, tag: 'rect', attrs: { x: String(x * 30), y: String(y * 30), width: '30', height: '30' } }); owners[key] = ids[(Math.floor(y / 10) * 5 + Math.floor(x / 10)) % ids.length] }
      Object.assign(m.district.svgMap, { viewBox: `0 0 ${C * 30} ${R * 30}`, shapes }); m.worldMap.owners = owners; if (m.district.names) m.district.names.house = {}
      const time = async (k, f) => { const s = performance.now(); await f(); out[k] = Math.round(performance.now() - s) }, frame = () => new Promise(requestAnimationFrame)
      HemiWorldMap.importData(m); clearDialogs(); HemiPlay.setOwn('depth_administration', 'full')
      await time('open', async () => { geo().go('overview'); HemiWorldMap.show(); await frame() })
      await time('edit', () => G.edit({ do: 'occupy', keys: ['b9_5'], to: ids[1] }))
      await time('draw', async () => { geo().render(); HemiWorldMap.restyle(); await frame() })
      await time('split', () => { if (!G.edit({ do: 'split', key: 'b20_20', line: [[610, 0], [610, 9999]] }).ok) throw Error('split') })
      await time('undo', () => { if (!G.undo()) throw Error('undo') })
      await time('store', () => { G.edit({ do: 'claim', keys: ['b1_1'], by: ids[3], on: true }); G.store() })
      out.kb = Math.round(JSON.stringify(HemiWorldMap.state.extra.geography).length / 1024)
      const nodes = () => document.querySelectorAll('*').length, go = async () => { for (const v of ['province', 'network', 'admin', 'history', 'overview']) { geo().ui.at = 'b3_3'; geo().go(v); await frame(); await frame() } }
      await go(); const a = nodes(); for (let i = 0; i < 6; i++) await go(); out.grow = nodes() - a
      return out
    })
    console.log('구역 2,000개', JSON.stringify(r))
    assert.ok(r.open < 4000 && r.edit < 600 && r.split < 1500 && r.undo < 2500 && r.store < 600 && r.grow === 0, JSON.stringify(r))
    await ctx.close()
  }

  // 세 테마 · 두 언어 · 다섯 해상도. 글자와 단추가 넘치거나 번역이 빠지지 않는지
  const look = async (theme, lang, size) => {
    const { ctx, p } = await open(theme, lang, size)
    await p.evaluate(() => {
      const r = sketch(), D = HemiPlay; D.setOwn('depth_administration', 'full')
      const t = (ko, en) => (document.documentElement.lang === 'en' ? en : ko)
      HemiHistory.ranking.rows.forEach((x, i) => { x.name = t('긴 이름의 가상 연방 공화국 ', 'United Federal Republic of Imaginaria ') + i })
      const go = (c) => { const x = G.edit(c); if (!x.ok) throw Error(x.code + ' ' + x.at); return x }
      if (document.documentElement.lang === 'en') document.getElementById('nationNameInput').value = 'Federal Republic of Germany'
      go(G.atlas.keys().map((k, i) => ({ do: 'record', keys: [k], patch: { names: { ko: '프로빈스 ' + i, en: 'Province ' + i } } })))
      go([{ do: 'scale', km: 3 }, { do: 'record', keys: r.mine, patch: { population: 98765432, surface: 123456.7, urban: 71.5, output: 1e9, infra: 55, access: 40, elevation: 1200, climate: 'continental', soil: 'permafrost', cover: 'cropland', industry: { agri: 0.1, manuf: 0.3, service: 0.6 }, transport: { road: 3, rail: 2, port: 1, air: 1 }, resources: { oil: 1234.5 }, rivers: ['R1', 'R2'], source: { kind: 'test', ref: 'test', year: 2024 } } },
        { do: 'unit.add', unit: { id: 'r1', level: 'region', name: t('북부 권역', 'Northern Administrative Region') }, keys: r.mine.slice(0, 4) },
        { do: 'unit.add', unit: { id: 's1', level: 'state', name: t('갑주', 'State of Upper Imaginaria'), parent: 'r1', capital: r.near }, keys: r.mine.slice(4, 7) },
        { do: 'layer.add', layer: { id: 'e1', kind: 'electoral', name: t('시험 선거구', 'Test constituencies'), mixed: true } },
        { do: 'zone.add', layer: 'e1', zone: { id: 'z1', name: t('제1구', 'First constituency') }, keys: r.mine.slice(0, 5) }, { do: 'zone.add', layer: 'e1', zone: { id: 'z2', name: t('제2구', 'Second constituency') }, keys: r.mine.slice(5) },
        { do: 'link.add', link: { kind: 'bridge', a: r.near, b: G.atlas.keys().at(-1), name: t('큰 다리', 'Great Bridge') } }])
      go({ do: 'occupy', keys: [r.over], to: r.me }); go({ do: 'claim', keys: [r.near], by: r.foe, on: true }); go({ do: 'transfer', keys: [r.over], to: r.me })
      Object.assign(geo().ui, { at: r.near, to: G.atlas.keys().at(-1), unit: 's1', layer: 'e1', zone: 'z1', entry: G.atlas.history()[0].id }); HemiWorldMap.show(); clearDialogs()
    })
    for (const v of VIEWS) {
      await go(p, v); await p.waitForTimeout(60)
      const bad = await p.evaluate(() => {
        const box = document.getElementById('contentGeography'), edge = box.getBoundingClientRect().right + 2, text = simState.parties.reduce((s, x) => s.split(x.name).join(''), box.innerText).replace(/한국어|시험 지도/g, '')
        const all = [...box.querySelectorAll('button,.pp-card,h3,.nw-row,select,input,.pvk-stat,td,th')].filter((n) => n.offsetParent && !n.closest('.pvk-scroll,.gg-list'))
        return {
          keys: text.match(/(?:pv|sim)\.[a-zA-Z.]+_?\w*/g) || [], odd: text.match(/undefined|NaN|Infinity|\[object|\{[a-z]+\}/g) || [], hangul: document.documentElement.lang === 'en' ? (text.match(/[가-힣]{2,}/g) || []).slice(0, 5) : [],
          wide: all.filter((n) => n.getBoundingClientRect().right > edge || (n.matches('button') && n.scrollWidth > n.clientWidth + 1)).map((n) => n.className + ':' + n.textContent.slice(0, 40)), empty: text.length < 40,
        }
      })
      assert.deepEqual({ v, theme, lang, ...bad }, { v, theme, lang, keys: [], odd: [], hangul: [], wide: [], empty: false })
      if (shots) await p.screenshot({ path: `${shots}/${theme}-${lang}-${v}.png` })
    }
    // 고른 단추와 글자가 배경과 구별된다
    const low = await p.evaluate(() => {
      const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number), lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0)
      const back = (n) => { for (; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.length && (c[3] ?? 1) > 0.9) return c } return [255, 255, 255] }
      return [...document.querySelectorAll('#contentGeography .fx-link, #contentGeography .nw-dim, #contentGeography td, #contentGeography b')].filter((n) => n.offsetParent && n.textContent.trim() && !n.querySelector('button')).map((n) => { const a = lum(rgb(getComputedStyle(n).color)), b = lum(back(n)); return [n.textContent.slice(0, 20), +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2)] }).filter((x) => x[1] < 4).slice(0, 5)
    })
    assert.deepEqual({ theme, lang, low }, { theme, lang, low: [] })
    for (const m of ['terrain', 'id', 'density', 'infra', 'access', 'days', 'level:state', 'layer:e1']) { await p.evaluate((x) => { geo().ui.mode = x; geo().render(); HemiWorldMap.restyle() }, m); if (shots) { await p.waitForTimeout(60); await p.screenshot({ path: `${shots}/${theme}-${lang}-map-${m.replace(':', '-')}.png` }) } }
    // 가장 간단한 단계에서는 고치는 칸이 없다
    await p.evaluate(() => HemiPlay.setOwn('depth_administration', 'auto'))
    assert.deepEqual(await p.evaluate(() => { geo().go('province'); return [document.querySelectorAll('#contentGeography [data-set^="u/rec"], #contentGeography [data-set^="u/set1"]').length, HemiSideViews.subTabGeography.list().map((x) => x.id)] }), [0, ['overview', 'province', 'history']])
    await ctx.close()
  }
  try {
    const only = process.argv[2], on = (k) => !only || only === k
    await Promise.all([on('flow') && flow(), on('link') && link(), on('old') && old(), on('size') && size()])
    if (on('look')) for (const set of [[['tno', 'kr', [1280, 720]], ['dark', 'en', [1366, 768]], ['light', 'kr', [1500, 1000]]], [['tno', 'en', [1920, 1080]], ['dark', 'kr', [2560, 1440]], ['light', 'en', [1280, 720]]]]) await Promise.all(set.map((x) => look(...x)))
    assert.deepEqual([...new Set(errors)], [])
    console.log('Geography passed: ' + (only || 'all'))
  } finally { await browser.close() }
})().catch((e) => { console.error(e); process.exitCode = 1 })
