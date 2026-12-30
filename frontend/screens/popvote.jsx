// ===== Hemicycle 1.5.9 "Pops" — 지방선거 · 국민투표 =====
// 두 선거 모두 지역구 인구(국가 › 지역구 지도의 "인구")로 실제 득표수를 계산한다:
//   유권자 = 인구, 투표자 = 인구 × 투표율(지역마다 조금씩 흔들림), 득표 = 투표자 × 득표율
//   - 지방선거: 단위(권역 또는 지역구)마다 단체장 1명 — 최다 득표 정당이 당선. 정당 득표율은 지역구 성향(%)
//     (없으면 지지율 탭의 전국 지지율) + 노이즈, 후보 단일화("총선 지역구" 적용)도 반영
//   - 국민투표: 정당마다 찬성 · 중립 · 반대 입장을 정하면, 지역구별로 그 정당 지지층이 입장대로 찬반을 나눠
//     찬성 · 반대 득표와 투표율이 나온다. 투표율 기준(예: 50%)을 켜면 그 아래일 때는 결과와 상관없이 부결
// main.js의 전역 상태(parties · districtGrid · districtPopulation · regions …)를 읽기만 하고, 기록은 여기서 관리한다
// (저장 · 불러오기는 main.js getAppState/setAppState가 PopVote.getState/setState를 부름)
/* global parties, districtGrid, districtPopulation, districtNames, districtSvgTendency, districtRegionMap, regions,
   elecStore, chamberList, chamberDisplayName, inKeyFor, applyCandidateUnions, renderDistrictSvgInto, districtSvgMapFor,
   tendencyColorForPct, escapeHtmlText, showCustomAlert, showCustomConfirm, IND_IDEOLOGY_ID */
