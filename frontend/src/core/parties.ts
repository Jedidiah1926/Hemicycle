import {chambers, type Chamber} from './legislation'
import {offices,type Roster} from './roster'

type Id=string|number
type Seats='seatsHouse'|'seatsSenate'|'seatsThird'
type Participation='inHouse'|'inSenate'|'inThird'
type Faction={id:Id,ideologyId?:Id,name:string} & Partial<Record<Seats,number>>
export type Party=Faction & Partial<Record<Participation,boolean>> & {
  description?:string,founded?:string,color?:string,leaderName?:string,leaderPhoto?:string,logoPhoto?:string,isRuling?:boolean,
  factions?:Faction[],abbr?:string,status?:string,_collapsed?:boolean,
  _nameBeforeDissolution?:string,_abbrBeforeDissolution?:string
}
type Coalition={members:Id[],leadPartyId?:Id|null,externalSupporters?:Id[]}
type Support=Record<Id,{prob:number,err?:number}>
type State=Omit<Roster,'parties'> & {
  parties:Party[], coalitions:Coalition[],elecStore:Record<Chamber,Support>,
  regionVoteStore:Record<Chamber,Record<string,Support>>,
  districtSvgTendency:Record<string,Record<string,Record<Id,number>>>,
  tendencyData:Record<Id,Record<string,number>>,presElectionCandidateOverrides:Record<Id,unknown>,
  candidateUnions:{partyIds:Id[]}[]
}
const seatKeyFor=(ch:Chamber):Seats=>ch==='house'?'seatsHouse':ch==='senate'?'seatsSenate':'seatsThird'
const inKeyFor=(ch:Chamber):Participation=>ch==='house'?'inHouse':ch==='senate'?'inSenate':'inThird'

// Allocate IDs deterministically, including repeated collisions after loading older mergers.
function freeId(factions:Faction[],base:Id,target:Id) {
  let id=base, i=0
  while (factions.some(x=>String(x.id)===String(id))) id=base+'_'+target+'_'+(++i)
  return id
}

