// 시험용 합성 파일. 실제 지리 자료는 쓰지 않는다
import { crc32, deflateSync, deflateRawSync } from 'node:zlib'

const join = (...p: Uint8Array[]) => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let a = 0; for (const x of p) { o.set(x, a); a += x.length } return o }
const utf = (s: string) => new TextEncoder().encode(s)
const chunk = (type: string, data: Uint8Array) => { const o = new Uint8Array(12 + data.length), v = new DataView(o.buffer); v.setUint32(0, data.length); o.set(utf(type), 4); o.set(data, 8); v.setUint32(8 + data.length, crc32(o.subarray(4, 8 + data.length))); return o }
/** type: 0 회색 · 2 RGB · 6 RGBA */
export function png(w: number, h: number, type: 0 | 2 | 6, depth: 8 | 16, at: (x: number, y: number) => number[]) {
  const n = { 0: 1, 2: 3, 6: 4 }[type], b = depth / 8, line = w * n * b + 1, raw = new Uint8Array(line * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) at(x, y).forEach((v, k) => { const o = y * line + 1 + (x * n + k) * b; if (b === 2) { raw[o] = v >> 8; raw[o + 1] = v & 255 } else raw[o] = v })
    // 줄마다 다른 필터를 써서 다섯 가지를 모두 지난다
    const f = y % 5, bpp = n * b
    if (f) { const src = raw.slice(y * line, (y + 1) * line), up = y ? plain[y - 1] : new Uint8Array(line); plain[y] = src.slice(); for (let i = 1; i < line; i++) { const a = i > bpp ? src[i - bpp] : 0, u = up[i], c = i > bpp ? up[i - bpp] : 0, p = a + u - c, pa = Math.abs(p - a), pb = Math.abs(p - u), pc = Math.abs(p - c); raw[y * line + i] = src[i] - [0, a, u, (a + u) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? u : c][f] } } else plain[y] = raw.slice(y * line, (y + 1) * line)
    raw[y * line] = f
  }
  const head = new Uint8Array(13), v = new DataView(head.buffer); v.setUint32(0, w); v.setUint32(4, h); head[8] = depth; head[9] = type
  plain.length = 0
  return join(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', new Uint8Array()))
}
const plain: Uint8Array[] = []
export function bmp(w: number, h: number, at: (x: number, y: number) => number[]) {
  const line = Math.ceil((w * 3) / 4) * 4, o = new Uint8Array(54 + line * h), v = new DataView(o.buffer)
  o[0] = 0x42; o[1] = 0x4d; v.setUint32(2, o.length, true); v.setUint32(10, 54, true); v.setUint32(14, 40, true); v.setInt32(18, w, true); v.setInt32(22, h, true); v.setUint16(26, 1, true); v.setUint16(28, 24, true)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = at(x, y), p = 54 + (h - 1 - y) * line + x * 3; o[p] = b; o[p + 1] = g; o[p + 2] = r }
  return o
}
/** 16비트 정수 또는 32비트 실수 GeoTIFF. epsg가 4326이면 경위도 */
export function geotiff(w: number, h: number, at: (x: number, y: number) => number, o: { west: number; north: number; dx: number; dy: number; epsg?: number; nodata?: number; float?: boolean; deflate?: boolean; predictor?: boolean }) {
  const bytes = o.float ? 4 : 2, body = new Uint8Array(w * h * bytes), d = new DataView(body.buffer)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = at(x, y) - (o.predictor && !o.float && x ? at(x - 1, y) : 0), p = (y * w + x) * bytes; if (o.float) d.setFloat32(p, v, true); else d.setInt16(p, v, true) }
  const strip = o.deflate ? new Uint8Array(deflateSync(body)) : body, tags: [number, number, number[] | string][] = [
    [256, 3, [w]], [257, 3, [h]], [258, 3, [bytes * 8]], [259, 3, [o.deflate ? 8 : 1]], [262, 3, [1]], [273, 4, [0]], [277, 3, [1]], [278, 3, [h]], [279, 4, [strip.length]], ...(o.predictor ? [[317, 3, [2]] as [number, number, number[]]] : []), [339, 3, [o.float ? 3 : 2]],
    [33550, 12, [o.dx, o.dy, 0]], [33922, 12, [0, 0, 0, o.west, o.north, 0]], ...(o.epsg ? [[34735, 3, [1, 1, 0, 3, 1024, 0, 1, o.epsg === 4326 ? 2 : 1, 1025, 0, 1, 1, o.epsg === 4326 ? 2048 : 3072, 0, 1, o.epsg]] as [number, number, number[]]] : []), ...(o.nodata !== undefined ? [[42113, 2, String(o.nodata) + '\0'] as [number, number, string]] : []),
  ]
  const size: Record<number, number> = { 2: 1, 3: 2, 4: 4, 12: 8 }, dir = 8, after = dir + 2 + tags.length * 12 + 4
  let extra = after
  const big = tags.map(([, t, v]) => { const n = v.length * size[t]; if (n <= 4) return 0; const p = extra; extra += n + (n & 1); return p }), out = new Uint8Array(extra + strip.length), v = new DataView(out.buffer)
  out.set([0x49, 0x49, 42, 0, 8, 0, 0, 0]); v.setUint16(dir, tags.length, true)
  tags.forEach(([tag, type, val], i) => {
    const p = dir + 2 + i * 12, where = big[i] || p + 8
    v.setUint16(p, tag, true); v.setUint16(p + 2, type, true); v.setUint32(p + 4, val.length, true)
    if (big[i]) v.setUint32(p + 8, big[i], true)
    if (typeof val === 'string') out.set(utf(val), where); else (tag === 273 ? [extra] : val).forEach((x, k) => { const q = where + k * size[type]; if (type === 3) v.setUint16(q, x, true); else if (type === 4) v.setUint32(q, x, true); else v.setFloat64(q, x, true) })
  })
  out.set(strip, extra)
  return out
}
/** 다각형 SHP와 DBF(UTF-8) */
export function shapefile(list: { rings: [number, number][][]; props: Record<string, string | number> }[]) {
  const recs = list.map(({ rings }, i) => { const n = rings.reduce((s, r) => s + r.length, 0), b = new Uint8Array(8 + 44 + 4 * rings.length + 16 * n), v = new DataView(b.buffer), all = rings.flat(); v.setInt32(0, i + 1); v.setInt32(4, (b.length - 8) / 2); v.setInt32(8, 5, true); [Math.min(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1]))].forEach((x, k) => v.setFloat64(12 + k * 8, x, true)); v.setInt32(44, rings.length, true); v.setInt32(48, n, true); let at = 0; rings.forEach((r, k) => { v.setInt32(52 + k * 4, at, true); at += r.length }); all.forEach((p, k) => { v.setFloat64(52 + rings.length * 4 + k * 16, p[0], true); v.setFloat64(60 + rings.length * 4 + k * 16, p[1], true) }); return b })
  const head = new Uint8Array(100), hv = new DataView(head.buffer); hv.setInt32(0, 9994); hv.setInt32(24, (100 + recs.reduce((n, r) => n + r.length, 0)) / 2); hv.setInt32(28, 1000, true); hv.setInt32(32, 5, true)
  const cols = Object.keys(list[0].props), W = 24, dh = new Uint8Array(32 + cols.length * 32 + 1), dv = new DataView(dh.buffer); dh[0] = 3; dv.setUint32(4, list.length, true); dv.setUint16(8, dh.length, true); dv.setUint16(10, 1 + cols.length * W, true)
  cols.forEach((c, i) => { dh.set(utf(c).slice(0, 10), 32 + i * 32); dh[32 + i * 32 + 11] = typeof list[0].props[c] === 'number' ? 78 : 67; dh[32 + i * 32 + 16] = W }); dh[dh.length - 1] = 13
  const rows = list.map((r) => { const b = new Uint8Array(1 + cols.length * W).fill(32); cols.forEach((c, i) => b.set(utf(String(r.props[c])).slice(0, W), 1 + i * W)); return b })
  return { shp: join(head, ...recs), dbf: join(dh, ...rows, new Uint8Array([26])) }
}
export function zip(files: Record<string, Uint8Array>) {
  const parts: Uint8Array[] = [], dir: Uint8Array[] = []
  let at = 0
  for (const [name, data] of Object.entries(files)) {
    const n = utf(name), z = new Uint8Array(deflateRawSync(data)), l = new Uint8Array(30 + n.length), v = new DataView(l.buffer), c = new Uint8Array(46 + n.length), d = new DataView(c.buffer)
    v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(8, 8, true); v.setUint32(14, crc32(data), true); v.setUint32(18, z.length, true); v.setUint32(22, data.length, true); v.setUint16(26, n.length, true); l.set(n, 30)
    d.setUint32(0, 0x02014b50, true); d.setUint16(6, 20, true); d.setUint16(10, 8, true); d.setUint32(16, crc32(data), true); d.setUint32(20, z.length, true); d.setUint32(24, data.length, true); d.setUint16(28, n.length, true); d.setUint32(42, at, true); c.set(n, 46)
    parts.push(l, z); dir.push(c); at += l.length + z.length
  }
  const end = new Uint8Array(22), v = new DataView(end.buffer), size = dir.reduce((n, x) => n + x.length, 0); v.setUint32(0, 0x06054b50, true); v.setUint16(8, dir.length, true); v.setUint16(10, dir.length, true); v.setUint32(12, size, true); v.setUint32(16, at, true)
  return join(...parts, ...dir, end)
}
