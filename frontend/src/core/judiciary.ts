import type {Office} from './roster'
type Id=string|number
type DateKey=number|null
type Judge={id:Id,name:string,status:string,lean:number,end?:DateKey,chief?:boolean}
type Votes=Record<Id,{v?:string,set?:boolean,note?:string}>
type Count={y:number,n:number,all:number}
type Court={judges:Judge[],need:number,indep:number}
type Case={kind:string,ref:Id,status:string,y?:number,n?:number,at?:DateKey,done?:DateKey,result?:string}
const same=(a:Id,b:Id)=>String(a)===String(b)
export const bench=(court:Court)=>court.judges.filter(j=>j.status==='on')

export function required(all:number,pct:number) {
  return pct===51?Math.floor(all/2)+1:Math.ceil(all*(pct===67?2/3:pct/100)-1e-9)
}
export function passes(k:Count,pct:number) {
  return k.all>0 && k.y>=required(k.all,pct)
}
export function count(rows:{v?:string,n:number}[]):Count {
  const result={y:0,n:0,all:0}
  for(const row of rows) {
    const seats=Number(row.n)||0
    result.all+=seats
    if(row.v==='yes') result.y+=seats
    if(row.v==='no') result.n+=seats
  }
  return result
}
export function ballots(court:Court,merit:number,against:boolean,old:Votes={},regime=false,random=Math.random) {
  const votes={...old},k=court.indep/100
  for(const j of bench(court)) {
    if(votes[j.id]?.set) continue
    const bias=against?100-j.lean:j.lean
    const score=k*merit+(1-k)*bias+(regime?(against?-25:25):0)
    votes[j.id]={v:random()<Math.max(2,Math.min(98,score))/100?'yes':'no',set:false,note:votes[j.id]?.note||''}
  }
  return votes
}
export function tally(court:Court,votes:Votes) {
  const k=count(bench(court).map(j=>({n:1,v:votes[j.id]?.v})))
  return {...k,pass:passes(k,court.need)}
}
export function retire(court:Court,now:number) {
  const expired=court.judges.filter(j=>j.end && j.end<=now)
  if(expired.length) {
    court.judges=court.judges.filter(j=>!expired.includes(j))
    if(court.judges.length&&!court.judges.some(j=>j.chief)) court.judges[0].chief=true
  }
  return expired
}
export function confirm(court:Court & {confirm:boolean},lean:number,k:Count) {
  if(court.confirm && k.y<=k.n) return false
  court.indep=Math.max(0,Math.min(100,court.indep-Math.max(0,Math.abs(lean-50)-25)*.15))
  return true
}
export function review(court:Court,c:Case & {votes:Votes,who?:{id:Id,name:string}[]},struck:Record<Id,number>,now:DateKey) {
  const t=tally(court,c.votes)
  c.status='done'
  c.done=now
  c.y=t.y
  c.n=t.n
  c.who=bench(court).map(({id,name})=>({id,name}))
  if(c.kind==='law') {
    c.result=t.pass?'struck':'upheld'
    if(t.pass) struck[c.ref]=now||1
  } else c.result=t.pass?'dissolved':'keep'
  return t
}
export function motion(c:Case,k:Count,rule:{quorum:number,suspend:boolean},court:Court,now:DateKey) {
  const ok=passes(k,rule.quorum)
  c.y=k.y
  c.n=k.n
  c.at=now
  c.status=ok?'court':'failed'
  if(ok && rule.suspend && c.kind==='judge') {
    const judge=court.judges.find(j=>same(j.id,c.ref))
    if(judge) judge.status='susp'
  }
  return ok
}
type Post=Office & {personId?:Id}
export function verdict(c:Case,ok:boolean,now:DateKey,court:Court,
    offices:{president:Post,pm:Post,cabinetMembers:Post[]}) {
  c.status=ok?'removed':'dismissed'
  c.done=now
  if(c.kind==='judge') {
    if(ok) court.judges=court.judges.filter(j=>!same(j.id,c.ref))
    else {
      const j=court.judges.find(j=>same(j.id,c.ref))
      if(j) j.status='on'
    }
  } else if(ok) {
    const post=c.kind==='president'?offices.president:c.kind==='pm'?offices.pm:
      offices.cabinetMembers.find(m=>m.id!=null&&same(m.id,c.ref))
    if(post) {
      post.name=''
      post.photo=''
      post.linkedSeat=null
      delete post.personId
      if(c.kind!=='minister') post.partyId=null
    }
  }
}