export function mergePartiesInto(simState:State,target:Party,sources:Party[],keepAsFaction:boolean,isNewParty:boolean,stamp:number) {
    const srcIds = new Set(sources.map(p => p.id));
    const sourceKeys = new Set(sources.map(p=>String(p.id)));
    const mapId = (id:Id) => (srcIds.has(id) ? target.id : id);
    const dedupe = (arr:Id[]) => arr.filter((v, i) => arr.indexOf(v) === i);
    if(!target.factions) target.factions = [];

    // 연정: 대상 정당이 원래 속한 연정(새 정당이면 합쳐지는 정당이 처음 속한 연정)에만 남긴다
    const homeCoalition = simState.coalitions.find(c => !isNewParty && (c.members || []).includes(target.id))
        || simState.coalitions.find(c => (c.members || []).some(m => srcIds.has(m)));

    // 파벌·의원 이동 (정당별로 파벌 id가 겹치면 새 id로 바꾸고 의원 소속도 함께 바꿈)
    sources.forEach(src => {
        const factionRemap:Record<Id,Id> = Object.create(null);
        (src.factions || []).forEach(f => {
            let fid = f.id;
            if(target.factions!.some(x => x.id === fid)) { fid = freeId(target.factions!,f.id,target.id); factionRemap[f.id] = fid; }
            target.factions!.push({ ...f, id: fid });
        });
        let asFactionId:Id|null = null;
        if(keepAsFaction) {
            asFactionId = freeId(target.factions!,`f${stamp}_${src.id}`,target.id);
            const fac = { id: asFactionId, name: src.name, color: src.color, ideologyId: src.ideologyId,
                seatsHouse: 0, seatsSenate: 0, seatsThird: 0, leaderName: src.leaderName || '', leaderPhoto: src.leaderPhoto || '',
                logoPhoto: src.logoPhoto || '', usePartyColor: false };
            // 원래 파벌에 속하지 않았던 나머지 의석만 이 계파 몫
            chambers.forEach(ch => {
                const k = seatKeyFor(ch);
                const inFactions = (src.factions || []).reduce((a, f) => a + (f[k] || 0), 0);
                fac[k] = Math.max(0, (src[k] || 0) - inFactions);
            });
            target.factions!.push(fac);
        }
        const remapFaction = (fid?:Id|null) => (fid == null ? asFactionId : (factionRemap[fid] || fid));
        chambers.forEach(ch => {
            const lm = simState.listMembers[ch] || (simState.listMembers[ch] = {});
            const moved = (lm[src.id] || []).map(m => ({ ...m, factionId: remapFaction(m.factionId) }));
            lm[target.id] = [...(lm[target.id] || []), ...moved];
            delete lm[src.id];
            Object.values(simState.districtMembers[ch] || {}).forEach(m => {
                if(m && String(m.partyId) === String(src.id)) { m.partyId = target.id; m.factionId = remapFaction(m.factionId); }
            });
        });
    });

    // 의석 합산
    chambers.forEach(ch => {
        const k = seatKeyFor(ch), ik = inKeyFor(ch);
        target[k] = (target[k] || 0) + sources.reduce((a, p) => a + (p[k] || 0), 0);
        target[ik] = !!target[ik] || sources.some(p => p[ik]);
    });
    target.isRuling = !!target.isRuling || sources.some(p => p.isRuling);

    // 연정 구성원·대표당·각외협력 정리
    simState.coalitions.forEach(c => {
        let members = dedupe((c.members || []).map(mapId));
        if(c !== homeCoalition) members = members.filter(m => m !== target.id);
        c.members = members;
        if(c.leadPartyId != null) {
            c.leadPartyId = mapId(c.leadPartyId);
            if(!members.includes(c.leadPartyId)) c.leadPartyId = null;
        }
        c.externalSupporters = dedupe((c.externalSupporters || []).map(mapId)).filter(x => !members.includes(x));
    });

    // 지지율(전국·권역)·지역구 성향은 합산 (성향은 100 상한)
    chambers.forEach(ch => {
        const st = simState.elecStore[ch] || {};
        let prob = st[target.id]?.prob || 0, err = st[target.id]?.err || 0, had = !!st[target.id];
        sources.forEach(p => { if(st[p.id]) { prob += st[p.id].prob || 0; err = Math.max(err, st[p.id].err || 0); had = true; delete st[p.id]; } });
        if(had) st[target.id] = { ...(st[target.id] || {}), prob, err };
        Object.values(simState.regionVoteStore[ch] || {}).forEach(byParty => {
            let p2 = byParty[target.id]?.prob || 0, had2 = !!byParty[target.id];
            sources.forEach(p => { if(byParty[p.id]) { p2 += byParty[p.id].prob || 0; had2 = true; delete byParty[p.id]; } });
            if(had2) byParty[target.id] = { ...(byParty[target.id] || {}), prob: p2 };
        });
    });
    Object.values(simState.districtSvgTendency).forEach(byCh => Object.values(byCh || {}).forEach(byParty => {
        let v = byParty[target.id] || 0, had = target.id in byParty;
        sources.forEach(p => { if(p.id in byParty) { v += Number(byParty[p.id]) || 0; had = true; delete byParty[p.id]; } });
        if(had) byParty[target.id] = Math.min(100, v);
    }));
    const mergedTendency = { ...(simState.tendencyData[target.id] || {}) };
    let hadTendency = !!simState.tendencyData[target.id];
    sources.forEach(p => {
        Object.entries(simState.tendencyData[p.id] || {}).forEach(([key, v]) => { mergedTendency[key] = Math.min(100, (mergedTendency[key] || 0) + (Number(v) || 0)); hadTendency = true; });
        delete simState.tendencyData[p.id];
    });
    if(hadTendency) simState.tendencyData[target.id] = mergedTendency;

    // 내각·대통령 등 소속 정당과 좌석 연결
    for (const o of offices(simState)) {
        if(o.partyId!=null && srcIds.has(o.partyId)) o.partyId=target.id
        const link=o.linkedSeat
        if(link?.type==='list' && sourceKeys.has(String(link.partyId))) o.linkedSeat={...link,partyId:target.id}
    }
    sources.forEach(p => {
        if(simState.presElectionCandidateOverrides[p.id] && !simState.presElectionCandidateOverrides[target.id]) simState.presElectionCandidateOverrides[target.id] = simState.presElectionCandidateOverrides[p.id];
        delete simState.presElectionCandidateOverrides[p.id];
    });
    // 후보 단일화: 합쳐진 정당 자리를 새 정당이 이어받는다
    simState.candidateUnions.forEach(u => {
        if(!u.partyIds.some(id => srcIds.has(id))) return;
        u.partyIds = u.partyIds.filter(id => !srcIds.has(id) && id !== target.id);
        u.partyIds.push(target.id);
    });

    // 정당 목록에서 합쳐진 정당 제거, 새 정당은 첫 번째로 합쳐진 정당 자리에
    const firstIdx = simState.parties.findIndex(p => srcIds.has(p.id));
    for(let i = simState.parties.length - 1; i >= 0; i--) if(srcIds.has(simState.parties[i].id)) simState.parties.splice(i, 1);
    if(isNewParty) simState.parties.splice(firstIdx < 0 ? simState.parties.length : Math.min(firstIdx, simState.parties.length), 0, target);
}

