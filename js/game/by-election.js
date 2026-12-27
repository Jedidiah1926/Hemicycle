// ── 의회 반영 ──────────────────────────
// 보궐선거: 궐석 지역구만 대상으로 즉시 재선거 (애니메이션 없이 즉시 반영)
async function elecRunByElection(chamber, vacantKeys, chamberName) {
    const allResults = elecSimulateDistricts(chamber); // 현재 활성 지역구 전체에 대한 결과
    const seatKey = seatKeyFor(chamber);
    const summary = [];
    // 궐석 자리(중대선거구면 "키#2" 등)를 지역구별로 묶어, 그 지역구에서 많이 득표한 정당부터 빈자리 수만큼만 채운다
    // (예전엔 중대선거구의 빈자리 하나에 그 지역구 의석 수만큼 정당 의석이 더해지고 당선자는 원래 키에 덮어썼다)
    const byDistrict = {};
    vacantKeys.forEach(k => { const base = districtBaseKey(chamber, k); (byDistrict[base] = byDistrict[base] || []).push(k); });
    Object.entries(byDistrict).forEach(([base, keys]) => {
        const ranked = districtSeatListFrom(elecBuildDistrictSeatBreakdown(allResults.filter(r => r.key === base))[base]);
        if(!ranked.length) return;
        keys.forEach((k, i) => {
            const party = simState.parties.find(p=>String(p.id)===String(ranked[i % ranked.length]));
            if(!party) return;
            party[seatKey] = (party[seatKey]||0) + 1;
            simState.districtMembers[chamber][k] = { name:'', partyId: party.id, factionId:null, vacant:false };
            summary.push(`${districtMemberLabel(chamber, k)} : ${party.name}`);
        });
        districtSyncSeatResultFromMembers(chamber, base);
    });
    simulate(); refreshUI();
    switchDispTab(chamber);
    showCustomAlert(i18n('sim.district.97', { chamberName, summary: summary.join('\n') }));
}

