// ===== 원외정당 (의석 없는 정당) =====
// 정당>정보에서 특정 의원실에 배정(inHouse/inSenate/inThird)되어 있으면서
// 그 의원실 의석 수만 0인 정당 — 의원실별 통계 패널에 개별적으로 표시된다.
// 예전에는 이런 정당이 해당 의원실 지도에 안 잡혀서 우측 정보 패널에서 그냥 사라졌는데,
// 이제 그 자리에 "원외정당" 접기/펼치기 섹션으로 모아서 보여준다.
function toggleExtraPartiesCollapse() {
    viewState.extraPartiesCollapsed = !viewState.extraPartiesCollapsed;
    simulate();
}
function partyTotalSeats(p) {
    return (
        (p.inHouse ? p.seatsHouse || 0 : 0) +
        (p.inSenate ? p.seatsSenate || 0 : 0) +
        (p.inThird ? p.seatsThird || 0 : 0)
    );
}
function extraParliamentaryPartyList(chamber) {
    const inKey = inKeyFor(chamber);
    const seatKey = seatKeyFor(chamber);
    return livingParties().filter((p) => p.ideologyId !== IND_IDEOLOGY_ID && p[inKey] && (p[seatKey] || 0) === 0);
}

function renderExtraPartiesSection(chamber) {
    const list = extraParliamentaryPartyList(chamber);
    let h = (
        <div
            {...HemiGameUI.fields('div', {
                'data-extra-parties': '',
                ...HemiGameUI.props(HemiGameUI.bindControl('click', () => toggleExtraPartiesCollapse())),
                style: 'display:flex;align-items:center;gap:8px;margin:10px 0 6px;cursor:pointer;user-select:none;',
            })}
        >
            {'\n                '}
            <div style={HemiGameUI.style('flex:1;height:1px;background:#333;')}></div>
            {'\n                '}
            <span style={HemiGameUI.style('color:#666;font-size:0.78rem;letter-spacing:2px;white-space:nowrap;')}>
                {HemiGameUI.content(viewState.extraPartiesCollapsed ? '▶' : '▼')} {i18n('sim.extraParl.1')}
                {HemiGameUI.content(list.length)})
            </span>
            {'\n                '}
            <div style={HemiGameUI.style('flex:1;height:1px;background:#333;')}></div>
            {'\n            '}
        </div>
    );
    if (viewState.extraPartiesCollapsed || list.length === 0) return h;
    list.forEach((p) => {
        const isLogo = p.showLogoInStats ?? false;
        const photo = p.hideStatsPhoto
            ? ''
            : isLogo
              ? p.logoPhoto || p.leaderPhoto || ''
              : p.leaderPhoto || p.logoPhoto || '';
        const ideoName = ideologyName(p.ideologyId) || '';
        h = (
            <>
                {HemiGameUI.content(h)}
                {HemiGameUI.content(
                    <div className={'stat-block'} style={HemiGameUI.style('border-left-color:' + p.color + ';')}>
                        {'\n                    '}
                        <div
                            className={'dyn-row'}
                            style={HemiGameUI.style('display:flex;gap:8px;align-items:stretch;')}
                        >
                            {'\n                        '}
                            {p.hideStatsPhoto ? (
                                ''
                            ) : (
                                <div
                                    className={'leader-photo-box dyn-photo'}
                                    data-ratio={HemiGameUI.label(
                                        isLogo || (photo && photo === p.logoPhoto) ? '1' : '0.75'
                                    )}
                                    style={HemiGameUI.style(
                                        'flex-shrink:0;background:#0a0c10;border:1px solid #222;overflow:hidden;'
                                    )}
                                >
                                    {'\n                            '}
                                    {photo ? (
                                        <img
                                            {...HemiGameUI.fields('img', {
                                                src: photo,
                                                alt: '',
                                                ...HemiGameUI.props(
                                                    photo === p.logoPhoto
                                                        ? `data-logo="1" style="${logoImgStyle(p)}"`
                                                        : 'style="width:100%;height:100%;object-fit:cover;display:block;"'
                                                ),
                                            })}
                                        />
                                    ) : (
                                        ''
                                    )}
                                    {'\n                        '}
                                </div>
                            )}
                            {'\n                        '}
                            <div
                                className={'dyn-ref'}
                                style={HemiGameUI.style(
                                    'flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;'
                                )}
                            >
                                {'\n                            '}
                                <div
                                    style={HemiGameUI.style(
                                        'display:flex;justify-content:space-between;align-items:baseline;gap:6px;flex-wrap:wrap;'
                                    )}
                                >
                                    {'\n                                '}
                                    <span
                                        style={HemiGameUI.style(
                                            'font-size:1.1rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;'
                                        )}
                                    >
                                        {HemiGameUI.content(p.name)}
                                        {HemiGameUI.content(p.abbr ? ` (${p.abbr})` : '')}
                                    </span>
                                    {'\n                                '}
                                    <span style={HemiGameUI.style('flex-shrink:0;font-size:0.9rem;')}>
                                        {partyStatusBadge(p)}
                                    </span>
                                    {'\n                            '}
                                </div>
                                {'\n                            '}
                                <div style={HemiGameUI.style('color:#888;font-size:0.82rem;')}>
                                    {HemiGameUI.content(ideoName)}
                                </div>
                                {'\n                            '}
                                <div
                                    style={HemiGameUI.style(
                                        'color:#888;font-size:0.82rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;'
                                    )}
                                >
                                    {HemiGameUI.content(p.leaderName || '　')}
                                </div>
                                {'\n                        '}
                            </div>
                            {'\n                    '}
                        </div>
                        {'\n                '}
                    </div>
                )}
            </>
        );
    });
    return h;
}

