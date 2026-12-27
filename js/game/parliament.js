// ── 무소속 개별 의원 데이터 ──────────────
// districtKey가 있으면 지역구 당선(의원 탭에 표시), 없으면 비례 당선(비례 탭에 표시)
simState.independents = []; // { id, chamber, seatIndex, name, photo, ideologyId, districtKey }

function getIndependentParty() {
    let p = simState.parties.find(p => p.ideologyId === IND_IDEOLOGY_ID);
    if(!p) {
        // 무소속 이념 슬롯이 없으면 자동 생성 (구버전 파일 등 예외 대비)
        if(!simState.ideologies.find(i=>i.id===IND_IDEOLOGY_ID)) {
            simState.ideologies.push({ id: IND_IDEOLOGY_ID, name: "무소속" });
        }
        p = { id: 'ind_auto_'+Date.now(), name: "무소속", color: "#999999",
            seatsHouse: 0, seatsSenate: 0, seatsThird: 0, ideologyId: IND_IDEOLOGY_ID, // 공석은 공석으로 둔다
            isRuling: false, inHouse: true, inSenate: true, inThird: true,
            leaderName: "", leaderPhoto: "", logoPhoto: "", showLogoInStats: false, hideStatsPhoto: false,
            description: "", factions: [], abbr: "" };
        simState.parties.push(p);
    }
    return p;
}

// 무소속 정당의 의석 수 변화에 맞춰 independents 배열 자동 동기화
// (지역구로 당선된 무소속은 districtKey로 연결되어 있으며, 총 의석 감소로 정리할 때 비례(미연결) 인원부터 제거)
function syncIndependents() {
    const indParty = getIndependentParty();
    const valid = chamberList();
    if(!indParty) { simState.independents = []; return; }
    valid.forEach(ch => {
        const seatKey = seatKeyFor(ch);
        const total = indParty[seatKey] || 0;
        let list = simState.independents.filter(x=>x.chamber===ch).sort((a,b)=>a.seatIndex-b.seatIndex);
        if(list.length < total) {
            for(let i=list.length+1; i<=total; i++) {
                simState.independents.push({ id:'ind_'+ch+'_'+Date.now()+'_'+i, chamber:ch, seatIndex:i, name:'', photo:'', ideologyId:null, districtKey:null });
            }
        } else if(list.length > total) {
            const excess = list.length - total;
            const unlinkedFirst = [...list].sort((a,b) => (a.districtKey?1:0) - (b.districtKey?1:0));
            const removeIds = unlinkedFirst.slice(0, excess).map(x=>x.id);
            simState.independents = simState.independents.filter(x=>!removeIds.includes(x.id));
        }
        // 의석 번호 재정렬
        simState.independents.filter(x=>x.chamber===ch).sort((a,b)=>a.seatIndex-b.seatIndex).forEach((x,i)=>{ x.seatIndex = i+1; });
    });
    // 현재 존재하지 않는 의원실(단원제 전환 등)의 잔여 데이터 제거
    simState.independents = simState.independents.filter(x => valid.includes(x.chamber));
}

// 특정 의원실에서 특정 정당(비무소속)의 지역구 당선 인원 수
function districtCountForParty(ch, partyId) {
    const dm = simState.districtMembers[ch] || {};
    return Object.values(dm).filter(m => String(m.partyId) === String(partyId)).length;
}

// 의원실 지역구 지도에서 특정 칸(key)에 연결된 무소속 개별 정보를 찾거나 새로 만들어 연결
function ensureDistrictIndependent(ch, key) {
    let ind = simState.independents.find(x => x.chamber===ch && x.districtKey===key);
    if(ind) return ind;
    // 아직 연결되지 않은(비례) 무소속 인원이 있으면 그 인원을 이 지역구에 연결
    ind = simState.independents.find(x => x.chamber===ch && !x.districtKey);
    if(ind) { ind.districtKey = key; return ind; }
    // 여분이 없으면 새로 생성 (다음 syncIndependents 때 총원과 맞춰짐)
    const maxIdx = simState.independents.filter(x=>x.chamber===ch).reduce((m,x)=>Math.max(m,x.seatIndex||0), 0);
    ind = { id:'ind_'+ch+'_'+Date.now()+'_'+(maxIdx+1), chamber:ch, seatIndex:maxIdx+1, name:'', photo:'', ideologyId:null, districtKey:key };
    simState.independents.push(ind);
    return ind;
}

