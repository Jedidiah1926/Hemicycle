// ===== 정당 탭: 무소속 (의원 개별 정보) =====
// 무소속 정당이 실제 렌더될 때 그 앞에 몇 석이 먼저 놓이는지 계산 (표기용 전역 의석 번호 오프셋)
function computeIndependentOffset(chamber) {
    const seatKey = seatKeyFor(chamber);
    const inKey = inKeyFor(chamber);
    let offset = 0;
    for(const p of simState.parties) {
        if(!p[inKey]) continue;
        if(p.ideologyId === IND_IDEOLOGY_ID) break;
        offset += p[seatKey] || 0;
    }
    return offset;
}

// 무소속 개별 정보는 지역구 연결 여부에 따라 의원 탭 또는 비례 탭 중 어디서 보이는지 갈리므로,
// 수정 후 다시 그릴 때는 그 개별 정보가 실제로 표시되는 탭만 다시 그림
function rerenderIndependentOwner(ind) {
    if(ind.districtKey) renderMembersList();
    else renderListMemberList();
}

function updateIndependent(id, key, val) {
    const ind = simState.independents.find(x=>x.id===id);
    if(!ind) return;
    gameSession.send({type:'member.change',ref:{type:'independent',memberId:id},field:key,value:val});
    if(key === 'name' || key === 'status' || key === 'ideologyId') rerenderIndependentOwner(ind); // 이념을 바꾸면 서브 이념 칸 목록도 다시
    simulate();
}

function uploadIndependentPhoto(input, id) {
    const file = input.files?.[0]; if(!file) return;
    const reader = new FileReader();
    reader.onload = e => {
        const ind = simState.independents.find(x=>x.id===id);
        if(ind){ gameSession.send({type:'member.change',ref:{type:'independent',memberId:id},field:'photo',value:e.target.result}); rerenderIndependentOwner(ind); renderCabinetDisplay(); }
    };
    reader.readAsDataURL(file);
}

function removeIndependentPhoto(id) {
    const ind = simState.independents.find(x=>x.id===id);
    if(ind){ gameSession.send({type:'member.change',ref:{type:'independent',memberId:id},field:'photo',value:''}); rerenderIndependentOwner(ind); renderCabinetDisplay(); }
}

