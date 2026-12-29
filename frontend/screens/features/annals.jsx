// ===== 역사 (1.7.9) — 국가 › 역사 =====
// 앱 곳곳에 흩어진 기록(선거 · 법안 · 의석 변화 · 기사 · 정변 · 당내 정치 · 경제 · 미리보기 기록)을 읽어 연표 하나로 모은다. 원래 기록은 건드리지 않는다.
// 정권(국정을 이끄는 사람 + 여당)이 바뀐 때와 달마다의 형편(지지율 · 경제 · 의석)은 여기서 따로 적어 둔다.
/* global i18n, bills, president, pm, collectiveChair, govType, cabinetMembers, elecRecords, presElectionRecords, getBillOverallStatus, effRoleLabel, showCustomAlert, showCustomConfirm */
(function () {
    'use strict';
    const P = window.HemiKit;
    if (!P) return;
    const { H, C, esc, arr, obj, num, sum, r1, same, newId, fmt } = P;
    const CAT = ['election', 'gov', 'party', 'law', 'econ', 'society', 'court', 'news', 'note'],
        ECON = ['growth', 'infl', 'unemp', 'balance', 'debt'];
    const fresh = () => ({ on: false, gov: [], snaps: [], notes: [], hide: [], log: [] });
    const role = (k) => {
        try {
            return effRoleLabel(k);
        } catch (e) {
            return '';
        }
    };

    // ---- 정권 ----
    const gt = () => {
            try {
                return simState.govType;
            } catch (e) {
                return '';
            }
        },
        head = () =>
            gt() === 'collective'
                ? { k: 'chair', o: simState.collectiveChair }
                : gt() === 'presidential' || !simState.pm.name
                  ? { k: 'president', o: simState.president }
                  : { k: 'pm', o: simState.pm };
    function state() {
        const h = head(),
            rl = P.rulers().sort((a, b) => P.seatsOf(b, 'house') - P.seatsOf(a, 'house')),
            lead = rl[0];
        return {
            head: (h.o && h.o.name) || '',
            role: role(h.k),
            pid: lead ? String(lead.id) : '',
            party: lead ? lead.name : '',
            color: lead ? lead.color : '#888',
            with: rl.slice(1).map((p) => p.name),
            regime: P.regime(),
        };
    }
    const sig = (g) => `${g.head}|${g.pid}|${g.regime}`,
        cur = () => D().gov[D().gov.length - 1] || null;
    let lastSig = '';
    function sync() {
        if (!D().on) return;
        const s = state(),
            g = cur(),
            k = sig(s);
        if (k === lastSig && g) return;
        lastSig = k;
        if (g && sig(g) === k) {
            g.with = s.with;
            return;
        }
        if (!s.head && !s.pid) return;
        const now = P.nowKey();
        if (g) {
            g.to = now;
            if (g.from === now && now && !g.kept) D().gov.pop();
        }
        D().gov.push({ id: newId('g'), ...s, from: now, to: null });
        if (g) M.log('gov', L('lGov', { n: s.head || s.party }), s.party, {});
        snap();
        M.touched = true;
    }
    function snap() {
        const now = P.nowKey(),
            e = P.econ() || {},
            g = cur(),
            ap = P.appr('cabinet'),
            all = P.realParties(),
            s = {
                key: now,
                g: g ? g.id : '',
                a: r1(ap),
                e: Object.fromEntries(ECON.map((k) => [k, r1(num(e[k]))])),
                v: {},
                s: {},
            };
        all.forEach((p) => {
            const v = P.probOf(p, 'house'),
                n = P.seatsOf(p, 'house');
            if (v) s.v[p.id] = r1(v);
            if (n) s.s[p.id] = n;
        });
        const l = D().snaps,
            i = l.findIndex((x) => x.key === now);
        if (i >= 0) l[i] = s;
        else l.push(s);
        if (l.length > 900) D().snaps = l.filter((_, j) => j % 2 === 0 || j > l.length - 200);
    }
    const inGov = (g) => D().snaps.filter((s) => s.g === g.id),
        avg = (l) => (l.length ? r1(sum(l) / l.length) : null),
        daysOf = (g) => P.between(g.from, g.to || P.nowKey());
    const yearDays = () => Math.floor(HemiCalendar.yearLength()),
        monthDays = () => (HemiCalendar.custom ? HemiCalendar.monthLength() : 30.5);
    const lenText = (d) =>
        d >= yearDays()
            ? L('yr', { y: Math.floor(d / yearDays()), m: Math.floor((d % yearDays()) / monthDays()) })
            : d > monthDays()
              ? L('mo', { m: Math.floor(d / monthDays()) })
              : L('dy', { d });

    // ---- 연표 — 여기저기서 모은다. 날짜를 못 읽으면 key 0(날짜 없음) ----
    function parse(t) {
        if (typeof t === 'number') return t;
        const n = HemiCalendar.numeric(t).match(/\d+/g);
        if (!n) return 0;
        if (n.length === 1) return n[0].length >= 3 ? +n[0] * 10000 : 0;
        const [a, b, c] = n.map(Number),
            k = a > 31 ? [a, b || 1, c || 1] : c > 31 ? [c, a, b] : [a, b || 1, c || 1];
        return k[1] >= 1 && k[1] <= 12 && k[2] <= 31 ? k[0] * 10000 + k[1] * 100 + k[2] : 0;
    }
    let cache = null,
        stamp = '';
    function collect() {
        const st =
            [
                simState.elecRecords.length,
                simState.presElectionRecords.length,
                simState.bills.length,
                simState.bills.map((b) => b.voteDate || '').join(),
                (P.NW.state.articles || []).length,
                D().notes.length,
                D().gov.length,
                D().hide.length,
                Object.values(P.mods)
                    .map((m) => arr(m.D && m.D.log).length)
                    .join(),
                P.nowKey(),
                window.HemiHistory ? HemiHistory.timeline.length : 0,
                ['HemiCoup', 'HemiRevolution', 'HemiRoyal', 'HemiSiege']
                    .map((k) => arr(window[k] && window[k].log).length)
                    .join(),
                window.HemiEconomy && HemiEconomy.state ? arr(HemiEconomy.state.events).length : 0,
            ].join('|') +
            (window.HemiPartyPolitics
                ? sum(Object.values(HemiPartyPolitics.state.parties).map((p) => arr(p.history).length))
                : 0); // eslint-disable-line no-undef
        if (cache && st === stamp) return cache;
        stamp = st;
        const out = [],
            add = (id, cat, date, title, text) => {
                if (title)
                    out.push({ id, cat, key: parse(date), title: String(title), text: text ? String(text) : '' });
            };
        arr(simState.elecRecords).forEach((r) => {
            const top = arr(r.parties)
                .slice()
                .sort((a, b) => b.seats - a.seats)
                .slice(0, 3);
            add(
                'e' + r.id,
                'election',
                r.gameDate || r.year,
                r.title || L('elec'),
                top.map((p) => `${p.name} ${p.seats}`).join(' · ')
            );
        });
        arr(simState.presElectionRecords).forEach((r) =>
            add(
                'p' + r.id,
                'election',
                r.gameDate || r.year,
                r.title || L('elec'),
                r.winnerName ? L('won', { n: r.winnerName }) : ''
            )
        );
        arr(simState.bills).forEach((b) => {
            let s = '';
            try {
                s = getBillOverallStatus(b);
            } catch (e) {
                /* 준비 전 */
            }
            if (['passed', 'failed', 'vetoed'].includes(s))
                add('b' + b.id, 'law', b.voteDate, L('law_' + s, { t: b.title }));
        });
        if (window.HemiHistory)
            HemiHistory.timeline.forEach((t) => {
                if (!/^rec:|election/.test(t.source || ''))
                    add(
                        't' + t.id,
                        'party',
                        t.date,
                        t.label || L('seatsT'),
                        arr(t.parties)
                            .slice()
                            .sort((a, b) => b.seats - a.seats)
                            .slice(0, 4)
                            .map((p) => `${p.name} ${p.seats}`)
                            .join(' · ')
                    );
            }); // eslint-disable-line no-undef
        arr(P.NW.state.articles).forEach((a) => {
            if (a.status === 'published') add('n' + a.id, 'news', a.date, a.title, a.subtitle || a.outlet);
        });
        [
            ['HemiCoup', 'coup'],
            ['HemiRevolution', 'revo'],
            ['HemiRoyal', 'royal'],
        ].forEach(([k, t]) =>
            arr(window[k] && window[k].log).forEach((x) =>
                add(
                    t + x.id,
                    'gov',
                    x.date,
                    L(
                        x.kind === 'yesno'
                            ? 'plebiscite'
                            : x.type === 'transfer'
                              ? 'transfer'
                              : t + (x.success ? '_ok' : '_no'),
                        { n: x.leader || x.party || x.who || '' }
                    ),
                    arr(x.effects)
                        .map((e) => String(e).replace(/<[^>]*>/g, ''))
                        .slice(0, 2)
                        .join(' · ')
                )
            )
        );
        arr(window.HemiSiege && HemiSiege.log).forEach((x) =>
            add(
                's' + x.id,
                'gov',
                x.date,
                x.title,
                arr(x.effects)
                    .slice(0, 2)
                    .join(' · ')
                    .replace(/<[^>]*>/g, '')
            )
        ); // eslint-disable-line no-undef
        if (window.HemiPartyPolitics)
            Object.entries(HemiPartyPolitics.state.parties).forEach(([pid, x]) => {
                const p = P.partyById(pid);
                if (p)
                    arr(x.history).forEach((h) => {
                        let t = h.title || '';
                        if (h.kind === 'elect' && arr(h.rows).length)
                            t = L('elected', { n: h.rows.slice().sort((a, b) => b.pct - a.pct)[0].name });
                        if (t) add('h' + h.id, 'party', h.key, `${p.name}: ${t}`);
                    });
            }); // eslint-disable-line no-undef
        const E = window.HemiEconomy && HemiEconomy.state;
        if (E)
            arr(E.events)
                .slice(-120)
                .forEach((v, i) => {
                    const b = E.dateBase;
                    if (!b) return;
                    const n = b.key + v.t,
                        k =
                            E.unit === 'year'
                                ? n * 10000 + 101
                                : E.unit === 'quarter'
                                  ? Math.floor(n / 4) * 10000 + ((n % 4) * 3 + 1) * 100 + 1
                                  : Math.floor(n / 12) * 10000 + ((n % 12) + 1) * 100 + 1;
                    add('c' + v.t + '_' + i, 'econ', k, v.key ? i18n(v.key, v.vars) : v.label);
                }); // eslint-disable-line no-undef
        const MC = {
            civil: 'society',
            localgov: 'gov',
            compact: 'party',
            campaigning: 'election',
            politicians: 'party',
            court: 'court',
            review: 'court',
            impeach: 'court',
            annals: 'gov',
        };
        Object.values(P.mods).forEach((m) =>
            arr(m.D && m.D.log).forEach((x) => add('m' + m.key + x.id, MC[m.key] || 'gov', x.key, x.title, x.text))
        );
        D().notes.forEach((n) =>
            out.push({
                id: 'z' + n.id,
                cat: n.cat || 'note',
                key: n.key || 0,
                title: n.title,
                text: n.text,
                note: n.id,
            })
        );
        const hid = new Set(D().hide);
        cache = out
            .filter((x) => !hid.has(x.id))
            .map((x, i) => ({ ...x, i }))
            .sort((a, b) => b.key - a.key || b.i - a.i);
        return cache;
    }
    function pick(all) {
        const off = M.ui.off || {},
            q = (M.ui.q || '').trim().toLowerCase(),
            a = P.keyOf(M.ui.from) || (/^\d{4}$/.test(M.ui.from || '') ? +M.ui.from * 10000 : 0),
            b = P.keyOf(M.ui.to) || (/^\d{4}$/.test(M.ui.to || '') ? +M.ui.to * 10000 + 1231 : 1e12);
        return all.filter(
            (x) =>
                !off[x.cat] &&
                (!q || (x.title + ' ' + x.text).toLowerCase().includes(q)) &&
                (!a || x.key >= a) &&
                x.key <= b
        );
    }
    const row = (x, tools) => (
        <div className={HemiGameUI.label('an-row an-' + x.cat)}>
            <small>
                {x.key ? (x.key % 10000 ? P.strOf(x.key) : L('year', { y: x.key / 10000 })) : C('noDate')}
            </small>
            <div>
                <b>{x.title}</b>
                {x.text ? <div className={'nw-dim'}>{x.text}</div> : ''}
            </div>
            <span className={'an-cat'}>{L('c_' + x.cat)}</span>
            {tools ? H.x('hide', x.id) : ''}
        </div>
    );
    const list = (l, n, tools) => {
        let y = null;
        return (
            <div className={'an-tl'}>
                {l.slice(0, n).map((x) => {
                    const yy = Math.floor(x.key / 10000);
                    const h =
                        yy !== y ? (
                            <h4>{HemiGameUI.content(yy ? esc(L('year', { y: yy })) : esc(C('noDate')))}</h4>
                        ) : (
                            ''
                        );
                    y = yy;
                    return (
                        <>
                            {HemiGameUI.content(h)}
                            {HemiGameUI.content(row(x, tools))}
                        </>
                    );
                })}
            </div>
        );
    };

    // ---- 화면 ----
    const begin = () =>
        D().on
            ? ''
            : H.card(
                  <>
                      <div>{L('beginT')}</div>
                      {H.row(H.btn('begin', L('begin'), 'nw-primary'))}
                  </>
              );
    const ec = (g, k) => {
        const l = inGov(g);
        return l.length ? { a: l[0].e[k], b: l[l.length - 1].e[k], m: avg(l.map((s) => s.e[k])) } : null;
    };
    // 공약 · 가결 법안까지 그 정권 동안의 성적
    function marks(g) {
        const to = g.to || P.nowKey() || 1e12,
            inR = (k) => k && k >= (g.from || 0) && k <= to,
            pl = P.mods.campaigning
                ? P.mods.campaigning.D.pledges.filter((p) => same(p.pid, g.pid) && inR(p.judged))
                : [],
            l = inGov(g);
        return {
            kept: pl.filter((p) => p.status === 'kept').length,
            broken: pl.filter((p) => p.status === 'broken').length,
            laws: collect().filter(
                (x) => x.cat === 'law' && x.id[0] === 'b' && inR(x.key) && /passed/.test(st(x.id.slice(1)))
            ).length,
            a: avg(l.map((s) => s.a)),
            events: collect().filter((x) => inR(x.key) && ['gov', 'society', 'court'].includes(x.cat)).length,
        };
    }
    const st = (id) => {
        const b = P.billOf(id);
        try {
            return b ? getBillOverallStatus(b) : '';
        } catch (e) {
            return '';
        }
    };
    const govBar = () => {
        const l = D().gov.filter((g) => g.from);
        if (l.length < 1) return '';
        const a = l[0].from,
            tot = Math.max(1, P.between(a, P.nowKey()));
        return (
            <div className={'an-bar'}>
                {l.map((g) => (
                    <button
                        type={'button'}
                        data-a={'pickGov'}
                        data-v={HemiGameUI.label(g.id)}
                        title={`${g.head || g.party} · ${lenText(daysOf(g))}`}
                        style={HemiGameUI.style(
                            'flex:' + Math.max(0.02, daysOf(g) / tot) + ';background:' + esc(g.color)
                        )}
                        className={HemiGameUI.label(same(M.ui.gov, g.id) ? 'on' : '')}
                        aria-label={g.head || g.party}
                    ></button>
                ))}
            </div>
        );
    };
    const view = {
        timeline() {
            const all = collect(),
                l = pick(all),
                off = M.ui.off || {},
                n = M.ui.n || 60;
            return (
                <>
                    {HemiGameUI.content(begin())}
                    {HemiGameUI.content(
                        H.row(
                            CAT.map((c) => (
                                <button
                                    type={'button'}
                                    className={HemiGameUI.label('nw-btn an-f' + (off[c] ? '' : ' on'))}
                                    data-a={'cat'}
                                    data-v={HemiGameUI.label(c)}
                                    aria-pressed={HemiGameUI.label(!off[c])}
                                >
                                    {L('c_' + c)}
                                </button>
                            ))
                        )
                    )}
                    {HemiGameUI.content(
                        H.grid(
                            <>
                                {HemiGameUI.content(H.txt('u/q', M.ui.q || '', L('find')))}
                                {HemiGameUI.content(H.txt('u/from', M.ui.from || '', L('from'), '2020'))}
                                {HemiGameUI.content(H.txt('u/to', M.ui.to || '', L('to'), '2026-12-31'))}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        l.length ? (
                            <>
                                {HemiGameUI.content(H.dim(L('count', { n: fmt(l.length) })))}
                                {HemiGameUI.content(list(l, n, true))}
                                {HemiGameUI.content(l.length > n ? H.row(H.btn('more', L('more'))) : '')}
                            </>
                        ) : (
                            H.empty(L('noTl'))
                        )
                    )}
                    {HemiGameUI.content(
                        D().hide.length ? H.row(H.btn('unhide', L('unhide', { n: D().hide.length }))) : ''
                    )}
                    {HemiGameUI.content(
                        H.sec(
                            L('noteT'),
                            <>
                                {HemiGameUI.content(
                                    <>
                                        {HemiGameUI.content(
                                            H.row(
                                                <>
                                                    <input
                                                        className={'nw-in'}
                                                        type={'text'}
                                                        id={'anD'}
                                                        placeholder={P.strOf(P.nowKey()) || 'YYYY-MM-DD'}
                                                        aria-label={C('date')}
                                                    />
                                                    <select className={'nw-in'} id={'anC'} aria-label={L('cat')}>
                                                        {CAT.slice()
                                                            .reverse()
                                                            .map((c) => (
                                                                <option value={HemiGameUI.label(c)}>
                                                                    {L('c_' + c)}
                                                                </option>
                                                            ))}
                                                    </select>
                                                </>
                                            )
                                        )}
                                        {HemiGameUI.content(
                                            <>
                                                <input
                                                    className={'nw-in'}
                                                    type={'text'}
                                                    id={'anT'}
                                                    placeholder={L('notePh')}
                                                    aria-label={L('noteT')}
                                                    data-enter={'note'}
                                                />
                                                <textarea
                                                    className={'nw-in'}
                                                    id={'anX'}
                                                    rows={'2'}
                                                    placeholder={L('textPh')}
                                                    aria-label={L('textPh')}
                                                ></textarea>
                                            </>
                                        )}
                                    </>
                                )}
                                {HemiGameUI.content(H.row(H.btn('note', C('add'), 'nw-primary')))}
                            </>
                        )
                    )}
                </>
            );
        },
        regimes() {
            const l = D().gov.slice().reverse();
            if (!l.length) return begin() || H.empty(L('noGov'));
            return (
                <>
                    {HemiGameUI.content(govBar())}
                    {HemiGameUI.content(
                        l.map((g, i) => {
                            const m = marks(g),
                                path = `d/gov/#${g.id}/`;
                            return (
                                <details
                                    {...HemiGameUI.fields('details', {
                                        class: 'pp-card pvk-card',
                                        'data-k': 'g' + g.id,
                                        ...HemiGameUI.props(
                                            same(M.ui.gov, g.id) || (!M.ui.gov && !i) ? 'open' : ''
                                        ),
                                    })}
                                >
                                    <summary>
                                        {H.dot(g.color)}
                                        {g.head || L('noHead')}{' '}
                                        <span className={'nw-dim'}>
                                            {g.party}
                                            {' · '}
                                            {lenText(daysOf(g))}
                                        </span>
                                        {g.regime ? (
                                            <>
                                                {HemiGameUI.content(' ')}
                                                {HemiGameUI.content(H.badge(L('rg_' + g.regime), 'bad'))}
                                            </>
                                        ) : (
                                            ''
                                        )}
                                    </summary>
                                    {'\n                '}
                                    {H.stat([
                                        [L('appr'), m.a == null ? '–' : m.a + '%'],
                                        [L('laws'), m.laws],
                                        [L('pledges'), `${m.kept}/${m.kept + m.broken}`],
                                    ])}
                                    {H.table(
                                        [L('ind'), L('atStart'), L('atEnd'), L('mean')],
                                        ECON.map((k) => {
                                            const e = ec(g, k);
                                            return [
                                                esc(L('i_' + k)),
                                                e ? e.a + '%' : '–',
                                                e ? e.b + '%' : '–',
                                                e ? e.m + '%' : '–',
                                            ];
                                        })
                                    )}
                                    {'\n                '}
                                    {g.with.length ? H.dim(L('withP', { p: g.with.join(', ') })) : ''}
                                    {H.grid(
                                        <>
                                            {HemiGameUI.content(H.txt(path + 'head', g.head, L('head')))}
                                            {HemiGameUI.content(H.txt(path + 'party', g.party, L('mainParty')))}
                                            {HemiGameUI.content(H.date(path + 'from', g.from, L('from')))}
                                            {HemiGameUI.content(
                                                g.to || g !== cur() ? H.date(path + 'to', g.to, L('to')) : ''
                                            )}
                                        </>
                                    )}
                                    {H.area(path + 'note', g.note || '', L('verdict'), 2)}
                                    {H.row(
                                        <>
                                            {HemiGameUI.content(
                                                H.btn('during', L('during', { n: m.events }), '', g.id)
                                            )}
                                            {HemiGameUI.content(
                                                g === cur() ? '' : H.btn('delG', C('remove'), 'nw-danger', g.id)
                                            )}
                                        </>
                                    )}
                                </details>
                            );
                        })
                    )}
                    {HemiGameUI.content(
                        H.row(
                            <>
                                {HemiGameUI.content(H.btn('addG', L('addG')))}
                                {HemiGameUI.content(H.btn('disp', L('chart')))}
                            </>
                        )
                    )}
                </>
            );
        },
        people() {
            const off = {};
            D().gov.forEach((g) => {
                if (g.head) {
                    const k = g.head;
                    (
                        off[k] ||
                        (off[k] = { n: k, role: g.role, days: 0, times: 0, party: g.party, color: g.color, a: [] })
                    ).days += Math.max(0, daysOf(g));
                    off[k].times++;
                    off[k].a.push(...inGov(g).map((s) => s.a));
                }
            });
            const rows = Object.values(off).sort((a, b) => b.days - a.days),
                pl = P.mods.politicians,
                car = pl
                    ? Object.entries(pl.D.ex)
                          .flatMap(([id, e]) =>
                              e.career
                                  .filter((c) => c.from && c.kind === 'cabinet')
                                  .map((c) => ({
                                      n: (pl.api.person(id) || {}).name,
                                      t: c.title,
                                      from: c.from,
                                      to: c.to,
                                  }))
                          )
                          .sort((a, b) => b.from - a.from)
                    : [];
            return (
                <>
                    {HemiGameUI.content(
                        rows.length
                            ? H.sec(
                                  L('headsT'),
                                  H.table(
                                      [L('nameC'), L('terms'), L('tenure'), L('appr')],
                                      rows.map((r) => [
                                          <>
                                              {HemiGameUI.content(H.dot(r.color))}
                                              {HemiGameUI.content(esc(r.n))}
                                          </>,
                                          r.times,
                                          esc(lenText(r.days)),
                                          r.a.length ? avg(r.a) + '%' : '–',
                                      ])
                                  )
                              )
                            : begin() || H.empty(L('noGov'))
                    )}
                    {HemiGameUI.content(
                        H.sec(
                            L('nowT'),
                            H.table(
                                [L('post'), L('nameC')],
                                [
                                    [esc(role('president')), esc(simState.president.name || '–')],
                                    [esc(role('pm')), esc(simState.pm.name || '–')],
                                    ...simState.cabinetMembers
                                        .filter((m) => m.name)
                                        .map((m) => [esc(m.position || ''), esc(m.name)]),
                                ]
                            )
                        )
                    )}
                    {HemiGameUI.content(
                        car.length
                            ? H.sec(
                                  L('carT'),
                                  H.table(
                                      [L('post'), L('nameC'), L('from'), L('to')],
                                      car
                                          .slice(0, 60)
                                          .map((c) => [
                                              esc(c.t),
                                              esc(c.n || '?'),
                                              esc(P.strOf(c.from)),
                                              esc(c.to ? (c.to > 1 ? P.strOf(c.to) : '–') : L('now')),
                                          ])
                                  )
                              )
                            : ''
                    )}
                </>
            );
        },
        when() {
            const k = P.keyOf(M.ui.when) || P.nowKey(),
                s = D()
                    .snaps.filter((x) => x.key <= k)
                    .pop(),
                g = D()
                    .gov.filter((x) => (x.from || 0) <= k && (!x.to || x.to >= k))
                    .pop();
            let out = (
                <>
                    {HemiGameUI.content(
                        H.grid(H.txt('u/when', M.ui.when || P.strOf(P.nowKey()), L('whenT'), 'YYYY-MM-DD'))
                    )}
                    {HemiGameUI.content(H.dim(L('whenHint')))}
                </>
            );
            if (!s)
                return (
                    <>
                        {HemiGameUI.content(out)}
                        {HemiGameUI.content(H.empty(L('noSnap')))}
                    </>
                );
            const seats = P.realParties()
                    .filter((p) => s.s[p.id])
                    .sort((a, b) => s.s[b.id] - s.s[a.id]),
                t = sum(Object.values(s.s)) || 1;
            return (
                <>
                    {HemiGameUI.content(out)}
                    {HemiGameUI.content(
                        H.sec(
                            `${P.dateText(k)}`,
                            <>
                                {HemiGameUI.content(
                                    <>
                                        {HemiGameUI.content(
                                            <>
                                                {HemiGameUI.content(
                                                    g
                                                        ? H.row(
                                                              <>
                                                                  {H.dot(g.color)}
                                                                  <b>{g.head || g.party}</b>
                                                                  <span className={'nw-dim'}>
                                                                      {g.role}
                                                                      {' · '}
                                                                      {g.party}
                                                                  </span>
                                                              </>
                                                          )
                                                        : ''
                                                )}
                                                {HemiGameUI.content(
                                                    H.stat([
                                                        [L('appr'), s.a + '%'],
                                                        [L('i_growth'), s.e.growth + '%'],
                                                        [L('i_unemp'), s.e.unemp + '%'],
                                                    ])
                                                )}
                                            </>
                                        )}
                                        {HemiGameUI.content(
                                            <div
                                                className={'an-bar'}
                                                style={HemiGameUI.style('pointer-events:none')}
                                            >
                                                {seats.map((p) => (
                                                    <span
                                                        style={HemiGameUI.style(
                                                            'flex:' + s.s[p.id] / t + ';background:' + esc(p.color)
                                                        )}
                                                    ></span>
                                                ))}
                                            </div>
                                        )}
                                    </>
                                )}
                                {HemiGameUI.content(
                                    H.table(
                                        [C('party'), L('seats'), L('prob')],
                                        seats.map((p) => [H.party(p), s.s[p.id], (s.v[p.id] || 0) + '%'])
                                    )
                                )}
                                {HemiGameUI.content(H.dim(L('asOf', { d: P.dateText(s.key) })))}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        H.sec(
                            L('around'),
                            list(
                                collect()
                                    .filter(
                                        (x) =>
                                            x.key &&
                                            Math.abs(P.between(x.key % 100 ? x.key : x.key + 101, k)) <= 92
                                    )
                                    .slice(0, 30),
                                30
                            ) || H.dim(L('noTl'))
                        )
                    )}
                </>
            );
        },
        report() {
            return (
                <>
                    {HemiGameUI.content(H.dim(L('repHint')))}
                    {HemiGameUI.content(H.grid(H.txt('u/repT', M.ui.repT || '', L('repTitle'), L('repPh'))))}
                    {HemiGameUI.content(
                        H.row(
                            <>
                                {HemiGameUI.content(H.btn('html', L('html'), 'nw-primary'))}
                                {HemiGameUI.content(H.btn('png', C('png')))}
                                {HemiGameUI.content(H.btn('csv', C('csv')))}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        H.sec(
                            L('recT'),
                            <>
                                {HemiGameUI.content(H.check('d/on', D().on, L('recOn')))}
                                {HemiGameUI.content(H.dim(L('snapN', { n: fmt(D().snaps.length) })))}
                                {HemiGameUI.content(
                                    H.row(
                                        <>
                                            {HemiGameUI.content(H.btn('snap', L('snapNow')))}
                                            {HemiGameUI.content(H.btn('wipe', L('wipe'), 'nw-danger'))}
                                        </>
                                    )
                                )}
                            </>
                        )
                    )}
                </>
            );
        },
    };
    // ---- 장기 그래프 ----
    function chart(kind) {
        const l = D().snaps.filter((s) => s.key);
        if (l.length < 2) return H.empty(L('chartSoon'));
        const W = 660,
            HH = 240,
            x0 = 34,
            xr = 100,
            a = l[0].key,
            span = Math.max(1, P.between(a, l[l.length - 1].key)),
            X = (k) => x0 + (P.between(a, k) / span) * (W - x0 - xr);
        let series;
        if (kind === 'prob' || kind === 'seats') {
            const f = kind === 'prob' ? 'v' : 's';
            series = P.realParties()
                .map((p) => ({ n: p.abbr || p.name.slice(0, 7), c: p.color, v: l.map((s) => num(s[f][p.id])) }))
                .filter((s) => Math.max(...s.v) > (f === 'v' ? 2 : 0))
                .sort((p, q) => q.v[q.v.length - 1] - p.v[p.v.length - 1])
                .slice(0, 9);
        } else if (kind === 'appr') series = [{ n: L('appr'), c: '#3987e5', v: l.map((s) => s.a) }];
        else
            series = ['growth', 'infl', 'unemp'].map((k, i) => ({
                n: L('i_' + k),
                c: ['#3987e5', '#e5484d', '#e0a73a'][i],
                v: l.map((s) => s.e[k]),
            }));
        const flat = series.flatMap((s) => s.v),
            hi = Math.max(1, ...flat) * 1.08,
            lo = Math.min(0, ...flat),
            Y = (v) => 12 + ((hi - v) / (hi - lo)) * (HH - 40),
            ends = series.map((s) => Y(s.v[s.v.length - 1])),
            ord = ends.map((y, i) => [y, i]).sort((p, q) => p[0] - q[0]);
        for (let i = 1; i < ord.length; i++) if (ord[i][0] - ord[i - 1][0] < 13) ord[i][0] = ord[i - 1][0] + 13;
        const ly = {};
        ord.forEach(([y, i]) => {
            ly[i] = y;
        });
        return (
            <svg
                className={'pvk-svg'}
                viewBox={HemiGameUI.label('0 0 ' + W + ' ' + HH)}
                role={'img'}
                aria-label={L('ch_' + kind)}
            >
                {D()
                    .gov.filter((g) => (g.from && g.from >= a) || g === D().gov[0])
                    .map((g) => {
                        const x1 = X(Math.max(a, g.from || a)),
                            x2 = X(g.to || l[l.length - 1].key);
                        return (
                            <>
                                <rect
                                    x={HemiGameUI.label(x1)}
                                    y={'12'}
                                    width={HemiGameUI.label(Math.max(0, x2 - x1))}
                                    height={HemiGameUI.label(HH - 40)}
                                    fill={g.color}
                                    opacity={'.09'}
                                >
                                    <title>{g.head || g.party}</title>
                                </rect>
                                <rect
                                    x={HemiGameUI.label(x1)}
                                    y={HemiGameUI.label(HH - 28)}
                                    width={HemiGameUI.label(Math.max(0, x2 - x1))}
                                    height={'4'}
                                    fill={g.color}
                                ></rect>
                            </>
                        );
                    })}
                {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                    const v = lo + (hi - lo) * f;
                    return (
                        <>
                            <line
                                x1={HemiGameUI.label(x0)}
                                x2={HemiGameUI.label(W - xr)}
                                y1={HemiGameUI.label(Y(v))}
                                y2={HemiGameUI.label(Y(v))}
                                stroke={'currentColor'}
                                opacity={'.12'}
                            ></line>
                            <text {...HemiGameUI.fields('text', { x: x0 - 5, y: Y(v) + 4, 'text-anchor': 'end' })}>
                                {HemiGameUI.content(r1(v) >= 20 ? Math.round(v) : r1(v))}
                            </text>
                        </>
                    );
                })}
                {series.map((s, i) => (
                    <>
                        {HemiGameUI.content(
                            P.line(
                                s.v.map((v, j) => `${X(l[j].key).toFixed(1)},${Y(v).toFixed(1)}`).join(' '),
                                s.c,
                                2
                            )
                        )}
                        <text x={HemiGameUI.label(W - xr + 8)} y={HemiGameUI.label(ly[i] + 4)}>
                            <tspan fill={s.c}>{'● '}</tspan>
                            {s.n} {HemiGameUI.content(s.v[s.v.length - 1])}
                        </text>
                    </>
                ))}
                <text x={HemiGameUI.label(x0)} y={HemiGameUI.label(HH - 6)}>
                    {P.strOf(a)}
                </text>
                <text {...HemiGameUI.fields('text', { x: W - xr, y: HH - 6, 'text-anchor': 'end' })}>
                    {P.strOf(l[l.length - 1].key)}
                </text>
            </svg>
        );
    }
    const repTitle = () => (M.ui.repT || '').trim() || L('repPh');
    function html() {
        const all = collect().slice().reverse(),
            th = (a) =>
                `<tr>${HemiGameUI.joinViews(
                    a.map((x) => `<th>${x}</th>`),
                    ''
                )}</tr>`,
            tr = (a) =>
                `<tr>${HemiGameUI.joinViews(
                    a.map((x) => `<td>${x}</td>`),
                    ''
                )}</tr>`;
        return (
            `<!DOCTYPE html><html lang="${document.documentElement.lang || 'ko'}"><head><meta charset="utf-8"><title>${esc(repTitle())}</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:860px;margin:40px auto;padding:0 20px;color:#1d1d1f}h1{font-size:2rem}h2{margin-top:2.2em;border-bottom:2px solid #1d1d1f}table{border-collapse:collapse;width:100%;font-size:.9rem}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #ddd}small{color:#777}svg{width:100%;font-size:11px}</style></head><body><h1>${esc(repTitle())}</h1><p><small>${esc(P.dateText(P.nowKey()))}</small></p>` +
            `<h2>${esc(L('v_regimes'))}</h2><table>${th([L('head'), L('mainParty'), L('from'), L('tenure'), L('appr'), L('laws'), L('i_growth')].map(esc))}${HemiGameUI.joinViews(
                D().gov.map((g) => {
                    const m = marks(g),
                        e = ec(g, 'growth');
                    return tr([
                        esc(g.head),
                        esc(g.party),
                        esc(P.dateText(g.from)),
                        esc(lenText(daysOf(g))),
                        m.a == null ? '–' : m.a + '%',
                        m.laws,
                        e ? e.m + '%' : '–',
                    ]);
                }),
                ''
            )}</table>${HemiGameUI.joinViews(
                D()
                    .gov.filter((g) => g.note)
                    .map((g) => `<p><b>${esc(g.head)}</b> — ${esc(g.note)}</p>`),
                ''
            )}` +
            (D().snaps.filter((s) => s.key).length > 1
                ? `<h2>${esc(L('chart'))}</h2>${HemiGameUI.joinViews(
                      ['prob', 'seats', 'appr', 'econ'].map(
                          (k) =>
                              `<h3>${esc(L('ch_' + k))}</h3>${HemiGameUI.nativeNodes(chart(k)).firstElementChild?.outerHTML || ''}`
                      ),
                      ''
                  )}`
                : '') +
            `<h2>${esc(L('v_timeline'))}</h2><table>${HemiGameUI.joinViews(
                all.map((x) =>
                    tr([
                        `<small>${esc(x.key ? (x.key % 10000 ? P.dateText(x.key) : x.key / 10000) : '–')}</small>`,
                        `<b>${esc(x.title)}</b>${x.text ? `<br><small>${esc(x.text)}</small>` : ''}`,
                        esc(L('c_' + x.cat)),
                    ])
                ),
                ''
            )}</table></body></html>`
        );
    }

    const M = P.module({
        key: 'annals',
        main: 'nation',
        sub: 'annals',
        after: 'subTabPoliticians',
        fresh,
        views: ['timeline', 'regimes', 'people', 'when', 'report'],
        view,
        clean(d) {
            d.on = !!d.on;
            ['gov', 'snaps', 'notes', 'hide'].forEach((k) => {
                d[k] = arr(d[k]);
            });
            d.gov = d.gov.filter((g) => g && g.id).map((g) => ({ ...g, with: arr(g.with) }));
            d.snaps = d.snaps.filter((s) => s && s.e).map((s) => ({ ...s, v: obj(s.v), s: obj(s.s) }));
            lastSig = '';
            cache = null;
        },
        day(c) {
            if (!D().on) return;
            sync();
            if (c.months) {
                snap();
                M.touched = true;
            }
        },
        on: {
            begin() {
                D().on = true;
                lastSig = '';
                sync();
            },
            cat(v) {
                const o = M.ui.off || (M.ui.off = {});
                o[v] = !o[v];
                M.render();
                return false;
            },
            more() {
                M.ui.n = (M.ui.n || 60) + 120;
                M.render();
                return false;
            },
            hide(v) {
                if (v[0] === 'z') D().notes = D().notes.filter((n) => 'z' + n.id !== v);
                else D().hide.push(v);
                cache = null;
            },
            unhide() {
                D().hide = [];
                cache = null;
            },
            note() {
                const i = document.getElementById('anT'),
                    t = i.value.trim();
                if (!t) {
                    showCustomAlert(L('needNote'));
                    return false;
                }
                note(
                    t,
                    document.getElementById('anX').value.trim(),
                    document.getElementById('anC').value,
                    P.keyOf(document.getElementById('anD').value) || P.nowKey()
                );
                i.value = '';
                document.getElementById('anX').value = '';
            },
            pickGov(v) {
                M.ui.gov = v;
                M.render();
                return false;
            },
            during(v) {
                const g = D().gov.find((x) => same(x.id, v));
                M.ui.from = P.strOf(g.from);
                M.ui.to = g.to ? P.strOf(g.to) : '';
                M.ui.view = 'timeline';
                M.render();
                return false;
            },
            delG(v) {
                D().gov = D().gov.filter((g) => !same(g.id, v));
            },
            addG() {
                const f = D().gov[0],
                    to = f && f.from ? f.from : P.nowKey();
                D().gov.unshift({
                    id: newId('g'),
                    head: '',
                    role: role(head().k),
                    pid: '',
                    party: '',
                    color: '#888888',
                    with: [],
                    regime: '',
                    from: to ? P.keyAdd(to, -1460) : null,
                    to,
                    kept: true,
                });
                M.ui.gov = D().gov[0].id;
                D().on = true;
            },
            disp() {
                M.showDisp();
                return false;
            },
            chart(v) {
                M.ui.chart = v;
                M.drawDisp();
                return false;
            },
            html() {
                P.save(`${P.fileBase()}_${repTitle()}.html`, html(), 'text/html;charset=utf-8');
                return false;
            },
            png() {
                P.cardImage(`${repTitle()}.png`, {
                    title: repTitle(),
                    sub: P.dateText(P.nowKey()),
                    sections: [
                        {
                            title: L('v_regimes'),
                            lines: D().gov.map((g) => ({
                                l: `${g.head || '–'} (${g.party})`,
                                r: lenText(daysOf(g)),
                                color: g.color,
                            })),
                        },
                        {
                            title: L('v_timeline'),
                            lines: pick(collect())
                                .slice(0, 28)
                                .reverse()
                                .map((x) => ({
                                    l: x.title,
                                    r: x.key
                                        ? P.strOf(x.key % 10000 ? x.key : x.key + 101).slice(
                                              0,
                                              x.key % 10000 ? 10 : 4
                                          )
                                        : '',
                                })),
                        },
                    ],
                });
                return false;
            },
            csv() {
                P.csv(repTitle(), [
                    [C('date'), L('cat'), L('titleC'), L('textPh')],
                    ...pick(collect())
                        .slice()
                        .reverse()
                        .map((x) => [
                            x.key ? (x.key % 10000 ? P.strOf(x.key) : x.key / 10000) : '',
                            L('c_' + x.cat),
                            x.title,
                            x.text,
                        ]),
                ]);
                return false;
            },
            snap() {
                D().on = true;
                sync();
                snap();
            },
            wipe() {
                showCustomConfirm(L('wipeAsk'), () => {
                    D().gov = [];
                    D().snaps = [];
                    D().on = false;
                    lastSig = '';
                    M.done();
                });
                return false;
            },
        },
        disp: {
            draw(box) {
                const k = M.ui.chart || 'prob';
                HemiGameUI.surface(
                    box,
                    <>
                        <h3>{L('chart')}</h3>
                        <div className={'pp-seg'}>
                            {['prob', 'seats', 'appr', 'econ'].map((c) => (
                                <button
                                    type={'button'}
                                    data-a={'chart'}
                                    data-v={HemiGameUI.label(c)}
                                    className={HemiGameUI.label(c === k ? 'on' : '')}
                                    aria-pressed={HemiGameUI.label(c === k)}
                                >
                                    {L('ch_' + c)}
                                </button>
                            ))}
                        </div>
                        {chart(k)}
                        {H.dim(L('bandHint'))}
                    </>
                );
            },
        },
    });
    const D = () => M.D,
        L = M.L;
    function note(title, text, cat, key) {
        D().notes.push({
            id: newId('n'),
            title: title.slice(0, 140),
            text: (text || '').slice(0, 1000),
            cat: CAT.includes(cat) ? cat : 'note',
            key: key || 0,
        });
        cache = null;
    }
    P.wrap('refreshUI', function (o, a) {
        const r = o.apply(this, a);
        sync();
        return r;
    });
    P.css(
        '.an-tl h4 { margin: 14px 0 4px; font-size: .84rem; color: var(--pv-text); } .an-row { display: grid; grid-template-columns: 78px 1fr auto auto; gap: 8px; align-items: start; padding: 7px 0; border-bottom: 1px solid var(--pv-line); font-size: .84rem; color: var(--pv-text); } .an-row small { color: var(--pv-dim); font-size: .72rem; line-height: 1.7; } .an-row b { font-weight: 500; } .an-cat { font-size: .7rem; color: var(--pv-dim); white-space: nowrap; line-height: 1.8; } .an-f:not(.on) { opacity: .45; } .an-bar { display: flex; height: 18px; gap: 2px; margin: 8px 0; } .an-bar > * { min-width: 3px; border: 0; padding: 0; } .an-bar button { cursor: pointer; } .an-bar button.on { outline: 2px solid var(--pv-text); outline-offset: 1px; }'
    );
    M.api = { collect, sync, snap, note, chart, html, gov: () => D().gov };
    P.rule('annals', {
        cond: { regime_count: (v) => P.cmp(D().gov.length, v) },
        eff: {
            history_note: (v) => {
                if (v.title || v.text) {
                    note(v.title || v.text, v.title ? v.text : '', 'note', P.nowKey());
                    M.done();
                }
            },
        },
    });
})();
