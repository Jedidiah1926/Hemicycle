// 거부권(veto) 주체 — 정부 형태에 따라 기본값을 다르게 두되, 내각>설정에서 직접 재지정 가능
// 'none' | 'president' | 'pm'
simState.vetoHolder = 'none';

function setGovType(type) {
    if(!['presidential','semi','parliamentary','monarchy','collective'].includes(type)) return;
    simState.govType = type;
    document.getElementById('govTypePresidentialBtn')?.classList.toggle('active', type==='presidential');
    document.getElementById('govTypeSemiBtn')?.classList.toggle('active', type==='semi');
    document.getElementById('govTypeParliamentaryBtn')?.classList.toggle('active', type==='parliamentary');
    document.getElementById('govTypeMonarchyBtn')?.classList.toggle('active', type==='monarchy');
    document.getElementById('govTypeCollectiveBtn')?.classList.toggle('active', type==='collective');
    updatePmRoleLabels();
    updatePresidentRoleLabels();
    updateHolderButtonLabels();
    applyGovTypeHolderRestrictions();
    applyGovTypeTabVisibility();
    updateSplitDissolutionUI();
    renderPmSection();
    renderDeputyPmsList();
    renderChairSection();
    renderCabinetMembersList();
    renderCabinetDisplay();
    renderCabinetRoleLabelInputs();
}

// 집단지도체제에서는 대통령/총리 탭이 사라지고 모두 내각 탭(의장+장관)으로 이관된다
function applyGovTypeTabVisibility() {
    const isCollective = simState.govType === 'collective';
    const presTabBtn = document.getElementById('subTabPresident');
    if(presTabBtn) presTabBtn.style.display = isCollective ? 'none' : '';
    const pmTabBtn = document.getElementById('subTabPm');
    if(pmTabBtn) pmTabBtn.style.display = isCollective ? 'none' : '';
    const chairSection = document.getElementById('chairSection');
    if(chairSection) chairSection.style.display = isCollective ? '' : 'none';
    // 대통령/총리 탭이 사라졌는데 그 탭을 보고 있었다면 내각 탭으로 이동
    if(isCollective && (viewState.currentSubTab.cabinet === 'president' || viewState.currentSubTab.cabinet === 'pm')) {
        switchSubTab('cabinet', 'cabinetmembers');
    }
    const addBtn = document.getElementById('addCabinetMemberBtn');
    if(addBtn) addBtn.textContent = i18n('sim.core.10', { cabinetMember: effRoleLabel('cabinetMember') });
}

// 정부 형태에 따라 거부권/비상 권한 주체로 고를 수 있는 대상을 제한한다 —
// 대통령제: 없음/대통령만, 의원내각제: 없음/총리만, 이원집정부제: 셋 다 가능, 집단지도체제: 없음/내각만
function applyGovTypeHolderRestrictions() {
    const isCollective = simState.govType === 'collective';
    // 입헌군주제의 국왕은 의원내각제의 대통령과 마찬가지로 실권(거부권·비상 권한)이 없음
    const showPresident = !isCollective && simState.govType !== 'parliamentary' && simState.govType !== 'monarchy';
    const showPm = !isCollective && simState.govType !== 'presidential';
    const showCabinet = isCollective;

    const vpBtn = document.getElementById('vetoHolderPresidentBtn');
    const vmBtn = document.getElementById('vetoHolderPmBtn');
    const vcBtn = document.getElementById('vetoHolderCabinetBtn');
    if(vpBtn) vpBtn.style.display = showPresident ? '' : 'none';
    if(vmBtn) vmBtn.style.display = showPm ? '' : 'none';
    if(vcBtn) vcBtn.style.display = showCabinet ? '' : 'none';
    if(!showPresident && simState.vetoHolder === 'president') setVetoHolder('none');
    if(!showPm && simState.vetoHolder === 'pm') setVetoHolder('none');
    if(!showCabinet && simState.vetoHolder === 'cabinet') setVetoHolder('none');

    Object.keys(EMERGENCY_POWERS).forEach(key => {
        const suf = key.charAt(0).toUpperCase() + key.slice(1);
        const presBtn = document.getElementById('emergencyHolderPresident'+suf);
        const pmBtn = document.getElementById('emergencyHolderPm'+suf);
        const cabBtn = document.getElementById('emergencyHolderCabinet'+suf);
        if(presBtn) presBtn.style.display = showPresident ? '' : 'none';
        if(pmBtn) pmBtn.style.display = showPm ? '' : 'none';
        if(cabBtn) cabBtn.style.display = showCabinet ? '' : 'none';
        if(!showPresident && simState.emergencyPowers[key].holder === 'president') { simState.emergencyPowers[key].active = false; setEmergencyHolder(key, 'none'); }
        if(!showPm && simState.emergencyPowers[key].holder === 'pm') { simState.emergencyPowers[key].active = false; setEmergencyHolder(key, 'none'); }
        if(!showCabinet && simState.emergencyPowers[key].holder === 'cabinet') { simState.emergencyPowers[key].active = false; setEmergencyHolder(key, 'none'); }
    });
}

