// 국가 › 기술과 연구 — 꺼져 있을 때 그대로인지, 테크트리 · 목록 · 대기열 · 정책 · 보급, 깊이 세 단계, 저장 · 예전 세이브, 언어 · 테마 · 해상도
//   node tools/run-tests.cjs tests/technology.browser.cjs      (SHOTS=폴더를 주면 그림을 남긴다)
const { chromium } = require('playwright'), assert = require('node:assert/strict'), path = require('node:path')
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', shots = process.env.SHOTS
const VIEWS = ['status', 'tree', 'list', 'spread', 'policy', 'society', 'world', 'log']
const SIZES = [[1280, 720], [1366, 768], [1500, 1000], [1920, 1080], [2560, 1440]]
;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true }), errors = []
  const open = async (theme, lang, [width, height] = [1500, 1000]) => {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: shots ? 2 : 1 })
    await ctx.route('https://fonts.g*/**', (r) => r.abort())
    await ctx.addInitScript(([t, l]) => { if (t) localStorage.setItem('hemiThemeMode', t); if (l) localStorage.setItem('hemiLang', l) }, [theme, lang])
    const p = await ctx.newPage()
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|404/.test(m.text())) errors.push(m.text()) })
    await p.goto(base + '/index.html')
    await p.evaluate(() => sessionStorage.setItem('hemiBootPresetId', 'builtin:tutorial'))
    await p.goto(base + '/main.html')
    await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && (activeSlotId || unsavedPlay) && !document.getElementById('hemiLoad'), null, { timeout: 60000 })
    p.setDefaultTimeout(8000)
    await p.evaluate(() => { HemiEconomy.ensureInit(); HemiKit.mods.issues.D.freq = 0; ['Year', 'Month', 'Day'].forEach((k, i) => { document.getElementById('nationDate' + k).value = [1890, 1, 1][i] }); updateDispInfoBar() })
    return { ctx, p }
  }
  const go = (p, v, id) => p.evaluate(([x, t]) => { HemiTech.go(x, t); HemiKit.mods.tech.showDisp() }, [v, id]).then(() => p.waitForTimeout(40))
  const me = (p, f) => p.evaluate(`(() => { const c = HemiEra.state.countries[HemiEra.state.home]; return (${f})(c) })()`)
  const box = '#contentTechnology', board = '.tech-board'
  const places = (p) => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.tech-node')].map((n) => [n.dataset.tech, n.style.left + n.style.top])))
  // 키 순서와 화면에만 있는 값을 빼고 견준다
  const flat = `const flat=(v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,flat(v[k])])):Array.isArray(v)?v.map(flat):v;`

  const flow = async () => {
    const { ctx, p } = await open()
    // 켜기 전: 저장 칸이 없고, 사이드바의 하위 항목만 있으며, 들어가면 켜는 곳을 알려 준다
    assert.deepEqual(await p.evaluate(() => [getAppState().pvTech ?? null, HemiTech.levels(), HemiTech.terrain.country('home'), HemiTech.regional('railways'), HemiSideViews.subTabTechnology.list().length]), [null, null, null, {}, VIEWS.length])
    await go(p, 'status')
    await p.locator(`${box} [data-a="era"]`).click()
    assert.ok(await p.evaluate(() => document.getElementById('contentEra').classList.contains('active')))
    await p.evaluate(() => HemiEra.begin('modern', { date: false, sectors: true }))
    // 시작 씨앗은 게임마다 다르다. 같은 결과를 다시 볼 수 있게 여기서는 정해 둔다
    await p.evaluate(() => { HemiEra.state.seed = 5 })

    // 그래프: 고르고, 확대하고, 끌어도 자리는 그대로다
    await go(p, 'tree', 'electricity')
    const first = await places(p)
    assert.ok(Object.keys(first).length > 5)
    await p.locator('.tech-node[data-tech="oil-refining"]').click()
    assert.equal(await p.locator('.tech-node[aria-pressed="true"]').getAttribute('data-tech'), 'oil-refining')
    const second = await places(p)
    for (const k of Object.keys(first)) if (second[k]) assert.equal(second[k], first[k], k)
    assert.equal(await p.locator(`${box} [data-tech-card]`).getAttribute('data-tech-card'), 'oil-refining')
    const scroll = () => p.evaluate(() => { const m = document.querySelector('.tech-map'); return [Math.round(m.scrollLeft), Math.round(m.scrollTop)] })
    const zoom = () => p.locator('.tech-zoom').innerText()
    const before = [await scroll(), await zoom()], area = await p.locator('.tech-map').boundingBox()
    await p.mouse.move(area.x + area.width / 2, area.y + area.height / 2); await p.mouse.wheel(0, -300); await p.waitForTimeout(60)
    assert.notEqual(await zoom(), before[1])
    const spot = await p.evaluate(() => { const m = document.querySelector('.tech-map').getBoundingClientRect(); for (let y = m.top + 30; y < m.bottom - 30; y += 9) for (let x = m.left + 30; x < m.right - 200; x += 9) if (!document.elementFromPoint(x, y)?.closest('[data-node]')) return [x, y] })
    const at = await scroll()
    await p.mouse.move(...spot); await p.mouse.down(); await p.mouse.move(spot[0] + 120, spot[1] + 40, { steps: 3 }); await p.mouse.up()
    assert.notDeepEqual(await scroll(), at)
    // 선은 고른 기술과 그 경로의 것만 그리고, 어느 카드도 지나지 않는다
    await go(p, 'tree', 'internet')
    const wires = await p.evaluate(() => {
      const T = HemiElection.technology, l = T.layout(HemiEra.content(), (t) => t.kind !== 'fictional'), cards = [...l.places.values()], lines = [...document.querySelectorAll('.tech-map path')].map((n) => [...n.getAttribute('d').matchAll(/[ML]([\d.]+),([\d.]+)/g)].map((m) => [+m[1], +m[2]])), total = [...HemiEra.content().techs.values()].reduce((n, t) => n + T.needs(t.requires).length, 0)
      let cut = 0
      for (const w of lines) for (let i = 1; i < w.length; i++) for (const c of cards) { const [x0, y0] = w[i - 1], [x1, y1] = w[i]; if (Math.max(x0, x1) > c.x && Math.min(x0, x1) < c.x + T.CARD.w && Math.max(y0, y1) > c.y && Math.min(y0, y1) < c.y + T.CARD.h) cut++ }
      return [lines.length, cut, total]
    })
    assert.ok(wires[0] > 5 && wires[0] < wires[2] / 2, String(wires)); assert.equal(wires[1], 0)
    // 찾기와 거르기
    await p.locator('.tech-find').fill('철도'); await p.waitForTimeout(60)
    assert.ok(await p.evaluate(() => { const m = document.querySelector('.tech-map').getBoundingClientRect(); return [...document.querySelectorAll('.tech-node:not(.off)')].some((n) => { const b = n.getBoundingClientRect(); return /철도/.test(n.innerText) && b.left >= m.left && b.right <= m.right && b.top >= m.top && b.bottom <= m.bottom }) }), '찾은 기술이 보이는 곳으로 옮겨진다')
    assert.ok(await p.locator('.tech-node.off').count())
    await p.locator(`${board} .tech-tools .nw-btn`, { hasText: '조건 지우기' }).click()
    assert.equal(await p.locator('.tech-node.off').count(), 0)

    // 대기열: 모자란 선행 기술까지 순서대로 들어가고, 순서를 바꾸고, 뺀다
    await p.locator(`${box} [data-a="add"]`).click()
    const q = await me(p, '(c) => c.research.queue')
    assert.equal(q.at(-1), 'internet'); assert.ok(q.length > 4)
    assert.ok(await p.evaluate((ids) => { const c = HemiEra.state.countries[HemiEra.state.home], have = new Set(c.techs); return ids.every((id) => { const ok = HemiElection.technology.needs(HemiEra.content().techs.get(id).requires).every((n) => n.optional || have.has(n.id)); have.add(id); return ok }) }, q))
    await go(p, 'status')
    assert.equal(await p.locator(`${box} [data-queue]`).count(), q.length)
    assert.match(await p.locator(`${box} [data-queue]`).first().innerText(), /\d+개월 뒤/)
    assert.equal(await p.locator('.tech-time > div').count(), Math.min(40, q.length))
    await p.locator(`${box} [data-a="down"]`).first().click()
    assert.deepEqual((await me(p, '(c) => c.research.queue')).slice(0, 2), [q[1], q[0]])
    await p.locator(`${box} [data-a="drop"][data-v="internet"]`).click()
    assert.ok(!(await me(p, '(c) => c.research.queue')).includes('internet'))

    // 목록: 거르기 · 차례 · 고르기
    await go(p, 'list')
    await p.locator(`${board} select`).first().selectOption('medicine')
    const rows = await p.locator('.tech-list tbody tr').count()
    assert.ok(rows > 5 && rows < 40)
    await p.locator('.tech-sort').first().click()
    const names = await p.locator('.tech-list tbody .fx-link').allInnerTexts()
    assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b)))
    await p.locator('.tech-list tbody .fx-link').first().click()
    assert.equal(await p.locator('.tech-list tr.on').count(), 1)
    await p.locator(`${board} .tech-tools .nw-btn`).first().click()

    // 정책: 안내에서는 하나로, 전체에서는 따로. 비용이 예산에 잡힌다
    const depth = (v) => p.evaluate((d) => { HemiPlay.setOwn('depth_politics', d) }, v)
    await depth('guided'); await go(p, 'policy')
    const cost = await p.evaluate(() => HemiEra.cost())
    const slide = (path, v) => p.locator(`${box} [data-set="${path}"]`).evaluate((n, x) => { n.value = x; n.dispatchEvent(new Event('change', { bubbles: true })) }, v)
    await slide('u/fund', 60)
    assert.deepEqual(await me(p, '(c) => c.research.fund'), { univ: 60, inst: 60, firm: 60 })
    assert.ok((await p.evaluate(() => HemiEra.cost())) > cost)
    assert.equal(await p.locator(`${box} [data-set="u/research/fund/univ"]`).count(), 0)
    await depth('full'); await go(p, 'policy')
    await slide('u/research/fund/univ', 90); await slide('u/research/basic', 70)
    await p.locator(`${box} [data-set="u/research/talentPolicy"]`).selectOption('invite')
    assert.deepEqual(await me(p, '(c) => [c.research.fund.univ, c.research.basic, c.research.talentPolicy]'), [90, 70, 'invite'])

    // 공간 데이터 엔진(프로젝트 F-1)의 규격: 있으면 도시화 · 기반시설을 읽고, 없거나 모르는 값이면 뺀다
    const space = await p.evaluate(() => {
      const plain = HemiTech.regions(), [a, b] = HemiKit.areas(), where = { p1: a.keys[0], p2: b.keys[0], p3: '' }, rec = { p1: { population: 100, urban: 90, infra: 80 }, p2: { population: 100, urban: 30 }, p3: {} }
      const had = window.HemiGeography
      window.HemiGeography = { atlas: { keys: () => Object.keys(where), version: () => 1, value: (k, f) => (f in rec[k] ? { value: rec[k][f], origin: 'record' } : null), owner: () => HemiEra.state.home }, district: (k) => String(where[k]) }
      const list = HemiTech.regions(), at = (x) => list.find((r) => r.id === String(x.id)), out = { plain: plain.some((r) => 'urban' in r || 'roads' in r), a: [at(a).urban, at(a).roads], b: [at(b).urban, at(b).roads ?? null], own: HemiTech.terrain.province('p1').region === String(a.id), rest: HemiTech.terrain.province('p3').region }
      if (had) window.HemiGeography = had; else delete window.HemiGeography
      return { ...out, none: had ? null : HemiTech.terrain.province('p1') }
    })
    assert.deepEqual(space, { plain: false, a: [1.5, 1], b: [0.5, null], own: true, rest: null, none: null })

    // 시간이 흐르면 연구가 끝나고, 시제품과 시장을 거쳐 퍼진다
    await p.evaluate(() => { HemiKit.mods.tech.ui.tech = ''; HemiEra.advance(60) })
    const later = await me(p, '(c) => [c.techs.length, Object.keys(c.pilot).length + Object.keys(c.adoption).length]')
    assert.ok(later[1] > 0)
    assert.ok(await p.evaluate(() => HemiKit.mods.tech.D.log.length > 0), '보급과 차질은 기술 기록에 남는다')
    assert.equal(await p.evaluate(() => HemiKit.mods.era.D.log.filter((e) => e.kind.startsWith('tech-')).length), 0)
    await p.evaluate(() => { const c = HemiEra.state.countries[HemiEra.state.home]; for (const t of ['internet', 'telephone', 'computer']) if (!c.techs.includes(t)) c.techs.push(t); c.adoption.internet = 0.3; HemiEra.touch() })
    await go(p, 'spread', 'internet')
    assert.ok(await p.locator(`${board} .tech-bars u`).count())
    const regions = await p.evaluate(() => { const list = HemiTech.regions(), v = HemiTech.regional('internet'), all = list.reduce((n, x) => n + x.pop, 0); return [list.length, list.reduce((n, x) => n + x.pop * v[x.id], 0) / all, new Set(Object.values(v).map((x) => x.toFixed(4))).size] })
    assert.ok(regions[0] > 1); assert.ok(Math.abs(regions[1] - 0.3) < 1e-6); assert.ok(regions[2] > 1, '지역마다 다르다')
    await p.locator(`${box} [data-a="support"]`).click()
    assert.ok((await me(p, '(c) => c.research.support')).includes('internet'))
    await p.locator(`${box} [data-a="hub"]`).first().click()
    assert.equal((await me(p, '(c) => c.research.hubs')).length, 1)
    // 지도 엔진이 읽는 값
    const land = await p.evaluate(() => { const t = HemiTech.terrain, id = HemiTech.regions()[0].id; return [t.country(HemiEra.state.home), t.region(id), t.region('없는 곳')] })
    assert.ok(land[0].railCost < 1 && land[1].region && land[2] === null)
    // 대립과 표준
    await p.evaluate(() => { HemiEra.advance(1) })
    await go(p, 'society'); assert.ok(await p.locator(`${box} .pvk-meter`).count())
    await go(p, 'world')
    const other = p.locator(`${box} [data-a="standard"]`).first()
    await p.evaluate(() => document.querySelectorAll('#contentTechnology details').forEach((d) => { d.open = true }))
    const [tech, to] = (await other.getAttribute('data-v')).split('|')
    await other.click()
    assert.equal(await me(p, `(c) => c.research.standard['${tech}']`), to)

    // 저장하고 다시 읽어도 같고, 그 뒤의 진행도 같다
    const same = await p.evaluate(`(() => { ${flat}
      const st = JSON.parse(JSON.stringify(getAppState())), text = () => { const s = getAppState(); return JSON.stringify([flat(s.pvEra), flat(s.pvTech)]) }, a = text()
      setAppState(JSON.parse(JSON.stringify(st))); const b = text()
      HemiEra.advance(12); const one = JSON.stringify(flat(getAppState().pvEra.state.countries)); setAppState(JSON.parse(JSON.stringify(st))); HemiEra.advance(12)
      return [a === b, one === JSON.stringify(flat(getAppState().pvEra.state.countries))] })()`)
    assert.deepEqual(same, [true, true])
    // 이 기능이 생기기 전의 세이브: 아는 기술은 모두 널리 쓰이는 것으로 읽고, 나라의 상태가 튀지 않는다
    const old = await p.evaluate(() => {
      const st = JSON.parse(JSON.stringify(getAppState())); delete st.pvTech; delete st.pvEra.state.listed; delete st.pvEra.state.elders
      for (const c of Object.values(st.pvEra.state.countries)) { delete c.pilot; delete c.adoption; delete c.research }
      const home = st.pvEra.state.home, was = { ...st.pvEra.state.countries[home].metrics }
      setAppState(st); HemiEra.advance(6)
      const now = HemiEra.state.countries[home]
      return [Object.keys(was).map((k) => Math.abs(now.metrics[k] - was[k])).reduce((a, b) => Math.max(a, b), 0), HemiElection.technology.share(HemiElection.eras.read(now), 'railways'), now.research.queue.length]
    })
    assert.ok(old[0] < 12, '상태가 튐: ' + old[0]); assert.equal(old[1], 1); assert.equal(old[2], 0)

    // 자동: 보기만 하고 정부가 알아서 한다
    await depth('auto')
    for (const v of VIEWS) { await go(p, v, 'electricity'); assert.equal(await p.locator(`${box} :is([data-a="add"], [data-a="first"], [data-a="drop"], [data-a="support"], [data-a="standard"], [data-set])`).count(), 0, v) }
    await p.evaluate(() => HemiEra.advance(24))
    assert.ok((await me(p, '(c) => c.research.queue')).length > 0)
    // 스크립트의 조건과 효과
    const rule = await p.evaluate(() => { const f = HemiKit.ruleFns, c = HemiEra.state.countries[HemiEra.state.home]; delete c.progress.fusion; f.eff.tech_progress({ id: 'fusion', value: 30 }); return [f.cond.tech_share({ id: 'railways', cmp: '>=', n: 50, value: 50 }), c.progress.fusion] })
    assert.equal(rule[1], 0.3)
    // 시대 화면의 기술 판도 같은 그림을 쓴다
    await p.evaluate(() => { HemiKit.mods.era.go('tech'); HemiKit.mods.era.showDisp() }); await p.waitForTimeout(60)
    assert.ok(await p.locator('.era-board .tech-node').count())
    await ctx.close()
  }

  // 많은 기술 — 화면에 보이는 것만 그리고, 오래 켜 두어도 쌓이지 않는다
  const heavy = async () => {
    const { ctx, p } = await open()
    const got = await p.evaluate(async () => {
      HemiEra.begin('contemporary', { date: false })
      const c = HemiEra.content().techs, f = HemiElection.eras.techFields
      for (let i = 0; i < 480; i++) c.set('many' + i, { id: 'many' + i, name: 'Technology ' + i, field: f[i % 16], era: 'contemporary', cost: 10, ...(i > 15 ? { requires: { all: [{ tech: 'many' + (i - 16) }, { tech: 'many' + (i - 9) }] } } : {}) })
      HemiTech.go('tree', 'many200'); HemiKit.mods.tech.showDisp()
      await new Promise((r) => setTimeout(r, 300))
      const t0 = performance.now(); for (let i = 0; i < 10; i++) { HemiKit.mods.tech.ui.tech = 'many' + (200 + i); HemiKit.mods.tech.render() }
      const pick = (performance.now() - t0) / 10, n = document.querySelectorAll('.tech-node').length, m = document.querySelector('.tech-map')
      const t1 = performance.now(); for (let i = 0; i < 20; i++) { m.scrollLeft += 60; await new Promise((r) => requestAnimationFrame(r)) }
      const frame = (performance.now() - t1) / 20, t2 = performance.now(); HemiEra.advance(12)
      const month = (performance.now() - t2) / 12
      for (let i = 0; i < 30; i++) { HemiTech.go(i % 2 ? 'tree' : 'list'); HemiKit.mods.tech.drawDisp() }
      return { total: c.size, drawn: n, pick: Math.round(pick), frame: Math.round(frame), month: Math.round(month), nodes: document.querySelectorAll('.tech-node').length, boards: document.querySelectorAll('.tech-board').length }
    })
    console.log('기술', JSON.stringify(got))
    assert.ok(got.total > 690); assert.ok(got.drawn < 200, '보이는 것만 그린다: ' + got.drawn); assert.equal(got.boards, 1)
    assert.ok(got.pick < 250 && got.frame < 120 && got.month < 400, JSON.stringify(got))
    await ctx.close()
  }

  // 모든 화면 × 테마 × 언어 — 넘침 · 남의 언어 · 옅은 글자
  const look = async (theme, lang, size) => {
    const { ctx, p } = await open(theme, lang, size)
    await p.evaluate(() => { HemiPlay.setOwn('depth_politics', 'full'); HemiEra.begin('contemporary', { date: false, alternate: true, sectors: true }); HemiEra.advance(36); const c = HemiEra.state.countries[HemiEra.state.home], T = HemiElection.technology; T.setQueue(HemiEra.content(), c, T.route(HemiEra.content(), HemiElection.eras.read(c), 'molecular-assembly', true).steps, HemiElection.eras.read(c)); HemiEra.touch() })
    for (const v of VIEWS) {
      await go(p, v, v === 'spread' ? 'internet' : 'machine-administration')
      await p.waitForSelector('.tech-board')
      const bad = await p.evaluate((l) => {
        document.querySelectorAll('#contentTechnology details').forEach((d) => { d.open = true })
        const boxes = [document.getElementById('contentTechnology'), document.querySelector('.tech-board')], out = []
        for (const b of boxes) {
          const text = b.innerText
          if (l === 'en' && /[가-힣]/.test(text.replace(/[^\n]*(권역|주|도|시)\b[^\n]*/g, ''))) { const m = text.split('\n').filter((x) => /[가-힣]/.test(x) && !HemiTech.regions().some((r) => x.includes(r.name))); if (m.length) out.push('kr: ' + m.slice(0, 3).join(' / ')) }
          if (/undefined|NaN|\[object|tech\.[a-z]|era\.[a-z]/.test(text)) out.push('raw: ' + text.match(/.*(undefined|NaN|\[object|tech\.[a-z]|era\.[a-z]).*/)[0])
          for (const n of b.querySelectorAll('button, .pp-card, h3, .nw-row, td, th, .tech-bars > div, .tech-time > div, .tech-tools, .pvk-stats > div')) {
            if (!n.offsetParent || n.closest('.tech-map')) continue
            if (n.scrollWidth > n.clientWidth + 2 && getComputedStyle(n).display !== 'inline') out.push(`wide: ${n.className || n.tagName} ${n.innerText.slice(0, 40)}`)
          }
          if (b.scrollWidth > b.clientWidth + 2) out.push('scroll: ' + b.className)
        }
        return out
      }, lang)
      assert.deepEqual(bad.slice(0, 4), [], `${theme} ${lang} ${size} ${v}`)
      if (shots && size[0] === 1500) await p.screenshot({ path: path.join(shots, `${theme}-${lang}-${v}.png`) })
      else if (shots && v === 'tree') await p.screenshot({ path: path.join(shots, `size-${size.join('x')}.png`) })
    }
    // 글자 대비 4.5 이상
    await go(p, 'tree', 'machine-administration')
    const low = await p.evaluate(() => {
      const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number), lum = (c) => c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0)
      const back = (n) => { for (; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.length === 3 || c[3] > 0.9) return c } return [255, 255, 255] }
      return [...document.querySelectorAll('.tech-node span, .tech-node small, .tech-fields span, .tech-eras span, .tech-key, #contentTechnology .nw-dim')].filter((n) => n.offsetParent).map((n) => { const a = lum(rgb(getComputedStyle(n).color)), b = lum(back(n)); return [(Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), n.className || n.tagName, n.innerText.slice(0, 20)] }).filter((x) => x[0] < 4.5)
    })
    assert.deepEqual(low.slice(0, 3), [], `${theme} 대비`)
    await ctx.close()
  }

  const only = process.env.ONLY, run = async (name, f) => { if (!only || only.split(',').includes(name)) { await f(); console.log('기술과 연구', name, '통과') } }
  try {
    await run('flow', flow)
    await run('heavy', heavy)
    await run('themes', async () => { for (const t of ['tno', 'light', 'dark']) await Promise.all(['kr', 'en'].map((l) => look(t, l, [1500, 1000]))) })
    await run('sizes', async () => { for (const s of SIZES.filter((x) => x[0] !== 1500)) await look('light', 'en', s) })
    assert.deepEqual(errors, [])
  } finally { await browser.close() }
})().catch((e) => { console.error(e); process.exit(1) })
