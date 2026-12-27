// ===== 2단 탭 전환 =====
viewState.currentMainTab = 'nation';
viewState.currentSubTab = { setup: 'party', nation: 'symbol' };

// 표결 탭을 벗어날 때, 선택된 법안이 완전히 결론(가결/부결) 났으면 선택 초기화
function checkResetVoteSelectionOnLeave() {
    if(viewState.currentMainTab === 'law' && viewState.currentSubTab['law'] === 'vote' && simState.activeBillId) {
        const bill = simState.bills.find(b=>b.id===simState.activeBillId);
        if(bill && getBillOverallStatus(bill) !== 'pending') {
            simState.activeBillId = null;
        }
    }
}

// 국무회의 탭을 벗어날 때, 심의 중이던 법안이 이미 결론(가결/부결) 났으면 선택 초기화 (표결 탭과 동일한 패턴)
function checkResetCouncilSelectionOnLeave() {
    if(viewState.currentMainTab === 'cabinet' && viewState.currentSubTab['cabinet'] === 'council' && simState.activeCouncilBillId) {
        const bill = simState.bills.find(b=>b.id===simState.activeCouncilBillId);
        if(bill && getBillOverallStatus(bill) !== 'pending') {
            simState.activeCouncilBillId = null;
        }
    }
}

function switchMainTab(main) {
    checkResetVoteSelectionOnLeave();
    checkResetCouncilSelectionOnLeave();
    closeSeatInfoCard();
    viewState.currentMainTab = main;
    document.querySelectorAll('.main-tab-btn').forEach(b => b.classList.remove('active'));
    document.getElementById('mainTab' + main.charAt(0).toUpperCase() + main.slice(1)).classList.add('active');
    document.querySelectorAll('.main-tab-content').forEach(c => c.classList.remove('active'));
    document.getElementById('mainContent' + main.charAt(0).toUpperCase() + main.slice(1)).classList.add('active');
    if(main === 'election') { elecRenderList(); elecRenderRecords(); elecSwitchSub(elecActiveSub()); return; }
    switchSubTab(main, viewState.currentSubTab[main] || defaultSubTabFor(main), false);
}
function defaultSubTabFor(main) {
    return main === 'setup' ? 'party' : main === 'cabinet' ? 'system' : main === 'help' ? 'helpsetup' : main === 'vote' ? 'elecGeneral' : main === 'law' ? 'bill' : 'symbol';
}