function updatePmRoleLabels() {
    const label = effRoleLabel('pm');
    const tabBtn = document.getElementById('subTabPm');
    if(tabBtn) tabBtn.textContent = label;
    const sectionLabel = document.getElementById('pmSectionLabel');
    if(sectionLabel) sectionLabel.textContent = label;
    const nameInput = document.getElementById('pmNameInput');
    if(nameInput) nameInput.placeholder = i18n('sim.core.11', { label });
    const img = document.getElementById('pmPhotoImg');
    if(img) img.alt = label;
}

function updatePresidentRoleLabels() {
    const label = effRoleLabel('president');
    const tabBtn = document.getElementById('subTabPresident');
    if(tabBtn) tabBtn.textContent = label;
    const sectionLabel = document.getElementById('presidentSectionLabel');
    if(sectionLabel) sectionLabel.textContent = label;
    const nameInput = document.getElementById('presidentNameInput');
    if(nameInput) nameInput.placeholder = i18n('sim.core.11', { label });
    const img = document.getElementById('presidentPhotoImg');
    if(img) img.alt = label;
}

// 거부권/비상 권한 주체 선택 버튼(대통령/총리)과 해산권 분할 문구는 정적 HTML 텍스트라
// 정부 형태·직책 이름 커스텀에 맞춰 실시간으로 갱신해줘야 함
function updateHolderButtonLabels() {
    const presLabel = effRoleLabel('president');
    const pmLabel = effRoleLabel('pm');
    const vp = document.getElementById('vetoHolderPresidentBtn'); if(vp) vp.textContent = presLabel;
    const vm = document.getElementById('vetoHolderPmBtn'); if(vm) vm.textContent = pmLabel;
    Object.keys(EMERGENCY_POWERS).forEach(key => {
        const suf = key.charAt(0).toUpperCase() + key.slice(1);
        const p = document.getElementById('emergencyHolderPresident'+suf); if(p) p.textContent = presLabel;
        const m = document.getElementById('emergencyHolderPm'+suf); if(m) m.textContent = pmLabel;
    });
    const sp = document.getElementById('splitDissolutionPresLabel'); if(sp) sp.textContent = presLabel;
    const sm = document.getElementById('splitDissolutionPmLabel'); if(sm) sm.textContent = pmLabel;
}

