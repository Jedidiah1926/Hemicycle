// ===== BILL STATE =====
// bill: { id, title, content, houseStatus: 'pending'|'pass'|'fail', senateStatus: 'pending'|'pass'|'fail',
//         houseVote: {yea,nay,abs}, senateVote: {yea,nay,abs},
//         version, parentBillId, isAmendment, voteHistory: [{chamber,result,date,yea,nay,abs,total,required,at}] }
simState.bills = [
    { id: 'b1', title: i18n('sim.bill.1'), threshold: 0.5, tags: [i18n('sim.bill.2'), i18n('sim.bill.3')],
      content: i18n('sim.bill.4'),
      houseStatus: 'pending', senateStatus: 'pending', thirdStatus: 'pending', houseVote: null, senateVote: null, thirdVote: null,
      version: 1, parentBillId: null, isAmendment: false, voteHistory: [] }
];
simState.activeBillId = null;
viewState.amendmentSourceId = null;

// ===== 태그 필터 상태 =====
viewState.activeBillTagFilter = null;
viewState.activeArchiveTagFilter = null;
viewState.activeArchiveStatusFilter = null; // null(전체) | 'passed' | 'rejected'(부결+거부권 행사) | 'awaiting_veto'
// 국무회의가 의결한 법안은 입법 > 기록이 아니라 내각 > 기록에 모은다 (필터 상태는 따로)
viewState.activeCouncilArchiveTagFilter = null;
viewState.activeCouncilArchiveStatusFilter = null;
const ARCHIVE_SCOPES = {
    law:     { list: 'archiveList',        search: 'archiveSearchInput',        status: 'archiveStatusFilter',        tags: 'archiveTagFilter',
               include: b => billTabledTo(b) !== 'council',
               get: () => ({ tag: viewState.activeArchiveTagFilter, status: viewState.activeArchiveStatusFilter }),
               set: (k, v) => { if(k === 'tag') viewState.activeArchiveTagFilter = v; else viewState.activeArchiveStatusFilter = v; } },
    council: { list: 'councilArchiveList', search: 'councilArchiveSearchInput', status: 'councilArchiveStatusFilter', tags: 'councilArchiveTagFilter',
               include: b => billTabledTo(b) === 'council',
               get: () => ({ tag: viewState.activeCouncilArchiveTagFilter, status: viewState.activeCouncilArchiveStatusFilter }),
               set: (k, v) => { if(k === 'tag') viewState.activeCouncilArchiveTagFilter = v; else viewState.activeCouncilArchiveStatusFilter = v; } },
};

// ===== VOTE STATE =====
simState.voteState = { house: {}, senate: {}, third: {} };
viewState.currentVoteMode = 'none';
localState.dotCache = { house: [], senate: [], third: [], _elec: [] };
viewState.hoveredSeat = { house: -1, senate: -1, third: -1 };

