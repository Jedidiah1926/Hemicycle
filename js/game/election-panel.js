// ─────────────────────────────────────────
// 선거 결과 view 전환
// ─────────────────────────────────────────
function elecSetView(view, chamber) {
    const suf = chamber.charAt(0).toUpperCase() + chamber.slice(1);
    const arcDiv  = document.getElementById('elecViewArc'+suf);
    const distDiv = document.getElementById('elecViewDistrict'+suf);
    const arcBtn  = document.getElementById('elecViewArcBtn'+suf);
    const distBtn = document.getElementById('elecViewDistrictBtn'+suf);
    if(!arcDiv) return;
    if(view === 'arc') {
        arcDiv.style.display=''; distDiv.style.display='none';
        arcBtn.style.background='var(--tno-neon)'; arcBtn.style.color='#000'; arcBtn.style.borderColor='var(--tno-neon)';
        distBtn.style.background='transparent'; distBtn.style.color='#555'; distBtn.style.borderColor='#333';
    } else {
        arcDiv.style.display='none'; distDiv.style.display='';
        distBtn.style.background='var(--tno-neon)'; distBtn.style.color='#000'; distBtn.style.borderColor='var(--tno-neon)';
        arcBtn.style.background='transparent'; arcBtn.style.color='#555'; arcBtn.style.borderColor='#333';
    }
}

// ─────────────────────────────────────────
// 선거 하위탭 전환
// ─────────────────────────────────────────
// 여론 하위 탭 (성향 · 지지율). 지역구 · 권역은 1.6.0부터 국가 › 지역구 지도 · 국가 › 권역 — 예전 호출은 그쪽으로 보낸다
function elecSwitchSub(sub) {
    if(sub === 'district') { switchSubTab('nation', 'territory'); return; }
    if(sub === 'region') { switchSubTab('nation', 'regions'); return; }
    // 종합 · 시민 성향(tendency) · 시민 지지율(prob) · 이민자 성향(mtendency) · 이민자 지지율(mprob)
    // 이민자 탭은 시민 탭과 같은 화면을 쓰고, 그 화면이 이민자 성향을 고치도록 js/people.js가 데이터를 바꿔 끼운다 (HemiOpinionLayer)
    const OPINION_SUBS = ['overview','tendency','prob','mtendency','mprob'];
    if(!OPINION_SUBS.includes(sub)) sub = 'overview';
    const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
    const view = sub === 'mtendency' ? 'tendency' : sub === 'mprob' ? 'prob' : sub;
    if(typeof window.HemiOpinionLayer === 'function') window.HemiOpinionLayer(sub === 'mtendency' || sub === 'mprob' ? 'migrant' : 'citizen', sub);
    OPINION_SUBS.forEach(s => document.getElementById(`elecSubTab${cap(s)}`)?.classList.toggle('active', s===sub));
    ['overview','tendency','prob'].forEach(s => document.getElementById(`elecSub${cap(s)}`)?.classList.toggle('active', s===view));
    sub = view;
    if(sub === 'overview') {
        if(typeof window.HemiOpinionOverview === 'function') window.HemiOpinionOverview();
        const activeDispTab = document.querySelector('.disp-tab-btn.active')?.dataset.tab;
        if(activeDispTab === 'district' || activeDispTab === 'tendency' || activeDispTab === 'region') switchDispTab('house');
    }
    if(sub === 'prob') elecRenderList();
    if(sub === 'tendency') {
        document.getElementById('dispTabTendency').style.display = '';
        switchDispTab('tendency');
        setTimeout(() => { tendencyRenderMaps(); }, 80);
    }
    if(sub === 'prob') {
        // 지지율 탭은 지역구/성향 지도와 무관하므로, 그 지도들이 우측 패널에 남아 보이던 상태였다면 다른 탭으로 전환
        const activeDispTab = document.querySelector('.disp-tab-btn.active')?.dataset.tab;
        if(activeDispTab === 'district' || activeDispTab === 'tendency' || activeDispTab === 'region') switchDispTab('house');
    }
}
// 여론 탭을 열 때 지금 고른 하위 탭(처음엔 성향)의 화면을 그린다
function elecActiveSub() {
    const btn = document.querySelector('#mainContentElection > .sub-tab-container .sub-tab-btn.active');
    return btn ? btn.id.replace(/^elecSubTab/, '').toLowerCase() : 'overview';
}
// 국가 › 지역구 지도: 오른쪽에 지역구 지도, 왼쪽에 지역구 편집 (성향 탭에서 골라 둔 지역구가 있으면 그 편집 칸을 이어서 보여 준다)
function showTerritoryTab() {
    document.getElementById('dispTabDistrict').style.display = '';
    switchDispTab('district');
    districtUpdateModeUI();
    setTimeout(() => { districtInitCanvas(); }, 80);
    renderDistrictListPanel();
    districtRenderNamePanel();
}
// 국가 › 권역: 오른쪽에 권역 지도
function showRegionsTab() {
    document.getElementById('dispTabRegion').style.display = '';
    switchDispTab('region');
    setTimeout(() => { renderRegionTab(); }, 80);
}

