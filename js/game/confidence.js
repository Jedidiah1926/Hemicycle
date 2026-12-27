// ── 대통령 임명제: 총리 후보 지명 → 의회 심의 상정 ──────────────
function renderPmNomineeSection() {
    if(simState.pmNomineeBillId) {
        const bill = simState.bills.find(b => b.id === simState.pmNomineeBillId);
        const hint = document.getElementById('pmNomineePendingHint');
        if(bill && getBillOverallStatus(bill) === 'pending') {
            if(hint) { hint.style.display = ''; hint.textContent = i18n('sim.core.20', { title: bill.title }); }
        } else {
            // 이미 처리(가결/부결)된 심의안이면 다음 지명을 받을 수 있도록 정리
            simState.pmNomineeBillId = null;
            if(hint) hint.style.display = 'none';
        }
    } else {
        const hint = document.getElementById('pmNomineePendingHint');
        if(hint) hint.style.display = 'none';
    }

    if(simState.pmNominee.linkedSeat && !resolveLinkedSeat(simState.pmNominee.linkedSeat)) simState.pmNominee.linkedSeat = null;
    const resolved = simState.pmNominee.linkedSeat ? resolveLinkedSeat(simState.pmNominee.linkedSeat) : null;
    const effName = resolved ? resolved.name : simState.pmNominee.name;
    const effPhoto = resolved ? resolved.photo : simState.pmNominee.photo;
    const effPartyId = resolved ? resolved.partyId : simState.pmNominee.partyId;

    const nameInput = document.getElementById('pmNomineeNameInput');
    if(nameInput) {
        nameInput.disabled = false; // 의원과 연결돼 있어도 고칠 수 있음 — 고치면 의원에게도 반영 (editOffice)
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

function updatePmNomineeField(key, val) { editOffice('nominee', simState.pmNominee, key, val); if(key === 'partyId') renderPmNomineeSection(); }
function linkPmNomineeToMember(val) {
    const parsed = parseMemberPickerValue(val);
    if(!parsed) return;
    changeGovernment({kind:'link', post:'nominee', link:parsed});
    renderPmNomineeSection();
}
function unlinkPmNominee() { changeGovernment({kind:'link', post:'nominee', link:null}); renderPmNomineeSection(); }
function uploadPmNomineePhoto(input) {
    const file = input.files?.[0]; if(!file) return;
    const reader = new FileReader();
    reader.onload = e => { editOffice('nominee', simState.pmNominee, 'photo', e.target.result); renderPmNomineeSection(); };
    reader.readAsDataURL(file);
}
function removePmNomineePhoto() { editOffice('nominee', simState.pmNominee, 'photo', ''); renderPmNomineeSection(); }

function submitPmNominationBill() {
    const resolved = simState.pmNominee.linkedSeat ? resolveLinkedSeat(simState.pmNominee.linkedSeat) : null;
    const nomineeName = resolved ? resolved.name : simState.pmNominee.name;
    if(!nomineeName) { showCustomAlert(i18n('sim.core.21')); return; }
    const bill = {
        id: 'b'+Date.now(), title: i18n('sim.core.22', { pm: effRoleLabel('pm'), nomineeName }), content: '', threshold: 0.5, numer: null, denom: null, tags: [i18n('sim.core.23')],
        houseStatus: 'pending', senateStatus: 'pending', thirdStatus: 'pending', houseVote: null, senateVote: null, thirdVote: null,
        version: 1, parentBillId: null, isAmendment: false, voteHistory: [],
        isPmConfirmation: true, pmApplied: false,
        pmNomineeSnapshot: { name: nomineeName, photo: resolved ? resolved.photo : simState.pmNominee.photo, partyId: resolved ? resolved.partyId : simState.pmNominee.partyId },
    };
    gameSession.send({type:'bill.add',bill});
    simState.pmNomineeBillId = bill.id;
    renderPmNomineeSection();
    renderBillList(); syncBillSelect();
    showCustomAlert(i18n('sim.core.24', { nomineeName, pm: effRoleLabel('pm') }));
}

// 임명동의안이 가결되면 지명자를 실제 총리로 확정 반영
function checkPmConfirmationBills() {
    simState.bills.forEach(b => {
        if(!b.isPmConfirmation || b.pmApplied) return;
        if(getBillOverallStatus(b) !== 'passed') return;
        HemiElection.government.confirmNominee(simState,b);
        renderPmSection();
        renderCabinetDisplay();
    });
}

// ── 내각 불신임 (의원내각제/이원집정부제 전용) ──────────────
function submitNoConfidenceBill() {
    let successor = null;
    if(simState.constructiveNoConfidence) {
        const name = (document.getElementById('ncSuccessorName')?.value || '').trim();
        const partyVal = document.getElementById('ncSuccessorParty')?.value || '';
        if(!name) { showCustomAlert(i18n('sim.core.25')); return; }
        successor = { name, partyId: simState.parties.find(p=>String(p.id)===partyVal)?.id ?? null };
    }
    const pmLabel = effRoleLabel('pm');
    const bill = {
        id: 'b'+Date.now(),
        title: successor ? i18n('sim.core.26', { pmLabel, name: successor.name }) : i18n('sim.core.27'),
        content: successor ? i18n('sim.core.28', { pmLabel, name: successor.name, name2: successor.partyId ? `(${simState.parties.find(p => p.id === successor.partyId)?.name || ''})` : '', pmLabel2: pmLabel }) : '',
        threshold: 0.5, numer: null, denom: null, tags: successor ? [i18n('sim.core.29'), i18n('sim.core.30')] : [i18n('sim.core.29')],
        houseStatus: 'pending', senateStatus: 'pending', thirdStatus: 'pending', houseVote: null, senateVote: null, thirdVote: null,
        version: 1, parentBillId: null, isAmendment: false, voteHistory: [],
        isNoConfidence: true, noConfidenceApplied: false,
        ...(successor ? { constructiveSuccessor: successor } : {}),
    };
    gameSession.send({type:'bill.add',bill});
    renderBillList(); syncBillSelect();
    if(successor) { const n = document.getElementById('ncSuccessorName'); if(n) n.value = ''; }
    showCustomAlert(successor
        ? i18n('sim.core.31', { pmLabel, name: successor.name, name2: successor.name, pmLabel2: pmLabel })
        : i18n('sim.core.32'));
}

function setConstructiveNoConfidence(checked) {
    simState.constructiveNoConfidence = !!checked;
    renderNoConfidenceSection();
}

// 불신임 영역: 건설적 불신임제 체크 상태에 따라 후임 총리 지명 칸과 안내 문구를 바꾼다
function renderNoConfidenceSection() {
    const chk = document.getElementById('constructiveNoConfidenceCheckbox');
    if(chk) chk.checked = simState.constructiveNoConfidence;
    const fields = document.getElementById('ncSuccessorFields');
    if(fields) fields.style.display = simState.constructiveNoConfidence ? '' : 'none';
    const pmLabel = effRoleLabel('pm');
    const sel = document.getElementById('ncSuccessorParty');
    if(sel) {
        const prev = sel.value;
        const eligible = simState.parties.filter(p => p.ideologyId !== IND_IDEOLOGY_ID && p.status !== 'dissolved' && p.status !== 'banned');
        sel.innerHTML = `<option value="">${escapeHtmlText(i18n('sim.core.33', { pmLabel }))}</option>` + eligible.map(p => `<option value="${p.id}">${escapeHtmlText(p.name)}</option>`).join('');
        if(eligible.some(p => String(p.id) === prev)) sel.value = prev;
    }
    const nameEl = document.getElementById('ncSuccessorName');
    if(nameEl) nameEl.placeholder = i18n('sim.core.35', { pmLabel });
    const btnLabel = document.getElementById('noConfidenceBtnLabel');
    if(btnLabel) btnLabel.textContent = simState.constructiveNoConfidence ? i18n('sim.core.36') : i18n('sim.core.27');
    const note = document.getElementById('noConfidenceNote');
    if(note) note.textContent = simState.constructiveNoConfidence
        ? i18n('sim.core.37', { pmLabel, pmLabel2: pmLabel })
        : i18n('sim.core.38', { pmLabel });
}

// 후임 소속 정당을 고르면, 이름 칸이 비어 있을 때 그 정당 당수 이름을 채워 준다
function onNcSuccessorPartyChange() {
    const sel = document.getElementById('ncSuccessorParty');
    const nameEl = document.getElementById('ncSuccessorName');
    if(!sel || !nameEl) return;
    const p = simState.parties.find(x => String(x.id) === sel.value);
    if(p && p.leaderName && (!nameEl.value.trim() || nameEl.dataset.autofill === '1')) {
        nameEl.value = p.leaderName;
        nameEl.dataset.autofill = '1';
    }
}

// 내각 불신임안이 가결되면 총리·부총리·국무위원 전원의 재직자 정보를 초기화 —
// 자리(직책/국무위원 슬롯) 자체는 남고, 의원 연결·이름·사진·당적만 비워짐
function checkNoConfidenceBills() {
    simState.bills.forEach(b => {
        if(!b.isNoConfidence || b.noConfidenceApplied) return;
        if(getBillOverallStatus(b) !== 'passed') return;
        HemiElection.government.dismissCabinet(simState,b);
        const successor = b.constructiveSuccessor;
        renderPmSection();
        renderDeputyPmsList();
        renderCabinetMembersList();
        renderCabinetDisplay();
        if(successor) showCustomAlert(i18n('sim.core.39', { name: successor.name, pm: effRoleLabel('pm') }));
    });
}
