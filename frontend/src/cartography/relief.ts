// 고도 면. 고도 격자(사용자 자료)가 있으면 그것을, 없으면 프로빈스마다 적힌 고도를 이어 어림한 면을 쓴다.
// 고도를 모르는 프로빈스는 비워 두고 음영도 등고선도 그리지 않는다. 그림에만 쓰고 시뮬레이션은 읽지 않는다.
import type { Mesh } from './mesh'

export interface Height { width: number; height: number; /** 미터. 모르는 곳은 NaN */ data: Float32Array; /** 원점을 뺀 지도 좌표 x y 너비 높이 */ box: [number, number, number, number]; source: 'real' | 'generated' | 'province' }
export interface Light { /** 해가 있는 쪽. 북쪽에서 시계 방향 도 */ azimuth: number; /** 해의 높이 도 */ altitude: number; /** 높이 과장 */ exaggerate: number }

/** 프로빈스 번호를 격자에 칠한다 (짝수-홀수 규칙). 빈 곳은 -1 */
export function rasterize(m: Mesh, width: number, height: number): Int32Array {
  const out = new Int32Array(width * height).fill(-1), l = m.levels[m.levels.length - 1], sx = width / m.size[0], sy = height / m.size[1], cross: number[] = []
  for (let i = 0; i < m.count; i++) {
    const s = i * 7, y1 = Math.max(0, Math.ceil(m.sites[s + 1] * sy - 0.5)), y2 = Math.min(height - 1, Math.floor(m.sites[s + 3] * sy - 0.5))
    for (let y = y1; y <= y2; y++) {
      const at = (y + 0.5) / sy
      cross.length = 0
      for (let r = l.ringOf[i]; r < l.ringOf[i + 1]; r++) for (let p = l.ringStart[r], e = l.ringStart[r + 1], q = e - 1; p < e; q = p++) {
        const ay = l.ringPos[p * 2 + 1], by = l.ringPos[q * 2 + 1]
        if (ay > at !== by > at) { const ax = l.ringPos[p * 2], bx = l.ringPos[q * 2]; cross.push(((bx - ax) * (at - ay)) / (by - ay) + ax) }
      }
      cross.sort((a, b) => a - b)
      for (let k = 0; k + 1 < cross.length; k += 2) for (let x = Math.max(0, Math.ceil(cross[k] * sx - 0.5)), e = Math.min(width - 1, Math.floor(cross[k + 1] * sx - 0.5)); x <= e; x++) out[y * width + x] = i
    }
  }
  return out
}
/** 마스크 안에서만 흐린다. 모르는 곳과 바다 밖의 값이 번져 오지 않는다 */
function blur(v: Float32Array, known: Uint8Array, w: number, h: number, r: number) {
  const tmp = new Float32Array(v.length), pass = (src: Float32Array, dst: Float32Array, n: number, m: number, a: number, b: number) => {
    for (let j = 0; j < m; j++) {
      let sum = 0, count = 0
      const base = j * b
      for (let i = -r; i < n; i++) {
        const add = i + r, del = i - r - 1
        if (add < n && known[base + add * a]) { sum += src[base + add * a]; count++ }
        if (del >= 0 && known[base + del * a]) { sum -= src[base + del * a]; count-- }
        if (i >= 0) dst[base + i * a] = known[base + i * a] && count ? sum / count : 0
      }
    }
  }
  for (let k = 0; k < 3; k++) { pass(v, tmp, w, h, 1, w); pass(tmp, v, h, w, w, 1) }
}
/** 프로빈스 고도 → 이어진 면. 아는 곳이 셋보다 적으면 null */
export function fromProvinces(m: Mesh, elevation: Float32Array, longest = 1024): Height | null {
  let some = 0
  for (const v of elevation) if (v === v) some++
  if (some < 3) return null
  const k = longest / Math.max(m.size[0], m.size[1]), width = Math.max(16, Math.round(m.size[0] * k)), height = Math.max(16, Math.round(m.size[1] * k)), id = rasterize(m, width, height), data = new Float32Array(id.length), known = new Uint8Array(id.length)
  for (let i = 0; i < id.length; i++) if (id[i] >= 0 && elevation[id[i]] === elevation[id[i]]) { data[i] = elevation[id[i]]; known[i] = 1 }
  blur(data, known, width, height, Math.max(1, Math.round((m.step * width) / m.size[0] / 4)))
  for (let i = 0; i < data.length; i++) if (!known[i]) data[i] = NaN
  return { width, height, data, box: [0, 0, m.size[0], m.size[1]], source: 'province' }
}
/** 지도 좌표의 높이. 모르면 NaN */
export function heightAt(h: Height, x: number, y: number) {
  const u = ((x - h.box[0]) / h.box[2]) * h.width - 0.5, v = ((y - h.box[1]) / h.box[3]) * h.height - 0.5, i = Math.floor(u), j = Math.floor(v)
  if (i < -1 || j < -1 || i >= h.width || j >= h.height) return NaN
  const at = (a: number, b: number) => h.data[Math.max(0, Math.min(h.height - 1, b)) * h.width + Math.max(0, Math.min(h.width - 1, a))], s = u - i, t = v - j
  const w = [[at(i, j), (1 - s) * (1 - t)], [at(i + 1, j), s * (1 - t)], [at(i, j + 1), (1 - s) * t], [at(i + 1, j + 1), s * t]].filter(([z]) => z === z), all = w.reduce((n, a) => n + a[1], 0)
  return all > 0 ? w.reduce((n, [z, a]) => n + z * a, 0) / all : NaN
}
/** 세로 과장의 바탕: 지도 폭의 얼마를 5,000m로 볼 것인가. 지도마다 축척을 알 수 없어 정한 표시용 값이다 */
export const RISE = 0.02
/** 격자 칸마다 기울기 (지도 단위 / 지도 단위). 바다 쪽은 평평하다고 본다 */
export function slopes(h: Height, span: number, exaggerate: number): Float32Array {
  const out = new Float32Array(h.data.length * 2), k = (exaggerate * RISE * span) / 5000, dx = h.box[2] / h.width, dy = h.box[3] / h.height
  for (let y = 0; y < h.height; y++) for (let x = 0; x < h.width; x++) {
    const i = y * h.width + x, z = h.data[i]
    if (z !== z) continue
    const l = x ? h.data[i - 1] : z, r = x + 1 < h.width ? h.data[i + 1] : z, t = y ? h.data[i - h.width] : z, b = y + 1 < h.height ? h.data[i + h.width] : z
    const a = l === l ? l : z, c = r === r ? r : z, d = t === t ? t : z, e = b === b ? b : z
    out[i * 2] = ((c - a) * k) / (2 * dx); out[i * 2 + 1] = ((e - d) * k) / (2 * dy)
  }
  return out
}
/** 해 쪽을 가리키는 벡터 (x 오른쪽, y 아래, z 위) */
export const sun = (l: Light): [number, number, number] => { const a = (l.azimuth * Math.PI) / 180, e = (l.altitude * Math.PI) / 180; return [Math.sin(a) * Math.cos(e), -Math.cos(a) * Math.cos(e), Math.sin(e)] }
/** 음영 그림: 평평한 곳은 투명, 그늘은 검게, 볕은 희게 */
export function shade(h: Height, span: number, light: Light): Uint8ClampedArray {
  const out = new Uint8ClampedArray(h.data.length * 4), g = slopes(h, span, light.exaggerate), s = sun(light), flat = s[2]
  for (let i = 0; i < h.data.length; i++) {
    if (h.data[i] !== h.data[i]) continue
    const x = -g[i * 2], y = -g[i * 2 + 1], d = (x * s[0] + y * s[1] + s[2]) / Math.sqrt(x * x + y * y + 1) - flat
    const v = d > 0 ? 255 : 0
    out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = v
    out[i * 4 + 3] = Math.min(1, Math.abs(d) * (d > 0 ? 0.9 : 1.3)) * 255
  }
  return out
}
/** 고도마다 이어진 색. 모르는 곳은 투명하다 */
export function tint(h: Height, stops: [number, number, number, number][]): Uint8ClampedArray {
  const out = new Uint8ClampedArray(h.data.length * 4)
  for (let i = 0; i < h.data.length; i++) {
    const z = h.data[i]
    if (z !== z) continue
    let k = 0
    while (k < stops.length - 1 && z > stops[k + 1][0]) k++
    const a = stops[k], b = stops[Math.min(k + 1, stops.length - 1)], t = b[0] > a[0] ? Math.max(0, Math.min(1, (z - a[0]) / (b[0] - a[0]))) : 0
    for (let c = 0; c < 3; c++) out[i * 4 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * t
    out[i * 4 + 3] = 255
  }
  return out
}
/** 등고선. 높이마다 [x1, y1, x2, y2, …] (지도 단위) */
export function contours(h: Height, interval: number): { level: number; lines: Float32Array }[] {
  let low = Infinity, high = -Infinity
  for (const v of h.data) if (v === v) { if (v < low) low = v; if (v > high) high = v }
  if (!(high > low) || !(interval > 0)) return []
  const first = Math.ceil(low / interval), last = Math.min(first + 400, Math.floor(high / interval)), out: number[][] = Array.from({ length: Math.max(0, last - first + 1) }, () => []), sx = h.box[2] / h.width, sy = h.box[3] / h.height, W = h.width
  for (let y = 0; y + 1 < h.height; y++) for (let x = 0; x + 1 < W; x++) {
    const i = y * W + x, a = h.data[i], b = h.data[i + 1], c = h.data[i + W + 1], d = h.data[i + W]
    if (a !== a || b !== b || c !== c || d !== d) continue
    const top = Math.max(a, b, c, d)
    for (let k = Math.max(first, Math.ceil(Math.min(a, b, c, d) / interval)); k <= last && k * interval <= top; k++) {
      // 정확히 같은 높이에서 선이 끊기지 않게 아주 조금 올려 본다
      const z = k * interval + 1e-4, p: number[] = [], cut = (u: number, v: number, x1: number, y1: number, x2: number, y2: number) => { if (u > z !== v > z) { const t = (z - u) / (v - u); p.push(h.box[0] + (x + 0.5 + x1 + (x2 - x1) * t) * sx, h.box[1] + (y + 0.5 + y1 + (y2 - y1) * t) * sy) } }
      cut(a, b, 0, 0, 1, 0); cut(b, c, 1, 0, 1, 1); cut(c, d, 1, 1, 0, 1); cut(d, a, 0, 1, 0, 0)
      if (p.length >= 4) out[k - first].push(...p.slice(0, 4))
      if (p.length === 8) out[k - first].push(...p.slice(4))
    }
  }
  return out.map((l, k) => ({ level: (first + k) * interval, lines: new Float32Array(l) })).filter((l) => l.lines.length)
}
/** 해마다 같은 모양의 지도에서 읽기 쉬운 등고선 간격: 전체 높낮이를 열둘쯤으로 나눈다 */
export function niceInterval(h: Height): number {
  let low = Infinity, high = -Infinity
  for (const v of h.data) if (v === v) { if (v < low) low = v; if (v > high) high = v }
  const raw = (high - low) / 12, list = [10, 20, 50, 100, 200, 250, 500, 1000]
  return list.find((v) => v >= raw) ?? 1000
}
