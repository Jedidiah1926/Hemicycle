// ── 국가 비상사태 / 계엄령 / 의회 해산 — 권한 주체 + 선포 상태 ──────────────
const EMERGENCY_POWERS = {
    stateOfEmergency: { label: i18n('sim.core.44'), color: 'var(--tno-gold)' },
    dissolution: { label: i18n('sim.core.45'), color: '#ff8800' },
    martialLaw: { label: i18n('sim.core.46'), color: 'var(--tno-alert)' },
    // splitDissolutionHolders가 켜졌을 때만 쓰이는 대체 권한 — 주체가 대통령/총리로 고정되어
    // 선택 버튼이 따로 없고, setSplitDissolutionHolders()가 holder를 직접 지정한다
    dissolutionSenate: { label: i18n('sim.core.47'), color: '#ff8800' },
    dissolutionHouse: { label: i18n('sim.core.48'), color: '#ff8800' },
};
const emergencyRules = HemiElection.emergency;
function changeEmergency(action) {
    gameSession.send({ type: 'emergency.change', action });
}

// 상원/하원 분할 해산권은 원 이름이 설정에 따라 바뀌므로, EMERGENCY_POWERS의 고정 label 대신
// 항상 현재 이름(chamberDisplayName)으로 다시 계산해서 반환한다
function emergencyPowerLabel(key) {
    if (key === 'dissolution' && dissolutionScope() !== 'all')
        return i18n('sim.core.49', { dissolutionScope: chamberDisplayName(dissolutionScope()) });
    if (key === 'dissolutionSenate') return i18n('sim.core.50', { senate: chamberDisplayName('senate') });
    if (key === 'dissolutionHouse') return i18n('sim.core.51', { house: chamberDisplayName('house') });
    return EMERGENCY_POWERS[key]?.label || '';
}

// 계엄령으로 의회가 정지됐을 때, 국무회의(대통령/총리·국무총리/부총리/의장/장관·국무위원)가
// 대신 표결하는 기능 — { voteKey: 'yea'|'nay'|'abs' }, voteKey는 getCabinetDisplayRows()의 voteKey와 대응
simState.cabinetCouncilVote = {};
// 국무회의 탭에서 심의 중인 법안 (표결 탭의 activeBillId와는 별개 — 국회/국무회의 각각 독립적으로 법안을 심의)
simState.activeCouncilBillId = null;
// 국무회의 의결 정족수 — 개별 법안의 가결 기준(threshold)과 별도로, 국무회의 표결 전체에 적용되는 전역 기준
simState.councilVoteThreshold = 0.5;
simState.councilVoteNumer = null;
simState.councilVoteDenom = null;

function setEmergencyHolder(key, holder) {
    if (!EMERGENCY_POWERS[key] || !['none', 'president', 'pm', 'cabinet'].includes(holder)) return;
    if (simState.emergencyPowers[key].holder !== holder) changeEmergency({ kind: 'holder', key, holder });
    const suf = key.charAt(0).toUpperCase() + key.slice(1);
    document.getElementById('emergencyHolderNone' + suf)?.classList.toggle('active', holder === 'none');
    document.getElementById('emergencyHolderPresident' + suf)?.classList.toggle('active', holder === 'president');
    document.getElementById('emergencyHolderPm' + suf)?.classList.toggle('active', holder === 'pm');
    document.getElementById('emergencyHolderCabinet' + suf)?.classList.toggle('active', holder === 'cabinet');
    renderEmergencyPowers();
}

// ── 브라우저 기본 alert/confirm 대신 앱 자체 UI로 표시 (권한 선포 등 확인/안내용) ──────────────
function showCustomAlert(message) {
    window.HemiUI ? HemiUI.alert(message) : alert(message);
}
function showCustomConfirm(message, onConfirm, onCancel) {
    if (!window.HemiUI) {
        if (confirm(message)) onConfirm();
        else onCancel?.();
        return;
    }
    HemiUI.confirm(message).then((ok) => (ok ? onConfirm() : onCancel?.()));
}

