// ===== 1.6.9 — 정치: 후보 선출 방법 · 공동교섭단체 · 정권 상태에 따른 부정선거 =====
// 1.6.9 미리보기(예전 teaser69pol)에서 본 게임으로 옮겨 왔다.
// main.html은 경제(js/economycharts.js · js/economy.js) 다음에 이 파일을 읽는다.
//
//   - 후보 선출 방법 더하기 — 후보 단일화(선거 › 후보)와 지방선거 연대(선거 › 지방선거)가 함께 쓰는 방식 목록(js/main.js의 HemiCandMethods)에:
//       동일 후보수 분배(참여 정당이 같은 수씩 나눠 맡음) · 의석수 비례 분배(지금 의석 비율대로) · 현직 우선(그 지역구를 가진 정당이 다시) · 추첨
//     (지지율 1위 · 지지율 비례 분배 · 예비선거는 본 게임에 이미 있음)
//   - 공동교섭단체 — 의회 › 집권과 연정 아래에서 교섭단체 기준(위키 틀과 같은 값)에 못 미치는 정당들이 함께 교섭단체를 이룬다.
//     기준을 넘기면 성립, 위키 틀에서 비교섭단체 대신 그 정당들로 보이고 "…이라는 공동교섭단체로 활동함" 각주가 붙는다
/* global parties, seatKeyFor, chamberList, chamberDisplayName, districtEffectiveBreakdown, president, pm, electionKind,
   getAppState, setAppState, escapeHtmlText, IND_IDEOLOGY_ID */
