// 지도 그리기의 겉모습. 그림판 두 장(지도 · 이름표)과 일꾼을 관리하고, WebGL2와 캔버스 가운데 하나로 그린다.
// 그릴 것이 바뀐 때만 그린다. 가만히 있으면 프레임도 타이머도 돌지 않는다.
import type { Shape } from '../core/geography/types'
import { createGl, maxRise, supportsGl, type Camera } from './gl'
import { placeLabels, type Label, type Placed } from './labels'
import { createPicker, type Mesh } from './mesh'
import { heightAt, RISE, type Height } from './relief'
import { createServer, type Answer, type Ask, type Want } from './server'
import { PAINT, type Style } from './style'
import MapWorker from './worker?worker&inline'

export type Engine = 'webgl' | 'canvas'
export interface Options { engine?: Engine | 'auto'; /** 계산을 화면 쪽에서 한다 (시험용, 일꾼을 못 만드는 환경) */ inline?: boolean; /** 그림이 처음 준비되었거나 지도가 바뀌어 다시 준비되었다 */ onReady?: () => void; /** 그리기 방식이 바뀌었다 (그래픽 장치를 잃은 때) */ onEngine?: (e: Engine, why: string) => void }
export interface LabelStyle { font: string; color: string; halo: string; dim: string }
const TILE = 512
type Rect = [number, number, number, number]
interface Tile { bitmap: ImageBitmap; scale: number; x: number; y: number; used: number; stale: boolean; revision: number }