// 지정된 한 원의 의석을 비운다 — 지역구는 궐석 처리(기록 보존), 비례 명단은 초기화, 정당별 의석 수는 0으로
function clearChamberSeatsForDissolution(chamber) {
    emergencyRules.clearChamber(simState, chamber);
}

// 의회 해산 선포 시 현재 존재하는 모든 원(하원/상원/삼원)의 의석을 전부 비운다
function clearAllSeatsForDissolution() {
    chamberList().forEach(clearChamberSeatsForDissolution);
    simulate();
    refreshUI();
}

const DISSOLUTION_KEYS = ['dissolution', 'dissolutionSenate', 'dissolutionHouse'];

// 의회 해산 대상 — 'all'(의회 전체) 또는 한 원('house'/'senate'/'third')만. 원이 둘 이상일 때만 고를 수 있고,
// 지금 없는 원을 가리키고 있으면(원 구성 변경 등) 의회 전체로 본다
function dissolutionScope() {
    return emergencyRules.scope(simState.emergencyPowers, chamberList());
}
function setDissolutionScope(scope) {
    if (simState.emergencyPowers.dissolution.active) {
        showCustomAlert(i18n('sim.core.52'));
        return;
    }
    changeEmergency({ kind: 'scope', scope });
    renderEmergencyPowers();
}

function toggleEmergencyActive(key) {
    if (!EMERGENCY_POWERS[key]) return;
    if (simState.emergencyPowers[key].holder === 'none') {
        showCustomAlert(i18n('sim.core.53'));
        return;
    }
    // 의회 해산(원별 분할 포함)은 한 번 선포되면 임의로 해제할 수 없고, 총선을 새로 반영해야만 풀린다
    if (DISSOLUTION_KEYS.includes(key) && simState.emergencyPowers[key].active) {
        showCustomAlert(i18n('sim.core.54', { key: emergencyPowerLabel(key) }));
        return;
    }
    if (!simState.emergencyPowers[key].active) {
        showCustomConfirm(i18n('sim.core.55', { key: emergencyPowerLabel(key) }), () => {
            changeEmergency({ kind: 'activate', key, active: true, chambers: chamberList() });
            if (DISSOLUTION_KEYS.includes(key)) {
                simulate();
                refreshUI();
            }
            if (key === 'martialLaw' && !simState.emergencyPowers.martialLaw.suspendParliament)
                submitMartialLawLiftBill();
            renderEmergencyPowers();
            applyMartialLawEffects();
        });
        return;
    }
    changeEmergency({ kind: 'activate', key, active: false, chambers: chamberList() });
    renderEmergencyPowers();
    applyMartialLawEffects();
}

// 이원집정부제 + 양원제 전용: 의회 해산권을 상원(대통령)/하원(총리)으로 분할할지 여부
function setSplitDissolutionHolders(checked) {
    if (emergencyRules.splitBlocked(simState.emergencyPowers, checked)) {
        showCustomAlert(checked ? i18n('sim.core.56') : i18n('sim.core.57'));
    } else {
        changeEmergency({ kind: 'split', enabled: !!checked });
        for (const key of ['dissolution', 'dissolutionSenate', 'dissolutionHouse']) {
            setEmergencyHolder(key, simState.emergencyPowers[key].holder);
        }
    }
    updateSplitDissolutionUI();
}

// 해산권 분할 체크박스는 이원집정부제 + 양원제일 때만 노출 — 조건이 깨지면(정부 형태/원 구성 변경) 자동으로 꺼짐
function updateSplitDissolutionUI() {
    const eligible = simState.govType === 'semi' && getSystemType() === 'bicameral';
    if (!eligible && simState.splitDissolutionHolders) {
        emergencyRules.resetSplit(simState);
    }
    const wrap = document.getElementById('splitDissolutionWrap');
    if (wrap) wrap.style.display = eligible ? '' : 'none';
    const checkbox = document.getElementById('splitDissolutionCheckbox');
    if (checkbox) checkbox.checked = simState.splitDissolutionHolders;
    const singleGroup = document.getElementById('dissolutionHolderGroup');
    if (singleGroup) singleGroup.style.display = simState.splitDissolutionHolders ? 'none' : '';
}

