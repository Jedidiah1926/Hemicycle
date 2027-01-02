// Generated from frontend/screens/features/foreign.jsx by npm run build.
// ===== 외교 · 국제경제 (체크리스트 18 ~ 21) — 세계 › 외교 · 무역 =====
// 계산은 모두 frontend/src/core/international(TypeScript)에 있고, 여기서는 게임의 다른 화면과 잇고 조작을 받는다.
//   세계(M.D.world)는 날짜가 처음 넘어가거나 이 탭을 열 때 국가 순위에서 한 번 만든다. 그 뒤 순위에서 고친 관계 · 점수만 따라간다.
//   경제로는 HemiForeign.economy()의 변화분 하나로만 넘긴다. 같은 충격을 GDP와 산업에 두 번 주지 않기 위해서다.
/* global i18n, showCustomAlert, showCustomConfirm */
(function () {
    'use strict';
    const P = window.HemiKit;
    if (!P)
        return;
    const { H, C, num, arr, obj, sum, clamp, r1, same } = P;
    const X = HemiElection.international;
    const VIEWS = ['relations', 'treaties', 'orgs', 'subjects', 'trade', 'supply', 'sanctions', 'record'];
    const fresh = () => ({ world: null, on: true, size: null, spent: 0, passed: { output: 0, prices: 0 }, bills: {}, seen: 0, log: [] });
    const D = () => M.D, W = () => M.D.world;
    let revision = 0;
    // ---- 다른 화면 읽기 ----
    const rows = () => window.HemiHistory?.ranking?.rows || [];
    const nameOf = (id) => {
        const r = rows().find((x) => same(x.id, id));
        if (r?.self || id === W()?.home)
            return document.getElementById('nationNameInput')?.value.trim() || i18n('sim.history.173');
        return r?.name || L('unknown');
    };
    const depth = () => HemiPlay.depth('diplomacy'), trades = () => HemiPlay.depth('economy');
    const auto = (id) => id !== W().home || depth() === 'auto';
    const homeStability = () => clamp(68 - num(P.mods.civil?.D?.tension, 0) * 0.35 + (P.appr() - 50) * 0.2 - (P.martial() ? 10 : 0));
    function homeProfile() {
        const e = window.HemiEconomy?.ready ? window.HemiEconomy.state : null, press = window.HemiMedia?.state?.press;
        const share = P.totalSeats('house') ? sum(P.rulers().map((p) => P.shareOf(p, 'house'))) : null;
        const out = {
            democracy: clamp(HemiRegime.rules().democracy + (num(press?.freedom, 50) - 50) * 0.25),
            approval: P.appr(), legislature: share,
            stability: homeStability(),
        };
        if (e) {
            const list = Object.values(e.dist || {}).filter((d) => d.gdp > 0 && d.ind), all = sum(list.map((d) => d.gdp)) || 1;
            if (list.length) {
                out.agri = (100 * sum(list.map((d) => d.gdp * d.ind[0]))) / all;
                out.manuf = (100 * sum(list.map((d) => d.gdp * d.ind[1]))) / all;
            }
            out.ideology = clamp((num(e.sys, 0.5) - 0.5) * 140, -100, 100);
            out.currency = num(e.nat.cur, 100);
            out.infra = clamp(num(e.assets?.infra, 50));
            out.military = clamp(50 + (num(e.spend?.army, 2.5) - 2.5) * 8);
        }
        return out;
    }
    function readHome() {
        const w = W(), c = w.countries[w.home];
        if (!c)
            return;
        Object.entries(homeProfile()).forEach(([k, v]) => {
            if (v == null || !Number.isFinite(v))
                return;
            c.profile[k] = Math.round(v * 100) / 100;
            c.estimated = c.estimated.filter((x) => x !== k);
        });
        const gdp = window.HemiEconomy?.ready ? num(window.HemiEconomy.state.nat.gdp) : 0;
        if (!(gdp > 0))
            return;
        // 이미 경제에 넘긴 충격은 빼고 잰다. 넣으면 같은 충격이 생산 능력까지 다시 줄인다
        const plain = gdp / Math.exp(D().passed.output / 100);
        if (!D().size)
            D().size = { gdp: plain, world: c.profile.gdp };
        else
            X.setSize(w, w.home, Math.max(0.01, (D().size.world * plain) / D().size.gdp));
    }
    // 세계지도의 영토로 자리와 이웃을 읽는다. 지도가 없으면 모르는 값(null)으로 둔다
    let mapKey = '';
    function readMap() {
        const S = window.HemiWorldMap?.state, w = W();
        const over = window.HemiGeography?.crossings() || [];
        const key = S ? S.preset.district.svgMap.shapes.length + '|' + over.join(';') + '|' + Object.entries(S.owners).map((x) => x.join(':')).join(',') : '';
        if (key === mapKey)
            return;
        mapKey = key;
        if (!S)
            return;
        const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), box = S.preset.district.svgMap.viewBox.split(' ').map(Number), area = {}, boxes = [];
        svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
        const made = S.preset.district.svgMap.shapes.filter((sh) => w.countries[S.owners[sh.key]]).map((sh) => {
            const n = document.createElementNS(ns, sh.tag || 'path');
            Object.entries(sh.attrs).forEach(([k, v]) => n.setAttribute(k, v));
            svg.appendChild(n);
            return [S.owners[sh.key], n];
        });
        document.body.appendChild(svg);
        made.forEach(([id, n]) => {
            const b = n.getBBox(), size = Math.max(1e-6, b.width * b.height), a = area[id] || (area[id] = { x: 0, y: 0, n: 0 });
            a.x += (b.x + b.width / 2) * size;
            a.y += (b.y + b.height / 2) * size;
            a.n += size;
            boxes.push([id, b.x, b.y, b.x + b.width, b.y + b.height]);
        });
        svg.remove();
        const near = {}, gap = Math.max(box[2], box[3]) / 400;
        boxes.sort((a, b) => a[1] - b[1]);
        for (let i = 0; i < boxes.length; i++)
            for (let j = i + 1; j < boxes.length && boxes[j][1] <= boxes[i][3] + gap; j++) {
                const a = boxes[i], b = boxes[j];
                if (a[0] === b[0] || b[2] > a[4] + gap || a[2] > b[4] + gap)
                    continue;
                (near[a[0]] ||= new Set()).add(b[0]);
                (near[b[0]] ||= new Set()).add(a[0]);
            }
        // 다리 · 해협 · 터널로 이어진 나라도 이웃이다
        over.forEach(([a, b]) => {
            if (!w.countries[a] || !w.countries[b])
                return;
            (near[a] ||= new Set()).add(b);
            (near[b] ||= new Set()).add(a);
        });
        const big = Math.max(box[2], box[3]);
        Object.entries(area).forEach(([id, a]) => {
            const c = w.countries[id];
            c.profile.x = clamp((a.x / a.n - box[0]) / big, 0, 1);
            c.profile.y = clamp((a.y / a.n - box[1]) / big, 0, 1);
            c.neighbors = [...(near[id] || [])];
        });
    }
    function world() {
        const list = rows();
        if (!D().on || !list.some((r) => r.self))
            return W();
        if (!W()) {
            D().world = X.createWorld({ seed: Math.floor(gameSession.random() * 2 ** 31), home: String(list.find((r) => r.self).id), countries: [] });
            X.syncRows(W(), list);
            readMap();
            readHome();
            X.openMarket(W());
            D().size = null;
            readHome();
            revision++;
        }
        else if (X.syncRows(W(), list))
            revision++;
        return W();
    }
    // ---- 다른 기능에 미치는 영향 ----
    const eventText = (e) => {
        const ref = W().treaties.find((t) => t.id === e.ref) || W().organizations.find((o) => o.id === e.ref);
        const what = !ref ? '' : ref.clauses ? treatyName(ref) : orgName(ref);
        const d = e.kind === 'action' ? L('a_' + e.detail) : e.kind === 'org' ? (e.detail ? L('m_' + e.detail) : '') : e.kind === 'dependency' && e.detail
            ? L(e.how === 'interfere' ? 'r_' + e.detail : 'demand_' + e.detail) : '';
        return L('e_' + e.kind + '_' + (e.kind === 'incident' ? 'x' : e.how), { a: nameOf(e.actor), b: nameOf(e.target), what, d: e.kind === 'incident' ? L('i_' + e.how) : d });
    };
    const MAJOR = ['treaty:force', 'treaty:breached', 'treaty:unratified', 'sanction:imposed', 'sanction:lifted', 'dependency:declared', 'dependency:peaceful', 'dependency:released'];
    function tell(events, quiet) {
        const w = W();
        events.forEach((e) => {
            if (![e.actor, e.target, e.bearer].includes(w.home))
                return;
            const mine = (e.bearer ?? e.actor) === w.home ? obj(e.impact) : {}, major = MAJOR.includes(e.kind + ':' + e.how), title = eventText(e);
            if (mine.opposition) {
                const p = P.partyRef('opposition');
                if (p && !P.isGov(p))
                    P.addProb(p.id, mine.opposition * 0.3);
            }
            M.log('event', title, '', { how: e.kind + ':' + e.how, major, ...mine });
            if (major)
                window.HemiHistory?.record(title);
        });
        if (events.length && !quiet)
            revision++;
    }
    function month() {
        const w = W();
        readHome();
        const out = X.advance(w, { auto });
        tell(out);
        // 제재를 받는 동안의 결집만 지지율로 옮긴다. 생활고는 경제의 성장 · 물가를 거쳐 이미 반영된다
        const rally = X.politicalEffect(w, w.home, 0).rally;
        if (rally > 0.05)
            P.addAppr(r1(rally * 0.3));
        if (depth() === 'auto')
            askParliament();
    }
    const economy = (dt) => (W() && D().on ? X.economyInput(W(), D().passed, dt) : null);
    window.HemiForeign = {
        get revision() {
            return revision;
        },
        get world() {
            return W();
        },
        economy,
        cost: (dt) => (W() && D().on ? X.budgetCost(W(), D().spent, dt) : 0),
        afterTurn(dt) {
            const e = economy(dt);
            if (!e)
                return;
            D().passed = { output: e.output, prices: e.prices };
            D().spent = 0;
            revision++;
        },
        // 순위의 관계 칸은 그대로 두고, 지금 외교 상태를 덧씌운 사본을 준다 (외부 권력집단이 읽는다)
        rows: () => (W() && D().on ? X.labelledRows(W(), rows()) : rows()),
        war: () => (world() ? X.warView(W()) : null),
        advance: (months) => {
            if (!world())
                return;
            for (let i = 0; i < months; i++)
                month();
            M.render();
        },
        absorb,
        // 정변으로 민주성이 떨어진 만큼 민주국들의 신뢰가 깎인다 (js/features/links.js). 평균 변화를 돌려준다
        democracy: () => homeProfile().democracy,
        coup(before) {
            if (!W() || !D().on || !Number.isFinite(before))
                return 0;
            const change = X.coupReaction(W(), W().home, before - homeProfile().democracy);
            readHome();
            revision++;
            return r1(change);
        },
        // 불공정 획정 · 확인된 선거 부정처럼 민주주의 평가를 깎는 일 (js/features/districting.js). fall은 정변의 민주성 하락과 같은 눈금
        censure(fall) {
            if (!W() || !D().on || !(fall > 0))
                return 0;
            const change = X.coupReaction(W(), W().home, Math.min(50, fall));
            revision++;
            return r1(change);
        },
    };
    // ---- 비준 — 기존 의회의 법안과 표결을 쓴다 ----
    const treatyName = (t) => t.name || L('t_' + t.kind);
    const upper = (v) => v.charAt(0).toUpperCase() + v.slice(1);
    const orgName = (o) => o.name || L('o_' + o.kind);
    const homeStep = (t) => X.nextStep(t, W().home);
    function submit(t) {
        const step = homeStep(t);
        if (step !== 'legislature' && step !== 'super')
            return;
        const old = P.billOf(D().bills[t.id]);
        if (old && old.pv && !old.pv.done)
            return toast(L('billOpen'));
        const list = t.parties.filter((p) => p !== W().home).map(nameOf).join(', ');
        const b = P.bill('foreign', 'treaty', { id: t.id, step }, {
            title: L('billTitle', { what: treatyName(t), who: list }),
            content: L('billText', { who: list, list: t.clauses.map((c) => L('c_' + c)).join(', '), term: t.term ? L('months', { n: t.term }) : L('noTerm') }),
            threshold: step === 'super' ? 2 / 3 : 1 / 2,
        });
        D().bills[t.id] = b.id;
    }
    // 최소 단계 — 의회 법안을 만들지 않고 지금 의석과 지지로 비준 결과를 정한다 (advanceTreaties가 처리)
    function askParliament() {
        W().treaties.forEach((t) => {
            const open = P.billOf(D().bills[t.id]);
            if (open && open.pv && !open.pv.done && !homeStep(t))
                open.pv.done = true;
        });
    }
    function decide(t, pass) {
        const out = [], step = homeStep(t);
        if (!step)
            return;
        X.ratify(W(), t, W().home, step, pass, out);
        tell(out);
    }
    function plebiscite(t) {
        const { referendumArea, referendumResult } = HemiElection.opinion;
        const list = P.realParties().filter((p) => p.status !== 'banned'), all = sum(list.map((p) => P.probOf(p, 'house'))) || 1, value = X.appraise(W(), t, W().home).value;
        const stances = Object.fromEntries(list.map((p) => [p.id, P.isGov(p) ? 'yes' : value > 0.8 ? 'neutral' : 'no']));
        const ref = { stances, turnout: 60, quorumOn: false, quorum: 0 };
        const area = referendumArea(ref, { key: null, name: '', electorate: Math.round(P.nationPop() * 0.8) }, Object.fromEntries(list.map((p) => [p.id, P.probOf(p, 'house') / all])), gameSession.random);
        const r = referendumResult(ref, [area]);
        toast(L('refResult', { yes: r1((100 * r.yes) / Math.max(1, r.voters)) }));
        decide(t, r.passed);
    }
    // ---- 조작 ----
    const toast = (t) => {
        P.toast(t);
        return false;
    };
    const at = () => (W().countries[M.ui.at] && M.ui.at !== W().home ? M.ui.at : (M.ui.at = others()[0] || ''));
    const others = () => {
        const w = W(), list = X.partners(w, w.home).map((p) => p.id);
        return [...new Set([...X.salient(w, w.home, 30), ...list, ...Object.keys(w.countries)])].filter((id) => id !== w.home && w.countries[id]);
    };
    const options = (list = others(), blank) => [...(blank ? [['', blank]] : []), ...list.map((id) => [id, nameOf(id)])];
    const full = () => depth() === 'full', rare = () => depth() === 'auto';
    const spend = (cost) => {
        D().spent = r1(D().spent * 1000 + cost * 1000) / 1000;
    };
    const waiting = (id, goal) => (W().relations[W().home + '>' + goal]?.events || []).some((e) => e.by === W().home && e.kind.split(':')[0] === id && W().month - e.month < 2);
    function act(id) {
        const w = W(), goal = at(), out = [];
        if (waiting(id, goal))
            return toast(L('wait'));
        const r = X.perform(w, id, w.home, goal, M.ui.third || undefined, out);
        if (!r.ok)
            return toast(L('no_' + r.reason));
        spend(r.cost);
        tell(out);
        toast(L(r.accepted ? 'accepted' : 'refused', { b: nameOf(goal), d: L('a_' + id) }));
    }
    const treaty = (id) => W().treaties.find((t) => t.id === id);
    const org = () => W().organizations.find((o) => o.id === M.ui.org) || W().organizations[0] || null;
    const linkBy = (id) => W().dependencies.find((d) => d.id === id);
    function absorb(from, into) {
        // 순위의 나라와 지도의 영토도 함께 옮긴다. 그래야 다음에 읽을 때 되살아나지 않는다
        const w = W(), owners = window.HemiWorldMap?.state?.owners;
        if (!X.mergeCountries(w, from, into))
            return false;
        if (owners)
            Object.keys(owners).forEach((k) => {
                if (owners[k] === from)
                    owners[k] = into;
            });
        const R = window.HemiHistory.ranking, a = R.rows.find((r) => same(r.id, from)), b = R.rows.find((r) => same(r.id, into));
        if (a && b) {
            b.score = Math.min(999, Math.round(Math.sqrt((num(a.score) || 0) ** 2 + (num(b.score) || 0) ** 2)));
            w.synced[into] = { score: num(b.score), relation: b.relation || '', bloc: b.bloc || '' };
        }
        R.rows = R.rows.filter((r) => !same(r.id, from));
        if (into === w.home)
            D().size = null;
        return true;
    }
    const draftOf = (k, make) => M.ui[k] || (M.ui[k] = make());
    const newTreaty = () => ({ kind: 'trade', parties: { [at()]: true }, term: X.treatyKinds.trade.term, renew: true, name: '', clauses: {}, good: 'oil', share: 15, from: '' });
    const newOrg = () => ({ kind: 'regional', name: '', invite: {} });
    const newMotion = () => ({ kind: 'statement', target: '', value: '', type: 'arms', level: 60, title: '' });
    const newSanction = () => ({ target: at(), types: { arms: true }, level: 60, good: 'oil', months: 0 });
    const measures = (s) => Object.keys(s.types).filter((k) => s.types[k]).map((type) => ({ type, level: num(s.level, 60, 1, 100), ...(type === 'embargo' ? { good: s.good } : {}) }));
    const on = {
        turn() {
            D().on = !D().on;
            revision++;
        },
        pick(v) {
            if (v === W().home)
                return false;
            M.ui.at = v;
            M.render();
            return false;
        },
        act,
        disp() {
            M.showDisp();
            return false;
        },
        propose() {
            const w = W(), d = draftOf('treaty', newTreaty), out = [], list = Object.keys(d.parties).filter((k) => d.parties[k] && w.countries[k]);
            const clauses = d.kind === 'custom' ? Object.keys(d.clauses).filter((k) => d.clauses[k]) : [];
            const r = X.propose(w, w.home, [w.home, ...list], d.kind, {
                name: d.name, clauses, term: d.term, renewable: d.renew,
                supply: { from: d.from || list[0], to: d.from === w.home ? list[0] : w.home, good: d.good, share: d.share },
            }, out);
            if (!r.ok)
                return toast(L('no_' + r.reason));
            tell(out);
            M.ui.pact = r.treaty.id;
            M.ui.treaty = null;
        },
        open(v) {
            M.ui.pact = v;
            M.render();
            return false;
        },
        agree(v) {
            X.agree(treaty(v), W().home);
        },
        reject(v) {
            const out = [];
            X.reject(W(), treaty(v), W().home, 'rejected', out);
            tell(out);
        },
        cut(v) {
            const [id, clause] = v.split('|'), t = treaty(id), out = [];
            if (!X.amend(W(), t, W().home, { clauses: t.clauses.filter((c) => c !== clause) }, out))
                return false;
            tell(out);
        },
        shorten(v) {
            const out = [];
            X.amend(W(), treaty(v), W().home, { term: 60 }, out);
            tell(out);
        },
        sign(v) {
            const out = [];
            X.sign(W(), treaty(v), W().home, out);
            tell(out);
            if (homeStep(treaty(v)))
                toast(L('nowRatify'));
        },
        submit(v) {
            return submit(treaty(v));
        },
        ratify(v) {
            decide(treaty(v), true);
        },
        decline(v) {
            decide(treaty(v), false);
        },
        plebiscite(v) {
            plebiscite(treaty(v));
        },
        endTreaty(v) {
            showCustomConfirm(L('endAsk', { what: treatyName(treaty(v)) }), () => {
                const out = [];
                X.terminate(W(), treaty(v), W().home, out);
                tell(out);
                M.done();
            });
            return false;
        },
        breach(v) {
            showCustomConfirm(L('breachAsk', { what: treatyName(treaty(v)) }), () => {
                const out = [];
                X.breach(W(), treaty(v), W().home, out);
                tell(out);
                M.done();
            });
            return false;
        },
        forgive(v) {
            const out = [];
            X.forgive(W(), treaty(v), out);
            tell(out);
        },
        renew(v) {
            const t = treaty(v), k = 'end:' + W().home;
            if (t.signed[k])
                delete t.signed[k];
            else
                t.signed[k] = true;
        },
        found() {
            const d = draftOf('found', newOrg), w = W(), out = [];
            // 초청을 받은 나라는 저마다 이해를 따져 들어온다
            const probe = { join: { democracy: 0, trust: 0 }, members: {}, policies: [] };
            const invite = Object.keys(d.invite).filter((id) => d.invite[id] && w.countries[id] && X.position(w, probe, { kind: 'policy', proposer: w.home, target: '' }, id) > 0.2);
            const o = X.found(w, w.home, d.kind, { name: d.name.trim(), invite }, out);
            tell(out);
            M.ui.org = o.id;
            M.ui.found = null;
            toast(L('foundDone', { n: invite.length }));
        },
        pickOrg(v) {
            M.ui.org = v;
            M.ui.res = '';
            M.render();
            return false;
        },
        join() {
            const o = org(), w = W(), no = X.joinError(w, o, w.home);
            if (no)
                return toast(L('no_' + no));
            if (!X.motion(w, o, w.home, { kind: 'admit', target: w.home }))
                return toast(L('motionOpen'));
            toast(L('applied'));
        },
        leave() {
            showCustomConfirm(L('leaveAsk', { what: orgName(org()) }), () => {
                const out = [];
                X.leave(W(), org(), W().home, out);
                tell(out);
                M.done();
            });
            return false;
        },
        motion() {
            const o = org(), d = draftOf('motion', newMotion);
            const needs = ['admit', 'suspend', 'restore', 'expel', 'sanction', 'lift', 'chair'].includes(d.kind);
            const r = X.motion(W(), o, W().home, {
                kind: d.kind, title: d.title.trim(), target: needs ? d.target || at() : '',
                value: d.kind === 'policy' ? d.value || 'tariff' : d.kind === 'budget' ? String(d.level / 100) : '',
                measures: d.kind === 'sanction' ? [{ type: d.type, level: num(d.level, 60, 1, 100) }] : [],
            });
            if (!r)
                return toast(L('motionBad'));
            M.ui.res = r.id;
        },
        vote(v) {
            const [id, how] = v.split('|'), o = org();
            X.cast(o, o.resolutions.find((r) => r.id === id), W().home, how);
        },
        showRes(v) {
            M.ui.res = v;
            M.render();
            return false;
        },
        answer(v) {
            const [id, how] = v.split('|'), out = [];
            X.answer(W(), linkBy(id), how, out);
            tell(out);
        },
        right(v) {
            const [id, k, way] = v.split('|'), d = linkBy(id), out = [];
            if (way === 'up') {
                X.setRight(d, k, d.rights[k] + 15);
                X.shift(W(), d.subject, d.lord, { trust: 3, affinity: 3 });
                d.independence = clamp(d.independence - 3);
            }
            else
                X.interfere(W(), d, k, out);
            tell(out);
        },
        release(v) {
            const out = [];
            X.sever(W(), linkBy(v), 'released', out);
            tell(out);
        },
        demand(v) {
            const [id, how] = v.split('|'), d = linkBy(id);
            d.demand = how;
            toast(L('demanded'));
        },
        declare(v) {
            showCustomConfirm(L('declareAsk'), () => {
                const out = [];
                X.sever(W(), linkBy(v), 'declared', out);
                tell(out);
                M.done();
            });
            return false;
        },
        offerLink() {
            const w = W(), goal = at(), kind = M.ui.kind || 'associated';
            const error = X.linkError(w, w.home, goal);
            if (error)
                return toast(L('no_' + error));
            // 상대가 받아들여야 한다. 위협을 크게 느끼고 우리를 믿을수록 보호를 바란다
            const r = X.relation(w, goal, w.home), danger = Math.max(0, ...Object.keys(w.countries).filter((k) => k !== goal && k !== w.home).map((k) => w.relations[goal + '>' + k]?.threat || 0)), free = X.kinds[kind][0].reduce((n, v) => n + v, 0) / 10;
            const p = X.logistic(-5.2 + (r.trust - 45) / 14 + r.affinity / 40 + (danger - 45) / 22 + (free - 60) / 18);
            const yes = gameSession.random() < p;
            X.shift(w, goal, w.home, yes ? { trust: 4 } : { trust: -4, affinity: -6 });
            if (yes)
                X.link(w, w.home, goal, kind);
            toast(L(yes ? 'accepted' : 'refused', { b: nameOf(goal), d: L('k_' + kind) }));
        },
        union(v) {
            const w = W(), p = X.unionChance(w, w.home, v).p;
            showCustomConfirm(L('unionAsk', { b: nameOf(v), p: Math.round(p * 100) }), () => {
                if (gameSession.random() < p) {
                    const n = nameOf(v);
                    absorb(v, w.home);
                    M.log('event', L('unionDone', { b: n }), '', { how: 'dependency:union', major: true, approval: 3 });
                    window.HemiHistory?.record(L('unionDone', { b: n }));
                    refreshUI();
                }
                else {
                    X.shift(w, v, w.home, { trust: -5, affinity: -6 });
                    toast(L('refused', { b: nameOf(v), d: L('union') }));
                }
                M.done();
            });
            return false;
        },
        impose() {
            const s = draftOf('sanction', newSanction), w = W(), out = [], list = measures(s);
            if (!list.length)
                return toast(L('no_measures'));
            const r = X.impose(w, [w.home], s.target, list, { until: s.months ? w.month + num(s.months) : null }, out);
            if (!r)
                return toast(L('no_sanction'));
            tell(out);
            M.ui.trial = null;
        },
        lift(v) {
            const out = [];
            X.lift(W(), W().sanctions.find((s) => s.id === v), W().home, out);
            tell(out);
        },
        estimate() {
            const s = draftOf('sanction', newSanction), list = measures(s);
            if (!list.length)
                return toast(L('no_measures'));
            M.ui.trial = { target: s.target, rows: X.estimate(W(), [W().home], s.target, list, 12) };
            M.showDisp();
            M.render();
            return false;
        },
        good(v) {
            M.ui.good = v;
            M.render();
            return false;
        },
        addGood() {
            const g = draftOf('goods', () => P.copy({ list: W().goods, io: W().inputs }));
            let n = 1;
            while (g.list.some((x) => x.id === 'x' + n))
                n++;
            g.list.push(X.cleanGood({ id: 'x' + n, name: L('newGood'), final: 1 }));
            M.ui.edit = 'x' + n;
            M.render();
            return false;
        },
        dropGood(v) {
            const g = M.ui.goods;
            if (g.list.length < 2)
                return false;
            g.list = g.list.filter((x) => x.id !== v);
            delete g.io[v];
            Object.values(g.io).forEach((r) => delete r[v]);
            M.ui.edit = g.list[0].id;
            M.render();
            return false;
        },
        saveGoods() {
            const g = M.ui.goods;
            if (!X.setGoods(W(), g.list, g.io))
                return toast(L('no_goods'));
            D().passed = { output: 0, prices: 0 };
            M.ui.goods = null;
            revision++;
        },
        dropGoods() {
            M.ui.goods = null;
            M.render();
            return false;
        },
        more() {
            M.ui.n = (M.ui.n || 40) + 80;
            M.render();
            return false;
        },
    };
    // ---- 왼쪽 화면 ----
    const n1 = (v) => (Math.abs(v) < 0.05 ? '0' : r1(v).toLocaleString());
    const goodName = (g) => (typeof g === 'string' ? goodName(W().goods.find((x) => x.id === g) || { id: g }) : g.name || L('g_' + g.id));
    const pick = (label, list) => H.sel('u/at', at(), options(list), label || L('country'));
    const boardBtn = () => H.btn('disp', L('board'), 'nw-primary');
    const estimated = (c) => (c.estimated.length ? H.dim(L('estimated', { n: c.estimated.length })) : null);
    const TRAITS = ['democracy', 'stability', 'approval', 'legislature', 'ideology', 'percapita', 'population', 'manuf', 'agri', 'resources', 'openness', 'military', 'infra'];
    const view = {
        relations() {
            const w = W(), id = at();
            if (!id)
                return H.empty(L('noCountry'));
            const mine = X.relation(w, w.home, id), back = X.relation(w, id, w.home), s = X.status(w, w.home, id), c = w.countries[id], list = X.actionIds.map((k) => [k, X.obstacle(w, k, w.home, id, M.ui.third)]);
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    pick(),
                    boardBtn())),
                HemiGameUI.jsx("div", { className: 'nw-row' },
                    HemiGameUI.jsx("b", null, nameOf(id)),
                    H.badge(L('s_' + (s || 'normal')), s === 'war' || s === 'hostile' ? 'bad' : s === 'ally' ? 'good' : ''),
                    !mine.recognized || !back.recognized ? H.badge(L('unrecognized'), 'bad') : null,
                    mine.severed || back.severed ? H.badge(L('severed'), 'bad') : null,
                    mine.embassy ? H.badge(L('embassy')) : null),
                H.table([L('measure'), L('toUs'), L('toThem')], ['trust', 'affinity', 'threat', 'tension', 'influence', 'credit'].map((k) => [L('d_' + k), Math.round(back[k]), Math.round(mine[k])])
                    .concat([[L('d_dependence'), Math.round(X.dependence(w, id, w.home)), Math.round(X.dependence(w, w.home, id))]])),
                rare() ? H.dim(L('autoNote')) : H.sec(L('actions'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    full() ? H.sel('u/third', M.ui.third || '', options(others().filter((x) => x !== id), L('thirdNone')), L('third')) : null,
                    HemiGameUI.jsx("div", { className: 'fx-acts' }, list.filter(([k]) => full() || !['mediate', 'arms', 'unrecognize', 'closeEmbassy'].includes(k)).map(([k, no]) => (HemiGameUI.jsx("button", { key: k, type: 'button', className: 'nw-btn', "data-a": 'act', "data-v": k, disabled: !!no || waiting(k, id), title: no ? L('no_' + no) : L('actTip', { p: Math.round(100 * X.response(w, k, w.home, id).p), c: X.actions[k].cost }) },
                        HemiGameUI.jsx("span", null, L('a_' + k)),
                        HemiGameUI.jsx("small", null, no ? '—' : X.actions[k].kind === 'free' ? L('free') : Math.round(100 * X.response(w, k, w.home, id).p) + '%')))))), L('actionsHint')),
                HemiGameUI.jsx("details", { className: 'pp-card pvk-card', "data-k": 'state' },
                    HemiGameUI.jsx("summary", null, L('stateT', { a: nameOf(id) })),
                    estimated(c),
                    H.dim(L('stateHint')),
                    H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        TRAITS.map((k) => H.num(`d/world/countries/${id}/profile/${k}`, r1(c.profile[k] ?? X.neutral[k]), X.limits[k][0], X.limits[k][1], 0.1, L('p_' + k))),
                        H.num(`d/world/countries/${id}/profile/gdp`, r1(c.profile.gdp), 0.1, 100000, 0.1, L('p_gdp')))),
                    H.sel(`u/rule`, (c.ratify || []).join('+'), RULES().map(([k]) => [k, k ? k.split('+').map((x) => L('step_' + x)).join(' + ') : L('ruleAuto')]), L('rule'))),
                ownRule(),
                mine.events.length ? H.sec(L('history'), mine.events.slice(0, 8).map((e, i) => (HemiGameUI.jsx("div", { key: i, className: 'nw-dim' },
                    L(w.month > e.month ? 'ago' : 'now', { n: w.month - e.month }),
                    " \u00B7 ",
                    relEvent(e.kind))))) : null));
        },
        treaties() {
            const w = W(), d = draftOf('treaty', newTreaty), mine = w.treaties.filter((t) => t.parties.includes(w.home)).slice().reverse(), now = mine.filter((t) => ['negotiating', 'agreed', 'ratifying', 'breached'].includes(t.stage)), live = mine.filter((t) => t.stage === 'force'), past = mine.filter((t) => ['rejected', 'terminated', 'expired'].includes(t.stage));
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.row(boardBtn()),
                now.map(treatyCard),
                live.length ? H.sec(L('inForce', { n: live.length }), live.map(treatyCard)) : now.length ? null : H.empty(L('noTreaty')),
                rare() ? H.dim(L('autoNote')) : (HemiGameUI.jsx("details", { className: 'pp-card pvk-card', "data-k": 'propose' },
                    HemiGameUI.jsx("summary", null, L('newTreaty')),
                    H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        H.sel('u/treaty/kind', d.kind, X.treatyKindIds.map((k) => [k, upper(L('t_' + k))]), L('kind')),
                        H.num('u/treaty/term', d.term, 0, 1200, 12, L('term'), L('monthU')),
                        H.txt('u/treaty/name', d.name, L('nameOpt'), upper(L('t_' + d.kind))))),
                    H.check('u/treaty/renew', d.renew, L('renewable')),
                    d.kind === 'custom' ? HemiGameUI.jsx("div", { className: 'fx-checks' }, X.clauseIds.map((c) => H.check('u/treaty/clauses/' + c, d.clauses[c], L('c_' + c)))) : null,
                    d.kind === 'resource' || d.clauses.supply ? H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        H.sel('u/treaty/good', d.good, w.goods.map((g) => [g.id, goodName(g)]), L('good')),
                        H.num('u/treaty/share', d.share, 1, 60, 1, L('share'), '%'),
                        H.sel('u/treaty/from', d.from, [['', L('themSell')], [w.home, L('weSell')]], L('direction')))) : null,
                    HemiGameUI.jsx("details", { "data-k": 'parties', open: Object.values(d.parties).filter(Boolean).length > 1 },
                        HemiGameUI.jsx("summary", null,
                            L('parties'),
                            ": ",
                            Object.keys(d.parties).filter((k) => d.parties[k] && w.countries[k]).map(nameOf).join(', ') || '—'),
                        HemiGameUI.jsx("div", { className: 'fx-checks fx-long' }, others().map((id) => H.check('u/treaty/parties/' + id, d.parties[id], nameOf(id))))),
                    chances(d),
                    H.btn('propose', L('propose'), 'nw-primary'))),
                past.length ? (HemiGameUI.jsx("details", { className: 'pp-card pvk-card', "data-k": 'past' },
                    HemiGameUI.jsx("summary", null, L('pastTreaties', { n: past.length })),
                    past.slice(0, 20).map((t) => HemiGameUI.jsx("div", { key: t.id, className: 'nw-dim' },
                        upper(treatyName(t)),
                        " \u00B7 ",
                        t.parties.map(nameOf).join(', '),
                        " \u00B7 ",
                        L('st_' + t.stage))))) : null));
        },
        orgs() {
            const w = W(), o = org(), d = draftOf('found', newOrg);
            const make = rare() ? null : (HemiGameUI.jsx("details", { className: 'pp-card pvk-card', "data-k": 'found', open: !o },
                HemiGameUI.jsx("summary", null, L('foundT')),
                H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.sel('u/found/kind', d.kind, X.orgKindIds.map((k) => [k, L('o_' + k)]), L('kind')),
                    H.txt('u/found/name', d.name, L('name'), L('o_' + d.kind)))),
                H.dim(L('inviteHint')),
                HemiGameUI.jsx("div", { className: 'fx-checks fx-long' }, others().map((id) => H.check('u/found/invite/' + id, d.invite[id], nameOf(id)))),
                H.btn('found', L('foundBtn'), 'nw-primary')));
            if (!o)
                return HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.dim(L('noOrg')),
                    make);
            const me = X.memberStatus(o, w.home), m = draftOf('motion', newMotion), open = o.resolutions.filter((r) => !r.result);
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.sel('u/org', o.id, w.organizations.map((x) => [x.id, orgName(x)]), L('v_orgs')),
                    boardBtn())),
                H.stat([[L('membersT'), Object.keys(o.members).length], [L('chair'), o.chair ? nameOf(o.chair) : '—'], [L('dues'), o.dues + '%', L('ofGdp')]]),
                HemiGameUI.jsx("div", { className: 'nw-row' },
                    H.badge(L('o_' + o.kind)),
                    H.badge(L('ps_' + o.pass)),
                    H.badge(L('wt_' + o.weight)),
                    o.veto ? H.badge(L('veto')) : null,
                    o.policies.map((c) => H.badge(L('c_' + c)))),
                o.purpose || o.charter ? HemiGameUI.jsx("div", { className: 'pvk-quote' },
                    o.purpose,
                    o.charter ? '\n' + o.charter : '') : null,
                HemiGameUI.jsx("div", { className: 'nw-row' },
                    HemiGameUI.jsx("b", null, L('weAre')),
                    " ",
                    me ? H.badge(L('ms_' + me), me === 'suspended' ? 'bad' : 'good') : H.badge(L('ms_none')),
                    rare() ? null : me ? H.btn('leave', L('leave')) : H.btn('join', L('join'), 'nw-primary', null, !!X.joinError(w, o, w.home))),
                open.length ? H.sec(L('agenda'), open.map((r) => resolution(o, r))) : null,
                me === 'full' && !rare() ? (HemiGameUI.jsx("details", { className: 'pp-card pvk-card', "data-k": 'motion' },
                    HemiGameUI.jsx("summary", null, L('motionT')),
                    H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        H.sel('u/motion/kind', m.kind, X.resolutionKinds.map((k) => [k, L('m_' + k)]), L('kind')),
                        !['statement', 'budget', 'policy'].includes(m.kind) ? H.sel('u/motion/target', m.target || at(), options(), L('target')) : null,
                        m.kind === 'policy' ? H.sel('u/motion/value', m.value || 'tariff', X.clauseIds.filter((c) => !['supply', 'peace', 'border'].includes(c)).map((c) => [c, L('c_' + c)]), L('m_policy')) : null,
                        m.kind === 'sanction' ? H.sel('u/motion/type', m.type, X.measureIds.filter((k) => k !== 'embargo').map((k) => [k, L('x_' + k)]), L('measureX')) : null,
                        ['sanction', 'budget'].includes(m.kind) ? H.num('u/motion/level', m.level, 0, 100, 1, m.kind === 'budget' ? L('duesPermille') : L('level')) : null,
                        H.txt('u/motion/title', m.title, L('titleT'), L('m_' + m.kind)))),
                    H.btn('motion', L('motionBtn'), 'nw-primary'))) : null,
                full() ? charter(o) : null,
                o.resolutions.some((r) => r.result) ? H.sec(L('decided'), o.resolutions.filter((r) => r.result).slice(0, 10).map((r) => resolution(o, r))) : null,
                make));
        },
        subjects() {
            const w = W(), up = w.dependencies.find((d) => d.subject === w.home), down = w.dependencies.filter((d) => d.lord === w.home), id = at();
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.row(boardBtn()),
                up ? linkCard(up) : null,
                down.map(linkCard),
                !up && !down.length ? H.empty(L('noLink')) : null,
                rare() ? H.dim(L('autoNote')) : (HemiGameUI.jsx("details", { className: 'pp-card pvk-card', "data-k": 'offer' },
                    HemiGameUI.jsx("summary", null, L('offerT')),
                    H.dim(L('offerHint')),
                    H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        pick(),
                        H.sel('u/kind', M.ui.kind || 'associated', X.kindIds.map((k) => [k, L('k_' + k)]), L('kind')))),
                    H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        H.btn('offerLink', L('offerBtn'), 'nw-primary', null, !!X.linkError(w, w.home, id)),
                        full() && id ? H.btn('union', L('unionBtn', { b: nameOf(id), p: Math.round(100 * X.unionChance(w, w.home, id).p) }), '', id) : null)))),
                full() ? (HemiGameUI.jsx("details", { className: 'pp-card pvk-card', "data-k": 'elsewhere' },
                    HemiGameUI.jsx("summary", null, L('elsewhere', { n: w.dependencies.length - down.length - (up ? 1 : 0) })),
                    w.dependencies.filter((d) => ![d.lord, d.subject].includes(w.home)).map((d) => HemiGameUI.jsx("div", { key: d.id, className: 'nw-dim' },
                        nameOf(d.lord),
                        " \u2192 ",
                        nameOf(d.subject),
                        " \u00B7 ",
                        d.label || L('k_' + d.kind))))) : null));
        },
        trade() {
            const w = W(), c = X.conditions(w, w.home), me = w.countries[w.home], list = X.partners(w, w.home).slice(0, 12), all = sum(X.partners(w, w.home).map((p) => p.total)) || 1, year = me.profile.gdp / 12;
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.sel('u/good', M.ui.good || '', [['', L('allGoods')], ...w.goods.map((g) => [g.id, goodName(g)])], L('good')),
                    boardBtn())),
                H.stat([[L('exportsT'), n1((100 * sum(list.map((p) => p.exports))) / year) + '%', L('ofGdp')], [L('importsT'), n1((100 * sum(list.map((p) => p.imports))) / year) + '%', L('ofGdp')], [L('outputGap'), n1(c.output) + '%'], [L('priceGap'), n1(c.prices) + '%']]),
                H.dim(L('tradeHint')),
                H.table([L('country'), L('exportsT'), L('importsT'), L('shareT'), L('d_dependence')], list.map((p) => [
                    HemiGameUI.jsx("button", { type: 'button', className: 'fx-link', "data-a": 'pick', "data-v": p.id }, nameOf(p.id)),
                    n1((100 * p.exports) / all) + '%', n1((100 * p.imports) / all) + '%', n1((100 * p.total) / all) + '%', Math.round(X.dependence(w, w.home, p.id))
                ])),
                trades() === 'auto' ? H.dim(L('econAuto')) : H.sec(L('policy'), HemiGameUI.jsx(HemiGameUI.Fragment, null, H.slide(`d/world/countries/${w.home}/tariff`, L('tariff'), me.tariff, L('tariffHint'), 0, 50, '%')))));
        },
        supply() {
            const w = W(), me = w.countries[w.home], list = w.goods.map((g) => ({ g, r: X.supplyRisk(w, w.home, g.id) })).filter((x) => x.r).sort((a, b) => b.r.risk - a.r.risk), lack = list.filter((x) => x.r.unmet > 2);
            if (M.ui.goods)
                return goodsEditor();
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.sel('u/good', M.ui.good || '', [['', L('allGoods')], ...w.goods.map((g) => [g.id, goodName(g)])], L('good')),
                    boardBtn())),
                lack.length ? H.dim(L('lack', { list: lack.map((x) => `${goodName(x.g)} ${n1(x.r.unmet)}%`).join(', ') })) : null,
                H.table([L('good'), L('selfT'), L('relianceT'), L('topT'), L('stockT'), L('riskT')], list.map(({ g, r }) => [
                    HemiGameUI.jsx("button", { type: 'button', className: 'fx-link', "data-a": 'good', "data-v": g.id }, goodName(g)),
                    Math.round(r.self) + '%', Math.round(r.reliance) + '%', r.top && r.reliance > 1 ? `${nameOf(r.top)} ${Math.round(r.topShare)}%` : '—', g.storable ? L('monthsN', { n: n1(r.months) }) : '—',
                    HemiGameUI.jsx("span", { className: 'fx-risk ' + (r.risk > 45 ? 'bad' : r.risk > 22 ? 'mid' : '') }, Math.round(r.risk))
                ])),
                trades() === 'auto' ? H.dim(L('econAuto')) : (HemiGameUI.jsx("details", { className: 'pp-card pvk-card', "data-k": 'reserve' },
                    HemiGameUI.jsx("summary", null, L('reserveT')),
                    H.dim(L('reserveHint')),
                    H.grid(w.goods.filter((g) => g.strategic && g.storable).map((g) => H.num(`d/world/countries/${w.home}/reserve/${g.id}`, me.reserve[g.id] || 0, 0, 24, 1, goodName(g), L('monthU')))))),
                trades() === 'full' ? (HemiGameUI.jsx("details", { className: 'pp-card pvk-card', "data-k": 'goods' },
                    HemiGameUI.jsx("summary", null, L('goodsT')),
                    H.dim(L('goodsHint')),
                    H.btn('addGood', L('goodsEdit')))) : null));
        },
        sanctions() {
            const w = W(), s = draftOf('sanction', newSanction), ours = w.sanctions.filter((x) => x.senders.includes(w.home)), onUs = w.sanctions.filter((x) => x.target === w.home), rest = w.sanctions.filter((x) => !ours.includes(x) && !onUs.includes(x));
            const row = (x, btn) => (HemiGameUI.jsx("div", { key: x.id, className: 'pp-card pvk-card' },
                HemiGameUI.jsx("div", { className: 'nw-row' },
                    HemiGameUI.jsx("b", null,
                        x.senders.map(nameOf).join(', '),
                        " \u2192 ",
                        nameOf(x.target)),
                    H.badge(L('monthsN', { n: w.month - x.since })),
                    x.org ? H.badge(orgName(w.organizations.find((o) => o.id === x.org) || { kind: 'custom' })) : null),
                HemiGameUI.jsx("div", { className: 'nw-dim' },
                    x.measures.map((m) => `${L('x_' + m.type)}${m.good ? ' · ' + goodName(m.good) : ''} ${m.level}%`).join(' / '),
                    x.until != null ? ' · ' + L('until', { n: x.until - w.month }) : ''),
                btn && !rare() ? H.btn('lift', L('liftBtn'), '', x.id) : null));
            if (!w.countries[s.target])
                s.target = at();
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.row(boardBtn()),
                onUs.length ? H.sec(L('onUs'), onUs.map((x) => row(x))) : null,
                ours.length ? H.sec(L('ours'), ours.map((x) => row(x, true))) : null,
                !onUs.length && !ours.length ? H.dim(L('noSanction')) : null,
                rare() ? H.dim(L('autoNote')) : (HemiGameUI.jsx("details", { className: 'pp-card pvk-card', "data-k": 'impose', open: true },
                    HemiGameUI.jsx("summary", null, L('imposeT')),
                    H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        H.sel('u/sanction/target', s.target, options(), L('target')),
                        H.num('u/sanction/level', s.level, 1, 100, 5, L('level'), '%'),
                        H.num('u/sanction/months', s.months, 0, 600, 6, L('duration'), L('monthU')),
                        s.types.embargo ? H.sel('u/sanction/good', s.good, w.goods.map((g) => [g.id, goodName(g)]), L('good')) : null)),
                    HemiGameUI.jsx("div", { className: 'fx-checks' }, X.measureIds.map((k) => H.check('u/sanction/types/' + k, s.types[k], L('x_' + k)))),
                    H.dim(L('sanctionHint')),
                    H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        H.btn('estimate', L('estimate')),
                        H.btn('impose', L('impose'), 'nw-primary'))))),
                rest.length ? H.sec(L('restSanctions'), rest.slice(0, 20).map((x) => row(x))) : null));
        },
        record() {
            const w = W(), q = M.ui.filter || 'home', list = w.log.filter((e) => q === 'all' || [e.actor, e.target].includes(w.home)).slice(0, M.ui.n || 40);
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.sel('u/filter', q, [['home', L('logHome')], ['all', L('logAll')]], L('show')),
                list.length ? list.map((e, i) => HemiGameUI.jsx("div", { key: i, className: 'pp-hist' },
                    HemiGameUI.jsx("small", { className: 'nw-dim' }, L(w.month > e.month ? 'ago' : 'now', { n: w.month - e.month })),
                    HemiGameUI.jsx("div", null, eventText(e)))) : H.empty(L('noLog')),
                list.length === (M.ui.n || 40) ? H.btn('more', L('more')) : null,
                H.row(H.btn('turn', L('off')))));
        },
    };
    const RULES = () => ['', 'executive', 'legislature', 'super', 'head', 'legislature+head', 'super+head', 'legislature+referendum'].map((k) => [k]);
    const ownRule = () => (full() ? H.sel('u/ownRule', (W().countries[W().home].ratify || []).join('+'), RULES().map(([k]) => [k, k ? k.split('+').map((x) => L('step_' + x)).join(' + ') : L('ruleAuto')]), L('ownRule')) : null);
    const relEvent = (kind) => {
        const [k, x] = kind.split(':');
        if (k === 'treaty')
            return L('ev_treaty', { d: L('t_' + x) });
        if (k === 'incident')
            return L('i_' + x);
        if (k === 'independence' || k === 'linked' || k === 'sanction')
            return L('ev_' + k + (x ? '_' + x : ''));
        return L('a_' + k) + (x ? ' · ' + L('ev_refused') : '');
    };
    function chances(d) {
        const w = W(), ids = Object.keys(d.parties).filter((k) => d.parties[k] && w.countries[k]);
        const clauses = d.kind === 'custom' ? X.clauseIds.filter((c) => d.clauses[c]) : X.treatyKinds[d.kind].clauses;
        if (!ids.length || !clauses.length)
            return null;
        const seller = d.from || ids[0];
        const t = { clauses, parties: [w.home, ...ids], term: d.term, supply: clauses.includes('supply') ? { from: seller, to: seller === w.home ? ids[0] : w.home, good: d.good, share: d.share } : null };
        return H.table([L('country'), L('willing')], [w.home, ...ids.slice(0, 8)].map((id) => {
            const v = X.appraise(w, t, id).value;
            return [nameOf(id), L(v >= 0.25 ? 'will_yes' : v > -2.2 ? 'will_talk' : 'will_no') + ` (${n1(v)})`];
        }));
    }
    function treatyCard(t) {
        const w = W(), me = w.home, step = homeStep(t), bill = P.billOf(D().bills[t.id]);
        const lawful = step === 'legislature' || step === 'super';
        return (HemiGameUI.jsx("div", { key: t.id, className: 'pp-card pvk-card' + (M.ui.pact === t.id ? ' on' : ''), "data-treaty": t.id },
            HemiGameUI.jsx("div", { className: 'nw-row' },
                HemiGameUI.jsx("button", { type: 'button', className: 'fx-link', "data-a": 'open', "data-v": t.id }, upper(treatyName(t))),
                H.badge(L('st_' + t.stage), t.stage === 'force' ? 'good' : t.stage === 'breached' ? 'bad' : '')),
            HemiGameUI.jsx("div", { className: 'nw-dim' },
                t.parties.map(nameOf).join(', '),
                " \u00B7 ",
                t.clauses.map((c) => L('c_' + c)).join(', '),
                " \u00B7 ",
                t.until != null ? L('until', { n: t.until - w.month }) : t.term ? L('months', { n: t.term }) : L('noTerm'),
                t.supply ? ` · ${nameOf(t.supply.from)} → ${nameOf(t.supply.to)} ${goodName(t.supply.good)} ${t.supply.share}%` : ''),
            rare() ? null : HemiGameUI.jsx(HemiGameUI.Fragment, null,
                t.stage === 'negotiating' ? (t.signed[me] ? H.dim(L('waitOthers')) : H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.btn('agree', L('agree'), 'nw-primary', t.id),
                    H.btn('reject', L('reject'), '', t.id),
                    t.term === 0 || t.term > 60 ? H.btn('shorten', L('shorten'), '', t.id) : null,
                    t.clauses.length > 1 ? t.clauses.map((c) => H.btn('cut', L('cut', { d: L('c_' + c) }), '', t.id + '|' + c)) : null))) : null,
                t.stage === 'agreed' ? (t.signed[me] ? H.dim(L('waitSign')) : H.btn('sign', L('sign'), 'nw-primary', t.id)) : null,
                step ? H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    HemiGameUI.jsx("span", { className: 'nw-dim' }, L('nextStep', { d: L('step_' + step) })),
                    lawful ? (bill && !bill.pv?.done ? H.dim(L('billOpen')) : H.btn('submit', L('toParliament'), 'nw-primary', t.id)) : null,
                    step === 'referendum' ? H.btn('plebiscite', L('holdRef'), 'nw-primary', t.id) : null,
                    step === 'head' || step === 'executive' ? HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        H.btn('ratify', L('approve'), 'nw-primary', t.id),
                        H.btn('decline', L('decline'), '', t.id)) : null)) : t.stage === 'ratifying' ? H.dim(L('waitRatify')) : null,
                t.stage === 'force' ? H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    t.term && t.renewable ? H.btn('renew', L(t.signed['end:' + me] ? 'renewOff' : 'renewOn'), '', t.id) : null,
                    H.btn('endTreaty', L('endTreaty'), '', t.id),
                    full() ? H.btn('breach', L('breachBtn'), '', t.id) : null)) : null,
                t.stage === 'breached' && t.breach?.by !== me ? H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.btn('forgive', L('forgive'), '', t.id),
                    H.btn('endTreaty', L('endTreaty'), '', t.id))) : null)));
    }
    function resolution(o, r) {
        const w = W(), t = r.result || X.tally(w, o, r.votes), can = !r.result && X.voters(o).includes(w.home);
        return (HemiGameUI.jsx("div", { key: r.id, className: 'pp-card pvk-card', "data-res": r.id },
            HemiGameUI.jsx("div", { className: 'nw-row' },
                HemiGameUI.jsx("button", { type: 'button', className: 'fx-link', "data-a": 'showRes', "data-v": r.id },
                    r.title || L('m_' + r.kind),
                    r.target ? ' · ' + nameOf(r.target) : ''),
                r.result ? H.badge(L(r.result.pass ? 'passed' : r.result.vetoed.length ? 'vetoed' : 'failed'), r.result.pass ? 'good' : 'bad') : H.badge(L('voting'))),
            HemiGameUI.jsx("div", { className: 'nw-dim' },
                L('proposedBy', { a: nameOf(r.proposer) }),
                " \u00B7 ",
                L('yea'),
                " ",
                n1(t.yea),
                " \u00B7 ",
                L('nay'),
                " ",
                n1(t.nay),
                " \u00B7 ",
                L('abs'),
                " ",
                n1(t.abs),
                " \u00B7 ",
                L('needed'),
                " ",
                n1(t.required)),
            can && !rare() ? H.row(['yea', 'nay', 'abs'].map((v) => H.btn('vote', L(v), r.votes[w.home] === v ? 'nw-primary' : '', r.id + '|' + v))) : null));
    }
    function charter(o) {
        const p = 'd/world/organizations/#' + o.id + '/';
        return (HemiGameUI.jsx("details", { className: 'pp-card pvk-card', "data-k": 'charter' },
            HemiGameUI.jsx("summary", null, L('charterT')),
            H.dim(L('charterHint')),
            H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.txt(p + 'name', o.name, L('name'), L('o_' + o.kind)),
                H.sel(p + 'chair', o.chair, X.membersOf(o).map((id) => [id, nameOf(id)]), L('chair')),
                H.sel(p + 'weight', o.weight, ['equal', 'population', 'economy', 'dues', 'custom'].map((k) => [k, L('wt_' + k)]), L('weightT')),
                H.sel(p + 'pass', o.pass, ['simple', 'super', 'unanimous', 'double'].map((k) => [k, L('ps_' + k)]), L('passT')),
                ['super', 'double'].includes(o.pass) ? H.num(p + 'threshold', o.threshold, 1, 100, 0.1, L('threshold'), '%') : null,
                o.pass === 'double' ? H.num(p + 'people', o.people, 1, 100, 1, L('peopleT'), '%') : null,
                H.num(p + 'dues', o.dues, 0, 5, 0.01, L('dues'), '%'),
                H.num(p + 'join/democracy', o.join.democracy, 0, 100, 1, L('joinDemocracy')),
                H.num(p + 'join/trust', o.join.trust, 0, 100, 1, L('joinTrust')),
                H.area(p + 'purpose', o.purpose, L('purpose'), 2),
                H.area(p + 'charter', o.charter, L('charterText'), 4))),
            H.check(p + 'veto', o.veto, L('veto')),
            H.check(p + 'council', o.council, L('council')),
            H.table([L('country'), L('status'), L('permanent'), ...(o.weight === 'custom' ? [L('weightT')] : [])], Object.keys(o.members).map((id) => [nameOf(id),
                H.sel(p + `members/${id}/status`, o.members[id].status, ['full', 'associate', 'observer', 'suspended'].map((k) => [k, L('ms_' + k)])),
                H.check('u/seat/' + id, o.permanent.includes(id), ''),
                ...(o.weight === 'custom' ? [H.num(p + `members/${id}/weight`, o.members[id].weight, 0, 1000, 1)] : [])]))));
    }
    function linkCard(d) {
        const w = W(), lord = d.lord === w.home, p = 'd/world/dependencies/#' + d.id + '/', free = X.autonomy(d);
        return (HemiGameUI.jsx("div", { key: d.id, className: 'pp-card pvk-card', "data-link": d.id },
            HemiGameUI.jsx("div", { className: 'nw-row' },
                HemiGameUI.jsx("b", null,
                    nameOf(d.lord),
                    " \u2192 ",
                    nameOf(d.subject)),
                H.badge(d.label || L('k_' + d.kind)),
                d.garrison ? H.badge(L('garrison')) : null,
                d.war ? H.badge(L('warDuty')) : null),
            H.meter(free, L('autonomy')),
            H.meter(d.independence, L('independence'), d.independence > 65 ? 'bad' : d.independence > 45 ? 'mid' : 'good'),
            H.meter(d.loyal, L('loyal')),
            d.tribute ? H.dim(L(d.tribute > 0 ? 'tributeN' : 'subsidyN', { n: Math.abs(d.tribute) })) : null,
            d.demand && lord ? H.sec(L('demandT', { d: L('demand_' + d.demand) }), H.row(['grant', 'negotiate', 'refuse'].map((k) => H.btn('answer', L('ans_' + k), k === 'grant' ? 'nw-primary' : '', d.id + '|' + k)))) : null,
            rare() ? null : lord ? (HemiGameUI.jsx("details", { "data-k": 'rights' + d.id },
                HemiGameUI.jsx("summary", null, L('rightsT')),
                H.dim(L('rightsHint')),
                H.table([L('right'), L('held'), ''], X.rightIds.map((k) => [L('r_' + k), d.rights[k], HemiGameUI.jsx("span", { className: 'fx-step' },
                        H.btn('right', '−', '', d.id + '|' + k + '|down', d.rights[k] <= 0),
                        H.btn('right', '+', '', d.id + '|' + k + '|up', d.rights[k] >= 100))])),
                full() ? H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.txt(p + 'label', d.label, L('labelT'), L('k_' + d.kind)),
                    H.num(p + 'tribute', d.tribute, -10, 20, 0.1, L('tribute'), '%'),
                    H.check(p + 'garrison', d.garrison, L('garrison')),
                    H.check(p + 'war', d.war, L('warDuty')),
                    H.sel('u/draw/' + d.id, d.supply?.good || '', [['', L('noSupply')], ...w.goods.map((g) => [g.id, goodName(g)])], L('supplyDuty')))) : null,
                H.btn('release', L('release'), '', d.id))) : H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                d.demand ? H.dim(L('demandOpen')) : HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.btn('demand', L('askAutonomy'), 'nw-primary', d.id + '|autonomy'),
                    H.btn('demand', L('askIndependence'), '', d.id + '|independence')),
                H.btn('declare', L('declare'), '', d.id)))));
    }
    function goodsEditor() {
        const g = M.ui.goods, id = g.list.some((x) => x.id === M.ui.edit) ? M.ui.edit : (M.ui.edit = g.list[0].id), x = g.list.find((y) => y.id === id), p = 'u/goods/list/#' + id + '/';
        const row = g.io[id] || (g.io[id] = {});
        return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            H.dim(L('goodsHint')),
            H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.sel('u/edit', id, g.list.map((y) => [y.id, goodName(y)]), L('good')),
                H.btn('addGood', L('addGood')),
                H.btn('dropGood', L('dropGood'), '', id, g.list.length < 2))),
            H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.txt(p + 'name', x.name, L('name'), goodName(x)),
                H.sel(p + 'source', x.source, ['agri', 'resources', 'manuf', 'tech', 'services'].map((k) => [k, L('src_' + k)]), L('sourceT')),
                H.num(p + 'final', x.final, 0, 1000, 0.1, L('finalT')),
                H.num(p + 'elasticity', x.elasticity, 0, 4, 0.05, L('elasticityT')),
                H.num(p + 'bulk', x.bulk, 0, 4, 0.1, L('bulkT')),
                H.num(p + 'tradable', x.tradable, 0, 1, 0.05, L('tradableT')),
                H.num(p + 'specific', x.specific, 0, 1, 0.05, L('specificT')),
                H.num(p + 'loss', x.loss, 0, 1, 0.001, L('lossT')))),
            HemiGameUI.jsx("div", { className: 'fx-checks' },
                H.check(p + 'storable', x.storable, L('storable')),
                H.check(p + 'strategic', x.strategic, L('strategic')),
                H.check(p + 'essential', x.essential, L('essential'))),
            H.sec(L('inputsT'), H.grid(g.list.map((y) => H.num(`u/goods/io/${id}/${y.id}`, row[y.id] || 0, 0, 0.9, 0.01, goodName(y)))), L('inputsHint')),
            H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.btn('saveGoods', L('saveGoods'), 'nw-primary'),
                H.btn('dropGoods', L('cancel'))))));
    }
    const M = P.module({
        key: 'foreign',
        main: 'world',
        sub: 'foreign',
        after: 'subTabBlocs',
        fresh,
        views: VIEWS,
        view: Object.fromEntries(VIEWS.map((v) => [v, () => (!D().on ? H.empty(L('offT'), H.btn('turn', L('onBtn'), 'nw-primary')) : world() ? view[v]() : H.empty(L('noCountry')))])),
        on,
        lock: 'worldMap',
        play: (path) => !/^d\/world\/countries\/.+\/profile/.test(path),
        saved: (d) => ({ ...d, world: d.world ? X.saved(d.world) : null }),
        clean(d, f) {
            d.on = d.on !== false;
            d.world = X.restore(d.world);
            d.spent = num(d.spent, 0, 0, 100);
            d.passed = { output: num(obj(d.passed).output, 0, -60, 60), prices: num(obj(d.passed).prices, 0, -60, 90) };
            d.size = d.world && obj(d.size).gdp > 0 && obj(d.size).world > 0 ? { gdp: d.size.gdp, world: d.size.world } : null;
            d.bills = obj(d.bills);
            d.log = arr(d.log);
            d.seen = num(d.seen);
            if (!d.world)
                Object.assign(d, { ...f, on: d.on, log: d.log });
            mapKey = '';
            revision++;
        },
        count(v) {
            const w = W();
            if (!w || !D().on || rare())
                return 0;
            if (v === 'treaties')
                return w.treaties.filter((t) => t.parties.includes(w.home) && ((['negotiating', 'agreed'].includes(t.stage) && !t.signed[w.home]) || !!homeStep(t))).length;
            if (v === 'orgs')
                return sum(w.organizations.map((o) => o.resolutions.filter((r) => !r.result && !r.votes[w.home] && X.voters(o).includes(w.home)).length));
            if (v === 'subjects')
                return w.dependencies.filter((d) => d.lord === w.home && d.demand).length;
            return 0;
        },
        changed(path, val, old, el) {
            const w = W(), k = path.split('/');
            if (path === 'u/treaty/kind')
                M.ui.treaty.term = X.treatyKinds[val].term;
            if (k[1] === 'rule' || k[1] === 'ownRule') {
                w.countries[k[1] === 'rule' ? at() : w.home].ratify = val ? val.split('+') : null;
                M.touched = true;
            }
            if (k[1] === 'draw') {
                const d = linkBy(k[2]);
                d.supply = val ? { good: val, share: 10 } : null;
                M.touched = true;
            }
            if (k[1] === 'seat') {
                const o = org();
                o.permanent = val ? [...new Set([...o.permanent, k[2]])] : o.permanent.filter((x) => x !== k[2]);
                M.ui.seat = {};
                M.touched = true;
            }
            if (k[2] === 'countries' && k[4] === 'profile') {
                const c = w.countries[k[3]];
                c.estimated = c.estimated.filter((x) => x !== k[5]);
                if (k[5] === 'gdp') {
                    c.profile.gdp = old;
                    X.setSize(w, c.id, val);
                }
                else if (k[5] in c.rest)
                    c.rest[k[5]] = val;
            }
            if (path.startsWith('u/sanction'))
                M.ui.trial = null;
            if (k[0] === 'd')
                revision++;
            void el;
        },
        day(c) {
            if (!D().on || !c.months || !world())
                return;
            readMap();
            for (let i = 0; i < Math.min(c.months, 120); i++)
                month();
            M.touched = true;
        },
        bill: {
            treaty(a, passed) {
                const t = treaty(a.id);
                if (t && homeStep(t) === a.step)
                    decide(t, passed);
            },
        },
        disp: {
            draw(box) {
                if (!D().on || !world())
                    return HemiGameUI.surface(box, H.empty(L('offT')));
                const o = org();
                HemiGameUI.foreignBoard(box, {
                    world: W(), view: M.ui.view, mode: M.ui.mode || 'network', at: M.ui.at || at(), home: W().home, good: M.ui.good || '', stamp: ++stamp,
                    treaty: M.ui.pact || '', org: o?.id || '', motion: M.ui.res || '', trial: M.ui.trial || null,
                    t: L, name: nameOf, goodName, color: (id) => window.HemiWorldMap?.colorOf?.(id) || '#8a94a3',
                    orgName, treatyName: (t) => upper(treatyName(t)),
                    setMode: (v) => {
                        M.ui.mode = v;
                        M.drawDisp();
                    },
                    pick: (id) => {
                        M.ui.at = id;
                        M.render();
                        M.drawDisp();
                    },
                    pickGood: (id) => {
                        M.ui.good = id;
                        M.render();
                    },
                });
            },
        },
    });
    const L = M.L;
    let stamp = 0;
    HemiPlay.listen((id) => {
        if (id === 'depth_diplomacy' || id === 'depth_economy')
            M.render();
    });
    P.css('.fx-acts { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 6px; } .fx-acts .nw-btn { display: flex; justify-content: space-between; gap: 6px; align-items: center; text-align: left; } .fx-acts small { color: var(--pv-dim); font-variant-numeric: tabular-nums; }' +
        '.fx-checks { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 4px 10px; } .fx-long { max-height: 190px; overflow-y: auto; scrollbar-gutter: stable; }' +
        '#contentForeign .pp-badge:not(.good):not(.bad), #contentForeign .fx-acts small { color: var(--pv-text); } #contentForeign .fx-risk.mid, #contentForeign .fx-risk.bad { color: color-mix(in srgb, var(--fx-tone, #d9a441) 55%, var(--pv-text)); }' +
        '#contentForeign .pp-table:has(.fx-risk) :is(th,td) { white-space: normal; overflow-wrap: anywhere; padding-inline: 3px; }' +
        '.pvk .fx-link { background: none; border: 0; padding: 0; color: var(--pv-text); font: inherit; text-align: left; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; } .fx-risk.bad { --fx-tone: #e5484d; color: #e5484d; } .fx-risk.mid { color: #d9a441; } .fx-step { display: inline-flex; gap: 4px; } .fx-step .nw-btn { padding: 2px 8px; } .pvk .pvk-quote { white-space: pre-line; }' +
        '.fx-board { --fx-card: #14181d; display: flex; flex-direction: column; gap: 14px; } html[data-theme-family="modern"] .fx-board { --fx-card: var(--m-surface); } .fx-svg { width: 100%; height: auto; display: block; } .fx-svg text { fill: var(--pv-text); font-size: 12px; font-family: inherit; } .fx-svg .dim { fill: var(--pv-dim); font-size: 10.5px; } .fx-node { cursor: pointer; } .fx-node rect { fill: var(--pv-soft); stroke: var(--pv-line); } .fx-node.on rect { stroke: currentColor; stroke-width: 2; } .fx-node:focus-visible { outline: 2px solid currentColor; }' +
        '.fx-matrix { overflow: auto; scrollbar-gutter: stable; max-height: 62vh; } .fx-matrix table { border-collapse: collapse; font-size: .74rem; color: var(--pv-text); } .fx-matrix th { font-weight: 500; padding: 4px 6px; white-space: nowrap; text-align: left; } .fx-matrix thead th { max-width: 72px; overflow: hidden; text-overflow: ellipsis; } .fx-matrix td { width: 40px; min-width: 40px; height: 26px; text-align: center; border: 1px solid var(--pv-line); font-variant-numeric: tabular-nums; }' +
        '.fx-bars { display: grid; grid-template-columns: minmax(80px, 150px) 1fr 58px; gap: 6px 10px; align-items: center; font-size: .8rem; color: var(--pv-text); } .fx-bars > i { position: relative; height: 10px; background: var(--pv-soft); border: 1px solid var(--pv-line); } .fx-bars > i > b { position: absolute; top: 0; bottom: 0; }' +
        '.fx-steps { display: flex; flex-wrap: wrap; gap: 6px; } .fx-steps span { border: 1px solid var(--pv-line); padding: 5px 9px; font-size: .78rem; color: var(--pv-dim); } .fx-steps span.on { color: var(--pv-text); border-color: currentColor; }');
    M.api = { homeStability, world, act, tell, absorb, homeProfile, submit, view: () => M.ui.view };
    P.rule('foreign', {
        cond: {
            foreign_relation: (v) => {
                const id = byName(v.name);
                if (!id)
                    return false;
                return P.cmp(v.of === 'dependence' ? X.dependence(W(), W().home, id) : X.relation(W(), id, W().home)[v.of || 'affinity'], v);
            },
            foreign_treaties: (v) => P.cmp(world() ? W().treaties.filter((t) => t.stage === 'force' && t.parties.includes(W().home)).length : 0, v),
            foreign_sanctions: (v) => P.cmp(world() ? X.sanctionsOn(W(), W().home).length : 0, v),
        },
        eff: {
            foreign_relation: (v) => {
                const id = byName(v.name);
                if (id)
                    X.shift(W(), id, W().home, { [v.of && v.of !== 'dependence' ? v.of : 'affinity']: num(v.value) });
                M.done();
            },
            foreign_status: (v) => {
                const id = byName(v.name);
                if (id)
                    X.setManual(W(), W().home, id, v.of === 'normal' ? '' : v.of || 'hostile');
                M.done();
            },
            foreign_sanction: (v) => {
                const id = byName(v.name), out = [];
                if (id)
                    X.impose(W(), [id], W().home, [{ type: v.of || 'import', level: num(v.value, 60, 1, 100) }], {}, out);
                tell(out);
                M.done();
            },
        },
    });
    function byName(name) {
        const w = world();
        if (!w)
            return '';
        return Object.keys(w.countries).find((id) => id !== w.home && nameOf(id) === String(name || '').trim()) || (name ? '' : at());
    }
})();
