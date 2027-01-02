// Generated from frontend/screens/features/links.jsx by npm run build.
// ===== 연결 (1.7.9) — 국가 › 연결 =====
// 경제 · 여론 · 시민사회 · 지방정부 · 연정 · 선거운동 · 정치인 · 사법 · 당내 정치 · 입법 · 언론 · 군이 서로 영향을 주고받게 잇는다.
//   흐름(read): 형편이 이어지는 동안 달마다 조금씩. 하루씩 넘겨도 같은 빠르기가 되게 날수만큼 모았다가 step을 넘으면 옮긴다
//   사건(on): 어느 기능이든 M.log(종류, …)로 기록을 남기면 그 순간 이어진 곳으로 번진다. 번진 곳이 또 기록을 남기면 거기서 다시 번진다(최대 4단계, 같은 연결은 한 번)
// 각 기능의 값은 그 기능의 api로만 바꾼다. 본편에 이미 있는 영향(BASE)은 겹쳐 주지 않고 그림에만 그린다.
/* global i18n, bills, elecRecords, cabinetMembers, president, pm, collectiveChair, govType, getBillOverallStatus, seatKeyFor */
(function () {
    'use strict';
    const P = window.HemiKit;
    if (!P)
        return;
    const { H, arr, obj, num, sum, clamp, r1, same, newId, signed } = P;
    const weights = HemiElection.spillovers;
    const NODES = [
        'econ',
        'appr',
        'party',
        'vote',
        'press',
        'civil',
        'local',
        'court',
        'army',
        'people',
        'inner',
        'pact',
        'law',
        'world',
    ], POWER = [0.5, 1, 1.7], DEEP = 4;
    const BASE = [
        ['econ', 'appr'],
        ['civil', 'appr'],
        ['civil', 'econ'],
        ['civil', 'party'],
        ['vote', 'party'],
        ['people', 'party'],
        ['appr', 'pact'],
        ['pact', 'appr'],
        ['local', 'econ'],
        ['local', 'appr'],
        ['court', 'appr'],
        ['court', 'people'],
        ['court', 'civil'],
        ['press', 'appr'],
        ['press', 'party'],
        ['local', 'civil'],
        ['law', 'pact'],
        ['law', 'vote'],
        ['civil', 'law'],
        ['inner', 'party'],
    ];
    const fresh = () => ({
        integrity: weights.restoreIntegrity(),
        integrityLog: [],
        commission: weights.commission(), ballots: [],
        watchdog: 'desk',
        uncertain: false,
        powerModel: 'auto',
        transition: weights.restoreTransition(),
        regime: { model: '', days: 0, stock: {}, states: {}, origin: {}, sent: {} },
        groups: {},
        groupTraits: {},
        politics: {},
        groupHistory: [],
        costs: [],
        on: true,
        power: 1,
        off: {},
        feed: [],
        flow: {},
        pend: {},
        past: [],
    });
    // ---- 다른 기능 읽기 ----
    const mod = (k) => P.mods[k], pol = () => (mod('politicians') && mod('politicians').D.on ? mod('politicians').api : null), pacts = () => (mod('compact') ? mod('compact').api.live() : []), civil = () => mod('civil') && mod('civil').api, camp = () => (mod('campaigning') ? mod('campaigning').api.on() : null);
    const courtD = () => mod('court') && mod('court').D, indep = () => (courtD() && courtD().judges.length ? courtD().indep : null), recOf = (id) => {
        const s = window.HemiPartyPolitics && HemiPartyPolitics.state.parties;
        return (s && s[id]) || null;
    };
    const lead = () => P.rulers().sort((a, b) => P.seatsOf(b, 'house') - P.seatsOf(a, 'house'))[0] || null, rulersKey = () => P.rulers()
        .map((q) => q.id)
        .sort()
        .join(','), pn = (id) => (P.partyById(id) || {}).name || '';
    const currentRegime = () => HemiRegime.id();
    const context = () => weights.politicalContext({ government: simState.govType, regime: currentRegime(), model: M.D?.powerModel,
        monarchy: !!window.HemiRoyal?.monarchy }, P.rulers().map(p => P.seatsOf(p, 'house') || 0), P.totalSeats('house'));
    function contextSummary() {
        const c = context();
        return HemiGameUI.jsx("p", { "data-policy-context": "" },
            i18n('policy.responsibility'),
            " \u00D7",
            c.responsibility.toFixed(2),
            ' · ',
            i18n('policy.leader'),
            " \u00D7",
            c.leader.toFixed(2),
            ' · ',
            i18n('policy.legislative'),
            " \u00D7",
            c.legislative.toFixed(2),
            window.HemiEconomy?.ready && HemiGameUI.jsx(HemiGameUI.Fragment, null,
                " \u00B7 ",
                i18n('policy.jobs'),
                " ",
                window.HemiEconomy.laborResponse.toFixed(3)));
    }
    const headName = () => {
        try {
            const o = simState.govType === 'collective'
                ? simState.collectiveChair
                : simState.govType === 'presidential' || !simState.pm.name
                    ? simState.president
                    : simState.pm;
            return (o && o.name) || '';
        }
        catch (e) {
            return '';
        }
    };
    const who = (n) => {
        const a = pol();
        return a && n ? a.byName(n) || null : null;
    }, leaderOf = (p) => (p ? who(p.leaderName) : null), exOf = (p) => (p ? pol().ex(p.id) : null);
    const minister = (re) => {
        const m = simState.cabinetMembers.find((x) => x.name && re.test(x.position || ''));
        return m ? who(m.name) : null;
    };
    const FIN = /재무|기획재정|경제|재정|finance|treasury|economy/i, INT = /내무|행정안전|행정자치|경찰|치안|interior|home/i;
    const locals = () => (mod('localgov') ? mod('localgov').api.list() : []), army = () => arr(window.HemiCoup && HemiCoup.military);
    // 전국 평가에는 여당이 맡은 지역의 인구 비중만 반영한다.
    function localApproval() {
        const rows = locals().filter((x) => x.u.head.pid && P.isGov(P.partyById(x.u.head.pid) || {}));
        const pop = sum(rows.map((x) => P.areaPop(x.a)));
        return {
            share: pop / Math.max(1, P.nationPop()),
            fav: pop ? sum(rows.map((x) => x.u.head.fav * P.areaPop(x.a))) / pop : 50,
        };
    }
    // 견디기 어려운 정도 — 실업 6% · 물가 4%를 넘은 만큼과 가라앉은 소비 심리
    const pain = (e) => e
        ? Math.max(0, num(e.unemp) - 6) * 0.5 +
            Math.max(0, num(e.infl) - 4) * 0.25 +
            Math.max(0, 40 - num(e.mood, 50)) * 0.06
        : 0;
    // ---- 다른 기능 바꾸기 — 바꾼 만큼 돌려준다. 바꿀 곳이 없으면 0 ----
    const act = {
        appr: (v) => {
            P.addAppr(v);
            return v;
        },
        mood: (v) => {
            if (!P.econ())
                return 0;
            P.addEcon('mood', v);
            return v;
        },
        prob: (v, pid) => {
            if (!P.partyById(pid))
                return 0;
            P.addProb(pid, v);
            return v;
        },
        trust: (v, pid) => {
            let n = 0;
            pacts().forEach((x) => {
                const hit = pid == null || same(x.lead, pid)
                    ? Object.keys(x.trust)
                    : Object.keys(x.trust).filter((k) => same(k, pid));
                hit.forEach((k) => {
                    x.trust[k] = r1(clamp(num(x.trust[k], 50) + v));
                    n++;
                });
            });
            return n ? v : 0;
        },
        cohesion: (v, pid) => {
            const r = recOf(pid);
            if (!r)
                return 0;
            r.cohesion = r1(clamp(num(r.cohesion, 70) + v));
            return v;
        },
        anger: (v) => {
            const l = civil() ? civil().active() : [];
            l.forEach((p) => {
                p.mood = clamp(p.mood + v);
            });
            return l.length ? v : 0;
        },
        person: (v, p, ...ks) => {
            const e = exOf(p);
            if (!e)
                return 0;
            ks.forEach((k) => {
                e[k] = r1(clamp(num(e[k], 50) + v));
            });
            return v;
        },
        heads: (v, f) => {
            const l = locals().filter((x) => !f || f(x));
            l.forEach(({ u }) => {
                u.head.fav = r1(clamp(num(u.head.fav, 50) + v));
            });
            return l.length ? v : 0;
        },
        loyal: (v) => {
            army().forEach((m) => {
                m.loyalty = clamp(num(m.loyalty, 50) + v);
            });
            return army().length ? v : 0;
        },
        indep: (v) => {
            const d = courtD();
            if (!d || !d.judges.length)
                return 0;
            d.indep = r1(clamp(d.indep + v));
            return v;
        },
    };
    // 같은 일이 한 달 안에 되풀이되면 갈수록 덜 놀란다 (emit이 정한다)
    const weighted = (v) => chain.length < 2 ? v : Math.round(v * weights.eventWeight(power(), repeats, chain.length - 2) * 100) / 100;
    let repeats = 0;
    Object.keys(act).forEach((k) => {
        const f = act[k];
        act[k] = (v, ...a) => f(weighted(v), ...a);
    });
    // 사건 하나를 언론사 이름으로 싣는다 — 한 번 번질 때 한 건만
    function print(title, tone, pid) {
        if (chain.some((n) => n.press) || (!arr(P.NW.state.outlets).length && !arr(P.NW.state.articles).length))
            return 0;
        chain[0].press = true;
        P.NW.publishNew({
            title,
            type: 'politics',
            body: L('body', { t: title }),
            effects: pid && tone ? [{ party: pid, add: tone }] : [],
        });
        return 1;
    }
    // 서로 끌어내리는 고리가 끝까지 치닫지 않게 — 50에서 멀어질수록, 더 멀어지는 쪽으로는 힘이 빠진다
    const ease = (v, at) => (v * (at - 50) > 0 ? v * Math.pow(1 - Math.min(1, Math.abs(at - 50) / 50), 1.5) : v);
    // ---- 연결 — a에서 b로. u는 바뀌는 것의 이름. 흐름은 read()가 한 달치, 사건은 run(기록)이 한 번치 ----
    const LINKS = [
        // 흐름
        {
            id: 'pain',
            a: 'econ',
            b: 'civil',
            u: 'anger',
            step: 1,
            read: () => Math.min(6, pain(P.econ()) * 1.2),
            put: act.anger,
            need: () => civil() && civil().active().length,
        },
        {
            id: 'jobs',
            a: 'econ',
            b: 'local',
            u: 'heads',
            step: 0.5,
            read: () => {
                const e = P.econ();
                return e ? clamp((num(e.growth) - 2) * 0.5, -2, 2) : 0;
            },
            put: (v) => act.heads(v),
            need: () => locals().length,
        },
        {
            id: 'purse',
            a: 'econ',
            b: 'vote',
            u: 'prob',
            step: 0.1,
            who: () => (lead() || {}).id,
            read: () => {
                const e = P.econ();
                return e ? weights.economicVote(num(e.growth, 2), num(e.infl), num(e.unemp), weights.economicState(window.HemiEconomy?.state?.nat || {})) * context().responsibility * gainOf('vote') : 0;
            },
            put: (v) => act.prob(v, (lead() || {}).id),
            need: () => camp() && lead(),
        },
        {
            id: 'heads',
            a: 'local',
            b: 'appr',
            u: 'appr',
            step: 0.1,
            read: () => {
                const { share, fav } = localApproval();
                return share * ease(clamp((fav - 50) * 0.02, -0.4, 0.4), P.appr());
            },
            put: act.appr,
        },
        {
            id: 'coat',
            a: 'appr',
            b: 'local',
            u: 'govHeads',
            step: 0.5,
            read: () => {
                return ease(clamp((P.appr() - 50) * 0.03, -1, 1), localApproval().fav);
            },
            put: (v) => act.heads(v, (x) => x.u.head.pid && P.isGov(P.partyById(x.u.head.pid) || {})),
            need: () => locals().some((x) => x.u.head.pid && P.isGov(P.partyById(x.u.head.pid) || {})),
        },
        {
            id: 'slump',
            a: 'party',
            b: 'inner',
            u: 'cohesion',
            step: 0.5,
            each: () => P.realParties().filter((p) => recOf(p.id)),
            read: (p) => {
                const b = D().past[0];
                if (!b || b.v[p.id] == null)
                    return 0;
                const d = P.probOf(p, 'house') - b.v[p.id];
                return Math.abs(d) < 2 ? 0 : clamp(d * 0.3, -3, 2);
            },
            put: (v, p) => act.cohesion(v, p.id),
        },
        {
            id: 'rift',
            a: 'inner',
            b: 'pact',
            u: 'trust',
            step: 0.5,
            read: () => {
                const x = pacts()[0], r = x && recOf(x.lead);
                return r && r.cohesion < 45 ? -(45 - r.cohesion) * 0.08 : 0;
            },
            put: (v) => act.trust(v),
            need: () => pacts().length,
        },
        {
            id: 'org',
            a: 'inner',
            b: 'vote',
            u: 'prob',
            step: 0.1,
            each: () => P.realParties().filter((p) => recOf(p.id)),
            read: (p) => clamp((num(recOf(p.id).org, 50) - 50) * 0.02, -0.8, 0.8),
            put: (v, p) => act.prob(v, p.id),
            need: () => camp(),
        },
        {
            id: 'charm',
            a: 'people',
            b: 'party',
            u: 'prob',
            step: 0.1,
            each: () => (pol() ? P.realParties().filter((p) => leaderOf(p)) : []),
            read: (p) => {
                const e = pol().see(leaderOf(p).id), d = (e.favor + e.trust) / 2 - 50;
                return Math.abs(d) < 8 ? 0 : clamp(d * 0.012, -0.4, 0.4) * Math.min(1, P.probOf(p, 'house') / 15);
            },
            put: (v, p) => act.prob(v, p.id),
        },
        {
            id: 'head',
            a: 'people',
            b: 'appr',
            u: 'appr',
            step: 0.1,
            read: () => {
                const p = who(headName());
                if (!p)
                    return 0;
                const d = pol().see(p.id).trust - 50;
                return Math.abs(d) < 8 ? 0 : ease(clamp(d * 0.015 * context().leader, -0.5, 0.5), P.appr());
            },
            put: act.appr,
        },
        {
            id: 'mirror',
            a: 'appr',
            b: 'people',
            u: 'favor',
            step: 0.5,
            read: () => {
                const p = who(headName());
                return p ? clamp((P.appr() - pol().see(p.id).favor) * 0.06, -2, 2) : 0;
            },
            put: (v) => act.person(v, who(headName()), 'favor'),
        },
        {
            id: 'judge',
            a: 'court',
            b: 'econ',
            u: 'mood',
            step: 0.2,
            read: () => (indep() != null && indep() < 40 ? -(40 - indep()) * 0.03 : 0),
            put: act.mood,
        },
        {
            id: 'unrest',
            a: 'civil',
            b: 'army',
            u: 'loyal',
            step: 1,
            read: () => {
                const t = mod('civil') ? mod('civil').D.tension : 0;
                return t > 40 ? -(t - 40) * 0.05 : 0;
            },
            put: act.loyal,
            need: () => army().length,
        },
        {
            id: 'camp',
            a: 'civil',
            b: 'party',
            u: 'prob',
            step: 0.1,
            each: () => mod('civil')
                ? P.realParties().filter((p) => mod('civil').D.orgs.some((o) => same(o.lean, p.id)))
                : [],
            read: (p) => Math.min(0.3, (sum(mod('civil')
                .D.orgs.filter((o) => same(o.lean, p.id))
                .map((o) => num(o.members))) /
                P.nationPop()) *
                6),
            put: (v, p) => act.prob(v, p.id),
        },
        {
            id: 'shaky',
            a: 'pact',
            b: 'econ',
            u: 'mood',
            step: 0.2,
            read: () => {
                const t = pacts()
                    .filter((x) => x.type !== 'bills')
                    .flatMap((x) => Object.values(x.trust));
                return t.length && Math.min(...t) < 35 ? -(35 - Math.min(...t)) * 0.04 : 0;
            },
            put: act.mood,
        },
        // 저절로 터지는 일 — 확률은 한 달치
        {
            id: 'bread',
            a: 'econ',
            b: 'civil',
            u: 'start',
            odds: () => civil() && civil().active().length < 2 ? clamp((pain(P.econ()) - 1.5) * 0.06 * gainOf('protest'), 0, 0.4) : 0,
            title: () => L('rBread'),
            run: () => {
                const o = arr(mod('civil').D.orgs).find((x) => x.kind === 'union');
                civil().start({
                    kind: o ? 'strike' : 'rally',
                    orgId: o ? o.id : '',
                    name: L('nBread'),
                    demand: L('dBread'),
                    goal: 'policy',
                    mood: 62,
                });
                return { v: 1 };
            },
        },
        {
            id: 'fed',
            a: 'appr',
            b: 'civil',
            u: 'start',
            odds: () => civil() &&
                P.rulers().length &&
                !civil()
                    .active()
                    .some((p) => p.goal === 'resign')
                ? clamp((28 - P.appr()) * 0.015 * gainOf('protest'), 0, 0.35)
                : 0,
            title: () => L('rFed', { v: r1(P.appr()) }),
            run: () => {
                civil().start({ kind: 'march', name: L('nFed'), goal: 'resign', rulers: rulersKey(), mood: 70 });
                return { v: 1 };
            },
        },
        // 정치인
        {
            id: 'caseTrust',
            a: 'people',
            b: 'pact',
            u: 'trust',
            on: 'politicians:case',
            run: (e) => {
                const p = partyOf(e.id);
                if (!p || !P.isGov(p))
                    return 0;
                const v = scale(e) * -1.2;
                return { v: act.trust(v, p.id), who: p.name };
            },
        },
        {
            id: 'caseInner',
            a: 'people',
            b: 'inner',
            u: 'cohesion',
            on: 'politicians:case',
            run: (e) => {
                const p = partyOf(e.id);
                return p ? { v: act.cohesion(-scale(e), p.id), who: p.name } : 0;
            },
        },
        {
            id: 'caseVote',
            a: 'people',
            b: 'vote',
            u: 'appeal',
            on: 'politicians:case',
            run: (e) => {
                const c = camp(), p = pol() && pol().person(e.id);
                if (!c || !p)
                    return 0;
                const k = Object.keys(c.faces).find((x) => c.faces[x].name && c.faces[x].name === p.name);
                if (!k)
                    return 0;
                const v = weighted(-scale(e) * 2);
                c.faces[k].appeal = r1(clamp(num(c.faces[k].appeal, 50) + v));
                return { v, who: p.name };
            },
        },
        {
            id: 'casePress',
            a: 'people',
            b: 'press',
            u: 'story',
            on: 'politicians:case',
            run: (e) => (e.sev >= 3 || ['trial', 'guilty'].includes(e.how) ? { v: print(e.title, 0) } : 0),
        },
        {
            id: 'caseFed',
            a: 'people',
            b: 'civil',
            u: 'start',
            on: 'politicians:case',
            run: (e) => {
                const p = pol() && pol().person(e.id);
                if (e.how !== 'guilty' ||
                    !p ||
                    p.name !== headName() ||
                    !civil() ||
                    P.appr() > 50 ||
                    civil()
                        .active()
                        .some((x) => x.goal === 'resign'))
                    return 0;
                civil().start({ kind: 'march', name: L('nFed'), goal: 'resign', rulers: rulersKey(), mood: 75 });
                return { v: 1 };
            },
        },
        {
            id: 'gone',
            a: 'people',
            b: 'appr',
            u: 'appr',
            on: 'politicians:leave',
            run: (e) => (arr(e.posts).includes('cabinet') && e.how !== 'back' ? { v: act.appr(-0.6) } : 0),
        },
        // 시민사회
        {
            id: 'clashPact',
            a: 'civil',
            b: 'pact',
            u: 'trust',
            on: 'civil:clash',
            run: (e) => (e.hard >= 0.4 ? { v: act.trust(-3 * e.hard) } : 0),
        },
        {
            id: 'clashMan',
            a: 'civil',
            b: 'people',
            u: 'trustP',
            on: 'civil:clash',
            run: (e) => {
                const p = e.hard >= 0.4 && (minister(INT) || who(headName()));
                return p ? { v: act.person(-4 * e.hard, p, 'trust', 'favor'), who: p.name } : 0;
            },
        },
        {
            id: 'clashHeads',
            a: 'civil',
            b: 'local',
            u: 'oppHeads',
            on: 'civil:clash',
            run: (e) => e.hard >= 0.4
                ? { v: act.heads(1.5, (x) => x.u.head.pid && !P.isGov(P.partyById(x.u.head.pid) || {})) }
                : 0,
        },
        {
            id: 'clashPress',
            a: 'civil',
            b: 'press',
            u: 'story',
            on: 'civil:clash',
            run: (e) => (e.hard >= 0.9 ? { v: print(e.title, 0) } : 0),
        },
        {
            id: 'streetWin',
            a: 'civil',
            b: 'party',
            u: 'prob',
            on: 'civil:end',
            run: (e) => {
                const p = mod('civil').D.protests.find((x) => same(x.id, e.pid));
                return e.how === 'won' && p && p.lean ? { v: act.prob(0.5, p.lean), who: pn(p.lean) } : 0;
            },
        },
        // 사법 · 탄핵
        {
            id: 'voidPact',
            a: 'court',
            b: 'pact',
            u: 'broken',
            on: 'review:case',
            run: (e) => {
                const c = struck(e);
                if (!c)
                    return 0;
                let n = 0;
                pacts().forEach((x) => x.items.forEach((i) => {
                    if (same(i.billId, c.ref) && i.status !== 'broken') {
                        mod('compact').api.mark(x, i, 'broken');
                        n++;
                    }
                }));
                return n ? { v: n } : 0;
            },
        },
        {
            id: 'voidVote',
            a: 'court',
            b: 'vote',
            u: 'broken',
            on: 'review:case',
            run: (e) => {
                const c = struck(e);
                if (!c || !mod('campaigning'))
                    return 0;
                const l = mod('campaigning').D.pledges.filter((p) => same(p.billId, c.ref) && p.status !== 'broken');
                l.forEach((p) => mod('campaigning').api.judge(p, 'broken'));
                return l.length ? { v: l.length } : 0;
            },
        },
        {
            id: 'voidCivil',
            a: 'court',
            b: 'civil',
            u: 'ended',
            on: 'review:case',
            run: (e) => {
                const c = struck(e);
                if (!c || !civil())
                    return 0;
                const l = civil()
                    .active()
                    .filter((p) => p.goal === 'bill' && same(p.billId, c.ref));
                l.forEach((p) => civil().end(p, 'won'));
                return l.length ? { v: l.length } : 0;
            },
        },
        {
            id: 'impEcon',
            a: 'court',
            b: 'econ',
            u: 'mood',
            on: 'impeach:motion',
            run: (e) => (e.how === 'pass' && big(e) ? { v: act.mood(-3) } : 0),
        },
        {
            id: 'impPress',
            a: 'court',
            b: 'press',
            u: 'story',
            on: 'impeach:motion',
            run: (e) => (e.how === 'pass' ? { v: print(e.title, 0) } : 0),
        },
        {
            id: 'impInner',
            a: 'court',
            b: 'inner',
            u: 'cohesion',
            on: 'impeach:verdict',
            run: (e) => {
                const c = big(e);
                return e.how === 'removed' && c ? { v: act.cohesion(-10, c.pid), who: pn(c.pid) } : 0;
            },
        },
        {
            id: 'impPact',
            a: 'court',
            b: 'pact',
            u: 'trust',
            on: 'impeach:verdict',
            run: (e) => {
                const c = big(e);
                return e.how === 'removed' && c ? { v: act.trust(-15, c.pid) } : 0;
            },
        },
        // 지방정부
        {
            id: 'townParty',
            a: 'local',
            b: 'party',
            u: 'prob',
            on: 'localgov:election',
            run: (e) => {
                const g = gains(e);
                if (!g.length)
                    return 0;
                g.forEach(([id, n]) => act.prob(clamp(n * 0.25, -1.2, 1.2), id));
                return { v: weighted(clamp(g[0][1] * 0.25, -1.2, 1.2)), who: pn(g[0][0]) };
            },
        },
        {
            id: 'townInner',
            a: 'local',
            b: 'inner',
            u: 'cohesion',
            on: 'localgov:election',
            run: (e) => {
                const w = gains(e)
                    .filter(([, n]) => n < 0)
                    .sort((a, b) => a[1] - b[1])[0];
                return w ? { v: act.cohesion(Math.max(-8, w[1] * 2), w[0]), who: pn(w[0]) } : 0;
            },
        },
        {
            id: 'townPact',
            a: 'local',
            b: 'pact',
            u: 'trust',
            on: 'localgov:election',
            run: (e) => {
                const l = lead(), g = l && gains(e).find(([id]) => same(id, l.id));
                return g && g[1] < 0 ? { v: act.trust(Math.max(-6, g[1] * 1.5)) } : 0;
            },
        },
        {
            id: 'townDebt',
            a: 'local',
            b: 'appr',
            u: 'appr',
            on: 'localgov:budget',
            run: (e) => (e.how === 'debt' ? { v: act.appr(-0.6) } : 0),
        },
        {
            id: 'seize',
            a: 'local',
            b: 'pact',
            u: 'trust',
            on: 'localgov:central',
            run: (e) => (['suspend', 'dissolve'].includes(e.how) ? { v: act.trust(-4) } : 0),
        },
        {
            id: 'seizeCourt',
            a: 'local',
            b: 'court',
            u: 'indep',
            on: 'localgov:central',
            run: (e) => (e.how === 'suspend' ? { v: act.indep(-2) } : 0),
        },
        // 연정
        {
            id: 'wordMan',
            a: 'pact',
            b: 'people',
            u: 'trustP',
            on: 'compact:promise',
            run: (e) => {
                const x = pactOf(e), p = x && leaderOf(P.partyById(x.lead));
                return p && e.how ? { v: act.person(e.how === 'kept' ? 2 : -4, p, 'trust'), who: p.name } : 0;
            },
        },
        {
            id: 'wordParty',
            a: 'pact',
            b: 'party',
            u: 'prob',
            on: 'compact:promise',
            run: (e) => {
                const x = pactOf(e);
                return x && e.how === 'broken' ? { v: act.prob(-0.4, x.lead), who: pn(x.lead) } : 0;
            },
        },
        {
            id: 'fallEcon',
            a: 'pact',
            b: 'econ',
            u: 'mood',
            on: 'compact:end',
            run: (e) => (e.how === 'collapsed' ? { v: act.mood(-3) } : 0),
        },
        {
            id: 'fallInner',
            a: 'pact',
            b: 'inner',
            u: 'cohesion',
            on: 'compact:end',
            run: (e) => {
                const x = pactOf(e);
                return x && e.how === 'collapsed' ? { v: act.cohesion(-5, x.lead), who: pn(x.lead) } : 0;
            },
        },
        {
            id: 'fallPress',
            a: 'pact',
            b: 'press',
            u: 'story',
            on: 'compact:end',
            run: (e) => (e.how === 'collapsed' ? { v: print(e.title, 0) } : 0),
        },
        // 선거운동
        {
            id: 'slip',
            a: 'vote',
            b: 'people',
            u: 'favor',
            on: 'campaigning:event',
            run: (e) => {
                const c = camp(), f = c && c.faces[e.party], p = f && who(f.name || (P.partyById(e.party) || {}).leaderName);
                if (!p)
                    return 0;
                if (e.how === 'scandal')
                    pol().newCase(p.id, { title: L('nCase'), sev: 2 });
                return { v: act.person(-3, p, 'favor'), who: p.name };
            },
        },
        {
            id: 'vowMan',
            a: 'vote',
            b: 'people',
            u: 'trustP',
            on: 'campaigning:pledge',
            run: (e) => {
                const p = leaderOf(P.partyById(e.party));
                return p ? { v: act.person(e.how === 'kept' ? 3 : -5, p, 'trust'), who: p.name } : 0;
            },
        },
        {
            id: 'vowCivil',
            a: 'vote',
            b: 'civil',
            u: 'anger',
            on: 'campaigning:pledge',
            run: (e) => (P.isGov(P.partyById(e.party) || {}) ? { v: act.anger(e.how === 'kept' ? -6 : 8) } : 0),
        },
        {
            id: 'vowPact',
            a: 'vote',
            b: 'pact',
            u: 'trust',
            on: 'campaigning:pledge',
            run: (e) => e.how === 'broken' && pacts().some((x) => same(x.lead, e.party))
                ? { v: act.trust(-3, e.party) }
                : 0,
        },
        // 입법 · 총선 · 경제 · 정변 · 기사 — scan()이 알린다
        {
            id: 'lost',
            a: 'law',
            b: 'inner',
            u: 'cohesion',
            on: 'law:failed',
            run: () => {
                const l = lead();
                return l && P.shareOf(l) > 50 ? { v: act.cohesion(-3 * context().legislative, l.id), who: l.name } : 0;
            },
        },
        { id: 'veto', a: 'law', b: 'pact', u: 'trust', on: 'law:vetoed', run: () => ({ v: act.trust(-2 * context().legislative) }) },
        {
            id: 'pollInner',
            a: 'vote',
            b: 'inner',
            u: 'cohesion',
            on: 'vote:result',
            run: (e) => {
                e.diff.forEach(([id, d]) => act.cohesion(clamp(d * 40, -10, 6), id));
                const w = e.diff.filter(([id]) => recOf(id)).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
                return w ? { v: weighted(clamp(w[1] * 40, -10, 6)), who: pn(w[0]) } : 0;
            },
        },
        {
            id: 'pollMan',
            a: 'vote',
            b: 'people',
            u: 'favor',
            on: 'vote:result',
            run: (e) => {
                if (!pol())
                    return 0;
                let top = null;
                e.diff.forEach(([id, d]) => {
                    const p = leaderOf(P.partyById(id));
                    if (!p)
                        return;
                    const v = act.person(clamp(d * 30, -8, 8), p, 'favor', 'fame');
                    if (!top || Math.abs(v) > Math.abs(top.v))
                        top = { v, who: p.name };
                });
                return top || 0;
            },
        },
        {
            id: 'pollPact',
            a: 'vote',
            b: 'pact',
            u: 'trust',
            on: 'vote:result',
            run: (e) => {
                const l = lead(), d = l && e.diff.find(([id]) => same(id, l.id));
                return d && d[1] < -0.03 ? { v: act.trust(-6, l.id) } : 0;
            },
        },
        {
            id: 'shockCivil',
            a: 'econ',
            b: 'civil',
            u: 'anger',
            on: 'econ:crisis',
            run: () => ({ v: act.anger(6) }),
        },
        {
            id: 'shockMan',
            a: 'econ',
            b: 'people',
            u: 'trustP',
            on: 'econ:crisis',
            run: () => {
                const p = minister(FIN);
                return p ? { v: act.person(-5, p, 'trust', 'favor'), who: p.name } : 0;
            },
        },
        {
            id: 'shockPact',
            a: 'econ',
            b: 'pact',
            u: 'trust',
            on: 'econ:crisis',
            run: () => ({ v: act.trust(-2) }),
        },
        // 외교 · 무역 — 나라 밖의 일이 안으로. 크기는 사건이 정하고(international의 impact), 여기서는 닿는 곳만 정한다
        { id: 'worldAppr', a: 'world', b: 'appr', u: 'appr', on: 'foreign:event', run: (e) => (e.approval ? { v: act.appr(r1(e.approval)) } : 0) },
        { id: 'worldArmy', a: 'world', b: 'army', u: 'loyal', on: 'foreign:event', run: (e) => (e.army ? { v: act.loyal(e.army) } : 0) },
        { id: 'worldCivil', a: 'world', b: 'civil', u: 'anger', on: 'foreign:event', run: (e) => (e.civic ? { v: act.anger(-1.5 * e.civic) } : 0) },
        { id: 'worldEcon', a: 'world', b: 'econ', u: 'mood', on: 'foreign:event', run: (e) => (e.business ? { v: act.mood(0.5 * e.business) } : 0) },
        { id: 'worldPress', a: 'world', b: 'press', u: 'story', on: 'foreign:event', run: (e) => (e.major ? { v: print(e.title, 0) } : 0) },
        { id: 'coupEcon', a: 'army', b: 'econ', u: 'mood', on: 'army:coup', run: (e) => ({ v: act.mood(e.failed ? -4 : -8) }) },
        {
            id: 'coupCourt',
            a: 'army',
            b: 'court',
            u: 'indep',
            on: 'army:coup',
            // 실패한 쿠데타 뒤에는 제도가 유의하게 나빠지지 않는다 (docs/evidence/regimes/junta.md)
            run: (e) => (e.failed ? 0 : { v: act.indep(-12) }),
        },
        { id: 'coupCivil', a: 'army', b: 'civil', u: 'anger', on: 'army:coup', run: (e) => ({ v: act.anger(e.failed ? 8 : 15) }) },
        { id: 'coupWorld', a: 'army', b: 'world', u: 'trustA', on: 'army:coup', run: (e) => {
                // 정변 직전의 민주성은 한 번만 쓴다 — 역쿠데타에는 다시 반응하지 않는다
                const j = window.HemiCoup?.junta, before = j?.democracy;
                if (e.failed || !j)
                    return 0;
                delete j.democracy;
                return { v: window.HemiForeign?.coup(before) || 0 };
            } },
        {
            id: 'named',
            a: 'press',
            b: 'people',
            u: 'fame',
            on: 'press:article',
            run: (e) => {
                if (!pol())
                    return 0;
                const text = `${e.art.title} ${e.art.subtitle || ''}`, hit = P.people()
                    .filter((p) => (p.name || '').length > 1 && text.includes(p.name))
                    .slice(0, 5);
                hit.forEach((p) => act.person(3, p, 'fame'));
                return hit.length ? { v: weighted(3), who: hit.map((p) => p.name).join(' · ') } : 0;
            },
        },
    ];
    // 순위에 적은 관계에 지금 외교 상태를 덧씌운 목록 (js/features/foreign.js)
    const countryRows = () => window.HemiForeign?.rows() || window.HemiHistory?.ranking?.rows;
    function syncRelations() {
        const sources = weights.externalSources(countryRows());
        for (const [id, names] of Object.entries(sources)) {
            if (!names.length && D().groups[id] !== true)
                delete D().politics[id];
        }
    }
    // ---- 체제 벡터장 — 계수는 frontend/src/core/regimes/, 계산은 core/regime-field.ts ----
    const field = HemiElection.regimeField;
    const profile = () => HemiElection.regimeProfiles.profileOf(context().model);
    const strength = () => power() * field.settled(num(D().regime.days) / 365);
    // 경제를 뺀 나머지 상태. 예측은 한 번에 수백 턴을 계산하므로 같은 실행 안에서는 다시 읽지 않는다
    let political = null;
    function politicalState() {
        if (political)
            return political;
        const g = weights.governance(governanceInput()), press = window.HemiMedia?.state?.press, seats = P.realParties().map((p) => num(P.seatsOf(p, 'house'))), total = sum(seats), world = window.HemiForeign?.war() ? window.HemiForeign.world : null, relations = world ? Object.keys(world.countries).filter((k) => k !== world.home).map((k) => HemiElection.international.status(world, world.home, k)) : [];
        political = {
            approval: P.appr(),
            freedom: press?.freedom,
            censorship: press?.censor?.on ? 1 : 0,
            courts: indep() ?? undefined,
            army: army().length ? sum(army().map((o) => num(o.loyalty, 50))) / army().length : undefined,
            cohesion: lead() ? recOf(lead().id)?.cohesion : undefined,
            local: localApproval().fav,
            tension: mod('civil')?.D?.tension,
            plural: total ? 1 - sum(seats.map((n) => (n / total) ** 2)) : undefined,
            union: (100 * sum(arr(mod('civil')?.D?.orgs).filter((o) => o.kind === 'union').map((o) => num(o.members)))) / Math.max(1, P.nationPop()),
            martial: P.martial() ? 1 : 0,
            war: relations.includes('war') ? 1 : 0,
            sanctions: world ? window.HemiForeign.war().sanctions(world.home).length : 0,
            tenure: num(D().regime.days) / 365,
            corruption: sum(weights.agencies.map((id) => num(D().integrity[id].level))) / weights.agencies.length,
            information: g.information, administration: g.administration, legitimacy: g.legitimacy,
            ...Object.fromEntries(g.groups.filter((a) => a.active).flatMap((a) => [['group.' + a.id, a.stance], ['weight.' + a.id, a.influence]])),
            ...Object.fromEntries(Object.entries(D().regime.states).map(([k, v]) => ['state.' + k, v])),
            ...Object.fromEntries(Object.entries(D().regime.origin).map(([k, v]) => ['origin.' + k, v])),
            // 그 체제의 화면에만 있는 값 — window.HemiRegimeInputs[체제]
            ...Object.fromEntries(Object.entries(window.HemiRegimeInputs?.[profile()?.id]?.() || {}).map(([k, v]) => ['own.' + k, v])),
        };
        queueMicrotask(() => { political = null; });
        return political;
    }
    function fieldState(economy) {
        const E = window.HemiEconomy, s = economy || (E?.ready ? E.state : null), n = s?.nat;
        const mix = s && E.structure(s);
        return field.normalize({
            ...politicalState(),
            ...(n ? {
                growth: n.growth, inflation: n.infl, unemployment: n.unemp, mood: n.mood, debt: n.debt, confidence: n.conf,
                market: num(s.sys, 0.5), agri: mix.agri, manuf: mix.manuf, ...E.spendingGap(s),
            } : {}),
        });
    }
    function regimeEffects(economy) {
        if (!M.D || !awake() || D().off.regime)
            return null;
        const p = profile();
        return p?.terms.length ? field.evaluate(p, fieldState(economy), strength()) : null;
    }
    const gainOf = (k) => regimeEffects()?.gain[k] ?? 1;
    // 체제가 밀어내는 힘은 쌓였다가 체제가 사라지면 같은 빠르기로 풀린다. 실제로 옮긴 만큼(sent)만 되돌린다
    const DRIFT = {
        approval: [0.1, act.appr],
        freedom: [1, (v) => window.HemiMedia?.driftFreedom(v) || 0],
        army: [0.5, act.loyal],
        cohesion: [0.5, (v) => (lead() ? act.cohesion(v, lead().id) : 0)],
        courts: [0.5, act.indep],
        local: [0.5, (v) => act.heads(v, (x) => x.u.head.pid && P.isGov(P.partyById(x.u.head.pid) || {}))],
    };
    let before = null;
    const rememberOrigin = () => { if (M.D && awake())
        before = fieldState(); };
    function regimeDays(days) {
        const s = D().regime, p = D().off.regime ? undefined : profile();
        const model = p?.terms.length ? p.id : '';
        if (s.model !== model) {
            // 체제가 선 순간의 상태. 사건이 값을 바꾸기 전에 rememberOrigin()을 불러 두었으면 그때의 값
            Object.assign(s, { model, days: 0, states: {}, origin: model ? before || fieldState() : {} });
            before = null;
            political = null;
        }
        if (!days || (!model && !Object.keys(s.stock).length && !Object.keys(s.sent).length))
            return;
        political = null;
        Object.assign(s, field.advanceField(model ? p : undefined, model ? fieldState() : {}, s, days / 30.4, strength()));
        if (model)
            s.days += days;
        for (const k of field.standingTargets) {
            const [step, put] = DRIFT[k], was = num(s.sent[k]);
            const n = r1(Math.round((num(s.stock[k]) - was) / step) * step);
            if (n)
                s.sent[k] = r1(was + num(put(n)));
            if (!s.sent[k])
                delete s.sent[k];
        }
        political = null;
    }
    const fl = (k) => (k.startsWith('group.') ? groupLabel(k.slice(6)) : k.startsWith('weight.') ? groupLabel(k.slice(7)) + ' ' + groupLabel('influence') : k.startsWith('origin.') ? i18n('sim.field.origin', { name: fl(k.slice(7)) }) : i18n('sim.field.' + k));
    function regimePanel() {
        const p = profile(), e = regimeEffects();
        if (!p?.terms.length)
            return '';
        const x = e && fieldState();
        const value = (to) => {
            const [kind, id] = to.split('.');
            if (kind === 'gain')
                return '×' + e.gain[id].toFixed(2);
            if (kind === 'group')
                return signed(r1(e.group[id]));
            if (kind === 'state')
                return signed(Math.round(100 * num(D().regime.states[id])));
            if (to in e.level)
                return signed(r1(e.level[to])) + (['growth', 'inflation', 'unemployment'].includes(to) ? '%p' : '');
            return signed(Math.round(e.rate[to] * 100) / 100) + i18n('sim.field.monthly');
        };
        return HemiGameUI.jsx("details", { className: "nw-card", id: "regimeField" },
            HemiGameUI.jsx("summary", null,
                i18n('sim.field.title'),
                " \u00B7 ",
                i18n('sim.model.' + p.id)),
            H.dim(i18n('sim.field.hint')),
            HemiGameUI.jsx("label", { className: "lk-row lk-ck" },
                HemiGameUI.jsx("input", { type: "checkbox", "data-set": "u/tick", "data-link": "regime", defaultChecked: !D().off.regime }),
                HemiGameUI.jsx("span", null, i18n('sim.field.on'))),
            e && field.explain(p, x).map((row) => HemiGameUI.jsx("div", { className: "lk-row", key: row.to, "data-field": row.to },
                HemiGameUI.jsx("b", null,
                    fl(row.to),
                    " ",
                    value(row.to)),
                depth('politics') !== 'auto' && HemiGameUI.jsx("div", { className: "nw-dim" }, row.parts.map((t, i) => HemiGameUI.jsx("span", { key: i, style: { display: 'inline-block', marginRight: 12 } },
                    t.on.length ? t.on.map((f) => fl(f.replace(/[+-]$/, '')) + (f.endsWith('+') ? '↑' : f.endsWith('-') ? '↓' : '')).join(' × ') : i18n('sim.field.constant'),
                    ' ',
                    signed(t.value, 2),
                    t.basis === 'design' ? ' *' : ''))))),
            e && depth('politics') !== 'auto' && H.dim(i18n('sim.field.design')));
    }
    function governance() {
        if (!M.D || !awake())
            return null;
        funding();
        return weights.governance({ ...governanceInput(), regimeShift: regimeEffects()?.group });
    }
    // Read the citizen score without applying agency funding or changing simulation state.
    function citizenScore() {
        if (!M.D || !awake())
            return null;
        const snapshot = weights.governance({ ...governanceInput(), regimeShift: regimeEffects()?.group });
        return snapshot.groups.find(group => group.id === 'citizens' && group.active)?.satisfaction;
    }
    function governanceInput() {
        const officers = army(), party = lead(), press = window.HemiMedia?.state?.press;
        const regime = currentRegime();
        const economy = window.HemiEconomy?.state?.nat;
        const x = {
            monarchy: !!window.HemiRoyal?.monarchy,
            growth: economy?.growth,
            foodIndex: window.HemiEconomy?.ready && Object.values(window.HemiEconomy.state.dist)
                .some(d => d.gdp > 0 && d.ind?.[0] > 0) ? economy?.foodIndex : undefined,
            inflation: economy?.infl,
            unemployment: economy?.unemp,
            countries: countryRows(),
            active: D().groups,
            traits: D().groupTraits,
            leaders: D().transition.leaders,
            politics: D().politics,
            regime,
            government: simState.govType,
            model: D().powerModel,
            costs: D().costs,
            integrity: D().integrity,
            electionPenalty: responsePenalty(),
            legislature: P.totalSeats('house') ? sum(P.rulers().map(p => P.shareOf(p, 'house'))) : undefined,
            martial: P.martial(),
            approval: P.appr(),
            military: officers.length ? sum(officers.map((o) => num(o.loyalty, 50))) / officers.length : undefined,
            cohesion: party ? recOf(party.id)?.cohesion : undefined,
            local: localApproval().fav,
            tension: mod('civil')?.D?.tension,
            freedom: press?.freedom,
            censorship: press?.censor?.on,
            independence: indep() ?? undefined,
            uncertain: D().uncertain === true,
        };
        // 집단끼리의 관계 (js/features/network.js). 관계망이 없거나 아직 흐르지 않았으면 기존 고정 연계를 쓴다
        x.network = P.mods.network?.api?.effects(x);
        return x;
    }
    const groupLabel = key => i18n('sim.groups.' + key);
    let ordered = false;
    function recordPolitics(id, kind) {
        const history = D().groupHistory;
        history.unshift({ id, kind, key: P.nowKey() });
        history.length = Math.min(history.length, 40);
        // 협상이 깨진 집단의 내부 정리는 지도자가 명령한 숙청과 다르게 기억된다
        P.mods.network?.api?.note(kind === 'purge' && !ordered ? 'shakeup' : kind, id);
    }
    function applyPolitics(a, next) {
        const prev = a.politics;
        D().politics[a.id] = next;
        if ((prev.hard >= 50) !== (next.hard >= 50)) {
            recordPolitics(a.id, next.hard >= 50 ? 'hardWin' : 'moderateWin');
        }
        if (next.waiting && !prev.waiting)
            recordPolitics(a.id, 'demand');
        if (next.counter && !prev.counter)
            recordPolitics(a.id, 'counter');
        if (!next.waiting && prev.waiting && !next.result)
            recordPolitics(a.id, 'withdrawn');
        if (!next.result || prev.result)
            return;
        recordPolitics(a.id, next.result);
        const state = mod('civil')?.D;
        if (next.result === 'strike') {
            const union = arr(state?.orgs).find(o => o.kind === 'union');
            const name = groupLabel(a.id) + ' · ' + groupLabel('strike');
            // 이미 이어지고 있는 같은 집단의 파업이 있으면 하나 더 쌓지 않고 그 파업이 거세진다
            const going = arr(state?.protests).find(p => p.status === 'active' && p.kind === 'strike' && p.name === name);
            if (going)
                going.mood = clamp(Math.max(num(going.mood), 70));
            else
                civil()?.start({
                    kind: 'strike', orgId: a.id === 'labor' && union ? union.id : '',
                    name,
                    demand: groupLabel(a.id + 'Demand'), goal: 'policy', mood: 70,
                });
            act.mood(-2);
        }
        else if (next.result === 'revolt') {
            const s = D().transition;
            s.stress = clamp(s.stress + 20);
            act.loyal(-5);
            if (state)
                state.tension = clamp(num(state.tension) + 12);
            act.anger(8);
        }
        else if (next.result === 'purge') {
            rotate(a, 'removed');
            intervention('purge');
            if (lead())
                act.cohesion(-4, lead().id);
        }
    }
    // 권력 관계망의 숙청 명령. 내부 숙청과 같은 대가를 치른다
    const canPurge = (id) => { const a = governance()?.groups.find(x => x.id === id && x.active); return !!a && !a.politics.result; };
    function purge(id) {
        if (M.blocked('d/politics') || !canPurge(id))
            return false;
        const a = governance().groups.find(x => x.id === id);
        ordered = true;
        try {
            applyPolitics(a, { ...a.politics, hard: clamp(a.politics.hard - 40, 5, 95), waiting: 0, counter: false, result: 'purge', remaining: 90 });
        }
        finally {
            ordered = false;
        }
        return true;
    }
    const tr = k => i18n('sim.transition.' + k);
    const leaderTitle = (a, l) => l.name || groupLabel(a.id) + ' ' + tr('generation') + ' ' + l.generation;
    function chronicle(kind, actor = '', key = P.nowKey()) {
        const h = D().transition.history;
        h.unshift({ kind, actor, key });
        if (h.length > 40)
            h.length = 40;
    }
    function rotate(a, kind) {
        const s = D().transition;
        weights.replaceLeader(s, a);
        if (s.nominee === a.id)
            s.nominee = '';
        chronicle(kind, leaderTitle(a, s.leaders[a.id]));
    }
    // 개인 독재로 들어가고 나온다. 통치 기반의 목록에서 고른 다른 모델은 건드리지 않는다
    function personalRule(on) {
        if (!M.D)
            return false;
        if (on) {
            if (!awake())
                return false;
            D().powerModel = 'personal';
            return true;
        }
        if (D().powerModel !== 'personal')
            return false;
        D().powerModel = 'auto';
        return true;
    }
    function coupOutcome(success) {
        if (!awake())
            return;
        const s = D().transition;
        if (success) {
            Object.assign(s, { phase: 'stable', days: 0, stress: 0, nominee: '', cooldown: 180 });
            if (window.HemiCoup?.junta)
                D().powerModel = 'auto';
        }
        else {
            s.stress = clamp(s.stress + 35);
            if (s.phase !== 'war' && (s.stress >= 60 || governance().control < 35)) {
                Object.assign(s, { phase: 'war', days: 90, balance: 50, cooldown: 0 });
                chronicle('war');
            }
        }
        chronicle(success ? 'coupWon' : 'foiled', headName());
    }
    function executive(name) {
        const party = window.HemiRevolution?.partyState;
        const office = party || simState.govType === 'presidential' || !simState.pm.name ? simState.president : simState.pm;
        const target = !party && simState.govType === 'collective' ? simState.collectiveChair : office;
        Object.assign(target, { name, partyId: party?.partyId ?? lead()?.id ?? null, photo: '', linkedSeat: null });
        if (party?.mode === 'theocracy') {
            target.partyId = null;
            return;
        }
        const p = party && P.partyById(party.partyId);
        if (p) {
            p.leaderName = name;
            p.leaderPhoto = '';
        }
    }
    function transitionEvent(g, kind, id, key) {
        const s = D().transition, a = g.groups.find(x => x.id === id);
        let name = a ? leaderTitle(a, weights.leaderFor(s, a)) : '';
        if (kind === 'attrition') {
            act.appr(-2);
            act.mood(-3);
            act.loyal(-1);
            if (P.econ())
                P.addEcon('debt', 0.3);
        }
        if (kind === 'transfer' || kind === 'takeover') {
            const takeover = kind === 'takeover';
            if (takeover) {
                window.HemiRoyal?.dissolve();
                window.HemiRevolution?.dissolve();
                D().powerModel = 'auto';
                window.HemiCoup.installSuccessor(name, true);
            }
            else if (window.HemiCoup?.junta)
                window.HemiCoup.installSuccessor(name, false);
            else if (id === 'religion' && window.HemiRevolution?.establishTheocracy(name, lead()?.id))
                D().powerModel = 'auto';
            else if (window.HemiRoyal?.monarchy?.kind === 'absolute') {
                if (!window.HemiRoyal.transfer()) {
                    chronicle('noHeir', '', key);
                    s.cooldown = 0;
                    return;
                }
                name = simState.president.name;
            }
            else
                executive(name);
            weights.replaceLeader(s, a);
            act.appr(takeover ? -8 : 2);
            window.renderCabinetDisplay?.();
        }
        if (kind === 'collapse') {
            name = headName();
            window.HemiCoup?.endJunta('revolution');
            window.HemiCoup?.restoreBanned();
            window.HemiRoyal?.dissolve();
            window.HemiRevolution?.dissolve();
            HemiElection.regime.clearOffices(...[simState.president, simState.pm, simState.collectiveChair].filter(Boolean));
            HemiElection.regime.setGovernment(simState.parties, simState.coalitions, null);
            D().powerModel = 'auto';
            act.mood(-8);
            window.renderCabinetDisplay?.();
        }
        if (kind === 'war') {
            act.anger(12);
            act.mood(-6);
        }
        if (kind === 'survived' || kind === 'foiled') {
            act.loyal(5);
            act.appr(3);
        }
        chronicle(kind, name, key);
    }
    function transitionPanel(g) {
        const s = D().transition, candidates = weights.contenders(s, g);
        const l = tr;
        return HemiGameUI.jsx("details", { className: "nw-card", id: "successionPanel" },
            HemiGameUI.jsx("summary", null,
                l('title'),
                " \u00B7 ",
                l(s.phase),
                " \u00B7 ",
                l('stress'),
                " ",
                s.stress,
                "/100"),
            HemiGameUI.jsx("p", null,
                l('head'),
                " \u00B7 ",
                headName() || l('vacant')),
            g.maintenance.anchor && H.dim(l(g.model) + ' · ' + l('deficit') + ' ' + r1(g.maintenance.deficit)),
            s.days > 0 && HemiGameUI.jsx("p", null,
                l(s.phase),
                " \u00B7 ",
                s.days,
                groupLabel('days')),
            s.phase === 'war' && HemiGameUI.jsx("p", null,
                l('balance'),
                " ",
                s.balance,
                "/100"),
            s.phase !== 'vacant' && s.cooldown > 0 && H.dim(l('cooldown') + ' ' + s.cooldown + groupLabel('days')),
            depth('politics') !== 'auto' && candidates.length > 0 && HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.dim(l('rules')),
                candidates.map(x => {
                    const a = g.groups.find(y => y.id === x.id);
                    return HemiGameUI.jsx("p", { key: x.id },
                        leaderTitle(a, weights.leaderFor(s, a)),
                        " \u00B7 ",
                        x.score,
                        " ",
                        s.nominee === x.id ? ' ★' : '');
                }),
                !s.cooldown && ['stable', 'contest'].includes(s.phase) && H.sel('d/transition/nominee', s.nominee, [['', l('free')], ...candidates.map(x => [x.id, groupLabel(x.id)])], l('nominate')),
                !s.cooldown && s.phase === 'stable' && H.btn('succession', l('begin'), 'nw-primary', 'start')),
            g.groups.some(a => a.active && groupDepth(a) === 'full') && H.dim(l('rotation')),
            g.groups.filter(a => a.active && groupDepth(a) === 'full').map(a => {
                const x = weights.leaderFor(s, a);
                return HemiGameUI.jsx("details", { key: a.id },
                    HemiGameUI.jsx("summary", null,
                        groupLabel(a.id),
                        " \u00B7 ",
                        x.name || l('generation') + ' ' + x.generation,
                        " \u00B7 ",
                        Math.floor(x.ageDays / 365),
                        l('age')),
                    HemiGameUI.jsx("p", null,
                        l('term'),
                        " ",
                        x.term,
                        l('elapsed'),
                        " \u00B7 ",
                        l('bias'),
                        " ",
                        x.bias),
                    H.txt('d/transition/leaders/' + a.id + '/name', x.name, l('name')),
                    H.btn('replaceChief', l('rotate'), '', a.id));
            }),
            s.history.map((e, i) => HemiGameUI.jsx("p", { key: i },
                P.dateText(e.key),
                " \u00B7 ",
                l(e.kind),
                " ",
                e.actor)));
    }
    const depth = field => HemiPlay.depth(field);
    const domain = a => a.category === 'external' ? 'diplomacy'
        : ['army', 'militia'].includes(a.id) ? 'military'
            : ['bureau', 'court', 'local', 'police', 'intel'].includes(a.id) ? 'administration' : 'politics';
    const groupDepth = a => depth(domain(a));
    function delegatedAdministration() {
        if (depth('administration') !== 'auto' || M.blocked('d/integrity'))
            return;
        const s = D().integrity;
        for (const id of weights.agencies) {
            const a = s[id];
            if (a.pending)
                continue;
            if (a.finding === 'breach' && weights.remedyOffice(s, id)) {
                if (id === 'election')
                    confidenceEvent('fixed');
                ledger(id, 'fixed');
            }
            else if (!a.checked && a.level >= 50 && a.finding !== 'blocked')
                weights.auditOffice(s, id);
        }
    }
    function politicsPanel(g) {
        const l = groupLabel;
        const pending = g.groups.filter(a => a.active && groupDepth(a) !== 'auto' && a.politics.waiting);
        return HemiGameUI.jsx(HemiGameUI.Fragment, null,
            pending.length > 0 && HemiGameUI.jsx("section", { className: "nw-card" },
                HemiGameUI.jsx("h4", null,
                    l('demand'),
                    " \u00B7 ",
                    pending.length),
                H.dim(l('terms')),
                pending.map(a => {
                    const s = a.politics;
                    return HemiGameUI.jsx("div", { key: a.id, style: { marginBlock: '12px' } },
                        HemiGameUI.jsx("b", null,
                            l(a.id),
                            " \u00B7 ",
                            s.counter ? l('counter') : l('demand'),
                            " \u00B7 ",
                            s.waiting,
                            l('days')),
                        HemiGameUI.jsx("p", null, l(a.id + 'Demand')),
                        H.dim(l(s.hard >= 50 ? 'hard' : 'moderate') + ' · ' + l('risk') + ' ' + l(s.hard >= 50 ? weights.consequence(a.id) : 'walkout')),
                        H.btn('bargain', l('accept'), 'nw-primary', a.id + ':accept'),
                        groupDepth(a) === 'full' && !s.counter && H.btn('bargain', l('offer'), '', a.id + ':offer'),
                        H.btn('bargain', l('reject'), '', a.id + ':reject'));
                })),
            !!D().groupHistory.length && HemiGameUI.jsx("details", { className: "nw-card" },
                HemiGameUI.jsx("summary", null,
                    l('history'),
                    " \u00B7 ",
                    l(D().groupHistory[0].id),
                    " \u00B7 ",
                    l(D().groupHistory[0].kind)),
                D().groupHistory.map((e, i) => HemiGameUI.jsx("p", { key: i },
                    P.dateText(e.key),
                    " \u00B7 ",
                    l(e.id),
                    " \u00B7 ",
                    l(e.kind)))));
    }
    function groupReport(g) {
        const label = (key) => i18n('sim.groups.' + key);
        const metrics = ['satisfaction', 'loyalty', 'influence', 'organization', 'autonomy', 'legitimacy'];
        return (HemiGameUI.jsx("details", { className: "nw-card" },
            HemiGameUI.jsx("summary", { style: { cursor: 'pointer' } },
                label('heading'),
                " \u00B7 ",
                label('impact'),
                " ",
                g.groupImpact > 0 ? '+' : '',
                g.groupImpact),
            H.dim(label('hint')),
            ['base', 'conditional', 'external'].map(category => (HemiGameUI.jsx("section", { key: category },
                HemiGameUI.jsx("h4", null, label(category)),
                category === 'external' && H.dim(label('autoHint')),
                category === 'conditional' && H.dim(label('enable')),
                g.groups.filter(a => a.category === category && (a.active || groupDepth(a) === 'full')).map(a => groupDepth(a) !== 'full' ?
                    HemiGameUI.jsx("p", { key: a.id },
                        label(a.id),
                        " \u00B7 ",
                        label(a.position),
                        " \u00B7 ",
                        label('loyalty'),
                        " ",
                        Math.round(a.loyalty),
                        groupDepth(a) === 'guided' && ' · ' + label('influence') + ' ' + Math.round(a.influence)) : (HemiGameUI.jsx("div", { key: a.id, style: { padding: '6px 0', borderTop: '1px solid currentColor' } },
                    a.fixed ? HemiGameUI.jsx("b", null, label(a.id)) : H.check('d/groups/' + a.id, D().groups[a.id] === true, label(a.id) + (category === 'external' ? ' · ' + label('pin') : '')),
                    a.sources.length > 0 && HemiGameUI.jsx("div", { className: "nw-dim" },
                        label('auto'),
                        " \u00B7 ",
                        a.sources.join(', ')),
                    a.active && HemiGameUI.jsx("details", null,
                        HemiGameUI.jsx("summary", { style: { cursor: 'pointer' } },
                            label(a.position),
                            " \u00B7 ",
                            label('satisfaction'),
                            " ",
                            a.satisfaction,
                            " \u00B7 ",
                            label(a.id + 'Goal')),
                        HemiGameUI.jsx("p", null,
                            label('moderate'),
                            " ",
                            100 - Math.floor(a.politics.hard),
                            "% \u00B7 ",
                            label('hard'),
                            " ",
                            Math.floor(a.politics.hard),
                            "%"),
                        a.politics.result && HemiGameUI.jsx("p", null,
                            label(a.politics.result),
                            " \u00B7 ",
                            a.politics.remaining,
                            label('days'),
                            " \u00B7 ",
                            label(a.politics.result + 'Effect')),
                        H.stat(metrics.map(k => [label(k), Math.round(a[k])])),
                        a.allies.length > 0 && HemiGameUI.jsx("p", null,
                            integrityLabel('allies'),
                            " \u00B7 ",
                            a.allies.map(label).join(', ')),
                        a.rivals.length > 0 && HemiGameUI.jsx("p", null,
                            integrityLabel('rivals'),
                            " \u00B7 ",
                            a.rivals.map(label).join(', ')),
                        g.groups.some(b => b.id === a.link && b.active) && H.dim(label('partner') + ' · ' + label(a.link)))))))))));
    }
    function intervention(kind, key = P.nowKey(), holder) {
        if (!awake())
            return;
        confidenceEvent(kind);
        P.mods.network?.api?.note(kind);
        if (kind === 'patronage')
            corruption('cabinet', 12);
        if (kind === 'purge')
            corruption('intel', 8);
        if (kind === 'crackdown')
            corruption('police', 6);
        if (kind === 'fraud' || kind === 'exposed')
            corruption('election', 15);
        review();
        const entry = { kind, key, age: 0, holder };
        D().costs = weights.ageCosts([entry, ...D().costs], 0);
    }
    function appointments() {
        if (typeof cabinetPostList !== 'function')
            return [];
        return cabinetPostList().filter(x => x.id === 'pm' || /^(cm|dpm):/.test(x.id))
            .map(({ id, label, post }) => ({ id, label, name: post && postHolderName(post) }))
            .filter(x => x.name && x.name.trim());
    }
    const marked = x => D().costs.some(e => e.kind === 'patronage' && e.holder === JSON.stringify([x.id, x.name]));
    function costsPanel(g) {
        const t = k => i18n('sim.cost.' + k);
        const posts = appointments();
        const c = g.costs;
        const signed = v => (v > 0 ? '+' : '') + (Math.round(v * 10) / 10);
        return HemiGameUI.jsx("details", { className: "nw-card" },
            HemiGameUI.jsx("summary", null,
                t('title'),
                " \u00B7 ",
                D().costs.length),
            H.dim(t('hint')),
            H.stat([
                [i18n('sim.power.loyalty'), signed(c.loyalty)],
                [i18n('sim.power.coercion'), signed(c.coercion)],
                [i18n('sim.power.admin'), signed(-c.administration)],
                [i18n('sim.power.legitimacy'), signed(-c.legitimacy)],
                [t('succession'), signed(c.succession)],
            ]),
            HemiGameUI.jsx("h4", null, t('patronage')),
            H.dim(posts.length ? t('markHint') : t('noPosts')),
            posts.map(x => HemiGameUI.jsx("p", { key: x.id },
                x.label,
                " \u00B7 ",
                x.name,
                ' ',
                H.btn('patronage', t(marked(x) ? 'marked' : 'mark'), '', x.id, marked(x)))),
            D().costs.length > 0 && HemiGameUI.jsx("details", null,
                HemiGameUI.jsx("summary", null, t('history')),
                D().costs.map((e, i) => HemiGameUI.jsx("p", { key: i },
                    P.dateText(e.key),
                    " \u00B7 ",
                    t(e.kind),
                    " \u00B7 ",
                    e.age,
                    t('days')))));
    }
    const integrityLabel = key => i18n('sim.integrity.' + key);
    function ledger(id, kind, key = P.nowKey()) {
        const list = D().integrityLog;
        list.unshift({ id, kind, key });
        if (list.length > 80)
            list.length = 80;
    }
    function breakdown(id) {
        const media = window.HemiMedia?.state;
        const street = mod('civil')?.D;
        switch (id) {
            case 'cabinet':
                act.appr(-2);
                break;
            case 'assembly':
                if (lead())
                    act.cohesion(-4, lead().id);
                break;
            case 'court':
                act.indep(-3);
                break;
            case 'army':
                act.loyal(-4);
                break;
            case 'police':
                if (street)
                    street.tension = clamp(num(street.tension) + 4);
                break;
            case 'local':
                act.heads(-3);
                break;
            case 'treasury':
                P.addEcon('debt', 0.5);
                break;
            case 'press':
                arr(media?.outlets).filter(o => o.status === 'active').forEach(o => { o.trust = clamp(num(o.trust, 50) - 4); });
                break;
            case 'statistics':
                act.mood(-3);
                break;
            case 'intel':
                act.trust(-3);
                break;
        }
    }
    function review(days = 0, before) {
        const d = D(), media = window.HemiMedia?.state;
        const outlet = arr(media?.outlets).find(o => o.id === d.watchdog && o.status === 'active');
        const events = weights.reviewIntegrity(d.integrity, {
            freedom: media?.press?.freedom ?? 50, independence: indep() ?? 50,
            censored: !!media?.press?.censor?.on, independent: d.watchdog === 'desk' || !!outlet,
        }, days);
        for (const { id, kind, offset } of events) {
            const key = before ? P.keyAdd(before, offset) : P.nowKey();
            if (id === 'election')
                confidenceEvent(kind);
            if (kind === 'failure')
                breakdown(id);
            if (kind === 'confirmed') {
                act.appr(-4);
                for (const b of d.ballots)
                    if (b.review?.roll === 'pending')
                        b.review.roll = 'confirmed';
                for (const r of currentPolls())
                    if (r.review.roll === 'pending')
                        r.review.roll = 'confirmed';
            }
            if (kind === 'report') {
                const article = window.HemiNews?.publishNew({
                    outlet: outlet?.name || integrityLabel('desk'),
                    title: integrityLabel(id) + ' · ' + integrityLabel('report'),
                    body: integrityLabel('allegation') + '\n' + integrityLabel(id + 'Failure'),
                });
                if (!article || !window.HemiNews.state.articles.some(a => a.id === article && a.status === 'published')) {
                    d.integrity[id].published = false;
                    continue;
                }
            }
            ledger(id, kind, key);
        }
    }
    function corruption(id, change) {
        const a = D().integrity[id];
        a.level = clamp(a.level + change);
    }
    // 관계망의 유착이 기관에 남기는 부패. 이미 썩은 기관일수록 덜 오른다
    const erode = (id, v) => { if (weights.agencies.includes(id))
        corruption(id, v * (1 - num(D().integrity[id].level) / 100)); };
    function investigate(id) {
        weights.auditOffice(D().integrity, id);
        const a = D().integrity[id];
        if (a.pending)
            a.evidence = clamp(Math.max(a.evidence, a.level) + 15);
    }
    const ballotLabel = k => i18n('sim.ballot.' + k);
    function funding() {
        const econ = window.HemiEconomy;
        return weights.agencyFunding(D().integrity, econ?.ready && HemiPlay.on('econ') ? econ.enactedSpending() : undefined);
    }
    function confidenceEvent(kind) {
        weights.accountability(D().commission, kind);
    }
    function politicalResponse(b, state) {
        b.state = state;
        const street = mod('civil')?.D;
        const disputed = state === 'refused' || state === 'protest';
        confidenceEvent(state);
        if (disputed) {
            act.appr(state === 'protest' ? -3 : -2);
            act.trust(-2);
            if (street)
                street.tension = clamp(num(street.tension) + 6);
            if (state === 'protest') {
                if (HemiPlay.on('street'))
                    b.rally = civil()?.start({ name: ballotLabel(b.kind) + ' · ' + ballotLabel('protest'),
                        demand: ballotLabel('disclose'), goal: 'policy', mood: 70, kind: 'rally' })?.id;
            }
        }
        else if (b.rally) {
            const rally = civil()?.active().find(p => p.id === b.rally);
            if (rally)
                civil().end(rally, state === 'accepted' ? 'deal' : 'faded');
        }
        ledger('election', state);
    }
    const lastBallot = kind => D().ballots.find(b => b.kind === kind);
    function ballotBlocked(kind, perception) {
        const q = lastBallot(kind);
        return !!perception?.voided || !!(q && (!perception || q.id === perception.ballotId) && q.review?.status === 'hearing');
    }
    function registerBallot(kind, perception, rows, config = {}) {
        if (!awake() || !perception || perception.ballotId)
            return;
        const d = D(), c = d.commission, prev = lastBallot(kind);
        const ranked = rows.slice().sort((a, b) => b.n - a.n);
        const total = sum(ranked.map(r => r.n));
        const margin = total && ranked.length > 1 ? (ranked[0].n - ranked[1].n) * 100 / total : 100;
        const opposition = total > 0 && ranked.find(r => r.id !== config.winner && (config.winner != null || r !== ranked[0]));
        const risk = weights.resistance(c, perception.score, !!perception.incident, margin);
        const id = newId('poll');
        Object.assign(perception, { ballotId: id, commission: { ...c } });
        const b = { id, kind, key: P.nowKey(), age: 0, state: opposition ? 'open' : 'accepted',
            loser: opposition?.name || (opposition ? pn(opposition.id) : '') || '', risk, config, margin: r1(margin),
            incident: perception.incident };
        if (['president', 'pm', 'local'].includes(kind)) {
            b.review = { status: 'available', roll: b.incident?.kind === 'roll' ? 'pending' : null };
            if (prev?.review?.status === 'voided')
                b.replaces = prev.id;
        }
        if (prev && ['open', 'refused', 'protest'].includes(prev.state))
            politicalResponse(prev, 'settled');
        d.ballots = [b, ...d.ballots.filter(x => x.kind !== kind)];
    }
    function responsePenalty() {
        const d = D();
        return Math.max(0, 50 - d.commission.trust) * .1 +
            sum(d.ballots.map(b => b.state === 'protest' ? 6 : b.state === 'refused' ? 3 : 0));
    }
    function electionDays(days) {
        const d = D();
        weights.confidenceDay(d.commission, weights.efficiency(d.integrity.election), days);
        for (const b of d.ballots) {
            for (const state of weights.progressDispute(b, days))
                politicalResponse(b, state);
        }
    }
    function markVoid(b) {
        const mark = p => { if (p?.ballotId === b.id)
            p.voided = true; };
        if (b.kind === 'local')
            window.PopVote?.voidResult(b.id);
        else {
            mark((b.kind === 'pm' ? simState.pmElectionLastResult : simState.presElectionLastResult)?.perception);
            simState.presElectionRecords.forEach(r => mark(r.perception));
        }
        elecRenderRecords();
    }
    function settlePoll(b, status) {
        confidenceEvent(status);
        if (!b || status === 'stayed')
            return;
        if (status === 'voided' && b.review)
            markVoid(b);
        if (['protest', 'refused', 'open'].includes(b.state))
            politicalResponse(b, 'settled');
    }
    function ballotPanel() {
        const d = D(), l = ballotLabel, t = integrityLabel;
        return HemiGameUI.jsx("details", { className: "nw-card", id: "commissionReport" },
            HemiGameUI.jsx("summary", null,
                l('title'),
                " \u00B7 ",
                l('trust'),
                " ",
                r1(d.commission.trust),
                " \u00B7 ",
                l('independence'),
                " ",
                r1(d.commission.independence)),
            H.dim(l('help')),
            depth('politics') === 'full' && ['independence', 'trust'].map(k => HemiGameUI.jsx("div", { key: k }, H.num('d/commission/' + k, r1(d.commission[k]), 0, 100, 1, l(k)))),
            d.ballots.map(b => HemiGameUI.jsx("section", { key: b.id, style: { borderTop: '1px solid var(--tno-border,#45515d)', paddingBlock: 8 } },
                HemiGameUI.jsx("b", null,
                    l(b.kind),
                    " \u00B7 ",
                    P.dateText(b.key),
                    " \u00B7 ",
                    l(b.state)),
                b.replaces && HemiGameUI.jsx("p", null, t('repeat')),
                HemiGameUI.jsx("p", null,
                    b.loser,
                    " \u00B7 ",
                    l('risk'),
                    " ",
                    b.risk,
                    "/100 \u00B7 ",
                    l('gap'),
                    " ",
                    b.margin,
                    "%p"),
                depth('politics') !== 'auto' && b.state === 'open' && H.btn('rejectVote', l('reject'), '', b.id),
                ['open', 'refused', 'protest'].includes(b.state) && H.btn('acceptVote', l('accept'), '', b.id),
                b.review && HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    HemiGameUI.jsx("p", null,
                        t(b.review.status),
                        " ",
                        b.review.days > 0 && b.review.days + t('days')),
                    b.review.roll === 'pending' && H.dim(t('awaitAudit')),
                    ['available', 'stayed'].includes(b.review.status) && H.btn('sueVote', t('fileSuit'), '', b.id),
                    b.review.status === 'voided' && HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        H.dim(l('caretaker')),
                        H.btn('repeatVote', t('repeat'), 'nw-primary', b.id))))));
    }
    function electionIncident() {
        if (!awake())
            return;
        const a = D().integrity.election;
        funding();
        const incident = weights.electionIncident(a, gameSession.random, D().commission.independence);
        if (!incident)
            return;
        D().commission.trust = clamp(D().commission.trust - 5);
        a.disruption = 60;
        act.appr(-incident.loss / 2);
        if (incident.kind === 'roll') {
            a.crisis = true;
            a.evidence = 100;
            a.roll = true;
            if (!a.pending)
                a.pending = 14;
            a.finding = 'none';
        }
        ledger('election', incident.kind);
        return incident;
    }
    function currentPolls() {
        const polls = arr(simState.elecRecords);
        return polls.filter((r, i) => r.review && polls.findIndex(x => x.chamberType === r.chamberType) === i);
    }
    function hearPetitions(days) {
        const extra = D().ballots.filter(b => b.review).map(b => ({ review: b.review, perception: { incident: b.incident }, ballot: b }));
        for (const r of [...currentPolls(), ...extra]) {
            const q = r.review;
            if (q.status !== 'hearing')
                continue;
            q.days = Math.max(0, q.days - days);
            if (q.days)
                continue;
            if (q.roll === 'pending') {
                if (!D().integrity.election.pending) {
                    q.status = 'stayed';
                    ledger('election', q.status);
                }
                continue;
            }
            const court = D().integrity.court;
            if ((indep() ?? 50) + weights.efficiency(court) < 70) {
                q.status = 'stayed';
            }
            else {
                const material = q.count?.mismatch || q.listAbuse || q.roll === 'confirmed' ||
                    (r.perception?.incident?.kind === 'shortage' && r.perception.incident.loss >= 5);
                q.status = material ? 'voided' : 'upheld';
                if (material)
                    act.appr(-3);
            }
            settlePoll(r.ballot || D().ballots.find(b => b.id === r.perception?.ballotId), q.status);
            ledger('election', q.status);
        }
    }
    function petitions() {
        const l = integrityLabel;
        return currentPolls().map(r => {
            const q = r.review;
            return HemiGameUI.jsx("section", { className: "nw-card", key: r.id },
                HemiGameUI.jsx("h4", null,
                    l('petition'),
                    " \u00B7 ",
                    r.chamber,
                    " \u00B7 ",
                    r.title,
                    " ",
                    r.year),
                q.replaces && HemiGameUI.jsx("p", null, l('repeat')),
                HemiGameUI.jsx("p", null,
                    l(q.status),
                    " ",
                    q.days > 0 && q.days + l('days')),
                q.roll === 'pending' && HemiGameUI.jsx("p", null, l('awaitAudit')),
                q.count && HemiGameUI.jsx("p", null, q.count.fromVotes ? l('fromVotes') + ' · ' + l('listDelta') + ' ' + q.count.listChanges : l('legacyCount')),
                q.count && HemiGameUI.jsx("p", null,
                    l(q.count.mismatch ? 'different' : 'matched'),
                    " \u00B7 ",
                    l('altered'),
                    " ",
                    q.count.altered),
                q.count?.changes.map(x => HemiGameUI.jsx("span", { key: x.id },
                    r.parties.find(p => p.id === x.id)?.name,
                    " ",
                    x.seats,
                    " (",
                    x.delta > 0 ? '+' : '',
                    x.delta,
                    ") \u00B7 ")),
                q.status === 'available' && !q.count && H.btn('recount', l('recount'), '', r.id),
                ['available', 'stayed'].includes(q.status) && H.btn('petition', l('fileSuit'), 'nw-primary', r.id),
                q.status === 'voided' && H.btn('prepareRepeat', l('repeat'), 'nw-primary', r.id),
                q.status === 'voided' && H.dim(l('sameMode') + ' · ' + l(q.mode)));
        });
    }
    function integrityPanel(g) {
        const d = D(), l = integrityLabel;
        const level = depth('administration');
        if (level === 'auto') {
            const urgent = weights.agencies.filter(id => d.integrity[id].crisis || d.integrity[id].pending);
            return HemiGameUI.jsx("div", { className: "nw-card", "data-admin-depth": "auto" },
                HemiGameUI.jsx("b", null,
                    l('title'),
                    " \u00B7 ",
                    i18n('depth.auto')),
                H.dim(i18n('depth.administration.auto')),
                HemiGameUI.jsx("p", null,
                    l('alerts'),
                    " ",
                    urgent.length,
                    " \u00B7 ",
                    urgent.map(l).join(', ')),
                d.integrityLog.slice(0, 3).map((e, i) => HemiGameUI.jsx("p", { key: i },
                    P.dateText(e.key),
                    " \u00B7 ",
                    l(e.id),
                    " \u00B7 ",
                    ['accepted', 'refused', 'protest', 'settled'].includes(e.kind) ? ballotLabel(e.kind) : l(e.kind === 'failure' ? e.id + 'Failure' : e.kind))));
        }
        const allocations = funding();
        const outlets = arr(window.HemiMedia?.state?.outlets).filter(o => o.status === 'active' && o.name);
        return HemiGameUI.jsx("details", { className: "nw-card", id: "integrityReport" },
            HemiGameUI.jsx("summary", null,
                l('title'),
                " \u00B7 ",
                weights.agencies.filter(id => d.integrity[id].crisis).length,
                " ",
                l('alerts')),
            H.dim(l('help')),
            H.dim(l('capacityHelp')),
            H.dim(ballotLabel(allocations[0].amount === null ? 'manual' : 'funding')),
            H.sel('d/watchdog', d.watchdog, [['off', l('off')], ['desk', l('desk')], ...outlets.map(o => [o.id, o.name])], l('pressSource')),
            H.dim(l('pressHint')),
            d.uncertain && H.check('u/showActual', !!M.ui.showActual, l('reveal')),
            g.reports.map(r => HemiGameUI.jsx("p", { key: r.id },
                l(r.id + 'Stat'),
                " \u00B7 ",
                l('reported'),
                " ",
                r1(r.reported),
                r.unit,
                " \u00B7 ",
                r.verified ? l('checked') : d.uncertain && !M.ui.showActual ? l('unchecked') : l('actual') + ' ' + r1(r.actual) + r.unit)),
            weights.agencies.map(id => {
                const a = d.integrity[id];
                const allocation = allocations.find(x => x.id === id);
                return HemiGameUI.jsx("div", { key: id, style: { borderTop: '1px solid var(--tno-border,#45515d)', paddingBlock: 8 } },
                    HemiGameUI.jsx("b", null,
                        l(id),
                        " \u00B7 ",
                        l('efficiency'),
                        " ",
                        Math.round(weights.efficiency(a)),
                        "%"),
                    a.crisis && HemiGameUI.jsx("strong", { style: { color: 'var(--tno-gold)' } },
                        " \u00B7 ",
                        l('opened')),
                    level === 'full' && HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        H.num('d/integrity/' + id + '/level', r1(a.level), 0, 100, 1, l(id) + ' · ' + l('level')),
                        HemiGameUI.jsx("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(135px,1fr))', gap: 6 } }, ['budget', 'staff', 'expertise'].map(k => HemiGameUI.jsx("div", { key: k }, H.num('d/integrity/' + id + '/' + k, r1(a[k]), 0, 100, 1, l(k)))))),
                    level === 'guided' && HemiGameUI.jsx("span", null,
                        " \u00B7 ",
                        l('level'),
                        " ",
                        r1(a.level)),
                    a.cases.map((c, i) => HemiGameUI.jsx("p", { key: i },
                        l(c.stage),
                        " \u00B7 ",
                        c.days,
                        l('days'),
                        " \u00B7 ",
                        l('proof'),
                        " ",
                        r1(c.proof))),
                    a.coverage != null && HemiGameUI.jsx("p", null,
                        ballotLabel('funded'),
                        " ",
                        r1(a.coverage),
                        "% \u00B7 GDP ",
                        allocation.amount.toFixed(3),
                        "% \u00B7 ",
                        HemiEconomy.amount(allocation.amount * HemiEconomy.state.nat.gdp / 100)),
                    a.ties >= 30 && HemiGameUI.jsx("p", null,
                        l('collusion'),
                        " \u00B7 ",
                        l(weights.partners[id]),
                        " \u00B7 ",
                        l('tip'),
                        " ",
                        a.tip,
                        "%"),
                    H.dim(l('risk') + ' · ' + l(id + 'Failure')),
                    a.disruption > 0 && HemiGameUI.jsx("p", null,
                        l('disrupted'),
                        " \u00B7 ",
                        a.disruption,
                        l('days')),
                    a.published && HemiGameUI.jsx("p", null, l('report')),
                    a.pending ? HemiGameUI.jsx("p", null,
                        l('pending'),
                        " \u00B7 ",
                        a.pending,
                        l('days')) : HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        a.finding !== 'none' && HemiGameUI.jsx("p", null,
                            l(a.finding),
                            " ",
                            a.checked > 0 && ' · ' + a.checked + l('days')),
                        a.finding === 'breach' ? H.btn('remedy', l('remedy'), 'nw-primary', id) : H.btn('audit', l('auditAction'), '', id)));
            }),
            HemiGameUI.jsx("h4", null, l('log')),
            d.integrityLog.map((e, i) => HemiGameUI.jsx("p", { key: i },
                P.dateText(e.key),
                " \u00B7 ",
                l(e.id),
                " \u00B7 ",
                ['accepted', 'refused', 'protest', 'settled'].includes(e.kind) ? ballotLabel(e.kind) : l(e.kind === 'failure' ? e.id + 'Failure' : e.kind))));
    }
    function powerReport() {
        const g = governance();
        if (!g)
            return '';
        const rows = [
            [i18n('sim.power.authority'), g.authority],
            [i18n('sim.power.control'), g.control],
            [i18n('sim.power.legitimacy'), g.legitimacy],
            [i18n('sim.power.coercion'), g.coercion],
            [i18n('sim.power.admin'), g.administration],
            [i18n('sim.power.loyalty'), g.loyalty],
            [i18n('sim.power.info'), g.information],
            [i18n('sim.power.report'), g.reportedApproval + '%'],
            [i18n('sim.power.reduction'), Math.round(100 * (1 - g.crowdFactor)) + '%'],
        ];
        return H.sec(i18n('sim.power.title'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
            HemiGameUI.jsx("div", { className: "nw-card", "data-simulation-levels": "", style: { flexWrap: 'wrap' } }, HemiPlay.fields.map(f => HemiGameUI.jsx("span", { key: f, style: { display: 'inline-block', marginRight: 14 } },
                i18n('depth.' + f),
                " \u00B7 ",
                i18n('depth.' + depth(f))))),
            depth('politics') === 'full' && HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.sel('d/powerModel', g.models.includes(D().powerModel) ? D().powerModel : 'auto', ['auto', ...g.models].map(k => [k, i18n('sim.model.' + k)]), i18n('sim.model.label')),
                H.dim(i18n('sim.model.hint')),
                HemiGameUI.jsx("details", { className: "nw-card" },
                    HemiGameUI.jsx("summary", null,
                        i18n('sim.model.' + g.model),
                        " \u00B7 ",
                        i18n('sim.model.weights')),
                    g.pillars.map(p => HemiGameUI.jsx("p", { key: p.id },
                        p.id === 'legislature' ? i18n('sim.model.legislature') : groupLabel(p.id),
                        ' · ',
                        p.weight,
                        "% \u00B7 ",
                        i18n('sim.model.backing'),
                        " ",
                        Math.round(p.backing))))),
            H.stat(rows.map(([label, v]) => [label, typeof v === 'number' ? Math.round(v) : v])),
            H.check('d/uncertain', !!D().uncertain, i18n('sim.power.uncertain')),
            H.dim(i18n('sim.power.note')),
            regimePanel(),
            ballotPanel(),
            petitions(),
            integrityPanel(g),
            depth('politics') === 'full' && costsPanel(g),
            transitionPanel(g),
            politicsPanel(g),
            groupReport(g)));
    }
    const linkOf = Object.fromEntries(LINKS.map((l) => [l.id, l])), awake = () => D().on && HemiPlay.on('flow'), isOn = (l) => awake() && !D().off[l.id] && !(l.read && !D().off.regime && profile()?.replaces?.includes(l.id)), power = () => POWER[D().power] || 1;
    // 사건의 크기 — 심각도에 수사 · 재판 · 유죄를 곱한다. 무혐의면 되돌린다
    const scale = (e) => num(e.sev, 2) * ({ rumour: 0.35, probe: 0.5, trial: 0.85, guilty: 1.7, cleared: -0.8 }[e.how] ?? 0);
    const partyOf = (id) => {
        const p = pol() && pol().person(id);
        return p ? P.partyById(p.partyId) || null : null;
    }, struck = (e) => (e.how === 'struck' ? mod('review').D.cases.find((c) => same(c.id, e.cid)) : null), big = (e) => {
        const c = mod('impeach').D.cases.find((x) => same(x.id, e.cid));
        return c && ['president', 'pm'].includes(c.kind) ? c : null;
    };
    const pactOf = (e) => mod('compact').D.pacts.find((x) => same(x.id, e.pid));
    // 지방선거에서 늘거나 줄어든 단체장 수
    function gains(e) {
        const r = mod('localgov').D.elections.find((x) => same(x.id, e.eid)), c = {};
        if (!r)
            return [];
        r.rows.forEach((x) => {
            if (same(x.head, x.before))
                return;
            if (x.head)
                c[x.head] = (c[x.head] || 0) + 1;
            if (x.before)
                c[x.before] = (c[x.before] || 0) - 1;
        });
        return Object.entries(c)
            .filter(([, n]) => n)
            .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
    }
    // ---- 번지기 ----
    let chain = [], quiet = false;
    function tally(l, v) {
        const m = monthOf();
        const f = D().flow[l.id] || (D().flow[l.id] = {});
        f[m] = Math.round((num(f[m]) + v) * 100) / 100;
        const ks = Object.keys(f);
        if (ks.length > 14)
            delete f[ks.sort((a, b) => a - b)[0]];
    }
    const monthOf = () => {
        const k = P.nowKey();
        return k ? P.monthIdx(k) : 0;
    };
    function emit(name, title, e, only) {
        if (quiet || !awake() || chain.length > DEEP)
            return;
        const top = !chain.length, node = top
            ? {
                id: newId('s'),
                key: P.nowKey(),
                from: name,
                title: String(title || '').slice(0, 160),
                kids: [],
            }
            : chain[chain.length - 1];
        if (!top && title)
            node.said = [...arr(node.said), String(title).slice(0, 160)].slice(0, 4);
        const again = top &&
            D()
                .feed.slice(0, 12)
                .find((n) => n.from === name && n.title === node.title && P.between(n.key, node.key) < 31);
        if (top) {
            chain.push(node);
            repeats = again ? num(again.n, 1) : 0;
        }
        const used = chain.map((n) => n.link);
        try {
            (only ? [only] : LINKS.filter((l) => l.on === name)).forEach((l) => {
                if (!isOn(l) || used.includes(l.id))
                    return;
                const kid = { link: l.id, kids: [] };
                chain.push(kid);
                let r = 0;
                try {
                    r = l.run({ title, ...e });
                }
                finally {
                    chain.pop();
                }
                if (!r || !r.v)
                    return;
                kid.v = Math.round(r.v * 100) / 100;
                if (r.who)
                    kid.who = r.who;
                node.kids.push(kid);
                tally(l, kid.v);
            });
        }
        finally {
            if (top) {
                chain = [];
                repeats = 0;
            }
        }
        if (!top || !node.kids.length)
            return;
        delete node.press;
        M.touched = true;
        if (again && merge(again.kids, node.kids)) {
            again.n = num(again.n, 1) + 1;
            again.last = node.key;
            D().feed = [again, ...D().feed.filter((n) => n !== again)];
            return;
        }
        D().feed.unshift(node);
        D().feed = D().feed.slice(0, 160);
    }
    // 되풀이된 일은 한 줄로 모은다
    function merge(a, b) {
        b.forEach((k) => {
            const o = a.find((x) => x.link === k.link);
            if (!o) {
                a.push(k);
                return;
            }
            o.v = Math.round((num(o.v) + num(k.v)) * 100) / 100;
            if (k.said)
                o.said = k.said;
            merge(o.kids, k.kids);
        });
        return true;
    }
    const NAME = {
        politicians: 'people',
        civil: 'civil',
        review: 'court',
        impeach: 'court',
        court: 'court',
        localgov: 'local',
        compact: 'pact',
        campaigning: 'vote',
        law: 'law',
        vote: 'vote',
        econ: 'econ',
        army: 'army',
        press: 'press',
        appr: 'appr',
        foreign: 'world',
    };
    P.order.forEach((m) => {
        const o = m.log;
        m.log = function (kind, title, text, extra) {
            const e = o.apply(this, arguments);
            emit(`${m.key}:${kind}`, title, extra || {});
            return e;
        };
    });
    // 기록을 따로 두는 곳 — 새로 생긴 것만 알린다. 세이브를 열거나 되돌리면 그때의 상태를 기준으로 다시 센다
    let seen = null;
    const st = (b) => {
        try {
            return getBillOverallStatus(b);
        }
        catch (e) {
            return '';
        }
    }, artIds = () => arr(P.NW.state.articles)
        .filter((a) => a.status === 'published')
        .map((a) => String(a.id)), ecoEv = () => arr(window.HemiEconomy && HemiEconomy.state && HemiEconomy.state.events);
    // 민정 이양도 같은 목록에 적히지만 정변이 아니다
    const coupLog = () => arr(window.HemiCoup && HemiCoup.log).filter((x) => x.type !== 'transfer');
    const look = () => ({
        bill: Object.fromEntries(simState.bills.map((b) => [b.id, st(b)])),
        rec: arr(simState.elecRecords).map((r) => String(r.id)),
        ecoN: ecoEv().length,
        coup: coupLog().length,
        art: artIds(),
    });
    function scan() {
        if (chain.length)
            return;
        const n = look(), o = seen;
        seen = n;
        if (!o || !awake())
            return;
        simState.bills.forEach((b) => {
            const s = n.bill[b.id];
            if (o.bill[b.id] && o.bill[b.id] !== s && ['failed', 'vetoed', 'passed'].includes(s))
                emit('law:' + s, L('law_' + s, { t: b.title }), { id: b.id });
        });
        arr(simState.elecRecords)
            .filter((r) => !o.rec.includes(String(r.id)))
            .forEach((r) => {
            const prev = arr(simState.elecRecords).filter((x) => o.rec.includes(String(x.id)) &&
                (x.chamberType || 'house') === (r.chamberType || 'house'))[0], tot = (l) => sum(arr(l).map((p) => p.seats)) || 1;
            if (!prev)
                return;
            const was = Object.fromEntries(arr(prev.parties).map((p) => [p.id, num(p.seats) / tot(prev.parties)]));
            emit('vote:result', r.title || L('elec'), {
                diff: arr(r.parties)
                    .map((p) => [String(p.id), num(p.seats) / tot(r.parties) - num(was[p.id])])
                    .filter(([, d]) => Math.abs(d) > 0.01),
            });
        });
        ecoEv()
            .slice(o.ecoN)
            .filter((v) => v.kind === 'crisis' || (v.kind === 'cycle' && /slump/.test(v.key || '')))
            .slice(-2)
            .forEach((v) => emit('econ:crisis', (v.key ? i18n(v.key, v.vars) : v.label) || L('crisis'), {}));
        if (n.coup > o.coup)
            emit('army:coup', L('coup'), { failed: coupLog()[0].success === false });
        arr(P.NW.state.articles)
            .filter((a) => n.art.includes(String(a.id)) && !o.art.includes(String(a.id)))
            .slice(0, 3)
            .forEach((a) => emit('press:article', a.title, { art: a }));
        seen = look();
    }
    // 지지율은 같은 조건이 계속돼도 무한히 누적하지 않는다. 화면도 같은 식으로 한 달을 전망한다.
    function projected(l, x, months, commit) {
        const target = x ? x.id : l.who ? l.who() : null;
        const id = l.id + (target == null ? '' : '|' + target);
        const rate = weights.monthly(l.id, num(l.read(x)), power());
        const pending = D().pend;
        if (l.u === 'prob' || l.u === 'appr') {
            const key = 'stock:' + id, before = num(pending[key]);
            const after = weights.standingEffect(before, rate, months);
            if (commit) {
                if (Math.abs(after) < 0.00001)
                    delete pending[key];
                else
                    pending[key] = after;
            }
            return { id, delta: after - before };
        }
        return { id, delta: rate * months };
    }
    function day(c) {
        syncRelations();
        if (!awake())
            return;
        funding();
        if (c.days > 0)
            delegatedAdministration();
        review(c.days, c.before);
        if (c.days > 0)
            delegatedAdministration();
        electionDays(c.days);
        hearPetitions(c.days);
        D().costs = weights.ageCosts(D().costs, c.days, c.now, P.between);
        for (const a of governance()?.groups || []) {
            if (!a.active)
                continue;
            const advance = groupDepth(a) === 'auto' ? weights.delegatedGroup : weights.advanceGroup;
            applyPolitics(a, advance(a, a.politics, c.days));
        }
        regimeDays(c.days);
        const gov = governance();
        const succession = D().transition;
        if (succession.phase === 'vacant' && headName()) {
            succession.phase = 'stable';
            chronicle('transfer', headName());
        }
        if (succession.phase === 'contest' && (!gov.maintenance.anchor || succession.incumbent !== headName())) {
            Object.assign(succession, { phase: 'stable', days: 0, nominee: '', stress: 0 });
            chronicle('cancelled');
        }
        weights.advanceTransition(succession, gov, c.days, (kind, id, offset) => {
            if (kind === 'contest')
                succession.incumbent = headName();
            transitionEvent(gov, kind, id, c.before ? P.keyAdd(c.before, offset) : P.nowKey());
        });
        const f = Math.min(c.days, 366) / 30.4, k = power();
        LINKS.forEach((l) => {
            if (!isOn(l))
                return;
            if (l.odds) {
                const p = l.odds();
                if (p > 0 && gameSession.random() < weights.hazard(p, f, k))
                    emit(l.a + ':self', l.title(), {}, l);
                return;
            }
            if (!l.read || (l.need && !l.need()))
                return;
            (l.each ? l.each() : [null]).forEach((x) => {
                const { id, delta } = projected(l, x, Math.min(f, 12), true);
                const v = num(D().pend[id]) + delta;
                // 정확히 반 단위인 잔량이 다음 날 반대 방향으로 적용되지 않게 한다.
                const n = r1(Math.round(v / l.step) * l.step);
                if (Math.abs(v - n) < 1e-9)
                    delete D().pend[id];
                else
                    D().pend[id] = v - n;
                if (n && l.put(n, x))
                    tally(l, n);
            });
        });
        if (c.months || !D().past.length) {
            D().past.push({
                m: monthOf(),
                v: Object.fromEntries(P.realParties().map((p) => [p.id, P.probOf(p, 'house')])),
            });
            D().past = D().past.slice(-4);
        }
        M.touched = true;
        scan();
    }
    // ---- 화면 ----
    const arrow = (l) => (HemiGameUI.jsx("span", { className: 'lk-ar' },
        HemiGameUI.jsx("b", null, L('n_' + l.a)),
        HemiGameUI.jsx("i", { "aria-hidden": 'true' }, "\u2192"),
        HemiGameUI.jsx("b", null, L('n_' + l.b)))), val = (l, v) => ['start', 'story', 'broken', 'ended'].includes(l.u)
        ? L('u_' + l.u, { n: v })
        : `${L('u_' + l.u)} ${signed(v)}`, good = (l, v) => (['anger', 'start', 'broken'].includes(l.u) ? v < 0 : v > 0);
    const chip = (l, v, who) => (HemiGameUI.jsx("span", { className: 'lk-v ' + (['story', 'ended'].includes(l.u) ? '' : good(l, v) ? 'up' : 'dn') },
        val(l, v),
        who ? (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            ' ',
            HemiGameUI.jsx("small", null, who))) : ('')));
    // 지금 흐르고 있는 것 — 세기 순서로
    function live() {
        const out = [];
        LINKS.filter((l) => l.read && isOn(l) && (!l.need || l.need())).forEach((l) => (l.each ? l.each() : [null]).forEach((x) => {
            const v = projected(l, x, 1, false).delta;
            if (Math.abs(v) >= 0.05)
                out.push({ l, v, who: x ? x.name : l.who ? pn(l.who()) : '', w: Math.abs(v) / l.step });
        }));
        LINKS.filter((l) => l.odds && isOn(l)).forEach((l) => {
            const p = weights.hazard(l.odds(), 1, power());
            if (p > 0.01)
                out.push({ l, odds: p, w: p * 30 });
        });
        return out.sort((a, b) => b.w - a.w);
    }
    const tree = (n, d) => (HemiGameUI.jsx("li", null,
        arrow(linkOf[n.link]),
        chip(linkOf[n.link], n.v, n.who),
        HemiGameUI.jsx("div", { className: 'nw-dim' }, L('t_' + n.link)),
        arr(n.said).map((s) => (HemiGameUI.jsx("div", { className: 'lk-said' }, s))),
        n.kids.length ? (HemiGameUI.jsx("ul", null, HemiGameUI.joinViews(n.kids.map((k) => tree(k, d + 1)), ''))) : ('')));
    const many = (n) => sum(n.kids.map((k) => 1 + many(k)));
    const view = {
        now() {
            if (!awake())
                return H.empty(L('offT'), H.btn('turn', L('turnOn'), 'nw-primary'));
            const l = live(), q = M.ui.node;
            const rows = q ? l.filter((x) => x.l.a === q || x.l.b === q) : l;
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                powerReport(),
                H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.btn('disp', L('showMap'), 'nw-primary'),
                    q ? H.btn('node', L('allNodes', { n: L('n_' + q) }), '', '') : '')),
                rows.length
                    ? rows.slice(0, 40).map((x) => (HemiGameUI.jsx("div", { className: 'lk-row' },
                        arrow(x.l),
                        x.odds ? (HemiGameUI.jsx("span", { className: 'lk-v dn' }, L('odds', { p: Math.round(x.odds * 100) }))) : (chip(x.l, x.v, x.who)),
                        HemiGameUI.jsx("div", { className: 'nw-dim' }, L('t_' + x.l.id)))))
                    : H.empty(L('calm'))));
        },
        spread() {
            const l = D().feed.filter((n) => !M.ui.node || touches(n, M.ui.node));
            return l.length
                ? l.slice(0, 60).map((n, i) => (HemiGameUI.jsx("details", { className: "pp-card pvk-card", "data-k": 's' + n.id, open: Boolean((i < 3)) },
                    HemiGameUI.jsx("summary", null,
                        HemiGameUI.jsx("span", { className: 'lk-src' }, L('n_' + (NAME[n.from.split(':')[0]] || 'econ'))),
                        ' ',
                        n.title,
                        ' ',
                        HemiGameUI.jsx("span", { className: 'nw-dim' },
                            P.dateText(n.last || n.key),
                            n.n > 1 ? ' · ' + String(L('times', { n: n.n }) ?? '') : '',
                            ' · ',
                            L('reach', { n: many(n) }))),
                    HemiGameUI.jsx("ul", { className: 'lk-tree' }, HemiGameUI.joinViews(n.kids.map((k) => tree(k, 1)), '')))))
                : H.empty(L('noSpread'));
        },
        all() {
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.check('d/on', D().on, L('onT')),
                contextSummary(),
                HemiPlay.note('flow') ? H.dim(HemiPlay.note('flow')) : '',
                H.sec(L('powerT'), HemiGameUI.jsx("div", { className: 'pp-seg' }, POWER.map((_, i) => (HemiGameUI.jsx("button", { type: 'button', "data-a": 'power', "data-v": i, className: D().power === i ? 'on' : '', "aria-pressed": String((D().power === i) ?? '') }, L('p' + i)))))),
                NODES.map((n) => {
                    const l = LINKS.filter((x) => x.a === n);
                    return l.length ? (HemiGameUI.jsx("details", { className: 'pp-card pvk-card', "data-k": 'n' + n },
                        HemiGameUI.jsx("summary", null,
                            L('fromT', { n: L('n_' + n) }),
                            ' ',
                            HemiGameUI.jsx("span", { className: 'nw-dim' },
                                l.filter(isOn).length,
                                "/",
                                l.length)),
                        l.map((x) => (HemiGameUI.jsx("label", { className: 'lk-row lk-ck' },
                            HemiGameUI.jsx("input", { type: "checkbox", "data-set": "u/tick", "data-link": x.id, defaultChecked: !D().off[x.id] }),
                            arrow(x),
                            HemiGameUI.jsx("div", { className: 'nw-dim' }, L('t_' + x.id))))))) : ('');
                })));
        },
    };
    const touches = (n, q) => (n.from && NAME[n.from.split(':')[0]] === q) ||
        n.kids.some((k) => linkOf[k.link].b === q || linkOf[k.link].a === q || touches(k, q));
    // 연결 그림 — 최근 석 달 동안 오간 양만큼 굵다
    function draw(box) {
        const W = 720, HH = 560, cx = W / 2, cy = HH / 2, rx = 268, ry = 212, q = M.ui.node || '', ring = NODES, half = n => n === q ? [64, 40] : [46, 17], at = Object.fromEntries(ring.map((n, i) => {
            const t = (i / ring.length) * Math.PI * 2 - Math.PI / 2;
            return [n, [cx + rx * Math.cos(t), cy + ry * Math.sin(t)]];
        })), now = monthOf(), busy = {};
        LINKS.forEach((l) => {
            const f = D().flow[l.id];
            if (!f)
                return;
            const n = sum(Object.entries(f)
                .filter(([m]) => now - m < 3)
                .map(([, v]) => Math.abs(v))) / (l.step || 1.5);
            if (n) {
                const k = l.a + '|' + l.b;
                busy[k] = (busy[k] || 0) + n;
            }
        });
        const edges = [
            ...new Set([...LINKS.filter(isOn).map((l) => l.a + '|' + l.b), ...BASE.map((b) => b.join('|'))]),
        ], top = Math.max(1, ...Object.values(busy)), seenBy = (n) => !q || n === q || edges.some((e) => e === `${q}|${n}` || e === `${n}|${q}`);
        const anchor = n => n === q ? [cx, cy] : at[n];
        // The focused graph is a star. Offset reciprocal edges in opposite
        // directions and clip each parallel line to the padded rectangles.
        const spoke = (a, b) => {
            const [x, y] = anchor(a), [endX, endY] = anchor(b);
            const length = Math.hypot(endX - x, endY - y);
            const dx = (endX - x) / length, dy = (endY - y) / length;
            const offset = edges.includes(b + '|' + a) ? 7 : 0;
            const ox = -dy * offset, oy = dx * offset;
            const exit = (v, shift, size) => Math.abs(v) < 1e-6 ? Infinity :
                (Math.sign(v) * (size + 6) - shift) / v;
            const tip = (n, sign) => {
                const [w, h] = half(n);
                const d = Math.min(exit(dx * sign, ox, w), exit(dy * sign, oy, h));
                const [x, y] = anchor(n);
                return r1(x + ox + dx * sign * d) + ' ' + r1(y + oy + dy * sign * d);
            };
            return 'M' + tip(a, 1) + ' L' + tip(b, -1);
        };
        const path = (e) => {
            const [a, b] = e.split('|');
            const kind = a === q ? 'out' : 'in';
            const width = 2.3 + (busy[e] ? Math.sqrt(busy[e] / top) * 2.2 : 0);
            return (HemiGameUI.jsx("path", { key: e, "data-from": a, "data-to": b, className: 'lk-e lk-' + kind, d: spoke(a, b), strokeWidth: r1(width), markerEnd: 'url(#lk-' + kind + ')' },
                HemiGameUI.jsx("title", null,
                    L('n_' + a),
                    " \u2192 ",
                    L('n_' + b))));
        };
        const related = (side, other) => LINKS.filter(l => l[side] === q)
            .sort((a, b) => NODES.indexOf(a[other]) - NODES.indexOf(b[other]));
        const groups = { out: related('a', 'b'), in: related('b', 'a') };
        const direction = M.ui.direction || (groups.out.length ? 'out' : 'in');
        const reading = q && M.ui.reading;
        const updateList = (next, expand, control) => {
            M.ui.direction = next;
            M.ui.reading = expand;
            draw(box);
            if (expand)
                box.querySelector('.lk-two').scrollTop = 0;
            box.querySelector('[data-detail="' + control + '"]').focus({ preventScroll: true });
        };
        HemiGameUI.surface(box, HemiGameUI.jsx(HemiGameUI.Fragment, null,
            HemiGameUI.jsx("div", { className: "lk-controls lk-heading" },
                HemiGameUI.jsx("h3", null, reading ? L('n_' + q) : L('mapT')),
                HemiGameUI.jsx("button", { type: "button", "data-detail": "expand", disabled: !q, "aria-expanded": !!reading, onClick: () => updateList(direction, !reading, 'expand') }, L(reading ? 'backMap' : 'readAll'))),
            !reading && HemiGameUI.jsx("div", { className: 'nw-dim' }, L('mapHint')),
            HemiGameUI.jsx("svg", { className: reading ? 'lk-svg lk-hidden' : 'lk-svg', viewBox: "34 42 652 476", role: 'group', "aria-label": L('mapT') },
                HemiGameUI.jsx("defs", null, ['in', 'out'].map(kind => (HemiGameUI.jsx("marker", { key: kind, id: 'lk-' + kind, viewBox: "0 0 10 10", refX: "10", refY: "5", markerWidth: "12", markerHeight: "12", markerUnits: "userSpaceOnUse", orient: "auto" },
                    HemiGameUI.jsx("path", { d: "M0 0 L10 5 L0 10 L2 5 Z", className: 'lk-' + kind }))))),
                q && edges.filter(e => e.split('|').includes(q))
                    .sort((a, b) => (busy[a] || 0) - (busy[b] || 0)).map(path),
                NODES.map((n) => (HemiGameUI.jsx("g", { className: 'lk-n ' + (n === q ? 'on' : '') + ' ' + (seenBy(n) ? '' : 'off'), "data-a": "node", "data-v": n, role: "button", tabIndex: "0", "aria-pressed": String((n === q) ?? ''), transform: 'translate(' + r1(at[n][0]) + ' ' + r1(at[n][1]) + ')' },
                    HemiGameUI.jsx("rect", { x: "-46", y: "-17", width: "92", height: "34" }),
                    HemiGameUI.jsx("text", { textAnchor: "middle", dy: "4.5" }, L('n_' + n))))),
                q ? (HemiGameUI.jsx("g", { className: "lk-hub", transform: `translate(${cx} ${cy})`, "data-a": "node", "data-v": q, role: "button", tabIndex: 0, "aria-label": L('clearNode') },
                    HemiGameUI.jsx("rect", { x: "-64", y: "-40", width: "128", height: "80" }),
                    HemiGameUI.jsx("text", { textAnchor: "middle", y: "-3" }, L('n_' + q)),
                    HemiGameUI.jsx("text", { className: "lk-clear", textAnchor: "middle", y: "20" }, L('clearNode')))) : HemiGameUI.jsx("text", { className: "lk-prompt", x: cx, y: cy, textAnchor: "middle" }, L('pickNode'))),
            '\n            ',
            reading && HemiGameUI.jsx("section", { className: "lk-details", "data-side": direction },
                HemiGameUI.jsx("div", { className: "lk-controls" }, ['out', 'in'].map(side => HemiGameUI.jsx("button", { key: side, type: "button", "data-detail": side, "aria-pressed": direction === side, onClick: () => updateList(side, reading, side) },
                    L(side === 'out' ? 'outgoing' : 'incoming'),
                    " ",
                    HemiGameUI.jsx("b", null, groups[side].length)))),
                HemiGameUI.jsx("div", { className: "lk-two", tabIndex: 0, role: "region", "aria-label": L(direction === 'out' ? 'outT' : 'inT', { n: L('n_' + q) }) },
                    groups[direction].map(l => HemiGameUI.jsx("div", { key: l.id, className: "lk-row" },
                        HemiGameUI.jsx("strong", null, direction === 'out' ? '→ ' + L('n_' + l.b) : L('n_' + l.a) + ' →'),
                        HemiGameUI.jsx("span", null, L('t_' + l.id)))),
                    !groups[direction].length && HemiGameUI.jsx("p", null, L('none'))))));
    }
    const M = P.module({
        key: 'links',
        main: 'nation',
        sub: 'links',
        after: 'subTabAnnals',
        fresh,
        views: ['now', 'spread', 'all'],
        view,
        day,
        lock: 'opinion',
        count(v) {
            if (v === 'now' && Object.values(D().politics).some(s => s?.waiting)) {
                return governance()?.groups.filter(a => a.active && groupDepth(a) !== 'auto' && a.politics.waiting).length || 0;
            }
            return v === 'spread' ? D().feed.filter(n => P.between(n.key, P.nowKey()) < 31).length : 0;
        },
        // coverage는 확정 예산에서 매번 다시 계산하는 값 — 화면을 열기만 해도 세이브에 칸이 생기지 않게 뺀다
        saved: (d) => ({
            ...d,
            integrity: Object.fromEntries(Object.entries(d.integrity).map(([id, { coverage, ...a }]) => [id, a])),
        }),
        clean(d) {
            d.on = d.on !== false;
            d.power = clamp(Math.round(num(d.power, 1)), 0, 2);
            ['off', 'flow', 'pend', 'groups', 'groupTraits', 'politics'].forEach((k) => {
                d[k] = obj(d[k]);
            });
            d.commission = weights.commission(d.commission);
            d.ballots = arr(d.ballots).filter(b => b && typeof b.id === 'string' && typeof b.kind === 'string' && Number.isFinite(b.age) && Number.isFinite(b.risk)).slice(0, 12);
            d.transition = weights.restoreTransition(d.transition);
            d.integrity = weights.restoreIntegrity(d.integrity);
            d.integrityLog = arr(d.integrityLog).filter(e => e && weights.agencies.includes(e.id) && typeof e.kind === 'string').slice(0, 80);
            d.costs = weights.ageCosts(d.costs, 0);
            const points = (o) => Object.fromEntries(HemiElection.regimeField.standingTargets.map((k) => [k, num(obj(o)[k])]).filter(([, v]) => v).map(([k, v]) => [k, clamp(v, -30, 30)]));
            const saved = obj(d.regime);
            d.regime = { model: typeof saved.model === 'string' ? saved.model : '', days: Math.max(0, num(saved.days)), stock: points(saved.stock), states: Object.fromEntries(Object.entries(obj(saved.states)).filter(([k, v]) => k !== '__proto__' && Number.isFinite(v)).map(([k, v]) => [k, clamp(v, -1, 1)])), origin: Object.fromEntries(Object.entries(obj(saved.origin)).filter(([k, v]) => k !== '__proto__' && Number.isFinite(v)).map(([k, v]) => [k, clamp(v, -1.5, 1.5)])), sent: points(saved.sent) };
            d.groupHistory = arr(d.groupHistory).filter(e => e && typeof e.id === 'string' && typeof e.kind === 'string' && Number.isFinite(e.key)).slice(0, 40);
            d.past = arr(d.past).filter((x) => x && x.v);
            const ok = (l) => arr(l)
                .filter((k) => k && linkOf[k.link])
                .map((k) => ({ ...k, kids: ok(k.kids) }));
            d.feed = arr(d.feed)
                .filter((n) => n && n.from)
                .map((n) => ({ ...n, kids: ok(n.kids) }));
        },
        loaded() {
            seen = null;
            before = null;
            political = null;
            chain = [];
            setTimeout(() => {
                seen = look();
            }, 0);
        },
        need(path) {
            if (!path.startsWith('d/transition/leaders/') || !awake())
                return;
            const id = path.split('/')[3];
            const a = governance().groups.find(x => x.id === id && x.active);
            if (a)
                D().transition.leaders[id] ??= weights.leaderFor(D().transition, a);
        },
        changed(path, val, old, elm) {
            if (path.startsWith('d/transition/leaders/')) {
                const l = D().transition.leaders[path.split('/')[3]];
                if (l)
                    l.name = String(val || '').trim().slice(0, 60);
            }
            if (awake() && (path.startsWith('d/integrity/') || path === 'd/watchdog'))
                review();
            if (path.startsWith('d/groups/'))
                syncRelations();
            if (path !== 'u/tick')
                return;
            const id = elm.dataset.link;
            if (M.blocked('d/off'))
                return;
            if (val)
                delete D().off[id];
            else
                D().off[id] = true;
            M.touched = true;
            if (typeof noteStateTouched === 'function')
                noteStateTouched();
        }, // eslint-disable-line no-undef
        on: {
            rejectVote(id) {
                const b = D().ballots.find(x => x.id === id);
                if (!awake() || M.blocked('d/ballots') || b?.state !== 'open')
                    return false;
                politicalResponse(b, 'refused');
            },
            acceptVote(id) {
                const b = D().ballots.find(x => x.id === id);
                if (!awake() || M.blocked('d/ballots') || !['open', 'refused', 'protest'].includes(b?.state))
                    return false;
                politicalResponse(b, 'accepted');
            },
            sueVote(id) {
                const b = D().ballots.find(x => x.id === id);
                if (!awake() || M.blocked('d/ballots') || !['available', 'stayed'].includes(b?.review?.status))
                    return false;
                Object.assign(b.review, { status: 'hearing', days: 21 });
                ledger('election', 'hearing');
            },
            repeatVote(id) {
                const b = D().ballots.find(x => x.id === id);
                if (!awake() || M.blocked('d/ballots') || b?.review?.status !== 'voided')
                    return false;
                if (b.kind === 'local')
                    return window.PopVote.repeatLocal(b.config);
                simState.presElectionMode = b.config.mode;
                simState.presElectionChamberBasis = b.config.chamber;
                if (b.kind === 'pm')
                    runPmElection();
                else
                    runPresidentialElection();
            },
            succession() {
                if (!awake() || M.blocked('d/transition'))
                    return false;
                const s = D().transition;
                if (s.phase !== 'stable' || s.cooldown || !weights.contenders(s, governance()).length)
                    return false;
                Object.assign(s, { phase: 'contest', days: 30, incumbent: headName() });
                chronicle('contest');
            },
            replaceChief(id) {
                if (!awake() || M.blocked('d/transition'))
                    return false;
                const a = governance().groups.find(x => x.active && x.id === id);
                if (!a)
                    return false;
                rotate(a, 'removed');
            },
            prepareRepeat(id) {
                const r = currentPolls().find(r => r.id === id);
                if (!awake() || r?.review.status !== 'voided' || viewState.elecRunning)
                    return false;
                switchSubTab('vote', 'elecSettings');
                document.querySelectorAll('input[name="elecTarget"]').forEach(el => el.checked = el.value === r.chamberType);
                const by = document.getElementById('elecModeByElection');
                if (by)
                    by.checked = false;
                document.getElementById('elecModeDistrict').checked = r.review.mode !== 'proportional';
                document.getElementById('elecModeProportional').checked = r.review.mode !== 'district';
                onElecTargetChange();
                onElecModeChange();
            },
            recount(id) {
                const r = currentPolls().find(r => r.id === id);
                if (!awake() || M.blocked('d/integrity') || r?.review.status !== 'available')
                    return false;
                r.review.count = HemiElection.recountMandates(r);
            },
            petition(id) {
                const r = currentPolls().find(r => r.id === id);
                if (!awake() || M.blocked('d/integrity') || !r || !['available', 'stayed'].includes(r.review.status))
                    return false;
                Object.assign(r.review, { count: HemiElection.recountMandates(r), status: 'hearing', days: 21 });
                ledger('election', 'hearing');
            },
            audit(id) {
                if (!awake() || M.blocked('d/integrity') || !weights.agencies.includes(id))
                    return false;
                weights.auditOffice(D().integrity, id);
            },
            remedy(id) {
                if (!awake() || M.blocked('d/integrity') || !weights.agencies.includes(id))
                    return false;
                if (weights.remedyOffice(D().integrity, id)) {
                    if (id === 'election')
                        confidenceEvent('fixed');
                    ledger(id, 'fixed');
                }
            },
            patronage(id) {
                if (M.blocked('d/costs') || !awake())
                    return false;
                const x = appointments().find(a => a.id === id);
                if (!x || marked(x))
                    return false;
                intervention('patronage', P.nowKey(), JSON.stringify([x.id, x.name]));
            },
            bargain(value) {
                if (M.blocked('d/politics'))
                    return false;
                const [id, choice] = value.split(':');
                const a = governance()?.groups.find(x => x.id === id && x.active);
                const next = a && weights.negotiate(a, a.politics, choice);
                if (!next)
                    return false;
                applyPolitics(a, next);
            },
            turn() {
                D().on = true;
                HemiPlay.setOwn('flow', true);
            },
            power(v) {
                if (M.blocked('d/power'))
                    return false;
                D().power = +v;
            },
            disp() {
                M.showDisp();
                return false;
            },
            node(v) {
                M.ui.node = M.ui.node === v ? '' : v;
                M.ui.reading = false;
                M.ui.direction = null;
                M.render();
                const details = document.querySelector('#pvDispLinks .lk-two');
                if (details)
                    details.scrollTop = 0;
                return false;
            },
        },
        disp: { draw },
    });
    const D = () => M.D, L = M.L;
    HemiPlay.listen((id) => {
        if (id === 'flow' || id.startsWith('depth_'))
            M.render();
    });
    document.getElementById('pvDispLinks').addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && M.ui.reading) {
            e.stopPropagation();
            e.currentTarget.querySelector('[data-detail="expand"]')?.click();
            return;
        }
        if (e.key !== 'Enter' && e.key !== ' ')
            return;
        const n = e.target.closest('.lk-n, .lk-hub');
        if (!n)
            return;
        e.preventDefault();
        const v = n.dataset.v;
        M.def.on.node(v);
        const b = document.querySelector(`#pvDispLinks .lk-n[data-v="${v}"]`);
        if (b)
            b.focus({ preventScroll: true });
    });
    P.wrap('refreshUI', function (o, a) {
        const r = o.apply(this, a);
        scan();
        return r;
    });
    P.css(`.lk-row { padding: 8px 0; border-bottom: 1px solid var(--pv-line); display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: center; } .lk-row > .nw-dim { flex: 1 0 100%; } .lk-ck { cursor: pointer; } .lk-ar { display: inline-flex; gap: 6px; align-items: center; color: var(--pv-text); font-size: .84rem; } .lk-ar b { font-weight: 600; } .lk-ar i { font-style: normal; color: var(--pv-dim); }
        .lk-v { font-size: .78rem; font-variant-numeric: tabular-nums; color: var(--pv-dim); } .lk-v.up { color: #2f9e6a; } .lk-v.dn { color: #e5484d; } .lk-v small { color: var(--pv-dim); } html[data-theme-mode="light"] .lk-v.up { color: #1b7a4b; } html[data-theme-mode="light"] .lk-v.dn { color: #c2272d; }
        .lk-src { font-size: .72rem; color: var(--pv-dim); border: 1px solid var(--pv-line); padding: 1px 6px; margin-right: 4px; } .lk-tree, .lk-tree ul { list-style: none; margin: 0; padding: 0; } .lk-tree ul { margin: 6px 0 0 4px; padding-left: 14px; border-left: 2px solid var(--pv-line); } .lk-tree li { padding: 6px 0; } .lk-tree .lk-v { margin-left: 10px; } .lk-said { font-size: .78rem; color: var(--pv-text); }
        #pvDispLinks::before, #pvDispLinks::after { content: none; }
        #pvDispLinks { flex: 1 1 0; min-height: 0; overflow-anchor: none; }
        #pvDispLinks .lk-svg.lk-hidden { display:none; }
        #pvDispLinks .lk-details { flex:1 1 0; min-height:120px; display:flex; flex-direction:column; color:var(--pv-text); }
        .lk-controls { display:flex; flex-wrap:wrap; gap:4px; border-bottom:1px solid var(--pv-line); }
        #pvDispLinks .lk-controls button { cursor:pointer; font:inherit; font-size:.94rem; padding:7px 10px; background:transparent; border:0; border-radius:0; border-bottom:3px solid transparent; color:var(--pv-text); }
        #pvDispLinks [data-detail="out"] { --accent:var(--out); }
        #pvDispLinks [data-detail="in"] { --accent:var(--in); }
        #pvDispLinks .lk-controls [aria-pressed="true"] { border-color:var(--accent); color:var(--accent); }
        #pvDispLinks .lk-controls button:hover { background:var(--pv-line); }
        #pvDispLinks .lk-heading { align-items:center; flex:none; padding-bottom:6px; }
        #pvDispLinks .lk-heading h3 { border:0; padding:0; }
        #pvDispLinks .lk-heading [data-detail="expand"] { margin-left:auto; border:1px solid currentColor; color:var(--out); }
        #pvDispLinks .lk-heading button:disabled { opacity:.45; cursor:default; }
        #pvDispLinks .lk-two { min-height:0; overflow-y:auto; overscroll-behavior:contain; scrollbar-gutter:stable; }
        #pvDispLinks .lk-row { display:grid; grid-template-columns:minmax(7em,21%) 1fr; align-items:baseline; font-size:1rem; line-height:1.55; padding:10px 6px; overflow-wrap:anywhere; word-break:keep-all; }
        .lk-details[data-side="out"] strong { color:var(--out); }
        .lk-details[data-side="in"] strong { color:var(--in); }
        .lk-hub { cursor:pointer; }
        .lk-hub rect { fill:var(--lk-bg,#14181d); stroke:var(--out); stroke-width:2; }
        html[data-theme-family="modern"] .lk-hub rect { fill:var(--m-surface); }
        .lk-hub:focus-visible rect, .lk-hub:hover rect { stroke:var(--pv-text); }
        .lk-hub text,.lk-prompt { fill:var(--pv-text); font-family:inherit; font-size:15px; }
        .lk-hub .lk-clear { fill:var(--out); font-size:12px; }
        .lk-svg { width: 100%; height: 0; min-height: 0; flex: 1 1 0; display: block; }
        #pvDispLinks {
            --out: #61caff; --in: #ffc477; }
        html[data-theme-mode="light"] #pvDispLinks { --out: #0066ac; --in: #984600; }
        .lk-out { --ink: var(--out); }
        .lk-in { --ink: var(--in); }
        .lk-e { fill: none; stroke: var(--ink); }
        .lk-svg marker path { fill: var(--ink); }
        .lk-e.lk-in { stroke-dasharray: 7 3; }
        .lk-svg .lk-n.on rect { stroke: var(--out); }
        .lk-n { cursor: pointer; } .lk-n rect { fill: var(--lk-bg, #14181d); stroke: var(--pv-line); stroke-width: 1.5; } html[data-theme-family="modern"] .lk-n rect { fill: var(--m-surface); rx: 6px; } .lk-n text { fill: var(--pv-text); font-size: 13px; font-family: inherit; } .lk-n.on rect { stroke-width: 2.5; } .lk-n.off { opacity: .35; } .lk-n:hover rect, .lk-n:focus-visible rect { stroke: var(--pv-text); } .lk-n:focus { outline: none; }
`);
    M.api = { citizenScore, awake, purge, canPurge, erode, investigate, registerBallot, ballotBlocked, lastBallot, coupOutcome, personalRule, electionIncident, intervention, governance, regimeEffects, fieldState, rememberOrigin, syncRelations, LINKS, live, emit, scan, act, feed: () => D().feed, many };
})();
