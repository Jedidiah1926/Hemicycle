// ===== 합당 (흡수합당 / 신설합당) =====
// 흡수합당: 존속 정당 하나가 다른 정당들을 흡수 — 존속 정당의 이름·색·당수는 그대로
// 신설합당: 여러 정당이 합쳐 새 정당을 창당 — 합쳐진 정당들은 모두 사라진다
// 의석·의원(비례 명단·지역구)·파벌·연정·지지율/성향·내각 소속은 모두 합쳐지는 쪽(대상 정당)으로 옮기고,
// 선거 기록·지난 표결처럼 이미 지나간 기록은 당시 정당 이름 그대로 남긴다.
viewState.partyMergeMode = 'absorb';
viewState.partyMergeChecked = new Set(); // 통째로 합쳐지는 정당 id
viewState.partyMergeFactionSel = {};     // { 정당 id: Set(파벌 id) } — 정당 일부(고른 파벌만)가 떨어져 나와 합쳐지는 경우
viewState.partyMergeIdeologyTouched = false; // 사용자가 새 정당 이념을 직접 고르기 전까진 합쳐지는 최대 정당의 이념을 따라감

function mergeablePartyList() { return livingParties().filter(p => p.ideologyId !== IND_IDEOLOGY_ID); }

function partySeatSummaryText(p) {
    return chamberList().map(ch => `${chamberDisplayName(ch)} ${p[seatKeyFor(ch)] || 0}`).join(' · ');
}

function openPartyMergeDialog() {
    const list = mergeablePartyList();
    if(list.length < 2) { showCustomAlert(i18n('sim.merge.1')); return; }
    viewState.partyMergeChecked = new Set();
    viewState.partyMergeFactionSel = {};
    const survivorSel = document.getElementById('mergeSurvivorSelect');
    const largest = list.reduce((a, b) => ((b.seatsHouse || 0) > (a.seatsHouse || 0) ? b : a), list[0]);
    survivorSel.innerHTML = list.map(p => `<option value="${p.id}">${escapeHtmlText(p.name)}</option>`).join('');
    survivorSel.value = String(largest.id);
    document.getElementById('mergeNewName').value = '';
    document.getElementById('mergeNewAbbr').value = '';
    document.getElementById('mergeNewColor').value = '#6a5acd';
    const ideoSel = document.getElementById('mergeNewIdeology');
    ideoSel.innerHTML = ideologyOptionsHtml(null);
    ideoSel.value = String(largest.ideologyId);
    viewState.partyMergeIdeologyTouched = false;
    document.getElementById('mergeKeepAsFaction').checked = true;
    setPartyMergeMode('absorb');
    document.getElementById('partyMergeOverlay').style.display = 'flex';
}

function closePartyMergeDialog() {
    document.getElementById('partyMergeOverlay').style.display = 'none';
}

function setPartyMergeMode(mode) {
    viewState.partyMergeMode = mode === 'new' ? 'new' : 'absorb';
    const isNew = viewState.partyMergeMode === 'new';
    document.getElementById('mergeModeAbsorbBtn').classList.toggle('active', !isNew);
    document.getElementById('mergeModeNewBtn').classList.toggle('active', isNew);
    document.getElementById('mergeAbsorbSection').style.display = isNew ? 'none' : '';
    document.getElementById('mergeNewSection').style.display = isNew ? '' : 'none';
    document.getElementById('mergeSourcesLabel').textContent = isNew ? i18n('sim.merge.2') : i18n('sim.merge.3');
    document.getElementById('mergeKeepAsFactionText').textContent = isNew ? i18n('sim.merge.4') : i18n('sim.main.28');
    document.getElementById('mergeModeHint').textContent = isNew
        ? i18n('sim.merge.5')
        : i18n('sim.merge.6');
    renderPartyMergeDialog();
}

