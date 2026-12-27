// ── 메인 개표 함수 ────────────────────
// ─────────────────────────────────────────
// 선거 방식 전환
// ─────────────────────────────────────────
// 선거 방식: 비례/지역구 체크박스 조합 -> 'proportional'|'district'(지역구만)|'mixed'(둘다)
function getElecMode() {
    const prop = document.getElementById('elecModeProportional')?.checked ?? true;
    const dist = document.getElementById('elecModeDistrict')?.checked ?? false;
    if(prop && dist) return 'mixed';
    if(dist) return 'district';
    return 'proportional';
}
function onElecModeChange() {
    const prop = document.getElementById('elecModeProportional');
    const dist = document.getElementById('elecModeDistrict');
    const allBox = document.getElementById('elecModeAll');
    if(allBox) allBox.checked = !!(prop?.checked && dist?.checked);
    elecToggleMode();
}
function onElecModeAllChange(checked) {
    const prop = document.getElementById('elecModeProportional');
    const dist = document.getElementById('elecModeDistrict');
    if(prop) prop.checked = checked;
    if(dist) dist.checked = checked;
    elecToggleMode();
}
function elecToggleMode() {
    const mode = getElecMode();
    const info = document.getElementById('elecModeInfo');
    if(mode === 'district' || mode === 'mixed') {
        info.style.display = '';
        elecUpdateDistrictInfo();
    } else {
        info.style.display = 'none';
    }
}

// 선거 대상 체크박스 (다중 선택)
function getElecTargets() {
    const checked = Array.from(document.querySelectorAll('input[name="elecTarget"]:checked')).map(el=>el.value);
    return checked.length > 0 ? checked : ['house'];
}
function onElecTargetChange() {
    const all = chamberList();
    const checked = getElecTargets();
    const allChecked = all.every(c => checked.includes(c));
    const allBox = document.getElementById('elecTargetAll');
    if(allBox) allBox.checked = allChecked;
    elecUpdateDistrictInfo();
}
function onElecTargetAllChange(checked) {
    document.querySelectorAll('input[name="elecTarget"]').forEach(el => {
        const wrap = el.closest('label');
        if(wrap && wrap.style.display === 'none') return; // 존재하지 않는 의원실은 건너뜀
        el.checked = checked;
    });
    elecUpdateDistrictInfo();
}

// 지역구 개표 방식 — 'auto': 기존처럼 순서를 섞어 자동으로 하나씩 애니메이션, 'manual': 지도(SVG)에서 사용자가 직접 지역구를 클릭해 개표
simState.elecCountMode = 'auto';

// 개표 연출(반원 의석 채우기) — 'seq': 정당 순서대로 왼쪽부터 채움(예전 방식), 'random': 최종 자리 배치에서
// 무작위 순서로 의석이 켜지며 개표율 표시. 화면 취향이라 세이브가 아니라 이 브라우저(앱)에 저장
// 여기서 고르면 이 게임만 바뀐다 (모든 게임의 기본값은 설정 › 진행 · 연출)
function setElecSeatFill(mode) { HemiPlay.setOwn('count', mode === 'random' ? 'random' : 'seq'); }
function syncElecSeatFillUI() {
    document.getElementById('elecSeatFillSeqBtn')?.classList.toggle('active', HemiPlay.get('count') === 'seq');
    document.getElementById('elecSeatFillRandomBtn')?.classList.toggle('active', HemiPlay.get('count') === 'random');
}
document.addEventListener('DOMContentLoaded', syncElecSeatFillUI);
function setElecCountMode(mode) {
    if(mode !== 'auto' && mode !== 'manual') return;
    simState.elecCountMode = mode;
    document.getElementById('elecCountModeAutoBtn')?.classList.toggle('active', mode === 'auto');
    document.getElementById('elecCountModeManualBtn')?.classList.toggle('active', mode === 'manual');
    const hint = document.getElementById('elecCountModeHint');
    if(hint) hint.style.display = mode === 'manual' ? '' : 'none';
}

