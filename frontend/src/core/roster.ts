import { chambers, type Chamber } from './legislation'

type Id = string | number
const seatKeys = { house:'seatsHouse', senate:'seatsSenate', third:'seatsThird' } as const
type Party = { id:Id, ideologyId?:Id, status?:string, inHouse?:boolean, inSenate?:boolean, inThird?:boolean } & Partial<Record<typeof seatKeys[Chamber],Id>>
type Member = { name?:string, photo?:string, vacant?:boolean, factionId?:Id|null, personId?:Id }
type Listed = Member & { id:Id }
type District = Member & { partyId:Id|null }
type Independent = Listed & { chamber:Chamber, seatIndex:number, districtKey:string|null, ideologyId:Id|null }
type ListRef = { type:'list', chamber:Chamber, partyId:Id, memberId:Id }
type DistrictRef = { type:'district', chamber:Chamber, key:string }
type Ref = ListRef | DistrictRef | { type:'independent', memberId:Id }
export type Office = { id?:Id, name?:string, photo?:string, position?:string, linkedSeat?:Ref|null, partyId?:Id|null }
type Table<T> = Record<Chamber,Record<string,T>>
export interface Roster {
  parties:Party[]
  listMembers:Table<Listed[]>
  districtMembers:Table<District>
  independents:Independent[]
  cabinetMembers?:Office[]
  deputyPms?:Office[]
  president?:Office
  pm?:Office
  pmNominee?:Office
  collectiveChair?:Office
}
export function emptyRoster() {
  return {listMembers:{house:{},senate:{},third:{}},districtMembers:{house:{},senate:{},third:{}},independents:[]}
}

type Change = {ref:Ref,field:'name'|'photo'|'status'|'ideologyId'|'factionId',value:Id|null}
type Transfer = {ref:ListRef|DistrictRef,from:Id,to:Id}
export type RosterCommand =
  | ({type:'member.change'} & Change)
  | {type:'member.transfer',ref:ListRef|DistrictRef,to:Id}
  | {type:'member.vacate',ref:DistrictRef}
export type RosterEvent =
  | ({type:'member.changed'} & Change)
  | ({type:'member.transferred'} & Transfer)
  | {type:'member.vacated',ref:DistrictRef,from:Id}

const same = (a:unknown,b:unknown) => a != null && b != null && String(a)===String(b)
const independent = (p:Party) => same(p.ideologyId,9999)
function party(s:Roster,id:Id) {
  const p=s.parties.find(p=>same(p.id,id))
  if (!p) throw Error('unknown-party')
  return p
}
export function lookup(s:Roster,r:Ref):Member {
  if (r.type!=='independent' && !chambers.includes(r.chamber)) throw Error('invalid-chamber')
  let m:Member|undefined
  if (r.type==='list') {
    const lists=s.listMembers[r.chamber]
    if (Object.hasOwn(lists,r.partyId)) m=lists[r.partyId].find(x=>same(x.id,r.memberId))
  } else if (r.type==='district') {
    const districts=s.districtMembers[r.chamber]
    if (Object.hasOwn(districts,r.key)) m=districts[r.key]
  } else if (r.type==='independent') m=s.independents.find(x=>same(x.id,r.memberId))
  if (!m) throw Error('unknown-member')
  if (m.vacant) throw Error('vacant')
  return m
}

export function decideRoster(s:Roster,c:RosterCommand):RosterEvent {
  const m=lookup(s,c.ref)
  if (c.type==='member.change') {
    const {ref,field,value}=c
    const id=value===null || typeof value==='string' || Number.isSafeInteger(value)
    const valid=((field==='name'||field==='photo') && typeof value==='string') ||
      (ref.type==='independent'
        ? (field==='status' && (value==='active'||value==='banned')) || (field==='ideologyId' && id)
        : field==='factionId' && id)
    if (!valid) throw Error('invalid-member-field')
    return {type:'member.changed',ref,field,value}
  }
  const ref=c.ref
  const source=ref.type==='list'?ref.partyId:(m as District).partyId
  if (source==null) throw Error('missing-affiliation')
  const from=party(s,source)
  const key=seatKeys[ref.chamber]
  const n=Number(from[key] ?? 0)
  if (!Number.isSafeInteger(n) || n<1) throw Error('invalid-seats')
  if (c.type==='member.vacate') return {type:'member.vacated',ref:c.ref,from:from.id}
  const to=party(s,c.to)
  if (same(from.id,to.id)) throw Error('same-party')
  const flag = ref.chamber==='house'?'inHouse':ref.chamber==='senate'?'inSenate':'inThird'
  if (to.status==='dissolved' || to[flag]===false) throw Error('inactive-party')
  const next=Number(to[key] ?? 0)+1
  if (!Number.isSafeInteger(next) || next<1) throw Error('invalid-seats')
  return {type:'member.transferred',ref,from:from.id,to:to.id}
}