// 지역구 key에 연결된 무소속 개별 정보의 연결을 해제 (당적이 무소속이 아니게 될 때)
function unlinkDistrictIndependent(ch, key) {
    const ind = simState.independents.find(x => x.chamber===ch && x.districtKey===key);
    if(ind) ind.districtKey = null;
}

// districtMembers의 무소속 당선자와 independents[] 개별 정보 간 연결을 항상 최신 상태로 맞춤
// (당적 변경/선거 반영/보궐선거 등 지역구 데이터가 바뀌는 모든 경로 이후 refreshUI에서 공통 호출)
function syncDistrictIndependentLinks() {
    const indParty = getIndependentParty();
    if(!indParty) return;
    chamberList().forEach(ch => {
        const dm = simState.districtMembers[ch] || {};
        const districtIndKeys = new Set(
            Object.entries(dm).filter(([,m]) => String(m.partyId) === String(indParty.id)).map(([key]) => key)
        );
        // 더 이상 무소속이 아니게 된 지역구는 연결 해제 (이름은 개별 정보 쪽에 보존되어 있으므로 지역구 카드용으로 되돌려줌)
        simState.independents.filter(x => x.chamber===ch && x.districtKey && !districtIndKeys.has(x.districtKey))
            .forEach(x => {
                const m = dm[x.districtKey];
                if(m && !m.name && x.name) m.name = x.name;
                x.districtKey = null;
            });
        // 무소속으로 지정된 지역구 중 아직 연결 안 된 것은 개별 정보를 연결/생성 (이름은 지역구 쪽 값을 이어받음)
        // seatIndex는 지역구 표시 순서를 반영하는 큰 오프셋으로 맞춰, 비례(미연결) 무소속과 정렬 공간이 겹치지 않게 함
        const order = simState.districtOrder[ch] || [];
        districtIndKeys.forEach(key => {
            let ind = simState.independents.find(x=>x.chamber===ch && x.districtKey===key);
            if(!ind) {
                ind = ensureDistrictIndependent(ch, key);
                const m = dm[key];
                if(m && m.name && !ind.name) ind.name = m.name;
            }
            const orderIdx = order.indexOf(key);
            ind.seatIndex = 100000 + (orderIdx===-1 ? 0 : orderIdx);
        });
    });
}

// 비무소속 정당의 비례(지역구 외) 의석 개별 명단 자동 동기화
simState.listMembers = { house: {}, senate: {}, third: {} }; // listMembers[ch][partyId] = [{id,name,factionId,vacant}]
function syncListMembers() {
    const valid = chamberList();
    valid.forEach(ch => {
        if(!simState.listMembers[ch]) simState.listMembers[ch] = {};
        const seatKey = seatKeyFor(ch);
        simState.parties.forEach(p => {
            if(p.ideologyId === IND_IDEOLOGY_ID) return; // 무소속은 independents[]로 관리
            const total = p[seatKey] || 0;
            const distCount = districtCountForParty(ch, p.id);
            const listCount = Math.max(0, total - distCount);
            let arr = simState.listMembers[ch][p.id] || [];
            if(arr.length < listCount) {
                arr = [...arr];
                for(let i=arr.length; i<listCount; i++) {
                    arr.push({ id:'lm_'+ch+'_'+p.id+'_'+Date.now()+'_'+i, name:'', factionId:null, vacant:false, photo:'' });
                }
            } else if(arr.length > listCount) {
                arr = arr.slice(0, listCount);
            }
            simState.listMembers[ch][p.id] = arr;
        });
        // 삭제된 정당의 잔여 데이터 제거
        Object.keys(simState.listMembers[ch]).forEach(pid => {
            if(!simState.parties.find(p=>String(p.id)===String(pid))) delete simState.listMembers[ch][pid];
        });
    });
    Object.keys(simState.listMembers).forEach(ch => { if(!valid.includes(ch)) simState.listMembers[ch] = {}; });
}

