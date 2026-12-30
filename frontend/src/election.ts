import type {Party} from './core/parties'
import type {Chamber} from './core/legislation'

type Id = number | string
export type Weight = { id: Id, w: number }
export type Seats = Record<Id, number>

function empty(weights: readonly Weight[]): Seats {
  return Object.fromEntries(weights.map(({ id }) => [id, 0]))
}

// Equal remainders keep input order, including for regional seat pools.
export function largestRemainderAlloc(weights: readonly Weight[], total: number): Seats {
  const result = empty(weights)
  const eligible = weights.filter(p => p.w > 0)
  const sum = eligible.reduce((n, p) => n + p.w, 0)
  if (!sum || total <= 0) return result
  let left = total
  const order = eligible.map(({ id, w }) => {
    const quota = w / sum * total
    result[id] = Math.floor(quota)
    left -= result[id]
    return { id, remainder: quota - result[id] }
  }).sort((a, b) => b.remainder - a.remainder)
  for (const { id } of order) {
    if (left <= 0) break
    result[id]++
    left--
  }
  return result
}

export function computeListSeats(
  weights: readonly Weight[], districtWins: Readonly<Seats>,
  pool: number, total: number, compensationPct = 100
): Seats {
  const result = empty(weights)
  const eligible = weights.filter(p => p.w > 0)
  if (!eligible.length || !Number.isSafeInteger(pool) || pool <= 0) return result
  const parallel = largestRemainderAlloc(eligible, pool)
  const target = largestRemainderAlloc(eligible, total)
  const rate = Math.max(0, Math.min(100, compensationPct ?? 100)) / 100
  let left = pool
  const order = eligible.map(({ id }) => {
    const shortfall = Math.max(0, target[id] - (districtWins[id] ?? 0))
    const quota = parallel[id] + (shortfall - parallel[id]) * rate
    result[id] = Math.floor(quota)
    left -= result[id]
    return { id, remainder: quota - result[id] }
  })

  // Preserve legacy round-robin corrections. When over budget, each pass
  // removes at least one seat because allocated seats exceed the pool.
  const step = left < 0 ? -1 : 1
  order.sort((a, b) => step * (b.remainder - a.remainder))
  while (left !== 0) {
    for (const { id } of order) {
      if (!left) break
      if (step < 0 && result[id] === 0) continue
      result[id] += step
      left -= step
    }
  }
  return result
}

type District = {key:string,partyId:Id}
type Rules = {threshold?:number|string,thresholdSeats?:number|string,compensationPct?:number}
type Region = {id:Id,keys:string[],weights:Weight[]}

export function districtWinners(running:Weight[], seats:number, noise:()=>number, random=Math.random, retain?:(votes:Weight[])=>void):Id[] {
  if(!Number.isSafeInteger(seats) || seats<=0 || !running.length) return []
  const supported=running.filter(p=>p.w>0)
  const pool=supported.length?supported:running
  const scored=pool.map(({id,w})=>({id,w:Math.max(0,w+noise())}))
  if(!scored.some(p=>p.w>0)) {
    const winner=pool[Math.floor(random()*pool.length)].id
    retain?.([])
    return Array(seats).fill(winner)
  }
  retain?.(scored)
  const counts=largestRemainderAlloc(scored,seats)
  return scored.flatMap(({id})=>Array(counts[id]).fill(id))
}

function countWins(results:District[]) {
  const wins:Seats=Object.create(null)
  for(const {partyId} of results) wins[partyId]=(wins[partyId]??0)+1
  return wins
}
export function districtBreakdown(results:District[]) {
  const map:Record<string,Seats>=Object.create(null)
  for(const {key,partyId} of results) {
    const counts=map[key]??=Object.create(null)
    counts[partyId]=(counts[partyId]??0)+1
  }
  return map
}
export function excludedParties(sys:Rules,weights:Weight[],results:District[]) {
  const threshold=parseFloat(String(sys.threshold))||0
  const exemption=parseInt(String(sys.thresholdSeats))||0
  const total=weights.reduce((n,p)=>n+Math.max(0,p.w),0)
  const wins=countWins(results)
  return new Set(weights.filter(p=>p.w>0 && p.w/total*100<threshold &&
    !(exemption>0 && wins[p.id]>=exemption)).map(p=>p.id))
}
export function allocateLists(sys:Rules,weights:Weight[],results:District[],pool:number,total:number,regions:Region[]) {
  const excluded=new Set([...excludedParties(sys,weights,results)].map(String))
  const allowed=(votes:Weight[])=>votes.map(p=>excluded.has(String(p.id))?{...p,w:0}:p)
  if(!regions.length) return computeListSeats(allowed(weights),countWins(results),pool,total,sys.compensationPct)
  const pools=largestRemainderAlloc(regions.map(r=>({id:r.id,w:r.keys.length})),pool)
  const seats=empty(weights)
  for(const region of regions) {
    const keys=new Set(region.keys)
    const wins=countWins(results.filter(d=>keys.has(d.key)))
    const size=pools[region.id]
    const local=computeListSeats(allowed(region.weights),wins,size,region.keys.length+size,sys.compensationPct)
    for(const [id,n] of Object.entries(local)) seats[id]=(seats[id]??0)+n
  }
  return seats
}