// ===== BILL FUNCTIONS =====
// ── 가결 기준 "지정..." — 원(하원/상원/삼원)마다 분자/분모를 둘 수 있다 ──
// "모든 원에 같은 비율"(기본)이면 첫 줄(하원) 비율을 나머지 원에 그대로 쓰고, 원마다 필요한 의석은 자동 계산.
// 끄면 원마다 비율을 따로 입력 → bill.chamberThresholds = { house:{numer,denom}, senate:{...}, third:{...} }
const THR_CHAMBERS = ['house', 'senate', 'third'];
function thrActiveChambers() {
    return THR_CHAMBERS.filter(ch => ch === 'house' || (ch === 'senate' && hasSenateChamber()) || (ch === 'third' && hasThirdChamber()));
}
function thrIds(prefix, ch) {
    // 하원 입력칸은 기존 id(customNumer / editCustomNumer)를 그대로 쓴다
    const base = prefix === 'edit' ? 'editCustom' : 'custom';
    const suffix = ch === 'house' ? '' : (ch === 'senate' ? 'Senate' : 'Third');
    return { numer: base + 'Numer' + suffix, denom: base + 'Denom' + suffix, preview: base + 'Preview' + suffix, same: base + 'SameRatio' };
}
function chamberValidSeatCount(ch) {
    const dots = localState.dotCache[ch] || [];
    if(dots.length) return dots.filter(d => !isVacantSeat(d) && d.partyStatus !== 'banned').length;
    const el = document.getElementById({house:'houseTotal', senate:'senateTotal', third:'thirdTotal'}[ch]);
    return el ? (parseInt(el.value) || 0) : 0;
}
function requiredSeatsFor(validSeats, threshold) {
    return HemiElection.legislation.requiredSeats(validSeats, threshold);
}
function renderCustomThresholdEditor(prefix, init) {
    const wrap = document.getElementById(prefix === 'edit' ? 'editCustomThresholdWrap' : 'customThresholdWrap');
    if(!wrap) return;
    const chambers = thrActiveChambers();
    const same = init ? !init.chamberThresholds : true;
    const sameId = thrIds(prefix, 'house').same;
    wrap.innerHTML = (chambers.length > 1 ? `<label class="thr-same"><input type="checkbox" id="${sameId}" ${same ? 'checked' : ''}> ${escapeHtmlText(i18n('sim.bill.5'))}</label>` : '')
        + chambers.map(ch => {
            const ids = thrIds(prefix, ch);
            const src = init ? (init.chamberThresholds?.[ch] || { numer: init.numer, denom: init.denom }) : null;
            return `<div class="thr-row" data-ch="${ch}">
                        <span class="thr-ch">${escapeHtmlText(chamberDisplayName(ch))}</span>
                        <input type="number" id="${ids.numer}" min="1" placeholder="${escapeHtmlText(i18n('sim.contentCouncil.4'))}" value="${src?.numer ?? ''}">
                        <span class="thr-slash">/</span>
                        <input type="number" id="${ids.denom}" min="1" placeholder="${escapeHtmlText(i18n('sim.contentCouncil.5'))}" value="${src?.denom ?? ''}">
                        <span class="thr-preview" id="${ids.preview}"></span>
                    </div>`;
        }).join('');
    const update = () => updateCustomThresholdPreview(prefix);
    wrap.querySelectorAll('input').forEach(inp => { inp.oninput = update; inp.onchange = update; });
    update();
}
function updateCustomThresholdPreview(prefix) {
    const chambers = thrActiveChambers();
    const sameEl = document.getElementById(thrIds(prefix, 'house').same);
    const same = !sameEl || sameEl.checked;
    const houseIds = thrIds(prefix, 'house');
    const hn = document.getElementById(houseIds.numer)?.value || '';
    const hd = document.getElementById(houseIds.denom)?.value || '';
    chambers.forEach(ch => {
        const ids = thrIds(prefix, ch);
        const nEl = document.getElementById(ids.numer), dEl = document.getElementById(ids.denom);
        if(!nEl || !dEl) return;
        if(ch !== 'house') {
            // 같은 비율: 하원 값을 그대로 따라가고 직접 고칠 수 없게
            nEl.disabled = dEl.disabled = same;
            if(same) { nEl.value = hn; dEl.value = hd; }
        }
        const n = parseInt(nEl.value), d = parseInt(dEl.value);
        const out = document.getElementById(ids.preview);
        if(!out) return;
        if(!n || !d) { out.textContent = ''; return; }
        const th = n / d;
        const seats = chamberValidSeatCount(ch);
        out.textContent = `= ${(th * 100).toFixed(1)}%` + (seats ? (" " + i18n('sim.bill.6', { seats: Math.min(requiredSeatsFor(seats, th), seats) })) : '');
    });
}
// 폼 값 → { threshold, numer, denom, chamberThresholds }
function readCustomThreshold(prefix) {
    const houseIds = thrIds(prefix, 'house');
    const n = parseInt(document.getElementById(houseIds.numer)?.value);
    const d = parseInt(document.getElementById(houseIds.denom)?.value);
    if(!n || !d) return null;
    const sameEl = document.getElementById(houseIds.same);
    let chamberThresholds = null;
    if(sameEl && !sameEl.checked) {
        chamberThresholds = {};
        thrActiveChambers().forEach(ch => {
            const ids = thrIds(prefix, ch);
            const cn = parseInt(document.getElementById(ids.numer)?.value);
            const cd = parseInt(document.getElementById(ids.denom)?.value);
            chamberThresholds[ch] = (cn && cd) ? { numer: cn, denom: cd } : { numer: n, denom: d };
        });
    }
    return { threshold: n / d, numer: n, denom: d, chamberThresholds };
}
// 표결 · 표시에 쓰는 원별 가결 기준
function billThresholdFor(bill, ch) { return HemiElection.legislation.thresholdFor(bill, ch); }
// 법안 카드용 기준 이름 — 원마다 다르면 "하원 3/5 · 상원 2/3"
function billThresholdLabel(bill) {
    const ct = bill?.chamberThresholds;
    if(ct) {
        const chambers = thrActiveChambers().filter(ch => ct[ch]);
        const labels = chambers.map(ch => getThresholdLabel(ct[ch].numer / ct[ch].denom, ct[ch].numer, ct[ch].denom));
        if(chambers.length > 1 && labels.some(l => l !== labels[0])) {
            return chambers.map((ch, i) => `${chamberDisplayName(ch)} ${labels[i]}`).join(' · ');
        }
    }
    return getThresholdLabel(bill?.threshold || 0.5, bill?.numer, bill?.denom);
}

