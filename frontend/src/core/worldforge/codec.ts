// 격자를 글로 담는다. 왼쪽 칸과의 차이를 적고, 같은 칸이 이어지면 길이만 적는다. 그 뒤에 deflate로 한 번 더 줄인다
import { deflate, inflateAll } from './bytes'
import { fail } from './types'

type Grid = Int32Array | Int16Array | Uint16Array | Uint8Array
/** 차이(zigzag varint). 0은 뒤에 이어진 0의 개수를 붙인다 */
export function squeeze(g: ArrayLike<number>): Uint8Array<ArrayBuffer> {
  let out = new Uint8Array(Math.max(64, g.length >> 2)), n = 0, last = 0
  const put = (v: number) => { if (n + 6 > out.length) { const b = new Uint8Array(out.length * 2); b.set(out); out = b } while (v > 127) { out[n++] = (v & 127) | 128; v >>>= 7 } out[n++] = v }
  for (let i = 0; i < g.length; i++) {
    const d = g[i] - last
    last = g[i]
    put(((d << 1) ^ (d >> 31)) >>> 0)
    if (!d) { let k = 0; while (i + 1 < g.length && g[i + 1] === last) { i++; k++ } put(k) }
  }
  return out.slice(0, n)
}
export function expand<T extends Grid>(b: Uint8Array, out: T): T {
  let at = 0, last = 0, i = 0
  const get = () => { let v = 0, s = 0, c; do { c = b[at++]; v |= (c & 127) << s; s += 7 } while (c & 128 && at < b.length); return v >>> 0 }
  while (i < out.length && at < b.length) { const z = get(), d = (z >>> 1) ^ -(z & 1); last += d; out[i++] = last; if (!d) { const k = Math.min(get(), out.length - i); out.fill(last, i, i + k); i += k } }
  if (i < out.length || at < b.length) fail('badWorld')
  return out
}
export function toText(b: Uint8Array) { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s) }
export function fromText(t: unknown): Uint8Array<ArrayBuffer> { if (typeof t !== 'string') return fail('badWorld'); let s = ''; try { s = atob(t) } catch { fail('badWorld') } const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b }
export const packGrid = async (g: ArrayLike<number>) => toText(await deflate(squeeze(g)))
export const openGrid = async <T extends Grid>(t: unknown, out: T): Promise<T> => expand(await inflateAll(fromText(t), 'deflate-raw', out.length * 6 + 64).catch(() => fail('badWorld')), out)
