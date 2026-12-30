// 대선/총리선거 후보 명단 — 기준 원에 참여 중이고 활동 금지되지 않은 정당들 (무소속도 정당 탭에서
// "무소속" 항목을 추가해두었다면 다른 정당과 동일하게 후보로 출마 가능)

// ===== 후보 단일화 — 선거 전에 여러 정당의 후보를 한 명으로 합쳐 출마 =====
// candidateUnions = [{ id, name, partyIds:[...], pres: 대선·총리 선거에 적용, district: 총선 지역구에 적용,
//                      method, mix, transfer, nominee, primaryResult }]
// 한 정당은 단일화 하나에만 들어갈 수 있고, 두 정당 이상 모여야 효력이 있다.
// 단일후보 정하기(method, 1.6.8):
//   'top' 지지율 1위(기본) — 대선·총리 선거는 기준 원 지지율, 총선 지역구는 그 지역구 성향이 가장 높은 참여 정당
//   'share' 지지율 비례 분배 — 총선 지역구를 참여 정당의 전체 지지율 비율대로 나눠 맡음(각자 상대적으로 강한 지역구부터),
//           대선·총리 선거는 지지율 비례 추첨
//   'primary' 예비선거 — 경선 득표 = 참여 정당 지지(지역구 성향 · 대선은 기준 원 지지율) (100−mix)% + 일반 유권자 여론조사
//           (유동층 — 전국 지지율 × 친화도 0.5~1.5) mix% + 흔들림. 총선 지역구는 선거마다 지역구별로, 대선·총리 선거는
//           "치르기"로 한 번 정해 둔다(u.nominee — 정하기 전에는 지지율 1위)
// 결집률(transfer, %): 후보를 내지 않는 참여 정당의 표가 단일후보에게 가는 비율 (경선을 치르면 승복 효과로 +5%p).
//   총선 지역구에서 결집하지 않은 표는 단일화 밖 정당에게 득표 비율대로 흩어진다 (비례 투표는 따로)
simState.candidateUnions = [];
const unionNationalSupport = (pid, chamber) =>
    Math.max(0, Number(simState.elecStore[chamber || 'house']?.[pid]?.prob) || 0);
