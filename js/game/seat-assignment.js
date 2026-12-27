// ── 의원 ↔ 반원 좌석 배정 (1.6.0 의석 번호 통일) ──
// 반원 좌석 번호(왼쪽부터 1, 2, …)를 기준으로, 정당마다 그 정당 좌석에 소속 의원을 차례로 앉힌다 —
// 파벌 좌석에는 그 파벌 의원을 먼저, 나머지는 지역구 의원(지역구 순서) → 비례대표 순. 무소속은 좌석마다 개별 의원이 정해져 있다.
// 의원 키: 지역구 'd:<지역구 키>' · 비례 'l:<정당 id>:<의원 id>' · 비례 무소속 'i:<무소속 id>'
viewState.seatMaps = { house: [], senate: [], third: [] };
localState.seatAssignCache = {};
function seatAssignments(ch) {
    if(localState.seatAssignCache[ch]) return localState.seatAssignCache[ch];
    const map = viewState.seatMaps[ch] || [];
    const out = { byMember: {}, bySeat: [] };
    const seatsByParty = new Map();
    map.forEach((d, i) => {
        if(d.partyId == null) return;
        const k = String(d.partyId);
        if(!seatsByParty.has(k)) seatsByParty.set(k, []);
        seatsByParty.get(k).push(i);
    });
    const sit = (key, i) => { out.byMember[key] = i; out.bySeat[i] = key; };
    simState.parties.forEach(p => {
        const seats = seatsByParty.get(String(p.id)) || [];
        if(!seats.length) return;
        if(p.ideologyId === IND_IDEOLOGY_ID) {
            seats.forEach(i => {
                const ind = map[i].independentId ? simState.independents.find(x => x.id === map[i].independentId) : null;
                if(ind) sit(ind.districtKey ? 'd:' + ind.districtKey : 'i:' + ind.id, i);
            });
            return;
        }
        const members = [];
        (typeof districtMemberKeys === 'function' ? districtMemberKeys(ch) : []).forEach(k => {
            const m = simState.districtMembers[ch]?.[k];
            if(m && !m.vacant && String(m.partyId) === String(p.id)) members.push({ key: 'd:' + k, factionId: m.factionId || null });
        });
        (simState.listMembers[ch]?.[p.id] || []).forEach(m => { if(!m.vacant) members.push({ key: 'l:' + p.id + ':' + m.id, factionId: m.factionId || null }); });
        const used = new Set();
        const byFaction = {};
        seats.forEach(i => { const f = map[i].factionId; if(f != null) (byFaction[f] = byFaction[f] || []).push(i); });
        Object.entries(byFaction).forEach(([fid, fseats]) => {
            const fm = members.filter(m => !used.has(m.key) && m.factionId != null && String(m.factionId) === String(fid));
            fseats.forEach((i, n) => { const m = fm[n]; if(m) { sit(m.key, i); used.add(m.key); } });
        });
        const rest = members.filter(m => !used.has(m.key));
        let r = 0;
        seats.forEach(i => { if(out.bySeat[i] || r >= rest.length) return; const m = rest[r++]; sit(m.key, i); used.add(m.key); });
    });
    localState.seatAssignCache[ch] = out;
    return out;
}
function independentSeatNo(ind) {
    return ind ? memberSeatNo(ind.chamber, ind.districtKey ? 'd:' + ind.districtKey : 'i:' + ind.id) : null;
}
// 의원의 좌석 번호 (1부터) — 궐석 · 좌석에 앉지 못한 의원은 null
function memberSeatNo(ch, key) {
    const i = seatAssignments(ch).byMember[key];
    return i == null ? null : i + 1;
}
// 좌석에 앉은 의원 정보 — 좌석 정보 카드용 { name, place }
function seatMemberInfo(ch, i) {
    const key = seatAssignments(ch).bySeat[i];
    if(!key) return null;
    if(key.startsWith('d:')) {
        const dk = key.slice(2);
        const m = simState.districtMembers[ch]?.[dk];
        const ind = simState.independents.find(x => x.chamber === ch && x.districtKey === dk);
        const party = m ? simState.parties.find(p => p.id === m.partyId) : null;
        const name = party?.ideologyId === IND_IDEOLOGY_ID ? (ind?.name || '') : (m?.name || '');
        return { name, place: typeof districtMemberLabel === 'function' ? districtMemberLabel(ch, dk) : dk, kind: 'district' };
    }
    if(key.startsWith('l:')) {
        const [, pid, mid] = key.split(':');
        const m = (simState.listMembers[ch]?.[pid] || simState.listMembers[ch]?.[parseInt(pid)] || []).find(x => String(x.id) === mid);
        return { name: m?.name || '', place: i18n('sim.mainContentSetup.6'), kind: 'list' };
    }
    const ind = simState.independents.find(x => x.id === key.slice(2));
    return { name: ind?.name || '', place: i18n('sim.mainContentSetup.6'), kind: 'list' };
}

