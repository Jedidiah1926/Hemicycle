function presElectionEligible() {
    const ch = simState.presElectionChamberBasis;
    return simState.parties.filter(p => p[inKeyFor(ch)] && p.status !== 'banned' && p.status !== 'dissolved');
}
// 후보 단일화로 후보를 내지 않는 정당은 빼고, 단일화 후보는 참여 정당 중 기준 원 지지율이 가장 높은 정당의 후보
function presElectionCandidates() {
    const eligible = presElectionEligible();
    const store = simState.elecStore[simState.presElectionChamberBasis] || {};
    const probs = Object.fromEntries(eligible.map(p => [p.id, store[p.id]?.prob || 0]));
    const { withdrawn } = applyCandidateUnions(probs, 'pres');
    return eligible.filter(p => !withdrawn.has(String(p.id)));
}
// 단일화 후보가 받는 지지율 — 같은 단일화에 든 (후보 자격 있는) 정당의 지지율 합
function presUnionProb(party, store) {
    const u = candidateUnionOf(party.id, 'pres');
    if(!u) return store[party.id]?.prob || 0;
    const eligibleIds = new Set(presElectionEligible().map(p => String(p.id)));
    const own = store[party.id]?.prob || 0;
    const others = candidateUnionMembers(u).filter(p => eligibleIds.has(String(p.id)) && String(p.id) !== String(party.id)).reduce((sum, p) => sum + (store[p.id]?.prob || 0), 0);
    return own + others * unionTransfer(u);
}
// 결과 표시용 — 단일화 후보면 "(A당 · B당 단일화)"처럼 참여 정당을 함께 보여 준다
function presUnionPartyLabel(party) {
    const u = party ? candidateUnionOf(party.id, 'pres') : null;
    return u ? i18n('sim.union.29', { u: candidateUnionLabel(u) }) : (party?.name || '');
}

// 각 정당의 실제 후보 — 기본은 당수, 후보 설정에서 의원 연결/직접 입력으로 재지정 가능
simState.presElectionCandidateOverrides = {}; // partyId -> { name, photo, linkedSeat }
function resolveElectionCandidate(party) {
    const ov = simState.presElectionCandidateOverrides[party.id];
    if(ov) {
        if(ov.linkedSeat) {
            const r = resolveLinkedSeat(ov.linkedSeat);
            if(r) return { name: r.name, photo: r.photo };
            ov.linkedSeat = null;
        }
        if(ov.name || ov.photo) return { name: ov.name || '', photo: ov.photo || '' };
    }
    return { name: party.leaderName || '', photo: party.leaderPhoto || '' };
}

