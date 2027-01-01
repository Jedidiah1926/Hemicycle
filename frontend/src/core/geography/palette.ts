// 표시색. 식별색(rgb)은 여기에 쓰지 않고, 나라 · 지형 · 정당색과 떨어진 색만 고른다
const lab = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}
/** CIE76 색차. 대략 20이 넘으면 지도에서 바로 구분된다 */
export function colorGap(a: string, b: string) { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) }
const hsl = (h: number, s: number, l: number) => '#' + [0, 8, 4].map((n) => { const k = (n + h / 30) % 12, c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(c * 255).toString(16).padStart(2, '0') }).join('')
const pool = [0.5, 0.36, 0.66].flatMap((l) => [0.62, 0.34].flatMap((s) => Array.from({ length: 24 }, (_, i) => hsl(i * 15, s, l))))
/** 이미 쓰인 색과 가장 많이 다른 색 */
export function pickColor(used: Iterable<string>): string {
  const list = [...new Set(used)].filter((c) => /^#[\da-f]{6}$/i.test(c)).map(lab)
  let best = pool[0], top = -1
  for (const c of pool) {
    const p = lab(c), d = list.reduce((m, q) => Math.min(m, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])), Infinity)
    if (d > top + 1e-9) { top = d; best = c }
  }
  return best
}
