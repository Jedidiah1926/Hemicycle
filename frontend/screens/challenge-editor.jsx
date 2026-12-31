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
    const OLD_FORMAT = 'hemicycle-scenario@1';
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
    // 아직 JSON으로 읽지 못한 칸의 글 { events: '…' } — 화면을 다시 그려도 쓰던 글이 사라지지 않게 둔다
    let drafts = {};
    let startInfo = null; // 시작 상태 요약 { nation, date, parties: [이름] }
    const LAST = 'hemicycleScenarioLast'; // 저장소 이름은 처음 판 그대로 (만든 챌린지가 그대로 보이게)

    // 조건 고르기 — 화면의 칸(kind · p) → 스크립트 모드 조건(JSON)
    const { OPS, ECON, APPR, KINDS, PV_KINDS, pvKey, toCond, autoText } =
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
                            <button type={'button'} data-start={'preset'} className={st.kind !== 'save' ? 'on' : ''}>
                                {i18n('maker.challengeEditor.10')}
                            </button>
                            <button type={'button'} data-start={'save'} className={st.kind === 'save' ? 'on' : ''}>
                                {i18n('maker.challengeEditor.11')}
                            </button>
                        </div>
                        {'\n                '}
                        {st.kind === 'save' ? (
                            <div className={'scn-row'}>
                                <button type={'button'} className={'scn-btn'} id={'scnSaveBtn'}>
                                    {st.state ? i18n('maker.challengeEditor.12') : i18n('maker.challengeEditor.13')}
                                </button>
                                <span className={'scn-dim'}>
                                    {st.state
                                        ? String(st.name || i18n('maker.challengeEditor.14'))
                                        : i18n('maker.challengeEditor.15')}
                                </span>
                                {'\n                       '}
                                <input type="file" id="scnSaveFile" accept=".hemi,.json,application/json" hidden />
                            </div>
                        ) : (
                            <select className={'scn-in'} id={'scnPreset'}>
                                {st.preset && !presets.some((p) => p.id === st.preset) ? (
                                    <option value={st.preset} ref={HemiGameUI.preselect}>
                                        {i18n('presets.missing')}
                                    </option>
                                ) : (
                                    ''
                                )}
                                {presets
                                    .filter((p) => !p.comingSoon)
                                    .map((p) => (
                                        <option
                                            value={String(p.id ?? '')}
                                            ref={p.id === st.preset ? HemiGameUI.preselect : undefined}
                                        >
                                            {p.title}
                                            {p.date ? ` — ${p.date ?? ''}` : ''}
                                        </option>
                                    ))}
                            </select>
                        )}
                        {'\n                '}
                        <div className={'scn-start-info'}>
                            {startInfo ? (
                                i18n('maker.challengeEditor.18', {
                                    nation: String(startInfo.nation || i18n('maker.challengeEditor.16')),
                                    date: String(startInfo.date || i18n('maker.challengeEditor.17')),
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
                                        type="checkbox"
                                        data-fb="surviveToDeadline"
                                        defaultChecked={Boolean(S.surviveToDeadline)}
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
                                    {
                                        {
                                            variables: i18n('maker.challengeEditor.25'),
                                            events: i18n('maker.challengeEditor.26'),
                                            decisions: i18n('maker.challengeEditor.27'),
                                        }[k]
                                    }
                                </label>
                                {'\n                    '}
                                <textarea
                                    className="scn-in scn-code"
                                    data-json={k}
                                    rows={k === 'variables' ? 3 : 7}
                                    spellCheck="false"
                                >
                                    {drafts[k] ? drafts[k].text : JSON.stringify(S[k], null, 2)}
                                </textarea>
                                <div className={'scn-err'} data-err={k}>
                                    {drafts[k] ? drafts[k].why : ''}
                                </div>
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
                    {condListHtml('goals', i18n('sim.challenge.12'), i18n('maker.challengeEditor.29'), parties)}
                    {'\n            '}
                    {condListHtml('failures', i18n('sim.challenge.4'), i18n('maker.challengeEditor.30'), parties)}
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
                    {title} <span className={'scn-n'}>{list.length}</span>
                </div>
                {'\n            '}
                <div className={'scn-dim scn-small'}>{hint}</div>
                {'\n            '}
                {HemiGameUI.joinViews(
                    list.map((g, i) => condRow(key, g, i)),
                    ''
                ) || (
                    <div className={'scn-empty'}>
                        {key === 'goals' ? i18n('maker.challengeEditor.38') : i18n('maker.challengeEditor.39')}
                    </div>
                )}
                {'\n            '}
                <div className={'scn-row'}>
                    <button type={'button'} className={'scn-btn'} data-add={String(key ?? '')}>
                        {'+ '}
                        {key === 'goals' ? i18n('sim.challenge.12') : i18n('sim.challenge.4')}{' '}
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
                className="scn-in"
                list="scnParties"
                data-p="party"
                defaultValue={String(p.party || '')}
                placeholder={i18n('maker.challengeEditor.40')}
                style={{ width: '150px' }}
            />
        );
        const opn = (
            <select className={'scn-in'} data-p={'op'}>
                {OPS.map(([v, l]) => (
                    <option value={String(v ?? '')} ref={(p.op || 'gte') === v ? HemiGameUI.preselect : undefined}>
                        {l}
                    </option>
                ))}
            </select>
        );
        const num = (
            <input className={'scn-in scn-num'} type={'number'} step={'any'} data-p={'n'} defaultValue={p.n ?? ''} />
        );
        let fields = '';
        const PV = window.HemiFeatureRules,
            pk = pvKey(k),
            pd = pk && PV && PV.COND[pk];
        if (pk)
            fields = pd ? (
                <>
                    {pd.fields.map((x) =>
                        x.t === 'party' ? (
                            party
                        ) : x.t === 'sel' ? (
                            <select className={'scn-in'} data-p={String(x.k ?? '')} aria-label={x.label}>
                                {x.opts.map(([v, l]) => (
                                    <option
                                        value={String(v ?? '')}
                                        ref={(p[x.k] || x.def) === v ? HemiGameUI.preselect : undefined}
                                    >
                                        {l}
                                    </option>
                                ))}
                            </select>
                        ) : (
                            <input
                                className={'scn-in'}
                                data-p={String(x.k ?? '')}
                                defaultValue={p[x.k] || ''}
                                placeholder={x.label}
                                style={{ width: '150px' }}
                            />
                        )
                    )}
                    {num}
                    {opn}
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
                                        value={String(v ?? '')}
                                        ref={(p.chamber || 'house') === v ? HemiGameUI.preselect : undefined}
                                    >
                                        {l}
                                    </option>
                                ))}
                            </select>
                            {num}
                            <label className={'scn-check'}>
                                <input type="checkbox" data-pb="share" defaultChecked={Boolean(p.share)} />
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
                                <input type="checkbox" data-pb="share" defaultChecked={Boolean(p.share !== false)} />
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
                                        value={String(v ?? '')}
                                        ref={(p.of || 'cabinet') === v ? HemiGameUI.preselect : undefined}
                                    >
                                        {l}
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
                                        value={String(v ?? '')}
                                        ref={(p.indicator || 'growth') === v ? HemiGameUI.preselect : undefined}
                                    >
                                        {l}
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
                            style={{ width: '130px' }}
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
                                        value={String(v ?? '')}
                                        ref={(p.is || 'banned') === v ? HemiGameUI.preselect : undefined}
                                    >
                                        {l}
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
                            style={{ width: '150px' }}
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
                                style={{ width: '120px' }}
                            />
                            {num}
                            {opn}
                        </>
                    );
                    break;
                default:
                    fields = (
                        <textarea
                            className="scn-in scn-code"
                            data-p="json"
                            rows="3"
                            spellCheck="false"
                            placeholder={'{ "party_seats": { "party": "ruling", "share": true, "gte": 50 } }'}
                        >
                            {p.json || JSON.stringify(g.condition || {}, null, 1)}
                        </textarea>
                    );
            }
        return (
            <div className={'scn-cond'} data-list={String(key ?? '')} data-i={String(i ?? '')}>
                {'\n            '}
                <div className={'scn-row'}>
                    <select className={'scn-in'} data-kind={''}>
                        {KINDS.map(([v, l]) => (
                            <option value={String(v ?? '')} ref={k === v ? HemiGameUI.preselect : undefined}>
                                {l}
                            </option>
                        ))}
                        {PV_KINDS.map(([title, list]) => (
                            <optgroup label={String(title ?? '')}>
                                {list.map(([v, l]) => (
                                    <option value={String(v ?? '')} ref={k === v ? HemiGameUI.preselect : undefined}>
                                        {l}
                                    </option>
                                ))}
                            </optgroup>
                        ))}
                        {pk && !pd ? (
                            <option value={String(k ?? '')} ref={HemiGameUI.preselect}>
                                {pk}
                            </option>
                        ) : (
                            ''
                        )}
                    </select>
                    {'\n                '}
                    <span className={'scn-grow'}></span>
                    <button data-ic={''} type={'button'} className={'scn-x'} data-up={''} title={i18n('sim.legis.7')}>
                        ↑
                    </button>
                    <button data-ic={''} type={'button'} className={'scn-x'} data-del={''} title={i18n('sim.coup.71')}>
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
                                <input type="checkbox" data-opt="" defaultChecked={Boolean(g.required === false)} />{' '}
                                {i18n('sim.main.24')}
                            </label>
                            <label className={'scn-check'}>
                                <input type="checkbox" data-hold="" defaultChecked={Boolean(g.hold)} />{' '}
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
                const obj = await Store.readFile(f, ['save']);
                S.start = { kind: 'save', name: f.name.replace(/\.(hemi|json)$/i, ''), state: obj };
                startInfo = summarize(obj);
                render();
                touch();
            } catch (err) {
                alertBox(i18n('maker.challengeEditor.46') + '\n' + err.message);
            }
        });
        body.querySelectorAll('[data-json]').forEach((ta) => {
            ta.oninput = () => {
                const k = ta.dataset.json,
                    err = body.querySelector(`[data-err="${k}"]`);
                try {
                    const v = Store.parseJson(ta.value || (k === 'variables' ? '{}' : '[]'));
                    if (k === 'variables' ? !v || typeof v !== 'object' || Array.isArray(v) : !Array.isArray(v))
                        throw new Error(
                            k === 'variables' ? i18n('maker.challengeEditor.47') : i18n('maker.challengeEditor.48')
                        );
                    S[k] = v;
                    delete drafts[k];
                    err.textContent = '';
                    touch();
                } catch (e2) {
                    err.textContent = i18n('maker.challengeEditor.49') + ' ' + e2.message;
                    drafts[k] = { text: ta.value, why: err.textContent };
                }
            };
        });
        $('scnExample').onclick = () => {
            if (hasDraft()) {
                showIssues();
                return;
            }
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
                fresh();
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
            return HemiCalendar.named(c.nationDateYear, c.nationDateMonth || 1, c.nationDateDay || 1, c.nationDateEra);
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
        saving = 0,
        saveFailed = false,
        saveTold = false;
    const hasDraft = () => Object.keys(drafts).length > 0;
    // 저장하지 못한 것이나 읽지 못한 JSON이 있으면 다른 제작물로 넘어가기 전에 묻는다
    const mayLeave = async () => (!saveFailed && !hasDraft()) || confirmBox(i18n('maker.content.leaveUnsaved'));
    function touch() {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(saveNow, 500);
    }
    async function saveNow() {
        clearTimeout(saveTimer);
        saveTimer = 0;
        saving++;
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
            saveFailed = false;
        } catch (e) {
            saveFailed = true;
            if (!saveTold) {
                saveTold = true;
                alertBox(i18n('maker.campaignEditor.377') + '\n' + ((e && e.message) || ''));
            }
        } finally {
            saving--;
        }
        refreshLibrary();
    }
    async function refreshLibrary() {
        const sel = $('scnLibrary');
        const all = (await dbTitles().catch(() => [])).sort((a, b) => b.updatedAt - a.updatedAt);
        HemiGameUI.surface(
            sel,
            <>
                <option value="" disabled>
                    {i18n('maker.challengeEditor.60')}
                    {all.length})
                </option>
                {all.map((it) => (
                    <option value={String(it.id ?? '')} ref={it.id === S.id ? HemiGameUI.preselect : undefined}>
                        {it.title}
                    </option>
                ))}
            </>
        );
    }
    async function openItem(it) {
        S = normalize(it.data) || blank();
        fresh();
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
        if (!out.variables || typeof out.variables !== 'object' || Array.isArray(out.variables)) out.variables = {};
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
    // 다른 챌린지를 열 때 — 앞 챌린지의 점검 결과 · 쓰던 JSON · 시작 요약을 비운다
    function fresh() {
        drafts = {};
        startInfo = null;
        closeIssues();
    }
    // ---- 점검 — 틀린 곳을 모아 보여 주고, 누르면 그 자리로 ----
    function issues() {
        const d = finalData();
        const place = (path) => {
            const [root, i] = path.split('.'),
                title = {
                    title: i18n('sim.history.110'),
                    start: i18n('sim.campaign.80'),
                    deadline: i18n('maker.challengeEditor.20'),
                    variables: i18n('maker.challengeEditor.25'),
                    goals: i18n('sim.challenge.12'),
                    failures: i18n('sim.challenge.4'),
                }[root];
            if (root === 'goals' || root === 'failures')
                return i == null ? title : `${title} ${+i + 1} › ${d[root][+i]?.text || ''}`;
            return title || HemiCampaignTools.describe(d, path);
        };
        return [
            ...Object.entries(drafts).map(([k, x]) => ({ path: k, level: 'error', message: x.why })),
            ...HemiCampaignTools.validateChallenge(d),
        ].map((x) => ({ ...x, where: place(x.path) }));
    }
    function showIssues() {
        HemiGameUI.issueList($('scnIssues'), {
            t: i18n,
            items: issues(),
            title: i18n('maker.content.checkChallenge'),
            note: i18n('maker.campaignEditor.107'),
            go: goToIssue,
            close: closeIssues,
        });
    }
    const closeIssues = () => HemiGameUI.issueList($('scnIssues'), { t: i18n, items: null });
    function goToIssue(path) {
        const [root, i] = path.split('.'),
            body = $('scnBody');
        const target =
            root === 'goals' || root === 'failures'
                ? body.querySelector(`.scn-cond[data-list="${root}"][data-i="${+i}"]`) ||
                  body.querySelector(`[data-add="${root}"]`)
                : root === 'start'
                  ? $('scnPreset') || $('scnSaveBtn')
                  : body.querySelector(`[data-f="${root}"], [data-json="${root}"]`);
        if (!target) return;
        const card = target.closest('.scn-cond') || target;
        card.scrollIntoView({ block: 'center' });
        card.classList.add('cpe-issue-target');
        setTimeout(() => card.classList.remove('cpe-issue-target'), 1600);
        const field = target.matches('.scn-cond') ? target.querySelector('.scn-fields input, .scn-fields select, .scn-fields textarea') : target;
        field?.focus({ preventScroll: true });
        // JSON 칸에서는 그 항목의 id가 적힌 곳을 골라 보여 준다
        const id = target.matches('[data-json]') && i != null && S[root]?.[+i]?.id;
        const at = id ? target.value.indexOf(`"id": ${JSON.stringify(id)}`) : -1;
        if (at >= 0) {
            target.setSelectionRange(at, at + JSON.stringify(id).length + 6);
            target.scrollTop = (target.scrollHeight * at) / target.value.length;
        }
    }
    async function exportFile() {
        await saveNow();
        const errors = issues().filter((x) => x.level === 'error');
        if (errors.length) {
            showIssues();
            const first = `${errors[0].where}: ${errors[0].message}`;
            if (!(await confirmBox(i18n('maker.content.exportErrors', { n: errors.length, first })))) return;
        }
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
            const raw = await Store.readFile(f, ['challenge']);
            const broken = HemiElection.contentFormat.structureIssues('challenge', raw);
            if (broken.length)
                throw Error(
                    broken
                        .slice(0, 5)
                        .map((x) => `${x.path}: ${Store.issueText(x)}`)
                        .join('\n')
                );
            await saveNow();
            if (!(await mayLeave())) return;
            const d = normalize(raw);
            const all = await dbTitles().catch(() => []);
            if (
                all.some((it) => it.id === d.id) &&
                !(await confirmBox(i18n('maker.challengeEditor.61', { title: d.title })))
            )
                d.id = uid('scn');
            S = d;
            fresh();
            render();
            loadStartInfo();
            await saveNow();
            const errors = issues().filter((x) => x.level === 'error');
            if (errors.length) {
                showIssues();
                alertBox(i18n('maker.content.openedWithErrors', { n: errors.length }));
            }
        } catch (e) {
            alertBox(i18n('maker.challengeEditor.62') + '\n' + e.message);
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
            showIssues();
            alertBox(i18n('maker.challengeEditor.64', { bad: bad.text || bad.id }));
            return;
        }
        const errors = issues().filter((x) => x.level === 'error');
        if (errors.length) {
            showIssues();
            alertBox(i18n('maker.campaignEditor.382') + ' ' + errors.slice(0, 8).map((x) => `${x.where}: ${x.message}`).join('\n- '));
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
        if (!(await mayLeave())) return;
        S = blank();
        fresh();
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
    $('scnCheck').onclick = showIssues;
    $('scnLibrary').onchange = async (e) => {
        const selected = e.target.value;
        await saveNow();
        if (!(await mayLeave())) {
            e.target.value = S.id;
            return;
        }
        const it = await dbGet(selected).catch(() => null);
        if (it) openItem(it);
    };
    document.querySelector('a.scn-back[href="maker.html"]')?.addEventListener('click', async (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        await saveNow();
        location.href = 'maker.html';
    });
    // 저장이 끝나지 않았거나 실패했거나 읽지 못한 JSON이 있으면 닫기 전에 묻는다
    window.addEventListener('beforeunload', (e) => {
        const busy = !!saveTimer || saving > 0;
        if (saveTimer) saveNow();
        if (busy || saveFailed || hasDraft()) {
            e.preventDefault();
            e.returnValue = '';
        }
    });
    Store.watch(
        KIND,
        () => S.id,
        () => !!saveTimer || hasDraft()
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
        issues,
        toCond,
        autoText,
    };
})();
