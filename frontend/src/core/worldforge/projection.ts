// 좌표계와 투영법. 식은 Snyder (1987) Map Projections: A Working Manual의 타원체 식을 따른다.
import { fail, type View } from './types'
export type P = [number, number]
const R = Math.PI / 180
export interface Crs {
  /** 화면과 기록에 보이는 이름 */
  name: string
  kind: 'geographic' | 'projected' | 'plane'
  /** 원본 좌표 → 경도 · 위도(도) */
  inverse(x: number, y: number): P
  forward(lon: number, lat: number): P
}
interface Ell { a: number; f: number }
const WGS: Ell = { a: 6378137, f: 1 / 298.257223563 }
const ident = (x: number, y: number): P => [x, y]
export const PLANE: Crs = { name: '', kind: 'plane', inverse: ident, forward: ident }
export const LONLAT: Crs = { name: 'EPSG:4326', kind: 'geographic', inverse: ident, forward: ident }
export const webMercator = (name = 'EPSG:3857'): Crs => ({
  name, kind: 'projected',
  inverse: (x, y) => [x / WGS.a / R, (2 * Math.atan(Math.exp(y / WGS.a)) - Math.PI / 2) / R],
  forward: (l, p) => [WGS.a * l * R, WGS.a * Math.log(Math.tan(Math.PI / 4 + (Math.max(-89.9, Math.min(89.9, p)) * R) / 2))],
})
interface Par { lon0: number; lat0?: number; lat1?: number; lat2?: number; k?: number; x0?: number; y0?: number; unit?: number; ell?: Ell }
export function transverseMercator(name: string, p: Par): Crs {
  const { a, f } = p.ell ?? WGS, e2 = f * (2 - f), e4 = e2 * e2, e6 = e4 * e2, ep = e2 / (1 - e2), k = p.k ?? 1, u = p.unit ?? 1, x0 = p.x0 ?? 0, y0 = p.y0 ?? 0
  const M = (q: number) => a * ((1 - e2 / 4 - (3 * e4) / 64 - (5 * e6) / 256) * q - ((3 * e2) / 8 + (3 * e4) / 32 + (45 * e6) / 1024) * Math.sin(2 * q) + ((15 * e4) / 256 + (45 * e6) / 1024) * Math.sin(4 * q) - ((35 * e6) / 3072) * Math.sin(6 * q))
  const M0 = M((p.lat0 ?? 0) * R), e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2))
  return {
    name, kind: 'projected',
    forward(l, q) {
      const s = Math.sin(q * R), c = Math.cos(q * R), T = (s / c) ** 2, C = ep * c * c, A = (l - p.lon0) * R * c, N = a / Math.sqrt(1 - e2 * s * s)
      return [(k * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * ep) * A ** 5) / 120) + x0) / u,
        (k * (M(q * R) - M0 + N * (s / c) * (A * A / 2 + ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24 + ((61 - 58 * T + T * T + 600 * C - 330 * ep) * A ** 6) / 720)) + y0) / u]
    },
    inverse(x, y) {
      const m = M0 + (y * u - y0) / k, mu = m / (a * (1 - e2 / 4 - (3 * e4) / 64 - (5 * e6) / 256))
      const q = mu + ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) + ((21 * e1 ** 2) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) + ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) + ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu)
      const s = Math.sin(q), c = Math.cos(q), t = s / c, C = ep * c * c, T = t * t, w = 1 - e2 * s * s, N = a / Math.sqrt(w), r = (a * (1 - e2)) / w ** 1.5, D = (x * u - x0) / (N * k)
      return [p.lon0 + (D - ((1 + 2 * T + C) * D ** 3) / 6 + ((5 - 2 * C + 28 * T - 3 * C * C + 8 * ep + 24 * T * T) * D ** 5) / 120) / c / R,
        (q - ((N * t) / r) * (D * D / 2 - ((5 + 3 * T + 10 * C - 4 * C * C - 9 * ep) * D ** 4) / 24 + ((61 + 90 * T + 298 * C + 45 * T * T - 252 * ep - 3 * C * C) * D ** 6) / 720)) / R]
    },
  }
}
export function conic(name: string, equalArea: boolean, p: Par): Crs {
  const { a, f } = p.ell ?? WGS, e2 = f * (2 - f), e = Math.sqrt(e2), u = p.unit ?? 1, x0 = p.x0 ?? 0, y0 = p.y0 ?? 0, lat1 = (p.lat1 ?? p.lat0 ?? 0) * R, lat2 = (p.lat2 ?? p.lat1 ?? p.lat0 ?? 0) * R, lat0 = (p.lat0 ?? 0) * R
  const m = (q: number) => Math.cos(q) / Math.sqrt(1 - e2 * Math.sin(q) ** 2)
  const t = (q: number) => Math.tan(Math.PI / 4 - q / 2) / ((1 - e * Math.sin(q)) / (1 + e * Math.sin(q))) ** (e / 2)
  const Q = (q: number) => { const s = Math.sin(q); return e ? (1 - e2) * (s / (1 - e2 * s * s) - Math.log((1 - e * s) / (1 + e * s)) / (2 * e)) : 2 * s }
  const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180
  let n: number, rho: (q: number) => number, back: (r: number) => number
  if (equalArea) {
    n = Math.abs(lat1 - lat2) < 1e-10 ? Math.sin(lat1) : (m(lat1) ** 2 - m(lat2) ** 2) / (Q(lat2) - Q(lat1))
    const C = m(lat1) ** 2 + n * Q(lat1)
    rho = (q) => (a * Math.sqrt(Math.max(0, C - n * Q(q)))) / n
    back = (r) => { const q = (C - ((r * n) / a) ** 2) / n; let v = Math.asin(Math.max(-1, Math.min(1, q / 2))); for (let i = 0; i < 12; i++) { const s = Math.sin(v), w = 1 - e2 * s * s, c = Math.cos(v); if (Math.abs(c) < 1e-12) break; v += (w * w / (2 * c)) * (q / (1 - e2) - s / w + Math.log((1 - e * s) / (1 + e * s)) / (2 * e)) } return v }
  } else {
    n = Math.abs(lat1 - lat2) < 1e-10 ? Math.sin(lat1) : (Math.log(m(lat1)) - Math.log(m(lat2))) / (Math.log(t(lat1)) - Math.log(t(lat2)))
    const F = (m(lat1) / (n * t(lat1) ** n)) * (p.k ?? 1)
    rho = (q) => a * F * t(q) ** n
    back = (r) => { const z = (Math.abs(r) / (a * F)) ** (1 / n); let v = Math.PI / 2 - 2 * Math.atan(z); for (let i = 0; i < 12; i++) v = Math.PI / 2 - 2 * Math.atan(z * ((1 - e * Math.sin(v)) / (1 + e * Math.sin(v))) ** (e / 2)); return v }
  }
  const r0 = rho(lat0)
  return {
    name, kind: 'projected',
    forward(l, q) { const r = rho(q * R), th = n * wrap(l - p.lon0) * R; return [(r * Math.sin(th) + x0) / u, (r0 - r * Math.cos(th) + y0) / u] },
    inverse(x, y) { const X = x * u - x0, Y = r0 - (y * u - y0), s = Math.sign(n) || 1; return [p.lon0 + Math.atan2(s * X, s * Y) / n / R, back(s * Math.hypot(X, Y)) / R] },
  }
}
const ellMercator = (name: string, p: Par): Crs => {
  const { a, f } = p.ell ?? WGS, e = Math.sqrt(f * (2 - f)), m = (q: number) => Math.cos(q) / Math.sqrt(1 - (e * Math.sin(q)) ** 2), k = p.k ?? (p.lat1 != null ? m(p.lat1 * R) : 1), x0 = p.x0 ?? 0, y0 = p.y0 ?? 0, u = p.unit ?? 1
  return {
    name, kind: 'projected',
    forward: (l, q) => { const s = Math.sin(Math.max(-89.9, Math.min(89.9, q)) * R); return [(a * k * (l - p.lon0) * R + x0) / u, (a * k * (Math.atanh(s) - e * Math.atanh(e * s)) + y0) / u] },
    inverse: (x, y) => { const t = Math.exp(-(y * u - y0) / (a * k)); let v = Math.PI / 2 - 2 * Math.atan(t); for (let i = 0; i < 12; i++) v = Math.PI / 2 - 2 * Math.atan(t * ((1 - e * Math.sin(v)) / (1 + e * Math.sin(v))) ** (e / 2)); return [p.lon0 + (x * u - x0) / (a * k) / R, v / R] },
  }
}
const GRS: Ell = { a: 6378137, f: 1 / 298.257222101 }
/** 자주 쓰는 EPSG 번호만. 모르는 번호는 null이고 좌표를 바꾸지 않는다. 기준계 사이의 몇백 m 차이는 무시한다 */
export function fromEpsg(code: number): Crs | null {
  const name = 'EPSG:' + code
  if ([4326, 4258, 4269, 4737, 4979, 4019, 4612, 6668].includes(code)) return { ...LONLAT, name }
  if ([3857, 900913, 3785, 102100].includes(code)) return webMercator(name)
  if (code === 3395) return ellMercator(name, { lon0: 0 })
  if ((code > 32600 && code <= 32660) || (code > 32700 && code <= 32760)) { const z = code % 100; return transverseMercator(name, { lon0: z * 6 - 183, k: 0.9996, x0: 5e5, y0: code > 32700 ? 1e7 : 0 }) }
  if (code > 25828 && code < 25838) return transverseMercator(name, { lon0: (code % 100) * 6 - 183, k: 0.9996, x0: 5e5, ell: GRS })
  if (code > 26900 && code <= 26923) return transverseMercator(name, { lon0: (code % 100) * 6 - 183, k: 0.9996, x0: 5e5, ell: GRS })
  if (code >= 5185 && code <= 5188) return transverseMercator(name, { lon0: 125 + (code - 5185) * 2, lat0: 38, x0: 2e5, y0: 6e5, ell: GRS })
  if (code >= 5180 && code <= 5184) return transverseMercator(name, { lon0: [125, 127, 127, 129, 131][code - 5180], lat0: 38, x0: 2e5, y0: code === 5182 ? 5.5e5 : 5e5, ell: GRS })
  if (code === 5179) return transverseMercator(name, { lon0: 127.5, lat0: 38, k: 0.9996, x0: 1e6, y0: 2e6, ell: GRS })
  if (code === 2154) return conic(name, false, { lon0: 3, lat0: 46.5, lat1: 49, lat2: 44, x0: 7e5, y0: 6.6e6, ell: GRS })
  if (code === 5070) return conic(name, true, { lon0: -96, lat0: 23, lat1: 29.5, lat2: 45.5, ell: GRS })
  if (code === 3034) return conic(name, false, { lon0: 10, lat0: 52, lat1: 35, lat2: 65, x0: 4e6, y0: 2.8e6, ell: GRS })
  return null
}
/** .prj의 WKT1. 모르는 투영법이면 null */
export function fromWkt(text: string): Crs | null {
  const wkt = text.trim(), title = /^\s*(?:PROJCS|GEOGCS|PROJCRS|GEOGCRS)\s*\[\s*"([^"]*)"/i.exec(wkt)?.[1] ?? ''
  const ids = [...wkt.matchAll(/(?:AUTHORITY\s*\[\s*"EPSG"\s*,\s*"?(\d+)"?\s*\]|ID\s*\[\s*"EPSG"\s*,\s*(\d+)\s*\])\s*\]\s*$/gi)], code = ids.length ? Number(ids[0][1] ?? ids[0][2]) : 0
  if (code) { const c = fromEpsg(code); if (c) return c }
  const num = (...names: string[]) => { for (const n of names) { const m = new RegExp('PARAMETER\\s*\\[\\s*"' + n + '"\\s*,\\s*([-+\\d.eE]+)', 'i').exec(wkt); if (m) return Number(m[1]) } return undefined }
  const s = /SPHEROID\s*\[\s*"[^"]*"\s*,\s*([\d.eE+]+)\s*,\s*([\d.eE+]+)/i.exec(wkt), ell: Ell | undefined = s ? { a: Number(s[1]), f: Number(s[2]) ? 1 / Number(s[2]) : 0 } : undefined
  const prime = Number(/PRIMEM\s*\[\s*"[^"]*"\s*,\s*([-+\d.eE]+)/i.exec(wkt)?.[1] ?? 0)
  if (/^(GEOGCS|GEOGCRS)/i.test(wkt)) return prime ? { name: title, kind: 'geographic', inverse: (x, y) => [x + prime, y], forward: (x, y) => [x - prime, y] } : { ...LONLAT, name: title || LONLAT.name }
  const how = (/PROJECTION\s*\[\s*"([^"]+)"/i.exec(wkt)?.[1] ?? '').toLowerCase().replace(/[\s_-]/g, ''), unit = Number([...wkt.matchAll(/UNIT\s*\[\s*"[^"]*"\s*,\s*([\d.eE+-]+)/gi)].at(-1)?.[1] ?? 1)
  const p: Par = { lon0: (num('central_meridian', 'longitude_of_center', 'longitude_of_origin') ?? 0) + prime, lat0: num('latitude_of_origin', 'latitude_of_center', 'central_parallel'), lat1: num('standard_parallel_1'), lat2: num('standard_parallel_2'), k: num('scale_factor'), x0: num('false_easting') ?? 0, y0: num('false_northing') ?? 0, ell }
  // ESRI는 원점 이동값을 지도 단위로, WKT1은 미터가 아닐 때도 같은 단위로 적는다
  p.unit = unit; p.x0! *= unit; p.y0! *= unit
  if (how === 'transversemercator' || how === 'gausskruger') return transverseMercator(title, p)
  if (how.startsWith('lambertconformalconic')) return conic(title, false, p)
  if (how.startsWith('albers')) return conic(title, true, p)
  if (how === 'mercatorauxiliarysphere' || how === 'popularvisualisationpseudomercator') return webMercator(title)
  if (how.startsWith('mercator')) return /3857|pseudo-?mercator|web_mercator/i.test(title) ? webMercator(title) : ellMercator(title, p)
  if (how === 'equirectangular' || how === 'platecarree' || how === 'equidistantcylindrical') { const a = (ell ?? WGS).a * R, c = Math.cos((p.lat1 ?? 0) * R); return { name: title, kind: 'projected', inverse: (x, y) => [p.lon0 + (x * unit - p.x0!) / a / c, (y * unit - p.y0!) / a], forward: (l, q) => [((l - p.lon0) * a * c + p.x0!) / unit, (q * a + p.y0!) / unit] } }
  return null
}

