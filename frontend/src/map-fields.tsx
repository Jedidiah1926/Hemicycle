import { renderView } from './surface'
export function mapChips(
  host: HTMLElement,
  items: [string, string, number][],
  active: string,
) {
  renderView(
    host,
    items.map(([key, label, count]) => (
      <button
        key={key}
        type="button"
        className={'mm-chip' + (key === active ? ' active' : '')}
        data-kind={key}
        aria-pressed={key === active}
      >
        {label} {count}
      </button>
    )),
  )
}
export function mapFields(host: HTMLElement, t: (k: string) => string) {
  renderView(
    host,
    <>
      <input
        type="text"
        className="mm-abbr"
        spellCheck={false}
        placeholder="—"
        title={t('map.page.16')}
        aria-label={t('sim.main.23')}
      />
      <input
        type="number"
        className="mm-seats"
        min="0"
        step="1"
        title={t('map.page.17')}
        aria-label={t('sim.party.9')}
      />
      <input
        type="number"
        className="mm-pop"
        min="0"
        step="1"
        placeholder="—"
        title={t('map.page.18')}
        aria-label={t('sim.district.29')}
      />
    </>,
  )
}
