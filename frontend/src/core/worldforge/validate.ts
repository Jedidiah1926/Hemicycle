// 지도 검증. 고칠 곳의 프로빈스와 함께 알려 준다. 화면 글자는 maker.worldforge.check_<code>
import { adjacency, components, measure } from './grid'
import { LAND, UNKNOWN, type World } from './types'

export interface Issue { level: 'error' | 'warning' | 'note'; code: string; values?: Record<string, string | number>; keys?: string[] }
export function validate(W: World): Issue[] {
  const out: Issue[] = [], add = (level: Issue['level'], code: string, keys: string[] = [], values: Issue['values'] = {}) => { out.push({ level, code, values: { n: keys.length, ...values }, ...(keys.length ? { keys: keys.slice(0, 500) } : {}) }) }
  const keysOf = (f: (p: World['provinces'][number], i: number) => unknown) => W.provinces.flatMap((p, i) => (f(p, i + 1) ? [p.key] : []))
  let dry = 0, blank = 0, noHeight = 0
  for (let i = 0; i < W.land.length; i++) { if (W.land[i] === LAND.land) { dry++; if (!W.label[i]) blank++; if (W.elevation[i] === UNKNOWN) noHeight++ } }
  if (W.origin.land === 'none') add('error', 'noSea')
  else if (!dry) add('error', 'noLand')
  if (!W.provinces.length) { add('error', 'noProvinces'); return out }
  const at = measure(W), near = adjacency(W), land = (p: World['provinces'][number]) => p.kind === 'land'
  if (!W.provinces.some(land)) add('error', 'noLandProvince')
  // 나라
  const owned = new Map<string, string[]>()
  for (const p of W.provinces) if (p.country) { const s = owned.get(p.country); if (s) s.push(p.key); else owned.set(p.country, [p.key]) }
  if (!W.countries.length) add('error', 'noCountry')
  else {
    const self = W.countries.filter((c) => c.self)
    if (self.length !== 1) add('error', 'noSelf', [], { n: self.length })
    else if (!owned.has(self[0].id)) add('error', 'selfEmpty', [], { name: self[0].name })
    for (const c of W.countries) if (!owned.has(c.id)) add('warning', 'countryEmpty', [], { name: c.name }); else if (!c.capital || !owned.get(c.id)!.includes(c.capital)) add('warning', 'noCapital', [], { name: c.name })
    const same = W.countries.filter((c, i) => W.countries.findIndex((d) => d.name === c.name) !== i)
    for (const c of same) add('warning', 'sameCountryName', [], { name: c.name })
  }
  const ghost = keysOf((p) => p.country && !W.countries.some((c) => c.id === p.country))
  if (ghost.length) add('error', 'ghostCountry', ghost)
  const noOwner = keysOf((p) => land(p) && !p.country)
  if (noOwner.length && W.countries.length) add('note', 'noOwner', noOwner)
  // 도형
  if (blank > dry * 0.001) add('warning', 'blank', [], { n: blank, share: Math.round((blank / dry) * 1000) / 10 })
  const hidden = keysOf((_, i) => !at[i].count)
  if (hidden.length) add(W.vector ? 'note' : 'error', 'hidden', hidden)
  const tiny = keysOf((_, i) => at[i].count > 0 && at[i].count < 8)
  if (tiny.length) add('warning', 'tiny', tiny)
  const mixed = keysOf((p, i) => { const c = at[i], own = p.kind === 'land' ? c.land : p.kind === 'sea' ? c.sea : c.lake; return c.count >= 8 && own < c.count * 0.5 })
  if (mixed.length) add('warning', 'kind', mixed)
  const alone = keysOf((p, i) => land(p) && at[i].count && !near[i].size), hasSea = W.provinces.some((p) => p.kind === 'sea')
  if (alone.length) add(hasSea ? 'warning' : 'note', 'alone', alone)
  const parts = components(W.w, W.h, W.view.wrap, (i) => !!W.label[i], (i, j) => W.label[i] === W.label[j]), pieces = new Uint16Array(W.provinces.length + 1)
  for (const i of parts.first) pieces[W.label[i]]++
  const split = keysOf((_, i) => pieces[i] > 1)
  if (split.length) add('note', 'pieces', split)
  // 이름과 자료
  const names = new Map<string, string[]>()
  for (const p of W.provinces) { const s = names.get(p.name); if (s) s.push(p.key); else names.set(p.name, [p.key]) }
  const twins = [...names.values()].filter((l) => l.length > 1).flat()
  if (twins.length) add('note', 'sameName', twins)
  if (noHeight) add('note', 'noElevation', keysOf((p) => land(p) && p.elevation === undefined), { share: Math.round((noHeight / Math.max(1, dry)) * 100) })
  for (const f of ['terrain', 'climate', 'population', 'state'] as const) { const gap = keysOf((p) => land(p) && p[f] === undefined); if (gap.length) add('note', 'no_' + f, gap) }
  const order = { error: 0, warning: 1, note: 2 }
  return out.sort((a, b) => order[a.level] - order[b.level])
}
