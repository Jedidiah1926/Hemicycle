/* ===== SIMULATE & DRAW ===== */
function simulate() {
    noteStateTouched(); // 실행 취소 캐시 — 안 보이는 목록만 바뀌어 화면 변화가 없어도 "상태가 바뀌었을 수 있음"
    const isBicameral = hasSenateChamber();
    const highlightGov = document.getElementById('chkGovHighlight').checked;
    const sTotal = parseInt(document.getElementById('senateTotal').value) || 100;
    const hTotal = parseInt(document.getElementById('houseTotal').value) || 300;
    // 이름을 비운 정당은 공석으로 세던 문제 — 이름이 비면 "이름 없는 정당"으로 (예전 세이브 · 다른 화면에서 비운 것도 여기서)
    simState.parties.forEach(p => { if(!String(p.name ?? '').trim()) p.name = unnamedPartyName(p); });
    ['houseTotal', 'senateTotal', 'thirdTotal'].forEach(id => { const n = parseInt(document.getElementById(id)?.value); if(n >= 1) viewState.lastChamberTotal[id] = n; });

    if(!simState.manualSort) {
        simState.parties.sort((a,b) => {
            const ia = ideologySortKey(a.ideologyId);
            const ib = ideologySortKey(b.ideologyId);
            if(a.ideologyId===IND_IDEOLOGY_ID && b.ideologyId!==IND_IDEOLOGY_ID) return 1;
            if(b.ideologyId===IND_IDEOLOGY_ID && a.ideologyId!==IND_IDEOLOGY_ID) return -1;
            return ia - ib;
        });
    }

    const rulingCoal = simState.coalitions.find(c=>c.isRuling);
    const getMap = (targetTotal, chamberKey, checkKey) => {
        const seatKey = chamberKey;
        const active = simState.parties.filter(p=>p[checkKey]);
        let map = [];
        active.forEach(p => {
            const cnt = p[chamberKey];
            const coal = simState.coalitions.find(c=>c.members.includes(p.id));
            const isPartyRuling = p.isRuling;
            const isCoalRuling  = !isPartyRuling && (coal && coal.isRuling);
            const isGov = isPartyRuling || isCoalRuling;
            const isExtSupport = !isGov && rulingCoal && rulingCoal.externalSupporters?.includes(p.id);
            // 각외협력 정당은 (다른 연정 소속이더라도) 그 연정 카드가 아니라 각외협력 항목으로 별도 집계
            const effectiveCoal = (isExtSupport || (isPartyRuling && !(coal && coal.isRuling))) ? null : coal;
            let stroke = null;
            let strokeDashed = false;
            if(highlightGov && isGov) stroke = govHl("var(--tno-gold)");
            else if(effectiveCoal) stroke = effectiveCoal.color;
            if(isExtSupport && rulingCoal) { stroke = highlightGov ? govHl('#ffd700') : rulingCoal.color; strokeDashed = true; }

            const factions = (p.factions||[]).filter(f=>(f[seatKey]||0)>0);
            if(factions.length > 0) {
                let placed = 0;
                factions.forEach(f => {
                    const fc = factionSeatColor(p, f);
                    const fKey = `${p.id}__${f.id}`;
                    // 파벌 자체가 연정 멤버인지만 체크 (당 연정 폴백 없음)
                    const fCoal = simState.coalitions.find(c=>c.members.includes(fKey));
                    const fCoalRuling = !isPartyRuling && (fCoal && fCoal.isRuling);
                    const fIsGov = isPartyRuling || fCoalRuling;
                    const fEffCoal = (isPartyRuling && !(fCoal && fCoal.isRuling)) ? null : fCoal; // 당 연정 폴백 제거
                    const fStroke = highlightGov&&fIsGov ? govHl('var(--tno-gold)') : (fEffCoal?fEffCoal.color:null);
                    for(let k=0; k<(f[seatKey]||0); k++){
                        if(map.length>=targetTotal) break;
                        map.push({color:fc, partyId:p.id, factionId:f.id, partyName:p.name, factionName:f.name, partyStatus:p.status||'active',
                            ideology:ideologyName(f.ideologyId)||ideologyName(p.ideologyId)||'?',
                            coalitionName:fEffCoal?.name, strokeColor:fStroke, isRuling:fIsGov, externalSupport:isExtSupport?(rulingCoal.externalSupportLabel||i18n('sim.auto.23')):false});
                    }
                    placed += f[seatKey]||0;
                });
                for(let k=placed; k<cnt; k++){
                    if(map.length>=targetTotal) break;
                    map.push({color:p.color, partyId:p.id, factionId:null, partyName:p.name, factionName:null, partyStatus:p.status||'active',
                        ideology:ideologyName(p.ideologyId)||'?',
                        coalitionName:effectiveCoal?.name, strokeColor:stroke, strokeDashed, isRuling:isGov, externalSupport:isExtSupport?(rulingCoal.externalSupportLabel||i18n('sim.auto.23')):false});
                }
            } else {
                const isIndParty = p.ideologyId === IND_IDEOLOGY_ID;
                const chName = chamberKey==='seatsHouse'?'house':chamberKey==='seatsSenate'?'senate':'third';
                const indList = isIndParty ? simState.independents.filter(x=>x.chamber===chName).sort((a,b)=>a.seatIndex-b.seatIndex) : [];
                for(let k=0; k<cnt; k++) {
                    if(map.length >= targetTotal) break;
                    const indEntry = indList[k];
                    // 무소속 개별 의원: 소속 연정에 따라 테두리만 반영 (채우기 색은 회색 그대로 유지)
                    let indStroke = stroke, indDashed = strokeDashed, indIsGov = isGov, indCoalName = effectiveCoal?.name;
                    let indExtSupport = isExtSupport?(rulingCoal.externalSupportLabel||i18n('sim.auto.23')):false;
                    if(isIndParty && indEntry) {
                        const indKey = 'ind__' + indEntry.id;
                        const indCoal = simState.coalitions.find(c => c.members.includes(indKey));
                        const indExtCoal = !indCoal && rulingCoal ? (rulingCoal.externalSupporters?.includes(indKey) ? rulingCoal : null) : null;
                        if(indCoal) {
                            indIsGov = !!indCoal.isRuling;
                            indStroke = highlightGov && indIsGov ? govHl('var(--tno-gold)') : indCoal.color;
                            indDashed = false;
                            indCoalName = indCoal.name;
                            indExtSupport = false;
                        } else if(indExtCoal) {
                            indIsGov = false;
                            indStroke = highlightGov ? govHl('#ffd700') : indExtCoal.color;
                            indDashed = true;
                            indCoalName = null;
                            indExtSupport = indExtCoal.externalSupportLabel || i18n('sim.auto.23');
                        } else {
                            // 이 의원은 개별적으로 연정/각외협력 어디에도 속하지 않음 — 정당 전체 각외협력 여부와 무관하게 일반 무소속으로 표시
                            indExtSupport = false;
                        }
                    }
                    map.push({color:p.color, partyId:p.id, factionId:null, independentId: indEntry?.id || null, partyName:p.name, factionName:null, partyStatus:indEntry?.status || p.status || 'active',
                        ideology:ideologyName(p.ideologyId)||'?',
                        coalitionName:indCoalName, strokeColor:indStroke, strokeDashed:indDashed, isRuling:indIsGov, externalSupport:indExtSupport,
                        independentName: indEntry?.name || null, independentSeatIndex: indEntry?.seatIndex || null});
                }
            }
        });
        while(map.length < targetTotal) map.push({color:'#222', partyName:'Vacant', factionName:null, ideology:'-', strokeColor:'#333', isRuling:false, externalSupport:false});
        return map;
    };

    const hMap = getMap(hTotal, 'seatsHouse', 'inHouse');
    viewState.seatMaps = { house: hMap, senate: [], third: [] }; // 좌석 순서(번호) — 의원 ↔ 좌석 배정의 기준 (drawChamber 여부와 무관)
    localState.seatAssignCache = {};
    drawChamber('houseCanvas', hMap, hTotal, 'house');
    updateStats('houseStats', hMap, hTotal);

    if(isBicameral) {
        const sMap = getMap(sTotal, 'seatsSenate', 'inSenate');
        viewState.seatMaps.senate = sMap;
        drawChamber('senateCanvas', sMap, sTotal, 'senate');
        updateStats('senateStats', sMap, sTotal);
    }

    if(hasThirdChamber()) {
        const tTotal = parseInt(document.getElementById('thirdTotal')?.value) || 100;
        const tMap = getMap(tTotal, 'seatsThird', 'inThird');
        viewState.seatMaps.third = tMap;
        drawChamber('thirdCanvas', tMap, tTotal, 'third');
        updateStats('thirdStats', tMap, tTotal);
    }

    updateVoteResults();
    renderBulkPartyList();
    if(viewState.currentSubTab?.law === 'bill') renderBillList();
    checkPmConfirmationBills();
    checkNoConfidenceBills();
    checkMartialLawLiftBills();
    renderCabinetDisplay();
}
