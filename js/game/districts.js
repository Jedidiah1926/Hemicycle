// ─────────────────────────────────────────
// 지역구 맵
// ─────────────────────────────────────────
simState.districtGrid = { house: {}, senate: {}, third: {} };
simState.districtNames = { house: {}, senate: {}, third: {} }; // { "q,r": "이름" }
simState.districtPopulation = { house: {}, senate: {}, third: {} }; // { "q,r"|svgKey: 인구(정수) } — SVG 지역구는 이름처럼 세 원이 공유
simState.districtMembers = { house: {}, senate: {}, third: {} }; // { "q,r": {name, partyId, factionId, vacant} } — 지역구 당선 의원 개별 정보
simState.districtOrder = { house: [], senate: [], third: [] }; // 목록 표시 순서 (드래그로 변경 가능)
viewState.selectedDistrictKey = null; // '이름' 모드에서 클릭 선택된 칸

// ── 권역형(regional list) 비례대표 — 지역구를 권역으로 묶고, 권역별로 비례 의석을 배분 ──────────────
simState.regions = { house: [], senate: [], third: [] }; // [{id, name, color}]
simState.districtRegionMap = { house: {}, senate: {}, third: {} }; // { "q,r"|svgKey: regionId }
simState.regionVoteMode = { house: 'auto', senate: 'auto', third: 'auto' }; // 'auto'(지역구 성향 자동 집계) | 'manual'(직접 입력)
simState.regionVoteStore = { house: {}, senate: {}, third: {} }; // { regionId: { partyId: {prob} } }
// 권역 성향 — { regionId: { partyId: pct } }. 지역구 성향을 따로 정하지 않은(모두 0인) 지역구는 속한 권역의 성향을 쓴다
// (지역구마다 하나하나 입력하지 않아도 되도록. 총선 지역구 · 지방선거 · 국민투표 · 권역 자동 집계 · 성향 지도에 반영)
simState.regionTendency = { house: {}, senate: {}, third: {} };
viewState.regionActiveId = null; // 지도/그리드에서 클릭해 배정할 때 "칠하기" 대상으로 선택된 권역
viewState.regionPaintChamber = 'house'; // 권역 탭에서 편집 중인 원

// ── 비례대표 배분 방식 (원별로 독립) — 병립형(0%)~완전연동형(100%)을 compensationPct로 절충, 전국형/권역형 선택 ──
simState.electionSystem = {
    house:  { listScope: 'national', compensationPct: 100 },
    senate: { listScope: 'national', compensationPct: 100 },
    third:  { listScope: 'national', compensationPct: 100 },
};
function getElectionSystem(chamber) {
    if(!simState.electionSystem[chamber]) simState.electionSystem[chamber] = { listScope: 'national', compensationPct: 100 };
    return simState.electionSystem[chamber];
}