// ── 의회 구성 헬퍼 (단원제/양원제/삼원제) ──────────
function getSystemType() { return document.querySelector('input[name="systemType"]:checked')?.value || 'bicameral'; }
function hasSenateChamber() { return getSystemType() !== 'unicameral'; }
function hasThirdChamber()  { return getSystemType() === 'tricameral'; }
function seatKeyFor(chamber) { return 'seats' + chamber.charAt(0).toUpperCase() + chamber.slice(1); }
function inKeyFor(chamber)   { return 'in'    + chamber.charAt(0).toUpperCase() + chamber.slice(1); }
function chamberList() {
    const list = ['house'];
    if(hasSenateChamber()) list.push('senate');
    if(hasThirdChamber())  list.push('third');
    return list;
}

simState.ideologies = [
    { id: 101, name: i18n('sim.auto.8') },
    { id: 102, name: i18n('sim.auto.9') },
    { id: 103, name: i18n('sim.auto.10') },
    { id: 104, name: i18n('sim.auto.11') },
    { id: 105, name: i18n('sim.auto.12') },
    { id: 106, name: i18n('sim.auto.13') },
    { id: 107, name: i18n('sim.auto.14') }
];

// ── 서브 이념 ── 이념마다 subs: [{id, name}]를 둘 수 있고, 정당·파벌·무소속 의원은 이념 또는 서브 이념을 고른다.
// 서브 이념은 부모 이념 자리에 붙어 정렬되고(부모 순서 → 서브 순서), 필터에서 부모를 고르면 서브도 함께 걸린다
function findIdeology(id) {
    if(id == null) return null;
    for(const ide of simState.ideologies) {
        if(ide.id === id) return ide;
        const sub = (ide.subs || []).find(s => s.id === id);
        if(sub) return { ...sub, parentId: ide.id, parentName: ide.name };
    }
    return null;
}
function ideologyName(id) { return findIdeology(id)?.name || ''; }
function ideologyParentId(id) { const f = findIdeology(id); return f ? (f.parentId ?? f.id) : null; }
// 자동 정렬용 순서 값 — 없는 이념은 맨 뒤
function ideologySortKey(id) {
    for(let i = 0; i < simState.ideologies.length; i++) {
        if(simState.ideologies[i].id === id) return i * 1000;
        const si = (simState.ideologies[i].subs || []).findIndex(s => s.id === id);
        if(si >= 0) return i * 1000 + si + 1;
    }
    return 1e9;
}
// <select>용 이념 목록 — 서브 이념은 부모 아래에 들여 써서 보여 준다
// 이념 고르기를 두 칸으로: [이념] [서브 이념] — 서브 이념을 고르면 그걸로, 비워 두면("서브 이념 없음") 이념 그대로
// setExpr(값 식) → onchange에 넣을 호출 문자열 (예: v => `updateParty(0,'ideologyId',${v})`)
function ideologyParentOf(id) {
    if(id == null) return null;
    if(simState.ideologies.some(i => i.id === id)) return id;
    const par = simState.ideologies.find(i => (i.subs || []).some(sb => sb.id === id));
    return par ? par.id : id;
}
function ideologyPairHtml(currentId, setExpr, { excludeInd = true, allowNone = false, attrs = '', selStyle = '' } = {}) {
    const parentId = ideologyParentOf(currentId);
    const subs = simState.ideologies.find(i => i.id === parentId)?.subs || [];
    const tops = simState.ideologies.filter(ide => !excludeInd || ide.id !== IND_IDEOLOGY_ID || ide.id === parentId);
    const sel1 = `<select ${attrs} title="${escapeHtmlText(i18n('sim.main.26'))}" style="flex:1;min-width:0;${selStyle}" onchange="${setExpr(allowNone ? 'this.value?parseInt(this.value):null' : 'parseInt(this.value)')}">`
        + (allowNone ? `<option value="" ${parentId == null ? 'selected' : ''}>${escapeHtmlText(i18n('sim.auto.15'))}</option>` : '')
        + tops.map(i => `<option value="${i.id}" ${parentId === i.id ? 'selected' : ''}>${escapeHtmlText(i.name)}</option>`).join('') + '</select>';
    const sel2 = `<select ${attrs} title="${escapeHtmlText(i18n('sim.auto.16'))}" style="flex:1;min-width:0;${selStyle}" ${subs.length ? '' : 'disabled'} onchange="${setExpr('parseInt(this.value)')}">`
        + `<option value="${parentId ?? ''}" ${currentId === parentId ? 'selected' : ''}>${subs.length ? i18n('sim.auto.17') : i18n('sim.auto.17')}</option>`
        + subs.map(sb => `<option value="${sb.id}" ${currentId === sb.id ? 'selected' : ''}>${escapeHtmlText(sb.name)}</option>`).join('') + '</select>';
    return `<div class="ideo-pair" style="display:flex;gap:5px;">${sel1}${sel2}</div>`;
}
function ideologyOptionsHtml(selectedId, { excludeInd = true } = {}) {
    return simState.ideologies.filter(ide => !excludeInd || ide.id !== IND_IDEOLOGY_ID).map(ide =>
        `<option value="${ide.id}" ${selectedId===ide.id?'selected':''}>${ide.name}</option>` +
        (ide.subs || []).map(sub => `<option value="${sub.id}" ${selectedId===sub.id?'selected':''}>\u00a0\u00a0└ ${sub.name}</option>`).join('')
    ).join('');
}

