// Generated from frontend/screens/world-maker.jsx by npm run build.
// ===== 세계 메이커 (world.html) — 저장 · 파일 · 다른 메이커로 넘기기. 화면은 src/world-maker.tsx =====
/* global HemiMapImport, HemiWorldMapData, HemiFile, HemiDlc */
(async function () {
    'use strict';
    const Store = window.HemiMakerStore, KIND = 'world', $ = (id) => document.getElementById(id), host = $('wfBody'), code = () => 'world_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), say = (m) => HemiUI.alert(m);
    const engine = await HemiMapImport.forge(), F = engine.lib;
    let world = null, name = i18n('maker.worldforge.untitled'), key = code(), fresh = key, timer = 0, dirty = false, warned = false, saving = null;
    const status = (k) => { $('wfSaved').textContent = k ? i18n('maker.worldforge.' + k) : ''; };
    const draw = () => HemiGameUI.worldMaker(host, {
        t: i18n, lang: HemiLang.lang, has: HemiLang.has, engine, world, name, fresh,
        terrain: HemiWorldMapData.terrainColors, elevation: HemiWorldMapData.elevationColor, dark: document.documentElement.dataset.themeMode !== 'light',
        parse: HemiMapImport.parse, owns: (id) => HemiDlc.available(id), confirm: (m) => HemiUI.confirm(m), alert: say,
        onChange(w) { world = w; if (w.name !== name) {
            name = w.name;
            $('wfName').value = name;
        } touch(); },
        saveAs, openMap, makeScenario,
    });
    // ----- 자동 저장. 엔진이 다른 일을 하는 동안은 기다린다 -----
    function touch() { dirty = true; status('saveWaiting'); clearTimeout(timer); timer = setTimeout(save, 900); }
    async function save() {
        clearTimeout(timer);
        timer = 0;
        if (!world || !dirty)
            return saving;
        if (engine.busy) {
            timer = setTimeout(save, 600);
            return saving;
        }
        const now = world, id = key, title = name;
        saving = (async () => {
            try {
                dirty = false;
                status('saving');
                const { file } = await engine.run('pack', now, {}).result;
                await Store.put(KIND, { id, title: title || i18n('maker.worldforge.untitled'), updatedAt: Date.now(), data: file });
                if (id === key) {
                    localStorage.setItem(Store.types[KIND].last, id);
                    history.replaceState(null, '', Store.url(KIND, id));
                }
                if (!dirty)
                    status('saved');
                warned = false;
                library();
            }
            catch (e) {
                dirty = true;
                // 사용자가 다른 일을 시작해 저장이 밀려난 것이면 다시 한다
                if (e.message === 'stopped') {
                    clearTimeout(timer);
                    timer = setTimeout(save, 600);
                    return;
                }
                status('saveFailed');
                if (!warned) {
                    warned = true;
                    say(i18n('maker.worldforge.saveFailed') + '\n' + HemiMapImport.problem(e));
                }
            }
        })();
        return saving;
    }
    const settle = async () => { for (let i = 0; i < 40 && (dirty || engine.busy) && world && !warned; i++) {
        await save();
        if (dirty || engine.busy)
            await new Promise((r) => setTimeout(r, 100));
    } };
    async function library() {
        const all = (await Store.titles(KIND).catch(() => [])).sort((a, b) => b.updatedAt - a.updatedAt);
        HemiGameUI.surface($('wfLibrary'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
            all.some((x) => x.id === key) ? null : HemiGameUI.jsx("option", { value: "", ref: HemiGameUI.preselect }, name),
            all.map((x) => HemiGameUI.jsx("option", { key: x.id, value: x.id, ref: x.id === key ? HemiGameUI.preselect : undefined }, x.title))));
    }
    function show(w, id, title) { world = w; key = id || code(); fresh = key; name = title || w?.name || i18n('maker.worldforge.untitled'); dirty = false; $('wfName').value = name; status(''); draw(); library(); }
    async function load(id) {
        const it = await Store.get(KIND, id);
        if (!it)
            return false;
        const { world: w } = await engine.run('open', null, { file: it.data }).result;
        show({ ...w, name: it.title }, it.id, it.title);
        return true;
    }
    // ----- 내보내기 -----
    const download = (blob, file) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.replace(/[\\/:*?"<>|]/g, '_'); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
    async function saveAs(what, data, title) {
        if (what === 'table')
            return download(new Blob([data], { type: 'text/csv' }), title + '.csv');
        download(await HemiFile.encode(data), title + (what === 'map' ? '.hemimap' : '.hemiworld'));
    }
    async function openMap(map) { await settle(); await HemiFile.stash('worldToMap', map); location.href = 'map.html?new=1&from=world'; }
    async function makeScenario(map) {
        await settle();
        const start = await HemiMapImport.start(map), id = 'cmp_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        await Store.put('campaign', { id, title: name, updatedAt: Date.now(), data: { format: 'hemicycle-campaign@1', id, title: name, author: '', version: '1.0', description: '', lore: '', starts: [{ id: 's1', name: start.saveName, desc: '', ...start }] } });
        location.href = Store.url('campaign', id);
    }
    // ----- 위쪽 단추 -----
    $('wfName').onchange = (e) => { name = e.target.value.trim() || i18n('maker.worldforge.untitled'); e.target.value = name; if (world) {
        world = { ...world, name };
        draw();
        touch();
    } };
    $('wfLibrary').onchange = async (e) => { const id = e.target.value; await settle(); try {
        if (id)
            await load(id);
    }
    catch (x) {
        say(HemiMapImport.problem(x));
    } library(); };
    $('wfNew').onclick = async () => { await settle(); show(null); history.replaceState(null, '', 'world.html?new=1'); };
    $('wfDelete').onclick = async () => {
        if (!(await HemiUI.confirm(i18n('maker.challengeEditor.55', { title: name }))))
            return;
        clearTimeout(timer);
        dirty = false;
        await saving;
        await Store.remove(KIND, key);
        show(null);
        history.replaceState(null, '', 'world.html?new=1');
    };
    $('wfBack').addEventListener('click', async (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey || !dirty)
        return; e.preventDefault(); await settle(); location.href = 'maker.html'; });
    window.addEventListener('beforeunload', (e) => { if (dirty && world) {
        save();
        e.preventDefault();
        e.returnValue = '';
    } });
    new MutationObserver(() => draw()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme-mode', 'data-theme-family'] });
    window.HemiWorldMaker = { get world() { return world; }, save, settle, engine, /** 확장팩: 생성기를 더한다 (docs/geography/WORLD_FORGE.md) */ extend(f) { engine.extend(f); draw(); } };
    // ----- 처음 여는 것 -----
    try {
        const q = new URLSearchParams(location.search), map = q.get('from') === 'map' ? await HemiFile.take('mapToWorld') : null;
        if (map) {
            const r = await engine.run('fromMap', null, { map, seed: 1 }).result;
            show(r.world);
            touch();
            return;
        }
        const id = q.get('item') || (q.get('new') ? '' : localStorage.getItem(Store.types[KIND].last));
        if (!id || !(await load(id)))
            show(null);
    }
    catch (e) {
        show(null);
        say(HemiMapImport.problem(e));
    }
})();
