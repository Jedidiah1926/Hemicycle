// ===== 1.6.6 — 왕은 죽었다, 국왕 만세! "Le roi est mort, vive le roi!" (왕실 · 왕정복고 · 전제군주정) =====
// 1.6.6 미리보기(예전 teaser66)에서 본 게임으로 옮겨 왔다 — 본 게임 · 모든 미리보기 화면에서 돈다.
// main.html은 js/history.js 다음에 이 파일을 읽는다.
//
//   - 내각 › 왕실: 왕가와 왕위 주장자를 정해 둔다
//       왕가마다 이름 · 색 · 계승 규칙(남계만 · 남자 우선 · 성별 무관), 주장자마다 이름 · 칭호 · 성별 · 사진 · 지지 정당
//       주장자 순서(⋮⋮ 끌기)가 곧 출생 순 — 계승 규칙에 따라 계승 순위가 정해진다
//   - 왕정복고: 공화정에서 군주제를 되살린다
//       의회 결의 — 주장자를 지지하는 정당이 하원 과반이면 주사위 없이 입헌군주제로
//       쿠데타 — 지지 정당이 무력으로 (확률은 지지율 · 의석 · 가까운 장성 · 군의 불만 · 정부 의석) → 입헌군주제 또는 전제군주정
//   - 숨겨진 정부 형태 "전제군주정": 왕이 총리를 임명하고 거부권 · 비상 권한을 모두 쥔다 (대통령제 틀 위에 왕을 앉힘)
//     입헌군주제는 본 게임의 정부 형태(국왕은 상징적 국가원수, 실권은 총리)를 그대로 쓴다
//   - 친위 쿠데타: 입헌군주제의 왕이 의회를 누르고 전제군주정으로 / 실패하면 왕이 물러나고 다음 계승자가 즉위
//   - 입헌 개혁: 전제군주정의 왕이 실권을 내놓고 입헌군주제로 (주사위 없음)
//   - 공화 혁명: 군주제 폐지 — 고른 정부 형태(의원내각제 · 대통령제 · 이원집정부제)로, 새 공화국 헌법
//   - 계승: 왕이 서거 · 퇴위하면 계승 규칙대로 다음 계승자가 즉위 (같은 왕가에 없으면 다른 왕가에서)
//   - 계승 분쟁: 카를로스파처럼 다른 주장자가 정통 왕위를 주장 — 의회 표결(지지 정당 의석) 또는 내전(주사위)으로 결판
//   - 군주제 동안 대통령 선거는 멈추고, 국가원수 직책 이름은 군주 칭호(국왕 · 황제 · 여왕 …)가 된다
/* global getAppState, setAppState, switchSubTab, parties, coalitions, president, pm, elecStore, emergencyPowers, seatKeyFor,
   chamberList, govType, setGovType, vetoHolder, setVetoHolder, setEmergencyHolder, renderEmergencyPowers, applyMartialLawEffects,
   simulate, refreshUI, showCustomAlert, showCustomConfirm, escapeHtmlText, formatNationDate, effRoleLabel, legisGetState,
   legisSetState, startDragReorder, updatePresidentRoleLabels, updatePmRoleLabels, runPresidentialElection */
