// 게임 전체 성능 · 메모리 스트레스. 실제 main.html을 프리셋으로 열어 같은 조작을 반복한다.
//   PERF_URLS=base=http://127.0.0.1:8212,after=http://127.0.0.1:8202 node tests/perf/audit.cjs
//   SCENARIOS=load,tabs,…(기본 전부)  REPS(기본 1) N(반복 횟수 배율, 기본 1)  OUT=결과.json
// 각 줄: 조작 한 번의 ms(mean · median · p95 · max)와 GC 뒤 남은 heap · DOM 노드 · 리스너 (전 → 후)
const fs = require('fs')
const L = require('./lib.cjs')
const REPS = Number(process.env.REPS || 1), N = Number(process.env.N || 1)

// 화면 안에서 조작 한 번을 count번 재는 도구
const TIMER = () => {
  window.__time = async (count, fn, frames = true) => {
    const out = []
    for (let i = 0; i < count; i++) {
      const t = performance.now()
      await fn(i)
      if (frames) await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))
      out.push(performance.now() - t)
    }
    return out
  }
}
const TABS = [['setup', 'party'], ['setup', 'members'], ['cabinet', 'cabinetmembers'], ['nation', 'people'], ['law', 'vote'], ['economy', 'overview'], ['election', 'general'], ['nation', 'nation']]

async function game(browser, url, preset, opts) {
  const s = await L.openGame(browser, url, preset, opts)
  await s.page.evaluate(TIMER)
  return s
}
// 날짜를 정하지 않은 프리셋은 날짜 넘기기가 설정 창만 열므로, 먼저 시작 날짜를 적는다
const setDate = (page) => page.evaluate(() => {
  if (document.getElementById('nationDateYear').value) return
  for (const [id, v] of [['nationDateYear', 2024], ['nationDateMonth', 1], ['nationDateDay', 1]]) document.getElementById(id).value = v
  updateDispInfoBar()
})
async function measure(s, count, fn, arg) {
  const before = await L.retained(s.cdp)
  await L.takeLong(s.page)
  const times = await s.page.evaluate(fn, arg)
  await s.page.waitForTimeout(1500)
  const long = await L.takeLong(s.page)
  const after = await L.retained(s.cdp)
  return { ms: L.stats(times), longCount: long.length, longMax: Math.round(Math.max(0, ...long)), before, after }
}

// ---------- 큰 자료 만들기 (지원 범위를 넘는 것은 따로 표시) ----------
const bigState = ({ parties: np, seats, politicians, districts, news }) => {
  const s = getAppState()
  const base = JSON.parse(JSON.stringify(s.parliament.parties[0]))
  for (const k of ['leaderPhoto', 'floorLeaderPhoto', 'logoPhoto']) base[k] = ''
  base.leaderPersonId = null
  if (np) {
    s.parliament.parties = Array.from({ length: np }, (_, i) => ({
      ...JSON.parse(JSON.stringify(base)), id: 9000000 + i, name: '정당 ' + (i + 1), color: '#' + ((i * 2654435761) >>> 8).toString(16).padStart(6, '0').slice(-6),
      seatsHouse: Math.floor(seats / np) + (i < seats % np ? 1 : 0), seatsSenate: 0, seatsThird: 0, inHouse: true, inSenate: false, inThird: false, isRuling: i === 0,
    }))
    s.parliament.listMembers = { house: {}, senate: {}, third: {} }
    s.parliament.independents = []
    s.parliament.coalitions = []
    s.config.houseTotal = seats
    s.config.systemType = 'unicameral'
  }
  if (districts) {
    const d = s.election.district, keys = Array.from({ length: districts }, (_, i) => 'D' + String(i).padStart(4, '0')), w = Math.ceil(Math.sqrt(districts))
    d.mapMode = 'svg'
    d.grid = { house: Object.fromEntries(keys.map((k) => [k, true])), senate: {}, third: {} }
    d.order = { house: keys, senate: [], third: [] }
    d.names = { house: Object.fromEntries(keys.map((k) => [k, k])), senate: {}, third: {} }
    d.population = { house: {}, senate: {}, third: {} }
    d.members = { house: {}, senate: {}, third: {} }
    d.abbr = {}
    d.seatCounts = Object.fromEntries(keys.map((k) => [k, { house: 1, senate: 0, third: 0 }]))
    d.seatResults = { house: {}, senate: {}, third: {} }
    d.svgTendency = {}
    d.undecided = {}
    d.svgMap = { viewBox: `0 0 ${w * 20} ${w * 20}`, strokeColor: '#00ffff', shapes: keys.map((k, i) => ({ key: k, tag: 'path', attrs: { d: `M${(i % w) * 20 + 1} ${Math.floor(i / w) * 20 + 1}h18v9l-4 4 4 5h-18z` } })) }
  }
  if (politicians) {
    s.people.people = Array.from({ length: politicians }, (_, i) => ({ id: 'perf' + i, name: '인물 ' + i, partyId: s.parliament.parties[i % s.parliament.parties.length].id }))
  }
  applyStateSafely(s)
  simulate()
  refreshUI()
}

