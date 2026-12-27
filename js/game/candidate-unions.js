// 대선/총리선거 후보 명단 — 기준 원에 참여 중이고 활동 금지되지 않은 정당들 (무소속도 정당 탭에서
// "무소속" 항목을 추가해두었다면 다른 정당과 동일하게 후보로 출마 가능)

// ===== 후보 단일화 — 선거 전에 여러 정당의 후보를 한 명으로 합쳐 출마 =====
// candidateUnions = [{ id, name, partyIds:[...], pres: 대선·총리 선거에 적용, district: 총선 지역구에 적용,
//                      method, mix, transfer, nominee, primaryResult }]
// 한 정당은 단일화 하나에만 들어갈 수 있고, 두 정당 이상 모여야 효력이 있다.
// 단일후보 정하기(method, 1.6.8):
//   'top' 지지율 1위(기본) — 대선·총리 선거는 기준 원 지지율, 총선 지역구는 그 지역구 성향이 가장 높은 참여 정당
//   'share' 지지율 비례 분배 — 총선 지역구를 참여 정당의 전체 지지율 비율대로 나눠 맡음(각자 상대적으로 강한 지역구부터),
//           대선·총리 선거는 지지율 비례 추첨
//   'primary' 예비선거 — 경선 득표 = 참여 정당 지지(지역구 성향 · 대선은 기준 원 지지율) (100−mix)% + 일반 유권자 여론조사
//           (유동층 — 전국 지지율 × 친화도 0.5~1.5) mix% + 흔들림. 총선 지역구는 선거마다 지역구별로, 대선·총리 선거는
//           "치르기"로 한 번 정해 둔다(u.nominee — 정하기 전에는 지지율 1위)
// 결집률(transfer, %): 후보를 내지 않는 참여 정당의 표가 단일후보에게 가는 비율 (경선을 치르면 승복 효과로 +5%p).
//   총선 지역구에서 결집하지 않은 표는 단일화 밖 정당에게 득표 비율대로 흩어진다 (비례 투표는 따로)
simState.candidateUnions = [];
const unionNationalSupport = (pid, chamber) => Math.max(0, Number(simState.elecStore[chamber || 'house']?.[pid]?.prob) || 0);
// 단일후보 정하는 방식 목록 — 후보 단일화와 지방선거 연대(js/vassals.js)가 함께 쓴다. 1.6.9 정치(js/politics.js)가 add로 방식을 더한다
//   kind 'top' — 지지율 1위
//   kind 'split' — 단위(지역구)들을 몫(weights(members, chamber))대로 나눠 맡음(각자 상대적으로 강한 단위부터), 대선 · 총리 선거는 몫 비례 추첨
//   kind 'pick' — 단위마다 고름: pick(members, scoreOf, ctx) → 정당 | null, 대선 · 총리 선거는 pickPres(members, chamber)
//   kind 'primary' — 예비선거
const CAND_METHODS = [
    { id: 'top', label: i18n('sim.union.1'), kind: 'top', hint: i18n('sim.union.2') },
    { id: 'share', label: i18n('sim.union.3'), kind: 'split', weights: (members, ch) => members.map(p => unionNationalSupport(p.id, ch)),
        hint: i18n('sim.union.4'),
        localHint: i18n('sim.union.5') },
    { id: 'primary', label: i18n('sim.union.6'), kind: 'primary',
        hint: u => i18n('sim.union.7', { mix: 100 - u.mix, mix2: u.mix }) },
];
// 몫대로 나눠 맡기 — units: 단위 id 목록, weights: 정당마다 몫, tendOf(unit, partyId): 그 단위에서의 지지
// 반환 { 단위 id: 정당 id } — 몫(최대 잔여)만큼, 참여 정당 안에서 상대적으로 강한 단위부터
function candSplitAssign(members, units, weights, tendOf) {
    let w = weights.map(x => Math.max(0, Number(x) || 0));
    if(!w.some(x => x > 0)) w = members.map(p => units.reduce((a, k) => a + (tendOf(k, p.id) || 0), 0));
    if(!w.some(x => x > 0)) w = members.map(() => 1);
    const ws = w.reduce((a, b) => a + b, 0);
    const quota = w.map(x => Math.floor(x / ws * units.length));
    const rems = w.map((x, i) => [x / ws * units.length - quota[i], i]).sort((a, b) => b[0] - a[0]);
    for(let left = units.length - quota.reduce((a, b) => a + b, 0), j = 0; left > 0; left--, j++) quota[rems[j % rems.length][1]]++;
    const pairs = [];
    units.forEach(k => {
        const vals = members.map(p => tendOf(k, p.id) || 0);
        const sum = vals.reduce((a, b) => a + b, 0);
        members.forEach((p, i) => pairs.push([sum > 0 ? vals[i] / sum : 1 / members.length, k, i]));
    });
    pairs.sort((a, b) => b[0] - a[0]);
    const map = {};
    pairs.forEach(([, k, i]) => { if(map[k] != null || quota[i] <= 0) return; map[k] = members[i].id; quota[i]--; });
    return map;
}
const candMethod = id => CAND_METHODS.find(m => m.id === id) || null;
window.HemiCandMethods = {
    list: CAND_METHODS,
    find: id => candMethod(id) || CAND_METHODS[0],
    has: id => !!candMethod(id),
    add(m) { if(m && m.id && !candMethod(m.id)) CAND_METHODS.splice(CAND_METHODS.findIndex(x => x.kind === 'primary'), 0, m); },
    hint: (m, u) => (typeof m.hint === 'function' ? m.hint(u) : m.hint || ''),
    splitAssign: candSplitAssign,
    primaryScores: (members, localShare, chamber, mix) => unionPrimaryScores(members, localShare, chamber, mix),
    nationalSupport: unionNationalSupport,
};
function cleanCandidateUnion(u) {
    const num = (v, d) => Number.isFinite(Number(v)) ? Math.max(0, Math.min(100, Number(v))) : d;
    return { id: String(u.id || ('u' + Math.random().toString(36).slice(2, 8))), name: String(u.name || ''), partyIds: u.partyIds, pres: u.pres !== false, district: u.district !== false,
        method: candMethod(u.method) ? u.method : 'top', mix: num(u.mix, 50), transfer: num(u.transfer, 100),
        nominee: u.nominee ?? null, primaryResult: u.primaryResult && typeof u.primaryResult === 'object' ? u.primaryResult : null };
}
const unionTransfer = u => Math.min(100, (u.transfer ?? 100) + (window.HemiCandMethods.find(u.method).kind === 'primary' ? 5 : 0)) / 100;
// 예비선거 득표율 { partyId: % } — localShare(p): 참여 정당 지지 안에서의 몫(0~1)
function unionPrimaryScores(members, localShare, chamber, mix) {
    const m = Math.max(0, Math.min(100, Number(mix ?? 50))) / 100;
    const appeal = members.map(p => Math.max(0.1, unionNationalSupport(p.id, chamber)) * (0.5 + Math.random()));
    const as = appeal.reduce((a, b) => a + b, 0) || 1;
    const raw = members.map((p, i) => Math.max(0, ((1 - m) * localShare(p) + m * appeal[i] / as) * 100 + (Math.random() * 6 - 3)));
    const rs = raw.reduce((a, b) => a + b, 0) || 1;
    return Object.fromEntries(members.map((p, i) => [p.id, Math.round(raw[i] / rs * 1000) / 10]));
}
// 나눠 맡기(split) — 지역구 키 → 후보를 내는 참여 정당 id
localState.unionShareCache = null; // 한 번의 지역구 개표(elecSimulateDistricts) 동안만 — 지역구마다 다시 계산하지 않게
function unionShareMapFor(u, chamber) {
    const M = window.HemiCandMethods.find(u.method);
    const ck = u.id + '|' + u.method + '|' + chamber;
    if(localState.unionShareCache && localState.unionShareCache[ck]) return localState.unionShareCache[ck];
    const members = candidateUnionMembers(u);
    const keys = Object.keys(simState.districtGrid[chamber] || {}).filter(k => simState.districtGrid[chamber][k] && (simState.districtMapMode !== 'svg' || (simState.districtSeatCounts[k]?.[chamber] || 0) > 0));
    const tend = (k, pid) => simState.districtMapMode === 'svg' ? districtTendencyValue(k, chamber, pid) : (Number(simState.tendencyData[pid]?.[k]) || 0);
    const map = candSplitAssign(members, keys, M.weights ? M.weights(members, chamber) : members.map(() => 1), tend);
    if(localState.unionShareCache) localState.unionShareCache[ck] = map;
    return map;
}
function unionLeadFor(u, members, out, scope, ctx) {
    const top = () => members.reduce((best, p) => (out[p.id] || 0) > (out[best.id] || 0) ? p : best, members[0]);
    const byId = id => members.find(p => String(p.id) === String(id)) || null;
    const M = window.HemiCandMethods.find(u.method);
    if(M.kind === 'top') return top();
    if(scope === 'pres') return byId(u.nominee) || top();
    const ch = ctx?.chamber || 'house';
    if(M.kind === 'split') return (ctx?.key != null && byId(unionShareMapFor(u, ch)[ctx.key])) || top();
    if(M.kind === 'pick') return (M.pick && M.pick(members, p => out[p.id] || 0, { ...ctx, chamber: ch })) || top();
    const total = members.reduce((a, p) => a + (out[p.id] || 0), 0);
    if(total <= 0) return top();
    const sc = unionPrimaryScores(members, p => (out[p.id] || 0) / total, ch, u.mix);
    return members.reduce((best, p) => sc[p.id] > sc[best.id] ? p : best, members[0]);
}
// 대선 · 총리 선거의 단일후보를 정해 둔다 — 지지율 비례 추첨 또는 예비선거 (기준 원 지지율)
function runCandidateUnionNominee(id) {
    const u = simState.candidateUnions.find(x => x.id === id);
    if(!u) return;
    const ch = simState.presElectionChamberBasis;
    const members = candidateUnionMembers(u).filter(p => p.status !== 'banned' && p.status !== 'dissolved');
    if(members.length < 2) return;
    const sup = members.map(p => unionNationalSupport(p.id, ch));
    const total = sup.reduce((a, b) => a + b, 0);
    const M = window.HemiCandMethods.find(u.method);
    let scores, winner;
    if(M.kind === 'split') {
        // 몫 비례 추첨
        let w = (M.weights ? M.weights(members, ch) : members.map(() => 1)).map(x => Math.max(0, Number(x) || 0));
        if(!w.some(x => x > 0)) w = members.map(() => 1);
        const ws = w.reduce((a, b) => a + b, 0);
        scores = Object.fromEntries(members.map((p, i) => [p.id, Math.round(w[i] / ws * 1000) / 10]));
        let r = Math.random() * ws;
        winner = members.find((p, i) => (r -= w[i]) < 0) || members[members.length - 1];
    } else if(M.kind === 'pick') {
        winner = (M.pickPres && M.pickPres(members, ch)) || members[Math.floor(Math.random() * members.length)];
        scores = null;
    } else {
        scores = unionPrimaryScores(members, p => total > 0 ? unionNationalSupport(p.id, ch) / total : 1 / members.length, ch, u.mix);
        winner = members.reduce((best, p) => scores[p.id] > scores[best.id] ? p : best, members[0]);
    }
    u.nominee = winner.id;
    u.primaryResult = { method: u.method, scores, date: typeof formatNationDate === 'function' ? formatNationDate() : '' };
    if(!scores) u.primaryResult.scores = {};
    renderCandidateUnions();
}
function candidateUnionMembers(u) {
    return (u?.partyIds || []).map(id => simState.parties.find(p => String(p.id) === String(id))).filter(Boolean);
}
function activeCandidateUnions(scope) {
    return simState.candidateUnions.filter(u => u[scope] && candidateUnionMembers(u).length >= 2);
}
function candidateUnionOf(partyId, scope) {
    return activeCandidateUnions(scope).find(u => u.partyIds.some(id => String(id) === String(partyId))) || null;
}
function candidateUnionLabel(u) {
    return u.name?.trim() || candidateUnionMembers(u).map(p => p.name).join(' · ');
}
// 정당별 점수 표 { partyId: 값 }에 단일화를 적용 — 단일후보(정하는 방식은 위)에게 나머지 참여 정당의 점수를 결집률만큼 몰아주고 나머지는 0
// ctx: { chamber, key } — 총선 지역구의 지지율 비례 분배 · 예비선거가 어느 원 · 지역구인지 안다
// 반환: { scores, withdrawn:Set(후보를 내지 않은 정당 id) }
function applyCandidateUnions(scores, scope, ctx) {
    const out = { ...scores };
    const withdrawn = new Set();
    activeCandidateUnions(scope).forEach(u => {
        const members = candidateUnionMembers(u).filter(p => p.id in out);
        if(members.length < 2) return;
        const lead = unionLeadFor(u, members, out, scope, ctx);
        const others = members.reduce((sum, p) => sum + (p !== lead ? (out[p.id] || 0) : 0), 0);
        const t = unionTransfer(u);
        members.forEach(p => { if(p !== lead) { out[p.id] = 0; withdrawn.add(String(p.id)); } });
        out[lead.id] = (out[lead.id] || 0) + others * t;
        // 결집하지 않은 표는 단일화 밖 정당에게 득표 비율대로 (지역구 — 대선 · 총리 선거는 그만큼 줄어든다)
        if(t < 1 && scope === 'district') {
            const memberIds = new Set(members.map(p => String(p.id)));
            const rest = Object.keys(out).filter(id => !memberIds.has(String(id)));
            const rs = rest.reduce((a, id) => a + (out[id] || 0), 0);
            if(rs > 0) rest.forEach(id => { out[id] += others * (1 - t) * (out[id] || 0) / rs; });
        }
    });
    return { scores: out, withdrawn };
}
function addCandidateUnion() {
    simState.candidateUnions.push(cleanCandidateUnion({ id: 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: '', partyIds: [], pres: true, district: true }));
    renderCandidateUnions();
}
function removeCandidateUnion(id) {
    simState.candidateUnions = simState.candidateUnions.filter(u => u.id !== id);
    renderCandidateUnions();
}
function updateCandidateUnion(id, field, value) {
    const u = simState.candidateUnions.find(x => x.id === id);
    if(!u) return;
    u[field] = value;
    if(field === 'method') { u.nominee = null; u.primaryResult = null; } // 방식을 바꾸면 정해 둔 대선 단일후보는 다시
    if(field !== 'name') renderCandidateUnions();
}
function toggleCandidateUnionParty(id, partyId, on) {
    const u = simState.candidateUnions.find(x => x.id === id);
    if(!u) return;
    const pid = String(partyId);
    if(on) {
        // 다른 단일화에 있던 정당이면 그쪽에서 빼 온다
        simState.candidateUnions.forEach(x => { x.partyIds = x.partyIds.filter(v => String(v) !== pid); });
        const party = simState.parties.find(p => String(p.id) === pid);
        if(party) u.partyIds.push(party.id);
    } else {
        u.partyIds = u.partyIds.filter(v => String(v) !== pid);
    }
    renderCandidateUnions();
}
function renderCandidateUnions() {
    const box = document.getElementById('candidateUnionList');
    if(!box) return;
    // 없어진 정당은 목록에서 정리
    simState.candidateUnions.forEach(u => { u.partyIds = u.partyIds.filter(id => simState.parties.some(p => String(p.id) === String(id))); });
    if(!simState.candidateUnions.length) {
        box.innerHTML = `<div style="color:#555;font-size:0.78rem;margin-bottom:6px;">${escapeHtmlText(i18n('sim.union.8'))}</div>`;
    } else {
        box.innerHTML = simState.candidateUnions.map(u => {
            const members = candidateUnionMembers(u);
            const inOther = pid => simState.candidateUnions.some(x => x !== u && x.partyIds.some(v => String(v) === String(pid)));
            return `
                    <div class="cand-union" style="border:1px solid #2a2a2a;background:#0a0c10;padding:8px;margin-bottom:8px;">
                        <div style="display:flex;gap:6px;align-items:center;margin-bottom:6px;">
                            <input type="text" value="${escapeHtmlText(u.name || '')}" placeholder="${escapeHtmlText(i18n('sim.union.9'))}"
                                style="flex:1;min-width:0;box-sizing:border-box;background:#000;border:1px solid #333;color:var(--tno-text);font-family:inherit;font-size:0.85rem;padding:5px 6px;"
                                onchange="updateCandidateUnion('${u.id}','name',this.value)">
                            <button onclick="removeCandidateUnion('${u.id}')" style="background:transparent;border:1px solid #663333;color:#cc6666;font-family:inherit;font-size:0.75rem;padding:4px 8px;cursor:pointer;white-space:nowrap;">${escapeHtmlText(i18n('sim.union.10'))}</button>
                        </div>
                        <div style="display:flex;flex-wrap:wrap;gap:4px 10px;margin-bottom:6px;">
                            ${livingParties(u.partyIds).map(p => {
                        const on = u.partyIds.some(v => String(v) === String(p.id));
                        return `<label style="display:flex;align-items:center;gap:4px;font-size:0.8rem;color:${on ? 'var(--tno-text)' : '#777'};cursor:pointer;" title="${inOther(p.id) ? escapeHtmlText(i18n('sim.union.11')) : ''}">
                                    <input type="checkbox" ${on ? 'checked' : ''} onchange="toggleCandidateUnionParty('${u.id}','${p.id}',this.checked)">
                                    <span style="width:8px;height:8px;border-radius:50%;background:${p.color};flex-shrink:0;"></span>${escapeHtmlText(p.name)}${inOther(p.id) ? ' <span style="color:#555;">*</span>' : ''}
                                </label>`;
                    }).join('')}
                        </div>
                        <div style="display:flex;flex-wrap:wrap;gap:4px 12px;font-size:0.78rem;color:#888;">
                            <label style="display:flex;align-items:center;gap:4px;cursor:pointer;"><input type="checkbox" ${u.pres ? 'checked' : ''} onchange="updateCandidateUnion('${u.id}','pres',this.checked)"> ${escapeHtmlText(i18n('sim.union.12'))}</label>
                            <label style="display:flex;align-items:center;gap:4px;cursor:pointer;"><input type="checkbox" ${u.district ? 'checked' : ''} onchange="updateCandidateUnion('${u.id}','district',this.checked)"> ${escapeHtmlText(i18n('sim.union.13'))}</label>
                        </div>
                        ${candidateUnionMethodHtml(u, members)}
                        ${members.length < 2 ? `<div style="color:#886644;font-size:0.72rem;margin-top:4px;">${escapeHtmlText(i18n('sim.union.14'))}</div>` : ''}
                    </div>`;
        }).join('');
    }
    renderElectionCandidatesConfig();
}