// 계엄령 선포 시 "의회 정지" 여부 — 체크 후 선포하면 의회가 shade 처리되고 표결이 정지되며,
// 체크하지 않으면 의회는 정상 기능하되 계엄 해제 결의안이 자동으로 상정됨
function setMartialLawSuspendParliament(checked) {
    changeEmergency({ kind: 'suspend', enabled: !!checked });
}

// 계엄령을 의회 정지 없이 선포했을 때 자동으로 상정되는 계엄 해제 결의안 — 가결되면 계엄령이 해제됨
function submitMartialLawLiftBill() {
    const bill = {
        id: 'b' + Date.now(),
        title: i18n('sim.core.58'),
        content: '',
        threshold: 0.5,
        numer: null,
        denom: null,
        tags: [i18n('sim.core.59')],
        houseStatus: 'pending',
        senateStatus: 'pending',
        thirdStatus: 'pending',
        houseVote: null,
        senateVote: null,
        thirdVote: null,
        version: 1,
        parentBillId: null,
        isAmendment: false,
        voteHistory: [],
        isMartialLawLift: true,
        martialLawLiftApplied: false,
    };
    gameSession.send({ type: 'bill.add', bill });
    renderBillList();
    syncBillSelect();
    showCustomAlert(i18n('sim.core.60'));
}

// 계엄 해제 결의안이 가결되면 계엄령을 자동으로 해제
function checkMartialLawLiftBills() {
    simState.bills.forEach((b) => {
        if (!b.isMartialLawLift || b.martialLawLiftApplied) return;
        if (getBillOverallStatus(b) !== 'passed') return;
        emergencyRules.lift(simState.emergencyPowers, b);
        renderEmergencyPowers();
        applyMartialLawEffects();
    });
}

// 계엄령 선포 중에는 하원/상원/삼원 화면을 어둡게 가리고 "의회 활동 정지" 배너를 표시,
// 표결(좌석 클릭/일괄 투표)도 막는다 — 해제되면 원상 복구
function applyMartialLawEffects() {
    const suspended = emergencyRules.suspended(simState.emergencyPowers);
    ['House', 'Senate', 'Third'].forEach((suf) => {
        const panel = document.getElementById('dispPanel' + suf);
        if (!panel) return;
        let shade = panel.querySelector('.martial-law-shade');
        if (suspended) {
            if (!shade) {
                shade = document.createElement('div');
                shade.className = 'martial-law-shade';
                shade.style.cssText =
                    'position:absolute;inset:0;background:rgba(20,0,0,0.72);z-index:50;display:flex;align-items:center;justify-content:center;pointer-events:auto;';
                HemiGameUI.surface(
                    shade,
                    <div
                        style={HemiGameUI.style(
                            'color:var(--tno-alert);text-shadow:0 0 8px var(--tno-alert);font-size:1.1rem;letter-spacing:2px;border:1px solid var(--tno-alert);padding:10px 18px;background:rgba(0,0,0,0.6);'
                        )}
                    >
                        {i18n('sim.core.61')}
                    </div>
                );
                const box = panel.querySelector('.chamber-box');
                if (box) {
                    box.style.position = 'relative';
                    box.appendChild(shade);
                }
            }
        } else if (shade) {
            shade.remove();
        }
    });
    // 입법 > 표결 탭 전체도 하원/상원/삼원과 동일하게 shade — 계엄령 중에는 국무회의 탭을 이용해야 함
    const voteTab = document.getElementById('contentVote');
    if (voteTab) {
        let vShade = voteTab.querySelector('.martial-law-shade');
        if (suspended) {
            if (!vShade) {
                vShade = document.createElement('div');
                vShade.className = 'martial-law-shade';
                vShade.style.cssText =
                    'position:absolute;inset:0;background:rgba(20,0,0,0.72);z-index:50;display:flex;align-items:center;justify-content:center;pointer-events:auto;';
                HemiGameUI.surface(
                    vShade,
                    <div
                        style={HemiGameUI.style(
                            'color:var(--tno-alert);text-shadow:0 0 8px var(--tno-alert);font-size:1.1rem;letter-spacing:2px;border:1px solid var(--tno-alert);padding:10px 18px;background:rgba(0,0,0,0.6);text-align:center;'
                        )}
                    >
                        {i18n('sim.core.62')}
                        <br />
                        <span style={HemiGameUI.style('font-size:0.8rem;letter-spacing:0;')}>
                            {i18n('sim.core.63')}
                        </span>
                    </div>
                );
                voteTab.style.position = 'relative';
                voteTab.appendChild(vShade);
            }
        } else if (vShade) {
            vShade.remove();
        }
    }
    renderCabinetDisplay(); // cabinetCouncilPanel 표시 여부도 여기서 함께 갱신됨 (hasActivePendingCouncilBill 기준)
}