function renderPresidentSection() {
    if(simState.president.linkedSeat && !resolveLinkedSeat(simState.president.linkedSeat)) simState.president.linkedSeat = null;
    const resolved = simState.president.linkedSeat ? resolveLinkedSeat(simState.president.linkedSeat) : null;
    const effName = resolved ? resolved.name : simState.president.name;
    const effPhoto = resolved ? resolved.photo : simState.president.photo;
    const effPartyId = resolved ? resolved.partyId : simState.president.partyId;

    const nameInput = document.getElementById('presidentNameInput');
    if(nameInput) {
        nameInput.disabled = false; // 의원과 연결돼 있어도 고칠 수 있음 — 고치면 의원에게도 반영 (syncPostToSeat)
        if(nameInput.value !== (effName||'')) nameInput.value = effName || '';
    }
    const img = document.getElementById('presidentPhotoImg');
    const ph  = document.getElementById('presidentPhotoPh');
    const removeBtn = document.getElementById('presidentPhotoRemoveBtn');
    if(img && ph) {
        if(effPhoto) { img.src = effPhoto; img.style.display = ''; ph.style.display = 'none'; }
        else { img.style.display = 'none'; ph.style.display = ''; }
    }
    if(removeBtn) removeBtn.style.display = effPhoto ? '' : 'none';
    const photoInput = document.querySelector('#presidentPhotoBox input[type=file]');
    if(photoInput) photoInput.disabled = false;
    const partySelect = document.getElementById('presidentPartySelect');
    if(partySelect) { partySelect.innerHTML = partySelectOptionsHtml(effPartyId); partySelect.disabled = !!resolved; }
    const dot = document.getElementById('presidentPartyDot');
    if(dot) dot.style.background = partyDotColor(effPartyId);
    const picker = document.getElementById('presidentMemberPicker');
    if(picker) { setLazyMemberPicker(picker); picker.value = ''; picker.style.display = resolved ? 'none' : ''; }
    const badge = document.getElementById('presidentLinkedBadge');
    if(badge) badge.style.display = resolved ? 'flex' : 'none';
}

function updatePresidentField(key, val) {
    simState.president[key] = val;
    syncPostToSeat(simState.president, key);
    if(key === 'partyId') renderPresidentSection();
    renderCabinetDisplay();
}

function linkPresidentToMember(val) {
    const parsed = parseMemberPickerValue(val);
    if(!parsed) return;
    simState.president.linkedSeat = parsed;
    renderPresidentSection();
    renderCabinetDisplay();
}

function unlinkPresident() {
    simState.president.linkedSeat = null;
    renderPresidentSection();
    renderCabinetDisplay();
}

function uploadPresidentPhoto(input) {
    const file = input.files?.[0]; if(!file) return;
    const reader = new FileReader();
    reader.onload = e => { simState.president.photo = e.target.result; syncPostToSeat(simState.president, 'photo'); renderPresidentSection(); renderCabinetDisplay(); };
    reader.readAsDataURL(file);
}

function removePresidentPhoto() {
    simState.president.photo = '';
    syncPostToSeat(simState.president, 'photo');
    renderPresidentSection();
    renderCabinetDisplay();
}

// ── 집단지도체제: 의장 (president와 동일한 구조) ──────────────
function renderChairSection() {
    if(simState.collectiveChair.linkedSeat && !resolveLinkedSeat(simState.collectiveChair.linkedSeat)) simState.collectiveChair.linkedSeat = null;
    const resolved = simState.collectiveChair.linkedSeat ? resolveLinkedSeat(simState.collectiveChair.linkedSeat) : null;
    const effName = resolved ? resolved.name : simState.collectiveChair.name;
    const effPhoto = resolved ? resolved.photo : simState.collectiveChair.photo;
    const effPartyId = resolved ? resolved.partyId : simState.collectiveChair.partyId;

    const nameInput = document.getElementById('chairNameInput');
    if(nameInput) {
        nameInput.disabled = false; // 의원과 연결돼 있어도 고칠 수 있음 — 고치면 의원에게도 반영 (syncPostToSeat)
        if(nameInput.value !== (effName||'')) nameInput.value = effName || '';
    }
    const img = document.getElementById('chairPhotoImg');
    const ph  = document.getElementById('chairPhotoPh');
    const removeBtn = document.getElementById('chairPhotoRemoveBtn');
    if(img && ph) {
        if(effPhoto) { img.src = effPhoto; img.style.display = ''; ph.style.display = 'none'; }
        else { img.style.display = 'none'; ph.style.display = ''; }
    }
    if(removeBtn) removeBtn.style.display = effPhoto ? '' : 'none';
    const photoInput = document.querySelector('#chairPhotoBox input[type=file]');
    if(photoInput) photoInput.disabled = false;
    const partySelect = document.getElementById('chairPartySelect');
    if(partySelect) { partySelect.innerHTML = partySelectOptionsHtml(effPartyId); partySelect.disabled = !!resolved; }
    const dot = document.getElementById('chairPartyDot');
    if(dot) dot.style.background = partyDotColor(effPartyId);
    const picker = document.getElementById('chairMemberPicker');
    if(picker) { setLazyMemberPicker(picker); picker.value = ''; picker.style.display = resolved ? 'none' : ''; }
    const badge = document.getElementById('chairLinkedBadge');
    if(badge) badge.style.display = resolved ? 'flex' : 'none';
}