// 단일후보 정하는 방식 목록 — 후보 단일화와 지방선거 연대(js/vassals.js)가 함께 쓴다. 1.6.9 정치(js/politics.js)가 add로 방식을 더한다
//   kind 'top' — 지지율 1위
//   kind 'split' — 단위(지역구)들을 몫(weights(members, chamber))대로 나눠 맡음(각자 상대적으로 강한 단위부터), 대선 · 총리 선거는 몫 비례 추첨
//   kind 'pick' — 단위마다 고름: pick(members, scoreOf, ctx) → 정당 | null, 대선 · 총리 선거는 pickPres(members, chamber)
//   kind 'primary' — 예비선거
const CAND_METHODS = [
    { id: 'top', label: i18n('sim.union.1'), kind: 'top', hint: i18n('sim.union.2') },
    {
        id: 'share',
        label: i18n('sim.union.3'),
        kind: 'split',
        weights: (members, ch) => members.map((p) => unionNationalSupport(p.id, ch)),
        hint: i18n('sim.union.4'),
        localHint: i18n('sim.union.5'),
    },
    {
        id: 'primary',
        label: i18n('sim.union.6'),
        kind: 'primary',
        hint: (u) => i18n('sim.union.7', { mix: 100 - u.mix, mix2: u.mix }),
    },
];
// 몫대로 나눠 맡기 — units: 단위 id 목록, weights: 정당마다 몫, tendOf(unit, partyId): 그 단위에서의 지지
// 반환 { 단위 id: 정당 id } — 몫(최대 잔여)만큼, 참여 정당 안에서 상대적으로 강한 단위부터
function candSplitAssign(members, units, weights, tendOf) {
    return HemiElection.unions.splitAssign(members, units, weights, tendOf);
}
const candMethod = (id) => CAND_METHODS.find((m) => m.id === id) || null;
window.HemiCandMethods = {
    list: CAND_METHODS,
    find: (id) => candMethod(id) || CAND_METHODS[0],
    has: (id) => !!candMethod(id),
    add(m) {
        if (m && m.id && !candMethod(m.id))
            CAND_METHODS.splice(
                CAND_METHODS.findIndex((x) => x.kind === 'primary'),
                0,
                m
            );
    },
    hint: (m, u) => (typeof m.hint === 'function' ? m.hint(u) : m.hint || ''),
    splitAssign: candSplitAssign,
    primaryScores: (members, localShare, chamber, mix) => unionPrimaryScores(members, localShare, chamber, mix),
    nationalSupport: unionNationalSupport,
};
function cleanCandidateUnion(u) {
    const num = (v, d) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(100, Number(v))) : d);
    return {
        id: String(u.id || 'u' + gameSession.random().toString(36).slice(2, 8)),
        name: String(u.name || ''),
        partyIds: u.partyIds,
        pres: u.pres !== false,
        district: u.district !== false,
        method: candMethod(u.method) ? u.method : 'top',
        mix: num(u.mix, 50),
        transfer: num(u.transfer, 100),
        nominee: u.nominee ?? null,
        primaryResult: u.primaryResult && typeof u.primaryResult === 'object' ? u.primaryResult : null,
    };
}
const unionTransfer = (u) => HemiElection.unions.transfer(u, window.HemiCandMethods.find(u.method));
// 예비선거 득표율 { partyId: % } — localShare(p): 참여 정당 지지 안에서의 몫(0~1)
function unionPrimaryScores(members, localShare, chamber, mix) {
    return HemiElection.unions.primaryScores(
        members,
        localShare,
        chamber,
        mix,
        unionNationalSupport,
        gameSession.random
    );
}
// 나눠 맡기(split) — 지역구 키 → 후보를 내는 참여 정당 id
localState.unionShareCache = null; // 한 번의 지역구 개표(elecSimulateDistricts) 동안만 — 지역구마다 다시 계산하지 않게
function unionShareMapFor(u, chamber) {
    const M = window.HemiCandMethods.find(u.method);
    const ck = u.id + '|' + u.method + '|' + chamber;
    if (localState.unionShareCache && localState.unionShareCache[ck]) return localState.unionShareCache[ck];
    const members = candidateUnionMembers(u);
    const keys = Object.keys(simState.districtGrid[chamber] || {}).filter(
        (k) =>
            simState.districtGrid[chamber][k] &&
            (simState.districtMapMode !== 'svg' || (simState.districtSeatCounts[k]?.[chamber] || 0) > 0)
    );
    const tend = (k, pid) =>
        simState.districtMapMode === 'svg'
            ? districtTendencyValue(k, chamber, pid)
            : Number(simState.tendencyData[pid]?.[k]) || 0;
    const map = candSplitAssign(
        members,
        keys,
        M.weights ? M.weights(members, chamber) : members.map(() => 1),
        tend
    );
    if (localState.unionShareCache) localState.unionShareCache[ck] = map;
    return map;
}
// 대선 · 총리 선거의 단일후보를 정해 둔다 — 지지율 비례 추첨 또는 예비선거 (기준 원 지지율)
function runCandidateUnionNominee(id) {
    const u = simState.candidateUnions.find((x) => x.id === id);
    if (!u) return;
    const ch = simState.presElectionChamberBasis;
    const members = candidateUnionMembers(u).filter((p) => p.status !== 'banned' && p.status !== 'dissolved');
    if (members.length < 2) return;
    const result = HemiElection.unions.nominate(
        u,
        members,
        ch,
        window.HemiCandMethods.find(u.method),
        unionNationalSupport,
        typeof formatNationDate === 'function' ? formatNationDate() : '',
        gameSession.random
    );
    Object.assign(u, result);
    renderCandidateUnions();
}
function candidateUnionMembers(u) {
    return (u?.partyIds || [])
        .map((id) => simState.parties.find((p) => String(p.id) === String(id)))
        .filter(Boolean);
}
function activeCandidateUnions(scope) {
    return simState.candidateUnions.filter((u) => u[scope] && candidateUnionMembers(u).length >= 2);
}
function candidateUnionOf(partyId, scope) {
    return (
        activeCandidateUnions(scope).find((u) => u.partyIds.some((id) => String(id) === String(partyId))) || null
    );
}
function candidateUnionLabel(u) {
    return (
        u.name?.trim() ||
        candidateUnionMembers(u)
            .map((p) => p.name)
            .join(' · ')
    );
}
// 정당별 점수 표 { partyId: 값 }에 단일화를 적용 — 단일후보(정하는 방식은 위)에게 나머지 참여 정당의 점수를 결집률만큼 몰아주고 나머지는 0
// ctx: { chamber, key } — 총선 지역구의 지지율 비례 분배 · 예비선거가 어느 원 · 지역구인지 안다
// 반환: { scores, withdrawn:Set(후보를 내지 않은 정당 id) }
function applyCandidateUnions(scores, scope, ctx) {
    const chamber = ctx?.chamber || simState.presElectionChamberBasis || 'house';
    const groups = activeCandidateUnions(scope).map((union) => ({
        union,
        members: candidateUnionMembers(union),
        method: window.HemiCandMethods.find(union.method),
        assignment: () => unionShareMapFor(union, chamber),
    }));
    return HemiElection.unions.combine(
        scores,
        scope,
        { ...ctx, chamber },
        groups,
        unionNationalSupport,
        gameSession.random
    );
}
function addCandidateUnion() {
    simState.candidateUnions.push(
        cleanCandidateUnion({
            id: 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
            name: '',
            partyIds: [],
            pres: true,
            district: true,
        })
    );
    renderCandidateUnions();
}
function removeCandidateUnion(id) {
    simState.candidateUnions = simState.candidateUnions.filter((u) => u.id !== id);
    renderCandidateUnions();
}
function updateCandidateUnion(id, field, value) {
    const u = simState.candidateUnions.find((x) => x.id === id);
    if (!u) return;
    u[field] = value;
    if (field === 'method') {
        u.nominee = null;
        u.primaryResult = null;
    } // 방식을 바꾸면 정해 둔 대선 단일후보는 다시
    if (field !== 'name') renderCandidateUnions();
}
function toggleCandidateUnionParty(id, partyId, on) {
    const u = simState.candidateUnions.find((x) => x.id === id);
    if (!u) return;
    const pid = String(partyId);
    if (on) {
        // 다른 단일화에 있던 정당이면 그쪽에서 빼 온다
        simState.candidateUnions.forEach((x) => {
            x.partyIds = x.partyIds.filter((v) => String(v) !== pid);
        });
        const party = simState.parties.find((p) => String(p.id) === pid);
        if (party) u.partyIds.push(party.id);
    } else {
        u.partyIds = u.partyIds.filter((v) => String(v) !== pid);
    }
    renderCandidateUnions();
}
function renderCandidateUnions() {
    const box = document.getElementById('candidateUnionList');
    if (!box) return;
    // 없어진 정당은 목록에서 정리
    simState.candidateUnions.forEach((u) => {
        u.partyIds = u.partyIds.filter((id) => simState.parties.some((p) => String(p.id) === String(id)));
    });
    if (!simState.candidateUnions.length) {
        HemiGameUI.surface(
            box,
            <div style={HemiGameUI.style('color:#555;font-size:0.78rem;margin-bottom:6px;')}>
                {i18n('sim.union.8')}
            </div>
        );
    } else {
        HemiGameUI.surface(
            box,
            simState.candidateUnions.map((u) => {
                const members = candidateUnionMembers(u);
                const inOther = (pid) =>
                    simState.candidateUnions.some(
                        (x) => x !== u && x.partyIds.some((v) => String(v) === String(pid))
                    );
                return (
                    <>
                        {'\n                    '}
                        <div
                            className={'cand-union'}
                            style={HemiGameUI.style(
                                'border:1px solid #2a2a2a;background:#0a0c10;padding:8px;margin-bottom:8px;'
                            )}
                        >
                            {'\n                        '}
                            <div
                                style={HemiGameUI.style(
                                    'display:flex;gap:6px;align-items:center;margin-bottom:6px;'
                                )}
                            >
                                {'\n                            '}
                                <input
                                    {...HemiGameUI.fields('input', {
                                        type: 'text',
                                        value: escapeHtmlText(u.name || ''),
                                        placeholder: escapeHtmlText(i18n('sim.union.9')),
                                        style: 'flex:1;min-width:0;box-sizing:border-box;background:#000;border:1px solid #333;color:var(--tno-text);font-family:inherit;font-size:0.85rem;padding:5px 6px;',
                                        ...HemiGameUI.props(
                                            HemiGameUI.bindControl('change', (field) =>
                                                updateCandidateUnion(u.id, 'name', field.value)
                                            )
                                        ),
                                    })}
                                />
                                {'\n                            '}
                                <button
                                    {...HemiGameUI.fields('button', {
                                        ...HemiGameUI.props(
                                            HemiGameUI.bindControl('click', () => removeCandidateUnion(u.id))
                                        ),
                                        style: 'background:transparent;border:1px solid #663333;color:#cc6666;font-family:inherit;font-size:0.75rem;padding:4px 8px;cursor:pointer;white-space:nowrap;',
                                    })}
                                >
                                    {i18n('sim.union.10')}
                                </button>
                                {'\n                        '}
                            </div>
                            {'\n                        '}
                            <div
                                style={HemiGameUI.style(
                                    'display:flex;flex-wrap:wrap;gap:4px 10px;margin-bottom:6px;'
                                )}
                            >
                                {'\n                            '}
                                {livingParties(u.partyIds).map((p) => {
                                    const on = u.partyIds.some((v) => String(v) === String(p.id));
                                    return (
                                        <label
                                            style={HemiGameUI.style(
                                                'display:flex;align-items:center;gap:4px;font-size:0.8rem;color:' +
                                                    (on ? 'var(--tno-text)' : '#777') +
                                                    ';cursor:pointer;'
                                            )}
                                            title={HemiGameUI.label(
                                                inOther(p.id) ? escapeHtmlText(i18n('sim.union.11')) : ''
                                            )}
                                        >
                                            {'\n                                    '}
                                            <input
                                                {...HemiGameUI.fields('input', {
                                                    type: 'checkbox',
                                                    ...HemiGameUI.props(on ? 'checked' : ''),
                                                    ...HemiGameUI.props(
                                                        HemiGameUI.bindControl('change', (field) =>
                                                            toggleCandidateUnionParty(u.id, p.id, field.checked)
                                                        )
                                                    ),
                                                })}
                                            />
                                            {'\n                                    '}
                                            <span
                                                style={HemiGameUI.style(
                                                    'width:8px;height:8px;border-radius:50%;background:' +
                                                        p.color +
                                                        ';flex-shrink:0;'
                                                )}
                                            ></span>
                                            {p.name}
                                            {inOther(p.id) ? (
                                                <>
                                                    {' '}
                                                    <span style={HemiGameUI.style('color:#555;')}>*</span>
                                                </>
                                            ) : (
                                                ''
                                            )}
                                            {'\n                                '}
                                        </label>
                                    );
                                })}
                                {'\n                        '}
                            </div>
                            {'\n                        '}
                            <div
                                style={HemiGameUI.style(
                                    'display:flex;flex-wrap:wrap;gap:4px 12px;font-size:0.78rem;color:#888;'
                                )}
                            >
                                {'\n                            '}
                                <label
                                    style={HemiGameUI.style(
                                        'display:flex;align-items:center;gap:4px;cursor:pointer;'
                                    )}
                                >
                                    <input
                                        {...HemiGameUI.fields('input', {
                                            type: 'checkbox',
                                            ...HemiGameUI.props(u.pres ? 'checked' : ''),
                                            ...HemiGameUI.props(
                                                HemiGameUI.bindControl('change', (field) =>
                                                    updateCandidateUnion(u.id, 'pres', field.checked)
                                                )
                                            ),
                                        })}
                                    />{' '}
                                    {i18n('sim.union.12')}
                                </label>
                                {'\n                            '}
                                <label
                                    style={HemiGameUI.style(
                                        'display:flex;align-items:center;gap:4px;cursor:pointer;'
                                    )}
                                >
                                    <input
                                        {...HemiGameUI.fields('input', {
                                            type: 'checkbox',
                                            ...HemiGameUI.props(u.district ? 'checked' : ''),
                                            ...HemiGameUI.props(
                                                HemiGameUI.bindControl('change', (field) =>
                                                    updateCandidateUnion(u.id, 'district', field.checked)
                                                )
                                            ),
                                        })}
                                    />{' '}
                                    {i18n('sim.union.13')}
                                </label>
                                {'\n                        '}
                            </div>
                            {'\n                        '}
                            {candidateUnionMethodHtml(u, members)}
                            {'\n                        '}
                            {members.length < 2 ? (
                                <div style={HemiGameUI.style('color:#886644;font-size:0.72rem;margin-top:4px;')}>
                                    {i18n('sim.union.14')}
                                </div>
                            ) : (
                                ''
                            )}
                            {'\n                    '}
                        </div>
                    </>
                );
            })
        );
    }
    renderElectionCandidatesConfig();
}