type Candidate = Weight & {err:number}
type Vote = {partyId:Id,pct:number,electors?:number}
type Mode = 'plurality'|'runoff'|'electoral'
function percentages(weights:Weight[],even:boolean):Vote[] {
  const sum=weights.reduce((n,p)=>n+p.w,0)
  return weights.map(({id,w})=>({partyId:id,pct:sum?w/sum*100:even?100/weights.length:0}))
    .sort((a,b)=>b.pct-a.pct)
}
export function electionRounds(mode:Mode,candidates:Candidate[],electors:Id[],random=Math.random) {
  let round1:Vote[],round2:Vote[]|null=null
  if(mode==='electoral') {
    const counts=new Map(candidates.map(p=>[p.id,0]))
    let total=0
    for(const id of electors) if(counts.has(id)) {
      counts.set(id,counts.get(id)!+1)
      total++
    }
    round1=Array.from(counts,([partyId,n])=>({partyId,electors:n,pct:total?n/total*100:0}))
      .sort((a,b)=>b.electors-a.electors)
  } else {
    round1=percentages(candidates.map(({id,w,err})=>({id,w:Math.max(0,w+(random()*2-1)*err)})),true)
    if(mode==='runoff' && round1.length>1 && round1[0].pct<50) {
      // Preserve ballot order for random draws and tied results.
      const finalists=new Map(round1.slice(0,2).map(v=>[v.partyId,v.pct]))
      round2=percentages(candidates.filter(c=>finalists.has(c.id)).map(({id})=>
        ({id,w:Math.max(0,finalists.get(id)!+(random()*20-10))})),false)
    }
  }
  return {round1,round2,winnerPartyId:(round2??round1)[0]?.partyId??null}
}

type Poll = {prob:number,err?:number,includeInd?:boolean}
type Polling = Record<Id,Poll>
type Entrant = {id:Id,runs:boolean,independent:boolean}
export function listWeights(parties:Entrant[],polls:Polling,effective:Polling,
    separate?:Record<Id,number>|null,random=Math.random) {
  const sample=(prob:number,err=0)=>Math.max(0,prob+(random()*2-1)*err)
  const weights=parties.map(({id,runs})=>{
    const poll=effective[id]??{prob:0}
    const origProb=separate ? (Number(separate[id])||0)+(poll.prob-(polls[id]?.prob||0)) : poll.prob
    return {id,w:runs?sample(origProb,poll.err):0,origProb}
  })
  const swing=polls.__swing__??{prob:0}
  const votes=sample(swing.prob,swing.err)
  const ratio=random()
  const accepts=parties.map(p=>p.runs && (!p.independent || swing.includeInd))
  const uniform=accepts.map(ok=>ok?random():0)
  const affinity=weights.map((p,i)=>{
    const factor=0.5+random()
    return accepts[i]?p.w*factor:0
  })
  const sumA=uniform.reduce((a,b)=>a+b,0)
  const sumB=affinity.reduce((a,b)=>a+b,0)
  return weights.map((p,i)=>{
    const a=sumA>0?votes*ratio*(uniform[i]/sumA):0
    const b=sumB>0?votes*(1-ratio)*(affinity[i]/sumB):0
    return {...p,w:p.w+(a+b)}
  })
}