// ── 권역 선거구 의석 (예: 일본 참의원의 도도부현 선거구) ──
// 권역마다 의석 수(r.seats)를 두고, 정당별 당선 의석(r.seatResults = { partyId: n })을 직접 지정한다.
// 이 의석은 선거의 비례 의석 풀에서 미리 빼 두고, 선거 결과를 반영할 때 정당 의석에 다시 더한다.
function regionReservedSeats(ch) {
    return (simState.regions[ch] || []).reduce((sum, r) => sum + Math.max(0, parseInt(r.seats) || 0), 0);
}
function regionSeatTotalsByParty(ch) {
    const totals = {};
    (simState.regions[ch] || []).forEach(r => Object.entries(r.seatResults || {}).forEach(([pid, n]) => { totals[pid] = (totals[pid] || 0) + (n || 0); }));
    return totals;
}
function regionSetSeats(ch, id, value) {
    const r = (simState.regions[ch] || []).find(x => x.id === id);
    if(!r) return;
    r.seats = Math.max(0, parseInt(value) || 0);
    renderRegionSeatPanel();
    elecUpdateDistrictInfo();
}
function regionSetSeatResult(ch, id, pid, value) {
    const r = (simState.regions[ch] || []).find(x => x.id === id);
    if(!r) return;
    const next = Math.max(0, parseInt(value) || 0);
    const prev = (r.seatResults || {})[pid] || 0;
    if(next === prev) return;
    r.seatResults = { ...(r.seatResults || {}) };
    if(next) r.seatResults[pid] = next; else delete r.seatResults[pid];
    const party = simState.parties.find(p => String(p.id) === String(pid));
    if(party) {
        const seatKey = seatKeyFor(ch);
        party[seatKey] = Math.max(0, (party[seatKey] || 0) + next - prev);
        if(next > prev) party[inKeyFor(ch)] = true;
    }
    simulate(); refreshUI();
    renderRegionSeatPanel();
    districtRedrawAllMaps();
}
function renderRegionSeatPanel() {
    const panel = document.getElementById('regionSeatPanel');
    if(!panel) return;
    const ch = viewState.regionPaintChamber;
    const list = simState.regions[ch] || [];
    if(list.length === 0) { panel.innerHTML = `<div style="color:#444;font-size:0.78rem;">${escapeHtmlText(i18n('sim.union.46'))}</div>`; return; }
    panel.innerHTML = list.map(r => {
        const seats = Math.max(0, parseInt(r.seats) || 0);
        const res = r.seatResults || {};
        const used = Object.values(res).reduce((a, b) => a + (b || 0), 0);
        const shown = simState.parties.filter(p => res[p.id] || (seats > 0 && p.status !== 'dissolved'));
        return `
                <div class="region-seat-block" style="margin-bottom:10px;padding:8px;background:#0a0c10;border:1px solid #222;">
                    <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;">
                        <span style="width:9px;height:9px;background:${r.color};border-radius:50%;flex-shrink:0;"></span>
                        <span style="color:#aaa;font-size:0.85rem;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtmlText(r.name)}</span>
                        <span style="color:#666;font-size:0.75rem;">${escapeHtmlText(i18n('sim.party.9'))}</span>
                        <input type="number" min="0" value="${seats}" onchange="regionSetSeats('${ch}','${r.id}',this.value)"
                            style="width:60px;box-sizing:border-box;background:#000;border:1px solid #333;color:var(--tno-neon);font-family:inherit;font-size:0.85rem;padding:4px;text-align:center;">
                    </div>
                    ${seats > 0 || used > 0 ? `
                        <div class="region-seat-used" style="font-size:0.72rem;margin-bottom:5px;color:${used > seats ? '#ff5566' : used === seats ? 'var(--vote-yea, #00ff88)' : '#888'};">${escapeHtmlText(i18n('sim.union.47'))} ${used} / ${seats}${escapeHtmlText(i18n('sim.party.11'))}${used > seats ? escapeHtmlText((" " + i18n('sim.union.48'))) : ''}</div>
                        ${shown.map(p => `
                            <div style="display:grid;grid-template-columns:1fr 60px;gap:6px;margin-bottom:4px;align-items:center;">
                                <div style="display:flex;align-items:center;gap:6px;min-width:0;">
                                    <span style="width:8px;height:8px;background:${p.color};border-radius:50%;flex-shrink:0;"></span>
                                    <span style="font-size:0.82rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escapeHtmlText(p.name)}">${escapeHtmlText(p.name)}</span>
                                </div>
                                <input type="number" min="0" value="${res[p.id] || 0}" onchange="regionSetSeatResult('${ch}','${r.id}','${p.id}',this.value)"
                                    style="width:100%;box-sizing:border-box;background:#000;border:1px solid var(--tno-border);color:var(--tno-neon);font-family:inherit;font-size:0.85rem;padding:4px;text-align:center;">
                            </div>`).join('')}
                    ` : ''}
                </div>`;
    }).join('');
}

function districtOrderSync(ch) {
    // districtGrid 변경사항을 districtOrder에 반영 (없는 항목 추가, 사라진 항목 제거)
    const keys = Object.keys(simState.districtGrid[ch]);
    simState.districtOrder[ch] = simState.districtOrder[ch].filter(k => simState.districtGrid[ch][k]);
    keys.forEach(k => { if(!simState.districtOrder[ch].includes(k)) simState.districtOrder[ch].push(k); });
}

function districtSortedKeys(ch) {
    districtOrderSync(ch);
    return [...simState.districtOrder[ch]];
}

