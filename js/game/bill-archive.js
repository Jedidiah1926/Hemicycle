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

    const badge = (kind, label, title) => ({kind, label, title});
    const rows = [[badge('bill-status-badge ' + oc, ol)]];
    if (bill.kind === 'constitution') rows[0].push(badge('bill-version-badge bill-kind-cons', i18n('sim.contentBill.3')));
    if (bill.voteDate) rows[0].push(badge('', '📅 ' + bill.voteDate));
    function result(chamber, status, vote, committee) {
        const pass = status === 'pass', pending = committee && !pass && status !== 'fail';
        const kind = pending ? 'pending' : (committee || chamber === 'cabinetCouncil' ? 'house' : chamber) + (pass ? '-pass' : '-fail');
        const label = pending ? 32 : pass ? (committee ? 30 : 36) : status === 'skip' ? 37 : 31;
        const row = [badge('bill-status-badge ' + kind, (committee ? committee.name : voteChamberLabel(chamber)) + ' ' + i18n('sim.bill.' + label))];
        if (vote && status !== 'skip') row.push(badge('', i18n('sim.bill.33') + vote.yea + i18n('sim.bill.34') + vote.nay + i18n('sim.bill.35') + vote.abs + ')'));
        rows.push(row);
    }
    const route = billTabledTo(bill);
    const committee = route === 'parliament' && bill.committeeId && committeeById(bill.committeeId);
    if (committee) result('committee', bill.committeeStatus, bill.committeeVote, committee);
    if (route === 'council' && bill.houseStatus !== 'pending') {
        result('cabinetCouncil', bill.houseStatus, [...(bill.voteHistory || [])].reverse().find(h => h.chamber === 'cabinetCouncil'));
    } else {
        for (const ch of ['house', ...(isBi ? ['senate'] : []), ...(isTri ? ['third'] : [])]) {
            if (bill[ch+'Status'] !== 'pending') result(ch, bill[ch+'Status'], bill[ch+'Vote']);
        }
    }
    const versions = [];
    if (bill.version > 1) versions.push(badge('bill-version-badge', i18n('sim.bill.38', {v:bill.version})));
    if (bill.isAmendment) {
        const orig = simState.bills.find(b => b.id === bill.parentBillId);
        versions.push(badge('bill-version-badge', i18n('sim.bill.41') + ' ' + (orig ? orig.title : i18n('sim.bill.42')), i18n('sim.bill.40')));
    }
    if (versions.length) rows.push(versions);
    return rows;
}

function voteChamberLabel(ch, h) {
    return ch === 'committee' ? (h?.committeeName || i18n('sim.bill.43'))
        : ch === 'cabinetCouncil' ? i18n('sim.mainContentCabinet.6')
        : ch === 'senate' ? (document.getElementById('senateNameInput')?.value || i18n('sim.contentSettings.6'))
        : ch === 'third' ? (document.getElementById('thirdNameInput')?.value || i18n('sim.contentSettings.7'))
        : (document.getElementById('houseNameInput')?.value || i18n('sim.contentSettings.5'));
}
function voteData(h) {
    return { ...h, label: voteChamberLabel(h.chamber, h),
        limit: h.result === 'skip' ? '' : getThresholdLabel(h.threshold ?? 0.5, h.numer, h.denom) };
}
function billCardModel(bill, mode, event) {
    const id = bill.id, route = billTabledTo(bill), overall = getBillOverallStatus(bill);
    const active = mode === 'pending' && id === (route === 'council' ? simState.activeCouncilBillId : simState.activeBillId);
    const history = event ? [] : (bill.voteHistory || []).map(voteData);
    const amendments = event || (mode === 'pending' && !history.length) ? [] : getAmendmentsOf(id).map(a => {
        const badges = buildBillBadges(a).flat().map(b => b.label).join(' ');
        return i18n('sim.bill.52', {v:a.version}) + ' ' + a.title + ' [' + badges + ']';
    });
    return {
        bill: { id, title: bill.title, tags: bill.tags, kind: bill.kind, version: bill.version,
            articles: event ? [] : billArticles(bill), committeeId: bill.committeeId },
        badges: buildBillBadges(bill), history, amendments, active, route, overall,
        threshold: billThresholdLabel(bill), event: event && voteData(event),
        block: mode === 'pending' ? legisPlenaryBlock(bill) : '',
        locked: ['pass','fail'].includes(bill.committeeStatus),
        review: bill.committeeStatus === 'pending' && !!committeeById(bill.committeeId),
        choose: dest => setBillTabledTo(id, dest), assign: cm => setBillCommittee(id, cm),
        select() {
            if (route === 'council') { selectBillForCouncilVote(id); switchSubTab('cabinet','council'); }
            else { selectBillForVote(id); switchTab('vote'); }
        },
        amend() {
            if (overall === 'awaiting_veto') switchSubTab('cabinet','sign');
            else if (bill.kind === 'constitution') switchSubTab('law','constitution');
            else startAmendment(id);
        },
        remove: () => removeBill(id), sign: () => signBill(id), veto: () => vetoBill(id)
    };
}
function showBillCards(node, mode, list, empty, extra = {}) {
    HemiGameUI.billList(node, { t:i18n, mode, empty, ...extra, committees:simState.committees,
        suspended: isCouncilVotingMode(), review: () => switchSubTab('law','committee'),
        cards: list.map(x => mode === 'event' ? billCardModel(x.bill, mode, x.h) : billCardModel(x, mode)) });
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
    HemiGameUI.billFilters(el, {
        options: tags.map(key => ({ key, label: '# ' + key })),
        active: activeTag, toggle: onToggle
    });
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
    HemiGameUI.billFilters(el, {
        options, active: activeStatus, toggle: key => toggleArchiveStatusFilter(key, scope)
    });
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

    showBillCards(container, 'pending', filtered, i18n(pending.length ? 'sim.bill.56' : 'sim.bill.55'));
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

    showBillCards(container, 'archive', filtered, i18n(done.length ? 'sim.bill.56' : scope === 'council' ? 'sim.bill.66' : 'sim.bill.67'));
}
