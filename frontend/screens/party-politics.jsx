// ===== 의회 › 당내 정치 (1.7.3) =====
// - 당 살림(당원 · 당비 · 조직 · 재정), 당수 · 원내대표 임기와 선출 방식, 파벌별 당원 · 대의원 · 의원 · 지도부 몫, 파벌 갈등도와 정당 결속도
// - 경선(당원 · 대의원 투표 · 의원총회) → 전당대회 기록, 당론 투표 → 표결에 적용 → 이탈표 기록 → 징계 · 제명
// - 집단 탈당 · 분당(의석 · 의원 · 당원 · 재정 · 지지율 나누기), 합당과 이어진 정당 계보
// 세이브의 partyPolitics 칸에 저장 — 손대지 않은 정당은 저장하지 않고 의석 · 지지율에서 어림한 기본값을 보여 준다.
// js/media.js 다음, js/play-locks.js · js/sidenav.js 앞에 읽는다.
/* global parties, coalitions, bills, ideologies, independents, president, pm, activeBillId, voteState, dotCache, seatMaps, listMembers, districtMembers, elecStore, regionVoteStore, regionTendency,
   districtSvgTendency, tendencyData, IND_IDEOLOGY_ID, seatKeyFor, inKeyFor, districtMemberKeys, districtMemberLabel, seatAssignments, seatMemberInfo, floorLeaderOf, setFloorLeader, floorLeaderChambers,
   getIndependentParty, setIndependentEnabled, updateDistrictMemberParty, updateListMemberParty, cabinetPostList, sameSeatLink, syncListMembers, simulate, refreshUI, redrawAll, updateVoteResults,
   renderBulkPartyList, updateConfirmButtons, clearVoteSortView, anyVoteAnimRunning, isParliamentSuspended, ideologyOptionsHtml, noteStateTouched, currentMainTab, currentSubTab, switchSubTab,
   showCustomAlert, showCustomConfirm, showKbdToast, switchMainTab, i18n */
