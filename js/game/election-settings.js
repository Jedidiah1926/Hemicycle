// ═══════════════════════════════════════
// 선거 시뮬레이션
// ═══════════════════════════════════════
simState.elecStore = { house:{}, senate:{}, third:{} };   // { chamber: { partyId: { prob, err } } } — 의원실별 독립 지지율 (정당 구성이 다를 수 있으므로)
// 비례 득표율을 지지율과 따로 정한 원 — { chamber: { partyId: % } }, 끄면 null.
// 위성정당처럼 지역구 · 대선 · 여론의 지지율과 비례 표가 갈라질 때: 켜면 그 원의 비례 의석 · 봉쇄조항(전국형)만 이 값으로 나눈다
simState.elecListVote = { house: null, senate: null, third: null };
viewState.elecProbChamber = 'house';  // 지지율 입력 탭에서 현재 편집 중인 의원실
viewState.elecRunning  = false;
viewState.elecPaused   = false;
viewState.elecSkipToEnd = false;
simState.votingProcedure = {};
function renderVotingProcedure() {
    const host = document.getElementById('votingProcedure');
    if (!host) return;
    HemiGameUI.votingProcedure(host, {
        value: simState.votingProcedure, t: i18n,
        change(next) {
            simState.votingProcedure = next;
            noteStateTouched();
            renderVotingProcedure();
        }
    });
}
function electionPerception() {
    return HemiGameUI.votingPerception(simState.votingProcedure);
}
function electionDayPerception() {
    const perception = electionPerception();
    const incident = window.HemiKit?.mods.links?.api?.electionIncident?.();
    return incident ? { ...perception, incident } : perception;
}
simState.elecRecords  = [];         // 선거 기록 배열
simState.elecLastResult = null;     // 마지막 개표 결과 (의원실별 순차 개표 시에는 마지막 의원실 결과만 참조용으로 담김)
simState.elecLastResults = {};      // 반영 대기 중인 개표 결과 (의원실별) — 여러 의원실을 한 번에 개표해도 모두 반영되도록 의원실 키로 누적

// ═══════════════════════════════════════
// 선거 > 대선 (대통령 선거)
// ═══════════════════════════════════════
viewState.electionInnerTab = 'general'; // 'presidential' | 'general' | 'settings' | 'candidates'
viewState.electionKind = 'member'; // 총선 탭 내부 — 'member'(의원 선거) | 'pm'(총리 선거, 총리직선제 활성화 시에만 선택 가능)
simState.presElectionMode = 'plurality'; // 'plurality'(단순 다수 대표제) | 'runoff'(결선투표제) | 'electoral'(선거인단제) — 대선/총리선거 공용
simState.presElectionChamberBasis = 'house'; // 지지율(선거인단제는 지역구) 데이터를 가져올 원 — 대선/총리선거 공용
simState.presElectionLastResult = null; // 대선 마지막 개표 결과
simState.pmElectionLastResult = null;   // 총리 선거 마지막 개표 결과
simState.presElectionRecords = []; // 대선/총리선거 기록 (office 필드로 구분)

// 선거 메인탭의 대선/총선/방식 하위탭으로 이동 (구 국가 > 선거 내부 탭 — 예전 호출도 그대로 동작)
function switchElectionInnerTab(inner) {
    if(!['presidential','general','settings'].includes(inner)) inner = 'general';
    switchSubTab('vote', 'elec' + inner.charAt(0).toUpperCase() + inner.slice(1));
}
// 대선/총선/방식 하위탭이 열릴 때 그 화면을 그린다 (switchSubTab에서 호출)
function onElectionSubTabShown(inner) {
    viewState.electionInnerTab = inner;
    elecRenderList();
    if(inner === 'presidential') { updateElectionSettingsSummary(); renderPresElecResultPanel(); }
    if(inner === 'general') {
        const toggleGroup = document.getElementById('elecKindToggleGroup');
        if(toggleGroup) toggleGroup.style.display = simState.pmDirectElectionEnabled ? 'flex' : 'none';
        if(!simState.pmDirectElectionEnabled && viewState.electionKind === 'pm') viewState.electionKind = 'member';
        setElectionKind(viewState.electionKind);
    }
    if(inner === 'settings') applyPresElectionChamberRestrictions();
    // 후보 (1.6.5에 선거 › 선거 제도에서 나눔) — 후보 단일화 · 대선/총리 선거 후보 설정
    if(inner === 'candidates') { renderCandidateUnions(); renderElectionCandidatesConfig(); }
}