function updateChairField(key, val) {
    simState.collectiveChair[key] = val;
    syncPostToSeat(simState.collectiveChair, key);
    if(key === 'partyId') renderChairSection();
    renderCabinetDisplay();
}

function linkChairToMember(val) {
    const parsed = parseMemberPickerValue(val);
    if(!parsed) return;
    simState.collectiveChair.linkedSeat = parsed;
    renderChairSection();
    renderCabinetDisplay();
}

function unlinkChair() {
    simState.collectiveChair.linkedSeat = null;
    renderChairSection();
    renderCabinetDisplay();
}

function uploadChairPhoto(input) {
    const file = input.files?.[0]; if(!file) return;
    const reader = new FileReader();
    reader.onload = e => { simState.collectiveChair.photo = e.target.result; syncPostToSeat(simState.collectiveChair, 'photo'); renderChairSection(); renderCabinetDisplay(); };
    reader.readAsDataURL(file);
}

function removeChairPhoto() {
    simState.collectiveChair.photo = '';
    syncPostToSeat(simState.collectiveChair, 'photo');
    renderChairSection();
    renderCabinetDisplay();
}

// ── 내각 > 총리 (president와 동일한 구조) ──────────────
// 총리 선출 방식 — 총리직선제 체크박스가 켜져 있으면 'direct', 아니면 정부 형태에서 파생
// (대통령제→임명제, 그 외(의원내각제/이원집정부제)→다수당 방식). 집단지도체제는 총리 자체가 없음.
function pmSelectionMethod() {
    if(simState.pmDirectElectionEnabled) return 'direct';
    return simState.govType === 'presidential' ? 'appoint' : 'majority';
}

function setPmDirectElectionEnabled(checked) {
    simState.pmDirectElectionEnabled = !!checked;
    renderPmSection();
    const toggleGroup = document.getElementById('elecKindToggleGroup');
    if(toggleGroup) toggleGroup.style.display = simState.pmDirectElectionEnabled ? 'flex' : 'none';
    if(!simState.pmDirectElectionEnabled && viewState.electionKind === 'pm') setElectionKind('member');
}

// 총리 값의 "자동 소스"를 우선순위대로 판정 — 의원 연결 > 다수당 자동 반영 > (그 외) 수동 입력
function pmAutoSource() {
    if(simState.pm.linkedSeat) {
        const r = resolveLinkedSeat(simState.pm.linkedSeat);
        if(r) return { ...r, badgeText: i18n('sim.contentPresident.5') };
        simState.pm.linkedSeat = null;
    }
    if(pmSelectionMethod() === 'majority' && !simState.pmMajorityLocked) {
        const ch = simState.presElectionChamberBasis;
        const seatKey = seatKeyFor(ch);
        const eligible = simState.parties.filter(p => p[inKeyFor(ch)] && p.status !== 'banned' && p.status !== 'dissolved' && p.ideologyId !== IND_IDEOLOGY_ID);
        if(eligible.length > 0) {
            const top = eligible.reduce((a,b) => (b[seatKey]||0) > (a[seatKey]||0) ? b : a);
            return { name: top.leaderName||'', photo: top.leaderPhoto||'', partyId: top.id, badgeText: i18n('sim.core.12', { name: top.name }) };
        }
    }
    return null;
}