export function offices(s:Roster) {
  return [s.president,s.pm,s.pmNominee,s.collectiveChair,...s.deputyPms??[],...s.cabinetMembers??[]]
    .filter((p):p is Office=>!!p)
}

export function applyRoster(s:Roster,e:RosterEvent) {
  const m=lookup(s,e.ref)
  if (e.type==='member.changed') {
    Object.assign(m,{[e.field]:e.value})
    return
  }
  const ref=e.ref, ch=ref.chamber, key=seatKeys[ch]
  const from=party(s,e.from)
  if (e.type==='member.vacated') {
    from[key]=Number(from[key])-1
    m.vacant=true
    return
  }
  const to=party(s,e.to)
  // Keep the member's identity, including any historical person and office links.
  if (ref.type==='list') {
    const lists=s.listMembers[ch], source=lists[ref.partyId]
    const listed=m as Listed
    source.splice(source.indexOf(listed),1)
    listed.factionId=null
    if (independent(to)) {
      const seatIndex=s.independents.filter(x=>x.chamber===ch).length+1
      s.independents.push({...listed,chamber:ch,seatIndex,ideologyId:null,districtKey:null})
    } else {
      if (!Object.hasOwn(lists,to.id)) Object.defineProperty(lists,to.id,{value:[],writable:true,enumerable:true,configurable:true})
      lists[to.id].push(listed)
    }
    for (const post of offices(s)) {
      const link=post.linkedSeat
      if (link?.type==='list' && link.chamber===ch && same(link.partyId,from.id) && same(link.memberId,ref.memberId)) {
        post.linkedSeat=independent(to)?{type:'independent',memberId:listed.id}:{...ref,partyId:to.id}
      }
    }
  } else {
    const district=m as District
    district.partyId=to.id
    district.factionId=null
    const old=s.independents.find(x=>x.chamber===ch && x.districtKey===ref.key)
    if (old) {
      district.name=old.name
      district.photo=old.photo
      s.independents.splice(s.independents.indexOf(old),1)
    }
    if (independent(to)) {
      const id='ind_district_'+ch+'_'+Array.from(ref.key,c=>c.codePointAt(0)!.toString(16)).join('_')
      s.independents.push({id,name:m.name,photo:m.photo,personId:m.personId,chamber:ch,
        seatIndex:100000,ideologyId:null,districtKey:ref.key})
    }
  }
  from[key]=Number(from[key])-1
  to[key]=Number(to[key] ?? 0)+1
}

export function districtCount(s:Roster,ch:Chamber,id:Id) {
  return Object.values(s.districtMembers[ch] ?? {}).filter(m=>!m.vacant && same(m.partyId,id)).length
}

export function syncLists(s:Roster,active:Chamber[],stamp:number) {
  for (const ch of chambers) {
    if (!active.includes(ch)) { s.listMembers[ch]={}; continue }
    const lists=s.listMembers[ch] ??= {}
    const counts=new Map<string,number>()
    for (const m of Object.values(s.districtMembers[ch] ?? {})) {
      if (m.vacant || m.partyId==null) continue
      const id=String(m.partyId)
      counts.set(id,(counts.get(id)??0)+1)
    }
    for (const p of s.parties) {
      if (independent(p)) continue
      const n=Math.max(0,Number(p[seatKeys[ch]]??0)-(counts.get(String(p.id))??0))
      if (!Number.isSafeInteger(n)) throw Error('invalid-seats')
      const list=Object.hasOwn(lists,p.id)?lists[p.id]:[]
      if (list.length>n) list.length=n
      while (list.length<n) list.push({id:'lm_'+ch+'_'+p.id+'_'+stamp+'_'+list.length,name:'',factionId:null,vacant:false,photo:''})
      if (!Object.hasOwn(lists,p.id)) Object.defineProperty(lists,p.id,{value:list,writable:true,enumerable:true,configurable:true})
    }
    for (const id of Object.keys(lists)) if (!s.parties.some(p=>same(p.id,id))) delete lists[id]
  }
}

function newIndependent(chamber:Chamber,seatIndex:number,stamp:number,districtKey:string|null):Independent {
  return {id:'ind_'+chamber+'_'+stamp+'_'+seatIndex,chamber,seatIndex,name:'',photo:'',ideologyId:null,districtKey}
}

export function ensureIndependent(s:Roster,ch:Chamber,key:string,stamp:number) {
  const seats=s.independents.filter(x=>x.chamber===ch)
  const linked=seats.find(x=>x.districtKey===key)
  if (linked) return linked
  const spare=seats.find(x=>!x.districtKey)
  if (spare) { spare.districtKey=key; return spare }
  const index=seats.reduce((max,x)=>Math.max(max,x.seatIndex||0),0)+1
  const member=newIndependent(ch,index,stamp,key)
  s.independents.push(member)
  return member
}

