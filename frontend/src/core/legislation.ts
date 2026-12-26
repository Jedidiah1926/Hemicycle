export const chambers = ['house', 'senate', 'third'] as const
export type Chamber = typeof chambers[number]
type Status = 'pending' | 'pass' | 'fail' | 'skip'
type Ratio = { numer?: number, denom?: number }
export type Count = { yea: number, nay: number, abs: number, total: number, required: number }
export type Bill = Ratio & {
  threshold?: number
  chamberThresholds?: Partial<Record<Chamber, Ratio>>
  committeeStatus?: string
  tabledTo?: string
  isNoConfidence?: boolean
  vetoStatus?: string
  voteDate?: string
} & Partial<Record<`${Chamber}Status`, Status>> &
    Partial<Record<`${Chamber}Vote`, Partial<Count> | null>>

export function thresholdFor(bill: Bill | null, ch: Chamber) {
  const c = bill?.chamberThresholds?.[ch]
  if (c?.numer && c.denom) return { threshold: c.numer / c.denom, numer: c.numer, denom: c.denom }
  return { threshold: bill?.threshold || 0.5, numer: bill?.numer, denom: bill?.denom }
}

// Legacy fractions are strict, except unanimity.
export function requiredSeats(total: number, threshold: number) {
  return threshold >= 1 ? total : Math.floor(total * threshold) + 1
}

export function status(b: Bill, active: readonly Chamber[], veto: string) {
  if (b.committeeStatus === 'fail' && (b.tabledTo || 'parliament') === 'parliament') return 'failed'
  if (active.some(c => b[`${c}Status`] === 'fail' || (c !== 'house' && b[`${c}Status`] === 'skip'))) return 'failed'
  if (!active.every(c => b[`${c}Status`] === 'pass')) return 'pending'
  if (veto !== 'none' && !(b.isNoConfidence && veto === 'pm')) {
    if (b.vetoStatus === 'vetoed') return 'vetoed'
    if (b.vetoStatus !== 'signed') return 'awaiting_veto'
  }
  return 'passed'
}

export function blocked(b: Bill, ch: Chamber, active: readonly Chamber[]) {
  const i = active.indexOf(ch)
  if (i < 0) return 'inactive'
  const prior = active.slice(0, i).map(c => b[`${c}Status`])
  if (prior.includes('fail') || prior.includes('skip')) return 'failed'
  if (prior.includes('pending')) return 'waiting'
  const current = b[`${ch}Status`]
  return current && current !== 'pending' ? 'recorded' : null
}

type Seat = {partyId?: unknown, partyName?: string, partyStatus?: string}
export function vacant(d: Seat) { return d.partyId == null && d.partyName === 'Vacant' }

export function tally<T>(rows: readonly T[], eligible: (d:T)=>boolean, vote: (d:T,i:number)=>string | undefined) {
  const counts = { yea:0, nay:0, abs:0, total:0 }
  rows.forEach((d,i) => {
    if (!eligible(d)) return
    counts.total++
    const v = vote(d,i)
    if (v === 'yea' || v === 'nay' || v === 'abs') counts[v]++
  })
  return counts
}

export function chamberCount(seats: Seat[], votes: Record<number,string>, cast?: Set<number>) {
  return tally(seats, d => !vacant(d) && d.partyStatus !== 'banned',
    (_,i) => !cast || cast.has(i) ? votes[i] : undefined)
}

export function council(rows: {vacant:boolean, voteKey:string}[], votes: Record<string,string>, threshold: number) {
  const counts = tally(rows, d => !d.vacant, d => votes[d.voteKey])
  const required = requiredSeats(counts.total, threshold)
  return { ...counts, required, result: counts.yea >= required ? 'pass' : 'fail' }
}

export function resolve(b: Bill, ch: Chamber, active: readonly Chamber[], counts: Omit<Count,'required'>, at: string) {
  const error = blocked(b,ch,active)
  if (error) throw Error(error)
  const rule = thresholdFor(b,ch)
  const required = requiredSeats(counts.total, rule.threshold)
  const result = counts.yea >= required ? 'pass' : 'fail'
  const vote = { ...counts, required }
  const patch: Bill = {}
  patch[`${ch}Status`] = result
  patch[`${ch}Vote`] = vote
  const skipped = result === 'fail' ? active.slice(active.indexOf(ch)+1) : []
  for (const c of skipped) {
    patch[`${c}Status`] = 'skip'
    patch[`${c}Vote`] = null
  }
  return { patch, history: [
    { chamber:ch, result, date:b.voteDate || '', ...vote, ...rule, at },
    ...skipped.map(chamber => ({ chamber, result:'skip', date:'', at }))
  ] }
}

type CommitteeSeat = { pid: string | number, v: string }
export function committeeTally(seats: CommitteeSeat[]) {
  return tally(seats, () => true, seat => seat.v)
}

export function committee(seats: CommitteeSeat[], composition: {id:string | number,n:number}[]) {
  const {yea,nay,abs} = committeeTally(seats)
  const stances = Object.fromEntries(composition.map(p => {
    const t = committeeTally(seats.filter(s => String(s.pid) === String(p.id)))
    const options = ['yea','nay','abs'] as const
    return [p.id, options.reduce((a,k) => t[k] > t[a] ? k : a)]
  }))
  const total = composition.reduce((sum,p) => sum + p.n,0)
  const required = requiredSeats(total,0.5)
  return {yea,nay,abs,total,required,stances,result:yea >= required ? 'pass' : 'fail'}
}

type Committee = {id:string | number, tags?:string[]}
export function suggest(tags:string[], committees:Committee[]) {
  const keys = tags.map(t => t.trim())
  return committees.find(c => c.tags?.some(t => keys.includes(t))) ?? null
}

export function propose(draft: {
  id:string, title:string, content:string, articles:{title:string,text:string}[],
  kind:'law'|'constitution', threshold:number, numer:number|null, denom:number|null,
  chamberThresholds:Partial<Record<Chamber,Ratio>> | null, tags:string[]
}, parent:{id:string|number, version?:number} | null, councilMode:boolean, committees:Committee[]) {
  const selected = councilMode ? null : suggest(draft.tags, committees)
  return {
    ...draft, version:parent ? (parent.version || 1)+1 : 1,
    parentBillId:parent?.id ?? null, isAmendment:!!parent, voteHistory:[],
    houseStatus:'pending', senateStatus:'pending', thirdStatus:'pending',
    houseVote:null, senateVote:null, thirdVote:null,
    tabledTo:councilMode ? 'council' : 'parliament',
    committeeId:selected?.id ?? null, committeeStatus:selected ? 'pending' : null, committeeVote:null
  }
}

export function reviewBlock(b:Bill, hasCommittee:boolean) {
  if (!hasCommittee || (b.tabledTo || 'parliament') !== 'parliament' || b.committeeStatus === 'pass') return null
  return b.committeeStatus === 'fail' ? 'failed' : 'waiting'
}
