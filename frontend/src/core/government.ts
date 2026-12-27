import {lookup,type Office,type Roster} from './roster'
import type {Chamber} from './legislation'

type Id = number|string
type Link = NonNullable<Office['linkedSeat']>
type Identity = {name:string,photo:string,partyId:Id|null}
type Group = 'cm'|'dpm'
type System = 'presidential'|'semi'|'parliamentary'|'monarchy'|'collective'
export type Government = Roster & {
  govType?:System, pmDirectElectionEnabled?:boolean, pmMajorityLocked?:boolean,
  vetoHolder?:'president'|'pm'|'none'|'cabinet', cabinetCouncilVote:Record<string,string>
}
type Action =
  | {kind:'system',value:System}
  | {kind:'veto',value:NonNullable<Government['vetoHolder']>}
  | {kind:'direct',value:boolean}
  | {kind:'lock',value:boolean,identity?:Identity}
  | {kind:'add',group:Group,id:string,link?:Link}
  | {kind:'remove',group:Group,id:string}
  | {kind:'order',group:Group,ids:string[]}
  | {kind:'link',post:string,link:Link|null,identity?:Identity}
  | {kind:'edit',post:string,field:'name'|'photo'|'position'|'partyId',value:Id|null,
      sync?:boolean,detach?:Identity|null}
  | {kind:'vote',keys:string[],vote:'yea'|'nay'|'abs',toggle:boolean}
  | {kind:'clear'}
export type GovernmentCommand = {type:'government.change',action:Action}
export type GovernmentEvent = {type:'government.changed',action:Action}