// 국무회의 의결 정족수 설정 UI (국무회의 탭) — 개별 법안의 가결 기준과 별개로, 국무회의 표결 전체에 적용
function toggleCouncilCustomThreshold() {
    const sel = document.getElementById('councilThresholdSelect');
    const wrap = document.getElementById('councilCustomThresholdWrap');
    if (!sel || !wrap) return;
    const isCustom = sel.value === 'custom';
    wrap.style.display = isCustom ? 'flex' : 'none';
    if (isCustom) {
        const numer = document.getElementById('councilCustomNumer');
        const denom = document.getElementById('councilCustomDenom');
        const updatePreview = () => {
            const n = parseInt(numer.value) || 0;
            const d = parseInt(denom.value) || 1;
            document.getElementById('councilCustomThresholdPreview').textContent =
                n && d ? `= ${((n / d) * 100).toFixed(1)}%` : '';
            setCouncilThreshold();
        };
        numer.oninput = updatePreview;
        denom.oninput = updatePreview;
    }
    setCouncilThreshold();
}

function setCouncilThreshold() {
    const sel = document.getElementById('councilThresholdSelect');
    if (!sel) return;
    if (sel.value !== 'custom') {
        simState.councilVoteThreshold = parseFloat(sel.value) || 0.5;
        simState.councilVoteNumer = null;
        simState.councilVoteDenom = null;
    } else {
        const n = parseInt(document.getElementById('councilCustomNumer')?.value);
        const d = parseInt(document.getElementById('councilCustomDenom')?.value);
        if (n && d) {
            simState.councilVoteThreshold = n / d;
            simState.councilVoteNumer = n;
            simState.councilVoteDenom = d;
        }
    }
    renderCouncilVoteResult();
}

// 국무회의 탭 UI를 저장된 상태(councilVoteThreshold 등)와 동기화
function renderCouncilThresholdUI() {
    const sel = document.getElementById('councilThresholdSelect');
    if (!sel) return;
    sel.value =
        simState.councilVoteNumer && simState.councilVoteDenom ? 'custom' : String(simState.councilVoteThreshold);
    toggleCouncilCustomThreshold();
    if (simState.councilVoteNumer && simState.councilVoteDenom) {
        document.getElementById('councilCustomNumer').value = simState.councilVoteNumer;
        document.getElementById('councilCustomDenom').value = simState.councilVoteDenom;
        const preview = document.getElementById('councilCustomThresholdPreview');
        if (preview)
            preview.textContent = `= ${((simState.councilVoteNumer / simState.councilVoteDenom) * 100).toFixed(1)}%`;
    }
}

