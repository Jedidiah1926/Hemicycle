import { Fragment, createElement, isValidElement, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
export { Fragment, createElement as jsx }
import { decodeHTML } from 'entities'
import css from 'style-to-js'

type Attributes = Record<string, unknown>
const plain = (x: unknown) => {
  const s = String(x ?? '')
  return s.includes('&') ? decodeHTML(s) : s
}
const bool = new Set(
  'disabled checked selected multiple readonly required autofocus hidden open controls autoplay loop muted'.split(
    ' ',
  ),
)
const names: Record<string, string> = {
  class: 'className',
  for: 'htmlFor',
  tabindex: 'tabIndex',
  readonly: 'readOnly',
  autofocus: 'autoFocus',
  maxlength: 'maxLength',
  minlength: 'minLength',
  colspan: 'colSpan',
  rowspan: 'rowSpan',
  spellcheck: 'spellCheck',
  autocomplete: 'autoComplete',
  inputmode: 'inputMode',
  crossorigin: 'crossOrigin',
  contenteditable: 'contentEditable',
  srcset: 'srcSet',
}
const camel = (k: string) =>
  names[k] ||
  (/^(stroke-|fill-|clip-|font-|text-|stop-|dominant-)/.test(k)
    ? k.replace(/-([a-z])/g, (_, c) => c.toUpperCase())
    : k)

export const label = plain
export function content(value: ReactNode): ReactNode {
  return typeof value === 'string' ? plain(value) : value
}
// Some formatters are shared by labels and views. Preserve scalar operations
// for labels, while keeping React children intact when composing a view.
function visual(v: unknown) {
  return isValidElement(v) || (Array.isArray(v) && v.some(visual))
}
export function joinViews(items: ReactNode[], separator: ReactNode) {
  if (typeof separator === 'string' && !items.some(visual))
    return items.join(separator)
  return items.map((item, i) => (
    <Fragment key={i}>
      {i ? separator : null}
      {content(item)}
    </Fragment>
  ))
}
export function viewKey(value: ReactNode) {
  return JSON.stringify(value, (key, v) => (key === '_owner' ? undefined : v))
}
export function nativeNodes(view: ReactNode, svg = false) {
  const host = svg
    ? document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    : document.createElement('div')
  const root = createRoot(host)
  const fragment = document.createDocumentFragment()
  try {
    flushSync(() => root.render(view))
    for (const child of Array.from(host.childNodes))
      fragment.append(child.cloneNode(true))
  } finally {
    root.unmount()
  }
  return fragment
}
export function firstNode(view: ReactNode) {
  return nativeNodes(view).firstElementChild
}
export function props(value: string | Attributes): Attributes {
  if (typeof value === 'object' && value) return value
  const out: Attributes = {}
  for (const [, key, a, b, c] of String(value ?? '').matchAll(
    /([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+)))?/g,
  ))
    out[key] = a ?? b ?? c ?? ''
  return out
}
type Binding = (
  element: HTMLElement,
  event: Event | React.SyntheticEvent<HTMLElement>,
) => unknown
export function bindControl(kind: string, handler: Binding) {
  return { ['control:' + kind]: handler }
}
export function fields(name: string, attrs: Attributes) {
  const p: Attributes = {}
  const handlers: [string, string][] = []
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('control:')) continue
    const text = plain(v)
    if (k === 'style') {
      p.style = css(text, { reactCompat: true })
      continue
    }
    if (k === 'selected') continue
    if (k === 'value' && ['input', 'textarea', 'select'].includes(name)) {
      p.defaultValue = text
      continue
    }
    if (k === 'checked') {
      p.defaultChecked = true
      continue
    }
    if (k === 'onclick' || k === 'onchange') {
      handlers.push([k, text])
      continue
    }
    p[camel(k)] = bool.has(k) ? true : text
  }
  const bindings = ['click', 'input', 'mousedown', 'keydown', 'change'].map(
    (kind) => [kind, attrs['control:' + kind] as Binding | undefined] as const,
  )
  for (const [kind, cb] of bindings)
    if (cb && kind !== 'change') {
      const prop = {
        click: 'onClick',
        input: 'onInput',
        mousedown: 'onMouseDown',
        keydown: 'onKeyDown',
      }[kind]
      p[prop!] = (e: React.SyntheticEvent<HTMLElement>) => {
        if (cb(e.currentTarget, e) === false) e.preventDefault()
      }
    }
  const change = bindings[4][1]
  if (
    handlers.length ||
    change ||
    'selected' in attrs ||
    String(attrs.style).includes('!important')
  ) {
    p.ref = (el: HTMLElement | null) => {
      if (!el) return
      for (const [k, text] of handlers) el.setAttribute(k, text)
      if ('selected' in attrs) (el as HTMLOptionElement).defaultSelected = true
      if (String(attrs.style).includes('!important'))
        el.style.cssText = plain(attrs.style)
      if (change) {
        const commit = (e: Event) => change(el, e)
        el.addEventListener('change', commit)
        return () => el.removeEventListener('change', commit)
      }
    }
  }
  return p
}
export const style = (value: unknown) =>
  css(plain(value), { reactCompat: true })