function toggleCustomThreshold() {
    const sel = document.getElementById('newBillThreshold');
    const wrap = document.getElementById('customThresholdWrap');
    const isCustom = sel.value === 'custom';
    wrap.style.display = isCustom ? 'block' : 'none';
    if(isCustom && !wrap.children.length) renderCustomThresholdEditor('new', null);
    else if(isCustom) updateCustomThresholdPreview('new');
}

function getThresholdValue() {
    const sel = document.getElementById('newBillThreshold');
    if(sel.value !== 'custom') return parseFloat(sel.value) || 0.5;
    const n = parseInt(document.getElementById('customNumer').value);
    const d = parseInt(document.getElementById('customDenom').value);
    if(!n || !d || d === 0) return 0.5;
    return n / d;
}

function getThresholdLabel(threshold, numer, denom) {
    if(threshold >= 1.0) return i18n('sim.contentBill.11');
    if(Math.abs(threshold - 0.5) < 0.01) return i18n('sim.bill.7');
    if(Math.abs(threshold - 0.667) < 0.01) return i18n('sim.bill.8');
    if(numer && denom) return `${numer}/${denom}`;
    return `${Math.round(threshold*100)}%`;
}

function addBill() {
    const title = document.getElementById('newBillTitle').value.trim();
    const articles = legisReadArticles('newBillArticles');
    const content = articlesToText(articles);
    const kind = document.getElementById('newBillKind')?.value === 'constitution' ? 'constitution' : 'law';
    const threshold = getThresholdValue();
    const sel = document.getElementById('newBillThreshold');
    const isCustom = sel.value === 'custom';
    const custom = isCustom ? readCustomThreshold('new') : null;
    const numer = custom ? custom.numer : null;
    const denom = custom ? custom.denom : null;
    const chamberThresholds = custom ? custom.chamberThresholds : null;
    const tagsRaw = document.getElementById('newBillTags')?.value || '';
    const tags = tagsRaw.split(',').map(t => t.trim()).filter(t => t.length > 0);
    if(!title) { showCustomAlert(i18n('sim.bill.9')); return; }
    const amendedBill = viewState.amendmentSourceId ? simState.bills.find(b => b.id === viewState.amendmentSourceId) : null;
    const newBill = HemiElection.legislation.propose({
        id: 'b'+Date.now(), title, content, articles, kind, threshold, numer, denom, chamberThresholds, tags
    }, amendedBill, isCouncilVotingMode(), simState.committees);
    gameSession.send({type:'bill.add',bill:newBill});
    document.getElementById('newBillTitle').value = '';
    legisRenderArticleEditor('newBillArticles', []);
    const kindSel = document.getElementById('newBillKind'); if(kindSel) kindSel.value = 'law';
    if(kind === 'constitution') { const thrSel = document.getElementById('newBillThreshold'); if(thrSel) { thrSel.value = '0.5'; toggleCustomThreshold(); } }
    document.getElementById('newBillTags').value = '';
    viewState.amendmentSourceId = null;
    renderAmendmentBanner();
    renderBillList(); syncBillSelect();
}

