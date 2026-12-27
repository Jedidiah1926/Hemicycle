import {createTimeline} from './timeline'
import {decideAction,applyAction,type PartyRecords,type PartyActionCommand,type PartyActionEvent} from './party-actions'
import {initialPowers,decideEmergency,applyEmergency,type Emergency,type EmergencyCommand,type EmergencyEvent} from './emergency'
import {decideCoalition,applyCoalition,type CoalitionCommand,type CoalitionEvent} from './coalitions'
import {decideElection,applyElection,type Elections,type ElectionCommand,type ElectionEvent} from './election-office'
import {decideGovernment,applyGovernment,type Government,type GovernmentCommand,type GovernmentEvent} from './government'
import {changeStatus,type Party} from './parties'
import {removeParty,decideRoster,applyRoster,emptyRoster,type RosterCommand,type RosterEvent} from './roster'
import {createStream} from './commands'
import {committee, requiredSeats, resolve, type Bill, type Chamber, type Count} from './legislation'

type Id = number | string
const partyFields = ['name','abbr','description','founded','ideologyId','color',
  'seatsHouse','seatsSenate','seatsThird'] as const
type PartyField = typeof partyFields[number]
type PartyChange = {id:Id,field:PartyField,value:string | number}
type Proposal = Bill & {id:Id,title:string,voteHistory?:unknown[],voteDateAuto?:boolean,
  committeeVote?:Count & {stances:Record<string,string>, seats:string[]}, committeeSeatVotes?:unknown}
const emptyVotes = () => ({house:{}, senate:{}, third:{}})
type Model = PartyRecords & Emergency & Elections & Omit<Government,'parties'> & {
  coalitions:Parameters<typeof changeStatus>[1], parties:Party[], bills:Proposal[], manualSort:boolean,
  voteState:ReturnType<typeof emptyVotes>, cabinetCouncilVote:Record<string,string>,
  activeBillId:Id|null, activeCouncilBillId:Id|null
}
type Command = PartyActionCommand | EmergencyCommand | CoalitionCommand | ElectionCommand | GovernmentCommand | RosterCommand
  | {type:'party.status',id:Id,status:'active'|'banned'|'dissolved',label:string}
  | {type:'party.remove',id:Id}
  | {type:'party.add', party:Party}
  | ({type:'party.change'} & PartyChange)
  | {type:'party.move', index:number, delta:number}
  | {type:'committee.finish', id:Id, committeeId:Id, committeeName:string,
      seats:Parameters<typeof committee>[0], composition:Parameters<typeof committee>[1], date:string, at:string}
  | {type:'council.finish', id:Id, active:Chamber[], threshold:number, numer?:number, denom?:number,
      counts:Omit<Count,'required'>, date:string, at:string}
  | {type:'bill.add', bill:Proposal}
  | {type:'bill.remove', id:Id}
  | {type:'bill.route', id:Id, destination:'parliament'|'council'}
  | {type:'bill.decide', id:Id, decision:'signed'|'vetoed'}
  | {type:'vote.finish', id:Id, chamber:Chamber, active:Chamber[],
      counts:Omit<Count,'required'>, date:string, at:string}
type Event = PartyActionEvent | EmergencyEvent | CoalitionEvent | ElectionEvent | GovernmentEvent | RosterEvent
  | {type:'party.statusChanged',id:Id,status:string,label:string}
  | {type:'party.removed',id:Id}
  | {type:'party.added', party:Party}
  | ({type:'party.changed'} & PartyChange)
  | {type:'party.moved', index:number, target:number}
  | {type:'bill.added', bill:Proposal}
  | {type:'bill.removed', id:Id}
  | {type:'bill.routed', id:Id, destination:'parliament'|'council'}
  | {type:'bill.decided', id:Id, decision:'signed'|'vetoed'}
  | {type:'vote.finished', id:Id, chamber:Chamber|'committee'|'cabinetCouncil', patch:Partial<Proposal>, history:unknown[]}

