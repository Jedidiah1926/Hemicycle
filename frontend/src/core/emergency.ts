import {chambers,type Chamber} from './legislation'
import type {Roster} from './roster'

type Holder='none'|'president'|'pm'|'cabinet'
type Power={holder:Holder,active:boolean}
type Scope=Chamber|'all'
const power=():Power=>({holder:'none',active:false})
export function initialPowers() {
  return {stateOfEmergency:power(),martialLaw:{...power(),suspendParliament:false},
    dissolution:{...power(),scope:'all' as Scope},dissolutionHouse:power(),dissolutionSenate:power()}
}
type Powers=ReturnType<typeof initialPowers>
type Key=keyof Powers
export type Emergency={emergencyPowers:Powers,splitDissolutionHolders?:boolean}
type State=Roster & Emergency
type Action=
  | {kind:'holder',key:Key,holder:Holder}
  | {kind:'scope',scope:Scope}
  | {kind:'split'|'suspend',enabled:boolean}
  | {kind:'activate',key:Key,active:boolean,chambers:Chamber[]}
export type EmergencyCommand={type:'emergency.change',action:Action}
export type EmergencyEvent={type:'emergency.changed',action:Action}

export function scope(p:Powers,active:Chamber[]):Scope {
  const ch=p.dissolution.scope
  return ch && ch!=='all' && active.length>1 && active.includes(ch)?ch:'all'
}
export function suspended(p:Powers) {
  return p.martialLaw.active && p.martialLaw.suspendParliament
}
export function splitBlocked(p:Powers,enabled:boolean) {
  return enabled?p.dissolution.active:p.dissolutionHouse.active||p.dissolutionSenate.active
}
export function resetSplit(s:Emergency) {
  s.splitDissolutionHolders=false
  s.emergencyPowers.dissolutionHouse=power()
  s.emergencyPowers.dissolutionSenate=power()
}
export function decideEmergency(s:State,a:Action):EmergencyEvent {
  const p=s.emergencyPowers
  if('key' in a && !Object.hasOwn(p,a.key)) throw Error('unknown-power')
  switch(a.kind) {
    case 'holder':
      if(!['none','president','pm','cabinet'].includes(a.holder)) throw Error('invalid-holder')
      break
    case 'scope':
      if(p.dissolution.active || (a.scope!=='all'&&!chambers.includes(a.scope))) throw Error('invalid-scope')
      break
    case 'split':
      if(splitBlocked(p,a.enabled)) throw Error('dissolution-active')
      break
    case 'suspend': break
    case 'activate': {
      const current=p[a.key]
      if(current.holder==='none'||current.active===a.active) throw Error('inactive-authority')
      if(a.key.startsWith('dissolution')&&!a.active) throw Error('election-required')
      if(!a.chambers.length || a.chambers.some(ch=>!chambers.includes(ch))) throw Error('invalid-chamber')
      break
    }
    default: throw Error('unknown-emergency-action')
  }
  return {type:'emergency.changed',action:a}
}
export function clearChamber(s:Roster,ch:Chamber) {
  const field=({house:'seatsHouse',senate:'seatsSenate',third:'seatsThird'} as const)[ch]
  for(const member of Object.values(s.districtMembers[ch]||{})) if(member) member.vacant=true
  s.listMembers[ch]={}
  s.independents=s.independents.filter(m=>m.chamber!==ch||!!m.districtKey)
  for(const party of s.parties) party[field]=0
}
export function applyEmergency(s:State,a:Action) {
  const p=s.emergencyPowers
  switch(a.kind) {
    case 'holder': p[a.key].holder=a.holder; break
    case 'scope': p.dissolution.scope=a.scope; break
    case 'suspend': p.martialLaw.suspendParliament=a.enabled; break
    case 'split':
      s.splitDissolutionHolders=a.enabled
      if(a.enabled) p.dissolution.holder='none'
      p.dissolutionSenate.holder=a.enabled?'president':'none'
      p.dissolutionHouse.holder=a.enabled?'pm':'none'
      break
    case 'activate': {
      p[a.key].active=a.active
      if(a.key==='dissolution') {
        const target=scope(p,a.chambers)
        for(const ch of a.chambers) if(target==='all'||target===ch) clearChamber(s,ch)
      } else if(a.key==='dissolutionHouse') clearChamber(s,'house')
      else if(a.key==='dissolutionSenate') clearChamber(s,'senate')
    }
  }
}
export function release(p:Powers,active:Chamber[],pending:Chamber[]) {
  const target=scope(p,active)
  const wasDissolved=p.dissolution.active && (target==='all'?pending.length>0:pending.includes(target))
  const releasedSenate=p.dissolutionSenate.active && pending.includes('senate')
  const releasedHouse=p.dissolutionHouse.active && pending.includes('house')
  if(wasDissolved) p.dissolution.active=false
  if(releasedSenate) p.dissolutionSenate.active=false
  if(releasedHouse) p.dissolutionHouse.active=false
  return {wasDissolved,releasedSenate,releasedHouse}
}
export function lift(p:Powers,b:{isMartialLawLift?:boolean,martialLawLiftApplied?:boolean}) {
  if(!b.isMartialLawLift||b.martialLawLiftApplied) return false
  b.martialLawLiftApplied=true
  p.martialLaw.active=false
  return true
}
