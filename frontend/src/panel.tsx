import type { ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { createStore, useStore } from 'zustand'
import { Boundary, rootOptions } from './recovery'

// Keep one store per mount. Legacy callers measure the DOM as soon as rendering returns.
export function panel<P extends object>(View: ComponentType<P>) {
  const mounts = new WeakMap<HTMLElement, (props: P) => void>()
  return (node: HTMLElement, props: P) => {
    let update = mounts.get(node)
    if (!update) {
      const store = createStore<P>(() => props)
      function Panel() {
        const state = useStore(store)
        return (
          <Boundary host={node} reset={state}>
            <View {...state} />
          </Boundary>
        )
      }
      const root = createRoot(node, rootOptions)
      update = (next) => flushSync(() => store.setState(next, true))
      mounts.set(node, update)
      flushSync(() => root.render(<Panel />))
    } else update(props)
  }
}
