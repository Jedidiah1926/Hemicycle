// ===== 사법부 (1.7.8) — 새 메뉴 "사법": 최고 법원 · 헌법 재판 · 탄핵 =====
// 재판관마다 정부에 대한 태도(0 비판 ~ 100 우호)와 임기가 있다. 판단은 (독립성만큼) 사안의 무게를 따르고 (나머지는) 태도를 따른다. 재판관 의견은 직접 바꿀 수도 있다.
/* global i18n, bills, parties, president, pm, cabinetMembers, updatePartyStatus, removeCabinetMember, renderPresidentSection, renderPmSection, renderCabinetDisplay, renderCabinetMembersList, effRoleLabel, lawBookEntries,
   showCustomAlert, showCustomConfirm, switchMainTab, switchSubTab, elecSwitchSub, refreshUI, simulate */
(function () {
    'use strict';
    const P = window.HemiKit;
    if (!P) return;
    const { H, C, esc, arr, obj, num, sum, clamp, r1, same, newId, fmt } = P,
        parts = (v) => v.split('|');
    P.mainMenu('court', '🔨 ' + i18n('sim.court.menu'), 'mainTabCabinet', 'supreme');

    // ---------------- 최고 법원 ----------------
    const APP = ['president', 'parliament', 'mixed'];
    const fresh = () => ({
        name: '',
        size: 9,
        term: 72,
        need: 67,
        indep: 60,
        appoint: 'mixed',
        confirm: true,
        judges: [],
        noms: [],
        trials: [],
        log: [],
    });
    // 67%는 3분의 2, 51%는 과반으로 센다
    const rules = HemiElection.judiciary;
    const req = rules.required,
        count = rules.count;
    const bench = () => rules.bench(D()),
        judge = (id) => D().judges.find((j) => same(j.id, id));
    const ballots = (merit, against, old) =>
        rules.ballots(D(), merit, against, obj(old), !!P.regime(), gameSession.random);
    const tally = (votes) => rules.tally(D(), votes);
    const benchView = (part, trial) =>
        part(
            HemiGameUI.judicialBench({
                judges: D().judges,
                active: bench(),
                trial,
                label: L,
            })
        );
    function seat(o) {
        const now = P.nowKey(),
            m = num(D().term, 72);
        D().judges.push({
            id: newId('j'),
            name: '',
            lean: 50,
            pid: '',
            chief: !D().judges.some((j) => j.chief),
            start: now,
            end: now && m ? addM(now, m) : null,
            status: 'on',
            ...o,
        });
    }
    const addM = (k, m) => HemiCalendar.addMonths(k, m);
    // 의회 표결 (임명 동의 · 탄핵 소추) — 정당마다 고른다. 여당은 정부 편, 야당은 반대편이 기본
    const chamber = () => 'house',
        partyVotes = (votes, govYes) =>
            P.realParties()
                .filter((p) => P.seatsOf(p, chamber()) > 0)
                .sort((a, b) => P.seatsOf(b, chamber()) - P.seatsOf(a, chamber()))
                .map((p) => ({
                    p,
                    n: P.seatsOf(p, chamber()),
                    v: votes[p.id] || (P.isGov(p) === govYes ? 'yes' : 'no'),
                }));
    const partyRows = (part, rows, action, id) => part(HemiGameUI.partyBallots({ rows, action, id, label: L }));

    const view = {
        bench(_, part) {
            const js = D().judges,
                gap = D().size - js.length;
            return (
                <>
                    {HemiGameUI.content(
                        H.stat([
                            [L('nJudge'), `${bench().length}/${D().size}`],
                            [L('indep'), r1(D().indep)],
                            [L('avgLean'), js.length ? r1(sum(js.map((j) => j.lean)) / js.length) : '–'],
                        ])
                    )}
                    {HemiGameUI.content(
                        js.length ? (
                            <>
                                {HemiGameUI.content(benchView(part))}
                                {HemiGameUI.content(<div className={'nw-dim'}>{L('leanHint')}</div>)}
                            </>
                        ) : (
                            ''
                        )
                    )}
                    {HemiGameUI.content(
                        js.length ? '' : H.empty(L('noJudge'), H.btn('fill', L('fillAll'), 'nw-primary'))
                    )}
                    {HemiGameUI.content(gap > 0 && js.length ? H.card(H.dim(L('gap', { n: gap }))) : '')}
                    {HemiGameUI.content(
                        part(
                            HemiGameUI.appointments({
                                label: L,
                                remove: C('remove'),
                                gap,
                                confirm: D().confirm,
                                parties: H.partyOpts(),
                                today: P.strOf(P.nowKey()) || 'YYYY-MM-DD',
                                nominations: D().noms.map((n) => {
                                    const rows = partyVotes(n.votes, true),
                                        { y, n: no } = count(rows);
                                    return { ...n, rows, result: L('yn', { y, n: no }) };
                                }),
                                judges: js.map((j) => ({
                                    ...j,
                                    start: j.start ? P.strOf(j.start) : '',
                                    end: j.end ? P.strOf(j.end) : '',
                                    until: j.end ? L('until', { d: P.dateText(j.end) }) : '',
                                })),
                            })
                        )
                    )}
                </>
            );
        },
        trials(_, part) {
            return D().trials.length
                ? part(
                      HemiGameUI.courtTrials({
                          label: L,
                          remove: C('remove'),
                          enabled: bench().length > 0,
                          trials: D().trials.map((t) => ({ ...t, date: P.dateText(t.key) })),
                      })
                  )
                : H.empty(L('noTrial'));
        },
        setup() {
            return (
                <>
                    {HemiGameUI.content(
                        H.grid(
                            <>
                                {HemiGameUI.content(H.txt('d/name', D().name, L('courtName'), L('courtPh')))}
                                {HemiGameUI.content(H.num('d/size', D().size, 1, 30, 1, L('size')))}
                                {HemiGameUI.content(H.num('d/term', D().term, 0, 600, 1, L('term'), L('months')))}
                                {HemiGameUI.content(H.num('d/need', D().need, 50, 100, 1, L('need'), '%'))}
                                {HemiGameUI.content(
                                    H.sel(
                                        'd/appoint',
                                        D().appoint,
                                        APP.map((k) => [k, L('ap_' + k)]),
                                        L('appoint')
                                    )
                                )}
                            </>
                        )
                    )}
                    {HemiGameUI.content(H.check('d/confirm', D().confirm, L('confirm')))}
                    {HemiGameUI.content(H.slide('d/indep', L('indep'), Math.round(D().indep), L('indepHint')))}
                </>
            );
        },
        log() {
            const l = D().log.slice().reverse().slice(0, 150);
            return l.length ? H.log(l) : H.empty(L('noLog'));
        },
    };
    const M = P.module({
        key: 'court',
        text: 'sim.court.',
        main: 'court',
        sub: 'supreme',
        fresh,
        views: ['bench', 'trials', 'setup', 'log'],
        view,
        count: (v) => (v === 'trials' ? D().trials.filter((t) => t.status === 'open').length : 0),
        lock: 'government',
        play: (p) => /noms/.test(p),
        head: () => P.namesList(),
        clean(d) {
            d.judges = arr(d.judges)
                .filter((j) => j && j.id)
                .map((j) => ({ lean: 50, status: 'on', pid: '', ...j }));
            d.noms = arr(d.noms).map((n) => ({ ...n, votes: obj(n.votes) }));
            d.trials = arr(d.trials);
            d.indep = clamp(num(d.indep, 60));
            d.need = clamp(num(d.need, 67), 50, 100);
            d.size = clamp(Math.round(num(d.size, 9)), 1, 30);
        },
        day(c) {
            rules.retire(D(), c.now).forEach((j) => M.log('retire', L('lTerm', { n: j.name || L('noName') })));
            D().noms.forEach((n) => {
                n.age = num(n.age) + c.days;
            });
        },
        on: {
            fill() {
                const g = P.rulers(),
                    o = P.realParties().filter((p) => !P.isGov(p) && P.seatsOf(p, 'house') > 0);
                for (let i = D().judges.length; i < D().size; i++) {
                    const gov = i % 2 === 0,
                        l = gov ? g : o,
                        p = l.length ? l[i % l.length] : null,
                        m = num(D().term, 72),
                        now = P.nowKey();
                    seat({
                        name: L('judgeN', { n: i + 1 }),
                        lean: Math.round(clamp((gov ? 65 : 38) + (gameSession.random() - 0.5) * 30)),
                        pid: p ? String(p.id) : '',
                        end: now && m ? addM(now, Math.max(1, Math.round((m * (i + 1)) / D().size))) : null,
                    });
                }
            },
            nom() {
                const i = document.getElementById('jdNom'),
                    n = i.value.trim();
                if (!n) {
                    showCustomAlert(L('needName'));
                    return false;
                }
                D().noms.unshift({
                    id: newId('n'),
                    name: n.slice(0, 60),
                    lean: D().appoint === 'parliament' ? 50 : 65,
                    votes: {},
                    key: P.nowKey(),
                });
                i.value = '';
            },
            delNom(v) {
                D().noms = D().noms.filter((n) => !same(n.id, v));
            },
            nomV(v) {
                const [id, p, k] = parts(v);
                D().noms.find((n) => same(n.id, id)).votes[p] = k;
            },
            confirmN(v) {
                const n = D().noms.find((x) => same(x.id, v)),
                    c = count(partyVotes(n.votes, true)),
                    ok = rules.confirm(D(), n.lean, c);
                D().noms = D().noms.filter((x) => x !== n);
                if (ok) {
                    seat({ name: n.name, lean: n.lean, pid: String((P.rulers()[0] || {}).id || '') });
                }
                M.log(
                    'nominate',
                    L(ok ? 'lOk' : 'lNo', { n: n.name }),
                    D().confirm ? L('yn', { y: c.y, n: c.n }) : ''
                );
                P.toast(L(ok ? 'lOk' : 'lNo', { n: n.name }));
            },
            chief(v) {
                D().judges.forEach((j) => {
                    j.chief = same(j.id, v);
                });
            },
            delJ(v) {
                const j = judge(v);
                D().judges = D().judges.filter((x) => x !== j);
                if (j.chief && D().judges[0]) D().judges[0].chief = true;
                M.log('retire', L('lLeft', { n: j.name || L('noName') }));
            },
            tryIt(v) {
                const t = D().trials.find((x) => same(x.id, v)),
                    k = tally(ballots(t.merit, false));
                t.y = k.y;
                t.n = k.n;
                t.status = k.y > k.n ? 'guilty' : 'cleared';
                t.done = P.nowKey();
                M.log('trial', L(t.status === 'guilty' ? 'lGuilty' : 'lClear', { n: t.name }), t.title, {
                    how: t.status,
                    person: t.pid,
                });
                const pl = P.mods.politicians;
                if (pl && t.pid && pl.api.person(t.pid)) {
                    const c = pl.api.ex(t.pid).cases.find((x) => same(x.id, t.cid));
                    if (c) pl.api.move(t.pid, c, t.status);
                    if (t.status === 'guilty' && t.merit > 60) pl.api.leave(t.pid, null, 'l_resign');
                }
            },
            delT(v) {
                D().trials = D().trials.filter((t) => !same(t.id, v));
            },
        },
    });
    const D = () => M.D,
        L = M.L;
    M.api = {
        bench,
        tally,
        ballots,
        seat,
        partyVotes,
        count,
        trial(pid, c) {
            if (D().trials.some((t) => same(t.cid, c.id) && t.status === 'open')) return;
            D().trials.unshift({
                id: newId('t'),
                pid,
                cid: c.id,
                name: P.mods.politicians.api.person(pid).name,
                title: c.title,
                merit: clamp(35 + c.sev * 9),
                status: 'open',
                key: P.nowKey(),
            });
        },
    };

    // ---------------- 헌법 재판 ----------------
    const laws = () => {
        try {
            return lawBookEntries().map((e) => e.latest);
        } catch (e) {
            return [];
        }
    };
    const RV = P.module({
        key: 'review',
        text: 'sim.review.',
        main: 'court',
        sub: 'review',
        after: 'subTabSupreme',
        fresh: () => ({ cases: [], struck: {}, log: [] }),
        views: ['cases', 'log'],
        lock: 'government',
        play: () => true,
        view: {
            cases(_, part) {
                const pending = new Set(
                    R()
                        .cases.filter((c) => c.status === 'open')
                        .map((c) => String(c.ref))
                );
                return part(
                    HemiGameUI.reviewCases({
                        judges: D().judges,
                        active: bench(),
                        label: L,
                        common: C,
                        review: LR,
                        laws: laws()
                            .filter((b) => !pending.has(String(b.id)))
                            .map(({ id, title }) => ({ id, title })),
                        parties: P.realParties()
                            .filter((p) => !['dissolved', 'banned'].includes(p.status))
                            .map(({ id, name }) => ({ id, name })),
                        cases: R().cases.map((c) => {
                            if (c.status !== 'open')
                                return { ...c, summary: P.dateText(c.done) + ' · ' + L('yn', { y: c.y, n: c.n }) };
                            const t = tally(c.votes);
                            return {
                                ...c,
                                summary: LR('count', { y: t.y, all: t.all, need: req(t.all, D().need) }),
                            };
                        }),
                    })
                );
            },
            log() {
                const l = R().log.slice().reverse().slice(0, 150);
                return l.length ? H.log(l) : H.empty(L('noLog'));
            },
        },
        clean(d) {
            d.cases = arr(d.cases)
                .filter((c) => c && c.id)
                .map((c) => ({ ...c, votes: obj(c.votes), who: arr(c.who) }));
            d.struck = obj(d.struck);
        },
        on: {
            toBench() {
                M.go('bench');
                return false;
            },
            law() {
                const b = P.billOf(document.getElementById('rvLaw').value);
                if (!b) return false;
                open('law', b.id, b.title);
            },
            party() {
                const p = P.partyById(document.getElementById('rvParty').value);
                if (!p) return false;
                open('party', String(p.id), LR('partyT', { p: p.name }), 35);
            },
            hear(v) {
                const c = rc(v);
                c.votes = ballots(c.merit, c.kind === 'party' ? false : true, {});
            },
            op(v) {
                const [c, j, k] = parts(v),
                    x = rc(c);
                x.votes[j] = { ...(x.votes[j] || {}), v: k, set: true };
            },
            decide(v) {
                const c = rc(v);
                if (c.kind === 'party' && tally(c.votes).pass) {
                    showCustomConfirm(LR('dissolveAsk', { p: (P.partyById(c.ref) || {}).name }), () => {
                        decide(c);
                        RV.done();
                    });
                    return false;
                }
                decide(c);
            },
            delC(v) {
                const c = rc(v);
                R().cases = R().cases.filter((x) => x !== c);
                if (c.status === 'open') delete R().struck[c.ref];
            },
            back(v) {
                const c = rc(v);
                delete R().struck[c.ref];
                c.result = 'upheld';
            },
            news(v) {
                const c = rc(v);
                P.NW.compose({
                    title: LR('art_' + c.result, { t: c.title }),
                    body: LR('artB', { d: P.dateText(c.done), t: c.title, y: c.y, n: c.n }),
                    type: 'politics',
                });
                return false;
            },
        },
    });
    const R = () => RV.D,
        LR = RV.L,
        rc = (id) => R().cases.find((c) => same(c.id, id));
    function open(kind, ref, title, merit) {
        const c = {
            id: newId('r'),
            kind,
            ref: String(ref),
            title,
            merit: merit ?? 45,
            susp: false,
            votes: {},
            status: 'open',
            who: [],
            key: P.nowKey(),
        };
        R().cases.unshift(c);
        RV.log('case', LR('lOpen', { t: title }));
        return c;
    }
    function decide(c) {
        const t = rules.review(D(), c, R().struck, P.nowKey());
        if (c.kind === 'law') {
            if (t.pass) P.addAppr(-1, 'affair');
        } else {
            const i = simState.parties.findIndex((p) => same(p.id, c.ref));
            if (t.pass && i >= 0) {
                const p = simState.parties[i],
                    name = p.name;
                updatePartyStatus(i, 'dissolved');
                D().indep = clamp(D().indep - 4);
                if (P.mods.civil)
                    P.mods.civil.api.start({
                        name: LR('protest', { p: name }),
                        goal: 'policy',
                        kind: 'rally',
                        mood: 75,
                        demand: LR('protestD'),
                    });
            }
        }
        RV.log('case', LR('l_' + c.result, { t: c.title }), L('yn', { y: t.y, n: t.n }), {
            how: c.result,
            cid: c.id,
        });
        refreshUI();
    }
    // 위헌으로 효력을 잃은 법(과 효력을 멈춘 법)은 법령집에서 빠진다
    P.wrap('lawBookEntries', function (o, a) {
        const l = o.apply(this, a);
        const off = new Set([
            ...Object.keys(R().struck),
            ...R()
                .cases.filter((c) => c.status === 'open' && c.susp)
                .map((c) => c.ref),
        ]);
        return off.size && !document.getElementById('contentReview').classList.contains('active')
            ? l.filter((e) => !off.has(String(e.latest.id)))
            : l.filter((e) => !R().struck[e.latest.id]);
    });
    RV.api = { open, decide, struck: () => R().struck };

    // ---------------- 탄핵 ----------------
    const WHO = ['president', 'pm', 'minister', 'judge'];
    const IM = P.module({
        key: 'impeach',
        text: 'sim.impeach.',
        main: 'court',
        sub: 'impeach',
        after: 'subTabReview',
        fresh: () => ({ rule: { quorum: 67, body: 'court', bodyNeed: 67, suspend: true }, cases: [], log: [] }),
        views: ['cases', 'setup', 'log'],
        lock: 'government',
        play: (p) => !/rule/.test(p),
        head: () => P.namesList(),
        count: (v) =>
            v === 'cases' ? I().cases.filter((c) => c.status === 'motion' || c.status === 'court').length : 0,
        view: {
            cases(_, part) {
                return (
                    <>
                        {HemiGameUI.content(part(HemiGameUI.impeachmentMotion({ label: LI, targets: targets() })))}
                        {HemiGameUI.content(
                            I().cases.length
                                ? HemiGameUI.joinViews(
                                      I().cases.map((c) => imCard(c, part)),
                                      ''
                                  )
                                : H.empty(LI('none'))
                        )}
                    </>
                );
            },
            setup() {
                const r = I().rule;
                return (
                    <>
                        {HemiGameUI.content(
                            H.grid(
                                <>
                                    {HemiGameUI.content(
                                        H.num('d/rule/quorum', r.quorum, 1, 100, 1, LI('quorum'), '%')
                                    )}
                                    {HemiGameUI.content(
                                        H.sel(
                                            'd/rule/body',
                                            r.body,
                                            [
                                                ['court', LI('b_court')],
                                                ...(P.chambers().includes('senate')
                                                    ? [['senate', LI('b_senate')]]
                                                    : []),
                                                ['none', LI('b_none')],
                                            ],
                                            LI('body')
                                        )
                                    )}
                                    {HemiGameUI.content(
                                        H.num('d/rule/bodyNeed', r.bodyNeed, 1, 100, 1, LI('bodyNeed'), '%')
                                    )}
                                </>
                            )
                        )}
                        {HemiGameUI.content(H.check('d/rule/suspend', r.suspend, LI('suspend')))}
                        {HemiGameUI.content(H.dim(LI('setupHint')))}
                    </>
                );
            },
            log() {
                const l = I().log.slice().reverse().slice(0, 150);
                return l.length ? H.log(l) : H.empty(L('noLog'));
            },
        },
        clean(d, f) {
            d.rule = { ...f.rule, ...obj(d.rule) };
            d.cases = arr(d.cases)
                .filter((c) => c && c.id)
                .map((c) => ({ ...c, pv: obj(c.pv), sv: obj(c.sv), votes: obj(c.votes) }));
        },
        on: {
            move() {
                const [kind, ref] = parts(document.getElementById('imWho').value),
                    why = document.getElementById('imWhy').value.trim();
                if (!why) {
                    showCustomAlert(LI('needWhy'));
                    return false;
                }
                propose(kind, ref, why);
            },
            pv(v) {
                const [c, p, k] = parts(v);
                ic(c).pv[p] = k;
            },
            sv(v) {
                const [c, p, k] = parts(v);
                ic(c).sv[p] = k;
            },
            run(v) {
                motion(ic(v));
            },
            hear(v) {
                const c = ic(v);
                c.votes = ballots(c.merit, c.kind !== 'judge', {});
            },
            op(v) {
                const [c, j, k] = parts(v),
                    x = ic(c);
                x.votes[j] = { ...(x.votes[j] || {}), v: k, set: true };
            },
            decide(v) {
                verdict(ic(v));
                return false;
            },
            delI(v) {
                const c = ic(v);
                I().cases = I().cases.filter((x) => x !== c);
                if (c.kind === 'judge' && judge(c.ref) && c.status === 'court') judge(c.ref).status = 'on';
            },
            toBench() {
                M.go('bench');
                return false;
            },
            elect() {
                switchMainTab('election');
                elecSwitchSub('overview');
                return false;
            },
            succeed(v) {
                const c = ic(v),
                    n = (c.acting || '').trim();
                if (!n) {
                    showCustomAlert(LI('needAct'));
                    return false;
                }
                if (c.kind === 'president') {
                    simState.president.name = n;
                    renderPresidentSection();
                } else {
                    simState.pm.name = n;
                    renderPmSection();
                }
                c.next = n;
                renderCabinetDisplay();
                IM.log('succeed', LI('lNext', { n, t: c.title }));
            },
            news(v) {
                const c = ic(v);
                P.NW.compose({
                    title: LI('art_' + c.status, { n: c.name, t: c.title }),
                    body: LI('artB', {
                        d: P.dateText(c.done || c.at || c.key),
                        n: c.name,
                        t: c.title,
                        w: c.why,
                        y: c.y ?? '–',
                        no: c.n ?? '–',
                    }),
                    type: 'politics',
                });
                return false;
            },
        },
    });
    const I = () => IM.D,
        LI = IM.L,
        ic = (id) => I().cases.find((c) => same(c.id, id)),
        role = (k) => {
            try {
                return effRoleLabel(k);
            } catch (e) {
                return LI('w_' + k);
            }
        };
    const targets = () => [
        ...(simState.president.name
            ? [
                  {
                      kind: 'president',
                      ref: 'p',
                      name: simState.president.name,
                      title: role('president'),
                      pid: simState.president.partyId,
                  },
              ]
            : []),
        ...(simState.pm.name
            ? [{ kind: 'pm', ref: 'm', name: simState.pm.name, title: role('pm'), pid: simState.pm.partyId }]
            : []),
        ...simState.cabinetMembers
            .filter((m) => m.name)
            .map((m) => ({
                kind: 'minister',
                ref: String(m.id),
                name: m.name,
                title: m.position || LI('w_minister'),
                pid: m.partyId,
            })),
        ...D().judges.map((j) => ({ kind: 'judge', ref: String(j.id), name: j.name, title: L('judge'), pid: '' })),
    ];
    const scount = (c) => {
        const r = P.realParties()
            .filter((p) => P.seatsOf(p, 'senate') > 0)
            .map((p) => ({ p, n: P.seatsOf(p, 'senate'), v: c.sv[p.id] || (P.isGov(p) ? 'no' : 'yes') }));
        return { r, ...count(r) };
    };
    function propose(kind, ref, why) {
        const t = targets().find((x) => x.kind === kind && same(x.ref, ref));
        if (
            !t ||
            I().cases.some((c) => c.kind === kind && same(c.ref, ref) && ['motion', 'court'].includes(c.status))
        ) {
            showCustomAlert(LI('already'));
            return null;
        }
        const c = {
            id: newId('im'),
            kind,
            ref: String(ref),
            name: t.name,
            title: t.title,
            pid: String(t.pid ?? ''),
            why: why.slice(0, 200),
            merit: Math.round(clamp(75 - P.appr(kind === 'president' ? 'president' : 'cabinet') * 0.6)),
            status: 'motion',
            pv: {},
            sv: {},
            votes: {},
            acting: '',
            key: P.nowKey(),
        };
        I().cases.unshift(c);
        IM.log('motion', LI('lMotion', { n: c.name, t: c.title }), c.why);
        return c;
    }
    function motion(c) {
        const k = count(partyVotes(c.pv, false));
        const ok = rules.motion(c, k, I().rule, D(), P.nowKey());
        IM.log('motion', LI(ok ? 'lPass' : 'lFail', { n: c.name, t: c.title }), L('yn', { y: k.y, n: k.n }), {
            how: ok ? 'pass' : 'fail',
            cid: c.id,
        });
        if (ok) {
            c.acting =
                c.acting ||
                (c.kind === 'president'
                    ? simState.pm.name
                    : (simState.cabinetMembers.find((m) => m.name && !same(m.id, c.ref)) || {}).name) ||
                '';
            P.addAppr(-3, 'affair');
            if (I().rule.body === 'none') {
                c.status = 'court';
                remove(c, true);
                return;
            }
            const cv = P.mods.civil;
            if (cv && (c.kind === 'president' || c.kind === 'pm'))
                cv.api.start({
                    name: LI('proY', { n: c.name }),
                    kind: 'march',
                    goal: 'resign',
                    rulers: P.rulers()
                        .map((q) => q.id)
                        .sort()
                        .join(','),
                    mood: 72,
                });
        } else P.addAppr(1, 'affair');
    }
    function verdict(c) {
        const sen = I().rule.body === 'senate',
            k = sen ? scount(c) : tally(c.votes),
            ok = rules.passes(k, I().rule.bodyNeed),
            go = () => {
                c.jy = k.y;
                c.jn = k.n;
                remove(c, ok);
                IM.done();
            };
        if (ok) showCustomConfirm(LI('removeAsk', { n: c.name, t: c.title }), go);
        else go();
    }
    function remove(c, ok) {
        rules.verdict(c, ok, P.nowKey(), D(), {
            president: simState.president,
            pm: simState.pm,
            cabinetMembers: simState.cabinetMembers,
        });
        IM.log(
            'verdict',
            LI(ok ? 'lRemoved' : 'lKept', { n: c.name, t: c.title }),
            c.jy != null ? L('yn', { y: c.jy, n: c.jn }) : '',
            { how: ok ? 'removed' : 'kept', cid: c.id }
        );
        if (!ok) {
            P.addAppr(4, 'affair');
            return;
        }
        const pl = P.mods.politicians,
            who = pl && pl.api.byName(c.name);
        if (who) {
            const e = pl.api.ex(who.id);
            e.trust = clamp(e.trust - 25);
            e.favor = clamp(e.favor - 15);
        }
        if (c.kind === 'president') renderPresidentSection();
        else if (c.kind === 'pm') renderPmSection();
        else if (c.kind === 'minister') renderCabinetMembersList();
        P.addAppr(-2, 'affair');
        renderCabinetDisplay();
        refreshUI();
    }
    function imCard(c, part) {
        const rows = partyVotes(c.pv, false),
            k = count(rows),
            need = req(k.all, I().rule.quorum),
            tone = { motion: 'mid', court: 'mid', failed: '', removed: 'bad', dismissed: 'good' }[c.status],
            sen = I().rule.body === 'senate';
        let body = '';
        if (c.status === 'motion')
            body = (
                <>
                    {HemiGameUI.content(partyRows(part, rows, 'pv', c.id))}
                    {HemiGameUI.content(
                        H.row(
                            <>
                                <span className={'nw-dim'} style={HemiGameUI.style('flex:1')}>
                                    {LI('need', { y: k.y, need })}
                                </span>
                                {H.btn('run', LI('run'), 'nw-primary', c.id)}
                            </>
                        )
                    )}
                </>
            );
        else if (c.status === 'court') {
            const s = sen ? scount(c) : null,
                t = sen ? s : tally(c.votes),
                nd = req(t.all, I().rule.bodyNeed);
            body = (
                <>
                    {HemiGameUI.content(
                        I().rule.suspend
                            ? H.card(
                                  <>
                                      {HemiGameUI.content(H.dim(LI('suspended', { n: c.name })))}
                                      {HemiGameUI.content(
                                          H.grid(
                                              H.txt(
                                                  `d/cases/#${c.id}/acting`,
                                                  c.acting,
                                                  LI('acting'),
                                                  '',
                                                  'list="pvNames"'
                                              )
                                          )
                                      )}
                                  </>
                              )
                            : ''
                    )}
                    {HemiGameUI.content(
                        sen ? (
                            partyRows(part, s.r, 'sv', c.id)
                        ) : bench().length ? (
                            <>
                                {HemiGameUI.content(H.slide(`d/cases/#${c.id}/merit`, LI('merit'), c.merit))}
                                {HemiGameUI.content(
                                    H.row(
                                        H.btn(
                                            'hear',
                                            Object.keys(c.votes).length ? LR('again') : LR('hear'),
                                            '',
                                            c.id
                                        )
                                    )
                                )}
                                {HemiGameUI.content(Object.keys(c.votes).length ? benchView(part, c) : '')}
                            </>
                        ) : (
                            <>
                                {HemiGameUI.content(H.dim(LR('needJudge')))}
                                {HemiGameUI.content(H.row(H.btn('toBench', LR('toBench'))))}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        sen || Object.keys(c.votes).length
                            ? H.row(
                                  <>
                                      <span className={'nw-dim'} style={HemiGameUI.style('flex:1')}>
                                          {LI('need', { y: t.y, need: nd })}
                                      </span>
                                      {H.btn('decide', LR('decide'), 'nw-primary', c.id)}
                                  </>
                              )
                            : ''
                    )}
                </>
            );
        } else
            body = (
                <>
                    {HemiGameUI.content(
                        H.dim(
                            `${P.dateText(c.done || c.at)} · ${LI('motionR', { y: c.y, n: c.n })}${c.jy != null ? ' · ' + LI('bodyR', { y: c.jy, n: c.jn }) : ''}`
                        )
                    )}
                    {HemiGameUI.content(
                        c.status === 'removed' && (c.kind === 'president' || c.kind === 'pm') && !c.next
                            ? H.card(
                                  <>
                                      {HemiGameUI.content(H.dim(LI('nextT')))}
                                      {HemiGameUI.content(
                                          H.grid(
                                              H.txt(
                                                  `d/cases/#${c.id}/acting`,
                                                  c.acting,
                                                  LI('acting'),
                                                  '',
                                                  'list="pvNames"'
                                              )
                                          )
                                      )}
                                      {HemiGameUI.content(
                                          H.row(
                                              <>
                                                  {HemiGameUI.content(
                                                      H.btn('succeed', LI('succeed'), 'nw-primary', c.id)
                                                  )}
                                                  {HemiGameUI.content(H.btn('elect', LI('elect')))}
                                              </>
                                          )
                                      )}
                                  </>
                              )
                            : ''
                    )}
                </>
            );
        return (
            <details
                {...HemiGameUI.fields('details', {
                    class: 'pp-card pvk-card',
                    'data-k': 'i' + c.id,
                    ...HemiGameUI.props(
                        ['motion', 'court'].includes(c.status) || I().cases[0] === c ? 'open' : ''
                    ),
                })}
            >
                <summary>
                    {c.name} <span className={'nw-dim'}>{c.title}</span> {H.badge(LI('st_' + c.status), tone)}
                </summary>
                <div className={'pvk-quote'}>{c.why}</div>
                {body}
                {H.row(
                    <>
                        {HemiGameUI.content(H.btn('news', LR('news'), '', c.id))}
                        {HemiGameUI.content(H.btn('delI', C('remove'), 'nw-danger', c.id))}
                    </>
                )}
            </details>
        );
    }
    IM.api = { propose, motion, remove, targets, cases: () => I().cases };
    P.css(
        '.jd-op { display: flex; flex-direction: column; gap: 5px; padding: 6px 0; border-bottom: 1px solid var(--pv-line); } .jd-op .nw-in { width: 100%; box-sizing: border-box; }'
    );
    P.rule('court', {
        cond: {
            impeached: (v) =>
                P.cmp(
                    I().cases.filter((c) => c.status === 'removed' && (!v.of || v.of === 'any' || c.kind === v.of))
                        .length,
                    v
                ),
            court_independence: (v) => P.cmp(D().indep, v),
        },
        eff: {
            court_independence: (v) => {
                D().indep = clamp(D().indep + num(v.value));
                M.done();
            },
            impeach: (v) => {
                const k = WHO.includes(v.of) ? v.of : 'president',
                    t = targets().find((x) => x.kind === k);
                if (t && !I().cases.some((c) => c.kind === k && ['motion', 'court'].includes(c.status))) {
                    propose(k, t.ref, LI('scn'));
                    IM.done();
                }
            },
        },
    });
})();
