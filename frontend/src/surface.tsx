import { Fragment, cloneElement, isValidElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { flushSync } from 'react-dom'
import parse, { Element as Tag } from 'html-react-parser'

// Legacy formatters concatenate escaped fragments synchronously. Pass callbacks
// through opaque references, never through handler source or executable strings.
// React retains the handler after parsing. Discard even unused tokens this turn.
type Binding = (
  element: HTMLElement,
  event: Event | React.SyntheticEvent<HTMLElement>,
) => unknown
const pending = new Map<string, Binding>()
let sequence = 0
export function bindControl(
  kind: 'click' | 'input' | 'change' | 'mousedown' | 'keydown',
  handler: Binding,
) {
  if (!pending.size) queueMicrotask(() => pending.clear())
  const key = String(++sequence)
  pending.set(key, handler)
  return 'data-bind-' + kind + '="' + key + '"'
}
function callbacks(node: Tag) {
  const props: Record<
    string,
    (event: React.SyntheticEvent<HTMLElement>) => void
  > = {}
  for (const [kind, prop] of [
    ['click', 'onClick'],
    ['input', 'onInput'],
    ['mousedown', 'onMouseDown'],
    ['keydown', 'onKeyDown'],
  ]) {
    const handler = pending.get(node.attribs['data-bind-' + kind])
    if (handler)
      props[prop] = (e) => {
        if (handler(e.currentTarget, e) === false) e.preventDefault()
      }
  }
  return props
}
// Only for the game's own escaped templates. Never pass mod documents or raw user HTML.
// Keep native commit-on-blur, picker and keyboard semantics for older controls.
export function controls(markup: string) {
  return parse(markup, {
    replace(node) {
      if (node instanceof Tag && node.name === 'script') return <></>
    },
    transform(view, node) {
      if (!isValidElement(view)) return typeof view === 'string' ? view : null
      if (!(node instanceof Tag)) return view
      const props = pending.size ? callbacks(node) : {}
      const change = pending.get(node.attribs['data-bind-change'])
      const selected = node.name === 'option' && 'selected' in node.attribs
      const style = node.attribs.style
      if (
        !change &&
        !Object.keys(props).length &&
        !selected &&
        !style?.includes('!important')
      )
        return view
      return cloneElement(view, {
        ...props,
        ref(el: HTMLElement | null) {
          if (!el) return

          if (selected) (el as HTMLOptionElement).defaultSelected = true
          if (style?.includes('!important')) el.style.cssText = style
          if (change) {
            const commit = (event: Event) => change(el, event)
            el.addEventListener('change', commit)
            return () => el.removeEventListener('change', commit)
          }
        },
      } as React.RefAttributes<HTMLElement>)
    },
  })
}

type Mount = { root: Root; revision: number; first: ChildNode | null }
const mounts = new WeakMap<HTMLElement, Mount>()
// Some controllers install listeners on the resulting nodes and measure immediately.
// Replace their subtree per render so listeners never accumulate on reused controls.
export function surface(host: HTMLElement, markup: string) {
  if (!markup) return clearView(host)
  renderView(host, controls(markup))
}
export function clearView(host: HTMLElement) {
  const mount = mounts.get(host)
  if (mount && mount.first === host.firstChild) mount.root.unmount()
  mounts.delete(host)
  host.replaceChildren()
}
export function renderView(host: HTMLElement, view: React.ReactNode) {
  let mount = mounts.get(host)
  if (!mount || mount.first !== host.firstChild) {
    mount = { root: createRoot(host), revision: 0, first: null }
    mounts.set(host, mount)
  }
  const { root } = mount
  const content = <Fragment key={++mount.revision}>{view}</Fragment>
  flushSync(() => root.render(content))
  mount.first = host.firstChild
}
