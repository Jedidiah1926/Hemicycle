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
    popup.innerHTML = `
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                    <span style="color:#888;font-size:0.78rem;letter-spacing:1px;">${escapeHtmlText(i18n('sim.mainContentSetup.2'))}</span>
                    <span onclick="clearMemberFilters('${ns}')" style="color:#666;font-size:0.72rem;cursor:pointer;text-decoration:underline;">${escapeHtmlText(i18n('sim.contentTable.2'))}</span>
                </div>
                <div style="display:flex;flex-direction:column;gap:4px;max-height:140px;overflow-y:auto;scrollbar-gutter:stable;margin-bottom:10px;">
                    ${chamberParties.map(p => `
                        <label style="display:flex;align-items:center;gap:6px;font-size:0.83rem;color:#ccc;cursor:pointer;">
                            <input type="checkbox" ${st.partyIds.has(String(p.id))?'checked':''} onchange="toggleMemberFilterParty('${ns}','${p.id}',this.checked)">
                            <span style="width:8px;height:8px;background:${p.color};border-radius:50%;flex-shrink:0;"></span>
                            ${p.name}
                        </label>
                    `).join('') || `<div style="color:#444;font-size:0.78rem;">${escapeHtmlText(i18n('sim.indep.2'))}</div>`}
                </div>
                <div style="color:#888;font-size:0.78rem;letter-spacing:1px;margin-bottom:6px;">${escapeHtmlText(i18n('sim.main.26'))}</div>
                <div style="display:flex;flex-direction:column;gap:4px;max-height:140px;overflow-y:auto;scrollbar-gutter:stable;">
                    ${simState.ideologies.filter(i=>i.id!==IND_IDEOLOGY_ID).flatMap(i => {
                const subs = (i.subs || []).filter(sb => usedIdeologyIds.includes(sb.id));
                if(!usedIdeologyIds.includes(i.id) && !subs.length) return [];
                return [{ i, sub:false }, ...subs.map(sb => ({ i: sb, sub:true }))];
            }).map(({ i, sub }) => `
                        <label style="display:flex;align-items:center;gap:6px;font-size:0.83rem;color:#ccc;cursor:pointer;${sub?'padding-left:16px;':''}">
                            <input type="checkbox" ${st.ideologyIds.has(String(i.id))?'checked':''} onchange="toggleMemberFilterIdeology('${ns}','${i.id}',this.checked)">
                            ${sub?'└ ':''}${i.name}
                        </label>
                    `).join('') || `<div style="color:#444;font-size:0.78rem;">${escapeHtmlText(i18n('sim.indep.3'))}</div>`}
                </div>
            `;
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
function buildIndependentCardBody(ind, opts = {}) {
    const indKey = 'ind__' + ind.id;
    let currentValue = '';
    for(const coal of simState.coalitions) {
        if(coal.members.includes(indKey)) { currentValue = 'm_'+coal.id; break; }
        if(coal.externalSupporters?.includes(indKey)) { currentValue = 'e_'+coal.id; break; }
    }
    const dis = opts.disabled ? 'disabled' : '';
    const coalitionField = simState.coalitions.length === 0
        ? `<div style="color:#444;font-size:0.78rem;padding:5px 0;">${escapeHtmlText(i18n('sim.indep.4'))}</div>`
        : `<select ${dis} onchange="updateIndCoalitionMembership('${ind.id}',this.value)"
                    style="width:100%;background:#000;border:1px solid #333;color:var(--tno-gold);font-family:inherit;font-size:0.85rem;padding:5px;">
                    <option value="" ${currentValue===''?'selected':''}>${escapeHtmlText(i18n('sim.indep.5'))}</option>
                    ${simState.coalitions.map(coal => `
                        <option value="m_${coal.id}" ${currentValue==='m_'+coal.id?'selected':''}>${coal.name} ${escapeHtmlText(i18n('sim.indep.6'))}</option>
                        <option value="e_${coal.id}" ${currentValue==='e_'+coal.id?'selected':''}>${coal.name} — ${coal.externalSupportLabel||escapeHtmlText(i18n('sim.auto.23'))}</option>
                    `).join('')}
                </select>`;
    const statusBadge = ind.status === 'banned' ? `<span class="party-status-badge status-banned">${escapeHtmlText(i18n('sim.vote.32'))}</span>` : '';
    return `
                <div class="leader-photo-box dyn-photo" data-ratio="0.8" style="width:52px;height:65px;flex-shrink:0;${opts.disabled?'opacity:0.5;':''}">
                    ${ind.photo?`<img src="${ind.photo}" alt="">`:'<div class="photo-ph">👤</div>'}
                    <input type="file" accept="image/*" ${dis} onchange="uploadIndependentPhoto(this,'${ind.id}')">
                </div>
                <div class="dyn-ref" style="flex:1;display:flex;flex-direction:column;gap:6px;min-width:0;">
                    ${opts.topLabelHtml || ''}
                    <div style="display:flex;align-items:center;gap:6px;">
                        <span style="color:#999;font-size:0.85rem;flex-shrink:0;" title="${escapeHtmlText(i18n('sim.indep.7'))}">#${opts.seatNo}</span>
                        <input type="text" value="${ind.name||''}" placeholder="${escapeHtmlText(i18n('sim.indep.8'))}" ${dis}
                            style="flex:1;background:#000;border:1px solid #2a2a2a;color:#e0e0e0;font-family:inherit;font-size:0.95rem;padding:5px 8px;min-width:0;"
                            onchange="updateIndependent('${ind.id}','name',this.value)">
                        ${statusBadge}
                    </div>
                    ${ideologyPairHtml(ind.ideologyId, v => `updateIndependent('${ind.id}','ideologyId',${v})`, { allowNone: true, attrs: dis, selStyle: 'background:#000;border:1px solid #2a2a2a;color:#aaa;font-family:inherit;font-size:0.85rem;padding:4px;' })}
                    <select ${dis} onchange="updateIndependent('${ind.id}','status',this.value)"
                        style="width:100%;background:#000;border:1px solid #2a2a2a;color:#aaa;font-family:inherit;font-size:0.85rem;padding:4px;">
                        <option value="active" ${(!ind.status||ind.status==='active')?'selected':''}>${escapeHtmlText(i18n('sim.fraud.34'))}</option>
                        <option value="banned" ${ind.status==='banned'?'selected':''}>${escapeHtmlText(i18n('sim.vote.32'))}</option>
                    </select>
                    ${(ind.photo && !opts.disabled)?`<button onclick="removeIndependentPhoto('${ind.id}')" style="background:transparent;border:1px solid #333;color:#555;font-family:inherit;font-size:0.75rem;padding:2px 8px;cursor:pointer;text-align:left;">${escapeHtmlText(i18n('sim.contentPresident.6'))}</button>`:''}
                    ${(!opts.disabled && !isPartyLeaderMatch(getIndependentParty()?.id, ind.name, ind.photo))?`<button onclick="designatePartyLeaderFromIndependent('${ind.id}')" style="background:transparent;border:1px solid #443300;color:#c9a227;font-family:inherit;font-size:0.75rem;padding:2px 8px;cursor:pointer;text-align:left;">${escapeHtmlText(i18n('sim.indep.9'))}</button>`:''}
                    ${coalitionField}
                    ${opts.extraHtml || ''}
                </div>
            `;
}