// 총선 탭 내부에서 "의원 선거"(기존 총선)와 "총리 선거"(총리직선제 활성화 시) 중 선택
function setElectionKind(kind) {
    if(!['member','pm'].includes(kind)) return;
    viewState.electionKind = kind;
    document.getElementById('elecKindMemberBtn')?.classList.toggle('active', kind==='member');
    document.getElementById('elecKindPmBtn')?.classList.toggle('active', kind==='pm');
    const memberWrap = document.getElementById('electionKindMemberWrap');
    const pmWrap = document.getElementById('electionKindPmWrap');
    if(memberWrap) memberWrap.style.display = kind==='member' ? '' : 'none';
    if(pmWrap) pmWrap.style.display = kind==='pm' ? '' : 'none';
    if(kind === 'pm') { updateElectionSettingsSummary(); renderPmElecResultPanel(); }
}

function setPresElectionMode(mode) {
    if(!['plurality','runoff','electoral'].includes(mode)) return;
    simState.presElectionMode = mode;
    document.getElementById('presElecModePluralityBtn')?.classList.toggle('active', mode==='plurality');
    document.getElementById('presElecModeRunoffBtn')?.classList.toggle('active', mode==='runoff');
    document.getElementById('presElecModeElectoralBtn')?.classList.toggle('active', mode==='electoral');
    const hint = document.getElementById('presElecModeHint');
    if(hint) hint.textContent = mode==='plurality' ? i18n('sim.contentElecSettings.11')
        : mode==='runoff' ? i18n('sim.list.3')
        : i18n('sim.list.4');
    updateElectionSettingsSummary();
}

function applyPresElectionChamberRestrictions() {
    const chambers = chamberList();
    ['house','senate','third'].forEach(c => {
        const btn = document.getElementById('presElecChamber'+c.charAt(0).toUpperCase()+c.slice(1)+'Btn');
        if(btn) { btn.style.display = chambers.includes(c) ? '' : 'none'; btn.textContent = chamberDisplayName(c); }
    });
    if(!chambers.includes(simState.presElectionChamberBasis)) setPresElectionChamberBasis(chambers[0] || 'house');
    renderElectionCandidatesConfig();
}

function setPresElectionChamberBasis(ch) {
    if(!['house','senate','third'].includes(ch)) return;
    simState.presElectionChamberBasis = ch;
    ['house','senate','third'].forEach(c => {
        document.getElementById('presElecChamber'+c.charAt(0).toUpperCase()+c.slice(1)+'Btn')?.classList.toggle('active', c===ch);
    });
    updateElectionSettingsSummary();
    renderElectionCandidatesConfig();
}

// 대선/총리선거 방식·기준원 요약 — 두 선거가 설정을 공유하므로 양쪽 표시를 함께 갱신
function updateElectionSettingsSummary() {
    const modeLabel = { plurality:i18n('sim.contentElecPresidential.4'), runoff:i18n('sim.contentElecSettings.9'), electoral:i18n('sim.contentElecSettings.10') }[simState.presElectionMode];
    const chLabel = chamberDisplayName(simState.presElectionChamberBasis);
    const modeEl = document.getElementById('presElecModeSummary');
    if(modeEl) modeEl.textContent = modeLabel;
    const chEl = document.getElementById('presElecChamberSummary');
    if(chEl) chEl.textContent = chLabel;
    const pmModeEl = document.getElementById('pmElecModeSummary');
    if(pmModeEl) pmModeEl.textContent = modeLabel;
    const pmChEl = document.getElementById('pmElecChamberSummary');
    if(pmChEl) pmChEl.textContent = chLabel;
}