function switchSubTab(main, sub, doMainSwitch = true) {
    // 구 위치(국가 > 선거 / ⚠) 호환 — 선거 메인탭으로 옮겨짐
    if(main === 'nation' && sub === 'election') { main = 'vote'; sub = 'elec' + viewState.electionInnerTab.charAt(0).toUpperCase() + viewState.electionInnerTab.slice(1); doMainSwitch = true; }
    if(main === 'nation' && sub === 'fraud') { main = 'vote'; doMainSwitch = true; }
    // 구 위치(국가 > 입법 > 국무회의) 호환 — 내각 > 국무회의로 옮겨짐
    if(main === 'nation' && sub === 'council') { main = 'cabinet'; doMainSwitch = true; }
    // 구 위치(국가 > 설정 > 의회/상징/날짜/저장) 호환 — 국가의 하위탭으로 펼쳐짐
    if(main === 'nation' && sub === 'config') sub = viewState.configInnerTab;
    // 구 위치(국가 > 저장) 호환 — 탭 바 오른쪽 "저장" 창으로 옮겨짐
    if(main === 'nation' && sub === 'save') { openSavePanel(); return; }
    // 구 위치(국가 > 날짜) 호환 — 날짜 줄의 ⚙로 여는 날짜 · 회기 설정 창으로 옮겨짐
    if(main === 'nation' && sub === 'date') { openDatePanel(); return; }
    // 구 위치(국가 > 의회) 호환 — 의회 > 의회 설정으로 옮겨짐
    if(main === 'nation' && sub === 'assembly') { main = 'setup'; doMainSwitch = true; }
    // 구 위치(국가 > 입법 / 기록) 호환 — 입법 메인탭으로 옮겨짐
    if(main === 'nation' && sub === 'legislation') { main = 'law'; sub = viewState.legislationInnerTab; doMainSwitch = true; }
    if(main === 'nation' && sub === 'record') { main = 'law'; sub = 'archive'; doMainSwitch = true; }
    if(main === 'law' && sub !== 'vote') checkResetVoteSelectionOnLeave();
    // 다른 메인 탭에서 바로 왔으면 메인 탭을 여는 쪽이 이 하위 탭까지 그린다 (예전에는 마지막에 보던 하위 탭을 그린 뒤 또 그렸다)
    if(doMainSwitch && viewState.currentMainTab !== main) {
        if(main === 'election') switchMainTab(main);
        else { if(sub !== 'council') checkResetCouncilSelectionOnLeave(); viewState.currentSubTab[main] = sub; switchMainTab(main); return; }
    }
    if(sub !== 'council') checkResetCouncilSelectionOnLeave();
    viewState.currentSubTab[main] = sub;
    const groupEl = document.getElementById('mainContent' + main.charAt(0).toUpperCase() + main.slice(1));
    if(!groupEl) return;
    groupEl.querySelectorAll('.sub-tab-btn').forEach(b => b.classList.remove('active'));
    groupEl.querySelectorAll('.sub-tab-content').forEach(c => c.classList.remove('active'));
    const btn = document.getElementById('subTab' + sub.charAt(0).toUpperCase() + sub.slice(1));
    const content = document.getElementById('content' + sub.charAt(0).toUpperCase() + sub.slice(1));
    if(btn) btn.classList.add('active');
    if(content) content.classList.add('active');
    // 의원 · 비례 · 이념 · 연정 목록은 refreshUI가 그린다 — 여기서 또 그리면 수백 장을 두 번 만든다
    if(sub === 'list') viewState.listMemberInnerTab = 'house';
    if(sub === 'members') viewState.membersInnerTab = 'house';
    refreshUI();
    if(main === 'nation') onConfigSubTabShown(sub);
    if(main === 'nation' && sub === 'territory') showTerritoryTab();
    if(main === 'nation' && sub === 'regions') showRegionsTab();
    if(sub === 'assembly') renderChamberLeaders();
    if(main === 'law') onLegislationSubTabShown(sub);
    if(sub === 'elecPresidential') onElectionSubTabShown('presidential');
    if(sub === 'elecGeneral') onElectionSubTabShown('general');
    if(sub === 'elecSettings') onElectionSubTabShown('settings');
    if(sub === 'elecCandidates') onElectionSubTabShown('candidates');
    if(sub === 'elecRecord') elecRenderRecords();
    if(sub === 'fraud') { renderFraudTab(); }
    if(sub === 'elecLocal' && window.PopVote) PopVote.renderLocal();
    if(sub === 'referendum' && window.PopVote) PopVote.renderRef();
    if(sub === 'settings') { switchSetupInnerTab('house'); }
    if(sub === 'system') {
        setGovType(simState.govType); setVetoHolder(simState.vetoHolder);
        Object.keys(EMERGENCY_POWERS).forEach(k => setEmergencyHolder(k, simState.emergencyPowers[k].holder));
    }
    if(sub === 'president') { renderPresidentSection(); renderEmergencyPowers(); }
    if(sub === 'pm') { renderPmSection(); renderDeputyPmsList(); renderEmergencyPowers(); }
    if(sub === 'cabinetmembers') { renderCabinetMembersList(); renderChairSection(); renderEmergencyPowers(); }
    if(sub === 'councilArchive') renderArchiveList('council');
    if(sub === 'sign') renderSignList();
    if(sub === 'council') { syncCouncilBillSelect(); renderCouncilActiveBillDisplay(); renderCouncilThresholdUI(); renderCabinetDisplay(); }
}