function buildParliamentMap(chamberType) {
    const total = parseInt(document.getElementById(chamberType==='senate'?'senateTotal':chamberType==='third'?'thirdTotal':'houseTotal').value)||0;
    const highlightGov = document.getElementById('chkGovHighlight').checked;
    const seatKey = seatKeyFor(chamberType);
    const rulingCoal = simState.coalitions.find(c=>c.isRuling);
    let map = [];
    simState.parties.filter(p => p[inKeyFor(chamberType)]).forEach(p => {
        const cnt = p[seatKey];
        const coal = simState.coalitions.find(c=>c.members.includes(p.id));
        const isPartyRuling = p.isRuling;
        const isCoalRuling  = !isPartyRuling && (coal && coal.isRuling);
        const isGov = isPartyRuling || isCoalRuling;
        const isExtSupport = !isGov && rulingCoal && rulingCoal.externalSupporters?.includes(p.id);
        // 각외협력 정당은 (다른 연정 소속이더라도) 그 연정 카드가 아니라 각외협력 항목으로 별도 집계
        const effectiveCoal = (isExtSupport || (isPartyRuling && !(coal && coal.isRuling))) ? null : coal;
        let stroke = highlightGov&&isGov ? govHl('var(--tno-gold)') : (effectiveCoal?effectiveCoal.color:null);
        let strokeDashed = false;
        if(isExtSupport && rulingCoal) { stroke = highlightGov ? govHl('#ffd700') : rulingCoal.color; strokeDashed = true; }

        // 파벌 의석 배분
        const factions = (p.factions||[]).filter(f=>(f[seatKey]||0)>0);
        if(factions.length > 0) {
            let placed = 0;
            factions.forEach(f => {
                const fc = factionSeatColor(p, f);
                const fKey = `${p.id}__${f.id}`;
                const fCoal = simState.coalitions.find(c=>c.members.includes(fKey));
                const fCoalRuling = !isPartyRuling && (fCoal && fCoal.isRuling);
                const fIsGov = isPartyRuling || fCoalRuling;
                const fEffCoal = (isPartyRuling && !(fCoal && fCoal.isRuling)) ? null : fCoal;
                const fStroke = highlightGov&&fIsGov ? govHl('var(--tno-gold)') : (fEffCoal?fEffCoal.color:null);
                for(let k=0; k<(f[seatKey]||0); k++){
                    if(map.length>=total) break;
                    map.push({color:fc, partyName:p.name, factionName:f.name, partyStatus:p.status||'active',
                        ideology:ideologyName(f.ideologyId)||ideologyName(p.ideologyId)||'?',
                        coalitionName:fEffCoal?.name, strokeColor:fStroke, isRuling:fIsGov, externalSupport:isExtSupport?(rulingCoal.externalSupportLabel||i18n('sim.auto.23')):false});
                }
                placed += f[seatKey]||0;
            });
            // 파벌 합계 < 당 의석이면 나머지는 당 색으로
            for(let k=placed; k<cnt; k++){
                if(map.length>=total) break;
                map.push({color:p.color, partyName:p.name, factionName:null, partyStatus:p.status||'active',
                    ideology:ideologyName(p.ideologyId)||'?',
                    coalitionName:effectiveCoal?.name, strokeColor:stroke, strokeDashed, isRuling:isGov, externalSupport:isExtSupport?(rulingCoal.externalSupportLabel||i18n('sim.auto.23')):false});
            }
        } else {
            for(let k=0;k<cnt;k++){
                if(map.length>=total) break;
                map.push({color:p.color, partyName:p.name, factionName:null, partyStatus:p.status||'active',
                    ideology:ideologyName(p.ideologyId)||'?',
                    coalitionName:effectiveCoal?.name, strokeColor:stroke, strokeDashed, isRuling:isGov, externalSupport:isExtSupport?(rulingCoal.externalSupportLabel||i18n('sim.auto.23')):false});
            }
        }
    });
    while(map.length<total) map.push({color:'#222',partyName:'Vacant',factionName:null,ideology:'-',strokeColor:'#333',isRuling:false,externalSupport:false});
    return map;
}

