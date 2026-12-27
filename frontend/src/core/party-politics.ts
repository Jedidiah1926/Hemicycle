const bodies=['m','d','c'] as const
type Body=typeof bodies[number]
type Weights=Record<Body,number>
type Bloc={id:string,seats:number}
type Candidate=Weights & {id:string,fid:string}
type Tension=(a:string,b:string)=>number
type Shares=(body:Body)=>Record<string,number>
const clamp=(x:number,min=0,max=100)=>Math.max(min,Math.min(max,x))
const r1=(x:number)=>Math.round(x*10)/10
function normalize(values:number[]) {
  const sum=values.reduce((a,b)=>a+b,0)
  return values.map(x=>sum>0?x/sum*100:100/values.length)
}
function round100(values:number[]) {
  const out=normalize(values).map(r1)
  const i=out.indexOf(Math.max(...out))
  if(i>=0) out[i]=r1(out[i]+100-out.reduce((a,b)=>a+b,0))
  return out
}
function gaussian(random:()=>number) {
  let u=0
  while(!u) u=random()
  return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*random())
}
function percent(value:unknown,fallback:number) {
  return value==null || value==='' || !Number.isFinite(Number(value)) ? fallback : clamp(Number(value))
}

export function shares(blocs:Bloc[],configured?:Record<string,number>) {
  const total=blocs.reduce((s,b)=>s+b.seats,0)
  const base=(b:Bloc)=>total?b.seats/total*100:100/blocs.length
  if(!configured) return Object.fromEntries(blocs.map(b=>[b.id,base(b)]))
  const out:Record<string,number>={}
  let sum=0
  for(const b of blocs) if(b.id) {
    out[b.id]=configured[b.id]==null?base(b):percent(configured[b.id],0)
    sum+=out[b.id]
  }
  if(sum>100) for(const id of Object.keys(out)) out[id]=out[id]/sum*100
  out['']=Math.max(0,100-sum)
  return out
}

export function autoSupport(blocs:Bloc[],candidates:Candidate[],sharesOf:Shares,tension:Tension) {
  for(const body of bodies) {
    const sh=sharesOf(body),values=candidates.map(()=>0)
    for(const b of blocs) {
      const mine=candidates.map(c=>Number(!!b.id && String(c.fid)===b.id))
      const count=mine.reduce((a,x)=>a+x,0)
      const near=normalize(candidates.map(c=>105-tension(b.id,c.fid)))
      candidates.forEach((_,i)=>{values[i]+=sh[b.id]/100*(count?mine[i]/count*80+near[i]*.2:near[i])})
    }
    round100(values).forEach((x,i)=>{candidates[i][body]=x})
  }
}

export function contest(ct:{cands:Candidate[],noise:boolean,runoff:boolean},weights:Weights,
    turnout:number,tension:Tension,random=Math.random) {
  const sum=bodies.reduce((s,b)=>s+weights[b],0)||1
  function round(candidates:Candidate[]) {
    const rows=candidates.map(({id})=>({id,total:0,m:0,d:0,c:0}))
    for(const body of bodies) {
      const sd=!ct.noise?0:body==='m'?1.5+(100-turnout)/25:body==='d'?2.5:1.5
      const values=round100(candidates.map(c=>Math.max(0,c[body]+(c[body]>0?gaussian(random)*sd:0))))
      rows.forEach((row,i)=>{
        row[body]=values[i]
        row.total+=values[i]*weights[body]/sum
      })
    }
    round100(rows.map(r=>r.total)).forEach((x,i)=>{rows[i].total=x})
    rows.sort((a,b)=>b.total-a.total)
    return {turnout,rows}
  }
  if(!ct.cands.length) return null
  const base=Object.fromEntries(ct.cands.map(c=>[c.id,c]))
  const first=round(ct.cands),rounds=[first]
  if(ct.runoff && first.rows.length>2 && first.rows[0].total<=50) {
    const [a,b]=first.rows.slice(0,2).map(row=>({...base[row.id],...row}))
    for(const body of bodies) for(const other of first.rows.slice(2)) {
      const fid=base[other.id].fid
      const [ta,tb]=normalize([105-tension(fid,a.fid),105-tension(fid,b.fid)])
      a[body]+=other[body]*ta/100
      b[body]+=other[body]*tb/100
    }
    rounds.push(round([a,b]))
  }
  const [winner,second]=rounds[rounds.length-1].rows
  const gap=second?r1(winner.total-second.total):100
  const rival=second?base[second.id].fid:''
  return {rounds,winner:winner.id,gap,rival,
    cohesion:second?-r1(clamp((25-gap)/3,-3,8)):2,
    tension:second && String(base[winner.id].fid)!==String(rival)?Math.round(clamp((40-gap)/4,0,10)):0}
}

export function motionYes(blocs:Bloc[],weights:Weights,sharesOf:Shares,positions:Record<string,number>) {
  const sum=bodies.reduce((s,b)=>s+weights[b],0)||1
  return bodies.reduce((s,body)=>{
    const sh=sharesOf(body)
    return s+weights[body]/sum*blocs.reduce((n,b)=>n+sh[b.id]/100*percent(positions[b.id],50),0)
  },0)
}
export function decideMotion(appointed:boolean,support:number,random=Math.random) {
  const yes=appointed?100:r1(clamp(support+gaussian(random)*2))
  return {yes,passed:yes>50,cohesion:appointed||Math.abs(yes-50)<5?-2:yes>70?1.5:0}
}
export function dissentChance(position:number|undefined,cohesion:number,binding:boolean) {
  return (1-percent(position,80)/100)*(1-cohesion/100*(binding?.85:.45))
}
export function splitPlan<T>(picks:T[],s:{fids:string[],follow:number,share?:number,mshare?:number,fshare?:number},
    shares:Record<string,number>,total:number) {
  const auto=r1(s.fids.length?s.fids.reduce((n,id)=>n+(shares[id]||0),0)*s.follow/100:picks.length/(total||1)*50)
  return {picks,share:s.share??auto,mshare:s.mshare??auto,fshare:s.fshare??0,auto}
}
