import { describe, expect, it } from 'vitest'
import { createAtlas, createNetwork, stats, statsBy } from './index'
import { grid, input } from './fixtures'

// 측정값은 콘솔에 남기고, 한도는 느린 CI에서도 걸리지 않도록 실측보다 넉넉히 둔다
const ms = <T>(f: () => T): [T, number] => { const t = performance.now(), v = f(); return [v, performance.now() - t] }
describe.each([[100, 10, 10], [1000, 40, 25], [5000, 100, 50], [10000, 125, 80]])('%i개 프로빈스', (n, cols, rows) => {
  it('열기 · 갱신 · 경로 · 통계 · 저장', () => {
    const w = grid(cols, rows), [a, opened] = ms(() => createAtlas(input(w)))
    expect(a.size).toBe(n)
    const [, neighbours] = ms(() => a.borders('p0_0')), [, colors] = ms(() => a.idColor('p0_0')), net = createNetwork(a)
    const [, graph] = ms(() => net.links('p0_0')), last = w.id(cols - 1, rows - 1)
    const [r, route] = ms(() => net.route('p0_0', last)!)
    expect(r.steps.at(-1)!.key).toBe(last)
    const [all, summary] = ms(() => stats(a, a.keys())), [by, grouped] = ms(() => statsBy(a, 'owner'))
    expect([...by.values()].reduce((m, s) => m + s.population!.value, 0)).toBe(all.population!.value)
    const [, parts] = ms(() => net.territory('n0'))
    const s = a.topology.site(w.id(cols >> 1, rows >> 1))!, [, pick] = ms(() => { for (let i = 0; i < 1000; i++) a.pick(s.x + i % 50, s.y) })
    const [split, cut] = ms(() => a.edit({ do: 'split', key: s.key, line: [[s.x, s.y - 50], [s.x + 1, s.y + 50]] }, { day: 1 }))
    expect(split.ok).toBe(true)
    const [, edits] = ms(() => { for (let i = 0; i < 1000; i++) a.edit({ do: 'transfer', keys: [a.keys()[i % 90]], to: 'x' + (i % 7) }, { day: 2 + i }) })
    const [saved, save] = ms(() => JSON.stringify(a.save())), [b, load] = ms(() => createAtlas({ shapes: a.shapes(), viewBox: a.viewBox, owners: Object.fromEntries(a.keys().map((k) => [k, a.owner(k)])), saved: JSON.parse(saved) }))
    expect(JSON.stringify(b.save()) === saved).toBe(true)
    const [, past] = ms(() => a.at(0).facet('owner', 'p0_0'))
    const row = { opened, neighbours, colors, graph, route, summary, grouped, parts, pick1000: pick, split: cut, edits1000: edits, save, load, past, savedKB: saved.length / 1024 }
    console.info(n, Object.entries(row).map(([k, v]) => k + ' ' + v.toFixed(1)).join(' · '))
    expect(neighbours).toBeLessThan(200 + n * 1.5)
    expect(route).toBeLessThan(200 + n / 10)
    expect(cut).toBeLessThan(500)
    // 한 번의 변경은 지도 크기와 관계없이 짧아야 한다
    expect(edits / 1000).toBeLessThan(10)
  }, 60000)
})