// ── 이름 반영 ───────────────────────────
function elecUpdateLabels() {
    const hName = document.getElementById('houseNameInput')?.value || i18n('sim.contentSettings.5');
    const sName = document.getElementById('senateNameInput')?.value || i18n('sim.contentSettings.6');
    const tName = document.getElementById('thirdNameInput')?.value || i18n('sim.contentSettings.7');
    const isBi  = hasSenateChamber();
    const isTri = hasThirdChamber();
    const hBtn  = document.getElementById('dispTabHouse');
    const sBtn  = document.getElementById('dispTabSenate');
    const tBtn  = document.getElementById('dispTabThird');
    const hl    = document.getElementById('elecHouseLabel');
    const sl    = document.getElementById('elecSenateLabel');
    const tl    = document.getElementById('elecThirdLabel');
    const bl    = document.getElementById('elecBothLabel');
    const sw    = document.getElementById('elecSenateWrap');
    const tw    = document.getElementById('elecThirdWrap');
    const bw    = document.getElementById('elecBothWrap');
    if(hBtn) hBtn.textContent = hName;
    if(sBtn) sBtn.textContent = sName;
    if(tBtn) tBtn.textContent = tName;
    if(hl)   hl.textContent   = hName;
    if(sl)   sl.textContent   = sName;
    if(tl)   tl.textContent   = tName;
    if(bl)   bl.textContent   = i18n('sim.contentVote.21');
    const probH = document.getElementById('innerTabElecProbHouse');
    const probS = document.getElementById('innerTabElecProbSenate');
    const probT = document.getElementById('innerTabElecProbThird');
    if(probH) probH.textContent = hName;
    if(probS) probS.textContent = sName;
    if(probT) probT.textContent = tName;
    const dcH = document.getElementById('districtChamberHouseLabel');
    const dcS = document.getElementById('districtChamberSenateLabel');
    const dcT = document.getElementById('districtChamberThirdLabel');
    if(dcH) dcH.textContent = hName;
    if(dcS) dcS.textContent = sName;
    if(dcT) dcT.textContent = tName;
    if(sw)   sw.style.display = isBi ? '' : 'none';
    if(tw)   tw.style.display = isTri ? '' : 'none';
    if(bw)   bw.style.display = isBi ? '' : 'none';
    // 단원제: 선거 대상 선택 그룹 자체를 숨김 (선택할 게 없으므로)
    const elecGroup = document.getElementById('elecChamberSelectGroup');
    if(elecGroup) elecGroup.style.display = isBi ? '' : 'none';
    if(!isBi) {
        document.querySelector('input[name="elecTarget"][value="house"]').checked = true;
        const senateChk = document.querySelector('input[name="elecTarget"][value="senate"]');
        if(senateChk) senateChk.checked = false;
        const thirdChk = document.querySelector('input[name="elecTarget"][value="third"]');
        if(thirdChk) thirdChk.checked = false;
        const allChk = document.getElementById('elecTargetAll');
        if(allChk) allChk.checked = false;
    }
}