function renderPartyMergeDialog() {
    const isNew = viewState.partyMergeMode === 'new';
    const survivorId = Number(document.getElementById('mergeSurvivorSelect').value);
    const list = mergeablePartyList().filter(p => isNew || p.id !== survivorId);
    if(!isNew) { viewState.partyMergeChecked.delete(survivorId); delete viewState.partyMergeFactionSel[survivorId]; }
    // 파벌이 있는 정당은 그 아래에 파벌 체크박스를 둔다 — 정당을 체크하면 파벌 전체 선택(=정당 통째로 합당),
    // 파벌 일부만 체크하면 그 파벌들만 원래 정당에서 떨어져 나와 합쳐진다
    document.getElementById('mergeSourceList').innerHTML = list.map(p => {
        const facs = p.factions || [];
        const whole = viewState.partyMergeChecked.has(p.id);
        const sel = viewState.partyMergeFactionSel[p.id];
        const partial = !whole && sel && sel.size > 0;
        const facHtml = facs.map(f => `
                    <label style="display:flex;align-items:center;gap:8px;padding:4px 8px 4px 30px;border:1px solid #1a1a1a;border-top:none;margin:-4px 0 4px;cursor:pointer;">
                        <input type="checkbox" ${(whole || sel?.has(f.id)) ? 'checked' : ''} onchange="togglePartyMergeFaction(${p.id}, '${f.id}', this.checked)">
                        <span style="width:8px;height:8px;display:inline-block;flex-shrink:0;background:${f.usePartyColor ? p.color : f.color};"></span>
                        <span style="flex:1;min-width:0;color:#999;font-size:0.85rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtmlText(f.name)}</span>
                        <span style="color:#555;font-size:0.72rem;white-space:nowrap;">${partySeatSummaryText(f)}</span>
                    </label>`).join('');
        return `
                <label style="display:flex;align-items:center;gap:8px;padding:6px 8px;border:1px solid #222;margin-bottom:4px;cursor:pointer;">
                    <input type="checkbox" ${whole ? 'checked' : ''} ${partial ? 'data-partial="1"' : ''} onchange="togglePartyMergeSource(${p.id}, this.checked)">
                    <span style="width:10px;height:10px;display:inline-block;flex-shrink:0;background:${p.color};"></span>
                    <span style="flex:1;min-width:0;color:#ccc;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtmlText(p.name)}</span>
                    <span style="color:#666;font-size:0.75rem;white-space:nowrap;">${partySeatSummaryText(p)}</span>
                </label>${facHtml}`;
    }).join('');
    document.querySelectorAll('#mergeSourceList input[data-partial]').forEach(el => { el.indeterminate = true; });
    renderPartyMergePreview();
}

function togglePartyMergeSource(id, on) {
    delete viewState.partyMergeFactionSel[id];
    if(on) viewState.partyMergeChecked.add(id); else viewState.partyMergeChecked.delete(id);
    renderPartyMergeDialog();
}

function togglePartyMergeFaction(pid, fid, on) {
    const p = simState.parties.find(x => x.id === pid);
    if(!p) return;
    const all = (p.factions || []).map(f => f.id);
    const sel = viewState.partyMergeChecked.has(pid) ? new Set(all) : new Set(viewState.partyMergeFactionSel[pid] || []);
    if(on) sel.add(fid); else sel.delete(fid);
    viewState.partyMergeChecked.delete(pid);
    delete viewState.partyMergeFactionSel[pid];
    if(all.length && all.every(x => sel.has(x))) viewState.partyMergeChecked.add(pid); // 파벌을 전부 고르면 정당 통째로
    else if(sel.size) viewState.partyMergeFactionSel[pid] = sel;
    renderPartyMergeDialog();
}

// 일부 파벌만 고른 정당들 → [{ party, factions: [...] }]
function partyMergeFactionPicks() {
    return mergeablePartyList()
        .filter(p => !viewState.partyMergeChecked.has(p.id) && viewState.partyMergeFactionSel[p.id]?.size)
        .map(p => ({ party: p, factions: (p.factions || []).filter(f => viewState.partyMergeFactionSel[p.id].has(f.id)) }))
        .filter(x => x.factions.length);
}

// 현재 선택으로 합당했을 때 결과를 미리 보여주고, 실행 가능 여부(에러 메시지)를 돌려준다
function partyMergePlan() {
    const isNew = viewState.partyMergeMode === 'new';
    const sources = mergeablePartyList().filter(p => viewState.partyMergeChecked.has(p.id));
    const factionPicks = partyMergeFactionPicks();
    if(isNew) {
        const name = document.getElementById('mergeNewName').value.trim();
        if(sources.length + factionPicks.length < 2) return { error: i18n('sim.merge.7'), sources, factionPicks };
        if(!name) return { error: i18n('sim.merge.8'), sources, factionPicks };
        const srcIds = new Set(sources.map(p => p.id));
        if(simState.parties.some(p => !srcIds.has(p.id) && p.name === name)) return { error: i18n('sim.merge.9', { name }), sources, factionPicks };
        return { sources, factionPicks, targetName: name };
    }
    const survivor = simState.parties.find(p => p.id === Number(document.getElementById('mergeSurvivorSelect').value));
    if(!survivor) return { error: i18n('sim.merge.10') };
    if(sources.length + factionPicks.length < 1) return { error: i18n('sim.merge.11'), survivor, sources, factionPicks };
    return { sources, factionPicks, survivor, targetName: survivor.name };
}