function unique(list:{id:Id}[],id:Id) {
  if (!(typeof id === 'string' && id.trim()) && !Number.isSafeInteger(id)) throw Error('invalid-entity')
  if (list.some(x=>String(x.id)===String(id))) throw Error('duplicate-entity')
}
function find(s:Model,id:Id) {
  const bill=s.bills.find(b=>b.id===id)
  if (!bill) throw Error('unknown-bill')
  return bill
}
function decide(s:Model,c:Command):Event {
  if(c.type==='politics.change') return decideAction(s,c)
  if(c.type==='emergency.change') return decideEmergency(s,c.action)
  if(c.type==='coalition.change') return decideCoalition(s,c.action)
  if(c.type==='election.finish'||c.type==='election.apply') return decideElection(s,c)
  if(c.type==='government.change') return decideGovernment(s,c.action)
  if (c.type==='member.change'||c.type==='member.transfer'||c.type==='member.vacate') return decideRoster(s,c)
  if (c.type==='party.status') {
    if (!s.parties.some(p=>p.id===c.id)) throw Error('unknown-party')
    if (!['active','banned','dissolved'].includes(c.status)) throw Error('invalid-status')
    return {type:'party.statusChanged',id:c.id,status:c.status,label:c.label}
  }
  if (c.type==='party.remove') {
    if (!s.parties.some(p=>p.id===c.id)) throw Error('unknown-party')
    return {type:'party.removed',id:c.id}
  }
  if (c.type==='party.add') {
    unique(s.parties,c.party.id)
    if (!c.party.name?.trim()) throw Error('invalid-party')
    return {type:'party.added',party:c.party}
  }
  if (c.type==='bill.add') {
    unique(s.bills,c.bill.id)
    if (!c.bill.title?.trim()) throw Error('invalid-bill')
    return {type:'bill.added',bill:c.bill}
  }
  if (c.type==='party.change') {
    if (!s.parties.some(p=>p.id===c.id)) throw Error('unknown-party')
    if (!partyFields.includes(c.field)) throw Error('invalid-field')
    if (c.field.startsWith('seats')) {
      if (typeof c.value!=='number' || !Number.isSafeInteger(c.value) || c.value<0) throw Error('invalid-seats')
    } else if (typeof c.value!=='string' && !(c.field==='ideologyId' && Number.isSafeInteger(c.value))) {
      throw Error('invalid-value')
    }
    return {type:'party.changed',id:c.id,field:c.field,value:c.value}
  }
  if (c.type==='party.move') {
    const target=c.index+c.delta
    if (!Number.isInteger(c.index) || Math.abs(c.delta)!==1 || !s.parties[c.index] || !s.parties[target])
      throw Error('invalid-position')
    return {type:'party.moved',index:c.index,target}
  }
  const bill=find(s,c.id)
  const date = 'date' in c && (!bill.voteDate || bill.voteDateAuto) && c.date
    ? {voteDate:c.date,voteDateAuto:true} : {}
  switch (c.type) {
    case 'bill.remove': return {type:'bill.removed',id:c.id}
    case 'bill.route':
      if (!['parliament','council'].includes(c.destination)) throw Error('invalid-route')
      return {type:'bill.routed',id:c.id,destination:c.destination}
    case 'bill.decide':
      if (!['signed','vetoed'].includes(c.decision)) throw Error('invalid-decision')
      return {type:'bill.decided',id:c.id,decision:c.decision}
    case 'committee.finish': {
      if (bill.committeeStatus==='pass' || bill.committeeStatus==='fail') throw Error('recorded')
      const {result,stances,...counts}=committee(c.seats,c.composition)
      if (!counts.total || counts.total!==c.seats.length) throw Error('invalid-count')
      const committeeVote={...counts,stances,seats:c.seats.map(x=>x.v)}
      return {type:'vote.finished',id:c.id,chamber:'committee',patch:{...date,committeeStatus:result,committeeVote},
        history:[{...counts,result,chamber:'committee',committeeId:c.committeeId,committeeName:c.committeeName,
          threshold:0.5,date:date.voteDate || bill.voteDate || '',at:c.at}]}
    }
    case 'council.finish':
    case 'vote.finish': {
      const {total,yea,nay,abs}=c.counts
      if (![total,yea,nay,abs].every(v=>Number.isSafeInteger(v)&&v>=0) || yea+nay+abs>total)
        throw Error('invalid-count')
      if (!['house','house,senate','house,senate,third'].includes(c.active.join(','))) throw Error('invalid-chambers')
      if (c.type==='council.finish') {
        if (yea+nay+abs===0 || !Number.isFinite(c.threshold)) throw Error('invalid-count')
        const required=requiredSeats(total,c.threshold)
        const result=yea>=required?'pass':'fail'
        const patch:Partial<Proposal>={...date}
        for (const ch of c.active) patch[`${ch}Status`]=result
        return {type:'vote.finished',id:c.id,chamber:'cabinetCouncil',patch,
          history:[{chamber:'cabinetCouncil',result,yea,nay,abs,total,required,threshold:c.threshold,
            numer:c.numer,denom:c.denom,date:date.voteDate || bill.voteDate || '',at:c.at}]}
      }
      const {patch,history}=resolve({...bill,...date},c.chamber,c.active,c.counts,c.at)
      return {type:'vote.finished',id:c.id,chamber:c.chamber,patch:{...patch,...date},history}
    }
    default: throw Error('unknown-command')
  }
}

