// 고도 만들기. 바다와 육지가 이미 있으면 그 해안선에 맞추고, 실제 고도가 있는 칸은 건드리지 않는다
import { distance, latitudes } from './grid'
import { withHeights } from './intake'
import { fbm, noise3, random, sampler } from './random'
import { LAND, UNKNOWN, type Report, type World } from './types'

export interface ReliefOptions { /** 육지의 몫 0–1. 바다가 없는 지도에서만 쓴다 */ landShare?: number; /** 대륙의 크기. 작을수록 잘게 나뉜다 */ scale?: number; /** 산의 높이 0–2 */ mountains?: number; /** 거칠기 0–1 */ rough?: number }
/** 씨앗으로 대륙, 산맥, 해구를 만든다 */
export function makeRelief(W: World, o: ReliefOptions = {}, report: Report = () => {}): World {
  const { w, h, view } = W, n = w * h, lat = latitudes(W), put = sampler(w, h, view.wrap, lat), q = new Float64Array(3)
  const scale = 1 / Math.max(0.2, Math.min(4, o.scale ?? 1)), peaks = o.mountains ?? 1, rough = o.rough ?? 0.5
  const base = noise3(W.seed, 'continent'), warp = noise3(W.seed, 'warp'), ridge = noise3(W.seed, 'ridge'), belt = noise3(W.seed, 'belt'), fine = noise3(W.seed, 'fine')
  const fresh = W.origin.land === 'none', land = W.land.slice(), shape = new Float32Array(n)
  for (let y = 0; y < h; y++) {
    if (!(y & 31)) report((y / h) * 0.35, 'continents')
    for (let x = 0; x < w; x++) {
      put(x, y, q)
      const a = q[0] * 1.35 * scale, b = q[1] * 1.35 * scale, c = q[2] * 1.35 * scale
      const d = warp(a * 1.7 + 11, b * 1.7, c * 1.7) * 0.45, e = warp(a * 1.7, b * 1.7 + 17, c * 1.7) * 0.45
      let v = fbm(base, a + d, b + e, c + d * 0.5, 7, 0.52)
      // 지도 끝이 잘려 보이지 않게, 이어지지 않은 지도의 가장자리는 바다로 기운다
      if (!view.wrap && fresh) { const m = Math.min(x, w - 1 - x, y, h - 1 - y) / (Math.min(w, h) * 0.12); if (m < 1) v -= (1 - m) ** 2 * 0.8 }
      shape[y * w + x] = v
    }
  }
  if (fresh) {
    // 넓이로 가중한 분위수로 바다 높이를 정한다. 극지방의 늘어난 칸이 몫을 흐리지 않는다
    const share = Math.max(0.02, Math.min(0.98, o.landShare ?? 0.32)), bins = new Float64Array(4096)
    let all = 0
    for (let y = 0; y < h; y++) { const g = view.wrap ? Math.cos((lat[y] * Math.PI) / 180) : 1; for (let x = 0; x < w; x++) { bins[Math.max(0, Math.min(4095, ((shape[y * w + x] + 1.5) / 3) * 4096 | 0))] += g; all += g } }
    let k = 4095, got = 0
    while (k > 0 && got + bins[k] < all * share) got += bins[k--]
    const level = (k / 4096) * 3 - 1.5
    for (let i = 0; i < n; i++) { shape[i] -= level; land[i] = shape[i] > 0 ? LAND.land : LAND.sea }
  }
  report(0.4, 'coast')
  const isLand = (i: number) => land[i] === LAND.land, toSea = distance(w, h, view.wrap, (i) => !isLand(i)), toLand = distance(w, h, view.wrap, isLand), unit = Math.max(w, h) / 2048
  const made = new Int16Array(n)
  for (let y = 0; y < h; y++) {
    if (!(y & 31)) report(0.45 + (y / h) * 0.4, 'mountains')
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      put(x, y, q)
      const a = q[0] * 2.4 * scale, b = q[1] * 2.4 * scale, c = q[2] * 2.4 * scale
      if (isLand(i)) {
        const t = toSea[i] / unit, rise = 1 - Math.exp(-t / 60), where = Math.max(0, fbm(belt, a, b, c, 3) * 2.4 + 0.22)
        let r = 0, amp = 1, f = 2.1, sum = 0
        for (let k = 0; k < 6; k++) { r += (1 - Math.abs(ridge(a * f, b * f, c * f)) * 1.7) ** 2 * amp; sum += amp; amp *= 0.5; f *= 2.05 }
        const hills = fbm(fine, a * 6, b * 6, c * 6, 4)
        const tall = (Math.max(0, r / sum - 0.28) * where) ** 1.15 * 11500 * peaks * Math.min(1, 0.25 + t / 40)
        made[i] = Math.max(1, Math.min(8900, 4 + rise * 260 + t * 0.25 + tall + Math.max(-0.8, hills) * (90 + 420 * rough) * Math.min(1, 0.15 + t / 50) * (0.4 + where)))
      } else {
        const t = toLand[i] / unit, shelf = Math.min(1, t / 14), deep = 1 - Math.exp(-Math.max(0, t - 12) / 38), v = fbm(belt, a * 1.3, b * 1.3, c * 1.3, 4)
        const trench = Math.max(0, 1 - Math.abs(ridge(a * 1.2, b * 1.2, c * 1.2)) * 9) * deep * 4200 * Math.max(0, v + 0.35)
        made[i] = -Math.max(1, Math.min(11000, 4 + shelf * 150 + deep * 3900 + v * deep * 1500 + trench))
      }
    }
  }
  const elevation = W.elevation.slice(), keep = W.origin.elevation === 'imported' || W.origin.elevation === 'edited'
  if (keep && W.real.some((v) => v)) {
    // 실제 자료와 만든 높이가 만나는 곳에 벼랑이 생기지 않게, 가장 가까운 실제 값과의 차이를 멀어질수록 옅게 더한다
    const from = new Int32Array(n).fill(-1), d = distance(w, h, view.wrap, (i) => !!W.real[i], from)
    for (let i = 0; i < n; i++) if (!W.real[i]) { const j = from[i], fix = j >= 0 ? (W.elevation[j] - made[j]) * Math.exp(-d[i] / (24 * unit)) : 0, z = made[i] + fix; elevation[i] = isLand(i) ? Math.max(1, Math.min(8900, z)) : Math.min(-1, Math.max(-11000, z)) }
  } else elevation.set(made)
  report(0.95, 'provinces')
  return withHeights({ ...W, land, elevation, origin: { ...W.origin, land: fresh ? 'generated' : W.origin.land, elevation: keep ? W.origin.elevation : 'generated' } })
}
export const hasHeights = (W: World) => { for (let i = 0; i < W.elevation.length; i += 97) if (W.elevation[i] !== UNKNOWN) return true; return false }
export { random }