function renderPartyMergePreview() {
    const el = document.getElementById('mergePreview');
    const plan = partyMergePlan();
    const picks = plan.factionPicks || [];
    // 합쳐지는 단위: 정당 통째 + (정당 이름 › 파벌) 묶음 — 이념 기본값·미리보기 계산에 같이 쓴다
    const units = [...(plan.sources || []).map(p => ({ ideologyId: p.ideologyId, seats: p })),
        ...picks.flatMap(x => x.factions.map(f => ({ ideologyId: f.ideologyId || x.party.ideologyId, seats: f })))];
    if(viewState.partyMergeMode === 'new' && !viewState.partyMergeIdeologyTouched && units.length) {
        const biggest = units.reduce((a, b) => ((b.seats.seatsHouse || 0) > (a.seats.seatsHouse || 0) ? b : a), units[0]);
        document.getElementById('mergeNewIdeology').value = String(biggest.ideologyId);
    }
    const seatObjs = [...(plan.survivor ? [plan.survivor] : []), ...units.map(u => u.seats)];
    const totals = chamberList().map(ch => i18n('sim.merge.12', { ch: chamberDisplayName(ch), ch2: seatObjs.reduce((a, p) => a + (p[seatKeyFor(ch)] || 0), 0) })).join(' · ');
    const names = [...(plan.survivor ? [plan.survivor] : []), ...(plan.sources || [])].map(p => escapeHtmlText(p.name))
        .concat(picks.map(x => `${escapeHtmlText(x.party.name)} › ${x.factions.map(f => escapeHtmlText(f.name)).join(', ')}`))
        .join(' + ');
    el.innerHTML = plan.error
        ? `<span style="color:#888;">${escapeHtmlText(plan.error)}</span>`
        : `<div style="color:#aaa;">${names}</div><div style="color:var(--tno-neon);margin-top:4px;">→ ${escapeHtmlText(plan.targetName)} : ${totals}</div>`;
    document.getElementById('mergeConfirmBtn').disabled = !!plan.error;
}

function executePartyMerge() {
    const plan = partyMergePlan();
    if(plan.error) { showCustomAlert(plan.error); return; }
    const keepAsFaction = document.getElementById('mergeKeepAsFaction').checked;
    let target;
    if(viewState.partyMergeMode === 'new') {
        target = {
            id: Date.now(), name: plan.targetName,
            abbr: document.getElementById('mergeNewAbbr').value.trim(),
            color: document.getElementById('mergeNewColor').value || '#6a5acd',
            ideologyId: Number(document.getElementById('mergeNewIdeology').value),
            seatsHouse: 0, seatsSenate: 0, seatsThird: 0, inHouse: false, inSenate: false, inThird: false,
            isRuling: false, leaderName: '', leaderPhoto: '', logoPhoto: '', showLogoInStats: false, hideStatsPhoto: false,
            description: '', factions: [],
        };
    } else {
        target = plan.survivor;
    }
    const srcNames = plan.sources.map(p => p.name).concat(plan.factionPicks.map(x => `${x.party.name}(${x.factions.map(f => f.name).join(', ')})`));
    mergePartiesInto(target, plan.sources, keepAsFaction, viewState.partyMergeMode === 'new');
    plan.factionPicks.forEach(x => moveFactionsToParty(x.party, x.factions, target));
    closePartyMergeDialog();
    syncListMembers();
    simulate(); refreshUI();
    showCustomAlert(viewState.partyMergeMode === 'new'
        ? i18n('sim.merge.13', { srcNames: srcNames.join(', '), name: target.name })
        : i18n('sim.merge.14', { name: target.name, srcNames: srcNames.join(', ') }));
}

// 합당의 실제 데이터 이동 — target이 새 정당이면(isNewParty) 첫 번째로 합쳐지는 정당 자리에 끼워 넣는다
function mergePartiesInto(target, sources, keepAsFaction, isNewParty) {
    HemiElection.partyRules.mergePartiesInto(simState, target, sources, keepAsFaction, isNewParty, Date.now());
    try { window.HemiMedia?.mergeParties(sources.map(p=>p.id), target.id); } catch(e) { /* 언론사 모듈 없음 */ }
}

function moveFactionsToParty(src, factions, target) {
    HemiElection.partyRules.moveFactionsToParty(simState, src, factions, target);
}