(function () {
    'use strict';

    const esc = (s) => (typeof escapeHtmlText === 'function' ? escapeHtmlText(String(s ?? '')) : String(s ?? ''));
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const uid = () => 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const partyById = (id) => simState.parties.find((p) => String(p.id) === String(id)) || null;
    const HemiCoup = () => window.HemiCoup || null;
    const isInd = (p) => p && p.ideologyId === 9999;
    const activeParty = (p) => p && p.status !== 'banned' && p.status !== 'dissolved' && !isInd(p);
    const support = (pid) => Math.max(0, Number(simState.elecStore?.house?.[pid]?.prob) || 0);
    const isGovParty = (p) =>
        !!p &&
        (p.isRuling ||
            simState.coalitions.some(
                (c) => c.isRuling && (c.members || []).some((id) => String(id) === String(p.id))
            ));
    function seatShare(filter) {
        const key = seatKeyFor('house');
        const total = simState.parties.reduce((a, p) => a + (p[key] || 0), 0);
        return total ? simState.parties.filter(filter).reduce((a, p) => a + (p[key] || 0), 0) / total : 0;
    }
    const RULES = { salic: i18n('sim.royal.1'), male: i18n('sim.royal.2'), equal: i18n('sim.royal.3') };
    const TITLES = ['국왕', '여왕', '황제', '여제', '대공', '술탄'];
    const PALETTE = ['#7a1f2b', '#1f3a7a', '#5b3a8a', '#2e6b4f', '#8a6a1f', '#444444'];
    const GOV_NAME = {
        parliamentary: i18n('sim.contentSystem.4'),
        presidential: i18n('sim.contentSystem.2'),
        semi: i18n('sim.contentSystem.3'),
        collective: i18n('sim.contentSystem.6'),
        monarchy: i18n('sim.contentSystem.5'),
    };

    // ---- 상태 (세이브의 royal 칸 — 1.6.6 미리보기 세이브는 teaser66 칸) ----
    //   dynasties: [{ id, name, color, rule, claimants: [{ id, name, title, gender:'m'|'f', photo, partyIds:[pid] }] }]
    //   monarchy: null | { kind:'constitutional'|'absolute', claimantId, dynastyId, title, since,
    //                      prevGovType, prevPresident, prevVeto, prevHolders:{key:holder}, banned:[pid] }
    //   dispute: null | { rivalId, since }
    //   log: [{ id, at, date, kind, who, chance, success, effects }]
    let S = fresh();
    function fresh() {
        return { dynasties: [], monarchy: null, dispute: null, log: [] };
    }
    let ui = {
        method: 'parliament',
        claimantId: '',
        kind: 'constitutional',
        repParty: '',
        repGov: 'parliamentary',
        rivalId: '',
        lastId: null,
    };

    const origGet = window.getAppState;
    window.getAppState = function () {
        const st = origGet.apply(this, arguments);
        if (st && typeof st === 'object') st.royal = JSON.parse(JSON.stringify(S));
        return st;
    };
    const origSet = window.setAppState;
    window.setAppState = function (state) {
        const r = origSet.apply(this, arguments);
        const src = state && (state.royal || state.teaser66);
        S = { ...fresh(), ...(src && typeof src === 'object' ? JSON.parse(JSON.stringify(src)) : {}) };
        if (!Array.isArray(S.dynasties)) S.dynasties = [];
        if (!Array.isArray(S.log)) S.log = [];
        S.dynasties.forEach((d) => {
            if (!Array.isArray(d.claimants)) d.claimants = [];
            d.claimants.forEach((c) => {
                if (!Array.isArray(c.partyIds)) c.partyIds = [];
            });
        });
        refresh();
        return r;
    };

    // ---- 주장자 · 계승 ----
    const allClaimants = () => S.dynasties.flatMap((d) => d.claimants.map((c) => ({ c, d })));
    const findClaimant = (id) => allClaimants().find((x) => x.c.id === id) || null;
    const claimantLabel = (x) =>
        x
            ? `${x.c.name || i18n('sim.core.7')}${x.c.title ? ` (${x.c.title})` : ''} · ${x.d.name || i18n('sim.royal.4')}`
            : '';
    // 계승 순위 — 왕가 안 순서(출생 순)를 계승 규칙대로 거른다
    function lineOf(d, excludeId) {
        const list = d.claimants.filter((c) => c.id !== excludeId);
        if (d.rule === 'salic') return list.filter((c) => c.gender !== 'f');
        if (d.rule === 'male')
            return [...list.filter((c) => c.gender !== 'f'), ...list.filter((c) => c.gender === 'f')];
        return list;
    }
    // 주장자를 미는 힘 — 지지 정당의 하원 의석 비율 · 지지율
    const backers = (c) => (c.partyIds || []).map(partyById).filter(activeParty);
    const backingSeats = (c) => seatShare((p) => backers(c).includes(p));
    const backingSupport = (c) => backers(c).reduce((a, p) => a + support(p.id), 0);
    const strength = (c) => backingSeats(c) * 100 + backingSupport(c) * 0.5;
    const monarchX = () => (S.monarchy ? findClaimant(S.monarchy.claimantId) : null);
    const militaryLoyalty = () => {
        const m = HemiCoup() && HemiCoup().military;
        return m && m.length ? m.reduce((a, x) => a + (Number(x.loyalty) || 0), 0) / m.length : null;
    };

    // ---- 정부 형태 바꾸기 ----
    function rerenderGov() {
        [
            'updatePresidentRoleLabels',
            'updatePmRoleLabels',
            'renderPresidentSection',
            'renderPmSection',
            'renderCabinetDisplay',
            'renderEmergencyPowers',
        ].forEach((fn) => {
            try {
                window[fn] && window[fn]();
            } catch (e) {
                /* 화면 준비 전 */
            }
        });
        try {
            simulate();
            refreshUI();
        } catch (e) {
            /* 화면 준비 전 */
        }
    }
    function seatMonarch(x) {
        Object.assign(simState.president, {
            name: x.c.name || '',
            photo: x.c.photo || '',
            partyId: null,
            linkedSeat: null,
        });
        S.monarchy.claimantId = x.c.id;
        S.monarchy.dynastyId = x.d.id;
        if (x.c.gender === 'f' && S.monarchy.title === '국왕') S.monarchy.title = '여왕';
        if (x.c.gender !== 'f' && S.monarchy.title === '여왕') S.monarchy.title = '국왕';
    }
    function setHolders(holder) {
        Object.keys(simState.emergencyPowers).forEach((k) => {
            try {
                setEmergencyHolder(k, holder);
            } catch (e) {
                simState.emergencyPowers[k].holder = holder;
            }
        });
    }
    function declareMartialLaw() {
        if (HemiCoup()) {
            HemiCoup().declareMartialLaw();
            return;
        }
        simState.emergencyPowers.martialLaw.holder = 'president';
        simState.emergencyPowers.martialLaw.suspendParliament = true;
        simState.emergencyPowers.martialLaw.active = true;
        try {
            renderEmergencyPowers();
            applyMartialLawEffects();
        } catch (e) {
            /* 화면 준비 전 */
        }
    }
    function liftMartialLaw() {
        simState.emergencyPowers.martialLaw.active = false;
        simState.emergencyPowers.martialLaw.suspendParliament = false;
        try {
            renderEmergencyPowers();
            applyMartialLawEffects();
        } catch (e) {
            /* 화면 준비 전 */
        }
    }
    // 전제군주정: 대통령제 틀 위에 왕을 앉힌다 — 왕이 총리 임명 · 거부권 · 비상 권한
    function makeAbsolute() {
        S.monarchy.kind = 'absolute';
        setGovType('presidential');
        try {
            setVetoHolder('president');
        } catch (e) {
            /* 없음 */
        }
        setHolders('president');
    }
    function makeConstitutional() {
        S.monarchy.kind = 'constitutional';
        setGovType('monarchy');
        try {
            setVetoHolder('none');
        } catch (e) {
            /* 없음 */
        }
    }
    function startMonarchy(x, kind) {
        const coupApi = HemiCoup();
        const fx = [];
        if (coupApi && coupApi.junta) {
            coupApi.endJunta('revolution');
            fx.push(i18n('sim.royal.5'));
        }
        S.monarchy = {
            kind,
            title: x.c.gender === 'f' ? i18n('sim.royal.6') : i18n('sim.core.3'),
            since: formatNationDate(),
            prevGovType: simState.govType,
            prevPresident: {
                name: simState.president.name || '',
                photo: simState.president.photo || '',
                partyId: simState.president.partyId ?? null,
            },
            prevVeto: typeof simState.vetoHolder !== 'undefined' ? simState.vetoHolder : 'none',
            prevHolders: Object.fromEntries(
                Object.keys(simState.emergencyPowers).map((k) => [k, simState.emergencyPowers[k].holder])
            ),
            banned: [],
            prevNation: nationName(),
        };
        const kn = kingdomName(nationName());
        if (kn && kn !== nationName()) {
            setNationName(kn);
            fx.push(i18n('sim.royal.7', { prevNation: S.monarchy.prevNation, kn }));
        }
        seatMonarch(x);
        if (kind === 'absolute') makeAbsolute();
        else makeConstitutional();
        S.dispute = null;
        return fx;
    }
    function endMonarchy(gov) {
        const prev = S.monarchy;
        S.monarchy = null;
        S.dispute = null;
        // 국호 — 왕정 전의 공화국 이름이 있으면 되돌리고, 없으면 "○○ 공화국"
        const rep =
            prev && prev.prevNation && !/(왕국|제국|대공국|공국)$/.test(prev.prevNation)
                ? prev.prevNation
                : nationRoot(nationName())
                  ? i18n('sim.royal.8', { nationName: nationRoot(nationName()) })
                  : '';
        if (rep && rep !== nationName()) setNationName(rep);
        setGovType(
            gov ||
                (prev && prev.prevGovType && prev.prevGovType !== 'monarchy' ? prev.prevGovType : 'parliamentary')
        );
        Object.assign(simState.president, { name: '', photo: '', partyId: null, linkedSeat: null });
        if (prev) {
            try {
                setVetoHolder(prev.prevVeto && prev.prevVeto !== 'president' ? prev.prevVeto : 'none');
            } catch (e) {
                /* 없음 */
            }
            (prev.banned || []).forEach((id) => {
                const p = partyById(id);
                if (p && p.status === 'banned') p.status = 'active';
            });
        }
        liftMartialLaw();
    }
    function setConstitution(c) {
        if (typeof legisGetState !== 'function') return;
        const cur = legisGetState();
        const prev = cur.constitution;
        const revisions = prev
            ? [
                  ...(prev.revisions || []),
                  { date: formatNationDate(), note: i18n('sim.royal.9', { title: prev.title, title2: c.title }) },
              ]
            : [];
        legisSetState({ ...cur, constitution: { ...c, revisions } });
    }
    const nationName = () => document.getElementById('nationNameInput')?.value?.trim() || '';
    function setNationName(nm) {
        const inp = document.getElementById('nationNameInput');
        if (!inp || !nm) return;
        inp.value = nm;
        try {
            updateNationIdBar();
        } catch (e) {
            /* 화면 준비 전 */
        }
    }
    // 나라 이름에서 공화국 꼬리를 떼어 낸 뿌리 (독일연방공화국 → 독일) — 왕정복고 · 공화 혁명 때 국호를 바꾸는 데 씀
    const nationRoot = (nm) =>
        (nm || '')
            .replace(/\s*(연방|인민|민주|사회주의|자유|민주주의)*\s*공화국$/, '')
            .replace(/\s*(왕국|제국|대공국|공국)$/, '')
            .trim() ||
        nm ||
        '';
    const kingdomName = (nm) =>
        nm && /(왕국|제국|대공국|공국)$/.test(nm)
            ? nm
            : nationRoot(nm)
              ? i18n('sim.royal.10', { nm: nationRoot(nm) })
              : '';
    function monarchyConstitution(x, kind) {
        const nm = nationName(),
            house = x.d.name || i18n('sim.royal.4');
        return kind === 'absolute'
            ? {
                  title: i18n('sim.royal.11', { nm: nm ? nm + ' ' : '' }),
                  preamble: i18n('sim.royal.12', { house }),
                  articles: [
                      {
                          title: i18n('sim.royal.13'),
                          text: i18n('sim.royal.14', { nm: nm || i18n('sim.mainContentHelp.5'), house }),
                      },
                      { title: i18n('sim.royal.15'), text: i18n('sim.royal.16') },
                      { title: i18n('sim.mainContentHelp.2'), text: i18n('sim.royal.17') },
                      { title: i18n('sim.royal.18'), text: i18n('sim.royal.19') },
                      {
                          title: i18n('sim.royal.20'),
                          text: i18n('sim.royal.22', { rule: RULES[x.d.rule] || i18n('sim.royal.21'), house }),
                      },
                  ],
              }
            : {
                  title: i18n('sim.royal.23', { nm: nm ? nm + ' ' : '' }),
                  preamble: i18n('sim.royal.25', { nm: nm || i18n('sim.royal.24'), house }),
                  articles: [
                      {
                          title: i18n('sim.royal.26'),
                          text: i18n('sim.royal.27', { nm: nm || i18n('sim.mainContentHelp.5') }),
                      },
                      { title: i18n('sim.royal.28'), text: i18n('sim.royal.29') },
                      { title: i18n('sim.contentSystem.9'), text: i18n('sim.royal.30') },
                      {
                          title: i18n('sim.royal.20'),
                          text: i18n('sim.royal.22', { rule: RULES[x.d.rule] || i18n('sim.royal.21'), house }),
                      },
                  ],
              };
    }
    function republicConstitution(gov) {
        const nm = nationName();
        return {
            title: i18n('sim.royal.23', { nm: nm ? nm + ' ' : '' }),
            preamble: i18n('sim.royal.31'),
            articles: [
                {
                    title: i18n('sim.royal.26'),
                    text: i18n('sim.royal.32', { nm: nm || i18n('sim.mainContentHelp.5') }),
                },
                { title: i18n('sim.royal.28'), text: i18n('sim.royal.29') },
                { title: i18n('sim.royal.33'), text: i18n('sim.royal.34') },
                {
                    title: i18n('sim.contentSystem.1'),
                    text: i18n('sim.royal.36', { gov: GOV_NAME[gov] || i18n('sim.royal.35') }),
                },
                { title: i18n('sim.mainContentHelp.4'), text: i18n('sim.royal.37') },
            ],
        };
    }
    function cutSupport(pid, factor) {
        if (HemiCoup()) {
            HemiCoup().cutSupport(pid, factor);
            return;
        }
        chamberList().forEach((ch) => {
            const st = simState.elecStore?.[ch]?.[pid];
            if (st) st.prob = Math.round((Number(st.prob) || 0) * factor * 10) / 10;
        });
    }

    // ---- 확률 ----
    function restorationChance(x) {
        const f = [],
            add = (label, v) => f.push({ label, v: Math.round(v) });
        add(i18n('sim.royal.38'), 10);
        if (!x) return { factors: f, chance: 5 };
        const bs = backers(x.c);
        add(i18n('sim.royal.39', { backingSupport: Math.round(backingSupport(x.c)) }), backingSupport(x.c) * 0.4);
        add(i18n('sim.royal.40', { backingSeats: Math.round(backingSeats(x.c) * 100) }), backingSeats(x.c) * 25);
        const coupApi = HemiCoup();
        if (coupApi && coupApi.military && coupApi.military.length) {
            const aligned = coupApi.military.filter((m) => bs.some((p) => String(p.id) === String(m.partyId)));
            if (aligned.length)
                add(i18n('sim.royal.41', { aligned: aligned.length }), Math.min(25, 8 * aligned.length));
            add(i18n('sim.royal.42'), 20 * coupApi.militaryDisloyalty());
        }
        if (coupApi && coupApi.junta) add(i18n('sim.royal.43'), 10);
        add(i18n('sim.royal.44'), -20 * seatShare((p) => isGovParty(p) && !bs.includes(p)));
        return { factors: f, chance: clamp(Math.round(f.reduce((a, y) => a + y.v, 0)), 5, 90) };
    }
    function selfCoupChance() {
        const f = [],
            add = (label, v) => f.push({ label, v: Math.round(v) });
        const x = monarchX();
        add(i18n('sim.royal.38'), 15);
        if (x)
            add(
                i18n('sim.royal.45', { backingSeats: Math.round(backingSeats(x.c) * 100) }),
                backingSeats(x.c) * 35
            );
        const loyal = militaryLoyalty();
        if (loyal != null) add(i18n('sim.royal.46', { loyal: Math.round(loyal) }), (loyal - 50) * 0.5);
        add(i18n('sim.royal.47'), -15 * seatShare((p) => isGovParty(p) && !(x && backers(x.c).includes(p))));
        return { factors: f, chance: clamp(Math.round(f.reduce((a, y) => a + y.v, 0)), 5, 90) };
    }
    function republicChance(pid) {
        const f = [],
            add = (label, v) => f.push({ label, v: Math.round(v) });
        const x = monarchX();
        add(i18n('sim.royal.38'), 10);
        if (S.monarchy && S.monarchy.kind === 'absolute') add(i18n('sim.royal.48'), 20);
        if (simState.emergencyPowers?.martialLaw?.active) add(i18n('sim.core.46'), 10);
        const p = partyById(pid);
        if (p) add(i18n('sim.royal.49', { name: p.name, support: support(p.id) }), support(p.id) * 0.4);
        if (x)
            add(
                i18n('sim.royal.50', { backingSupport: Math.round(backingSupport(x.c)) }),
                -backingSupport(x.c) * 0.3
            );
        if (S.dispute) add(i18n('sim.royal.51'), 10);
        const loyal = militaryLoyalty();
        if (loyal != null) add(i18n('sim.royal.46', { loyal: Math.round(loyal) }), -(loyal - 50) * 0.4);
        return { factors: f, chance: clamp(Math.round(f.reduce((a, y) => a + y.v, 0)), 5, 90) };
    }

    // ---- 행동 ----
    function logIt(kind, who, chance, success, effects) {
        const e = { id: uid(), at: Date.now(), date: formatNationDate(), kind, who, chance, success, effects };
        S.log.unshift(e);
        ui.lastId = e.id;
    }
    function done() {
        rerenderGov();
        if (HemiCoup()) HemiCoup().refresh();
        refresh();
    }
    function restore() {
        const x = findClaimant(ui.claimantId);
        if (!x) {
            showCustomAlert(i18n('sim.royal.52'));
            return;
        }
        if (window.HemiRevolution && window.HemiRevolution.partyState) {
            showCustomAlert(i18n('sim.royal.53'));
            return;
        }
        if (ui.method === 'parliament') {
            const share = backingSeats(x.c);
            if (share <= 0.5) {
                showCustomAlert(
                    i18n('sim.royal.55', {
                        name: x.c.name || i18n('sim.royal.54'),
                        share: Math.round(share * 100),
                    })
                );
                return;
            }
            showCustomConfirm(
                i18n('sim.royal.56', { claimantLabel: claimantLabel(x), share: Math.round(share * 100) }),
                () => {
                    const fx = startMonarchy(x, 'constitutional');
                    setConstitution(monarchyConstitution(x, 'constitutional'));
                    fx.push(
                        i18n('sim.royal.57', { title: S.monarchy.title, name: x.c.name }),
                        i18n('sim.royal.58'),
                        i18n('sim.royal.59')
                    );
                    logIt('restore', claimantLabel(x), null, true, fx);
                    done();
                }
            );
            return;
        }
        const { chance } = restorationChance(x);
        const kindName = ui.kind === 'absolute' ? i18n('sim.royal.60') : i18n('sim.contentSystem.5');
        showCustomConfirm(i18n('sim.royal.61', { claimantLabel: claimantLabel(x), kindName, chance }), () => {
            const success = gameSession.random() * 100 < chance;
            let fx = [];
            if (success) {
                fx = startMonarchy(x, ui.kind);
                setConstitution(monarchyConstitution(x, ui.kind));
                if (ui.kind === 'absolute') {
                    declareMartialLaw();
                    fx.push(
                        i18n('sim.royal.62', { title: S.monarchy.title, name: x.c.name }),
                        i18n('sim.royal.63'),
                        i18n('sim.royal.64')
                    );
                } else
                    fx.push(
                        i18n('sim.royal.57', { title: S.monarchy.title, name: x.c.name }),
                        i18n('sim.royal.59')
                    );
            } else {
                backers(x.c).forEach((p) => {
                    p.status = 'banned';
                    cutSupport(p.id, 0.5);
                });
                fx.push(i18n('sim.royal.65'), i18n('sim.royal.66', { name: x.c.name || i18n('sim.royal.54') }));
            }
            logIt('restoreCoup', claimantLabel(x), chance, success, fx);
            done();
        });
    }
    // 디버그 모드: 왕정복고 · 친위 쿠데타 없이 바로 전제군주정 (설정 › 기타 설정 › 숨겨진 정부 형태 보이기, js/devmode.js)
    function debugAbsolute() {
        if (S.monarchy && S.monarchy.kind === 'absolute') {
            showCustomAlert(i18n('sim.royal.67'));
            return;
        }
        if (window.HemiRevolution && window.HemiRevolution.partyState) {
            showCustomAlert(i18n('sim.royal.53'));
            return;
        }
        const x = S.monarchy ? monarchX() : findClaimant(ui.claimantId) || allClaimants()[0] || null;
        if (!x) {
            showCustomAlert(i18n('sim.royal.68'));
            return;
        }
        showCustomConfirm(
            i18n('sim.royal.69', {
                claimantLabel: S.monarchy ? `${S.monarchy.title} ${x.c.name}` : claimantLabel(x),
            }),
            () => {
                const fx = [i18n('sim.royal.70')];
                const kind = S.monarchy ? 'selfCoup' : 'restoreCoup';
                if (S.monarchy) makeAbsolute();
                else fx.push(...startMonarchy(x, 'absolute'));
                declareMartialLaw();
                setConstitution(monarchyConstitution(x, 'absolute'));
                fx.push(
                    i18n('sim.royal.71', { title: S.monarchy.title, name: x.c.name }),
                    i18n('sim.royal.63'),
                    i18n('sim.royal.64')
                );
                logIt(kind, claimantLabel(x), null, true, fx);
                done();
            }
        );
    }
    if (window.HemiDev && HemiDev.hiddenGov)
        HemiDev.hiddenGov.register({
            id: 'absolute',
            label: i18n('sim.royal.60'),
            version: '1.6.6',
            isActive: () => !!S.monarchy && S.monarchy.kind === 'absolute',
            enter: debugAbsolute,
        });

    function selfCoup() {
        const x = monarchX();
        if (!S.monarchy || S.monarchy.kind !== 'constitutional' || !x) return;
        const { chance } = selfCoupChance();
        showCustomConfirm(i18n('sim.royal.72', { title: S.monarchy.title, name: x.c.name, chance }), () => {
            const success = gameSession.random() * 100 < chance;
            const fx = [];
            if (success) {
                makeAbsolute();
                declareMartialLaw();
                setConstitution(monarchyConstitution(x, 'absolute'));
                // 왕을 지지하지 않는 정당은 활동 금지 (공화 혁명 · 입헌 개혁 때 복권)
                const keep = new Set(backers(x.c).map((p) => String(p.id)));
                simState.parties.forEach((p) => {
                    if (!keep.has(String(p.id)) && activeParty(p)) {
                        p.status = 'banned';
                        S.monarchy.banned.push(p.id);
                    }
                });
                fx.push(
                    i18n('sim.royal.73'),
                    i18n('sim.royal.64'),
                    i18n('sim.royal.74', { banned: S.monarchy.banned.length })
                );
            } else {
                const next = succession(true);
                fx.push(
                    i18n('sim.royal.77', {
                        name: S.monarchy && x ? i18n('sim.royal.75', { name: x.c.name }) : i18n('sim.royal.76'),
                    }),
                    ...(next ? [`${next}`] : [i18n('sim.royal.78')])
                );
            }
            logIt('selfCoup', x.c.name, chance, success, fx);
            done();
        });
    }
    function reform() {
        if (!S.monarchy || S.monarchy.kind !== 'absolute') return;
        showCustomConfirm(i18n('sim.royal.79'), () => {
            const x = monarchX();
            makeConstitutional();
            liftMartialLaw();
            (S.monarchy.banned || []).forEach((id) => {
                const p = partyById(id);
                if (p && p.status === 'banned') p.status = 'active';
            });
            S.monarchy.banned = [];
            if (x) setConstitution(monarchyConstitution(x, 'constitutional'));
            logIt('reform', x ? x.c.name : '', null, true, [i18n('sim.royal.80'), i18n('sim.royal.81')]);
            done();
        });
    }
    function revolt() {
        if (!S.monarchy) return;
        const p = partyById(ui.repParty);
        const { chance } = republicChance(ui.repParty);
        showCustomConfirm(
            i18n('sim.royal.83', {
                name: p ? ' ' + i18n('sim.royal.82', { name: p.name }) : '',
                repGov: GOV_NAME[ui.repGov],
                chance,
            }),
            () => {
                const success = gameSession.random() * 100 < chance;
                const x = monarchX();
                const fx = [];
                if (success) {
                    const before = nationName();
                    endMonarchy(ui.repGov);
                    if (nationName() !== before)
                        fx.push(i18n('sim.royal.84', { before, nationName: nationName() }));
                    setConstitution(republicConstitution(ui.repGov));
                    fx.push(
                        i18n('sim.royal.85', { repGov: GOV_NAME[ui.repGov] }),
                        `${x ? i18n('sim.royal.86', { name: x.c.name }) : ''}`,
                        i18n('sim.royal.87'),
                        i18n('sim.royal.88', { president: effRoleLabel('president') })
                    );
                    if (p) cutSupport(p.id, 1.2);
                } else {
                    if (p) {
                        p.status = 'banned';
                        cutSupport(p.id, 0.5);
                        S.monarchy.banned.push(p.id);
                        fx.push(i18n('sim.royal.89', { name: p.name }));
                    }
                    declareMartialLaw();
                    fx.push(i18n('sim.royal.90'));
                }
                logIt('republic', p ? p.name : i18n('sim.royal.91'), chance, success, fx.filter(Boolean));
                done();
            }
        );
    }
    // 계승 — 왕이 서거 · 퇴위하면 다음 계승자 (같은 왕가 → 없으면 지지가 가장 센 다른 왕가 주장자). 돌려주는 값: 설명 문구
    function succession(silent) {
        const x = monarchX();
        if (!S.monarchy) return null;
        let next = x ? lineOf(x.d, x.c.id)[0] : null;
        let nd = x ? x.d : null;
        if (!next) {
            const others = allClaimants()
                .filter((y) => !x || y.c.id !== x.c.id)
                .sort((a, b) => strength(b.c) - strength(a.c));
            if (others[0]) {
                next = others[0].c;
                nd = others[0].d;
            }
        }
        if (x && x.d) x.d.claimants = x.d.claimants.filter((c) => c.id !== x.c.id); // 물러난 왕은 주장자 목록에서 빠짐
        if (!next) {
            Object.assign(simState.president, { name: '', photo: '', partyId: null, linkedSeat: null });
            S.monarchy.claimantId = null;
            return null;
        }
        seatMonarch({ c: next, d: nd });
        if (S.dispute && S.dispute.rivalId === next.id) S.dispute = null;
        rerenderGov();
        return i18n('sim.royal.93', {
            title: S.monarchy.title,
            name: next.name,
            name2: nd.name,
            nd: nd !== (x && x.d) ? ' ' + i18n('sim.royal.92') : '',
        });
    }
    function demise() {
        const x = monarchX();
        if (!S.monarchy || !x) return;
        showCustomConfirm(
            i18n('sim.royal.94', { title: S.monarchy.title, name: x.c.name, rule: RULES[x.d.rule] || '' }),
            () => {
                const msg = succession();
                logIt('succession', x.c.name, null, true, [
                    i18n('sim.royal.95', { name: x.c.name }),
                    msg || i18n('sim.royal.78'),
                ]);
                done();
            }
        );
    }
    function claimDispute() {
        const r = findClaimant(ui.rivalId),
            x = monarchX();
        if (!r || !x || r.c.id === x.c.id) {
            showCustomAlert(i18n('sim.royal.96'));
            return;
        }
        S.dispute = { rivalId: r.c.id, since: formatNationDate() };
        logIt('dispute', claimantLabel(r), null, true, [
            i18n('sim.royal.97', { name: r.c.name }),
            i18n('sim.royal.98', {
                name:
                    backers(r.c)
                        .map((p) => p.name)
                        .join(', ') || i18n('sim.contentVote.16'),
            }),
        ]);
        done();
    }
    function resolveDispute(how) {
        const r = S.dispute && findClaimant(S.dispute.rivalId),
            x = monarchX();
        if (!r || !x) {
            S.dispute = null;
            refresh();
            return;
        }
        const sx = strength(x.c),
            sr = strength(r.c);
        let rivalWins,
            chance = null;
        if (how === 'parliament') rivalWins = backingSeats(r.c) > backingSeats(x.c);
        else {
            let w = sr / Math.max(1, sx + sr);
            const coupApi = HemiCoup();
            if (coupApi && coupApi.military && coupApi.military.length) {
                const al = (side) =>
                    coupApi.military.filter((m) => backers(side).some((p) => String(p.id) === String(m.partyId)))
                        .length;
                w = clamp(w + (al(r.c) - al(x.c)) * 0.08, 0.05, 0.95);
            }
            chance = Math.round(w * 100);
            rivalWins = gameSession.random() < w;
        }
        const fx = [];
        if (rivalWins) {
            seatMonarch(r);
            backers(x.c).forEach((p) => cutSupport(p.id, 0.8));
            fx.push(
                i18n('sim.royal.99', { name: r.c.name, title: S.monarchy.title, name2: r.d.name }),
                i18n('sim.royal.100', { name: x.c.name })
            );
        } else {
            backers(r.c).forEach((p) => cutSupport(p.id, 0.8));
            fx.push(i18n('sim.royal.101', { name: x.c.name }), i18n('sim.royal.100', { name: r.c.name }));
        }
        S.dispute = null;
        logIt(how === 'parliament' ? 'disputeVote' : 'disputeWar', `${x.c.name} vs ${r.c.name}`, chance, true, fx);
        done();
    }

    // ---- 직책 이름 · 대통령 선거 ----
    const origRole = window.effRoleLabel;
    window.effRoleLabel = function (key) {
        if (S.monarchy && key === 'president') return S.monarchy.title || i18n('sim.core.3');
        return origRole.apply(this, arguments);
    };
    if (typeof window.runPresidentialElection === 'function') {
        const origPres = window.runPresidentialElection;
        window.runPresidentialElection = function () {
            if (S.monarchy) {
                showCustomAlert(i18n('sim.royal.102', { title: S.monarchy.title }));
                return;
            }
            return origPres.apply(this, arguments);
        };
    }

    // ---- 탭: 내각 › 왕실 ----
    function el(html) {
        return HemiGameUI.firstNode(html);
    }
    (function addTab() {
        const cab = document.getElementById('mainContentCabinet');
        const bar = cab && cab.querySelector(':scope > .sub-tab-container');
        if (!bar) return;
        const before = document.getElementById('subTabCouncil');
        bar.insertBefore(
            el(
                <button
                    {...HemiGameUI.fields('button', {
                        class: 'sub-tab-btn',
                        onclick: "switchSubTab('cabinet','royal')",
                        id: 'subTabRoyal',
                    })}
                >
                    {i18n('sim.royal.103')}
                </button>
            ),
            before
        );
        cab.appendChild(el(<div id={'contentRoyal'} className={'sub-tab-content'}></div>));
    })();
    const origSwitch = window.switchSubTab;
    window.switchSubTab = function (main, sub) {
        const r = origSwitch.apply(this, arguments);
        if (main === 'cabinet' && sub === 'royal') refresh();
        return r;
    };
    const origCab = window.renderCabinetDisplay;
    window.renderCabinetDisplay = function () {
        const r = origCab.apply(this, arguments);
        const grid = document.getElementById('cabinetDisplayGrid');
        if (grid) {
            let b = document.getElementById('royalBanner');
            const x = monarchX();
            if (S.monarchy) {
                if (!b) {
                    b = el(<div id={'royalBanner'} className={'royal-banner'}></div>);
                    grid.parentElement.insertBefore(b, grid);
                }
                HemiGameUI.surface(
                    b,
                    <>
                        {'👑 '}
                        {HemiGameUI.content(
                            S.monarchy.kind === 'absolute' ? i18n('sim.royal.60') : i18n('sim.contentSystem.5')
                        )}
                        {' — '}
                        {S.monarchy.title} <b>{x ? x.c.name : i18n('sim.export.18')}</b>
                        {HemiGameUI.content(x ? ` · ${esc(x.d.name)}` : '')}
                        {HemiGameUI.content(
                            S.monarchy.since ? ' ' + i18n('sim.royal.104', { since: esc(S.monarchy.since) }) : ''
                        )}
                        {HemiGameUI.content(S.dispute ? ' ' + i18n('sim.royal.105') : '')}
                    </>
                );
                b.style.setProperty('--royal-c', (x && x.d.color) || '#7a1f2b');
            } else if (b) b.remove();
        }
        return r;
    };

    // ---- 화면 ----
    function chanceBox({ factors, chance }) {
        return (
            <div className={'royal-chance'}>
                <div className={'royal-chance-head'}>
                    <span>{i18n('sim.royal.106')}</span>
                    <b>{HemiGameUI.content(chance)}%</b>
                </div>
                {'\n            '}
                <div className={'royal-bar'}>
                    <span style={HemiGameUI.style('width:' + chance + '%')}></span>
                </div>
                {'\n            '}
                {factors.map((f) => (
                    <div className={'royal-factor'}>
                        <span>{f.label}</span>
                        <span className={HemiGameUI.label(f.v >= 0 ? 'royal-plus' : 'royal-minus')}>
                            {HemiGameUI.content(f.v >= 0 ? '+' : '')}
                            {HemiGameUI.content(f.v)}%p
                        </span>
                    </div>
                ))}
            </div>
        );
    }
    const KIND_NAME = {
        restore: i18n('sim.royal.107'),
        restoreCoup: i18n('sim.royal.108'),
        selfCoup: i18n('sim.royal.109'),
        reform: i18n('sim.royal.110'),
        republic: i18n('sim.royal.111'),
        succession: i18n('sim.royal.112'),
        dispute: i18n('sim.royal.113'),
        disputeVote: i18n('sim.royal.114'),
        disputeWar: i18n('sim.royal.115'),
    };
    function dynastiesHtml() {
        const mx = monarchX();
        return S.dynasties.map((d) => {
            const line = lineOf(d, mx && mx.c.id);
            const rank = (id) => {
                const i = line.findIndex((c) => c.id === id);
                return i < 0 ? null : i + 1;
            };
            return (
                <div className={'royal-dyn'} style={HemiGameUI.style('--royal-c:' + esc(d.color))} data-dyn={d.id}>
                    {'\n                '}
                    <div className={'royal-row'}>
                        {'\n                    '}
                        <input
                            type={'color'}
                            defaultValue={d.color}
                            data-df={'color'}
                            title={i18n('sim.royal.116')}
                        />
                        {'\n                    '}
                        <input
                            type={'text'}
                            defaultValue={d.name}
                            data-df={'name'}
                            placeholder={i18n('sim.royal.117')}
                            className={'royal-grow'}
                        />
                        {'\n                    '}
                        <button
                            data-ic={''}
                            type={'button'}
                            className={'royal-x'}
                            data-dact={'del'}
                            title={i18n('sim.royal.118')}
                        >
                            ✕
                        </button>
                        {'\n                '}
                    </div>
                    {'\n                '}
                    <div className={'royal-row'}>
                        <span className={'royal-dim'}>{i18n('sim.royal.119')}</span>
                        <select data-df={'rule'} className={'royal-grow'}>
                            {Object.entries(RULES).map(([k, t]) => (
                                <option
                                    {...HemiGameUI.fields('option', {
                                        value: k,
                                        ...HemiGameUI.props(d.rule === k ? 'selected' : ''),
                                    })}
                                >
                                    {HemiGameUI.content(t)}
                                </option>
                            ))}
                        </select>
                    </div>
                    {'\n                '}
                    <div id={HemiGameUI.label('royalCl_' + esc(d.id))} className={'royal-claimants'}>
                        {'\n                '}
                        {d.claimants.map((c) => {
                            const isKing = mx && mx.c.id === c.id,
                                r = rank(c.id);
                            return (
                                <div
                                    className={HemiGameUI.label('royal-cl ' + (isKing ? 'king' : ''))}
                                    data-cl={c.id}
                                >
                                    {'\n                        '}
                                    <span className={'drag-handle royal-handle'} title={i18n('sim.royal.120')}>
                                        ⋮⋮
                                    </span>
                                    {'\n                        '}
                                    <label
                                        className={'leader-photo-box royal-photo'}
                                        title={i18n('sim.royal.121')}
                                    >
                                        {c.photo ? (
                                            <img src={HemiGameUI.label(c.photo)} alt={''} />
                                        ) : (
                                            <div className={'photo-ph'}>👤</div>
                                        )}
                                        <input type={'file'} accept={'image/*'} data-cf={'photo'} />
                                    </label>
                                    {'\n                        '}
                                    <div className={'royal-cl-main'}>
                                        {'\n                            '}
                                        <div className={'royal-row'}>
                                            {'\n                                '}
                                            <span className={'royal-rank'}>
                                                {HemiGameUI.content(
                                                    isKing ? '👑' : r ? esc(i18n('sim.royal.122', { r })) : '—'
                                                )}
                                            </span>
                                            {'\n                                '}
                                            <input
                                                type={'text'}
                                                defaultValue={c.name}
                                                data-cf={'name'}
                                                placeholder={i18n('sim.contentDate.11')}
                                                className={'royal-grow'}
                                            />
                                            {'\n                                '}
                                            <select data-cf={'gender'} title={i18n('sim.royal.123')}>
                                                <option
                                                    {...HemiGameUI.fields('option', {
                                                        value: 'm',
                                                        ...HemiGameUI.props(c.gender !== 'f' ? 'selected' : ''),
                                                    })}
                                                >
                                                    {i18n('sim.royal.124')}
                                                </option>
                                                <option
                                                    {...HemiGameUI.fields('option', {
                                                        value: 'f',
                                                        ...HemiGameUI.props(c.gender === 'f' ? 'selected' : ''),
                                                    })}
                                                >
                                                    {i18n('sim.royal.126')}
                                                </option>
                                            </select>
                                            {'\n                                '}
                                            <button
                                                data-ic={''}
                                                type={'button'}
                                                className={'royal-x'}
                                                data-cact={'del'}
                                                title={i18n('sim.royal.125')}
                                            >
                                                ✕
                                            </button>
                                            {'\n                            '}
                                        </div>
                                        {'\n                            '}
                                        <input
                                            type={'text'}
                                            defaultValue={c.title}
                                            data-cf={'title'}
                                            placeholder={i18n('sim.royal.127')}
                                        />
                                        {'\n                            '}
                                        <div className={'royal-chips'}>
                                            {(c.partyIds || []).map((pid) => {
                                                const p = partyById(pid);
                                                return p ? (
                                                    <span
                                                        className={'royal-chip'}
                                                        style={HemiGameUI.style('--pc:' + esc(p.color))}
                                                    >
                                                        {p.abbr || p.name}
                                                        <button
                                                            data-ic={''}
                                                            type={'button'}
                                                            data-unback={pid}
                                                            title={i18n('sim.royal.128')}
                                                        >
                                                            ✕
                                                        </button>
                                                    </span>
                                                ) : (
                                                    ''
                                                );
                                            })}
                                            {'\n                                '}
                                            <select data-cf={'back'} className={'royal-back'}>
                                                <option value={''}>{i18n('sim.royal.129')}</option>
                                                {livingParties()
                                                    .filter(
                                                        (p) =>
                                                            !isInd(p) &&
                                                            !(c.partyIds || []).map(String).includes(String(p.id))
                                                    )
                                                    .map((p) => (
                                                        <option value={p.id}>{p.name}</option>
                                                    ))}
                                            </select>
                                            {'\n                            '}
                                        </div>
                                        {'\n                        '}
                                    </div>
                                    {'\n                    '}
                                </div>
                            );
                        })}
                        {'\n                '}
                    </div>
                    {'\n                '}
                    <button type={'button'} className={'royal-add'} data-dact={'addcl'}>
                        {i18n('sim.royal.130')}
                    </button>
                    {'\n            '}
                </div>
            );
        });
    }
    function render() {
        const box = document.getElementById('contentRoyal');
        if (!box) return;
        const mx = monarchX();
        const claimOpts = (sel) =>
            allClaimants().map(({ c, d }) => (
                <option
                    {...HemiGameUI.fields('option', {
                        value: esc(c.id),
                        ...HemiGameUI.props(c.id === sel ? 'selected' : ''),
                    })}
                >
                    {c.name || esc(i18n('sim.core.7'))}
                    {' · '}
                    {d.name} {i18n('sim.royal.131')} {HemiGameUI.content(Math.round(backingSeats(c) * 100))}%
                </option>
            ));
        if (!allClaimants().some((x) => x.c.id === ui.claimantId))
            ui.claimantId =
                (allClaimants().sort((a, b) => strength(b.c) - strength(a.c))[0] || { c: {} }).c.id || '';
        let action = '';
        if (!S.monarchy) {
            const x = findClaimant(ui.claimantId);
            action = (
                <div className={'royal-card'}>
                    {'\n                '}
                    <div className={'royal-head'}>{i18n('sim.royal.132')}</div>
                    {'\n                '}
                    <div className={'royal-dim'}>{i18n('sim.royal.133')}</div>
                    {'\n                '}
                    {allClaimants().length ? (
                        <select data-ui={'claimantId'}>{claimOpts(ui.claimantId)}</select>
                    ) : (
                        <div className={'royal-dim'}>{i18n('sim.royal.134')}</div>
                    )}
                    {'\n                '}
                    <div className={'system-radio-group'}>
                        <button
                            type={'button'}
                            className={HemiGameUI.label(
                                'system-radio-btn ' + (ui.method === 'parliament' ? 'active' : '')
                            )}
                            data-method={'parliament'}
                        >
                            {i18n('sim.royal.135')}
                        </button>
                        <button
                            type={'button'}
                            className={HemiGameUI.label(
                                'system-radio-btn ' + (ui.method === 'coup' ? 'active' : '')
                            )}
                            data-method={'coup'}
                        >
                            {i18n('sim.royal.136')}
                        </button>
                    </div>
                    {'\n                '}
                    {ui.method === 'parliament' ? (
                        <div className={'royal-dim'}>
                            {i18n('sim.royal.137')}{' '}
                            <b>{HemiGameUI.content(x ? Math.round(backingSeats(x.c) * 100) : 0)}%</b>{' '}
                            {i18n('sim.royal.138')}
                        </div>
                    ) : (
                        <>
                            <div className={'system-radio-group'}>
                                <button
                                    type={'button'}
                                    className={HemiGameUI.label(
                                        'system-radio-btn ' + (ui.kind === 'constitutional' ? 'active' : '')
                                    )}
                                    data-kind={'constitutional'}
                                >
                                    {i18n('sim.contentSystem.5')}
                                </button>
                                <button
                                    type={'button'}
                                    className={HemiGameUI.label(
                                        'system-radio-btn ' + (ui.kind === 'absolute' ? 'active' : '')
                                    )}
                                    data-kind={'absolute'}
                                >
                                    {i18n('sim.royal.60')}
                                </button>
                            </div>
                            {chanceBox(restorationChance(x))}
                        </>
                    )}
                    {'\n                '}
                    <button
                        {...HemiGameUI.fields('button', {
                            type: 'button',
                            class: 'royal-go',
                            'data-act': 'restore',
                            ...HemiGameUI.props(allClaimants().length ? '' : 'disabled'),
                        })}
                    >
                        {i18n('sim.royal.132')}
                    </button>
                    {'\n            '}
                </div>
            );
        } else {
            const abs = S.monarchy.kind === 'absolute';
            const rival = S.dispute && findClaimant(S.dispute.rivalId);
            const rivals = allClaimants().filter((y) => !mx || y.c.id !== mx.c.id);
            if (!rivals.some((y) => y.c.id === ui.rivalId)) ui.rivalId = (rivals[0] || { c: {} }).c.id || '';
            const repParties = simState.parties.filter(activeParty);
            action = (
                <div
                    className={'royal-card royal-reign'}
                    style={HemiGameUI.style('--royal-c:' + esc((mx && mx.d.color) || '#7a1f2b'))}
                >
                    {'\n                '}
                    <div className={'royal-head'}>
                        {'👑 '}
                        {HemiGameUI.content(abs ? esc(i18n('sim.royal.60')) : esc(i18n('sim.contentSystem.5')))}
                    </div>
                    {'\n                '}
                    <div className={'royal-row'}>
                        <span className={'royal-dim'}>{i18n('sim.royal.139')}</span>
                        <select data-ui={'title'}>
                            {[...new Set([S.monarchy.title, ...TITLES])].map((t) => (
                                <option
                                    {...HemiGameUI.fields('option', {
                                        ...HemiGameUI.props(t === S.monarchy.title ? 'selected' : ''),
                                    })}
                                >
                                    {t}
                                </option>
                            ))}
                        </select>
                        {'\n                    '}
                        <b className={'royal-grow'}>{mx ? mx.c.name : esc(i18n('sim.export.18'))}</b>
                        <span className={'royal-dim'}>
                            {mx ? mx.d.name : ''}
                            {HemiGameUI.content(
                                S.monarchy.since
                                    ? esc(' ' + i18n('sim.royal.104', { since: S.monarchy.since }))
                                    : ''
                            )}
                        </span>
                    </div>
                    {'\n                '}
                    <div className={'royal-dim'}>
                        {HemiGameUI.content(abs ? esc(i18n('sim.royal.140')) : esc(i18n('sim.royal.141')))}
                    </div>
                    {'\n                '}
                    <div className={'royal-sub'}>{i18n('sim.royal.112')}</div>
                    {'\n                '}
                    <div className={'royal-dim'}>
                        {i18n('sim.royal.142')}{' '}
                        <b>
                            {HemiGameUI.content(
                                (() => {
                                    const n = mx ? lineOf(mx.d, mx.c.id)[0] : null;
                                    return n ? esc(n.name || esc(i18n('sim.core.7'))) : esc(i18n('sim.royal.143'));
                                })()
                            )}
                        </b>
                        {' ('}
                        {mx ? RULES[mx.d.rule] || '' : ''})
                    </div>
                    {'\n                '}
                    <button type={'button'} className={'royal-btn'} data-act={'demise'}>
                        {i18n('sim.royal.144')}
                    </button>
                    {'\n                '}
                    <div className={'royal-sub'}>{i18n('sim.royal.113')}</div>
                    {'\n                '}
                    {rival ? (
                        <>
                            <div className={'royal-vs'}>
                                <span>
                                    {'👑 '}
                                    {mx ? mx.c.name : ''}
                                    <small>
                                        {i18n('sim.royal.145')}{' '}
                                        {HemiGameUI.content(mx ? Math.round(backingSeats(mx.c) * 100) : 0)}%
                                    </small>
                                </span>
                                <b>vs</b>
                                <span>
                                    {'⚔ '}
                                    {rival.c.name}
                                    <small>
                                        {i18n('sim.royal.145')}{' '}
                                        {HemiGameUI.content(Math.round(backingSeats(rival.c) * 100))}%
                                    </small>
                                </span>
                            </div>
                            {'\n                    '}
                            <div className={'royal-row'}>
                                <button type={'button'} className={'royal-btn'} data-act={'vote'}>
                                    {i18n('sim.royal.146')}
                                </button>
                                <button type={'button'} className={'royal-btn'} data-act={'war'}>
                                    {i18n('sim.royal.147')}
                                </button>
                            </div>
                        </>
                    ) : rivals.length ? (
                        <div className={'royal-row'}>
                            <select data-ui={'rivalId'} className={'royal-grow'}>
                                {rivals.map(({ c, d }) => (
                                    <option
                                        {...HemiGameUI.fields('option', {
                                            value: esc(c.id),
                                            ...HemiGameUI.props(c.id === ui.rivalId ? 'selected' : ''),
                                        })}
                                    >
                                        {c.name || esc(i18n('sim.core.7'))}
                                        {' · '}
                                        {d.name}
                                    </option>
                                ))}
                            </select>
                            <button type={'button'} className={'royal-btn'} data-act={'dispute'}>
                                {i18n('sim.royal.148')}
                            </button>
                        </div>
                    ) : (
                        <div className={'royal-dim'}>{i18n('sim.royal.149')}</div>
                    )}
                    {'\n                '}
                    <div className={'royal-sub'}>
                        {HemiGameUI.content(abs ? esc(i18n('sim.royal.150')) : esc(i18n('sim.royal.151')))}
                    </div>
                    {'\n                '}
                    {abs ? (
                        <button type={'button'} className={'royal-btn'} data-act={'reform'}>
                            {i18n('sim.royal.152')}
                        </button>
                    ) : (
                        <>
                            {chanceBox(selfCoupChance())}
                            <button type={'button'} className={'royal-btn'} data-act={'selfcoup'}>
                                {i18n('sim.royal.153')}
                            </button>
                        </>
                    )}
                    {'\n                '}
                    <div className={'royal-row'}>
                        <select data-ui={'repParty'} className={'royal-grow'}>
                            <option value={''}>{i18n('sim.royal.154')}</option>
                            {repParties.map((p) => (
                                <option
                                    {...HemiGameUI.fields('option', {
                                        value: esc(p.id),
                                        ...HemiGameUI.props(
                                            String(p.id) === String(ui.repParty) ? 'selected' : ''
                                        ),
                                    })}
                                >
                                    {p.name} {i18n('sim.royal.155')} {HemiGameUI.content(support(p.id))}%
                                </option>
                            ))}
                        </select>
                        {'\n                    '}
                        <select data-ui={'repGov'}>
                            {['parliamentary', 'presidential', 'semi'].map((g) => (
                                <option
                                    {...HemiGameUI.fields('option', {
                                        value: g,
                                        ...HemiGameUI.props(ui.repGov === g ? 'selected' : ''),
                                    })}
                                >
                                    {HemiGameUI.content(GOV_NAME[g])}
                                </option>
                            ))}
                        </select>
                    </div>
                    {'\n                '}
                    {chanceBox(republicChance(ui.repParty))}
                    {'\n                '}
                    <button type={'button'} className={'royal-go'} data-act={'republic'}>
                        {i18n('sim.royal.156')}
                    </button>
                    {'\n            '}
                </div>
            );
        }
        const last = S.log.find((x) => x.id === ui.lastId);
        HemiGameUI.surface(
            box,
            <>
                <div className={'royal-intro'}>{i18n('sim.royal.157')}</div>
                {'\n            '}
                {action}
                {'\n            '}
                {last ? (
                    <div className={HemiGameUI.label('royal-result ' + (last.success ? 'ok' : 'fail'))}>
                        <div className={'royal-head'}>
                            {HemiGameUI.content(last.success ? '✔' : '✘')} {KIND_NAME[last.kind] || last.kind}
                            {last.chance != null ? (
                                <>
                                    {' '}
                                    <span className={'royal-dim'}>
                                        {i18n('sim.royal.158')} {HemiGameUI.content(last.chance)}%)
                                    </span>
                                </>
                            ) : (
                                ''
                            )}
                        </div>
                        <ul>
                            {(last.effects || []).map((e) => (
                                <li>{e}</li>
                            ))}
                        </ul>
                    </div>
                ) : (
                    ''
                )}
                {'\n            '}
                <div className={'royal-sub'}>{i18n('sim.royal.159')}</div>
                {'\n            '}
                {dynastiesHtml()}
                {'\n            '}
                <div className={'royal-row'}>
                    <button type={'button'} className={'royal-add'} data-act={'adddyn'}>
                        {i18n('sim.royal.160')}
                    </button>
                    {S.dynasties.length ? (
                        ''
                    ) : (
                        <button type={'button'} className={'royal-add'} data-act={'seed'}>
                            {i18n('sim.royal.161')}
                        </button>
                    )}
                </div>
                {'\n            '}
                {S.log.length ? (
                    <details className={'royal-log'}>
                        <summary>
                            {i18n('sim.royal.162')}
                            {HemiGameUI.content(S.log.length)})
                        </summary>
                        {S.log.map((x) => (
                            <div className={'royal-log-row'}>
                                <span className={HemiGameUI.label(x.success ? 'royal-plus' : 'royal-minus')}>
                                    {HemiGameUI.content(x.success ? '✔' : '✘')}
                                </span>
                                <span>
                                    {KIND_NAME[x.kind] || x.kind}
                                    {' · '}
                                    {x.who || ''}
                                    {HemiGameUI.content(x.date ? ` · ${esc(x.date)}` : '')}
                                    {HemiGameUI.content(x.chance != null ? ` · ${x.chance}%` : '')}
                                </span>
                            </div>
                        ))}
                    </details>
                ) : (
                    ''
                )}
            </>
        );
        bind(box);
    }
    function bind(box) {
        const q = (s) => box.querySelector(s);
        box.querySelectorAll('[data-ui]').forEach((s) => {
            s.onchange = () => {
                if (s.dataset.ui === 'title') {
                    S.monarchy.title = s.value;
                    rerenderGov();
                } else ui[s.dataset.ui] = s.value;
                render();
            };
        });
        box.querySelectorAll('[data-method]').forEach((b) => {
            b.onclick = () => {
                ui.method = b.dataset.method;
                render();
            };
        });
        box.querySelectorAll('[data-kind]').forEach((b) => {
            b.onclick = () => {
                ui.kind = b.dataset.kind;
                render();
            };
        });
        const on = (sel, fn) => {
            const b = q(sel);
            if (b) b.onclick = fn;
        };
        on('[data-act="restore"]', restore);
        on('[data-act="selfcoup"]', selfCoup);
        on('[data-act="reform"]', reform);
        on('[data-act="republic"]', revolt);
        on('[data-act="demise"]', demise);
        on('[data-act="dispute"]', claimDispute);
        on('[data-act="vote"]', () => resolveDispute('parliament'));
        on('[data-act="war"]', () => resolveDispute('war'));
        on('[data-act="adddyn"]', () => {
            S.dynasties.push({
                id: uid(),
                name: i18n('sim.royal.163'),
                color: PALETTE[S.dynasties.length % PALETTE.length],
                rule: 'male',
                claimants: [],
            });
            render();
        });
        on('[data-act="seed"]', seed);
        box.querySelectorAll('.royal-dyn').forEach((card) => {
            const d = S.dynasties.find((x) => x.id === card.dataset.dyn);
            if (!d) return;
            card.querySelectorAll('[data-df]').forEach((i) => {
                i.onchange = () => {
                    d[i.dataset.df] = i.value;
                    render();
                    rerenderGov();
                };
            });
            card.querySelector('[data-dact="del"]').onclick = () => {
                if (S.monarchy && S.monarchy.dynastyId === d.id) {
                    showCustomAlert(i18n('sim.royal.164'));
                    return;
                }
                showCustomConfirm(i18n('sim.royal.165', { name: d.name, claimants: d.claimants.length }), () => {
                    S.dynasties = S.dynasties.filter((x) => x !== d);
                    render();
                });
            };
            card.querySelector('[data-dact="addcl"]').onclick = () => {
                d.claimants.push({ id: uid(), name: '', title: '', gender: 'm', photo: '', partyIds: [] });
                render();
            };
            card.querySelectorAll('.royal-cl').forEach((row) => {
                const c = d.claimants.find((x) => x.id === row.dataset.cl);
                if (!c) return;
                row.querySelectorAll('[data-cf]').forEach((i) => {
                    const f = i.dataset.cf;
                    if (f === 'photo')
                        i.onchange = () => {
                            const file = i.files && i.files[0];
                            if (!file) return;
                            const rd = new FileReader();
                            rd.onload = (e) => {
                                c.photo = e.target.result;
                                if (monarchX() && monarchX().c === c) simState.president.photo = c.photo;
                                render();
                                rerenderGov();
                            };
                            rd.readAsDataURL(file);
                        };
                    else if (f === 'back')
                        i.onchange = () => {
                            if (i.value) {
                                c.partyIds = [...new Set([...(c.partyIds || []), i.value])];
                                render();
                            }
                        };
                    else
                        i.onchange = () => {
                            c[f] = i.value;
                            if (f === 'name' && monarchX() && monarchX().c === c) {
                                simState.president.name = c.name;
                                rerenderGov();
                            }
                            render();
                        };
                });
                row.querySelectorAll('[data-unback]').forEach((b) => {
                    b.onclick = () => {
                        c.partyIds = c.partyIds.filter((x) => String(x) !== String(b.dataset.unback));
                        render();
                    };
                });
                row.querySelector('[data-cact="del"]').onclick = () => {
                    if (monarchX() && monarchX().c === c) {
                        showCustomAlert(i18n('sim.royal.166'));
                        return;
                    }
                    d.claimants = d.claimants.filter((x) => x !== c);
                    render();
                };
                const h = row.querySelector('.royal-handle');
                if (h && typeof startDragReorder === 'function')
                    startDragReorder(h, `royalCl_${d.id}`, '.royal-cl', d.claimants, render);
            });
        });
    }
    // 예시 왕가 — 독일이면 호엔촐레른 · 비텔스바흐 (1983년 무렵의 가주들), 아니면 일반 예시
    function seed() {
        const de = /독일|Germany/.test(nationName());
        const mk = (name, color, rule, list) => ({
            id: uid(),
            name,
            color,
            rule,
            claimants: list.map(([n, t, g]) => ({
                id: uid(),
                name: n,
                title: t,
                gender: g || 'm',
                photo: '',
                partyIds: [],
            })),
        });
        // 세이브에 든 이름은 번역하지 않으므로, 영어 화면이면 예시도 영어 이름으로 만든다
        const en = typeof window.getLang === 'function' && window.getLang() === 'en';
        if (en) {
            S.dynasties = de
                ? [
                      mk('House of Hohenzollern', '#3a3a3a', 'salic', [
                          ['Louis Ferdinand', 'Prince of Prussia · head of house'],
                          ['Christian-Sigismund', 'Prince of Prussia'],
                          ['Georg Friedrich', 'Prince of Prussia'],
                      ]),
                      mk('House of Wittelsbach', '#1f6fb3', 'salic', [
                          ['Albrecht', 'Duke of Bavaria · head of house'],
                          ['Franz', 'Duke of Bavaria'],
                          ['Max', 'Duke of Bavaria'],
                      ]),
                  ]
                : [
                      mk('Royal House 1', PALETTE[0], 'male', [
                          ['Claimant', 'Crown Prince'],
                          ['Second child', 'Prince'],
                          ['Third child', 'Princess', 'f'],
                      ]),
                      mk('Royal House 2', PALETTE[1], 'equal', [['Rival claimant', 'Grand Duke']]),
                  ];
            render();
            return;
        }
        S.dynasties = de
            ? [
                  mk(i18n('sim.royal.167'), '#3a3a3a', 'salic', [
                      [i18n('sim.royal.168'), i18n('sim.royal.169')],
                      [i18n('sim.royal.170'), i18n('sim.royal.171')],
                      [i18n('sim.royal.172'), i18n('sim.royal.171')],
                  ]),
                  mk(i18n('sim.royal.173'), '#1f6fb3', 'salic', [
                      [i18n('sim.royal.174'), i18n('sim.royal.175')],
                      [i18n('sim.royal.176'), i18n('sim.royal.177')],
                      [i18n('sim.royal.178'), i18n('sim.royal.177')],
                  ]),
              ]
            : [
                  mk(i18n('sim.royal.179'), PALETTE[0], 'male', [
                      [i18n('sim.royal.180'), i18n('sim.royal.181')],
                      [i18n('sim.royal.182'), i18n('sim.royal.183')],
                      [i18n('sim.royal.184'), i18n('sim.royal.185'), 'f'],
                  ]),
                  mk(i18n('sim.royal.186'), PALETTE[1], 'equal', [[i18n('sim.royal.187'), i18n('sim.royal.188')]]),
              ];
        render();
    }

    window.HemiRoyal = {
        transfer() {
            if(!S.monarchy || !allClaimants().some(x=>x.c.id!==S.monarchy.claimantId)) return false;
            const msg=succession(true);
            if(msg) logIt('succession',simState.president.name,null,true,[msg]);
            refresh();
            return !!msg;
        },
        dissolve() {
            if(S.monarchy) { endMonarchy(); refresh(); }
        },
        get monarchy() {
            return S.monarchy;
        },
        get dispute() {
            return S.dispute;
        },
        get log() {
            return S.log;
        },
        get dynasties() {
            return S.dynasties;
        },
    };
    function refresh() {
        render();
        if (window.HemiDev && HemiDev.hiddenGov) HemiDev.hiddenGov.render();
        try {
            window.renderCabinetDisplay && window.renderCabinetDisplay();
        } catch (e) {
            /* 화면 준비 전 */
        }
    }
    // 국가 › 사람(js/people.js)에 왕가 사람(주장자)도 자리로 — 인물을 배정하거나 "모든 자리에서 가져오기"로 인물을 만든다
    (window.HemiPeopleSeats = window.HemiPeopleSeats || []).push({
        seats: () =>
            allClaimants().map(({ c, d }) => ({
                key: `rc:${c.id}`,
                group: i18n('sim.royal.103'),
                label: `${d.name || i18n('sim.royal.4')} · ${c.title || i18n('sim.royal.189')}`,
                obj: c,
            })),
        refresh,
    });

    const style = document.createElement('style');
    style.textContent = `
        .royal-intro { color: #777; font-size: .78rem; line-height: 1.6; margin: 8px 0 10px; }
        .royal-row { display: flex; align-items: center; gap: 6px; margin: 4px 0; flex-wrap: wrap; }
        .royal-grow { flex: 1; min-width: 0; }
        .royal-dim { color: #777; font-size: .8rem; }
        .royal-sub { color: #888; font-size: .78rem; margin: 12px 0 6px; letter-spacing: 1px; }
        .royal-card { border: 1px solid #333; padding: 10px; margin: 6px 0 12px; background: rgba(255,255,255,.02); display: flex; flex-direction: column; gap: 6px; }
        .royal-card select { width: 100%; box-sizing: border-box; }
        .royal-reign { border-color: var(--royal-c); box-shadow: inset 4px 0 0 var(--royal-c); }
        .royal-head { font-size: 1rem; color: #e0b030; letter-spacing: 1px; }
        .royal-chance { border: 1px solid #333; padding: 8px; background: rgba(255,255,255,.02); }
        .royal-chance-head { display: flex; justify-content: space-between; align-items: baseline; color: #aaa; }
        .royal-chance-head b { font-size: 1.4rem; color: #e0b030; }
        .royal-bar { height: 7px; background: #222; margin: 5px 0 6px; } .royal-bar span { display: block; height: 100%; background: #e0b030; }
        .royal-factor { display: flex; justify-content: space-between; gap: 8px; font-size: .76rem; color: #999; padding: 1px 0; }
        .royal-plus { color: #5fbf7f; } .royal-minus { color: #e06060; }
        .royal-go { width: 100%; cursor: pointer; font-family: inherit; font-size: 1rem; padding: 9px; background: transparent; border: 2px solid #e0b030; color: #e0b030; letter-spacing: 1px; }
        .royal-go:disabled { opacity: .4; cursor: default; }
        .royal-btn, .royal-add { cursor: pointer; font-family: inherit; font-size: .82rem; padding: 5px 10px; background: transparent; border: 1px solid #555; color: #ccc; }
        .royal-add { border-style: dashed; color: #888; }
        .royal-x { cursor: pointer; background: transparent; border: 1px solid #333; color: #777; font-family: inherit; padding: 2px 8px; }
        .royal-vs { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 8px; border: 1px dashed #555; }
        .royal-vs span { display: flex; flex-direction: column; } .royal-vs small { color: #888; font-size: .72rem; } .royal-vs b { color: #e06060; }
        .royal-dyn { border: 1px solid #333; border-left: 5px solid var(--royal-c); padding: 8px; margin-bottom: 10px; background: rgba(255,255,255,.02); }
        .royal-dyn input[type=color] { width: 34px; height: 28px; padding: 0; border: 1px solid #333; background: none; }
        .royal-claimants { display: flex; flex-direction: column; gap: 6px; margin: 6px 0; }
        .royal-cl { display: flex; gap: 8px; align-items: flex-start; padding: 6px; border: 1px solid #2a2a2a; background: rgba(0,0,0,.2); }
        .royal-cl.king { border-color: #e0b030; box-shadow: 0 0 8px rgba(224,176,48,.25); }
        .royal-handle { align-self: center; }
        .royal-photo { width: 44px; height: 56px; flex-shrink: 0; } .royal-photo img { width: 100%; height: 100%; object-fit: cover; }
        .royal-cl-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
        .royal-cl-main input[type=text] { min-width: 0; box-sizing: border-box; }
        .royal-cl-main > input[type=text] { width: 100%; }
        .royal-cl-main .royal-row { flex-wrap: nowrap; margin: 0; }
        .royal-cl-main .royal-row select { width: auto; flex: 0 0 auto; min-width: 0; padding-left: 4px; padding-right: 4px; }
        .royal-cl-main .royal-row .royal-x { flex: 0 0 auto; }
        .royal-chips select.royal-back { width: auto; }
        .royal-rank { min-width: 2.2em; font-size: .78rem; color: #e0b030; text-align: center; }
        .royal-chips { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
        .royal-chip { display: inline-flex; align-items: center; gap: 3px; font-size: .72rem; padding: 1px 4px 1px 6px; border: 1px solid var(--pc); color: #ddd; border-left-width: 4px; }
        .royal-chip button { cursor: pointer; background: none; border: none; color: #888; padding: 0 2px; font-family: inherit; }
        .royal-back { font-size: .74rem; max-width: 9.5em; }
        .royal-result { margin: 4px 0 10px; padding: 8px 10px; border: 1px solid #333; border-left: 4px solid #888; }
        .royal-result.ok { border-left-color: #5fbf7f; } .royal-result.fail { border-left-color: #e06060; }
        .royal-result ul { margin: 6px 0 0 18px; padding: 0; font-size: .8rem; color: #bbb; }
        .royal-log { margin-top: 12px; font-size: .82rem; } .royal-log summary { cursor: pointer; color: #999; }
        .royal-log-row { display: flex; gap: 6px; padding: 3px 0; color: #aaa; border-bottom: 1px solid #1c1c1c; }
        .royal-banner { margin: 0 0 10px; padding: 8px 12px; border: 1px solid var(--royal-c, #7a1f2b); border-left-width: 5px; color: #e0b030; font-size: .9rem; background: color-mix(in srgb, var(--royal-c, #7a1f2b) 18%, transparent); letter-spacing: 1px; }
        html[data-theme-family="modern"] .royal-intro, html[data-theme-family="modern"] .royal-dim { color: var(--m-text-3); }
        html[data-theme-family="modern"] .royal-card, html[data-theme-family="modern"] .royal-dyn, html[data-theme-family="modern"] .royal-chance { border-color: var(--m-border); border-radius: var(--m-radius-lg, 12px); background: var(--m-surface-2); }
        html[data-theme-family="modern"] .royal-reign { border-color: var(--royal-c); }
        html[data-theme-family="modern"] .royal-dyn { border-left: 5px solid var(--royal-c); }
        html[data-theme-family="modern"] .royal-cl { border-color: var(--m-border); background: var(--m-surface); border-radius: var(--m-radius-sm, 8px); }
        html[data-theme-family="modern"] .royal-head, html[data-theme-family="modern"] .royal-chance-head b, html[data-theme-family="modern"] .royal-rank { color: #b07d10; }
        html[data-theme-family="modern"] .royal-bar { background: var(--m-border); border-radius: var(--m-radius-sm, 4px); overflow: hidden; } html[data-theme-family="modern"] .royal-bar span { background: #c9971a; }
        html[data-theme-family="modern"] .royal-factor, html[data-theme-family="modern"] .royal-chance-head { color: var(--m-text-2); }
        html[data-theme-family="modern"] .royal-go { border-color: #c9971a; color: #b07d10; border-radius: var(--m-radius-lg, 12px); font-weight: 600; letter-spacing: 0; }
        html[data-theme-family="modern"] .royal-btn, html[data-theme-family="modern"] .royal-add, html[data-theme-family="modern"] .royal-x { border-color: var(--m-border-strong); color: var(--m-text); border-radius: var(--m-radius-sm, 8px); }
        html[data-theme-family="modern"] .royal-chip { color: var(--m-text); border-radius: var(--m-radius-sm, 6px); }
        html[data-theme-family="modern"] .royal-result { border-color: var(--m-border); border-radius: var(--m-radius, 10px); background: var(--m-surface); } html[data-theme-family="modern"] .royal-result ul { color: var(--m-text-2); }
        html[data-theme-family="modern"] .royal-log-row { color: var(--m-text-2); border-bottom-color: var(--m-border); }
        html[data-theme-family="modern"] .royal-banner { border-radius: var(--m-radius-lg, 12px); color: #8a6200; background: color-mix(in srgb, var(--royal-c, #7a1f2b) 10%, var(--m-surface)); }
    `;
    document.head.appendChild(style);
    window.addEventListener('load', () => setTimeout(refresh, 0));
})();