export function selection(s:Government) {
  return s.pmDirectElectionEnabled ? 'direct' : s.govType==='presidential' ? 'appoint' : 'majority'
}
export function leadingParty(s:Government,ch:Chamber,independent:Id) {
  const [active,seats]=({house:['inHouse','seatsHouse'],senate:['inSenate','seatsSenate'],
    third:['inThird','seatsThird']} as const)[ch]
  const eligible=s.parties.filter(p=>p[active] && p.status!=='banned' && p.status!=='dissolved' && p.ideologyId!==independent)
  return eligible.length ? eligible.reduce((a,b)=>Number(b[seats]||0)>Number(a[seats]||0)?b:a) : null
}
function list(s:Government,g:Group) {
  if(g==='cm') return s.cabinetMembers??[]
  if(g==='dpm') return s.deputyPms??[]
  throw Error('invalid-group')
}
function office(s:Government,key:string) {
  const post=key==='chair'?s.collectiveChair:key==='president'?s.president:key==='pm'?s.pm:
    key==='nominee'?s.pmNominee:list(s,key.split(':')[0] as Group).find(p=>String(p.id)===key.slice(key.indexOf(':')+1))
  if(!post) throw Error('unknown-office')
  return post
}
function linkedMember(s:Government,post:Office) {
  const link=post.linkedSeat
  if(!link) throw Error('missing-link')
  const member=lookup(s,link)
  if(link.type==='district') {
    const id=s.districtMembers[link.chamber][link.key].partyId
    if(s.parties.find(p=>p.id===id)?.ideologyId===9999) {
      return s.independents.find(x=>x.chamber===link.chamber && x.districtKey===link.key)
    }
  }
  return member
}
export function decideGovernment(s:Government,a:Action):GovernmentEvent {
  switch(a.kind) {
    case 'add': case 'remove': {
      const exists=list(s,a.group).some(p=>String(p.id)===a.id)
      if(!a.id || exists===(a.kind==='add')) throw Error('invalid-office')
      if(a.kind==='add' && a.link) lookup(s,a.link)
      break
    }
    case 'order': {
      const ids=new Set(a.ids)
      const posts=list(s,a.group)
      if(ids.size!==a.ids.length || ids.size!==posts.length || posts.some(p=>!ids.has(String(p.id)))) throw Error('invalid-order')
      break
    }
    case 'link':
      office(s,a.post)
      if(a.link) lookup(s,a.link)
      break
    case 'edit': {
      const post=office(s,a.post)
      if(!['name','position','photo','partyId'].includes(a.field) ||
        (a.field==='partyId' ? a.value!==null && !s.parties.some(p=>p.id===a.value) : typeof a.value!=='string'))
        throw Error('invalid-office-field')
      if(a.sync) {
        if(a.detach!==undefined || !post.linkedSeat || !['photo','name'].includes(a.field)) throw Error('invalid-sync')
        linkedMember(s,post)
      }
      break
    }
    case 'system': if(!['presidential','semi','parliamentary','monarchy','collective'].includes(a.value)) throw Error('invalid-system'); break
    case 'veto': if(!['none','president','pm','cabinet'].includes(a.value)) throw Error('invalid-veto'); break
    case 'lock': office(s,'pm'); break
    case 'vote':
      if(!['yea','nay','abs'].includes(a.vote) || a.keys.some(k=>!k || k in Object.prototype)) throw Error('invalid-vote')
      break
    case 'direct': case 'clear': break
    default: throw Error('unknown-government-action')
  }
  return {type:'government.changed',action:a}
}
function copyIdentity(post:Office,r?:Identity|null) {
  if(r) { post.name=r.name; post.photo=r.photo; post.partyId=r.partyId }
}
export function applyGovernment(s:Government,a:Action) {
  switch(a.kind) {
    case 'system': s.govType=a.value; break
    case 'direct': s.pmDirectElectionEnabled=a.value; break
    case 'veto': s.vetoHolder=a.value; break
    case 'lock': s.pmMajorityLocked=a.value; copyIdentity(office(s,'pm'),a.identity); break
    case 'add': {
      const posts=a.group==='cm'?(s.cabinetMembers??=[]):(s.deputyPms??=[])
      posts.push({id:a.id,name:'',position:'',photo:'',partyId:null,linkedSeat:a.link??null})
      break
    }
    case 'remove': {
      const posts=list(s,a.group)
      const index=posts.findIndex(p=>String(p.id)===a.id)
      if(index<0) throw Error('unknown-office')
      posts.splice(index,1)
      delete s.cabinetCouncilVote[(a.group==='cm'?'cm_':'deputyPm_')+a.id]
      break
    }
    case 'order': list(s,a.group).sort((x,y)=>a.ids.indexOf(String(x.id))-a.ids.indexOf(String(y.id))); break
    case 'link': {
      const post=office(s,a.post)
      copyIdentity(post,a.identity)
      post.linkedSeat=a.link
      break
    }
    case 'edit': {
      const post=office(s,a.post)
      if(a.detach!==undefined) { copyIdentity(post,a.detach); post.linkedSeat=null }
      if(a.field==='partyId') post.partyId=a.value
      else {
        post[a.field]=String(a.value)
        const member=a.sync ? linkedMember(s,post) : null
        if(member && a.field!=='position') member[a.field]=String(a.value)
      }
      break
    }
    case 'vote':
      for(const k of a.keys) {
        if(a.toggle && s.cabinetCouncilVote[k]===a.vote) delete s.cabinetCouncilVote[k]
        else s.cabinetCouncilVote[k]=a.vote
      }
      break
    case 'clear': s.cabinetCouncilVote={}; break
  }
}

// The legislative controller calls these only after the final chamber passes the bill.
type Confirmation = {id:Id,isPmConfirmation?:boolean,pmApplied?:boolean,pmNomineeSnapshot?:Partial<Identity>}
type Dismissal = {isNoConfidence?:boolean,noConfidenceApplied?:boolean,constructiveSuccessor?:Partial<Identity>}
function incumbent(person?:Partial<Identity>):Office {
  return {name:person?.name||'',photo:person?.photo||'',partyId:person?.partyId??null,linkedSeat:null}
}
export function confirmNominee(s:Government & {pmNomineeBillId?:Id|null},b:Confirmation) {
  if(!b.isPmConfirmation || b.pmApplied) return
  b.pmApplied=true
  Object.assign(s.pm??={},incumbent(b.pmNomineeSnapshot))
  s.pmNominee=incumbent()
  if(s.pmNomineeBillId===b.id) s.pmNomineeBillId=null
}
export function dismissCabinet(s:Government,b:Dismissal) {
  if(!b.isNoConfidence || b.noConfidenceApplied) return
  b.noConfidenceApplied=true
  s.pm=incumbent(b.constructiveSuccessor)
  // Keep the vacancy or constructive successor until majority tracking resumes explicitly.
  s.pmMajorityLocked=true
  for(const post of [...list(s,'cm'),...list(s,'dpm')]) Object.assign(post,incumbent())
}
