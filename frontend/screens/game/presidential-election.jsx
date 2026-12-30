function presElectionEligible() {
    const ch = simState.presElectionChamberBasis;
    return simState.parties.filter((p) => p[inKeyFor(ch)] && p.status !== 'banned' && p.status !== 'dissolved');
}
// 후보 단일화로 후보를 내지 않는 정당은 빼고, 단일화 후보는 참여 정당 중 기준 원 지지율이 가장 높은 정당의 후보
function presElectionCandidates() {
    const eligible = presElectionEligible();
    const store = simState.elecStore[simState.presElectionChamberBasis] || {};
    const probs = Object.fromEntries(eligible.map((p) => [p.id, store[p.id]?.prob || 0]));
    const { withdrawn } = applyCandidateUnions(probs, 'pres');
    return eligible.filter((p) => !withdrawn.has(String(p.id)));
}
// 단일화 후보가 받는 지지율 — 같은 단일화에 든 (후보 자격 있는) 정당의 지지율 합
function presUnionProb(party, store) {
    const u = candidateUnionOf(party.id, 'pres');
    if (!u) return store[party.id]?.prob || 0;
    const eligible = new Set(presElectionEligible().map((p) => String(p.id)));
    return HemiElection.unions.nomineeSupport(
        party.id,
        store,
        candidateUnionMembers(u).filter((p) => eligible.has(String(p.id))),
        unionTransfer(u)
    );
}
// 결과 표시용 — 단일화 후보면 "(A당 · B당 단일화)"처럼 참여 정당을 함께 보여 준다
function presUnionPartyLabel(party) {
    const u = party ? candidateUnionOf(party.id, 'pres') : null;
    return u ? i18n('sim.union.29', { u: candidateUnionLabel(u) }) : party?.name || '';
}

// 각 정당의 실제 후보 — 기본은 당수, 후보 설정에서 의원 연결/직접 입력으로 재지정 가능
simState.presElectionCandidateOverrides = {}; // partyId -> { name, photo, linkedSeat }
function resolveElectionCandidate(party) {
    const ov = simState.presElectionCandidateOverrides[party.id];
    if (ov) {
        if (ov.linkedSeat) {
            const r = resolveLinkedSeat(ov.linkedSeat);
            if (r) return { name: r.name, photo: r.photo };
            ov.linkedSeat = null;
        }
        if (ov.name || ov.photo) return { name: ov.name || '', photo: ov.photo || '' };
    }
    return { name: party.leaderName || '', photo: party.leaderPhoto || '' };
}

