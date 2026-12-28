import { panel } from './panel'
type Entry = {
  id: string
  name: string
  color: string
  count: number
  abbr?: string
  title?: string
}
type Legend = { items: Entry[]; active: string; pick: (id: string) => void }
type Countries = Legend & {
  locked: boolean
  tint: (id: string, hex: string) => void
  save: () => void
}
export const countries = panel(
  ({ items, active, locked, pick, tint, save }: Countries) => (
    <>
      {items.map((c) => (
        <div
          key={c.id}
          className={'wm-nation ' + (active === c.id ? 'on' : '')}
        >
          <span className="wm-swatch">
            <i style={{ background: c.color }} />
            <input
              type="color"
              data-wm-tint={c.id}
              defaultValue={c.color}
              aria-label={c.title}
              title={c.title}
              disabled={locked}
              onInput={(e) => tint(c.id, e.currentTarget.value)}
              ref={(el) => {
                if (el) {
                  if (el.value !== c.color) el.value = c.color
                  el.onchange = save
                }
              }}
            />
          </span>
          <button
            type="button"
            className="wm-country"
            data-wm-country={c.id}
            aria-pressed={active === c.id}
            onClick={() => pick(c.id)}
          >
            <span>{c.name}</span>
            <b>{c.count}</b>
          </button>
        </div>
      ))}
    </>
  ),
)
export const zones = panel(
  ({ items, active, pick, empty }: Legend & { empty: string }) => (
    <>
      {!items.length && <p className="wm-dim">{empty}</p>}
      {items.map((z) => (
        <button
          key={z.id}
          type="button"
          className={'wm-country ' + (z.id === active ? 'on' : '')}
          data-we-zone={z.id}
          onClick={() => pick(z.id)}
        >
          <i style={{ background: z.color }} />
          <span>
            {z.name}
            {z.abbr && (
              <>
                {' '}
                <small>{z.abbr}</small>
              </>
            )}
          </span>
          <b>{z.count}</b>
        </button>
      ))}
    </>
  ),
)