// 국무회의 탭의 단원제 스타일 표결 결과 바 — 내각 디스플레이에서 매긴 찬성/반대/기권을 실시간 집계
function renderCouncilVoteResult() {
    const wrap = document.getElementById('councilVoteResult');
    if (!wrap || wrap.style.display === 'none') return;
    const {
        yea,
        nay,
        abs,
        total: eligible,
    } = HemiElection.legislation.council(
        getCabinetDisplayRows().flat(),
        simState.cabinetCouncilVote,
        simState.councilVoteThreshold
    );
    const total = eligible || 1;
    const none = total - yea - nay - abs;
    const required = requiredSeatsFor(total, simState.councilVoteThreshold);
    const thLabel = getThresholdLabel(
        simState.councilVoteThreshold,
        simState.councilVoteNumer,
        simState.councilVoteDenom
    );

    document.getElementById('counCntYea').textContent = yea;
    document.getElementById('counCntNay').textContent = nay;
    document.getElementById('counCntAbs').textContent = abs;
    document.getElementById('counCntNone').textContent = none;
    document.getElementById('counBarYea').style.width = ((yea / total) * 100).toFixed(1) + '%';
    document.getElementById('counBarNay').style.width = ((nay / total) * 100).toFixed(1) + '%';
    document.getElementById('counBarAbs').style.width = ((abs / total) * 100).toFixed(1) + '%';
    document.getElementById('counBarNone').style.width = ((none / total) * 100).toFixed(1) + '%';

    const barOuter = document.getElementById('counBarYea')?.parentElement;
    if (barOuter) {
        let marker = barOuter.querySelector('.threshold-marker');
        if (!marker) {
            marker = document.createElement('div');
            marker.className = 'threshold-marker';
            barOuter.appendChild(marker);
        }
        let labelEl = barOuter.querySelector('.threshold-label');
        if (!labelEl) {
            labelEl = document.createElement('div');
            labelEl.className = 'threshold-label';
            barOuter.appendChild(labelEl);
        }
        barOuter.style.position = 'relative';
        const pct = Math.min(simState.councilVoteThreshold * 100, 100).toFixed(1);
        marker.style.cssText = `position:absolute; left:${pct}%; top:0; bottom:0; width:2px; background:var(--tno-gold); box-shadow:0 0 5px var(--tno-gold); z-index:2; pointer-events:none;`;
        labelEl.style.cssText = `position:absolute; left:${pct}%; top:-18px; transform:translateX(-50%); font-size:0.75rem; color:var(--tno-gold); white-space:nowrap; pointer-events:none; font-family:'NeoDunggeunmo','VT323',monospace;`;
        labelEl.textContent = i18n('sim.core.64', { thLabel, required });
    }

    const infoEl = document.getElementById('counVoteInfo');
    if (infoEl) {
        if (yea + nay + abs === 0) infoEl.textContent = i18n('sim.core.65', { thLabel, required });
        else if (yea >= required) infoEl.textContent = `${yea} / ${required} (${thLabel})`;
        else infoEl.textContent = i18n('sim.core.66', { yea, required, thLabel, yea2: required - yea });
    }
    const verdict = document.getElementById('counVerdict');
    if (verdict) {
        if (yea + nay + abs === 0) {
            verdict.className = 'vote-verdict verdict-pending';
            verdict.textContent = i18n('sim.contentVote.27');
        } else if (yea >= required) {
            verdict.className = 'vote-verdict verdict-pass';
            verdict.textContent = i18n('sim.core.67');
        } else {
            verdict.className = 'vote-verdict verdict-fail';
            verdict.textContent = i18n('sim.core.68');
        }
    }
}

