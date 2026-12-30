// ── 선거 기록: 총선 · 대선 · 총리 선거 · 지방선거 · 국민투표를 한 목록에 (최근 순), 검색 · 종류 필터 ──
// 국무회의 기록처럼 기록이 없어도 검색 창은 늘 보인다
viewState.elecRecordKindFilter = null; // null(전체) | 'general' | 'president' | 'pm' | 'local' | 'ref'
const ELEC_RECORD_KINDS = [
    { key: 'general', label: i18n('sim.mainContentVote.2'), color: 'var(--tno-neon)' },
    { key: 'president', label: () => i18n('sim.district.106', { president: effRoleLabel('president') }), color: 'var(--tno-gold)' },
    { key: 'pm', label: () => i18n('sim.district.107', { pm: effRoleLabel('pm') }), color: '#c9a227' },
    { key: 'local', label: i18n('sim.mainContentVote.3'), color: '#5fb3a1' },
    { key: 'ref', label: i18n('sim.mainContentVote.4'), color: '#9b8cff' },
];
const elecRecordKindLabel = k => { const d = ELEC_RECORD_KINDS.find(x => x.key === k); return d ? (typeof d.label === 'function' ? d.label() : d.label) : k; };
function toggleElecRecordKind(k) {
    viewState.elecRecordKindFilter = viewState.elecRecordKindFilter === k ? null : k;
    elecRenderRecords();
}
function elecDeletePresRecord(id) {
    showCustomConfirm(i18n('sim.district.108'), () => {
        simState.presElectionRecords = simState.presElectionRecords.filter(r => r.id !== id);
        elecRenderRecords();
    });
}
function elecAllRecords() {
    const t = v => (v ? new Date(v).getTime() || 0 : 0);
    const list = [];
    simState.elecRecords.forEach(r => list.push({ kind: 'general', id: r.id, at: t(r.savedAt) || Number(String(r.id).replace(/\D/g, '')) || 0, r,
        search: [r.title, r.year, r.gameDate, r.chamber, ...r.parties.filter(p => p.seats > 0).map(p => p.name)].join(' ') }));
    simState.presElectionRecords.forEach(r => {
        const p = simState.parties.find(x => String(x.id) === String(r.winnerPartyId));
        list.push({ kind: r.office === 'pm' ? 'pm' : 'president', id: r.id, at: t(r.date), r, party: p,
            search: [r.title, r.year, r.winnerName, p?.name, chamberDisplayName(r.chamber)].join(' ') });
    });
    if(window.PopVote?.records) PopVote.records().forEach(x => list.push({ ...x }));
    return list.sort((a, b) => (b.at || 0) - (a.at || 0));
}
function electionRecordModel(x) {
    const { kind, id, r } = x;
    const card = { perception: r?.perception || x.perception, kind, id, label: elecRecordKindLabel(kind),
        color: ELEC_RECORD_KINDS.find(k => k.key === kind)?.color || '#888',
        title: r?.title || x.title, meta: [x.year, x.chamber].filter(Boolean).join(' · ') };
    if (kind === 'general') {
        const parties = [...r.parties].sort((a,b) => b.seats - a.seats);
        return { ...card, meta: [r.gameDate || r.year, r.chamber].join(' · '),
            lines: [{ chips: parties.filter(p => p.seats > 0).map(p => ({
                name: p.name, color: p.color, n: p.seats + i18n('sim.party.11')
            })) }],
            detail: parties.filter(p => p.seats > 0 || p.prob > 0).map(p =>
                p.name + ' ' + i18n('sim.district.109') + ' ' + p.seats + i18n('sim.district.110') + ' ' + (p.prob * 100).toFixed(1) + '%'),
            total: i18n('sim.district.112') + ' ' + r.totalSeats + i18n('sim.bill.46'),
            toggle: () => toggleElecRecordDetail(id), load: () => elecLoadRecord(id),
            show: () => elecViewRecord(id), remove: () => elecDeleteRecord(id) };
    }
    if (kind === 'president' || kind === 'pm') {
        const mode = { plurality:i18n('sim.contentElecPresidential.4'), runoff:i18n('sim.contentElecSettings.9'), electoral:i18n('sim.contentElecSettings.10') }[r.mode];
        return { ...card, meta: [r.gameDate || r.year, mode].filter(Boolean).join(' · '),
            winner: r.winnerName, lines: [{ chips: x.party ? [x.party] : [] }], remove: () => elecDeletePresRecord(id) };
    }
    card.show = () => PopVote.show(kind, id);
    card.remove = () => PopVote.remove(kind, id);
    if (kind === 'local') return { ...card, lines: x.lines.map(l => ({
        ...l, count: i18n('sim.district.116', { count: l.count })
    })) };
    return { ...card, passed: x.passed, verdict: x.verdict,
        summary: i18n('sim.contentVote.23') + ' ' + x.yesPct.toFixed(1) + i18n('sim.district.117') + ' ' + x.turnoutPct.toFixed(1) + '%' };
}
function elecRenderRecords() {
    const container = document.getElementById('elecRecordList');
    if(!container) return;
    const all = elecAllRecords();
    // 종류 필터 — 총선 · 대선 · 지방선거 · 국민투표는 늘, 총리 선거는 총리직선제를 켰거나 기록이 있을 때
    const kindEl = document.getElementById('elecRecordKindFilter');
    if(kindEl) {
        const kinds = ELEC_RECORD_KINDS.filter(k => k.key !== 'pm' || simState.pmDirectElectionEnabled || all.some(x => x.kind === 'pm'));
        if(viewState.elecRecordKindFilter && !kinds.some(k => k.key === viewState.elecRecordKindFilter)) viewState.elecRecordKindFilter = null;
        HemiGameUI.recordKinds(kindEl, { active: viewState.elecRecordKindFilter, toggle: toggleElecRecordKind,
            items: kinds.map(({key}) => ({ key, label: elecRecordKindLabel(key), count: all.filter(x => x.kind === key).length })) });
    }
    const q = (document.getElementById('elecRecordSearchInput')?.value || '').trim().toLowerCase();
    const shown = all.filter(x => (!viewState.elecRecordKindFilter || x.kind === viewState.elecRecordKindFilter)
        && (!q || [elecRecordKindLabel(x.kind), x.search].join(' ').toLowerCase().includes(q)));
    HemiGameUI.electionRecords(container, { cards: shown.map(electionRecordModel), t: i18n,
        empty: all.length ? i18n('sim.district.119') : i18n('sim.district.118') });
}

