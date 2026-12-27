type MapOfIds = Record<string, string>
type Change = { key: string; to: string }
type Nation = {
  id: string
  name: string
  color: string
  kind: string
  homeVote?: boolean
}

export function transfer(
  map: MapOfIds,
  known: Set<string>,
  changes: Change[],
  accept: (id: string) => boolean = () => true,
) {
  if (
    !Array.isArray(changes) ||
    changes.some(
      (c) =>
        !c ||
        !known.has(c.key) ||
        typeof c.to !== 'string' ||
        (c.to && !accept(c.to)),
    )
  )
    return []
  const final = new Map(changes.map(({ key, to }) => [key, to]))
  const keys: string[] = []
  for (const [key, to] of final) {
    if ((Object.hasOwn(map, key) ? map[key] : '') === to) continue
    if (to)
      Object.defineProperty(map, key, {
        value: to,
        writable: true,
        enumerable: true,
        configurable: true,
      })
    else delete map[key]
    keys.push(key)
  }
  return keys
}

export function assign(
  subjects: MapOfIds,
  independent: MapOfIds,
  key: string,
  id: string | null,
) {
  if (!id) {
    delete subjects[key]
    return
  }
  transfer(subjects, new Set([key]), [{ key, to: id }])
  delete independent[key]
}
export function release(
  country: Nation,
  keys: string[],
  subjects: MapOfIds,
  independent: MapOfIds,
  free: Nation[],
) {
  const { id, name, color, kind } = country
  free.push({ id, name, color, kind })
  for (const key of keys) {
    delete subjects[key]
    independent[key] = id
  }
}
export function restore<T>(
  country: Nation,
  keys: string[],
  subjects: MapOfIds,
  independent: MapOfIds,
  parliament: T,
) {
  for (const key of keys) assign(subjects, independent, key, country.id)
  const { id, name, color, kind } = country
  return { id, name, color, kind, parliament }
}
export function excluded(subject: Nation | null, independent: boolean) {
  return independent || !!(subject && !subject.homeVote)
}
export function recognize(
  rows: { name: string; [key: string]: unknown }[],
  country: Nation,
  id: () => string,
) {
  if (rows.some((r) => r.name === country.name)) return
  rows.push({
    id: id(),
    name: country.name,
    flag: '',
    flagKey: '',
    flagImg: '',
    bloc: 'nonaligned',
    ideo: '',
    score: 20,
    prevRank: null,
    self: false,
  })
}
