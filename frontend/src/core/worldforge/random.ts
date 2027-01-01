// 씨앗에서 나오는 난수와 잡음. 같은 씨앗과 단계 이름이면 언제나 같은 값이 나온다
export const hash = (text: string, seed = 0) => { let h = 2166136261 ^ seed; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); return (h ^ (h >>> 13)) >>> 0 }
/** 단계마다 따로 굴린다. 앞 단계를 다시 만들어도 뒤 단계의 난수는 그대로다 */
export function random(seed: number, stage: string) {
  let s = hash(stage, seed | 0) | 0
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
/** 3차원 기울기 잡음, 대략 −1…1. 구 위의 점을 넣으면 지도의 양 끝이 이어진다 */
export function noise3(seed: number, stage: string) {
  const r = random(seed, stage), p = new Uint8Array(512), g = new Float32Array(256 * 3)
  for (let i = 0; i < 256; i++) { p[i] = i; const z = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - z * z); g[i * 3] = s * Math.cos(a); g[i * 3 + 1] = s * Math.sin(a); g[i * 3 + 2] = z }
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = p[i]; p[i] = p[j]; p[j] = t }
  for (let i = 0; i < 256; i++) p[256 + i] = p[i]
  return (x: number, y: number, z: number) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), a = x - X, b = y - Y, c = z - Z, u = fade(a), v = fade(b), w = fade(c)
    let out = 0
    for (let k = 0; k < 8; k++) {
      const i = k & 1, j = (k >> 1) & 1, l = k >> 2, q = p[p[p[(X + i) & 255] + ((Y + j) & 255)] + ((Z + l) & 255)] * 3
      out += (i ? u : 1 - u) * (j ? v : 1 - v) * (l ? w : 1 - w) * (g[q] * (a - i) + g[q + 1] * (b - j) + g[q + 2] * (c - l))
    }
    return out * 1.6
  }
}
export type Noise = ReturnType<typeof noise3>
export function fbm(n: Noise, x: number, y: number, z: number, octaves: number, gain = 0.5) {
  let sum = 0, amp = 1, all = 0
  for (let o = 0; o < octaves; o++) { sum += n(x, y, z) * amp; all += amp; amp *= gain; x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; z = z * 2.03 + 5.3 }
  return sum / all
}
/** 칸 → 잡음을 재는 점. 좌우가 이어진 지도는 구 위에서, 나머지는 평면에서 잰다 */
export function sampler(w: number, h: number, wrap: boolean, lat: Float64Array) {
  const cos = new Float64Array(w), sin = new Float64Array(w), side = Math.max(w, h)
  for (let x = 0; x < w; x++) { const a = ((x + 0.5) / w) * Math.PI * 2; cos[x] = Math.cos(a); sin[x] = Math.sin(a) }
  const C = lat.map((d) => Math.cos((d * Math.PI) / 180)), S = lat.map((d) => Math.sin((d * Math.PI) / 180))
  return wrap
    ? (x: number, y: number, out: Float64Array) => { out[0] = cos[x] * C[y]; out[1] = sin[x] * C[y]; out[2] = S[y] }
    : (x: number, y: number, out: Float64Array) => { out[0] = ((x + 0.5) / side) * 3; out[1] = ((y + 0.5) / side) * 3; out[2] = 0.5 }
}