function renderElectionCandidatesConfig() {
    const container = document.getElementById('electionCandidatesConfig');
    if (!container) return;
    const candidates = presElectionCandidates();
    if (candidates.length === 0) {
        HemiGameUI.surface(
            container,
            <div style={HemiGameUI.style('color:#555;font-size:0.78rem;')}>{i18n('sim.union.30')}</div>
        );
        return;
    }
    HemiGameUI.surface(
        container,
        candidates.map((p) => {
            const ov = simState.presElectionCandidateOverrides[p.id] || {};
            const resolved = ov.linkedSeat ? resolveLinkedSeat(ov.linkedSeat) : null;
            const usingDefault = !resolved && !ov.name && !ov.photo;
            const effPhoto = resolved ? resolved.photo : ov.photo || (usingDefault ? p.leaderPhoto : '') || '';
            const inputVal = resolved ? resolved.name : ov.name || '';
            const isInd = p.ideologyId === IND_IDEOLOGY_ID;
            const leaderLabel = isInd ? i18n('sim.union.31') : i18n('sim.contentParty.2');
            return (
                <>
                    {'\n                    '}
                    <div
                        style={HemiGameUI.style(
                            'display:flex;gap:10px;align-items:stretch;border-left:3px solid ' +
                                p.color +
                                ';padding:8px;margin-bottom:8px;background:#0a0c10;'
                        )}
                    >
                        {'\n                        '}
                        <div
                            className={'leader-photo-box dyn-photo'}
                            data-ratio={'0.8'}
                            style={HemiGameUI.style('width:44px;height:55px;flex-shrink:0;')}
                        >
                            {'\n                            '}
                            {effPhoto ? <img src={effPhoto} alt={''} /> : <div className={'photo-ph'}>👤</div>}
                            {'\n                            '}
                            <input
                                {...HemiGameUI.fields('input', {
                                    type: 'file',
                                    accept: 'image/*',
                                    ...HemiGameUI.props(resolved ? 'disabled' : ''),
                                    ...HemiGameUI.props(
                                        HemiGameUI.bindControl('change', (field) =>
                                            uploadElectionCandidatePhoto(field, p.id)
                                        )
                                    ),
                                })}
                            />
                            {'\n                        '}
                        </div>
                        {'\n                        '}
                        <div
                            style={HemiGameUI.style(
                                'flex:1;display:flex;flex-direction:column;gap:4px;min-width:0;'
                            )}
                        >
                            {'\n                            '}
                            <div style={HemiGameUI.style('color:#aaa;font-size:0.82rem;')}>{p.name}</div>
                            {'\n                            '}
                            <input
                                {...HemiGameUI.fields('input', {
                                    type: 'text',
                                    value: escapeHtmlText(inputVal),
                                    placeholder: p.leaderName
                                        ? p.leaderName + ' (' + leaderLabel + ')'
                                        : i18n('sim.union.32', { label: leaderLabel }),
                                    ...HemiGameUI.props(resolved ? 'disabled' : ''),
                                    style: 'width:100%;box-sizing:border-box;background:#000;border:1px solid #2a2a2a;color:#e0e0e0;font-family:inherit;font-size:0.85rem;padding:4px 6px;',
                                    ...HemiGameUI.props(
                                        HemiGameUI.bindControl('change', (field) =>
                                            updateElectionCandidateOverride(p.id, 'name', field.value)
                                        )
                                    ),
                                })}
                            />
                            {'\n                            '}
                            <select
                                {...HemiGameUI.fields('select', {
                                    ...HemiGameUI.props(memberPickerLazyAttr(p.id)),
                                    ...HemiGameUI.props(
                                        HemiGameUI.bindControl('change', (field) =>
                                            linkElectionCandidateToMember(p.id, field.value)
                                        )
                                    ),
                                    style: 'width:100%;box-sizing:border-box;background:#000;border:1px solid #333;color:#888;font-family:inherit;font-size:0.75rem;padding:3px;',
                                })}
                            >
                                {'\n                                '}
                                {memberPickerLazyHtml(p.id)}
                                {'\n                            '}
                            </select>
                            {'\n                            '}
                            <div style={HemiGameUI.style('display:flex;gap:6px;')}>
                                {'\n                                '}
                                {resolved ? (
                                    <button
                                        {...HemiGameUI.fields('button', {
                                            ...HemiGameUI.props(
                                                HemiGameUI.bindControl('click', () =>
                                                    unlinkElectionCandidate(p.id)
                                                )
                                            ),
                                            style: 'background:transparent;border:1px solid #333;color:#888;font-family:inherit;font-size:0.7rem;padding:2px 6px;cursor:pointer;',
                                        })}
                                    >
                                        {i18n('sim.contentPresident.4')}
                                    </button>
                                ) : (
                                    ''
                                )}
                                {'\n                                '}
                                {!usingDefault ? (
                                    <button
                                        {...HemiGameUI.fields('button', {
                                            ...HemiGameUI.props(
                                                HemiGameUI.bindControl('click', () =>
                                                    resetElectionCandidateToLeader(p.id)
                                                )
                                            ),
                                            style: 'background:transparent;border:1px solid #333;color:#666;font-family:inherit;font-size:0.7rem;padding:2px 6px;cursor:pointer;',
                                        })}
                                    >
                                        {i18n('sim.union.33', { label: leaderLabel })}
                                    </button>
                                ) : (
                                    ''
                                )}
                                {'\n                            '}
                            </div>
                            {'\n                        '}
                        </div>
                        {'\n                    '}
                    </div>
                    {'\n                '}
                </>
            );
        })
    );
    fitDynPhotos(container);
}

function updateElectionCandidateOverride(partyId, key, val) {
    if (!simState.presElectionCandidateOverrides[partyId]) simState.presElectionCandidateOverrides[partyId] = {};
    simState.presElectionCandidateOverrides[partyId][key] = val;
    renderElectionCandidatesConfig();
}
function uploadElectionCandidatePhoto(input, partyId) {
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => updateElectionCandidateOverride(partyId, 'photo', e.target.result);
    reader.readAsDataURL(file);
}
function linkElectionCandidateToMember(partyId, val) {
    const parsed = parseMemberPickerValue(val);
    if (!parsed) return;
    if (!simState.presElectionCandidateOverrides[partyId]) simState.presElectionCandidateOverrides[partyId] = {};
    simState.presElectionCandidateOverrides[partyId].linkedSeat = parsed;
    renderElectionCandidatesConfig();
}
function unlinkElectionCandidate(partyId) {
    if (simState.presElectionCandidateOverrides[partyId])
        simState.presElectionCandidateOverrides[partyId].linkedSeat = null;
    renderElectionCandidatesConfig();
}
function resetElectionCandidateToLeader(partyId) {
    delete simState.presElectionCandidateOverrides[partyId];
    renderElectionCandidatesConfig();
}

