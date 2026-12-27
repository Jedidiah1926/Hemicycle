function getBillStatusSuffix(b) {
    const isBi = hasSenateChamber();
    const isTri = hasThirdChamber();
    const parts = [];
    if(b.houseStatus !== 'pending') parts.push(b.houseStatus === 'pass' ? i18n('sim.bill.18') : i18n('sim.bill.19'));
    if(isBi && b.senateStatus !== 'pending' && b.senateStatus !== 'skip') parts.push(b.senateStatus === 'pass' ? i18n('sim.bill.20') : i18n('sim.bill.21'));
    if(isTri && b.thirdStatus !== 'pending' && b.thirdStatus !== 'skip') parts.push(b.thirdStatus === 'pass' ? i18n('sim.bill.22') : i18n('sim.bill.23'));
    return parts.length ? ' [' + parts.join(' ') + ']' : '';
}

function getBillOverallStatus(bill) {
    return HemiElection.legislation.status(bill, thrActiveChambers(), simState.vetoHolder);
}

function vetoHolderLabel() {
    return simState.vetoHolder === 'president' ? effRoleLabel('president') : simState.vetoHolder === 'pm' ? effRoleLabel('pm') : simState.vetoHolder === 'cabinet' ? i18n('sim.contentSystem.9') : '';
}

function signBill(id) {
    const bill = simState.bills.find(b => b.id === id);
    if(!bill) return;
    gameSession.send({type:'bill.decide',id,decision:'signed'});
    renderArchiveList(); renderSignList(); renderLawPipeline();
}

function vetoBill(id) {
    const bill = simState.bills.find(b => b.id === id);
    if(!bill) return;
    showCustomConfirm(i18n('sim.bill.24', { vetoHolderLabel: vetoHolderLabel() }), () => {
        if(!simState.bills.includes(bill)) return;
        gameSession.send({type:'bill.decide',id,decision:'vetoed'});
        renderArchiveList(); renderSignList(); renderLawPipeline();
    });
}