// ── 중대선거구 당선자 키 ──
// 의석이 여러 개인 지역구의 당선자는 지역구 키 하나에 다 담을 수 없으므로, 첫 번째 당선자는
// 원래 키에, 두 번째부터는 "키#2", "키#3" … 에 따로 둔다 (소선거구 · 예전 세이브는 그대로 원래 키 하나)
function districtSeatMemberKey(key, n) { return n <= 1 ? key : `${key}#${n}`; }
function districtBaseKey(ch, key) {
    if(simState.districtGrid[ch]?.[key]) return key;
    const m = /^(.*)#(\d+)$/.exec(String(key));
    return m ? m[1] : key;
}
function districtSeatNoOf(ch, key) {
    if(simState.districtGrid[ch]?.[key]) return 1;
    const m = /#(\d+)$/.exec(String(key));
    return m ? parseInt(m[1]) : 1;
}
// 지역구 하나의 당선자 키 목록 (의석 번호 순)
function districtMemberKeysOf(ch, key) {
    const dm = simState.districtMembers[ch] || {};
    const prefix = key + '#';
    const extra = Object.keys(dm)
        .filter(k => k.startsWith(prefix) && /^\d+$/.test(k.slice(prefix.length)))
        .sort((a, b) => parseInt(a.slice(prefix.length)) - parseInt(b.slice(prefix.length)));
    return [...(dm[key] ? [key] : []), ...extra];
}
// 한 원의 당선자 키 전체 — 지역구 표시 순서대로, 중대선거구는 그 안에서 의석 번호 순
function districtMemberKeys(ch) {
    const dm = simState.districtMembers[ch] || {};
    const extras = {};
    Object.keys(dm).forEach(k => {
        if(simState.districtGrid[ch]?.[k]) return;
        const m = /^(.*)#(\d+)$/.exec(k);
        if(m) (extras[m[1]] = extras[m[1]] || []).push([parseInt(m[2]), k]);
    });
    const out = [];
    districtSortedKeys(ch).forEach(key => {
        if(dm[key]) out.push(key);
        (extras[key] || []).sort((a, b) => a[0] - b[0]).forEach(([, k]) => out.push(k));
    });
    return out;
}
// 의원 카드 · 목록에 보여 줄 지역구 이름 — 중대선거구면 "지역구 (2)"처럼 의석 번호를 붙인다
function districtMemberLabel(ch, key) {
    const base = districtBaseKey(ch, key);
    const nm = simState.districtNames[ch]?.[base] || base;
    return districtMemberKeysOf(ch, base).length > 1 ? `${nm} (${districtSeatNoOf(ch, key)})` : nm;
}
// 지도 툴팁에 붙일 당선자 목록 — " — 홍길동 (A당), 궐석, …"
function districtMembersTooltipSuffix(ch, key) {
    const keys = districtMemberKeysOf(ch, key);
    if(!keys.length) return '';
    return ' — ' + keys.map(k => {
        const mem = simState.districtMembers[ch][k];
        if(mem.vacant) return i18n('sim.union.49');
        return `${mem.name||i18n('sim.union.50')} (${simState.parties.find(p=>p.id===mem.partyId)?.name||'?'})`;
    }).join(', ');
}
// 지역구 하나의 당선자 정보를 지운다 — fromSeat 이상 의석 번호만 (의석 수를 줄일 때)
function districtDeleteMembers(ch, key, fromSeat = 1) {
    if(!simState.districtMembers[ch]) return;
    districtMemberKeysOf(ch, key).forEach(k => { if(districtSeatNoOf(ch, k) >= fromSeat) delete simState.districtMembers[ch][k]; });
}
// { partyId: 의석 수 } → 많이 가져간 정당부터 의석 하나씩 나열한 정당 id 목록
function districtSeatListFrom(dist) {
    const list = [];
    Object.keys(dist || {}).sort((a, b) => dist[b] - dist[a]).forEach(pid => { for(let i = 0; i < dist[pid]; i++) list.push(pid); });
    return list;
}
// 지역구 하나의 당선자를 정당 목록(의석 하나에 하나)으로 다시 만든다.
// keep이면 같은 정당 당선자의 이름 · 사진 · 파벌은 그대로 둔다 (직접 지정처럼 일부만 바뀔 때)
function districtSetSeatMembers(ch, key, partyIds, keep) {
    const dm = simState.districtMembers[ch] = simState.districtMembers[ch] || {};
    const oldKeys = districtMemberKeysOf(ch, key);
    const old = oldKeys.map(k => dm[k]);
    oldKeys.forEach(k => delete dm[k]);
    const ids = partyIds.map(pid => { const p = simState.parties.find(x => String(x.id) === String(pid)); return p ? p.id : pid; });
    let next = ids.map(pid => ({ name: '', partyId: pid, factionId: null, vacant: false }));
    if(keep) {
        // 정당별로 남는 자리 수만큼 기존 당선자를 자기 자리에 그대로 두고(이름 · 사진이 있는 사람 먼저), 빈자리는 남은 정당으로 채운다
        const need = {};
        ids.forEach(pid => { need[pid] = (need[pid] || 0) + 1; });
        const slots = ids.map(() => null);
        const filled = o => (o.name || o.photo) ? 1 : 0;
        const cands = old.map((o, i) => i).filter(i => old[i] && !old[i].vacant)
            .sort((a, b) => filled(old[b]) - filled(old[a]) || a - b);
        const overflow = [];
        cands.forEach(i => {
            const o = old[i], pid = ids.find(x => String(x) === String(o.partyId));
            if(pid === undefined || !need[pid]) return;
            need[pid]--;
            if(i < slots.length) slots[i] = o; else overflow.push(o);
        });
        overflow.forEach(o => { const j = slots.indexOf(null); if(j >= 0) slots[j] = o; });
        const rest = [];
        ids.forEach(pid => { if(need[pid] > 0) { need[pid]--; rest.push(pid); } });
        next = slots.map(o => o || { name: '', partyId: rest.shift(), factionId: null, vacant: false });
    }
    next.forEach((m, i) => { dm[districtSeatMemberKey(key, i + 1)] = m; });
}
// 지역구 의석 결과(지도 색 · 숫자 박스)를 지금 당선자 구성에 맞춘다 — 보궐선거 뒤에 사용
function districtSyncSeatResultFromMembers(ch, key) {
    const keys = districtMemberKeysOf(ch, key);
    if(!keys.length) return;
    const counts = {};
    keys.forEach(k => { const pid = simState.districtMembers[ch][k].partyId; counts[pid] = (counts[pid] || 0) + 1; });
    simState.districtSeatResults[ch] = { ...districtEffectiveBreakdown(ch), [key]: counts };
}
// 예전 버전에서 중대선거구 선거를 반영한 세이브는 지역구마다 당선자가 한 명만 남아 있다 —
// 지역구 의석 결과를 기준으로 빠진 당선자를 채워 넣는다 (정당별 의석 수는 이미 맞으므로 건드리지 않음)
function districtBackfillMembers(ch) {
    const dm = simState.districtMembers[ch];
    if(!dm) return;
    const breakdown = districtEffectiveBreakdown(ch) || {};
    Object.keys(breakdown).forEach(key => {
        if(!dm[key] || !simState.districtGrid[ch]?.[key]) return;
        const want = districtSeatListFrom(breakdown[key]);
        const keys = districtMemberKeysOf(ch, key);
        if(keys.length >= want.length) return;
        const left = [...want];
        keys.forEach(k => { const i = left.findIndex(pid => String(pid) === String(dm[k].partyId)); if(i >= 0) left.splice(i, 1); });
        let n = keys.length ? districtSeatNoOf(ch, keys[keys.length - 1]) : 0;
        for(let c = keys.length; c < want.length; c++) {
            const pid = left.shift();
            if(pid === undefined) break;
            const p = simState.parties.find(x => String(x.id) === String(pid));
            dm[districtSeatMemberKey(key, ++n)] = { name: '', partyId: p ? p.id : pid, factionId: null, vacant: false };
        }
    });
}
viewState.districtView = { zoom: 1, panX: 0, panY: 0 };
viewState.districtMode = 'add'; // 'add' | 'remove'
viewState.districtChamber = 'house'; // 'house' | 'senate' | 'third'
const HEX_SIZE = 18;

