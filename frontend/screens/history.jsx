// ===== 1.6.5 — 영광이 산 위에서 꺾였도다 "How the mighty have fallen" (세력 변화 · 위키 틀 · 세계) =====
// 1.6.5 미리보기(예전 teaser65)에서 본 게임으로 옮겨 왔다 — 본 게임 · 모든 미리보기 화면에서 돈다.
// main.html은 js/siege.js 다음에 이 파일을 읽는다.
//
//   - 의회 › 세력 변화: 정당 의석을 시점마다 기록하고, 오른쪽 시각 화면 "세력 변화" 탭에 정당 역사 도표로 그린다
//     의석 변화(기록마다 의석 띠 · 점유율/의석 수 · ▲▼, 정당별 흐름 띠)와 당 변화(창당 · 당명 변경 · 승계 · 소멸 계보도) — 아래로 스크롤.
//     정당 승계: 같은 정당의 당명 · 색 바꾸기(한나라당 → 새누리당), 서로 다른 정당을 앞 → 뒤로 잇기(후신 · 합당 · 분당). 왼쪽에는 기록 버튼 · 변화 표.
//     총선 결과를 의회에 반영할 때 자동으로 기록되고, "지금 기록하기"로 직접 남기거나 선거 기록에서 가져올 수 있다.
//   - 의회 › 위키 틀: 위키 문서의 "원내 구성" 틀처럼 여당 · 야당 정당을 의석과 함께 모은 틀 (가장 큰 정당은 넓은 칸, 나머지는 세 칸씩),
//     나무위키 문법으로 복사 · 반원 그림 저장
//   - 세계(국가 아래 새 메뉴) › 국가 순위: 냉전 국가 순위 — 꾸밈용 (게임 기능에 영향 없음). 국기(그림) · 진영 · 하위 이념 · 점수 · 순위 변동.
//     세계 › 진영: 진영 추가 · 삭제, 색 · 설명, 하위 이념 추가 · 삭제, 진영 구도 막대
/* global getAppState, setAppState, switchSubTab, parties, coalitions, chamberList, chamberDisplayName, seatKeyFor, chamberLeaders,
   president, pm, govType, nationFlag, chamberLogos, elecRecords, formatNationDate, escapeHtmlText, showCustomAlert, showCustomConfirm,
   effRoleLabel, dotCache, hasSenateChamber, hasThirdChamber, updateParty, currentSubTab */