// 법안 카드 공통 배지 생성
function buildBillBadges(bill) {
    const isBi = hasSenateChamber();
    const isTri = hasThirdChamber();
    const overall = getBillOverallStatus(bill);
    const overallCfg = {
        passed: ['passed', i18n('sim.bill.25')],
        failed: ['failed', i18n('sim.bill.26')],
        vetoed: ['failed', i18n('sim.bill.27', { vetoHolderLabel: vetoHolderLabel() })],
        awaiting_veto: ['pending', i18n('sim.bill.28', { vetoHolderLabel: vetoHolderLabel() })],
        pending: ['pending', i18n('sim.bill.29')],
    };
    const [oc, ol] = overallCfg[overall];

    // 각 줄(전체 상태 / 의원실별 상태)을 별도 행으로 쌓아 줄바꿈이 항상 깔끔하게 되도록 구성
    const rows = [];

    let overallRow = `<span class="bill-status-badge ${oc}">${ol}</span>`;
    if(bill.kind === 'constitution') overallRow += `<span class="bill-version-badge bill-kind-cons">${escapeHtmlText(i18n('sim.contentBill.3'))}</span>`;
    if(bill.voteDate) overallRow += `<span style="color:#666;font-size:0.75rem;">📅 ${bill.voteDate}</span>`;
    rows.push(overallRow);
    // 상임위원회 심사 상태
    const billCommittee = billTabledTo(bill) === 'parliament' && bill.committeeId ? committeeById(bill.committeeId) : null;
    if(billCommittee) {
        const cv = bill.committeeVote;
        const cls = bill.committeeStatus === 'pass' ? 'house-pass' : bill.committeeStatus === 'fail' ? 'house-fail' : 'pending';
        const lbl = bill.committeeStatus === 'pass' ? i18n('sim.bill.30') : bill.committeeStatus === 'fail' ? i18n('sim.bill.31') : i18n('sim.bill.32');
        rows.push(`<span class="bill-status-badge ${cls}">${escapeHtmlText(billCommittee.name)} ${lbl}</span>${cv ? `<span style="color:#555; font-size:0.75rem;">${escapeHtmlText(i18n('sim.bill.33'))}${cv.yea}${escapeHtmlText(i18n('sim.bill.34'))}${cv.nay}${escapeHtmlText(i18n('sim.bill.35'))}${cv.abs})</span>` : ''}`);
    }

    if(billTabledTo(bill) === 'council' && bill.houseStatus !== 'pending') {
        // 국무회의로 상정된 법안은 국회/상원 대신 [국무회의 ✔가결/✘부결]로 표시
        const councilVote = [...(bill.voteHistory||[])].reverse().find(h => h.chamber === 'cabinetCouncil');
        let row = `<span class="bill-status-badge ${bill.houseStatus==='pass'?'house-pass':'house-fail'}">${escapeHtmlText(i18n('sim.mainContentCabinet.6'))} ${bill.houseStatus==='pass'?escapeHtmlText(i18n('sim.bill.36')):escapeHtmlText(i18n('sim.bill.31'))}</span>`;
        if(councilVote) row += `<span style="color:#555; font-size:0.75rem;">${escapeHtmlText(i18n('sim.bill.33'))}${councilVote.yea}${escapeHtmlText(i18n('sim.bill.34'))}${councilVote.nay}${escapeHtmlText(i18n('sim.bill.35'))}${councilVote.abs})</span>`;
        rows.push(row);
    } else {
        if(bill.houseStatus !== 'pending') {
            const hName = document.getElementById('houseNameInput')?.value || i18n('sim.contentSettings.5');
            let row = `<span class="bill-status-badge ${bill.houseStatus==='pass'?'house-pass':'house-fail'}">${hName} ${bill.houseStatus==='pass'?i18n('sim.bill.36'):i18n('sim.bill.31')}</span>`;
            if(bill.houseVote) row += `<span style="color:#555; font-size:0.75rem;">${escapeHtmlText(i18n('sim.bill.33'))}${bill.houseVote.yea}${escapeHtmlText(i18n('sim.bill.34'))}${bill.houseVote.nay}${escapeHtmlText(i18n('sim.bill.35'))}${bill.houseVote.abs})</span>`;
            rows.push(row);
        }
        if(isBi && bill.senateStatus !== 'pending' && bill.senateStatus !== 'skip') {
            const sName = document.getElementById('senateNameInput')?.value || i18n('sim.contentSettings.6');
            let row = `<span class="bill-status-badge ${bill.senateStatus==='pass'?'senate-pass':'senate-fail'}">${sName} ${bill.senateStatus==='pass'?i18n('sim.bill.36'):i18n('sim.bill.31')}</span>`;
            if(bill.senateVote) row += `<span style="color:#555; font-size:0.75rem;">${escapeHtmlText(i18n('sim.bill.33'))}${bill.senateVote.yea}${escapeHtmlText(i18n('sim.bill.34'))}${bill.senateVote.nay}${escapeHtmlText(i18n('sim.bill.35'))}${bill.senateVote.abs})</span>`;
            rows.push(row);
        }
        if(isBi && bill.senateStatus === 'skip') {
            const sName = document.getElementById('senateNameInput')?.value || i18n('sim.contentSettings.6');
            rows.push(`<span class="bill-status-badge senate-fail">${sName} ${escapeHtmlText(i18n('sim.bill.37'))}</span>`);
        }
        if(isTri && bill.thirdStatus !== 'pending' && bill.thirdStatus !== 'skip') {
            const tName = document.getElementById('thirdNameInput')?.value || i18n('sim.contentSettings.7');
            let row = `<span class="bill-status-badge ${bill.thirdStatus==='pass'?'third-pass':'third-fail'}">${tName} ${bill.thirdStatus==='pass'?i18n('sim.bill.36'):i18n('sim.bill.31')}</span>`;
            if(bill.thirdVote) row += `<span style="color:#555; font-size:0.75rem;">${escapeHtmlText(i18n('sim.bill.33'))}${bill.thirdVote.yea}${escapeHtmlText(i18n('sim.bill.34'))}${bill.thirdVote.nay}${escapeHtmlText(i18n('sim.bill.35'))}${bill.thirdVote.abs})</span>`;
            rows.push(row);
        }
        if(isTri && bill.thirdStatus === 'skip') {
            const tName = document.getElementById('thirdNameInput')?.value || i18n('sim.contentSettings.7');
            rows.push(`<span class="bill-status-badge third-fail">${tName} ${escapeHtmlText(i18n('sim.bill.37'))}</span>`);
        }
    }
    if((bill.version || 1) > 1 || bill.isAmendment) {
        let row = '';
        if((bill.version || 1) > 1) row += `<span class="bill-version-badge">${escapeHtmlText(i18n('sim.bill.38', { v: bill.version }))}</span>`;
        if(bill.isAmendment) {
            const orig = simState.bills.find(b => b.id === bill.parentBillId);
            row += `<span class="bill-version-badge" title="${escapeHtmlText(i18n('sim.bill.40'))}">${escapeHtmlText(i18n('sim.bill.41'))} ${orig ? orig.title : escapeHtmlText(i18n('sim.bill.42'))}</span>`;
        }
        rows.push(row);
    }

    return rows.map(r => `<div style="display:flex; align-items:center; gap:6px; width:100%;">${r}</div>`).join('');
}