function renderElectionCandidatesConfig() {
    const container = document.getElementById('electionCandidatesConfig');
    if(!container) return;
    const candidates = presElectionCandidates();
    if(candidates.length === 0) { container.innerHTML = `<div style="color:#555;font-size:0.78rem;">${escapeHtmlText(i18n('sim.union.30'))}</div>`; return; }
    container.innerHTML = candidates.map(p => {
        const ov = simState.presElectionCandidateOverrides[p.id] || {};
        const resolved = ov.linkedSeat ? resolveLinkedSeat(ov.linkedSeat) : null;
        const usingDefault = !resolved && !ov.name && !ov.photo;
        const effPhoto = resolved ? resolved.photo : (ov.photo || (usingDefault ? p.leaderPhoto : '') || '');
        const inputVal = resolved ? resolved.name : (ov.name || '');
        const isInd = p.ideologyId === IND_IDEOLOGY_ID;
        const leaderLabel = isInd ? i18n('sim.union.31') : i18n('sim.contentParty.2');
        return `
                    <div style="display:flex;gap:10px;align-items:stretch;border-left:3px solid ${p.color};padding:8px;margin-bottom:8px;background:#0a0c10;">
                        <div class="leader-photo-box dyn-photo" data-ratio="0.8" style="width:44px;height:55px;flex-shrink:0;">
                            ${effPhoto?`<img src="${effPhoto}" alt="">`:'<div class="photo-ph">👤</div>'}
                            <input type="file" accept="image/*" ${resolved?'disabled':''} onchange="uploadElectionCandidatePhoto(this,'${p.id}')">
                        </div>
                        <div style="flex:1;display:flex;flex-direction:column;gap:4px;min-width:0;">
                            <div style="color:#aaa;font-size:0.82rem;">${p.name}</div>
                            <input type="text" value="${inputVal}" placeholder="${p.leaderName ? p.leaderName+' ('+leaderLabel+')' : i18n('sim.union.32', { label: leaderLabel })}" ${resolved?'disabled':''}
                                style="width:100%;box-sizing:border-box;background:#000;border:1px solid #2a2a2a;color:#e0e0e0;font-family:inherit;font-size:0.85rem;padding:4px 6px;"
                                onchange="updateElectionCandidateOverride('${p.id}','name',this.value)">
                            <select ${memberPickerLazyAttr(p.id)} onchange="linkElectionCandidateToMember('${p.id}',this.value)"
                                style="width:100%;box-sizing:border-box;background:#000;border:1px solid #333;color:#888;font-family:inherit;font-size:0.75rem;padding:3px;">
                                ${memberPickerLazyHtml(p.id)}
                            </select>
                            <div style="display:flex;gap:6px;">
                                ${resolved?`<button onclick="unlinkElectionCandidate('${p.id}')" style="background:transparent;border:1px solid #333;color:#888;font-family:inherit;font-size:0.7rem;padding:2px 6px;cursor:pointer;">${escapeHtmlText(i18n('sim.contentPresident.4'))}</button>`:''}
                                ${(!usingDefault)?`<button onclick="resetElectionCandidateToLeader('${p.id}')" style="background:transparent;border:1px solid #333;color:#666;font-family:inherit;font-size:0.7rem;padding:2px 6px;cursor:pointer;">${escapeHtmlText(i18n('sim.union.33', { label: leaderLabel }))}</button>`:''}
                            </div>
                        </div>
                    </div>
                `;
    }).join('');
    fitDynPhotos(container);
}

function updateElectionCandidateOverride(partyId, key, val) {
    if(!simState.presElectionCandidateOverrides[partyId]) simState.presElectionCandidateOverrides[partyId] = {};
    simState.presElectionCandidateOverrides[partyId][key] = val;
    renderElectionCandidatesConfig();
}
function uploadElectionCandidatePhoto(input, partyId) {
    const file = input.files?.[0]; if(!file) return;
    const reader = new FileReader();
    reader.onload = e => updateElectionCandidateOverride(partyId, 'photo', e.target.result);
    reader.readAsDataURL(file);
}
function linkElectionCandidateToMember(partyId, val) {
    const parsed = parseMemberPickerValue(val);
    if(!parsed) return;
    if(!simState.presElectionCandidateOverrides[partyId]) simState.presElectionCandidateOverrides[partyId] = {};
    simState.presElectionCandidateOverrides[partyId].linkedSeat = parsed;
    renderElectionCandidatesConfig();
}
function unlinkElectionCandidate(partyId) {
    if(simState.presElectionCandidateOverrides[partyId]) simState.presElectionCandidateOverrides[partyId].linkedSeat = null;
    renderElectionCandidatesConfig();
}
function resetElectionCandidateToLeader(partyId) {
    delete simState.presElectionCandidateOverrides[partyId];
    renderElectionCandidatesConfig();
}

// 단순 다수/결선투표: 기준 원의 지지율(elecStore) + 노이즈로 득표율 산출
function presElectionPopularVote(candidates, chamberBasis) {
    const store = simState.elecStore[chamberBasis] || {};
    const weighted = candidates.map(p => {
        const st = store[p.id] || { prob:0, err:0 };
        const w = Math.max(0, presUnionProb(p, store) + (Math.random()*2-1)*(st.err||0));
        return { partyId: p.id, w };
    });
    const total = weighted.reduce((s,c) => s+c.w, 0);
    if(total <= 0) {
        const even = 100 / (weighted.length || 1);
        return weighted.map(c => ({ partyId: c.partyId, pct: even }));
    }
    return weighted.map(c => ({ partyId: c.partyId, pct: (c.w/total)*100 }));
}