// 정당 해산/활동금지 표기 뱃지 — 활동중인 정당은 표기하지 않음
function partyStatusBadge(p) {
    if (p.status === 'dissolved')
        return <span className={'party-status-badge status-dissolved'}>{i18n('sim.export.3')}</span>;
    if (p.status === 'banned')
        return <span className={'party-status-badge status-banned'}>{i18n('sim.vote.32')}</span>;
    return '';
}

// 해산되지 않은 정당 — 고르는 목록 · 입력 목록은 이것으로 만든다.
// keepIds에 든 정당은 해산됐어도 남긴다 (이미 골라 둔 값이 목록에서 사라져 엉뚱한 값으로 보이지 않게)
function livingParties(keepIds) {
    const keep = new Set((keepIds || []).filter((x) => x != null && x !== '').map(String));
    return simState.parties.filter((p) => p.status !== 'dissolved' || keep.has(String(p.id)));
}
// 해산하면 이름이 "*해산됨*"으로 바뀌므로, 정당을 구별해야 하는 곳에서는 원래 이름을 쓴다
function partyOriginalName(p) {
    return (p.status === 'dissolved' && p._nameBeforeDissolution) || p.name;
}
// 해산된 정당은 연정 · 각외협력 · 집권에서 빠진다 (파벌 단위로 들어가 있던 것도)
function dropPartyFromGovernment(p) {
    HemiElection.partyRules.dropPartyFromGovernment(p, simState.coalitions);
}

// 정당 상태 전환 — 해산되면 이름·약칭을 저장해두고 "*해산됨*"으로 고정, 의석을 모두 비움.
// 해산에서 벗어나면(활동중/활동금지) 저장해둔 원래 이름·약칭을 복원.
function updatePartyStatus(i, newStatus) {
    const p = simState.parties[i];
    if (!p) return;
    const oldStatus = p.status || 'active';
    if (oldStatus === newStatus) return;

    gameSession.send({ type: 'party.status', id: p.id, status: newStatus, label: i18n('sim.extraParl.2') });
    simulate();
    refreshUI();
    elecUpdateAllBars();
}
function togglePartyParticipation(i, f, v) {
    simState.parties[i][f] = v;
    simulate();
    refreshUI();
}
function updatePartyColorText(e, i) {
    if (isValidHex(e.value)) {
        gameSession.send({
            type: 'party.change',
            id: simState.parties[i].id,
            field: 'color',
            value: e.value.toUpperCase(),
        });
        e.nextElementSibling.value = simState.parties[i].color;
        simulate();
        refreshUI();
    }
}
function updatePartyColorPicker(e, i) {
    gameSession.send({
        type: 'party.change',
        id: simState.parties[i].id,
        field: 'color',
        value: e.value.toUpperCase(),
    });
    e.previousElementSibling.value = simState.parties[i].color;
    simulate();
}

function changeCoalition(action) {
    gameSession.send({ type: 'coalition.change', action });
}
function addCoalition() {
    changeCoalition({
        kind: 'add',
        id: 'c' + Date.now(),
        name: i18n('sim.extraParl.3'),
        label: i18n('sim.auto.23'),
    });
    refreshUI();
}
function removeCoalition(id) {
    changeCoalition({ kind: 'remove', id });
    simulate();
    refreshUI();
}
function updateCoalition(id, field, value) {
    if (field === 'leadPartyId') changeCoalition({ kind: 'lead', id, party: value });
    else changeCoalition({ kind: 'edit', id, field, value });
    simulate();
}
function updateCoalitionColorText(e, id) {
    if (!isValidHex(e.value)) return;
    updateCoalition(id, 'color', e.value.toUpperCase());
    e.nextElementSibling.value = e.value.toUpperCase();
}
function updateCoalitionColorPicker(e, id) {
    updateCoalition(id, 'color', e.value.toUpperCase());
    e.previousElementSibling.value = e.value.toUpperCase();
}
function toggleCoalitionMember(id, member, checked) {
    changeCoalition({ kind: checked ? 'assign' : 'detach', id, member, role: 'member' });
    simulate();
    refreshUI();
}
function toggleCoalitionExternalSupport(id, member, checked) {
    changeCoalition({ kind: checked ? 'assign' : 'detach', id, member, role: 'external' });
    simulate();
    refreshUI();
}
function setPartyCoalition(member, value) {
    if (value === 'solo') return setRuling('party', member);
    changeCoalition({
        kind: 'assign',
        id: value ? value.slice(2) : null,
        member,
        role: value?.[0] === 'e' ? 'external' : 'member',
    });
    simulate();
    refreshUI();
}
function setRuling(target, id) {
    changeCoalition({ kind: 'rule', target, id });
    simulate();
    refreshUI();
}
function setNoRuling() {
    changeCoalition({ kind: 'clear' });
    simulate();
    refreshUI();
}
