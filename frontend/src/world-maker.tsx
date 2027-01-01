// 세계 메이커의 화면 (world.html). 왼쪽 열한 단계, 가운데 지도, 오른쪽 그 단계의 도구.
// 계산은 모두 js/world-forge.js가 한다. 여기서는 세계를 새것으로 갈아 끼우고 되돌리기를 기록한다.
import { useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import type { City, Country, Province, Unit, World } from './core/worldforge'
import type { Seen } from './core/worldforge/files'
import type { Issue } from './core/worldforge/validate'
import { CLIMATE_COLORS, LAND_COLORS, LAYERS, WorldCanvas, type Hit, type LayerId, type Picture } from './world-canvas'
import { Stopped, type Engine } from './world-maker-engine'

type T = (key: string, vars?: Record<string, string | number>) => string
const K = 'maker.worldforge.'
export interface WorldMakerProps {
  t: T; lang: string; has(key: string): boolean
  engine: Engine
  world: World | null; name: string
  terrain: Record<string, string>; elevation(m: number | null): string
  dark: boolean
  /** 고른 파일을 엔진이 읽을 수 있는 모양으로 */
  parse(files: File[]): Promise<unknown[]>
  owns(dlc: string): boolean
  onChange(world: World, name: string): void
  confirm(text: string): Promise<boolean>
  alert(text: string): void
  /** 만든 파일을 내려받는다 */
  saveAs(what: 'map' | 'world' | 'table', data: unknown, name: string): Promise<void> | void
  openMap(map: unknown): Promise<void>
  makeScenario(map: unknown): Promise<void>
}
export const WORLD_STEPS = ['file', 'land', 'provinces', 'admin', 'height', 'water', 'ground', 'countries', 'people', 'check', 'export'] as const
type Step = (typeof WORLD_STEPS)[number]
const STEP_LAYER: Record<Step, LayerId> = { file: 'terrain', land: 'land', provinces: 'id', admin: 'state', height: 'height', water: 'climate', ground: 'terrain', countries: 'country', people: 'people', check: 'country', export: 'country' }
const GROUNDS = ['plains', 'forest', 'hills', 'mountain', 'plateau', 'desert', 'wetland', 'farmland', 'urban', 'ice', 'water', 'ocean'], CLIMATES = ['tropical', 'arid', 'temperate', 'continental', 'polar'], GOODS = ['crops', 'coal', 'oil', 'gas', 'iron', 'metals', 'rare']

// ----- 작은 칸 -----
function Num({ value, set, label, min, max, step = 'any', place, bare, unit, hint }: { value: number | undefined; set(v: number | undefined): void; label: string; min?: number; max?: number; step?: number | 'any'; place?: string; bare?: boolean; unit?: string; hint?: string }) {
  const shown = value === undefined ? '' : String(value), [draft, edit] = useState(shown)
  useEffect(() => edit(shown), [shown])
  const done = () => { if (draft === shown) return; const n = Number(draft); if (draft.trim() === '') return set(undefined); if (!Number.isFinite(n)) return edit(shown); const v = Math.max(min ?? -Infinity, Math.min(max ?? Infinity, n)); edit(String(v)); set(v) }
  const input = <input className="scn-in wf-num" type="number" step={step} min={min} max={max} placeholder={place} value={draft} aria-label={label} onChange={(e) => edit(e.target.value)} onBlur={done} onKeyDown={(e) => e.key === 'Enter' && done()} />
  return bare ? input : <label className="wf-field" title={hint}><span className="scn-lab">{label}</span><span className="wf-unit">{input}{unit ? <small className="scn-dim">{unit}</small> : null}</span></label>
}
function Text({ value, set, label, bare, max = 80, place }: { value: string; set(v: string): void; label: string; bare?: boolean; max?: number; place?: string }) {
  const [draft, edit] = useState(value)
  useEffect(() => edit(value), [value])
  const input = <input className="scn-in" maxLength={max} value={draft} aria-label={label} placeholder={place} onChange={(e) => edit(e.target.value)} onBlur={() => draft !== value && set(draft)} onKeyDown={(e) => e.key === 'Enter' && draft !== value && set(draft)} />
  return bare ? input : <label className="wf-field"><span className="scn-lab">{label}</span>{input}</label>
}
function Pick({ value, set, label, of, bare }: { value: string; set(v: string): void; label: string; of: [string, string][]; bare?: boolean }) {
  const s = <select className="scn-in" aria-label={label} value={value} onChange={(e) => set(e.target.value)}>{of.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
  return bare ? s : <label className="wf-field"><span className="scn-lab">{label}</span>{s}</label>
}
/** 색은 창을 닫을 때 한 번만 적는다. 끄는 동안의 색이 모두 되돌리기에 쌓이지 않게 */
function Color({ value, set, label }: { value: string; set(v: string): void; label: string }) {
  const ref = useRef<HTMLInputElement>(null), now = useRef(set); now.current = set
  useEffect(() => { if (ref.current) ref.current.value = value }, [value])
  useEffect(() => { const el = ref.current!, f = () => now.current(el.value); el.addEventListener('change', f); return () => el.removeEventListener('change', f) }, [])
  return <input ref={ref} className="wf-color" type="color" defaultValue={value} aria-label={label} title={label} />
}
const Check = ({ on, set, text }: { on: boolean; set(v: boolean): void; text: string }) => <label className="scn-check"><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />{text}</label>
const Card = ({ title, children, id }: { title?: string; children: ReactNode; id?: string }) => <section className="scn-card wf-card" data-card={id}>{title ? <h3 className="scn-h">{title}</h3> : null}{children}</section>
const Swatch = ({ c }: { c: string }) => <i className="wf-swatch" style={{ background: c }} />

interface Job { title: string; done: number; stage: string; cancel(): void }
const label = (x: { name: string; names?: Record<string, string> } | undefined, lang: string) => (x ? x.names?.[lang === 'kr' ? 'ko' : lang] || x.name : '')
const bytesOf = (list: World[]) => { const seen = new Set<unknown>(); let n = 0; for (const w of list) for (const g of [w.label, w.elevation, w.rain, w.land, w.real, w.ground, w.climate]) if (!seen.has(g)) { seen.add(g); n += g.byteLength } return n }

function Maker(p: WorldMakerProps) {
  const { t, lang, engine, alert } = p, F = engine.lib, n = (v: number) => Math.round(v).toLocaleString(lang === 'kr' ? 'ko' : lang)
  const [world, setWorld] = useState(p.world), [step, setStep] = useState<Step>('file'), [layer, setLayer] = useState<LayerId>('terrain'), [picked, setPicked] = useState<Set<string>>(new Set()), [job, setJob] = useState<Job | null>(null), [tool, setTool] = useState<string>('pick'), [size, setSize] = useState(8), [target, setTarget] = useState(''), [focus, setFocus] = useState({ keys: [] as string[], n: 0 }), [resource, setResource] = useState('crops'), [show, setShow] = useState({ lines: true, rivers: true, cities: true })
  const [files, setFiles] = useState<unknown[] | null>(null), [seen, setSeen] = useState<Seen | null>(null), [picture, setPicture] = useState<Picture | null>(null), [issues, setIssues] = useState<Issue[] | null>(null), [said, say] = useState(''), past = useRef<World[]>([]), future = useRef<World[]>([]), [, redraw] = useReducer((x: number) => x + 1, 0), latest = useRef(world), hover = useRef<(h: Hit | null) => void>(() => {})
  latest.current = world
  // 위쪽 칸에서 이름을 바꾸면 되돌리기에 남기지 않고 따라간다
  useEffect(() => { const w = latest.current; if (w && w.name !== p.name) setWorld((latest.current = { ...w, name: p.name })) }, [p.name])
  const err = (e: unknown) => {
    if (e instanceof Stopped) return say(t(K + 'stopped'))
    const x = e as { code?: string; values?: Record<string, string | number>; text?: string; message?: string }, key = K + 'err_' + x.code
    alert(x.code && p.has(key) ? t(key, x.values) + (x.text ? '\n' + x.text : '') : x.message || t(K + 'err_broken'))
  }
  /** 새 세계로 바꾼다. 앞의 것은 되돌리기에 남긴다 */
  const commit = (next: World, note = '') => {
    const now = latest.current
    if (now) { past.current.push(now); while (past.current.length > 40 || (past.current.length > 2 && bytesOf([...past.current, next]) > 7e8)) past.current.shift() }
    future.current = []; latest.current = next; setWorld(next); setIssues(null); say(note); p.onChange(next, next.name)
    setPicked((s) => { const k = new Set(next.provinces.map((x) => x.key)), keep = [...s].filter((x) => k.has(x)); return keep.length === s.size ? s : new Set(keep) })
  }
  const go = (from: World[], to: World[]) => { if (job || !from.length) return; const now = latest.current, w = { ...from.pop()!, name: now?.name ?? p.name }; if (now) to.push(now); latest.current = w; setWorld(w); setIssues(null); say(''); p.onChange(w, w.name); redraw() }
  const undo = () => go(past.current, future.current), redo = () => go(future.current, past.current)
  const run = async (title: string, op: string, args: Record<string, unknown>, then: (v: Record<string, unknown>) => void | Promise<void>, on: World | null = latest.current) => {
    if (job) return
    const task = engine.run(op, on, args, (done, stage) => setJob((j) => (j ? { ...j, done, stage } : j)))
    setJob({ title, done: 0, stage: '', cancel: task.cancel }); say('')
    try { const v = await task.result; setJob(null); await then(v as Record<string, unknown>) } catch (e) { setJob(null); err(e) }
  }
  const make = (title: string, id: string, options: Record<string, unknown>, note = '') => run(title, 'generate', { id, options }, (v) => commit(v.world as World, note || t(K + 'done')))
  const local = (f: () => World, note = '') => { try { commit(f(), note) } catch (e) { err(e) } }
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).matches?.('input, textarea, select')) return; const k = e.key.toLowerCase(); if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo() } else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo() } }
    addEventListener('keydown', f); return () => removeEventListener('keydown', f)
  })
  const open = (s: Step) => { setStep(s); setTool('pick'); setTarget(''); if (!(s === 'file' && picture && !world)) setLayer(STEP_LAYER[s]) }

  // ----- 고른 프로빈스 -----
  const W = world, list = W ? W.provinces.filter((x) => picked.has(x.key)) : [], one = list.length === 1 ? list[0] : null
  const patch = (keys: Iterable<string>, change: Partial<Province>) => {
    const s = new Set(keys)
    local(() => ({ ...W!, provinces: W!.provinces.map((x) => { if (!s.has(x.key)) return x; const q = { ...x, ...change } as unknown as Record<string, unknown>, made = { ...x.made } as Record<string, 1>; for (const k of Object.keys(change)) { delete made[k]; if (q[k] === undefined) delete q[k] } q.made = made; return q as unknown as Province }) }))
  }
  const same = <V,>(f: (x: Province) => V): V | undefined => (list.length && list.every((x) => f(x) === f(list[0])) ? f(list[0]) : undefined)
  const mode = tool.split(':')[0], canvasTool = ['land', 'paint', 'new', 'raise', 'lower', 'level', 'give'].includes(mode) ? 'brush' : mode === 'city' || mode === 'move' ? 'point' : mode === 'river' ? 'line' : 'pick'
  const give = (keys: string[]) => {
    if (!keys.length) return
    const ok = keys.filter((k) => W!.provinces.find((x) => x.key === k)?.kind === 'land')
    if (step === 'countries') return patch(ok, { country: target || undefined })
    if (step === 'admin') return patch(ok, { state: target || undefined })
  }
  const [level, setLevel] = useState(500)
  const onStroke = (cells: Int32Array) => {
    if (!W) return
    if (mode === 'land') return local(() => F.paintLand(W, cells, Number(tool.slice(5))))
    if (mode === 'paint') return local(() => F.paint(W, cells, one ? one.key : null))
    if (mode === 'new') return local(() => F.newProvince(W, cells, (tool.slice(4) || 'land') as Province['kind']))
    if (mode === 'raise' || mode === 'lower') return local(() => F.paintHeight(W, cells, { add: mode === 'raise' ? 200 : -200 }))
    if (mode === 'level') return local(() => F.paintHeight(W, cells, { set: level }))
    if (mode === 'give') { const s = new Set<string>(); for (const i of cells) if (W.label[i]) s.add(W.provinces[W.label[i] - 1].key); give([...s]) }
  }
  const onPoint = (h: Hit) => {
    if (!W) return
    const home = h.key && W.provinces.find((x) => x.key === h.key)
    if (!home || home.kind !== 'land') return say(t(K + 'cityOnLand'))
    if (mode === 'move') { local(() => ({ ...W, cities: W.cities.map((c) => { if (c.id !== target) return c; const { made: _, ...q } = c; return { ...q, x: h.x, y: h.y, province: home.key } }) })); setTool('pick'); return }
    const name = F.nameMaker(W.seed + W.cities.length, 'city+', W.cities.map((c) => c.name))('city'); let i = W.cities.length + 1
    while (W.cities.some((c) => c.id === 'c' + i)) i++
    local(() => ({ ...W, cities: [...W.cities, { id: 'c' + i, ...name, x: h.x, y: h.y, province: home.key, population: 100_000 }] })); setTarget('c' + i)
  }
  const onLine = (points: number[]) => local(() => { const name = F.nameMaker(W!.seed + W!.rivers.length, 'river+', W!.rivers.map((r) => r.name))('river'); let i = W!.rivers.length + 1; while (W!.rivers.some((r) => r.id === 'w' + i)) i++; return { ...W!, rivers: [...W!.rivers, { id: 'w' + i, ...name, points, flow: 0.4, basin: '' }], origin: { ...W!.origin, rivers: 'edited' } } })

  // ----- 단계가 얼마나 되었는가 -----
  const ready = useMemo<Record<Step, boolean>>(() => {
    const land = W?.provinces.filter((x) => x.kind === 'land') ?? [], all = (f: (x: Province) => unknown) => land.length > 0 && land.every(f)
    return { file: !!W, land: !!W && W.origin.land !== 'none', provinces: land.length > 0, admin: all((x) => x.state), height: !!W && W.origin.elevation !== 'none', water: all((x) => x.climate), ground: all((x) => x.terrain), countries: !!W?.countries.some((c) => c.self) && land.some((x) => x.country), people: all((x) => x.population !== undefined), check: !!issues && !issues.some((i) => i.level === 'error'), export: false }
  }, [W, issues])

  const view = W ? <WorldCanvas world={W} layer={layer} picked={picked} dark={p.dark} terrain={p.terrain} elevation={p.elevation} resource={resource} picture={picture} {...show} label={t(K + 'canvas')} tool={canvasTool} size={size} focus={focus}
    onPick={(k, add) => setPicked((s) => { if (!k) return new Set(); if (!add) return new Set(s.size === 1 && s.has(k) ? [] : [k]); const q = new Set(s); if (q.has(k)) q.delete(k); else q.add(k); return q })} onStroke={onStroke} onPoint={onPoint} onLine={onLine} onHover={(h) => hover.current(h)} lang={lang} fitText={t(K + 'fit')} inText={t(K + 'zoomIn')} outText={t(K + 'zoomOut')} />
    : <div className="wf-canvas wf-blank">{picture ? <Still picture={picture} label={t(K + 'preview')} /> : <div><p className="scn-h">{t(K + 'blankTitle')}</p><p className="scn-dim">{t(K + 'blankText')}</p></div>}</div>
  const brush = (items: [string, string][], note?: string) => <>
    <div className="wf-tools" role="group">{items.map(([id, text]) => <button key={id} type="button" className={'scn-btn' + (tool === id ? ' on' : '')} aria-pressed={tool === id} onClick={() => setTool(tool === id ? 'pick' : id)}>{text}</button>)}</div>
    <label className="wf-field"><span className="scn-lab">{t(K + 'brushSize', { n: size })}</span><input type="range" min={1} max={120} value={size} onChange={(e) => setSize(Number(e.target.value))} /></label>
    {note ? <p className="scn-dim">{note}</p> : null}
  </>
  const take = async (chosen: FileList | File[] | null, want?: Seen['suits']) => {
    const l = [...(chosen ?? [])]
    if (!l.length || job) return
    try { const parsed = await p.parse(l); await run(t(K + 'reading'), 'inspect', { files: parsed }, (v) => { const s = v.seen as Seen; if (want && s.kind === 'picture') s.suits = want; setFiles(parsed); setSeen(s); if (s.thumb) { setPicture(s.thumb as Picture); setLayer('picture') } setStep('file') }, null) } catch (e) { err(e) }
  }
  const ctx: Ctx = { p, t, lang, F, W: W!, world: W, run, make, local, commit, job: !!job, n, patch, picked, setPicked, list, one, same, tool, setTool, target, setTarget, setLayer, setFocus: (keys) => setFocus((f) => ({ keys, n: f.n + 1 })), brush, files, seen, setSeen, setFiles, take, issues, setIssues, say, err, level, setLevel, resource, setResource, open }
  const Panel = PANELS[step]
  return <div className="wf-body" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void take(e.dataTransfer.files) }}>
    <nav className="wf-steps" aria-label={t(K + 'steps')}>{WORLD_STEPS.map((s, i) => <button key={s} type="button" data-step={s} className={'wf-step' + (s === step ? ' on' : '')} aria-current={s === step ? 'step' : undefined} disabled={!W && s !== 'file'} onClick={() => open(s)}><span className={'wf-mark' + (ready[s] ? ' ok' : '')}>{ready[s] ? '✓' : i + 1}</span><span>{t(K + 'step_' + s)}</span></button>)}
      <div className="wf-hist"><button type="button" className="scn-btn" disabled={!past.current.length || !!job} onClick={undo}>{t(K + 'undo')}</button><button type="button" className="scn-btn" disabled={!future.current.length || !!job} onClick={redo}>{t(K + 'redo')}</button></div>
    </nav>
    <div className="wf-main">
      <div className="wf-bar">
        <Pick label={t(K + 'layer')} bare value={layer} set={(v) => setLayer(v as LayerId)} of={LAYERS.filter((l) => l !== 'picture' || picture).map((l) => [l, t(K + 'layer_' + l)])} />
        {layer === 'resource' ? <Pick label={t(K + 'resource')} bare value={resource} set={setResource} of={GOODS.map((g) => [g, t(K + 'good_' + g)])} /> : null}
        {(['lines', 'rivers', 'cities'] as const).map((k) => <Check key={k} on={show[k]} set={(v) => setShow({ ...show, [k]: v })} text={t(K + 'show_' + k)} />)}
        <span className="scn-grow" />
        <span className="scn-dim" data-picked>{picked.size ? t(K + 'pickedN', { n: picked.size }) : ''}</span>
      </div>
      {view}
      {W ? <Legend layer={layer} {...{ t, W, p, lang }} /> : null}
      <div className="wf-status" role="status">{job ? <><span>{job.title}{job.stage && p.has(K + 'stage_' + job.stage) ? ' · ' + t(K + 'stage_' + job.stage) : ''}</span><progress max={1} value={job.done} aria-label={job.title} /><span className="wf-pct">{Math.round(job.done * 100)}%</span><button type="button" className="scn-btn" data-cancel onClick={job.cancel}>{t(K + 'cancel')}</button></> : <Status {...{ t, W, lang, n, said, hover }} />}</div>
    </div>
    <aside className="wf-side" aria-label={t(K + 'step_' + step)} key={step}><h2 className="scn-h wf-title">{t(K + 'step_' + step)}</h2><p className="scn-dim">{t(K + 'about_' + step)}</p><fieldset disabled={!!job}><Panel {...ctx} /></fieldset></aside>
  </div>
}
function Still({ picture, label: text }: { picture: Picture; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => { const c = ref.current!; c.width = picture.w; c.height = picture.h; c.getContext('2d')!.putImageData(new ImageData(picture.rgba, picture.w, picture.h), 0, 0) }, [picture])
  return <canvas ref={ref} aria-label={text} className="wf-still" />
}
function Status({ t, W, lang, n, said, hover }: { t: T; W: World | null; lang: string; n(v: number): string; said: string; hover: { current(h: Hit | null): void } }) {
  const [h, set] = useState<Hit | null>(null)
  hover.current = set
  if (!W || !h || h.cell >= W.label.length) return <span>{said || (W ? t(K + 'sizeLine', { w: n(W.w), h: n(W.h), n: n(W.provinces.length) }) : '')}</span>
  const q = W.label[h.cell] ? W.provinces[W.label[h.cell] - 1] : null, z = W.elevation[h.cell], c = q?.country && W.countries.find((x) => x.id === q.country)
  return <span>{[q ? label(q, lang) : t(K + 'noProvince'), c ? label(c, lang) : '', q?.terrain ? t('sim.geo.' + q.terrain) : '', z !== -32768 ? n(z) + ' m' + (W.real[h.cell] ? '' : ' (' + t(K + 'madeUp') + ')') : '', q?.population !== undefined ? t(K + 'people', { n: n(q.population) }) : ''].filter(Boolean).join(' · ')}</span>
}
function Legend({ layer, t, W, p, lang }: { layer: LayerId; t: T; W: World; p: WorldMakerProps; lang: string }) {
  const rows: [string, string][] = layer === 'land' ? ['unknown', 'land', 'sea', 'lake'].map((k, i) => [LAND_COLORS[i], t(K + 'land_' + k)]) : layer === 'terrain' ? GROUNDS.map((g) => [W.palette[g] || p.terrain[g], t('sim.geo.' + g)]) : layer === 'climate' ? CLIMATES.map((c) => [CLIMATE_COLORS[c], t('pv.geography.climate_' + c)]) : layer === 'origin' ? [['#3c8d5a', t(K + 'realHeight')], ['#c08a3e', t(K + 'madeHeight')]] : layer === 'height' ? [-4000, -200, 0, 500, 1000, 2000, 3000, 5000].map((m) => [p.elevation(m), m.toLocaleString() + ' m']) : layer === 'rain' ? [[250, '#beb088'], [1000, '#8a9078'], [2500, '#57756f'], [4000, '#165480']].map(([m, c]) => [c as string, '~' + m.toLocaleString() + ' mm']) : layer === 'country' ? W.countries.slice(0, 14).map((c) => [c.color, label(c, lang)]) : []
  return <div className="wf-legend">{rows.map(([c, text]) => <span key={text + c}><Swatch c={c} />{text}</span>)}{layer === 'id' ? <span>{t(K + 'idNote')}</span> : null}</div>
}

