// ===== 새 메이커 (1.7.9 · studio.html) =====
// 시나리오(.hemicmp)와 챌린지(.hemichl)를 한 화면에서 만든다. 저장소 · 파일 형식은 지금 메이커와 같아서 어느 쪽에서 열어도 된다.
//   - 왼쪽 차례(#stNav)에서 고르고 가운데(#stMain)에서 고친다. 간단 모드는 꼭 필요한 것만, 전체 모드는 형식이 가진 모든 칸
//   - 조건 · 효과는 문장으로 (js/features/phrases.js). 문장으로 옮길 수 없는 것은 JSON 그대로 두고 전체 모드에서 고친다
//   - 오른쪽(#stLive)은 실제 게임 (js/features/studio-live.js ↔ live.js). 조건 옆 점은 지금 게임에서 맞는지, 사건 옆 글은 몇 번 일어났는지
/* global i18n, HemiUI, HemiPresets, HemiFile */
(function () {
    'use strict';
    const PH = window.HemiPhrases,
        Store = window.HemiMakerStore,
        Tools = window.HemiCampaignTools,
        CD = window.HemiChallengeData,
        Box = window.HemiSandbox,
        L = (k, v) => i18n('pv.studio.' + k, v),
        $ = (id) => document.getElementById(id);
    const esc = (s) =>
            String(s ?? '').replace(
                /[&<>"']/g,
                (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
            ),
        obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {}),
        arr = (x) => (Array.isArray(x) ? x : []),
        isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
    const uid = (p) => p + '_' + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5),
        clone = (o) => JSON.parse(JSON.stringify(o)),
        get = (k, d) => {
            try {
                return localStorage.getItem(k) || d;
            } catch (e) {
                return d;
            }
        },
        put = (k, v) => {
            try {
                localStorage.setItem(k, v);
            } catch (e) {
                /* 기억만 못 한다 */
            }
        };
    const FORMAT = { campaign: 'hemicycle-campaign@1', challenge: 'hemicycle-challenge@1' },
        EXT = { campaign: 'hemicmp', challenge: 'hemichl' },
        app = $('stApp'),
        main = $('stMain');
    // [이름, 전체 모드에서만, 어디에 속하나]
    const SEC = {
        campaign: [
            ['about'],
            ['start'],
            ['focus'],
            ['events'],
            ['decisions'],
            ['endings'],
            ['crises', 1],
            ['articles', 1],
            ['vars', 1],
            ['rules', 1],
            ['scripts', 1],
            ['ai'],
            ['json', 1],
            ['check'],
        ],
        challenge: [
            ['about'],
            ['start'],
            ['goals'],
            ['failures'],
            ['events'],
            ['decisions'],
            ['vars', 1],
            ['scripts', 1],
            ['ai'],
            ['json', 1],
            ['check'],
        ],
    };
    const TOOLS = ['ai', 'json', 'check'];
    let kind = 'campaign',
        S = null,
        mode = get('hemiStudioMode', 'simple'),
        sec = 'about',
        open = new Set(),
        past = [],
        future = [],
        base = '',
        lastKey = '',
        lastT = 0,
        saveT = 0,
        saved = 'saved',
        presets = [],
        stamp = 0,
        startInfo = null,
        pasted = null,
        trial = null,
        tried = null,
        checked = {},
        jsonErr = {},
        aiAsk = '',
        view = 'game';
    const say = (t) => {
            $('stSay').textContent = '';
            setTimeout(() => {
                $('stSay').textContent = t;
            }, 30);
        },
        full = () => mode === 'full';

    // ---------------------------------------------------------------
    // 만드는 것 — 시작 세이브(수 MB)는 기록에 넣지 않고 따로 둔다
    // ---------------------------------------------------------------
    const states = new Map(),
        packed = (o) =>
            JSON.stringify(o, (k, v) => {
                if (k !== 'state' || !isObj(v)) return v;
                let id = [...states].find((x) => x[1] === v);
                if (!id) {
                    id = ['~state:' + states.size, v];
                    states.set(...id);
                }
                return id[0];
            }),
        unpack = (t) => JSON.parse(t, (k, v) => (k === 'state' && states.has(v) ? states.get(v) : v));
    const at = (p) => p.split('.').reduce((o, k) => (o == null ? o : o[k]), S),
        put2 = (p, v) => {
            const ks = p.split('.'),
                last = ks.pop(),
                o = ks.reduce((a, k) => (a[k] == null ? (a[k] = {}) : a[k]), S);
            if (v === undefined) delete o[last];
            else o[last] = v;
        };
    const starts = () => (kind === 'campaign' ? S.starts[0] : S.start) || {},
        startPath = () => (kind === 'campaign' ? 'starts.0' : 'start');
    function blank(k) {
        const o = {
            format: FORMAT[k],
            id: uid(k === 'campaign' ? 'cmp' : 'scn'),
            title: L('newTitle_' + k),
            author: '',
            version: '1.0',
            description: '',
            variables: {},
            events: [],
            decisions: [],
            scripts: [],
        };
        return k === 'campaign'
            ? {
                  ...o,
                  lore: '',
                  starts: [{ id: 's1', name: '', desc: '', kind: 'preset', preset: 'builtin:tutorial' }],
                  time: { mode: 'turn', startDate: '', startHour: 0, defaultSpeed: 1 },
                  focus: [],
                  crises: [],
                  endings: [],
                  articles: [],
              }
            : {
                  ...o,
                  briefing: '',
                  winText: '',
                  loseText: '',
                  start: { kind: 'preset', preset: 'builtin:tutorial' },
                  deadline: '',
                  surviveToDeadline: false,
                  goals: [],
                  failures: [],
              };
    }
    function normalize(d) {
        if (!isObj(d)) return null;
        const f = d.format === 'hemicycle-scenario@1' ? FORMAT.challenge : d.format,
            k = Object.keys(FORMAT).find((x) => FORMAT[x] === f);
        if (!k) return null;
        const o = { ...blank(k), ...d, format: f };
        [
            'events',
            'decisions',
            'scripts',
            ...(k === 'campaign' ? ['starts', 'focus', 'crises', 'endings', 'articles'] : ['goals', 'failures']),
        ].forEach((x) => {
            o[x] = arr(o[x]).filter(isObj);
            o[x].forEach((y) => {
                if (!y.id) y.id = uid(x[0]);
            });
        });
        o.variables = obj(o.variables);
        if (k === 'campaign' && !o.starts.length) o.starts = blank(k).starts;
        if (k === 'challenge') {
            if (!isObj(o.start)) o.start = blank(k).start;
            ['goals', 'failures'].forEach((x) =>
                o[x].forEach((g) => {
                    if (g.kind) g.condition = CD.toCond(g.kind, g.p);
                    else {
                        const t = PH.toKind(g.condition || {});
                        g.kind = t.kind;
                        g.p = t.p;
                    }
                    if (g.text && g.text === PH.sayAll(g.condition, 'cond', {})) g.text = '';
                })
            );
        }
        return { kind: k, data: o };
    }
    function touch(key) {
        const next = packed(S);
        if (next === base) return;
        const t = Date.now();
        if (!(key && key === lastKey && t - lastT < 1500)) {
            past.push(base);
            if (past.length > 80) past.shift();
        }
        future = [];
        base = next;
        lastKey = key || '';
        lastT = t;
        saved = 'dirty';
        clearTimeout(saveT);
        saveT = setTimeout(saveNow, 500);
        live.changed();
        paintTop();
    }
    function travel(back) {
        const from = back ? past : future,
            to = back ? future : past;
        if (!from.length) return;
        to.push(base);
        base = from.pop();
        S = unpack(base);
        lastKey = '';
        saved = 'dirty';
        clearTimeout(saveT);
        saveT = setTimeout(saveNow, 300);
        live.changed();
        draw();
        say(L(back ? 'undone' : 'redone'));
    }
    async function saveNow() {
        clearTimeout(saveT);
        saveT = 0;
        const id = S.id,
            data = clone(S);
        try {
            await Store.put(kind, { id, title: S.title || L('untitled'), updatedAt: Date.now(), data });
            put(Store.types[kind].last, id);
            saved = saveT ? 'dirty' : 'saved';
            if (S.id === id)
                history.replaceState(null, '', `studio.html?kind=${kind}&item=${encodeURIComponent(id)}`);
        } catch (e) {
            saved = 'failed';
        }
        paintTop();
    }
    function load(d, how) {
        const n = normalize(d);
        if (!n) return false;
        kind = n.kind;
        S = n.data;
        states.clear();
        base = packed(S);
        if (how !== 'keep') {
            past = [];
            future = [];
        }
        open = new Set();
        stamp++;
        startInfo = null;
        tried = null;
        pasted = null;
        checked = {};
        jsonErr = {};
        if (!SEC[kind].some((x) => x[0] === sec)) sec = 'about';
        document.title = 'Hemicycle — ' + (S.title || L('untitled'));
        summary();
        return true;
    }
    const FL = { flag: 1, not_flag: 1, has_flag: 1, set_flag: 1, clear_flag: 1 };
    // 이야기에 나오는 표식 · 값의 이름을 모두 모은다
    function names() {
        const flags = new Set(),
            vars = new Set([
                ...Object.keys(obj(S.variables)),
                ...arr(S.crises).flatMap((c) => arr(c.meters).map((m) => m.id)),
            ]);
        const walk = (o) => {
            if (!o || typeof o !== 'object') return;
            Object.entries(o).forEach(([k, v]) => {
                if (k === 'state') return;
                if (!Array.isArray(o) && FL[k] && typeof v === 'string' && v && !/^(focus|crisis)_/.test(v))
                    flags.add(v);
                if (!Array.isArray(o) && ['var', 'add_var', 'set_var'].includes(k) && isObj(v) && v.name)
                    vars.add(v.name);
                walk(v);
            });
        };
        walk(S);
        return { flags: [...flags].sort(), vars: [...vars] };
    }
    const crisisAll = (k) => arr(S.crises).flatMap((c) => arr(c[k]));
    function ctx() {
        const n = names(),
            p =
                live.state && live.state.parties && live.state.parties.length
                    ? live.state.parties.map((x) => x.name)
                    : (startInfo && startInfo.parties) || [];
        return {
            parties: p,
            vars: n.vars,
            flags: n.flags,
            events: [...S.events, ...crisisAll('events')],
            decisions: [...S.decisions, ...crisisAll('decisions')],
            focuss: arr(S.focus),
        };
    }
    // 이름 바꾸기 — 이 이름을 쓰는 조건 · 효과 · 글 속 {var:이름}도 함께
    function rename(what, a, b) {
        const walk = (o) => {
            if (!o || typeof o !== 'object') return;
            Object.entries(o).forEach(([k, v]) => {
                if (k === 'state') return;
                if (what === 'flag' && FL[k] && v === a) o[k] = b;
                if (what === 'var' && ['var', 'add_var', 'set_var'].includes(k) && isObj(v) && v.name === a)
                    v.name = b;
                if (what === 'var' && typeof v === 'string' && v.includes(`{var:${a}}`))
                    o[k] = v.split(`{var:${a}}`).join(`{var:${b}}`);
                walk(v);
            });
        };
        if (what === 'var')
            S.variables = Object.fromEntries(Object.entries(S.variables).map(([k, v]) => [k === a ? b : k, v]));
        walk(S);
    }
    async function summary() {
        const st = starts(),
            me = stamp;
        try {
            let s = st.state;
            if (st.kind !== 'save') {
                const p = await HemiPresets.find(st.preset);
                s = null;
                if (p) startInfo = { title: p.title, date: p.date, parties: [] };
            } else if (s) {
                const c = s.config || {},
                    pl = s.parliament || s.data || {};
                startInfo = {
                    title: c.nationName || st.name || '',
                    date: c.nationDateYear ? `${c.nationDateYear}` : '',
                    parties: arr(pl.parties)
                        .filter((p) => p && p.ideologyId !== 9999 && p.status !== 'dissolved')
                        .map((p) => p.name)
                        .filter(Boolean),
                };
            }
        } catch (e) {
            startInfo = null;
        }
        if (me === stamp && sec === 'start') draw();
    }
    const startYear = () => {
            if (live.state && live.state.date) return live.state.date;
            const m = /(\d{3,4})\D+(\d{1,2})?\D*(\d{1,2})?/.exec((startInfo && startInfo.date) || '');
            return m ? `${m[1]}-${String(m[2] || 1).padStart(2, '0')}-${String(m[3] || 1).padStart(2, '0')}` : '';
        },
        plus = (d, y) => (/^\d{4}-/.test(d) ? `${String(+d.slice(0, 4) + y).padStart(4, '0')}${d.slice(4)}` : d);
    // 글을 비운 목표는 조건을 문장으로 적어 내보낸다
    const compiled = (d) => {
        const o = CD.compile(d);
        ['goals', 'failures'].forEach((k) =>
            arr(o[k]).forEach((g, i) => {
                if (!d[k][i].text) g.text = PH.sayAll(g.condition, 'cond', {});
            })
        );
        return o;
    };
    const work = () => {
        const st = starts(),
            d =
                kind === 'campaign'
                    ? clone({ ...S, starts: S.starts.map(({ state, ...x }) => x) })
                    : compiled({ ...S, start: undefined });
        return { kind, start: st, startId: kind === 'campaign' ? st.id : null, stamp, data: d, conds: shown() };
    };

    // ---------------------------------------------------------------
    // 그리기 도구 — data-p: 값의 자리, data-a: 할 일
    // ---------------------------------------------------------------
    const val = (p) => {
        const v = at(p);
        return v == null ? '' : v;
    };
    const fld = (label, inner, hint, cls = '') => (
        <label className={HemiGameUI.label('st-f ' + cls)}>
            <span>{label}</span>
            {HemiGameUI.content(inner)}
            {hint ? <small>{hint}</small> : ''}
        </label>
    );
    const txt = (p, label, o = {}) =>
        fld(
            label,
            <input
                className={'scn-in'}
                type={'text'}
                data-p={p}
                defaultValue={val(p)}
                maxLength={HemiGameUI.label(o.max || 200)}
                placeholder={o.ph || ''}
            />,
            o.hint,
            o.cls
        );
    const area = (p, label, o = {}) =>
        fld(
            label,
            <textarea
                className={'scn-in'}
                data-p={p}
                rows={HemiGameUI.label(o.rows || 4)}
                placeholder={o.ph || ''}
            >
                {val(p)}
            </textarea>,
            o.hint,
            'st-wide'
        );
    const numb = (p, label, o = {}) =>
        fld(
            label,
            <input
                {...HemiGameUI.fields('input', {
                    class: 'scn-in',
                    type: 'number',
                    'data-p': esc(p),
                    'data-t': 'num',
                    value: esc(val(p)),
                    ...HemiGameUI.props(o.min != null ? `min="${o.min}"` : ''),
                    ...HemiGameUI.props(o.max != null ? `max="${o.max}"` : ''),
                    step: 'any',
                    placeholder: esc(o.ph || ''),
                })}
            />,
            o.hint,
            o.cls || 'st-s'
        );
    const pick = (p, label, opts, o = {}) =>
        fld(
            label,
            <select
                {...HemiGameUI.fields('select', {
                    class: 'scn-in',
                    'data-p': esc(p),
                    ...HemiGameUI.props(o.redraw ? 'data-redraw' : ''),
                    ...HemiGameUI.props(o.t ? `data-t="${o.t}"` : ''),
                })}
            >
                {opts.map(([v, t]) => (
                    <option
                        {...HemiGameUI.fields('option', {
                            value: esc(v),
                            ...HemiGameUI.props(String(o.value ?? val(p)) === String(v) ? 'selected' : ''),
                        })}
                    >
                        {t}
                    </option>
                ))}
            </select>,
            o.hint,
            o.cls
        );
    const tick = (p, label, o = {}) => (
        <label className={'st-ck'}>
            <input
                {...HemiGameUI.fields('input', {
                    type: 'checkbox',
                    'data-p': esc(p),
                    'data-t': o.t || 'bool',
                    ...HemiGameUI.props(o.redraw ? 'data-redraw' : ''),
                    ...HemiGameUI.props((o.t === 'not' ? at(p) === false : !!at(p)) ? 'checked' : ''),
                })}
            />
            <span>
                {label}
                {o.hint ? <small>{o.hint}</small> : ''}
            </span>
        </label>
    );
    const btn = (a, label, o = {}) => (
        <button
            {...HemiGameUI.fields('button', {
                type: 'button',
                class: 'scn-btn ' + (o.cls || ''),
                'data-a': a,
                ...HemiGameUI.props(o.v != null ? `data-v="${esc(o.v)}"` : ''),
                ...HemiGameUI.props(o.off ? 'disabled' : ''),
                ...HemiGameUI.props(o.title ? `title="${esc(o.title)}"` : ''),
            })}
        >
            {label}
        </button>
    );
    const ico = (a, v, ch, label, off) => (
        <button
            {...HemiGameUI.fields('button', {
                type: 'button',
                class: 'scn-x',
                'data-ic': '',
                'data-a': a,
                'data-v': esc(v),
                'aria-label': esc(label),
                title: esc(label),
                ...HemiGameUI.props(off ? 'disabled' : ''),
            })}
        >
            {HemiGameUI.content(ch)}
        </button>
    );
    const box = (title, body, hint, footer = null) => (
            <section className={'scn-card st-box'}>
                {title ? <h2 className={'st-h2'}>{title}</h2> : ''}
                {hint ? <p className={'st-hint'}>{hint}</p> : ''}
                {body}
                {HemiGameUI.content(footer)}
            </section>
        ),
        grid = (...x) => <div className={'st-grid'}>{HemiGameUI.content(HemiGameUI.joinViews(x, ''))}</div>,
        row = (...x) => <div className={'scn-row'}>{HemiGameUI.content(HemiGameUI.joinViews(x, ''))}</div>,
        more = (key, title, body) => (
            <details
                {...HemiGameUI.fields('details', {
                    class: 'st-more',
                    'data-more': key,
                    ...HemiGameUI.props(open.has('m:' + key) ? 'open' : ''),
                })}
            >
                <summary>{title}</summary>
                <div className={'st-morein'}>{body}</div>
            </details>
        );

    // ---- 문장 하나 ----
    const NEW = '~new',
        OTHER = '~other';
    function control(d, k, v, c, id) {
        const f = PH.fieldOf(d, k),
            o = PH.options(f, c),
            y = v[k] == null ? '' : v[k],
            label = f.label || PH.T('f_' + (d.f[k] ? k : k === 'n' ? 'n' : k)),
            a = `data-rk="${k}" aria-label="${esc(label)}" id="${id}-${k}"`;
        if (!o) {
            if (f.t === 'num')
                return (
                    <input
                        {...HemiGameUI.fields('input', {
                            class: 'scn-in st-n',
                            type: 'number',
                            step: 'any',
                            ...HemiGameUI.props(a),
                            value: esc(y),
                            ...HemiGameUI.props(f.min != null ? `min="${f.min}" max="${f.max}"` : ''),
                        })}
                    />
                );
            if (f.t === 'date')
                return (
                    <input
                        {...HemiGameUI.fields('input', {
                            class: 'scn-in st-d',
                            type: 'date',
                            min: '0001-01-01',
                            max: '9999-12-31',
                            ...HemiGameUI.props(a),
                            value: esc(y),
                        })}
                    />
                );
            if (f.t === 'color')
                return (
                    <input
                        {...HemiGameUI.fields('input', {
                            class: 'st-c',
                            type: 'color',
                            ...HemiGameUI.props(a),
                            value: esc(y),
                        })}
                    />
                );
            return f.wide ? (
                <textarea
                    {...HemiGameUI.fields('textarea', {
                        class: 'scn-in st-w',
                        rows: '2',
                        ...HemiGameUI.props(a),
                        placeholder: esc(label),
                    })}
                >
                    {y}
                </textarea>
            ) : (
                <input
                    {...HemiGameUI.fields('input', {
                        class: 'scn-in st-t',
                        type: 'text',
                        ...HemiGameUI.props(a),
                        value: esc(y),
                        placeholder: esc(label),
                    })}
                />
            );
        }
        const l = o.slice();
        if (y !== '' && !l.some((x) => String(x[0]) === String(y))) l.push([y, String(y)]);
        if (y === '') l.unshift(['', L(l.length ? 'choose' : 'nothing')]);
        if (f.t === 'var' || f.t === 'flag') l.push([NEW, L('new_' + f.t)]);
        if (f.t === 'party') l.push([OTHER, L('otherParty')]);
        return (
            <select
                {...HemiGameUI.fields('select', {
                    class: 'scn-in st-sel',
                    ...HemiGameUI.props(a),
                    ...HemiGameUI.props(y === '' ? 'data-empty' : ''),
                })}
            >
                {l.map(([x, t]) => (
                    <option
                        {...HemiGameUI.fields('option', {
                            value: esc(x),
                            ...HemiGameUI.props(String(x) === String(y) ? 'selected' : ''),
                        })}
                    >
                        {t}
                    </option>
                ))}
            </select>
        );
    }
    function rules(path, k, title, hint) {
        const { items, join } = PH.rows(at(path), k),
            c = ctx(),
            pid = 'r' + path.replace(/\W/g, '_');
        const line = (x, i) => {
            const r = PH.read(x, k),
                id = pid + i,
                key = path + '.' + i;
            let body;
            if (r)
                body = PH.parts(r.def, k).map((p) =>
                    typeof p === 'string' ? <span>{p}</span> : control(r.def, p.k, r.v, c, id)
                );
            else if (full())
                body = (
                    <div className={'st-raw'}>
                        <span>{PH.say(x, k, c)}</span>
                        <textarea
                            {...HemiGameUI.fields('textarea', {
                                class: 'scn-in scn-code',
                                rows: '4',
                                spellcheck: 'false',
                                'data-raw': i,
                                'aria-label': 'JSON',
                            })}
                        >
                            {jsonErr[key] ? jsonErr[key].text : JSON.stringify(x, null, 1)}
                        </textarea>
                        {jsonErr[key] ? <em className={'st-err'}>{jsonErr[key].why}</em> : ''}
                    </div>
                );
            else
                body = (
                    <>
                        <span>{PH.say(x, k, c)}</span>
                        <small className={'scn-dim'}>{L('rawSimple')}</small>
                    </>
                );
            return (
                <li className={'st-rule'} data-i={HemiGameUI.label(i)}>
                    {k === 'cond' ? (
                        <span
                            className={'st-dot'}
                            data-dot={HemiGameUI.label(esc(path) + '|' + i)}
                            role={'img'}
                        ></span>
                    ) : (
                        <span className={'st-arrow'} aria-hidden={'true'}>
                            →
                        </span>
                    )}
                    <div className={'st-say'}>{body}</div>
                    {ico('rdel', path + '|' + i, '✕', L('ruleDel'))}
                </li>
            );
        };
        const add = (
            <select
                className={'scn-in st-add'}
                data-radd={path}
                aria-label={HemiGameUI.label(esc(title) + ' — ' + esc(L(k === 'cond' ? 'addCond' : 'addEff')))}
            >
                <option value={''}>{L(k === 'cond' ? 'addCond' : 'addEff')}</option>
                {PH.menu(k, full(), kind).map(([t, l]) => (
                    <optgroup {...HemiGameUI.fields('optgroup', { label: esc(t) })}>
                        {l.map(([v, n]) => (
                            <option value={v}>{n}</option>
                        ))}
                    </optgroup>
                ))}
                {full() ? <option value={'~raw'}>{L('addRaw')}</option> : ''}
            </select>
        );
        return (
            <section className={'st-rules'} data-rules={path} data-kind={HemiGameUI.label(k)} aria-label={title}>
                <div className={'st-rh'}>
                    <b>{title}</b>
                    {k === 'cond' && items.length > 1 ? (
                        <select className={'scn-in st-join'} data-join={''} aria-label={L('join')}>
                            <option
                                {...HemiGameUI.fields('option', {
                                    value: 'all',
                                    ...HemiGameUI.props(join === 'all' ? 'selected' : ''),
                                })}
                            >
                                {L('joinAll')}
                            </option>
                            <option
                                {...HemiGameUI.fields('option', {
                                    value: 'any',
                                    ...HemiGameUI.props(join === 'any' ? 'selected' : ''),
                                })}
                            >
                                {L('joinAny')}
                            </option>
                        </select>
                    ) : (
                        ''
                    )}
                </div>
                {items.length ? (
                    <ul>{HemiGameUI.content(HemiGameUI.joinViews(items.map(line), ''))}</ul>
                ) : (
                    <p className={'st-hint'}>{hint || ''}</p>
                )}
                {add}
            </section>
        );
    }
    // 고쳐 둔 조건 가운데 화면에 보이는 것 — 게임에 물어볼 것
    const shown = () =>
        Object.fromEntries(
            [...main.querySelectorAll('[data-rules][data-kind="cond"]')].map((e) => [
                e.dataset.rules,
                PH.rows(at(e.dataset.rules), 'cond').items,
            ])
        );

    // ---- 카드 목록 — 사건 · 결정 · 목표처럼 여럿인 것 ----
    function cards(path, o) {
        const l = arr(at(path));
        return (
            <>
                {l.length ? (
                    <ol className={'st-cards'}>
                        {l.map((x, i) => {
                            const p = `${path}.${i}`,
                                id = 'c:' + path.replace(/\.\d+/g, (m) => m) + ':' + x.id,
                                on = open.has(id),
                                t = o.title(x, i) || L('untitled');
                            return (
                                <li className={HemiGameUI.label('st-card ' + (on ? 'on' : ''))} data-card={p}>
                                    <div className={'st-ch'}>
                                        <button
                                            type={'button'}
                                            className={'st-cb'}
                                            data-a={'open'}
                                            data-v={id}
                                            aria-expanded={HemiGameUI.label(on)}
                                        >
                                            <span className={'st-no'} aria-hidden={'true'}>
                                                {HemiGameUI.content(i + 1)}
                                            </span>
                                            <span className={'st-ct'}>
                                                <b>{t}</b>
                                                {o.sub ? <small>{o.sub(x, p) || ''}</small> : ''}
                                            </span>
                                        </button>
                                        {o.badge ? (
                                            <span
                                                className={'st-badge'}
                                                data-badge={HemiGameUI.label(o.badge)}
                                                data-id={x.id}
                                            ></span>
                                        ) : (
                                            ''
                                        )}
                                        <span className={'st-ct2'}>
                                            {ico('up', p, '↑', L('up'), i === 0)}
                                            {ico('down', p, '↓', L('down'), i === l.length - 1)}
                                            {o.nodup ? '' : ico('dup', p, '⧉', L('dup'))}
                                            {ico('del', p, '✕', L('del'))}
                                        </span>
                                    </div>
                                    {on ? (
                                        <div className={'st-cin'}>{HemiGameUI.content(o.body(x, p, i))}</div>
                                    ) : (
                                        ''
                                    )}
                                </li>
                            );
                        })}
                    </ol>
                ) : (
                    <div className={'st-empty'}>{o.empty}</div>
                )}
                <div className={'scn-row'}>
                    {btn('add', o.add, { v: path, cls: 'scn-primary' })}
                    {o.samples ? (
                        <select
                            className={'scn-in st-add'}
                            data-sample={HemiGameUI.label(path)}
                            aria-label={L('sample')}
                        >
                            <option value={''}>{L('sample')}</option>
                            {o.samples.map(([k, t]) => (
                                <option value={k}>{t}</option>
                            ))}
                        </select>
                    ) : (
                        ''
                    )}
                </div>
            </>
        );
    }
    const idf = (p) => (full() ? txt(p + '.id', L('id'), { max: 50, hint: L('idHint'), cls: 'st-s' }) : ''),
        img = (p) => (
            <div className={'st-f'}>
                <span>{L('image')}</span>
                <span className={'scn-row'}>
                    {at(p) ? <img className={'cpe-thumb'} src={val(p)} alt={''} /> : ''}
                    <label className={'scn-btn st-file'}>
                        {L(at(p) ? 'imageOther' : 'imagePick')}
                        <input type={'file'} accept={'image/*'} data-img={p} />
                    </label>
                    {at(p) ? ico('unset', p, '✕', L('del')) : ''}
                </span>
            </div>
        );

    // ---------------------------------------------------------------
    // 화면
    // ---------------------------------------------------------------
    const VIEW = {
        about: () => (
            <>
                {HemiGameUI.content(
                    box(
                        '',
                        <>
                            {HemiGameUI.content(txt('title', L('title'), { max: 80 }))}
                            {HemiGameUI.content(txt('description', L('desc'), { hint: L('descHint') }))}
                            {HemiGameUI.content(
                                area(
                                    kind === 'campaign' ? 'lore' : 'briefing',
                                    L(kind === 'campaign' ? 'lore' : 'briefing'),
                                    { rows: 7, hint: L('loreHint') }
                                )
                            )}
                            {HemiGameUI.content(
                                kind === 'challenge'
                                    ? grid(
                                          area('winText', L('winText'), { rows: 3 }),
                                          area('loseText', L('loseText'), { rows: 3 })
                                      )
                                    : ''
                            )}
                            {HemiGameUI.content(
                                grid(
                                    txt('author', L('author'), { max: 60 }),
                                    full() ? txt('version', L('version'), { max: 20 }) : ''
                                )
                            )}
                        </>
                    )
                )}
                {HemiGameUI.content(
                    box(
                        L('tplT'),
                        <div className={'st-tpls'}>
                            {window.HemiStudioTemplates.list(kind).map((t) => (
                                <button
                                    type={'button'}
                                    className={'st-tpl'}
                                    data-a={'tpl'}
                                    data-v={HemiGameUI.label(t.id)}
                                >
                                    <b>{t.title}</b>
                                    <small>{t.note}</small>
                                </button>
                            ))}
                        </div>,
                        L('tplHint')
                    )
                )}
            </>
        ),
        start() {
            const one = (p, s) => {
                const list = presets.filter((x) => !x.comingSoon);
                return (
                    <>
                        {HemiGameUI.content(
                            <div className={'st-seg'} role={'group'} aria-label={L('startFrom')}>
                                {['preset', 'save'].map((k) => (
                                    <button
                                        type={'button'}
                                        data-a={'startKind'}
                                        data-v={HemiGameUI.label(p + '|' + k)}
                                        aria-pressed={HemiGameUI.label((s.kind || 'preset') === k)}
                                    >
                                        {L('from_' + k)}
                                    </button>
                                ))}
                            </div>
                        )}
                        {HemiGameUI.content(
                            s.kind === 'save' ? (
                                <>
                                    {HemiGameUI.content(
                                        row(
                                            btn('pickSave', L(s.state ? 'saveOther' : 'savePick'), {
                                                v: p,
                                                cls: s.state ? '' : 'scn-primary',
                                            }),
                                            <span>{s.state ? s.name || L('saveOk') : L('saveNone')}</span>
                                        )
                                    )}
                                    {HemiGameUI.content(<p className={'st-hint'}>{L('saveHint')}</p>)}
                                </>
                            ) : (
                                <div className={'st-nations'}>
                                    {list.map((x) => (
                                        <button
                                            type={'button'}
                                            className={'st-nation'}
                                            data-a={'preset'}
                                            data-v={HemiGameUI.label(esc(p) + '|' + esc(x.id))}
                                            aria-pressed={HemiGameUI.label(x.id === s.preset)}
                                        >
                                            <b>{x.title}</b>
                                            <small>{x.date || ''}</small>
                                        </button>
                                    ))}
                                </div>
                            )
                        )}
                    </>
                );
            };
            if (kind === 'challenge')
                return (
                    <>
                        {HemiGameUI.content(box(L('startT'), one('start', S.start), L('startHint')))}
                        {HemiGameUI.content(
                            box(
                                L('deadlineT'),
                                <>
                                    {HemiGameUI.content(
                                        grid(
                                            fld(
                                                L('deadline'),
                                                <input
                                                    className={'scn-in'}
                                                    type={'date'}
                                                    min={'0001-01-01'}
                                                    max={'9999-12-31'}
                                                    data-p={'deadline'}
                                                    defaultValue={S.deadline}
                                                />,
                                                L('deadlineHint')
                                            )
                                        )
                                    )}
                                    {HemiGameUI.content(
                                        tick('surviveToDeadline', L('survive'), { hint: L('surviveHint') })
                                    )}
                                </>
                            )
                        )}
                    </>
                );
            const t = obj(S.time);
            return (
                <>
                    {HemiGameUI.content(
                        HemiGameUI.joinViews(
                            S.starts.map((s, i) =>
                                box(
                                    S.starts.length > 1 ? L('startN', { n: i + 1 }) : L('startT'),
                                    <>
                                        {HemiGameUI.content(one('starts.' + i, s))}
                                        {HemiGameUI.content(
                                            full() || S.starts.length > 1 ? (
                                                <>
                                                    {HemiGameUI.content(
                                                        grid(
                                                            txt(`starts.${i}.name`, L('startName')),
                                                            txt(`starts.${i}.desc`, L('startDesc'), { max: 300 })
                                                        )
                                                    )}
                                                    {HemiGameUI.content(
                                                        S.starts.length > 1
                                                            ? row(btn('del', L('startDel'), { v: 'starts.' + i }))
                                                            : ''
                                                    )}
                                                </>
                                            ) : (
                                                ''
                                            )
                                        )}
                                    </>,
                                    i ? '' : L('startHint')
                                )
                            ),
                            ''
                        )
                    )}
                    {HemiGameUI.content(full() ? row(btn('add', L('startAdd'), { v: 'starts' })) : '')}
                    {HemiGameUI.content(
                        box(
                            L('timeT'),
                            grid(
                                pick(
                                    'time.mode',
                                    L('timeMode'),
                                    [
                                        ['turn', L('turn')],
                                        ['realtime', L('realtime')],
                                    ],
                                    { value: t.mode || 'turn', hint: L('timeHint') }
                                ),
                                fld(
                                    L('startDate'),
                                    <input
                                        className={'scn-in'}
                                        type={'date'}
                                        min={'0001-01-01'}
                                        max={'9999-12-31'}
                                        data-p={'time.startDate'}
                                        defaultValue={t.startDate || ''}
                                    />,
                                    L('startDateHint')
                                )
                            )
                        )
                    )}
                </>
            );
        },
        goals: () => goalView('goals'),
        failures: () => goalView('failures'),
        events: () => (
            <>
                {HemiGameUI.content(intro('events'))}
                {HemiGameUI.content(
                    cards('events', {
                        title: (x) => x.title,
                        sub: (x) =>
                            x.trigger_only ? L('called') : PH.sayAll(x.trigger, 'cond', ctx()) || L('always'),
                        badge: 'event',
                        empty: L('eventsNone'),
                        add: L('eventAdd'),
                        samples: window.HemiStudioTemplates.samples('events'),
                        body: eventBody,
                    })
                )}
            </>
        ),
        decisions: () => (
            <>
                {HemiGameUI.content(intro('decisions'))}
                {HemiGameUI.content(
                    cards('decisions', {
                        title: (x) => x.title,
                        sub: (x) => PH.sayAll(x.effects, 'eff', ctx()) || L('noEffect'),
                        badge: 'decision',
                        empty: L('decisionsNone'),
                        add: L('decisionAdd'),
                        samples: window.HemiStudioTemplates.samples('decisions'),
                        body: decisionBody,
                    })
                )}
            </>
        ),
        focus: () => (
            <>
                {HemiGameUI.content(intro('focus'))}
                {HemiGameUI.content(tree())}
                {HemiGameUI.content(
                    cards('focus', {
                        title: (x) => `${x.icon ? x.icon + ' ' : ''}${x.title || ''}`,
                        sub: (x) =>
                            [
                                L('daysN', { n: Number(x.days) || 0 }),
                                arr(x.prereq).length
                                    ? L('afterN', { l: x.prereq.map(focusName).join(', ') })
                                    : L('first'),
                                PH.sayAll(x.effects, 'eff', ctx()),
                            ]
                                .filter(Boolean)
                                .join(' · '),
                        badge: 'focus',
                        empty: L('focusNone'),
                        add: L('focusAdd'),
                        body: focusBody,
                    })
                )}
                {HemiGameUI.content(full() ? row(btn('classic', L('classicFocus'), { v: 'focus' })) : '')}
            </>
        ),
        endings: () => (
            <>
                {HemiGameUI.content(intro('endings'))}
                {HemiGameUI.content(
                    cards('endings', {
                        title: (x) => x.title,
                        sub: (x) => PH.sayAll(x.condition, 'cond', ctx()) || L('endingNoCond'),
                        badge: 'ending',
                        empty: L('endingsNone'),
                        add: L('endingAdd'),
                        body: (x, p) => (
                            <>
                                {HemiGameUI.content(txt(p + '.title', L('title')))}
                                {HemiGameUI.content(
                                    rules(p + '.condition', 'cond', L('endingWhen'), L('endingWhenHint'))
                                )}
                                {HemiGameUI.content(area(p + '.text', L('endingText'), { rows: 5 }))}
                                {HemiGameUI.content(full() ? grid(idf(p), img(p + '.image')) : '')}
                            </>
                        ),
                    })
                )}
            </>
        ),
        crises: () => (
            <>
                {HemiGameUI.content(intro('crises'))}
                {HemiGameUI.content(
                    cards('crises', {
                        title: (x) => x.title,
                        sub: (x) =>
                            [
                                PH.sayAll(x.trigger, 'cond', ctx()) || x.date || L('endingNoCond'),
                                L('crisisSub', { m: arr(x.meters).length, o: arr(x.outcomes).length }),
                            ].join(' · '),
                        badge: 'crisis',
                        empty: L('crisesNone'),
                        add: L('crisisAdd'),
                        body: crisisBody,
                    })
                )}
                {HemiGameUI.content(row(btn('classic', L('classicCrisis'), { v: 'crises' })))}
            </>
        ),
        articles: () => (
            <>
                {HemiGameUI.content(intro('articles'))}
                {HemiGameUI.content(
                    cards('articles', {
                        title: (x) => x.title,
                        sub: (x) => L('when_' + (x.when || 'manual')),
                        empty: L('articlesNone'),
                        add: L('articleAdd'),
                        body: (x, p) => (
                            <>
                                {HemiGameUI.content(txt(p + '.title', L('title')))}
                                {HemiGameUI.content(
                                    grid(txt(p + '.subtitle', L('subtitle')), txt(p + '.source', L('source')))
                                )}
                                {HemiGameUI.content(area(p + '.body', L('body'), { rows: 6 }))}
                                {HemiGameUI.content(
                                    grid(
                                        pick(
                                            p + '.when',
                                            L('articleWhen'),
                                            ['start', 'date', 'focus', 'condition', 'manual'].map((k) => [
                                                k,
                                                L('when_' + k),
                                            ]),
                                            { redraw: 1 }
                                        ),
                                        x.when === 'date'
                                            ? fld(
                                                  L('date'),
                                                  <input
                                                      className={'scn-in'}
                                                      type={'date'}
                                                      data-p={HemiGameUI.label(p + '.date')}
                                                      defaultValue={x.date || ''}
                                                  />
                                              )
                                            : x.when === 'focus'
                                              ? pick(p + '.focus', L('sec_focus'), [
                                                    ['', L('choose')],
                                                    ...S.focus.map((f) => [f.id, f.title || f.id]),
                                                ])
                                              : ''
                                    )
                                )}
                                {HemiGameUI.content(
                                    x.when === 'condition' ? rules(p + '.trigger', 'cond', L('when'), '') : ''
                                )}
                                {HemiGameUI.content(grid(idf(p), img(p + '.image')))}
                            </>
                        ),
                    })
                )}
            </>
        ),
        vars: varsView,
        rules: rulesView,
        scripts: scriptsView,
        ai: aiView,
        json: () => jsonView(),
        check: checkView,
    };
    const intro = (k) => <p className={'st-lead'}>{L('lead_' + k)}</p>,
        focusName = (id) => {
            const f = arr(S.focus).find((x) => x.id === id);
            return f ? f.title || id : id;
        };
    function goalView(k) {
        return (
            <>
                {HemiGameUI.content(intro(k))}
                {HemiGameUI.content(
                    cards(k, {
                        title: (x) => x.text || PH.sayAll(x.condition, 'cond', ctx()) || L('goalNoCond'),
                        sub: (x) =>
                            [
                                x.text ? PH.sayAll(x.condition, 'cond', ctx()) : '',
                                x.required === false ? L('optional') : '',
                                x.hold ? L('hold') : '',
                            ]
                                .filter(Boolean)
                                .join(' · '),
                        badge: k === 'goals' ? 'goal' : 'fail',
                        empty: L(k + 'None'),
                        add: L(k === 'goals' ? 'goalAdd' : 'failAdd'),
                        body: (x, p) => (
                            <>
                                {HemiGameUI.content(
                                    rules(
                                        p + '.condition',
                                        'cond',
                                        L(k === 'goals' ? 'goalWhen' : 'failWhen'),
                                        L('goalHint')
                                    )
                                )}
                                {HemiGameUI.content(txt(p + '.text', L('goalText'), { hint: L('goalTextHint') }))}
                                {HemiGameUI.content(
                                    k === 'goals' ? (
                                        <>
                                            {HemiGameUI.content(
                                                tick(p + '.hold', L('holdT'), { hint: L('holdHint') })
                                            )}
                                            {HemiGameUI.content(
                                                tick(p + '.required', L('optionalT'), {
                                                    t: 'not',
                                                    hint: L('optionalHint'),
                                                })
                                            )}
                                        </>
                                    ) : (
                                        ''
                                    )
                                )}
                            </>
                        ),
                    })
                )}
            </>
        );
    }
    function eventBody(x, p) {
        const o = arr(x.options);
        return (
            <>
                <div className={'st-step'}>
                    <span className={'st-sn'}>1</span>
                    <div>
                        {x.trigger_only ? (
                            <p className={'st-hint'}>{L('calledHint')}</p>
                        ) : (
                            rules(p + '.trigger', 'cond', L('when'), L('whenHint'))
                        )}
                        {full()
                            ? grid(
                                  tick(p + '.trigger_only', L('calledT'), { redraw: 1 }),
                                  tick(p + '.once', L('againT'), { t: 'not' }),
                                  numb(p + '.chance', L('chance'), { min: 0, max: 100, ph: '100' }),
                                  pick(p + '.check', L('checkAt'), [
                                      ['', L('at_date')],
                                      ['election', L('at_election')],
                                      ['any', L('at_any')],
                                  ])
                              )
                            : tick(p + '.once', L('againT'), { t: 'not', hint: L('againHint') })}
                    </div>
                </div>
                {'\n            '}
                <div className={'st-step'}>
                    <span className={'st-sn'}>2</span>
                    <div>
                        {txt(p + '.title', L('eventTitle'))}
                        {area(p + '.desc', L('eventDesc'), { rows: 4, hint: L('fillHint') })}
                        {full() ? (
                            <>
                                {HemiGameUI.content(
                                    grid(
                                        tick(p + '.super', L('superT'), { redraw: 1 }),
                                        tick(p + '.hidden', L('hiddenT')),
                                        idf(p),
                                        img(p + '.image')
                                    )
                                )}
                                {HemiGameUI.content(
                                    x.super
                                        ? grid(
                                              txt(p + '.quote', L('quote')),
                                              txt(p + '.quote_author', L('quoteBy'))
                                          )
                                        : ''
                                )}
                                {HemiGameUI.content(
                                    rules(p + '.immediate', 'eff', L('immediate'), L('immediateHint'))
                                )}
                            </>
                        ) : (
                            ''
                        )}
                    </div>
                </div>
                {'\n            '}
                <div className={'st-step'}>
                    <span className={'st-sn'}>3</span>
                    <div>
                        <b className={'st-lab'}>{L('optionsT')}</b>
                        {o.map((y, i) => {
                            const q = `${p}.options.${i}`;
                            return (
                                <div className={'st-opt'}>
                                    <div className={'scn-row'}>
                                        {txt(q + '.text', L('optionN', { n: i + 1 }), { cls: 'st-grow' })}
                                        {o.length > 1 ? ico('del', q, '✕', L('del')) : ''}
                                    </div>
                                    {rules(q + '.effects', 'eff', L('then'), L('thenHint'))}
                                    {full()
                                        ? more(
                                              q + 't',
                                              L('optionIf'),
                                              rules(q + '.trigger', 'cond', L('optionIf'), L('optionIfHint'))
                                          )
                                        : ''}
                                </div>
                            );
                        })}
                        {row(
                            btn('add', L('optionAdd'), { v: p + '.options' }),
                            btn('fire', L('fire'), { v: x.id }),
                            btn('peek', L('peek'), { v: p })
                        )}
                    </div>
                </div>
            </>
        );
    }
    const decisionBody = (x, p) => (
        <>
            {HemiGameUI.content(txt(p + '.title', L('title')))}
            {HemiGameUI.content(area(p + '.desc', L('decisionDesc'), { rows: 3 }))}
            {HemiGameUI.content(rules(p + '.effects', 'eff', L('then'), L('thenHint')))}
            {HemiGameUI.content(rules(p + '.available', 'cond', L('available'), L('availableHint')))}
            {HemiGameUI.content(
                grid(
                    numb(p + '.cooldown_days', L('cooldown'), { min: 0, hint: L('cooldownHint') }),
                    tick(p + '.once', L('decAgain'), { t: 'not' })
                )
            )}
            {HemiGameUI.content(
                full() ? (
                    <>
                        {HemiGameUI.content(rules(p + '.visible', 'cond', L('visible'), L('visibleHint')))}
                        {HemiGameUI.content(
                            grid(
                                txt(p + '.category', L('category')),
                                txt(p + '.requirement_text', L('reqText')),
                                idf(p)
                            )
                        )}
                    </>
                ) : (
                    ''
                )
            )}
            {HemiGameUI.content(row(btn('take', L('take'), { v: x.id })))}
        </>
    );
    function focusBody(x, p) {
        const others = S.focus.filter((f) => f.id !== x.id),
            chips = (k, label, hint) =>
                others.length ? (
                    <div className={'st-f st-wide'}>
                        <span>{label}</span>
                        <div className={'cpe-chips'}>
                            {others.map((f) => (
                                <button
                                    type={'button'}
                                    className={HemiGameUI.label(
                                        'cpe-chip ' + (arr(x[k]).includes(f.id) ? 'on' : '')
                                    )}
                                    aria-pressed={HemiGameUI.label(arr(x[k]).includes(f.id))}
                                    data-a={'link'}
                                    data-v={HemiGameUI.label(esc(p) + '|' + k + '|' + esc(f.id))}
                                >
                                    {f.title || f.id}
                                </button>
                            ))}
                        </div>
                        {hint ? <small>{hint}</small> : ''}
                    </div>
                ) : (
                    ''
                );
        return (
            <>
                {HemiGameUI.content(
                    grid(
                        txt(p + '.title', L('title')),
                        numb(p + '.days', L('days'), { min: 0 }),
                        txt(p + '.icon', L('icon'), { max: 8, cls: 'st-s' })
                    )
                )}
                {HemiGameUI.content(area(p + '.desc', L('focusDesc'), { rows: 3 }))}
                {HemiGameUI.content(chips('prereq', L('prereq'), L('prereqHint')))}
                {HemiGameUI.content(chips('exclusive', L('exclusive'), L('exclusiveHint')))}
                {HemiGameUI.content(rules(p + '.effects', 'eff', L('focusThen'), L('thenHint')))}
                {HemiGameUI.content(
                    full() ? (
                        <>
                            {HemiGameUI.content(chips('any', L('anyOf')))}
                            {HemiGameUI.content(
                                rules(p + '.available', 'cond', L('available'), L('availableHint'))
                            )}
                            {HemiGameUI.content(
                                grid(
                                    pick(p + '.event', L('focusEvent'), [
                                        ['', L('none')],
                                        ...S.events.map((e) => [e.id, e.title || e.id]),
                                    ]),
                                    idf(p),
                                    img(p + '.iconImage')
                                )
                            )}
                        </>
                    ) : (
                        ''
                    )
                )}
                {HemiGameUI.content(row(btn('focusNow', L('focusNow'), { v: x.id })))}
            </>
        );
    }
    // 방향성이 어떻게 이어지는지 — 보기만 하는 작은 그림
    function tree() {
        const l = S.focus;
        if (l.length < 2) return '';
        const W = 150,
            H = 62,
            x = (f) => (Number(f.x) || 0) * 88 + 8,
            y = (f) => (Number(f.y) || 0) * H + 8,
            w = Math.max(...l.map(x)) + W + 16,
            h = Math.max(...l.map(y)) + 46,
            by = (id) => l.find((f) => f.id === id),
            done = live.state && live.state.focus ? live.state.focus.done : [];
        const wire = (a, b, c) =>
            a && b ? (
                <path
                    className={HemiGameUI.label(c)}
                    d={HemiGameUI.label(
                        'M' +
                            (x(a) + W / 2) +
                            ',' +
                            (y(a) + 36) +
                            ' C' +
                            (x(a) + W / 2) +
                            ',' +
                            (y(a) + 50) +
                            ' ' +
                            (x(b) + W / 2) +
                            ',' +
                            (y(b) - 14) +
                            ' ' +
                            (x(b) + W / 2) +
                            ',' +
                            y(b)
                    )}
                ></path>
            ) : (
                ''
            );
        return (
            <div className={'st-tree'} tabIndex={'0'} role={'group'} aria-label={L('treeLabel')}>
                <svg width={HemiGameUI.label(w)} height={HemiGameUI.label(h)} aria-hidden={'true'}>
                    {l.map((f) => (
                        <>
                            {HemiGameUI.content(
                                HemiGameUI.joinViews(
                                    arr(f.prereq).map((id) => wire(by(id), f, '')),
                                    ''
                                ) +
                                    HemiGameUI.joinViews(
                                        arr(f.any).map((id) => wire(by(id), f, 'any')),
                                        ''
                                    )
                            )}
                            {HemiGameUI.content(
                                arr(f.exclusive)
                                    .filter((id) => id > f.id)
                                    .map((id) => {
                                        const a = by(id);
                                        return a ? (
                                            <line
                                                className={'ex'}
                                                x1={HemiGameUI.label(x(a) + W / 2)}
                                                y1={HemiGameUI.label(y(a) + 18)}
                                                x2={HemiGameUI.label(x(f) + W / 2)}
                                                y2={HemiGameUI.label(y(f) + 18)}
                                            ></line>
                                        ) : (
                                            ''
                                        );
                                    })
                            )}
                        </>
                    ))}
                </svg>
                {l.map((f) => (
                    <button
                        type={'button'}
                        className={HemiGameUI.label(
                            'st-node ' +
                                (done.includes(f.id) ? 'done' : '') +
                                ' ' +
                                (open.has('c:focus:' + f.id) ? 'on' : '')
                        )}
                        style={HemiGameUI.style('left:' + x(f) + 'px;top:' + y(f) + 'px;width:' + W + 'px')}
                        data-a={'open'}
                        data-v={HemiGameUI.label('c:focus:' + esc(f.id))}
                        data-node={f.id}
                    >{`${f.icon ? f.icon + ' ' : ''}${f.title || f.id}`}</button>
                ))}
            </div>
        );
    }
    const crisisBody = (x, p) => (
        <>
            {HemiGameUI.content(
                <>
                    {HemiGameUI.content(
                        <>
                            {HemiGameUI.content(
                                <>
                                    {HemiGameUI.content(
                                        <>
                                            {HemiGameUI.content(txt(p + '.title', L('title')))}
                                            {HemiGameUI.content(area(p + '.desc', L('crisisDesc'), { rows: 4 }))}
                                            {HemiGameUI.content(
                                                rules(p + '.trigger', 'cond', L('crisisWhen'), L('crisisWhenHint'))
                                            )}
                                        </>
                                    )}
                                    {HemiGameUI.content(
                                        <>
                                            <b className={'st-lab'}>{L('metersT')}</b>
                                            <p className={'st-hint'}>{L('metersHint')}</p>
                                        </>
                                    )}
                                </>
                            )}
                            {HemiGameUI.content(
                                arr(x.meters).map((m, i) => (
                                    <div className={'st-opt'}>
                                        <div className={'st-grid'}>
                                            {txt(`${p}.meters.${i}.name`, L('meterName'))}
                                            {txt(`${p}.meters.${i}.id`, L('meterId'), { max: 50 })}
                                            {numb(`${p}.meters.${i}.start`, L('meterStart'))}
                                            {numb(`${p}.meters.${i}.perMonth`, L('meterMonth'))}
                                            {numb(`${p}.meters.${i}.min`, L('min'))}
                                            {numb(`${p}.meters.${i}.max`, L('max'))}
                                        </div>
                                        {row(btn('del', L('meterDel'), { v: `${p}.meters.${i}` }))}
                                    </div>
                                ))
                            )}
                            {HemiGameUI.content(row(btn('add', L('meterAdd'), { v: p + '.meters' })))}
                        </>
                    )}
                    {HemiGameUI.content(<b className={'st-lab'}>{L('outcomesT')}</b>)}
                </>
            )}
            {HemiGameUI.content(
                arr(x.outcomes).map((o, i) => (
                    <div className={'st-opt'}>
                        {txt(`${p}.outcomes.${i}.title`, L('title'))}
                        {rules(`${p}.outcomes.${i}.condition`, 'cond', L('when'), '')}
                        {rules(`${p}.outcomes.${i}.effects`, 'eff', L('then'), L('thenHint'))}
                        {area(`${p}.outcomes.${i}.text`, L('endingText'), { rows: 2 })}
                        {row(btn('del', L('outcomeDel'), { v: `${p}.outcomes.${i}` }))}
                    </div>
                ))
            )}
            {HemiGameUI.content(row(btn('add', L('outcomeAdd'), { v: p + '.outcomes' })))}
            {HemiGameUI.content(
                grid(
                    idf(p),
                    fld(
                        L('color'),
                        <input
                            className={'st-c'}
                            type={'color'}
                            data-p={HemiGameUI.label(p + '.color')}
                            defaultValue={x.color || '#e5484d'}
                        />
                    ),
                    img(p + '.image')
                )
            )}
        </>
    );
    function varsView() {
        const n = names(),
            lv = live.state ? live.state.vars : {},
            lf = live.state ? live.state.flags : [],
            uses = (k, name) => {
                let c = 0;
                const walk = (o) => {
                    if (!o || typeof o !== 'object') return;
                    Object.entries(o).forEach(([a, v]) => {
                        if (a === 'state') return;
                        if (
                            k === 'flag'
                                ? FL[a] && v === name
                                : ['var', 'add_var', 'set_var'].includes(a) && isObj(v) && v.name === name
                        )
                            c++;
                        walk(v);
                    });
                };
                walk(S);
                return c;
            };
        return (
            <>
                {HemiGameUI.content(intro('vars'))}
                {HemiGameUI.content(
                    box(
                        L('varsT'),
                        n.vars.length ? (
                            <div className={'st-table'} role={'table'}>
                                <div role={'row'} className={'st-tr st-th'}>
                                    <span role={'columnheader'}>{L('name')}</span>
                                    <span role={'columnheader'}>{L('startValue')}</span>
                                    <span role={'columnheader'}>{L('nowValue')}</span>
                                    <span role={'columnheader'}>{L('uses')}</span>
                                    <span></span>
                                </div>
                                {n.vars.map((k) => {
                                    const own = k in S.variables;
                                    return (
                                        <div role={'row'} className={'st-tr'}>
                                            <input
                                                className={'scn-in'}
                                                aria-label={L('name')}
                                                data-vname={k}
                                                defaultValue={k}
                                            />
                                            {own ? (
                                                <input
                                                    className={'scn-in'}
                                                    type={'number'}
                                                    step={'any'}
                                                    aria-label={L('startValue')}
                                                    data-vval={k}
                                                    defaultValue={S.variables[k]}
                                                />
                                            ) : (
                                                btn('vown', L('declare'), { v: k })
                                            )}
                                            <span data-lv={k}>
                                                {HemiGameUI.content(lv[k] == null ? '—' : esc(lv[k]))}
                                            </span>
                                            <span>{HemiGameUI.content(uses('var', k))}</span>
                                            {own ? ico('vdel', k, '✕', L('del')) : <span></span>}
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className={'st-empty'}>{L('varsNone')}</div>
                        ),
                        L('varsHint'),
                        row(btn('vadd', L('varAdd'), { cls: 'scn-primary' }))
                    )
                )}
                {HemiGameUI.content(
                    box(
                        L('flagsT'),
                        n.flags.length ? (
                            <div className={'st-table'}>
                                {n.flags.map((k) => (
                                    <div className={'st-tr'}>
                                        <input
                                            className={'scn-in'}
                                            aria-label={L('name')}
                                            data-fname={k}
                                            defaultValue={k}
                                        />
                                        <span></span>
                                        <span data-lf={k}>{L(lf.includes(k) ? 'flagOn' : 'flagOff')}</span>
                                        <span>{HemiGameUI.content(uses('flag', k))}</span>
                                        <span></span>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className={'st-empty'}>{L('flagsNone')}</div>
                        ),
                        L('flagsHint')
                    )
                )}
            </>
        );
    }
    const LOCK_KEYS = {
        parties: 152,
        seats: 154,
        elections: 156,
        government: 158,
        opinion: 160,
        economy: 162,
        worldMap: 164,
        economicRegions: 0,
    };
    function rulesView() {
        const k = obj(obj(S.playRules).locks);
        return (
            <>
                {HemiGameUI.content(intro('rules'))}
                {HemiGameUI.content(
                    box(
                        L('rulesT'),
                        <>
                            {HemiGameUI.content(
                                row(
                                    btn('locks', L('lockAll'), { v: 'all' }),
                                    btn('locks', L('lockNone'), { v: 'none' })
                                )
                            )}
                            {HemiGameUI.content(
                                Tools.LOCKS.map((x) => {
                                    const n = LOCK_KEYS[x];
                                    return (
                                        <label className={'st-ck'}>
                                            <input
                                                {...HemiGameUI.fields('input', {
                                                    type: 'checkbox',
                                                    'data-lock': x,
                                                    ...HemiGameUI.props(k[x] === true ? 'checked' : ''),
                                                })}
                                            />
                                            <span>
                                                {n ? i18n('maker.campaignEditor.' + n) : i18n('sim.sidenav.2')}
                                                <small>{i18n('maker.campaignEditor.' + (n ? n + 1 : 166))}</small>
                                            </span>
                                        </label>
                                    );
                                })
                            )}
                        </>
                    )
                )}
                {HemiGameUI.content(
                    row(
                        btn('classic', L('classicWorld'), { v: 'starts' }),
                        btn('classic', L('classicOps'), { v: 'ops' })
                    )
                )}
            </>
        );
    }

    // ---- 스크립트 ----
    const HOOKS = Box.HOOKS,
        API = window.HemiStudioGuide.API;
    function scriptsView() {
        return (
            <>
                {HemiGameUI.content(intro('scripts'))}
                {HemiGameUI.content(
                    cards('scripts', {
                        title: (x) => x.name,
                        sub: (x) =>
                            `${(Box.LANGS[x.lang] || { name: x.lang }).name}${x.off ? ' · ' + L('off') : ''}`,
                        badge: 'script',
                        nodup: 0,
                        empty: L('scriptsNone'),
                        add: L('scriptAdd'),
                        samples: window.HemiStudioTemplates.samples('scripts'),
                        body: (x, p) => {
                            const c = checked[x.id];
                            return (
                                <>
                                    {HemiGameUI.content(
                                        <>
                                            {HemiGameUI.content(
                                                <>
                                                    {HemiGameUI.content(
                                                        <>
                                                            {HemiGameUI.content(
                                                                grid(
                                                                    txt(p + '.name', L('name')),
                                                                    pick(
                                                                        p + '.lang',
                                                                        L('lang'),
                                                                        Object.entries(Box.LANGS).map(([k, v]) => [
                                                                            k,
                                                                            v.name,
                                                                        ]),
                                                                        { redraw: 1 }
                                                                    )
                                                                )
                                                            )}
                                                            {HemiGameUI.content(
                                                                <div className={'st-f st-wide'}>
                                                                    <span>{L('code')}</span>
                                                                    <div className={'st-code'}>
                                                                        <pre
                                                                            className={'st-ln'}
                                                                            aria-hidden={'true'}
                                                                        >
                                                                            {HemiGameUI.content(lines(x.code))}
                                                                        </pre>
                                                                        <textarea
                                                                            {...HemiGameUI.fields('textarea', {
                                                                                class: 'scn-in scn-code',
                                                                                'data-p': p + '.code',
                                                                                'data-code': esc(x.id),
                                                                                rows: Math.min(
                                                                                    30,
                                                                                    Math.max(
                                                                                        12,
                                                                                        String(x.code || '').split(
                                                                                            '\n'
                                                                                        ).length + 1
                                                                                    )
                                                                                ),
                                                                                spellcheck: 'false',
                                                                                autocapitalize: 'off',
                                                                                autocomplete: 'off',
                                                                                wrap: 'off',
                                                                                'aria-label': esc(L('code')),
                                                                            })}
                                                                        >
                                                                            {x.code || ''}
                                                                        </textarea>
                                                                    </div>
                                                                    <small>{L('codeHint')}</small>
                                                                </div>
                                                            )}
                                                        </>
                                                    )}
                                                    {HemiGameUI.content(
                                                        <div className={'st-out'} data-out={x.id}>
                                                            {c ? verdict(c) : ''}
                                                        </div>
                                                    )}
                                                </>
                                            )}
                                            {HemiGameUI.content(
                                                row(
                                                    btn('codeCheck', L('codeCheck'), { v: p, cls: 'scn-primary' }),
                                                    <label className={'scn-btn st-file'}>
                                                        {L('codeFile')}
                                                        <input
                                                            type={'file'}
                                                            accept={'.js,.lua,.py,text/*'}
                                                            data-codefile={p}
                                                        />
                                                    </label>,
                                                    tick(p + '.off', L('offT'), { redraw: 1 })
                                                )
                                            )}
                                        </>
                                    )}
                                    {HemiGameUI.content(<div data-slog={x.id}></div>)}
                                </>
                            );
                        },
                    })
                )}
                {HemiGameUI.content(
                    box(
                        L('apiT'),
                        <>
                            {HemiGameUI.content(
                                more(
                                    'hooks',
                                    L('hooksT'),
                                    <dl className={'st-api'}>
                                        {HOOKS.map((h) => (
                                            <>
                                                <dt>
                                                    <code>{h}</code>
                                                </dt>
                                                <dd>
                                                    {L('h_' + h)}
                                                </dd>
                                            </>
                                        ))}
                                    </dl>
                                )
                            )}
                            {HemiGameUI.content(
                                more(
                                    'api',
                                    L('apiList'),
                                    <dl className={'st-api'}>
                                        {API.map(([sig, k]) => (
                                            <>
                                                <dt>
                                                    <code>game.{sig}</code>
                                                </dt>
                                                <dd>{L('a_' + k)}</dd>
                                            </>
                                        ))}
                                    </dl>
                                )
                            )}
                        </>,
                        L('apiHint')
                    )
                )}
            </>
        );
    }
    const lines = (t) =>
            String(t || '')
                .split('\n')
                .map((_, i) => i + 1)
                .join('\n'),
        verdict = (c) =>
            c.ok ? (
                <p className={'st-good'}>
                    {'✓ '}
                    {L('codeOk', { h: arr(c.hooks).join(', ') || L('codeNoHook') })}
                </p>
            ) : (
                <p className={'st-bad'}>
                    {'✕ '}
                    {c.line
                        ? L('codeBadLine', { n: c.line, why: c.error })
                        : L('codeBad', { why: c.timeout ? L('codeSlow') : c.error })}
                </p>
            );
    async function codeCheck(x) {
        checked[x.id] = await Box.boot('check:' + x.id, x.lang, x.code).catch((e) => ({
            ok: false,
            error: e.message,
        }));
        Box.stop('check:' + x.id);
        const o = main.querySelector(`[data-out="${CSS.escape(x.id)}"]`);
        if (o) HemiGameUI.surface(o, verdict(checked[x.id]));
        say(o ? o.textContent : '');
    }

    // ---- AI에게 맡기기 ----
    function aiView() {
        return (
            <>
                {HemiGameUI.content(intro('ai'))}
                {HemiGameUI.content(
                    box(
                        L('ai1'),
                        <>
                            {HemiGameUI.content(
                                <textarea
                                    className={'scn-in'}
                                    id={'stAsk'}
                                    rows={'4'}
                                    aria-label={L('ai1')}
                                    placeholder={L('aiPh')}
                                >
                                    {aiAsk}
                                </textarea>
                            )}
                            {HemiGameUI.content(
                                row(btn('aiCopy', L('aiCopy'), { cls: 'scn-primary' }), btn('aiShow', L('aiShow')))
                            )}
                        </>,
                        L('ai1Hint')
                    )
                )}
                {HemiGameUI.content(
                    box(
                        L('ai2'),
                        <>
                            {HemiGameUI.content(
                                <>
                                    {HemiGameUI.content(
                                        <textarea
                                            {...HemiGameUI.fields('textarea', {
                                                class: 'scn-in scn-code',
                                                id: 'stPaste',
                                                rows: '8',
                                                spellcheck: 'false',
                                                'aria-label': esc(L('ai2')),
                                                placeholder: '{ &quot;events&quot;: [ … ] }',
                                            })}
                                        ></textarea>
                                    )}
                                    {HemiGameUI.content(row(btn('aiRead', L('aiRead'), { cls: 'scn-primary' })))}
                                </>
                            )}
                            {HemiGameUI.content(
                                pasted ? (
                                    pasted.error ? (
                                        <p className={'st-bad'}>
                                            {'✕ '}
                                            {pasted.error}
                                        </p>
                                    ) : (
                                        <div className={'st-paste'}>
                                            <p>{L('aiFound')}</p>
                                            <ul>
                                                {pasted.say.map((x) => (
                                                    <li>{x}</li>
                                                ))}
                                            </ul>
                                            {pasted.issues.length ? (
                                                <details className={'st-more'}>
                                                    <summary>{L('aiIssues', { n: pasted.issues.length })}</summary>
                                                    <ul>
                                                        {pasted.issues.slice(0, 20).map((x) => (
                                                            <li>{x}</li>
                                                        ))}
                                                    </ul>
                                                </details>
                                            ) : (
                                                ''
                                            )}
                                            {row(
                                                btn('aiPut', L('aiPut'), { cls: 'scn-primary' }),
                                                btn('aiDrop', L('cancel'))
                                            )}
                                        </div>
                                    )
                                ) : (
                                    ''
                                )
                            )}
                        </>,
                        L('ai2Hint')
                    )
                )}
            </>
        );
    }
    const ARR = () =>
        kind === 'campaign'
            ? ['starts', 'focus', 'events', 'decisions', 'crises', 'endings', 'articles', 'scripts']
            : ['goals', 'failures', 'events', 'decisions', 'scripts'];
    function readPaste(text) {
        let t = String(text || '').trim();
        const m = /```(?:json)?\s*([\s\S]*?)```/.exec(t);
        if (m) t = m[1].trim();
        if (!m) {
            const a = t.search(/[[{]/);
            if (a > 0) t = t.slice(a);
            const b = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
            if (b > 0) t = t.slice(0, b + 1);
        }
        let d;
        try {
            d = JSON.parse(t);
        } catch (e) {
            return { error: L('aiBadJson', { why: e.message }) };
        }
        if (Array.isArray(d)) d = { events: d };
        if (!isObj(d)) return { error: L('aiNothing') };
        if (d.format && d.format !== FORMAT[kind]) return { error: L('aiOtherKind') };
        const next = unpack(packed(S)),
            out = [];
        ['title', 'description', 'lore', 'briefing', 'winText', 'loseText', 'deadline'].forEach((k) => {
            if (typeof d[k] === 'string' && d[k] !== next[k] && k in next) {
                next[k] = d[k];
                out.push(L('aiSet', { k: L(k === 'description' ? 'desc' : k) }));
            }
        });
        if (isObj(d.variables)) {
            const n = Object.keys(d.variables).filter((k) => next.variables[k] !== Number(d.variables[k]));
            n.forEach((k) => {
                next.variables[k] = Number(d.variables[k]) || 0;
            });
            if (n.length) out.push(L('aiAdd', { k: L('varsT'), n: n.length, l: n.slice(0, 5).join(', ') }));
        }
        // 같은 id는 바꾸고 새 id는 더한다. 시작 세이브는 남긴다
        ARR().forEach((k) => {
            const l = arr(d[k]).filter(isObj);
            if (!l.length) return;
            let add = [],
                swap = [];
            l.forEach((x) => {
                if (!x.id || !/^[\w.-]+$/.test(x.id)) x.id = uid(k[0]);
                const i = next[k].findIndex((y) => y.id === x.id);
                if (i < 0) {
                    next[k].push(x);
                    add.push(x);
                } else if (JSON.stringify(next[k][i]) !== JSON.stringify(x)) {
                    next[k][i] = k === 'starts' ? { ...next[k][i], ...x, state: next[k][i].state } : x;
                    swap.push(x);
                }
            });
            const nm = (z) =>
                z
                    .map((x) => x.title || x.name || x.text || x.id)
                    .slice(0, 5)
                    .join(', ');
            if (add.length)
                out.push(L('aiAdd', { k: L('sec_' + (k === 'starts' ? 'start' : k)), n: add.length, l: nm(add) }));
            if (swap.length)
                out.push(
                    L('aiSwap', { k: L('sec_' + (k === 'starts' ? 'start' : k)), n: swap.length, l: nm(swap) })
                );
        });
        if (!out.length) return { error: L('aiNothing') };
        const n = normalize(next);
        if (kind === 'campaign' && n.data.focus.length && n.data.focus.every((f) => f.x == null))
            Tools.layout(n.data.focus);
        return {
            data: n.data,
            say: out,
            issues: issues(n.data)
                .filter((x) => x.level === 'error')
                .map((x) => x.text),
        };
    }
    const jsonView = () => (
        <>
            {HemiGameUI.content(intro('json'))}
            {HemiGameUI.content(
                box(
                    '',
                    <>
                        <textarea
                            {...HemiGameUI.fields('textarea', {
                                class: 'scn-in scn-code st-json',
                                id: 'stJson',
                                spellcheck: 'false',
                                wrap: 'off',
                                'aria-label': 'JSON',
                            })}
                        >
                            {jsonErr.all ? jsonErr.all.text : JSON.stringify(JSON.parse(packed(S)), null, 2)}
                        </textarea>
                        {jsonErr.all ? (
                            <p className={'st-bad'}>
                                {'✕ '}
                                {jsonErr.all.why}
                            </p>
                        ) : (
                            ''
                        )}
                        {row(btn('jsonPut', L('jsonPut'), { cls: 'scn-primary' }), btn('jsonCopy', L('jsonCopy')))}
                    </>
                )
            )}
        </>
    );

    // ---- 점검 — 틀린 곳 찾기 · 자동 시험 · 내보내기 ----
    function issues(d = S) {
        let l;
        if (kind === 'campaign') l = Tools.validate(d);
        else {
            const g = arr(d.goals),
                f = arr(d.failures);
            l = Tools.validate({
                format: FORMAT.campaign,
                id: 'x',
                starts: [{ id: 's', kind: 'preset', preset: 'x' }],
                variables: d.variables,
                events: d.events,
                decisions: d.decisions,
                endings: [
                    ...g.map((x, i) => ({ id: 'g' + i, condition: x.condition })),
                    ...f.map((x, i) => ({ id: 'f' + i, condition: x.condition })),
                ],
            }).map((x) => ({
                ...x,
                path: x.path.replace(/^endings\.(\d+)/, (_, i) =>
                    +i < g.length ? 'goals.' + i : 'failures.' + (i - g.length)
                ),
            }));
            if (!g.length) l.push({ path: 'goals', message: L('noGoals'), level: 'warning' });
        }
        const st = kind === 'campaign' ? arr(d.starts) : [d.start];
        st.forEach((s, i) => {
            if (s && s.kind === 'save' && !s.state)
                l.push({
                    path: kind === 'campaign' ? `starts.${i}` : 'start',
                    message: L('saveNone'),
                    level: 'error',
                });
        });
        arr(d.scripts).forEach((s, i) => {
            const c = checked[s.id];
            if (c && !c.ok)
                l.push({ path: 'scripts.' + i, message: L('codeBad', { why: c.error }), level: 'error' });
        });
        const lv = live.state;
        if (
            d === S &&
            kind === 'challenge' &&
            lv &&
            lv.goals &&
            lv.log &&
            lv.log.length < 2 &&
            arr(d.goals).filter((g) => g.required !== false).length &&
            arr(d.goals).every((g) => g.required === false || lv.goals[g.id])
        )
            l.push({ path: 'goals', message: L('wonAtOnce'), level: 'warning' });
        return l.map((x) => ({ ...x, where: whereOf(x.path, d), text: `${whereOf(x.path, d)} — ${x.message}` }));
    }
    const rootSec = (r) =>
        ({
            starts: 'start',
            start: 'start',
            world: 'rules',
            variables: 'vars',
            time: 'start',
            deadline: 'start',
            playRules: 'rules',
            id: 'json',
            format: 'json',
        })[r] || (SEC[kind].some((x) => x[0] === r) ? r : 'json');
    function whereOf(path, d) {
        const [r, i] = String(path).split('.'),
            x = arr(d[r])[+i];
        return L('sec_' + rootSec(r)) + (x ? ` “${x.title || x.name || x.text || x.id}”` : '');
    }
    let checkKey = '';
    const issueKey = () => JSON.stringify(issues().map((x) => x.text));
    function checkView() {
        checkKey = issueKey();
        const l = issues(),
            by = (k) => l.filter((x) => x.level === k),
            list = (k, t) =>
                by(k).length ? (
                    <>
                        <h3 className={HemiGameUI.label('st-h3 st-' + k)}>{L(t, { n: by(k).length })}</h3>
                        <ul className={'st-issues'}>
                            {by(k).map((x) => (
                                <li>
                                    <button type={'button'} data-a={'goto'} data-v={x.path}>
                                        <b>{x.where}</b>
                                        <span>{x.message}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </>
                ) : (
                    ''
                );
        return (
            <>
                {HemiGameUI.content(intro('check'))}
                {HemiGameUI.content(
                    box(
                        L('checkT'),
                        l.length ? (
                            <>
                                {HemiGameUI.content(list('error', 'errors'))}
                                {HemiGameUI.content(list('warning', 'warnings'))}
                                {HemiGameUI.content(list('check', 'maybes'))}
                            </>
                        ) : (
                            <p className={'st-good'}>
                                {'✓ '}
                                {L('checkOk')}
                            </p>
                        )
                    )
                )}
                {HemiGameUI.content(box(L('trialT'), trialHtml(), L('trialHint')))}
                {HemiGameUI.content(
                    box(
                        L('shareT'),
                        <>
                            {HemiGameUI.content(
                                row(
                                    btn('export', L('export', { x: EXT[kind] }), { cls: 'scn-primary' }),
                                    btn('play', L('play'))
                                )
                            )}
                            {HemiGameUI.content(
                                window.HemiDev.usedVer(S) ? (
                                    <p className={'st-hint st-warning'}>
                                        {L('needVer', { ver: window.HemiDev.usedVer(S) })}
                                    </p>
                                ) : (
                                    ''
                                )
                            )}
                        </>,
                        L('shareHint')
                    )
                )}
            </>
        );
    }
    function trialHtml() {
        const ready = live.ready,
            run = trial != null,
            head = (
                <>
                    {HemiGameUI.content(
                        row(
                            btn('trial', L('trialRun', { y: 2 }), {
                                v: '3|24',
                                off: !ready || run,
                                cls: 'scn-primary',
                            }),
                            btn('trial', L('trialRun', { y: 5 }), { v: '3|60', off: !ready || run }),
                            run ? btn('trialStop', L('stop')) : ''
                        )
                    )}
                    {HemiGameUI.content(
                        run ? (
                            <div
                                className={'st-prog'}
                                role={'progressbar'}
                                aria-valuenow={HemiGameUI.label(Math.round(trial * 100))}
                                aria-valuemin={'0'}
                                aria-valuemax={'100'}
                            >
                                <i style={HemiGameUI.style('width:' + trial * 100 + '%')}></i>
                            </div>
                        ) : (
                            ''
                        )
                    )}
                    {HemiGameUI.content(!ready ? <p className={'st-hint'}>{L('trialNeed')}</p> : '')}
                </>
            );
        if (!tried) return head;
        const n = tried.runs.length,
            name = (id) => {
                const e = [...S.events, ...crisisAll('events')].find((x) => x.id === id);
                return e ? e.title || id : id;
            },
            ends = {};
        tried.runs.forEach((r) => {
            const k = r.end || '-';
            (ends[k] = ends[k] || []).push(r.at);
        });
        const never = tried.all.filter((id) => !tried.runs.some((r) => r.events[id]));
        const endName = (k) =>
            k === '-'
                ? L('noEnd')
                : k === 'won'
                  ? L('won')
                  : k === 'lost'
                    ? L('lost')
                    : (arr(S.endings).find((e) => e.id === k) || { title: k }).title;
        return (
            <>
                {HemiGameUI.content(head)}
                {HemiGameUI.content(
                    <div className={'st-res'}>
                        <h3 className={'st-h3'}>{L('trialEnds', { n })}</h3>
                        <ul>
                            {Object.entries(ends).map(([k, v]) => (
                                <li>
                                    <b>{endName(k)}</b> {L('times', { n: v.length })}
                                    {v.filter(Boolean).length ? (
                                        <>
                                            {' '}
                                            <small>{v.filter(Boolean).join(', ')}</small>
                                        </>
                                    ) : (
                                        ''
                                    )}
                                </li>
                            ))}
                        </ul>
                        {tried.all.length ? (
                            <>
                                <h3 className={'st-h3'}>{L('trialEvents')}</h3>
                                <ul>
                                    {tried.all
                                        .filter((id) => !never.includes(id))
                                        .map((id) => {
                                            const v = tried.runs.map((r) => r.events[id]).filter(Boolean);
                                            return (
                                                <li>
                                                    <b>{name(id)}</b> {L('times', { n: v.length })}{' '}
                                                    <small>{v.join(', ')}</small>
                                                </li>
                                            );
                                        })}
                                    {never.map((id) => (
                                        <li className={'st-never'}>
                                            <b>{name(id)}</b> {L('never')}
                                        </li>
                                    ))}
                                </ul>
                            </>
                        ) : (
                            ''
                        )}
                        {tried.errors.length ? (
                            <>
                                <h3 className={'st-h3 st-warning'}>{L('trialErr')}</h3>
                                <ul>
                                    {tried.errors.map((x) => (
                                        <li>{x}</li>
                                    ))}
                                </ul>
                            </>
                        ) : (
                            ''
                        )}
                    </div>
                )}
            </>
        );
    }

    // ---------------------------------------------------------------
    // 틀 — 위 막대 · 왼쪽 차례 · 가운데
    // ---------------------------------------------------------------
    let library = [];
    async function refreshLibrary() {
        try {
            const [a, b] = await Promise.all([Store.titles('campaign'), Store.titles('challenge')]);
            library = [
                ...a.map((x) => ({ ...x, kind: 'campaign' })),
                ...b.map((x) => ({ ...x, kind: 'challenge' })),
            ].sort((x, y) => (y.updatedAt || 0) - (x.updatedAt || 0));
        } catch (e) {
            library = [];
        }
        paintTop(true);
    }
    let topKey = '';
    function paintTop(force) {
        const bad = '',
            key = [
                kind,
                S.id,
                S.title,
                mode,
                past.length > 0,
                future.length > 0,
                saved,
                library.length,
                live.on,
                bad,
            ].join('|');
        if (!force && key === topKey) return;
        topKey = key;
        const f =
            document.activeElement && $('stTop').contains(document.activeElement)
                ? document.activeElement.dataset.a || document.activeElement.id
                : '';
        HemiGameUI.surface(
            $('stTop'),
            <>
                <a className={'scn-back'} href={'maker.html'} data-leave={''}>
                    {L('back')}
                </a>
                <span className={'st-kind'}>{L('kind_' + kind)}</span>
                <span className={'st-ver'}>1.7.9</span>
                <select className={'scn-in st-lib'} id={'stLib'} aria-label={L('library')}>
                    {library.some((x) => x.id === S.id) ? (
                        ''
                    ) : (
                        <option {...HemiGameUI.fields('option', { selected: '', value: kind + '|' + esc(S.id) })}>
                            {S.title || L('untitled')}
                        </option>
                    )}
                    {['campaign', 'challenge'].map((k) => {
                        const l = library.filter((x) => x.kind === k);
                        return l.length ? (
                            <optgroup {...HemiGameUI.fields('optgroup', { label: esc(L('kind_' + k)) })}>
                                {l.map((x) => (
                                    <option
                                        {...HemiGameUI.fields('option', {
                                            value: k + '|' + esc(x.id),
                                            ...HemiGameUI.props(x.id === S.id ? 'selected' : ''),
                                        })}
                                    >
                                        {x.id === S.id ? S.title || L('untitled') : x.title}
                                    </option>
                                ))}
                            </optgroup>
                        ) : (
                            ''
                        );
                    })}
                </select>
                {btn('new', L('newOne'))}
                {btn('import', L('import'))}
                {'\n            '}
                <span className={'scn-grow'}></span>
                <span className={HemiGameUI.label('st-saved ' + saved)}>{L('save_' + saved)}</span>
                {ico('undo', '', '↶', L('undo'), !past.length)}
                {ico('redo', '', '↷', L('redo'), !future.length)}
                <div className={'st-seg'} role={'group'} aria-label={L('modeT')}>
                    {['simple', 'full'].map((k) => (
                        <button
                            type={'button'}
                            data-a={'mode'}
                            data-v={HemiGameUI.label(k)}
                            aria-pressed={HemiGameUI.label(mode === k)}
                            title={L('mode_' + k + 'Hint')}
                        >
                            {L('mode_' + k)}
                        </button>
                    ))}
                </div>
                {btn('liveToggle', L(live.on ? 'liveOff' : 'liveOn'), { cls: live.on ? '' : 'scn-primary' })}
            </>
        );
        if (f) {
            const e = $(f) || $('stTop').querySelector(`[data-a="${f}"]`);
            if (e) e.focus();
        }
    }
    let navKey = '';
    function paintNav() {
        const l = SEC[kind].filter(([k, f]) => !f || full() || k === sec),
            cnt = (k) =>
                [
                    'focus',
                    'events',
                    'decisions',
                    'endings',
                    'crises',
                    'articles',
                    'goals',
                    'failures',
                    'scripts',
                ].includes(k)
                    ? arr(S[k]).length
                    : k === 'vars'
                      ? names().vars.length
                      : null,
            errs = sec === 'check' ? [] : issues().filter((x) => x.level === 'error'),
            item = ([k]) => {
                const n = cnt(k),
                    e =
                        k === 'check'
                            ? errs.length
                            : errs.filter((x) => rootSec(x.path.split('.')[0]) === k).length;
                return (
                    <li>
                        <button
                            {...HemiGameUI.fields('button', {
                                type: 'button',
                                'data-a': 'sec',
                                'data-v': k,
                                ...HemiGameUI.props(k === sec ? 'aria-current="page"' : ''),
                            })}
                        >
                            <span>{L('sec_' + k)}</span>
                            {e ? (
                                <em className={'st-errn'} title={L('errors', { n: e })}>
                                    {HemiGameUI.content(e)}
                                </em>
                            ) : n ? (
                                <em>{HemiGameUI.content(n)}</em>
                            ) : (
                                ''
                            )}
                        </button>
                    </li>
                );
            };
        $('stNav').setAttribute('aria-label', L('navT'));
        const html = (
            <>
                <h2>{L('navStory')}</h2>
                <ul>
                    {HemiGameUI.content(
                        HemiGameUI.joinViews(
                            l.filter((x) => !TOOLS.includes(x[0]) && x[0] !== 'scripts').map(item),
                            ''
                        )
                    )}
                </ul>
                <h2>{L('navTools')}</h2>
                <ul>
                    {HemiGameUI.content(
                        HemiGameUI.joinViews(
                            l.filter((x) => TOOLS.includes(x[0]) || x[0] === 'scripts').map(item),
                            ''
                        )
                    )}
                </ul>
                {full() ? '' : <p>{L('navMore')}</p>}
            </>
        );
        const signature = HemiGameUI.viewKey(html);
        if (signature === navKey) return;
        navKey = signature;
        const f = $('stNav').contains(document.activeElement) ? document.activeElement.dataset.v : null;
        HemiGameUI.surface($('stNav'), html);
        if (f) {
            const e = $('stNav').querySelector(`[data-v="${f}"]`);
            if (e) e.focus();
        }
    }
    // 다시 그려도 스크롤 · 커서 · 고른 글자 자리는 그대로
    const mark = (e) =>
        e &&
        main.contains(e) &&
        ['p', 'rk', 'a', 'radd', 'raw', 'vname', 'vval', 'fname', 'sample', 'lock']
            .filter((k) => k in e.dataset)
            .map((k) => [
                k,
                e.dataset[k],
                k === 'rk' || k === 'raw'
                    ? e.closest('[data-i]').dataset.i + '|' + e.closest('[data-rules]').dataset.rules
                    : e.dataset.v || '',
            ])[0];
    // 누르고 있는 동안에는 다시 그리지 않는다 — 글자를 치다가 단추를 누르면 칸을 떠나며 화면이 바뀌어 그 클릭이 사라진다
    let down = false,
        late = false,
        condKey = '';
    document.addEventListener(
        'pointerdown',
        () => {
            down = true;
        },
        true
    );
    ['pointerup', 'pointercancel'].forEach((k) => document.addEventListener(k, () => setTimeout(settle, 0), true));
    window.addEventListener('blur', () => settle());
    const settle = () => {
            down = false;
            if (late) draw();
        },
        sendConds = () => {
            const c = shown(),
                k = JSON.stringify(c);
            if (k !== condKey) {
                condKey = k;
                live.conds(c);
            }
        };
    function draw(focusTop) {
        if (down && !focusTop) {
            late = true;
            return;
        }
        late = false;
        const top = main.scrollTop,
            m = mark(document.activeElement),
            s =
                m && 'selectionStart' in document.activeElement
                    ? [document.activeElement.selectionStart, document.activeElement.selectionEnd]
                    : null;
        HemiGameUI.surface(
            main,
            <>
                {HemiGameUI.content(
                    <h1 className={'st-h1'} tabIndex={'-1'}>
                        {L('sec_' + sec)}
                    </h1>
                )}
                {HemiGameUI.content(VIEW[sec]())}
            </>
        );
        main.scrollTop = focusTop ? 0 : top;
        paintNav();
        paintTop();
        paintLive();
        sendConds();
        if (focusTop) {
            main.querySelector('.st-h1').focus({ preventScroll: true });
            return;
        }
        if (m) {
            const e = [...main.querySelectorAll(`[data-${m[0]}]`)].find(
                (x) => JSON.stringify(mark(x)) === JSON.stringify(m)
            );
            if (e) {
                e.focus({ preventScroll: true });
                if (s && s[0] != null)
                    try {
                        e.setSelectionRange(...s);
                    } catch (x) {
                        /* 숫자 칸 */
                    }
            }
        }
    }
    function go(k, id) {
        sec = k;
        if (id) open.add(id);
        draw(true);
    }
    function goTo(path) {
        const [r, i] = String(path).split('.'),
            k = rootSec(r),
            x = arr(at(r))[+i];
        if (SEC[kind].find((y) => y[0] === k)[1] && !full()) {
            mode = 'full';
            put('hemiStudioMode', mode);
        }
        if (x) open.add(`c:${r}:${x.id}`);
        sec = k;
        draw(true);
        const c = x && main.querySelector(`[data-card="${r}.${i}"]`);
        if (!c) return;
        c.scrollIntoView({ block: 'start' });
        c.classList.add('st-flash');
        setTimeout(() => c.classList.remove('st-flash'), 1600);
        const deep = [...c.querySelectorAll('[data-rules], [data-p]')]
                .filter((e) => path.startsWith(e.dataset.rules || e.dataset.p))
                .pop(),
            e = deep && (deep.dataset.rules ? deep.querySelector('input, select, textarea') : deep);
        if (e) {
            e.scrollIntoView({ block: 'center' });
            e.focus({ preventScroll: true });
        }
    }

    // ---------------------------------------------------------------
    // 오른쪽 — 실시간 테스트
    // ---------------------------------------------------------------
    HemiGameUI.surface(
        $('stLive'),
        <>
            <div className={'st-lh'}>
                <h2>{L('liveT')}</h2>
                <span className={'st-ls'} id={'stLs'} role={'status'}></span>
                <span className={'scn-grow'}></span>
                {btn('big', L('big'))}
            </div>
            <div className={'st-frame'} id={'stFrame'}>
                <iframe id={'stGame'} title={L('liveGame')} tabIndex={'0'}></iframe>
                <div className={'st-cover'} id={'stCover'}></div>
            </div>
            <div className={'st-time'} role={'group'} aria-label={L('timeT2')}>
                <b id={'stDate'}></b>
                {HemiGameUI.content(
                    HemiGameUI.joinViews(
                        ['day', 'month', 'year'].map((u) =>
                            btn('step', L('step_' + u), { v: u, cls: u === 'month' ? 'scn-primary' : '' })
                        ),
                        ''
                    )
                )}
                {btn('restart', L('restart'))}
            </div>
            <div className={'st-lb'} id={'stLb'}></div>
        </>
    );
    const live = window.HemiStudioLive.create({
        frame: $('stGame'),
        work,
        onState: (s) => {
            paintLive(s);
            if (sec === 'check' && trial == null && issueKey() !== checkKey) draw();
        },
        onStatus: (s) => {
            app.dataset.live = s;
            $('stLs').textContent = L('ls_' + s);
            HemiGameUI.surface(
                $('stCover'),
                s === 'on' ? (
                    ''
                ) : (
                    <div>
                        {s === 'loading' ? <i className={'st-spin'} aria-hidden={'true'}></i> : ''}
                        <p>{L('lc_' + s)}</p>
                        {s === 'loading' ? '' : btn('liveBoot', L('liveOn'), { cls: 'scn-primary' })}
                    </div>
                )
            );
            paintTop();
            if (s === 'on' && sec === 'check') draw();
        },
        onTrial: (p) => {
            trial = p;
            const b = main.querySelector('.st-prog');
            if (b) {
                b.setAttribute('aria-valuenow', Math.round(p * 100));
                b.firstChild.style.width = p * 100 + '%';
            }
        },
    });
    const fit = () => {
        const f = $('stFrame'),
            big = app.classList.contains('st-big'),
            W = big ? Math.max(1180, f.clientWidth) : 1280,
            H = big ? f.clientHeight / (f.clientWidth / W) : 800,
            k = f.clientWidth / W;
        if (!f.clientWidth) return;
        $('stGame').style.cssText = `width:${W}px;height:${H}px;transform:scale(${k})`;
        if (!big) f.style.height = H * k + 'px';
        else f.style.height = '';
    };
    new ResizeObserver(fit).observe($('stFrame'));
    const num1 = (n) => (n == null ? '—' : typeof n === 'number' ? String(Math.round(n * 10) / 10) : String(n));
    const logKeys = new WeakMap();
    let lbKey = '';
    function paintLive(s = live.state) {
        const on = live.on && s && s.ready;
        main.querySelectorAll('[data-dot]').forEach((e) => {
            const [p, i] = e.dataset.dot.split('|'),
                c = on && s.conds && s.conds[p] && s.conds[p][+i],
                k = !c ? 'x' : c.ok == null ? 'q' : c.ok ? 'y' : 'n',
                t = !c
                    ? L('dot_x')
                    : c.ok == null
                      ? L('dot_q')
                      : L(c.ok ? 'dot_y' : 'dot_n') +
                        (c.now == null ? '' : ' · ' + L('nowIs', { v: num1(c.now) }));
            if (e.dataset.k !== k) e.dataset.k = k;
            if (e.getAttribute('aria-label') !== t) {
                e.setAttribute('aria-label', t);
                e.title = t;
            }
            let v = e.nextElementSibling.querySelector('.st-now');
            if (c && c.now != null) {
                if (!v) {
                    v = document.createElement('small');
                    v.className = 'st-now';
                    e.nextElementSibling.appendChild(v);
                }
                const w = L('nowIs', { v: num1(c.now) });
                if (v.textContent !== w) v.textContent = w;
            } else if (v) v.remove();
        });
        const find = (l, id) => arr(l).find((x) => x.id === id);
        main.querySelectorAll('[data-badge]').forEach((e) => {
            const k = e.dataset.badge,
                id = e.dataset.id;
            let t = '',
                c = '';
            if (on) {
                if (k === 'event') {
                    const x = find(s.events, id);
                    if (x)
                        [t, c] = x.n
                            ? [L('happened', { n: x.n }), 'y']
                            : x.ok
                              ? [L('soon'), 'q']
                              : [L('waiting'), ''];
                }
                if (k === 'decision') {
                    const x = find(s.decisions, id);
                    if (x) [t, c] = x.taken ? [L('used'), 'y'] : x.block ? [L('blocked'), ''] : [L('canUse'), 'q'];
                }
                if (k === 'goal' && s.goals) [t, c] = s.goals[id] ? [L('met'), 'y'] : [L('notMet'), ''];
                if (k === 'fail' && s.fails) [t, c] = s.fails[id] ? [L('failMet'), 'n'] : [L('safe'), ''];
                if (k === 'ending') [t, c] = s.ending === id ? [L('reached'), 'y'] : ['', ''];
                if (k === 'focus' && s.focus)
                    [t, c] = s.focus.done.includes(id)
                        ? [L('done'), 'y']
                        : s.focus.cur && s.focus.cur.id === id
                          ? [L('going'), 'q']
                          : ['', ''];
                if (k === 'crisis')
                    [t, c] =
                        s.crises[id] === 'active'
                            ? [L('going'), 'q']
                            : s.crises[id] === 'ended'
                              ? [L('done'), 'y']
                              : ['', ''];
                if (k === 'script') {
                    const x = obj(s.scripts)[id];
                    if (x)
                        [t, c] =
                            x.state === 'ready'
                                ? x.error
                                    ? [L('sc_failed'), 'n']
                                    : [L('sc_ready'), 'y']
                                : x.state === 'loading'
                                  ? [L('sc_loading'), 'q']
                                  : [L(x.state === 'stopped' ? 'sc_stopped' : 'sc_failed'), 'n'];
                }
            }
            if (e.textContent !== t) e.textContent = t;
            e.className = 'st-badge ' + c;
        });
        main.querySelectorAll('[data-lv]').forEach((e) => {
            const v = on ? num1(s.vars[e.dataset.lv]) : '—';
            if (e.textContent !== v) e.textContent = v;
        });
        main.querySelectorAll('[data-lf]').forEach((e) => {
            e.textContent = on ? L(s.flags.includes(e.dataset.lf) ? 'flagOn' : 'flagOff') : '—';
        });
        main.querySelectorAll('[data-slog]').forEach((e) => {
            const x = on && obj(s.scripts)[e.dataset.slog],
                h = x ? (
                    <>
                        {HemiGameUI.content(
                            x.error ? (
                                <p className={'st-bad'}>
                                    {'✕ '}
                                    {x.line ? L('codeBadLine', { n: x.line, why: x.error }) : x.error}
                                </p>
                            ) : (
                                ''
                            )
                        )}
                        {HemiGameUI.content(
                            x.log.length ? <pre className={'st-print'}>{x.log.join('\n')}</pre> : ''
                        )}
                    </>
                ) : (
                    ''
                );
            const key = HemiGameUI.viewKey(h);
            if (logKeys.get(e) !== key) {
                logKeys.set(e, key);
                HemiGameUI.surface(e, h);
            }
        });
        main.querySelectorAll('[data-node]').forEach((e) =>
            e.classList.toggle('done', !!(on && s.focus && s.focus.done.includes(e.dataset.node)))
        );
        $('stLive')
            .querySelectorAll('[data-a="step"], [data-a="restart"]')
            .forEach((b) => {
                b.disabled = !on || trial != null;
            });
        if ($('stDate').textContent !== (on ? s.date : '—')) $('stDate').textContent = on ? s.date : '—';
        const lb = $('stLb');
        if (!on) {
            HemiGameUI.clearView(lb);
            lbKey = '';
            return;
        }
        const title = (l, id) => {
                const x = arr(l).find((y) => y.id === id);
                return x ? x.title || id : id;
            },
            evs = [...S.events, ...crisisAll('events')],
            decs = [...S.decisions, ...crisisAll('decisions')],
            chip = (x) => {
                const n =
                    x.k != null && ['event', 'decision', 'focus', 'ending'].includes(x.t)
                        ? title({ event: evs, decision: decs, focus: S.focus, ending: S.endings }[x.t], x.k)
                        : x.k;
                return (
                    <li className={HemiGameUI.label('t-' + x.t)}>
                        {L('lg_' + x.t, { k: n, a: num1(x.a), b: num1(x.b) })}
                    </li>
                );
            };
        const html = (
            <>
                {HemiGameUI.content(
                    <>
                        {HemiGameUI.content(s.win ? <p className={'st-tip'}>{L('winOpen')}</p> : '')}
                        {HemiGameUI.content(
                            s.result && s.result !== 'playing' ? (
                                <p className={HemiGameUI.label(s.result === 'won' ? 'st-good' : 'st-bad')}>
                                    {L(s.result)}
                                    {HemiGameUI.content(s.reason ? ' — ' + esc(s.reason) : '')}
                                </p>
                            ) : s.ending ? (
                                <p className={'st-good'}>{L('lg_ending', { k: title(S.endings, s.ending) })}</p>
                            ) : (
                                ''
                            )
                        )}
                        {HemiGameUI.content(
                            Object.keys(s.vars).length ? (
                                <section>
                                    <h3>{L('varsT')}</h3>
                                    <div className={'st-lvs'}>
                                        {Object.entries(s.vars).map(([k, v]) => (
                                            <label>
                                                <span>{k}</span>
                                                <input
                                                    className={'scn-in'}
                                                    type={'number'}
                                                    step={'any'}
                                                    data-setvar={k}
                                                    defaultValue={num1(v)}
                                                />
                                            </label>
                                        ))}
                                    </div>
                                </section>
                            ) : (
                                ''
                            )
                        )}
                        {HemiGameUI.content(
                            names().flags.length ? (
                                <section>
                                    <h3>{L('flagsT')}</h3>
                                    <div className={'cpe-chips'}>
                                        {names().flags.map((k) => (
                                            <button
                                                type={'button'}
                                                className={HemiGameUI.label(
                                                    'cpe-chip ' + (s.flags.includes(k) ? 'on' : '')
                                                )}
                                                aria-pressed={HemiGameUI.label(s.flags.includes(k))}
                                                data-a={'setflag'}
                                                data-v={k}
                                            >
                                                {k}
                                            </button>
                                        ))}
                                    </div>
                                </section>
                            ) : (
                                ''
                            )
                        )}
                    </>
                )}
                {HemiGameUI.content(
                    <>
                        <section>
                            <h3>{L('logT')}</h3>
                            {s.log.length ? (
                                <ol className={'st-log'}>
                                    {s.log.map((x) => (
                                        <li>
                                            <time>{x.at}</time>
                                            <div>
                                                {x.what === 'start' ? <span>{L('lg_start')}</span> : ''}
                                                {x.what === 'script' ? (
                                                    <>
                                                        <span>{L('lg_script', { n: x.name, h: x.hook })}</span>
                                                        {x.error ? (
                                                            <p className={'st-bad'}>
                                                                {'✕ '}
                                                                {x.line
                                                                    ? L('codeBadLine', { n: x.line, why: x.error })
                                                                    : x.error}
                                                            </p>
                                                        ) : (
                                                            ''
                                                        )}
                                                        {arr(x.logs).length ? (
                                                            <pre className={'st-print'}>{x.logs.join('\n')}</pre>
                                                        ) : (
                                                            ''
                                                        )}
                                                    </>
                                                ) : (
                                                    ''
                                                )}
                                                <ul>
                                                    {HemiGameUI.content(HemiGameUI.joinViews(x.ch.map(chip), ''))}
                                                </ul>
                                            </div>
                                        </li>
                                    ))}
                                </ol>
                            ) : (
                                <p className={'st-hint'}>{L('logNone')}</p>
                            )}
                        </section>
                        {s.warn.length ? (
                            <section>
                                <h3 className={'st-warning'}>{L('warnT')}</h3>
                                <ul>
                                    {s.warn.map((x) => (
                                        <li>{x}</li>
                                    ))}
                                </ul>
                            </section>
                        ) : (
                            ''
                        )}
                    </>
                )}
            </>
        );
        const signature = HemiGameUI.viewKey(html);
        if (
            signature === lbKey ||
            (lb.contains(document.activeElement) && document.activeElement.matches('input'))
        )
            return;
        lbKey = signature;
        const y = lb.scrollTop,
            f = lb.contains(document.activeElement) ? document.activeElement.dataset.v : null;
        HemiGameUI.surface(lb, html);
        lb.scrollTop = y;
        if (f) {
            const e = lb.querySelector(`[data-v="${CSS.escape(f)}"]`);
            if (e) e.focus({ preventScroll: true });
        }
    }

    // ---------------------------------------------------------------
    // 할 일
    // ---------------------------------------------------------------
    const splitP = (p) => {
            const k = p.split('.'),
                i = +k.pop();
            return [at(k.join('.')), i, k.join('.')];
        },
        tell = (m) => HemiUI.alert(m),
        sure = (m, o) => HemiUI.confirm(m, o);
    const MAKE = {
        events: () => ({
            id: uid('ev'),
            title: L('nEvent'),
            desc: '',
            trigger: null,
            presentation: 'narrative',
            options: [{ text: L('nOption'), effects: [] }],
        }),
        options: () => ({ text: L('nOption'), effects: [] }),
        decisions: () => ({ id: uid('dc'), title: L('nDecision'), desc: '', cooldown_days: 90, effects: [] }),
        goals: () => ({ id: uid('g'), text: '', condition: null }),
        failures: () => ({ id: uid('f'), text: '', condition: null }),
        endings: () => ({ id: uid('e'), title: L('nEnding'), text: '', condition: null }),
        starts: () => ({
            id: uid('s'),
            name: L('startN', { n: S.starts.length + 1 }),
            desc: '',
            kind: 'preset',
            preset: starts().preset || 'builtin:tutorial',
        }),
        articles: () => ({ id: uid('a'), title: L('nArticle'), body: '', when: 'start' }),
        scripts: () => ({
            id: uid('js'),
            name: L('nScript'),
            lang: 'js',
            code: window.HemiStudioTemplates.hello('js'),
        }),
        crises: () => ({
            id: uid('c'),
            title: L('nCrisis'),
            color: '#e5484d',
            desc: '',
            date: '',
            trigger: null,
            intro: '',
            meters: [
                { id: L('meterDef'), name: L('meterDef'), start: 30, min: 0, max: 100, perMonth: 5, color: '' },
            ],
            missions: [],
            outcomes: [
                {
                    id: 'win',
                    title: L('outWin'),
                    text: '',
                    condition: { var: { name: L('meterDef'), lte: 0 } },
                    effects: [],
                },
                {
                    id: 'lose',
                    title: L('outLose'),
                    text: '',
                    condition: { var: { name: L('meterDef'), gte: 100 } },
                    effects: [],
                },
            ],
            events: [],
            decisions: [],
        }),
        meters: () => ({ id: uid('m'), name: L('meterDef'), start: 0, min: 0, max: 100, perMonth: 0, color: '' }),
        outcomes: () => ({ id: uid('o'), title: L('nEnding'), text: '', condition: null, effects: [] }),
        focus() {
            const l = S.focus,
                last = l[l.length - 1],
                used = new Set(l.map((f) => `${f.x},${f.y}`));
            let x = last ? Number(last.x) || 0 : 1,
                y = last ? (Number(last.y) || 0) + 1 : 0;
            while (used.has(`${x},${y}`)) x += 2;
            return {
                id: uid('f'),
                title: L('nFocus'),
                icon: '',
                days: 35,
                x,
                y,
                desc: '',
                prereq: last ? [last.id] : [],
                any: [],
                exclusive: [],
                effects: [],
            };
        },
    };
    // 목표 · 실패는 지금 메이커의 칸(kind · p)도 함께 맞춰 둔다
    function syncGoal(path) {
        const m = /^(goals|failures)\.(\d+)\.condition/.exec(path);
        if (!m) return;
        const g = S[m[1]][+m[2]],
            k = PH.toKind(g.condition || {});
        g.kind = k.kind;
        g.p = k.p;
    }
    const setRule = (path, items, join) => {
        const k = main.querySelector(`[data-rules="${CSS.escape(path)}"]`).dataset.kind,
            v = PH.pack(items, join, k);
        put2(path, v == null ? null : v);
        syncGoal(path);
    };
    const ACT = {
        sec: (v) => go(v),
        mode(v) {
            mode = v;
            put('hemiStudioMode', v);
            if (v === 'simple' && SEC[kind].find((x) => x[0] === sec)[1]) sec = 'about';
            draw();
            say(L('mode_' + v));
        },
        open(v) {
            if (open.has(v)) open.delete(v);
            else open.add(v);
            draw();
            const c = open.has(v) && main.querySelector(`.st-cb[data-v="${CSS.escape(v)}"]`);
            if (c && main.querySelector('.st-tree')) c.scrollIntoView({ block: 'nearest' });
        },
        undo: () => travel(true),
        redo: () => travel(false),
        add(v) {
            let l = at(v);
            if (!Array.isArray(l)) {
                put2(v, []);
                l = at(v);
            }
            const x = MAKE[v.split('.').pop()]();
            l.push(x);
            touch();
            if (!v.includes('.')) open.add(`c:${v}:${x.id}`);
            draw();
            const c = main.querySelector(`[data-card="${v}.${l.length - 1}"]`);
            if (c) {
                c.scrollIntoView({ block: 'start' });
                const t = ['[data-p$=".title"]', '[data-p$=".name"]', '[data-radd]']
                    .map((q) => c.querySelector(q))
                    .find(Boolean);
                if (t) {
                    t.focus({ preventScroll: true });
                    if (t.select) t.select();
                }
            }
        },
        async del(v) {
            const [l, i] = splitP(v),
                x = l[i],
                big = /^(events|focus|crises|scripts)\.\d+$/.test(v);
            if (
                big &&
                !(await sure(L('delAsk', { t: x.title || x.name || x.id }), {
                    tone: 'danger',
                    okText: L('del'),
                    focusCancel: true,
                }))
            )
                return;
            l.splice(i, 1);
            if (v.startsWith('focus.'))
                S.focus.forEach((f) =>
                    ['prereq', 'any', 'exclusive'].forEach((k) => {
                        f[k] = arr(f[k]).filter((id) => id !== x.id);
                    })
                );
            touch();
            draw();
            say(L('deleted'));
        },
        dup(v) {
            const [l, i, p] = splitP(v),
                x = clone(l[i]);
            x.id = uid(p[0]);
            if (x.title) x.title += ' ' + L('copy');
            if (x.name) x.name += ' ' + L('copy');
            if (p === 'focus') {
                x.exclusive = [];
                while (l.some((f) => f.x === x.x && f.y === x.y)) x.x = (Number(x.x) || 0) + 1;
            }
            l.splice(i + 1, 0, x);
            touch();
            open.add(`c:${p}:${x.id}`);
            draw();
        },
        up(v) {
            const [l, i] = splitP(v);
            if (i > 0) {
                [l[i - 1], l[i]] = [l[i], l[i - 1]];
                touch();
                draw();
            }
        },
        down(v) {
            const [l, i] = splitP(v);
            if (i < l.length - 1) {
                [l[i + 1], l[i]] = [l[i], l[i + 1]];
                touch();
                draw();
            }
        },
        rdel(v) {
            const [p, i] = v.split('|'),
                k = main.querySelector(`[data-rules="${CSS.escape(p)}"]`).dataset.kind,
                r = PH.rows(at(p), k);
            r.items.splice(+i, 1);
            delete jsonErr[p + '.' + i];
            setRule(p, r.items, r.join);
            touch();
            draw();
        },
        unset(v) {
            put2(v, undefined);
            touch();
            draw();
        },
        link(v) {
            const [p, k, id] = v.split('|'),
                f = at(p),
                was = JSON.stringify(S.focus);
            f[k] = arr(f[k]).includes(id) ? f[k].filter((x) => x !== id) : [...arr(f[k]), id];
            if (k === 'exclusive') {
                const o = S.focus.find((x) => x.id === id);
                o.exclusive = arr(o.exclusive).filter((x) => x !== f.id);
                if (f.exclusive.includes(id)) o.exclusive.push(f.id);
            }
            const bad = Tools.validate(S).find((x) => x.level === 'error' && x.path.startsWith('focus'));
            if (bad) {
                S.focus = JSON.parse(was);
                tell(bad.message);
            } else touch();
            draw();
        },
        async tpl(v) {
            if (packed(S) !== packed({ ...S, ...blankLike() }) && !(await sure(L('tplAsk')))) return;
            const d = window.HemiStudioTemplates.make(kind, v, {
                start: starts(),
                date: startYear() || '2000-01-01',
                share: live.state && live.state.ruling,
            });
            d.id = S.id;
            if (S.author) d.author = S.author;
            const n = normalize(d);
            S = n.data;
            stamp++;
            open = new Set();
            touch();
            summary();
            go(kind === 'campaign' ? 'events' : 'goals');
        },
        preset(v) {
            const [p, id] = [v.slice(0, v.indexOf('|')), v.slice(v.indexOf('|') + 1)],
                s = at(p);
            s.kind = 'preset';
            s.preset = id;
            delete s.state;
            touch();
            summary();
            draw();
        },
        startKind(v) {
            const [p, k] = v.split('|');
            at(p).kind = k;
            if (k === 'preset' && !at(p).preset) at(p).preset = 'builtin:tutorial';
            touch();
            draw();
            if (k === 'save' && !at(p).state) ACT.pickSave(p);
        },
        pickSave(p) {
            $('stSave').dataset.p = p;
            $('stSave').click();
        },
        vadd() {
            let n = 1;
            while (L('varDef', { n }) in S.variables) n++;
            S.variables[L('varDef', { n })] = 0;
            touch();
            draw();
            const e = main.querySelector(`[data-vname="${CSS.escape(L('varDef', { n }))}"]`);
            if (e) {
                e.focus();
                e.select();
            }
        },
        vown(k) {
            S.variables[k] = 0;
            touch();
            draw();
        },
        vdel(k) {
            delete S.variables[k];
            touch();
            draw();
        },
        locks(v) {
            const r = obj(S.playRules);
            if (v === 'all') S.playRules = { ...r, locks: Object.fromEntries(Tools.LOCKS.map((k) => [k, true])) };
            else {
                delete r.locks;
                if (!Object.keys(r).length) delete S.playRules;
            }
            touch();
            draw();
        },
        codeCheck: (v) => codeCheck(at(v)),
        goto: goTo,
        async aiCopy() {
            const t = window.HemiStudioGuide.text(kind, JSON.parse(packed(S)), aiAsk, ctx());
            try {
                await navigator.clipboard.writeText(t);
                say(L('copied'));
                toast(L('copied'));
            } catch (e) {
                ACT.aiShow();
            }
        },
        aiShow() {
            const t = window.HemiStudioGuide.text(kind, JSON.parse(packed(S)), aiAsk, ctx()),
                d = document.createElement('dialog');
            d.className = 'st-dlg';
            d.setAttribute('aria-label', L('aiShow'));
            HemiGameUI.surface(
                d,
                <>
                    <textarea
                        {...HemiGameUI.fields('textarea', {
                            class: 'scn-in scn-code',
                            readonly: '',
                            rows: '24',
                            'aria-label': esc(L('aiShow')),
                        })}
                    >
                        {t}
                    </textarea>
                    <div className={'scn-row'}>
                        <span className={'scn-grow'}></span>
                        <button type={'button'} className={'scn-btn scn-primary'}>
                            {L('close')}
                        </button>
                    </div>
                </>
            );
            document.body.appendChild(d);
            d.querySelector('button').onclick = () => d.close();
            d.onclose = () => d.remove();
            d.showModal();
            d.querySelector('textarea').select();
        },
        aiRead() {
            pasted = readPaste($('stPaste').value);
            draw();
            say(pasted.error || L('aiFound'));
        },
        aiPut() {
            S = pasted.data;
            pasted = null;
            touch();
            draw();
            toast(L('aiDone'));
        },
        aiDrop() {
            pasted = null;
            draw();
        },
        jsonPut() {
            const t = $('stJson').value;
            let d;
            try {
                d = JSON.parse(t, (k, v) => (k === 'state' && states.has(v) ? states.get(v) : v));
            } catch (e) {
                jsonErr.all = { text: t, why: e.message };
                draw();
                return;
            }
            const n = normalize(d);
            if (!n || n.kind !== kind) {
                jsonErr.all = { text: t, why: L('jsonShape') };
                draw();
                return;
            }
            delete jsonErr.all;
            n.data.id = S.id;
            S = n.data;
            stamp++;
            touch();
            draw();
            toast(L('jsonDone'));
        },
        async jsonCopy() {
            try {
                await navigator.clipboard.writeText($('stJson').value);
                toast(L('copied'));
            } catch (e) {
                $('stJson').select();
            }
        },
        async export() {
            await saveNow();
            const d = kind === 'challenge' ? compiled(S) : clone(S),
                b = await HemiFile.encode(d),
                a = document.createElement('a');
            a.href = URL.createObjectURL(b);
            a.download = `${(S.title || kind).replace(/[\\/:*?"<>|]/g, '_')}.${EXT[kind]}`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 3000);
        },
        import: () => $('stFile').click(),
        async classic(v) {
            await saveNow();
            if (v) sessionStorage.setItem('hemiCampaignTab', v);
            location.href = Store.url(kind, S.id);
        },
        async new() {
            const k = await choose();
            if (!k) return;
            await saveNow();
            load(blank(k));
            touchNew();
        },
        play,
        big() {
            app.classList.toggle('st-big');
            const b = $('stLive').querySelector('[data-a="big"]');
            b.textContent = L(app.classList.contains('st-big') ? 'small' : 'big');
            fit();
        },
        liveToggle() {
            put('hemiStudioLive', live.on ? '0' : '1');
            app.classList.toggle('st-nolive', live.on);
            if (live.on) live.stop();
            else live.boot();
            paintLive();
        },
        liveBoot() {
            put('hemiStudioLive', '1');
            app.classList.remove('st-nolive');
            live.boot();
        },
        async step(u) {
            const r = await live.send('step', { unit: u });
            if (r && r.why === 'window') toast(L('winOpen'));
        },
        restart: () => live.send('restart', { quiet: true }),
        setflag(k) {
            live.send('flag', { name: k, on: !(live.state.flags || []).includes(k) });
        },
        fire(id) {
            need(() => live.send('fire', id));
        },
        take(id) {
            need(async () => {
                const w = await live.send('take', id);
                if (typeof w === 'string' && w) toast(w);
            });
        },
        focusNow(id) {
            need(() => live.send('focus', id));
        },
        peek(p) {
            need(() => live.send('event', at(p)));
        },
        async trial(v) {
            const [runs, months] = v.split('|').map(Number);
            trial = 0;
            tried = null;
            draw();
            const r = await live.send('trial', { runs, months });
            trial = null;
            tried = r && !r.error ? r : null;
            draw();
            if (r && r.error) tell(r.error);
            else say(L('trialDone'));
        },
        trialStop: () => live.send('stop'),
    };
    const blankLike = () => ({
            events: [],
            decisions: [],
            ...(kind === 'campaign'
                ? { focus: [], crises: [], endings: [], articles: [] }
                : { goals: [], failures: [] }),
        }),
        need = (f) => {
            if (live.ready) f();
            else {
                toast(L('needLive'));
                if (!live.on) ACT.liveBoot();
            }
        };
    function toast(t) {
        let e = $('stToast');
        if (!e) {
            e = document.createElement('div');
            e.id = 'stToast';
            e.className = 'st-toast';
            document.body.appendChild(e);
        }
        e.textContent = t;
        e.classList.add('on');
        clearTimeout(toast.t);
        toast.t = setTimeout(() => e.classList.remove('on'), 2600);
        say(t);
    }
    // 새로 만들기 — 시나리오 · 챌린지 중 고르기
    const choose = () =>
        new Promise((res) => {
            const d = document.createElement('dialog');
            d.className = 'st-dlg st-new';
            d.setAttribute('aria-label', L('newOne'));
            HemiGameUI.surface(
                d,
                <>
                    <h2>{L('newOne')}</h2>
                    {['campaign', 'challenge'].map((k) => (
                        <button type={'button'} className={'st-tpl'} data-k={HemiGameUI.label(k)}>
                            <b>{L('kind_' + k)}</b>
                            <small>{L('kindNote_' + k)}</small>
                        </button>
                    ))}
                    <div className={'scn-row'}>
                        <span className={'scn-grow'}></span>
                        <button type={'button'} className={'scn-btn'} data-k={''}>
                            {L('cancel')}
                        </button>
                    </div>
                </>
            );
            document.body.appendChild(d);
            let k = '';
            d.querySelectorAll('[data-k]').forEach((b) => {
                b.onclick = () => {
                    k = b.dataset.k;
                    d.close();
                };
            });
            d.onclose = () => {
                d.remove();
                res(k);
            };
            d.showModal();
        });
    const touchNew = () => {
        sec = 'about';
        saved = 'dirty';
        draw(true);
        saveNow().then(refreshLibrary);
        if (live.on) live.boot();
    };
    // 실제 게임으로 — 미리보기 화면에서 새 세이브로 시작한다
    async function play() {
        await saveNow();
        const bad = issues().filter((x) => x.level === 'error');
        if (bad.length) {
            tell(
                L('playBad') +
                    '\n\n' +
                    bad
                        .slice(0, 5)
                        .map((x) => '• ' + x.text)
                        .join('\n')
            );
            return;
        }
        const w = work(),
            st = w.start,
            name = S.title || L('untitled'),
            boot = kind === 'campaign' ? 'Campaign' : 'Challenge',
            text = JSON.stringify(
                kind === 'campaign'
                    ? { ...w.data, _startId: st.id }
                    : { ...w.data, start: { kind: st.kind, preset: st.preset, name: st.name } }
            );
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
        try {
            sessionStorage.setItem('hemiBoot' + boot, text);
        } catch (e) {
            await HemiFile.stash('boot' + boot, { text });
            sessionStorage.setItem(`hemiBoot${boot}Pending`, '1');
        }
        if (st.kind === 'save') {
            await HemiFile.stash('bootImport', { name, text: JSON.stringify(st.state) });
            sessionStorage.setItem('hemiBootImportPending', '1');
        } else {
            sessionStorage.setItem('hemiBootPresetId', st.preset || 'builtin:tutorial');
            sessionStorage.setItem('hemiBootNewSaveName', name);
        }
        location.href = 'main.html';
    }

    // ---------------------------------------------------------------
    // 입력 받기 — 화면을 다시 그려도 되게 위에서 한 번에 듣는다
    // ---------------------------------------------------------------
    document.addEventListener('click', (e) => {
        const b = e.target.closest('[data-a]');
        if (!b || b.disabled || !app.contains(b)) return;
        const f = ACT[b.dataset.a];
        down = false;
        if (f) f(b.dataset.v || '');
    });
    const plain = (e) => {
        const v = e.type === 'checkbox' ? e.checked : e.value;
        if (e.dataset.t === 'num') return v === '' ? undefined : Number(v);
        if (e.dataset.t === 'not') return v ? false : undefined;
        if (e.dataset.t === 'bool') return v ? true : undefined;
        return v;
    };
    main.addEventListener('input', (e) => {
        const t = e.target;
        if (t.id === 'stAsk') {
            aiAsk = t.value;
            return;
        }
        if (t.dataset.p != null && t.type !== 'checkbox' && t.tagName !== 'SELECT') {
            if (/\.id$/.test(t.dataset.p)) return;
            if (t.dataset.t === 'num' && t.value !== '' && !Number.isFinite(t.valueAsNumber)) return;
            put2(t.dataset.p, plain(t));
            touch(t.dataset.p);
            if (t.dataset.code) {
                const ln = t.parentElement.querySelector('.st-ln'),
                    n = lines(t.value);
                if (ln.textContent !== n) ln.textContent = n;
                ln.scrollTop = t.scrollTop;
            }
            const c = t.closest('[data-card]'),
                name =
                    c &&
                    /\.(title|name|text)$/.test(t.dataset.p) &&
                    t.dataset.p.split('.').length === 3 &&
                    c.querySelector('.st-ct b');
            if (name) name.textContent = t.value || L('untitled');
            if (t.dataset.p === 'title') document.title = 'Hemicycle — ' + t.value;
            return;
        }
        if (t.dataset.rk != null && t.tagName !== 'SELECT') setField(t);
        if (t.dataset.raw != null) setRaw(t, false);
    });
    main.addEventListener('change', async (e) => {
        const t = e.target;
        if (t.dataset.img) {
            shrink(t.files && t.files[0], t.dataset.img);
            return;
        }
        if (t.dataset.codefile) {
            const f = t.files && t.files[0],
                s = at(t.dataset.codefile),
                k = f && Object.keys(Box.LANGS).find((x) => f.name.toLowerCase().endsWith('.' + Box.LANGS[x].ext));
            t.value = '';
            if (!f) return;
            s.code = (await f.text()).replace(/\r\n?/g, '\n').slice(0, 200000);
            if (k) s.lang = k;
            delete checked[s.id];
            touch();
            draw();
            codeCheck(s);
            return;
        }
        if (t.dataset.lock) {
            const r = isObj(S.playRules) ? S.playRules : (S.playRules = {});
            r.locks = obj(r.locks);
            if (t.checked) r.locks[t.dataset.lock] = true;
            else delete r.locks[t.dataset.lock];
            touch();
            return;
        }
        if (t.dataset.radd != null) {
            const p = t.dataset.radd,
                id = t.value,
                k = t.closest('[data-rules]').dataset.kind;
            if (!id) return;
            const r = PH.rows(at(p), k),
                c = ctx(),
                first = {
                    date: plus(startYear(), 1) || '2000-01-01',
                    var: c.vars[0],
                    flag: c.flags[0],
                    event: (
                        c.events.find(
                            (x) => !p.startsWith('events.') || x.id !== at(p.split('.').slice(0, 2).join('.')).id
                        ) || {}
                    ).id,
                    decision: (c.decisions[0] || {}).id,
                    focus: (c.focuss[0] || {}).id,
                };
            r.items.push(id === '~raw' ? {} : PH.fresh(id, k, first));
            setRule(p, r.items, r.join);
            touch();
            draw();
            const li = main.querySelector(`[data-rules="${CSS.escape(p)}"] li:last-child`),
                f = li && li.querySelector('input, select, textarea');
            if (f) f.focus({ preventScroll: true });
            return;
        }
        if (t.dataset.sample != null) {
            if (!t.value) return;
            const l = S[t.dataset.sample],
                x = window.HemiStudioTemplates.sample(t.dataset.sample, t.value, { uid, vars: S.variables, kind });
            l.push(x);
            open.add(`c:${t.dataset.sample}:${x.id}`);
            touch();
            draw();
            const c = main.querySelector(`[data-card="${t.dataset.sample}.${l.length - 1}"]`);
            if (c) c.scrollIntoView({ block: 'start' });
            return;
        }
        if (t.dataset.join != null) {
            const p = t.closest('[data-rules]').dataset.rules,
                r = PH.rows(at(p), 'cond');
            setRule(p, r.items, t.value);
            touch();
            draw();
            return;
        }
        if (t.dataset.rk != null) {
            if (t.tagName === 'SELECT') await setField(t);
            return;
        }
        if (t.dataset.raw != null) {
            setRaw(t, true);
            return;
        }
        if (t.dataset.vname != null || t.dataset.fname != null) {
            const w = t.dataset.vname != null ? 'var' : 'flag',
                a = t.dataset.vname ?? t.dataset.fname,
                b = t.value.trim(),
                n = names();
            if (!b || (b !== a && (w === 'var' ? n.vars : n.flags).includes(b))) {
                t.value = a;
                if (b) toast(L('nameTaken'));
                return;
            }
            if (b !== a) {
                rename(w, a, b);
                touch();
                draw();
            }
            return;
        }
        if (t.dataset.vval != null) {
            S.variables[t.dataset.vval] = Number(t.value) || 0;
            touch();
            return;
        }
        if (t.dataset.p == null) return;
        if (/\.id$/.test(t.dataset.p)) {
            const [l, i] = splitP(t.dataset.p.replace(/\.id$/, '')),
                v = t.value.trim().replace(/[^\w.가-힣-]/g, '_'),
                root = t.dataset.p.split('.')[0],
                meter = /\.meters\./.test(t.dataset.p);
            if (!v || (!meter && !/^[\w.-]+$/.test(v)) || l.some((x, j) => j !== i && x.id === v)) {
                t.value = l[i].id;
                toast(L('idBad'));
                return;
            }
            const old = l[i].id;
            if (root === 'focus') Tools.renameFocus(S, old, v);
            else {
                l[i].id = v;
                if (meter) rename('var', old, v);
                else refs(old, v, root);
            }
            open.delete(`c:${root}:${old}`);
            open.add(`c:${root}:${v}`);
            touch();
            draw();
            return;
        }
        if (t.type === 'checkbox' || t.tagName === 'SELECT') {
            const v = plain(t);
            if (t.dataset.p.endsWith('.lang')) {
                const s = at(t.dataset.p.replace(/\.lang$/, '')),
                    T = window.HemiStudioTemplates;
                const c = T.convert(s.code, v);
                if (c) s.code = c;
                delete checked[s.id];
            }
            put2(t.dataset.p, v === '' && /\.(check|event)$/.test(t.dataset.p) ? undefined : v);
            touch();
            if (t.dataset.redraw != null) draw();
            return;
        }
        if (t.type === 'date') {
            put2(t.dataset.p, t.value);
            touch();
        }
        paintNav();
    });
    // 사건 · 결정의 ID를 바꾸면 부르는 곳도 함께
    function refs(a, b, root) {
        const K =
            root === 'events'
                ? ['event_fired', 'fire_event', 'event', 'intro']
                : root === 'decisions'
                  ? ['decision_taken']
                  : [];
        if (!K.length) return;
        const walk = (o) => {
            if (!o || typeof o !== 'object') return;
            Object.entries(o).forEach(([k, v]) => {
                if (k === 'state') return;
                if (K.includes(k) && v === a) o[k] = b;
                else if (k === 'fire_event' && isObj(v) && v.id === a) v.id = b;
                walk(v);
            });
        };
        walk(S);
    }
    async function setField(t) {
        const boxE = t.closest('[data-rules]'),
            p = boxE.dataset.rules,
            k = boxE.dataset.kind,
            i = +t.closest('[data-i]').dataset.i,
            r = PH.rows(at(p), k),
            hit = PH.read(r.items[i], k),
            key = t.dataset.rk;
        if (!hit) return;
        let v = t.value,
            again = t.tagName === 'SELECT' && ('empty' in t.dataset || v === NEW || v === OTHER);
        if (v === NEW || v === OTHER) {
            const w = PH.fieldOf(hit.def, key).t,
                n = await HemiUI.prompt(L(v === NEW ? 'ask_' + w : 'ask_party'), '');
            if (!n || !n.trim()) {
                draw();
                return;
            }
            v = n.trim().slice(0, 60);
            if (w === 'var' && !(v in S.variables)) S.variables[v] = 0;
        }
        if (t.type === 'number') {
            if (v === '' || !Number.isFinite(+v)) return;
            v = +v;
        }
        hit.v[key] = v;
        r.items[i] = PH.write(hit.def, hit.v);
        setRule(p, r.items, r.join);
        touch(p + i + key);
        sendConds();
        if (again) draw();
        else if (t.tagName === 'SELECT') paintNav();
    }
    function setRaw(t, end) {
        const b = t.closest('[data-rules]'),
            p = b.dataset.rules,
            k = b.dataset.kind,
            i = +t.closest('[data-i]').dataset.i,
            key = p + '.' + i;
        let v;
        try {
            v = JSON.parse(t.value);
            if (!isObj(v)) throw new Error(L('rawShape'));
        } catch (e) {
            jsonErr[key] = { text: t.value, why: e.message };
            if (end) draw();
            return;
        }
        delete jsonErr[key];
        const r = PH.rows(at(p), k);
        r.items[i] = v;
        setRule(p, r.items, r.join);
        touch(key);
        if (end) draw();
    }
    function shrink(f, p) {
        if (!f) return;
        const r = new FileReader();
        r.onload = () => {
            const m = new Image();
            m.onload = () => {
                const s = Math.min(1, 1024 / Math.max(m.width, m.height)),
                    c = document.createElement('canvas');
                c.width = Math.round(m.width * s);
                c.height = Math.round(m.height * s);
                c.getContext('2d').drawImage(m, 0, 0, c.width, c.height);
                put2(p, c.toDataURL('image/webp', 0.85));
                touch();
                draw();
            };
            m.src = r.result;
        };
        r.readAsDataURL(f);
    }
    main.addEventListener(
        'toggle',
        (e) => {
            const k = e.target.dataset && e.target.dataset.more;
            if (k) {
                if (e.target.open) open.add('m:' + k);
                else open.delete('m:' + k);
            }
        },
        true
    );
    main.addEventListener(
        'scroll',
        (e) => {
            if (e.target.dataset && e.target.dataset.code)
                e.target.parentElement.querySelector('.st-ln').scrollTop = e.target.scrollTop;
        },
        true
    );
    $('stLive').addEventListener('change', (e) => {
        const k = e.target.dataset.setvar;
        if (k != null && e.target.value !== '') {
            live.send('setvar', { name: k, value: +e.target.value });
            lbKey = '';
        }
    });
    $('stTop').addEventListener('change', async (e) => {
        if (e.target.id !== 'stLib') return;
        const [k, id] = [
            e.target.value.slice(0, e.target.value.indexOf('|')),
            e.target.value.slice(e.target.value.indexOf('|') + 1),
        ];
        if (id === S.id) return;
        await saveNow();
        const it = await Store.get(k, id).catch(() => null);
        if (it && load(it.data)) {
            draw(true);
            saveNow();
            if (live.on) live.boot();
        } else {
            tell(L('openBad'));
            refreshLibrary();
        }
    });
    $('stTop').addEventListener('click', async (e) => {
        const a = e.target.closest('[data-leave]');
        if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        await saveNow();
        location.href = a.getAttribute('href');
    });
    $('stFile').onchange = async (e) => {
        const f = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!f) return;
        await saveNow();
        let d = null;
        try {
            d = JSON.parse(await HemiFile.readText(f));
        } catch (x) {
            d = null;
        }
        if (d && d.__hemiFiles) {
            tell(i18n('maker.makerStore.folderFile'));
            return;
        }
        const n = normalize(d);
        if (!n) {
            tell(L('openBad'));
            return;
        }
        if (library.some((x) => x.id === n.data.id)) n.data.id = uid(n.kind === 'campaign' ? 'cmp' : 'scn');
        load(n.data);
        touchNew();
    };
    $('stSave').onchange = async (e) => {
        const f = e.target.files && e.target.files[0],
            p = e.target.dataset.p || startPath();
        e.target.value = '';
        if (!f) return;
        try {
            const o = JSON.parse(await HemiFile.readText(f));
            if (!o || !Array.isArray(obj(o.parliament || o.data).parties)) throw new Error('save');
            const s = at(p);
            s.kind = 'save';
            s.name = f.name.replace(/\.(hemi|json)$/i, '');
            s.state = o;
            stamp++;
            touch();
            summary();
            draw();
        } catch (x) {
            tell(L('saveBad'));
        }
    };
    document.addEventListener('keydown', (e) => {
        const t = e.target,
            typing = t.matches && t.matches('input:not([type="checkbox"]), textarea'),
            mod = e.ctrlKey || e.metaKey,
            k = e.key.toLowerCase();
        if (t.dataset && t.dataset.code && e.key === 'Tab' && !mod && !e.altKey && !t.dataset.free) {
            e.preventDefault();
            const pad =
                t.closest('[data-card]') && /python/.test(at(t.dataset.p.replace(/\.code$/, '.lang')))
                    ? '    '
                    : '  ';
            if (e.shiftKey) {
                const a = t.value.lastIndexOf('\n', t.selectionStart - 1) + 1,
                    m = /^ {1,4}/.exec(t.value.slice(a));
                if (m) t.setRangeText('', a, a + Math.min(m[0].length, pad.length), 'preserve');
            } else t.setRangeText(pad, t.selectionStart, t.selectionEnd, 'end');
            t.dispatchEvent(new Event('input', { bubbles: true }));
            return;
        }
        if (t.dataset && t.dataset.code) {
            if (e.key === 'Escape') {
                t.dataset.free = '1';
                say(L('tabFree'));
            } else if (e.key !== 'Tab') delete t.dataset.free;
        }
        if (mod && k === 's') {
            e.preventDefault();
            saveNow().then(() => say(L('save_saved')));
            return;
        }
        if (mod && (k === 'z' || k === 'y') && !(typing && t.dataset.code)) {
            e.preventDefault();
            travel(k === 'z' && !e.shiftKey);
            return;
        }
        if (mod && e.key === 'Enter') {
            e.preventDefault();
            if (live.ready) ACT.step(e.shiftKey ? 'day' : 'month');
            return;
        }
        if (t.closest && t.closest('#stNav') && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
            const l = [...$('stNav').querySelectorAll('button')],
                i = l.indexOf(t),
                n = e.key === 'Home' ? 0 : e.key === 'End' ? l.length - 1 : i + (e.key === 'ArrowDown' ? 1 : -1);
            if (l[n]) {
                e.preventDefault();
                l[n].focus();
            }
        }
        if (
            e.altKey &&
            (e.key === 'ArrowUp' || e.key === 'ArrowDown') &&
            t.closest &&
            t.closest('[data-card]') &&
            !typing
        ) {
            e.preventDefault();
            ACT[e.key === 'ArrowUp' ? 'up' : 'down'](t.closest('[data-card]').dataset.card);
        }
    });
    window.addEventListener('beforeunload', () => {
        if (saveT) saveNow();
    });
    Store.watch(
        () => kind,
        () => S.id,
        () => !!saveT || saved === 'dirty'
    );

    (async function init() {
        document.documentElement.lang = typeof getLang === 'function' && getLang() === 'en' ? 'en' : 'ko'; // eslint-disable-line no-undef
        try {
            presets = await HemiPresets.list();
        } catch (e) {
            presets = [];
        }
        const q = new URLSearchParams(location.search),
            k = q.get('kind') === 'challenge' ? 'challenge' : 'campaign',
            id = q.get('item') || (q.has('new') ? '' : get(Store.types[k].last, ''));
        let it = id ? await Store.get(k, id).catch(() => null) : null;
        if (!it || !load(it.data)) {
            load(blank(k));
            it = null;
        }
        draw(true);
        await refreshLibrary();
        if (!it) saveNow().then(refreshLibrary);
        if (get('hemiStudioLive', '1') === '1' && innerWidth > 900) live.boot();
        else {
            app.classList.add('st-nolive');
            app.dataset.live = 'off';
            paintTop(true);
        }
        window.HemiStudio = {
            get data() {
                return S;
            },
            get kind() {
                return kind;
            },
            live,
            go,
            goTo,
            load(d) {
                const r = load(d);
                touchNew();
                return r;
            },
            issues,
            act: ACT,
            readPaste,
            get mode() {
                return mode;
            },
        };
    })();
})();
