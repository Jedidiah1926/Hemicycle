// ===== 지방정부 (1.7.5) — 국가 › 지방정부 =====
// 권역(없으면 지역구)마다 의회 · 단체장 · 부단체장 · 집행부 · 조례 · 예산을 둔다. 권한 배분(중앙 · 공동 · 지방)과 국가 구조(단일 · 지역자치 · 연방)가 자치도를 정한다.
//   돈은 그 지역 경제 규모(GDP × 인구 비중)에 대한 %로 다룬다 — 세금 + 교부금 − 지출이 달마다 지방채에 쌓이고, 평소보다 많은 교부금과 특별 지원은 국가채무로 간다.
/* global i18n, bills, showCustomConfirm, showCustomAlert, switchSubTab, refreshUI */
(function () {
    'use strict';
    const P = window.HemiKit;
    if (!P) return;
    const { H, C, esc, arr, obj, num, sum, clamp, r1, same, newId, fmt } = P;
    const DOM = ['edu', 'police', 'health', 'transport', 'tax', 'culture'],
        LV = ['central', 'shared', 'local'],
        SYS = { unitary: 15, regional: 35, federal: 55 };
    const SPEND = ['admin', 'edu', 'welfare', 'transport', 'safety'],
        ORD = ['welfare', 'business', 'environment', 'order', 'tax'],
        POST = ['finance', 'edu', 'welfare', 'transport'];
    const fresh = () => ({
        sys: 'unitary',
        powers: {
            edu: 'shared',
            police: 'central',
            health: 'shared',
            transport: 'shared',
            tax: 'central',
            culture: 'local',
        },
        units: {},
        vote: { threshold: 5, noise: 5, headBy: 'people', turnout: 55, term: 48 },
        elections: [],
        log: [],
    });
    const areas = () => P.areas(),
        U = (id) => D().units[id],
        list = () =>
            areas()
                .filter((a) => U(a.id))
                .map((a) => ({ a, u: U(a.id), name: U(a.id).name || a.name }));
    const nameOf = (id) => (U(id) && U(id).name) || (areas().find((a) => a.id === id) || {}).name || id;
    const comp = (u) =>
        P.realParties()
            .filter((p) => u.comp[p.id] > 0)
            .map((p) => ({ p, n: u.comp[p.id] }))
            .sort((a, b) => b.n - a.n);
    const councilSeats = (u) => sum(Object.values(u.comp));
    const canWrite = (u) => u.status === 'normal';

    // ---- 자치도 ----
    function autonomy(u) {
        if (u && u.status === 'suspended') return 0;
        const p = (sum(DOM.map((d) => LV.indexOf(D().powers[d]))) / (DOM.length * 2)) * 40;
        return clamp(SYS[D().sys] + p + (u ? u.extra + (u.status === 'dissolved' ? -20 : 0) : 0));
    }
    const autoAvg = () => {
        const l = list();
        return l.length ? sum(l.map((x) => autonomy(x.u))) / l.length : autonomy(null);
    };

    // ---- 만들기 · 선거 ----
    function make(a) {
        const size = HemiElection.localGovernment.councilSize(P.areaPop(a));
        const u = (D().units[a.id] = {
            name: '',
            seats: size,
            comp: {},
            head: { name: '', pid: '', fav: 50 },
            deputy: { name: '', pid: '' },
            chair: { name: '', pid: '' },
            posts: POST.map((k) => ({ id: newId('lp'), title: L('post_' + k), name: '', pid: '' })),
            ords: [],
            status: 'normal',
            extra: 0,
            title: '',
            parl: '',
            charter: '',
            until: null,
            budget: {
                tax: 4,
                transfer: 3,
                debt: 18,
                spend: { admin: 1.2, edu: 2.2, welfare: 1.8, transport: 1, safety: 0.8 },
            },
        });
        elect(a, u);
        return u;
    }
    function elect(a, u) {
        const cfg = D().vote,
            old = u.head.pid;
        const {
            votes,
            comp: seats,
            winner,
        } = HemiElection.localGovernment.elect(
            P.supportIn(a.keys),
            u.head,
            u.seats,
            num(cfg.noise, 5),
            num(cfg.threshold, 5),
            cfg.headBy === 'people',
            P.allot,
            gameSession.random
        );
        u.comp = seats;
        if (winner != null && !same(old, winner)) u.head = { name: '', pid: winner, fav: 52 };
        const second = comp(u).find((x) => !same(x.p.id, u.head.pid)),
            chair = comp(u)[0];
        u.chair = {
            name: same(u.chair.pid, chair && chair.p.id) ? u.chair.name : '',
            pid: chair ? String(chair.p.id) : '',
        };
        if (!u.deputy.pid || !same(old, u.head.pid))
            u.deputy = { name: '', pid: String(u.head.pid || (second && second.p.id) || '') };
        u.posts.forEach((x) => {
            if (!same(old, u.head.pid)) {
                x.pid = String(u.head.pid);
                x.name = '';
            }
        });
        if (u.status === 'dissolved') u.status = 'normal';
        const now = P.nowKey();
        u.until = now ? addMonths(now, num(D().vote.term, 48)) : null;
        return votes;
    }
    const addMonths = (k, m) => HemiCalendar.addMonths(k, m);
    function electAll(ids) {
        const as = areas().filter((a) => U(a.id) && (!ids || ids.includes(a.id))),
            rec = {
                id: newId('le'),
                key: P.nowKey(),
                title: ids
                    ? L('elBy', { name: as.map((a) => nameOf(a.id)).join(', ') })
                    : L('elTitle', { y: P.nowKey() ? Math.floor(P.nowKey() / 10000) : '' }).trim(),
                turnout: r1(clamp(num(D().vote.turnout, 55) + (gameSession.random() - 0.5) * 6)),
                rows: [],
            };
        as.forEach((a) => {
            const u = U(a.id),
                before = u.head.pid,
                votes = elect(a, u);
            rec.rows.push({ id: a.id, name: nameOf(a.id), votes, comp: { ...u.comp }, head: u.head.pid, before });
            if (window.PopVote && a.unit !== 'nation')
                try {
                    window.PopVote.setHolder(`${a.unit}:house:${a.id}`, 'partyId', String(u.head.pid));
                } catch (e) {
                    /* 지방선거 화면 없음 */
                }
        });
        D().elections.unshift(rec);
        D().elections = D().elections.slice(0, 40);
        M.log(
            'election',
            rec.title,
            heads(rec.rows)
                .map((x) => `${x.p.name} ${x.n}`)
                .join(' · '),
            { eid: rec.id }
        );
        return rec;
    }
    const heads = (rows) => {
        const c = {};
        rows.forEach((r) => {
            if (r.head) c[r.head] = (c[r.head] || 0) + 1;
        });
        return P.realParties()
            .filter((p) => c[p.id])
            .map((p) => ({ p, n: c[p.id] }))
            .sort((a, b) => b.n - a.n);
    };
    // 여론 › 지방선거에서 정한 단체장을 가져온다
    function pull() {
        let hs = {};
        try {
            const s = window.PopVote.getState();
            hs = obj((s.local || s).holders);
        } catch (e) {
            return 0;
        }
        let n = 0;
        list().forEach(({ a, u }) => {
            const h = hs[`${a.unit}:house:${a.id}`];
            if (h && (h.partyId || h.name)) {
                u.head = { name: h.name || '', pid: String(h.partyId || ''), fav: u.head.fav };
                n++;
            }
        });
        return n;
    }

    // ---- 조례 ----
    const sides = (u, o) => {
        const own = P.partyById(o.by);
        return comp(u).map((x) => {
            const friend = same(x.p.id, o.by) || (own && P.isGov(own) === P.isGov(x.p));
            return { ...x, v: o.votes[x.p.id] || (friend ? 'yes' : 'no') };
        });
    };
    function voteOrd(id, o) {
        const u = U(id),
            { y, n, ok } = HemiElection.localGovernment.tally(sides(u, o));
        o.y = y;
        o.n = n;
        o.key = P.nowKey();
        if (o.repeal) {
            const t = u.ords.find((x) => same(x.id, o.repeal));
            if (ok && t) t.status = 'repealed';
        } else if (o.amends && ok) {
            const t = u.ords.find((x) => same(x.id, o.amends));
            if (t) t.status = 'amended';
        }
        o.status = ok ? (o.repeal ? 'done' : 'law') : 'failed';
        if (ok && !o.repeal) effect(u, o, 1);
        if (ok && o.repeal) {
            const t = u.ords.find((x) => same(x.id, o.repeal));
            if (t) effect(u, t, -1);
        }
        M.log(
            'ordinance',
            L(ok ? 'lOrdOk' : 'lOrdNo', { area: nameOf(id), title: o.title }),
            `${L('yes')} ${y} · ${L('no')} ${n}`,
            { area: id }
        );
    }
    function effect(u, o, s) {
        const growth = HemiElection.localGovernment.effect(u, o, s);
        if (growth) P.addEcon('growth', growth, 'local');
    }

    // ---- 예산 ----
    const outlay = (u) => sum(SPEND.map((k) => u.budget.spend[k])),
        balance = (u) => u.budget.tax + u.budget.transfer - outlay(u);
    const gdpOf = (a) => {
        const e = P.econ();
        return e ? (e.gdp * P.areaPop(a)) / P.nationPop() : 0;
    };
    const money = (v) => {
        try {
            return window.HemiEconomy.amount(v);
        } catch (e) {
            return r1(v) + '%';
        }
    };
    function month(m) {
        let extra = 0;
        list().forEach(({ a, u }) => {
            const b = u.budget;
            HemiElection.localGovernment.month(u, balance(u), HemiCalendar.months(), m, gameSession.random);
            extra += ((b.transfer - 3) * P.areaPop(a)) / P.nationPop();
            if (b.debt > 80 && !u.warned) {
                u.warned = true;
                M.log('budget', L('lDebt', { area: nameOf(a.id), n: Math.round(b.debt) }), '', {
                    area: a.id,
                    how: 'debt',
                });
            }
            if (b.debt < 60) u.warned = false;
        });
        if (Math.abs(extra) > 0.001) P.addEcon('debt', (extra / HemiCalendar.months()) * m, 'local');
    }

    // ---- 중앙 ----
    function central(id, act) {
        const u = U(id),
            name = nameOf(id),
            run = () => {
                const impact = HemiElection.localGovernment.central(u, act, D().sys === 'federal');
                M.log('central', L('l_' + act, { area: name }), '', { area: id, how: act });
                if (act !== 'restore') {
                    P.addAppr(impact, 'affair');
                    const c = P.mods.civil;
                    if (c && u.head.pid && !P.isGov(P.partyById(u.head.pid)))
                        c.api.start({
                            name: L('protest', { area: name }),
                            kind: 'rally',
                            goal: 'policy',
                            demand: L('restoreBill', { area: name }),
                            areas: [id],
                            lean: u.head.pid,
                            mood: 70,
                        });
                }
                M.done();
                refreshUI();
            };
        if (act === 'restore') run();
        else showCustomConfirm(L('ask_' + act, { area: name }), run);
    }
    // 권한 · 국가 구조 — 의회를 거친다 (연방제로 바꾸거나 연방에서 바꾸면 헌법 개정). 계엄 · 군정이면 바로
    function change(o) {
        const what = o.sys
            ? L('sysBill', { to: L('s_' + o.sys) })
            : L('powBill', { dom: L('d_' + o.dom), to: L('p_' + o.level) });
        if (P.martial() || P.regime()) {
            apply(o);
            return;
        }
        const con = !!o.sys || D().sys === 'federal';
        P.bill('localgov', 'change', o, {
            title: what,
            kind: con ? 'constitution' : 'law',
            threshold: con ? 2 / 3 : 0.5,
            content: L('billText'),
        });
    }
    function apply(o) {
        if (o.sys) D().sys = o.sys;
        else D().powers[o.dom] = o.level;
        M.log(
            'power',
            o.sys ? L('lSys', { to: L('s_' + o.sys) }) : L('lPow', { dom: L('d_' + o.dom), to: L('p_' + o.level) })
        );
        M.done();
    }

    // ---- 화면 ----
    const who = (path, o, title) =>
        H.post(
            <>
                <span className={'nw-dim'}>{title}</span>
                <input
                    {...HemiGameUI.fields('input', {
                        class: 'nw-in nw-grow',
                        type: 'text',
                        list: 'pvNames',
                        value: esc(o.name),
                        placeholder: esc(L('nobody')),
                        'data-set': path + '/name',
                        'aria-label': esc(title),
                    })}
                />
                <select
                    className={'nw-in'}
                    data-set={HemiGameUI.label(path + '/pid')}
                    aria-label={HemiGameUI.label(esc(title) + ' ' + esc(C('party')))}
                >
                    {H.partyOpts().map(([k, l]) => (
                        <option
                            {...HemiGameUI.fields('option', {
                                value: esc(k),
                                ...HemiGameUI.props(same(k, o.pid) || (!k && !o.pid) ? 'selected' : ''),
                            })}
                        >
                            {l}
                        </option>
                    ))}
                </select>
                <i style={HemiGameUI.style('width:26px')}></i>
            </>
        );
    const compBar = (u) => {
        const n = councilSeats(u) || 1;
        return H.bar(
            comp(u).map((x) => ({ name: x.p.name, v: (x.n / n) * 100, color: x.p.color })),
            L('council')
        );
    };
    const pickRow = () =>
        H.sel(
            'u/area',
            M.ui.area,
            list().map((x) => [x.a.id, x.name]),
            L('area')
        );
    const empty = () => H.empty(L('none'), H.btn('makeAll', L('makeAll'), 'nw-primary'));
    const view = {
        list() {
            const l = list();
            if (!l.length) return empty();
            const hs = heads(l.map((x) => ({ head: x.u.head.pid }))),
                miss = areas().length - l.length,
                q = (M.ui.q || '').trim().toLowerCase(),
                shown = l.filter((x) => !q || x.name.toLowerCase().includes(q));
            return (
                <>
                    {HemiGameUI.content(
                        H.stat([
                            [L('nUnits'), fmt(l.length)],
                            [L('autonomy'), r1(autoAvg())],
                            [L('avgDebt'), r1(sum(l.map((x) => x.u.budget.debt)) / l.length) + '%'],
                            [L('system'), L('s_' + D().sys)],
                        ])
                    )}
                    {HemiGameUI.content(
                        H.sec(
                            L('headsBy'),
                            <>
                                {HemiGameUI.content(
                                    H.bar(
                                        hs.map((x) => ({
                                            name: x.p.name,
                                            v: (x.n / l.length) * 100,
                                            color: x.p.color,
                                        }))
                                    )
                                )}
                                {HemiGameUI.content(
                                    <div className={'nw-row'}>
                                        {hs.map((x) => (
                                            <span>
                                                {H.party(x.p)} <b>{HemiGameUI.content(x.n)}</b>
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        H.row(
                            <>
                                {HemiGameUI.content(H.btn('disp', L('openMap')))}
                                {HemiGameUI.content(miss > 0 ? H.btn('makeAll', L('makeRest', { n: miss })) : '')}
                            </>
                        )
                    )}
                    {HemiGameUI.content(l.length > 12 ? H.txt('u/q', M.ui.q || '', '', L('find')) : '')}
                    {HemiGameUI.content(
                        shown.slice(0, 80).map(({ a, u, name }) =>
                            H.card(
                                <>
                                    {H.row(
                                        <>
                                            <b>{name}</b>
                                            {u.status !== 'normal' ? H.badge(L('st_' + u.status), 'bad') : ''}
                                            <span style={HemiGameUI.style('flex:1')}></span>
                                            {H.btn('open', L('open'), '', a.id)}
                                        </>
                                    )}
                                    <div className={'nw-dim'}>
                                        {H.party(P.partyById(u.head.pid))}
                                        {HemiGameUI.content(u.head.name ? ' · ' + esc(u.head.name) : '')}
                                        {' · '}
                                        {L('autonomy')} {HemiGameUI.content(r1(autonomy(u)))}
                                        {' · '}
                                        {L('fav')} {HemiGameUI.content(r1(u.head.fav))}
                                    </div>
                                    {compBar(u)}
                                </>
                            )
                        )
                    )}
                    {HemiGameUI.content(shown.length > 80 ? H.dim(L('more', { n: shown.length - 80 })) : '')}
                </>
            );
        },
        unit() {
            if (!list().length) return empty();
            if (!U(M.ui.area)) M.ui.area = list()[0].a.id;
            const id = M.ui.area,
                a = areas().find((x) => x.id === id),
                u = U(id),
                path = 'd/units/' + id,
                b = u.budget,
                gdp = gdpOf(a),
                g = (v) => (gdp ? `${v}% · ${money((gdp * v) / 100)}` : v + '%'),
                bal = r1(balance(u)),
                left = u.seats - councilSeats(u);
            const od = (o) => (
                <div className={'pp-card pvk-card'}>
                    {H.row(
                        <>
                            <b>{o.title}</b>
                            {H.badge(
                                L('os_' + o.status),
                                o.status === 'law'
                                    ? 'good'
                                    : o.status === 'failed' || o.status === 'annulled'
                                      ? 'bad'
                                      : ''
                            )}
                            <span style={HemiGameUI.style('flex:1')}></span>
                            {H.x('ordDel', id + '|' + o.id)}
                        </>
                    )}
                    {o.status === 'open' ? (
                        <>
                            <div className={'pvk-list'}>
                                {sides(u, o).map((x) =>
                                    H.row(
                                        <>
                                            <span style={HemiGameUI.style('flex:1')}>
                                                {H.party(x.p)} {HemiGameUI.content(x.n)}
                                            </span>
                                            <div className={'pp-seg'}>
                                                {['yes', 'no', 'abs'].map((v) => (
                                                    <button
                                                        type={'button'}
                                                        data-a={'ordVote'}
                                                        data-v={HemiGameUI.label(
                                                            id + '|' + o.id + '|' + x.p.id + '|' + v
                                                        )}
                                                        className={HemiGameUI.label(x.v === v ? 'on' : '')}
                                                        aria-pressed={HemiGameUI.label(x.v === v)}
                                                    >
                                                        {L(v)}
                                                    </button>
                                                ))}
                                            </div>
                                        </>
                                    )
                                )}
                            </div>
                            {H.row(H.btn('ordRun', L('runVote'), 'nw-primary', id + '|' + o.id, !canWrite(u)))}
                        </>
                    ) : (
                        <>
                            <div className={'nw-dim'}>
                                {HemiGameUI.content(o.key ? esc(P.dateText(o.key)) + ' · ' : '')}
                                {L('yes')} {HemiGameUI.content(o.y ?? '–')}
                                {' · '}
                                {L('no')} {HemiGameUI.content(o.n ?? '–')}
                            </div>
                            {o.status === 'law'
                                ? H.row(
                                      <>
                                          {HemiGameUI.content(H.btn('ordAmend', L('amend'), '', id + '|' + o.id))}
                                          {HemiGameUI.content(
                                              H.btn('ordRepeal', L('repeal'), '', id + '|' + o.id)
                                          )}
                                          {HemiGameUI.content(
                                              H.btn('ordAnnul', L('annul'), 'nw-danger', id + '|' + o.id)
                                          )}
                                      </>
                                  )
                                : ''}
                        </>
                    )}
                </div>
            );
            return (
                <>
                    {HemiGameUI.content(pickRow())}
                    {HemiGameUI.content(
                        H.stat([
                            [L('autonomy'), r1(autonomy(u))],
                            [L('fav'), r1(u.head.fav)],
                            [L('debt'), r1(b.debt) + '%'],
                            [L('balance'), P.signed(bal) + '%'],
                        ])
                    )}
                    {HemiGameUI.content(
                        u.status !== 'normal'
                            ? H.card(
                                  H.row(
                                      <>
                                          {H.badge(L('st_' + u.status), 'bad')}
                                          <span className={'nw-dim'} style={HemiGameUI.style('flex:1')}>
                                              {L('std_' + u.status)}
                                          </span>
                                          {H.btn('restore', L('restore'), 'nw-primary', id)}
                                          {u.status === 'dissolved' ? H.btn('elOne', L('elOne'), '', id) : ''}
                                      </>
                                  )
                              )
                            : ''
                    )}
                    {HemiGameUI.content(
                        H.sec(
                            L('execT'),
                            <>
                                {HemiGameUI.content(who(path + '/head', u.head, u.title || L('head')))}
                                {HemiGameUI.content(who(path + '/deputy', u.deputy, L('deputy')))}
                                {HemiGameUI.content(
                                    u.posts.map((x, i) =>
                                        H.post(
                                            <>
                                                <input
                                                    className={'nw-in'}
                                                    type={'text'}
                                                    defaultValue={x.title}
                                                    data-set={HemiGameUI.label(path + '/posts/' + i + '/title')}
                                                    aria-label={L('postName')}
                                                />
                                                <input
                                                    {...HemiGameUI.fields('input', {
                                                        class: 'nw-in nw-grow',
                                                        type: 'text',
                                                        list: 'pvNames',
                                                        value: esc(x.name),
                                                        placeholder: esc(L('nobody')),
                                                        'data-set': path + '/posts/' + i + '/name',
                                                        'aria-label': esc(x.title),
                                                    })}
                                                />
                                                <select
                                                    className={'nw-in'}
                                                    data-set={HemiGameUI.label(path + '/posts/' + i + '/pid')}
                                                    aria-label={HemiGameUI.label(
                                                        esc(x.title) + ' ' + esc(C('party'))
                                                    )}
                                                >
                                                    {H.partyOpts().map(([k, l]) => (
                                                        <option
                                                            {...HemiGameUI.fields('option', {
                                                                value: esc(k),
                                                                ...HemiGameUI.props(
                                                                    same(k, x.pid) ? 'selected' : ''
                                                                ),
                                                            })}
                                                        >
                                                            {l}
                                                        </option>
                                                    ))}
                                                </select>
                                                {H.x('postDel', id + '|' + x.id)}
                                            </>
                                        )
                                    )
                                )}
                                {HemiGameUI.content(H.row(H.btn('postAdd', L('postAdd'), '', id)))}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        H.sec(
                            L('council') + ` · ${councilSeats(u)}/${u.seats}`,
                            <>
                                {HemiGameUI.content(compBar(u))}
                                {HemiGameUI.content(who(path + '/chair', u.chair, L('chair')))}
                                {HemiGameUI.content(
                                    H.grid(
                                        <>
                                            {HemiGameUI.content(
                                                H.num(path + '/seats', u.seats, 3, 999, 1, L('seats'))
                                            )}
                                            {HemiGameUI.content(
                                                HemiGameUI.joinViews(
                                                    P.realParties()
                                                        .filter((p) => p.status !== 'dissolved')
                                                        .map((p) =>
                                                            H.num(
                                                                `${path}/comp/${p.id}`,
                                                                u.comp[p.id] || 0,
                                                                0,
                                                                999,
                                                                1,
                                                                p.name
                                                            )
                                                        ),
                                                    ''
                                                )
                                            )}
                                        </>
                                    )
                                )}
                                {HemiGameUI.content(
                                    left ? H.dim(left > 0 ? L('left', { n: left }) : L('over', { n: -left })) : ''
                                )}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        H.sec(
                            L('ords'),
                            <>
                                {HemiGameUI.content(
                                    H.row(
                                        <>
                                            <input
                                                className={'nw-in nw-grow'}
                                                type={'text'}
                                                id={'lgOrd'}
                                                placeholder={L('ordPh')}
                                                aria-label={L('ordName')}
                                                data-enter={'ordAdd'}
                                            />
                                            <select className={'nw-in'} id={'lgKind'} aria-label={L('ordKind')}>
                                                {ORD.map((k) => (
                                                    <option value={HemiGameUI.label(k)}>{L('or_' + k)}</option>
                                                ))}
                                            </select>
                                            {H.btn('ordAdd', L('ordAdd'), 'nw-primary', id, !canWrite(u))}
                                        </>
                                    )
                                )}
                                {HemiGameUI.content(HemiGameUI.joinViews(u.ords.slice().reverse().map(od), ''))}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        H.sec(
                            L('budget'),
                            <>
                                {HemiGameUI.content(H.dim(L('budgetHint')))}
                                {HemiGameUI.content(
                                    H.slide(path + '/budget/tax', L('tax'), b.tax, g(b.tax), 0, 20, '%')
                                )}
                                {HemiGameUI.content(
                                    H.slide(
                                        path + '/budget/transfer',
                                        L('transfer'),
                                        b.transfer,
                                        g(b.transfer),
                                        0,
                                        20,
                                        '%'
                                    )
                                )}
                                {HemiGameUI.content(
                                    HemiGameUI.joinViews(
                                        SPEND.map((k) =>
                                            H.slide(
                                                `${path}/budget/spend/${k}`,
                                                L('sp_' + k),
                                                b.spend[k],
                                                '',
                                                0,
                                                10,
                                                '%'
                                            )
                                        ),
                                        ''
                                    )
                                )}
                                {HemiGameUI.content(
                                    H.stat([
                                        [
                                            L('balance'),
                                            P.signed(bal) + '%',
                                            bal < 0 ? L('bondsUp') : L('bondsDown'),
                                        ],
                                        [L('debt'), r1(b.debt) + '%', gdp ? money((gdp * b.debt) / 100) : ''],
                                    ])
                                )}
                                {HemiGameUI.content(
                                    H.row(
                                        <>
                                            {HemiGameUI.content(
                                                H.num('u/aid', M.ui.aid || 1, 0, 50, 0.5, L('aid'), '%')
                                            )}
                                            {HemiGameUI.content(H.btn('aid', L('giveAid'), '', id))}
                                        </>
                                    )
                                )}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        H.sec(
                            L('constT'),
                            D().sys === 'unitary'
                                ? H.dim(L('constNo'))
                                : H.grid(
                                      <>
                                          {HemiGameUI.content(
                                              H.txt(path + '/name', u.name, L('unitName'), a.name)
                                          )}
                                          {HemiGameUI.content(
                                              H.txt(path + '/title', u.title, L('headTitle'), L('head'))
                                          )}
                                          {HemiGameUI.content(
                                              H.txt(path + '/parl', u.parl, L('parlName'), L('council'))
                                          )}
                                          {HemiGameUI.content(
                                              H.area(path + '/charter', u.charter, L('charter'), 4)
                                          )}
                                      </>
                                  )
                        )
                    )}
                    {HemiGameUI.content(
                        H.sec(
                            L('centralT'),
                            <>
                                {HemiGameUI.content(H.dim(L('centralHint')))}
                                {HemiGameUI.content(
                                    H.row(
                                        <>
                                            {HemiGameUI.content(
                                                H.btn(
                                                    'suspend',
                                                    L('suspend'),
                                                    'nw-danger',
                                                    id,
                                                    u.status === 'suspended'
                                                )
                                            )}
                                            {HemiGameUI.content(
                                                H.btn(
                                                    'dissolve',
                                                    L('dissolve'),
                                                    'nw-danger',
                                                    id,
                                                    u.status !== 'normal'
                                                )
                                            )}
                                        </>
                                    )
                                )}
                                {HemiGameUI.content(
                                    H.slide(path + '/extra', L('extra'), u.extra, L('extraHint'), -30, 30)
                                )}
                            </>
                        )
                    )}
                </>
            );
        },
        powers() {
            const seg = (a, k, opts, cur) => (
                    <div className={'pp-seg'} role={'group'}>
                        {opts.map(([v, l]) => (
                            <button
                                type={'button'}
                                data-a={HemiGameUI.label(a)}
                                data-v={HemiGameUI.label(k + v)}
                                className={HemiGameUI.label(cur === v ? 'on' : '')}
                                aria-pressed={HemiGameUI.label(cur === v)}
                            >
                                {l}
                            </button>
                        ))}
                    </div>
                ),
                wait = simState.bills.filter((b) => b.pv && b.pv.mod === 'localgov' && !b.pv.done);
            return (
                <>
                    {HemiGameUI.content(H.dim(P.martial() || P.regime() ? L('direct') : L('byBill')))}
                    {HemiGameUI.content(
                        H.sec(
                            L('system'),
                            <>
                                {HemiGameUI.content(
                                    seg(
                                        'sys',
                                        '',
                                        Object.keys(SYS).map((k) => [k, L('s_' + k)]),
                                        D().sys
                                    )
                                )}
                                {HemiGameUI.content(H.dim(L('sd_' + D().sys)))}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        H.sec(
                            L('powers'),
                            DOM.map((d) =>
                                H.row(
                                    <>
                                        <span style={HemiGameUI.style('flex:0 0 76px')}>{L('d_' + d)}</span>
                                        {seg(
                                            'pow',
                                            d + '|',
                                            LV.map((v) => [v, L('p_' + v)]),
                                            D().powers[d]
                                        )}
                                    </>
                                )
                            )
                        )
                    )}
                    {HemiGameUI.content(H.meter(autoAvg(), L('autonomy')))}
                    {HemiGameUI.content(
                        wait.length
                            ? H.sec(
                                  L('waiting'),
                                  wait.map((b) =>
                                      H.row(
                                          <>
                                              <span style={HemiGameUI.style('flex:1')}>{b.title}</span>
                                              {H.btn('goVote', C('vote'), '', b.id)}
                                          </>
                                      )
                                  )
                              )
                            : ''
                    )}
                </>
            );
        },
        elect() {
            if (!list().length) return empty();
            const v = D().vote;
            return (
                <>
                    {HemiGameUI.content(
                        H.grid(
                            <>
                                {HemiGameUI.content(
                                    H.num('d/vote/threshold', v.threshold, 0, 30, 0.5, L('threshold'), '%')
                                )}
                                {HemiGameUI.content(H.num('d/vote/noise', v.noise, 0, 30, 1, L('noise')))}
                                {HemiGameUI.content(
                                    H.num('d/vote/turnout', v.turnout, 0, 100, 1, L('turnout'), '%')
                                )}
                                {HemiGameUI.content(
                                    H.num('d/vote/term', v.term, 1, 120, 1, L('term'), L('months'))
                                )}
                                {HemiGameUI.content(
                                    H.sel(
                                        'd/vote/headBy',
                                        v.headBy,
                                        [
                                            ['people', L('by_people')],
                                            ['council', L('by_council')],
                                        ],
                                        L('headBy')
                                    )
                                )}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        H.row(
                            <>
                                {HemiGameUI.content(H.btn('elAll', L('elAll'), 'nw-primary'))}
                                {HemiGameUI.content(H.btn('pull', L('pull')))}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        D().elections.length
                            ? D().elections.map((r, i) => (
                                  <details
                                      {...HemiGameUI.fields('details', {
                                          class: 'pp-card pvk-card',
                                          'data-k': 'e' + r.id,
                                          ...HemiGameUI.props(i ? '' : 'open'),
                                      })}
                                  >
                                      <summary>
                                          {r.title}{' '}
                                          <span className={'nw-dim'}>
                                              {P.dateText(r.key)}
                                              {' · '}
                                              {L('turnout')} {HemiGameUI.content(r.turnout)}%
                                          </span>
                                      </summary>
                                      {H.bar(
                                          heads(r.rows).map((x) => ({
                                              name: x.p.name,
                                              v: (x.n / r.rows.length) * 100,
                                              color: x.p.color,
                                          }))
                                      )}
                                      {H.table(
                                          [L('area'), L('head'), L('council')],
                                          r.rows.slice(0, 120).map((x) => [
                                              esc(x.name),
                                              <>
                                                  {HemiGameUI.content(H.party(P.partyById(x.head)))}
                                                  {HemiGameUI.content(
                                                      !same(x.before, x.head) && x.before ? (
                                                          <>
                                                              {HemiGameUI.content(' ')}
                                                              {HemiGameUI.content(H.badge(L('flip'), 'mid'))}
                                                          </>
                                                      ) : (
                                                          ''
                                                      )
                                                  )}
                                              </>,
                                              P.realParties()
                                                  .filter((p) => x.comp[p.id])
                                                  .sort((p, q) => x.comp[q.id] - x.comp[p.id])
                                                  .slice(0, 4)
                                                  .map((p) => (
                                                      <span className={'pvk-nb'}>
                                                          {H.dot(p.color)}
                                                          {HemiGameUI.content(x.comp[p.id])}
                                                      </span>
                                                  )),
                                          ])
                                      )}
                                  </details>
                              ))
                            : H.empty(L('noElect'))
                    )}
                </>
            );
        },
        log() {
            const l = D().log.slice().reverse().slice(0, 150);
            return l.length ? H.log(l) : H.empty(L('noLog'));
        },
    };
    const parts = (v) => v.split('|'),
        ordOf = (v) => {
            const [id, oid] = parts(v);
            return U(id).ords.find((o) => same(o.id, oid));
        };
    function addOrd(id, o) {
        const u = U(id);
        const x = {
            id: newId('od'),
            title: '',
            kind: 'welfare',
            by: String(u.head.pid || ''),
            status: 'open',
            votes: {},
            ...o,
        };
        u.ords.push(x);
        return x;
    }
    const M = P.module({
        key: 'localgov',
        text: 'sim.localgov.',
        main: 'nation',
        sub: 'localgov',
        after: 'subTabRegions',
        fresh,
        views: ['list', 'unit', 'powers', 'elect', 'log'],
        view,
        lock: 'government',
        play: (p) => /budget|votes/.test(p),
        head: () => P.namesList(),
        clean(d, f) {
            const us = {};
            Object.entries(obj(d.units)).forEach(([k, u]) => {
                if (!u || typeof u !== 'object') return;
                const b = obj(u.budget);
                us[k] = {
                    name: '',
                    seats: 31,
                    status: 'normal',
                    extra: 0,
                    title: '',
                    parl: '',
                    charter: '',
                    until: null,
                    ...u,
                    comp: obj(u.comp),
                    head: { name: '', pid: '', fav: 50, ...obj(u.head) },
                    deputy: { name: '', pid: '', ...obj(u.deputy) },
                    chair: { name: '', pid: '', ...obj(u.chair) },
                    posts: arr(u.posts),
                    ords: arr(u.ords).map((o) => ({ ...o, votes: obj(o.votes) })),
                    budget: {
                        tax: num(b.tax, 4),
                        transfer: num(b.transfer, 3),
                        debt: num(b.debt, 18),
                        spend: { ...f_spend, ...obj(b.spend) },
                    },
                };
            });
            d.units = us;
            if (!SYS[d.sys]) d.sys = 'unitary';
            const pw = obj(d.powers);
            d.powers = Object.fromEntries(DOM.map((k) => [k, LV.includes(pw[k]) ? pw[k] : f.powers[k]]));
            d.vote = { ...f.vote, ...obj(d.vote) };
            d.elections = arr(d.elections);
        },
        day(c) {
            if (c.months > 0 && list().length) month(Math.min(c.months, 240));
            const due = list().filter((x) => x.u.until && x.u.until <= c.now);
            if (due.length && due.length === list().length) electAll();
            else if (due.length) electAll(due.map((x) => x.a.id));
        },
        bill: {
            change(a, ok, b) {
                if (ok) apply(a);
                else M.log('power', L('lBillNo', { title: b.title }));
            },
        },
        on: {
            makeAll() {
                areas().forEach((a) => {
                    if (!U(a.id)) make(a);
                });
                M.log('make', L('lMake', { n: areas().length }));
            },
            open(v) {
                M.ui.area = v;
                M.ui.view = 'unit';
                M.render();
                return false;
            },
            disp() {
                M.showDisp();
                return false;
            },
            mode(v) {
                M.ui.mode = v;
                M.drawDisp();
                return false;
            },
            postAdd(v) {
                U(v).posts.push({
                    id: newId('lp'),
                    title: L('newPost'),
                    name: '',
                    pid: String(U(v).head.pid || ''),
                });
            },
            postDel(v) {
                const [id, p] = parts(v);
                U(id).posts = U(id).posts.filter((x) => !same(x.id, p));
            },
            ordAdd(v) {
                const t = document.getElementById('lgOrd').value.trim();
                if (!t) {
                    showCustomAlert(L('needTitle'));
                    return false;
                }
                addOrd(v, { title: t.slice(0, 100), kind: document.getElementById('lgKind').value });
                document.getElementById('lgOrd').value = '';
            },
            ordVote(v) {
                const [id, , pid, x] = parts(v);
                ordOf(v).votes[pid] = x;
                return !!id;
            },
            ordRun(v) {
                voteOrd(parts(v)[0], ordOf(v));
            },
            ordDel(v) {
                const [id, o] = parts(v);
                U(id).ords = U(id).ords.filter((x) => !same(x.id, o));
            },
            ordAmend(v) {
                const o = ordOf(v);
                addOrd(parts(v)[0], { title: L('amended', { title: o.title }), kind: o.kind, amends: o.id });
            },
            ordRepeal(v) {
                const o = ordOf(v);
                addOrd(parts(v)[0], { title: L('repealed', { title: o.title }), kind: o.kind, repeal: o.id });
            },
            ordAnnul(v) {
                const id = parts(v)[0],
                    o = ordOf(v),
                    run = () => {
                        o.status = 'annulled';
                        effect(U(id), o, -1);
                        U(id).head.fav = clamp(U(id).head.fav + 3);
                        P.addAppr(-0.5, 'affair');
                        M.log('central', L('lAnnul', { area: nameOf(id), title: o.title }), '', { area: id });
                        M.done();
                    };
                if (
                    D().powers[o.kind === 'tax' ? 'tax' : o.kind === 'order' ? 'police' : 'culture'] === 'local' &&
                    !P.martial() &&
                    !P.regime() &&
                    D().sys !== 'unitary'
                ) {
                    showCustomAlert(L('annulNo'));
                    return false;
                }
                showCustomConfirm(L('annulAsk', { title: o.title }), run);
                return false;
            },
            aid(v) {
                const n = num(M.ui.aid, 1, 0, 50),
                    a = areas().find((x) => x.id === v),
                    u = U(v);
                if (!n) return false;
                u.budget.debt = Math.max(0, r1(u.budget.debt - n));
                u.head.fav = clamp(u.head.fav + Math.min(5, n));
                P.addEcon('debt', (n * P.areaPop(a)) / P.nationPop(), 'local');
                M.log('budget', L('lAid', { area: nameOf(v), n }), '', { area: v });
            },
            suspend(v) {
                central(v, 'suspend');
                return false;
            },
            dissolve(v) {
                central(v, 'dissolve');
                return false;
            },
            restore(v) {
                central(v, 'restore');
                return false;
            },
            elOne(v) {
                electAll([v]);
            },
            elAll() {
                electAll();
            },
            pull() {
                P.toast(L('pulled', { n: pull() }));
            },
            sys(v) {
                if (v === D().sys) return false;
                change({ sys: v });
            },
            pow(v) {
                const [dom, level] = parts(v);
                if (D().powers[dom] === level) return false;
                change({ dom, level });
            },
            goVote(v) {
                if (typeof selectBillForVote === 'function') selectBillForVote(v);
                switchSubTab('law', 'vote');
                return false;
            }, // eslint-disable-line no-undef
        },
        disp: {
            draw(box) {
                const mode = M.ui.mode || 'party',
                    by = {};
                list().forEach((x) =>
                    x.a.keys.forEach((k) => {
                        by[k] = x;
                    })
                );
                const val = {
                        autonomy: (x) => autonomy(x.u),
                        debt: (x) => x.u.budget.debt,
                        fav: (x) => x.u.head.fav,
                    }[mode],
                    l = list(),
                    hi = val ? Math.max(1, ...l.map(val)) : 0;
                const col = (x) =>
                        mode === 'party'
                            ? (P.partyById(x.u.head.pid) || {}).color || '#888'
                            : P.ramp(clamp(val(x) / hi, 0, 0.99)),
                    txt = (x) =>
                        mode === 'party'
                            ? (P.partyById(x.u.head.pid) || {}).name || C('noParty')
                            : r1(val(x)) + (mode === 'debt' ? '%' : '');
                HemiGameUI.surface(
                    box,
                    <>
                        <h3>{L('dispT')}</h3>
                        <div className={'pp-seg'} role={'group'}>
                            {['party', 'autonomy', 'debt', 'fav'].map((m) => (
                                <button
                                    type={'button'}
                                    data-a={'mode'}
                                    data-v={HemiGameUI.label(m)}
                                    className={HemiGameUI.label(m === mode ? 'on' : '')}
                                    aria-pressed={HemiGameUI.label(m === mode)}
                                >
                                    {L('m_' + m)}
                                </button>
                            ))}
                        </div>
                        {l.length ? H.dim(L('dispHint')) : ''}
                        <div data-map={''}></div>
                        {'\n                '}
                        {HemiGameUI.content(
                            mode === 'party'
                                ? P.legend(
                                      heads(l.map((x) => ({ head: x.u.head.pid }))).map((x) => [
                                          x.p.color,
                                          `${x.p.name} ${x.n}`,
                                      ])
                                  )
                                : P.legend([
                                      [P.ramp(0), '0'],
                                      [P.ramp(0.5), String(r1(hi / 2))],
                                      [P.ramp(0.99), String(r1(hi))],
                                  ])
                        )}
                        {l.length
                            ? H.table(
                                  [L('area'), L('m_party'), L('autonomy'), L('debt'), L('fav')],
                                  l
                                      .slice(0, 60)
                                      .map((x) => [
                                          esc(x.name),
                                          H.party(P.partyById(x.u.head.pid)),
                                          r1(autonomy(x.u)),
                                          r1(x.u.budget.debt) + '%',
                                          r1(x.u.head.fav),
                                      ])
                              )
                            : H.empty(L('none'))}
                    </>
                );
                P.map(box.querySelector('[data-map]'), {
                    fill: (k) => (by[k] ? col(by[k]) : 'rgba(128,128,128,.18)'),
                    title: (k) => (by[k] ? `${by[k].name} — ${txt(by[k])}` : P.nameOf(k)),
                    click: (k) => {
                        if (by[k]) {
                            M.ui.area = by[k].a.id;
                            M.go('unit');
                        }
                    },
                });
            },
        },
    });
    const f_spend = { admin: 1.2, edu: 2.2, welfare: 1.8, transport: 1, safety: 0.8 };
    const D = () => M.D,
        L = M.L;
    M.api = { make, electAll, autonomy, autoAvg, central, list, balance, change, apply };
    P.rule('localgov', {
        cond: {
            local_autonomy: (v) => P.cmp(autoAvg(), v),
            local_heads: (v) => {
                const p = P.partyRef(v.party);
                return !!p && P.cmp(list().filter((x) => same(x.u.head.pid, p.id)).length, v);
            },
        },
        eff: {
            autonomy: (v) => {
                list().forEach((x) => {
                    x.u.extra = clamp(x.u.extra + num(v.value), -60, 60);
                });
                M.done();
            },
            dissolve_council: (v) => {
                const x = list().find((y) => y.name === v.name || y.a.id === v.name) || list()[0];
                if (x) {
                    x.u.status = 'dissolved';
                    x.u.comp = {};
                    M.log('central', L('l_dissolve', { area: x.name }), '', { area: x.a.id });
                    M.done();
                }
            },
        },
    });
})();