function elecApplyToParliament() {
    // 여러 의원실을 한 번에 개표했을 경우 대기 중인 모든 의원실 결과를 순서대로 반영
    // (마지막 의원실 결과만 elecLastResult에 남아 있어, 예전에는 그 의원실만 반영되고
    // 나머지 의원실은 지역구 당선자 정보가 비어 있는 채로 남는 문제가 있었음)
    const pending = Object.keys(simState.elecLastResults);
    // 이미 반영한 결과는 다시 반영하지 않는다 — 예전엔 두 번 누르거나 보궐선거 · 수동 편집 뒤에 누르면
    // 지난 총선 결과로 의회가 조용히 되돌아갔다
    if(pending.length === 0) {
        if(simState.elecLastResult && !simState.elecLastResult.applied) pending.push(simState.elecLastResult.chamber || (simState.elecLastResult.isSenate?'senate':'house'));
        else { showCustomAlert(i18n('sim.district.98')); return; }
    }

    let hadFactions = false;
    let hadSplit = false;
    let lastCh = null;
    pending.forEach(ch => {
        const result = simState.elecLastResults[ch] || simState.elecLastResult;
        if(!result) return;
        const { seatMap, districtResults } = result;
        const seatKey = seatKeyFor(ch);
        const regionTotals = regionSeatTotalsByParty(ch); // 직접 지정한 권역 선거구 의석은 선거와 별개로 유지
        simState.parties.forEach(p => {
            const s = seatMap.find(x=>x.id===p.id);
            const prevTotal = p[seatKey] || 0;
            const prevF = (p.factions || []).map(f => f[seatKey] || 0);
            p[seatKey] = (s?.n||0) + (regionTotals[p.id] || 0);
            if((p.factions||[]).length > 0) {
                if(p.factionElection === 'split') {
                    // 나눠서: 새 의석을 파벌 몫대로 (지역 기반 파벌은 그 지역구 득표 몫)
                    const split = factionSplitSeats(p, ch, p[seatKey], prevTotal, prevF);
                    p.factions.forEach(f => { f[seatKey] = split[f.id] || 0; });
                    hadSplit = true;
                } else {
                    // 합쳐서: 파벌 의석은 선거 이전 분포이므로 무효화 (재분배 필요)
                    hadFactions = true;
                    p.factions.forEach(f => { f[seatKey] = 0; });
                }
            }
        });
        // 지역구 당선자 개별 정보 생성 (이름은 비워둠 — 의회>의원 탭에서 입력)
        // 중대선거구는 의석마다 한 명씩 (원래 키 + "키#2" …) — 예전엔 같은 키에 덮어써서 지역구마다 한 명만 남았다
        if(Array.isArray(districtResults) && districtResults.length > 0) {
            const breakdown = elecBuildDistrictSeatBreakdown(districtResults);
            Object.keys(breakdown).forEach(key => districtSetSeatMembers(ch, key, districtSeatListFrom(breakdown[key]), false));
            simState.districtSeatResults[ch] = breakdown;
        }
        // 전체 의석 상한으로 당선이 무효가 된 지역구 — 남은 당선자가 없으면 자리를 비운다 (지난 당선자가 남지 않게)
        const dropped = [...new Set(result.droppedDistrictKeys || [])];
        if(dropped.length > 0) {
            const kept = new Set((districtResults || []).map(d => d.key));
            dropped.filter(k => !kept.has(k)).forEach(k => districtSetSeatMembers(ch, k, [], false));
        }
        lastCh = ch;
    });
    simState.elecLastResults = {};
    if(simState.elecLastResult) simState.elecLastResult.applied = true;
    // 총선 반영으로 의회가 새로 구성되므로, 선포돼 있던 의회 해산은 여기서만 해제된다.
    // 해산권이 원별로 분할돼 있으면, 이번에 반영된 원(pending)의 해산만 해제된다
    // 한 원만 해산한 경우엔 그 원의 선거가 반영될 때만 해제
    const dissolvedLabel = emergencyPowerLabel('dissolution');
    const scopeNow = dissolutionScope();
    const wasDissolved = simState.emergencyPowers.dissolution.active && (scopeNow === 'all' || pending.includes(scopeNow));
    if(wasDissolved) simState.emergencyPowers.dissolution.active = false;
    const releasedSenate = simState.emergencyPowers.dissolutionSenate.active && pending.includes('senate');
    if(releasedSenate) simState.emergencyPowers.dissolutionSenate.active = false;
    const releasedHouse = simState.emergencyPowers.dissolutionHouse.active && pending.includes('house');
    if(releasedHouse) simState.emergencyPowers.dissolutionHouse.active = false;
    if(wasDissolved || releasedSenate || releasedHouse) renderEmergencyPowers();
    simulate(); refreshUI();
    if(lastCh) switchDispTab(lastCh);
    if(hadFactions) {
        showCustomAlert(i18n('sim.district.99') + (hadSplit ? ("\n" + i18n('sim.district.100')) : ''));
    }
    if(wasDissolved) {
        showCustomAlert(i18n('sim.district.101', { dissolvedLabel }));
    } else if(releasedSenate && releasedHouse) {
        showCustomAlert(i18n('sim.district.102'));
    } else if(releasedSenate) {
        showCustomAlert(i18n('sim.district.103'));
    } else if(releasedHouse) {
        showCustomAlert(i18n('sim.district.104'));
    }
}

// ── 재개표 ────────────────────────────
function elecRerun() {
    if(!simState.elecLastResult) return;
    elecRun(true);
}

// ── 선거 기록 저장 ────────────────────
function elecSaveRecord(title, year, chamber, seatMap, weightedResult, districtResults) {
    const hName = document.getElementById('houseNameInput')?.value||i18n('sim.contentSettings.5');
    const sName = document.getElementById('senateNameInput')?.value||i18n('sim.contentSettings.6');
    const tName = document.getElementById('thirdNameInput')?.value||i18n('sim.contentSettings.7');
    const chamberDisplayName = chamber==='senate'?sName:chamber==='third'?tName:hName;
    // 실제 개표에 쓰인 가중치 총합 대비 각 정당의 비중 = 그 선거의 실제 득표율(추정치가 아닌 결과 그 자체)
    const wTotal = (weightedResult||[]).reduce((s,x)=>s+(x.w||0),0);
    const record = {
        id: 'er'+Date.now(),
        title: title || i18n('sim.district.105'),
        year:  year  || '?',
        gameDate: formatNationDate(), // 선거일 — 그때의 게임 날짜
        chamber: chamberDisplayName,
        chamberType: chamber,
        isSenate: chamber==='senate',
        savedAt: new Date().toISOString(),
        parties: simState.parties.map(p => {
            const w = weightedResult.find(x=>x.id===p.id);
            const s = seatMap.find(x=>x.id===p.id);
            return { id:p.id, name:p.name, color:p.color, prob: (w && wTotal>0) ? w.w/wTotal : 0, seats: s?.n||0 };
        }),
        totalSeats: seatMap.reduce((a,b)=>a+b.n,0),
        districtResults: (districtResults || []).map(d => ({ ...d, districtName: simState.districtNames[chamber][d.key] || '' }))
    };
    simState.elecRecords.unshift(record);
    elecRenderRecords();
}