function computeElectionRounds(mode, chamberBasis, candidates) {
    const store = simState.elecStore[chamberBasis] || {};
    const electoral = mode === 'electoral';
    const ballot = candidates.map((p) => ({
        id: p.id,
        w: electoral ? 0 : Number(presUnionProb(p, store)),
        err: store[p.id]?.err || 0,
    }));
    const electors = electoral
        ? elecSimulateDistricts(chamberBasis).map(({ partyId }) => {
              const union = candidateUnionOf(partyId, 'pres');
              return union
                  ? (candidates.find((c) => union.partyIds.some((id) => String(id) === String(c.id)))?.id ??
                        partyId)
                  : partyId;
          })
        : [];
    return HemiElection.electionRounds(mode, ballot, electors, gameSession.random);
}

function runPresidentialElection() {
    const api=window.HemiKit?.mods.links?.api;
    const office='president';
    if(api?.ballotBlocked?.(office)) return showCustomAlert(i18n('sim.integrity.frozen'));
    const prior=api?.lastBallot?.(office);
    if(prior?.review?.status==='voided'){
        simState.presElectionMode=prior.config.mode;
        simState.presElectionChamberBasis=prior.config.chamber;
    }
    const candidates = presElectionCandidates();
    if (candidates.length === 0) {
        showCustomAlert(i18n('sim.union.34'));
        return;
    }
    const { round1, round2, winnerPartyId, contingent } = computeElectionRounds(
        simState.presElectionMode,
        simState.presElectionChamberBasis,
        candidates
    );
    const perception=electionDayPerception();
    const rows=contingent?.how==='parliament'?contingent.top3.map(c=>({id:c.partyId,n:c.seats})):
        (round2||round1).map(c=>({id:c.partyId,n:c.pct}));
    api?.registerBallot?.(office,perception,rows,{winner:winnerPartyId,mode:simState.presElectionMode,chamber:simState.presElectionChamberBasis});
    gameSession.send({
        type: 'election.finish',
        office: 'president',
        result: {
            perception,
            mode: simState.presElectionMode,
            chamber: simState.presElectionChamberBasis,
            round1,
            round2,
            winnerPartyId,
            ...(contingent ? { contingent } : {}),
            title: document.getElementById('presElecTitle')?.value || '',
            year: document.getElementById('presElecYear')?.value || nationYearAuto(),
            gameDate: formatNationDate(),
        },
    });
    renderPresElecResultPanel();
}

function runPmElection() {
    const api=window.HemiKit?.mods.links?.api;
    const office='pm';
    if(api?.ballotBlocked?.(office)) return showCustomAlert(i18n('sim.integrity.frozen'));
    const prior=api?.lastBallot?.(office);
    if(prior?.review?.status==='voided'){
        simState.presElectionMode=prior.config.mode;
        simState.presElectionChamberBasis=prior.config.chamber;
    }
    const candidates = presElectionCandidates();
    if (candidates.length === 0) {
        showCustomAlert(i18n('sim.union.34'));
        return;
    }
    const { round1, round2, winnerPartyId, contingent } = computeElectionRounds(
        simState.presElectionMode,
        simState.presElectionChamberBasis,
        candidates
    );
    const perception=electionDayPerception();
    const rows=contingent?.how==='parliament'?contingent.top3.map(c=>({id:c.partyId,n:c.seats})):
        (round2||round1).map(c=>({id:c.partyId,n:c.pct}));
    api?.registerBallot?.(office,perception,rows,{winner:winnerPartyId,mode:simState.presElectionMode,chamber:simState.presElectionChamberBasis});
    gameSession.send({
        type: 'election.finish',
        office: 'pm',
        result: {
            perception,
            mode: simState.presElectionMode,
            chamber: simState.presElectionChamberBasis,
            round1,
            round2,
            winnerPartyId,
            ...(contingent ? { contingent } : {}),
            title: document.getElementById('pmElecTitle')?.value || '',
            year: document.getElementById('pmElecYear')?.value || nationYearAuto(),
            gameDate: formatNationDate(),
        },
    });
    renderPmElecResultPanel();
}