(function () {
    'use strict';
    const root = document.documentElement;
    const H = window.HemiCandMethods;
    const esc = (s) => (typeof escapeHtmlText === 'function' ? escapeHtmlText(String(s ?? '')) : String(s ?? ''));
    const partyById = (id) => simState.parties.find((p) => String(p.id) === String(id)) || null;
    const seatsIn = (p, ch) => Number(p?.[seatKeyFor(ch || 'house')]) || 0;

    // ================= 후보 선출 방법 =================
    if (H) {
        // 그 지역구(들)를 지금 가진 참여 정당 — 지난 선거 당선 의석이 가장 많은 쪽
        const holderOf = (members, ch, keys) => {
            let br = null;
            try {
                br = districtEffectiveBreakdown(ch || 'house') || {};
            } catch (e) {
                br = {};
            }
            let best = null,
                bestN = 0;
            members.forEach((p) => {
                const n = (keys || []).reduce((a, k) => a + (Number(br[k]?.[p.id]) || 0), 0);
                if (n > bestN) {
                    best = p;
                    bestN = n;
                }
            });
            return best;
        };
        H.add({
            id: 'equal',
            label: i18n('sim.politics.1'),
            kind: 'split',
            weights: (members) => members.map(() => 1),
            hint: i18n('sim.politics.2'),
            localHint: i18n('sim.politics.3'),
        });
        H.add({
            id: 'seats',
            label: i18n('sim.politics.4'),
            kind: 'split',
            weights: (members, ch) => members.map((p) => seatsIn(p, ch)),
            hint: i18n('sim.politics.5'),
            localHint: i18n('sim.politics.6'),
        });
        H.add({
            id: 'incumbent',
            label: i18n('sim.politics.7'),
            kind: 'pick',
            pick: (members, scoreOf, ctx) =>
                holderOf(members, ctx.chamber, ctx.keys || (ctx.key != null ? [ctx.key] : [])),
            pickPres: (members) => {
                const holder =
                    typeof viewState.electionKind !== 'undefined' && viewState.electionKind === 'pm'
                        ? simState.pm
                        : simState.president;
                return members.find((p) => holder && String(p.id) === String(holder.partyId)) || null;
            },
            hint: i18n('sim.politics.8'),
            localHint: i18n('sim.politics.9'),
        });
        H.add({
            id: 'lottery',
            label: i18n('sim.politics.10'),
            kind: 'pick',
            pick: (members) => members[Math.floor(gameSession.random() * members.length)] || null,
            pickPres: (members) => members[Math.floor(gameSession.random() * members.length)] || null,
            hint: i18n('sim.politics.11'),
            localHint: i18n('sim.politics.12'),
        });
    }

    // ================= 공동교섭단체 =================
    // groups = [{ id, name, partyIds:[pid], chamber }] — 교섭단체 기준은 위키 틀의 "교섭단체 기준"(window.HemiHistory.wiki.groupMin)과 같은 값
    let groups = [];
    const DEFAULT_MIN = 20;
    const minSeats = () => Math.max(0, Number(window.HemiHistory?.wiki?.groupMin) || 0);
    const isInd = (p) => p && typeof IND_IDEOLOGY_ID !== 'undefined' && p.ideologyId === IND_IDEOLOGY_ID;
    const clean = (list) =>
        (Array.isArray(list) ? list : [])
            .filter((g) => g && g.id)
            .map((g) => ({
                id: String(g.id),
                name: String(g.name || '').slice(0, 40),
                partyIds: (Array.isArray(g.partyIds) ? g.partyIds : []).map(String),
                chamber: ['house', 'senate', 'third'].includes(g.chamber) ? g.chamber : 'house',
            }));
    const membersOf = (g) =>
        g.partyIds.map(partyById).filter((p) => p && p.status !== 'banned' && p.status !== 'dissolved');
    const groupName = (g) =>
        g.name.trim() ||
        membersOf(g)
            .map((p) => p.name)
            .join(' · ') ||
        i18n('sim.help.14');
    const groupSeats = (g, ch) => membersOf(g).reduce((a, p) => a + seatsIn(p, ch || g.chamber), 0);
    const isValid = (g, ch) =>
        membersOf(g).length >= 2 &&
        (ch || g.chamber) === g.chamber &&
        groupSeats(g, ch) >= Math.max(1, minSeats());
    window.HemiJointGroups = {
        // 기준을 넘긴 공동교섭단체 — 위키 틀(js/history.js)이 쓴다
        validGroups: (ch) =>
            groups
                .filter((g) => isValid(g, ch))
                .map((g) => ({ id: g.id, name: groupName(g), parties: membersOf(g), seats: groupSeats(g, ch) })),
        groupOf: (pid, ch) => {
            const g = groups.find((x) => isValid(x, ch) && x.partyIds.includes(String(pid)));
            return g ? { id: g.id, name: groupName(g) } : null;
        },
        get groups() {
            return groups;
        },
    };

    const origGet = window.getAppState;
    window.getAppState = function () {
        const st = origGet.apply(this, arguments);
        if (st && typeof st === 'object')
            st.jointGroups = { groups: groups.map((g) => ({ ...g, partyIds: g.partyIds.slice() })) };
        return st;
    };
    const origSet = window.setAppState;
    window.setAppState = function (state) {
        const r = origSet.apply(this, arguments);
        groups = clean(state && state.jointGroups && state.jointGroups.groups);
        render();
        return r;
    };

    function el(html) {
        return HemiGameUI.firstNode(html);
    }
    function host() {
        let box = document.getElementById('econJointGroups');
        const parent = document.getElementById('contentCoalition');
        if (!box && parent) {
            box = el(<div id={'econJointGroups'} className={'jg-box'}></div>);
            parent.appendChild(box);
        }
        return box;
    }
    function render() {
        const box = host();
        if (!box) return;
        const chs = typeof chamberList === 'function' ? chamberList() : ['house'];
        const min = minSeats();
        const chName = (ch) => (typeof chamberDisplayName === 'function' ? chamberDisplayName(ch) : ch);
        const used = (g, pid) =>
            groups.some((x) => x !== g && x.chamber === g.chamber && x.partyIds.includes(String(pid)));
        // 교섭단체 현황 (첫 번째 원 — 양원이면 하원)
        const ch0 = chs[0] || 'house';
        const live = simState.parties.filter((p) => seatsIn(p, ch0) > 0 && p.status !== 'dissolved' && !isInd(p));
        const inValid = new Set(groups.filter((g) => isValid(g, ch0)).flatMap((g) => g.partyIds));
        const solo =
            min > 0
                ? live.filter((p) => seatsIn(p, ch0) >= min && !inValid.has(String(p.id)))
                : live.filter((p) => !inValid.has(String(p.id)));
        const minor = min > 0 ? live.filter((p) => seatsIn(p, ch0) < min && !inValid.has(String(p.id))) : [];
        const dot = (c) => <span className={'jg-dot'} style={HemiGameUI.style('background:' + esc(c))}></span>;
        HemiGameUI.surface(
            box,
            <>
                {'\n            '}
                <div className={'jg-head'}>
                    <span>{i18n('sim.politics.13')}</span>
                </div>
                {'\n            '}
                <div className={'jg-dim'}>{i18n('sim.politics.14')}</div>
                {'\n            '}
                <div className={'jg-row'}>
                    <span className={'jg-dim'}>{i18n('sim.history.117')}</span>
                    <input
                        type={'number'}
                        min={'0'}
                        className={'jg-num'}
                        data-act={'min'}
                        defaultValue={HemiGameUI.label(min)}
                    />
                    <span className={'jg-dim'}>
                        {i18n('sim.party.11')} {HemiGameUI.content(min ? '' : esc(i18n('sim.politics.15')))}
                    </span>
                    {'\n                '}
                    {min ? (
                        ''
                    ) : (
                        <button type={'button'} className={'jg-btn'} data-act={'min20'}>
                            {HemiGameUI.content(DEFAULT_MIN)}
                            {i18n('sim.politics.16')}
                        </button>
                    )}
                </div>
                {'\n            '}
                {groups.map((g) => {
                    const ms = membersOf(g),
                        seats = groupSeats(g),
                        ok = isValid(g);
                    const cand = simState.parties.filter(
                        (p) => seatsIn(p, g.chamber) > 0 && p.status !== 'dissolved' && p.status !== 'banned'
                    );
                    return (
                        <div className={HemiGameUI.label('jg-card' + (ok ? ' jg-ok' : ''))} data-id={g.id}>
                            {'\n                    '}
                            <div className={'jg-row'}>
                                <input
                                    type={'text'}
                                    data-f={'name'}
                                    defaultValue={g.name}
                                    maxLength={'40'}
                                    placeholder={i18n('sim.politics.17')}
                                />
                                {'\n                        '}
                                {chs.length > 1 ? (
                                    <select data-f={'chamber'}>
                                        {chs.map((c) => (
                                            <option
                                                {...HemiGameUI.fields('option', {
                                                    value: c,
                                                    ...HemiGameUI.props(c === g.chamber ? 'selected' : ''),
                                                })}
                                            >
                                                {chName(c)}
                                            </option>
                                        ))}
                                    </select>
                                ) : (
                                    ''
                                )}
                                {'\n                        '}
                                <button
                                    data-ic={''}
                                    type={'button'}
                                    className={'jg-btn'}
                                    data-act={'del'}
                                    title={i18n('sim.politics.18')}
                                >
                                    ✕
                                </button>
                            </div>
                            {'\n                    '}
                            <div className={'jg-parties'}>
                                {HemiGameUI.content(
                                    cand.map((p) => (
                                        <label
                                            className={HemiGameUI.label(
                                                'jg-party' + (used(g, p.id) ? ' jg-off' : '')
                                            )}
                                        >
                                            <input
                                                {...HemiGameUI.fields('input', {
                                                    type: 'checkbox',
                                                    'data-p': esc(p.id),
                                                    ...HemiGameUI.props(
                                                        g.partyIds.includes(String(p.id)) ? 'checked' : ''
                                                    ),
                                                    ...HemiGameUI.props(used(g, p.id) ? 'disabled' : ''),
                                                })}
                                            />
                                            {dot(p.color)}
                                            {p.name}{' '}
                                            <span className={'jg-dim'}>
                                                {HemiGameUI.content(seatsIn(p, g.chamber))}
                                                {i18n('sim.party.11')}
                                            </span>
                                        </label>
                                    )) || <span className={'jg-dim'}>{i18n('sim.politics.19')}</span>
                                )}
                            </div>
                            {'\n                    '}
                            <div className={'jg-status'}>
                                {HemiGameUI.content(
                                    ms.length < 2
                                        ? esc(i18n('sim.vassals.93'))
                                        : ok
                                          ? i18n('sim.politics.20', {
                                                groupName: esc(groupName(g)),
                                                seats,
                                                v: Math.max(1, min),
                                            })
                                          : esc(i18n('sim.politics.21', { seats, v: Math.max(1, min) }))
                                )}
                            </div>
                            {'\n                '}
                        </div>
                    );
                })}
                {'\n            '}
                <button type={'button'} className={'jg-add'} data-act={'add'}>
                    {i18n('sim.politics.22')}
                </button>
                {'\n            '}
                <div className={'jg-sum'}>
                    {'\n                '}
                    <div className={'jg-sum-title'}>
                        {i18n('sim.politics.23')} {chName(ch0)}
                    </div>
                    {'\n                '}
                    {solo.map((p) => (
                        <div className={'jg-line'}>
                            {dot(p.color)}
                            {p.name}{' '}
                            <span className={'jg-dim'}>
                                {HemiGameUI.content(seatsIn(p, ch0))}
                                {i18n('sim.party.11')}
                            </span>
                        </div>
                    ))}
                    {'\n                '}
                    {groups
                        .filter((g) => isValid(g, ch0))
                        .map((g) => (
                            <div className={'jg-line'}>
                                {HemiGameUI.content(
                                    HemiGameUI.joinViews(
                                        membersOf(g).map((p) => dot(p.color)),
                                        ''
                                    )
                                )}
                                {groupName(g)}{' '}
                                <span className={'jg-dim'}>
                                    {i18n('sim.politics.24')} {HemiGameUI.content(groupSeats(g, ch0))}
                                    {i18n('sim.party.11')}
                                </span>
                            </div>
                        ))}
                    {'\n                '}
                    {minor.length ? (
                        <div className={'jg-line jg-dim'}>
                            {i18n('sim.politics.25')}{' '}
                            {HemiGameUI.content(
                                minor
                                    .map((p) =>
                                        i18n('sim.politics.26', { name: esc(p.name), ch0: seatsIn(p, ch0) })
                                    )
                                    .join(', ')
                            )}
                        </div>
                    ) : (
                        ''
                    )}
                    {'\n            '}
                </div>
            </>
        );
        const minIn = box.querySelector('[data-act="min"]');
        const setMin = (v) => {
            if (window.HemiHistory && window.HemiHistory.wiki)
                window.HemiHistory.wiki.groupMin = Math.max(0, Number(v) || 0);
            render();
        };
        minIn.onchange = () => setMin(minIn.value);
        box.querySelector('[data-act="min20"]')?.addEventListener('click', () => setMin(DEFAULT_MIN));
        box.querySelector('[data-act="add"]').onclick = () => {
            groups.push({
                id: 'jg' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
                name: '',
                partyIds: [],
                chamber: chs[0] || 'house',
            });
            render();
        };
        box.querySelectorAll('.jg-card').forEach((card) => {
            const g = groups.find((x) => x.id === card.dataset.id);
            if (!g) return;
            card.querySelector('[data-act="del"]').onclick = () => {
                groups = groups.filter((x) => x !== g);
                render();
            };
            card.querySelector('[data-f="name"]').onchange = (e) => {
                g.name = e.target.value;
                render();
            };
            const sel = card.querySelector('[data-f="chamber"]');
            if (sel)
                sel.onchange = () => {
                    g.chamber = sel.value;
                    g.partyIds = [];
                    render();
                };
            card.querySelectorAll('[data-p]').forEach((c) => {
                c.onchange = () => {
                    const pid = String(c.dataset.p);
                    g.partyIds = c.checked
                        ? [...new Set([...g.partyIds, pid])]
                        : g.partyIds.filter((x) => x !== pid);
                    render();
                };
            });
        });
    }
    // 연정 화면을 다시 그릴 때 · 탭을 열 때 함께
    const origRC = window.renderCoalitions;
    if (typeof origRC === 'function')
        window.renderCoalitions = function () {
            const r = origRC.apply(this, arguments);
            render();
            return r;
        };
    const origSwitch = window.switchSubTab;
    window.switchSubTab = function (main, sub) {
        const r = origSwitch.apply(this, arguments);
        if (main === 'setup' && sub === 'coalition') render();
        return r;
    };

    const style = document.createElement('style');
    style.textContent = `
        .jg-box { margin-top: 14px; border-top: 1px dashed #333; padding-top: 10px; }
        .jg-head { display: flex; align-items: center; gap: 8px; color: var(--tno-neon); font-size: .95rem; margin-bottom: 4px; }
        .jg-badge { font-size: .65rem; padding: 1px 6px; border: 1px solid currentColor; opacity: .7; }
        .jg-dim { color: #777; font-size: .76rem; line-height: 1.5; }
        .jg-row { display: flex; align-items: center; gap: 6px; margin: 6px 0; flex-wrap: wrap; }
        .jg-row { flex-wrap: nowrap; }
        .jg-row input[type=text] { flex: 1 1 auto; min-width: 0; width: auto !important; }
        .jg-row select { flex: 0 0 auto; width: auto !important; max-width: 40%; }
        .jg-row .jg-btn { flex: 0 0 auto; }
        .jg-num { flex: 0 0 auto; width: 5em !important; }
        .jg-card { border: 1px solid #333; padding: 8px; margin: 8px 0; border-left: 3px solid #555; }
        .jg-card.jg-ok { border-left-color: #3fbf7f; }
        .jg-parties { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: .82rem; margin: 6px 0; }
        .jg-party { display: inline-flex; align-items: center; gap: 4px; cursor: pointer; }
        .jg-party.jg-off { opacity: .4; cursor: not-allowed; }
        .jg-dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 3px; }
        .jg-status { font-size: .8rem; color: #aaa; }
        .jg-ok .jg-status { color: #3fbf7f; }
        .jg-btn, .jg-add { cursor: pointer; font-family: inherit; background: transparent; border: 1px solid #555; color: #ccc; padding: 4px 10px; font-size: .78rem; }
        .jg-add { width: 100%; margin: 4px 0 8px; }
        .jg-sum { border: 1px solid #2a2a2a; padding: 8px; background: rgba(255,255,255,.02); }
        .jg-sum-title { font-size: .82rem; color: #aaa; margin-bottom: 4px; }
        .jg-line { font-size: .8rem; color: #ccc; padding: 2px 0; }
        html[data-theme-family="modern"] .jg-box { border-top-color: var(--m-border); }
        html[data-theme-family="modern"] .jg-head { color: var(--m-text); font-weight: 600; }
        html[data-theme-family="modern"] .jg-dim { color: var(--m-text-3); }
        html[data-theme-family="modern"] .jg-card { border: 1px solid var(--m-border); border-left: 3px solid var(--m-border-strong); border-radius: var(--m-radius, 10px); background: var(--m-surface-2); }
        html[data-theme-family="modern"] .jg-card.jg-ok { border-left-color: #2e9e64; }
        html[data-theme-family="modern"] .jg-status, html[data-theme-family="modern"] .jg-line, html[data-theme-family="modern"] .jg-sum-title { color: var(--m-text-2); }
        html[data-theme-family="modern"] .jg-btn, html[data-theme-family="modern"] .jg-add { border: 1px solid var(--m-border-strong); border-radius: var(--m-radius-sm, 8px); color: var(--m-text); }
        html[data-theme-family="modern"] .jg-sum { border: 1px solid var(--m-border); border-radius: var(--m-radius, 10px); background: var(--m-surface); }
    `;
    document.head.appendChild(style);
    window.addEventListener('load', () => setTimeout(render, 0));
})();