function renderPmSection() {
    updatePmRoleLabels();
    const resolved = pmAutoSource();
    const effName = resolved ? resolved.name : simState.pm.name;
    const effPhoto = resolved ? resolved.photo : simState.pm.photo;
    const effPartyId = resolved ? resolved.partyId : simState.pm.partyId;

    const nameInput = document.getElementById('pmNameInput');
    if(nameInput) {
        // 의원과 연결돼 있으면 고칠 수 있음(의원에게도 반영) — 다수당 대표 자동 반영일 때만 잠금
        nameInput.disabled = !!resolved && !simState.pm.linkedSeat;
        if(nameInput.value !== (effName||'')) nameInput.value = effName || '';
        nameInput.placeholder = (simState.pmMajorityLocked && !effName) ? i18n('sim.core.13', { pm: effRoleLabel('pm') }) : i18n('sim.core.14', { pm: effRoleLabel('pm') });
    }
    const img = document.getElementById('pmPhotoImg');
    const ph  = document.getElementById('pmPhotoPh');
    const removeBtn = document.getElementById('pmPhotoRemoveBtn');
    if(img && ph) {
        if(effPhoto) { img.src = effPhoto; img.style.display = ''; ph.style.display = 'none'; }
        else { img.style.display = 'none'; ph.style.display = ''; }
    }
    if(removeBtn) removeBtn.style.display = ((!resolved || simState.pm.linkedSeat) && effPhoto) ? '' : 'none';
    const photoInput = document.querySelector('#pmPhotoBox input[type=file]');
    if(photoInput) photoInput.disabled = !!resolved && !simState.pm.linkedSeat;
    const partySelect = document.getElementById('pmPartySelect');
    if(partySelect) { partySelect.innerHTML = partySelectOptionsHtml(effPartyId); partySelect.disabled = !!resolved; }
    const dot = document.getElementById('pmPartyDot');
    if(dot) dot.style.background = partyDotColor(effPartyId);
    const picker = document.getElementById('pmMemberPicker');
    if(picker) { setLazyMemberPicker(picker); picker.value = ''; picker.style.display = resolved ? 'none' : ''; }
    const badge = document.getElementById('pmLinkedBadge');
    if(badge) {
        badge.style.display = resolved ? 'flex' : 'none';
        if(resolved) document.getElementById('pmLinkedBadgeText').textContent = resolved.badgeText;
        const unlinkBtn = document.getElementById('pmUnlinkBtn');
        if(unlinkBtn) unlinkBtn.style.display = simState.pm.linkedSeat ? '' : 'none';
    }

    // 총리직선제 체크박스 상태 동기화
    const cb = document.getElementById('pmDirectElectionCheckbox');
    if(cb) cb.checked = simState.pmDirectElectionEnabled;

    const method = pmSelectionMethod();
    const hint = document.getElementById('pmSelectionMethodHint');
    if(hint) hint.textContent = method === 'appoint' ? i18n('sim.core.15', { president: effRoleLabel('president'), president2: effRoleLabel('president'), pm: effRoleLabel('pm') })
        : method === 'majority' ? i18n('sim.core.16', { presElectionChamberBasis: chamberDisplayName(simState.presElectionChamberBasis), pm: effRoleLabel('pm') })
        : i18n('sim.core.17');

    const nomineeSection = document.getElementById('pmNomineeSection');
    if(nomineeSection) nomineeSection.style.display = method === 'appoint' ? '' : 'none';
    if(method === 'appoint') renderPmNomineeSection();

    // 다수당 방식 전용 — 의석 변동만으로 총리가 바뀌지 않도록 고정/고정 해제 (의원 연결 중이면 이미 그 의원으로 고정된 것이므로 숨김)
    const majorityLockSection = document.getElementById('pmMajorityLockSection');
    if(majorityLockSection) {
        majorityLockSection.style.display = (method === 'majority' && !simState.pm.linkedSeat) ? '' : 'none';
        const lockBtn = document.getElementById('pmMajorityLockBtn');
        const unlockBtn = document.getElementById('pmMajorityUnlockBtn');
        const lockedNote = document.getElementById('pmMajorityLockedNote');
        if(lockBtn) lockBtn.style.display = simState.pmMajorityLocked ? 'none' : '';
        if(unlockBtn) unlockBtn.style.display = simState.pmMajorityLocked ? '' : 'none';
        if(lockedNote) {
            lockedNote.style.display = simState.pmMajorityLocked ? '' : 'none';
            lockedNote.textContent = simState.pm.name
                ? i18n('sim.contentPm.5')
                : i18n('sim.core.18');
        }
    }

    const noConfidenceSection = document.getElementById('noConfidenceSection');
    if(noConfidenceSection) {
        const canNoConfidence = simState.govType === 'parliamentary' || simState.govType === 'semi';
        noConfidenceSection.style.display = canNoConfidence ? '' : 'none';
        if(canNoConfidence) renderNoConfidenceSection();
    }
}

