import type {Office} from './roster'
import type {Party} from './parties'

type Id=string|number
export type Coalition={
  id?:Id,name?:string,color?:string,members:Id[],externalSupporters?:Id[],
  externalSupportLabel?:string,leadPartyId?:Id|null,isRuling?:boolean
}
type Post=Office & {personId?:Id}
type State={parties:Party[],coalitions:Coalition[],pm?:Post,cabinetMembers?:Post[]}
type Role='member'|'external'
type Action=
  | ({kind:'settle'} & Agreement)
  | {kind:'vacateMinisters',party:Id}
  | {kind:'add',id:Id,name:string,label:string}
  | {kind:'remove',id:Id}
  | {kind:'move',id:Id,delta:number}
  | {kind:'edit',id:Id,field:'name'|'color'|'externalSupportLabel',value:string}
  | {kind:'lead',id:Id,party:Id|null}
  | {kind:'assign',id:Id|null,member:Id,role:Role}
  | {kind:'detach',id:Id,member:Id,role:Role}
  | {kind:'rule',target:'party'|'coalition',id:Id}
  | {kind:'clear'}
export type CoalitionCommand={type:'coalition.change',action:Action}
export type CoalitionEvent={type:'coalition.changed',action:Action}

const same=(a?:Id|null,b?:Id|null)=>a!=null && b!=null && String(a)===String(b)
function coalition(s:State,id:Id) {
  const c=s.coalitions.find(c=>same(c.id,id))
  if(!c) throw Error('unknown-coalition')
  return c
}
const party=(s:State,id:Id)=>s.parties.find(p=>same(p.id,id))

export function decideCoalition(s:State,a:Action):CoalitionEvent {
  switch(a.kind) {
    case 'vacateMinisters':
      if(!party(s,a.party)) throw Error('unknown-party')
      break
    case 'settle':
      if(a.posts?.some(post=>!a.ids.some(id=>same(id,post.pid)))) throw Error('unknown-partner')
      if(!a.ids.some(id=>same(id,a.lead)) || a.ids.some(id=>!party(s,id)) ||
        new Set(a.ids.map(String)).size!==a.ids.length || a.ids.length<2) throw Error('invalid-agreement')
      break
    case 'add':
      if(s.coalitions.some(c=>same(c.id,a.id))) throw Error('duplicate-coalition')
      break
    case 'move': {
      const target=s.coalitions.indexOf(coalition(s,a.id))+a.delta
      if(Math.abs(a.delta)!==1 || !s.coalitions[target]) throw Error('invalid-move')
      break
    }
    case 'lead': {
      const c=coalition(s,a.id)
      if(a.party!=null && (!party(s,a.party)||!c.members.some(id=>same(id,a.party)))) throw Error('not-member')
      break
    }
    case 'edit':
      if(!['name','color','externalSupportLabel'].includes(a.field)||typeof a.value!=='string') throw Error('invalid-field')
      coalition(s,a.id)
      break
    case 'assign': case 'detach':
      if(a.role!=='member' && a.role!=='external') throw Error('invalid-role')
      if(a.id!=null) coalition(s,a.id)
      break
    case 'remove': coalition(s,a.id); break
    case 'rule':
      if(a.target==='coalition') coalition(s,a.id)
      else if(a.target!=='party'||!party(s,a.id)) throw Error('unknown-party')
      break
    case 'clear': break
    default: throw Error('unknown-coalition-action')
  }
  return {type:'coalition.changed',action:a}
}

function detach(c:Coalition,id:Id,role?:Role) {
  if(role!=='external') {
    c.members=c.members.filter(x=>!same(x,id))
    if(same(c.leadPartyId,id)) c.leadPartyId=null
  }
  if(role!=='member' && c.externalSupporters) c.externalSupporters=c.externalSupporters.filter(x=>!same(x,id))
}