// 법안 세부 표결 기록(타임라인) + 개정안 목록 HTML — 실제 표결 결과 패널과 동일한 막대그래프로 표시
// 표결 한 번의 결과 (법안 세부 기록 · 입법 › 표결 기록의 원 · 위원회별 보기)
function voteChamberLabel(ch, h) {
    return ch === 'committee' ? (h?.committeeName || i18n('sim.bill.43'))
        : ch === 'cabinetCouncil' ? i18n('sim.mainContentCabinet.6')
        : ch === 'senate' ? (document.getElementById('senateNameInput')?.value || i18n('sim.contentSettings.6'))
        : ch === 'third' ? (document.getElementById('thirdNameInput')?.value || i18n('sim.contentSettings.7'))
        : (document.getElementById('houseNameInput')?.value || i18n('sim.contentSettings.5'));
}
function voteHistoryRowHtml(h) {
    if(h.result === 'skip') return `<div class="vote-verdict verdict-pending" style="margin:6px 0;">⊘ ${voteChamberLabel(h.chamber, h)} ${escapeHtmlText(i18n('sim.bill.37'))}</div>`;
    const total = h.total || 1;
    const none = Math.max(0, total - h.yea - h.nay - h.abs);
    const threshold = h.threshold ?? 0.5;
    const threshPct = Math.min(threshold * 100, 100).toFixed(1);
    const threshLabel = getThresholdLabel(threshold, h.numer, h.denom);
    const dateStr = h.date ? ` · ${h.date}` : '';
    return `
                <div class="vote-result-wrap" style="margin-top:8px; padding:8px;">
                    <div class="vote-result-title">[ ${voteChamberLabel(h.chamber, h)} ${h.chamber === 'committee' ? escapeHtmlText(i18n('sim.bill.44')) : escapeHtmlText(i18n('sim.mainContentLaw.4'))} ${escapeHtmlText(i18n('sim.bill.45'))}${dateStr}</div>
                    <div class="vote-bar-outer">
                        <div class="vote-bar-yea" style="width:${(h.yea/total*100).toFixed(1)}%"></div>
                        <div class="vote-bar-nay" style="width:${(h.nay/total*100).toFixed(1)}%"></div>
                        <div class="vote-bar-abs" style="width:${(h.abs/total*100).toFixed(1)}%"></div>
                        <div class="vote-bar-none" style="width:${(none/total*100).toFixed(1)}%"></div>
                        <div style="position:absolute; left:${threshPct}%; top:0; bottom:0; width:2px; background:var(--tno-gold); box-shadow:0 0 5px var(--tno-gold); z-index:2;"></div>
                        <div style="position:absolute; left:${threshPct}%; top:-18px; transform:translateX(-50%); font-size:0.72rem; color:var(--tno-gold); white-space:nowrap; font-family:'NeoDunggeunmo','VT323',monospace;">${threshLabel} (${h.required}${escapeHtmlText(i18n('sim.bill.46'))}</div>
                    </div>
                    <div class="vote-counts">
                        <span class="vc-yea">${escapeHtmlText(i18n('sim.contentVote.23'))} <b>${h.yea}</b></span>
                        <span class="vc-nay">${escapeHtmlText(i18n('sim.contentVote.24'))} <b>${h.nay}</b></span>
                        <span class="vc-abs">${escapeHtmlText(i18n('sim.contentVote.25'))} <b>${h.abs}</b></span>
                        <span class="vc-none">${escapeHtmlText(i18n('sim.contentVote.26'))} <b>${none}</b></span>
                    </div>
                    <div class="vote-verdict ${h.result==='pass'?'verdict-pass':'verdict-fail'}">${h.result==='pass'?escapeHtmlText(i18n('sim.bill.47')):escapeHtmlText(i18n('sim.bill.48'))}</div>
                </div>`;
}
function buildBillHistoryHtml(bill) {
    const history = bill.voteHistory || [];
    const historyRows = history.length === 0
        ? `<div style="color:#444;">${escapeHtmlText(i18n('sim.bill.49'))}</div>`
        : history.map(voteHistoryRowHtml).join('');

    const amendments = getAmendmentsOf(bill.id);
    const amendmentRows = amendments.length === 0 ? '' : `
                <div style="margin-top:6px; padding-top:6px; border-top:1px dotted #1a1a1a;">
                    <div style="color:#666; margin-bottom:2px;">${escapeHtmlText(i18n('sim.bill.50'))}${amendments.length}${escapeHtmlText(i18n('sim.bill.51'))}</div>
                    ${amendments.map(a => `<div class="bill-history-entry">${escapeHtmlText(i18n('sim.bill.52', { v: a.version }))} ${a.title} [${buildBillBadges(a).replace(/<[^>]+>/g,' ').trim() || escapeHtmlText(i18n('sim.bill.29'))}]</div>`).join('')}
                </div>`;

    return `<div class="bill-history" id="billHistory-${bill.id}">${historyRows}${amendmentRows}</div>`;
}