export function createView(host: HTMLElement, o: Options = {}) {
  const probe = supportsGl(), base = document.createElement('canvas'), text = document.createElement('canvas')
  base.className = 'gr-base'; text.className = 'gr-text'
  base.setAttribute('aria-hidden', 'true'); text.setAttribute('aria-hidden', 'true')
  host.prepend(base, text)
  let engine: Engine, gl: ReturnType<typeof createGl> | null = null, ctx: CanvasRenderingContext2D | null = null, closed = false
  let id = 0, mesh: Mesh | null = null, picker: ReturnType<typeof createPicker> | null = null, height: Height | null = null, style: Style | null = null, facets = new Uint16Array(0), labels: Label[] = [], look: LabelStyle = { font: 'sans-serif', color: '#fff', halo: '#000', dim: '#ccc' }
  let camera: { x: number; y: number; zoom: number } = { x: 0, y: 0, zoom: 1 }, box = [0, 0, 1, 1], queued = 0, revision = 0, source: { shapes: Shape[]; viewBox: number[] } | null = null, ground: { values: Float32Array | null; height: Height | null } | null = null, picture: { bitmap: ImageBitmap; box: Rect } | null = null
  let waiting: (() => void)[] = [], tile = { ms: 0, count: 0 }, meshMs = 0, placed: Placed[] = [], placedAt = '', settled = 0, lastScale = 0, errors: string[] = []
  const tilesAt = new Map<string, Tile>(), /** 일꾼에게 맡긴 칸과 그때의 판 */ pending = new Map<string, number>(), /** 판마다 바뀐 네모 (없으면 전부) */ marks: [number, Rect | null][] = []
  // ----- 일꾼 -----
  let send: (m: Ask, move?: Transferable[]) => void = () => {}, stop = () => {}
  const inlined = () => { const s = createServer((a) => queueMicrotask(() => { if (!closed) receive(a) })); send = (m) => s.handle(m); stop = s.close }
  function hire() {
    stop()
    if (o.inline) return inlined()
    try {
      const w = new MapWorker()
      let alive = false
      w.onmessage = (e: MessageEvent<Answer>) => { alive = true; receive(e.data) }
      w.onerror = (e) => { e.preventDefault?.(); w.terminate(); if (!alive && !closed) { inlined(); resend() } else fail(e.message || 'worker') }
      send = (m, move) => w.postMessage(m, move ?? []); stop = () => { w.onmessage = w.onerror = null; w.terminate() }
    } catch { inlined() }
  }
  const fail = (m: string) => { errors.push(m); if (errors.length > 20) errors.shift(); console.error('[map]', m) }
  function resend() {
    if (!source) return
    send({ t: 'map', id, shapes: source.shapes, viewBox: source.viewBox, full: engine === 'webgl' })
    if (engine === 'canvas') void sendImage()
    if (ground) send({ t: 'elevation', id, ...ground, longest: engine === 'webgl' ? 1536 : 1024 })
    if (style && engine === 'canvas') send({ t: 'style', style, facets })
  }
  async function sendImage() {
    if (!picture) return send({ t: 'image', bitmap: null, box: [0, 0, 0, 0] })
    const from = picture, copy = await createImageBitmap(from.bitmap)
    if (closed || picture !== from) return copy.close()
    send({ t: 'image', bitmap: copy, box: from.box }, [copy]); stale()
  }
  function receive(a: Answer) {
    if (a.t === 'error') return fail(a.message)
    if (a.id !== id) { if (a.t === 'tile') a.bitmap.close(); return }
    if (a.t === 'mesh') {
      mesh = a.mesh; meshMs = a.ms; picker = createPicker(mesh)
      if (gl) { gl.setMesh(mesh); if (facets.length) gl.setFacets(facets); /* 올린 뒤에는 화면 쪽 사본을 줄인다 */ mesh.levels.forEach((l, i) => { l.pos = new Float32Array(0); l.index = new Uint32Array(0); l.prov = new Uint32Array(0); l.seg = new Float32Array(0); l.pair = new Uint32Array(0); if (i) { l.ringPos = new Float32Array(0) } }) }
      draw(); o.onReady?.()
    } else if (a.t === 'height') { height = a.height; stale(); draw() }
    else {
      tile.ms += a.ms; tile.count++
      if (pending.get(a.key) === a.revision) pending.delete(a.key)
      const want = wanted.get(a.key)
      if (!want || engine !== 'canvas') a.bitmap.close()
      else { tilesAt.get(a.key)?.bitmap.close(); tilesAt.set(a.key, { bitmap: a.bitmap, scale: want.scale, x: want.x, y: want.y, used: performance.now(), revision: a.revision, stale: marks.some(([r, m]) => r > a.revision && (!m || touches(want, m))) }) }
      draw()
    }
  }
  // ----- 그리기 방식 -----
  function start(next: Engine) {
    gl?.dispose(); gl = null; ctx = null
    for (const t of tilesAt.values()) t.bitmap.close()
    tilesAt.clear(); wanted.clear(); pending.clear()
    // 한 그림판에는 한 가지 방식만 붙일 수 있어 새것으로 바꾼다
    const fresh = base.cloneNode() as HTMLCanvasElement
    current.replaceWith(fresh); current = fresh
    engine = next
    if (next === 'webgl') {
      try {
        gl = createGl(current, () => { if (!closed) { start('canvas'); resend(); o.onEngine?.('canvas', 'lost') } }, !probe.software)
        if (picture) gl.setImage(picture.bitmap, picture.box)
      } catch (e) { fail(String((e as Error).message || e)); start('canvas'); o.onEngine?.('canvas', 'error'); return }
    } else ctx = current.getContext('2d')
  }
  let current = base
  const choose = (e?: Engine | 'auto'): Engine => (e === 'canvas' ? 'canvas' : e === 'webgl' ? (probe.ok ? 'webgl' : 'canvas') : probe.ok && !probe.software ? 'webgl' : 'canvas')
  const wanted = new Map<string, Want>()
  // ----- 카메라 -----
  const ratio = () => Math.min(3, window.devicePixelRatio || 1)
  function lens(): Camera {
    const k = ratio(), w = Math.max(1, Math.round(host.clientWidth * k)), h = Math.max(1, Math.round(host.clientHeight * k))
    return { x: camera.x - box[0], y: camera.y - box[1], scale: Math.min(w / box[2], h / box[3]) * camera.zoom, width: w, height: h, ratio: k }
  }
  const tilted = () => (engine === 'webgl' && height && style?.tilt ? (style.tilt * Math.PI) / 180 : 0)
  const lift = (c: Camera, t: number) => ((style!.light.exaggerate * RISE * Math.max(box[2], box[3])) / 5000) * Math.sin(t) * c.scale
  const riseAt = (x: number, y: number) => { const z = heightAt(height!, x, y); return z > 0 ? z : 0 }
  /** 지도 좌표(원점 기준) → 기기 픽셀 */
  function project(c: Camera, x: number, y: number): [number, number] {
    const t = tilted(), sx = (x - c.x) * c.scale + c.width / 2, sy = (y - c.y) * c.scale * Math.cos(t) + c.height / 2
    return [sx, t ? sy - riseAt(x, y) * lift(c, t) : sy]
  }
  /** 기기 픽셀 → 지도 좌표(원점 기준). 3D에서는 앞쪽 비탈부터 맞는 곳을 찾는다 */
  function unproject(c: Camera, sx: number, sy: number): [number, number] {
    const t = tilted(), x = (sx - c.width / 2) / c.scale + c.x, at = (v: number) => (v - c.height / 2) / (c.scale * Math.cos(t)) + c.y
    if (t) { const k = lift(c, t); for (let v = sy + Math.ceil(maxRise(height!) * k); v > sy; v -= 1) if (v - riseAt(x, at(v)) * k <= sy) return [x, at(v)] }
    return [x, at(sy)]
  }
  // ----- 한 번 그리기 -----
  const draw = () => { if (!queued && !closed) queued = requestAnimationFrame(frame) }
  function frame() {
    queued = 0
    if (!mesh || !style || !host.clientWidth || !host.clientHeight) return
    const c = lens()
    if (gl) { try { gl.draw(style, height, c) } catch (e) { fail(String(e)); start('canvas'); resend(); o.onEngine?.('canvas', 'error') } finishWait() }
    else compose(c)
    write(c)
  }
  const finishWait = () => { const l = waiting; waiting = []; l.forEach((f) => f()) }
  // 선 굵기만큼 넉넉히 본다
  const touches = (t: { x: number; y: number; scale: number }, r: Rect) => { const g = 6 / t.scale; return t.x - g < r[2] && t.y - g < r[3] && t.x + TILE / t.scale + g > r[0] && t.y + TILE / t.scale + g > r[1] }
  const stale = (rects?: Rect[]) => {
    revision++
    if (rects) for (const r of rects) marks.push([revision, r]); else marks.length = 0, marks.push([revision, null])
    if (marks.length > 2000) marks.splice(0, marks.length, [revision, null])
    for (const t of tilesAt.values()) if (!rects || rects.some((r) => touches(t, r))) t.stale = true
  }
  function need(c: Camera, scale: number, x1: number, y1: number, x2: number, y2: number): Want[] {
    const size = TILE / scale, out: Want[] = []
    for (let y = Math.floor(Math.max(y1, -size * 0.1) / size); y * size < Math.min(y2, box[3] * 1.1); y++) for (let x = Math.floor(Math.max(x1, -size * 0.1) / size); x * size < Math.min(x2, box[2] * 1.1); x++) out.push({ key: scale.toPrecision(7) + '/' + x + '/' + y, scale, x: x * size, y: y * size })
    const d = (w: Want) => Math.hypot(w.x + size / 2 - c.x, w.y + size / 2 - c.y)
    return out.sort((a, b) => d(a) - d(b))
  }
  /** 이미 그린 칸을 옮기고 늘려 먼저 보여 주고, 모자란 칸은 일꾼에게 맡긴다 */
  function compose(c: Camera) {
    if (!ctx) return
    if (current.width !== c.width || current.height !== c.height) { current.width = c.width; current.height = c.height }
    // 확대하는 동안에는 마지막 배율의 칸을 늘려 쓰고, 멈추면 그 배율로 다시 그린다
    if (c.scale !== lastScale) { const first = !lastScale; lastScale = c.scale; clearTimeout(settled); if (!first) settled = window.setTimeout(() => { settled = 0; draw() }, 70); else settled = 0 }
    const x1 = c.x - c.width / 2 / c.scale, y1 = c.y - c.height / 2 / c.scale, x2 = x1 + c.width / c.scale, y2 = y1 + c.height / c.scale
    const whole = Math.min(1, c.width / c.ratio / box[2], c.height / c.ratio / box[3]) * 1, rough = need(c, whole, 0, 0, box[2], box[3]), sharp = settled ? [] : need(c, c.scale, x1, y1, x2, y2), now = performance.now()
    const missing = [...sharp, ...rough].filter((w, i, l) => { const t = tilesAt.get(w.key); return (!t || t.stale) && l.findIndex((q) => q.key === w.key) === i })
    const exact = new Set(sharp.map((w) => w.key)), keep = new Set([...exact, ...rough.map((w) => w.key)])
    // 맡긴 뒤에 바뀐 것이 없으면 다시 맡기지 않는다. 새로 맡기면 일꾼은 앞의 목록을 버린다
    if (missing.some((w) => !pending.has(w.key) || marks.some(([r, m]) => r > pending.get(w.key)! && (!m || touches(w, m))))) {
      wanted.clear(); pending.clear()
      for (const w of [...sharp, ...rough]) wanted.set(w.key, w)
      // 쉬지 않고 바뀌는 동안에도 모든 칸이 차례로 새로워지게, 그린 지 오래된 칸부터 맡긴다
      const old = (w: Want) => tilesAt.get(w.key)?.revision ?? -1
      missing.sort((a, b) => old(a) - old(b))
      for (const w of missing) pending.set(w.key, revision)
      send({ t: 'want', id, revision, size: TILE, ratio: c.ratio, tiles: missing })
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height)
    const show = [...tilesAt].filter(([, t]) => t.x < x2 && t.y < y2 && t.x + TILE / t.scale > x1 && t.y + TILE / t.scale > y1)
    const done = sharp.length > 0 && sharp.every((w) => tilesAt.has(w.key)), far = (s: number) => Math.abs(Math.log(s / c.scale))
    for (const [k, t] of show.sort((a, b) => far(b[1].scale) - far(a[1].scale))) {
      if (done && !exact.has(k)) continue
      const s = (TILE / t.scale) * c.scale, px = (t.x - x1) * c.scale, py = (t.y - y1) * c.scale
      if (exact.has(k)) ctx.drawImage(t.bitmap, Math.round(px), Math.round(py)) // 배율이 같으면 점 하나까지 맞춘다
      else { ctx.clearRect(px, py, s, s); ctx.drawImage(t.bitmap, px, py, s, s) }
      t.used = now
    }
    // 칸은 화면 두 장 남짓만 지닌다
    const room = Math.max(24, Math.ceil((c.width * c.height) / (TILE * TILE)) * 3)
    if (tilesAt.size > room) for (const [k, t] of [...tilesAt].sort((a, b) => a[1].used - b[1].used)) { if (tilesAt.size <= room) break; if (!keep.has(k)) { t.bitmap.close(); tilesAt.delete(k) } }
    if (!settled && !missing.length) finishWait()
  }
  // ----- 이름표 -----
  const widths = new Map<string, number>()
  function write(c: Camera) {
    if (text.width !== c.width || text.height !== c.height) { text.width = c.width; text.height = c.height }
    const g = text.getContext('2d')!, k = c.ratio
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height)
    if (!labels.length) { placed = []; return }
    g.scale(k, k); g.textBaseline = 'middle'; g.lineJoin = 'round'
    const font = (s: number, bold: boolean) => `${bold ? '700 ' : ''}${s.toFixed(1)}px ${look.font}`
    const key = [camera.x, camera.y, c.scale, c.width, c.height, style?.tilt, labelRevision].join()
    if (key !== placedAt) {
      placedAt = key
      const measure = (t: string, s: number, bold: boolean) => { const m = (bold ? 'b' : 'n') + t; let w = widths.get(m); if (w === undefined) { if (widths.size > 20000) widths.clear(); g.font = font(20, bold); widths.set(m, (w = g.measureText(t).width / 20)) } return w * s }
      placed = placeLabels(labels, { toScreen: (x, y) => { const p = project(c, x, y); return [p[0] / k, p[1] / k] }, scale: c.scale / k, width: c.width / k, height: c.height / k, measure })
    }
    for (const l of placed) {
      const bold = l.kind === 'country', city = l.kind === 'city'
      g.font = font(l.size, bold); g.textAlign = city ? 'left' : 'center'; g.strokeStyle = look.halo; g.lineWidth = bold ? 4 : 3; g.fillStyle = bold || city ? look.color : look.dim
      if (city) { g.beginPath(); if (l.capital) g.rect(l.sx - 3.5, l.sy - 3.5, 7, 7); else g.arc(l.sx, l.sy, 2.8, 0, 7); g.stroke(); g.fill() }
      g.strokeText(l.text, l.sx + (city ? 8 : 0), l.sy); g.fillText(l.text, l.sx + (city ? 8 : 0), l.sy)
    }
  }
  let labelRevision = 0
  const watch = new ResizeObserver(() => draw())
  watch.observe(host)
  start(choose(o.engine)); hire()

  return {
    get engine() { return engine! }, get ready() { return !!mesh && !!style }, probe, get mesh() { return mesh }, get height() { return height }, get placed() { return placed as readonly Placed[] }, errors,
    /** 지도를 바꾼다. null이면 비운다. 이전 지도의 그림 · 버퍼 · 칸은 바로 놓아 준다 */
    setMap(shapes: Shape[] | null, viewBox: number[] = [0, 0, 1, 1]) {
      id++; revision++; mesh = null; picker = null; style = null; height = null; ground = null; facets = new Uint16Array(0); labels = []; labelRevision++; placed = []; lastScale = 0; marks.length = 0; pending.clear(); clearTimeout(settled); settled = 0
      for (const t of tilesAt.values()) t.bitmap.close()
      tilesAt.clear(); wanted.clear(); gl?.setMesh(null); box = viewBox
      ctx?.clearRect(0, 0, current.width, current.height); text.getContext('2d')!.clearRect(0, 0, text.width, text.height)
      source = shapes ? { shapes: shapes.map((s) => ({ key: '', tag: s.tag, attrs: { ...s.attrs } })), viewBox } : null
      if (source) resend(); else finishWait()
    },
    /** changed: 색만 바뀐 프로빈스. 적으면 그 둘레만 다시 그린다 */
    setStyle(next: Style, belongs: Uint16Array | null, changed?: number[]) {
      style = next
      if (belongs) { facets = belongs as Uint16Array<ArrayBuffer>; if (gl && mesh) gl.setFacets(belongs) }
      if (engine === 'canvas') {
        send({ t: 'style', style: next, facets: belongs })
        if (changed && mesh && changed.length && changed.length < 400) stale(changed.map((i) => Array.from(mesh!.sites.subarray(i * 7, i * 7 + 4)) as Rect))
        else stale()
      }
      draw()
    },
    setCamera(x: number, y: number, zoom: number) { camera = { x, y, zoom }; draw() },
    setElevation(values: Float32Array | null, grid: Height | null = null) { ground = values || grid ? { values, height: grid } : null; if (source) send({ t: 'elevation', id, values, height: grid, longest: engine === 'webgl' ? 1536 : 1024 }) },
    setImage(bitmap: ImageBitmap | null, at: [number, number, number, number] = [0, 0, 0, 0]) { if (picture && picture.bitmap !== bitmap) picture.bitmap.close(); picture = bitmap ? { bitmap, box: at } : null; if (gl) { gl.setImage(bitmap, at); draw() } else void sendImage().then(draw) },
    setLabels(list: Label[], s?: LabelStyle) { labels = list; if (s) { if (s.font !== look.font) widths.clear(); look = s } labelRevision++; draw() },
    setEngine(e: Engine | 'auto') { const next = choose(e); if (next === engine) return; id++; lastScale = 0; mesh = null; picker = null; height = null; start(next); hire(); resend() },
    /** 화면 좌표(그림판 왼쪽 위 기준 CSS 픽셀)의 프로빈스 번호. 없으면 -1 */
    pick(px: number, py: number) { if (!picker) return -1; const c = lens(), [x, y] = unproject(c, px * c.ratio, py * c.ratio); return picker.at(x + box[0], y + box[1]) },
    at: (x: number, y: number) => picker?.at(x, y) ?? -1,
    /** 프로빈스의 네모 (지도 좌표) x1 y1 x2 y2 */
    boxOf(i: number): number[] | null { const s = mesh?.sites.subarray(i * 7, i * 7 + 4); return s?.length ? [s[0] + box[0], s[1] + box[1], s[2] + box[0], s[3] + box[1]] : null },
    toMap(px: number, py: number): [number, number] { const c = lens(), p = unproject(c, px * c.ratio, py * c.ratio); return [p[0] + box[0], p[1] + box[1]] },
    redraw: draw,
    /** 지금 상태가 선명하게 그려지면 끝난다 */
    settled: () => new Promise<void>((r) => { if (!source || !host.clientWidth) return r(); waiting.push(r); draw() }),
    stats: () => ({ engine, gpu: probe.name, software: probe.software, mesh: Math.round(meshMs), provinces: mesh?.count ?? 0, tiles: tilesAt.size, tileMs: tile.count ? +(tile.ms / tile.count).toFixed(1) : 0, ...(gl ? { gl: gl.stats() } : {}) }),
    dispose() {
      closed = true; watch.disconnect(); cancelAnimationFrame(queued); clearTimeout(settled); stop(); gl?.dispose(); picture?.bitmap.close(); picture = null
      for (const t of tilesAt.values()) t.bitmap.close()
      tilesAt.clear(); current.remove(); text.remove(); mesh = null; source = null; picker = null; finishWait()
    },
  }
}
export type MapView = ReturnType<typeof createView>
export const paintSize = PAINT
