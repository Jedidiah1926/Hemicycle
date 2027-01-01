// 공간 엔진(HemiElection.geography)과 게임 사이의 다리. 화면은 그리지 않는다.
//   원본이 이미 있는 값은 그곳에 둔다 — 영토 owners · 권역/주/지형 provinceGeography(js/world-map.js), 경제권 economicRegions, 지역 자료 zoneEconomy(js/econ-zones.js),
//   전쟁의 점령 control(js/features/war.js), 선거구 획정안(js/features/districting.js). 엔진은 그 값을 읽어 와 한 모델로 보여 주고, 고칠 때는 그곳에 되돌려 적는다.
//   엔진만 아는 값(행정 체계 · 겹치는 구획 · 연결 · 청구권 · 역사 …)은 worldMap.extra.geography에 저장한다. 아무것도 고치지 않은 세이브에는 칸을 만들지 않는다.
// 규격: docs/geography/GEOGRAPHY_API.md
(function () {
    'use strict';
    type Geo = typeof import('../src/core/geography');
    type Atlas = import('../src/core/geography').Atlas;
    type Network = import('../src/core/geography').Network;
    type Command = import('../src/core/geography').Command;
    type Meta = import('../src/core/geography').Meta;
    type Result = import('../src/core/geography').Result;
    type GeoEvent = import('../src/core/geography').GeoEvent;
    type Shape = import('../src/core/geography').Shape;
    type Rec = import('../src/core/geography').ProvinceRecord;
    type Field = import('../src/core/geography').Field;
    type Table<T = string> = Record<string, T>;
    interface Preset { district: { svgMap: { viewBox: string; shapes: Shape[] }; names?: { house?: Table } }; regions?: { districtRegionMap?: { house?: Table<unknown> } } }
    interface MapState { preset: Preset; owners: Table; extra?: Table<unknown> }
    interface Info { dist: string; pop: number | null; gdp: number | null; ind: number[] | null; infra: number; d: unknown }
    interface War { on: boolean; state: { control: Table } | null; remap(merged: Table, split: Table): void; hold(rows: [string, string][]): void }
    interface Game {
        HemiElection: { geography: Geo };
        HemiCalendar: { dayOfKey(key: string): number };
        HemiNews?: { util: { today(): { key: string } | null } };
        HemiHistory?: { ranking?: { rows?: { id: unknown }[] } };
        HemiWorldMap?: {
            state: MapState | null; busy: boolean; economic: { zones: { id: string; name: string; abbr: string; color: string }[]; regions: Table };
            province(key: string): { region: string; state: string; terrain: string; elevation: number | null; terrainColor: string };
            applyOwners(rows: { key: string; to: string }[], source: string): number;
            applyProvinces(rows: [string, object][]): void;
            applyShapes(next: { shapes: Shape[]; names: Table; owners: Table; zones: Table; areas: Table<unknown> }): void;
            save(): void;
        };
        HemiEconZones?: { revision: string; state: { data: Table<object> }; rows(): Map<string, Info>; write(rows: [string, object | null][]): void };
        HemiElectoral?: { anchor(ch: string, key: string): string; name(ch: string, key: string): string };
        HemiWar?: War;
        simState?: { districtNames?: Table<Table> };
        HemiGeography?: unknown;
    }
    const game = window as unknown as Game;
    const G = game.HemiElection.geography;
    const MAP: Field[] = ['terrain', 'terrainColor', 'elevation'];
    const LINKED: Partial<Record<Field, true>> = { population: true, output: true, industry: true };
    let map: MapState | null = null,
        shapes: Shape[] | null = null,
        atlas: Atlas | null = null,
        network: Network | null = null,
        kept = false, // 저장할 것이 생겼는가
        stored = -1,
        stale = { provinces: false },
        fresh = false,
        economy = '',
        pulling = false,
        pushing = false;
    const listeners = new Set<(e: GeoEvent) => void>();
    const day = (): number | null => {
        const t = game.HemiNews?.util.today();
        return t ? game.HemiCalendar.dayOfKey(t.key) : null;
    };
    const slug = (s: string) => {
        let h = 2166136261;
        for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
        return 'd' + (h >>> 0).toString(36) + s.length.toString(36);
    };
    let table: Map<string, Info> | null = null;
    const info = (key: string) => (table ??= game.HemiEconZones?.rows() ?? new Map<string, Info>()).get(key) || null;
    const note = (key: string) => (atlas?.shape(key)?.province || {}) as Table<unknown>;
    const numeric = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
    /** 지역구와 이어진 우리 땅은 지역구 자료가, 경제권 자료가 있는 곳은 그 자료가 먼저다. 전쟁 화면이 도형에 적어 둔 값이 있으면 그것이 원본이고, 여기서 고치면 그 칸도 함께 고친다 */
    const external: { [K in Field]?: (key: string) => Rec[K] | null | undefined } = {
        population: (k) => info(k)?.pop ?? numeric(note(k).people),
        output: (k) => info(k)?.gdp,
        industry: (k) => {
            const i = info(k)?.ind;
            return i && i.length === 3 ? { agri: i[0], manuf: i[1], service: i[2] } : null;
        },
        infra: (k) => { const i = info(k); return i?.d ? i.infra : numeric(note(k).infra); },
        coast: (k) => (typeof note(k).coast === 'boolean' ? (note(k).coast as boolean) : null),
        transport: (k) => { const p = numeric(note(k).port); return p == null ? null : { ...atlas!.record(k).transport, port: Math.round(p) }; },
    };
    const box = (S: MapState) => S.preset.district.svgMap.viewBox.trim().split(/[\s,]+/).map(Number);
    function open(S: MapState, renamed?: Map<string, string>) {
        map = S;
        shapes = S.preset.district.svgMap.shapes;
        const known = (id: string) => !!game.HemiHistory?.ranking?.rows?.some((r) => String(r.id) === id);
        atlas = G.createAtlas({
            shapes, viewBox: box(S), owners: renamed ? {} : S.owners, saved: S.extra?.geography, external, elsewhere: MAP, country: known,
            names: (k) => map?.preset.district.names?.house?.[k] || '',
            fixed: (f, k) => !!LINKED[f] && !!info(k)?.dist,
            managed: (f) => f.startsWith('zone/ext.'),
        });
        kept = !!S.extra?.geography;
        stored = -1;
        if (renamed) atlas.renameCountries(renamed);
        network = G.createNetwork(atlas);
        past.length = future.length = 0;
        atlas.subscribe(push);
        stale.provinces = true;
        pulling = true;
        try {
            atlas.quietly(() => { atlas!.sync([{ facet: 'owner', values: S.owners }]); pull('map', false, true); });
        } finally { pulling = false; }
    }
    /** 다른 기능이 바꾼 값을 받아들인다. 사람이 칠한 것과 지도 파일은 역사에 적지 않고, 게임이 바꾼 것은 적는다 */
    function pull(source: string, record: boolean, first = false) {
        const a = atlas!, W = game.HemiWorldMap!, meta: Meta = { source, record, day: record ? day() : null };
        let moved = false;
        if (!W.busy && !first && a.sync([{ facet: 'owner', values: map!.owners }], meta)) { moved = true; kept ||= record; }
        if (stale.provinces) {
            stale.provinces = false;
            const rows = a.keys().map((k) => [k, W.province(k)] as const);
            a.syncRecords(rows.map(([k, v]) => [k, { ...(v.terrain ? { terrain: v.terrain } : {}), ...(v.terrainColor ? { terrainColor: v.terrainColor } : {}), ...(v.elevation == null ? {} : { elevation: v.elevation }) }]), MAP);
            if (a.adopt(rows)) moved = true;
        }
        const E = W.economic;
        if (E.zones.length) a.syncLayer({ id: 'ext.economic', kind: 'economic', name: i18n('sim.sidenav.2'), zones: E.zones.map((z) => ({ id: z.id, name: z.name || z.abbr || z.id, color: z.color })), of: E.regions });
        else a.dropLayer('ext.economic');
        const now = game.HemiEconZones?.revision ?? '';
        if (now !== economy) { economy = now; a.touch('records'); }
        electoral(a);
        const war = game.HemiWar;
        if (war?.on && war.state) {
            // 전쟁이 켜져 있으면 점령의 원본은 전쟁이다
            if (a.sync([{ facet: 'occupier', values: war.state.control }], { source: 'war', day: day(), record: !first }) && !first) moved = kept = true;
        }
        if (moved && !first) past.length = future.length = 0;
    }
    /** 지역구와 이어진 구역에는 지금의 선거구가 보인다 */
    function electoral(a: Atlas) {
        const E = game.HemiElectoral, units = a.keys().flatMap((k) => { const d = info(k)?.dist; return d ? [[k, d] as const] : []; });
        for (const ch of ['house']) {
            const id = 'ext.electoral.' + ch;
            if (!E || !units.length) { a.dropLayer(id); continue; }
            const zones = new Map<string, { id: string; name: string }>(), of: Table = {};
            for (const [k, d] of units) {
                const at = E.anchor(ch, d), z = slug(at);
                of[k] = z;
                if (!zones.has(z)) zones.set(z, { id: z, name: E.name(ch, d) || game.simState?.districtNames?.[ch]?.[at] || at });
            }
            a.syncLayer({ id, kind: 'electoral', name: i18n('pv.geography.extElectoral'), zones: [...zones.values()], of });
        }
    }
    function current(): Atlas | null {
        const S = game.HemiWorldMap?.state || null;
        if (!S) { map = shapes = atlas = network = null; return null; }
        if (pulling || pushing) return atlas;
        if (S !== map || S.preset.district.svgMap.shapes !== shapes) { open(S); fresh = false; }
        if (!fresh) {
            // 한 번의 처리 안에서는 한 번만 견준다
            fresh = true;
            table = null;
            queueMicrotask(() => { fresh = false; table = null; });
            pulling = true;
            try { pull('game', true); } finally { pulling = false; }
        }
        return atlas;
    }

    // ----- 되돌려 적기 -----
    function push(e: GeoEvent) {
        const a = atlas!, W = game.HemiWorldMap!;
        if (!pulling) {
            pushing = true;
            try {
                const s = e.structure, source = e.source === 'edit' ? 'manual' : 'script';
                if (s) reshape(e);
                else {
                    const own = e.changes.filter((c) => c.facet === 'owner');
                    if (own.length) W.applyOwners(own.map((c) => ({ key: c.key, to: c.to })), source);
                }
                const places = e.changes.some((c) => c.facet === 'admin' || c.facet === 'parent') || e.definitions.some((d) => d === 'units' || d === 'levels');
                if (!s) noteBack(a, e.records);
                provinces(a, places ? a.keys() : s ? [...s.reshaped] : e.records, e.records);
                if (!s) economyRows(a, e.records);
                const held = e.changes.filter((c) => c.facet === 'occupier').map((c): [string, string] => [c.key, c.to]);
                if (held.length && game.HemiWar?.on) game.HemiWar.hold(held);
                kept = true;
                W.save();
            } finally { pushing = false; fresh = false; table = null; }
        }
        for (const f of [...listeners]) { try { f(e); } catch (x) { console.error('[geography]', x); } }
        window.dispatchEvent(new CustomEvent('hemi-geography-changed', { detail: e }));
    }
    let asked: Command[] = [];
    /** 전쟁 화면이 도형에 적어 둔 값을 고쳤으면 그 칸도 고친다. 묻지 않은 값은 건드리지 않는다 */
    function noteBack(a: Atlas, keys: string[]) {
        const want = new Map<string, Set<Field>>(), add = (k: string, f: Field) => { const s = want.get(k); if (s) s.add(f); else want.set(k, new Set([f])); };
        for (const c of asked) {
            if (c.do === 'record') for (const k of c.keys) for (const f of Object.keys(c.patch) as Field[]) add(a.resolve(k) ?? k, f);
            else if (c.do === 'migrate') { add(c.from, 'population'); add(c.to, 'population'); }
        }
        for (const k of keys) {
            const sh = a.shape(k), p = sh?.province as Table<unknown> | undefined, f = want.get(k);
            if (!sh || !p || !f) continue;
            const r = a.record(k), next: Table<unknown> = { ...p }, put = (name: string, v: unknown) => { if (!(name in next)) return; if (v === undefined) delete next[name]; else next[name] = v; };
            if (f.has('population')) put('people', r.population);
            if (f.has('infra')) put('infra', r.infra);
            if (f.has('coast')) put('coast', r.coast);
            if (f.has('transport')) put('port', r.transport?.port);
            sh.province = next;
        }
    }
    /** 이 지도의 권역 · 주 이름과 지형은 지도 편집기가 읽는 칸에도 같은 값으로 둔다 */
    function provinces(a: Atlas, keys: string[], records: string[]) {
        const W = game.HemiWorldMap!, levels = new Set(a.doc.levels.map((l) => l.id)), touched = new Set(records), rows: [string, object][] = [];
        for (const k of keys) {
            const was = W.province(k), p = a.projection(k), r = a.record(k), next: Table<unknown> = {};
            if (levels.has('region') && p.region !== was.region) next.region = p.region;
            if (levels.has('state') && p.state !== was.state) next.state = p.state;
            if (touched.has(k)) {
                if ((r.terrain || '') !== was.terrain) next.terrain = r.terrain || '';
                if ((r.terrainColor || '') !== was.terrainColor) next.terrainColor = r.terrainColor || '';
                if ((r.elevation ?? null) !== was.elevation) next.elevation = r.elevation ?? null;
            }
            if (Object.keys(next).length) rows.push([k, next]);
        }
        W.applyProvinces(rows);
    }
    /** 경제권 자료가 있는 구역은 그 칸에도 적는다. 없는 구역에는 새로 만들지 않는다 */
    function economyRows(a: Atlas, keys: string[]) {
        const Z = game.HemiEconZones;
        if (!Z) return;
        const rows = keys.filter((k) => Z.state.data[k]).map((k): [string, object] => {
            const r = a.record(k);
            return [k, { ...(r.population === undefined ? {} : { pop: r.population }), ...(r.output === undefined ? {} : { gdp: r.output }), ...(r.industry ? { ind: [r.industry.agri, r.industry.manuf, r.industry.service] } : {}), ...(r.infra === undefined ? {} : { infra: r.infra }) }];
        });
        if (rows.length) Z.write(rows);
    }
    function reshape(e: GeoEvent) {
        const a = atlas!, s = e.structure!, W = game.HemiWorldMap!, Z = game.HemiEconZones, S = map!, D = S.preset.district;
        // 전쟁 화면이 도형에 적어 둔 값도 함께 나누고 합친다
        const notes = new Map(shapes!.map((x) => [x.key, x.province as Table<unknown> | undefined])), to = (k: string) => s.successor[k] ?? k;
        for (const [k, from] of Object.entries(s.parent)) {
            const sh = a.shape(k)!, p = notes.get(from);
            if (!p) continue;
            const people = numeric(p.people), { city: _c, port: _p, ...rest } = p;
            sh.province = { ...structuredClone(rest), ...(people == null ? {} : { people: Math.round(people * s.share[k]) }) };
            a.shape(from)!.province = { ...structuredClone(p), ...(people == null ? {} : { people: people - Math.round(people * s.share[k]) }) };
        }
        const gone = new Map<string, string[]>();
        for (const [k, v] of Object.entries(s.successor)) gone.set(v, [...(gone.get(v) ?? []), k]);
        for (const [into, list] of gone) {
            const all = [into, ...list].map((k) => notes.get(k)).filter((p): p is Table<unknown> => !!p), sh = a.shape(into)!;
            if (!all.length) continue;
            const most = (f: string) => { const v = all.map((p) => numeric(p[f])).filter((x): x is number => x != null); return v.length ? { [f]: Math.max(...v) } : {}; }, people = all.map((p) => numeric(p.people)).filter((x): x is number => x != null);
            sh.province = { ...structuredClone(notes.get(into) ?? {}), ...most('city'), ...most('port'), ...(people.length ? { people: people.reduce((x, y) => x + y, 0) } : {}) };
        }
        if (gone.size) for (const sh of a.shapes()) {
            const p = sh.province as Table<unknown> | undefined;
            for (const f of ['land', 'sea', 'cut']) if (Array.isArray(p?.[f]) && p![f].some((k) => s.successor[k as string])) p![f] = [...new Set((p![f] as string[]).map(to))].filter((k) => k !== sh.key);
        }
        game.HemiWar?.remap(s.successor, s.parent);
        const names: Table = { ...D.names?.house }, zones: Table = { ...W.economic.regions }, areas: Table<unknown> = { ...S.preset.regions?.districtRegionMap?.house };
        for (const k of s.added) { names[k] = a.name(k); zones[k] = zones[s.parent[k]]; areas[k] = areas[s.parent[k]]; }
        for (const k of s.reshaped) { names[k] = a.name(k); if (a.layer('ext.economic')) zones[k] = a.zones(k, 'ext.economic')[0]?.[0] ?? ''; }
        const rows: [string, object | null][] = [];
        if (Z) {
            for (const [k, from] of Object.entries(s.parent)) {
                const d = Z.state.data[from] as { pop: number | null; gdp: number | null } | undefined;
                if (!d) continue;
                const pop = d.pop == null ? null : Math.round(d.pop * s.share[k]), gdp = d.gdp == null ? null : d.gdp * s.share[k];
                rows.push([k, { ...structuredClone(d), link: '', pop, gdp }], [from, { pop: d.pop == null ? null : d.pop - pop!, gdp: d.gdp == null ? null : d.gdp - gdp! }]);
            }
            for (const [into, list] of gone) if ([into, ...list].some((k) => Z.state.data[k])) {
                const r = a.record(into);
                rows.push([into, { pop: r.population ?? null, gdp: r.output ?? null, ind: r.industry ? [r.industry.agri, r.industry.manuf, r.industry.service] : null, infra: r.infra ?? 50 }], ...list.map((k): [string, null] => [k, null]));
            }
        }
        shapes = a.shapes();
        W.applyShapes({ shapes, names, owners: owners(a), zones, areas });
        if (rows.length) Z!.write(rows);
    }
    const owners = (a: Atlas): Table => Object.fromEntries(a.keys().flatMap((k) => (a.owner(k) ? [[k, a.owner(k)]] : [])));

    // ----- 실행 취소 -----
    interface Memo { shapes: Shape[]; names: Table; owners: Table; zones: Table; areas: Table<unknown>; extra: string; data: string; kept: boolean; day: number | null }
    const past: Memo[] = [], future: Memo[] = [];
    const memo = (): Memo => {
        const S = map!, E = game.HemiWorldMap!.economic;
        const doc = atlas!.save(), { geography: _g, ...rest } = S.extra ?? {};
        return { shapes: shapes!.map((s) => ({ ...s, ...(s.province ? { province: structuredClone(s.province) } : {}) })), names: { ...S.preset.district.names?.house }, owners: { ...S.owners }, zones: { ...E.regions }, areas: { ...S.preset.regions?.districtRegionMap?.house }, extra: JSON.stringify({ ...rest, ...(doc ? { geography: doc } : {}) }), data: JSON.stringify(game.HemiEconZones?.state.data ?? {}), kept, day: day() };
    };
    /** 날짜가 지난 뒤에는 되돌리지 않는다. 그사이 게임이 바꾼 것까지 사라지기 때문이다 */
    const ready = (list: Memo[]) => list.length > 0 && list[list.length - 1].day === day();
    function restore(from: Memo[], to: Memo[]) {
        if (!current() || !ready(from)) return false;
        const m = from.pop()!, S = map!, W = game.HemiWorldMap!, Z = game.HemiEconZones, war = game.HemiWar, keep = { past: [...past], future: [...future] };
        (to === past ? keep.past : keep.future).push(memo());
        const extra = JSON.parse(m.extra) as Table<unknown>;
        if (Object.keys(extra).length) S.extra = extra; else delete S.extra;
        pushing = true;
        try {
            W.applyShapes(m);
            if (Z) {
                const was = JSON.parse(m.data) as Table<object>;
                const rows = [...Object.entries(was), ...Object.keys(Z.state.data).filter((k) => !was[k]).map((k): [string, null] => [k, null])];
                if (rows.length) Z.write(rows);
            }
            if (war?.on && war.state) {
                const held = war.state.control, want = ((extra.geography as { occupier?: Table } | undefined)?.occupier ?? {}) as Table;
                const back = [...new Set([...Object.keys(held), ...Object.keys(want)])].filter((k) => (held[k] ?? '') !== (want[k] ?? '')).map((k): [string, string] => [k, want[k] ?? '']);
                if (back.length) war.hold(back);
            }
            table = null;
            open(S);
            kept = m.kept;
        } finally { pushing = false; }
        past.push(...keep.past); future.push(...keep.future);
        W.save();
        window.dispatchEvent(new CustomEvent('hemi-geography-changed', { detail: null }));
        return true;
    }

    /** 공간 데이터를 고치는 하나뿐인 길. 성공하면 원본을 가진 기능에도 적고 저장을 예약한다 */
    function edit(commands: Command | Command[], meta: Meta = {}): Result {
        const a = current();
        if (!a) return { ok: false, code: 'empty', at: 'map' };
        const list = Array.isArray(commands) ? commands : [commands], shaped = list.find((c) => c.do === 'split' || c.do === 'merge');
        if (shaped) {
            // 지역구와 이어진 땅은 지역구 지도에서 나누고 합친다. 여기서 나누면 지역구의 인구가 두 번 세어진다
            const keys = shaped.do === 'split' ? [shaped.key] : shaped.do === 'merge' ? [shaped.into, ...shaped.keys] : [], linked = keys.find((k) => info(k)?.dist);
            if (linked) return { ok: false, code: 'managed', at: linked };
        }
        const before = meta.source ? null : memo();
        asked = list;
        const r = a.edit(list, { day: day(), ...meta });
        asked = [];
        if (!r.ok) return r;
        if (!before || (shaped && game.HemiWar?.on && game.HemiWar.state)) past.length = future.length = 0;
        else { past.push(before); if (past.length > 20) past.shift(); future.length = 0; }
        return r;
    }
    const noted = (r: Result) => { if (r.ok) { kept = true; past.length = future.length = 0; game.HemiWorldMap!.save(); window.dispatchEvent(new CustomEvent('hemi-geography-changed', { detail: r.event })); } return r; };
    // 붙잡는 단계에서 먼저 받아, 다른 듣는 쪽이 읽기 전에 누가 바꿨는지 안다
    window.addEventListener('hemi-world-map-changed', (x) => {
        const d = (x as CustomEvent).detail as { source: string; layer: string } | null;
        if (pushing || pulling || !atlas || d?.layer !== 'owners' || game.HemiWorldMap?.state !== map) return;
        pulling = true;
        try { pull(d.source, d.source === 'war' || d.source === 'script'); } finally { pulling = false; }
    }, true);

    const api = {
        /** 지금 지도의 공간 모델. 지도가 없으면 null */
        get atlas() { return current(); },
        get network() { return current() ? network : null; },
        edit,
        undo: () => restore(past, future),
        redo: () => restore(future, past),
        get canUndo() { return ready(past); },
        get canRedo() { return ready(future); },
        recall: (e: Parameters<Atlas['recall']>[0]) => { const a = current(); return a ? noted(a.recall(e)) : ({ ok: false, code: 'empty', at: 'map' } as Result); },
        forget: (id: string) => { const a = current(); return a ? noted(a.forget(id)) : ({ ok: false, code: 'empty', at: 'map' } as Result); },
        subscribe(f: (e: GeoEvent) => void) { listeners.add(f); return () => { listeners.delete(f); }; },
        day,
        /** 이어진 우리나라 지역구. 없으면 '' */
        district: (key: string) => info(key)?.dist || '',
        /** 지역구끼리 잇는 다리 · 해협 · 배편. 선거구 획정이 이어진 땅으로 본다 */
        bridges(): [string, string][] {
            const a = current();
            return a ? a.links().filter((l) => l.open && !['barrier', 'sea', 'canal'].includes(l.kind)).flatMap((l): [string, string][] => { const p = info(l.a)?.dist, q = info(l.b)?.dist; return p && q && p !== q ? [[p, q]] : []; }) : [];
        },
        /** 땅은 떨어져 있지만 다리 · 해협 · 길로 이어진 나라들 */
        crossings(): [string, string][] {
            const a = current();
            return a ? a.links().filter((l) => l.open && ['bridge', 'tunnel', 'strait', 'road', 'rail', 'ferry'].includes(l.kind)).flatMap((l): [string, string][] => { const p = a.owner(l.a), q = a.owner(l.b); return p && q && p !== q ? [[p, q]] : []; }) : [];
        },
        /** 전쟁 지도에 더할 값. 전쟁 화면에서 직접 적은 값이 먼저다 */
        terrain(key: string): Table<unknown> {
            const a = current(), out: Table<unknown> = {};
            if (!a || !kept) return out;
            const r = a.record(key), links = a.links();
            if (r.infra !== undefined) out.infra = r.infra;
            if (r.coast !== undefined) out.coast = r.coast;
            if (r.transport?.port !== undefined) out.port = Math.min(3, r.transport.port);
            if (r.population !== undefined) out.people = r.population;
            for (const l of links) {
                if (l.a !== key || !l.open) continue;
                const f = l.kind === 'barrier' ? 'cut' : l.kind === 'sea' || l.kind === 'ferry' || l.kind === 'canal' ? 'sea' : 'land';
                out[f] = [...((out[f] as string[]) ?? []), l.b];
            }
            return out;
        },
        /** 지도 쪽 원본이 바뀌었다 — provinces 지도 편집 칸 · notes 전쟁 화면이 도형에 적은 값 */
        touch(what: 'provinces' | 'notes') { if (what === 'provinces') stale.provinces = true; else atlas?.touch('records'); fresh = false; },
        imported(renamed: Map<string, string>) { const S = game.HemiWorldMap?.state ?? null; if (S) open(S, new Map([...renamed].filter(([a, b]) => a !== b))); },
        /** 세이브 · 지도 파일을 쓰기 직전 */
        store() {
            const a = current(), S = map;
            if (!a || !S || !kept || a.newer || stored === a.revision) return;
            stored = a.revision;
            const doc = a.save();
            if (doc) (S.extra ??= {}).geography = doc;
            else if (S.extra) { delete S.extra.geography; if (!Object.keys(S.extra).length) delete S.extra; }
        },
    };
    game.HemiGeography = api;
})();
