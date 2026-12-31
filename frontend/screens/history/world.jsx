// ===== 세계 › 진영 · 국가 순위 (js/history.js가 부른다) =====
// ctx.S(세이브에 담는 상태) · ctx.ui(고른 보기)는 불러올 때 통째로 바뀌므로 늘 ctx로 읽는다.
(function () {
    'use strict';
    (window.HemiHistoryParts ||= {}).world = (ctx) => {
        const { uid, el, dotHtml, nationName } = ctx;
        // ================= 세계 › 진영 =================
        //   S.blocs: [{ id, name, color, desc, ideologies:[{ id, name }] }] — 국가 순위의 국가마다 진영 · 하위 이념을 고른다
        function defaultBlocs() {
            const mk = (id, name, color, desc, ideos) => ({
                id,
                name,
                color,
                desc,
                ideologies: ideos.map((n) => ({ id: uid(), name: n })),
            });
            return [
                mk('west', i18n('sim.history.128'), '#3b82f6', i18n('sim.history.129'), [
                    i18n('sim.history.130'),
                    i18n('sim.auto.12'),
                    i18n('sim.history.131'),
                    i18n('sim.history.132'),
                ]),
                mk('east', i18n('sim.history.133'), '#dc2626', i18n('sim.history.134'), [
                    i18n('sim.history.135'),
                    i18n('sim.history.136'),
                    i18n('sim.history.137'),
                    i18n('sim.history.138'),
                ]),
                mk('nonaligned', i18n('sim.history.139'), '#a3a3a3', i18n('sim.history.140'), [
                    i18n('sim.history.141'),
                    i18n('sim.history.142'),
                    i18n('sim.history.143'),
                ]),
                mk('other', i18n('sim.history.144'), '#a16207', '', []),
            ];
        }
        const blocOf = (k) =>
            ctx.S.blocs.find((b) => b.id === k) || {
                id: '',
                name: i18n('sim.history.145'),
                color: '#777',
                ideologies: [],
            };
        const ideoOf = (b, id) => (b.ideologies || []).find((x) => x.id === id) || null;
        function briefDiplomacy(box, blocs) {
            const level = HemiPlay.depth('diplomacy');
            if (level === 'full') return false;
            const label = (v) => i18n('sim.groups.' + (v === 'neutral' ? 'neutralState' : v || 'inherit'));
            const relations = ['', 'neutral', 'ally', 'hostile', 'war', 'overlord', 'subject'];
            const rows = ranked().filter((r) => !r.self);
            HemiGameUI.surface(
                box,
                <div className="hist-card" data-brief-diplomacy={level}>
                    <h3>
                        {i18n('depth.diplomacy')} · {i18n('depth.' + level)}
                    </h3>
                    <p>{i18n('depth.diplomacy.' + level)}</p>
                    {blocs
                        ? ctx.S.blocs.map((b) => (
                              <p key={b.id}>
                                  <b>{b.name}</b> ·{' '}
                                  {ranked()
                                      .filter((r) => r.bloc === b.id)
                                      .map(rowName)
                                      .join(', ') || '—'}
                              </p>
                          ))
                        : rows.map((r) => (
                              <div
                                  key={r.id}
                                  style={{
                                      display: 'flex',
                                      gap: 10,
                                      justifyContent: 'space-between',
                                      alignItems: 'center',
                                      paddingBlock: 6,
                                  }}
                              >
                                  <b>{rowName(r)}</b>
                                  {level === 'auto' ? (
                                      <span>{label(r.relation)}</span>
                                  ) : (
                                      <select
                                          aria-label={rowName(r) + ' · ' + i18n('sim.groups.relation')}
                                          defaultValue={r.relation || ''}
                                          onChange={({ currentTarget: el }) => {
                                              r.relation = el.value;
                                              relationsChanged();
                                              renderRankBoard();
                                          }}
                                      >
                                          {relations.map((v) => (
                                              <option key={v} value={v}>
                                                  {label(v)}
                                              </option>
                                          ))}
                                      </select>
                                  )}
                              </div>
                          ))}
                </div>
            );
            return true;
        }
        HemiPlay.listen((id) => {
            if (id === 'depth_diplomacy') {
                renderRanking();
                renderBlocs();
            }
        });
        function renderBlocs() {
            const box = document.getElementById('contentBlocs');
            if (!box || briefDiplomacy(box, true)) return;
            const rows = ctx.S.ranking.rows;
            const total = Math.max(1, rows.length);
            const members = (b) => rows.filter((r) => r.bloc === b.id);
            const unassigned = rows.filter((r) => !ctx.S.blocs.some((b) => b.id === r.bloc));
            HemiGameUI.surface(
                box,
                <>
                    <div className={'hist-intro'}>{i18n('sim.history.146')}</div>
                    {'\n            '}
                    <div className={'hist-card'}>
                        {'\n                '}
                        <div className={'hist-card-head'}>
                            <b>{i18n('sim.history.147')}</b>
                            <span className={'hist-dim'}>{i18n('sim.history.148', { count: rows.length })}</span>
                        </div>
                        {'\n                '}
                        <div className={'hist-bloc-bar'}>
                            {ctx.S.blocs.map((b) => {
                                const n = members(b).length;
                                return n ? (
                                    <span
                                        style={{ width: `${(n / total) * 100}%`, background: String(b.color ?? '') }}
                                        title={String(b.name ?? '') + ' ' + i18n('sim.history.countries', { count: n })}
                                    ></span>
                                ) : (
                                    ''
                                );
                            })}
                            {unassigned.length ? (
                                <span
                                    style={{ width: `${(unassigned.length / total) * 100}%`, background: '#777' }}
                                    title={i18n('sim.history.unassignedTip', { count: unassigned.length })}
                                ></span>
                            ) : (
                                ''
                            )}
                        </div>
                        {'\n                '}
                        <div className={'hist-legend'}>
                            {ctx.S.blocs.map((b) => (
                                <span>
                                    {dotHtml(b.color)}
                                    {b.name} {members(b).length}
                                </span>
                            ))}
                            {unassigned.length ? (
                                <span>
                                    {dotHtml('#777')}
                                    {i18n('sim.history.145')} {unassigned.length}
                                </span>
                            ) : (
                                ''
                            )}
                        </div>
                        {'\n            '}
                    </div>
                    {'\n            '}
                    {ctx.S.blocs.map((b) => {
                        const ms = members(b)
                            .slice()
                            .sort((x, y) => (Number(y.score) || 0) - (Number(x.score) || 0));
                        return (
                            <div className={'hist-bloc'} style={{ '--bloc': String(b.color ?? '') }}>
                                {'\n                    '}
                                <div className={'hist-bloc-head'}>
                                    {'\n                        '}
                                    <input
                                        type={'color'}
                                        defaultValue={/^#[0-9a-f]{6}$/i.test(b.color) ? b.color : '#888888'}
                                        data-bc={b.id}
                                        title={i18n('sim.history.149')}
                                    />
                                    {'\n                        '}
                                    <input
                                        type={'text'}
                                        className={'hist-bloc-name'}
                                        defaultValue={b.name}
                                        data-bn={b.id}
                                        placeholder={i18n('sim.history.150')}
                                    />
                                    {'\n                        '}
                                    <button
                                        data-ic={''}
                                        type={'button'}
                                        className={'hist-x'}
                                        data-bdel={b.id}
                                        title={i18n('sim.history.151')}
                                    >
                                        ✕
                                    </button>
                                    {'\n                    '}
                                </div>
                                {'\n                    '}
                                <input
                                    type={'text'}
                                    className={'hist-bloc-desc'}
                                    defaultValue={b.desc || ''}
                                    data-bd={b.id}
                                    placeholder={i18n('sim.history.152')}
                                />
                                {'\n                    '}
                                <div className={'hist-sub-title'}>{i18n('sim.history.153')}</div>
                                {'\n                    '}
                                <div className={'hist-chips'}>
                                    {(b.ideologies || []).map((x) => (
                                        <span className={'hist-ichip'}>
                                            {x.name}{' '}
                                            <small>
                                                {rows.filter((r) => r.bloc === b.id && r.ideo === x.id).length || ''}
                                            </small>
                                            <button
                                                data-ic={''}
                                                type={'button'}
                                                data-idel={String(b.id ?? '') + '|' + String(x.id ?? '')}
                                                title={i18n('sim.history.60')}
                                            >
                                                ✕
                                            </button>
                                        </span>
                                    )) || <span className={'hist-dim'}>{i18n('sim.contentVote.16')}</span>}
                                </div>
                                {'\n                    '}
                                <div className={'hist-succ-row'}>
                                    <input type={'text'} placeholder={i18n('sim.history.154')} data-iadd={b.id} />
                                    <button type={'button'} className={'hist-btn'} data-iaddbtn={b.id}>
                                        {i18n('sim.contentTerritory.3')}
                                    </button>
                                </div>
                                {'\n                    '}
                                <div className={'hist-dim hist-small'}>
                                    {i18n('sim.history.155')}{' '}
                                    {ms.length
                                        ? ms.map((r) => String(rowName(r) ?? '')).join(', ')
                                        : i18n('sim.contentVote.16')}
                                </div>
                                {'\n                '}
                            </div>
                        );
                    })}
                    {'\n            '}
                    <div className={'hist-actions'}>
                        <button type={'button'} className={'hist-btn primary'} data-act={'addbloc'}>
                            {i18n('sim.history.156')}
                        </button>
                        <button type={'button'} className={'hist-btn'} data-act={'resetblocs'}>
                            {i18n('sim.history.157')}
                        </button>
                    </div>
                </>
            );
            const B = (id) => ctx.S.blocs.find((b) => b.id === id);
            box.querySelectorAll('[data-bc]').forEach((i) => {
                i.onchange = () => {
                    const b = B(i.dataset.bc);
                    if (b) {
                        b.color = i.value;
                        renderBlocs();
                        renderRanking();
                    }
                };
            });
            box.querySelectorAll('[data-bn]').forEach((i) => {
                i.onchange = () => {
                    const b = B(i.dataset.bn);
                    if (b) {
                        b.name = i.value.trim() || b.name;
                        renderBlocs();
                        renderRanking();
                    }
                };
            });
            box.querySelectorAll('[data-bd]').forEach((i) => {
                i.onchange = () => {
                    const b = B(i.dataset.bd);
                    if (b) b.desc = i.value.trim();
                };
            });
            box.querySelectorAll('[data-bdel]').forEach((btn) => {
                btn.onclick = () => {
                    const b = B(btn.dataset.bdel);
                    if (!b) return;
                    const n = members(b).length;
                    showCustomConfirm(
                        i18n('sim.history.159', {
                            name: b.name,
                            v: n ? '\n' + i18n('sim.history.158', { v: n }) : '',
                        }),
                        () => {
                            ctx.S.blocs = ctx.S.blocs.filter((x) => x !== b);
                            ctx.S.ranking.rows.forEach((r) => {
                                if (r.bloc === b.id) {
                                    r.bloc = '';
                                    if (r.self) r.defenseBloc = '';
                                    r.ideo = '';
                                }
                            });
                            relationsChanged();
                            renderBlocs();
                            renderRanking();
                        }
                    );
                };
            });
            const addIdeo = (id) => {
                const inp = box.querySelector(`[data-iadd="${CSS.escape(id)}"]`),
                    b = B(id);
                const name = inp ? inp.value.trim() : '';
                if (!b || !name) return;
                (b.ideologies = b.ideologies || []).push({ id: uid(), name });
                renderBlocs();
                renderRanking();
            };
            box.querySelectorAll('[data-iaddbtn]').forEach((btn) => {
                btn.onclick = () => addIdeo(btn.dataset.iaddbtn);
            });
            box.querySelectorAll('[data-iadd]').forEach((inp) => {
                inp.onkeydown = (e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        addIdeo(inp.dataset.iadd);
                    }
                };
            });
            box.querySelectorAll('[data-idel]').forEach((btn) => {
                btn.onclick = () => {
                    const [bid, iid] = btn.dataset.idel.split('|');
                    const b = B(bid);
                    if (!b) return;
                    b.ideologies = (b.ideologies || []).filter((x) => x.id !== iid);
                    ctx.S.ranking.rows.forEach((r) => {
                        if (r.bloc === bid && r.ideo === iid) r.ideo = '';
                    });
                    renderBlocs();
                    renderRanking();
                };
            });
            box.querySelector('[data-act="addbloc"]').onclick = () => {
                const palette = ['#8b5cf6', '#10b981', '#f59e0b', '#ec4899', '#14b8a6', '#6366f1'];
                ctx.S.blocs.push({
                    id: uid(),
                    name: i18n('sim.history.160', { blocs: ctx.S.blocs.length + 1 }),
                    color: palette[ctx.S.blocs.length % palette.length],
                    desc: '',
                    ideologies: [],
                });
                renderBlocs();
                renderRanking();
            };
            box.querySelector('[data-act="resetblocs"]').onclick = () =>
                showCustomConfirm(i18n('sim.history.161'), () => {
                    ctx.S.blocs = defaultBlocs();
                    ctx.S.ranking.rows.forEach((r) => {
                        if (!ctx.S.blocs.some((b) => b.id === r.bloc)) r.bloc = '';
                        r.ideo = '';
                    });
                    renderBlocs();
                    renderRanking();
                });
        }

        // ================= 세계 › 국가 순위 — 냉전 국가 순위 (꾸밈용) =================
        // selfName: 우리나라 이름 — 목록에 있는 나라(예: 서독 튜토리얼의 "독일연방공화국")면 그 줄을 우리나라 줄이 대신한다 (같은 나라가 두 번 나오지 않게)
        // (처음 읽힐 때 fresh()가 이름 없이 부르므로, 이름이 있을 때만 아래쪽 FLAG_BY_NAME을 쓴다)
        function defaultRanking(selfName) {
            const rows = [
                [i18n('sim.history.162'), '🇺🇸', 'west', 100],
                [i18n('sim.history.163'), '☭', 'east', 96],
                [i18n('sim.history.164'), '🇩🇪', 'west', 74],
                [i18n('sim.history.165'), '🇯🇵', 'west', 72],
                [i18n('sim.history.166'), '🇬🇧', 'west', 70],
                [i18n('sim.history.167'), '🇫🇷', 'west', 68],
                [i18n('sim.history.168'), '🇨🇳', 'east', 62],
                [i18n('sim.history.169'), '⚒', 'east', 52],
                [i18n('sim.history.170'), '🇮🇳', 'nonaligned', 46],
                [i18n('sim.history.171'), '★', 'nonaligned', 40],
            ].map(([name, flag, bloc, score]) => ({
                id: uid(),
                name,
                flag,
                flagKey: '',
                flagImg: '',
                bloc,
                ideo: '',
                score,
                prevRank: null,
                self: false,
            }));
            const selfKey = selfName ? FLAG_BY_NAME[selfName] : null;
            const twin = selfKey ? rows.find((r) => FLAG_BY_NAME[r.name] === selfKey) : null;
            if (twin) rows.splice(rows.indexOf(twin), 1);
            rows.push({
                id: uid(),
                name: '',
                flag: '',
                bloc: twin ? twin.bloc : 'west',
                score: twin ? twin.score : 50,
                prevRank: null,
                self: true,
            });
            return { title: i18n('sim.history.172'), rows };
        }
        const rowName = (r) => (r.self ? nationName() || i18n('sim.history.173') : r.name);
        const ranked = () => ctx.S.ranking.rows.slice().sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0));
        // 기본 국기 — 간단히 그린 SVG (이모지 국기는 Windows에서 글자로만 보여서). 직접 올린 그림(flagImg)이 있으면 그쪽을 쓴다
        const star = (cx, cy, r, fill, rot = -90) => (
            <polygon
                fill={String(fill ?? '')}
                points={Array.from({ length: 10 }, (_, i) => {
                    const a = ((rot + i * 36) * Math.PI) / 180,
                        rr = i % 2 ? r * 0.4 : r;
                    return `${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`;
                }).join(' ')}
            ></polygon>
        );
        const hband = (cols) =>
            cols.map((c, i) => (
                <rect
                    y={(i * 20) / cols.length}
                    width={'30'}
                    height={20 / cols.length + 0.05}
                    fill={String(c ?? '')}
                ></rect>
            ));
        const vband = (cols) =>
            cols.map((c, i) => <rect x={i * 10} width={'10.05'} height={'20'} fill={String(c ?? '')}></rect>);
        const FLAG_SVG = {
            us: () => (
                <>
                    {HemiGameUI.joinViews(
                        Array.from({ length: 13 }, (_, i) => (
                            <rect
                                y={(i * 20) / 13}
                                width={'30'}
                                height={20 / 13 + 0.05}
                                fill={i % 2 ? '#fff' : '#b22234'}
                            ></rect>
                        )),
                        ''
                    )}
                    <rect width={'12'} height={'10.77'} fill={'#3c3b6e'}></rect>
                    {HemiGameUI.joinViews(
                        Array.from({ length: 20 }, (_, i) => (
                            <circle
                                cx={1.2 + (i % 5) * 2.4 + (Math.floor(i / 5) % 2) * 1.2}
                                cy={1.3 + Math.floor(i / 5) * 2.6}
                                r={'.45'}
                                fill={'#fff'}
                            ></circle>
                        )),
                        ''
                    )}
                </>
            ),
            su: () => (
                <>
                    <rect width={'30'} height={'20'} fill={'#cc0000'}></rect>
                    {star(5.5, 2.6, 1.1, 'none')}
                    <polygon
                        points="5.5,1.4 5.85,2.3 6.8,2.3 6.05,2.85 6.35,3.75 5.5,3.2 4.65,3.75 4.95,2.85 4.2,2.3 5.15,2.3"
                        fill="none"
                        stroke="#ffd700"
                        strokeWidth=".3"
                    ></polygon>
                    <path
                        d={'M4.2 7.6 A2.2 2.2 0 1 0 7.4 4.6'}
                        fill={'none'}
                        stroke={'#ffd700'}
                        strokeWidth={'.8'}
                    ></path>
                    <path d={'M4 4.6 L7.6 8.2'} stroke={'#ffd700'} strokeWidth={'.8'}></path>
                    <rect x="3.4" y="4" width="1.6" height=".8" fill="#ffd700" transform="rotate(45 4.2 4.4)"></rect>
                </>
            ),
            de: () => hband(['#000', '#dd0000', '#ffce00']),
            jp: () => (
                <>
                    <rect width={'30'} height={'20'} fill={'#fff'}></rect>
                    <circle cx={'15'} cy={'10'} r={'6'} fill={'#bc002d'}></circle>
                </>
            ),
            gb: () => (
                <>
                    <rect width={'30'} height={'20'} fill={'#012169'}></rect>
                    <path d={'M0 0 L30 20 M30 0 L0 20'} stroke={'#fff'} strokeWidth={'4'}></path>
                    <path d={'M0 0 L30 20 M30 0 L0 20'} stroke={'#c8102e'} strokeWidth={'1.4'}></path>
                    <path d={'M15 0 V20 M0 10 H30'} stroke={'#fff'} strokeWidth={'6'}></path>
                    <path d={'M15 0 V20 M0 10 H30'} stroke={'#c8102e'} strokeWidth={'3.4'}></path>
                </>
            ),
            fr: () => vband(['#002395', '#fff', '#ed2939']),
            cn: () => (
                <>
                    <rect width={'30'} height={'20'} fill={'#de2910'}></rect>
                    {star(5, 5, 3, '#ffde00')}
                    {star(10, 2, 1, '#ffde00', -60)}
                    {star(12, 4, 1, '#ffde00', -75)}
                    {star(12, 7, 1, '#ffde00', -100)}
                    {star(10, 9, 1, '#ffde00', -120)}
                </>
            ),
            dd: () => (
                <>
                    {hband(['#000', '#dd0000', '#ffce00'])}
                    <circle
                        cx={'15'}
                        cy={'10'}
                        r={'3.6'}
                        fill={'#ffce00'}
                        stroke={'#7a4b00'}
                        strokeWidth={'.4'}
                    ></circle>
                    <path
                        d={'M13.2 10.6 L15 8 L16.8 10.6 M15 8 V12'}
                        stroke={'#000'}
                        strokeWidth={'.7'}
                        fill={'none'}
                    ></path>
                </>
            ),
            in: () => (
                <>
                    {hband(['#ff9933', '#fff', '#138808'])}
                    <circle cx={'15'} cy={'10'} r={'2.3'} fill={'none'} stroke={'#000080'} strokeWidth={'.5'}></circle>
                    <circle cx={'15'} cy={'10'} r={'.5'} fill={'#000080'}></circle>
                </>
            ),
            yu: () => (
                <>
                    {hband(['#003893', '#fff', '#de0000'])}
                    {star(15, 10, 4.6, '#fcd116')}
                    {star(15, 10, 4, '#de0000')}
                </>
            ),
        };
        const FLAG_BY_NAME = {
            미합중국: 'us',
            미국: 'us',
            '소비에트 연방': 'su',
            소련: 'su',
            서독: 'de',
            독일: 'de',
            독일연방공화국: 'de',
            'West Germany': 'de',
            'Federal Republic of Germany': 'de',
            일본: 'jp',
            영국: 'gb',
            프랑스: 'fr',
            중화인민공화국: 'cn',
            중국: 'cn',
            동독: 'dd',
            인도: 'in',
            유고슬라비아: 'yu',
        };
        const serializeSvg = (view) => new XMLSerializer().serializeToString(HemiGameUI.nativeNodes(view, true));
        const flagCache = {};
        const builtinFlag = (key) => {
            if (!FLAG_SVG[key]) return '';
            if (!flagCache[key])
                flagCache[key] =
                    'data:image/svg+xml;charset=utf-8,' +
                    encodeURIComponent(
                        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20" width="30" height="20">${serializeSvg(FLAG_SVG[key]())}</svg>`
                    );
            return flagCache[key];
        };
        function flagSrc(r) {
            if (r.self) return (typeof simState.nationFlag !== 'undefined' && simState.nationFlag) || '';
            return r.flagImg || builtinFlag(r.flagKey || FLAG_BY_NAME[String(r.name || '').trim()]);
        }
        function flagHtml(r) {
            const src = flagSrc(r);
            if (src) return <img className={'hist-rk-flagimg'} src={src} alt={''} />;
            return <span className={'hist-rk-flag'}>{r.flag || '🏳'}</span>;
        }
        // 올린 그림은 90×60 안으로 줄여 저장 (세이브가 커지지 않게)
        function shrinkImage(file, done) {
            const rd = new FileReader();
            rd.onload = (ev) => {
                const img = new Image();
                img.onload = () => {
                    const k = Math.min(1, 90 / img.width, 60 / img.height);
                    const c = document.createElement('canvas');
                    c.width = Math.max(1, Math.round(img.width * k));
                    c.height = Math.max(1, Math.round(img.height * k));
                    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                    try {
                        done(c.toDataURL('image/png'));
                    } catch (e) {
                        done(ev.target.result);
                    }
                };
                img.onerror = () => done(ev.target.result);
                img.src = ev.target.result;
            };
            rd.readAsDataURL(file);
        }
        // 오른쪽 시각 화면 "국가 순위" 탭 — 보는 화면 (꾸밈용 순위표)
        function renderRankBoard() {
            const wrap = document.getElementById('histRankWrap');
            if (!wrap) return;
            const list = ranked();
            const counts = ctx.S.blocs.map((b) => [b, ctx.S.ranking.rows.filter((r) => r.bloc === b.id).length]);
            const title = document.getElementById('histRankTitle');
            if (title) title.textContent = ctx.S.ranking.title || i18n('sim.history.172');
            HemiGameUI.surface(
                wrap,
                list.length ? (
                    <div className={'hist-rk'}>
                        {'\n                '}
                        <div className={'hist-rk-title'}>{ctx.S.ranking.title || i18n('sim.history.172')}</div>
                        {'\n                '}
                        <div className={'hist-rk-blocs'}>
                            {counts.map(([b, n]) =>
                                n ? (
                                    <span>
                                        <i style={{ background: String(b.color ?? '') }}></i>
                                        {b.name} {n}
                                    </span>
                                ) : (
                                    ''
                                )
                            )}
                        </div>
                        {'\n                '}
                        {list.map((r, i) => {
                            const rank = i + 1,
                                b = blocOf(r.bloc);
                            const mv = r.prevRank ? r.prevRank - rank : 0;
                            const ideo = ideoOf(b, r.ideo);
                            return (
                                <div
                                    className={'hist-rk-row' + (r.self ? ' self' : '')}
                                    style={{ '--bloc': String(b.color ?? '') }}
                                    title={String(b.name ?? '') + (ideo ? ' · ' + String(ideo.name ?? '') : '')}
                                >
                                    {'\n                        '}
                                    <span className={'hist-rk-no'}>{rank}</span>
                                    {flagHtml(r)}
                                    {'\n                        '}
                                    <span className={'hist-rk-name'}>
                                        {rowName(r)}
                                        {ideo ? <small className={'hist-rk-ideo'}>{ideo.name}</small> : ''}
                                    </span>
                                    {'\n                        '}
                                    <span className={'hist-rk-bar'}>
                                        <span
                                            style={{ width: `${Math.max(2, Math.min(100, Number(r.score) || 0))}%` }}
                                        ></span>
                                    </span>
                                    {'\n                        '}
                                    <span className={'hist-rk-score'}>{Number(r.score) || 0}</span>
                                    {'\n                        '}
                                    <span className={'hist-rk-mv ' + (mv > 0 ? 'up' : mv < 0 ? 'down' : '')}>
                                        {mv > 0 ? '▲' + mv : mv < 0 ? '▼' + -mv : r.prevRank ? '–' : ''}
                                    </span>
                                    {'\n                    '}
                                </div>
                            );
                        })}
                        {'\n            '}
                    </div>
                ) : (
                    <div className={'hist-empty'}>
                        <div className={'hist-empty-icon'}>🌐</div>
                        {i18n('sim.history.174')}
                        <br />
                        {i18n('sim.history.175')}
                    </div>
                )
            );
        }
        function showRankTab() {
            const btn = document.getElementById('dispTabRanking');
            if (btn) btn.style.display = '';
            try {
                switchDispTab('ranking');
            } catch (e) {
                /* 시각 화면 없음 */
            }
            renderRankBoard();
        }
        // 왼쪽 세계 › 국가 순위 — 고치는 화면. 입력하는 동안은 오른쪽 순위표만 바로 다시 그리고,
        // 왼쪽 목록은 입력을 마쳤을 때(또는 ± 연타가 멈췄을 때) 순위대로 다시 줄 세운다 (쓰는 중에 줄이 움직이지 않게)
        let rankResort = 0;
        function relationsChanged() {
            window.HemiKit?.mods.links?.api?.syncRelations?.();
            if (typeof noteStateTouched === 'function') noteStateTouched();
        }
        function renderRanking() {
            const box = document.getElementById('contentRanking');
            renderRankBoard();
            if (!box) return;
            clearTimeout(rankResort);
            if (briefDiplomacy(box, false)) return;
            const list = ranked();
            const blocOpts = (r) => (
                <>
                    {ctx.S.blocs.map((b) => (
                        <option value={String(b.id ?? '')} ref={r.bloc === b.id ? HemiGameUI.preselect : undefined}>
                            {b.name}
                        </option>
                    ))}
                    <option value="" ref={!ctx.S.blocs.some((b) => b.id === r.bloc) ? HemiGameUI.preselect : undefined}>
                        {i18n('sim.history.145')}
                    </option>
                </>
            );
            const ideoOpts = (r) => (
                <>
                    <option value={''}>{i18n('sim.history.176')}</option>
                    {blocOf(r.bloc).ideologies.map((x) => (
                        <option value={String(x.id ?? '')} ref={r.ideo === x.id ? HemiGameUI.preselect : undefined}>
                            {x.name}
                        </option>
                    ))}
                </>
            );
            HemiGameUI.surface(
                box,
                <>
                    <div className={'hist-intro'}>{i18n('sim.history.177')}</div>
                    {'\n            '}
                    <div className={'hist-card hist-re-head'}>
                        {'\n                '}
                        <div className={'hist-field'}>
                            <span>{i18n('sim.history.110')}</span>
                            <input
                                type={'text'}
                                data-rt={'title'}
                                defaultValue={ctx.S.ranking.title}
                                placeholder={i18n('sim.history.172')}
                            />
                        </div>
                        {'\n                '}
                        <div className={'hist-actions'}>
                            {'\n                    '}
                            <button type={'button'} className={'hist-btn primary'} data-act={'addrow'}>
                                {i18n('sim.history.179')}
                            </button>
                            {'\n                    '}
                            <button
                                type={'button'}
                                className={'hist-btn'}
                                data-act={'mark'}
                                title={i18n('sim.history.178')}
                            >
                                {i18n('sim.history.180')}
                            </button>
                            {'\n                    '}
                            <button type={'button'} className={'hist-btn'} data-act={'showrank'}>
                                {i18n('sim.history.53')}
                            </button>
                            {'\n                    '}
                            <button type={'button'} className={'hist-btn'} data-act={'reset'}>
                                {i18n('sim.history.181')}
                            </button>
                            {'\n                '}
                        </div>
                        {'\n            '}
                    </div>
                    {'\n            '}
                    <div className={'hist-re-hint'}>{i18n('sim.history.182')}</div>
                    {'\n            '}
                    <div className={'hist-re-list'}>
                        {'\n            '}
                        {list.map((r, i) => {
                            const b = blocOf(r.bloc);
                            return (
                                <div
                                    className={'hist-re-row' + (r.self ? ' self' : '')}
                                    style={{ '--bloc': String(b.color ?? '') }}
                                    data-row={r.id}
                                >
                                    {'\n                    '}
                                    <span className={'hist-re-no'}>{i + 1}</span>
                                    {'\n                    '}
                                    {r.self ? (
                                        <span className={'hist-re-flag self'} title={i18n('sim.history.183')}>
                                            {flagHtml(r)}
                                        </span>
                                    ) : (
                                        <label className={'hist-re-flag'} title={i18n('sim.history.184')}>
                                            {flagHtml(r)}
                                            <input type="file" accept="image/*" data-rflag={r.id} hidden />
                                            {r.flagImg ? (
                                                <button
                                                    data-ic={''}
                                                    type={'button'}
                                                    className={'hist-re-unflag'}
                                                    data-unflag={r.id}
                                                    title={i18n('sim.history.185')}
                                                >
                                                    ✕
                                                </button>
                                            ) : (
                                                ''
                                            )}
                                        </label>
                                    )}
                                    {'\n                    '}
                                    <input
                                        type="text"
                                        className="hist-re-name"
                                        data-rf="name"
                                        data-id={r.id}
                                        defaultValue={String((r.self ? rowName(r) : r.name) ?? '')}
                                        disabled={Boolean(r.self)}
                                        title={r.self ? i18n('sim.history.186') : undefined}
                                        placeholder={!r.self ? i18n('sim.history.187') : undefined}
                                    />
                                    {'\n                    '}
                                    <span className={'hist-re-score'}>
                                        <button
                                            data-ic={''}
                                            type={'button'}
                                            data-step={'-1'}
                                            data-id={r.id}
                                            title={i18n('sim.history.188')}
                                        >
                                            ➖
                                        </button>
                                        <input
                                            type={'number'}
                                            data-rf={'score'}
                                            data-id={r.id}
                                            defaultValue={Number(r.score) || 0}
                                            min={'0'}
                                            max={'999'}
                                        />
                                        <button
                                            data-ic={''}
                                            type={'button'}
                                            data-step={'1'}
                                            data-id={r.id}
                                            title={i18n('sim.history.189')}
                                        >
                                            ➕
                                        </button>
                                    </span>
                                    {'\n                    '}
                                    {r.self ? (
                                        <span className={'hist-re-me'} title={i18n('sim.history.190')}>
                                            ★
                                        </span>
                                    ) : (
                                        <button
                                            data-ic={''}
                                            type={'button'}
                                            className={'hist-x'}
                                            data-rdel={r.id}
                                            title={i18n('sim.history.60')}
                                        >
                                            ✕
                                        </button>
                                    )}
                                    {'\n                    '}
                                    <span className={'hist-re-meta'}>
                                        {'\n                        '}
                                        <select data-rf={'bloc'} data-id={r.id} title={i18n('sim.history.191')}>
                                            {blocOpts(r)}
                                        </select>
                                        {'\n                        '}
                                        <select
                                            data-rf="ideo"
                                            data-id={r.id}
                                            title={i18n('sim.history.153')}
                                            disabled={!b.ideologies.length}
                                        >
                                            {ideoOpts(r)}
                                        </select>
                                        {r.self ? (
                                            <>
                                                <label>
                                                    <input
                                                        type="checkbox"
                                                        data-rf="defenseBloc"
                                                        data-id={r.id}
                                                        disabled={!r.bloc}
                                                        defaultChecked={!!r.bloc && r.defenseBloc === r.bloc}
                                                        key={String(r.id) + ':' + r.bloc}
                                                    />
                                                    {i18n('sim.groups.pact')}
                                                </label>
                                                <label>
                                                    {i18n('sim.groups.members')}
                                                    <input
                                                        type="text"
                                                        data-rf="memberships"
                                                        data-id={r.id}
                                                        defaultValue={r.memberships || ''}
                                                        key={r.id}
                                                        placeholder={i18n('sim.groups.separate')}
                                                        style={{ width: '100%' }}
                                                    />
                                                </label>
                                            </>
                                        ) : (
                                            <>
                                                <select
                                                    data-rf="relation"
                                                    data-id={r.id}
                                                    key={r.id + ':' + (r.relation || '')}
                                                    aria-label={rowName(r) + ' · ' + i18n('sim.groups.relation')}
                                                    defaultValue={r.relation || ''}
                                                >
                                                    {[
                                                        '',
                                                        'neutral',
                                                        'ally',
                                                        'hostile',
                                                        'war',
                                                        'overlord',
                                                        'subject',
                                                    ].map((value) => (
                                                        <option key={value} value={value}>
                                                            {i18n(
                                                                'sim.groups.' +
                                                                    (value === 'neutral'
                                                                        ? 'neutralState'
                                                                        : value || 'inherit')
                                                            )}
                                                        </option>
                                                    ))}
                                                </select>
                                                <label>
                                                    <input
                                                        type="checkbox"
                                                        data-id={r.id}
                                                        data-rf="investor"
                                                        key={r.id}
                                                        defaultChecked={r.investor === true}
                                                    />
                                                    {i18n('sim.groups.investor')}
                                                </label>
                                            </>
                                        )}
                                        {'\n                    '}
                                    </span>
                                    {'\n                '}
                                </div>
                            );
                        })}
                        {'\n            '}
                    </div>
                </>
            );
            const at = (id) => ctx.S.ranking.rows.find((x) => String(x.id) === String(id));
            const resortSoon = () => {
                clearTimeout(rankResort);
                rankResort = setTimeout(renderRanking, 900);
            };
            box.querySelectorAll('[data-rf]').forEach((i) => {
                const f = i.dataset.rf;
                const apply = () => {
                    const r = at(i.dataset.id);
                    if (!r) return false;
                    if (f === 'name' && !r.flagKey && FLAG_BY_NAME[r.name]) r.flagKey = FLAG_BY_NAME[r.name]; // 이름을 바꿔도 기본 국기는 그대로
                    if (f === 'investor') r.investor = i.checked;
                    else if (f === 'defenseBloc') r.defenseBloc = i.checked ? r.bloc : '';
                    else r[f] = f === 'score' ? Math.max(0, Math.min(999, Number(i.value) || 0)) : i.value.trim();
                    return r;
                };
                // 이름 · 점수는 치는 대로 오른쪽 순위표에 반영
                if (f === 'name' || f === 'score')
                    i.oninput = () => {
                        if (apply()) renderRankBoard();
                    };
                i.onchange = () => {
                    const r = apply();
                    if (!r) return;
                    if (f === 'bloc') {
                        r.ideo = '';
                        if (r.self) r.defenseBloc = '';
                    }
                    if (['relation', 'investor', 'defenseBloc', 'memberships', 'bloc'].includes(f)) relationsChanged();
                    renderRanking();
                    if (f === 'bloc') renderBlocs();
                };
            });
            box.querySelectorAll('[data-step]').forEach((b) => {
                b.onclick = () => {
                    const r = at(b.dataset.id);
                    if (!r) return;
                    r.score = Math.max(0, Math.min(999, (Number(r.score) || 0) + Number(b.dataset.step)));
                    const inp = box.querySelector(`input[data-rf="score"][data-id="${r.id}"]`);
                    if (inp) inp.value = r.score;
                    renderRankBoard();
                    resortSoon();
                };
            });
            box.querySelectorAll('[data-rflag]').forEach((i) => {
                i.onchange = () => {
                    const f = i.files && i.files[0];
                    const r = at(i.dataset.rflag);
                    if (!f || !r) return;
                    shrinkImage(f, (url) => {
                        r.flagImg = url;
                        renderRanking();
                    });
                };
            });
            box.querySelectorAll('[data-unflag]').forEach((b) => {
                b.onclick = (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const r = at(b.dataset.unflag);
                    if (r) {
                        r.flagImg = '';
                        renderRanking();
                    }
                };
            });
            const titleIn = box.querySelector('[data-rt="title"]');
            titleIn.oninput = () => {
                ctx.S.ranking.title = titleIn.value.trim();
                renderRankBoard();
            };
            box.querySelectorAll('[data-rdel]').forEach((b) => {
                b.onclick = () => {
                    const r = at(b.dataset.rdel);
                    if (!r) return;
                    // 영토 직접 수정이 잠긴 시나리오에서는 국가를 지워 영토를 미배정으로 만드는 길도 막는다 (js/campaign.js lockReason)
                    const locked =
                        window.HemiCampaign &&
                        window.HemiCampaign.lockReason &&
                        window.HemiCampaign.lockReason('worldMap');
                    if (
                        locked &&
                        !r.self &&
                        window.HemiWorldMap &&
                        window.HemiWorldMap.state &&
                        Object.values(window.HemiWorldMap.state.owners).includes(String(r.id))
                    ) {
                        showCustomAlert(locked + ('\n' + i18n('sim.history.192')));
                        return;
                    }
                    showCustomConfirm(i18n('sim.history.193', { r: rowName(r) }), () => {
                        ctx.S.ranking.rows = ctx.S.ranking.rows.filter((x) => x.id !== r.id);
                        relationsChanged();
                        renderRanking();
                        renderBlocs();
                    });
                };
            });
            box.querySelector('[data-act="addrow"]').onclick = () => {
                const r = {
                    id: uid(),
                    name: i18n('sim.history.194'),
                    flag: '🏳',
                    flagKey: '',
                    flagImg: '',
                    bloc: (ctx.S.blocs[ctx.S.blocs.length - 1] || {}).id || '',
                    ideo: '',
                    score: 30,
                    prevRank: null,
                    self: false,
                };
                ctx.S.ranking.rows.push(r);
                renderRanking();
                renderBlocs();
                const inp = box.querySelector(`input[data-rf="name"][data-id="${r.id}"]`);
                if (inp) {
                    inp.focus();
                    inp.select();
                    inp.scrollIntoView({ block: 'nearest' });
                }
            };
            box.querySelector('[data-act="mark"]').onclick = () => {
                ranked().forEach((r, i) => {
                    r.prevRank = i + 1;
                });
                renderRanking();
            };
            box.querySelector('[data-act="showrank"]').onclick = showRankTab;
            box.querySelector('[data-act="reset"]').onclick = () =>
                showCustomConfirm(i18n('sim.history.195'), () => {
                    ctx.S.ranking = defaultRanking(nationName());
                    relationsChanged();
                    renderRanking();
                    renderBlocs();
                });
        }
        return {
            defaultBlocs,
            defaultRanking,
            renderRanking,
            showRankTab,
            renderBlocs,
            renderRankBoard,
            serializeSvg,
            ranked,
            blocOf,
            ideoOf,
            flagSrc,
            rowName,
        };
    };
})();
