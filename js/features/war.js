// Generated from frontend/screens/features/war.jsx by npm run build.
// ===== 전쟁 · 대전략 — 세계 › 전쟁 =====
// 계산은 모두 frontend/src/core/warfare(TypeScript)에 있고, 여기서는 지도 · 의회 · 예산 · 여론과 잇고 명령을 받는다.
//   국가 관계와 물자는 js/features/foreign.js의 세계(HemiForeign.world)를 그대로 쓴다. 같은 재고와 조약을 두 벌 두지 않는다.
//   켜기 전에는 세이브 칸도, 예산과 외교에 주는 영향도 없다.
/* global i18n, showCustomAlert, showCustomConfirm */
(function () {
    'use strict';
    const P = window.HemiKit;
    if (!P || !HemiElection.warfare)
        return;
    const { H, num, arr, obj, sum, clamp, r1, same, fmt } = P;
    const W = HemiElection.warfare, X = HemiElection.international;
    const VIEWS = ['overview', 'forces', 'fronts', 'supply', 'politics', 'peace', 'province', 'record'], BRIEF = ['overview', 'politics', 'peace', 'record'];
    const fresh = () => ({ on: false, npc: true, t: null, law: 1, bills: {}, protest: '', log: [] });
    const D = () => M.D, T = () => M.D.t;
    let revision = 0, provider = null, content = W.content(null);
    // ---- 다른 화면 읽기 ----
    const rows = () => window.HemiHistory?.ranking?.rows || [];
    const nameOf = (id) => {
        const r = rows().find((x) => same(x.id, id));
        if (r?.self || (id && id === T()?.home))
            return document.getElementById('nationNameInput')?.value.trim() || i18n('sim.history.173');
        return r?.name || L('unknown');
    };
    const colorOf = (id) => window.HemiWorldMap?.colorOf?.(id) || '#8a94a3';
    const mapOf = () => window.HemiWorldMap?.state || null;
    const placeName = (key) => mapOf()?.preset.district.names?.house?.[key] || key || '—';
    const depth = () => HemiPlay.depth('military'), brief = () => depth() === 'auto', full = () => depth() === 'full';
    const locked = () => P.lockWhy('worldMap');
    const officers = () => arr(window.HemiCoup?.military);
    const hasParliament = () => P.totalSeats('house') > 0;
    // 전쟁을 정하는 사람 — 의회가 있는 나라는 표결, 군정 · 당국가 · 절대군주정 · 개인 독재는 통치자
    const ruled = () => !!(window.HemiCoup?.junta || window.HemiRevolution?.partyState || window.HemiRoyal?.monarchy?.kind === 'absolute' || P.mods.links?.D?.powerModel === 'personal') || !hasParliament();
    const martial = () => P.martial();
    // ---- 지도와 나라 상태 ----
    let graph = null, seenMap = null, seenCount = -1, owners = {}, dirty = true, moved = false;
    // 지도 편집기의 지형 · 고도(extra.provinceGeography)가 있으면, 전쟁 화면에서 따로 적지 않은 구역의 지형으로 쓴다
    const SAME = { wetland: 'marsh', farmland: 'plains', ice: 'hills', plateau: 'hills' };
    function withTerrain(S, list) {
        const notes = obj(S.extra?.provinceGeography), G = window.HemiGeography;
        // 공간 엔진의 연결 · 항만 · 기반시설. 전쟁 화면에서 직접 적은 값이 먼저다
        list = list.map((s) => {
            const more = G?.terrain(s.key);
            if (!more || !Object.keys(more).length)
                return s;
            const own = W.provinceData(s), out = { ...more, ...own };
            ['land', 'sea', 'cut'].forEach((k) => more[k] && own[k] && (out[k] = [...new Set([...own[k], ...more[k]])]));
            return { ...s, province: out };
        });
        // 인구는 모든 구역을 알 때만 쓴다. 일부만 알면 나머지가 0명이 된다
        const told = list.filter((s) => W.provinceData(s).people != null).length;
        if (told < list.length && !S.preset.district.svgMap.shapes.some((s) => W.provinceData(s).people != null))
            list = list.map((s) => {
                const { people, ...rest } = W.provinceData(s);
                return people == null ? s : { ...s, province: rest };
            });
        return list.map((s) => {
            const v = notes[s.key], own = W.provinceData(s);
            if (!v || own.terrain)
                return s;
            const id = SAME[v.terrain] || v.terrain, terrain = content.terrains.some((k) => k.id === id) ? id : typeof v.elevation === 'number' ? (v.elevation >= 1500 ? 'mountain' : v.elevation >= 500 ? 'hills' : '') : '';
            return terrain ? { ...s, province: { ...own, terrain } } : s;
        });
    }
    function geography() {
        const S = mapOf();
        if (!S)
            return null;
        const list = S.preset.district.svgMap.shapes;
        if (dirty || S !== seenMap || list.length !== seenCount) {
            const land = withTerrain(S, list);
            const box = S.preset.district.svgMap.viewBox.split(/[\s,]+/).map(Number), sign = W.signature(land, box);
            if (graph?.sign !== sign) {
                graph = W.buildGraph(land, box);
                moved = true;
            }
            seenMap = S;
            seenCount = list.length;
            dirty = false;
        }
        // 영토는 칠하기 · 합병 · 시나리오가 그 자리에서 바꾸므로 달라졌을 때만 새로 복사한다
        const a = S.owners;
        if (graph.list.some((p) => (a[p.key] || '') !== (owners[p.key] || '')))
            owners = Object.fromEntries(Object.entries(a));
        return graph;
    }
    const graft = () => {
        const v = Object.values(obj(P.mods.links?.D?.integrity)).map((x) => Number(x?.corruption)).filter(Number.isFinite);
        return v.length ? clamp(sum(v) / v.length / 100, 0, 1) : 0.12;
    };
    function env() {
        const w = window.HemiForeign?.world, g = geography();
        if (!w || !g || !T())
            return null;
        const press = window.HemiMedia?.state?.press, e = window.HemiEconomy?.ready ? window.HemiEconomy.state : null, o = officers();
        const alone = brief() && HemiPlay.depth('diplomacy') === 'auto';
        return {
            w, g, owners, c: content, auto: (id) => id !== w.home || alone, quiet: !D().npc, delegate: brief(), direct: full(),
            cap: brief() && !ruled() ? (verdict(T().forces[w.home]?.legitimacy ?? 50, 2).pass ? 3 : 1) : 3,
            home: {
                budget: num(e?.spend?.army, 2.5), loyalty: o.length ? sum(o.map((x) => num(x.loyalty, 50))) / o.length : 60, graft: graft(),
                censor: press?.censor?.on ? 65 : clamp(60 - num(press?.freedom, 50), 0, 50), freedom: num(press?.freedom, 60),
                officers: o.map((x) => ({ id: String(x.id), name: x.name || '', loyalty: num(x.loyalty, 50) })),
            },
        };
    }
    /** 전쟁 상태와 계산 환경. 꺼져 있거나 지도 · 외교가 없으면 null */
    function live() {
        if (!D().on || !window.HemiForeign)
            return null;
        const w = P.mods.foreign?.api?.world();
        if (!w || !P.mods.foreign.D.on || !geography())
            return null;
        if (!T()) {
            const before = { ...window.HemiGeography?.atlas?.doc.occupier };
            const people = Math.max(1, P.nationPop() / Math.max(1, num(w.countries[w.home].profile.population, 50)));
            D().t = W.createTheatre(Math.floor(gameSession.random() * 2 ** 31), w.home, people);
            // 지리 화면에서 이미 점령지로 적어 둔 땅은 그대로 점령지로 시작한다
            Object.entries(obj(before)).forEach(([k, id]) => { if (w.countries[id] && mapOf().owners[k] && mapOf().owners[k] !== id)
                T().control[k] = id; });
        }
        if (T().home !== w.home)
            T().home = w.home;
        const e = env();
        // 지도를 바꾸면 없어진 구역에 있던 부대와 점령 기록을 정리한다
        if (moved) {
            moved = false;
            if (W.rehome(T(), e))
                W.refront(T(), W.index(T(), e));
        }
        if (!T().forces[w.home]) {
            W.enlist(T(), e, w.home);
            // 이웃 나라의 군대는 처음부터 지도에 있다. 먼 나라의 군대는 전쟁에 들어올 때 생긴다
            beside(e).forEach((id) => !T().forces[id] && W.enlist(T(), e, id));
        }
        return e;
    }
    /** 지도에서 땅이나 가까운 바다로 이어진 나라 */
    function beside(e) {
        const x = W.index(T(), e), near = new Set();
        x.own.forEach((o, i) => o === T().home && [...e.g.list[i].land, ...e.g.list[i].sea].forEach((j) => e.w.countries[x.own[j]] && near.add(x.own[j])));
        near.delete(T().home);
        return [...near].sort();
    }
    const mine = () => T().forces[T().home];
    const warsOf = (open = true) => T().wars.filter((w) => (!open || w.status !== 'ended') && W.sideOf(w, T().home));
    const foeNames = (w) => (W.sideOf(w, T().home) === 'b' ? w.a : w.b).map(nameOf).join(', ');
    const warName = (w) => (W.sideOf(w, T().home) ? L('warWith', { who: foeNames(w) }) : L('warOther', { a: w.a.map(nameOf).join(', '), b: w.b.map(nameOf).join(', ') }));
    // ---- 정당의 태도 ----
    // 여당은 정부를 따르고, 이념이 오른쪽일수록 무력 사용에 너그럽고, 명분과 지지가 낮으면 모두 물러선다
    function stances(just) {
        const order = arr(simState.ideologies).filter((i) => !i.disabled), f = T()?.forces[T().home];
        return P.realParties().filter((p) => p.status !== 'banned' && P.seatsOf(p, 'house') > 0).map((p) => {
            const at = order.findIndex((i) => same(i.id, p.ideologyId) || arr(i.subs).some((s) => same(s.id, p.ideologyId))), pos = at < 0 || order.length < 2 ? 0 : (at / (order.length - 1)) * 2 - 1;
            const parts = [['gov', P.isGov(p) ? 1.5 : -0.7], ['ideology', 0.9 * pos], ['legitimacy', (just - 48) / 18], ['support', f && warsOf().length ? (f.support - 48) / 22 : 0]];
            const z = sum(parts.map((x) => x[1]));
            return { p, parts, yes: 1 / (1 + Math.exp(-1.6 * z)), seats: P.seatsOf(p, 'house') };
        });
    }
    function verdict(just) {
        const l = stances(just), all = sum(l.map((x) => x.seats)) || 1, yes = (100 * sum(l.map((x) => x.seats * x.yes))) / all;
        return { yes, pass: yes > 50 };
    }
    // ---- 알림 ----
    // 정치적 결과는 외교 기록과 같은 길로 여론 · 군 · 시민 · 기업 · 언론에 전한다 (links.js의 foreign:event)
    const IMPACT = {
        declared: (e, me) => (me === 'a' ? { major: true, approval: (legit(e) - 48) * 0.07, civic: legit(e) < 40 ? -6 : -2, army: 1, business: -4 } : { major: true, approval: 2.5, army: 3, business: -5 }),
        joined: () => ({ major: true, business: -2 }), call: () => ({ major: true }), refused: () => ({ major: true, approval: -0.5 }),
        truce: () => ({ major: true, civic: 2, business: 1 }), resumed: () => ({ major: true, civic: -2, business: -1 }),
        peace: (e, me) => ({ major: true, civic: 5, business: 4, approval: e.detail === 'white' ? 0.5 : e.detail === me ? 3 : -4, army: e.detail === me || e.detail === 'white' ? 1 : -5 }),
        left: () => ({ major: true, civic: 3 }), surrender: (e) => (e.a === T().home ? { major: true, approval: -0.6, army: -1 } : { approval: 0.3 }),
        overrun: (e) => (e.a === T().home ? { major: true, approval: -3, army: -6 } : { major: true, approval: 1 }),
        leak: () => ({ major: true, approval: -1.5, civic: -3 }), draft: () => ({ civic: -3 }), antiwar: () => ({ major: true, civic: -4 }), weary: () => ({ approval: -0.6, business: -1 }),
        refugees: (e) => (e.b === T().home ? { major: true, civic: -1 } : { major: true }), collapse: () => ({ major: true }), failed: () => ({ major: true, approval: -1 }), offer: () => ({ major: true }),
        barred: () => ({ major: true, approval: -3, army: -3 }), crisis: () => ({ major: true, approval: -3, army: -8, civic: -6 }), mobilised: () => ({ major: true, civic: -3, business: -2 }), annexed: () => ({ major: true }),
    };
    const legit = (e) => T().wars.find((w) => w.id === e.ref)?.legitimacy ?? 50;
    const text = (e) => L('e_' + e.kind, { a: nameOf(e.a), b: e.b ? nameOf(e.b) : '', at: placeName(e.at), n: fmt(e.n || 0), d: e.detail ? detail(e) : '' });
    const detail = (e) => (e.kind === 'declared' ? L('c_' + e.detail) : e.kind === 'peace' ? L('r_' + (e.detail === 'white' ? 'white' : 'decided')) : e.kind === 'collapse' ? L('x_' + e.detail) : fmt(Number(e.detail) || 0));
    function tell(events) {
        const t = T(), log = P.mods.foreign.log;
        events.forEach((e) => {
            const w = t.wars.find((x) => x.id === e.ref), side = w ? W.sideOf(w, t.home) : '', near = e.a === t.home || e.b === t.home || side;
            const big = ['declared', 'peace', 'collapse'].includes(e.kind);
            if (!near && !big)
                return;
            const r = near ? IMPACT[e.kind]?.(e, side) || {} : { major: big }, title = text(e);
            if (!r.major && r.approval == null && r.civic == null)
                return;
            log('event', title, '', { how: 'war:' + e.kind, ...r });
            M.log('event', title, '', { how: e.kind, major: !!r.major });
            if (r.major)
                window.HemiHistory?.record(title);
            if (e.kind === 'antiwar')
                protest(mine().support);
        });
        if (events.length)
            revision++;
    }
    function protest(support) {
        const civil = P.mods.civil;
        if (!civil?.api || arr(civil.D.protests).some((p) => p.id === D().protest && p.status === 'active'))
            return;
        const p = civil.api.start({ name: L('protestName'), kind: 'rally', goal: support < 16 ? 'resign' : 'policy', mood: clamp(95 - support), force: 0.8 });
        D().protest = p?.id || '';
    }
    // 한 달에 한 번 전황이 국정 지지율과 군에 스민다. 전투 하나하나를 지지율로 옮기지 않는다
    function monthly(e) {
        const f = mine(), w = warsOf().filter((x) => x.status === 'active');
        if (!w.length)
            return;
        const v = { approval: r1(clamp((f.support - 46) * 0.03, -1.4, 0.9)), army: r1(clamp((f.loyalty - 50) * 0.03, -1, 0.6)) };
        P.mods.foreign.log('event', L('e_month', { who: w.map(foeNames).join(', '), n: fmt(Math.max(0, f.last * (1 - 0.6 * e.home.censor / 100))) }), '', { how: 'war:month', ...v });
        w.forEach((x) => {
            if (!x.vote || T().day < x.vote || T().barred.includes(x.id))
                return;
            const b = P.billOf(D().bills[x.id]);
            if (!b || (b.pv && !b.pv.done))
                bar(x);
        });
        const s = W.supportTarget(T(), e, W.index(T(), e), f).score, risk = W.crisisRisk(e, f, s);
        if (gameSession.random() < risk) {
            tell([{ day: T().day, kind: 'crisis', a: T().home, b: '' }]);
            f.exhaustion = Math.min(95, f.exhaustion + 5);
            protest(5);
        }
    }
    /** 의회가 승인하지 않은 전쟁 — 공격을 멈추고 지키기만 한다 */
    function bar(w) {
        T().barred.push(w.id);
        mine().legitimacy = clamp(mine().legitimacy - 25);
        mine().posture = 'defend';
        tell([{ day: T().day, kind: 'barred', a: T().home, b: '', ref: w.id }]);
    }
    function apply(r) {
        const list = Object.entries(r.owners).map(([key, to]) => ({ key, to }));
        if (list.length)
            window.HemiWorldMap.applyOwners(list, 'war');
        const nat = r.size !== 1 && P.econ();
        // 땅을 얻거나 잃으면 나라 경제의 크기도 그만큼 달라진다
        if (nat && nat.gdp > 0)
            nat.gdp = nat.gdp * clamp(r.size, 0.2, 3);
        tell(r.events);
        W.forget(T());
        if (env())
            W.refront(T(), W.index(T(), env()));
    }
    function days(n) {
        const e = live();
        if (!e)
            return;
        for (let left = Math.min(3660, n); left > 0;) {
            // 달마다 나라 상태를 다시 읽는다. 한 번에 여러 달을 넘겨도 하루씩 넘긴 것과 같은 차례다
            const now = Math.min(left, 30 - (T().day % 30)), r = W.advance(T(), env(), now);
            left -= now;
            if (r.events.length || Object.keys(r.owners).length || r.size !== 1) {
                if (Object.keys(r.owners).length || r.size !== 1)
                    apply(r);
                else
                    tell(r.events);
            }
            if (T().day % 30 === 0)
                monthly(env());
        }
        window.HemiForeign.world.strain && (revision += 1);
        M.touched = true;
        paint();
    }
    window.HemiWar = {
        /** 프로빈스를 합치거나(옛 구역 → 이어받은 구역) 나눈(새 구역 → 원래 구역) 뒤 부대 · 점령 · 전투의 자리를 옮긴다 */
        remap(merged, split) {
            if (T())
                W.remap(T(), merged, split);
            dirty = true;
        },
        /** 지리 화면에서 바꾼 점령. rows: [구역, 나라 | ''] */
        hold(rows) {
            if (!T())
                return;
            rows.forEach(([k, id]) => {
                if (id)
                    T().control[k] = id;
                else {
                    delete T().control[k];
                    delete T().unrest[k];
                }
            });
            W.forget(T());
            const e = D().on ? env() : null;
            if (e)
                W.refront(T(), W.index(T(), e));
            dirty = true;
            paint();
        },
        get state() {
            return T();
        },
        get on() {
            return !!D().on;
        },
        get revision() {
            return revision;
        },
        /** 이번 경제 턴에 낼 전비(연간, GDP 대비 %). 음수는 배상금 수입 */
        cost: (dt) => (D().on && T() && mine() ? clamp(mine().due / dt, -20, 45) : 0),
        afterTurn() {
            if (D().on && T() && mine())
                mine().due = 0;
        },
        /** 시대 · 모드가 부대와 지형을 바꾸는 자리. null이면 기본 목록 */
        useCatalog(next) {
            provider = next && typeof next.catalog === 'function' ? next : null;
            try {
                content = W.content(provider);
            }
            catch (x) {
                console.error('[war] catalog', x);
                provider = null;
                content = W.content(null);
            }
            revision++;
            M.render();
        },
        get catalog() {
            return { id: content.id, units: content.units.map((u) => u.id), terrains: content.terrains.map((u) => u.id) };
        },
    };
    // ---- 이름과 숫자 ----
    const own = (k, id, name) => name || (HemiLang.has('pv.war.' + k + id) ? L(k + id) : id);
    const typeName = (id) => own('u_', id, content.unit(id).name);
    const landName = (id) => own('t_', id, content.terrain(id).name);
    const unitName = (u) => (u.name.startsWith('#') ? typeName(u.type) + ' ' + u.name.slice(1) : u.name);
    const chief = (c) => (!c ? '—' : c.name || L('general', { n: T().commanders.filter((v) => v.owner === c.owner).indexOf(c) + 1 }));
    const pct = (v, d = 0) => (100 * v).toFixed(d) + '%';
    const many = (n) => (n >= 1e6 ? L('mil', { n: (n / 1e6).toFixed(1) }) : n >= 1e4 ? L('thou', { n: Math.round(n / 1e3).toLocaleString() }) : fmt(n));
    const tone = (v) => (v > 0 ? 'good' : v < 0 ? 'bad' : '');
    const signed = (v) => (v > 0 ? '+' : '') + r1(v);
    const parts = (list, key) => HemiGameUI.jsx("ul", { className: 'wr-parts' }, list.filter((p) => Math.abs(p.value) >= 0.05).map((p) => HemiGameUI.jsx("li", { key: p.key },
        HemiGameUI.jsx("span", null, L(key + p.key)),
        HemiGameUI.jsx("b", { className: tone(p.value) }, signed(p.value)))));
    const chance = (r) => L(r > 0.9 ? 'oddsHigh' : r > 0.25 ? 'oddsGood' : r > -0.25 ? 'oddsEven' : r > -0.9 ? 'oddsPoor' : 'oddsLow');
    // ---- 조작 ----
    const toast = (t) => {
        P.toast(t);
        return false;
    };
    const force = (k, v) => {
        mine()[k] = v;
    };
    const unit = (id) => T().units.find((u) => u.id === id);
    const picked = () => (M.ui.units || []).map(unit).filter((u) => u && u.owner === T().home);
    const war = () => warsOf().find((w) => w.id === M.ui.war) || warsOf()[0] || null;
    const goalSide = (w) => W.sideOf(w, T().home);
    function command(key, queue) {
        const list = picked(), e = env();
        if (!list.length || !e)
            return toast(L('pickFirst'));
        if (!full())
            return toast(L('needFull'));
        const why = new Set();
        let sent = 0;
        list.forEach((u) => {
            const r = W.order(T(), e, u.id, key, !!queue);
            if (r)
                why.add(r);
            else {
                u.auto = false;
                sent++;
            }
        });
        if (why.size)
            toast(L('no_' + [...why][0]));
        else
            toast(L('sent', { n: sent, at: placeName(key) }));
        M.ui.aim = false;
        if (sent)
            M.done();
        paint();
        return false;
    }
    const draftWar = () => {
        const d = M.ui.war0 || (M.ui.war0 = { at: '', cause: 'none', goal: 'punish' }), list = targets();
        if (!list.includes(d.at))
            d.at = list[0] || '';
        const e = env(), ok = d.at && e ? W.causes(T(), e, T().home, d.at) : ['none'];
        if (!ok.includes(d.cause))
            d.cause = ok[0];
        return d;
    };
    const targets = () => {
        const e = env(), w = e.w, x = W.index(T(), e), near = new Set(beside(e));
        return Object.keys(w.countries).filter((id) => id !== w.home && x.own.includes(id) && !x.foes.get(w.home)?.has(id)).sort((a, b) => near.has(b) - near.has(a) || num(w.relations[w.home + '>' + b]?.tension) - num(w.relations[w.home + '>' + a]?.tension));
    };
    function begin(a, vote) {
        const e = live(), out = [];
        if (!e || W.declareError(T(), e, e.w.home, a.at))
            return null;
        const w = W.declare(T(), e, e.w.home, a.at, a.cause, a.goal, out, vote || 0);
        M.ui.war = w.id;
        tell(out);
        W.refront(T(), W.index(T(), e));
        paint();
        return w;
    }
    const dropTerms = () => {
        M.ui.terms = null;
        M.ui.cede = {};
    };
    function terms() {
        const d = M.ui.terms || (M.ui.terms = { money: 0, months: 36, payer: 'them', regime: false, disarm: false, subject: false });
        const w = war(), t = W.noTerms();
        if (!w)
            return t;
        const s = goalSide(w), us = w[s], them = w[s === 'a' ? 'b' : 'a'], x = W.index(T(), env());
        Object.entries(M.ui.cede || {}).forEach(([k, on]) => {
            const i = x.g.at.get(k);
            if (on && i != null)
                t.cede[k] = us.includes(x.own[i]) ? them[0] : T().home;
        });
        if (num(d.money) > 0)
            Object.assign(t, { percent: num(d.money), months: num(d.months, 36), payer: d.payer === 'us' ? T().home : them[0] });
        if (d.regime)
            t.regime = them[0];
        if (d.disarm)
            t.disarm = them[0];
        if (d.subject)
            t.subject = them[0];
        return t;
    }
    function shapeOf(key) {
        return mapOf()?.preset.district.svgMap.shapes.find((s) => s.key === key) || null;
    }
    function edit(key, change) {
        const s = shapeOf(key);
        if (!s)
            return;
        const v = { ...W.provinceData(s), ...change };
        Object.keys(v).forEach((k) => (v[k] === '' || v[k] == null || (Array.isArray(v[k]) && !v[k].length)) && delete v[k]);
        if (Object.keys(v).length)
            s.province = v;
        else
            delete s.province;
        window.HemiGeography?.touch('notes');
        dirty = true;
        W.forget(T());
        if (env())
            W.refront(T(), W.index(T(), env()));
        M.touched = true;
        window.HemiWorldMap.save();
        paint();
    }
    const on = {
        turn() {
            if (!D().on) {
                if (!P.mods.foreign?.api?.world())
                    return toast(L('needCountry'));
                D().on = true;
                // 켜기 전부터 전쟁 상태로 적힌 나라는 첫 달에 전선이 생긴다
                if (live())
                    paint();
                return;
            }
            showCustomConfirm(L('offAsk'), () => {
                const e = live();
                if (e)
                    tell(W.close(T(), e).events);
                D().on = false;
                revision++;
                M.done();
                paint();
            });
            return false;
        },
        sketch() {
            const w = P.mods.foreign?.api?.world();
            if (!w || locked())
                return toast(locked() || L('needCountry'));
            const list = rows().filter((r) => w.countries[String(r.id)]).map((r) => ({ id: String(r.id), name: nameOf(String(r.id)), weight: num(w.countries[String(r.id)].profile.gdp, 1), self: !!r.self }));
            window.HemiWorldMap.importData(W.sketchMap(list, Math.floor(gameSession.random() * 2 ** 31), L('sketchTitle')));
            dirty = true;
            M.go('overview');
        },
        openMap() {
            switchSubTab('world', 'worldmap');
            return false;
        },
        foreignOn() {
            P.mods.foreign.D.on = true;
            P.mods.foreign.api.world();
        },
        map() {
            window.HemiWorldMap.show();
            return false;
        },
        mode(v) {
            M.ui.mode = v;
            M.render();
            paint();
            return false;
        },
        pickWar(v) {
            M.ui.war = v;
            dropTerms();
            M.render();
            return false;
        },
        // ----- 개전 -----
        declare(v) {
            const d = draftWar(), e = env(), bad = W.declareError(T(), e, e.w.home, d.at);
            if (bad)
                return toast(L('no_' + (bad === 'rights' ? 'lord' : bad)));
            const who = nameOf(d.at), just = W.legitimacy(T(), e, e.w.home, d.at, d.cause, d.goal).value;
            if (v === 'bill') {
                const old = P.billOf(D().bills['to:' + d.at]);
                if (old && old.pv && !old.pv.done)
                    return toast(L('billOpen'));
                if (brief()) {
                    if (!verdict(just).pass)
                        return toast(L('voteLost', { n: r1(verdict(just).yes) }));
                    begin(d);
                    return;
                }
                D().bills['to:' + d.at] = P.bill('war', 'declare', { ...d }, { title: L('billWar', { who }), content: L('billWarText', { who, cause: L('c_' + d.cause), goal: L('g_' + d.goal) }) }).id;
                return;
            }
            const lead = officers();
            if (v === 'rule' && lead.length && sum(lead.map((o) => num(o.loyalty, 50))) / lead.length < 30)
                return toast(L('eliteNo'));
            showCustomConfirm(L(v === 'rule' ? 'ruleAsk' : 'urgentAsk', { who }), () => {
                const w = begin(d, v === 'urgent' ? T().day + 30 : 0);
                if (!w)
                    return;
                if (v === 'urgent') {
                    P.addAppr(-1);
                    D().bills[w.id] = P.bill('war', 'confirm', { war: w.id }, { title: L('billConfirm', { who }), content: L('billConfirmText', { who }) }).id;
                }
                else if (just < 45)
                    P.mods.links?.api?.act?.loyal?.(-(45 - just) / 6);
                M.done();
            });
            return false;
        },
        answer(v) {
            const [id, yes] = v.split('|'), out = [];
            W.answer(T(), env(), id, yes === '1', out);
            tell(out);
        },
        // ----- 군대 -----
        level(v) {
            const to = num(v, 0, 0, 3), f = mine();
            if (to <= Math.max(1, D().law) || ruled() || martial()) {
                f.target = to;
                if (to > 1 && ruled())
                    P.mods.links?.api?.act?.loyal?.(-1);
                if (to > f.level)
                    tell([{ day: T().day, kind: 'mobilised', a: T().home, b: '', detail: String(to) }]);
                return;
            }
            const old = P.billOf(D().bills.level);
            if (old && old.pv && !old.pv.done)
                return toast(L('billOpen'));
            D().bills.level = P.bill('war', 'level', { to }, { title: L('billLevel', { d: L('l_' + to) }), content: L('billLevelText', { d: L('l_' + to) }) }).id;
        },
        select(v) {
            const l = M.ui.units || [];
            M.ui.units = l.includes(v) ? l.filter((x) => x !== v) : [...l, v];
            M.render();
            paint();
            return false;
        },
        selectAll(v) {
            M.ui.units = v === 'none' ? [] : T().units.filter((u) => u.owner === T().home && (v === 'all' || content.unit(u.type).branch === v)).map((u) => u.id);
            M.render();
            paint();
            return false;
        },
        find(v) {
            const u = unit(v), g = geography(), i = g.at.get(u?.at);
            if (i == null)
                return false;
            M.ui.units = [v];
            M.ui.at = u.at;
            window.HemiWorldMap.show();
            window.HemiWorldMap.center(g.list[i].x, g.list[i].y);
            M.render();
            paint();
            return false;
        },
        aim() {
            M.ui.aim = !M.ui.aim;
            M.render();
            return false;
        },
        send() {
            return command(M.ui.to, false);
        },
        halt() {
            picked().forEach(W.stop);
            paint();
        },
        auto(v) {
            picked().forEach((u) => {
                u.auto = v === '1';
            });
        },
        raise() {
            const e = env(), t = T(), type = M.ui.type && content.allowed(t.home).some((u) => u.id === M.ui.type) ? M.ui.type : content.allowed(t.home)[0].id;
            const x = W.index(t, e), k = content.unit(type), at = x.g.at.get(M.ui.at), here = at != null && x.ctl[at] === t.home && (k.branch !== 'sea' || x.g.list[at].port > 0);
            const i = here ? at : W.held(x, t.home).filter((j) => k.branch !== 'sea' || x.g.list[j].port > 0).sort((a, b) => x.g.list[b].city - x.g.list[a].city || a - b)[0];
            if (i == null)
                return toast(L(k.branch === 'sea' ? 'noPort' : 'noGround'));
            if (t.units.filter((u) => u.owner === t.home).length >= 60)
                return toast(L('tooMany'));
            const u = W.raise(t, x, e, t.home, type, i, { men: k.men * W.size(t, e, t.home), auto: !full() });
            mine().due += (100 * u.full * k.gear * mine().kit * 0.15) / e.w.countries[t.home].profile.gdp;
            toast(L('raised', { u: unitName(u), at: placeName(u.at) }));
            paint();
        },
        merge() {
            const l = picked(), a = l[0];
            if (l.length < 2 || l.some((u) => u.at !== a.at || u.type !== a.type || u.sea !== a.sea || u.orders === 'attack'))
                return toast(L('mergeNo'));
            l.slice(1).forEach((u) => {
                const all = Math.max(1, a.men + u.men);
                ['gear', 'training', 'morale', 'org', 'supply'].forEach((k) => {
                    a[k] = (a[k] * a.men + u[k] * u.men) / all;
                });
                a.men += u.men;
                a.full += u.full;
                T().units = T().units.filter((x) => x !== u);
            });
            a.org *= 0.8;
            W.forget(T());
            M.ui.units = [a.id];
            paint();
        },
        split() {
            const a = picked()[0], e = env();
            if (!a || a.orders === 'attack' || a.full < 400)
                return toast(L('splitNo'));
            const b = W.raise(T(), W.index(T(), e), e, a.owner, a.type, e.g.at.get(a.at), { men: a.full / 2, auto: a.auto });
            a.full /= 2;
            a.men /= 2;
            a.org *= 0.85;
            Object.assign(b, { men: a.men, gear: a.gear, training: a.training, morale: a.morale, org: a.org, supply: a.supply, sea: a.sea, commander: a.commander });
            M.ui.units = [a.id, b.id];
            paint();
        },
        disband() {
            const l = picked();
            if (!l.length)
                return toast(L('pickFirst'));
            if (l.some((u) => u.orders === 'attack' || T().battles.some((b) => b.at === u.at)))
                return toast(L('inBattle'));
            showCustomConfirm(L('disbandAsk', { n: l.length }), () => {
                l.forEach((u) => {
                    mine().reserve += u.men;
                    T().units = T().units.filter((x) => x !== u);
                });
                W.forget(T());
                M.ui.units = [];
                M.done();
                paint();
            });
            return false;
        },
        audit() {
            if (mine().audited > 0)
                return toast(L('auditOn'));
            mine().audited = 90;
            mine().due += 0.02;
            P.mods.links?.api?.act?.loyal?.(-1);
        },
        // ----- 전선 · 보급 -----
        plan(v) {
            const [id, mode] = v.split('|'), f = T().fronts.find((x) => x.id === id);
            if (!f)
                return false;
            (f.plan[T().home] ||= { mode: '', weight: 1 }).mode = mode;
        },
        weight(v) {
            const [id, d] = v.split('|'), f = T().fronts.find((x) => x.id === id);
            if (!f)
                return false;
            const p = (f.plan[T().home] ||= { mode: '', weight: 1 });
            p.weight = clamp(p.weight + num(d), 0.5, 3);
        },
        depot(v) {
            const t = T();
            if (t.depots.includes(v)) {
                t.depots = t.depots.filter((k) => k !== v);
                return;
            }
            if (t.depots.length >= 8)
                return toast(L('depotMax'));
            t.depots.push(v);
            mine().due += 0.03;
        },
        claim(v) {
            const t = T(), list = t.claims[v] || [], e = env(), i = e.g.at.get(v), o = W.index(t, e).own[i];
            if (list.includes(t.home)) {
                t.claims[v] = list.filter((k) => k !== t.home);
                if (!t.claims[v].length)
                    delete t.claims[v];
                return;
            }
            t.claims[v] = [...list, t.home];
            if (o && o !== t.home)
                [[o, t.home], [t.home, o]].forEach(([a, b]) => X.shift(e.w, a, b, { tension: 6, affinity: -6, trust: -4 }));
        },
        transit(v) {
            const e = env(), t = T(), key = t.home + '>' + v, r = X.relation(e.w, v, t.home);
            if (t.grants.includes(key))
                return false;
            const p = 1 / (1 + Math.exp(-((r.trust - 62) / 9 + r.affinity / 40)));
            if (gameSession.random() < p) {
                t.grants.push(key);
                toast(L('transitYes', { who: nameOf(v) }));
            }
            else {
                X.shift(e.w, v, t.home, { trust: -2 });
                toast(L('transitNo', { who: nameOf(v) }));
            }
        },
        letPass(v) {
            const k = v + '>' + T().home, l = T().grants;
            T().grants = l.includes(k) ? l.filter((x) => x !== k) : [...l, k];
            if (!l.includes(k))
                X.shift(env().w, v, T().home, { trust: 4, affinity: 3 });
        },
        // ----- 강화 -----
        cede(v) {
            (M.ui.cede ||= {})[v] = !M.ui.cede[v];
            M.render();
            return false;
        },
        offer() {
            const w = war(), e = env(), s = goalSide(w), them = s === 'a' ? 'b' : 'a';
            if (w[s][0] !== T().home)
                return toast(L('notLead'));
            if (w.deal)
                return toast(L('dealOpen'));
            if (T().day < num(M.ui['wait' + w.id]))
                return toast(L('waitTalks'));
            const out = [], list = terms();
            if (!W.weigh(T(), e, w, list, them).accept) {
                M.ui['wait' + w.id] = T().day + 15;
                return toast(L('offerNo', { who: nameOf(w[them][0]) }));
            }
            if (!W.sealed(T(), e, w, list, s, out))
                return toast(L('no_rights'));
            tell(out);
            dropTerms();
            submit(w);
        },
        accept() {
            const w = war(), out = [];
            if (!w?.offer || !W.sealed(T(), env(), w, w.offer.terms, w.offer.by, out))
                return toast(L('no_rights'));
            tell(out);
            submit(w);
        },
        refuse() {
            if (war())
                war().offer = null;
        },
        truce() {
            const w = war(), e = env(), s = goalSide(w), them = s === 'a' ? 'b' : 'a', out = [];
            if (w[s][0] !== T().home)
                return toast(L('notLead'));
            if (w.status !== 'active')
                return false;
            if (T().day < num(M.ui['wait' + w.id]))
                return toast(L('waitTalks'));
            // 이기고 있는 쪽은 휴전을 반기지 않는다
            if (W.weigh(T(), e, w, W.noTerms(), them).value < -9) {
                M.ui['wait' + w.id] = T().day + 15;
                return toast(L('truceNo', { who: nameOf(w[them][0]) }));
            }
            W.truce(T(), e, w, 90, out);
            tell(out);
            paint();
        },
        breakTruce() {
            const w = war();
            showCustomConfirm(L('breakAsk'), () => {
                const out = [], e = env(), d = w.deal && e.w.treaties.find((t) => t.id === w.deal.treaty);
                if (d && d.stage === 'ratifying')
                    X.reject(e.w, d, T().home, 'rejected', []);
                W.resume(T(), e, w, out, T().home);
                mine().legitimacy = clamp(mine().legitimacy - 14);
                Object.keys(e.w.relations).forEach((k) => k.endsWith('>' + T().home) && X.shift(e.w, k.split('>')[0], T().home, { credit: -8, trust: -4 }));
                tell(out);
                M.done();
                paint();
            });
            return false;
        },
        leave() {
            const w = war();
            showCustomConfirm(L('leaveAsk'), () => {
                const out = [];
                if (W.leave(T(), env(), w, T().home, out))
                    tell(out);
                M.done();
                paint();
            });
            return false;
        },
        ratify() {
            P.mods.foreign.go('treaties');
            return false;
        },
        resetProvince(v) {
            const s = shapeOf(v);
            if (!s || locked())
                return toast(locked());
            delete s.province;
            edit(v, {});
        },
    };
    // 강화 조약은 외교의 비준 절차를 그대로 밟는다 (의회 법안 · 국민투표 · 국가원수)
    function submit(w) {
        const t = env().w.treaties.find((x) => x.id === w.deal?.treaty);
        if (!t)
            return;
        P.mods.foreign.api.submit(t);
        toast(L('nowRatify'));
        paint();
    }
    // ---- 지도 레이어 ----
    const NS = 'http://www.w3.org/2000/svg', TERRAIN = { plains: '#8aa866', hills: '#a89a5c', mountain: '#7d7468', forest: '#3f7a4f', marsh: '#4f8a8a', desert: '#d1b36a', urban: '#8d8fa3' };
    let layer = null, shown = false, queued = 0, drawn = '';
    const scale = ['#7b2d2d', '#a5642f', '#b99a3c', '#6f9a4b', '#3f8f5f'];
    const onMap = () => shown && document.getElementById('dispPanelWorldmap')?.classList.contains('active');
    // 지도는 구역마다 색과 이름표를 묻는다. 한 번 그리는 동안에는 같은 계산 환경을 쓴다
    let shared = null;
    function still() {
        if (!shared) {
            shared = { e: D().on && T() ? env() : null };
            queueMicrotask(() => {
                shared = null;
            });
        }
        return shared.e;
    }
    // 보급 · 지형 · 피해 지도에서 구역에 적는 값
    function valueAt(e, x, i) {
        const mode = M.ui.mode || 'control', p = e.g.list[i];
        if (mode === 'terrain')
            return landName(p.terrain);
        if (mode === 'supply')
            return W.mayPass(T(), x, T().home, i) && x.ctl[i] ? pct(W.reach(T(), e, x, T().home)[i]) : '';
        if (mode === 'damage')
            return T().damage[p.key] || T().unrest[p.key] ? pct(T().damage[p.key] || 0) + ' · ' + Math.round(T().unrest[p.key] || 0) : '';
        return '';
    }
    const board = {
        fill(key) {
            const e = shown ? still() : null, i = e?.g.at.get(key);
            if (i == null)
                return '';
            const x = W.index(T(), e), mode = M.ui.mode || 'control';
            if (mode === 'terrain')
                return TERRAIN[e.g.list[i].terrain] || '#8d8fa3';
            if (mode === 'supply') {
                const r = W.mayPass(T(), x, T().home, i) && x.ctl[i] ? W.reach(T(), e, x, T().home)[i] : 0;
                return r > 0.02 ? scale[Math.min(4, Math.floor(r * 5))] : '#35404b';
            }
            if (mode === 'damage') {
                const v = Math.max(T().damage[key] || 0, (T().unrest[key] || 0) / 100);
                return v > 0.02 ? scale[4 - Math.min(4, Math.floor(v * 5))] : '#35404b';
            }
            return x.ctl[i] ? colorOf(x.ctl[i]) : '';
        },
        label(key) {
            const e = still(), i = e?.g.at.get(key);
            if (i == null)
                return '';
            const x = W.index(T(), e);
            return [x.own[i] ? nameOf(x.own[i]) : i18n('sim.worldMap.43'), x.ctl[i] !== x.own[i] ? L('heldBy', { who: nameOf(x.ctl[i]) }) : '', landName(e.g.list[i].terrain), ['supply', 'damage'].includes(M.ui.mode) && valueAt(e, x, i) ? L('m_' + M.ui.mode) + ' ' + valueAt(e, x, i) : ''].filter(Boolean).join(' · ');
        },
        mount() {
            drawn = '';
            if (!mapOf())
                return;
            if (!layer) {
                layer = document.createElementNS(NS, 'g');
                layer.setAttribute('class', 'wr-layer');
            }
            window.HemiWorldMap.svg.appendChild(layer);
            dirty = true;
            paint();
        },
        show(v) {
            shown = v;
            if (v)
                dirty = true;
            paint();
        },
        view: () => paint(true),
        pick(target, ev) {
            if (!D().on || !T())
                return;
            const stack = target.closest?.('[data-war-stack]'), key = stack?.dataset.warStack || target.closest?.('[data-wm-key]')?.dataset.wmKey;
            if (!key)
                return;
            if (M.ui.aim && picked().length)
                return command(key, ev?.shiftKey);
            M.ui.at = key;
            if (stack && stack.dataset.owner === T().home) {
                const here = T().units.filter((u) => u.at === key && u.owner === T().home && u.sea === (stack.dataset.sea === '1')).map((u) => u.id);
                M.ui.units = ev?.shiftKey ? [...new Set([...(M.ui.units || []), ...here])] : here;
                if (!brief() && M.ui.view !== 'forces')
                    M.ui.view = 'forces';
            }
            else if (!ev?.shiftKey && !brief() && (M.ui.view === 'province' || !picked().length))
                M.ui.view = 'province';
            M.render();
            paint();
        },
        order(target, ev) {
            const key = target.closest?.('[data-war-stack]')?.dataset.warStack || target.closest?.('[data-wm-key]')?.dataset.wmKey;
            if (key && D().on && T())
                command(key, ev?.shiftKey);
        },
    };
    function paint(viewOnly) {
        if (queued) {
            if (!viewOnly)
                queued = 2;
            return;
        }
        queued = viewOnly ? 1 : 2;
        requestAnimationFrame(() => {
            const all = queued === 2;
            queued = 0;
            if (!layer || !onMap()) {
                if (layer && !shown)
                    HemiGameUI.clearView(layer);
                drawn = '';
                return;
            }
            if (all)
                window.HemiWorldMap.restyle();
            // 확대 배율이 그대로면 옮기기만 한 것이라 그림을 다시 만들지 않는다
            const px = window.HemiWorldMap.pixel, key = px.toPrecision(3);
            if (!all && key === drawn)
                return;
            drawn = key;
            HemiGameUI.surface(layer, D().on && T() && env() ? overlay(px) : HemiGameUI.jsx("g", null));
            shade();
        });
    }
    // 점령지 빗금 — 구역 모양을 그대로 복사해 덮는다
    function shade() {
        const box = layer.querySelector('.wr-shade'), e = env();
        if (!box || !e)
            return;
        Object.keys(T().control).forEach((k) => {
            const n = [...window.HemiWorldMap.svg.querySelectorAll(`[data-wm-key="${CSS.escape(k)}"]`)][0];
            if (!n)
                return;
            const c = document.createElementNS(NS, n.tagName);
            for (const a of n.attributes)
                if (!/^(data-|tabindex|role|class|fill$)/.test(a.name))
                    c.setAttribute(a.name, a.value);
            c.setAttribute('fill', 'url(#wrHatch)');
            box.appendChild(c);
        });
    }
    const MARK = {
        land: HemiGameUI.jsx("path", { d: 'M-9 -6 L9 6 M9 -6 L-9 6' }),
        gun: HemiGameUI.jsx("circle", { r: '3', className: 'wr-dot' }),
        tank: HemiGameUI.jsx("ellipse", { rx: '6.5', ry: '3.6' }),
        sea: HemiGameUI.jsx("path", { d: 'M0 -5 V5 M-5 1 Q0 7 5 1 M-3 -3 H3' }),
        air: HemiGameUI.jsx("path", { d: 'M-8 0 H8 M0 -4 V5 M-3 5 H3' }),
    };
    const markOf = (id) => {
        const k = content.unit(id);
        return k.branch !== 'land' ? k.branch : k.gear >= 3 ? 'tank' : k.attack > k.defense * 1.2 && k.speed < 1.2 ? 'gun' : 'land';
    };
    function visible(e, x) {
        const side = (id) => id === T().home || W.allied(x, T().home, id), near = new Set();
        x.ctl.forEach((c, i) => {
            if (c && side(c))
                [i, ...x.g.list[i].land, ...x.g.list[i].sea].forEach((j) => near.add(j));
        });
        T().units.forEach((u) => {
            const i = x.g.at.get(u.at);
            if (i != null && side(u.owner))
                [i, ...x.g.list[i].land].forEach((j) => near.add(j));
        });
        return (u) => side(u.owner) || near.has(x.g.at.get(u.at));
    }
    function overlay(px) {
        const t = T(), e = env(), x = W.index(t, e), g = e.g, see = visible(e, x), chosen = new Set(M.ui.units || []);
        const size = Math.min(px, g.step / 46), stacks = new Map();
        t.units.filter(see).forEach((u) => {
            const k = u.at + '|' + u.owner + '|' + Number(u.sea);
            if (stacks.has(k))
                stacks.get(k).push(u);
            else
                stacks.set(k, [u]);
        });
        const at = new Map(), n = g.list.length;
        const pos = (key) => g.list[g.at.get(key)];
        const line = [...x.line].map((k) => [Math.floor(k / n), k % n]);
        const aim = g.at.get(M.ui.at);
        return (HemiGameUI.jsx("g", null,
            HemiGameUI.jsx("defs", null,
                HemiGameUI.jsx("pattern", { id: 'wrHatch', width: 8 * size, height: 8 * size, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' },
                    HemiGameUI.jsx("rect", { width: 3 * size, height: 8 * size, fill: '#111', opacity: 0.55 }))),
            HemiGameUI.jsx("g", { className: 'wr-shade' }),
            aim != null ? HemiGameUI.jsx("circle", { className: 'wr-aim', cx: g.list[aim].x, cy: g.list[aim].y, r: g.step * 0.42, strokeWidth: 2 * size }) : null,
            (M.ui.mode || 'control') !== 'control' && g.step / px > 34 ? HemiGameUI.jsx("g", { className: 'wr-value', fontSize: 9 * size }, g.list.map((q) => HemiGameUI.jsx("text", { key: q.key, x: q.x, y: q.y - 11 * size }, valueAt(e, x, q.i)))) : null,
            HemiGameUI.jsx("g", { className: 'wr-line', strokeWidth: 5 * size }, line.map(([i, j]) => {
                const a = g.list[i], b = g.list[j], d = Math.hypot(b.x - a.x, b.y - a.y) || 1, r = Math.min(g.step, d) * 0.42, u = (-(b.y - a.y) / d) * r, v = ((b.x - a.x) / d) * r, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
                return HemiGameUI.jsx("line", { key: i + '-' + j, x1: mx - u, y1: my - v, x2: mx + u, y2: my + v });
            })),
            t.depots.map((k) => pos(k) && HemiGameUI.jsx("path", { key: k, className: 'wr-depot', d: `M${pos(k).x - 6 * size} ${pos(k).y + 12 * size} h${12 * size} v${-9 * size} l${-6 * size} ${-5 * size} l${-6 * size} ${5 * size}z`, strokeWidth: size })),
            t.units.filter((u) => u.path.length && (chosen.has(u.id) || u.orders === 'attack') && see(u)).map((u) => {
                const l = [u.at, ...(chosen.has(u.id) ? u.path : u.path.slice(0, 1)).map((s) => s.replace(/^[~^]/, ''))].map(pos).filter(Boolean);
                return HemiGameUI.jsx("polyline", { key: 'p' + u.id, className: 'wr-path ' + (u.orders === 'attack' ? 'hit' : ''), points: l.map((p) => p.x + ',' + p.y).join(' '), strokeWidth: 2.5 * size });
            }),
            t.battles.map((b) => {
                const p = pos(b.at);
                return p ? HemiGameUI.jsx("g", { key: b.id, className: 'wr-battle', transform: `translate(${p.x} ${p.y - 20 * size}) scale(${size})` },
                    HemiGameUI.jsx("circle", { r: '10' }),
                    HemiGameUI.jsx("path", { d: 'M-5 -5 L5 5 M5 -5 L-5 5' }),
                    HemiGameUI.jsx("text", { y: '-14' }, signed(Math.round(b.progress)))) : null;
            }),
            [...stacks].map(([k, l]) => {
                const p = pos(l[0].at);
                if (!p)
                    return null;
                const row = at.get(l[0].at) || 0, me = l[0].owner === t.home;
                at.set(l[0].at, row + 1);
                const show = [...l].sort((a, b) => b.full - a.full)[0], org = sum(l.map((u) => (me ? W.told(t, e, u).org : W.seen(t, e, u, true).org))) / l.length;
                const men = sum(l.map((u) => (me ? W.told(t, e, u).men : W.seen(t, e, u, true).men)));
                return (HemiGameUI.jsx("g", { key: k, "data-war-stack": l[0].at, "data-owner": l[0].owner, "data-sea": Number(l[0].sea), className: 'wr-unit' + (l.some((u) => chosen.has(u.id)) ? ' on' : '') + (me ? ' me' : W.allied(x, t.home, l[0].owner) ? ' ally' : ''), transform: `translate(${p.x + (l[0].sea ? 14 * size : 0)} ${p.y + row * 20 * size}) scale(${size})` },
                    HemiGameUI.jsx("title", null, `${nameOf(l[0].owner)} · ${typeName(show.type)}${l.length > 1 ? ' +' + (l.length - 1) : ''} · ${many(men)}`),
                    HemiGameUI.jsx("rect", { x: '-15', y: '-8', width: '30', height: '16' }),
                    HemiGameUI.jsx("rect", { x: '-15', y: '-8', width: '5', height: '16', fill: colorOf(l[0].owner), className: 'wr-flag' }),
                    HemiGameUI.jsx("g", { className: 'wr-mark', transform: 'translate(-1 0) scale(.72)' }, MARK[markOf(show.type)]),
                    HemiGameUI.jsx("text", { x: '11', y: '3.5' }, l.length),
                    HemiGameUI.jsx("rect", { x: '-15', y: '8', width: (30 * clamp(org)) / 100, height: '2.5', className: 'wr-org' })));
            })));
    }
    // ---- 화면 ----
    const sel = (path, v, list, label) => H.sel(path, v, list, label);
    const needs = () => {
        const f = P.mods.foreign;
        if (!f || !P.mods.foreign.api.world())
            return f && !f.D.on ? H.empty(L('foreignOff'), H.btn('foreignOn', L('foreignOnBtn'), 'nw-primary')) : H.empty(L('needCountry'));
        if (!f.D.on)
            return H.empty(L('foreignOff'), H.btn('foreignOn', L('foreignOnBtn'), 'nw-primary'));
        if (!mapOf())
            return H.empty(L('noMap'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.btn('sketch', L('sketchBtn'), 'nw-primary', null, !!locked()),
                " ",
                H.btn('openMap', L('openMapBtn'))));
        return null;
    };
    const modes = () => (HemiGameUI.jsx("div", { className: 'nw-row', role: 'group', "aria-label": L('modeT') }, ['control', 'supply', 'terrain', 'damage'].map((m) => HemiGameUI.jsx("button", { type: 'button', key: m, className: 'nw-btn ' + ((M.ui.mode || 'control') === m ? 'nw-primary' : ''), "aria-pressed": (M.ui.mode || 'control') === m, "data-a": 'mode', "data-v": m }, L('m_' + m)))));
    const warPick = () => (warsOf().length > 1 ? sel('u/war', war()?.id, warsOf().map((w) => [w.id, warName(w)]), L('warT')) : null);
    const score = (w) => (goalSide(w) === 'b' ? -w.score : w.score);
    function warCard(w) {
        const v = score(w), e = env(), x = W.index(T(), e), now = W.position(T(), e, x, w), s = goalSide(w) === 'b' ? -1 : 1;
        return (HemiGameUI.jsx("div", { key: w.id, className: 'pp-card pvk-card', "data-war": w.id },
            HemiGameUI.jsx("div", { className: 'nw-row' },
                HemiGameUI.jsx("b", null, warName(w)),
                H.badge(L('s_' + w.status), w.status === 'active' ? 'bad' : ''),
                H.badge(L('c_' + w.cause)),
                T().barred.includes(w.id) ? H.badge(L('barredT'), 'bad') : null),
            HemiGameUI.jsx("div", { className: 'wr-score', role: 'img', "aria-label": L('scoreT') + ' ' + signed(Math.round(v)) },
                HemiGameUI.jsx("i", { style: { left: '50%', width: Math.abs(v) / 2 + '%', transform: v < 0 ? 'translateX(-100%)' : 'none' }, className: tone(v) })),
            HemiGameUI.jsx("div", { className: 'nw-row' },
                HemiGameUI.jsx("span", null, L('scoreT')),
                HemiGameUI.jsx("b", { className: tone(v) }, signed(Math.round(v))),
                HemiGameUI.jsx("span", { className: 'nw-dim' },
                    L('dayN', { n: T().day - w.start + 1 }),
                    w.status === 'truce' && !w.deal ? ' · ' + L('untilN', { n: w.until - T().day }) : '')),
            HemiGameUI.jsx("details", { "data-k": 'score' + w.id },
                HemiGameUI.jsx("summary", null, L('whyT')),
                parts(now.parts.map((p) => ({ ...p, value: p.value * s })), 'p_')),
            w.deal ? H.dim(L('dealOpen')) : w.offer ? H.dim(L('offerOpen')) : null,
            H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.btn('goPeace', L('v_peace'), w.offer ? 'nw-primary' : '', w.id),
                w.deal ? H.btn('ratify', L('ratifyBtn'), 'nw-primary') : null))));
    }
    // 강화 조약으로 땅이 오간 뒤 — 선거구는 저절로 바뀌지 않으므로 획정 화면으로 잇는다
    const landNote = () => (window.HemiElectoral?.land && P.mods.districting?.api.chambers().length ? H.card(HemiGameUI.jsx(HemiGameUI.Fragment, null,
        H.dim(L('districtsH', { n: window.HemiElectoral.land })),
        H.row(H.btn('districts', L('districtsBtn'), 'nw-primary')))) : null);
    on.districts = () => {
        P.mods.districting.go('now');
        return false;
    };
    on.goPeace = (v) => {
        M.ui.war = v;
        M.ui.view = 'peace';
        M.render();
        return false;
    };
    function declareForm() {
        const list = targets();
        if (!list.length)
            return null;
        const d = draftWar(), e = env(), me = T().home, bad = W.declareError(T(), e, me, d.at), just = W.legitimacy(T(), e, me, d.at, d.cause, d.goal), vote = verdict(just.value);
        const duty = X.warView(e.w).obligations(d.at, me).map((v) => nameOf(v.id));
        return (HemiGameUI.jsx("details", { className: 'pp-card pvk-card', "data-k": 'declare' },
            HemiGameUI.jsx("summary", null, L('declareT')),
            H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                sel('u/war0/at', d.at, list.map((id) => [id, nameOf(id)]), L('target')),
                sel('u/war0/cause', d.cause, W.causes(T(), e, me, d.at).map((k) => [k, L('c_' + k)]), L('cause')),
                sel('u/war0/goal', d.goal, ['territory', 'punish', 'regime'].map((k) => [k, L('g_' + k)]), L('goal')))),
            H.meter(just.value, L('legitimacy'), just.value < 40 ? 'bad' : just.value < 60 ? 'mid' : 'good'),
            HemiGameUI.jsx("details", { "data-k": 'just' },
                HemiGameUI.jsx("summary", null, L('whyT')),
                parts(just.parts, 'j_')),
            H.dim(duty.length ? L('dutyN', { who: duty.join(', ') }) : L('dutyNone')),
            ruled() ? H.dim(L('ruleHint')) : H.dim(L('voteHint', { n: r1(vote.yes) })),
            bad ? H.dim(L('no_' + (bad === 'rights' ? 'lord' : bad))) : null,
            H.row(ruled() ? H.btn('declare', L('ruleBtn'), 'nw-primary', 'rule', !!bad) : HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.btn('declare', L('billBtn'), 'nw-primary', 'bill', !!bad),
                H.btn('declare', L('urgentBtn'), '', 'urgent', !!bad)))));
    }
    const unitRow = (u) => {
        const r = W.told(T(), env(), u), on = (M.ui.units || []).includes(u.id);
        return [
            HemiGameUI.jsx("input", { type: 'checkbox', checked: on, readOnly: true, "data-a": 'select', "data-v": u.id, "aria-label": unitName(u) }),
            HemiGameUI.jsx("button", { type: 'button', className: 'fx-link', "data-a": 'find', "data-v": u.id }, unitName(u)),
            many(r.men), pct(r.gear), Math.round(r.org), pct(r.supply),
            HemiGameUI.jsx("span", null,
                u.sea ? L('offCoast', { at: placeName(u.at) }) : placeName(u.at),
                u.path.length ? ' → ' + placeName(u.path[u.path.length - 1].replace(/^[~^]/, '')) : ''),
            HemiGameUI.jsx("span", null,
                L('o_' + u.orders),
                u.auto || !full() ? ' · ' + L('staff') : ''),
        ];
    };
    function orderPanel() {
        const l = picked();
        if (!l.length)
            return H.dim(L('pickHint'));
        const e = env(), g = e.g, x = W.index(T(), e), to = g.at.get(M.ui.to), u = l[0];
        const near = [...new Set([...g.list.map((p) => p.i)])].filter((i) => x.ctl[i] && W.mayEnter(T(), x, T().home, i)).sort((a, b) => dist(u, a, g) - dist(u, b, g)).slice(0, 60);
        if (to == null || !near.includes(to))
            M.ui.to = near.find((i) => g.list[i].key !== u.at) != null ? g.list[near.find((i) => g.list[i].key !== u.at)].key : '';
        const foe = T().units.filter((v) => v.at === M.ui.to && !v.sea && W.fighting(x, T().home, v.owner) && content.unit(v.type).branch === 'land');
        const guess = foe.map((v) => { const s = W.seen(T(), e, v, true); return { ...v, men: s.men, org: s.org }; });
        const o = foe.length ? W.odds(T(), e, x, g.at.get(M.ui.to), l.filter((v) => content.unit(v.type).branch === 'land'), guess) : null;
        const c = T().commanders.filter((v) => v.owner === T().home);
        return (HemiGameUI.jsx("div", { className: 'pp-card pvk-card' },
            HemiGameUI.jsx("div", { className: 'nw-row' },
                HemiGameUI.jsx("b", null, l.length === 1 ? unitName(u) : L('unitsN', { n: l.length })),
                u.path.length ? H.badge(L('etaN', { n: W.arrival(T(), e, x, u) })) : null),
            full() ? HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    sel('u/to', M.ui.to, near.map((i) => [g.list[i].key, placeName(g.list[i].key) + (x.ctl[i] !== T().home ? ' · ' + nameOf(x.ctl[i]) : '')]), L('moveTo')),
                    H.btn('send', L('moveBtn'), 'nw-primary'),
                    H.btn('aim', L(M.ui.aim ? 'aimOn' : 'aimBtn'), M.ui.aim ? 'nw-primary' : ''))),
                o ? HemiGameUI.jsx("div", null,
                    HemiGameUI.jsx("div", { className: 'nw-row' },
                        HemiGameUI.jsx("span", null, L('oddsT')),
                        HemiGameUI.jsx("b", null, chance(o.ratio))),
                    HemiGameUI.jsx("details", { "data-k": 'odds' },
                        HemiGameUI.jsx("summary", null, L('whyT')),
                        parts(o.parts.map((p) => ({ ...p, value: p.value * 10 })), 'b_'))) : null,
                H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.btn('halt', L('haltBtn')),
                    H.btn('auto', L('autoOn'), '', '1'),
                    H.btn('auto', L('autoOff'), '', '0'),
                    H.btn('merge', L('mergeBtn')),
                    H.btn('split', L('splitBtn')),
                    H.btn('disband', L('disbandBtn')))),
                l.length === 1 && content.unit(u.type).branch === 'land' ? H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    sel('u/chief', u.commander, [['', L('noChief')], ...c.map((v) => [v.id, chief(v) + ' · ' + Math.round(v.skill)])], L('chiefT')),
                    H.txt('u/rename', u.name.startsWith('#') ? '' : u.name, L('nameT'), unitName(u)))) : null) : H.dim(L('needFull')),
            H.stat([[L('training'), Math.round(u.training)], [L('morale'), Math.round(W.told(T(), e, u).morale)], [L('dug'), pct(u.dug)]])));
    }
    const dist = (u, i, g) => { const p = g.list[g.at.get(u.at)]; return p ? Math.hypot(p.x - g.list[i].x, p.y - g.list[i].y) : 0; };
    const months = (id) => { const r = env().w.market.reports[T().home]?.[id], c = env().w.market.cells[T().home]?.[id]; return r && c && r.need > 1e-9 ? c.stock / r.need : 0; };
    const view = {
        overview() {
            const f = mine(), e = env(), calls = T().calls, l = warsOf(), t = W.supportTarget(T(), e, W.index(T(), e), f);
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                modes(),
                calls.map((c) => HemiGameUI.jsx("div", { key: c.war + c.by, className: 'pp-card pvk-card' },
                    HemiGameUI.jsx("b", null, L('callT', { who: nameOf(c.by) })),
                    H.dim(L('callHint', { n: c.until - T().day })),
                    H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        H.btn('answer', L('joinBtn'), 'nw-primary', c.war + '|1'),
                        H.btn('answer', L('denyBtn'), '', c.war + '|0'))))),
                landNote(),
                l.length ? l.map(warCard) : H.dim(L('atPeace')),
                H.stat([[L('soldiers'), many(W.active(T(), f)), L('poolN', { n: many(f.pool) })], [L('level'), L('l_' + f.level)], [L('costT'), f.cost.toFixed(1) + '%', L('ofGdp')],
                    [L('deadT'), many(Math.max(0, f.dead))], [L('supplyT'), pct(avg('supply'))], [L('gearT'), pct(avg('gear'))]]),
                l.length ? HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.meter(f.support, L('support'), f.support < 30 ? 'bad' : f.support < 50 ? 'mid' : 'good'),
                    H.meter(f.exhaustion, L('exhaustion'), f.exhaustion > 65 ? 'bad' : f.exhaustion > 35 ? 'mid' : 'good'),
                    H.dim(L(t.value < f.support - 2 ? 'trendDown' : t.value > f.support + 2 ? 'trendUp' : 'trendFlat'))) : null,
                brief() ? H.dim(L('briefHint')) : null,
                declareForm(),
                HemiGameUI.jsx("details", { className: 'pp-card pvk-card', "data-k": 'setup' },
                    HemiGameUI.jsx("summary", null, L('setupT')),
                    H.check('d/npc', D().npc, L('npcWars')),
                    H.dim(L('npcHint')),
                    H.row(H.btn('turn', L('offBtn'))))));
        },
        forces() {
            const f = mine(), list = T().units.filter((u) => u.owner === T().home), lim = Math.max(1, D().law), types = content.allowed(T().home), type = types.find((u) => u.id === M.ui.type) || types[0];
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.stat([[L('soldiers'), many(W.active(T(), f))], [L('pool'), many(f.pool)], [L('reserve'), many(f.reserve)]]),
                H.sec(L('level'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.row([0, 1, 2, 3].map((k) => HemiGameUI.jsx("button", { type: 'button', key: k, className: 'nw-btn ' + (f.target === k ? 'nw-primary' : ''), "aria-pressed": f.target === k, "data-a": 'level', "data-v": k }, L('l_' + k)))),
                    H.dim(ruled() || martial() ? L('levelRule') : lim > 1 ? L('levelLaw', { d: L('l_' + lim) }) : L('levelHint')))),
                H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    sel('u/economy', f.economy, ['civil', 'partial', 'total'].map((k) => [k, L('ec_' + k)]), L('economyT')),
                    sel('u/posture', f.posture, ['defend', 'balance', 'attack'].map((k) => [k, L('po_' + k)]), L('postureT')))),
                H.dim(L('ecHint_' + f.economy)),
                orderPanel(),
                H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null, ['all', 'land', 'sea', 'air', 'none'].map((k) => H.btn('selectAll', L('sel_' + k), '', k)))),
                HemiGameUI.jsx("div", { className: 'wr-list' }, H.table(['', L('unit'), L('men'), L('gearT'), L('orgT'), L('supplyT'), L('place'), L('order')], list.map(unitRow))),
                H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.dim(f.audited > 0 ? L('auditedN', { n: f.audited }) : L('toldHint')),
                    H.btn('audit', L('auditBtn'), '', null, f.audited > 0))),
                HemiGameUI.jsx("details", { className: 'pp-card pvk-card', "data-k": 'raise' },
                    HemiGameUI.jsx("summary", null, L('raiseT')),
                    H.grid(sel('u/type', type.id, types.map((u) => [u.id, typeName(u.id)]), L('unit'))),
                    H.stat([[L('attack'), type.attack], [L('defense'), type.defense], [L('speed'), type.speed], [L('men'), many(type.men * W.size(T(), env(), T().home))], [L('gearCost'), type.gear], [L('appetite'), type.supply]]),
                    H.dim(L('raiseHint')),
                    H.btn('raise', L('raiseBtn'), 'nw-primary')),
                HemiGameUI.jsx("details", { className: 'pp-card pvk-card', "data-k": 'chiefs' },
                    HemiGameUI.jsx("summary", null, L('chiefsT')),
                    H.table([L('nameT'), L('skill'), L('loyalty'), L('ambition')], T().commanders.filter((c) => c.owner === T().home).map((c) => [chief(c), Math.round(c.skill), Math.round(c.loyalty), Math.round(c.ambition)])),
                    H.dim(L('chiefsHint')))));
        },
        fronts() {
            const e = env(), x = W.index(T(), e), list = T().fronts.filter((f) => [f.a, f.b].some((k) => W.allied(x, T().home, k)));
            if (!list.length)
                return HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    modes(),
                    H.empty(L(warsOf().length ? 'noFront' : 'atPeace')));
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                modes(),
                list.map((f) => {
                    const us = W.allied(x, T().home, f.a) ? f.a : f.b, foe = us === f.a ? f.b : f.a, a = W.frontPower(T(), e, x, f, us), b = W.frontPower(T(), e, x, f, foe), p = f.plan[T().home] || { mode: '', weight: 1 };
                    const ratio = Math.log((a.power + 1) / (b.power + 1)), fights = T().battles.filter((v) => [...f.cells[0], ...f.cells[1]].includes(v.at));
                    return (HemiGameUI.jsx("div", { key: f.id, className: 'pp-card pvk-card', "data-front": f.id },
                        HemiGameUI.jsx("div", { className: 'nw-row' },
                            HemiGameUI.jsx("b", null, L('frontN', { a: nameOf(us), b: nameOf(foe) })),
                            H.badge(L('cellsN', { n: f.cells[us === f.a ? 0 : 1].length })),
                            fights.length ? H.badge(L('battlesN', { n: fights.length }), 'bad') : null),
                        H.stat([[L('ours'), L('unitsN', { n: a.units })], [L('theirs'), L('aboutN', { n: b.units })], [L('balanceT'), chance(ratio)]]),
                        H.row(['', 'attack', 'hold', 'withdraw'].map((m) => HemiGameUI.jsx("button", { type: 'button', key: m, className: 'nw-btn ' + (p.mode === m ? 'nw-primary' : ''), "aria-pressed": p.mode === m, "data-a": 'plan', "data-v": f.id + '|' + m }, L('pl_' + (m || 'staff'))))),
                        HemiGameUI.jsx("div", { className: 'nw-row' },
                            HemiGameUI.jsx("span", null, L('weightT')),
                            HemiGameUI.jsx("span", { className: 'fx-step' },
                                H.btn('weight', '−', '', f.id + '|-0.5', p.weight <= 0.5),
                                HemiGameUI.jsx("b", null, p.weight),
                                H.btn('weight', '+', '', f.id + '|0.5', p.weight >= 3))),
                        fights.map((v) => HemiGameUI.jsx("div", { key: v.id, className: 'nw-dim' }, L('battleAt', { at: placeName(v.at), n: signed(Math.round(v.progress)), a: many(v.losses[0]), b: many(v.losses[1]) })))));
                }),
                H.dim(L('frontHint'))));
        },
        supply() {
            const f = mine(), e = env(), s = e.w.strain?.[T().home], food = W.foodGood(e.w), arms = W.armsGood(e.w), hurt = Object.entries(T().damage).filter(([k]) => W.index(T(), e).ctl[e.g.at.get(k)] === T().home);
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                modes(),
                H.stat([[L('foodT'), pct(f.food), L('stockN', { n: months(food).toFixed(1) })], [L('fuelT'), pct(f.fuel), L('stockN', { n: months('oil').toFixed(1) })], [L('armsT'), pct(f.arms), L('stockN', { n: months(arms).toFixed(1) })]]),
                H.slide('u/convoy', L('convoy'), Math.round(f.convoy), L('convoyHint'), 0, 100, '%'),
                H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    sel('u/ration', f.ration, [0, 1, 2, 3].map((k) => [k, L('ra_' + k)]), L('rationT')),
                    sel('u/economy', f.economy, ['civil', 'partial', 'total'].map((k) => [k, L('ec_' + k)]), L('economyT')))),
                H.slide('u/rebuild', L('rebuild'), Math.round(f.rebuild * 100), L('rebuildHint'), 0, 100, '%'),
                H.sec(L('moneyT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.stat([[L('costT'), f.cost.toFixed(1) + '%', L('ofGdp')], [L('budgetT'), f.budget.toFixed(1) + '%', L('ofGdp')], [L('dueT'), f.due.toFixed(2) + '%', L('dueHint')]]),
                    T().payments.filter((p) => [p.from, p.to].includes(T().home)).map((p) => H.dim(L(p.from === T().home ? 'payOut' : 'payIn', { who: nameOf(p.from === T().home ? p.to : p.from), n: p.percent, m: p.until - e.w.month }))))),
                H.sec(L('burdenT'), s ? H.stat([[L('capacityT'), pct(s.load)], [L('shippingT'), pct(s.shipping)], [L('civilT'), pct(Math.min(1, ...Object.values(s.goods)))]]) : H.dim(L('noBurden'))),
                H.sec(L('depotsT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    T().depots.length ? T().depots.map((k) => HemiGameUI.jsx("div", { key: k, className: 'nw-row' },
                        HemiGameUI.jsx("span", null, placeName(k)),
                        H.x('depot', k))) : H.dim(L('noDepot')),
                    M.ui.at && !T().depots.includes(M.ui.at) ? H.btn('depot', L('depotBtn', { at: placeName(M.ui.at) }), '', M.ui.at) : null)),
                hurt.length ? H.sec(L('damageT'), H.table([L('place'), L('damageN')], hurt.sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => [placeName(k), pct(v)]))) : null));
        },
        politics() {
            const f = mine(), e = env(), x = W.index(T(), e), s = W.supportTarget(T(), e, x, f), l = warsOf(), just = f.legitimacy, risk = W.crisisRisk(e, f, s.score), held = Object.keys(T().control).filter((k) => T().control[k] === T().home);
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.meter(f.support, L('support'), f.support < 30 ? 'bad' : f.support < 50 ? 'mid' : 'good'),
                HemiGameUI.jsx("details", { className: 'pp-card pvk-card', "data-k": 'support', open: true },
                    HemiGameUI.jsx("summary", null, L('supportWhy', { n: Math.round(s.value) })),
                    parts(s.parts, 'q_'),
                    H.dim(L('supportHint'))),
                H.meter(f.exhaustion, L('exhaustion'), f.exhaustion > 65 ? 'bad' : f.exhaustion > 35 ? 'mid' : 'good'),
                H.stat([[L('deadT'), many(f.dead)], [L('hiddenT'), many(f.hidden), L('hiddenHint')], [L('captured'), many(f.captured)], [L('influence'), Math.round(f.influence)], [L('loyalty'), Math.round(f.loyalty)], [L('crisisT'), l.length ? pct(risk, 1) : '—', L('perMonth')]]),
                H.stat([[L('fled'), many(f.refugees)], [L('hosted'), many(f.hosted)], [L('level'), L('l_' + f.level)]]),
                l.length && hasParliament() ? H.sec(L('stanceT'), H.table([L('party'), L('seats'), L('stance')], stances(just).sort((a, b) => b.seats - a.seats).map((v) => [H.party(v.p), v.seats, HemiGameUI.jsx("span", { title: v.parts.map((p) => L('k_' + p[0]) + ' ' + signed(p[1])).join(', ') },
                        L(v.yes > 0.65 ? 'forWar' : v.yes < 0.35 ? 'againstWar' : 'splitWar'),
                        " (",
                        pct(v.yes),
                        ")")])), L('stanceHint')) : null,
                H.sec(L('occupiedT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    brief() ? null : H.grid(sel('u/rule', f.rule, ['lenient', 'military', 'exploit'].map((k) => [k, L('ru_' + k)]), L('ruleT'))),
                    H.dim(L('ruHint_' + f.rule)),
                    held.length ? H.table([L('place'), L('unrest'), L('damageN')], held.slice(0, 20).map((k) => [placeName(k), Math.round(T().unrest[k] || 0), pct(T().damage[k] || 0)])) : H.dim(L('noneHeld'))))));
        },
        peace() {
            const w = war();
            if (!w)
                return H.empty(L('atPeace'));
            const e = env(), x = W.index(T(), e), s = goalSide(w), them = s === 'a' ? 'b' : 'a', lead = w[s][0] === T().home, foe = w[them][0];
            const head = HemiGameUI.jsx(HemiGameUI.Fragment, null,
                warPick(),
                warCard(w));
            if (w.deal)
                return HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    head,
                    H.sec(L('termsT'), termList(w.deal.terms)),
                    H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        H.btn('ratify', L('ratifyBtn'), 'nw-primary'),
                        H.btn('breakTruce', L('breakBtn')))));
            const offer = w.offer && w.offer.by === them ? w.offer : null, mineV = offer && W.weigh(T(), e, w, offer.terms, s);
            const d = terms(), ui = M.ui.terms, v = W.weigh(T(), e, w, d, them);
            const land = x.own.flatMap((o, i) => ((w[them].includes(o) && (w[s].includes(x.ctl[i]) || arr(T().claims[x.g.list[i].key]).includes(T().home))) || (o === T().home && (w[them].includes(x.ctl[i]) || arr(T().claims[x.g.list[i].key]).includes(foe))) ? [i] : []));
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                head,
                offer ? HemiGameUI.jsx("div", { className: 'pp-card pvk-card', "data-offer": '1' },
                    HemiGameUI.jsx("b", null, L('offerFrom', { who: nameOf(foe) })),
                    termList(offer.terms),
                    H.dim(L('adviceT') + ' ' + L(mineV.accept ? 'adviceYes' : 'adviceNo')),
                    HemiGameUI.jsx("details", { "data-k": 'advice' },
                        HemiGameUI.jsx("summary", null, L('whyT')),
                        parts(mineV.parts, 'w_')),
                    H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        H.btn('accept', L('acceptBtn'), 'nw-primary'),
                        H.btn('refuse', L('refuseBtn'))))) : null,
                lead ? HemiGameUI.jsx("div", { className: 'pp-card pvk-card' },
                    HemiGameUI.jsx("b", null, L('draftT')),
                    H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        H.num('u/terms/money', ui.money, 0, 5, 0.1, L('moneyN'), '%'),
                        H.num('u/terms/months', ui.months, 6, 240, 6, L('monthsN')),
                        sel('u/terms/payer', ui.payer, [['them', nameOf(foe)], ['us', nameOf(T().home)]], L('payerT')))),
                    HemiGameUI.jsx("div", { className: 'fx-checks' },
                        H.check('u/terms/disarm', ui.disarm, L('disarm')),
                        H.check('u/terms/regime', ui.regime, L('regime')),
                        H.check('u/terms/subject', ui.subject, L('subject'))),
                    land.length ? HemiGameUI.jsx("details", { "data-k": 'cede', open: land.length < 9 },
                        HemiGameUI.jsx("summary", null, L('cedeT')),
                        HemiGameUI.jsx("div", { className: 'fx-checks fx-long' }, land.map((i) => { const k = x.g.list[i].key; return HemiGameUI.jsx("label", { key: k, className: 'nw-check' },
                            HemiGameUI.jsx("input", { type: 'checkbox', checked: !!M.ui.cede?.[k], readOnly: true, "data-a": 'cede', "data-v": k }),
                            " ",
                            placeName(k),
                            " ",
                            HemiGameUI.jsx("small", null,
                                "(",
                                x.own[i] === T().home ? L('giveUp') : L('take'),
                                ")")); }))) : H.dim(L('noLand')),
                    HemiGameUI.jsx("div", { className: 'nw-row' },
                        HemiGameUI.jsx("span", null, L('replyT')),
                        HemiGameUI.jsx("b", { className: v.accept ? 'good' : 'bad' }, L(v.accept ? 'replyYes' : v.value > -10 ? 'replyNear' : 'replyNo'))),
                    HemiGameUI.jsx("details", { "data-k": 'reply' },
                        HemiGameUI.jsx("summary", null, L('whyT')),
                        parts(v.parts, 'w_')),
                    H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        H.btn('offer', L('offerBtn'), 'nw-primary'),
                        w.status === 'active' ? H.btn('truce', L('truceBtn')) : H.btn('breakTruce', L('breakBtn')))),
                    H.dim(L('peaceHint'))) : HemiGameUI.jsx("div", { className: 'pp-card pvk-card' },
                    H.dim(L('notLead')),
                    H.btn('leave', L('leaveBtn')))));
        },
        province() {
            const e = env(), x = W.index(T(), e), i = e.g.at.get(M.ui.at);
            if (i == null)
                return HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    modes(),
                    H.empty(L('pickPlace')),
                    H.dim(L('assumedN', { n: e.g.assumed, all: e.g.list.length })));
            const p = e.g.list[i], k = p.key, d = W.provinceData(shapeOf(k)), o = x.own[i], see = visible(e, x), here = T().units.filter((u) => u.at === k && see(u)), no = !!locked();
            const keys = (l) => arr(l).map(placeName).join(', ');
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                modes(),
                HemiGameUI.jsx("div", { className: 'nw-row' },
                    HemiGameUI.jsx("b", null, placeName(k)),
                    H.badge(landName(p.terrain)),
                    p.city ? H.badge(L('ci_' + p.city)) : null,
                    p.port ? H.badge(L('portN', { n: p.port })) : null),
                H.stat([[L('ownerT'), o ? nameOf(o) : '—'], [L('controlT'), x.ctl[i] ? nameOf(x.ctl[i]) : '—'], [L('infraT'), Math.round(p.infra)], [L('reachT'), W.mayPass(T(), x, T().home, i) && x.ctl[i] ? pct(W.reach(T(), e, x, T().home)[i]) : '—'], [L('damageN'), pct(T().damage[k] || 0)], [L('unrest'), T().unrest[k] != null ? Math.round(T().unrest[k]) : '—']]),
                T().claims[k] ? H.dim(L('claimedBy', { who: T().claims[k].map(nameOf).join(', ') })) : null,
                H.dim(L('linksN', { land: p.land.length, sea: p.sea.length })),
                here.length ? H.table([L('unit'), L('country'), L('men')], here.map((u) => { const s = u.owner === T().home ? W.told(T(), e, u) : W.seen(T(), e, u, true); return [u.owner === T().home ? unitName(u) : typeName(u.type), nameOf(u.owner), u.owner === T().home ? many(s.men) : L('range', { a: many(s.low), b: many(s.high) })]; })) : null,
                H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    o !== T().home || arr(T().claims[k]).includes(T().home) ? H.btn('claim', L(arr(T().claims[k]).includes(T().home) ? 'unclaimBtn' : 'claimBtn'), '', k) : null,
                    x.ctl[i] === T().home ? H.btn('depot', L(T().depots.includes(k) ? 'depotOff' : 'depotHere'), '', k) : null,
                    o && o !== T().home && !W.mayPass(T(), x, T().home, i) && !W.warOf(x, T().home, o) ? H.btn('transit', L('transitBtn', { who: nameOf(o) }), '', o) : null,
                    o && o !== T().home && !W.warOf(x, T().home, o) ? H.btn('letPass', L(T().grants.includes(o + '>' + T().home) ? 'letStop' : 'letBtn', { who: nameOf(o) }), '', o) : null)),
                HemiGameUI.jsx("details", { className: 'pp-card pvk-card', "data-k": 'edit' },
                    HemiGameUI.jsx("summary", null, L('editT')),
                    no ? H.dim('🔒 ' + locked()) : HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        H.dim(L('editHint')),
                        H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                            sel('u/prov/terrain', d.terrain || '', [['', L('defaultT')], ...content.terrains.map((t) => [t.id, landName(t.id)])], L('terrainT')),
                            H.num('u/prov/infra', d.infra ?? Math.round(p.infra), 0, 100, 5, L('infraT')),
                            sel('u/prov/city', d.city ?? 0, [0, 1, 2, 3].map((n) => [n, L('ci_' + n)]), L('cityT')),
                            sel('u/prov/coast', d.coast == null ? '' : d.coast ? '1' : '0', [['', L('autoCoast', { d: L(p.coast ? 'yes' : 'no') })], ['1', L('yes')], ['0', L('no')]], L('coastT')),
                            sel('u/prov/port', d.port ?? '', [['', L('defaultT')], ...[0, 1, 2, 3].map((n) => [n, L('portN', { n })])], L('portT')),
                            H.num('u/prov/people', d.people ?? 0, 0, 1e9, 1000, L('peopleT')))),
                        H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                            sel('u/linkTo', M.ui.linkTo || '', [['', L('linkPick')], ...e.g.list.filter((q) => q.i !== i).sort((a, b) => dist({ at: k }, a.i, e.g) - dist({ at: k }, b.i, e.g)).slice(0, 24).map((q) => [q.key, placeName(q.key)])], L('linkT')),
                            ['land', 'sea', 'cut'].map((m) => H.btn('link', L('lk_' + m), '', m, !M.ui.linkTo)))),
                        ['land', 'sea', 'cut'].filter((m) => arr(d[m]).length).map((m) => H.dim(L('lk_' + m) + ': ' + keys(d[m]))),
                        H.btn('resetProvince', L('resetBtn'), '', k)))));
        },
        record() {
            const done = T().wars.filter((w) => w.status === 'ended');
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                warsOf().concat(T().wars.filter((w) => w.status !== 'ended' && !goalSide(w))).map((w) => HemiGameUI.jsx("div", { key: w.id, className: 'nw-row' },
                    HemiGameUI.jsx("b", null, warName(w)),
                    H.badge(L('s_' + w.status)),
                    chart(w))),
                done.length ? H.sec(L('doneT'), done.slice(0, 15).map((w) => HemiGameUI.jsx("div", { key: w.id, className: 'nw-row' },
                    HemiGameUI.jsx("b", null, warName(w)),
                    H.badge(w.result === 'white' || !w.result ? L('r_white') : L('r_won', { who: nameOf(w[w.result][0]) })),
                    HemiGameUI.jsx("span", { className: 'nw-dim' }, L('lastedN', { n: w.end - w.start })),
                    chart(w)))) : null,
                H.sec(L('logT'), HemiGameUI.jsx("div", { className: 'wr-log' }, T().log.slice(0, 120).map((e, i) => HemiGameUI.jsx("div", { key: i, className: 'nw-dim' },
                    L('dayN', { n: e.day }),
                    " \u00B7 ",
                    text(e)))))));
        },
    };
    on.link = (m) => {
        const k = M.ui.at, to = M.ui.linkTo;
        if (!to || locked())
            return toast(locked() || L('linkPick'));
        const d = W.provinceData(shapeOf(k)), list = new Set(arr(d[m]));
        if (list.has(to))
            list.delete(to);
        else
            list.add(to);
        // 잇기와 끊기가 한 쌍에 함께 남지 않게 한다
        const rest = m === 'cut' ? { land: arr(d.land).filter((x) => x !== to), sea: arr(d.sea).filter((x) => x !== to) } : { cut: arr(d.cut).filter((x) => x !== to) };
        edit(k, { ...rest, [m]: [...list] });
    };
    const avg = (k) => { const l = T().units.filter((u) => u.owner === T().home), e = env(); return l.length ? sum(l.map((u) => W.told(T(), e, u)[k] * u.full)) / sum(l.map((u) => u.full)) : 0; };
    function chart(w) {
        const h = w.history, s = goalSide(w) === 'b' ? -1 : 1;
        if (h.length < 2)
            return null;
        const a = h[0][0], z = Math.max(a + 1, h[h.length - 1][0]);
        return HemiGameUI.jsx("svg", { className: 'wr-chart', viewBox: '0 0 120 30', role: 'img', "aria-label": L('scoreT') },
            HemiGameUI.jsx("line", { x1: '0', x2: '120', y1: '15', y2: '15' }),
            HemiGameUI.jsx("polyline", { points: h.map(([d, v]) => ((d - a) / (z - a)) * 120 + ',' + (15 - (v * s * 14) / 100)).join(' ') }));
    }
    function termList(t) {
        const l = Object.entries(t.cede).map(([k, to]) => L('tm_cede', { at: placeName(k), who: nameOf(to) }));
        if (t.percent > 0 && t.payer)
            l.push(L('tm_money', { who: nameOf(t.payer), n: t.percent, m: t.months }));
        ['regime', 'disarm', 'subject'].forEach((k) => t[k] && l.push(L('tm_' + k, { who: nameOf(t[k]) })));
        return HemiGameUI.jsx("ul", { className: 'wr-terms' }, (l.length ? l : [L('tm_none')]).map((x) => HemiGameUI.jsx("li", { key: x }, x)));
    }
    const M = P.module({
        key: 'war', main: 'world', sub: 'war', after: 'subTabForeign', fresh, views: VIEWS,
        view: Object.fromEntries(VIEWS.map((v) => [v, () => {
                if (!D().on)
                    return HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        H.empty(L('offT'), H.btn('turn', L('onBtn'), 'nw-primary')),
                        H.dim(L('offHint')));
                const block = needs();
                if (block)
                    return block;
                if (!live())
                    return H.empty(L('needCountry'));
                return view[brief() && !BRIEF.includes(v) ? 'overview' : v]();
            }])),
        on,
        saved: (d) => ({ ...d, t: d.t ? W.saved(d.t) : null }),
        clean(d, f) {
            d.on = d.on === true;
            d.npc = d.npc !== false;
            d.law = num(d.law, 1, 0, 3);
            d.bills = obj(d.bills);
            d.protest = typeof d.protest === 'string' ? d.protest : '';
            d.log = arr(d.log);
            d.t = d.t ? W.restore(d.t) : f.t;
            M.ui.units = [];
            dirty = true;
            revision++;
        },
        loaded: () => paint(),
        count(v) {
            if (!D().on || !T())
                return 0;
            if (v === 'overview')
                return T().calls.length;
            return v === 'peace' ? warsOf().filter((w) => w.offer || w.deal).length : 0;
        },
        changed(path, val, old) {
            const k = path.split('/'), f = T() && mine();
            if (k[0] === 'd' || !f)
                return;
            const key = k[1];
            if (key === 'prov') {
                if (locked())
                    return void toast(locked());
                const v = k[2] === 'coast' ? (val === '' ? null : val === '1') : ['city', 'port', 'infra', 'people'].includes(k[2]) ? (val === '' || (k[2] === 'people' && !Number(val)) || (k[2] === 'city' && !Number(val)) ? null : Number(val)) : val;
                edit(M.ui.at, { [k[2]]: v });
                return void (M.ui.prov = {});
            }
            if (key === 'war0')
                return;
            const set = { posture: (v) => force('posture', v), rule: (v) => force('rule', v), convoy: (v) => force('convoy', Number(v)), rebuild: (v) => force('rebuild', Number(v) / 100), ration: (v) => force('ration', Number(v)) };
            if (set[key]) {
                set[key](val);
                M.touched = true;
                noteStateTouched();
            }
            if (key === 'economy') {
                // 총력전 경제는 동원과 같은 허락이 있어야 한다
                if (val === 'total' && !ruled() && !martial() && D().law < 2) {
                    toast(L('ecLaw'));
                    delete M.ui.economy;
                    return;
                }
                force('economy', val);
                M.touched = true;
                noteStateTouched();
            }
            if (key === 'chief' && picked()[0])
                picked()[0].commander = val;
            if (key === 'rename' && picked()[0])
                picked()[0].name = String(val).trim().slice(0, 40) || picked()[0].name;
            if (key === 'war')
                dropTerms();
            void old;
        },
        day(c) {
            if (D().on)
                days(c.days);
        },
        bill: {
            declare(a, passed) {
                delete D().bills['to:' + a.at];
                if (passed)
                    begin(a);
            },
            confirm(a, passed) {
                const w = T()?.wars.find((x) => x.id === a.war);
                if (!w || w.status === 'ended')
                    return;
                if (passed) {
                    w.vote = 0;
                    // 늦게라도 승인하면 다시 공격할 수 있다
                    T().barred = T().barred.filter((id) => id !== w.id);
                }
                else if (!T().barred.includes(w.id))
                    bar(w);
            },
            level(a, passed) {
                if (!passed || !T())
                    return;
                D().law = Math.max(D().law, a.to);
                mine().target = a.to;
                tell([{ day: T().day, kind: 'mobilised', a: T().home, b: '', detail: String(a.to) }]);
            },
        },
    });
    const L = M.L;
    M.ui.prov = {};
    M.ui.terms = null;
    // 최소 단계에서는 정치적 결정과 결과만 보인다
    Object.assign(window.HemiSideViews.subTabWar, {
        list: () => VIEWS.filter((v) => !brief() || BRIEF.includes(v)).map((v) => ({ id: v, label: L('v_' + v), count: D().on ? M.def.count(v) : 0 })),
    });
    HemiPlay.listen((id) => {
        if (id !== 'depth_military')
            return;
        if (brief() && !BRIEF.includes(M.ui.view))
            M.ui.view = 'overview';
        M.render();
        paint();
    });
    window.addEventListener('hemi-world-map-changed', (e) => {
        if (e.detail?.layer === 'zones')
            return;
        dirty = true;
        if (e.detail?.source !== 'war')
            paint();
    });
    window.addEventListener('hemi-geography-changed', (e) => {
        const d = e.detail;
        if (d && !d.structure && !d.records.length && !d.definitions.some((k) => k === 'links'))
            return;
        dirty = true;
        paint();
    });
    const attach = () => window.HemiWorldMap?.attach?.(board);
    if (window.HemiWorldMap)
        attach();
    else
        window.addEventListener('load', attach, { once: true });
    // 시대 확장이 먼저 불려 있으면 그 목록으로 시작한다
    window.addEventListener('load', () => {
        try {
            const next = window.HemiEra?.military?.();
            if (next)
                window.HemiWar.useCatalog(next);
        }
        catch (x) {
            console.error('[war] era', x);
        }
    }, { once: true });
    M.api = { live, env, beside, begin, days, terms, command, board, stances, verdict, apply };
    P.rule('war', {
        cond: {
            war_active: (v) => P.cmp(D().on && T() ? warsOf().filter((w) => w.status === 'active').length : 0, v),
            war_value: (v) => P.cmp(D().on && T() && mine() ? (v.of === 'score' ? (warsOf()[0] ? score(warsOf()[0]) : 0) : v.of === 'dead' ? mine().dead : mine()[['support', 'exhaustion', 'level'].includes(v.of) ? v.of : 'support']) : 0, v),
        },
        eff: {
            war_declare: (v) => {
                const e = live(), id = e && Object.keys(e.w.countries).find((k) => k !== e.w.home && nameOf(k) === String(v.name || '').trim()), out = [];
                if (!id)
                    return;
                const [a, b] = v.of === 'them' ? [id, e.w.home] : [e.w.home, id];
                if (!W.declareError(T(), e, a, b))
                    W.declare(T(), e, a, b, 'incident', 'punish', out);
                tell(out);
                M.done();
                paint();
            },
            war_value: (v) => {
                if (!live())
                    return;
                const k = ['support', 'exhaustion', 'legitimacy'].includes(v.of) ? v.of : 'support';
                mine()[k] = clamp(mine()[k] + num(v.value));
                M.done();
            },
        },
    });
    P.css('.wr-layer { pointer-events: none; } .wr-unit { pointer-events: auto; cursor: pointer; } .wr-unit > rect:first-of-type { fill: #f3f0e6; stroke: #1a1d21; stroke-width: 1.4; } .wr-unit .wr-flag { stroke: none; } .wr-unit text { font: 700 9px system-ui, sans-serif; text-anchor: middle; fill: #16191d; }' +
        '.wr-unit.me > rect:first-of-type { stroke-width: 2.4; } .wr-unit.on > rect:first-of-type { fill: #ffe27a; stroke: #b56a00; } .wr-mark { fill: none; stroke: #16191d; stroke-width: 1.8; } .wr-mark .wr-dot { fill: #16191d; } .wr-org { fill: #2f9e5b; }' +
        '.wr-value text { text-anchor: middle; font-weight: 700; fill: #fff; stroke: #101418; stroke-width: .22em; paint-order: stroke; } .wr-line line { stroke: #ff3b30; stroke-linecap: butt; paint-order: stroke; filter: drop-shadow(0 0 1px #000); } .wr-path { fill: none; stroke: #fff; stroke-dasharray: 6 4; vector-effect: none; filter: drop-shadow(0 0 1px #000); } .wr-path.hit { stroke: #ffb020; stroke-dasharray: none; }' +
        '.wr-battle circle { fill: #7a1420; stroke: #fff; stroke-width: 1.5; } .wr-battle path { stroke: #fff; stroke-width: 2.2; } .wr-battle text { font: 700 10px system-ui, sans-serif; text-anchor: middle; fill: #fff; paint-order: stroke; stroke: #000; stroke-width: 2.5px; } .wr-aim { fill: none; stroke: #fff; stroke-dasharray: 5 3; } .wr-depot { fill: #ffd166; stroke: #111; }' +
        '.wr-parts, .wr-terms { list-style: none; margin: 6px 0 0; padding: 0; display: flex; flex-direction: column; gap: 3px; font-size: .78rem; color: var(--pv-dim); } .wr-parts li { display: flex; justify-content: space-between; gap: 10px; } .wr-terms li { color: var(--pv-text); } .wr-terms li::before { content: "· "; }' +
        '.pvk b.good, .wr-parts b.good { color: #3f9d63; } .pvk b.bad, .wr-parts b.bad { color: #d9534f; } html[data-theme-family="modern"] .pvk :is(b.good) { color: color-mix(in srgb, #2b8a50 75%, var(--pv-text)); } html[data-theme-family="modern"] .pvk :is(b.bad) { color: color-mix(in srgb, #c93a36 78%, var(--pv-text)); }' +
        '.wr-score { position: relative; height: 10px; background: var(--pv-soft); border: 1px solid var(--pv-line); } .wr-score::after { content: ""; position: absolute; left: 50%; top: -3px; bottom: -3px; width: 1px; background: var(--pv-dim); } .wr-score i { position: absolute; top: 0; bottom: 0; background: #3f9d63; } .wr-score i.bad { background: #d9534f; }' +
        '.wr-list :is(th, td) { white-space: nowrap; padding-inline: 5px; } .wr-list :is(th, td):first-child { width: 22px; } .wr-list { max-height: 300px; overflow: auto; scrollbar-gutter: stable; } .wr-log { max-height: 320px; overflow-y: auto; scrollbar-gutter: stable; display: flex; flex-direction: column; gap: 3px; } .wr-chart { width: 120px; height: 30px; } .wr-chart polyline { fill: none; stroke: var(--pv-text); stroke-width: 1.5; } .wr-chart line { stroke: var(--pv-line); }');
    void showCustomAlert;
})();
