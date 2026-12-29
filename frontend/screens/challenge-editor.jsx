// ===== 챌린지 편집기 (challenge.html · 0.3.0) — 목표 · 실패 조건이 있는 짧은 도전 (시나리오 · 격변은 scenario.html) =====
// 챌린지(hemicycle-challenge@1, 예전 hemicycle-scenario@1도 읽음) = 시작(내장 프리셋 또는 세이브 파일) + 브리핑 · 승리 · 패배 글 + 목표 · 실패 조건 · 마감일
//                                  + 이벤트 · 결정 · 변수(스크립트 모드 형식 — docs/MODDING.md)
// - 내 챌린지는 이 브라우저 · 앱의 IndexedDB에 저장 (세이브 파일을 시작으로 쓰면 그 세이브도 함께)
// - 내보내기: .hemiscn (gzip으로 압축한 JSON — 세이브 .hemi와 같은 방식), 불러오기: .hemiscn · .json
// - 시험 플레이: 챌린지를 sessionStorage(크면 IndexedDB)에 맡기고 시작 프리셋/세이브로 main.html을 연다 (js/challenge.js가 받음)
/* global HemiPresets, HemiUI */
(function () {
    'use strict';
    const FORMAT = 'hemicycle-challenge@1';
    const OLD_FORMAT = 'hemicycle-scenario@1'; // 0.3.0 처음 판의 이름
    const esc = (s) =>
        String(s ?? '').replace(
            /[&<>"']/g,
            (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
        );
    const $ = (id) => document.getElementById(id);
    const alertBox = (m, t) =>
        window.HemiUI && HemiUI.alert ? HemiUI.alert(m, t ? { title: t } : undefined) : Promise.resolve(alert(m));
    const confirmBox = (m) => (window.HemiUI && HemiUI.confirm ? HemiUI.confirm(m) : Promise.resolve(confirm(m)));
    const uid = (p) => p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

    // ---------------------------------------------------------------
    // 내 챌린지 (js/maker-store.js)
    // ---------------------------------------------------------------
    const Store = window.HemiMakerStore,
        KIND = 'challenge';
    const dbTitles = () => Store.titles(KIND),
        dbGet = (id) => Store.get(KIND, id),
        dbPut = (it) => Store.put(KIND, it),
        dbDel = (id) => Store.remove(KIND, id);

    // ---------------------------------------------------------------
    // 챌린지 데이터
    // ---------------------------------------------------------------
    function blank() {
        return {
            format: FORMAT,
            id: uid('scn'),
            title: i18n('maker.challengeEditor.1'),
            author: '',
            version: '1.0',
            description: '',
            briefing: '',
            winText: '',
            loseText: '',
            start: { kind: 'preset', preset: 'builtin:tutorial' }, // { kind: 'preset', preset } | { kind: 'save', name, state }
            deadline: '',
            surviveToDeadline: false,
            goals: [],
            failures: [],
            variables: {},
            events: [],
            decisions: [],
        };
    }
    let S = blank();
    let startInfo = null; // 시작 상태 요약 { nation, date, parties: [이름] }
    const LAST = 'hemicycleScenarioLast'; // 저장소 이름은 처음 판 그대로 (만든 챌린지가 그대로 보이게)

    // 조건 고르기 — 화면의 칸(kind · p) → 스크립트 모드 조건(JSON)
    const { OPS, ECON, APPR, KINDS, PV_KINDS, pvKey, KIND_LABEL, partyLabel, opLabel, toCond, autoText } =
        window.HemiChallengeData;
    // ---------------------------------------------------------------
    // 화면
    // ---------------------------------------------------------------
    let presets = [];
    function render() {
        const body = $('scnBody');
        const st = S.start || {};
        const parties = (startInfo && startInfo.parties) || [];
        HemiGameUI.surface(
            body,
            <>
                {'\n        '}
                <section className={'scn-col'}>
                    {'\n            '}
                    <div className={'scn-card'}>
                        {'\n                '}
                        <div className={'scn-h'}>{i18n('maker.challengeEditor.2')}</div>
                        {'\n                '}
                        <label className={'scn-lab'}>{i18n('sim.history.110')}</label>
                        <input
                            className={'scn-in scn-title'}
                            data-f={'title'}
                            maxLength={'80'}
                            defaultValue={S.title}
                        />
                        {'\n                '}
                        <div className={'scn-grid2'}>
                            {'\n                    '}
                            <div>
                                <label className={'scn-lab'}>{i18n('sim.mappresets.6')}</label>
                                <input
                                    className={'scn-in'}
                                    data-f={'author'}
                                    maxLength={'60'}
                                    defaultValue={S.author}
                                />
                            </div>
                            {'\n                    '}
                            <div>
                                <label className={'scn-lab'}>{i18n('maker.challengeEditor.3')}</label>
                                <input
                                    className={'scn-in'}
                                    data-f={'version'}
                                    maxLength={'20'}
                                    defaultValue={S.version}
                                />
                            </div>
                            {'\n                '}
                        </div>
                        {'\n                '}
                        <label className={'scn-lab'}>{i18n('maker.challengeEditor.4')}</label>
                        <input
                            className={'scn-in'}
                            data-f={'description'}
                            maxLength={'200'}
                            defaultValue={S.description}
                            placeholder={i18n('maker.challengeEditor.5')}
                        />
                        {'\n                '}
                        <label className={'scn-lab'}>{i18n('maker.challengeEditor.7')}</label>
                        <textarea
                            className={'scn-in'}
                            data-f={'briefing'}
                            rows={'6'}
                            placeholder={i18n('maker.challengeEditor.6')}
                        >
                            {S.briefing}
                        </textarea>
                        {'\n                '}
                        <div className={'scn-grid2'}>
                            {'\n                    '}
                            <div>
                                <label className={'scn-lab'}>{i18n('maker.challengeEditor.8')}</label>
                                <textarea className={'scn-in'} data-f={'winText'} rows={'3'}>
                                    {S.winText}
                                </textarea>
                            </div>
                            {'\n                    '}
                            <div>
                                <label className={'scn-lab'}>{i18n('maker.challengeEditor.9')}</label>
                                <textarea className={'scn-in'} data-f={'loseText'} rows={'3'}>
                                    {S.loseText}
                                </textarea>
                            </div>
                            {'\n                '}
                        </div>
                        {'\n            '}
                    </div>
                    {'\n            '}
                    <div className={'scn-card'}>
                        {'\n                '}
                        <div className={'scn-h'}>{i18n('sim.campaign.80')}</div>
                        {'\n                '}
                        <div className={'scn-seg'}>
                            <button
                                type={'button'}
                                data-start={'preset'}
                                className={HemiGameUI.label(st.kind !== 'save' ? 'on' : '')}
                            >
                                {i18n('maker.challengeEditor.10')}
                            </button>
                            <button
                                type={'button'}
                                data-start={'save'}
                                className={HemiGameUI.label(st.kind === 'save' ? 'on' : '')}
                            >
                                {i18n('maker.challengeEditor.11')}
                            </button>
                        </div>
                        {'\n                '}
                        {st.kind === 'save' ? (
                            <div className={'scn-row'}>
                                <button type={'button'} className={'scn-btn'} id={'scnSaveBtn'}>
                                    {HemiGameUI.content(
                                        st.state
                                            ? esc(i18n('maker.challengeEditor.12'))
                                            : esc(i18n('maker.challengeEditor.13'))
                                    )}
                                </button>
                                <span className={'scn-dim'}>
                                    {HemiGameUI.content(
                                        st.state
                                            ? esc(st.name || esc(i18n('maker.challengeEditor.14')))
                                            : esc(i18n('maker.challengeEditor.15'))
                                    )}
                                </span>
                                {'\n                       '}
                                <input
                                    {...HemiGameUI.fields('input', {
                                        type: 'file',
                                        id: 'scnSaveFile',
                                        accept: '.hemi,.json,application/json',
                                        hidden: '',
                                    })}
                                />
                            </div>
                        ) : (
                            <select className={'scn-in'} id={'scnPreset'}>
                                {presets
                                    .filter((p) => !p.comingSoon)
                                    .map((p) => (
                                        <option
                                            {...HemiGameUI.fields('option', {
                                                value: esc(p.id),
                                                ...HemiGameUI.props(p.id === st.preset ? 'selected' : ''),
                                            })}
                                        >
                                            {p.title}
                                            {HemiGameUI.content(p.date ? ` — ${esc(p.date)}` : '')}
                                        </option>
                                    ))}
                            </select>
                        )}
                        {'\n                '}
                        <div className={'scn-start-info'}>
                            {startInfo ? (
                                i18n('maker.challengeEditor.18', {
                                    nation: esc(startInfo.nation || esc(i18n('maker.challengeEditor.16'))),
                                    date: esc(startInfo.date || esc(i18n('maker.challengeEditor.17'))),
                                    parties: parties.length,
                                })
                            ) : (
                                <span className={'scn-dim'}>{i18n('maker.challengeEditor.19')}</span>
                            )}
                        </div>
                        {'\n                '}
                        <div className={'scn-grid2'}>
                            {'\n                    '}
                            <div>
                                <label className={'scn-lab'}>{i18n('maker.challengeEditor.20')}</label>
                                <input
                                    className={'scn-in'}
                                    data-f={'deadline'}
                                    placeholder={'YYYY-MM-DD'}
                                    defaultValue={S.deadline}
                                />
                            </div>
                            {'\n                    '}
                            <div className={'scn-check-wrap'}>
                                <label className={'scn-check'}>
                                    <input
                                        {...HemiGameUI.fields('input', {
                                            type: 'checkbox',
                                            'data-fb': 'surviveToDeadline',
                                            ...HemiGameUI.props(S.surviveToDeadline ? 'checked' : ''),
                                        })}
                                    />{' '}
                                    {i18n('maker.challengeEditor.21')}
                                </label>
                            </div>
                            {'\n                '}
                        </div>
                        {'\n            '}
                    </div>
                    {'\n            '}
                    <div className={'scn-card'}>
                        {'\n                '}
                        <div className={'scn-h'}>
                            {i18n('maker.challengeEditor.22')}{' '}
                            <span className={'scn-dim'}>{i18n('maker.challengeEditor.23')}</span>
                        </div>
                        {'\n                '}
                        <div className={'scn-dim scn-small'}>{i18n('maker.challengeEditor.24')}</div>
                        {'\n                '}
                        {['variables', 'events', 'decisions'].map((k) => (
                            <>
                                <label className={'scn-lab'}>
                                    {HemiGameUI.content(
                                        {
                                            variables: esc(i18n('maker.challengeEditor.25')),
                                            events: esc(i18n('maker.challengeEditor.26')),
                                            decisions: esc(i18n('maker.challengeEditor.27')),
                                        }[k]
                                    )}
                                </label>
                                {'\n                    '}
                                <textarea
                                    {...HemiGameUI.fields('textarea', {
                                        class: 'scn-in scn-code',
                                        'data-json': k,
                                        rows: k === 'variables' ? 3 : 7,
                                        spellcheck: 'false',
                                    })}
                                >
                                    {JSON.stringify(S[k], null, 2)}
                                </textarea>
                                <div className={'scn-err'} data-err={HemiGameUI.label(k)}></div>
                            </>
                        ))}
                        {'\n                '}
                        <div className={'scn-row'}>
                            <button type={'button'} className={'scn-btn'} id={'scnExample'}>
                                {i18n('maker.challengeEditor.28')}
                            </button>
                        </div>
                        {'\n            '}
                    </div>
                    {'\n        '}
                </section>
                {'\n        '}
                <section className={'scn-col'}>
                    {'\n            '}
                    {condListHtml(
                        'goals',
                        esc(i18n('sim.challenge.12')),
                        esc(i18n('maker.challengeEditor.29')),
                        parties
                    )}
                    {'\n            '}
                    {condListHtml(
                        'failures',
                        esc(i18n('sim.challenge.4')),
                        esc(i18n('maker.challengeEditor.30')),
                        parties
                    )}
                    {'\n            '}
                    <div className={'scn-card scn-note'}>
                        {'\n                '}
                        <div className={'scn-h'}>{i18n('maker.challengeEditor.31')}</div>
                        {'\n                '}
                        <div className={'scn-dim scn-small'}>
                            {i18n('maker.challengeEditor.32')}
                            <br />
                            {'\n                '}
                            {i18n('maker.challengeEditor.33')}
                        </div>
                        {'\n                '}
                        <div className={'scn-row'}>
                            <button type={'button'} className={'scn-btn scn-danger'} id={'scnDelete'}>
                                {i18n('maker.challengeEditor.34')}
                            </button>
                        </div>
                        {'\n            '}
                    </div>
                    {'\n        '}
                </section>
                {'\n        '}
                <datalist id={'scnParties'}>
                    <option value={'ruling'}>{i18n('maker.challengeEditor.35')}</option>
                    <option value={'largest'}>{i18n('maker.challengeEditor.36')}</option>
                    <option value={'opposition'}>{i18n('maker.challengeEditor.37')}</option>
                    {parties.map((n) => (
                        <option value={n}></option>
                    ))}
                </datalist>
            </>
        );
        bind();
    }

    function condListHtml(key, title, hint, parties) {
        const list = S[key] || [];
        return (
            <div className={'scn-card'}>
                {'\n            '}
                <div className={'scn-h'}>
                    {HemiGameUI.content(title)} <span className={'scn-n'}>{HemiGameUI.content(list.length)}</span>
                </div>
                {'\n            '}
                <div className={'scn-dim scn-small'}>{HemiGameUI.content(hint)}</div>
                {'\n            '}
                {HemiGameUI.content(
                    HemiGameUI.joinViews(
                        list.map((g, i) => condRow(key, g, i)),
                        ''
                    ) || (
                        <div className={'scn-empty'}>
                            {HemiGameUI.content(
                                key === 'goals'
                                    ? esc(i18n('maker.challengeEditor.38'))
                                    : esc(i18n('maker.challengeEditor.39'))
                            )}
                        </div>
                    )
                )}
                {'\n            '}
                <div className={'scn-row'}>
                    <button type={'button'} className={'scn-btn'} data-add={HemiGameUI.label(key)}>
                        {'+ '}
                        {HemiGameUI.content(
                            key === 'goals' ? esc(i18n('sim.challenge.12')) : esc(i18n('sim.challenge.4'))
                        )}{' '}
                        {i18n('sim.contentTerritory.3')}
                    </button>
                </div>
                {'\n        '}
            </div>
        );
    }
    function condRow(key, g, i) {
        const p = g.p || {},
            k = g.kind || 'custom';
        const party = (
            <input
                {...HemiGameUI.fields('input', {
                    class: 'scn-in',
                    list: 'scnParties',
                    'data-p': 'party',
                    value: esc(p.party || ''),
                    placeholder: esc(i18n('maker.challengeEditor.40')),
                    style: 'width:150px',
                })}
            />
        );
        const opn = (
            <select className={'scn-in'} data-p={'op'}>
                {OPS.map(([v, l]) => (
                    <option
                        {...HemiGameUI.fields('option', {
                            value: v,
                            ...HemiGameUI.props((p.op || 'gte') === v ? 'selected' : ''),
                        })}
                    >
                        {HemiGameUI.content(l)}
                    </option>
                ))}
            </select>
        );
        const num = (
            <input
                className={'scn-in scn-num'}
                type={'number'}
                step={'any'}
                data-p={'n'}
                defaultValue={p.n ?? ''}
            />
        );
        let fields = '';
        const PV = window.HemiFeatureRules,
            pk = pvKey(k),
            pd = pk && PV && PV.COND[pk];
        if (pk)
            fields = pd ? (
                <>
                    {HemiGameUI.content(
                        pd.fields.map((x) =>
                            x.t === 'party' ? (
                                party
                            ) : x.t === 'sel' ? (
                                <select className={'scn-in'} data-p={HemiGameUI.label(x.k)} aria-label={x.label}>
                                    {x.opts.map(([v, l]) => (
                                        <option
                                            {...HemiGameUI.fields('option', {
                                                value: v,
                                                ...HemiGameUI.props((p[x.k] || x.def) === v ? 'selected' : ''),
                                            })}
                                        >
                                            {l}
                                        </option>
                                    ))}
                                </select>
                            ) : (
                                <input
                                    className={'scn-in'}
                                    data-p={HemiGameUI.label(x.k)}
                                    defaultValue={p[x.k] || ''}
                                    placeholder={x.label}
                                    style={HemiGameUI.style('width:150px')}
                                />
                            )
                        )
                    )}
                    {HemiGameUI.content(num)}
                    {HemiGameUI.content(opn)}
                </>
            ) : (
                <code className={'scn-dim'}>{JSON.stringify(g.condition || {})}</code>
            );
        else
            switch (k) {
                case 'ruling':
                case 'not_ruling':
                    fields = party;
                    break;
                case 'party_seats':
                    fields = (
                        <>
                            {party}
                            <select className={'scn-in'} data-p={'chamber'}>
                                {[
                                    ['house', i18n('sim.contentSettings.5')],
                                    ['senate', i18n('sim.contentSettings.6')],
                                    ['third', i18n('sim.contentSettings.7')],
                                ].map(([v, l]) => (
                                    <option
                                        {...HemiGameUI.fields('option', {
                                            value: v,
                                            ...HemiGameUI.props((p.chamber || 'house') === v ? 'selected' : ''),
                                        })}
                                    >
                                        {HemiGameUI.content(l)}
                                    </option>
                                ))}
                            </select>
                            {num}
                            <label className={'scn-check'}>
                                <input
                                    {...HemiGameUI.fields('input', {
                                        type: 'checkbox',
                                        'data-pb': 'share',
                                        ...HemiGameUI.props(p.share ? 'checked' : ''),
                                    })}
                                />
                                {' %'}
                            </label>
                            {opn}
                        </>
                    );
                    break;
                case 'party_support':
                    fields = (
                        <>
                            {party}
                            {num}
                            <span className={'scn-dim'}>%</span>
                            {opn}
                        </>
                    );
                    break;
                case 'ruling_seats':
                    fields = (
                        <>
                            {num}
                            <label className={'scn-check'}>
                                <input
                                    {...HemiGameUI.fields('input', {
                                        type: 'checkbox',
                                        'data-pb': 'share',
                                        ...HemiGameUI.props(p.share !== false ? 'checked' : ''),
                                    })}
                                />
                                {' %'}
                            </label>
                            {opn}
                        </>
                    );
                    break;
                case 'approval':
                    fields = (
                        <>
                            <select className={'scn-in'} data-p={'of'}>
                                {APPR.map(([v, l]) => (
                                    <option
                                        {...HemiGameUI.fields('option', {
                                            value: v,
                                            ...HemiGameUI.props((p.of || 'cabinet') === v ? 'selected' : ''),
                                        })}
                                    >
                                        {HemiGameUI.content(l)}
                                    </option>
                                ))}
                            </select>
                            {num}
                            <span className={'scn-dim'}>%</span>
                            {opn}
                        </>
                    );
                    break;
                case 'economy':
                    fields = (
                        <>
                            <select className={'scn-in'} data-p={'indicator'}>
                                {ECON.map(([v, l]) => (
                                    <option
                                        {...HemiGameUI.fields('option', {
                                            value: v,
                                            ...HemiGameUI.props((p.indicator || 'growth') === v ? 'selected' : ''),
                                        })}
                                    >
                                        {HemiGameUI.content(l)}
                                    </option>
                                ))}
                            </select>
                            {num}
                            {opn}
                        </>
                    );
                    break;
                case 'date_after':
                    fields = (
                        <input
                            className={'scn-in'}
                            data-p={'date'}
                            placeholder={'YYYY-MM-DD'}
                            defaultValue={p.date || ''}
                            style={HemiGameUI.style('width:130px')}
                        />
                    );
                    break;
                case 'party_status':
                    fields = (
                        <>
                            {party}
                            <select className={'scn-in'} data-p={'is'}>
                                {[
                                    ['banned', i18n('sim.vote.32')],
                                    ['dissolved', i18n('sim.export.3')],
                                    ['active', i18n('maker.challengeEditor.41')],
                                ].map(([v, l]) => (
                                    <option
                                        {...HemiGameUI.fields('option', {
                                            value: v,
                                            ...HemiGameUI.props((p.is || 'banned') === v ? 'selected' : ''),
                                        })}
                                    >
                                        {HemiGameUI.content(l)}
                                    </option>
                                ))}
                            </select>
                        </>
                    );
                    break;
                case 'flag':
                    fields = (
                        <input
                            className={'scn-in'}
                            data-p={'flag'}
                            placeholder={i18n('maker.challengeEditor.42')}
                            defaultValue={p.flag || ''}
                            style={HemiGameUI.style('width:150px')}
                        />
                    );
                    break;
                case 'var':
                    fields = (
                        <>
                            <input
                                className={'scn-in'}
                                data-p={'name'}
                                placeholder={i18n('maker.challengeEditor.43')}
                                defaultValue={p.name || ''}
                                style={HemiGameUI.style('width:120px')}
                            />
                            {num}
                            {opn}
                        </>
                    );
                    break;
                default:
                    fields = (
                        <textarea
                            {...HemiGameUI.fields('textarea', {
                                class: 'scn-in scn-code',
                                'data-p': 'json',
                                rows: '3',
                                spellcheck: 'false',
                                placeholder: '{ "party_seats": { "party": "ruling", "share": true, "gte": 50 } }',
                            })}
                        >
                            {p.json || JSON.stringify(g.condition || {}, null, 1)}
                        </textarea>
                    );
            }
        return (
            <div className={'scn-cond'} data-list={HemiGameUI.label(key)} data-i={HemiGameUI.label(i)}>
                {'\n            '}
                <div className={'scn-row'}>
                    <select className={'scn-in'} data-kind={''}>
                        {KINDS.map(([v, l]) => (
                            <option
                                {...HemiGameUI.fields('option', {
                                    value: v,
                                    ...HemiGameUI.props(k === v ? 'selected' : ''),
                                })}
                            >
                                {HemiGameUI.content(l)}
                            </option>
                        ))}
                        {PV_KINDS.map(([title, list]) => (
                            <optgroup {...HemiGameUI.fields('optgroup', { label: esc(title) })}>
                                {list.map(([v, l]) => (
                                    <option
                                        {...HemiGameUI.fields('option', {
                                            value: v,
                                            ...HemiGameUI.props(k === v ? 'selected' : ''),
                                        })}
                                    >
                                        {l}
                                    </option>
                                ))}
                            </optgroup>
                        ))}
                        {pk && !pd ? (
                            <option {...HemiGameUI.fields('option', { value: esc(k), selected: '' })}>{pk}</option>
                        ) : (
                            ''
                        )}
                    </select>
                    {'\n                '}
                    <span className={'scn-grow'}></span>
                    <button
                        data-ic={''}
                        type={'button'}
                        className={'scn-x'}
                        data-up={''}
                        title={i18n('sim.legis.7')}
                    >
                        ↑
                    </button>
                    <button
                        data-ic={''}
                        type={'button'}
                        className={'scn-x'}
                        data-del={''}
                        title={i18n('sim.coup.71')}
                    >
                        ✕
                    </button>
                </div>
                {'\n            '}
                <div className={'scn-row scn-fields'}>{fields}</div>
                {'\n            '}
                <div className={'scn-row'}>
                    <input
                        className={'scn-in scn-grow'}
                        data-text={''}
                        defaultValue={g.text || ''}
                        placeholder={autoText(k, p)}
                    />
                    {'\n                '}
                    {key === 'goals' ? (
                        <>
                            <label className={'scn-check'}>
                                <input
                                    {...HemiGameUI.fields('input', {
                                        type: 'checkbox',
                                        'data-opt': '',
                                        ...HemiGameUI.props(g.required === false ? 'checked' : ''),
                                    })}
                                />{' '}
                                {i18n('sim.main.24')}
                            </label>
                            <label className={'scn-check'}>
                                <input
                                    {...HemiGameUI.fields('input', {
                                        type: 'checkbox',
                                        'data-hold': '',
                                        ...HemiGameUI.props(g.hold ? 'checked' : ''),
                                    })}
                                />{' '}
                                {i18n('maker.challengeEditor.44')}
                            </label>
                        </>
                    ) : (
                        ''
                    )}
                </div>
                {'\n            '}
                {pd && pd.ver ? <div className={'scn-dim'}>{i18n('pv.rule.note', { ver: pd.ver })}</div> : ''}
                {'\n            '}
                {g.condition == null ? <div className={'scn-err'}>{i18n('maker.challengeEditor.45')}</div> : ''}
                {'\n        '}
            </div>
        );
    }

    function sync(g) {
        g.condition = toCond(g.kind, g.p);
        if (!g.text) g.autoText = autoText(g.kind, g.p);
    }
    function bind() {
        const body = $('scnBody');
        body.querySelectorAll('[data-f]').forEach((inp) => {
            inp.oninput = () => {
                S[inp.dataset.f] = inp.value;
                touch();
            };
        });
        body.querySelectorAll('[data-fb]').forEach((inp) => {
            inp.onchange = () => {
                S[inp.dataset.fb] = inp.checked;
                touch();
            };
        });
        body.querySelectorAll('[data-start]').forEach((b) => {
            b.onclick = () => {
                if (b.dataset.start === 'save')
                    S.start = {
                        kind: 'save',
                        name: S.start.kind === 'save' ? S.start.name : '',
                        state: S.start.kind === 'save' ? S.start.state : null,
                    };
                else
                    S.start = {
                        kind: 'preset',
                        preset: (presets.find((p) => !p.comingSoon) || {}).id || 'builtin:tutorial',
                    };
                startInfo = null;
                render();
                loadStartInfo();
                touch();
            };
        });
        $('scnPreset')?.addEventListener('change', (e) => {
            S.start = { kind: 'preset', preset: e.target.value };
            startInfo = null;
            render();
            loadStartInfo();
            touch();
        });
        $('scnSaveBtn')?.addEventListener('click', () => $('scnSaveFile').click());
        $('scnSaveFile')?.addEventListener('change', async (e) => {
            const f = e.target.files && e.target.files[0];
            e.target.value = '';
            if (!f) return;
            try {
                const obj = JSON.parse(window.HemiFile ? await window.HemiFile.readText(f) : await f.text());
                if (!obj || !(obj.parliament || obj.data) || !Array.isArray((obj.parliament || obj.data).parties))
                    throw new Error('not a save');
                S.start = { kind: 'save', name: f.name.replace(/\.(hemi|json)$/i, ''), state: obj };
                startInfo = summarize(obj);
                render();
                touch();
            } catch (err) {
                alertBox(i18n('maker.challengeEditor.46'));
            }
        });
        body.querySelectorAll('[data-json]').forEach((ta) => {
            ta.oninput = () => {
                const k = ta.dataset.json,
                    err = body.querySelector(`[data-err="${k}"]`);
                try {
                    const v = JSON.parse(ta.value || (k === 'variables' ? '{}' : '[]'));
                    if (k === 'variables' ? typeof v !== 'object' || Array.isArray(v) : !Array.isArray(v))
                        throw new Error(
                            k === 'variables' ? i18n('maker.challengeEditor.47') : i18n('maker.challengeEditor.48')
                        );
                    S[k] = v;
                    err.textContent = '';
                    touch();
                } catch (e2) {
                    err.textContent = i18n('maker.challengeEditor.49') + ' ' + e2.message;
                }
            };
        });
        $('scnExample').onclick = () => {
            S.variables = { ...S.variables, crisis: 0 };
            S.events = [
                ...S.events,
                {
                    id: 'scandal',
                    title: i18n('maker.challengeEditor.50'),
                    desc: i18n('maker.challengeEditor.51'),
                    trigger: { chance: 20 },
                    once: true,
                    options: [
                        {
                            text: i18n('maker.challengeEditor.52'),
                            effects: [
                                { support: { party: 'ruling', add: -1 } },
                                { approval: { of: 'cabinet', add: -2 } },
                            ],
                        },
                        {
                            text: i18n('maker.challengeEditor.53'),
                            effects: [
                                { support: { party: 'ruling', add: -3 } },
                                { add_var: { name: 'crisis', value: 1 } },
                            ],
                        },
                    ],
                },
            ];
            S.decisions = [
                ...S.decisions,
                {
                    id: 'rally',
                    category: i18n('sim.challenge.1'),
                    title: i18n('sim.scriptmods.79'),
                    desc: i18n('maker.challengeEditor.54'),
                    cooldown_days: 180,
                    effects: [{ support: { party: 'ruling', add: 2 } }, { approval: { of: 'cabinet', add: -1 } }],
                },
            ];
            render();
            touch();
        };
        body.querySelectorAll('[data-add]').forEach((b) => {
            b.onclick = () => {
                const key = b.dataset.add;
                const g = {
                    id: uid(key === 'goals' ? 'g' : 'f'),
                    kind: key === 'goals' ? 'ruling' : 'ruling_seats',
                    p: key === 'goals' ? { party: 'ruling' } : { n: 30, op: 'lt', share: true },
                    text: '',
                };
                sync(g);
                S[key].push(g);
                render();
                touch();
            };
        });
        body.querySelectorAll('.scn-cond').forEach((row) => {
            const key = row.dataset.list,
                i = +row.dataset.i,
                g = S[key][i];
            row.querySelector('[data-kind]').onchange = (e) => {
                g.kind = e.target.value;
                if (g.kind === 'custom') g.p = { json: JSON.stringify(g.condition || {}, null, 1) };
                else if (pvKey(g.kind) && window.HemiFeatureRules) {
                    const { gte, ...rest } = HemiFeatureRules.defaults(pvKey(g.kind), 'cond');
                    g.p = { ...rest, op: 'gte', n: gte };
                }
                sync(g);
                render();
                touch();
            };
            row.querySelectorAll('[data-p]').forEach((inp) => {
                const upd = () => {
                    g.p = g.p || {};
                    g.p[inp.dataset.p] =
                        inp.type === 'number' ? (inp.value === '' ? '' : Number(inp.value)) : inp.value;
                    sync(g);
                    const t = row.querySelector('[data-text]');
                    if (t) t.placeholder = autoText(g.kind, g.p);
                    touch();
                };
                inp.oninput = upd;
                inp.onchange = upd;
            });
            row.querySelectorAll('[data-pb]').forEach((inp) => {
                inp.onchange = () => {
                    g.p = g.p || {};
                    g.p[inp.dataset.pb] = inp.checked;
                    sync(g);
                    const t = row.querySelector('[data-text]');
                    if (t) t.placeholder = autoText(g.kind, g.p);
                    touch();
                };
            });
            row.querySelector('[data-text]').oninput = (e) => {
                g.text = e.target.value;
                touch();
            };
            row.querySelector('[data-opt]')?.addEventListener('change', (e) => {
                g.required = e.target.checked ? false : undefined;
                touch();
            });
            row.querySelector('[data-hold]')?.addEventListener('change', (e) => {
                g.hold = e.target.checked || undefined;
                touch();
            });
            row.querySelector('[data-del]').onclick = () => {
                S[key].splice(i, 1);
                render();
                touch();
            };
            row.querySelector('[data-up]').onclick = () => {
                if (i > 0) {
                    [S[key][i - 1], S[key][i]] = [S[key][i], S[key][i - 1]];
                    render();
                    touch();
                }
            };
        });
        $('scnDelete').onclick = async () => {
            if (!(await confirmBox(i18n('maker.challengeEditor.55', { title: S.title })))) return;
            await dbDel(S.id).catch(() => {});
            const all = await dbTitles().catch(() => []);
            const next = all.length
                ? await dbGet(all.sort((a, b) => b.updatedAt - a.updatedAt)[0].id).catch(() => null)
                : null;
            if (next) await openItem(next);
            else {
                S = blank();
                startInfo = null;
                render();
                loadStartInfo();
                await saveNow();
            }
            refreshLibrary();
        };
    }

    // 시작 상태 요약 (국가 · 날짜 · 정당) — 목표의 정당 이름 고르기에 씀
    // 시작 상태가 직접 만든 달력을 쓰면 그 달 이름으로 (js/calendar.js) — 이 화면의 달력은 늘 실제 달력이라 잠깐만 바꾼다
    function calendarText(c) {
        HemiCalendar.set(c.nationCalendar);
        try {
            return HemiCalendar.named(
                c.nationDateYear,
                c.nationDateMonth || 1,
                c.nationDateDay || 1,
                c.nationDateEra
            );
        } finally {
            HemiCalendar.set(null);
        }
    }
    function summarize(state) {
        const c = state.config || {};
        const parl = state.parliament || state.data || {};
        const parties = (parl.parties || [])
            .filter((p) => p && p.ideologyId !== 9999 && p.status !== 'dissolved')
            .map((p) => String(p.name || '').trim())
            .filter(Boolean);
        return {
            nation: c.nationName || '',
            date: c.nationDateYear
                ? calendarText(c) ||
                  i18n('maker.challengeEditor.56', {
                      nationDateEra: c.nationDateEra ? c.nationDateEra + ' ' : '',
                      nationDateYear: c.nationDateYear,
                      nationDateMonth: c.nationDateMonth || 1,
                      nationDateDay: c.nationDateDay || 1,
                  })
                : '',
            parties,
        };
    }
    let loadToken = 0;
    async function loadStartInfo() {
        const st = S.start || {};
        const tok = ++loadToken;
        try {
            if (st.kind === 'save') {
                startInfo = st.state
                    ? summarize(st.state)
                    : { nation: i18n('maker.challengeEditor.57'), date: '', parties: [] };
            } else {
                const p = await HemiPresets.find(st.preset);
                const state = p ? await HemiPresets.loadState(p) : null;
                if (tok !== loadToken) return;
                startInfo = state
                    ? summarize(state)
                    : { nation: i18n('maker.challengeEditor.58'), date: '', parties: [] };
            }
        } catch (e) {
            startInfo = { nation: i18n('maker.challengeEditor.59'), date: '', parties: [] };
        }
        if (tok === loadToken) render();
    }

    // ---------------------------------------------------------------
    // 저장 · 목록 · 파일
    // ---------------------------------------------------------------
    let saveTimer = 0,
        saveTold = false;
    function touch() {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(saveNow, 500);
    }
    async function saveNow() {
        clearTimeout(saveTimer);
        saveTimer = 0;
        try {
            await dbPut({
                id: S.id,
                title: S.title || i18n('sim.news.8'),
                updatedAt: Date.now(),
                data: JSON.parse(JSON.stringify(S)),
            });
            localStorage.setItem(LAST, S.id);
            history.replaceState(null, '', 'challenge.html?item=' + encodeURIComponent(S.id));
            saveTold = false;
        } catch (e) {
            if (!saveTold) {
                saveTold = true;
                alertBox(i18n('maker.campaignEditor.377') + '\n' + ((e && e.message) || ''));
            }
        }
        refreshLibrary();
    }
    async function refreshLibrary() {
        const sel = $('scnLibrary');
        const all = (await dbTitles().catch(() => [])).sort((a, b) => b.updatedAt - a.updatedAt);
        HemiGameUI.surface(
            sel,
            <>
                {HemiGameUI.content(
                    <option {...HemiGameUI.fields('option', { value: '', disabled: '' })}>
                        {i18n('maker.challengeEditor.60')}
                        {HemiGameUI.content(all.length)})
                    </option>
                )}
                {HemiGameUI.content(
                    all.map((it) => (
                        <option
                            {...HemiGameUI.fields('option', {
                                value: esc(it.id),
                                ...HemiGameUI.props(it.id === S.id ? 'selected' : ''),
                            })}
                        >
                            {it.title}
                        </option>
                    ))
                )}
            </>
        );
    }
    async function openItem(it) {
        S = normalize(it.data) || blank();
        startInfo = null;
        render();
        loadStartInfo();
        try {
            localStorage.setItem(LAST, S.id);
        } catch (e) {
            /* 무시 */
        }
    }
    function normalize(d) {
        if (!d || (d.format !== FORMAT && d.format !== OLD_FORMAT)) return null;
        d = { ...d, format: FORMAT };
        const b = blank();
        const out = { ...b, ...d };
        ['goals', 'failures', 'events', 'decisions'].forEach((k) => {
            if (!Array.isArray(out[k])) out[k] = [];
        });
        if (!out.variables || typeof out.variables !== 'object' || Array.isArray(out.variables))
            out.variables = {};
        if (!out.start || (out.start.kind !== 'save' && out.start.kind !== 'preset')) out.start = b.start;
        ['goals', 'failures'].forEach((k) =>
            out[k].forEach((g) => {
                if (!g.id) g.id = uid('g');
                if (!g.kind) {
                    g.kind = 'custom';
                    g.p = { json: JSON.stringify(g.condition || {}, null, 1) };
                }
            })
        );
        return out;
    }
    // 플레이 · 내보내기용 — 목표 글이 비었으면 자동 글로
    function finalData() {
        const d = JSON.parse(JSON.stringify(S));
        ['goals', 'failures'].forEach((k) =>
            d[k].forEach((g) => {
                g.condition = toCond(g.kind, g.p);
                if (!g.text) g.text = autoText(g.kind, g.p);
                delete g.autoText;
            })
        );
        return d;
    }
    async function exportFile() {
        await saveNow();
        const d = finalData();
        const blob = window.HemiFile
            ? await window.HemiFile.encode(d)
            : new Blob([JSON.stringify(d)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${(S.title || 'challenge').replace(/[\\/:*?"<>|]/g, '_')}.hemichl`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    }
    async function importFile(f) {
        try {
            const raw = JSON.parse(window.HemiFile ? await window.HemiFile.readText(f) : await f.text());
            if (raw && raw.__hemiFiles) {
                alertBox(i18n('maker.makerStore.folderFile'));
                return;
            }
            const d = normalize(raw);
            if (!d) throw new Error('format');
            const all = await dbTitles().catch(() => []);
            if (
                all.some((it) => it.id === d.id) &&
                !(await confirmBox(i18n('maker.challengeEditor.61', { title: d.title })))
            )
                d.id = uid('scn');
            S = d;
            startInfo = null;
            render();
            loadStartInfo();
            await saveNow();
        } catch (e) {
            alertBox(i18n('maker.challengeEditor.62'));
        }
    }

    // ---------------------------------------------------------------
    // 시험 플레이
    // ---------------------------------------------------------------
    async function play() {
        await saveNow();
        const d = finalData();
        const st = d.start || {};
        if (st.kind === 'save' && !st.state) {
            alertBox(i18n('maker.challengeEditor.63'));
            return;
        }
        const bad = [...d.goals, ...d.failures].find((g) => g.condition == null);
        if (bad) {
            alertBox(i18n('maker.challengeEditor.64', { bad: bad.text || bad.id }));
            return;
        }
        const scn = { ...d, start: { kind: st.kind, preset: st.preset, name: st.name } }; // 시작 세이브는 따로 넘김
        const name = d.title || i18n('sim.challenge.1');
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
            const text = JSON.stringify(scn);
            try {
                sessionStorage.setItem('hemiBootChallenge', text);
            } catch (e) {
                await window.HemiFile.stash('bootChallenge', { text });
                sessionStorage.setItem('hemiBootChallengePending', '1');
            }
            if (st.kind === 'save') {
                const stateText = JSON.stringify(st.state);
                try {
                    sessionStorage.setItem('hemiBootImportedStateJSON', stateText);
                    sessionStorage.setItem('hemiBootImportedName', name);
                } catch (e) {
                    sessionStorage.removeItem('hemiBootImportedStateJSON');
                    await window.HemiFile.stash('bootImport', { name, text: stateText });
                    sessionStorage.setItem('hemiBootImportPending', '1');
                }
            } else {
                sessionStorage.setItem('hemiBootPresetId', st.preset || 'builtin:tutorial');
                sessionStorage.setItem('hemiBootNewSaveName', name);
            }
        } catch (e) {
            alertBox(i18n('maker.challengeEditor.65'));
            return;
        }
        location.href = window.HemiDev ? HemiDev.playPage(S) : 'main.html';
    }

    // ---------------------------------------------------------------
    // 시작
    // ---------------------------------------------------------------
    $('scnNew').onclick = async () => {
        await saveNow();
        S = blank();
        startInfo = null;
        render();
        loadStartInfo();
        await saveNow();
    };
    $('scnOpen').onclick = () => $('scnFile').click();
    $('scnFile').onchange = (e) => {
        const f = e.target.files && e.target.files[0];
        e.target.value = '';
        if (f) importFile(f);
    };
    $('scnExport').onclick = exportFile;
    $('scnPlay').onclick = play;
    $('scnLibrary').onchange = async (e) => {
        const selected = e.target.value;
        await saveNow();
        const it = await dbGet(selected).catch(() => null);
        if (it) openItem(it);
    };
    document.querySelector('a.scn-back[href="maker.html"]')?.addEventListener('click', async (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        await saveNow();
        location.href = 'maker.html';
    });
    window.addEventListener('beforeunload', () => {
        if (saveTimer) saveNow();
    });
    Store.watch(
        KIND,
        () => S.id,
        () => !!saveTimer
    );

    (async function init() {
        try {
            presets = window.HemiPresets ? await HemiPresets.list() : [];
        } catch (e) {
            presets = [];
        }
        const all = (await dbTitles().catch(() => [])).sort((a, b) => b.updatedAt - a.updatedAt);
        let last = null;
        try {
            last = localStorage.getItem(LAST);
        } catch (e) {
            /* 무시 */
        }
        const params = new URLSearchParams(location.search),
            requested = params.get('item');
        const row = params.has('new')
            ? null
            : requested
              ? all.find((x) => x.id === requested)
              : all.find((x) => x.id === last) || all[0];
        const it = row ? await dbGet(row.id).catch(() => null) : null;
        if (requested && !it) alertBox(i18n('maker.challengeEditor.66'));
        if (it) S = normalize(it.data) || blank();
        render();
        loadStartInfo();
        refreshLibrary();
        if (!it) saveNow();
    })();

    window.HemiChallengeEditor = {
        get data() {
            return S;
        },
        finalData,
        play,
        importFile,
        toCond,
        autoText,
    };
})();
