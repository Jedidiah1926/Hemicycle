// ── 대통령 임명제: 총리 후보 지명 → 의회 심의 상정 ──────────────
function renderPmNomineeSection() {
    if(pmNomineeBillId) {
        const bill = bills.find(b => b.id === pmNomineeBillId);
        const hint = document.getElementById('pmNomineePendingHint');
        if(bill && getBillOverallStatus(bill) === 'pending') {
            if(hint) { hint.style.display = ''; hint.textContent = i18n('sim.core.20', { title: bill.title }); }
        } else {
            // 이미 처리(가결/부결)된 심의안이면 다음 지명을 받을 수 있도록 정리
            pmNomineeBillId = null;
            if(hint) hint.style.display = 'none';
        }
    } else {
        const hint = document.getElementById('pmNomineePendingHint');
        if(hint) hint.style.display = 'none';
    }

    if(pmNominee.linkedSeat && !resolveLinkedSeat(pmNominee.linkedSeat)) pmNominee.linkedSeat = null;
    const resolved = pmNominee.linkedSeat ? resolveLinkedSeat(pmNominee.linkedSeat) : null;
    const effName = resolved ? resolved.name : pmNominee.name;
    const effPhoto = resolved ? resolved.photo : pmNominee.photo;
    const effPartyId = resolved ? resolved.partyId : pmNominee.partyId;

    const nameInput = document.getElementById('pmNomineeNameInput');
    if(nameInput) {
        nameInput.disabled = false; // 의원과 연결돼 있어도 고칠 수 있음 — 고치면 의원에게도 반영 (syncPostToSeat)
        if(nameInput.value !== (effName||'')) nameInput.value = effName || '';
    }
    const img = document.getElementById('pmNomineePhotoImg');
    const ph  = document.getElementById('pmNomineePhotoPh');
    if(img && ph) {
        if(effPhoto) { img.src = effPhoto; img.style.display = ''; ph.style.display = 'none'; }
        else { img.style.display = 'none'; ph.style.display = ''; }
    }
    const photoInput = document.querySelector('#pmNomineePhotoBox input[type=file]');
    if(photoInput) photoInput.disabled = false;
    const partySelect = document.getElementById('pmNomineePartySelect');
    if(partySelect) { partySelect.innerHTML = partySelectOptionsHtml(effPartyId); partySelect.disabled = !!resolved; }
    const dot = document.getElementById('pmNomineePartyDot');
    if(dot) dot.style.background = partyDotColor(effPartyId);
    const picker = document.getElementById('pmNomineeMemberPicker');
    if(picker) { setLazyMemberPicker(picker); picker.value = ''; picker.style.display = resolved ? 'none' : ''; }
    const badge = document.getElementById('pmNomineeLinkedBadge');
    if(badge) badge.style.display = resolved ? 'flex' : 'none';
}

function updatePmNomineeField(key, val) { pmNominee[key] = val; syncPostToSeat(pmNominee, key); if(key === 'partyId') renderPmNomineeSection(); }
function linkPmNomineeToMember(val) {
    const parsed = parseMemberPickerValue(val);
    if(!parsed) return;
    pmNominee.linkedSeat = parsed;
    renderPmNomineeSection();
}
function unlinkPmNominee() { pmNominee.linkedSeat = null; renderPmNomineeSection(); }
function uploadPmNomineePhoto(input) {
    const file = input.files?.[0]; if(!file) return;
    const reader = new FileReader();
    reader.onload = e => { pmNominee.photo = e.target.result; syncPostToSeat(pmNominee, 'photo'); renderPmNomineeSection(); };
    reader.readAsDataURL(file);
}
function removePmNomineePhoto() { pmNominee.photo = ''; syncPostToSeat(pmNominee, 'photo'); renderPmNomineeSection(); }

