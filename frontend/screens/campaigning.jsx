// ===== 선거운동 (1.7.7) — 여론 › 선거운동 =====
// 선거마다 기간 · 얼굴(후보) · 일정 · 유세 · 광고 · 토론 · 자금 · 공약을 다룬다. 효과는 그날 바로 정당 지지율(전국)과 지역구 성향(유세한 지역)에 더해지고, 여론조사로 흐름을 남긴다.
// 개표하면(여론 › 개표) 그 결과를 가져와 마지막 조사와 견주고, 공약은 기한까지 지켜졌는지 본다.
/* global i18n, elecRecords, presElectionRecords, showCustomAlert, showCustomConfirm, switchMainTab, elecSwitchSub, switchSubTab, simulate */
(function () {
    'use strict';
    const P = window.HemiKit;
    if (!P) return;
    const { H, C, esc, arr, obj, num, sum, clamp, r1, same, newId, fmt } = P;
    const KIND = ['house', 'pres', 'local'],
        ADS = { tv: [400, 1], online: [150, 0.55], poster: [80, 0.35] },
        FIELD = ['economy', 'welfare', 'labour', 'education', 'defence', 'environment', 'justice', 'other'],
        IND = ['', 'growth', 'infl', 'unemp', 'balance', 'debt', 'mood'];
    const fresh = () => ({
        cps: [],
        pledges: [],
        funds: {},
        law: { limit: 3000, donate: 500, subsidy: 400 },
        auto: true,
        events: true,
        log: [],
    });
    const ps = () => P.realParties().filter((p) => !['dissolved', 'banned'].includes(p.status)),
        pt = (id) => P.partyById(id),
        pn = (id) => (pt(id) || {}).name || '?',
        cur = () => D().cps.find((c) => c.status !== 'done') || null,
        cp = (id) => D().cps.find((c) => same(c.id, id)),
        on = () => D().cps.find((c) => c.status === 'on') || null;
    const look = (id) =>
            D().funds[id] || { cash: Math.round(300 + P.shareOf(pt(id) || {}, 'house') * 25), raised: 0 },
        purse = (id) => D().funds[id] || (D().funds[id] = look(id)); // look: 보기만 할 때
    const spent = (c, id) => num(c.spent[id]),
        face = (c, id) => c.faces[id] || (c.faces[id] = { name: (pt(id) || {}).leaderName || '', appeal: 50 });
    const pays = (c, id, n) => {
        const f = purse(id);
        if (f.cash < n) return false;
        f.cash -= n;
        c.spent[id] = spent(c, id) + n;
        if (D().law.limit && c.spent[id] > D().law.limit && !c.over[id]) {
            c.over[id] = true;
            shift(c, id, -1.5);
            M.log('law', L('lOver', { p: pn(id) }), '', { cid: c.id });
        }
        return true;
    };
    // 전국 지지율에 더하고 선거운동 몫으로 적어 둔다
    function shift(c, id, v) {
        v = r1(v * 10) / 10;
        if (!v) return;
        c.eff[id] = Math.round((num(c.eff[id]) + v) * 100) / 100;
        c.pend[id] = num(c.pend[id]) + v;
        if (Math.abs(c.pend[id]) >= 0.1) {
            const x = r1(c.pend[id]);
            P.addProb(id, x);
            c.pend[id] -= x;
        }
    }
    const areaOf = (id) => P.areas().find((a) => a.id === id) || null;

    // ---- 하는 일 ----
    function rally(c, id, aid, money) {
        const a = areaOf(aid);
        if (!a || !pays(c, id, money)) return false;
        const reg = c.reg[aid] || (c.reg[aid] = {}),
            had = c.rallies.filter((r) => same(r.pid, id) && r.area === aid).length,
            gain =
                Math.sqrt(money / 50) *
                (0.35 + face(c, id).appeal / 100) *
                Math.pow(0.75, had) *
                (0.7 + gameSession.random() * 0.6);
        reg[id] = r1(num(reg[id]) + gain);
        if (a.keys.length) P.nudge(a.keys, id, r1(gain), c.kind === 'house' ? c.ch : 'house');
        shift(c, id, ((gain * P.areaPop(a)) / P.nationPop()) * 0.6);
        c.rallies.unshift({ key: P.nowKey(), pid: String(id), area: aid, gain: r1(gain), money });
        c.rallies = c.rallies.slice(0, 300);
        return gain;
    }
    function ad(c, id, kind) {
        const [cost, k] = ADS[kind];
        if (!pays(c, id, cost)) return false;
        const n = c.ads.filter((x) => same(x.pid, id) && x.kind === kind).length,
            g = k * Math.pow(0.85, n) * (0.6 + gameSession.random() * 0.8);
        shift(c, id, g);
        c.ads.unshift({ key: P.nowKey(), pid: String(id), kind, gain: Math.round(g * 100) / 100 });
        return g;
    }
    function debate(c, d) {
        d.rows = d.who
            .map((id) => ({
                pid: id,
                s: Math.round(clamp(35 + face(c, id).appeal * 0.4 + (gameSession.random() - 0.5) * 50)),
            }))
            .sort((a, b) => b.s - a.s);
        const avg = sum(d.rows.map((r) => r.s)) / (d.rows.length || 1),
            w = d.kind === 'pres' ? 1.4 : 1;
        d.rows.forEach((r) => shift(c, r.pid, ((r.s - avg) / 18) * w));
        d.done = P.nowKey();
        M.log(
            'debate',
            L('lDebate', { title: d.title, p: pn(d.rows[0].pid) }),
            d.rows.map((r) => `${face(c, r.pid).name || pn(r.pid)} ${r.s}`).join(' · '),
            { cid: c.id }
        );
    }
    function trouble(c, id, kind, hit) {
        shift(c, id, -hit);
        const f = face(c, id);
        if (kind === 'quit') {
            c.quit = [...new Set([...arr(c.quit), String(id)])];
            f.name = '';
            f.appeal = 35;
        }
        M.log('event', L('ev_' + kind, { p: pn(id), n: f.name || pn(id) }), L('lHit', { v: r1(hit) }), {
            cid: c.id,
            how: kind,
            party: String(id),
            hit,
        });
    }
    function poll(c) {
        const v = {},
            all = ps()
                .map((p) => [
                    p.id,
                    P.probOf(p, c.ch) * (1 + (gameSession.random() - 0.5) * 0.06) +
                        (gameSession.random() - 0.5) * 1.2,
                ])
                .map(([k, x]) => [k, Math.max(0, x)]),
            t = sum(all.map((x) => x[1])) || 1;
        all.forEach(([k, x]) => {
            v[k] = r1((x / t) * 100);
        });
        c.polls.push({ key: P.nowKey(), v });
        if (c.polls.length > 60) c.polls = c.polls.filter((_, i) => i % 2 === 0 || i > c.polls.length - 20);
    }

    function begin(c) {
        c.status = 'on';
        if (!c.start) c.start = P.nowKey();
        if (!c.end && c.start) c.end = P.keyAdd(c.start, 21);
        c.base = {};
        ps().forEach((p) => {
            c.base[p.id] = P.probOf(p, c.ch);
            purse(p.id);
            face(c, p.id);
        });
        poll(c);
        M.log('start', L('lStart', { title: c.title }), '', { cid: c.id });
    }
    function finish(c, k) {
        if (c.status === 'done') return;
        k = k || P.nowKey();
        if (c.status === 'on') {
            poll(c);
            c.polls[c.polls.length - 1].key = k;
        }
        c.status = 'done';
        c.closed = k;
        c.seen = recIds(c);
        M.log('end', L('lEnd', { title: c.title }), '', { cid: c.id });
    }
    const recList = (c) =>
            c.kind === 'pres'
                ? arr(simState.presElectionRecords)
                : c.kind === 'house'
                  ? arr(simState.elecRecords).filter((r) => (r.chamberType || 'house') === c.ch)
                  : [],
        recIds = (c) => recList(c).map((r) => String(r.id));
    // 새로 저장된 개표 기록을 끝난 선거운동에 붙인다
    function take(c, r) {
        if (!r) return false;
        const v = {},
            src = arr(r.parties).length ? r.parties : arr(r.candidates);
        src.forEach((p) => {
            const id = p.id ?? p.partyId,
                x = Number(p.prob ?? p.share ?? p.pct);
            if (id != null && Number.isFinite(x)) v[id] = x;
        });
        const t = sum(Object.values(v)) || 1;
        Object.keys(v).forEach((k) => {
            v[k] = r1((v[k] / t) * 100);
        });
        c.result = {
            title: r.title || '',
            v,
            seats: Object.fromEntries(src.filter((p) => p.seats != null).map((p) => [p.id ?? p.partyId, p.seats])),
        };
        M.log('result', L('lResult', { title: c.title }), '', { cid: c.id });
        return true;
    }
    function watch() {
        const c = D().cps.find((x) => x.status === 'done' && !x.result && x.seen);
        if (!c) return;
        const r = recList(c).find((x) => !c.seen.includes(String(x.id)));
        if (r && take(c, r)) M.touched = true;
    }

    // ---- 하루 ----
    function day(c0) {
        if (c0.months)
            ps().forEach((p) => {
                const f = D().funds[p.id];
                if (!f) return;
                const s = P.shareOf(p, 'house') / 100,
                    m = Math.min(c0.months, 24),
                    give =
                        Math.min(
                            num(D().law.donate) || 1e9,
                            60 + P.probOf(p, 'house') * 9 * (0.7 + gameSession.random() * 0.6)
                        ) * m;
                f.cash = Math.round(f.cash + num(D().law.subsidy) * s * m + give);
                f.raised = Math.round(f.raised + give);
            });
        checkPledges(c0.now);
        let k = c0.before;
        const days = Math.min(c0.days, 120);
        for (let i = 0; i < days; i++) {
            k = P.keyAdd(k, 1);
            const c =
                on() || D().cps.find((x) => x.status === 'plan' && x.start && x.start <= k && x.start > c0.before);
            if (!c) break;
            if (c.status === 'plan') begin(c);
            c.sched.filter((s) => !s.done && s.key && s.key <= k).forEach((s) => run(c, s));
            c.debates.filter((d) => !d.done && d.key && d.key <= k).forEach((d) => debate(c, d));
            if (D().auto)
                ps().forEach((p) => {
                    if (same(p.id, c.mine) || gameSession.random() > 0.16) return;
                    const f = purse(p.id),
                        room = D().law.limit ? D().law.limit - spent(c, p.id) : 1e9;
                    if (f.cash < 80 || room < 80) return;
                    const as = P.areas(),
                        r = gameSession.random();
                    if (r < 0.6)
                        rally(
                            c,
                            p.id,
                            as[Math.floor(gameSession.random() * as.length)].id,
                            Math.min(200, 50 + Math.round((Math.min(f.cash, room) - 50) * 0.15))
                        );
                    else {
                        const q = Object.keys(ADS).filter((x) => ADS[x][0] <= Math.min(f.cash, room));
                        if (q.length) ad(c, p.id, q[Math.floor(gameSession.random() * q.length)]);
                    }
                });
            if (D().events && gameSession.random() < 0.045) {
                const p = ps().filter((q) => P.probOf(q, c.ch) > 2);
                if (p.length) {
                    const x = p[Math.floor(gameSession.random() * p.length)],
                        r = gameSession.random();
                    trouble(
                        c,
                        x.id,
                        r < 0.55 ? 'gaffe' : r < 0.85 ? 'scandal' : r < 0.95 ? 'uturn' : 'quit',
                        r < 0.55 ? 0.4 + gameSession.random() : 1 + gameSession.random() * 2
                    );
                }
            }
            if (P.between(c.polls.length ? c.polls[c.polls.length - 1].key : c.start, k) >= 5) {
                const key = k;
                poll(c);
                c.polls[c.polls.length - 1].key = key;
            }
            if (c.end && k >= c.end) {
                finish(c, k);
                P.toast(L('dayToast', { title: c.title }));
            }
        }
    }
    function run(c, s) {
        s.done = P.nowKey();
        if (s.kind === 'rally') {
            const g = rally(c, s.pid, s.area, 100);
            s.note = g ? L('gained', { v: r1(g) }) : L('noMoney');
        } else if (s.kind === 'ad') {
            const g = ad(c, s.pid, 'tv');
            s.note = g ? L('gained', { v: r1(g) }) : L('noMoney');
        }
    }

    // ---- 공약 ----
    const indNow = (k) => {
            const e = P.econ();
            return e ? Number(e[k]) || 0 : null;
        },
        hits = (p) => {
            const v = indNow(p.ind);
            return v != null && (p.op === 'lte' ? v <= p.target : v >= p.target);
        };
    function judge(p, how) {
        if (p.status === how) return;
        p.status = how;
        p.judged = P.nowKey();
        if (how !== 'open') {
            const x = pt(p.pid),
                gov = x && P.isGov(x);
            if (x) P.addProb(x.id, how === 'kept' ? 0.6 : -0.8, 'affair');
            if (gov) P.addAppr(how === 'kept' ? 1 : -1.5, 'affair');
            M.log('pledge', L(how === 'kept' ? 'lKept' : 'lBroke', { p: pn(p.pid), t: p.title }), '', {
                plid: p.id,
                how,
                party: String(p.pid),
            });
        }
    }
    function checkPledges(now) {
        D().pledges.forEach((p) => {
            if (p.status !== 'open') return;
            if (p.billId) {
                const b = P.billOf(p.billId),
                    s = b && getBillOverallStatus(b);
                if (s === 'passed') judge(p, 'kept');
            }
            if (p.status === 'open' && p.due && p.due < now)
                judge(p, p.ind ? (hits(p) ? 'kept' : 'broken') : 'broken');
        });
    } // eslint-disable-line no-undef

    // ---- 화면 ----
    const chart = (c) => {
        const pl = c.polls;
        if (pl.length < 2) return H.dim(L('pollSoon'));
        const W = 640,
            HH = 220,
            l = 30,
            r = 96,
            top = Math.max(10, ...pl.flatMap((p) => Object.values(p.v))) * 1.1,
            d0 = pl[0].key,
            span = Math.max(1, P.between(d0, pl[pl.length - 1].key)),
            X = (k) => l + (P.between(d0, k) / span) * (W - l - r),
            Y = (v) => 10 + (1 - v / top) * (HH - 34),
            list = ps()
                .filter((p) => pl.some((q) => q.v[p.id] > 2))
                .sort((a, b) => (pl[pl.length - 1].v[b.id] || 0) - (pl[pl.length - 1].v[a.id] || 0))
                .slice(0, 8);
        const ys = list.map((p) => Y(pl[pl.length - 1].v[p.id] || 0));
        for (let i = 1; i < ys.length; i++) if (ys[i] - ys[i - 1] < 13) ys[i] = ys[i - 1] + 13;
        return (
            <svg
                className={'pvk-svg'}
                viewBox={HemiGameUI.label('0 0 ' + W + ' ' + HH)}
                role={'img'}
                aria-label={L('pollT')}
            >
                {[0, 0.25, 0.5, 0.75, 1].map((f) => (
                    <>
                        <line
                            x1={HemiGameUI.label(l)}
                            x2={HemiGameUI.label(W - r)}
                            y1={HemiGameUI.label(Y(top * f))}
                            y2={HemiGameUI.label(Y(top * f))}
                            stroke={'currentColor'}
                            opacity={'.12'}
                        ></line>
                        <text
                            {...HemiGameUI.fields('text', { x: l - 5, y: Y(top * f) + 4, 'text-anchor': 'end' })}
                        >
                            {HemiGameUI.content(Math.round(top * f))}
                        </text>
                    </>
                ))}
                {list.map((p, i) => (
                    <>
                        {HemiGameUI.content(
                            P.line(
                                pl.map((q) => `${X(q.key).toFixed(1)},${Y(q.v[p.id] || 0).toFixed(1)}`).join(' '),
                                p.color
                            )
                        )}
                        <circle
                            cx={HemiGameUI.label(X(pl[pl.length - 1].key))}
                            cy={HemiGameUI.label(Y(pl[pl.length - 1].v[p.id] || 0))}
                            r={'3.5'}
                            fill={p.color}
                        ></circle>
                        <text x={HemiGameUI.label(W - r + 9)} y={HemiGameUI.label(ys[i] + 4)}>
                            {shortOf(p)} {HemiGameUI.content(pl[pl.length - 1].v[p.id] || 0)}%
                        </text>
                    </>
                ))}
                <text x={HemiGameUI.label(l)} y={HemiGameUI.label(HH - 6)}>
                    {P.strOf(d0)}
                </text>
                <text {...HemiGameUI.fields('text', { x: W - r, y: HH - 6, 'text-anchor': 'end' })}>
                    {P.strOf(pl[pl.length - 1].key)}
                </text>
            </svg>
        );
    };
    const shortOf = (p) => p.abbr || (p.name.length > 7 ? p.name.slice(0, 6) + '…' : p.name);
    const areaSel = (id, v) => (
        <select className={'nw-in nw-grow'} id={HemiGameUI.label(id)} aria-label={L('area')}>
            {P.areas().map((a) => (
                <option
                    {...HemiGameUI.fields('option', {
                        value: esc(a.id),
                        ...HemiGameUI.props(a.id === v ? 'selected' : ''),
                    })}
                >
                    {a.name}
                </option>
            ))}
        </select>
    );
    const need = () =>
        H.empty(
            L('noCp'),
            HemiGameUI.joinViews(KIND.map((k) => H.btn('new', '+ ' + L('k_' + k), k === 'house' ? 'nw-primary' : '', k)), ' ')
        );
    const view = {
        plan() {
            const c = cur();
            if (!c) return need();
            const path = `d/cps/#${c.id}/`,
                mine = pt(c.mine);
            return (
                <>
                    {HemiGameUI.content(
                        H.card(
                            <>
                                {HemiGameUI.content(
                                    H.row(
                                        <>
                                            <b>{c.title}</b>
                                            {H.badge(L('st_' + c.status), c.status === 'on' ? 'good' : '')}
                                            <span style={HemiGameUI.style('flex:1')}></span>
                                            {c.end && c.status === 'on' ? (
                                                <b>
                                                    D-
                                                    {HemiGameUI.content(Math.max(0, P.between(P.nowKey(), c.end)))}
                                                </b>
                                            ) : (
                                                ''
                                            )}
                                        </>
                                    )
                                )}
                                {HemiGameUI.content(
                                    H.grid(
                                        <>
                                            {HemiGameUI.content(H.txt(path + 'title', c.title, L('title')))}
                                            {HemiGameUI.content(
                                                H.sel(
                                                    path + 'kind',
                                                    c.kind,
                                                    KIND.map((k) => [k, L('k_' + k)]),
                                                    L('kind')
                                                )
                                            )}
                                            {HemiGameUI.content(
                                                c.kind === 'house' && P.chambers().length > 1
                                                    ? H.sel(
                                                          path + 'ch',
                                                          c.ch,
                                                          P.chambers().map((x) => [x, P.chName(x)]),
                                                          L('chamber')
                                                      )
                                                    : ''
                                            )}
                                            {HemiGameUI.content(H.date(path + 'start', c.start, L('start')))}
                                            {HemiGameUI.content(H.date(path + 'end', c.end, L('end')))}
                                            {HemiGameUI.content(
                                                H.sel(path + 'mine', c.mine, H.partyOpts(false, ps()), L('mine'))
                                            )}
                                        </>
                                    )
                                )}
                                {HemiGameUI.content('\n                ')}
                                {HemiGameUI.content(
                                    H.row(
                                        <>
                                            {HemiGameUI.content(
                                                c.status === 'plan'
                                                    ? H.btn('begin', L('begin'), 'nw-primary', c.id)
                                                    : H.btn('finish', L('finish'), '', c.id)
                                            )}
                                            {HemiGameUI.content(H.btn('disp', L('openDisp')))}
                                            {HemiGameUI.content(H.btn('del', C('remove'), 'nw-danger', c.id))}
                                        </>
                                    )
                                )}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        c.status === 'on' && mine
                            ? H.sec(
                                  L('actT', { p: mine.name }),
                                  <>
                                      {HemiGameUI.content(
                                          H.dim(
                                              L('money', {
                                                  cash: fmt(purse(mine.id).cash),
                                                  spent: fmt(spent(c, mine.id)),
                                                  limit: D().law.limit ? fmt(D().law.limit) : '∞',
                                              })
                                          )
                                      )}
                                      {HemiGameUI.content(
                                          H.row(
                                              <>
                                                  {areaSel('cgArea', M.ui.area)}
                                                  <select
                                                      className={'nw-in'}
                                                      id={'cgMoney'}
                                                      aria-label={L('budget')}
                                                  >
                                                      {[50, 100, 200, 400].map((n) => (
                                                          <option
                                                              {...HemiGameUI.fields('option', {
                                                                  value: n,
                                                                  ...HemiGameUI.props(n === 100 ? 'selected' : ''),
                                                              })}
                                                          >
                                                              {L('cost', { n })}
                                                          </option>
                                                      ))}
                                                  </select>
                                                  {H.btn('rally', L('rally'), 'nw-primary', c.id)}
                                              </>
                                          )
                                      )}
                                      {HemiGameUI.content(
                                          H.row(
                                              HemiGameUI.joinViews(
                                                  Object.entries(ADS).map(([k, x]) =>
                                                      H.btn(
                                                          'ad',
                                                          `${L('ad_' + k)} ${x[0]}`,
                                                          '',
                                                          c.id + '|' + k,
                                                          purse(mine.id).cash < x[0]
                                                      )
                                                  ),
                                                  ''
                                              )
                                          )
                                      )}
                                      {HemiGameUI.content(
                                          c.rallies.filter((r) => same(r.pid, c.mine)).length
                                              ? H.table(
                                                    [C('date'), L('area'), L('gain')],
                                                    c.rallies
                                                        .filter((r) => same(r.pid, c.mine))
                                                        .slice(0, 8)
                                                        .map((r) => [
                                                            esc(P.strOf(r.key)),
                                                            esc((areaOf(r.area) || {}).name || '?'),
                                                            `+${r.gain}`,
                                                        ])
                                                )
                                              : ''
                                      )}
                                  </>
                              )
                            : ''
                    )}
                    {HemiGameUI.content(
                        H.sec(
                            L('schedT'),
                            <>
                                {HemiGameUI.content(
                                    H.row(
                                        <>
                                            <input
                                                className={'nw-in'}
                                                type={'text'}
                                                id={'cgWhen'}
                                                placeholder={P.strOf(P.nowKey()) || 'YYYY-MM-DD'}
                                                aria-label={C('date')}
                                            />
                                            <select className={'nw-in'} id={'cgWhat'} aria-label={L('kind')}>
                                                {['rally', 'ad', 'memo'].map((k) => (
                                                    <option value={HemiGameUI.label(k)}>{L('sc_' + k)}</option>
                                                ))}
                                            </select>
                                            {areaSel('cgWhere', '')}
                                            <input
                                                className={'nw-in nw-grow'}
                                                type={'text'}
                                                id={'cgMemo'}
                                                placeholder={L('memoPh')}
                                                aria-label={C('note')}
                                                data-enter={'sched'}
                                            />
                                            {H.btn('sched', C('add'), '', c.id)}
                                        </>
                                    )
                                )}
                                {HemiGameUI.content(
                                    c.sched.length
                                        ? c.sched
                                              .slice()
                                              .sort((a, b) => (a.key || 0) - (b.key || 0))
                                              .map((s) => (
                                                  <div className={'pp-hist'}>
                                                      <small className={'nw-dim'}>{P.strOf(s.key)}</small>
                                                      <div>
                                                          {L('sc_' + s.kind)}
                                                          {HemiGameUI.content(
                                                              s.area && s.kind === 'rally'
                                                                  ? ' · ' + esc((areaOf(s.area) || {}).name || '')
                                                                  : ''
                                                          )}
                                                          {HemiGameUI.content(s.memo ? ' · ' + esc(s.memo) : '')}
                                                          {s.done ? (
                                                              <div className={'nw-dim'}>{s.note || L('done')}</div>
                                                          ) : (
                                                              ''
                                                          )}
                                                      </div>
                                                      {H.x('delSched', c.id + '|' + s.id)}
                                                  </div>
                                              ))
                                        : H.dim(L('noSched'))
                                )}
                            </>
                        )
                    )}
                </>
            );
        },
        faces() {
            const c = cur();
            if (!c) return need();
            const path = `d/cps/#${c.id}/`;
            return (
                <>
                    {HemiGameUI.content(
                        H.sec(
                            L('facesT'),
                            <>
                                {HemiGameUI.content(H.dim(L('facesHint')))}
                                {HemiGameUI.content(
                                    ps().map((p) => {
                                        const f = face(c, p.id);
                                        return (
                                            <div className={'cp-mem'}>
                                                {H.row(
                                                    <>
                                                        <span style={HemiGameUI.style('flex:1')}>
                                                            {H.party(p)}
                                                        </span>
                                                        {arr(c.quit).some((q) => same(q, p.id))
                                                            ? H.badge(L('quit'), 'bad')
                                                            : ''}
                                                        <input
                                                            {...HemiGameUI.fields('input', {
                                                                class: 'nw-in',
                                                                type: 'text',
                                                                list: 'pvNames',
                                                                value: esc(f.name),
                                                                placeholder: esc(L('faceName')),
                                                                'data-set': path + 'faces/' + p.id + '/name',
                                                                'aria-label':
                                                                    esc(p.name) + ' ' + esc(L('faceName')),
                                                            })}
                                                        />
                                                    </>
                                                )}
                                                {H.slide(`${path}faces/${p.id}/appeal`, L('appeal'), f.appeal)}
                                                {H.row(
                                                    HemiGameUI.joinViews(
                                                        ['gaffe', 'scandal', 'uturn', 'quit'].map((k) =>
                                                            H.btn('event', L('e_' + k), '', `${c.id}|${p.id}|${k}`)
                                                        ),
                                                        ''
                                                    )
                                                )}
                                            </div>
                                        );
                                    })
                                )}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        H.sec(
                            L('debT'),
                            <>
                                {HemiGameUI.content(H.row(H.btn('addDeb', L('addDeb'), '', c.id)))}
                                {HemiGameUI.content(
                                    c.debates.map((d, i) =>
                                        H.card(
                                            <>
                                                {H.grid(
                                                    <>
                                                        {HemiGameUI.content(
                                                            H.txt(`${path}debates/${i}/title`, d.title, L('title'))
                                                        )}
                                                        {HemiGameUI.content(
                                                            H.date(`${path}debates/${i}/key`, d.key, C('date'))
                                                        )}
                                                        {HemiGameUI.content(
                                                            H.sel(
                                                                `${path}debates/${i}/kind`,
                                                                d.kind,
                                                                [
                                                                    ['tv', L('db_tv')],
                                                                    ['pres', L('db_pres')],
                                                                ],
                                                                L('kind')
                                                            )
                                                        )}
                                                    </>
                                                )}
                                                <div className={'nw-row'}>
                                                    {ps().map((p) => (
                                                        <label className={'nw-check'}>
                                                            <input
                                                                {...HemiGameUI.fields('input', {
                                                                    type: 'checkbox',
                                                                    'data-set': path + 'debates/' + i + '/pick',
                                                                    'data-pid': p.id,
                                                                    ...HemiGameUI.props(
                                                                        d.who.some((w) => same(w, p.id))
                                                                            ? 'checked'
                                                                            : ''
                                                                    ),
                                                                    ...HemiGameUI.props(d.done ? 'disabled' : ''),
                                                                })}
                                                            />{' '}
                                                            {H.party(p)}
                                                        </label>
                                                    ))}
                                                </div>
                                                {HemiGameUI.content(
                                                    d.done
                                                        ? HemiGameUI.joinViews(
                                                              d.rows.map((r) =>
                                                                  H.meter(
                                                                      r.s,
                                                                      `${face(c, r.pid).name || pn(r.pid)}`
                                                                  )
                                                              ),
                                                              ''
                                                          )
                                                        : ''
                                                )}
                                                {H.row(
                                                    <>
                                                        {HemiGameUI.content(
                                                            d.done
                                                                ? ''
                                                                : H.btn(
                                                                      'runDeb',
                                                                      L('runDeb'),
                                                                      'nw-primary',
                                                                      c.id + '|' + d.id,
                                                                      d.who.length < 2
                                                                  )
                                                        )}
                                                        {HemiGameUI.content(H.x('delDeb', c.id + '|' + d.id))}
                                                    </>
                                                )}
                                            </>
                                        )
                                    )
                                )}
                            </>
                        )
                    )}
                </>
            );
        },
        pledges() {
            const list = D().pledges;
            return (
                <>
                    {HemiGameUI.content(
                        H.row(
                            <>
                                <select className={'nw-in'} id={'cgPp'} aria-label={C('party')}>
                                    {ps().map((p) => (
                                        <option
                                            {...HemiGameUI.fields('option', {
                                                value: p.id,
                                                ...HemiGameUI.props(
                                                    same(p.id, (cur() || {}).mine) ? 'selected' : ''
                                                ),
                                            })}
                                        >
                                            {p.name}
                                        </option>
                                    ))}
                                </select>
                                <input
                                    className={'nw-in nw-grow'}
                                    type={'text'}
                                    id={'cgPl'}
                                    placeholder={L('pledgePh')}
                                    aria-label={L('pledge')}
                                    data-enter={'addPl'}
                                />
                                {H.btn('addPl', L('addPl'), 'nw-primary')}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        list.length
                            ? list.map((p) => {
                                  const v = p.ind ? indNow(p.ind) : null,
                                      path = `d/pledges/#${p.id}/`;
                                  return (
                                      <details
                                          className={'pp-card pvk-card'}
                                          data-k={HemiGameUI.label('pl' + p.id)}
                                      >
                                          <summary>
                                              {H.dot((pt(p.pid) || {}).color)}
                                              {p.title}{' '}
                                              {H.badge(
                                                  L('pl_' + p.status),
                                                  p.status === 'kept' ? 'good' : p.status === 'broken' ? 'bad' : ''
                                              )}
                                          </summary>
                                          {'\n                    '}
                                          {H.grid(
                                              <>
                                                  {HemiGameUI.content(H.txt(path + 'title', p.title, L('pledge')))}
                                                  {HemiGameUI.content(
                                                      H.sel(path + 'pid', p.pid, H.partyOpts(false), C('party'))
                                                  )}
                                                  {HemiGameUI.content(
                                                      H.sel(
                                                          path + 'field',
                                                          p.field,
                                                          FIELD.map((k) => [k, L('f_' + k)]),
                                                          L('field')
                                                      )
                                                  )}
                                                  {HemiGameUI.content(H.date(path + 'due', p.due, L('due')))}
                                                  {HemiGameUI.content(
                                                      H.sel(
                                                          path + 'ind',
                                                          p.ind,
                                                          IND.map((k) => [k, k ? L('i_' + k) : L('i_none')]),
                                                          L('ind')
                                                      )
                                                  )}
                                                  {HemiGameUI.content(
                                                      p.ind ? (
                                                          <>
                                                              {HemiGameUI.content(
                                                                  H.sel(
                                                                      path + 'op',
                                                                      p.op,
                                                                      [
                                                                          ['gte', L('gte')],
                                                                          ['lte', L('lte')],
                                                                      ],
                                                                      L('op')
                                                                  )
                                                              )}
                                                              {HemiGameUI.content(
                                                                  H.num(
                                                                      path + 'target',
                                                                      p.target,
                                                                      -1000,
                                                                      1000,
                                                                      0.1,
                                                                      L('target')
                                                                  )
                                                              )}
                                                          </>
                                                      ) : (
                                                          ''
                                                      )
                                                  )}
                                                  {HemiGameUI.content(
                                                      H.sel(
                                                          path + 'billId',
                                                          p.billId || '',
                                                          [
                                                              ['', L('noBill')],
                                                              ...P.openBills().map((b) => [b.id, b.title]),
                                                              ...(p.billId &&
                                                              P.billOf(p.billId) &&
                                                              !P.openBills().some((b) => same(b.id, p.billId))
                                                                  ? [[p.billId, P.billOf(p.billId).title]]
                                                                  : []),
                                                          ],
                                                          L('bill')
                                                      )
                                                  )}
                                              </>
                                          )}
                                          {'\n                    '}
                                          {v != null
                                              ? H.dim(
                                                    L('nowIs', { v: r1(v), t: p.target }) +
                                                        ' ' +
                                                        L(hits(p) ? 'reached' : 'notYet')
                                                )
                                              : ''}
                                          {H.row(
                                              <>
                                                  {HemiGameUI.content(
                                                      p.status === 'open' ? (
                                                          <>
                                                              {HemiGameUI.content(
                                                                  p.billId
                                                                      ? H.btn('goVote', C('vote'), '', p.billId)
                                                                      : H.btn('plBill', L('plBill'), '', p.id)
                                                              )}
                                                              {HemiGameUI.content(
                                                                  H.btn('judge', L('pl_kept'), '', p.id + '|kept')
                                                              )}
                                                              {HemiGameUI.content(
                                                                  H.btn(
                                                                      'judge',
                                                                      L('pl_broken'),
                                                                      '',
                                                                      p.id + '|broken'
                                                                  )
                                                              )}
                                                          </>
                                                      ) : (
                                                          H.btn('judge', L('undo'), '', p.id + '|open')
                                                      )
                                                  )}
                                                  {HemiGameUI.content(H.x('delPl', p.id))}
                                              </>
                                          )}
                                      </details>
                                  );
                              })
                            : H.empty(L('noPledge'))
                    )}
                </>
            );
        },
        money() {
            const c = cur() || D().cps[0];
            return (
                <>
                    {HemiGameUI.content(
                        H.sec(
                            L('lawT'),
                            <>
                                {HemiGameUI.content(
                                    H.grid(
                                        <>
                                            {HemiGameUI.content(
                                                H.num('d/law/limit', D().law.limit, 0, 1e7, 100, L('limit'))
                                            )}
                                            {HemiGameUI.content(
                                                H.num('d/law/donate', D().law.donate, 0, 1e7, 50, L('donate'))
                                            )}
                                            {HemiGameUI.content(
                                                H.num('d/law/subsidy', D().law.subsidy, 0, 1e7, 50, L('subsidy'))
                                            )}
                                        </>
                                    )
                                )}
                                {HemiGameUI.content(H.dim(L('lawHint')))}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        H.sec(
                            L('fundsT'),
                            <>
                                {HemiGameUI.content(
                                    H.table(
                                        [C('party'), L('cash'), L('raised'), L('spent')],
                                        ps().map((p) => {
                                            const f = look(p.id);
                                            return [
                                                H.party(p),
                                                <input
                                                    className={'nw-in nw-num'}
                                                    type={'number'}
                                                    min={'0'}
                                                    max={'100000000'}
                                                    defaultValue={HemiGameUI.label(f.cash)}
                                                    data-set={HemiGameUI.label('d/funds/' + p.id + '/cash')}
                                                    aria-label={HemiGameUI.label(
                                                        esc(p.name) + ' ' + esc(L('cash'))
                                                    )}
                                                />,
                                                fmt(f.raised),
                                                <>
                                                    {HemiGameUI.content(c ? fmt(spent(c, p.id)) : '–')}
                                                    {HemiGameUI.content(
                                                        c && c.over[p.id] ? (
                                                            <>
                                                                {HemiGameUI.content(' ')}
                                                                {HemiGameUI.content(H.badge(L('over'), 'bad'))}
                                                            </>
                                                        ) : (
                                                            ''
                                                        )
                                                    )}
                                                </>,
                                            ];
                                        })
                                    )
                                )}
                                {HemiGameUI.content(H.row(c ? H.btn('ask', L('ask'), '', c.mine) : ''))}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        H.sec(
                            L('autoT'),
                            <>
                                {HemiGameUI.content(H.check('d/auto', D().auto, L('auto')))}
                                {HemiGameUI.content(H.check('d/events', D().events, L('evOn')))}
                            </>
                        )
                    )}
                </>
            );
        },
        past() {
            const l = D().cps.filter((c) => c.status === 'done');
            return l.length
                ? l.map((c) => {
                      return (
                          <details
                              {...HemiGameUI.fields('details', {
                                  class: 'pp-card pvk-card',
                                  'data-k': 'c' + c.id,
                                  ...HemiGameUI.props(l[0] === c ? 'open' : ''),
                              })}
                          >
                              <summary>
                                  {c.title}{' '}
                                  <span className={'nw-dim'}>
                                      {P.dateText(c.start)}
                                      {' – '}
                                      {P.dateText(c.closed)}
                                  </span>
                              </summary>
                              {c.result ? (
                                  ''
                              ) : (
                                  <>
                                      {HemiGameUI.content(H.dim(L('waitRes')))}
                                      {HemiGameUI.content(
                                          H.row(
                                              <>
                                                  {HemiGameUI.content(
                                                      H.btn('count', L('goCount'), 'nw-primary', c.id)
                                                  )}
                                                  {HemiGameUI.content(
                                                      recList(c)[0]
                                                          ? H.btn(
                                                                'take',
                                                                L('takeLast', {
                                                                    title: recList(c)[0].title || '',
                                                                }),
                                                                '',
                                                                c.id
                                                            )
                                                          : ''
                                                  )}
                                              </>
                                          )
                                      )}
                                  </>
                              )}
                              {compare(c)}
                              {H.row(
                                  <>
                                      {HemiGameUI.content(H.btn('show', L('openDisp'), '', c.id))}
                                      {HemiGameUI.content(H.btn('csv', C('csv'), '', c.id))}
                                      {HemiGameUI.content(H.btn('del', C('remove'), 'nw-danger', c.id))}
                                  </>
                              )}
                          </details>
                      );
                  })
                : H.empty(L('noPast'));
        },
        log() {
            const l = D().log.slice().reverse().slice(0, 150);
            return l.length ? H.log(l) : H.empty(L('noLog'));
        },
    };
    const cmpRows = (c) => {
        const f = c.polls[c.polls.length - 1],
            s = c.polls[0];
        return ps()
            .map((p) => ({
                p,
                a: s ? s.v[p.id] || 0 : 0,
                b: f ? f.v[p.id] || 0 : 0,
                r: c.result ? (c.result.v[p.id] ?? 0) : null,
                e: num(c.eff[p.id]),
                seats: c.result && c.result.seats[p.id],
            }))
            .filter((x) => x.a || x.b || x.r)
            .sort((x, y) => (y.r ?? y.b) - (x.r ?? x.b));
    };
    const compare = (c) => {
        const rows = cmpRows(c);
        return rows.length
            ? H.table(
                  [C('party'), L('first'), L('last'), L('actual'), L('miss')],
                  rows.map((x) => [
                      H.party(x.p),
                      x.a + '%',
                      x.b + '%',
                      x.r == null ? '–' : <b>{HemiGameUI.content(x.r)}%</b>,
                      x.r == null ? '–' : P.signed(x.r - x.b),
                  ])
              )
            : '';
    };

    const parts = (v) => v.split('|');
    const M = P.module({
        key: 'campaigning',
        text: 'sim.campaigning.',
        main: 'election',
        sub: 'campaigning',
        after: 'elecSubTabCivil',
        fresh,
        views: ['plan', 'faces', 'pledges', 'money', 'past', 'log'],
        view,
        lock: 'opinion',
        play: () => true,
        day,
        head: () => P.namesList(),
        clean(d, f) {
            d.cps = arr(d.cps)
                .filter((c) => c && c.id)
                .map((c) => ({
                    kind: 'house',
                    ch: 'house',
                    status: 'plan',
                    mine: '',
                    quit: [],
                    ...c,
                    ...Object.fromEntries(
                        ['faces', 'eff', 'pend', 'reg', 'spent', 'over', 'base'].map((k) => [k, obj(c[k])])
                    ),
                    ...Object.fromEntries(['sched', 'polls', 'rallies', 'ads'].map((k) => [k, arr(c[k])])),
                    debates: arr(c.debates).map((x) => ({ ...x, who: arr(x.who), rows: arr(x.rows) })),
                }));
            d.pledges = arr(d.pledges).filter((p) => p && p.id);
            d.funds = obj(d.funds);
            d.law = { ...f.law, ...obj(d.law) };
            d.auto = d.auto !== false;
            d.events = d.events !== false;
        },
        need(path) {
            const m = path.match(/^d\/funds\/([^/]+)/);
            if (m) purse(m[1]);
        },
        changed(path, val, old, elm) {
            const m = path.match(/^d\/cps\/#([^/]+)\/debates\/(\d+)\/pick$/);
            if (m) {
                const d = cp(m[1]).debates[+m[2]],
                    id = elm.dataset.pid;
                delete d.pick;
                d.who = val ? [...d.who, id] : d.who.filter((x) => !same(x, id));
            }
        },
        bill: {
            pledge(a, ok) {
                const p = D().pledges.find((x) => same(x.id, a.id));
                if (p && p.status === 'open' && ok) {
                    judge(p, 'kept');
                    M.done();
                }
            },
        },
        on: {
            new(v) {
                const l = P.lead((p) => P.probOf(p, 'house')),
                    g = P.rulers().sort((a, b) => P.seatsOf(b, 'house') - P.seatsOf(a, 'house'))[0] || l;
                D().cps.unshift({
                    id: newId('cg'),
                    title: L('cTitle', {
                        y: P.nowKey() ? Math.floor(P.nowKey() / 10000) : '',
                        k: L('k_' + v),
                    }).trim(),
                    kind: v,
                    ch: 'house',
                    status: 'plan',
                    start: P.nowKey(),
                    end: P.nowKey() ? P.keyAdd(P.nowKey(), 21) : null,
                    mine: g ? String(g.id) : '',
                    faces: {},
                    eff: {},
                    pend: {},
                    reg: {},
                    spent: {},
                    over: {},
                    base: {},
                    sched: [],
                    polls: [],
                    rallies: [],
                    ads: [],
                    debates: [],
                    quit: [],
                    result: null,
                });
            },
            begin(v) {
                const c = cp(v),
                    go = () => {
                        if (c.end && c.end <= P.nowKey()) {
                            showCustomAlert(L('badEnd'));
                            return false;
                        }
                        if (!c.start || c.start > P.nowKey()) c.start = P.nowKey();
                        begin(c);
                        M.showDisp();
                        return true;
                    };
                if (P.nowKey()) return go();
                P.askDate(() => {
                    if (go()) M.done();
                });
                return false;
            },
            finish(v) {
                finish(cp(v));
                M.ui.view = 'past';
            },
            del(v) {
                showCustomConfirm(L('delAsk'), () => {
                    D().cps = D().cps.filter((c) => !same(c.id, v));
                    M.done();
                });
                return false;
            },
            disp() {
                M.showDisp();
                return false;
            },
            show(v) {
                M.ui.pick = v;
                M.showDisp();
                return false;
            },
            rally(v) {
                const c = cp(v),
                    a = document.getElementById('cgArea').value,
                    g = rally(c, c.mine, a, +document.getElementById('cgMoney').value);
                M.ui.area = a;
                P.toast(g ? L('rallied', { a: (areaOf(a) || {}).name, v: r1(g) }) : L('noMoney'));
                if (g) {
                    simulate();
                }
            },
            ad(v) {
                const [id, k] = parts(v),
                    g = ad(cp(id), cp(id).mine, k);
                P.toast(g ? L('gained', { v: r1(g) }) : L('noMoney'));
                if (g) simulate();
            },
            sched(v) {
                const k = P.keyOf(document.getElementById('cgWhen').value) || P.nowKey();
                if (!k) {
                    showCustomAlert(C('badDate'));
                    return false;
                }
                cp(v).sched.push({
                    id: newId('s'),
                    key: k,
                    kind: document.getElementById('cgWhat').value,
                    area: document.getElementById('cgWhere').value,
                    memo: document.getElementById('cgMemo').value.trim().slice(0, 120),
                    pid: cp(v).mine,
                    done: null,
                });
            },
            delSched(v) {
                const [c, s] = parts(v);
                cp(c).sched = cp(c).sched.filter((x) => !same(x.id, s));
            },
            event(v) {
                const [c, p, k] = parts(v);
                trouble(cp(c), p, k, { gaffe: 0.8, scandal: 2.5, uturn: 1.2, quit: 3 }[k]);
            },
            addDeb(v) {
                const c = cp(v);
                c.debates.unshift({
                    id: newId('d'),
                    title: L('debTitle', { n: c.debates.length + 1 }),
                    kind: c.kind === 'pres' ? 'pres' : 'tv',
                    key: null,
                    who: ps()
                        .slice()
                        .sort((a, b) => P.probOf(b, 'house') - P.probOf(a, 'house'))
                        .slice(0, 4)
                        .map((p) => String(p.id)),
                    done: null,
                    rows: [],
                });
            },
            runDeb(v) {
                const [c, d] = parts(v);
                debate(
                    cp(c),
                    cp(c).debates.find((x) => same(x.id, d))
                );
            },
            delDeb(v) {
                const [c, d] = parts(v);
                cp(c).debates = cp(c).debates.filter((x) => !same(x.id, d));
            },
            addPl() {
                const t = document.getElementById('cgPl').value.trim();
                if (!t) {
                    showCustomAlert(L('needPl'));
                    return false;
                }
                D().pledges.unshift({
                    id: newId('pl'),
                    pid: document.getElementById('cgPp').value,
                    title: t.slice(0, 120),
                    field: 'economy',
                    ind: '',
                    op: 'gte',
                    target: 0,
                    due: P.nowKey() ? P.keyAdd(P.nowKey(), 365 * 2) : null,
                    billId: '',
                    status: 'open',
                    made: P.nowKey(),
                });
                document.getElementById('cgPl').value = '';
            },
            delPl(v) {
                D().pledges = D().pledges.filter((p) => !same(p.id, v));
            },
            judge(v) {
                const [p, h] = parts(v);
                judge(
                    D().pledges.find((x) => same(x.id, p)),
                    h
                );
            },
            plBill(v) {
                const p = D().pledges.find((x) => same(x.id, v));
                p.billId = P.bill(
                    'campaigning',
                    'pledge',
                    { id: v },
                    { title: p.title, content: L('plBillText', { p: pn(p.pid) }) }
                ).id;
            },
            goVote(v) {
                if (typeof selectBillForVote === 'function') selectBillForVote(v);
                switchSubTab('law', 'vote');
                return false;
            }, // eslint-disable-line no-undef
            ask(v) {
                const f = purse(v),
                    n = Math.round(
                        Math.min(num(D().law.donate) || 1e9, 80 + P.probOf(pt(v), 'house') * 8) *
                            (0.7 + gameSession.random() * 0.6)
                    );
                if (f.asked === P.nowKey()) {
                    showCustomAlert(L('askedToday'));
                    return false;
                }
                f.asked = P.nowKey();
                f.cash += n;
                f.raised += n;
                P.toast(L('got', { n: fmt(n) }));
            },
            count(v) {
                switchMainTab('election');
                elecSwitchSub(cp(v).kind === 'local' ? 'local' : 'overview');
                return false;
            },
            take(v) {
                take(cp(v), recList(cp(v))[0]);
            },
            csv(v) {
                const c = cp(v);
                P.csv(c.title, [
                    [C('party'), L('first'), L('last'), L('actual'), L('spent')],
                    ...cmpRows(c).map((x) => [x.p.name, x.a, x.b, x.r ?? '', spent(c, x.p.id)]),
                ]);
                return false;
            },
            party(v) {
                M.ui.party = v;
                M.drawDisp();
                return false;
            },
        },
        disp: {
            draw(box) {
                const c = cp(M.ui.pick) || cur() || D().cps[0];
                if (!c) {
                    HemiGameUI.surface(box, H.empty(L('noCp')));
                    return;
                }
                const pid = M.ui.party && pt(M.ui.party) ? M.ui.party : c.mine,
                    by = {};
                P.areas().forEach((a) =>
                    a.keys.forEach((k) => {
                        by[k] = a;
                    })
                );
                const val = (a) => num(obj(c.reg[a.id])[pid]),
                    hi = Math.max(1, ...P.areas().map(val));
                HemiGameUI.surface(
                    box,
                    <>
                        <h3>{c.title}</h3>
                        {H.dim(`${P.dateText(c.start)} – ${P.dateText(c.closed || c.end)}`)}
                        {H.sec(L('pollT'), chart(c))}
                        {c.status === 'done' ? H.sec(L('cmpT'), compare(c)) : ''}
                        {H.sec(
                            L('mapT'),
                            <>
                                <div className={'pp-seg'}>
                                    {ps()
                                        .filter((p) => Object.values(c.reg).some((r) => r[p.id]))
                                        .slice(0, 10)
                                        .map((p) => (
                                            <button
                                                type={'button'}
                                                data-a={'party'}
                                                data-v={HemiGameUI.label(p.id)}
                                                className={HemiGameUI.label(same(p.id, pid) ? 'on' : '')}
                                            >
                                                {H.party(p)}
                                            </button>
                                        ))}
                                </div>
                                <div data-map={''}></div>
                                {HemiGameUI.content(
                                    P.legend([
                                        [P.ramp(0), '0'],
                                        [P.ramp(0.99), '+' + r1(hi)],
                                    ])
                                )}
                            </>
                        )}
                    </>
                );
                P.map(box.querySelector('[data-map]'), {
                    fill: (k) =>
                        by[k] && val(by[k]) > 0
                            ? P.ramp(clamp(val(by[k]) / hi, 0, 0.99))
                            : 'rgba(128,128,128,.18)',
                    title: (k) => (by[k] ? `${by[k].name} +${r1(val(by[k]))}` : P.nameOf(k)),
                    click: (k) => {
                        if (by[k]) {
                            M.ui.area = by[k].id;
                            M.go('plan');
                        }
                    },
                });
            },
        },
    });
    const D = () => M.D,
        L = M.L;
    P.wrap('refreshUI', function (o, a) {
        const r = o.apply(this, a);
        watch();
        return r;
    });
    P.wrap('elecSwitchSub', function (o, a) {
        watch();
        return o.apply(this, a);
    });
    M.api = { cur, on, rally, ad, debate, trouble, begin, finish, judge, purse, take };
    P.rule('campaigning', {
        cond: {
            campaign_funds: (v) => {
                const p = P.partyRef(v.party);
                return !!p && P.cmp(look(p.id).cash, v);
            },
            pledges_kept: (v) => {
                const p = P.partyRef(v.party);
                return !!p && P.cmp(D().pledges.filter((x) => same(x.pid, p.id) && x.status === 'kept').length, v);
            },
        },
        eff: {
            campaign_funds: (v) => {
                const p = P.partyRef(v.party);
                if (p) {
                    purse(p.id).cash = Math.max(0, purse(p.id).cash + num(v.value));
                    M.done();
                }
            },
            campaign_scandal: (v) => {
                const p = P.partyRef(v.party),
                    c = on();
                if (!p) return;
                if (c) trouble(c, p.id, 'scandal', num(v.value, 3));
                else P.addProb(p.id, -num(v.value, 3));
                M.done();
            },
        },
    });
})();