function toggleBillHistory(id) {
    const el = document.getElementById('billHistory-' + id);
    if(el) el.classList.toggle('open');
}

// ===== 태그 헬퍼 =====
function getAllTags(billSet) {
    const set = new Set();
    billSet.forEach(b => (b.tags||[]).forEach(t => set.add(t)));
    return [...set].sort();
}

function renderTagFilter(containerId, tags, activeTag, onToggle) {
    const el = document.getElementById(containerId);
    if(!el) return;
    if(tags.length === 0) { el.innerHTML = ''; return; }
    el.innerHTML = tags.map(t =>
        `<span class="tag-badge ${activeTag===t?'active':''}" onclick="(${onToggle})('${t}')"># ${t}</span>`
    ).join('');
}

function billMatchesFilter(bill, query, tagFilter) {
    const q = query?.toLowerCase() || '';
    if(tagFilter && !(bill.tags||[]).includes(tagFilter)) return false;
    if(q) {
        return bill.title.toLowerCase().includes(q)
            || (bill.content||'').toLowerCase().includes(q)
            || (bill.tags||[]).some(t => t.toLowerCase().includes(q));
    }
    return true;
}

// 기록 탭 전용 — 결과별 필터('rejected'는 부결/거부권 행사를 하나로 묶음)
function billMatchesStatusFilter(bill, statusFilter) {
    if(!statusFilter) return true;
    const overall = getBillOverallStatus(bill);
    if(statusFilter === 'rejected') return overall === 'failed' || overall === 'vetoed';
    return overall === statusFilter;
}
function toggleArchiveStatusFilter(key, scope = 'law') {
    const sc = ARCHIVE_SCOPES[scope];
    sc.set('status', sc.get().status === key ? null : key);
    renderArchiveList(scope);
}
function renderArchiveStatusFilter(done, scope = 'law') {
    const sc = ARCHIVE_SCOPES[scope];
    const el = document.getElementById(sc.status);
    if(!el) return;
    const activeStatus = sc.get().status;
    const options = [
        { key: 'passed', label: i18n('sim.bill.47') },
        { key: 'rejected', label: i18n('sim.bill.53') },
        { key: 'awaiting_veto', label: i18n('sim.bill.54') },
    ].filter(o => done.some(b => billMatchesStatusFilter(b, o.key)));
    if(options.length === 0) { el.innerHTML = ''; return; }
    el.innerHTML = options.map(o =>
        `<span class="tag-badge ${activeStatus===o.key?'active':''}" onclick="toggleArchiveStatusFilter('${o.key}','${scope}')">${o.label}</span>`
    ).join('');
}