// ── 뉴 지역구 (SVG 기반 지도, 하원/상원/삼원이 하나의 지도를 공유) ──────────────
simState.districtMapMode = 'svg'; // 'hex'(그리드, 구 지역구) | 'svg'(뉴 지역구, 기본값) — 지역구 시스템 전체의 방식
// districtSvgMap = { viewBox, strokeColor, shapes:[{key, tag, attrs:{...}}] } | null — 하원 지도 (상원 · 삼원도 기본은 이 지도를 함께 씀)
simState.districtSvgMap = null;
// 원별 지역구 분리 — 상원 · 삼원이 하원 지도를 함께 쓸지(공유), 자기 지도를 따로 쓸지(분리)
// 분리한 원의 지도는 districtSvgMaps[ch]에 두고, 도형 키 앞에 "@원/"을 붙여 하원 지도의 지역구와 겹치지 않게 한다
simState.districtSvgSplit = { senate: false, third: false };
simState.districtSvgMaps = { senate: null, third: null };
function districtSvgMapFor(ch) {
    return (ch === 'senate' || ch === 'third') && simState.districtSvgSplit[ch] ? simState.districtSvgMaps[ch] : simState.districtSvgMap;
}
const districtSplitPrefix = ch => '@' + ch + '/';
// 지역구 키가 속한 지도의 주인 원 — 분리한 원의 지도면 그 원, 아니면 하원(공용 지도)
function districtKeyOwner(key) {
    const m = /^@(senate|third)\//.exec(String(key));
    return m ? m[1] : 'house';
}
// 이 지역구(키)가 들어 있는 지도를 쓰는 원 목록
function districtChambersForKey(key) {
    const owner = districtKeyOwner(key);
    return chamberList().filter(ch => ch === owner || (owner === 'house' && !simState.districtSvgSplit[ch]));
}
// districtSeatCounts[key] = { house, senate, third } — 그 지역구가 각 원에 배정하는 의석 수 (0이면 그 원엔 참여 안 함)
simState.districtSeatCounts = {};
// 원별 지역구 의석 결과 { house: { key: { partyId: 의석 수 } } } — null이면 그 원의 마지막 선거 기록에서 계산.
// 선거 결과 반영 · 보궐선거 · 지역구 편집 창의 "당선 정당 직접 지정"이 이 값을 바꾼다 (지역구 지도 색 · 숫자 박스의 기준)
simState.districtSeatResults = { house: null, senate: null, third: null };
function districtEffectiveBreakdown(ch) {
    if(simState.districtSeatResults[ch]) return simState.districtSeatResults[ch];
    const lastRecord = [...simState.elecRecords].reverse().find(r => r.chamberType===ch && r.districtResults?.length>0);
    return elecBuildDistrictSeatBreakdown(lastRecord?.districtResults);
}
// 지도 위 의석 수 숫자 박스 표시 여부 (화면 설정 — 세이브와 무관하게 이 기기에 기억)
viewState.districtSeatBadgesOn = (() => { try { return localStorage.getItem('hemiDistrictSeatBadges') !== '0'; } catch(e) { return true; } })();
function setDistrictSeatBadges(on) {
    viewState.districtSeatBadgesOn = !!on;
    try { localStorage.setItem('hemiDistrictSeatBadges', on ? '1' : '0'); } catch(e) { /* 저장 불가 환경 */ }
    districtRedrawAllMaps();
}
// 지도 위 지역구 이름(약칭) 표시 여부 (화면 설정 — 이 기기에 기억)
viewState.districtLabelsOn = (() => { try { return localStorage.getItem('hemiDistrictLabels') !== '0'; } catch(e) { return true; } })();
function setDistrictLabels(on) {
    viewState.districtLabelsOn = !!on;
    try { localStorage.setItem('hemiDistrictLabels', on ? '1' : '0'); } catch(e) { /* 저장 불가 환경 */ }
    districtRedrawAllMaps();
}
function districtRedrawAllMaps() {
    districtRenderMap();
    tendencyRenderMaps();
    ['house','senate','third'].forEach(ch => {
        const wrap = document.getElementById(ch+'ViewDistrictWrap');
        if(wrap && wrap.style.display !== 'none') drawChamberDistrict(ch);
    });
}
window.addEventListener('load', () => {
    const chk = document.getElementById('districtSeatBadgesChk');
    if(chk) chk.checked = viewState.districtSeatBadgesOn;
    const lchk = document.getElementById('districtLabelsChk');
    if(lchk) lchk.checked = viewState.districtLabelsOn;
});
// districtSvgTendency[key] = { house:{partyId:pct}, senate:{...}, third:{...} } — 지역구·원별 정당 지지도(%)
simState.districtSvgTendency = {};
// 총선 지역구 개표 때 정당마다 더하는 무작위 변동(±%p) — 0이면 성향(무당층 포함)대로 늘 같은 결과. 예전부터 ±15
simState.districtNoise = 15;
const districtNoiseRoll = () => (simState.districtNoise > 0 ? (gameSession.random() * 2 - 1) * simState.districtNoise : 0);
// 지역구 · 권역 무당층(%) — 성향에 넣지 않은 표의 몫. 개표 때마다 그 지역구에 나온 정당들에 나뉜다 (여론 › 지지율의 무당파와 같은 방식)
// districtUndecided[key] = { house, senate, third } · regionUndecided[원][권역 id] = %
simState.districtUndecided = {};
simState.regionUndecided = { house: {}, senate: {}, third: {} };
// districtAbbr[key] = "약칭" — 설정하면 지도에서 그 지역구 도형 가운데에 표시됨
simState.districtAbbr = {};
// 지도 위 약칭/의석 배지 크기 배율(1=100%) — 슬라이더로 조정, 지역구 자체 크기와 무관하게 지도 전체에 균일 적용
viewState.districtLabelScale = 1;
function setDistrictLabelScale(v) {
    viewState.districtLabelScale = Math.max(0.5, Math.min(2, (parseInt(v)||100) / 100));
    const val = document.getElementById('districtLabelScaleVal');
    if(val) val.textContent = `${Math.round(viewState.districtLabelScale*100)}%`;
    // 현재 화면에 지도가 떠 있을 수 있는 곳들을 다시 그림 (해당 없으면 각 함수 내부에서 조용히 무시됨)
    districtRenderMap();
    tendencyRenderMaps();
    // 그 밖에 떠 있는 모든 지도(의석 화면 지역구 보기 · 선거 결과 등)의 이름 크기도 바로 맞춤
    document.querySelectorAll('svg').forEach(sv => { if(typeof sv._labelLayout === 'function') sv._labelLayout(); });
}