// ----- 단계마다의 도구 -----
interface Ctx {
  p: WorldMakerProps; t: T; lang: string; F: Engine['lib']; W: World; world: World | null; job: boolean
  run(title: string, op: string, args: Record<string, unknown>, then: (v: Record<string, unknown>) => void | Promise<void>, on?: World | null): Promise<void>
  make(title: string, id: string, options: Record<string, unknown>, note?: string): Promise<void>
  local(f: () => World, note?: string): void; commit(w: World, note?: string): void; n(v: number): string
  patch(keys: Iterable<string>, change: Partial<Province>): void; picked: Set<string>; setPicked(s: Set<string>): void; list: Province[]; one: Province | null; same<V>(f: (x: Province) => V): V | undefined
  tool: string; setTool(s: string): void; target: string; setTarget(s: string): void; setLayer(l: LayerId): void; setFocus(keys: string[]): void; brush(items: [string, string][], note?: string): ReactNode
  files: unknown[] | null; seen: Seen | null; setSeen(s: Seen | null): void; setFiles(f: unknown[] | null): void; take(f: FileList | null, want?: Seen['suits']): Promise<void>
  issues: Issue[] | null; setIssues(i: Issue[] | null): void; say(s: string): void; err(e: unknown): void; level: number; setLevel(n: number): void; resource: string; setResource(s: string): void; open(s: Step): void
}
function FileButton({ text, accept, multiple, on, primary }: { text: string; accept: string; multiple?: boolean; on(f: FileList | null): void; primary?: boolean }) {
  const ref = useRef<HTMLInputElement>(null)
  return <><button type="button" className={'scn-btn' + (primary ? ' scn-primary' : '')} onClick={() => ref.current!.click()}>{text}</button><input ref={ref} type="file" hidden accept={accept} multiple={multiple} onChange={(e) => { on(e.target.files); e.target.value = '' }} /></>
}
const ACCEPT = '.geojson,.json,.topojson,.shp,.dbf,.prj,.cpg,.shx,.zip,.tif,.tiff,.png,.bmp,.webp,.jpg,.jpeg,.svg,.csv,.tsv,.txt,.hemimap,.hemiworld'
const PICTURE = '.png,.bmp,.webp,.jpg,.jpeg', HEIGHT = '.tif,.tiff,.prj,.png,.bmp,.webp,.jpg,.jpeg'
/** 생성기가 여럿이면 고르게 한다. 확장팩의 생성기는 가진 사람에게만 보인다 */
function useGenerator(c: Ctx, stage: 'relief' | 'climate' | 'rivers' | 'ground' | 'provinces' | 'admin' | 'people'): [string, ReactNode] {
  const all = c.F.generators(stage).filter((g) => !g.requires || c.p.owns(g.requires)), [id, set] = useState(all[0]?.id ?? stage)
  return [id, all.length > 1 ? <Pick label={c.t(K + 'generator')} value={id} set={set} of={all.map((g) => [g.id, g.names?.[c.lang] ?? g.names?.ko ?? (g.id === stage ? c.t(K + 'basic') : g.id)])} /> : null]
}
function Seed({ c }: { c: Ctx }) { return <div className="wf-two"><Num label={c.t(K + 'seed')} step={1} min={1} max={2147483647} value={c.W.seed} set={(v) => c.local(() => ({ ...c.W, seed: Math.round(v ?? 1) }))} /><button type="button" className="scn-btn" onClick={() => c.local(() => ({ ...c.W, seed: (c.W.seed * 48271) % 2147483647 || 1 }))}>{c.t(K + 'nextSeed')}</button></div> }

