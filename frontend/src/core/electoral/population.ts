// 지역별 인구의 느린 변화. 지도에 적힌 인구는 그대로 두고 곱할 배율(지수)만 따로 움직인다.
// 계수는 게임 설계값이다. 배율은 로지스틱으로 눌려 0.35배~2.9배를 넘지 않는다.
import { clamp } from '../simulation-math'

export type Growth = Record<string, [level: number, drift: number]>
const LIMIT = 1.05
const safe = (v: unknown, a: number, b: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : 0)
export const scale = (g: Growth | undefined, id: string) => Math.exp(safe(g?.[id]?.[0], -LIMIT, LIMIT))
export function restoreGrowth(raw: unknown): Growth {
  const out: Growth = {}
  if (raw && typeof raw === 'object')
    for (const [id, v] of Object.entries(raw)) if (Array.isArray(v)) out[id] = [safe(v[0], -LIMIT, LIMIT), safe(v[1], -0.05, 0.05)]
  return out
}
/**
 * 한 번에 months달. 살기 좋은 곳(소득이 높은 곳)으로 모이되 커질수록 둔해진다.
 *   d' = ρd + (1−ρ)·κ·tanh(a − ā) + ε,  g' = g + d'·(1 − (g/L)²)
 * @param pull 지역의 끌어당기는 힘(로그 소득 등). 모르면 0
 */
export function migrate(g: Growth, units: { id: string; pop: number; pull: number }[], months: number, mobility: number, random: () => number): Growth {
  const total = units.reduce((n, u) => n + Math.max(0, u.pop), 0) || 1
  const mean = units.reduce((n, u) => n + Math.max(0, u.pop) * (Number.isFinite(u.pull) ? u.pull : 0), 0) / total
  const out: Growth = {}, k = clamp(mobility, 0, 2)
  const noise = units.map(() => random() + random() + random() - 1.5)
  units.forEach((u, i) => {
    let level = safe(g[u.id]?.[0], -LIMIT, LIMIT), drift = safe(g[u.id]?.[1], -0.05, 0.05)
    const pull = Math.tanh((Number.isFinite(u.pull) ? u.pull : 0) - mean)
    for (let m = 0; m < Math.min(1200, months); m++) {
      // 충격은 한 달에 한 번만 뽑아 기간 길이와 상관없이 난수 소모가 같다
      drift = 0.97 * drift + 0.03 * 0.0016 * k * pull + (m ? 0 : 0.00022 * k * noise[i] * Math.sqrt(months))
      level = clamp(level + clamp(drift, -0.004, 0.004) * (1 - (level / LIMIT) ** 2), -LIMIT, LIMIT)
    }
    out[u.id] = [level, drift]
  })
  return out
}
