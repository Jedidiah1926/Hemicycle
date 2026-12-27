// ===== 원외정당 (의석 없는 정당) =====
// 정당>정보에서 특정 의원실에 배정(inHouse/inSenate/inThird)되어 있으면서
// 그 의원실 의석 수만 0인 정당 — 의원실별 통계 패널에 개별적으로 표시된다.
// 예전에는 이런 정당이 해당 의원실 지도에 안 잡혀서 우측 정보 패널에서 그냥 사라졌는데,
// 이제 그 자리에 "원외정당" 접기/펼치기 섹션으로 모아서 보여준다.
function toggleExtraPartiesCollapse() { viewState.extraPartiesCollapsed = !viewState.extraPartiesCollapsed; simulate(); }
function partyTotalSeats(p) {
    return (p.inHouse?p.seatsHouse||0:0) + (p.inSenate?p.seatsSenate||0:0) + (p.inThird?p.seatsThird||0:0);
}
function extraParliamentaryPartyList(chamber) {
    const inKey = inKeyFor(chamber);
    const seatKey = seatKeyFor(chamber);
    return livingParties().filter(p => p.ideologyId !== IND_IDEOLOGY_ID && p[inKey] && (p[seatKey]||0) === 0);
}

function renderExtraPartiesSection(chamber) {
    const list = extraParliamentaryPartyList(chamber);
    let h = `<div onclick="toggleExtraPartiesCollapse()" style="display:flex;align-items:center;gap:8px;margin:10px 0 6px;cursor:pointer;user-select:none;">
                <div style="flex:1;height:1px;background:#333;"></div>
                <span style="color:#666;font-size:0.78rem;letter-spacing:2px;white-space:nowrap;">${viewState.extraPartiesCollapsed?'▶':'▼'} ${escapeHtmlText(i18n('sim.extraParl.1'))}${list.length})</span>
                <div style="flex:1;height:1px;background:#333;"></div>
            </div>`;
    if(viewState.extraPartiesCollapsed || list.length === 0) return h;
    list.forEach(p => {
        const isLogo = p.showLogoInStats ?? false;
        const photo  = p.hideStatsPhoto ? '' : (isLogo ? (p.logoPhoto||p.leaderPhoto||'') : (p.leaderPhoto||p.logoPhoto||''));
        const ideoName = ideologyName(p.ideologyId) || '';
        h += `<div class="stat-block" style="border-left-color:${p.color};">
                    <div class="dyn-row" style="display:flex;gap:8px;align-items:stretch;">
                        ${p.hideStatsPhoto ? '' : `<div class="leader-photo-box dyn-photo" data-ratio="${(isLogo || (photo && photo === p.logoPhoto))?'1':'0.75'}" style="flex-shrink:0;background:#0a0c10;border:1px solid #222;overflow:hidden;">
                            ${photo?`<img src="${photo}" alt="" ${photo === p.logoPhoto ? `data-logo="1" style="${logoImgStyle(p)}"` : 'style="width:100%;height:100%;object-fit:cover;display:block;"'}>`:''}
                        </div>`}
                        <div class="dyn-ref" style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;">
                            <div style="display:flex;justify-content:space-between;align-items:baseline;gap:6px;flex-wrap:wrap;">
                                <span style="font-size:1.1rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;">${p.name}${p.abbr?` (${p.abbr})`:''}</span>
                                <span style="flex-shrink:0;font-size:0.9rem;">${partyStatusBadge(p)}</span>
                            </div>
                            <div style="color:#888;font-size:0.82rem;">${ideoName}</div>
                            <div style="color:#888;font-size:0.82rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${p.leaderName||'　'}</div>
                        </div>
                    </div>
                </div>`;
    });
    return h;
}

// 정당 해산/활동금지 표기 뱃지 — 활동중인 정당은 표기하지 않음
function partyStatusBadge(p) {
    if(p.status === 'dissolved') return `<span class="party-status-badge status-dissolved">${escapeHtmlText(i18n('sim.export.3'))}</span>`;
    if(p.status === 'banned') return `<span class="party-status-badge status-banned">${escapeHtmlText(i18n('sim.vote.32'))}</span>`;
    return '';
}

// 해산되지 않은 정당 — 고르는 목록 · 입력 목록은 이것으로 만든다.
// keepIds에 든 정당은 해산됐어도 남긴다 (이미 골라 둔 값이 목록에서 사라져 엉뚱한 값으로 보이지 않게)
function livingParties(keepIds) {
    const keep = new Set((keepIds || []).filter(x => x != null && x !== '').map(String));
    return simState.parties.filter(p => p.status !== 'dissolved' || keep.has(String(p.id)));
}
// 해산하면 이름이 "*해산됨*"으로 바뀌므로, 정당을 구별해야 하는 곳에서는 원래 이름을 쓴다
function partyOriginalName(p) { return (p.status === 'dissolved' && p._nameBeforeDissolution) || p.name; }
// 해산된 정당은 연정 · 각외협력 · 집권에서 빠진다 (파벌 단위로 들어가 있던 것도)
function dropPartyFromGovernment(p) {
    const mine = x => String(x) === String(p.id) || String(x).startsWith(p.id + '__');
    p.isRuling = false;
    simState.coalitions.forEach(c => {
        c.members = (c.members || []).filter(x => !mine(x));
        if(Array.isArray(c.externalSupporters)) c.externalSupporters = c.externalSupporters.filter(x => !mine(x));
        if(c.leadPartyId != null && mine(c.leadPartyId)) c.leadPartyId = null;
    });
}