function FilePanel(c: Ctx) {
  const { t, seen: s, W, n } = c, [as, setAs] = useState<'provinces' | 'land' | 'heights'>('provinces'), [repair, setRepair] = useState(false), [roles, setRoles] = useState<Record<string, string>>({}), [whole, setWhole] = useState(false), [span, setSpan] = useState({ top: 60, bottom: 20, km: 4000 }), [low, setLow] = useState(0), [high, setHigh] = useState(4000), [center, setCenter] = useState(0), [projection, setProjection] = useState('equirect'), [res, setRes] = useState(2048), [blank, setBlank] = useState({ w: 1024, seed: 1 + Math.floor(Date.now() % 99991), whole: true, count: 300, countries: 12 })
  useEffect(() => {
    if (!s) return
    setAs(s.suits ?? 'land'); setRepair(!!s.audit && (s.audit.blended > 0 || s.audit.lossy)); setWhole(!!s.w && !!s.h && Math.abs(s.w / s.h - 2) < 0.02)
    setRoles({ ...(s.sea ? { [s.sea]: 'sea' } : {}), ...Object.fromEntries((s.lines ?? []).map((x) => [x, 'line'])) })
    if (s.heights) { setLow(s.heights.bits >= 16 && !s.heights.lossy ? 0 : 0); setHigh(4000) }
  }, [s])
  const by = (r: string) => Object.keys(roles).filter((k) => roles[k] === r), needsWorld = s?.kind === 'table' && !W, onto = s?.kind === 'table' || ((s?.kind === 'heights' || (s?.kind === 'picture' && as === 'heights')) && !!W), rawMeters = s?.kind === 'heights'
  const view = (w: number, h: number) => (whole ? { projection: 'equirect', west: -180, east: 180, south: -90, north: 90, wrap: true } : { projection: 'plane', west: 0, east: w, south: 0, north: h, wrap: false, lat: [span.top, span.bottom], km: span.km })
  const apply = async () => {
    if (!s || !c.files) return
    if (W && !onto && !(await c.p.confirm(t(K + 'replace')))) return
    const picture = s.kind === 'picture'
    await c.run(t(K + 'placing'), 'take', { files: c.files, options: { as, name: s.name, seed: W?.seed ?? blank.seed, repair, ...(picture || s.kind === 'heights' && !s.heights?.placed ? { view: view(s.w!, s.h!) } : {}), colors: { sea: by('sea'), lakes: by('lake'), lines: by('line') }, sea: { colors: by('sea'), tolerance: s.audit?.lossy ? 24 : 6, transparent: true }, ...(rawMeters ? {} : { heights: { low, high } }), size: res, vector: { size: res, projection, ...(center ? { center } : {}) } } }, (v) => {
      const notes = [v.changed ? t(K + 'fixedPixels', { n: n(v.changed as number) }) : '', (v.lost as string[] | undefined)?.length ? t(K + 'hiddenN', { n: (v.lost as string[]).length }) : '', v.cut ? t(K + 'cutN', { n: v.cut as number }) : '', v.covered !== undefined ? t(K + (v.placed === 'coordinates' ? 'placedBy' : 'stretched'), { n: Math.round((v.covered as number) * 100) }) : ''].filter(Boolean), j = v.joined as { matched: number; unknown: number; duplicates: string[] } | undefined
      if (j) notes.push(t(K + 'joined', { n: j.matched, u: j.unknown, d: j.duplicates.length }))
      c.commit(v.world as World, notes.join(' · ') || t(K + 'done')); c.setSeen(null); c.setFiles(null); c.setLayer(onto ? (s.kind === 'table' ? 'id' : 'height') : s.kind === 'picture' && as === 'land' ? 'land' : s.kind === 'map' || s.kind === 'world' ? 'country' : 'id')
    })
  }
  const a = s?.audit
  return <>
    <Card title={t(K + 'openTitle')} id="open">
      <p className="scn-dim">{t(K + 'openText')}</p>
      <div className="scn-row"><FileButton primary text={t(K + 'pickFiles')} accept={ACCEPT} multiple on={(f) => void c.take(f)} /></div>
      <p className="scn-dim scn-small">{t(K + 'license')}</p>
    </Card>
    {s ? <Card title={s.name || t(K + 'found')} id="found">
      <p>{t(K + 'found_' + s.kind, { n: n(s.features ?? s.rows ?? 0), c: n(s.countries ?? 0), w: n(s.w ?? 0), h: n(s.h ?? 0) })}</p>
      {s.kind === 'vector' ? <><p className="scn-dim">{t(K + (s.crs === 'plane' ? 'crsPlane' : s.sure ? 'crsSure' : 'crsGuess'))}{s.skipped ? ' ' + t(K + 'skippedN', { n: s.skipped }) : ''}</p>
        {s.crs !== 'plane' ? <Pick label={t(K + 'projection')} value={projection} set={setProjection} of={['equirect', 'mercator', 'equal-earth'].map((x) => [x, t(K + 'proj_' + x)])} /> : null}
        {s.crs !== 'plane' ? <Num label={t(K + 'center')} min={-180} max={180} value={center} unit="°" set={(v) => setCenter(v ?? 0)} hint={t(K + 'centerHint')} /> : null}</> : null}
      {['vector', 'drawing', 'map'].includes(s.kind) ? <Pick label={t(K + 'workSize')} value={String(res)} set={(v) => setRes(Number(v))} of={[1024, 2048, 4096].map((x) => [String(x), n(x)])} /> : null}
      {s.kind === 'picture' ? <><Pick label={t(K + 'useAs')} value={as} set={(v) => setAs(v as typeof as)} of={(['provinces', 'land', 'heights'] as const).map((x) => [x, t(K + 'as_' + x)])} />
        {a && as === 'provinces' ? <ul className="wf-notes">
          <li>{t(K + 'auditColors', { n: n(a.colors - a.blended) })}</li>
          {a.lossy ? <li className="bad">{t(K + 'auditLossy')}</li> : null}
          {a.blended ? <li className="bad">{t(K + 'auditBlend', { n: n(a.blended), p: n(a.blendedPixels) })}</li> : null}
          {a.faint ? <li className="bad">{t(K + 'auditFaint', { n: n(a.faint) })}</li> : null}
          {a.transparent ? <li>{t(K + 'auditClear', { n: n(a.transparent) })}</li> : null}
          {a.scattered.length ? <li title={a.scattered.slice(0, 12).map((x) => x.color + ' ×' + x.parts).join('\n')}>{t(K + 'auditScatter', { n: a.scattered.length })} {a.scattered.slice(0, 6).map((x) => <Swatch key={x.color} c={x.color} />)}</li> : null}
          {a.scattered.some((x) => x.gap > 0.25) ? <li className="bad">{t(K + 'auditFar', { n: a.scattered.filter((x) => x.gap > 0.25).length })}</li> : null}
          {a.tiny.length ? <li className="bad">{t(K + 'auditTiny', { n: a.tiny.length })}</li> : null}
          {a.close.length ? <li className="bad">{t(K + 'auditClose', { n: a.close.length })} {a.close.slice(0, 3).flat().map((x, i) => <Swatch key={x + i} c={x} />)}</li> : null}
        </ul> : null}
        {as !== 'heights' ? <><Check on={repair} set={setRepair} text={t(K + 'repair')} />
          <span className="scn-lab">{t(K + (as === 'land' ? 'whichSea' : 'whichRole'))}</span>
          <div className="wf-colors">{(s.colors ?? []).slice(0, 12).map(([x, k]) => <label key={x} className="wf-row"><Swatch c={x} /><code>{x}</code><small className="scn-dim">{((k / (s.w! * s.h!)) * 100).toFixed(1)}%</small><Pick bare label={x} value={roles[x] ?? ''} set={(v) => setRoles({ ...roles, [x]: v })} of={[['', t(K + (as === 'land' ? 'land_land' : 'role_province'))], ['sea', t(K + 'land_sea')], ...(as === 'land' ? [] : [['lake', t(K + 'land_lake')], ['line', t(K + 'role_line')]]) as [string, string][]]} /></label>)}</div></> : null}</> : null}
      {s.heights ? <><p className="scn-dim">{t(K + 'heightFacts', { min: n(s.heights.min), max: n(s.heights.max), b: s.heights.bits })}{s.heights.lossy ? ' ' + t(K + 'heightLossy') : ''}{s.kind === 'heights' ? ' ' + t(K + (s.heights.placed ? 'hasPlace' : 'noPlace')) : ''}</p></> : null}
      {s.kind === 'picture' && as === 'heights' ? <div className="wf-two"><Num label={t(K + 'darkest')} unit="m" min={-12000} max={12000} value={low} set={(v) => setLow(v ?? 0)} /><Num label={t(K + 'brightest')} unit="m" min={-12000} max={12000} value={high} set={(v) => setHigh(v ?? 0)} /></div> : null}
      {(s.kind === 'picture' || (s.kind === 'heights' && !s.heights?.placed)) && !onto ? <><Check on={whole} set={setWhole} text={t(K + 'wholeWorld')} />
        {whole ? null : <div className="wf-three"><Num label={t(K + 'latTop')} unit="°" min={-90} max={90} value={span.top} set={(v) => setSpan({ ...span, top: v ?? 60 })} /><Num label={t(K + 'latBottom')} unit="°" min={-90} max={90} value={span.bottom} set={(v) => setSpan({ ...span, bottom: v ?? 20 })} /><Num label={t(K + 'widthKm')} unit="km" min={1} max={40075} value={span.km} set={(v) => setSpan({ ...span, km: v ?? 4000 })} /></div>}</> : null}
      {needsWorld ? <p className="wf-bad">{t(K + 'err_needProvinces')}</p> : null}
      <div className="scn-row"><button type="button" className="scn-btn scn-primary" data-apply disabled={needsWorld} onClick={() => void apply()}>{t(K + (onto ? 'addTo' : 'startWith'))}</button><button type="button" className="scn-btn" onClick={() => { c.setSeen(null); c.setFiles(null) }}>{t(K + 'dismiss')}</button></div>
    </Card> : null}
    <Card title={t(K + 'blank')} id="blank">
      <p className="scn-dim">{t(K + 'blankHelp')}</p>
      <div className="wf-two"><Pick label={t(K + 'mapSize')} value={String(blank.w)} set={(v) => setBlank({ ...blank, w: Number(v) })} of={[512, 1024, 2048, 4096].map((w) => [String(w), `${n(w)} × ${n(w / 2)}`])} /><Num label={t(K + 'seed')} step={1} min={1} max={2147483647} value={blank.seed} set={(v) => setBlank({ ...blank, seed: Math.round(v ?? 1) })} /></div>
      <div className="wf-two"><Num label={t(K + 'provinceCount')} step={1} min={10} max={5000} value={blank.count} set={(v) => setBlank({ ...blank, count: v ?? 300 })} /><Num label={t(K + 'countryCount')} step={1} min={1} max={200} value={blank.countries} set={(v) => setBlank({ ...blank, countries: v ?? 12 })} /></div>
      <Check on={blank.whole} set={(v) => setBlank({ ...blank, whole: v })} text={t(K + 'wholeWorld')} />
      <div className="scn-row">{([['all', 'makeAll', true], ['empty', 'makeEmpty', false]] as const).map(([id, key, all]) => <button key={id} type="button" className={'scn-btn' + (all ? ' scn-primary' : '')} data-new={id} onClick={async () => {
        if (W && !(await c.p.confirm(t(K + 'replace')))) return
        const B = c.F.blankWorld(blank.w, blank.w / 2, { name: W?.name || t(K + 'untitled'), seed: blank.seed, view: blank.whole ? c.F.WORLD_VIEW : { projection: 'plane', west: 0, east: blank.w, south: 0, north: blank.w / 2, wrap: false, lat: [60, 20], km: 6000 } })
        if (all) void c.run(t(K + 'makeAll'), 'all', { options: { rivers: { lakes: true }, provinces: { count: blank.count }, admin: { countries: blank.countries } } }, (v) => { c.commit(v.world as World, t(K + 'done')); c.setLayer('terrain') }, B)
        else { c.commit(B, t(K + 'done')); c.open('land') }
      }}>{t(K + key)}</button>)}</div>
    </Card>
    {W && W.attrs.columns.length ? <Columns {...c} /> : null}
    {W ? <Card title={t(K + 'sourceTitle')} id="source"><p className="scn-dim">{t(K + 'sourceText')}</p><Pick label={t(K + 'sourceKind')} value={W.source.kind} set={(v) => c.local(() => ({ ...W, source: { ...W.source, kind: v as World['source']['kind'] } }))} of={['official', 'estimate', 'fiction', 'test'].map((k) => [k, t(K + 'source_' + k)])} /><Text label={t(K + 'sourceRef')} max={300} value={W.source.ref} set={(v) => c.local(() => ({ ...W, source: { ...W.source, ref: v } }))} /></Card> : null}
  </>
}
function Columns(c: Ctx) {
  const { t, W } = c, [map, set] = useState<Record<string, string>>({})
  useEffect(() => set(c.F.guessColumns(W.attrs.columns) as Record<string, string>), [W.attrs.columns])
  return <Card title={t(K + 'columns')} id="columns"><p className="scn-dim">{t(K + 'columnsText')}</p>{c.F.COLUMN_FIELDS.map((f) => <Pick key={f} label={t(K + 'field_' + f)} value={map[f] ?? ''} set={(v) => set({ ...map, [f]: v })} of={[['', t(K + 'noColumn')], ...W.attrs.columns.map((x) => [x, x] as [string, string])]} />)}<button type="button" className="scn-btn" onClick={() => void c.run(t(K + 'columns'), 'columns', { columns: Object.fromEntries(Object.entries(map).filter(([, v]) => v)) }, (v) => c.commit(v.world as World, t(K + 'done')))}>{t(K + 'useColumns')}</button></Card>
}
function LandPanel(c: Ctx) {
  const { t, W } = c, [o, set] = useState({ landShare: 32, scale: 1 }), [level, setLevel] = useState(0), [id, which] = useGenerator(c, 'relief'), none = W.origin.land === 'none'
  return <>
    <Card title={t(K + 'landBrush')} id="brush">{c.brush([['land:1', t(K + 'land_land')], ['land:2', t(K + 'land_sea')], ['land:3', t(K + 'land_lake')]], t(K + 'landBrushText'))}</Card>
    <Card title={t(K + 'fromLevel')} id="level"><p className="scn-dim">{t(K + 'fromLevelText')}</p><Num label={t(K + 'seaLevel')} unit="m" min={-12000} max={9000} value={level} set={(v) => setLevel(v ?? 0)} /><button type="button" className="scn-btn" disabled={W.origin.elevation === 'none'} onClick={() => void c.run(t(K + 'fromLevel'), 'sea', { rule: { level } }, (v) => c.commit(v.world as World, t(K + 'done')))}>{t(K + 'split')}</button></Card>
    <Card title={t(K + 'makeLand')} id="make"><p className="scn-dim">{t(K + (none ? 'makeLandText' : 'landKept'))}</p>{which}<Seed c={c} />
      <div className="wf-two"><Num label={t(K + 'landShare')} unit="%" min={2} max={98} value={o.landShare} set={(v) => set({ ...o, landShare: v ?? 32 })} /><Num label={t(K + 'landScale')} min={0.2} max={4} value={o.scale} set={(v) => set({ ...o, scale: v ?? 1 })} hint={t(K + 'landScaleHint')} /></div>
      <button type="button" className="scn-btn scn-primary" data-make disabled={!none} onClick={() => void c.make(t(K + 'makeLand'), id, { landShare: o.landShare / 100, scale: o.scale })}>{t(K + 'make')}</button></Card>
  </>
}
function ProvincePanel(c: Ctx) {
  const { t, W, list, one, n } = c, [o, set] = useState({ count: 300, sea: 40, natural: 70 }), [parts, setParts] = useState(4), [below, setBelow] = useState(12), [id, which] = useGenerator(c, 'provinces'), vector = !!W.vector, keys = list.map((x) => x.key), kept = W.origin.label === 'imported' || W.origin.label === 'edited'
  const act = (title: string, op: string, args: Record<string, unknown>, note?: (v: Record<string, unknown>) => string) => void c.run(t(K + title), op, args, (v) => c.commit(v.world as World, note?.(v) ?? t(K + 'done')))
  return <>
    <Card title={t(K + 'splitAll')} id="split"><p className="scn-dim">{t(K + (kept ? 'splitKept' : 'splitText'))}</p>{which}<Seed c={c} />
      <div className="wf-three"><Num label={t(K + 'landCount')} step={1} min={1} max={9000} value={o.count} set={(v) => set({ ...o, count: v ?? 300 })} /><Num label={t(K + 'seaCount')} step={1} min={0} max={2000} value={o.sea} set={(v) => set({ ...o, sea: v ?? 0 })} /><Num label={t(K + 'natural')} unit="%" min={0} max={100} value={o.natural} set={(v) => set({ ...o, natural: v ?? 70 })} hint={t(K + 'naturalHint')} /></div>
      <button type="button" className="scn-btn scn-primary" data-make onClick={() => void c.make(t(K + 'splitAll'), id, { count: o.count, sea: o.sea, natural: o.natural / 100 })}>{t(K + (kept ? 'splitRest' : 'make'))}</button></Card>
    <Card title={t(K + 'fromColors')} id="colors"><p className="scn-dim">{t(K + 'fromColorsText')}</p><div className="scn-row"><FileButton text={t(K + 'pickPicture')} accept={PICTURE} on={async (f) => { if (!f?.length || (W.provinces.length && !(await c.p.confirm(t(K + 'replaceProvinces'))))) return; try { act('fromColors', 'colors', { files: await c.p.parse([...f]), options: { repair: true } }, (v) => (v.changed ? t(K + 'fixedPixels', { n: n(v.changed as number) }) : t(K + 'done'))) } catch (e) { c.err(e) } }} /></div></Card>
    {W.provinces.length ? <>
      {vector ? <Card title={t(K + 'vectorTitle')} id="vector"><p className="scn-dim">{t(K + 'vectorText')}</p><button type="button" className="scn-btn" onClick={() => act('toGrid', 'grid', {})}>{t(K + 'toGrid')}</button></Card> : null}
      <Picked c={c} fields={['name', 'en', 'kind']} extra={one ? <p className="wf-row"><Swatch c={one.rgb} /><code>{one.rgb}</code><small className="scn-dim">{one.key}</small></p> : null} />
      <Card title={t(K + 'edges')} id="edges">
        {vector ? <p className="scn-dim">{t(K + 'err_vectorLocked')}</p> : <>
          {c.brush([['paint', t(K + 'paintTo')], ['new:land', t(K + 'newLand')], ['new:sea', t(K + 'newSea')]], t(K + 'paintText'))}
          <div className="scn-row"><button type="button" className="scn-btn" disabled={list.length < 2} onClick={() => act('merge', 'merge', { keys, into: keys[0] })}>{t(K + 'merge')}</button><button type="button" className="scn-btn" disabled={!list.length} onClick={() => act('separate', 'separate', { keys }, (v) => t(K + 'separated', { n: (v.created as string[]).length }))}>{t(K + 'separate')}</button></div>
          <div className="wf-two"><Num label={t(K + 'parts')} step={1} min={2} max={200} value={parts} set={(v) => setParts(v ?? 4)} /><button type="button" className="scn-btn" disabled={!list.length} onClick={() => void c.make(t(K + 'cutPicked'), id, { within: keys, count: parts })}>{t(K + 'cutPicked')}</button></div>
          <div className="wf-two"><Num label={t(K + 'tinyBelow')} step={1} min={2} max={5000} value={below} set={(v) => setBelow(v ?? 12)} /><button type="button" className="scn-btn" onClick={() => act('tiny', 'tiny', { below }, (v) => t(K + 'mergedN', { n: v.merged as number }))}>{t(K + 'tiny')}</button></div>
          <button type="button" className="scn-btn" onClick={() => act('tidy', 'tidy', {})}>{t(K + 'tidy')}</button></>}
      </Card>
      <Card title={t(K + 'table')} id="table"><p className="scn-dim">{t(K + 'tableText')}</p><div className="scn-row"><button type="button" className="scn-btn" data-table onClick={() => void c.p.saveAs('table', c.F.exportTable(W), W.name)}>{t(K + 'tableSave')}</button><FileButton text={t(K + 'tableOpen')} accept=".csv,.tsv,.txt" on={(f) => void c.take(f)} /></div></Card>
    </> : null}
  </>
}
/** 고른 프로빈스의 값. 여럿이면 같은 값만 보이고, 적으면 모두에 적는다 */
type PickedField = 'name' | 'en' | 'kind' | 'climate' | 'terrain' | 'elevation' | 'depth' | 'country' | 'state' | 'population' | 'urban' | 'output' | 'infra' | 'port' | 'resources'
function Picked({ c, fields, extra }: { c: Ctx; fields: PickedField[]; extra?: ReactNode }) {
  const { t, W, list, one, same, patch, n } = c, keys = list.map((x) => x.key), made = (f: string) => one?.made?.[f as 'name'] ? ' · ' + t(K + 'madeUp') : ''
  const LIMIT = { elevation: [-12000, 12000, 'm'], depth: [0, 12000, 'm'], population: [0, 1e11, ''], urban: [0, 100, '%'], output: [0, 1e15, ''], infra: [0, 100, ''], port: [0, 5, ''] } as const
  return <Card title={t(K + 'picked')} id="picked">{!list.length ? <p className="scn-empty">{t(K + 'pickHelp')}</p> : <>
    <p className="scn-dim">{one ? c.F.measure(W)[W.provinces.indexOf(one) + 1].area ? t(K + 'areaKm', { n: n(c.F.measure(W)[W.provinces.indexOf(one) + 1].area) }) : t(K + 'noArea') : t(K + 'pickedN', { n: list.length })}</p>{extra}
    {fields.map((f) => {
      const text = t(K + 'field_' + (f === 'en' ? 'name_en' : f)) + made(f)
      if (f === 'name') return one ? <Text key={f} label={text} value={one.name} set={(v) => v.trim() && patch(keys, { name: v.trim(), names: { ...one.names, ko: v.trim() } })} /> : null
      if (f === 'en') return one ? <Text key={f} label={text} value={one.names?.en ?? ''} set={(v) => patch(keys, { names: { ...one.names, en: v.trim() } })} /> : null
      if (f === 'kind') return <Pick key={f} label={text} value={same((x) => x.kind) ?? ''} set={(v) => v && void c.run(text, 'kind', { keys, kind: v }, (r) => c.commit(r.world as World))} of={[...(same((x) => x.kind) ? [] : [['', t(K + 'mixed')]]) as [string, string][], ...(['land', 'sea', 'lake'] as const).map((k) => [k, t(K + 'land_' + k)] as [string, string])]} />
      if (f === 'climate' || f === 'terrain') return <Pick key={f} label={text} value={same((x) => x[f]) ?? ''} set={(v) => patch(keys, { [f]: v || undefined })} of={[['', same((x) => x[f]) === undefined && !one ? t(K + 'mixed') : '—'], ...(f === 'climate' ? CLIMATES.map((k) => [k, t('pv.geography.climate_' + k)]) : GROUNDS.map((k) => [k, t('sim.geo.' + k)])) as [string, string][]]} />
      if (f === 'country' || f === 'state') { const all = f === 'country' ? W.countries : W.states; return <Pick key={f} label={text} value={same((x) => x[f]) ?? ''} set={(v) => patch(keys, { [f]: v || undefined })} of={[['', t(K + 'nobody')], ...all.map((x) => [x.id, label(x, c.lang)] as [string, string])]} /> }
      if (f === 'resources') return one ? <div key={f} className="wf-three">{GOODS.map((g) => <Num key={g} label={t(K + 'good_' + g)} min={0} max={1e6} value={one.resources?.[g]} set={(v) => { const r = { ...one.resources }; if (v) r[g] = v; else delete r[g]; patch(keys, { resources: r }) }} />)}</div> : null
      const [lo, hi, unit] = LIMIT[f]
      if ((f === 'elevation') !== (same((x) => x.kind) !== 'sea') && (f === 'elevation' || f === 'depth')) return null
      return <Num key={f} label={text} min={lo} max={hi} unit={unit} value={same((x) => x[f])} set={(v) => patch(keys, { [f]: f === 'population' && v !== undefined ? Math.round(v) : v })} />
    })}
    <div className="scn-row"><button type="button" className="scn-btn" onClick={() => c.setFocus(keys)}>{t(K + 'showOnMap')}</button><button type="button" className="scn-btn" onClick={() => c.setPicked(new Set())}>{t(K + 'unpick')}</button></div>
  </>}</Card>
}
function AdminPanel(c: Ctx) {
  const { t, W, lang } = c, [per, setPer] = useState({ state: 6, region: 4 }), [id, which] = useGenerator(c, 'admin'), set = (k: 'states' | 'regions', list: Unit[]) => c.local(() => ({ ...W, [k]: list })), fresh = (l: Unit[], s: string) => { let i = l.length + 1; while (l.some((x) => x.id === s + i)) i++; return s + i }, count = (s: string) => W.provinces.filter((x) => x.state === s).length
  const edit = (k: 'states' | 'regions', u: Unit, change: Partial<Unit>) => set(k, W[k].map((x) => { if (x !== u) return x; const { made: _, ...q } = { ...x, ...change }; return q }))
  return <>
    <Card title={t(K + 'makeAdmin')} id="make"><p className="scn-dim">{t(K + 'makeAdminText')}</p>{which}<div className="wf-two"><Num label={t(K + 'perState')} step={1} min={1} max={200} value={per.state} set={(v) => setPer({ ...per, state: v ?? 6 })} /><Num label={t(K + 'perRegion')} step={1} min={1} max={100} value={per.region} set={(v) => setPer({ ...per, region: v ?? 4 })} /></div><button type="button" className="scn-btn scn-primary" data-make disabled={!W.provinces.length} onClick={() => void c.make(t(K + 'makeAdmin'), id, { countries: 0, perState: per.state, perRegion: per.region })}>{t(K + 'make')}</button></Card>
    <Card title={t(K + 'states')} id="states"><p className="scn-dim">{t(K + 'assignText')}</p>{c.target ? c.brush([['give', t(K + 'assignBrush')]]) : null}
      <div className="scn-row"><button type="button" className="scn-btn" data-add="state" onClick={() => { const i = fresh(W.states, 's'); c.local(() => ({ ...W, states: [...W.states, { id: i, name: t(K + 'newState', { n: W.states.length + 1 }) }], provinces: W.provinces.map((x) => (c.picked.has(x.key) && x.kind === 'land' ? { ...x, state: i, made: Object.fromEntries(Object.entries(x.made ?? {}).filter(([m]) => m !== 'state')) } : x)) })); c.setTarget(i) }}>{t(K + 'addState')}</button><button type="button" className="scn-btn" disabled={!c.target || !c.picked.size} onClick={() => c.patch(c.picked, { state: c.target })}>{t(K + 'assignPicked')}</button></div>
      <div className="wf-list">{W.states.filter((s) => !s.bare).map((s) => <div key={s.id} className={'wf-item' + (c.target === s.id ? ' on' : '')}><button type="button" className="wf-pick" aria-pressed={c.target === s.id} onClick={() => { c.setTarget(c.target === s.id ? '' : s.id); c.setPicked(new Set(W.provinces.filter((x) => x.state === s.id).map((x) => x.key))) }}><b>{label(s, lang)}</b><small>{t(K + 'provincesN', { n: count(s.id) })}</small></button>
        {c.target === s.id ? <div className="wf-edit"><Text label={t(K + 'field_name')} value={s.name} set={(v) => v.trim() && edit('states', s, { name: v.trim(), names: { ...s.names, ko: v.trim() } })} /><Text label={t(K + 'field_name_en')} value={s.names?.en ?? ''} set={(v) => edit('states', s, { names: { ...s.names, en: v.trim() } })} /><Pick label={t(K + 'field_region')} value={s.region ?? ''} set={(v) => edit('states', s, { region: v || undefined })} of={[['', '—'], ...W.regions.map((r) => [r.id, label(r, lang)] as [string, string])]} /><button type="button" className="scn-btn scn-danger" onClick={() => { c.setTarget(''); c.local(() => ({ ...W, states: W.states.filter((x) => x !== s), provinces: W.provinces.map((x) => { if (x.state !== s.id) return x; const { state: _, ...q } = x; return q }) })) }}>{t('common.delete')}</button></div> : null}</div>)}</div></Card>
    <Card title={t(K + 'regions')} id="regions"><button type="button" className="scn-btn" data-add="region" onClick={() => set('regions', [...W.regions, { id: fresh(W.regions, 'r'), name: t(K + 'newRegion', { n: W.regions.length + 1 }) }])}>{t(K + 'addRegion')}</button>
      <div className="wf-list">{W.regions.map((r) => <div key={r.id} className="wf-item wf-row"><Text bare label={t(K + 'field_name')} value={label(r, lang)} set={(v) => v.trim() && edit('regions', r, lang === 'kr' || !r.names ? { name: v.trim(), names: { ...r.names, ko: v.trim() } } : { names: { ...r.names, [lang]: v.trim() } })} /><small className="scn-dim">{t(K + 'statesN', { n: W.states.filter((s) => s.region === r.id).length })}</small><button type="button" className="scn-x" aria-label={t('common.delete')} onClick={() => c.local(() => ({ ...W, regions: W.regions.filter((x) => x !== r), states: W.states.map((s) => { if (s.region !== r.id) return s; const { region: _, ...q } = s; return q }) }))}>✕</button></div>)}</div></Card>
  </>
}
function HeightPanel(c: Ctx) {
  const { t, W, n } = c, [o, set] = useState({ mountains: 100, rough: 50 }), [id, which] = useGenerator(c, 'relief'), stats = useMemo(() => { let real = 0, made = 0; for (let i = 0; i < W.elevation.length; i++) if (W.elevation[i] !== -32768) { if (W.real[i]) real++; else made++ } const all = W.elevation.length; return [real / all, made / all, 1 - (real + made) / all].map((v) => Math.round(v * 1000) / 10) }, [W.elevation, W.real])
  return <>
    <Card title={t(K + 'heightState')} id="state"><p>{t(K + 'heightShare', { r: stats[0], m: stats[1], u: stats[2] })}</p><p className="scn-dim">{t(K + 'heightKeep')}</p></Card>
    <Card title={t(K + 'openHeight')} id="open"><p className="scn-dim">{t(K + 'openHeightText')}</p><div className="scn-row"><FileButton text={t(K + 'pickHeight')} accept={HEIGHT} multiple on={(f) => void c.take(f, 'heights')} /></div></Card>
    <Card title={t(K + 'makeHeight')} id="make"><p className="scn-dim">{t(K + 'makeHeightText')}</p>{which}<Seed c={c} /><div className="wf-two"><Num label={t(K + 'mountains')} unit="%" min={0} max={200} value={o.mountains} set={(v) => set({ ...o, mountains: v ?? 100 })} /><Num label={t(K + 'rough')} unit="%" min={0} max={100} value={o.rough} set={(v) => set({ ...o, rough: v ?? 50 })} /></div><button type="button" className="scn-btn scn-primary" data-make onClick={() => void c.make(t(K + 'makeHeight'), id, { mountains: o.mountains / 100, rough: o.rough / 100 })}>{t(K + 'make')}</button></Card>
    <Card title={t(K + 'heightBrush')} id="brush">{c.brush([['raise', t(K + 'raise')], ['lower', t(K + 'lower')], ['level', t(K + 'levelTo', { n: n(c.level) })]])}<Num label={t(K + 'levelValue')} unit="m" min={-12000} max={9000} value={c.level} set={(v) => c.setLevel(v ?? 0)} /></Card>
    <Picked c={c} fields={['elevation', 'depth']} />
  </>
}
function WaterPanel(c: Ctx) {
  const { t, W, lang } = c, [o, set] = useState({ warmth: 0, wetness: 100, density: 100, lakes: false }), [cl, whichC] = useGenerator(c, 'climate'), [ri, whichR] = useGenerator(c, 'rivers'), locked = W.origin.rivers === 'imported' || W.origin.rivers === 'edited'
  return <>
    <Card title={t(K + 'climate')} id="climate"><p className="scn-dim">{t(K + 'climateText')}</p>{whichC}<div className="wf-two"><Num label={t(K + 'warmth')} unit="°C" min={-30} max={30} value={o.warmth} set={(v) => set({ ...o, warmth: v ?? 0 })} /><Num label={t(K + 'wetness')} unit="%" min={0} max={400} value={o.wetness} set={(v) => set({ ...o, wetness: v ?? 100 })} /></div><button type="button" className="scn-btn scn-primary" data-make="climate" onClick={() => void c.make(t(K + 'climate'), cl, { warmth: o.warmth, wetness: o.wetness / 100 })}>{t(K + 'make')}</button></Card>
    <Card title={t(K + 'rivers')} id="rivers"><p className="scn-dim">{t(K + (locked ? 'riversKept' : 'riversText'))}</p>{whichR}<Num label={t(K + 'density')} unit="%" min={10} max={500} value={o.density} set={(v) => set({ ...o, density: v ?? 100 })} /><Check on={o.lakes} set={(v) => set({ ...o, lakes: v })} text={t(K + 'makeLakes')} />
      <div className="scn-row"><button type="button" className="scn-btn scn-primary" data-make="rivers" disabled={locked} onClick={() => void c.make(t(K + 'rivers'), ri, { density: o.density / 100, lakes: o.lakes })}>{t(K + 'make')}</button><button type="button" className={'scn-btn' + (c.tool === 'river' ? ' on' : '')} aria-pressed={c.tool === 'river'} onClick={() => c.setTool(c.tool === 'river' ? 'pick' : 'river')}>{t(K + 'drawRiver')}</button>{W.rivers.length ? <button type="button" className="scn-btn scn-danger" onClick={() => c.local(() => ({ ...W, rivers: [], basins: [], origin: { ...W.origin, rivers: 'none' }, provinces: W.provinces.map(({ rivers: _, basin: _b, ...q }) => q) }))}>{t(K + 'clearRivers')}</button> : null}</div>
      {c.tool === 'river' ? <p className="scn-dim">{t(K + 'drawRiverText')}</p> : null}
      <div className="wf-list">{W.rivers.slice(0, 60).map((r) => <div key={r.id} className="wf-item wf-row"><Text bare label={t(K + 'field_name')} value={label(r, lang)} set={(v) => v.trim() && c.local(() => ({ ...W, rivers: W.rivers.map((x) => (x === r ? { ...x, ...(lang === 'kr' ? { name: v.trim() } : {}), names: { ...x.names, [lang === 'kr' ? 'ko' : lang]: v.trim() } } : x)) }))} /><small className="scn-dim">{Math.round(r.flow * 100)}</small><button type="button" className="scn-x" aria-label={t('common.delete')} onClick={() => c.local(() => ({ ...W, rivers: W.rivers.filter((x) => x !== r), origin: { ...W.origin, rivers: 'edited' } }))}>✕</button></div>)}</div></Card>
    <Picked c={c} fields={['climate']} />
  </>
}
function GroundPanel(c: Ctx) {
  const { t, W } = c, [farms, setFarms] = useState(50), [id, which] = useGenerator(c, 'ground')
  return <>
    <Card title={t(K + 'makeGround')} id="make"><p className="scn-dim">{t(K + 'makeGroundText')}</p>{which}<Num label={t(K + 'farms')} unit="%" min={0} max={100} value={farms} set={(v) => setFarms(v ?? 50)} /><button type="button" className="scn-btn scn-primary" data-make onClick={() => void c.make(t(K + 'makeGround'), id, { farms: farms / 100 })}>{t(K + 'make')}</button></Card>
    <Picked c={c} fields={['terrain']} />
    <Card title={t(K + 'palette')} id="palette"><p className="scn-dim">{t(K + 'paletteText')}</p><div className="wf-palette">{GROUNDS.map((g) => <label key={g} className="wf-row"><Color label={t('sim.geo.' + g)} value={W.palette[g] || c.p.terrain[g]} set={(v) => c.local(() => ({ ...W, palette: { ...W.palette, [g]: v } }))} /><span>{t('sim.geo.' + g)}</span></label>)}</div><button type="button" className="scn-btn" disabled={!Object.keys(W.palette).length} onClick={() => c.local(() => ({ ...W, palette: {} }))}>{t(K + 'paletteReset')}</button></Card>
  </>
}
function CountryPanel(c: Ctx) {
  const { t, W, lang } = c, [o, set] = useState({ countries: 12, uneven: 50 }), [id, which] = useGenerator(c, 'admin'), edit = (x: Country, change: Partial<Country>) => c.local(() => ({ ...W, countries: W.countries.map((y) => { if (y !== x) return change.self ? { ...y, self: false } : y; const { made: _, ...q } = { ...y, ...change }; return q }) }))
  return <>
    <Card title={t(K + 'makeCountries')} id="make"><p className="scn-dim">{t(K + 'makeCountriesText')}</p>{which}<Seed c={c} /><div className="wf-two"><Num label={t(K + 'countryCount')} step={1} min={1} max={200} value={o.countries} set={(v) => set({ ...o, countries: v ?? 12 })} /><Num label={t(K + 'uneven')} unit="%" min={0} max={100} value={o.uneven} set={(v) => set({ ...o, uneven: v ?? 50 })} /></div><button type="button" className="scn-btn scn-primary" data-make disabled={!W.provinces.length} onClick={() => void c.make(t(K + 'makeCountries'), id, { countries: o.countries, uneven: o.uneven / 100 })}>{t(K + 'make')}</button></Card>
    <Card title={t(K + 'countries')} id="list"><p className="scn-dim">{t(K + 'assignText')}</p>{c.target ? c.brush([['give', t(K + 'assignBrush')]]) : null}
      <div className="scn-row"><button type="button" className="scn-btn" data-add="country" onClick={() => { let i = W.countries.length + 1; while (W.countries.some((x) => x.id === 'wf' + i)) i++; c.local(() => ({ ...W, countries: [...W.countries, { id: 'wf' + i, name: t(K + 'newCountry', { n: W.countries.length + 1 }), color: c.F.countryColor(W.countries.map((x) => x.color)), ...(W.countries.some((x) => x.self) ? {} : { self: true }) }] })); c.setTarget('wf' + i) }}>{t(K + 'addCountry')}</button><button type="button" className="scn-btn" disabled={!c.target || !c.picked.size} onClick={() => c.patch([...c.picked].filter((k) => W.provinces.find((x) => x.key === k)?.kind === 'land'), { country: c.target })}>{t(K + 'assignPicked')}</button></div>
      <div className="wf-list">{W.countries.map((x) => <div key={x.id} className={'wf-item' + (c.target === x.id ? ' on' : '')}><button type="button" className="wf-pick" aria-pressed={c.target === x.id} onClick={() => c.setTarget(c.target === x.id ? '' : x.id)}><b><Swatch c={x.color} />{label(x, lang)}{x.self ? ' ★' : ''}</b><small>{t(K + 'provincesN', { n: W.provinces.filter((y) => y.country === x.id).length })}</small></button>
        {c.target === x.id ? <div className="wf-edit"><div className="wf-row"><Color label={t(K + 'color')} value={x.color} set={(v) => edit(x, { color: v })} /><Text bare label={t(K + 'field_name')} value={x.name} set={(v) => v.trim() && edit(x, { name: v.trim(), names: { ...x.names, ko: v.trim() } })} /></div><Text label={t(K + 'field_name_en')} value={x.names?.en ?? ''} set={(v) => edit(x, { names: { ...x.names, en: v.trim() } })} /><Pick label={t(K + 'capital')} value={x.capital ?? ''} set={(v) => edit(x, { capital: v || undefined })} of={[['', '—'], ...W.provinces.filter((y) => y.country === x.id).map((y) => [y.key, label(y, lang)] as [string, string])]} /><Check on={!!x.self} set={(v) => edit(x, { self: v })} text={t(K + 'playable')} /><button type="button" className="scn-btn scn-danger" onClick={() => { c.setTarget(''); c.local(() => ({ ...W, countries: W.countries.filter((y) => y !== x), provinces: W.provinces.map((y) => { if (y.country !== x.id) return y; const { country: _, ...q } = y; return q }) })) }}>{t('common.delete')}</button></div> : null}</div>)}</div></Card>
    <Picked c={c} fields={['country', 'state']} />
  </>
}
function PeoplePanel(c: Ctx) {
  const { t, W, n, lang } = c, [o, set] = useState({ population: undefined as number | undefined, urban: 45, cities: undefined as number | undefined, resources: 100, income: 12000 }), [id, which] = useGenerator(c, 'people'), total = W.provinces.reduce((s, x) => s + (x.population ?? 0), 0), edit = (x: City, change: Partial<City>) => c.local(() => ({ ...W, cities: W.cities.map((y) => { if (y !== x) return y; const { made: _, ...q } = { ...y, ...change }; return q }) }))
  return <>
    <Card title={t(K + 'makePeople')} id="make"><p>{t(K + 'worldPeople', { n: n(total), c: W.cities.length })}</p><p className="scn-dim">{t(K + 'makePeopleText')}</p>{which}<div className="wf-two"><Num label={t(K + 'field_population')} step={1} min={0} max={1e11} place={t(K + 'auto')} value={o.population} set={(v) => set({ ...o, population: v })} /><Num label={t(K + 'cityCount')} step={1} min={0} max={3000} place={t(K + 'auto')} value={o.cities} set={(v) => set({ ...o, cities: v })} /></div><div className="wf-three"><Num label={t(K + 'field_urban')} unit="%" min={2} max={95} value={o.urban} set={(v) => set({ ...o, urban: v ?? 45 })} /><Num label={t(K + 'richness')} unit="%" min={0} max={300} value={o.resources} set={(v) => set({ ...o, resources: v ?? 100 })} /><Num label={t(K + 'income')} min={0} max={1e6} value={o.income} set={(v) => set({ ...o, income: v ?? 12000 })} /></div>
      <button type="button" className="scn-btn scn-primary" data-make disabled={!W.provinces.length} onClick={() => void c.make(t(K + 'makePeople'), id, { ...o, urban: o.urban / 100, resources: o.resources / 100 })}>{t(K + 'make')}</button></Card>
    <Picked c={c} fields={['population', 'urban', 'output', 'infra', 'port', 'resources']} />
    <Card title={t(K + 'cities')} id="cities"><div className="scn-row"><button type="button" className={'scn-btn' + (c.tool === 'city' ? ' on' : '')} aria-pressed={c.tool === 'city'} onClick={() => c.setTool(c.tool === 'city' ? 'pick' : 'city')}>{t(K + 'placeCity')}</button></div>
      <div className="wf-list">{[...W.cities].sort((a, b) => b.population - a.population).slice(0, 200).map((x) => <div key={x.id} className={'wf-item' + (c.target === x.id ? ' on' : '')}><button type="button" className="wf-pick" aria-pressed={c.target === x.id} onClick={() => { c.setTarget(c.target === x.id ? '' : x.id); if (c.target !== x.id) c.setFocus([x.province]) }}><b>{label(x, lang)}{x.capital ? ' ★' : ''}</b><small>{n(x.population)}</small></button>
        {c.target === x.id ? <div className="wf-edit"><Text label={t(K + 'field_name')} value={x.name} set={(v) => v.trim() && edit(x, { name: v.trim(), names: { ...x.names, ko: v.trim() } })} /><Text label={t(K + 'field_name_en')} value={x.names?.en ?? ''} set={(v) => edit(x, { names: { ...x.names, en: v.trim() } })} /><Num label={t(K + 'field_population')} step={1} min={0} max={1e9} value={x.population} set={(v) => edit(x, { population: Math.round(v ?? 0) })} /><div className="scn-row"><button type="button" className={'scn-btn' + (c.tool === 'move' ? ' on' : '')} onClick={() => c.setTool('move')}>{t(K + 'moveCity')}</button><button type="button" className="scn-btn scn-danger" onClick={() => { c.setTarget(''); c.local(() => ({ ...W, cities: W.cities.filter((y) => y !== x) })) }}>{t('common.delete')}</button></div></div> : null}</div>)}</div></Card>
  </>
}
function CheckPanel(c: Ctx) {
  const { t, issues } = c
  return <><div className="scn-row"><button type="button" className="scn-btn scn-primary" data-make onClick={() => void c.run(t(K + 'checking'), 'check', {}, (v) => c.setIssues(v.issues as Issue[]))}>{t(K + 'checkNow')}</button></div>
    {issues ? <Card id="issues">{(['error', 'warning', 'note'] as const).map((l) => { const s = issues.filter((i) => i.level === l); return s.length ? <div key={l} className="wf-issues"><h3 className="scn-h">{t(K + 'level_' + l)} <span className="scn-n">{s.length}</span></h3>{s.map((i, k) => <button key={i.code + k} type="button" className={'wf-issue ' + l} disabled={!i.keys?.length} onClick={() => { c.setPicked(new Set(i.keys)); c.setFocus(i.keys!.slice(0, 1)) }}>{t(K + 'check_' + i.code, i.values)}</button>)}</div> : null })}{issues.length ? null : <p>{t(K + 'noIssues')}</p>}</Card> : null}</>
}
function ExportPanel(c: Ctx) {
  const { t, W } = c, [smooth, setSmooth] = useState(75), [relief, setRelief] = useState(true)
  const out = (then: (map: unknown) => void | Promise<void>, strict = false) => void c.run(t(K + 'exporting'), 'check', {}, async (v) => {
    const bad = (v.issues as Issue[]).filter((i) => i.level === 'error')
    if (bad.length) { c.setIssues(v.issues as Issue[]); if (strict) { c.err({ message: t(K + 'fixFirst', { n: bad.length }) }); c.open('check'); c.setIssues(v.issues as Issue[]); return } }
    await c.run(t(K + 'exporting'), 'map', { smooth: smooth / 100, relief }, async (r) => { try { await then(r.map) } catch (e) { c.err(e) } })
  })
  return <>
    <Card title={t(K + 'outOptions')} id="options"><label className="wf-field"><span className="scn-lab">{t(K + 'smooth', { n: smooth })}</span><input type="range" min={0} max={200} value={smooth} disabled={!!W.vector} onChange={(e) => setSmooth(Number(e.target.value))} /></label>{W.vector ? <p className="scn-dim">{t(K + 'smoothVector')}</p> : null}<Check on={relief} set={setRelief} text={t(K + 'withRelief')} /></Card>
    <Card title={t(K + 'outScenario')} id="scenario"><p className="scn-dim">{t(K + 'outScenarioText')}</p><button type="button" className="scn-btn scn-primary" data-out="scenario" onClick={() => out((m) => c.p.makeScenario(m), true)}>{t(K + 'outScenarioGo')}</button></Card>
    <Card title={t(K + 'outMap')} id="map"><p className="scn-dim">{t(K + 'outMapText')}</p><div className="scn-row"><button type="button" className="scn-btn" data-out="map" onClick={() => out((m) => c.p.saveAs('map', m, W.name))}>{t(K + 'outMapSave')}</button><button type="button" className="scn-btn" data-out="maker" onClick={() => out((m) => c.p.openMap(m))}>{t(K + 'outMapOpen')}</button></div></Card>
    <Card title={t(K + 'outWork')} id="work"><p className="scn-dim">{t(K + 'outWorkText')}</p><button type="button" className="scn-btn" data-out="world" onClick={() => void c.run(t(K + 'exporting'), 'pack', {}, (v) => c.p.saveAs('world', v.file, W.name))}>{t(K + 'outWorkSave')}</button></Card>
  </>
}
const PANELS: Record<Step, (c: Ctx) => ReactNode> = { file: FilePanel, land: LandPanel, provinces: ProvincePanel, admin: AdminPanel, height: HeightPanel, water: WaterPanel, ground: GroundPanel, countries: CountryPanel, people: PeoplePanel, check: CheckPanel, export: ExportPanel }

const roots = new WeakMap<HTMLElement, Root>()
/** 화면을 그린다. 다른 세계를 열 때는 fresh로 새로 시작한다 */
export function worldMaker(host: HTMLElement, props: WorldMakerProps & { fresh: string }) {
  let root = roots.get(host)
  if (!root) roots.set(host, (root = createRoot(host)))
  const { fresh, ...rest } = props
  root.render(<Maker key={fresh} {...rest} />)
}
