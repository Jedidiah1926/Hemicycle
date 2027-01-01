// 세계 제작 엔진(js/world-forge.js)에 일을 맡기는 쪽. 무거운 일은 Worker에서 돌고, 취소하면 Worker를 끝낸다.
// 결과가 다 온 뒤에만 세계를 바꾸므로 실패하거나 취소해도 지금 지도는 그대로다.
import type * as Forge from './core/worldforge'
import type { Reply } from './core/worldforge/worker'
import type { Done } from './core/worldforge/ops'

export type ForgeLib = typeof Forge & { serve(port: unknown): void }
type World = Forge.World
export interface Task<T = Done> { result: Promise<T>; cancel(): void }
export class Stopped extends Error { constructor() { super('stopped') } }
type Extension = (forge: ForgeLib) => void

/** source는 js/world-forge.js의 hemiForgeSource. 확장팩은 extend로 생성기를 더한다 — 화면과 Worker 양쪽에 같은 함수가 들어간다 */
export function forgeEngine(source: () => ForgeLib, lib: ForgeLib) {
  const extras: Extension[] = []
  let worker: Worker | null = null, url = '', stop: (() => void) | null = null, direct = false
  const boot = () => {
    if (!url) url = URL.createObjectURL(new Blob([`const F = (${source})();\n`, ...extras.map((f) => `(${f})(F);\n`), 'F.serve(self);'], { type: 'text/javascript' }))
    return new Worker(url)
  }
  const drop = () => { worker?.terminate(); worker = null }
  function run(op: string, world: World | null, args: Record<string, unknown> = {}, progress: (done: number, stage: string) => void = () => {}): Task {
    stop?.()
    let ended = false
    const result = new Promise<Done>((resolve, reject) => {
      const end = () => { ended = true; stop = null }
      stop = () => { if (ended) return; end(); drop(); reject(new Stopped()) }
      if (direct) { void lib.runOp(op, world, args, (d, s) => progress(d, s ?? '')).then((v) => { if (!ended) { end(); resolve(v) } }, (e) => { if (!ended) { end(); reject(e) } }); return }
      try { worker ??= boot() } catch { direct = true; end(); run(op, world, args, progress).result.then(resolve, reject); return }
      const w = worker
      w.onmessage = (e: MessageEvent<Reply>) => {
        if (ended) return
        const m = e.data
        if (m.type === 'progress') return progress(m.done, m.stage)
        end()
        if (m.type === 'error') return reject(Object.assign(new lib.ForgeError(m.code, m.values), { text: m.text }))
        const v = m.value as Done
        if (v.world && world) for (const k of m.same) (v.world as unknown as Record<string, unknown>)[k] = world[k as keyof World]
        resolve(v)
      }
      w.onerror = (e) => { e.preventDefault(); if (ended) return; end(); drop(); reject(Object.assign(new lib.ForgeError('memory'), { text: e.message })) }
      w.postMessage({ op, args, world })
    })
    return { result, cancel: () => stop?.() }
  }
  return {
    lib, run,
    get busy() { return !!stop },
    extend(f: Extension) { f(lib); extras.push(f); if (url) URL.revokeObjectURL(url); url = ''; if (!stop) drop() },
    close() { stop?.(); drop(); if (url) URL.revokeObjectURL(url); url = '' },
  }
}
export type Engine = ReturnType<typeof forgeEngine>

// ----- SVG -----
/** 그림 파일의 도형만 꺼낸다. 스크립트와 꾸밈은 버리고, 부모의 변환을 도형에 이어 적는다 */
export function readDrawing(text: string, lib: ForgeLib) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml'), svg = doc.documentElement
  if (doc.querySelector('parsererror') || svg.localName !== 'svg') throw new lib.ForgeError('badSvg')
  const box = (svg.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number), num = (k: string) => parseFloat(svg.getAttribute(k) ?? '')
  const frame = (box.length === 4 && box.every(Number.isFinite) && box[2] > 0 && box[3] > 0 ? box : [0, 0, num('width'), num('height')]) as [number, number, number, number]
  if (!(frame[2] > 0 && frame[3] > 0)) throw new lib.ForgeError('svgSize')
  const KEEP = ['d', 'points', 'cx', 'cy', 'r', 'x', 'y', 'width', 'height', 'rx', 'ry'], skip = 'defs,clipPath,mask,symbol,pattern,marker,metadata', shapes: { key: string; tag: string; attrs: Record<string, string> }[] = [], names: Record<string, string> = {}, used = new Set<string>()
  for (const el of svg.querySelectorAll('path,polygon,rect,circle,ellipse')) {
    if (el.closest(skip)) continue
    const style = el.getAttribute('style') ?? ''
    // 칠하지 않은 선은 지역이 아니다
    if (/(^|;)\s*display\s*:\s*none/.test(style) || el.getAttribute('display') === 'none' || el.getAttribute('fill') === 'none' || /(^|;)\s*fill\s*:\s*none/.test(style)) continue
    const attrs: Record<string, string> = {}, chain: string[] = []
    for (const k of KEEP) { const v = el.getAttribute(k); if (v !== null) attrs[k] = v }
    if (el.localName === 'path' ? !/[Zz]/.test(attrs.d ?? '') : el.localName === 'polygon' ? !attrs.points : false) continue
    for (let p: Element | null = el; p && p !== svg; p = p.parentElement) { const t = p.getAttribute('transform'); if (t) chain.unshift(t) }
    if (chain.length) attrs.transform = chain.join(' ')
    attrs['fill-rule'] = el.getAttribute('fill-rule') ?? 'nonzero'
    const label = el.getAttribute('inkscape:label') || el.querySelector('title')?.textContent?.trim() || el.getAttribute('data-name') || ''
    let key = (el.id || label || 'svg_' + (shapes.length + 1)).slice(0, 100)
    while (used.has(key)) key += '_'
    used.add(key); shapes.push({ key, tag: el.localName, attrs })
    if (label) names[key] = label.slice(0, 80)
  }
  if (!shapes.length) throw new lib.ForgeError('noPolygons')
  return { shapes, frame, names }
}
