// Generated from frontend/screens/features/geography.jsx by npm run build.
// ===== 지리 — 세계 › 지리 =====
// 공간 엔진(frontend/src/core/geography)의 화면. 계산은 엔진이, 원본과 잇는 일은 js/geography-bridge.js가 맡고 여기서는 보여 주고 명령만 보낸다.
//   자료는 이 모듈의 세이브 칸이 아니라 지도(worldMap.extra.geography)에 들어간다. 화면에서 고른 것은 저장하지 않는다.
/* global i18n, showCustomConfirm */
(function () {
    'use strict';
    const P = window.HemiKit, B = window.HemiGeography;
    if (!P || !B || !HemiElection.geography)
        return;
    const { H, r1, same, fmt, toast } = P;
    const G = HemiElection.geography, NS = 'http://www.w3.org/2000/svg';
    const VIEWS = ['overview', 'resources', 'province', 'admin', 'layers', 'network', 'history'];
    const BLANK = '#35404b', LIST = 60;
    const depth = () => HemiPlay.depth('administration'), brief = () => depth() === 'auto', full = () => depth() === 'full';
    const shownViews = () => VIEWS.filter((v) => !brief() || ['overview', 'resources', 'province', 'history'].includes(v));
    const A = () => B.atlas, N = () => B.network;
    const locked = () => P.lockWhy('worldMap');
    const ui = () => M.ui;
    // ---- 읽기 도움 ----
    const rows = () => window.HemiHistory?.ranking?.rows || [];
    const nameOf = (id) => {
        if (!id)
            return i18n('sim.worldMap.43');
        const r = rows().find((x) => same(x.id, id));
        if (r?.self)
            return document.getElementById('nationNameInput')?.value.trim() || i18n('sim.history.173');
        return r?.name || L('goneNation');
    };
    const lang = () => (window.HemiLang?.lang === 'en' ? 'en' : 'ko');
    const place = (k) => A().name(k, lang());
    const titled = (x) => A().label(x, lang());
    const colorOf = (id) => window.HemiWorldMap.colorOf(id);
    const nations = () => {
        const has = new Set(A().groups('owner'));
        return rows().map((r) => String(r.id)).filter((id) => has.has(id));
    };
    const nation = () => {
        const l = nations();
        if (!l.includes(ui().nation))
            ui().nation = l.find((id) => rows().find((r) => same(r.id, id))?.self) || l[0] || '';
        return ui().nation;
    };
    const levelName = (id) => {
        const l = A().doc.levels.find((x) => x.id === id);
        return l?.names?.[lang()] || Object.values(l?.names || {})[0] || (['region', 'state'].includes(id) ? i18n('sim.geo.' + id) : id);
    };
    const chosen = () => (ui().set || []).filter((k) => A().has(k));
    const at = () => {
        const k = A().resolve(ui().at || '') || '';
        if (k !== ui().at)
            ui().at = k;
        return k;
    };
    const picks = () => { const l = chosen(); return l.length ? l : at() ? [at()] : []; };
    const none = () => HemiGameUI.jsx("span", { className: 'nw-dim' }, L('noData'));
    const num = (v, unit = '', digits = 0) => (v == null ? none() : Number(v).toLocaleString(undefined, { maximumFractionDigits: digits }) + unit);
    const known = (v, unit, digits) => (v ? HemiGameUI.jsx(HemiGameUI.Fragment, null,
        num(v.value, unit, digits),
        v.origin === 'derived' ? HemiGameUI.jsx("small", null,
            " ",
            L('derived')) : null) : none());
    const money = (v) => { try {
        return window.HemiEconomy.amount(v);
    }
    catch (e) {
        return num(v);
    } };
    const gap = (s) => (s && (s.missing || s.partial) ? L('missing', { n: s.missing + (s.partial ? '+' : '') }) : '');
    const dated = (day) => { if (day == null)
        return L('noDate'); const p = HemiCalendar.parts(day); return P.dateText(HemiCalendar.keyOf(p)); };
    const word = (kind, id) => (id ? (window.HemiLang?.has?.('pv.geography.' + kind + '_' + id) ? L(kind + '_' + id) : id) : '');
    const ground = (id) => (id ? i18n('sim.geo.' + id) : '');
    const hue = (s) => { let h = 0; for (const c of s)
        h = (Math.imul(h, 31) + c.codePointAt(0)) | 0; return 'hsl(' + ((Math.imul(h, 137) >>> 0) % 360) + ',48%,46%)'; };
    const unitColor = (u) => u.color || hue(u.id);
    const zoneColor = (z) => z.color || hue(z.id);
    /** 나라 · 지형 · 정당 · 다른 구획의 색과 겹치지 않는 새 색 */
    const freshColor = () => G.pickColor([
        ...rows().map((r) => colorOf(String(r.id))), ...Object.values(HemiWorldMapData.terrainColors), ...P.realParties().map((p) => p.color),
        ...A().units().map((u) => u.color), ...A().layers().flatMap((l) => Object.values(l.zones).map((z) => z.color)),
    ].filter(Boolean));
    function run(commands, meta) {
        const why = locked();
        if (why) {
            toast('🔒 ' + why);
            return null;
        }
        const r = B.edit(commands, meta);
        if (!r.ok)
            toast(L('err_' + r.code.replace(/-/g, '_'), { at: A()?.has(r.at) ? place(r.at) : r.at }));
        return r.ok ? r : null;
    }
    // ---- 지도 ----
    const MODES = ['owner', 'controller', 'terrain', 'id', 'density', 'infra', 'access', 'days'];
    const mode = () => {
        const m = ui().mode || 'owner';
        if (MODES.includes(m))
            return m;
        const [k, id] = m.split(':');
        return (k === 'level' ? A().doc.levels.some((l) => l.id === id) : A().layer(id)) ? m : (ui().mode = 'owner');
    };
    const modes = () => [
        ...MODES.filter((m) => full() || !['id', 'access', 'days'].includes(m)).map((m) => [m, L('m_' + m)]),
        ...A().doc.levels.map((l) => ['level:' + l.id, L('byLevel', { name: levelName(l.id) })]),
        ...A().layers().map((l) => ['layer:' + l.id, L('byLayer', { name: titled(l) })]),
    ];
    let scale = null;
    /** 값으로 칠하는 지도의 한도. 모르는 곳은 칠하지 않는다 */
    function range() {
        const m = mode(), a = A(), id = m + '|' + a.revision + '|' + ui().at;
        if (scale?.id === id)
            return scale;
        const v = new Map();
        const from = m === 'days' ? at() : '';
        const reach = from ? N().reach([from]) : null;
        for (const k of a.keys()) {
            const x = m === 'density' ? a.density(k) ?? (a.value(k, 'population') && !a.area(k) ? a.value(k, 'population').value / a.topology.site(k).geo.area : null)
                : m === 'infra' ? a.value(k, 'infra')?.value : m === 'access' ? N().access(k)?.value : reach?.get(k);
            if (x != null)
                v.set(k, x);
        }
        const l = [...v.values()].sort((x, y) => x - y), pick = (t) => l[Math.min(l.length - 1, Math.floor(l.length * t))] ?? 0;
        return (scale = { id, v, cuts: [1, 2, 3, 4, 5].map((i) => pick(i / 6)), top: l[l.length - 1] ?? 0, low: l[0] ?? 0 });
    }
    const shade = (v) => P.ramp((range().cuts.filter((c) => v >= c).length + 0.5) / 6);
    const then = () => (ui().view === 'history' && ui().entry && past() ? past() : null);
    let view = null;
    /** 역사 화면에서 고른 기록 직전의 지도 */
    function past() {
        const a = A(), l = a.history(), i = l.findIndex((e) => e.id === ui().entry);
        if (i < 0 || l[i].day == null)
            return null;
        const id = ui().entry + '|' + a.revision + '|' + !!ui().after;
        if (view?.id !== id)
            view = { id, v: a.at(l[i].day - (ui().after ? 0 : 1)) };
        return view.v;
    }
    const facetOf = (m) => (m === 'owner' ? 'owner' : m === 'controller' ? 'controller' : m.startsWith('level:') ? 'admin' : m.startsWith('layer:') ? 'zone/' + m.slice(6) : '');
    const unitAt = (id, level) => A().lineage(id).find((u) => u.level === level);
    function fill(k) {
        const a = A();
        if (!a?.has(k))
            return BLANK;
        const m = mode(), f = facetOf(m), t = then();
        if (f) {
            const v = f === 'controller' ? (t ? t.controller(k) : a.controller(k)) : t ? t.facet(f, k) : a.facet(f, k);
            if (f === 'owner' || f === 'controller')
                return v ? colorOf(v) : BLANK;
            if (f === 'admin') {
                const u = unitAt(v, m.slice(6));
                return u ? unitColor(u) : BLANK;
            }
            const z = v && a.layer(m.slice(6)).zones[v[0] === '[' ? JSON.parse(v)[0][0] : v];
            return z ? zoneColor(z) : BLANK;
        }
        if (m === 'id')
            return a.idColor(k);
        if (m === 'terrain') {
            const r = a.record(k);
            return r.terrainColor || HemiWorldMapData.terrainColors[r.terrain] || BLANK;
        }
        const v = range().v.get(k);
        return v == null ? BLANK : shade(v);
    }
    function label(k) {
        const a = A();
        if (!a?.has(k))
            return '';
        const m = mode(), t = then();
        if (m === 'controller') {
            const o = t ? t.facet('owner', k) : a.owner(k), c = t ? t.controller(k) : a.controller(k);
            return o === c ? nameOf(o) : L('heldBy', { owner: nameOf(o), who: nameOf(c) });
        }
        if (m === 'owner')
            return nameOf(t ? t.facet('owner', k) : a.owner(k));
        if (m.startsWith('level:')) {
            const u = unitAt(t ? t.facet('admin', k) : a.facet('admin', k), m.slice(6));
            return u ? titled(u) : L('noUnit');
        }
        if (m.startsWith('layer:')) {
            const l = a.layer(m.slice(6));
            return a.zones(k, l.id).map(([z, w]) => titled(l.zones[z]) + (w < 1 ? ' ' + Math.round(w * 100) + '%' : '')).join(', ') || L('noZone');
        }
        if (m === 'id')
            return a.idColor(k);
        if (m === 'terrain')
            return ground(a.record(k).terrain) || L('noData');
        const v = range().v.get(k);
        return v == null ? L('noData') : num(v, m === 'days' ? L('dayUnit') : '', 1);
    }
    let layer = null, shown = false, queued = 0, drawn = '';
    const board = {
        fill, label,
        mount() {
            if (!window.HemiWorldMap.state)
                return;
            if (!layer) {
                layer = document.createElementNS(NS, 'g');
                layer.setAttribute('class', 'gg-layer');
            }
            window.HemiWorldMap.svg.appendChild(layer);
            paint();
        },
        show(v) { shown = v; paint(); },
        view: () => paint(true),
        pick(target, ev) {
            const k = target.closest?.('[data-wm-key]')?.dataset.wmKey;
            if (!k || !A()?.has(k))
                return;
            if (ev?.shiftKey) {
                const s = new Set(chosen().length ? chosen() : at() ? [at()] : []);
                if (s.has(k))
                    s.delete(k);
                else
                    s.add(k);
                ui().set = [...s];
            }
            else
                ui().set = [];
            ui().at = k;
            if (ui().view === 'overview')
                ui().view = 'province';
            M.render();
            paint();
        },
        order(target) {
            const k = target.closest?.('[data-wm-key]')?.dataset.wmKey;
            if (!k || !at() || brief())
                return;
            ui().to = k;
            ui().view = 'network';
            M.render();
            paint();
        },
    };
    function paint(only) {
        if (queued) {
            if (!only)
                queued = 2;
            return;
        }
        queued = only ? 1 : 2;
        requestAnimationFrame(() => {
            const all = queued === 2;
            queued = 0;
            if (!layer)
                return;
            if (!shown || !A()) {
                HemiGameUI.clearView(layer);
                drawn = '';
                return;
            }
            if (all)
                window.HemiWorldMap.restyle();
            const px = window.HemiWorldMap.pixel, key = px.toPrecision(3);
            if (!all && key === drawn)
                return;
            drawn = key;
            HemiGameUI.surface(layer, overlay(px));
            outline();
        });
    }
    const spot = (k) => A().topology.site(k);
    const path = () => (ui().view === 'network' && at() && A().has(ui().to || '') && ui().to !== at() ? N().route(at(), ui().to, { mode: ui().travel || 'any' }) : null);
    function overlay(px) {
        const a = A(), size = Math.min(px, a.topology.step / 30), r = path(), links = ui().view === 'network' ? a.links() : [], seats = Object.values(a.doc.capitals);
        return (HemiGameUI.jsx("g", null,
            links.map((l) => { const p = spot(l.a), q = spot(l.b); return HemiGameUI.jsx("line", { key: l.id, className: 'gg-link ' + l.kind + (l.open ? '' : ' shut'), x1: p.x, y1: p.y, x2: q.x, y2: q.y, strokeWidth: 3 * size, strokeDasharray: ['sea', 'ferry', 'strait'].includes(l.kind) || !l.open ? `${6 * size} ${4 * size}` : undefined }); }),
            r ? HemiGameUI.jsx("polyline", { className: 'gg-route', points: r.steps.map((s) => spot(s.key).x + ',' + spot(s.key).y).join(' '), strokeWidth: 4 * size }) : null,
            seats.map((k) => { const p = spot(k); return p ? HemiGameUI.jsx("path", { key: k, className: 'gg-seat', strokeWidth: size, d: `M${p.x} ${p.y - 6 * size}l${1.8 * size} ${4 * size}h${4.2 * size}l${-3.4 * size} ${2.8 * size}l${1.3 * size} ${4.2 * size}l${-3.9 * size} ${-2.6 * size}l${-3.9 * size} ${2.6 * size}l${1.3 * size} ${-4.2 * size}l${-3.4 * size} ${-2.8 * size}h${4.2 * size}z` }) : null; }),
            HemiGameUI.jsx("g", { className: 'gg-pick' })));
    }
    // 고른 곳의 테두리 — 구역 모양을 그대로 덮는다
    function outline() {
        const host = layer.querySelector('.gg-pick'), list = [...new Set([...chosen(), at(), ui().view === 'network' ? ui().to : ''])].filter(Boolean).slice(0, 400);
        if (!host || !list.length)
            return;
        list.forEach((k) => {
            const n = window.HemiWorldMap.node(k);
            if (!n)
                return;
            const c = document.createElementNS(NS, n.tagName);
            for (const t of n.attributes)
                if (!/^(data-|tabindex|role|class|fill$)/.test(t.name))
                    c.setAttribute(t.name, t.value);
            if (k === at())
                c.setAttribute('class', 'main');
            host.appendChild(c);
        });
    }
    function focus(k) {
        const p = spot(k);
        if (!p)
            return;
        ui().at = k;
        window.HemiWorldMap.show();
        window.HemiWorldMap.center(p.x, p.y);
        paint();
    }
    // ---- 화면 조각 ----
    const link = (k) => HemiGameUI.jsx("button", { type: 'button', className: 'fx-link', "data-a": 'focus', "data-v": k }, place(k));
    const sec = (key, title, body, open) => HemiGameUI.jsx("details", { className: 'pp-card pvk-card', "data-k": key, open: open || undefined },
        HemiGameUI.jsx("summary", null, title),
        body);
    const statRows = (s) => [
        [L('provinces'), fmt(s.count)],
        [L('area'), s.area ? num(s.area.value, ' km²') : none(), gap(s.area)],
        [L('population'), s.population ? num(s.population.value) : none(), gap(s.population)],
        [L('density'), s.density == null ? none() : num(s.density, L('perArea'), 1)],
        [L('urban'), s.urban ? num(s.urban.value, '%', 1) : none(), s.urban && s.urban.coverage < 0.995 ? L('covers', { n: Math.round(s.urban.coverage * 100) }) : ''],
        [L('output'), s.output ? money(s.output.value) : none(), gap(s.output)],
    ];
    const head = () => {
        if (!A())
            return '';
        const legend = ['density', 'infra', 'access', 'days'].includes(mode()) && range().v.size
            ? P.legend([[BLANK, L('noData')], [P.ramp(0.05), num(range().low, '', 1)], [P.ramp(0.99), num(range().top, '', 1)]]) : null;
        return (HemiGameUI.jsx("div", { className: 'pvk-sec' },
            HemiGameUI.jsx("div", { className: 'nw-row' },
                H.sel('u/mode', mode(), modes(), L('mapMode')),
                brief() ? null : HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.btn('undo', i18n('sim.worldMap.14'), '', null, !B.canUndo || !!locked()),
                    H.btn('redo', i18n('sim.worldMap.15'), '', null, !B.canRedo || !!locked()))),
            legend,
            mode() === 'days' && !at() ? H.dim(L('daysHint')) : null,
            locked() ? H.dim('🔒 ' + locked()) : null,
            A().newer ? H.dim(L('newer')) : null));
    };
    const selection = () => { const l = chosen(); return HemiGameUI.jsx("div", { className: 'nw-row' },
        HemiGameUI.jsx("span", null, l.length ? L('picked', { n: l.length }) : at() ? L('pickedOne', { name: place(at()) }) : L('pickHint')),
        l.length ? H.btn('unpick', L('unpick')) : null); };
    // ---- 개요 ----
    // F-4 / F-5. Keep the ledger with the map so replacing the map replaces its deposits.
    const tr = (ko, en) => lang() === 'ko' ? ko : en;
    const checkedLedgers = new WeakSet();
    const ledger = () => {
        const s = window.HemiWorldMap?.state?.extra?.extraction;
        if (s?.version !== 1 || !Array.isArray(s.sites) || s.sites.length > 50000)
            return null;
        if (!checkedLedgers.has(s)) {
            if (typeof s.source !== 'string' || !Number.isSafeInteger(s.month) || s.month < 0 || !['balanced', 'resilience', 'transport', 'share'].includes(s.policy))
                return null;
            const ids = new Set();
            for (const d of s.sites) {
                if (!d || typeof d.key !== 'string' || typeof d.license !== 'string' || !G.minerals.includes(d.good) || !['idle', 'survey', 'build', 'mine'].includes(d.stage))
                    return null;
                if (![d.actual, d.known, d.report, d.progress, d.raw, d.refined, d.processed].every(x => Number.isFinite(x) && x >= 0 && x <= 2e12) || d.known > d.actual || d.progress > 1)
                    return null;
                const id = d.key + '|' + d.good;
                if (ids.has(id))
                    return null;
                ids.add(id);
            }
            if (s.last && !['production', 'logistics', 'rent', 'curse', 'dutch', 'tension', 'losses'].every(f => Number.isFinite(s.last[f]) && s.last[f] >= 0 && s.last[f] <= (f === 'losses' ? 1e7 : 3)))
                return null;
            checkedLedgers.add(s);
        }
        return s;
    };
    const homeId = () => String(rows().find(x => x.self)?.id ?? '');
    const good = id => i18n('pv.foreign.g_' + id);
    function context(id, policy) {
        const era = window.HemiEra?.state?.countries?.[id], w = window.HemiForeign?.world;
        const graft = Object.values(P.mods.links?.D?.integrity || {}).map(x => x?.corruption).filter(Number.isFinite);
        return { policy, history: 0, year: Number(document.getElementById('nationDateYear')?.value) || 2000,
            capacity: Math.max(0, Math.min(1, (w?.countries[id]?.profile?.infra ?? 50) / 100)),
            graft: id === homeId() && graft.length ? Math.min(1, Math.max(0, graft.reduce((a, b) => a + b, 0) / graft.length / 100)) : .25,
            tech: t => era?.techs?.includes(t) ? Math.max(0, Math.min(1, era.adoption?.[t] ?? 1)) : 0 };
    }
    function land(k, c) {
        const a = A(), r = a.record(k);
        return G.terrainImpact({ ...r, coast: a.coast(k)?.value, ...Object.fromEntries(['terrain', 'infra', 'elevation', 'access', 'rivers'].map(f => [f, a.value(k, f)?.value])) }, c);
    }
    const changedResources = () => window.dispatchEvent(new Event('hemi-resources-changed'));
    function install(sites, source) {
        if (locked() || ledger())
            return;
        (window.HemiWorldMap.state.extra ??= {}).extraction = { version: 1, sites, source, policy: 'balanced', month: 0 };
        changedResources();
    }
    function seed(random) {
        const sites = [];
        for (const k of A().keys()) {
            if (random) {
                if (A().kind(k) !== 'land')
                    continue;
                let h = 17;
                for (const ch of k)
                    h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
                const t = A().value(k, 'terrain')?.value;
                const g = t === 'mountain' ? ['iron', 'metals', 'rare'][h % 3] : G.minerals[h % 6];
                if (h % 5 < 2 || !sites.length)
                    sites.push(G.deposit(k, g, 20 + (h >>> 8) % 240));
            }
            else {
                const data = A().value(k, 'resources')?.value;
                for (const g of G.minerals)
                    if (A().kind(k) === 'land' && data?.[g] > 0 && data[g] <= 1e12)
                        sites.push(G.deposit(k, g, data[g], data[g]));
            }
        }
        if (sites.length > 50000)
            return toast(tr('광상 5만 개 한도', 'Limit of 50,000 deposits'));
        install(sites, random ? 'generated' : 'map');
    }
    function foreignId(w, id) { return id === homeId() ? w?.home : id; }
    function rights(d, id) {
        const w = window.HemiForeign?.world, owner = A().owner(d.key);
        if (locked() || owner !== homeId() || d.license === id)
            return;
        if (id && !nations().includes(id))
            return;
        if (w) {
            if (d.license)
                HemiElection.international.shift(w, foreignId(w, d.license), w.home, { affinity: -8 });
            if (id)
                HemiElection.international.shift(w, foreignId(w, id), w.home, { affinity: 3 });
        }
        d.license = id;
    }
    function month(s) {
        const a = A(), me = homeId(), w = window.HemiForeign?.world, history = new Map(), areas = new Map(), contexts = new Map();
        const country = id => {
            if (!contexts.has(id))
                contexts.set(id, context(id, id === me ? s.policy : 'balanced'));
            return contexts.get(id);
        };
        for (const e of a.doc.history.slice(-60))
            for (const x of e.changes)
                if (x.facet === 'owner')
                    for (const k of x.keys)
                        history.set(k, (history.get(k) || 0) + 1);
        let count = 0, output = 0, cost = 0, conflict = 0, revenue = 0, losses = 0;
        for (const k of a.keys()) {
            const id = a.owner(k);
            if (!id || a.kind(k) !== 'land')
                continue;
            const c = { ...country(id), history: history.get(k) || 0 }, v = land(k, c);
            const disaster = gameSession.random() < v.risk / 12;
            areas.set(k, { c, v, disaster });
            if (id !== me)
                continue;
            count++;
            output += v.production * (disaster ? .6 : 1);
            cost += v.logistics;
            conflict += v.tension;
            if (disaster)
                losses++;
        }
        const supply = new Map();
        for (const d of s.sites) {
            if (!d || !G.minerals.includes(d.good) || !a.has(d.key))
                continue;
            const area = areas.get(d.key), id = a.owner(d.key);
            if (!area || a.controller(d.key) !== id) {
                d.raw = d.refined = d.processed = 0;
                continue;
            }
            const { c, v, disaster } = area;
            if (id !== me || HemiPlay.depth('administration') === 'auto') {
                if (d.stage === 'idle')
                    d.stage = !d.known ? 'survey' : d.progress === 1 ? 'mine' : 'build';
            }
            G.extract(d, c, v, disaster);
            if (!d.raw)
                continue;
            const partner = d.license && foreignId(w, d.license);
            const owner = foreignId(w, id);
            const canShip = partner && partner !== owner && Object.hasOwn(w?.countries || {}, partner) && Object.hasOwn(w.countries, owner)
                && !HemiElection.international.relation(w, owner, partner).severed
                && !w.sanctions.some(x => (x.target === owner && x.senders.includes(partner)) || (x.target === partner && x.senders.includes(owner)));
            const split = canShip ? .35 : 0;
            if (id === me)
                revenue += d.processed * G.priceIndex(d.good, c) * (1 - split);
            else if (d.license === me)
                revenue += d.processed * split;
            const product = { iron: 'steel', coal: 'power', gas: 'fertilizer', oil: 'chemicals', rare: 'chips', metals: 'machinery' }[d.good];
            for (const [buyer, fraction] of [[foreignId(w, id), 1 - split], [partner, split]]) {
                if (!fraction || !buyer || !Object.hasOwn(w?.market?.cells || {}, buyer))
                    continue;
                for (const [g, qty] of [[d.good, d.refined - d.processed], [product, d.processed]]) {
                    const cell = w.market.cells[buyer][g];
                    if (cell)
                        supply.set(cell, (supply.get(cell) || 0) + qty * fraction);
                }
            }
        }
        // Saturate at 5% of monthly capacity per cell, independent of map resolution.
        for (const [cell, q] of supply)
            cell.stock += cell.cap * .05 * q / (10 + q);
        const rent = revenue / (count + revenue || 1), curse = rent * country(me).graft, dutch = rent * rent * (s.policy === 'share' ? .3 : 1);
        const tension = Math.min(1, conflict / (count || 1) + curse * .4);
        s.last = { losses, rent, curse, dutch, tension, production: count ? output / count : 1, logistics: count ? cost / count : 1 };
        s.month++;
        if (count && tension > .55 && s.month % 12 === 0)
            P.mods.civil?.api?.start({ name: tr('지역 간 격차 항의', 'Regional inequality protest'), kind: 'rally', goal: 'policy', mood: Math.round(tension * 100), force: .5 });
    }
    function economy(dt) {
        const r = ledger()?.last;
        if (!r || ![r.production, r.logistics, r.rent, r.dutch, r.tension, r.curse].every(Number.isFinite))
            return null;
        return { level: dt * (.6 * (r.production - 1) + .45 * r.rent - .55 * r.dutch - .4 * r.curse), inflation: .25 * (r.logistics - 1), confidence: -dt * r.tension };
    }
    const metrics = ['known', 'report', 'raw', 'refined', 'processed'];
    const depositLayers = [...metrics, ...G.minerals.map(g => 'reserve:' + g)];
    function totals(field) {
        const result = new Map(), filter = field.startsWith('reserve:') ? field.slice(8) : null;
        if (filter)
            field = 'known';
        for (const d of ledger()?.sites || [])
            if ((!filter || filter === d.good) && Number.isFinite(d?.[field]))
                result.set(d.key, (result.get(d.key) || 0) + d[field]);
        return result;
    }
    window.HemiExtraction = { economy, totals, metrics: () => ledger() ? depositLayers : [] };
    function resources() {
        const s = ledger(), off = !!locked();
        if (!s)
            return HemiGameUI.jsx("div", { className: "pvk-sec" },
                H.dim(tr('이 지도에서 지형·자원 시뮬레이션을 시작합니다. 시작 자료는 한 번만 선택합니다.', 'Start terrain and resource simulation. Choose the initial dataset once.')),
                H.btn('baseMap', tr('지도 자료 사용', 'Use map data'), '', null, off),
                H.btn('generate', tr('가상 광상 생성', 'Generate deposits'), '', null, off),
                HemiGameUI.jsx("label", null,
                    tr('CSV 가져오기 · 천 톤', 'Import CSV · kt'),
                    HemiGameUI.jsx("input", { type: "file", accept: ".csv", disabled: off, onChange: async (e) => {
                            const file = e.target.files?.[0], map = window.HemiWorldMap.state;
                            if (!file)
                                return;
                            e.target.value = '';
                            try {
                                if (file.size > 5000000)
                                    throw Error('size');
                                const data = await file.text();
                                if (map !== window.HemiWorldMap.state)
                                    return;
                                install(G.importDeposits(data, k => A().has(k) && A().kind(k) === 'land'), file.name);
                                M.done();
                            }
                            catch {
                                toast(tr('CSV 형식, 육지 ID, 중복, 수량을 확인하세요.', 'Check CSV format, land IDs, duplicates and amounts.'));
                            }
                        } })),
                HemiGameUI.jsx("code", null, "province,good,actual,known,reported"),
                H.dim(G.minerals.join(' · ')));
        const r = s.last, pc = v => num(100 * v, '%', 1), me = homeId();
        const k = at() || s.sites.find(d => d && A().has(d.key) && A().owner(d.key) === me)?.key || s.sites[0]?.key;
        const here = k && A().has(k), own = here && A().owner(k) === me;
        const list = s.sites.filter(d => d && A().has(d.key) && G.minerals.includes(d.good));
        const local = list.filter(d => d.key === k);
        const c = context(here ? A().owner(k) : me, own ? s.policy : 'balanced'), v = here && land(k, c);
        return HemiGameUI.jsx("div", { className: "pvk-sec" },
            H.dim(s.source + ' · ' + s.month + tr('개월 · 단위 천 톤', ' months · kt')),
            H.sel('u/resourcePolicy', s.policy, [['balanced', tr('균형', 'Balanced')], ['transport', tr('교통 투자', 'Transport')], ['resilience', tr('재해 예방', 'Resilience')], ['share', tr('지역 환원', 'Revenue sharing')]], tr('국내 정책', 'Domestic policy')),
            r && H.stat([[tr('생산 배율', 'Output factor'), num(r.production, '×', 2)], [tr('물류비', 'Freight'), num(r.logistics, '×', 2)], [tr('재해', 'Disasters'), r.losses], [tr('지역 갈등', 'Tension'), pc(r.tension)], [tr('자원의 저주', 'Resource curse'), pc(r.curse)], [tr('네덜란드병', 'Dutch disease'), pc(r.dutch)]]),
            H.dim(tr('지도에서 프로빈스를 선택하세요. 지도 표현 → 경제에서 자원 통계를 볼 수 있습니다.', 'Pick a province. See Map display → Economy for resource layers.')),
            here && H.sec(place(k) + ' · ' + k, H.stat([[tr('행정력', 'Administration'), pc(v.admin)], [tr('연간 재해 위험', 'Annual risk'), pc(v.risk)]])),
            local.map(d => H.sec(good(d.good) + ' · ' + nameOf(A().owner(k)), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.stat(metrics.map(f => [i18n('pv.cartography.m_' + f), num(d[f], '', 2)])),
                H.dim(tr('가치 배율 ', 'Value factor ') + G.priceIndex(d.good, c).toFixed(2) + ' · ' + tr('채굴권 ', 'Mineral rights ') + nameOf(d.license || A().owner(k))),
                own && !off && HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    HemiGameUI.jsx("div", { className: "nw-row" },
                        H.btn('survey', tr('탐사', 'Survey'), '', d.good, !d.actual || d.stage === 'survey' || d.stage === 'build'),
                        H.btn('develop', tr('개발 · 채굴', 'Develop / mine'), '', d.good, !d.known || ['build', 'mine'].includes(d.stage)),
                        H.btn('halt', tr('중단', 'Stop'), '', d.good, d.stage === 'idle')),
                    H.sel('u/license/' + d.good, d.license, [['', tr('국유', 'State owned')], ...nations().filter(id => id !== me).map(id => [id, nameOf(id)])], tr('채굴권 · 회수 시 관계 악화', 'Concession · revocation harms relations'))),
                H.dim(!d.actual ? tr('고갈', 'Depleted') : ({ idle: tr('대기', 'Idle'), survey: tr('탐사 중', 'Surveying'), build: tr('개발 중 ', 'Developing ') + pc(d.progress), mine: tr('채굴 중', 'Mining') })[d.stage])))),
            H.dim(tr('국내 미탐사 후보지', 'Domestic survey prospects')),
            list.filter(d => !d.known && d.actual && A().owner(d.key) === me).slice(0, 60).map(d => HemiGameUI.jsx("div", { key: 'new' + d.key + d.good }, link(d.key))),
            H.dim(tr('확인된 광상', 'Known deposits')),
            list.filter(d => d.known > 0).slice(0, 60).map(d => HemiGameUI.jsx("div", { key: d.key + ':' + d.good },
                link(d.key),
                " \u00B7 ",
                good(d.good),
                " ",
                num(d.known, '', 1))));
    }
    function selectedSite(g) {
        const s = ledger(), me = homeId();
        if (!s || locked() || !me)
            return;
        const k = at() || s.sites.find(d => d && A().has(d.key) && A().owner(d.key) === me)?.key;
        return k && A().owner(k) === me ? s.sites.find(d => d.key === k && d.good === g) : null;
    }
    function overview() {
        const a = A(), id = nation();
        if (!id)
            return H.empty(L('noNation'), H.btn('openMap', L('openMap'), 'nw-primary'));
        const by = ui().held ? 'controller' : 'owner', parts = N().territory(id, by), keys = by === 'owner' ? a.members('owner', id) : a.keys().filter((k) => a.controller(k) === id);
        const s = G.stats(a, keys), near = [...N().neighbours(id, by)].sort((x, y) => y[1] - x[1]), all = near.reduce((n, x) => n + x[1], 0) || 1;
        const lost = a.members('owner', id).filter((k) => a.controller(k) !== id), taken = a.keys().filter((k) => a.owner(k) !== id && a.controller(k) === id);
        const wanted = a.members('owner', id).filter((k) => a.claims(k).some((c) => c !== id)), joint = a.members('shared', id);
        const units = a.doc.levels.map((l) => [levelName(l.id), new Set(a.members('owner', id).map((k) => unitAt(a.facet('admin', k), l.id)?.id).filter(Boolean)).size]);
        const kind = (p, i) => (i ? L('p_' + p.kind) : L('p_main'));
        return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            HemiGameUI.jsx("div", { className: 'nw-row' },
                H.sel('u/nation', id, nations().map((n) => [n, nameOf(n)]), L('nation')),
                H.check('u/held', ui().held, L('heldOnly'))),
            H.stat(statRows(s)),
            H.sec(L('partsT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                parts.slice(0, LIST).map((p, i) => (HemiGameUI.jsx("div", { className: 'nw-row', key: p.keys[0] },
                    H.badge(kind(p, i)),
                    link(a.capital(id) && p.keys.includes(a.capital(id)) ? a.capital(id) : p.keys[0]),
                    HemiGameUI.jsx("span", { className: 'nw-dim' },
                        L('nProvinces', { n: p.keys.length }),
                        p.within ? ' · ' + L('within', { who: nameOf(p.within) }) : '',
                        i && !p.linked ? ' · ' + L('cutOff') : '')))),
                parts.length > LIST ? H.dim(L('more', { n: parts.length - LIST })) : null), L('partsHint')),
            H.sec(L('nearT'), near.length ? H.table([L('nation'), L('borderShare')], near.slice(0, LIST).map(([n, v]) => [HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.dot(colorOf(n)),
                    " ",
                    nameOf(n)), Math.round((100 * v) / all) + '%'])) : H.dim(L('noNear'))),
            H.sec(L('disputeT'), HemiGameUI.jsx(HemiGameUI.Fragment, null, [['lost', lost], ['taken', taken], ['wanted', wanted], ['joint', joint]].map(([k, l]) => (HemiGameUI.jsx("div", { key: k, className: 'nw-row' },
                HemiGameUI.jsx("span", null, L('d_' + k)),
                HemiGameUI.jsx("b", null, fmt(l.length)),
                l.slice(0, 4).map((x) => HemiGameUI.jsx("span", { key: x }, link(x))))))), L('disputeHint')),
            H.sec(L('unitsT'), units.some((u) => u[1]) ? H.stat(units.map(([n, v]) => [n, v ? fmt(v) : none()])) : H.dim(L('noUnits')))));
    }
    // ---- 프로빈스 ----
    const FIELDS = ['population', 'surface', 'urban', 'output', 'infra', 'access', 'elevation', 'depth'];
    const CHOICES = { kind: ['land', 'sea', 'lake'], waters: G.WATERS, status: G.STATUSES, terrain: G.TERRAINS, climate: G.CLIMATES, soil: G.SOILS, cover: G.COVERS };
    const optionName = (f, v) => (f === 'terrain' ? ground(v) : word(f, v));
    const country = (path, v, text, blank) => H.sel(path, v, [['', blank || i18n('sim.worldMap.43')], ...rows().map((r) => [String(r.id), nameOf(String(r.id))])], text);
    const entry = (f, v, off) => (HemiGameUI.jsx("label", { className: 'pvk-f', key: f },
        HemiGameUI.jsx("span", null, L('f_' + f)),
        HemiGameUI.jsx("input", { className: 'nw-in nw-num', type: 'text', inputMode: 'decimal', defaultValue: v == null ? '' : String(v), placeholder: L('noData'), "data-set": 'u/rec/' + f, disabled: off, "aria-label": L('f_' + f) })));
    function province() {
        const a = A(), q = (ui().q || '').trim(), hits = q ? a.search(q, LIST) : [], k = at();
        const find = (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            H.grid(H.txt('u/q', ui().q || '', L('find'), L('findPh'))),
            q ? (hits.length ? HemiGameUI.jsx("div", { className: 'gg-list' }, hits.map((x) => HemiGameUI.jsx("span", { key: x }, link(x)))) : H.dim(L('notFound'))) : null));
        if (!k)
            return HemiGameUI.jsx(HemiGameUI.Fragment, null,
                find,
                H.empty(L('pickHint'), H.btn('openMap', L('openMap'), 'nw-primary')));
        const p = a.place(k), r = a.record(k), v = (f) => a.value(k, f), coast = a.coast(k), access = N().access(k), links = N().links(k), dist = B.district(k), off = !!locked();
        const badges = [
            a.kind(k) !== 'land' ? L('kind_' + a.kind(k)) : '', r.status ? word('status', r.status) : '', r.waters ? word('waters', r.waters) : '', !p.country && a.kind(k) === 'land' ? L('unowned') : '',
            a.occupier(k) ? L('occupied') : '', a.claims(k).some((c) => c !== p.country) ? L('disputed') : '', a.shared(k).length ? L('joint') : '',
        ].filter(Boolean);
        const near = [...a.borders(k).keys()], ind = v('industry')?.value, goods = Object.entries(v('resources')?.value || {}), t = v('transport')?.value;
        const src = r.source;
        return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            find,
            H.card(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                HemiGameUI.jsx("div", { className: 'nw-row' },
                    HemiGameUI.jsx("b", null, place(k)),
                    badges.map((x) => HemiGameUI.jsx("span", { key: x }, H.badge(x)))),
                H.dim([p.country ? nameOf(p.country) : '', ...p.units.map(titled), place(k)].filter(Boolean).join(' › ')),
                HemiGameUI.jsx("div", { className: 'nw-row' },
                    HemiGameUI.jsx("i", { className: 'gg-id', style: { background: a.idColor(k) } }),
                    HemiGameUI.jsx("span", { className: 'nw-dim gg-code' },
                        a.idColor(k),
                        " \u00B7 ",
                        k)),
                H.stat([
                    [L('population'), known(v('population')), r.partial?.includes('population') ? L('partly') : ''],
                    [L('area'), known(a.area(k), ' km²', 1)],
                    [L('density'), num(a.density(k), L('perArea'), 1)],
                    [L('urban'), known(v('urban'), '%', 1)],
                    [L('output'), v('output') ? money(v('output').value) : none()],
                    [L('infra'), known(v('infra'), '', 0)],
                    [L('access'), known(access, '', 0)],
                    [L('coast'), coast ? HemiGameUI.jsx(HemiGameUI.Fragment, null,
                            coast.value ? L('yes') : L('no'),
                            coast.origin === 'derived' ? HemiGameUI.jsx("small", null,
                                " ",
                                L('derived')) : null) : none()],
                    [i18n('sim.geo.terrain'), ground(v('terrain')?.value) || none()],
                    [i18n('sim.geo.elevation'), a.kind(k) === 'sea' ? known(v('depth'), ' m') : known(v('elevation'), ' m')],
                    [L('climate'), word('climate', r.climate) || none()],
                    [L('soil'), [word('soil', r.soil), word('cover', r.cover)].filter(Boolean).join(' · ') || none()],
                ]),
                ind ? H.bar([{ name: L('agri'), v: ind.agri * 100, color: '#5b986d' }, { name: L('manuf'), v: ind.manuf * 100, color: '#bf8052' }, { name: L('service'), v: ind.service * 100, color: '#437fa2' }], L('industry')) : null,
                ind ? H.dim(`${L('agri')} ${Math.round(ind.agri * 100)}% · ${L('manuf')} ${Math.round(ind.manuf * 100)}% · ${L('service')} ${Math.round(ind.service * 100)}%`) : null,
                H.dim(L('rivers') + ': ' + (r.rivers?.join(', ') || L('noData'))),
                H.dim(L('resources') + ': ' + (goods.map(([g, n]) => goodName(g) + ' ' + num(n, '', 1)).join(', ') || L('noData'))),
                H.dim(L('transport') + ': ' + (t ? Object.entries(t).map(([m, n]) => L('t_' + m) + ' ' + n).join(', ') : L('noData'))),
                src ? H.dim(L('source') + ': ' + L('src_' + src.kind) + (src.ref ? ' · ' + src.ref : '') + (src.year ? ' · ' + src.year : '')) : null,
                dist ? H.dim(L('linked')) : null)),
            H.sec(L('rights'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.stat([[L('owner'), nameOf(a.owner(k))], [L('controller'), nameOf(a.controller(k))], [L('occupier'), a.occupier(k) ? nameOf(a.occupier(k)) : L('noneOf')], [L('claims'), a.claims(k).map(nameOf).join(', ') || L('noneOf')]]),
                a.shared(k).length ? H.dim(L('jointBy', { who: a.shared(k).map(([c, w]) => nameOf(c) + ' ' + Math.round(w * 100) + '%').join(', ') })) : null)),
            H.sec(L('nearProvinces'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                HemiGameUI.jsx("div", { className: 'gg-list' }, near.length ? near.slice(0, LIST).map((x) => HemiGameUI.jsx("span", { key: x }, link(x))) : H.dim(L('noNear'))),
                links.sea.length ? HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.dim(L('bySea')),
                    HemiGameUI.jsx("div", { className: 'gg-list' }, links.sea.slice(0, 20).map((x) => HemiGameUI.jsx("span", { key: x }, link(x))))) : null)),
            votes([k]),
            brief() ? null : sec('rights', L('editRights'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                selection(),
                H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    country('u/set1/transfer', a.owner(k), L('owner')),
                    country('u/set1/control', a.doc.control[k] || '', L('control'), L('sameOwner')),
                    country('u/set1/occupy', a.occupier(k), L('occupier'), L('noneOf')))),
                H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null, country('u/claimant', ui().claimant || '', L('claims'), L('choose')))),
                H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.btn('claim', L('claimAdd'), '', '1', off || !ui().claimant),
                    H.btn('claim', L('claimDrop'), '', '', off || !ui().claimant),
                    H.btn('joint', a.shared(k).length ? L('jointEnd') : L('jointSet'), '', a.shared(k).length ? '' : '1', off || (!a.shared(k).length && (!ui().claimant || ui().claimant === a.owner(k) || !a.owner(k)))))),
                H.dim(L('rightsHint')))),
            full() ? sec('data', L('editData'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                selection(),
                H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.txt('u/name/' + lang(), r.names?.[lang()] || '', L('nameIn', { lang: lang() === 'en' ? 'English' : '한국어' }), place(k)),
                    H.txt('u/name/' + (lang() === 'en' ? 'ko' : 'en'), r.names?.[lang() === 'en' ? 'ko' : 'en'] || '', L('nameIn', { lang: lang() === 'en' ? '한국어' : 'English' })),
                    H.txt('u/rec/rgb', r.rgb || '', L('idColor'), a.idColor(k)),
                    FIELDS.map((f) => entry(f, v(f)?.origin === 'derived' ? null : v(f)?.value, off || (!!dist && ['population', 'output'].includes(f)))),
                    Object.entries(CHOICES).map(([f, l]) => H.sel('u/rec/' + f, r[f] || '', [['', L('noData')], ...l.map((x) => [x, optionName(f, x)])], f === 'terrain' ? i18n('sim.geo.terrain') : L('f_' + f))),
                    H.sel('u/rec/coast', r.coast == null ? '' : r.coast ? '1' : '0', [['', L('byMap')], ['1', L('yes')], ['0', L('no')]], L('coast')),
                    H.txt('u/rec/rivers', r.rivers?.join(', ') || '', L('rivers'), L('commaPh')),
                    H.txt('u/rec/resources', goods.map(([g, n]) => g + '=' + n).join(', '), L('resources'), 'oil=10, iron=5'),
                    H.txt('u/rec/transport', t ? Object.entries(t).map(([m, n]) => m + '=' + n).join(', ') : '', L('transport'), 'road=3, rail=2, port=1, air=0'),
                    H.txt('u/rec/industry', ind ? [ind.agri, ind.manuf, ind.service].map((x) => Math.round(x * 100)).join(', ') : '', L('industryIn'), '10, 30, 60'),
                    H.sel('u/src/kind', src?.kind || '', [['', L('noData')], ...G.SOURCES.map((s) => [s, L('src_' + s)])], L('source')),
                    H.txt('u/src/ref', src?.ref || '', L('sourceRef')))),
                H.grid(HemiGameUI.jsx("label", { className: 'pvk-f' },
                    HemiGameUI.jsx("span", null, L('scale')),
                    HemiGameUI.jsx("input", { className: 'nw-in nw-num', type: 'text', inputMode: 'decimal', defaultValue: a.doc.scale ?? '', placeholder: L('noData'), "data-set": 'u/scale', disabled: off, "aria-label": L('scale') }))),
                H.dim(L('dataHint')))) : null,
            full() ? sec('shape', L('editShape'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.slide('u/angle', L('angle'), ui().angle ?? 90, '', 0, 179, '°'),
                    H.slide('u/shift', L('shift'), ui().shift ?? 50, '', 5, 95, '%'))),
                preview(k),
                H.grid(H.txt('u/piece', ui().piece || '', L('pieceName'), place(k) + ' 2')),
                H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.btn('split', L('split'), 'nw-primary', null, off || !!dist),
                    H.btn('merge', L('mergeN', { n: chosen().length }), '', null, off || !!dist || chosen().length < 2))),
                H.dim(dist ? L('linkedShape') : L('shapeHint')))) : null));
    }
    const goodName = (id) => { const k = 'pv.foreign.g_' + id; return window.HemiLang?.has?.(k) ? i18n(k) : id; };
    // 지역구와 이어진 땅의 정당 지지 — 여론 › 시민의 값을 그대로 읽는다
    function votes(keys) {
        const d = [...new Set(keys.map((k) => B.district(k)).filter(Boolean))];
        if (!d.length)
            return null;
        const s = P.supportIn(d), l = P.realParties().filter((p) => s[p.id] > 0).sort((x, y) => s[y.id] - s[x.id]);
        return l.length ? H.sec(L('votes'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
            H.bar(l.map((p) => ({ name: p.name, v: s[p.id], color: p.color })), L('votes')),
            H.dim(l.slice(0, 5).map((p) => p.name + ' ' + r1(s[p.id]) + '%').join(' · '))), L('votesHint', { n: d.length })) : null;
    }
    function cutLine(k) {
        const b = spot(k).geo.box, t = ((ui().angle ?? 90) * Math.PI) / 180, dx = Math.cos(t), dy = Math.sin(t), at2 = (ui().shift ?? 50) / 100;
        // 선에 수직인 방향으로 도형이 차지하는 폭을 재어 그 안의 비율로 옮긴다
        const side = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([x, y]) => -x * dy + y * dx), lo = Math.min(...side), s = lo + (Math.max(...side) - lo) * at2, far = (b[2] - b[0] + b[3] - b[1]) * 2, mx = (b[0] + b[2]) / 2, my = (b[1] + b[3]) / 2, off = s - (-mx * dy + my * dx), x = mx - dy * off, y = my + dx * off;
        return [[x - dx * far, y - dy * far], [x + dx * far, y + dy * far]];
    }
    function preview(k) {
        const b = spot(k).geo.box, w = b[2] - b[0] || 1, h = b[3] - b[1] || 1, m = Math.max(w, h) * 0.08, [p, q] = cutLine(k);
        const d = G.rings(A().shape(k)).map((r) => 'M' + r.map((x) => x.join(' ')).join('L') + 'Z').join('');
        return HemiGameUI.jsx("svg", { className: 'gg-preview', role: 'img', "aria-label": L('previewT'), viewBox: `${b[0] - m} ${b[1] - m} ${w + 2 * m} ${h + 2 * m}` },
            HemiGameUI.jsx("path", { d: d, fillRule: 'evenodd', vectorEffect: 'non-scaling-stroke' }),
            HemiGameUI.jsx("line", { x1: p[0], y1: p[1], x2: q[0], y2: q[1], vectorEffect: 'non-scaling-stroke' }));
    }
    // ---- 행정구역 ----
    function admin() {
        const a = A(), off = !!locked(), levels = a.doc.levels, list = a.units().sort((x, y) => levels.findIndex((l) => l.id === x.level) - levels.findIndex((l) => l.id === y.level) || (titled(x) < titled(y) ? -1 : 1));
        const only = list.filter((u) => !ui().level || u.level === ui().level), u = a.unit(ui().unit), draft = (ui().newUnit ||= { level: levels[0].id, name: '', parent: '' });
        if (!levels.some((l) => l.id === draft.level))
            draft.level = levels[0].id;
        const above = (level) => list.filter((x) => levels.findIndex((l) => l.id === x.level) < levels.findIndex((l) => l.id === level));
        const stats = u ? G.stats(a, a.unitKeys(u.id)) : null;
        return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            selection(),
            HemiGameUI.jsx("div", { className: 'nw-row' }, H.sel('u/level', ui().level || '', [['', L('allLevels')], ...levels.map((l) => [l.id, levelName(l.id)])], L('level'))),
            only.length ? H.table([L('unit'), L('level'), L('provinces')], only.slice(0, 200).map((x) => [
                HemiGameUI.jsx("button", { type: 'button', className: 'fx-link', "data-a": 'unit', "data-v": x.id, "aria-pressed": x.id === u?.id },
                    H.dot(unitColor(x)),
                    " ",
                    titled(x)),
                levelName(x.level), fmt(a.unitKeys(x.id).length),
            ])) : H.dim(L('noUnits')),
            only.length > 200 ? H.dim(L('more', { n: only.length - 200 })) : null,
            u ? H.card(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                HemiGameUI.jsx("div", { className: 'nw-row' },
                    HemiGameUI.jsx("b", null, titled(u)),
                    H.badge(levelName(u.level))),
                H.dim(a.lineage(u.id).map(titled).join(' › ')),
                H.stat(statRows(stats)),
                H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.txt('u/edit/name', u.name, L('name')),
                    H.txt('u/edit/en', u.names?.en || '', L('nameIn', { lang: 'English' })),
                    H.sel('u/edit/parent', u.parent || '', [['', L('noParent')], ...above(u.level).filter((x) => x !== u).map((x) => [x.id, titled(x)])], L('parent')),
                    country('u/edit/country', u.country || '', L('unitNation'), L('anyNation')),
                    HemiGameUI.jsx("label", { className: 'pvk-f' },
                        HemiGameUI.jsx("span", null, L('color')),
                        HemiGameUI.jsx("input", { type: 'color', defaultValue: u.color || '#888888', "data-set": 'u/edit/color', "aria-label": L('color'), disabled: off })))),
                H.dim(u.capital ? L('seatAt', { name: place(u.capital) }) : L('noSeat')),
                H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.btn('assign', L('assignTo', { n: picks().length }), 'nw-primary', u.id, off || !picks().length),
                    H.btn('seat', L('seatSet'), '', null, off || !at()),
                    H.btn('units', L('selectAll'), '', u.id),
                    H.btn('dropUnit', L('remove'), '', u.id, off))),
                (() => { const same2 = list.filter((x) => x.level === u.level && x !== u); return same2.length ? HemiGameUI.jsx("div", { className: 'nw-row' },
                    H.sel('u/into', ui().into || '', [['', L('choose')], ...same2.map((x) => [x.id, titled(x)])], L('mergeInto')),
                    H.btn('mergeUnit', L('mergeUnit'), '', null, off || !same2.some((x) => x.id === ui().into))) : null; })(),
                votes(a.unitKeys(u.id)))) : null,
            H.row(H.btn('assign', L('unassign'), '', '', off || !picks().some((k) => a.facet('admin', k)))),
            sec('newUnit', L('newUnit'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.txt('u/newUnit/name', draft.name, L('name')),
                    H.sel('u/newUnit/level', draft.level, levels.map((l) => [l.id, levelName(l.id)]), L('level')),
                    H.sel('u/newUnit/parent', draft.parent, [['', L('noParent')], ...above(draft.level).map((x) => [x.id, titled(x)])], L('parent')))),
                H.row(H.btn('addUnit', L('addWith', { n: picks().length }), 'nw-primary', null, off || !draft.name.trim())))),
            full() ? sec('levels', L('levelsT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                levels.map((l, i) => HemiGameUI.jsx("div", { className: 'nw-row', key: l.id },
                    H.txt('u/levels/' + l.id, levelName(l.id), (i + 1) + ''),
                    H.btn('dropLevel', L('remove'), '', l.id, off || levels.length < 2 || list.some((x) => x.level === l.id)))),
                HemiGameUI.jsx("div", { className: 'nw-row' },
                    H.txt('u/newLevel', ui().newLevel || '', L('newLevel')),
                    H.btn('addLevel', L('add'), '', null, off || !(ui().newLevel || '').trim() || levels.length > 7)),
                H.dim(L('levelsHint')))) : null,
            H.dim(L('adminHint'))));
    }
    // ---- 겹치는 구획 ----
    const LAYERS = ['electoral', 'economic', 'military', 'culture', 'language', 'religion', 'climate', 'basin', 'trade', 'timezone', 'custom'];
    function layers() {
        const a = A(), off = !!locked(), list = a.layers(), draft = (ui().newLayer ||= { kind: 'electoral', name: '', mixed: false });
        if (!a.layer(ui().layer))
            ui().layer = list[0]?.id || '';
        const l = a.layer(ui().layer), own = l && !l.external;
        const made = sec('newLayer', L('newLayer'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
            H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.txt('u/newLayer/name', draft.name, L('name')),
                H.sel('u/newLayer/kind', draft.kind, LAYERS.map((k) => [k, L('l_' + k)]), L('kind')))),
            H.check('u/newLayer/mixed', draft.mixed, L('mixed')),
            H.row(H.btn('addLayer', L('add'), 'nw-primary', null, off || !draft.name.trim()))), !list.length);
        if (!l)
            return HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.dim(L('layersHint')),
                made);
        const by = G.statsBy(a, 'zone/' + l.id), zones = Object.values(l.zones), z = l.zones[ui().zone], filled = zones.filter((x) => by.get(x.id)?.population), mean = filled.reduce((n, x) => n + by.get(x.id).population.value, 0) / (filled.length || 1);
        const electoral = l.kind === 'electoral';
        const row = (x) => {
            const s = by.get(x.id), p = s?.population;
            return [
                HemiGameUI.jsx("button", { type: 'button', className: 'fx-link', "data-a": 'zone', "data-v": x.id, "aria-pressed": x.id === z?.id },
                    H.dot(zoneColor(x)),
                    " ",
                    titled(x),
                    l.kind === 'timezone' && x.value != null ? ' ' + hours(x.value) : ''),
                fmt(s?.count || 0), p ? num(p.value) + (gap(p) ? '*' : '') : none(),
                ...(electoral ? [p && mean > 0 && !p.missing ? P.signed(((p.value - mean) / mean) * 100) + '%' : none()] : []),
            ];
        };
        const rest = by.get(''), k = at(), shares = k ? a.zones(k, l.id) : [];
        return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            selection(),
            HemiGameUI.jsx("div", { className: 'nw-row' },
                H.sel('u/layer', l.id, list.map((x) => [x.id, titled(x)]), L('layer')),
                H.badge(L('l_' + l.kind)),
                l.external ? H.badge(L('elsewhere')) : null,
                H.btn('showLayer', L('showLayer'), '', l.id)),
            l.external ? H.dim(L(l.kind === 'economic' ? 'extEconomicHint' : 'extElectoralHint')) : null,
            zones.length ? H.table([L('zone'), L('provinces'), L('population'), ...(electoral ? [L('deviation')] : [])], [...zones.slice(0, 200).map(row), ...(rest ? [[L('noZone'), fmt(rest.count), rest.population ? num(rest.population.value) : none(), ...(electoral ? [''] : [])]] : [])]) : H.dim(L('noZones')),
            electoral ? H.dim(L('deviationHint')) : null,
            k ? H.dim(L('zoneOf', { name: place(k) }) + ' ' + (shares.map(([id, w]) => titled(l.zones[id]) + ' ' + Math.round(w * 100) + '%').join(', ') || L('noZone'))) : null,
            own && z ? H.card(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                HemiGameUI.jsx("b", null, titled(z)),
                H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.txt('u/zoneEdit/name', z.name, L('name')),
                    H.txt('u/zoneEdit/en', z.names?.en || '', L('nameIn', { lang: 'English' })),
                    HemiGameUI.jsx("label", { className: 'pvk-f' },
                        HemiGameUI.jsx("span", null, L('color')),
                        HemiGameUI.jsx("input", { type: 'color', defaultValue: z.color || '#888888', "data-set": 'u/zoneEdit/color', "aria-label": L('color'), disabled: off })),
                    l.kind === 'timezone' ? H.num('u/zoneEdit/value', (z.value ?? 0) / 60, -14, 14, 0.25, L('offset'), 'h') : null,
                    l.mixed ? H.num('u/part', ui().part ?? 50, 0, 100, 1, L('part'), '%') : null)),
                H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.btn('zoneSet', L('assignTo', { n: picks().length }), 'nw-primary', z.id, off || !picks().length),
                    l.mixed ? H.btn('zonePart', L('partSet'), '', z.id, off || !k) : null,
                    H.btn('dropZone', L('remove'), '', z.id, off))))) : null,
            own ? HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.row(H.btn('zoneSet', L('zoneClear'), '', '', off || !picks().some((x) => a.zones(x, l.id).length))),
                HemiGameUI.jsx("div", { className: 'nw-row' },
                    H.txt('u/newZone', ui().newZone || '', L('newZone')),
                    H.btn('addZone', L('addWith', { n: picks().length }), '', null, off || !(ui().newZone || '').trim()))) : null,
            overlap(l),
            made,
            own ? H.row(H.btn('dropLayer', L('dropLayer'), '', l.id, off)) : null,
            H.dim(L('layersHint'))));
    }
    const hours = (v) => 'UTC' + (v < 0 ? '−' : '+') + Math.floor(Math.abs(v) / 60) + (v % 60 ? ':' + String(Math.abs(v) % 60).padStart(2, '0') : '');
    /** 이 구획의 구역이 다른 구획이나 행정구역에 어떻게 걸쳐 있는지 */
    function overlap(l) {
        const a = A(), list = [['owner', L('nation')], ...a.doc.levels.slice(-1).map(() => ['admin', L('unit')]), ...a.layers().filter((x) => x !== l).map((x) => ['zone/' + x.id, titled(x)])];
        const to = list.some((x) => x[0] === ui().against) ? ui().against : 'admin';
        const people = a.keys().some((k) => a.value(k, 'population')), walk = G.crosswalk(a, 'zone/' + l.id, to, people ? 'population' : 'area');
        const title = (v) => (to === 'owner' ? nameOf(v) : to === 'admin' ? titled(a.unit(v)) : titled(a.layer(to.slice(5)).zones[v]));
        const rows2 = [...walk.rows].filter(([, r]) => r.size).slice(0, LIST).map(([z, r]) => [titled(l.zones[z]), [...r].sort((x, y) => y[1] - x[1]).slice(0, 6).map(([v, w]) => title(v) + ' ' + Math.round(w * 100) + '%').join(', ')]);
        return sec('overlap', L('overlapT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
            H.sel('u/against', to, list, L('against')),
            rows2.length ? H.table([L('zone'), L('overlapR')], rows2) : H.dim(L('noOverlap')),
            H.dim(L(people ? 'byPeople' : 'byArea') + (walk.missing.length ? ' ' + L('missing', { n: walk.missing.length }) : ''))));
    }
    // ---- 연결과 경로 ----
    const KINDS = ['bridge', 'tunnel', 'strait', 'ferry', 'sea', 'canal', 'road', 'rail', 'barrier'];
    function network() {
        const a = A(), off = !!locked(), from = at(), to = a.has(ui().to || '') ? ui().to : '', r = path(), list = a.links();
        return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            HemiGameUI.jsx("div", { className: 'nw-row' },
                HemiGameUI.jsx("span", null, L('from')),
                from ? link(from) : H.dim(L('pickHint'))),
            HemiGameUI.jsx("div", { className: 'nw-row' },
                HemiGameUI.jsx("span", null, L('to')),
                to ? HemiGameUI.jsx("b", null, place(to)) : H.dim(L('toHint')),
                from ? H.btn('setTo', L('setTo')) : null),
            HemiGameUI.jsx("div", { className: 'nw-row' }, H.sel('u/travel', ui().travel || 'any', ['any', 'land', 'sea'].map((m) => [m, L('go_' + m)]), L('travel'))),
            from && to && from !== to ? (r ? H.card(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.stat([[L('days'), num(r.days, L('dayUnit'), 1)], [L('length'), r.km == null ? none() : num(r.km, ' km')], [L('steps'), fmt(r.steps.length - 1)]]),
                HemiGameUI.jsx("div", { className: 'gg-list' }, r.steps.slice(0, LIST).map((s, i) => HemiGameUI.jsx("span", { key: i },
                    i ? (s.via ? L('k_' + s.via) : s.sea ? L('sail') : '→') + ' ' : '',
                    link(s.key)))),
                H.dim(L('daysNote')))) : H.dim(L('noRoute'))) : null,
            from ? H.dim(L('reachN', { a: N().reach([from], { days: 10 }).size - 1, b: N().reach([from], { days: 30 }).size - 1 })) : null,
            H.sec(L('linksT'), list.length ? H.table([L('kind'), L('between'), L('state'), ''], list.slice(0, 200).map((l) => [L('k_' + l.kind) + (l.name ? ' · ' + l.name : ''), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    link(l.a),
                    " \u2013 ",
                    link(l.b)), l.open ? L('open') : L('shut'), full() ? HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.btn('toggleLink', l.open ? L('shutIt') : L('openIt'), '', l.id, off),
                    H.x('dropLink', l.id)) : ''])) : H.dim(L('noLinks')), L('linksHint')),
            full() ? sec('newLink', L('newLink'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.sel('u/linkKind', ui().linkKind || 'bridge', KINDS.map((k) => [k, L('k_' + k)]), L('kind')),
                    H.txt('u/linkName', ui().linkName || '', L('name')))),
                H.row(H.btn('addLink', L('addLink'), 'nw-primary', null, off || !from || !to || from === to)),
                H.dim(L('newLinkHint')))) : null,
            full() && from && to && from !== to ? sec('move', L('moveT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                HemiGameUI.jsx("div", { className: 'nw-row' },
                    H.num('u/people', ui().people || 1000, 1, 1e9, 1, L('people')),
                    H.btn('migrate', L('moveGo'), '', null, off || !a.value(from, 'population') || !a.value(to, 'population') || !!B.district(from) || !!B.district(to))),
                H.dim(L('moveHint')))) : null));
    }
    // ---- 역사 ----
    const facetName = (f) => (f.startsWith('zone/') ? titled(A().layer(f.slice(5))) || L('goneLayer') : f === 'parent' ? L('parent') : L('h_' + f));
    function valueName(f, v) {
        if (!v)
            return f === 'occupier' || f === 'control' ? L('noneOf') : i18n('sim.worldMap.43');
        if (f === 'admin' || f === 'parent')
            return titled(A().unit(v)) || L('goneUnit');
        if (f === 'claims')
            return JSON.parse(v).map(nameOf).join(', ');
        if (f === 'shared')
            return JSON.parse(v).map((x) => nameOf(x[0])).join(', ');
        if (f.startsWith('zone/')) {
            const z = A().layer(f.slice(5))?.zones || {};
            return (v[0] === '[' ? JSON.parse(v).map((x) => x[0]) : [v]).map((x) => titled(z[x]) || L('goneZone')).join(', ');
        }
        return nameOf(v);
    }
    function history() {
        const a = A(), l = [...a.history()].reverse(), e = l.find((x) => x.id === ui().entry), off = !!locked(), kinds = [...new Set(l.map((x) => x.kind))], some = l.filter((x) => !ui().kind || x.kind === ui().kind);
        const line = (d) => `${facetName(d.facet)}: ${d.keys.length > 3 ? L('nProvinces', { n: d.keys.length }) : d.keys.map((k) => (d.facet === 'parent' ? titled(a.unit(k)) || L('goneUnit') : a.has(k) ? place(k) : k)).join(', ')} · ${valueName(d.facet, d.from)} → ${valueName(d.facet, d.to)}`;
        const d = (ui().old ||= { day: null, from: '', to: '', note: '' });
        return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            l.length ? HemiGameUI.jsx("div", { className: 'nw-row' }, H.sel('u/kind', ui().kind || '', [['', L('allKinds')], ...kinds.map((k) => [k, L('e_' + k)])], L('kind'))) : H.empty(L('noHistory')),
            e ? H.card(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                HemiGameUI.jsx("div", { className: 'nw-row' },
                    HemiGameUI.jsx("b", null, L('e_' + e.kind)),
                    HemiGameUI.jsx("span", { className: 'nw-dim' }, dated(e.day)),
                    H.btn('entry', L('closeEntry'), '', '')),
                e.note ? HemiGameUI.jsx("div", null, e.note) : null,
                e.changes.slice(0, 30).map((c, i) => HemiGameUI.jsx("div", { key: i, className: 'nw-dim' }, line(c))),
                e.structure ? H.dim(e.structure.added.length ? L('didSplit', { n: e.structure.added.length }) : L('didMerge', { n: e.structure.removed.length })) : null,
                e.day == null ? H.dim(L('undated')) : HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.check('u/after', ui().after, L('showAfter')),
                    H.dim(L('thenHint'))),
                full() && e.source === 'chronicle' ? H.row(H.btn('forget', L('forget'), '', e.id, off)) : null)) : null,
            H.log(some.slice(0, 200).map((x) => ({ key: x.day == null ? null : HemiCalendar.keyOf(HemiCalendar.parts(x.day)), title: L('e_' + x.kind), text: x.note || (x.changes[0] ? line(x.changes[0]) + (x.changes.length > 1 ? ' …' : '') : ''), actions: H.btn('entry', L('look'), x.id === e?.id ? 'nw-primary' : '', x.id) }))),
            some.length > 200 ? H.dim(L('more', { n: some.length - 200 })) : null,
            full() ? sec('old', L('oldT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                selection(),
                H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.date('u/old/day', d.day, L('date')),
                    country('u/old/from', d.from, L('before')),
                    country('u/old/to', d.to, L('afterT')),
                    H.txt('u/old/note', d.note, L('note')))),
                H.row(H.btn('recall', L('oldAdd'), 'nw-primary', null, off || !d.day || d.from === d.to || !picks().length)),
                H.dim(L('oldHint')))) : null,
            H.dim(L('historyHint'))));
    }
    // ---- 조작 ----
    const done = (r, f) => { if (r && f)
        f(r); paint(); };
    const on = {
        baseMap() { seed(false); },
        generate() { seed(true); },
        survey(g) { const d = selectedSite(g); if (d)
            d.stage = 'survey'; },
        halt(g) { const d = selectedSite(g); if (d)
            d.stage = 'idle'; },
        develop(g) { const d = selectedSite(g); if (d?.known)
            d.stage = d.progress === 1 ? 'mine' : 'build'; },
        focus(v) { focus(v); if (ui().view === 'overview')
            ui().view = 'province'; },
        openMap() { window.HemiWorldMap.state ? window.HemiWorldMap.show() : switchSubTab('world', 'worldmap'); return false; },
        undo() { if (!locked())
            B.undo(); },
        redo() { if (!locked())
            B.redo(); },
        unpick() { ui().set = []; paint(); },
        claim(v) { done(run({ do: 'claim', keys: picks(), by: ui().claimant, on: v === '1' })); },
        joint(v) { done(run({ do: 'share', keys: [at()], parts: v ? [[A().owner(at()), 0.5], [ui().claimant, 0.5]] : [] })); },
        split() { done(run({ do: 'split', key: at(), line: cutLine(at()), names: ui().piece?.trim() ? newest(ui().piece.trim()) : undefined }), () => { ui().piece = ''; }); },
        merge() {
            const l = chosen(), into = l[0], // 먼저 고른 곳이 남는다
            go = (mix) => B.edit({ do: 'merge', keys: l.filter((k) => k !== into), into, mix });
            if (locked())
                return void toast('🔒 ' + locked());
            const r = go(false), end = (x) => { if (x.ok) {
                ui().set = [];
                ui().at = into;
            }
            else
                toast(L('err_' + x.code.replace(/-/g, '_'), { at: A().has(x.at) ? place(x.at) : x.at })); M.done(); paint(); };
            if (!r.ok && r.code === 'mixed-zone')
                showCustomConfirm(L('mixAsk'), () => end(go(true)));
            else
                end(r);
        },
        unit(v) { ui().unit = ui().unit === v ? '' : v; ui().into = ''; const u = A().unit(v); if (u)
            ui().mode = 'level:' + u.level; paint(); },
        units(v) { ui().set = A().unitKeys(v); paint(); },
        assign(v) { done(run({ do: 'assign', keys: picks(), unit: v })); },
        seat() { done(run({ do: 'unit.update', id: ui().unit, patch: { capital: at() } })); },
        dropUnit(v) { showCustomConfirm(L('dropAsk', { name: titled(A().unit(v)) }), () => { run({ do: 'unit.remove', id: v }); M.done(); paint(); }); return false; },
        mergeUnit() { done(run({ do: 'unit.merge', from: [ui().unit], to: ui().into }), () => { ui().unit = ui().into; ui().into = ''; }); },
        addUnit() {
            const d = ui().newUnit, above = A().unit(d.parent);
            done(run({ do: 'unit.add', unit: { level: d.level, name: d.name, color: freshColor(), ...(above ? { parent: above.id } : {}) }, keys: picks() }), (r) => { ui().unit = r.created[0]; ui().newUnit = { ...d, name: '' }; ui().mode = 'level:' + d.level; });
        },
        addLevel() {
            const a = A(), name = ui().newLevel.trim();
            let n = a.doc.levels.length + 1;
            while (a.doc.levels.some((l) => l.id === 'level' + n))
                n++;
            done(run({ do: 'levels', levels: [...a.doc.levels, { id: 'level' + n, names: { [lang()]: name } }] }), () => { ui().newLevel = ''; });
        },
        dropLevel(v) { done(run({ do: 'levels', levels: A().doc.levels.filter((l) => l.id !== v) })); },
        showLayer(v) { ui().mode = 'layer:' + v; window.HemiWorldMap.show(); paint(); },
        zone(v) { ui().zone = ui().zone === v ? '' : v; ui().mode = 'layer:' + ui().layer; paint(); },
        zoneSet(v) { done(run({ do: 'zone.assign', layer: ui().layer, keys: picks(), zone: v })); },
        zonePart(v) {
            const k = at(), part = Math.min(100, Math.max(0, ui().part ?? 50)) / 100, rest = A().zones(k, ui().layer).filter((s) => s[0] !== v), all = rest.reduce((n, s) => n + s[1], 0), room = 1 - part;
            done(run({ do: 'zone.shares', layer: ui().layer, key: k, parts: [[v, part], ...rest.map(([z, w]) => [z, all > room ? (w * room) / all : w])] }));
        },
        addZone() { done(run({ do: 'zone.add', layer: ui().layer, zone: { name: ui().newZone, color: freshColor() }, keys: picks() }), (r) => { ui().zone = r.created[0]; ui().newZone = ''; ui().mode = 'layer:' + ui().layer; }); },
        dropZone(v) { done(run({ do: 'zone.remove', layer: ui().layer, id: v }), () => { ui().zone = ''; }); },
        addLayer() {
            const a = A(), d = ui().newLayer;
            let n = a.layers().length + 1;
            while (a.layer(d.kind + n))
                n++;
            done(run({ do: 'layer.add', layer: { id: d.kind + n, kind: d.kind, name: d.name, mixed: d.mixed } }), (r) => { ui().layer = r.created[0]; ui().mode = 'layer:' + r.created[0]; ui().newLayer = { ...d, name: '' }; });
        },
        dropLayer(v) { showCustomConfirm(L('dropAsk', { name: titled(A().layer(v)) }), () => { run({ do: 'layer.remove', id: v }); M.done(); paint(); }); return false; },
        setTo() { ui().to = at(); paint(); },
        addLink() { done(run({ do: 'link.add', link: { kind: ui().linkKind || 'bridge', a: at(), b: ui().to, name: ui().linkName || '' } }), () => { ui().linkName = ''; }); },
        toggleLink(v) { done(run({ do: 'link.update', id: v, patch: { open: !A().links().find((l) => l.id === v).open } })); },
        dropLink(v) { done(run({ do: 'link.remove', id: v })); },
        migrate() { done(run({ do: 'migrate', from: at(), to: ui().to, people: ui().people || 1000 })); },
        entry(v) {
            ui().entry = v;
            const e = A().history().find((x) => x.id === v), f = e?.changes[0]?.facet;
            if (f)
                ui().mode = f === 'owner' ? 'owner' : f === 'occupier' || f === 'control' ? 'controller' : f === 'admin' && A().unit(e.changes[0].to || e.changes[0].from) ? 'level:' + A().unit(e.changes[0].to || e.changes[0].from).level : f.startsWith('zone/') && A().layer(f.slice(5)) ? 'layer:' + f.slice(5) : ui().mode;
            paint();
        },
        recall() {
            const d = ui().old, r = B.recall({ day: HemiCalendar.dayOfKey(d.day), facet: 'owner', keys: picks(), from: d.from, to: d.to, note: d.note });
            if (!r.ok)
                return void toast(L('err_' + r.code.replace(/-/g, '_'), { at: A().has(r.at) ? place(r.at) : r.at }));
            ui().old = { day: null, from: '', to: '', note: '' };
        },
        forget(v) { const r = B.forget(v); if (!r.ok)
            toast(L('err_' + r.code.replace(/-/g, '_'), { at: '' }));
        else
            ui().entry = ''; },
    };
    // 넓은 쪽이 원래 이름을 지키므로 새 조각의 이름은 좁은 쪽에 붙인다
    function newest(name) {
        const [p, q] = cutLine(at()), dx = q[0] - p[0], dy = q[1] - p[1];
        let left = 0, right = 0;
        // 작은 칸으로 나누어 양쪽의 넓이를 어림한다
        const b = spot(at()).geo.box;
        for (let i = 0; i < 40; i++)
            for (let j = 0; j < 40; j++) {
                const x = b[0] + ((b[2] - b[0]) * (i + 0.5)) / 40, y = b[1] + ((b[3] - b[1]) * (j + 0.5)) / 40;
                if (A().inside(at(), x, y)) {
                    if ((x - p[0]) * dy - (y - p[1]) * dx >= 0)
                        left++;
                    else
                        right++;
                }
            }
        return left < right ? [name, ''] : ['', name];
    }
    const number = (v) => { const s = String(v).replace(/[,\s]/g, ''); return s === '' ? null : Number(s); };
    const pairs = (v) => Object.fromEntries(String(v).split(',').map((x) => x.split('=').map((y) => y.trim())).filter((x) => x[0] && x[1] !== undefined).map(([k, n]) => [k, Number(n)]));
    /** 입력 칸의 글자를 속성 값으로. 빈 칸은 '자료 없음' */
    function parse(f, v) {
        if (v === '')
            return null;
        if (FIELDS.includes(f))
            return number(v);
        if (f === 'coast')
            return v === '1';
        if (f === 'rivers')
            return String(v).split(',').map((x) => x.trim()).filter(Boolean);
        if (f === 'resources' || f === 'transport')
            return pairs(v);
        if (f === 'industry') {
            const [agri, manuf, service] = String(v).split(',').map(Number);
            return { agri, manuf, service };
        }
        return v;
    }
    function changed(path, val) {
        const [root, a, b] = path.split('/');
        if (root !== 'u')
            return;
        const u = ui();
        if ((a === 'resourcePolicy' || a === 'license') && !locked() && typeof noteStateTouched === 'function')
            noteStateTouched();
        if (a === 'resourcePolicy' && ledger() && !locked())
            ledger().policy = val;
        else if (a === 'license') {
            const d = selectedSite(b);
            if (d)
                rights(d, val);
        }
        else if (a === 'set1') {
            delete u.set1[b];
            run({ do: b, keys: picks(), to: val });
        }
        else if (a === 'rec') {
            u.rec = {};
            run({ do: 'record', keys: ['rgb'].includes(b) ? [at()] : picks(), patch: { [b]: parse(b, val) } });
        }
        else if (a === 'name') {
            u.name = {};
            const n = { ...A().record(at()).names, [b]: String(val).trim() };
            if (!n[b])
                delete n[b];
            run({ do: 'record', keys: [at()], patch: { names: Object.keys(n).length ? n : null } });
        }
        else if (a === 'src') {
            u.src = {};
            const s = { ...A().record(at()).source, [b]: val };
            run({ do: 'record', keys: picks(), patch: { source: s.kind ? s : null } });
        }
        else if (a === 'scale') {
            delete u.scale;
            run({ do: 'scale', km: number(val) });
        }
        else if (a === 'edit' || a === 'zoneEdit') {
            u[a] = {};
            const x = a === 'edit' ? A().unit(u.unit) : A().layer(u.layer)?.zones[u.zone];
            if (!x)
                return;
            const patch = b === 'en' ? { names: { ...x.names, en: String(val).trim() } } : { [b]: b === 'value' ? Math.round(val * 60) : val || undefined };
            run(a === 'edit' ? { do: 'unit.update', id: x.id, patch } : { do: 'zone.update', layer: u.layer, id: x.id, patch });
        }
        else if (a === 'levels') {
            u.levels = {};
            run({ do: 'levels', levels: A().doc.levels.map((l) => (l.id === b ? { ...l, names: { ...l.names, [lang()]: String(val).trim() || l.id } } : l)) });
        }
        else if (a === 'layer') {
            u.zone = '';
            u.mode = 'layer:' + val;
        }
        paint();
    }
    const views = { resources, overview, province, admin, layers, network, history };
    const M = P.module({
        key: 'geography', main: 'world', sub: 'geography', after: 'subTabEconblocs', fresh: () => ({ version: 1 }), views: VIEWS,
        view: Object.fromEntries(VIEWS.map((v) => [v, () => {
                if (!window.HemiWorldMap?.state)
                    return H.empty(L('noMap'), H.btn('openMap', L('openMapTab'), 'nw-primary'));
                return HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    head(),
                    views[shownViews().includes(v) ? v : 'overview']());
            }])),
        on, changed,
        day({ months }) {
            const s = ledger();
            if (!s || !A() || months <= 0)
                return;
            for (let i = 0; i < months; i++)
                month(s);
            changedResources();
        },
        ui: { license: {}, set1: {}, rec: {}, name: {}, src: {}, edit: {}, zoneEdit: {}, levels: {}, set: [], at: '', mode: 'owner' },
        loaded() { Object.assign(M.ui, { at: '', to: '', set: [], unit: '', zone: '', layer: '', entry: '', nation: '' }); scale = view = null; paint(); },
        drawn: () => { if (shown && drawn !== M.ui.view)
            paint(); },
    });
    const L = M.L;
    Object.assign(window.HemiSideViews.subTabGeography, { list: () => shownViews().map((v) => ({ id: v, label: L('v_' + v), count: 0 })) });
    HemiPlay.listen((id) => {
        if (id !== 'depth_administration')
            return;
        if (!shownViews().includes(M.ui.view))
            M.ui.view = 'overview';
        M.render();
        paint();
    });
    const again = () => { scale = null; M.render(); paint(); };
    window.addEventListener('hemi-geography-changed', again);
    window.addEventListener('hemi-world-map-changed', again);
    const attach = () => window.HemiWorldMap?.attach?.(board, 'geography');
    if (window.HemiWorldMap)
        attach();
    else
        window.addEventListener('load', attach, { once: true });
    // ---- 시나리오 조건 · 효과 ----
    const byName = (v) => rows().find((r) => nameOf(String(r.id)) === String(v || '').trim() || String(r.id) === String(v || ''));
    // 이름이나 ID로 행정구역 · 프로빈스를 찾는다
    const keysOf = (v) => {
        const a = A(), t = String(v || '').trim();
        if (!a || !t)
            return [];
        if (a.resolve(t))
            return [a.resolve(t)];
        const u = a.unit(t) || a.units().find((x) => x.name === t || Object.values(x.names || {}).includes(t));
        if (u)
            return a.unitKeys(u.id);
        return a.keys().filter((k) => a.name(k) === t || Object.values(a.record(k).names || {}).includes(t));
    };
    P.rule('geography', {
        cond: {
            geo_hold: (v) => {
                const a = A(), l = keysOf(v.place), id = byName(v.name)?.id, get = v.of === 'legal' ? a?.owner : a?.controller;
                return P.cmp(l.length && id != null ? (100 * l.filter((k) => get(k) === String(id)).length) / l.length : 0, v);
            },
            geo_parts: (v) => { const id = byName(v.name)?.id; return P.cmp(A() && id != null ? N().territory(String(id), 'controller').length : 0, v); },
        },
        eff: {
            geo_give: (v) => { const l = keysOf(v.place), r = byName(v.name); if (l.length && r)
                B.edit({ do: v.of === 'occupy' ? 'occupy' : 'transfer', keys: l, to: String(r.id) }, { source: 'script' }); },
            geo_free: (v) => { const l = keysOf(v.place); if (l.length)
                B.edit({ do: 'occupy', keys: l, to: '' }, { source: 'script' }); },
        },
    });
    P.css('#contentGeography .nw-btn { flex-shrink: 0; white-space: nowrap; } #contentGeography .pp-hist { grid-template-columns: 100px minmax(0, 1fr) auto; } #contentGeography .pvk-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } .gg-layer { pointer-events: none; } .gg-pick > * { fill: none; stroke: #ffd166; stroke-width: 2px; vector-effect: non-scaling-stroke; } .gg-pick > .main { stroke: #fff; stroke-width: 3px; }' +
        '.gg-link { stroke: #ffd166; } .gg-link.shut, .gg-link.barrier { stroke: #e5484d; } .gg-link.sea, .gg-link.ferry, .gg-link.canal { stroke: #8fd3ff; } .gg-route { fill: none; stroke: #fff; stroke-linejoin: round; paint-order: stroke; } .gg-seat { fill: #fff; stroke: #111; }' +
        '.gg-list { display: flex; flex-wrap: wrap; gap: 4px 10px; max-height: 180px; overflow-y: auto; scrollbar-gutter: stable; } .gg-id { display: inline-block; width: 18px; height: 18px; border: 1px solid var(--pv-line); } .gg-code { overflow-wrap: anywhere; min-width: 0; }' +
        '.gg-preview { width: 100%; height: 130px; border: 1px solid var(--pv-line); background: var(--pv-soft); } .gg-preview path { fill: var(--pv-dim); fill-opacity: .35; stroke: var(--pv-text); } .gg-preview line { stroke: #e5484d; stroke-width: 2px; stroke-dasharray: 6 4; }');
    M.api = { board, keysOf, cutLine, run };
})();