// 계엄령 중 대체 입법 경로 — 내각 디스플레이(우측 "내각" 탭)에서 국무위원별로 매긴
// 찬성/반대/기권 표를 집계해, 국무회의 의결 정족수 기준으로 통과 여부를 확정
// (의회가 정지된 경우에만 필요 — 정지되지 않았다면 의회에서 정상적으로 표결하면 됨)
function resolveCabinetCouncilVote() {
    if (!emergencyRules.suspended(simState.emergencyPowers)) {
        showCustomAlert(i18n('sim.core.69'));
        return;
    }
    if (!simState.activeCouncilBillId) {
        showCustomAlert(i18n('sim.core.70'));
        return;
    }
    const bill = simState.bills.find((b) => b.id === simState.activeCouncilBillId);
    if (!bill) return;
    // 공석(재직자 없음)인 자리는 표결 정족수에서 제외 — 의회 표결에서 궐석/활동금지 정당을 제외하는 것과 동일한 방식
    const threshold = simState.councilVoteThreshold ?? 0.5;
    const {
        yea,
        nay,
        abs,
        total: totalParticipants,
        required,
        result,
    } = HemiElection.legislation.council(getCabinetDisplayRows().flat(), simState.cabinetCouncilVote, threshold);
    if (!totalParticipants) {
        showCustomAlert(i18n('sim.core.71'));
        return;
    }
    if (!yea && !nay && !abs) {
        showCustomAlert(i18n('sim.core.72'));
        return;
    }
    showCustomConfirm(
        i18n('sim.core.75', {
            yea,
            nay,
            v: abs,
            totalParticipants,
            title: bill.title,
            pass: result === 'pass' ? i18n('sim.core.73') : i18n('sim.core.74'),
        }),
        () => {
            if (!simState.bills.includes(bill) || simState.activeCouncilBillId !== bill.id) return;
            gameSession.send({
                type: 'council.finish',
                id: bill.id,
                active: thrActiveChambers(),
                counts: { yea, nay, abs, total: totalParticipants },
                threshold,
                numer: simState.councilVoteNumer,
                denom: simState.councilVoteDenom,
                date: formatNationDate(),
                at: new Date().toISOString(),
            });
            renderBillList();
            renderArchiveList();
            syncBillSelect();
            syncCouncilBillSelect();
            renderCabinetDisplay();
            showCustomAlert(
                i18n('sim.core.76', {
                    title: bill.title,
                    pass: result === 'pass' ? i18n('sim.core.73') : i18n('sim.core.74'),
                })
            );
        }
    );
}

function isParliamentSuspended() {
    if (emergencyRules.suspended(simState.emergencyPowers)) {
        showCustomAlert(i18n('sim.core.77'));
        return true;
    }
    return false;
}