function elecUpdateDistrictInfo() {
    const countRow = document.getElementById('elecCountModeRow');
    if(countRow) countRow.style.display = simState.districtMapMode === 'svg' ? 'flex' : 'none';
    if(simState.districtMapMode !== 'svg' && simState.elecCountMode === 'manual') setElecCountMode('auto');
    const targets = getElecTargets();
    const hName = document.getElementById('houseNameInput')?.value || i18n('sim.contentSettings.5');
    const sName = document.getElementById('senateNameInput')?.value || i18n('sim.contentSettings.6');
    const tName = document.getElementById('thirdNameInput')?.value || i18n('sim.contentSettings.7');
    const chColors = { house:'var(--tno-neon)', senate:'#ffd700', third:'#cc33ff' };
    const chNames  = { house:hName, senate:sName, third:tName };
    const chTotalId = { house:'houseTotal', senate:'senateTotal', third:'thirdTotal' };
    const chInfoId  = { house:'elecModeInfoHouse', senate:'elecModeInfoSenate', third:'elecModeInfoThird' };

    ['house','senate','third'].forEach(ch => {
        const el = document.getElementById(chInfoId[ch]);
        if(!el) return;
        const show = targets.includes(ch);
        if(!show) { el.style.display = 'none'; return; }
        const total = parseInt(document.getElementById(chTotalId[ch])?.value) || 0;
        const dist  = districtActiveSeatCount(ch);
        const distSeats = Math.min(dist, total);
        const regSeats = Math.min(regionReservedSeats(ch), Math.max(0, total - distSeats));
        const propSeats = Math.max(0, total - distSeats - regSeats);
        el.innerHTML = `<span style="color:${chColors[ch]}">${chNames[ch]}</span> ${escapeHtmlText(i18n('sim.contentTerritory.1'))} <b>${distSeats}</b>${escapeHtmlText(i18n('sim.party.11'))}${regSeats ? ` ${escapeHtmlText(i18n('sim.district.121'))} <b>${regSeats}</b>${escapeHtmlText(i18n('sim.party.11'))}` : ''} ${escapeHtmlText(i18n('sim.district.122'))} <b>${propSeats}</b>${escapeHtmlText(i18n('sim.party.11'))}`;
        el.style.display = '';
    });
}

// ─────────────────────────────────────────
// 비례대표 의석 배분 — 병립형(0%)~완전연동형(100%) 절충 × 전국형/권역형
// ─────────────────────────────────────────
const { largestRemainderAlloc, computeListSeats } = HemiElection;

// 해당 원의 특정 권역에 배정된 (실제로 존재하는) 지역구 키 목록
function regionDistrictKeysOf(chamber, regionId) {
    const map = simState.districtRegionMap[chamber] || {};
    return Object.keys(simState.districtGrid[chamber]||{}).filter(k => simState.districtGrid[chamber][k] && map[k] === regionId);
}

// 어느 권역에도 배정되지 않은 활성 지역구 키 목록
function regionUnassignedDistrictKeys(chamber) {
    const map = simState.districtRegionMap[chamber] || {};
    const validIds = new Set((simState.regions[chamber]||[]).map(r=>r.id));
    return Object.keys(simState.districtGrid[chamber]||{}).filter(k => simState.districtGrid[chamber][k] && (!map[k] || !validIds.has(map[k])));
}

// 권역 자동 집계 득표(가중치) — 권역에 속한 지역구들의 성향(%) 평균
function regionAutoVoteWeights(chamber, districtKeys) {
    if(districtKeys.length === 0) return simState.parties.map(p => ({ id:p.id, w:0 }));
    return simState.parties.map(p => {
        if(p.status === 'banned' || p.status === 'dissolved') return { id:p.id, w:0 };
        let sum = 0;
        districtKeys.forEach(k => {
            sum += simState.districtMapMode === 'svg' ? districtTendencyValue(k, chamber, p.id) : (simState.tendencyData[p.id]?.[k]||0);
        });
        return { id:p.id, w: sum / districtKeys.length };
    });
}
function regionManualVoteWeights(chamber, regionId) {
    const store = (simState.regionVoteStore[chamber]||{})[regionId] || {};
    return simState.parties.map(p => ({ id:p.id, w: (p.status==='banned' || p.status==='dissolved') ? 0 : Math.max(0, store[p.id]?.prob||0) }));
}
function getRegionVoteWeights(chamber, regionId, districtKeys) {
    return (simState.regionVoteMode[chamber]==='manual') ? regionManualVoteWeights(chamber, regionId) : regionAutoVoteWeights(chamber, districtKeys);
}