(function () {
    'use strict';

    const MAX_RECORDS = 30;
    const DEFAULT_POP = 100000; // 인구를 안 적은 지역구
    const NATION_VOTERS = 10000000; // 지역구가 하나도 없을 때(국민투표 전국 단위)
    const opinion = HemiElection.opinion;

    const S = {
        // holders: 현직 단체장 { '<단위>:<원>:<권역 id | 지역구 키>': { partyId, name, photo, office, since } }
        local: {
            title: '',
            year: '',
            officeRegion: i18n('sim.popvote.1'),
            officeDistrict: i18n('sim.popvote.2'),
            doRegion: true,
            doDistrict: true,
            chamber: 'house',
            turnout: 55,
            noise: 8,
            records: [],
            last: null,
            holders: {},
            offices: {},
        },
        ref: {
            question: '',
            year: '',
            chamber: 'house',
            turnout: 55,
            quorumOn: true,
            quorum: 50,
            stances: {},
            records: [],
            last: null,
        },
    };

    const ge = (id) => document.getElementById(id);
    const esc = (s) =>
        typeof escapeHtmlText === 'function'
            ? escapeHtmlText(String(s == null ? '' : s))
            : String(s == null ? '' : s).replace(
                  /[&<>"]/g,
                  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]
              );
    const fmt = (n) => Math.round(n).toLocaleString('ko-KR');
    const pct = (a, b) => (b > 0 ? (a / b) * 100 : 0);
    const rand = (a) => (gameSession.random() * 2 - 1) * a;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    // 선거일 자동 — 연도를 비우면 지금 게임 연도, 기록에는 그때의 게임 날짜 (js/main.js)
    const autoYear = () => (typeof nationYearAuto === 'function' ? nationYearAuto() : '');
    const gameDate = () => (typeof formatNationDate === 'function' ? formatNationDate() : '');
    const partyById = (id) => simState.parties.find((p) => String(p.id) === String(id)) || null;
    const chamberOk = (ch) => (chamberList().includes(ch) ? ch : 'house');
    const runningParties = () => simState.parties.filter((p) => p.status !== 'banned' && p.status !== 'dissolved');

    // ---- 지역구 · 인구 ----
    // 미수복 지역(1.6.7 — js/unrecovered.js) · 종속국 땅(1.6.8 — js/vassals.js)은 선거에서 뺀다
    const excluded = (k) =>
        (typeof window.isDistrictUnrecovered === 'function' && window.isDistrictUnrecovered(k)) ||
        (typeof window.isDistrictVassal === 'function' && window.isDistrictVassal(k));
    function districtKeys(ch) {
        return Object.keys(simState.districtGrid[ch] || {}).filter((k) => !excluded(k));
    }
    function popOf(ch, key) {
        const v = simState.districtPopulation[ch]?.[key] ?? simState.districtPopulation.house?.[key];
        return Number.isFinite(v) && v > 0 ? v : null;
    }
    function nameOf(ch, key) {
        return simState.districtNames[ch]?.[key] || simState.districtNames.house?.[key] || key;
    }
    // 시민 · 이민자(1.6.1 — js/people.js): 유권자 = 시민 + (그 선거에 투표권이 있으면) 이민자, 이민자 성향도 섞는다
    const voterPop = (ch, key, kind, pop) =>
        window.HemiVoters ? window.HemiVoters.electorate(ch, key, kind, pop) : pop;
    const voterShares = (ch, key, kind, shares) =>
        window.HemiVoters ? window.HemiVoters.shares(ch, key, kind, shares) : shares;

    // 지역구 하나의 정당별 득표율(합 100) — 성향이 있으면 성향, 없으면 전국 지지율
    // noUnions: 지방선거 연대(1.6.8 — window.HemiLocalAlliance)가 단위마다 단일후보를 정할 때는 총선 지역구 단일화를 쓰지 않는다
    function partySharesFor(ch, key, noise, noUnions) {
        const list = runningParties();
        const tend =
            typeof districtTendencyFor === 'function'
                ? districtTendencyFor(key, ch).values
                : simState.districtSvgTendency[key]?.[ch] || {}; // 지역구 성향 → 없으면 권역 성향
        const hasTend = list.some((p) => (tend[p.id] || 0) > 0);
        const store = simState.elecStore[ch] || {};
        const raw = {};
        list.forEach((p) => {
            const base = hasTend ? tend[p.id] || 0 : store[p.id]?.prob || 0;
            raw[p.id] = base;
        });
        const united =
            !noUnions && typeof applyCandidateUnions === 'function'
                ? applyCandidateUnions(raw, 'district', { chamber: ch, key })
                : { scores: raw, withdrawn: new Set() };
        const withdrawn = united.withdrawn;
        // 지역구 · 권역 무당층(여론 › 시민 성향) — 성향을 쓸 때만, 후보를 낸 정당들에 나눈다 (js/main.js)
        const scores =
            hasTend && typeof districtSpreadUndecided === 'function' && typeof districtUndecidedFor === 'function'
                ? districtSpreadUndecided(
                      united.scores,
                      list.filter((p) => !withdrawn.has(String(p.id))).map((p) => p.id),
                      districtUndecidedFor(key, ch)
                  )
                : united.scores;
        const out = {};
        let total = 0;
        list.forEach((p) => {
            if (withdrawn.has(String(p.id))) return;
            const v = scores[p.id] || 0;
            if (v <= 0) return;
            out[p.id] = Math.max(0, v + rand(noise));
            total += out[p.id];
        });
        if (total <= 0) return {};
        Object.keys(out).forEach((k) => {
            out[k] = out[k] / total;
        });
        return out;
    }

    // ===================== 지방선거 =====================
    // 두 단계를 한 번에 뽑는다 (둘 중 하나만도 가능):
    //   권역 단체장(예: 지사) — 권역마다 1명, 권역에 속한 지역구 표를 모두 합쳐 최다 득표
    //   지역구 단체장(예: 시장) — 지역구마다 1명
    // 결과를 "현직에 반영"하면 내각 화면처럼 권역장 아래에 그 권역의 지역구장이 붙은 현황으로 남는다
    const LEVELS = ['region', 'district'];
    function regionUnits(ch) {
        const keys = districtKeys(ch);
        return (simState.regions[ch] || [])
            .map((r) => ({
                id: r.id,
                name: r.name,
                color: r.color,
                keys: keys.filter((k) => simState.districtRegionMap[ch]?.[k] === r.id),
            }))
            .filter((u) => u.keys.length);
    }
    function districtUnits(ch) {
        return districtKeys(ch).map((k) => ({ id: k, name: nameOf(ch, k), keys: [k] }));
    }
    function unitsOf(ch, level) {
        return level === 'region' ? regionUnits(ch) : districtUnits(ch);
    }
    const officeOf = (level) =>
        (level === 'region' ? S.local.officeRegion : S.local.officeDistrict) ||
        (level === 'region' ? i18n('sim.popvote.1') : i18n('sim.popvote.2'));
    // 권역 · 지역구마다 따로 정한 직책 (예: 서울 특별시장, 경기 도지사) — S.local.offices['<단위>:<원>:<권역 id | 지역구 키>']
    // 정하지 않은 곳은 단계 기본 직책(위 officeOf)
    const customOffice = (unit, ch, id) => String(S.local.offices?.[`${unit}:${ch}:${id}`] || '').trim();
    const officeFor = (unit, ch, id) => customOffice(unit, ch, id) || officeOf(unit);
    // 현직 단체장의 직책: 따로 정한 직책 → 당선 때 기록된 직책 → 단계 기본 직책
    const holderOffice = (unit, ch, id, h) => customOffice(unit, ch, id) || (h && h.office) || officeOf(unit);

    // 지역구 하나의 개표 — 표는 권역 · 지역구 두 선거에 같이 쓰지 않고 선거마다 따로 흔든다
    function countDistrict(ch, k, L, noUnions, capacity) {
        let pop = popOf(ch, k);
        let missing = false;
        if (pop == null) {
            pop = DEFAULT_POP;
            missing = true;
        }
        pop = voterPop(ch, k, 'local', pop);
        const turnout = clamp(L.turnout + rand(5), 5, 100) / 100;
        const cast = Math.round(pop * turnout * capacity);
        const votes = {};
        Object.entries(voterShares(ch, k, 'local', partySharesFor(ch, k, L.noise, noUnions))).forEach(
            ([pid, s]) => {
                votes[pid] = cast * s;
            }
        );
        return { pop, cast, votes, missing };
    }
    function runLevel(ch, level, L, capacity) {
        let missingPop = 0;
        // 지방선거 연대(1.6.8 — js/vassals.js)가 있으면 단위(권역 · 지역구)마다 연대의 단일후보를 정한다
        const LA =
            window.HemiLocalAlliance && window.HemiLocalAlliance.active(ch) ? window.HemiLocalAlliance : null;
        const units = unitsOf(ch, level);
        if (LA && LA.prepare) LA.prepare(ch, level, units); // 나눠 맡는 방식은 단위들을 미리 정해 둔다
        const results = units.map((u) => {
            let votes = {};
            let voters = 0,
                electorate = 0;
            u.keys.forEach((k) => {
                const c = countDistrict(ch, k, L, !!LA, capacity);
                if (c.missing) missingPop++;
                electorate += c.pop;
                voters += c.cast;
                Object.entries(c.votes).forEach(([pid, v]) => {
                    votes[pid] = (votes[pid] || 0) + v;
                });
            });
            let alliances = null;
            if (LA) {
                const r = LA.resolve(ch, level, u, votes, voters);
                votes = r.votes;
                alliances = r.notes.length ? r.notes : null;
            }
            Object.keys(votes).forEach((pid) => {
                votes[pid] = Math.round(votes[pid]);
                if (votes[pid] <= 0) delete votes[pid];
            });
            const ranked = Object.entries(votes).sort((a, b) => b[1] - a[1]);
            return {
                id: u.id,
                name: u.name,
                office: officeFor(level, ch, u.id),
                keys: u.keys,
                electorate,
                voters,
                votes,
                winner: ranked[0] ? ranked[0][0] : null,
                ...(alliances ? { alliances } : {}),
            };
        });
        return { unit: level, office: officeOf(level), results, missingPop };
    }

    function runLocal() {
        const api=window.HemiKit?.mods.links?.api;
        if(api?.ballotBlocked?.('local')) return showCustomAlert(i18n('sim.integrity.frozen'));
        const old=api?.lastBallot?.('local');
        if(old?.review?.status==='voided') Object.assign(S.local,old.config);
        else readLocalInputs();
        const L = S.local;
        const ch = chamberOk(L.chamber);
        const want = LEVELS.filter((lv) => (lv === 'region' ? L.doRegion : L.doDistrict));
        if (!want.length) {
            showCustomAlert(i18n('sim.popvote.3'));
            return;
        }
        if (!districtKeys(ch).length) {
            showCustomAlert(i18n('sim.popvote.4'));
            return;
        }
        const perception = electionDayPerception();
        const capacity = 1 - (perception.incident?.loss || 0) / 100;
        const levels = want.map((lv) => runLevel(ch, lv, L, capacity)).filter((lv) => lv.results.length);
        if (!levels.length) {
            showCustomAlert(i18n('sim.popvote.5'));
            return;
        }
        const year = L.year || autoYear(); // 비우면 지금 게임 연도
        const rec = {
            id: 'loc' + Date.now().toString(36),
            title: L.title || i18n('sim.popvote.7', { year: year ? year + (i18n('sim.popvote.6') + ' ') : '' }),
            year,
            gameDate: gameDate(),
            chamber: ch,
            levels,
            at: Date.now(),
        };
        const totals=new Map();
        for(const level of levels) for(const result of level.results)
            for(const [id,n] of Object.entries(result.votes)) totals.set(id,(totals.get(id)||0)+n);
        api?.registerBallot?.('local',perception,Array.from(totals,([id,n])=>({id,n})),{
            chamber:ch,doRegion:L.doRegion,doDistrict:L.doDistrict,title:L.title,year:L.year,
            turnout:L.turnout,noise:L.noise,officeDistrict:L.officeDistrict,officeRegion:L.officeRegion
        });
        L.last = rec;
        rec.perception = perception;
        L.records.unshift(rec);
        L.records = L.records.slice(0, MAX_RECORDS);
        recordsChanged();
        renderLocal();
        showOnDisplay('local', rec, true);
    }
    // 예전(한 단계만 뽑던) 기록도 같은 모양으로
    function levelsOf(rec) {
        if (Array.isArray(rec.levels)) return rec.levels;
        return rec.results
            ? [
                  {
                      unit: rec.unit || 'district',
                      office: rec.office || i18n('sim.popvote.8'),
                      results: rec.results,
                      missingPop: rec.missingPop || 0,
                  },
              ]
            : [];
    }

    function levelSummary(lv) {
        const won = {},
            total = {};
        let allVotes = 0,
            voters = 0,
            electorate = 0;
        lv.results.forEach((r) => {
            if (r.winner != null) won[r.winner] = (won[r.winner] || 0) + 1;
            Object.entries(r.votes).forEach(([pid, v]) => {
                total[pid] = (total[pid] || 0) + v;
                allVotes += v;
            });
            voters += r.voters;
            electorate += r.electorate;
        });
        const rows = Object.keys(total)
            .filter((pid) => total[pid] > 0 || won[pid])
            .map((pid) => ({ pid, won: won[pid] || 0, votes: total[pid] }))
            .sort((a, b) => b.won - a.won || b.votes - a.votes);
        return { rows, allVotes, voters, electorate };
    }

    function renderLocalResult(rec, box, withMap) {
        if (!rec) {
            HemiGameUI.clearView(box);
            return;
        }
        const levels = levelsOf(rec);
        const first = levels[0] ? levelSummary(levels[0]) : null;
        const missing = Math.max(0, ...levels.map((l) => l.missingPop || 0));
        const canToggle = !withMap && hasMap(rec.chamber); // 오른쪽 결과 탭은 위에 큰 지도가 따로 있다
        HemiGameUI.surface(
            box,
            <>
                {'\n            '}
                <div className={'pv-result'}>
                    {'\n                '}
                    <div className={'pv-result-title'}>
                        {rec.title}{' '}
                        <span className={'pv-dim'}>
                            {'— '}
                            {HemiGameUI.content(
                                levels
                                    .map((l) =>
                                        i18n('sim.popvote.9', { office: esc(l.office), results: l.results.length })
                                    )
                                    .join(' · ')
                            )}
                        </span>
                    </div>
                    {'\n                '}
                    {first ? (
                        <div className={'pv-dim pv-small'}>
                            {i18n('sim.popvote.10')}{' '}
                            {HemiGameUI.content(pct(first.voters, first.electorate).toFixed(1))}
                            {i18n('sim.popvote.11')} {HemiGameUI.content(fmt(first.electorate))}
                            {i18n('sim.popvote.12')} {HemiGameUI.content(fmt(first.voters))}
                            {i18n('sim.legis.26')}
                            {HemiGameUI.content(
                                missing
                                    ? esc(' ' + i18n('sim.popvote.13', { missing, DEFAULT_POP: fmt(DEFAULT_POP) }))
                                    : ''
                            )}
                        </div>
                    ) : (
                        ''
                    )}
                    {'\n                '}
                    {rec.applied ? (
                        <div className={'pv-applied'}>{i18n('sim.popvote.14')}</div>
                    ) : (
                        <button
                            {...HemiGameUI.fields('button', {
                                type: 'button',
                                class: 'pv-apply',
                                ...HemiGameUI.props(
                                    HemiGameUI.bindControl('click', () => PopVote.applyLocal(rec.id))
                                ),
                            })}
                        >
                            {i18n('sim.popvote.15')}
                        </button>
                    )}
                    {'\n                '}
                    {withMap ? <div className={'pv-map'} data-map={'local'}></div> : ''}
                    {'\n                '}
                    {levels.map((lv) => {
                        const sum = levelSummary(lv);
                        const unitWord =
                            lv.unit === 'region'
                                ? i18n('sim.mainContentNation.3')
                                : i18n('sim.contentTerritory.1');
                        return (
                            <>
                                {'\n                '}
                                <div className={'pv-level-head'}>
                                    {lv.office}{' '}
                                    <span className={'pv-dim'}>
                                        ({HemiGameUI.content(unitWord)} {HemiGameUI.content(lv.results.length)}
                                        {i18n('sim.popvote.16')}
                                    </span>
                                </div>
                                {'\n                '}
                                <table className={'pv-table'}>
                                    {'\n                    '}
                                    <thead>
                                        <tr>
                                            <th>{i18n('sim.mainContentSetup.2')}</th>
                                            <th>{i18n('sim.revolution.120')}</th>
                                            <th>{i18n('sim.popvote.17')}</th>
                                            <th>{i18n('sim.popvote.18')}</th>
                                        </tr>
                                    </thead>
                                    {'\n                    '}
                                    <tbody>
                                        {sum.rows.map((r) => {
                                            const p = partyById(r.pid);
                                            return (
                                                <>
                                                    {'\n                        '}
                                                    <tr>
                                                        <td>
                                                            <span
                                                                className={'pv-dot'}
                                                                style={HemiGameUI.style(
                                                                    'background:' + (p ? p.color : '#888')
                                                                )}
                                                            ></span>
                                                            {p ? p.name : '?'}
                                                        </td>
                                                        {'\n                        '}
                                                        <td>{HemiGameUI.content(r.won)}</td>
                                                        <td>{HemiGameUI.content(fmt(r.votes))}</td>
                                                        <td>
                                                            {HemiGameUI.content(
                                                                pct(r.votes, sum.allVotes).toFixed(1)
                                                            )}
                                                            %
                                                        </td>
                                                    </tr>
                                                </>
                                            );
                                        })}
                                    </tbody>
                                    {'\n                '}
                                </table>
                                {'\n                '}
                                <details
                                    className={HemiGameUI.label(
                                        'pv-details' + (canToggle ? ' pv-units-host' : '')
                                    )}
                                    data-level={HemiGameUI.label(levels.indexOf(lv))}
                                >
                                    <summary>
                                        {HemiGameUI.content(unitWord)}
                                        {i18n('sim.popvote.19')}
                                        {HemiGameUI.content(lv.results.length)})
                                    </summary>
                                    {'\n                    '}
                                    {canToggle ? unitsToggleHtml() : ''}
                                    {'\n                    '}
                                    <div className={'pv-units'}>
                                        {lv.results.map((r) => {
                                            const p = partyById(r.winner);
                                            const top = Object.entries(r.votes)
                                                .sort((a, b) => b[1] - a[1])
                                                .slice(0, 3);
                                            const all = Object.values(r.votes).reduce((a, b) => a + b, 0);
                                            return (
                                                <div
                                                    className={'pv-unit'}
                                                    style={HemiGameUI.style(
                                                        'border-left-color:' + (p ? p.color : '#888')
                                                    )}
                                                >
                                                    {'\n                            '}
                                                    <div>
                                                        <b>{r.name}</b>
                                                        {r.office && r.office !== lv.office ? (
                                                            <>
                                                                {' '}
                                                                <span className={'pv-dim'}>{r.office}</span>
                                                            </>
                                                        ) : (
                                                            ''
                                                        )}
                                                        {' — '}
                                                        {p ? p.name : esc(i18n('sim.popvote.20'))}
                                                    </div>
                                                    {'\n                            '}
                                                    <div className={'pv-dim pv-small'}>
                                                        {HemiGameUI.content(
                                                            top
                                                                .map(([pid, v]) =>
                                                                    i18n('sim.popvote.21', {
                                                                        name: esc(partyById(pid)?.name || '?'),
                                                                        v: fmt(v),
                                                                        all: pct(v, all).toFixed(1),
                                                                    })
                                                                )
                                                                .join(' · ')
                                                        )}{' '}
                                                        {i18n('sim.popvote.22')}{' '}
                                                        {HemiGameUI.content(
                                                            pct(r.voters, r.electorate).toFixed(1)
                                                        )}
                                                        %
                                                    </div>
                                                    {'\n                            '}
                                                    {(r.alliances || []).map((a) => (
                                                        <div className={'pv-dim pv-small'}>
                                                            {'🤝 '}
                                                            {a.name} {i18n('sim.popvote.23')}{' '}
                                                            <b>{partyById(a.nominee)?.name || '?'}</b>
                                                            {' — '}
                                                            {HemiGameUI.content(
                                                                a.method === 'primary'
                                                                    ? i18n('sim.popvote.24', {
                                                                          name: Object.entries(a.scores)
                                                                              .sort((x, y) => y[1] - x[1])
                                                                              .map(
                                                                                  ([pid, v]) =>
                                                                                      `${esc(partyById(pid)?.name || '?')} ${v}%`
                                                                              )
                                                                              .join(' · '),
                                                                      })
                                                                    : a.method === 'top' || !a.methodLabel
                                                                      ? esc(i18n('sim.popvote.25'))
                                                                      : esc(a.methodLabel)
                                                            )}{' '}
                                                            {i18n('sim.popvote.26')}{' '}
                                                            {HemiGameUI.content(a.transfer)}%
                                                        </div>
                                                    ))}
                                                    {'\n                        '}
                                                </div>
                                            );
                                        })}
                                    </div>
                                    {'\n                    '}
                                    {canToggle ? <div className={'pv-map'} data-map={'local-units'}></div> : ''}
                                    {'\n                '}
                                </details>
                            </>
                        );
                    })}
                    {'\n            '}
                </div>
            </>
        );
        box.querySelectorAll('.pv-units-host').forEach((host) => {
            const lv = levels[+host.dataset.level];
            setupUnitsHost(host, (el) => drawLevelMap(el, rec, lv));
        });
        const mapEl = box.querySelector('[data-map="local"]');
        if (!mapEl) return;
        // 지도: 지역구장 결과가 있으면 지역구마다, 없으면 권역마다 당선 정당 색 (권역 경계는 굵게)
        const dLv = levels.find((l) => l.unit === 'district');
        const rLv = levels.find((l) => l.unit === 'region');
        const byKey = {},
            regionOfKey = {};
        (dLv || rLv).results.forEach((r) =>
            r.keys.forEach((k) => {
                byKey[k] = r;
            })
        );
        if (rLv)
            rLv.results.forEach((r) =>
                r.keys.forEach((k) => {
                    regionOfKey[k] = r;
                })
            );
        drawMap(
            mapEl,
            rec.chamber,
            (key) => {
                const r = byKey[key];
                const p = r && partyById(r.winner);
                if (!p) return 'transparent';
                const all = Object.values(r.votes).reduce((a, b) => a + b, 0);
                return tendencyColorForPct(p.color, 45 + pct(r.votes[r.winner] || 0, all) * 0.55);
            },
            (key) => {
                const r = byKey[key];
                if (!r) return nameOf(rec.chamber, key);
                const p = partyById(r.winner);
                const rg = regionOfKey[key];
                const rp = rg && rg !== r ? partyById(rg.winner) : null;
                return `${r.name}: ${p ? p.name : i18n('sim.popvote.20')}${rg && rg !== r ? ` · ${rg.name} ${rLv.office}: ${rp ? rp.name : i18n('sim.popvote.20')}` : ''}`;
            },
            !dLv && rLv ? (key) => regionOfKey[key]?.id ?? null : null
        );
    }

    // ===================== 현직 단체장 =====================
    // holders['<region|district>:<원>:<권역 id | 지역구 키>'] = { partyId, name, photo, office, since }
    const holderKey = (unit, ch, id) => `${unit}:${ch}:${id}`;
    // 개표 결과를 현직으로 — 같은 정당이 다시 이기면 이름 · 사진은 그대로(재선), 바뀌면 비워서 새로 적게 한다
    function applyLocal(id) {
        const rec =
            S.local.records.find((r) => r.id === id) ||
            (S.local.last && S.local.last.id === id ? S.local.last : null);
        if (!rec || rec.applied) return;
        if(rec.perception?.voided || window.HemiKit?.mods.links?.api?.ballotBlocked?.('local',rec.perception)) return showCustomAlert(i18n('sim.integrity.frozen'));
        const H = S.local.holders;
        levelsOf(rec).forEach((lv) =>
            lv.results.forEach((r) => {
                const key = holderKey(lv.unit, rec.chamber, r.id);
                const prev = H[key];
                const same = prev && String(prev.partyId) === String(r.winner);
                H[key] = {
                    partyId: r.winner,
                    name: same ? prev.name : '',
                    photo: same ? prev.photo : '',
                    office: r.office || lv.office,
                    since: same ? prev.since : rec.year || '',
                };
            })
        );
        rec.applied = true;
        S.local.chamber = rec.chamber;
        renderLocal();
        showHoldersOnDisplay(true);
    }
    function setHolder(key, field, value) {
        const H = S.local.holders;
        const lv = String(key).split(':')[0];
        const h = H[key] || (H[key] = { partyId: '', name: '', photo: '', office: officeOf(lv), since: '' });
        h[field] = value;
        if (field === 'partyId' && !value && !h.name && !h.photo) delete H[key];
        renderHolders();
        if (ge('dispTabPopVote')?.dataset.view === 'holders') showHoldersOnDisplay(false);
    }
    function setOffice(key, value) {
        const v = String(value || '').trim();
        if (v) S.local.offices[key] = v;
        else delete S.local.offices[key];
        renderHolders();
        if (ge('dispTabPopVote')?.dataset.view === 'holders') showHoldersOnDisplay(false);
    }
    function uploadHolderPhoto(input, key) {
        const file = input.files && input.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (e) => setHolder(key, 'photo', e.target.result);
        reader.readAsDataURL(file);
    }
    // 오른쪽 현황 화면에서 바로 이름 · 사진 넣기 — 현황 화면은 다시 그리지 않고(다음 칸으로 넘어가는 클릭 · 포커스가 끊기지 않게)
    // 그 카드만 고치고, 왼쪽 현직 단체장 목록만 다시 그린다
    function setHolderQuick(key, field, value) {
        const H = S.local.holders;
        const lv = String(key).split(':')[0];
        const h = H[key] || (H[key] = { partyId: '', name: '', photo: '', office: officeOf(lv), since: '' });
        h[field] = value;
        if (!h.partyId && !h.name && !h.photo) delete H[key];
        renderHolders();
        const card = ge('pvDisplay')?.querySelector(`.pv-hcard[data-key="${CSS.escape(key)}"]`);
        if (card && field === 'photo') {
            const ph = card.querySelector('.pv-holder-photo');
            const input = ph && ph.querySelector('input');
            if (ph) {
                HemiGameUI.surface(ph, value ? <img src={HemiGameUI.label(value)} alt={''} /> : '👤');
                if (input) ph.appendChild(input);
            }
        }
    }
    function uploadHolderPhotoQuick(input, key) {
        const file = input.files && input.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (e) => {
            setHolderQuick(key, 'photo', e.target.result);
            input.value = '';
        };
        reader.readAsDataURL(file);
    }
    // 권역 → 그 권역의 지역구 묶음 (권역에 안 든 지역구는 맨 끝 "권역 없음")
    function holderTree(ch) {
        const H = S.local.holders;
        const regs = regionUnits(ch);
        const inRegion = new Set();
        const groups = regs.map((r) => {
            r.keys.forEach((k) => inRegion.add(k));
            return {
                region: r,
                rKey: holderKey('region', ch, r.id),
                head: H[holderKey('region', ch, r.id)] || null,
                districts: r.keys.map((k) => ({
                    id: k,
                    name: nameOf(ch, k),
                    key: holderKey('district', ch, k),
                    h: H[holderKey('district', ch, k)] || null,
                })),
            };
        });
        const rest = districtKeys(ch).filter((k) => !inRegion.has(k));
        if (rest.length)
            groups.push({
                region: null,
                rKey: null,
                head: null,
                districts: rest.map((k) => ({
                    id: k,
                    name: nameOf(ch, k),
                    key: holderKey('district', ch, k),
                    h: H[holderKey('district', ch, k)] || null,
                })),
            });
        return groups;
    }
    function partyOptions(sel) {
        return (
            <>
                {HemiGameUI.content(<option value={''}>{i18n('sim.popvote.27')}</option>)}
                {HemiGameUI.content(
                    livingParties([sel]).map((p) => (
                        <option
                            {...HemiGameUI.fields('option', {
                                value: p.id,
                                ...HemiGameUI.props(String(p.id) === String(sel) ? 'selected' : ''),
                            })}
                        >
                            {p.name}
                        </option>
                    ))
                )}
            </>
        );
    }
    const filledH = (h) => !!(h && h.partyId !== '' && h.partyId != null);
    function holderEditRow(key, name, h, office, big) {
        const p = h ? partyById(h.partyId) : null;
        const [unit] = String(key).split(':');
        const custom = String(S.local.offices[key] || '');
        return (
            <div
                className={HemiGameUI.label('pv-holder' + (big ? ' pv-holder-big' : ''))}
                style={HemiGameUI.style('border-left-color:' + (p ? p.color : '#555'))}
            >
                {'\n            '}
                <label className={'pv-holder-photo'} title={i18n('sim.coup.74')}>
                    {h && h.photo ? <img src={HemiGameUI.label(h.photo)} alt={''} /> : '👤'}
                    {'\n                '}
                    <input
                        {...HemiGameUI.fields('input', {
                            type: 'file',
                            accept: 'image/*',
                            'data-key': esc(key),
                            ...HemiGameUI.props(
                                HemiGameUI.bindControl('change', (field) =>
                                    PopVote.uploadHolderPhoto(field, field.dataset.key)
                                )
                            ),
                        })}
                    />
                </label>
                {'\n            '}
                <div className={'pv-holder-main'}>
                    {'\n                '}
                    <div className={'pv-holder-unit'}>
                        {name}
                        {'\n                    '}
                        <span className={'pv-dim pv-small'}>{i18n('sim.popvote.28')}</span>
                        <input
                            {...HemiGameUI.fields('input', {
                                type: 'text',
                                class: 'pv-holder-office',
                                value: esc(custom),
                                placeholder: esc(custom ? officeOf(unit) : office),
                                title: esc(
                                    i18n('sim.popvote.29', {
                                        unit:
                                            unit === 'region'
                                                ? i18n('sim.mainContentNation.3')
                                                : i18n('sim.contentTerritory.1'),
                                        office: officeOf(unit),
                                    })
                                ),
                                'data-key': esc(key),
                                ...HemiGameUI.props(
                                    HemiGameUI.bindControl('change', (field) =>
                                        PopVote.setOffice(field.dataset.key, field.value)
                                    )
                                ),
                            })}
                        />
                        {'\n                    '}
                        {h && h.since ? <span className={'pv-dim'}>{h.since}~</span> : ''}
                    </div>
                    {'\n                '}
                    <div className={'pv-holder-fields'}>
                        {'\n                    '}
                        <input
                            {...HemiGameUI.fields('input', {
                                type: 'text',
                                value: esc(h ? h.name : ''),
                                placeholder: esc(i18n('sim.contentDate.11')),
                                'data-key': esc(key),
                                ...HemiGameUI.props(
                                    HemiGameUI.bindControl('change', (field) =>
                                        PopVote.setHolder(field.dataset.key, 'name', field.value)
                                    )
                                ),
                            })}
                        />
                        {'\n                    '}
                        <select
                            {...HemiGameUI.fields('select', {
                                'data-key': esc(key),
                                ...HemiGameUI.props(
                                    HemiGameUI.bindControl('change', (field) =>
                                        PopVote.setHolder(field.dataset.key, 'partyId', field.value)
                                    )
                                ),
                            })}
                        >
                            {partyOptions(h ? h.partyId : '')}
                        </select>
                        {'\n                '}
                    </div>
                    {'\n            '}
                </div>
                {'\n        '}
            </div>
        );
    }
    function renderHolders() {
        const box = ge('pvHolders');
        if (!box) return;
        const ch = chamberOk(S.local.chamber);
        const groups = holderTree(ch);
        if (!groups.length) {
            HemiGameUI.clearView(box);
            return;
        }
        const all = groups.flatMap((g) => (g.region ? [g.head] : []).concat(g.districts.map((d) => d.h)));
        const filled = all.filter(filledH).length;
        HemiGameUI.surface(
            box,
            <>
                {'\n            '}
                <details
                    {...HemiGameUI.fields('details', {
                        class: 'pv-details pv-holders',
                        ...HemiGameUI.props(filled ? 'open' : ''),
                    })}
                >
                    {'\n                '}
                    <summary>
                        {i18n('sim.popvote.30')}
                        {HemiGameUI.content(filled)}
                        {' / '}
                        {HemiGameUI.content(all.length)})
                    </summary>
                    {'\n                '}
                    <button
                        {...HemiGameUI.fields('button', {
                            type: 'button',
                            class: 'pv-holders-map',
                            ...HemiGameUI.props(HemiGameUI.bindControl('click', () => PopVote.showHolders())),
                        })}
                    >
                        {i18n('sim.popvote.31')}
                    </button>
                    {'\n                '}
                    {groups.map((g) => (
                        <>
                            {'\n                '}
                            <div className={'pv-holder-group'}>
                                {'\n                    '}
                                {g.region ? (
                                    holderEditRow(
                                        g.rKey,
                                        g.region.name,
                                        g.head,
                                        holderOffice('region', ch, g.region.id, g.head),
                                        true
                                    )
                                ) : (
                                    <div className={'pv-holder-nogroup'}>{i18n('sim.popvote.32')}</div>
                                )}
                                {'\n                    '}
                                <details className={'pv-holder-sub'}>
                                    <summary>
                                        {officeOf('district')}{' '}
                                        {HemiGameUI.content(g.districts.filter((d) => filledH(d.h)).length)}
                                        {' / '}
                                        {HemiGameUI.content(g.districts.length)}
                                    </summary>
                                    {'\n                        '}
                                    <div className={'pv-holder-list'}>
                                        {HemiGameUI.content(
                                            HemiGameUI.joinViews(
                                                g.districts.map((d) =>
                                                    holderEditRow(
                                                        d.key,
                                                        d.name,
                                                        d.h,
                                                        holderOffice('district', ch, d.id, d.h),
                                                        false
                                                    )
                                                ),
                                                ''
                                            )
                                        )}
                                    </div>
                                    {'\n                    '}
                                </details>
                                {'\n                '}
                            </div>
                        </>
                    ))}
                    {'\n            '}
                </details>
            </>
        );
    }
    // 오른쪽 시각 화면: 내각 화면처럼 권역장 카드 아래에 그 권역의 지역구장 카드
    // key가 있으면 사진을 눌러 올리고 이름을 바로 적을 수 있는 카드 (현직 단체장 칸을 일일이 열지 않아도 되게)
    function holderCard(name, h, office, big, key) {
        const p = h ? partyById(h.partyId) : null;
        const k = key ? esc(key) : '';
        return (
            <div
                {...HemiGameUI.fields('div', {
                    class: 'pv-hcard' + (big ? ' pv-hcard-big' : ''),
                    style: 'border-left-color:' + (p ? p.color : '#555'),
                    ...HemiGameUI.props(key ? ` data-key="${k}"` : ''),
                })}
            >
                {'\n            '}
                {key ? (
                    <label
                        className={HemiGameUI.label(
                            'pv-holder-photo pv-hcard-photo' + (big ? '' : ' pv-holder-photo-sm')
                        )}
                        title={i18n('sim.popvote.33')}
                    >
                        {h && h.photo ? <img src={HemiGameUI.label(h.photo)} alt={''} /> : '👤'}
                        <input
                            {...HemiGameUI.fields('input', {
                                type: 'file',
                                accept: 'image/*',
                                'data-key': k,
                                ...HemiGameUI.props(
                                    HemiGameUI.bindControl('change', (field) =>
                                        PopVote.uploadHolderPhotoQuick(field, field.dataset.key)
                                    )
                                ),
                            })}
                        />
                    </label>
                ) : (
                    <span className={HemiGameUI.label('pv-holder-photo' + (big ? '' : ' pv-holder-photo-sm'))}>
                        {h && h.photo ? <img src={HemiGameUI.label(h.photo)} alt={''} /> : '👤'}
                    </span>
                )}
                {'\n            '}
                <span className={'pv-hcard-main'}>
                    {'\n                '}
                    <span className={'pv-hcard-office'}>
                        {name} {office}
                    </span>
                    {'\n                '}
                    {key ? (
                        <input
                            {...HemiGameUI.fields('input', {
                                type: 'text',
                                class: 'pv-hcard-name pv-hcard-name-input',
                                value: esc(h && h.name ? h.name : ''),
                                placeholder: filledH(h) ? i18n('sim.popvote.34') : i18n('sim.popvote.35'),
                                'data-key': k,
                                ...HemiGameUI.props(
                                    HemiGameUI.bindControl('change', (field) =>
                                        PopVote.setHolderQuick(field.dataset.key, 'name', field.value.trim())
                                    )
                                ),
                                ...HemiGameUI.props(
                                    HemiGameUI.bindControl('keydown', (field, event) => {
                                        if (event.key === 'Enter') field.blur();
                                    })
                                ),
                            })}
                        />
                    ) : (
                        <b className={'pv-hcard-name'}>
                            {h && h.name ? h.name : filledH(h) ? i18n('sim.popvote.36') : i18n('sim.core.41')}
                        </b>
                    )}
                    {'\n                '}
                    {p ? (
                        <span className={'pv-hcard-party'}>
                            <span className={'pv-dot'} style={HemiGameUI.style('background:' + p.color)}></span>
                            {p.name}
                        </span>
                    ) : (
                        ''
                    )}
                    {'\n            '}
                </span>
                {'\n        '}
            </div>
        );
    }
    let holdersView = (() => {
        try {
            return localStorage.getItem('pvHoldersView') === 'region' ? 'region' : 'district';
        } catch (e) {
            return 'district';
        }
    })();
    function showHoldersOnDisplay(open) {
        const btn = ge('dispTabPopVote');
        const box = ge('pvDisplay');
        if (!btn || !box) return;
        const ch = chamberOk(S.local.chamber);
        const groups = holderTree(ch);
        btn.querySelector('.disp-tab-label').textContent = i18n('sim.popvote.37');
        btn.dataset.view = 'holders';
        btn.style.display = '';
        const counts = (list) => {
            const c = {};
            list.forEach((h) => {
                const pid = filledH(h) ? String(h.partyId) : '';
                c[pid] = (c[pid] || 0) + 1;
            });
            return c;
        };
        const chips = (c) =>
            Object.keys(c)
                .sort((a, b) => (a === '') - (b === '') || c[b] - c[a])
                .map((pid) => {
                    const p = partyById(pid);
                    return (
                        <span className={'pv-count-chip'}>
                            <span
                                className={'pv-dot'}
                                style={HemiGameUI.style('background:' + (p ? p.color : '#888'))}
                            ></span>
                            {p ? p.name : i18n('sim.core.41')} {HemiGameUI.content(c[pid])}
                        </span>
                    );
                });
        const heads = groups.filter((g) => g.region).map((g) => g.head);
        const dists = groups.flatMap((g) => g.districts.map((d) => d.h));
        HemiGameUI.surface(
            box,
            <>
                {'\n            '}
                <div className={'pv-result'}>
                    {'\n                '}
                    <div className={'pv-result-title'}>{i18n('sim.popvote.38')}</div>
                    {'\n                '}
                    <div className={'pv-dim pv-small'}>{i18n('sim.popvote.39')}</div>
                    {'\n                '}
                    {heads.length ? (
                        <>
                            <div className={'pv-level-head'}>
                                {officeOf('region')} {HemiGameUI.content(heads.length)}
                                {i18n('sim.legis.26')}
                            </div>
                            <div className={'pv-holder-counts'}>{chips(counts(heads))}</div>
                        </>
                    ) : (
                        ''
                    )}
                    {'\n                '}
                    {dists.length ? (
                        <>
                            <div className={'pv-level-head'}>
                                {officeOf('district')} {HemiGameUI.content(dists.length)}
                                {i18n('sim.legis.26')}
                            </div>
                            <div className={'pv-holder-counts'}>{chips(counts(dists))}</div>
                        </>
                    ) : (
                        ''
                    )}
                    {'\n                '}
                    {heads.some(filledH) && dists.some(filledH) ? (
                        <div className={'pv-view-toggle pv-holders-view'} role={'group'}>
                            {[
                                ['region', esc(i18n('sim.district.56'))],
                                ['district', esc(i18n('sim.district.55'))],
                            ].map(([v, t]) => (
                                <button type={'button'} data-v={HemiGameUI.label(v)}>
                                    {HemiGameUI.content(t)}
                                </button>
                            ))}
                        </div>
                    ) : (
                        ''
                    )}
                    {'\n                '}
                    <div className={'pv-map'} data-map={'holders'}></div>
                    {'\n                '}
                    {groups.map((g) => (
                        <>
                            {'\n                '}
                            <div className={'pv-hgroup'}>
                                {'\n                    '}
                                {g.region ? (
                                    holderCard(
                                        g.region.name,
                                        g.head,
                                        holderOffice('region', ch, g.region.id, g.head),
                                        true,
                                        g.rKey
                                    )
                                ) : (
                                    <div className={'pv-holder-nogroup'}>{i18n('sim.popvote.32')}</div>
                                )}
                                {'\n                    '}
                                <div className={'pv-hgrid'}>
                                    {HemiGameUI.content(
                                        HemiGameUI.joinViews(
                                            g.districts.map((d) =>
                                                holderCard(
                                                    d.name,
                                                    d.h,
                                                    holderOffice('district', ch, d.id, d.h),
                                                    false,
                                                    d.key
                                                )
                                            ),
                                            ''
                                        )
                                    )}
                                </div>
                                {'\n                '}
                            </div>
                        </>
                    ))}
                    {'\n            '}
                </div>
            </>
        );
        // 지도: 권역별(권역장 정당 색 · 권역 안쪽 경계 없이 바깥 둘레만) / 지역구별(지역구장 정당 색 · 지역구 경계 그대로)
        // 둘 다 있으면 위 단추로 바꿔 본다 (고른 보기는 이 기기에 기억). 하나만 있으면 그 보기로
        const H = S.local.holders;
        const regionOfKey = {};
        groups.forEach((g) => {
            if (g.region)
                g.region.keys.forEach((k) => {
                    regionOfKey[k] = g;
                });
        });
        const hasHeads = heads.some(filledH),
            hasDists = dists.some(filledH);
        const view = hasHeads && hasDists ? holdersView : hasHeads ? 'region' : 'district';
        const mapEl = box.querySelector('[data-map="holders"]');
        box.querySelectorAll('.pv-holders-view button').forEach((b) => {
            b.classList.toggle('active', b.dataset.v === view);
            b.addEventListener('click', () => {
                holdersView = b.dataset.v;
                try {
                    localStorage.setItem('pvHoldersView', holdersView);
                } catch (e) {
                    /* 저장 불가 환경 */
                }
                showHoldersOnDisplay(false);
            });
        });
        const colorOf = (h) => {
            const p = filledH(h) ? partyById(h.partyId) : null;
            return p ? tendencyColorForPct(p.color, 75) : 'transparent';
        };
        const line = (label, h) =>
            `${label}: ${h && h.name ? h.name + ' ' : ''}${filledH(h) ? `(${partyById(h.partyId)?.name || '?'})` : i18n('sim.core.41')}`;
        drawMap(
            mapEl,
            ch,
            (key) =>
                view === 'region' ? colorOf(regionOfKey[key]?.head) : colorOf(H[holderKey('district', ch, key)]),
            (key) => {
                const g = regionOfKey[key];
                const dl = dists.length
                    ? line(nameOf(ch, key), H[holderKey('district', ch, key)])
                    : nameOf(ch, key);
                const rl = g ? line(g.region.name, g.head) : '';
                return (view === 'region' ? [rl, dl] : [dl, rl]).filter(Boolean).join(' · ');
            },
            view === 'region' ? (key) => regionOfKey[key]?.region.id ?? null : null
        );
        if (open) {
            if (typeof switchDispTab === 'function') switchDispTab('popVote');
        }
    }

    // ===================== 국민투표 =====================
    function runRef() {
        readRefInputs();
        const R = S.ref;
        const q = (R.question || '').trim();
        if (!q) {
            showCustomAlert(i18n('sim.popvote.40'));
            return;
        }
        const ch = chamberOk(R.chamber);
        const keys = districtKeys(ch);
        const parts = [];
        let missingPop = 0;
        if (keys.length) {
            keys.forEach((k) => {
                let pop = popOf(ch, k);
                if (pop == null) {
                    pop = DEFAULT_POP;
                    missingPop++;
                }
                pop = voterPop(ch, k, 'referendum', pop);
                const shares = voterShares(ch, k, 'referendum', partySharesFor(ch, k, 5));
                parts.push(
                    opinion.referendumArea(
                        R,
                        { key: k, name: nameOf(ch, k), electorate: pop },
                        shares,
                        gameSession.random
                    )
                );
            });
        } else {
            // 지역구가 없으면 전국 하나로 — 지지율 탭의 전국 지지율 사용
            const store = simState.elecStore[ch] || {};
            const list = runningParties();
            const tot = list.reduce((a, p) => a + (store[p.id]?.prob || 0), 0);
            const shares = {};
            if (tot > 0)
                list.forEach((p) => {
                    if ((store[p.id]?.prob || 0) > 0) shares[p.id] = store[p.id].prob / tot;
                });
            parts.push(
                opinion.referendumArea(
                    R,
                    { key: null, name: i18n('sim.popvote.41'), electorate: NATION_VOTERS },
                    shares,
                    gameSession.random
                )
            );
        }
        const perception = electionDayPerception();
        if (perception.incident) {
            const capacity = 1 - perception.incident.loss / 100;
            for (const part of parts) {
                const share = part.voters ? part.yes / part.voters : 0;
                part.voters = Math.round(part.voters * capacity);
                part.yes = Math.round(part.voters * share);
                part.no = part.voters - part.yes;
            }
        }
        const result = opinion.referendumResult(R, parts);
        const rec = {
            id: 'ref' + Date.now().toString(36),
            question: q,
            year: R.year || autoYear(),
            gameDate: gameDate(),
            chamber: ch,
            quorumOn: R.quorumOn,
            quorum: R.quorum,
            stances: { ...R.stances },
            parts,
            ...result,
            missingPop,
            at: Date.now(),
        };
        window.HemiKit?.mods.links?.api?.registerBallot?.('ref',perception,[
            {id:'yes',name:i18n('sim.ballot.yes'),n:rec.yes},{id:'no',name:i18n('sim.ballot.no'),n:rec.no}
        ],{winner:rec.passed?'yes':'no'});
        R.last = rec;
        rec.perception = perception;
        R.records.unshift(rec);
        R.records = R.records.slice(0, MAX_RECORDS);
        recordsChanged();
        renderRef();
        showOnDisplay('ref', rec, true);
    }

    function renderRefResult(rec, box, withMap) {
        if (!rec) {
            HemiGameUI.clearView(box);
            return;
        }
        const yesP = pct(rec.yes, rec.voters),
            noP = pct(rec.no, rec.voters);
        const canToggle = !withMap && hasMap(rec.chamber) && rec.parts.some((x) => x.key); // 오른쪽 결과 탭은 위에 큰 지도가 따로 있다
        const verdict = rec.passed
            ? i18n('sim.core.73')
            : rec.quorumFail
              ? i18n('sim.popvote.42')
              : i18n('sim.core.74');
        HemiGameUI.surface(
            box,
            <>
                {'\n            '}
                <div className={'pv-result'}>
                    {'\n                '}
                    <div className={'pv-result-title'}>
                        {rec.question}
                        {rec.year ? (
                            <>
                                {' '}
                                <span className={'pv-dim'}>({rec.year})</span>
                            </>
                        ) : (
                            ''
                        )}
                    </div>
                    {'\n                '}
                    <div className={HemiGameUI.label('pv-verdict ' + (rec.passed ? 'pv-yes' : 'pv-no'))}>
                        {HemiGameUI.content(verdict)}
                    </div>
                    {'\n                '}
                    <div className={'pv-bar'}>
                        <span className={'pv-bar-yes'} style={HemiGameUI.style('width:' + yesP + '%')}></span>
                        <span className={'pv-bar-no'} style={HemiGameUI.style('width:' + noP + '%')}></span>
                    </div>
                    {'\n                '}
                    <div className={'pv-ref-nums'}>
                        {'\n                    '}
                        <div>
                            <span className={'pv-dim'}>{i18n('sim.contentVote.23')}</span>{' '}
                            <b>{HemiGameUI.content(fmt(rec.yes))}</b>
                            {i18n('sim.popvote.43')}
                            {HemiGameUI.content(yesP.toFixed(1))}%)
                        </div>
                        {'\n                    '}
                        <div>
                            <span className={'pv-dim'}>{i18n('sim.contentVote.24')}</span>{' '}
                            <b>{HemiGameUI.content(fmt(rec.no))}</b>
                            {i18n('sim.popvote.43')}
                            {HemiGameUI.content(noP.toFixed(1))}%)
                        </div>
                        {'\n                '}
                    </div>
                    {'\n                '}
                    <div className={'pv-dim pv-small'}>
                        {i18n('sim.popvote.10')} {HemiGameUI.content(pct(rec.voters, rec.electorate).toFixed(1))}%
                        ({HemiGameUI.content(fmt(rec.voters))}
                        {' / '}
                        {HemiGameUI.content(fmt(rec.electorate))}
                        {i18n('sim.revolution.122')}
                        {HemiGameUI.content(
                            rec.quorumOn ? esc(' ' + i18n('sim.popvote.44', { quorum: rec.quorum })) : ''
                        )}
                        {HemiGameUI.content(
                            rec.missingPop
                                ? esc(
                                      ' ' +
                                          i18n('sim.popvote.45', {
                                              missingPop: rec.missingPop,
                                              DEFAULT_POP: fmt(DEFAULT_POP),
                                          })
                                  )
                                : ''
                        )}
                    </div>
                    {'\n                '}
                    {withMap && (rec.parts.length > 1 || rec.parts[0]?.key) ? (
                        <div className={'pv-map'} data-map={'ref'}></div>
                    ) : (
                        ''
                    )}
                    {'\n                '}
                    {rec.parts.length > 1 ? (
                        <details className={HemiGameUI.label('pv-details' + (canToggle ? ' pv-units-host' : ''))}>
                            <summary>
                                {i18n('sim.popvote.46')}
                                {HemiGameUI.content(rec.parts.length)})
                            </summary>
                            {canToggle ? unitsToggleHtml() : ''}
                            <div className={'pv-units'}>
                                {rec.parts.map((x) => (
                                    <>
                                        {'\n                    '}
                                        <div
                                            className={'pv-unit'}
                                            style={HemiGameUI.style(
                                                'border-left-color:' +
                                                    (x.yes > x.no ? 'var(--pv-yes)' : 'var(--pv-no)')
                                            )}
                                        >
                                            <div>
                                                <b>{x.name}</b> {i18n('sim.popvote.47')}{' '}
                                                {HemiGameUI.content(pct(x.yes, x.voters).toFixed(1))}%
                                            </div>
                                            {'\n                    '}
                                            <div className={'pv-dim pv-small'}>
                                                {i18n('sim.contentVote.23')} {HemiGameUI.content(fmt(x.yes))}{' '}
                                                {i18n('sim.legis.20')} {HemiGameUI.content(fmt(x.no))}{' '}
                                                {i18n('sim.popvote.22')}{' '}
                                                {HemiGameUI.content(pct(x.voters, x.electorate).toFixed(1))}%
                                            </div>
                                        </div>
                                    </>
                                ))}
                            </div>
                            {canToggle ? <div className={'pv-map'} data-map={'ref-units'}></div> : ''}
                        </details>
                    ) : (
                        ''
                    )}
                    {'\n            '}
                </div>
            </>
        );
        const host = box.querySelector('.pv-units-host');
        if (host) setupUnitsHost(host, (el) => drawRefMap(el, rec));
        const mapEl = box.querySelector('[data-map="ref"]');
        if (mapEl) drawRefMap(mapEl, rec);
    }

    // 국민투표 지도 — 찬성이 많은 지역구는 초록, 반대가 많은 지역구는 빨강 (차이가 클수록 진하게)
    function drawRefMap(mapEl, rec) {
        const byKey = {};
        rec.parts.forEach((x) => {
            if (x.key) byKey[x.key] = x;
        });
        drawMap(
            mapEl,
            rec.chamber,
            (key) => {
                const x = byKey[key];
                if (!x || !x.voters) return 'transparent';
                const y = pct(x.yes, x.voters);
                return y >= 50
                    ? tendencyColorForPct('#16a34a', 35 + (y - 50) * 1.3)
                    : tendencyColorForPct('#dc2626', 35 + (50 - y) * 1.3);
            },
            (key) => {
                const x = byKey[key];
                return x
                    ? i18n('sim.popvote.48', {
                          name: x.name,
                          voters: pct(x.yes, x.voters).toFixed(1),
                          electorate: pct(x.voters, x.electorate).toFixed(1),
                      })
                    : nameOf(rec.chamber, key);
            }
        );
    }

    // ---- 오른쪽 시각 화면의 결과 탭 (지도 포함) ----
    function showOnDisplay(kind, rec, open) {
        const btn = ge('dispTabPopVote');
        const box = ge('pvDisplay');
        if (!btn || !box || !rec) return;
        btn.querySelector('.disp-tab-label').textContent =
            kind === 'local' ? i18n('sim.dispTabPopVote.1') : i18n('sim.popvote.49');
        btn.dataset.view = kind;
        btn.style.display = '';
        if (kind === 'local') renderLocalResult(rec, box, true);
        else renderRefResult(rec, box, true);
        if (open) {
            if (typeof switchDispTab === 'function') switchDispTab('popVote');
        }
    }

    // ---- 단위별 결과: 목록 ↔ 지도 ----
    // 왼쪽 패널의 "지역구별 · 권역별 결과"를 목록 대신 지도로도 본다. 고른 보기는 이 기기에 기억하고 모든 결과에 같이 적용
    let unitsView = (() => {
        try {
            return localStorage.getItem('pvUnitsView') === 'map' ? 'map' : 'list';
        } catch (e) {
            return 'list';
        }
    })();
    const hasMap = (ch) => typeof districtSvgMapFor === 'function' && !!districtSvgMapFor(ch);
    function unitsToggleHtml() {
        return (
            <div className={'pv-view-toggle'} role={'group'}>
                {[
                    ['list', i18n('sim.popvote.50')],
                    ['map', i18n('sim.popvote.51')],
                ].map(([v, t]) => (
                    <button
                        {...HemiGameUI.fields('button', {
                            type: 'button',
                            'data-v': v,
                            ...HemiGameUI.props(HemiGameUI.bindControl('click', () => PopVote.setUnitsView(v))),
                        })}
                    >
                        {HemiGameUI.content(t)}
                    </button>
                ))}
            </div>
        );
    }
    function setupUnitsHost(host, draw) {
        const mapEl = host.querySelector('.pv-map');
        if (mapEl) mapEl._pvDraw = draw;
        applyUnitsView(host);
    }
    function applyUnitsView(host) {
        const map = unitsView === 'map';
        const list = host.querySelector('.pv-units');
        const mapEl = host.querySelector('.pv-map');
        if (list) list.hidden = map;
        if (mapEl) {
            mapEl.hidden = !map;
            // 지도는 처음 지도 보기로 바꿀 때 한 번만 그린다
            if (map && !mapEl.dataset.drawn && mapEl._pvDraw) {
                mapEl.dataset.drawn = '1';
                mapEl._pvDraw(mapEl);
            }
        }
        host.querySelectorAll('.pv-view-toggle button').forEach((b) =>
            b.classList.toggle('active', b.dataset.v === unitsView)
        );
    }
    function setUnitsView(v) {
        unitsView = v === 'map' ? 'map' : 'list';
        try {
            localStorage.setItem('pvUnitsView', unitsView);
        } catch (e) {
            /* 저장 불가 환경 */
        }
        document.querySelectorAll('.pv-units-host').forEach(applyUnitsView);
    }
    // 지방선거 한 단계(권역장 또는 지역구장)의 지도 — 당선 정당 색, 득표율이 높을수록 진하게 (권역 단계는 권역 경계를 굵게)
    function drawLevelMap(el, rec, lv) {
        const byKey = {};
        lv.results.forEach((r) =>
            r.keys.forEach((k) => {
                byKey[k] = r;
            })
        );
        drawMap(
            el,
            rec.chamber,
            (key) => {
                const r = byKey[key];
                const p = r && partyById(r.winner);
                if (!p) return 'transparent';
                const all = Object.values(r.votes).reduce((a, b) => a + b, 0);
                return tendencyColorForPct(p.color, 45 + pct(r.votes[r.winner] || 0, all) * 0.55);
            },
            (key) => {
                const r = byKey[key];
                if (!r) return nameOf(rec.chamber, key);
                const p = partyById(r.winner);
                const all = Object.values(r.votes).reduce((a, b) => a + b, 0);
                return `${r.name}: ${p ? `${p.name} ${pct(r.votes[r.winner] || 0, all).toFixed(1)}%` : i18n('sim.popvote.20')}`;
            },
            lv.unit === 'region' ? (key) => byKey[key]?.id ?? null : null
        );
    }

    // ---- 지도 (지역구 지도가 있을 때만) ----
    // 확대 · 축소 · 이동은 모든 지도 공용(main.js mapZoomAttach — 오른쪽 위 버튼, Shift+스크롤, 휠클릭 드래그).
    // 지도 틀의 가로세로 비율은 실제 도형이 차지하는 범위(맞춘 viewBox)로 정한다 — 저장된 viewBox가 도형보다 훨씬 크면
    // 지도가 틀 가운데에 점처럼 작게 그려지던 문제. 숨은 화면에서 그리면 도형 크기를 잴 수 없어서, 보이게 되면 다시 그린다.
    function drawMap(el, ch, getFill, title, groupOf) {
        if (!el) return;
        const map = typeof districtSvgMapFor === 'function' ? districtSvgMapFor(ch) : null;
        if (!map) {
            el.remove();
            return;
        }
        if (!el._pz) el._pz = { zoom: 1, cx: null, cy: null, baseViewBox: null };
        const opts = { chamber: ch, getFill, title, groupOf: groupOf || undefined, panZoom: el._pz };
        const render = () => {
            el._pz.baseViewBox = null;
            renderDistrictSvgInto(el, opts);
            const b = el._pz.baseViewBox;
            const vb = b
                ? [b.w, b.h]
                : String(map.viewBox || '0 0 100 100')
                      .split(/[\s,]+/)
                      .map(Number)
                      .slice(2);
            if (vb[0] > 0 && vb[1] > 0) el.style.aspectRatio = `${vb[0]} / ${vb[1]}`;
            return !!b;
        };
        if (render() || !window.ResizeObserver) return;
        // 숨은 화면(닫힌 탭 · 접힌 목록)에서 그려져 도형 크기를 못 쟀다 — 보이게 되면 한 번 다시 그린다
        el._pvRO?.disconnect();
        el._pvRO = new ResizeObserver(() => {
            if (el.getBoundingClientRect().width <= 0) return;
            el._pvRO.disconnect();
            el._pvRO = null;
            render();
        });
        el._pvRO.observe(el);
    }

    // ===================== 화면 =====================
    function chamberOptions(sel) {
        return chamberList().map((c) => (
            <option
                {...HemiGameUI.fields('option', { value: c, ...HemiGameUI.props(c === sel ? 'selected' : '') })}
            >
                {chamberDisplayName(c)}
            </option>
        ));
    }
    function readLocalInputs() {
        const L = S.local;
        L.title = ge('pvLocalTitle')?.value || '';
        L.year = ge('pvLocalYear')?.value || '';
        if (ge('pvLocalOfficeRegion')) {
            L.officeRegion = ge('pvLocalOfficeRegion').value.trim() || i18n('sim.popvote.1');
            L.officeDistrict = ge('pvLocalOfficeDistrict').value.trim() || i18n('sim.popvote.2');
            L.doRegion = !!ge('pvLocalDoRegion').checked;
            L.doDistrict = !!ge('pvLocalDoDistrict').checked;
        }
        L.chamber = ge('pvLocalChamber')?.value || 'house';
        L.turnout = clamp(parseFloat(ge('pvLocalTurnout')?.value) || 55, 1, 100);
        L.noise = clamp(parseFloat(ge('pvLocalNoise')?.value) || 0, 0, 50);
    }
    function readRefInputs() {
        const R = S.ref;
        R.question = ge('pvRefQuestion')?.value || '';
        R.year = ge('pvRefYear')?.value || '';
        R.chamber = ge('pvRefChamber')?.value || 'house';
        R.turnout = clamp(parseFloat(ge('pvRefTurnout')?.value) || 55, 1, 100);
        R.quorumOn = !!ge('pvRefQuorumOn')?.checked;
        R.quorum = clamp(parseFloat(ge('pvRefQuorum')?.value) || 0, 0, 100);
        document.querySelectorAll('#pvRefStances select[data-pid]').forEach((sel) => {
            R.stances[sel.dataset.pid] = sel.value;
        });
    }

    function popStatus(ch, unit) {
        const keys = districtKeys(ch);
        if (!keys.length) return i18n('sim.popvote.52');
        const withPop = keys.filter((k) => popOf(ch, k) != null);
        const total = withPop.reduce((a, k) => a + popOf(ch, k), 0);
        const regionCount = (simState.regions[ch] || []).length;
        return (
            i18n('sim.popvote.53', { keys: keys.length, withPop: withPop.length, total: fmt(total) }) +
            (unit === 'region'
                ? ' ' +
                  i18n('sim.popvote.55', {
                      regionCount,
                      regionCount2: regionCount ? '' : ' ' + i18n('sim.popvote.54'),
                  })
                : '')
        );
    }

    function renderLocal() {
        const box = ge('pvLocalForm');
        if (!box) return;
        const L = S.local;
        L.chamber = chamberOk(L.chamber);
        HemiGameUI.surface(
            box,
            <>
                {'\n            '}
                <div className={'pv-grid2'}>
                    {'\n                '}
                    <div>
                        <label className={'pv-label'}>{i18n('sim.contentElecPresidential.1')}</label>
                        <input
                            type={'text'}
                            id={'pvLocalTitle'}
                            defaultValue={L.title}
                            placeholder={i18n('sim.popvote.56')}
                        />
                    </div>
                    {'\n                '}
                    <div>
                        <label className={'pv-label'}>{i18n('sim.contentElecPresidential.3')}</label>
                        <input
                            type={'number'}
                            id={'pvLocalYear'}
                            defaultValue={L.year}
                            placeholder={HemiGameUI.label(
                                autoYear() ? i18n('sim.popvote.57', { autoYear: esc(autoYear()) }) : '1995'
                            )}
                        />
                    </div>
                    {'\n            '}
                </div>
                {'\n            '}
                <label className={'pv-label pv-label-block'}>{i18n('sim.popvote.58')}</label>
                {'\n            '}
                <div className={'pv-offices'}>
                    {'\n                '}
                    <label className={'pv-office'}>
                        <input
                            {...HemiGameUI.fields('input', {
                                type: 'checkbox',
                                id: 'pvLocalDoRegion',
                                ...HemiGameUI.props(L.doRegion ? 'checked' : ''),
                            })}
                        />{' '}
                        {i18n('sim.revolution.130')}
                        {'\n                    '}
                        <input
                            type={'text'}
                            id={'pvLocalOfficeRegion'}
                            defaultValue={L.officeRegion}
                            placeholder={i18n('sim.popvote.59')}
                        />
                    </label>
                    {'\n                '}
                    <label className={'pv-office'}>
                        <input
                            {...HemiGameUI.fields('input', {
                                type: 'checkbox',
                                id: 'pvLocalDoDistrict',
                                ...HemiGameUI.props(L.doDistrict ? 'checked' : ''),
                            })}
                        />{' '}
                        {i18n('sim.revolution.131')}
                        {'\n                    '}
                        <input
                            type={'text'}
                            id={'pvLocalOfficeDistrict'}
                            defaultValue={L.officeDistrict}
                            placeholder={i18n('sim.popvote.60')}
                        />
                    </label>
                    {'\n            '}
                </div>
                {'\n            '}
                <div className={'pv-dim pv-small'}>{i18n('sim.popvote.61')}</div>
                {'\n            '}
                <div className={'pv-grid3'}>
                    {'\n                '}
                    <div>
                        <label className={'pv-label'}>{i18n('sim.popvote.62')}</label>
                        <select
                            {...HemiGameUI.fields('select', {
                                id: 'pvLocalChamber',
                                ...HemiGameUI.props(HemiGameUI.bindControl('change', () => PopVote.refresh())),
                            })}
                        >
                            {chamberOptions(L.chamber)}
                        </select>
                    </div>
                    {'\n                '}
                    <div>
                        <label className={'pv-label'}>{i18n('sim.popvote.63')}</label>
                        <input
                            type={'number'}
                            id={'pvLocalTurnout'}
                            min={'1'}
                            max={'100'}
                            defaultValue={HemiGameUI.label(L.turnout)}
                        />
                    </div>
                    {'\n                '}
                    <div>
                        <label className={'pv-label'}>{i18n('sim.contentElecGeneral.16')}</label>
                        <input
                            type={'number'}
                            id={'pvLocalNoise'}
                            min={'0'}
                            max={'50'}
                            defaultValue={HemiGameUI.label(L.noise)}
                        />
                    </div>
                    {'\n            '}
                </div>
                {'\n            '}
                <div className={'pv-note'}>
                    {popStatus(L.chamber, 'region')}
                    <br />
                    {i18n('sim.popvote.64')}
                </div>
                {'\n            '}
                <div id={'pvLocalAlliances'}></div>
                {'\n            '}
                <button
                    {...HemiGameUI.fields('button', {
                        type: 'button',
                        class: 'pv-run',
                        ...HemiGameUI.props(HemiGameUI.bindControl('click', () => PopVote.runLocal())),
                        'data-modern-label': esc(i18n('sim.district.142')),
                    })}
                >
                    {i18n('sim.contentElecPresidential.8')}
                </button>
                {'\n            '}
                <div id={'pvLocalResult'}></div>
                {'\n            '}
                <div id={'pvHolders'}></div>
                {'\n'}
            </>
        );
        renderLocalResult(L.last, ge('pvLocalResult'));
        renderHolders();
        if (window.HemiLocalAlliance) window.HemiLocalAlliance.render(ge('pvLocalAlliances'), L.chamber);
    }

    function renderRef() {
        const box = ge('pvRefForm');
        if (!box) return;
        const R = S.ref;
        R.chamber = chamberOk(R.chamber);
        const list = livingParties().filter(
            (p) => p.ideologyId !== (typeof IND_IDEOLOGY_ID !== 'undefined' ? IND_IDEOLOGY_ID : '__none__')
        );
        HemiGameUI.surface(
            box,
            <>
                {'\n            '}
                <div className={'pv-grid2'}>
                    {'\n                '}
                    <div>
                        <label className={'pv-label'}>{i18n('sim.popvote.65')}</label>
                        <input
                            type={'text'}
                            id={'pvRefQuestion'}
                            defaultValue={R.question}
                            placeholder={i18n('sim.popvote.66')}
                        />
                    </div>
                    {'\n                '}
                    <div>
                        <label className={'pv-label'}>{i18n('sim.contentElecPresidential.3')}</label>
                        <input
                            type={'number'}
                            id={'pvRefYear'}
                            defaultValue={R.year}
                            placeholder={HemiGameUI.label(
                                autoYear() ? i18n('sim.popvote.57', { autoYear: esc(autoYear()) }) : '1987'
                            )}
                        />
                    </div>
                    {'\n            '}
                </div>
                {'\n            '}
                <div className={'pv-grid3'}>
                    {'\n                '}
                    <div>
                        <label className={'pv-label'}>{i18n('sim.popvote.62')}</label>
                        <select
                            {...HemiGameUI.fields('select', {
                                id: 'pvRefChamber',
                                ...HemiGameUI.props(HemiGameUI.bindControl('change', () => PopVote.refresh())),
                            })}
                        >
                            {chamberOptions(R.chamber)}
                        </select>
                    </div>
                    {'\n                '}
                    <div>
                        <label className={'pv-label'}>{i18n('sim.popvote.63')}</label>
                        <input
                            type={'number'}
                            id={'pvRefTurnout'}
                            min={'1'}
                            max={'100'}
                            defaultValue={HemiGameUI.label(R.turnout)}
                        />
                    </div>
                    {'\n                '}
                    <div>
                        <label className={'pv-label'}>
                            <input
                                {...HemiGameUI.fields('input', {
                                    type: 'checkbox',
                                    id: 'pvRefQuorumOn',
                                    ...HemiGameUI.props(R.quorumOn ? 'checked' : ''),
                                })}
                            />{' '}
                            {i18n('sim.popvote.67')}
                        </label>
                        <input
                            type={'number'}
                            id={'pvRefQuorum'}
                            min={'0'}
                            max={'100'}
                            defaultValue={HemiGameUI.label(R.quorum)}
                        />
                    </div>
                    {'\n            '}
                </div>
                {'\n            '}
                <label className={'pv-label pv-label-block'}>
                    {i18n('sim.popvote.68')} <span className={'pv-dim'}>{i18n('sim.popvote.69')}</span>
                </label>
                {'\n            '}
                <div id={'pvRefStances'} className={'pv-stances'}>
                    {list.length ? (
                        list.map((p) => (
                            <>
                                {'\n                '}
                                <div className={'pv-stance'}>
                                    <span
                                        className={'pv-dot'}
                                        style={HemiGameUI.style('background:' + p.color)}
                                    ></span>
                                    <span className={'pv-stance-name'}>{p.name}</span>
                                    {'\n                    '}
                                    <select data-pid={HemiGameUI.label(p.id)}>
                                        {[
                                            ['yes', esc(i18n('sim.contentVote.23'))],
                                            ['neutral', esc(i18n('sim.popvote.70'))],
                                            ['no', esc(i18n('sim.contentVote.24'))],
                                        ].map(([v, t]) => (
                                            <option
                                                {...HemiGameUI.fields('option', {
                                                    value: v,
                                                    ...HemiGameUI.props(
                                                        (R.stances[p.id] || 'neutral') === v ? 'selected' : ''
                                                    ),
                                                })}
                                            >
                                                {HemiGameUI.content(t)}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </>
                        ))
                    ) : (
                        <div className={'pv-dim'}>{i18n('sim.popvote.71')}</div>
                    )}
                </div>
                {'\n            '}
                <div className={'pv-note'}>
                    {districtKeys(R.chamber).length
                        ? popStatus(R.chamber, 'district')
                        : esc(i18n('sim.popvote.72', { NATION_VOTERS: fmt(NATION_VOTERS) }))}
                    <br />
                    {i18n('sim.popvote.73')}
                </div>
                {'\n            '}
                <button
                    {...HemiGameUI.fields('button', {
                        type: 'button',
                        class: 'pv-run',
                        ...HemiGameUI.props(HemiGameUI.bindControl('click', () => PopVote.runRef())),
                        'data-modern-label': esc(i18n('sim.district.142')),
                    })}
                >
                    {i18n('sim.contentElecPresidential.8')}
                </button>
                {'\n            '}
                <div id={'pvRefResult'}></div>
                {'\n'}
            </>
        );
        renderRefResult(R.last, ge('pvRefResult'));
    }

    // ---- 기록: 지방선거 · 국민투표 기록은 선거 › 선거 기록에 총선 · 대선 기록과 함께 나온다 (main.js elecRenderRecords) ----
    function recordsChanged() {
        if (typeof elecRenderRecords === 'function') elecRenderRecords();
    }
    // 선거 기록 카드에 쓸 요약 — { at, title, year, chamber, lines:[{ label, chips:[{ color, name, n }] }], verdict, search }
    function recordInfo(kind, r) {
        const chamber =
            typeof chamberDisplayName === 'function' && chamberList().includes(r.chamber)
                ? chamberDisplayName(r.chamber)
                : '';
        if (kind === 'local') {
            const lines = levelsOf(r).map((lv) => ({
                office: lv.office || '',
                count: lv.results.length,
                chips: levelSummary(lv)
                    .rows.filter((x) => x.won > 0)
                    .map((x) => {
                        const p = partyById(x.pid);
                        return { color: p ? p.color : '#888', name: p ? p.name : '?', n: x.won };
                    }),
            }));
            return {
                at: r.at || 0,
                title: r.title || i18n('sim.mainContentVote.3'),
                year: r.gameDate || r.year || '',
                chamber,
                lines,
                search: [
                    r.title,
                    r.year,
                    chamber,
                    ...lines.map((l) => l.office),
                    ...lines.flatMap((l) => l.chips.map((c) => c.name)),
                ].join(' '),
            };
        }
        const verdict = r.quorumFail
            ? i18n('sim.popvote.74')
            : r.passed
              ? i18n('sim.core.73')
              : i18n('sim.core.74');
        return {
            at: r.at || 0,
            title: r.question || i18n('sim.mainContentVote.4'),
            year: r.gameDate || r.year || '',
            chamber,
            passed: !!r.passed,
            verdict,
            yesPct: pct(r.yes, r.voters),
            turnoutPct: pct(r.voters, r.electorate),
            search: [r.question, r.year, chamber, verdict].join(' '),
        };
    }
    function records() {
        return [
            ...S.local.records.map((r) => ({ kind: 'local', id: r.id, perception: r.perception, ...recordInfo('local', r) })),
            ...S.ref.records.map((r) => ({ kind: 'ref', id: r.id, perception: r.perception, ...recordInfo('ref', r) })),
        ];
    }

    function show(kind, id) {
        const r = S[kind].records.find((x) => x.id === id);
        if (!r) return;
        S[kind].last = r;
        if (kind === 'local') renderLocal();
        else renderRef();
        showOnDisplay(kind, r, true);
    }
    function remove(kind, id) {
        showCustomConfirm(i18n('sim.district.108'), () => {
            S[kind].records = S[kind].records.filter((x) => x.id !== id);
            if (S[kind].last && S[kind].last.id === id) S[kind].last = null;
            if (kind === 'local') renderLocal();
            else renderRef();
            recordsChanged();
        });
    }
    function refresh() {
        if (ge('pvLocalForm')) {
            readLocalInputs();
            renderLocal();
        }
        if (ge('pvRefForm')) {
            readRefInputs();
            renderRef();
        }
    }

    // 사람 탭(js/people.js)이 인물을 앉힐 수 있는 현직 단체장 자리 — 정당이 정해진 곳만, 이름 · 사진은 그 자리 객체에 바로 쓴다
    function peopleSeats() {
        const H = S.local.holders,
            out = [];
        const chs = Array.from(
            new Set(
                Object.keys(H)
                    .map((k) => k.split(':')[1])
                    .filter(Boolean)
            )
        );
        chs.forEach((ch) =>
            holderTree(ch).forEach((g) => {
                if (g.region && filledH(g.head))
                    out.push({
                        key: g.rKey,
                        label: `${g.region.name} ${holderOffice('region', ch, g.region.id, g.head)}`,
                        obj: g.head,
                        partyId: g.head.partyId,
                    });
                g.districts.forEach((d) => {
                    if (filledH(d.h))
                        out.push({
                            key: d.key,
                            label: `${d.name} ${holderOffice('district', ch, d.id, d.h)}`,
                            obj: d.h,
                            partyId: d.h.partyId,
                        });
                });
            })
        );
        return out;
    }

    // ---- 저장 · 불러오기 ----
    function getState() {
        return JSON.parse(JSON.stringify(S));
    }
    function setState(st) {
        const base = {
            // holders: 현직 단체장 { '<단위>:<원>:<권역 id | 지역구 키>': { partyId, name, photo, office, since } }
            local: {
                title: '',
                year: '',
                officeRegion: i18n('sim.popvote.1'),
                officeDistrict: i18n('sim.popvote.2'),
                doRegion: true,
                doDistrict: true,
                chamber: 'house',
                turnout: 55,
                noise: 8,
                records: [],
                last: null,
                holders: {},
                offices: {},
            },
            ref: {
                question: '',
                year: '',
                chamber: 'house',
                turnout: 55,
                quorumOn: true,
                quorum: 50,
                stances: {},
                records: [],
                last: null,
            },
        };
        const src = st && typeof st === 'object' ? st : {};
        ['local', 'ref'].forEach((k) => {
            S[k] = { ...base[k], ...(src[k] && typeof src[k] === 'object' ? src[k] : {}) };
            if (!Array.isArray(S[k].records)) S[k].records = [];
            if (k === 'local' && (!S[k].holders || typeof S[k].holders !== 'object')) S[k].holders = {};
            if (k === 'local' && (!S[k].offices || typeof S[k].offices !== 'object')) S[k].offices = {};
            // 예전(한 단계만 뽑던) 설정 → 두 단계
            if (k === 'local' && src.local && src.local.office && !src.local.officeRegion) {
                if (src.local.unit === 'district') {
                    S.local.officeDistrict = src.local.office;
                    S.local.doRegion = false;
                } else {
                    S.local.officeRegion = src.local.office;
                }
            }
            if (S[k].last && S[k].records.length && !S[k].records.some((r) => r.id === S[k].last.id))
                S[k].last = null;
        });
        if (ge('pvLocalForm')) renderLocal();
        if (ge('pvRefForm')) renderRef();
        recordsChanged();
    }

    // 정당을 지웠을 때 (js/main.js removeParty) — 국민투표 입장은 빼고, 지방선거 당선자는 소속을 비운다 (자리 · 이름은 남김)
    function forgetParty(pid) {
        const same = (x) => x != null && String(x) === String(pid);
        Object.keys(S.ref.stances || {}).forEach((k) => {
            if (same(k)) delete S.ref.stances[k];
        });
        Object.values(S.local.holders || {}).forEach((h) => {
            if (h && same(h.partyId)) h.partyId = null;
        });
    }
    window.PopVote = {
        repeatLocal:runLocal,
        voidResult(id){
            for(const r of [S.local.last,...S.local.records])
                if(r?.perception?.ballotId===id) r.perception.voided=true;
            renderLocal();
        },
        forgetParty,
        runLocal,
        runRef,
        renderLocal,
        renderRef,
        refresh,
        show,
        remove,
        getState,
        setState,
        records,
        peopleSeats,
        applyLocal,
        setHolder,
        setOffice,
        uploadHolderPhoto,
        setHolderQuick,
        uploadHolderPhotoQuick,
        setUnitsView,
        showHolders: () => showHoldersOnDisplay(true),
    };
})();