// SVG 지도를 지정된 컨테이너에 그리고, 도형별 채우기 색/클릭/툴팁을 옵션으로 받는다
// (지역구 편집 패널·의회 화면 지역구 보기·선거 결과 지역구 보기가 모두 이 함수를 공유)
// 도형의 경계상자를 지도(svg) 좌표로 — getBBox()는 도형 자기 transform(뒤집기 · 회전 · 이동)을 빼고 재므로,
// transform이 있는 도형은 네 꼭짓점을 변환해 다시 잰다 (약칭 · 의석 배지 위치와 지도 맞춤 영역에 사용)
function districtShapeBBox(el) {
    const b = el.getBBox();
    const list = el.transform && el.transform.baseVal;
    if(!list || !list.numberOfItems) return b;
    const m = list.consolidate().matrix;
    const pts = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]]
        .map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}
const GROUP_SEAM_W = '1.6'; // 묶음(권역) 지역구끼리 틈을 메우는 같은 색 테두리 굵기(화면 px)

// ── 지역구 이름(약칭) 자리 · 크기 — 구글 지도처럼 ──────────────
// 이름은 경계상자 가운데가 아니라 도형 안에서 가장 넉넉한 곳(가장자리에서 가장 먼 칸)에 놓고,
// 글자 크기는 화면 픽셀 기준으로 모두 같게 한다. 도형에 안 들어가거나 다른 이름과 겹치면 숨기고,
// 확대해서 들어갈 만큼 커지면 다시 보인다 (월경지 · 안쪽 도시 구역 이름이 큰 지역 이름을 덮지 않게)
// 자리는 도형이 같으면 늘 같으므로 기억해 둔다 — 지역구마다 256점을 재는 일이라 지도를 열 때마다 다시 하면 느리다
viewState.labelSpots = new Map();
const shapeKeyOf = el => el.tagName + '|' + ['d', 'points', 'x', 'y', 'width', 'height', 'cx', 'cy', 'r', 'rx', 'ry', 'transform', 'fill-rule'].map(a => el.getAttribute(a) || '').join('|');