function submitPmNominationBill() {
    const resolved = pmNominee.linkedSeat ? resolveLinkedSeat(pmNominee.linkedSeat) : null;
    const nomineeName = resolved ? resolved.name : pmNominee.name;
    if(!nomineeName) { showCustomAlert(i18n('sim.core.21')); return; }
    const bill = {
        id: 'b'+Date.now(), title: i18n('sim.core.22', { pm: effRoleLabel('pm'), nomineeName }), content: '', threshold: 0.5, numer: null, denom: null, tags: [i18n('sim.core.23')],
        houseStatus: 'pending', senateStatus: 'pending', thirdStatus: 'pending', houseVote: null, senateVote: null, thirdVote: null,
        version: 1, parentBillId: null, isAmendment: false, voteHistory: [],
        isPmConfirmation: true, pmApplied: false,
        pmNomineeSnapshot: { name: nomineeName, photo: resolved ? resolved.photo : pmNominee.photo, partyId: resolved ? resolved.partyId : pmNominee.partyId },
    };
    bills.push(bill);
    pmNomineeBillId = bill.id;
    renderPmNomineeSection();
    renderBillList(); syncBillSelect();
    showCustomAlert(i18n('sim.core.24', { nomineeName, pm: effRoleLabel('pm') }));
}

// 임명동의안이 가결되면 지명자를 실제 총리로 확정 반영
function checkPmConfirmationBills() {
    bills.forEach(b => {
        if(!b.isPmConfirmation || b.pmApplied) return;
        if(getBillOverallStatus(b) !== 'passed') return;
        b.pmApplied = true;
        const snap = b.pmNomineeSnapshot || {};
        pm.linkedSeat = null;
        pm.name = snap.name || '';
        pm.photo = snap.photo || '';
        pm.partyId = snap.partyId ?? null;
        pmNominee = { name: '', photo: '', partyId: null, linkedSeat: null };
        if(pmNomineeBillId === b.id) pmNomineeBillId = null;
        renderPmSection();
        renderCabinetDisplay();
    });
}

// ── 내각 불신임 (의원내각제/이원집정부제 전용) ──────────────
function submitNoConfidenceBill() {
    let successor = null;
    if(constructiveNoConfidence) {
        const name = (document.getElementById('ncSuccessorName')?.value || '').trim();
        const partyVal = document.getElementById('ncSuccessorParty')?.value || '';
        if(!name) { showCustomAlert(i18n('sim.core.25')); return; }
        successor = { name, partyId: partyVal ? parseInt(partyVal) : null };
    }
    const pmLabel = effRoleLabel('pm');
    const bill = {
        id: 'b'+Date.now(),
        title: successor ? i18n('sim.core.26', { pmLabel, name: successor.name }) : i18n('sim.core.27'),
        content: successor ? i18n('sim.core.28', { pmLabel, name: successor.name, name2: successor.partyId ? `(${parties.find(p => p.id === successor.partyId)?.name || ''})` : '', pmLabel2: pmLabel }) : '',
        threshold: 0.5, numer: null, denom: null, tags: successor ? [i18n('sim.core.29'), i18n('sim.core.30')] : [i18n('sim.core.29')],
        houseStatus: 'pending', senateStatus: 'pending', thirdStatus: 'pending', houseVote: null, senateVote: null, thirdVote: null,
        version: 1, parentBillId: null, isAmendment: false, voteHistory: [],
        isNoConfidence: true, noConfidenceApplied: false,
        ...(successor ? { constructiveSuccessor: successor } : {}),
    };
    bills.push(bill);
    renderBillList(); syncBillSelect();
    if(successor) { const n = document.getElementById('ncSuccessorName'); if(n) n.value = ''; }
    showCustomAlert(successor
        ? i18n('sim.core.31', { pmLabel, name: successor.name, name2: successor.name, pmLabel2: pmLabel })
        : i18n('sim.core.32'));
}

function setConstructiveNoConfidence(checked) {
    constructiveNoConfidence = !!checked;
    renderNoConfidenceSection();
}

