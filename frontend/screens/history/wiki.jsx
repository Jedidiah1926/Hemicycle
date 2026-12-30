// ===== 의회 › 위키 틀 — 원내 · 원외 구성 틀과 위키 문법 (js/history.js가 부른다) =====
// ctx.S(세이브에 담는 상태) · ctx.ui(고른 보기)는 불러올 때 통째로 바뀌므로 늘 ctx로 읽는다.
(function () {
    'use strict';
    (window.HemiHistoryParts ||= {}).wiki = (ctx) => {
        const { chambers, seatsOf, el, nationName, chName, isGovParty } = ctx;
        // ================= 위키식 의회 틀 =================
        function hemicycleImage(ch, size = 240) {
            const dots = (typeof localState.dotCache !== 'undefined' && localState.dotCache[ch]) || [];
            const real = dots.filter((d) => d.partyName !== 'Vacant' || true);
            if (!real.length) return '';
            const xs = real.map((d) => d.x),
                ys = real.map((d) => d.y),
                r = real[0].r;
            const minX = Math.min(...xs) - r,
                maxX = Math.max(...xs) + r,
                minY = Math.min(...ys) - r,
                maxY = Math.max(...ys) + r;
            const k = size / (maxX - minX);
            const c = document.createElement('canvas');
            const dpr = 2;
            c.width = size * dpr;
            c.height = Math.ceil((maxY - minY) * k * dpr);
            const ctx = c.getContext('2d');
            ctx.scale(dpr, dpr);
            real.forEach((d) => {
                ctx.beginPath();
                ctx.arc((d.x - minX) * k, (d.y - minY) * k, Math.max(0.6, r * k * 0.92), 0, Math.PI * 2);
                ctx.fillStyle = d.partyName === 'Vacant' ? '#d0d0d0' : d.color;
                ctx.fill();
            });
            try {
                return c.toDataURL('image/png');
            } catch (e) {
                return '';
            }
        }
        const IND_ID = 9999;
        // 틀에 담을 의회: 'house' · 'senate' · 'third' 하나, 또는 'both'(상원 | 하원 의석을 한 칸에 나란히 — 예: 참의원 | 중의원)
        const wikiModes = () => {
            const chs = chambers();
            return chs.includes('senate') ? [...chs, 'both'] : chs;
        };
        const wikiChs = (mode) => (mode === 'both' ? ['senate', 'house'] : [mode]);
        function pmName() {
            try {
                const r = pmAutoSource();
                if (r && r.name) return r.name;
            } catch (e) {
                /* main.js 없음 */
            }
            try {
                return (simState.pm && simState.pm.name) || '';
            } catch (e) {
                return '';
            }
        }
        function wikiData(mode) {
            const chs = wikiChs(mode);
            const main = chs[chs.length - 1]; // 정렬 · 교섭단체 기준이 되는 원 (양원이면 하원)
            const seats = (p) => chs.map((ch) => seatsOf(p, ch));
            const tot = (p) => seats(p).reduce((a, b) => a + b, 0);
            const ps = simState.parties
                .filter((p) => tot(p) > 0 && p.status !== 'dissolved')
                .sort((a, b) => seatsOf(b, main) - seatsOf(a, main) || tot(b) - tot(a));
            const ind = ps.filter((p) => p.ideologyId === IND_ID);
            const min = Math.max(0, Number(ctx.S.wiki.groupMin) || 0);
            // 공동교섭단체(1.6.9 — js/politics.js)를 이뤄 기준을 넘긴 정당은 비교섭단체가 아니다
            const jointOf = (pid) => (window.HemiJointGroups ? window.HemiJointGroups.groupOf(pid, main) : null);
            const minor = ps.filter(
                (p) => p.ideologyId !== IND_ID && min > 0 && seatsOf(p, main) < min && !jointOf(p.id)
            );
            const named = ps.filter((p) => p.ideologyId !== IND_ID && !minor.includes(p));
            const quotaOf = (ch) => {
                const el = document.getElementById(
                    ch === 'senate' ? 'senateTotal' : ch === 'third' ? 'thirdTotal' : 'houseTotal'
                );
                return el ? parseInt(el.value, 10) || 0 : 0;
            };
            const pmn = pmName();
            const start = (ctx.S.wiki.termStart || '').trim(),
                end = (ctx.S.wiki.termEnd || '').trim();
            return {
                mode,
                chs,
                main,
                seats,
                title:
                    (ctx.S.wiki.title || '').trim() ||
                    [nationName(), mode === 'both' ? i18n('sim.mainContentHelp.1') : chName(mode)]
                        .filter(Boolean)
                        .join(' '),
                govName: (ctx.S.wiki.govName || '').trim() || (pmn ? i18n('sim.history.72', { pmn }) : ''),
                period: start || end ? `(${start}${start ? ' ' : ''}~ ${end || i18n('sim.history.73')})` : '',
                gov: named.filter(isGovParty),
                opp: named.filter((p) => !isGovParty(p)),
                minor,
                ind,
                totals: chs.map((ch) => ps.reduce((a, p) => a + seatsOf(p, ch), 0)),
                quotas: chs.map(quotaOf),
                emblem:
                    (typeof simState.chamberLogos !== 'undefined' && simState.chamberLogos[main]) ||
                    (typeof simState.nationFlag !== 'undefined' && simState.nationFlag) ||
                    '',
            };
        }
        // 글자색: 바탕이 밝으면 검정, 어두우면 흰색
        function fgFor(hex) {
            const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
            if (!m) return '#fff';
            const n = parseInt(m[1], 16),
                r = n >> 16,
                g = (n >> 8) & 255,
                bl = n & 255;
            return 0.299 * r + 0.587 * g + 0.114 * bl > 165 ? '#1a1a1a' : '#fff';
        }
        const emblemSvg = (c) => (
            <svg viewBox={'0 0 64 40'} width={'64'} height={'40'} aria-hidden={'true'}>
                <path d={'M8 16 Q32 -4 56 16Z'} fill={String(c ?? '')}></path>
                <rect x={'6'} y={'16'} width={'52'} height={'3'} fill={String(c ?? '')}></rect>
                {[10, 16, 22, 28, 34, 40, 46, 52].map((x) => (
                    <rect x={x} y={'20'} width={'3'} height={'14'} fill={String(c ?? '')}></rect>
                ))}
                <rect x={'4'} y={'34'} width={'56'} height={'3'} fill={String(c ?? '')}></rect>
            </svg>
        );
        // 한 줄에 몇 칸씩: 3개까지는 한 줄, 그보다 많으면 세 칸씩 — 남는 수는 위쪽 줄을 두 칸으로 (예: 11개 → 2 · 3 · 3 · 3, 7개 → 2 · 2 · 3)
        function rowSizes(n) {
            if (n <= 3) return n ? [n] : [];
            const r = n % 3;
            const head = r === 2 ? [2] : r === 1 ? [2, 2] : [];
            const rest = n - head.reduce((a, b) => a + b, 0);
            return [...head, ...Array(rest / 3).fill(3)];
        }
        const splitRows = (arr) => {
            const out = [];
            let i = 0;
            rowSizes(arr.length).forEach((k) => {
                out.push(arr.slice(i, i + k));
                i += k;
            });
            return out;
        };
        // 받침이 있으면 "이라는", 없으면 "라는" (기민·기사연합이라는 · 사회민주당이라는 · 자민당이라는 …)
        const raneun = (w) => {
            const c = String(w || '')
                .trim()
                .slice(-1)
                .charCodeAt(0);
            return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? i18n('sim.history.74') : i18n('sim.history.75');
        };
        // 각주 — 파벌이 둘 이상인 정당은 "공동교섭단체", 비교섭단체(기준 미달 · 무소속) 목록, 직접 쓴 각주
        function wikiNotes(d) {
            const notes = [],
                mark = new Map();
            const where = d.mode === 'both' ? i18n('sim.mainContentHelp.1') : chName(d.mode);
            const seatTxt = (arr) =>
                d.chs.length > 1
                    ? arr.map((n, i) => i18n('sim.history.76', { chs: chName(d.chs[i]), v: n })).join(' · ')
                    : i18n('sim.history.77', { arr: arr[0] });
            [...d.gov, ...d.opp].forEach((p) => {
                const fs = (p.factions || [])
                    .map((f) => ({ f, s: d.chs.map((ch) => seatsOf(f, ch)) }))
                    .filter((x) => x.s.some(Boolean));
                if (fs.length < 2) return;
                const list = fs.map((x) => `${x.f.name}(${seatTxt(x.s)})`);
                notes.push(
                    i18n('sim.history.78', {
                        list: list.slice(0, -1).join(', '),
                        list2: list[list.length - 1],
                        where,
                        name: p.name,
                        name2: raneun(p.name),
                    })
                );
                mark.set(p.id, notes.length);
            });
            // 공동교섭단체(1.6.9 — js/politics.js) — 여러 정당이 함께 교섭단체를 이룸
            (window.HemiJointGroups ? window.HemiJointGroups.validGroups(d.main) : []).forEach((g) => {
                const ms = g.parties.filter((p) => [...d.gov, ...d.opp].includes(p));
                if (ms.length < 2) return;
                const list = ms.map((p) => `${p.name}(${seatTxt(d.seats(p))})`);
                notes.push(
                    i18n('sim.history.78', {
                        list: list.slice(0, -1).join(', '),
                        list2: list[list.length - 1],
                        where,
                        name: g.name,
                        name2: raneun(g.name),
                    })
                );
                ms.forEach((p) => {
                    if (!mark.has(p.id)) mark.set(p.id, notes.length);
                });
            });
            const small = [...d.minor, ...d.ind];
            let smallMark = 0;
            if (d.minor.length) {
                notes.push(small.map((p) => `${p.name} ${seatTxt(d.seats(p))}`).join(', ') + '.');
                smallMark = notes.length;
            }
            return { notes, mark, smallMark };
        }
        // 의석 표시: 한 원이면 "N석", 양원이면 [상원 N석 | 하원 M석]
        function seatBadge(arr, color) {
            // (회색은 #3d3d3d · #5c5c5c처럼 흔하지 않은 값으로 — 라이트 · 다크 테마가 #333 · #555 같은 인라인 회색을 테마 색으로 바꿔 버림)
            const c = color || '#5c5c5c',
                light = fgFor(c) !== '#fff';
            const ink = light ? '#3d3d3d' : c;
            if (arr.length < 2)
                return (
                    <span className={'nb-seat'} style={{ color: String(ink ?? '') }}>
                        {arr[0]}
                        {i18n('sim.party.11')}
                    </span>
                );
            return (
                <span className={'nb-seat split'}>
                    <span className={'a'} style={{ background: String((light ? '#5c5c5c' : c) ?? '') }}>
                        {arr[0]}
                        {i18n('sim.party.11')}
                    </span>
                    <span className={'b'} style={{ color: String(ink ?? '') }}>
                        {arr[1]}
                        {i18n('sim.party.11')}
                    </span>
                </span>
            );
        }
        function namuBox(d) {
            const frame = ctx.S.wiki.frame || '#2b3a67',
                ffg = fgFor(frame);
            const { notes, mark, smallMark } = wikiNotes(d);
            const block = (p, k) => {
                const c = p.color || '#888',
                    fg = fgFor(c);
                const sup = mark.get(p.id) ? <sup>{mark.get(p.id)}</sup> : '';
                return (
                    <div
                        className={'nb-party k' + k}
                        style={{ background: String(c ?? ''), color: fg }}
                        title={
                            String(p.name ?? '') + ' ' + i18n('sim.history.seatsTip', { seats: d.seats(p).join(' | ') })
                        }
                    >
                        {'\n                '}
                        {p.logoPhoto ? (
                            p.logoBg === 'white' ? (
                                <span className={'nb-logo-card'}>
                                    <img className={'nb-logo'} src={p.logoPhoto} alt={''} />
                                </span>
                            ) : (
                                <img className={'nb-logo'} src={p.logoPhoto} alt={''} />
                            )
                        ) : (
                            ''
                        )}
                        {'\n                '}
                        <div className={'nb-pname'}>
                            {p.name}
                            {sup}
                        </div>
                        {seatBadge(d.seats(p), c)}
                    </div>
                );
            };
            const rows = (arr) =>
                splitRows(arr).map((row) => (
                    <div className={'nb-row'} style={{ gridTemplateColumns: `repeat(${row.length},1fr)` }}>
                        {HemiGameUI.joinViews(
                            row.map((p) => block(p, row.length)),
                            ''
                        )}
                    </div>
                ));
            const group = (label, arr) =>
                arr.length ? (
                    <>
                        <div className={'nb-sec'}>{label}</div>
                        {rows(arr)}
                    </>
                ) : (
                    ''
                );
            const small = [...d.minor, ...d.ind];
            const smallSeats = d.chs.map((ch, i) => small.reduce((a, p) => a + d.seats(p)[i], 0));
            const smallLabel = d.minor.length ? i18n('sim.history.79') : i18n('sim.core.4');
            const vac = d.quotas.map((q, i) => (q && q > d.totals[i] ? q - d.totals[i] : 0));
            const legend =
                d.chs.length > 1 ? (
                    <div className={'nb-legend'}>
                        <span className={'nb-seat split'}>
                            <span className={'a'} style={{ background: '#6b6b6b' }}>
                                {chName(d.chs[0])} {i18n('sim.party.9')}
                            </span>
                            <span className={'b'} style={{ color: '#6b6b6b' }}>
                                {chName(d.chs[1])} {i18n('sim.party.9')}
                            </span>
                        </span>
                    </div>
                ) : (
                    ''
                );
            const custom = (ctx.S.wiki.note || '').trim();
            const showNotes = notes.length || custom || legend;
            return (
                <div className={'nbx2'} style={{ '--nb-frame': frame, '--nb-ffg': ffg }}>
                    {'\n            '}
                    <div className={'nb-head'}>
                        {'\n                '}
                        <div className={'nb-emblem'}>{d.emblem ? <img src={d.emblem} alt={''} /> : emblemSvg(ffg)}</div>
                        <i className={'nb-sep'}></i>
                        {'\n                '}
                        <div>
                            <div className={'nb-nation'}>{d.title}</div>
                            <div className={'nb-title'}>{i18n('sim.history.80')}</div>
                        </div>
                        {'\n            '}
                    </div>
                    {'\n            '}
                    <details className="nb-body" open>
                        <summary>{i18n('sim.history.81')}</summary>
                        {'\n                '}
                        {d.govName || d.period ? (
                            <div className={'nb-cab'}>
                                {d.govName ? <b>{d.govName}</b> : ''}
                                {d.period ? <small>{d.period}</small> : ''}
                            </div>
                        ) : (
                            ''
                        )}
                        {'\n                '}
                        {d.gov.length ? (
                            <>
                                {group(d.gov.length > 1 ? i18n('sim.history.82') : i18n('sim.district.163'), d.gov)}
                                {group(i18n('sim.district.164'), d.opp)}
                            </>
                        ) : (
                            group(i18n('sim.history.83'), d.opp)
                        )}
                        {'\n                '}
                        {small.length ? (
                            <div className={'nb-small'}>
                                {smallLabel}
                                {smallMark ? <sup>{smallMark}</sup> : ''} {seatBadge(smallSeats, '#7f7f7f')}
                            </div>
                        ) : (
                            ''
                        )}
                        {'\n                '}
                        <div className={'nb-total'}>
                            {i18n('sim.history.84')} {seatBadge(d.totals, frame)}
                            {vac.some(Boolean) ? (
                                <>
                                    {' '}
                                    <small>
                                        {i18n('sim.history.85')} {vac.join(' | ')})
                                    </small>
                                </>
                            ) : (
                                ''
                            )}
                        </div>
                        {'\n                '}
                        {showNotes ? (
                            <div className={'nb-notes'}>
                                {notes.map((t, i) => (
                                    <div>
                                        {i + 1}
                                        {'. '}
                                        {t}
                                    </div>
                                ))}
                                {custom ? (
                                    <div>
                                        {'※ '}
                                        {custom}
                                    </div>
                                ) : (
                                    ''
                                )}
                                {legend}
                            </div>
                        ) : (
                            ''
                        )}
                        {'\n            '}
                    </details>
                    {'\n            '}
                    {wikiFoot()}
                    {'\n        '}
                </div>
            );
        }
        // 꼬리줄 "정당 구분 (원내 · 원외)" — 눌러서 원내 구성 틀 · 원외정당 틀을 오간다
        function wikiFoot() {
            if (ctx.S.wiki.footer === false) return '';
            const b = (k, t) => (
                <button
                    type={'button'}
                    className={'nb-fbtn' + (ctx.ui.wikiView === k ? ' on' : '')}
                    data-wview={String(k ?? '')}
                    title={k === 'in' ? i18n('sim.history.86') : i18n('sim.history.87')}
                >
                    {t}
                </button>
            );
            return (
                <div className={'nb-foot'}>
                    {i18n('sim.history.88')}
                    {b('in', i18n('sim.history.89'))}
                    {' · '}
                    {b('out', i18n('sim.history.90'))})
                </div>
            );
        }
        // 원외정당: 고른 원(양원이면 두 원 모두)에 의석이 없는 정당 (무소속 · 해산한 정당 제외)
        const outParties = (d) =>
            simState.parties.filter(
                (p) => p.ideologyId !== IND_ID && p.status !== 'dissolved' && d.chs.every((ch) => seatsOf(p, ch) === 0)
            );
        const inkFor = (c) => (fgFor(c) === '#fff' ? c : '#3d3d3d'); // 흰 칸 위 글자색 — 밝은 당색은 진한 회색으로
        function namuOutBox(d) {
            const frame = ctx.S.wiki.frame || '#2b3a67',
                ink = inkFor(frame);
            const outs = outParties(d);
            const cell = (p) => {
                const c = p.color || '#888';
                const logo = p.logoPhoto ? (
                    p.logoBg === 'white' || p.logoBg === 'none' ? (
                        <img className={'nb-ologo'} src={p.logoPhoto} alt={''} />
                    ) : (
                        <span className={'nb-ocard'} style={{ background: String(c ?? '') }}>
                            <img className={'nb-ologo'} src={p.logoPhoto} alt={''} />
                        </span>
                    )
                ) : (
                    ''
                );
                return (
                    <div className={'nb-ocell'}>
                        {logo}
                        <div className={'nb-oname'} style={{ color: String(inkFor(c) ?? '') }}>
                            {p.name}
                        </div>
                        {p.abbr ? (
                            <div className={'nb-oabbr'} style={{ color: String(inkFor(c) ?? '') }}>
                                ({p.abbr})
                            </div>
                        ) : (
                            ''
                        )}
                    </div>
                );
            };
            const rows = [];
            for (let i = 0; i < outs.length; i += 3) {
                const chunk = outs.slice(i, i + 3);
                rows.push(
                    <div className={'nb-orow'}>
                        {HemiGameUI.joinViews(chunk.map(cell), '')}
                        {(<div className={'nb-ocell nb-oempty'}></div>).repeat(3 - chunk.length)}
                    </div>
                );
            }
            return (
                <div className={'nbx2 nbx-out'} style={{ '--nb-frame': frame, '--nb-ink': String(ink ?? '') }}>
                    {'\n            '}
                    <div className={'nb-ohead'}>
                        {'\n                '}
                        {d.emblem ? <img className={'nb-oflag'} src={d.emblem} alt={''} /> : ''}
                        {'\n                '}
                        <div className={'nb-otitle'}>{i18n('sim.history.204', { title: nationName() || d.title })}</div>
                        {'\n            '}
                    </div>
                    {'\n            '}
                    <details className="nb-body" open>
                        <summary>{i18n('sim.history.81')}</summary>
                        {'\n                '}
                        {d.govName || d.period ? (
                            <div className={'nb-cab'}>
                                {d.govName ? <b>{d.govName}</b> : ''}
                                {d.period ? <small>{d.period}</small> : ''}
                            </div>
                        ) : (
                            ''
                        )}
                        {'\n                '}
                        {rows.length ? (
                            HemiGameUI.joinViews(rows, '')
                        ) : (
                            <div className={'nb-oempty-all'}>
                                {i18n('sim.history.93', {
                                    ch: d.mode === 'both' ? i18n('sim.history.92') : chName(d.mode),
                                })}
                                <br />
                                <small>{i18n('sim.history.94')}</small>
                            </div>
                        )}
                        {'\n            '}
                    </details>
                    {'\n            '}
                    {wikiFoot()}
                    {'\n        '}
                </div>
            );
        }
        function namuOutMarkup(d) {
            const frame = ctx.S.wiki.frame || '#2b3a67',
                ink = inkFor(frame);
            const B = "'''";
            const outs = outParties(d);
            const full = (bg, body) => `||<-3><bgcolor=${bg}> ${body} ||`;
            const lines = [];
            lines.push(
                `||<tablewidth=100%><tablebordercolor=${frame}><-3><bgcolor=#ffffff> {{{+2 {{{${ink} ${B}${i18n('sim.history.204', { title: nationName() || d.title })}${B}}}}}}} ||`
            );
            if (d.govName || d.period)
                lines.push(
                    full(
                        '#dddddd',
                        `${d.govName ? `${B}${d.govName}${B}` : ''}${d.govName && d.period ? '[br]' : ''}${d.period ? `{{{-1 ${d.period}}}}` : ''}`
                    )
                );
            for (let i = 0; i < outs.length; i += 3) {
                const chunk = outs.slice(i, i + 3);
                lines.push(
                    HemiGameUI.joinViews(
                        chunk.map((p) => {
                            const c = inkFor(p.color || '#888');
                            const file = p.logoPhoto ? i18n('sim.history.95', { name: p.name }) : '';
                            return `||<bgcolor=#ffffff> ${file}{{{${c} ${B}${p.name}${B}${p.abbr ? `[br]${B}(${p.abbr})${B}` : ''}}}} `;
                        }),
                        ''
                    ) +
                        '||<bgcolor=#f4f4f4> '.repeat(3 - chunk.length) +
                        '||'
                );
            }
            if (ctx.S.wiki.footer !== false) lines.push(full('#ffffff', i18n('sim.history.96', { B, B2: B })));
            return HemiGameUI.joinViews(lines, '\n');
        }
        // 나무위키 표 문법 — 6칸(2와 3의 공배수)을 기준으로 두 칸 줄은 <-3>, 세 칸 줄은 <-2>
        function namuMarkup(d) {
            const frame = ctx.S.wiki.frame || '#2b3a67',
                ffg = fgFor(frame);
            const B = "'''";
            const { notes, mark, smallMark } = wikiNotes(d);
            const chip = (bg, fg, txt) =>
                `{{{#!wiki style="display:inline-block; background:${bg}; color:${fg}; padding:0 6px; border-radius:var(--m-radius-sm, 4px)"\n${B}${txt}${B}}}}`;
            const badge = (arr, c) => {
                const light = fgFor(c) !== '#fff',
                    ink = light ? '#333' : c;
                return arr.length < 2
                    ? chip('#fff', ink, i18n('sim.history.77', { arr: arr[0] }))
                    : chip(light ? '#555' : c, '#fff', i18n('sim.history.77', { arr: arr[0] })) +
                          chip('#fff', ink, i18n('sim.history.77', { arr: arr[1] }));
            };
            const full = (bg, body) => `||<-6><bgcolor=${bg}> ${body} ||`;
            const lines = [];
            lines.push(
                `||<tablewidth=100%><tablebordercolor=${frame}><-6><bgcolor=${frame}> {{{${ffg} ${B}${d.title}${B}[br]{{{+2 ${B}${i18n('sim.history.80')}${B}}}}}}} ||`
            );
            if (d.govName || d.period)
                lines.push(
                    full(
                        '#dddddd',
                        `${d.govName ? `${B}${d.govName}${B}` : ''}${d.govName && d.period ? '[br]' : ''}${d.period ? `{{{-1 ${d.period}}}}` : ''}`
                    )
                );
            const group = (label, arr) => {
                if (!arr.length) return;
                lines.push(full('#dee5e5', `${B}${label}${B}`));
                splitRows(arr).forEach((row) => {
                    lines.push(
                        HemiGameUI.joinViews(
                            row.map((p) => {
                                const c = p.color || '#888',
                                    fg = fgFor(c);
                                const sup = mark.get(p.id) ? `[* ${notes[mark.get(p.id) - 1]}]` : '';
                                // 로고가 있으면 위키에 "정당 이름 로고.png"로 올린 그림을 쓴다
                                const file = i18n('sim.history.97', { name: p.name });
                                const logo = p.logoPhoto
                                    ? p.logoBg === 'white'
                                        ? `{{{#!wiki style="display:inline-block; background:#fff; padding:4px 10px; border-radius:var(--m-radius-sm, 6px)"\n${file}}}}[br]`
                                        : `${file}[br]`
                                    : '';
                                return [
                                    '||<-',
                                    6 / row.length,
                                    '><bgcolor=',
                                    c,
                                    '> ',
                                    logo,
                                    '{{{',
                                    fg,
                                    ' {{{+1 ',
                                    B,
                                    '',
                                    p.name,
                                    '',
                                    B,
                                    '}}}}}}',
                                    sup,
                                    '[br]',
                                    badge(d.seats(p), c),
                                    ' ',
                                ].join('');
                            }),
                            ''
                        ) + '||'
                    );
                });
            };
            if (d.gov.length) {
                group(d.gov.length > 1 ? i18n('sim.history.82') : i18n('sim.district.163'), d.gov);
                group(i18n('sim.district.164'), d.opp);
            } else group(i18n('sim.history.83'), d.opp);
            const small = [...d.minor, ...d.ind];
            if (small.length) {
                const smallSeats = d.chs.map((ch, i) => small.reduce((a, p) => a + d.seats(p)[i], 0));
                lines.push(
                    full(
                        '#808080',
                        `{{{#fff ${B}${d.minor.length ? i18n('sim.history.79') : i18n('sim.core.4')}${B}}}}${smallMark ? `[* ${notes[smallMark - 1]}]` : ''} ${badge(smallSeats, '#808080')}`
                    )
                );
            }
            lines.push(full(frame, `{{{${ffg} ${B}${i18n('sim.history.84')}${B}}}} ${badge(d.totals, frame)}`));
            const custom = (ctx.S.wiki.note || '').trim();
            if (custom || d.chs.length > 1)
                lines.push(
                    full(
                        '#f2f2f2',
                        `{{{-1 ${[custom ? `※ ${custom}` : '', d.chs.length > 1 ? chip('#666', '#fff', i18n('sim.history.99', { chs: chName(d.chs[0]) })) + chip('#fff', '#666', i18n('sim.history.99', { chs: chName(d.chs[1]) })) : ''].filter(Boolean).join('[br]')}}}}`
                    )
                );
            if (ctx.S.wiki.footer !== false) lines.push(full('#ffffff', i18n('sim.history.100', { B, B2: B })));
            return HemiGameUI.joinViews(lines, '\n');
        }
        // 오른쪽 시각 화면 "위키 틀" 탭 — 틀 미리보기
        function renderWikiPreview() {
            const wrap = document.getElementById('histWikiWrap');
            if (!wrap) return;
            if (!wikiModes().includes(ctx.ui.wikiChamber)) ctx.ui.wikiChamber = wikiModes()[0];
            const d = wikiData(ctx.ui.wikiChamber);
            HemiGameUI.surface(
                wrap,
                <div className={'hist-wikiwrap'}>{ctx.ui.wikiView === 'out' ? namuOutBox(d) : namuBox(d)}</div>
            );
            wrap.querySelectorAll('[data-wview]').forEach((b) => {
                b.onclick = () => {
                    ctx.ui.wikiView = b.dataset.wview;
                    renderWikibox();
                };
            });
        }
        const wikiMarkupNow = () => {
            const d = wikiData(ctx.ui.wikiChamber);
            return ctx.ui.wikiView === 'out' ? namuOutMarkup(d) : namuMarkup(d);
        };
        function showWikiTab() {
            const btn = document.getElementById('dispTabWiki');
            if (btn) btn.style.display = '';
            try {
                switchDispTab('wiki');
            } catch (e) {
                /* 시각 화면 없음 */
            }
            renderWikiPreview();
        }
        // 왼쪽 의회 › 위키 틀 — 설정 · 문법 복사. 고친 내용은 오른쪽 "위키 틀" 탭에 바로 보인다
        function renderWikibox() {
            const box = document.getElementById('contentWikibox');
            renderWikiPreview();
            if (!box) return;
            const modes = wikiModes();
            if (!modes.includes(ctx.ui.wikiChamber)) ctx.ui.wikiChamber = modes[0];
            const d = wikiData(ctx.ui.wikiChamber);
            const auto = (() => {
                const pmn = pmName();
                return pmn ? i18n('sim.history.72', { pmn }) : i18n('sim.history.101');
            })();
            HemiGameUI.surface(
                box,
                <>
                    <div className={'hist-intro'}>{i18n('sim.history.102')}</div>
                    {'\n            '}
                    {modes.length > 1 ? (
                        <div className={'system-radio-group hist-tabs'}>
                            {modes.map((c) => (
                                <button
                                    type={'button'}
                                    className={'system-radio-btn ' + (ctx.ui.wikiChamber === c ? 'active' : '')}
                                    data-wch={c}
                                >
                                    {c === 'both' ? i18n('sim.history.103') : chName(c)}
                                </button>
                            ))}
                        </div>
                    ) : (
                        ''
                    )}
                    {'\n            '}
                    <div className={'system-radio-group hist-tabs'}>
                        {[
                            ['in', i18n('sim.history.80')],
                            ['out', i18n('sim.history.104')],
                        ].map(([k, t]) => (
                            <button
                                type={'button'}
                                className={'system-radio-btn ' + (ctx.ui.wikiView === k ? 'active' : '')}
                                data-wv={String(k ?? '')}
                            >
                                {t}
                            </button>
                        ))}
                    </div>
                    {'\n            '}
                    {ctx.ui.wikiChamber === 'both' ? (
                        <div className={'hist-dim hist-small'} style={{ margin: '-4px 0 8px' }}>
                            {i18n('sim.history.105')}
                            {chName('senate')}
                            {' | '}
                            {chName('house')}
                            {i18n('sim.history.106')}
                        </div>
                    ) : (
                        ''
                    )}
                    {'\n            '}
                    <div className={'hist-actions'}>
                        {'\n                '}
                        <button type={'button'} className={'hist-btn primary'} data-act={'copy'}>
                            {i18n('sim.history.107')}
                        </button>
                        {'\n                '}
                        <button type={'button'} className={'hist-btn'} data-act={'showwiki'}>
                            {i18n('sim.history.53')}
                        </button>
                        {'\n                '}
                        <button type={'button'} className={'hist-btn'} data-act={'img'}>
                            {i18n('sim.history.108')}
                        </button>
                        {'\n            '}
                    </div>
                    {'\n            '}
                    <div className={'hist-card hist-wk-form'}>
                        {'\n                '}
                        <div className={'hist-card-head'}>
                            <b>{i18n('sim.history.109')}</b>
                        </div>
                        {'\n                '}
                        <div className={'hist-field'}>
                            <span>{i18n('sim.history.110')}</span>
                            <input
                                type={'text'}
                                data-w={'title'}
                                defaultValue={ctx.S.wiki.title || ''}
                                placeholder={d.title}
                            />
                        </div>
                        {'\n                '}
                        <div className={'hist-field'}>
                            <span>{i18n('sim.history.111')}</span>
                            <input type={'color'} data-w={'frame'} defaultValue={ctx.S.wiki.frame || '#2b3a67'} />
                            <button type={'button'} className={'hist-btn'} data-frame={'#ffffff'}>
                                {i18n('sim.party.29')}
                            </button>
                            <button type={'button'} className={'hist-btn'} data-frame={'#2b3a67'}>
                                {i18n('sim.history.112')}
                            </button>
                        </div>
                        {'\n                '}
                        <div className={'hist-card-head'} style={{ marginTop: '10px' }}>
                            <b>{i18n('sim.contentSystem.9')}</b>
                        </div>
                        {'\n                '}
                        <div className={'hist-field'}>
                            <span>{i18n('sim.contentDate.11')}</span>
                            <input
                                type={'text'}
                                data-w={'govName'}
                                defaultValue={ctx.S.wiki.govName || ''}
                                placeholder={auto}
                            />
                        </div>
                        {'\n                '}
                        <div className={'hist-field'}>
                            <span>{i18n('sim.history.113')}</span>
                            <input
                                type={'text'}
                                data-w={'termStart'}
                                defaultValue={ctx.S.wiki.termStart || ''}
                                placeholder={i18n('sim.history.114')}
                            />
                            <span>~</span>
                            <input
                                type={'text'}
                                data-w={'termEnd'}
                                defaultValue={ctx.S.wiki.termEnd || ''}
                                placeholder={i18n('sim.history.115')}
                            />
                        </div>
                        {'\n                '}
                        <div className={'hist-card-head'} style={{ marginTop: '10px' }}>
                            <b>{i18n('sim.history.116')}</b>
                        </div>
                        {'\n                '}
                        <div className={'hist-field'}>
                            <span>{i18n('sim.history.117')}</span>
                            <input
                                type={'number'}
                                min={'0'}
                                data-w={'groupMin'}
                                defaultValue={Number(ctx.S.wiki.groupMin) || 0}
                                style={{ width: '5em' }}
                            />
                            <span className={'hist-dim'}>{i18n('sim.history.118')}</span>
                        </div>
                        {'\n                '}
                        <div className={'hist-field'}>
                            <span>{i18n('sim.history.119')}</span>
                            <input
                                type={'text'}
                                data-w={'note'}
                                defaultValue={ctx.S.wiki.note || ''}
                                placeholder={i18n('sim.history.120')}
                            />
                        </div>
                        {'\n                '}
                        <label className={'hist-field'} style={{ cursor: 'pointer' }}>
                            <input
                                type="checkbox"
                                data-w="footer"
                                defaultChecked={Boolean(!(ctx.S.wiki.footer === false))}
                            />
                            <span>{i18n('sim.history.121')}</span>
                        </label>
                        {'\n                '}
                        <div className={'hist-dim hist-small'}>{i18n('sim.history.122')}</div>
                        {'\n            '}
                    </div>
                    {'\n            '}
                    <details className={'hist-fold'}>
                        <summary>{i18n('sim.history.123')}</summary>
                        <textarea className="hist-markup" readOnly>
                            {wikiMarkupNow()}
                        </textarea>
                        <div className={'hist-dim hist-small'}>{i18n('sim.history.124')}</div>
                    </details>
                </>
            );
            box.querySelectorAll('[data-wch]').forEach((b) => {
                b.onclick = () => {
                    ctx.ui.wikiChamber = b.dataset.wch;
                    renderWikibox();
                    showWikiTab();
                };
            });
            box.querySelectorAll('[data-wv]').forEach((b) => {
                b.onclick = () => {
                    ctx.ui.wikiView = b.dataset.wv;
                    renderWikibox();
                    showWikiTab();
                };
            });
            box.querySelectorAll('[data-w]').forEach((i) => {
                const k = i.dataset.w;
                const apply = () => {
                    ctx.S.wiki[k] =
                        i.type === 'checkbox'
                            ? i.checked
                            : k === 'groupMin'
                              ? Math.max(0, Number(i.value) || 0)
                              : i.value.trim();
                };
                if (i.type === 'text' || i.type === 'color')
                    i.oninput = () => {
                        apply();
                        renderWikiPreview();
                    };
                i.onchange = () => {
                    apply();
                    renderWikibox();
                };
            });
            box.querySelectorAll('[data-frame]').forEach((b) => {
                b.onclick = () => {
                    ctx.S.wiki.frame = b.dataset.frame;
                    renderWikibox();
                };
            });
            box.querySelector('[data-act="showwiki"]').onclick = showWikiTab;
            box.querySelector('[data-act="copy"]').onclick = async () => {
                const text = wikiMarkupNow();
                try {
                    await navigator.clipboard.writeText(text);
                    showCustomAlert(i18n('sim.history.125'));
                } catch (e) {
                    const ta = box.querySelector('.hist-markup');
                    if (ta) {
                        ta.closest('details').open = true;
                        ta.select();
                    }
                    showCustomAlert(i18n('sim.history.126'));
                }
            };
            box.querySelector('[data-act="img"]').onclick = () => {
                const url = hemicycleImage(d.main, 600);
                if (!url) {
                    showCustomAlert(i18n('sim.history.127'));
                    return;
                }
                const a = document.createElement('a');
                a.href = url;
                a.download = `${(d.title || 'hemicycle').replace(/[\\/:*?"<>|]/g, '_')}.png`;
                document.body.appendChild(a);
                a.click();
                a.remove();
            };
        }
        return {
            renderWikiPreview,
            renderWikibox,
            showWikiTab,
            fgFor,
            wikiNotes,
            emblemSvg,
            splitRows,
            inkFor,
            outParties,
            wikiData,
        };
    };
})();
