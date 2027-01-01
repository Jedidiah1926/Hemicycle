// Generated from frontend/screens/features/cartography.jsx by npm run build.
// ===== 지도 표현 — 세계 › 지도 표현 =====
// 게임이 이미 가진 자료를 열두 가지 지도로 보여 준다. 자료를 만들거나 고치지 않고, 모르는 값은 '자료 없음'으로 남긴다.
//   그리기는 js/map-view.js와 그리기 엔진이, 단계 · 색 · 선 계산은 HemiCartography(frontend/src/cartography/themes.ts)가 맡는다.
//   화면 설정은 세이브가 아니라 이 컴퓨터에 남는다 (HemiMapView.prefs).
/* global i18n, showCustomConfirm */
(function () {
    'use strict';
    const P = window.HemiKit, B = window.HemiGeography, C = window.HemiCartography, V = window.HemiMapView;
    if (!P || !B || !C || !V || !HemiElection.geography)
        return;
    const { H, same, toast } = P, G = HemiElection.geography, X = HemiElection.international, NS = 'http://www.w3.org/2000/svg', BLANK = '#35404b', LIST = 40, VIEWS = ['modes', 'layers', 'graphics', 'find'];
    const A = () => B.atlas, W = () => window.HemiWorldMap, keys = () => W().keys, setup = () => V.prefs.setup, quality = () => C.allowed(V.prefs.quality), ui = () => M.ui, lang = () => (window.HemiLang?.lang === 'en' ? 'en' : 'ko');
    const rows = () => window.HemiHistory?.ranking?.rows || [];
    const nameOf = (id) => {
        if (!id)
            return i18n('sim.worldMap.43');
        const r = rows().find((x) => same(x.id, id));
        if (r?.self)
            return document.getElementById('nationNameInput')?.value.trim() || i18n('sim.history.173');
        return r?.name || i18n('pv.geography.goneNation');
    };
    const colorOf = (id) => W().colorOf(id);
    const place = (k) => A().name(k, lang());
    const num = (v, digits = 0) => Number(v).toLocaleString(undefined, { maximumFractionDigits: digits });
    const money = (v) => { try {
        return window.HemiEconomy.amount(v);
    }
    catch (e) {
        return num(v);
    } };
    const ground = (t) => i18n('sim.geo.' + t);
    const world = () => P.mods.foreign?.D.on ? P.mods.foreign.api.world() : null;
    const today = () => B.day();
    const dated = (day) => P.dateText(HemiCalendar.keyOf(HemiCalendar.parts(day)));
    // ---- 레이어가 읽는 자료 ----
    // 갈래(cats)나 값(vals)을 프로빈스마다 하나씩 준다. null은 자료 없음이며 칠하지 않는다
    /** of(k) → 갈래 id | null. defs: 갈래 id → { label, color, pattern } */
    function cats(l, of, defs, o = {}) {
        const list = keys(), at = list.map((k) => of(k)), count = new Map();
        for (const c of at)
            if (c != null)
                count.set(c, (count.get(c) || 0) + 1);
        const memo = new Map(), def = (c) => { let d = memo.get(c); if (!d) {
            d = { ...defs(c) };
            if (l.colors[c])
                d.color = l.colors[c];
            memo.set(c, d);
        } return d; };
        return {
            color: (i) => (at[i] == null ? null : o.tone?.(list[i]) || def(at[i]).color),
            pattern: (i) => { const p = o.mark?.(list[i], i); if (p)
                return p; const d = at[i] == null ? null : def(at[i]).pattern; return d ? { id: d } : null; },
            text: (i) => (at[i] == null ? null : def(at[i]).label + (o.more?.(list[i]) || '')),
            texture: !!o.texture,
            missing: list.length - [...count.values()].reduce((a, b) => a + b, 0),
            legend: [...count].sort((a, b) => b[1] - a[1]).map(([c, n]) => ({ id: c, n, ...def(c), fixed: !!o.fixed })),
            notes: o.notes || [],
        };
    }
    /** of(k) → 수 | null */
    function vals(l, of, say, o = {}) {
        const at = keys().map((k) => { const v = of(k); return v == null || !Number.isFinite(v) ? NaN : v; }), colors = o.colors || C.rampOf(l.ramp, l), s = o.scale || C.quantiles(at, colors);
        const known = at.reduce((n, v) => n + (v === v), 0), tally = s ? s.colors.map(() => 0) : [];
        if (s)
            for (const v of at)
                if (v === v)
                    tally[C.stepOf(s, v)]++;
        return {
            color: (i) => (s && at[i] === at[i] ? s.colors[C.stepOf(s, at[i])] : null),
            pattern: () => null,
            text: (i) => (at[i] === at[i] ? say(at[i]) + (o.more?.(keys()[i]) || '') : null),
            missing: at.length - known,
            legend: known && s ? s.colors.map((color, i) => ({ id: 's' + i, color, n: tally[i], fixed: true, label: s.cuts.length ? (i ? say(s.cuts[i - 1]) : o.scale ? '' : say(s.low)) + ' – ' + (i < s.cuts.length ? say(s.cuts[i]) : o.scale ? '' : say(s.high)) : say(s.low) })) : [],
            notes: o.notes || [], ramp: !o.colors && !o.scale,
        };
    }
    const nothing = (why) => ({ color: () => null, pattern: () => null, text: () => null, missing: keys().length, legend: [], notes: [], why });
    const value = (k, f) => A().value(k, f)?.value ?? null;
    const CLIMATE = { tropical: ['#3f8f5a', 'dots'], arid: ['#dcb35c', 'desert'], temperate: ['#8fbf6a', ''], continental: ['#5b8fb5', 'rows'], polar: ['#dfeaf1', 'ice'] };
    const WATER = { sea: ['#2f6f9f', 'ocean'], lake: ['#4fa3c4', 'water'], coast: ['#e0c98a', 'dots'], inland: ['#a9a48f', ''] };
    const WATERS = { internal: ['#7fc0d8', 'dots'], territorial: ['#4c96bd', 'rows'], eez: ['#2c6a98', 'waves'], high: ['#143d63', 'ocean'] };
    const SIDE = { own: ['#3d8fd1', ''], ally: ['#4fa88a', 'dots'], enemy: ['#c9493d', 'cross'], other: ['#8b8f94', ''] };
    const TIE = { self: ['#f0c24b', ''], war: ['#b3261e', 'cross'], sanction: ['#d9773f', 'counter'], severed: ['#7d4a86', 'diagonal'], ally: ['#1f6fb2', 'dots'], pact: ['#6fb1dd', 'rows'], normal: ['#9aa0a4', ''] };
    const SECTOR = { agri: ['#5b986d', 'farmland'], manuf: ['#bf8052', 'grid'], service: ['#437fa2', 'dots'] };
    const fixed = (table, text) => (c) => ({ label: text(c), color: table[c][0], pattern: table[c][1] });
    const country = (c) => ({ label: nameOf(c), color: colorOf(c) });
    const goods = () => [...new Set(keys().flatMap((k) => Object.keys(value(k, 'resources') || {})))].sort().slice(0, 60);
    const goodName = (id) => { const k = 'pv.foreign.g_' + id; return window.HemiLang?.has?.(k) ? i18n(k) : id; };
    const parties = () => P.realParties().filter((p) => p.status !== 'banned');
    /** 지역구마다 정당 지지율. 지역구와 이어진 프로빈스에만 있다 */
    const seatMemo = { rev: -1, map: new Map() };
    function support(k) {
        const d = B.district(k);
        if (!d)
            return null;
        if (seatMemo.rev !== version) {
            seatMemo.rev = version;
            seatMemo.map.clear();
        }
        let s = seatMemo.map.get(d);
        if (!s) {
            const by = P.supportIn([d]), l = parties().map((p) => [p.id, by[p.id] || 0]).sort((a, b) => b[1] - a[1]);
            seatMemo.map.set(d, (s = { by, lead: l[0]?.[1] > 0 ? l[0][0] : null, margin: l[0] ? l[0][1] - (l[1]?.[1] || 0) : 0 }));
        }
        return s;
    }
    const drawOwner = (l, owner, holder, notes) => cats(l, (k) => (A().kind(k) === 'land' ? owner(k) || null : owner(k) || null), country, {
        tone: (k) => { const h = holder?.(k); return h && h !== owner(k) ? colorOf(h) : null; },
        // 점령은 빗금, 영유권 다툼은 점, 공동 통치는 그물
        mark: (k) => { const o = owner(k), h = holder?.(k); return h && h !== o ? { id: 'diagonal', ink: o ? colorOf(o) : '#111111' } : holder && A().claims(k).some((c) => c !== o) ? { id: 'dots' } : holder && A().shared(k).length ? { id: 'grid' } : null; },
        more: (k) => { const o = owner(k), h = holder?.(k); return h && h !== o ? ' · ' + M.L('heldBy', { name: nameOf(h) }) : ''; },
        fixed: true, notes,
    });
    const SOURCES = {
        political: {
            metrics: () => ['controller', 'owner'],
            read: (l, m) => drawOwner(l, (k) => A().owner(k), m === 'owner' ? null : (k) => A().controller(k), m === 'owner' ? [] : [['diagonal', M.L('markHeld')], ['dots', M.L('markClaim')], ['grid', M.L('markShared')]]),
        },
        terrain: {
            metrics: () => ['terrain'],
            read: (l) => cats(l, (k) => value(k, 'terrain') || null, (c) => ({ label: ground(c), color: HemiWorldMapData.terrainColors[c] || BLANK, pattern: c }), { texture: true, tone: (k) => (l.colors[value(k, 'terrain')] ? null : A().record(k).terrainColor || null) }),
        },
        elevation: {
            metrics: () => ['elevation'],
            read: (l) => {
                const say = (v) => num(v) + ' m', r = vals(l, (k) => value(k, 'elevation') ?? (value(k, 'depth') != null ? -value(k, 'depth') : null), say), own = l.ramp !== 'custom', list = keys();
                // 세계 지도의 고도 색(바다 · 땅)을 그대로 쓴다. 색을 직접 고르면 분위 단계로 칠한다
                if (own) {
                    const at = list.map((k) => value(k, 'elevation') ?? (value(k, 'depth') != null ? -value(k, 'depth') : null));
                    r.color = (i) => (at[i] == null ? null : HemiWorldMapData.elevationColor(at[i]));
                    r.legend = r.legend.length ? HEIGHTS.filter((h) => at.some((v) => v != null) && h >= -4000).map((h) => ({ id: 'h' + h, color: HemiWorldMapData.elevationColor(h), label: say(h), fixed: true })) : [];
                }
                return { ...r, smooth: own };
            },
        },
        imagery: { metrics: () => ['image'], read: () => ({ ...nothing(picture ? '' : M.L('noImage')), image: true, missing: 0 }) },
        climate: { metrics: () => ['climate'], read: (l) => cats(l, (k) => A().record(k).climate || null, fixed(CLIMATE, (c) => i18n(`pv.geography.climate_${c}`)), {}) },
        hydro: {
            metrics: () => ['water', 'waters', 'depth', 'rivers'],
            read: (l, m) => {
                const notes = streams().length ? [['line', M.L('markRiver')]] : [];
                if (m === 'depth')
                    return { ...vals(l, (k) => value(k, 'depth'), (v) => num(v) + ' m', { notes }), rivers: true };
                if (m === 'waters')
                    return { ...cats(l, (k) => A().record(k).waters || null, fixed(WATERS, (c) => i18n(`pv.geography.waters_${c}`)), { notes }), rivers: true };
                if (m === 'rivers')
                    return { ...vals(l, (k) => A().record(k).rivers?.length ?? null, (v) => M.L('nRivers', { n: num(v) }), { notes, more: (k) => ' · ' + A().record(k).rivers.join(', ') }), rivers: true };
                return { ...cats(l, (k) => { const t = A().kind(k); return t !== 'land' ? t : A().coast(k) == null ? null : A().coast(k).value ? 'coast' : 'inland'; }, fixed(WATER, (c) => M.L('w_' + c)), { notes }), rivers: true };
            },
        },
        population: {
            metrics: () => ['density', 'total', 'urban'],
            read: (l, m) => (m === 'total' ? vals(l, (k) => value(k, 'population'), (v) => M.L('people', { n: num(v) })) : m === 'urban' ? vals(l, (k) => value(k, 'urban'), (v) => num(v, 1) + '%') : vals(l, (k) => A().density(k), (v) => M.L('perArea', { n: num(v, 1) }))),
        },
        economy: {
            metrics: () => ['output', 'head', 'infra', 'sector', 'zone', ...(window.HemiExtraction?.metrics() || []), ...goods().map((g) => 'good:' + g)],
            read: (l, m) => {
                if (window.HemiExtraction?.metrics().includes(m)) {
                    const data = window.HemiExtraction.totals(m);
                    return vals(l, k => data.get(k) ?? null, v => num(v, 2) + ' kt');
                }
                if (m === 'head')
                    return vals(l, (k) => { const p = value(k, 'population'), o = value(k, 'output'); return p > 0 && o != null ? o / p : null; }, (v) => money(v));
                if (m === 'infra')
                    return vals(l, (k) => value(k, 'infra'), (v) => num(v));
                if (m === 'sector')
                    return cats(l, (k) => { const s = value(k, 'industry'); return s ? Object.keys(SECTOR).reduce((a, b) => (s[b] > s[a] ? b : a)) : null; }, fixed(SECTOR, (c) => i18n('pv.geography.' + c)));
                if (m === 'zone') {
                    const E = W().economic, by = new Map(E.zones.map((z, i) => [z.id, { label: z.name || z.abbr || z.id, color: HemiWorldMapData.color(z.color) ? z.color : ['#437fa2', '#c34e4e', '#8f72ac', '#b49c47'][i % 4], pattern: C.PLAIN[i % C.PLAIN.length] }]));
                    return cats(l, (k) => (by.has(E.regions[k]) ? E.regions[k] : null), (c) => by.get(c));
                }
                if (m.startsWith('good:'))
                    return vals(l, (k) => value(k, 'resources')?.[m.slice(5)] ?? null, (v) => num(v, 1));
                return vals(l, (k) => value(k, 'output'), (v) => money(v));
            },
        },
        election: {
            metrics: () => ['lead', 'margin', ...parties().map((p) => 'party:' + p.id)],
            read: (l, m) => {
                if (!keys().some((k) => B.district(k)))
                    return nothing(M.L('noDistrict'));
                const pct = (v) => num(v, 1) + '%';
                if (m === 'margin')
                    return vals(l, (k) => support(k)?.margin ?? null, (v) => M.L('points', { n: num(v, 1) }));
                if (m.startsWith('party:')) {
                    const id = m.slice(6), p = parties().find((x) => same(x.id, id));
                    return vals(l, (k) => { const s = support(k); return s ? s.by[id] || 0 : null; }, pct, { colors: l.ramp === 'custom' ? null : C.between('#f0f0ef', p?.color || '#666666') });
                }
                const by = new Map(parties().map((p, i) => [String(p.id), { label: p.name, color: p.color || '#888888', pattern: i ? C.PLAIN[(i - 1) % C.PLAIN.length] : '' }]));
                return cats(l, (k) => { const s = support(k); return s?.lead != null ? String(s.lead) : null; }, (c) => by.get(c), { more: (k) => ' ' + pct(support(k).by[support(k).lead] || 0), fixed: true });
            },
        },
        military: {
            metrics: () => ['side', 'troops', 'infra'],
            read: (l, m) => {
                if (m === 'infra')
                    return vals(l, (k) => value(k, 'infra'), (v) => num(v));
                const t = window.HemiWar?.on && window.HemiWar.state;
                if (!t)
                    return nothing(M.L('noWar'));
                const foes = new Set(), allies = new Set();
                for (const w of t.wars)
                    if (w.status !== 'ended')
                        for (const [p, q] of [[w.a, w.b], [w.b, w.a]])
                            if (p.includes(t.home)) {
                                p.forEach((id) => id !== t.home && allies.add(id));
                                q.forEach((id) => foes.add(id));
                            }
                // 적의 병력은 전쟁 화면처럼 숨긴다
                if (m === 'troops') {
                    const men = new Map();
                    for (const u of t.units)
                        if (!u.sea && (u.owner === t.home || allies.has(u.owner)))
                            men.set(u.at, (men.get(u.at) || 0) + u.men);
                    return { ...vals(l, (k) => men.get(k) ?? null, (v) => M.L('people', { n: num(v) })), gap: M.L('troopsGap') };
                }
                const own = (k) => A().owner(k), hold = (k) => t.control[k] || own(k);
                return cats(l, (k) => { const c = hold(k); return !c ? null : c === t.home ? 'own' : allies.has(c) ? 'ally' : foes.has(c) ? 'enemy' : 'other'; }, fixed(SIDE, (c) => M.L('s_' + c)), { mark: (k) => (hold(k) !== own(k) ? { id: 'diagonal', ink: '#111111' } : null), more: (k) => ' · ' + nameOf(hold(k)), notes: [['diagonal', M.L('markHeld')]] });
            },
        },
        diplomacy: {
            metrics: () => ['tie', 'affinity', 'trust', 'threat', 'tension'],
            read: (l, m) => {
                const w = world(), me = nation();
                if (!w)
                    return nothing(M.L('noWorld'));
                if (!w.countries[me])
                    return nothing(M.L('noNation'));
                const who = (k) => { const o = A().owner(k); return o && w.countries[o] ? o : null; };
                if (m !== 'tie') {
                    const memo = new Map(), of = (id) => { if (!memo.has(id))
                        memo.set(id, X.relation(w, me, id)[m]); return memo.get(id); }, wide = ['affinity', 'trust'].includes(m) && Object.keys(w.countries).some((id) => id !== me && of(id) < 0);
                    return vals(l, (k) => { const o = who(k); return o && o !== me ? of(o) : null; }, (v) => num(v), { scale: wide ? C.around(100) : undefined, more: (k) => ' · ' + nameOf(who(k)) });
                }
                const memo = new Map(), tie = (id) => {
                    if (id === me)
                        return 'self';
                    const r = X.relation(w, me, id), p = X.inForce(w, me, id), fight = window.HemiWar?.on && window.HemiWar.state?.wars.some((x) => x.status !== 'ended' && ((x.a.includes(me) && x.b.includes(id)) || (x.b.includes(me) && x.a.includes(id))));
                    if (fight || r.manual === 'war')
                        return 'war';
                    if (r.severed)
                        return 'severed';
                    if (w.sanctions.some((s) => (s.target === id && s.senders.includes(me)) || (s.target === me && s.senders.includes(id))))
                        return 'sanction';
                    return r.manual === 'ally' || p.some((t) => t.clauses.includes('defense') || t.clauses.includes('offense')) ? 'ally' : p.length ? 'pact' : 'normal';
                };
                return cats(l, (k) => { const o = who(k); if (!o)
                    return null; if (!memo.has(o))
                    memo.set(o, tie(o)); return memo.get(o); }, fixed(TIE, (c) => M.L('t_' + c)), { more: (k) => ' · ' + nameOf(who(k)) });
            },
        },
        history: {
            metrics: () => ['past', 'changes'],
            read: (l, m) => {
                const log = A().history();
                if (m === 'changes') {
                    const n = new Map();
                    for (const e of log)
                        for (const c of e.changes)
                            if (['owner', 'control', 'occupier'].includes(c.facet))
                                for (const k of c.keys)
                                    n.set(k, (n.get(k) || 0) + 1);
                    return log.length ? vals(l, (k) => n.get(k) ?? 0, (v) => M.L('times', { n: num(v) })) : nothing(M.L('noHistory'));
                }
                const day = when(), then = A().at(day);
                return { ...drawOwner(l, (k) => then.facet('owner', k), null, []), stamp: dated(day) };
            },
        },
    };
    const HEIGHTS = [-4000, -200, -1, 0, 500, 1000, 2000, 3000, 5000];
    // 지도 자료 읽기(js/world-map-data.js)는 이 파일보다 늦게 열린다
    let stopMemo = null;
    const stops = () => stopMemo ??= [-12000, -4000, -200, -1, 0, 500, 1000, 2000, 3000, 5000].map((h) => [h, ...C.parseColor(HemiWorldMapData.elevationColor(h))]);
    const metricName = (id, m) => (m.startsWith('reserve:') ? M.L('m_known') + ' · ' + goodName(m.slice(8)) : m.startsWith('good:') ? M.L('m_good', { name: goodName(m.slice(5)) }) : m.startsWith('party:') ? M.L('m_party', { name: parties().find((p) => same(p.id, m.slice(6)))?.name || '?' }) : M.L('m_' + m));
    const metricOf = (l) => { const list = SOURCES[l.id].metrics(); return list.includes(l.metric) ? l.metric : list[0]; };
    const nation = () => { const w = world(), id = ui().nation; return w && id && w.countries[id] ? id : w?.home || ''; };
    /** 역사 지도가 보여 줄 날. 날짜가 있는 기록의 처음부터 오늘까지 */
    const span = () => { const d = A().history().map((e) => e.day).filter((x) => x != null); return d.length ? [Math.min(...d) - 1, Math.max(today(), ...d)] : null; };
    const when = () => { const s = span(); return s ? Math.max(s[0], Math.min(s[1], ui().day ?? s[1])) : today(); };
    const streams = () => { const l = W()?.state?.extra?.rivers; return Array.isArray(l) ? l.filter((r) => Array.isArray(r?.points) && r.points.length > 3 && r.points.every(Number.isFinite)) : []; };
    // ---- 그림 ----
    let version = 0, // 자료가 바뀐 판
    made = null, // { version, readers: [[레이어, 읽은 것]], sheets, mix, facets, … }
    shown = false, picture = null, // { bitmap, box, name } 사용자가 준 배경
    riverMemo = { of: null, groups: [] }, revision = 0;
    const dirty = () => { version++; made = null; };
    const month = () => HemiCalendar.parts(today()).m;
    function build() {
        if (made?.version === version)
            return made;
        const s = setup(), q = quality(), list = keys(), on = s.layers.filter((l) => l.on);
        const readers = on.map((l) => [l, SOURCES[l.id].read(l, metricOf(l))]), textured = (r) => s.patterns === 'all' || (s.patterns === 'auto' && (!r.texture || q.texture));
        const fill = ([l, r]) => ({ opacity: l.opacity, color: r.color, pattern: textured(r) ? r.pattern : () => null });
        // 화면 방식이 SVG일 때와 SVG 도형이 쓰는 한 겹짜리 색
        const mix = C.compose(list.length, readers.filter(([, r]) => !r.image).map(fill), false, C.patternId);
        return (made = { version, readers, fill, mix, on });
    }
    const hexAt = (m, i) => { const p = i * 8, a = m[p + 3] / 255, b = C.parseColor(BLANK); return C.hex([0, 1, 2].map((c) => m[p + c] * a + b[c] * (1 - a))); };
    function sheets(b) {
        const s = setup(), q = quality(), n = keys().length, out = [], group = [];
        const flush = () => { if (group.length) {
            out.push({ kind: 'fill', id: 'g' + out.length, paint: C.compose(n, group, s.patterns !== 'off', C.patternId), revision: ++revision });
            group.length = 0;
        } };
        // 아무 레이어도 값을 모르는 곳은 옅은 빗금. 흰 바탕과 낮은 값의 옅은 색을 헷갈리지 않는다
        if (!b.readers.some(([, r]) => r.image))
            group.push({ opacity: 0.12, color: (i) => (b.readers.some(([, r]) => r.text(i) != null) ? null : '#7d8894'), pattern: () => ({ id: 'unknown', ink: '#7d8894' }) });
        for (const e of b.readers) {
            const [l, r] = e;
            if (r.image) {
                flush();
                if (picture)
                    out.push({ kind: 'image', opacity: l.opacity });
                continue;
            }
            if (r.smooth && q.smooth) {
                flush();
                out.push({ kind: 'ground', opacity: l.opacity, stops: stops() });
                continue;
            }
            group.push(b.fill(e));
            if (s.season && q.season && ['terrain', 'climate', 'elevation'].includes(l.id)) {
                const m = month(), at = keys().map((k) => C.season(A().record(k).climate, m, s.south));
                group.push({ opacity: (i) => (at[i]?.amount || 0) * l.opacity, color: (i) => at[i]?.color || null });
            }
        }
        flush();
        if (s.relief && q.relief)
            out.push({ kind: 'relief', opacity: 0.75 });
        if (s.contour && q.contour)
            out.push({ kind: 'contour', opacity: 0.55, interval: s.interval || (V.view?.height ? C.niceInterval(V.view.height) : 500), color: V.dark() ? [30, 22, 12] : [70, 48, 26] });
        const wet = b.readers.find(([, r]) => r.rivers);
        if (wet && streams().length) {
            const raw = W().state.extra.rivers;
            if (riverMemo.of !== raw)
                riverMemo = { of: raw, groups: C.riverGroups(streams(), W().box) };
            out.push({ kind: 'rivers', opacity: wet[0].opacity, color: [29, 99, 158], groups: riverMemo.groups });
        }
        // 기울인 지도에서는 고른 곳을 SVG 테두리 대신 그림에 직접 칠한다
        if (s.tilt && q.tilt && chosen().length) {
            const set = new Set(chosen()), list = keys();
            out.push({ kind: 'fill', id: 'pick', paint: C.compose(n, [{ opacity: 0.45, color: (i) => (set.has(list[i]) ? '#ffd65c' : null), pattern: () => ({ id: 'grid', ink: '#3a2600' }) }], true, C.patternId), revision: ++revision });
        }
        return out;
    }
    /** 프로빈스마다 나라 · 권역 · 주 · 경제권 번호 */
    function belongs() {
        const list = keys(), out = new Uint16Array(list.length * C.FACETS), ids = [0, 1, 2, 3].map(() => new Map()), names = [[''], [''], [''], ['']], E = W().economic;
        const put = (i, f, v) => { if (!v)
            return; let n = ids[f].get(v); if (!n) {
            n = Math.min(65535, names[f].length);
            ids[f].set(v, n);
            names[f].push(v);
        } out[i * C.FACETS + f] = n; };
        const then = setup().mode === 'history' && made?.readers.some(([l]) => l.id === 'history' && metricOf(l) === 'past') ? A().at(when()) : null;
        list.forEach((k, i) => {
            const v = W().province(k), o = then ? then.facet('owner', k) : A().owner(k);
            put(i, 0, o);
            put(i, 1, v.region && o + '\n' + v.region);
            put(i, 2, v.state && o + '\n' + v.region + '\n' + v.state);
            put(i, 3, E.regions[k]);
        });
        return { out, names };
    }
    function labelList(f, want) {
        const mesh = V.view?.mesh, list = [];
        if (!mesh)
            return list;
        const only = (at) => Uint16Array.from({ length: mesh.count }, (_, i) => f.out[i * C.FACETS + at]), add = (at, kind, text, rank) => C.groupSpots(mesh.sites, mesh.near, only(at)).forEach((p, g) => list.push({ id: kind + g, text: text(f.names[at][g]), x: p.x, y: p.y, room: p.room, kind, rank: rank + p.area / (mesh.size[0] * mesh.size[1]) }));
        if (want.country)
            add(0, 'country', (id) => nameOf(id), 300);
        if (want.region)
            add(1, 'unit', (v) => v.split('\n')[1], 100);
        const all = keys(), S = (i) => mesh.sites.subarray(i * 7, i * 7 + 7);
        if (want.city) {
            const seats = new Set(Object.values(A().doc.capitals)), shapes = W().state.preset.district.svgMap.shapes;
            all.forEach((k, i) => { const size = Math.round(Number(shapes[i].province?.city)) || 0, top = seats.has(k) || size === 3; if (top || size > 0) {
                const p = S(i);
                list.push({ id: 'c' + k, text: shapes[i].province?.cityName || place(k), x: p[4], y: p[5], kind: 'city', capital: top, rank: 200 + (top ? 50 : size * 10) });
            } });
        }
        if (want.province)
            all.forEach((k, i) => { const p = S(i); list.push({ id: 'p' + k, text: place(k), x: p[4], y: p[5], room: p[2] - p[0], kind: 'province', rank: p[6] / (mesh.size[0] * mesh.size[1]) }); });
        return list;
    }
    const look = () => ({ font: getComputedStyle(document.body).fontFamily || 'sans-serif', ...(V.dark() ? { color: '#f4f7fa', dim: '#dbe3ea', halo: 'rgba(8,12,18,.92)' } : { color: '#16202a', dim: '#2f3d4a', halo: 'rgba(255,255,255,.94)' }) });
    /** 엔진이 부른다: 지금 설정의 그림 전부 */
    function scene() {
        if (!A())
            return null;
        const s = setup(), q = quality(), b = build();
        const f = (b.facets ??= belongs());
        const e = s.emphasis;
        return {
            style: {
                sheets: sheets(b), lines: C.lineStyles({ dark: false, emphasis: e, show: { ...s.lines } }),
                light: { azimuth: s.sun, altitude: 42, exaggerate: s.exaggerate }, tilt: s.tilt && q.tilt ? 38 : 0, shadows: s.shadows && q.shadows, detail: true,
            },
            facets: f.out, labels: { list: labelList(f, s.labels), look: look() },
        };
    }
    V.labels = () => { if (!A())
        return { list: [] }; const was = made; made = null; const f = belongs(); made = was; return { list: labelList(f, { country: true, city: true }), look: look() }; };
    /** 프로빈스 고도. 하나도 없으면 null */
    V.elevation = () => { if (!A())
        return null; let some = false; const v = Float32Array.from(keys(), (k) => { const z = value(k, 'elevation') ?? (value(k, 'depth') != null ? -value(k, 'depth') : null); if (z != null)
        some = true; return z ?? NaN; }); return some ? v : null; };
    // 지도 파일에 든 고도 격자 (worldMap.extra.relief). 읽는 함수는 지도 가져오기(js/world-map-data.js)가 준다
    const gridMemo = { of: null, v: null };
    V.grid = () => {
        const extra = W()?.state?.extra, raw = extra?.relief;
        if (!raw || typeof HemiWorldMapData.relief !== 'function')
            return null;
        if (gridMemo.of === raw)
            return gridMemo.v;
        gridMemo.of = raw;
        gridMemo.v = null;
        try {
            const r = HemiWorldMapData.relief(extra), o = W().box;
            if (r && r.width > 1 && r.height > 1 && r.data.length === r.width * r.height && r.box?.length === 4)
                gridMemo.v = { width: r.width, height: r.height, data: Float32Array.from(r.data, (z) => (z === -32768 ? NaN : z)), box: [r.box[0] - o[0], r.box[1] - o[1], r.box[2], r.box[3]], source: r.source === 'real' ? 'real' : 'generated' };
        }
        catch (e) {
            console.warn('[map] relief', e);
        }
        return gridMemo.v;
    };
    // ---- 사용자 배경 그림 (이 컴퓨터의 IndexedDB. 지도마다 하나) ----
    const mapId = () => { const S = W()?.state; if (!S)
        return ''; let h = 2166136261; const add = (t) => { for (let i = 0; i < t.length; i++)
        h = Math.imul(h ^ t.charCodeAt(i), 16777619); }; add(S.preset.district.svgMap.viewBox); const l = S.preset.district.svgMap.shapes; for (let i = 0; i < l.length; i += Math.max(1, l.length >> 9))
        add(JSON.stringify(l[i].attrs)); return (h >>> 0).toString(36) + '-' + l.length; };
    const base = (write, run) => new Promise((ok, bad) => { const q = indexedDB.open('hemicycleMapImages', 1); q.onupgradeneeded = () => q.result.createObjectStore('images'); q.onerror = () => bad(q.error); q.onsuccess = () => { const db = q.result, t = db.transaction('images', write ? 'readwrite' : 'readonly'), r = run(t.objectStore('images')); t.oncomplete = () => { db.close(); ok(r.result); }; t.onerror = t.onabort = () => { db.close(); bad(t.error); }; }; });
    let pictureFor = null, pictureView = null;
    function setPicture(bitmap, row) {
        picture = bitmap ? { ...row, size: [bitmap.width, bitmap.height] } : null;
        V.view?.setImage(bitmap, row?.box);
        pictureView = V.view;
        if (!V.view)
            bitmap?.close();
        again();
    }
    const MAXW = 4096;
    async function decode(blob) {
        const raw = await createImageBitmap(blob), k = Math.min(1, MAXW / Math.max(raw.width, raw.height));
        if (k === 1)
            return raw;
        const small = await createImageBitmap(raw, { resizeWidth: Math.round(raw.width * k), resizeHeight: Math.round(raw.height * k), resizeQuality: 'high' });
        raw.close();
        return small;
    }
    async function restore(force) {
        const id = mapId();
        if (id === pictureFor && !force)
            return;
        pictureFor = id;
        if (picture && !force)
            setPicture(null);
        if (!id)
            return;
        try {
            const row = await base(false, (s) => s.get(id));
            if (!row || id !== pictureFor)
                return;
            const bitmap = await decode(row.blob);
            if (id === pictureFor)
                setPicture(bitmap, { name: row.name, box: row.box });
            else
                bitmap.close();
        }
        catch (e) { /* 저장소를 쓸 수 없으면 이번 실행 동안만 보인다 */ }
    }
    async function openPicture(file) {
        if (!file)
            return;
        if (!/^image\/(png|jpeg|webp|bmp)$/.test(file.type) || file.size > 64 * 1024 * 1024)
            return toast(M.L('badImage'));
        const id = mapId();
        try {
            const bitmap = await decode(file), box = C.coverBox(bitmap.width, bitmap.height, W().box), blob = new Blob([await file.arrayBuffer()], { type: file.type });
            if (id !== mapId())
                return bitmap.close();
            pictureFor = id;
            setPicture(bitmap, { name: file.name, box });
            await base(true, (s) => s.put({ blob, name: file.name, box }, id)).catch(() => toast(M.L('imageNotKept')));
        }
        catch (e) {
            toast(M.L('badImage'));
        }
    }
    async function placePicture(box) {
        if (!picture)
            return;
        const id = mapId();
        picture.box = box;
        const row = await base(false, (s) => s.get(id)).catch(() => null);
        if (row) {
            await base(true, (s) => s.put({ ...row, box }, id)).catch(() => { });
            await restore(true);
        }
    }
    // ---- 지도 위의 것: 범례 · 말풍선 · 고른 곳 ----
    const chosen = () => (ui().set || []).filter((k) => A()?.has(k));
    let layer = null, legend = null, tip = null, drawnKey = '';
    const swatchMemo = new Map();
    /** 범례의 작은 네모. 지도와 같은 무늬를 쓴다 */
    function swatch(color, pattern) {
        const id = color + pattern;
        if (!pattern)
            return { background: color };
        if (!swatchMemo.has(id)) {
            const c = document.createElement('canvas'), n = C.TILE, x = c.getContext('2d'), t = (swatch.tiles ??= C.tiles())[C.patternId(pattern)], rgb = C.parseColor(color), ink = C.inkOn(rgb);
            c.width = c.height = n;
            const d = x.createImageData(n, n);
            t.forEach((a, i) => { for (let k = 0; k < 3; k++)
                d.data[i * 4 + k] = rgb[k] + ((ink[k] - rgb[k]) * a) / 255; d.data[i * 4 + 3] = 255; });
            x.putImageData(d, 0, 0);
            swatchMemo.set(id, c.toDataURL());
        }
        return { background: `url(${swatchMemo.get(id)}) 0 0 / ${C.TILE / 2}px` };
    }
    const LINE = ['country', 'region', 'state', 'zone', 'province'];
    const lineSwatch = (k) => { const l = C.lineStyles({ dark: false, emphasis: setup().emphasis, show: { ...setup().lines } })[k]; return HemiGameUI.jsx("svg", { width: '26', height: '8', "aria-hidden": 'true' },
        HemiGameUI.jsx("line", { x1: '0', y1: '4', x2: '26', y2: '4', stroke: `rgba(${l.color.slice(0, 3)},${l.color[3] / 255})`, strokeWidth: l.width, strokeDasharray: l.dash[0] ? l.dash.join(' ') : undefined })); };
    function drawLegend() {
        if (!legend)
            return;
        legend.hidden = !shown || !A();
        if (legend.hidden)
            return;
        const b = build(), s = setup(), open = ui().legend !== false;
        HemiGameUI.surface(legend, HemiGameUI.jsx(HemiGameUI.Fragment, null,
            HemiGameUI.jsx("button", { type: 'button', className: 'gr-legend-t', "aria-expanded": open, onClick: () => { ui().legend = !open; drawLegend(); } },
                M.L('legend'),
                " ",
                HemiGameUI.jsx("span", { "aria-hidden": 'true' }, open ? '▾' : '▸')),
            open ? HemiGameUI.jsx("div", { className: 'gr-legend-b' },
                [...b.readers].reverse().map(([l, r]) => (HemiGameUI.jsx("section", { key: l.id },
                    HemiGameUI.jsx("b", null,
                        M.L('l_' + l.id),
                        SOURCES[l.id].metrics().length > 1 ? ' · ' + metricName(l.id, metricOf(l)) : '',
                        r.stamp ? ' · ' + r.stamp : ''),
                    r.why ? HemiGameUI.jsx("p", null, r.why) : r.image && picture ? HemiGameUI.jsx("p", null, picture.name) : null,
                    r.legend.slice(0, 24).map((x) => HemiGameUI.jsx("span", { key: x.id },
                        HemiGameUI.jsx("i", { style: swatch(x.color, s.patterns === 'off' || (r.texture && s.patterns === 'auto' && !quality().texture) ? '' : x.pattern) }),
                        x.label,
                        x.n ? HemiGameUI.jsx("small", null, num(x.n)) : null)),
                    r.legend.length > 24 ? HemiGameUI.jsx("p", null, M.L('more', { n: r.legend.length - 24 })) : null,
                    s.patterns !== 'off' ? r.notes.map(([p, t]) => HemiGameUI.jsx("span", { key: p },
                        p === 'line' ? HemiGameUI.jsx("i", { className: 'gr-river' }) : HemiGameUI.jsx("i", { style: swatch('#c9ced2', p) }),
                        t)) : null,
                    r.missing && !r.why ? HemiGameUI.jsx("span", null,
                        HemiGameUI.jsx("i", { className: 'gr-none' }),
                        r.gap || M.L('noData'),
                        HemiGameUI.jsx("small", null, num(r.missing))) : null))),
                HemiGameUI.jsx("section", null, LINE.filter((k) => s.lines[k] || s.emphasis === k).map((k) => HemiGameUI.jsx("span", { key: k },
                    lineSwatch(k),
                    M.L('b_' + k))))) : null));
    }
    function hint(k, e) {
        if (!tip)
            return;
        const i = k ? W().indexOf(k) : -1;
        tip.hidden = i < 0 || !A()?.has(k);
        if (tip.hidden)
            return;
        const p = A().place(k), b = build();
        HemiGameUI.surface(tip, HemiGameUI.jsx(HemiGameUI.Fragment, null,
            HemiGameUI.jsx("b", null, place(k)),
            HemiGameUI.jsx("span", null, [p.country ? nameOf(p.country) : i18n('sim.worldMap.43'), ...p.units.map((u) => A().label(u, lang()))].join(' › ')),
            [...b.readers].reverse().filter(([, r]) => !r.image && !r.why).map(([l, r]) => HemiGameUI.jsx("span", { key: l.id },
                HemiGameUI.jsx("em", null, metricName(l.id, metricOf(l))),
                " ",
                r.text(i) ?? M.L('noData')))));
        const box = tip.parentElement.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top, w = tip.offsetWidth, h = tip.offsetHeight;
        tip.style.left = Math.max(4, x + 16 + w > box.width ? x - w - 12 : x + 16) + 'px';
        tip.style.top = Math.max(4, Math.min(box.height - h - 4, y + 16)) + 'px';
    }
    /** 고른 곳의 테두리. 안쪽 밝은 선과 바깥 어두운 선을 겹쳐 어떤 색 위에서도 보인다 */
    function outline() {
        if (!layer)
            return;
        const l = shown && A() ? chosen() : [], id = l.join() + A()?.revision;
        if (id === drawnKey)
            return;
        drawnKey = id;
        layer.replaceChildren();
        if (!l.length)
            return;
        const d = l.map((k) => G.rings(A().shape(k)).map((r) => 'M' + r.map((p) => p.join(' ')).join('L') + 'Z').join('')).join('');
        for (const c of ['gr-out', 'gr-in']) {
            const p = document.createElementNS(NS, 'path');
            p.setAttribute('d', d);
            p.setAttribute('class', c);
            p.setAttribute('vector-effect', 'non-scaling-stroke');
            layer.append(p);
        }
    }
    let band = null;
    const again = () => { dirty(); if (shown) {
        W().restyle();
        V.refresh();
        drawLegend();
        outline();
    } M.render(); };
    /** 고른 곳만 바뀌었다 */
    const repick = () => { outline(); if (V.tilted)
        V.refresh(); M.render(); };
    const toggle = (list, on) => { const s = new Set(chosen()); list.forEach((k) => ((on ?? !s.has(k)) ? s.add(k) : s.delete(k))); ui().set = [...s]; };
    const board = {
        quiet: true,
        fill: (k) => { if (!A())
            return ''; const i = W().indexOf(k); return i < 0 ? '' : hexAt(build().mix, i); },
        label(k) { const i = W().indexOf(k); return A()?.has(k) ? build().readers.filter(([, r]) => !r.image && !r.why).map(([l, r]) => metricName(l.id, metricOf(l)) + ' ' + (r.text(i) ?? M.L('noData'))).join(' · ') : ''; },
        mount() {
            if (!W()?.state) {
                if (legend)
                    legend.hidden = true;
                return;
            }
            if (!layer) {
                layer = document.createElementNS(NS, 'g');
                layer.setAttribute('class', 'gr-pick');
                const box = W().svg.parentElement;
                legend = document.createElement('div');
                legend.className = 'gr-legend';
                legend.hidden = true;
                tip = document.createElement('div');
                tip.className = 'gr-tip';
                tip.hidden = true;
                tip.setAttribute('role', 'status');
                box.append(legend, tip);
            }
            W().svg.appendChild(layer);
            drawnKey = '';
            dirty();
            restore();
            if (shown) {
                V.refresh();
                drawLegend();
                outline();
            }
        },
        show(v) {
            shown = v;
            if (v) {
                dirty();
                W().restyle();
            }
            V.present(v ? scene : null);
            drawLegend();
            outline();
            if (!v && tip)
                tip.hidden = true;
        },
        view() { if (tip)
            tip.hidden = true; },
        hover: hint,
        pick(target, ev) {
            const k = target?.closest?.('[data-wm-key]')?.dataset.wmKey;
            if (!k || !A()?.has(k))
                return;
            if (ev?.shiftKey || ev?.ctrlKey || ev?.metaKey)
                toggle([k]);
            else
                ui().set = [k];
            ui().at = k;
            repick();
        },
        order() { },
        /** Shift를 누르고 끌면 네모 안의 프로빈스를 모두 고른다 */
        grab(e) {
            if (!e.shiftKey)
                return false;
            e.preventDefault();
            const box = W().svg.parentElement.getBoundingClientRect(), from = [e.clientX, e.clientY], target = e.target;
            band ??= Object.assign(document.createElement('div'), { className: 'gr-band' });
            const move = (x) => { const [a, b, c, d] = [Math.min(from[0], x.clientX), Math.min(from[1], x.clientY), Math.abs(from[0] - x.clientX), Math.abs(from[1] - x.clientY)]; if (!band.isConnected && c + d > 5)
                W().svg.parentElement.append(band); Object.assign(band.style, { left: a - box.left + 'px', top: b - box.top + 'px', width: c + 'px', height: d + 'px' }); };
            const end = (x) => {
                window.removeEventListener('pointermove', move);
                window.removeEventListener('pointerup', end);
                window.removeEventListener('pointercancel', end);
                band.remove();
                if (x.type !== 'pointerup')
                    return;
                if (Math.hypot(x.clientX - from[0], x.clientY - from[1]) < 6) {
                    const i = V.drawing ? V.pick(from[0], from[1]) : -1, k = i >= 0 ? keys()[i] : target.closest?.('[data-wm-key]')?.dataset.wmKey;
                    if (k) {
                        toggle([k]);
                        ui().at = k;
                        repick();
                    }
                    return;
                }
                const at = (px, py) => { if (V.tilted)
                    return V.view.toMap(px - box.left, py - box.top); const p = new DOMPoint(px, py).matrixTransform(W().svg.getScreenCTM().inverse()); return [p.x, p.y]; };
                const c = [[from[0], from[1]], [x.clientX, x.clientY], [from[0], x.clientY], [x.clientX, from[1]]].map((p) => at(...p)), x1 = Math.min(...c.map((p) => p[0])), x2 = Math.max(...c.map((p) => p[0])), y1 = Math.min(...c.map((p) => p[1])), y2 = Math.max(...c.map((p) => p[1]));
                toggle(keys().filter((k, i) => { const b = boxOf(k, i); if (!b)
                    return false; const mx = (b[0] + b[2]) / 2, my = (b[1] + b[3]) / 2; return mx >= x1 && mx <= x2 && my >= y1 && my <= y2; }), true);
                repick();
            };
            window.addEventListener('pointermove', move);
            window.addEventListener('pointerup', end);
            window.addEventListener('pointercancel', end);
            return true;
        },
    };
    const boxOf = (k, i = W().indexOf(k)) => V.view?.boxOf(i) || A().topology.site(k)?.geo.box;
    /** 구역들이 화면에 꽉 차게 */
    function frame(list) {
        const b = [Infinity, Infinity, -Infinity, -Infinity], all = W().box;
        for (const k of list) {
            const x = boxOf(k);
            if (x) {
                b[0] = Math.min(b[0], x[0]);
                b[1] = Math.min(b[1], x[1]);
                b[2] = Math.max(b[2], x[2]);
                b[3] = Math.max(b[3], x[3]);
            }
        }
        if (!(b[2] >= b[0]))
            return;
        W().show();
        // 지도는 가로세로 가운데 맞춤이라 실제로 보이는 폭은 화면 비율을 따른다
        const e = W().svg, k = Math.min(e.clientWidth / all[2], e.clientHeight / all[3]) || 1, w = e.clientWidth / k || all[2], h = e.clientHeight / k || all[3];
        W().center((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, Math.max(0.25, Math.min(32, Math.min(w / Math.max(1e-9, b[2] - b[0]), h / Math.max(1e-9, b[3] - b[1])) * 0.8)));
    }
    // ---- 화면 ----
    const keep = () => { V.store(); again(); };
    const tune = (f) => { V.prefs.setup = f(setup()) || setup(); keep(); return false; };
    const layerAt = (id) => setup().layers.find((l) => l.id === id);
    const check = (path, v, text, off) => HemiGameUI.jsx("label", { className: 'nw-check' },
        HemiGameUI.jsx("input", { type: 'checkbox', "data-set": path, defaultChecked: !!v, disabled: !!off }),
        " ",
        text);
    const ready = () => (!W()?.state || !A() ? H.empty(M.L('noMap'), H.btn('openMap', i18n('pv.geography.openMapTab'), 'nw-primary')) : null);
    const metricPick = (l) => { const list = SOURCES[l.id].metrics(); return list.length > 1 ? H.sel('u/metric/' + l.id, metricOf(l), list.map((m) => [m, metricName(l.id, m)]), M.L('metric')) : null; };
    function extras(l) {
        const m = metricOf(l), s = span();
        return HemiGameUI.jsx(HemiGameUI.Fragment, null,
            l.id === 'diplomacy' && world() ? H.sel('u/nation', nation(), Object.keys(world().countries).map((id) => [id, nameOf(id)]), M.L('from')) : null,
            l.id === 'history' && m === 'past' ? (s ? HemiGameUI.jsx("label", { className: 'pvk-f pvk-wide' },
                HemiGameUI.jsx("span", null,
                    M.L('when'),
                    ": ",
                    HemiGameUI.jsx("b", null, dated(when()))),
                HemiGameUI.jsx("input", { type: 'range', min: s[0], max: s[1], defaultValue: when(), "data-set": 'u/day', "aria-label": M.L('when') })) : H.dim(M.L('noHistory'))) : null,
            l.id === 'imagery' ? HemiGameUI.jsx("div", { className: 'pvk-full' }, imageForm()) : null);
    }
    function imageForm() {
        const b = picture?.box;
        return HemiGameUI.jsx(HemiGameUI.Fragment, null,
            H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                HemiGameUI.jsx("label", { className: 'nw-btn gr-file' },
                    M.L(picture ? 'imageChange' : 'imageOpen'),
                    HemiGameUI.jsx("input", { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/bmp', onChange: (e) => { openPicture(e.target.files[0]); e.target.value = ''; } })),
                picture ? H.btn('dropImage', M.L('imageDrop')) : null,
                picture ? HemiGameUI.jsx("span", { className: 'nw-dim gr-wrap' }, picture.name) : null)),
            b ? H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null, [['x', 0], ['y', 1], ['w', 2], ['h', 3]].map(([k, i]) => HemiGameUI.jsx("span", { key: k }, H.num('u/box/' + i, Math.round(b[i] * 100) / 100, i < 2 ? -1e6 : 1e-3, 1e6, 'any', M.L('box_' + k)))))) : null,
            H.dim(M.L('imageHint')));
    }
    const views = {
        modes() {
            const s = setup(), l = layerAt(s.mode), on = build().readers.find(([x]) => x.id === s.mode), r = on?.[1];
            return HemiGameUI.jsx(HemiGameUI.Fragment, null,
                HemiGameUI.jsx("div", { className: 'gr-modes', role: 'group', "aria-label": M.L('v_modes') }, C.MODES.map((m) => HemiGameUI.jsx("button", { type: 'button', key: m, className: 'nw-btn ' + (s.mode === m ? 'nw-primary' : ''), "aria-pressed": s.mode === m, "data-a": 'mode', "data-v": m }, M.L('l_' + m)))),
                HemiGameUI.jsx("div", { className: 'pvk-sec' },
                    H.dim(M.L('d_' + s.mode)),
                    H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        metricPick(l),
                        extras(l)))),
                r?.why ? H.dim(r.why) : r && !r.image ? H.dim(r.missing ? M.L('coverage', { n: num(keys().length - r.missing), all: num(keys().length) }) : M.L('coverAll', { n: num(keys().length) })) : null,
                H.sec(M.L('labels'), H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null, ['country', 'city', 'region', 'province'].map((k) => HemiGameUI.jsx("span", { key: k }, check('u/label/' + k, s.labels[k], M.L('n_' + k)))))), M.L('labelsHint')),
                H.sec(M.L('borders'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null, LINE.map((k) => HemiGameUI.jsx("span", { key: k, className: 'gr-line' }, check('u/line/' + k, s.lines[k], M.L('b_' + k)))))),
                    H.grid(H.sel('u/emphasis', s.emphasis, [['', M.L('none')], ...LINE.map((k) => [k, M.L('b_' + k)])], M.L('emphasis')))), M.L('bordersHint')));
        },
        layers() {
            const s = setup(), b = build(), top = [...s.layers].reverse(), on = top.filter((l) => l.on);
            return HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.dim(M.L('layersHint')),
                on.map((l, n) => {
                    const r = b.readers.find(([x]) => x.id === l.id)[1];
                    return HemiGameUI.jsx("div", { key: l.id, className: 'pp-card pvk-card gr-layer', "data-layer": l.id },
                        HemiGameUI.jsx("div", { className: 'nw-row' },
                            HemiGameUI.jsx("b", null, M.L('l_' + l.id)),
                            HemiGameUI.jsx("span", { className: 'nw-row gr-end' },
                                H.btn('up', M.L('up'), '', l.id, n === 0),
                                H.btn('down', M.L('down'), '', l.id, n === on.length - 1),
                                H.btn('hide', M.L('hide'), '', l.id, on.length === 1))),
                        r.why ? H.dim(r.why) : null,
                        H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                            metricPick(l),
                            extras(l),
                            r.ramp || (l.id === 'elevation' && !r.why) ? H.sel('u/ramp/' + l.id, l.ramp, [...Object.keys(C.RAMPS).filter((k) => l.id !== 'elevation' || k === 'sea').map((k) => [k, l.id === 'elevation' ? M.L('r_atlas') : M.L('r_' + k)]), ['custom', M.L('r_custom')]], M.L('ramp')) : null)),
                        l.ramp === 'custom' && (r.ramp || l.id === 'elevation') ? H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null, ['low', 'high'].map((k) => HemiGameUI.jsx("label", { key: k, className: 'gr-color' },
                            HemiGameUI.jsx("input", { type: 'color', defaultValue: l[k], "data-set": `u/${k}/${l.id}`, "aria-label": M.L('c_' + k) }),
                            " ",
                            M.L('c_' + k))))) : null,
                        H.slide('u/op/' + l.id, M.L('opacity'), Math.round(l.opacity * 100), '', 5, 100, '%'),
                        r.legend.some((x) => !x.fixed) ? HemiGameUI.jsx("details", { "data-k": 'c' + l.id },
                            HemiGameUI.jsx("summary", null, M.L('colors')),
                            H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                                r.legend.filter((x) => !x.fixed).map((x) => HemiGameUI.jsx("label", { key: x.id, className: 'gr-color' },
                                    HemiGameUI.jsx("input", { type: 'color', defaultValue: x.color, "data-set": `u/cat/${l.id}/${encodeURIComponent(x.id)}`, "aria-label": x.label }),
                                    " ",
                                    x.label)),
                                Object.keys(l.colors).length ? H.btn('recolor', M.L('recolor'), '', l.id) : null))) : null);
                }),
                H.sec(M.L('add'), HemiGameUI.jsx("div", { className: 'gr-modes' }, top.filter((l) => !l.on).map((l) => HemiGameUI.jsx("span", { key: l.id }, H.btn('showLayer', M.L('l_' + l.id), '', l.id))))),
                H.sec(M.L('savedT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.grid(H.txt('u/name', ui().name || '', M.L('saveName'), M.L('savePh'), { maxLength: 60 })),
                    H.row(H.btn('save', M.L('save'), 'nw-primary', null, !(ui().name || '').trim())),
                    V.prefs.saved.length ? V.prefs.saved.map((x, i) => HemiGameUI.jsx("div", { key: i, className: 'nw-row' },
                        HemiGameUI.jsx("span", { className: 'gr-wrap' }, x.name),
                        H.btn('load', M.L('load'), '', i),
                        H.btn('drop', M.L('drop'), '', i))) : H.dim(M.L('savedNone'))), M.L('savedHint')));
        },
        graphics() {
            const s = setup(), q = quality(), d = V.device, gl = V.engine === 'webgl', high = V.elevation() || V.grid(), why = (ok) => (ok ? '' : ' (' + M.L('needQuality') + ')');
            const engine = V.engine === 'webgl' ? 'WebGL2' : V.engine === 'canvas' ? 'Canvas 2D' : 'SVG';
            return HemiGameUI.jsx(HemiGameUI.Fragment, null,
                HemiGameUI.jsx("div", { className: 'gr-modes gr-three', role: 'group', "aria-label": M.L('quality') }, C.QUALITIES.map((k) => HemiGameUI.jsx("button", { type: 'button', key: k, className: 'nw-btn ' + (V.prefs.quality === k ? 'nw-primary' : ''), "aria-pressed": V.prefs.quality === k, "data-a": 'quality', "data-v": k }, M.L('q_' + k)))),
                H.dim(M.L('qd_' + V.prefs.quality)),
                H.dim(M.L('sameSim')),
                H.sec(M.L('groundT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    high ? null : H.dim(M.L('noHeight')),
                    H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        check('u/fx/relief', s.relief, M.L('relief') + why(q.relief), !q.relief || !high),
                        check('u/fx/contour', s.contour, M.L('contour') + why(q.contour), !q.contour || !high),
                        check('u/fx/season', s.season, M.L('season') + why(q.season), !q.season))),
                    H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        check('u/fx/tilt', s.tilt, M.L('tilt') + (q.tilt && !gl ? ' (' + M.L('needGl') + ')' : why(q.tilt)), !q.tilt || !gl || !high),
                        check('u/fx/shadows', s.shadows, M.L('shadows') + (q.shadows && !gl ? ' (' + M.L('needGl') + ')' : why(q.shadows)), !q.shadows || !gl || !high))),
                    H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        H.sel('u/interval', s.interval, [[0, M.L('auto')], ...[50, 100, 200, 500, 1000].map((v) => [v, v + ' m'])], M.L('interval')),
                        H.sel('u/south', s.south ? '1' : '', [['', M.L('north')], ['1', M.L('south')]], M.L('hemisphere')))),
                    H.slide('u/sun', M.L('sun'), s.sun, '', 0, 359, '°'),
                    H.slide('u/rise', M.L('exaggerate'), Math.round(s.exaggerate * 100), '', 20, 400, '%')), M.L('groundHint')),
                H.sec(M.L('patternsT'), H.grid(H.sel('u/patterns', s.patterns, ['auto', 'all', 'off'].map((k) => [k, M.L('p_' + k)]), M.L('patternsT'))), M.L('patternsHint')),
                H.sec(M.L('everywhereT'), H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    check('u/every/relief', V.prefs.everywhere.relief, M.L('relief') + why(q.relief), !q.relief),
                    check('u/every/labels', V.prefs.everywhere.labels, M.L('labels')))), M.L('everywhereHint')),
                H.sec(M.L('engineT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.grid(H.sel('u/engine', V.prefs.engine, [['auto', M.L('e_auto')], ['webgl', 'WebGL2'], ['canvas', 'Canvas 2D'], ['svg', 'SVG']], M.L('engine'))),
                    H.dim(M.L('engineNow', { name: engine })),
                    d.why || (V.prefs.engine === 'webgl' && !gl) ? H.dim(M.L(d.why === 'lost' ? 'whyLost' : 'whyNone')) : V.prefs.engine === 'auto' && !gl && V.engine !== 'svg' ? H.dim(M.L(d.software ? 'whySoft' : 'whyNone')) : null,
                    V.engine === 'svg' ? H.dim(M.L('svgHint')) : null)));
        },
        find() {
            const q = (ui().q || '').trim().toLowerCase(), a = A(), set = chosen(), has = new Set(a.groups('owner')), hit = (t) => String(t || '').toLowerCase().includes(q);
            const nations = q ? rows().filter((r) => has.has(String(r.id)) && hit(nameOf(String(r.id)))).slice(0, 12) : [], units = q ? a.units().filter((u) => Object.values(u.names || {}).some(hit) || hit(a.label(u, lang()))).slice(0, 12) : [], places = q ? a.search(q, LIST) : [];
            const list = (title, l) => (l.length ? H.sec(title, HemiGameUI.jsx("div", { className: 'gr-list' }, l)) : null), stats = set.length > 1 ? G.stats(a, set) : null;
            return HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.grid(H.txt('u/q', ui().q || '', M.L('search'), M.L('searchPh'))),
                q && !nations.length && !units.length && !places.length ? H.dim(M.L('notFound')) : null,
                list(M.L('b_country'), nations.map((r) => HemiGameUI.jsx("button", { type: 'button', key: r.id, className: 'fx-link', "data-a": 'goNation', "data-v": r.id }, nameOf(String(r.id))))),
                list(M.L('unitsT'), units.map((u) => HemiGameUI.jsx("button", { type: 'button', key: u.id, className: 'fx-link', "data-a": 'goUnit', "data-v": u.id }, a.label(u, lang())))),
                list(M.L('b_province'), places.map((k) => HemiGameUI.jsx("button", { type: 'button', key: k, className: 'fx-link', "data-a": 'goPlace', "data-v": k }, place(k)))),
                H.sec(M.L('picked', { n: num(set.length) }), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    set.length ? HemiGameUI.jsx("div", { className: 'gr-list' },
                        set.slice(0, LIST).map((k) => HemiGameUI.jsx("button", { type: 'button', key: k, className: 'fx-link', "data-a": 'goPlace', "data-v": k }, place(k))),
                        set.length > LIST ? H.dim(M.L('more', { n: num(set.length - LIST) })) : null) : null,
                    stats ? H.stat([[i18n('pv.geography.population'), stats.population ? num(stats.population.value) : M.L('noData')], [i18n('pv.geography.area'), stats.area ? num(stats.area.value) + ' km²' : M.L('noData')], [i18n('pv.geography.output'), stats.output ? money(stats.output.value) : M.L('noData')]]) : null,
                    H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        H.btn('frame', M.L('frame'), 'nw-primary', null, !set.length),
                        H.btn('clear', M.L('clear'), '', null, !set.length),
                        H.btn('toGeo', M.L('toGeo'), '', null, !set.length)))), M.L('pickHint')));
        },
    };
    const on = {
        openMap: () => { switchSubTab('world', 'worldmap'); return false; },
        mode: (m) => tune((s) => C.enter(s, m)),
        up: (id) => tune((s) => C.moveLayer(s, id, 1)),
        down: (id) => tune((s) => C.moveLayer(s, id, -1)),
        hide: (id) => tune(() => { if (setup().layers.filter((l) => l.on).length > 1)
            layerAt(id).on = false; }),
        // 새로 켠 레이어는 맨 위에, 아래가 비치게 둔다
        showLayer: (id) => tune((s) => { const l = layerAt(id); return { ...s, layers: [...s.layers.filter((x) => x !== l), { ...l, on: true, opacity: 0.6 }] }; }),
        recolor: (id) => tune(() => { layerAt(id).colors = {}; }),
        save() { const name = (ui().name || '').trim().slice(0, 60); if (!name)
            return false; V.prefs.saved = [...V.prefs.saved.filter((x) => x.name !== name), { name, setup: C.readSetup(JSON.parse(JSON.stringify(setup()))) }].slice(-40); ui().name = ''; keep(); return false; },
        load: (i) => tune(() => C.readSetup(JSON.parse(JSON.stringify(V.prefs.saved[+i].setup)))),
        drop(i) { V.prefs.saved.splice(+i, 1); keep(); return false; },
        quality(k) { V.prefs.quality = k; keep(); return false; },
        dropImage() { const id = mapId(); setPicture(null); base(true, (s) => s.delete(id)).catch(() => { }); return false; },
        goNation(id) { const l = A().members('owner', id); ui().set = [...l]; repick(); frame(l); return false; },
        goUnit(id) { const l = A().keys().filter((k) => A().lineage(A().facet('admin', k)).some((u) => u.id === id)); ui().set = l; repick(); frame(l); return false; },
        goPlace(k) { ui().set = chosen().includes(k) ? chosen() : [k]; ui().at = k; repick(); frame([k]); return false; },
        frame() { frame(chosen()); return false; },
        clear() { ui().set = []; repick(); return false; },
        toGeo() { const g = P.mods.geography, l = chosen(); if (!g)
            return false; Object.assign(g.ui, { at: l.includes(ui().at) ? ui().at : l[0], set: l.length > 1 ? l : [] }); g.go('province'); return false; },
    };
    function changed(path, v) {
        const [, kind, a, b] = path.split('/'), s = setup();
        if (kind === 'q' || kind === 'name')
            return;
        if (kind === 'engine')
            return V.setEngine(v);
        if (kind === 'every')
            V.prefs.everywhere[a] = v;
        else if (kind === 'metric')
            layerAt(a).metric = v;
        else if (kind === 'ramp')
            layerAt(a).ramp = v;
        else if (kind === 'low' || kind === 'high')
            layerAt(a)[kind] = v;
        else if (kind === 'op')
            layerAt(a).opacity = v / 100;
        else if (kind === 'cat')
            layerAt(a).colors[decodeURIComponent(b)] = v;
        else if (kind === 'label')
            s.labels[a] = v;
        else if (kind === 'line')
            s.lines[a] = v;
        else if (kind === 'fx')
            s[a] = v;
        else if (kind === 'emphasis' || kind === 'patterns')
            s[kind] = v;
        else if (kind === 'interval')
            s.interval = +v;
        else if (kind === 'south')
            s.south = !!v;
        else if (kind === 'sun')
            s.sun = +v;
        else if (kind === 'rise')
            s.exaggerate = v / 100;
        else if (kind === 'box' && picture) {
            const box = [...picture.box];
            box[+a] = v;
            placePicture(box);
            return;
        }
        V.store();
        dirty();
        if (shown) {
            W().restyle();
            V.refresh();
            drawLegend();
        }
    }
    const M = P.module({
        key: 'cartography', main: 'world', sub: 'cartography', after: 'subTabGeography', fresh: () => ({ version: 1 }), views: VIEWS,
        view: Object.fromEntries(VIEWS.map((v) => [v, () => ready() || views[v]()])),
        on, changed,
        day: () => { if (shown)
            later(); },
        ui: { set: [], at: '', q: '', name: '', metric: {}, ramp: {}, low: {}, high: {}, op: {}, cat: Object.fromEntries(C.MODES.map((m) => [m, {}])), label: {}, line: {}, fx: {}, every: {}, box: {} },
        loaded() { Object.assign(M.ui, { set: [], at: '', day: undefined, nation: '' }); drawnKey = ''; dirty(); },
    });
    let waiting = 0;
    const later = () => { if (!waiting)
        waiting = requestAnimationFrame(() => { waiting = 0; again(); }); };
    for (const e of ['hemi-resources-changed', 'hemi-geography-changed', 'hemi-world-map-changed', 'hemi-map-view', 'thememodechange'])
        window.addEventListener(e, () => { dirty(); if (shown)
            later(); });
    // 그리기 방식이 바뀌면 새 그림판에 배경 그림을 다시 올린다
    window.addEventListener('hemi-map-view', () => { if (picture && V.view && V.view !== pictureView)
        restore(true); });
    const attach = () => W()?.attach?.(board, 'cartography');
    if (W())
        attach();
    else
        window.addEventListener('load', attach, { once: true });
})();
