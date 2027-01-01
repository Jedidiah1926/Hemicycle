// Generated from frontend/screens/map-view.jsx by npm run build.
// ===== 지도 그리기 연결 =====
// 세계 지도(js/world-map.js)와 그리기 엔진(js/map-engine.js)을 잇는다. 지도 자료는 세계 지도가 갖고, 여기서는 색 · 소속 · 카메라만 넘긴다.
//   그리기 설정은 이 컴퓨터의 화면 설정이라 세이브에 넣지 않는다 (localStorage 'hemiMapView'). 시뮬레이션은 이 파일을 읽지 않는다.
(function () {
    'use strict';
    const C = window.HemiCartography;
    if (!C)
        return;
    const KEY = 'hemiMapView', ENGINES = ['auto', 'webgl', 'canvas', 'svg'], BLANK = '#35404b';
    const prefs = { version: 1, engine: 'auto', quality: 'mid', everywhere: { relief: false, labels: false }, setup: C.freshSetup(), saved: [] };
    (function load() {
        try {
            const v = JSON.parse(localStorage.getItem(KEY) || 'null');
            if (!v || typeof v !== 'object')
                return;
            if (ENGINES.includes(v.engine))
                prefs.engine = v.engine;
            if (C.QUALITIES.includes(v.quality))
                prefs.quality = v.quality;
            for (const k of ['relief', 'labels'])
                prefs.everywhere[k] = v.everywhere?.[k] === true;
            prefs.setup = C.readSetup(v.setup);
            prefs.saved = (Array.isArray(v.saved) ? v.saved : []).slice(0, 40).filter((s) => s && typeof s.name === 'string' && s.name.trim()).map((s) => ({ name: s.name.slice(0, 60), setup: C.readSetup(s.setup) }));
        }
        catch (e) {
            /* 읽을 수 없는 설정은 처음 값으로 둔다 */
        }
    })();
    function store() {
        try {
            localStorage.setItem(KEY, JSON.stringify(prefs));
        }
        catch (e) {
            /* 저장할 수 없는 환경에서는 이번 실행 동안만 쓴다 */
        }
    }
    let host = null, // 세계 지도가 넘긴 것: viewport · svg · rebuild()
    view = null, failed = '', // 안전한 방식으로 바뀐 까닭: '' | 'lost' | 'error' | 'none'
    open = null, // { shapes, viewBox }
    live = false, // 그림이 준비되어 SVG 도형을 투명하게 둔다
    base = new Uint8Array(0), facets = new Uint16Array(0), owners = [], ids = new Map(), changed = new Set(), every = true, joined = true, revision = 0, queued = 0, scene = null, // 지도 표현 화면이 그리는 것을 통째로 맡는다
    height = null, // 불러온 고도 격자
    raised = null, // 엔진에 보낸 고도
    camera = null, waiting = [];
    const mode = () => (prefs.engine === 'svg' ? 'svg' : prefs.engine);
    const dark = () => document.documentElement.getAttribute('data-theme-mode') !== 'light';
    const active = () => !!view;
    function setLive(v) {
        live = v;
        host.svg.classList.toggle('gr-on', v);
        host.viewport.classList.toggle('gr-wait', !!open && active() && !v);
        if (v) {
            const l = waiting;
            waiting = [];
            view.settled().then(() => l.forEach((f) => f()));
        }
    }
    const release = () => { const l = waiting; waiting = []; l.forEach((f) => f()); };
    function start() {
        if (mode() === 'svg' || view)
            return;
        try {
            view = C.createView(host.viewport, {
                engine: prefs.engine,
                onReady() { flush(); setLive(true); tell(); },
                onEngine(e, why) { failed = why; raised = null; every = joined = true; ask(); tell(); },
            });
        }
        catch (e) {
            view = null;
            failed = 'none';
            console.error('[map]', e);
        }
    }
    function stop() {
        view?.dispose();
        view = null;
        raised = null;
        setLive(false);
        release();
    }
    const tell = () => window.dispatchEvent(new CustomEvent('hemi-map-view', { detail: { engine: api.engine, why: failed } }));
    // ----- 지도 -----
    function load(shapes, viewBox) {
        open = shapes ? { shapes, viewBox } : null;
        const n = shapes?.length || 0;
        base = new Uint8Array(n * 8);
        facets = new Uint16Array(n * 4);
        owners = Array(n);
        ids = new Map([['', 0]]);
        changed.clear();
        every = joined = true;
        height = raised = null;
        if (!view)
            return release();
        setLive(false);
        view.setMap(shapes, viewBox);
        if (camera && shapes)
            view.setCamera(camera.x, camera.y, camera.zoom);
        if (!shapes)
            release();
        else
            ask();
    }
    const colors = new Map();
    const rgb = (c) => { let v = colors.get(c); if (!v) {
        if (colors.size > 5000)
            colors.clear();
        colors.set(c, (v = C.parseColor(c)));
    } return v; };
    const idOf = (s) => { let i = ids.get(s); if (i === undefined)
        ids.set(s, (i = Math.min(65535, ids.size))); return i; };
    /** 프로빈스 하나의 색과 소속(나라 · 경제권). 그대로면 아무것도 하지 않는다 */
    function paint(i, color, owner, zone) {
        const p = i * 8, c = rgb(color || BLANK);
        if (!base[p + 3] || base[p] !== c[0] || base[p + 1] !== c[1] || base[p + 2] !== c[2]) {
            base[p] = c[0];
            base[p + 1] = c[1];
            base[p + 2] = c[2];
            base[p + 3] = 255;
            changed.add(i);
            ask();
        }
        const f = i * 4, a = idOf(owner || ''), b = zone ? idOf('z/' + zone) : 0;
        if (facets[f] !== a || facets[f + 3] !== b) {
            facets[f] = a;
            facets[f + 3] = b;
            changed.add(i);
            joined = true;
            ask();
        }
    }
    function ask() {
        if (!queued && view && open)
            queued = requestAnimationFrame(() => { queued = 0; flush(); });
    }
    function flush() {
        if (!view || !open)
            return;
        if (scene) {
            if (!every && !changed.size && !joined)
                return;
            const s = scene(every);
            every = joined = false;
            changed.clear();
            if (s)
                show(s.style, s.facets, s.changed, s.labels);
            return;
        }
        if (!every && !changed.size)
            return;
        const extra = prefs.everywhere.relief && prefs.quality !== 'low', l = prefs.everywhere.labels && api.labels ? api.labels() : { list: [] };
        const style = {
            sheets: [{ kind: 'fill', id: 'base', paint: base.slice(), revision: ++revision }, ...(extra ? [{ kind: 'relief', opacity: 0.55 }] : [])],
            lines: C.lineStyles({ dark: false, emphasis: '', show: { zone: host.zones() } }),
            light: { azimuth: 315, altitude: 45, exaggerate: 1 }, tilt: 0, shadows: false, detail: true,
        };
        const all = every;
        every = false;
        show(style, all || joined ? facets.slice() : null, all ? undefined : [...changed], l);
        joined = false;
        changed.clear();
    }
    function show(style, belongs, only, labels) {
        if (style.tilt || style.sheets.some((s) => ['relief', 'contour', 'ground'].includes(s.kind)))
            raise();
        host.svg.classList.toggle('gr-tilt', api.tilted = style.tilt > 0 && view.engine === 'webgl');
        view.setStyle(style, belongs, only);
        if (labels)
            view.setLabels(labels.list, labels.look);
    }
    /** 고도 면이 필요할 때만 만든다. 지도에 고도 격자가 있으면 그것을, 없으면 프로빈스 고도를 쓴다 */
    function raise() {
        const grid = height || api.grid?.() || null;
        if (grid) {
            if (raised !== grid) {
                raised = grid;
                view.setElevation(null, grid);
            }
            return;
        }
        const v = api.elevation?.();
        if (!v) {
            if (raised) {
                raised = null;
                view.setElevation(null);
            }
            return;
        }
        if (raised && raised.length === v.length && raised.every((x, i) => x === v[i] || (x !== x && v[i] !== v[i])))
            return;
        raised = v;
        view.setElevation(v);
    }
    const api = (window.HemiMapView = {
        prefs, store, tilted: false, labels: null, elevation: null, grid: null,
        get engine() { return view ? view.engine : 'svg'; },
        /** 그래픽 장치 이름 · 소프트웨어 렌더러인지 · 바뀐 까닭 */
        get device() { return { ...(view?.probe || {}), why: failed }; },
        get drawing() { return active(); },
        get live() { return live; },
        get view() { return view; },
        dark,
        setEngine(e) {
            if (!ENGINES.includes(e) || e === prefs.engine)
                return;
            prefs.engine = e;
            failed = '';
            store();
            if (!host)
                return;
            if (e === 'svg')
                stop();
            else if (view) {
                setLive(false);
                raised = null;
                every = joined = true;
                const was = view.engine;
                view.setEngine(e);
                if (view.engine === was)
                    setLive(true);
                ask();
            }
            else {
                start();
                if (open && view) {
                    view.setMap(open.shapes, open.viewBox);
                    if (camera)
                        view.setCamera(camera.x, camera.y, camera.zoom);
                }
            }
            every = joined = true;
            host.rebuild();
            ask();
            tell();
        },
        mount(o) { host = o; start(); },
        load, paint,
        camera(x, y, zoom) { camera = { x, y, zoom }; view?.setCamera(x, y, zoom); },
        /** 화면 좌표의 프로빈스 번호 (없으면 -1) */
        pick(x, y) { if (!view)
            return -1; const r = host.viewport.getBoundingClientRect(); return view.pick(x - r.left - host.viewport.clientLeft, y - r.top - host.viewport.clientTop); },
        /** 다른 화면이 그리는 것을 맡는다. null이면 세계 지도의 색으로 돌아간다 */
        present(f) { if (scene === f)
            return; scene = f; every = joined = true; ask(); },
        refresh() { every = joined = true; ask(); },
        /** 고도 격자를 직접 준다: { width, height, data: Float32Array(미터, 모르면 NaN), box: 원점을 뺀 지도 좌표, source } */
        setHeight(h) { height = h; every = true; ask(); },
        /** 지금 지도가 선명하게 그려지면 끝난다 */
        ready() { if (!view || !open)
            return Promise.resolve(); return new Promise((r) => { const go = () => { if (queued)
            return requestAnimationFrame(go); view ? view.settled().then(r) : r(); }; if (live)
            go();
        else
            waiting.push(r); }); },
        stats: () => (view ? view.stats() : { engine: 'svg' }),
    });
    window.addEventListener('thememodechange', () => api.refresh());
})();
