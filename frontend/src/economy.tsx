import { panel } from './panel'
type Toolbar = {
  t: (key: string) => string
  view: string
  full: boolean
  preset: string
  ranges: [string, string][]
  range: string
  zoom: boolean
  selectView: (key: string) => void
  selectRange: (key: string) => void
  zones: () => void
  unzoom: () => void
  photo: () => void
  csv: () => void
  toggleFull: () => void
}
export const economyToolbar = panel((m: Toolbar) => {
  const label = (n: number) => m.t('econ.disp.' + n)
  return (
    <>
      {m.full && (
        <span className="econ-seg">
          {Object.entries({ overview: 6, analysis: 7, region: 10 }).map(
            ([key, n]) => (
              <button
                type="button"
                key={key}
                data-view={key}
                className={m.view === key ? 'on' : ''}
                onClick={() => m.selectView(key)}
              >
                {m.t('econ.ui.' + n)}
              </button>
            ),
          )}
          <button
            type="button"
            className="econ-link"
            data-econ-zones=""
            title={label(9)}
            onClick={m.zones}
          >
            {label(10)}
          </button>
        </span>
      )}
      {m.view === 'analysis' && <span className="econ-dim">{m.preset}</span>}
      <span className="econ-seg">
        {m.ranges.map(([key, name]) => (
          <button
            type="button"
            key={key}
            data-range={key}
            className={m.range === key && !m.zoom ? 'on' : ''}
            onClick={() => m.selectRange(key)}
          >
            {name}
          </button>
        ))}
      </span>
      {m.zoom && (
        <button
          type="button"
          className="econ-btn econ-sm"
          data-act="unzoom"
          onClick={m.unzoom}
        >
          {label(12)}
        </button>
      )}
      <span className="econ-grow" />
      <button
        type="button"
        className="econ-btn econ-sm"
        data-act="photo"
        title={label(13)}
        onClick={m.photo}
      >
        {label(16)}
      </button>
      <button
        type="button"
        className="econ-btn econ-sm"
        data-act="csv"
        title={label(14)}
        onClick={m.csv}
      >
        CSV
      </button>
      <button
        type="button"
        className="econ-btn econ-sm"
        data-act="full"
        title={label(15)}
        onClick={m.toggleFull}
      >
        {label(m.full ? 17 : 18)}
      </button>
    </>
  )
})
type Advice = {
  title: string
  aim: string
  action: string
  apply: () => void
  effects: { good: boolean; label: string; result: string }[]
}
export const economicAdvice = panel(
  ({
    items,
    empty,
    note,
    noEffect,
  }: {
    items: Advice[]
    empty: string
    note?: string
    noEffect?: string
  }) => (
    <>
      {!items.length && <div className="econ-dim">{empty}</div>}
      {items.map((x, i) => (
        <div className="econ-do" key={i}>
          <div className="econ-do-m">
            <b>{x.title}</b>
            <small>{x.aim}</small>
            <div className="econ-fxs">
              {!x.effects.length && (
                <span className="econ-dim">{noEffect}</span>
              )}
              {x.effects.map((e, j) => (
                <span
                  key={j}
                  className={'econ-fx ' + (e.good ? 'good' : 'bad')}
                >
                  {e.label} → <b>{e.result}</b>
                </span>
              ))}
            </div>
          </div>
          <button
            type="button"
            className="econ-btn econ-sm"
            data-do={i}
            onClick={x.apply}
          >
            {x.action}
          </button>
        </div>
      ))}
      {note && <div className="econ-dim econ-small">{note}</div>}
    </>
  ),
)
