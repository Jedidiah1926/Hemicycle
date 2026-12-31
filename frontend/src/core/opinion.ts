import type {Chamber} from './legislation'
type Id=string|number
const clamp=(v:number,a=0,b=100)=>Math.max(a,Math.min(b,v))
const r1=(v:number)=>Math.round(v*10)/10
const support={yes:.85,neutral:.5,no:.15}
type Referendum={turnout:number,stances:Record<Id,keyof typeof support>,quorumOn:boolean,quorum:number}
type Area={key:string|null,name:string,electorate:number}
export function referendumArea(r:Referendum,area:Area,shares:Record<Id,number>,random=Math.random) {
  const entries=Object.entries(shares)
  const base=entries.length?entries.reduce((n,[id,w])=>n+w*(support[r.stances[id]]??.5),0):.5
  const local=area.key!==null
  const yesShare=clamp(base+(random()*2-1)*(local?.06:.04),.01,.99)
  const voters=Math.round(area.electorate*(clamp(r.turnout+(random()*2-1)*(local?6:4),5,100)/100))
  const yes=Math.round(voters*yesShare)
  return {...area,voters,yes,no:voters-yes}
}
export function referendumResult(r:Referendum,parts:ReturnType<typeof referendumArea>[]) {
  const electorate=parts.reduce((n,p)=>n+p.electorate,0)
  const voters=parts.reduce((n,p)=>n+p.voters,0)
  const yes=parts.reduce((n,p)=>n+p.yes,0),no=voters-yes
  const quorumFail=r.quorumOn && (electorate?voters/electorate*100:0)<r.quorum
  return {electorate,voters,yes,no,quorumFail,passed:!quorumFail&&yes>no}
}

const methods={phone:{dk:1,err:1},ars:{dk:.5,err:1.15},online:{dk:.7,err:1.25},
  face:{dk:1.2,err:1},mixed:{dk:.85,err:1.05}}
type Row={key:string,value:number,actual?:number|null}
export const margin=(n:number)=>r1(98/Math.sqrt(Math.max(1,n)))
export function fit(rows:Row[],values:number[]) {
  const sum=values.reduce((a,b)=>a+b,0)||1
  const out=values.map(x=>r1(x/sum*100))
  const big=out.indexOf(Math.max(...out))
  if(big>=0) out[big]=r1(out[big]+100-out.reduce((a,b)=>a+b,0))
  rows.forEach((row,i)=>{row.value=out[i]||0})
}
export function sample(p:{rows:Row[],method:keyof typeof methods,n:number,kind:string},
    bias:Record<string,number>={},random=Math.random) {
  const fx=methods[p.method]
  const values=p.rows.map(row=>{
    const t=(row.actual??row.value)*(row.key==='dk'?fx.dk:1)
    const sd=Math.sqrt(clamp(t)*(100-clamp(t))/p.n)*fx.err
    const b=Number(bias[p.kind==='approval'?'gov':row.key])
    const shift=row.key==='dk'||!Number.isFinite(b)?0:clamp(b,-20,20)*(row.key==='no'?-1:1)
    let u=0
    while(!u) u=random()
    const z=Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*random())
    return Math.max(0,t+z*sd+shift)
  })
  fit(p.rows,values)
}

type Outlet={influence:number,trust:number,reach:number}
// Zero exposure cannot move votes. Normalize at the editor default (30%).
export function power(o: Outlet) {
  const reach = clamp(o.reach)/100
  const exposure = reach / (.18 + .4*reach)
  return clamp(o.influence/50 * (.5+o.trust/100) * exposure, 0, 4)
}
export function factor(o:Outlet,preference:number,delta:number,government:boolean,freedom:number,regime=1) {
  const s=preference/100
  const k=regime*power(o)*(delta>0?1+.5*s:1-.5*s)
  return delta>0&&government?k*Math.min(1,.5+freedom/140):k
}
type Effect={target:string,partyId?:Id,which?:string,delta:number}
type Article={type:string,effects?:Effect[],links?:{parties?:Id[]}}
export function censorship(a:Article,c:{on:boolean,types:string[],gov:boolean,parties:Id[]},
    government:(e:Effect)=>boolean,exists:(id:Id)=>boolean) {
  if(!c.on) return null
  if(c.types.includes(a.type)) return {kind:'type'} as const
  if(c.gov && a.effects?.some(e=>Number(e.delta)<0&&government(e))) return {kind:'government'} as const
  const ids=new Set((a.links?.parties||[]).map(String))
  for(const ef of a.effects||[]) if(ef.target==='party') ids.add(String(ef.partyId))
  const id=c.parties.find(id=>exists(id)&&ids.has(String(id)))
  return id==null?null:{kind:'party',id} as const
}
type Approval={approval:Record<string,number>,approvalMig:Record<string,number>}
export function shift(state:Approval,key:string,dc:number,dm:number,two:boolean) {
  const c=Number(state.approval[key])||0,m=two?Number(state.approvalMig[key])||0:c
  state.approval[key]=r1(clamp(c+dc))
  state.approvalMig[key]=two?r1(clamp(m+dm)):state.approval[key]
  return {d:state.approval[key]-c,m:state.approvalMig[key]-m}
}
type Store=Partial<Record<Chamber,Record<Id,{prob:number,err:number}>>>
type Districts=Record<string,Record<Chamber,Record<Id,number>>>
type Change={k:'prob',ch:Chamber,pid:Id,d:number}|{k:'tend',key:string,ch:Chamber,pid:Id,d:number}
export function partyEffect(store:Store,districts:Districts,pid:Id,delta:number,active:Chamber[],ch:Chamber,keys?:string[]) {
  const log:Change[]=[]
  if(!keys) {
    for(const chamber of active) {
      const st=store[chamber]
      if(!st) continue
      const cur=st[pid]??={prob:0,err:0}
      const before=Number(cur.prob)||0
      cur.prob=r1(clamp(before+delta))
      log.push({k:'prob',ch:chamber,pid,d:cur.prob-before})
    }
  } else for(const key of keys) {
    const t=districts[key]??={house:{},senate:{},third:{}}
    const row=t[ch]??={}
    const before=Number(row[pid])||0
    row[pid]=r1(clamp(before+delta))
    log.push({k:'tend',key,ch,pid,d:row[pid]-before})
  }
  return log
}
export function revert(store:Store,districts:Districts,l:Change) {
  if(l.k==='prob') {
    const cur=store[l.ch]?.[l.pid]
    if(cur) cur.prob=r1(clamp((Number(cur.prob)||0)-l.d))
  } else if(l.k==='tend') {
    const row=districts[l.key]?.[l.ch]
    if(row && Object.hasOwn(row,l.pid)) row[l.pid]=r1(clamp((Number(row[l.pid])||0)-l.d))
  }
}
export function economicEffect(e:{growth:number,unemp:number,infl:number},scale:number) {
  const g=Number(e.growth),u=Number(e.unemp),i=Number(e.infl)
  let change=0
  if(Number.isFinite(g)) change+=(g-2)*.3
  if(Number.isFinite(u)) change-=(u-5)*.2
  if(Number.isFinite(i)) change-=Math.max(0,i-3)*.25
  return change*(Number(scale)||0)
}