function duplicateParty(i) {
    const src = simState.parties[i]; if(!src) return;
    const clone = HemiElection.partyRules.duplicateParty(src,Date.now(),i18n('sim.merge.15'));
    simState.parties.splice(i+1, 0, clone);
    simulate(); refreshUI();
    window.HemiPartyFile?.open(clone.id, 'base');
}
// simulate()가 (manualSort가 꺼져 있으면) parties 배열을 이념 순으로 재정렬하므로,
// 반드시 정렬이 끝난 뒤에 refreshUI()를 호출해야 카드에 새겨진 인덱스(idx)가
// 최신 배열 순서와 어긋나지 않는다. 순서가 바뀌면 그 다음 입력이 엉뚱한 정당에 적용된다.
function updateParty(i,k,v) {
    gameSession.send({type:'party.change',id:simState.parties[i].id,field:k,value:v});
    if(k === 'name' && !String(v).trim()) showKbdToast(i18n('sim.party.unnamedNote'));
    simulate(); refreshUI();
}
function unnamedPartyName(self) {
    const base = i18n('sim.party.unnamed'), used = new Set(simState.parties.filter(p => p !== self).map(p => p.name));
    for(let n = 1; ; n++) { const name = n === 1 ? base : `${base} ${n}`; if(!used.has(name)) return name; }
}

// ── 의회별 의석 합계 ──────────────────────
// 한 의회에 속한 정당들의 의석 합이 총 의석 수를 넘으면 넘친 만큼은 반원에 그려지지 않는다(getMap이 총 의석에서 끊음).
// 그래서 파벌 합계처럼 의회별 합계를 보여주고, 정당 의석 입력은 남은 자리까지만 받는다.
function chamberTotalSeats(ch) {
    const el = document.getElementById(ch==='senate' ? 'senateTotal' : ch==='third' ? 'thirdTotal' : 'houseTotal');
    return el ? (parseInt(el.value) || 0) : 0;
}
// 총 의석은 1석 이상 — 0이나 빈칸으로 두면 마지막으로 맞던 값으로 되돌린다
viewState.lastChamberTotal = {};
function checkChamberTotal(el) {
    const n = Math.trunc(Number(el.value));
    if(n >= 1) { if(String(n) !== el.value) el.value = n; viewState.lastChamberTotal[el.id] = n; return; }
    el.value = viewState.lastChamberTotal[el.id];
    showKbdToast(i18n('sim.setup.seatMin'));
    elecUpdateDistrictInfo(); updateSeatSumLines();
}
function chamberSeatSum(ch, exceptPartyId) {
    const seatKey = seatKeyFor(ch), inKey = inKeyFor(ch);
    return simState.parties.reduce((s, p) => s + ((p[inKey] && p.id !== exceptPartyId) ? (p[seatKey] || 0) : 0), 0);
}
function fillSeatSumLine(el, ch) {
    const total = chamberTotalSeats(ch), sum = chamberSeatSum(ch);
    const state = sum === total ? 'ok' : sum < total ? 'under' : 'over';
    el.className = `seat-sum-line ${state}`;
    el.innerHTML = `<span>${escapeHtmlText(i18n('sim.merge.16'))} <b>${sum}</b> / ${total}${escapeHtmlText(i18n('sim.party.11'))}</span><span>${state === 'ok' ? '✓' : state === 'under' ? escapeHtmlText(i18n('sim.merge.17', { sum: total - sum })) : escapeHtmlText(i18n('sim.merge.18', { total: sum - total }))}</span>`;
}
function updateSeatSumLines() {
    document.querySelectorAll('[data-seat-sum]').forEach(el => fillSeatSumLine(el, el.dataset.seatSum));
}
function setPartySeats(idx, ch, value) {
    const p = simState.parties[idx];
    if(!p) return;
    const seatKey = seatKeyFor(ch);
    const want = Math.max(0, parseInt(value) || 0);
    const cap = Math.max(0, chamberTotalSeats(ch) - chamberSeatSum(ch, p.id));
    const v = Math.min(want, cap);
    if(v < want) showKbdToast(cap === 0
        ? i18n('sim.merge.19')
        : i18n('sim.merge.20', { cap, cap2: cap }));
    updateParty(idx, seatKey, v);
}

// 정당 카드 "통계 표시" — 당수 사진/당 로고/표시 안 함(X) 중 하나를 고름. X를 고르면 그 정당의
// leaderPhoto/logoPhoto 자체는 그대로 두고, 하원/상원/삼원 통계 카드에만 사진을 비워 보여준다.
function setPartyStatsPhotoMode(idx, mode) {
    const p = simState.parties[idx];
    if(!p) return;
    p.hideStatsPhoto = (mode === 'none');
    if(mode !== 'none') p.showLogoInStats = (mode === 'logo');
    simulate();
    refreshUI();
}