(function () {
    'use strict';
    const uid = () => 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const nowDate = () => {
        try {
            return formatNationDate();
        } catch (e) {
            return '';
        }
    };
    const chName = (ch) => {
        try {
            return chamberDisplayName(ch);
        } catch (e) {
            return ch;
        }
    };
    const chambers = () => {
        try {
            return chamberList();
        } catch (e) {
            return ['house'];
        }
    };
    const nationName = () => (document.getElementById('nationNameInput')?.value || '').trim();
    const isGovParty = (p) =>
        !!p &&
        (p.isRuling ||
            simState.coalitions.some(
                (c) =>
                    c.isRuling &&
                    (c.members || []).some((id) => String(id) === String(p.id) || String(id).startsWith(p.id + '__'))
            ));
    const seatsOf = (p, ch) => Number(p[seatKeyFor(ch)]) || 0;

    // ---- 화면별 파일 (history/wiki · world · export) ----
    const ctx = {
        get S() {
            return S;
        },
        get ui() {
            return ui;
        },
        chambers,
        seatsOf,
        el,
        nationName,
        chName,
        isGovParty,
        uid,
        dotHtml,
    };
    const {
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
    } = Object.assign(ctx, HemiHistoryParts.wiki(ctx));
    const {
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
    } = Object.assign(ctx, HemiHistoryParts.world(ctx));
    const { textW } = Object.assign(ctx, HemiHistoryParts.exports(ctx));

    // ---- 상태 (세이브의 history 칸 — 1.6.5 미리보기 세이브는 teaser65 칸) ----
    //   timeline: [{ id, at, date, label, source, chamber, total, parties:[{id,name,color,seats}], ruling:[id], coals:[{name,color,gov,lead,members:[id],ext:[id],extLabel}] }]  (coals: 1.7.3부터 — 예전 기록에는 없음)
    //   succession: [{ id, from, to }] — 정당 승계 관계
    //   wiki: { termStart, termEnd, frame } — 원내 구성 틀
    //   ranking: { title, rows:[{ id, name, flag, flagKey, flagImg, bloc, ideo, score, prevRank, self }] }
    //   blocs: [{ id, name, color, desc, ideologies:[{ id, name }] }] — 세계 › 진영
    let S = fresh();
    function fresh() {
        return {
            timeline: [],
            succession: [],
            blocs: defaultBlocs(),
            wiki: { termStart: '', termEnd: '', frame: '#2b3a67' },
            ranking: defaultRanking(),
        };
    }
    let ui = {
        tlChamber: 'house',
        wikiChamber: 'house',
        wikiView: 'in',
        histView: 'seats',
        seatMode: 'share',
        rbPid: null,
        openSucc: false,
    };

    const origGet = window.getAppState;
    window.getAppState = function () {
        const st = origGet.apply(this, arguments);
        if (st && typeof st === 'object') st.history = JSON.parse(JSON.stringify(S));
        return st;
    };
    const origSet = window.setAppState;
    window.setAppState = function (state) {
        const r = origSet.apply(this, arguments);
        const src = state && (state.history || state.teaser65);
        const base = fresh();
        S = { ...base, ...(src && typeof src === 'object' ? JSON.parse(JSON.stringify(src)) : {}) };
        if (!Array.isArray(S.timeline)) S.timeline = [];
        if (!Array.isArray(S.succession)) S.succession = [];
        S.wiki = { ...base.wiki, ...(S.wiki || {}) };
        // 저장된 순위가 없으면 (새 세이브 · 프리셋) 우리나라 이름을 보고 처음 목록을 만든다
        if (!src || !src.ranking || !Array.isArray(S.ranking && S.ranking.rows))
            S.ranking = defaultRanking(nationName());
        if (!Array.isArray(S.blocs) || (!S.blocs.length && !(src && Array.isArray(src.blocs)))) S.blocs = base.blocs;
        refresh();
        return r;
    };

    // ================= 세력 변화 타임라인 =================
    function snapshot(ch, label, source, at) {
        const ps = simState.parties.filter((p) => seatsOf(p, ch) > 0);
        return {
            id: uid(),
            at: at || Date.now(),
            date: nowDate(),
            label: label || '',
            source,
            chamber: ch,
            total: ps.reduce((a, p) => a + seatsOf(p, ch), 0),
            parties: ps.map((p) => ({ id: p.id, name: p.name, color: p.color, seats: seatsOf(p, ch) })),
            ruling: ps.filter(isGovParty).map((p) => p.id),
            coals: coalSnapshot(ps),
        };
    }
    // 그때의 연정 — 이 원에 의석이 있는 정당만. 파벌만 들어간 연정(정당__파벌)은 그 정당으로 본다. 무소속 의원(ind__)은 막대가 없어 뺀다
    function coalSnapshot(ps) {
        const pick = (list) =>
            ps
                .filter((p) =>
                    (list || []).some((id) => String(id) === String(p.id) || String(id).startsWith(p.id + '__'))
                )
                .map((p) => p.id);
        const gov = simState.coalitions.find((c) => c.isRuling),
            ext = gov ? pick(gov.externalSupporters).filter((id) => !pick(gov.members).includes(id)) : [];
        return simState.coalitions
            .map((c) => ({
                name: c.name || '',
                color: c.color || '#888888',
                gov: !!c.isRuling,
                lead: c.leadPartyId == null ? null : c.leadPartyId,
                members: pick(c.members).filter((id) => c.isRuling || !ext.includes(id)), // 각외협력 정당은 다른 연정에 있어도 각외협력으로 (반원 · 통계와 같게)
                ext: c.isRuling ? ext : [],
                extLabel: c.isRuling ? c.externalSupportLabel || '' : '',
            }))
            .filter((c) => c.members.length || c.ext.length);
    }
    const sameSeats = (a, b) =>
        a &&
        b &&
        a.parties.length === b.parties.length &&
        a.parties.every((x) => (b.parties.find((y) => String(y.id) === String(x.id)) || {}).seats === x.seats);
    const lastOf = (ch) =>
        S.timeline
            .filter((x) => x.chamber === ch)
            .sort((a, b) => a.at - b.at)
            .pop();
    function record(label, source, onlyIfChanged) {
        let n = 0;
        chambers().forEach((ch) => {
            const snap = snapshot(ch, label, source);
            if (!snap.total) return;
            if (onlyIfChanged && sameSeats(snap, lastOf(ch))) return;
            S.timeline.push(snap);
            n++;
        });
        return n;
    }
    // 총선 결과를 의회에 반영하면 자동으로 기록
    const origApply = window.elecApplyToParliament;
    if (typeof origApply === 'function') {
        window.elecApplyToParliament = function () {
            const r = origApply.apply(this, arguments);
            setTimeout(() => {
                const rec = (typeof simState.elecRecords !== 'undefined' && simState.elecRecords[0]) || null;
                const fresh = rec && Date.now() - new Date(rec.savedAt).getTime() < 60000;
                record(
                    fresh
                        ? `${rec.title}${rec.year && rec.year !== '?' ? ` (${rec.year})` : ''}`
                        : i18n('sim.history.1'),
                    'election',
                    true
                );
                renderTimeline();
            }, 0);
            return r;
        };
    }
    // 선거 기록(총선)에서 가져오기 — 이미 가져온 기록은 건너뜀
    function importRecords() {
        const recs = (typeof simState.elecRecords !== 'undefined' ? simState.elecRecords : []).filter(
            (r) => r && Array.isArray(r.parties) && r.chamberType
        );
        let n = 0;
        recs.slice()
            .reverse()
            .forEach((r) => {
                const key = 'rec:' + r.id;
                if (S.timeline.some((x) => x.source === key)) return;
                const ps = r.parties.filter((p) => (p.seats || 0) > 0);
                if (!ps.length) return;
                S.timeline.push({
                    id: uid(),
                    at: new Date(r.savedAt).getTime() || Date.now(),
                    date: r.year && r.year !== '?' ? String(r.year) : '',
                    label: r.title || i18n('sim.mainContentHelp.4'),
                    source: key,
                    chamber: r.chamberType,
                    total: ps.reduce((a, p) => a + p.seats, 0),
                    parties: ps.map((p) => ({ id: p.id, name: p.name, color: p.color, seats: p.seats })),
                    ruling: [],
                });
                n++;
            });
        return n;
    }

    // ---- 정당 승계 ----
    //   S.succession: [{ id, from, to }] — 앞 정당(from)이 뒤 정당(to)으로 이어짐 (해산 뒤 후신 · 합당 · 분당 등)
    //   당명 · 색만 바꾸는 승계(한나라당 → 새누리당 같은)는 같은 정당을 그대로 고치고 그 시점을 기록해, 기록마다 남은 옛 이름으로 보인다.
    const sameId = (a, b) => String(a) === String(b);
    // 승계가 일어난 자리: 잇기를 누른 시각(at) 바로 앞의 기록 i → 그다음 기록 i+1에서 합쳐진다 (i+1이 아직 없으면 -1: 다음 기록에서)
    // 예전 방식(at 없음)은 앞 정당이 사라지고 뒤 정당이 이어받는 첫 자리
    function linkStep(l, list, alive) {
        if (l.at != null) {
            let i = -1;
            list.forEach((x, k) => {
                if (x.at <= l.at) i = k;
            });
            return i >= 0 && i < list.length - 1 ? i : -1;
        }
        for (let i = 0; i < list.length - 1; i++)
            if (alive(list[i], l.from) && !alive(list[i + 1], l.from) && alive(list[i + 1], l.to)) return i;
        return -1;
    }
    const predOf = (id) => (S.succession || []).filter((l) => sameId(l.to, id)).map((l) => l.from);
    // 기록 · 지금 정당에서 알려진 모든 정당 (가장 최근 이름 · 색)
    function knownParties() {
        const m = new Map();
        S.timeline
            .slice()
            .sort((a, b) => a.at - b.at)
            .forEach((sn) =>
                sn.parties.forEach((p) => m.set(String(p.id), { id: p.id, name: p.name, color: p.color }))
            );
        simState.parties.forEach((p) => {
            if (p.ideologyId !== 9999) m.set(String(p.id), { id: p.id, name: partyOriginalName(p), color: p.color });
        });
        return [...m.values()];
    }
    function rebrand(pid, name, color) {
        const idx = simState.parties.findIndex((p) => sameId(p.id, pid));
        if (idx < 0) return false;
        const old = simState.parties[idx].name;
        if (!S.timeline.length) record('', 'manual', false); // 바꾸기 전 모습도 남겨 둠
        try {
            updateParty(idx, 'name', name);
            if (color) updateParty(idx, 'color', color);
        } catch (e) {
            simState.parties[idx].name = name;
            if (color) simState.parties[idx].color = color;
        }
        record(`${old} → ${name}`, 'succession', false);
        return true;
    }

    // ---- 정당 역사 도표 (오른쪽 시각 화면, 아래로 흐름) ----
    // 의석 변화: 기록 하나가 가로 띠 하나(폭 = 의석 비율 또는 의석 수), 시간은 위에서 아래로. 이웃한 기록 사이는 정당마다 흐르는 띠로 이어
    //   정당이 생기고 · 커지고 · 줄고 · 사라지는 모습을 보여 준다. 승계는 앞 정당 띠가 뒤 정당으로 이어져 흐름. 집권 세력은 막대 아래 금색 밑줄.
    // 당 변화: 정당마다 창당부터 소멸까지 세로줄, 당명이 바뀐 자리 · 승계(→) · 소멸(✕)을 표시하는 계보도
    function partyOrder(snaps) {
        const ids = [];
        const idx = (id) => {
            const k = simState.parties.findIndex((p) => sameId(p.id, id));
            return k < 0 ? 1e6 : k;
        };
        snaps.forEach((sn) =>
            sn.parties.forEach((p) => {
                if (!ids.some((x) => sameId(x, p.id))) ids.push(p.id);
            })
        );
        const first = (id) => snaps.findIndex((sn) => sn.parties.some((p) => sameId(p.id, id)));
        ids.sort((a, b) => idx(a) - idx(b) || first(a) - first(b));
        // 승계한 정당은 앞 정당 바로 옆에
        (S.succession || []).forEach((l) => {
            const fi = ids.findIndex((x) => sameId(x, l.from)),
                ti = ids.findIndex((x) => sameId(x, l.to));
            if (fi < 0 || ti < 0 || ti === fi + 1) return;
            const [t] = ids.splice(ti, 1);
            ids.splice(ids.findIndex((x) => sameId(x, l.from)) + 1, 0, t);
        });
        return ids;
    }
    let gradSeq = 0;
    // 도표 조각을 누르면 뜨는 정보 카드 내용 (의석 클릭 카드처럼) — 렌더할 때마다 새로 모은다
    let histInfo = [];
    const infoTag = (title, rows) => {
        histInfo.push({ title, rows: rows.filter(Boolean) });
        return { 'data-histi': histInfo.length - 1 };
    };
    const gradient = (c1, c2, defs) => {
        const id = `histg${++gradSeq}`;
        defs.push(
            <linearGradient id={id} x1={'0'} y1={'0'} x2={'0'} y2={'1'}>
                <stop offset="0" stopColor={String(c1 ?? '')}></stop>
                <stop offset="1" stopColor={String(c2 ?? '')}></stop>
            </linearGradient>
        );
        return `url(#${id})`;
    };

    const hexRgb = (c) =>
        /^#[0-9a-f]{6}$/i.test(c || '') ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : null;
    // 막대 위 글자색 — 바탕이 밝으면(노랑 등) 어두운 글자
    const inkOn = (c) => {
        const v = hexRgb(c);
        if (!v) return '#fff';
        const [r, g, b] = v.map((x) => {
            x /= 255;
            return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.36 ? '#17181c' : '#fff';
    };

    // 글자 폭 어림: 한글 · 한자는 한 칸, 나머지는 약 0.6칸 — 한글을 0.6칸으로 재면 이름이 옆 막대로 넘쳤다
    const labelW = (t, size) => [...t].reduce((a, c) => a + (/[\u1100-\uffff]/.test(c) ? size : size * 0.61), 0);

    function seatsChart(snaps, width) {
        const W = Math.max(320, Math.round(width || 600));
        const LW = Math.min(132, Math.round(W * 0.26)),
            X0 = LW + 10,
            X1 = W - 10,
            CW = X1 - X0;
        const BAR = 30,
            FLOW = 68,
            TOP = 24,
            GAP = 1; // GAP: 이웃한 정당 사이 틈의 반
        const ids = partyOrder(snaps);
        const at = (sn, id) => sn.parties.find((x) => sameId(x.id, id)) || null;
        const info = (id) => {
            for (let i = snaps.length - 1; i >= 0; i--) {
                const p = at(snaps[i], id);
                if (p) return p;
            }
            const k = knownParties().find((x) => sameId(x.id, id));
            return k || { name: '?', color: '#888' };
        };
        const seat = (sn, id) => (at(sn, id) || {}).seats || 0;
        const count = ui.seatMode === 'count';
        const maxTotal = Math.max(1, ...snaps.map((sn) => sn.total));
        // 기록마다 정당별 [시작 x, 끝 x] — 의석이 0인 정당도 제자리에 폭 0으로 두어 흐름이 자연스럽게 생기고 사라진다
        const spans = snaps.map((sn) => {
            let x = X0;
            const m = {};
            const denom = count ? maxTotal : sn.total || 1;
            ids.forEach((id) => {
                const w = (seat(sn, id) / denom) * CW;
                m[id] = [x, x + w];
                x += w;
            });
            return m;
        });
        const yOf = (i) => TOP + i * (BAR + FLOW);
        const H = yOf(snaps.length - 1) + BAR + 28;
        const defs = [];
        // 틈을 두고 그린다 (아주 좁은 조각은 그대로)
        const inset = ([a, b]) => (b - a > GAP * 2 + 1 ? [a + GAP, b - GAP] : [a, b]);
        let flows = '',
            notes = '',
            bars = '',
            labels = '';
        for (let i = 0; i < snaps.length - 1; i++) {
            const yb = yOf(i) + BAR,
                yt = yOf(i + 1),
                ym = (yb + yt) / 2;
            // 띠의 옆선 — 곧게 가다가 가운데 40%에서만 휜다
            const side = (x0, y0, x1, y1) => {
                const q = (y1 - y0) * 0.3;
                return `L${x0},${y0 + q} C${x0},${ym} ${x1},${ym} ${x1},${y1 - q} L${x1},${y1}`;
            };
            const ribbon = (a0, a1, c0, c1, fill, title, rows) => {
                flows = (
                    <>
                        {flows}
                        <path
                            d={
                                'M' +
                                a0 +
                                ',' +
                                yb +
                                ' L' +
                                a1 +
                                ',' +
                                yb +
                                ' ' +
                                side(a1, yb, c1, yt) +
                                ' L' +
                                c0 +
                                ',' +
                                yt +
                                ' ' +
                                side(c0, yt, a0, yb) +
                                ' Z'
                            }
                            fill={String(fill ?? '')}
                            className="hist-h-hit hist-h-flow"
                            {...infoTag(title, rows)}
                        ></path>
                    </>
                );
            };
            const when = (sn) => sn.label || sn.date || '';
            ids.forEach((id) => {
                const [a0, a1] = inset(spans[i][id]),
                    [c0, c1] = inset(spans[i + 1][id]);
                if (a1 - a0 < 0.2 && c1 - c0 < 0.2) return;
                const pa = at(snaps[i], id),
                    pc = at(snaps[i + 1], id),
                    p = pc || pa || info(id);
                const fill =
                    pa && pc && pa.color !== pc.color ? gradient(pa.color, pc.color, defs) : String(p.color ?? '');
                const s0 = seat(snaps[i], id),
                    s1 = seat(snaps[i + 1], id),
                    dd = s1 - s0;
                ribbon(a0, a1, c0, c1, fill, i18n('sim.history.2', { name: p.name }), [
                    i18n('sim.history.3', {
                        snaps: String(when(snaps[i]) ?? ''),
                        snaps2: String(when(snaps[i + 1]) ?? ''),
                    }),
                    i18n('sim.history.5', {
                        s0,
                        s1,
                        dd: dd ? (
                            <>
                                {' '}
                                <b style={{ color: dd > 0 ? '#2ecc71' : '#e74c3c' }}>
                                    {dd > 0 ? '▲' : '▼'}
                                    {Math.abs(dd)}
                                </b>
                            </>
                        ) : (
                            ' ' + i18n('sim.history.4')
                        ),
                    }),
                    i18n('sim.history.6', {
                        total: Math.round((s0 / (snaps[i].total || 1)) * 1000) / 10,
                        total2: Math.round((s1 / (snaps[i + 1].total || 1)) * 1000) / 10,
                    }),
                    pa && pc && pa.name !== pc.name
                        ? i18n('sim.history.7', { name: String(pa.name ?? ''), name2: String(pc.name ?? '') })
                        : '',
                    !pa ? i18n('sim.history.8') : !pc ? i18n('sim.history.9') : '',
                ]);
                // 같은 정당이 당명을 바꿈 → 흐름 가운데에 새 이름
                if (pa && pc && pa.name !== pc.name)
                    notes = (
                        <>
                            {notes}
                            <text x={(a0 + a1 + c0 + c1) / 4} y={ym + 4} className="hist-h-note" textAnchor="middle">
                                {'→ '}
                                {pc.name}
                            </text>
                        </>
                    );
            });
            // 승계: 잇기를 누른 다음 기록에서 앞 정당 띠가 뒤 정당 띠로 합쳐짐
            (S.succession || []).forEach((l) => {
                if (linkStep(l, snaps, (sn, id) => seat(sn, id) > 0) !== i) return;
                const fa = seat(snaps[i], l.from),
                    tb = seat(snaps[i + 1], l.to);
                if (!(fa > 0 && tb > 0)) return;
                const [a0, a1] = inset(spans[i][l.from] || [0, 0]),
                    [c0, c1] = inset(spans[i + 1][l.to] || [0, 0]);
                const pf = info(l.from),
                    pt = info(l.to);
                ribbon(a0, a1, c0, c1, gradient(pf.color, pt.color, defs), i18n('sim.history.10'), [
                    `${pf.name ?? ''} → ${pt.name ?? ''}`,
                    i18n('sim.history.3', {
                        snaps: String(when(snaps[i]) ?? ''),
                        snaps2: String(when(snaps[i + 1]) ?? ''),
                    }),
                    i18n('sim.history.11', { fa, tb }),
                ]);
                notes = (
                    <>
                        {notes}
                        <text x={(a0 + a1 + c0 + c1) / 4} y={ym + 4} className="hist-h-note" textAnchor="middle">
                            {'→ '}
                            {pt.name}
                        </text>
                    </>
                );
            });
        }
        snaps.forEach((sn, i) => {
            const y = yOf(i);
            const ruling = new Set((sn.ruling || []).map(String));
            const coals = sn.coals || [],
                govCoal = coals.find((c) => c.gov),
                has = (l, id) => (l || []).some((x) => sameId(x, id));
            const extOf = (id) => !!govCoal && !ruling.has(String(id)) && has(govCoal.ext, id),
                extName = (govCoal && govCoal.extLabel) || i18n('sim.auto.23');
            ids.forEach((id) => {
                const [x0, x1] = inset(spans[i][id]),
                    w = x1 - x0,
                    n = seat(sn, id);
                if (n <= 0) return;
                const p = at(sn, id);
                const gov = ruling.has(String(id));
                const prev = i ? seat(snaps[i - 1], id) : null;
                // 승계로 이어받은 정당은 앞 정당 의석과 비교
                const preds = (S.succession || [])
                    .filter(
                        (l) =>
                            sameId(l.to, id) &&
                            i &&
                            linkStep(l, snaps, (x, pid) => seat(x, pid) > 0) === i - 1 &&
                            seat(snaps[i - 1], l.from) > 0 &&
                            !seat(sn, l.from)
                    )
                    .map((l) => l.from);
                const base = prev == null ? null : prev + preds.reduce((a2, pid) => a2 + seat(snaps[i - 1], pid), 0);
                const d = base == null || (base === 0 && !preds.length) ? null : n - base;
                const share = Math.round((n / (sn.total || 1)) * 1000) / 10;
                const coal = coals.find((c) => has(c.members, id));
                bars = (
                    <>
                        {bars}
                        <rect
                            x={String(x0 ?? '')}
                            y={y}
                            width={w}
                            height={BAR}
                            fill={String(p.color ?? '')}
                            className="hist-h-hit hist-h-bar"
                            {...infoTag(`${gov ? '★ ' : ''}${p.name}`, [
                                i18n('sim.history.12', {
                                    date: String(sn.label || sn.date || `#${i + 1}`),
                                    date2: sn.label && sn.date ? ` (${sn.date ?? ''})` : '',
                                }),
                                <>
                                    {i18n('sim.history.13')}{' '}
                                    <b>
                                        {n}
                                        {i18n('sim.party.11')}
                                    </b>
                                    {' / '}
                                    {sn.total}
                                    {i18n('sim.district.160')}
                                    {share}
                                    {'%)'}
                                </>,
                                d ? (
                                    <>
                                        {i18n('sim.history.14')}{' '}
                                        <b style={{ color: d > 0 ? '#2ecc71' : '#e74c3c' }}>
                                            {d > 0 ? '▲' : '▼'}
                                            {Math.abs(d)}
                                        </b>
                                        {preds.length
                                            ? ' ' +
                                              i18n('sim.history.15', {
                                                  name: preds.map((pid) => String(info(pid).name ?? '')).join(', '),
                                              })
                                            : ''}
                                    </>
                                ) : i && base === 0 && !preds.length ? (
                                    i18n('sim.history.16')
                                ) : (
                                    ''
                                ),
                                share > 50 ? i18n('sim.history.17') : '',
                                gov ? i18n('sim.history.18') : extOf(id) ? String(extName ?? '') : '',
                                coal ? (
                                    <>
                                        {i18n('sim.history.coal')} <b>{coal.name}</b>
                                        {sameId(coal.lead, id) ? ` · ${i18n('sim.history.lead')}` : ''}
                                    </>
                                ) : (
                                    ''
                                ),
                            ])}
                        ></rect>
                    </>
                );
                const txt = [`${p.name} ${n}`, String(n)].find((t) => labelW(t, 11.5) + 6 < w) || '';
                if (txt)
                    bars = (
                        <>
                            {bars}
                            <text
                                x={String(x0 + w / 2 ?? '')}
                                y={y + BAR / 2 + 4}
                                className="hist-h-seg"
                                style={{ fill: inkOn(p.color) }}
                                textAnchor="middle"
                            >
                                {txt}
                            </text>
                        </>
                    );
                // 증감은 막대 위에 작게
                const dTxt = d ? `${d > 0 ? '▲' : '▼'}${Math.abs(d)}` : '';
                if (dTxt && labelW(dTxt, 10) < w)
                    bars = (
                        <>
                            {bars}
                            <text x={String(x0 + w / 2 ?? '')} y={y - 5} className="hist-h-delta" textAnchor="middle">
                                {dTxt}
                            </text>
                        </>
                    );
            });
            // 막대 아래 선 — 집권(금색) · 각외협력(금색 점선) · 그 밖의 연정(연정 색). 붙어 있는 정당은 한 줄로, 떨어져 있으면 나눠 긋고 이름은 가장 긴 줄에
            const under = (list, cls, color, name) => {
                const on = list.filter((id) => seat(sn, id) > 0);
                if (!on.length) return;
                const runs = [];
                let open = null;
                ids.forEach((id) => {
                    if (!(seat(sn, id) > 0)) return;
                    if (!has(on, id)) {
                        open = null;
                        return;
                    }
                    const [x0, x1] = inset(spans[i][id]);
                    if (open) open[1] = x1;
                    else runs.push((open = [x0, x1]));
                });
                const ly = y + BAR + 5;
                runs.forEach(([x0, x1]) => {
                    bars = (
                        <>
                            {bars}
                            <line
                                x1={String(x0 ?? '')}
                                x2={String(x1 ?? '')}
                                y1={ly}
                                y2={ly}
                                className={'hist-h-under ' + cls}
                                style={color ? { stroke: `color-mix(in srgb, ${color} 80%, var(--hist-text))` } : {}}
                            ></line>
                        </>
                    );
                });
                const [x0, x1] = runs.slice().sort((p, q) => q[1] - q[0] - (p[1] - p[0]))[0],
                    sum = on.reduce((n, id) => n + seat(sn, id), 0);
                const txt = [`${name} ${sum}`, on.length > 1 ? String(sum) : ''].find(
                    (t) => t && labelW(t, 10) + 4 < x1 - x0
                );
                if (name && txt)
                    bars = (
                        <>
                            {bars}
                            <text x={(x0 + x1) / 2} y={ly + 13} className="hist-h-under-lab" textAnchor="middle">
                                {txt}
                            </text>
                        </>
                    );
            };
            coals
                .filter((c) => !c.gov)
                .forEach((c) =>
                    under(
                        c.members.filter((id) => !ruling.has(String(id))),
                        'hist-h-coal',
                        hexRgb(c.color) ? c.color : '#888888',
                        c.name
                    )
                );
            under(
                ids.filter((id) => ruling.has(String(id))),
                'hist-h-gov',
                '',
                govCoal ? govCoal.name : ''
            );
            if (govCoal) under(ids.filter(extOf), 'hist-h-ext', '', extName);
            const govNames = sn.parties.filter((p) => ruling.has(String(p.id))).map((p) => p.name);
            const dTot = i ? sn.total - snaps[i - 1].total : 0;
            labels = (
                <>
                    {labels}
                    <text x={LW} y={y + 12} className="hist-h-lab" textAnchor="end">
                        {(sn.label || sn.date || `#${i + 1}`).slice(0, 16)}
                    </text>
                </>
            );
            labels = (
                <>
                    {labels}
                    <text x={LW} y={y + 26} className="hist-h-sub" textAnchor="end">
                        {[
                            sn.label ? sn.date : '',
                            i18n('sim.history.19', {
                                total: sn.total,
                                dTot: dTot ? ` (${dTot > 0 ? '+' : ''}${dTot})` : '',
                            }),
                        ]
                            .filter(Boolean)
                            .join(' · ')
                            .slice(0, 24)}
                    </text>
                </>
            );
            // 집권 세력 이름은 처음과 바뀐 기록에만 (늘 같은 이름이 되풀이되지 않게)
            const govKey = (x) => [...new Set((x.ruling || []).map(String))].sort().join();
            if (govNames.length && (!i || govKey(sn) !== govKey(snaps[i - 1])))
                labels = (
                    <>
                        {labels}
                        <text x={LW} y={y + BAR + 10} className="hist-h-gov-lab" textAnchor="end">
                            {'★ '}
                            {govNames.join('·').slice(0, 18)}
                        </text>
                    </>
                );
        });
        const hx = X0 + CW / 2,
            half = <line x1={hx} x2={hx} y1={'15'} y2={H} className={'hist-h-half'}></line>;
        labels = (
            <>
                {labels}
                <text x={hx} y="10" className="hist-h-sub" textAnchor="middle">
                    {count ? i18n('sim.history.21', { maxTotal }) : i18n('sim.bill.7')}
                </text>
            </>
        );
        const legend = ids.map((id) => {
            const p = info(id);
            return (
                <span>
                    {dotHtml(p.color)}
                    {p.name}
                </span>
            );
        });
        // 선 설명은 도표에 나온 것만
        const some = (f) => snaps.some((sn) => (sn.coals || []).some(f)),
            key = (cls, t) => (
                <>
                    <i className={'hist-h-key ' + cls}></i>
                    {t}
                </>
            );
        const keys = HemiGameUI.joinViews(
            [
                key('', i18n('sim.history.18')),
                some((c) => c.ext.length) ? key('ext', i18n('sim.auto.23')) : '',
                some((c) => !c.gov) ? key('coal', i18n('sim.history.otherCoal')) : '',
            ].filter(Boolean),
            ' · '
        );
        return (
            <>
                <div className={'hist-legend hist-h-legend'}>
                    {legend}
                    <span className={'hist-dim hist-h-hint'}>
                        {keys} {i18n('sim.history.22')}
                        {' · '}
                        {i18n('sim.history.20')}
                    </span>
                </div>
                {'\n            '}
                <svg
                    viewBox={'0 0 ' + W + ' ' + H}
                    width={W}
                    height={H}
                    className={'hist-hist'}
                    role={'img'}
                    aria-label={i18n('sim.history.23')}
                >
                    <defs>{HemiGameUI.joinViews(defs, '')}</defs>
                    {flows}
                    {half}
                    {bars}
                    {notes}
                    {labels}
                </svg>
            </>
        );
    }

    // ---- 창당일 (의회 › 정당 카드의 "창당일", p.founded = 'YYYY-MM-DD') ----
    // 기록에 처음 나온 날보다 창당일이 이르면, 그 날짜에 "창당" 시점을 끼워 넣어 계보도가 창당일에서 시작하게 한다.
    // 기록의 날짜(게임 속 날짜 "1983년 3월 29일" · 선거 기록의 연도)를 읽어 그 사이에 넣고, 날짜를 못 읽으면 처음 나온 기록 바로 앞에.
    // 아직 의석을 얻은 적 없는 정당도 창당일이 있으면 창당 시점부터 마지막 기록까지 점선으로 이어진다
    const dateKey = (v) => {
        const t = String(v == null ? '' : v);
        let m = /(\d{1,4})\s*년\s*(\d{1,2})\s*월(?:\s*(\d{1,2})\s*일)?/.exec(t);
        if (m) return +m[1] * 10000 + +m[2] * 100 + (+m[3] || 0);
        m = /^\s*(\d{1,4})-(\d{1,2})-(\d{1,2})/.exec(t);
        if (m) return +m[1] * 10000 + +m[2] * 100 + +m[3];
        m = /^\s*(\d{3,4})\s*년?\s*$/.exec(t);
        return m ? +m[1] * 10000 : null;
    };
    const foundedOf = (p) => (/^\d{1,4}-\d{2}-\d{2}$/.test(String((p && p.founded) || '')) ? p.founded : null);
    const foundedLabel = (f) => {
        const [y, m, d] = f.split('-').map(Number);
        return HemiCalendar.named(y, m, d) || i18n('sim.history.24', { y, m, v: d });
    };
    function addFoundingPoints(points) {
        const list = (typeof simState.parties !== 'undefined' ? simState.parties : [])
            .filter(foundedOf)
            .slice()
            .sort((a, b) => dateKey(foundedOf(a)) - dateKey(foundedOf(b)));
        list.forEach((p) => {
            const id = String(p.id),
                key = dateKey(foundedOf(p));
            const firstK = points.findIndex((pt) => pt.alive.has(id));
            const keyAt = (pt) => (pt.founding ? pt.key : (dateKey(pt.date) ?? dateKey(pt.label)));
            if (firstK >= 0) {
                const k0 = keyAt(points[firstK]);
                if (k0 != null && k0 <= key) return;
            } // 이미 창당일 무렵부터 기록에 있음
            const same = points.find((pt) => pt.founding && pt.key === key);
            const info = { id: p.id, name: partyOriginalName(p), color: p.color, seats: 0 };
            if (same) {
                same.alive.set(id, info);
                return;
            }
            let at = points.findIndex((pt) => {
                const k = keyAt(pt);
                return k != null && k > key;
            });
            if (at < 0) at = points.length;
            if (firstK >= 0) at = Math.min(at, firstK);
            const prev = points[at - 1],
                next = points[at];
            // 앞뒤 기록에 모두 있는 정당은 이 시점에도 이어 둔다 (줄이 끊기지 않게)
            const alive = new Map();
            if (prev && next)
                prev.alive.forEach((v, pid) => {
                    if (next.alive.has(pid)) alive.set(pid, { ...v });
                });
            alive.set(id, info);
            points.splice(at, 0, {
                at: prev ? prev.at : next ? next.at - 1 : 0,
                label: i18n('sim.history.25'),
                date: foundedLabel(foundedOf(p)),
                founding: true,
                key,
                alive,
                snaps: [],
            });
            // 기록에 한 번도 나온 적 없는 지금 정당은 마지막 기록까지 이어 둔다
            const dissolved = p.status === 'dissolved';
            if (firstK < 0 && !dissolved && points.length - 1 > at)
                points[points.length - 1].alive.set(id, { ...info });
        });
    }

    // 당 변화 — 정당 계보도
    function lineageChart(width) {
        // 시점: 모든 원의 기록을 시간순으로, 같은 순간(3초 안)에 남긴 기록은 하나로
        const all = S.timeline.slice().sort((a, b) => a.at - b.at);
        const points = [];
        all.forEach((sn) => {
            const last = points[points.length - 1];
            if (last && sn.at - last.at < 3000) {
                last.snaps.push(sn);
                if (!last.label && sn.label) last.label = sn.label;
            } else points.push({ at: sn.at, label: sn.label, date: sn.date, snaps: [sn] });
        });
        // 시점마다 살아 있는 정당 (어느 원에든 의석이 있으면) · 그때 이름 · 색 · 의석(하원 우선)
        points.forEach((pt) => {
            pt.alive = new Map();
            pt.snaps
                .slice()
                .sort((a, b) => (a.chamber === 'house' ? -1 : 1) - (b.chamber === 'house' ? -1 : 1))
                .reverse()
                .forEach((sn) => sn.parties.forEach((p) => pt.alive.set(String(p.id), { ...p })));
            const h = pt.snaps.find((sn) => sn.chamber === 'house');
            if (h)
                h.parties.forEach((p) => {
                    const e = pt.alive.get(String(p.id));
                    if (e) e.seats = p.seats;
                });
        });
        addFoundingPoints(points);
        if (!points.length) return '';
        const ids = [];
        points.forEach((pt) =>
            pt.alive.forEach((_, id) => {
                if (!ids.includes(id)) ids.push(id);
            })
        );
        const life = {};
        ids.forEach((id) => {
            const ks = points.map((pt, k) => (pt.alive.has(id) ? k : -1)).filter((k) => k >= 0);
            life[id] = { first: ks[0], last: ks[ks.length - 1] };
        });
        // 승계마다 합쳐지는 자리: k0(앞 정당) → k1 = k0 + 1(뒤 정당). k1이 아직 없으면 다음 기록에서
        const linkK = (l) => {
            if (l.at != null) {
                let k = -1;
                points.forEach((pt, j) => {
                    if (pt.at <= l.at) k = j;
                });
                return k;
            }
            const f = life[String(l.from)],
                t = life[String(l.to)];
            if (!f || !t) return -1;
            return t.first > f.last ? f.last : Math.max(f.first, t.first - 1);
        };
        // 줄(lane) 배정 — 승계한 정당은 앞 정당이 끝난 줄을 이어 씀
        const lanes = [];
        const free = (lane, a, b) => lanes[lane].every(([x, y]) => b < x || a > y);
        const laneOf = {};
        const order = ids
            .slice()
            .sort(
                (a, b) =>
                    life[a].first - life[b].first ||
                    simState.parties.findIndex((p) => sameId(p.id, a)) -
                        simState.parties.findIndex((p) => sameId(p.id, b))
            );
        order.forEach((id) => {
            const { first, last } = life[id];
            let lane = -1;
            predOf(id)
                .map(String)
                .forEach((pid) => {
                    const l = laneOf[pid];
                    if (lane < 0 && l != null && life[pid] && life[pid].last < first && free(l, first, last)) lane = l;
                });
            if (lane < 0) {
                lane = lanes.findIndex((_, l) => free(l, first, last));
                if (lane < 0) {
                    lanes.push([]);
                    lane = lanes.length - 1;
                }
            }
            lanes[lane].push([first, last]);
            laneOf[id] = lane;
        });
        // 줄 폭 — 이름표(창당 · 당명 변경 자리의 이름)가 다음 줄을 침범하지 않게 가장 긴 이름에 맞춘다 (최대 200px).
        // 정당이 많아 화면보다 넓어지면 가로로 스크롤하고, 그래도 긴 이름은 줄 폭에 맞춰 "…"로 줄인다 (전체 이름은 마우스를 올리거나 눌러서)
        const textW = (t, px) => [...String(t)].reduce((w, c) => w + (/[\u1100-\uffff]/.test(c) ? px : px * 0.6), 0);
        const labelNames = (id) => {
            const out = [];
            let prev = null;
            points.forEach((pt) => {
                const p = pt.alive.get(id);
                if (p && (!prev || prev.name !== p.name)) out.push(p.name);
                if (p) prev = p;
            });
            return out;
        };
        const longest = Math.max(60, ...ids.map((id) => Math.max(0, ...labelNames(id).map((n) => textW(n, 12)))));
        const W0 = Math.max(320, Math.round(width || 600));
        const LW = Math.min(120, Math.round(W0 * 0.22)),
            X0 = LW + 14;
        // 화면에 다 들어가면 그 폭(최대 260px), 아니면 이름 폭(최대 200px)까지 줄이되 124px 밑으로는 줄이지 않고 가로 스크롤
        const fitLane = (W0 - X0 - 10) / Math.max(1, lanes.length),
            wantLane = Math.min(200, longest + 30);
        const laneW = fitLane >= wantLane ? Math.min(260, fitLane) : Math.max(124, fitLane);
        const W = Math.max(W0, X0 + laneW * lanes.length + 10);
        const fit = (t, px, room) => {
            if (textW(t, px) <= room) return t;
            const cs = [...String(t)];
            while (cs.length > 1 && textW(HemiGameUI.joinViews(cs, '') + '…', px) > room) cs.pop();
            return HemiGameUI.joinViews(cs, '') + '…';
        };
        const nameRoom = laneW - 18;
        const ROW = 70,
            TOP = 26,
            BW = 10;
        const xOf = (id) => X0 + laneOf[id] * laneW + 14;
        const yOf = (k) => TOP + k * ROW;
        const pending = (S.succession || []).some(
            (l) => life[String(l.from)] && life[String(l.to)] && linkK(l) >= points.length - 1
        );
        const H = yOf(points.length - 1) + (pending ? ROW + 10 : 40);
        const defs = [];
        let rows = '',
            lines = '',
            links = '',
            nodes = '';
        points.forEach((pt, k) => {
            rows = (
                <>
                    {rows}
                    <line x1={LW + 4} x2={W - 6} y1={yOf(k)} y2={yOf(k)} className={'hist-l-row'}></line>
                </>
            );
            rows = (
                <>
                    {rows}
                    <text x={LW} y={yOf(k) + 4} className="hist-h-lab" textAnchor="end">
                        {(pt.label || pt.date || `#${k + 1}`).slice(0, 14)}
                    </text>
                </>
            );
            if (pt.label && pt.date)
                rows = (
                    <>
                        {rows}
                        <text x={LW} y={yOf(k) + 17} className="hist-h-sub" textAnchor="end">
                            {String(pt.date).slice(0, 16)}
                        </text>
                    </>
                );
        });
        ids.forEach((id) => {
            const { first, last } = life[id],
                x = xOf(id);
            for (let k = first; k < last; k++) {
                const a = points[k].alive.get(id),
                    b = points[k + 1].alive.get(id);
                if (!a || !b) {
                    lines = (
                        <>
                            {lines}
                            <line
                                x1={x}
                                x2={x}
                                y1={yOf(k)}
                                y2={yOf(k + 1)}
                                stroke={String((a || b || {}).color || '#888')}
                                strokeWidth="2"
                                strokeDasharray="3 4"
                            ></line>
                        </>
                    );
                    continue;
                }
                const fill = a.color !== b.color ? gradient(a.color, b.color, defs) : String(b.color ?? '');
                lines = (
                    <>
                        {lines}
                        <rect
                            x={x - BW / 2}
                            y={yOf(k)}
                            width={BW}
                            height={ROW}
                            fill={String(fill ?? '')}
                            className="hist-h-hit"
                            {...infoTag(b.name, [
                                i18n('sim.history.26', {
                                    date: String(points[k].label || points[k].date || ''),
                                    date2: String(points[k + 1].label || points[k + 1].date || ''),
                                }),
                                i18n('sim.history.27', { seats: a.seats || 0, seats2: b.seats || 0 }),
                                a.name !== b.name
                                    ? i18n('sim.history.7', { name: String(a.name ?? ''), name2: String(b.name ?? '') })
                                    : '',
                            ])}
                        ></rect>
                    </>
                );
            }
            // 이름표: 창당한 자리 · 당명이 바뀐 자리
            for (let k = first; k <= last; k++) {
                const p = points[k].alive.get(id);
                if (!p) continue;
                const prev = k > first ? points[k - 1].alive.get(id) : null;
                const isStart = k === first,
                    renamed = prev && prev.name !== p.name;
                if (!isStart && !renamed) continue;
                const sub = isStart
                    ? (S.succession || []).some((l) => sameId(l.to, id) && linkK(l) + 1 === k)
                        ? i18n('sim.history.10')
                        : i18n('sim.history.25')
                    : `← ${prev.name}`;
                const subTxt = `${sub}${p.seats ? ' ' + i18n('sim.history.28', { seats: p.seats }) : ''}`;
                nodes = (
                    <>
                        {nodes}
                        <g
                            className="hist-h-hit"
                            {...infoTag(p.name, [
                                `${sub ?? ''} · ${(points[k].label || points[k].date || `#${k + 1}`) ?? ''}`,
                                p.seats ? i18n('sim.history.29', { seats: p.seats }) : '',
                                renamed
                                    ? i18n('sim.history.7', {
                                          name: String(prev.name ?? ''),
                                          name2: String(p.name ?? ''),
                                      })
                                    : '',
                            ])}
                        >
                            <title>{p.name}</title>
                            <circle
                                cx={x}
                                cy={yOf(k)}
                                r={isStart ? 7 : 6}
                                fill={p.color}
                                className={'hist-l-node'}
                            ></circle>
                            <text x={x + 11} y={yOf(k) - 2} className={'hist-l-name'}>
                                {fit(p.name, 12, nameRoom)}
                            </text>
                            <text x={x + 11} y={yOf(k) + 11} className={'hist-h-sub'}>
                                {fit(subTxt, 10, nameRoom)}
                            </text>
                        </g>
                    </>
                );
            }
            // 끝: 승계로 합쳐지거나, 마지막 기록 전에 사라졌으면 소멸
            const outs = (S.succession || []).filter((l) => sameId(l.from, id) && life[String(l.to)]);
            outs.forEach((l) => {
                const t = String(l.to),
                    k0 = Math.max(first, Math.min(linkK(l), last)),
                    k1 = k0 + 1,
                    x2 = xOf(t);
                const pf = points[k0].alive.get(id),
                    y1 = yOf(k0);
                if (k1 >= points.length) {
                    // 아직 다음 기록이 없음 — 다음 기록에서 합쳐질 예정
                    links = (
                        <>
                            {links}
                            <path
                                d={
                                    'M' +
                                    x +
                                    ',' +
                                    y1 +
                                    ' C' +
                                    x +
                                    ',' +
                                    (y1 + ROW * 0.45) +
                                    ' ' +
                                    x2 +
                                    ',' +
                                    (y1 + ROW * 0.35) +
                                    ' ' +
                                    x2 +
                                    ',' +
                                    (y1 + ROW * 0.8)
                                }
                                fill="none"
                                stroke={String((pf ? pf.color : '#888') ?? '')}
                                strokeWidth="3"
                                strokeDasharray="5 4"
                                opacity=".7"
                            ></path>
                        </>
                    );
                    nodes = (
                        <>
                            {nodes}
                            <text x={(x + x2) / 2} y={y1 + ROW * 0.62} className="hist-h-sub" textAnchor="middle">
                                {i18n('sim.history.30')}
                            </text>
                        </>
                    );
                    return;
                }
                const pt2 = points[k1].alive.get(t),
                    y2 = yOf(k1);
                const gid = `histlg${++gradSeq}`;
                defs.push(
                    <linearGradient id={gid} gradientUnits="userSpaceOnUse" x1={x} y1={y1} x2={x2} y2={y2}>
                        <stop offset="0" stopColor={String((pf ? pf.color : '#888') ?? '')}></stop>
                        <stop offset="1" stopColor={String((pt2 ? pt2.color : pf ? pf.color : '#888') ?? '')}></stop>
                    </linearGradient>
                );
                links = (
                    <>
                        {links}
                        <path
                            d={
                                'M' +
                                x +
                                ',' +
                                y1 +
                                ' C' +
                                x +
                                ',' +
                                (y1 + ROW * 0.55) +
                                ' ' +
                                x2 +
                                ',' +
                                (y2 - ROW * 0.55) +
                                ' ' +
                                x2 +
                                ',' +
                                y2
                            }
                            fill="none"
                            stroke={'url(#' + gid + ')'}
                            strokeWidth={BW}
                            className="hist-h-hit"
                            {...infoTag(i18n('sim.history.10'), [
                                `${(pf ? pf.name : '') ?? ''} → ${(pt2 ? pt2.name : '') ?? ''}`,
                                i18n('sim.history.31', {
                                    date: String(points[k1].label || points[k1].date || ''),
                                }),
                            ])}
                        ></path>
                    </>
                );
            });
            if (!outs.some((l) => linkK(l) >= last) && last < points.length - 1) {
                nodes = (
                    <>
                        {nodes}
                        <>
                            <text x={x} y={yOf(last) + 18} className="hist-l-end" textAnchor="middle">
                                ✕
                            </text>
                            <text x={x + 11} y={yOf(last) + 24} className={'hist-h-sub'}>
                                {i18n('sim.history.32')}
                            </text>
                        </>
                    </>
                );
            }
        });
        // 범례 — 정당마다 마지막 이름 · 색 (도표의 이름표가 줄어들어도 여기서 전체 이름을 본다)
        const legend = ids.map((id) => {
            let p = null;
            points.forEach((pt) => {
                p = pt.alive.get(id) || p;
            });
            return p ? (
                <span>
                    {dotHtml(p.color)}
                    {p.name}
                </span>
            ) : (
                ''
            );
        });
        return (
            <>
                <div className={'hist-legend hist-h-legend'}>
                    {legend}
                    <span className={'hist-dim'}>{i18n('sim.history.33')}</span>
                </div>
                {'\n            '}
                <div className={'hist-l-scroll'}>
                    <svg
                        viewBox={'0 0 ' + W + ' ' + H}
                        width={W}
                        height={H}
                        className={'hist-hist'}
                        role={'img'}
                        aria-label={i18n('sim.history.34')}
                    >
                        <defs>{HemiGameUI.joinViews(defs, '')}</defs>
                        {rows}
                        {links}
                        {lines}
                        {nodes}
                    </svg>
                </div>
            </>
        );
    }

    function renderHistory() {
        const wrap = document.getElementById('histHistWrap');
        if (!wrap) return;
        const chs = chambers();
        if (!chs.includes(ui.tlChamber)) ui.tlChamber = chs[0];
        const snaps = S.timeline.filter((x) => x.chamber === ui.tlChamber).sort((a, b) => a.at - b.at);
        const lineage = ui.histView === 'lineage';
        const title = document.getElementById('histHistTitle');
        if (title)
            title.textContent = lineage
                ? i18n('sim.history.34')
                : i18n('sim.history.35', { tlChamber: chName(ui.tlChamber) });
        const panel = document.getElementById('dispPanelTimeline');
        const width = (wrap.clientWidth || (panel && panel.clientWidth) || 600) - 4;
        const choose = (attr, value) => {
            if (attr === 'hch') {
                ui.tlChamber = value;
                renderTimeline();
                return;
            }
            if (attr === 'hview') ui.histView = value;
            else ui.seatMode = value;
            renderHistory();
        };
        const seg = (items, cur, attr) => (
            <div className={'hist-seg'}>
                {items.map(([k, t]) => (
                    <button
                        type="button"
                        className={cur === k ? 'on' : ''}
                        {...{ ['data-' + attr]: k }}
                        onClick={() => choose(attr, k)}
                    >
                        {t}
                    </button>
                ))}
            </div>
        );
        const controls = (
            <div className={'hist-h-controls'}>
                {seg(
                    [
                        ['seats', i18n('sim.history.23')],
                        ['lineage', i18n('sim.history.34')],
                    ],
                    ui.histView,
                    'hview'
                )}
                {'\n            '}
                {lineage
                    ? ''
                    : seg(
                          [
                              ['share', i18n('sim.history.36')],
                              ['count', i18n('sim.contentAssembly.4')],
                          ],
                          ui.seatMode,
                          'hmode'
                      )}
                {'\n            '}
                {!lineage && chs.length > 1
                    ? seg(
                          chs.map((c) => [c, chName(c)]),
                          ui.tlChamber,
                          'hch'
                      )
                    : ''}
            </div>
        );
        const empty = (
            <div className={'hist-empty'}>
                <div className={'hist-empty-icon'}>📈</div>
                {i18n('sim.history.37')}
                <br />
                {i18n('sim.history.38')}
            </div>
        );
        histInfo = [];
        if (typeof closeSeatInfoCard === 'function') closeSeatInfoCard();
        HemiGameUI.surface(
            wrap,
            <>
                {controls}
                {lineage
                    ? S.timeline.length
                        ? lineageChart(width)
                        : empty
                    : snaps.length
                      ? seatsChart(snaps, width)
                      : empty}
            </>
        );
        // 막대 · 흐름을 누르면 의석 정보 카드(좌석 클릭과 같은 카드)에 자세히 — 같은 조각을 다시 누르면 닫힘
        wrap.onclick = (e) => {
            const t = e.target.closest && e.target.closest('[data-histi]');
            const card = document.getElementById('seatInfoCard'),
                body = document.getElementById('seatInfoCardBody'),
                title = document.getElementById('seatInfoCardTitle');
            wrap.querySelectorAll('.hist-h-sel').forEach((x) => x.classList.remove('hist-h-sel'));
            if (!t || !card || !body) {
                if (!t && typeof closeSeatInfoCard === 'function') closeSeatInfoCard();
                return;
            }
            const info = histInfo[+t.dataset.histi];
            if (!info) return;
            if (card.style.display === 'block' && card.dataset.histi === t.dataset.histi) {
                closeSeatInfoCard();
                return;
            }
            if (typeof closeSeatInfoCard === 'function') closeSeatInfoCard();
            if (title) title.textContent = info.title;
            HemiGameUI.surface(
                body,
                info.rows.map((r) => <div>{r}</div>)
            );
            card.dataset.histi = t.dataset.histi;
            card.style.display = 'block';
            t.classList.add('hist-h-sel');
            if (typeof positionFloatingBox === 'function') positionFloatingBox(card, e.clientX, e.clientY);
        };
    }
    function showHistoryTab() {
        const btn = document.getElementById('dispTabTimeline');
        if (btn) btn.style.display = '';
        try {
            switchDispTab('timeline');
        } catch (e) {
            /* 시각 화면 없음 */
        }
        setTimeout(renderHistory, 60);
    }
    function dotHtml(c) {
        return <i className={'hist-dot'} style={{ background: String(c ?? '') }}></i>;
    }
    function changeTable(snaps) {
        const show = snaps.slice(-8);
        const ids = [];
        show.forEach((sn) =>
            sn.parties.forEach((p) => {
                if (!ids.some((x) => sameId(x, p.id))) ids.push(p.id);
            })
        );
        const seat = (sn, id) => (sn.parties.find((x) => sameId(x.id, id)) || {}).seats || 0;
        const info = (id) => {
            for (let i = show.length - 1; i >= 0; i--) {
                const p = show[i].parties.find((x) => sameId(x.id, id));
                if (p) return p;
            }
            return { name: '?', color: '#888' };
        };
        ids.sort((a, b) => seat(show[show.length - 1], b) - seat(show[show.length - 1], a));
        return (
            <>
                <div className={'hist-tablewrap'}>
                    <table className={'hist-table'}>
                        <thead>
                            <tr>
                                <th>{i18n('sim.mainContentSetup.2')}</th>
                                {show.map((sn) => (
                                    <th title={sn.date}>{(sn.label || sn.date || '').slice(0, 10)}</th>
                                ))}
                            </tr>
                        </thead>
                        {'\n            '}
                        <tbody>
                            {ids.map((id) => {
                                const p = info(id);
                                return (
                                    <tr>
                                        <td>
                                            {dotHtml(p.color)}
                                            {p.name}
                                        </td>
                                        {show.map((sn, i) => {
                                            const v = seat(sn, id),
                                                prev = i ? seat(show[i - 1], id) : null,
                                                d = prev == null ? 0 : v - prev;
                                            const gov = (sn.ruling || []).some((x) => sameId(x, id));
                                            return (
                                                <td className={gov ? 'hist-gov' : ''}>
                                                    {v || '—'}
                                                    {d ? (
                                                        <small className={d > 0 ? 'hist-up' : 'hist-down'}>
                                                            {d > 0 ? '▲' : '▼'}
                                                            {Math.abs(d)}
                                                        </small>
                                                    ) : (
                                                        ''
                                                    )}
                                                </td>
                                            );
                                        })}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
                {'\n            '}
                <div className={'hist-dim hist-small'}>{i18n('sim.history.39')}</div>
            </>
        );
    }

    function successionPanel() {
        const known = knownParties();
        const cur = simState.parties.filter((p) => p.ideologyId !== 9999 && p.status !== 'dissolved');
        const nameOf = (id) => (known.find((k) => sameId(k.id, id)) || { name: '?' }).name;
        const colorOf = (id) => (known.find((k) => sameId(k.id, id)) || { color: '#888' }).color;
        if (ui.rbPid == null || !cur.some((p) => sameId(p.id, ui.rbPid))) ui.rbPid = cur[0] ? cur[0].id : null;
        const rbParty = cur.find((p) => sameId(p.id, ui.rbPid));
        return (
            <details className="hist-fold" open={Boolean(ui.openSucc)} data-fold="openSucc">
                <summary>{i18n('sim.history.40')}</summary>
                {'\n            '}
                <div className={'hist-sub-title'}>{i18n('sim.history.41')}</div>
                {'\n            '}
                <div className={'hist-dim hist-small'} style={{ margin: '0 0 6px' }}>
                    {i18n('sim.history.42')}
                </div>
                {'\n            '}
                <div className={'hist-field'}>
                    <span>{i18n('sim.mainContentSetup.2')}</span>
                    <select data-rb={'pid'}>
                        {cur.map((p) => (
                            <option value={p.id} ref={sameId(p.id, ui.rbPid) ? HemiGameUI.preselect : undefined}>
                                {p.name}
                            </option>
                        ))}
                    </select>
                </div>
                {'\n            '}
                <div className={'hist-field'}>
                    <span>{i18n('sim.history.43')}</span>
                    <input type={'text'} data-rb={'name'} placeholder={rbParty ? rbParty.name : ''} />
                </div>
                {'\n            '}
                <div className={'hist-field'}>
                    <span>{i18n('sim.history.44')}</span>
                    <input
                        type={'color'}
                        data-rb={'color'}
                        defaultValue={rbParty && /^#[0-9a-f]{6}$/i.test(rbParty.color) ? rbParty.color : '#888888'}
                    />
                </div>
                {'\n            '}
                <button type={'button'} className={'hist-btn primary'} data-act={'rebrand'}>
                    {i18n('sim.history.10')}
                </button>
                {'\n            '}
                <div className={'hist-sub-title'} style={{ marginTop: '14px' }}>
                    {i18n('sim.history.45')}
                </div>
                {'\n            '}
                <div className={'hist-dim hist-small'} style={{ margin: '0 0 6px' }}>
                    {i18n('sim.history.46')}
                </div>
                {'\n            '}
                <div className={'hist-succ-row'}>
                    <select data-sl={'from'}>
                        {known.map((k) => (
                            <option value={k.id}>{k.name}</option>
                        ))}
                    </select>
                    <span>→</span>
                    {'\n                '}
                    <select data-sl={'to'}>
                        {known.map((k, i) => (
                            <option value={String(k.id ?? '')} ref={i === 1 ? HemiGameUI.preselect : undefined}>
                                {k.name}
                            </option>
                        ))}
                    </select>
                    {'\n                '}
                    <button type={'button'} className={'hist-btn'} data-act={'link'}>
                        {i18n('sim.history.47')}
                    </button>
                </div>
                {'\n            '}
                {(S.succession || []).map((l) => (
                    <div className={'hist-snap'}>
                        {dotHtml(colorOf(l.from))}
                        <span>{nameOf(l.from)}</span>
                        <span className={'hist-dim'}>→</span>
                        {dotHtml(colorOf(l.to))}
                        <span style={{ flex: '1' }}>{nameOf(l.to)}</span>
                        <button
                            data-ic={''}
                            type={'button'}
                            className={'hist-x'}
                            data-unlink={String(l.id ?? '')}
                            title={i18n('sim.history.48')}
                        >
                            ✕
                        </button>
                    </div>
                ))}
                {'\n        '}
            </details>
        );
    }

    function renderTimeline() {
        const box = document.getElementById('contentTimeline');
        if (!box) return;
        const chs = chambers();
        if (!chs.includes(ui.tlChamber)) ui.tlChamber = chs[0];
        const snaps = S.timeline.filter((x) => x.chamber === ui.tlChamber).sort((a, b) => a.at - b.at);
        const recCount = (typeof simState.elecRecords !== 'undefined' ? simState.elecRecords : []).filter(
            (r) => r && r.chamberType && !S.timeline.some((x) => x.source === 'rec:' + r.id)
        ).length;
        HemiGameUI.surface(
            box,
            <>
                <div className={'hist-intro'}>{i18n('sim.history.49')}</div>
                {'\n            '}
                {chs.length > 1 ? (
                    <div className={'system-radio-group hist-tabs'}>
                        {chs.map((c) => (
                            <button
                                type={'button'}
                                className={'system-radio-btn ' + (ui.tlChamber === c ? 'active' : '')}
                                data-tlch={c}
                            >
                                {chName(c)}
                            </button>
                        ))}
                    </div>
                ) : (
                    ''
                )}
                {'\n            '}
                <div className={'hist-actions'}>
                    {'\n                '}
                    <button type={'button'} className={'hist-btn primary'} data-act={'snap'}>
                        {i18n('sim.history.50')}
                    </button>
                    {'\n                '}
                    <button type="button" className="hist-btn" data-act="import" disabled={!recCount}>
                        {i18n('sim.history.51')}
                        {recCount ? ` (${recCount})` : ''}
                    </button>
                    {'\n            '}
                </div>
                {'\n            '}
                <div className={'hist-card hist-histnote'}>
                    <span>{i18n('sim.history.52')}</span>
                    <button type={'button'} className={'hist-btn'} data-act={'showhist'}>
                        {i18n('sim.history.53')}
                    </button>
                </div>
                {'\n            '}
                {snaps.length ? <div className={'hist-card'}>{changeTable(snaps)}</div> : ''}
                {'\n            '}
                {successionPanel()}
                {'\n            '}
                {snaps.length ? (
                    <details className={'hist-fold'}>
                        <summary>{i18n('sim.history.55', { count: snaps.length })}</summary>
                        {'\n                '}
                        {snaps
                            .slice()
                            .reverse()
                            .map((sn) => (
                                <div className={'hist-snap'}>
                                    <input
                                        type={'text'}
                                        defaultValue={sn.label}
                                        placeholder={sn.date || i18n('sim.history.56')}
                                        data-label={String(sn.id ?? '')}
                                    />
                                    <span className={'hist-dim'}>
                                        {sn.date}
                                        {' · '}
                                        {sn.total}
                                        {i18n('sim.party.11')}
                                        {sn.source === 'election'
                                            ? ' ' + i18n('sim.history.57')
                                            : sn.source === 'succession'
                                              ? ' ' + i18n('sim.history.58')
                                              : String(sn.source).startsWith('rec:')
                                                ? ' ' + i18n('sim.history.59')
                                                : ''}
                                    </span>
                                    <button
                                        data-ic={''}
                                        type={'button'}
                                        className={'hist-x'}
                                        data-del={String(sn.id ?? '')}
                                        title={i18n('sim.history.60')}
                                    >
                                        ✕
                                    </button>
                                </div>
                            ))}
                        {'\n            '}
                    </details>
                ) : (
                    <div className={'hist-empty'}>
                        <div className={'hist-empty-icon'}>📈</div>
                        {i18n('sim.history.37')}
                        <br />
                        {i18n('sim.history.61')}
                    </div>
                )}
            </>
        );
        box.querySelectorAll('[data-tlch]').forEach((b) => {
            b.onclick = () => {
                ui.tlChamber = b.dataset.tlch;
                renderTimeline();
            };
        });
        box.querySelector('[data-act="showhist"]').onclick = showHistoryTab;
        box.querySelector('[data-act="snap"]').onclick = () => {
            const n = record('', 'manual', false);
            if (!n) showCustomAlert(i18n('sim.history.62'));
            renderTimeline();
        };
        const imp = box.querySelector('[data-act="import"]');
        if (imp)
            imp.onclick = () => {
                const n = importRecords();
                showCustomAlert(n ? i18n('sim.history.63', { v: n }) : i18n('sim.history.64'));
                renderTimeline();
            };
        box.querySelectorAll('[data-label]').forEach((i) => {
            i.onchange = () => {
                const sn = S.timeline.find((x) => x.id === i.dataset.label);
                if (sn) sn.label = i.value.trim();
                renderTimeline();
            };
        });
        box.querySelectorAll('[data-del]').forEach((b) => {
            b.onclick = () => {
                S.timeline = S.timeline.filter((x) => x.id !== b.dataset.del);
                renderTimeline();
            };
        });
        box.querySelectorAll('[data-fold]').forEach((d) =>
            d.addEventListener('toggle', () => {
                ui[d.dataset.fold] = d.open;
            })
        );
        const rbSel = box.querySelector('[data-rb="pid"]');
        if (rbSel)
            rbSel.onchange = () => {
                ui.rbPid = rbSel.value;
                renderTimeline();
            };
        const rb = box.querySelector('[data-act="rebrand"]');
        if (rb)
            rb.onclick = () => {
                const name = box.querySelector('[data-rb="name"]').value.trim();
                const color = box.querySelector('[data-rb="color"]').value;
                const p = simState.parties.find((x) => sameId(x.id, ui.rbPid));
                if (!p) {
                    showCustomAlert(i18n('sim.history.65'));
                    return;
                }
                if (!name) {
                    showCustomAlert(i18n('sim.history.66'));
                    return;
                }
                showCustomConfirm(
                    i18n('sim.history.68', {
                        name: p.name,
                        name2: name,
                        color: color && color !== p.color ? ' ' + i18n('sim.history.67') : '',
                    }),
                    () => {
                        rebrand(p.id, name, color);
                        renderTimeline();
                    }
                );
            };
        const lk = box.querySelector('[data-act="link"]');
        if (lk)
            lk.onclick = () => {
                const from = box.querySelector('[data-sl="from"]').value,
                    to = box.querySelector('[data-sl="to"]').value;
                if (!from || !to || from === to) {
                    showCustomAlert(i18n('sim.history.69'));
                    return;
                }
                if ((S.succession || []).some((l) => sameId(l.from, from) && sameId(l.to, to))) {
                    showCustomAlert(i18n('sim.history.70'));
                    return;
                }
                const toNum = (v) => (/^\d+$/.test(v) ? Number(v) : v);
                S.succession = (S.succession || []).concat([
                    { id: uid(), from: toNum(from), to: toNum(to), at: Date.now() },
                ]);
                renderTimeline();
            };
        box.querySelectorAll('[data-unlink]').forEach((b) => {
            b.onclick = () => {
                S.succession = (S.succession || []).filter((l) => l.id !== b.dataset.unlink);
                renderTimeline();
            };
        });
        renderHistory();
    }

    // ================= 탭 =================
    function el(html) {
        return HemiGameUI.firstNode(html);
    }
    function addTab(mainId, afterId, main, sub, id, label) {
        const host = document.getElementById(mainId);
        const bar = host && host.querySelector(':scope > .sub-tab-container');
        if (!bar) return;
        const btn = el(
            <button
                className="sub-tab-btn"
                id={'subTab' + id}
                ref={HemiGameUI.inlineHandler('onclick', "switchSubTab('" + main + "','" + sub + "')")}
            >
                {label}
            </button>
        );
        const after = afterId && document.getElementById(afterId);
        if (after && after.nextSibling) bar.insertBefore(btn, after.nextSibling);
        else bar.appendChild(btn);
        host.appendChild(el(<div id={'content' + id} className={'sub-tab-content'}></div>));
    }
    addTab('mainContentSetup', 'subTabList', 'setup', 'timeline', 'Timeline', i18n('sim.history.196'));
    // 오른쪽 시각 화면 탭 "세력 변화" — 정당 역사 도표 (아래로 스크롤)
    (function addDispTab() {
        const after = document.getElementById('dispTabRegion') || document.getElementById('dispTabCabinet');
        if (!after) return;
        const btn = el(
            <button
                className="disp-tab-btn"
                id="dispTabTimeline"
                data-tab="timeline"
                style={{ display: 'none' }}
                ref={HemiGameUI.inlineHandler('onclick', "switchDispTab('timeline')")}
            >
                <span className={'disp-tab-label'}>{i18n('sim.history.196')}</span>
                <span
                    data-ic=""
                    className="disp-tab-close"
                    ref={HemiGameUI.inlineHandler('onclick', "event.stopPropagation();closeDispTab('timeline')")}
                >
                    ✕
                </span>
            </button>
        );
        after.parentElement.insertBefore(btn, after.nextSibling);
        const ref = document.getElementById('dispPanelRegion') || document.getElementById('dispPanelCabinet');
        if (!ref) return;
        ref.parentElement.insertBefore(
            el(
                <div className={'disp-panel'} id={'dispPanelTimeline'}>
                    <div className={'chamber-box hist-hist-box'}>
                        {'\n            '}
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                marginBottom: '8px',
                            }}
                        >
                            <h3 style={{ margin: '0', border: 'none', padding: '0' }}>
                                <span className={'tno-prompt'}>{'> '}</span>
                                <span id={'histHistTitle'}>{i18n('sim.history.196')}</span>
                            </h3>
                        </div>
                        {'\n            '}
                        <div id={'histHistWrap'}></div>
                    </div>
                </div>
            ),
            ref.nextSibling
        );
    })();
    // 오른쪽 시각 화면 탭 "국가 순위" — 세계 › 국가 순위에서 고친 순위표를 크게 본다
    (function addRankDispTab() {
        const after = document.getElementById('dispTabTimeline') || document.getElementById('dispTabCabinet');
        if (!after) return;
        after.parentElement.insertBefore(
            el(
                <button
                    className="disp-tab-btn"
                    id="dispTabRanking"
                    data-tab="ranking"
                    style={{ display: 'none' }}
                    ref={HemiGameUI.inlineHandler('onclick', "switchDispTab('ranking')")}
                >
                    <span className={'disp-tab-label'}>{i18n('sim.history.197')}</span>
                    <span
                        data-ic=""
                        className="disp-tab-close"
                        ref={HemiGameUI.inlineHandler('onclick', "event.stopPropagation();closeDispTab('ranking')")}
                    >
                        ✕
                    </span>
                </button>
            ),
            after.nextSibling
        );
        const ref = document.getElementById('dispPanelTimeline') || document.getElementById('dispPanelCabinet');
        if (!ref) return;
        ref.parentElement.insertBefore(
            el(
                <div className={'disp-panel'} id={'dispPanelRanking'}>
                    <div className={'chamber-box hist-rank-box'}>
                        {'\n            '}
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                marginBottom: '8px',
                            }}
                        >
                            <h3 style={{ margin: '0', border: 'none', padding: '0' }}>
                                <span className={'tno-prompt'}>{'> '}</span>
                                <span id={'histRankTitle'}>{i18n('sim.history.197')}</span>
                            </h3>
                        </div>
                        {'\n            '}
                        <div id={'histRankWrap'}></div>
                    </div>
                </div>
            ),
            ref.nextSibling
        );
    })();
    // 오른쪽 시각 화면 탭 "위키 틀" — 원내 구성 틀 미리보기
    (function addWikiDispTab() {
        const after = document.getElementById('dispTabTimeline') || document.getElementById('dispTabCabinet');
        if (!after) return;
        after.parentElement.insertBefore(
            el(
                <button
                    className="disp-tab-btn"
                    id="dispTabWiki"
                    data-tab="wiki"
                    style={{ display: 'none' }}
                    ref={HemiGameUI.inlineHandler('onclick', "switchDispTab('wiki')")}
                >
                    <span className={'disp-tab-label'}>{i18n('sim.history.198')}</span>
                    <span
                        data-ic=""
                        className="disp-tab-close"
                        ref={HemiGameUI.inlineHandler('onclick', "event.stopPropagation();closeDispTab('wiki')")}
                    >
                        ✕
                    </span>
                </button>
            ),
            after.nextSibling
        );
        const ref = document.getElementById('dispPanelTimeline') || document.getElementById('dispPanelCabinet');
        if (!ref) return;
        ref.parentElement.insertBefore(
            el(
                <div className={'disp-panel'} id={'dispPanelWiki'}>
                    <div className={'chamber-box'}>
                        {'\n            '}
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                marginBottom: '8px',
                            }}
                        >
                            <h3 style={{ margin: '0', border: 'none', padding: '0' }}>
                                <span className={'tno-prompt'}>{'> '}</span>
                                {i18n('sim.history.198')}
                            </h3>
                        </div>
                        {'\n            '}
                        <div id={'histWikiWrap'}></div>
                    </div>
                </div>
            ),
            ref.nextSibling
        );
    })();
    addTab('mainContentSetup', 'subTabTimeline', 'setup', 'wikibox', 'Wikibox', i18n('sim.history.198'));
    // 세계 (1.6.5) — 국가 아래 새 메인 메뉴: 국가 순위 · 진영
    (function addWorldMain() {
        const nationBtn = document.getElementById('mainTabNation'),
            nationContent = document.getElementById('mainContentNation');
        if (!nationBtn || !nationContent) return;
        // 경제 — 자리 · 색만 잡아 둔 잠긴 메뉴 (국가 다음, 세계 앞). 누르면 안내만 뜬다
        const eco = el(
            <button
                className="main-tab-btn"
                id="mainTabEconomy"
                title={i18n('sim.history.199')}
                ref={HemiGameUI.inlineHandler('onclick', 'histEconomyLocked()')}
            >
                {i18n('sim.history.200')}
            </button>
        );
        nationBtn.parentElement.insertBefore(eco, nationBtn.nextSibling);
        nationBtn.parentElement.insertBefore(
            el(
                <button
                    className="main-tab-btn"
                    id="mainTabWorld"
                    ref={HemiGameUI.inlineHandler('onclick', "switchMainTab('world')")}
                >
                    {i18n('sim.history.201')}
                </button>
            ),
            eco.nextSibling
        );
        nationContent.parentElement.insertBefore(
            el(
                <div id={'mainContentWorld'} className={'main-tab-content'}>
                    <div className={'sub-tab-container'}></div>
                </div>
            ),
            nationContent.nextSibling
        );
        try {
            if (!viewState.currentSubTab.world) viewState.currentSubTab.world = 'ranking';
        } catch (e) {
            /* main.js 없음 */
        }
    })();
    const origSetLogoBg = window.setLogoBg;
    if (typeof origSetLogoBg === 'function')
        window.setLogoBg = function () {
            const r = origSetLogoBg.apply(this, arguments);
            try {
                renderWikiPreview();
            } catch (e) {
                /* 아직 없음 */
            }
            return r;
        };
    window.histEconomyLocked = () => {
        try {
            showCustomAlert(i18n('sim.history.202'));
        } catch (e) {
            /* 알림 없음 */
        }
    };
    addTab('mainContentWorld', null, 'world', 'ranking', 'Ranking', i18n('sim.history.197'));
    addTab('mainContentWorld', 'subTabRanking', 'world', 'blocs', 'Blocs', i18n('sim.history.191'));
    const origSwitch = window.switchSubTab;
    window.switchSubTab = function (main, sub) {
        const r = origSwitch.apply(this, arguments);
        if (main === 'setup' && sub === 'timeline') {
            renderTimeline();
            showHistoryTab();
        }
        if (main === 'setup' && sub === 'wikibox') {
            renderWikibox();
            showWikiTab();
        }
        if (main === 'world' && sub === 'ranking') {
            renderRanking();
            showRankTab();
        }
        if (main === 'world' && sub === 'blocs') {
            renderBlocs();
            showRankTab();
        }
        return r;
    };
    const origDisp = window.switchDispTab;
    window.switchDispTab = function (tab) {
        const r = origDisp.apply(this, arguments);
        if (tab === 'timeline') setTimeout(renderHistory, 30);
        if (tab === 'ranking') renderRankBoard();
        if (tab === 'wiki') renderWikiPreview();
        return r;
    };
    let resizeTimer = 0;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            if (document.getElementById('dispPanelTimeline')?.classList.contains('active')) renderHistory();
        }, 150);
    });
    function refresh() {
        renderTimeline();
        renderWikibox();
        renderRanking();
        renderBlocs();
    }
    // 정당 카드에서 창당일을 바꾸면 계보도를 바로 다시 그림
    const origUpdateParty = window.updateParty;
    if (typeof origUpdateParty === 'function')
        window.updateParty = function (i, k) {
            const r = origUpdateParty.apply(this, arguments);
            if (k === 'founded' && document.getElementById('dispPanelTimeline')?.classList.contains('active'))
                renderHistory();
            return r;
        };
    window.HemiHistory = {
        get timeline() {
            return S.timeline;
        },
        get ranking() {
            return S.ranking;
        },
        get wiki() {
            return S.wiki;
        },
        record: (label) => {
            const n = record(label || '', 'manual', false);
            renderTimeline();
            return n;
        },
    };

    const style = document.createElement('style');
    style.textContent = `
        #contentTimeline, #contentWikibox, #contentRanking, #contentBlocs { --hist-line: #333; --hist-soft: rgba(255,255,255,.03); --hist-dim: #888; --hist-text: #ddd; --hist-acc: var(--tno-neon); }
        html[data-theme-family="modern"] #contentTimeline, html[data-theme-family="modern"] #contentWikibox, html[data-theme-family="modern"] #contentRanking, html[data-theme-family="modern"] #contentBlocs { --hist-line: var(--m-border); --hist-soft: var(--m-surface-2); --hist-dim: var(--m-text-3); --hist-text: var(--m-text); --hist-acc: var(--m-accent); }
        .hist-intro { color: var(--hist-dim); font-size: .78rem; line-height: 1.6; margin: 8px 0 10px; }
        .hist-dim { color: var(--hist-dim); font-size: .8rem; } .hist-small { font-size: .72rem; margin-top: 6px; }
        .hist-tabs { margin-bottom: 10px; }
        .hist-actions { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0; }
        .hist-btn { cursor: pointer; font-family: inherit; font-size: .85rem; padding: 8px 12px; background: transparent; border: 1px solid var(--hist-line); color: var(--hist-text); }
        .hist-btn.primary { border-color: var(--hist-acc); color: var(--hist-acc); }
        .hist-btn:disabled { opacity: .4; cursor: default; }
        .hist-card { border: 1px solid var(--hist-line); padding: 10px; margin-bottom: 10px; background: var(--hist-soft); }
        .hist-card-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; color: var(--hist-text); font-size: .9rem; }
        .hist-card-head b { font-weight: normal; }
        .hist-seg { display: inline-flex; border: 1px solid var(--hist-line); }
        .hist-seg button { cursor: pointer; font-family: inherit; font-size: .75rem; padding: 3px 10px; background: transparent; border: none; color: var(--hist-dim); }
        .hist-seg button.on { background: var(--hist-acc); color: #000; }
        .hist-chart { width: 100%; height: auto; display: block; }
        .hist-ax { font-size: 10px; fill: var(--hist-dim); } .hist-ax-dim { opacity: .7; }
        .hist-half { stroke: var(--hist-text); stroke-dasharray: 3 3; opacity: .5; }
        .hist-histnote { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; font-size: .82rem; color: var(--hist-text); }
        #dispPanelTimeline, #dispPanelRanking { --hist-line: #333; --hist-soft: rgba(255,255,255,.03); --hist-dim: #888; --hist-text: #ddd; --hist-acc: var(--tno-neon); }
        html[data-theme-family="modern"] #dispPanelTimeline, html[data-theme-family="modern"] #dispPanelRanking { --hist-line: var(--m-border); --hist-soft: var(--m-surface-2); --hist-dim: var(--m-text-3); --hist-text: var(--m-text); --hist-acc: var(--m-accent); }
        /* 오른쪽 순위표 — 넓은 화면에 맞춰 크게 */
        #dispPanelRanking .hist-rk { padding: 18px 20px; }
        #dispPanelRanking .hist-rk-title { font-size: 1.5rem; margin-bottom: 8px; }
        #dispPanelRanking .hist-rk-blocs { font-size: .85rem; margin-bottom: 14px; }
        #dispPanelRanking .hist-rk-row { grid-template-columns: 2.2em 2.4em minmax(0, 1fr) minmax(60px, 34%) 3em 2.8em; gap: 12px; padding: 10px 8px 10px 12px; font-size: 1.05rem; border-left-width: 5px; }
        #dispPanelRanking .hist-rk-no { font-size: 1.2rem; }
        #dispPanelRanking .hist-rk-flagimg { width: 2.2em; height: 1.47em; }
        #dispPanelRanking .hist-rk-flag { font-size: 1.5rem; }
        #dispPanelRanking .hist-rk-bar { height: 9px; }
        #dispPanelRanking .hist-rk-ideo { font-size: .75rem; }
        #dispPanelRanking .hist-rk-mv { font-size: .8rem; }
        /* 왼쪽 국가 순위 편집 */
        .hist-re-head .hist-actions { margin: 8px 0 0; }
        .hist-re-hint { font-size: .72rem; color: var(--hist-dim); margin: 0 0 6px; }
        .hist-re-list { border-top: 1px solid var(--hist-line); }
        .hist-re-row { display: grid; grid-template-columns: 1.6em 2.8em minmax(0, 1fr) auto 1.9em; grid-template-areas: "no flag name score del" "no flag meta meta meta"; gap: 5px 6px; align-items: center; padding: 7px 4px 7px 6px; border-left: 4px solid var(--bloc); border-bottom: 1px solid var(--hist-line); }
        .hist-re-row.self { background: color-mix(in srgb, var(--hist-acc) 8%, transparent); }
        .hist-re-row:hover { background: color-mix(in srgb, var(--bloc) 7%, transparent); }
        .hist-re-no { grid-area: no; align-self: start; padding-top: 6px; text-align: center; font-size: .85rem; color: var(--hist-dim); }
        .hist-re-row:nth-child(-n+5) .hist-re-no { color: #e0b030; }
        .hist-re-flag { grid-area: flag; position: relative; display: flex; align-items: center; justify-content: center; align-self: stretch; min-height: 30px; border: 1px dashed var(--hist-line); cursor: pointer; }
        .hist-re-flag:hover { border-color: var(--hist-acc); }
        .hist-re-flag.self { cursor: default; border-style: solid; opacity: .75; }
        .hist-re-flag .hist-rk-flagimg { width: 30px; height: 20px; }
        .hist-re-unflag { position: absolute; top: -6px; right: -6px; width: 16px; height: 16px; line-height: 14px; padding: 0; font-size: 11px; border-radius: 50%; border: 1px solid var(--hist-line); background: var(--hist-soft, #111); color: var(--hist-text); cursor: pointer; }
        .hist-re-name { grid-area: name; min-width: 0; box-sizing: border-box; }
        .hist-re-score { grid-area: score; display: inline-flex; align-items: stretch; border: 1px solid var(--hist-line); }
        .hist-re-score button { cursor: pointer; width: 22px; padding: 0; background: transparent; border: none; color: var(--hist-dim); font-family: inherit; font-size: .9rem; }
        .hist-re-score button:hover { color: var(--hist-acc); }
        .hist-re-score input { width: 3.2em; min-width: 0; padding-left: 2px !important; padding-right: 2px !important; text-align: center; border: none !important; border-left: 1px solid var(--hist-line) !important; border-right: 1px solid var(--hist-line) !important; -moz-appearance: textfield; }
        .hist-re-score input::-webkit-inner-spin-button, .hist-re-score input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
        .hist-re-row > .hist-x { grid-area: del; justify-self: end; }
        .hist-re-me { grid-area: del; justify-self: center; font-size: .9rem; color: var(--hist-acc); cursor: help; }
        .hist-re-meta { grid-area: meta; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 6px; }
        .hist-re-meta select { min-width: 0; box-sizing: border-box; font-size: .8rem; }
        html[data-theme-family="modern"] .hist-re-score { border-radius: var(--m-radius-sm, 8px); overflow: hidden; }
        html[data-theme-family="modern"] .hist-re-flag { border-radius: var(--m-radius-sm, 6px); }
        .hist-hist { display: block; }
        .hist-h-hit { cursor: pointer; }
        .hist-h-hit:hover { filter: brightness(1.15); }
        .hist-h-sel:not([fill="none"]) { stroke: var(--hist-text); stroke-width: 2px; paint-order: stroke; }
        .hist-h-sel[fill="none"] { opacity: .8; }
        .hist-h-flow { fill-opacity: .24; transition: fill-opacity .12s; } .hist-h-flow:hover { fill-opacity: .4; } .hist-h-flow.hist-h-sel { fill-opacity: .5; stroke: none !important; }
        html[data-theme-mode="light"] .hist-h-flow:not(:hover, .hist-h-sel) { fill-opacity: .2; }
        .hist-h-controls { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
        .hist-h-note { font-size: 10.5px; fill: var(--hist-text); paint-order: stroke; stroke: var(--hist-bg, rgba(0,0,0,.55)); stroke-width: 3px; font-weight: bold; }
        html[data-theme-family="modern"] .hist-h-note { stroke: var(--m-surface); }
        .hist-l-scroll { overflow-x: auto; }
        .hist-l-row { stroke: var(--hist-line); stroke-dasharray: 2 4; }
        .hist-l-name { font-size: 12px; fill: var(--hist-text); font-weight: bold; paint-order: stroke; stroke: rgba(0,0,0,.4); stroke-width: 2px; }
        html[data-theme-family="modern"] .hist-l-name { stroke: var(--m-surface); stroke-width: 3px; }
        .hist-l-node { stroke: #fff; stroke-width: 2; }
        .hist-l-end { font-size: 14px; fill: #e05555; font-weight: bold; }
        .hist-sub-title { font-size: .8rem; color: var(--hist-text); margin: 6px 0 4px; }
        .hist-succ-row { display: flex; align-items: center; gap: 6px; margin: 4px 0 8px; }
        .hist-succ-row select { flex: 1; min-width: 0; }
        .hist-succ-row input[type="text"] { flex: 1; min-width: 0; }
        .hist-succ-row .hist-btn { flex: none; white-space: nowrap; }
        .hist-field select { flex: 1; min-width: 0; }
        .hist-h-legend { margin: 0 0 10px; position: sticky; top: 0; background: inherit; z-index: 1; padding: 4px 0; }
        .hist-h-chs { margin-bottom: 8px; }
        .hist-h-seg { font-size: 11.5px; font-weight: 600; pointer-events: none; }
        .hist-h-delta { font-size: 10px; font-weight: 600; fill: var(--hist-text); opacity: .85; pointer-events: none; }
        .hist-h-hint { flex-basis: 100%; font-size: .72rem; } .hist-h-key { display: inline-block; width: 18px; height: 0; margin-right: 5px; vertical-align: middle; border-top: 3px solid #e0b030; } .hist-h-key.ext { border-top-style: dashed; } .hist-h-key.coal { border-color: var(--hist-dim); }
        html[data-theme-family="modern"] .hist-h-bar { rx: 4px; }
        .hist-h-lab { font-size: 12px; font-weight: 600; fill: var(--hist-text); }
        .hist-h-sub { font-size: 10px; fill: var(--hist-dim); }
        .hist-h-gov-lab { font-size: 9.5px; fill: #e0b030; } html[data-theme-family="modern"] .hist-h-gov-lab { fill: var(--m-gold); }
        .hist-h-under { stroke: #e0b030; stroke-width: 3px; pointer-events: none; } .hist-h-ext { stroke-dasharray: 6 4; }
        .hist-h-under-lab { font-size: 10px; font-weight: 600; fill: var(--hist-text); pointer-events: none; }
        .hist-h-half { stroke: var(--hist-text); stroke-dasharray: 2 4; opacity: .35; }
        .hist-legend { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: .75rem; color: var(--hist-dim); margin-top: 4px; }
        .hist-dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 4px; vertical-align: middle; }
        .hist-tablewrap { overflow-x: auto; }
        .hist-table { border-collapse: collapse; width: 100%; font-size: .78rem; color: var(--hist-text); }
        .hist-table th, .hist-table td { padding: 4px 6px; border-bottom: 1px solid var(--hist-line); text-align: right; white-space: nowrap; }
        .hist-table th:first-child, .hist-table td:first-child { text-align: left; }
        .hist-table th { color: var(--hist-dim); font-weight: normal; }
        .hist-table td.hist-gov { font-weight: bold; }
        .hist-table small { margin-left: 3px; font-size: .68rem; } .hist-up { color: #3fbf7f; } .hist-down { color: #e05555; }
        .hist-fold { border: 1px solid var(--hist-line); padding: 0 10px; margin-bottom: 8px; }
        .hist-fold > summary { cursor: pointer; padding: 8px 0; font-size: .85rem; color: var(--hist-text); }
        .hist-fold[open] { padding-bottom: 10px; }
        .hist-snap { display: flex; align-items: center; gap: 6px; padding: 4px 0; border-bottom: 1px solid var(--hist-line); }
        .hist-snap input { flex: 1; min-width: 0; }
        .hist-snap .hist-dim { font-size: .72rem; white-space: nowrap; }
        .hist-x { cursor: pointer; background: transparent; border: 1px solid var(--hist-line); color: var(--hist-dim); font-family: inherit; padding: 1px 7px; }
        .hist-x-ph { width: 26px; }
        .hist-empty { text-align: center; padding: 26px 10px; color: var(--hist-dim); font-size: .85rem; line-height: 1.7; border: 1px dashed var(--hist-line); }
        .hist-empty-icon { font-size: 1.8rem; }
        .hist-field { display: flex; align-items: center; gap: 8px; margin: 6px 0; font-size: .82rem; color: var(--hist-dim); }
        .hist-field span { min-width: 5em; } .hist-field input { flex: 1; min-width: 0; }
        .hist-markup { width: 100%; box-sizing: border-box; min-height: 180px; font-family: monospace; font-size: .75rem; }
        /* 원내 구성 틀 — 위키 문서 모양을 따라 늘 밝은 바탕 */
        .hist-wikiwrap { display: flex; justify-content: center; }
        .nbx2 { width: 100%; max-width: 640px; background: #fff; border: 3px solid color-mix(in srgb, var(--nb-frame) 100%, #bbb); color: #222; font-family: 'Pretendard', 'Noto Sans KR', 'Malgun Gothic', sans-serif; box-sizing: border-box; text-align: center; }
        /* 네온 테마에서는 틀 안쪽 글자도 둥근모로 (라이트 · 다크는 Pretendard) */
        html:not([data-theme-family="modern"]) .nbx2 { font-family: 'NeoDunggeunmo', 'VT323', monospace; }
        html:not([data-theme-family="modern"]) .nbx2 .nb-title, html:not([data-theme-family="modern"]) .nbx2 .nb-pname, html:not([data-theme-family="modern"]) .nbx2 .nb-seat { font-weight: normal; }
        .nbx2 .nb-head { background: var(--nb-frame); color: var(--nb-ffg); display: flex; align-items: center; justify-content: center; gap: 16px; padding: 14px 20px; text-align: left; border-bottom: 1px solid rgba(0,0,0,.12); }
        .nbx2 .nb-emblem img { max-height: 60px; max-width: 96px; display: block; }
        .nbx2 .nb-sep { align-self: stretch; width: 1px; background: currentColor; opacity: .35; }
        .nbx2 .nb-nation { font-weight: 700; font-size: 16px; }
        .nbx2 .nb-title { font-weight: 800; font-size: 24px; }
        .nbx2 .nb-body > summary { list-style: none; cursor: pointer; font-weight: 700; padding: 9px 0; background: #fff; }
        .nbx2 .nb-body > summary::-webkit-details-marker { display: none; }
        .nbx2 .nb-cab { background: #dedede; padding: 10px; display: flex; flex-direction: column; gap: 4px; }
        .nbx2 .nb-cab b { font-size: 16px; } .nbx2 .nb-cab small { font-size: 13px; font-weight: 700; }
        .nbx2 .nb-sec { background: #dee5e5; font-weight: 800; font-size: 17px; padding: 8px; }
        .nbx2 .nb-row { display: grid; gap: 1px; background: rgba(255,255,255,.75); }
        .nbx2 .nb-party { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 14px 8px; min-height: 96px; }
        .nbx2 .nb-party.k1, .nbx2 .nb-party.k2 { min-height: 128px; }
        .nbx2 .nb-logo { max-height: 46px; max-width: 80%; display: block; }
        /* 흰 바탕 로고: 카드 폭을 정해 둬야 크기 정보가 없는 SVG(예: 녹색당)도 줄어들지 않는다 */
        .nbx2 .nb-logo-card { display: block; width: 72%; background: #fff; border-radius: var(--m-radius-sm, 6px); padding: 5px 10px; box-sizing: border-box; }
        .nbx2 .nb-logo-card .nb-logo { width: 100%; height: 46px; max-width: none; max-height: none; object-fit: contain; }
        .nbx2 .nb-party.k1 .nb-logo-card .nb-logo, .nbx2 .nb-party.k2 .nb-logo-card .nb-logo { height: 58px; }
        .nbx2 .nb-party.k1 .nb-logo, .nbx2 .nb-party.k2 .nb-logo { max-height: 58px; }
        .nbx2 .nb-pname { font-weight: 800; font-size: 17px; line-height: 1.2; word-break: keep-all; }
        .nbx2 .nb-party.k1 .nb-pname, .nbx2 .nb-party.k2 .nb-pname { font-size: 20px; }
        .nbx2 sup { font-size: .6em; margin-left: 1px; }
        .nbx2 .nb-seat { display: inline-block; background: #fff; border-radius: var(--m-radius-sm, 5px); padding: 1px 7px; font-weight: 800; font-size: 15px; line-height: 1.45; white-space: nowrap; }
        .nbx2 .nb-seat.split { padding: 0; display: inline-flex; overflow: hidden; border: 1.5px solid #fff; background: #fff; }
        .nbx2 .nb-seat.split > span { padding: 1px 6px; }
        .nbx2 .nb-seat.split .a { color: #fff; clip-path: polygon(0 0, 100% 0, calc(100% - 5px) 100%, 0 100%); padding-right: 9px; }
        .nbx2 .nb-small { background: #808080; color: #fff; font-weight: 800; font-size: 17px; padding: 9px; }
        .nbx2 .nb-total { background: var(--nb-frame); color: var(--nb-ffg); font-weight: 800; font-size: 17px; padding: 9px; border-top: 1px solid rgba(0,0,0,.08); }
        .nbx2 .nb-total small { font-weight: 500; opacity: .8; font-size: 12px; }
        .nbx2 .nb-notes { background: #f2f2f2; font-size: 13px; line-height: 1.75; padding: 10px 14px; color: #333; }
        .nbx2 .nb-legend { margin-top: 6px; } .nbx2 .nb-legend .nb-seat { font-size: 12px; border-color: #999; }
        .nbx2 .nb-foot { font-size: 15px; font-weight: 700; padding: 10px; border-top: 1px solid #ddd; }
        .nbx2 .nb-foot b { font-weight: 900; }
        .nbx2 .nb-fbtn { all: unset; cursor: pointer; font-weight: 500; color: #555; padding: 0 2px; border-radius: 3px; }
        .nbx2 .nb-fbtn:hover { background: rgba(0,0,0,.06); color: #111; }
        .nbx2 .nb-fbtn.on { font-weight: 900; color: #111; }
        /* 원외정당 틀 — 흰 머리(국기 + 제목), 흰 칸 세 개씩 */
        .nbx2.nbx-out { border-color: var(--nb-frame); }
        .nbx-out .nb-ohead { background: #fff; padding: 12px 16px 14px; border-bottom: 1px solid #e3e3e3; display: flex; flex-direction: column; align-items: center; gap: 8px; }
        .nbx-out .nb-oflag { max-height: 70px; max-width: 110px; display: block; }
        .nbx-out .nb-otitle { font-size: 24px; font-weight: 800; color: var(--nb-ink); }
        .nbx-out .nb-orow { display: grid; grid-template-columns: repeat(3, 1fr); border-top: 1px solid #e3e3e3; }
        .nbx-out .nb-ocell { background: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 12px 8px; min-height: 120px; }
        .nbx-out .nb-ocell + .nb-ocell { border-left: 1px solid #e3e3e3; }
        .nbx-out .nb-oempty { background: #f4f4f4; }
        .nbx-out .nb-ologo { max-height: 52px; max-width: 86%; display: block; object-fit: contain; }
        .nbx-out .nb-ocard { display: block; width: 72%; border-radius: var(--m-radius-sm, 6px); padding: 5px 8px; box-sizing: border-box; }
        .nbx-out .nb-ocard .nb-ologo { width: 100%; height: 44px; max-width: none; max-height: none; }
        .nbx-out .nb-oname { font-size: 17px; font-weight: 800; word-break: keep-all; }
        .nbx-out .nb-oabbr { font-size: 16px; font-weight: 800; }
        .nbx-out .nb-oempty-all { background: #fff; padding: 22px 12px; color: #555; font-size: 14px; line-height: 1.7; border-top: 1px solid #e3e3e3; }
        .nbx-out .nb-oempty-all small { color: #888; }
        #dispPanelWiki .hist-wikiwrap { padding: 4px 0 10px; }
        .hist-wk-form .hist-field > span:first-child { min-width: 5.2em; }
        .hist-wk-form .hist-field input[type=text] { flex: 1; min-width: 0; }
        .hist-wk-form .hist-field input[type=checkbox] { flex: none; width: 16px; height: 16px; margin: 0; }
        @media (max-width: 520px) { .nbx2 .nb-pname { font-size: 15px; } .nbx2 .nb-party.k1 .nb-pname, .nbx2 .nb-party.k2 .nb-pname { font-size: 17px; } .nbx2 .nb-title { font-size: 20px; } }
        /* 냉전 국가 순위 */
        .hist-rk { border: 1px solid var(--hist-line); background: var(--hist-soft); padding: 12px; }
        .hist-rk-title { font-size: 1.15rem; text-align: center; color: var(--hist-text); letter-spacing: 2px; margin-bottom: 6px; }
        .hist-rk-blocs { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 12px; font-size: .74rem; color: var(--hist-dim); margin-bottom: 10px; }
        .hist-rk-blocs i { display: inline-block; width: 10px; height: 10px; margin-right: 4px; vertical-align: middle; }
        .hist-rk-row { display: grid; grid-template-columns: 1.8em 1.7em minmax(0, 1fr) minmax(36px, 70px) 2.4em 2.4em; align-items: center; gap: 6px; padding: 6px 4px 6px 8px; border-left: 4px solid var(--bloc); border-bottom: 1px solid var(--hist-line); font-size: .85rem; color: var(--hist-text); }
        .hist-rk-row.self { background: color-mix(in srgb, var(--hist-acc) 10%, transparent); }
        .hist-rk-no { font-size: 1rem; color: var(--hist-dim); text-align: center; }
        .hist-rk-row:nth-child(-n+5) .hist-rk-no { color: #e0b030; }
        html[data-theme-mode="light"] :is(.hist-rk-row:nth-child(-n+5) .hist-rk-no, .hist-re-row:nth-child(-n+5) .hist-re-no) { color: var(--m-gold); }
        .hist-rk-flag { font-size: 1.1rem; text-align: center; } .hist-rk-flagimg { width: 1.6em; height: 1.07em; object-fit: cover; display: block; box-shadow: 0 0 0 1px rgba(127,127,127,.35); }
        .hist-rk-e-flag { position: relative; display: flex; align-items: center; justify-content: center; height: 30px; border: 1px dashed var(--hist-line); cursor: pointer; }
        .hist-rk-e-flag.self { cursor: default; border-style: solid; opacity: .7; }
        .hist-rk-e-flag .hist-rk-flagimg { width: 30px; height: 20px; }
        .hist-rk-e-unflag { position: absolute; top: -6px; right: -6px; width: 16px; height: 16px; line-height: 14px; padding: 0; font-size: 11px; border-radius: 50%; border: 1px solid var(--hist-line); background: var(--hist-soft, #111); color: var(--hist-text); cursor: pointer; }
        .hist-rk-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .hist-rk-name em { font-style: normal; font-size: .68rem; color: var(--hist-acc); border: 1px solid var(--hist-acc); padding: 0 4px; margin-left: 4px; }
        .hist-rk-bloc { font-size: .7rem; color: var(--hist-dim); }
        .hist-rk-bar { height: 6px; background: rgba(127,127,127,.2); } .hist-rk-bar span { display: block; height: 100%; background: var(--bloc); }
        .hist-rk-score { text-align: right; }
        .hist-rk-mv { font-size: .72rem; text-align: right; color: var(--hist-dim); } .hist-rk-mv.up { color: #3fbf7f; } .hist-rk-mv.down { color: #e05555; }
        .hist-rk-ideo { display: block; font-size: .66rem; color: var(--hist-dim); overflow: hidden; text-overflow: ellipsis; }
        .hist-bloc-bar { display: flex; height: 14px; gap: 1px; margin: 6px 0; background: rgba(127,127,127,.15); }
        .hist-bloc-bar span { display: block; height: 100%; }
        .hist-bloc { border: 1px solid var(--hist-line); border-left: 5px solid var(--bloc); padding: 10px; margin-bottom: 10px; background: var(--hist-soft); }
        .hist-bloc-head { display: flex; align-items: center; gap: 6px; }
        .hist-bloc-head input[type=color] { width: 34px; height: 30px; padding: 0; border: none; background: none; cursor: pointer; flex-shrink: 0; }
        .hist-bloc-name { flex: 1; min-width: 0; font-size: .95rem; }
        .hist-bloc-desc { width: 100%; box-sizing: border-box; margin: 6px 0 2px; font-size: .8rem; }
        .hist-ichip { display: inline-flex; align-items: center; gap: 4px; font-size: .78rem; padding: 3px 4px 3px 9px; border: 1px solid var(--bloc); color: var(--hist-text); }
        .hist-ichip small { color: var(--hist-dim); }
        .hist-ichip button { cursor: pointer; border: none; background: transparent; color: var(--hist-dim); font-family: inherit; padding: 0 3px; }
        html[data-theme-family="modern"] .hist-bloc { border-radius: var(--m-radius-lg, 12px); }
        html[data-theme-family="modern"] .hist-ichip { border-radius: var(--m-radius-lg, 999px); }
        .hist-rk-edit { display: grid; grid-template-columns: 3em minmax(0, 1fr) minmax(0, 1fr) 3.8em; grid-template-areas: "flag name name del" "flag bloc ideo score"; gap: 5px 6px; align-items: center; padding: 6px 0; border-bottom: 1px dashed var(--hist-line); }
        .hist-rk-edit > .hist-rk-e-flag { grid-area: flag; height: 100%; min-height: 30px; }
        .hist-rk-edit > .hist-rk-e-name { grid-area: name; }
        .hist-rk-edit > .hist-rk-e-bloc { grid-area: bloc; }
        .hist-rk-edit > .hist-rk-e-ideo { grid-area: ideo; }
        .hist-rk-edit > .hist-rk-e-score { grid-area: score; }
        .hist-rk-edit > .hist-x, .hist-rk-edit > .hist-x-ph { grid-area: del; justify-self: end; }
        .hist-rk-edit input, .hist-rk-edit select { min-width: 0; box-sizing: border-box; }
        html[data-theme-family="modern"] .hist-btn, html[data-theme-family="modern"] .hist-x { border-radius: var(--m-radius-sm, 8px); }
        html[data-theme-family="modern"] .hist-btn.primary { background: var(--m-accent); color: var(--m-on-accent); border-color: var(--m-accent); }
        html[data-theme-family="modern"] .hist-card, html[data-theme-family="modern"] .hist-fold, html[data-theme-family="modern"] .hist-rk, html[data-theme-family="modern"] .hist-empty { border-radius: var(--m-radius-lg, 12px); }
        html[data-theme-family="modern"] .hist-seg { border-radius: var(--m-radius-lg, 999px); overflow: hidden; }
        html[data-theme-family="modern"] .hist-seg button.on { color: var(--m-on-accent); }
        html[data-theme-family="modern"] .hist-rk-name em { border-radius: var(--m-radius-lg, 999px); }
    `;
    document.head.appendChild(style);
    window.addEventListener('load', () => setTimeout(refresh, 0));
})();
