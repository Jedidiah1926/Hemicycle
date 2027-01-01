// 세계 메이커(world.html) — 파일 형식 · 열한 단계 · 저장과 재불러오기 · 지도 메이커 · 시나리오 메이커 · 게임까지, 취소와 실패, 언어 · 테마 · 해상도
//   node tools/run-tests.cjs tests/world-maker.browser.cjs
// 자료는 모두 그 자리에서 만든 합성 자료다 (frontend/src/core/worldforge/fixtures.ts)
const { chromium } = require('playwright'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), zlib = require('node:zlib')
const ts = require('../frontend/node_modules/typescript'), root = path.join(__dirname, '..')
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', shots = process.env.SHOTS, only = process.env.PART
const Fx = (() => { const m = { exports: {} }; new Function('module', 'exports', 'require', ts.transpileModule(fs.readFileSync(path.join(root, 'frontend/src/core/worldforge/fixtures.ts'), 'utf8'), { compilerOptions: { module: 'commonjs', target: 'es2022' } }).outputText)(m, m.exports, require); return m.exports })()
const file = (name, data) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(typeof data === 'string' ? data : data instanceof Uint8Array ? data : JSON.stringify(data)) })
const unzip = (f) => { const b = fs.readFileSync(f); return JSON.parse(b[0] === 0x1f ? zlib.gunzipSync(b) : b) }

// 360×180 색 지도: 바다 한 색, 육지 열두 칸, 섬 한 곳은 본토와 같은 색, 오른쪽 위는 투명
const SEA = [20, 60, 160], tile = (x, y) => [60 + x * 30, 90 + y * 40, 40 + ((x * 7 + y * 5) % 9) * 20]
const color = (x, y) => (x >= 340 && y < 20 ? [0, 0, 0, 0] : x >= 60 && x < 220 && y >= 40 && y < 130 ? [...tile(Math.floor((x - 60) / 40), Math.floor((y - 40) / 30)), 255] : x >= 250 && x < 262 && y >= 60 && y < 72 ? [...tile(3, 0), 255] : [...SEA, 255])
const box = (w, s, e, n) => [[w, s], [w, n], [e, n], [e, s], [w, s]]
const geo = { type: 'FeatureCollection', features: [
  { type: 'Feature', properties: { name: '가람', pop: 1200000, owner: '북국' }, geometry: { type: 'Polygon', coordinates: [box(-20, 0, 20, 40).reverse(), box(-5, 15, 5, 25)] } },
  { type: 'Feature', properties: { name: '나루', pop: 300000, owner: '북국' }, geometry: { type: 'Polygon', coordinates: [box(-5, 15, 5, 25).reverse()] } },
  { type: 'Feature', properties: { name: '다온', pop: 800000, owner: '남국' }, geometry: { type: 'MultiPolygon', coordinates: [[box(20, 0, 60, 40).reverse()], [box(70, 10, 80, 20).reverse()]] } },
  { type: 'Feature', properties: { name: '라온', pop: 90000, owner: '남국' }, geometry: { type: 'Polygon', coordinates: [[[170, 0], [190, 0], [190, 30], [170, 30], [170, 0]]] } },
] }