// 선거인단제: 기준 원의 지역구 결과(elecSimulateDistricts)를 선거인단으로 집계
function presElectionElectoralVote(candidates, chamberBasis) {
    const candidateIds = new Set(candidates.map(p=>p.id));
    const results = elecSimulateDistricts(chamberBasis); // [{key, partyId}]
    const electorCounts = {};
    let totalElectors = 0;
    // 단일화에 든 정당이 가져간 선거인단은 그 단일화의 후보에게
    const unionCandidate = pid => {
        const u = candidateUnionOf(pid, 'pres');
        return u ? (candidates.find(c => u.partyIds.some(id => String(id) === String(c.id)))?.id ?? pid) : pid;
    };
    results.forEach(r => {
        const pid = unionCandidate(r.partyId);
        if(!candidateIds.has(pid)) return; // 후보 자격 없는 정당(무소속/활동금지)이 가져간 지역구는 집계 제외
        electorCounts[pid] = (electorCounts[pid]||0) + 1;
        totalElectors++;
    });
    return candidates.map(p => ({ partyId: p.id, electors: electorCounts[p.id]||0, pct: totalElectors>0 ? (electorCounts[p.id]||0)/totalElectors*100 : 0 }));
}

// 대선/총리선거 공용 — mode/chamberBasis/candidates를 받아 라운드별 결과와 당선자를 계산
function computeElectionRounds(mode, chamberBasis, candidates) {
    let round1, round2 = null, winnerPartyId;
    if(mode === 'electoral') {
        round1 = presElectionElectoralVote(candidates, chamberBasis);
        round1.sort((a,b) => b.electors - a.electors);
        winnerPartyId = round1[0]?.partyId ?? null;
    } else {
        round1 = presElectionPopularVote(candidates, chamberBasis);
        round1.sort((a,b) => b.pct - a.pct);
        winnerPartyId = round1[0]?.partyId ?? null;
        if(mode === 'runoff' && round1[0] && round1[0].pct < 50 && round1.length > 1) {
            const top2Ids = [round1[0].partyId, round1[1].partyId];
            const top2Candidates = candidates.filter(p => top2Ids.includes(p.id));
            // 2차 투표: 1차 득표를 기준 삼아 노이즈를 더해 재정규화 (단순화된 결선 모델)
            const weighted = top2Candidates.map(p => {
                const base = round1.find(r => r.partyId === p.id)?.pct || 0;
                return { partyId: p.id, w: Math.max(0, base + (Math.random()*20-10)) };
            });
            const total = weighted.reduce((s,c)=>s+c.w,0) || 1;
            round2 = weighted.map(c => ({ partyId: c.partyId, pct: (c.w/total)*100 })).sort((a,b)=>b.pct-a.pct);
            winnerPartyId = round2[0]?.partyId ?? winnerPartyId;
        }
    }
    return { round1, round2, winnerPartyId };
}

function runPresidentialElection() {
    const candidates = presElectionCandidates();
    if(candidates.length === 0) {
        showCustomAlert(i18n('sim.union.34'));
        return;
    }
    const { round1, round2, winnerPartyId } = computeElectionRounds(simState.presElectionMode, simState.presElectionChamberBasis, candidates);
    simState.presElectionLastResult = {
        mode: simState.presElectionMode, chamber: simState.presElectionChamberBasis, round1, round2, winnerPartyId,
        title: document.getElementById('presElecTitle')?.value || '',
        year: document.getElementById('presElecYear')?.value || nationYearAuto(),
        gameDate: formatNationDate(),
    };
    renderPresElecResultPanel();
}

