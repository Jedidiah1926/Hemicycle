import type {Chamber} from './legislation'
import {largestRemainderAlloc} from '../election'

type Id = string|number
type Member = {id:Id}
type Scores = Record<Id,number>
type Context = {chamber:Chamber,key?:string}
type Union = {method:string,transfer?:number,mix?:number,nominee?:Id|null}
type Method = {
    kind:'top'|'primary'|'split'|'pick'
    weights?:(members:Member[],ch:Chamber)=>number[]
    pick?:(members:Member[],support:(p:Member)=>number,ctx:Context)=>Member|null
    pickPres?:(members:Member[],ch:Chamber)=>Member|null
}
type Support = (id:Id,ch:Chamber)=>number
type Scope = 'district'|'pres'

export function splitAssign(members:Member[],units:string[],weights:number[],tendOf:(key:string,id:Id)=>number) {
    if(!members.length) return {}
    let w = weights.map(x => Math.max(0, Number(x) || 0))
    if(!w.some(x => x > 0)) w = members.map(p => units.reduce((a,k)=>a+(tendOf(k,p.id)||0),0))
    if(!w.some(x => x > 0)) w = members.map(()=>1)
    const quota = largestRemainderAlloc(w.map((value,id)=>({id,w:value})),units.length)
    const pairs:[number,string,number][] = [];
    units.forEach(k => {
        const vals = members.map(p => tendOf(k, p.id) || 0);
        const sum = vals.reduce((a, b) => a + b, 0);
        members.forEach((p, i) => pairs.push([sum > 0 ? vals[i] / sum : 1 / members.length, k, i]));
    });
    pairs.sort((a, b) => b[0] - a[0]);
    const map:Record<string,Id> = Object.create(null);
    pairs.forEach(([, k, i]) => { if(map[k] != null || quota[i] <= 0) return; map[k] = members[i].id; quota[i]--; });
    return map;
}

export function transfer(u:Union,method:Method) {
    return Math.min(100,(u.transfer??100)+(method.kind==='primary'?5:0))/100
}

export function primaryScores(members:Member[],localShare:(p:Member)=>number,chamber:Chamber,
    mix:number|undefined,unionNationalSupport:Support,random=Math.random) {
    const m = Math.max(0, Math.min(100, Number(mix ?? 50))) / 100;
    const appeal = members.map(p => Math.max(0.1, unionNationalSupport(p.id, chamber)) * (0.5 + random()));
    const as = appeal.reduce((a, b) => a + b, 0) || 1;
    const raw = members.map((p, i) => Math.max(0, ((1 - m) * localShare(p) + m * appeal[i] / as) * 100 + (random() * 6 - 3)));
    const rs = raw.reduce((a, b) => a + b, 0) || 1;
    return Object.fromEntries(members.map((p, i) => [p.id, Math.round(raw[i] / rs * 1000) / 10]));
}

function leadFor(u:Union,members:Member[],out:Scores,scope:Scope,ctx:Context,M:Method,
    assignment:()=>Scores,support:Support,random=Math.random) {
    const top = () => members.reduce((best, p) => (out[p.id] || 0) > (out[best.id] || 0) ? p : best, members[0]);
    const byId = (id?:Id|null) => members.find(p => String(p.id) === String(id)) || null;
    if(M.kind === 'top') return top();
    if(scope === 'pres') return byId(u.nominee) || top();
    const ch = ctx?.chamber || 'house';
    if(M.kind === 'split') return (ctx?.key != null && byId(assignment()[ctx.key])) || top();
    if(M.kind === 'pick') return (M.pick && M.pick(members, p => out[p.id] || 0, { ...ctx, chamber: ch })) || top();
    const total = members.reduce((a, p) => a + (out[p.id] || 0), 0);
    if(total <= 0) return top();
    const sc = primaryScores(members, p => (out[p.id] || 0) / total, ch, u.mix, support, random);
    return members.reduce((best, p) => sc[p.id] > sc[best.id] ? p : best, members[0]);
}

export function nominate(u:Union,members:Member[],ch:Chamber,M:Method,unionNationalSupport:Support,
    date:string,random=Math.random) {
    if(members.length<2) return null
    const sup = members.map(p => unionNationalSupport(p.id, ch));
    const total = sup.reduce((a, b) => a + b, 0);
    let scores:Scores = {}, winner:Member;
    if(M.kind === 'split') {
        // 몫 비례 추첨
        let w = (M.weights ? M.weights(members, ch) : members.map(() => 1)).map(x => Math.max(0, Number(x) || 0));
        if(!w.some(x => x > 0)) w = members.map(() => 1);
        const ws = w.reduce((a, b) => a + b, 0);
        scores = Object.fromEntries(members.map((p, i) => [p.id, Math.round(w[i] / ws * 1000) / 10]));
        let r = random() * ws;
        winner = members.find((p, i) => (r -= w[i]) < 0) || members[members.length - 1];
    } else if(M.kind === 'pick') {
        winner = (M.pickPres && M.pickPres(members, ch)) || members[Math.floor(random() * members.length)];

    } else {
        scores = primaryScores(members, p => total > 0 ? unionNationalSupport(p.id, ch) / total : 1 / members.length, ch, u.mix, unionNationalSupport, random);
        winner = members.reduce((best, p) => scores[p.id] > scores[best.id] ? p : best, members[0]);
    }
    return {nominee:winner.id,primaryResult:{method:u.method,scores,date}}
}

type Group = {union:Union,members:Member[],method:Method,assignment:()=>Scores}
export function combine(scores:Scores,scope:Scope,ctx:Context,groups:Group[],support:Support,random=Math.random) {
    const out = { ...scores };
    const withdrawn = new Set<string>();
    groups.forEach(({union:u,members:all,method,assignment}) => {
        const members = all.filter(p => Object.hasOwn(out,p.id));
        if(members.length < 2) return;
        const lead = leadFor(u,members,out,scope,ctx,method,assignment,support,random);
        const others = members.reduce((sum, p) => sum + (p !== lead ? (out[p.id] || 0) : 0), 0);
        const t = transfer(u,method);
        members.forEach(p => { if(p !== lead) { out[p.id] = 0; withdrawn.add(String(p.id)); } });
        out[lead.id] = (out[lead.id] || 0) + others * t;
        // 결집하지 않은 표는 단일화 밖 정당에게 득표 비율대로 (지역구 — 대선 · 총리 선거는 그만큼 줄어든다)
        if(t < 1 && scope === 'district') {
            const memberIds = new Set(members.map(p => String(p.id)));
            const rest = Object.keys(out).filter(id => !memberIds.has(String(id)));
            const rs = rest.reduce((a, id) => a + (out[id] || 0), 0);
            if(rs > 0) rest.forEach(id => { out[id] += others * (1 - t) * (out[id] || 0) / rs; });
        }
    });
    return { scores: out, withdrawn };
}

export function nomineeSupport(id:Id,store:Record<Id,{prob:number}>,members:Member[],rate:number) {
    const others=members.filter(p=>String(p.id)!==String(id))
        .reduce((sum,p)=>sum+(store[p.id]?.prob||0),0)
    return (store[id]?.prob||0)+others*rate
}