function elecViewRecord(id) {
    const r = simState.elecRecords.find(x=>x.id===id);
    if(!r) return;
    // 임시로 해당 기록의 의석을 map으로 빌드해서 통계만 표시
    const total = r.totalSeats || r.parties.reduce((s,p)=>s+p.seats,0);
    const map = [];
    r.parties.forEach(rp => {
        const p = simState.parties.find(x=>x.id===rp.id);
        if(!p) return;
        const coal = simState.coalitions.find(c=>c.members.includes(p.id));
        const isPartyRuling = p.isRuling;
        const effectiveCoal = (isPartyRuling && !(coal && coal.isRuling)) ? null : coal;
        const isGov = isPartyRuling || (!isPartyRuling && coal?.isRuling);
        const stroke = isGov ? govHl('var(--tno-gold)') : (effectiveCoal?.color || null);
        for(let k=0; k<rp.seats; k++) {
            map.push({color:p.color, partyName:p.name, ideology:ideologyName(p.ideologyId)||'?', coalitionName:effectiveCoal?.name, strokeColor:stroke, isRuling:isGov});
        }
    });
    while(map.length < total) map.push({color:'#222', partyName:'Vacant', ideology:'-', strokeColor:'#333', isRuling:false});

    // 선거 결과 패널로 전환 (해당 의원실 전용 탭)
    const chType = r.chamberType || (r.isSenate ? 'senate' : 'house');
    const suf = chType.charAt(0).toUpperCase() + chType.slice(1);
    const tabName = 'elecResult' + suf;
    document.getElementById('dispTabElecResult'+suf).style.display = '';
    document.getElementById('dispTabElecResult'+suf).querySelector('.disp-tab-label').textContent = i18n('sim.district.120', { chamber: r.chamber });
    switchDispTab(tabName);
    document.getElementById('elecResultTitle'+suf).innerText = `> ${r.title} (${r.year}) — ${r.chamber}`;
    document.getElementById('elecResultBar'+suf).style.width = '100%';
    elecSetView(r.districtResults?.length > 0 ? 'district' : 'arc', chType);

    // 캔버스 그리기
    requestAnimationFrame(() => {
        drawChamber('elecCanvas'+suf, map, total, '_elec');
        updateStats('elecResultStats'+suf, map, total);
        if(r.districtResults?.length > 0) {
            elecDrawDistrictResult(r.districtResults, r.districtResults.length, chType);
        }
    });
}

function electionFrozen(id) {
    return ['hearing','voided'].includes(simState.elecRecords.find(r=>r.id===id)?.review?.status);
}
function elecLoadRecord(id) {
    if (electionFrozen(id)) return showCustomAlert(i18n('sim.integrity.frozen'));
    const r = simState.elecRecords.find(x=>x.id===id);
    if(!r) return;
    const chType = r.chamberType || (r.isSenate ? 'senate' : 'house');
    const seatKey = seatKeyFor(chType);
    simState.parties.forEach(p => {
        const rp = r.parties.find(x=>x.id===p.id);
        p[seatKey] = rp?.seats||0;
    });
    simulate(); refreshUI();
    switchDispTab(chType);
}

function elecDeleteRecord(id) {
    if (electionFrozen(id)) return showCustomAlert(i18n('sim.integrity.frozen'));
    simState.elecRecords = simState.elecRecords.filter(x=>x.id!==id);
    elecRenderRecords();
}

function toggleElecRecordDetail(id) {
    const el = document.getElementById('elecRecordDetail-' + id);
    if(el) el.classList.toggle('open');
}