// ===== 의원/비례 탭 공용: 검색창 + 필터(팝업) UI, 무소속 카드 =====
viewState.memberFilterState = {
    members: { query:'', partyIds:new Set(), ideologyIds:new Set() },
    list:    { query:'', partyIds:new Set(), ideologyIds:new Set() }
};
function memberFilterRerender(ns) { if(ns==='members') renderMembersList(); else renderListMemberList(); }
function onMemberSearchInput(ns, v) { viewState.memberFilterState[ns].query = v; memberFilterRerender(ns); }
function toggleMemberFilterParty(ns, partyId, checked) {
    const set = viewState.memberFilterState[ns].partyIds;
    if(checked) set.add(String(partyId)); else set.delete(String(partyId));
    memberFilterRerender(ns);
}
function toggleMemberFilterIdeology(ns, ideoId, checked) {
    const set = viewState.memberFilterState[ns].ideologyIds;
    if(checked) set.add(String(ideoId)); else set.delete(String(ideoId));
    memberFilterRerender(ns);
}
function clearMemberFilters(ns) {
    viewState.memberFilterState[ns].partyIds.clear();
    viewState.memberFilterState[ns].ideologyIds.clear();
    memberFilterRerender(ns);
}
function toggleMemberFilterPopup(ns) {
    ['members','list'].forEach(k => {
        if(k===ns) return;
        const p = document.getElementById(k+'FilterPopup');
        if(p) p.style.display = 'none';
    });
    const popup = document.getElementById(ns+'FilterPopup');
    if(!popup) return;
    popup.style.display = (popup.style.display === 'block') ? 'none' : 'block';
}
document.addEventListener('click', (e) => {
    ['members','list'].forEach(ns => {
        const popup = document.getElementById(ns+'FilterPopup');
        const btn = document.getElementById(ns+'FilterBtn');
        if(popup && popup.style.display==='block' && !popup.contains(e.target) && e.target!==btn) popup.style.display = 'none';
    });
});
// 필터 버튼 스타일(활성 개수 표시) 갱신
function updateMemberFilterBtn(ns) {
    const btn = document.getElementById(ns+'FilterBtn');
    if(!btn) return;
    const st = viewState.memberFilterState[ns];
    const n = st.partyIds.size + st.ideologyIds.size;
    btn.textContent = n>0 ? i18n('sim.indep.1', { v: n }) : i18n('sim.contentMembers.2');
    btn.style.background = n>0 ? '#1a1200' : '#000';
    btn.style.borderColor = n>0 ? 'var(--tno-gold)' : '#333';
    btn.style.color = n>0 ? 'var(--tno-gold)' : '#aaa';
}
// 필터 팝업 안의 정당/이념 체크박스 목록 갱신 (현재 의원실 기준)
function updateMemberFilterPopup(ns, ch) {
    const popup = document.getElementById(ns+'FilterPopup');
    if(!popup) return;
    const st = viewState.memberFilterState[ns];
    const chamberParties = livingParties([...st.partyIds]).filter(p=>p[inKeyFor(ch)]);
    const usedIdeologyIds = [...new Set(chamberParties.flatMap(p => [p.ideologyId, ...(p.factions||[]).map(f=>f.ideologyId)]).filter(Boolean))];
    const ideologies = simState.ideologies.filter(i => i.id !== IND_IDEOLOGY_ID).flatMap(i => {
        const subs = (i.subs || []).filter(sb => usedIdeologyIds.includes(sb.id));
        if(!usedIdeologyIds.includes(i.id) && !subs.length) return [];
        return [i, ...subs].map(item => ({ id: item.id, name: item.name, sub: item !== i,
            checked: st.ideologyIds.has(String(item.id)) }));
    });
    HemiGameUI.memberFilters(popup, {
        t: i18n, ideologies,
        parties: chamberParties.map(p => ({ id: p.id, name: p.name, color: p.color,
            checked: st.partyIds.has(String(p.id)) })),
        clear: () => clearMemberFilters(ns),
        toggle: (kind, id, checked) => (kind === 'parties' ? toggleMemberFilterParty : toggleMemberFilterIdeology)(ns, id, checked)
    });
    updateMemberFilterBtn(ns);
}
// 검색(이름 / #좌석번호) + 정당/이념 필터를 함께 적용
function applyMemberFilters(ns, entries, ch) {
    const st = viewState.memberFilterState[ns];
    const query = (st.query||'').trim();
    let filtered = entries;
    if(query.startsWith('#')) {
        const numQ = query.slice(1).trim();
        if(numQ) filtered = filtered.filter(e => e.seatNo != null && String(e.seatNo).includes(numQ));
    } else if(query) {
        const q = query.toLowerCase();
        filtered = filtered.filter(e => (e.name||'').toLowerCase().includes(q) || (e.personName||'').toLowerCase().includes(q));
    }
    if(st.partyIds.size>0) filtered = filtered.filter(e => st.partyIds.has(String(e.partyId)));
    // 부모 이념을 고르면 그 아래 서브 이념 의원도 함께 걸린다
    if(st.ideologyIds.size>0) filtered = filtered.filter(e => st.ideologyIds.has(String(e.effectiveIdeologyId)) || st.ideologyIds.has(String(ideologyParentId(e.effectiveIdeologyId))));
    return filtered;
}

