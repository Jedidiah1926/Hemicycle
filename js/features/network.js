// Generated from frontend/screens/features/network.jsx by npm run build.
// ===== 권력 관계망 — 국가 › 권력 관계망 =====
// 권력집단끼리의 방향 있는 관계. 계산은 frontend/src/core/power-network/, 여기서는 나라의 상태를 읽어 넘기고 결과를 화면과 다른 기능에 잇는다.
//   읽는 곳: 연결(links.jsx)의 governance — 집단의 형편과 통치 기반. 넘기는 곳: 같은 governance의 network 입력, 기관 부패도, 국가채무
//   전체 연동이 꺼져 있으면 멈추고, 아무 효과도 주지 않는다
/* global i18n, gameSession, ideologySortKey */
(function () {
    'use strict';
    const P = window.HemiKit, N = window.HemiElection?.powerNetwork;
    if (!P || !N || !P.mods.links)
        return;
    const { H, arr, num, sum, clamp, r1, signed } = P;
    const links = P.mods.links, weights = HemiElection.spillovers;
    const LOG = 120, SHOWN = 8;
    const fresh = () => ({ net: N.fresh(), log: [] });
    const awake = () => !!M.D && links.api.awake();
    const level = () => HemiPlay.depth('politics');
    // ---- 나라의 상태 읽기 ----
    // 이념 목록의 순서(왼쪽 → 오른쪽)에서 정당의 자리. 나라마다 이념을 바꾸어도 그 순서를 따른다
    function leaning(list) {
        const all = arr(simState.ideologies), total = sum(list.map((p) => P.seatsOf(p, 'house') || 0)) || list.length;
        if (!list.length || all.length < 2)
            return undefined;
        return sum(list.map((p) => {
            const at = Math.floor(ideologySortKey(p.ideologyId) / 1000);
            const side = at < all.length ? (2 * at) / (all.length - 1) - 1 : 0;
            return (side * ((P.seatsOf(p, 'house') || 0) || (total === list.length ? 1 : 0))) / total;
        }));
    }
    function headName() {
        const o = simState.govType === 'collective' ? simState.collectiveChair
            : simState.govType === 'presidential' || !simState.pm?.name ? simState.president : simState.pm;
        return o?.name || simState.president?.name || '';
    }
    function input(g = links.api.governance()) {
        if (!g)
            return null;
        const press = window.HemiMedia?.state?.press, court = P.mods.court?.D, rules = HemiRegime.rules(), states = links.D.regime.states;
        // 권력이 한 사람에게 모인 정도: 체제가 따로 재는 값이 있으면 그것, 없으면 제도의 민주성에서
        const grip = states.grip ?? states.rule;
        return {
            leader: headName() + '|' + g.model,
            actors: [
                { id: 'leader', influence: g.authority, organization: g.administration, satisfaction: 50, hard: 40 },
                ...g.groups.filter((a) => a.active).map((a) => ({ id: a.id, influence: a.influence, organization: a.organization, satisfaction: a.satisfaction, hard: a.politics.hard })),
            ],
            climate: {
                freedom: press?.freedom, censorship: !!press?.censor?.on, independence: court?.judges?.length ? court.indep : rules.democracy,
                martial: P.martial(), tension: P.mods.civil?.D?.tension, coercion: g.coercion, information: g.information,
                audit: weights.efficiency(links.D.integrity.audit), market: window.HemiEconomy?.ready ? num(HemiEconomy.state.sys, 0.5) : undefined,
                personal: grip == null ? 0.6 * (1 - rules.democracy / 100) : (1 + grip) / 2, autonomy: rules.localAutonomy,
                ruling: leaning(P.rulers()), opposition: leaning(P.realParties().filter((p) => !P.isGov(p))),
                pillars: g.pillars, signals: g.signals,
            },
        };
    }
    // governance가 물을 때마다 부르므로 같은 실행 안에서는 한 번만 계산한다. x에는 아직 관계망이 들어 있지 않다
    let cache = null, tick = 0;
    function effects(x) {
        if (!awake() || !M.D.net.clock)
            return undefined;
        if (cache)
            return cache;
        cache = N.networkEffect(M.D.net, weights.governance(x).groups, [0.5, 1, 1.7][links.D.power] || 1);
        queueMicrotask(() => { cache = null; });
        return cache;
    }
    const changed = () => { cache = null; tick++; shown = null; };
    // ---- 사건 ----
    const name = (id) => (id === 'leader' ? L('leader') : i18n('sim.groups.' + id));
    // 정부가 모르는 일 — 몰래 맺은 협력과 드러나지 않은 유착, 덮은 제보
    const secret = (e) => ['graft', 'graftEnd', 'coverup', 'whistle', 'divided'].includes(e.kind) ||
        (e.kind === 'informal' && N.reported(M.D.net, e.a, e.b, info()).pact === '');
    const info = () => links.api.governance()?.information ?? 50;
    const text = (e) => L('e_' + e.kind, { a: name(e.a), b: e.b ? name(e.b) : '', t: e.t ? name(e.t) : '' });
    function record(e, key) {
        const row = { k: e.kind, a: e.a, key: key ?? P.nowKey() };
        if (e.b)
            row.b = e.b;
        if (e.target)
            row.t = e.target;
        if (e.why?.length)
            row.why = e.why;
        if (e.kind !== 'divided' && secret(e))
            row.s = 1;
        M.D.log.unshift(row);
        if (M.D.log.length > LOG)
            M.D.log.length = LOG;
        return row;
    }
    function react(e) {
        if (e.kind !== 'scandal' && e.kind !== 'chain')
            return;
        // 드러난 유착만 기관의 감사 · 수사로 넘긴다. 그 뒤의 기소와 재판은 기존 기관 사건이 맡는다
        const offices = Object.keys(N.groupOf).filter((k) => N.groupOf[k] === e.a || N.groupOf[k] === e.b).filter((k) => weights.agencies.includes(k));
        offices.slice(0, 2).forEach((k) => links.api.investigate(k));
        const governs = ['leader', 'ruling', 'insiders'].some((k) => k === e.a || k === e.b);
        if (governs)
            links.api.act.appr(e.kind === 'scandal' ? -2 : -0.8);
        const press = window.HemiMedia?.state?.press;
        if (e.kind === 'scandal' && num(press?.freedom, 50) >= 40 && !press?.censor?.on && P.NW?.publishNew)
            P.NW.publishNew({ title: text({ ...e }), type: 'politics', body: L('newsBody', { a: name(e.a), b: name(e.b) }) });
    }
    function day(c) {
        if (!awake() || c.days <= 0)
            return;
        bridge();
        const at = input();
        if (!at)
            return;
        const { events, bill } = N.advance(M.D.net, at, c.days, () => gameSession.random());
        changed();
        for (const [id, v] of Object.entries(bill.agencies))
            links.api.erode(id, v);
        // 유착으로 새는 돈. 국고의 부패도와 겹치지 않게 국고에는 부패를 더하지 않는다
        owed += bill.waste;
        const due = Math.floor(owed * 100) / 100;
        if (due > 0 && P.econ()) {
            P.addEcon('debt', due);
            owed -= due;
        }
        for (const e of events) {
            record(e, c.before ? P.keyAdd(c.before, e.offset) : undefined);
            react(e);
        }
        const g = links.api.governance(), lost = events.find((e) => e.kind === 'withdraw' && g?.pillars.some((p) => p.id === e.a));
        if (lost)
            P.toast(text(lost));
        M.touched = true;
    }
    let owed = 0;
    // 다른 기능이 집단에 한 일 — 기억 · 공포만 남긴다. 충성도와 조직력은 그 기능이 이미 바꾸었다
    function note(kind, id = '', weight) {
        if (!awake() || !M.D.net.clock)
            return false;
        const court = P.mods.court?.D, hit = N.note(M.D.net, kind, id, (court?.judges?.length ? court.indep : HemiRegime.rules().democracy) / 100, weight);
        if (hit)
            changed();
        return hit;
    }
    // 선거제도 기능이 있으면 그 사건을 듣는다 (docs/design/POWER_NETWORK_INTEGRATION.md)
    let heard = null;
    function bridge() {
        const b = window.HemiElectoral?.bridge;
        if (!b?.listen || heard === b)
            return;
        heard = b;
        b.listen((e) => { if (awake() && M.D.net.clock && N.outside(M.D.net, e || {}))
            changed(); });
    }
    // ---- 화면이 읽는 값 ----
    // 날짜가 아직 흐르지 않았으면 지금 형편에서 시작될 관계를 보여 준다. 세이브에는 적지 않는다
    let shown = null;
    function model() {
        if (shown)
            return shown;
        const g = links.api.governance(), x = input(g);
        let s = M.D.net;
        if (!s.clock) {
            s = N.fresh();
            N.ensure(N.frame(x), s);
        }
        shown = { g, x, s, ids: x.actors.map((a) => a.id), fixed: N.frame(x), support: N.coalition(g.pillars, s.withdrawn) };
        queueMicrotask(() => { shown = null; });
        return shown;
    }
    const real = () => M.ui.real ?? !links.D.uncertain;
    const KNOWN = ['trust', 'hostility', 'collusion', 'interest', 'ideology', 'economic', 'personnel', 'rivalry', 'leverage'];
    function value(a, b, d) {
        const { s, fixed, x } = model();
        if (d === 'net')
            return Math.round(value(a, b, 'trust') - value(a, b, 'hostility'));
        const at = N.stored.indexOf(d);
        if (at < 0)
            return fixed.fixed[d][fixed.ids.indexOf(a) * fixed.n + fixed.ids.indexOf(b)];
        if (real())
            return s.edges[N.key(a, b)]?.[at] ?? 0;
        return KNOWN.includes(d) ? N.reported(s, a, b, x.climate.information)[d] : null;
    }
    const pactOf = (a, b) => {
        const { s, x } = model();
        if (!real())
            return N.reported(s, a, b, x.climate.information).pact;
        return N.pactsOf(s, a).filter((p) => p.members.includes(b)).sort((p, q) => ORDER.indexOf(p.kind) - ORDER.indexOf(q.kind))[0]?.kind || '';
    };
    const ORDER = ['formal', 'informal', 'balance', 'front', 'issue'];
    const stance = (a, b) => N.standing(value(a, b, 'net'), pactOf(a, b));
    const graftOf = (a, b) => Math.min(value(a, b, 'collusion'), value(b, a, 'collusion'));
    const grade = (v) => (v >= N.ILLICIT ? 'illicit' : v >= N.GREY ? 'grey' : 'normal');
    const at = () => (model().ids.includes(M.ui.at) ? M.ui.at : model().ids[1]);
    const other = () => (model().ids.includes(M.ui.to) && M.ui.to !== at() ? M.ui.to : '');
    const visible = (row) => real() || !row.s;
    const causes = (why) => arr(why).map((k) => L('c_' + k)).join(' · ');
    const rows = (list) => list.map((e, i) => (HemiGameUI.jsx("div", { className: "pn-log", key: i, "data-event": e.k },
        HemiGameUI.jsx("small", { className: "nw-dim" }, P.dateText(e.key)),
        HemiGameUI.jsx("span", null,
            text({ kind: e.k, ...e }),
            e.s ? HemiGameUI.jsx("em", null,
                " \u00B7 ",
                L('secret')) : '',
            e.why ? HemiGameUI.jsx("small", { className: "nw-dim" },
                " \u00B7 ",
                L('because'),
                " ",
                causes(e.why)) : ''))));
    const names = (list) => list.map(name).join(', ');
    const pick = (path, cur, none, skip) => H.sel(path, cur, [...(none ? [['', none]] : []), ...model().ids.filter((id) => id !== skip).map((id) => [id, name(id)])], L(path === 'u/at' ? 'pickA' : 'pickB'));
    const modes = () => (HemiGameUI.jsx("div", { className: "pp-seg", role: "group", "aria-label": L('source') }, [['real', true], ['told', false]].map(([k, v]) => (HemiGameUI.jsx("button", { type: "button", key: k, "data-a": "source", "data-v": k, className: real() === v ? 'on' : '', "aria-pressed": String(real() === v) }, L(k))))));
    const account = (title, a) => (HemiGameUI.jsx("div", { className: "pn-why" },
        HemiGameUI.jsx("b", null,
            title,
            " ",
            Math.round(a.now),
            " \u2192 ",
            Math.round(a.goal)),
        HemiGameUI.jsx("div", null, a.parts.slice(0, 6).map((p) => HemiGameUI.jsx("span", { key: p.id, className: p.value > 0 ? 'more' : 'less' },
            L('c_' + p.id),
            " ",
            p.value > 0 ? '▲' : '▼',
            Math.abs(p.value).toFixed(2))))));
    function pairCard(a, b) {
        const { s, x } = model(), show = level() === 'full' ? N.dimensions : ['trust', 'hostility', 'collusion', 'economic', 'personnel'];
        const why = real() && N.explain(s, x, a, b), past = s.past[N.key(a, b)] || [];
        return H.card(HemiGameUI.jsx(HemiGameUI.Fragment, null,
            HemiGameUI.jsx("b", null,
                name(a),
                " \u2194 ",
                name(b)),
            H.dim(L('bothWays')),
            H.table([L('dim'), name(a) + ' → ' + name(b), name(b) + ' → ' + name(a)], show.map((d) => [L('d_' + d), ...[[a, b], [b, a]].map(([i, j]) => {
                    const v = value(i, j, d);
                    return v == null ? L('unknown') : Math.round(v);
                })])),
            why && level() !== 'auto' && HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.dim(L('heading', { a: name(a), b: name(b) })),
                account(L('d_trust'), why.trust),
                account(L('d_hostility'), why.hostility),
                (N.isPublic(a) || N.isPublic(b)) && account(L('d_collusion'), why.collusion)),
            real() && past.length > 1 && HemiGameUI.jsx("p", null,
                L('trend'),
                " ",
                past.map((v) => signed(v, 0)).join(' → '))));
    }
    const off = () => H.empty(L('offT'), H.btn('wake', i18n('pv.links.turnOn'), 'nw-primary'));
    const guarded = (f) => () => (awake() ? f() : off());
    const view = {
        now: guarded(() => {
            const recent = M.D.log.filter((e) => visible(e) && !['issue', 'lapse'].includes(e.k)).slice(0, 8); // 잦은 정책별 협력은 변화 기록에서 본다
            const { g, s, support } = model(), fear = (id) => s.edges[N.key(id, 'leader')]?.[1] ?? 0;
            const moods = [['terror', s.terror], ['talent', s.talent], ['hidden', s.hidden]];
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                !s.clock || s.clock < 2 ? H.dim(L('start')) : '',
                modes(),
                H.sec(L('supportT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    HemiGameUI.jsx("p", { "data-support": support.margin > 0 ? 'holds' : 'short' }, L(support.margin > 0 ? 'holds' : 'short', { n: Math.round(support.behind), m: Math.abs(Math.round(support.margin)) })),
                    H.table([L('group'), L('weight'), L('pivot'), L('backing'), L('state')], support.rows.map((p) => {
                        const told = p.id === 'legislature' ? p.backing : clamp(p.backing + (fear(p.id) / 100) * (1 - g.information / 100) * (100 - p.backing) * 0.9);
                        return [
                            p.id === 'legislature' ? i18n('sim.model.legislature') : name(p.id), p.weight + '%', Math.round(100 * p.pivot) + '%',
                            Math.round(real() ? p.backing : told) + (real() && told - p.backing >= 5 ? ' (' + L('told') + ' ' + Math.round(told) + ')' : ''),
                            HemiGameUI.jsx(HemiGameUI.Fragment, null,
                                H.badge(L(real() && s.withdrawn[p.id] != null ? 'gone' : p.support || (!real() && told >= 50) ? 'behind' : 'against'), p.support ? 'good' : 'bad'),
                                p.vital ? HemiGameUI.jsx(HemiGameUI.Fragment, null,
                                    " ",
                                    HemiGameUI.jsx("small", null,
                                        "\u00B7 ",
                                        L('vital'))) : ''),
                        ];
                    })),
                    H.dim(L('needed', { l: support.needed.map((id) => (id === 'legislature' ? i18n('sim.model.legislature') : name(id))).join(', ') }))), L('supportH')),
                level() !== 'auto' && H.sec(L('moodT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.stat(moods.map(([k, v]) => [L('m_' + k), Math.round(v)])),
                    H.dim(L('moodH')))),
                level() !== 'auto' && actionsPanel(),
                H.sec(L('recent'), rows(recent).length ? rows(recent) : H.dim(L('noLog')))));
        }),
        map: guarded(() => {
            const a = model().ids.includes(M.ui.at) ? M.ui.at : '', b = a && other(), { ids } = model(), rest = ids.filter((id) => id !== a);
            const by = (want) => rest.filter((id) => want.includes(stance(a, id))).sort((x, y) => Math.abs(value(a, y, 'net')) - Math.abs(value(a, x, 'net')));
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.btn('disp', L('showMap'), 'nw-primary'),
                    modes())),
                H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    pick('u/at', a, L('anyone')),
                    a && pick('u/to', b, L('anyone'), a),
                    H.sel('u/show', M.ui.show || 'all', ['all', 'ally', 'enemy', 'graft'].map((k) => [k, L('s_' + k)]), L('show')))),
                a ? HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    HemiGameUI.jsx("p", null,
                        L('allies'),
                        " \u00B7 ",
                        names(by(['ally', 'friendly'])) || L('none')),
                    HemiGameUI.jsx("p", null,
                        L('foes'),
                        " \u00B7 ",
                        names(by(['hostile', 'tense'])) || L('none')),
                    b ? pairCard(a, b) : H.dim(L('pickPair'))) : H.dim(L('mapPick', { n: SHOWN }))));
        }),
        matrix: guarded(() => (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.btn('disp', L('showMatrix'), 'nw-primary'),
                modes())),
            H.sel('u/dim', M.ui.dim || 'net', [['net', L('d_net')], ...N.dimensions.map((d) => [d, L('d_' + d)])], L('dim')),
            H.dim(L('h_' + (M.ui.dim || 'net'))),
            H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                pick('u/at', at()),
                pick('u/to', other(), L('anyone'), at()))),
            other() ? pairCard(at(), other()) : H.dim(L('pickCell'))))),
        pacts: guarded(() => {
            const { s } = model(), list = s.pacts.filter((p) => real() || p.members.some((a) => p.members.some((b) => a !== b && pactOf(a, b))));
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                modes(),
                H.sec(L('pactsT'), list.length ? [...list].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)).map((p) => (HemiGameUI.jsx("div", { className: "pn-row", key: p.id, "data-pact": p.kind },
                    HemiGameUI.jsx("b", null, names(p.members)),
                    HemiGameUI.jsx("span", null,
                        L('p_' + p.kind),
                        p.target ? ' · ' + L('versus', { t: name(p.target) }) : ''),
                    HemiGameUI.jsx("small", { className: "nw-dim" },
                        L('sinceDays', { n: Math.round(p.age) }),
                        p.left ? ' · ' + L('leftDays', { n: Math.ceil(p.left) }) : '')))) : H.dim(L('none')), L('pactsH')),
                H.sec(L('goneT'), real() ? HemiGameUI.jsx("p", null, names(Object.keys(s.withdrawn)) || L('none')) : H.dim(L('untold'))),
                H.sec(L('neutralT'), HemiGameUI.jsx("p", null, names(Object.keys(s.neutral)) || L('none')))));
        }),
        graft: guarded(() => {
            const { ids } = model(), list = [];
            ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => {
                if (!N.isPublic(a) && !N.isPublic(b))
                    return;
                const v = graftOf(a, b), help = Math.min(value(a, b, 'trust'), value(b, a, 'trust'));
                if (v >= 20 || (help >= 65 && pactOf(a, b)))
                    list.push({ a, b, v, help });
            }));
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                modes(),
                H.dim(L('graftH')),
                list.length ? H.table([L('group'), L('d_collusion'), L('d_trust'), L('kind')], list.sort((x, y) => y.v - x.v).slice(0, 24).map((x) => [
                    name(x.a) + ' · ' + name(x.b), Math.round(x.v), Math.round(x.help), H.badge(L('g_' + grade(x.v)), { normal: 'good', grey: 'mid', illicit: 'bad' }[grade(x.v)]),
                ])) : H.dim(L('none')),
                H.dim(L('graftCost'))));
        }),
        log: guarded(() => {
            const list = M.D.log.filter(visible).filter((e) => !M.ui.of || [e.a, e.b, e.t].includes(M.ui.of));
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                modes(),
                H.sel('u/of', M.ui.of || '', [['', L('everyone')], ...model().ids.map((id) => [id, name(id)])], L('group')),
                list.length ? rows(list) : H.dim(L('noLog'))));
        }),
    };
    // ---- 직접 개입 ----
    const PAIRED = ['mediate', 'divide', 'expose'];
    const allowed = () => (level() === 'full' ? N.actions : level() === 'guided' ? N.actions.filter((k) => !['divide', 'purge'].includes(k)) : []);
    const purgeable = (id) => id !== 'leader' && value(id, 'leader', 'personnel') >= 15;
    function ready(k) {
        const a = at(), b = other(), { s } = model();
        if (s.rest > 0 || a === 'leader')
            return false;
        if (PAIRED.includes(k))
            return !!b && (b !== 'leader' || k === 'expose');
        if (k === 'pledge')
            return pactOf(a, 'leader') !== 'formal';
        return k !== 'purge' || (purgeable(a) && links.api.canPurge(a));
    }
    function actionsPanel() {
        const a = at(), b = other(), { s, x } = model();
        return H.sec(L('actT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
            H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                pick('u/at', a),
                pick('u/to', b, L('anyone'), a))),
            s.rest > 0 && HemiGameUI.jsx("p", null, L('rest', { n: s.rest })),
            allowed().map((k) => {
                const ok = ready(k), odds = ok && ['pledge', 'mediate', 'divide', 'expose'].includes(k) ? N.odds(s, x, k, a, b || undefined) : null;
                return (HemiGameUI.jsx("div", { className: "pn-row", key: k },
                    H.btn('act', L('a_' + k), '', k, !ok),
                    HemiGameUI.jsx("small", { className: "nw-dim" },
                        odds != null ? L(k === 'divide' ? 'hide' : 'odds', { n: Math.round(100 * odds) }) + ' · ' : '',
                        L('ah_' + k))));
            })), L('actH'));
    }
    // ---- 그림 ----
    // 양쪽 목록은 선택과 무관하게 고정하고 선은 가운데 통로에만 그린다.
    const W = 760, w = 206, h = 58;
    const short = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
    const TONE = { ally: 'good', friendly: 'good', neutral: 'calm', tense: 'warm', hostile: 'bad' };
    function near(a) {
        const show = M.ui.show || 'all', { ids } = model();
        return ids.filter((id) => id !== a).map((id) => {
            const one = value(a, id, 'net'), two = value(id, a, 'net'), pact = pactOf(a, id), graft = graftOf(a, id);
            return { id, one, two, pact, graft, kind: stance(a, id), pull: (pact ? 50 : 0) + Math.max(Math.abs(one), Math.abs(two)) + (graft >= N.GREY ? graft / 2 : 0) };
        }).filter((r) => show === 'all' || (show === 'ally' ? r.pact || (r.one + r.two) / 2 >= 30 : show === 'enemy' ? Math.min(r.one, r.two) <= -10 : r.graft >= 20))
            .sort((x, y) => (show === 'graft' ? y.graft - x.graft : y.pull - x.pull)).slice(0, SHOWN);
    }
    function drawMap(box) {
        const { ids } = model(), q = ids.includes(M.ui.at) ? M.ui.at : '', list = q ? near(q) : [], by = new Map(list.map((r) => [r.id, r]));
        const HH = Math.ceil(ids.length / 2) * 68 + 12;
        const side = (id) => ids.indexOf(id) % 2 ? 1 : -1;
        const spot = (id) => [W / 2 + side(id) * 270, 40 + Math.floor(ids.indexOf(id) / 2) * 68];
        const ports = (dir) => ids.filter(id => by.has(id) && side(id) === dir);
        const hubHeight = Math.max(64, 30 * Math.max(ports(-1).length, ports(1).length) + 14);
        function spoke(a, b) {
            const out = a === q, id = out ? b : a, dir = side(id), rows = ports(dir);
            const offset = out ? -7 : 7;
            const x = W / 2 + dir * 76, y = HH / 2 + (rows.indexOf(id) - (rows.length - 1) / 2) * 30 + offset;
            const [cx, cy] = spot(id), end = cx - dir * (w / 2 + 5), mid = (end + x) / 2;
            const startY = cy + offset;
            return out
                ? `M${x} ${y} C${mid} ${y} ${mid} ${startY} ${end} ${startY}`
                : `M${end} ${startY} C${mid} ${startY} ${mid} ${y} ${x} ${y}`;
        }
        HemiGameUI.surface(box, (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            HemiGameUI.jsx("h3", null, q ? L('mapOf', { a: name(q) }) : L('v_map')),
            H.dim(L(q ? 'mapH' : 'mapPick', { n: SHOWN })),
            HemiGameUI.jsx("svg", { className: "pn-svg", viewBox: `0 0 ${W} ${HH}`, role: "group", "aria-label": L('v_map') },
                HemiGameUI.jsx("defs", null, ['good', 'calm', 'warm', 'bad'].map((t) => (HemiGameUI.jsx("marker", { key: t, id: 'pn-' + t, viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "11", markerHeight: "11", markerUnits: "userSpaceOnUse", orient: "auto" },
                    HemiGameUI.jsx("path", { d: "M0 0 L10 5 L0 10 L2 5 Z", className: 'pn-' + t }))))),
                q && HemiGameUI.jsx("g", { className: "pn-hub", transform: `translate(${W / 2} ${HH / 2})`, "aria-hidden": "true" },
                    HemiGameUI.jsx("rect", { x: "-71", y: -hubHeight / 2, width: "142", height: hubHeight }),
                    HemiGameUI.jsx("text", { textAnchor: "middle", dy: "5" },
                        short(name(q), /[가-힣]/.test(name(q)) ? 8 : 14),
                        HemiGameUI.jsx("title", null, name(q)))),
                list.flatMap((r) => [[q, r.id, r.one], [r.id, q, r.two]].map(([a, b, v]) => {
                    const tone = TONE[N.standing(v, r.pact)];
                    return HemiGameUI.jsx("path", { key: a + '>' + b, "data-from": a, "data-to": b, className: 'pn-e pn-' + tone + (r.graft >= N.GREY ? ' graft' : ''), d: spoke(a, b), strokeWidth: r1(1.5 + Math.abs(v) / 28), markerEnd: `url(#pn-${tone})` },
                        HemiGameUI.jsx("title", null,
                            name(a),
                            " \u2192 ",
                            name(b),
                            " ",
                            signed(v, 0)));
                })),
                ids.map((id) => {
                    const [x, y] = spot(id), r = by.get(id), label = name(id);
                    return (HemiGameUI.jsx("g", { key: id, className: 'pn-n' + (id === q ? ' on' : '') + (q && id !== q && !r ? ' off' : ''), "data-a": "node", "data-v": id, role: "button", tabIndex: "0", "aria-pressed": String(id === q), "aria-label": label + (r ? ' · ' + L('k_' + r.kind) : ''), transform: `translate(${r1(x)} ${r1(y)})` },
                        HemiGameUI.jsx("rect", { x: -w / 2, y: -h / 2, width: w, height: h }),
                        HemiGameUI.jsx("text", { textAnchor: "middle", dy: r ? -5 : 5 },
                            short(label, /[가-힣]/.test(label) ? 12 : 21),
                            HemiGameUI.jsx("title", null, label)),
                        r && HemiGameUI.jsx("text", { className: "pn-tag", textAnchor: "middle", y: 17 },
                            r.pact ? L('p_' + r.pact) : L('k_' + r.kind),
                            " ",
                            signed(r.one, 0),
                            " / ",
                            signed(r.two, 0),
                            r.graft >= N.GREY ? ' · ' + L('g_' + grade(r.graft)) : '')));
                })),
            HemiGameUI.jsx("div", { className: "pn-key" }, [['good', 'k_friendly'], ['calm', 'k_neutral'], ['warm', 'k_tense'], ['bad', 'k_hostile']].map(([t, k]) => HemiGameUI.jsx("span", { key: t, className: 'pn-' + t },
                HemiGameUI.jsx("svg", { viewBox: "0 0 34 8", width: "34", height: "8", "aria-hidden": "true" },
                    HemiGameUI.jsx("path", { className: 'pn-e pn-' + t, strokeWidth: "2.5", d: "M0 4 H34" })),
                L(k)))))));
    }
    function drawMatrix(box) {
        const { ids } = model(), dim = M.ui.dim || 'net', a = at(), b = other(), bad = ['hostility', 'fear', 'collusion', 'broken', 'rivalry', 'ideology'].includes(dim);
        const shade = (v) => {
            if (v == null)
                return undefined;
            const t = dim === 'net' ? v / 100 : bad ? -v / 100 : v / 100;
            return { background: `color-mix(in srgb, var(${t < 0 ? '--pn-bad' : '--pn-good'}) ${Math.round(Math.abs(t) * 55)}%, transparent)` };
        };
        HemiGameUI.surface(box, (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            HemiGameUI.jsx("h3", null,
                L('v_matrix'),
                " \u00B7 ",
                L('d_' + dim)),
            H.dim(L('matrixH')),
            HemiGameUI.jsx("div", { className: "pn-matrix", tabIndex: "0", role: "region", "aria-label": L('v_matrix') },
                HemiGameUI.jsx("table", null,
                    HemiGameUI.jsx("thead", null,
                        HemiGameUI.jsx("tr", null,
                            HemiGameUI.jsx("th", { scope: "col" }, L('fromTo')),
                            ids.map((id) => HemiGameUI.jsx("th", { scope: "col", key: id },
                                HemiGameUI.jsx("span", null, name(id)))))),
                    HemiGameUI.jsx("tbody", null, ids.map((i) => (HemiGameUI.jsx("tr", { key: i },
                        HemiGameUI.jsx("th", { scope: "row" }, name(i)),
                        ids.map((j) => {
                            if (i === j)
                                return HemiGameUI.jsx("td", { key: j, className: "self" }, "\u00B7");
                            const v = value(i, j, dim);
                            return HemiGameUI.jsx("td", { key: j, className: i === a && j === b ? 'on' : '', style: shade(v) },
                                HemiGameUI.jsx("button", { type: "button", "data-a": "cell", "data-v": i + '>' + j, "aria-label": name(i) + ' → ' + name(j) + ' ' + (v == null ? L('unknown') : Math.round(v)) }, v == null ? '?' : Math.round(v)));
                        }))))))))));
    }
    const M = P.module({
        key: 'network',
        main: 'nation',
        sub: 'network',
        after: 'subTabLinks',
        fresh,
        views: ['now', 'map', 'matrix', 'pacts', 'graft', 'log'],
        view,
        day,
        lock: 'opinion',
        clean(d) {
            d.net = N.restoreNetwork(d.net);
            d.log = arr(d.log).filter((e) => e && N.kinds.includes(e.k) && Number.isFinite(e.key) &&
                [e.a, e.b, e.t].every((id) => id == null || N.isNode(id)) && N.isNode(e.a)).map((e) => ({ ...e, ...(e.why ? { why: arr(e.why).filter((w) => typeof w === 'string').slice(0, 3) } : {}) })).slice(0, LOG);
        },
        loaded() { owed = 0; changed(); },
        count(v) {
            if (!awake() || v !== 'now')
                return 0;
            const now = P.nowKey();
            return M.D.log.filter((e) => e.k === 'withdraw' && M.D.net.withdrawn[e.a] != null && P.between(e.key, now) < 31).length;
        },
        changed(path) {
            if (path === 'u/at' && M.ui.to === M.ui.at)
                M.ui.to = '';
        },
        on: {
            wake() { links.def.on.turn(); },
            disp() { M.showDisp(); return false; },
            source(v) { M.ui.real = v === 'real'; M.render(); return false; },
            node(v) {
                M.ui.at = M.ui.at === v ? '' : v;
                M.ui.to = '';
                M.render();
                return false;
            },
            cell(v) {
                [M.ui.at, M.ui.to] = v.split('>');
                M.render();
                return false;
            },
            act(k) {
                if (!awake() || M.blocked('d/net') || !allowed().includes(k) || !ready(k))
                    return false;
                const a = at(), b = other() || undefined;
                // 숙청은 기존 숙청(조직력 · 지도자 교체 · 정치적 비용)을 그대로 쓰고, 관계망에는 기억과 공포가 남는다
                if (k === 'purge') {
                    if (!M.D.net.clock)
                        N.ensure(N.frame(input()), M.D.net);
                    if (!M.D.net.clock)
                        M.D.net.clock = 1;
                    if (!links.api.purge(a))
                        return false;
                    M.D.net.rest = N.REST;
                    record({ kind: 'purge', a });
                }
                else {
                    const r = N.intervene(M.D.net, input(), k, a, b, () => gameSession.random());
                    if (!r.ok) {
                        P.toast(L('no_' + r.reason));
                        return false;
                    }
                    if (!M.D.net.clock)
                        M.D.net.clock = 1;
                    r.events.forEach((e) => { const row = record(e); react(e); if (e === r.events[0])
                        P.toast(text({ kind: row.k, ...row })); });
                }
                changed();
            },
        },
        disp: {
            draw(box) {
                if (!awake())
                    return HemiGameUI.surface(box, H.empty(L('offT')));
                if (M.ui.view === 'matrix')
                    drawMatrix(box);
                else
                    drawMap(box);
            },
        },
    });
    const L = M.L;
    HemiPlay.listen((id) => { if (id === 'flow' || id === 'depth_politics')
        M.render(); });
    document.getElementById('pvDispNetwork')?.addEventListener('keydown', (e) => {
        const n = (e.key === 'Enter' || e.key === ' ') && e.target.closest('.pn-n');
        if (!n)
            return;
        e.preventDefault();
        M.def.on.node(n.dataset.v);
        document.querySelector(`#pvDispNetwork .pn-n[data-v="${n.dataset.v}"]`)?.focus({ preventScroll: true });
    });
    P.css(`
        .pn-row { display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: center; padding: 7px 0; border-bottom: 1px solid var(--pv-line); color: var(--pv-text); font-size: .82rem; } .pn-row > small { flex: 1 1 160px; }
        .pn-log { display: grid; grid-template-columns: minmax(76px, max-content) 1fr; gap: 4px 10px; padding: 6px 0; border-bottom: 1px solid var(--pv-line); color: var(--pv-text); font-size: .82rem; line-height: 1.5; } .pn-log em { font-style: normal; color: var(--pv-dim); }
        .pn-why { font-size: .78rem; color: var(--pv-text); } .pn-why > div { display: flex; flex-wrap: wrap; gap: 3px 10px; color: var(--pv-dim); font-variant-numeric: tabular-nums; }
        #pvDispNetwork { --pn-good: #3ecf8e; --pn-calm: #8a94a3; --pn-warm: #e0a93b; --pn-bad: #ff6b6f; } html[data-theme-mode="light"] #pvDispNetwork { --pn-good: #1b7a4b; --pn-calm: #66707f; --pn-warm: #8f5b00; --pn-bad: #c2272d; }
        .pn-svg { width: 100%; height: auto; margin: 12px auto; display: block; } .pn-good { --ink: var(--pn-good); } .pn-calm { --ink: var(--pn-calm); } .pn-warm { --ink: var(--pn-warm); } .pn-bad { --ink: var(--pn-bad); }
        .pn-svg marker path { fill: var(--ink); } .pn-e { fill: none; stroke: var(--ink); } .pn-e.pn-bad { stroke-dasharray: 9 4; } .pn-e.pn-warm { stroke-dasharray: 3 4; } .pn-e.graft { stroke-linecap: round; filter: drop-shadow(0 0 1.5px var(--ink)); }
        .pn-hub rect { fill: none; stroke: var(--pv-text); stroke-width: 2; } .pn-hub text { fill: var(--pv-text); font-size: 15px; font-weight: bold; } .pn-n { cursor: pointer; } .pn-n rect { fill: #14181d; stroke: var(--pv-line); stroke-width: 1.5; } html[data-theme-family="modern"] .pn-n rect { fill: var(--m-surface); } .pn-n text { fill: var(--pv-text); font-size: 16px; font-family: inherit; } .pn-n .pn-tag { font-size: 14px; paint-order: stroke; stroke: #0c0f13; stroke-width: 3px; } html[data-theme-family="modern"] .pn-n .pn-tag { stroke: var(--m-bg, var(--m-surface)); }
        .pn-n.on rect { stroke: var(--pv-text); stroke-width: 2.5; } .pn-n.off text { opacity: .5; } .pn-n:hover rect, .pn-n:focus-visible rect { stroke: var(--pv-text); } .pn-n:focus { outline: none; }
        .pn-key { display: flex; flex-wrap: wrap; gap: 6px 18px; color: var(--pv-text); font-size: .8rem; } .pn-key span { display: inline-flex; gap: 6px; align-items: center; }
        .pn-matrix { overflow: auto; scrollbar-gutter: stable; min-height: 0; } .pn-matrix table { border-collapse: separate; border-spacing: 0; font-size: .76rem; color: var(--pv-text); } .pn-matrix th { font-weight: 500; padding: 4px 6px; text-align: left; white-space: nowrap; position: sticky; left: 0; z-index: 1; background: #14181d; } html[data-theme-family="modern"] .pn-matrix th { background: var(--m-surface); } .pn-matrix thead th { position: static; vertical-align: bottom; } .pn-matrix thead th span { writing-mode: vertical-rl; max-height: 130px; overflow: hidden; text-overflow: ellipsis; }
        .pn-matrix td { border: 1px solid var(--pv-line); padding: 0; text-align: center; } .pn-matrix td.on { outline: 2px solid var(--pv-text); outline-offset: -2px; } .pn-matrix td button { all: unset; box-sizing: border-box; cursor: pointer; display: block; width: 36px; height: 26px; line-height: 26px; text-align: center; font-variant-numeric: tabular-nums; } .pn-matrix td button:focus-visible { outline: 2px solid var(--pv-text); outline-offset: -2px; } .pn-matrix td.self { color: var(--pv-dim); }
    `);
    M.api = { effects, note, input, model, value, explain: (a, b) => { const m = model(); return N.explain(m.s, m.x, a, b); } };
    // 다른 기능이 읽는 창구. 관계는 여기서만 바꾼다 — 값은 사본이다 (docs/design/POWER_NETWORK_INTEGRATION.md)
    window.HemiPowerNetwork = {
        get revision() { return tick; },
        groupOf: { ...N.groupOf },
        tie(from, to) {
            const a = N.groupOf[from] ?? from, b = N.groupOf[to] ?? to, e = awake() && a !== b ? M.D.net.edges[N.key(a, b)] : null;
            return e ? { trust: e[0], fear: e[1], hostility: e[2], collusion: e[3], sharing: e[4] } : null;
        },
        pacts: () => (awake() ? P.copy(M.D.net.pacts) : []),
        support: () => (awake() ? P.copy(model().support) : null),
        event: (e) => { const hit = awake() && M.D.net.clock > 0 && N.outside(M.D.net, e || {}); if (hit)
            changed(); return !!hit; },
    };
})();