export function applyCoalition(s:State,a:Action) {
  switch(a.kind) {
    case 'vacateMinisters':
      for(const post of s.cabinetMembers??[]) if(same(post.partyId,a.party)) {
        Object.assign(post,{partyId:null,name:'',photo:'',linkedSeat:null})
        delete post.personId
      }
      break
    case 'settle': settle(s,a); break
    case 'add':
      s.coalitions.push({id:a.id,name:a.name,color:'#ffffff',members:[],isRuling:false,
        leadPartyId:null,externalSupporters:[],externalSupportLabel:a.label})
      break
    case 'remove': {
      const c=coalition(s,a.id)
      if(c.isRuling) for(const id of c.members) {
        const p=party(s,id)
        if(p) p.isRuling=false
      }
      s.coalitions.splice(s.coalitions.indexOf(c),1)
      break
    }
    case 'move': {
      const c=coalition(s,a.id),i=s.coalitions.indexOf(c)
      s.coalitions.splice(i,1)
      s.coalitions.splice(i+a.delta,0,c)
      break
    }
    case 'edit': coalition(s,a.id)[a.field]=a.value; break
    case 'lead': coalition(s,a.id).leadPartyId=a.party==null?null:party(s,a.party)!.id; break
    case 'detach': {
      const c=coalition(s,a.id),p=party(s,a.member)
      if(c.isRuling && a.role==='member' && p && c.members.some(x=>same(x,p.id))) p.isRuling=false
      detach(c,a.member,a.role)
      break
    }
    case 'assign': {
      const p=party(s,a.member),id=p?.id??a.member
      const c=a.id==null?null:coalition(s,a.id)
      const lead=same(c?.leadPartyId,id)
      if(p) p.isRuling=false
      for(const group of s.coalitions) detach(group,id)
      if(c) {
        if(a.role==='external') (c.externalSupporters??=[]).push(id)
        else {
          c.members.push(id)
          if(lead) c.leadPartyId=id
        }
      }
      break
    }
    case 'rule': case 'clear':
      for(const c of s.coalitions) c.isRuling=a.kind==='rule' && a.target==='coalition' && same(c.id,a.id)
      for(const p of s.parties) p.isRuling=a.kind==='rule' && a.target==='party' && same(p.id,a.id)
      if(a.kind==='rule' && a.target==='party') for(const c of s.coalitions) detach(c,a.id)
      break
  }
}

type Appointment={pid:Id,id:string,title:string,name:string}
type Agreement={ids:Id[],posts?:Appointment[],lead:Id,confidence:boolean,rule:boolean,id:Id,name:string,label:string}
const owns=(key:Id,pid:Id)=>same(key,pid)||String(key).startsWith(String(pid)+'__')
export function settlementTarget(s:State,a:Agreement) {
  return s.coalitions.find(c=>c.members.some(x=>owns(x,a.lead)) &&
    c.members.every(x=>a.ids.some(id=>owns(x,id))))?.id??a.id
}

function settle(s:State,a:Agreement) {
  let c=s.coalitions.find(x=>same(x.id,a.id))
  const lead=party(s,a.lead)!
  if(!c) {
    c={id:a.id,name:a.name,color:lead.color||'#888888',members:[],isRuling:false,
      externalSupporters:[],externalSupportLabel:a.label}
    s.coalitions.push(c)
  }
  for(const id of a.ids) {
    const p=party(s,id)!
    if(a.confidence && !same(id,a.lead)) {
      applyCoalition(s,{kind:'assign',id:c.id!,member:p.id,role:'external'})
      continue
    }
    // A party represented only by factions keeps those seats when the pact changes.
    const keys=new Set(s.coalitions.flatMap(group=>group.members.filter(x=>owns(x,id))))
    if(!keys.size) keys.add(p.id)
    for(const group of s.coalitions) detach(group,p.id)
    p.isRuling=false
    for(const member of keys) applyCoalition(s,{kind:'assign',id:c.id!,member,role:'member'})
  }
  for(const appointment of a.posts??[]) {
    const p=party(s,appointment.pid)!
    const pm=appointment.id==='pm'
    const ministers=s.cabinetMembers??=[]
    let post=pm?(s.pm??={}):ministers.find(m=>(m.position||'').trim()===appointment.title.trim())
    if(!post) {
      post={id:appointment.id,position:appointment.title}
      ministers.push(post)
    }
    if(!same(post.partyId,p.id) || (appointment.name && post.name!==appointment.name)) {
      post.linkedSeat=null
      delete post.personId
      post.partyId=p.id
      post.name=appointment.name||(pm?p.leaderName:'')||''
      if(!pm) post.photo=''
    }
  }
  c.leadPartyId=lead.id
  if(a.rule) applyCoalition(s,{kind:'rule',target:'coalition',id:c.id!})
}