const SCENARIOS = {
  async load(browser, url) {
    const out = {}
    for (let i = 0; i < 6 * N; i++) {
      const s = await L.newPage(browser, url)
      const t = Date.now()
      await s.page.goto(url + '/index.html', { waitUntil: 'load' })
      ;(out['index.load.ms'] ||= []).push(Date.now() - t)
      await s.page.waitForTimeout(1500)
      ;(out['index.heapMB'] ||= []).push((await L.retained(s.cdp)).heapMB)
      ;(out['index.longSum'] ||= []).push((await L.takeLong(s.page)).reduce((a, b) => a + b, 0))
      await s.ctx.close()
    }
    for (const preset of ['builtin:tutorial', 'builtin:korea', 'builtin:usa', 'builtin:japan'])
      for (let i = 0; i < 3 * N; i++) {
        const t = Date.now()
        const s = await L.openGame(browser, url, preset)
        ;(out[preset + '.start.ms'] ||= []).push(Date.now() - t - 1500)
        const r = await L.retained(s.cdp)
        ;(out[preset + '.heapMB'] ||= []).push(r.heapMB)
        ;(out[preset + '.nodes'] ||= []).push(r.nodes)
        ;(out[preset + '.stateKB'] ||= []).push(await s.page.evaluate(() => Math.round(JSON.stringify(getAppState()).length / 1024)))
        await s.ctx.close()
      }
    return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, L.stats(v)]))
  },
  async tabs(browser, url) {
    const s = await game(browser, url, 'builtin:korea')
    await s.page.evaluate((T) => T.forEach(([m, t]) => switchSubTab(m, t)), TABS) // 한 바퀴 (처음 그리기 제외)
    const r = await measure(s, 0, ({ T, n }) => __time(n, (i) => switchSubTab(...T[i % T.length])), { T: TABS, n: 100 * N })
    await s.ctx.close()
    return { 'tabSwitch x100': r }
  },
  async render(browser, url) {
    const s = await game(browser, url, 'builtin:korea')
    const out = {}
    await s.page.evaluate(() => switchSubTab('setup', 'party'))
    out['simulate() x100'] = await measure(s, 0, (n) => __time(n, () => simulate()), 100 * N)
    out['refreshUI() x50'] = await measure(s, 0, (n) => __time(n, () => refreshUI()), 50 * N)
    out['지역구 지도 그리기 x50'] = await measure(s, 0, (n) => __time(n, () => { switchSubTab('election', 'general'); renderDistrictSvgInto(window.__wrap ||= document.body.appendChild(Object.assign(document.createElement('div'), { style: 'width:600px;height:800px' }))) }), 50 * N)
    await s.ctx.close()
    return out
  },
  async windows(browser, url) {
    const s = await game(browser, url, 'builtin:korea')
    const out = {}
    out['저장 창 열기·닫기 x100'] = await measure(s, 0, (n) => __time(n, () => { openSavePanel(); closeSavePanel() }), 100 * N)
    out['날짜 창 열기·닫기 x100'] = await measure(s, 0, (n) => __time(n, () => { openDatePanel(); closeDatePanel() }), 100 * N)
    await s.ctx.close()
    return out
  },
  async saveload(browser, url) {
    const s = await game(browser, url, 'builtin:korea')
    const out = {}
    out['수동 저장 x30'] = await measure(s, 0, (n) => __time(n, () => { document.getElementById('nationNameInput').value = '저장 ' + Math.random(); forgetUndoBase(); saveActiveNow(true) }), 30 * N)
    out['불러오기 x30'] = await measure(s, 0, (n) => __time(n, () => { applyStateSafely(loadSlotState(activeSlotId)); simulate(); refreshUI() }), 30 * N)
    out['자동저장 주기(바뀐 것 없음) x30'] = await measure(s, 0, (n) => __time(n, () => autosaveTick()), 30 * N)
    await s.ctx.close()
    return out
  },
  async dates(browser, url) {
    const s = await game(browser, url, 'builtin:korea')
    const out = {}
    await setDate(s.page)
    out['하루 진행 x200'] = await measure(s, 0, (n) => __time(n, () => advanceNationDate(1, 'day')), 200 * N)
    await s.ctx.close()
    return out
  },
  // 30년 이상: 한 달씩 390번. 구간마다 걸린 시간 · 세이브 크기 · 기록 길이 · 메모리
  async years(browser, url) {
    const out = {}
    for (const preset of ['builtin:korea', 'builtin:tutorial']) {
      const s = await game(browser, url, preset)
      await setDate(s.page)
      await s.page.evaluate(() => HemiEconomy.ensureInit())
      const points = []
      const all = []
      for (let block = 0; block < 13; block++) { // 30개월 × 13 = 32.5년
        const times = await s.page.evaluate(() => __time(30, () => advanceNationDate(1, 'month')))
        all.push(...times)
        const info = await s.page.evaluate(() => {
          const st = getAppState()
          return { date: formatNationDate(), stateKB: Math.round(JSON.stringify(st).length / 1024), news: JSON.stringify(st.news || {}).length, newsHist: st.news?.history?.length, econHist: st.economy?.hist?.length, econEvents: st.economy?.events?.length, history: JSON.stringify(st.history || {}).length, historyKB: Math.round(JSON.stringify(st.history || {}).length / 1024), gdp: Math.round(HemiEconomy.state.nat.gdp * 1000) / 1000 }
        })
        points.push({ block, ms: L.stats(times), ...info, ...(await L.retained(s.cdp)) })
      }
      out[preset + ' 390개월'] = { ms: L.stats(all), points: [points[0], points[3], points[6], points[9], points[12]] }
      await s.ctx.close()
    }
    return out
  },
  // 경제만 100년(400분기) 되풀이 — 기록 상한(분기 600 · 사건 300)과 메모리
  async economy(browser, url) {
    const s = await game(browser, url, 'builtin:korea')
    await s.page.evaluate(() => HemiEconomy.ensureInit())
    const out = {}
    out['경제 10분기 x40'] = await measure(s, 0, (n) => __time(n, () => HemiEconomy.runTurns(10)), 40 * N)
    out['경제 10분기 x40'].state = await s.page.evaluate(() => ({ turn: HemiEconomy.state.turn, hist: HemiEconomy.state.hist.length, events: HemiEconomy.state.events.length, economyKB: Math.round(JSON.stringify(getAppState().economy).length / 1024) }))
    await s.ctx.close()
    return out
  },
  async restart(browser, url) {
    const s = await game(browser, url, 'builtin:tutorial')
    const out = {}
    out['새 게임 시작·닫기 x20'] = await measure(s, 0, (n) => __time(n, async () => {
      const prev = activeSlotId
      await startFromPresetOnBoot('builtin:tutorial')
      const id = activeSlotId
      closeSaveTab(id)
      HemiSlotStore.updateSlot && persistSaveSlots(loadSaveSlots().filter((x) => x.id !== id))
      if (prev) switchToSaveTab(prev)
    }), 20 * N)
    // 메인 메뉴로 나갔다가 다시 이어하기
    const times = [], marks = []
    for (let i = 0; i < 10 * N; i++) {
      const t = Date.now()
      await s.page.goto(url + '/index.html')
      await s.page.goto(url + '/main.html')
      await s.page.waitForFunction(() => typeof localState !== 'undefined' && !!localState.activeSlotId && !document.getElementById('hemiLoad'))
      times.push(Date.now() - t)
      if (i === 0 || i === 10 * N - 1) marks.push(await L.retained(s.cdp))
    }
    out['메뉴↔게임 왕복 x10'] = { ms: L.stats(times), marks }
    await s.ctx.close()
    return out
  },
  async undo(browser, url) {
    const s = await game(browser, url, 'builtin:korea')
    const out = {}
    out['실행 취소 기록 60번 쌓기'] = await measure(s, 0, (n) => __time(n, (i) => { commitUndoBatch(); captureUndoSnapshot(); document.getElementById('nationNameInput').value = '기록 ' + i; noteStateTouched(); commitUndoBatch() }), 60 * N)
    out['실행 취소 기록 60번 쌓기'].undo = await s.page.evaluate(() => ({ entries: localState.undoStack.length, storedMB: Math.round(localState.undoStack.storedChars / 1e5) / 10 }))
    await s.ctx.close()
    return out
  },
  // 큰 정당 · 의석 · 지역구 · 인물
  async big(browser, url) {
    const out = {}
    const cases = [
      ...[[10, 300], [50, 600], [100, 1000]].map(([parties, seats]) => ({ name: `정당 ${parties} · 의석 ${seats}`, parties, seats })),
      { name: '정당 100 · 의석 3000 (지원 범위 밖 스트레스)', parties: 100, seats: 3000 },
      ...[100, 500, 1000].map((districts) => ({ name: `지역구 ${districts}`, districts, parties: 10, seats: districts })),
      { name: '인물 1000', politicians: 1000 }, { name: '인물 3000', politicians: 3000 },
    ]
    for (const c of cases) {
      const s = await game(browser, url, 'builtin:tutorial')
      const row = {}
      const t = await s.page.evaluate(async ({ c, src }) => { const t0 = performance.now(); (0, eval)('(' + src + ')')(c); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); return performance.now() - t0 }, { c, src: bigState.toString() })
      row.apply = Math.round(t)
      const tabs = c.politicians ? [['nation', 'people'], ['setup', 'party']] : c.districts ? [['election', 'general'], ['setup', 'members']] : [['setup', 'party'], ['setup', 'members']]
      row.tabs = await measure(s, 0, ({ tabs }) => __time(10, (i) => switchSubTab(...tabs[i % 2])), { tabs })
      row.simulate = await measure(s, 0, () => __time(10, () => simulate()))
      row.save = await measure(s, 0, () => __time(5, () => { forgetUndoBase(); saveActiveNow(true) }))
      row.stateKB = await s.page.evaluate(() => Math.round(JSON.stringify(getAppState()).length / 1024))
      row.check = await s.page.evaluate(() => ({ parties: parties.length, seats: parties.reduce((a, p) => a + p.seatsHouse, 0), errors: 0 }))
      if (s.errors.length) row.errors = s.errors.slice(0, 3)
      out[c.name] = row
      await s.ctx.close()
    }
    return out
  },
  // 세계 지도: 나라 50 · 100 · 200, 지역 1000
  async world(browser, url) {
    const out = {}
    for (const [countries, regions] of [[50, 250], [100, 500], [200, 1000], [200, 3000]]) {
      const s = await game(browser, url, 'builtin:tutorial')
      const row = {}
      await s.page.evaluate(() => { switchMainTab('world'); switchSubTab('world', 'worldmap') })
      row.import = await measure(s, 0, ({ countries, regions }) => __time(5, () => {
        const keys = Array.from({ length: regions }, (_, i) => 'r' + i), w = Math.ceil(Math.sqrt(regions))
        const list = Array.from({ length: countries }, (_, i) => ({ id: 'c' + i, name: '나라 ' + i, self: false }))
        HemiWorldMap.importData({ format: 'hemicycle-districts', version: 1, meta: { name: 'perf' }, district: { mapMode: 'svg', names: { house: Object.fromEntries(keys.map((k) => [k, k])) }, abbr: {}, seatCounts: {}, svgMap: { viewBox: `0 0 ${w * 20} ${w * 20}`, shapes: keys.map((k, i) => ({ key: k, tag: 'rect', attrs: { x: (i % w) * 20, y: Math.floor(i / w) * 20, width: 18, height: 18 } })) } }, worldMap: { version: 1, countries: list, owners: Object.fromEntries(keys.map((k, i) => [k, 'c' + (i % countries)])), colors: {} } })
      }), { countries, regions })
      row.tabs = await measure(s, 0, () => __time(20, (i) => (i % 2 ? switchSubTab('world', 'worldmap') : switchSubTab('setup', 'party'), i % 2 ? switchMainTab('world') : switchMainTab('setup'))))
      row.paths = await s.page.evaluate(() => document.querySelectorAll('#wmSvg [data-wm-key]').length)
      if (s.errors.length) row.errors = s.errors.slice(0, 3)
      out[`나라 ${countries} · 지역 ${regions}`] = row
      await s.ctx.close()
    }
    return out
  },
}

;(async () => {
  const browser = await L.launch()
  const wanted = (process.env.SCENARIOS || Object.keys(SCENARIOS).join(',')).split(',')
  const result = {}
  for (const name of wanted)
    for (let r = 0; r < REPS; r++)
      for (const u of r % 2 ? [...L.urls()].reverse() : L.urls()) {
        const t = Date.now()
        let out
        try { out = await SCENARIOS[name](browser, u.url) } catch (e) { out = { error: e.message.split('\n')[0] } }
        ;((result[name] ||= {})[u.name] ||= []).push(out)
        console.log(`### ${name} ${u.name} #${r + 1} (${Math.round((Date.now() - t) / 1000)}s)`)
        console.log(JSON.stringify(out))
        if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(result, null, 1))
      }
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })
