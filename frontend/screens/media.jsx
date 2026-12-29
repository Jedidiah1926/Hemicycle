// ===== 여론 › 언론사 · 여론조사 (1.7.2) =====
// - 여론 › 언론사: 언론사 만들기 · 고치기 · 폐간(이름 · 로고 · 창간일 · 본사 · 유형 · 정치 성향 · 정당 선호도 · 신뢰도 · 영향력 · 독자층),
//   언론사별 기사 목록과 보도 기록, 언론 자유도 · 검열 · 활동 금지 · 폐쇄 명령.
// - 여론 › 여론조사: 조사 기관과 조사 결과(정당 지지율 · 국정 지지율 · 선거 후보). 실제 지지율에서 표본을 뽑아 발표 수치를 만들고, 고칠 수도 있다.
//   발표 수치는 따로 저장되고 실제 지지율은 바뀌지 않는다.
// - 기사(js/news.js)를 발행할 때 등록한 언론사면 adjust()가 효과를 바꾸고, gate()가 발행을 막을지 정한다.
//   등록하지 않은 언론사 이름이면 예전과 똑같다.
// 세이브의 media 칸에 저장. js/news.js 다음에 읽는다.
/* global parties, ideologies, elecStore, govType, presElectionCandidates, presUnionProb, presElectionChamberBasis, resolveElectionCandidate,
   districtTendencyValue, partyRunsInChamber, showCustomAlert, showCustomConfirm, showKbdToast, elecSwitchSub, i18n */
(function () {
    'use strict';
    const NW = window.HemiNews;
    if (!NW || !NW.util) return;
    const {
        esc,
        r1,
        clamp,
        today,
        todayStr,
        keyOf,
        strOf,
        labelOf,
        dayNum,
        realParties,
        partyById,
        isGov,
        probOf,
        targets,
        chambers,
        chName,
        districtList,
        shrinkImage,
        readArticle,
        getPal,
        download,
        fileBase,
        effectText,
        TYPES,
        TYPE_LABEL,
    } = NW.util;
    const toast = (t) => {
        if (typeof showKbdToast === 'function') showKbdToast(t);
    };
    const num = (v, d, a, b) => {
        const n = Number(v);
        return v !== '' && v != null && Number.isFinite(n) ? clamp(n, a, b) : d;
    };
    const signed = (v) => (v > 0 ? '+' : '') + v;

    const OUTLET_TYPES = [
        ['newspaper', i18n('sim.media.tNewspaper')],
        ['broadcast', i18n('sim.media.tBroadcast')],
        ['agency', i18n('sim.media.tAgency')],
        ['online', i18n('sim.media.tOnline')],
    ];
    const OUTLET_TYPE = Object.fromEntries(OUTLET_TYPES);
    const AGES = [
        ['y', i18n('sim.media.ageY')],
        ['m', i18n('sim.media.ageM')],
        ['s', i18n('sim.media.ageS')],
    ];
    const METHODS = [
        ['phone', i18n('sim.media.mPhone')],
        ['ars', i18n('sim.media.mArs')],
        ['online', i18n('sim.media.mOnline')],
        ['face', i18n('sim.media.mFace')],
        ['mixed', i18n('sim.media.mMixed')],
    ];
    const METHOD = Object.fromEntries(METHODS);
    // 조사 방식마다 다른 점 — dk: 모름 · 무응답이 나오는 정도, err: 표본 오차에 곱함
    const opinion = HemiElection.opinion;
    const KINDS = [
        ['party', i18n('sim.media.kParty')],
        ['approval', i18n('sim.media.kApproval')],
        ['candidate', i18n('sim.media.kCandidate')],
    ];
    const KIND = Object.fromEntries(KINDS);

    // ---------------------------------------------------------------
    // 상태
    // ---------------------------------------------------------------
    const fresh = () => ({
        outlets: [],
        agencies: [],
        polls: [],
        effect: true,
        hideActual: false,
        seq: 0,
        press: {
            freedom: 70,
            cost: true,
            censor: { on: false, mode: 'block', gov: true, types: [], parties: [] },
            log: [],
        },
    });
    let M = fresh();
    let ui = freshUi();
    function freshUi() {
        return {
            view: 'outlets',
            edit: null,
            rec: null,
            recType: '',
            q: '',
            showClosed: true,
            pview: 'polls',
            poll: null,
            agency: null,
            sel: null,
            pkind: '',
        };
    }
    const arr = (v) => (Array.isArray(v) ? v : []);
    function cleanOutlet(o) {
        return {
            id: String(o.id || newId('ol')),
            name: String(o.name || ''),
            logo: String(o.logo || ''),
            founded: String(o.founded || ''),
            hq: String(o.hq || ''),
            type: OUTLET_TYPE[o.type] ? o.type : 'newspaper',
            lean: num(o.lean, 0, -100, 100),
            prefs: o.prefs && typeof o.prefs === 'object' ? { ...o.prefs } : {},
            trust: num(o.trust, 50, 0, 100),
            influence: num(o.influence, 50, 0, 100),
            reach: num(o.reach, 30, 0, 100),
            ages: arr(o.ages).filter((a) => AGES.some((x) => x[0] === a)),
            readers: String(o.readers || ''),
            desc: String(o.desc || ''),
            status: ['active', 'suspended', 'closed', 'shut'].includes(o.status) ? o.status : 'active',
            until: o.until == null ? null : Number(o.until),
            log: arr(o.log),
        };
    }
    function cleanAgency(o) {
        return {
            id: String(o.id || newId('ag')),
            name: String(o.name || ''),
            logo: String(o.logo || ''),
            founded: String(o.founded || ''),
            hq: String(o.hq || ''),
            method: METHOD[o.method] ? o.method : 'phone',
            n: Math.round(num(o.n, 1000, 1, 1e7)),
            bias: o.bias && typeof o.bias === 'object' ? { ...o.bias } : {},
            desc: String(o.desc || ''),
            closed: !!o.closed,
        };
    }
    function cleanPoll(o) {
        return {
            id: String(o.id || newId('pl')),
            kind: KIND[o.kind] ? o.kind : 'party',
            ch: String(o.ch || 'house'),
            target: String(o.target || 'cabinet'),
            race: String(o.race || 'pres'),
            title: String(o.title || ''),
            agencyId: String(o.agencyId || ''),
            clientId: String(o.clientId || ''),
            from: String(o.from || ''),
            to: String(o.to || ''),
            date: String(o.date || ''),
            n: Math.round(num(o.n, 1000, 1, 1e7)),
            moe: o.moe === '' || o.moe == null ? null : num(o.moe, null, 0, 100),
            method: METHOD[o.method] ? o.method : 'phone',
            resp: o.resp === '' || o.resp == null ? null : num(o.resp, null, 0, 100),
            note: String(o.note || ''),
            rows: arr(o.rows).map((r) => ({
                key: String(r.key || ''),
                name: String(r.name || ''),
                color: String(r.color || '#888'),
                actual: r.actual == null ? null : Number(r.actual),
                value: num(r.value, 0, 0, 100),
            })),
            status: o.status === 'published' ? 'published' : 'draft',
        };
    }
    function load(src) {
        const f = fresh();
        if (!src || typeof src !== 'object') return f;
        const s = JSON.parse(JSON.stringify(src)),
            p = s.press || {},
            c = p.censor || {};
        const out = { ...f, effect: s.effect !== false, hideActual: !!s.hideActual, seq: Number(s.seq) || 0 };
        M = out;
        out.outlets = arr(s.outlets).filter(Boolean).map(cleanOutlet);
        out.agencies = arr(s.agencies).filter(Boolean).map(cleanAgency);
        out.polls = arr(s.polls).filter(Boolean).map(cleanPoll);
        out.press = {
            freedom: num(p.freedom, 70, 0, 100),
            cost: p.cost !== false,
            log: arr(p.log),
            censor: {
                on: !!c.on,
                mode: c.mode === 'soften' ? 'soften' : 'block',
                gov: c.gov !== false,
                types: arr(c.types).filter((t) => TYPE_LABEL[t]),
                parties: arr(c.parties).map(String),
            },
        };
        return out;
    }
    const newId = (p) => `${p}_${Date.now().toString(36)}_${++M.seq}`;
    const isEmpty = () =>
        !M.outlets.length &&
        !M.agencies.length &&
        !M.polls.length &&
        JSON.stringify(M.press) === JSON.stringify(fresh().press) &&
        M.effect &&
        !M.hideActual;

    const origGet = window.getAppState;
    window.getAppState = function () {
        const st = origGet.apply(this, arguments);
        if (st && typeof st === 'object' && !isEmpty()) st.media = JSON.parse(JSON.stringify(M)); // 쓰지 않으면 세이브에 칸을 만들지 않는다
        return st;
    };
    const origSet = window.setAppState;
    window.setAppState = function (state) {
        const r = origSet.apply(this, arguments);
        M = load(state && state.media);
        ui = freshUi();
        NW.refresh();
        return r;
    };

    // ---------------------------------------------------------------
    // 언론사
    // ---------------------------------------------------------------
    const norm = (s) =>
        String(s || '')
            .trim()
            .toLowerCase();
    const byName = (name) => (norm(name) ? M.outlets.find((o) => norm(o.name) === norm(name)) || null : null);
    const outletById = (id) => M.outlets.find((o) => o.id === id) || null;
    const agencyById = (id) => M.agencies.find((o) => o.id === id) || null;
    const articlesOf = (o) =>
        NW.state.articles
            .filter((a) => norm(a.outlet) === norm(o.name))
            .sort(
                (a, b) => (keyOf(b.date) || 0) - (keyOf(a.date) || 0) || String(b.id).localeCompare(String(a.id))
            );
    const statusLabel = (s) =>
        ({
            active: i18n('sim.media.sActive'),
            suspended: i18n('sim.media.sSuspended'),
            closed: i18n('sim.media.sClosed'),
            shut: i18n('sim.media.sShut'),
        })[s];
    function logTo(list, kind, vars) {
        const t = today();
        list.push({ kind, key: t ? t.key : null, ...(vars || {}) });
        if (list.length > 300) list.splice(0, list.length - 300);
    }
    function logText(l) {
        const v = { title: l.title || '', name: l.name || '', from: l.from ?? '', to: l.to ?? '' };
        switch (l.kind) {
            case 'created':
                return i18n('sim.media.lCreated');
            case 'renamed':
                return i18n('sim.media.lRenamed', { from: v.from, to: v.to });
            case 'closed':
                return i18n('sim.media.lClosed');
            case 'reopened':
                return i18n('sim.media.lReopened');
            case 'shut':
                return i18n('sim.media.lShut');
            case 'suspended':
                return l.until
                    ? i18n('sim.media.lSuspendedUntil', { date: labelOf(l.until) })
                    : i18n('sim.media.lSuspended');
            case 'resumed':
                return i18n('sim.media.lResumed');
            case 'censored':
                return i18n('sim.media.lCensored', { title: v.title });
            case 'exempt':
                return i18n('sim.media.lExempt', { title: v.title });
            case 'p-shut':
                return i18n('sim.media.lpShut', { name: v.name });
            case 'p-suspended':
                return i18n('sim.media.lpSuspended', { name: v.name });
            case 'p-resumed':
                return i18n('sim.media.lpResumed', { name: v.name });
            case 'p-censorOn':
                return i18n('sim.media.lpCensorOn');
            case 'p-censorOff':
                return i18n('sim.media.lpCensorOff');
            case 'p-freedom':
                return i18n('sim.media.lpFreedom', { from: v.from, to: v.to });
            default:
                return l.kind;
        }
    }
    // 이념 목록의 순서(왼쪽 → 오른쪽)로 정당의 자리를 -100 ~ 100으로
    function partyPosition(p) {
        const list = (typeof simState.ideologies !== 'undefined' ? simState.ideologies : []).filter(
            (i) => i.id !== 9999
        );
        const i = list.findIndex(
            (x) => x.id === p.ideologyId || (x.subs || []).some((s) => s.id === p.ideologyId)
        );
        return i < 0 || list.length < 2 ? 0 : Math.round(-100 + (200 * i) / (list.length - 1));
    }
    const prefsFromLean = (lean) =>
        Object.fromEntries(
            realParties().map((p) => [p.id, Math.round(clamp(70 - Math.abs(lean - partyPosition(p)), -100, 100))])
        );
    const prefOf = (o, pid) => num(o.prefs[pid], 0, -100, 100);
    function govPref(o) {
        const g = realParties().filter(isGov);
        return g.length ? g.reduce((s, p) => s + prefOf(o, p.id), 0) / g.length : 0;
    }
    const leanLabel = (v) =>
        v <= -60
            ? i18n('sim.media.leanFarL')
            : v <= -20
              ? i18n('sim.media.leanL')
              : v < 20
                ? i18n('sim.media.leanC')
                : v < 60
                  ? i18n('sim.media.leanR')
                  : i18n('sim.media.leanFarR');

    // ---- 기사 효과: 언론사의 힘 × 보도 성향 × 언론 자유 · 검열 ----
    // 영향력 50 · 신뢰도 50 · 도달률 30%가 기준(×1)
    const power = opinion.power;
    const isGovEffect = (ef) => ef.target === 'approval' || isGov(partyById(ef.partyId));
    function factor(o, ef) {
        const pref = ef.target === 'approval' ? govPref(o) : prefOf(o, ef.partyId);
        return opinion.factor(o, pref, Number(ef.delta) || 0, isGovEffect(ef), M.press.freedom);
    }
    function censorHit(a) {
        const hit = opinion.censorship(a, M.press.censor, isGovEffect, partyById);
        if (!hit) return '';
        if (hit.kind === 'type') return i18n('sim.media.hitType', { type: TYPE_LABEL[a.type] });
        if (hit.kind === 'government') return i18n('sim.media.hitGov');
        return i18n('sim.media.hitParty', { party: partyById(hit.id).name });
    }
    function adjust(a) {
        const list = a.effects || [];
        if (!M.effect) return list;
        const o = byName(a.outlet),
            soft = M.press.censor.mode === 'soften' && !!censorHit(a);
        if (!o && !soft) return list;
        return list.map((ef) => ({
            ...ef,
            delta: r1((Number(ef.delta) || 0) * (o ? factor(o, ef) : 1) * (soft ? 0.5 : 1)),
        }));
    }
    // 발행을 막는 까닭 ('' = 발행해도 됨)
    function gate(a) {
        const o = byName(a.outlet);
        if (o && o.status !== 'active')
            return i18n('sim.media.gateOutlet', { name: o.name, status: statusLabel(o.status) });
        const hit = M.press.censor.mode === 'block' ? censorHit(a) : '';
        if (!hit) return '';
        a.censored = { key: today()?.key ?? null };
        if (o) logTo(o.log, 'censored', { title: a.title || '' });
        return i18n('sim.media.gateCensor', { why: hit });
    }
    // 이 언론사가 기사에 나오는 정당 · 정부를 어떻게 다루는지
    function tones(o, a) {
        const ids = new Set(
            [
                ...(a.links?.parties || []),
                ...(a.effects || []).filter((ef) => ef.target === 'party').map((ef) => ef.partyId),
            ].map(String)
        );
        const out = [...ids]
            .map(partyById)
            .filter(Boolean)
            .map((p) => ({ name: p.name, s: prefOf(o, p.id) }));
        if (a.links?.gov || (a.effects || []).some((ef) => ef.target === 'approval'))
            out.push({ name: i18n('sim.media.gov'), s: govPref(o) });
        return out;
    }
    const toneLabel = (s) =>
        s >= 20
            ? i18n('sim.media.toneGood')
            : s <= -20
              ? i18n('sim.media.toneBad')
              : i18n('sim.media.toneNeutral');
    const toneClass = (s) => (s >= 20 ? 'good' : s <= -20 ? 'bad' : '');
    const toneHtml = (o, a) =>
        HemiGameUI.joinViews(
            tones(o, a).map((t) => (
                <span className={HemiGameUI.label('md-tone ' + toneClass(t.s))}>
                    {t.name} {toneLabel(t.s)}
                </span>
            )),
            ' '
        );
    function badges(a) {
        const o = byName(a.outlet);
        return (
            <>
                {HemiGameUI.content(
                    a.censored && a.status !== 'published' ? (
                        <span className={'md-badge bad'}>{i18n('sim.media.bCensored')}</span>
                    ) : (
                        ''
                    )
                )}
                {HemiGameUI.content(
                    o && o.status !== 'active' ? <span className={'md-badge'}>{statusLabel(o.status)}</span> : ''
                )}
                {HemiGameUI.content(o ? toneHtml(o, a) : '')}
            </>
        );
    }
    function editorNote(a) {
        const o = byName(a.outlet),
            hit = censorHit(a),
            parts = [];
        if (o && o.status !== 'active')
            parts.push(
                <div className={'md-warn'}>
                    {i18n('sim.media.gateOutlet', { name: o.name, status: statusLabel(o.status) })}
                </div>
            );
        if (hit)
            parts.push(
                <div className={'md-warn'}>
                    {M.press.censor.mode === 'block'
                        ? i18n('sim.media.gateCensor', { why: hit })
                        : i18n('sim.media.softCensor', { why: hit })}
                </div>
            );
        if (o) {
            const adj = effectText({ effects: adjust(a) });
            parts.push(
                <div className={'nw-dim nw-small'}>
                    {i18n('sim.media.noteOutlet', { name: o.name, power: power(o).toFixed(2) })} {toneHtml(o, a)}
                    {adj ? (
                        <>
                            <br />
                            {i18n('sim.media.noteEffect', { effect: adj })}
                        </>
                    ) : (
                        ''
                    )}
                </div>
            );
        }
        return HemiGameUI.joinViews(parts, '');
    }

    // ---- 상태 바꾸기 ----
    function setFreedom(v, quiet) {
        const from = M.press.freedom,
            to = Math.round(clamp(v));
        if (from === to) return;
        M.press.freedom = to;
        if (!quiet) logTo(M.press.log, 'p-freedom', { from, to });
    }
    // 정부 조치의 대가 — 언론 자유도와 내각 · 정부 수반의 지지율이 떨어진다
    function pay(freedom, appr) {
        if (!M.press.cost) return;
        setFreedom(M.press.freedom - freedom);
        if (appr) targets().forEach((t) => NW.addApproval(t.key, -appr));
    }
    const costText = (f, a) =>
        M.press.cost ? '\n' + i18n('sim.media.costLine', { freedom: f, approval: a }) : '';
    function closeOutlet(o) {
        o.status = 'closed';
        o.until = null;
        logTo(o.log, 'closed');
        NW.refresh();
    }
    function shutOutlet(o) {
        o.status = 'shut';
        o.until = null;
        logTo(o.log, 'shut');
        logTo(M.press.log, 'p-shut', { name: o.name });
        pay(10, 2);
        NW.refresh();
    }
    function suspendOutlet(o, days) {
        const t = today();
        o.status = 'suspended';
        o.until = days > 0 && t ? addDays(t.key, days) : null;
        logTo(o.log, 'suspended', { until: o.until });
        logTo(M.press.log, 'p-suspended', { name: o.name });
        pay(5, 1);
        NW.refresh();
    }
    function resumeOutlet(o) {
        const gov = o.status !== 'closed';
        o.status = 'active';
        o.until = null;
        logTo(o.log, gov ? 'resumed' : 'reopened');
        if (gov) logTo(M.press.log, 'p-resumed', { name: o.name });
        NW.refresh();
    }
    const addDays = (key, days) => HemiCalendar.addDays(key, days);
    const origAdvance = window.advanceNationDate;
    if (typeof origAdvance === 'function')
        window.advanceNationDate = function () {
            const r = origAdvance.apply(this, arguments),
                t = today();
            const due = t ? M.outlets.filter((o) => o.status === 'suspended' && o.until && o.until <= t.key) : [];
            due.forEach(resumeOutlet);
            return r;
        };

    // ---------------------------------------------------------------
    // 여론조사
    // ---------------------------------------------------------------
    const DK = 'dk';
    const autoMoe = opinion.margin;
    const moeOf = (p) => (p.moe != null ? p.moe : autoMoe(p.n));
    const dkRow = (v) => ({
        key: DK,
        name: i18n('sim.media.dk'),
        color: '#8a8f98',
        actual: r1(Math.max(0, v)),
        value: 0,
    });
    // 실제 값 — 합이 100을 넘으면 100에 맞추고, 모자라면 나머지가 모름 · 무응답
    function withRest(rows) {
        const sum = rows.reduce((s, r) => s + r.actual, 0);
        if (sum > 100)
            rows.forEach((r) => {
                r.actual = (r.actual / sum) * 100;
            });
        rows.forEach((r) => {
            r.actual = r1(r.actual);
        });
        return [...rows, dkRow(100 - rows.reduce((s, r) => s + r.actual, 0))];
    }
    const row = (key, name, color, actual) => ({
        key: String(key),
        name,
        color: color || '#888',
        actual: Number(actual) || 0,
        value: 0,
    });
    function raceList() {
        const out = [['pres', i18n('sim.media.racePres')]];
        chambers().forEach((ch) =>
            districtList(ch).forEach((d) =>
                out.push([`d:${ch}:${d.key}`, `${chambers().length > 1 ? chName(ch) + ' · ' : ''}${d.name}`])
            )
        );
        return out;
    }
    const raceLabel = (race) =>
        race === 'pres'
            ? i18n('sim.media.racePres')
            : (() => {
                  const [, ch, ...k] = race.split(':'),
                      key = k.join(':'),
                      d = districtList(ch).find((x) => String(x.key) === key);
                  return d ? d.name : key;
              })();
    function actualRows(p) {
        if (p.kind === 'approval') {
            const v = clamp(NW.approval(p.target) || 0),
                dk = 7;
            return [
                row('yes', i18n('sim.media.approve'), '#3b9ddd', (v * (100 - dk)) / 100),
                row('no', i18n('sim.media.disapprove'), '#e5604d', ((100 - v) * (100 - dk)) / 100),
                dkRow(dk),
            ].map((r) => ({ ...r, actual: r1(r.actual) }));
        }
        if (p.kind === 'candidate') {
            if (p.race === 'pres') {
                let list = [];
                try {
                    list = presElectionCandidates();
                } catch (e) {
                    /* 대선 없음 */
                }
                const st = simState.elecStore[simState.presElectionChamberBasis] || {};
                return withRest(
                    list
                        .map((x) => {
                            const c = resolveElectionCandidate(x);
                            return row(
                                x.id,
                                c.name ? `${c.name} (${x.name})` : x.name,
                                x.color,
                                presUnionProb(x, st)
                            );
                        })
                        .filter((r) => r.actual > 0)
                );
            }
            const [, ch, ...k] = p.race.split(':'),
                key = k.join(':');
            const P = window.HemiPeople,
                ids = (P && P.candidates && P.candidates[ch] && P.candidates[ch][key]) || [];
            const person = (pid) =>
                (P ? P.people : []).find((h) => ids.includes(h.id) && String(h.partyId) === String(pid));
            return withRest(
                simState.parties
                    .filter((x) => partyRunsInChamber(x, ch))
                    .map((x) => {
                        const h = person(x.id);
                        return row(
                            x.id,
                            h && h.name ? `${h.name} (${x.name})` : x.name,
                            x.color,
                            districtTendencyValue(key, ch, x.id)
                        );
                    })
                    .filter((r) => r.actual > 0)
            );
        }
        return withRest(
            realParties()
                .map((x) => row(x.id, x.name, x.color, probOf(x, p.ch)))
                .filter((r) => r.actual > 0)
        );
    }
    const fit = opinion.fit;
    function sample(p) {
        opinion.sample(p, agencyById(p.agencyId)?.bias, gameSession.random);
    }
    const pollTitle = (p) =>
        p.title ||
        (p.kind === 'party'
            ? i18n('sim.media.ptParty', { chamber: chambers().length > 1 ? ` (${chName(p.ch)})` : '' })
            : p.kind === 'approval'
              ? i18n('sim.media.ptApproval', {
                    who: (targets().find((t) => t.key === p.target) || { label: '' }).label,
                })
              : i18n('sim.media.ptCandidate', { race: raceLabel(p.race) }));
    const ranked = (p) => p.rows.filter((r) => r.key !== DK).sort((a, b) => b.value - a.value);
    function leadText(p) {
        const [a, b] = ranked(p);
        if (!a || !b) return '';
        const d = r1(a.value - b.value);
        return d <= r1(moeOf(p) * 2)
            ? i18n('sim.media.leadIn', { a: a.name, b: b.name, gap: d })
            : i18n('sim.media.leadOut', { a: a.name, b: b.name, gap: d });
    }
    const pollSort = (a, b) =>
        (keyOf(b.date) || 0) - (keyOf(a.date) || 0) || String(b.id).localeCompare(String(a.id));
    const published = () => M.polls.filter((p) => p.status === 'published').sort(pollSort);
    const meanMiss = (p) => {
        const l = p.rows.filter((r) => r.actual != null && r.key !== DK);
        return l.length ? r1(l.reduce((s, r) => s + Math.abs(r.value - r.actual), 0) / l.length) : null;
    };
    function pollBlank() {
        const ag = M.agencies.find((a) => !a.closed),
            t = today();
        const p = cleanPoll({
            id: newId('pl'),
            kind: 'party',
            ch: chambers()[0] || 'house',
            target: targets()[0]?.key,
            agencyId: ag?.id,
            method: ag?.method,
            n: ag?.n,
            date: todayStr(),
            to: todayStr(),
            from: t ? strOf(addDays(t.key, -2)) : '',
        });
        p.rows = actualRows(p);
        sample(p);
        return p;
    }
    function pollArticle(p) {
        const ag = agencyById(p.agencyId),
            client = outletById(p.clientId),
            rk = ranked(p);
        const body = [
            i18n('sim.media.artBody1', {
                agency: ag ? ag.name : i18n('sim.media.agencyNone'),
                client: client ? i18n('sim.media.artClient', { name: client.name }) : '',
                title: pollTitle(p),
                result: rk
                    .slice(0, 6)
                    .map((r) => `${r.name} ${r.value}%`)
                    .join(', '),
            }),
            leadText(p),
            i18n('sim.media.artBody2', {
                from: labelOf(keyOf(p.from)) || labelOf(keyOf(p.date)),
                to: labelOf(keyOf(p.to)) || labelOf(keyOf(p.date)),
                n: p.n.toLocaleString(),
                method: METHOD[p.method],
                moe: moeOf(p),
            }),
        ]
            .filter(Boolean)
            .join('\n\n');
        NW.compose({
            title: rk[0]
                ? i18n('sim.media.artTitle', {
                      agency: ag ? ag.name : '',
                      a: rk[0].name,
                      av: rk[0].value,
                      b: rk[1] ? ` · ${rk[1].name} ${rk[1].value}%` : '',
                  }).trim()
                : pollTitle(p),
            subtitle: pollTitle(p),
            body,
            outlet: client ? client.name : '',
            type: 'politics',
            links: {
                parties: p.rows
                    .map((r) => partyById(r.key))
                    .filter(Boolean)
                    .slice(0, 4)
                    .map((x) => x.id),
                people: [],
                gov: p.kind === 'approval',
                bills: [],
            },
        });
    }

    // ---------------------------------------------------------------
    // 화면 공통
    // ---------------------------------------------------------------
    const host = (k) => document.getElementById('elecSub' + k);
    const seg = (cur, list, attr) => (
        <div className={'nw-seg md-seg'}>
            {list.map(([k, l]) => (
                <button
                    {...HemiGameUI.fields('button', { type: 'button', [attr]: k, class: cur === k ? 'on' : '' })}
                >
                    {l}
                </button>
            ))}
        </div>
    );
    const opts = (list, cur) =>
        list.map(([k, l]) => (
            <option
                {...HemiGameUI.fields('option', {
                    value: esc(k),
                    ...HemiGameUI.props(String(cur) === String(k) ? 'selected' : ''),
                })}
            >
                {l}
            </option>
        ));
    const logo = (o, cls) =>
        o.logo ? (
            <img className={HemiGameUI.label('md-logo ' + (cls || ''))} src={o.logo} alt={''} />
        ) : (
            <span className={HemiGameUI.label('md-logo md-logo-ph ' + (cls || ''))} aria-hidden={'true'}>
                {(o.name || '?').trim().charAt(0) || '?'}
            </span>
        );
    const slider = (key, label, v, min, max, hint) => (
        <div className={'md-slide'}>
            <label className={'nw-lab'}>{label}</label>
            <div className={'nw-row'}>
                <input
                    type={'range'}
                    min={HemiGameUI.label(min)}
                    max={HemiGameUI.label(max)}
                    step={'1'}
                    defaultValue={HemiGameUI.label(v)}
                    data-s={HemiGameUI.label(key)}
                    aria-label={label}
                />
                <input
                    className={'nw-in nw-num'}
                    type={'number'}
                    min={HemiGameUI.label(min)}
                    max={HemiGameUI.label(max)}
                    step={'1'}
                    defaultValue={HemiGameUI.label(v)}
                    data-sn={HemiGameUI.label(key)}
                    aria-label={label}
                />
            </div>
            {hint ? <div className={'nw-dim nw-small'}>{hint}</div> : ''}
        </div>
    );
    // 슬라이더와 숫자 칸을 묶는다 — set(key, 값)
    function bindSliders(box, set) {
        box.querySelectorAll('[data-s]').forEach((s) => {
            const n = box.querySelector(`[data-sn="${CSS.escape(s.dataset.s)}"]`);
            s.oninput = () => {
                n.value = s.value;
                set(s.dataset.s, Number(s.value));
            };
            n.onchange = () => {
                const v = num(n.value, 0, Number(s.min), Number(s.max));
                n.value = v;
                s.value = v;
                set(s.dataset.s, v);
            };
        });
    }
    function bindLogo(box, o, rer) {
        const f = box.querySelector('[data-logo-file]');
        box.querySelector('[data-logo]').onclick = () => f.click();
        f.onchange = () => {
            const x = f.files && f.files[0];
            f.value = '';
            if (x)
                shrinkImage(x, 256, (url) => {
                    o.logo = url;
                    rer();
                });
        };
        box.querySelector('[data-logo-del]')?.addEventListener('click', () => {
            o.logo = '';
            rer();
        });
    }
    const logoField = (o) => (
        <>
            <label className={'nw-lab'}>{i18n('sim.media.logo')}</label>
            <div className={'nw-row'}>
                {logo(o, 'big')}
                <button type={'button'} className={'nw-btn'} data-logo={''}>
                    {HemiGameUI.content(
                        o.logo ? esc(i18n('sim.media.logoChange')) : esc(i18n('sim.media.logoAdd'))
                    )}
                </button>
                {o.logo ? (
                    <button type={'button'} className={'nw-btn'} data-logo-del={''}>
                        {i18n('sim.media.logoDel')}
                    </button>
                ) : (
                    ''
                )}
                <input
                    {...HemiGameUI.fields('input', {
                        type: 'file',
                        accept: 'image/*',
                        'data-logo-file': '',
                        hidden: '',
                    })}
                />
            </div>
        </>
    );
    const field = (k, label, v, ph, max) => (
        <div>
            <label className={'nw-lab'}>{label}</label>
            <input
                className={'nw-in'}
                data-f={HemiGameUI.label(k)}
                maxLength={HemiGameUI.label(max || 80)}
                defaultValue={v}
                placeholder={ph || ''}
                aria-label={label}
            />
        </div>
    );
    const dayText = (s) => (/^-?\d{1,5}$/.test(String(s).trim()) ? String(s).trim() : labelOf(keyOf(s))); // 연도만 적었으면 연도만
    const badDate = (v) => v && (keyOf(v) == null || !HemiCalendar.validKey(keyOf(v)));
    const keep = (h, fn) => {
        const sc = h.closest('.controls-content') || document.scrollingElement,
            top = sc ? sc.scrollTop : 0;
        fn();
        if (sc) sc.scrollTop = top;
    };

    // ---------------------------------------------------------------
    // 여론 › 언론사
    // ---------------------------------------------------------------
    function renderOutlets() {
        const h = host('Outlets');
        if (!h) return;
        if (ui.edit) {
            renderOutletEditor(h);
            return;
        }
        if (ui.rec && outletById(ui.rec)) {
            renderRecord(h, outletById(ui.rec));
            return;
        }
        const top = (
            <>
                <div className={'nw-intro'}>{i18n('sim.media.intro')}</div>
                {seg(
                    ui.view,
                    [
                        ['outlets', i18n('sim.media.vOutlets')],
                        ['press', i18n('sim.media.vPress')],
                    ],
                    'data-v'
                )}
            </>
        );
        HemiGameUI.surface(
            h,
            <div className={'nw-wrap'}>
                {top}
                {ui.view === 'press' ? pressHtml() : listHtml()}
            </div>
        );
        h.querySelectorAll('[data-v]').forEach((b) => {
            b.onclick = () => {
                ui.view = b.dataset.v;
                renderOutlets();
            };
        });
        if (ui.view === 'press') bindPress(h);
        else bindList(h);
    }
    function listHtml() {
        const q = norm(ui.q),
            known = new Set(M.outlets.map((o) => norm(o.name)));
        const loose = [
            ...new Set(
                NW.state.articles.map((a) => String(a.outlet || '').trim()).filter((n) => n && !known.has(norm(n)))
            ),
        ];
        const list = M.outlets.filter(
            (o) =>
                (ui.showClosed || o.status === 'active' || o.status === 'suspended') &&
                (!q || [o.name, o.hq, o.desc].some((x) => norm(x).includes(q)))
        );
        return (
            <>
                <div className={'nw-bar'}>
                    <button type={'button'} className={'nw-btn nw-primary'} data-new={''}>
                        {i18n('sim.media.newOutlet')}
                    </button>
                    {'\n                '}
                    {loose.length ? (
                        <button type={'button'} className={'nw-btn'} data-import={''} title={loose.join(', ')}>
                            {i18n('sim.media.importOutlets', { count: loose.length })}
                        </button>
                    ) : (
                        ''
                    )}
                    {'\n                '}
                    {M.outlets.length > 3 ? (
                        <input
                            className={'nw-in nw-grow'}
                            type={'search'}
                            data-q={''}
                            placeholder={i18n('sim.media.searchOutlet')}
                            defaultValue={ui.q}
                        />
                    ) : (
                        ''
                    )}
                </div>
                {'\n            '}
                <label className={'nw-check'}>
                    <input
                        {...HemiGameUI.fields('input', {
                            type: 'checkbox',
                            'data-effect': '',
                            ...HemiGameUI.props(M.effect ? 'checked' : ''),
                        })}
                    />{' '}
                    {i18n('sim.media.useEffect')}
                </label>
                {'\n            '}
                {M.outlets.some((o) => o.status === 'closed' || o.status === 'shut') ? (
                    <label className={'nw-check'}>
                        <input
                            {...HemiGameUI.fields('input', {
                                type: 'checkbox',
                                'data-closed': '',
                                ...HemiGameUI.props(ui.showClosed ? 'checked' : ''),
                            })}
                        />{' '}
                        {i18n('sim.media.showClosed')}
                    </label>
                ) : (
                    ''
                )}
                {'\n            '}
                {HemiGameUI.content(
                    HemiGameUI.joinViews(list.map(outletCard), '') || (
                        <div className={'nw-empty'}>
                            {HemiGameUI.content(
                                M.outlets.length ? esc(i18n('sim.media.noMatch')) : esc(i18n('sim.media.noOutlet'))
                            )}
                        </div>
                    )
                )}
            </>
        );
    }
    function outletCard(o) {
        const arts = articlesOf(o),
            pub = arts.filter((a) => a.status === 'published').length,
            on = o.status === 'active';
        const top = realParties()
            .map((p) => ({ p, v: prefOf(o, p.id) }))
            .filter((x) => x.v)
            .sort((a, b) => b.v - a.v);
        const chips = [...top.filter((x) => x.v > 0).slice(0, 2), ...top.filter((x) => x.v < 0).slice(-2)];
        return (
            <div className={HemiGameUI.label('md-card ' + (on ? '' : 'off'))} data-id={o.id}>
                {logo(o)}
                <div className={'md-main'}>
                    {'\n            '}
                    <div className={'nw-card-top'}>
                        <b className={'md-name'}>{o.name}</b>
                        <span className={'md-badge'}>{OUTLET_TYPE[o.type]}</span>
                        {on ? (
                            ''
                        ) : (
                            <span className={'md-badge bad'}>
                                {statusLabel(o.status)}
                                {HemiGameUI.content(o.until ? ` · ~${esc(labelOf(o.until))}` : '')}
                            </span>
                        )}
                    </div>
                    {'\n            '}
                    <div className={'nw-dim'}>
                        {[o.founded && i18n('sim.media.foundedOn', { date: dayText(o.founded) }), o.hq]
                            .filter(Boolean)
                            .join(' · ')}
                    </div>
                    {'\n            '}
                    <div className={'md-lean'} title={leanLabel(o.lean)}>
                        <span>{i18n('sim.media.left')}</span>
                        <i>
                            <b style={HemiGameUI.style('left:' + (o.lean + 100) / 2 + '%')}></b>
                        </i>
                        <span>{i18n('sim.media.right')}</span>
                        <em>{leanLabel(o.lean)}</em>
                    </div>
                    {'\n            '}
                    <div className={'md-stats'}>
                        <span>
                            {i18n('sim.media.trust')} <b>{HemiGameUI.content(o.trust)}</b>
                        </span>
                        <span>
                            {i18n('sim.media.influence')} <b>{HemiGameUI.content(o.influence)}</b>
                        </span>
                        <span>
                            {i18n('sim.media.reach')} <b>{HemiGameUI.content(o.reach)}%</b>
                        </span>
                        <span>
                            {i18n('sim.media.articles')} <b>{HemiGameUI.content(pub)}</b>
                        </span>
                    </div>
                    {'\n            '}
                    {chips.length ? (
                        <div className={'nw-row'}>
                            {chips.map((x) => (
                                <span className={HemiGameUI.label('md-tone ' + toneClass(x.v))}>
                                    <i
                                        className={'nw-dot'}
                                        style={HemiGameUI.style('background:' + esc(x.p.color))}
                                    ></i>{' '}
                                    {x.p.name} {HemiGameUI.content(signed(x.v))}
                                </span>
                            ))}
                        </div>
                    ) : (
                        ''
                    )}
                    {'\n            '}
                    <div className={'nw-row'}>
                        {'\n                '}
                        <button type={'button'} className={'nw-btn'} data-edit={''}>
                            {i18n('sim.media.edit')}
                        </button>
                        <button type={'button'} className={'nw-btn'} data-rec={''}>
                            {i18n('sim.media.records')}
                        </button>
                        {'\n                '}
                        {on ? (
                            <>
                                <button type={'button'} className={'nw-btn'} data-write={''}>
                                    {i18n('sim.media.write')}
                                </button>
                                <button type={'button'} className={'nw-btn nw-danger'} data-close={''}>
                                    {i18n('sim.media.close')}
                                </button>
                            </>
                        ) : (
                            <button type={'button'} className={'nw-btn'} data-resume={''}>
                                {HemiGameUI.content(
                                    o.status === 'closed'
                                        ? esc(i18n('sim.media.reopen'))
                                        : esc(i18n('sim.media.lift'))
                                )}
                            </button>
                        )}
                        {'\n                '}
                        <button type={'button'} className={'nw-btn nw-danger'} data-del={''}>
                            {i18n('sim.media.del')}
                        </button>
                    </div>
                </div>
            </div>
        );
    }
    function bindList(h) {
        const $ = (s) => h.querySelector(s);
        $('[data-new]').onclick = () => {
            const o = cleanOutlet({ id: newId('ol'), founded: todayStr() });
            ui.edit = { o, isNew: true };
            renderOutlets();
        };
        $('[data-import]')?.addEventListener('click', () => {
            const known = new Set(M.outlets.map((o) => norm(o.name)));
            NW.state.articles.forEach((a) => {
                const n = String(a.outlet || '').trim();
                if (n && !known.has(norm(n))) {
                    known.add(norm(n));
                    const o = cleanOutlet({ id: newId('ol'), name: n });
                    logTo(o.log, 'created');
                    M.outlets.push(o);
                }
            });
            renderOutlets();
        });
        $('[data-effect]').onchange = (e) => {
            M.effect = e.target.checked;
        };
        $('[data-closed]')?.addEventListener('change', (e) => {
            ui.showClosed = e.target.checked;
            renderOutlets();
        });
        const q = $('[data-q]');
        if (q)
            q.oninput = () => {
                ui.q = q.value;
                const at = q.selectionStart;
                renderOutlets();
                const n = h.querySelector('[data-q]');
                if (n) {
                    n.focus();
                    n.setSelectionRange(at, at);
                }
            };
        h.querySelectorAll('.md-card[data-id]').forEach((c) => {
            const o = outletById(c.dataset.id),
                on = (s, f) => c.querySelector(s)?.addEventListener('click', f);
            on('[data-edit]', () => {
                ui.edit = { o: JSON.parse(JSON.stringify(o)), isNew: false };
                renderOutlets();
            });
            on('[data-rec]', () => {
                ui.rec = o.id;
                ui.recType = '';
                renderOutlets();
            });
            on('[data-write]', () => NW.compose({ outlet: o.name }));
            on('[data-close]', () =>
                showCustomConfirm(i18n('sim.media.askClose', { name: o.name }), () => closeOutlet(o))
            );
            on('[data-resume]', () => resumeOutlet(o));
            on('[data-del]', () =>
                showCustomConfirm(i18n('sim.media.askDel', { name: o.name }), () => {
                    M.outlets = M.outlets.filter((x) => x !== o);
                    M.polls.forEach((p) => {
                        if (p.clientId === o.id) p.clientId = '';
                    });
                    NW.refresh();
                })
            );
        });
    }
    function renderOutletEditor(h) {
        const o = ui.edit.o,
            ps = realParties();
        HemiGameUI.surface(
            h,
            <div className={'nw-wrap nw-editor md-editor'}>
                {'\n            '}
                <div className={'nw-bar'}>
                    <button type={'button'} className={'nw-btn'} data-back={''}>
                        {i18n('sim.media.back')}
                    </button>
                    <b className={'nw-grow'}>
                        {HemiGameUI.content(
                            ui.edit.isNew ? esc(i18n('sim.media.newOutletH')) : esc(i18n('sim.media.editOutletH'))
                        )}
                    </b>
                </div>
                {'\n            '}
                {field('name', i18n('sim.media.name'), o.name, i18n('sim.media.namePh'), 40)}
                {'\n            '}
                <label className={'nw-lab'}>{i18n('sim.media.type')}</label>
                <div className={'nw-types'}>
                    {OUTLET_TYPES.map(([k, l]) => (
                        <button
                            type={'button'}
                            className={HemiGameUI.label('nw-chip ' + (o.type === k ? 'on' : ''))}
                            data-t={HemiGameUI.label(k)}
                        >
                            {l}
                        </button>
                    ))}
                </div>
                {'\n            '}
                {logoField(o)}
                {'\n            '}
                <div className={'md-grid2'}>
                    {field('founded', i18n('sim.media.founded'), o.founded, 'YYYY-MM-DD', 12)}
                    {field('hq', i18n('sim.media.hq'), o.hq, i18n('sim.media.hqPh'), 60)}
                </div>
                {'\n            '}
                <label className={'nw-lab'}>{i18n('sim.media.desc')}</label>
                <textarea className={'nw-in'} data-f={'desc'} rows={'2'} maxLength={'400'}>
                    {o.desc}
                </textarea>
                {'\n            '}
                <div className={'nw-sec'}>{i18n('sim.media.secLean')}</div>
                {'\n            '}
                {slider('lean', i18n('sim.media.lean'), o.lean, -100, 100, i18n('sim.media.leanHint'))}
                {'\n            '}
                <div className={'nw-row'}>
                    <button type={'button'} className={'nw-btn'} data-fill={''}>
                        {i18n('sim.media.fillPrefs')}
                    </button>
                </div>
                {'\n            '}
                {ps.length ? (
                    <>
                        <label className={'nw-lab'}>{i18n('sim.media.prefs')}</label>
                        <div className={'nw-dim nw-small'}>{i18n('sim.media.prefsHint')}</div>
                        {ps.map((p) => (
                            <div className={'md-pref'}>
                                <span>
                                    <i
                                        className={'nw-dot'}
                                        style={HemiGameUI.style('background:' + esc(p.color))}
                                    ></i>{' '}
                                    {p.name}
                                </span>
                                <input
                                    type={'range'}
                                    min={'-100'}
                                    max={'100'}
                                    step={'5'}
                                    defaultValue={HemiGameUI.label(prefOf(o, p.id))}
                                    data-s={HemiGameUI.label('p:' + esc(p.id))}
                                    aria-label={p.name}
                                />
                                <input
                                    className={'nw-in nw-num'}
                                    type={'number'}
                                    min={'-100'}
                                    max={'100'}
                                    step={'5'}
                                    defaultValue={HemiGameUI.label(prefOf(o, p.id))}
                                    data-sn={HemiGameUI.label('p:' + esc(p.id))}
                                    aria-label={p.name}
                                />
                            </div>
                        ))}
                    </>
                ) : (
                    ''
                )}
                {'\n            '}
                <div className={'nw-sec'}>{i18n('sim.media.secPower')}</div>
                {'\n            '}
                {slider('trust', i18n('sim.media.trust'), o.trust, 0, 100)}
                {slider('influence', i18n('sim.media.influence'), o.influence, 0, 100)}
                {slider('reach', i18n('sim.media.reachFull'), o.reach, 0, 100)}
                {'\n            '}
                <div className={'nw-dim nw-small'} data-power={''}></div>
                {'\n            '}
                <label className={'nw-lab'}>{i18n('sim.media.ages')}</label>
                <div className={'nw-types'}>
                    {AGES.map(([k, l]) => (
                        <button
                            type={'button'}
                            className={HemiGameUI.label('nw-chip ' + (o.ages.includes(k) ? 'on' : ''))}
                            data-age={HemiGameUI.label(k)}
                        >
                            {l}
                        </button>
                    ))}
                </div>
                {'\n            '}
                {field('readers', i18n('sim.media.readers'), o.readers, i18n('sim.media.readersPh'), 80)}
                {'\n            '}
                <div className={'nw-bar nw-foot'}>
                    <button type={'button'} className={'nw-btn'} data-back={''}>
                        {i18n('sim.media.cancel')}
                    </button>
                    <span className={'nw-grow'}></span>
                    <button type={'button'} className={'nw-btn nw-primary'} data-save={''}>
                        {i18n('sim.media.save')}
                    </button>
                </div>
            </div>
        );
        const rer = () => keep(h, () => renderOutletEditor(h));
        const showPower = () => {
            h.querySelector('[data-power]').textContent = i18n('sim.media.powerNow', {
                power: power(o).toFixed(2),
            });
        };
        showPower();
        h.querySelectorAll('[data-f]').forEach((i) => {
            i.oninput = () => {
                o[i.dataset.f] = i.value;
            };
        });
        h.querySelectorAll('[data-t]').forEach((b) => {
            b.onclick = () => {
                o.type = b.dataset.t;
                rer();
            };
        });
        h.querySelectorAll('[data-age]').forEach((b) => {
            b.onclick = () => {
                const k = b.dataset.age;
                o.ages = o.ages.includes(k) ? o.ages.filter((x) => x !== k) : [...o.ages, k];
                rer();
            };
        });
        h.querySelector('[data-fill]').onclick = () => {
            o.prefs = prefsFromLean(o.lean);
            rer();
        };
        bindSliders(h, (k, v) => {
            if (k.startsWith('p:')) o.prefs[k.slice(2)] = v;
            else o[k] = v;
            showPower();
        });
        bindLogo(h, o, rer);
        h.querySelectorAll('[data-back]').forEach((b) => {
            b.onclick = () => {
                ui.edit = null;
                renderOutlets();
            };
        });
        h.querySelector('[data-save]').onclick = () => {
            o.name = o.name.trim();
            if (!o.name) {
                showCustomAlert(i18n('sim.media.needName'));
                return;
            }
            const same = byName(o.name);
            if (same && same.id !== o.id) {
                showCustomAlert(i18n('sim.media.dupName', { name: o.name }));
                return;
            }
            if (badDate(o.founded)) {
                showCustomAlert(i18n('sim.media.badDate'));
                return;
            }
            const old = outletById(o.id);
            if (old) {
                if (old.name !== o.name) {
                    // 이름을 바꾸면 이 언론사의 기사도 따라간다
                    NW.state.articles.forEach((a) => {
                        if (norm(a.outlet) === norm(old.name)) a.outlet = o.name;
                    });
                    logTo(o.log, 'renamed', { from: old.name, to: o.name });
                }
                M.outlets[M.outlets.indexOf(old)] = cleanOutlet(o);
            } else {
                logTo(o.log, 'created');
                M.outlets.push(cleanOutlet(o));
            }
            ui.edit = null;
            toast(i18n('sim.media.saved'));
            NW.refresh();
        };
    }
    // ---- 언론사별 기사 목록 · 보도 기록 ----
    function renderRecord(h, o) {
        const all = articlesOf(o),
            pub = all.filter((a) => a.status === 'published'),
            list = all.filter((a) => !ui.recType || a.type === ui.recType);
        const sum = {};
        pub.forEach((a) =>
            (a.adj || a.effects || []).forEach((ef) => {
                const k = ef.target === 'approval' ? 'a:' + ef.which : 'p:' + ef.partyId;
                sum[k] = r1((sum[k] || 0) + (Number(ef.delta) || 0));
            })
        );
        const sums = HemiGameUI.joinViews(
            Object.entries(sum)
                .filter((x) => x[1])
                .map(([k, v]) => {
                    const n =
                        k[0] === 'p'
                            ? partyById(k.slice(2))?.name
                            : targets().find((t) => t.key === k.slice(2))?.label;
                    return n ? (
                        <span className={HemiGameUI.label('md-tone ' + (v > 0 ? 'good' : 'bad'))}>
                            {n} {HemiGameUI.content(signed(v))}
                        </span>
                    ) : (
                        ''
                    );
                }),
            ' '
        );
        const polls = M.polls.filter((p) => p.clientId === o.id && p.status === 'published').sort(pollSort);
        HemiGameUI.surface(
            h,
            <div className={'nw-wrap'}>
                <div className={'nw-bar'}>
                    <button type={'button'} className={'nw-btn'} data-back={''}>
                        {i18n('sim.media.back')}
                    </button>
                    {logo(o)}
                    <b className={'nw-grow'}>{o.name}</b>
                    {o.status === 'active' ? (
                        <button type={'button'} className={'nw-btn nw-primary'} data-write={''}>
                            {i18n('sim.media.write')}
                        </button>
                    ) : (
                        <span className={'md-badge bad'}>{statusLabel(o.status)}</span>
                    )}
                </div>
                {'\n            '}
                {o.desc ? <div className={'nw-intro'}>{o.desc}</div> : ''}
                {'\n            '}
                <div className={'md-stats'}>
                    <span>
                        {i18n('sim.media.recPub')} <b>{HemiGameUI.content(pub.length)}</b>
                    </span>
                    <span>
                        {i18n('sim.media.recDraft')} <b>{HemiGameUI.content(all.length - pub.length)}</b>
                    </span>
                    <span>
                        {i18n('sim.media.recCensored')}{' '}
                        <b>
                            {HemiGameUI.content(all.filter((a) => a.censored && a.status !== 'published').length)}
                        </b>
                    </span>
                    {TYPES.map(([k, l]) => {
                        const n = pub.filter((a) => a.type === k).length;
                        return n ? (
                            <span>
                                {l} <b>{HemiGameUI.content(n)}</b>
                            </span>
                        ) : (
                            ''
                        );
                    })}
                </div>
                {'\n            '}
                {sums ? (
                    <>
                        <label className={'nw-lab'}>{i18n('sim.media.recSum')}</label>
                        <div className={'nw-row'}>{sums}</div>
                    </>
                ) : (
                    ''
                )}
                {'\n            '}
                <div className={'nw-sec'}>{i18n('sim.media.recArticles')}</div>
                {'\n            '}
                {all.length ? (
                    <select className={'nw-in'} data-type={''} aria-label={i18n('sim.media.allTypes')}>
                        <option value={''}>{i18n('sim.media.allTypes')}</option>
                        {opts(TYPES, ui.recType)}
                    </select>
                ) : (
                    ''
                )}
                {'\n            '}
                {HemiGameUI.content(
                    list.map((a) => (
                        <button type={'button'} className={'md-row'} data-read={a.id}>
                            <span className={'nw-dim'}>{labelOf(keyOf(a.date))}</span>
                            <span className={'nw-grow'}>
                                {a.title || '—'}
                                {a.status === 'published' ? (
                                    ''
                                ) : (
                                    <>
                                        {' '}
                                        <span className={'md-badge'}>
                                            {HemiGameUI.content(
                                                a.censored
                                                    ? esc(i18n('sim.media.bCensored'))
                                                    : esc(i18n('sim.media.draft'))
                                            )}
                                        </span>
                                    </>
                                )}
                                {effectText(a) ? (
                                    <>
                                        <br />
                                        <span className={'nw-eff'}>{effectText(a)}</span>
                                    </>
                                ) : (
                                    ''
                                )}
                            </span>
                        </button>
                    )) || <div className={'nw-empty'}>{i18n('sim.media.noArticles')}</div>
                )}
                {'\n            '}
                {polls.length ? (
                    <>
                        <div className={'nw-sec'}>{i18n('sim.media.recPolls')}</div>
                        {polls.map((p) => (
                            <button type={'button'} className={'md-row'} data-poll={p.id}>
                                <span className={'nw-dim'}>{labelOf(keyOf(p.date))}</span>
                                <span className={'nw-grow'}>{pollTitle(p)}</span>
                            </button>
                        ))}
                    </>
                ) : (
                    ''
                )}
                {'\n            '}
                <div className={'nw-sec'}>{i18n('sim.media.recLog')}</div>
                {'\n            '}
                {HemiGameUI.content(
                    o.log
                        .slice()
                        .reverse()
                        .map((l) => (
                            <div className={'md-log'}>
                                <span className={'nw-dim'}>{l.key ? labelOf(l.key) : '—'}</span>
                                <span>{logText(l)}</span>
                            </div>
                        )) || <div className={'nw-empty'}>{i18n('sim.media.noLog')}</div>
                )}
            </div>
        );
        h.querySelector('[data-back]').onclick = () => {
            ui.rec = null;
            renderOutlets();
        };
        h.querySelector('[data-write]')?.addEventListener('click', () => NW.compose({ outlet: o.name }));
        h.querySelector('[data-type]')?.addEventListener('change', (e) => {
            ui.recType = e.target.value;
            renderRecord(h, o);
        });
        h.querySelectorAll('[data-read]').forEach((b) => {
            b.onclick = () => {
                const a = NW.state.articles.find((x) => x.id === b.dataset.read);
                if (a) readArticle(a);
            };
        });
        h.querySelectorAll('[data-poll]').forEach((b) => {
            b.onclick = () => showPoll(b.dataset.poll);
        });
    }
    // ---- 언론 자유 · 검열 ----
    const freedomLabel = (v) =>
        v >= 80
            ? i18n('sim.media.f5')
            : v >= 60
              ? i18n('sim.media.f4')
              : v >= 40
                ? i18n('sim.media.f3')
                : v >= 20
                  ? i18n('sim.media.f2')
                  : i18n('sim.media.f1');
    function pressHtml() {
        const P = M.press,
            c = P.censor,
            act = M.outlets.filter((o) => o.status === 'active'),
            held = M.outlets.filter((o) => o.status === 'suspended' || o.status === 'shut');
        return (
            <>
                <div className={'nw-appr'}>
                    <div className={'nw-appr-head'}>
                        <b>{i18n('sim.media.freedom')}</b>
                        <span className={'nw-dim'} data-flabel={''}>
                            {freedomLabel(P.freedom)}
                        </span>
                        <span className={'nw-grow'}></span>
                        <span className={'nw-appr-v'} data-fv={''}>
                            {HemiGameUI.content(P.freedom)}
                        </span>
                    </div>
                    {'\n                '}
                    {slider(
                        'freedom',
                        i18n('sim.media.freedom'),
                        P.freedom,
                        0,
                        100,
                        i18n('sim.media.freedomHint')
                    )}
                </div>
                {'\n            '}
                <label className={'nw-check'}>
                    <input
                        {...HemiGameUI.fields('input', {
                            type: 'checkbox',
                            'data-cost': '',
                            ...HemiGameUI.props(P.cost ? 'checked' : ''),
                        })}
                    />{' '}
                    {i18n('sim.media.useCost')}
                </label>
                {'\n            '}
                <div className={'nw-sec'}>{i18n('sim.media.censor')}</div>
                {'\n            '}
                <label className={'nw-check nw-switch'}>
                    <input
                        {...HemiGameUI.fields('input', {
                            type: 'checkbox',
                            'data-c-on': '',
                            ...HemiGameUI.props(c.on ? 'checked' : ''),
                        })}
                    />{' '}
                    {i18n('sim.media.censorOn')}
                </label>
                {'\n            '}
                <div className={HemiGameUI.label('nw-rules ' + (c.on ? '' : 'off'))}>
                    {'\n                '}
                    <div className={'nw-types'}>
                        <button
                            type={'button'}
                            className={HemiGameUI.label('nw-chip ' + (c.mode === 'block' ? 'on' : ''))}
                            data-mode={'block'}
                        >
                            {i18n('sim.media.modeBlock')}
                        </button>
                        <button
                            type={'button'}
                            className={HemiGameUI.label('nw-chip ' + (c.mode === 'soften' ? 'on' : ''))}
                            data-mode={'soften'}
                        >
                            {i18n('sim.media.modeSoften')}
                        </button>
                    </div>
                    {'\n                '}
                    <label className={'nw-check'}>
                        <input
                            {...HemiGameUI.fields('input', {
                                type: 'checkbox',
                                'data-c-gov': '',
                                ...HemiGameUI.props(c.gov ? 'checked' : ''),
                            })}
                        />{' '}
                        {i18n('sim.media.censorGov')}
                    </label>
                    {'\n                '}
                    <label className={'nw-lab'}>{i18n('sim.media.censorTypes')}</label>
                    <div className={'nw-types'}>
                        {TYPES.map(([k, l]) => (
                            <button
                                type={'button'}
                                className={HemiGameUI.label('nw-chip ' + (c.types.includes(k) ? 'on' : ''))}
                                data-ctype={HemiGameUI.label(k)}
                            >
                                {l}
                            </button>
                        ))}
                    </div>
                    {'\n                '}
                    <label className={'nw-lab'}>{i18n('sim.media.censorParties')}</label>
                    <div className={'nw-types'}>
                        {HemiGameUI.content(
                            realParties().map((p) => (
                                <button
                                    type={'button'}
                                    className={HemiGameUI.label(
                                        'nw-chip ' + (c.parties.includes(String(p.id)) ? 'on' : '')
                                    )}
                                    data-cparty={p.id}
                                    style={HemiGameUI.style('--c:' + esc(p.color))}
                                >
                                    {p.name}
                                </button>
                            )) || '—'
                        )}
                    </div>
                    {'\n            '}
                </div>
                {'\n            '}
                <div className={'nw-sec'}>{i18n('sim.media.actions')}</div>
                <div className={'nw-dim nw-small'}>{i18n('sim.media.actionsHint')}</div>
                {'\n            '}
                {act.length ? (
                    <>
                        <div className={'nw-row'}>
                            <select
                                className={'nw-in nw-grow'}
                                data-who={''}
                                aria-label={i18n('sim.media.vOutlets')}
                            >
                                {opts(act.map((o) => [o.id, o.name]))}
                            </select>
                        </div>
                        {'\n                '}
                        <div className={'nw-row'}>
                            <button type={'button'} className={'nw-btn nw-danger'} data-ban={''}>
                                {i18n('sim.media.ban')}
                            </button>
                            <select className={'nw-in'} data-days={''} aria-label={i18n('sim.media.banDays')}>
                                {opts(
                                    [
                                        ...(today()
                                            ? [
                                                  ['30', i18n('sim.media.d30')],
                                                  ['90', i18n('sim.media.d90')],
                                                  ['180', i18n('sim.media.d180')],
                                                  ['365', i18n('sim.media.d365')],
                                              ]
                                            : []),
                                        ['0', i18n('sim.media.dForever')],
                                    ],
                                    today() ? '90' : '0'
                                )}
                            </select>
                            <button type={'button'} className={'nw-btn nw-danger'} data-shut={''}>
                                {i18n('sim.media.shut')}
                            </button>
                        </div>
                    </>
                ) : (
                    <div className={'nw-empty'}>{i18n('sim.media.noActive')}</div>
                )}
                {'\n            '}
                {held.map((o) => (
                    <div className={'md-log'}>
                        <span className={'nw-grow'}>
                            {o.name}
                            {' · '}
                            {statusLabel(o.status)}
                            {HemiGameUI.content(o.until ? ` ~${esc(labelOf(o.until))}` : '')}
                        </span>
                        <button type={'button'} className={'nw-btn'} data-lift={o.id}>
                            {i18n('sim.media.lift')}
                        </button>
                    </div>
                ))}
                {'\n            '}
                <div className={'nw-sec'}>{i18n('sim.media.pressLog')}</div>
                {'\n            '}
                {HemiGameUI.content(
                    P.log
                        .slice()
                        .reverse()
                        .slice(0, 60)
                        .map((l) => (
                            <div className={'md-log'}>
                                <span className={'nw-dim'}>{l.key ? labelOf(l.key) : '—'}</span>
                                <span>{logText(l)}</span>
                            </div>
                        )) || <div className={'nw-empty'}>{i18n('sim.media.noLog')}</div>
                )}
            </>
        );
    }
    function bindPress(h) {
        const P = M.press,
            c = P.censor,
            $ = (s) => h.querySelector(s),
            rer = () => keep(h, renderOutlets);
        const from = P.freedom;
        bindSliders(h, (k, v) => {
            P.freedom = v;
            $('[data-fv]').textContent = v;
            $('[data-flabel]').textContent = freedomLabel(v);
        });
        const done = () => {
            if (P.freedom !== from) {
                const to = P.freedom;
                P.freedom = from;
                setFreedom(to);
                rer();
            }
        };
        $('[data-s="freedom"]').onchange = done;
        $('[data-sn="freedom"]').addEventListener('change', done);
        $('[data-cost]').onchange = (e) => {
            P.cost = e.target.checked;
        };
        $('[data-c-on]').onchange = (e) => {
            const on = e.target.checked,
                set = () => {
                    c.on = on;
                    logTo(P.log, on ? 'p-censorOn' : 'p-censorOff');
                    if (on) pay(15, 2);
                    NW.refresh();
                };
            if (!on) {
                set();
                return;
            }
            e.target.checked = false;
            showCustomConfirm(i18n('sim.media.askCensor') + costText(15, 2), set);
        };
        h.querySelectorAll('[data-mode]').forEach((b) => {
            b.onclick = () => {
                c.mode = b.dataset.mode;
                rer();
            };
        });
        $('[data-c-gov]').onchange = (e) => {
            c.gov = e.target.checked;
        };
        const flip = (list, k) => (list.includes(k) ? list.filter((x) => x !== k) : [...list, k]);
        h.querySelectorAll('[data-ctype]').forEach((b) => {
            b.onclick = () => {
                c.types = flip(c.types, b.dataset.ctype);
                rer();
            };
        });
        h.querySelectorAll('[data-cparty]').forEach((b) => {
            b.onclick = () => {
                c.parties = flip(c.parties, b.dataset.cparty);
                rer();
            };
        });
        const who = () => outletById($('[data-who]').value);
        $('[data-ban]')?.addEventListener('click', () => {
            const o = who(),
                d = Number($('[data-days]').value);
            if (o)
                showCustomConfirm(i18n('sim.media.askBan', { name: o.name }) + costText(5, 1), () =>
                    suspendOutlet(o, d)
                );
        });
        $('[data-shut]')?.addEventListener('click', () => {
            const o = who();
            if (o)
                showCustomConfirm(i18n('sim.media.askShut', { name: o.name }) + costText(10, 2), () =>
                    shutOutlet(o)
                );
        });
        h.querySelectorAll('[data-lift]').forEach((b) => {
            b.onclick = () => resumeOutlet(outletById(b.dataset.lift));
        });
    }

    // ---------------------------------------------------------------
    // 여론 › 여론조사
    // ---------------------------------------------------------------
    function renderPolls() {
        const h = host('Polls');
        if (!h) return;
        if (ui.poll) {
            renderPollEditor(h);
            return;
        }
        if (ui.agency) {
            renderAgencyEditor(h);
            return;
        }
        HemiGameUI.surface(
            h,
            <div className={'nw-wrap'}>
                <div className={'nw-intro'}>{i18n('sim.media.pollIntro')}</div>
                {seg(
                    ui.pview,
                    [
                        ['polls', i18n('sim.media.vPolls')],
                        ['agencies', i18n('sim.media.vAgencies')],
                    ],
                    'data-v'
                )}
                {ui.pview === 'agencies' ? agencyListHtml() : pollListHtml()}
            </div>
        );
        h.querySelectorAll('[data-v]').forEach((b) => {
            b.onclick = () => {
                ui.pview = b.dataset.v;
                renderPolls();
            };
        });
        if (ui.pview === 'agencies') bindAgencies(h);
        else bindPolls(h);
    }
    function pollListHtml() {
        const list = M.polls.filter((p) => !ui.pkind || p.kind === ui.pkind).sort(pollSort);
        return (
            <>
                <div className={'nw-bar'}>
                    <button type={'button'} className={'nw-btn nw-primary'} data-new={''}>
                        {i18n('sim.media.newPoll')}
                    </button>
                    {M.polls.length ? (
                        <select className={'nw-in'} data-kind={''} aria-label={i18n('sim.media.allKinds')}>
                            <option value={''}>{i18n('sim.media.allKinds')}</option>
                            {opts(KINDS, ui.pkind)}
                        </select>
                    ) : (
                        ''
                    )}
                </div>
                {'\n            '}
                <label className={'nw-check'}>
                    <input
                        {...HemiGameUI.fields('input', {
                            type: 'checkbox',
                            'data-hide': '',
                            ...HemiGameUI.props(M.hideActual ? 'checked' : ''),
                        })}
                    />{' '}
                    {i18n('sim.media.hideActual')}
                </label>
                {'\n            '}
                {HemiGameUI.content(
                    list.map((p) => {
                        const ag = agencyById(p.agencyId),
                            cl = outletById(p.clientId),
                            miss = meanMiss(p);
                        return (
                            <div className={'md-card'} data-id={p.id}>
                                <div className={'md-main'}>
                                    {'\n                '}
                                    <div className={'nw-card-top'}>
                                        <span className={'md-badge'}>{KIND[p.kind]}</span>
                                        {p.status === 'published' ? (
                                            ''
                                        ) : (
                                            <span className={'md-badge'}>{i18n('sim.media.draft')}</span>
                                        )}
                                        <span className={'nw-dim'}>{labelOf(keyOf(p.date))}</span>
                                    </div>
                                    {'\n                '}
                                    <b className={'md-name'}>{pollTitle(p)}</b>
                                    <div className={'nw-dim'}>
                                        {[
                                            ag ? ag.name : i18n('sim.media.agencyNone'),
                                            cl && i18n('sim.media.clientOf', { name: cl.name }),
                                            i18n('sim.media.nPeople', { n: p.n.toLocaleString() }),
                                            `±${moeOf(p)}%p`,
                                            METHOD[p.method],
                                        ]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </div>
                                    {'\n                '}
                                    <div className={'nw-row'}>
                                        {ranked(p)
                                            .slice(0, 4)
                                            .map((r) => (
                                                <span className={'nw-tag'}>
                                                    <i
                                                        className={'nw-dot'}
                                                        style={HemiGameUI.style('background:' + esc(r.color))}
                                                    ></i>
                                                    {r.name} <b>{HemiGameUI.content(r.value)}%</b>
                                                </span>
                                            ))}
                                    </div>
                                    {'\n                '}
                                    {M.hideActual || miss == null ? (
                                        ''
                                    ) : (
                                        <div className={'nw-dim'}>{i18n('sim.media.missOf', { v: miss })}</div>
                                    )}
                                    {'\n                '}
                                    <div className={'nw-row'}>
                                        <button type={'button'} className={'nw-btn'} data-show={''}>
                                            {i18n('sim.media.show')}
                                        </button>
                                        <button type={'button'} className={'nw-btn'} data-edit={''}>
                                            {i18n('sim.media.edit')}
                                        </button>
                                        {p.status === 'published' ? (
                                            <button type={'button'} className={'nw-btn'} data-art={''}>
                                                {i18n('sim.media.toArticle')}
                                            </button>
                                        ) : (
                                            <button type={'button'} className={'nw-btn nw-primary'} data-pub={''}>
                                                {i18n('sim.media.publish')}
                                            </button>
                                        )}
                                        <button type={'button'} className={'nw-btn nw-danger'} data-del={''}>
                                            {i18n('sim.media.del')}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    }) || (
                        <div className={'nw-empty'}>
                            {HemiGameUI.content(
                                M.polls.length ? esc(i18n('sim.media.noMatch')) : esc(i18n('sim.media.noPoll'))
                            )}
                        </div>
                    )
                )}
            </>
        );
    }
    function bindPolls(h) {
        const $ = (s) => h.querySelector(s);
        $('[data-new]').onclick = () => {
            ui.poll = { p: pollBlank(), isNew: true };
            renderPolls();
        };
        $('[data-kind]')?.addEventListener('change', (e) => {
            ui.pkind = e.target.value;
            renderPolls();
        });
        $('[data-hide]').onchange = (e) => {
            M.hideActual = e.target.checked;
            NW.refresh();
        };
        h.querySelectorAll('.md-card[data-id]').forEach((c) => {
            const p = M.polls.find((x) => x.id === c.dataset.id),
                on = (s, f) => c.querySelector(s)?.addEventListener('click', f);
            on('[data-show]', () => showPoll(p.id));
            on('[data-edit]', () => {
                ui.poll = { p: JSON.parse(JSON.stringify(p)), isNew: false };
                renderPolls();
            });
            on('[data-art]', () => pollArticle(p));
            on('[data-pub]', () => {
                p.status = 'published';
                showPoll(p.id);
                NW.refresh();
            });
            on('[data-del]', () =>
                showCustomConfirm(i18n('sim.media.askDel', { name: pollTitle(p) }), () => {
                    M.polls = M.polls.filter((x) => x !== p);
                    if (ui.sel === p.id) ui.sel = null;
                    NW.refresh();
                })
            );
        });
    }
    function renderPollEditor(h) {
        const p = ui.poll.p,
            sum = r1(p.rows.reduce((s, r) => s + (Number(r.value) || 0), 0));
        const ags = M.agencies.filter((a) => !a.closed || a.id === p.agencyId),
            races = p.kind === 'candidate' ? raceList() : [];
        HemiGameUI.surface(
            h,
            <div className={'nw-wrap nw-editor md-editor'}>
                {'\n            '}
                <div className={'nw-bar'}>
                    <button type={'button'} className={'nw-btn'} data-back={''}>
                        {i18n('sim.media.back')}
                    </button>
                    <b className={'nw-grow'}>
                        {HemiGameUI.content(
                            ui.poll.isNew ? esc(i18n('sim.media.newPollH')) : esc(i18n('sim.media.editPollH'))
                        )}
                    </b>
                </div>
                {'\n            '}
                <label className={'nw-lab'}>{i18n('sim.media.kind')}</label>
                <div className={'nw-types'}>
                    {KINDS.map(([k, l]) => (
                        <button
                            type={'button'}
                            className={HemiGameUI.label('nw-chip ' + (p.kind === k ? 'on' : ''))}
                            data-k={HemiGameUI.label(k)}
                        >
                            {l}
                        </button>
                    ))}
                </div>
                {'\n            '}
                {p.kind === 'party' && chambers().length > 1 ? (
                    <>
                        <label className={'nw-lab'}>{i18n('sim.media.chamber')}</label>
                        <select className={'nw-in'} data-re={'ch'} aria-label={i18n('sim.media.chamber')}>
                            {opts(
                                chambers().map((c) => [c, chName(c)]),
                                p.ch
                            )}
                        </select>
                    </>
                ) : (
                    ''
                )}
                {'\n            '}
                {p.kind === 'approval' ? (
                    <>
                        <label className={'nw-lab'}>{i18n('sim.media.who')}</label>
                        <select className={'nw-in'} data-re={'target'} aria-label={i18n('sim.media.who')}>
                            {opts(
                                targets().map((t) => [t.key, t.label + (t.name ? ' ' + t.name : '')]),
                                p.target
                            )}
                        </select>
                    </>
                ) : (
                    ''
                )}
                {'\n            '}
                {p.kind === 'candidate' ? (
                    <>
                        <label className={'nw-lab'}>{i18n('sim.media.race')}</label>
                        <select className={'nw-in'} data-re={'race'} aria-label={i18n('sim.media.race')}>
                            {opts(races, p.race)}
                        </select>
                    </>
                ) : (
                    ''
                )}
                {'\n            '}
                {field('title', i18n('sim.media.title'), p.title, pollTitle({ ...p, title: '' }), 100)}
                {'\n            '}
                <div className={'md-grid2'}>
                    <div>
                        <label className={'nw-lab'}>{i18n('sim.media.agency')}</label>
                        <select className={'nw-in'} data-f={'agencyId'} aria-label={i18n('sim.media.agency')}>
                            <option value={''}>{i18n('sim.media.agencyNone')}</option>
                            {opts(
                                ags.map((a) => [a.id, a.name]),
                                p.agencyId
                            )}
                        </select>
                    </div>
                    {'\n                '}
                    <div>
                        <label className={'nw-lab'}>{i18n('sim.media.client')}</label>
                        <select className={'nw-in'} data-f={'clientId'} aria-label={i18n('sim.media.client')}>
                            <option value={''}>{i18n('sim.media.clientNone')}</option>
                            {opts(
                                M.outlets.map((o) => [o.id, o.name]),
                                p.clientId
                            )}
                        </select>
                    </div>
                </div>
                {'\n            '}
                <div className={'nw-grid3'}>
                    {field('from', i18n('sim.media.from'), p.from, 'YYYY-MM-DD', 12)}
                    {field('to', i18n('sim.media.to'), p.to, 'YYYY-MM-DD', 12)}
                    {field('date', i18n('sim.media.pubDate'), p.date, 'YYYY-MM-DD', 12)}
                </div>
                {'\n            '}
                <div className={'md-grid2'}>
                    <div>
                        <label className={'nw-lab'}>{i18n('sim.media.method')}</label>
                        <select className={'nw-in'} data-f={'method'} aria-label={i18n('sim.media.method')}>
                            {opts(METHODS, p.method)}
                        </select>
                    </div>
                    {'\n                '}
                    <div>
                        <label className={'nw-lab'}>{i18n('sim.media.sampleN')}</label>
                        <input
                            className={'nw-in'}
                            type={'number'}
                            min={'1'}
                            step={'100'}
                            data-f={'n'}
                            defaultValue={HemiGameUI.label(p.n)}
                            aria-label={i18n('sim.media.sampleN')}
                        />
                    </div>
                    {'\n                '}
                    <div>
                        <label className={'nw-lab'}>{i18n('sim.media.moe')}</label>
                        <input
                            className={'nw-in'}
                            type={'number'}
                            min={'0'}
                            max={'100'}
                            step={'0.1'}
                            data-f={'moe'}
                            defaultValue={HemiGameUI.label(p.moe ?? '')}
                            placeholder={i18n('sim.media.moeAuto', { v: autoMoe(p.n) })}
                            aria-label={i18n('sim.media.moe')}
                        />
                    </div>
                    {'\n                '}
                    <div>
                        <label className={'nw-lab'}>{i18n('sim.media.resp')}</label>
                        <input
                            className={'nw-in'}
                            type={'number'}
                            min={'0'}
                            max={'100'}
                            step={'0.1'}
                            data-f={'resp'}
                            defaultValue={HemiGameUI.label(p.resp ?? '')}
                            placeholder={'—'}
                            aria-label={i18n('sim.media.resp')}
                        />
                    </div>
                </div>
                {'\n            '}
                <div className={'nw-sec'}>{i18n('sim.media.secResult')}</div>
                <div className={'nw-dim nw-small'}>{i18n('sim.media.resultHint')}</div>
                {'\n            '}
                <div className={'nw-row'}>
                    <button type={'button'} className={'nw-btn nw-primary'} data-run={''}>
                        {i18n('sim.media.run')}
                    </button>
                    <button type={'button'} className={'nw-btn'} data-exact={''}>
                        {i18n('sim.media.exact')}
                    </button>
                    <button type={'button'} className={'nw-btn'} data-reload={''}>
                        {i18n('sim.media.reloadActual')}
                    </button>
                </div>
                {'\n            '}
                <div className={'md-table'} role={'table'}>
                    <div className={'md-tr md-th'} role={'row'}>
                        <span>{i18n('sim.media.item')}</span>
                        {M.hideActual ? '' : <span>{i18n('sim.media.actual')}</span>}
                        <span>{i18n('sim.media.shown')}</span>
                        {M.hideActual ? '' : <span>{i18n('sim.media.diff')}</span>}
                        <span></span>
                    </div>
                    {'\n                '}
                    {p.rows.map((r, i) => (
                        <div className={'md-tr'} role={'row'} data-r={HemiGameUI.label(i)}>
                            <span>
                                <i className={'nw-dot'} style={HemiGameUI.style('background:' + esc(r.color))}></i>
                                <input
                                    className={'nw-in'}
                                    data-rn={''}
                                    defaultValue={r.name}
                                    maxLength={'60'}
                                    aria-label={i18n('sim.media.item')}
                                />
                            </span>
                            {M.hideActual ? (
                                ''
                            ) : (
                                <span className={'nw-dim'}>
                                    {HemiGameUI.content(r.actual == null ? '—' : r.actual + '%')}
                                </span>
                            )}
                            <span>
                                <input
                                    className={'nw-in nw-num'}
                                    type={'number'}
                                    min={'0'}
                                    max={'100'}
                                    step={'0.1'}
                                    data-rv={''}
                                    defaultValue={HemiGameUI.label(r.value)}
                                    aria-label={i18n('sim.media.shown')}
                                />
                            </span>
                            {M.hideActual ? (
                                ''
                            ) : (
                                <span className={'nw-dim'} data-rd={''}>
                                    {HemiGameUI.content(r.actual == null ? '' : signed(r1(r.value - r.actual)))}
                                </span>
                            )}
                            <button
                                data-ic={''}
                                type={'button'}
                                className={'nw-x'}
                                data-rx={''}
                                title={i18n('sim.media.del')}
                                aria-label={i18n('sim.media.del')}
                            >
                                ✕
                            </button>
                        </div>
                    ))}
                </div>
                {'\n            '}
                <div className={'nw-row'}>
                    <button type={'button'} className={'nw-btn'} data-add={''}>
                        {i18n('sim.media.addRow')}
                    </button>
                    <button type={'button'} className={'nw-btn'} data-fit={''}>
                        {i18n('sim.media.fit')}
                    </button>
                    <span className={'nw-dim'}>
                        {i18n('sim.media.total')} <b data-sum={''}>{HemiGameUI.content(sum)}</b>%
                    </span>
                </div>
                {'\n            '}
                <label className={'nw-lab'}>{i18n('sim.media.note')}</label>
                <textarea className={'nw-in'} data-f={'note'} rows={'2'} maxLength={'400'}>
                    {p.note}
                </textarea>
                {'\n            '}
                <div className={'nw-bar nw-foot'}>
                    <button type={'button'} className={'nw-btn'} data-back={''}>
                        {i18n('sim.media.cancel')}
                    </button>
                    <span className={'nw-grow'}></span>
                    <button type={'button'} className={'nw-btn'} data-save={''}>
                        {HemiGameUI.content(
                            p.status === 'published'
                                ? esc(i18n('sim.media.save'))
                                : esc(i18n('sim.media.saveDraft'))
                        )}
                    </button>
                    {p.status === 'published' ? (
                        ''
                    ) : (
                        <button type={'button'} className={'nw-btn nw-primary'} data-save-pub={''}>
                            {i18n('sim.media.savePub')}
                        </button>
                    )}
                </div>
            </div>
        );
        const $ = (s) => h.querySelector(s),
            rer = () => keep(h, () => renderPollEditor(h));
        const reload = () => {
            p.rows = actualRows(p);
            sample(p);
        };
        h.querySelectorAll('[data-k]').forEach((b) => {
            b.onclick = () => {
                if (p.kind !== b.dataset.k) {
                    p.kind = b.dataset.k;
                    if (p.kind === 'approval' && !targets().some((t) => t.key === p.target))
                        p.target = targets()[0].key;
                    reload();
                    rer();
                }
            };
        });
        h.querySelectorAll('[data-re]').forEach((x) => {
            x.onchange = () => {
                p[x.dataset.re] = x.value;
                reload();
                rer();
            };
        });
        h.querySelectorAll('[data-f]').forEach((x) => {
            const k = x.dataset.f;
            x.oninput = () => {
                p[k] =
                    k === 'n'
                        ? Math.round(num(x.value, p.n, 1, 1e7))
                        : k === 'moe' || k === 'resp'
                          ? x.value === ''
                              ? null
                              : num(x.value, null, 0, 100)
                          : x.value;
                if (k === 'n') $('[data-f="moe"]').placeholder = i18n('sim.media.moeAuto', { v: autoMoe(p.n) });
            };
            if (k === 'agencyId')
                x.onchange = () => {
                    p.agencyId = x.value;
                    const a = agencyById(x.value);
                    if (a) {
                        p.method = a.method;
                        p.n = a.n;
                    }
                    rer();
                };
        });
        $('[data-run]').onclick = () => {
            sample(p);
            rer();
        };
        $('[data-exact]').onclick = () => {
            fit(
                p.rows,
                p.rows.map((r) => (r.actual == null ? r.value : r.actual))
            );
            rer();
        };
        $('[data-reload]').onclick = () => {
            reload();
            rer();
        };
        const total = () => {
            $('[data-sum]').textContent = r1(p.rows.reduce((s, r) => s + (Number(r.value) || 0), 0));
        };
        h.querySelectorAll('[data-r]').forEach((t) => {
            const r = p.rows[+t.dataset.r];
            t.querySelector('[data-rn]').oninput = (e) => {
                r.name = e.target.value;
            };
            t.querySelector('[data-rv]').oninput = (e) => {
                r.value = num(e.target.value, 0, 0, 100);
                const d = t.querySelector('[data-rd]');
                if (d && r.actual != null) d.textContent = signed(r1(r.value - r.actual));
                total();
            };
            t.querySelector('[data-rx]').onclick = () => {
                p.rows.splice(+t.dataset.r, 1);
                rer();
            };
        });
        $('[data-add]').onclick = () => {
            p.rows.push({
                key: newId('x'),
                name: i18n('sim.media.newRow'),
                color: '#888888',
                actual: null,
                value: 0,
            });
            rer();
        };
        $('[data-fit]').onclick = () => {
            fit(
                p.rows,
                p.rows.map((r) => Number(r.value) || 0)
            );
            rer();
        };
        h.querySelectorAll('[data-back]').forEach((b) => {
            b.onclick = () => {
                ui.poll = null;
                renderPolls();
            };
        });
        const save = (pub) => {
            if ([p.from, p.to, p.date].some(badDate)) {
                showCustomAlert(i18n('sim.media.badDate'));
                return;
            }
            if (!p.rows.length) {
                showCustomAlert(i18n('sim.media.needRows'));
                return;
            }
            const s = r1(p.rows.reduce((x, r) => x + (Number(r.value) || 0), 0));
            if (Math.abs(s - 100) > 0.5) {
                showCustomAlert(i18n('sim.media.not100', { v: s }));
                return;
            }
            if (pub) p.status = 'published';
            const c = cleanPoll(p),
                i = M.polls.findIndex((x) => x.id === p.id);
            if (i >= 0) M.polls[i] = c;
            else M.polls.push(c);
            ui.poll = null;
            toast(i18n('sim.media.saved'));
            if (c.status === 'published') showPoll(c.id);
            NW.refresh();
        };
        $('[data-save]').onclick = () => save(false);
        $('[data-save-pub]')?.addEventListener('click', () => save(true));
    }
    // ---- 조사 기관 ----
    function agencyListHtml() {
        return (
            <>
                <div className={'nw-bar'}>
                    <button type={'button'} className={'nw-btn nw-primary'} data-new={''}>
                        {i18n('sim.media.newAgency')}
                    </button>
                </div>
                {'\n            '}
                {HemiGameUI.content(
                    M.agencies.map((a) => {
                        const l = M.polls.filter((p) => p.agencyId === a.id && p.status === 'published'),
                            ms = l.map(meanMiss).filter((x) => x != null),
                            avg = ms.length ? r1(ms.reduce((s, x) => s + x, 0) / ms.length) : null;
                        return (
                            <div className={HemiGameUI.label('md-card ' + (a.closed ? 'off' : ''))} data-id={a.id}>
                                {logo(a)}
                                <div className={'md-main'}>
                                    <div className={'nw-card-top'}>
                                        <b className={'md-name'}>{a.name}</b>
                                        {a.closed ? (
                                            <span className={'md-badge bad'}>{i18n('sim.media.sClosed')}</span>
                                        ) : (
                                            ''
                                        )}
                                    </div>
                                    {'\n                '}
                                    <div className={'nw-dim'}>
                                        {[
                                            a.founded && i18n('sim.media.foundedOn', { date: dayText(a.founded) }),
                                            a.hq,
                                            METHOD[a.method],
                                            i18n('sim.media.nPeople', { n: a.n.toLocaleString() }),
                                        ]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </div>
                                    {'\n                '}
                                    <div className={'md-stats'}>
                                        <span>
                                            {i18n('sim.media.pollCount')} <b>{HemiGameUI.content(l.length)}</b>
                                        </span>
                                        {avg != null && !M.hideActual ? (
                                            <span>
                                                {i18n('sim.media.avgMiss')} <b>{HemiGameUI.content(avg)}%p</b>
                                            </span>
                                        ) : (
                                            ''
                                        )}
                                    </div>
                                    {'\n                '}
                                    <div className={'nw-row'}>
                                        <button type={'button'} className={'nw-btn'} data-edit={''}>
                                            {i18n('sim.media.edit')}
                                        </button>
                                        {a.closed ? (
                                            ''
                                        ) : (
                                            <button type={'button'} className={'nw-btn'} data-poll={''}>
                                                {i18n('sim.media.newPoll')}
                                            </button>
                                        )}
                                        <button type={'button'} className={'nw-btn'} data-toggle={''}>
                                            {HemiGameUI.content(
                                                a.closed
                                                    ? esc(i18n('sim.media.reopen'))
                                                    : esc(i18n('sim.media.closeAgency'))
                                            )}
                                        </button>
                                        <button type={'button'} className={'nw-btn nw-danger'} data-del={''}>
                                            {i18n('sim.media.del')}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    }) || <div className={'nw-empty'}>{i18n('sim.media.noAgency')}</div>
                )}
            </>
        );
    }
    function bindAgencies(h) {
        h.querySelector('[data-new]').onclick = () => {
            ui.agency = { a: cleanAgency({ id: newId('ag'), founded: todayStr() }), isNew: true };
            renderPolls();
        };
        h.querySelectorAll('.md-card[data-id]').forEach((c) => {
            const a = agencyById(c.dataset.id),
                on = (s, f) => c.querySelector(s)?.addEventListener('click', f);
            on('[data-edit]', () => {
                ui.agency = { a: JSON.parse(JSON.stringify(a)), isNew: false };
                renderPolls();
            });
            on('[data-poll]', () => {
                const p = pollBlank();
                p.agencyId = a.id;
                p.method = a.method;
                p.n = a.n;
                sample(p);
                ui.pview = 'polls';
                ui.poll = { p, isNew: true };
                renderPolls();
            });
            on('[data-toggle]', () => {
                a.closed = !a.closed;
                renderPolls();
            });
            on('[data-del]', () =>
                showCustomConfirm(i18n('sim.media.askDel', { name: a.name }), () => {
                    M.agencies = M.agencies.filter((x) => x !== a);
                    M.polls.forEach((p) => {
                        if (p.agencyId === a.id) p.agencyId = '';
                    });
                    NW.refresh();
                })
            );
        });
    }
    function renderAgencyEditor(h) {
        const a = ui.agency.a,
            bias = [
                ['gov', i18n('sim.media.biasGov'), '#c9a227'],
                ...realParties().map((p) => [String(p.id), p.name, p.color]),
            ];
        HemiGameUI.surface(
            h,
            <div className={'nw-wrap nw-editor md-editor'}>
                {'\n            '}
                <div className={'nw-bar'}>
                    <button type={'button'} className={'nw-btn'} data-back={''}>
                        {i18n('sim.media.back')}
                    </button>
                    <b className={'nw-grow'}>
                        {HemiGameUI.content(
                            ui.agency.isNew
                                ? esc(i18n('sim.media.newAgencyH'))
                                : esc(i18n('sim.media.editAgencyH'))
                        )}
                    </b>
                </div>
                {'\n            '}
                {field('name', i18n('sim.media.name'), a.name, i18n('sim.media.agencyPh'), 40)}
                {logoField(a)}
                {'\n            '}
                <div className={'md-grid2'}>
                    {field('founded', i18n('sim.media.foundedAg'), a.founded, 'YYYY-MM-DD', 12)}
                    {field('hq', i18n('sim.media.hq'), a.hq, i18n('sim.media.hqPh'), 60)}
                    {'\n                '}
                    <div>
                        <label className={'nw-lab'}>{i18n('sim.media.defMethod')}</label>
                        <select className={'nw-in'} data-f={'method'} aria-label={i18n('sim.media.defMethod')}>
                            {opts(METHODS, a.method)}
                        </select>
                    </div>
                    {'\n                '}
                    <div>
                        <label className={'nw-lab'}>{i18n('sim.media.defN')}</label>
                        <input
                            className={'nw-in'}
                            type={'number'}
                            min={'1'}
                            step={'100'}
                            data-f={'n'}
                            defaultValue={HemiGameUI.label(a.n)}
                            aria-label={i18n('sim.media.defN')}
                        />
                    </div>
                </div>
                {'\n            '}
                <label className={'nw-lab'}>{i18n('sim.media.desc')}</label>
                <textarea className={'nw-in'} data-f={'desc'} rows={'2'} maxLength={'400'}>
                    {a.desc}
                </textarea>
                {'\n            '}
                <div className={'nw-sec'}>{i18n('sim.media.bias')}</div>
                <div className={'nw-dim nw-small'}>{i18n('sim.media.biasHint')}</div>
                {'\n            '}
                {bias.map(([k, l, c]) => (
                    <div className={'md-pref'}>
                        <span>
                            <i className={'nw-dot'} style={HemiGameUI.style('background:' + esc(c))}></i> {l}
                        </span>
                        <input
                            type={'range'}
                            min={'-10'}
                            max={'10'}
                            step={'0.5'}
                            defaultValue={HemiGameUI.label(num(a.bias[k], 0, -10, 10))}
                            data-s={k}
                            aria-label={l}
                        />
                        <input
                            className={'nw-in nw-num'}
                            type={'number'}
                            min={'-10'}
                            max={'10'}
                            step={'0.5'}
                            defaultValue={HemiGameUI.label(num(a.bias[k], 0, -10, 10))}
                            data-sn={k}
                            aria-label={l}
                        />
                    </div>
                ))}
                {'\n            '}
                <div className={'nw-bar nw-foot'}>
                    <button type={'button'} className={'nw-btn'} data-back={''}>
                        {i18n('sim.media.cancel')}
                    </button>
                    <span className={'nw-grow'}></span>
                    <button type={'button'} className={'nw-btn nw-primary'} data-save={''}>
                        {i18n('sim.media.save')}
                    </button>
                </div>
            </div>
        );
        const rer = () => keep(h, () => renderAgencyEditor(h));
        h.querySelectorAll('[data-f]').forEach((x) => {
            x.oninput = () => {
                a[x.dataset.f] = x.dataset.f === 'n' ? Math.round(num(x.value, a.n, 1, 1e7)) : x.value;
            };
        });
        bindSliders(h, (k, v) => {
            a.bias[k] = v;
        });
        bindLogo(h, a, rer);
        h.querySelectorAll('[data-back]').forEach((b) => {
            b.onclick = () => {
                ui.agency = null;
                renderPolls();
            };
        });
        h.querySelector('[data-save]').onclick = () => {
            a.name = a.name.trim();
            if (!a.name) {
                showCustomAlert(i18n('sim.media.needName'));
                return;
            }
            if (M.agencies.some((x) => x.id !== a.id && norm(x.name) === norm(a.name))) {
                showCustomAlert(i18n('sim.media.dupName', { name: a.name }));
                return;
            }
            if (badDate(a.founded)) {
                showCustomAlert(i18n('sim.media.badDate'));
                return;
            }
            const i = M.agencies.findIndex((x) => x.id === a.id),
                c = cleanAgency(a);
            if (i >= 0) M.agencies[i] = c;
            else M.agencies.push(c);
            ui.agency = null;
            toast(i18n('sim.media.saved'));
            NW.refresh();
        };
    }

    // ---------------------------------------------------------------
    // 오른쪽 화면: 여론조사 결과
    // ---------------------------------------------------------------
    function showPoll(id) {
        ui.sel = id;
        NW.setView('polls');
    }
    const selPoll = () => M.polls.find((p) => p.id === ui.sel) || published()[0] || null;
    const metaText = (p) => {
        const ag = agencyById(p.agencyId),
            cl = outletById(p.clientId);
        return [
            ag ? ag.name : i18n('sim.media.agencyNone'),
            cl && i18n('sim.media.clientOf', { name: cl.name }),
            p.from && p.to ? `${labelOf(keyOf(p.from))} ~ ${labelOf(keyOf(p.to))}` : '',
            i18n('sim.media.nPeople', { n: p.n.toLocaleString() }),
            METHOD[p.method],
            p.resp != null ? i18n('sim.media.respOf', { v: p.resp }) : '',
            i18n('sim.media.moeOf', { v: moeOf(p) }),
        ]
            .filter(Boolean)
            .join(' · ');
    };
    // 막대 그래프 — 오차범위 수염, 실제 값은 세로 점선
    function pollSvg(p, W, pal) {
        const rows = [...ranked(p), ...p.rows.filter((r) => r.key === DK)],
            rh = 34,
            x0 = Math.min(220, W * 0.3),
            x1 = W - 70,
            H = rows.length * rh + 26,
            m = moeOf(p);
        const max = Math.min(
                100,
                Math.ceil(
                    (Math.max(10, ...rows.map((r) => Math.max(r.value + m, M.hideActual ? 0 : r.actual || 0))) +
                        2) /
                        10
                ) * 10
            ),
            X = (v) => x0 + ((x1 - x0) * clamp(v, 0, max)) / max;
        let g = (
            <rect width={HemiGameUI.label(W)} height={HemiGameUI.label(H)} fill={HemiGameUI.label(pal.bg)}></rect>
        );
        for (let v = 0; v <= max; v += max > 50 ? 20 : 10)
            g = (
                <>
                    {HemiGameUI.content(g)}
                    {HemiGameUI.content(
                        <>
                            <line
                                x1={HemiGameUI.label(X(v))}
                                x2={HemiGameUI.label(X(v))}
                                y1={'4'}
                                y2={HemiGameUI.label(H - 20)}
                                stroke={HemiGameUI.label(pal.grid)}
                            ></line>
                            <text
                                {...HemiGameUI.fields('text', {
                                    x: X(v),
                                    y: H - 6,
                                    'font-size': '10',
                                    'text-anchor': 'middle',
                                    fill: pal.dim,
                                })}
                            >
                                {HemiGameUI.content(v)}%
                            </text>
                        </>
                    )}
                </>
            );
        rows.forEach((r, i) => {
            const y = i * rh + 8,
                c = y + 11,
                name = r.name.length > 26 ? r.name.slice(0, 25) + '…' : r.name;
            g = (
                <>
                    {HemiGameUI.content(g)}
                    {HemiGameUI.content(
                        <>
                            <text
                                {...HemiGameUI.fields('text', {
                                    x: x0 - 8,
                                    y: c + 4,
                                    'text-anchor': 'end',
                                    'font-size': '12',
                                    fill: pal.text,
                                })}
                            >
                                {name}
                            </text>
                            <rect
                                x={HemiGameUI.label(x0)}
                                y={HemiGameUI.label(y)}
                                width={HemiGameUI.label(Math.max(1, X(r.value) - x0))}
                                height={'22'}
                                fill={r.color}
                                opacity={HemiGameUI.label(r.key === DK ? 0.45 : 0.9)}
                            ></rect>
                        </>
                    )}
                </>
            );
            if (r.key !== DK)
                g = (
                    <>
                        {HemiGameUI.content(g)}
                        {HemiGameUI.content(
                            <path
                                d={HemiGameUI.label(
                                    'M' +
                                        X(r.value - m) +
                                        ',' +
                                        c +
                                        'H' +
                                        X(r.value + m) +
                                        'M' +
                                        X(r.value - m) +
                                        ',' +
                                        (c - 5) +
                                        'v10M' +
                                        X(r.value + m) +
                                        ',' +
                                        (c - 5) +
                                        'v10'
                                )}
                                stroke={HemiGameUI.label(pal.text)}
                                strokeWidth={'1.2'}
                                fill={'none'}
                                opacity={'.75'}
                            ></path>
                        )}
                    </>
                );
            if (!M.hideActual && r.actual != null)
                g = (
                    <>
                        {HemiGameUI.content(g)}
                        {HemiGameUI.content(
                            <>
                                <line
                                    x1={HemiGameUI.label(X(r.actual))}
                                    x2={HemiGameUI.label(X(r.actual))}
                                    y1={HemiGameUI.label(y - 4)}
                                    y2={HemiGameUI.label(y + 26)}
                                    stroke={HemiGameUI.label(pal.bg)}
                                    strokeWidth={'5'}
                                ></line>
                                <line
                                    {...HemiGameUI.fields('line', {
                                        x1: X(r.actual),
                                        x2: X(r.actual),
                                        y1: y - 3,
                                        y2: y + 25,
                                        stroke: '#ff4d6d',
                                        'stroke-width': '2',
                                        'stroke-dasharray': '3 2',
                                    })}
                                >
                                    <title>
                                        {i18n('sim.media.actual')} {HemiGameUI.content(r.actual)}%
                                    </title>
                                </line>
                            </>
                        )}
                    </>
                );
            g = (
                <>
                    {HemiGameUI.content(g)}
                    {HemiGameUI.content(
                        <text
                            {...HemiGameUI.fields('text', {
                                x: X(r.key === DK ? r.value : r.value + m) + 6,
                                y: c + 4,
                                'font-size': '12',
                                'font-weight': 'bold',
                                fill: pal.text,
                            })}
                        >
                            {HemiGameUI.content(r.value)}%
                        </text>
                    )}
                </>
            );
        });
        return {
            H,
            svg: (
                <svg
                    {...HemiGameUI.fields('svg', {
                        xmlns: 'http://www.w3.org/2000/svg',
                        class: 'nw-chart',
                        viewBox: '0 0 ' + W + ' ' + H,
                        width: W,
                        height: H,
                        'font-family': esc(pal.font),
                    })}
                >
                    {g}
                </svg>
            ),
        };
    }
    // 최근 정당 지지율 조사 평균 (같은 원, 최근 5개)
    function averageHtml(ch) {
        const l = published()
            .filter((p) => p.kind === 'party' && p.ch === ch)
            .slice(0, 5);
        if (l.length < 2) return '';
        const rows = realParties()
            .map((x) => {
                const v = l
                    .map((p) => p.rows.find((r) => r.key === String(x.id)))
                    .filter(Boolean)
                    .map((r) => r.value);
                return {
                    x,
                    v: v.length ? r1(v.reduce((s, n) => s + n, 0) / v.length) : null,
                    a: r1(probOf(x, ch)),
                };
            })
            .filter((r) => r.v != null)
            .sort((a, b) => b.v - a.v)
            .slice(0, 10);
        return (
            <>
                <div className={'nw-sec'}>{i18n('sim.media.average', { count: l.length })}</div>
                <div className={'nw-change'}>
                    {rows.map((r) => (
                        <div>
                            <i className={'nw-dot'} style={HemiGameUI.style('background:' + esc(r.x.color))}></i>
                            {r.x.name}
                            <span className={'nw-grow'}></span>
                            <b>{HemiGameUI.content(r.v)}%</b>
                            {M.hideActual ? (
                                ''
                            ) : (
                                <span className={'nw-dim'}>
                                    {i18n('sim.media.actualNow')} {HemiGameUI.content(r.a)}%
                                </span>
                            )}
                        </div>
                    ))}
                </div>
            </>
        );
    }
    function renderDisp(box) {
        const p = selPoll(),
            list = published();
        if (!p) {
            HemiGameUI.surface(box, <div className={'nw-empty'}>{i18n('sim.media.noPollDisp')}</div>);
            return;
        }
        HemiGameUI.surface(
            box,
            <div className={'nw-trend'}>
                <div className={'nw-row'}>
                    <select className={'nw-in nw-grow'} data-sel={''} aria-label={i18n('sim.media.vPolls')}>
                        {opts(
                            (list.includes(p) ? list : [p, ...list]).map((x) => [
                                x.id,
                                `${labelOf(keyOf(x.date))} · ${agencyById(x.agencyId)?.name || i18n('sim.media.agencyNone')} · ${pollTitle(x)}`,
                            ]),
                            p.id
                        )}
                    </select>
                </div>
                {'\n            '}
                <div>
                    <b className={'md-name'}>{pollTitle(p)}</b>
                    <div className={'nw-dim'}>{metaText(p)}</div>
                </div>
                {'\n            '}
                <div className={'nw-chart-wrap'}>{HemiGameUI.content(pollSvg(p, 760, getPal()).svg)}</div>
                {'\n            '}
                <div className={'nw-dim'}>
                    {M.hideActual ? (
                        ''
                    ) : (
                        <>
                            <span className={'md-key'}></span> {i18n('sim.media.actualKey')}
                            {' · '}
                        </>
                    )}
                    {i18n('sim.media.moeKey')}
                </div>
                {'\n            '}
                {leadText(p) ? <div>{leadText(p)}</div> : ''}
                {p.note ? <div className={'nw-intro'}>{p.note}</div> : ''}
                {averageHtml(p.kind === 'party' ? p.ch : chambers()[0])}
            </div>
        );
        box.querySelector('[data-sel]').onchange = (e) => {
            ui.sel = e.target.value;
            renderDisp(box);
        };
    }
    function exportPoll() {
        const p = selPoll();
        if (!p) {
            showCustomAlert(i18n('sim.media.noPollDisp'));
            return;
        }
        const pal = getPal(),
            W = 1000,
            { H, svg } = pollSvg(p, W, pal),
            img = new Image(),
            top = 84;
        img.onload = () => {
            const c = document.createElement('canvas');
            c.width = W * 2;
            c.height = (H + top + 20) * 2;
            const g = c.getContext('2d');
            g.scale(2, 2);
            g.fillStyle = pal.bg;
            g.fillRect(0, 0, W, H + top + 20);
            g.fillStyle = pal.text;
            g.font = `bold 22px ${pal.font}`;
            g.fillText(pollTitle(p), 24, 38, W - 48);
            g.fillStyle = pal.dim;
            g.font = `13px ${pal.font}`;
            g.fillText(metaText(p), 24, 62, W - 48);
            g.drawImage(img, 0, top, W, H);
            download(c, `${fileBase()}_${pollTitle(p).replace(/[\\/:*?"<>|]/g, '_')}.png`);
        };
        img.onerror = () => showCustomAlert(i18n('sim.media.exportFail'));
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }

    // ---------------------------------------------------------------
    // 다른 파일
    // ---------------------------------------------------------------
    NW.addSub('outlets', i18n('sim.media.tabOutlets'), renderOutlets);
    NW.addSub('polls', i18n('sim.media.tabPolls'), renderPolls, 'polls');
    window.HemiMedia = {
        get state() {
            return M;
        },
        names: () => M.outlets.filter((o) => o.status === 'active').map((o) => o.name),
        // 신문 사이트(js/news.js)가 언론사 화면을 그릴 때
        outlet(name) {
            const o = byName(name);
            if (!o) return null;
            return {
                name: o.name,
                logo: o.logo,
                type: OUTLET_TYPE[o.type] || '',
                founded: o.founded,
                hq: o.hq,
                desc: o.desc,
                statusText: o.status === 'active' ? '' : statusLabel(o.status),
                polls: M.polls
                    .filter((p) => p.clientId === o.id && p.status === 'published')
                    .sort(pollSort)
                    .slice(0, 5)
                    .map((p) => ({ id: p.id, title: pollTitle(p), date: p.date })),
            };
        },
        logoOf: (name) => logo(byName(name) || { name }),
        latestPolls: (n) =>
            M.polls
                .filter((p) => p.status === 'published')
                .sort(pollSort)
                .slice(0, n)
                .map((p) => ({
                    id: p.id,
                    title: pollTitle(p),
                    agency: agencyById(p.agencyId)?.name || '',
                    date: p.date,
                })),
        openPoll: (id) => showPoll(id),
        gate,
        adjust,
        badges,
        editorNote,
        renderDisp,
        exportPoll,
        censorHit,
        power,
        sample,
        actualRows,
        moeOf,
        log(a, kind) {
            const o = byName(a.outlet);
            if (o) logTo(o.log, kind, { title: a.title || '' });
            NW.refresh();
        },
        addOutlet(o) {
            const x = cleanOutlet({ ...o, id: newId('ol') });
            logTo(x.log, 'created');
            M.outlets.push(x);
            NW.refresh();
            return x;
        },
        addAgency(o) {
            const x = cleanAgency({ ...o, id: newId('ag') });
            M.agencies.push(x);
            NW.refresh();
            return x;
        },
        forgetParty(pid) {
            const k = String(pid);
            M.outlets.forEach((o) => {
                delete o.prefs[k];
            });
            M.agencies.forEach((a) => {
                delete a.bias[k];
            });
            M.press.censor.parties = M.press.censor.parties.filter((x) => x !== k);
        },
        mergeParties(from, to) {
            const t = String(to),
                take = (o) =>
                    from.map(String).forEach((k) => {
                        if (k !== t && k in o) {
                            if (!(t in o)) o[t] = o[k];
                            delete o[k];
                        }
                    });
            M.outlets.forEach((o) => take(o.prefs));
            M.agencies.forEach((a) => take(a.bias));
            const c = M.press.censor;
            c.parties = [...new Set(c.parties.map((x) => (from.map(String).includes(x) ? t : x)))];
        },
    };

    const css = document.createElement('style');
    css.textContent = `
        .md-seg { align-self: flex-start; }

        .md-card { display: flex; gap: 10px; padding: 10px; border: 1px solid #2a2f36; background: rgba(255,255,255,.015); }
        .md-card.off { opacity: .65; }
        .md-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5px; }
        .md-name { color: #eee; font-size: .98rem; font-weight: normal; word-break: keep-all; }
        .md-logo { width: 44px; height: 44px; object-fit: contain; flex: 0 0 auto; border: 1px solid #333; background: #fff; }
        .md-logo.big { width: 64px; height: 64px; }
        .md-logo-ph { display: inline-flex; align-items: center; justify-content: center; background: #11151b; color: var(--tno-neon); font-size: 1.3rem; }
        .md-badge { font-size: .68rem; padding: 0 6px; line-height: 1.6; border: 1px solid #555; color: #aaa; } .md-badge.bad { border-color: #e5604d; color: #e5604d; }
        .md-tone { display: inline-flex; align-items: center; gap: 4px; font-size: .7rem; padding: 0 6px; line-height: 1.7; border: 1px solid #3a3f46; color: #9aa; } .md-tone.good { border-color: #3ecf8e; color: #3ecf8e; } .md-tone.bad { border-color: #ef6461; color: #ef6461; }
        .md-stats { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: .76rem; color: #8a94a3; } .md-stats b { color: var(--tno-neon); font-weight: normal; }
        .md-lean { display: flex; align-items: center; gap: 8px; font-size: .7rem; color: #7d8a90; } .md-lean i { flex: 1; max-width: 160px; height: 4px; position: relative; background: linear-gradient(90deg, #4f8cff, #666 50%, #e5604d); } .md-lean i b { position: absolute; top: -3px; width: 3px; height: 10px; margin-left: -1px; background: #fff; } .md-lean em { font-style: normal; color: #bbb; }
        .md-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
        .md-pref { display: grid; grid-template-columns: minmax(90px, 1.1fr) minmax(70px, 1fr) 72px; align-items: center; gap: 8px; font-size: .78rem; } .md-pref > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .md-pref input[type=range] { width: 100%; min-width: 0; }
        .md-row { display: flex; gap: 10px; width: 100%; text-align: left; font: inherit; font-size: .8rem; padding: 7px 4px; background: none; border: none; border-bottom: 1px dotted #2a3138; color: #ddd; cursor: pointer; } .md-row:hover { color: var(--tno-neon); } .md-row > .nw-dim { flex: 0 0 auto; }
        .md-log { display: flex; align-items: center; gap: 10px; font-size: .78rem; padding: 4px; border-bottom: 1px dotted #2a3138; }
        .md-warn { color: #ef8a6a; font-size: .78rem; margin: 4px 0; }
        .md-table { display: flex; flex-direction: column; gap: 4px; } .md-tr { display: grid; grid-template-columns: minmax(0, 1fr) 52px 72px 46px 26px; align-items: center; gap: 6px; font-size: .78rem; } .md-tr > span:first-child { display: flex; align-items: center; gap: 5px; min-width: 0; } .md-tr .nw-dot { flex: 0 0 auto; } .md-th { color: #7d8a90; font-size: .72rem; }
        .md-tr:not(:has(> :nth-child(5))) { grid-template-columns: minmax(0, 1fr) 72px 26px; }
        .md-key { display: inline-block; width: 0; height: 12px; border-left: 2px dashed #ff4d6d; vertical-align: -2px; }
        html[data-theme-family="modern"] .md-card { border-color: var(--m-border); background: var(--m-surface); border-radius: var(--m-radius-lg, 12px); }
        html[data-theme-family="modern"] .md-name { color: var(--m-text); font-weight: 600; }
        html[data-theme-family="modern"] .md-logo { border-color: var(--m-border); border-radius: var(--m-radius, 10px); } html[data-theme-family="modern"] .md-logo-ph { background: var(--m-surface-2); color: var(--m-text-2); }
        html[data-theme-family="modern"] .md-badge, html[data-theme-family="modern"] .md-tone { border-radius: var(--m-radius-lg, 999px); border-color: var(--m-border); color: var(--m-text-3); }
        html[data-theme-family="modern"] .md-badge.bad, html[data-theme-family="modern"] .md-tone.bad { color: var(--m-danger); border-color: currentColor; } html[data-theme-family="modern"] .md-tone.good { color: #15803d; border-color: currentColor; } html[data-theme-mode="dark"] .md-tone.good { color: #4ade80; }
        html[data-theme-family="modern"] .md-stats, html[data-theme-family="modern"] .md-lean, html[data-theme-family="modern"] .md-th { color: var(--m-text-3); } html[data-theme-family="modern"] .md-stats b, html[data-theme-family="modern"] .md-lean em { color: var(--m-text); } html[data-theme-family="modern"] .md-lean i { border-radius: var(--m-radius-sm, 4px); } html[data-theme-family="modern"] .md-lean i b { background: var(--m-text); }
        html[data-theme-family="modern"] .md-row { color: var(--m-text); border-bottom-color: var(--m-border); } html[data-theme-family="modern"] .md-row:hover { color: var(--m-text-2); background: var(--m-surface-2); } html[data-theme-family="modern"] .md-log { border-bottom-color: var(--m-border); }
        html[data-theme-family="modern"] .md-warn { color: var(--m-danger); }`;
    document.head.appendChild(css);
})();
