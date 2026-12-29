export type Country = {
  id: string | number
  name?: string
  self?: boolean
  bloc?: string
  defenseBloc?: string
  memberships?: string
  relation?:
    'ally' | 'hostile' | 'war' | 'overlord' | 'subject' | 'neutral' | ''
  investor?: boolean
}

export function externalSources(rows: Country[] = []) {
  const sources: Record<string, string[]> = {
    suzerain: [],
    ally: [],
    enemy: [],
    org: [],
    capital: [],
  }
  if (!Array.isArray(rows)) return sources
  const home = rows.find((r) => r?.self)
  if (!home) return sources
  if (typeof home.memberships === 'string')
    sources.org = [
      ...new Set(
        home.memberships
          .split(/[,;\n]/)
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    ]
  for (const r of rows) {
    if (!r || r.self || r.id == null || String(r.id) === String(home.id))
      continue
    const name = (typeof r.name === 'string' && r.name.trim()) || String(r.id)
    // An explicit bilateral relationship takes precedence over the bloc treaty.
    if (r.relation === 'overlord') sources.suzerain.push(name)
    else if (r.relation === 'war' || r.relation === 'hostile')
      sources.enemy.push(name)
    else if (
      r.relation === 'ally' ||
      (!r.relation &&
        home.bloc &&
        home.defenseBloc === home.bloc &&
        r.bloc === home.bloc)
    )
      sources.ally.push(name)
    if (r.investor === true) sources.capital.push(name)
  }
  return sources
}