// 불신임 영역: 건설적 불신임제 체크 상태에 따라 후임 총리 지명 칸과 안내 문구를 바꾼다
function renderNoConfidenceSection() {
    const chk = document.getElementById('constructiveNoConfidenceCheckbox');
    if(chk) chk.checked = constructiveNoConfidence;
    const fields = document.getElementById('ncSuccessorFields');
    if(fields) fields.style.display = constructiveNoConfidence ? '' : 'none';
    const pmLabel = effRoleLabel('pm');
    const sel = document.getElementById('ncSuccessorParty');
    if(sel) {
        const prev = sel.value;
        const eligible = parties.filter(p => p.ideologyId !== IND_IDEOLOGY_ID && p.status !== 'dissolved' && p.status !== 'banned');
        sel.innerHTML = `<option value="">${escapeHtmlText(i18n('sim.core.33', { pmLabel }))}</option>` + eligible.map(p => `<option value="${p.id}">${escapeHtmlText(p.name)}</option>`).join('');
        if(eligible.some(p => String(p.id) === prev)) sel.value = prev;
    }
    const nameEl = document.getElementById('ncSuccessorName');
    if(nameEl) nameEl.placeholder = i18n('sim.core.35', { pmLabel });
    const btnLabel = document.getElementById('noConfidenceBtnLabel');
    if(btnLabel) btnLabel.textContent = constructiveNoConfidence ? i18n('sim.core.36') : i18n('sim.core.27');
    const note = document.getElementById('noConfidenceNote');
    if(note) note.textContent = constructiveNoConfidence
        ? i18n('sim.core.37', { pmLabel, pmLabel2: pmLabel })
        : i18n('sim.core.38', { pmLabel });
}

// 후임 소속 정당을 고르면, 이름 칸이 비어 있을 때 그 정당 당수 이름을 채워 준다
function onNcSuccessorPartyChange() {
    const sel = document.getElementById('ncSuccessorParty');
    const nameEl = document.getElementById('ncSuccessorName');
    if(!sel || !nameEl) return;
    const p = parties.find(x => String(x.id) === sel.value);
    if(p && p.leaderName && (!nameEl.value.trim() || nameEl.dataset.autofill === '1')) {
        nameEl.value = p.leaderName;
        nameEl.dataset.autofill = '1';
    }
}

// 내각 불신임안이 가결되면 총리·부총리·국무위원 전원의 재직자 정보를 초기화 —
// 자리(직책/국무위원 슬롯) 자체는 남고, 의원 연결·이름·사진·당적만 비워짐
function checkNoConfidenceBills() {
    bills.forEach(b => {
        if(!b.isNoConfidence || b.noConfidenceApplied) return;
        if(getBillOverallStatus(b) !== 'passed') return;
        b.noConfidenceApplied = true;
        // 건설적 불신임: 불신임과 동시에 지명된 후임이 새 총리가 된다 (공석 없음)
        const successor = b.constructiveSuccessor;
        pm = successor
            ? { name: successor.name, photo: '', partyId: successor.partyId ?? null, linkedSeat: null }
            : { name: '', photo: '', partyId: null, linkedSeat: null };
        // 불신임 가결 직후엔 공석으로 유지 — 다수당 대표가 곧바로 다시 총리가 되는 게 아니라,
        // "고정" 상태를 유지한 채 이름을 비워 공석으로 표시하고, 새 총리는 "고정 해제"로
        // 다수당 대표를 다시 반영하거나 직접 지정하는 등 명시적인 절차를 거치도록 함
        pmMajorityLocked = true;
        deputyPms.forEach(d => { d.name = ''; d.photo = ''; d.partyId = null; d.linkedSeat = null; });
        cabinetMembers.forEach(m => { m.name = ''; m.photo = ''; m.partyId = null; m.linkedSeat = null; });
        renderPmSection();
        renderDeputyPmsList();
        renderCabinetMembersList();
        renderCabinetDisplay();
        if(successor) showCustomAlert(i18n('sim.core.39', { name: successor.name, pm: effRoleLabel('pm') }));
    });
}
