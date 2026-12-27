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
const recBadge = kind => { const d = ELEC_RECORD_KINDS.find(x => x.key === kind); return `<span class="elec-record-kind" style="--k:${d?.color || '#888'}">${escapeHtmlText(elecRecordKindLabel(kind))}</span>`; };
const recChip = (color, name, n, unit) => `<span style="display:inline-flex;align-items:center;gap:3px;margin-right:6px;font-size:0.8rem;color:#aaa;"><span style="width:8px;height:8px;background:${color};border-radius:50%;display:inline-block;"></span>${escapeHtmlText(name)} ${n}${unit}</span>`;
const recBtn = (onclick, label, main) => `<button onclick="${onclick}" style="${main ? 'flex:1;' : ''}background:transparent;border:1px solid ${main === 'neon' ? 'var(--tno-neon)' : main ? '#888' : '#333'};color:${main === 'neon' ? 'var(--tno-neon)' : main ? '#aaa' : '#555'};padding:5px ${main ? '' : '10px'};font-family:inherit;font-size:0.85rem;cursor:pointer;">${label}</button>`;
function elecRecordCardHtml(x) {
    const d = ELEC_RECORD_KINDS.find(k => k.key === x.kind);
    // 제목이 종류 이름과 같으면(제목 없이 치른 선거) 종류 표시만
    const head = (title, meta) => `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
                    <span style="color:var(--tno-gold);font-size:1rem;min-width:0;">${recBadge(x.kind)}${title && title !== elecRecordKindLabel(x.kind) ? escapeHtmlText(title) : ''}</span>
                    <span style="color:#555;font-size:0.85rem;white-space:nowrap;">${escapeHtmlText(meta)}</span>
                </div>`;
    const wrap = inner => `<div class="elec-record-card" style="--k:${d?.color || 'var(--tno-neon)'};">${inner}</div>`;
    if(x.kind === 'general') {
        const r = x.r;
        const partySummary = r.parties.filter(p=>p.seats>0).sort((a,b)=>b.seats-a.seats).map(p => recChip(p.color, p.name, p.seats, i18n('sim.party.11'))).join('');
        const detailRows = r.parties.filter(p=>p.seats>0 || p.prob>0)
            .sort((a,b)=>b.seats-a.seats)
            .map(p=>`<div class="bill-history-entry">${escapeHtmlText(p.name)} ${escapeHtmlText(i18n('sim.district.109'))} ${p.seats}${escapeHtmlText(i18n('sim.district.110'))} ${(p.prob*100).toFixed(1)}%</div>`)
            .join('') || `<div style="color:#444;">${escapeHtmlText(i18n('sim.district.111'))}</div>`;
        return wrap(`${head(r.title, `${r.gameDate || r.year} · ${r.chamber}`)}
                    <div style="margin-bottom:4px;">${partySummary}</div>
                    <div style="margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;">
                        <span class="elec-record-toggle" onclick="toggleElecRecordDetail('${r.id}')">${escapeHtmlText(i18n('sim.district.112'))} ${r.totalSeats}${escapeHtmlText(i18n('sim.bill.46'))}</span>
                    </div>
                    <div class="elec-record-detail" id="elecRecordDetail-${r.id}">${detailRows}</div>
                    <div style="display:flex;gap:6px;">
                        ${recBtn(`elecLoadRecord('${r.id}')`, escapeHtmlText(i18n('sim.district.113')), 'neon')}
                        ${recBtn(`elecViewRecord('${r.id}')`, escapeHtmlText(i18n('sim.district.114')), true)}
                        ${recBtn(`elecDeleteRecord('${r.id}')`, escapeHtmlText(i18n('common.delete')), false)}
                    </div>`);
    }
    if(x.kind === 'president' || x.kind === 'pm') {
        const r = x.r, p = x.party;
        const modeLabel = { plurality:i18n('sim.contentElecPresidential.4'), runoff:i18n('sim.contentElecSettings.9'), electoral:i18n('sim.contentElecSettings.10') }[r.mode] || '';
        return wrap(`${head(r.title, [r.gameDate || r.year, modeLabel].filter(Boolean).join(' · '))}
                    <div style="margin-bottom:8px;font-size:0.85rem;color:#aaa;"><span style="margin-right:4px;">${escapeHtmlText(i18n('sim.district.115'))}</span>${p ? recChip(p.color, p.name, '', '') : ''}${escapeHtmlText(r.winnerName || '')}</div>
                    <div style="display:flex;gap:6px;justify-content:flex-end;">${recBtn(`elecDeletePresRecord('${r.id}')`, escapeHtmlText(i18n('common.delete')), false)}</div>`);
    }
    if(x.kind === 'local') {
        const lines = x.lines.map(l => `<div style="margin-bottom:4px;font-size:0.8rem;"><span style="color:#777;margin-right:6px;">${escapeHtmlText(l.office)}<span style="margin-left:4px;">${escapeHtmlText(i18n('sim.district.116', { count: l.count }))}</span></span>${l.chips.map(c => recChip(c.color, c.name, c.n, '')).join('')}</div>`).join('');
        return wrap(`${head(x.title, [x.year, x.chamber].filter(Boolean).join(' · '))}${lines}
                    <div style="display:flex;gap:6px;margin-top:6px;">
                        ${recBtn(`PopVote.show('local','${x.id}')`, i18n('sim.district.114'), true)}
                        ${recBtn(`PopVote.remove('local','${x.id}')`, i18n('common.delete'), false)}
                    </div>`);
    }
    return wrap(`${head(x.title, [x.year, x.chamber].filter(Boolean).join(' · '))}
                <div style="margin-bottom:8px;font-size:0.85rem;"><b style="color:${x.passed ? 'var(--pv-yes, #3fbf7f)' : 'var(--pv-no, #e05555)'};">${escapeHtmlText(x.verdict)}</b>
                    <span style="color:#888;margin-left:6px;">${escapeHtmlText(i18n('sim.contentVote.23'))} ${x.yesPct.toFixed(1)}${escapeHtmlText(i18n('sim.district.117'))} ${x.turnoutPct.toFixed(1)}%</span></div>
                <div style="display:flex;gap:6px;">
                    ${recBtn(`PopVote.show('ref','${x.id}')`, escapeHtmlText(i18n('sim.district.114')), true)}
                    ${recBtn(`PopVote.remove('ref','${x.id}')`, escapeHtmlText(i18n('common.delete')), false)}
                </div>`);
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
        kindEl.innerHTML = kinds.map(k => {
            const n = all.filter(x => x.kind === k.key).length;
            return `<span class="tag-badge ${viewState.elecRecordKindFilter === k.key ? 'active' : ''}" onclick="toggleElecRecordKind('${k.key}')">${escapeHtmlText(elecRecordKindLabel(k.key))}<span style="opacity:.7;margin-left:5px;">${n}</span></span>`;
        }).join('');
    }
    const q = (document.getElementById('elecRecordSearchInput')?.value || '').trim().toLowerCase();
    const shown = all.filter(x => (!viewState.elecRecordKindFilter || x.kind === viewState.elecRecordKindFilter)
        && (!q || [elecRecordKindLabel(x.kind), x.search].join(' ').toLowerCase().includes(q)));
    if(shown.length === 0) {
        const msg = all.length === 0 ? i18n('sim.district.118') : i18n('sim.district.119');
        container.innerHTML = `<div style="color:#333;text-align:center;padding:16px;border:1px dashed #222;font-size:0.85rem;">${msg}</div>`;
        return;
    }
    container.innerHTML = shown.map(elecRecordCardHtml).join('');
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

function elecLoadRecord(id) {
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
    simState.elecRecords = simState.elecRecords.filter(x=>x.id!==id);
    elecRenderRecords();
}

function toggleElecRecordDetail(id) {
    const el = document.getElementById('elecRecordDetail-' + id);
    if(el) el.classList.toggle('open');
}
