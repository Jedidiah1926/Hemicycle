// 세계 › 지도 표현 — 그리기 엔진 · 열두 모드 · 레이어 · 고르기 · 찾기 · 품질과 안전한 전환, 그리고 그래픽이 시뮬레이션을 바꾸지 않는지
//   node tools/run-tests.cjs tests/cartography.browser.cjs      (묶음만: node tests/cartography.browser.cjs modes | layers | ux | engine | same | look)
// 지도와 숫자는 모두 시험용 격자다 (frontend/src/core/geography/fixtures.ts). 실제 나라의 통계가 아니다
const { chromium } = require('playwright'), assert = require('node:assert/strict'), zlib = require('node:zlib')
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', shots = process.env.SHOTS
const MODES = ['political', 'terrain', 'elevation', 'imagery', 'climate', 'hydro', 'population', 'economy', 'election', 'military', 'diplomacy', 'history']
const near = (a, b, d = 12) => a.every((v, i) => Math.abs(v - b[i]) <= d)
/** 가로 네 칸짜리 색 띠 PNG */
const png = () => {
  const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let i = 0; i < 8; i++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1 } return ~c >>> 0 }
  const part = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), n = Buffer.alloc(4), e = Buffer.alloc(4); n.writeUInt32BE(d.length); e.writeUInt32BE(crc(b)); return Buffer.concat([n, b, e]) }
  const head = Buffer.alloc(13); head.writeUInt32BE(64, 0); head.writeUInt32BE(40, 4); head[8] = 8; head[9] = 2
  const row = Buffer.concat([Buffer.from([0]), ...Array.from({ length: 64 }, (_, x) => Buffer.from([[200, 40, 40], [40, 160, 60], [50, 70, 200], [220, 200, 60]][x >> 4]))])
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', zlib.deflateSync(Buffer.concat(Array(40).fill(row)))), part('IEND', Buffer.alloc(0))])
}
;(async () => {
  const { grid } = await import('../frontend/src/core/geography/fixtures.ts')
  const world = (cols, rows, rich = true) => {
    const w = grid(cols, rows, { sea: (x, y) => !rich && x > 1e9 }), wave = (x, y, k) => Math.sin((x / cols) * 6 + k) * Math.cos((y / rows) * 5 - k)
    const records = Object.fromEntries(w.shapes.map((s) => {
      const [x, y] = s.key.slice(1).split('_').map(Number), r = { ...w.records[s.key] }, h = wave(x, y, 1)
      if (x >= cols - 2) return [s.key, { kind: 'sea', depth: 200 + y * 90, waters: ['territorial', 'eez', 'high'][(x + y) % 3], source: { kind: 'test' } }]
      Object.assign(r, { elevation: Math.round(Math.max(0, 900 + h * 1700)), terrain: h > 0.45 ? 'mountain' : h > 0.1 ? 'hills' : h < -0.5 ? 'wetland' : r.terrain, climate: ['polar', 'continental', 'temperate', 'arid', 'tropical'][Math.min(4, Math.floor((y / rows) * 5))], surface: 400, industry: [{ agri: 0.6, manuf: 0.2, service: 0.2 }, { agri: 0.1, manuf: 0.6, service: 0.3 }, { agri: 0.1, manuf: 0.2, service: 0.7 }][(x * 3 + y) % 3] })
      if (x % 7 === 3) r.rivers = ['시험강']
      if ((x + y) % 6 === 0) r.resources = { oil: 5 + x }
      if (x === 0 && y === 0) return [s.key, { source: { kind: 'test' } }] // 아무것도 모르는 곳
      return [s.key, r]
    }))
    const geo = Object.fromEntries(w.shapes.map((s) => { const [x, y] = s.key.slice(1).split('_').map(Number), r = records[s.key]; return [s.key, { region: 'R' + Math.floor(x / 5), state: 'S' + Math.floor(x / 5) + '-' + Math.floor(y / 4), terrain: r.terrain || '', elevation: r.elevation ?? null, terrainColor: '' }] }))
    const river = []; for (let y = 1; y < rows - 1; y++) river.push(3 * 20 + 10 + Math.sin(y) * 6, y * 20 + 10)
    return { preset: { format: 'hemicycle-districts', version: 1, meta: { name: '시험용 격자' }, district: { mapMode: 'svg', names: { house: Object.fromEntries(w.shapes.map((s) => [s.key, '땅 ' + s.key.slice(1)])) }, svgMap: { viewBox: w.viewBox.join(' '), shapes: w.shapes } }, worldMap: { version: 1, countries: [], owners: w.owners, colors: {}, ...(rich ? { geography: { version: 1, records }, provinceGeography: geo, rivers: [{ name: '시험강', points: river, flow: 0.9 }] } : {}) } }, w }
  }
  const small = world(24, 14), large = world(40, 25)
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true }), errors = []
  const open = async ({ theme = 'light', lang = 'kr', size = [1440, 950], engine = 'auto', quality, map = small.preset } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] } })
    await ctx.route('https://fonts.g*/**', (r) => r.abort())
    await ctx.addInitScript(([t, l, e, q]) => { localStorage.setItem('hemiThemeMode', t); localStorage.setItem('hemiLang', l); if (!localStorage.getItem('hemiMapView')) localStorage.setItem('hemiMapView', JSON.stringify({ engine: e, quality: q })) }, [theme, lang, engine, quality])
    const p = await ctx.newPage()
    p.on('pageerror', (e) => errors.push(e.stack || e.message))
    p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|404/.test(m.text())) errors.push(m.text()) })
    await p.goto(base + '/index.html'); await p.evaluate(() => sessionStorage.setItem('hemiBootPresetId', 'builtin:germany')); await p.goto(base + '/main.html')
    await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && (activeSlotId || unsavedPlay) && !document.getElementById('hemiLoad'), null, { timeout: 30000 })
    await p.evaluate(async (map) => {
      [['nationDateYear', 2024], ['nationDateMonth', 1], ['nationDateDay', 1]].forEach(([i, v]) => { document.getElementById(i).value = v }); updateDispInfoBar(); HemiEconomy.ensureInit()
      window.C = () => HemiKit.mods.cartography; window.V = HemiMapView
      window.load = async (map) => { const id = HemiHistory.ranking.rows.map((v) => String(v.id)), own = {}; for (const [k, v] of Object.entries(map.worldMap.owners)) own[k] = id[+v.slice(1) % id.length]; HemiWorldMap.importData({ ...map, worldMap: { ...map.worldMap, owners: own } }); document.querySelectorAll('.hemi-dialog-overlay button').forEach((b) => b.click()); await new Promise((r) => setTimeout(r, 30)) }
      window.calm = async () => { await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); await HemiWorldMap.ready(); await new Promise((r) => requestAnimationFrame(r)) }
      await load(map); C().go('modes'); HemiWorldMap.show(); await calm()
      /** 프로빈스 한가운데의 화면 좌표 */
      window.at = (k) => { const b = V.view?.boxOf(HemiWorldMap.indexOf(k)) || HemiGeography.atlas.topology.site(k).geo.box, m = HemiWorldMap.svg.getScreenCTM(), q = new DOMPoint((b[0] + b[2]) / 2, (b[1] + b[3]) / 2).matrixTransform(m); return [q.x, q.y] }
      /** 그림판에서 그 자리의 색 */
      window.ink = async (k, dx = 0, dy = 0) => { await calm(); const c = document.querySelector('#wmViewport > canvas.gr-base'), r = c.getBoundingClientRect(), [x, y] = at(k), t = document.createElement('canvas'); t.width = c.width; t.height = c.height; if (c.getContext('2d')) t.getContext('2d').drawImage(c, 0, 0); else { V.view.redraw(); await new Promise((r) => requestAnimationFrame(r)); t.getContext('2d').drawImage(c, 0, 0) } return [...t.getContext('2d').getImageData(Math.round((x - r.left + dx) * c.width / r.width), Math.round((y - r.top + dy) * c.height / r.height), 1, 1).data] }
    }, map)
    p.setDefaultTimeout(8000)
    return { ctx, p }
  }
  const box = '#contentCartography '
  const act = async (p, a, v) => { await p.locator(`${box}[data-a="${a}"]` + (v == null ? '' : `[data-v="${v}"]`)).first().click(); await p.evaluate(() => calm()) }
  const go = (p, v) => p.evaluate((v) => { C().go(v); document.querySelectorAll('#contentCartography details').forEach((d) => { d.open = true }) }, v)
  const shot = (p, name) => shots && p.screenshot({ path: `${shots}/${name}.png` })

  const modes = async () => {
    const { ctx, p } = await open()
    const before = await p.evaluate(() => { const s = getAppState(); return JSON.stringify([s.worldMap, s.pvCartography ?? null]) })
    for (const m of MODES) {
      await act(p, 'mode', m)
      const r = await p.evaluate(() => ({ legend: document.querySelector('.gr-legend').innerText, side: document.querySelector('#contentCartography').innerText, on: HemiMapView.prefs.setup.layers.filter((l) => l.on).map((l) => l.id) }))
      assert.ok(r.on.includes(m), m); assert.ok(r.legend.length > 5, m); assert.doesNotMatch(r.legend + r.side, /pv\.|undefined|NaN|\[object/, m)
      await shot(p, 'mode-' + m)
    }
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('#wmViewport > canvas')].map((c) => { const s = getComputedStyle(c); return [s.backgroundColor, s.borderTopWidth] })), Array(2).fill(['rgba(0, 0, 0, 0)', '0px']), '위의 그림판이 아래를 가리지 않는다')
    // 지형: 그림판의 색이 자료의 색과 같다. 모르는 곳은 칠하지 않고 '자료 없음'으로 센다
    await act(p, 'mode', 'terrain')
    await go(p, 'graphics'); await act(p, 'quality', 'low')
    const t = await p.evaluate(async () => { const k = HemiWorldMap.keys.find((k) => HemiGeography.atlas.value(k, 'terrain')?.value === 'farmland'); return { want: HemiCartography.parseColor(HemiWorldMapData.terrainColors.farmland), got: await ink(k), blank: await ink('p0_0'), legend: document.querySelector('.gr-legend').innerText } })
    assert.ok(near(t.got.slice(0, 3), t.want), JSON.stringify(t)); assert.ok(t.blank[3] < 200, '모르는 곳은 빗금뿐이다'); assert.match(t.legend, /자료 없음/)
    // 자료가 없는 지도에서는 어느 모드도 값을 지어내지 않는다
    await p.evaluate(async (m) => { await load(m); await calm() }, world(12, 8, false).preset); await go(p, 'modes')
    for (const m of ['terrain', 'elevation', 'climate', 'population', 'economy', 'election']) {
      await act(p, 'mode', m)
      const r = await p.evaluate(async () => ({ i: await ink('p3_3'), legend: document.querySelector('.gr-legend').innerText }))
      assert.ok(r.i[3] < 200, m + JSON.stringify(r)); assert.match(r.legend, /자료 없음|없습니다/, m)
    }
    await p.evaluate(async (m) => { await load(m); await calm() }, small.preset)
    assert.equal(await p.evaluate(() => { const s = getAppState(); return JSON.stringify([s.worldMap, s.pvCartography ?? null]) }), before, '보기만 하면 세이브가 그대로다')
    await ctx.close()
  }

  const layers = async () => {
    const { ctx, p } = await open()
    await act(p, 'mode', 'terrain'); await go(p, 'layers')
    await act(p, 'showLayer', 'population')
    assert.deepEqual(await p.evaluate(() => V.prefs.setup.layers.filter((l) => l.on).map((l) => l.id)), ['terrain', 'population'])
    const k = 'p5_5', mixed = await p.evaluate((k) => ink(k, 3, 3), k)
    await p.locator(box + '[data-set="u/op/population"]').fill('100'); await p.evaluate(() => calm())
    const full = await p.evaluate((k) => ink(k, 3, 3), k); assert.ok(!near(mixed.slice(0, 3), full.slice(0, 3), 4), JSON.stringify([mixed, full]))
    await act(p, 'down', 'population'); assert.deepEqual(await p.evaluate(() => V.prefs.setup.layers.filter((l) => l.on).map((l) => l.id)), ['population', 'terrain'])
    assert.equal(await p.locator(box + '.gr-layer').first().getAttribute('data-layer'), 'terrain')
    // 갈래의 색을 고르면 지도와 범례가 함께 바뀐다
    await go(p, 'graphics'); await act(p, 'quality', 'low'); await go(p, 'layers')
    const farm = await p.evaluate(() => HemiWorldMap.keys.find((k) => HemiGeography.atlas.value(k, 'terrain')?.value === 'farmland'))
    await p.locator(box + '[data-set="u/cat/terrain/farmland"]').fill('#ff00aa'); await p.evaluate(() => calm())
    assert.ok(near((await p.evaluate((k) => ink(k), farm)).slice(0, 3), [255, 0, 170]))
    assert.ok(await p.evaluate(() => [...document.querySelectorAll('.gr-legend i')].some((i) => getComputedStyle(i).backgroundColor === 'rgb(255, 0, 170)')))
    // 조합을 저장하고, 다시 켠 뒤에 부른다
    await p.locator(box + '[data-set="u/name"]').fill('시험 조합'); await p.locator(box + '[data-set="u/name"]').blur(); await act(p, 'save')
    await go(p, 'modes'); await act(p, 'mode', 'political')
    await p.evaluate(() => document.querySelector('#contentCartography [data-set="u/line/region"]').click()); await p.evaluate(() => calm())
    await p.locator(box + '[data-set="u/emphasis"]').selectOption('state'); await p.evaluate(() => calm())
    assert.match(await p.locator('.gr-legend').innerText(), /권역[\s\S]*주/)
    await shot(p, 'borders')
    await p.reload(); await p.waitForFunction(() => window.HemiMapView && typeof activeSlotId !== 'undefined' && !document.getElementById('hemiLoad'), null, { timeout: 30000 })
    assert.deepEqual(await p.evaluate(() => [HemiMapView.prefs.saved.map((x) => x.name), HemiMapView.prefs.setup.emphasis, HemiMapView.prefs.setup.lines.region, HemiMapView.prefs.quality]), [['시험 조합'], 'state', true, 'low'])
    await p.evaluate(() => { HemiKit.mods.cartography.def.on.load('0') })
    assert.deepEqual(await p.evaluate(() => { const s = HemiMapView.prefs.setup; return [s.layers.filter((l) => l.on).map((l) => l.id), s.layers.find((l) => l.id === 'terrain').colors, s.emphasis] }), [['population', 'terrain'], { farmland: '#ff00aa' }, ''])
    await ctx.close()
  }

  const ux = async () => {
    for (const [map, many] of [[small.preset, false], [large.preset, true]]) {
      const { ctx, p } = await open({ map }), nodes = () => p.evaluate(() => document.querySelectorAll('#wmSvg [data-wm-key]').length)
      assert.equal((await nodes()) < 5, many)
      const point = (k) => p.evaluate((k) => at(k), k), set = () => p.evaluate(() => [...C().ui.set].sort())
      await p.mouse.move(...(await point('p4_4'))); await p.waitForTimeout(60)
      assert.match(await p.locator('.gr-tip').innerText(), /땅 4_4/); assert.equal(await p.evaluate(() => document.querySelector('[data-wm-key="p4_4"]:hover')?.querySelector('title').textContent), '')
      await p.mouse.click(...(await point('p4_4'))); assert.deepEqual(await set(), ['p4_4'])
      await p.keyboard.down('Shift'); await p.mouse.click(...(await point('p6_4'))); assert.deepEqual(await set(), ['p4_4', 'p6_4'])
      await p.mouse.click(...(await point('p6_4'))); assert.deepEqual(await set(), ['p4_4'])
      const a = await point('p8_3'), b = await point('p10_5')
      await p.mouse.move(a[0] - 9, a[1] - 9); await p.mouse.down(); await p.mouse.move(b[0] + 9, b[1] + 9, { steps: 4 }); await p.mouse.up(); await p.keyboard.up('Shift')
      assert.deepEqual(await set(), ['p10_3', 'p10_4', 'p10_5', 'p4_4', 'p8_3', 'p8_4', 'p8_5', 'p9_3', 'p9_4', 'p9_5'])
      assert.equal(await p.evaluate(() => document.querySelectorAll('.gr-pick path').length), 2)
      // 휠: 마우스 아래의 땅이 제자리에 있다
      const spot = await point('p7_7'), z = await p.evaluate(() => HemiWorldMap.camera.zoom)
      await p.mouse.move(...spot); await p.mouse.wheel(0, -400); await p.waitForTimeout(80)
      const after = await point('p7_7'); assert.ok(near(after, spot, 1.5), JSON.stringify([spot, after])); assert.ok((await p.evaluate(() => HemiWorldMap.camera.zoom)) > z * 1.3)
      // 끌면 움직이고 고른 것은 그대로다
      const cam = await p.evaluate(() => HemiWorldMap.camera.x); await p.mouse.down(); await p.mouse.move(spot[0] + 90, spot[1] + 10, { steps: 3 }); await p.mouse.up()
      assert.ok((await p.evaluate(() => HemiWorldMap.camera.x)) < cam); assert.equal((await set()).length, 10)
      // 찾기 → 이동
      await go(p, 'find'); await p.locator(box + '[data-set="u/q"]').fill('12_9'); await p.locator(box + '[data-set="u/q"]').blur()
      await act(p, 'goPlace', 'p12_9'); const c = await p.evaluate(() => { const b = HemiWorldMap.svg.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2] })
      assert.ok(near(await point('p12_9'), c, 3)); assert.deepEqual(await set(), ['p12_9'])
      const nation = await p.evaluate(() => { const id = HemiGeography.atlas.owner('p4_4'), r = HemiHistory.ranking.rows.find((r) => String(r.id) === id); return { id, name: r.self ? document.getElementById('nationNameInput').value : r.name, n: HemiGeography.atlas.members('owner', id).length } })
      await p.locator(box + '[data-set="u/q"]').fill(nation.name); await p.locator(box + '[data-set="u/q"]').blur(); await act(p, 'goNation', nation.id); assert.equal((await set()).length, nation.n)
      await act(p, 'toGeo'); assert.deepEqual(await p.evaluate(() => [HemiWorldMap.layer, HemiKit.mods.geography.ui.set.length]), ['geography', nation.n])
      // 지리 지도와 전쟁 지도의 조작은 그대로다
      await p.evaluate(() => HemiWorldMap.fit()); await p.evaluate(() => calm()); await p.mouse.click(...(await point('p4_4'))); assert.equal(await p.evaluate(() => HemiKit.mods.geography.ui.at), 'p4_4')
      // 칠하기: 도형이 없는 지도에서도 붓이 닿은 곳이 모두 바뀐다
      await p.evaluate(() => { switchSubTab('world', 'worldmap'); HemiWorldMap.fit() }); await p.evaluate(() => calm())
      const other = await p.evaluate(() => { const s = document.getElementById('wmCountry'), o = HemiWorldMap.state.owners; const id = [...s.options].map((x) => x.value).find((v) => v !== o.p4_4 && v !== o.p6_4); s.value = id; s.dispatchEvent(new Event('change')); return id })
      await p.locator('[data-wm-tool="paint"]').click(); const [s1, s2] = [await point('p3_10'), await point('p6_10')]
      await p.mouse.move(...s1); await p.mouse.down(); await p.mouse.move(...s2, { steps: 24 }); await p.mouse.up()
      assert.deepEqual(await p.evaluate(() => ['p3_10', 'p4_10', 'p5_10', 'p6_10'].map((k) => HemiWorldMap.state.owners[k])), Array(4).fill(other))
      const ink = await p.evaluate(async (id) => [await window.ink('p5_10', 2, 2), HemiCartography.parseColor(HemiWorldMap.colorOf(id))], other); assert.ok(near(ink[0].slice(0, 3), ink[1]), JSON.stringify(ink))
      await p.locator('#wmUndo').click()
      if (many) { await p.locator('#wmSvg').focus(); await p.locator('[data-wm-tool="inspect"]').click(); await p.locator('#wmSvg').focus(); await p.keyboard.press('Enter'); assert.ok(await p.evaluate(() => document.querySelector('.wm-selected')?.dataset.wmKey)); assert.ok((await nodes()) < 6) }
      // 전체 화면
      await p.locator('#wmFull').click(); await p.evaluate(() => calm())
      assert.deepEqual(await p.evaluate(() => { const b = document.querySelector('.wm-board').getBoundingClientRect(); return [b.left, b.top, b.width, b.height] }), [0, 0, 1440, 950]); await shot(p, 'full-' + many)
      await p.keyboard.press('Escape'); assert.ok(await p.evaluate(() => document.querySelector('.wm-board').getBoundingClientRect().width < 1200))
      await ctx.close()
    }
  }

  const engine = async () => {
    const { ctx, p } = await open({ engine: 'webgl', quality: 'high', map: large.preset })
    assert.equal(await p.evaluate(() => V.engine), 'webgl')
    // 같은 지도를 세 가지로 그려도 같은 색이다
    await act(p, 'mode', 'population'); const k = 'p12_9', seen = {}
    for (const e of ['webgl', 'canvas']) { seen[e] = await p.evaluate(async ([e, k]) => { V.setEngine(e); await calm(); return [V.engine, await ink(k, 2, 2)] }, [e, k]); assert.equal(seen[e][0], e) }
    const svg = await p.evaluate(async (k) => { V.setEngine('svg'); await calm(); return [V.engine, HemiCartography.parseColor(document.querySelector(`[data-wm-key="${k}"]`).getAttribute('fill')), document.querySelectorAll('#wmSvg [data-wm-key]').length, document.querySelectorAll('#wmViewport > canvas').length] }, k)
    assert.deepEqual([svg[0], svg[2], svg[3]], ['svg', 1000, 0]); assert.ok(near(seen.webgl[1].slice(0, 3), seen.canvas[1].slice(0, 3)) && near(seen.canvas[1].slice(0, 3), svg[1]), JSON.stringify([seen, svg[1]]))
    await p.evaluate(async () => { V.setEngine('webgl'); await calm() })
    // 3D · 등고선 · 계절 · 그림자
    await act(p, 'mode', 'elevation'); await go(p, 'graphics')
    for (const f of ['contour', 'tilt', 'shadows', 'season']) { await p.locator(`${box}[data-set="u/fx/${f}"]`).check(); await p.evaluate(() => calm()) }
    await p.evaluate(() => calm()); await shot(p, '3d')
    const tilted = await p.evaluate(() => { const b = V.view, r = document.querySelector('#wmViewport').getBoundingClientRect(), out = []; for (let i = 1; i < 12; i++) { const x = (r.width * i) / 12, y = r.height / 2, m = b.toMap(x, y), k = b.pick(x, y); out.push(k === b.at(m[0], m[1])) } return [HemiMapView.tilted, out.every(Boolean), !!b.height] })
    assert.deepEqual(tilted, [true, true, true])
    const mid = await p.evaluate(() => { const r = document.querySelector('#wmSvg').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }); await p.mouse.click(...mid)
    assert.deepEqual(await p.evaluate((m) => [C().ui.set.length, C().ui.set[0] === HemiWorldMap.keys[V.pick(...m)]], mid), [1, true])
    // 지도를 바꿔도 버퍼와 텍스처가 쌓이지 않는다
    const held = () => p.evaluate(() => { const g = V.view.stats().gl; return [g.buffers, g.textures, g.bytes] }), first = await held()
    await p.evaluate(async (m) => { for (let i = 0; i < 6; i++) { await load(m); await calm() } }, large.preset); await p.evaluate(() => calm())
    const last = await held(); assert.ok(last[0] <= first[0] && last[1] <= first[1] && last[2] <= first[2] * 1.05, JSON.stringify([first, last]))
    // 그래픽 장치를 잃으면 캔버스로 바꾸고 계속 그린다
    await p.evaluate(async () => { document.querySelector('canvas.gr-base').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(); await new Promise((r) => setTimeout(r, 100)); await calm() })
    assert.equal(await p.evaluate(() => V.engine), 'canvas'); await go(p, 'graphics'); assert.match(await p.locator(box).innerText(), /그래픽 장치가 멈춰/)
    await go(p, 'modes'); await act(p, 'mode', 'population'); assert.equal((await p.evaluate((k) => ink(k, 2, 2), k))[3], 255)
    await ctx.close()
    // WebGL도 일꾼도 없는 환경
    const bare = await browser.newContext({ viewport: { width: 1280, height: 720 } }); await bare.route('https://fonts.g*/**', (r) => r.abort())
    await bare.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g.call(this, t, ...a) }; window.Worker = class { constructor() { throw new Error('no worker') } } })
    const q = await bare.newPage(); q.on('pageerror', (e) => errors.push(e.stack || e.message)); await q.goto(base + '/main.html'); await q.waitForFunction(() => window.HemiWorldMap && !document.getElementById('hemiLoad'), null, { timeout: 30000 })
    assert.deepEqual(await q.evaluate(async (m) => { HemiWorldMap.importData(m); HemiWorldMap.show(); await HemiWorldMap.ready(); return [HemiMapView.engine, HemiMapView.live, HemiMapView.stats().provinces] }, large.preset), ['canvas', true, 1000])
    await bare.close()
  }

  // 사용자 배경 그림: 지도를 덮고, 다시 켜도 남고, 세이브에는 들어가지 않는다
  const image = async () => {
    const { ctx, p } = await open()
    await act(p, 'mode', 'imagery'); assert.match(await p.locator('.gr-legend').innerText(), /아직 배경 그림이 없습니다/)
    await p.evaluate(() => { HemiMapView.prefs.setup.layers.find((l) => l.id === 'political').on = false })
    await p.locator(box + 'input[type=file]').setInputFiles({ name: '시험 사진.png', mimeType: 'image/png', buffer: png() }); await p.locator('text=시험 사진.png').first().waitFor(); await p.evaluate(() => calm())
    assert.ok(near((await p.evaluate(() => ink('p3_6'))).slice(0, 3), [200, 40, 40])); assert.ok(near((await p.evaluate(() => ink('p9_6'))).slice(0, 3), [40, 160, 60])); await shot(p, 'imagery')
    assert.equal(await p.evaluate(() => JSON.stringify(getAppState()).includes('시험 사진')), false)
    await p.evaluate(async () => { V.setEngine('webgl'); await calm() }); assert.ok(near((await p.evaluate(() => ink('p9_6'))).slice(0, 3), [40, 160, 60]), 'webgl')
    await p.locator(box + 'input[type=file]').setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') }); await p.waitForTimeout(150); assert.match(await p.locator('.gr-legend').innerText(), /시험 사진/)
    const other = await p.evaluate(async (m) => { await load(m); await calm(); await new Promise((r) => setTimeout(r, 100)); return document.querySelector('.gr-legend').innerText }, large.preset); assert.match(other, /아직 배경 그림이 없습니다/)
    await p.evaluate(async (m) => { await load(m); await calm() }, small.preset); await p.waitForFunction(() => /시험 사진/.test(document.querySelector('.gr-legend').innerText))
    await act(p, 'dropImage'); assert.match(await p.locator('.gr-legend').innerText(), /아직 배경 그림이 없습니다/)
    await ctx.close()
  }

  // 그래픽 설정이 달라도 같은 시드에서 같은 결과가 나온다
  const same = async () => {
    const out = []
    let start = null // 세 번 모두 같은 세이브에서 시작한다
    for (const [engine, quality] of [['svg', 'low'], ['canvas', 'mid'], ['webgl', 'high']]) {
      const { ctx, p } = await open({ engine, quality })
      start ||= await p.evaluate(() => { HemiKit.mods.foreign.D.on = true; HemiKit.mods.war.D.on = true; advanceNationDate(1); return getAppState() })
      out.push(await p.evaluate(async (s) => {
        // 이름표로 쓰는 시각과 난수만 고정한다. 시뮬레이션의 난수는 세이브에 든 씨앗에서 나온다
        let n = 1; Math.random = () => (n = (n * 48271) % 2147483647) / 2147483647; Date.now = () => 1.8e12
        setAppState(s); document.querySelectorAll('.hemi-dialog-overlay button').forEach((b) => b.click())
        C().go('modes'); for (let i = 0; i < 45; i++) { advanceNationDate(1); if (i % 9 === 0) { C().def.on.mode(['political', 'elevation', 'economy', 'history', 'climate'][i / 9]); await calm() } document.querySelectorAll('.hemi-dialog-overlay button').forEach((b) => b.click()) }
        const t = getAppState(); return Object.fromEntries(Object.entries(t).map(([k, v]) => [k, JSON.stringify(v)]).filter(([k]) => k !== 'meta'))
      }, start))
      await ctx.close()
    }
    for (const i of [1, 2]) assert.deepEqual(Object.keys({ ...out[0], ...out[i] }).filter((k) => out[0][k] !== out[i][k]).map((k) => { const a = out[0][k] || '', b = out[i][k] || '', at = [...a].findIndex((c, n) => c !== b[n]); return [k, a.slice(at - 40, at + 40), b.slice(at - 40, at + 40)] }), [], ['', 'canvas', 'webgl'][i])
    assert.ok(out[0].worldMap.length > 5000 && out[0].economy)
  }

  // 세 테마 · 두 언어 · 다섯 해상도에서 넘치거나 겹치지 않는다
  const look = async () => {
    const sizes = [[1280, 720], [1366, 768], [1500, 1000], [1920, 1080], [2560, 1440]]
    await Promise.all(['light', 'dark', 'tno'].map(async (theme) => { for (const lang of ['kr', 'en']) {
      const { ctx, p } = await open({ theme, lang })
      for (const size of theme === 'light' || lang === 'en' ? sizes : [sizes[0], sizes[3]]) {
        await p.setViewportSize({ width: size[0], height: size[1] })
        for (const v of ['modes', 'layers', 'graphics', 'find']) {
          await go(p, v); await p.evaluate(() => calm())
          const bad = await p.evaluate(() => {
            const host = document.getElementById('contentCartography'), edge = host.getBoundingClientRect(), out = []
            for (const e of host.querySelectorAll('button, label, select, input, p, span, b, div')) { const r = e.getBoundingClientRect(); if (r.width && r.right > edge.right + 1.5) out.push(e.tagName + ' ' + (e.textContent || e.dataset.set || '').slice(0, 30)); if (e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 2) out.push('clip ' + e.textContent) }
            const map = document.getElementById('wmViewport').getBoundingClientRect(), l = document.querySelector('.gr-legend').getBoundingClientRect(), bar = document.querySelector('.wm-toolbar')
            if (l.bottom > map.bottom + 1 || l.top < map.top - 1 || l.right > map.right) out.push('legend'); if (bar.scrollWidth > bar.clientWidth + 1) out.push('toolbar')
            return [out.slice(0, 6), (host.innerText.match(/pv\.[\w.]+|undefined|NaN/g) || []).slice(0, 3)]
          })
          assert.deepEqual(bad, [[], []], [theme, lang, size, v].join())
          if (shots && (size[0] === 1500 || (size[0] === 1280 && v === 'layers'))) await shot(p, `look-${theme}-${lang}-${size[0]}-${v}`)
        }
        // 글자의 대비
        const weak = await p.evaluate(() => { const lum = (c) => { const v = c.match(/[\d.]+/g).slice(0, 3).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] }, l = document.querySelector('.gr-legend'), a = lum(getComputedStyle(l).color), b = lum(getComputedStyle(l).backgroundColor); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) }); assert.ok(weak > 4.5, theme + weak)
      }
      await ctx.close()
    } }))
  }
  const resources = async () => {
    const {ctx,p}=await open()
    await p.evaluate(()=>HemiKit.mods.geography.go('resources'))
    const click=a=>p.locator('#contentGeography [data-a="'+a+'"]').first().click()
    await click('generate')
    const step=months=>p.evaluate(n=>{
      const m=HemiKit.mods.geography
      m.def.day({months:n}); m.render()
      const s=HemiWorldMap.state.extra.extraction
      return [s.month,s.sites.length,s.last,HemiExtraction.economy(.25)]
    },months)
    const [month,n,report,fx]=await step(1)
    assert.ok(month===1 && n>0 && report.production>0 && Number.isFinite(fx.level))
    await p.evaluate(()=>HemiKit.mods.foreign.api.world())
    await click('survey')
    await step(2)
    await click('develop')
    const stocks=()=>p.evaluate(()=>Object.values(HemiForeign.world.market.cells[HemiForeign.world.home]).reduce((n,c)=>n+c.stock,0))
    const before=await stocks()
    await step(12)
    assert.ok(await stocks()>before)
    const license=p.locator('#contentGeography select[data-set^="u/license/"]').first()
    await license.selectOption({index:1})
    assert.ok(await p.evaluate(()=>HemiWorldMap.state.extra.extraction.sites.some(d=>d.license)))
    await license.selectOption({index:0})
    assert.ok(await p.evaluate(()=>HemiWorldMap.state.extra.extraction.sites.every(d=>!d.license)))
    await p.evaluate(()=>C().go('modes'))
    await act(p,'mode','economy')
    await p.locator(box+'[data-set="u/metric/economy"]').first().selectOption('known')
    await p.evaluate(()=>calm())
    assert.match(await p.innerText('.gr-legend'),/확인 매장량/)
    assert.ok(await p.evaluate(()=>getAppState().worldMap.extra.extraction.sites.some(d=>d.raw>0)))
    const key=await p.evaluate(async map=>{
      await load(map); HemiKit.mods.geography.go('resources')
      return HemiGeography.atlas.keys().find(k=>HemiGeography.atlas.kind(k)==='land')
    },small.preset)
    await p.locator('#contentGeography input[type=file]').setInputFiles({name:'ore.csv',mimeType:'text/csv',buffer:Buffer.from('province,good,actual,known,reported\n'+key+',iron,17,4,6')})
    await p.waitForFunction(()=>HemiWorldMap.state.extra.extraction?.source==='ore.csv')
    assert.equal(await p.evaluate(k=>HemiExtraction.totals('report').get(k),key),6)
    await ctx.close()
  }
  const all = { resources, modes, layers, ux, engine, image, same, look }, want = process.argv.slice(2).filter((a) => all[a])
  try {
    for (const [name, run] of Object.entries(all)) if (!want.length || want.includes(name)) { const t = Date.now(); await run(); assert.deepEqual(errors, [], name); console.log('ok', name, ((Date.now() - t) / 1000).toFixed(1) + 's') }
  } finally { await browser.close() }
})().catch((e) => { console.error(e); process.exit(1) })
