// What a government does about technology when nobody steers it.
import { clamp } from '../simulation-math'
import { interest, z, type Reading } from '../eras/model'
import type { Content, Country, Id, Metric, State } from '../eras/types'
import { ceiling } from './diffusion'
import { absorption, agenda, migration, setQueue, slots } from './research'
import { followers } from './outlook'

type Around = { attraction: number; known: (id: Id, country: Id) => number; channel?: (country: Id) => number; random: () => number }
/** Once a year: what to research, which spread to pay for, what to take over from abroad, and whether to hold on to trained people. */
export function govern(content: Content, s: State, self: Id, c: Country, r: Reading, o: Around) {
  const d = c.research
  const worth = (id: Id) => Object.entries(content.techs.get(id)?.effects ?? {}).reduce((n, [k, v]) => n + (interest[k as Metric] ?? 0.1) * v, 0)
  // States back a few promising projects, better known ones first, and see them through.
  const going = d.queue.filter((id) => content.techs.has(id) && !r.techs.has(id)), room = slots(r) - going.length
  if (room > 0) {
    const next = agenda(content, r, s.alternate).filter((x) => !going.includes(x.t.id))
      .map(({ t, fit }) => ({ id: t.id, v: 1.5 * o.known(t.id, self) + fit + worth(t.id) + 0.1 * (followers(content).get(t.id)?.length ?? 0) - 0.08 * (t.cost ?? 10) + (c.progress[t.id] ?? 0) + 1.2 * o.random() }))
      .sort((a, b) => b.v - a.v).slice(0, room)
    setQueue(content, c, [...going, ...next.map((x) => x.id)], r)
  }
  // Money helps where money is what is missing.
  const means = clamp(Math.round(1 + 2 * z(c.metrics.admin)), 0, 3)
  d.support = Object.keys(c.adoption).filter((id) => content.techs.has(id) && !d.restrain.includes(id) && c.adoption[id] < 0.6 && ['cost', 'infra'].includes(ceiling(r, content.techs.get(id)!).limit))
    .sort((a, b) => worth(b) - worth(a)).slice(0, means)
  if (absorption(r) > 0.3) {
    const wanted = Object.keys(c.progress).filter((id) => !(id in d.licences) && o.known(id, self) > 0.3).sort((a, b) => o.known(b, self) - o.known(a, self))[0]
    if (wanted && Object.keys(d.licences).length < 2) {
      const from = Object.entries(s.countries).find(([id, x]) => id !== self && x.techs.includes(wanted) && (self !== s.home || !o.channel || o.channel(id) > 0))?.[0]
      if (from) d.licences[wanted] = from
    }
  }
  const flow = migration(r, o.attraction)
  d.talentPolicy = flow < -1.5 ? 'keep' : 'none'
}