// ── 정당 목록 렌더 ─────────────────────
// 색상이 어두운지 판단 (HSP 밝기)
function elecIsColorDark(hex) {
    const r = parseInt(hex.slice(1,3),16);
    const g = parseInt(hex.slice(3,5),16);
    const b = parseInt(hex.slice(5,7),16);
    const hsp = Math.sqrt(0.299*r*r + 0.587*g*g + 0.114*b*b);
    return hsp < 128;
}

// 통합 바 업데이트 — 존재하는 모든 원의 바 인스턴스를 전부 갱신한다
// (지지율 탭의 설정용 바 + 선거 탭의 읽기전용 바가 동시에 DOM에 있을 수 있음)
function pollBarModel(chamber, title) {
    const store = simState.elecStore[chamber] || {}, votes = simState.elecListVote[chamber];
    const rows = livingParties().filter(p => p[inKeyFor(chamber)]).map(p => ({
        id: String(p.id), name: p.name, color: p.color, dark: elecIsColorDark(p.color),
        independent: p.ideologyId === IND_IDEOLOGY_ID, banned: p.status === 'banned',
        prob: p.status === 'banned' ? 0 : Math.max(0, store[p.id]?.prob || 0),
        err: Math.max(0, store[p.id]?.err || 0), list: votes?.[p.id] ?? 0,
        factions: factionSupportShares(p, chamber)
    }));
    rows.push({ id: '__swing__', color: '#888888', name: i18n('sim.district.66'), independent: 2, dark: true,
        prob: Math.max(0, store.__swing__?.prob || 0), err: Math.max(0, store.__swing__?.err || 0) });
    return { chamber, title, rows };
}
function elecUpdateAllBars() {
    elecRenderProbBars();
    const container = document.getElementById('elecInputList'), ch = viewState.elecProbChamber;
    if (!container || !ch || !container.dataset.revision) return;
    HemiGameUI.pollEditor(container, {
        t: i18n, revision: Number(container.dataset.revision), bar: pollBarModel(ch, i18n('sim.district.87')),
        listOn: !!simState.elecListVote[ch], includeInd: !!simState.elecStore[ch]?.__swing__?.includeInd,
        hasInd: simState.parties.some(p => p.ideologyId === IND_IDEOLOGY_ID && p[inKeyFor(ch)]),
        include: on => elecSetSwingIncludeInd(ch, on), toggle: on => elecToggleListVote(ch, on),
        set: (field, id, n) => ({ prob: elecSetProb, err: elecSetErr, list: elecSetListVote })[field](ch, id, n)
    });
}
function elecRenderProbBars() {
    const container = document.getElementById('elecProbBars');
    if(!container) return;
    const chamberNames = {
        house:  document.getElementById('houseNameInput')?.value  || i18n('sim.contentSettings.5'),
        senate: document.getElementById('senateNameInput')?.value || i18n('sim.contentSettings.6'),
        third:  document.getElementById('thirdNameInput')?.value  || i18n('sim.contentSettings.7')
    };
    HemiGameUI.pollBars(container, { bars: chamberList().map(c =>
        pollBarModel(c, i18n('sim.district.67', { chamberNames: chamberNames[c] }))) });
}

// "전체에 반영" (지지율 탭) — 켜져 있으면 한 원에서 값을 바꿀 때 그 정당이 속한 다른 원에도 그대로 반영
viewState.elecProbSyncAll = false;

