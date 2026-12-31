// Generated from frontend/shared/play-prefs.ts by npm run build.
(function () {
    'use strict';
    const PICK = { time: ['hemiTimeMode', 'turn', 'realtime'], vote: ['hemiVoteStyle', 'new', 'classic'], count: ['hemiElecSeatFill', 'seq', 'random'] }; // [저장 이름, 처음 값, 다른 값]
    const fields = ['economy', 'politics', 'administration', 'diplomacy', 'military'];
    const levels = ['auto', 'guided', 'full'];
    for (const field of fields)
        PICK['depth_' + field] = ['hemiDepth_' + field, 'full', 'guided', 'auto'];
    const LINKS = [{ id: 'action' }, { id: 'flow' }, { id: 'econ' }, { id: 'ruling' }, { id: 'street' }, { id: 'affair' }, { id: 'local' }, { id: 'rank' }, { id: 'seat' }, { id: 'aide' }], OFF = 'hemiLinkOff';
    const IDS = [...Object.keys(PICK), ...LINKS.map(l => l.id)], fits = (id, v) => (PICK[id] ? PICK[id].indexOf(v) > 0 : typeof v === 'boolean');
    const read = (k) => { try {
        return localStorage.getItem(k);
    }
    catch (e) {
        return null;
    } }, write = (k, v) => { try {
        localStorage.setItem(k, v);
    }
    catch (e) { /* 저장 불가 — 이 화면에서만 */ } };
    const offList = () => { try {
        const a = JSON.parse(read(OFF) || '[]');
        return Array.isArray(a) ? a.map(String) : [];
    }
    catch (e) {
        return [];
    } };
    const device = () => { const off = offList(), o = {}; Object.entries(PICK).forEach(([id, [key, first]]) => { const v = read(key); o[id] = fits(id, v) ? v : first; }); LINKS.forEach(l => { o[l.id] = !off.includes(l.id); }); return o; };
    let base = device(), own = {};
    const hear = [];
    const get = (id) => (id in own ? own[id] : base[id]);
    // 바꾸고, 쓰는 값이 정말 달라진 것만 알린다
    function change(f) { const was = Object.fromEntries(IDS.map(id => [id, get(id)])); f(); IDS.filter(id => get(id) !== was[id]).forEach(id => hear.forEach(g => { try {
        g(id, get(id));
    }
    catch (e) {
        console.error('[play-prefs]', e);
    } })); }
    window.addEventListener('storage', e => { if (e.key === null || e.key === OFF || Object.values(PICK).some(p => p[0] === e.key))
        change(() => { base = device(); }); });
    const clean = (o) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([id, v]) => IDS.includes(id) && fits(id, v)));
    window.HemiPlay = {
        fields, levels, depth: (field) => get('depth_' + field) || 'full',
        LINKS, PICK: Object.keys(PICK), get, on: (id) => get(id) !== false,
        base: (id) => base[id],
        setBase(id, v) { if (!fits(id, v))
            return; change(() => { base[id] = v; if (PICK[id])
            write(PICK[id][0], v);
        else {
            const off = offList().filter(x => x !== id);
            write(OFF, JSON.stringify(v ? off : [...off, id]));
        } }); },
        // 이 게임만 — 기본값과 같아지면 다시 기본값을 따른다
        isOwn: (id) => id in own,
        setOwn(id, v) { if (v != null && !fits(id, v))
            return; const had = JSON.stringify(own); change(() => { if (v == null || v === base[id])
            delete own[id];
        else
            own[id] = v; }); if (had !== JSON.stringify(own) && window.HemiPlay.touched)
            window.HemiPlay.touched(); },
        load(o) { change(() => { own = clean(o); }); }, dump: () => (Object.keys(own).length ? { ...own } : undefined), clean,
        // 쓰는 값이 바뀔 때마다 부른다 (설정 창에서 바꿔도, 다른 세이브를 열어도)
        listen(f) { hear.push(f); },
        // 꺼져 있으면 그 기능 화면에 적을 안내, 켜져 있으면 빈 글
        note: (id) => (get(id) === false ? i18n('settings.link.offNote', { name: i18n('settings.link.' + id) }) : ''),
        touched: null, // 게임 화면이 정한다 — 이 게임의 설정이 바뀌면 저장할 것이 생긴다
    };
})();