function runPmElection() {
    const candidates = presElectionCandidates();
    if(candidates.length === 0) {
        showCustomAlert(i18n('sim.union.34'));
        return;
    }
    const { round1, round2, winnerPartyId } = computeElectionRounds(simState.presElectionMode, simState.presElectionChamberBasis, candidates);
    simState.pmElectionLastResult = {
        mode: simState.presElectionMode, chamber: simState.presElectionChamberBasis, round1, round2, winnerPartyId,
        title: document.getElementById('pmElecTitle')?.value || '',
        year: document.getElementById('pmElecYear')?.value || nationYearAuto(),
        gameDate: formatNationDate(),
    };
    renderPmElecResultPanel();
}

// 대선/총리선거 공용 결과 패널 렌더러
function renderElectionResultPanel(result, panelId, applyFnName, officeLabel, runFnName) {
    const panel = document.getElementById(panelId);
    if(!panel) return;
    if(!result) { panel.style.display = 'none'; return; }
    panel.style.display = '';
    const isElectoral = result.mode === 'electoral';
    const rowHtml = (c, isWinner) => {
        const party = simState.parties.find(p => p.id === c.partyId);
        const candidate = party ? resolveElectionCandidate(party) : null;
        const valLabel = isElectoral ? i18n('sim.union.35', { electors: c.electors, v: c.pct.toFixed(1) }) : `${c.pct.toFixed(1)}%`;
        return `
                    <div style="display:flex;align-items:center;gap:8px;padding:6px 8px;background:${isWinner?'color-mix(in srgb, var(--tno-neon) 10%, transparent)':'#0a0c10'};border:1px solid ${isWinner?'var(--tno-neon)':'#222'};margin-bottom:4px;">
                        <span style="width:9px;height:9px;border-radius:50%;flex-shrink:0;background:${party?.color||'#666'};"></span>
                        <span style="flex:1;color:${isWinner?'var(--tno-neon)':'#ccc'};font-size:0.88rem;">${candidate?.name || party?.name || i18n('sim.union.36')} <span style="color:#666;font-size:0.78rem;">(${escapeHtmlText(presUnionPartyLabel(party))})</span></span>
                        <span style="color:${isWinner?'var(--tno-neon)':'#888'};font-size:0.85rem;">${valLabel}</span>
                        ${isWinner?`<span style="color:var(--tno-neon);font-size:0.8rem;">${escapeHtmlText(i18n('sim.union.37'))}</span>`:''}
                    </div>
                `;
    };
    let html = `<div style="color:#666;font-size:0.78rem;margin-bottom:6px;">${result.round2 ? i18n('sim.union.38') : i18n('sim.union.39')}</div>`;
    html += result.round1.map(c => rowHtml(c, !result.round2 && c.partyId === result.winnerPartyId)).join('');
    if(result.round2) {
        html += `<div style="color:#666;font-size:0.78rem;margin:10px 0 6px;">${escapeHtmlText(i18n('sim.union.40'))}</div>`;
        html += result.round2.map(c => rowHtml(c, c.partyId === result.winnerPartyId)).join('');
    }
    const winnerParty = simState.parties.find(p => p.id === result.winnerPartyId);
    const winnerCandidate = winnerParty ? resolveElectionCandidate(winnerParty) : null;
    html += `
                <button onclick="${applyFnName}()" style="width:100%;margin-top:10px;background:var(--tno-neon);color:#000;border:none;padding:10px;font-family:inherit;font-size:0.95rem;cursor:pointer;letter-spacing:1px;">✔ ${escapeHtmlText(i18n('sim.union.42', { name: winnerCandidate?.name || winnerParty?.name || i18n('sim.union.41'), office: officeLabel }))}</button>
                <button onclick="${runFnName}()" style="width:100%;margin-top:6px;background:transparent;border:1px solid var(--tno-neon);color:var(--tno-neon);padding:9px;font-family:inherit;font-size:0.9rem;cursor:pointer;">${escapeHtmlText(i18n('sim.contentElecGeneral.23'))}</button>
            `;
    panel.innerHTML = html;
}

function renderPresElecResultPanel() { renderElectionResultPanel(simState.presElectionLastResult, 'presElecResultPanel', 'applyPresidentialWinner', effRoleLabel('president'), 'runPresidentialElection'); }
function renderPmElecResultPanel() { renderElectionResultPanel(simState.pmElectionLastResult, 'pmElecResultPanel', 'applyPmElectionWinner', effRoleLabel('pm'), 'runPmElection'); }