function elecPropagateProb(fromChamber, partyId, entry) {
    const party = partyId === '__swing__' ? null : simState.parties.find(p=>String(p.id)===String(partyId));
    chamberList().forEach(c => {
        if(c === fromChamber) return;
        if(party && !party[inKeyFor(c)]) return; // 그 원에 없는 정당이면 건너뜀
        if(!simState.elecStore[c]) simState.elecStore[c] = {};
        simState.elecStore[c][partyId] = { ...(simState.elecStore[c][partyId] || {}), prob: entry.prob, err: entry.err };
    });
}

function elecSetProb(chamber, partyId, val) {
    const store = simState.elecStore[chamber] || (simState.elecStore[chamber] = {});
    if(!store[partyId]) store[partyId] = { prob:0, err:0 };
    store[partyId].prob = val;
    if(viewState.elecProbSyncAll) elecPropagateProb(chamber, partyId, store[partyId]);
    elecUpdateAllBars();
}

// 비례 득표율 따로 정하기 — 켤 때는 지금 지지율을 복사해 두고 시작
function elecToggleListVote(chamber, on) {
    if(on) {
        const st = simState.elecStore[chamber] || {};
        simState.elecListVote[chamber] = Object.fromEntries(simState.parties.filter(p => p.ideologyId !== IND_IDEOLOGY_ID).map(p => [p.id, Number(st[p.id]?.prob) || 0]));
    } else simState.elecListVote[chamber] = null;
    elecRenderList();
}
function elecSetListVote(chamber, partyId, val) {
    if(!simState.elecListVote[chamber]) return;
    simState.elecListVote[chamber][partyId] = Math.max(0, Math.min(100, Number(val) || 0));
}
function elecSetErr(chamber, partyId, val) {
    const store = simState.elecStore[chamber] || (simState.elecStore[chamber] = {});
    if(!store[partyId]) store[partyId] = { prob:0, err:0 };
    store[partyId].err = val;
    if(viewState.elecProbSyncAll) elecPropagateProb(chamber, partyId, store[partyId]);
    elecUpdateAllBars();
}

// "전체에 반영" 체크박스 — 켜는 순간 현재 탭(원)의 값을 다른 모든 원에 즉시 동기화
function onElecProbSyncAllChange(checked) {
    viewState.elecProbSyncAll = checked;
    if(checked) {
        const store = simState.elecStore[viewState.elecProbChamber] || {};
        Object.keys(store).forEach(partyId => elecPropagateProb(viewState.elecProbChamber, partyId, store[partyId]));
        elecUpdateAllBars();
    }
}

// 현재 화면에 표시된 지지율 입력 DOM 값을 지금의 elecProbChamber 저장소로 흘려보냄
// (탭을 바꾸기 "직전"에 호출해야 함 — elecProbChamber가 바뀐 뒤 호출하면 이전 탭 값이 새 탭 저장소를 덮어씀)
function elecSyncCurrentProbDom() {
    const container = document.getElementById('elecInputList');
    if(!container) return;
    const store = simState.elecStore[viewState.elecProbChamber] || (simState.elecStore[viewState.elecProbChamber] = {});
    container.querySelectorAll('.elec-prob').forEach(el => {
        const id = el.dataset.id;
        if(!store[id]) store[id]={prob:0,err:0};
        store[id].prob = parseFloat(el.value)||0;
    });
    container.querySelectorAll('.elec-err').forEach(el => {
        const id = el.dataset.id;
        if(!store[id]) store[id]={prob:0,err:0};
        store[id].err = parseFloat(el.value)||0;
    });
}

// 지지율 입력 탭(하원/상원/삼원) 전환 — 의원실마다 정당 구성이 다를 수 있어 지지율을 독립적으로 관리
function switchElecProbChamber(ch) {
    elecSyncCurrentProbDom(); // 이전 탭에서 입력 중이던 값을 먼저 그 탭의 저장소에 반영
    viewState.elecProbChamber = ch;
    elecRenderList();
}