simState.parties = [
    { id: 1, name: i18n('sim.auto.18'), color: "#2E2E2E", seatsHouse: 140, seatsSenate: 60, seatsThird: 0, ideologyId: 101, isRuling: true,  inHouse: true, inSenate: true, inThird: false, leaderName: "", leaderPhoto: "", logoPhoto: "", showLogoInStats: false, hideStatsPhoto: false, description: "", factions: [] },
    { id: 2, name: i18n('sim.auto.19'),   color: "#5D6D7E", seatsHouse: 50,  seatsSenate: 20, seatsThird: 0, ideologyId: 102, isRuling: false, inHouse: true, inSenate: true, inThird: false, leaderName: "", leaderPhoto: "", logoPhoto: "", showLogoInStats: false, hideStatsPhoto: false, description: "", factions: [] },
    { id: 3, name: i18n('sim.auto.20'),     color: "#3498DB", seatsHouse: 60,  seatsSenate: 10, seatsThird: 0, ideologyId: 105, isRuling: false, inHouse: true, inSenate: true, inThird: false, leaderName: "", leaderPhoto: "", logoPhoto: "", showLogoInStats: false, hideStatsPhoto: false, description: "", factions: [] },
    { id: 4, name: i18n('sim.auto.21'),     color: "#E74C3C", seatsHouse: 40,  seatsSenate: 5, seatsThird: 0,  ideologyId: 106, isRuling: false, inHouse: true, inSenate: true, inThird: false, leaderName: "", leaderPhoto: "", logoPhoto: "", showLogoInStats: false, hideStatsPhoto: false, description: "", factions: [] }
];

simState.coalitions = [
    { id: 'c1', name: i18n('sim.auto.22'), color: "#2E2E2E", members: [1], isRuling: true , leadPartyId: null, externalSupporters: [], externalSupportLabel: i18n('sim.auto.23') },
];

// 원외정당 접기/펼치기 상태 (실제 정당 목록은 parties에서 의석 0인 것을 그때그때 걸러냄)
viewState.extraPartiesCollapsed = true;

viewState.currentTab = 'house';