function updatePmField(key, val) {
    simState.pm[key] = val;
    syncPostToSeat(simState.pm, key);
    if(key === 'partyId') renderPmSection();
    renderCabinetDisplay();
}

// 다수당 방식 총리 고정 — 현재 자동 반영된(다수당 대표) 정보를 그대로 pm에 못박아, 이후 의석
// 변동으로 다수당이 바뀌어도 총리가 따라 바뀌지 않게 함. 해제하면 다시 실시간 다수당 추적으로 복귀.
function lockPmMajority() {
    const resolved = pmAutoSource();
    if(resolved) { simState.pm.name = resolved.name; simState.pm.photo = resolved.photo; simState.pm.partyId = resolved.partyId; }
    simState.pmMajorityLocked = true;
    renderPmSection();
    renderCabinetDisplay();
}
function unlockPmMajority() {
    simState.pmMajorityLocked = false;
    renderPmSection();
    renderCabinetDisplay();
}

function linkPmToMember(val) {
    const parsed = parseMemberPickerValue(val);
    if(!parsed) return;
    simState.pm.linkedSeat = parsed;
    renderPmSection();
    renderCabinetDisplay();
}

function unlinkPm() {
    simState.pm.linkedSeat = null;
    renderPmSection();
    renderCabinetDisplay();
}

function uploadPmPhoto(input) {
    const file = input.files?.[0]; if(!file) return;
    const reader = new FileReader();
    reader.onload = e => { simState.pm.photo = e.target.result; syncPostToSeat(simState.pm, 'photo'); renderPmSection(); renderCabinetDisplay(); };
    reader.readAsDataURL(file);
}

function removePmPhoto() {
    simState.pm.photo = '';
    syncPostToSeat(simState.pm, 'photo');
    renderPmSection();
    renderCabinetDisplay();
}

