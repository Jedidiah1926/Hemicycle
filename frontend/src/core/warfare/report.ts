import { clamp } from '../simulation-math'
import { hash } from './state'
import type { Env } from './state'
import type { Theatre, Unit } from './types'

/** What the government is told about its own forces. Units with something to
 *  hide report more men, arms and order than they have. */
export function told(t: Theatre, e: Env, u: Unit) {
  const f = t.forces[u.owner], c = t.commanders.find((v) => v.id === u.commander)
  const bias = f.audited > 0 ? 0.04 : clamp(Math.max(f.graft, e.home.graft) * 0.5 + (60 - (c?.loyalty ?? f.loyalty)) / 260, 0, 0.45)
  const up = (v: number, top: number) => v + (top - v) * bias
  return { men: up(u.men, u.full), gear: up(u.gear, 1), org: up(u.org, 85), supply: up(u.supply, 1), morale: up(u.morale, 70), bias }
}
/** Estimate of a foreign formation. Nearby and friendly units are seen better. */
export function seen(t: Theatre, e: Env, u: Unit, near: boolean) {
  const friend = t.wars.some((w) => w.status !== 'ended' && ((w.a.includes(t.home) && w.a.includes(u.owner)) || (w.b.includes(t.home) && w.b.includes(u.owner))))
  const width = friend ? 0.05 : near ? 0.18 : 0.42
  const noise = (k: string) => 1 + (hash(u.id + k + Math.floor(t.day / 30)) - 0.5) * 2 * width
  return { men: u.men * noise('m'), org: clamp(u.org * noise('o')), low: u.men * noise('m') * (1 - width), high: u.men * noise('m') * (1 + width), width }
}
