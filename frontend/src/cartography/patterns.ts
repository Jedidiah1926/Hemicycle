// 색을 보조하는 무늬. 지형의 결, 점령지 빗금, 종류를 가르는 무늬를 한 벌의 타일로 만들어 두 그리기 방식이 함께 쓴다.
// 그림 파일이 아니라 계산으로 그리므로 저작권 자료가 없다. 타일은 이어 붙여도 티가 나지 않는다.
export const TILE = 64
export const PATTERNS = ['', 'diagonal', 'counter', 'dots', 'cross', 'rows', 'waves', 'grid', 'unknown', 'plains', 'forest', 'hills', 'mountain', 'desert', 'wetland', 'farmland', 'urban', 'ice', 'water', 'ocean', 'plateau'] as const
export type Pattern = (typeof PATTERNS)[number]
/** 지형이 아닌 것을 구분할 때 차례로 쓰는 무늬 */
export const PLAIN: Pattern[] = ['diagonal', 'dots', 'counter', 'rows', 'cross', 'waves', 'grid']
export const patternId = (p?: string) => Math.max(0, PATTERNS.indexOf((p ?? '') as Pattern))

const random = (seed: number) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
/** 무늬마다 TILE×TILE 칸의 진하기(0–255) */
export function tiles(): Uint8Array[] {
  return PATTERNS.map((name, n) => {
    const out = new Uint8Array(TILE * TILE), r = random(n * 7919 + 17), wrap = (v: number) => ((v % TILE) + TILE) % TILE
    const dot = (x: number, y: number, v: number) => { const i = wrap(Math.round(y)) * TILE + wrap(Math.round(x)); out[i] = Math.max(out[i], v) }
    const line = (x1: number, y1: number, x2: number, y2: number, v = 255) => { const l = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) * 1.5)); for (let i = 0; i <= l; i++) dot(x1 + ((x2 - x1) * i) / l, y1 + ((y2 - y1) * i) / l, v) }
    const each = (f: (x: number, y: number) => number) => { for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) out[y * TILE + x] = Math.max(0, Math.min(255, f(x, y))) }
    // 겹치지 않게 흩는다
    const scatter = (step: number, f: (x: number, y: number) => void) => { for (let y = step / 2, k = 0; y < TILE; y += step, k++) for (let x = step / 2 + (k % 2 ? step / 2 : 0); x < TILE + step / 4; x += step) f(x + (r() - 0.5) * step * 0.3, y + (r() - 0.5) * step * 0.3) }
    const band = (v: number, period: number, width: number) => { const d = Math.abs((((v % period) + period) % period) - period / 2); return (width / 2 + 0.5 - d) * 255 }
    switch (name) {
      case 'diagonal': each((x, y) => band(x + y, 16, 4)); break
      case 'counter': each((x, y) => band(x - y, 16, 4)); break
      case 'rows': each((_, y) => band(y, 16, 3)); break
      case 'grid': each((x, y) => Math.max(band(x, 16, 2), band(y, 16, 2))); break
      case 'cross': each((x, y) => Math.max(band(x + y, 16, 2), band(x - y, 16, 2))); break
      case 'dots': each((x, y) => (2.6 - Math.hypot((x % 16) - 8, (y % 16) - 8)) * 255); break
      case 'waves': each((x, y) => band(y + Math.sin((x / TILE) * Math.PI * 4) * 3, 16, 2.5)); break
      case 'unknown': each((x, y) => band(x + y, 8, 1) * 0.5); break
      case 'plains': scatter(21.34, (x, y) => { line(x - 2, y, x - 1, y - 3, 150); line(x, y, x, y - 4, 150); line(x + 2, y, x + 1, y - 3, 150) }); break
      case 'farmland': each((x, y) => (Math.floor(x / 32) + Math.floor(y / 32)) % 2 ? band(x, 8, 1.4) * 0.6 : band(y, 8, 1.4) * 0.6); break
      case 'forest': scatter(16, (x, y) => { for (let i = 0; i < 3; i++) { line(x, y - 5 + i * 2, x - 2 - i, y - 1 + i * 2, 210); line(x, y - 5 + i * 2, x + 2 + i, y - 1 + i * 2, 210) } line(x, y + 3, x, y + 5, 210) }); break
      case 'hills': scatter(21.34, (x, y) => { for (let a = 0; a <= 16; a++) { const t = (Math.PI * a) / 16; dot(x + Math.cos(t) * 6, y - Math.sin(t) * 4, 190) } }); break
      case 'plateau': scatter(21.34, (x, y) => { line(x - 7, y + 4, x - 4, y - 3, 200); line(x - 4, y - 3, x + 4, y - 3, 200); line(x + 4, y - 3, x + 7, y + 4, 200) }); break
      case 'mountain': scatter(21.34, (x, y) => { line(x - 7, y + 5, x, y - 6, 230); line(x, y - 6, x + 7, y + 5, 230); for (let i = 1; i < 5; i++) line(x + i * 0.6, y - 5 + i * 2, x + i * 1.2, y + 1 + i, 150) }); break
      case 'desert': for (let i = 0; i < 90; i++) dot(r() * TILE, r() * TILE, 150); break
      case 'wetland': scatter(21.34, (x, y) => { line(x - 6, y, x + 6, y, 180); line(x - 3, y + 3, x + 3, y + 3, 150); line(x - 2, y, x - 2, y - 4, 180); line(x + 2, y, x + 2, y - 5, 180) }); break
      case 'urban': scatter(16, (x, y) => { const w = 2 + Math.floor(r() * 3), h = 2 + Math.floor(r() * 4); for (let j = -h; j <= h; j++) line(x - w, y + j, x + w, y + j, 140) }); break
      case 'ice': scatter(21.34, (x, y) => { for (let a = 0; a < 3; a++) { const t = (a * Math.PI) / 3; line(x - Math.cos(t) * 4, y - Math.sin(t) * 4, x + Math.cos(t) * 4, y + Math.sin(t) * 4, 130) } }); break
      case 'water': case 'ocean': each((x, y) => band(y + Math.sin((x / TILE) * Math.PI * 4 + Math.floor(y / 16) * 2) * 2, name === 'ocean' ? 32 : 16, 1.6) * 0.55); break
    }
    return out
  })
}
