// 세계 메이커의 지도. 격자 전체를 그리지 않고 화면 화소마다 칸 하나를 찾아 칠한다 — 지도가 커도 그리는 시간이 같다
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { City, World } from './core/worldforge'

export const LAYERS = ['country', 'region', 'state', 'terrain', 'height', 'climate', 'rain', 'basin', 'land', 'people', 'resource', 'origin', 'id', 'picture'] as const
export type LayerId = (typeof LAYERS)[number]
export interface Camera { x: number; y: number; zoom: number }
export interface Picture { w: number; h: number; rgba: Uint8ClampedArray<ArrayBuffer> }
export interface PaintSet { world: World; layer: LayerId; picked: Set<string>; dark: boolean; terrain: Record<string, string>; elevation: (m: number | null) => string; resource: string; picture: Picture | null; lines: boolean; rivers: boolean; cities: boolean }
const hex = (c: string) => parseInt(c.slice(1), 16)
const pack = (c: number) => 0xff000000 | ((c & 255) << 16) | (c & 0xff00) | (c >> 16)
const GROUNDS = ['', 'plains', 'forest', 'hills', 'mountain', 'plateau', 'desert', 'wetland', 'farmland', 'urban', 'ice', 'water', 'ocean']
export const CLIMATE_COLORS: Record<string, string> = { tropical: '#2f8f57', arid: '#dcbf7d', temperate: '#8dbb5c', continental: '#6c9ab0', polar: '#e6eef2' }
export const LAND_COLORS = ['#5c6068', '#8fa86a', '#2f5f86', '#58a5c4']
const ramp = (t: number, a: number[], b: number[]) => (Math.round(a[0] + (b[0] - a[0]) * t) << 16) | (Math.round(a[1] + (b[1] - a[1]) * t) << 8) | Math.round(a[2] + (b[2] - a[2]) * t)
/** 이웃한 구역이 갈라져 보이게 하는 표시색. 식별색과는 따로 정한다 */
export const tint = (n: number) => { const h = (n * 137.508) % 360, s = 0.36, l = 0.46 + (n % 3) * 0.07, f = (k: number) => { const t = (k + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(t - 3, 9 - t, 1)))) }; return (f(0) << 16) | (f(8) << 8) | f(4) }

