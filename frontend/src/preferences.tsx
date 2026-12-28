import { panel } from './panel'
export const crumbs = panel(
  ({ group, title }: { group: string; title: string }) => (
    <>
      <span className="mn-crumb">{group}</span>
      <span className="mn-crumb-sep">›</span>
      <h2 className="mn-crumb-current">{title}</h2>
    </>
  ),
)
type Override = {
  own: boolean
  badge: string
  resetLabel: string
  reset: () => void
}
function OverrideBadge(p: Override) {
  return p.own ? (
    <>
      <span className="set-badge">{p.badge}</span>
      <button type="button" className="set-reset" onClick={p.reset}>
        {p.resetLabel}
      </button>
    </>
  ) : null
}
export const overrideBadge = panel(OverrideBadge)
type Link = Override & {
  id: string
  name: string
  hint: string
  enabled: boolean
  toggle: () => void
}
export const playLinks = panel(({ items }: { items: Link[] }) => (
  <>
    {items.map((item) => (
      <div className="set-row" key={item.id}>
        <div className="set-text">
          <div className="set-name">
            {item.name}
            <OverrideBadge {...item} />
          </div>
          <div className="set-desc">{item.hint}</div>
        </div>
        <div className="set-ctl">
          <button
            type="button"
            className="set-switch"
            id={'link_' + item.id}
            role="switch"
            aria-label={item.name}
            aria-checked={item.enabled}
            onClick={item.toggle}
          >
            <i />
          </button>
        </div>
      </div>
    ))}
  </>
))
export const choices = panel(
  ({
    items,
  }: {
    items: { value: string | number; label: string; disabled?: boolean }[]
  }) => (
    <>
      {items.map((o) => (
        <option key={o.value} value={o.value} disabled={o.disabled}>
          {o.label}
        </option>
      ))}
    </>
  ),
)