// 각 비상 권한의 선포/해제 버튼은 설정에서 지정한 권한 주체(대통령/총리)의 탭에 표시된다 —
// 대통령에게 준 권한은 대통령 탭에, 총리에게 준 권한은 총리 탭에 나타나며, 주체가 없으면 어디에도 표시되지 않는다.
function renderEmergencyPowers() {
    const containerIdFor = {
        president: 'presidentEmergencyPowers',
        pm: 'pmEmergencyPowers',
        cabinet: 'cabinetEmergencyPowers',
    };
    ['president', 'pm', 'cabinet'].forEach((office) => {
        const container = document.getElementById(containerIdFor[office]);
        if (!container) return;
        const keys = Object.keys(EMERGENCY_POWERS).filter((k) => simState.emergencyPowers[k].holder === office);
        if (keys.length === 0) {
            HemiGameUI.clearView(container);
            return;
        }
        HemiGameUI.surface(
            container,
            <>
                {HemiGameUI.content(
                    <div
                        style={HemiGameUI.style(
                            'color:#666;font-size:0.8rem;margin:16px 0 8px;letter-spacing:1px;border-top:1px solid #222;padding-top:10px;'
                        )}
                    >
                        {i18n('sim.core.78')}
                    </div>
                )}
                {HemiGameUI.content(
                    keys.map((key) => {
                        const cfg = EMERGENCY_POWERS[key];
                        const st = simState.emergencyPowers[key];
                        const bg = st.active ? `color-mix(in srgb, ${cfg.color} 15%, transparent)` : 'transparent';
                        const shadow = st.active ? `0 0 10px ${cfg.color}` : 'none';
                        const locked = DISSOLUTION_KEYS.includes(key) && st.active;
                        const lbl = emergencyPowerLabel(key);
                        const label = locked
                            ? i18n('sim.core.79', { lbl })
                            : `! ${lbl} ${st.active ? i18n('sim.core.80') : i18n('sim.core.81')} !`;
                        const btn = (
                            <button
                                {...HemiGameUI.fields('button', {
                                    class: 'add-btn',
                                    style:
                                        'margin-top:8px;border-style:solid;border-color:' +
                                        cfg.color +
                                        ';color:' +
                                        cfg.color +
                                        ';text-shadow:0 0 4px ' +
                                        cfg.color +
                                        ';background:' +
                                        bg +
                                        ';box-shadow:' +
                                        shadow +
                                        ';' +
                                        (locked ? 'cursor:default;opacity:0.85;' : ''),
                                    ...HemiGameUI.props(
                                        HemiGameUI.bindControl('click', () => toggleEmergencyActive(key))
                                    ),
                                })}
                            >
                                {HemiGameUI.content(label)}
                            </button>
                        );
                        if (key === 'dissolution' && chamberList().length > 1) {
                            const scope = dissolutionScope();
                            const opts = [
                                ['all', i18n('sim.core.82')],
                                ...chamberList().map((ch) => [
                                    ch,
                                    i18n('sim.core.83', { ch: chamberDisplayName(ch) }),
                                ]),
                            ];
                            return (
                                <>
                                    {HemiGameUI.content(btn)}
                                    {HemiGameUI.content(
                                        <>
                                            {'\n                            '}
                                            <div
                                                style={HemiGameUI.style(
                                                    'color:#888;font-size:0.76rem;margin:8px 0 4px;'
                                                )}
                                            >
                                                {i18n('sim.core.84')}
                                            </div>
                                            {'\n                            '}
                                            <div className={'system-radio-group'}>
                                                {opts.map(([v, t]) => (
                                                    <button
                                                        {...HemiGameUI.fields('button', {
                                                            type: 'button',
                                                            class:
                                                                'system-radio-btn' +
                                                                (scope === v ? ' active' : ''),
                                                            ...HemiGameUI.props(st.active ? 'disabled' : ''),
                                                            ...HemiGameUI.props(
                                                                HemiGameUI.bindControl('click', () =>
                                                                    setDissolutionScope(v)
                                                                )
                                                            ),
                                                        })}
                                                    >
                                                        {t}
                                                    </button>
                                                ))}
                                            </div>
                                            {'\n                            '}
                                            <div
                                                style={HemiGameUI.style(
                                                    'color:#555;font-size:0.72rem;margin-top:4px;'
                                                )}
                                            >
                                                {i18n('sim.core.85')}
                                            </div>
                                        </>
                                    )}
                                </>
                            );
                        }
                        if (key === 'martialLaw') {
                            return (
                                <>
                                    {HemiGameUI.content(btn)}
                                    {HemiGameUI.content(
                                        <>
                                            {'\n                            '}
                                            <label
                                                style={HemiGameUI.style(
                                                    'display:flex;align-items:flex-start;gap:6px;margin-top:6px;cursor:' +
                                                        (st.active ? 'default' : 'pointer') +
                                                        ';color:#888;font-size:0.76rem;line-height:1.4;'
                                                )}
                                            >
                                                {'\n                                '}
                                                <input
                                                    {...HemiGameUI.fields('input', {
                                                        type: 'checkbox',
                                                        class: 'chk-alert',
                                                        ...HemiGameUI.props(st.suspendParliament ? 'checked' : ''),
                                                        ...HemiGameUI.props(st.active ? 'disabled' : ''),
                                                        ...HemiGameUI.props(
                                                            HemiGameUI.bindControl('change', (field) =>
                                                                setMartialLawSuspendParliament(field.checked)
                                                            )
                                                        ),
                                                        style: 'margin-top:2px;flex-shrink:0;',
                                                    })}
                                                />
                                                {'\n                                '}
                                                <span>{i18n('sim.core.86')}</span>
                                                {'\n                            '}
                                            </label>
                                        </>
                                    )}
                                </>
                            );
                        }
                        return btn;
                    })
                )}
            </>
        );
    });
}