// 국가 하위탭 (상징/날짜/저장) — 구 국가 > 설정의 내부 탭. 의회는 의회 > 의회 설정으로 옮겨짐
viewState.configInnerTab = 'symbol';
// 예전 호출 호환: 국가의 해당 하위탭(의회는 의회 > 의회 설정)으로 이동
function switchConfigInnerTab(inner) {
    if(inner === 'assembly') { switchSubTab('setup', 'assembly'); return; }
    if(inner === 'save') { openSavePanel(); return; }
    if(inner === 'date') { openDatePanel(); return; }
    if(!['symbol','nationSettings'].includes(inner)) inner = 'symbol';
    switchSubTab('nation', inner);
}
// 국가 하위탭이 열릴 때 그 화면을 그린다 (switchSubTab에서 호출)
function onConfigSubTabShown(sub) {
    if(!['symbol','nationSettings'].includes(sub)) return;
    viewState.configInnerTab = sub;
    if(sub === 'symbol') renderNationConfig();
}

// 입법 메인탭 (제출/상정/표결/기록) — 구 국가 > 입법 · 기록. 국무회의는 내각 > 국무회의
viewState.legislationInnerTab = 'bill';
// 예전 호출 호환: 입법 메인탭의 해당 하위탭으로 이동
function switchLegislationInnerTab(inner) {
    if(inner === 'council') { switchSubTab('cabinet', 'council'); return; }
    if(!['bill','table','vote'].includes(inner)) inner = 'bill';
    switchSubTab('law', inner);
}
// 입법 하위탭이 열릴 때 그 화면을 그린다 (switchSubTab에서 호출)
function onLegislationSubTabShown(sub) {
    if(['bill','table','vote'].includes(sub)) viewState.legislationInnerTab = sub;
    if(sub === 'vote') { renderBulkPartyList(); syncBillSelect(); renderActiveBillDisplay(); updateConfirmButtons(); }
    if(sub === 'bill' || sub === 'table') renderBillList();
    if(sub === 'archive') renderArchiveList();
    if(sub === 'committee') renderCommitteeTab();
    if(sub === 'lawbook') renderLawBookTab();
    if(sub === 'constitution') renderConstitutionTab();
    renderLawPipeline();
    if(sub === 'bill' && !document.querySelector('#newBillArticles .art-row')) legisRenderArticleEditor('newBillArticles', []);
}

// 예전 호출 호환: 입법 기록은 입법 > 기록, 선거 기록은 선거 > 기록
function switchRecordInnerTab(inner) {
    if(inner === 'elecRecord') { switchSubTab('vote', 'elecRecord'); return; }
    switchSubTab('law', 'archive');
}

// 구버전 switchTab 호환
function switchTab(tabName) {
    if(['ideology','house','senate','coalition'].includes(tabName)) switchSubTab('setup', tabName==='house'||tabName==='senate'?'settings':tabName);
    else if(['bill','committee','table','vote','archive','lawbook','constitution'].includes(tabName)) switchSubTab('law', tabName);
}

// 의회 > 설정 내부 탭 (하원/상원/삼원)
viewState.setupInnerTab = 'house';
function switchSetupInnerTab(ch) {
    viewState.setupInnerTab = ch;
    ['house','senate','third'].forEach(c => {
        document.getElementById('innerTabSetup'+c.charAt(0).toUpperCase()+c.slice(1))?.classList.toggle('active', c===ch);
        document.getElementById('content'+c.charAt(0).toUpperCase()+c.slice(1))?.classList.toggle('active', c===ch);
    });
    flushLazyLists(); // 방금 보이게 된 원의 정당 목록
}

// 의회 › 정당 — 기존 카드(js/party-cards.js) 또는 목록과 파일(js/party-file.js, 베타). 어느 쪽을 그릴지는 party-file.js가 partyUi를 보고 정한다
function renderPartyInfoList() { window.HemiPartyFile?.render(); }

