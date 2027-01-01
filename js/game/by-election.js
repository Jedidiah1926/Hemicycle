// ── 의회 반영 ──────────────────────────
// 보궐선거: 궐석 지역구만 대상으로 즉시 재선거 (애니메이션 없이 즉시 반영)
async function elecRunByElection(chamber, vacantKeys, chamberName) {
    const allResults = elecSimulateDistricts(chamber); // 현재 활성 지역구 전체에 대한 결과
    const vacancies = vacantKeys.map(key=>({key,base:districtBaseKey(chamber,key)}));
    const filled = HemiElection.constituencies.fillVacancies(simState,chamber,vacancies,allResults);
    const summary = filled.map(({key,party})=>`${districtMemberLabel(chamber,key)} : ${party.name}`);
    for(const base of new Set(filled.map(x=>x.base))) districtSyncSeatResultFromMembers(chamber,base);
    simulate(); refreshUI();
    switchDispTab(chamber);
    const perception=electionDayPerception();
    if(filled.length) window.HemiKit?.mods.links?.api?.registerBallot?.('special',perception,
        simState.parties.filter(p=>partyRunsInChamber(p,chamber)).map(p=>({id:p.id,n:filled.filter(x=>x.party.id===p.id).length})));
    showCustomAlert(i18n('sim.district.97', { chamberName, summary: summary.join('\n') }) + '\n' + i18n('voteTrust.title') + ' · ' + perception.score + '/40');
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

    if (pending.some(ch=>electionFrozen((simState.elecLastResults[ch] || simState.elecLastResult)?.recordId))) {
        showCustomAlert(i18n('sim.integrity.frozen')); return;
    }
    let hadFactions = false;
    let hadSplit = false;
    let lastCh = null;
    pending.forEach(ch => {
        const result = simState.elecLastResults[ch] || simState.elecLastResult;
        if(!result) return;
        const { seatMap, districtResults } = result;
        const flags = HemiElection.applyChamberSeats(simState.parties, ch, seatMap,
            regionSeatTotalsByParty(ch), factionSplitSeats);
        hadSplit ||= flags.hadSplit;
        hadFactions ||= flags.hadFactions;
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
    const {wasDissolved,releasedSenate,releasedHouse} =
        HemiElection.emergency.release(simState.emergencyPowers,chamberList(),pending);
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
    const {recordId} = simState.elecLastResult;
    const r = simState.elecRecords.find(x=>x.id===recordId);
    if (r?.review) {
        if (electionFrozen(recordId)) return showCustomAlert(i18n('sim.integrity.frozen'));
        r.review.count = HemiElection.recountMandates(r);
        if (typeof noteStateTouched==='function') noteStateTouched();
        return showCustomAlert(i18n('sim.integrity.'+(r.review.count.mismatch?'different':'matched')));
    }
    elecRun(true);
}

// ── 선거 기록 저장 ────────────────────
function elecSaveRecord(title, year, chamber, seatMap, weightedResult, districtResults, perception) {
    const hName = document.getElementById('houseNameInput')?.value||i18n('sim.contentSettings.5');
    const sName = document.getElementById('senateNameInput')?.value||i18n('sim.contentSettings.6');
    const tName = document.getElementById('thirdNameInput')?.value||i18n('sim.contentSettings.7');
    const chamberDisplayName = chamber==='senate'?sName:chamber==='third'?tName:hName;
    // 실제 개표에 쓰인 가중치 총합 대비 각 정당의 비중 = 그 선거의 실제 득표율(추정치가 아닌 결과 그 자체)
    const wTotal = (weightedResult||[]).reduce((s,x)=>s+(x.w||0),0);
    const record = {
        perception,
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
        districtResults: (districtResults || []).map(d => ({ ...d, districtName: window.HemiElectoral?.name(chamber, d.key) || simState.districtNames[chamber][d.key] || '' }))
    };
    simState.elecRecords.unshift(record);
    elecRenderRecords();
}