// 한 정당의 일부 파벌만 떼어 target 정당의 파벌로 옮긴다 — 그 파벌 몫의 의석과 소속 의원(비례·지역구)도 함께.
// 원래 정당은 남으므로 지지율·성향·연정·내각 소속은 건드리지 않는다
export function moveFactionsToParty(simState:State,src:Party,factions:Faction[],target:Party) {
    if(!target.factions) target.factions = [];
    const ids = new Set(factions.map(f => f.id));
    const remap:Record<Id,Id> = Object.create(null);
    factions.forEach(f => {
        let fid = f.id;
        if(target.factions!.some(x => x.id === fid)) { fid = freeId(target.factions!,f.id,target.id); }
        remap[f.id] = fid;
        target.factions!.push({ ...f, id: fid, ideologyId: f.ideologyId || src.ideologyId });
    });
    chambers.forEach(ch => {
        const k = seatKeyFor(ch), ik = inKeyFor(ch);
        const moved = factions.reduce((a, f) => a + (f[k] || 0), 0);
        src[k] = Math.max(0, (src[k] || 0) - moved);
        target[k] = (target[k] || 0) + moved;
        if(moved > 0) target[ik] = true;
        const lm = simState.listMembers[ch] || (simState.listMembers[ch] = {});
        const stay:typeof lm[string] = [], go:typeof lm[string] = [];
        (lm[src.id] || []).forEach(m => (m.factionId!=null && ids.has(m.factionId) ? go : stay).push(m));
        if(lm[src.id]) lm[src.id] = stay;
        if(go.length) lm[target.id] = [...(lm[target.id] || []), ...go.map(m => ({ ...m, factionId: remap[m.factionId!] }))];
        Object.values(simState.districtMembers[ch] || {}).forEach(m => {
            if(m && String(m.partyId) === String(src.id) && m.factionId!=null && ids.has(m.factionId)) { m.partyId = target.id; m.factionId = remap[m.factionId!]; }
        });
    });
    for (const post of offices(simState)) {
        const link=post.linkedSeat
        if (link?.type!=='list' || String(link.partyId)!==String(src.id)) continue
        const moved=simState.listMembers[link.chamber]?.[target.id]?.some(m=>String(m.id)===String(link.memberId))
        if (moved) post.linkedSeat={...link,partyId:target.id}
    }
    src.factions = (src.factions || []).filter(f => !ids.has(f.id));
}
// 정당 복제 — 색상/로고/당수/파벌 구성 등 "정체성"은 그대로 복사하고, 의석 수·집권 여부·연정
// 소속처럼 그 정당 고유의 정치적 상태는 복제하지 않고 초기화(0/없음)해 사용자가 새로 지정하게 한다
export function duplicateParty(src:Party,id:Id,suffix:string) {
    const clone=structuredClone(src)
    clone.id=id
    clone.name=src.name+' '+suffix
    clone.seatsHouse=clone.seatsSenate=clone.seatsThird=0
    clone.isRuling=false
    clone.factions?.forEach((f,i)=>{
        f.id='f'+id+'_'+i
        f.seatsHouse=f.seatsSenate=f.seatsThird=0
    })
    return clone
}

export function dropPartyFromGovernment(p:Party,coalitions:Coalition[]) {
    const keep=(x:Id)=>String(x)!==String(p.id) && !String(x).startsWith(p.id+'__')
    p.isRuling=false
    for (const c of coalitions) {
        c.members=(c.members||[]).filter(keep)
        if (c.externalSupporters) c.externalSupporters=c.externalSupporters.filter(keep)
        if (c.leadPartyId!=null && !keep(c.leadPartyId)) c.leadPartyId=null
    }
}

export function changeStatus(p:Party,coalitions:Coalition[],status:string,label:string) {
    if (p.status==='dissolved') {
        p.name=p._nameBeforeDissolution ?? p.name
        p.abbr=p._abbrBeforeDissolution ?? p.abbr
        delete p._nameBeforeDissolution
        delete p._abbrBeforeDissolution
        delete p._collapsed
    }
    if (status==='dissolved') {
        p._nameBeforeDissolution=p.name
        p._abbrBeforeDissolution=p.abbr
        p.name=p.abbr=label
        for (const group of [p,...p.factions??[]])
            group.seatsHouse=group.seatsSenate=group.seatsThird=0
        delete p._collapsed
        dropPartyFromGovernment(p,coalitions)
    }
    p.status=status
}
