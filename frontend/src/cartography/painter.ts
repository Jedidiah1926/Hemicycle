// 캔버스로 지도의 네모 한 칸을 그린다. 일꾼(worker)에서 돌지만 DOM을 쓰지 않으므로 화면 쪽에서도 똑같이 돈다.
import { pickLevel, visible, type Mesh } from './mesh'
import { tiles, TILE } from './patterns'
import { contours, shade, tint, type Height } from './relief'
import { FACETS, lineClass, LINES, linesAt, PAINT, type Style } from './style'

type Ctx = OffscreenCanvasRenderingContext2D
export interface Scene { mesh: Mesh | null; style: Style | null; facets: Uint16Array; height: Height | null; image: { bitmap: ImageBitmap; box: [number, number, number, number] } | null }
/** 한 길에 담는 프로빈스 수. 길이 길수록 채우는 시간이 훨씬 빨리 늘어난다 */
const RUN = 200
const canvas = (w: number, h: number) => new OffscreenCanvas(w, h)
export function createPainter(scene: Scene) {
  let stamps: Uint8Array[] | null = null
  const inks = new Map<string, OffscreenCanvas>()
  const ink = (id: number, r: number, g: number, b: number) => {
    const key = id + ',' + r + ',' + g + ',' + b
    let c = inks.get(key)
    if (!c) {
      if (inks.size > 300) inks.clear()
      stamps ??= tiles()
      c = canvas(TILE, TILE)
      const x = c.getContext('2d')!, d = x.createImageData(TILE, TILE)
      stamps[id].forEach((v, i) => { d.data[i * 4] = r; d.data[i * 4 + 1] = g; d.data[i * 4 + 2] = b; d.data[i * 4 + 3] = v })
      x.putImageData(d, 0, 0)
      inks.set(key, c)
    }
    return c
  }
  let hill: { of: Height; light: string; c: OffscreenCanvas } | null = null
  const hillshade = (h: Height, m: Mesh, s: Style) => {
    const light = JSON.stringify(s.light)
    if (hill?.of !== h || hill.light !== light) {
      const c = canvas(h.width, h.height)
      c.getContext('2d')!.putImageData(new ImageData(shade(h, Math.max(...m.size), s.light) as Uint8ClampedArray<ArrayBuffer>, h.width, h.height), 0, 0)
      hill = { of: h, light, c }
    }
    return hill.c
  }
  let land: { of: Height; stops: string; c: OffscreenCanvas } | null = null
  const ground = (h: Height, stops: [number, number, number, number][]) => {
    const id = stops.join()
    if (land?.of !== h || land.stops !== id) {
      const c = canvas(h.width, h.height)
      c.getContext('2d')!.putImageData(new ImageData(tint(h, stops) as Uint8ClampedArray<ArrayBuffer>, h.width, h.height), 0, 0)
      land = { of: h, stops: id, c }
    }
    return land.c
  }
  let lines: { of: Height; interval: number; list: ReturnType<typeof contours> } | null = null
  const contourOf = (h: Height, interval: number) => (lines?.of === h && lines.interval === interval ? lines : (lines = { of: h, interval, list: contours(h, interval) })).list

  /** scale: 지도 단위 하나의 픽셀 수, x · y: 칸 왼쪽 위의 지도 좌표(원점 기준), ratio: 화면 배율 */
  function paint(ctx: Ctx, scale: number, x: number, y: number, w: number, h: number, ratio: number) {
    const { mesh: m, style: s, facets, height, image } = scene
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, w, h)
    if (!m || !s) return
    const at = pickLevel(m, 1 / scale), L = m.levels[at], box: [number, number, number, number] = [x - 4 / scale, y - 4 / scale, x + w / scale + 4 / scale, y + h / scale + 4 / scale]
    const map = () => ctx.setTransform(scale, 0, 0, scale, -x * scale, -y * scale), plain = () => ctx.setTransform(1, 0, 0, 1, 0, 0)
    const inside: number[] = []
    for (let i = 0, k = 0; i < m.count; i++, k += 7) if (m.sites[k] <= box[2] && m.sites[k + 2] >= box[0] && m.sites[k + 1] <= box[3] && m.sites[k + 3] >= box[1] && m.sites[k + 6] > 0) inside.push(i)
    const trace = (i: number) => {
      for (let r = L.ringOf[i]; r < L.ringOf[i + 1]; r++) {
        const a = L.ringStart[r], b = L.ringStart[r + 1]
        ctx.moveTo((L.ringPos[a * 2] - x) * scale, (L.ringPos[a * 2 + 1] - y) * scale)
        for (let p = a + 1; p < b; p++) ctx.lineTo((L.ringPos[p * 2] - x) * scale, (L.ringPos[p * 2 + 1] - y) * scale)
        ctx.closePath()
      }
    }
    const styles = linesAt(s, (m.step * scale) / ratio), fine = styles[5].width > 0
    for (const sheet of s.sheets) {
      if (sheet.kind === 'fill') {
        const P = sheet.paint, key = (i: number) => { const p = i * PAINT; return P[p] * 16777216 + P[p + 1] * 65536 + P[p + 2] * 256 + P[p + 3] }
        plain()
        for (let k = 0; k < inside.length;) {
          const c = key(inside[k]), p = inside[k] * PAINT
          if (!P[p + 3]) { k++; continue }
          ctx.beginPath()
          for (const end = k + RUN; k < end && k < inside.length && key(inside[k]) === c;) trace(inside[k++])
          ctx.fillStyle = `rgba(${P[p]},${P[p + 1]},${P[p + 2]},${P[p + 3] / 255})`
          ctx.fill('evenodd')
          // 경계선을 그리지 않는 확대에서는 도형 사이의 실금을 같은 색으로 메운다
          if (!fine && P[p + 3] === 255) { ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.8; ctx.stroke() }
        }
        const marked = inside.filter((i) => P[i * PAINT + 7]), mark = (i: number) => { const p = i * PAINT + 4; return P[p] * 16777216 + P[p + 1] * 65536 + P[p + 2] * 256 + P[p + 3] }
        for (let k = 0; k < marked.length;) {
          const c = mark(marked[k]), p = marked[k] * PAINT + 4
          ctx.beginPath()
          for (const end = k + RUN; k < end && k < marked.length && mark(marked[k]) === c;) trace(marked[k++])
          const pattern = ctx.createPattern(ink(P[p + 3], P[p], P[p + 1], P[p + 2]), 'repeat')!
          pattern.setTransform(new DOMMatrix([ratio / 2, 0, 0, ratio / 2, -((x * scale) % (TILE * ratio)), -((y * scale) % (TILE * ratio))]))
          ctx.fillStyle = pattern
          ctx.fill('evenodd')
        }
      } else if (sheet.kind === 'image') {
        if (!image) continue
        map(); ctx.globalAlpha = sheet.opacity; ctx.imageSmoothingQuality = 'medium'
        ctx.drawImage(image.bitmap, ...image.box)
        ctx.globalAlpha = 1
      } else if (sheet.kind === 'rivers') {
        plain(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = `rgba(${sheet.color},${sheet.opacity})`
        for (const g of sheet.groups) {
          ctx.beginPath(); ctx.lineWidth = g.width * ratio
          let ex = NaN, ey = NaN
          for (let i = 0; i < g.seg.length; i += 4) {
            const x1 = g.seg[i], y1 = g.seg[i + 1], x2 = g.seg[i + 2], y2 = g.seg[i + 3]
            if (Math.max(x1, x2) < box[0] || Math.min(x1, x2) > box[2] || Math.max(y1, y2) < box[1] || Math.min(y1, y2) > box[3]) { ex = NaN; continue }
            if (x1 !== ex || y1 !== ey) ctx.moveTo((x1 - x) * scale, (y1 - y) * scale)
            ctx.lineTo((x2 - x) * scale, (y2 - y) * scale); ex = x2; ey = y2
          }
          ctx.stroke()
        }
      } else if (height && sheet.kind === 'ground') {
        map(); ctx.globalAlpha = sheet.opacity; ctx.imageSmoothingQuality = 'medium'
        ctx.drawImage(ground(height, sheet.stops), ...height.box)
        ctx.globalAlpha = 1
      } else if (height && sheet.kind === 'relief') {
        map(); ctx.globalAlpha = sheet.opacity; ctx.imageSmoothingQuality = 'medium'
        ctx.drawImage(hillshade(height, m, s), ...height.box)
        ctx.globalAlpha = 1
      } else if (height && sheet.kind === 'contour') {
        plain()
        const [r, g, b] = sheet.color
        for (const l of contourOf(height, sheet.interval)) {
          ctx.beginPath()
          for (let i = 0; i < l.lines.length; i += 4) {
            const x1 = l.lines[i], y1 = l.lines[i + 1], x2 = l.lines[i + 2], y2 = l.lines[i + 3]
            if (Math.max(x1, x2) < box[0] || Math.min(x1, x2) > box[2] || Math.max(y1, y2) < box[1] || Math.min(y1, y2) > box[3]) continue
            ctx.moveTo((x1 - x) * scale, (y1 - y) * scale); ctx.lineTo((x2 - x) * scale, (y2 - y) * scale)
          }
          // 다섯 줄마다 굵게
          ctx.lineWidth = (Math.round(l.level / sheet.interval) % 5 ? 0.7 : 1.5) * ratio
          ctx.strokeStyle = `rgba(${r},${g},${b},${sheet.opacity})`
          ctx.stroke()
        }
      }
    }
    // ----- 경계선: 낮은 것부터 -----
    if (!styles.some((l) => l.width > 0)) return
    const groups: number[][] = LINES.map(() => []), memo = new Map<number, number>()
    for (const [from, to] of visible(m, at, box, 1)) for (let i = from; i < to; i++) {
      const a = L.pair[i * 2], b = L.pair[i * 2 + 1], key = b === 0xffffffff ? -1 : a * 67108864 + b
      let c = memo.get(key)
      if (c === undefined) memo.set(key, (c = lineClass(facets, a, b, styles)))
      if (styles[c].width > 0) groups[c].push(i)
    }
    plain(); ctx.lineJoin = 'round'; ctx.lineCap = 'round'
    for (const c of [5, 4, 3, 2, 0, 1]) {
      const l = styles[c]
      if (!groups[c].length) continue
      ctx.lineWidth = l.width * ratio
      ctx.lineCap = l.dash[0] ? 'butt' : 'round'
      ctx.setLineDash(l.dash[0] ? l.dash.map((v) => v * ratio) : [])
      ctx.strokeStyle = `rgba(${l.color[0]},${l.color[1]},${l.color[2]},${l.color[3] / 255})`
      ctx.beginPath()
      let ex = NaN, ey = NaN, n = 0
      for (const i of groups[c]) {
        const p = i * 5, x1 = L.seg[p], y1 = L.seg[p + 1], x2 = L.seg[p + 2], y2 = L.seg[p + 3]
        if (x1 !== ex || y1 !== ey) {
          if (n > RUN * 4) { ctx.stroke(); ctx.beginPath(); n = 0 }
          ctx.moveTo((x1 - x) * scale, (y1 - y) * scale)
        }
        ctx.lineTo((x2 - x) * scale, (y2 - y) * scale); ex = x2; ey = y2; n++
      }
      ctx.stroke()
    }
    ctx.setLineDash([])
  }
  return { paint, clear() { inks.clear(); hill = lines = land = null } }
}
export const emptyFacets = (n: number) => new Uint16Array(n * FACETS)