// Reserve fixed regional seats first. Reduce each party's list seats before its district wins.
export function finalizeSeats(weights:(Weight & {origProb:number})[],districts:District[],
    lists:Seats,budget:number|null,random=Math.random) {
  const wins=countWins(districts)
  const listSeatMap={...lists}
  const seatMap=weights.map(({id,origProb})=>({id,origProb,n:(wins[id]||0)+(lists[id]||0)}))
  const dropped=new Set<number>()
  if(budget!=null && seatMap.reduce((n,p)=>n+p.n,0)>budget) {
    const capped=largestRemainderAlloc(seatMap.map(p=>({id:p.id,w:p.n})),Math.max(0,budget))
    for(const p of seatMap) {
      p.n=capped[p.id]
      const count=wins[p.id]||0
      listSeatMap[p.id]=Math.max(0,p.n-count)
      if(count<=p.n) continue
      const mine=districts.flatMap((d,i)=>d.partyId===p.id?[i]:[])
      for(let i=mine.length-1;i>0;i--) {
        const j=Math.floor(random()*(i+1))
        ;[mine[i],mine[j]]=[mine[j],mine[i]]
      }
      for(const i of mine.slice(0,count-p.n)) dropped.add(i)
    }
  }
  return {seatMap,listSeatMap,districtResults:districts.filter((_,i)=>!dropped.has(i)),
    droppedDistrictKeys:Array.from(dropped,i=>districts[i].key)}
}

type ElectionParty=Party & {factionElection?:string}
type Split=(p:ElectionParty,ch:Chamber,total:number,previous:number,previousFactions:number[])=>Seats
export function applyChamberSeats(parties:ElectionParty[],ch:Chamber,
    results:{id:Id,n:number}[],reserved:Seats,split:Split) {
  const key=({house:'seatsHouse',senate:'seatsSenate',third:'seatsThird'} as const)[ch]
  const totals=new Map(results.map(p=>[p.id,p.n]))
  let hadSplit=false,hadFactions=false
  for(const p of parties) {
    const previous=p[key]||0
    const factions=p.factions??[]
    p[key]=(totals.get(p.id)||0)+(reserved[p.id]||0)
    if(!factions.length) continue
    if(p.factionElection==='split') {
      const seats=split(p,ch,p[key],previous,factions.map(f=>f[key]||0))
      for(const f of factions) f[key]=seats[f.id]||0
      hadSplit=true
    } else {
      for(const f of factions) f[key]=0
      hadFactions=true
    }
  }
  return {hadSplit,hadFactions}
}

type Returns = {
  districts: {key:string; votes:Weight[]; declared:Id[]; tie?:Id}[]
  weights: Weight[]
  groups: Region[]
  sys: Rules
  pool:number
  total:number
  budget:number|null
}

// Vote weights are the original continuous tallies, never reconstructed from rounded percentages.
export function recountMandates(record: {
  parties: {id:Id; seats:number}[]
  districtResults: {partyId:Id; originalWinner?:Id}[]
  review: {lists:Seats; returns?:Returns}
}) {
  const data=record.review.returns
  let altered=0
  const totals:Seats=Object.create(null)
  let listChanges=0
  if(data){
    const districts:District[]=[]
    for(const {key,votes,declared,tie} of data.districts){
      const counts=votes.length ? largestRemainderAlloc(votes,declared.length)
        : {[tie!]:declared.length}
      const remaining={...counts}
      for(const id of declared){
        if(remaining[id]>0) remaining[id]--
        else altered++
      }
      const ids=votes.length?votes.map(p=>p.id):[tie!]
      for(const id of ids) for(let i=0;i<counts[id];i++) districts.push({key,partyId:id})
    }
    const lists=allocateLists(data.sys,data.weights,districts,data.pool,data.total,data.groups)
    const wins=countWins(districts)
    const seats=data.weights.map(({id})=>({id,w:(wins[id]||0)+(lists[id]||0)}))
    const budget=data.budget
    const capped=budget!==null && seats.reduce((n,p)=>n+p.w,0)>budget
      ? largestRemainderAlloc(seats,Math.max(0,budget)) : null
    for(const {id,w} of seats){
      totals[id]=capped?.[id]??w
      listChanges+=Math.abs(Math.max(0,totals[id]-(wins[id]||0))-(record.review.lists[id]||0))
    }
  } else {
    Object.assign(totals,record.review.lists)
    for(const d of record.districtResults){
      const winner=d.originalWinner??d.partyId
      if(winner!==d.partyId) altered++
      totals[winner]=(totals[winner]||0)+1
    }
  }
  const changes=record.parties.map(p=>({id:p.id,seats:totals[p.id]||0,delta:(totals[p.id]||0)-p.seats}))
  return {changes,altered,fromVotes:!!data,listChanges,mismatch:altered>0||listChanges>0||changes.some(p=>p.delta!==0)}
}