// 대선/총리선거 공용 결과 패널 렌더러
function renderElectionResultPanel(result, panelId, applyWinner, officeLabel, rerun) {
    const panel = document.getElementById(panelId);
    if (!panel) return;
    if (!result) {
        panel.style.display = 'none';
        return;
    }
    panel.style.display = '';
    const isElectoral = result.mode === 'electoral';
    const rowHtml = (c, isWinner) => {
        const party = simState.parties.find((p) => p.id === c.partyId);
        const candidate = party ? resolveElectionCandidate(party) : null;
        const valLabel = isElectoral
            ? i18n('sim.union.35', { electors: c.electors, v: c.pct.toFixed(1) })
            : `${c.pct.toFixed(1)}%`;
        return (
            <>
                {'\n                    '}
                <div
                    style={HemiGameUI.style(
                        'display:flex;align-items:center;gap:8px;padding:6px 8px;background:' +
                            (isWinner ? 'color-mix(in srgb, var(--tno-neon) 10%, transparent)' : '#0a0c10') +
                            ';border:1px solid ' +
                            (isWinner ? 'var(--tno-neon)' : '#222') +
                            ';margin-bottom:4px;'
                    )}
                >
                    {'\n                        '}
                    <span
                        style={HemiGameUI.style(
                            'width:9px;height:9px;border-radius:50%;flex-shrink:0;background:' +
                                (party?.color || '#666') +
                                ';'
                        )}
                    ></span>
                    {'\n                        '}
                    <span
                        style={HemiGameUI.style(
                            'flex:1;color:' + (isWinner ? 'var(--tno-neon)' : '#ccc') + ';font-size:0.88rem;'
                        )}
                    >
                        {HemiGameUI.content(candidate?.name || party?.name || i18n('sim.union.36'))}{' '}
                        <span style={HemiGameUI.style('color:#666;font-size:0.78rem;')}>
                            ({presUnionPartyLabel(party)})
                        </span>
                    </span>
                    {'\n                        '}
                    <span
                        style={HemiGameUI.style(
                            'color:' + (isWinner ? 'var(--tno-neon)' : '#888') + ';font-size:0.85rem;'
                        )}
                    >
                        {HemiGameUI.content(valLabel)}
                    </span>
                    {'\n                        '}
                    {isWinner ? (
                        <span style={HemiGameUI.style('color:var(--tno-neon);font-size:0.8rem;')}>
                            {i18n('sim.union.37')}
                        </span>
                    ) : (
                        ''
                    )}
                    {'\n                    '}
                </div>
                {'\n                '}
            </>
        );
    };
    let html = (
        <div style={HemiGameUI.style('color:#666;font-size:0.78rem;margin-bottom:6px;')}>
            {HemiGameUI.content(result.round2 ? i18n('sim.union.38') : i18n('sim.union.39'))}
        </div>
    );
    html = (
        <>
            {HemiGameUI.content(html)}
            {HemiGameUI.content(
                HemiGameUI.joinViews(
                    result.round1.map((c) => rowHtml(c, !result.round2 && c.partyId === result.winnerPartyId)),
                    ''
                )
            )}
        </>
    );
    if (result.round2) {
        html = (
            <>
                {HemiGameUI.content(html)}
                {HemiGameUI.content(
                    <div style={HemiGameUI.style('color:#666;font-size:0.78rem;margin:10px 0 6px;')}>
                        {i18n('sim.union.40')}
                    </div>
                )}
            </>
        );
        html = (
            <>
                {HemiGameUI.content(html)}
                {HemiGameUI.content(
                    HemiGameUI.joinViews(
                        result.round2.map((c) => rowHtml(c, c.partyId === result.winnerPartyId)),
                        ''
                    )
                )}
            </>
        );
    }
    const winnerParty = simState.parties.find((p) => p.id === result.winnerPartyId);
    const winnerCandidate = winnerParty ? resolveElectionCandidate(winnerParty) : null;
    html = (
        <>
            {HemiGameUI.content(html)}
            {HemiGameUI.content(
                <>
                    {'\n                '}
                    <button
                        {...HemiGameUI.fields('button', {
                            ...HemiGameUI.props(HemiGameUI.bindControl('click', () => applyWinner())),
                            style: 'width:100%;margin-top:10px;background:var(--tno-neon);color:#000;border:none;padding:10px;font-family:inherit;font-size:0.95rem;cursor:pointer;letter-spacing:1px;',
                        })}
                    >
                        {'✔ '}
                        {i18n('sim.union.42', {
                            name: winnerCandidate?.name || winnerParty?.name || i18n('sim.union.41'),
                            office: officeLabel,
                        })}
                    </button>
                    {'\n                '}
                    <button
                        {...HemiGameUI.fields('button', {
                            ...HemiGameUI.props(HemiGameUI.bindControl('click', () => rerun())),
                            style: 'width:100%;margin-top:6px;background:transparent;border:1px solid var(--tno-neon);color:var(--tno-neon);padding:9px;font-family:inherit;font-size:0.9rem;cursor:pointer;',
                        })}
                    >
                        {i18n('sim.contentElecGeneral.23')}
                    </button>
                    {'\n            '}
                </>
            )}
        </>
    );
    HemiGameUI.surface(panel, html);
}

