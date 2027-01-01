// 그림 읽기. PNG와 BMP는 화소 값을 그대로 얻으려고 직접 푼다 (브라우저는 색 프로필로 값을 바꾸고 16비트를 8비트로 줄인다)
import { all, extension, inflate, type Source } from './bytes'
import { MAX_CELLS, MAX_SIDE, fail, type Report } from './types'

export interface Head { w: number; h: number; depth: number; channels: number; palette: boolean; lossy: boolean }
/** 한 줄씩 넘긴다. row는 화소마다 channels개, 16비트면 0–65535 */
export type Row = (y: number, row: Uint16Array, x0: number, dx: number) => void
const SIG = [137, 80, 78, 71, 13, 10, 26, 10]
export const isPng = (b: Uint8Array) => SIG.every((v, i) => b[i] === v)
export async function pngHead(s: Source): Promise<Head> {
  const b = await s.slice(0, 33), v = new DataView(b.buffer)
  if (b.length < 33 || !isPng(b) || v.getUint32(12) !== 0x49484452) return fail('badImage', { name: s.name })
  const type = b[25]
  return { w: v.getUint32(16), h: v.getUint32(20), depth: b[24], channels: [1, 0, 3, 4, 2, 0, 4][type] ?? 0, palette: type === 3, lossy: false }
}
/** 큰 그림도 한 줄씩만 들고 푼다 */
export async function readPng(s: Source, row: Row, report: Report = () => {}): Promise<Head> {
  const head = await pngHead(s), b = await s.slice(0, 33), type = b[25], depth = b[24], lace = b[28], { w, h } = head
  if (!head.channels || ![1, 2, 4, 8, 16].includes(depth) || !w || !h || b[26] || b[27] || lace > 1) fail('badImage', { name: s.name })
  const raw = type === 3 ? 1 : head.channels, bits = raw * depth, bpp = Math.max(1, bits >> 3)
  let palette: Uint8Array | null = null, trans: Uint8Array | null = null
  async function* idat() {
    for (let at = 8; at + 8 <= s.size;) {
      const v = new DataView((await s.slice(at, at + 8)).buffer), n = v.getUint32(0), t = v.getUint32(4)
      if (at + 12 + n > s.size) fail('badImage', { name: s.name })
      if (t === 0x504c5445) palette = await s.slice(at + 8, at + 8 + n)
      else if (t === 0x74524e53) trans = await s.slice(at + 8, at + 8 + n)
      else if (t === 0x49444154) { for (let o = 0; o < n; o += 1 << 20) yield await s.slice(at + 8 + o, at + 8 + Math.min(n, o + (1 << 20))); report(at / s.size) }
      else if (t === 0x49454e44) return
      at += 12 + n
    }
  }
  const passes = lace ? [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]] : [[0, 0, 1, 1]]
  const plan = passes.map(([x, y, dx, dy]) => ({ x, y, dx, dy, w: Math.ceil((w - x) / dx), h: Math.ceil((h - y) / dy) })).filter((p) => p.w > 0 && p.h > 0)
  let pass = 0, y = 0, fill = 0, line = new Uint8Array(1 + Math.ceil((plan[0].w * bits) / 8)), prev = new Uint8Array(line.length), done = false
  const out = new Uint16Array(w * (type === 3 ? 4 : head.channels))
  const flush = () => {
    const p = plan[pass], f = line[0], n = line.length
    if (f > 4) fail('badImage', { name: s.name })
    for (let i = 1; i < n; i++) {
      const a = i > bpp ? line[i - bpp] : 0, u = prev[i], c = i > bpp ? prev[i - bpp] : 0
      if (f === 1) line[i] += a; else if (f === 2) line[i] += u; else if (f === 3) line[i] += (a + u) >> 1
      else if (f === 4) { const q = a + u - c, A = Math.abs(q - a), B = Math.abs(q - u), C = Math.abs(q - c); line[i] += A <= B && A <= C ? a : B <= C ? u : c }
    }
    const count = p.w * raw, sample = (i: number) => (depth === 8 ? line[1 + i] : depth === 16 ? (line[1 + i * 2] << 8) | line[2 + i * 2] : (line[1 + ((i * depth) >> 3)] >> (8 - depth - ((i * depth) & 7))) & ((1 << depth) - 1))
    if (type === 3) for (let i = 0; i < p.w; i++) { const k = sample(i); if (!palette || k * 3 + 2 >= palette.length) fail('badImage', { name: s.name }); out[i * 4] = palette![k * 3]; out[i * 4 + 1] = palette![k * 3 + 1]; out[i * 4 + 2] = palette![k * 3 + 2]; out[i * 4 + 3] = trans && k < trans.length ? trans[k] : 255 }
    else { const up = depth < 8 ? 255 / ((1 << depth) - 1) : 1; for (let i = 0; i < count; i++) out[i] = sample(i) * up }
    row(p.y + y * p.dy, out, p.x, p.dx)
    const t = prev; prev = line; line = t; fill = 0
    if (++y >= p.h) { y = 0; if (++pass >= plan.length) done = true; else { line = new Uint8Array(1 + Math.ceil((plan[pass].w * bits) / 8)); prev = new Uint8Array(line.length) } }
  }
  await inflate(idat(), 'deflate', (c) => { for (let i = 0; i < c.length && !done;) { const n = Math.min(c.length - i, line.length - fill); line.set(c.subarray(i, i + n), fill); fill += n; i += n; if (fill === line.length) flush() } }).catch((e) => { if (e?.name === 'ForgeError' || e?.code) throw e; fail('badImage', { name: s.name }) })
  if (!done) fail('badImage', { name: s.name })
  return type === 3 ? { ...head, channels: 4, depth: 8 } : { ...head, depth: Math.max(8, depth) }
}
/** 압축하지 않은 BMP. 아니면 null (브라우저가 푼다) */
function readBmp(b: Uint8Array<ArrayBuffer>): { w: number; h: number; rgba: Uint8ClampedArray } | null {
  const v = new DataView(b.buffer)
  if (b.length < 54 || v.getUint16(0) !== 0x424d) return null
  const off = v.getUint32(10, true), hs = v.getUint32(14, true), w = v.getInt32(18, true), H = v.getInt32(22, true), h = Math.abs(H), bpp = v.getUint16(28, true), comp = v.getUint32(30, true)
  if (hs < 40 || w < 1 || h < 1 || w * h > MAX_CELLS || ![1, 4, 8, 24, 32].includes(bpp) || (comp !== 0 && !(comp === 3 && bpp === 32))) return null
  const stride = ((bpp * w + 31) >> 5) * 4, rgba = new Uint8ClampedArray(w * h * 4)
  if (off + stride * h > b.length) return null
  const mask = comp === 3 ? [54, 58, 62].map((o) => v.getUint32(o, true)) : [0xff0000, 0xff00, 0xff], am = comp === 3 && hs >= 56 ? v.getUint32(66, true) : 0
  const sh = [...mask, am].map((m) => (m ? 31 - Math.clz32(m & -m) : 0))
  if (bpp === 32 && mask.some((m, i) => m >>> sh[i] !== 255)) return null
  for (let y = 0; y < h; y++) for (let x = 0, r = off + (H > 0 ? h - 1 - y : y) * stride, o = y * w * 4; x < w; x++, o += 4) {
    if (bpp === 24) { rgba[o] = b[r + x * 3 + 2]; rgba[o + 1] = b[r + x * 3 + 1]; rgba[o + 2] = b[r + x * 3]; rgba[o + 3] = 255 }
    else if (bpp === 32) { const p = v.getUint32(r + x * 4, true); for (let k = 0; k < 3; k++) rgba[o + k] = (p & mask[k]) >>> sh[k]; rgba[o + 3] = am ? (p & am) >>> sh[3] : 255 }
    else { const bit = x * bpp, k = 14 + hs + ((b[r + (bit >> 3)] >> (8 - bpp - (bit & 7))) & ((1 << bpp) - 1)) * 4; rgba[o] = b[k + 2]; rgba[o + 1] = b[k + 1]; rgba[o + 2] = b[k]; rgba[o + 3] = 255 }
  }
  return { w, h, rgba }
}
/** 손실 압축인가. 이웃한 색이 섞여 있어 정확한 식별색으로 쓸 수 없다 */
export async function isLossy(s: Source): Promise<boolean> {
  const b = await s.slice(0, 64), at = (i: number, t: string) => [...t].every((c, k) => b[i + k] === c.charCodeAt(0))
  if (b[0] === 0xff && b[1] === 0xd8) return true
  if (!at(0, 'RIFF') || !at(8, 'WEBP')) return false
  if (at(12, 'VP8 ')) return true
  if (!at(12, 'VP8X')) return false
  for (let o = 12; o + 8 < s.size;) { const c = await s.slice(o, o + 8), n = new DataView(c.buffer).getUint32(4, true), tag = String.fromCharCode(...c.slice(0, 4)); if (tag === 'VP8 ') return true; if (tag === 'VP8L') return false; o += 8 + n + (n & 1) }
  return true
}
export interface Picture { w: number; h: number; /** 0xRRGGBB, 투명한 칸은 −1 */ rgb: Int32Array; lossy: boolean; /** 반투명 화소 수 */ faint: number }
const check = (w: number, h: number) => { if (w > MAX_SIDE || h > MAX_SIDE || w * h > MAX_CELLS) fail('tooLarge', { w, h }) }
export async function readPicture(s: Source, report: Report = () => {}): Promise<Picture> {
  const first = await s.slice(0, 33)
  let faint = 0
  if (isPng(first)) {
    const { w, h, channels: n, depth, palette } = await pngHead(s)
    check(w, h)
    const rgb = new Int32Array(w * h), c = palette ? 4 : n, sh = depth === 16 ? 8 : 0
    await readPng(s, (y, r, x0, dx) => {
      for (let x = x0, i = 0; x < w; x += dx, i += c) {
        const a = c === 4 ? r[i + 3] >> sh : c === 2 ? r[i + 1] >> sh : 255
        if (a > 0 && a < 255) faint++
        rgb[y * w + x] = a < 128 ? -1 : c > 2 ? ((r[i] >> sh) << 16) | ((r[i + 1] >> sh) << 8) | (r[i + 2] >> sh) : (r[i] >> sh) * 0x10101
      }
    }, report)
    return { w, h, rgb, lossy: false, faint }
  }
  let px: { w: number; h: number; rgba: Uint8ClampedArray } | null = first[0] === 0x42 && first[1] === 0x4d ? readBmp(await all(s)) : null
  if (!px) {
    if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function') return fail('badImage', { name: s.name })
    const bytes = await all(s), type = ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', bmp: 'image/bmp', gif: 'image/gif' } as Record<string, string>)[extension(s.name)] ?? ''
    const bmp = await createImageBitmap(new Blob([bytes], { type }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }).catch(() => fail('badImage', { name: s.name }))
    try { check(bmp.width, bmp.height) } catch (e) { bmp.close(); throw e }
    const ctx = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(bmp, 0, 0)
    px = { w: bmp.width, h: bmp.height, rgba: ctx.getImageData(0, 0, bmp.width, bmp.height).data }
    bmp.close()
  }
  const { w, h, rgba: d } = px, rgb = new Int32Array(w * h)
  for (let i = 0, o = 0; i < rgb.length; i++, o += 4) { const a = d[o + 3]; if (a > 0 && a < 255) faint++; rgb[i] = a < 128 ? -1 : (d[o] << 16) | (d[o + 1] << 8) | d[o + 2] }
  return { w, h, rgb, lossy: await isLossy(s), faint }
}