function applyPresidentialWinner() {
    const r = simState.presElectionLastResult;
    if(!r || !r.winnerPartyId) return;
    const party = simState.parties.find(p => p.id === r.winnerPartyId);
    if(!party) return;
    const candidate = resolveElectionCandidate(party);
    simState.president.linkedSeat = null;
    simState.president.partyId = party.id;
    simState.president.name = candidate.name || '';
    simState.president.photo = candidate.photo || '';
    renderPresidentSection();
    renderCabinetDisplay();
    simState.presElectionRecords.push({
        id: 'pe_'+Date.now(), office: 'president',
        title: r.title, year: r.year, gameDate: r.gameDate || '', mode: r.mode, chamber: r.chamber,
        winnerPartyId: r.winnerPartyId, winnerName: simState.president.name,
        date: new Date().toISOString(),
    });
    elecRenderRecords();
    showCustomAlert(i18n('sim.union.44', { name: simState.president.name || party.name, president: effRoleLabel('president') }));
}

function applyPmElectionWinner() {
    const r = simState.pmElectionLastResult;
    if(!r || !r.winnerPartyId) return;
    const party = simState.parties.find(p => p.id === r.winnerPartyId);
    if(!party) return;
    const candidate = resolveElectionCandidate(party);
    simState.pm.linkedSeat = null;
    simState.pm.partyId = party.id;
    simState.pm.name = candidate.name || '';
    simState.pm.photo = candidate.photo || '';
    renderPmSection();
    renderCabinetDisplay();
    simState.presElectionRecords.push({
        id: 'pe_'+Date.now(), office: 'pm',
        title: r.title, year: r.year, gameDate: r.gameDate || '', mode: r.mode, chamber: r.chamber,
        winnerPartyId: r.winnerPartyId, winnerName: simState.pm.name,
        date: new Date().toISOString(),
    });
    elecRenderRecords();
    showCustomAlert(i18n('sim.union.45', { name: simState.pm.name || party.name, pm: effRoleLabel('pm') }));
}

// ── 탭 전환 ────────────────────────────
function switchDispTab(tab) {
    document.querySelectorAll('.disp-tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.disp-panel').forEach(p => p.classList.remove('active'));
    const btn   = document.getElementById('dispTab' + tab.charAt(0).toUpperCase() + tab.slice(1));
    const panel = document.getElementById('dispPanel' + tab.charAt(0).toUpperCase() + tab.slice(1));
    if(btn)   btn.classList.add('active');
    if(panel) panel.classList.add('active');
    requestAnimationFrame(() => {
        if(tab === 'house')  { simulate(); if(document.getElementById('houseViewDistrictWrap')?.style.display !== 'none') drawChamberDistrict('house'); }
        if(tab === 'senate') { simulate(); if(document.getElementById('senateViewDistrictWrap')?.style.display !== 'none') drawChamberDistrict('senate'); }
        if(tab === 'third')  { simulate(); if(document.getElementById('thirdViewDistrictWrap')?.style.display !== 'none') drawChamberDistrict('third'); }
        if(tab === 'cabinet') { renderCabinetDisplay(); }
    });
}

// 브라우저 탭처럼 × 눌러서 탭 닫기 — 닫은 탭이 활성 탭이었으면 남은 탭 중 가장 오른쪽으로 이동
function closeDispTab(tab) {
    const btn = document.getElementById('dispTab' + tab.charAt(0).toUpperCase() + tab.slice(1));
    if(!btn) return;
    const wasActive = btn.classList.contains('active');
    btn.style.display = 'none';
    if(wasActive) {
        const visible = Array.from(document.querySelectorAll('.disp-tab-btn'))
            .filter(b => b.style.display !== 'none');
        if(visible.length > 0) {
            const last = visible[visible.length - 1];
            const targetTab = last.dataset.tab;
            if(targetTab) switchDispTab(targetTab);
        }
    }
}