function renderPresElecResultPanel() {
    renderElectionResultPanel(
        simState.presElectionLastResult,
        'presElecResultPanel',
        applyPresidentialWinner,
        effRoleLabel('president'),
        runPresidentialElection
    );
}
function renderPmElecResultPanel() {
    renderElectionResultPanel(
        simState.pmElectionLastResult,
        'pmElecResultPanel',
        applyPmElectionWinner,
        effRoleLabel('pm'),
        runPmElection
    );
}

function applyPresidentialWinner() {
    const r = simState.presElectionLastResult;
    if(r?.perception?.voided || window.HemiKit?.mods.links?.api?.ballotBlocked?.('president',r?.perception)) return showCustomAlert(i18n('sim.integrity.frozen'));
    if (!r || r.winnerPartyId == null) return;
    const party = simState.parties.find((p) => p.id === r.winnerPartyId);
    if (!party) return;
    const candidate = resolveElectionCandidate(party);
    gameSession.send({
        type: 'election.apply',
        office: 'president',
        id: 'pe_' + Date.now(),
        date: new Date().toISOString(),
        name: candidate.name || '',
        photo: candidate.photo || '',
    });
    renderPresidentSection();
    renderCabinetDisplay();
    elecRenderRecords();
    showCustomAlert(
        i18n('sim.union.44', { name: simState.president.name || party.name, president: effRoleLabel('president') })
    );
}

function applyPmElectionWinner() {
    const r = simState.pmElectionLastResult;
    if(r?.perception?.voided || window.HemiKit?.mods.links?.api?.ballotBlocked?.('pm',r?.perception)) return showCustomAlert(i18n('sim.integrity.frozen'));
    if (!r || r.winnerPartyId == null) return;
    const party = simState.parties.find((p) => p.id === r.winnerPartyId);
    if (!party) return;
    const candidate = resolveElectionCandidate(party);
    gameSession.send({
        type: 'election.apply',
        office: 'pm',
        id: 'pe_' + Date.now(),
        date: new Date().toISOString(),
        name: candidate.name || '',
        photo: candidate.photo || '',
    });
    renderPmSection();
    renderCabinetDisplay();
    elecRenderRecords();
    showCustomAlert(i18n('sim.union.45', { name: simState.pm.name || party.name, pm: effRoleLabel('pm') }));
}

// ── 탭 전환 ────────────────────────────
function switchDispTab(tab) {
    document.querySelectorAll('.disp-tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.disp-panel').forEach((p) => p.classList.remove('active'));
    const btn = document.getElementById('dispTab' + tab.charAt(0).toUpperCase() + tab.slice(1));
    const panel = document.getElementById('dispPanel' + tab.charAt(0).toUpperCase() + tab.slice(1));
    if (btn) btn.classList.add('active');
    if (panel) panel.classList.add('active');
    requestAnimationFrame(() => {
        if (tab === 'house') {
            simulate();
            if (document.getElementById('houseViewDistrictWrap')?.style.display !== 'none')
                drawChamberDistrict('house');
        }
        if (tab === 'senate') {
            simulate();
            if (document.getElementById('senateViewDistrictWrap')?.style.display !== 'none')
                drawChamberDistrict('senate');
        }
        if (tab === 'third') {
            simulate();
            if (document.getElementById('thirdViewDistrictWrap')?.style.display !== 'none')
                drawChamberDistrict('third');
        }
        if (tab === 'cabinet') {
            renderCabinetDisplay();
        }
    });
}

// 브라우저 탭처럼 × 눌러서 탭 닫기 — 닫은 탭이 활성 탭이었으면 남은 탭 중 가장 오른쪽으로 이동
function closeDispTab(tab) {
    const btn = document.getElementById('dispTab' + tab.charAt(0).toUpperCase() + tab.slice(1));
    if (!btn) return;
    const wasActive = btn.classList.contains('active');
    btn.style.display = 'none';
    if (wasActive) {
        const visible = Array.from(document.querySelectorAll('.disp-tab-btn')).filter(
            (b) => b.style.display !== 'none'
        );
        if (visible.length > 0) {
            const last = visible[visible.length - 1];
            const targetTab = last.dataset.tab;
            if (targetTab) switchDispTab(targetTab);
        }
    }
}
