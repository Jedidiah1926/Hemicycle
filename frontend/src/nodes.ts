import { createElement, type ReactNode } from 'react'
import { decodeHTML } from 'entities'
import css from 'style-to-js'

type Attributes = Record<string, unknown>
type Tag = [string, Attributes?]
type Item = Tag | string | number | boolean | null | undefined | Group
const plain = (x: unknown) => {
  const s = String(x ?? '')
  return s.includes('&') ? decodeHTML(s) : s
}
const empty = new Set('img input br hr wbr source col'.split(' '))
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
// Some synchronous list formatters still use + and Array.join. Carry only opaque
// references across those operations. Ordinary strings are always text nodes.
const refs = new Map<string, Group>()
const prefix = '\uE000' + Math.random().toString(36).slice(2) + ':'
let serial = 0
class Group {
  constructor(readonly items: Item[]) {}
  toString() {
    if (!refs.size) queueMicrotask(() => refs.clear())
    const id = prefix + ++serial + '\uE001'
    refs.set(id, this)
    return id
  }
}
export function nodes(...items: Item[]) {
  return new Group(items)
}
export function props(value: string): Attributes {
  const out: Attributes = {}
  for (const [, key, a, b, c] of String(value ?? '').matchAll(
    /([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+)))?/g,
  ))
    out[key] = a ?? b ?? c ?? ''
  return out
}
type Branch = { name: string; attrs: Attributes; children: (string | Branch)[] }
function tree(value: Item) {
  const root: Branch = { name: '', attrs: {}, children: [] },
    stack = [root]
  function add(item: Item) {
    if (item instanceof Group) {
      item.items.forEach(add)
      return
    }
    const top = stack[stack.length - 1]
    if (Array.isArray(item)) {
      const [name, attrs = {}] = item
      if (name.startsWith('/')) {
        for (let i = stack.length - 1; i > 0; i--)
          if (stack[i].name === name.slice(1)) {
            stack.length = i
            break
          }
        return
      }
      const child: Branch = { name, attrs, children: [] }
      top.children.push(child)
      if (!empty.has(name)) stack.push(child)
      return
    }
    if (item == null || item === '') return
    const s = String(item)
    if (s.includes(prefix)) {
      let pos = 0
      for (const m of s.matchAll(/\uE000[a-z0-9]+:\d+\uE001/g)) {
        if (m.index! > pos) topText(s.slice(pos, m.index))
        add(refs.get(m[0]))
        pos = m.index! + m[0].length
      }
      topText(s.slice(pos))
    } else topText(s)
  }
  function topText(s: string) {
    if (s) stack[stack.length - 1].children.push(plain(s))
  }
  add(value)
  return root.children
}
export function nativeNodes(value: Item, svgRoot = false) {
  const frag = document.createDocumentFragment()
  function append(parent: Node, item: string | Branch, svg = false) {
    if (typeof item === 'string') {
      parent.appendChild(document.createTextNode(item))
      return
    }
    const { name, attrs, children } = item
    svg ||= name === 'svg'
    const el = svg
      ? document.createElementNS('http://www.w3.org/2000/svg', name)
      : document.createElement(name)
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, plain(v))
    for (const c of children) append(el, c, svg)
    parent.appendChild(el)
  }
  for (const c of tree(value)) append(frag, c, svgRoot)
  return frag
}
export function firstNode(value: Item) {
  return nativeNodes(value).firstElementChild
}
type Binding = (
  element: HTMLElement,
  event: Event | React.SyntheticEvent<HTMLElement>,
) => unknown
const pending = new Map<string, Binding>()
export function bindControl(kind: string, handler: Binding) {
  if (!pending.size) queueMicrotask(() => pending.clear())
  const key = String(++serial)
  pending.set(key, handler)
  return 'data-bind-' + kind + '="' + key + '"'
}
export function controls(value: Item, parts: ReactNode[] = []): ReactNode {
  function render(item: string | Branch, key: number): ReactNode {
    if (typeof item === 'string') return item
    const { name, attrs, children } = item
    if (name === 'hemi-part') return parts[Number(attrs.index)] ?? null
    const p: Attributes = { key }
    for (const [k, v] of Object.entries(attrs)) {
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
      if (k.startsWith('on')) continue
      p[camel(k)] = bool.has(k) ? true : text
    }
    const bindings = ['click', 'input', 'mousedown', 'keydown', 'change'].map(
      (kind) =>
        [kind, pending.get(String(attrs['data-bind-' + kind]))] as const,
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
      change ||
      'selected' in attrs ||
      String(attrs.style).includes('!important')
    ) {
      p.ref = (el: HTMLElement | null) => {
        if (!el) return
        if ('selected' in attrs)
          (el as HTMLOptionElement).defaultSelected = true
        if (String(attrs.style).includes('!important'))
          el.style.cssText = plain(attrs.style)
        if (change) {
          const commit = (e: Event) => change(el, e)
          el.addEventListener('change', commit)
          return () => el.removeEventListener('change', commit)
        }
      }
    }
    if (name === 'textarea') {
      p.defaultValue ??= children.join('')
      return createElement(name, p)
    }
    return createElement(name, p, ...children.map(render))
  }
  return tree(value).map(render)
}
export function viewKey(value: Item) {
  return JSON.stringify(tree(value))
}
