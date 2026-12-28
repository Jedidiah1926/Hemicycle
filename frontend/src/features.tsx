import { Fragment, useRef, useLayoutEffect } from 'react'
import type { ReactElement } from 'react'
import parse, { Element as ParsedElement } from 'html-react-parser'
import { panel } from './panel'

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
type Feature = {
  name: string
  intro?: string
  heading: string
  parts: ReactElement[]
  content: string
  revision: number
  act: (action: string, value: string | undefined, button: HTMLElement) => void
  edit: (field: Control) => void
}
// The module interface supplies escaped fragments. Convert them to elements,
// without injecting HTML or evaluating handler strings.
function FeatureView({
  name,
  intro,
  heading,
  parts,
  content,
  revision,
  act,
  edit,
}: Feature) {
  const root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const host = root.current!
    // Native change commits typing on blur, including IME and custom pickers.
    function change(e: Event) {
      const el = e.target
      if (
        el instanceof HTMLInputElement ||
        el instanceof HTMLSelectElement ||
        el instanceof HTMLTextAreaElement
      )
        edit(el)
    }
    host.addEventListener('change', change)
    return () => host.removeEventListener('change', change)
  }, [edit])
  return (
    <div
      className="nw-wrap pp-wrap pvk"
      data-pv={name}
      ref={root}
      onClick={(e) => {
        const button = (e.target as Element).closest<HTMLElement>('[data-a]')
        if (button && !button.matches(':disabled'))
          act(button.dataset.a!, button.dataset.v, button)
      }}
      onInput={(e) => {
        const el = e.target
        if (!(el instanceof HTMLInputElement) || el.type !== 'range') return
        const output = el.parentElement?.querySelector('output')
        if (output) output.textContent = el.value + (output.dataset.unit || '')
      }}
      onKeyDown={(e) => {
        const el = e.target as HTMLElement
        if (e.key !== 'Enter' || !el.dataset.enter) return
        e.preventDefault()
        e.stopPropagation()
        el.closest('.nw-row,.pp-card,.pvk-sec')
          ?.querySelector<HTMLElement>(
            '[data-a="' + CSS.escape(el.dataset.enter) + '"]',
          )
          ?.click()
      }}
      onBlur={(e) => {
        const el = e.target as HTMLElement
        if (el.dataset.typed)
          el.dispatchEvent(new Event('change', { bubbles: true }))
      }}
    >
      {intro && <div className="nw-intro">{intro}</div>}
      <Fragment key={revision}>
        {parse(heading + content, {
          replace(node) {
            if (node instanceof ParsedElement && node.name === 'hemi-part') {
              return parts[Number(node.attribs.index)] ?? <></>
            }
          },
        })}
      </Fragment>
    </div>
  )
}
export const featureView = panel(FeatureView)