function toggleSystem() {
    const hasSenate = hasSenateChamber();
    const hasThird  = hasThirdChamber();
    document.getElementById('senateSection').style.display = hasSenate ? 'block' : 'none';
    document.getElementById('innerTabSetupSenate').style.display = hasSenate ? '' : 'none';
    document.getElementById('senateVoteResult').style.display = hasSenate ? 'block' : 'none';
    const thirdSection = document.getElementById('thirdSection');
    if(thirdSection) thirdSection.style.display = hasThird ? 'block' : 'none';
    const innerTabThird = document.getElementById('innerTabSetupThird');
    if(innerTabThird) innerTabThird.style.display = hasThird ? '' : 'none';
    const thirdVoteResult = document.getElementById('thirdVoteResult');
    if(thirdVoteResult) thirdVoteResult.style.display = hasThird ? 'block' : 'none';
    // 설정 탭 내부(하원/상원/삼원)에서 더 이상 존재하지 않는 의원실을 보고 있었다면 하원으로 전환
    if(!hasSenate && viewState.setupInnerTab === 'senate') switchSetupInnerTab('house');
    if(!hasThird && viewState.setupInnerTab === 'third') switchSetupInnerTab('house');
    // 비례 탭의 내부 탭도 동기화
    const listSenateBtn = document.getElementById('innerTabListSenate');
    if(listSenateBtn) listSenateBtn.style.display = hasSenate ? '' : 'none';
    const listThirdBtn = document.getElementById('innerTabListThird');
    if(listThirdBtn) listThirdBtn.style.display = hasThird ? '' : 'none';
    // 의회 > 의회 설정의 원별 반원 중앙 표시(의석 수/로고) 설정 블록도 동기화
    const centerSenateWrap = document.getElementById('chamberCenterSenateWrap');
    if(centerSenateWrap) centerSenateWrap.style.display = hasSenate ? '' : 'none';
    const centerThirdWrap = document.getElementById('chamberCenterThirdWrap');
    if(centerThirdWrap) centerThirdWrap.style.display = hasThird ? '' : 'none';
    // 디스플레이 탭 숨김
    const dispSenate = document.getElementById('dispTabSenate');
    if(dispSenate) dispSenate.style.display = hasSenate ? '' : 'none';
    const dispThird = document.getElementById('dispTabThird');
    if(dispThird) dispThird.style.display = hasThird ? '' : 'none';
    if(!hasSenate && document.querySelector('.disp-panel.active')?.id === 'dispPanelSenate') switchDispTab('house');
    if(!hasThird && document.querySelector('.disp-panel.active')?.id === 'dispPanelThird') switchDispTab('house');
    // 지역구 선택 버튼 숨기고 자동으로 하원 지역구 모드로 전환
    const senDistBtn = document.getElementById('districtChamberSenateBtn');
    if(senDistBtn) senDistBtn.style.display = hasSenate ? '' : 'none';
    const thirdDistBtn = document.getElementById('districtChamberThirdBtn');
    if(thirdDistBtn) thirdDistBtn.style.display = hasThird ? '' : 'none';
    if(!hasSenate && viewState.districtChamber === 'senate') districtSetChamber('house');
    if(!hasThird && viewState.districtChamber === 'third') districtSetChamber('house');
    // 존재하지 않는 의원실의 지역구 데이터 자체를 삭제 (뉴 지역구는 지도 자체는 유지, 그 원의 의석 수만 0으로)
    // 없어진 원이 따로 쓰던 지역구 지도는 함께 정리
    [['senate', hasSenate], ['third', hasThird]].forEach(([c, has]) => {
        if(has || !simState.districtSvgSplit[c]) return;
        districtDropSplitKeys(c);
        simState.districtSvgSplit[c] = false; simState.districtSvgMaps[c] = null; simState.districtOrder[c] = [];
    });
    if(!hasSenate && simState.districtGrid.senate && Object.keys(simState.districtGrid.senate).length > 0) {
        simState.districtGrid.senate = {};
        simState.districtMembers.senate = {};
        Object.values(simState.districtSeatCounts).forEach(s => { if(s) s.senate = 0; });
        districtRenderMap();
        elecUpdateDistrictInfo();
    }
    if(!hasThird && simState.districtGrid.third && Object.keys(simState.districtGrid.third).length > 0) {
        simState.districtGrid.third = {};
        simState.districtMembers.third = {};
        Object.values(simState.districtSeatCounts).forEach(s => { if(s) s.third = 0; });
        districtRenderMap();
        elecUpdateDistrictInfo();
    }
    renderBillList(); renderArchiveList(); syncBillSelect(); updateNames();
    elecUpdateLabels();
    elecUpdateDistrictInfo();
    renderChamberLeaders();
    applyMartialLawEffects();
    updateSplitDissolutionUI();
}

