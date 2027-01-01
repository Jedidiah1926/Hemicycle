// Generated from frontend/screens/features/technology.jsx by npm run build.
// ===== 기술과 연구 — 국가 › 역사와 시대 › 기술과 연구 =====
// 계산은 frontend/src/core/technology(TypeScript)에 있고 상태는 시대 체계(pvEra)의 나라마다 들어 있다.
// 여기서는 그 상태를 보여 주고, 연구 대기열 · 연구 정책 · 보급 정책 · 표준을 고르는 조작을 받는다. 시대 체계가 꺼져 있으면 아무것도 하지 않는다.
//   세 단계 (설정 › 게임 › 정치의 깊이): 자동 — 보기만 · 안내 — 대기열과 주요 방향 · 전체 — 세부 수치, 표준, 도입 계약, 시범 지역
//   지도 엔진(프로젝트 F)은 HemiTech.terrain을 읽는다 (docs/design/TECHNOLOGY_INTEGRATION.md)
(function () {
    'use strict';
    const P = window.HemiKit, ERA = window.HemiEra;
    if (!P || !ERA)
        return;
    const { H, num, arr, sum, clamp, r1 } = P;
    const E = HemiElection.eras, T = HemiElection.technology;
    const VIEWS = ['status', 'tree', 'list', 'spread', 'policy', 'society', 'world', 'log'];
    const S = () => ERA.state, on = () => !!ERA.state, me = () => S().countries[S().home], C = () => ERA.content(), R = () => E.read(me());
    const depth = () => HemiPlay.depth('politics'), full = () => depth() === 'full', hands = () => depth() !== 'auto';
    const name = (id) => ERA.nameOf('techs', id), metric = (k) => i18n('era.' + 'm_' + k), pc = (v) => Math.round(100 * v) + '%', sign = (v, d = 1) => (v > 0 ? '+' : '') + v.toFixed(d);
    // ---- 다른 시스템에서 읽는 값 ----
    // 외교 — 조약 · 신뢰 · 제재에 따라 다른 나라의 기술을 배우는 길이 넓어지거나 막힌다. 외교를 켜지 않았으면 모두 보통(1)
    const channel = (id) => {
        const w = window.HemiForeign?.world;
        return w && w.countries[String(id)] ? T.channelBetween(w, w.home, String(id)) : 1;
    };
    // 지역 — 권역(없으면 지역구)의 인구 · 소득 · 산업. 전국 평균을 1로 놓는다
    // 공간 데이터 엔진(HemiGeography)이 있고 지도가 열려 있으면 프로빈스의 도시화 · 기반시설도 함께 본다. 모르는 값은 0으로 치지 않고 뺀다
    let land = { key: null, atlas: null, by: new Map() };
    function ground() {
        const G = window.HemiGeography, a = G?.atlas;
        if (!a)
            return new Map();
        const key = [a.version('records', 'shapes'), S()?.month].join('|');
        if (land.atlas === a && land.key === key)
            return land.by;
        const by = new Map();
        for (const k of a.keys()) {
            const d = G.district(k);
            if (!d)
                continue;
            const w = a.value(k, 'population')?.value, row = by.get(d) || { urban: [0, 0], infra: [0, 0] };
            if (!(w > 0))
                continue;
            for (const f of ['urban', 'infra']) {
                const v = a.value(k, f)?.value;
                if (Number.isFinite(v)) {
                    row[f][0] += w * v;
                    row[f][1] += w;
                }
            }
            by.set(d, row);
        }
        land = { key, atlas: a, by };
        return by;
    }
    function regions() {
        const dist = window.HemiEconomy?.ready ? window.HemiEconomy.state.dist || {} : {}, rows = P.areas().map((a) => {
            const d = a.keys.map((k) => dist[k]).filter((x) => x && x.gdp > 0 && x.ind), gdp = sum(d.map((x) => x.gdp));
            return { a, pop: P.areaPop(a), gdp, of: [0, 1, 2].map((i) => (gdp ? sum(d.map((x) => x.gdp * x.ind[i])) / gdp : 0)) };
        }), people = sum(rows.map((x) => x.pop)) || 1, all = sum(rows.map((x) => x.gdp)), mean = [0, 1, 2].map((i) => (all ? sum(rows.map((x) => x.gdp * x.of[i])) / all : 0));
        const by = ground(), level = (keys, f) => { const d = keys.map((k) => by.get(String(k))?.[f]).filter(Boolean), w = sum(d.map((v) => v[1])); return w ? sum(d.map((v) => v[0])) / w : 0; }, land = (keys) => Object.fromEntries([['urban', 'urban'], ['roads', 'infra']].flatMap(([to, f]) => { const own = level(keys, f), mean = level([...by.keys()], f); return own > 0 && mean > 0 ? [[to, own / mean]] : []; }));
        return rows.map((x) => ({
            id: String(x.a.id), name: x.a.name, pop: x.pop, ...land(x.a.keys),
            ...(x.gdp && all ? { income: x.gdp / all / (x.pop / people), ...Object.fromEntries(['agri', 'manuf', 'services'].map((k, i) => [k, mean[i] ? x.of[i] / mean[i] : 1])) } : {}),
        }));
    }
    // 프로빈스 — 우리나라 지역구와 이어진 땅은 그 권역의 값, 나머지는 영유국의 값
    const terrain = {
        ...T.terrainProvider(C, S, regions),
        province(key) {
            const G = window.HemiGeography, d = G?.atlas && G.district(key), a = d && P.areas().find((x) => x.keys.map(String).includes(String(d)));
            return a ? terrain.region(String(a.id)) : G?.atlas ? terrain.country(G.atlas.owner(key)) : null;
        },
    };
    const known = () => {
        const list = Object.entries(S().countries).map(([id, c]) => [c, id === S().home ? 1 : channel(id)]), all = Math.max(1, list.length, sum(list.map((x) => x[1]))), n = new Map();
        list.forEach(([c, w]) => c.techs.forEach((t) => n.set(t, (n.get(t) || 0) + w / all)));
        return n;
    };
    // ---- 예상 — 상태가 그대로면 다시 셈하지 않는다 ----
    let memo = { key: '' };
    function outlook() {
        const c = me(), key = [ERA.revision, S().month, c.techs.length, JSON.stringify([c.research, c.policies, c.focus])].join('|');
        if (memo.key === key)
            return memo;
        const near = known(), due = T.forecast(C(), c, c.research.queue, S().alternate, (id) => near.get(id) || 0);
        return (memo = { key, near, due });
    }
    const date = (months) => {
        const k = P.nowKey();
        return k ? P.dateText(HemiCalendar.addMonths(k, months)) : L('inMonths', { n: months });
    };
    const when = (m) => (m ? `${date(m)} (${L('inMonths', { n: m })})` : L('late'));
    // 지금 대기열의 맨 앞에 두었을 때 이 기술까지 걸리는 달
    function ifFirst(steps) {
        const near = outlook().near, goal = steps.at(-1);
        return T.forecast(C(), me(), steps, S().alternate, (id) => near.get(id) || 0).get(goal);
    }
    // ---- 조작 ----
    const done = () => ERA.touch();
    const order = (ids) => T.setQueue(C(), me(), ids, R());
    const way = (id) => T.route(C(), R(), id, S().alternate)?.steps || [id];
    const toggle = (list, id) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
    const shift = (id, d) => {
        const q = [...me().research.queue], i = q.indexOf(id), j = i + d;
        if (i < 0 || j < 0 || j >= q.length)
            return false;
        [q[i], q[j]] = [q[j], q[i]];
        order(q);
        done();
    };
    const queue = {
        add(id) {
            order([...me().research.queue, ...way(id)]);
            done();
        },
        first(id) {
            order([...way(id), ...me().research.queue]);
            done();
        },
        drop(id) {
            if (me().focus === id)
                me().focus = '';
            order(me().research.queue.filter((x) => x !== id));
            done();
        },
    };
    const guard = (f) => (v) => (on() && hands() ? f(v) : false);
    const act = {
        pick(id) {
            M.ui.tech = id;
            M.render();
            return false;
        },
        disp() {
            M.showDisp();
            return false;
        },
        tree(id) {
            if (id)
                M.ui.tech = id;
            M.go('tree');
            M.showDisp();
            return false;
        },
        era() {
            P.mods.era.go('overview');
            return false;
        },
        add: guard(queue.add),
        first: guard(queue.first),
        drop: guard(queue.drop),
        up: guard((id) => shift(id, -1)),
        down: guard((id) => shift(id, 1)),
        clear: guard(() => {
            me().focus = '';
            order([]);
            done();
        }),
        support: guard((id) => {
            const d = me().research;
            d.support = toggle(d.support, id);
            d.restrain = d.restrain.filter((x) => x !== id);
            done();
        }),
        restrain: guard((id) => {
            const d = me().research;
            d.restrain = toggle(d.restrain, id);
            d.support = d.support.filter((x) => x !== id);
            done();
        }),
        hub: guard((id) => {
            me().research.hubs = toggle(me().research.hubs, id).slice(0, 5);
            done();
        }),
        licence: guard((id) => {
            const d = me().research;
            if (id in d.licences)
                delete d.licences[id];
            else {
                const from = giver(id);
                if (!from)
                    return false;
                d.licences[id] = from;
            }
            done();
        }),
        standard: guard((v) => {
            const [id, to] = v.split('|');
            if (!T.switchStandard(me(), id, to))
                return false;
            M.log('standard', L('e_switch', { a: name(id), b: standardName(C().techs.get(id), to) }), '');
            done();
        }),
    };
    // 기술을 넘겨줄 수 있는 나라 가운데 길이 가장 넓은 곳
    const giver = (id) => Object.entries(S().countries)
        .filter(([k, c]) => k !== S().home && c.techs.includes(id) && channel(k) > 0)
        .sort((a, b) => channel(b[0]) - channel(a[0]))[0]?.[0];
    // ---- 글자 ----
    const standardName = (t, id) => ERA.text((t?.standards || []).find((x) => x.id === id)?.name) || ERA.builtIn('standards', id) || id;
    const link = (id, mark = '') => (HemiGameUI.jsx("button", { type: 'button', className: 'fx-link', "data-a": 'pick', "data-v": id },
        mark,
        name(id)));
    const links = (ids, mark) => HemiGameUI.jsx("div", { className: 'tech-links' }, ids.map((id) => HemiGameUI.jsx("span", { key: id }, link(id, mark ? mark(id) : ''))));
    const refs = (t) => [...new Set([...(t.sources || []), ...(t.impacts || []).flatMap((x) => x.terms).filter((x) => x.basis === 'evidence').map((x) => x.ref)])].map((id) => C().references.get(id)).filter(Boolean);
    const heading = () => {
        const r = R(), cost = sum(Object.values(T.researchCost(C(), me())));
        return (HemiGameUI.jsx("div", { className: 'nw-row tech-head' },
            HemiGameUI.jsx("b", null,
                L('level'),
                " ",
                r1(T.levels(C(), r).all)),
            H.badge(L('knownN', { n: me().techs.filter((x) => C().techs.has(x)).length, of: [...C().techs.values()].filter((t) => S().alternate || t.kind !== 'fictional').length })),
            cost ? H.badge(L('costN', { n: cost.toFixed(2) })) : null,
            H.btn('disp', L('board'), 'nw-primary')));
    };
    // ---- 기술 하나 ----
    function card(id) {
        const t = C().techs.get(id);
        if (!t)
            return H.dim(L('pickOne'));
        const c = me(), d = c.research, r = R(), has = r.techs.has(id), s = T.stageOf(C(), r, t), share = T.share(r, id), path = has ? null : T.route(C(), r, id, S().alternate), before = T.needs(t.requires), after = T.followers(C()).get(id) || [], top = has ? T.ceiling(r, t) : null, fx = T.expected(C(), r, id).slice(0, full() ? 12 : 5), queued = d.queue.includes(id), month = has ? 0 : queued ? outlook().due.get(id) : path && !path.obstacles.length ? ifFirst(path.steps) : 0, from = has ? null : giver(id), obstacles = path ? ERA.need(path.obstacles) : '';
        const strengths = [...Object.entries(t.terrain || {}).map(([k, v]) => [L('t_' + k), v]), ...Object.entries(t.society || {}).map(([k, v]) => [L('s_' + k), v])].filter((x) => x[1]);
        return (HemiGameUI.jsx("div", { className: 'pp-card pvk-card tech-card', "data-tech-card": id },
            HemiGameUI.jsx("div", { className: 'nw-row' },
                HemiGameUI.jsx("b", null, name(id)),
                t.field ? H.badge(L('f_' + t.field)) : null,
                t.era ? H.badge(ERA.nameOf('eras', t.era)) : null,
                t.kind && t.kind !== 'historical' ? H.badge(i18n('era.' + t.kind)) : null,
                t.nature === 'basic' ? H.badge(L('nature_basic')) : null),
            ERA.textOf('techs', id) ? H.dim(ERA.textOf('techs', id)) : null,
            has ? H.meter(100 * (s === 'pilot' ? c.pilot[id] : share), L('st_' + s)) : H.meter(100 * (c.progress[id] || 0), L('st_' + s)),
            s === 'pilot' ? H.dim(L('pilotNote')) : null,
            has && share < 0.97 && s !== 'pilot' ? H.dim(L('ceilingNote', { n: pc(top.value), a: L('l_' + top.limit) })) : null,
            s === 'fading' ? H.dim(L('fadingNote', { a: (T.successors(C()).get(id) || []).filter((x) => T.share(r, x) > 0).map(name).join(', ') })) : null,
            has ? null : path ? (HemiGameUI.jsx("div", null, obstacles ? L('needsFirst', { a: obstacles }) : L(queued ? 'dueQueued' : 'dueFirst', { a: when(month) }))) : H.dim(L(t.kind === 'fictional' && !S().alternate ? 'noAlternate' : 'noWay')),
            has || !hands() ? null : H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                queued ? H.btn('drop', L('drop'), '', id) : H.btn('add', L('add'), 'nw-primary', id, !path),
                H.btn('first', L('first'), '', id, !path || (queued && d.queue[0] === id)),
                full() && from !== undefined ? H.btn('licence', L(id in d.licences ? 'licenceEnd' : 'licence', { a: ERA.countryName(d.licences[id] || from) }), '', id) : null)),
            has && hands() && share < 0.97 ? H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.btn('support', L(d.support.includes(id) ? 'supportEnd' : 'support'), d.support.includes(id) ? 'nw-primary' : '', id),
                full() ? H.btn('restrain', L(d.restrain.includes(id) ? 'restrainEnd' : 'restrain'), '', id) : null)) : has && full() ? H.row(H.btn('restrain', L(d.restrain.includes(id) ? 'restrainEnd' : 'restrain'), '', id)) : null,
            path && path.steps.length > 1 ? HemiGameUI.jsx("div", null,
                HemiGameUI.jsx("div", { className: 'nw-sec' }, L('wayT', { n: path.steps.length })),
                links(path.steps.slice(0, -1))) : null,
            HemiGameUI.jsx("div", null,
                HemiGameUI.jsx("div", { className: 'nw-sec' }, L('k_before')),
                before.length ? links(before.map((x) => x.id), (x) => (r.techs.has(x) ? '✓ ' : before.find((y) => y.id === x).optional ? '○ ' : '')) : H.dim(L('noBefore')),
                before.some((x) => x.optional) ? H.dim(L('orNote')) : null),
            after.length ? HemiGameUI.jsx("div", null,
                HemiGameUI.jsx("div", { className: 'nw-sec' }, L('k_after')),
                links(after.filter((x) => S().alternate || C().techs.get(x).kind !== 'fictional'), (x) => (r.techs.has(x) ? '✓ ' : ''))) : null,
            HemiGameUI.jsx("div", null,
                HemiGameUI.jsx("div", { className: 'nw-sec' }, L('effectsT')),
                fx.length ? HemiGameUI.jsx("div", { className: 'tech-fx' }, fx.map((x) => HemiGameUI.jsx("span", { key: x.metric },
                    metric(x.metric),
                    " ",
                    HemiGameUI.jsx("b", null, sign(x.change))))) : H.dim(L('noEffect')),
                full() && strengths.length ? HemiGameUI.jsx("div", { className: 'tech-fx' }, strengths.map(([k, v]) => HemiGameUI.jsx("span", { key: k },
                    k,
                    " ",
                    HemiGameUI.jsx("b", null, sign(v))))) : null,
                H.dim(L('effectsHint'))),
            t.standards ? HemiGameUI.jsx("div", null,
                HemiGameUI.jsx("div", { className: 'nw-sec' }, L('standardT')),
                standards(t)) : null,
            (t.rivalries || []).length ? H.dim(L('rivalNote', { a: t.rivalries.map((x) => ERA.rivalName(x.id)).join(', ') })) : null,
            refs(t).length ? HemiGameUI.jsx("details", { "data-k": 'src-' + id },
                HemiGameUI.jsx("summary", null, L('sourcesT')),
                refs(t).map((x) => HemiGameUI.jsx("div", { key: x.id, className: 'nw-dim tech-ref' },
                    x.entry,
                    " ",
                    HemiGameUI.jsx("i", null, x.journal),
                    x.pages,
                    " ",
                    x.doi ? 'https://doi.org/' + x.doi : x.url)),
                H.dim(L('sourcesHint'))) : full() ? H.dim(L('designNote')) : null));
    }
    function standards(t) {
        const all = T.standardsOf(S()).get(t.id) || {}, users = sum(Object.values(all)) || 1, mine = me().research.standard[t.id];
        return t.standards.map((o) => (HemiGameUI.jsx("div", { key: o.id, className: 'nw-row tech-standard' },
            HemiGameUI.jsx("span", null,
                mine === o.id ? '★ ' : '',
                standardName(t, o.id),
                " ",
                HemiGameUI.jsx("b", null, pc((all[o.id] || 0) / users))),
            full() && mine && mine !== o.id ? H.btn('standard', L('switch'), '', t.id + '|' + o.id) : null)));
    }
    const off = () => (HemiGameUI.jsx(HemiGameUI.Fragment, null,
        H.empty(L('offT'), H.btn('era', L('toEra'), 'nw-primary')),
        H.dim(L('offHint'))));
    const auto = () => (hands() ? null : H.dim(L('autoNote')));
    // ---- 왼쪽 화면 ----
    const view = {
        status() {
            const c = me(), d = c.research, r = R(), o = outlook(), rows = T.agenda(C(), r, S().alternate).map((x) => ({ ...x, done: c.progress[x.t.id] || 0, pace: T.pace(r, x, o.near.get(x.t.id) || 0) })).sort((a, b) => b.pace - a.pace), list = d.queue.filter((id) => C().techs.has(id));
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                heading(),
                auto(),
                H.stat([[L('capacity'), T.research(r).toFixed(2), L('capacityHint')], [L('slots'), T.slots(r), L('slotsHint')], [L('directed'), pc(T.directed(r)), L('directedHint')]]),
                H.sec(L('queueT'), list.length ? HemiGameUI.jsx("div", { className: 'pvk-list tech-queue' }, list.slice(0, 40).map((id, i) => (HemiGameUI.jsx("div", { key: id, className: 'pp-card', "data-queue": id },
                    HemiGameUI.jsx("div", null,
                        i + 1,
                        ". ",
                        link(id),
                        HemiGameUI.jsx("div", { className: 'nw-dim' },
                            pc(c.progress[id] || 0),
                            " \u00B7 ",
                            E.holds(r, C().techs.get(id).requires) ? when(o.due.get(id)) : `${L('waits')} · ${when(o.due.get(id))}`)),
                    hands() ? HemiGameUI.jsx("div", { className: 'tech-moves' },
                        HemiGameUI.jsx("button", { type: 'button', className: 'nw-btn', "data-a": 'up', "data-v": id, "aria-label": L('upOf', { a: name(id) }), disabled: !i }, "\u2191"),
                        HemiGameUI.jsx("button", { type: 'button', className: 'nw-btn', "data-a": 'down', "data-v": id, "aria-label": L('downOf', { a: name(id) }), disabled: i === list.length - 1 }, "\u2193"),
                        HemiGameUI.jsx("button", { type: 'button', className: 'nw-btn', "data-a": 'drop', "data-v": id, "aria-label": L('dropOf', { a: name(id) }) }, "\u2715")) : null)))) : H.empty(L('noQueue'), hands() ? H.btn('tree', L('openTree'), 'nw-primary') : null), L('queueHint')),
                list.length && hands() ? H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.btn('tree', L('openTree')),
                    H.btn('clear', L('clearQueue')))) : null,
                H.sec(L('workT'), rows.length ? H.table([L('col_name'), L('progress'), L('share'), L('years')], rows.slice(0, full() ? 60 : 12).map((x) => {
                    const y = (1 - x.done) / Math.max(1e-6, x.pace) / 12;
                    return [link(x.t.id, x.rank >= 0 ? '★ ' : ''), pc(x.done), pc(x.share), y > 300 ? '300+' : r1(y)];
                })) : H.dim(L('noWork')), L('workHint'))));
        },
        tree: () => (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            heading(),
            auto(),
            card(M.ui.tech || me().focus))),
        list: () => (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            heading(),
            auto(),
            card(M.ui.tech || me().focus))),
        spread() {
            const d = me().research, r = R(), going = Object.entries({ ...Object.fromEntries(Object.keys(me().pilot).map((k) => [k, -1])), ...me().adoption }).filter(([id]) => C().techs.has(id)).sort((a, b) => b[1] - a[1]), chosen = M.ui.tech && r.techs.has(M.ui.tech) ? M.ui.tech : '', place = regions();
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                heading(),
                auto(),
                H.sec(L('spreadT'), going.length ? H.table([L('col_name'), L('col_part'), L('limit')], going.slice(0, 80).map(([id, v]) => [
                    link(id, (d.support.includes(id) ? '▲ ' : '') + (d.restrain.includes(id) ? '▼ ' : '')), v < 0 ? `${L('st_pilot')} ${pc(me().pilot[id])}` : pc(v), v < 0 ? '—' : L('l_' + T.ceiling(r, C().techs.get(id)).limit)
                ])) : H.dim(L('noSpread')), L('spreadLong')),
                chosen ? card(chosen) : null,
                full() && place.length > 1 ? H.sec(L('hubsT'), HemiGameUI.jsx("div", { className: 'tech-hubs' }, place.slice(0, 60).map((x) => HemiGameUI.jsx("button", { key: x.id, type: 'button', className: 'nw-btn ' + (d.hubs.includes(x.id) ? 'nw-primary' : ''), "data-a": 'hub', "data-v": x.id, "aria-pressed": d.hubs.includes(x.id) }, x.name))), L('hubsHint')) : null));
        },
        policy() {
            const d = me().research, r = R(), cost = T.researchCost(C(), me()), labs = T.labShares(r), flow = T.migration(r, sum(Object.values(S().countries).map((c) => T.attraction(E.read(c)))) / Object.keys(S().countries).length);
            M.ui.research = d;
            M.ui.fund = Math.round((d.fund.univ + d.fund.inst + d.fund.firm) / 3);
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                heading(),
                auto(),
                H.sec(L('labsT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    ['univ', 'inst', 'firm', 'craft'].map((k) => HemiGameUI.jsx("div", { key: k }, H.meter(100 * labs[k], L('lab_' + k)))),
                    !hands() ? null : full() ? E.labIds.map((k) => HemiGameUI.jsx("div", { key: k }, H.slide('u/research/fund/' + k, L('fund_' + k), Math.round(d.fund[k]), L('fund_' + k + '_h')))) : H.slide('u/fund', L('fund'), M.ui.fund, L('fundHint'))), L('labsHint')),
                hands() ? H.sec(L('directionT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.slide('u/research/basic', L('basic'), Math.round(d.basic), L('basicHint')),
                    H.slide('u/research/open', L('openness'), Math.round(d.open), L('opennessHint')))) : null,
                H.sec(L('talentT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.meter(d.talent, L('talent')),
                    HemiGameUI.jsx("div", { className: 'nw-dim' }, L(flow >= 0 ? 'gain' : 'drain', { n: Math.abs(flow).toFixed(1) })),
                    hands() ? H.sel('u/research/talentPolicy', d.talentPolicy, E.talentPolicies.map((k) => [k, L('talent_' + k)]), L('talentPolicy')) : null), L('talentHint')),
                full() ? H.sec(L('licencesT'), Object.keys(d.licences).length ? Object.entries(d.licences).map(([id, from]) => HemiGameUI.jsx("div", { key: id, className: 'nw-row' },
                    link(id),
                    HemiGameUI.jsx("span", { className: 'nw-dim' }, ERA.countryName(from)),
                    H.btn('licence', L('end'), '', id))) : H.dim(L('noLicence')), L('licencesHint')) : null,
                H.sec(L('costT'), H.table([L('item'), L('ofOutput')], Object.entries(cost).filter(([, v]) => v > 0).map(([k, v]) => [L('cost_' + k), v.toFixed(2) + '%'])), L('costHint'))));
        },
        society() {
            const c = me(), r = R(), s = T.society(C(), r), fields = new Set([...C().techs.values()].flatMap((t) => (t.rivalries || []).map((x) => x.id))), hot = E.rivalries(C(), r).filter((x) => fields.has(x.rivalry.id)).sort((a, b) => b.heat - a.heat).slice(0, 8), g = terrain.country(S().home);
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                heading(),
                H.stat([[L('life'), L('yearsN', { n: r1(s.life) }), L('lifeHint')], [L('elders'), r1(S().elders ?? s.elders) + '%', L('eldersHint')], [L('pollution'), pc(s.pollution)], [L('voice'), sign(100 * s.voice, 0), L('voiceHint')], [L('displaced'), pc(c.displaced), L('displacedHint')], [L('agingCost'), sign(E.agingCost(S()), 2) + '%', L('agingHint')]]),
                H.sec(L('disputesT'), hot.length ? hot.map((x) => HemiGameUI.jsx("div", { key: x.rivalry.id }, H.meter(100 * clamp(x.heat, 0, 1), ERA.rivalName(x.rivalry.id), x.heat > 0.6 ? 'bad' : x.heat > 0.3 ? 'mid' : ''))) : H.dim(L('noDispute')), L('disputesHint')),
                full() && g ? H.sec(L('terrainT'), H.table([L('item'), L('value')], [
                    ['road', '×' + g.roadCost.toFixed(2)], ['rail', '×' + g.railCost.toFixed(2)], ['tunnel', pc(g.tunnelAccess)], ['cold', '×' + g.coldRange.toFixed(1)],
                    ['air', pc(g.airAccess)], ['information', '×' + g.informationCost.toFixed(2)], ['water', pc(g.waterRelief)], ['energy', pc(g.energyDependence)],
                ].map(([k, v]) => [L('g_' + k), v])), L('terrainHint')) : null,
                H.dim(L('modelNote'))));
        },
        world() {
            const c = me(), n = T.standing(S(), S().home), lead = c.techs.filter((id) => C().techs.has(id) && (n.get(id) || 0) < 0.15), lag = [...n].filter(([id, v]) => v > 0.5 && !c.techs.includes(id) && C().techs.has(id)).sort((a, b) => b[1] - a[1]), split = [...C().techs.values()].filter((t) => t.standards && c.research.standard[t.id]), roads = Object.keys(S().countries).filter((id) => id !== S().home).map((id) => [id, channel(id)]).sort((a, b) => b[1] - a[1]);
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                heading(),
                roads.length ? HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.sec(L('lagT'), lag.length ? H.table([L('col_name'), L('inWorld')], lag.slice(0, 30).map(([id, v]) => [link(id), pc(v)])) : H.dim(L('noLag')), L('lagHint')),
                    H.sec(L('leadT'), lead.length ? links(lead.slice(0, 40)) : H.dim(L('noLead'))),
                    H.sec(L('channelT'), H.table([L('country'), L('channel')], roads.slice(0, full() ? 60 : 12).map(([id, v]) => [ERA.countryName(id), v <= 0 ? L('cutOff') : '×' + v.toFixed(2)])), L('channelHint'))) : H.dim(L('alone')),
                H.sec(L('standardT'), split.length ? split.map((t) => HemiGameUI.jsx("details", { key: t.id, className: 'pp-card pvk-card', "data-k": 'std-' + t.id },
                    HemiGameUI.jsx("summary", null,
                        name(t.id),
                        " ",
                        HemiGameUI.jsx("small", { className: 'nw-dim' }, standardName(t, c.research.standard[t.id]))),
                    standards(t))) : H.dim(L('noStandard')), L('standardHint'))));
        },
        log: () => (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            heading(),
            M.D.log.length ? HemiGameUI.jsx("div", { className: 'pvk-list' }, H.log(M.D.log.slice(-100).reverse())) : H.dim(L('noLog')))),
    };
    const M = P.module({
        key: 'tech',
        text: 'tech.',
        main: 'nation',
        sub: 'technology',
        after: 'subTabEra',
        fresh: () => ({ log: [] }),
        views: VIEWS,
        view: Object.fromEntries(VIEWS.map((v) => [v, () => (on() ? view[v]() : off())])),
        on: act,
        play: () => true,
        clean(d) {
            d.log = arr(d.log).filter((x) => x && typeof x === 'object').slice(-400);
        },
        loaded() {
            memo = { key: '' };
            M.ui.tech = '';
            M.ui.research = null;
        },
        changed(path, v) {
            if (!path.startsWith('u/research/') && path !== 'u/fund')
                return;
            if (!on() || !hands())
                return;
            const d = me().research;
            if (path === 'u/fund')
                E.labIds.forEach((k) => { d.fund[k] = clamp(num(v)); });
            done();
        },
        disp: {
            draw(box) {
                if (!on())
                    return HemiGameUI.surface(box, H.empty(L('offT')));
                HemiGameUI.techBoard(box, board(M.ui.view, (id) => act.pick(id)));
            },
        },
    });
    const L = M.L;
    let stamp = 0;
    /** 오른쪽 판에 넘길 것. 시대 화면의 기술 판도 같은 그림을 쓴다 */
    function board(view, pick, tech = M.ui.tech || me().focus || '') {
        const r = R();
        return {
            content: C(), state: S(), stamp: ++stamp, view, country: S().home, tech, due: outlook().due, regions: regions(), pick,
            route: tech && !r.techs.has(tech) ? T.route(C(), r, tech, S().alternate)?.steps || [] : [],
            t: L, name: ERA.nameOf, countryName: ERA.countryName, metric, date,
        };
    }
    HemiPlay.listen((id) => {
        if (id === 'depth_politics')
            M.render();
    });
    window.HemiTech = {
        /** 지도 엔진이 읽는 값 (TerrainProvider) */
        terrain,
        regions,
        channel,
        board,
        queue,
        /** 지역마다의 보급률. 모르는 기술이면 모두 0 */
        regional: (id) => (on() && C().techs.has(id) ? T.regional(regions(), C().techs.get(id), T.share(R(), id), me().research.hubs) : {}),
        levels: () => (on() ? T.levels(C(), R()) : null),
        society: () => (on() ? T.society(C(), R()) : null),
        tell(e, title) {
            M.log(e.kind, title, '');
        },
        go: (v, id) => {
            if (id)
                M.ui.tech = id;
            M.go(v);
        },
    };
    const byId = (v) => String(v.id || '').trim();
    P.rule('tech', {
        cond: {
            tech_share: (v) => on() && P.cmp(100 * T.share(R(), byId(v)), v),
            tech_level: (v) => on() && P.cmp(v.of && v.of !== 'all' ? T.levels(C(), R()).fields[v.of] : T.levels(C(), R()).all, v),
        },
        eff: {
            tech_progress: (v) => {
                const id = byId(v);
                // 완성은 다음 달 연구에서 난다 — 여기서 바로 주려면 era_grant를 쓴다
                if (on() && C().techs.has(id) && !me().techs.includes(id)) {
                    me().progress[id] = clamp((me().progress[id] || 0) + num(v.value) / 100, 0, 0.99);
                    done();
                }
                M.done();
            },
            tech_share: (v) => {
                const id = byId(v);
                if (on() && me().techs.includes(id)) {
                    delete me().pilot[id];
                    me().adoption[id] = clamp(T.share(R(), id) + num(v.value) / 100, 0.005, 1);
                    done();
                }
                M.done();
            },
        },
    });
    // 끌어서 보는 그림판(.tech-map.cp-tree-wrap)에는 스크롤 막대가 없다. 나머지 색은 시대 판(.era-board)의 변수를 쓴다
    P.css('.tech-board { min-width: 0; } .tech-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; } .tech-tools .nw-in { width: auto !important; max-width: 190px; font-size: .8rem; } .tech-tools .tech-find { flex: 1 1 150px; } .tech-count, .tech-zoom { font-size: .76rem; color: var(--pv-dim); font-variant-numeric: tabular-nums; } .tech-zoom { min-width: 40px; text-align: center; }' +
        '.tech-key { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; margin-left: auto; font-size: .72rem; color: var(--pv-dim); } .tech-key i { width: 18px; border-top: 3px solid var(--era-1); margin-left: 6px; } .tech-key .or { border-top-style: dashed; } .tech-key .after { border-color: var(--era-3); } .tech-key .way { border-color: var(--era-2); }' +
        '.tech-frame { display: grid; grid-template: 24px minmax(0, 1fr) / 104px minmax(0, 1fr); height: min(64vh, 900px); min-height: 320px; border: 1px solid var(--pv-line); } .tech-corner { border-right: 1px solid var(--pv-line); border-bottom: 1px solid var(--pv-line); }' +
        '.tech-eras, .tech-fields { position: relative; overflow: hidden; font-size: .72rem; color: var(--pv-dim); } .tech-eras { border-bottom: 1px solid var(--pv-line); } .tech-fields { border-right: 1px solid var(--pv-line); } .tech-eras span { position: absolute; top: 0; height: 100%; box-sizing: border-box; padding: 4px 8px; border-left: 1px solid var(--pv-line); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; } .tech-fields span { position: absolute; left: 0; width: 100%; box-sizing: border-box; padding: 3px 4px 3px 6px; border-top: 1px solid var(--pv-line); overflow: hidden; line-height: 1.25; overflow-wrap: anywhere; }' +
        '.tech-map { min-width: 0; min-height: 0; overflow: auto; scrollbar-width: none; overscroll-behavior: contain; cursor: grab; } .tech-map::-webkit-scrollbar { display: none; } .tech-map.panning { cursor: grabbing; user-select: none; } .tech-map:focus-visible { outline: 2px solid var(--era-1); outline-offset: -2px; } .tech-lane { position: absolute; left: 0; border-top: 1px solid var(--pv-line); background: var(--pv-soft); }' +
        '.tech-map svg { position: absolute; inset: 0; pointer-events: none; } .tech-map path { fill: none; stroke: var(--era-1); stroke-width: 2; } .tech-map path.or { stroke-dasharray: 6 4; } .tech-map path.after { stroke: var(--era-3); } .tech-map path.way { stroke: var(--era-2); }' +
        '.tech-node { position: absolute; box-sizing: border-box; display: flex; flex-direction: column; justify-content: center; gap: 1px; margin: 0; padding: 2px 8px 4px; text-align: left; background: var(--tech-bg, #14181d); border: 1px solid var(--pv-line); border-radius: 0; color: var(--pv-text); font: inherit; font-size: 12px; line-height: 1.3; cursor: pointer; overflow: hidden; } html[data-theme-family="modern"] .tech-node { --tech-bg: var(--m-surface); } .tech-node span, .tech-node small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .tech-node small { color: var(--pv-dim); font-size: 10.5px; } .tech-node i { position: absolute; left: 0; bottom: 0; height: 3px; background: var(--era-1); }' +
        '.tech-node.known { border-left: 4px solid var(--era-3); } .tech-node.known i { background: var(--era-3); } .tech-node.open { border-left: 4px solid var(--era-1); } .tech-node.shut { border-style: dashed; } .tech-node.shut span { color: var(--pv-dim); } .tech-node.fading span { text-decoration: line-through; } .tech-node.near { border-color: var(--era-1); } .tech-node.way { border-color: var(--era-2); } .tech-node[aria-pressed="true"] { outline: 2px solid var(--pv-text); outline-offset: -2px; } .tech-node.off { opacity: .22; } .far .tech-node small { display: none; } .tech-node:focus-visible { outline: 2px solid var(--era-1); }' +
        '.tech-bars, .tech-time { display: flex; flex-direction: column; gap: 6px; font-size: .8rem; } .tech-bars > div { display: grid; grid-template-columns: minmax(110px, 210px) minmax(60px, 1fr) 44px minmax(0, 130px); gap: 10px; align-items: center; } .tech-bars.plain > div { grid-template-columns: minmax(110px, 210px) minmax(60px, 1fr) 44px; } .tech-board .pvk-stats { grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); } .tech-bars > div > :first-child { overflow-wrap: anywhere; } .tech-bars i, .tech-time i { position: relative; height: 10px; background: var(--pv-soft); border: 1px solid var(--pv-line); } .tech-bars b, .tech-time b { display: block; height: 100%; background: var(--era-1); } .tech-bars u { position: absolute; top: -4px; bottom: -4px; width: 2px; background: var(--era-2); } .tech-bars em { font-style: normal; text-align: right; font-variant-numeric: tabular-nums; } .tech-bars small, .tech-time small { color: var(--pv-dim); font-size: .72rem; overflow-wrap: anywhere; }' +
        '.tech-time > div { display: grid; grid-template-columns: minmax(110px, 210px) minmax(60px, 1fr) minmax(120px, 220px); gap: 10px; align-items: center; } .tech-time b.late { opacity: .35; } .tech-list tr.on td { background: var(--pv-soft); } .tech-sort { background: none; border: 0; padding: 0; color: inherit; font: inherit; cursor: pointer; } .tech-list td { overflow-wrap: anywhere; }' +
        '.tech-head .nw-btn { margin-left: auto; } .tech-links { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: .8rem; } .tech-fx { display: flex; flex-wrap: wrap; gap: 3px 12px; font-size: .78rem; color: var(--pv-text); } .tech-fx b { font-variant-numeric: tabular-nums; } .tech-ref { overflow-wrap: anywhere; margin-top: 4px; } .tech-card > div { min-width: 0; } .tech-standard { justify-content: space-between; font-size: .8rem; color: var(--pv-text); }' +
        '.pvk .tech-queue .pp-card { display: flex; flex-direction: row; text-align: left; justify-content: space-between; align-items: center; gap: 8px; padding: 7px 9px; } .tech-queue .pp-card > :first-child { min-width: 0; } .tech-moves { display: flex; gap: 4px; flex: 0 0 auto; } .tech-hubs { display: flex; flex-wrap: wrap; gap: 5px; } #contentTechnology .pp-badge:not(.good):not(.bad) { color: var(--pv-text); }');
})();