// ===== 1.6.9 — 정권 상태에 따른 부정선거 =====
// 발각 확률과 발각 뒤 조치가 정권 상태에 따라 달라진다 (js/main.js의 개표가 window.HemiFraudRegime을 부름):
//   일반(민주 · 입헌군주제) — 그대로 (발각되면 활동 금지)
//   계엄령 — 정부 · 여당 쪽 ×0.5, 발각돼도 금지 대신 지지율 20% 하락 / 야당 ×1.5, 발각되면 금지 + 지지율 절반
//   전제군주정 — 왕당파(군주를 지지하는 정당) ×0.3, 발각돼도 금지 대신 "왕실 스캔들"(왕당파 지지율 25% 하락 → 혁명 확률 상승) / 야당 ×1.5, 금지 + 지지율 절반
//   군정 — 선거는 원래 중단, "관제 선거"를 허용하면 치를 수 있음: 군부 쪽 정당 ×0.2, 발각돼도 금지 대신 지지율 15% 하락 / 야당 ×1.5, 강제 해산(금지) + 지지율 절반
/* global parties, coalitions, elecStore, emergencyPowers, chamberList, getAppState, setAppState, escapeHtmlText */
(function () {
    'use strict';
    const root = document.documentElement;
    const esc = (s) => (typeof escapeHtmlText === 'function' ? escapeHtmlText(String(s ?? '')) : String(s ?? ''));
    let managed = false; // 군정 관제 선거 허용
    const isGov = (p) =>
        !!p &&
        (p.isRuling ||
            (typeof simState.coalitions !== 'undefined' &&
                simState.coalitions.some(
                    (c) => c.isRuling && (c.members || []).some((id) => String(id) === String(p.id))
                )));
    function regime() {
        if (window.HemiCoup && window.HemiCoup.junta) return 'junta';
        const m = window.HemiRoyal && window.HemiRoyal.monarchy;
        if (m && m.kind === 'absolute') return 'absolute';
        if (typeof simState.emergencyPowers !== 'undefined' && simState.emergencyPowers?.martialLaw?.active)
            return 'martial';
        return 'normal';
    }
    // 정권 쪽 정당인가
    function onSide(p, r) {
        if (!p) return false;
        if (r === 'absolute') {
            const m = window.HemiRoyal.monarchy;
            const c = (window.HemiRoyal.dynasties || [])
                .flatMap((d) => d.claimants || [])
                .find((x) => String(x.id) === String(m.claimantId));
            return (c && (c.partyIds || []).some((id) => String(id) === String(p.id))) || isGov(p);
        }
        if (r === 'junta')
            return (window.HemiCoup.military || []).some((m) => String(m.partyId) === String(p.id)) || isGov(p);
        if (r === 'martial') return isGov(p);
        return false;
    }
    const RULES = {
        normal: null,
        martial: {
            name: i18n('sim.core.46'),
            side: 0.5,
            opp: 1.5,
            sideCut: 0.8,
            sideText: i18n('sim.politics.27'),
            sideLabel: i18n('sim.politics.28'),
        },
        absolute: {
            name: i18n('sim.royal.60'),
            side: 0.3,
            opp: 1.5,
            sideCut: 0.75,
            sideText: i18n('sim.politics.29'),
            sideLabel: i18n('sim.politics.30'),
        },
        junta: {
            name: i18n('sim.politics.31'),
            side: 0.2,
            opp: 1.5,
            sideCut: 0.85,
            sideText: i18n('sim.politics.32'),
            sideLabel: i18n('sim.politics.33'),
        },
    };
    const OPP_TEXT = {
        martial: i18n('sim.politics.34'),
        absolute: i18n('sim.politics.35'),
        junta: i18n('sim.politics.36'),
    };
    function cutSupport(pid, factor) {
        (typeof chamberList === 'function' ? chamberList() : ['house']).forEach((ch) => {
            const st = simState.elecStore?.[ch]?.[pid];
            if (st) st.prob = Math.round(Math.min(100, (Number(st.prob) || 0) * factor) * 10) / 10;
        });
    }
    window.HemiFraudRegime = {
        regime,
        catchChance(p, base) {
            const r = regime(),
                R = RULES[r];
            if (!R) return base;
            return Math.max(0, Math.min(100, Math.round(base * (onSide(p, r) ? R.side : R.opp))));
        },
        punish(p) {
            const r = regime(),
                R = RULES[r];
            if (!R) return { ban: true, text: i18n('sim.vote.32') };
            if (onSide(p, r)) {
                cutSupport(p.id, R.sideCut);
                return { ban: false, text: R.sideText };
            }
            cutSupport(p.id, 0.5);
            return { ban: true, text: OPP_TEXT[r] };
        },
        managedElections: () => managed && !!(window.HemiCoup && window.HemiCoup.junta),
        get managed() {
            return managed;
        },
    };

    const origGet = window.getAppState;
    window.getAppState = function () {
        const st = origGet.apply(this, arguments);
        if (st && typeof st === 'object') st.fraudRegime = { managed };
        return st;
    };
    const origSet = window.setAppState;
    window.setAppState = function (state) {
        const r = origSet.apply(this, arguments);
        managed = !!(state && state.fraudRegime && state.fraudRegime.managed);
        return r;
    };

    function el(html) {
        return HemiGameUI.firstNode(html);
    }
    // 선거 › ⚠ — 지금 정권 상태와 정당마다 실제 발각 확률
    function renderBanner() {
        const host = document.getElementById('contentFraud');
        if (!host) return;
        let box = document.getElementById('econFraudRegime');
        if (!box) {
            box = el(<div id={'econFraudRegime'} className={'fr-box'}></div>);
            host.insertBefore(box, document.getElementById('fraudPartyList'));
        }
        const r = regime(),
            R = RULES[r];
        const tries = simState.parties.filter((p) => p.fraudAttempt);
        HemiGameUI.surface(
            box,
            !R ? (
                <>
                    <div className={'fr-head'}>{i18n('sim.politics.37')}</div>
                    <div className={'fr-dim'}>{i18n('sim.politics.38')}</div>
                </>
            ) : (
                <>
                    <div className={'fr-head'}>
                        {i18n('sim.politics.39')} {R.name}
                    </div>
                    {'\n               '}
                    <div className={'fr-dim'}>
                        {R.sideLabel} {i18n('sim.politics.40')}
                        {HemiGameUI.content(R.side)} {i18n('sim.politics.41')} {R.sideText}
                        <br />
                        {i18n('sim.politics.42')}
                        {HemiGameUI.content(R.opp)} {i18n('sim.politics.41')} {OPP_TEXT[r]}
                    </div>
                    {'\n               '}
                    {tries.length ? (
                        <div className={'fr-list'}>
                            {tries.map((p) => {
                                const base = p.fraudAttempt.catchChance ?? 0,
                                    eff = window.HemiFraudRegime.catchChance(p, base);
                                return (
                                    <div>
                                        {p.name}{' '}
                                        <span className={'fr-dim'}>
                                            {HemiGameUI.content(
                                                onSide(p, r) ? esc(R.sideLabel) : esc(i18n('sim.district.164'))
                                            )}
                                        </span>{' '}
                                        {i18n('sim.politics.43')} <b>{HemiGameUI.content(eff)}%</b>{' '}
                                        <span className={'fr-dim'}>
                                            {i18n('sim.politics.44')} {HemiGameUI.content(base)}%)
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        ''
                    )}
                </>
            )
        );
    }
    const origRF = window.renderFraudTab;
    if (typeof origRF === 'function')
        window.renderFraudTab = function () {
            const res = origRF.apply(this, arguments);
            try {
                renderBanner();
            } catch (e) {
                /* 화면 준비 전 */
            }
            return res;
        };
    // 내각 › 쿠데타 — 군정이면 관제 선거 허용 스위치
    function renderJuntaToggle() {
        const host = document.getElementById('contentCoup');
        if (!host) return;
        let box = document.getElementById('econManaged');
        if (!(window.HemiCoup && window.HemiCoup.junta)) {
            if (box) box.remove();
            return;
        }
        if (!box) {
            box = el(<div id={'econManaged'} className={'fr-box'}></div>);
            host.insertBefore(box, host.firstChild);
        }
        HemiGameUI.surface(
            box,
            <>
                <label className={'fr-row'}>
                    <input
                        {...HemiGameUI.fields('input', {
                            type: 'checkbox',
                            ...HemiGameUI.props(managed ? 'checked' : ''),
                        })}
                    />{' '}
                    {i18n('sim.politics.45')}
                </label>
                {'\n            '}
                <div className={'fr-dim'}>{i18n('sim.politics.46')}</div>
            </>
        );
        box.querySelector('input').onchange = (e) => {
            managed = e.target.checked;
        };
    }
    const origSwitch = window.switchSubTab;
    window.switchSubTab = function (main, sub) {
        const res = origSwitch.apply(this, arguments);
        if (main === 'cabinet' && sub === 'coup') renderJuntaToggle();
        return res;
    };
    // 쿠데타 화면이 다시 그려질 때(군정 시작 · 민정 이양 등)도
    const hookCoup = () => {
        if (!window.HemiCoup || window.HemiCoup.__econ) return;
        const orig = window.HemiCoup.refresh;
        if (typeof orig === 'function') {
            window.HemiCoup.refresh = function () {
                const res = orig.apply(this, arguments);
                renderJuntaToggle();
                return res;
            };
            window.HemiCoup.__econ = true;
        }
    };
    hookCoup();
    // 쿠데타 화면은 coup.js 안에서 통째로 다시 그려지므로, 스위치가 사라지면 다시 넣는다
    const watchCoup = () => {
        const host = document.getElementById('contentCoup');
        if (!host || host.__econobs) return;
        host.__econobs = new MutationObserver(() => {
            const has = !!document.getElementById('econManaged');
            if (has !== !!(window.HemiCoup && window.HemiCoup.junta)) renderJuntaToggle();
        });
        host.__econobs.observe(host, { childList: true });
    };
    watchCoup();
    window.addEventListener('load', () => {
        hookCoup();
        watchCoup();
        setTimeout(renderJuntaToggle, 0);
    });

    const style = document.createElement('style');
    style.textContent = `
        .fr-box { border: 1px dashed #553; padding: 8px 10px; margin: 8px 0 10px; }
        .fr-head { font-size: .88rem; color: #e0b030; display: flex; align-items: center; gap: 8px; }
        .fr-badge { font-size: .62rem; padding: 1px 6px; border: 1px solid currentColor; opacity: .7; color: #aaa; }
        .fr-dim { color: #888; font-size: .76rem; line-height: 1.55; margin-top: 3px; }
        .fr-list { margin-top: 6px; font-size: .8rem; color: #ccc; }
        .fr-row { display: flex; align-items: center; gap: 6px; font-size: .86rem; cursor: pointer; }
        html[data-theme-family="modern"] .fr-box { border-color: var(--m-border-strong); border-radius: var(--m-radius, 10px); background: var(--m-surface-2); }
        html[data-theme-family="modern"] .fr-dim { color: var(--m-text-3); }
        html[data-theme-family="modern"] .fr-list, html[data-theme-family="modern"] .fr-row { color: var(--m-text); }
    `;
    document.head.appendChild(style);
})();
