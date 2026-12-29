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

type Text = (key: string, args?: Record<string, string | number>) => string
type Ballot = {
  p: { id: string | number; color: string; name: string }
  n: number
  v: string
}
type Choice = {
  id: string
  name: string
  lean: number
  rows: Ballot[]
  result: string
}
function Slider({
  path,
  title,
  value,
}: {
  path: string
  title: string
  value: number
}) {
  return (
    <div className="pp-slide">
      <span className="nw-lab">{title}</span>
      <input
        type="range"
        min={0}
        max={100}
        defaultValue={value}
        data-set={path}
        aria-label={title}
      />
      <output data-unit="">{value}</output>
    </div>
  )
}
function Remove({
  action,
  id,
  title,
}: {
  action: string
  id: string
  title: string
}) {
  return (
    <button
      data-ic=""
      type="button"
      className="nw-x"
      data-a={action}
      data-v={id}
      aria-label={title}
    >
      ✕
    </button>
  )
}
export function partyBallots({
  rows,
  action,
  id,
  label,
}: {
  rows: Ballot[]
  action: string
  id: string
  label: Text
}) {
  return (
    <div className="pvk-list">
      {rows.map(({ p, n, v }) => (
        <div className="nw-row" key={p.id}>
          <span style={{ flex: 1 }}>
            <i className="pp-dot" style={{ background: p.color || '#888' }} />
            {p.name} {n}
          </span>
          <div className="pp-seg">
            {['yes', 'no', 'abs'].map((k) => (
              <button
                key={k}
                type="button"
                data-a={action}
                data-v={[id, p.id, k].join('|')}
                className={v === k ? 'on' : ''}
                aria-pressed={v === k}
              >
                {label('v_' + k)}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
type Appointment = {
  label: Text
  remove: string
  gap: number
  confirm: boolean
  nominations: Choice[]
  judges: (Judge & { pid: string; start: string; end: string; until: string })[]
  parties: [string, string][]
  today: string
}
export function appointments({
  label: t,
  remove,
  gap,
  confirm,
  nominations,
  judges,
  parties,
  today,
}: Appointment) {
  return (
    <>
      <section className="pvk-sec">
        <div className="nw-sec">{t('nomT')}</div>
        <div className="nw-row">
          <input
            className="nw-in nw-grow"
            type="text"
            id="jdNom"
            list="pvNames"
            placeholder={t('nomPh')}
            aria-label={t('nomT')}
            data-enter="nom"
          />
          <button
            type="button"
            className="nw-btn nw-primary"
            data-a="nom"
            disabled={gap <= 0}
          >
            {t('nom')}
          </button>
        </div>
        {nominations.map((n) => (
          <div key={n.id} className="pp-card pvk-card">
            <div className="nw-row">
              <b>{n.name}</b>
              <span style={{ flex: 1 }} />
              <Remove action="delNom" id={n.id} title={remove} />
            </div>
            <Slider
              path={'d/noms/#' + n.id + '/lean'}
              title={t('lean')}
              value={n.lean}
            />
            {confirm &&
              partyBallots({
                rows: n.rows,
                action: 'nomV',
                id: n.id,
                label: t,
              })}
            <div className="nw-row">
              {confirm && (
                <span className="nw-dim" style={{ flex: 1 }}>
                  {n.result}
                </span>
              )}
              <button
                type="button"
                className="nw-btn nw-primary"
                data-a="confirmN"
                data-v={n.id}
              >
                {t(confirm ? 'runVote' : 'appointNow')}
              </button>
            </div>
          </div>
        ))}
      </section>
      {judges.map((j) => {
        const path = 'd/judges/#' + j.id + '/'
        return (
          <details key={j.id} className="pp-card pvk-card" data-k={'j' + j.id}>
            <summary>
              {j.name || t('noName')}{' '}
              {j.chief && <span className="pp-badge">{t('chief')}</span>}
              {j.status !== 'on' && (
                <span className="pp-badge bad">{t('susp')}</span>
              )}{' '}
              <span className="nw-dim">{j.until}</span>
            </summary>
            <div className="pvk-grid">
              <label className="pvk-f pvk-wide">
                <span>{t('name')}</span>
                <input
                  type="text"
                  className="nw-in"
                  list="pvNames"
                  defaultValue={j.name}
                  data-set={path + 'name'}
                  aria-label={t('name')}
                />
              </label>
              <label className="pvk-f">
                <span>{t('from')}</span>
                <select
                  className="nw-in"
                  data-set={path + 'pid'}
                  aria-label={t('from')}
                  defaultValue={j.pid}
                >
                  {parties.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              {(['start', 'end'] as const).map((k) => (
                <label className="pvk-f" key={k}>
                  <span>{t(k)}</span>
                  <input
                    className="nw-in"
                    type="text"
                    defaultValue={j[k]}
                    placeholder={today}
                    data-set={path + k}
                    data-kind="date"
                    aria-label={t(k)}
                  />
                </label>
              ))}
            </div>
            <Slider path={path + 'lean'} title={t('lean')} value={j.lean} />
            <div className="nw-row">
              {!j.chief && (
                <button
                  type="button"
                  className="nw-btn"
                  data-a="chief"
                  data-v={j.id}
                >
                  {t('makeChief')}
                </button>
              )}
              <button
                type="button"
                className="nw-btn nw-danger"
                data-a="delJ"
                data-v={j.id}
              >
                {t('retire')}
              </button>
            </div>
          </details>
        )
      })}
    </>
  )
}
type Trial = {
  id: string
  name: string
  title: string
  status: string
  date: string
  merit: number
  y: number
  n: number
}
export function courtTrials({
  label: t,
  remove,
  trials,
  enabled,
}: {
  label: Text
  remove: string
  trials: Trial[]
  enabled: boolean
}) {
  return (
    <>
      {trials.map((c) => (
        <div key={c.id} className="pp-card pvk-card">
          <div className="nw-row">
            <b>{c.name}</b>
            <span
              className={
                'pp-badge ' +
                (c.status === 'guilty'
                  ? 'bad'
                  : c.status === 'cleared'
                    ? 'good'
                    : 'mid')
              }
            >
              {t('tr_' + c.status)}
            </span>
            <span style={{ flex: 1 }} />
            <Remove action="delT" id={c.id} title={remove} />
          </div>
          <div className="nw-dim">
            {c.title} · {c.date}
          </div>
          {c.status === 'open' ? (
            <>
              <Slider
                path={'d/trials/#' + c.id + '/merit'}
                title={t('proof')}
                value={c.merit}
              />
              <div className="nw-row">
                <button
                  type="button"
                  className="nw-btn nw-primary"
                  data-a="tryIt"
                  data-v={c.id}
                  disabled={!enabled}
                >
                  {t('rule')}
                </button>
              </div>
            </>
          ) : (
            <div className="nw-dim">{t('yn', { y: c.y, n: c.n })}</div>
          )}
        </div>
      ))}
    </>
  )
}
type Target = { kind: string; ref: string; name: string; title: string }
export function impeachmentMotion({
  label: t,
  targets,
}: {
  label: Text
  targets: Target[]
}) {
  return (
    <section className="pvk-sec">
      <div className="nw-sec">{t('newT')}</div>
      {targets.length ? (
        <>
          <div className="nw-row">
            <select className="nw-in nw-grow" id="imWho" aria-label={t('who')}>
              {targets.map((x) => (
                <option key={x.kind + '|' + x.ref} value={x.kind + '|' + x.ref}>
                  {x.title} — {x.name || t('vacant')}
                </option>
              ))}
            </select>
          </div>
          <div className="nw-row">
            <input
              className="nw-in nw-grow"
              type="text"
              id="imWhy"
              placeholder={t('whyPh')}
              aria-label={t('why')}
              data-enter="move"
            />
            <button type="button" className="nw-btn nw-primary" data-a="move">
              {t('move')}
            </button>
          </div>
        </>
      ) : (
        <div className="nw-dim">{t('noTarget')}</div>
      )}
    </section>
  )
}
