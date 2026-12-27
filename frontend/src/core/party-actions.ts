import {chambers,type Chamber} from './legislation'
import type {Party} from './parties'
import {applyRoster,lookup,offices,type Roster} from './roster'
import type {Coalition} from './coalitions'

type Id=string|number
type Term={since:number|null,until:number|null}
type Sanction='warn'|'none'|'suspend'|'expel'|'back'
type Dissent={id:Id,ch:Chamber,mkey?:string,name?:string,memberId?:Id,status:string,fid?:string,until?:number|null}
type RecordState={
  leader:{terms:Record<string,Term>},floor:{terms:Record<string,Term>},
  members:number,funds:number,dues:number,payRate:number,org:number,cohesion:number,
  dissents:Dissent[],tension:Record<string,number>,shares:{m:Record<string,number>,d:Record<string,number>},
  posts:{name:string,title:string,fid:string}[]
}
type Officer={name:string,photo:string,personId?:Id|null}
type PoliticalParty=Party & {
  leaderPersonId?:Id|null,floorLeaderPersonId?:Id|null,floorLeaderName?:string,floorLeaderPhoto?:string,
  floorLeaders?:Record<string,Officer>
}
export type PartyRecords={partyPolitics?:{parties:Record<Id,RecordState>}}
type State=PartyRecords & Omit<Roster,'parties'> & {parties:PoliticalParty[],coalitions:Coalition[]}
type Picked={ch:Chamber,kind:'district'|'list',id:Id,eff:string}
type Action=
  | {kind:'discipline',id:Id,what:Sanction,memberId?:Id,until?:number|null}
  | {kind:'term',post:string,term:Term|null}
  | {kind:'appoint',post:string,name:string,photo:string}
  | {kind:'depart',share:number}
  | {kind:'split',to:Id,found?:PoliticalParty,destination:RecordState,mshare:number,fshare:number,joinCoalition:boolean,
      picks:Picked[],keep:boolean,factionIds:Record<string,Id>}
  | {kind:'cleanup',fids:string[]}
