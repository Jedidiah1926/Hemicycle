import { expect, it } from 'vitest'
import * as careers from './careers'
import * as fiscal from './fiscal'
import * as local from './localGovernment'
import * as unrest from './unrest'

it('첫 재임은 시작일 미상이고 재임명만 인지도를 높인다', () => {
  const p: Parameters<typeof careers.updateTerms>[0] = { career: [], fame: 98 }
  const post = { key: 'c:pm', kind: 'cabinet', label: '총리' }
  const log: string[] = []
  const update = (
    prev: Record<string, string>,
    active: boolean,
    now: number,
    first = false,
  ) =>
    careers.updateTerms(
      p,
      prev,
      active ? [post] : [],
      1,
      now,
      first,
      () => p.career.length,
      (t) => log.push(t),
    )
  const init = update({}, true, 1, true)
  const same = update(init, true, 2)
  const left = update(same, false, 3)
  update(left, true, 4)
  expect(p.career.map((x) => [x.from, x.to])).toEqual([
    [4, null],
    [null, 3],
  ])
  expect(log).toEqual(['총리'])
  expect(p.fame).toBe(100)
})
it('다른 원과 내각의 보직은 유지한다', () => {
  const posts = ['district', 'list', 'cabinet', 'independent'].map(
    (kind, i) => ({ key: String(i), kind }),
  )
  expect(
    careers.conflicts(
      posts,
      '0',
      'lower',
      1,
      (p) => (p.key === '3' ? 'upper' : 'lower'),
      () => 1,
    ),
  ).toEqual([posts[1]])
})
it('계보를 역순으로 연결하되 무소속을 공유하는 다른 정당은 제외한다', () => {
  const link = (id: number, next: number | null) => ({
    from: [{ id }],
    to: [{ id: next }],
  })
  const g = [link(2, 3), link(1, 2), link(3, null), link(4, null)]
  expect(careers.lineage(g, '1')).toEqual([g[2], g[1], g[0]])
})
it('평판을 제한하고 수사 전환 확률 경계를 지킨다', () => {
  const p = { fame: 99, trust: 1, favor: 2 }
  expect(careers.damage(p, 4, 1)).toBe(-0.9)
  expect(p).toEqual({ fame: 100, trust: 0, favor: 0 })
  expect(careers.advanceCase('rumour', 2, () => 0.3)).toBe('rumour')
  expect(careers.advanceCase('probe', 2, () => 0.1)).toBe('trial')
})
it('고용은 노동 인구, 산업은 GDP, 민심은 인구로 가중한다', () => {
  const d = {
    pop: 100,
    age: [0, 0.5],
    gdp: 20,
    unemp: 5,
    mood: 30,
    ind: [0, 1],
    income: 10,
  }
  const n = fiscal.nationalFromDist(
    {
      dist: {
        a: d,
        b: {
          ...d,
          pop: 200,
          age: [0, 0.25],
          gdp: 60,
          unemp: 15,
          mood: 60,
          ind: [1, 0],
        },
      },
    },
    ['a', 'b', 'missing'],
  )
  expect(n).toMatchObject({ unemp: 10, mood: 50, manuf: 0.25 })
})
it('임시 감세와 조공 상한 및 경제권 비용은 기본 세율을 바꾸지 않는다', () => {
  const state = {
    taxes: { income: 2 },
    temps: [{ type: 'taxcut' }],
    spend: {},
    dist: {},
    nat: { debt: 50, yield: 4, gap: 0 },
    settings: {},
    tribute: 10,
  }
  const b = fiscal.budgetOf(
    state,
    { unemp: 0 },
    [],
    [{ id: 'income', base: 1, L: 50, rate0: 10 }],
    [{ id: 'edu', s0: 3 }],
    100,
    2,
  )
  expect(b.totalRev).toBe(6)
  expect(b.totalSpend).toBe(7)
  const combined = fiscal.budgetOf(state, { unemp: 0 }, [], [], [{ id: 'edu', s0: 3 }], 100, 2, 1, 3, 4)
  expect(combined.mand).toMatchObject({ zones: 2, world: 1, war: 3, era: 4 })
  expect(combined.totalSpend).toBe(b.totalSpend + 8)
  expect(state.taxes.income).toBe(2)
})
it('모든 정당이 봉쇄조항에 걸리면 전체 득표로 배분한다', () => {
  const r = local.elect(
    { a: 40, b: 60 },
    { pid: '', fav: 50 },
    15,
    0,
    70,
    true,
    (v) => v,
    () => 0.5,
  )
  expect(r.comp).toEqual({ a: 40, b: 60 })
  expect(r.winner).toBe('b')
  expect(local.councilSize(1)).toBe(15)
  expect(local.councilSize(1e12)).toBe(201)
})
it('조례 동수는 부결되고 가결 효과는 폐지로 되돌릴 수 있다', () => {
  expect(
    local.tally([
      { v: 'yes', n: 3 },
      { v: 'no', n: 3 },
    ]).ok,
  ).toBe(false)
  const u = {
    head: { fav: 50 },
    budget: { tax: 4, debt: 50, spend: { welfare: 1.8, edu: 2.2 } },
  }
  for (const sign of [1, -1]) local.effect(u, { kind: 'welfare' }, sign)
  expect(u.budget.spend.welfare).toBe(1.8)
  local.month(u, 1, 12, 12, () => 0.5)
  expect(u.budget.debt).toBe(50)
})
it('시위 규모 50명까지는 충돌하지 않는다', () => {
  const p: Parameters<typeof unrest.step>[0] = {
    stance: 'disperse',
    kind: 'march',
    force: 1,
    mood: 60,
    size: 0,
    peak: 0,
    hist: [],
  }
  expect(
    unrest.step(
      p,
      1,
      1,
      () => 50,
      () => 0,
    ),
  ).toBe(0)
  expect(
    unrest.step(
      p,
      2,
      1,
      () => 51,
      () => 0,
    ),
  ).toBe(1)
  expect(p.hist).toEqual([
    [1, 50],
    [2, 51],
  ])
  expect(unrest.risk(100, 100, 50, 0, false)).toBe(100)
})
const context = {
  i18n: (k: string) => k,
  isGovParty: () => false,
  partyById: () => undefined,
  support: () => 0,
}
it('군 지휘부가 없으면 기본 불충성도를 적용한다', () => {
  const r = unrest.coupChance(
    'military',
    {},
    { ...context, military: [], president: {}, seatShare: () => 0 },
  )
  expect(r.chance).toBe(31)
  expect(r.factors.map((x) => x.v)).toEqual([15, 16, -0])
})
it('주도 정당이 없는 혁명의 성공 확률 하한은 5다', () => {
  const r = unrest.revChance('communist', null, [], {
    ...context,
    parties: [],
    partyState: false,
    junta: false,
    isCouncil: () => false,
    pname: () => '',
    namesOf: () => '',
    popShareLed: () => null,
    military: [{ id: 1, role: 'A', loyalty: 100 }],
  })
  expect(r.chance).toBe(5)
})
