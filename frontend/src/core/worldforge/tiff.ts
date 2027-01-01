// GeoTIFF와 높이 그림. 한 덩어리씩 읽어 작업 해상도로 평균을 낸다 — 원본 전체를 메모리에 올리지 않는다
import { inflateAll, type Source } from './bytes'
import { pngHead, readPicture, readPng, isPng } from './images'
import { fromEpsg, fromWkt, LONLAT, type Crs, type P } from './projection'
import { fail, type Report } from './types'

/** 줄인 높이 자료. 모르는 칸은 NaN */
export interface Heights {
  w: number; h: number; data: Float32Array
  min: number; max: number
  /** 원본의 크기와 한 칸이 가진 값의 가짓수 */
  from: [number, number]; bits: number; lossy: boolean
  /** 원본 화소 → 좌표. 위치를 모르면 null */
  geo: { toMap(px: number, py: number): P; toPixel(x: number, y: number): P; crs: Crs | null; epsg: number } | null
}
const SAMPLES = 4_000_000
function shrink(w: number, h: number) {
  const k = Math.max(1, Math.ceil(Math.sqrt((w * h) / SAMPLES))), W = Math.ceil(w / k), H = Math.ceil(h / k)
  const sum = new Float64Array(W * H), n = new Uint32Array(W * H)
  return {
    add(x: number, y: number, v: number) { const i = ((y / k) | 0) * W + ((x / k) | 0); sum[i] += v; n[i]++ },
    done() {
      const data = new Float32Array(W * H)
      let min = Infinity, max = -Infinity
      for (let i = 0; i < data.length; i++) { const v = n[i] ? sum[i] / n[i] : NaN; data[i] = v; if (v < min) min = v; if (v > max) max = v }
      if (!(min <= max)) fail('noHeights')
      return { w: W, h: H, data, min, max }
    },
  }
}
function lzw(b: Uint8Array, limit: number): Uint8Array {
  const out = new Uint8Array(limit), prefix = new Int32Array(4097), suffix = new Uint8Array(4097), len = new Int32Array(4097)
  for (let i = 0; i < 256; i++) { suffix[i] = i; len[i] = 1; prefix[i] = -1 }
  let at = 0, bits = 9, next = 258, old = -1, hold = 0, have = 0, p = 0
  const put = (c: number) => { const n = len[c]; for (let k = c, i = at + n - 1; k >= 0; k = prefix[k], i--) if (i < limit) out[i] = suffix[k]; let f = c; while (prefix[f] >= 0) f = prefix[f]; at += n; return suffix[f] }
  while (p < b.length && at < limit) {
    while (have < bits && p < b.length) { hold = ((hold << 8) | b[p++]) >>> 0; have += 8 }
    if (have < bits) break
    const c = (hold >>> (have - bits)) & ((1 << bits) - 1)
    have -= bits; hold &= (1 << have) - 1
    if (c === 257) break
    if (c === 256) { bits = 9; next = 258; old = -1; continue }
    if (old < 0) { put(c); old = c; continue }
    if (c > next || next > 4096) fail('badTiff')
    if (c < next) { const f = put(c); prefix[next] = old; suffix[next] = f } else { let f = old; while (prefix[f] >= 0) f = prefix[f]; prefix[next] = old; suffix[next] = suffix[f]; len[next] = len[old] + 1; put(c) }
    len[next] = len[old] + 1; next++; old = c
    if (next + 1 >= 1 << bits && bits < 12) bits++
  }
  return out
}
function packbits(b: Uint8Array, limit: number) {
  const out = new Uint8Array(limit)
  for (let i = 0, o = 0; i < b.length && o < limit;) { const n = (b[i++] << 24) >> 24; if (n >= 0) { out.set(b.subarray(i, Math.min(i + n + 1, i + limit - o)), o); o += n + 1; i += n + 1 } else if (n !== -128) { out.fill(b[i++], o, Math.min(limit, o + 1 - n)); o += 1 - n } }
  return out
}
export async function readTiff(s: Source, report: Report = () => {}): Promise<Heights> {
  const head = await s.slice(0, 16), le = head[0] === 0x49, hv = new DataView(head.buffer)
  if (head.length < 16 || head[0] !== head[1] || (head[0] !== 0x49 && head[0] !== 0x4d)) return fail('badTiff')
  const magic = hv.getUint16(2, le), big = magic === 43
  if (magic !== 42 && !big) return fail('badTiff')
  const num64 = (v: DataView, at: number) => Number(v.getBigUint64(at, le))
  const start = big ? num64(hv, 8) : hv.getUint32(4, le), nb = new DataView((await s.slice(start, start + 8)).buffer)
  if (nb.byteLength < 8) return fail('badTiff')
  const count = big ? num64(nb, 0) : nb.getUint16(0, le), size = big ? 20 : 12
  if (!count || count > 400) return fail('badTiff')
  const dir = await s.slice(start + (big ? 8 : 2), start + (big ? 8 : 2) + count * size), d = new DataView(dir.buffer), tags = new Map<number, number[]>(), texts = new Map<number, string>()
  for (let i = 0; i < count && (i + 1) * size <= dir.length; i++) {
    const at = i * size, tag = d.getUint16(at, le), type = d.getUint16(at + 2, le), n = big ? num64(d, at + 4) : d.getUint32(at + 4, le), unit = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8, 4, 0, 0, 8, 8, 8][type] ?? 0, room = big ? 8 : 4, pos = at + (big ? 12 : 8)
    if (!unit || n > 20_000_000) continue
    const total = unit * n, off = total <= room ? 0 : big ? num64(d, pos) : d.getUint32(pos, le)
    if (total > room && off + total > s.size) return fail('badTiff')
    const v = total <= room ? new DataView(dir.buffer, pos, total) : new DataView((await s.slice(off, off + total)).buffer)
    if (type === 2) { texts.set(tag, decodeAscii(v)); continue }
    tags.set(tag, Array.from({ length: n }, (_, k) => { const o = k * unit; return type === 3 ? v.getUint16(o, le) : type === 4 || type === 13 ? v.getUint32(o, le) : type === 12 ? v.getFloat64(o, le) : type === 11 ? v.getFloat32(o, le) : type >= 16 ? num64(v, o) : type === 8 ? v.getInt16(o, le) : type === 9 ? v.getInt32(o, le) : type === 5 ? v.getUint32(o, le) / (v.getUint32(o + 4, le) || 1) : v.getUint8(o) }))
  }
  const one = (t: number, or: number) => tags.get(t)?.[0] ?? or, w = one(256, 0), h = one(257, 0), bits = one(258, 1), comp = one(259, 1), spp = one(277, 1), planar = one(284, 1), fmt = one(339, 1), pred = one(317, 1)
  if (!(w > 0 && h > 0)) return fail('badTiff')
  if (w * h > 2e9) return fail('tooLarge', { w, h })
  if (![8, 16, 32, 64].includes(bits) || (bits === 64 && fmt !== 3) || (fmt === 3 && bits < 32) || fmt > 3) return fail('tiffSample', { bits })
  if (![1, 5, 8, 32773, 32946].includes(comp)) return fail('tiffCompression', { n: comp })
  const tiled = tags.has(322), bw = tiled ? one(322, w) : w, bh = tiled ? one(323, h) : Math.min(h, one(278, h)), offs = tags.get(tiled ? 324 : 273) ?? [], lens = tags.get(tiled ? 325 : 279) ?? []
  const cols = Math.ceil(w / bw), lines = Math.ceil(h / bh), B = bits >> 3, step = planar === 2 ? 1 : spp, stride = bw * step * B
  if (!(bw > 0 && bh > 0) || offs.length < cols * lines || stride * bh > 1 << 29) return fail('badTiff')
  const none = texts.has(42113) ? Number(texts.get(42113)) : NaN, small = shrink(w, h)
  for (let i = 0; i < cols * lines; i++) {
    const cx = i % cols, cy = (i / cols) | 0, tall = tiled ? bh : Math.min(bh, h - cy * bh), want = stride * tall
    if (!offs[i] && !lens[i]) continue // 비워 둔 조각
    const n = lens[i] ?? want
    if (offs[i] + n > s.size) return fail('badTiff')
    const raw = await s.slice(offs[i], offs[i] + n)
    const b = comp === 1 ? raw : comp === 5 ? lzw(raw, want) : comp === 32773 ? packbits(raw, want) : await inflateAll(raw, 'deflate', want * 2 + 1024).catch(() => fail('badTiff'))
    if (b.length < want) return fail('badTiff')
    if (pred === 2) undo2(b, stride, tall, step, B, le)
    else if (pred === 3) undo3(b, stride, tall, step, B, le)
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
    for (let y = 0; y < tall; y++) {
      const Y = cy * bh + y
      if (Y >= h) break
      for (let x = 0; x < bw; x++) {
        const X = cx * bw + x
        if (X >= w) break
        const o = y * stride + x * step * B
        const z = fmt === 3 ? (B === 4 ? v.getFloat32(o, le) : v.getFloat64(o, le)) : B === 1 ? (fmt === 2 ? v.getInt8(o) : v.getUint8(o)) : B === 2 ? (fmt === 2 ? v.getInt16(o, le) : v.getUint16(o, le)) : fmt === 2 ? v.getInt32(o, le) : v.getUint32(o, le)
        if (!Number.isFinite(z) || z === none || Math.abs(z) > 1e30 || (Number.isFinite(none) && Math.abs(none) > 1e6 && Math.abs(z - none) < Math.abs(none) * 1e-6)) continue
        small.add(X, Y, z)
      }
    }
    if (!(i & 15)) report(i / (cols * lines))
  }
  // 위치: 화소 → 지도 좌표
  const scale = tags.get(33550), tie = tags.get(33922), mat = tags.get(34264), keys = tags.get(34735) ?? [], key = (id: number) => { for (let i = 4; i + 3 < keys.length; i += 4) if (keys[i] === id && !keys[i + 1]) return keys[i + 3]; return 0 }
  let geo: Heights['geo'] = null
  if (mat?.length === 16 || (scale && tie && tie.length >= 6)) {
    const half = key(1025) === 2 ? 0.5 : 0 // 화소의 가운데가 기준인 자료
    const [a, b, c, e, f, g] = mat?.length === 16 ? [mat[0], mat[1], mat[3], mat[4], mat[5], mat[7]] : [scale![0], 0, tie![3] - tie![0] * scale![0], 0, -scale![1], tie![4] + tie![1] * scale![1]], det = a * f - b * e
    if (det) {
      const projected = key(3072), geographic = key(2048), epsg = projected && projected !== 32767 ? projected : key(1024) === 2 ? geographic || 4326 : 0
      const crs = epsg ? fromEpsg(epsg) ?? (key(1024) === 2 ? LONLAT : null) : null
      geo = { toMap: (x, y) => { const X = x - half, Y = y - half; return [a * X + b * Y + c, e * X + f * Y + g] }, toPixel: (x, y) => [(f * (x - c) - b * (y - g)) / det + half, (a * (y - g) - e * (x - c)) / det + half], crs, epsg }
    }
  }
  return { ...small.done(), from: [w, h], bits, lossy: false, geo }
}
const decodeAscii = (v: DataView) => { let t = ''; for (let i = 0; i < v.byteLength && v.getUint8(i); i++) t += String.fromCharCode(v.getUint8(i)); return t.trim() }
function undo2(b: Uint8Array, stride: number, h: number, step: number, B: number, le: boolean) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  for (let y = 0; y < h; y++) for (let o = y * stride + step * B, z = (y + 1) * stride; o < z; o += B) {
    if (B === 1) b[o] += b[o - step]
    else if (B === 2) v.setUint16(o, v.getUint16(o, le) + v.getUint16(o - step * 2, le), le)
    else if (B === 4) v.setUint32(o, (v.getUint32(o, le) + v.getUint32(o - step * 4, le)) >>> 0, le)
  }
}
function undo3(b: Uint8Array, stride: number, h: number, step: number, B: number, le: boolean) {
  const t = new Uint8Array(stride), n = stride / B
  for (let y = 0; y < h; y++) {
    const r = b.subarray(y * stride, (y + 1) * stride)
    for (let i = step; i < stride; i++) r[i] += r[i - step]
    t.set(r)
    for (let i = 0; i < n; i++) for (let k = 0; k < B; k++) r[i * B + k] = t[(le ? B - 1 - k : k) * n + i]
  }
}
/** 높이 그림(PNG 8 · 16비트, BMP, WebP, JPEG)도 같은 꼴로 */
export async function readHeights(s: Source, report: Report = () => {}): Promise<Heights> {
  const b = await s.slice(0, 33)
  if ((b[0] === 0x49 && b[1] === 0x49) || (b[0] === 0x4d && b[1] === 0x4d)) return readTiff(s, report)
  if (isPng(b)) {
    const { w, h, channels: n, palette, depth } = await pngHead(s)
    if (w * h > 1e9) return fail('tooLarge', { w, h })
    const small = shrink(w, h), c = palette ? 4 : n
    await readPng(s, (y, r, x0, dx) => { for (let x = x0, i = 0; x < w; x += dx, i += c) { if ((c === 4 && !r[i + 3]) || (c === 2 && !r[i + 1])) continue; small.add(x, y, c > 2 ? 0.299 * r[i] + 0.587 * r[i + 1] + 0.114 * r[i + 2] : r[i]) } }, report)
    return { ...small.done(), from: [w, h], bits: depth === 16 ? 16 : 8, lossy: false, geo: null }
  }
  const p = await readPicture(s, report), small = shrink(p.w, p.h)
  for (let i = 0; i < p.rgb.length; i++) { const c = p.rgb[i]; if (c >= 0) small.add(i % p.w, (i / p.w) | 0, 0.299 * (c >> 16) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255)) }
  return { ...small.done(), from: [p.w, p.h], bits: 8, lossy: p.lossy, geo: null }
}
/** .prj로 좌표계를 바로잡는다 */
export const withPrj = (H: Heights, prj: string) => (H.geo && !H.geo.crs && prj ? { ...H, geo: { ...H.geo, crs: fromWkt(prj) } } : H)
