// Generated from frontend/screens/features/districting.jsx by npm run build.
// ===== 선거 › 선거구 획정 =====
// 지도의 행정 단위를 묶어 선거구를 정한다. 지도 원본(도형 · 이름 · 인구)은 바꾸지 않고, 의석 수(districtSeatCounts)만 대표 단위에 모은다.
// 계산은 frontend/src/core/electoral/ — 여기는 화면과 게임 상태를 잇는 일만 한다.
//   D.active[원] = { of: { 단위: 대표 단위 }, names } — 지금 쓰는 선거구. 의석 수는 simState.districtSeatCounts가 원본이다
//   D.land = 영토가 바뀌었지만 아직 선거구에 반영하지 않은 땅 · D.redo = 진행 중인 절차가 끝나면 다시 그릴 원과 의석
//   D.next[원]   = 확정되어 다음 총선부터 쓸 안 · D.proc = 진행 중인 절차 · D.drafts = 저장한 획정안
/* global districtSvgMapFor, districtTendencyFor, renderDistrictSvgInto, partyRunsInChamber, seatKeyFor, getElectionSystem, gameSession, simState, switchDispTab, i18n */
(function () {
    'use strict';
    const P = window.HemiKit;
    if (!P || !HemiElection.electoral)
        return;
    const { H, r1, clamp, num, arr, obj, sum, same, fmt, signed, newId } = P;
    const { districting: X, fairness: F, geometry: G, process: S, population: N, land: T } = HemiElection.electoral;
    const mod = (k) => P.mods[k];
    const depth = () => HemiPlay.depth('politics');
    const MODES = ['apportion', 'rebalance', 'redraw'];
    const PAINT = ['border', 'deviation', 'winner', 'wasted'];
    const fresh = () => ({
        rule: { authority: '', min: 0, max: 0, tolerance: 10, regions: true, contiguous: true, islands: true, interval: 10, ratify: true, auto: true, upper: false, mobility: 1 },
        since: null, censusAt: null, census: {}, growth: {},
        active: {}, next: {}, base: {}, unfair: {}, worst: {},
        proc: [], past: [], drafts: [], climate: { grievance: 0, reform: 0 }, protestAt: null, demand: null, land: [], redo: {}, log: [],
    });
    const M = P.module({
        key: 'districting', text: 'sim.districting.', main: 'vote', sub: 'districting', after: 'subTabElecSettings',
        fresh, views: ['now', 'plan', 'fair', 'process', 'rule', 'log'], ui: { ch: 'house', paint: 'border', tool: 'pick', sel: '', draft: '', mode: 'rebalance', bloc: '', place: '' },
        lock: 'elections', clean, day, loaded: () => { cache.clear(); ready = false; },
        count: (v) => (v === 'process' ? D().proc.length : v === 'plan' ? D().drafts.length : v === 'now' ? (chambers().length ? D().land.length : 0) + (D().demand ? 1 : 0) : 0),
        bill: { plan: (args, ok) => voted(args.id, ok) },
        view: { now: viewNow, plan: viewPlan, fair: viewFair, process: viewProcess, rule: viewRule, log: viewLog },
        on: actions(), changed, disp: { draw: drawMap },
    });
    const D = () => M.D, L = M.L;
    const cache = new Map();
    let ready = false;
    // ---- 세이브 정리 ----
    function clean(d, f) {
        d.rule = { ...f.rule, ...obj(d.rule) };
        const r = d.rule;
        r.authority = S.authorities.includes(r.authority) ? r.authority : '';
        r.min = Math.round(num(r.min, 0, 0, 500));
        r.max = Math.max(r.min, Math.round(num(r.max, 0, 0, 500)));
        r.tolerance = num(r.tolerance, 10, 1, 100);
        r.interval = num(r.interval, 10, 0, 50);
        r.mobility = num(r.mobility, 1, 0, 2);
        ['regions', 'contiguous', 'islands', 'ratify', 'auto'].forEach((k) => { r[k] = r[k] !== false; });
        r.upper = r.upper === true;
        d.growth = N.restoreGrowth(d.growth);
        d.census = Object.fromEntries(Object.entries(obj(d.census)).filter(([, v]) => Number.isFinite(v) && v >= 0));
        const plan = (x, live) => {
            const p = obj(x), of = Object.fromEntries(Object.entries(obj(p.of)).filter(([, v]) => typeof v === 'string'));
            const seats = Object.fromEntries(Object.entries(obj(p.seats)).map(([k, v]) => [k, Math.round(num(v, 0, 0, 10000))]));
            return Object.keys(of).length ? { ...p, of, ...(live ? {} : { seats }), ...(live || p.names ? { names: obj(p.names) } : {}) } : null;
        };
        ['active', 'next'].forEach((k) => {
            d[k] = Object.fromEntries(['house', 'senate', 'third'].map((ch) => [ch, plan(obj(d[k])[ch], k === 'active')]).filter(([, p]) => p));
        });
        d.base = obj(d.base);
        d.unfair = obj(d.unfair);
        d.worst = obj(d.worst);
        d.climate = S.restoreClimate(d.climate);
        d.demand = d.demand && typeof d.demand === 'object' ? d.demand : null;
        d.land = T.restoreLand(d.land);
        d.redo = Object.fromEntries(Object.entries(obj(d.redo)).filter(([ch, n]) => ['house', 'senate', 'third'].includes(ch) && Number.isInteger(n) && n > 0));
        d.past = arr(d.past).slice(0, 40);
        d.proc = arr(d.proc).map((p) => p && { ...p, plan: plan(p.plan) }).filter((p) => p && p.plan && p.id && ['hearing', 'vote', 'window', 'suit'].includes(p.stage));
        d.proc.forEach((p) => {
            p.days = num(p.days, 30, 0, 400);
            ['unfair', 'merit', 'objections'].forEach((k) => { p[k] = num(p[k], 0, 0, 100); });
        });
        d.drafts = arr(d.drafts).map((p) => p && { ...p, plan: plan(p.plan) }).filter((p) => p && p.plan && p.id);
    }
    // ---- 나라 상태 ----
    const links = () => mod('links')?.D;
    const court = () => mod('court')?.D;
    const press = () => window.HemiMedia?.state?.press;
    const majority = () => sum(P.rulers().map((p) => P.shareOf(p, 'house'))) / 100;
    const conditions = () => ({
        commission: num(links()?.commission?.independence, 75, 0, 100),
        courts: court()?.judges?.length ? num(court().indep, 50, 0, 100) : 50,
        freedom: press()?.censor?.on ? 0 : num(press()?.freedom, 50, 0, 100),
        majority: majority(),
        closed: P.martial() || ['junta', 'party', 'absolute', 'martial'].includes(P.regime()), // 나라 이름이 아니라 지금 체제로
    });
    const authority = () => D().rule.authority || S.defaultAuthority(conditions());
    const chambers = () => P.chambers().filter((ch) => simState.districtMapMode === 'svg' && unitKeys(ch).length > 1);
    const chamber = () => (chambers().includes(M.ui.ch) ? M.ui.ch : (M.ui.ch = chambers()[0] || 'house'));
    // ---- 단위와 지도 ----
    const shapeKeys = (ch) => arr(districtSvgMapFor(ch)?.shapes).map((s) => s.key);
    const seatAt = (ch, k) => Number(simState.districtSeatCounts[k]?.[ch]) || 0;
    function unitKeys(ch) {
        const here = new Set(P.keysOf(ch)), of = D().active[ch]?.of || {};
        return shapeKeys(ch).filter((k) => here.has(k) && (seatAt(ch, k) > 0 || of[k]));
    }
    const written = (ch, k) => num(simState.districtPopulation[ch]?.[k] ?? simState.districtPopulation.house?.[k], 0, 0);
    const baseSeats = (ch, k) => Number(D().base[ch]?.[k] ?? seatAt(ch, k)) || 0;
    /**
     * 지도에 인구를 적지 않은 곳은 원래 의석에 비례한다고 어림한다. 모두 같다고 보면 의석이 많은 지역이 과대대표로 잘못 나온다.
     * 의석 하나의 인구는 같은 원의 적힌 지역에서, 하나도 없으면 10만 명으로 둔다
     */
    function guessPop(ch, k) {
        let pop = 0, seats = 0;
        for (const id of new Set([...Object.keys(obj(simState.districtPopulation[ch])), ...Object.keys(obj(simState.districtPopulation.house))])) {
            const p = written(ch, id), n = baseSeats(ch, id);
            if (p > 0 && n > 0) {
                pop += p;
                seats += n;
            }
        }
        return Math.round((seats ? pop / seats : 100000) * Math.max(1, baseSeats(ch, k)));
    }
    const mapPop = (ch, k) => written(ch, k) || guessPop(ch, k);
    const guessed = (ch) => { const n = unitKeys(ch).filter((k) => !written(ch, k)).length; return n ? H.dim(L('popGuess', { n })) : ''; };
    // 상원 · 3원은 지역을 대표해 인구와 일부러 다르게 짜는 일이 많다 — 규칙에서 켰을 때만 저절로 다시 그린다
    const automatic = () => chambers().filter((ch) => ch === 'house' || D().rule.upper);
    const nowPop = (ch, k) => Math.round(mapPop(ch, k) * N.scale(D().growth, k));
    const censusPop = (ch, k) => D().census[ch + ':' + k] ?? nowPop(ch, k);
    const votersOf = (ch, k, pop) => {
        const raw = mapPop(ch, k), v = window.HemiVoters ? window.HemiVoters.electorate(ch, k, 'general', raw) : raw;
        return Math.max(0, Math.round((Number(v) || 0) * (pop / raw)));
    };
    const normal = (v) => {
        const all = sum(Object.values(v));
        return all > 0 ? Object.fromEntries(Object.entries(v).filter(([, x]) => x > 0).map(([k, x]) => [k, x / all])) : null;
    };
    function units(ch, live) {
        const run = simState.parties.filter((p) => partyRunsInChamber(p, ch)), nation = normal(Object.fromEntries(run.map((p) => [p.id, P.probOf(p, ch)]))) || {};
        return unitKeys(ch).map((id) => {
            const values = districtTendencyFor(id, ch).values || {}, pop = live ? nowPop(ch, id) : censusPop(ch, id), region = simState.districtRegionMap[ch]?.[id];
            return {
                id, pop, voters: votersOf(ch, id, pop), votes: normal(Object.fromEntries(run.map((p) => [p.id, Number(values[p.id]) || 0]))) || nation,
                ...(region != null && arr(simState.regions[ch]).some((r) => same(r.id, region)) ? { region: String(region) } : {}),
            };
        });
    }
    // 이웃 · 넓이는 도형이 바뀔 때만 다시 잰다
    function graphOf(ch, list) {
        const map = districtSvgMapFor(ch), over = window.HemiGeography?.bridges() || [], key = list.map((u) => u.id).join('|') + '/' + over.join(';'), old = cache.get('g' + ch);
        if (old && old.shapes === map.shapes && old.key === key)
            return old.graph;
        const at = new Map(map.shapes.map((s) => [s.key, s])), graph = G.buildGraph(list.map((u) => at.get(u.id)));
        // 세계지도에 놓은 다리 · 해협 · 배편으로 이어진 지역구는 이어진 땅으로 본다
        const spot = new Map(list.map((u, i) => [u.id, i]));
        over.forEach(([a, b]) => { const i = spot.get(a), j = spot.get(b); if (i != null && j != null && !graph.border[i].has(j)) {
            graph.bridge[i].set(j, 0);
            graph.bridge[j].set(i, 0);
        } });
        cache.set('g' + ch, { shapes: map.shapes, key, graph });
        return graph;
    }
    function current(ch, list = units(ch)) {
        const of = D().active[ch]?.of || {}, plan = { of: {}, seats: {}, names: D().active[ch]?.names };
        list.forEach((u) => { plan.of[u.id] = of[u.id] || u.id; });
        Object.values(plan.of).forEach((id) => { plan.seats[id] = seatAt(ch, id); });
        return X.normalize(plan, list);
    }
    const planSeats = (p) => sum(Object.values(p.seats));
    const chamberTotal = (ch) => parseInt(document.getElementById(ch + 'Total')?.value, 10) || 0;
    // 규칙의 0은 "지금 선거구에 맞춰" — 지금 가장 작은 · 가장 큰 선거구의 의석
    function rules(ch) {
        const r = D().rule, now = unitKeys(ch).map((k) => seatAt(ch, k)).filter((n) => n > 0);
        const min = r.min || Math.min(...(now.length ? now : [1])), max = Math.max(min, r.max || Math.max(...(now.length ? now : [1])));
        return { min, max, tolerance: r.tolerance, regions: r.regions && arr(simState.regions[ch]).length > 0, contiguous: r.contiguous, islands: r.islands };
    }
    // 게임 난수는 씨앗 하나만 쓴다 — 획정안을 몇 벌 그리든 다른 사건의 난수 차례가 밀리지 않는다
    const stream = (seed) => () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const draw = () => stream(Math.floor(gameSession.random() * 4294967296));
    const hash = (text) => { let h = 2166136261; for (let i = 0; i < text.length; i++)
        h = Math.imul(h ^ text.charCodeAt(i), 16777619); return h; };
    const rulingIds = () => P.rulers().map((p) => String(p.id));
    // 같은 규칙으로 그린 중립안들의 의석 분포 — 화면을 그릴 때도 쓰므로 게임 난수를 건드리지 않는다
    function neutral(ch, list, graph, seats, r) {
        const sign = hash(JSON.stringify([ch, seats, r, list.map((u) => [u.id, u.pop, u.votes])])), old = cache.get('n' + ch);
        if (old && old.sign === sign)
            return old.shares;
        const shares = X.ensemble({ units: list, graph, rules: r, seats, runs: list.length > 300 ? 8 : 12, random: stream(sign) });
        cache.set('n' + ch, { sign, shares });
        return shares;
    }
    /** 획정안 하나를 모든 지표로 잰다 */
    function assess(ch, plan, opts = {}) {
        const list = opts.units || units(ch, opts.live), graph = graphOf(ch, list), r = rules(ch), now = current(ch, list);
        const p = X.normalize(plan, list), rows = X.rows(p, list, graph), seats = planSeats(p), issues = X.audit(rows, r);
        const extra = Math.max(0, chamberTotal(ch) - seats - regionSeats(ch));
        const mixed = extra > 0 && opts.lists !== false;
        const f = F.fairness({
            rows, listSeats: mixed ? extra : 0, bloc: rulingIds(),
            neutral: opts.quick || seats < 2 ? undefined : neutral(ch, list, graph, seats, r),
            ...(mixed ? overall(ch, rows, extra) : {}),
        });
        const change = X.changed(now, p, list), n = (k) => issues.filter((i) => i.kind === k);
        const unfair = F.unfairness(f, { gaps: n('gap').length, over: n('deviation').length, districts: rows.length }, change);
        const merit = S.legalMerit({
            over: n('deviation').length, worst: Math.max(0, ...n('deviation').map((i) => Math.abs(i.value))), gaps: n('gap').length, regions: n('region').length,
            districts: rows.length, partisan: unfair.parts.partisan, tolerance: r.tolerance, skipped: false,
        });
        return { ch, units: list, graph, plan: p, rows, issues, fairness: f, unfair, merit, change, seats, rules: r, extra };
    }
    const regionSeats = (ch) => sum(arr(simState.regions[ch]).map((x) => num(x.seats, 0, 0)));
    // 혼합형 — 비례 의석까지 더한 전체 결과. 비례 배분은 게임의 선거 공식을 그대로 쓴다 (권역 명부는 전국 명부로 어림한다)
    function overall(ch, rows, extra) {
        const { seats: won } = X.project(rows), votes = F.totals(rows), all = sum(Object.values(votes)) || 1;
        const list = simState.elecListVote[ch], weights = simState.parties.filter((p) => partyRunsInChamber(p, ch))
            .map((p) => ({ id: p.id, w: list ? num(list[p.id], 0, 0) : P.probOf(p, ch) || (100 * (votes[p.id] || 0)) / all }));
        const results = Object.entries(won).flatMap(([partyId, n]) => Array(n).fill({ key: '', partyId }));
        const given = HemiElection.allocateLists(getElectionSystem(ch), weights, results, extra, extra + results.length, []);
        const seats = { ...won };
        Object.entries(given || {}).forEach(([id, n]) => { seats[id] = (seats[id] || 0) + n; });
        return { votes: Object.fromEntries(weights.map((w) => [w.id, w.w])), seats };
    }
    const worstOf = (rows) => 100 * Math.max(0, ...rows.filter((r) => r.seats).map((r) => Math.abs(r.deviation)));
    const placeName = (ch, plan, id) => plan?.names?.[id] || autoName(ch, plan, id);
    function autoName(ch, plan, id) {
        const n = plan ? Object.values(plan.of).filter((x) => x === id).length : 1, name = simState.districtNames[ch]?.[id] || simState.districtNames.house?.[id] || id;
        return n > 1 ? L('group', { name, n: n - 1 }) : name;
    }
    const regionName = (ch, id) => arr(simState.regions[ch]).find((r) => same(r.id, id))?.name || '';
    // ---- 게임의 선거가 읽는 자리 ----
    let groups = null;
    function grouped(ch) {
        // 개표는 지역구마다 이 값을 묻는다 — 선거구를 바꾸지 않은 동안 묶음표를 다시 만들지 않는다
        const plan = D().active[ch];
        if (!plan)
            return null;
        if (groups?.plan !== plan) {
            const map = new Map();
            Object.entries(plan.of).forEach(([u, id]) => map.set(id, [...(map.get(id) || []), u]));
            groups = { plan, map, weights: new Map() };
        }
        return groups;
    }
    window.HemiElectoral = {
        anchor: (ch, key) => D().active[ch]?.of?.[key] || key,
        name: (ch, key) => (D().active[ch] ? placeName(ch, D().active[ch], key) : ''),
        /** 여러 단위를 묶은 선거구면 [단위, 유권자 몫] 목록, 아니면 null */
        group(ch, key) {
            const g = grouped(ch), list = g?.map.get(key);
            if (!list || list.length < 2)
                return null;
            const here = list.filter((k) => !isOut(k));
            const w = here.map((k) => votersOf(ch, k, nowPop(ch, k))), all = sum(w);
            return all > 0 ? here.map((k, i) => [k, w[i] / all]) : here.map((k) => [k, 1 / here.length]);
        },
        /** 영토가 바뀌었는데 아직 선거구에 반영하지 않은 땅의 수 */
        get land() { return D().land.length; },
        /** 총선 직전 — 확정된 안이 있으면 이 선거부터 쓴다 */
        prepare(ch) {
            if (landRows().some((x) => x.kind === 'lost' && x.keys.length))
                P.toast(L('landVote'));
            const next = D().next[ch];
            if (next) {
                activate(ch, next);
                delete D().next[ch];
                M.log('active', L('lActive', { ch: P.chName(ch) }));
            }
            else if (D().active[ch])
                activate(ch, current(ch), true);
            mod('electionlaw')?.api.screen(ch);
        },
        bridge: { list: () => mod('electionlaw')?.api.agencies() || [], listen: (fn) => { if (typeof fn === 'function')
                listeners.push(fn); } },
        plan: (ch) => (D().active[ch] ? { of: { ...D().active[ch].of } } : null),
        emit,
    };
    const listeners = [];
    function emit(event) {
        listeners.forEach((fn) => { try {
            fn({ weight: 0, key: P.nowKey(), ...event });
        }
        catch (e) {
            console.error(e);
        } });
    }
    const isOut = (k) => !!window.isDistrictUnrecovered?.(k) || !!window.isDistrictVassal?.(k);
    /** 안을 게임의 의석 배정표에 적는다. 첫 번째로 바꿀 때 원래 배정을 남겨 되돌릴 수 있게 한다 */
    function activate(ch, plan, same) {
        const list = units(ch), p = X.normalize(plan, list), before = Object.fromEntries(list.map((u) => [u.id, seatAt(ch, u.id)]));
        if (!D().base[ch] && !same)
            D().base[ch] = before;
        list.forEach((u) => {
            const row = (simState.districtSeatCounts[u.id] = simState.districtSeatCounts[u.id] || { house: 0, senate: 0, third: 0 });
            row[ch] = p.of[u.id] === u.id ? p.seats[u.id] || 0 : 0;
        });
        const plain = list.every((u) => p.of[u.id] === u.id) && !Object.keys(obj(p.names)).length;
        if (plain)
            delete D().active[ch];
        else
            D().active[ch] = { of: p.of, names: obj(p.names) };
        groups = null;
        cache.delete('a' + ch);
        if (!same) {
            window.elecUpdateDistrictInfo?.();
            window.districtRedrawAllMaps?.();
        }
    }
    // 결과를 의회에 반영한 뒤 — 없어진 선거구의 지난 당선자가 남지 않게 한다
    P.wrap('elecApplyToParliament', function (o, a) {
        const waiting = Object.keys(simState.elecLastResults), r = o.apply(this, a);
        if (waiting.length && !Object.keys(simState.elecLastResults).length) {
            waiting.forEach((ch) => {
                if (!D().base[ch])
                    return;
                const dm = simState.districtMembers[ch] || {};
                Object.keys(dm).forEach((k) => {
                    const m = /^(.*)#(\d+)$/.exec(k), base = simState.districtGrid[ch]?.[k] ? k : m ? m[1] : k;
                    if (!seatAt(ch, base)) {
                        delete dm[k];
                        delete obj(simState.districtSeatResults[ch])[base];
                    }
                });
            });
            mod('electionlaw')?.api.elected(waiting);
            M.render();
        }
        return r;
    });
    // ---- 인구 ----
    function takeCensus(quiet) {
        chambers().forEach((ch) => unitKeys(ch).forEach((k) => { D().census[ch + ':' + k] = nowPop(ch, k); }));
        D().censusAt = P.nowKey();
        cache.clear();
        if (!quiet)
            M.log('census', L('lCensus'));
    }
    function grow(months) {
        const keys = [...new Set(chambers().flatMap(unitKeys))], dist = window.HemiEconomy?.ready ? window.HemiEconomy.state.dist : null;
        if (!keys.length || !(D().rule.mobility > 0))
            return;
        const list = keys.map((id) => {
            const pop = nowPop('house', id), gdp = Number(dist?.[id]?.gdp) || 0;
            return { id, pop, pull: gdp > 0 ? Math.log(gdp / pop) : NaN };
        });
        const known = list.filter((u) => Number.isFinite(u.pull)), mean = known.length ? sum(known.map((u) => u.pull)) / known.length : 0;
        list.forEach((u) => { if (!Number.isFinite(u.pull))
            u.pull = mean; });
        const g = N.migrate(D().growth, list, months, D().rule.mobility, draw());
        D().growth = Object.fromEntries(Object.entries(g).map(([k, v]) => [k, [Math.round(v[0] * 1e5) / 1e5, Math.round(v[1] * 1e6) / 1e6]]));
    }
    // ---- 획정 만들기 ----
    function make(ch, mode, o = {}) {
        const list = units(ch), graph = graphOf(ch, list), r = rules(ch), plan = current(ch, list), seats = o.seats || planSeats(plan), random = draw();
        const job = { units: list, graph, rules: r, seats, random };
        let out = mode === 'apportion' ? X.reapportion(plan, list, r, seats) : mode === 'rebalance' ? X.rebalance({ ...job, plan }) : X.draw(job);
        if (!out)
            return null;
        if (o.bloc?.length && o.push > 0)
            out = X.refine({ ...job, plan: out, steps: Math.round(Math.min(9000, 40 * list.length) * o.push), bloc: o.bloc });
        return X.normalize(out, list);
    }
    const MAX_DRAFTS = 12;
    function keep(ch, plan, name, mode, bloc) {
        const d = { id: newId('d'), ch, name, mode, bloc: bloc || '', key: P.nowKey(), plan };
        D().drafts.unshift(d);
        if (D().drafts.length > MAX_DRAFTS)
            D().drafts.length = MAX_DRAFTS;
        M.ui.draft = d.id;
        M.ui.sel = '';
        return d;
    }
    const draft = () => D().drafts.find((d) => same(d.id, M.ui.draft) && d.ch === chamber()) || null;
    const shownPlan = (ch) => draft()?.plan || current(ch);
    // ---- 절차 ----
    const openProc = (ch) => D().proc.find((p) => p.ch === ch);
    function submit(ch, plan, why, by) {
        if (openProc(ch))
            return null;
        const a = assess(ch, plan), who = by || authority();
        const p = {
            id: newId('p'), ch, why, key: P.nowKey(), plan: a.plan, seats: a.seats, change: a.change, parts: a.unfair.parts,
            ...S.open(who, a.unfair.score, a.merit), bill: null, due: 0,
        };
        D().proc.unshift(p);
        M.log('open', L('lOpen', { ch: P.chName(ch), who: L('a_' + who) }), L('why_' + why));
        return p;
    }
    function finish(p, how) {
        p.stage = how;
        D().proc = D().proc.filter((x) => x !== p);
        D().past.unshift({ id: p.id, ch: p.ch, key: P.nowKey(), how, authority: p.authority, unfair: r1(p.unfair), merit: r1(p.merit), change: p.change });
        if (D().past.length > 40)
            D().past.length = 40;
    }
    function enact(p) {
        D().next[p.ch] = { ...p.plan, proc: p.id };
        D().unfair[p.ch] = r1(p.unfair);
        // 같은 단위라도 정한 시점의 편차가 다음 재획정을 견주는 바탕이 된다
        D().worst[p.ch] = r1(worstOf(X.rows(p.plan, units(p.ch))));
        D().since = P.nowKey();
        const s = S.shock(p.unfair, conditions());
        P.addAppr(r1(s.approval));
        commissionShift(s.independence, s.trust);
        tension(s.tension);
        emit({ kind: 'plan-enacted', actor: p.authority === 'commission' ? 'election' : p.authority === 'legislature' ? 'assembly' : 'cabinet', target: 'election', weight: p.unfair / 100 });
        if (s.reported > 0.35)
            news('enact', { ch: P.chName(p.ch), who: L('a_' + p.authority), v: Math.round(p.unfair) });
        if (s.abroad <= -1)
            window.HemiForeign?.censure?.(-s.abroad * 2);
        M.log('enact', L('lEnact', { ch: P.chName(p.ch) }), effectText(s));
    }
    const effectText = (s) => [['approval', s.approval], ['trust', s.trust], ['independence', s.independence], ['tension', s.tension]]
        .filter(([, v]) => Math.abs(v) >= 0.1).map(([k, v]) => L('e_' + k) + ' ' + signed(v)).join(' · ');
    function commissionShift(independence, trust) {
        const c = links()?.commission;
        if (!c)
            return;
        c.independence = clamp(num(c.independence, 75) + independence);
        c.trust = clamp(num(c.trust, 70) + trust);
    }
    function tension(v) {
        const d = mod('civil')?.D;
        if (d && HemiPlay.on('street'))
            d.tension = clamp(num(d.tension) + v);
    }
    function news(kind, v) {
        window.HemiNews?.publishNew?.({ outlet: L('press'), title: L('n_' + kind, v), body: L('nb_' + kind, v) });
    }
    function voted(id, ok) {
        const p = D().proc.find((x) => x.id === id);
        if (!p || p.stage !== 'vote')
            return;
        if (!ok) {
            finish(p, 'rejected');
            M.log('reject', L('lReject', { ch: P.chName(p.ch) }));
            return;
        }
        S.adopt(p);
        enact(p);
    }
    function askVote(p) {
        p.due = 0;
        if (depth() === 'auto')
            return;
        const b = P.bill('districting', 'plan', { id: p.id }, { title: L('bill', { ch: P.chName(p.ch) }), content: L('billText', { ch: P.chName(p.ch), n: Object.keys(p.plan.seats).length, s: p.seats, v: Math.round(p.unfair) }) });
        p.bill = b.id;
    }
    // 의회가 스스로 정한다 — 집권 세력의 의석에, 안이 공정할수록 야당 일부가 찬성한다
    function parliament(p) {
        const own = majority(), fair = 1 - p.unfair / 100, chance = S.logistic((own + (1 - own) * 0.5 * fair ** 2 - 0.5) / 0.04);
        const b = p.bill && P.billOf(p.bill);
        if (b?.pv) {
            b.pv.done = true;
            P.dropBill(b);
        }
        voted(p.id, gameSession.random() < chance);
    }
    function rule(p) {
        const c = court(), v = conditions().courts;
        let struck;
        if (c && HemiElection.judiciary.bench(c).length) {
            const votes = HemiElection.judiciary.ballots(c, p.merit, true, {}, conditions().closed, gameSession.random), t = HemiElection.judiciary.tally(c, votes);
            struck = t.pass;
            p.count = { y: t.y, n: t.n };
        }
        else
            struck = gameSession.random() < S.strikeChance(p.merit, v);
        p.ruling = struck ? 1 : 0;
        if (!struck) {
            finish(p, 'adopted');
            commissionShift(0, p.merit > 50 ? -3 : 2);
            M.log('upheld', L('lUpheld', { ch: P.chName(p.ch) }), p.count ? L('votes', p.count) : '');
            return;
        }
        if (D().next[p.ch]?.proc === p.id)
            delete D().next[p.ch];
        else if (D().base[p.ch])
            D().next[p.ch] = X.identity(D().base[p.ch]); // 이미 그 안으로 선거를 치렀으면 다음 선거는 원래 구역으로
        D().unfair[p.ch] = 0;
        finish(p, 'struck');
        commissionShift(2, -4);
        P.addAppr(-2);
        emit({ kind: 'plan-struck', actor: 'court', target: p.authority === 'government' ? 'cabinet' : 'assembly', weight: p.merit / 100 });
        news('struck', { ch: P.chName(p.ch) });
        M.log('struck', L('lStruck', { ch: P.chName(p.ch) }), p.count ? L('votes', p.count) : '');
    }
    function step(p, days) {
        for (const m of S.advance(p, days, conditions(), { ratify: D().rule.ratify }, gameSession.random)) {
            if (m === 'heard')
                M.log('heard', L('lHeard', { ch: P.chName(p.ch), v: Math.round(p.objections) }));
            else if (m === 'vote')
                askVote(p);
            else if (m === 'adopted')
                enact(p);
            else if (m === 'sued')
                M.log('sued', L('lSued', { ch: P.chName(p.ch) }));
            else if (m === 'final')
                finish(p, 'adopted');
            else if (m === 'ruling')
                rule(p);
        }
        if (p.stage === 'vote') {
            p.due = num(p.due) + days;
            if (p.due >= (depth() === 'auto' ? 1 : 90))
                parliament(p);
        }
    }
    // 정부 · 의회가 그릴 때는 제 몫을 챙긴다. 얼마나 챙기는지는 독립성 · 법원 · 언론이 정한다
    function start(ch, why, seats) {
        const who = authority(), push = S.partisanship(who, conditions()), partisan = push > 0.25;
        const plan = make(ch, partisan ? 'redraw' : 'rebalance', { ...(seats ? { seats } : {}), ...(partisan ? { bloc: rulingIds(), push } : {}) });
        return plan && submit(ch, plan, why, who);
    }
    function demand(c) {
        D().demand = { key: P.nowKey() };
        news('demand', {});
        M.log('demand', L('lDemand'));
        // 최소 단계에서는 정부가 스스로 답한다 — 법원과 언론이 강할수록 받아들인다
        if (depth() === 'auto')
            answer(gameSession.random() < 0.15 + 0.7 * (c.courts / 100) * (c.freedom / 100));
    }
    function answer(yes) {
        if (!D().demand)
            return;
        D().demand = null;
        if (yes) {
            D().rule.authority = 'commission';
            D().climate.reform *= 0.3;
            D().climate.grievance *= 0.6;
            commissionShift(6, 6);
            automatic().forEach((ch) => { if (!openProc(ch) && D().unfair[ch] > 15)
                start(ch, 'reform'); });
        }
        else {
            D().climate.reform *= 0.6;
            P.addAppr(-2);
            tension(8);
        }
        M.log('answer', L(yes ? 'lYes' : 'lNo'));
    }
    function day(c) {
        if (!chambers().length)
            return;
        if (!D().since) {
            // 처음 켠 나라 — 지금 선거구를 기준으로 삼는다. 이미 있던 편차만으로 바로 재획정하지 않는다
            D().since = D().censusAt = c.before;
            takeCensus(true);
            chambers().forEach((ch) => { D().worst[ch] = r1(worstOf(X.rows(current(ch), units(ch)))); });
        }
        D().proc.slice().forEach((p) => step(p, c.days));
        // 최소 단계에서는 정부가 스스로 정리한다
        if (depth() === 'auto' && D().land.length)
            settleLand(null);
        for (const [ch, seats] of Object.entries(D().redo)) {
            if (openProc(ch))
                continue;
            delete D().redo[ch];
            if (chambers().includes(ch))
                start(ch, 'territory', seats);
        }
        if (!(c.months > 0))
            return;
        const state = conditions();
        grow(c.months);
        D().climate = S.climateMonth(D().climate, Math.max(0, ...chambers().map((ch) => num(D().unfair[ch]))), state, c.months);
        const years = (a) => (a ? P.between(a, c.now) / 365.25 : 0);
        if (D().climate.grievance >= 50 && (!D().protestAt || years(D().protestAt) >= 1) && state.freedom >= 20) {
            D().protestAt = c.now;
            if (HemiPlay.on('street'))
                mod('civil')?.api.start({ name: L('protest'), demand: L('protestFor'), goal: 'policy', mood: Math.round(40 + D().climate.grievance / 2), kind: 'rally' });
            M.log('protest', L('lProtest'));
        }
        if (D().climate.reform >= 50 && !D().demand && !D().log.some((e) => e.kind === 'answer' && years(e.key) < 2))
            demand(state);
        if (D().demand && years(D().demand.key) >= 1)
            answer(false);
        const r = D().rule;
        if (r.interval > 0 && years(D().censusAt) >= r.interval)
            takeCensus();
        if (!r.auto)
            return;
        for (const ch of automatic()) {
            if (openProc(ch) || D().next[ch])
                continue;
            const why = S.due({ years: years(D().since), interval: r.interval, worst: worstOf(X.rows(current(ch), units(ch, years(D().since) < r.interval))), before: num(D().worst[ch]), tolerance: r.tolerance });
            if (why === 'drift')
                takeCensus();
            if (!why)
                continue;
            if (!start(ch, why))
                D().since = c.now;
        }
    }
    // ---- 영토가 바뀐 뒤 ----
    const homeId = () => String(arr(window.HemiHistory?.ranking?.rows).find((r) => r.self)?.id ?? '');
    const countryName = (id) => arr(window.HemiHistory?.ranking?.rows).find((r) => same(r.id, id))?.name || '';
    window.addEventListener('hemi-world-map-changed', (e) => {
        const d = e.detail || {}, W = window.HemiWorldMap;
        if (d.layer !== 'owners')
            return;
        const before = D().land, home = homeId();
        if (d.source === 'import' || !W?.state)
            D().land = [];
        // 전쟁의 강화 조약과 시나리오가 바꾼 땅만 적는다. 손으로 칠한 것은 나라를 꾸미는 일이라 이미 적힌 줄만 맞춘다
        else if (d.from && ['war', 'script'].includes(d.source)) {
            const names = obj(W.state.preset.district.names?.house);
            D().land = T.record(before, arr(d.keys).map((k) => ({ region: k, name: names[k] || k, from: d.from[k] || '', to: W.state.owners[k] || '' })), home, countryName, P.nowKey());
            const fresh = D().land.filter((x) => !before.some((y) => y.region === x.region && y.kind === x.kind)), n = (kind) => fresh.filter((x) => x.kind === kind).length;
            if (fresh.length && chambers().length) {
                M.log('land', L('lLand', { lost: n('lost'), gained: n('gained') }), fresh.slice(0, 8).map((x) => x.name).join(' · '));
                P.toast(L('landToast'));
            }
        }
        else if (before.length)
            D().land = T.prune(before, home, (k) => W.state.owners[k] || '');
        if (D().land.length || before.length)
            M.done();
    });
    /** 명단의 땅마다 해당하는 지역구. lost는 지금 선거에 드는 곳, gained는 미수복으로 빠져 있던 곳(back) 또는 새로 그려 넣은 곳(drawn) */
    function landRows() {
        if (!D().land.length)
            return [];
        const all = [...new Set(P.chambers().flatMap((ch) => Object.keys(obj(simState.districtGrid[ch]))))].map((key) => ({ key, name: P.nameOf(key) }));
        const here = all.filter((p) => !isOut(p.key)), away = all.filter((p) => window.isDistrictUnrecovered?.(p.key)), keys = new Set(here.map((p) => p.key));
        const Z = window.HemiEconZones, links = obj(Z?.state?.data), owners = obj(window.HemiWorldMap?.state?.owners), home = homeId();
        // 경제권 자료는 다음 경제 차례까지 옛 주인을 기억하므로 지금 주인을 함께 본다
        const held = new Set([...(Z?.rows().values() || [])].filter((r) => r.dist && same(owners[r.key], home)).map((r) => r.dist));
        return D().land.map((x) => {
            const at = { key: x.region, name: x.name, link: links[x.region]?.link };
            // 아직 우리 땅인 다른 구역과 이어진 지역구는 잃은 것이 아니다
            if (x.kind === 'lost')
                return { ...x, keys: [...new Set([...T.match(at, here).filter((k) => !held.has(k)), ...x.add.filter((k) => keys.has(k))])] };
            const back = T.match(at, away, false);
            return { ...x, keys: back.length ? back : T.match(at, here, false), back: back.length > 0 };
        });
    }
    // 고르는 칸은 줄마다 있다 — 어느 구역의 칸에서 골랐는지 값에 함께 적는다
    const placeOf = (region) => { const [at, k] = (M.ui.place || '').split('\n'); return at === region ? k || '' : ''; };
    const seatCap = (ch) => Math.max(1, chamberTotal(ch) - regionSeats(ch));
    /** 지역구 의석을 지킬지(남은 선거구로 옮김) 줄일지. 한 명씩 뽑는 나라는 선거구를 더 나눌 수 없으므로 줄이는 쪽이 기본이다 */
    const keepsSeats = (ch) => rules(ch).max > 1;
    /** 잃은 지역구를 선거에서 빼고 되찾은 지역구를 다시 넣은 뒤, 획정안을 만들거나(중간 · 최대) 절차를 시작한다(최소) */
    function settleLand(keepSeats) {
        const rows = landRows().filter((x) => x.keys.length), lost = rows.filter((x) => x.kind === 'lost'), back = rows.filter((x) => x.back).flatMap((x) => x.keys), gone = new Set(lost.flatMap((x) => x.keys));
        if (!rows.length || !window.HemiUnrecovered)
            return false;
        const left = P.keysOf('house').filter((k) => !gone.has(k));
        if (left.length + back.length < 1)
            return depth() === 'auto' ? false : say('landNone');
        const list = automatic(), before = Object.fromEntries(list.map((ch) => [ch, planSeats(current(ch))])), touched = (ch) => rows.some((x) => x.keys.some((k) => obj(simState.districtGrid[ch])[k]));
        const hit = list.filter(touched);
        // 되찾은 곳 — 빠져 있는 동안 선거구가 바뀌었으면 원래 의석(없으면 한 석)을 가진 저마다의 선거구로 돌아온다
        for (const ch of P.chambers())
            for (const k of back) {
                if (!obj(simState.districtGrid[ch])[k])
                    continue;
                const row = (simState.districtSeatCounts[k] = simState.districtSeatCounts[k] || { house: 0, senate: 0, third: 0 }), plan = D().active[ch];
                if ((ch === 'house' && !row[ch]) || (plan && !plan.of[k]))
                    row[ch] = Math.max(1, num(obj(D().base[ch])[k]));
            }
        D().land = D().land.filter((x) => !rows.some((r) => r.region === x.region));
        window.HemiUnrecovered.free(back);
        new Set(lost.map((x) => x.otherName)).forEach((who) => window.HemiUnrecovered.mark(lost.filter((x) => x.otherName === who).flatMap((x) => x.keys), who ? L('landKind', { who }) : L('landKindNone')));
        cache.clear();
        // 만들어 둔 안과 진행 중인 안에서도 잃은 지역을 뺀다
        const fit = (x, ch) => ({ ...x, ...X.normalize(x, units(ch)) });
        D().drafts.forEach((d) => { d.plan = fit(d.plan, d.ch); });
        D().proc.forEach((p) => { p.plan = fit(p.plan, p.ch); });
        Object.keys(D().next).forEach((ch) => { D().next[ch] = fit(D().next[ch], ch); });
        M.log('land', L('lLandDone', { lost: gone.size, gained: rows.filter((x) => x.kind === 'gained').length }), lost.flatMap((x) => x.keys).slice(0, 8).map(P.nameOf).join(' · '));
        window.elecUpdateDistrictInfo?.();
        window.districtRedrawAllMaps?.();
        let made = null;
        for (const ch of hit.filter((c) => chambers().includes(c))) {
            const keeps = keepSeats ?? keepsSeats(ch), seats = clamp(keeps ? before[ch] : planSeats(current(ch)), 1, seatCap(ch));
            if (depth() === 'auto') {
                D().redo[ch] = seats;
                continue;
            }
            const plan = make(ch, 'rebalance', { seats });
            if (!plan)
                continue;
            const d = keep(ch, plan, L(keeps ? 'landDraftKeep' : 'landDraftCut'), 'rebalance');
            d.why = 'territory';
            made = made || d;
        }
        if (made) {
            M.ui.ch = made.ch;
            M.ui.draft = made.id;
            M.ui.view = 'plan';
            M.showDisp();
        }
    }
    function landCard() {
        const rows = landRows();
        if (!rows.length)
            return '';
        const seats = (x) => sum(x.keys.map((k) => seatAt('house', k))), ready = rows.some((x) => x.keys.length), keeps = keepsSeats('house'), here = P.keysOf('house');
        const state = (x) => {
            if (!x.keys.length)
                return L(x.kind === 'lost' ? 'landNoLost' : 'landNoGained');
            const at = x.keys.slice(0, 3).map(P.nameOf).join(' · ') + (x.keys.length > 3 ? ' +' + (x.keys.length - 3) : '');
            return x.kind === 'lost' ? L('landIs', { at, n: seats(x) }) : L(x.back ? 'landBack' : 'landDrawn', { at });
        };
        const item = (x) => HemiGameUI.jsx("li", null,
            HemiGameUI.jsx("b", null, x.name),
            " ",
            L(x.kind === 'lost' ? 'landTo' : 'landFrom', { who: x.otherName || L('landNobody') }),
            H.dim(state(x)),
            x.kind === 'lost' && (!x.keys.length || x.add.length) ? H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.sel('u/place', M.ui.place, [['', L('landPick')], ...here.filter((k) => !x.keys.includes(k)).map((k) => [x.region + '\n' + k, P.nameOf(k)])], L('landPickT', { name: x.name })),
                H.btn('landAdd', L('landAdd'), '', x.region, !placeOf(x.region)),
                x.add.length ? H.btn('landDrop', L('landDrop'), '', x.region) : '')) : '');
        return H.card(HemiGameUI.jsx(HemiGameUI.Fragment, null,
            HemiGameUI.jsx("b", null, L('landT')),
            H.dim(L('landH')),
            HemiGameUI.jsx("ul", { className: "dt-list dt-land" }, rows.slice(0, 12).map(item)),
            rows.length > 12 ? H.dim(L('landMore', { n: rows.length - 12 })) : '',
            H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.btn('landKeep', L('landKeep'), keeps ? 'nw-primary' : '', null, !ready),
                H.btn('landCut', L('landCut'), keeps ? '' : 'nw-primary', null, !ready),
                rows.some((x) => x.kind === 'gained' && !x.keys.length) ? H.btn('landMap', L('landMap')) : '',
                H.btn('landSkip', L('landSkip')))),
            H.dim(L('landSeatsH'))));
    }
    // ---- 조작 ----
    function changed(path) {
        if (/^d\/rule\/(min|max)$/.test(path) && D().rule.max && D().rule.max < D().rule.min)
            D().rule.max = D().rule.min;
        if (/^d\/rule/.test(path))
            cache.clear();
        if (path === 'u/ch') {
            M.ui.sel = '';
            M.ui.draft = '';
        }
        if (/^u\/(paint|tool|ch|draft|sel)$/.test(path))
            M.drawDisp();
    }
    const say = (k, v) => { P.toast(L(k, v)); return false; };
    function actions() {
        const edit = (f) => () => {
            const d = draft();
            if (!d)
                return say('needDraft');
            const list = units(d.ch), next = f(d, list, graphOf(d.ch, list));
            if (!next)
                return false;
            d.plan = next;
            if (!next.seats[M.ui.sel] && next.seats[M.ui.sel] !== 0)
                M.ui.sel = next.of[M.ui.sel] || '';
            M.drawDisp();
        };
        const sub = (v) => { M.showDisp(); return v; };
        return {
            map() { M.showDisp(); return false; },
            paint(v) { M.ui.paint = v; M.render(); M.drawDisp(); return false; },
            tool(v) { M.ui.tool = v; M.render(); M.drawDisp(); return false; },
            census() { takeCensus(); },
            startNow() {
                const ch = chamber();
                if (openProc(ch))
                    return say('busy');
                if (!start(ch, 'order'))
                    return say('cannot');
            },
            generate(v) {
                const ch = chamber(), mode = MODES.includes(v) ? v : 'rebalance', bloc = depth() === 'full' && M.ui.bloc ? (M.ui.bloc === 'ruling' ? rulingIds() : [M.ui.bloc]) : [];
                const seats = Math.round(num(document.getElementById('dtSeats')?.value, planSeats(current(ch)), 1, Math.max(1, chamberTotal(ch) - regionSeats(ch))));
                const plan = make(ch, mode, { seats, bloc, push: bloc.length ? 1 : 0 });
                if (!plan)
                    return say('cannot');
                sub(keep(ch, plan, L('m_' + mode) + (bloc.length ? ' · ' + blocName(M.ui.bloc) : ''), mode, M.ui.bloc));
            },
            copy() { const ch = chamber(); sub(keep(ch, shownPlan(ch), L('handmade'), 'hand')); },
            open(v) { M.ui.draft = v; M.ui.sel = ''; M.render(); M.showDisp(); return false; },
            drop(v) { D().drafts = D().drafts.filter((d) => !same(d.id, v)); M.ui.sel = ''; M.drawDisp(); },
            pick(v) { M.ui.sel = v; M.render(); M.drawDisp(); return false; },
            merge: (v) => edit((d, list) => (M.ui.sel && v && v !== M.ui.sel ? X.merge(d.plan, list, M.ui.sel, v) : null))(),
            split: edit((d, list, graph) => {
                const next = X.split(d.plan, list, graph, M.ui.sel, draw());
                if (next === d.plan) {
                    say('cannotSplit');
                    return null;
                }
                return next;
            }),
            out: (v) => edit((d, list) => {
                if (d.plan.of[v] === v && Object.values(d.plan.of).filter((x) => x === v).length < 2)
                    return null;
                const head = d.plan.of[v], rest = list.filter((u) => d.plan.of[u.id] === head && u.id !== v), of = { ...d.plan.of }, seats = { ...d.plan.seats };
                // 떼어 낸 단위가 새 선거구가 된다. 의석은 옛 선거구에서 한 석을 나눠 받는다
                if (head === v) {
                    const to = rest[0].id;
                    rest.forEach((u) => { of[u.id] = to; });
                    seats[to] = seats[v];
                }
                const from = head === v ? of[rest[0].id] : head, give = seats[from] > 1 ? 1 : 0;
                of[v] = v;
                seats[v] = give;
                seats[from] -= give;
                return X.normalize({ ...d.plan, of, seats }, list);
            })(),
            seatUp: edit((d) => ({ ...d.plan, seats: { ...d.plan.seats, [M.ui.sel]: (d.plan.seats[M.ui.sel] || 0) + 1 } })),
            seatDown: edit((d) => (d.plan.seats[M.ui.sel] > 0 ? { ...d.plan, seats: { ...d.plan.seats, [M.ui.sel]: d.plan.seats[M.ui.sel] - 1 } } : null)),
            rename: edit((d) => {
                const v = document.getElementById('dtName')?.value.trim().slice(0, 60), names = { ...obj(d.plan.names) };
                if (v)
                    names[M.ui.sel] = v;
                else
                    delete names[M.ui.sel];
                return { ...d.plan, names };
            }),
            even: edit((d, list) => X.reapportion(d.plan, list, rules(d.ch), planSeats(d.plan))),
            submit() {
                const d = draft();
                if (!d)
                    return say('needDraft');
                if (openProc(d.ch))
                    return say('busy');
                if (Object.values(d.plan.seats).some((n) => !n))
                    return say('emptySeat');
                if (planSeats(d.plan) > chamberTotal(d.ch) - regionSeats(d.ch))
                    return say('tooMany', { n: chamberTotal(d.ch) - regionSeats(d.ch) });
                submit(d.ch, d.plan, d.why === 'territory' ? 'territory' : 'order');
                M.ui.view = 'process';
            },
            sue(v) {
                const p = D().proc.find((x) => same(x.id, v));
                if (!p || p.stage !== 'window')
                    return false;
                S.file(p);
                M.log('sued', L('lSued', { ch: P.chName(p.ch) }));
            },
            withdraw(v) {
                const p = D().proc.find((x) => same(x.id, v)), b = p?.bill && P.billOf(p.bill);
                if (!p || (p.stage !== 'hearing' && p.stage !== 'vote'))
                    return false;
                if (b?.pv) {
                    b.pv.done = true;
                    P.dropBill(b);
                }
                finish(p, 'withdrawn');
                M.log('withdraw', L('lWithdraw', { ch: P.chName(p.ch) }));
            },
            vote(v) {
                const p = D().proc.find((x) => same(x.id, v));
                if (!p || p.stage !== 'vote')
                    return false;
                parliament(p);
            },
            restore() {
                const ch = chamber();
                if (!D().base[ch])
                    return false;
                sub(keep(ch, X.identity(D().base[ch]), L('original'), 'hand'));
            },
            landKeep: () => settleLand(true),
            landCut: () => settleLand(false),
            landSkip() {
                D().land = [];
                M.log('land', L('lLandSkip'));
            },
            landMap() { switchSubTab('nation', 'territory'); return false; },
            landAdd(v) {
                const x = D().land.find((e) => e.region === v), k = placeOf(v);
                if (!x || !k)
                    return false;
                M.ui.place = '';
                if (!x.add.includes(k))
                    x.add.push(k);
            },
            landDrop(v) {
                const x = D().land.find((e) => e.region === v);
                if (!x)
                    return false;
                x.add = [];
            },
            yes() { answer(true); },
            no() { answer(false); },
        };
    }
    const blocName = (v) => (v === 'ruling' ? L('ruling') : P.partyById(v)?.name || '');
    // ---- 화면 ----
    const shownMetrics = ['malapportionment', 'ratio', 'deviation', 'wasted', 'gallagher', 'parties', 'efficiency', 'median', 'bias', 'compactness', 'outlier'];
    const unit = { ratio: '×', parties: '', compactness: '' };
    const value = (m) => (m.value == null ? '—' : (['efficiency', 'median', 'bias', 'outlier'].includes(m.id) ? signed(m.value) : m.id === 'compactness' ? m.value.toFixed(2) : String(r1(m.value))) + (unit[m.id] ?? '%'));
    const chooser = () => {
        const list = chambers();
        return list.length > 1 ? H.grid(H.sel('u/ch', chamber(), list.map((c) => [c, P.chName(c)]), L('chamber'))) : '';
    };
    const none = () => (chambers().length ? null : H.empty(L('noMap')));
    const issueText = (list) => {
        const by = (k) => list.filter((i) => i.kind === k).length;
        return ['deviation', 'indivisible', 'gap', 'island', 'region', 'magnitude'].filter(by).map((k) => L('i_' + k, { n: by(k) }));
    };
    const badge = (v) => H.badge(L(v < 15 ? 'lv_low' : v < 40 ? 'lv_mid' : 'lv_high') + ' ' + Math.round(v), v < 15 ? 'good' : v < 40 ? '' : 'bad');
    function basis() {
        const ch = chamber(), old = cache.get('a' + ch), key = hash(JSON.stringify([P.nowKey(), D().active[ch], D().next[ch], D().rule, unitKeys(ch).map((k) => [seatAt(ch, k), districtTendencyFor(k, ch).values]), chamberTotal(ch), rulingIds()]));
        if (old && old.key === key)
            return old.a;
        const a = assess(ch, current(ch));
        cache.set('a' + ch, { key, a });
        return a;
    }
    function seatTable(a, b) {
        const all = (x) => x.fairness.seats, ids = [...new Set([...Object.keys(all(a)), ...Object.keys(b ? all(b) : {})])], votes = F.totals(a.rows), total = sum(Object.values(votes)) || 1;
        return H.table([L('party'), L('vote'), L('seatsNow'), ...(b ? [L('seatsNew'), L('diff')] : [])], ids.sort((x, y) => (all(a)[y] || 0) - (all(a)[x] || 0)).map((id) => [
            H.party(P.partyById(id)), r1((100 * (votes[id] || 0)) / total) + '%', all(a)[id] || 0, ...(b ? [all(b)[id] || 0, signed((all(b)[id] || 0) - (all(a)[id] || 0), 0)] : []),
        ]));
    }
    function viewNow() {
        const no = none();
        if (no)
            return no;
        const a = basis(), ch = chamber(), c = D().climate, real = X.rows(a.plan, units(ch, true)), p = openProc(ch);
        return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            chooser(),
            landCard(),
            D().demand ? H.card(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                HemiGameUI.jsx("b", null, L('demandT')),
                H.dim(L('demandH')),
                H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.btn('yes', L('demandYes'), 'nw-primary'),
                    H.btn('no', L('demandNo')))))) : '',
            H.stat([
                [L('districts'), a.rows.filter((r) => r.seats).length, L('system_' + a.fairness.system)],
                [L('seats'), a.seats, a.extra ? L('listSeats', { n: a.extra }) : ''],
                [L('authority'), L('a_' + authority()), D().rule.authority ? '' : L('byState')],
                [L('worstCensus'), r1(worstOf(a.rows)) + '%', L('allowed', { n: D().rule.tolerance })],
                [L('worstNow'), r1(worstOf(real)) + '%', D().censusAt ? L('censusAt', { d: P.dateText(D().censusAt) }) : L('noCensus')],
                [L('unfair'), Math.round(a.unfair.score), L('unfairHint')],
            ]),
            guessed(ch),
            issueText(a.issues).length ? H.sec(L('issues'), HemiGameUI.jsx("ul", { className: "dt-list" }, issueText(a.issues).map((t) => HemiGameUI.jsx("li", null, t)))) : '',
            D().next[ch] ? H.card(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                HemiGameUI.jsx("b", null, L('nextT')),
                H.dim(L('nextH')))) : '',
            p ? H.card(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                HemiGameUI.jsx("b", null, L('procT')),
                H.dim(L('s_' + p.stage) + (p.days ? ' · ' + L('left', { n: p.days }) : '')))) : '',
            H.sec(L('climate'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.meter(c.grievance, L('grievance'), c.grievance > 50 ? 'bad' : c.grievance > 25 ? 'mid' : 'good'),
                H.meter(c.reform, L('reform'), '')), L('climateHint')),
            H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.btn('map', L('openMap'), 'nw-primary'),
                H.btn('census', L('census')),
                H.btn('startNow', L('startNow'), '', null, !!p))),
            H.sec(L('expected'), seatTable(a), L('expectedHint'))));
    }
    function districtCard(d, a) {
        const r = a.rows.find((x) => x.id === M.ui.sel), ch = d.ch;
        if (!r)
            return H.dim(L('pickOne'));
        const near = X.neighbours(a.plan, a.units, a.graph, r.id), at = new Map(a.units.map((u) => [u.id, u]));
        return H.card(HemiGameUI.jsx(HemiGameUI.Fragment, null,
            HemiGameUI.jsx("b", null, placeName(ch, a.plan, r.id)),
            H.stat([
                [L('pop'), fmt(r.pop)], [L('voters'), fmt(r.voters)], [L('seats'), r.seats],
                [L('dev'), signed(100 * r.deviation) + '%', L(Math.abs(r.deviation * 100) > a.rules.tolerance ? 'over' : 'within')],
                [L('compact'), r.compactness.toFixed(2)], [L('parts'), L(r.parts > 1 ? (r.island ? 'island' : 'gap') : 'whole')],
            ]),
            H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.btn('seatUp', L('seatUp')),
                H.btn('seatDown', L('seatDown'), '', null, !r.seats),
                H.btn('split', L('split'), '', null, r.units.length < 2 || r.seats < 2))),
            H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                HemiGameUI.jsx("input", { id: "dtName", className: "nw-in", type: "text", defaultValue: obj(a.plan.names)[r.id] || '', placeholder: placeName(ch, a.plan, r.id), "aria-label": L('name') }),
                H.btn('rename', L('rename')))),
            near.length ? HemiGameUI.jsx(HemiGameUI.Fragment, null,
                HemiGameUI.jsx("small", { className: "nw-dim" }, L('mergeWith')),
                H.row(near.slice(0, 12).map((id) => H.btn('merge', placeName(ch, a.plan, id), '', id)))) : '',
            HemiGameUI.jsx("details", { "data-k": "units" },
                HemiGameUI.jsx("summary", null, L('unitList', { n: r.units.length })),
                H.table([L('unit'), L('pop'), L('region'), ''], r.units.map((k) => [P.nameOf(k), fmt(at.get(k)?.pop), regionName(ch, at.get(k)?.region), r.units.length > 1 ? H.btn('out', L('takeOut'), '', k) : ''])))));
    }
    function viewPlan() {
        const no = none();
        if (no)
            return no;
        const ch = chamber(), now = basis(), d = draft(), a = d ? assess(ch, d.plan) : null, full = depth() === 'full', list = D().drafts.filter((x) => x.ch === ch);
        return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            chooser(),
            H.sec(L('makeT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    HemiGameUI.jsx("label", { className: "pvk-f" },
                        HemiGameUI.jsx("span", null, L('districtSeats')),
                        HemiGameUI.jsx("input", { id: "dtSeats", className: "nw-in nw-num", type: "number", min: "1", max: String(Math.max(1, chamberTotal(ch) - regionSeats(ch))), defaultValue: String(d ? a.seats : now.seats), "aria-label": L('districtSeats') })),
                    full ? H.sel('u/bloc', M.ui.bloc, [['', L('fairAim')], ['ruling', L('ruling')], ...P.realParties().map((p) => [p.id, p.name])], L('aim')) : '')),
                H.row(MODES.map((m) => H.btn('generate', L('m_' + m), m === 'rebalance' ? 'nw-primary' : '', m))),
                HemiGameUI.jsx("ul", { className: "dt-list nw-dim" }, MODES.map((m) => HemiGameUI.jsx("li", null,
                    HemiGameUI.jsx("b", null, L('m_' + m)),
                    " ",
                    L('mh_' + m)))),
                M.ui.bloc && full ? H.dim(L('aimWarn')) : '',
                H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.btn('copy', L('byHand')),
                    D().base[ch] ? H.btn('restore', L('original')) : ''))), L('makeH')),
            list.length ? H.sec(L('drafts'), HemiGameUI.jsx("div", { className: "pvk-list" }, list.map((x) => HemiGameUI.jsx("div", { className: "nw-row" },
                H.btn('open', x.name + ' · ' + P.dateText(x.key), d === x ? 'nw-primary' : '', x.id),
                H.x('drop', x.id))))) : '',
            a ? HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.sec(L('compare'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.table([L('metric'), L('before'), L('after')], [
                        [L('districts'), now.rows.length, a.rows.length], [L('seats'), now.seats, a.seats],
                        [L('worst'), r1(worstOf(now.rows)) + '%', r1(worstOf(a.rows)) + '%'],
                        [L('moved'), '—', r1(100 * a.change) + '%'],
                        [L('unfair'), badge(now.unfair.score), badge(a.unfair.score)],
                        [L('merit'), '—', badge(a.merit)],
                    ]),
                    issueText(a.issues).length ? HemiGameUI.jsx("ul", { className: "dt-list" }, issueText(a.issues).map((t) => HemiGameUI.jsx("li", null, t))) : H.dim(L('noIssues')),
                    seatTable(now, a),
                    impact(a)), L('compareH')),
                H.sec(L('editT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        H.btn('tool', L('t_pick'), M.ui.tool === 'pick' ? 'nw-primary' : '', 'pick'),
                        H.btn('tool', L('t_paint'), M.ui.tool === 'paint' ? 'nw-primary' : '', 'paint'),
                        H.btn('even', L('even')),
                        H.btn('map', L('openMap')))),
                    H.dim(L(M.ui.tool === 'paint' ? 'paintH' : 'pickH')),
                    districtCard(d, a))),
                H.btn('submit', L('submit', { who: L('a_' + authority()) }), 'nw-primary', null, !!openProc(ch))) : H.dim(L('noDraft'))));
    }
    // 확정하면 무엇이 얼마나 움직이는지 미리 보여 준다
    function impact(a) {
        const s = S.shock(a.unfair.score, conditions()), text = effectText(s);
        return HemiGameUI.jsx("p", { className: "nw-dim" },
            L('impact'),
            " ",
            text || L('noImpact'),
            a.unfair.score > 15 ? ' · ' + ['population', 'partisan', 'shape'].filter((k) => a.unfair.parts[k] >= 1).map((k) => L('p_' + k) + ' ' + Math.round(a.unfair.parts[k])).join(', ') : '');
    }
    function spread(f) {
        const o = f.outlier;
        if (!o)
            return '';
        const lo = Math.min(o.low, o.mean + o.gap) - 0.03, hi = Math.max(o.high, o.mean + o.gap) + 0.03, x = (v) => 10 + (380 * (v - lo)) / (hi - lo || 1), pct = (v) => r1(100 * v) + '%', tight = x(o.high) - x(o.low) < 46;
        return HemiGameUI.jsx("svg", { className: "pvk-svg", viewBox: "0 0 400 64", role: "img", "aria-label": L('spreadLabel', { a: pct(o.low), b: pct(o.high), c: pct(o.mean + o.gap) }) },
            HemiGameUI.jsx("line", { x1: "10", x2: "390", y1: "34", y2: "34", stroke: "currentColor", opacity: ".3" }),
            HemiGameUI.jsx("line", { x1: x(o.low), x2: x(o.high), y1: "34", y2: "34", stroke: "currentColor", strokeWidth: "8", opacity: ".35" }),
            HemiGameUI.jsx("line", { x1: x(o.mean), x2: x(o.mean), y1: "26", y2: "42", stroke: "currentColor", strokeWidth: "2" }),
            HemiGameUI.jsx("path", { d: `M${x(o.mean + o.gap)} 28l7 -12h-14z`, fill: "#e5762f" }),
            HemiGameUI.jsx("text", { x: x(o.low) + (tight ? -3 : 0), y: "56", textAnchor: tight ? 'end' : 'middle' }, pct(o.low)),
            HemiGameUI.jsx("text", { x: x(o.high) + (tight ? 3 : 0), y: "56", textAnchor: tight ? 'start' : 'middle' }, pct(o.high)),
            HemiGameUI.jsx("text", { x: clamp(x(o.mean + o.gap), 30, 370), y: "12", textAnchor: "middle" },
                L('thisPlan'),
                " ",
                pct(o.mean + o.gap)));
    }
    function viewFair() {
        const no = none();
        if (no)
            return no;
        const ch = chamber(), now = basis(), d = draft(), a = d ? assess(ch, d.plan) : null, f = now.fairness, g = a?.fairness;
        const get = (x, id) => x.metrics.find((m) => m.id === id);
        return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            chooser(),
            H.dim(L('fairH', { s: L('system_' + f.system), n: r1(f.effective), t: r1(100 * f.two) })),
            guessed(ch),
            H.sec(L('outlierT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                spread(g || f),
                H.dim(L((g || f).outlier ? 'outlierH' : 'outlierNone')))),
            HemiGameUI.jsx("div", { className: "pvk-list" }, shownMetrics.map((id) => {
                const m = get(f, id), n = g && get(g, id);
                return H.card(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    HemiGameUI.jsx("div", { className: "nw-row" },
                        HemiGameUI.jsx("b", null, L('k_' + id)),
                        HemiGameUI.jsx("span", { className: "dt-val" },
                            value(m),
                            n ? ' → ' + value(n) : ''),
                        H.badge(L('fit_' + (n || m).fit), (n || m).fit === 'ok' ? 'good' : (n || m).fit === 'no' ? 'bad' : '')),
                    H.dim(L('w_' + (n || m).why)),
                    HemiGameUI.jsx("details", { "data-k": 'm' + id },
                        HemiGameUI.jsx("summary", null, L('about')),
                        HemiGameUI.jsx("p", null, L('kh_' + id)),
                        ['efficiency', 'median', 'bias'].includes(id) && m.value != null ? HemiGameUI.jsx("p", null, L('side', { p: P.partyById(f.favoured)?.name || '' })) : '')));
            }))));
    }
    function viewProcess() {
        const no = none();
        if (no)
            return no;
        return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            D().proc.length ? D().proc.map((p) => H.card(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                HemiGameUI.jsx("div", { className: "nw-row" },
                    HemiGameUI.jsx("b", null,
                        P.chName(p.ch),
                        " \u00B7 ",
                        L('s_' + p.stage)),
                    badge(p.unfair)),
                H.dim(L('a_' + p.authority) + ' · ' + L('why_' + p.why) + ' · ' + P.dateText(p.key)),
                HemiGameUI.jsx("ol", { className: "dt-steps" }, ['hearing', 'vote', 'window', 'suit'].filter((s) => s !== 'vote' || p.authority === 'legislature' || (p.authority === 'commission' && D().rule.ratify)).map((s) => HemiGameUI.jsx("li", { "aria-current": s === p.stage ? 'step' : undefined }, L('s_' + s)))),
                H.stat([[L('leftT'), p.stage === 'vote' ? L('waiting') : L('left', { n: p.days })], [L('objections'), Math.round(p.objections)], [L('merit'), Math.round(p.merit)]]),
                H.dim(L('sh_' + p.stage)),
                H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    p.stage === 'window' && depth() !== 'auto' ? H.btn('sue', L('sue'), '', p.id) : '',
                    p.stage === 'vote' ? H.btn('vote', L('voteNow'), 'nw-primary', p.id) : '',
                    p.stage === 'hearing' || p.stage === 'vote' ? H.btn('withdraw', L('withdraw'), '', p.id) : ''))))) : H.empty(L('noProc')),
            D().past.length ? H.sec(L('pastT'), H.table([L('date'), L('chamber'), L('result'), L('unfair'), L('moved')], D().past.map((x) => [P.dateText(x.key), P.chName(x.ch), L('s_' + x.how), Math.round(x.unfair), r1(100 * num(x.change)) + '%']))) : ''));
    }
    function viewRule() {
        const r = D().rule, no = none(), ch = no ? 'house' : chamber(), auto = no ? { min: 1, max: 1 } : rules(ch), v = (k, a, b, s, u) => H.num('d/rule/' + k, r[k], a, b, s, L('r_' + k), u);
        return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            H.sec(L('whoT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.grid(H.sel('d/rule/authority', r.authority, [['', L('byStateOpt', { a: L('a_' + S.defaultAuthority(conditions())) })], ...S.authorities.map((a) => [a, L('a_' + a)])], L('authority'))),
                H.meter(100 * S.partisanship(authority(), conditions()), L('partisan'), S.partisanship(authority(), conditions()) > 0.5 ? 'bad' : 'mid'),
                H.dim(L('partisanH')),
                H.check('d/rule/ratify', r.ratify, L('r_ratify')))),
            H.sec(L('standardT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    v('min', 0, 500, 1),
                    v('max', 0, 500, 1),
                    v('tolerance', 1, 100, 1, '%'),
                    v('interval', 0, 50, 1, L('years')))),
                H.dim(L('sizeH', { a: auto.min, b: auto.max })),
                H.dim(L('venice')),
                ['regions', 'contiguous', 'islands'].map((k) => H.check('d/rule/' + k, r[k], L('r_' + k))))),
            H.sec(L('popT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.check('d/rule/auto', r.auto, L('r_auto')),
                chambers().length > 1 ? H.check('d/rule/upper', r.upper, L('r_upper')) : '',
                depth() === 'full' ? H.slide('d/rule/mobility', L('r_mobility'), r.mobility, L('mobilityH'), 0, 2) : '',
                H.dim(L('popH'))))));
    }
    function viewLog() {
        const l = D().log.slice().reverse().slice(0, 150);
        return l.length ? H.log(l) : H.empty(L('noLog'));
    }
    // ---- 지도 ----
    const HUES = [205, 25, 145, 280, 55, 340, 175, 95];
    function paintOrder(a) {
        // 맞닿은 선거구가 같은 색이 되지 않게 차례로 칠한다
        const color = new Map();
        a.rows.slice().sort((x, y) => y.units.length - x.units.length || (x.id < y.id ? -1 : 1)).forEach((r) => {
            const used = new Set(X.neighbours(a.plan, a.units, a.graph, r.id).map((id) => color.get(id)));
            let c = Math.abs(hash(r.id)) % HUES.length;
            for (let i = 0; i < HUES.length && used.has(c); i++)
                c = (c + 1) % HUES.length;
            color.set(r.id, c);
        });
        return color;
    }
    function legendFor(a) {
        if (M.ui.paint === 'deviation')
            return [['#3b6fb6', L('g_under')], ['#8a8f96', L('g_even')], ['#c9542b', L('g_over')]];
        if (M.ui.paint === 'wasted')
            return [[P.ramp(0.05), L('g_wasteLow')], [P.ramp(0.5), L('g_wasteMid')], [P.ramp(0.95), L('g_wasteHigh')]];
        if (M.ui.paint === 'winner')
            return Object.keys(a.fairness.seats).map((id) => P.partyById(id)).filter(Boolean).slice(0, 8).map((p) => [p.color, p.name]);
        return [];
    }
    function drawMap(box) {
        if (!box)
            return;
        if (!chambers().length) {
            HemiGameUI.surface(box, H.empty(L('noMap')));
            return;
        }
        const ch = chamber(), d = draft(), a = d ? assess(ch, d.plan, { quick: true }) : assess(ch, current(ch), { quick: true });
        const of = new Map(a.rows.flatMap((r) => r.units.map((k) => [k, r]))), colors = M.ui.paint === 'border' ? paintOrder(a) : null, edit = d && M.ui.view === 'plan';
        HemiGameUI.surface(box, HemiGameUI.jsx(HemiGameUI.Fragment, null,
            HemiGameUI.jsx("h3", null, L('mapT', { ch: P.chName(ch), name: d ? d.name : L('currentPlan') })),
            HemiGameUI.jsx("div", { className: "nw-row", role: "group", "aria-label": L('paintT') }, PAINT.map((k) => HemiGameUI.jsx("button", { type: "button", className: 'nw-btn ' + (M.ui.paint === k ? 'nw-primary' : ''), "data-a": "paint", "data-v": k, "aria-pressed": M.ui.paint === k }, L('v2_' + k)))),
            H.dim(L('vh_' + M.ui.paint) + (edit ? ' ' + L(M.ui.tool === 'paint' ? 'paintH' : 'pickH') : '')),
            HemiGameUI.jsx("div", { id: "dtMap", className: "pvk-map" }),
            P.legend(legendFor(a)),
            H.dim(L('marks'))));
        const map = box.querySelector('#dtMap'), worst = Math.max(a.rules.tolerance * 2, worstOf(a.rows));
        const waste = (r) => { const all = sum(Object.values(r.votes)), won = a.fairness.wins[r.id] || {}; return all ? sum(Object.entries(r.votes).filter(([k]) => !won[k]).map(([, v]) => v)) / all : 0; };
        const fill = (k) => {
            const r = of.get(k);
            if (!r || !r.seats)
                return '#55585e';
            if (colors)
                return `hsl(${HUES[colors.get(r.id)]} 42% ${M.ui.sel === r.id ? 62 : 44}%)`;
            if (M.ui.paint === 'deviation') {
                const t = clamp((100 * r.deviation) / worst, -1, 1);
                return `color-mix(in srgb, ${t < 0 ? '#3b6fb6' : '#c9542b'} ${Math.round(Math.abs(t) * 90 + 10)}%, #8a8f96)`;
            }
            if (M.ui.paint === 'wasted')
                return P.ramp(clamp(waste(r), 0, 0.999));
            const top = Object.entries(a.fairness.wins[r.id] || {}).sort((x, y) => y[1] - x[1])[0];
            return P.partyById(top?.[0])?.color || '#55585e';
        };
        renderDistrictSvgInto(map, {
            chamber: ch, zoomKey: 'districting' + ch, hideAbbr: true, clickable: true, getFill: fill, selectedKey: M.ui.sel,
            groupOf: (k) => of.get(k)?.id ?? null,
            title: (k) => {
                const r = of.get(k);
                if (!r)
                    return P.nameOf(k) + ' — ' + L('outside');
                return `${placeName(ch, a.plan, r.id)}${r.units.length > 1 ? ' · ' + P.nameOf(k) : ''} — ${L('pop')} ${fmt(r.pop)} · ${L('voters')} ${fmt(r.voters)} · ${L('seats')} ${r.seats} · ${L('dev')} ${signed(100 * r.deviation)}% · ${L('k_wasted')} ${r1(100 * waste(r))}% · ${Object.entries(a.fairness.wins[r.id] || {}).map(([id, n]) => (P.partyById(id)?.name || '?') + ' ' + n).join(', ')}`;
            },
            onClickKey: (k) => {
                const r = of.get(k);
                if (!r)
                    return;
                if (edit && M.ui.tool === 'paint' && M.ui.sel && !M.blocked('d/drafts')) {
                    if (r.id === M.ui.sel)
                        return;
                    d.plan = X.move(d.plan, a.units, k, M.ui.sel);
                    M.ui.sel = d.plan.of[M.ui.sel] || M.ui.sel;
                    M.done();
                    return;
                }
                M.ui.sel = r.id;
                M.render();
            },
        });
        // 허용 폭을 넘은 곳은 색뿐 아니라 ▲(과소대표) ▼(과대대표)로, 이어지지 않은 곳은 ◆로 적는다
        const svg = map.querySelector('svg'), at = new Map(a.units.map((u, i) => [u.id, a.graph.geo[i]])), vb = svg?.viewBox.baseVal;
        if (!svg || !vb)
            return;
        const size = Math.max(vb.width, vb.height) / 62;
        a.rows.forEach((r) => {
            const over = r.seats && Math.abs(100 * r.deviation) > a.rules.tolerance, apart = a.rules.contiguous && r.parts > 1, g = at.get(r.id);
            if ((!over && !apart) || !g)
                return;
            const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
            Object.entries({ x: g.x, y: g.y, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': Math.min(size, 0.7 * Math.sqrt(g.area)), fill: '#fff', stroke: '#000', 'stroke-width': size / 9, 'paint-order': 'stroke', 'pointer-events': 'none', 'data-decor': '1' }).forEach(([k, v]) => t.setAttribute(k, v));
            t.textContent = (over ? (r.deviation > 0 ? '▲' : '▼') : '') + (apart ? '◆' : '');
            svg.appendChild(t);
        });
    }
    P.css(`
        .dt-list { margin: 0; padding-left: 1.1em; font-size: .82rem; color: var(--pv-text); } .dt-list.nw-dim { color: var(--pv-dim); } .dt-land li + li { margin-top: 6px; } .dt-val { margin-left: auto; font-variant-numeric: tabular-nums; color: var(--pv-text); font-weight: 600; }
        .dt-steps { display: flex; flex-wrap: wrap; gap: 4px; list-style: none; margin: 0; padding: 0; counter-reset: dt; } .dt-steps li { counter-increment: dt; border: 1px solid var(--pv-line); padding: 3px 8px; font-size: .76rem; color: var(--pv-dim); } .dt-steps li::before { content: counter(dt) '. '; } .dt-steps li[aria-current] { color: var(--pv-text); border-color: currentColor; font-weight: 700; }
    `);
    M.api = { assess, current, make, submit, units, rules, conditions, authority, activate, settleLand, landRows, commissionShift, tension, emit, openProc, start, chambers };
})();
