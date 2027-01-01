// Generated from frontend/screens/era-editor.jsx by npm run build.
// ===== 시대 메이커 (era.html) — 시대 · 정부 형태 · 재화 · 기술 같은 시대 자료를 만든다 =====
// 결과물은 스크립트 모드(hemicycle-script@1)의 era 칸이다. 따로 읽는 길을 만들지 않고 모드와 같은 방식으로 게임에 들어간다 (docs/ERA_GUIDE.md).
// 모드 파일에 이벤트 · 결정이 함께 있으면 그대로 두고 era만 고친다.
/* global HemiElection, HemiContent, HemiDlc */
(function () {
    'use strict';
    const Store = window.HemiMakerStore, KIND = 'era', E = HemiElection.eras, Mods = HemiContent.mods, FORMAT = 'hemicycle-script@1';
    const $ = (id) => document.getElementById(id), say = (m) => HemiUI.alert(m), code = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const blank = () => ({ format: FORMAT, id: 'era.' + code(), name: i18n('maker.era.untitled'), author: '', version: '1.0', description: '', era: { format: E.FORMAT } });
    const names = E.namer({ lang: () => HemiLang.lang, has: HemiLang.has, t: i18n });
    // 이 기기에서 쓸 수 있는 DLC 콘텐츠 — 잠긴 것을 가리키면 점검에 나오지 않고 그 항목만 쉰다
    const dlc = () => [...HemiDlc.catalog.content.keys()].filter((id) => HemiDlc.available(id));
    let S = blank(), key = S.id, timer = 0, failed = false;
    const fits = (d) => d && typeof d === 'object' && d.format === FORMAT && (d.era == null || typeof d.era === 'object');
    function open(data, id) {
        S = { ...blank(), ...data };
        S.era = S.era && !Array.isArray(S.era) ? S.era : {};
        key = id || S.id;
        draw();
        HemiGameUI.eraEditor($('eraBody'), {
            pack: S.era, t: i18n, lang: HemiLang.lang, E, names, has: HemiLang.has, dlc: dlc(), parse: Store.parseJson,
            onChange: (pack) => { S.era = pack; touch(); },
        });
        library();
    }
    function draw() {
        HemiGameUI.surface($('eraMeta'), (HemiGameUI.jsx("div", { className: 'scn-card era-meta' }, [['name', i18n('sim.history.110'), 120], ['author', i18n('sim.mappresets.6'), 120], ['version', i18n('maker.challengeEditor.3'), 40], ['id', i18n('maker.era.modId'), 100], ['description', i18n('maker.era.about'), 4000]].map(([k, label, n]) => (HemiGameUI.jsx("label", { key: k, className: 'era-' + k },
            HemiGameUI.jsx("span", { className: 'scn-lab' }, label),
            HemiGameUI.jsx("input", { className: 'scn-in', "data-meta": k, maxLength: n, defaultValue: S[k] || '' })))))));
        $('eraMeta').querySelectorAll('[data-meta]').forEach((el) => {
            el.oninput = () => { S[el.dataset.meta] = el.value; touch(); };
        });
    }
    function touch() { clearTimeout(timer); timer = setTimeout(save, 400); }
    async function save() {
        clearTimeout(timer);
        timer = 0;
        try {
            await Store.put(KIND, { id: key, title: S.name || i18n('sim.news.8'), updatedAt: Date.now(), data: structuredClone(S) });
            localStorage.setItem(Store.types[KIND].last, key);
            history.replaceState(null, '', Store.url(KIND, key));
            failed = false;
        }
        catch (e) {
            if (!failed)
                say(i18n('maker.campaignEditor.377') + '\n' + (e?.message || ''));
            failed = true;
        }
        library();
    }
    async function library() {
        const all = (await Store.titles(KIND).catch(() => [])).sort((a, b) => b.updatedAt - a.updatedAt);
        HemiGameUI.surface($('eraLibrary'), HemiGameUI.jsx(HemiGameUI.Fragment, null, all.map((x) => HemiGameUI.jsx("option", { key: x.id, value: x.id, ref: x.id === key ? HemiGameUI.preselect : undefined }, x.title))));
    }
    // 게임에 넘기기 전에 — 잘못된 곳이 있으면 몇 개가 빠지는지 알리고 묻는다
    async function ready() {
        if (timer)
            await save();
        const { meta, issues } = Mods.readModMeta(S);
        if (!meta) {
            say(i18n('mods.issue.' + issues[0].code, Mods.issueVars(issues[0])));
            return false;
        }
        const bad = E.checkPack(S.era, E.sourcesOf([]), HemiDlc.available).issues.filter((x) => x.level === 'error');
        return !bad.length || HemiUI.confirm(i18n('maker.era.stillBad', { n: bad.length }));
    }
    $('eraLibrary').onchange = async (e) => {
        if (timer)
            await save();
        const it = await Store.get(KIND, e.target.value);
        if (it)
            open(it.data, it.id);
    };
    $('eraNew').onclick = async () => { if (timer)
        await save(); open(blank()); await save(); };
    $('eraDelete').onclick = async () => {
        if (!(await HemiUI.confirm(i18n('maker.challengeEditor.55', { title: S.name }))))
            return;
        clearTimeout(timer);
        timer = 0;
        await Store.remove(KIND, key);
        const rest = (await Store.titles(KIND)).sort((a, b) => b.updatedAt - a.updatedAt)[0], it = rest && (await Store.get(KIND, rest.id));
        open(it ? it.data : blank(), it?.id);
        if (!it)
            await save();
    };
    $('eraOpen').onclick = () => $('eraFile').click();
    $('eraFile').onchange = async (e) => {
        const f = e.target.files[0];
        e.target.value = '';
        if (!f)
            return;
        try {
            const d = await Store.readFile(f, ['script']);
            if (!fits(d))
                throw Error(i18n('maker.era.notMod'));
            if (timer)
                await save();
            open(d, 'era-' + code());
            await save();
        }
        catch (x) {
            say(x.message);
        }
    };
    $('eraExport').onclick = async () => {
        if (!(await ready()))
            return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' }));
        a.download = (S.name || S.id).replace(/[\\/:*?"<>|]/g, '_') + '.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    };
    $('eraInstall').onclick = async () => {
        if (!(await ready()))
            return;
        let list = [];
        try {
            list = JSON.parse(localStorage.getItem(Mods.IMPORTED_KEY)) || [];
        }
        catch (e) { /* 깨진 목록은 새로 쓴다 */ }
        try {
            localStorage.setItem(Mods.IMPORTED_KEY, JSON.stringify(Mods.withImported(list, structuredClone(S), Date.now())));
        }
        catch (e) {
            return say(i18n('sim.scriptmods.63'));
        }
        say(i18n('maker.era.installed', { name: S.name }));
    };
    window.addEventListener('pagehide', () => { if (timer)
        save(); });
    window.HemiEraEditor = { get data() { return S; }, save };
    (async () => {
        const q = new URLSearchParams(location.search), id = q.get('item') || (q.get('new') ? '' : localStorage.getItem(Store.types[KIND].last)), it = id && (await Store.get(KIND, id).catch(() => null));
        open(it ? it.data : blank(), it?.id);
        if (!it)
            await save();
    })();
})();
