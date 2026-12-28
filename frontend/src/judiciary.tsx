type Judge = {
  id: string
  name: string
  chief: boolean
  status: string
  lean: number
}
type Case = { id: string; votes: Record<string, { v?: string; note?: string }> }
type Bench = {
  judges: Judge[]
  active: Judge[]
  trial?: Case
  label: (key: string) => string
}

function JudicialBench({ judges, active, trial, label }: Bench) {
  const width = Math.max(300, judges.length * 52)
  return (
    <>
      {judges.length > 0 && (
        <svg
          className="pvk-svg"
          viewBox={'0 0 ' + width + ' 92'}
          style={{ maxHeight: 130 }}
          role="img"
          aria-label={label('benchT')}
        >
          {judges.map((j, i) => {
            const x = ((i + 0.5) * width) / judges.length
            const v = trial?.votes[j.id]?.v
            const color = trial
              ? v === 'yes'
                ? '#e5484d'
                : v === 'no'
                  ? '#3987e5'
                  : '#888'
              : 'hsl(' + j.lean * 1.2 + ',55%,48%)'
            return (
              <g key={j.id} opacity={j.status === 'on' ? 1 : 0.35}>
                <title>
                  {j.name} · {label('lean')} {j.lean}
                </title>
                <circle cx={x} cy={26} r={j.chief ? 15 : 12} fill={color} />
                <path
                  d={'M' + (x - 19) + ' 72 q0 -26 19 -26 q19 0 19 26z'}
                  fill={color}
                />
                <text x={x} y={87} textAnchor="middle">
                  {(j.name || '—').slice(0, 5)}
                </text>
              </g>
            )
          })}
        </svg>
      )}
      {trial && (
        <div className="pvk-list">
          {active.map((j) => {
            const vote = trial.votes[j.id]
            return (
              <div className="jd-op" key={j.id}>
                <div className="nw-row">
                  <span style={{ flex: 1 }}>
                    {j.name || label('noName')}
                    {j.chief && (
                      <>
                        {' '}
                        <span className="pp-badge">{label('chief')}</span>
                      </>
                    )}
                  </span>
                  <div className="pp-seg">
                    {['yes', 'no'].map((k) => (
                      <button
                        type="button"
                        key={k}
                        data-a="op"
                        data-v={[trial.id, j.id, k].join('|')}
                        className={vote?.v === k ? 'on' : ''}
                        aria-pressed={vote?.v === k}
                      >
                        {label('op_' + k)}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  className="nw-in"
                  type="text"
                  defaultValue={vote?.note || ''}
                  placeholder={label('opPh')}
                  data-set={'d/cases/#' + trial.id + '/votes/' + j.id + '/note'}
                  aria-label={(j.name || label('noName')) + ' ' + label('opT')}
                />
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}
type ReviewCase = Case & {
  title: string
  status: string
  result: string
  kind: string
  merit: number
  susp: boolean
  summary: string
  who: { id: string; name: string }[]
}
type ReviewProps = Omit<Bench, 'trial'> & {
  cases: ReviewCase[]
  laws: { id: string; title: string }[]
  parties: { id: string; name: string }[]
  review: (key: string) => string
  common: (key: string) => string
}
function ReviewCard({
  trial: c,
  model: m,
}: {
  trial: ReviewCase
  model: ReviewProps
}) {
  const open = c.status === 'open'
  const tone = open
    ? 'mid'
    : c.result === 'upheld' || c.result === 'keep'
      ? 'good'
      : 'bad'
  const merit = m.review(c.kind === 'law' ? 'merit' : 'meritP')
  const heard = Object.keys(c.votes).length > 0
  function button(action: string, text: string, tone = '') {
    return (
      <button
        type="button"
        className={'nw-btn ' + tone}
        data-a={action}
        data-v={c.id}
      >
        {text}
      </button>
    )
  }
  return (
    <details className="pp-card pvk-card" data-k={'r' + c.id} open={open}>
      <summary>
        {c.title}{' '}
        <span className={'pp-badge ' + tone}>
          {m.review(open ? 'open' : c.result)}
        </span>
      </summary>
      {open ? (
        <>
          <div className="pp-slide">
            <span className="nw-lab">{merit}</span>
            <input
              type="range"
              min="0"
              max="100"
              defaultValue={c.merit}
              data-set={'d/cases/#' + c.id + '/merit'}
              aria-label={merit}
            />
            <output data-unit="">{c.merit}</output>
          </div>
          {c.kind === 'law' && (
            <label className="nw-check">
              <input
                type="checkbox"
                data-set={'d/cases/#' + c.id + '/susp'}
                defaultChecked={c.susp}
              />{' '}
              {m.review('susp')}
            </label>
          )}
          <div className="nw-row">
            {button('hear', m.review(heard ? 'again' : 'hear'))}
          </div>
          {heard && (
            <>
              <JudicialBench
                judges={m.judges}
                active={m.active}
                label={m.label}
                trial={c}
              />
              <div className="nw-row">
                <span className="nw-dim" style={{ flex: 1 }}>
                  {c.summary}
                </span>
                {button('decide', m.review('decide'), 'nw-primary')}
              </div>
            </>
          )}
        </>
      ) : (
        <>
          <div className="nw-dim">{c.summary}</div>
          {c.who?.map((w) =>
            c.votes[w.id]?.note ? (
              <div className="pvk-quote" key={w.id}>
                {w.name}: {c.votes[w.id].note}
              </div>
            ) : null,
          )}
          <div className="nw-row">
            {button('news', m.review('news'))}
            {c.result === 'struck' && button('back', m.review('back'))}
          </div>
        </>
      )}
      <div className="nw-row">
        {button('delC', m.common('remove'), 'nw-danger')}
      </div>
    </details>
  )
}
function ReviewCases(m: ReviewProps) {
  const { review: t, laws, parties, cases } = m
  if (!m.active.length)
    return (
      <div className="nw-empty">
        {t('needJudge')}
        <br />
        <br />
        <button type="button" className="nw-btn nw-primary" data-a="toBench">
          {t('toBench')}
        </button>
      </div>
    )
  return (
    <>
      <section className="pvk-sec">
        <div className="nw-sec">{t('newT')}</div>
        <div className="nw-row">
          <select className="nw-in nw-grow" id="rvLaw" aria-label={t('law')}>
            {laws.length ? (
              laws.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))
            ) : (
              <option value="">{t('noLaw')}</option>
            )}
          </select>
          <button
            type="button"
            className="nw-btn nw-primary"
            data-a="law"
            disabled={!laws.length}
          >
            {t('askLaw')}
          </button>
        </div>
        <div className="nw-row">
          <select
            className="nw-in nw-grow"
            id="rvParty"
            aria-label={m.common('party')}
          >
            {parties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="nw-btn"
            data-a="party"
            disabled={!parties.length}
          >
            {t('askParty')}
          </button>
        </div>
      </section>
      {cases.length ? (
        cases.map((c) => <ReviewCard key={c.id} trial={c} model={m} />)
      ) : (
        <div className="nw-empty">{t('none')}</div>
      )}
    </>
  )
}
export const judicialBench = (props: Bench) => <JudicialBench {...props} />
export const reviewCases = (props: ReviewProps) => <ReviewCases {...props} />