function updateIndCoalitionMembership(indId, value) {
    const indKey = 'ind__' + indId;
    // 모든 연정에서 우선 제거
    simState.coalitions.forEach(coal => {
        coal.members = coal.members.filter(m => m !== indKey);
        if(coal.externalSupporters) coal.externalSupporters = coal.externalSupporters.filter(m => m !== indKey);
    });
    if(value) {
        const [type, coalId] = [value.slice(0,1), value.slice(2)];
        const coal = simState.coalitions.find(c => c.id === coalId);
        if(coal) {
            if(type === 'm') coal.members.push(indKey);
            else { if(!coal.externalSupporters) coal.externalSupporters = []; coal.externalSupporters.push(indKey); }
        }
    }
    simulate(); refreshUI();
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
    memberPagerStop(container);
    container.innerHTML = '';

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
        container.innerHTML = `<div style="text-align:center;color:#555;padding:20px;">${escapeHtmlText(i18n('sim.member.1'))}</div>`;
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
        container.innerHTML = `<div style="text-align:center;color:#555;padding:20px;">${escapeHtmlText(i18n('sim.member.2'))}</div>`;
        return;
    }

    // 지역구 의원이 수백 명이어도 버벅이지 않게 앞쪽 카드만 그리고, 목록 끝에 가까워지면 이어서 그린다 (renderMemberCardsPaged)
    const buildCard = ({key, member, name, seatNo}) => {
        const party = simState.parties.find(p=>p.id===member.partyId);
        const div = document.createElement('div');
        div.className = 'card-item';

        if(party?.ideologyId === IND_IDEOLOGY_ID) {
            const ind = member.vacant ? { ...member, id:'vacant', districtKey:key } : ensureDistrictIndependent(ch, key);
            div.style.cssText = `display:flex;gap:10px;align-items:stretch;border-left-color:${member.vacant?'#663333':'#999'};margin-bottom:8px;`;
            const vacantHtml = `
                        <div style="display:flex;gap:6px;margin-top:2px;">
                            ${member.vacant
                        ? `<button onclick="fillVacantSeat('${ch}','${key}')" style="flex:1;background:transparent;border:1px solid #00cc66;color:#00cc66;font-family:inherit;font-size:0.8rem;padding:5px;cursor:pointer;">${escapeHtmlText(i18n('sim.member.3'))}</button>`
                        : `<button onclick="vacateSeat('${ch}','${key}')" style="flex:1;background:transparent;border:1px solid #663333;color:#cc6666;font-family:inherit;font-size:0.8rem;padding:5px;cursor:pointer;">${escapeHtmlText(i18n('sim.member.4'))}</button>`
                    }
                        </div>`;
            const topLabelHtml = `<div style="color:#888;font-size:0.78rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${key}">${name}${member.vacant?` <span style="color:#cc3333;">${escapeHtmlText(i18n('sim.member.5'))}</span>`:''}</div>`;
            div.innerHTML = buildIndependentCardBody(ind, { seatNo, topLabelHtml, disabled: member.vacant, extraHtml: memberCabinetHtml({ type:'district', chamber: ch, key }) + vacantHtml });
        } else {
            div.className = 'card-item dyn-row';
            div.style.cssText = `display:flex;gap:10px;align-items:stretch;border-left-color:${member.vacant?'#663333':(party?.color||'#666')};margin-bottom:8px;${member.vacant?'opacity:0.6;':''}`;
            div.innerHTML = `
                        <div class="leader-photo-box dyn-photo" data-ratio="0.8" style="width:52px;height:65px;flex-shrink:0;${member.vacant?'opacity:0.5;':''}">
                            ${member.photo?`<img src="${member.photo}" alt="">`:'<div class="photo-ph">👤</div>'}
                            <input type="file" accept="image/*" ${member.vacant?'disabled':''} onchange="uploadDistrictMemberPhoto(this,'${ch}','${key}')">
                        </div>
                        <div class="dyn-ref" style="flex:1;display:flex;flex-direction:column;gap:6px;min-width:0;">
                            <div style="display:flex;align-items:center;gap:8px;">
                                <span style="color:#555;font-size:0.75rem;flex-shrink:0;" title="${escapeHtmlText(i18n('sim.member.6'))}">#${seatNo ?? '—'}</span>
                                <span style="width:9px;height:9px;background:${party?.color||'#666'};border-radius:50%;flex-shrink:0;"></span>
                                <span style="color:#ccc;font-size:0.9rem;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${key}">${name}</span>
                                ${member.vacant?`<span style="color:#cc3333;font-size:0.75rem;">${escapeHtmlText(i18n('sim.member.5'))}</span>`:''}
                            </div>
                            <input type="text" value="${member.name||''}" placeholder="${escapeHtmlText(i18n('sim.indep.8'))}" ${member.vacant?'disabled':''}
                                style="width:100%;box-sizing:border-box;background:#000;border:1px solid #2a2a2a;color:#e0e0e0;font-family:inherit;font-size:0.9rem;padding:5px 8px;"
                                onchange="updateDistrictMember('${ch}','${key}','name',this.value)">
                            <select ${member.vacant?'disabled':''} onchange="updateDistrictMemberParty('${ch}','${key}',this.value)"
                                style="width:100%;background:#000;border:1px solid #333;color:var(--tno-gold);font-family:inherit;font-size:0.85rem;padding:4px;">
                                ${livingParties([member.partyId]).filter(p=>p[inKeyFor(ch)]).map(p=>`<option value="${p.id}" ${String(member.partyId)===String(p.id)?'selected':''}>${p.name}</option>`).join('')}
                            </select>
                            ${(party?.factions||[]).length>0?`
                            <select ${member.vacant?'disabled':''} onchange="updateDistrictMember('${ch}','${key}','factionId',this.value||null)"
                                style="width:100%;background:#000;border:1px solid #333;color:#aaa;font-family:inherit;font-size:0.85rem;padding:4px;">
                                <option value="">${escapeHtmlText(i18n('sim.member.7'))}</option>
                                ${party.factions.map(f=>`<option value="${f.id}" ${member.factionId===f.id?'selected':''}>${f.name}</option>`).join('')}
                            </select>`:''}
                            ${(member.photo && !member.vacant)?`<button onclick="removeDistrictMemberPhoto('${ch}','${key}')" style="background:transparent;border:1px solid #333;color:#555;font-family:inherit;font-size:0.75rem;padding:2px 8px;cursor:pointer;text-align:left;">${escapeHtmlText(i18n('sim.contentPresident.6'))}</button>`:''}
                            ${(!member.vacant && !isPartyLeaderMatch(member.partyId, member.name, member.photo))?`<button onclick="designatePartyLeaderFromDistrictSeat('${ch}','${key}')" style="background:transparent;border:1px solid #443300;color:#c9a227;font-family:inherit;font-size:0.75rem;padding:2px 8px;cursor:pointer;text-align:left;">${escapeHtmlText(i18n('sim.indep.9'))}</button>`:''}
                            ${memberCabinetHtml({ type:'district', chamber: ch, key })}
                            <div style="display:flex;gap:6px;">
                                ${member.vacant
                            ? `<button onclick="fillVacantSeat('${ch}','${key}')" style="flex:1;background:transparent;border:1px solid #00cc66;color:#00cc66;font-family:inherit;font-size:0.8rem;padding:5px;cursor:pointer;">${escapeHtmlText(i18n('sim.member.3'))}</button>`
                            : `<button onclick="vacateSeat('${ch}','${key}')" style="flex:1;background:transparent;border:1px solid #663333;color:#cc6666;font-family:inherit;font-size:0.8rem;padding:5px;cursor:pointer;">${escapeHtmlText(i18n('sim.member.4'))}</button>`}
                            </div>
                        </div>
                    `;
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