export function linkIndependents(s:Roster,active:Chamber[],id:Id,order:Record<Chamber,string[]>,stamp:number) {
  for (const ch of active) {
    const districts=s.districtMembers[ch] ?? {}
    const keys=new Set(Object.keys(districts).filter(k=>!districts[k].vacant && same(districts[k].partyId,id)))
    for (const m of s.independents) {
      if (m.chamber!==ch || !m.districtKey || keys.has(m.districtKey)) continue
      const seat=districts[m.districtKey]
      if (seat && !seat.name && m.name) seat.name=m.name
      m.districtKey=null
    }
    for (const key of keys) {
      const m=ensureIndependent(s,ch,key,stamp)
      if (!m.name && districts[key].name) m.name=districts[key].name
      if (!m.photo && districts[key].photo) m.photo=districts[key].photo
      m.seatIndex=100000+Math.max(0,(order[ch]??[]).indexOf(key))
    }
  }
}

export function syncIndependents(s:Roster,active:Chamber[],stamp:number) {
  const group=s.parties.find(independent)
  if (!group) { s.independents=[]; return }
  for (const ch of active) {
    const total=Number(group[seatKeys[ch]]??0)
    if (!Number.isSafeInteger(total) || total<0) throw Error('invalid-seats')
    const seats=s.independents.filter(x=>x.chamber===ch).sort((a,b)=>a.seatIndex-b.seatIndex)
    for (let i=seats.length+1;i<=total;i++) s.independents.push(newIndependent(ch,i,stamp,null))
    if (seats.length>total) {
      seats.sort((a,b)=>Number(!!a.districtKey)-Number(!!b.districtKey))
      const removed=new Set(seats.slice(0,seats.length-total))
      s.independents=s.independents.filter(x=>!removed.has(x))
    }
    s.independents.filter(x=>x.chamber===ch).sort((a,b)=>a.seatIndex-b.seatIndex)
      .forEach((x,i)=>{x.seatIndex=i+1})
  }
  s.independents=s.independents.filter(x=>active.includes(x.chamber))
}

type Keyed = Record<string,unknown>
type Breakdown = Partial<Record<Chamber,Record<string,Keyed>>>
type Result = {applied?:boolean,seatMap?:{id:Id}[],weighted?:{id:Id}[],districtResults?:{partyId:Id}[]}
type PartyState = Roster & {
  coalitions?:{members:Id[],leadPartyId?:Id|null,externalSupporters?:Id[]}[]
  districtSeatResults?:Breakdown
  elecStore?:Partial<Table<unknown>>
  elecListVote?:Partial<Table<unknown>>
  regionVoteStore?:Breakdown
  regionTendency?:Breakdown
  tendencyData?:Keyed
  districtSvgTendency?:Record<string,Record<string,Keyed>>
  presElectionCandidateOverrides?:Keyed
  candidateUnions?:{partyIds:Id[]}[]
  elecLastResults?:Record<string,Result>
  elecLastResult?:Result
}

// Completed elections and historical snapshots must keep their original party IDs.
export function removeParty(s:PartyState,id:Id) {
  const target=party(s,id)
  s.parties.splice(s.parties.indexOf(target),1)
  const keep=(x:Id)=>!same(x,id) && !String(x).startsWith(id+'__')
  const drop=(obj?:Keyed)=>{if(obj) delete obj[id]}
  for (const c of s.coalitions??[]) {
    c.members=(c.members??[]).filter(keep)
    if (c.leadPartyId!=null && !keep(c.leadPartyId)) c.leadPartyId=null
    if (c.externalSupporters) c.externalSupporters=c.externalSupporters.filter(keep)
  }
  for (const ch of chambers) {
    drop(s.listMembers[ch])
    for (const m of Object.values(s.districtMembers[ch]??{})) {
      if (same(m.partyId,id)) {m.partyId=null; m.factionId=null; m.vacant=true}
    }
    drop(s.elecStore?.[ch])
    drop(s.elecListVote?.[ch])
    for (const table of [s.districtSeatResults,s.regionVoteStore,s.regionTendency])
      Object.values(table?.[ch]??{}).forEach(drop)
  }
  drop(s.tendencyData)
  for (const byCh of Object.values(s.districtSvgTendency??{})) Object.values(byCh??{}).forEach(drop)
  for (const post of offices(s)) {
    if (same(post.partyId,id)) post.partyId=null
    if (post.linkedSeat?.type==='list' && same(post.linkedSeat.partyId,id)) post.linkedSeat=null
  }
  drop(s.presElectionCandidateOverrides)
  if (s.candidateUnions) {
    for (const u of s.candidateUnions) u.partyIds=(u.partyIds??[]).filter(keep)
    s.candidateUnions=s.candidateUnions.filter(u=>u.partyIds.length>=2)
  }
  for (const r of [...Object.values(s.elecLastResults??{}),s.elecLastResult]) {
    if (!r || r.applied) continue
    if (r.seatMap) r.seatMap=r.seatMap.filter(x=>keep(x.id))
    if (r.weighted) r.weighted=r.weighted.filter(x=>keep(x.id))
    if (r.districtResults) r.districtResults=r.districtResults.filter(x=>keep(x.partyId))
  }
}