// 정당별 "비례 의석" 배분 — 전국형(national)/권역형(regional) × 병립~연동 절충을 모두 처리
// 봉쇄조항 — 전국 득표율(지지율+무당파 가중치 비중)이 sys.threshold% 미만인 정당은 비례 의석 배분에서 빠진다.
// 단, sys.thresholdSeats(기본 의석 조항, 예: 독일 지역구 3석)를 넘게 지역구에서 이기면 면제. 지역구 당선 의석은 그대로 유지.
// 돌려주는 값: 봉쇄조항에 걸린 정당 id 집합
function listThresholdOut(chamber, weighted, districtResults) {
    const sys = getElectionSystem(chamber);
    const th = Math.max(0, parseFloat(sys.threshold) || 0);
    const out = new Set();
    if(th <= 0) return out;
    const total = weighted.reduce((a, p) => a + Math.max(0, p.w), 0);
    if(total <= 0) return out;
    const exemptSeats = Math.max(0, parseInt(sys.thresholdSeats) || 0);
    const wins = {};
    districtResults.forEach(({partyId}) => { wins[partyId] = (wins[partyId]||0) + 1; });
    weighted.forEach(p => {
        if(p.w <= 0) return;
        if(p.w / total * 100 >= th) return;
        if(exemptSeats > 0 && (wins[p.id] || 0) >= exemptSeats) return;
        out.add(p.id);
    });
    return out;
}

function allocateListSeats(chamber, weighted, districtResults, propSeats, totalSeats) {
    const sys = getElectionSystem(chamber);
    const districtWins = {};
    districtResults.forEach(({partyId}) => { districtWins[partyId] = (districtWins[partyId]||0) + 1; });
    const thOut = listThresholdOut(chamber, weighted, districtResults);
    if(thOut.size > 0) weighted = weighted.map(p => thOut.has(p.id) ? { ...p, w: 0 } : p);

    if(sys.listScope !== 'regional') {
        return computeListSeats(weighted, districtWins, propSeats, totalSeats, sys.compensationPct);
    }

    const groups = (simState.regions[chamber]||[]).map(r => ({ id:r.id, keys: regionDistrictKeysOf(chamber, r.id) }));
    const unassignedKeys = regionUnassignedDistrictKeys(chamber);
    if(unassignedKeys.length > 0) groups.push({ id:'__unassigned__', keys: unassignedKeys });
    if(groups.length === 0) return computeListSeats(weighted, districtWins, propSeats, totalSeats, sys.compensationPct);

    // 권역별 비례 의석 수(propSeats)는 그 권역의 지역구 수 비중으로 배분 — 지역구가 없는 신설 권역은 0석
    const groupWeights = groups.map(g => ({ id:g.id, w: g.keys.length }));
    const groupSeatMap = largestRemainderAlloc(groupWeights, propSeats);

    const result = {};
    weighted.forEach(w => { result[w.id] = 0; });
    groups.forEach(g => {
        const gPropSeats = groupSeatMap[g.id] || 0;
        const gDistrictWins = {};
        districtResults.filter(d => g.keys.includes(d.key)).forEach(({partyId}) => { gDistrictWins[partyId] = (gDistrictWins[partyId]||0)+1; });
        const gWeights = (g.id === '__unassigned__' ? regionAutoVoteWeights(chamber, g.keys) : getRegionVoteWeights(chamber, g.id, g.keys))
            .map(x => thOut.has(x.id) || thOut.has(Number(x.id)) ? { ...x, w: 0 } : x);
        const gList = computeListSeats(gWeights, gDistrictWins, gPropSeats, g.keys.length + gPropSeats, sys.compensationPct);
        Object.keys(gList).forEach(id => { result[id] = (result[id]||0) + gList[id]; });
    });
    return result;
}

// 권역형일 때, 국가 단위 지지율(elecStore) 대신 권역별 득표 데이터가 하나라도 있는지 검사 —
// 전국형과 달리 개표 진행 가능 여부를 이 데이터로 판단해야 함
function regionScopeHasVoteData(chamber) {
    const groups = (simState.regions[chamber]||[]).map(r => ({ id:r.id, keys: regionDistrictKeysOf(chamber, r.id) }));
    const unassignedKeys = regionUnassignedDistrictKeys(chamber);
    if(unassignedKeys.length > 0) groups.push({ id:'__unassigned__', keys: unassignedKeys });
    if(groups.length === 0) return false;
    return groups.some(g => {
        const w = g.id === '__unassigned__' ? regionAutoVoteWeights(chamber, g.keys) : getRegionVoteWeights(chamber, g.id, g.keys);
        return w.reduce((s,x)=>s+x.w,0) > 0;
    });
}