// ── 개정안 발의 ──────────────────────────
function startAmendment(id) {
    const orig = simState.bills.find(b => b.id === id);
    if(!orig) return;
    if(getBillOverallStatus(orig) !== 'passed') { showCustomAlert(i18n('sim.bill.10')); return; }
    viewState.amendmentSourceId = id;
    switchSubTab('law', 'bill');
    document.getElementById('newBillTitle').value = orig.title + (" " + i18n('sim.bill.11'));
    legisRenderArticleEditor('newBillArticles', billArticles(orig));
    const kindSel = document.getElementById('newBillKind'); if(kindSel) kindSel.value = orig.kind === 'constitution' ? 'constitution' : 'law';
    document.getElementById('newBillTags').value = (orig.tags || []).join(', ');
    renderAmendmentBanner();
}

function cancelAmendment() {
    viewState.amendmentSourceId = null;
    renderAmendmentBanner();
}

function renderAmendmentBanner() {
    const banner = document.getElementById('amendmentBanner');
    const text = document.getElementById('amendmentBannerText');
    if(!banner || !text) return;
    const orig = viewState.amendmentSourceId ? simState.bills.find(b => b.id === viewState.amendmentSourceId) : null;
    if(!orig) { banner.classList.remove('show'); return; }
    text.innerHTML = `${escapeHtmlText(i18n('sim.bill.12'))}<br>${orig.title} ${escapeHtmlText(i18n('sim.bill.13', { v: orig.version || 1 }))}`;
    banner.classList.add('show');
}

function getAmendmentsOf(id) {
    return simState.bills.filter(b => b.parentBillId === id);
}

function removeBill(id) {
    if(!simState.bills.some(b => b.id === id)) return;
    const chamberSelected = simState.activeBillId === id;
    const councilSelected = simState.activeCouncilBillId === id;
    gameSession.send({type:'bill.remove',id});
    if(chamberSelected) { redrawAll(); updateVoteResults(); }
    if(councilSelected) renderCabinetDisplay();
    renderBillList();
    syncBillSelect();
}

// 법안의 상정 대상 (국회 / 국무회의) — 지정되지 않은 법안(구버전 세이브 포함)은 국회로 취급
function billTabledTo(bill) {
    return bill.tabledTo || 'parliament';
}

// 입법 > 상정 탭에서 법안을 국회 또는 국무회의로 상정 — 계엄령으로 의회가 정지된 동안은 국무회의만 선택 가능
function setBillTabledTo(id, dest) {
    if(!['parliament','council'].includes(dest)) return;
    const bill = simState.bills.find(b => b.id === id);
    if(!bill) return;
    if(dest === 'parliament' && isCouncilVotingMode()) { showCustomAlert(i18n('sim.bill.15')); return; }
    const leaving = simState.activeBillId === id && dest !== 'parliament';
    gameSession.send({type:'bill.route',id,destination:dest});
    if(leaving) { redrawAll(); updateVoteResults(); }
    renderBillList();
    syncBillSelect();
    renderCabinetDisplay();
}

function selectBillForVote(id) {
    const blocked = id ? legisPlenaryBlock(simState.bills.find(b => b.id === id)) : null;
    if(blocked) { showCustomAlert(blocked); syncBillSelect(); return; }
    if(anyVoteAnimRunning()) { syncBillSelect(); return; }
    clearVoteSortView();
    simState.activeBillId = id;
    simState.voteState = { house: {}, senate: {}, third: {} };
    renderBillList();
    renderActiveBillDisplay();
    redrawAll();
    updateVoteResults();
    elecUpdateLabels();
    updateConfirmButtons();
    renderBulkPartyList();
    const dateInput = document.getElementById('voteDateInput');
    if(dateInput) {
        const bill = simState.bills.find(b=>b.id===id);
        dateInput.value = billVoteDateInputValue(bill);
        refreshAutoDatePlaceholders();
    }
}

function updateVoteDate(val) {
    if(!simState.activeBillId) return;
    const bill = simState.bills.find(b=>b.id===simState.activeBillId);
    if(bill) { bill.voteDate = val.trim(); bill.voteDateAuto = !bill.voteDate; renderBillList(); renderArchiveList(); }
}