// 원별 비례대표 방식(전국형/권역형, 병립~연동 절충 비율) 설정 UI
function setElectionSystemField(chamber, field, val) {
    getElectionSystem(chamber)[field] = val;
    elecRenderList();
}
function renderElecSystemSettings() {
    renderVotingProcedure();
    const container = document.getElementById('elecSystemSettings');
    if(!container) return;
    const ch = viewState.elecProbChamber;
    const sys = getElectionSystem(ch);
    const chName = document.getElementById(ch==='senate'?'senateNameInput':ch==='third'?'thirdNameInput':'houseNameInput')?.value
        || ({house:i18n('sim.contentSettings.5'),senate:i18n('sim.contentSettings.6'),third:i18n('sim.contentSettings.7')}[ch]);
    const pctLabel = sys.compensationPct <= 0 ? i18n('sim.district.68') : sys.compensationPct >= 100 ? i18n('sim.district.69') : i18n('sim.district.70', { compensationPct: sys.compensationPct });
    HemiGameUI.electionSettings(container, {
        t: i18n, sys, name: chName, rate: pctLabel,
        change: (key, value) => setElectionSystemField(ch, key, value)
    });
}

function elecRenderList() {
    elecUpdateLabels();
    elecToggleMode();
    elecUpdateDistrictInfo();

    // 탭 가시성/활성 상태 동기화 (존재하지 않는 의원실 탭은 숨김)
    const chambers = chamberList();
    ['house','senate','third'].forEach(c => {
        const btn = document.getElementById('innerTabElecProb'+c.charAt(0).toUpperCase()+c.slice(1));
        if(btn) btn.style.display = chambers.includes(c) ? '' : 'none';
    });
    if(!chambers.includes(viewState.elecProbChamber)) viewState.elecProbChamber = chambers[0] || 'house';
    ['house','senate','third'].forEach(c => {
        document.getElementById('innerTabElecProb'+c.charAt(0).toUpperCase()+c.slice(1))?.classList.toggle('active', c===viewState.elecProbChamber);
    });

    renderElecSystemSettings();

    const container = document.getElementById('elecInputList');
    if(!container) return;
    const store = simState.elecStore[viewState.elecProbChamber] || (simState.elecStore[viewState.elecProbChamber] = {});
    // (DOM → store 동기화는 oninput으로 매 입력마다 즉시 반영되고, 탭 전환 시에는
    //  elecSyncCurrentProbDom()이 전환 "직전"에 처리하므로 여기서는 다시 읽지 않는다 —
    //  전환 직후 이 시점의 DOM은 아직 재빌드 전, 이전 탭의 값을 그대로 담고 있어 여기서 읽으면 잘못 덮어써진다.)
    if(!store['__swing__']) store['__swing__']={prob:0,err:0};

    container.dataset.revision = String(Number(container.dataset.revision || 0) + 1);
    elecUpdateAllBars();
}
function elecSetSwingIncludeInd(chamber, on) {
    const store = simState.elecStore[chamber] || (simState.elecStore[chamber] = {});
    if(!store['__swing__']) store['__swing__'] = { prob:0, err:0 };
    store['__swing__'].includeInd = !!on;
    // "전체에 반영"이 켜져 있으면 다른 원의 무당파 설정도 같이
    if(viewState.elecProbSyncAll) chamberList().forEach(c => {
        if(c === chamber) return;
        const st = simState.elecStore[c] || (simState.elecStore[c] = {});
        st['__swing__'] = { ...(st['__swing__'] || { prob:0, err:0 }), includeInd: !!on };
    });
}

// ── 개표 일시정지 / 재개 ───────────────
function elecTogglePause() {
    viewState.elecPaused = !viewState.elecPaused;
    const btn = document.getElementById('elecPauseBtn');
    if(btn) btn.textContent = viewState.elecPaused ? i18n('sim.district.96') : i18n('sim.contentElecGeneral.20');
}

// ── 즉시 완료 ──────────────────────────
function elecFinishNow() {
    viewState.elecSkipToEnd = true;
    viewState.elecPaused = false;
}