(function () {
    'use strict';
    const rules = HemiElection.partyPolitics;
    const NW = window.HemiNews;
    if (!NW || !NW.util) return;
    const { esc, r1, clamp, today, keyOf, strOf, labelOf, realParties, partyById, probOf, chambers, chName } =
        NW.util;
    const L = (k, vars) => i18n('sim.pp.' + k, vars);
    const E = (k, vars) => esc(L(k, vars));
    const CHS = ['house', 'senate', 'third'];
    const toast = (t) => {
        if (typeof showKbdToast === 'function') showKbdToast(t);
    };
    const arr = (v) => (Array.isArray(v) ? v : []);
    const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
    const num = (v, d, a, b) => {
        const n = Number(v);
        return v !== '' && v != null && Number.isFinite(n) ? clamp(n, a, b) : d;
    };
    const same = (a, b) => a != null && b != null && String(a) === String(b);
    const BIG = 1e12;

    // ---------------------------------------------------------------
    // 상태
    // ---------------------------------------------------------------
    // 뽑는 방식 — m: 당원 투표 · d: 대의원 투표 · c: 의원총회
    const BODIES = ['m', 'd', 'c'];
    const METHODS = {
        m: { m: 100, d: 0, c: 0 },
        d: { m: 0, d: 100, c: 0 },
        c: { m: 0, d: 0, c: 100 },
        mixed: null,
        appoint: null,
    };
    const weightsOf = (x) => (x.method === 'mixed' ? x.w : METHODS[x.method] || METHODS.c);
    const actions = HemiElection.partyActions;
    let D = (simState.partyPolitics = fresh()),
        ui = freshUi();
    function change(p, action) {
        own(p);
        gameSession.send({ type: 'politics.change', party: p.id, action });
    }
    function fresh() {
        return { parties: {}, genealogy: [], seq: 0 };
    }
    function freshUi() {
        return { pid: null, view: 'overview', split: null, q: '', allTree: false };
    }
    const newId = (p) => `${p}_${Date.now().toString(36)}_${++D.seq}`;
    const seatTotal = (o, chs = chambers()) => chs.reduce((s, ch) => s + (Number(o[seatKeyFor(ch)]) || 0), 0);
    function cleanPost(o, method, term) {
        o = obj(o);
        const w = obj(o.w);
        return {
            method: o.method in METHODS ? o.method : method,
            w: { m: num(w.m, 50, 0, 100), d: num(w.d, 30, 0, 100), c: num(w.c, 20, 0, 100) },
            term: Math.round(num(o.term, term, 0, 600)),
            terms: obj(o.terms),
        };
    }
    function cleanCand(c) {
        return {
            id: String(c.id || newId('cd')),
            name: String(c.name || ''),
            photo: String(c.photo || ''),
            personId: c.personId || null,
            fid: String(c.fid || ''),
            m: num(c.m, 0, 0, 100),
            d: num(c.d, 0, 0, 100),
            c: num(c.c, 0, 0, 100),
        };
    }
    function cleanRec(o, p) {
        o = obj(o);
        const au = obj(o.auto),
            seats = p ? seatTotal(p) : 0,
            prob = p ? probOf(p) : 0,
            s = obj(o.shares),
            c = o.contest && typeof o.contest === 'object' ? o.contest : null;
        return {
            members: Math.round(num(o.members, Math.round((seats * 2000 + prob * 5000) / 1000) * 1000, 0, BIG)),
            dues: num(o.dues, 1000, 0, BIG),
            payRate: num(o.payRate, 40, 0, 100),
            spend: num(o.spend, 0, 0, BIG),
            funds: num(o.funds, 0, -BIG, BIG),
            org: num(o.org, 50, 0, 100),
            cohesion: num(o.cohesion, 70, 0, 100),
            leader: cleanPost(o.leader, 'mixed', 24),
            floor: cleanPost(o.floor, 'c', 12),
            shares: { m: { ...obj(s.m) }, d: { ...obj(s.d) } },
            posts: arr(o.posts).map((x) => ({
                id: String(x.id || newId('ps')),
                title: String(x.title || ''),
                name: String(x.name || ''),
                fid: String(x.fid || ''),
            })),
            auto: { elect: !!au.elect, leave: !!au.leave, calm: !!au.calm },
            tension: { ...obj(o.tension) },
            motions: arr(o.motions),
            whip: { ...obj(o.whip) },
            dissents: arr(o.dissents),
            history: arr(o.history),
            contest: c
                ? {
                      ...cleanPost(c, 'mixed', 24),
                      post: String(c.post || 'leader'),
                      title: String(c.title || ''),
                      date: String(c.date || ''),
                      runoff: c.runoff !== false,
                      noise: c.noise !== false,
                      cands: arr(c.cands).map(cleanCand),
                      res: c.res || null,
                  }
                : null,
        };
    }
    const rec = (p) => D.parties[p.id] || cleanRec(null, p); // 보기만 할 때
    const own = (p) => D.parties[p.id] || (D.parties[p.id] = cleanRec(null, p)); // 고칠 때 — 이때부터 세이브에 남는다
    const indId = () => (typeof IND_IDEOLOGY_ID !== 'undefined' ? IND_IDEOLOGY_ID : 9999);

    const origGet = window.getAppState;
    window.getAppState = function () {
        const st = origGet.apply(this, arguments);
        if (!st || typeof st !== 'object') return st;
        const ps = {};
        Object.keys(D.parties).forEach((id) => {
            if (partyById(id)) ps[id] = D.parties[id];
        }); // 지운 정당은 남기지 않는다 (계보에는 이름이 남음)
        if (Object.keys(ps).length || D.genealogy.length)
            st.partyPolitics = JSON.parse(JSON.stringify({ parties: ps, genealogy: D.genealogy, seq: D.seq }));
        return st;
    };
    const origSet = window.setAppState;
    window.setAppState = function (state) {
        const r = origSet.apply(this, arguments);
        const src = obj(JSON.parse(JSON.stringify((state && state.partyPolitics) || {})));
        D = simState.partyPolitics = { parties: {}, genealogy: arr(src.genealogy), seq: Number(src.seq) || 0 };
        Object.entries(obj(src.parties)).forEach(([id, x]) => {
            D.parties[id] = cleanRec(x, partyById(id));
        });
        const keep = ui; // 실행 취소로 돌아와도 보던 화면은 그대로
        ui = freshUi();
        if (partyById(keep.pid)) {
            ui.pid = keep.pid;
            ui.view = keep.view === 'split' ? 'factions' : keep.view;
        }
        render();
        return r;
    };

    // ---------------------------------------------------------------
    // 날짜
    // ---------------------------------------------------------------
    const nowKey = () => today()?.key ?? null;
    const addMonths = (key, n) => HemiCalendar.addMonths(key, n);
    const monthIdx = (k) => HemiCalendar.monthIndex(Math.floor(k / 10000), Math.floor(k / 100) % 100);
    const dateLabel = (k) => (k ? labelOf(k) : L('noDate'));
    const origAdvance = window.advanceNationDate;
    if (typeof origAdvance === 'function')
        window.advanceNationDate = function () {
            const before = nowKey(),
                r = origAdvance.apply(this, arguments),
                t = nowKey();
            if (before == null || t == null || t <= before) return r;
            const months = monthIdx(t) - monthIdx(before);
            realParties().forEach((p) => {
                const x = D.parties[p.id];
                if (!x) return;
                if (months > 0) {
                    x.funds = Math.round(x.funds + months * (income(x) - x.spend));
                    if (x.funds < 0 && x.spend > income(x)) x.cohesion = r1(clamp(x.cohesion - months)); // 빚을 내서 버티는 당은 흔들린다
                }
                [
                    ['leader', x.leader.terms.leader],
                    ...CHS.map((ch) => ['floor:' + ch, x.floor.terms[ch]]),
                ].forEach(([post, tm]) => {
                    if (tm && tm.until && tm.until <= t && !tm.noted) {
                        tm.noted = true;
                        toast(L('termOver', { party: p.name, post: postLabel(post) }));
                    }
                });
                actions.expire(x.dissents, t);
                const day = x.contest && keyOf(x.contest.date);
                if (day && day > before && day <= t) {
                    // 예정한 선출 날짜
                    if (x.auto.elect && x.contest.cands.length) {
                        if (!x.contest.res) runContest(p, x.contest);
                        applyContest(p, x.contest);
                    } else toast(L('contestDay', { party: p.name, title: x.contest.title }));
                }
                if (x.auto.elect) autoElect(p, x, t);
                if (months > 0) autoMonths(p, x, months);
            });
            render();
            return r;
        };

    // ---------------------------------------------------------------
    // 파벌 · 의원
    // ---------------------------------------------------------------
    const factionsOf = (p) => arr(p.factions);
    const fColor = (p, f) => (f.usePartyColor ? p.color : f.color) || '#888';
    // 파벌 + 무파벌('')
    function blocs(p) {
        const out = factionsOf(p).map((f) => ({
            id: String(f.id),
            name: f.name || L('unnamed'),
            color: fColor(p, f),
            f,
            seats: seatTotal(f),
        }));
        // 정당 색을 그대로 쓰는 파벌이 여럿이면 막대에서 구별되게 조금씩 밝게
        const seen = {};
        out.forEach((b) => {
            const k = String(b.color).toLowerCase(),
                n = (seen[k] = (seen[k] || 0) + 1);
            if (n > 1) b.color = `color-mix(in srgb, ${b.color} ${Math.max(25, 100 - (n - 1) * 32)}%, #c9ced6)`;
        });
        out.push({
            id: '',
            name: L('noFaction'),
            color: '#8a8f98',
            f: null,
            seats: Math.max(0, seatTotal(p) - out.reduce((s, b) => s + b.seats, 0)),
        });
        return out;
    }
    const blocName = (p, fid) =>
        (blocs(p).find((b) => b.id === String(fid || '')) || { name: L('noFaction') }).name;
    // 파벌 몫(%) — 의원은 의석에서, 당원 · 대의원은 정하지 않았으면 의석 비율과 같다고 본다
    function sharesOf(p, body) {
        return rules.shares(blocs(p), body === 'c' ? undefined : rec(p).shares[body]);
    }
    const tKey = (a, b) => [String(a), String(b)].sort().join('|');
    const tensionOf = (p, a, b) =>
        same(a || '', b || '') ? 0 : num(rec(p).tension[tKey(a || '', b || '')], a && b ? 30 : 15, 0, 100);
    function addTension(p, a, b, v) {
        if (!same(a || '', b || ''))
            own(p).tension[tKey(a || '', b || '')] = Math.round(clamp(tensionOf(p, a, b) + v));
    }
    const addCohesion = (p, v) => {
        const x = own(p);
        x.cohesion = r1(clamp(x.cohesion + v));
    };
    function avgTension(p, fid) {
        const o = blocs(p).filter((b) => b.id !== fid && (b.id || b.seats)),
            w = o.reduce((s, b) => s + Math.max(1, b.seats), 0);
        return w ? o.reduce((s, b) => s + tensionOf(p, fid, b.id) * Math.max(1, b.seats), 0) / w : 0;
    }
    const leaveRisk = (p, fid) => Math.round(clamp(avgTension(p, fid) * 0.6 + (100 - rec(p).cohesion) * 0.4));
    const riskLabel = (v) => (v >= 60 ? L('riskHigh') : v >= 40 ? L('riskMid') : L('riskLow'));
    const riskClass = (v) => (v >= 60 ? 'bad' : v >= 40 ? 'mid' : 'good');

    // 정당의 의원 전부 — { ch, kind, id, key, o, name, place, fid }
    function membersOf(p) {
        const all = [];
        chambers().forEach((ch) => {
            const out = [];
            districtMemberKeys(ch).forEach((k) => {
                const m = simState.districtMembers[ch]?.[k];
                if (m && !m.vacant && same(m.partyId, p.id))
                    out.push({
                        ch,
                        kind: 'district',
                        id: k,
                        key: `${ch}/d:${k}`,
                        o: m,
                        name: m.name || '',
                        place: districtMemberLabel(ch, k),
                        fid: String(m.factionId || ''),
                    });
            });
            arr(simState.listMembers[ch]?.[p.id]).forEach((m, i) => {
                if (!m.vacant)
                    out.push({
                        ch,
                        kind: 'list',
                        id: m.id,
                        key: `${ch}/l:${p.id}:${m.id}`,
                        o: m,
                        name: m.name || '',
                        place: L('listSeat', { n: i + 1 }),
                        fid: String(m.factionId || ''),
                    });
            });
            all.push(...out.slice(0, p[seatKeyFor(ch)] || 0)); // 명단이 의석보다 많은 세이브도 있다
        });
        return all;
    }
    // 파벌 의석 수만큼 의원이 정해져 있지 않으면 무파벌 의원에서 채운 것으로 본다 → { 의원 key: 파벌 id }
    function filledFactions(p) {
        const all = membersOf(p),
            out = {};
        all.forEach((m) => {
            out[m.key] = m.fid;
        });
        chambers().forEach((ch) =>
            factionsOf(p).forEach((f) => {
                let need =
                    (f[seatKeyFor(ch)] || 0) -
                    all.filter((m) => m.ch === ch && out[m.key] === String(f.id)).length;
                for (let i = all.length - 1; i >= 0 && need > 0; i--)
                    if (all[i].ch === ch && !out[all[i].key]) {
                        out[all[i].key] = String(f.id);
                        need--;
                    }
            })
        );
        return out;
    }
    function setMemberFaction(p, m, fid) {
        const k = seatKeyFor(m.ch),
            from = factionsOf(p).find((f) => same(f.id, m.fid)),
            to = factionsOf(p).find((f) => same(f.id, fid));
        if (from) from[k] = Math.max(0, (from[k] || 0) - 1);
        if (to) to[k] = (to[k] || 0) + 1;
        m.o.factionId = to ? to.id : null;
    }

    // ---------------------------------------------------------------
    // 살림 · 직책
    // ---------------------------------------------------------------
    const income = (x) => Math.round(((x.members * x.payRate) / 100) * x.dues);
    const turnoutOf = (x) => Math.round(20 + x.org * 0.6); // 조직이 클수록 당원 투표율이 높다
    const postLabel = (post) =>
        post === 'leader'
            ? L('leader')
            : chambers().length > 1
              ? L('floorOf', { chamber: chName(post.slice(6)) })
              : L('floor');
    const holder = (p, post) => (post === 'leader' ? p.leaderName || '' : floorLeaderOf(p, post.slice(6)).name);
    const postRule = (x, post) => (post === 'leader' ? x.leader : x.floor);
    const termOf = (x, post) => (post === 'leader' ? x.leader.terms.leader : x.floor.terms[post.slice(6)]) || null;
    function setTerm(p, post, since) {
        const rule = postRule(own(p), post);
        const term = { since: since || null, until: since && rule.term ? addMonths(since, rule.term) : null };
        change(p, { kind: 'term', post, term });
        return term;
    }
    function setHolder(p, post, who) {
        const seat =
            post === 'leader'
                ? `pl:${p.id}`
                : post === 'floor:house' || chambers().length <= 1
                  ? `pf:${p.id}`
                  : `pf:${p.id}:${post.slice(6)}`;
        const P = window.HemiPeople;
        if (who.personId && P && P.people.some((h) => h.id === who.personId)) {
            P.assign(who.personId, seat);
            return;
        }
        change(p, { kind: 'appoint', post, name: who.name || '', photo: who.photo || '' });
    }
    function logTo(p, e) {
        const h = own(p).history;
        h.push({ id: newId('h'), key: nowKey(), ...e });
        if (h.length > 300) h.splice(0, h.length - 300);
    }

    // ---------------------------------------------------------------
    // 경선
    // ---------------------------------------------------------------
    // 파벌 구도로 본 후보 지지율 — 자기 파벌은 자기 후보에게 뭉치고, 나머지는 갈등이 적은 파벌의 후보에게
    function autoSupport(p, ct) {
        rules.autoSupport(
            blocs(p),
            ct.cands,
            (b) => sharesOf(p, b),
            (a, b) => tensionOf(p, a, b)
        );
        ct.res = null;
    }
    const newContest = (p, post) => {
        const x = own(p),
            rule = postRule(x, post),
            n = x.history.filter((h) => h.kind === 'elect' && h.post === 'leader').length + 1;
        return {
            post,
            title: post === 'leader' ? L('conventionN', { n }) : L('caucusFor', { post: postLabel(post) }),
            date: '',
            method: rule.method === 'appoint' ? 'c' : rule.method,
            w: { ...rule.w },
            term: rule.term,
            terms: {},
            runoff: true,
            noise: true,
            cands: [],
            res: null,
        };
    };
    function runContest(p, ct) {
        ct.res = rules.contest(
            ct,
            weightsOf(ct),
            turnoutOf(rec(p)),
            (a, b) => tensionOf(p, a, b),
            gameSession.random
        );
    }
    function applyContest(p, ct) {
        const x = own(p),
            w = ct.cands.find((c) => c.id === ct.res.winner);
        if (!w) return;
        const prev = holder(p, ct.post),
            last = ct.res.rounds[ct.res.rounds.length - 1],
            date = keyOf(ct.date) || nowKey();
        setHolder(p, ct.post, w);
        const t = setTerm(p, ct.post, date);
        addCohesion(p, ct.res.cohesion);
        addTension(p, w.fid, ct.res.rival, ct.res.tension);
        const post = ct.post === 'leader' ? L('leader') : postLabel(ct.post),
            row = x.posts.find((q) => q.title === post);
        if (row) {
            row.name = w.name;
            row.fid = w.fid;
        } else x.posts.unshift({ id: newId('ps'), title: post, name: w.name, fid: w.fid });
        logTo(p, {
            kind: 'elect',
            key: date,
            post: ct.post,
            title: ct.title,
            name: w.name,
            prev,
            faction: blocName(p, w.fid),
            method: ct.method,
            pct: last.rows[0].total,
            rounds: ct.res.rounds.length,
            until: t.until,
            rows: ct.res.rounds[0].rows.map((r) => ({
                name: ct.cands.find((c) => c.id === r.id)?.name || '',
                pct: r.total,
            })),
        });
        x.contest = null;
        simulate();
        refreshUI();
        toast(L('elected', { party: p.name, post, name: w.name }));
    }

    // ---------------------------------------------------------------
    // 자동 진행 (정당마다 켠다) — 임기가 끝나면 선출 · 위험한 파벌의 탈당 · 결속도와 갈등도가 천천히 보통으로
    // ---------------------------------------------------------------
    const suspended = (p, name) =>
        rec(p).dissents.some((d) => d.status === 'suspend' && d.name && d.name === name); // 당원권 정지 중에는 후보가 될 수 없다
    const postsOf = (p) => ['leader', ...floorLeaderChambers(p).map((ch) => 'floor:' + ch)];
    function mkCand(p, name) {
        const m = membersOf(p).find((q) => q.name === name),
            h = (window.HemiPeople?.people || []).find(
                (q) => q.name === name && (!q.partyId || same(q.partyId, p.id))
            ),
            f = factionsOf(p).find((q) => q.leaderName === name),
            row = rec(p).posts.find((q) => q.name === name);
        return cleanCand({
            name,
            photo: m?.o.photo || h?.photo || f?.leaderPhoto || '',
            personId: h?.id || m?.o.personId || null,
            fid: (f && f.id) || m?.fid || h?.factionId || row?.fid || '',
        });
    }
    // 임기를 정하지 않은 자리는 오늘부터 세고, 끝난 자리는 지금 맡은 사람과 파벌 대표가 겨룬다
    function autoElect(p, x, t) {
        postsOf(p).forEach((post) => {
            const who = holder(p, post),
                tm = termOf(x, post);
            if (!tm || !tm.since) {
                if (who && postRule(x, post).term) setTerm(p, post, t);
                return;
            }
            if (!tm.until || tm.until > t || x.contest) return; // 직접 준비하던 선출이 있으면 건드리지 않는다
            const names = [
                ...new Set(
                    [
                        who,
                        ...factionsOf(p)
                            .filter((f) => seatTotal(f))
                            .map((f) => f.leaderName),
                    ].filter((n) => n && !suspended(p, n) && (post === 'leader' || n !== p.leaderName))
                ),
            ].slice(0, 8);
            if (!names.length) return;
            const ct = newContest(p, post);
            ct.cands = names.map((n) => mkCand(p, n));
            autoSupport(p, ct);
            runContest(p, ct);
            applyContest(p, ct);
        });
    }
    const LEAVE_AT = 60;
    function autoMonths(p, x, months) {
        if (x.auto.leave) {
            const total = seatTotal(p),
                f = blocs(p)
                    .filter((b) => b.id && b.seats && b.seats < total / 2 && leaveRisk(p, b.id) >= LEAVE_AT)
                    .sort((a, b) => leaveRisk(p, b.id) - leaveRisk(p, a.id))[0];
            if (f && gameSession.random() < 1 - Math.pow(1 - (leaveRisk(p, f.id) - 50) / 250, months)) {
                const s = newSplit(p, f.id),
                    base = s.name.trim() || f.name;
                let n = 1;
                s.name = base;
                while (simState.parties.some((q) => q.name === s.name)) s.name = `${base} ${++n}`;
                if (splitPlan(p, s).picks.length) {
                    executeSplit(p, s, true);
                    // 강경한 쪽이 나갔으니 남은 사람들과의 갈등은 가라앉는다 (같은 파벌이 다달이 또 갈라지지 않게)
                    blocs(p)
                        .filter((b) => b.id !== f.id)
                        .forEach((b) => {
                            x.tension[tKey(b.id, f.id)] = Math.min(tensionOf(p, b.id, f.id), 20);
                        });
                    x.cohesion = Math.max(x.cohesion, 40);
                }
            }
        }
        if (x.auto.calm) {
            x.cohesion = r1(
                x.cohesion + Math.sign(65 - x.cohesion) * Math.min(Math.abs(65 - x.cohesion), months * 0.5)
            );
            Object.keys(x.tension).forEach((k) => {
                const to = k.startsWith('|') || k.endsWith('|') ? 15 : 30,
                    v = Number(x.tension[k]) || 0;
                x.tension[k] = v + Math.sign(to - v) * Math.min(Math.abs(to - v), months);
            });
        }
    }

    // ---------------------------------------------------------------
    // 당론
    // ---------------------------------------------------------------
    const billOf = (id) => simState.bills.find((b) => same(b.id, id)) || null;
    const openBills = () =>
        simState.bills.filter(
            (b) =>
                ['houseStatus', 'senateStatus', 'thirdStatus'].some(
                    (k, i) => chambers().includes(CHS[i]) && b[k] === 'pending'
                ) && b.houseStatus !== 'fail'
        );
    function autoPositions(p) {
        const out = {};
        blocs(p).forEach((b) => {
            out[b.id] = Math.round(clamp(50 + rec(p).cohesion * 0.45 - avgTension(p, b.id) * 0.4, 5, 95));
        });
        return out;
    }
    const newMotion = (p) => ({
        id: newId('mo'),
        kind: 'bill',
        billId: openBills()[0]?.id || '',
        stance: 'yea',
        binding: true,
        title: '',
        method: 'c',
        w: { m: 50, d: 30, c: 20 },
        pos: autoPositions(p),
        status: 'open',
        yes: null,
        key: null,
    });
    const motionTitle = (m) =>
        m.kind === 'bill'
            ? L('motionBill', { bill: billOf(m.billId)?.title || m.billTitle || '?', stance: L(m.stance) })
            : m.title || L('untitled');
    function motionYes(p, m) {
        return rules.motionYes(blocs(p), weightsOf(m), (b) => sharesOf(p, b), m.pos);
    }
    function decideMotion(p, m) {
        const x = own(p),
            appointed = m.method === 'appoint';
        const {
            yes: y,
            passed: ok,
            cohesion,
        } = rules.decideMotion(appointed, appointed ? 100 : motionYes(p, m), gameSession.random);
        m.status = ok ? 'passed' : 'failed';
        m.yes = y;
        m.key = nowKey();
        if (m.kind === 'bill') m.billTitle = billOf(m.billId)?.title || '';
        addCohesion(p, cohesion);
        if (ok && m.kind === 'bill' && m.billId)
            x.whip[m.billId] = { stance: m.stance, binding: !!m.binding, mid: m.id };
        logTo(p, { kind: 'motion', title: motionTitle(m), pct: y, ok, method: m.method });
        try {
            renderBulkPartyList();
        } catch (e) {
            /* 표결 화면 전 */
        }
        toast(ok ? L('motionPassed', { pct: y }) : L('motionFailed', { pct: y }));
    }
    const seatFaction = (ch, i) => String((viewState.seatMaps[ch] || [])[i]?.factionId ?? '');
    // 이 의석이 당론을 어길 확률 — 파벌이 반대할수록, 결속이 약할수록, 권고 당론일수록 높다
    function dissentChance(p, w, fid) {
        const x = rec(p),
            m = x.motions.find((item) => item.id === w.mid);
        return rules.dissentChance(m?.pos?.[fid], x.cohesion, w.binding);
    }
    function applyWhip(p, bill) {
        const w = rec(p).whip[bill.id];
        if (!w || anyVoteAnimRunning() || isParliamentSuspended()) return;
        clearVoteSortView();
        let off = 0;
        chambers().forEach((ch) =>
            arr(localState.dotCache[ch]).forEach((d, i) => {
                if (!seatOfParty(d, p) || d.partyStatus === 'banned') return;
                const dis = gameSession.random() < dissentChance(p, w, seatFaction(ch, i));
                if (dis) off++;
                simState.voteState[ch][i] = !dis
                    ? w.stance
                    : gameSession.random() < 0.3
                      ? 'abs'
                      : w.stance === 'yea'
                        ? 'nay'
                        : 'yea';
            })
        );
        redrawAll();
        updateVoteResults();
        renderBulkPartyList();
        updateConfirmButtons();
        toast(L('whipApplied', { party: p.name, stance: L(w.stance), n: off }));
    }
    // 표결이 확정되는 순간의 표를 당론과 견준다
    const origFinal = window.finalizeChamberVote;
    if (typeof origFinal === 'function')
        window.finalizeChamberVote = function (ch) {
            const bill = simState.activeBillId ? billOf(simState.activeBillId) : null,
                hits = [],
                n0 = arr(bill?.voteHistory).length;
            if (bill)
                realParties().forEach((p) => {
                    const w = D.parties[p.id]?.whip[bill.id];
                    if (!w) return;
                    const seats = seatAssignments(ch).bySeat;
                    arr(localState.dotCache[ch]).forEach((d, i) => {
                        const v = simState.voteState[ch][i];
                        if (!seatOfParty(d, p) || !v || v === 'none' || v === w.stance) return;
                        const info = seatMemberInfo(ch, i) || {};
                        hits.push([
                            p,
                            {
                                id: newId('ds'),
                                key: nowKey(),
                                billId: bill.id,
                                bill: bill.title || '',
                                ch,
                                seat: i + 1,
                                mkey: seats[i] ? `${ch}/${seats[i]}` : null,
                                name: info.name || '',
                                place: info.place || '',
                                fid: seatFaction(ch, i),
                                vote: v,
                                line: w.stance,
                                binding: w.binding,
                                status: 'pending',
                                until: null,
                            },
                        ]);
                    });
                });
            const r = origFinal.apply(this, arguments);
            if (bill && arr(bill.voteHistory).length > n0 && hits.length) {
                const by = new Map();
                hits.forEach(([p, h]) => {
                    const l = own(p).dissents;
                    l.push(h);
                    if (l.length > 500) l.splice(0, l.length - 500);
                    by.set(p, (by.get(p) || 0) + 1);
                });
                by.forEach((n, p) => addCohesion(p, -Math.min(5, (n / Math.max(1, seatTotal(p, [ch]))) * 20)));
                toast(L('dissentFound', { list: [...by].map(([p, n]) => `${p.name} ${n}`).join(' · ') }));
                render();
            }
            return r;
        };
    // 표결 탭의 일괄 투표 위에 "당론대로" 버튼
    const origBulk = window.renderBulkPartyList;
    if (typeof origBulk === 'function')
        window.renderBulkPartyList = function () {
            const r = origBulk.apply(this, arguments),
                box = document.getElementById('bulkPartyList');
            let bar = document.getElementById('ppWhipBar');
            const list = simState.activeBillId
                ? realParties().filter((p) => D.parties[p.id]?.whip[simState.activeBillId])
                : [];
            if (!box || !list.length) {
                if (bar) bar.remove();
                return r;
            }
            if (!bar) {
                bar = document.createElement('div');
                bar.id = 'ppWhipBar';
                bar.className = 'nw-row pp-whipbar';
                box.parentElement.insertBefore(bar, box);
                bar.addEventListener('click', (e) => {
                    const b = e.target.closest('[data-whip]'),
                        p = b && partyById(b.dataset.whip),
                        bill = billOf(simState.activeBillId);
                    if (p && bill) applyWhip(p, bill);
                });
            }
            HemiGameUI.surface(
                bar,
                <>
                    <span className={'nw-dim'}>{HemiGameUI.content(E('whipBar'))}</span>
                    {list.map((p) => {
                        const w = D.parties[p.id].whip[simState.activeBillId];
                        return (
                            <button type={'button'} className={'nw-btn'} data-whip={p.id}>
                                {p.name}
                                {' · '}
                                {HemiGameUI.content(E(w.stance))}
                            </button>
                        );
                    })}
                </>
            );
            return r;
        };

    // ---------------------------------------------------------------
    // 징계
    // ---------------------------------------------------------------
    const findMember = (p, mkey) => (mkey ? membersOf(p).find((m) => m.key === mkey) || null : null);
    function toIndependent(p, m) {
        const f = factionsOf(p).find((x) => same(x.id, m.fid)),
            k = seatKeyFor(m.ch),
            had = simState.parties.some((x) => x.ideologyId === indId());
        const ind = getIndependentParty();
        if (!had)
            CHS.forEach((ch) => {
                ind[seatKeyFor(ch)] = 0;
            });
        if (simState.ideologies.find((i) => i.id === indId())?.disabled) setIndependentEnabled(true);
        ind[inKeyFor(m.ch)] = true;
        if (f) f[k] = Math.max(0, (f[k] || 0) - 1);
        if (m.kind === 'district') updateDistrictMemberParty(m.ch, m.id, ind.id);
        else updateListMemberParty(m.ch, p.id, m.id, ind.id);
        const h = (window.HemiPeople?.people || []).find((x) => x.id === m.o.personId);
        if (h) {
            h.partyId = null;
            h.factionId = null;
        }
    }
    function readmit(p, d) {
        const target = actions.readmission(simState, p, d);
        if (!target) {
            showCustomAlert(L('memberGone'));
            return;
        }
        change(p, { kind: 'discipline', id: d.id, what: 'back' });
        const people = window.HemiPeople?.people || [];
        const matches = people.filter((h) =>
            target.member.personId != null
                ? same(h.id, target.member.personId)
                : h.partyId == null && h.name && h.name === d.name
        );
        if (matches.length === 1) {
            matches[0].partyId = p.id;
            matches[0].factionId = factionsOf(p).find((f) => same(f.id, d.fid))?.id ?? null;
        }
        logTo(p, { kind: 'back', name: d.name || d.place });
        simulate();
        refreshUI();
        done();
    }
    function discipline(p, d, what) {
        if (what === 'back') {
            readmit(p, d);
            return;
        }
        if (what === 'expel') {
            const m = findMember(p, d.mkey);
            if (!m) {
                showCustomAlert(L('memberGone'));
                return;
            }
            showCustomConfirm(L('expelAsk', { name: d.name || d.place, party: p.name }), () => {
                toIndependent(p, m);
                change(p, { kind: 'discipline', id: d.id, what, memberId: m.id });
                logTo(p, { kind: 'expel', name: d.name || d.place, title: d.bill });
                done();
            });
            return;
        }
        const date = nowKey();
        change(p, {
            kind: 'discipline',
            id: d.id,
            what,
            until: what === 'suspend' && date ? addMonths(date, 6) : null,
        });
        if (what !== 'none') logTo(p, { kind: what, name: d.name || d.place, title: d.bill, until: d.until });
        done();
    }

    // ---------------------------------------------------------------
    // 집단 탈당 · 분당
    // ---------------------------------------------------------------
    function newSplit(p, fid) {
        const f = factionsOf(p).find((x) => same(x.id, fid));
        return {
            pid: p.id,
            fids: f ? [String(f.id)] : [],
            follow: 80,
            add: [],
            drop: [],
            mode: 'new',
            name: f ? f.name : '',
            abbr: '',
            color: f && !f.usePartyColor ? f.color : '#8e6bd6',
            ideologyId: (f && f.ideologyId) || p.ideologyId,
            leader: (f && f.leaderName) || '',
            joinId: '',
            share: null,
            mshare: null,
            fshare: null,
            keep: true,
            coalition: false,
        };
    }
    function splitPicks(p, s) {
        const all = membersOf(p),
            fill = filledFactions(p),
            on = new Set();
        chambers().forEach((ch) =>
            s.fids.forEach((fid) => {
                const pool = all.filter((m) => m.ch === ch && fill[m.key] === fid);
                pool.slice(0, Math.round((pool.length * s.follow) / 100)).forEach((m) => on.add(m.key));
            })
        );
        s.add.forEach((k) => on.add(k));
        s.drop.forEach((k) => on.delete(k));
        return all.filter((m) => on.has(m.key)).map((m) => ({ ...m, eff: fill[m.key] }));
    }
    function splitPlan(p, s) {
        return rules.splitPlan(splitPicks(p, s), s, sharesOf(p, 'm'), seatTotal(p));
    }
    function splitError(p, s, plan) {
        if (!plan.picks.length && !s.fids.length) return L('errPick');
        if (s.mode === 'ind') return plan.picks.length ? '' : L('errPick');
        if (s.mode === 'new')
            return !s.name.trim()
                ? L('errName')
                : simState.parties.some((x) => x.name === s.name.trim())
                  ? L('errDup', { name: s.name.trim() })
                  : '';
        return partyById(s.joinId) && !same(s.joinId, p.id) ? '' : L('errJoin');
    }
    const refOf = (p) => ({ id: p.id, name: p.name, color: p.color });
    // 지지율 · 성향에서 from의 x(0~1)만큼 to로
    function moveSupport(from, to, x) {
        actions.moveSupport(
            {
                prob: simState.elecStore,
                regionVoteStore: simState.regionVoteStore,
                regionTendency: simState.regionTendency,
                svgTendency: simState.districtSvgTendency,
                tendencyData: simState.tendencyData,
            },
            from.id,
            to.id,
            x
        );
        const migrant = window.HemiPeople?.opinion?.migrant;
        if (migrant) actions.moveSupport(migrant, from.id, to.id, x);
    }
    function transferSplit(p, to, s, plan) {
        const keep = s.keep && (s.mode === 'join' || s.fids.length > 1);
        const factionIds = {};
        const picks = plan.picks.map(({ ch, kind, id, eff }) => {
            if (keep && eff && !factionIds[eff] && factionsOf(to).some((f) => same(f.id, eff)))
                factionIds[eff] = newId('f');
            return { ch, kind, id, eff };
        });
        change(p, {
            kind: 'split',
            to: to.id,
            found: s.mode === 'new' ? to : undefined,
            destination: rec(to),
            mshare: plan.mshare,
            fshare: plan.fshare,
            joinCoalition: s.coalition,
            picks,
            keep,
            factionIds,
        });
        const people = window.HemiPeople?.people || [];
        for (const { o } of plan.picks) {
            const h = o.personId && people.find((x) => x.id === o.personId);
            if (h) {
                h.partyId = to.id;
                h.factionId = o.factionId;
            }
        }
        moveSupport(p, to, plan.share / 100);
    }
    function executeSplit(p, s, quiet) {
        // quiet: 자동 진행 — 보던 화면을 바꾸지 않는다
        const plan = splitPlan(p, s),
            err = splitError(p, s, plan);
        if (err) {
            if (!quiet) showCustomAlert(err);
            return;
        }
        try {
            window.HemiPeople?.swapOut?.();
        } catch (e) {
            /* 이민자 성향 화면이 아님 */
        }
        const x = own(p),
            seats = plan.picks.length,
            names = s.fids.map((f) => blocName(p, f)),
            before = refOf(p),
            key = nowKey();
        if (s.mode === 'ind') {
            // 하나를 옮기면 비례 명단이 다시 맞춰지므로 매번 새로 찾는다
            plan.picks.forEach((m) => {
                const cur = findMember(p, m.key);
                if (cur) toIndependent(p, { ...cur, fid: m.eff });
            });
            change(p, { kind: 'depart', share: plan.mshare });
            change(p, { kind: 'cleanup', fids: s.fids });
            logTo(p, { kind: 'left', title: names.join(', '), seats });
            D.genealogy.push({
                id: newId('g'),
                kind: 'leave',
                key,
                from: [before],
                to: [refOf(p), { id: null, name: L('independents'), color: '#999' }],
                seats,
                note: names.join(', '),
            });
        } else {
            let to = s.mode === 'join' ? partyById(s.joinId) : null;
            const f0 = s.fids.length === 1 ? factionsOf(p).find((f) => same(f.id, s.fids[0])) : null;
            if (!to) {
                to = {
                    id: Date.now(),
                    name: s.name.trim(),
                    abbr: s.abbr.trim(),
                    color: s.color,
                    ideologyId: (
                        simState.ideologies.find((i) => same(i.id, s.ideologyId)) || {
                            id: isNaN(s.ideologyId) ? s.ideologyId : Number(s.ideologyId),
                        }
                    ).id,
                    seatsHouse: 0,
                    seatsSenate: 0,
                    seatsThird: 0,
                    inHouse: !!p.inHouse,
                    inSenate: !!p.inSenate,
                    inThird: !!p.inThird,
                    isRuling: false,
                    leaderName: s.leader.trim(),
                    leaderPhoto: f0 && f0.leaderName === s.leader.trim() ? f0.leaderPhoto || '' : '',
                    logoPhoto: f0 ? f0.logoPhoto || '' : '',
                    showLogoInStats: false,
                    hideStatsPhoto: false,
                    description: '',
                    factions: [],
                };
            }
            const mm = Math.round((x.members * plan.mshare) / 100);
            transferSplit(p, to, s, plan);
            to = partyById(to.id);
            if (s.mode === 'new' && to.leaderName) setTerm(to, 'leader', key);
            change(p, { kind: 'cleanup', fids: s.fids });
            const e = { title: names.join(', '), seats, members: mm };
            logTo(p, { ...e, kind: 'splitOut', name: to.name });
            logTo(to, { ...e, kind: s.mode === 'new' ? 'founded' : 'joined', name: p.name });
            D.genealogy.push({
                id: newId('g'),
                kind: s.mode === 'new' ? 'split' : 'join',
                key,
                from: s.mode === 'new' ? [before] : [before, refOf(to)],
                to: [refOf(p), refOf(to)],
                seats,
                note: names.join(', '),
            });
        }
        if (!quiet) {
            ui.split = null;
            ui.view = 'history';
        } else if (ui.split && same(ui.split.pid, p.id)) ui.split = null;
        syncListMembers();
        simulate();
        refreshUI();
        done();
        toast(
            L(quiet ? 'autoLeft' : 'splitDone', {
                party: before.name,
                n: seats,
                name: s.name,
                faction: names.join(', '),
            })
        );
    }
    // 의회 › 정당의 파벌 "분당" 버튼도 이 화면으로
    window.splitFaction = function (pid, fid) {
        const p = partyById(pid);
        if (!p) return;
        ui.pid = p.id;
        ui.view = 'split';
        ui.split = newSplit(p, fid);
        switchSubTab('setup', 'partypol');
    };

    // ---- 합당과 잇기 ----
    const origMerge = window.mergePartiesInto;
    if (typeof origMerge === 'function')
        window.mergePartiesInto = function (target, sources, keep, isNew) {
            const from = [...(isNew ? [] : [refOf(target)]), ...sources.map(refOf)],
                seats = sources.reduce((s, p) => s + seatTotal(p), 0),
                recs = sources.map((p) => [p, rec(p)]),
                had = !!D.parties[target.id];
            const r = origMerge.apply(this, arguments);
            if (!sources.length) return r;
            const y = own(target);
            if (isNew && !had) {
                y.members = 0;
                y.funds = 0;
            }
            recs.forEach(([p, x]) => {
                y.members += x.members;
                y.funds += x.funds;
                delete D.parties[p.id];
            });
            y.cohesion = r1(clamp(y.cohesion - 5)); // 합친 직후에는 손발이 덜 맞는다
            logTo(target, { kind: 'merged', title: sources.map((p) => p.name).join(', '), seats });
            D.genealogy.push({
                id: newId('g'),
                kind: isNew ? 'mergeNew' : 'absorb',
                key: nowKey(),
                from,
                to: [refOf(target)],
                seats,
                note: '',
            });
            return r;
        };
    const origMove = window.moveFactionsToParty;
    if (typeof origMove === 'function')
        window.moveFactionsToParty = function (src, facs, target) {
            const x = own(src),
                sm = sharesOf(src, 'm'),
                part = facs.reduce((s, f) => s + (sm[f.id] || 0), 0),
                seats = facs.reduce((s, f) => s + seatTotal(f), 0),
                names = facs.map((f) => f.name).join(', '),
                from = [refOf(src), refOf(target)];
            const r = origMove.apply(this, arguments),
                y = own(target),
                mm = Math.round((x.members * part) / 100);
            x.members -= mm;
            y.members += mm;
            logTo(src, { kind: 'splitOut', name: target.name, title: names, seats, members: mm });
            logTo(target, { kind: 'joined', name: src.name, title: names, seats, members: mm });
            D.genealogy.push({
                id: newId('g'),
                kind: 'join',
                key: nowKey(),
                from,
                to: [refOf(src), refOf(target)],
                seats,
                note: names,
            });
            return r;
        };

    // ---------------------------------------------------------------
    // 화면
    // ---------------------------------------------------------------
    const VIEWS = ['overview', 'factions', 'contest', 'line', 'discipline', 'split', 'history'];
    const cur = () => {
        const l = realParties();
        return l.find((p) => same(p.id, ui.pid)) || l.find((p) => p.isRuling) || l[0] || null;
    };
    const host = () => document.getElementById('contentPartypol');
    const opt = (v, l, c) => (
        <option
            {...HemiGameUI.fields('option', { value: esc(v), ...HemiGameUI.props(same(v, c) ? 'selected' : '') })}
        >
            {l}
        </option>
    );
    const inNum = (path, v, a, b, step, label) => (
        <input
            className={'nw-in nw-num'}
            type={'number'}
            min={HemiGameUI.label(a)}
            max={HemiGameUI.label(b)}
            step={HemiGameUI.label(step || 1)}
            defaultValue={HemiGameUI.label(v)}
            data-set={HemiGameUI.label(path)}
            aria-label={label || ''}
        />
    );
    const inTxt = (path, v, ph, extra) => (
        <input
            {...HemiGameUI.fields('input', {
                class: 'nw-in nw-grow',
                type: 'text',
                value: esc(v),
                placeholder: esc(ph || ''),
                'data-set': path,
                'aria-label': esc(ph || ''),
                ...HemiGameUI.props(extra || ''),
            })}
        />
    );
    const check = (path, v, label) => (
        <label className={'nw-check'}>
            <input
                {...HemiGameUI.fields('input', {
                    type: 'checkbox',
                    'data-set': path,
                    ...HemiGameUI.props(v ? 'checked' : ''),
                })}
            />{' '}
            {label}
        </label>
    );
    const slide = (path, label, v, hint) => (
        <div className={'pp-slide'}>
            <span className={'nw-lab'}>{label}</span>
            <input
                type={'range'}
                min={'0'}
                max={'100'}
                defaultValue={HemiGameUI.label(v)}
                data-set={HemiGameUI.label(path)}
                aria-label={label}
            />
            <output>{HemiGameUI.content(v)}</output>
            {hint ? <small className={'nw-dim'}>{hint}</small> : ''}
        </div>
    );
    const btn = (a, label, cls, v) => (
        <button
            {...HemiGameUI.fields('button', {
                type: 'button',
                class: 'nw-btn ' + (cls || ''),
                'data-a': a,
                ...HemiGameUI.props(v != null ? `data-v="${esc(v)}"` : ''),
            })}
        >
            {label}
        </button>
    );
    const sec = (label, body) => (
        <>
            <div className={'nw-sec'}>{label}</div>
            {HemiGameUI.content(body)}
        </>
    );
    const dot = (c) => <i className={'pp-dot'} style={HemiGameUI.style('background:' + esc(c))}></i>;
    const bar = (parts, label) => (
        <div
            className={'pp-bar'}
            role={'img'}
            aria-label={label + ' ' + parts.map((x) => `${x.name} ${r1(x.v)}%`).join(', ')}
        >
            {parts
                .filter((x) => x.v > 0)
                .map((x) => (
                    <i
                        style={HemiGameUI.style('width:' + x.v + '%;background:' + esc(x.color))}
                        title={HemiGameUI.label(esc(x.name) + ' ' + r1(x.v) + '%')}
                    ></i>
                ))}
        </div>
    );
    const methodSel = (path, o, noAppoint) => (
        <>
            {HemiGameUI.content(
                <select
                    className={'nw-in'}
                    data-set={HemiGameUI.label(path + '/method')}
                    aria-label={HemiGameUI.label(E('method'))}
                >
                    {HemiGameUI.content(
                        HemiGameUI.joinViews(
                            Object.keys(METHODS)
                                .filter((k) => !(noAppoint && k === 'appoint'))
                                .map((k) => opt(k, L('by_' + k), o.method)),
                            ''
                        )
                    )}
                </select>
            )}
            {HemiGameUI.content(
                o.method === 'mixed' ? (
                    <span className={'nw-row pp-w'}>
                        {BODIES.map((b) => (
                            <label>
                                {HemiGameUI.content(E('body_' + b))}{' '}
                                {inNum(`${path}/w/${b}`, o.w[b], 0, 100, 1, L('body_' + b))}%
                            </label>
                        ))}
                    </span>
                ) : (
                    ''
                )
            )}
        </>
    );
    const facSel = (path, p, v) => (
        <select className={'nw-in'} data-set={HemiGameUI.label(path)} aria-label={HemiGameUI.label(E('faction'))}>
            {HemiGameUI.content(
                HemiGameUI.joinViews(
                    blocs(p).map((b) => opt(b.id, b.name, v || '')),
                    ''
                )
            )}
        </select>
    );
    const money = (n) => Math.round(n).toLocaleString();

    const NEWS = ['elect', 'motion', 'expel', 'splitOut', 'left', 'founded', 'merged']; // 기사로 쓸 만한 기록
    const histLine = (p, e) => {
        const v = {
            name: e.name || '',
            prev: e.prev || L('vacant'),
            post: e.post ? postLabel(e.post) : '',
            title: e.title || '',
            pct: e.pct ?? '',
            seats: e.seats ?? '',
            faction: e.faction || '',
            members: money(e.members || 0),
            ok: e.ok ? L('passed') : L('failed'),
        };
        return e.kind === 'note' ? [e.title, e.name].filter(Boolean).join(' — ') : L('h_' + e.kind, v);
    };
    const V = {
        overview(p, x) {
            const inc = income(x),
                net = inc - x.spend;
            const post = (k) => {
                const t = termOf(x, k),
                    over = t && t.until && nowKey() && t.until <= nowKey(),
                    who = holder(p, k);
                return (
                    <div className={'pp-post'}>
                        <b>{postLabel(k)}</b>
                        <span>
                            {who ? esc(who) : <span className={'nw-dim'}>{HemiGameUI.content(E('vacant'))}</span>}
                        </span>
                        <small className={'nw-dim'}>
                            {HemiGameUI.content(
                                t && t.since
                                    ? esc(
                                          L('termText', {
                                              from: labelOf(t.since),
                                              to: t.until ? labelOf(t.until) : L('noLimit'),
                                          })
                                      )
                                    : E('termNone')
                            )}
                        </small>
                        {over ? (
                            <span className={'pp-badge bad'}>{HemiGameUI.content(E('termOverBadge'))}</span>
                        ) : (
                            ''
                        )}
                        {'\n                    '}
                        <span className={'nw-row'}>
                            {btn('contest', L('openContest'), '', k)}
                            {who ? (
                                <>
                                    {HemiGameUI.content(btn('term', L('startTerm'), '', k))}
                                    {HemiGameUI.content(btn('resign', L('resign'), 'nw-danger', k))}
                                </>
                            ) : (
                                ''
                            )}
                        </span>
                    </div>
                );
            };
            const chs = floorLeaderChambers(p);
            return (
                <>
                    {HemiGameUI.content(
                        sec(
                            L('secMembers'),
                            <>
                                <div className={'pp-grid'}>
                                    {'\n                    '}
                                    <label>
                                        {HemiGameUI.content(E('members'))}
                                        {inNum('r/members', x.members, 0, BIG, 100, L('members'))}
                                    </label>
                                    <label>
                                        {HemiGameUI.content(E('dues'))}
                                        {inNum('r/dues', x.dues, 0, BIG, 100, L('dues'))}
                                    </label>
                                    {'\n                    '}
                                    <label>
                                        {HemiGameUI.content(E('payRate'))}
                                        {inNum('r/payRate', x.payRate, 0, 100, 1, L('payRate'))}
                                    </label>
                                    <label>
                                        {HemiGameUI.content(E('spend'))}
                                        {inNum('r/spend', x.spend, 0, BIG, 100, L('spend'))}
                                    </label>
                                    <label>
                                        {HemiGameUI.content(E('funds'))}
                                        {inNum('r/funds', x.funds, -BIG, BIG, 100, L('funds'))}
                                    </label>
                                </div>
                                {'\n                    '}
                                <div className={'nw-dim'}>
                                    {HemiGameUI.content(
                                        E('incomeText', {
                                            income: money(inc),
                                            net: (net > 0 ? '+' : '') + money(net),
                                        })
                                    )}
                                </div>
                            </>
                        )
                    )}
                    {HemiGameUI.content(slide('r/org', L('org'), x.org, L('orgHint', { pct: turnoutOf(x) })))}
                    {HemiGameUI.content(slide('r/cohesion', L('cohesion'), x.cohesion, L('cohesionHint')))}
                    {HemiGameUI.content(
                        sec(
                            L('secPosts'),
                            <>
                                {HemiGameUI.content(post('leader'))}
                                {HemiGameUI.content(
                                    HemiGameUI.joinViews(
                                        chs.map((ch) => post('floor:' + ch)),
                                        ''
                                    )
                                )}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        sec(
                            L('secRules'),
                            <>
                                <div className={'pp-rule'}>
                                    <b>{HemiGameUI.content(E('leader'))}</b>
                                    {methodSel('r/leader', x.leader, true)}
                                    <label>
                                        {HemiGameUI.content(E('termMonths'))}{' '}
                                        {inNum('r/leader/term', x.leader.term, 0, 600, 1, L('termMonths'))}
                                    </label>
                                </div>
                                {'\n                    '}
                                <div className={'pp-rule'}>
                                    <b>{HemiGameUI.content(E('floor'))}</b>
                                    {methodSel('r/floor', x.floor, true)}
                                    <label>
                                        {HemiGameUI.content(E('termMonths'))}{' '}
                                        {inNum('r/floor/term', x.floor.term, 0, 600, 1, L('termMonths'))}
                                    </label>
                                </div>
                                <div className={'nw-dim'}>{HemiGameUI.content(E('termHint'))}</div>
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        sec(
                            L('secAuto'),
                            <>
                                {['elect', 'leave', 'calm'].map((k) => (
                                    <div>{check('r/auto/' + k, x.auto[k], L('auto_' + k))}</div>
                                ))}
                                <div className={'nw-dim'}>{HemiGameUI.content(E('autoHint'))}</div>
                                <div className={'nw-row'}>{btn('autoAll', L('autoAll'))}</div>
                            </>
                        )
                    )}
                </>
            );
        },
        factions(p, x) {
            const bs = blocs(p),
                fs = factionsOf(p);
            if (!fs.length)
                return (
                    <div className={'nw-empty'}>
                        {HemiGameUI.content(E('noFactions'))}
                        <br />
                        {btn('addFaction', L('addFaction'), 'nw-primary')}
                    </div>
                );
            const sh = Object.fromEntries(BODIES.map((b) => [b, sharesOf(p, b)])),
                parts = (b) => bs.map((q) => ({ name: q.name, color: q.color, v: sh[b][q.id] }));
            const posts = x.posts,
                pt = bs.map((b) => ({
                    name: b.name,
                    color: b.color,
                    v: posts.length
                        ? (posts.filter((q) => (q.fid || '') === b.id).length / posts.length) * 100
                        : 0,
                }));
            const pairs = [];
            bs.forEach((a, i) =>
                bs.slice(i + 1).forEach((b) => {
                    if (b.id || b.seats) pairs.push([a, b]);
                })
            );
            const all = membersOf(p),
                q = ui.q.trim().toLowerCase(),
                hit = all.filter((m) => !q || `${m.name} ${m.place}`.toLowerCase().includes(q));
            const counted = fs.every((f) =>
                chambers().every(
                    (ch) => (f[seatKeyFor(ch)] || 0) === all.filter((m) => m.ch === ch && same(m.fid, f.id)).length
                )
            );
            return (
                <>
                    {HemiGameUI.content(
                        sec(
                            L('secShares'),
                            <>
                                <table className={'pp-table'}>
                                    <thead>
                                        <tr>
                                            <th>{HemiGameUI.content(E('faction'))}</th>
                                            <th>
                                                {HemiGameUI.content(E('body_m'))}
                                                {' %'}
                                            </th>
                                            <th>
                                                {HemiGameUI.content(E('body_d'))}
                                                {' %'}
                                            </th>
                                            <th>{HemiGameUI.content(E('legislators'))}</th>
                                            <th>{HemiGameUI.content(E('risk'))}</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {'\n                    '}
                                        {bs.map((b) => {
                                            const k = b.id ? leaveRisk(p, b.id) : null;
                                            return (
                                                <tr>
                                                    <td>
                                                        {dot(b.color)}
                                                        {b.name}
                                                    </td>
                                                    {['m', 'd'].map((c) => (
                                                        <td>
                                                            {b.id
                                                                ? inNum(
                                                                      `r/shares/${c}/${b.id}`,
                                                                      r1(sh[c][b.id]),
                                                                      0,
                                                                      100,
                                                                      0.1,
                                                                      `${b.name} ${L('body_' + c)}`
                                                                  )
                                                                : r1(sh[c][''])}
                                                        </td>
                                                    ))}
                                                    <td>{HemiGameUI.content(b.seats)}</td>
                                                    <td>
                                                        {k == null ? (
                                                            '–'
                                                        ) : (
                                                            <>
                                                                <span
                                                                    className={HemiGameUI.label(
                                                                        'pp-badge ' + riskClass(k)
                                                                    )}
                                                                >
                                                                    {HemiGameUI.content(k)} {riskLabel(k)}
                                                                </span>
                                                                {btn('splitFrom', L('breakaway'), '', b.id)}
                                                            </>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                                {'\n                    '}
                                {BODIES.map((b) => (
                                    <div className={'pp-barrow'}>
                                        <span>{HemiGameUI.content(E('body_' + b))}</span>
                                        {bar(parts(b), L('body_' + b))}
                                    </div>
                                ))}
                                <div className={'nw-dim'}>{HemiGameUI.content(E('sharesHint'))}</div>
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        sec(
                            L('secBoard'),
                            <>
                                {HemiGameUI.content(
                                    posts.length ? (
                                        <div className={'pp-barrow'}>
                                            <span>{HemiGameUI.content(E('board'))}</span>
                                            {bar(pt, L('board'))}
                                        </div>
                                    ) : (
                                        ''
                                    )
                                )}
                                {HemiGameUI.content(
                                    posts.map((o, i) => (
                                        <div className={'nw-row'}>
                                            {inTxt(`r/posts/${i}/title`, o.title, L('postTitle'))}
                                            {inTxt(`r/posts/${i}/name`, o.name, L('name'), 'list="ppNames"')}
                                            {facSel(`r/posts/${i}/fid`, p, o.fid)}
                                            <button
                                                data-ic={''}
                                                type={'button'}
                                                className={'nw-x'}
                                                data-a={'delPost'}
                                                data-v={HemiGameUI.label(i)}
                                                aria-label={HemiGameUI.label(E('remove'))}
                                            >
                                                ✕
                                            </button>
                                        </div>
                                    ))
                                )}
                                {HemiGameUI.content(btn('addPost', L('addPost')))}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        sec(
                            L('secTension'),
                            <>
                                {HemiGameUI.content(
                                    HemiGameUI.joinViews(
                                        pairs.map(([a, b]) =>
                                            slide(
                                                `t/${tKey(a.id, b.id)}`,
                                                `${a.name} ↔ ${b.name}`,
                                                tensionOf(p, a.id, b.id)
                                            )
                                        ),
                                        ''
                                    )
                                )}
                                {HemiGameUI.content(
                                    <div className={'nw-dim'}>{HemiGameUI.content(E('tensionHint'))}</div>
                                )}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        sec(
                            L('secMemberFac'),
                            <>
                                <div className={'nw-row'}>
                                    {inTxt('u/q', ui.q, L('findMember'))}
                                    {counted ? '' : btn('fillFac', L('fillFac'))}
                                </div>
                                {counted ? (
                                    ''
                                ) : (
                                    <div className={'nw-dim'}>{HemiGameUI.content(E('fillHint'))}</div>
                                )}
                                {'\n                    '}
                                <div className={'pp-members'}>
                                    {hit.slice(0, 60).map((m) => (
                                        <div className={'nw-row'}>
                                            <span className={'nw-grow'}>
                                                {m.name || L('unnamed')}{' '}
                                                <small className={'nw-dim'}>{m.place}</small>
                                            </span>
                                            <select
                                                className={'nw-in'}
                                                data-fac={m.key}
                                                aria-label={(m.name || m.place) + ' ' + L('faction')}
                                            >
                                                {HemiGameUI.content(
                                                    HemiGameUI.joinViews(
                                                        bs.map((b) => opt(b.id, b.name, m.fid)),
                                                        ''
                                                    )
                                                )}
                                            </select>
                                        </div>
                                    ))}
                                </div>
                                {hit.length > 60 ? (
                                    <div className={'nw-dim'}>
                                        {HemiGameUI.content(E('more', { n: hit.length - 60 }))}
                                    </div>
                                ) : (
                                    ''
                                )}
                            </>
                        )
                    )}
                </>
            );
        },
        contest(p, x) {
            const ct = x.contest;
            if (!ct)
                return (
                    <div className={'nw-empty'}>
                        {HemiGameUI.content(E('noContest'))}
                        <br />
                        <br />
                        <span className={'nw-row pp-center'}>
                            {HemiGameUI.content(
                                HemiGameUI.joinViews(
                                    ['leader', ...floorLeaderChambers(p).map((ch) => 'floor:' + ch)].map((k) =>
                                        btn(
                                            'contest',
                                            L('contestFor', { post: postLabel(k) }),
                                            k === 'leader' ? 'nw-primary' : '',
                                            k
                                        )
                                    ),
                                    ''
                                )
                            )}
                        </span>
                    </div>
                );
            const w = weightsOf(ct),
                use = BODIES.filter((b) => w[b] > 0),
                nm = (id) => ct.cands.find((c) => c.id === id) || {};
            const res =
                ct.res &&
                ct.res.rounds.map((rd, i) => (
                    <div className={'pp-round'}>
                        <b>
                            {HemiGameUI.content(
                                ct.res.rounds.length > 1 ? E(i ? 'round2' : 'round1') : E('result')
                            )}
                        </b>{' '}
                        <small className={'nw-dim'}>
                            {HemiGameUI.content(w.m ? E('turnout', { pct: rd.turnout }) : '')}
                        </small>
                        {rd.rows.map((r) => {
                            const c = nm(r.id),
                                b = blocs(p).find((q) => q.id === c.fid);
                            return (
                                <div
                                    className={HemiGameUI.label(
                                        'pp-res ' +
                                            (i === ct.res.rounds.length - 1 && r.id === ct.res.winner ? 'win' : '')
                                    )}
                                >
                                    <span>
                                        {dot(b ? b.color : '#888')}
                                        {c.name}
                                    </span>
                                    <span className={'pp-meter'}>
                                        <i
                                            style={HemiGameUI.style(
                                                'width:' + r.total + '%;background:' + esc(b ? b.color : '#888')
                                            )}
                                        ></i>
                                    </span>
                                    <b>{HemiGameUI.content(r.total)}%</b>
                                    <small className={'nw-dim'}>
                                        {HemiGameUI.content(
                                            use.length > 1
                                                ? use.map((k) => `${E('body_' + k)} ${r[k]}`).join(' · ')
                                                : ''
                                        )}
                                    </small>
                                </div>
                            );
                        })}
                    </div>
                ));
            return (
                <>
                    {HemiGameUI.content(
                        <>
                            {HemiGameUI.content(
                                <>
                                    {HemiGameUI.content(
                                        sec(
                                            postLabel(ct.post),
                                            <>
                                                <div className={'nw-row'}>
                                                    {inTxt('c/title', ct.title, L('contestTitle'))}
                                                    <input
                                                        className={'nw-in'}
                                                        type={'text'}
                                                        defaultValue={ct.date}
                                                        placeholder={strOf(nowKey()) || 'YYYY-MM-DD'}
                                                        data-set={'c/date'}
                                                        aria-label={HemiGameUI.label(E('date'))}
                                                    />
                                                </div>
                                                {'\n                    '}
                                                <div className={'pp-rule'}>
                                                    {methodSel('c', ct, true)}
                                                    {check('c/runoff', ct.runoff, L('runoff'))}
                                                    {check('c/noise', ct.noise, L('noise'))}
                                                </div>
                                            </>
                                        )
                                    )}
                                    {HemiGameUI.content(
                                        sec(
                                            L('secCands'),
                                            <>
                                                {ct.cands.length ? (
                                                    <table className={'pp-table'}>
                                                        <thead>
                                                            <tr>
                                                                <th>{HemiGameUI.content(E('name'))}</th>
                                                                <th>{HemiGameUI.content(E('faction'))}</th>
                                                                {use.map((b) => (
                                                                    <th>
                                                                        {HemiGameUI.content(E('body_' + b))}
                                                                        {' %'}
                                                                    </th>
                                                                ))}
                                                                <th></th>
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {ct.cands.map((c, i) => (
                                                                <tr>
                                                                    <td>{c.name}</td>
                                                                    <td>{facSel(`c/cands/${i}/fid`, p, c.fid)}</td>
                                                                    {use.map((b) => (
                                                                        <td>
                                                                            {inNum(
                                                                                `c/cands/${i}/${b}`,
                                                                                c[b],
                                                                                0,
                                                                                100,
                                                                                0.1,
                                                                                `${c.name} ${L('body_' + b)}`
                                                                            )}
                                                                        </td>
                                                                    ))}
                                                                    <td>
                                                                        <button
                                                                            data-ic={''}
                                                                            type={'button'}
                                                                            className={'nw-x'}
                                                                            data-a={'delCand'}
                                                                            data-v={HemiGameUI.label(i)}
                                                                            aria-label={HemiGameUI.label(
                                                                                E('remove')
                                                                            )}
                                                                        >
                                                                            ✕
                                                                        </button>
                                                                    </td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                ) : (
                                                    ''
                                                )}
                                                {'\n                    '}
                                                <div className={'nw-row'}>
                                                    <input
                                                        {...HemiGameUI.fields('input', {
                                                            class: 'nw-in nw-grow',
                                                            type: 'text',
                                                            id: 'ppCand',
                                                            list: 'ppNames',
                                                            placeholder: E('candPh'),
                                                            'aria-label': E('candPh'),
                                                        })}
                                                    />
                                                    {btn('addCand', L('addCand'))}
                                                </div>
                                                {factionsOf(p).length ? (
                                                    ''
                                                ) : (
                                                    <div className={'nw-dim'}>
                                                        {HemiGameUI.content(E('candNoFac'))}
                                                    </div>
                                                )}
                                                <div className={'nw-dim'}>{HemiGameUI.content(E('candHint'))}</div>
                                            </>
                                        )
                                    )}
                                </>
                            )}
                            {HemiGameUI.content(
                                <div className={'nw-row'}>
                                    {ct.cands.length > 1 ? btn('autoCand', L('autoCand')) : ''}
                                    {ct.cands.length
                                        ? btn('runContest', ct.res ? L('rerun') : L('run'), 'nw-primary')
                                        : ''}
                                    {btn('dropContest', L('dropContest'), 'nw-danger')}
                                </div>
                            )}
                        </>
                    )}
                    {HemiGameUI.content(
                        res
                            ? sec(
                                  L('result'),
                                  <>
                                      {HemiGameUI.content(res)}
                                      {HemiGameUI.content(
                                          <>
                                              <div className={'nw-dim'}>
                                                  {HemiGameUI.content(
                                                      E('resEffect', {
                                                          cohesion:
                                                              (ct.res.cohesion > 0 ? '+' : '') + ct.res.cohesion,
                                                          tension: ct.res.tension,
                                                      })
                                                  )}
                                              </div>
                                              <div className={'nw-row'}>
                                                  {btn(
                                                      'applyContest',
                                                      L('applyContest', {
                                                          name: nm(ct.res.winner).name || '',
                                                          post: postLabel(ct.post),
                                                      }),
                                                      'nw-primary'
                                                  )}
                                              </div>
                                          </>
                                      )}
                                  </>
                              )
                            : ''
                    )}
                </>
            );
        },
        line(p, x) {
            const open = x.motions.filter((m) => m.status === 'open'),
                closed = x.motions.filter((m) => m.status !== 'open').reverse(),
                ob = openBills();
            const form = (m) => {
                const i = x.motions.indexOf(m),
                    path = `r/motions/${i}`,
                    y = m.method === 'appoint' ? null : r1(motionYes(p, m));
                return (
                    <div className={'pp-card'}>
                        <div className={'nw-row'}>
                            <select
                                className={'nw-in'}
                                data-set={HemiGameUI.label(path + '/kind')}
                                aria-label={HemiGameUI.label(E('kind'))}
                            >
                                {opt('bill', L('kindBill'), m.kind)}
                                {opt('policy', L('kindPolicy'), m.kind)}
                            </select>
                            {'\n                    '}
                            {m.kind === 'bill' ? (
                                <>
                                    <select
                                        className={'nw-in nw-grow'}
                                        data-set={HemiGameUI.label(path + '/billId')}
                                        aria-label={HemiGameUI.label(E('bill'))}
                                    >
                                        {HemiGameUI.content(
                                            HemiGameUI.joinViews(
                                                ob.map((b) => opt(b.id, b.title || L('untitled'), m.billId)),
                                                ''
                                            ) || opt('', L('noBill'), '')
                                        )}
                                    </select>
                                    <select
                                        className={'nw-in'}
                                        data-set={HemiGameUI.label(path + '/stance')}
                                        aria-label={HemiGameUI.label(E('stance'))}
                                    >
                                        {opt('yea', L('yea'), m.stance)}
                                        {opt('nay', L('nay'), m.stance)}
                                    </select>
                                </>
                            ) : (
                                inTxt(`${path}/title`, m.title, L('policyPh'))
                            )}
                        </div>
                        {'\n                    '}
                        <div className={'pp-rule'}>
                            {methodSel(path, m)}
                            {m.kind === 'bill' ? check(`${path}/binding`, m.binding, L('binding')) : ''}
                        </div>
                        {'\n                    '}
                        {m.method === 'appoint' ? (
                            <div className={'nw-dim'}>{HemiGameUI.content(E('appointHint'))}</div>
                        ) : (
                            HemiGameUI.joinViews(
                                blocs(p)
                                    .filter((b) => b.id || b.seats)
                                    .map((b) =>
                                        slide(
                                            `${path}/pos/${b.id}`,
                                            L('agree', { name: b.name }),
                                            num(m.pos[b.id], 50, 0, 100)
                                        )
                                    ),
                                ''
                            )
                        )}
                        {'\n                    '}
                        <div className={'nw-row'}>
                            {y == null ? (
                                ''
                            ) : (
                                <span className={'nw-dim nw-grow'}>
                                    {HemiGameUI.content(E('expect', { pct: y }))}
                                </span>
                            )}
                            {btn('decide', L('decide'), 'nw-primary', m.id)}
                            <button
                                data-ic={''}
                                type={'button'}
                                className={'nw-x'}
                                data-a={'delMotion'}
                                data-v={m.id}
                                aria-label={HemiGameUI.label(E('remove'))}
                            >
                                ✕
                            </button>
                        </div>
                    </div>
                );
            };
            return (
                <>
                    {HemiGameUI.content(
                        <>
                            {HemiGameUI.content(
                                <div className={'nw-row'}>{btn('addMotion', L('addMotion'), 'nw-primary')}</div>
                            )}
                            {HemiGameUI.content(HemiGameUI.joinViews(open.map(form), ''))}
                        </>
                    )}
                    {HemiGameUI.content(
                        sec(
                            L('secDecided'),
                            closed.length ? (
                                closed.map((m) => {
                                    const w =
                                            m.kind === 'bill' && x.whip[m.billId]?.mid === m.id
                                                ? x.whip[m.billId]
                                                : null,
                                        b = w && billOf(m.billId),
                                        live = b && ob.includes(b);
                                    return (
                                        <div className={'pp-card'}>
                                            <div className={'nw-row'}>
                                                <span
                                                    className={HemiGameUI.label(
                                                        'pp-badge ' + (m.status === 'passed' ? 'good' : '')
                                                    )}
                                                >
                                                    {HemiGameUI.content(E(m.status))}{' '}
                                                    {HemiGameUI.content(m.method === 'appoint' ? '' : `${m.yes}%`)}
                                                </span>
                                                <b className={'nw-grow'}>{motionTitle(m)}</b>
                                                <small className={'nw-dim'}>{dateLabel(m.key)}</small>
                                            </div>
                                            {'\n                        '}
                                            <div className={'nw-row'}>
                                                <span className={'nw-dim nw-grow'}>
                                                    {HemiGameUI.content(E('by_' + m.method))}
                                                    {HemiGameUI.content(
                                                        m.kind === 'bill' && m.status === 'passed'
                                                            ? ` · ${m.binding ? E('binding') : E('advisory')}`
                                                            : ''
                                                    )}
                                                </span>
                                                {live ? (
                                                    <>
                                                        {HemiGameUI.content(
                                                            same(simState.activeBillId, b.id) ? (
                                                                btn('whip', L('applyWhip'), '', b.id)
                                                            ) : (
                                                                <span className={'nw-dim'}>
                                                                    {HemiGameUI.content(E('whipLater'))}
                                                                </span>
                                                            )
                                                        )}
                                                        {HemiGameUI.content(
                                                            btn('unwhip', L('unwhip'), 'nw-danger', b.id)
                                                        )}
                                                    </>
                                                ) : (
                                                    ''
                                                )}
                                            </div>
                                        </div>
                                    );
                                })
                            ) : (
                                <div className={'nw-empty'}>{HemiGameUI.content(E('noDecided'))}</div>
                            )
                        )
                    )}
                </>
            );
        },
        discipline(p, x) {
            const l = x.dissents.slice().reverse(),
                wait = l.filter((d) => d.status === 'pending'),
                rest = l.filter((d) => d.status !== 'pending');
            const row = (d) => (
                <div className={'pp-card'}>
                    <div className={'nw-row'}>
                        <b className={'nw-grow'}>
                            {d.name || L('unnamed')}{' '}
                            <small className={'nw-dim'}>
                                {[d.place, blocName(p, d.fid)].filter(Boolean).join(' · ')}
                            </small>
                        </b>
                        {d.status === 'pending' ? (
                            ''
                        ) : (
                            <span
                                className={HemiGameUI.label(
                                    'pp-badge ' + (d.status === 'expel' ? 'bad' : d.status === 'none' ? '' : 'mid')
                                )}
                            >
                                {HemiGameUI.content(E('st_' + d.status))}
                                {HemiGameUI.content(
                                    d.until && d.status === 'suspend' ? ` ~${esc(labelOf(d.until))}` : ''
                                )}
                            </span>
                        )}
                    </div>
                    {'\n                '}
                    <div className={'nw-dim'}>
                        {L('dissentText', {
                            bill: d.bill || L('untitled'),
                            line: L(d.line),
                            vote: L(d.vote),
                            date: dateLabel(d.key),
                        })}
                    </div>
                    {'\n                '}
                    {['pending', 'warn', 'expel'].includes(d.status) ? (
                        <div className={'nw-row'}>
                            {(d.status === 'expel'
                                ? ['back']
                                : d.status === 'warn'
                                  ? ['suspend', 'expel']
                                  : ['warn', 'suspend', 'expel', 'none']
                            ).map((a) => (
                                <button
                                    type={'button'}
                                    className={HemiGameUI.label('nw-btn ' + (a === 'expel' ? 'nw-danger' : ''))}
                                    data-a={'disc'}
                                    data-v={HemiGameUI.label(a)}
                                    data-id={d.id}
                                >
                                    {HemiGameUI.content(E('do_' + a))}
                                </button>
                            ))}
                        </div>
                    ) : (
                        ''
                    )}
                </div>
            );
            if (!l.length) return <div className={'nw-empty'}>{HemiGameUI.content(E('noDissent'))}</div>;
            return (
                <>
                    {HemiGameUI.content(
                        sec(
                            L('waiting', { n: wait.length }),
                            wait.length ? (
                                <>
                                    {HemiGameUI.content(HemiGameUI.joinViews(wait.slice(0, 60).map(row), ''))}
                                    {HemiGameUI.content(
                                        wait.length > 60 ? (
                                            <div className={'nw-dim'}>
                                                {HemiGameUI.content(E('more', { n: wait.length - 60 }))}
                                            </div>
                                        ) : (
                                            ''
                                        )
                                    )}
                                    {HemiGameUI.content(
                                        wait.length > 1 ? (
                                            <div className={'nw-row'}>
                                                {btn('discAll', L('warnAll'), '', 'warn')}
                                                {btn('discAll', L('passAll'), '', 'none')}
                                            </div>
                                        ) : (
                                            ''
                                        )
                                    )}
                                </>
                            ) : (
                                <div className={'nw-empty'}>{HemiGameUI.content(E('noWaiting'))}</div>
                            )
                        )
                    )}
                    {HemiGameUI.content(
                        rest.length ? sec(L('handled'), HemiGameUI.joinViews(rest.slice(0, 60).map(row), '')) : ''
                    )}
                </>
            );
        },
        split(p) {
            const s = ui.split && same(ui.split.pid, p.id) ? ui.split : (ui.split = newSplit(p)),
                plan = splitPlan(p, s),
                err = splitError(p, s, plan),
                on = new Set(plan.picks.map((m) => m.key));
            const q = ui.q.trim().toLowerCase(),
                all = membersOf(p).filter((m) => !q || `${m.name} ${m.place}`.toLowerCase().includes(q)),
                left = seatTotal(p) - plan.picks.length;
            const others = realParties().filter((x) => !same(x.id, p.id)),
                fill = filledFactions(p);
            return (
                <>
                    {HemiGameUI.content(
                        <>
                            {HemiGameUI.content(
                                sec(
                                    L('secWho'),
                                    <>
                                        <div className={'nw-row'}>
                                            {HemiGameUI.content(
                                                factionsOf(p).map((f) => (
                                                    <button
                                                        type={'button'}
                                                        className={HemiGameUI.label(
                                                            'nw-chip ' +
                                                                (s.fids.includes(String(f.id)) ? 'on' : '')
                                                        )}
                                                        style={HemiGameUI.style('--c:' + esc(fColor(p, f)))}
                                                        data-a={'splitFac'}
                                                        data-v={f.id}
                                                        aria-pressed={HemiGameUI.label(
                                                            s.fids.includes(String(f.id))
                                                        )}
                                                    >
                                                        {f.name || L('unnamed')}
                                                        {' ('}
                                                        {HemiGameUI.content(seatTotal(f))})
                                                    </button>
                                                )) || (
                                                    <span className={'nw-dim'}>
                                                        {HemiGameUI.content(E('splitNoFac'))}
                                                    </span>
                                                )
                                            )}
                                        </div>
                                        {'\n                    '}
                                        {s.fids.length
                                            ? slide('s/follow', L('follow'), s.follow, L('followHint'))
                                            : ''}
                                        {'\n                    '}
                                        <details
                                            {...HemiGameUI.fields('details', {
                                                class: 'pp-details',
                                                ...HemiGameUI.props(ui.q || !factionsOf(p).length ? 'open' : ''),
                                            })}
                                        >
                                            <summary>
                                                {HemiGameUI.content(E('pickMembers', { n: plan.picks.length }))}
                                            </summary>
                                            {inTxt('u/q', ui.q, L('findMember'))}
                                            <div className={'pp-members'}>
                                                {all.slice(0, 80).map((m) => (
                                                    <label className={'nw-check'}>
                                                        <input
                                                            {...HemiGameUI.fields('input', {
                                                                type: 'checkbox',
                                                                'data-pick': esc(m.key),
                                                                ...HemiGameUI.props(
                                                                    on.has(m.key) ? 'checked' : ''
                                                                ),
                                                            })}
                                                        />{' '}
                                                        {m.name || L('unnamed')}{' '}
                                                        <small className={'nw-dim'}>
                                                            {m.place}
                                                            {' · '}
                                                            {blocName(p, fill[m.key])}
                                                        </small>
                                                    </label>
                                                ))}
                                            </div>
                                            {all.length > 80 ? (
                                                <div className={'nw-dim'}>
                                                    {HemiGameUI.content(E('more', { n: all.length - 80 }))}
                                                </div>
                                            ) : (
                                                ''
                                            )}
                                        </details>
                                    </>
                                )
                            )}
                            {HemiGameUI.content(
                                sec(
                                    L('secWhere'),
                                    <>
                                        <div className={'pp-seg'}>
                                            {['new', 'join', 'ind'].map((k) => (
                                                <button
                                                    type={'button'}
                                                    data-a={'splitMode'}
                                                    data-v={HemiGameUI.label(k)}
                                                    className={HemiGameUI.label(s.mode === k ? 'on' : '')}
                                                    aria-pressed={HemiGameUI.label(s.mode === k)}
                                                >
                                                    {HemiGameUI.content(E('to_' + k))}
                                                </button>
                                            ))}
                                        </div>
                                        {'\n                    '}
                                        {s.mode === 'new' ? (
                                            <>
                                                <div className={'nw-row'}>
                                                    {inTxt('s/name', s.name, L('newName'))}
                                                    {inTxt('s/abbr', s.abbr, L('abbr'))}
                                                    <input
                                                        type={'color'}
                                                        defaultValue={s.color}
                                                        data-set={'s/color'}
                                                        aria-label={HemiGameUI.label(E('color'))}
                                                    />
                                                </div>
                                                <div className={'nw-row'}>
                                                    <select
                                                        className={'nw-in nw-grow'}
                                                        data-set={'s/ideologyId'}
                                                        aria-label={HemiGameUI.label(E('ideology'))}
                                                    >
                                                        {ideologyOptionsHtml(s.ideologyId)}
                                                    </select>
                                                    {inTxt('s/leader', s.leader, L('newLeader'), 'list="ppNames"')}
                                                </div>
                                                {simState.coalitions.some((c) =>
                                                    arr(c.members).some((id) => same(id, p.id))
                                                )
                                                    ? check('s/coalition', s.coalition, L('stayCoalition'))
                                                    : ''}
                                            </>
                                        ) : (
                                            ''
                                        )}
                                        {'\n                    '}
                                        {s.mode === 'join' ? (
                                            <select
                                                className={'nw-in nw-grow'}
                                                data-set={'s/joinId'}
                                                aria-label={HemiGameUI.label(E('to_join'))}
                                            >
                                                {opt('', L('pickParty'), s.joinId)}
                                                {HemiGameUI.content(
                                                    HemiGameUI.joinViews(
                                                        others.map((x) => opt(x.id, x.name, s.joinId)),
                                                        ''
                                                    )
                                                )}
                                            </select>
                                        ) : (
                                            ''
                                        )}
                                        {'\n                    '}
                                        {s.mode !== 'ind' && (s.mode === 'join' || s.fids.length > 1)
                                            ? check('s/keep', s.keep, L('keepFac'))
                                            : ''}
                                    </>
                                )
                            )}
                            {HemiGameUI.content(
                                s.mode === 'ind'
                                    ? ''
                                    : sec(
                                          L('secDivide'),
                                          <>
                                              <div className={'pp-grid'}>
                                                  <label>
                                                      {HemiGameUI.content(E('moveSupport'))}
                                                      {inNum('s/share', plan.share, 0, 100, 0.1, L('moveSupport'))}
                                                  </label>
                                                  <label>
                                                      {HemiGameUI.content(E('moveMembers'))}
                                                      {inNum(
                                                          's/mshare',
                                                          plan.mshare,
                                                          0,
                                                          100,
                                                          0.1,
                                                          L('moveMembers')
                                                      )}
                                                  </label>
                                                  <label>
                                                      {HemiGameUI.content(E('moveFunds'))}
                                                      {inNum('s/fshare', plan.fshare, 0, 100, 0.1, L('moveFunds'))}
                                                  </label>
                                              </div>
                                              <div className={'nw-dim'}>{HemiGameUI.content(E('divideHint'))}</div>
                                          </>
                                      )
                            )}
                        </>
                    )}
                    {HemiGameUI.content(
                        <div className={'pp-card pp-preview'}>
                            <b>{HemiGameUI.content(E('preview'))}</b>
                            <div>
                                {L('previewSeats', {
                                    party: p.name,
                                    left,
                                    to:
                                        s.mode === 'new'
                                            ? s.name.trim() || L('newParty')
                                            : s.mode === 'ind'
                                              ? L('independents')
                                              : partyById(s.joinId)?.name || '?',
                                    n: plan.picks.length,
                                })}
                                {chambers().length > 1 ? (
                                    <>
                                        {' '}
                                        <small className={'nw-dim'}>
                                            (
                                            {HemiGameUI.content(
                                                chambers()
                                                    .map(
                                                        (ch) =>
                                                            `${esc(chName(ch))} ${plan.picks.filter((m) => m.ch === ch).length}`
                                                    )
                                                    .join(' · ')
                                            )}
                                            )
                                        </small>
                                    </>
                                ) : (
                                    ''
                                )}
                            </div>
                            {'\n                    '}
                            {s.mode === 'ind' ? (
                                ''
                            ) : (
                                <div className={'nw-dim'}>
                                    {L('previewProb', {
                                        a: r1(probOf(p)),
                                        b: r1(probOf(p) * (1 - plan.share / 100)),
                                        c: r1((probOf(p) * plan.share) / 100),
                                        m: money((rec(p).members * plan.mshare) / 100),
                                    })}
                                </div>
                            )}
                            {err ? <div className={'pp-err'}>{err}</div> : ''}
                            <div className={'nw-row'}>
                                {
                                    <button
                                        {...HemiGameUI.fields('button', {
                                            type: 'button',
                                            class: 'nw-btn nw-primary',
                                            'data-a': 'doSplit',
                                            ...HemiGameUI.props(err ? 'disabled' : ''),
                                        })}
                                    >
                                        {HemiGameUI.content(E('doSplit'))}
                                    </button>
                                }
                            </div>
                        </div>
                    )}
                </>
            );
        },
        history(p, x) {
            const h = x.history.slice().sort((a, b) => (b.key || 0) - (a.key || 0) || 0);
            // 이 정당과 이어진 정당들
            const tree = HemiElection.careers.lineage(D.genealogy, p.id, ui.allTree);
            const chip = (r) => (
                <span className={'pp-chip'}>
                    {dot(r.color)}
                    {partyById(r.id)?.name && partyById(r.id).name !== r.name
                        ? `${r.name} (${L('nowNamed', { name: partyById(r.id).name })})`
                        : r.name}
                </span>
            );
            return (
                <>
                    {HemiGameUI.content(
                        sec(
                            L('secHistory'),
                            <>
                                <div className={'nw-row'}>
                                    <input
                                        className={'nw-in'}
                                        type={'text'}
                                        id={'ppNoteDate'}
                                        placeholder={strOf(nowKey()) || 'YYYY-MM-DD'}
                                        aria-label={HemiGameUI.label(E('date'))}
                                    />
                                    <input
                                        className={'nw-in nw-grow'}
                                        type={'text'}
                                        id={'ppNoteTitle'}
                                        placeholder={HemiGameUI.label(E('notePh'))}
                                        aria-label={HemiGameUI.label(E('notePh'))}
                                    />
                                    {btn('addNote', L('addNote'))}
                                </div>
                                {'\n                    '}
                                {h.length ? (
                                    h.map((e) => (
                                        <div className={'pp-hist'}>
                                            <small className={'nw-dim'}>{dateLabel(e.key)}</small>
                                            <div>
                                                {histLine(p, e)}
                                                {e.kind === 'elect' ? (
                                                    <div className={'nw-dim'}>
                                                        {[
                                                            L('by_' + e.method),
                                                            arr(e.rows)
                                                                .map((r) => `${r.name} ${r.pct}%`)
                                                                .join(' · '),
                                                            e.rounds > 1 ? L('afterRunoff', { pct: e.pct }) : '',
                                                        ]
                                                            .filter(Boolean)
                                                            .join(' · ')}
                                                    </div>
                                                ) : (
                                                    ''
                                                )}
                                                {NEWS.includes(e.kind) ? (
                                                    <div>{btn('article', L('toArticle'), '', e.id)}</div>
                                                ) : (
                                                    ''
                                                )}
                                            </div>
                                            <button
                                                data-ic={''}
                                                type={'button'}
                                                className={'nw-x'}
                                                data-a={'delHist'}
                                                data-v={e.id}
                                                aria-label={HemiGameUI.label(E('remove'))}
                                            >
                                                ✕
                                            </button>
                                        </div>
                                    ))
                                ) : (
                                    <div className={'nw-empty'}>{HemiGameUI.content(E('noHistory'))}</div>
                                )}
                            </>
                        )
                    )}
                    {HemiGameUI.content(
                        sec(
                            L('secTree'),
                            <>
                                {HemiGameUI.content(
                                    D.genealogy.length ? check('u/allTree', ui.allTree, L('allTree')) : ''
                                )}
                                {HemiGameUI.content(
                                    tree.length ? (
                                        tree.map((g) => (
                                            <div className={'pp-tree'}>
                                                <small className={'nw-dim'}>
                                                    {dateLabel(g.key)}
                                                    {' · '}
                                                    {HemiGameUI.content(E('g_' + g.kind))}
                                                    {HemiGameUI.content(g.note ? ` · ${esc(g.note)}` : '')}
                                                    {' · '}
                                                    {HemiGameUI.content(E('seatsN', { n: g.seats }))}
                                                </small>
                                                <div className={'nw-row'}>
                                                    {HemiGameUI.content(
                                                        HemiGameUI.joinViews(g.from.map(chip), <span>+</span>)
                                                    )}
                                                    <span aria-hidden={'true'}>→</span>
                                                    {HemiGameUI.content(HemiGameUI.joinViews(g.to.map(chip), ''))}
                                                </div>
                                            </div>
                                        ))
                                    ) : (
                                        <div className={'nw-empty'}>{HemiGameUI.content(E('noTree'))}</div>
                                    )
                                )}
                            </>
                        )
                    )}
                </>
            );
        },
    };
    // 화면은 사이드바의 당내 정치 아래 하위 항목으로 고른다 (js/sidenav.js)
    const waiting = () => {
        const p = cur();
        return p ? rec(p).dissents.filter((d) => d.status === 'pending').length : 0;
    };
    (window.HemiSideViews = window.HemiSideViews || {}).subTabPartypol = {
        list: () => VIEWS.map((v) => ({ id: v, label: L('v_' + v), count: v === 'discipline' ? waiting() : 0 })),
        now: () => ui.view,
        go: (v) => {
            ui.view = v;
            ui.q = '';
            render();
        },
    };
    let drawing = false; // 입력하던 칸을 지우면 브라우저가 change를 그 자리에서 또 보낸다 — 그리는 동안 온 것은 무시
    function render() {
        if (drawing) return;
        drawing = true;
        try {
            draw();
        } finally {
            drawing = false;
        }
        if (window.HemiSideNav) window.HemiSideNav.refresh();
    }
    function draw() {
        const box = host();
        if (!box || !box.classList.contains('active') || !box.getClientRects().length) return;
        const p = cur();
        if (!p) {
            HemiGameUI.surface(box, <div className={'nw-empty'}>{HemiGameUI.content(E('noParty'))}</div>);
            return;
        }
        ui.pid = p.id;
        const x = rec(p),
            open = [...box.querySelectorAll('details')].some((d) => d.open);
        const names = [
            ...new Set(
                [
                    ...membersOf(p).map((m) => m.name),
                    ...(window.HemiPeople?.people || []).filter((h) => same(h.partyId, p.id)).map((h) => h.name),
                ].filter(Boolean)
            ),
        ];
        const f = document.activeElement,
            fk =
                box.contains(f) && (f.dataset.set || f.dataset.pick || f.dataset.fac || f.dataset.a)
                    ? HemiGameUI.joinViews(
                          ['set', 'pick', 'fac', 'a'].map((k) =>
                              f.dataset[k] != null ? `[data-${k}="${CSS.escape(f.dataset[k])}"]` : ''
                          ),
                          ''
                      ) + (f.dataset.v != null ? `[data-v="${CSS.escape(f.dataset.v)}"]` : '')
                    : null;
        HemiGameUI.surface(
            box,
            <div className={'nw-wrap pp-wrap'}>
                {ui.view === VIEWS[0] ? <div className={'nw-intro'}>{HemiGameUI.content(E('intro'))}</div> : ''}
                {'\n            '}
                <div className={'nw-row'}>
                    {dot(p.color)}
                    <select className={'nw-in nw-grow'} data-party={''} aria-label={HemiGameUI.label(E('party'))}>
                        {HemiGameUI.content(
                            HemiGameUI.joinViews(
                                realParties().map((q) => opt(q.id, `${q.name} (${seatTotal(q)})`, p.id)),
                                ''
                            )
                        )}
                    </select>
                </div>
                {'\n            '}
                <datalist id={'ppNames'}>
                    {names.slice(0, 500).map((n) => (
                        <option value={n}></option>
                    ))}
                </datalist>
                {HemiGameUI.content(V[ui.view](p, x))}
            </div>
        );
        if (open)
            box.querySelectorAll('details').forEach((d) => {
                d.open = true;
            });
        if (fk) {
            const n = box.querySelector(fk);
            if (n) n.focus({ preventScroll: true });
        }
    }
    function done() {
        if (typeof noteStateTouched === 'function') noteStateTouched();
        render();
    }

    // ---- 조작 ----
    const lockWhy = () => {
        try {
            return window.HemiCampaign?.lockReason?.('parties') || '';
        } catch (e) {
            return '';
        }
    };
    const blocked = () => {
        const w = lockWhy();
        if (w) {
            toast('🔒 ' + w);
            render();
        }
        return !!w;
    }; // 시나리오가 정당 직접 수정을 잠갔을 때 (경선 · 당론 · 징계는 게임 진행이라 그대로)
    function setPath(p, path, val) {
        const [root, ...ks] = path.split('/');
        if (root === 'r' && ks[0] !== 'motions' && blocked()) return;
        if (root === 't') {
            if (blocked()) return;
            own(p).tension[ks.join('/')] = val;
            return done();
        }
        let o = root === 'r' ? own(p) : root === 'c' ? own(p).contest : root === 's' ? ui.split : ui;
        ks.slice(0, -1).forEach((k) => {
            o = o && o[k];
        });
        if (!o) return;
        o[ks[ks.length - 1]] = val;
        if (root === 'c') own(p).contest.res = null;
        if (root === 'r' && ks[0] === 'motions' && ks[2] === 'kind' && val === 'bill' && !billOf(o.billId))
            o.billId = openBills()[0]?.id || '';
        if (root === 'u' || root === 's') render();
        else done();
    }
    const A = {
        contest(p, v) {
            const x = own(p);
            ui.view = 'contest';
            if (!x.contest) x.contest = newContest(p, v);
            done();
        },
        term(p, v) {
            if (blocked()) return;
            if (!nowKey()) {
                showCustomAlert(L('needDate'));
                return;
            }
            setTerm(p, v, nowKey());
            done();
        },
        resign(p, v) {
            const who = holder(p, v);
            showCustomConfirm(L('resignAsk', { name: who, post: postLabel(v) }), () => {
                const x = own(p);
                setHolder(p, v, {});
                change(p, { kind: 'term', post: v, term: null });
                x.posts = x.posts.filter((q) => q.name !== who || q.title !== postLabel(v));
                logTo(p, { kind: 'resign', post: v, name: who });
                refreshUI();
                done();
            });
        },
        addFaction(p) {
            if (blocked()) return;
            window.addFaction(p.id);
            refreshUI();
            done();
        },
        splitFrom(p, v) {
            ui.split = newSplit(p, v);
            ui.view = 'split';
            render();
        },
        addPost(p) {
            if (blocked()) return;
            own(p).posts.push({ id: newId('ps'), title: '', name: '', fid: '' });
            done();
        },
        delPost(p, v) {
            if (blocked()) return;
            own(p).posts.splice(+v, 1);
            done();
        },
        fillFac(p) {
            if (blocked()) return;
            const f = filledFactions(p);
            membersOf(p).forEach((m) => {
                if (f[m.key] !== m.fid)
                    m.o.factionId = factionsOf(p).find((q) => same(q.id, f[m.key]))?.id || null;
            });
            // 의원이 의석보다 많은 파벌은 의원 수에 맞춘다
            factionsOf(p).forEach((q) =>
                chambers().forEach((ch) => {
                    q[seatKeyFor(ch)] = membersOf(p).filter((m) => m.ch === ch && same(m.fid, q.id)).length;
                })
            );
            simulate();
            refreshUI();
            done();
        },
        addCand(p) {
            const i = document.getElementById('ppCand'),
                name = i.value.trim(),
                ct = own(p).contest;
            if (!name) {
                i.focus();
                return;
            }
            if (ct.cands.some((c) => c.name === name)) {
                showCustomAlert(L('candDup', { name }));
                return;
            }
            if (suspended(p, name)) {
                showCustomAlert(L('candSuspended', { name }));
                return;
            }
            ct.cands.push(mkCand(p, name));
            autoSupport(p, ct);
            done();
            document.getElementById('ppCand')?.focus();
        },
        delCand(p, v) {
            const ct = own(p).contest;
            ct.cands.splice(+v, 1);
            autoSupport(p, ct);
            done();
        },
        autoCand(p) {
            autoSupport(p, own(p).contest);
            done();
        },
        runContest(p) {
            runContest(p, own(p).contest);
            done();
        },
        applyContest(p) {
            applyContest(p, own(p).contest);
            done();
        },
        dropContest(p) {
            own(p).contest = null;
            done();
        },
        addMotion(p) {
            own(p).motions.push(newMotion(p));
            done();
        },
        delMotion(p, v) {
            const x = own(p);
            x.motions = x.motions.filter((m) => m.id !== v);
            done();
        },
        decide(p, v) {
            const m = own(p).motions.find((q) => q.id === v);
            if (m.kind === 'bill' && !billOf(m.billId)) {
                showCustomAlert(L('noBill'));
                return;
            }
            if (m.kind === 'policy' && !m.title.trim()) {
                showCustomAlert(L('needTitle'));
                return;
            }
            decideMotion(p, m);
            done();
        },
        whip(p, v) {
            const b = billOf(v);
            if (b) applyWhip(p, b);
        },
        unwhip(p, v) {
            delete own(p).whip[v];
            renderBulkPartyList();
            done();
        },
        disc(p, v, el) {
            const d = own(p).dissents.find((q) => q.id === el.dataset.id);
            if (d) discipline(p, d, v);
        },
        discAll(p, v) {
            own(p)
                .dissents.filter((d) => d.status === 'pending')
                .forEach((d) => discipline(p, d, v));
        },
        splitFac(p, v) {
            const s = ui.split;
            s.fids = s.fids.includes(v) ? s.fids.filter((x) => x !== v) : [...s.fids, v];
            s.add = [];
            s.drop = [];
            s.share = s.mshare = null;
            const f = s.fids.length === 1 && factionsOf(p).find((q) => same(q.id, s.fids[0]));
            if (f && !s.name.trim())
                Object.assign(s, {
                    name: f.name,
                    color: f.usePartyColor ? s.color : f.color,
                    leader: f.leaderName || '',
                    ideologyId: f.ideologyId || p.ideologyId,
                });
            render();
        },
        splitMode(p, v) {
            ui.split.mode = v;
            render();
        },
        doSplit(p) {
            if (blocked()) return;
            const s = ui.split,
                n = splitPlan(p, s).picks.length;
            showCustomConfirm(L('splitAsk', { party: p.name, n }), () => executeSplit(p, s));
        },
        addNote(p) {
            const t = document.getElementById('ppNoteTitle').value.trim(),
                d = keyOf(document.getElementById('ppNoteDate').value) || nowKey();
            if (!t) {
                document.getElementById('ppNoteTitle').focus();
                return;
            }
            logTo(p, { kind: 'note', key: d, title: t });
            done();
        },
        autoAll(p) {
            if (blocked()) return;
            const a = rec(p).auto;
            realParties().forEach((q) => {
                own(q).auto = { ...a };
            });
            done();
            toast(L('autoAllDone'));
        },
        article(p, v) {
            const e = own(p).history.find((h) => h.id === v);
            if (!e) return;
            const text = histLine(p, e),
                o = realParties().find((q) => q.name === e.name && !same(q.id, p.id));
            const body = [
                e.key ? L('artBody', { date: labelOf(e.key), party: p.name, text }) : `${p.name} — ${text}`,
                e.kind === 'elect'
                    ? L('artVotes', {
                          list: arr(e.rows)
                              .map((r) => `${r.name} ${r.pct}%`)
                              .join(', '),
                      }) + (e.rounds > 1 ? ' ' + L('afterRunoff', { pct: e.pct }) : '')
                    : '',
            ]
                .filter(Boolean)
                .join('\n\n');
            switchMainTab('election');
            NW.compose({
                title: `${p.name}, ${text}`.slice(0, 200),
                subtitle: e.kind === 'elect' ? e.title || '' : '',
                body,
                type: 'politics',
                links: { parties: [p.id, ...(o ? [o.id] : [])], people: [], gov: false, bills: [] },
            });
        },
        delHist(p, v) {
            const x = own(p);
            x.history = x.history.filter((h) => h.id !== v);
            done();
        },
    };
    (function build() {
        const main = document.getElementById('mainContentSetup'),
            tabs = main && main.querySelector(':scope > .sub-tab-container'),
            after = document.getElementById('subTabParty');
        if (!tabs || !after) return;
        const b = document.createElement('button');
        b.className = 'sub-tab-btn';
        b.id = 'subTabPartypol';
        b.setAttribute('onclick', "switchSubTab('setup','partypol')");
        b.textContent = L('tab');
        tabs.insertBefore(b, after.nextSibling);
        const box = document.createElement('div');
        box.id = 'contentPartypol';
        box.className = 'sub-tab-content';
        main.appendChild(box);
        box.addEventListener('click', (e) => {
            const a = e.target.closest('[data-a]'),
                p = cur();
            if (a && p && A[a.dataset.a]) A[a.dataset.a](p, a.dataset.v, a);
        });
        box.addEventListener('input', (e) => {
            if (e.target.type === 'range') {
                const o = e.target.parentElement.querySelector('output');
                if (o) o.textContent = e.target.value;
            }
        });
        box.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && e.target.id === 'ppCand') {
                e.preventDefault();
                const p = cur();
                if (p) A.addCand(p);
            }
        });
        box.addEventListener('change', (e) => {
            if (drawing) return;
            const t = e.target,
                p = cur();
            if (!p) return;
            if ('party' in t.dataset) {
                ui.pid = t.value;
                ui.split = null;
                ui.q = '';
                render();
                return;
            }
            if (t.dataset.fac) {
                if (blocked()) return;
                const m = findMember(p, t.dataset.fac);
                if (m) {
                    setMemberFaction(p, m, t.value);
                    simulate();
                    refreshUI();
                    done();
                }
                return;
            }
            if (t.dataset.pick) {
                const s = ui.split,
                    k = t.dataset.pick;
                s.add = s.add.filter((x) => x !== k);
                s.drop = s.drop.filter((x) => x !== k);
                (t.checked ? s.add : s.drop).push(k);
                render();
                return;
            }
            if (!t.dataset.set) return;
            let v = t.type === 'checkbox' ? t.checked : t.value;
            if (t.type === 'number' || t.type === 'range') {
                if (t.value === '' || !Number.isFinite(+t.value)) {
                    render();
                    return;
                }
                v = clamp(+t.value, +t.min, +t.max);
            }
            setPath(p, t.dataset.set, v);
        });
    })();
    const origSwitch = window.switchSubTab;
    window.switchSubTab = function (main, sub) {
        const r = origSwitch.apply(this, arguments);
        if (main === 'setup' && sub === 'partypol') render();
        return r;
    };
    const origRefresh = window.refreshUI;
    window.refreshUI = function () {
        const r = origRefresh.apply(this, arguments);
        render();
        return r;
    };

    window.HemiPartyPolitics = {
        get state() {
            return D;
        },
        show(pid) {
            ui.pid = pid;
            ui.split = null;
            ui.q = '';
            switchSubTab('setup', 'partypol');
        },
        rec,
        own,
        membersOf,
        sharesOf,
        blocs,
        runContest,
        autoSupport,
        applyWhip,
        leaveRisk,
        addMonths,
        autoElect,
        autoMonths,
        refresh: render,
    };

    const css = document.createElement('style');
    css.textContent = `
        .pp-seg { display: flex; flex-wrap: wrap; gap: 4px; } .pp-seg button { cursor: pointer; font: inherit; font-size: .8rem; padding: 5px 9px; background: transparent; border: 1px solid #3a3f46; color: #aaa; } .pp-seg button.on { border-color: var(--tno-neon); color: var(--tno-neon); }
        .pp-wrap .nw-row > .nw-in { width: auto !important; flex: 1 1 92px; min-width: 0; } .pp-wrap .nw-row > .nw-in.nw-grow { flex: 2 1 130px; } .pp-wrap .nw-row > input[type="color"] { flex: 0 0 44px; } .pp-rule > .nw-in { width: auto !important; min-width: 120px; }
        .pp-n { color: #ef6461; } .pp-dot { display: inline-block; width: 9px; height: 9px; margin-right: 6px; flex: 0 0 auto; }
        .pp-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(118px, 1fr)); gap: 6px 10px; margin-top: 6px; } .pp-grid label { color: #8a94a3; font-size: .74rem; } .pp-grid .nw-num { display: block; width: 100% !important; box-sizing: border-box; margin-top: 3px; }
        .pp-slide { display: grid; grid-template-columns: minmax(90px, 34%) 1fr 34px; align-items: center; gap: 2px 8px; margin-top: 4px; } .pp-slide input { width: 100%; min-width: 0; } .pp-slide output { text-align: right; color: var(--tno-neon); } .pp-slide small { grid-column: 1 / -1; } .pp-slide .nw-lab { margin: 0; overflow-wrap: anywhere; }
        .pp-post { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; padding: 7px 0; border-bottom: 1px solid #22262c; } .pp-post > .nw-row { margin-left: auto; } .pp-post b { min-width: 84px; font-weight: normal; color: #aab; }
        .pp-rule { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; margin-top: 7px; font-size: .8rem; color: #aaa; } .pp-rule > b { min-width: 84px; font-weight: normal; color: #aab; } .pp-w label { white-space: nowrap; } .pp-w .nw-num { width: 56px !important; }
        .pp-table { width: 100%; border-collapse: collapse; font-size: .8rem; margin: 6px 0; } .pp-table th { text-align: left; font-weight: normal; color: #7d8a90; font-size: .72rem; padding: 3px 4px; } .pp-table td { padding: 4px; border-top: 1px solid #22262c; } .pp-table .nw-num { width: 54px !important; padding-left: 6px !important; padding-right: 4px !important; appearance: textfield; } .pp-table .nw-num::-webkit-inner-spin-button { display: none; } .pp-table .nw-btn { padding: 2px 7px; } .pp-table select { width: 100% !important; max-width: 120px; min-width: 62px; padding-left: 6px !important; } .pp-table td:first-child { min-width: 48px; overflow-wrap: anywhere; } .pp-table .pp-badge { margin-right: 4px; } .pp-table .nw-btn { margin-left: 0; }
        .pp-badge { font-size: .7rem; padding: 1px 7px; border: 1px solid #555; color: #aaa; white-space: nowrap; } .pp-badge.good { color: #3ecf8e; border-color: currentColor; } .pp-badge.mid { color: #d9a441; border-color: currentColor; } .pp-badge.bad { color: #ef6461; border-color: currentColor; }
        .pp-bar { display: flex; flex: 1; height: 10px; background: #1c2128; overflow: hidden; } .pp-bar i { display: block; height: 100%; } .pp-bar i + i { box-shadow: -1px 0 0 #fff8; } .pp-barrow { display: flex; align-items: center; gap: 8px; font-size: .74rem; color: #8a94a3; margin-top: 4px; } .pp-barrow > span { width: 64px; flex: 0 0 auto; }
        .pp-members { max-height: 300px; overflow: auto; scrollbar-gutter: stable; margin-top: 6px; display: flex; flex-direction: column; gap: 4px; } .pp-details summary { cursor: pointer; color: #aab; padding: 6px 0; } .pp-details .nw-in { width: 100%; box-sizing: border-box; }
        .pp-card { border: 1px solid #2a2f36; padding: 9px; margin-top: 7px; display: flex; flex-direction: column; gap: 6px; } .pp-card b { font-weight: normal; color: #ddd; } .pp-preview { border-color: var(--tno-neon); } .pp-err { color: #ef6461; } .pp-center { justify-content: center; }
        .pp-res { display: grid; grid-template-columns: minmax(80px, 30%) 1fr 52px; align-items: center; gap: 2px 8px; padding: 3px 0; font-size: .82rem; } .pp-res small { grid-column: 2 / -1; } .pp-res b { text-align: right; font-weight: normal; } .pp-res.win { color: var(--tno-neon); } .pp-meter { height: 8px; background: #1c2128; } .pp-meter i { display: block; height: 100%; } .pp-round + .pp-round { margin-top: 10px; }
        .pp-hist { display: grid; grid-template-columns: 104px 1fr 26px; gap: 8px; align-items: start; padding: 6px 0; border-bottom: 1px solid #22262c; } .pp-tree { padding: 7px 0; border-bottom: 1px solid #22262c; } .pp-chip { display: inline-flex; align-items: center; padding: 2px 8px; border: 1px solid #3a3f46; font-size: .78rem; } .pp-whipbar { margin-bottom: 8px; } .pp-wrap .nw-btn:disabled { opacity: .4; cursor: not-allowed; }
        html[data-theme-family="modern"] :is(.pp-seg button, .pp-chip, .pp-card, .pp-badge) { border-radius: var(--m-radius-sm, 8px); } html[data-theme-family="modern"] .pp-dot { border-radius: 50%; } html[data-theme-family="modern"] :is(.pp-bar, .pp-meter, .pp-meter i) { border-radius: var(--m-radius-sm, 4px); }
        html[data-theme-family="modern"] :is(.pp-seg button, .pp-chip, .pp-card) { border-color: var(--m-border); color: var(--m-text-2); } html[data-theme-family="modern"] .pp-seg button.on { border-color: var(--m-text); color: var(--m-text); } html[data-theme-family="modern"] :is(.pp-bar, .pp-meter) { background: var(--m-surface-2); }
        html[data-theme-family="modern"] :is(.pp-post, .pp-hist, .pp-tree, .pp-table td) { border-color: var(--m-border); } html[data-theme-family="modern"] :is(.pp-post b, .pp-rule, .pp-rule > b, .pp-grid label, .pp-barrow, .pp-table th, .pp-details summary) { color: var(--m-text-3); } html[data-theme-family="modern"] :is(.pp-card b, .pp-slide output, .pp-res.win) { color: var(--m-text); } html[data-theme-family="modern"] .pp-res.win b { font-weight: 700; } html[data-theme-family="modern"] .pp-preview { border-color: var(--m-text-3); }
        html[data-theme-family="modern"]:not([data-theme-mode="dark"]) .pp-badge.good { color: #15803d; } html[data-theme-family="modern"]:not([data-theme-mode="dark"]) .pp-badge.mid { color: #a16207; } html[data-theme-family="modern"]:not([data-theme-mode="dark"]) :is(.pp-badge.bad, .pp-err, .pp-n) { color: #c62828; }`;
    document.head.appendChild(css);
})();