/** 칸마다 칠할 색을 만드는 함수. 프로빈스 값은 미리 표로 만든다 */
export function colorist(o: PaintSet): (i: number) => number {
  const { world: W, layer, dark } = o, none = pack(dark ? 0x2b3038 : 0xc9cdd3), sea = pack(dark ? 0x1b2b3b : 0xb9cbd9), P = W.provinces, table = new Uint32Array(P.length + 1)
  const byProvince = (f: (p: World['provinces'][number], i: number) => number | null) => { table[0] = none; P.forEach((p, i) => { const c = f(p, i); table[i + 1] = c === null ? (p.kind === 'land' ? none : sea) : pack(c) }); return (i: number) => (W.label[i] ? table[W.label[i]] : W.land[i] === 2 || W.land[i] === 3 ? sea : none) }
  if (layer === 'land') { const c = LAND_COLORS.map((x) => pack(hex(x))); return (i) => c[W.land[i]] }
  if (layer === 'id') return byProvince((p) => hex(p.rgb))
  if (layer === 'country') { const c = new Map(W.countries.map((x) => [x.id, hex(x.color)])); return byProvince((p) => (p.kind === 'land' && p.country ? c.get(p.country) ?? null : null)) }
  if (layer === 'state' || layer === 'region' || layer === 'basin') {
    const states = new Map(W.states.map((s) => [s.id, s])), list = layer === 'state' ? W.states : layer === 'region' ? W.regions : W.basins, n = new Map<string, number>(list.map((u, i) => [u.id, 'color' in u && u.color ? hex(u.color as string) : tint(i)]))
    return byProvince((p) => { const s = p.state ? states.get(p.state) : undefined, id = layer === 'basin' ? p.basin : layer === 'state' ? (s?.bare ? undefined : p.state) : s?.region; return p.kind === 'land' && id ? n.get(id) ?? null : null })
  }
  if (layer === 'terrain') {
    const c = GROUNDS.map((g) => (g ? pack(hex(W.palette[g] || o.terrain[g] || '#808080')) : none)), own = P.map((p) => (p.terrain ? c[GROUNDS.indexOf(p.terrain)] ?? none : 0)), cells = W.origin.ground !== 'none'
    // 사람이 정한 프로빈스는 그 값으로, 나머지는 칸의 지형으로
    return (i) => { const l = W.label[i], p = l ? P[l - 1] : null; if (p && own[l - 1] && (!cells || !p.made?.terrain)) return own[l - 1]; return cells && W.ground[i] ? c[W.ground[i]] : (l && own[l - 1]) || (W.land[i] === 2 ? c[12] : W.land[i] === 3 ? c[11] : none) }
  }
  if (layer === 'height') { const c = new Uint32Array(481); for (let k = 0; k <= 480; k++) c[k] = pack(hex(o.elevation(-12000 + k * 50))); return (i) => { const z = W.elevation[i]; return z === -32768 ? none : c[Math.max(0, Math.min(480, z < 0 ? Math.min(239, Math.floor(z / 50) + 240) : Math.floor(z / 50) + 240))] } }
  if (layer === 'climate') { const ids = ['', 'tropical', 'arid', 'temperate', 'continental', 'polar'], c = ids.map((x) => (x ? pack(hex(CLIMATE_COLORS[x])) : none)), own = P.map((p) => (p.climate && !p.made?.climate ? c[ids.indexOf(p.climate)] ?? pack(tint(p.climate.length)) : 0)); return (i) => (W.land[i] !== 1 ? sea : (W.label[i] && own[W.label[i] - 1]) || c[W.climate[i]]) }
  if (layer === 'rain') { const c = Array.from({ length: 33 }, (_, k) => pack(ramp(Math.sqrt(k / 32), [222, 200, 150], [22, 84, 128]))); return (i) => (W.land[i] !== 1 ? sea : c[Math.min(32, W.rain[i] >> 7)]) }
  if (layer === 'origin') { const real = pack(0x3c8d5a), made = pack(0xc08a3e); return (i) => (W.elevation[i] === -32768 ? none : W.real[i] ? real : made) }
  if (layer === 'people') { const v = P.map((p) => p.population), top = Math.log10(1 + Math.max(1, ...v.map((x) => x ?? 0))); return byProvince((p, i) => (p.kind !== 'land' || v[i] === undefined ? null : ramp(Math.max(0, (Math.log10(1 + v[i]!) / top - 0.45) / 0.55), [238, 226, 190], [140, 40, 50]))) }
  if (layer === 'resource') { const v = P.map((p) => p.resources?.[o.resource] ?? 0), top = Math.max(1e-9, ...v); return byProvince((p, i) => (p.kind !== 'land' ? null : v[i] ? ramp(0.15 + 0.85 * Math.sqrt(v[i] / top), [225, 218, 190], [98, 52, 120]) : null)) }
  const p = o.picture
  if (p) { const d = new Uint32Array(p.rgba.buffer); return (i) => { const x = (((i % W.w) / W.w) * p.w) | 0, y = (((i / W.w) | 0) / W.h * p.h) | 0; return d[y * p.w + x] || none } }
  return () => none
}
export interface Hit { cell: number; x: number; y: number; key: string | null }
export interface CanvasProps extends PaintSet {
  label: string
  /** 선택 · 붓 · 점 찍기 · 선 긋기 */
  tool: 'pick' | 'brush' | 'point' | 'line'
  size: number
  focus: { keys: string[]; n: number }
  onPick(key: string | null, add: boolean): void
  onStroke(cells: Int32Array): void
  onPoint(at: Hit): void
  onLine(points: number[]): void
  onHover(at: Hit | null): void
  lang: string; fitText: string; inText: string; outText: string
}
export function WorldCanvas(o: CanvasProps) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), [size, setSize] = useState({ w: 800, h: 500 }), [cam, setCam] = useState<Camera | null>(null), [, tick] = useState(0)
  const W = o.world, fit = Math.min(size.w / W.w, size.h / W.h) * 0.96, home: Camera = { x: W.w / 2, y: W.h / 2, zoom: fit }, view = cam ?? home
  const live = useRef({ o, view, size, fit }); live.current = { o, view, size, fit }
  const drag = useRef<{ x: number; y: number; cam: Camera; moved: boolean; pan: boolean } | null>(null), stroke = useRef<Set<number> | null>(null), last = useRef<[number, number] | null>(null), line = useRef<number[]>([]), mouse = useRef<[number, number] | null>(null)
  useLayoutEffect(() => { const el = box.current!, f = () => setSize({ w: Math.max(50, el.clientWidth), h: Math.max(50, el.clientHeight) }), r = new ResizeObserver(f); f(); r.observe(el); return () => r.disconnect() }, [])
  useEffect(() => setCam(null), [W.w, W.h])
  useEffect(() => { line.current = [] }, [o.tool])
  useEffect(() => {
    if (!o.focus.keys.length) return
    const want = new Set(o.focus.keys.map((k) => W.provinces.findIndex((p) => p.key === k) + 1)); let a = W.w, b = W.h, c = 0, d = 0
    for (let i = 0; i < W.label.length; i++) if (want.has(W.label[i])) { const x = i % W.w, y = (i / W.w) | 0; a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); d = Math.max(d, y) }
    if (c < a) return
    setCam({ x: (a + c) / 2, y: (b + d) / 2, zoom: Math.max(fit, Math.min(24, Math.min(size.w / (c - a + 1), size.h / (d - b + 1)) * 0.4)) })
  }, [o.focus.n])

  // ----- 그리기 -----
  useEffect(() => {
    const el = canvas.current!, k = Math.min(2, window.devicePixelRatio || 1), w = Math.round(size.w * k), h = Math.round(size.h * k)
    if (el.width !== w || el.height !== h) { el.width = w; el.height = h }
    const id = requestAnimationFrame(() => {
      const ctx = el.getContext('2d')!, img = ctx.createImageData(w, h), px = new Uint32Array(img.data.buffer), paint = colorist(o), z = view.zoom * k, x0 = view.x - w / 2 / z, y0 = view.y - h / 2 / z, xs = new Int32Array(w + 1), picked = new Uint8Array(W.provinces.length + 1), edge = o.dark ? 0.55 : 0.6
      W.provinces.forEach((p, i) => { if (o.picked.has(p.key)) picked[i + 1] = 1 })
      for (let x = 0; x <= w; x++) { const c = Math.floor(x0 + x / z); xs[x] = c >= 0 && c < W.w ? c : -1 }
      const shade = (c: number, f: number) => (0xff000000 | (((c >> 16) & 255) * f) << 16 | (((c >> 8) & 255) * f) << 8 | ((c & 255) * f)) >>> 0
      const light = (c: number) => (0xff000000 | (((c >> 16) & 255) * 0.45 + 255 * 0.55) << 16 | (((c >> 8) & 255) * 0.45 + 255 * 0.55) << 8 | ((c & 255) * 0.45 + 120 * 0.55)) >>> 0
      const groups = o.layer === 'country' || o.layer === 'state' || o.layer === 'region' ? W.provinces.map((p) => (o.layer === 'country' ? p.country : p.state) ?? '') : null
      for (let y = 0; y < h; y++) {
        const r = Math.floor(y0 + y / z), below = Math.floor(y0 + (y + 1) / z)
        if (r < 0 || r >= W.h) continue
        for (let x = 0; x < w; x++) {
          const c = xs[x]
          if (c < 0) continue
          const i = r * W.w + c, l = W.label[i], a = xs[x + 1] < 0 ? l : W.label[r * W.w + xs[x + 1]], b = below < W.h ? W.label[below * W.w + c] : l
          let v = paint(i)
          if (picked[l]) v = light(v)
          if (o.lines && (a !== l || b !== l)) { const n = a !== l ? a : b, hard = groups && l && n && groups[l - 1] !== groups[n - 1]; v = picked[l] !== picked[n] ? 0xff00d7ff : shade(v, hard ? edge * 0.5 : edge) }
          px[y * w + x] = v
        }
      }
      ctx.putImageData(img, 0, 0)
      ctx.setTransform(z, 0, 0, z, -x0 * z, -y0 * z)
      if (o.rivers) {
        ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = o.dark ? '#6fb4e0' : '#2c6ea3'
        for (const q of W.rivers) { ctx.lineWidth = Math.max(0.7, 0.6 + q.flow * 2.6) * k / z; ctx.beginPath(); for (let i = 0; i < q.points.length; i += 2) if (i && Math.abs(q.points[i] - q.points[i - 2]) < W.w / 2) ctx.lineTo(q.points[i], q.points[i + 1]); else ctx.moveTo(q.points[i], q.points[i + 1]); ctx.stroke() }
      }
      if (line.current.length) { ctx.lineWidth = (2 * k) / z; ctx.strokeStyle = '#ffd700'; ctx.beginPath(); const p = line.current; for (let i = 0; i < p.length; i += 2) if (i) ctx.lineTo(p[i], p[i + 1]); else ctx.moveTo(p[i], p[i + 1]); if (mouse.current) ctx.lineTo(...mouse.current); ctx.stroke() }
      if (o.cities) drawCities(ctx, W.cities, o.lang, k / z, view.zoom / fit, o.dark, getComputedStyle(box.current!).fontFamily)
      if (stroke.current) { ctx.fillStyle = 'rgba(255, 215, 0, .55)'; for (const i of stroke.current) ctx.fillRect(i % W.w, (i / W.w) | 0, 1, 1) }
      if (o.tool === 'brush' && mouse.current) { ctx.lineWidth = (1.5 * k) / z; ctx.strokeStyle = '#ffd700'; ctx.beginPath(); ctx.arc(mouse.current[0], mouse.current[1], Math.max(0.5, o.size / 2), 0, Math.PI * 2); ctx.stroke() }
      ctx.setTransform(1, 0, 0, 1, 0, 0)
    })
    return () => cancelAnimationFrame(id)
  })

  // ----- 마우스 -----
  const where = (e: { clientX: number; clientY: number }): [number, number] => { const r = canvas.current!.getBoundingClientRect(), v = live.current.view; return [v.x + (e.clientX - r.left - r.width / 2) / v.zoom, v.y + (e.clientY - r.top - r.height / 2) / v.zoom] }
  const hit = ([x, y]: [number, number]): Hit | null => { const a = Math.floor(x), b = Math.floor(y); if (a < 0 || b < 0 || a >= W.w || b >= W.h) return null; const cell = b * W.w + a, l = W.label[cell]; return { cell, x, y, key: l ? W.provinces[l - 1].key : null } }
  const dab = (to: [number, number]) => {
    const s = stroke.current!, from = last.current ?? to, n = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / Math.max(1, o.size / 3))), r = o.size / 2
    for (let k = 0; k <= n; k++) { const x = from[0] + ((to[0] - from[0]) * k) / n, y = from[1] + ((to[1] - from[1]) * k) / n; for (let b = Math.floor(y - r); b <= y + r; b++) for (let a = Math.floor(x - r); a <= x + r; a++) if (a >= 0 && b >= 0 && a < W.w && b < W.h && (o.size <= 1 ? a === Math.floor(x) && b === Math.floor(y) : (a + 0.5 - x) ** 2 + (b + 0.5 - y) ** 2 <= r * r)) s.add(b * W.w + a) }
    last.current = to
  }
  const clampCam = (c: Camera): Camera => ({ zoom: c.zoom, x: Math.max(0, Math.min(W.w, c.x)), y: Math.max(0, Math.min(W.h, c.y)) })
  const scale = (by: number, at?: [number, number]) => { const v = live.current.view, f = live.current.fit, zoom = Math.max(f * 0.8, Math.min(40, v.zoom * by)), p = at ?? [v.x, v.y]; setCam(clampCam({ zoom, x: p[0] - ((p[0] - v.x) * v.zoom) / zoom, y: p[1] - ((p[1] - v.y) * v.zoom) / zoom })) }
  useEffect(() => { const el = canvas.current!, f = (e: WheelEvent) => { e.preventDefault(); scale(Math.exp(-e.deltaY * 0.0016), where(e)) }; el.addEventListener('wheel', f, { passive: false }); return () => el.removeEventListener('wheel', f) }, [W])
  const endLine = () => { const p = line.current; line.current = []; if (p.length >= 4) o.onLine(p); tick((n) => n + 1) }
  return <div className="wf-canvas" ref={box} data-tool={o.tool}>
    <canvas ref={canvas} tabIndex={0} aria-label={o.label} style={{ width: size.w, height: size.h }}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        const step = 60 / view.zoom, go: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
        if (go[e.key]) { e.preventDefault(); setCam(clampCam({ ...view, x: view.x + go[e.key][0], y: view.y + go[e.key][1] })) } else if (e.key === '+' || e.key === '=') scale(1.3); else if (e.key === '-') scale(1 / 1.3); else if (e.key === '0') setCam(null)
        else if (o.tool === 'line' && e.key === 'Enter') endLine(); else if (e.key === 'Escape') { line.current = []; o.onPick(null, false); tick((n) => n + 1) }
      }}
      onPointerDown={(e) => {
        e.currentTarget.focus({ preventScroll: true }); e.currentTarget.setPointerCapture(e.pointerId)
        const p = where(e)
        if (e.button === 0 && o.tool === 'brush' && !e.altKey) { stroke.current = new Set(); last.current = null; dab(p); tick((n) => n + 1) } else drag.current = { x: e.clientX, y: e.clientY, cam: view, moved: false, pan: e.button !== 0 }
      }}
      onPointerMove={(e) => {
        const p = where(e); mouse.current = p
        if (stroke.current) { dab(p); tick((n) => n + 1) } else if (drag.current) { const d = drag.current; if (d.moved || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) { d.moved = true; setCam(clampCam({ ...d.cam, x: d.cam.x - (e.clientX - d.x) / d.cam.zoom, y: d.cam.y - (e.clientY - d.y) / d.cam.zoom })) } } else if (o.tool !== 'pick') tick((n) => n + 1)
        o.onHover(hit(p))
      }}
      onPointerUp={(e) => {
        const d = drag.current, s = stroke.current, p = where(e); drag.current = null
        if (s) { stroke.current = null; if (s.size) o.onStroke(Int32Array.from(s).sort()); tick((n) => n + 1); return }
        if (!d || d.moved || d.pan) return
        const h = hit(p)
        if (o.tool === 'line') { if (h) { line.current.push(Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10); tick((n) => n + 1) } } else if (o.tool === 'point') { if (h) o.onPoint(h) } else o.onPick(h?.key ?? null, e.shiftKey || e.ctrlKey || e.metaKey)
      }}
      onDoubleClick={() => { if (o.tool === 'line') endLine() }}
      onPointerCancel={() => { drag.current = null; stroke.current = null; tick((n) => n + 1) }}
      onPointerLeave={() => { mouse.current = null; o.onHover(null); if (o.tool !== 'pick') tick((n) => n + 1) }} />
    <div className="wf-zoom">
      <button type="button" className="scn-btn" aria-label={o.outText} title={o.outText} onClick={() => scale(1 / 1.4)}>−</button>
      <output>{Math.round((view.zoom / fit) * 100)}%</output>
      <button type="button" className="scn-btn" aria-label={o.inText} title={o.inText} onClick={() => scale(1.4)}>+</button>
      <button type="button" className="scn-btn" onClick={() => setCam(null)}>{o.fitText}</button>
    </div>
  </div>
}
function drawCities(ctx: CanvasRenderingContext2D, cities: City[], lang: string, u: number, zoom: number, dark: boolean, font: string) {
  const list = [...cities].sort((a, b) => Number(!!b.capital) - Number(!!a.capital) || b.population - a.population), room: [number, number, number, number][] = []
  ctx.font = `${12 * u}px ${font}`; ctx.textBaseline = 'middle'
  list.forEach((c, i) => {
    const r = (c.capital ? 4 : 2.6) * u
    ctx.fillStyle = dark ? '#fff' : '#111'; ctx.strokeStyle = dark ? '#000' : '#fff'; ctx.lineWidth = 1.4 * u
    ctx.beginPath(); if (c.capital) ctx.rect(c.x - r, c.y - r, r * 2, r * 2); else ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.stroke(); ctx.fill()
    if (i > 24 * zoom) return
    // 겹치는 이름은 적지 않는다. 확대하면 나온다
    const name = c.names?.[lang === 'kr' ? 'ko' : lang] || c.name, w = ctx.measureText(name).width, b: [number, number, number, number] = [c.x + 7 * u, c.y - 8 * u, c.x + 7 * u + w, c.y + 8 * u]
    if (room.some((q) => q[0] < b[2] && q[2] > b[0] && q[1] < b[3] && q[3] > b[1])) return
    room.push(b); ctx.lineWidth = 3 * u; ctx.strokeText(name, b[0], c.y); ctx.fillText(name, b[0], c.y)
  })
}