function renderActiveBillDisplay() {
    const el = document.getElementById('voteActiveBillDisplay');
    const sel = document.getElementById('voteSelectBill');
    if(!simState.activeBillId || !simState.bills.find(b=>b.id===simState.activeBillId)) {
        el.innerHTML = `<span style="color:#444; font-size:0.9rem;">${escapeHtmlText(i18n('sim.contentVote.2'))}</span>`;
        sel.value = '';
        return;
    }
    const bill = simState.bills.find(b=>b.id===simState.activeBillId);
    el.innerHTML = `
                <div style="color:var(--tno-gold); font-size:1rem; margin-bottom:3px;">${bill.title}</div>
                ${billBodyHtml(bill, 2)}
            `;
    sel.value = simState.activeBillId;
}

// 국무회의 탭 — 국무회의로 상정된 법안 심의 선택 (표결 탭의 selectBillForVote와 대응, cabinetCouncilVote 초기화)
function selectBillForCouncilVote(id) {
    simState.activeCouncilBillId = id;
    simState.cabinetCouncilVote = {};
    renderBillList();
    renderCouncilActiveBillDisplay();
    renderCabinetDisplay();
    const dateInput = document.getElementById('councilVoteDateInput');
    if(dateInput) {
        const bill = simState.bills.find(b=>b.id===id);
        dateInput.value = billVoteDateInputValue(bill);
        refreshAutoDatePlaceholders();
    }
}

function updateCouncilVoteDate(val) {
    if(!simState.activeCouncilBillId) return;
    const bill = simState.bills.find(b=>b.id===simState.activeCouncilBillId);
    if(bill) { bill.voteDate = val.trim(); bill.voteDateAuto = !bill.voteDate; renderBillList(); renderArchiveList(); }
}

function renderCouncilActiveBillDisplay() {
    const el = document.getElementById('councilActiveBillDisplay');
    const sel = document.getElementById('councilSelectBill');
    if(!el || !sel) return;
    if(!simState.activeCouncilBillId || !simState.bills.find(b=>b.id===simState.activeCouncilBillId)) {
        el.innerHTML = `<span style="color:#444; font-size:0.9rem;">${escapeHtmlText(i18n('sim.contentVote.2'))}</span>`;
        sel.value = '';
        return;
    }
    const bill = simState.bills.find(b=>b.id===simState.activeCouncilBillId);
    el.innerHTML = `
                <div style="color:var(--tno-gold); font-size:1rem; margin-bottom:3px;">${bill.title}</div>
                ${billBodyHtml(bill, 2)}
            `;
    sel.value = simState.activeCouncilBillId;
}

// 방금 결론 난 법안은 화면을 떠날 때까지 결과를 보여 준다 — 그동안 고르기 칸이 비어 보이지 않게 그 법안을 목록에 더해 둔다
function keepDecidedOption(sel, id) {
    const bill = id && simState.bills.find(b => b.id === id);
    if(bill && ![...sel.options].some(o => o.value === String(id))) sel.appendChild(new Option(bill.title + getBillStatusSuffix(bill), id));
    sel.value = bill ? id : '';
}
function syncBillSelect() {
    const sel = document.getElementById('voteSelectBill');
    if(sel) {
        sel.innerHTML = `<option value="">${escapeHtmlText(i18n('sim.contentVote.3'))}</option>`;
        simState.bills.filter(b => getBillOverallStatus(b) === 'pending' && billTabledTo(b) === 'parliament').forEach(b => {
            const opt = document.createElement('option');
            opt.value = b.id;
            const block = legisPlenaryBlock(b);
            opt.textContent = b.title + getBillStatusSuffix(b) + (block ? (" " + i18n('sim.bill.16')) : '');
            if(block) opt.disabled = true;
            sel.appendChild(opt);
        });
        keepDecidedOption(sel, simState.activeBillId);
        renderActiveBillDisplay();
    }
    // 제출 탭의 "기존 법안 수정" 드롭다운도 함께 동기화 (대기 중인 법안만 수정 가능, 상정 대상 무관)
    const editSel = document.getElementById('editBillSelect');
    if(editSel) {
        const prevEdit = editSel.value;
        editSel.innerHTML = `<option value="">${escapeHtmlText(i18n('sim.contentBill.15'))}</option>`;
        simState.bills.filter(b => getBillOverallStatus(b) === 'pending').forEach(b => {
            const opt = document.createElement('option');
            opt.value = b.id;
            opt.textContent = b.title + getBillStatusSuffix(b);
            editSel.appendChild(opt);
        });
        if(simState.bills.find(b=>b.id===prevEdit)) editSel.value = prevEdit;
    }
    syncCouncilBillSelect();
}