// 단일후보 정하는 방식 · 경선 비율 · 결집률, 대선 · 총리 선거 단일후보 (1.6.8)
function candidateUnionMethodHtml(u, members) {
    const H = window.HemiCandMethods;
    const M = H.find(u.method);
    const m = M.id;
    const btn = (x) => (
        <button
            {...HemiGameUI.fields('button', {
                type: 'button',
                class: 'system-radio-btn ' + (m === x.id ? 'active' : ''),
                ...HemiGameUI.props(
                    HemiGameUI.bindControl('click', () => updateCandidateUnion(u.id, 'method', x.id))
                ),
            })}
        >
            {HemiGameUI.content(x.label)}
        </button>
    );
    const numIn = (field, val) => (
        <input
            {...HemiGameUI.fields('input', {
                type: 'number',
                min: '0',
                max: '100',
                value: val,
                style: 'width:4.5em;box-sizing:border-box;background:#000;border:1px solid #333;color:var(--tno-text);font-family:inherit;font-size:0.8rem;padding:3px 4px;',
                ...HemiGameUI.props(
                    HemiGameUI.bindControl('change', (input) =>
                        updateCandidateUnion(u.id, field, Math.max(0, Math.min(100, parseFloat(input.value) || 0)))
                    )
                ),
            })}
        />
    );
    const nom = members.find((p) => String(p.id) === String(u.nominee));
    const res =
        u.primaryResult && nom
            ? Object.entries(u.primaryResult.scores || {})
                  .sort((a, b) => b[1] - a[1])
                  .map(
                      ([pid, v]) =>
                          `${escapeHtmlText(simState.parties.find((p) => String(p.id) === String(pid))?.name || '?')} ${v}%`
                  )
                  .join(' · ')
            : '';
    const action =
        M.kind === 'primary'
            ? nom
                ? i18n('sim.union.15')
                : i18n('sim.union.16')
            : M.kind === 'split'
              ? nom
                  ? i18n('sim.union.17')
                  : i18n('sim.union.18')
              : nom
                ? i18n('sim.union.19')
                : i18n('sim.union.20');
    const presBox =
        u.pres && M.kind !== 'top' && members.length >= 2 ? (
            <>
                {'\n                '}
                <div
                    style={HemiGameUI.style(
                        'display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:6px;font-size:0.78rem;color:#888;'
                    )}
                >
                    {'\n                    '}
                    <span>
                        {i18n('sim.union.21')}{' '}
                        {nom ? (
                            <>
                                <b style={HemiGameUI.style('color:var(--tno-text);')}>{nom.name}</b>
                                {HemiGameUI.content(
                                    res
                                        ? ` (${M.kind === 'primary' ? escapeHtmlText(i18n('sim.union.22')) : escapeHtmlText(i18n('sim.union.23'))} ${res})`
                                        : ''
                                )}
                            </>
                        ) : (
                            escapeHtmlText(i18n('sim.union.24'))
                        )}
                    </span>
                    {'\n                    '}
                    <button
                        {...HemiGameUI.fields('button', {
                            type: 'button',
                            ...HemiGameUI.props(
                                HemiGameUI.bindControl('click', () => runCandidateUnionNominee(u.id))
                            ),
                            style: 'background:transparent;border:1px solid #444;color:var(--tno-text);font-family:inherit;font-size:0.75rem;padding:3px 8px;cursor:pointer;',
                        })}
                    >
                        {HemiGameUI.content(action)}
                    </button>
                    {'\n                '}
                </div>
            </>
        ) : (
            ''
        );
    return (
        <>
            {'\n                '}
            <div style={HemiGameUI.style('margin-top:8px;font-size:0.78rem;color:#888;')}>
                {i18n('sim.union.25')}
            </div>
            {'\n                '}
            <div className={'system-radio-group'} style={HemiGameUI.style('margin:4px 0;flex-wrap:wrap;')}>
                {HemiGameUI.joinViews(H.list.map(btn), '')}
            </div>
            {'\n                '}
            <div
                style={HemiGameUI.style(
                    'display:flex;flex-wrap:wrap;gap:4px 14px;align-items:center;font-size:0.78rem;color:#888;'
                )}
            >
                {'\n                    '}
                {M.kind === 'primary' ? (
                    <label style={HemiGameUI.style('display:flex;align-items:center;gap:4px;')}>
                        {i18n('sim.union.26')} {numIn('mix', u.mix)}%
                    </label>
                ) : (
                    ''
                )}
                {'\n                    '}
                <label style={HemiGameUI.style('display:flex;align-items:center;gap:4px;')}>
                    {i18n('sim.union.27')} {numIn('transfer', u.transfer)}%
                </label>
                {'\n                '}
            </div>
            {'\n                '}
            <div style={HemiGameUI.style('color:#666;font-size:0.72rem;margin-top:4px;line-height:1.5;')}>
                {H.hint(M, u)} {i18n('sim.union.28')}
            </div>
            {'\n                '}
            {presBox}
        </>
    );
}