;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true }), errors = [], dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hemi-world-'))
  const open = async (o = {}) => {
    const ctx = await browser.newContext({ viewport: o.size || { width: 1440, height: 900 }, acceptDownloads: true })
    await ctx.route('https://fonts.g*/**', (r) => r.abort())
    await ctx.addInitScript(([m, l]) => { if (sessionStorage.seeded) return; sessionStorage.seeded = 1; localStorage.setItem('hemiLang', l); if (m) localStorage.setItem('hemiThemeMode', m) }, [o.mode, o.lang || 'kr'])
    const p = await ctx.newPage()
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|404/.test(m.text())) errors.push(m.text()) })
    p.setDefaultTimeout(20000)
    await p.goto(base + (o.url || '/world.html?new=1'))
    if (!o.url) await p.waitForSelector('.wf-body')
    return { ctx, p }
  }
  const W = (p, f, a) => p.evaluate(`(${f})(HemiWorldMaker.world, ${JSON.stringify(a) ?? 'null'})`)
  const idle = (p) => p.waitForFunction(() => !document.querySelector('[data-cancel]') && !HemiWorldMaker.engine.busy)
  const feed = async (p, files) => { await p.locator('[data-card="open"] input[type=file]').first().setInputFiles(files); await p.waitForSelector('[data-card="found"]') }
  const say = async (p) => { const o = p.locator('.hemi-dialog-overlay').last(); await o.waitFor(); const t = await o.innerText(); await o.locator('button').first().click(); await o.waitFor({ state: 'detached' }); return t }
  const apply = async (p, replace) => { const before = await p.evaluate(() => { window.__w = HemiWorldMaker.world }); await p.click('[data-apply]'); if (replace) await say(p); await p.waitForFunction(() => HemiWorldMaker.world && HemiWorldMaker.world !== window.__w); return before }
  const step = (p, s) => p.click(`[data-step="${s}"]`)
  const make = async (p, sel = '[data-make]') => { await p.evaluate(() => { window.__w = HemiWorldMaker.world }); await p.click('.wf-side ' + sel); await p.waitForFunction(() => HemiWorldMaker.world !== window.__w); await idle(p) }
  const saved = async (p) => { await p.evaluate(() => HemiWorldMaker.settle()); await p.waitForFunction(() => document.getElementById('wfSaved').textContent === i18n('maker.worldforge.saved')) }
  const grab = async (p, sel, name) => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(sel)]), f = path.join(dir, name); await d.saveAs(f); return f }
  const same = (a, b, why) => { if (a === b) return; let i = 0; while (a[i] === b[i]) i++; assert.fail(`${why}: …${a.slice(Math.max(0, i - 120), i + 120)} ≠ …${b.slice(Math.max(0, i - 120), i + 120)}`) }
  const parts = {
    // ----- 색 지도에서 시작해 열한 단계를 거쳐 저장 · 재불러오기 · 시나리오 플레이까지 -----
    async flow() {
      const { ctx, p } = await open()
      assert.equal(await p.locator('.wf-step:disabled').count(), 10, '세계가 없으면 첫 단계만 열린다')
      await feed(p, file('colors.png', Fx.png(360, 180, 6, 8, color)))
      assert.match(await p.locator('[data-card="found"]').innerText(), /식별색 13개[\s\S]*투명한 픽셀 400개[\s\S]*섬/)
      await apply(p)
      let w = await W(p, (w) => ({ n: w.provinces.length, land: w.provinces.filter((x) => x.kind === 'land').length, origin: w.origin, size: [w.w, w.h], rgb: new Set(w.provinces.map((x) => x.rgb)).size }))
      assert.deepEqual([w.n, w.land, w.size, w.origin.label], [13, 12, [360, 180], 'imported']); assert.equal(w.rgb, 13)
      // 같은 색 섬은 한 프로빈스 · 나누기 · 되돌리기
      await step(p, 'provinces')
      const island = await W(p, (w) => w.provinces[w.label[66 * 360 + 255] - 1].key)
      assert.equal(island, await W(p, (w) => w.provinces[w.label[50 * 360 + 200] - 1].key))
      const canvas = p.locator('.wf-canvas canvas'), at = async (x, y) => { const b = await canvas.boundingBox(), k = Math.min(b.width / 360, b.height / 180) * (await p.evaluate(() => 1)), m = await p.evaluate(() => window.__view?.() ?? null); return m ? [b.x + m.x + x * m.z, b.y + m.y + y * m.z] : [b.x + b.width / 2 + (x - 180) * k * 0.96, b.y + b.height / 2 + (y - 90) * k * 0.96] }
      await p.mouse.click(...(await at(200, 50)))
      assert.equal(await p.locator('[data-card="picked"] code').innerText(), await W(p, (w, k) => w.provinces.find((x) => x.key === k).rgb, island))
      await p.getByRole('button', { name: '떨어진 조각 나누기' }).click(); await p.waitForFunction(() => HemiWorldMaker.world.provinces.length === 14)
      await p.getByRole('button', { name: '되돌리기' }).click(); await p.waitForFunction(() => HemiWorldMaker.world.provinces.length === 13)
      // 경계 수정: 고른 프로빈스를 바다로 넓힌다
      const wide = await W(p, (w, k) => { const i = w.provinces.findIndex((x) => x.key === k) + 1; return w.label.reduce((n, v) => n + (v === i), 0) }, island)
      await p.getByRole('button', { name: '고른 프로빈스로 칠하기' }).click()
      const a = await at(222, 55), b = await at(240, 55); await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move(...b, { steps: 6 }); await p.mouse.up()
      await p.waitForFunction(([k, n]) => { const w = HemiWorldMaker.world, i = w.provinces.findIndex((x) => x.key === k) + 1; return w.label.reduce((s, v) => s + (v === i), 0) > n + 50 }, [island, wide])
      // 색상표를 내보내 이름 · 나라를 고쳐 다시 불러온다
      const csv = fs.readFileSync(await grab(p, '[data-table]', 'colors.csv'), 'utf8').replace(/^\uFEFF/, ''), rows = csv.trim().split(/\r?\n/), head = rows[0].split(',')
      assert.ok(head.includes('name') && head.length > 5, head.join())
      const edit = [head.join(','), ...rows.slice(1).map((r, i) => { const c = r.split(','); c[head.indexOf('name')] = '고을' + i; if (c[head.indexOf('kind')] === 'land') c[head.indexOf('country')] = i % 2 ? '동국' : '서국'; return c.join(',') })].join('\n')
      await p.locator('[data-card="table"] input').setInputFiles(file('edited.csv', edit)); await p.waitForSelector('[data-card="found"]'); await apply(p)
      assert.deepEqual(await W(p, (w) => [w.countries.map((c) => c.name).sort(), w.provinces.every((x) => x.name.startsWith('고을'))]), [['동국', '서국'], true])
      // 고도: 일부만 덮는 GeoTIFF를 얹고 나머지를 만든다. 불러온 값은 그대로
      await step(p, 'height')
      await p.locator('[data-card="open"] input').setInputFiles(file('dem.tif', Fx.geotiff(80, 45, (x, y) => 700 + x * 5 + y, { west: 0, north: 60, dx: 1, dy: 1, epsg: 4326, deflate: true })))
      await p.waitForSelector('[data-card="found"]')
      // 색 지도를 평면으로 열었으니 좌표가 겹치지 않는다: 알려 주고 아무것도 바꾸지 않는다
      const kept = await W(p, (w) => w.origin.elevation)
      await p.click('[data-apply]')
      await p.waitForFunction(() => document.querySelector('.hemi-dialog-overlay') || HemiWorldMaker.world.origin.elevation !== 'none')
      if (await p.locator('.hemi-dialog-overlay').count()) { await say(p); assert.equal(await W(p, (w) => w.origin.elevation), kept) }
      await step(p, 'height')
      await p.locator('[data-card="open"] input').setInputFiles(file('dem.png', Fx.png(36, 18, 0, 16, (x, y) => [x < 18 ? 20000 + x * 400 : 1000])))
      await p.waitForSelector('[data-card="found"]')
      if (await p.getByLabel('가장 밝은 곳').count()) { await p.getByLabel('가장 밝은 곳').fill('3000'); await p.keyboard.press('Tab') }
      await apply(p)
      const real = await W(p, (w) => [w.real.reduce((n, v) => n + v, 0), w.elevation[90 * 360 + 90]]); assert.ok(real[0] > 60000, real.join())
      await step(p, 'height'); await make(p)
      assert.equal((await W(p, (w) => w.elevation[90 * 360 + 90])), real[1], '불러온 고도는 그대로')
      for (const s of ['water', 'ground']) { await step(p, s); if (s === 'water') { await make(p, '[data-make="climate"]'); await make(p, '[data-make="rivers"]') } else await make(p) }
      // 지형 색은 식별색과 따로다
      const ids = await W(p, (w) => w.provinces.map((x) => x.rgb).join())
      await p.locator('[data-card="palette"] input').first().evaluate((el) => { el.value = '#123456'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })) })
      await p.waitForFunction(() => HemiWorldMaker.world.palette.plains === '#123456'); assert.equal(await W(p, (w) => w.provinces.map((x) => x.rgb).join()), ids)
      await step(p, 'admin'); await make(p); await step(p, 'people'); await make(p)
      assert.deepEqual(await W(p, (w) => [w.countries.map((c) => c.name).sort(), w.provinces.filter((x) => x.kind === 'land').every((x) => x.state && x.terrain && x.climate && x.population >= 0), w.cities.length > 0]), [['동국', '서국'], true, true])
      // 플레이할 나라를 정하지 않으면 시나리오로 내보내지 않는다
      await step(p, 'countries')
      const self = await W(p, (w) => w.countries.filter((c) => c.self).length)
      await p.locator('[data-card="list"] .wf-pick', { hasText: '동국' }).click()
      if (self) await p.getByLabel('플레이할 나라').uncheck().catch(() => {})
      if (!(await W(p, (w) => w.countries.some((c) => c.self)))) { await step(p, 'export'); await p.click('[data-out="scenario"]'); assert.match(await say(p), /먼저 고쳐야/); await p.waitForSelector('.wf-issue.error'); await step(p, 'countries'); await p.locator('[data-card="list"] .wf-pick', { hasText: '동국' }).click() }
      await p.getByLabel('플레이할 나라').check(); await p.waitForFunction(() => HemiWorldMaker.world.countries.find((c) => c.self)?.name === '동국')
      const owned = await W(p, (w) => { const c = w.countries.find((x) => x.self); return w.provinces.find((x) => x.country === c.id).key })
      await p.getByLabel('수도').selectOption(owned)
      await step(p, 'check'); await p.click('.wf-side [data-make]'); await p.waitForSelector('[data-card="issues"]'); assert.equal(await p.locator('.wf-issue.error').count(), 0, await p.locator('[data-card="issues"]').innerText())
      await p.fill('#wfName', '시험 세계'); await p.keyboard.press('Tab')
      // 저장하고 새로 연다
      await saved(p)
      const print = (w) => JSON.stringify([w.name, w.provinces, w.states, w.regions, w.countries, w.cities, w.rivers, w.palette, w.source]) + [w.label, w.elevation, w.real, w.land, w.ground, w.climate].map((g) => g.reduce((h, v) => (Math.imul(h, 31) + v) | 0, 7)).join()
      const before = await W(p, print)
      await p.reload(); await p.waitForFunction(() => window.HemiWorldMaker?.world); same(await W(p, print), before, '저장한 세계 그대로')
      // 작업 파일과 지도 파일로 내보내 새 세계로 다시 불러온다
      await step(p, 'export')
      const work = await grab(p, '[data-out="world"]', 'a.hemiworld'); await idle(p)
      const map = await grab(p, '[data-out="map"]', 'a.hemimap'); await idle(p)
      assert.equal(unzip(work).format, 'hemicycle-world@1')
      const M = unzip(map); assert.equal(M.format, 'hemicycle-districts'); assert.ok(M.worldMap.relief && M.worldMap.geography && M.worldMap.cities.length)
      await step(p, 'file'); await feed(p, { name: 'a.hemiworld', mimeType: '', buffer: fs.readFileSync(work) }); await apply(p, true); same(await W(p, print), before, '작업 파일 그대로')
      await p.locator('[data-card="open"] input').first().setInputFiles({ name: 'a.hemimap', mimeType: '', buffer: fs.readFileSync(map) }); await p.waitForSelector('[data-card="found"]'); await apply(p, true)
      assert.deepEqual(await W(p, (w) => [w.provinces.length, w.countries.map((c) => c.name).sort(), w.countries.find((c) => c.self)?.name, w.provinces.every((x) => x.name.startsWith('고을')), w.palette.plains]), [13, ['동국', '서국'], '동국', true, '#123456'])
      await p.getByRole('button', { name: '되돌리기' }).click(); await saved(p)
      if (shots) await p.screenshot({ path: path.join(shots, 'flow.png') })
      // 시나리오로: 시나리오 메이커에서 열리고 그대로 플레이된다
      await step(p, 'export'); await p.click('[data-out="scenario"]'); await p.waitForURL(/scenario\.html/); await p.waitForFunction(() => document.body.innerText.includes('시험 세계'))
      await p.getByRole('button', { name: /시험 플레이/ }).click(); await p.waitForURL(/main\.html/); await p.waitForFunction(() => window.HemiWorldMap?.state && document.readyState === 'complete', null, { timeout: 60000 })
      const play = await p.evaluate(() => ({ nation: getAppState().config.nationName, shapes: HemiWorldMap.state.preset.district.svgMap.shapes.length, names: HemiWorldMap.state.countries?.map((c) => c.name) }))
      assert.equal(play.nation, '동국'); assert.equal(play.shapes, 13)
      await ctx.close()
    },
    // ----- 형식마다 -----
    async formats() {
      const { ctx, p } = await open()
      const kinds = {}
      const look = async (name, files) => { await feed(p, files); kinds[name] = await p.locator('[data-card="found"]').innerText(); }
      const fresh = async () => { await p.click('#wfNew'); await p.waitForFunction(() => !HemiWorldMaker.world) }
      // GeoJSON: 구멍 · 여러 조각 · 경도 180도
      await look('geojson', file('g.geojson', geo)); await apply(p)
      let w = await W(p, (w) => ({ n: w.provinces.length, hole: w.provinces[w.label[Math.round(((w.view.north - 20) / (w.view.north - w.view.south)) * w.h) * w.w + Math.round(((0 - w.view.west) / (w.view.east - w.view.west)) * w.w)] - 1]?.name, vector: !!w.vector }))
      assert.deepEqual(w, { n: 4, hole: '나루', vector: true })
      // 속성 연결 — 인구와 나라
      const C = p.locator('[data-card="columns"]'); await C.getByLabel('인구').selectOption('pop'); await C.getByLabel('국가').selectOption('owner'); await C.locator('button').click()
      await p.waitForFunction(() => HemiWorldMaker.world.countries.length === 2); assert.equal(await W(p, (w) => w.provinces.find((x) => x.name === '가람').population), 1200000)
      await fresh()
      // SHP + DBF + PRJ 묶음과 ZIP은 같은 결과
      const s = Fx.shapefile([{ rings: [box(0, 0, 10, 10)], props: { NAME: '하늘', POP: 5 } }, { rings: [box(10, 0, 20, 10)], props: { NAME: '바람', POP: 9 } }]), prj = 'GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]]'
      const names = () => W(p, (w) => w.provinces.map((x) => x.name).sort())
      await look('shp', [file('a.shp', s.shp), file('a.dbf', s.dbf), file('a.prj', prj)]); await apply(p); assert.deepEqual(await names(), ['바람', '하늘']); await fresh()
      await look('zip', file('a.zip', Fx.zip({ 'a.shp': s.shp, 'a.dbf': s.dbf, 'a.prj': new TextEncoder().encode(prj) }))); await apply(p); assert.deepEqual(await names(), ['바람', '하늘']); await fresh()
      // TopoJSON
      await look('topojson', file('t.topojson', { type: 'Topology', transform: { scale: [1, 1], translate: [0, 0] }, arcs: [[[10, 0], [0, 10]], [[10, 10], [-10, 0], [0, -10], [10, 0]], [[10, 0], [10, 0], [0, 10], [-10, 0]]], objects: { a: { type: 'GeometryCollection', geometries: [{ type: 'Polygon', id: 'L', arcs: [[0, 1]], properties: { name: '왼쪽' } }, { type: 'Polygon', id: 'R', arcs: [[2, -1]], properties: { name: '오른쪽' } }] } } })); await apply(p); assert.deepEqual(await names(), ['오른쪽', '왼쪽']); await fresh()
      // SVG: 스크립트는 들어오지 않는다
      await look('svg', file('a.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><script>window.hacked=1</script><g transform="translate(10 0)"><rect id="좌" width="80" height="90" onclick="hacked=1"/><path id="우" d="M80 0h80v90h-80z"/></g></svg>')); await apply(p); assert.deepEqual(await names(), ['우', '좌']); assert.equal(await p.evaluate(() => window.hacked), undefined); await fresh()
      // BMP는 정확한 색 지도
      await look('bmp', file('a.bmp', Fx.bmp(360, 180, (x, y) => color(Math.min(x, 339), y).slice(0, 3)))); assert.doesNotMatch(kinds.bmp, /손실/); await apply(p); assert.equal(await W(p, (w) => w.provinces.length), 13); await fresh()
      // JPEG · WebP(손실)는 손실 압축이라고 알린다
      for (const [type, name] of [['image/jpeg', 'a.jpg'], ['image/webp', 'a.webp']]) {
        const bytes = await p.evaluate(async ([t]) => { const c = document.createElement('canvas'); c.width = 360; c.height = 180; const g = c.getContext('2d'); g.fillStyle = '#143ca0'; g.fillRect(0, 0, 360, 180); for (let i = 0; i < 12; i++) { g.fillStyle = `hsl(${i * 30} 80% 50%)`; g.beginPath(); g.arc(60 + (i % 4) * 70, 40 + Math.floor(i / 4) * 50, 24, 0, 7); g.fill() } const b = await new Promise((r) => c.toBlob(r, t, 0.6)); return [...new Uint8Array(await b.arrayBuffer())] }, [type])
        await look(name, file(name, Uint8Array.from(bytes))); await p.locator('[data-card="found"] select').first().selectOption('provinces'); assert.match(await p.locator('[data-card="found"]').innerText(), /손실 압축/, name)
        await apply(p); const n = await W(p, (w) => w.provinces.length); assert.ok(n >= 12 && n < 40, name + ' ' + n); await fresh()
      }
      // 안티앨리어싱 안내
      await look('blend', file('b.png', Fx.png(300, 120, 2, 8, (x) => { const k = Math.floor(x / 30), c = [(k * 53) % 250, (k * 97) % 250, (k * 31) % 250], n = [((k + 1) * 53) % 250, ((k + 1) * 97) % 250, ((k + 1) * 31) % 250]; return x % 30 === 29 && k < 9 ? c.map((v, i) => (v + n[i]) >> 1) : c }))); assert.match(kinds.blend, /안티앨리어싱/); await fresh()
      // GeoTIFF만으로 시작
      await look('tif', file('dem.tif', Fx.geotiff(90, 45, (x, y) => (x > 20 && x < 70 && y > 8 && y < 38 ? 300 + x : -500), { west: -45, north: 45, dx: 1, dy: 2, epsg: 4326, predictor: true, deflate: true }))); await apply(p)
      assert.equal(await W(p, (w) => w.origin.elevation), 'imported'); assert.ok(await W(p, (w) => w.real.every((v) => v === 1)))
      await ctx.close()
    },
    // ----- 실패 · 취소해도 지도는 그대로 -----
    async safety() {
      const { ctx, p } = await open()
      await feed(p, file('colors.png', Fx.png(360, 180, 6, 8, color))); await apply(p)
      await p.evaluate(() => { window.kept = HemiWorldMaker.world })
      for (const [name, data] of [['x.tif', 'II*\0zzzz'], ['x.png', 'not a png'], ['x.shp', '????'], ['x.zip', 'PK\x03\x04'], ['x.geojson', '{"type":'], ['x.csv', 'rgb,name\n"#fff'], ['x.hemiworld', '{"format":"hemicycle-world@9"}'], ['x.svg', '<svg']]) {
        await p.locator('[data-card="open"] input').first().setInputFiles(file(name, data)); const t = await say(p); assert.doesNotMatch(t, /undefined|maker\.|\{/, name + ': ' + t); assert.ok(await p.evaluate(() => window.kept === HemiWorldMaker.world), name)
      }
      assert.equal(await p.locator('[data-card="found"]').count(), 0)
      // 큰 세계를 만들다 취소
      await p.locator('[data-card="blank"] select').selectOption('2048'); await p.click('[data-new="all"]'); await say(p); await p.click('[data-cancel]')
      await p.waitForFunction(() => document.querySelector('.wf-status').textContent.includes('취소했습니다')); assert.ok(await p.evaluate(() => window.kept === HemiWorldMaker.world))
      // 취소한 뒤에도 일할 수 있다. 같은 시드는 같은 세계
      const hash = (w) => [w.label, w.elevation, w.climate].map((g) => g.reduce((h, v) => (Math.imul(h, 31) + v) | 0, 7)).join() + JSON.stringify([w.provinces, w.countries, w.cities])
      await p.locator('[data-card="blank"] select').selectOption('512'); await p.locator('[data-card="blank"]').getByLabel('시드').fill('77'); await p.keyboard.press('Tab')
      const runs = []; for (let i = 0; i < 2; i++) { await p.evaluate(() => { window.__w = HemiWorldMaker.world }); await p.click('[data-new="all"]'); await say(p); await p.waitForFunction(() => HemiWorldMaker.world !== window.__w); runs.push(await W(p, hash)) }
      assert.equal(runs[0], runs[1])
      // 확장팩 생성기: 가지지 않은 확장팩의 것은 보이지 않고, 기본 생성은 그대로 된다
      await p.evaluate(() => HemiWorldMaker.extend((F) => { F.registerGenerator({ id: 'x.fantasy', stage: 'relief', requires: 'not-owned', run: (w) => w }); F.registerGenerator({ id: 'x.free', stage: 'relief', names: { kr: '시험 생성기' }, run: (w) => ({ ...w, seed: 4242 }) }) }))
      await step(p, 'height'); const gen = p.locator('[data-card="make"] select'); assert.deepEqual(await gen.locator('option').allInnerTexts(), ['기본', '시험 생성기'])
      await gen.selectOption('x.free'); await make(p); assert.equal(await W(p, (w) => w.seed), 4242, 'Worker에서도 확장 생성기가 돈다')
      await ctx.close()
    },
    // ----- 지도 메이커와 게임의 세계 지도 -----
    async bridges() {
      const { ctx, p } = await open()
      await p.locator('[data-card="blank"] select').selectOption('512'); await p.locator('[data-card="blank"]').getByLabel('육지 프로빈스').fill('60'); await p.keyboard.press('Tab'); await p.click('[data-new="all"]'); await p.waitForFunction(() => HemiWorldMaker.world?.provinces.length)
      const n = await W(p, (w) => w.provinces.length); await idle(p); await step(p, 'export')
      const map = await grab(p, '[data-out="map"]', 'b.hemimap'); await idle(p)
      await p.click('[data-out="maker"]'); await p.waitForURL(/map\.html/); await p.waitForFunction((n) => window.HemiMapProjects && shapes.length === n, n)
      // 지도 메이커에서 저장하면 세계 자료가 남고, 고도와 표를 얹을 수 있다
      const first = await p.evaluate(() => buildPresetData()); assert.ok(first.worldMap.relief && first.worldMap.geography); assert.equal(first.worldMap.forge.seed, unzip(map).worldMap.forge.seed)
      await p.setInputFiles('#geoInput', file('h.png', Fx.png(64, 32, 0, 16, (x, y) => [y * 2000]))); assert.match(await say(p), /6,000m/)
      assert.equal(await p.evaluate(() => buildPresetData().worldMap.relief.source), 'real')
      const shapes0 = await p.evaluate(() => shapes.length)
      await p.setInputFiles('#geoInput', file('bad.tif', 'zz')); await say(p); assert.equal(await p.evaluate(() => shapes.length), shapes0)
      if (shots) await p.screenshot({ path: path.join(shots, 'map-maker.png') })
      await p.click('#btnWorldMaker'); await p.waitForURL(/world\.html/); await p.waitForFunction((n) => window.HemiWorldMaker?.world?.provinces.length === n, n)
      await saved(p)
      // 만든 세계를 시나리오의 시작으로 넣는다
      await p.goto(base + '/scenario.html'); await p.getByRole('tab', { name: /시작 나라/ }).or(p.locator('button', { hasText: '시작 나라' })).first().click()
      const count = await p.locator('[data-start]').count(), sel = p.locator('[data-world-start]')
      await sel.selectOption({ index: 1 }); await p.waitForFunction((c) => document.querySelectorAll('[data-start]').length === c + 1, count); assert.match(await p.locator('[data-world-say]').innerText(), /만들었습니다/)
      await p.locator('[data-world-file]').setInputFiles({ name: 'b.hemimap', mimeType: '', buffer: fs.readFileSync(map) }); await p.waitForFunction((c) => document.querySelectorAll('[data-start]').length === c + 2, count)
      if (shots) await p.screenshot({ path: path.join(shots, 'scenario.png') })
      await ctx.close()
    },
    // ----- 언어 · 테마 · 해상도: 넘치거나 잘리는 글자가 없고, 단계를 옮겨도 틀이 움직이지 않는다 -----
    async looks() {
      const seen = []
      const one = async (mode, lang, sizes) => {
        const { ctx, p } = await open({ mode, lang, size: { width: 1366, height: 768 } })
        await p.locator('[data-card="blank"] select').selectOption('512'); await p.click('[data-new="all"]'); await p.waitForFunction(() => HemiWorldMaker.world?.provinces.length); await idle(p)
        for (const [width, height] of sizes) {
          await p.setViewportSize({ width, height }); let frame = null
          for (const s of ['file', 'land', 'provinces', 'admin', 'height', 'water', 'ground', 'countries', 'people', 'check', 'export']) {
            await step(p, s); if (s === 'check') { await p.click('.wf-side [data-make]'); await p.waitForSelector('[data-card="issues"]') }
            if (s === 'countries' || s === 'admin') await p.locator('.wf-list .wf-pick').first().click()
            const r = await p.evaluate(() => {
              const bad = [], R = (e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(Math.round).join() }
              if (document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight) bad.push('page')
              const side = document.querySelector('.wf-side'); if (side.scrollWidth > side.clientWidth) bad.push('side')
              for (const e of document.querySelectorAll('.wf-frame button, .wf-frame .scn-lab, .wf-frame p, .wf-step span, .scn-head > *, .wf-frame h2, .wf-frame h3')) { if (!e.offsetParent || e.id === 'wfSaved') continue; if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') bad.push('clip:' + e.textContent.slice(0, 40)); const b = e.getBoundingClientRect(); if (b.right > innerWidth + 1) bad.push('out:' + e.textContent.slice(0, 40)) }
              for (const e of document.querySelectorAll('.wf-frame select')) { const c = document.createElement('canvas').getContext('2d'), s = getComputedStyle(e); c.font = s.font; const t = e.selectedOptions[0]?.textContent ?? ''; if (e.closest('.wf-bar') && c.measureText(t).width > e.clientWidth - parseFloat(s.paddingLeft) - 14) bad.push('select:' + t) }
              if (/maker\.worldforge|sim\.geo|undefined|NaN/.test(document.querySelector('.wf-frame').innerText)) bad.push('key')
              return { bad, frame: ['.wf-steps', '.wf-canvas', '.wf-side', '.wf-status'].map((q) => R(document.querySelector(q))).join('|') }
            })
            if (r.bad.length) seen.push([mode, lang, width, s, ...new Set(r.bad)].join(' '))
            if (frame && r.frame !== frame) seen.push([mode, lang, width, s, 'moved', r.frame, frame].join(' ')); frame = r.frame
            if (shots && ((s === 'countries' && width === 1366) || (s === 'provinces' && width === 1280) || (s === 'ground' && width === 1920))) await p.screenshot({ path: path.join(shots, [mode, lang, s, width].join('-') + '.png') })
          }
        }
        await ctx.close()
      }
      const all = [[1280, 720], [1366, 768], [1500, 1000], [1920, 1080], [2560, 1440]]
      await Promise.all([['tno', 'kr'], ['tno', 'en'], ['light', 'kr'], ['light', 'en'], ['dark', 'kr'], ['dark', 'en']].map(([m, l]) => one(m, l, all)))
      assert.deepEqual(seen, [])
    },
  }
  let failed = 0
  await Promise.all(Object.entries(parts).filter(([k]) => !only || only.split(',').includes(k)).map(async ([k, f]) => { const t = Date.now(); try { await f(); console.log('ok', k, Date.now() - t + 'ms') } catch (e) { failed++; console.error('FAIL', k, e.stack || e) } }))
  await browser.close(); fs.rmSync(dir, { recursive: true, force: true })
  assert.deepEqual(errors, [])
  if (failed) process.exit(1)
  console.log('세계 메이커: 파일 형식 · 제작 과정 · 저장과 재불러오기 · 지도와 시나리오 연결 · 화면 확인')
})().catch((e) => { console.error(e); process.exit(1) })
