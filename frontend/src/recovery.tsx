import { Component, type ErrorInfo, type ReactNode } from 'react'

// Failures stay on this device. A report leaves memory only when the player saves it to a file.
export type Fault = {
  at: string
  kind: 'screen' | 'feature' | 'script' | 'promise' | 'file' | 'save'
  where: string
  name: string
  message: string
  stack: string[]
  count: number
}
const LIMIT = 40
const faults: Fault[] = []
let screenFaults = 0

// ---- 가리기 ----
const text = (v: unknown) => {
  try {
    return String(v ?? '')
  } catch {
    return ''
  }
}
// 세이브 · 나라 이름은 오류 문구에 섞일 수 있어 아는 이름은 먼저 지운다
function knownNames(): string[] {
  const names: string[] = []
  const w = window as any
  try {
    for (const s of w.loadSaveMetas?.() || []) names.push(s?.name)
  } catch {
    /* 목록을 읽을 수 없음 */
  }
  for (const id of ['nationNameInput', 'saveSlotNameInput'])
    names.push(
      (document.getElementById(id) as HTMLInputElement | null)?.value || '',
    )
  return names
    .map((n) => text(n).trim())
    .filter((n) => n.length > 1)
    .sort((a, b) => b.length - a.length)
}
export function redact(value: unknown, names: string[] = []): string {
  let s = text(value).slice(0, 2000)
  if (/JSON/.test(s) && /Unexpected|Expected|Unterminated|Bad |not valid/.test(s))
    return 'Invalid JSON'
  for (const n of names) s = s.split(n).join('…')
  return (
    s
      .replace(/\b(?:data|blob|file):\S+/gi, '…')
      .replace(/\bhttps?:\/\/\S+/gi, '…')
      .replace(/(?:[A-Za-z]:[\\/]|\\\\)[^\n"'`]*/g, '…')
      .replace(/(^|[\s("'`=])~?\/[^\s"'`)]+(?:\/[^\n"'`)]*)?/g, '$1…')
      .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '…')
      // 코드의 속성 이름만 남기고 따옴표 안의 자료는 지운다
      .replace(
        /(\b(?:reading|setting|property|attribute|method)\s+)?(["'`“])([^"'`”\n]*)["'`”]/g,
        (_, lead, quote, body) =>
          lead && /^[A-Za-z_$][\w$]{0,40}$/.test(body)
            ? `${lead}${quote}${body}${quote}`
            : `${lead || ''}“…”`,
      )
      .replace(/[A-Za-z0-9_-]{24,}/g, '…')
      .replace(/[^\x20-\x7E…“”]+/g, '…')
      .replace(/…(?:\s*…)+/g, '…')
      .slice(0, 300)
  )
}
// 게임 파일의 위치만 남긴다. 설치 폴더에는 사용자 이름이 들어 있다
export function frames(stack: unknown): string[] {
  const out: string[] = []
  for (const line of text(stack).split('\n')) {
    const at = line.match(
      /(?:^|[\\/(@])((?:js|lang|presets|electron)[\\/](?:[\w-]+[\\/])*[\w.-]+\.(?:js|cjs)|(?:index|main|maker|map|scenario|challenge|studio|settings|roadmap)\.html)(?:\?[^:]*)?:(\d+):(\d+)/,
    )
    if (!at) continue
    const fn = line.match(/^\s*at (?:async )?([\w$.<>]{1,60}) \(/)?.[1] || ''
    out.push(`${fn ? fn + ' ' : ''}${at[1].replace(/\\/g, '/')}:${at[2]}:${at[3]}`)
    if (out.length === 12) break
  }
  return out
}
const place = (v: unknown) =>
  text(v)
    .replace(/[^\w ./:-]/g, '')
    .slice(0, 80)

// ---- 기록 ----
export function recordFault(kind: Fault['kind'], error: unknown, where = '') {
  const e = error as Error
  const names = knownNames()
  const fault: Fault = {
    at: new Date().toISOString(),
    kind,
    where: place(where),
    name: place(e?.name || typeof error).slice(0, 40),
    message: redact(e?.message ?? error, names),
    stack: frames(e?.stack),
    count: 1,
  }
  const same = faults.find(
    (f) =>
      f.kind === kind &&
      f.where === fault.where &&
      f.message === fault.message &&
      f.stack[0] === fault.stack[0],
  )
  if (same) {
    same.count++
    same.at = fault.at
    return same
  }
  faults.push(fault)
  if (faults.length > LIMIT) faults.shift()
  return fault
}
export const listFaults = () => faults.map((f) => ({ ...f, stack: [...f.stack] }))

// 언어 엔진보다 먼저 읽히므로 글자는 쓸 때 찾는다
const FALLBACK: Record<string, string> = {
  'fault.screen': '이 화면을 표시하지 못했습니다.',
  'fault.screenHint':
    '다른 화면은 계속 쓸 수 있습니다. 다시 그려도 같으면 저장한 뒤 새로 고치세요.',
  'fault.retry': '다시 그리기',
  'fault.report': '오류 기록 저장',
}
const t = (key: string) => {
  try {
    const s = (window as any).i18n?.(key)
    if (s && s !== key) return s as string
  } catch {
    /* 언어 팩을 읽기 전 */
  }
  return FALLBACK[key] || ''
}
const told = new Set<string>()
function tell(id: string, key: string) {
  if (told.has(id)) return
  told.add(id)
  const show = () => {
    try {
      const w = window as any
      if (w.showKbdToast) w.showKbdToast(t(key), 6000)
    } catch {
      /* 화면 준비 전 */
    }
  }
  setTimeout(show, 0)
}

// ---- 화면 하나의 실패를 그 자리에 가둔다 ----
type Props = { host?: Element; reset?: unknown; children?: ReactNode }
type State = { failed: boolean; reset: unknown }
export class Boundary extends Component<Props, State> {
  state: State = { failed: false, reset: this.props.reset }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  // 새 자료로 다시 그리면 실패 표시를 풀고 다시 시도한다
  static getDerivedStateFromProps(props: Props, state: State) {
    return props.reset === state.reset
      ? null
      : { failed: false, reset: props.reset }
  }
  componentDidCatch(error: unknown, info: ErrorInfo) {
    screenFaults++
    const host = this.props.host
    recordFault('screen', error, host?.closest('[id]')?.id || '')
    console.error('[화면]', host?.closest('[id]')?.id || '', error, info.componentStack)
  }
  retry = () => {
    this.setState({ failed: false })
    // 화면에 붙는 처리까지 되살리도록 주인에게 다시 그리게 한다
    try {
      ;(window as any).refreshUI?.()
    } catch (e) {
      recordFault('feature', e, 'retry')
    }
  }
  render() {
    if (!this.state.failed) return this.props.children
    const tag = this.props.host?.tagName.toLowerCase() || 'div'
    if (this.props.host?.namespaceURI !== 'http://www.w3.org/1999/xhtml' || /^(select|datalist|colgroup|option|optgroup)$/.test(tag))
      return null
    const box = (
      <div className="hemi-fault" role="alert">
        <b>{t('fault.screen')}</b>
        <p>{t('fault.screenHint')}</p>
        <button type="button" className="add-btn" onClick={this.retry}>
          {t('fault.retry')}
        </button>
        <button type="button" className="add-btn" onClick={saveReport}>
          {t('fault.report')}
        </button>
      </div>
    )
    if (tag === 'tbody' || tag === 'thead' || tag === 'table') {
      const row = (
        <tr>
          <td colSpan={99}>{box}</td>
        </tr>
      )
      return tag === 'table' ? <tbody>{row}</tbody> : row
    }
    if (tag === 'ul' || tag === 'ol') return <li>{box}</li>
    return box
  }
}
// 경계가 이미 기록했다. React가 같은 오류를 한 번 더 적지 않게 한다
export const rootOptions = { onCaughtError() {} }

// ---- 기능 하나의 실패를 가둔다 ----
export function isolate<R>(name: string, run: () => R): R | undefined {
  try {
    return run()
  } catch (e) {
    recordFault('feature', e, name)
    console.error('[기능]', name, e)
    tell('feature|' + name, 'fault.feature')
  }
}
type Fn = (this: unknown, ...args: unknown[]) => unknown
// 기능 파일들은 window의 공용 함수를 차례로 감싸 자기 화면을 다시 그린다. 한 겹이 실패해도
// 안쪽에서 끝난 일은 살리고 바깥 겹이 이어지게 한다.
//   screensOnly: 자료를 바꾸는 함수. 화면 경계가 잡은 실패에 딸린 오류만 넘기고, 나머지는 그대로 던져 되돌리게 한다
export function isolateLayers(names: string[], screensOnly: string[] = []) {
  for (const name of [...names, ...screensOnly]) {
    const w = window as any
    if (typeof w[name] !== 'function') continue
    const strict = screensOnly.includes(name)
    const calls: { done: boolean; value: unknown }[] = []
    const layer = (fn: Fn): Fn =>
      function (this: unknown, ...args) {
        const inner = { done: false, value: undefined as unknown }
        const seen = screenFaults
        calls.push(inner)
        let value
        try {
          value = fn.apply(this, args)
        } catch (e) {
          calls.length = Math.max(0, calls.indexOf(inner))
          if (!inner.done || (strict && screenFaults === seen)) throw e
          recordFault('feature', e, name)
          console.error('[기능]', name, e)
          tell('feature|' + name, 'fault.feature')
          value = inner.value
        }
        const at = calls.indexOf(inner)
        if (at >= 0) calls.length = at
        const outer = calls[calls.length - 1]
        if (outer) {
          outer.done = true
          outer.value = value
        }
        return value
      }
    let current = layer(w[name])
    Object.defineProperty(window, name, {
      configurable: true,
      enumerable: true,
      get: () => current,
      set: (fn) => {
        current = typeof fn === 'function' && fn !== current ? layer(fn) : fn
      },
    })
  }
}

// ---- 오류 기록 파일 ----
const can = (check: () => unknown) => {
  try {
    return !!check()
  } catch {
    return false
  }
}
export function buildReport() {
  const w = window as any
  const all = new Map<string, Fault>()
  // 설정은 게임 화면 안의 창(iframe)이라 바깥 화면의 기록도 함께 담는다
  for (const from of new Set([w, w.parent, w.top])) {
    try {
      for (const f of from.HemiGameUI?.listFaults?.() || [])
        all.set(JSON.stringify(f), f)
    } catch {
      /* 다른 출처 */
    }
  }
  const root = document.documentElement
  let saves: number | null = null
  try {
    const metas = (w.loadSaveMetas || w.parent.loadSaveMetas)?.()
    if (metas) saves = metas.length
  } catch {
    /* 목록을 읽을 수 없음 */
  }
  return {
    format: 'hemicycle-report@1',
    createdAt: new Date().toISOString(),
    page: place(location.pathname.split('/').pop()),
    version: place((w.HemiRelease || w.parent?.HemiRelease)?.development),
    build: w.HEMI_BUILD?.demo
      ? 'demo'
      : w.hemicycleDesktop
        ? 'desktop'
        : 'browser',
    browser: text(navigator.userAgent).replace(/[^\x20-\x7E]/g, '').slice(0, 240),
    language: place(w.HemiLang?.lang),
    theme: place(root.dataset.themeMode),
    window: { width: innerWidth, height: innerHeight, scale: devicePixelRatio },
    saves,
    support: {
      localStorage: can(() => localStorage.length + 1),
      indexedDB: can(() => window.indexedDB),
      compression: can(() => w.CompressionStream),
    },
    faults: [...all.values()].sort((a, b) => a.at.localeCompare(b.at)),
  }
}
export function saveReport() {
  const name = `hemicycle-report-${new Date().toISOString().slice(0, 16).replace(/\D/g, '')}.json`
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(buildReport(), null, 2)], {
      type: 'application/json',
    }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
// 알림과 함께 기록을 저장할 수 있게 한다 (HemiUI가 없으면 글자만)
export async function faultDialog(message: string) {
  const ui = (window as any).HemiUI
  if (!ui) return
  if (
    await ui.confirm(message, {
      tone: 'warn',
      okText: t('fault.report'),
      cancelText: t('fault.close'),
    })
  )
    saveReport()
}

// ---- 어디서도 잡지 않은 오류 ----
const harmless = (m: string) => /ResizeObserver loop|^Script error\.?$/.test(m)
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener(
    'error',
    (e) => {
      const el = e.target as HTMLScriptElement
      if (el?.tagName === 'SCRIPT') {
        const src = text(el.getAttribute('src'))
        if (/^(?:js|lang|presets)\//.test(src)) {
          recordFault('file', 'not loaded', src)
          tell('file', 'fault.file')
        }
        return
      }
      if (!(e instanceof ErrorEvent) || harmless(e.message)) return
      const f = recordFault('script', e.error ?? e.message)
      tell('script|' + (f.stack[0] || f.message), 'fault.action')
    },
    true,
  )
  window.addEventListener('unhandledrejection', (e) => {
    const name = (e.reason as Error)?.name
    if (name === 'AbortError') return
    const f = recordFault('promise', e.reason)
    tell('script|' + (f.stack[0] || f.message), 'fault.action')
  })
}