export type PartyActionCommand={type:'politics.change',party:Id,action:Action}
export type PartyActionEvent={type:'politics.changed',party:Id,action:Action}
const seats={house:'seatsHouse',senate:'seatsSenate',third:'seatsThird'} as const
const active={house:'inHouse',senate:'inSenate',third:'inThird'} as const
const same=(a:Id,b:Id)=>String(a)===String(b)
const valid=(v:number)=>Number.isFinite(v)&&v>=0&&v<=100
const r1=(n:number)=>Math.round(n*10)/10
function get(s:State,id:Id) {
  const party=s.parties.find(p=>same(p.id,id)),record=s.partyPolitics?.parties[id]
  if(!party||!record) throw Error('unknown-party-record')
  return {party,record}
}
function ref(p:Party,m:Picked) {
  return m.kind==='list'?{type:'list' as const,chamber:m.ch,partyId:p.id,memberId:m.id}:
    {type:'district' as const,chamber:m.ch,key:String(m.id)}
}
export function decideAction(s:State,c:PartyActionCommand):PartyActionEvent {
  const {party:p,record:x}=get(s,c.party),a=c.action
  switch(a.kind) {
    case 'discipline': {
      const d=x.dissents.find(d=>same(d.id,a.id))
      const allowed=d?.status==='pending'?['warn','none','suspend','expel']:
        d?.status==='warn'?['suspend','expel']:d?.status==='expel'?['back']:[]
      if(a.what==='back' && d && !readmission(s,p,d)) throw Error('member-gone')
      if(!allowed.includes(a.what)) throw Error('invalid-sanction')
      break
    }
    case 'term': case 'appoint':
      if(a.post!=='leader'&&!chambers.some(ch=>a.post==='floor:'+ch)) throw Error('invalid-post')
      break
    case 'depart': if(!valid(a.share)) throw Error('invalid-share'); break
    case 'split': {
      const target=a.found??s.parties.find(p=>same(p.id,a.to))
      if(!target||!same(target.id,a.to)||(a.found&&s.parties.some(p=>same(p.id,a.to)))) throw Error('invalid-target')
      if(target===p||target.status==='dissolved'||!valid(a.mshare)||!valid(a.fshare)) throw Error('invalid-split')
      const seen=new Set<object>(),counts={house:0,senate:0,third:0}
      for(const m of a.picks) {
        const member=lookup(s,ref(p,m))
        if(seen.has(member)||++counts[m.ch]>Number(p[seats[m.ch]]||0)) throw Error('invalid-split-seats')
        if(m.kind==='district' && !same(s.districtMembers[m.ch][m.id].partyId??'',p.id)) throw Error('wrong-party')
        seen.add(member)
      }
      break
    }
    case 'cleanup': break
    default: throw Error('unknown-politics-action')
  }
  return {type:'politics.changed',party:p.id,action:a}
}
export function expire(dissents:Dissent[],today:number) {
  for(const d of dissents) if(d.status==='suspend'&&d.until && d.until<=today) d.status='ended'
}
function discipline(x:RecordState,a:Extract<Action,{kind:'discipline'}>) {
  const d=x.dissents.find(d=>same(d.id,a.id))!
  if(a.what==='expel') d.memberId=a.memberId
  d.status=a.what
  if(a.what==='suspend') d.until=a.until??null
  const delta={warn:.2,none:0,suspend:.5,expel:1,back:-.5}[a.what]
  x.cohesion=r1(Math.min(100,Math.max(0,x.cohesion+delta)))
  if(d.fid && (a.what==='suspend'||a.what==='expel')) {
    const key='|'+d.fid
    x.tension[key]=Math.round(Math.min(100,(x.tension[key]??15)+(a.what==='expel'?8:3)))
  }
}
function split(s:State,p:Party,x:RecordState,a:Extract<Action,{kind:'split'}>) {
  if(a.found) s.parties.splice(s.parties.indexOf(p)+1,0,a.found)
  s.partyPolitics!.parties[a.to]??=a.destination
  const {party:to,record:y}=get(s,a.to)
  if(a.found) Object.assign(y,{members:0,funds:0,cohesion:80,org:Math.round(x.org*.6),dues:x.dues,payRate:x.payRate})
  const members=Math.round(x.members*a.mshare/100)
  const funds=x.funds>0?Math.round(x.funds*a.fshare/100):0
  x.members-=members
  y.members+=members
  x.funds-=funds
  y.funds+=funds
  const moved=new Map<string,NonNullable<Party['factions']>[number]>()
  for(const m of a.picks) {
    const key=seats[m.ch],link=ref(p,m),member=lookup(s,link)
    const old=p.factions?.find(f=>same(f.id,m.eff))
    let next=moved.get(m.eff)
    if(a.keep && old && m.eff && !next) {
      next={...old,id:a.factionIds[m.eff]??old.id,ideologyId:old.ideologyId||p.ideologyId,
        seatsHouse:0,seatsSenate:0,seatsThird:0}
      moved.set(m.eff,next)
      ;(to.factions??=[]).push(next)
    }
    if(old) old[key]=Math.max(0,(old[key]||0)-1)
    if(next) next[key]=(next[key]||0)+1
    to[active[m.ch]]=true
    for(const post of offices(s)) {
      const r=post.linkedSeat
      if(r?.type==='list'&&link.type==='list'&&r.chamber===m.ch&&same(r.partyId,p.id)&&same(r.memberId,m.id)) post.partyId=to.id
      if(r?.type==='district'&&link.type==='district'&&r.chamber===m.ch&&r.key===link.key) post.partyId=to.id
    }
    applyRoster(s,{type:'member.transferred',ref:link,from:p.id,to:to.id})
    member.factionId=next?.id??null
  }
  if(a.found&&a.joinCoalition) for(const c of s.coalitions)
    if(c.members.some(id=>same(id,p.id))&&!c.members.some(id=>same(id,to.id))) c.members.push(to.id)
}
export function applyAction(s:State,e:PartyActionEvent) {
  const {party:p,record:x}=get(s,e.party),a=e.action
  switch(a.kind) {
    case 'discipline':
      if(a.what==='back') restoreMember(s,p,x.dissents.find(d=>same(d.id,a.id))!)
      discipline(x,a)
      break
    case 'term': {
      const leader=a.post==='leader',terms=leader?x.leader.terms:x.floor.terms
      const key=leader?'leader':a.post.slice(6)
      if(a.term) terms[key]=a.term
      else delete terms[key]
      break
    }
    case 'appoint':
      if(a.post==='leader') Object.assign(p,{leaderName:a.name,leaderPhoto:a.photo,leaderPersonId:null})
      else if(a.post==='floor:house') Object.assign(p,{floorLeaderName:a.name,floorLeaderPhoto:a.photo,floorLeaderPersonId:null})
      else {
        const row=(p.floorLeaders??={})[a.post.slice(6)]??={name:'',photo:''}
        Object.assign(row,{name:a.name,photo:a.photo,personId:null})
      }
      break
    case 'depart': x.members=Math.round(x.members*(1-a.share/100)); break
    case 'split': split(s,p,x,a); break
    case 'cleanup': {
      const gone=new Set((p.factions??[]).filter(f=>a.fids.includes(String(f.id))&&
        chambers.every(ch=>!Number(f[seats[ch]]))).map(f=>String(f.id)))
      p.factions=(p.factions??[]).filter(f=>!gone.has(String(f.id)))
      const keys=new Set([...gone].map(id=>p.id+'__'+id))
      for(const c of s.coalitions) {
        c.members=c.members.filter(id=>!keys.has(String(id)))
        if(c.externalSupporters) c.externalSupporters=c.externalSupporters.filter(id=>!keys.has(String(id)))
      }
      x.posts=x.posts.filter(q=>!gone.has(q.fid))
      for(const id of gone) {delete x.shares.m[id]; delete x.shares.d[id]}
      for(const k of Object.keys(x.tension)) if(k.split('|').some(id=>gone.has(id))) delete x.tension[k]
      x.cohesion=r1(Math.min(100,x.cohesion+3))
      break
    }
  }
}