// 무소속 개별 카드 본문(사진/이름/개별 이념/연정 소속) — 의원 탭(지역구 연결)과 비례 탭(비례) 공용
function queueIndependentCard(cards, node, ind, seat, link, district, vacant = false) {
    const key = 'ind__' + ind.id, parent = ideologyParentOf(ind.ideologyId);
    const coalitions = simState.coalitions.flatMap(c => [
        { id: 'm_' + c.id, name: c.name + ' ' + i18n('sim.indep.6') },
        { id: 'e_' + c.id, name: c.name + ' — ' + (c.externalSupportLabel || i18n('sim.auto.23')) }
    ]);
    let coalition = '';
    for (const c of simState.coalitions) {
        if (c.members.includes(key)) { coalition = 'm_' + c.id; break; }
        if (c.externalSupporters?.includes(key)) { coalition = 'e_' + c.id; break; }
    }
    queueMemberCard(cards, node, {color:'#999'}, {...ind, vacant}, getIndependentParty()?.id, seat, link, {
        district, parties: [],
        independent: {
            parent: parent ?? '', ideology: ind.ideologyId ?? '', status: ind.status || 'active',
            parents: simState.ideologies.filter(i => i.id !== IND_IDEOLOGY_ID || i.id === parent),
            subs: simState.ideologies.find(i => i.id === parent)?.subs || [],
            coalitions, coalition, join: value => updateIndCoalitionMembership(ind.id, value),
            choose: value => updateIndependent(ind.id, 'ideologyId', value)
        },
        change: (field, value) => updateIndependent(ind.id, field, value),
        upload: el => uploadIndependentPhoto(el, ind.id),
        remove: () => removeIndependentPhoto(ind.id),
        leader: () => designatePartyLeaderFromIndependent(ind.id)
    });
}

function updateIndCoalitionMembership(indId, value) {
    setPartyCoalition('ind__'+indId,value);
}

// ===== 의회 > 의원 탭: 지역구 당선 의원 개별 관리 =====
viewState.membersInnerTab = 'house';
function switchMembersInnerTab(ch) {
    viewState.membersInnerTab = ch;
    ['house','senate','third'].forEach(c => {
        document.getElementById('innerTabMembers'+c.charAt(0).toUpperCase()+c.slice(1))?.classList.toggle('active', c===ch);
    });
    renderMembersList();
}

// 특정 의원실의 지역구 당선자 목록을 좌석 번호(표시 순서 기준 1부터)와 함께 반환
function getDistrictMemberEntries(ch) {
    const keys = districtMemberKeys(ch);
    // 좌석 번호는 반원의 실제 좌석 (궐석이면 없음) — 좌석 정보 카드의 #번호와 같다
    return keys.map(key => ({ key, member: simState.districtMembers[ch][key], name: districtMemberLabel(ch, key), seatNo: memberSeatNo(ch, 'd:' + key) }));
}

// 의원 카드의 유효 이념(파벌 지정 시 파벌 이념 우선) id 반환
function memberEffectiveIdeologyId(member, party) {
    const faction = party?.factions?.find(f=>f.id===member.factionId);
    return faction?.ideologyId ?? party?.ideologyId ?? null;
}

function renderMembersList() {
    const container = document.getElementById('membersList');
    if(!container) return;
    if(!isSetupSubTabShown('Members')) return;
    clearMemberCards(container);

    const chambers = chamberList();
    ['house','senate','third'].forEach(c => {
        const btn = document.getElementById('innerTabMembers'+c.charAt(0).toUpperCase()+c.slice(1));
        if(btn) btn.style.display = chambers.includes(c) ? '' : 'none';
    });
    if(!chambers.includes(viewState.membersInnerTab)) viewState.membersInnerTab = chambers[0] || 'house';
    ['house','senate','third'].forEach(c => {
        document.getElementById('innerTabMembers'+c.charAt(0).toUpperCase()+c.slice(1))?.classList.toggle('active', c===viewState.membersInnerTab);
    });

    const ch = viewState.membersInnerTab;
    updateMemberFilterPopup('members', ch);
    const rawEntries = getDistrictMemberEntries(ch);

    if(rawEntries.length === 0) {
        HemiGameUI.surface(container, `<div style="text-align:center;color:#555;padding:20px;">${escapeHtmlText(i18n('sim.member.1'))}</div>`);
        return;
    }

    const entries = rawEntries.map(e => {
        const party = simState.parties.find(p=>p.id===e.member.partyId);
        const isInd = party?.ideologyId === IND_IDEOLOGY_ID;
        const ind = isInd ? simState.independents.find(x=>x.chamber===ch && x.districtKey===e.key) : null;
        return { ...e, partyId: e.member.partyId, personName: ind ? ind.name : e.member.name,
            effectiveIdeologyId: isInd ? (ind?.ideologyId ?? null) : memberEffectiveIdeologyId(e.member, party) };
    });

    const filtered = applyMemberFilters('members', entries, ch);
    if(filtered.length === 0) {
        HemiGameUI.surface(container, `<div style="text-align:center;color:#555;padding:20px;">${escapeHtmlText(i18n('sim.member.2'))}</div>`);
        return;
    }

    // 지역구 의원이 수백 명이어도 버벅이지 않게 앞쪽 카드만 그리고, 목록 끝에 가까워지면 이어서 그린다 (renderMemberCardsPaged)
    const buildCard = ({key, member, name, seatNo}, cards) => {
        const party = simState.parties.find(p=>p.id===member.partyId);
        const div = document.createElement('div');
        div.className = 'card-item';

        if(party?.ideologyId === IND_IDEOLOGY_ID) {
            const ind = member.vacant ? { ...member, id:'vacant', districtKey:key } : ensureDistrictIndependent(ch, key);
            queueIndependentCard(cards, div, ind, seatNo, {type:'district', chamber:ch, key},
                {key, name, toggle: () => member.vacant ? fillVacantSeat(ch, key) : vacateSeat(ch, key)}, !!member.vacant);
        } else {
            const link = { type:'district', chamber:ch, key };
            queueMemberCard(cards, div, party, member, member.partyId, seatNo, link, {
                district: { key, name, toggle: () => member.vacant ? fillVacantSeat(ch, key) : vacateSeat(ch, key) },
                parties: livingParties([member.partyId]).filter(p => p[inKeyFor(ch)]),
                change: (field, value) => updateDistrictMember(ch, key, field, value),
                transfer: id => updateDistrictMemberParty(ch, key, id),
                upload: el => uploadDistrictMemberPhoto(el, ch, key),
                remove: () => removeDistrictMemberPhoto(ch, key),
                leader: () => designatePartyLeaderFromDistrictSeat(ch, key)
            });
        }
        return div;
    };
    renderMemberCardsPaged('members', container, filtered, buildCard, ch);
}