function buildTagHtml(bill) {
    if(!bill.tags || bill.tags.length === 0) return '';
    return bill.tags.map(t => `<span class="tag-badge" style="cursor:default;"># ${t}</span>`).join('');
}

// 법안 제출 탭 — 대기 중인 법안만 + 검색/태그 필터
function renderBillList() {
    renderLawPipeline();
    const container = document.getElementById('billList');
    if(!container) return;
    const query = document.getElementById('billSearchInput')?.value || '';
    const pending = simState.bills.filter(b => getBillOverallStatus(b) === 'pending');

    // 태그 필터 바 렌더
    const allTags = getAllTags(pending);
    renderTagFilter('billTagFilter', allTags, viewState.activeBillTagFilter, (t) => {
        viewState.activeBillTagFilter = viewState.activeBillTagFilter === t ? null : t;
        renderBillList();
    });

    const filtered = pending.filter(b => billMatchesFilter(b, query, viewState.activeBillTagFilter));

    if(pending.length === 0) {
        container.innerHTML = `<div style="color:#333; text-align:center; padding:20px; border:1px dashed #222;">${escapeHtmlText(i18n('sim.bill.55'))}</div>`;
        return;
    }
    if(filtered.length === 0) {
        container.innerHTML = `<div style="color:#444; text-align:center; padding:16px; border:1px dashed #222;">${escapeHtmlText(i18n('sim.bill.56'))}</div>`;
        return;
    }

    container.innerHTML = '';
    filtered.forEach(bill => {
        const dest = billTabledTo(bill);
        const isActive = dest === 'council' ? bill.id === simState.activeCouncilBillId : bill.id === simState.activeBillId;
        const thLabel = billThresholdLabel(bill);
        const suspended = isCouncilVotingMode();
        // 선택된 상정 대상은 색이 채워진 강조 스타일로, 선택되지 않은 쪽은 흐린 회색으로 — 한눈에 구분되도록
        const routeBtn = (d, txt, color) => {
            const disabled = d === 'parliament' && suspended;
            const selected = dest === d;
            const style = selected
                ? `border-color:${color};color:${color};background:color-mix(in srgb, ${color} 15%, transparent);box-shadow:0 0 6px color-mix(in srgb, ${color} 50%, transparent);text-shadow:0 0 4px ${color};font-weight:bold;`
                : `border-color:#333;color:#555;background:transparent;`;
            return `<button type="button" class="bill-route-btn${selected ? ' on' : ''}" style="${style}${disabled?'opacity:0.4;cursor:not-allowed;':''}" ${disabled?`disabled title="${escapeHtmlText(i18n('sim.bill.57'))}"`:''} onclick="setBillTabledTo('${bill.id}','${d}')">${selected?'✔ ':''}${txt}</button>`;
        };
        const selectAction = dest === 'council'
            ? `selectBillForCouncilVote('${bill.id}'); switchSubTab('cabinet','council');`
            : `selectBillForVote('${bill.id}'); switchTab('vote');`;
        // 소관 상임위원회 — 본회의(국회)로 올릴 법안만. 심사가 끝나기 전에는 본회의 심의를 고를 수 없다
        const block = legisPlenaryBlock(bill);
        const cmLocked = bill.committeeStatus === 'pass' || bill.committeeStatus === 'fail';
        const committeeRow = dest === 'parliament' && simState.committees.length ? `
                    <span class="bill-route-label">${escapeHtmlText(i18n('sim.bill.58'))}</span>
                    <div class="bill-route-val">
                        <select class="bill-committee-select" ${cmLocked ? 'disabled' : ''} onclick="event.stopPropagation()" onchange="setBillCommittee('${bill.id}', this.value)">
                            <option value="">${escapeHtmlText(i18n('sim.bill.59'))}</option>
                            ${simState.committees.map(c => `<option value="${c.id}" ${bill.committeeId === c.id ? 'selected' : ''}>${escapeHtmlText(c.name)}</option>`).join('')}
                        </select>
                        ${bill.committeeStatus === 'pending' && committeeById(bill.committeeId) ? `<button class="bill-select-btn" style="margin-left:0;" onclick="event.stopPropagation(); switchSubTab('law','committee');">${escapeHtmlText(i18n('sim.bill.60'))}</button>` : ''}
                    </div>` : '';
        const div = document.createElement('div');
        div.className = 'bill-card' + (isActive ? ' selected' : '');
        div.innerHTML = `
                    <div class="bill-card-title">
                        ${isActive ? `<span style="color:var(--tno-neon); font-size:0.8rem;">${escapeHtmlText(i18n('sim.bill.61'))}</span>` : ''}
                        ${bill.title}
                    </div>
                    ${billBodyHtml(bill, 3)}
                    <div style="margin-top:4px;">${buildTagHtml(bill)}</div>
                    <div class="bill-route-grid">
                        <span class="bill-route-label">${escapeHtmlText(i18n('sim.bill.62'))}</span>
                        <div class="bill-route-val"><span class="bill-route-seg">${routeBtn('parliament', escapeHtmlText(i18n('sim.contentDate.12')), 'var(--tno-gold)')}${routeBtn('council', escapeHtmlText(i18n('sim.mainContentCabinet.6')), 'var(--tno-alert)')}</span></div>
                        ${committeeRow}
                    </div>
                    <div class="bill-card-footer">
                        ${buildBillBadges(bill)}
                        <span style="color:#555; font-size:0.75rem; margin-left:4px;">[${thLabel}]</span>
                        ${(bill.voteHistory||[]).length > 0 ? `<span class="bill-history-toggle" onclick="event.stopPropagation(); toggleBillHistory('${bill.id}')">${escapeHtmlText(i18n('sim.bill.63'))}</span>` : ''}
                        <div style="margin-left:auto; display:flex; gap:5px;">
                            ${!isActive ? (block ? `<button class="bill-select-btn" disabled style="opacity:0.4;cursor:not-allowed;" title="${escapeHtmlText(block)}">${escapeHtmlText(i18n('sim.bill.64'))}</button>` : `<button class="bill-select-btn" onclick="${selectAction}">${escapeHtmlText(i18n('sim.bill.65'))}</button>`) : ''}
                            <button class="bill-remove-btn" onclick="removeBill('${bill.id}')">${escapeHtmlText(i18n('common.delete'))}</button>
                        </div>
                    </div>
                    ${(bill.voteHistory||[]).length > 0 ? buildBillHistoryHtml(bill) : ''}
                `;
        container.appendChild(div);
    });
}