type Raw=Record<Id,number>
type Poll=Record<Id,{prob:number,err?:number}>
type Opinions={
  prob?:Partial<Record<Chamber,Poll|Raw>>
  regionVoteStore?:Partial<Record<Chamber,Record<string,Poll>>>
  regionTendency?:Partial<Record<Chamber,Record<string,Raw>>>
  svgTendency?:Record<string,Record<string,Raw>>
  tendencyData?:Record<Id,Raw>
}
// The migrant opinion store can contain either plain percentages or poll records.
export function moveSupport(s:Opinions,from:Id,to:Id,ratio:number) {
  function shift(row?:Poll|Raw) {
    if(!row||!Object.hasOwn(row,from)) return
    const source=row[from],dest=row[to]
    const v=Number(typeof source==='object'?source.prob:source)||0
    const base=Number(typeof dest==='object'?dest.prob:dest)||0
    if(typeof source==='object') {
      row[to]={...(typeof dest==='object'?dest:source),prob:r1(base+v*ratio)}
      row[from]={...source,prob:r1(v-v*ratio)}
    } else {
      row[to]=r1(Math.min(100,base+v*ratio))
      row[from]=r1(Math.min(100,v-v*ratio))
    }
  }
  for(const ch of chambers) {
    shift(s.prob?.[ch])
    Object.values(s.regionVoteStore?.[ch]??{}).forEach(shift)
    Object.values(s.regionTendency?.[ch]??{}).forEach(shift)
  }
  for(const byCh of Object.values(s.svgTendency??{})) Object.values(byCh).forEach(shift)
  const td=s.tendencyData
  if(!td?.[from]) return
  const target=td[to]??={}
  for(const [key,value] of Object.entries(td[from])) {
    const v=Number(value)||0
    target[key]=r1(Math.min(100,(Number(target[key])||0)+v*ratio))
    td[from][key]=r1(v-v*ratio)
  }
}

// Legacy expulsions have no saved independent ID. Only accept an unambiguous name match.
export function readmission(s:State,p:Party,d:Dissent) {
  const ind=s.parties.find(q=>String(q.ideologyId)==='9999')
  if(!ind || !ind[seats[d.ch]] || p.status==='dissolved') return null
  const prefix=d.ch+'/d:'
  if(d.mkey?.startsWith(prefix)) {
    const key=d.mkey.slice(prefix.length),m=s.districtMembers[d.ch][key]
    if(m && !m.vacant && m.partyId!=null && same(m.partyId,ind.id) && (m.name||'')===d.name)
      return {ind,kind:'district' as const,key,member:m}
    return null
  }
  const choices=s.independents.filter(m=>m.chamber===d.ch && !m.districtKey &&
    (d.memberId!=null?same(m.id,d.memberId):!!d.name && m.name===d.name))
  const member=choices[0]
  if(choices.length!==1 || s.listMembers[d.ch][p.id]?.some(m=>same(m.id,member.id))) return null
  return {ind,kind:'list' as const,member}
}
function restoreMember(s:State,p:Party,d:Dissent) {
  const target=readmission(s,p,d)!
  const ch=d.ch,key=seats[ch],ind=target.ind
  const faction=p.factions?.find(f=>String(f.id)===d.fid)
  p[active[ch]]=true
  if(target.kind==='district') {
    applyRoster(s,{type:'member.transferred',from:ind.id,to:p.id,ref:{type:'district',key:target.key,chamber:ch}})
    target.member.factionId=faction?.id??null
  } else {
    const m=target.member
    s.independents.splice(s.independents.indexOf(m),1)
    ind[key]=Number(ind[key])-1
    p[key]=Number(p[key]||0)+1
    const list=s.listMembers[ch][p.id]??=[]
    list.push({id:m.id,name:m.name,photo:m.photo,personId:m.personId,factionId:faction?.id??null})
    for(const post of offices(s)) {
      const link=post.linkedSeat
      if(link?.type==='independent' && same(link.memberId,m.id)) {
        post.linkedSeat={type:'list',chamber:ch,partyId:p.id,memberId:m.id}
        post.partyId=p.id
      }
    }
  }
  if(faction) faction[key]=(faction[key]||0)+1
}
