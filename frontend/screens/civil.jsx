// ===== 여론 › 시민사회 (1.7.4) =====
// 단체(시민단체 · 노조 · 학생 · 이익집단)와 집회 · 행진 · 시위 · 파업 · 총파업을 날짜와 함께 굴린다.
//   참가자 = 지역 인구 × 형태별 비율 × 분노 × 야권 지지 × 단체 조직력 × 집회법 · 노동법 × 참여도 — 지역마다 직접 적은 인원이 먼저다
//   날짜를 넘기면 기세 · 분노 · 충돌 · 체포 · 부상이 바뀌고, 규모만큼 국정 지지율 · 경제 · 정당 지지율에 옮겨 간다. 대응에 따라 커지거나 가라앉는다.
/* global bills, switchSubTab, setNoRuling, refreshUI, showCustomConfirm, showCustomAlert, elecSwitchSub, switchMainTab, i18n */
(function () {
    'use strict';
    const P = window.HemiKit;
    if (!P) return;
    const { H, C, esc, arr, num, sum, clamp, r1, same, newId, fmt } = P;
    const ORG = ['civic', 'union', 'student', 'interest'],
        KIND = { rally: 0.0006, march: 0.001, sitin: 0.0002, strike: 0.0018, general: 0.007 },
        GOAL = ['bill', 'resign', 'election', 'policy'];
    const ASM = [1.15, 1, 0.75, 0.4, 0.12],
        LAB = [1.2, 1, 0.6, 0.2],
        STANCE = ['watch', 'talk', 'restrict', 'disperse'];
    const fresh = () => ({
        orgs: [],
        protests: [],
        law: { assembly: 1, labour: 1 },
        crackdown: 0,
        tension: 0,
        link: true,
        log: [],
    });
    const active = () => D().protests.filter((p) => p.status === 'active');
    const ruleBreak = () => P.martial() || !!P.regime();

    // ---- 참가자 ----
    const anger = (p) => clamp((100 - P.appr()) * 0.6 + p.mood * 0.6, 0, 120) / 60;
    function weightOf(area, p, martialFactor) {
        const sup = P.supportIn(area.keys),
            opp =
                sum(
                    P.realParties()
                        .filter((q) => !P.isGov(q))
                        .map((q) => sup[q.id] || 0)
                ) / 100,
            org = D().orgs.find((o) => same(o.id, p.orgId));
        const local = D().orgs.filter(
            (o) =>
                (!org || o.kind === org.kind || same(o.id, org.id)) &&
                (!o.areas.length || o.areas.includes(area.id))
        );
        const strength =
            1 +
            Math.min(
                2.5,
                (sum(local.map((o) => o.members / Math.max(1, o.areas.length || P.areas().length))) /
                    Math.max(1, P.areaPop(area))) *
                    40
            ) +
            (org ? 0.25 : 0);
        const lean = p.lean && sup[p.lean] != null ? 0.7 + sup[p.lean] / 100 : 1;
        const law = p.kind === 'strike' || p.kind === 'general' ? LAB[D().law.labour] : ASM[D().law.assembly];
        return KIND[p.kind] * anger(p) * (0.5 + opp) * strength * lean * law * martialFactor * (p.join / 50);
    }
    const spots = (p) => {
        const as = P.areas(),
            hit = as.filter((a) => p.areas.includes(a.id));
        return hit.length ? hit : as;
    };
    // 지역별 인원 — [{ id, name, n, fixed }]
    function crowd(p) {
        const factor = P.martial() ? (P.mods.links?.api?.governance?.()?.crowdFactor ?? 0.25) : 1;
        return spots(p).map((a) => {
            const fixed = p.fixed[a.id] != null;
            return {
                id: a.id,
                name: a.name,
                area: a,
                fixed,
                n: fixed ? p.fixed[a.id] : Math.round(P.areaPop(a) * weightOf(a, p, factor) * p.force),
            };
        });
    }
    const sizeOf = (p) => (p.status === 'active' ? sum(crowd(p).map((x) => x.n)) : p.size);
    const total = () => sum(active().map(sizeOf));
    // 혁명 · 정변 위험 — 규모(인구 1%면 50) + 낮은 지지율 + 강경 진압이 쌓인 긴장
    const risk = () => HemiElection.unrest.risk(total(), P.nationPop(), P.appr(), D().tension, !!P.regime());

    function start(o) {
        const p = {
            id: newId('pr'),
            name: '',
            kind: 'rally',
            goal: 'policy',
            orgId: '',
            billId: '',
            lean: '',
            areas: [],
            mood: 50,
            join: 50,
            force: 0.6,
            stance: 'watch',
            status: 'active',
            start: P.nowKey(),
            end: null,
            size: 0,
            peak: 0,
            hurt: 0,
            arrest: 0,
            fixed: {},
            hist: [],
            why: '',
            ...o,
        };
        if (!p.name) p.name = L('autoName', { org: orgName(p.orgId) || L('citizens'), kind: L('k_' + p.kind) });
        p.size = sizeOf(p);
        p.peak = p.size;
        p.hist.push([p.start, p.size]);
        D().protests.unshift(p);
        M.log('start', L('lStart', { name: p.name, n: fmt(p.size) }), goalText(p), { pid: p.id });
        return p;
    }
    function end(p, why, text) {
        if (p.status !== 'active') return;
        p.size = sizeOf(p);
        p.status = 'ended';
        p.end = P.nowKey();
        p.why = why;
        p.hist.push([p.end, 0]);
        M.log('end', L('lEnd', { name: p.name, why: L('w_' + why) }), text || '', { pid: p.id, how: why });
    }
    const orgName = (id) => (D().orgs.find((o) => same(o.id, id)) || {}).name || '';
    const goalText = (p) =>
        p.goal === 'bill'
            ? L('goalBill', { title: (P.billOf(p.billId) || {}).title || p.billTitle || '?' })
            : L('g_' + p.goal);

    // ---- 하루 ----
    function step(p, key) {
        const severity = HemiElection.unrest.step(p, key, anger(p), () => sizeOf(p), gameSession.random);
        const n = p.size;
        if (severity) clash(p, key, severity);
        const scale = clamp((n / P.nationPop()) * 1000, 0, 12); // 인구 0.1%가 1
        if (D().link && HemiPlay.on('street')) {
            acc.appr -= scale * 0.03;
            if (p.lean) P.addProb(p.lean, scale * 0.01);
            if (p.kind === 'strike' || p.kind === 'general') {
                acc.growth -= scale * 0.004 * (p.kind === 'general' ? 1.5 : 1);
                acc.mood -= scale * 0.03;
            }
        }
        if (p.goal === 'bill') {
            const b = P.billOf(p.billId);
            if (b && ['failed', 'vetoed'].includes(getBillOverallStatus(b))) {
                end(p, 'won');
                return;
            }
        } // eslint-disable-line no-undef
        if (p.goal === 'resign' && p.rulers && p.rulers !== rulersKey()) {
            end(p, 'won');
            return;
        }
        if (p.force < 0.12 || (p.mood < 8 && p.force < 0.5) || n < 10) end(p, 'faded');
    }
    const acc = { appr: 0, growth: 0, mood: 0 };
    const rulersKey = () =>
        P.rulers()
            .map((q) => q.id)
            .sort()
            .join(',');
    function clash(p, key, hard) {
        const n = p.size,
            hurt = Math.max(1, Math.round(n * (0.0004 + gameSession.random() * 0.002) * (0.4 + hard))),
            arrest = Math.round(n * (0.0003 + gameSession.random() * 0.003) * hard);
        p.hurt += hurt;
        p.arrest += arrest;
        p.mood = clamp(p.mood + 4 + hard * 8);
        D().tension = clamp(D().tension + 1 + hard * 4);
        if (hard > 0.9) {
            D().crackdown++;
            P.mods.links?.api?.intervention?.('crackdown', key);
        }
        acc.appr -= hard * 0.5;
        M.log('clash', L('lClash', { name: p.name }), L('lClashT', { hurt: fmt(hurt), arrest: fmt(arrest) }), {
            pid: p.id,
            key,
            hard,
        });
    }
    function flush() {
        if (acc.appr <= -0.1) acc.appr = P.wearAppr(acc.appr) ? 0 : Math.max(-1, acc.appr);
        if (Math.abs(acc.growth) >= 0.01) {
            P.addEcon('growth', acc.growth);
            acc.growth = 0;
        }
        if (Math.abs(acc.mood) >= 0.1) {
            P.addEcon('mood', acc.mood);
            acc.mood = 0;
        }
    }
    function day(c) {
        const days = Math.min(c.days, 365);
        let k = c.before;
        for (let i = 0; i < days; i++) {
            k = P.keyAdd(k, 1);
            if (!active().length && !D().tension) break;
            active().forEach((p) => step(p, k));
            D().tension = clamp(D().tension - 0.3);
        }
        flush();
    }

    // ---- 대응 ----
    function respond(p, how) {
        if (STANCE.includes(how)) {
            if (p.stance === how) return;
            p.stance = how;
            M.log('answer', L('lStance', { name: p.name, how: L('s_' + how) }), '', { pid: p.id });
            if (how === 'disperse') {
                clash(p, P.nowKey(), 1);
                p.force *= 0.7;
                flush();
            }
            return;
        }
        if (how === 'offer') {
            // 협상안 — 분노가 낮고 요구가 가벼울수록 받아들인다
            const chance = clamp(
                    75 -
                        p.mood * 0.6 -
                        (p.goal === 'resign' ? 25 : p.goal === 'election' ? 10 : 0) +
                        (p.stance === 'talk' ? 15 : 0),
                    3,
                    95
                ),
                ok = gameSession.random() * 100 < chance;
            if (ok) {
                P.addAppr(0.8, 'affair');
                end(p, 'deal');
            } else {
                p.mood = clamp(p.mood + 3);
                M.log('answer', L('lReject', { name: p.name }), '', { pid: p.id });
            }
            P.toast(ok ? L('dealOk') : L('dealNo'));
            return;
        }
        if (how === 'yield') {
            const go = () => {
                const b = p.goal === 'bill' && P.billOf(p.billId);
                if (b) P.dropBill(b);
                if (p.goal === 'resign' && typeof setNoRuling === 'function') setNoRuling();
                if (p.goal === 'policy')
                    P.bill(
                        'civil',
                        'policy',
                        { name: p.name },
                        { title: p.demand || L('policyBill', { name: p.name }), content: goalText(p), tags: [] }
                    );
                end(p, 'won', L('y_' + p.goal));
                D().tension = clamp(D().tension - 15);
                P.addAppr(p.goal === 'resign' ? 0 : 1, 'affair');
                M.done();
                refreshUI();
                if (p.goal === 'election') {
                    switchMainTab('election');
                    elecSwitchSub('overview');
                }
            };
            showCustomConfirm(
                L('yieldAsk_' + p.goal, { name: p.name, title: (P.billOf(p.billId) || {}).title || '' }),
                go
            );
        }
    }
    function article(p) {
        const n = fmt(p.status === 'active' ? sizeOf(p) : p.peak);
        P.NW.compose({
            title: L(p.status === 'active' ? 'artT' : 'artEndT', { name: p.name, n }),
            body: [
                L('artB', { date: P.dateText(p.start), name: p.name, goal: goalText(p), n }),
                p.hurt || p.arrest ? L('artB2', { hurt: fmt(p.hurt), arrest: fmt(p.arrest) }) : '',
                p.why ? L('w_' + p.why) : '',
            ]
                .filter(Boolean)
                .join('\n\n'),
            type: 'politics',
        });
    }
    // 법 — 권위주의 정권 · 계엄이면 바로, 아니면 법안을 낸다
    function lawTo(field, level) {
        level = clamp(Math.round(level), 0, field === 'assembly' ? 4 : 3);
        if (level === D().law[field]) return;
        const name = L((field === 'assembly' ? 'asm' : 'lab') + level);
        if (ruleBreak()) {
            D().law[field] = level;
            M.log('law', L('lLaw', { law: L('law_' + field), to: name }));
            return;
        }
        P.bill(
            'civil',
            'law',
            { field, level },
            { title: L('lawBill', { law: L('law_' + field), to: name }), content: L('lawDesc', { to: name }) }
        );
    }

    // ---- 화면 ----
    const spark = (p) => {
        const h = p.hist.slice(-120),
            m = Math.max(1, ...h.map((x) => x[1]));
        if (h.length < 2) return '';
        const pt = h
            .map((x, i) => `${((i / (h.length - 1)) * 300).toFixed(1)},${(38 - (x[1] / m) * 34).toFixed(1)}`)
            .join(' ');
        return (
            <svg
                {...HemiGameUI.fields('svg', {
                    class: 'pvk-svg',
                    viewBox: '0 0 300 42',
                    preserveAspectRatio: 'none',
                    style: 'height:42px',
                    role: 'img',
                    'aria-label': esc(L('trend')),
                })}
            >
                <polyline
                    {...HemiGameUI.fields('polyline', {
                        points: '0,40 ' + pt + ' 300,40',
                        fill: 'currentColor',
                        opacity: '.12',
                    })}
                ></polyline>
                <polyline
                    {...HemiGameUI.fields('polyline', {
                        points: pt,
                        fill: 'none',
                        stroke: 'currentColor',
                        'stroke-width': '2',
                        'vector-effect': 'non-scaling-stroke',
                    })}
                ></polyline>
            </svg>
        );
    };
    const view = {
        now() {
            const list = D().protests,
                on = active();
            return (
                <>
                    {HemiGameUI.content(
                        H.stat([
                            [L('nOn'), fmt(on.length)],
                            [L('nPeople'), fmt(total())],
                            [L('nShare'), r1((total() / P.nationPop()) * 100) + '%'],
                            [L('tension'), r1(D().tension)],
                        ])
                    )}
                    {HemiGameUI.content(
                        H.meter(risk(), L('risk'), risk() > 60 ? 'bad' : risk() > 30 ? 'mid' : 'good')
                    )}
                    {HemiGameUI.content(
                        risk() > 60
                            ? H.row(
                                  <>
                                      <span className={'nw-dim'}>{L('riskHint')}</span>
                                      {H.btn('goRev', L('toRev'))}
                                      {H.btn('goCoup', L('toCoup'))}
                                  </>
                              )
                            : ''
                    )}
                    {HemiGameUI.content(
                        H.row(
                            <>
                                {HemiGameUI.content(H.btn('new', L('newProtest'), 'nw-primary'))}
                                {HemiGameUI.content(H.btn('disp', L('openMap')))}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        list.length
                            ? HemiGameUI.joinViews(list.slice(0, 40).map(card), '')
                            : H.empty(L('noProtest'))
                    )}
                </>
            );
        },
        orgs() {
            return (
                <>
                    {HemiGameUI.content(
                        H.row(
                            <>
                                {HemiGameUI.content(H.btn('addOrg', L('addOrg'), 'nw-primary'))}
                                {HemiGameUI.content(D().orgs.length ? '' : H.btn('seedOrg', L('seedOrg')))}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        D().orgs.length
                            ? D().orgs.map((o) =>
                                  H.card(
                                      <>
                                          {H.row(
                                              <>
                                                  <b>{o.name || '—'}</b>
                                                  {H.badge(L('o_' + o.kind))}
                                                  <span style={HemiGameUI.style('flex:1')}></span>
                                                  {H.x('delOrg', o.id)}
                                              </>
                                          )}
                                          {'\n                '}
                                          {H.grid(
                                              <>
                                                  {HemiGameUI.content(
                                                      H.txt(`d/orgs/#${o.id}/name`, o.name, L('orgName'))
                                                  )}
                                                  {HemiGameUI.content(
                                                      H.sel(
                                                          `d/orgs/#${o.id}/kind`,
                                                          o.kind,
                                                          ORG.map((k) => [k, L('o_' + k)]),
                                                          L('kind')
                                                      )
                                                  )}
                                                  {HemiGameUI.content(
                                                      H.num(
                                                          `d/orgs/#${o.id}/members`,
                                                          o.members,
                                                          0,
                                                          1e9,
                                                          100,
                                                          L('members')
                                                      )
                                                  )}
                                                  {HemiGameUI.content(
                                                      H.sel(
                                                          `d/orgs/#${o.id}/lean`,
                                                          o.lean,
                                                          H.partyOpts(),
                                                          L('lean')
                                                      )
                                                  )}
                                              </>
                                          )}
                                          {'\n                '}
                                          <details data-k={HemiGameUI.label('oa' + o.id)}>
                                              <summary>
                                                  {L('orgArea')}{' '}
                                                  {HemiGameUI.content(
                                                      o.areas.length ? fmt(o.areas.length) : esc(C('nation'))
                                                  )}
                                              </summary>
                                              <div className={'nw-row'}>
                                                  {P.areas()
                                                      .slice(0, 300)
                                                      .map((a) => (
                                                          <label className={'nw-check'}>
                                                              <input
                                                                  {...HemiGameUI.fields('input', {
                                                                      type: 'checkbox',
                                                                      'data-set': 'd/orgs/#' + o.id + '/areaPick',
                                                                      'data-area': esc(a.id),
                                                                      ...HemiGameUI.props(
                                                                          o.areas.includes(a.id) ? 'checked' : ''
                                                                      ),
                                                                  })}
                                                              />{' '}
                                                              {a.name}
                                                          </label>
                                                      ))}
                                              </div>
                                          </details>
                                      </>
                                  )
                              )
                            : H.empty(L('noOrg'))
                    )}
                </>
            );
        },
        law() {
            const lv = (f, n, k) =>
                H.sec(
                    L('law_' + f),
                    <>
                        <div className={'pp-seg'} role={'group'}>
                            {HemiGameUI.joinViews(
                                Array.from({ length: n }, (_, i) => (
                                    <button
                                        type={'button'}
                                        data-a={'law'}
                                        data-v={HemiGameUI.label(f + '|' + i)}
                                        className={HemiGameUI.label(D().law[f] === i ? 'on' : '')}
                                        aria-pressed={HemiGameUI.label(D().law[f] === i)}
                                    >
                                        {L(k + i)}
                                    </button>
                                )),
                                ''
                            )}
                        </div>
                        <div className={'nw-dim'}>{L(k + 'd' + D().law[f])}</div>
                    </>
                );
            const wait = simState.bills.filter((b) => b.pv && b.pv.mod === 'civil' && !b.pv.done);
            return (
                <>
                    <div className={'nw-dim'}>{ruleBreak() ? L('lawDirect') : L('lawByBill')}</div>
                    {lv('assembly', 5, 'asm')}
                    {lv('labour', 4, 'lab')}
                    {'\n                '}
                    {wait.length
                        ? H.sec(
                              L('lawWait'),
                              wait.map((b) =>
                                  H.row(
                                      <>
                                          <span>{b.title}</span>
                                          {H.btn('goVote', L('toVote'), '', b.id)}
                                      </>
                                  )
                              )
                          )
                        : ''}
                    {'\n                '}
                    {H.sec(
                        L('linkT'),
                        <>
                            {HemiGameUI.content(H.check('d/link', D().link, L('link')))}
                            {HemiGameUI.content(HemiPlay.note('street') ? H.dim(HemiPlay.note('street')) : '')}
                            {HemiGameUI.content(P.martial() ? H.dim(L('martialOn')) : '')}
                        </>
                    )}
                </>
            );
        },
        log() {
            const l = D().log.slice().reverse().slice(0, 150);
            return l.length ? H.log(l) : H.empty(L('noLog'));
        },
    };
    function card(p) {
        const on = p.status === 'active',
            path = `d/protests/#${p.id}/`,
            bs = P.openBills();
        if (!on)
            return (
                <details className={'pp-card pvk-card'} data-k={HemiGameUI.label('p' + p.id)}>
                    <summary>
                        {p.name} {H.badge(L('w_' + (p.why || 'faded')))}{' '}
                        <span className={'nw-dim'}>
                            {P.dateText(p.start)}
                            {' – '}
                            {P.dateText(p.end)}
                            {' · '}
                            {L('peak')} {HemiGameUI.content(fmt(p.peak))}
                        </span>
                    </summary>
                    <div className={'nw-dim'}>
                        {goalText(p)}
                        {' · '}
                        {L('hurtArrest', { hurt: fmt(p.hurt), arrest: fmt(p.arrest) })}
                    </div>
                    {spark(p)}
                    {H.row(
                        <>
                            {HemiGameUI.content(H.btn('news', L('news'), '', p.id))}
                            {HemiGameUI.content(H.btn('delP', C('remove'), 'nw-danger', p.id))}
                        </>
                    )}
                </details>
            );
        const cr = crowd(p).sort((a, b) => b.n - a.n),
            n = sum(cr.map((x) => x.n));
        return H.card(
            <>
                {H.row(
                    <>
                        <b>{p.name}</b>
                        {H.badge(L('k_' + p.kind))}
                        <span style={HemiGameUI.style('flex:1')}></span>
                        <b>{HemiGameUI.content(fmt(n))}</b>
                        <small className={'nw-dim'}>{L('people')}</small>
                    </>
                )}
                {'\n            '}
                <div className={'nw-dim'}>
                    {goalText(p)}
                    {' · '}
                    {L('since', { date: P.dateText(p.start), d: P.between(p.start, P.nowKey()) })}
                    {' · '}
                    {L('hurtArrest', { hurt: fmt(p.hurt), arrest: fmt(p.arrest) })}
                </div>
                {spark(p)}
                {'\n            '}
                <div className={'nw-lab'}>{L('answer')}</div>
                <div className={'pp-seg'} role={'group'}>
                    {STANCE.map((s) => (
                        <button
                            type={'button'}
                            data-a={'stance'}
                            data-v={HemiGameUI.label(p.id + '|' + s)}
                            className={HemiGameUI.label(p.stance === s ? 'on' : '')}
                            title={L('sd_' + s)}
                            aria-pressed={HemiGameUI.label(p.stance === s)}
                        >
                            {L('s_' + s)}
                        </button>
                    ))}
                </div>
                <div className={'nw-dim'}>{L('sd_' + p.stance)}</div>
                {'\n            '}
                {H.row(
                    <>
                        {HemiGameUI.content(H.btn('offer', L('offer'), '', p.id))}
                        {HemiGameUI.content(H.btn('yield', L('yield'), '', p.id))}
                        {HemiGameUI.content(H.btn('news', L('news'), '', p.id))}
                        {HemiGameUI.content(H.btn('stop', L('stop'), 'nw-danger', p.id))}
                    </>
                )}
                {'\n            '}
                <details data-k={HemiGameUI.label('e' + p.id)}>
                    <summary>{L('edit')}</summary>
                    {H.grid(
                        <>
                            {HemiGameUI.content(H.txt(path + 'name', p.name, L('pName')))}
                            {HemiGameUI.content(
                                H.sel(
                                    path + 'kind',
                                    p.kind,
                                    Object.keys(KIND).map((k) => [k, L('k_' + k)]),
                                    L('kind')
                                )
                            )}
                            {HemiGameUI.content(
                                H.sel(
                                    path + 'goal',
                                    p.goal,
                                    GOAL.map((k) => [k, L('g_' + k)]),
                                    L('goal')
                                )
                            )}
                            {HemiGameUI.content(
                                p.goal === 'bill'
                                    ? H.sel(
                                          path + 'billId',
                                          p.billId,
                                          [['', L('pickBill')], ...bs.map((b) => [b.id, b.title])],
                                          L('bill')
                                      )
                                    : ''
                            )}
                            {HemiGameUI.content(
                                p.goal === 'policy'
                                    ? H.txt(path + 'demand', p.demand || '', L('demand'), L('demandPh'))
                                    : ''
                            )}
                            {HemiGameUI.content(
                                H.sel(
                                    path + 'orgId',
                                    p.orgId,
                                    [['', L('citizens')], ...D().orgs.map((o) => [o.id, o.name])],
                                    L('org')
                                )
                            )}
                            {HemiGameUI.content(H.sel(path + 'lean', p.lean, H.partyOpts(), L('lean')))}
                        </>
                    )}
                    {'\n                '}
                    {H.slide(path + 'mood', L('mood'), Math.round(p.mood), L('moodHint'))}
                    {H.slide(path + 'join', L('join'), p.join, L('joinHint'))}
                    {'\n                '}
                    <div className={'nw-lab'}>{L('byArea')}</div>
                    {H.table(
                        [L('area'), L('nPeople'), L('manual'), ''],
                        cr
                            .slice(0, 40)
                            .map((x) => [
                                esc(x.name),
                                fmt(x.n),
                                <input
                                    className={'nw-in nw-num'}
                                    type={'number'}
                                    min={'0'}
                                    max={'1000000000'}
                                    defaultValue={HemiGameUI.label(x.fixed ? x.n : '')}
                                    placeholder={HemiGameUI.label(fmt(x.n))}
                                    data-set={HemiGameUI.label(path + 'fixed/' + esc(x.id))}
                                    aria-label={HemiGameUI.label(esc(x.name) + ' ' + esc(L('manual')))}
                                />,
                                x.fixed ? H.x('unfix', p.id + '|' + x.id) : '',
                            ])
                    )}
                    {'\n                '}
                    <details data-k={HemiGameUI.label('a' + p.id)}>
                        <summary>{L('where')}</summary>
                        <div className={'nw-row'}>
                            {P.areas()
                                .slice(0, 300)
                                .map((a) => (
                                    <label className={'nw-check'}>
                                        <input
                                            {...HemiGameUI.fields('input', {
                                                type: 'checkbox',
                                                'data-set': path + 'areaPick',
                                                'data-area': esc(a.id),
                                                ...HemiGameUI.props(p.areas.includes(a.id) ? 'checked' : ''),
                                            })}
                                        />{' '}
                                        {a.name}
                                    </label>
                                ))}
                        </div>
                    </details>
                </details>
            </>
        );
    }
    const pr = (id) => D().protests.find((p) => same(p.id, id)),
        two = (v) => {
            const i = v.indexOf('|');
            return [v.slice(0, i), v.slice(i + 1)];
        };
    const M = P.module({
        key: 'civil',
        text: 'sim.civil.',
        main: 'election',
        sub: 'civil',
        after: 'elecSubTabMapproval',
        fresh,
        views: ['now', 'orgs', 'law', 'log'],
        view,
        count: (v) => (v === 'now' ? active().length : 0),
        day,
        lock: 'opinion',
        clean(d) {
            acc.appr = acc.growth = acc.mood = 0;
            d.orgs = arr(d.orgs)
                .filter((o) => o && o.id)
                .map((o) => ({
                    name: '',
                    kind: 'civic',
                    members: 1000,
                    lean: '',
                    ...o,
                    areas: arr(o.areas).map(String),
                }));
            d.protests = arr(d.protests)
                .filter((p) => p && p.id && KIND[p.kind])
                .map((p) => ({
                    mood: 50,
                    join: 50,
                    force: 0.6,
                    stance: 'watch',
                    hurt: 0,
                    arrest: 0,
                    ...p,
                    areas: arr(p.areas).map(String),
                    fixed: P.obj(p.fixed),
                    hist: arr(p.hist),
                }));
            d.law = {
                assembly: clamp(num(P.obj(d.law).assembly, 1), 0, 4),
                labour: clamp(num(P.obj(d.law).labour, 1), 0, 3),
            };
            d.tension = clamp(num(d.tension));
            d.link = d.link !== false;
        },
        changed(path, val, old, elm) {
            const m = path.match(/^d\/(orgs|protests)\/#([^/]+)\/(\w+)/);
            if (!m) return;
            const o = D()[m[1]].find((x) => same(x.id, m[2]));
            if (m[3] === 'areaPick') {
                delete o.areaPick;
                const id = elm.dataset.area;
                o.areas = val ? [...new Set([...o.areas, id])] : o.areas.filter((x) => x !== id);
            }
            if (m[3] === 'billId') o.billTitle = (P.billOf(val) || {}).title || '';
            if (m[1] === 'protests' && m[3] === 'goal') o.rulers = val === 'resign' ? rulersKey() : '';
        },
        bill: {
            law(a, ok) {
                if (ok) {
                    D().law[a.field] = a.level;
                    M.log(
                        'law',
                        L('lLaw', {
                            law: L('law_' + a.field),
                            to: L((a.field === 'assembly' ? 'asm' : 'lab') + a.level),
                        })
                    );
                    M.done();
                }
            },
            policy(a, ok, b) {
                M.log('law', L(ok ? 'lPolicy' : 'lPolicyNo', { title: b.title }));
                if (!ok) start({ name: L('again', { name: a.name }), goal: 'policy', mood: 65, demand: b.title });
                M.done();
            },
        },
        on: {
            new() {
                const b = P.openBills()[0],
                    hot = P.lead((p) => (P.isGov(p) ? -1 : P.probOf(p, 'house')));
                start({
                    goal: b ? 'bill' : 'policy',
                    billId: b ? b.id : '',
                    billTitle: b ? b.title : '',
                    orgId: (D().orgs[0] || {}).id || '',
                    lean: hot && !P.isGov(hot) ? hot.id : '',
                    mood: Math.round(clamp(100 - P.appr(), 30, 80)),
                });
            },
            stance(v) {
                const [id, s] = two(v);
                respond(pr(id), s);
            },
            offer(v) {
                respond(pr(v), 'offer');
            },
            yield(v) {
                respond(pr(v), 'yield');
                return false;
            },
            stop(v) {
                end(pr(v), 'called');
            },
            news(v) {
                article(pr(v));
                return false;
            },
            delP(v) {
                D().protests = D().protests.filter((p) => !same(p.id, v));
            },
            unfix(v) {
                const [id, a] = two(v);
                delete pr(id).fixed[a];
            },
            addOrg() {
                D().orgs.unshift({
                    id: newId('o'),
                    name: L('newOrg'),
                    kind: 'civic',
                    members: Math.round(P.nationPop() * 0.001),
                    lean: '',
                    areas: [],
                });
            },
            seedOrg() {
                const n = P.nationPop();
                D().orgs = ORG.map((k, i) => ({
                    id: newId('o'),
                    name: L('seed_' + k),
                    kind: k,
                    members: Math.round(n * [0.004, 0.03, 0.006, 0.01][i]),
                    lean: '',
                    areas: [],
                }));
            },
            delOrg(v) {
                D().orgs = D().orgs.filter((o) => !same(o.id, v));
                D().protests.forEach((p) => {
                    if (same(p.orgId, v)) p.orgId = '';
                });
            },
            law(v) {
                const [f, n] = two(v);
                lawTo(f, +n);
            },
            disp() {
                M.showDisp();
                return false;
            },
            goRev() {
                switchSubTab('cabinet', 'revolution');
                return false;
            },
            goCoup() {
                switchSubTab('cabinet', 'coup');
                return false;
            },
            goVote(v) {
                if (typeof selectBillForVote === 'function') selectBillForVote(v);
                switchSubTab('law', 'vote');
                return false;
            }, // eslint-disable-line no-undef
            pick(v) {
                M.ui.pick = v;
                M.drawDisp();
                return false;
            },
        },
        disp: {
            draw(box) {
                const on = active(),
                    pick = on.find((p) => same(p.id, M.ui.pick)),
                    use = pick ? [pick] : on,
                    per = {};
                use.forEach((p) =>
                    crowd(p).forEach((x) => {
                        const t = per[x.id] || (per[x.id] = { ...x, n: 0 });
                        t.n += x.n;
                    })
                );
                const rows = Object.values(per).sort((a, b) => b.n - a.n),
                    den = (a) => (a.n / Math.max(1, P.areaPop(a.area))) * 1000,
                    top = Math.max(1e-9, ...rows.map(den)),
                    byKey = {};
                rows.forEach((r) =>
                    r.area.keys.forEach((k) => {
                        byKey[k] = r;
                    })
                );
                HemiGameUI.surface(
                    box,
                    <>
                        <h3>{L('dispT')}</h3>
                        {on.length ? (
                            <div className={'pp-seg'}>
                                <button
                                    type={'button'}
                                    data-a={'pick'}
                                    data-v={''}
                                    className={HemiGameUI.label(pick ? '' : 'on')}
                                >
                                    {L('all')}
                                </button>
                                {on.map((p) => (
                                    <button
                                        type={'button'}
                                        data-a={'pick'}
                                        data-v={HemiGameUI.label(p.id)}
                                        className={HemiGameUI.label(pick === p ? 'on' : '')}
                                    >
                                        {p.name}
                                    </button>
                                ))}
                            </div>
                        ) : (
                            ''
                        )}
                        <div className={'nw-dim'}>{L('dispHint')}</div>
                        <div data-map={''}></div>
                        {HemiGameUI.content(
                            rows.length
                                ? P.legend([
                                      [P.ramp(0), L('few')],
                                      [P.ramp(0.5), r1(top / 2) + ' / 1000'],
                                      [P.ramp(0.99), r1(top) + ' / 1000'],
                                  ])
                                : ''
                        )}
                        {'\n                '}
                        {rows.length
                            ? H.table(
                                  [L('area'), L('nPeople'), L('per1000')],
                                  rows.slice(0, 30).map((r) => [esc(r.name), fmt(r.n), r1(den(r))])
                              )
                            : H.empty(L('noProtest'))}
                    </>
                );
                P.map(box.querySelector('[data-map]'), {
                    fill: (k) => (byKey[k] && byKey[k].n ? P.ramp(den(byKey[k]) / top) : 'rgba(128,128,128,.18)'),
                    title: (k) => `${P.nameOf(k)}${byKey[k] ? ` — ${byKey[k].name} ${fmt(byKey[k].n)}` : ''}`,
                });
            },
        },
    });
    // 시나리오가 여론 직접 수정을 잠갔으면(playRules.locks.opinion) 만들고 지우고 끝내는 단추는 막는다. 정부 대응 · 협상 · 양보 · 법 · 기사는 게임 진행이라 그대로
    ['new', 'stop', 'delP', 'unfix', 'addOrg', 'seedOrg', 'delOrg'].forEach((k) => {
        const f = M.def.on[k];
        M.def.on[k] = (v, elm) => (M.blocked(k) ? false : f(v, elm));
    });
    const D = () => M.D,
        L = M.L;
    M.api = { start, end, active, total, sizeOf, crowd, respond, lawTo, risk, goalText };
    P.rule &&
        P.rule('civil', {
            cond: {
                protest: (v) => P.cmp(v.of === 'count' ? active().length : v.of === 'risk' ? risk() : total(), v),
                civil_law: (v) => P.cmp(D().law[v.of === 'labour' ? 'labour' : 'assembly'], v),
            },
            eff: {
                start_protest: (v) => {
                    start({
                        name: v.name || '',
                        kind: KIND[v.kind] ? v.kind : 'rally',
                        goal: v.goal === 'resign' || v.goal === 'election' ? v.goal : 'policy',
                        rulers: v.goal === 'resign' ? rulersKey() : '',
                        mood: clamp(num(v.value, 60)),
                        force: 1,
                    });
                    M.done();
                },
                end_protest: () => {
                    active().forEach((p) => end(p, 'faded'));
                    M.done();
                },
                protest_mood: (v) => {
                    active().forEach((p) => {
                        p.mood = clamp(p.mood + num(v.value));
                    });
                    M.done();
                },
            },
        });
})();