function updateDistrictMember(ch, key, field, value) {
    const m = simState.districtMembers[ch][key];
    if(!m) return;
    gameSession.send({type:'member.change',ref:{type:'district',chamber:ch,key},field,value});
    if(field !== 'name') simulate();
    // 이름은 입력칸에 이미 보이므로 목록 전체를 다시 그리지 않는다 (의원이 많으면 글자 하나 고칠 때마다 멈칫했음)
    if(field === 'name') renderCabinetDisplay();
}

// 지역구 의원 정당 변경 (당적 변경/이적) — 기존 정당 의석 -1, 새 정당 의석 +1
function updateDistrictMemberParty(ch, key, newPartyId) {
    const m = simState.districtMembers[ch][key];
    if(!m || m.partyId === newPartyId) return;
    if(m.vacant || String(m.partyId) === String(newPartyId)) return;
    gameSession.send({type:'member.transfer',ref:{type:'district',chamber:ch,key},to:newPartyId});
    simulate(); refreshUI();
}

function uploadDistrictMemberPhoto(input, ch, key) {
    const file = input.files?.[0]; if(!file) return;
    const reader = new FileReader();
    reader.onload = e => {
        const m = simState.districtMembers[ch]?.[key];
        if(m) { gameSession.send({type:'member.change',ref:{type:'district',chamber:ch,key},field:'photo',value:e.target.result}); renderMembersList(); renderCabinetDisplay(); }
    };
    reader.readAsDataURL(file);
}
function removeDistrictMemberPhoto(ch, key) {
    const m = simState.districtMembers[ch]?.[key];
    if(m) { gameSession.send({type:'member.change',ref:{type:'district',chamber:ch,key},field:'photo',value:''}); renderMembersList(); renderCabinetDisplay(); }
}

// 궐석 처리: 의원이 사퇴/사망 등으로 빠짐 — 소속 정당 의석에서 -1 (보궐선거 전까지 공석)
function vacateSeat(ch, key) {
    const m = simState.districtMembers[ch][key];
    if(!m || m.vacant) return;
    showCustomConfirm(i18n('sim.member.8'), () => {
        if(simState.districtMembers[ch]?.[key] !== m || m.vacant) return;
        gameSession.send({type:'member.vacate',ref:{type:'district',chamber:ch,key}});
        simulate(); refreshUI();
    });
}

function fillVacantSeat(ch, key) {
    showCustomAlert(i18n('sim.member.9', { key: districtMemberLabel(ch, key) }));
}
