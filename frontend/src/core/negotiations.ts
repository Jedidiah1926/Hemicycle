import {largestRemainderAlloc} from '../election'

type Member={pid:string,ask:number,sat:number}
type Talk={
  lead:string,round:number,members:Member[],posts:{id:string,pid:string}[],
  items:{by:string,pos:Record<string,string>,text:string,status:string}[]
}
type Seats=(id:string)=>number
const clamp=(n:number,min=0,max=100)=>Math.max(min,Math.min(max,n))
const same=(a:string,b:string)=>String(a)===String(b)
const weight=(p:{id:string})=>p.id==='pm'?3:1

export function satisfaction(t:Talk,m:Member,seats:Seats) {
  const total=t.members.reduce((s,x)=>s+seats(x.pid),0)||1
  const fair=seats(m.pid)/total
  const mine=t.posts.length?t.posts.reduce((s,p)=>s+(same(p.pid,m.pid)?weight(p):0),0)/
    t.posts.reduce((s,p)=>s+weight(p),0):fair
  let score=50+clamp((mine-fair)*120,-35,35)-(m.ask-50)*.4
  for(const i of t.items) {
    const sign=i.status==='agreed'?1:i.status==='dropped'?-1:0
    const own=same(i.by,m.pid)
    if(own||i.pos[m.pid]==='yes') score+=sign*(own?12:5)
    if(i.pos[m.pid]==='no') score-=sign*12
  }
  return clamp(score)
}

export function negotiate(t:Talk,seats:Seats,random=Math.random) {
  const events:({kind:'hAgree'|'hDrop',text:string}|{kind:'hLeave',pid:string})[]=[]
  t.round++
  for(const i of t.items) {
    if(i.status!=='open') continue
    let yes=0,no=0
    for(const m of t.members) {
      const pos=same(i.by,m.pid)?'yes':i.pos[m.pid]
      const w=Math.sqrt(seats(m.pid)||1)
      if(pos==='yes') yes+=w
      if(pos==='no') no+=w
    }
    const roll=random()
    if(roll<(yes+.5)/(yes+no+1)*.7) {
      i.status='agreed'
      events.push({kind:'hAgree',text:i.text})
    } else if(no>yes && roll>.85) {
      i.status='dropped'
      events.push({kind:'hDrop',text:i.text})
    }
  }
  for(const m of t.members) {
    m.ask=clamp(m.ask+(satisfaction(t,m,seats)<40?-4:-2)+(random()-.5)*4,10,90)
    m.sat=Math.round(satisfaction(t,m,seats)*10)/10
  }
  const unhappy=t.members.find(m=>m.sat<22 && !same(m.pid,t.lead))
  if(unhappy && t.round>2 && random()<.35) {
    t.members=t.members.filter(m=>m!==unhappy)
    for(const post of t.posts) if(same(post.pid,unhappy.pid)) post.pid=''
    events.push({kind:'hLeave',pid:unhappy.pid})
  }
  return events
}

export function distribute(t:Talk,seats:Seats) {
  const weights=Object.fromEntries(t.members.map(m=>[m.pid,seats(m.pid)||.1]))
  const rest=t.posts.filter(p=>p.id!=='pm')
  const counts=largestRemainderAlloc(Object.entries(weights).map(([id,w])=>({id,w})),rest.length)
  const order=Object.entries(counts).flatMap(([pid,n])=>Array.from({length:n},(_,i)=>({pid,at:(i+.5)/n})))
  order.sort((a,b)=>a.at-b.at)
  rest.forEach((p,i)=>{p.pid=order[i]?.pid??''})
  for(const post of t.posts) if(post.id==='pm') post.pid=t.lead
}

export function promise(trust:Record<string,number>,author:string,status:string) {
  const delta=status==='kept'?8:status==='broken'?-15:0
  for(const id of Object.keys(trust)) trust[id]=clamp(trust[id]+delta*(same(author,id)?1.5:.8))
}

export function monthlyTrust(value:number,approval:number,months:number,random=Math.random) {
  const trend=approval<30?-1.2:approval>55?.4:-.2
  return clamp(value+(trend+(random()-.5)*2)*months)
}