// 네온 모드의 터미널 표기("> 제목", ">> 버튼 <<")에서 기호만 span.tno-prompt로 감싼다 —
// 네온 모드에선 글자 그대로 보이고, 모던(라이트/다크) 모드는 css/modern.css가 기호를 숨긴다
function setPromptText(el, text, withSuffix = false) {
    if(!el) return;
    const pre = document.createElement('span');
    pre.className = 'tno-prompt';
    pre.textContent = withSuffix ? '>> ' : '> ';
    const parts = [pre, text];
    if(withSuffix) {
        const suf = document.createElement('span');
        suf.className = 'tno-prompt';
        suf.textContent = ' <<';
        parts.push(suf);
    }
    el.replaceChildren(...parts);
}

function updateNames() {
    const sName = document.getElementById('senateNameInput').value;
    const hName = document.getElementById('houseNameInput').value;
    const tNameEl = document.getElementById('thirdNameInput');
    const tName = tNameEl ? tNameEl.value : i18n('sim.contentSettings.7');
    setPromptText(document.getElementById('senateTitle'), sName);
    setPromptText(document.getElementById('houseTitle'), hName);
    const thirdTitleEl = document.getElementById('thirdTitle');
    if(thirdTitleEl) setPromptText(thirdTitleEl, tName);
    document.getElementById('houseVoteResultTitle').textContent = i18n('sim.nav.1', { hName });
    document.getElementById('senateVoteResultTitle').textContent = i18n('sim.nav.2', { sName });
    const thirdVoteResultTitle = document.getElementById('thirdVoteResultTitle');
    if(thirdVoteResultTitle) thirdVoteResultTitle.textContent = i18n('sim.nav.3', { tName });
    const innerSetupH = document.getElementById('innerTabSetupHouse');
    if(innerSetupH) innerSetupH.innerText = hName;
    const innerSetupS = document.getElementById('innerTabSetupSenate');
    if(innerSetupS) innerSetupS.innerText = sName;
    const innerSetupT = document.getElementById('innerTabSetupThird');
    if(innerSetupT) innerSetupT.innerText = tName;
    // 디스플레이 탭 이름
    const dispH = document.getElementById('dispTabHouse');
    const dispS = document.getElementById('dispTabSenate');
    const dispT = document.getElementById('dispTabThird');
    if(dispH) dispH.textContent = hName;
    if(dispS) dispS.textContent = sName;
    if(dispT) dispT.textContent = tName;
    const bulkH = document.getElementById('bulkHouseLabel');
    const bulkS = document.getElementById('bulkSenateLabel');
    const bulkT = document.getElementById('bulkThirdLabel');
    if(bulkH) bulkH.textContent = hName;
    if(bulkS) bulkS.textContent = sName;
    if(bulkT) bulkT.textContent = tName;
    const elecH = document.getElementById('elecHouseLabel');
    const elecS = document.getElementById('elecSenateLabel');
    const elecT = document.getElementById('elecThirdLabel');
    if(elecH) elecH.textContent = hName;
    if(elecS) elecS.textContent = sName;
    if(elecT) elecT.textContent = tName;
    const dcH = document.getElementById('districtChamberHouseLabel');
    const dcS = document.getElementById('districtChamberSenateLabel');
    const dcT = document.getElementById('districtChamberThirdLabel');
    if(dcH) dcH.textContent = hName;
    if(dcS) dcS.textContent = sName;
    if(dcT) dcT.textContent = tName;
    const probH = document.getElementById('innerTabElecProbHouse');
    const probS = document.getElementById('innerTabElecProbSenate');
    const probT = document.getElementById('innerTabElecProbThird');
    if(probH) probH.textContent = hName;
    if(probS) probS.textContent = sName;
    if(probT) probT.textContent = tName;
    elecRenderProbBars(); // 선거 탭의 읽기전용 지지율 바 제목도 즉시 갱신
    const membersH = document.getElementById('innerTabMembersHouse');
    const membersS = document.getElementById('innerTabMembersSenate');
    const membersT = document.getElementById('innerTabMembersThird');
    if(membersH) membersH.textContent = hName;
    if(membersS) membersS.textContent = sName;
    if(membersT) membersT.textContent = tName;
    const listH = document.getElementById('innerTabListHouse');
    const listS = document.getElementById('innerTabListSenate');
    const listT = document.getElementById('innerTabListThird');
    if(listH) listH.textContent = hName;
    if(listS) listS.textContent = sName;
    if(listT) listT.textContent = tName;
    const centerLabelH = document.getElementById('chamberCenterLabelHouse');
    const centerLabelS = document.getElementById('chamberCenterLabelSenate');
    const centerLabelT = document.getElementById('chamberCenterLabelThird');
    if(centerLabelH) centerLabelH.textContent = i18n('sim.nav.4', { hName });
    if(centerLabelS) centerLabelS.textContent = i18n('sim.nav.5', { sName });
    if(centerLabelT) centerLabelT.textContent = i18n('sim.nav.6', { tName });
    const distListH = document.getElementById('innerTabDistListHouse');
    const distListS = document.getElementById('innerTabDistListSenate');
    const distListT = document.getElementById('innerTabDistListThird');
    if(distListH) distListH.textContent = hName;
    if(distListS) distListS.textContent = sName;
    if(distListT) distListT.textContent = tName;
    // 카드 안 의석 레이블도 갱신 (renderCoalitions 제외로 무한루프 방지)
    renderIdeologyList();
    renderPartyList('house');
    renderPartyList('senate');
    renderPartyList('third');
    renderPartyInfoList();
    updateConfirmButtons();
    // 해산권 분할 체크박스 문구 및 비상 권한 선포 버튼("◯◯ 해산" 등)에 쓰인 원 이름도 함께 갱신
    const splitSenateLabel = document.getElementById('splitDissolutionSenateLabel');
    const splitHouseLabel = document.getElementById('splitDissolutionHouseLabel');
    if(splitSenateLabel) splitSenateLabel.textContent = sName;
    if(splitHouseLabel) splitHouseLabel.textContent = hName;
    renderEmergencyPowers();
    // 그동안 원 이름이 바뀌어도 갱신되지 않던 고정 버튼들 — 대선/총리선거 "기준 원" 선택,
    // 성향(SVG) 탭·여론>권역 탭의 원 선택 버튼 (전체 재렌더 대신 텍스트만 가볍게 갱신)
    const presElecH = document.getElementById('presElecChamberHouseBtn');
    const presElecS = document.getElementById('presElecChamberSenateBtn');
    const presElecT = document.getElementById('presElecChamberThirdBtn');
    if(presElecH) presElecH.textContent = hName;
    if(presElecS) presElecS.textContent = sName;
    if(presElecT) presElecT.textContent = tName;
    const tendSvgH = document.getElementById('tendencySvgChamberHouseBtn');
    const tendSvgS = document.getElementById('tendencySvgChamberSenateBtn');
    const tendSvgT = document.getElementById('tendencySvgChamberThirdBtn');
    if(tendSvgH) tendSvgH.textContent = hName;
    if(tendSvgS) tendSvgS.textContent = sName;
    if(tendSvgT) tendSvgT.textContent = tName;
    const regionH = document.getElementById('innerTabRegionHouse');
    const regionS = document.getElementById('innerTabRegionSenate');
    const regionT = document.getElementById('innerTabRegionThird');
    if(regionH) regionH.textContent = hName;
    if(regionS) regionS.textContent = sName;
    if(regionT) regionT.textContent = tName;
}

