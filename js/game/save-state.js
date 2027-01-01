// ===== SAVE / LOAD (v5) =====
// 저장 형식 식별자 — 이름을 Hemicycle로 바꾸면서 새 형식으로. 예전 형식(DATANET)도 그대로 읽고,
// 읽는 순간 새 식별자로 고쳐 두어 다음 저장부터는 Hemicycle 형식으로 남는다
const SAVE_APP_ID = 'HEMICYCLE';
// getAppState()는 돌려준 객체를 고쳐도 지금 상태가 안 바뀌도록 큰 값들을 깊은 복사한다.
// 곧바로 JSON 글자로 바꿀 때(실행 취소 · 저장 비교)는 그 복사가 필요 없어 appStateJSON()이 잠시 끈다 — 큰 프리셋에서 절반 가까이 빨라진다
localState.appStateCloneOff = false;
function snapClone(v) { return localState.appStateCloneOff ? v : JSON.parse(JSON.stringify(v)); }
function appStateJSON() {
    localState.appStateCloneOff = true;
    try { return JSON.stringify(getAppState()); }
    finally { localState.appStateCloneOff = false; }
}
// 이 세이브를 보는 방식 — 메뉴(간단 'simple' · 전체 'full')와 정당 화면(기존 카드 'cards' · 목록과 파일 'file', 베타).
// 새 세이브는 시작하기 창에서 고른 것(js/new-save.js), 이 설정이 생기기 전 세이브는 전체 · 카드
viewState.menuMode = HemiNewSave.menuMode;
viewState.partyUi = HemiNewSave.partyUi;
function setSaveView(v) {
    viewState.menuMode = v?.menuMode === 'simple' ? 'simple' : 'full';
    viewState.partyUi = v?.partyUi === 'file' ? 'file' : 'cards';
    noteStateTouched();
    renderPartyInfoList(); window.HemiSideNav?.sync();
}
// 게임 안에서 바꿀 때 — 저장은 하되 실행 취소 기록에는 넣지 않는다 (취소해도 화면이 그대로라 헛누름이 된다)
function changeSaveView(v) {
    commitUndoBatch();
    setSaveView({ menuMode: viewState.menuMode, partyUi: viewState.partyUi, ...v });
    clearTimeout(localState.undoBatchTimer); localState.pendingUndoSnapshot = null;
    setSaveDirty(true);
}
// 이 게임의 진행 · 연출 설정도 같다 (설정 창에서 바꾼다)
HemiPlay.touched = () => { commitUndoBatch(); noteStateTouched(); clearTimeout(localState.undoBatchTimer); localState.pendingUndoSnapshot = null; setSaveDirty(true); };
function getAppState() {
    const systemType = document.querySelector('input[name="systemType"]:checked')?.value || 'bicameral';
    return {
        meta: { app: SAVE_APP_ID, schema: HemiElection.saveGuard.SAVE_SCHEMA, version: "1.3", savedAt: new Date().toISOString(), dataLang: viewState.dataLang || null },
        ui: { currentMainTab: viewState.currentMainTab, currentSubTab: viewState.currentSubTab, menuMode: viewState.menuMode, partyUi: viewState.partyUi, play: HemiPlay.dump() },
        config: {
            systemType,
            highlightGov:  document.getElementById('chkGovHighlight')?.checked ?? true,
            govHighlightColor: simState.govHighlightColor,
            govHighlightGlow: simState.govHighlightGlow,
            nationName:    document.getElementById('nationNameInput')?.value   ?? "",
            nationFlag: simState.nationFlag,
            nationDateMode: nationDateMode,
            nationDateEra: document.getElementById('nationDateEra')?.value ?? "",
            nationDateYear:  document.getElementById('nationDateYear')?.value   ?? "",
            nationDateMonth: document.getElementById('nationDateMonth')?.value  ?? "",
            nationDateDay:   document.getElementById('nationDateDay')?.value    ?? "",
            nationDateHour:   document.getElementById('nationDateHour')?.value   ?? "",
            nationDateMinute: document.getElementById('nationDateMinute')?.value ?? "",
            nationCalendar: HemiCalendar.get(), // 직접 만든 달력 (없으면 실제 달력)
            nationSessionMode: nationSessionMode,
            nationSessionTerm:   document.getElementById('nationSessionTerm')?.value   ?? "",
            nationSessionOrgName: document.getElementById('nationSessionOrgName')?.value ?? "",
            nationSessionNumber: document.getElementById('nationSessionNumber')?.value ?? "",
            nationSessionType: simState.nationSessionType,
            nationNextSessionType: simState.nationNextSessionType,
            nationAutoRegularSession: !!document.getElementById('nationAutoRegularSession')?.checked,
            nationRegularSessionMonth: document.getElementById('nationRegularSessionMonth')?.value ?? "9",
            nationRegularSessionDay: document.getElementById('nationRegularSessionDay')?.value ?? "1",
            nationAutoTermOnElection: !!document.getElementById('nationAutoTermOnElection')?.checked,
            govType: simState.govType,
            president: simState.president,
            pm: simState.pm,
            deputyPms: snapClone(simState.deputyPms),
            collectiveChair: simState.collectiveChair,
            cabinetMembers: snapClone(simState.cabinetMembers),
            cabinetRoleLabels: { ...simState.cabinetRoleLabels },
            pmDirectElectionEnabled: simState.pmDirectElectionEnabled,
            pmMajorityLocked: simState.pmMajorityLocked,
            splitDissolutionHolders: simState.splitDissolutionHolders,
            fraudUnlocked: simState.fraudUnlockedFlag,
            constructiveNoConfidence: simState.constructiveNoConfidence,
            pmNominee: simState.pmNominee,
            pmNomineeBillId: simState.pmNomineeBillId,
            vetoHolder: simState.vetoHolder,
            emergencyPowers: snapClone(simState.emergencyPowers),
            cabinetCouncilVote: snapClone(simState.cabinetCouncilVote),
            chamberLeaders: snapClone(simState.chamberLeaders),
            senateName:    document.getElementById('senateNameInput')?.value   ?? i18n('sim.contentSettings.6'),
            houseName:     document.getElementById('houseNameInput')?.value    ?? i18n('sim.contentDate.12'),
            thirdName:     document.getElementById('thirdNameInput')?.value    ?? i18n('sim.contentSettings.7'),
            senateTotal:   parseInt(document.getElementById('senateTotal')?.value)  || 100,
            houseTotal:    parseInt(document.getElementById('houseTotal')?.value)   || 300,
            thirdTotal:    parseInt(document.getElementById('thirdTotal')?.value)   || 100,
            chamberLogos:  { ...simState.chamberLogos },
            chamberCenterMode: { ...simState.chamberCenterMode }
        },
        parliament: { ideologies: simState.ideologies, parties: simState.parties, coalitions: simState.coalitions, manualSort: simState.manualSort, independents: simState.independents, listMembers: snapClone(simState.listMembers) },
        legislation: {
            bills: simState.bills,
            activeBillId: simState.activeBillId,
            activeCouncilBillId: simState.activeCouncilBillId,
            councilVoteThreshold: simState.councilVoteThreshold,
            councilVoteNumer: simState.councilVoteNumer,
            councilVoteDenom: simState.councilVoteDenom,
            voteState: simState.voteState,
            activeBillTagFilter: viewState.activeBillTagFilter,
            activeArchiveTagFilter: viewState.activeArchiveTagFilter,
            activeArchiveStatusFilter: viewState.activeArchiveStatusFilter,
            ...legisGetState()
        },
        election: {
            elecStore:      snapClone(simState.elecStore),
            elecListVote:   snapClone(simState.elecListVote),
            votingProcedure: snapClone(simState.votingProcedure),
            elecRecords:    snapClone(simState.elecRecords),
            elecLastResult: simState.elecLastResult ? snapClone(simState.elecLastResult) : null,
            elecLastResults: snapClone(simState.elecLastResults),
            elecTitle:      document.getElementById('elecTitle')?.value  || '',
            elecYear:       document.getElementById('elecYear')?.value   || '',
            presElectionMode: simState.presElectionMode,
            presElectionChamberBasis: simState.presElectionChamberBasis,
            presElectionRecords: snapClone(simState.presElectionRecords),
            presElectionLastResult: simState.presElectionLastResult ? snapClone(simState.presElectionLastResult) : null,
            pmElectionLastResult: simState.pmElectionLastResult ? snapClone(simState.pmElectionLastResult) : null,
            presElectionCandidateOverrides: snapClone(simState.presElectionCandidateOverrides),
            candidateUnions: snapClone(simState.candidateUnions),
            popVote: window.PopVote ? window.PopVote.getState() : null, // 지방선거 · 국민투표 (js/popvote.js)
            electionKind: viewState.electionKind,
            presElecTitle:  document.getElementById('presElecTitle')?.value || '',
            presElecYear:   document.getElementById('presElecYear')?.value  || '',
            pmElecTitle:    document.getElementById('pmElecTitle')?.value || '',
            pmElecYear:     document.getElementById('pmElecYear')?.value  || '',
            district: {
                grid: snapClone(simState.districtGrid),
                view: { ...viewState.districtView },
                names: snapClone(simState.districtNames),
                population: snapClone(simState.districtPopulation),
                order: snapClone(simState.districtOrder),
                members: snapClone(simState.districtMembers),
                mapMode: simState.districtMapMode,
                svgMap: simState.districtSvgMap ? snapClone(simState.districtSvgMap) : null,
                svgSplit: { ...simState.districtSvgSplit },
                svgMaps: snapClone(simState.districtSvgMaps),
                seatCounts: snapClone(simState.districtSeatCounts),
                svgTendency: snapClone(simState.districtSvgTendency),
                undecided: snapClone(simState.districtUndecided),
                abbr: snapClone(simState.districtAbbr),
                seatResults: snapClone(simState.districtSeatResults),
                noise: simState.districtNoise
            },
            tendency: {
                data:     snapClone(simState.tendencyData),
                strength: simState.tendencyStrength
            },
            regionSystem: {
                electionSystem: snapClone(simState.electionSystem),
                regions: snapClone(simState.regions),
                districtRegionMap: snapClone(simState.districtRegionMap),
                regionVoteMode: snapClone(simState.regionVoteMode),
                regionVoteStore: snapClone(simState.regionVoteStore),
                regionTendency: snapClone(simState.regionTendency),
                regionUndecided: snapClone(simState.regionUndecided)
            }
        }
    };
}