// 국무회의 탭 — 국무회의로 상정된 대기 중인 법안만 드롭다운에 표시
function syncCouncilBillSelect() {
    const sel = document.getElementById('councilSelectBill');
    if(!sel) return;
    sel.innerHTML = `<option value="">${escapeHtmlText(i18n('sim.contentVote.3'))}</option>`;
    simState.bills.filter(b => getBillOverallStatus(b) === 'pending' && billTabledTo(b) === 'council').forEach(b => {
        const opt = document.createElement('option');
        opt.value = b.id;
        opt.textContent = b.title + getBillStatusSuffix(b);
        sel.appendChild(opt);
    });
    keepDecidedOption(sel, simState.activeCouncilBillId);
    renderCouncilActiveBillDisplay();
}

// ── 기존 법안 수정 (제출 탭) ──────────────
viewState.editingBillId = null;
function selectBillForEdit(id) {
    viewState.editingBillId = id || null;
    const form = document.getElementById('editBillForm');
    if(!viewState.editingBillId) { form.style.display = 'none'; return; }
    const bill = simState.bills.find(b=>b.id===viewState.editingBillId);
    if(!bill) { form.style.display = 'none'; return; }
    form.style.display = 'block';
    document.getElementById('editBillTitle').value = bill.title || '';
    legisRenderArticleEditor('editBillArticles', billArticles(bill));
    document.getElementById('editBillTags').value = (bill.tags||[]).join(', ');
    const isCustom = bill.numer && bill.denom;
    const threshSel = document.getElementById('editBillThreshold');
    threshSel.value = isCustom ? 'custom' : String(bill.threshold ?? 0.5);
    renderCustomThresholdEditor('edit', isCustom ? bill : null);
    toggleEditCustomThreshold();
}

function toggleEditCustomThreshold() {
    const sel = document.getElementById('editBillThreshold');
    const wrap = document.getElementById('editCustomThresholdWrap');
    const isCustom = sel.value === 'custom';
    wrap.style.display = isCustom ? 'block' : 'none';
    if(isCustom && !wrap.children.length) renderCustomThresholdEditor('edit', null);
    else if(isCustom) updateCustomThresholdPreview('edit');
}

function saveEditBill() {
    if(!viewState.editingBillId) return;
    const bill = simState.bills.find(b=>b.id===viewState.editingBillId);
    if(!bill) return;
    const title = document.getElementById('editBillTitle').value.trim();
    if(!title) { showCustomAlert(i18n('sim.bill.9')); return; }
    bill.title = title;
    bill.articles = legisReadArticles('editBillArticles');
    bill.content = articlesToText(bill.articles);
    const tagsRaw = document.getElementById('editBillTags')?.value || '';
    bill.tags = tagsRaw.split(',').map(t=>t.trim()).filter(t=>t.length>0);
    const threshSel = document.getElementById('editBillThreshold');
    const isCustom = threshSel.value === 'custom';
    if(isCustom) {
        const custom = readCustomThreshold('edit');
        if(custom) { bill.threshold = custom.threshold; bill.numer = custom.numer; bill.denom = custom.denom; bill.chamberThresholds = custom.chamberThresholds; }
    } else {
        bill.threshold = parseFloat(threshSel.value) || 0.5;
        bill.numer = null; bill.denom = null; bill.chamberThresholds = null;
    }
    renderBillList(); renderArchiveList(); syncBillSelect(); renderActiveBillDisplay();
    // 저장 후 "-- 수정할 법안 선택 --" 상태로 초기화
    viewState.editingBillId = null;
    const editSel = document.getElementById('editBillSelect');
    if(editSel) editSel.value = '';
    const editForm = document.getElementById('editBillForm');
    if(editForm) editForm.style.display = 'none';
    showCustomAlert(i18n('sim.bill.17'));
}