function apply(s:Model,e:Event) {
  if(e.type==='politics.changed') return applyAction(s,e)
  if(e.type==='emergency.changed') return applyEmergency(s,e.action)
  if(e.type==='coalition.changed') return applyCoalition(s,e.action)
  if(e.type==='election.finished'||e.type==='election.applied') return applyElection(s,e)
  if(e.type==='government.changed') return applyGovernment(s,e.action)
  switch (e.type) {
    case 'member.changed': case 'member.transferred': case 'member.vacated': return applyRoster(s,e)
    case 'party.statusChanged': {
      const p=s.parties.find(p=>p.id===e.id)
      if (!p) throw Error('resync-required')
      changeStatus(p,s.coalitions,e.status,e.label)
      break
    }
    case 'party.removed': return removeParty(s,e.id)
    case 'party.added': s.parties.push(e.party); break
    case 'party.changed': {
      const party=s.parties.find(p=>p.id===e.id)
      if (!party || !partyFields.includes(e.field)) throw Error('resync-required')
      Object.assign(party,{[e.field]:e.value})
      break
    }
    case 'party.moved': {
      const {index,target}=e
      const party=s.parties[index]
      s.parties[index]=s.parties[target]
      s.parties[target]=party
      s.manualSort=true
      break
    }
    case 'bill.added': s.bills.push(e.bill); break
    case 'bill.removed':
    case 'bill.routed': {
      const destination=e.type==='bill.routed'?e.destination:null
      if (destination) find(s,e.id).tabledTo=destination
      else s.bills=s.bills.filter(b=>b.id!==e.id)
      if (s.activeBillId===e.id && destination!=='parliament') {
        s.activeBillId=null
        s.voteState=emptyVotes()
      }
      if (s.activeCouncilBillId===e.id && destination!=='council') {
        s.activeCouncilBillId=null
        s.cabinetCouncilVote={}
      }
      break
    }
    case 'bill.decided': find(s,e.id).vetoStatus=e.decision; break
    case 'vote.finished': {
      const b=find(s,e.id)
      const voteHistory=[...(b.voteHistory ?? []),...e.history]
      Object.assign(b,e.patch,{voteHistory})
      if (e.chamber==='committee') delete b.committeeSeatVotes
      else if (e.chamber==='cabinetCouncil') s.cabinetCouncilVote={}
      else s.voteState[e.chamber]={}
      break
    }
    default: throw Error('unknown-event')
  }
}

export function createGame(beforeCommit?:()=>void) {
  const simState:Model={emergencyPowers:initialPowers(),...emptyRoster(),coalitions:[],parties:[],bills:[],manualSort:false,voteState:emptyVotes(),
    activeBillId:null,activeCouncilBillId:null,cabinetCouncilVote:{}}
  const viewState=Object.create(null)
  const localState=Object.create(null)
  const commands=createStream(simState,decide,apply,beforeCommit)
  function send(command:Command) {
    const expectedRevision=commands.revision
    return commands.dispatch({id:'local:'+expectedRevision,expectedRevision,command})
  }
  const timeline=createTimeline()
  commands.subscribe(entry=>timeline.touch(entry))
  return {simState,viewState,localState,commands,send,timeline,random:timeline.random}
}
