// Host-side prototype. Transport validates payloads and resolves the actor.
export type Access =
  | { kind: 'base' | 'free' }
  | { kind: 'exclusive', pack: string }
  | { kind: 'advance', pack: string, freeFrom: number }

export function available(access: Access, owned: ReadonlySet<string>, release: number): boolean {
  if (access.kind === 'advance' && release >= access.freeFrom) return true
  return !('pack' in access) || owned.has(access.pack)
}

export type Role = { country: string, canMove: boolean }
type Unit = { country: string, province: string }
type Table<T> = Readonly<Record<string, T>>
export type World = {
  revision: number
  warfare: boolean
  neighbors: Table<readonly string[]>
  units: Table<Unit>
}
export type Move = { type: 'move', expectedRevision: number, unit: string, to: string }
export type Moved = { type: 'moved', revision: number, unit: string, from: string, to: string }

function own<T>(table: Table<T>, key: string): T | undefined {
  return Object.hasOwn(table, key) ? table[key] : undefined
}

// Only apply ordered events from a trusted journal or host.
export function replay(world: World, event: Moved): World {
  const unit = own(world.units, event.unit)
  if (event.revision !== world.revision + 1 || !unit || unit.province !== event.from) {
    throw new Error('resync-required')
  }
  return {
    ...world, revision: event.revision,
    units: { ...world.units, [event.unit]: { ...unit, province: event.to } }
  }
}

export function decide(world: World, role: Role, command: Move) {
  if (!world.warfare) return 'disabled'
  if (world.revision !== command.expectedRevision) return 'stale'
  const unit = own(world.units, command.unit)
  if (!role.canMove || !unit || unit.country !== role.country) return 'forbidden'
  if (command.to === unit.province || !own(world.neighbors, command.to) ||
      !own(world.neighbors, unit.province)?.includes(command.to)) return 'invalid-route'
  return {
    type: 'moved', revision: world.revision + 1,
    unit: command.unit, from: unit.province, to: command.to
  } as const
}