function drawChamber(cvsId, map, total, chamber) {
    const cvs = document.getElementById(cvsId);
    if(!cvs) return;
    viewState.lastChamberDraw[cvsId] = { map, total, chamber };
    // CSS width:100%는 유지한 채, 부모(래퍼)의 실제 렌더 너비만 측정
    // (cvs 자체의 style.width를 px로 고정하지 않아야 매번 컨테이너 크기 변화에 반응함)
    const parent = cvs.parentElement;
    let width = parent?.clientWidth || parent?.offsetWidth || cvs.clientWidth || 566;
    if(width <= 50) return; // 너무 좁으면 스킵
    const dpr = renderDpr();
    const heightBuffer = 160;
    const cssHeight = width / 2 + heightBuffer;
    cvs.width  = width * dpr;
    cvs.height = cssHeight * dpr;
    // style.width는 100%로 유지, height만 픽셀로 지정 (width는 항상 부모를 따라감)
    cvs.style.height = cssHeight + "px";
    const ctx = cvs.getContext('2d');
    ctx.scale(dpr, dpr);

    const CX = width / 2;
    const CY = (width / 2 + heightBuffer) - 60;

    ctx.clearRect(0, 0, width, cvs.height/dpr);
    if(total <= 0) return;

    // Geometry
    const minR = width * 0.15;
    const maxR = (width / 2) - 10;
    let best = null;
    const calc = (rows) => {
        const dotR_est = Math.max(0.5, (maxR - minR) / rows / 2.2);
        let cap = 0, rRows = [];
        for(let i=0; i<rows; i++) {
            const r = minR + i * (dotR_est * 2.2) + dotR_est;
            const c = Math.floor((Math.PI * r) / (dotR_est * 2.2));
            rRows.push({r, c}); cap += c;
        }
        return { cap, rows, dotR: dotR_est, rRows };
    };
    for(let r=3; r<30; r++) { let res=calc(r); if(res.cap>=total){best=res;break;} }
    if(!best) best = calc(30);

    const { dotR, rRows } = best;
    if(dotR <= 0) return; // 반지름이 0 이하면 그릴 수 없음
    let pts = [];
    let totalCap = rRows.reduce((a,b)=>a+b.c, 0);
    let currentPoints = 0;
    rRows.forEach((row, rI) => {
        let count = Math.round(total * (row.c / totalCap));
        if(rI === rRows.length-1) count = total - currentPoints;
        currentPoints += count;
        if(count > 0) {
            for(let i=0; i<count; i++) {
                let angle = Math.PI - (Math.PI / (count > 1 ? count-1 : 1)) * i;
                if(count===1) angle = Math.PI/2;
                pts.push({ x: CX + row.r * Math.cos(angle), y: CY - row.r * Math.sin(angle) });
            }
        }
    });
    pts.forEach(p => { p.angle = Math.atan2(CY - p.y, p.x - CX); });
    pts.sort((a,b) => b.angle - a.angle);

    // Save dot positions for click detection
    localState.dotCache[chamber] = pts.map((pt, i) => ({
        x: pt.x, y: pt.y, r: dotR,
        cx: CX, cy: CY,
        color: map[i]?.color || '#222',
        strokeColor: map[i]?.strokeColor || null,
        strokeDashed: map[i]?.strokeDashed || false,
        isRuling: map[i]?.isRuling || false,
        externalSupport: map[i]?.externalSupport || false,
        partyName: map[i]?.partyName || 'Vacant',
        partyStatus: map[i]?.partyStatus || 'active',
        ideology: map[i]?.ideology || '-',
        coalitionName: map[i]?.coalitionName || null,
        factionName: map[i]?.factionName || null,
        independentName: map[i]?.independentName || null,
        independentSeatIndex: map[i]?.independentSeatIndex || null,
        partyId: map[i]?.partyId ?? null,
        factionId: map[i]?.factionId ?? null,
        independentId: map[i]?.independentId || null,
    }));

    const highlightGov = document.getElementById('chkGovHighlight').checked;
    const chamberVoteState = simState.voteState[chamber] || {};

    // Draw dots (with vote state)
    pts.forEach((pt, i) => {
        if(i >= map.length) return;
        const d = map[i];
        // 활동 금지된 정당은 표결에 참여할 수 없으므로 표결 색을 반영하지 않음
        const look = seatVoteLook(chamber, i, d);
        const voteColor = look.fill;
        const radius = Math.max(0.5, dotR * 0.85);

        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius, 0, Math.PI*2);
        ctx.fillStyle = voteColor || d.color;
        ctx.fill();

        // Stroke: party/coalition/gov (투표 중 미투표 좌석은 공석처럼)
        if(look.blank || look.ring) { // 투표 연출 중에는 정당 · 여당 테두리 없이
            ctx.strokeStyle = look.ring || VOTE_BLANK_STROKE;
            ctx.lineWidth = 1;
            ctx.stroke();
        } else if(d.partyStatus === 'banned') {
            ctx.shadowColor = "rgba(255, 0, 85, 0.8)";
            ctx.shadowBlur = 10;
            ctx.strokeStyle = "#ff0055";
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.shadowBlur = 0;
        } else if(d.isRuling && highlightGov) {
            ctx.shadowColor = govHlGlow("rgba(255, 215, 0, 0.8)");
            ctx.shadowBlur = 10;
            ctx.strokeStyle = govHl("#ffd700");
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.shadowBlur = 0;
        } else if(d.strokeColor) {
            ctx.strokeStyle = d.strokeColor;
            ctx.lineWidth = d.strokeDashed ? 1.5 : 1;
            if(d.strokeDashed) ctx.setLineDash([2,2]);
            ctx.stroke();
            if(d.strokeDashed) ctx.setLineDash([]);
        }

        // If voted, overlay party color as border so color stays visible (투표 연출 중에는 표결 색 계열)
        if(voteColor && !look.blank) {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, radius, 0, Math.PI*2);
            ctx.strokeStyle = look.ring || d.color;
            ctx.lineWidth = 2.5;
            ctx.stroke();
        }

        // 마우스를 올린 좌석 · 정보 카드를 연 좌석: 살짝 커지며 떠오름
        if(viewState.hoveredSeat[chamber] === i || seatIsSelected(chamber, i)) drawSeatFocus(ctx, pt.x, pt.y, dotR, (typeof voteColor !== 'undefined' && voteColor) || d.color, seatIsSelected(chamber, i));
    });

    // Center label
    drawChamberCenter(ctx, CX, CY, total, chamber, cvsId, width);
    // 표결 결과 화면(모은 자리)이 떠 있으면 그것으로 다시 그림
    if(viewState.voteSortView[chamber]) redrawChamber(cvsId, chamber);
}