// ── 부총리 (cabinetMembers와 동일한 구조 — 여러 명 추가 가능, 기본 0명) ──────────────
function renderDeputyPmsList() {
    const container = document.getElementById('deputyPmsList');
    if(!container) return;
    container.innerHTML = simState.deputyPms.map(d => {
        if(d.linkedSeat && !resolveLinkedSeat(d.linkedSeat)) d.linkedSeat = null;
        const resolved = d.linkedSeat ? resolveLinkedSeat(d.linkedSeat) : null;
        const effName = resolved ? resolved.name : d.name;
        const effPhoto = resolved ? resolved.photo : d.photo;
        const effPartyId = resolved ? resolved.partyId : d.partyId;
        return `
                <div class="card-item drag-card-deputypm" data-dpm-id="${d.id}" style="border-left-color:#888;margin-bottom:8px;">
                    <div class="dyn-row" style="display:flex;gap:10px;align-items:stretch;">
                        <span class="drag-handle" style="align-self:center;">⋮⋮</span>
                        <div class="leader-photo-box dyn-photo" data-ratio="0.8" style="width:52px;height:65px;flex-shrink:0;">
                            ${effPhoto?`<img src="${effPhoto}" alt="">`:'<div class="photo-ph">👤</div>'}
                            <input type="file" accept="image/*" onchange="uploadDeputyPmPhoto(this,'${d.id}')">
                        </div>
                        <div class="dyn-ref" style="flex:1;display:flex;flex-direction:column;gap:6px;min-width:0;">
                            <input type="text" value="${effName||''}" placeholder="${escapeHtmlText(i18n('sim.contentDate.11'))}"
                                style="background:#000;border:1px solid #2a2a2a;color:#e0e0e0;font-family:inherit;font-size:0.95rem;padding:5px 8px;width:100%;box-sizing:border-box;"
                                onchange="updateDeputyPm('${d.id}','name',this.value)">
                            <input type="text" value="${d.position||''}" placeholder="${escapeHtmlText(i18n('sim.core.19'))}"
                                style="background:#000;border:1px solid #2a2a2a;color:#aaa;font-family:inherit;font-size:0.85rem;padding:5px 8px;width:100%;box-sizing:border-box;"
                                onchange="updateDeputyPm('${d.id}','position',this.value)">
                            <div style="display:flex;align-items:center;gap:6px;">
                                <span style="width:9px;height:9px;border-radius:50%;flex-shrink:0;background:${partyDotColor(effPartyId)};"></span>
                                <select ${resolved?'disabled':''} onchange="updateDeputyPm('${d.id}','partyId',this.value?parseInt(this.value):null)"
                                    style="flex:1;min-width:0;background:#000;border:1px solid #333;color:var(--tno-gold);font-family:inherit;font-size:0.85rem;padding:4px;">
                                    ${partySelectOptionsHtml(effPartyId)}
                                </select>
                            </div>
                            ${resolved ? `
                            <div style="display:flex;align-items:center;gap:6px;color:#6cf;font-size:0.72rem;">
                                ${escapeHtmlText(i18n('sim.contentPresident.5'))}
                                <button onclick="unlinkDeputyPm('${d.id}')" style="background:transparent;border:1px solid #333;color:#888;font-family:inherit;font-size:0.7rem;padding:2px 6px;cursor:pointer;">${escapeHtmlText(i18n('sim.contentPresident.4'))}</button>
                            </div>` : `
                            <select ${memberPickerLazyAttr()} onchange="linkDeputyPmToSeat('${d.id}',this.value)"
                                style="width:100%;box-sizing:border-box;background:#000;border:1px solid #333;color:#888;font-family:inherit;font-size:0.75rem;padding:4px;">
                                ${memberPickerLazyHtml()}
                            </select>`}
                            <div style="display:flex;justify-content:space-between;align-items:center;">
                                ${effPhoto?`<button onclick="removeDeputyPmPhoto('${d.id}')" style="background:transparent;border:1px solid #333;color:#555;font-family:inherit;font-size:0.75rem;padding:2px 8px;cursor:pointer;">${escapeHtmlText(i18n('sim.contentPresident.6'))}</button>`:'<span></span>'}
                                <button onclick="removeDeputyPm('${d.id}')" style="background:transparent;border:1px solid #333;color:#a55;font-family:inherit;font-size:0.75rem;padding:2px 8px;cursor:pointer;">${escapeHtmlText(i18n('common.delete'))}</button>
                            </div>
                        </div>
                    </div>
                </div>
            `;
    }).join('');
    fitDynPhotos(container);
    container.querySelectorAll('.drag-card-deputypm').forEach(card => {
        startDeputyPmDragReorder(card.querySelector('.drag-handle'), 'deputyPmsList', '.drag-card-deputypm');
    });
}

