import type {Party} from './parties'
import type {Chamber} from './legislation'
import {districtBreakdown} from '../election'
import type {Roster} from './roster'

type Id = string|number
type Faction = {id:Id,homeDistricts?:string[]}
type Share = {id:Id|null,exact:number}

export function shares(fs:Faction[],votes:Record<string,number>,prevTotal:number,prevF:number[],grid?:Record<string,unknown>) {
    const newTotal = 1;
    const all = Object.keys(votes);
    const allVotes = all.reduce((sum, k) => sum + votes[k], 0);
    // 1) 지역 기반 파벌: 그 지역구 득표 몫만큼
    const items:Share[] = []; // { id, exact }
    let homeSum = 0;
    fs.forEach(f => {
        const keys = (f.homeDistricts || []).filter(k => Object.hasOwn(votes,k) && (!grid || grid[k]));
        if(!keys.length || allVotes <= 0) return;
        const share = keys.reduce((sum, k) => sum + votes[k], 0) / allVotes;
        items.push({ id: f.id, exact: share * newTotal });
        homeSum += share * newTotal;
    });
    if(homeSum > newTotal) { items.forEach(it => { it.exact *= newTotal / homeSum; }); homeSum = newTotal; }
    // 2) 나머지: 정당 본체 + 다른 파벌을 선거 전 의석 비율대로
    const rest = newTotal - homeSum;
    const others = fs.map((f, i) => ({ id: f.id, w: prevF[i] || 0 })).filter(o => !items.some(it => it.id === o.id));
    const coreW = Math.max(0, prevTotal - prevF.reduce((a, b) => a + (b || 0), 0));
    const sumW = others.reduce((a, o) => a + o.w, 0) + coreW;
    others.forEach(o => items.push({ id: o.id, exact: sumW > 0 ? rest * o.w / sumW : 0 }));
    items.push({ id: null, exact: sumW > 0 ? rest * coreW / sumW : rest }); // 정당 본체
    return items;
}

export function splitSeats(fs:Faction[],newTotal:number,parts:Share[]) {
    const out:Record<Id,number> = {};
    fs.forEach(f => { out[f.id] = 0; });
    if(!fs.length || newTotal <= 0) return out;
    const items = parts.map(it => ({ id: it.id, exact: it.exact * newTotal, n:0 }));
    // 3) 정수로 — 최대 잉여
    let given = 0;
    items.forEach(it => { it.n = Math.floor(it.exact + 1e-9); given += it.n; });
    items.slice().sort((a, b) => (b.exact - b.n) - (a.exact - a.n)).forEach(it => { if(given < newTotal) { it.n++; given++; } });
    items.forEach(it => { if(it.id != null) out[it.id] = it.n; });
    return out;
}

type VacancyState = Pick<Roster,'districtMembers'> & {parties:Party[]}
export function fillVacancies(state:VacancyState,ch:Chamber,vacancies:{key:string,base:string}[],
    results:{key:string,partyId:Id}[]) {
    const counts=districtBreakdown(results)
    const seats=({house:'seatsHouse',senate:'seatsSenate',third:'seatsThird'} as const)[ch]
    const districts=state.districtMembers[ch]
    const grouped=new Map<string,Set<string>>()
    for(const {key,base} of vacancies) {
        if(!districts[key]?.vacant) continue
        if(!grouped.has(base)) grouped.set(base,new Set())
        grouped.get(base)!.add(key)
    }
    const filled:{base:string,key:string,party:Party}[]=[]
    for(const [base,keys] of grouped) {
        const wins=counts[base]
        if(!wins) continue
        const ranked=Object.keys(wins).sort((a,b)=>wins[b]-wins[a])
            .flatMap(id=>Array<string>(wins[id]).fill(id))
        let index=0
        for(const key of keys) {
            if(!districts[key]?.vacant) continue
            const id=ranked[index++ % ranked.length]
            const party=state.parties.find(p=>String(p.id)===id)
            if(!party) continue
            party[seats]=(party[seats]||0)+1
            districts[key]={name:'',partyId:party.id,factionId:null,vacant:false}
            filled.push({base,key,party})
        }
    }
    return filled
}