// ----- 화면 투영 -----
const A1 = 1.340264, A2 = -0.081106, A3 = 0.000893, A4 = 0.003796, RT = Math.sqrt(3) / 2
/** 경도 · 위도 → 0…1 사각형 안의 점 (y는 아래로) */
export function screen(v: View): { to(lon: number, lat: number): P; from(x: number, y: number): P | null; aspect: number } {
  const dx = v.east - v.west
  if (v.projection === 'mercator') {
    const m = (d: number) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-85.0511, Math.min(85.0511, d)) * R) / 2)), top = m(v.north), low = m(v.south)
    return { to: (l, p) => [(l - v.west) / dx, (top - m(p)) / (top - low)], from: (x, y) => [v.west + x * dx, (2 * Math.atan(Math.exp(top + (low - top) * y)) - Math.PI / 2) / R], aspect: (dx * R) / (top - low) }
  }
  if (v.projection === 'equal-earth') {
    // Šavrič, Patterson & Jenny (2019)
    const mid = (v.west + v.east) / 2
    const raw = (l: number, p: number): P => { const t = Math.asin(RT * Math.sin(p * R)), q = t * t, s = q * q * q; return [((l - mid) * R * Math.cos(t)) / (RT * (A1 + 3 * A2 * q + s * (7 * A3 + 9 * A4 * q))), t * (A1 + A2 * q + s * (A3 + A4 * q))] }
    const wide = v.south * v.north <= 0 ? 0 : Math.abs(v.south) < Math.abs(v.north) ? v.south : v.north, X = raw(v.east, wide)[0], top = raw(0, v.north)[1], low = raw(0, v.south)[1]
    return {
      to: (l, p) => { const [x, y] = raw(l, p); return [(x / X + 1) / 2, (top - y) / (top - low)] },
      from: (x, y) => {
        const Y = top + (low - top) * y; let t = Y / A1
        for (let i = 0; i < 12; i++) { const q = t * t, s = q * q * q, d = (t * (A1 + A2 * q + s * (A3 + A4 * q)) - Y) / (A1 + 3 * A2 * q + s * (7 * A3 + 9 * A4 * q)); t -= d; if (Math.abs(d) < 1e-9) break }
        const q = t * t, s = q * q * q, a = Math.sin(t) / RT
        if (Math.abs(a) > 1) return null
        const l = mid + ((x * 2 - 1) * X * RT * (A1 + 3 * A2 * q + s * (7 * A3 + 9 * A4 * q))) / Math.cos(t) / R
        return l < v.west - 1e-6 || l > v.east + 1e-6 ? null : [l, Math.asin(a) / R]
      },
      aspect: (2 * X) / (top - low),
    }
  }
  return { to: (l, p) => [(l - v.west) / dx, (v.north - p) / (v.north - v.south)], from: (x, y) => [v.west + x * dx, v.north + (v.south - v.north) * y], aspect: dx / (v.north - v.south) }
}