// 부총리 순서 변경 — cabinetMembers의 드래그 재정렬과 동일한 방식
function startDeputyPmDragReorder(handleEl, containerId, cardSelector) {
    if(!handleEl) return;
    handleEl.addEventListener('pointerdown', e => {
        e.preventDefault();
        const container = document.getElementById(containerId);
        if(!container) return;
        const card = handleEl.closest(cardSelector);
        if(!card) return;
        let idList = Array.from(container.querySelectorAll(cardSelector)).map(c => c.dataset.dpmId);
        let idx = idList.indexOf(card.dataset.dpmId);
        card.classList.add('drag-lifted');

        function applyOrder() {
            simState.deputyPms.sort((a,b) => idList.indexOf(a.id) - idList.indexOf(b.id));
        }
        function onMove(ev) {
            const cards = Array.from(document.getElementById(containerId)?.querySelectorAll(cardSelector) || []);
            const mouseY = ev.clientY;
            let newIdx = idx;
            for(let i=0; i<cards.length; i++) {
                const rect = cards[i].getBoundingClientRect();
                const mid = rect.top + rect.height/2;
                if(mouseY < mid) { newIdx = i; break; }
                newIdx = i+1;
            }
            newIdx = Math.max(0, Math.min(newIdx, idList.length-1));
            if(newIdx !== idx) {
                const [moved] = idList.splice(idx, 1);
                idList.splice(newIdx, 0, moved);
                idx = newIdx;
                applyOrder();
                renderDeputyPmsList();
                renderCabinetDisplay();
                requestAnimationFrame(() => {
                    const newCards = document.getElementById(containerId)?.querySelectorAll(cardSelector);
                    if(newCards && newCards[idx]) newCards[idx].classList.add('drag-lifted');
                });
            }
        }
        function onUp() {
            document.removeEventListener('pointermove', onMove);
            document.removeEventListener('pointerup', onUp);
            document.querySelectorAll('.drag-lifted').forEach(el => el.classList.remove('drag-lifted'));
            applyOrder();
            renderDeputyPmsList();
            renderCabinetDisplay();
        }
        document.addEventListener('pointermove', onMove);
        document.addEventListener('pointerup', onUp);
    });
}

function addDeputyPm() {
    simState.deputyPms.push({ id: 'dpm_'+Date.now()+'_'+Math.floor(Math.random()*1000), name: '', position: '', photo: '', partyId: null, linkedSeat: null });
    renderDeputyPmsList();
    renderCabinetDisplay();
}

function linkDeputyPmToSeat(id, val) {
    const parsed = parseMemberPickerValue(val);
    if(!parsed) return;
    const d = simState.deputyPms.find(x => x.id === id);
    if(!d) return;
    d.linkedSeat = parsed;
    renderDeputyPmsList();
    renderCabinetDisplay();
}

function unlinkDeputyPm(id) {
    const d = simState.deputyPms.find(x => x.id === id);
    if(!d) return;
    d.linkedSeat = null;
    renderDeputyPmsList();
    renderCabinetDisplay();
}

function removeDeputyPm(id) {
    simState.deputyPms = simState.deputyPms.filter(d => d.id !== id);
    renderDeputyPmsList();
    renderCabinetDisplay();
}

function updateDeputyPm(id, key, val) {
    const d = simState.deputyPms.find(x => x.id === id);
    if(!d) return;
    d[key] = val;
    syncPostToSeat(d, key);
    if(key === 'partyId') renderDeputyPmsList();
    renderCabinetDisplay();
}

function uploadDeputyPmPhoto(input, id) {
    const file = input.files?.[0]; if(!file) return;
    const reader = new FileReader();
    reader.onload = e => {
        const d = simState.deputyPms.find(x => x.id === id);
        if(d) { d.photo = e.target.result; syncPostToSeat(d, 'photo'); renderDeputyPmsList(); renderCabinetDisplay(); }
    };
    reader.readAsDataURL(file);
}

function removeDeputyPmPhoto(id) {
    const d = simState.deputyPms.find(x => x.id === id);
    if(d) { d.photo = ''; syncPostToSeat(d, 'photo'); renderDeputyPmsList(); renderCabinetDisplay(); }
}