// 단일후보 정하는 방식 · 경선 비율 · 결집률, 대선 · 총리 선거 단일후보 (1.6.8)
function candidateUnionMethodHtml(u, members) {
    const H = window.HemiCandMethods;
    const M = H.find(u.method);
    const m = M.id;
    const btn = x => `<button type="button" class="system-radio-btn ${m === x.id ? 'active' : ''}" onclick="updateCandidateUnion('${u.id}','method','${x.id}')">${x.label}</button>`;
    const numIn = (field, val) => `<input type="number" min="0" max="100" value="${val}" style="width:4.5em;box-sizing:border-box;background:#000;border:1px solid #333;color:var(--tno-text);font-family:inherit;font-size:0.8rem;padding:3px 4px;"
                onchange="updateCandidateUnion('${u.id}','${field}',Math.max(0,Math.min(100,parseFloat(this.value)||0)))">`;
    const nom = members.find(p => String(p.id) === String(u.nominee));
    const res = u.primaryResult && nom ? Object.entries(u.primaryResult.scores || {}).sort((a, b) => b[1] - a[1])
        .map(([pid, v]) => `${escapeHtmlText(simState.parties.find(p => String(p.id) === String(pid))?.name || '?')} ${v}%`).join(' · ') : '';
    const action = M.kind === 'primary' ? (nom ? i18n('sim.union.15') : i18n('sim.union.16')) : M.kind === 'split' ? (nom ? i18n('sim.union.17') : i18n('sim.union.18')) : (nom ? i18n('sim.union.19') : i18n('sim.union.20'));
    const presBox = u.pres && M.kind !== 'top' && members.length >= 2 ? `
                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:6px;font-size:0.78rem;color:#888;">
                    <span>${escapeHtmlText(i18n('sim.union.21'))} ${nom ? `<b style="color:var(--tno-text);">${escapeHtmlText(nom.name)}</b>${res ? ` (${M.kind === 'primary' ? escapeHtmlText(i18n('sim.union.22')) : escapeHtmlText(i18n('sim.union.23'))} ${res})` : ''}` : escapeHtmlText(i18n('sim.union.24'))}</span>
                    <button type="button" onclick="runCandidateUnionNominee('${u.id}')" style="background:transparent;border:1px solid #444;color:var(--tno-text);font-family:inherit;font-size:0.75rem;padding:3px 8px;cursor:pointer;">${action}</button>
                </div>` : '';
    return `
                <div style="margin-top:8px;font-size:0.78rem;color:#888;">${escapeHtmlText(i18n('sim.union.25'))}</div>
                <div class="system-radio-group" style="margin:4px 0;flex-wrap:wrap;">${H.list.map(btn).join('')}</div>
                <div style="display:flex;flex-wrap:wrap;gap:4px 14px;align-items:center;font-size:0.78rem;color:#888;">
                    ${M.kind === 'primary' ? `<label style="display:flex;align-items:center;gap:4px;">${escapeHtmlText(i18n('sim.union.26'))} ${numIn('mix', u.mix)}%</label>` : ''}
                    <label style="display:flex;align-items:center;gap:4px;">${escapeHtmlText(i18n('sim.union.27'))} ${numIn('transfer', u.transfer)}%</label>
                </div>
                <div style="color:#666;font-size:0.72rem;margin-top:4px;line-height:1.5;">${H.hint(M, u)} ${escapeHtmlText(i18n('sim.union.28'))}</div>
                ${presBox}`;
}
