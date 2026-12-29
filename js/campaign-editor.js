// Generated from frontend/screens/campaign-editor.jsx by npm run build.
// ===== 시나리오 · 격변 편집기 (scenario.html · 0.3.0 · 테스트) =====
// 시나리오(hemicycle-campaign@1) = 세계관 + 시작 나라들(종합 프리셋) + 방향성 트리 + 격변들 + 결말
//   격변 = 시작 조건 · 날짜, 게이지(변수), 기한 있는 임무, 격변 전용 결정 · 이벤트(슈퍼 이벤트), 결말
// 조건 · 효과는 스크립트 모드 형식(docs/MODDING.md)을 그대로 쓴다 — 칸 옆 "도우미"로 자주 쓰는 모양을 넣을 수 있다.
// 내 시나리오는 IndexedDB(hemicycleCampaigns)에 자동 저장, .hemicmp(gzip JSON)로 내보내기 · 불러오기, 시험 플레이는 js/campaign.js가 받음.
/* global HemiPresets, HemiUI */
(function () {
    'use strict';
    const FORMAT = 'hemicycle-campaign@1';
    const Tools = window.HemiCampaignTools;
    const rawPending = new Set();
    let zoom = 1, linkTool = '', search = '', saveStatus = i18n('maker.campaignEditor.1'), past = [], future = [], baseline = '';
    let viewScroll = { left: 0, top: 0 }, treeViewport = null;
    const pageStarts = new Map(), pageSize = 8;
    const resetHistory = () => {
        pageStarts.clear();
        past = [];
        future = [];
        baseline = JSON.stringify(S);
        rawPending.clear();
    };
    const blockedDraft = () => {
        if (!rawPending.size)
            return false;
        $('cpSaveStatus').textContent = i18n('maker.campaignEditor.2');
        return true;
    };
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const $ = (id) => document.getElementById(id);
    const alertBox = (m) => (window.HemiUI && HemiUI.alert ? HemiUI.alert(m) : Promise.resolve(alert(m)));
    const confirmBox = (m) => (window.HemiUI && HemiUI.confirm ? HemiUI.confirm(m) : Promise.resolve(confirm(m)));
    const uid = (p) => p + '_' + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);
    // ---------------------------------------------------------------
    // 저장소
    // ---------------------------------------------------------------
    const Store = window.HemiMakerStore, KIND = 'campaign', LAST = Store.types[KIND].last;
    const dbTitles = () => Store.titles(KIND), dbGet = (id) => Store.get(KIND, id), dbPut = (it) => Store.put(KIND, it);
    // ---------------------------------------------------------------
    // 데이터
    // ---------------------------------------------------------------
    function blank() {
        return {
            format: FORMAT,
            id: uid('cmp'),
            title: i18n('maker.campaignEditor.3'),
            author: '',
            version: '1.0',
            description: '',
            lore: '',
            starts: [
                {
                    id: 's1',
                    name: i18n('maker.campaignEditor.4'),
                    desc: '',
                    kind: 'preset',
                    preset: 'builtin:tutorial',
                },
            ],
            time: { mode: 'turn', startDate: '', startHour: 0, defaultSpeed: 1 },
            variables: {},
            events: [],
            decisions: [],
            focus: [
                {
                    id: 'f1',
                    title: i18n('maker.campaignEditor.5'),
                    icon: '🏛',
                    days: 35,
                    x: 1,
                    y: 0,
                    desc: '',
                    prereq: [],
                    any: [],
                    exclusive: [],
                    effects: [],
                },
            ],
            crises: [],
            endings: [],
            articles: [],
        };
    }
    function blankCrisis() {
        return {
            id: uid('c'),
            title: i18n('maker.campaignEditor.6'),
            color: '#e5484d',
            desc: '',
            image: '',
            date: '',
            trigger: { flag: 'focus_f1' },
            intro: '',
            meters: [
                {
                    id: 'tension',
                    name: i18n('maker.campaignEditor.7'),
                    start: 30,
                    min: 0,
                    max: 100,
                    perMonth: 5,
                    color: '',
                },
            ],
            missions: [],
            outcomes: [
                {
                    id: 'win',
                    title: i18n('maker.campaignEditor.8'),
                    text: '',
                    condition: { var: { name: 'tension', lte: 0 } },
                    effects: [],
                },
                {
                    id: 'lose',
                    title: i18n('maker.campaignEditor.9'),
                    text: '',
                    condition: { var: { name: 'tension', gte: 100 } },
                    effects: [],
                },
            ],
            events: [],
            decisions: [],
        };
    }
    let S = blank();
    let tab = 'info', selFocus = null, selCrisis = null, selArticle = null, presets = [];
    // 세부 정보 고치는 방식 — 'form'(칸 채우기) · 'json'(그 항목 전체를 JSON으로 직접)
    let detailMode = 'form';
    try {
        detailMode = localStorage.getItem('hemicycleCampaignDetailMode') === 'json' ? 'json' : 'form';
    }
    catch (e) {
        /* 무시 */
    }
    const modeSeg = () => (HemiGameUI.jsx("div", { className: 'scn-seg cpe-mode', title: i18n('maker.campaignEditor.10') },
        HemiGameUI.jsx("button", { type: 'button', "data-mode": 'form', className: HemiGameUI.label(detailMode === 'form' ? 'on' : '') }, i18n('maker.campaignEditor.11')),
        HemiGameUI.jsx("button", { type: 'button', "data-mode": 'json', className: HemiGameUI.label(detailMode === 'json' ? 'on' : '') }, i18n('maker.campaignEditor.12'))));
    // 항목 하나(방향성 · 격변)를 통째로 JSON으로 — 저장할 때 큰 데이터(그림)는 그대로 보여 준다
    // 그림(data:image…)은 JSON 칸에서 짧은 자리표시로 — 고쳐도 그대로 다시 붙는다
    const imgStash = new Map();
    const hideImgs = (v) => JSON.parse(JSON.stringify(v), (k, x) => {
        if (typeof x === 'string' && x.startsWith('data:image/')) {
            const key = i18n('maker.campaignEditor.13', { size: imgStash.size + 1 });
            imgStash.set(key, x);
            return key;
        }
        return x;
    });
    const showImgs = (v) => JSON.parse(JSON.stringify(v), (k, x) => (typeof x === 'string' && imgStash.has(x) ? imgStash.get(x) : x));
    const objJson = (path, rows) => (HemiGameUI.jsx(HemiGameUI.Fragment, null,
        HemiGameUI.jsx("textarea", { ...HemiGameUI.fields('textarea', {
                class: 'scn-in scn-code cpe-objjson',
                rows: rows || 24,
                spellcheck: 'false',
                'data-objjson': esc(path),
            }) }, JSON.stringify(hideImgs(getP(path)), null, 2)),
        HemiGameUI.jsx("div", { className: 'scn-err', "data-objerr": path })));
    const iconHtml = (f, cls) => f.iconImage ? (HemiGameUI.jsx("img", { className: HemiGameUI.label(cls + '-img'), src: f.iconImage, alt: '' })) : f.icon ? (HemiGameUI.jsx("span", { className: HemiGameUI.label(cls + '-ico') }, f.icon)) : ('');
    // 경로로 읽고 쓰기 — "crises.0.trigger" 같은
    const getP = (p) => p.split('.').reduce((o, k) => (o == null ? o : o[k]), S);
    const setP = (p, v) => {
        const ks = p.split('.');
        const last = ks.pop();
        const o = ks.reduce((a, k) => a[k], S);
        o[last] = v;
    };
    // 조건 · 효과 도우미 — 자주 쓰는 모양
    const COND_SNIP = [
        [i18n('maker.campaignEditor.14'), { ruling: i18n('maker.campaignEditor.15') }],
        [i18n('maker.campaignEditor.16'), { party_seats: { party: 'ruling', share: true, gte: 50 } }],
        [i18n('maker.campaignEditor.17'), { party_support: { party: i18n('maker.campaignEditor.15'), gte: 30 } }],
        [i18n('maker.campaignEditor.18'), { ruling_seats: { share: true, lt: 50 } }],
        [i18n('maker.campaignEditor.19'), { approval: { of: 'cabinet', lt: 30 } }],
        [i18n('maker.campaignEditor.20'), { date_after: '1990-01-01' }],
        [i18n('maker.campaignEditor.21'), { flag: i18n('maker.campaignEditor.22') }],
        [i18n('maker.campaignEditor.23'), { flag: i18n('maker.campaignEditor.24') }],
        [i18n('maker.campaignEditor.25'), { flag: i18n('maker.campaignEditor.26') }],
        [i18n('maker.campaignEditor.27'), { flag: i18n('sim.contentDate.11') }],
        [i18n('maker.campaignEditor.28'), { var: { name: 'tension', gte: 100 } }],
        [i18n('maker.campaignEditor.29'), { economy: { indicator: 'unemp', gt: 10 } }],
        [i18n('maker.campaignEditor.30'), { all: [{}, {}] }],
        [i18n('maker.campaignEditor.31'), { any: [{}, {}] }],
        [i18n('maker.campaignEditor.32'), { chance: 25 }],
    ];
    const EFF_SNIP = [
        [i18n('maker.campaignEditor.33'), { support: { party: 'ruling', add: -2 } }],
        [i18n('maker.campaignEditor.34'), { approval: { of: 'cabinet', add: -3 } }],
        [i18n('maker.campaignEditor.35'), { add_var: { name: 'tension', value: 10 } }],
        [i18n('maker.campaignEditor.36'), { set_var: { name: 'tension', value: 0 } }],
        [i18n('maker.campaignEditor.37'), { set_flag: i18n('sim.contentDate.11') }],
        [i18n('maker.campaignEditor.38'), { fire_event: i18n('maker.campaignEditor.39') }],
        [
            i18n('maker.campaignEditor.40'),
            {
                article: {
                    title: i18n('maker.campaignEditor.41'),
                    body: i18n('sim.news.40'),
                    outlet: i18n('maker.campaignEditor.42'),
                    type: 'politics',
                },
            },
        ],
        [
            i18n('maker.campaignEditor.43'),
            { message: { title: i18n('sim.history.110'), text: i18n('maker.campaignEditor.44') } },
        ],
        [i18n('maker.campaignEditor.45'), { economy: { indicator: 'mood', add: -5 } }],
        [
            i18n('maker.campaignEditor.46'),
            { party_status: { party: i18n('maker.campaignEditor.15'), to: 'banned' } },
        ],
    ];
    function jsonField(path, label, kind, rows) {
        const v = getP(path);
        if (detailMode === 'form' && kind === 'list' && /(?:events|decisions)$/.test(path))
            return scriptForm(path, label);
        if (detailMode === 'form' && kind === 'obj' && path === 'variables')
            return variableForm();
        if (detailMode === 'form' && (kind === 'cond' || kind === 'eff'))
            return HemiCampaignGuide.rules(path, label, kind, v, S);
        const empty = kind === 'cond' ? null : [];
        const txt = v == null || (Array.isArray(v) && !v.length && kind !== 'list') ? '' : JSON.stringify(v, null, 1);
        const snips = kind === 'cond' ? COND_SNIP : kind === 'eff' ? EFF_SNIP : null;
        return (HemiGameUI.jsx("div", { className: 'cpe-json' },
            HemiGameUI.jsx("div", { className: 'scn-row' },
                HemiGameUI.jsx("label", { className: 'scn-lab' }, HemiGameUI.content(label)),
                HemiGameUI.jsx("span", { className: 'scn-grow' }),
                '\n            ',
                snips ? (HemiGameUI.jsx("select", { className: 'scn-in cpe-snip', "data-snip": path, "data-kind": HemiGameUI.label(kind) },
                    HemiGameUI.jsx("option", { value: '' }, i18n('maker.campaignEditor.47')),
                    snips.map(([l], i) => (HemiGameUI.jsx("option", { value: HemiGameUI.label(i) }, l))))) : ('')),
            '\n            ',
            HemiGameUI.jsx("textarea", { ...HemiGameUI.fields('textarea', {
                    class: 'scn-in scn-code',
                    rows: rows || 3,
                    spellcheck: 'false',
                    'data-json': esc(path),
                    'data-kind': kind,
                    placeholder: kind === 'cond'
                        ? i18n('maker.campaignEditor.48')
                        : kind === 'eff'
                            ? i18n('maker.campaignEditor.49')
                            : '',
                }) }, txt),
            '\n            ',
            HemiGameUI.jsx("div", { className: 'scn-err', "data-err": path })));
        void empty;
    }
    function variableForm() {
        return (HemiGameUI.jsx("section", { className: 'scn-card' },
            HemiGameUI.jsx("div", { className: 'scn-h' }, i18n('maker.campaignEditor.50')),
            HemiGameUI.jsx("p", { className: 'scn-dim' }, i18n('maker.campaignEditor.51')),
            Object.entries(S.variables).map(([k, v]) => (HemiGameUI.jsx("div", { className: 'scn-row', "data-variable": k },
                HemiGameUI.jsx("input", { className: 'scn-in', "data-vname": '', defaultValue: k, "aria-label": i18n('maker.campaignEditor.52') }),
                HemiGameUI.jsx("input", { className: 'scn-in scn-num', type: 'number', "data-vvalue": '', defaultValue: v, "aria-label": i18n('maker.campaignEditor.53') }),
                HemiGameUI.jsx("button", { "data-ic": '', type: 'button', className: 'scn-x', "data-vdel": '', "aria-label": i18n('maker.campaignEditor.54') }, "\u2715")))),
            HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-vadd": '' }, i18n('maker.campaignEditor.55'))));
    }
    function scriptForm(path, label) {
        const events = path.endsWith('events'), items = getP(path) || [];
        const start = Math.floor(Math.min(pageStarts.get(path) || 0, Math.max(0, items.length - 1)) / pageSize) * pageSize;
        pageStarts.set(path, start);
        const page = items.slice(start, start + pageSize);
        const pager = items.length > pageSize ? HemiGameUI.jsx("div", { "data-script-pages": path, "data-label": label }) : '';
        return (HemiGameUI.jsx("section", { className: 'scn-card' },
            HemiGameUI.jsx("div", { className: 'scn-h' }, label),
            HemiGameUI.jsx("p", { className: 'scn-dim' }, HemiGameUI.content(events ? i18n('maker.campaignEditor.56') : i18n('maker.campaignEditor.57'))),
            pager,
            page.map((e, offset) => {
                const i = start + offset;
                return (HemiGameUI.jsx("details", { ...HemiGameUI.fields('details', { class: 'cpg-script', open: '' }) },
                    HemiGameUI.jsx("summary", null, e.title || e.id),
                    HemiGameUI.jsx("div", { className: 'scn-grid2' },
                        HemiGameUI.jsx("label", { className: 'cpg-field' },
                            i18n('sim.history.110'),
                            HemiGameUI.jsx("input", { className: 'scn-in', "data-script-field": HemiGameUI.label(path + '.' + i + '.title'), defaultValue: e.title })),
                        HemiGameUI.jsx("label", { className: 'cpg-field' },
                            "ID",
                            HemiGameUI.jsx("input", { className: 'scn-in', "data-script-field": HemiGameUI.label(path + '.' + i + '.id'), defaultValue: e.id }))),
                    HemiGameUI.jsx("label", { className: 'cpg-field' },
                        i18n('sim.news.40'),
                        HemiGameUI.jsx("textarea", { className: 'scn-in', rows: '3', "data-script-field": HemiGameUI.label(path + '.' + i + '.desc') }, e.desc)),
                    events ? (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        HemiGameUI.jsx("label", { className: 'cpg-field' },
                            i18n('maker.campaignEditor.58'),
                            HemiGameUI.jsx("select", { className: 'scn-in', "data-script-field": HemiGameUI.label(path + '.' + i + '.presentation') },
                                HemiGameUI.jsx("option", { ...HemiGameUI.fields('option', {
                                        value: 'narrative',
                                        ...HemiGameUI.props(e.presentation !== 'standard' ? 'selected' : ''),
                                    }) }, i18n('maker.campaignEditor.59')),
                                HemiGameUI.jsx("option", { ...HemiGameUI.fields('option', {
                                        value: 'standard',
                                        ...HemiGameUI.props(e.presentation === 'standard' ? 'selected' : ''),
                                    }) }, i18n('maker.campaignEditor.60')))),
                        HemiGameUI.jsx("label", { className: 'cpg-field' },
                            i18n('maker.campaignEditor.61'),
                            HemiGameUI.jsx("input", { className: 'scn-in', "data-script-field": HemiGameUI.label(path + '.' + i + '.image'), defaultValue: e.image || '' })),
                        HemiGameUI.jsx("div", { className: 'scn-row' },
                            HemiGameUI.jsx("label", { className: 'scn-btn' },
                                i18n('maker.campaignEditor.62'),
                                HemiGameUI.jsx("input", { ...HemiGameUI.fields('input', {
                                        type: 'file',
                                        accept: 'image/*',
                                        'data-event-image': path + '.' + i + '.image',
                                        hidden: '',
                                    }) })),
                            HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-event-preview": HemiGameUI.label(path + '.' + i) }, i18n('maker.campaignEditor.63')),
                            e.image ? (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                                HemiGameUI.jsx("img", { className: 'cpe-thumb', src: e.image, alt: '' }),
                                HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-event-clear-image": HemiGameUI.label(path + '.' + i + '.image') }, i18n('maker.campaignEditor.64')))) : ('')),
                        HemiGameUI.jsx("label", { className: 'scn-check' },
                            HemiGameUI.jsx("input", { ...HemiGameUI.fields('input', {
                                    type: 'checkbox',
                                    'data-script-bool': path + '.' + i + '.super',
                                    ...HemiGameUI.props(e.super ? 'checked' : ''),
                                }) }),
                            i18n('maker.campaignEditor.65')),
                        HemiGameUI.jsx("label", { className: 'scn-check' },
                            HemiGameUI.jsx("input", { ...HemiGameUI.fields('input', {
                                    type: 'checkbox',
                                    'data-script-bool': path + '.' + i + '.trigger_only',
                                    ...HemiGameUI.props(e.trigger_only ? 'checked' : ''),
                                }) }),
                            i18n('maker.campaignEditor.66')),
                        HemiGameUI.jsx("label", { className: 'cpg-field' },
                            i18n('maker.campaignEditor.67'),
                            HemiGameUI.jsx("select", { className: 'scn-in', "data-script-field": HemiGameUI.label(path + '.' + i + '.check') }, [
                                ['date', esc(i18n('maker.campaignEditor.68'))],
                                ['election', esc(i18n('maker.campaignEditor.69'))],
                                ['world', esc(i18n('maker.campaignEditor.70'))],
                                ['any', esc(i18n('maker.campaignEditor.71'))],
                            ].map(([v, t]) => (HemiGameUI.jsx("option", { ...HemiGameUI.fields('option', {
                                    value: v,
                                    ...HemiGameUI.props((e.check || 'date') === v ? 'selected' : ''),
                                }) }, HemiGameUI.content(t)))))),
                        jsonField(`${path}.${i}.trigger`, esc(i18n('maker.campaignEditor.72')), 'cond'),
                        (e.options || []).map((o, j) => (HemiGameUI.jsx("div", { className: 'scn-cond' },
                            HemiGameUI.jsx("label", { className: 'cpg-field' },
                                i18n('maker.campaignEditor.73'),
                                " ",
                                HemiGameUI.content(j + 1),
                                HemiGameUI.jsx("input", { className: 'scn-in', "data-script-field": HemiGameUI.label(path + '.' + i + '.options.' + j + '.text'), defaultValue: o.text })),
                            jsonField(`${path}.${i}.options.${j}.trigger`, esc(i18n('maker.campaignEditor.74')), 'cond'),
                            jsonField(`${path}.${i}.options.${j}.effects`, esc(i18n('maker.campaignEditor.75')), 'eff'),
                            HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-list-remove": HemiGameUI.label(path + '.' + i + '.options'), "data-index": HemiGameUI.label(j) }, i18n('maker.campaignEditor.76'))))),
                        HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-option-add": HemiGameUI.label(path + '.' + i + '.options') }, i18n('maker.campaignEditor.77')))) : (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        HemiGameUI.jsx("label", { className: 'cpg-field' },
                            i18n('maker.campaignEditor.78'),
                            HemiGameUI.jsx("input", { className: 'scn-in', "data-script-field": HemiGameUI.label(path + '.' + i + '.category'), defaultValue: e.category || '' })),
                        jsonField(`${path}.${i}.visible`, esc(i18n('maker.campaignEditor.79')), 'cond'),
                        jsonField(`${path}.${i}.available`, esc(i18n('maker.campaignEditor.80')), 'cond'),
                        HemiGameUI.jsx("label", { className: 'cpg-field' },
                            i18n('maker.campaignEditor.81'),
                            HemiGameUI.jsx("input", { className: 'scn-in', "data-script-field": HemiGameUI.label(path + '.' + i + '.requirement_text'), defaultValue: e.requirement_text || '' })),
                        HemiGameUI.content(window.HemiCampaignOpsEditor && (S.resources || []).length
                            ? window.HemiCampaignOpsEditor.amountField(opsApi(), `${path}.${i}.cost`, esc(i18n('maker.campaignEditor.82')), e.cost)
                            : ''),
                        jsonField(`${path}.${i}.effects`, esc(i18n('maker.campaignEditor.83')), 'eff'),
                        HemiGameUI.jsx("label", { className: 'scn-check' },
                            HemiGameUI.jsx("input", { ...HemiGameUI.fields('input', {
                                    type: 'checkbox',
                                    'data-script-bool': path + '.' + i + '.once',
                                    ...HemiGameUI.props(e.once !== false ? 'checked' : ''),
                                }) }),
                            i18n('maker.campaignEditor.84')),
                        HemiGameUI.jsx("label", { className: 'cpg-field' },
                            i18n('maker.campaignEditor.85'),
                            HemiGameUI.content(timeUnit()),
                            ")",
                            HemiGameUI.jsx("input", { className: 'scn-in', type: 'number', min: '0', "data-script-field": HemiGameUI.label(path + '.' + i + '.cooldown_days'), defaultValue: e.cooldown_days || 0 })))),
                    HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn scn-danger', "data-list-remove": HemiGameUI.label(path), "data-index": HemiGameUI.label(i) },
                        HemiGameUI.content(events ? esc(i18n('sim.scriptmods.5')) : esc(i18n('sim.help.63'))),
                        ' ',
                        i18n('common.delete'))));
            }),
            HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-script-add": HemiGameUI.label(path) },
                '+ ',
                HemiGameUI.content(events ? i18n('sim.scriptmods.5') : i18n('sim.help.63')))));
    }
    function bindScriptForms(body) {
        body.querySelectorAll('[data-script-pages]').forEach((host) => {
            const path = host.dataset.scriptPages;
            HemiGameUI.scriptPages(host, {
                label: host.dataset.label,
                names: getP(path).map((e) => e.title || e.id),
                start: pageStarts.get(path),
                size: pageSize,
                choose(index) {
                    if (blockedDraft())
                        return;
                    pageStarts.set(path, index);
                    render();
                    body.querySelector(`[data-script-pages="${CSS.escape(path)}"] select`)?.focus();
                },
            });
        });
        body.querySelectorAll('[data-event-preview]').forEach((b) => (b.onclick = () => {
            const ev = getP(b.dataset.eventPreview);
            HemiCampaignEvents.show({ ...ev, presentation: ev.presentation || 'narrative' }, { preview: true, modName: S.title });
        }));
        body.querySelectorAll('[data-event-image]').forEach((el) => (el.onchange = () => {
            if (el.files[0])
                shrink(el.files[0], 1024, (url) => {
                    setP(el.dataset.eventImage, url);
                    touch();
                    render();
                });
        }));
        body.querySelectorAll('[data-event-clear-image]').forEach((b) => (b.onclick = () => {
            setP(b.dataset.eventClearImage, '');
            touch();
            render();
        }));
        body.querySelectorAll('[data-script-field]').forEach((el) => (el.oninput = () => {
            setP(el.dataset.scriptField, el.type === 'number' ? Math.max(0, Number(el.value) || 0) : el.value);
            touch();
        }));
        body.querySelectorAll('[data-script-bool]').forEach((el) => (el.onchange = () => {
            setP(el.dataset.scriptBool, el.checked);
            touch();
        }));
        body.querySelectorAll('[data-list-remove]').forEach((b) => (b.onclick = () => {
            getP(b.dataset.listRemove).splice(+b.dataset.index, 1);
            touch();
            render();
        }));
        body.querySelectorAll('[data-option-add]').forEach((b) => (b.onclick = () => {
            const p = b.dataset.optionAdd;
            setP(p, [...(getP(p) || []), { text: i18n('maker.campaignEditor.86'), effects: [] }]);
            touch();
            render();
        }));
        body.querySelectorAll('[data-script-add]').forEach((b) => (b.onclick = () => {
            const p = b.dataset.scriptAdd, event = p.endsWith('events');
            pageStarts.set(p, (getP(p) || []).length);
            setP(p, [
                ...(getP(p) || []),
                event
                    ? {
                        id: uid('ev'),
                        title: i18n('maker.campaignEditor.87'),
                        desc: '',
                        presentation: 'narrative',
                        trigger_only: true,
                        options: [{ text: i18n('maker.campaignEditor.88'), effects: [] }],
                    }
                    : {
                        id: uid('dc'),
                        title: i18n('maker.campaignEditor.89'),
                        desc: '',
                        cooldown_days: 30,
                        effects: [],
                    },
            ]);
            touch();
            render();
        }));
        body.querySelectorAll('[data-variable]').forEach((row) => {
            const k = row.dataset.variable;
            row.querySelector('[data-vvalue]').oninput = (e) => {
                if (Number.isFinite(+e.target.value)) {
                    S.variables[k] = +e.target.value;
                    touch();
                }
            };
            row.querySelector('[data-vname]').onchange = (e) => {
                const next = e.target.value.trim();
                if (!Tools.idOK(next) || (next !== k && Object.hasOwn(S.variables, next))) {
                    e.target.value = k;
                    return;
                }
                if (next !== k) {
                    S.variables[next] = S.variables[k];
                    delete S.variables[k];
                    touch();
                    render();
                }
            };
            row.querySelector('[data-vdel]').onclick = () => {
                delete S.variables[k];
                touch();
                render();
            };
        });
        body.querySelector('[data-vadd]')?.addEventListener('click', () => {
            S.variables[uid('var')] = 0;
            touch();
            render();
        });
    }
    // ---------------------------------------------------------------
    // 화면
    // ---------------------------------------------------------------
    const TABS = [
        ['info', i18n('maker.campaignEditor.90')],
        ['starts', i18n('maker.campaignEditor.91')],
        ['focus', i18n('sim.campaign.62')],
        ['articles', i18n('sim.news.10')],
        ['events', i18n('sim.scriptmods.5')],
        ['decisions', i18n('sim.help.63')],
        ['ops', i18n('maker.campaignEditor.92')],
        ['crises', i18n('sim.campaign.49')],
        ['endings', i18n('maker.campaignEditor.93')],
        ['adv', i18n('maker.campaignEditor.94')],
    ];
    // 국가 운영 탭(js/campaign-editor-ops.js)이 쓰는 편집기 기능
    const opsApi = () => ({ S, getP, setP, touch, render, esc, jsonField, detailMode, uid });
    function studioBar() {
        HemiGameUI.studioBar($('cpStudioBar'), {
            t: i18n,
            title: S.title,
            status: saveStatus,
            undo: !!past.length,
            redo: !!future.length,
            pending: !!rawPending.size,
            mode: detailMode,
            move: historyMove,
            validate: showIssues,
            discard() {
                rawPending.clear();
                render();
            },
            setMode(value) {
                detailMode = value;
                localStorage.setItem('hemicycleCampaignDetailMode', detailMode);
                render();
            },
        });
    }
    function historyMove(direction) {
        const from = direction === 'undo' ? past : future, to = direction === 'undo' ? future : past;
        if (!from.length)
            return;
        to.push(JSON.stringify(S));
        S = JSON.parse(from.pop());
        baseline = JSON.stringify(S);
        selFocus = S.focus.some((f) => f.id === selFocus) ? selFocus : null;
        touch();
        render();
    }
    function showIssues() {
        const issues = Tools.validate(S);
        // 오류(시험 플레이 전에 고쳐야 함) · 경고 · 확인 필요(정적 검사로는 단정할 수 없음 — 시험 플레이에서 확인)로 나눠, 누르면 그 항목으로 간다
        const LEVELS = [
            ['error', i18n('maker.campaignEditor.98')],
            ['warning', i18n('maker.campaignEditor.99')],
            ['check', i18n('maker.campaignEditor.100')],
        ], count = (l) => issues.filter((i) => i.level === l).length;
        const order = (l) => LEVELS.findIndex(([k]) => k === l);
        const sorted = issues
            .map((it, n) => [it, n])
            .sort((a, b) => order(a[0].level) - order(b[0].level) || a[1] - b[1])
            .map(([it]) => it);
        const head = !issues.length
            ? i18n('maker.campaignEditor.101')
            : !count('error')
                ? i18n('maker.campaignEditor.103', {
                    count: LEVELS.filter(([l]) => count(l))
                        .map(([l, t]) => i18n('maker.campaignEditor.102', { v: t, count: count(l) }))
                        .join(' · '),
                })
                : i18n('maker.campaignEditor.104', {
                    count: LEVELS.filter(([l]) => count(l))
                        .map(([l, t]) => i18n('maker.campaignEditor.102', { v: t, count: count(l) }))
                        .join(' · '),
                });
        HemiGameUI.surface($('cpIssues'), HemiGameUI.jsx("div", { className: 'cpe-issues' },
            HemiGameUI.jsx("div", { className: 'scn-row' },
                HemiGameUI.jsx("b", null, HemiGameUI.content(head)),
                HemiGameUI.jsx("span", { className: 'scn-grow' }),
                HemiGameUI.jsx("button", { "data-ic": '', type: 'button', className: 'scn-x', "data-close-issues": '', "aria-label": i18n('maker.campaignEditor.105') }, "\u2715")),
            HemiGameUI.content(sorted.map((i, n) => {
                const where = Tools.describe(S, i.path);
                return (HemiGameUI.jsx("button", { type: 'button', className: HemiGameUI.label('cpe-issue cpe-issue-' + i.level), "data-issue": HemiGameUI.label(n) },
                    HemiGameUI.jsx("span", { className: 'cpe-issue-level' }, HemiGameUI.content(LEVELS.find(([l]) => l === i.level)?.[1] ||
                        esc(i18n('maker.campaignEditor.99')))),
                    HemiGameUI.jsx("span", { className: 'cpe-issue-text' },
                        where ? (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                            HemiGameUI.jsx("b", null, where),
                            ': ')) : (''),
                        i.message),
                    HemiGameUI.jsx("code", null, i.path)));
            }) || HemiGameUI.jsx("p", { className: 'scn-dim' }, i18n('maker.campaignEditor.106'))),
            issues.length && !count('error') ? (HemiGameUI.jsx("p", { className: 'scn-dim' }, i18n('maker.campaignEditor.107'))) : ('')));
        $('cpIssues').querySelector('[data-close-issues]').onclick = () => $('cpIssues').replaceChildren();
        $('cpIssues')
            .querySelectorAll('[data-issue]')
            .forEach((b) => {
            b.onclick = () => goToIssue(sorted[+b.dataset.issue].path);
        });
    }
    // 검사 결과의 위치로 — 그 탭을 열고(방향성 · 격변 · 기사는 그 항목을 고르고) 해당 입력 칸이나 카드로 스크롤한다. 입력 중인 내용은 그대로 둔다
    function goToIssue(path) {
        const parts = String(path).split('.'), root = parts[0], index = Number(parts[1]);
        const nextTab = {
            starts: 'starts',
            world: 'starts',
            focus: 'focus',
            articles: 'articles',
            events: 'events',
            decisions: 'decisions',
            crises: 'crises',
            endings: 'endings',
            variables: 'adv',
            time: 'info',
            focusStyle: 'focus',
            playRules: 'info',
            resources: 'ops',
            facilities: 'ops',
            tech: 'ops',
            units: 'ops',
            trades: 'ops',
            buildSlots: 'ops',
            recruitSlots: 'ops',
        }[root] || 'info';
        if (nextTab === 'ops' && window.HemiCampaignOpsEditor)
            window.HemiCampaignOpsEditor.section =
                { buildSlots: 'facilities', recruitSlots: 'units' }[root] || root;
        if (root === 'focus' && S.focus[index])
            selFocus = S.focus[index].id;
        if (root === 'crises' && S.crises[index])
            selCrisis = S.crises[index].id;
        if (root === 'articles' && S.articles[index])
            selArticle = S.articles[index].id;
        parts.forEach((key, i) => {
            if ((key === 'events' || key === 'decisions') && /^\d+$/.test(parts[i + 1])) {
                pageStarts.set(parts.slice(0, i + 1).join('.'), Number(parts[i + 1]));
            }
        });
        tab = nextTab;
        render();
        const body = $('cpBody'), tries = [];
        for (let n = parts.length; n >= 2; n--)
            tries.push(parts.slice(0, n).join('.'));
        let target = null;
        for (const p of tries) {
            target = body.querySelector(`[data-script-field^="${CSS.escape(p)}"],[data-guide="${CSS.escape(p)}"],[data-json="${CSS.escape(p)}"],[data-guide^="${CSS.escape(p + '.')}"],[data-json^="${CSS.escape(p + '.')}"],[data-ops-field="${CSS.escape(p)}"],[data-amount="${CSS.escape(p)}"],[data-ops-pick="${CSS.escape(p)}"],[data-ops-item="${CSS.escape(p)}"]`);
            if (target)
                break;
        }
        if (!target && root === 'starts')
            target =
                parts[2] === 'worldBindings'
                    ? body.querySelector(`[data-wb="${index}"]`)
                    : body.querySelector(`[data-start="${index}"]`);
        if (!target && root === 'world')
            target = body.querySelector('[data-world-card]');
        if (!target)
            return;
        const card = target.closest('.cpg-rules, .cpe-json, .scn-cond, details, .scn-card') || target;
        card.scrollIntoView({ block: 'center' });
        card.classList.add('cpe-issue-target');
        setTimeout(() => card.classList.remove('cpe-issue-target'), 1600);
        if (target.matches('input,textarea,select'))
            target.focus({ preventScroll: true });
    }
    function render() {
        clearTimeout(redrawT);
        const oldWrap = document.querySelector('.cpe-tree-wrap');
        if (oldWrap)
            viewScroll = { left: oldWrap.scrollLeft, top: oldWrap.scrollTop };
        treeViewport?.destroy();
        treeViewport = null;
        studioBar();
        HemiGameUI.studioTabs($('cpTabs'), {
            tabs: TABS,
            current: tab,
            counts: {
                focus: S.focus.length,
                crises: S.crises.length,
                articles: S.articles.length,
                endings: S.endings.length,
            },
            choose(key) {
                tab = key;
                render();
            },
        });
        const body = $('cpBody');
        HemiGameUI.surface(body, {
            info: infoHtml,
            starts: startsHtml,
            focus: focusHtml,
            articles: articlesHtml,
            events: () => jsonField('events', i18n('maker.campaignEditor.108'), 'list', 10),
            decisions: () => jsonField('decisions', i18n('sim.help.63'), 'list', 10),
            ops: () => (window.HemiCampaignOpsEditor ? window.HemiCampaignOpsEditor.html(opsApi()) : ''),
            crises: crisesHtml,
            endings: endingsHtml,
            adv: advHtml,
        }[tab]());
        bindCommon(body);
        bindScriptForms(body);
        HemiCampaignGuide.bind(body, { get: getP, set: setP, touch, render, data: () => S });
        bindPlayRules(body);
        body.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => {
            tab = b.dataset.go;
            render();
        }));
        body.querySelectorAll('[data-starter]').forEach((b) => (b.onclick = async () => {
            await saveNow();
            S = Tools.starter(uid('cmp'));
            tab = 'focus';
            selFocus = 'opening';
            resetHistory();
            touch();
            render();
        }));
        ({
            info: () => { },
            starts: bindStarts,
            focus: bindFocus,
            articles: bindArticles,
            events: () => { },
            decisions: () => { },
            ops: () => { },
            crises: bindCrises,
            endings: bindEndings,
            adv: () => { },
        })[tab](body);
        if (window.HemiCampaignOpsEditor)
            window.HemiCampaignOpsEditor.bind(body, opsApi()); // 자원 양 칸은 결정 탭에도 있다
    }
    const timeUnit = () => S.time?.mode === 'realtime' ? i18n('sim.contentDate.7') : i18n('maker.campaignEditor.109');
    function infoHtml() {
        const time = HemiCampaignClock.config(S);
        return (HemiGameUI.jsx("div", { className: 'cpe-cols' },
            HemiGameUI.jsx("div", { className: 'scn-card' },
                '\n            ',
                HemiGameUI.jsx("div", { className: 'scn-h' }, i18n('maker.campaignEditor.110')),
                '\n            ',
                HemiGameUI.jsx("label", { className: 'scn-lab' }, i18n('sim.history.110')),
                HemiGameUI.jsx("input", { className: 'scn-in scn-title', "data-f": 'title', maxLength: '80', defaultValue: S.title }),
                '\n            ',
                HemiGameUI.jsx("div", { className: 'scn-grid2' },
                    HemiGameUI.jsx("div", null,
                        HemiGameUI.jsx("label", { className: 'scn-lab' }, i18n('sim.mappresets.6')),
                        HemiGameUI.jsx("input", { className: 'scn-in', "data-f": 'author', maxLength: '60', defaultValue: S.author })),
                    '\n                ',
                    HemiGameUI.jsx("div", null,
                        HemiGameUI.jsx("label", { className: 'scn-lab' }, i18n('maker.campaignEditor.111')),
                        HemiGameUI.jsx("input", { className: 'scn-in', "data-f": 'version', maxLength: '20', defaultValue: S.version }))),
                '\n            ',
                HemiGameUI.jsx("label", { className: 'scn-lab' }, i18n('maker.campaignEditor.112')),
                HemiGameUI.jsx("input", { className: 'scn-in', "data-f": 'description', maxLength: '200', defaultValue: S.description }),
                '\n            ',
                HemiGameUI.jsx("label", { className: 'scn-lab' }, i18n('maker.campaignEditor.113')),
                HemiGameUI.jsx("textarea", { className: 'scn-in', "data-f": 'lore', rows: '12' }, S.lore),
                '\n        ',
                HemiGameUI.jsx("section", { className: 'cpe-time-settings' },
                    HemiGameUI.jsx("div", { className: 'scn-h' }, i18n('maker.campaignEditor.114')),
                    '\n        ',
                    HemiGameUI.jsx("label", { className: 'cpg-field' },
                        i18n('maker.campaignEditor.115'),
                        HemiGameUI.jsx("select", { className: 'scn-in', "data-time": 'mode' },
                            HemiGameUI.jsx("option", { ...HemiGameUI.fields('option', {
                                    value: 'turn',
                                    ...HemiGameUI.props(time.mode === 'turn' ? 'selected' : ''),
                                }) }, i18n('maker.campaignEditor.116')),
                            HemiGameUI.jsx("option", { ...HemiGameUI.fields('option', {
                                    value: 'realtime',
                                    ...HemiGameUI.props(time.mode === 'realtime' ? 'selected' : ''),
                                }) }, i18n('maker.campaignEditor.117')))),
                    '\n        ',
                    HemiGameUI.jsx("label", { className: 'cpg-field' },
                        i18n('maker.campaignEditor.118'),
                        HemiGameUI.jsx("input", { className: 'scn-in', type: 'date', min: '0001-01-01', max: '9999-12-31', "data-time": 'startDate', defaultValue: time.startDate })),
                    '\n        ',
                    time.mode === 'realtime' ? (HemiGameUI.jsx("div", { className: 'scn-grid2' },
                        HemiGameUI.jsx("label", { className: 'cpg-field' },
                            i18n('maker.campaignEditor.119'),
                            HemiGameUI.jsx("input", { className: 'scn-in', type: 'number', min: '0', max: '23', step: '1', "data-time": 'startHour', defaultValue: HemiGameUI.label(time.startHour) })),
                        HemiGameUI.jsx("label", { className: 'cpg-field' },
                            i18n('maker.campaignEditor.120'),
                            HemiGameUI.jsx("select", { className: 'scn-in', "data-time": 'defaultSpeed' }, [1, 2, 3, 4, 5].map((n) => (HemiGameUI.jsx("option", { ...HemiGameUI.fields('option', {
                                    value: n,
                                    ...HemiGameUI.props(time.defaultSpeed === n ? 'selected' : ''),
                                }) }, HemiGameUI.content(n)))))))) : (''),
                    '\n        ',
                    HemiGameUI.jsx("p", { className: 'scn-dim' },
                        HemiGameUI.content(time.mode === 'turn'
                            ? esc(i18n('maker.campaignEditor.121'))
                            : esc(i18n('maker.campaignEditor.122'))),
                        ' ',
                        i18n('maker.campaignEditor.123'))),
                '\n        ',
                playRulesHtml()),
            HemiGameUI.jsx("div", { className: 'scn-card cpe-help' },
                '\n            ',
                HemiGameUI.jsx("div", { className: 'cpe-eyebrow' }, "FROM IDEA TO PLAYABLE STORY"),
                HemiGameUI.jsx("h2", null,
                    i18n('maker.campaignEditor.124'),
                    HemiGameUI.jsx("br", null),
                    i18n('maker.campaignEditor.125')),
                '\n            ',
                HemiGameUI.jsx("p", { className: 'scn-dim' }, i18n('maker.campaignEditor.126')),
                '\n            ',
                HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn scn-primary', "data-starter": '' }, i18n('maker.campaignEditor.127')),
                '\n            ',
                HemiGameUI.jsx("div", { className: 'cpe-launch-grid' }, [
                    ['starts', '01', esc(i18n('maker.campaignEditor.91'))],
                    ['focus', '02', esc(i18n('maker.campaignEditor.128'))],
                    ['crises', '03', esc(i18n('maker.campaignEditor.129'))],
                    ['endings', '04', esc(i18n('maker.campaignEditor.130'))],
                ].map(([key, n, title]) => (HemiGameUI.jsx("button", { type: 'button', "data-go": HemiGameUI.label(key) },
                    HemiGameUI.jsx("small", null, HemiGameUI.content(n)),
                    HemiGameUI.jsx("b", null, HemiGameUI.content(title)),
                    HemiGameUI.jsx("span", null, i18n('maker.campaignEditor.131')))))),
                '\n            ',
                HemiGameUI.jsx("div", { className: 'scn-h' }, i18n('maker.campaignEditor.132')),
                '\n            ',
                HemiGameUI.jsx("ol", { className: 'cpe-steps' },
                    '\n                ',
                    HemiGameUI.jsx("li", null,
                        HemiGameUI.jsx("b", null, i18n('maker.campaignEditor.91')),
                        " ",
                        i18n('maker.campaignEditor.133')),
                    '\n                ',
                    HemiGameUI.jsx("li", null,
                        HemiGameUI.jsx("b", null, i18n('sim.campaign.62')),
                        " ",
                        i18n('maker.campaignEditor.134'),
                        ' ',
                        HemiGameUI.jsx("code", null, i18n('maker.campaignEditor.22')),
                        i18n('maker.campaignEditor.135')),
                    '\n                ',
                    HemiGameUI.jsx("li", null,
                        HemiGameUI.jsx("b", null, i18n('sim.campaign.49')),
                        " ",
                        i18n('maker.campaignEditor.136'),
                        ' ',
                        HemiGameUI.jsx("code", null, "add_var"),
                        i18n('maker.campaignEditor.137'),
                        " ",
                        HemiGameUI.jsx("code", null, "var"),
                        i18n('maker.campaignEditor.138'),
                        " ",
                        HemiGameUI.jsx("code", null, i18n('maker.campaignEditor.24')),
                        "."),
                    '\n                ',
                    HemiGameUI.jsx("li", null,
                        HemiGameUI.jsx("b", null, i18n('maker.campaignEditor.93')),
                        " ",
                        i18n('maker.campaignEditor.139')),
                    '\n                ',
                    HemiGameUI.jsx("li", null,
                        '▶ ',
                        HemiGameUI.jsx("b", null, i18n('maker.campaignEditor.140')),
                        " ",
                        i18n('maker.campaignEditor.141')),
                    '\n            '),
                '\n            ',
                HemiGameUI.jsx("div", { className: 'scn-dim scn-small' }, i18n('maker.campaignEditor.142')),
                '\n        ')));
    }
    function startsHtml() {
        return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            HemiGameUI.jsx("div", { className: 'scn-card' },
                HemiGameUI.jsx("div", { className: 'scn-h' },
                    i18n('maker.campaignEditor.91'),
                    ' ',
                    HemiGameUI.jsx("span", { className: 'scn-n' }, HemiGameUI.content(S.starts.length))),
                '\n            ',
                HemiGameUI.jsx("div", { className: 'scn-dim scn-small' }, i18n('maker.campaignEditor.143')),
                '\n            ',
                S.starts.map((s, i) => (HemiGameUI.jsx("div", { className: 'scn-cond', "data-start": HemiGameUI.label(i) },
                    '\n                ',
                    HemiGameUI.jsx("div", { className: 'scn-row' },
                        HemiGameUI.jsx("input", { className: 'scn-in scn-grow', "data-sf": 'name', defaultValue: s.name, placeholder: i18n('maker.campaignEditor.144') }),
                        HemiGameUI.jsx("button", { "data-ic": '', type: 'button', className: 'scn-x', "data-del": '', title: i18n('sim.coup.71') }, "\u2715")),
                    '\n                ',
                    HemiGameUI.jsx("textarea", { className: 'scn-in', "data-sf": 'desc', rows: '2', placeholder: i18n('maker.campaignEditor.145') }, s.desc),
                    '\n                ',
                    HemiGameUI.jsx("div", { className: 'scn-row' },
                        HemiGameUI.jsx("div", { className: 'scn-seg' },
                            HemiGameUI.jsx("button", { type: 'button', "data-kind": 'preset', className: HemiGameUI.label(s.kind !== 'save' ? 'on' : '') }, i18n('maker.campaignEditor.146')),
                            HemiGameUI.jsx("button", { type: 'button', "data-kind": 'save', className: HemiGameUI.label(s.kind === 'save' ? 'on' : '') }, i18n('maker.campaignEditor.147'))),
                        '\n                    ',
                        s.kind === 'save' ? (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                            HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-pick": '' }, HemiGameUI.content(s.state
                                ? esc(i18n('maker.campaignEditor.148'))
                                : esc(i18n('maker.campaignEditor.149')))),
                            HemiGameUI.jsx("span", { className: 'scn-dim' }, HemiGameUI.content(s.state
                                ? `🏛 ${esc(s.state.config?.nationName || s.saveName || esc(i18n('maker.campaignEditor.150')))}`
                                : '')),
                            HemiGameUI.jsx("input", { ...HemiGameUI.fields('input', {
                                    type: 'file',
                                    accept: '.hemi,.json,application/json',
                                    'data-file': '',
                                    hidden: '',
                                }) }))) : (HemiGameUI.jsx("select", { className: 'scn-in', "data-preset": '' }, presets
                            .filter((p) => !p.comingSoon)
                            .map((p) => (HemiGameUI.jsx("option", { ...HemiGameUI.fields('option', {
                                value: esc(p.id),
                                ...HemiGameUI.props(p.id === s.preset ? 'selected' : ''),
                            }) },
                            p.title,
                            HemiGameUI.content(p.date ? ` — ${esc(p.date)}` : ''))))))),
                    '\n            '))),
                '\n            ',
                HemiGameUI.jsx("div", { className: 'scn-row' },
                    HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-add-start": '' }, i18n('maker.campaignEditor.151')))),
            worldCardHtml()));
    }
    // 플레이 규칙 — 플레이어가 화면에서 직접 고치지 못하게 잠글 항목 (지금은 세계지도 영토 · 경제권). 쓰지 않으면 파일에 칸을 만들지 않는다
    const LOCK_LABEL = {
        parties: [i18n('maker.campaignEditor.152'), i18n('maker.campaignEditor.153')],
        seats: [i18n('maker.campaignEditor.154'), i18n('maker.campaignEditor.155')],
        elections: [i18n('maker.campaignEditor.156'), i18n('maker.campaignEditor.157')],
        government: [i18n('maker.campaignEditor.158'), i18n('maker.campaignEditor.159')],
        opinion: [i18n('maker.campaignEditor.160'), i18n('maker.campaignEditor.161')],
        economy: [i18n('maker.campaignEditor.162'), i18n('maker.campaignEditor.163')],
        worldMap: [i18n('maker.campaignEditor.164'), i18n('maker.campaignEditor.165')],
        economicRegions: [i18n('sim.sidenav.2'), i18n('maker.campaignEditor.166')],
    };
    const RULES_PRESET = [
        'parties',
        'seats',
        'elections',
        'government',
        'opinion',
        'economy',
        'worldMap',
        'economicRegions',
    ]; // 규칙에 따라 플레이
    function playRulesHtml() {
        const locks = S.playRules &&
            typeof S.playRules === 'object' &&
            S.playRules.locks &&
            typeof S.playRules.locks === 'object'
            ? S.playRules.locks
            : {};
        return (HemiGameUI.jsx("section", { className: 'cpe-time-settings', "data-play-rules": '' },
            HemiGameUI.jsx("div", { className: 'scn-h' }, i18n('maker.campaignEditor.167')),
            '\n        ',
            HemiGameUI.jsx("p", { className: 'scn-dim' }, i18n('maker.campaignEditor.168')),
            '\n        ',
            HemiGameUI.jsx("div", { className: 'scn-row' },
                HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-lock-preset": 'rules' }, i18n('maker.campaignEditor.169')),
                HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-lock-preset": 'free' }, i18n('maker.campaignEditor.170'))),
            '\n        ',
            Tools.LOCKS.map((k) => (HemiGameUI.jsx("label", { className: 'scn-check' },
                HemiGameUI.jsx("input", { ...HemiGameUI.fields('input', {
                        type: 'checkbox',
                        'data-lock': k,
                        ...HemiGameUI.props(locks[k] === true ? 'checked' : ''),
                    }) }),
                HemiGameUI.jsx("span", null,
                    HemiGameUI.jsx("b", null, HemiGameUI.content(LOCK_LABEL[k][0])),
                    ' — ',
                    HemiGameUI.content(LOCK_LABEL[k][1])))))));
    }
    function bindPlayRules(body) {
        body.querySelectorAll('[data-lock-preset]').forEach((b) => {
            b.onclick = () => {
                if (b.dataset.lockPreset === 'rules')
                    S.playRules = {
                        ...(S.playRules && typeof S.playRules === 'object' && !Array.isArray(S.playRules)
                            ? S.playRules
                            : {}),
                        locks: Object.fromEntries(RULES_PRESET.map((k) => [k, true])),
                    };
                else if (S.playRules && typeof S.playRules === 'object') {
                    delete S.playRules.locks;
                    if (!Object.keys(S.playRules).length)
                        delete S.playRules;
                }
                touch();
                render();
            };
        });
        body.querySelectorAll('[data-play-rules] [data-lock]').forEach((cb) => {
            cb.onchange = () => {
                const rules = S.playRules && typeof S.playRules === 'object' && !Array.isArray(S.playRules)
                    ? S.playRules
                    : (S.playRules = {});
                const locks = rules.locks && typeof rules.locks === 'object' && !Array.isArray(rules.locks)
                    ? rules.locks
                    : (rules.locks = {});
                if (cb.checked)
                    locks[cb.dataset.lock] = true;
                else
                    delete locks[cb.dataset.lock];
                if (!Object.keys(locks).length)
                    delete rules.locks;
                if (!Object.keys(rules).length)
                    delete S.playRules;
                touch();
            };
        });
    }
    // 세계지도 연결 — 영토 조건 · 효과에서 쓸 나라(열쇠)를 정하고, 시작 나라마다 그 세이브의 실제 국가(세계 › 국가 순위)에 연결한다
    const worldCountries = () => (S.world && Array.isArray(S.world.countries) ? S.world.countries : []);
    function worldCardHtml() {
        const list = worldCountries(), cat = Tools.worldCatalog(S);
        return (HemiGameUI.jsx("div", { className: 'scn-card', "data-world-card": '' },
            HemiGameUI.jsx("div", { className: 'scn-h' },
                i18n('maker.campaignEditor.171'),
                ' ',
                HemiGameUI.jsx("span", { className: 'scn-n' }, HemiGameUI.content(list.length))),
            '\n            ',
            HemiGameUI.jsx("div", { className: 'scn-dim scn-small' },
                i18n('maker.campaignEditor.172'),
                " ",
                HemiGameUI.jsx("b", null, i18n('maker.campaignEditor.173')),
                ' ',
                i18n('maker.campaignEditor.174'),
                " ",
                HemiGameUI.jsx("b", null, i18n('maker.campaignEditor.175')),
                ' ',
                i18n('maker.campaignEditor.176')),
            '\n            ',
            list.map((c, i) => (HemiGameUI.jsx("div", { className: 'scn-row', "data-wc": HemiGameUI.label(i) },
                HemiGameUI.jsx("input", { className: 'scn-in', "data-wckey": '', defaultValue: c.key, placeholder: i18n('maker.campaignEditor.177'), "aria-label": i18n('maker.campaignEditor.178') }),
                HemiGameUI.jsx("input", { className: 'scn-in scn-grow', "data-wcname": '', defaultValue: c.name || '', placeholder: i18n('maker.campaignEditor.179'), "aria-label": i18n('sim.vassals.39') }),
                HemiGameUI.jsx("button", { "data-ic": '', type: 'button', className: 'scn-x', "data-wcdel": '', title: i18n('sim.coup.71'), "aria-label": i18n('maker.campaignEditor.180') }, "\u2715")))),
            '\n            ',
            HemiGameUI.jsx("div", { className: 'scn-row' },
                HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-wcadd": '' }, i18n('maker.campaignEditor.181'))),
            '\n            ',
            list.length
                ? S.starts.map((s, i) => {
                    const info = cat.starts[i];
                    return (HemiGameUI.jsx("div", { className: 'scn-cond', "data-wb": HemiGameUI.label(i) },
                        HemiGameUI.jsx("div", { className: 'scn-row' },
                            HemiGameUI.jsx("b", null, s.name || esc(i18n('maker.campaignEditor.182'))),
                            HemiGameUI.jsx("span", { className: 'scn-dim' }, HemiGameUI.content(!info.hasState
                                ? esc(i18n('maker.campaignEditor.183'))
                                : info.hasMap
                                    ? esc(i18n('maker.campaignEditor.184', {
                                        regions: info.regions.length,
                                        rows: info.rows.length,
                                    }))
                                    : esc(i18n('maker.campaignEditor.185'))))),
                        '\n                ',
                        info.hasState ? (HemiGameUI.jsx("div", { className: 'scn-grid2' }, list.map((c) => {
                            const cur = (s.worldBindings && s.worldBindings[c.key]) || '';
                            return (HemiGameUI.jsx("label", { className: 'cpg-field' },
                                HemiGameUI.jsx("span", null, c.name || c.key),
                                HemiGameUI.jsx("select", { className: 'scn-in', "data-wbkey": c.key, "aria-label": i18n('maker.campaignEditor.linkCountry', {
                                        name: c.name || c.key,
                                    }) },
                                    HemiGameUI.jsx("option", { value: '' }, i18n('maker.campaignEditor.186')),
                                    info.rows.map((r) => (HemiGameUI.jsx("option", { ...HemiGameUI.fields('option', {
                                            value: esc(r.id),
                                            ...HemiGameUI.props(r.id === cur ? 'selected' : ''),
                                        }) }, r.name))),
                                    cur && !info.rows.some((r) => r.id === cur) ? (HemiGameUI.jsx("option", { ...HemiGameUI.fields('option', {
                                            value: esc(cur),
                                            selected: '',
                                        }) },
                                        '⚠ ',
                                        cur,
                                        " ",
                                        i18n('maker.campaignEditor.187'))) : (''))));
                        }))) : ('')));
                })
                : ''));
    }
    function bindWorldCard(body) {
        const card = body.querySelector('[data-world-card]');
        if (!card)
            return;
        const list = () => {
            if (!S.world || typeof S.world !== 'object' || Array.isArray(S.world))
                S.world = {};
            if (!Array.isArray(S.world.countries))
                S.world.countries = [];
            return S.world.countries;
        };
        card.querySelector('[data-wcadd]').onclick = () => {
            const l = list();
            let n = l.length + 1, key;
            do {
                key = 'country' + n++;
            } while (l.some((c) => c.key === key));
            l.push({ key, name: '' });
            touch();
            render();
        };
        card.querySelectorAll('[data-wc]').forEach((row) => {
            const i = +row.dataset.wc, c = list()[i];
            row.querySelector('[data-wcname]').oninput = (e) => {
                c.name = e.target.value;
                touch();
            };
            row.querySelector('[data-wckey]').onchange = (e) => {
                const next = e.target.value.trim();
                if (next === c.key)
                    return;
                if (!Tools.renameCountry(S, c.key, next)) {
                    e.target.value = c.key;
                    alertBox(i18n('maker.campaignEditor.188'));
                    return;
                }
                touch();
                render();
            };
            row.querySelector('[data-wcdel]').onclick = () => {
                list().splice(i, 1);
                S.starts.forEach((s) => {
                    if (s.worldBindings && typeof s.worldBindings === 'object')
                        delete s.worldBindings[c.key];
                });
                touch();
                render();
            };
        });
        card.querySelectorAll('[data-wb]').forEach((box) => {
            const s = S.starts[+box.dataset.wb];
            box.querySelectorAll('[data-wbkey]').forEach((sel) => {
                sel.onchange = () => {
                    if (!s.worldBindings || typeof s.worldBindings !== 'object' || Array.isArray(s.worldBindings))
                        s.worldBindings = {};
                    if (sel.value)
                        s.worldBindings[sel.dataset.wbkey] = sel.value;
                    else
                        delete s.worldBindings[sel.dataset.wbkey];
                    touch();
                };
            });
        });
    }
    // 방향성 트리 — 왼쪽 그림(끌어서 옮김, 칸에 맞춤), 오른쪽 고른 방향성 칸
    // 상자 크기 · 간격은 시나리오의 중점 디자인(focusStyle)을 따른다 (js/focusview.js)
    let FW = 124, FH = 116, FGX = 22, FGY = 30;
    let FP = 16;
    const fstyle = () => {
        const st = window.HemiFocusView ? HemiFocusView.style(S) : { width: 150, height: 70, gapX: 26, gapY: 40 };
        FW = st.width;
        FH = st.height;
        FGX = st.gapX;
        FGY = st.gapY;
        FP = HemiFocusView.padding(S, st);
        return st;
    };
    const fpos = (f) => ({ x: FP + (Number(f.x) || 0) * (FW + FGX), y: FP + (Number(f.y) || 0) * (FH + FGY) });
    function focusHtml() {
        const st = fstyle();
        const list = S.focus;
        const cols = Math.max(4, ...list.map((f) => (Number(f.x) || 0) + 2)), rows = Math.max(3, ...list.map((f) => (Number(f.y) || 0) + 2));
        const W = FP * 2 + cols * (FW + FGX), H = FP * 2 + rows * (FH + FGY);
        let lines = '';
        const byId = (id) => list.find((f) => f.id === id);
        list.forEach((f) => {
            const b = fpos(f);
            const link = (id, dash) => {
                const a = byId(id);
                if (!a)
                    return;
                const p = fpos(a);
                const x1 = p.x + FW / 2, y1 = p.y + FH, x2 = b.x + FW / 2, y2 = b.y, my = (y1 + y2) / 2;
                lines = (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    HemiGameUI.content(lines),
                    HemiGameUI.content(HemiGameUI.jsx("path", { ...HemiGameUI.fields('path', {
                            d: 'M' + x1 + ',' + y1 + ' V' + my + ' H' + x2 + ' V' + y2,
                            class: 'cpe-link',
                            ...HemiGameUI.props(dash ? 'stroke-dasharray="5 4"' : ''),
                        }) }))));
            };
            (f.prereq || []).forEach((id) => link(id, false));
            (f.any || []).forEach((id) => link(id, true));
            (f.exclusive || []).forEach((id) => {
                const a = byId(id);
                if (!a || id < f.id)
                    return;
                const p = fpos(a);
                lines = (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    HemiGameUI.content(lines),
                    HemiGameUI.content(HemiGameUI.jsx("line", { x1: HemiGameUI.label(p.x + FW / 2), y1: HemiGameUI.label(p.y + FH / 2), x2: HemiGameUI.label(b.x + FW / 2), y2: HemiGameUI.label(b.y + FH / 2), className: 'cpe-excl' }))));
            });
        });
        const f = list.find((x) => x.id === selFocus);
        const others = list.filter((x) => f && x.id !== f.id);
        const chips = (key) => others.map((o) => (HemiGameUI.jsx("button", { type: 'button', className: HemiGameUI.label('cpe-chip ' + ((f[key] || []).includes(o.id) ? 'on' : '')), "data-chip": HemiGameUI.label(key), "data-id": o.id }, o.title || o.id))) || HemiGameUI.jsx("span", { className: 'scn-dim' }, i18n('maker.campaignEditor.189'));
        const fs = S.focusStyle || {};
        const design = (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            HemiGameUI.jsx("div", { className: 'scn-card' },
                HemiGameUI.jsx("div", { className: 'scn-h' }, i18n('maker.campaignEditor.190')),
                HemiGameUI.jsx("p", { className: 'scn-dim' }, i18n('maker.campaignEditor.191')),
                HemiGameUI.jsx("div", { className: 'cpe-style-choices' }, [
                    [
                        'illustration',
                        esc(i18n('maker.campaignEditor.192')),
                        esc(i18n('maker.campaignEditor.193')),
                    ],
                    [
                        'default',
                        esc(i18n('maker.campaignEditor.194')),
                        esc(i18n('maker.campaignEditor.195')),
                    ],
                    [
                        'dossier',
                        esc(i18n('maker.campaignEditor.196')),
                        esc(i18n('maker.campaignEditor.197')),
                    ],
                    [
                        'medal',
                        esc(i18n('maker.campaignEditor.198')),
                        esc(i18n('maker.campaignEditor.199')),
                    ],
                ].map(([k, t, d]) => (HemiGameUI.jsx("button", { type: 'button', "data-style-preset": HemiGameUI.label(k) },
                    HemiGameUI.jsx("b", null, HemiGameUI.content(t)),
                    HemiGameUI.jsx("small", null, HemiGameUI.content(d))))))),
            detailMode === 'json' ? (HemiGameUI.jsx("details", { ...HemiGameUI.fields('details', {
                    class: 'scn-card cpe-design',
                    ...HemiGameUI.props(fs.template || fs.css ? 'open' : ''),
                }) },
                HemiGameUI.jsx("summary", { className: 'scn-h' },
                    i18n('maker.campaignEditor.200'),
                    ' ',
                    fs.template || fs.css ? (HemiGameUI.jsx("span", { className: 'scn-n' }, i18n('maker.campaignEditor.201'))) : (HemiGameUI.jsx("span", { className: 'scn-n' }, i18n('maker.campaignEditor.202')))),
                '\n            ',
                HemiGameUI.jsx("div", { className: 'scn-dim scn-small' },
                    i18n('maker.campaignEditor.203'),
                    " ",
                    HemiGameUI.jsx("code", null, '{{icon}}'),
                    ' ',
                    HemiGameUI.jsx("code", null, '{{iconUrl}}'),
                    " ",
                    HemiGameUI.jsx("code", null, '{{title}}'),
                    " ",
                    HemiGameUI.jsx("code", null, '{{daysText}}'),
                    ' ',
                    HemiGameUI.jsx("code", null, '{{days}}'),
                    " ",
                    HemiGameUI.jsx("code", null, '{{status}}'),
                    " ",
                    HemiGameUI.jsx("code", null, '{{statusText}}'),
                    ' ',
                    HemiGameUI.jsx("code", null, '{{progress}}'),
                    " ",
                    HemiGameUI.jsx("code", null, '{{desc}}'),
                    " ",
                    HemiGameUI.jsx("code", null, '{{id}}'),
                    i18n('maker.campaignEditor.204'),
                    " ",
                    HemiGameUI.jsx("code", null, i18n('maker.campaignEditor.205')),
                    i18n('maker.campaignEditor.206')),
                '\n            ',
                HemiGameUI.jsx("div", { className: 'scn-row' },
                    HemiGameUI.jsx("span", { className: 'scn-dim' }, i18n('maker.campaignEditor.207')),
                    HemiGameUI.jsx("input", { className: 'scn-in scn-num', type: 'number', "data-fs": 'width', defaultValue: fs.width ?? '', placeholder: '124' }),
                    HemiGameUI.jsx("span", { className: 'scn-dim' }, i18n('maker.campaignEditor.208')),
                    HemiGameUI.jsx("input", { className: 'scn-in scn-num', type: 'number', "data-fs": 'height', defaultValue: fs.height ?? '', placeholder: '116' }),
                    HemiGameUI.jsx("span", { className: 'scn-dim' }, i18n('maker.campaignEditor.209')),
                    HemiGameUI.jsx("input", { className: 'scn-in scn-num', type: 'number', "data-fs": 'gapX', defaultValue: fs.gapX ?? '', placeholder: '22' }),
                    HemiGameUI.jsx("input", { className: 'scn-in scn-num', type: 'number', "data-fs": 'gapY', defaultValue: fs.gapY ?? '', placeholder: '30' })),
                '\n            ',
                HemiGameUI.jsx("label", { className: 'scn-lab' }, i18n('maker.campaignEditor.210')),
                HemiGameUI.jsx("textarea", { ...HemiGameUI.fields('textarea', {
                        class: 'scn-in scn-code',
                        rows: '3',
                        spellcheck: 'false',
                        'data-fs': 'template',
                        placeholder: HemiFocusView.EXAMPLE.template,
                    }) }, fs.template || ''),
                '\n            ',
                HemiGameUI.jsx("label", { className: 'scn-lab' }, i18n('maker.campaignEditor.211')),
                HemiGameUI.jsx("textarea", { ...HemiGameUI.fields('textarea', {
                        class: 'scn-in scn-code',
                        rows: '6',
                        spellcheck: 'false',
                        'data-fs': 'css',
                        placeholder: '.hf-node .medal { ... }  .hf-done .medal { ... }',
                    }) }, fs.css || ''),
                '\n            ',
                HemiGameUI.jsx("div", { className: 'scn-row' },
                    HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-fs-example": '' }, i18n('maker.campaignEditor.212')),
                    HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-fs-reset": '' }, i18n('maker.campaignEditor.213')),
                    HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-fs-apply": '' }, i18n('maker.campaignEditor.63'))))) : ('')));
        return (HemiGameUI.jsx("div", { className: 'cpe-focus' },
            HemiGameUI.jsx("div", { className: 'cpe-focus-left' },
                '\n            ',
                HemiGameUI.jsx("div", { className: 'scn-card cpe-tree-card' },
                    HemiGameUI.jsx("div", { className: 'cpe-eyebrow' }, "DIRECTION TREE / DESIGN CANVAS"),
                    HemiGameUI.jsx("div", { className: 'scn-row' },
                        HemiGameUI.jsx("div", { className: 'scn-h' }, i18n('maker.campaignEditor.214')),
                        HemiGameUI.jsx("span", { className: 'scn-grow' }),
                        HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn scn-primary', "data-add-focus": '' }, i18n('maker.campaignEditor.215')),
                        HemiGameUI.jsx("button", { ...HemiGameUI.fields('button', {
                                type: 'button',
                                class: 'scn-btn',
                                'data-branch': '',
                                ...HemiGameUI.props(f ? '' : 'disabled'),
                            }) }, i18n('maker.campaignEditor.218')),
                        HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-layout": '' }, i18n('maker.campaignEditor.219'))),
                    '\n            ',
                    HemiGameUI.jsx("div", { className: 'cpe-canvas-tools' },
                        HemiGameUI.jsx("input", { className: 'scn-in', id: 'cpFocusSearch', type: 'search', placeholder: i18n('maker.campaignEditor.216'), "aria-label": i18n('maker.campaignEditor.217'), defaultValue: search }),
                        HemiGameUI.jsx("select", { className: 'scn-in', id: 'cpLinkTool', "aria-label": i18n('maker.campaignEditor.220') },
                            HemiGameUI.jsx("option", { value: '' }, i18n('maker.campaignEditor.221')),
                            [
                                ['prereq', esc(i18n('maker.campaignEditor.222'))],
                                ['any', esc(i18n('maker.campaignEditor.223'))],
                                ['exclusive', esc(i18n('maker.campaignEditor.224'))],
                            ].map(([k, t]) => (HemiGameUI.jsx("option", { ...HemiGameUI.fields('option', {
                                    value: k,
                                    ...HemiGameUI.props(linkTool === k ? 'selected' : ''),
                                }) }, HemiGameUI.content(t))))),
                        HemiGameUI.jsx("span", { className: 'scn-grow' }),
                        HemiGameUI.jsx("button", { "data-ic": '', type: 'button', className: 'scn-btn', "data-zoom": 'out', "aria-label": i18n('sim.union.54') }, "\u2796"),
                        HemiGameUI.jsx("output", { id: 'cpZoomLabel' },
                            HemiGameUI.content(Math.round(zoom * 100)),
                            "%"),
                        HemiGameUI.jsx("button", { "data-ic": '', type: 'button', className: 'scn-btn', "data-zoom": 'in', "aria-label": i18n('sim.union.53') }, "\u2795"),
                        HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-fit": '' }, i18n('sim.campaign.92'))),
                    '\n            ',
                    linkTool ? (HemiGameUI.jsx("p", { className: 'cpe-connect-hint' }, HemiGameUI.content(f
                        ? i18n('maker.campaignEditor.225', { title: esc(f.title) })
                        : esc(i18n('maker.campaignEditor.226'))))) : (''),
                    '\n                ',
                    HemiGameUI.jsx("div", { className: 'scn-dim scn-small' }, i18n('maker.campaignEditor.228')),
                    '\n                ',
                    HemiGameUI.jsx("div", { className: 'cpe-tree-wrap', tabIndex: '0', "aria-label": i18n('maker.campaignEditor.227') },
                        HemiGameUI.jsx("div", { className: 'cpe-tree-scale', style: HemiGameUI.style('width:' + W * zoom + 'px;height:' + H * zoom + 'px') },
                            HemiGameUI.jsx("div", { className: 'cpe-tree', id: 'cpeTree', style: HemiGameUI.style('width:' +
                                    W +
                                    'px;height:' +
                                    H +
                                    'px;transform:scale(' +
                                    zoom +
                                    ');transform-origin:top left;background-size:' +
                                    (FW + FGX) +
                                    'px ' +
                                    (FH + FGY) +
                                    'px') },
                                window.HemiFocusView ? HemiFocusView.styleTag(st, '#cpeTree') : '',
                                '\n                    ',
                                HemiGameUI.jsx("svg", { width: HemiGameUI.label(W), height: HemiGameUI.label(H), className: 'cpe-tree-svg' }, lines),
                                '\n                    ',
                                list.map((x) => {
                                    const p = fpos(x);
                                    return (HemiGameUI.jsx("button", { type: 'button', "aria-label": x.title || x.id, "aria-pressed": HemiGameUI.label(x.id === selFocus), title: x.desc || x.title || x.id, className: HemiGameUI.label('cpe-node hf-node ' +
                                            (x.id === selFocus ? 'hf-current sel' : 'hf-available')), "data-node": x.id, style: HemiGameUI.style('left:' +
                                            p.x +
                                            'px;top:' +
                                            p.y +
                                            'px;width:' +
                                            FW +
                                            'px;height:' +
                                            FH +
                                            'px') }, window.HemiFocusView
                                        ? HemiFocusView.inner(x, {
                                            status: x.id === selFocus ? 'current' : 'available',
                                            daysText: esc(i18n('maker.campaignEditor.229', {
                                                days: Number(x.days) || 0,
                                            })),
                                        }, st)
                                        : esc(x.title || x.id)));
                                }),
                                '\n                '))),
                    HemiGameUI.jsx("div", { className: 'cpe-canvas-foot' },
                        HemiGameUI.jsx("span", null, i18n('maker.campaignEditor.230')),
                        HemiGameUI.jsx("span", null, i18n('maker.campaignEditor.231')),
                        HemiGameUI.jsx("span", { className: 'cpe-red' }, i18n('maker.campaignEditor.232')),
                        HemiGameUI.jsx("span", { className: 'scn-grow' }),
                        HemiGameUI.content(list.length),
                        i18n('maker.campaignEditor.233'))),
                design),
            '\n            ',
            HemiGameUI.jsx("div", { className: 'scn-card cpe-side' }, f ? (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                '\n                ',
                HemiGameUI.jsx("div", { className: 'scn-row' },
                    HemiGameUI.jsx("div", { className: 'scn-h' }, f.title || esc(i18n('sim.campaign.48'))),
                    HemiGameUI.jsx("span", { className: 'scn-grow' }),
                    modeSeg(),
                    HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-duplicate": '' }, i18n('maker.campaignEditor.234')),
                    HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn scn-danger', "data-del-focus": '' }, i18n('sim.history.60'))),
                '\n                ',
                detailMode === 'json' ? (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    HemiGameUI.jsx("div", { className: 'scn-dim scn-small' }, i18n('maker.campaignEditor.235')),
                    objJson(`focus.${list.indexOf(f)}`, 26),
                    HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn scn-primary', "data-objapply": HemiGameUI.label('focus.' + list.indexOf(f)) }, i18n('maker.campaignEditor.236')))) : (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    '\n                ',
                    HemiGameUI.jsx("div", { className: 'scn-grid2' },
                        HemiGameUI.jsx("div", null,
                            HemiGameUI.jsx("label", { className: 'scn-lab' }, i18n('maker.campaignEditor.237')),
                            HemiGameUI.jsx("input", { className: 'scn-in', "data-ff": 'id', defaultValue: f.id })),
                        HemiGameUI.jsx("div", null,
                            HemiGameUI.jsx("label", { className: 'scn-lab' }, i18n('maker.campaignEditor.238')),
                            HemiGameUI.jsx("div", { className: 'scn-row' },
                                HemiGameUI.jsx("input", { ...HemiGameUI.fields('input', {
                                        class: 'scn-in',
                                        'data-ff': 'icon',
                                        maxlength: '4',
                                        value: esc(f.icon || ''),
                                        placeholder: '🏛',
                                        style: 'width:60px',
                                        ...HemiGameUI.props(f.iconImage
                                            ? `disabled title="${esc(i18n('maker.campaignEditor.239'))}"`
                                            : ''),
                                    }) }),
                                f.iconImage ? (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                                    HemiGameUI.jsx("img", { className: 'cpe-icon-prev', src: f.iconImage, alt: '' }),
                                    HemiGameUI.jsx("button", { "data-ic": '', type: 'button', className: 'scn-x', "data-icon-del": '', title: i18n('maker.campaignEditor.64') }, "\u2715"))) : (''),
                                HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-icon-img": '' }, HemiGameUI.content(f.iconImage
                                    ? esc(i18n('maker.campaignEditor.240'))
                                    : esc(i18n('maker.campaignEditor.241')))),
                                HemiGameUI.jsx("input", { ...HemiGameUI.fields('input', {
                                        type: 'file',
                                        accept: 'image/*',
                                        'data-icon-file': '',
                                        hidden: '',
                                    }) })))),
                    '\n                ',
                    HemiGameUI.jsx("p", { className: 'scn-dim' },
                        HemiGameUI.content(st.template || st.layout === 'classic'
                            ? esc(i18n('maker.campaignEditor.242') + ' ')
                            : ''),
                        i18n('maker.campaignEditor.243')),
                    '\n                ',
                    HemiGameUI.jsx("div", { className: 'scn-grid2' },
                        HemiGameUI.jsx("label", { className: 'cpg-field' },
                            i18n('maker.campaignEditor.244'),
                            HemiGameUI.jsx("input", { className: 'scn-in', type: 'number', min: '50', max: '200', "data-art": 'scale', defaultValue: f.art?.scale ?? 100 })),
                        HemiGameUI.jsx("label", { className: 'cpg-field' },
                            i18n('maker.campaignEditor.245'),
                            HemiGameUI.jsx("input", { className: 'scn-in', type: 'number', min: '-120', max: '120', "data-art": 'x', defaultValue: f.art?.x ?? 0 })),
                        HemiGameUI.jsx("label", { className: 'cpg-field' },
                            i18n('maker.campaignEditor.246'),
                            HemiGameUI.jsx("input", { className: 'scn-in', type: 'number', min: '-120', max: '120', "data-art": 'y', defaultValue: f.art?.y ?? 0 })),
                        HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-art-reset": '' }, i18n('maker.campaignEditor.247'))),
                    '\n                ',
                    HemiGameUI.jsx("label", { className: 'scn-lab' }, i18n('sim.history.110')),
                    HemiGameUI.jsx("input", { className: 'scn-in', "data-ff": 'title', defaultValue: f.title }),
                    '\n                ',
                    HemiGameUI.jsx("div", { className: 'scn-grid2' },
                        HemiGameUI.jsx("div", null,
                            HemiGameUI.jsx("label", { className: 'scn-lab' },
                                i18n('maker.campaignEditor.248'),
                                " ",
                                HemiGameUI.content(timeUnit())),
                            HemiGameUI.jsx("input", { className: 'scn-in', type: 'number', min: '0', "data-ff": 'days', defaultValue: f.days })),
                        HemiGameUI.jsx("div", null,
                            HemiGameUI.jsx("label", { className: 'scn-lab' }, i18n('maker.campaignEditor.249')),
                            HemiGameUI.jsx("input", { className: 'scn-in', "data-ff": 'event', defaultValue: f.event || '' }))),
                    '\n                ',
                    HemiGameUI.jsx("label", { className: 'cpg-field' },
                        i18n('maker.campaignEditor.250'),
                        HemiGameUI.jsx("select", { className: 'scn-in', "data-ff": 'article' },
                            HemiGameUI.jsx("option", { value: '' }, i18n('sim.contentVote.16')),
                            S.articles.map((a) => (HemiGameUI.jsx("option", { ...HemiGameUI.fields('option', {
                                    value: esc(a.id),
                                    ...HemiGameUI.props(f.article === a.id ? 'selected' : ''),
                                }) }, a.title || a.id))))),
                    '\n                ',
                    HemiGameUI.jsx("label", { className: 'scn-lab' }, i18n('maker.campaignEditor.251')),
                    HemiGameUI.jsx("textarea", { className: 'scn-in', "data-ff": 'desc', rows: '3' }, f.desc),
                    '\n                ',
                    HemiGameUI.jsx("label", { className: 'scn-lab' }, i18n('maker.campaignEditor.252')),
                    HemiGameUI.jsx("div", { className: 'cpe-chips' }, HemiGameUI.content(chips('prereq'))),
                    '\n                ',
                    HemiGameUI.jsx("label", { className: 'scn-lab' }, i18n('maker.campaignEditor.253')),
                    HemiGameUI.jsx("div", { className: 'cpe-chips' }, HemiGameUI.content(chips('any'))),
                    '\n                ',
                    HemiGameUI.jsx("label", { className: 'scn-lab' }, i18n('maker.campaignEditor.254')),
                    HemiGameUI.jsx("div", { className: 'cpe-chips' }, HemiGameUI.content(chips('exclusive'))),
                    '\n                ',
                    jsonField(`focus.${list.indexOf(f)}.available`, esc(i18n('maker.campaignEditor.255')), 'cond', 2),
                    '\n                ',
                    jsonField(`focus.${list.indexOf(f)}.effects`, esc(i18n('maker.campaignEditor.256')), 'eff', 4))))) : (HemiGameUI.jsx("div", { className: 'cpe-inspector-empty' },
                HemiGameUI.jsx("span", null, "\u2316"),
                HemiGameUI.jsx("h3", null, i18n('maker.campaignEditor.257')),
                HemiGameUI.jsx("p", null, i18n('maker.campaignEditor.258')),
                HemiGameUI.jsx("p", null, i18n('maker.campaignEditor.259'))))),
            '\n        '));
    }
    function articlesHtml() {
        const list = S.articles;
        const a = list.find((x) => x.id === selArticle) || list[0];
        if (a)
            selArticle = a.id;
        const i = list.indexOf(a);
        const field = (key, label, rows) => (HemiGameUI.jsx("label", { className: 'cpg-field' },
            HemiGameUI.content(label),
            rows ? (HemiGameUI.jsx("textarea", { className: 'scn-in', rows: HemiGameUI.label(rows), "data-af": HemiGameUI.label(key) }, a[key] || '')) : (HemiGameUI.jsx("input", { className: 'scn-in', "data-af": HemiGameUI.label(key), defaultValue: a[key] || '' }))));
        return (HemiGameUI.jsx("div", { className: 'cpe-crisis' },
            HemiGameUI.jsx("section", { className: 'scn-card cpe-list' },
                HemiGameUI.jsx("div", { className: 'scn-h' }, i18n('sim.campaign.41')),
                HemiGameUI.jsx("p", { className: 'scn-dim' }, i18n('maker.campaignEditor.260')),
                HemiGameUI.content(list.map((a) => (HemiGameUI.jsx("button", { type: 'button', className: HemiGameUI.label('cpe-item ' + (a.id === selArticle ? 'on' : '')), style: HemiGameUI.style('--c:var(--tno-neon)'), "data-article": a.id }, a.title || a.id))) || HemiGameUI.jsx("p", { className: 'scn-dim' }, i18n('maker.campaignEditor.261'))),
                HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-add-article": '' }, i18n('maker.campaignEditor.262'))),
            '\n        ',
            a ? (HemiGameUI.jsx("section", { className: 'scn-card cpe-crisis-main' },
                HemiGameUI.jsx("div", { className: 'scn-row' },
                    HemiGameUI.jsx("div", { className: 'scn-h' }, a.title || esc(i18n('sim.news.32'))),
                    HemiGameUI.jsx("span", { className: 'scn-grow' }),
                    modeSeg(),
                    HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-article-preview": '' }, i18n('maker.campaignEditor.63')),
                    HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn scn-danger', "data-del-article": '' }, i18n('common.delete'))),
                '\n        ',
                detailMode === 'json' ? (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    objJson(`articles.${i}`, 24),
                    HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn scn-primary', "data-objapply": HemiGameUI.label('articles.' + i) }, i18n('maker.campaignEditor.263')))) : (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    '\n        ',
                    HemiGameUI.jsx("div", { className: 'scn-grid2' },
                        field('title', esc(i18n('sim.history.110'))),
                        field('id', esc(i18n('maker.campaignEditor.264')))),
                    '\n        ',
                    field('subtitle', esc(i18n('maker.campaignEditor.265'))),
                    field('source', esc(i18n('maker.campaignEditor.266'))),
                    '\n        ',
                    field('body', esc(i18n('sim.news.40')), 10),
                    '\n        ',
                    HemiGameUI.jsx("div", { className: 'scn-row' },
                        HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-article-img": '' }, HemiGameUI.content(a.image
                            ? esc(i18n('maker.campaignEditor.240'))
                            : esc(i18n('maker.campaignEditor.267')))),
                        a.image ? (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                            HemiGameUI.jsx("img", { className: 'cpe-thumb', src: a.image, alt: '' }),
                            HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-article-img-del": '' }, i18n('maker.campaignEditor.64')))) : (''),
                        HemiGameUI.jsx("input", { ...HemiGameUI.fields('input', {
                                type: 'file',
                                accept: 'image/*',
                                'data-article-img-file': '',
                                hidden: '',
                            }) })),
                    '\n        ',
                    HemiGameUI.jsx("label", { className: 'cpg-field' },
                        i18n('maker.campaignEditor.268'),
                        HemiGameUI.jsx("select", { className: 'scn-in', "data-article-when": '' }, [
                            ['start', esc(i18n('maker.campaignEditor.269'))],
                            ['focus', esc(i18n('maker.campaignEditor.270'))],
                            ['date', esc(i18n('maker.campaignEditor.271'))],
                            ['condition', esc(i18n('maker.campaignEditor.272'))],
                            ['manual', esc(i18n('maker.campaignEditor.273'))],
                        ].map(([k, t]) => (HemiGameUI.jsx("option", { ...HemiGameUI.fields('option', {
                                value: k,
                                ...HemiGameUI.props(a.when === k ? 'selected' : ''),
                            }) }, HemiGameUI.content(t)))))),
                    '\n        ',
                    a.when === 'focus' ? (HemiGameUI.jsx("label", { className: 'cpg-field' },
                        i18n('maker.campaignEditor.274'),
                        HemiGameUI.jsx("select", { className: 'scn-in', "data-article-focus": '' },
                            HemiGameUI.jsx("option", { value: '' }, i18n('maker.campaignEditor.275')),
                            S.focus.map((f) => (HemiGameUI.jsx("option", { ...HemiGameUI.fields('option', {
                                    value: esc(f.id),
                                    ...HemiGameUI.props(a.focus === f.id ? 'selected' : ''),
                                }) }, f.title || f.id)))))) : (''),
                    '\n        ',
                    a.when === 'date' ? field('date', esc(i18n('maker.campaignEditor.276'))) : '',
                    '\n        ',
                    a.when !== 'manual' ? (jsonField(`articles.${i}.trigger`, a.when === 'condition'
                        ? esc(i18n('maker.campaignEditor.277'))
                        : esc(i18n('maker.campaignEditor.278')), 'cond')) : (HemiGameUI.jsx("p", { className: 'scn-dim' }, i18n('maker.campaignEditor.279'))),
                    '\n        ',
                    HemiGameUI.jsx("p", { className: 'scn-dim' }, i18n('maker.campaignEditor.280')))))) : (HemiGameUI.jsx("section", { className: 'scn-card' },
                HemiGameUI.jsx("div", { className: 'scn-h' }, i18n('maker.campaignEditor.281')),
                HemiGameUI.jsx("p", { className: 'scn-dim' }, i18n('maker.campaignEditor.282'))))));
    }
    function bindArticles(body) {
        body.querySelector('[data-add-article]').onclick = () => {
            const a = {
                id: uid('news'),
                title: i18n('sim.news.32'),
                subtitle: '',
                source: i18n('maker.campaignEditor.283'),
                body: '',
                image: '',
                when: 'manual',
            };
            S.articles.push(a);
            selArticle = a.id;
            touch();
            render();
        };
        body.querySelectorAll('[data-article]').forEach((b) => (b.onclick = () => {
            selArticle = b.dataset.article;
            render();
        }));
        const a = S.articles.find((a) => a.id === selArticle);
        if (!a)
            return;
        body.querySelector('[data-del-article]').onclick = async () => {
            if (!(await confirmBox(i18n('maker.campaignEditor.284'))))
                return;
            S.articles = S.articles.filter((x) => x !== a);
            S.focus.forEach((f) => {
                if (f.article === a.id)
                    delete f.article;
            });
            selArticle = null;
            touch();
            render();
        };
        body.querySelector('[data-article-preview]').onclick = () => HemiCampaignArticles.show(a, { preview: true, date: a.date || i18n('maker.campaignEditor.285') });
        body.querySelectorAll('[data-af]').forEach((inp) => {
            const key = inp.dataset.af;
            const update = () => {
                if (key === 'id') {
                    const id = inp.value.trim();
                    if (!Tools.idOK(id) || S.articles.some((x) => x !== a && x.id === id)) {
                        inp.value = a.id;
                        return;
                    }
                    S.focus.forEach((f) => {
                        if (f.article === a.id)
                            f.article = id;
                    });
                    a.id = id;
                    selArticle = id;
                }
                else
                    a[key] = inp.value;
                touch();
            };
            if (key === 'id')
                inp.onchange = update;
            else
                inp.oninput = update;
        });
        body.querySelector('[data-article-when]')?.addEventListener('change', (e) => {
            a.when = e.target.value;
            touch();
            render();
        });
        body.querySelector('[data-article-focus]')?.addEventListener('change', (e) => {
            a.focus = e.target.value;
            touch();
        });
        const fi = body.querySelector('[data-article-img-file]');
        body.querySelector('[data-article-img]')?.addEventListener('click', () => fi.click());
        fi?.addEventListener('change', () => {
            const file = fi.files?.[0];
            fi.value = '';
            if (file)
                shrink(file, 1200, (url) => {
                    a.image = url;
                    touch();
                    render();
                });
        });
        body.querySelector('[data-article-img-del]')?.addEventListener('click', () => {
            delete a.image;
            touch();
            render();
        });
    }
    function crisesHtml() {
        const c = S.crises.find((x) => x.id === selCrisis) || S.crises[0];
        if (c)
            selCrisis = c.id;
        const ci = S.crises.indexOf(c);
        const rowsOf = (key, cols) => (c[key] || []).map((r, i) => (HemiGameUI.jsx("div", { className: 'scn-cond', "data-row": HemiGameUI.label(key), "data-i": HemiGameUI.label(i) }, HemiGameUI.content(cols(r, i)))));
        return (HemiGameUI.jsx("div", { className: 'cpe-crisis' },
            '\n            ',
            HemiGameUI.jsx("div", { className: 'scn-card cpe-list' },
                HemiGameUI.jsx("div", { className: 'scn-h' }, i18n('sim.campaign.49')),
                '\n                ',
                HemiGameUI.content(S.crises.map((x) => (HemiGameUI.jsx("button", { type: 'button', className: HemiGameUI.label('cpe-item ' + (x === c ? 'on' : '')), "data-crisis": x.id, style: HemiGameUI.style('--c:' + esc(x.color || '#e5484d')) }, x.title || x.id))) || HemiGameUI.jsx("div", { className: 'scn-dim' }, i18n('maker.campaignEditor.286'))),
                '\n                ',
                HemiGameUI.jsx("div", { className: 'scn-row' },
                    HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-add-crisis": '' }, i18n('maker.campaignEditor.287'))),
                '\n                ',
                HemiGameUI.jsx("div", { className: 'scn-dim scn-small' }, i18n('maker.campaignEditor.288'))),
            '\n            ',
            c && detailMode === 'json' ? (HemiGameUI.jsx("div", { className: 'cpe-crisis-main' },
                HemiGameUI.jsx("div", { className: 'scn-card' },
                    HemiGameUI.jsx("div", { className: 'scn-row' },
                        HemiGameUI.jsx("div", { className: 'scn-h' }, i18n('maker.campaignEditor.289')),
                        HemiGameUI.jsx("span", { className: 'scn-grow' }),
                        modeSeg(),
                        HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn scn-danger', "data-del-crisis": '' }, i18n('maker.campaignEditor.290'))),
                    '\n                ',
                    HemiGameUI.jsx("div", { className: 'scn-dim scn-small' }, i18n('maker.campaignEditor.291')),
                    objJson(`crises.${ci}`, 40),
                    HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn scn-primary', "data-objapply": HemiGameUI.label('crises.' + ci) }, i18n('maker.campaignEditor.292'))))) : (''),
            '\n            ',
            c && detailMode !== 'json' ? (HemiGameUI.jsx("div", { className: 'cpe-crisis-main' },
                '\n                ',
                HemiGameUI.jsx("div", { className: 'scn-card' },
                    HemiGameUI.jsx("div", { className: 'scn-row' },
                        HemiGameUI.jsx("div", { className: 'scn-h' }, i18n('sim.campaign.49')),
                        HemiGameUI.jsx("span", { className: 'scn-grow' }),
                        modeSeg(),
                        HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn scn-danger', "data-del-crisis": '' }, i18n('maker.campaignEditor.290'))),
                    '\n                    ',
                    HemiGameUI.jsx("div", { className: 'scn-grid2' },
                        HemiGameUI.jsx("div", null,
                            HemiGameUI.jsx("label", { className: 'scn-lab' }, i18n('maker.campaignEditor.293')),
                            HemiGameUI.jsx("input", { className: 'scn-in', "data-cf": 'id', defaultValue: c.id })),
                        HemiGameUI.jsx("div", null,
                            HemiGameUI.jsx("label", { className: 'scn-lab' }, i18n('sim.main.25')),
                            HemiGameUI.jsx("input", { className: 'scn-in', type: 'color', "data-cf": 'color', defaultValue: c.color || '#e5484d' }))),
                    '\n                    ',
                    HemiGameUI.jsx("label", { className: 'scn-lab' }, i18n('sim.history.110')),
                    HemiGameUI.jsx("input", { className: 'scn-in', "data-cf": 'title', defaultValue: c.title }),
                    '\n                    ',
                    HemiGameUI.jsx("label", { className: 'scn-lab' }, i18n('maker.campaignEditor.294')),
                    HemiGameUI.jsx("textarea", { className: 'scn-in', "data-cf": 'desc', rows: '4' }, c.desc),
                    '\n                    ',
                    HemiGameUI.jsx("div", { className: 'scn-row' },
                        HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-img": '' }, HemiGameUI.content(c.image
                            ? esc(i18n('maker.campaignEditor.240'))
                            : esc(i18n('maker.campaignEditor.267')))),
                        c.image ? (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                            HemiGameUI.jsx("img", { className: 'cpe-thumb', src: c.image, alt: '' }),
                            HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-img-del": '' }, i18n('maker.campaignEditor.64')))) : (''),
                        HemiGameUI.jsx("input", { ...HemiGameUI.fields('input', {
                                type: 'file',
                                accept: 'image/*',
                                'data-img-file': '',
                                hidden: '',
                            }) })),
                    '\n                    ',
                    HemiGameUI.jsx("div", { className: 'scn-grid2' },
                        HemiGameUI.jsx("div", null,
                            HemiGameUI.jsx("label", { className: 'scn-lab' }, i18n('maker.campaignEditor.295')),
                            HemiGameUI.jsx("input", { className: 'scn-in', "data-cf": 'date', defaultValue: c.date || '' })),
                        HemiGameUI.jsx("div", null,
                            HemiGameUI.jsx("label", { className: 'scn-lab' }, i18n('maker.campaignEditor.296')),
                            HemiGameUI.jsx("input", { className: 'scn-in', "data-cf": 'intro', defaultValue: c.intro || '' }))),
                    '\n                    ',
                    jsonField(`crises.${ci}.trigger`, esc(i18n('maker.campaignEditor.297')), 'cond', 2),
                    '\n                    ',
                    jsonField(`crises.${ci}.onStart`, esc(i18n('maker.campaignEditor.298')), 'eff', 2)),
                '\n                ',
                HemiGameUI.jsx("div", { className: 'scn-card' },
                    HemiGameUI.jsx("div", { className: 'scn-h' },
                        i18n('maker.campaignEditor.299'),
                        ' ',
                        HemiGameUI.jsx("span", { className: 'scn-n' }, HemiGameUI.content((c.meters || []).length))),
                    '\n                    ',
                    HemiGameUI.jsx("div", { className: 'scn-dim scn-small' },
                        i18n('maker.campaignEditor.300'),
                        ' ',
                        HemiGameUI.jsx("code", null, '{ "add_var": { "name": "id", "value": 10 } }'),
                        i18n('maker.campaignEditor.301'),
                        ' ',
                        HemiGameUI.jsx("code", null, '{ "var": { "name": "id", "gte": 100 } }'),
                        i18n('maker.campaignEditor.302')),
                    '\n                    ',
                    rowsOf('meters', (r) => (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        HemiGameUI.jsx("div", { className: 'scn-row' },
                            HemiGameUI.jsx("input", { className: 'scn-in', "data-rf": 'id', defaultValue: r.id, placeholder: 'id', style: HemiGameUI.style('width:110px') }),
                            HemiGameUI.jsx("input", { className: 'scn-in scn-grow', "data-rf": 'name', defaultValue: r.name, placeholder: i18n('sim.contentDate.11') }),
                            HemiGameUI.jsx("input", { className: 'scn-in', type: 'color', "data-rf": 'color', defaultValue: r.color || '#e5484d' }),
                            HemiGameUI.jsx("button", { "data-ic": '', type: 'button', className: 'scn-x', "data-del-row": '' }, "\u2715")),
                        '\n                        ',
                        HemiGameUI.jsx("div", { className: 'scn-row' },
                            HemiGameUI.jsx("span", { className: 'scn-dim' }, i18n('maker.campaignEditor.303')),
                            HemiGameUI.jsx("input", { className: 'scn-in scn-num', type: 'number', "data-rf": 'start', defaultValue: r.start }),
                            HemiGameUI.jsx("span", { className: 'scn-dim' }, i18n('maker.campaignEditor.304')),
                            HemiGameUI.jsx("input", { className: 'scn-in scn-num', type: 'number', "data-rf": 'min', defaultValue: r.min ?? 0 }),
                            HemiGameUI.jsx("span", { className: 'scn-dim' }, i18n('maker.campaignEditor.305')),
                            HemiGameUI.jsx("input", { className: 'scn-in scn-num', type: 'number', "data-rf": 'max', defaultValue: r.max ?? 100 }),
                            HemiGameUI.jsx("span", { className: 'scn-dim' }, i18n('maker.campaignEditor.306')),
                            HemiGameUI.jsx("input", { className: 'scn-in scn-num', type: 'number', step: 'any', "data-rf": 'perMonth', defaultValue: r.perMonth || 0 }))))),
                    '\n                    ',
                    HemiGameUI.jsx("div", { className: 'scn-row' },
                        HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-add-row": 'meters' }, i18n('maker.campaignEditor.307')))),
                '\n                ',
                HemiGameUI.jsx("div", { className: 'scn-card' },
                    HemiGameUI.jsx("div", { className: 'scn-h' },
                        i18n('maker.campaignEditor.308'),
                        ' ',
                        HemiGameUI.jsx("span", { className: 'scn-n' }, HemiGameUI.content((c.missions || []).length))),
                    '\n                    ',
                    HemiGameUI.jsx("div", { className: 'scn-dim scn-small' }, i18n('maker.campaignEditor.309')),
                    '\n                    ',
                    rowsOf('missions', (r, i) => (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        HemiGameUI.jsx("div", { className: 'scn-row' },
                            HemiGameUI.jsx("input", { className: 'scn-in scn-grow', "data-rf": 'title', defaultValue: r.title, placeholder: i18n('maker.campaignEditor.310') }),
                            HemiGameUI.jsx("span", { className: 'scn-dim' }, i18n('maker.campaignEditor.311')),
                            HemiGameUI.jsx("input", { className: 'scn-in scn-num', type: 'number', "data-rf": 'days', defaultValue: r.days }),
                            HemiGameUI.jsx("span", { className: 'scn-dim' }, HemiGameUI.content(timeUnit())),
                            HemiGameUI.jsx("button", { "data-ic": '', type: 'button', className: 'scn-x', "data-del-row": '' }, "\u2715")),
                        '\n                        ',
                        HemiGameUI.jsx("input", { className: 'scn-in', "data-rf": 'desc', defaultValue: r.desc || '', placeholder: i18n('sim.worldMap.57') }),
                        '\n                        ',
                        jsonField(`crises.${ci}.missions.${i}.condition`, esc(i18n('maker.campaignEditor.312')), 'cond', 2),
                        '\n                        ',
                        HemiGameUI.jsx("div", { className: 'scn-grid2' },
                            jsonField(`crises.${ci}.missions.${i}.success`, esc(i18n('maker.campaignEditor.313')), 'eff', 2),
                            jsonField(`crises.${ci}.missions.${i}.fail`, esc(i18n('maker.campaignEditor.314')), 'eff', 2)),
                        '\n                        ',
                        HemiGameUI.jsx("label", { className: 'scn-check' },
                            HemiGameUI.jsx("input", { ...HemiGameUI.fields('input', {
                                    type: 'checkbox',
                                    'data-rb': 'later',
                                    ...HemiGameUI.props(r.later ? 'checked' : ''),
                                }) }),
                            ' ',
                            i18n('maker.campaignEditor.315')),
                        r.later
                            ? jsonField(`crises.${ci}.missions.${i}.start`, esc(i18n('maker.campaignEditor.316')), 'cond', 2)
                            : ''))),
                    '\n                    ',
                    HemiGameUI.jsx("div", { className: 'scn-row' },
                        HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-add-row": 'missions' }, i18n('maker.campaignEditor.317')))),
                '\n                ',
                HemiGameUI.jsx("div", { className: 'scn-card' },
                    HemiGameUI.jsx("div", { className: 'scn-h' },
                        i18n('maker.campaignEditor.93'),
                        ' ',
                        HemiGameUI.jsx("span", { className: 'scn-n' }, HemiGameUI.content((c.outcomes || []).length))),
                    '\n                    ',
                    HemiGameUI.jsx("div", { className: 'scn-dim scn-small' },
                        i18n('maker.campaignEditor.318'),
                        ' ',
                        HemiGameUI.jsx("code", null,
                            "crisis_",
                            c.id,
                            i18n('maker.campaignEditor.319')),
                        i18n('maker.campaignEditor.135')),
                    '\n                    ',
                    rowsOf('outcomes', (r, i) => (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        HemiGameUI.jsx("div", { className: 'scn-row' },
                            HemiGameUI.jsx("input", { className: 'scn-in', "data-rf": 'id', defaultValue: r.id, placeholder: 'id', style: HemiGameUI.style('width:110px') }),
                            HemiGameUI.jsx("input", { className: 'scn-in scn-grow', "data-rf": 'title', defaultValue: r.title, placeholder: i18n('maker.campaignEditor.320') }),
                            HemiGameUI.jsx("button", { "data-ic": '', type: 'button', className: 'scn-x', "data-del-row": '' }, "\u2715")),
                        '\n                        ',
                        HemiGameUI.jsx("textarea", { className: 'scn-in', "data-rf": 'text', rows: '2', placeholder: i18n('maker.campaignEditor.321') }, r.text || ''),
                        '\n                        ',
                        HemiGameUI.jsx("div", { className: 'scn-grid2' },
                            jsonField(`crises.${ci}.outcomes.${i}.condition`, esc(i18n('maker.campaignEditor.322')), 'cond', 2),
                            jsonField(`crises.${ci}.outcomes.${i}.effects`, esc(i18n('maker.campaignEditor.323')), 'eff', 2))))),
                    '\n                    ',
                    HemiGameUI.jsx("div", { className: 'scn-row' },
                        HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-add-row": 'outcomes' }, i18n('maker.campaignEditor.324')))),
                '\n                ',
                HemiGameUI.jsx("div", { className: 'scn-card' },
                    HemiGameUI.jsx("div", { className: 'scn-h' }, i18n('maker.campaignEditor.325')),
                    '\n                    ',
                    HemiGameUI.jsx("div", { className: 'scn-dim scn-small' },
                        i18n('maker.campaignEditor.326'),
                        " ",
                        HemiGameUI.jsx("code", null, "\"super\": true"),
                        i18n('maker.campaignEditor.327'),
                        " ",
                        HemiGameUI.jsx("code", null, "image"),
                        ' · ',
                        HemiGameUI.jsx("code", null, "quote"),
                        ' · ',
                        HemiGameUI.jsx("code", null, "quote_author"),
                        ")."),
                    '\n                    ',
                    jsonField(`crises.${ci}.events`, esc(i18n('maker.campaignEditor.328')), 'list', 8),
                    '\n                    ',
                    jsonField(`crises.${ci}.decisions`, esc(i18n('maker.campaignEditor.329')), 'list', 6),
                    '\n                    ',
                    HemiGameUI.jsx("div", { className: 'scn-row' },
                        HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-crisis-example": '' }, i18n('maker.campaignEditor.330')))),
                '\n            ')) : (''),
            '\n        '));
    }
    function endingsHtml() {
        return (HemiGameUI.jsx("div", { className: 'scn-card' },
            HemiGameUI.jsx("div", { className: 'scn-h' },
                i18n('maker.campaignEditor.331'),
                ' ',
                HemiGameUI.jsx("span", { className: 'scn-n' }, HemiGameUI.content(S.endings.length))),
            '\n            ',
            HemiGameUI.jsx("div", { className: 'scn-dim scn-small' }, i18n('maker.campaignEditor.332')),
            '\n            ',
            S.endings.map((e, i) => (HemiGameUI.jsx("div", { className: 'scn-cond', "data-ending": HemiGameUI.label(i) },
                HemiGameUI.jsx("div", { className: 'scn-row' },
                    HemiGameUI.jsx("input", { className: 'scn-in', "data-ef": 'id', defaultValue: e.id, style: HemiGameUI.style('width:110px') }),
                    HemiGameUI.jsx("input", { className: 'scn-in scn-grow', "data-ef": 'title', defaultValue: e.title, placeholder: i18n('maker.campaignEditor.320') }),
                    HemiGameUI.jsx("button", { "data-ic": '', type: 'button', className: 'scn-x', "data-del": '' }, "\u2715")),
                '\n                ',
                HemiGameUI.jsx("textarea", { className: 'scn-in', "data-ef": 'text', rows: '3', placeholder: i18n('maker.campaignEditor.321') }, e.text || ''),
                jsonField(`endings.${i}.condition`, esc(i18n('maker.campaignEditor.322')), 'cond', 2)))),
            '\n            ',
            HemiGameUI.jsx("div", { className: 'scn-row' },
                HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-add-ending": '' }, i18n('maker.campaignEditor.324')))));
    }
    function advHtml() {
        return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            HemiGameUI.jsx("div", { className: 'scn-card' },
                HemiGameUI.jsx("div", { className: 'scn-h' }, i18n('maker.campaignEditor.333')),
                '\n            ',
                HemiGameUI.jsx("div", { className: 'scn-dim scn-small' }, i18n('maker.campaignEditor.334')),
                '\n            ',
                jsonField('variables', esc(i18n('maker.campaignEditor.335')), 'obj', 3),
                '\n            ',
                HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-go": 'events' }, i18n('maker.campaignEditor.336')),
                '\n            ',
                HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-go": 'decisions' }, i18n('maker.campaignEditor.337')),
                ' ',
                HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-go": 'ops' }, i18n('maker.campaignEditor.338'))),
            '\n            ',
            detailMode === 'json' ? (HemiGameUI.jsx("div", { className: 'scn-card' },
                HemiGameUI.jsx("div", { className: 'scn-h' }, i18n('maker.campaignEditor.339')),
                '\n                ',
                HemiGameUI.jsx("div", { className: 'scn-dim scn-small' }, i18n('maker.campaignEditor.340')),
                '\n                ',
                HemiGameUI.jsx("textarea", { ...HemiGameUI.fields('textarea', {
                        class: 'scn-in scn-code cpe-objjson',
                        rows: '30',
                        spellcheck: 'false',
                        'data-wholejson': '',
                    }) }, JSON.stringify(wholeView(), null, 2)),
                HemiGameUI.jsx("div", { className: 'scn-err', "data-wholeerr": '' }),
                '\n                ',
                HemiGameUI.jsx("div", { className: 'scn-row' },
                    HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn scn-primary', "data-whole-apply": '' }, i18n('maker.campaignEditor.341')),
                    HemiGameUI.jsx("span", { className: 'scn-dim' }, i18n('maker.campaignEditor.342'))))) : ('')));
    }
    // 전체 JSON 보기 — 시작 세이브(state)는 빼고 표시만
    function wholeView() {
        const d = JSON.parse(JSON.stringify(S));
        (d.starts || []).forEach((st) => {
            if (st.state)
                st.state = i18n('maker.campaignEditor.343');
        });
        return hideImgs(d);
    }
    // ---------------------------------------------------------------
    // 묶기
    // ---------------------------------------------------------------
    function bindCommon(body) {
        body.querySelectorAll('[data-mode]').forEach((b) => {
            b.onclick = () => {
                detailMode = b.dataset.mode;
                try {
                    localStorage.setItem('hemicycleCampaignDetailMode', detailMode);
                }
                catch (e) {
                    /* 무시 */
                }
                render();
            };
        });
        body.querySelectorAll('[data-objjson]').forEach((ta) => {
            const p = ta.dataset.objjson, err = body.querySelector(`[data-objerr="${CSS.escape(p)}"]`);
            ta.oninput = () => {
                rawPending.add(p);
                $('cpDiscardDraft').hidden = false;
                try {
                    JSON.parse(ta.value);
                    if (err)
                        err.textContent = i18n('maker.campaignEditor.344');
                }
                catch (e) {
                    if (err)
                        err.textContent = i18n('maker.campaignEditor.345') + ' ' + e.message;
                }
            };
            body.querySelector(`[data-objapply="${CSS.escape(p)}"]`).onclick = () => {
                try {
                    const v = showImgs(JSON.parse(ta.value));
                    const draft = Tools.clone(S), [kind, idx] = p.split('.'), old = draft[kind][+idx];
                    if (!v || typeof v !== 'object' || Array.isArray(v))
                        throw Error(i18n('maker.campaignEditor.346'));
                    if (kind === 'focus' && old.id !== v.id) {
                        if (!Tools.renameFocus(draft, old.id, v.id))
                            throw Error(i18n('maker.campaignEditor.347'));
                        ['prereq', 'any', 'exclusive'].forEach((k) => {
                            v[k] = (v[k] || []).map((id) => (id === old.id ? v.id : id));
                        });
                    }
                    if (kind === 'articles' && old.id !== v.id)
                        draft.focus.forEach((f) => {
                            if (f.article === old.id)
                                f.article = v.id;
                        });
                    draft[kind][+idx] = v;
                    const errors = Tools.validate(draft).filter((i) => i.level === 'error');
                    if (errors.length)
                        throw Error(errors.map((i) => i.path + ': ' + i.message).join(' / '));
                    S = draft;
                    if (kind === 'focus')
                        selFocus = v.id;
                    else if (kind === 'articles')
                        selArticle = v.id;
                    else
                        selCrisis = v.id;
                    rawPending.delete(p);
                    touch();
                    render();
                }
                catch (e) {
                    err.textContent = i18n('maker.campaignEditor.348') + ' ' + e.message;
                }
            };
        });
        const whole = body.querySelector('[data-wholejson]');
        if (whole) {
            const err = body.querySelector('[data-wholeerr]');
            let parsed = null;
            whole.oninput = () => {
                rawPending.add('whole');
                $('cpDiscardDraft').hidden = false;
                try {
                    const v = showImgs(JSON.parse(whole.value));
                    if (!v || v.format !== FORMAT)
                        throw new Error(i18n('maker.campaignEditor.349', { FORMAT }));
                    parsed = v;
                    err.textContent = '';
                }
                catch (e) {
                    parsed = null;
                    err.textContent = i18n('maker.campaignEditor.345') + ' ' + e.message;
                }
            };
            body.querySelector('[data-whole-apply]').onclick = () => {
                if (!parsed) {
                    whole.oninput();
                    if (!parsed)
                        return;
                }
                const states = new Map((S.starts || []).filter((st) => st.state).map((st) => [st.id, st.state]));
                const n = { ...parsed };
                if (!Array.isArray(n.starts) ||
                    n.starts.some((st) => !st || typeof st !== 'object' || Array.isArray(st))) {
                    err.textContent = i18n('maker.campaignEditor.350');
                    return;
                }
                n.starts.forEach((st) => {
                    if (typeof st.state === 'string') {
                        if (states.has(st.id))
                            st.state = states.get(st.id);
                        else
                            delete st.state;
                    }
                });
                const errors = Tools.validate(n).filter((i) => i.level === 'error');
                if (errors.length) {
                    err.textContent = errors.map((i) => i.path + ': ' + i.message).join(' / ');
                    return;
                }
                S = normalize(n);
                rawPending.delete('whole');
                selFocus = null;
                selCrisis = null;
                touch();
                render();
            };
        }
        body.querySelectorAll('[data-time]').forEach((el) => (el.onchange = () => {
            const key = el.dataset.time;
            S.time = {
                ...HemiCampaignClock.config(S),
                [key]: ['startHour', 'defaultSpeed'].includes(key) ? Number(el.value) : el.value,
            };
            touch();
            if (key === 'mode')
                render();
        }));
        body.querySelectorAll('[data-f]').forEach((inp) => {
            inp.oninput = () => {
                S[inp.dataset.f] = inp.value;
                touch();
            };
        });
        body.querySelectorAll('[data-json]').forEach((ta) => {
            ta.oninput = () => {
                const p = ta.dataset.json, kind = ta.dataset.kind, err = body.querySelector(`[data-err="${CSS.escape(p)}"]`);
                const raw = ta.value.trim();
                try {
                    let v = raw ? JSON.parse(raw) : kind === 'cond' ? null : kind === 'obj' ? {} : [];
                    if (kind === 'eff' && v && !Array.isArray(v))
                        v = [v];
                    if ((kind === 'list' || kind === 'eff') && !Array.isArray(v))
                        throw new Error(i18n('maker.campaignEditor.351'));
                    if (kind === 'obj' && (!v || typeof v !== 'object' || Array.isArray(v)))
                        throw new Error(i18n('maker.campaignEditor.352'));
                    if (kind === 'list' && v.some((x) => !x || typeof x !== 'object' || Array.isArray(x)))
                        throw Error(i18n('maker.campaignEditor.353'));
                    if (kind === 'obj' && Object.values(v).some((x) => !Number.isFinite(x)))
                        throw Error(i18n('maker.campaignEditor.354'));
                    setP(p, v);
                    rawPending.delete(p);
                    if (err)
                        err.textContent = '';
                    touch();
                }
                catch (e) {
                    rawPending.add(p);
                    $('cpDiscardDraft').hidden = false;
                    if (err)
                        err.textContent = i18n('maker.campaignEditor.345') + ' ' + e.message;
                }
            };
        });
        body.querySelectorAll('[data-snip]').forEach((sel) => {
            sel.onchange = () => {
                const i = sel.value;
                if (i === '')
                    return;
                const p = sel.dataset.snip, kind = sel.dataset.kind;
                const snip = JSON.parse(JSON.stringify((kind === 'cond' ? COND_SNIP : EFF_SNIP)[+i][1]));
                const cur = getP(p);
                if (kind === 'eff')
                    setP(p, [...(Array.isArray(cur) ? cur : []), snip]);
                else
                    setP(p, cur && typeof cur === 'object' && Object.keys(cur).length ? { all: [cur, snip] } : snip);
                touch();
                render();
            };
        });
    }
    function bindStarts(body) {
        body.querySelectorAll('[data-start]').forEach((row) => {
            const i = +row.dataset.start, s = S.starts[i];
            row.querySelectorAll('[data-sf]').forEach((inp) => {
                inp.oninput = () => {
                    s[inp.dataset.sf] = inp.value;
                    touch();
                };
            });
            row.querySelector('[data-del]').onclick = () => {
                if (S.starts.length <= 1) {
                    alertBox(i18n('maker.campaignEditor.355'));
                    return;
                }
                S.starts.splice(i, 1);
                render();
                touch();
            };
            row.querySelectorAll('[data-kind]').forEach((b) => {
                b.onclick = () => {
                    s.kind = b.dataset.kind;
                    if (s.kind === 'preset' && !s.preset)
                        s.preset = 'builtin:tutorial';
                    render();
                    touch();
                };
            });
            row.querySelector('[data-preset]')?.addEventListener('change', (e) => {
                s.preset = e.target.value;
                touch();
            });
            const fi = row.querySelector('[data-file]');
            row.querySelector('[data-pick]')?.addEventListener('click', () => fi.click());
            fi?.addEventListener('change', async () => {
                const f = fi.files && fi.files[0];
                fi.value = '';
                if (!f)
                    return;
                try {
                    const obj = JSON.parse(window.HemiFile ? await window.HemiFile.readText(f) : await f.text());
                    if (!obj || !Array.isArray((obj.parliament || obj.data || {}).parties))
                        throw new Error('x');
                    s.state = obj;
                    s.saveName = f.name.replace(/\.(hemi|json)$/i, '');
                    if (!s.name || s.name === '기본 시작' || s.name === i18n('maker.campaignEditor.4'))
                        s.name = obj.config?.nationName || s.saveName;
                    render();
                    touch();
                }
                catch (e) {
                    alertBox(i18n('maker.campaignEditor.356'));
                }
            });
        });
        body.querySelector('[data-add-start]').onclick = () => {
            S.starts.push({ id: uid('s'), name: '', desc: '', kind: 'preset', preset: 'builtin:tutorial' });
            render();
            touch();
        };
        bindWorldCard(body);
    }
    function connectFocus(targetId) {
        if (!selFocus) {
            selFocus = targetId;
            render();
            return;
        }
        if (selFocus === targetId)
            return;
        const source = S.focus.find((f) => f.id === selFocus), target = S.focus.find((f) => f.id === targetId), before = Tools.clone(S);
        // Source is a predecessor of target. Exclusive relationships are symmetric.
        const owner = linkTool === 'exclusive' ? source : target, id = linkTool === 'exclusive' ? target.id : source.id;
        const list = owner[linkTool] || [];
        owner[linkTool] = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
        if (linkTool === 'exclusive') {
            const x = target.exclusive || [];
            target.exclusive = source.exclusive.includes(target.id)
                ? [...new Set([...x, source.id])]
                : x.filter((id) => id !== source.id);
        }
        const errs = Tools.validate(S).filter((i) => i.level === 'error' && i.path.startsWith('focus'));
        if (errs.length) {
            S = before;
            alertBox(errs[0].message);
            return;
        }
        touch();
        render();
    }
    function bindCanvas(body) {
        const selected = () => S.focus.find((f) => f.id === selFocus);
        body.querySelectorAll('[data-style-preset]').forEach((b) => (b.onclick = () => {
            const key = b.dataset.stylePreset;
            if (key === 'illustration')
                delete S.focusStyle;
            else if (key === 'default')
                S.focusStyle = Tools.clone(HemiFocusView.CLASSIC);
            else if (key === 'medal')
                S.focusStyle = Tools.clone(HemiFocusView.EXAMPLE);
            else
                S.focusStyle = {
                    width: 150,
                    height: 128,
                    gapX: 38,
                    gapY: 44,
                    template: HemiFocusView.serializeDesign(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        HemiGameUI.jsx("div", { className: 'dossier-icon' }, '{{icon}}'),
                        HemiGameUI.jsx("div", { className: 'dossier-title' }, '{{title}}'),
                        HemiGameUI.jsx("small", null, '{{daysText}} · {{statusText}}'))),
                    css: '.hf-node { padding: 10px; border: 1px solid #466b70; background: #132329; color: #bedfdc; box-shadow: inset 0 3px #6fa99f; } .dossier-icon { height: 62px; display:flex; align-items:center; justify-content:center; } .dossier-icon img {width:54px;height:54px;object-fit:contain;} .dossier-icon span {font-size:34px;} .dossier-title {font-size:12px;font-weight:bold;} .hf-node small {font-size:10px;opacity:.75;} .hf-current {border-color:#efc86f;background:#333123;} .hf-done {border-color:#70c6a0;background:#16392d;} .hf-locked,.hf-blocked {filter:grayscale(1);opacity:.55;}',
                };
            touch();
            render();
        }));
        body.querySelector('[data-layout]').onclick = () => {
            Tools.layout(S.focus);
            touch();
            render();
        };
        body.querySelector('[data-duplicate]')?.addEventListener('click', () => {
            const f = selected(), n = Tools.clone(f);
            n.id = uid('f');
            n.title = (f.title || f.id) + (' ' + i18n('maker.campaignEditor.357'));
            n.exclusive = [];
            while (S.focus.some((x) => x.x === n.x && x.y === n.y))
                n.x = (n.x || 0) + 1;
            S.focus.push(n);
            selFocus = n.id;
            touch();
            render();
        });
        body.querySelector('[data-branch]').onclick = () => {
            const p = selected();
            if (!p)
                return;
            const free = (x, y) => {
                while (S.focus.some((f) => f.x === x && f.y === y))
                    x++;
                return { x, y };
            };
            const a = {
                id: uid('f'),
                title: i18n('maker.campaignEditor.358'),
                icon: '🕊',
                days: 35,
                desc: i18n('maker.campaignEditor.359'),
                ...free(Math.max(0, (p.x || 0) - 1), (p.y || 0) + 1),
                prereq: [p.id],
                any: [],
                exclusive: [],
                effects: [],
            };
            S.focus.push(a);
            const b = {
                ...Tools.clone(a),
                id: uid('f'),
                title: i18n('maker.campaignEditor.360'),
                icon: '🛡',
                ...free((p.x || 0) + 1, (p.y || 0) + 1),
                exclusive: [a.id],
            };
            a.exclusive = [b.id];
            S.focus.push(b);
            selFocus = a.id;
            touch();
            render();
        };
        const tree = $('cpeTree'), wrap = body.querySelector('.cpe-tree-wrap');
        treeViewport = HemiTreeViewport.mount(wrap, tree, {
            zoom,
            left: viewScroll.left,
            top: viewScroll.top,
            onChange: (view) => {
                zoom = view.zoom;
                viewScroll = { left: view.left, top: view.top };
                $('cpZoomLabel').textContent = Math.round(zoom * 100) + '%';
            },
        });
        body.querySelectorAll('[data-zoom]').forEach((b) => (b.onclick = () => treeViewport.zoomBy(b.dataset.zoom === 'in' ? 0.15 : -0.15)));
        body.querySelector('[data-fit]').onclick = () => treeViewport.fit();
        $('cpLinkTool').onchange = (e) => {
            linkTool = e.target.value;
            render();
        };
        const applySearch = () => tree.querySelectorAll('[data-node]').forEach((n) => {
            const f = S.focus.find((f) => f.id === n.dataset.node);
            n.classList.toggle('cpe-search-dim', !!search && !`${f.title} ${f.id}`.toLowerCase().includes(search.toLowerCase()));
        });
        $('cpFocusSearch').oninput = (e) => {
            search = e.target.value;
            applySearch();
        };
        $('cpFocusSearch').onkeydown = (e) => {
            if (e.key === 'Enter') {
                const n = tree.querySelector('[data-node]:not(.cpe-search-dim)');
                if (n) {
                    selFocus = n.dataset.node;
                    n.scrollIntoView({ block: 'nearest', inline: 'center' });
                    render();
                }
            }
        };
        applySearch();
    }
    function bindFocus(body) {
        bindCanvas(body);
        body.querySelectorAll('[data-fs]').forEach((inp) => {
            inp.oninput = () => {
                const fs = S.focusStyle || (S.focusStyle = {}), k = inp.dataset.fs;
                if (inp.type === 'number') {
                    if (inp.value === '')
                        delete fs[k];
                    else
                        fs[k] = Number(inp.value);
                }
                else {
                    if (inp.value.trim())
                        fs[k] = inp.value;
                    else
                        delete fs[k];
                }
                if (!Object.keys(fs).length)
                    delete S.focusStyle;
                touch();
            };
            inp.onchange = () => {
                if (inp.type === 'number')
                    setTimeout(render, 0);
            };
        });
        body.querySelector('[data-fs-apply]')?.addEventListener('click', () => render());
        body.querySelector('[data-fs-example]')?.addEventListener('click', () => {
            S.focusStyle = Tools.clone(HemiFocusView.EXAMPLE);
            touch();
            render();
        });
        body.querySelector('[data-fs-reset]')?.addEventListener('click', () => {
            delete S.focusStyle;
            touch();
            render();
        });
        body.querySelector('[data-add-focus]').onclick = () => {
            const used = new Set(S.focus.map((f) => `${f.x},${f.y}`));
            let x = 0, y = 0;
            while (used.has(`${x},${y}`)) {
                x++;
                if (x > 6) {
                    x = 0;
                    y++;
                }
            }
            const f = {
                id: uid('f'),
                title: i18n('maker.campaignEditor.361'),
                icon: '',
                days: 35,
                x,
                y,
                desc: '',
                prereq: selFocus ? [selFocus] : [],
                any: [],
                exclusive: [],
                effects: [],
            };
            if (selFocus) {
                const p = S.focus.find((z) => z.id === selFocus);
                if (p && !used.has(`${p.x},${(p.y || 0) + 1}`)) {
                    f.x = p.x;
                    f.y = (p.y || 0) + 1;
                }
            }
            S.focus.push(f);
            selFocus = f.id;
            render();
            touch();
        };
        const f = S.focus.find((x) => x.id === selFocus);
        if (f) {
            body.querySelectorAll('[data-art]').forEach((inp) => (inp.onchange = () => {
                const k = inp.dataset.art;
                f.art = {
                    ...(f.art || {}),
                    [k]: Math.max(k === 'scale' ? 50 : -120, Math.min(k === 'scale' ? 200 : 120, Number(inp.value) || 0)),
                };
                touch();
                render();
            }));
            body.querySelector('[data-art-reset]')?.addEventListener('click', () => {
                delete f.art;
                touch();
                render();
            });
            body.querySelectorAll('[data-ff]').forEach((inp) => {
                inp.onchange = inp.oninput = () => {
                    const k = inp.dataset.ff;
                    if (k === 'id') {
                        const nv = inp.value.trim().replace(/[^a-z0-9_.-]/gi, '_');
                        if (!nv || S.focus.some((z) => z !== f && z.id === nv))
                            return;
                        Tools.renameFocus(S, f.id, nv);
                        selFocus = nv;
                    }
                    else
                        f[k] = inp.type === 'number' ? Number(inp.value) || 0 : inp.value;
                    touch();
                    if (inp.type !== 'text' && inp.tagName !== 'TEXTAREA')
                        setTimeout(render, 0);
                    else if (k === 'title' || k === 'icon')
                        redrawTreeLater();
                };
            });
            body.querySelectorAll('[data-chip]').forEach((b) => {
                b.onclick = () => {
                    const key = b.dataset.chip, id = b.dataset.id;
                    const before = Tools.clone(S);
                    const arr = f[key] || (f[key] = []);
                    f[key] = arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id];
                    if (key === 'exclusive') {
                        const o = S.focus.find((z) => z.id === id);
                        if (o) {
                            o.exclusive = o.exclusive || [];
                            if (f.exclusive.includes(id) && !o.exclusive.includes(f.id))
                                o.exclusive.push(f.id);
                            if (!f.exclusive.includes(id))
                                o.exclusive = o.exclusive.filter((x) => x !== f.id);
                        }
                    }
                    const errors = Tools.validate(S).filter((i) => i.level === 'error' && i.path.startsWith('focus'));
                    if (errors.length) {
                        S = before;
                        alertBox(errors[0].message);
                        return;
                    }
                    render();
                    touch();
                };
            });
            const iconIn = body.querySelector('[data-icon-file]');
            body.querySelector('[data-icon-img]')?.addEventListener('click', () => iconIn.click());
            iconIn?.addEventListener('change', () => {
                const file = iconIn.files && iconIn.files[0];
                iconIn.value = '';
                if (file)
                    shrink(file, 1024, (url) => {
                        f.iconImage = url;
                        render();
                        touch();
                    });
            });
            body.querySelector('[data-icon-del]')?.addEventListener('click', () => {
                delete f.iconImage;
                render();
                touch();
            });
            body.querySelector('[data-del-focus]').onclick = async () => {
                if (!(await confirmBox(i18n('maker.campaignEditor.362'))))
                    return;
                S.focus = S.focus.filter((z) => z !== f);
                S.focus.forEach((z) => ['prereq', 'any', 'exclusive'].forEach((key) => {
                    z[key] = (z[key] || []).filter((id) => id !== f.id);
                }));
                selFocus = null;
                render();
                touch();
            };
        }
        // 끌어서 옮기기 (칸에 맞춤) — 조금만 움직이면 고르기
        const tree = $('cpeTree');
        tree.querySelectorAll('[data-node]').forEach((n) => {
            n.onkeydown = (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (linkTool)
                        connectFocus(n.dataset.node);
                    else {
                        selFocus = n.dataset.node;
                        render();
                    }
                }
            };
            n.onpointerdown = (e) => {
                const node = S.focus.find((z) => z.id === n.dataset.node);
                if (!node)
                    return;
                if (e.button !== 0)
                    return;
                e.stopPropagation();
                if (linkTool) {
                    connectFocus(node.id);
                    return;
                }
                const sx = e.clientX, sy = e.clientY, ox = parseFloat(n.style.left), oy = parseFloat(n.style.top);
                let moved = false;
                n.setPointerCapture(e.pointerId);
                n.onpointermove = (ev) => {
                    const dx = (ev.clientX - sx) / zoom, dy = (ev.clientY - sy) / zoom;
                    if (Math.abs(dx) + Math.abs(dy) > 4)
                        moved = true;
                    if (moved) {
                        n.style.left = ox + dx + 'px';
                        n.style.top = oy + dy + 'px';
                        n.classList.add('drag');
                    }
                };
                n.onpointerup = (ev) => {
                    n.onpointermove = n.onpointerup = null;
                    if (moved) {
                        const nx = Math.max(0, Math.round((ox + (ev.clientX - sx) / zoom - FP) / (FW + FGX))), ny = Math.max(0, Math.round((oy + (ev.clientY - sy) / zoom - FP) / (FH + FGY)));
                        if (!S.focus.some((z) => z !== node && Number(z.x) === nx && Number(z.y) === ny)) {
                            node.x = Math.min(200, nx);
                            node.y = Math.min(200, ny);
                            touch();
                        }
                    }
                    else
                        selFocus = node.id;
                    render();
                };
            };
        });
    }
    let redrawT = 0;
    const redrawTreeLater = () => {
        clearTimeout(redrawT);
        redrawT = setTimeout(() => {
            if (rawPending.size)
                return;
            const ae = document.activeElement, k = ae && ae.dataset && ae.dataset.ff, pos = ae && ae.selectionStart;
            render();
            if (k) {
                const n = document.querySelector(`[data-ff="${k}"]`);
                if (n) {
                    n.focus();
                    try {
                        n.setSelectionRange(pos, pos);
                    }
                    catch (e) {
                        /* 숫자 칸 */
                    }
                }
            }
        }, 600);
    };
    function bindCrises(body) {
        body.querySelector('[data-add-crisis]').onclick = () => {
            const c = blankCrisis();
            S.crises.push(c);
            selCrisis = c.id;
            render();
            touch();
        };
        body.querySelectorAll('[data-crisis]').forEach((b) => {
            b.onclick = () => {
                selCrisis = b.dataset.crisis;
                render();
            };
        });
        const c = S.crises.find((x) => x.id === selCrisis);
        if (!c)
            return;
        body.querySelectorAll('[data-cf]').forEach((inp) => {
            inp.oninput = () => {
                const k = inp.dataset.cf;
                if (k === 'id') {
                    const nv = inp.value.trim().replace(/[^a-z0-9_.-]/gi, '_');
                    if (!nv || S.crises.some((z) => z !== c && z.id === nv))
                        return;
                    c.id = nv;
                    selCrisis = nv;
                }
                else
                    c[k] = inp.value;
                touch();
            };
            inp.onchange = () => {
                if (inp.dataset.cf === 'title' || inp.dataset.cf === 'color')
                    setTimeout(render, 0);
            };
        });
        body.querySelector('[data-del-crisis]').onclick = async () => {
            if (!(await confirmBox(i18n('maker.campaignEditor.363', { title: c.title }))))
                return;
            S.crises = S.crises.filter((z) => z !== c);
            selCrisis = null;
            render();
            touch();
        };
        if (detailMode === 'json')
            return; // JSON으로 고치는 중 — 칸이 없음
        const imgIn = body.querySelector('[data-img-file]');
        body.querySelector('[data-img]').onclick = () => imgIn.click();
        imgIn.onchange = () => {
            const f = imgIn.files && imgIn.files[0];
            imgIn.value = '';
            if (f)
                shrink(f, 900, (url) => {
                    c.image = url;
                    render();
                    touch();
                });
        };
        body.querySelector('[data-img-del]')?.addEventListener('click', () => {
            c.image = '';
            render();
            touch();
        });
        body.querySelectorAll('[data-row]').forEach((row) => {
            const key = row.dataset.row, i = +row.dataset.i, r = c[key][i];
            row.querySelectorAll('[data-rf]').forEach((inp) => {
                inp.oninput = () => {
                    r[inp.dataset.rf] =
                        inp.type === 'number' ? (inp.value === '' ? '' : Number(inp.value)) : inp.value;
                    touch();
                };
            });
            row.querySelectorAll('[data-rb]').forEach((inp) => {
                inp.onchange = () => {
                    r[inp.dataset.rb] = inp.checked;
                    render();
                    touch();
                };
            });
            row.querySelector('[data-del-row]').onclick = () => {
                c[key].splice(i, 1);
                render();
                touch();
            };
        });
        body.querySelectorAll('[data-add-row]').forEach((b) => {
            b.onclick = () => {
                const key = b.dataset.addRow;
                c[key] = c[key] || [];
                c[key].push(key === 'meters'
                    ? {
                        id: uid('m'),
                        name: i18n('maker.campaignEditor.364'),
                        start: 0,
                        min: 0,
                        max: 100,
                        perMonth: 0,
                        color: '',
                    }
                    : key === 'missions'
                        ? {
                            id: uid('ms'),
                            title: i18n('maker.campaignEditor.365'),
                            desc: '',
                            days: 90,
                            condition: null,
                            success: [],
                            fail: [],
                        }
                        : {
                            id: uid('o'),
                            title: i18n('maker.campaignEditor.366'),
                            text: '',
                            condition: null,
                            effects: [],
                        });
                render();
                touch();
            };
        });
        body.querySelector('[data-crisis-example]').onclick = () => {
            const m = (c.meters || [])[0], mid = m ? m.id : 'tension';
            c.events = [
                ...(c.events || []),
                {
                    id: uid('ev'),
                    title: i18n('maker.campaignEditor.367', { title: c.title }),
                    desc: i18n('maker.campaignEditor.368'),
                    super: true,
                    quote: i18n('maker.campaignEditor.369'),
                    quote_author: i18n('maker.campaignEditor.370'),
                    trigger: { var: { name: mid, gte: 60 } },
                    options: [
                        {
                            text: i18n('maker.campaignEditor.371'),
                            effects: [
                                { add_var: { name: mid, value: -10 } },
                                { approval: { of: 'cabinet', add: -2 } },
                            ],
                        },
                        {
                            text: i18n('maker.campaignEditor.372'),
                            effects: [{ add_var: { name: mid, value: 10 } }],
                        },
                    ],
                },
            ];
            c.decisions = [
                ...(c.decisions || []),
                {
                    id: uid('dc'),
                    title: i18n('maker.campaignEditor.373'),
                    desc: i18n('maker.campaignEditor.374', {
                        name: m ? m.name : i18n('maker.campaignEditor.299'),
                    }),
                    cooldown_days: 60,
                    effects: [{ add_var: { name: mid, value: -5 } }],
                },
            ];
            render();
            touch();
        };
    }
    function bindEndings(body) {
        body.querySelectorAll('[data-ending]').forEach((row) => {
            const i = +row.dataset.ending, e = S.endings[i];
            row.querySelectorAll('[data-ef]').forEach((inp) => {
                inp.oninput = () => {
                    e[inp.dataset.ef] = inp.value;
                    touch();
                };
            });
            row.querySelector('[data-del]').onclick = () => {
                S.endings.splice(i, 1);
                render();
                touch();
            };
        });
        body.querySelector('[data-add-ending]').onclick = () => {
            S.endings.push({ id: uid('e'), title: i18n('maker.campaignEditor.366'), text: '', condition: null });
            render();
            touch();
        };
    }
    function shrink(file, max, done) {
        const fr = new FileReader();
        fr.onload = (ev) => {
            const img = new Image();
            img.onload = () => {
                const s = Math.min(1, max / Math.max(img.width, img.height));
                const cv = document.createElement('canvas');
                cv.width = Math.round(img.width * s);
                cv.height = Math.round(img.height * s);
                cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
                let u = '';
                try {
                    u = cv.toDataURL('image/webp', 0.82);
                }
                catch (e) {
                    /* 지원 안 함 */
                }
                if (!u.startsWith('data:image/webp'))
                    u = cv.toDataURL('image/png');
                done(u);
            };
            img.src = ev.target.result;
        };
        fr.readAsDataURL(file);
    }
    // ---------------------------------------------------------------
    // 저장 · 목록 · 파일 · 플레이
    // ---------------------------------------------------------------
    let saveT = 0;
    function touch() {
        const next = JSON.stringify(S);
        if (baseline && next !== baseline) {
            past.push(baseline);
            if (past.length > 60)
                past.shift();
            future = [];
        }
        baseline = next;
        saveStatus = i18n('maker.campaignEditor.375');
        if ($('cpSaveStatus'))
            $('cpSaveStatus').textContent = saveStatus;
        // Update toolbar without stealing input focus.
        document.querySelector('[data-history="undo"]')?.toggleAttribute('disabled', !past.length);
        document.querySelector('[data-history="redo"]')?.toggleAttribute('disabled', !future.length);
        clearTimeout(saveT);
        saveT = setTimeout(saveNow, 600);
    }
    async function saveNow() {
        clearTimeout(saveT);
        saveT = 0;
        const snapshot = Tools.clone(S);
        try {
            await dbPut({
                id: snapshot.id,
                title: snapshot.title || i18n('sim.news.8'),
                updatedAt: Date.now(),
                data: snapshot,
            });
            localStorage.setItem(LAST, snapshot.id);
            if (S.id === snapshot.id)
                history.replaceState(null, '', 'scenario.html?item=' + encodeURIComponent(snapshot.id));
            saveStatus = i18n('maker.campaignEditor.376');
        }
        catch (e) {
            saveStatus = i18n('maker.campaignEditor.377');
        }
        if ($('cpSaveStatus'))
            $('cpSaveStatus').textContent = rawPending.size ? i18n('maker.campaignEditor.378') : saveStatus;
        await refreshLibrary();
    }
    async function refreshLibrary() {
        const all = (await dbTitles().catch(() => [])).sort((a, b) => b.updatedAt - a.updatedAt);
        HemiGameUI.surface($('cpLibrary'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
            HemiGameUI.content(HemiGameUI.jsx("option", { ...HemiGameUI.fields('option', { value: '', disabled: '' }) },
                i18n('maker.campaignEditor.379'),
                HemiGameUI.content(all.length),
                ")")),
            HemiGameUI.content(all.map((it) => (HemiGameUI.jsx("option", { ...HemiGameUI.fields('option', {
                    value: esc(it.id),
                    ...HemiGameUI.props(it.id === S.id ? 'selected' : ''),
                }) }, it.title))))));
    }
    function normalize(d) {
        if (!d || d.format !== FORMAT)
            return null;
        const out = { ...blank(), ...d };
        ['starts', 'events', 'decisions', 'focus', 'crises', 'endings', 'articles'].forEach((k) => {
            if (!Array.isArray(out[k]))
                out[k] = [];
        });
        if (!out.starts.length)
            out.starts = blank().starts;
        if (!out.variables || typeof out.variables !== 'object' || Array.isArray(out.variables))
            out.variables = {};
        return out;
    }
    function open(it) {
        S = normalize(it.data) || blank();
        resetHistory();
        selFocus = null;
        selCrisis = null;
        render();
        try {
            localStorage.setItem(LAST, S.id);
        }
        catch (e) {
            /* 무시 */
        }
    }
    async function exportFile() {
        await saveNow();
        const blob = window.HemiFile
            ? await window.HemiFile.encode(S)
            : new Blob([JSON.stringify(S)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${(S.title || 'campaign').replace(/[\\/:*?"<>|]/g, '_')}.hemicmp`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    }
    async function importFile(f) {
        try {
            const raw = JSON.parse(window.HemiFile ? await window.HemiFile.readText(f) : await f.text());
            if (raw && raw.__hemiFiles)
                throw Error(i18n('maker.makerStore.folderFile'));
            const issues = Tools.validate(raw).filter((i) => i.level === 'error');
            if (issues.length)
                throw Error(issues.map((i) => i.path + ': ' + i.message).join(' / '));
            const d = normalize(raw);
            if (!d)
                throw new Error('format');
            const all = await dbTitles().catch(() => []);
            if (all.some((it) => it.id === d.id) &&
                !(await confirmBox(i18n('maker.campaignEditor.380', { title: d.title }))))
                d.id = uid('cmp');
            S = d;
            resetHistory();
            selFocus = null;
            selCrisis = null;
            render();
            await saveNow();
        }
        catch (e) {
            alertBox(i18n('maker.campaignEditor.381') + ' ' + e.message);
        }
    }
    function check() {
        return Tools.validate(S)
            .filter((i) => i.level === 'error')
            .map((i) => i.path + ': ' + i.message);
    }
    async function play() {
        await saveNow();
        const errs = check();
        if (errs.length) {
            alertBox(i18n('maker.campaignEditor.382') + ' ' + errs.join('\n- '));
            return;
        }
        let start = S.starts[0];
        if (S.starts.length > 1)
            start = await pickStart();
        if (!start)
            return;
        const d = JSON.parse(JSON.stringify(S));
        d.starts.forEach((s) => {
            delete s.state;
        });
        d._startId = start.id;
        const name = `${S.title || i18n('sim.campaign.2')}${S.starts.length > 1 && start.name ? ` — ${start.name}` : ''}`;
        try {
            [
                'hemiBootCampaign',
                'hemiBootCampaignPending',
                'hemiBootChallenge',
                'hemiBootChallengePending',
                'hemiBootPresetId',
                'hemiBootNewSaveName',
                'hemiBootImportedStateJSON',
                'hemiBootImportedName',
                'hemiBootImportPending',
            ].forEach((k) => sessionStorage.removeItem(k));
            const text = JSON.stringify(d);
            try {
                sessionStorage.setItem('hemiBootCampaign', text);
            }
            catch (e) {
                await window.HemiFile.stash('bootCampaign', { text });
                sessionStorage.setItem('hemiBootCampaignPending', '1');
            }
            if (start.kind === 'save') {
                const st = JSON.stringify(start.state);
                try {
                    sessionStorage.setItem('hemiBootImportedStateJSON', st);
                    sessionStorage.setItem('hemiBootImportedName', name);
                }
                catch (e) {
                    sessionStorage.removeItem('hemiBootImportedStateJSON');
                    await window.HemiFile.stash('bootImport', { name, text: st });
                    sessionStorage.setItem('hemiBootImportPending', '1');
                }
            }
            else {
                sessionStorage.setItem('hemiBootPresetId', start.preset || 'builtin:tutorial');
                sessionStorage.setItem('hemiBootNewSaveName', name);
            }
        }
        catch (e) {
            alertBox(i18n('maker.campaignEditor.383'));
            return;
        }
        location.href = window.HemiDev ? HemiDev.playPage(S) : 'main.html';
    }
    function pickStart() {
        return new Promise((res) => {
            const ov = document.createElement('div');
            ov.className = 'cpe-overlay';
            HemiGameUI.surface(ov, HemiGameUI.jsx("div", { className: 'scn-card cpe-pick' },
                HemiGameUI.jsx("div", { className: 'scn-h' }, i18n('maker.campaignEditor.384')),
                S.starts.map((s, i) => (HemiGameUI.jsx("button", { type: 'button', className: 'cpe-pick-item', "data-i": HemiGameUI.label(i) },
                    HemiGameUI.jsx("b", null, s.name || esc(i18n('sim.core.7'))),
                    HemiGameUI.jsx("span", { className: 'scn-dim' }, s.desc || '')))),
                HemiGameUI.jsx("div", { className: 'scn-row' },
                    HemiGameUI.jsx("button", { type: 'button', className: 'scn-btn', "data-cancel": '' }, i18n('common.cancel')))));
            const done = (v) => {
                ov.remove();
                res(v);
            };
            ov.querySelectorAll('[data-i]').forEach((b) => {
                b.onclick = () => done(S.starts[+b.dataset.i]);
            });
            ov.querySelector('[data-cancel]').onclick = () => done(null);
            document.body.appendChild(ov);
        });
    }
    document.addEventListener('click', (e) => {
        if (!rawPending.size)
            return;
        const b = e.target.closest('button,a');
        if (!b)
            return;
        if (b.matches('[data-objapply],[data-whole-apply],#cpDiscardDraft,[data-close-issues]'))
            return;
        if (blockedDraft()) {
            e.preventDefault();
            e.stopImmediatePropagation();
        }
    }, true);
    $('cpNew').onclick = async () => {
        await saveNow();
        S = blank();
        resetHistory();
        selFocus = null;
        selCrisis = null;
        tab = 'info';
        render();
        await saveNow();
    };
    $('cpOpen').onclick = () => $('cpFile').click();
    $('cpFile').onchange = (e) => {
        const f = e.target.files && e.target.files[0];
        e.target.value = '';
        if (f)
            importFile(f);
    };
    $('cpExport').onclick = exportFile;
    $('cpPlay').onclick = play;
    $('cpLibrary').onchange = async (e) => {
        if (blockedDraft()) {
            e.target.value = S.id;
            return;
        }
        const selected = e.target.value;
        await saveNow();
        const it = await dbGet(selected).catch(() => null);
        if (it)
            open(it);
    };
    document.querySelector('a.scn-back[href="maker.html"]')?.addEventListener('click', async (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)
            return;
        e.preventDefault();
        await saveNow();
        location.href = 'maker.html';
    });
    window.addEventListener('beforeunload', () => {
        if (saveT)
            saveNow();
    });
    Store.watch(KIND, () => S.id, () => !!saveT || rawPending.size > 0);
    (async function init() {
        try {
            presets = window.HemiPresets ? await HemiPresets.list() : [];
        }
        catch (e) {
            presets = [];
        }
        const all = (await dbTitles().catch(() => [])).sort((a, b) => b.updatedAt - a.updatedAt);
        let last = null;
        try {
            last = localStorage.getItem(LAST);
        }
        catch (e) {
            /* 무시 */
        }
        const params = new URLSearchParams(location.search), requested = params.get('item');
        const row = params.has('new')
            ? null
            : requested
                ? all.find((x) => x.id === requested)
                : all.find((x) => x.id === last) || all[0];
        const it = row ? await dbGet(row.id).catch(() => null) : null;
        if (requested && !it)
            alertBox(i18n('maker.campaignEditor.385'));
        if (it)
            S = normalize(it.data) || blank();
        resetHistory();
        render();
        refreshLibrary();
        if (!it)
            saveNow();
    })();
    window.HemiCampaignEditor = {
        get data() {
            return S;
        },
        set data(v) {
            S = normalize(v) || S;
            resetHistory();
            render();
        },
        play,
        importFile,
        check,
        setTab: (t) => {
            tab = t;
            render();
        },
    };
})();