// ── 세이브 데이터 언어 (1.6.0) ──
// 세이브에 든 이름 · 제목은 화면 언어와 상관없이 그대로 둔다. 데이터가 어느 언어로 쓰였는지만 기억한다(meta.dataLang).
// (예전에는 언어 정보가 없는 세이브를 다른 언어 화면에서 열면 사전 번역으로 기본 이름을 한 번 바꿨다 — 사전 번역을 없애며 함께 없앰)
viewState.dataLang = null;

// 화면 갱신 — 자료 맞추기는 늘 하고, 목록은 지금 보이는 것만 다시 그린다 (v1.7.1 성능).
// 안 보이는 목록(다른 탭 · 접힌 패널)은 "다시 그려야 함"으로만 적어 두었다가 보이는 순간 그린다:
//   탭을 옮기면 switchSubTab이 다시 refreshUI를 부르고, 안쪽 탭 전환처럼 그 밖의 길은 flushLazyLists가 맡는다.
// 목록 내용은 정당 · 이념 등 자료에서 다시 만드는 것이라 건너뛰어도 저장 · 계산 결과는 같다 (tests/perf/measure.cjs로 전후 비교)
const LAZY_LISTS = [
    ['ideologyList', () => renderIdeologyList()],
    ['partyListHouse', () => renderPartyList('house')],
    ['partyListSenate', () => renderPartyList('senate')],
    ['partyListThird', () => renderPartyList('third')],
    ['coalitionList', () => renderCoalitions()],
    ['partyInfoList', () => renderPartyInfoList()],
];
viewState.lazyListDirty = new Set();
const lazyListShown = id => { const el = document.getElementById(id); return !!el && (el.checkVisibility ? el.checkVisibility() : el.getClientRects().length > 0); }; // checkVisibility는 배치를 다시 계산하지 않는다
function flushLazyLists() {
    if(!viewState.lazyListDirty.size) return;
    LAZY_LISTS.concat(LAZY_MAPS).forEach(([id, draw]) => { if(viewState.lazyListDirty.has(id) && lazyListShown(id)) { viewState.lazyListDirty.delete(id); draw(); } });
}
// 지역구 지도 · 성향 지도 · 지역구 목록 — 세이브를 통째로 바꿀 때(열기 · 실행 취소) 안 보이면 비워 두고, 보이는 순간 그린다.
// 지역구 250곳 · 정당 20개면 도형이 5천 개라, 닫힌 탭의 지도를 두 번씩 그리느라 여는 시간이 0.2초쯤 늘었다
const LAZY_MAPS = [
    ['districtSvgWrap', () => districtRenderMap()],
    ['tendencyMaps', () => tendencyRenderMaps()],
    ['districtListPanel', () => renderDistrictListPanel()],
];
viewState.hiddenMapsLater = 0;
function withHiddenMapsLater(fn) {
    viewState.hiddenMapsLater++;
    try { return fn(); } finally { viewState.hiddenMapsLater--; }
}
// 그리기 함수 앞에서 — 지금 안 그려도 되면 비우고 적어 둔 뒤 true
function drawMapLater(id) {
    if(!viewState.hiddenMapsLater || lazyListShown(id)) { viewState.lazyListDirty.delete(id); return false; }
    document.getElementById(id)?.replaceChildren(); // 이전 세이브의 지도가 남지 않게
    viewState.lazyListDirty.add(id);
    return true;
}
function refreshUI() {
    noteStateTouched(); // 실행 취소 캐시 — 안 보이는 목록만 바뀌어 화면 변화가 없어도 "상태가 바뀌었을 수 있음"
    syncDistrictIndependentLinks();
    syncIndependents();
    syncListMembers();
    const shownLists = LAZY_LISTS.map(([id]) => lazyListShown(id)); // 그리기 전에 한꺼번에 본다
    LAZY_LISTS.forEach(([id, draw], i) => { if(shownLists[i]) { viewState.lazyListDirty.delete(id); draw(); } else viewState.lazyListDirty.add(id); });
    renderListMemberList();
    renderMembersList();
}
// 탭 전환 말고 다른 길로 목록이 보이게 될 때 (안쪽 탭 · 창 크기) — 보이는 순간 밀린 목록을 그린다
document.addEventListener('DOMContentLoaded', () => {
    if(typeof IntersectionObserver !== 'function') return;
    const io = new IntersectionObserver(entries => { if(entries.some(e => e.isIntersecting)) flushLazyLists(); });
    LAZY_LISTS.concat(LAZY_MAPS).forEach(([id]) => { const el = document.getElementById(id); if(el) io.observe(el); });
});