// 정당 상태 전환 — 해산되면 이름·약칭을 저장해두고 "*해산됨*"으로 고정, 의석을 모두 비움.
// 해산에서 벗어나면(활동중/활동금지) 저장해둔 원래 이름·약칭을 복원.
function updatePartyStatus(i, newStatus) {
    const p = simState.parties[i];
    if(!p) return;
    const oldStatus = p.status || 'active';
    if(oldStatus === newStatus) return;

    if(oldStatus === 'dissolved') {
        p.name = p._nameBeforeDissolution ?? p.name;
        p.abbr = p._abbrBeforeDissolution ?? p.abbr;
        delete p._nameBeforeDissolution;
        delete p._abbrBeforeDissolution;
        delete p._collapsed;
    }
    if(newStatus === 'dissolved') {
        p._nameBeforeDissolution = p.name;
        p._abbrBeforeDissolution = p.abbr;
        p.name = i18n('sim.extraParl.2');
        p.abbr = i18n('sim.extraParl.2');
        p.seatsHouse = 0; p.seatsSenate = 0; p.seatsThird = 0;
        (p.factions||[]).forEach(f => { f.seatsHouse = 0; f.seatsSenate = 0; f.seatsThird = 0; });
        delete p._collapsed;
        dropPartyFromGovernment(p);
    }
    p.status = newStatus;
    simulate(); refreshUI(); elecUpdateAllBars();
}
function togglePartyParticipation(i,f,v) { simState.parties[i][f]=v; simulate(); refreshUI(); }
function updatePartyColorText(e,i) { if(isValidHex(e.value)){ simState.parties[i].color=e.value.toUpperCase(); e.nextElementSibling.value=simState.parties[i].color; simulate(); refreshUI(); }}
function updatePartyColorPicker(e,i) { simState.parties[i].color=e.value.toUpperCase(); e.previousElementSibling.value=simState.parties[i].color; simulate(); }

function addCoalition() { simState.coalitions.push({id:'c'+Date.now(), name:i18n('sim.extraParl.3'), color:"#ffffff", members:[], isRuling:false, leadPartyId: null, externalSupporters: [], externalSupportLabel: i18n('sim.auto.23') }); refreshUI(); }
function removeCoalition(id) { simState.coalitions=simState.coalitions.filter(c=>c.id!==id); simulate(); refreshUI(); }
function updateCoalition(id,k,v) { const c=simState.coalitions.find(x=>x.id===id); if(c){c[k]=v; simulate();} }
function updateCoalitionColorText(e,id) { if(isValidHex(e.value)) { const c=simState.coalitions.find(x=>x.id===id); if(c){ c.color=e.value.toUpperCase(); e.nextElementSibling.value=c.color; simulate(); }}}
function updateCoalitionColorPicker(e,id) { const c=simState.coalitions.find(x=>x.id===id); if(c){ c.color=e.value.toUpperCase(); e.previousElementSibling.value=c.color; simulate(); }}
// 프리셋처럼 정당 자체에도 집권 표시(isRuling)가 붙어 있으면, 집권 연정에서 빼거나 각외협력으로 바꿔도 계속 여당으로 보였다
function clearPartyRuling(pid) { const p = simState.parties.find(x=>String(x.id)===String(pid)); if(p) p.isRuling = false; }
function toggleCoalitionMember(cid,pid,chk) {
    if(chk) { simState.coalitions.forEach(c=>c.members=c.members.filter(x=>x!==pid)); simState.coalitions.find(c=>c.id===cid).members.push(pid); }
    else { const c=simState.coalitions.find(x=>x.id===cid); c.members=c.members.filter(x=>x!==pid); if(c.isRuling) clearPartyRuling(pid); }
    simulate(); refreshUI();
}
// 각외협력(신임과 보완) — 연정에 정식 참여하지 않으면서 신임/예산 등에서만 정부를 지지하는 정당
function toggleCoalitionExternalSupport(cid,pid,chk) {
    const c = simState.coalitions.find(x=>x.id===cid); if(!c) return;
    if(!c.externalSupporters) c.externalSupporters = [];
    if(chk) { if(!c.externalSupporters.includes(pid)) c.externalSupporters.push(pid); clearPartyRuling(pid); }
    else c.externalSupporters = c.externalSupporters.filter(x=>x!==pid);
    simulate(); refreshUI();
}
// 정당 파일의 연정 칸 — '' 없음 · 'solo' 단독 집권 · 'm:연정 id' 참여 · 'e:연정 id' 각외협력. 한 정당은 한 곳에만 (파벌 단위 참여는 그대로)
function setPartyCoalition(pid, value) {
    const p = simState.parties.find(x => String(x.id) === String(pid)); if(!p) return;
    const [kind, cid] = [String(value).slice(0, 1), String(value).slice(2)];
    const c = value ? simState.coalitions.find(x => String(x.id) === cid) : null;
    p.isRuling = false;
    simState.coalitions.forEach(x => {
        x.members = x.members.filter(m => m !== p.id);
        x.externalSupporters = (x.externalSupporters || []).filter(m => m !== p.id);
        if(x.leadPartyId === p.id && !(c === x && kind === 'm')) x.leadPartyId = null;
    });
    if(c) (kind === 'e' ? c.externalSupporters : c.members).push(p.id);
    if(value === 'solo') { setRuling('party', p.id); return; }
    simulate(); refreshUI();
}
function setRuling(t,id) {
    simState.parties.forEach(p=>p.isRuling=false); simState.coalitions.forEach(c=>c.isRuling=false);
    if(t==='party') simState.parties.find(p=>p.id===id).isRuling=true;
    else simState.coalitions.find(c=>c.id===id).isRuling=true;
    simulate(); refreshUI();
}

function setNoRuling() {
    simState.parties.forEach(p=>p.isRuling=false);
    simState.coalitions.forEach(c=>c.isRuling=false);
    simulate(); refreshUI();
}