// 기록 탭 — 가결/부결 완료 법안만 + 검색/태그 필터
// 기록 목록 — scope: 'law'(입법 > 기록, 의회가 의결한 법안) | 'council'(내각 > 기록, 국무회의가 의결한 법안), 없으면 둘 다
function renderArchiveList(scope) {
    if(!scope) { renderArchiveList('law'); renderArchiveList('council'); return; }
    legisApplyEnactments(); // 가결된 헌법 개정안을 헌법에 반영
    const sc = ARCHIVE_SCOPES[scope];
    const container = document.getElementById(sc.list);
    if(!container) return;
    const query = document.getElementById(sc.search)?.value || '';
    const done = [...simState.bills.filter(b => getBillOverallStatus(b) !== 'pending' && sc.include(b))].reverse();
    const { tag: activeTag, status: activeStatus } = sc.get();
    // 입법 › 표결 기록: 원 · 위원회를 고르면 그곳의 표결(위원회 심사)을 하나씩 (js/legis.js)
    if(scope === 'law' && typeof renderArchiveBodyFilter === 'function') {
        renderArchiveBodyFilter();
        if(viewState.archiveBody) { renderArchiveBodyList(container, sc, query, activeTag); return; }
    }

    // 결과별 필터 + 태그 필터 바 렌더
    renderArchiveStatusFilter(done, scope);
    const allTags = getAllTags(done);
    renderTagFilter(sc.tags, allTags, activeTag, (t) => {
        sc.set('tag', sc.get().tag === t ? null : t);
        renderArchiveList(scope);
    });

    const filtered = done.filter(b => billMatchesStatusFilter(b, activeStatus) && billMatchesFilter(b, query, activeTag));

    if(done.length === 0) {
        container.innerHTML = `<div style="color:#333; text-align:center; padding:20px; border:1px dashed #222;">${scope === 'council' ? i18n('sim.bill.66') : i18n('sim.bill.67')}</div>`;
        return;
    }
    if(filtered.length === 0) {
        container.innerHTML = `<div style="color:#444; text-align:center; padding:16px; border:1px dashed #222;">${escapeHtmlText(i18n('sim.bill.56'))}</div>`;
        return;
    }

    container.innerHTML = '';
    filtered.forEach(bill => {
        const overall = getBillOverallStatus(bill);
        const thLabel = billThresholdLabel(bill);
        const div = document.createElement('div');
        div.className = 'bill-card';
        div.style.borderLeftColor = (overall === 'passed') ? 'var(--vote-yea)' : (overall === 'awaiting_veto') ? 'var(--tno-gold)' : 'var(--vote-nay)';
        div.innerHTML = `
                    <div class="bill-card-title">${bill.title}</div>
                    ${billBodyHtml(bill, 3)}
                    <div style="margin-top:4px;">${buildTagHtml(bill)}</div>
                    <div class="bill-card-footer">
                        ${buildBillBadges(bill)}
                        <span style="color:#555; font-size:0.75rem; margin-left:4px;">[${thLabel}]</span>
                        <span class="bill-history-toggle" onclick="event.stopPropagation(); toggleBillHistory('${bill.id}')">${escapeHtmlText(i18n('sim.bill.63'))}</span>
                        <div style="display:flex; gap:5px;">
                            ${overall === 'awaiting_veto' ? `<button class="bill-amend-btn" onclick="switchSubTab('cabinet','sign')" title="${escapeHtmlText(i18n('sim.bill.68'))}">${escapeHtmlText(i18n('sim.bill.69'))}</button>` : ''}
                            ${overall === 'passed' ? (bill.kind === 'constitution'
                        ? `<button class="bill-amend-btn" onclick="switchSubTab('law','constitution')">${escapeHtmlText(i18n('sim.bill.70'))}</button>`
                        : `<button class="bill-amend-btn" onclick="startAmendment('${bill.id}')">${escapeHtmlText(i18n('sim.bill.71'))}</button>`) : ''}
                            <button class="bill-remove-btn" onclick="removeBill('${bill.id}')">${escapeHtmlText(i18n('common.delete'))}</button>
                        </div>
                    </div>
                    ${buildBillHistoryHtml(bill)}
                `;
        container.appendChild(div);
    });
}
