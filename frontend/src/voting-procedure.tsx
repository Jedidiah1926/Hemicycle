import { panel } from './panel'
import {
  votingPerception,
  type Perception,
  type Procedure,
} from './core/voting-procedure'
export { votingPerception }
type T = (key: string) => string
export function PerceptionRecord({ report, t }: { report: Perception; t: T }) {
  const { settings, factors } = votingPerception(report.settings)
  const active = factors.filter((f) => settings[f.method])
  return (
    <details style={{ marginBlock: 8 }} onClick={(e) => e.stopPropagation()}>
      <summary style={{ cursor: 'pointer' }}>
        {t('voteTrust.title')} · {report.score}/40
        {report.voided && <strong> · {t('sim.integrity.voided')}</strong>}
        {report.incident && (
          <strong style={{ color: 'var(--tno-gold)' }}>
            {' '}
            · {t('sim.integrity.' + report.incident.kind)} ·{' '}
            {t('sim.integrity.loss')} {report.incident.loss}%
          </strong>
        )}
      </summary>
      {report.commission && <p>{t('sim.ballot.independence')} {Math.round(report.commission.independence)} · {t('sim.ballot.trust')} {Math.round(report.commission.trust)}</p>}
      {active.map((f) => (
        <div key={f.method}>
          {t('voteTrust.' + f.method)} ·{' '}
          {f.verified
            ? t('voteTrust.' + f.method + 'Check')
            : t('voteTrust.unchecked')}
        </div>
      ))}
      <small>{t('voteTrust.note')}</small>
    </details>
  )
}
export const votingProcedure = panel(
  ({
    value,
    t,
    change,
  }: {
    value: Procedure
    t: T
    change: (next: Procedure) => void
  }) => {
    const { settings, score, factors } = votingPerception(value)
    return (
      <section
        style={{
          border: '1px solid var(--tno-border,#45515d)',
          padding: 12,
          marginBottom: 16,
        }}
      >
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <strong>{t('voteTrust.heading')}</strong>
          <output aria-live="polite" style={{ color: 'var(--tno-neon)' }}>
            {t('voteTrust.title')} · {score}/40
          </output>
        </header>
        <p style={{ fontSize: '.83rem', lineHeight: 1.5 }}>
          {t('voteTrust.note')}
        </p>
        {factors.map(({ method, points, verified }) => {
          const check = `${method}Check` as const
          return (
            <div
              key={method}
              style={{
                paddingBlock: 8,
                borderTop: '1px solid var(--tno-border,#45515d)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <label>
                  <input
                    type="checkbox"
                    data-procedure={method}
                    checked={settings[method]}
                    onChange={(e) =>
                      change({ ...settings, [method]: e.target.checked })
                    }
                  />{' '}
                  {t('voteTrust.' + method)}
                </label>
                <span>+{points}</span>
              </div>
              <label
                style={{
                  display: 'block',
                  margin: '5px 0 0 16px',
                  fontSize: '.85rem',
                  opacity: settings[method] ? 1 : 0.75,
                }}
              >
                <input
                  type="checkbox"
                  data-procedure={check}
                  disabled={!settings[method]}
                  checked={verified}
                  onChange={(e) =>
                    change({ ...settings, [check]: e.target.checked })
                  }
                />{' '}
                {t('voteTrust.' + check)}
              </label>
            </div>
          )
        })}
        <small>{t('voteTrust.scope')}</small>
      </section>
    )
  },
)
