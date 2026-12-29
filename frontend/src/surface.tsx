import { Fragment } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { controls } from './nodes'
export * from './nodes'
type Mount = { root: Root; revision: number; first: ChildNode | null }
const mounts = new WeakMap<HTMLElement, Mount>()
// Some controllers install listeners on the resulting nodes and measure immediately.
// Replace their subtree per render so listeners never accumulate on reused controls.
export function surface(
  host: HTMLElement,
  markup: Parameters<typeof controls>[0],
) {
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
