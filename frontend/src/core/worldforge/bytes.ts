// 파일의 바이트. 큰 파일은 필요한 조각만 읽는다
import { fail } from './types'
export interface Source { name: string; size: number; slice(from: number, to: number): Promise<Uint8Array<ArrayBuffer>> }
export const fromBlob = (b: Blob & { name?: string }): Source => ({ name: b.name ?? '', size: b.size, slice: async (a, z) => new Uint8Array(await b.slice(a, z).arrayBuffer()) })
export const fromBytes = (name: string, b: Uint8Array): Source => ({ name, size: b.length, slice: async (a, z) => b.slice(a, z) as Uint8Array<ArrayBuffer> })
export const all = (s: Source) => s.slice(0, s.size)
export const extension = (name: string) => /\.([^./\\]+)$/.exec(name)?.[1].toLowerCase() ?? ''
export const stem = (name: string) => name.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '')
/** 압축을 풀며 한 조각씩 넘긴다. 전체를 한꺼번에 들고 있지 않는다 */
export async function inflate(chunks: AsyncIterable<Uint8Array<ArrayBuffer>> | Iterable<Uint8Array<ArrayBuffer>>, format: 'deflate' | 'deflate-raw' | 'gzip', each: (b: Uint8Array) => void) {
  const d = new DecompressionStream(format), w = d.writable.getWriter(), r = d.readable.getReader()
  let stop: unknown = null
  const feed = (async () => { try { for await (const c of chunks) await w.write(c); await w.close() } catch (e) { stop ??= e; w.abort(e).catch(() => {}) } })()
  for (;;) {
    let got
    try { got = await r.read() } catch (e) { await feed.catch(() => {}); throw stop && (stop as Error).name === 'ForgeError' ? stop : e }
    if (got.done) break
    try { each(got.value) } catch (e) { r.cancel(e).catch(() => {}); throw e }
  }
  await feed
}
export async function inflateAll(bytes: Uint8Array<ArrayBuffer>, format: 'deflate' | 'deflate-raw', limit: number): Promise<Uint8Array<ArrayBuffer>> {
  const parts: Uint8Array[] = []
  let n = 0
  await inflate([bytes], format, (b) => { n += b.length; if (n > limit) fail('tooLarge', { w: 0, h: 0 }); parts.push(b) })
  const out = new Uint8Array(n)
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}
export async function deflate(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer())
}
/** 글자표를 모르면 UTF-8, 아니면 한국어 윈도 글자로 읽는다 */
export function decode(b: Uint8Array, label = ''): string {
  if (label) try { return new TextDecoder(label).decode(b) } catch { /* 모르는 글자표 */ }
  const wide = b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : ''
  if (wide) return new TextDecoder(wide).decode(b)
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b) } catch { return new TextDecoder('euc-kr').decode(b) }
}
/** ZIP 안의 파일 목록. Shapefile 묶음을 풀 때 쓴다 */
export async function unzip(s: Source, limit = 512 * 1024 * 1024): Promise<Source[]> {
  const tail = await s.slice(Math.max(0, s.size - 65_557), s.size), v = new DataView(tail.buffer)
  let e = tail.length - 22
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--
  if (e < 0) return fail('badZip')
  const count = v.getUint16(e + 10, true), size = v.getUint32(e + 12, true), from = v.getUint32(e + 16, true)
  if (count > 2000 || from + size > s.size) return fail('badZip')
  const dir = await s.slice(from, from + size), d = new DataView(dir.buffer), out: Source[] = []
  let at = 0, total = 0
  for (let i = 0; i < count; i++) {
    if (at + 46 > dir.length || d.getUint32(at, true) !== 0x02014b50) return fail('badZip')
    const how = d.getUint16(at + 10, true), packed = d.getUint32(at + 20, true), full = d.getUint32(at + 24, true), nl = d.getUint16(at + 28, true), xl = d.getUint16(at + 30, true), cl = d.getUint16(at + 32, true), head = d.getUint32(at + 42, true), flags = d.getUint16(at + 8, true)
    const name = decode(dir.slice(at + 46, at + 46 + nl))
    at += 46 + nl + xl + cl
    if (name.endsWith('/') || /(^|\/)(__MACOSX|\.)/.test(name)) continue
    if (flags & 1 || (how !== 0 && how !== 8)) return fail('badZip')
    if ((total += full) > limit) return fail('tooLarge', { w: 0, h: 0 })
    const lh = new DataView((await s.slice(head, head + 30)).buffer), start = head + 30 + lh.getUint16(26, true) + lh.getUint16(28, true), raw = await s.slice(start, start + packed)
    out.push(fromBytes(name, how ? await inflateAll(raw, 'deflate-raw', full) : raw))
  }
  return out
}
