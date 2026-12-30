import {
  Fragment,
  createElement,
  isValidElement,
  type ElementType,
  type ReactNode,
} from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import css from 'style-to-js'
export { Fragment }

// Screens are redrawn whole, so a list without keys is a fixed sequence, not a keyed list.
export function settle(view: ReactNode): ReactNode {
  return Array.isArray(view) &&
    view.some((v) => Array.isArray(v) || (isValidElement(v) && v.key == null))
    ? createElement(Fragment, null, ...view.map(settle))
    : view
}
export function jsx(
  type: ElementType,
  props: Record<string, unknown> | null,
  ...children: ReactNode[]
) {
  // The text between <textarea> tags is its starting value.
  if (type === 'textarea' && children.length)
    return createElement(type, {
      defaultValue: children.join(''),
      ...props,
    })
  return createElement(type, props, ...children.map(settle))
}

// Formatters shared by plain labels and views: strings stay strings, elements stay elements.
function visual(v: unknown): boolean {
  return isValidElement(v) || (Array.isArray(v) && v.some(visual))
}
export function joinViews(items: ReactNode[], separator: ReactNode) {
  if (typeof separator === 'string' && !items.some(visual))
    return items.join(separator)
  return items.map((item, i) => (
    <Fragment key={i}>
      {i ? separator : null}
      {item}
    </Fragment>
  ))
}
export function viewKey(value: ReactNode) {
  return JSON.stringify(value, (key, v) => (key === '_owner' ? undefined : v))
}
// One-off nodes for places that own their DOM (toolbar slots, SVG export).
// The clones carry no React events, so controls inside must use inlineHandler or delegation.
export function nativeNodes(view: ReactNode, svg = false) {
  const host = svg
    ? document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    : document.createElement('div')
  const root = createRoot(host)
  const fragment = document.createDocumentFragment()
  try {
    flushSync(() => root.render(settle(view)))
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
// A standalone file for download. React treats <html> and <head> as the live page,
// so only the body is rendered here and the shell belongs to a separate document.
export function pageFile(title: string, styles: string, body: ReactNode) {
  const page = document.implementation.createHTMLDocument(title)
  page.documentElement.lang = document.documentElement.lang || 'ko'
  const charset = page.createElement('meta')
  charset.setAttribute('charset', 'utf-8')
  page.head.prepend(charset)
  const sheet = page.createElement('style')
  sheet.textContent = styles
  page.head.append(sheet)
  page.body.append(nativeNodes(body))
  return '<!DOCTYPE html>' + page.documentElement.outerHTML
}

type Handler = (
  element: HTMLElement,
  event: Event | React.SyntheticEvent<HTMLElement>,
) => unknown
// Game handlers take the control first and return false to cancel the browser action.
export const handle =
  (handler: Handler) => (event: React.SyntheticEvent<HTMLElement>) => {
    if (handler(event.currentTarget, event) === false) event.preventDefault()
  }
// React's onChange fires on every keystroke. Text and range fields commit on the native change.
export const onCommit = (handler: Handler) => (el: HTMLElement | null) => {
  if (!el) return
  const commit = (event: Event) => handler(el, event)
  el.addEventListener('change', commit)
  return () => el.removeEventListener('change', commit)
}
export function preselect(el: HTMLOptionElement | null) {
  if (el) el.defaultSelected = true
}
// Tab buttons are cloned into static HTML and found by their onclick text in saved tutorials.
export const inlineHandler =
  (name: 'onclick' | 'onchange', code: string) => (el: HTMLElement | null) => {
    el?.setAttribute(name, code)
  }

const names: Record<string, string> = {
  class: 'className',
  for: 'htmlFor',
  tabindex: 'tabIndex',
  colspan: 'colSpan',
  rowspan: 'rowSpan',
  srcset: 'srcSet',
}
// Attributes stored as data: imported map shapes and scenario focus templates.
export function attributes(source: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(source).map(([key, value]) => {
      const text = String(value ?? '')
      if (key === 'style') return [key, css(text, { reactCompat: true })]
      const name = /^(stroke-|fill-|clip-|font-|text-|stop-|dominant-)/.test(key)
        ? key.replace(/-([a-z])/g, (_, c) => c.toUpperCase())
        : names[key] || key
      return [name, text]
    }),
  )
}
