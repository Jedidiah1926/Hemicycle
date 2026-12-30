import type {electionRounds} from '../election'
import type {Chamber} from './legislation'
import type {Roster} from './roster'

type Office='president'|'pm'
type Details={perception?:import('./voting-procedure').Perception,mode:Parameters<typeof electionRounds>[0],chamber:Chamber,title:string,year:string|number,gameDate:string}
type Result=Details & ReturnType<typeof electionRounds> & {
  contingent?:{how:'plurality'}|{how:'parliament',top3:{partyId:string|number,seats:number}[]}
}
type RecordEntry=Details & {office:Office,id:string,date:string,winnerPartyId:string|number,winnerName:string}
export type Elections={
  presElectionLastResult?:Result|null, pmElectionLastResult?:Result|null, presElectionRecords?:RecordEntry[]
}
type State=Roster & Elections
export type ElectionCommand=
  | {type:'election.finish',office:Office,result:Result}
  | {type:'election.apply',office:Office,id:string,date:string,name:string,photo:string}
export type ElectionEvent=
  | {type:'election.finished',office:Office,result:Result}
  | {type:'election.applied',record:RecordEntry,photo:string}

export function decideElection(s:State,c:ElectionCommand):ElectionEvent {
  if(c.office!=='president' && c.office!=='pm') throw Error('invalid-office')
  if(c.type==='election.finish') {
    const r=c.result
    let expected=(r.round2??r.round1)[0]?.partyId
    if(r.contingent?.how==='parliament') {
      const picks=r.contingent.top3
      const total=r.round1.reduce((n,row)=>n+(row.electors??0),0)
      if(r.mode!=='electoral'||r.round2||!picks.length||picks.length!==Math.min(3,r.round1.length)||
        (r.round1[0]?.electors??0)>total/2||picks.some((p,i)=>p.partyId!==r.round1[i].partyId||
          !Number.isSafeInteger(p.seats)||p.seats<0)) throw Error('invalid-contingent')
      expected=picks.reduce((a,b)=>b.seats>a.seats?b:a).partyId
    }
    if(r.winnerPartyId==null||expected!==r.winnerPartyId) throw Error('invalid-winner')
    return {type:'election.finished',office:c.office,result:r}
  }
  const result=c.office==='pm'?s.pmElectionLastResult:s.presElectionLastResult
  if(!result || result.winnerPartyId==null || !s.parties.some(p=>p.id===result.winnerPartyId)) throw Error('unknown-winner')
  if(result.perception?.voided) throw Error('void-election')
  if(s.presElectionRecords?.some(r=>r.id===c.id)) throw Error('duplicate-record')
  const {mode,chamber,title,year,gameDate,winnerPartyId}=result
  return {type:'election.applied',photo:c.photo,record:{office:c.office,id:c.id,date:c.date,
    ...(result.perception ? {perception:result.perception}:{}),
    mode,chamber,title,year,gameDate:gameDate||'',winnerPartyId,winnerName:c.name}}
}
export function applyElection(s:State,e:ElectionEvent) {
  if(e.type==='election.finished') {
    if(e.office==='pm') s.pmElectionLastResult=e.result
    else s.presElectionLastResult=e.result
    return
  }
  const r=e.record
  Object.assign(s[r.office]??={}, {linkedSeat:null,partyId:r.winnerPartyId,name:r.winnerName,photo:e.photo})
  ;(s.presElectionRecords??=[]).push(r)
}