function isValidHex(hex) { return /^#[0-9A-F]{6}$/i.test(hex); }

// ── 공통 드래그 정렬 유틸리티 ──────────────
// handleEl: 드래그 시작점(⋮⋮ 아이콘), containerId: 카드들이 들어있는 컨테이너 id,
// cardSelector: 카드 클래스 선택자, arr: 재정렬할 배열, renderFn: 재정렬 후 다시 그릴 함수
function startDragReorder(handleEl, containerId, cardSelector, arr, renderFn) {
    handleEl.addEventListener('pointerdown', e => {
        e.preventDefault();
        let card = handleEl.closest(cardSelector);
        if(!card) return;
        let idx = Array.from(card.parentElement.querySelectorAll(cardSelector)).indexOf(card);
        const startY = e.clientY;
        card.classList.add('drag-lifted');

        // 카드가 포인터를 따라 실시간으로 움직여야 "잡고 옮기는" 느낌이 나므로,
        // 재정렬이 일어나기 전까지는 translateY로 포인터 이동량만큼 계속 따라가게 함.
        // .drag-lifted의 transform 트랜지션(0.12s)이 걸려 있으면 포인터를 따라가는 게 아니라
        // 뒤늦게 쫓아오는 것처럼 보여 오히려 둔하게 느껴지므로, 드래그 중엔 트랜지션을 끔
        function followPointer(dy) {
            card.style.transition = 'none';
            card.style.transform = `translateY(${dy}px) scale(1.02)`;
        }
        followPointer(0);

        function onMove(ev) {
            followPointer(ev.clientY - startY);

            const container = document.getElementById(containerId);
            if(!container) return;
            const cards = Array.from(container.querySelectorAll(cardSelector));
            const mouseY = ev.clientY;
            // 드래그 중인 카드 자신은 포인터를 따라 계속 움직이므로(translateY), 그 카드의
            // getBoundingClientRect()도 그만큼 이동해 있어 기준으로 삼으면 안 됨 — 나머지
            // 카드들의 "원래" 위치만 보고, 그중 마우스보다 위에 있는 개수로 새 자리를 정함
            let newIdx = 0;
            cards.forEach((c, i) => {
                if(i === idx) return;
                const rect = c.getBoundingClientRect();
                const mid = rect.top + rect.height/2;
                if(mouseY >= mid) newIdx++;
            });
            newIdx = Math.max(0, Math.min(newIdx, arr.length-1));
            if(newIdx !== idx) {
                const [moved] = arr.splice(idx, 1);
                arr.splice(newIdx, 0, moved);
                idx = newIdx;
                // 정당 목록을 드래그로 옮기면 이념순 자동정렬이 그 순서를 되돌리지 않도록 수동정렬로 전환
                // (화살표 버튼으로 옮길 때의 moveParty()와 동일한 처리)
                if(arr === simState.parties) simState.manualSort = true;
                renderFn();
                requestAnimationFrame(() => {
                    const newCards = document.getElementById(containerId)?.querySelectorAll(cardSelector);
                    if(newCards && newCards[idx]) {
                        card = newCards[idx]; // renderFn이 DOM을 새로 만들었으므로 카드 참조를 다시 잡음
                        card.classList.add('drag-lifted');
                        followPointer(0); // 새 카드는 이미 해당 자리에 놓였으므로 오프셋 없이 시작
                    }
                });
            }
        }
        function onUp() {
            document.removeEventListener('pointermove', onMove);
            document.removeEventListener('pointerup', onUp);
            document.querySelectorAll('.drag-lifted').forEach(el => { el.classList.remove('drag-lifted'); el.style.transform = ''; });
            renderFn();
            if(typeof simulate === 'function') simulate();
        }
        document.addEventListener('pointermove', onMove);
        document.addEventListener('pointerup', onUp);
    });
}