// KST(UTC+9) 기준 압축 타임스탬프 — YYYYMMDDHHmmssSSS (구분자 없이, 파일명용)
function formatKstTimestampCompact(date = new Date()) {
    const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000);
    const pad = (n, len = 2) => String(n).padStart(len, '0');
    return `${kst.getUTCFullYear()}${pad(kst.getUTCMonth() + 1)}${pad(kst.getUTCDate())}` +
           `${pad(kst.getUTCHours())}${pad(kst.getUTCMinutes())}${pad(kst.getUTCSeconds())}${pad(kst.getUTCMilliseconds(), 3)}`;
}

// 세이브 파일 확장자 — 내용은 JSON 그대로, 이름만 Hemicycle 전용 (.hemi). 예전 .json 파일도 계속 불러올 수 있음
const SAVE_FILE_EXT = '.hemi';

// 파일 이름: hemicycle-<세이브 이름>-<KST 타임스탬프>.hemi (파일 이름에 쓸 수 없는 글자는 빼고)
function saveFileName() {
    let name = '';
    try {
        const slot = findSave(currentTabId());
        name = (slot && slot.name) || document.getElementById('nationNameInput')?.value || '';
    } catch(e) { /* 이름 없이 저장 */ }
    name = String(name).replace(/[\\/:*?"<>|\x00-\x1f]/g, '').replace(/\s+/g, '_').slice(0, 40);
    return `hemicycle-${name ? name + '-' : ''}${formatKstTimestampCompact()}${SAVE_FILE_EXT}`;
}

async function saveJSON() {
    const state = getAppState();
    const filename = saveFileName();
    if(!window.HemiFile) { downloadJSON(filename, state); return; }
    try {
        downloadBlob(filename, await window.HemiFile.encode(state));
    } catch(e) {
        downloadJSON(filename, state); // 압축에 실패하면 압축 없이라도 저장
    }
}

// ===== 지역구 프리셋 (.hemimap) — 종합 프리셋(.hemi)에서 땅 정보만 =====
// 지역구 지도(따로 쓰는 원의 지도 포함) · 이름 · 약칭 · 원별 의석 수 · 인구 · 순서 · 권역과 권역 배정만 담는다.
// 정당에 따라 달라지는 것(성향 · 선거 결과 · 당선자 · 권역 득표)과 종합 프리셋에만 드는 내용(미수복 · 종속국 · 경제 · 시민)은 뺀다.
// 불러오기는 국가 › 지역구 지도의 업로드 칸에서 (.jsx와 같은 칸) — 정당 · 내각은 그대로 두고 지역구만 바꾼다
const DISTRICT_FILE_EXT = '.hemimap';
const DISTRICT_FILE_FORMAT = 'hemicycle-districts';
function districtPresetHasData() {
    return (simState.districtMapMode === 'svg' && !!simState.districtSvgMap?.shapes?.length)
        || ['house','senate','third'].some(c => Object.keys(simState.districtGrid[c] || {}).length > 0);
}
function districtPresetData() {
    const st = getAppState();
    const d = st.election.district, rs = st.election.regionSystem;
    const nation = document.getElementById('nationNameInput')?.value || '';
    return {
        format: DISTRICT_FILE_FORMAT, version: 1,
        meta: { name: nation, exportedAt: new Date().toISOString(), dataLang: st.meta?.dataLang || null },
        district: {
            mapMode: d.mapMode, view: d.view, grid: d.grid, names: d.names, abbr: d.abbr, population: d.population,
            order: d.order, seatCounts: d.seatCounts, svgMap: d.svgMap, svgSplit: d.svgSplit, svgMaps: d.svgMaps,
        },
        regions: { regions: rs.regions, districtRegionMap: rs.districtRegionMap },
    };
}
async function exportDistrictPreset() {
    if(!districtPresetHasData()) { showCustomAlert(i18n('sim.districtPreset.1')); return; }
    const data = districtPresetData();
    const filename = saveFileName().replace(/^hemicycle-/, 'hemicycle-districts-').replace(new RegExp(SAVE_FILE_EXT.replace('.', '\\.') + '$'), DISTRICT_FILE_EXT);
    if(!window.HemiFile) { downloadBlob(filename, new Blob([JSON.stringify(data)], { type: 'application/octet-stream' })); return; }
    try { downloadBlob(filename, await window.HemiFile.encode(data)); }
    catch(e) { downloadBlob(filename, new Blob([JSON.stringify(data)], { type: 'application/octet-stream' })); }
}
const isDistrictPreset = obj => !!obj && typeof obj === 'object' && obj.format === DISTRICT_FILE_FORMAT && obj.district && typeof obj.district === 'object';
// 지역구 프리셋을 지금 세이브에 — 지금 상태에서 지역구 · 권역 칸만 바꿔 다시 불러온다 (실패하면 원래대로)
function applyDistrictPreset(obj) {
    const d = obj.district;
    const hasMap = d.mapMode === 'svg' ? Array.isArray(d.svgMap?.shapes) && d.svgMap.shapes.length > 0
        : ['house','senate','third'].some(c => Object.keys(d.grid?.[c] || {}).length > 0);
    if(!hasMap) { showCustomAlert(i18n('sim.districtPreset.2')); return false; }
    // 겹친 키 · 빈 모양은 넣기 전에 어디가 틀렸는지 알린다
    const broken = HemiElection.contentFormat.inspectMap(obj).filter(x => x.level === 'error');
    if(broken.length) { showCustomAlert(i18n('sim.districtPreset.3') + '\n' + broken.slice(0, 5).map(x => i18n('maker.content.' + x.code, x.values)).join('\n')); return false; }
    const three = (v, empty) => ({ house: empty(), senate: empty(), third: empty(), ...(v && typeof v === 'object' ? v : {}) });
    const prev = getAppState();
    const next = JSON.parse(JSON.stringify(prev));
    next.election.district = {
        ...next.election.district,
        mapMode: d.mapMode === 'svg' ? 'svg' : (d.mapMode || next.election.district.mapMode),
        view: d.view || next.election.district.view,
        grid: three(d.grid, () => ({})), names: three(d.names, () => ({})), population: three(d.population, () => ({})),
        order: three(d.order, () => []), abbr: d.abbr || {}, seatCounts: d.seatCounts || {},
        svgMap: d.svgMap || null, svgSplit: { senate: !!d.svgSplit?.senate, third: !!d.svgSplit?.third },
        svgMaps: { senate: d.svgMaps?.senate || null, third: d.svgMaps?.third || null },
        // 정당에 따라 달라지는 지역구 정보는 비운다
        svgTendency: {}, undecided: {}, members: three(null, () => ({})), seatResults: three(null, () => ({})),
    };
    const rs = next.election.regionSystem || (next.election.regionSystem = {});
    rs.regions = three(obj.regions?.regions, () => []);
    rs.districtRegionMap = three(obj.regions?.districtRegionMap, () => ({}));
    rs.regionVoteStore = three(null, () => ({}));
    rs.regionTendency = three(null, () => ({}));
    rs.regionUndecided = three(null, () => ({}));
    try { setAppState(next); }
    catch(e) { try { setAppState(prev); } catch(e2) { /* 되돌리기 실패 */ } showCustomAlert(i18n('sim.districtPreset.3')); return false; }
    simulate(); refreshUI();
    const n = d.mapMode === 'svg' ? d.svgMap.shapes.length : Object.keys(d.grid?.house || {}).length;
    const odd = HemiElection.contentFormat.inspectMap(obj).filter(x => x.level === 'warning'); // 그려지지 않는 도형 · 끊어진 권역은 넣은 뒤 알린다
    if(odd.length) showCustomAlert([i18n('compat.map.opened', { n: odd.length }), ...odd.slice(0, 8).map(x => i18n(HemiContent.files.messageKey(x.code), x.values)), odd.length > 8 ? i18n('compat.more', { n: odd.length - 8 }) : ''].filter(Boolean).join('\n'));
    if(typeof showKbdToast === 'function') showKbdToast(i18n('sim.districtPreset.4', { name: obj.meta?.name ? ` · ${obj.meta.name}` : '', v: n }));
    return true;
}

globalThis.setAppState = function setAppState(state) {
    noteStateTouched(); // 실행 취소 캐시 — 안 보이는 목록만 바뀌어 화면 변화가 없어도 "상태가 바뀌었을 수 있음"
    if(!state || typeof state !== "object") throw new Error("Invalid state");

    // ── 의회 설정 복원 (v5/v4/v3 공통, v2 하위호환) ──
    const parl = state.parliament || state.data;
    if(!parl || !Array.isArray(parl.parties) || !Array.isArray(parl.ideologies) || !Array.isArray(parl.coalitions))
        throw new Error("Invalid parliament data");
    gameSession.commands.reset();
    viewState.dataLang = state.meta?.dataLang || null;

    simState.ideologies = parl.ideologies;
    simState.parties    = parl.parties.map(p => ({ leaderName:'', leaderPhoto:'', floorLeaderName:'', floorLeaderPhoto:'', floorLeaders:{}, logoPhoto:'', showLogoInStats:false, hideStatsPhoto:false, description:'', seatsThird:0, inThird:false, abbr:'', fraudAttempt:null, ...p, factions:(p.factions||[]).map(f=>({leaderName:'',leaderPhoto:'',logoPhoto:'',usePartyColor:false,seatsThird:0,...f})) }));
    simState.coalitions = parl.coalitions.map(c => ({ leadPartyId:null, externalSupporters:[], externalSupportLabel:i18n('sim.auto.23'), ...c }));
    simState.manualSort = parl.manualSort ?? false;
    // 구버전 저장 파일 호환: districtKey 필드가 없으면 비례(미연결) 무소속으로 취급
    simState.independents = Array.isArray(parl.independents) ? parl.independents.map(x => ({ districtKey:null, ...x })) : [];
    simState.listMembers = parl.listMembers ? { house:{}, senate:{}, third:{}, ...parl.listMembers } : { house:{}, senate:{}, third:{} };

    // ── 입법 절차 복원 ──
    const leg = state.legislation || {};
    simState.bills = HemiElection.restoreBills(leg.bills, state.data?.bills ?? parl.bills);
    simState.activeBillId           = leg.activeBillId           ?? null;
    simState.activeCouncilBillId    = leg.activeCouncilBillId    ?? null;
    const undecided = id => { const b = simState.bills.find(x => x.id === id); return !!b && getBillOverallStatus(b) === 'pending'; };
    if(!undecided(simState.activeCouncilBillId)) simState.activeCouncilBillId = null; // 이미 결론 난 법안은 심의 칸에서 비운다
    simState.councilVoteThreshold   = leg.councilVoteThreshold   ?? 0.5;
    simState.councilVoteNumer       = leg.councilVoteNumer       ?? null;
    simState.councilVoteDenom       = leg.councilVoteDenom       ?? null;
    simState.voteState              = leg.voteState              ?? { house:{}, senate:{}, third:{} };
    if(!simState.voteState.third) simState.voteState.third = {};
    if(simState.activeBillId && !undecided(simState.activeBillId)) { simState.activeBillId = null; simState.voteState = { house:{}, senate:{}, third:{} }; }
    viewState.activeBillTagFilter    = leg.activeBillTagFilter    ?? null;
    viewState.activeArchiveTagFilter = leg.activeArchiveTagFilter ?? null;
    viewState.activeArchiveStatusFilter = leg.activeArchiveStatusFilter ?? null;
    legisSetState(leg); // 상임위원회 · 헌법 (1.6.0)

    // ── 선거 데이터 복원 ──
    const elec = state.election || {};
    // 지지율 저장소 복원 (v13: 의원실별 분리 { house:{}, senate:{}, third:{} } / v12 이하: 단일 목록 → 모든 의원실에 동일 적용)
    ['house','senate','third'].forEach(c => { simState.elecStore[c] = {}; });
    ['house','senate','third'].forEach(c => { const v = elec.elecListVote?.[c]; simState.elecListVote[c] = v && typeof v === 'object' ? { ...v } : null; });
    if(elec.elecStore && typeof elec.elecStore === 'object') {
        const loaded = elec.elecStore;
        const isPerChamber = ['house','senate','third'].some(c => loaded[c] && typeof loaded[c] === 'object');
        if(isPerChamber) {
            ['house','senate','third'].forEach(c => { simState.elecStore[c] = loaded[c] ? JSON.parse(JSON.stringify(loaded[c])) : {}; });
        } else {
            ['house','senate','third'].forEach(c => { simState.elecStore[c] = JSON.parse(JSON.stringify(loaded)); });
        }
    }
    simState.votingProcedure = HemiGameUI.votingPerception(elec.votingProcedure).settings;
    renderVotingProcedure();
    simState.elecRecords    = Array.isArray(elec.elecRecords) ? elec.elecRecords : [];
    simState.elecLastResult = elec.elecLastResult ?? null;
    simState.elecLastResults = (elec.elecLastResults && typeof elec.elecLastResults === 'object') ? elec.elecLastResults : {};
    const ge = id => document.getElementById(id);
    if(ge('elecTitle')) ge('elecTitle').value = elec.elecTitle || '';
    if(ge('elecYear'))  ge('elecYear').value  = elec.elecYear  || '';
    simState.presElectionMode = ['plurality','runoff','electoral'].includes(elec.presElectionMode) ? elec.presElectionMode : 'plurality';
    simState.presElectionChamberBasis = elec.presElectionChamberBasis || 'house';
    simState.presElectionRecords = Array.isArray(elec.presElectionRecords) ? elec.presElectionRecords : [];
    simState.presElectionLastResult = elec.presElectionLastResult ?? null;
    simState.pmElectionLastResult = elec.pmElectionLastResult ?? null;
    simState.presElectionCandidateOverrides = (elec.presElectionCandidateOverrides && typeof elec.presElectionCandidateOverrides === 'object') ? elec.presElectionCandidateOverrides : {};
    simState.candidateUnions = Array.isArray(elec.candidateUnions) ? elec.candidateUnions.filter(u => u && Array.isArray(u.partyIds))
        .map(u => cleanCandidateUnion(u)) : [];
    viewState.electionKind = elec.electionKind === 'pm' ? 'pm' : 'member';
    if(window.PopVote) window.PopVote.setState(elec.popVote);
    if(ge('presElecTitle')) ge('presElecTitle').value = elec.presElecTitle || '';
    if(ge('presElecYear'))  ge('presElecYear').value  = elec.presElecYear  || '';
    if(ge('pmElecTitle')) ge('pmElecTitle').value = elec.pmElecTitle || '';
    if(ge('pmElecYear'))  ge('pmElecYear').value  = elec.pmElecYear  || '';
    // 지역구 (v6 이하: house/senate만, v9: third 포함, v11: 이름/순서 포함, v12: 당선 의원 정보 포함)
    if(elec.district?.grid) {
        const g = elec.district.grid;
        if(g.house !== undefined) simState.districtGrid = { house:g.house||{}, senate:g.senate||{}, third:g.third||{} };
        else simState.districtGrid = { house: g, senate: {}, third: {} };
    }
    if(elec.district?.view) Object.assign(viewState.districtView, elec.district.view);
    simState.districtNames = elec.district?.names ? { house:{}, senate:{}, third:{}, ...elec.district.names } : { house:{}, senate:{}, third:{} };
    simState.districtPopulation = elec.district?.population ? { house:{}, senate:{}, third:{}, ...elec.district.population } : { house:{}, senate:{}, third:{} };
    simState.districtOrder = elec.district?.order ? { house:[], senate:[], third:[], ...elec.district.order } : { house:[], senate:[], third:[] };
    simState.districtMembers = elec.district?.members ? { house:{}, senate:{}, third:{}, ...elec.district.members } : { house:{}, senate:{}, third:{} };
    simState.districtMapMode = 'svg'; // 지역구는 지도 방식 하나만 (그리드는 삭제) — 예전 그리드 세이브는 아래에서 변환
    simState.districtSvgMap = elec.district?.svgMap || null;
    simState.districtSvgSplit = { senate: !!elec.district?.svgSplit?.senate, third: !!elec.district?.svgSplit?.third };
    simState.districtSvgMaps = { senate: elec.district?.svgMaps?.senate || null, third: elec.district?.svgMaps?.third || null };
    simState.districtSeatCounts = elec.district?.seatCounts || {};
    simState.districtSvgTendency = elec.district?.svgTendency || {};
    simState.districtUndecided = elec.district?.undecided && typeof elec.district.undecided === 'object' ? elec.district.undecided : {};
    simState.districtAbbr = elec.district?.abbr || {};
    simState.districtSeatResults = { house: null, senate: null, third: null, ...(elec.district?.seatResults || {}) };
    simState.districtNoise = Number.isFinite(Number(elec.district?.noise)) && elec.district?.noise !== null && elec.district?.noise !== '' ? Math.max(0, Math.min(50, Number(elec.district.noise))) : 15;
    { const ni = document.getElementById('districtNoiseInput'); if(ni) ni.value = simState.districtNoise; }
    if(elec.district?.mapMode !== 'svg') migrateHexDistrictsToMap(elec.tendency?.data);
    ['house','senate','third'].forEach(ch => districtOrderSync(ch)); // 구버전 파일은 순서 배열이 없으므로 좌표 등장순으로 자동 생성
    ['house','senate','third'].forEach(ch => districtBackfillMembers(ch)); // 예전 중대선거구 세이브의 빠진 당선자 복구
    viewState.selectedDistrictKey = null;
    districtUpdateModeUI();
    // 성향
    if(elec.tendency?.data) simState.tendencyData = elec.tendency.data;
    if(typeof elec.tendency?.strength === 'number') { simState.tendencyStrength = elec.tendency.strength; tendencySetStrength(simState.tendencyStrength); }
    // 권역형 비례대표 시스템
    const rs = elec.regionSystem || {};
    simState.electionSystem = {
        house:  { listScope: 'national', compensationPct: 100, ...(rs.electionSystem?.house  || {}) },
        senate: { listScope: 'national', compensationPct: 100, ...(rs.electionSystem?.senate || {}) },
        third:  { listScope: 'national', compensationPct: 100, ...(rs.electionSystem?.third  || {}) },
    };
    simState.regions = { house: [], senate: [], third: [], ...(rs.regions || {}) };
    simState.districtRegionMap = { house: {}, senate: {}, third: {}, ...(rs.districtRegionMap || {}) };
    simState.regionVoteMode = { house: 'auto', senate: 'auto', third: 'auto', ...(rs.regionVoteMode || {}) };
    simState.regionVoteStore = { house: {}, senate: {}, third: {}, ...(rs.regionVoteStore || {}) };
    simState.regionTendency = { house: {}, senate: {}, third: {}, ...(rs.regionTendency || {}) };
    simState.regionUndecided = { house: {}, senate: {}, third: {}, ...(rs.regionUndecided || {}) };
    viewState.regionActiveId = null;

    // ── UI 설정 복원 ──
    const cfg = state.config || {};
    const radio = document.querySelector(`input[name="systemType"][value="${cfg.systemType || 'bicameral'}"]`);
    if(radio) radio.checked = true;
    const gd = id => document.getElementById(id);
    if(gd('senateNameInput')) gd('senateNameInput').value = cfg.senateName  ?? i18n('sim.contentSettings.6');
    if(gd('houseNameInput'))  gd('houseNameInput').value  = cfg.houseName   ?? i18n('sim.contentDate.12');
    if(gd('thirdNameInput'))  gd('thirdNameInput').value  = cfg.thirdName   ?? i18n('sim.contentSettings.7');
    if(gd('senateTotal'))     gd('senateTotal').value     = cfg.senateTotal > 0 ? cfg.senateTotal : 100;
    if(gd('houseTotal'))      gd('houseTotal').value      = cfg.houseTotal  > 0 ? cfg.houseTotal  : 300;
    if(gd('thirdTotal'))      gd('thirdTotal').value      = cfg.thirdTotal  > 0 ? cfg.thirdTotal  : 100;
    simState.chamberLogos = { house:'', senate:'', third:'', ...(cfg.chamberLogos||{}) };
    simState.chamberCenterMode = { house:'seats', senate:'seats', third:'seats', ...(cfg.chamberCenterMode||{}) };
    localState.chamberLogoImgCache.house = localState.chamberLogoImgCache.senate = localState.chamberLogoImgCache.third = null;
    ['house','senate','third'].forEach(ch => { updateChamberLogoUI(ch); updateChamberCenterModeUI(ch); });
    if(gd('chkGovHighlight')) gd('chkGovHighlight').checked = cfg.highlightGov ?? true;
    simState.govHighlightColor = normalizeHexColor(cfg.govHighlightColor || '');
    simState.govHighlightGlow = cfg.govHighlightGlow ?? true;
    if(gd('nationNameInput')) gd('nationNameInput').value = cfg.nationName ?? "";
    if(gd('nationDateEra'))   gd('nationDateEra').value   = cfg.nationDateEra ?? "";
    if(gd('nationDateYear'))  gd('nationDateYear').value  = cfg.nationDateYear ?? "";
    if(gd('nationDateMonth')) gd('nationDateMonth').value = cfg.nationDateMonth ?? "";
    if(gd('nationDateDay'))   gd('nationDateDay').value   = cfg.nationDateDay ?? "";
    if(gd('nationDateHour'))   gd('nationDateHour').value   = cfg.nationDateHour ?? "";
    if(gd('nationDateMinute')) gd('nationDateMinute').value = cfg.nationDateMinute ?? "";
    HemiCalendar.set(cfg.nationCalendar);
    if(gd('nationSessionTerm'))   gd('nationSessionTerm').value   = cfg.nationSessionTerm ?? "";
    if(gd('nationSessionOrgName')) gd('nationSessionOrgName').value = cfg.nationSessionOrgName ?? "";
    if(gd('nationSessionNumber')) gd('nationSessionNumber').value = cfg.nationSessionNumber ?? "";
    simState.nationFlag = cfg.nationFlag ?? "";
    setNationSessionType(cfg.nationSessionType ?? "regular");
    migrateLegacyNationDateSession(cfg); // 예전 "직접 입력" 날짜 · "단순형" 회기 → 연호 · 연 · 월 · 일 / 대수 · 이름 · 회기
    setNationSessionType(simState.nationSessionType);
    setNationNextSessionType(cfg.nationNextSessionType ?? cfg.nationSessionType ?? "regular"); // 예전 파일: 다음 회기도 지금과 같은 종류
    { // 자동 진행 설정 (예전 파일: 꺼짐 · 정기회 9월 1일)
        const set = (id, prop, v) => { const el = document.getElementById(id); if(el) el[prop] = v; };
        set('nationAutoRegularSession', 'checked', !!cfg.nationAutoRegularSession);
        set('nationRegularSessionMonth', 'value', cfg.nationRegularSessionMonth ?? '9');
        set('nationRegularSessionDay', 'value', cfg.nationRegularSessionDay ?? '1');
        set('nationAutoTermOnElection', 'checked', !!cfg.nationAutoTermOnElection);
    }
    clampNationDate();
    simState.president = { name: '', photo: '', partyId: null, linkedSeat: null, ...(cfg.president || {}) };
    simState.pm = { name: '', photo: '', partyId: null, linkedSeat: null, ...(cfg.pm || {}) };
    if(Array.isArray(cfg.deputyPms)) {
        simState.deputyPms = cfg.deputyPms.map(d => ({ position: '', partyId: null, linkedSeat: null, ...d }));
    } else if(cfg.deputyPm && (cfg.deputyPm.name || cfg.deputyPm.photo || cfg.deputyPm.partyId || cfg.deputyPm.linkedSeat)) {
        // 구버전 저장 파일(단일 부총리) 마이그레이션 — 값이 있으면 부총리 1명으로 이관
        simState.deputyPms = [{ id: 'dpm_'+Date.now(), position: '', partyId: null, linkedSeat: null, ...cfg.deputyPm }];
    } else {
        simState.deputyPms = [];
    }
    simState.collectiveChair = { name: '', photo: '', partyId: null, linkedSeat: null, ...(cfg.collectiveChair || {}) };
    simState.cabinetMembers = Array.isArray(cfg.cabinetMembers) ? cfg.cabinetMembers.map(m => ({ partyId: null, linkedSeat: null, ...m })) : [];
    simState.cabinetRoleLabels = { president: '', pm: '', deputyPm: '', chair: '', cabinetMember: '', cabinet: '', ...(cfg.cabinetRoleLabels || {}) };
    simState.pmDirectElectionEnabled = !!cfg.pmDirectElectionEnabled;
    simState.pmMajorityLocked = !!cfg.pmMajorityLocked;
    simState.splitDissolutionHolders = !!cfg.splitDissolutionHolders;
    simState.fraudUnlockedFlag = !!cfg.fraudUnlocked; // 부정선거 탭 ⚠ 잠금 해제 — 세이브마다
    applyFraudTabLabel();
    simState.constructiveNoConfidence = !!cfg.constructiveNoConfidence;
    simState.pmNominee = { name: '', photo: '', partyId: null, linkedSeat: null, ...(cfg.pmNominee || {}) };
    simState.pmNomineeBillId = cfg.pmNomineeBillId ?? null;
    Object.keys(EMERGENCY_POWERS).forEach(k => {
        simState.emergencyPowers[k] = { holder: 'none', active: false, ...(k==='martialLaw'?{suspendParliament:false}:{}), ...(cfg.emergencyPowers?.[k] || {}) };
    });
    simState.cabinetCouncilVote = { ...(cfg.cabinetCouncilVote || {}) };
    ['house','senate','third'].forEach(ch => {
        const savedCh = cfg.chamberLeaders?.[ch];
        // 구버전 세이브 호환: 부의장이 단일 객체(deputy)였던 것을 배열(deputies)로 이전
        let deputies;
        if(Array.isArray(savedCh?.deputies)) deputies = savedCh.deputies.map(d => ({ id: d.id || ('cd_'+Date.now()+'_'+Math.floor(Math.random()*1000)), name: '', photo: '', ...d }));
        else if(savedCh?.deputy && (savedCh.deputy.name || savedCh.deputy.photo)) deputies = [{ id: 'cd_'+Date.now()+'_'+Math.floor(Math.random()*1000), name: savedCh.deputy.name || '', photo: savedCh.deputy.photo || '' }];
        else deputies = [];
        simState.chamberLeaders[ch] = {
            speaker: { name: '', photo: '', ...(savedCh?.speaker || {}) },
            deputies,
        };
    });
    setGovType(cfg.govType ?? "parliamentary");
    setVetoHolder(cfg.vetoHolder ?? "none");
    renderNationConfig();
    setPresElectionMode(simState.presElectionMode);
    setPresElectionChamberBasis(simState.presElectionChamberBasis);
    renderPresElecResultPanel();

    // ── 전체 렌더 ──
    toggleSystem();
    updateNames();
    refreshUI();
    simulate();
    renderBillList();
    renderArchiveList();
    applyMartialLawEffects();
    syncBillSelect();
    renderActiveBillDisplay();
    renderCouncilActiveBillDisplay();
    renderCouncilThresholdUI();
    updateConfirmButtons();
    renderBulkPartyList();
    elecRenderList();
    elecRenderRecords();
    renderAllChamberLeaderDisplays();

    // ── 탭 복원 (마지막) ──
    if(!localState.isApplyingHistory && state.ui?.menuMode) setSaveView(state.ui); // 실행 취소로는 바꾸지 않는다
    if(!localState.isApplyingHistory) HemiPlay.load(state.ui?.play); // 이 게임만 다르게 정한 진행 · 연출 · 연동 (js/play-prefs.js)
    let uiMain = state.ui?.currentMainTab || 'setup';
    const uiSub  = state.ui?.currentSubTab  || { setup:'party', law:'bill' };
    viewState.currentSubTab = { setup:'party', ...uiSub };
    // 구버전 파일 호환: 정당 메인탭이 의회로 통합되기 전 위치를 가리키던 경우 재매핑
    // (당시 party>ideology/partyInfo/leader/coalitionLeader/independent 중 무엇이었든, 지금은 모두 setup>party로 합쳐짐)
    if(uiMain === 'party') { uiMain = 'setup'; viewState.currentSubTab.setup = 'party'; }
    // 구버전 파일 호환: setup 하위탭이 house/senate/third/leader였다면 새 구조로 매핑
    if(['house','senate','third'].includes(viewState.currentSubTab.setup)) viewState.currentSubTab.setup = 'settings';
    // 구버전 파일 호환: 입법/기록 메인탭이 국가로 통합되기 전 위치를 가리키던 경우 재매핑
    // (옛 메인탭 키 legislation/record가 그대로 새 nation 서브탭 키로 재사용됨)
    if(uiMain === 'legislation' || uiMain === 'record') { viewState.currentSubTab.nation = uiMain; uiMain = 'nation'; }
    if(viewState.currentSubTab.election === 'record') viewState.currentSubTab.election = 'vote';
    // 구버전 파일 호환: 저장 메인탭이 국가>설정 하단으로 통합되기 전 위치를 가리키던 경우 재매핑
    if(uiMain === 'save') { uiMain = 'nation'; viewState.currentSubTab.nation = 'symbol'; }
    // 국가 > 저장은 떠 있는 저장 창으로 옮겨짐 — 예전 파일이 저장 탭을 가리키면 상징으로
    if(viewState.currentSubTab.nation === 'save' || viewState.currentSubTab.nation === 'date') viewState.currentSubTab.nation = 'symbol'; // 저장 · 날짜는 떠 있는 창으로 옮겨짐
    // 구버전 파일 호환: 국가 > 선거 / ⚠ 가 선거 메인탭으로 옮겨지기 전 위치
    if(viewState.currentSubTab.nation === 'election' || viewState.currentSubTab.nation === 'fraud') {
        viewState.currentSubTab.vote = viewState.currentSubTab.nation === 'fraud' ? 'fraud' : 'elecGeneral';
        delete viewState.currentSubTab.nation;
        if(uiMain === 'nation') uiMain = 'vote';
    }
    // 구버전 파일 호환: 국가 > 입법 / 기록이 입법 메인탭으로 옮겨지기 전 위치
    if(viewState.currentSubTab.nation === 'legislation' || viewState.currentSubTab.nation === 'record') {
        viewState.currentSubTab.law = viewState.currentSubTab.nation === 'record' ? 'archive' : 'bill';
        delete viewState.currentSubTab.nation;
        if(uiMain === 'nation') uiMain = 'law';
    }
    // 구버전 파일 호환: 국가 > 의회가 의회 > 의회 설정으로 옮겨지기 전 위치
    if(viewState.currentSubTab.nation === 'assembly' || viewState.currentSubTab.nation === 'config') {
        if(uiMain === 'nation') { uiMain = 'setup'; viewState.currentSubTab.setup = 'assembly'; }
        delete viewState.currentSubTab.nation;
    }
    switchMainTab(uiMain);
    if(uiMain !== 'election') {
        switchSubTab(uiMain, viewState.currentSubTab[uiMain] || defaultSubTabFor(uiMain), false);
    }
};

function downloadBlob(filename, blob) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function downloadJSON(filename, obj) {
    // 브라우저가 .json을 덧붙이지 않도록, .hemi 세이브는 일반 파일 형식으로 내려받는다
    const type = filename.endsWith(SAVE_FILE_EXT) ? "application/octet-stream" : "application/json";
    const blob = new Blob([JSON.stringify(obj)], { type });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(a.href);
}

// 저장 창의 "불러오기" — 파일을 지금 세이브에 덮어쓰지 않고, 파일 이름으로 새 세이브(탭)를 만들어 연다
async function loadJSONFromFile(file) {
    const text = window.HemiFile ? await window.HemiFile.readText(file) : await file.text();
    HemiLoad.begin(String(file.name || '').replace(/\.(hemi|json)$/i, ''));
    HemiLoad.set(10, 'sim.load.apply'); HemiLoad.creep(97, HemiLoad.guess(text.length));
    await HemiLoad.paint();
    setTimeout(HemiLoad.done, 0); // 아래가 끝나면(오류가 나도) 사라진다
    const obj = HemiFile.parseJson(text);
    if(isDistrictPreset(obj)) { showCustomAlert(i18n('sim.districtPreset.6')); return; }
    if(obj && obj.__hemiFiles) { showCustomAlert(i18n('saveSelect.folderFile')); return; } // 세이브 폴더의 save.json만 (electron/savedir.js)
    const parl = obj && (obj.parliament || obj.data);
    if(!parl || !Array.isArray(parl.parties)) {
        const found = HemiContent.files.identify(obj);
        throw Error(found && found.kind !== 'save' ? i18n('maker.content.wrongKind', { kind: i18n('maker.content.kind.' + found.kind) }) : i18n('maker.content.saveBroken', { path: 'parliament.parties' }));
    }
    if(localState.localStorageAvailable && namedSaves().length >= MAX_SAVE_SLOTS) {
        showCustomAlert(i18n('sim.districtPreset.7', { MAX_SAVE_SLOTS }));
        return;
    }
    autosaveNow(); // 지금 세이브의 진행 상황을 먼저 남겨둠 (자동저장이 켜져 있으면)
    const prev = getAppState();
    try { applyStateSafely(obj); if(!obj.ui?.menuMode) setSaveView(HemiNewSave); }
    catch(e) { try { setAppState(prev); } catch(e2) { /* 되돌리기 실패 */ } throw e; }
    simulate(); refreshUI();
    const name = uniqueSaveName(String(file.name || '').replace(/\.(hemi|json)$/i, '').trim() || i18n('sim.run.1'));
    localState.activeSlotId = null; // 새 세이브가 생기기 전엔 이전 세이브에 저장하지 않음
    createNamedSlotFromCurrentState(name);
    closeSavePanel();
    if(localState.activeSlotId && typeof showKbdToast === 'function') showKbdToast(i18n('sim.districtPreset.8', { name }));
    // 겹친 ID와 끊어진 참조는 고치지 않고 알린다 (NaN과 잘못된 의석은 applyStateSafely가 고쳐 읽고 알린다)
    const odd = HemiElection.saveGuard.inspectSave(obj).filter(x => x.code === 'duplicateId' || x.code === 'danglingRef');
    if(odd.length) showCustomAlert([i18n('compat.save.title', { n: odd.length }), ...odd.slice(0, 8).map(x => i18n('compat.save.' + x.code, { path: x.path })), odd.length > 8 ? i18n('compat.more', { n: odd.length - 8 }) : '', i18n('compat.save.kept')].filter(Boolean).join('\n'));
}

// ── 새로 시작할 때 쓰는 깨끗한 기본 상태 ──
// setAppState는 저장 기록에 없는 값(지역구 격자·성향 등)을 건드리지 않고 그대로 두기 때문에, 화면에 떠 있던
// 이전 세이브의 값이 섞여 들어갈 수 있다. 새 세이브·프리셋·구버전/외부 파일은 먼저 깨끗한 기본 상태로 되돌린 뒤 적용한다.
localState.FRESH_STATE_JSON = null;
function freshAppState() { return localState.FRESH_STATE_JSON ? JSON.parse(localState.FRESH_STATE_JSON) : null; }
function applyStateFromScratch(state) {
    const fresh = freshAppState();
    withHiddenMapsLater(() => {
        if(fresh) setAppState(fresh);
        if(state) setAppState(state);
    });
}
// 지금 버전이 저장한 세이브는 모든 값을 담고 있어 바로 적용하고(빠름), 빠진 값이 있는 기록만 기본 상태부터 적용
function stateIsComplete(state) {
    const e = state && state.election;
    return !!(e && e.elecStore && e.district && e.district.grid && e.tendency && e.tendency.data);
}
// 불러오기 전에 형식 변환 · 손상 값 수리를 거치고 (frontend/src/core/save-guard.ts, 원본은 그대로),
// 적용하다 실패하면 지금 상태로 되돌린다 — 반쯤 바뀐 화면이 열려 있던 세이브에 자동저장되지 않게
function applyStateSafely(input) {
    const { state, newer, repairs } = HemiElection.saveGuard.prepareSave(input);
    let before = null;
    try { before = currentStateJSON(); } catch(e) { /* 시작하는 중 */ }
    try {
        if(stateIsComplete(state)) withHiddenMapsLater(() => setAppState(state));
        else applyStateFromScratch(state);
        if(!state.ui?.menuMode) setSaveView(null); // 이 설정이 생기기 전의 세이브 — 전체 메뉴 · 기존 카드
    } catch(e) {
        try { if(before) setAppState(JSON.parse(before)); } catch(e2) { /* 되돌리기 실패 — 부른 쪽이 알린다 */ }
        throw e;
    }
    if(newer) setTimeout(() => showCustomAlert(i18n('sim.backup.newer')), 0);
    else if(repairs.length) {
        console.warn('[세이브] 고쳐 읽은 값:', repairs);
        setTimeout(() => { if(typeof showKbdToast === 'function') showKbdToast(i18n('sim.backup.repaired', { n: repairs.length })); }, 0);
    }
}