// ----- 경도 180도 -----
/** 이어진 두 점의 경도 차이가 180도를 넘지 않게 펼친다 */
function unwrap(r: P[]): P[] {
  const out: P[] = [[...r[0]]]
  for (let i = 1; i < r.length; i++) { let x = r[i][0]; const last = out[i - 1][0]; while (x - last > 180) x -= 360; while (x - last < -180) x += 360; out.push([x, r[i][1]]) }
  return out
}
function halfplane(r: P[], x: number, keepRight: boolean): P[] {
  const out: P[] = [], inside = (p: P) => (keepRight ? p[0] >= x : p[0] <= x)
  r.forEach((p, i) => { const q = r[(i + 1) % r.length]; if (inside(p)) out.push(p); if (inside(p) !== inside(q)) out.push([x, p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0])]) })
  return out
}
/**
 * 닫힌 고리 하나를 지도의 왼쪽 끝(west)에서 자른다. 날짜 변경선을 넘는 땅은 양쪽 끝의 조각이 되고,
 * 극을 둘러싼 고리는 극을 따라 닫는다.
 */
export function cutRing(ring: P[], west: number): P[][] {
  let r = unwrap(ring)
  const a = r[0], b = r[r.length - 1], turn = Math.round((b[0] - a[0]) / 360)
  if (turn === 0) { if (a[0] === b[0] && a[1] === b[1]) r = r.slice(0, -1) } else {
    const pole = r.reduce((s, p) => s + p[1], 0) >= 0 ? 90 : -90
    r = [...r, [b[0], pole], [a[0], pole]]
  }
  if (r.length < 3) return []
  let low = Infinity, high = -Infinity
  for (const p of r) { low = Math.min(low, p[0]); high = Math.max(high, p[0]) }
  if (low >= west && high <= west + 360) return [r]
  const out: P[][] = []
  for (let k = Math.floor((low - west) / 360); west + k * 360 < high; k++) {
    const l = west + k * 360, part = halfplane(halfplane(r, l, true), l + 360, false).map(([x, y]): P => [x - k * 360, y])
    if (part.length > 2 && Math.abs(part.reduce((s, p, i) => { const q = part[(i + 1) % part.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0)) > 1e-12) out.push(part)
  }
  return out
}
export const checkView = (v: View) => { if (!(v.east > v.west && v.north > v.south) || v.east - v.west > 360.001 || (v.projection !== 'plane' && (v.north > 90.001 || v.south < -90.001))) fail('badView'); return v }
