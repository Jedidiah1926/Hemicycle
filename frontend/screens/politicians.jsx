// ===== 정치인 (1.7.8) — 국가 › 정치인 =====
// 국가 › 사람에 있는 인물에 평가(인지도 · 호감도 · 신뢰도), 경력, 관계, 지역 영향력, 사건을 붙인다. "경력 기록"을 켜면 자리가 바뀔 때마다 경력이 저절로 이어진다.
/* global i18n, showCustomAlert, showCustomConfirm, vacateSeat, switchSubTab, refreshUI, simulate */
(function () {
    'use strict';
    const P = window.HemiKit;
    if (!P || !window.HemiPeople) return;
    const { H, C, esc, arr, obj, num, clamp, r1, same, newId, fmt } = P,
        HP = window.HemiPeople;
    const RATE = ['fame', 'favor', 'trust'],
        REL = ['ally', 'rival', 'mentor', 'family'],
        ST = ['active', 'retired', 'dead'],
        SC = ['rumour', 'probe', 'trial', 'guilty', 'cleared'];
    const fresh = () => ({ on: false, ex: {}, snap: {}, vac: [], log: [] });
    const person = (id) => HP.people.find((p) => same(p.id, id)),
        nm = (id) => (person(id) || {}).name || '?',
        byName = (n) => HP.people.find((p) => p.name && p.name === n);
    const blank = () => ({
        fame: 50,
        favor: 50,
        trust: 50,
        skill: null, // 능력은 정하기 전까지 비워 둔다 (js/minister-report.js)
        status: 'active',
        career: [],
        rel: [],
        infl: {},
        cases: [],
        born: '',
        note: '',
    });
    const see = (id) => D().ex[id] || blank(),
        ex = (id) => D().ex[id] || (D().ex[id] = blank());
    // 사람마다 지금 맡은 자리 — 자리 목록은 의석 수만큼 길어 한 번에 모은다
    function posts() {
        const m = {};
        HP.seats().forEach((s) => {
            const id = s.obj[s.pidKey || 'personId'];
            if (id != null) (m[id] || (m[id] = [])).push(s);
        });
        return m;
    }
    const RANK = {
            cabinet: 0,
            speaker: 1,
            leader: 2,
            floor: 3,
            local: 4,
            district: 5,
            list: 6,
            independent: 7,
            extra: 1,
        },
        top = (l) => l.slice().sort((a, b) => (RANK[a.kind] ?? 9) - (RANK[b.kind] ?? 9));

    // ---- 경력 ----
    let lastSync = '';
    function sync(first) {
        if (!D().on) return;
        const m = posts(),
            sig = Object.entries(m)
                .map(([id, l]) => id + l.map((s) => s.key).join())
                .join('|');
        if (!first && sig === lastSync) return;
        lastSync = sig;
        const now = P.nowKey();
        const ids = new Set([...Object.keys(m), ...Object.keys(D().snap)]);
        ids.forEach((id) => {
            const who = person(id);
            if (!who) {
                delete D().snap[id];
                return;
            }
            const was = obj(D().snap[id]),
                current = m[id] || [];
            if (!current.length && !Object.keys(was).length) return;
            const labels = HemiElection.careers.updateTerms(
                ex(id),
                was,
                current,
                who.partyId,
                now,
                first,
                () => newId('c'),
                (t) => M.log('post', L('lPost', { p: nm(id), t }), '', { id })
            );
            if (Object.keys(labels).length) D().snap[id] = labels;
            else delete D().snap[id];
        });
        M.touched = true;
    }
    function rateAll() {
        const m = posts();
        HP.people.forEach((p) => {
            const l = m[p.id] || [],
                k = l.length ? (RANK[top(l)[0].kind] ?? 9) : 9,
                party = P.partyById(p.partyId),
                e = ex(p.id),
                key = l.map((s) => s.key);
            HemiElection.careers.rate(e, key, k, party && P.isGov(party) ? P.appr() : 50, gameSession.random);
        });
    }
    const score = (id) => {
        const e = see(id);
        return r1(e.fame * 0.4 + e.favor * 0.35 + e.trust * 0.25);
    };

    // ---- 신상 변화 ----
    function leave(id, keys, why) {
        const m = posts()[id] || [],
            out = m.filter((s) => !keys || keys.includes(s.key));
        out.forEach((s) => {
            D().vac.unshift({
                id: newId('v'),
                key: s.key,
                label: s.label,
                was: nm(id),
                at: P.nowKey(),
                kind: s.kind,
            });
            HP.unassign(s.key);
        });
        D().vac = D().vac.slice(0, 60);
        if (out.length)
            M.log('leave', L(why, { p: nm(id) }), out.map((s) => s.label).join(' · '), {
                id,
                how: why.slice(2),
                posts: out.map((s) => s.kind),
            });
        return out.length;
    }
    function setStatus(id, st) {
        const e = ex(id);
        const left = st !== 'active' && leave(id, null, 'l_' + st);
        if (!left && e.status !== st)
            M.log(st === 'active' ? 'back' : st, L(st === 'active' ? 'l_back' : 'l_' + st, { p: nm(id) }), '', {
                id,
            });
        e.status = st;
        e.since = P.nowKey();
        sync();
    }

    // ---- 사건 ----
    function newCase(id, o) {
        const e = ex(id),
            c = { id: newId('sc'), title: L('caseT'), sev: 2, status: 'rumour', key: P.nowKey(), ...o };
        e.cases.unshift(c);
        hurt(id, c, 1);
        M.log('case', L('lCase', { p: nm(id), t: c.title }), '', { id, how: 'rumour', sev: c.sev });
        return c;
    }
    function hurt(id, c, k) {
        const e = ex(id),
            pp = P.partyById((person(id) || {}).partyId);
        const delta = HemiElection.careers.damage(e, c.sev, k);
        if (pp) P.addProb(pp.id, delta, 'affair');
    }
    function move(id, c, st) {
        if (c.status === st) return;
        c.status = st;
        c.at = P.nowKey();
        if (st === 'probe' || st === 'trial') hurt(id, c, 0.6);
        if (st === 'guilty') hurt(id, c, 1.5);
        if (st === 'cleared') {
            const e = ex(id);
            e.trust = clamp(e.trust + c.sev * 4);
            e.favor = clamp(e.favor + c.sev * 2);
        }
        if (st === 'trial' && P.mods.court) P.mods.court.api.trial(id, c);
        M.log('case', L('lMove', { p: nm(id), t: c.title, s: L('sc_' + st) }), '', { id, how: st, sev: c.sev });
    }
    function day(c) {
        if (!D().on) return;
        sync();
        if (!c.months) return;
        Object.entries(D().ex).forEach(([id, e]) => {
            e.cases.forEach((k) => {
                const next = HemiElection.careers.advanceCase(k.status, k.sev, gameSession.random);
                if (next !== k.status) move(id, k, next);
            });
            if (e.status === 'active') {
                e.favor = clamp(e.favor + (50 - e.favor) * 0.01 * c.months);
                e.trust = clamp(e.trust + (50 - e.trust) * 0.01 * c.months);
            }
        });
    }

    // ---- 화면 ----
    const faceImg = (p) =>
            p.photo ? (
                <img className={'pl-face'} src={p.photo} alt={''} />
            ) : (
                <span className={'pl-face pl-none'} aria-hidden={'true'}>
                    {(p.name || '?').slice(0, 1)}
                </span>
            ),
        pickId = () => (person(M.ui.id) ? M.ui.id : null);
    const begin = () =>
        H.card(
            <>
                <div>{L('beginT')}</div>
                {H.row(H.btn('begin', L('begin'), 'nw-primary'))}
            </>
        );
    const view = {
        list() {
            const all = HP.people;
            if (!all.length) return begin();
            const m = posts(),
                q = (M.ui.q || '').trim().toLowerCase(),
                pf = M.ui.party || '',
                s = M.ui.sort || 'score';
            const l = all
                .filter((p) => (!q || (p.name || '').toLowerCase().includes(q)) && (!pf || same(p.partyId, pf)))
                .map((p) => ({ p, v: s === 'name' ? 0 : s === 'score' ? score(p.id) : see(p.id)[s] }))
                .sort((a, b) => b.v - a.v || String(a.p.name).localeCompare(String(b.p.name)));
            return (
                <>
                    {HemiGameUI.content(
                        <>
                            {HemiGameUI.content(D().on ? '' : begin())}
                            {HemiGameUI.content(
                                H.grid(
                                    <>
                                        {HemiGameUI.content(H.txt('u/q', M.ui.q || '', L('find')))}
                                        {HemiGameUI.content(
                                            H.sel(
                                                'u/party',
                                                pf,
                                                [['', C('all')], ...P.realParties().map((x) => [x.id, x.name])],
                                                C('party')
                                            )
                                        )}
                                        {HemiGameUI.content(
                                            H.sel(
                                                'u/sort',
                                                s,
                                                ['score', ...RATE, 'name'].map((k) => [k, L('r_' + k)]),
                                                L('sort')
                                            )
                                        )}
                                    </>
                                )
                            )}
                            {HemiGameUI.content(H.row(H.btn('rate', L('rate'))))}
                        </>
                    )}
                    {HemiGameUI.content(
                        <>
                            <div className={'pvk-list'}>
                                {l.slice(0, 60).map(({ p }) => {
                                    const e = see(p.id),
                                        pt = P.partyById(p.partyId),
                                        t = top(m[p.id] || [])[0];
                                    return (
                                        <button type={'button'} className={'pl-row'} data-a={'open'} data-v={p.id}>
                                            {faceImg(p)}
                                            <span className={'pl-main'}>
                                                <b>{p.name || '—'}</b>
                                                <small>
                                                    {HemiGameUI.content(
                                                        HemiGameUI.joinViews([
                                                            pt ? (
                                                                <>
                                                                    {HemiGameUI.content(H.dot(pt.color))}
                                                                    {HemiGameUI.content(esc(pt.abbr || pt.name))}
                                                                </>
                                                            ) : (
                                                                ''
                                                            ),
                                                            t ? esc(t.label) : '',
                                                            e.status !== 'active' ? esc(L('st_' + e.status)) : '',
                                                        ]
                                                            .filter(Boolean), ' · ')
                                                    )}
                                                </small>
                                            </span>
                                            <span
                                                className={'pl-sc'}
                                                title={RATE.map((k) => `${L('r_' + k)} ${Math.round(e[k])}`).join(
                                                    ' · '
                                                )}
                                            >
                                                {HemiGameUI.content(score(p.id))}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                            {l.length > 60 ? H.dim(L('more', { n: fmt(l.length - 60) })) : ''}
                        </>
                    )}
                </>
            );
        },
        person() {
            const id = pickId();
            if (!id) return H.empty(L('pick'), H.btn('list', L('toList'), 'nw-primary'));
            const p = person(id),
                e = see(id),
                path = 'd/ex/' + id,
                m = posts()[id] || [],
                pt = P.partyById(p.partyId),
                others = HP.people.filter((x) => x.id !== p.id);
            return (
                <>
                    {HemiGameUI.content(
                        H.card(
                            <>
                                <div className={'pl-top'}>
                                    {faceImg(p)}
                                    <div>
                                        <b>{p.name || '—'}</b>
                                        <div className={'nw-dim'}>{H.party(pt)}</div>
                                        <div className={'nw-dim'}>
                                            {HemiGameUI.content(
                                                m.length
                                                    ? esc(
                                                          top(m)
                                                              .map((s) => s.label)
                                                              .join(' · ')
                                                      )
                                                    : esc(L('noPost'))
                                            )}
                                        </div>
                                    </div>
                                </div>
                                {H.row(
                                    <>
                                        {HemiGameUI.content(H.btn('disp', L('showCard')))}
                                        {HemiGameUI.content(
                                            e.status === 'active' ? (
                                                <>
                                                    {HemiGameUI.content(
                                                        H.btn('st', L('do_retired'), '', id + '|retired')
                                                    )}
                                                    {HemiGameUI.content(
                                                        H.btn('st', L('do_dead'), 'nw-danger', id + '|dead')
                                                    )}
                                                </>
                                            ) : (
                                                <>
                                                    {HemiGameUI.content(H.badge(L('st_' + e.status), 'bad'))}
                                                    {HemiGameUI.content(
                                                        H.btn('st', L('do_active'), '', id + '|active')
                                                    )}
                                                </>
                                            )
                                        )}
                                    </>
                                )}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        H.sec(
                            L('rateT'),
                            <>
                                {HemiGameUI.content(
                                    HemiGameUI.joinViews(
                                        RATE.map((k) => H.slide(`${path}/${k}`, L('r_' + k), Math.round(e[k]))),
                                        ''
                                    )
                                )}
                                {HemiGameUI.content(
                                    H.slide(
                                        path + '/skill',
                                        L('r_skill'),
                                        HemiAide.skillOf((p.name || '').trim()),
                                        L('skillHint')
                                    )
                                )}
                                {HemiGameUI.content(
                                    H.grid(
                                        <>
                                            {HemiGameUI.content(
                                                H.txt(path + '/born', e.born, L('born'), '1970-05-01')
                                            )}
                                            {HemiGameUI.content(H.area(path + '/note', e.note, C('note'), 2))}
                                        </>
                                    )
                                )}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        H.sec(
                            L('postT'),
                            m.length
                                ? m.map((s) =>
                                      H.row(
                                          <>
                                              <span style={HemiGameUI.style('flex:1')}>{s.label}</span>
                                              {H.btn('resign', L('resign'), 'nw-danger', id + '|' + s.key)}
                                          </>
                                      )
                                  )
                                : H.dim(L('noPost'))
                        )
                    )}
                    {HemiGameUI.content(
                        H.sec(
                            L('caseH'),
                            <>
                                {HemiGameUI.content(
                                    H.row(
                                        <>
                                            <input
                                                className={'nw-in nw-grow'}
                                                type={'text'}
                                                id={'plCase'}
                                                placeholder={L('casePh')}
                                                aria-label={L('caseH')}
                                                data-enter={'addCase'}
                                            />
                                            <select className={'nw-in'} id={'plSev'} aria-label={L('sev')}>
                                                {[1, 2, 3, 4, 5].map((n) => (
                                                    <option
                                                        {...HemiGameUI.fields('option', {
                                                            value: n,
                                                            ...HemiGameUI.props(n === 2 ? 'selected' : ''),
                                                        })}
                                                    >
                                                        {L('sevN', { n })}
                                                    </option>
                                                ))}
                                            </select>
                                            {H.btn('addCase', C('add'), '', id)}
                                        </>
                                    )
                                )}
                                {HemiGameUI.content(
                                    e.cases.map((c) =>
                                        H.card(
                                            <>
                                                {HemiGameUI.content(
                                                    H.row(
                                                        <>
                                                            <b>{c.title}</b>
                                                            {H.badge(
                                                                L('sc_' + c.status),
                                                                c.status === 'guilty'
                                                                    ? 'bad'
                                                                    : c.status === 'cleared'
                                                                      ? 'good'
                                                                      : 'mid'
                                                            )}
                                                            <span style={HemiGameUI.style('flex:1')}></span>
                                                            {H.x('delCase', id + '|' + c.id)}
                                                        </>
                                                    )
                                                )}
                                                {HemiGameUI.content(
                                                    H.row(
                                                        HemiGameUI.joinViews(
                                                            SC.filter((s) => s !== c.status).map((s) =>
                                                                H.btn(
                                                                    'case',
                                                                    L('sc_' + s),
                                                                    '',
                                                                    `${id}|${c.id}|${s}`
                                                                )
                                                            ),
                                                            ''
                                                        )
                                                    )
                                                )}
                                            </>
                                        )
                                    )
                                )}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        H.sec(
                            L('relT'),
                            <>
                                {HemiGameUI.content(
                                    H.row(
                                        <>
                                            <input
                                                {...HemiGameUI.fields('input', {
                                                    class: 'nw-in nw-grow',
                                                    type: 'text',
                                                    id: 'plRel',
                                                    list: 'pvNames',
                                                    placeholder: esc(L('relPh')),
                                                    'aria-label': esc(L('relT')),
                                                    'data-enter': 'addRel',
                                                })}
                                            />
                                            <select className={'nw-in'} id={'plRelK'} aria-label={L('relKind')}>
                                                {REL.map((k) => (
                                                    <option value={HemiGameUI.label(k)}>{L('rel_' + k)}</option>
                                                ))}
                                            </select>
                                            {H.btn('addRel', C('add'), '', id, !others.length)}
                                        </>
                                    )
                                )}
                                {HemiGameUI.content(
                                    e.rel.map((r) =>
                                        H.row(
                                            <>
                                                <span style={HemiGameUI.style('flex:1')}>
                                                    {nm(r.to)}{' '}
                                                    {H.badge(
                                                        L('rel_' + r.kind),
                                                        r.kind === 'rival'
                                                            ? 'bad'
                                                            : r.kind === 'ally'
                                                              ? 'good'
                                                              : ''
                                                    )}
                                                </span>
                                                {H.btn('open', L('open'), '', r.to)}
                                                {H.x('delRel', id + '|' + r.to)}
                                            </>
                                        )
                                    )
                                )}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        H.sec(
                            L('inflT'),
                            <>
                                {HemiGameUI.content(H.dim(L('inflHint')))}
                                {HemiGameUI.content(
                                    H.row(
                                        <>
                                            <select
                                                className={'nw-in nw-grow'}
                                                id={'plArea'}
                                                aria-label={L('inflT')}
                                            >
                                                {P.areas().map((a) => (
                                                    <option value={a.id}>{a.name}</option>
                                                ))}
                                            </select>
                                            {H.btn('addInf', C('add'), '', id)}
                                        </>
                                    )
                                )}
                                {HemiGameUI.content(
                                    Object.entries(e.infl).map(([a, v]) =>
                                        H.row(
                                            <>
                                                <div style={HemiGameUI.style('flex:1')}>
                                                    {H.slide(
                                                        `${path}/infl/${a}`,
                                                        (P.areas().find((x) => x.id === a) || {}).name || a,
                                                        v
                                                    )}
                                                </div>
                                                {H.x('delInf', id + '|' + a)}
                                            </>
                                        )
                                    )
                                )}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        H.sec(
                            L('carT'),
                            <>
                                {HemiGameUI.content(
                                    H.row(
                                        <>
                                            <input
                                                className={'nw-in nw-grow'}
                                                type={'text'}
                                                id={'plCar'}
                                                placeholder={L('carPh')}
                                                aria-label={L('carT')}
                                                data-enter={'addCar'}
                                            />
                                            <input
                                                className={'nw-in'}
                                                type={'text'}
                                                id={'plFrom'}
                                                placeholder={L('from')}
                                                aria-label={L('from')}
                                            />
                                            <input
                                                className={'nw-in'}
                                                type={'text'}
                                                id={'plTo'}
                                                placeholder={L('to')}
                                                aria-label={L('to')}
                                            />
                                            {H.btn('addCar', C('add'), '', id)}
                                        </>
                                    )
                                )}
                                {HemiGameUI.content(
                                    e.career.length ? timeline(e, id) : H.dim(D().on ? L('noCar') : L('carOff'))
                                )}
                            </>
                        )
                    )}
                </>
            );
        },
        vacancy() {
            const l = D().vac;
            return l.length ? (
                <>
                    {HemiGameUI.content(H.dim(L('vacHint')))}
                    {HemiGameUI.content(
                        l.map((v) =>
                            H.card(
                                <>
                                    <div>{v.label}</div>
                                    <div className={'nw-dim'}>{L('was', { p: v.was, d: P.dateText(v.at) })}</div>
                                    {H.row(
                                        <>
                                            <input
                                                {...HemiGameUI.fields('input', {
                                                    class: 'nw-in nw-grow',
                                                    type: 'text',
                                                    id: 'plv_' + v.id,
                                                    list: 'pvNames',
                                                    placeholder: esc(L('nextPh')),
                                                    'aria-label': esc(L('next')),
                                                    'data-enter': 'fill',
                                                })}
                                            />
                                            {H.btn('fill', L('fill'), 'nw-primary', v.id)}
                                            {v.kind === 'district' ? H.btn('byel', L('byel'), '', v.id) : ''}
                                            {H.x('delVac', v.id)}
                                        </>
                                    )}
                                </>
                            )
                        )
                    )}
                </>
            ) : (
                H.empty(L('noVac'))
            );
        },
        log() {
            const l = D().log.slice().reverse().slice(0, 150);
            return l.length ? H.log(l) : H.empty(L('noLog'));
        },
    };
    const when = (k) => (!k || k === 1 ? '' : P.strOf(k)),
        span = (c) =>
            c.from || c.to
                ? `${when(c.from) || '?'} – ${c.to ? when(c.to) || '?' : L('now')}`
                : c.to === null
                  ? L('sinceStart')
                  : '';
    const timeline = (e, id) => (
        <div className={'pl-tl'}>
            {e.career.slice(0, 40).map((c) => (
                <div className={HemiGameUI.label(c.to ? '' : 'on')}>
                    <small>{span(c)}</small>
                    <span>{c.title}</span>
                    {id ? H.x('delCar', id + '|' + c.id) : ''}
                </div>
            ))}
        </div>
    );
    const cardData = (id) => {
        const p = person(id),
            e = see(id),
            pt = P.partyById(p.partyId);
        return {
            title: p.name || '—',
            sub: [pt && pt.name, e.born, L('st_' + e.status)].filter(Boolean).join(' · '),
            sections: [
                { title: L('rateT'), lines: RATE.map((k) => ({ l: L('r_' + k), r: String(Math.round(e[k])) })) },
                ...(e.career.length
                    ? [
                          {
                              title: L('carT'),
                              lines: e.career.slice(0, 30).map((c) => ({ l: span(c) || '–', r: c.title })),
                          },
                      ]
                    : []),
                ...(e.rel.length
                    ? [{ title: L('relT'), lines: e.rel.map((r) => ({ l: L('rel_' + r.kind), r: nm(r.to) })) }]
                    : []),
                ...(e.cases.length
                    ? [{ title: L('caseH'), lines: e.cases.map((c) => ({ l: L('sc_' + c.status), r: c.title })) }]
                    : []),
            ],
        };
    };

    const parts = (v) => {
        const i = v.indexOf('|');
        return [v.slice(0, i), v.slice(i + 1)];
    };
    const M = P.module({
        key: 'politicians',
        text: 'sim.politicians.',
        main: 'nation',
        sub: 'politicians',
        after: 'subTabPeople',
        fresh,
        views: ['list', 'person', 'vacancy', 'log'],
        view,
        count: (v) => (v === 'vacancy' ? D().vac.length : 0),
        day,
        head: () => P.namesList(),
        clean(d) {
            d.on = !!d.on;
            d.snap = obj(d.snap);
            d.vac = arr(d.vac);
            d.ex = Object.fromEntries(
                Object.entries(obj(d.ex)).map(([k, e]) => [
                    k,
                    {
                        ...blank(),
                        ...obj(e),
                        career: arr(e.career),
                        rel: arr(e.rel),
                        cases: arr(e.cases),
                        infl: obj(e.infl),
                    },
                ])
            );
            lastSync = '';
        },
        need(path) {
            const m = path.match(/^d\/ex\/([^/]+)/);
            if (m) ex(m[1]);
        },
        on: {
            begin() {
                if (!HP.people.length) HP.importFromSeats();
                D().on = true;
                sync(true);
                rateAll();
                M.log('begin', L('lBegin', { n: fmt(HP.people.length) }));
            },
            rate() {
                rateAll();
                HP.people.forEach((p) => {
                    const e = ex(p.id);
                    if (e.skill == null) e.skill = Math.round(40 + gameSession.random() * 55);
                });
            },
            open(v) {
                M.ui.id = v;
                M.ui.view = 'person';
                M.render();
                M.drawDisp();
                return false;
            },
            list() {
                M.ui.view = 'list';
                M.render();
                return false;
            },
            disp() {
                M.showDisp();
                return false;
            },
            png(v) {
                P.cardImage(`${nm(v)}.png`, cardData(v));
                return false;
            },
            st(v) {
                const [id, s] = parts(v),
                    go = () => {
                        setStatus(id, s);
                        M.done();
                    };
                if (s === 'active') {
                    go();
                    return false;
                }
                showCustomConfirm(L('ask_' + s, { p: nm(id) }), go);
                return false;
            },
            resign(v) {
                const [id, k] = parts(v);
                leave(id, [k], 'l_resign');
                sync();
            },
            addCase(v) {
                const i = document.getElementById('plCase');
                newCase(v, {
                    title: i.value.trim().slice(0, 100) || L('caseT'),
                    sev: +document.getElementById('plSev').value,
                });
                i.value = '';
            },
            delCase(v) {
                const [id, c] = parts(v);
                ex(id).cases = ex(id).cases.filter((x) => !same(x.id, c));
            },
            case(v) {
                const [id, r] = parts(v),
                    [c, s] = parts(r);
                move(
                    id,
                    ex(id).cases.find((x) => same(x.id, c)),
                    s
                );
            },
            addRel(v) {
                const t = byName(document.getElementById('plRel').value.trim()),
                    k = document.getElementById('plRelK').value;
                if (!t || same(t.id, v)) {
                    showCustomAlert(L('noSuch'));
                    return false;
                }
                [
                    [v, t.id],
                    [t.id, v],
                ].forEach(([a, b]) => {
                    const e = ex(a);
                    e.rel = [...e.rel.filter((r) => !same(r.to, b)), { to: b, kind: k }];
                });
                document.getElementById('plRel').value = '';
            },
            delRel(v) {
                const [a, b] = parts(v);
                [
                    [a, b],
                    [b, a],
                ].forEach(([x, y]) => {
                    ex(x).rel = ex(x).rel.filter((r) => !same(r.to, y));
                });
            },
            addInf(v) {
                ex(v).infl[document.getElementById('plArea').value] = 60;
            },
            delInf(v) {
                const [id, a] = parts(v);
                delete ex(id).infl[a];
            },
            addCar(v) {
                const t = document.getElementById('plCar').value.trim();
                if (!t) return false;
                ex(v).career.unshift({
                    id: newId('c'),
                    k: '',
                    title: t.slice(0, 100),
                    from: P.keyOf(document.getElementById('plFrom').value),
                    to: P.keyOf(document.getElementById('plTo').value) || 1,
                    kind: 'manual',
                    pid: '',
                });
                document.getElementById('plCar').value = '';
            },
            delCar(v) {
                const [id, c] = parts(v);
                ex(id).career = ex(id).career.filter((x) => !same(x.id, c));
            },
            fill(v) {
                const x = D().vac.find((y) => same(y.id, v)),
                    n = document.getElementById('plv_' + v).value.trim(),
                    t = byName(n);
                if (!t) {
                    showCustomAlert(L('noSuch'));
                    return false;
                }
                HP.assign(t.id, x.key);
                D().vac = D().vac.filter((y) => y !== x);
                M.log('fill', L('lFill', { p: t.name, t: x.label }), '', { id: t.id });
                sync();
            },
            delVac(v) {
                D().vac = D().vac.filter((y) => !same(y.id, v));
            },
            byel(v) {
                const x = D().vac.find((y) => same(y.id, v)),
                    [, ch, ...k] = x.key.split(':');
                vacateSeat(ch, k.join(':'));
                switchSubTab('setup', 'members');
                return false;
            },
        },
        disp: {
            draw(box) {
                const id = pickId() || (HP.people[0] || {}).id;
                if (!id) {
                    HemiGameUI.surface(box, H.empty(L('pick')));
                    return;
                }
                const p = person(id),
                    e = see(id),
                    pt = P.partyById(p.partyId);
                HemiGameUI.surface(
                    box,
                    <>
                        <div className={'pl-top pl-big'}>
                            {faceImg(p)}
                            <div>
                                <h3>{p.name || '—'}</h3>
                                <div>{H.party(pt)}</div>
                                <div className={'nw-dim'}>
                                    {[e.born, L('st_' + e.status)].filter(Boolean).join(' · ')}
                                </div>
                            </div>
                        </div>
                        {HemiGameUI.content(
                            HemiGameUI.joinViews(
                                RATE.map((k) =>
                                    H.meter(e[k], L('r_' + k), e[k] < 35 ? 'bad' : e[k] < 55 ? 'mid' : 'good')
                                ),
                                ''
                            )
                        )}
                        {e.career.length ? H.sec(L('carT'), timeline(e)) : ''}
                        {e.rel.length
                            ? H.sec(
                                  L('relT'),
                                  H.row(
                                      HemiGameUI.joinViews(
                                          e.rel.map((r) =>
                                              H.btn('open', `${nm(r.to)} · ${L('rel_' + r.kind)}`, '', r.to)
                                          ),
                                          ''
                                      )
                                  )
                              )
                            : ''}
                        {H.row(H.btn('png', C('png'), '', id))}
                    </>
                );
            },
        },
    });
    const D = () => M.D,
        L = M.L;
    P.wrap('refreshUI', function (o, a) {
        const r = o.apply(this, a);
        sync();
        return r;
    });
    P.css(
        '.pl-row { display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; font: inherit; color: var(--pv-text); background: none; border: 0; border-bottom: 1px solid var(--pv-line); padding: 6px 2px; cursor: pointer; } .pl-row:hover { background: var(--pv-soft); } .pvk-list:has(> .pl-row) { gap: 0; } .pl-face { width: 34px; height: 42px; object-fit: cover; flex: 0 0 auto; } .pl-none { display: grid; place-items: center; background: var(--pv-line); color: var(--pv-dim); } .pl-main { flex: 1; min-width: 0; display: flex; flex-direction: column; } .pl-main b { font-weight: 600; } .pl-main small { color: var(--pv-dim); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .pl-sc { font-variant-numeric: tabular-nums; font-weight: 600; } .pl-top { display: flex; gap: 12px; align-items: center; } .pl-top b { color: var(--pv-text); font-size: 1rem; } .pl-big .pl-face { width: 74px; height: 92px; font-size: 1.6rem; } .pl-big { color: var(--pv-text); } .pl-tl { border-left: 2px solid var(--pv-line); margin-left: 5px; } .pl-tl > div { position: relative; padding: 5px 0 5px 16px; display: grid; grid-template-columns: 1fr auto; color: var(--pv-text); font-size: .84rem; } .pl-tl > div::before { content: ""; position: absolute; left: -6px; top: 11px; width: 10px; height: 10px; border-radius: 50%; background: var(--pv-line); } .pl-tl > .on::before { background: #3ecf8e; } .pl-tl small { grid-column: 1; color: var(--pv-dim); font-size: .72rem; } .pl-tl span { grid-column: 1; } .pl-tl .nw-x { grid-column: 2; grid-row: 1 / 3; align-self: center; }'
    );
    M.api = {
        rate(id, k, v) {
            ex(id)[k] = v;
            M.done();
        },
        person,
        see,
        ex,
        score,
        newCase,
        move,
        setStatus,
        leave,
        sync,
        byName,
        posts,
    };
    P.rule('politicians', {
        cond: {
            politician: (v) => {
                const p = byName(v.name);
                return !!p && P.cmp(see(p.id)[RATE.includes(v.of) ? v.of : 'fame'], v);
            },
        },
        eff: {
            politician: (v) => {
                const p = byName(v.name);
                if (!p) return;
                const e = ex(p.id),
                    k = RATE.includes(v.of) ? v.of : 'fame';
                e[k] = clamp(e[k] + num(v.value));
                M.done();
            },
        },
    });
})();
