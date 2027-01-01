// Generated from frontend/screens/features/electionlaw.jsx by npm run build.
// ===== 선거 › 선거법 · 선거관리 =====
// 의혹 · 수사 · 기소 · 재판 · 확정판결을 나누어 진행하고, 불이익(당선 무효 · 피선거권 · 공직 제한 · 벌금)은 확정판결에서만 준다.
// 선거관리기관의 부패도 · 예산 · 감사 · 선거 사고는 이미 있는 것(국가 › 권력의 integrity · commission)을 읽는다. 여기서 다시 만들지 않는다.
/* global gameSession, simState, simulate, refreshUI, districtMemberLabel, districtBaseKey, districtSyncSeatResultFromMembers, seatKeyFor, formatNationDate, i18n */
(function () {
    'use strict';
    const P = window.HemiKit, E = P && P.mods.districting;
    if (!P || !E)
        return;
    const { H, r1, clamp, num, arr, obj, sum, same, signed, newId } = P;
    const { violations: V, commission: C, process: S } = HemiElection.electoral;
    const mod = (k) => P.mods[k];
    const depth = () => HemiPlay.depth('politics');
    const PARTY_KINDS = ['tamper', 'finance', 'officials'];
    const fresh = () => ({ law: V.baseLaw(), cases: [], bans: [], vacant: [], elected: {}, general: [], began: null, log: [] });
    const M = P.module({
        key: 'electionlaw', text: 'sim.elaw.', main: 'vote', sub: 'electionlaw', after: 'subTabDistricting',
        fresh, views: ['body', 'cases', 'bans', 'law', 'log'], lock: 'elections', play: (p) => !/^d\/law/.test(p), clean, day,
        count: (v) => (v === 'cases' ? live().filter((c) => c.stage !== 'hidden').length : v === 'bans' ? D().bans.filter((b) => b.status === 'active').length : 0),
        view: { body: viewBody, cases: viewCases, bans: viewBans, law: viewLaw, log: viewLog },
        on: {
            audit() {
                mod('links')?.def.on.audit?.('election');
                M.log('audit', L('lAudit'));
            },
            probe(v) {
                // 자료 보전 명령 — 단서를 조금 더 모으지만 정부가 제 사건에 쓰면 신뢰가 깎인다
                const c = D().cases.find((x) => same(x.id, v));
                if (!c || c.stage !== 'suspicion' || c.asked)
                    return false;
                c.asked = true;
                c.proof = clamp(c.proof + (c.truth ? 12 : -6));
                E.api.commissionShift(c.government ? 1 : -1, c.government ? 2 : -1);
                M.log('probe', L('lProbe', { n: c.label }));
            },
            file() {
                const list = seats(), s = list.find((x) => x.id === document.getElementById('elSeat')?.value), kind = document.getElementById('elKind')?.value;
                if (!s || !V.kinds.includes(kind))
                    return P.toast(L('noSeat')), false;
                // 고발은 단서일 뿐이다. 사실인지는 아직 아무도 모른다
                const truth = gameSession.random() < 0.4;
                add(s, kind, { truth, proof: truth ? 18 + 22 * gameSession.random() : 4 + 22 * gameSession.random() });
            },
            pardon(v) { showCustomConfirm(L('askPardon', costText(v)), () => { mercy(v, 'pardoned'); M.done(); }); return false; },
            restore(v) { showCustomConfirm(L('askRestore', costText(v)), () => { mercy(v, 'restored'); M.done(); }); return false; },
            byNow() { byElections(true); },
            drop(v) { D().cases = D().cases.filter((c) => !(same(c.id, v) && (c.stage === 'final' || c.stage === 'closed'))); },
        },
    });
    const D = () => M.D, L = M.L;
    const live = () => D().cases.filter((c) => c.stage !== 'final' && c.stage !== 'closed');
    function clean(d) {
        d.law = V.restoreLaw(d.law);
        d.cases = arr(d.cases).map((c) => V.restoreCase(c)).filter(Boolean).slice(0, 120);
        d.bans = arr(d.bans).filter((b) => b && b.id && ['active', 'expired', 'pardoned', 'restored'].includes(b.status))
            .map((b) => ({ ...b, name: String(b.name || ''), person: String(b.person ?? ''), party: String(b.party ?? ''), until: Number.isFinite(b.until) ? b.until : null, office: Number.isFinite(b.office) ? b.office : null }));
        d.vacant = arr(d.vacant).filter((v) => v && v.key && ['house', 'senate', 'third'].includes(v.ch)).map((v) => ({ ...v, days: num(v.days, 60, 0, 1000) }));
        d.elected = obj(d.elected);
        d.general = arr(d.general).map(String);
    }
    // ---- 나라 상태 ----
    const links = () => mod('links')?.D;
    const tie = (a, b) => { try {
        return window.HemiPowerNetwork?.tie?.(a, b) || null;
    }
    catch (e) {
        return null;
    } };
    const efficiency = (id) => { const a = links()?.integrity?.[id]; return a ? HemiElection.spillovers.efficiency(a) : 70; };
    /**
     * 수사 · 기소 · 재판의 조건. 유착은 이미 부패도(integrity.level)에 들어 있으므로 여기서 또 곱하지 않고,
     * 권력집단 관계(프로젝트 B)에서는 기관이 정부를 두려워하는 정도만 읽는다. 없으면 0.
     */
    function justice() {
        const c = E.api.conditions(), fear = num(tie('police', 'cabinet')?.fear, 0, 0, 100);
        const prosecution = clamp(0.6 * c.courts + 0.4 * (100 - num(links()?.integrity?.police?.level, 15)));
        return { police: efficiency('police'), prosecution, courts: c.courts, freedom: c.freedom, capture: Math.max(0, fear - 40) * (100 / 60) };
    }
    function body() {
        const d = links(), a = obj(d?.integrity?.election), c = obj(d?.commission);
        return {
            independence: num(c.independence, 75), trust: num(c.trust, 70), expertise: num(a.expertise, 100), staff: num(a.staff, 100),
            funds: num(a.coverage ?? a.budget, 100), corruption: num(a.level, 15), ties: num(a.ties, 0),
        };
    }
    const agencies = () => {
        const b = body(), j = justice(), trust = (id) => clamp(efficiency(id));
        return [
            { id: 'election', independence: r1(b.independence), capacity: r1(C.capacity(b)), trust: r1(b.trust) },
            { id: 'police', independence: r1(clamp(100 - num(links()?.integrity?.police?.level, 15))), capacity: r1(j.police), trust: r1(trust('police')) },
            { id: 'prosecution', independence: r1(j.prosecution), capacity: r1(j.police), trust: r1((j.prosecution + j.courts) / 2) },
            { id: 'court', independence: r1(j.courts), capacity: r1(efficiency('court')), trust: r1((j.courts + trust('court')) / 2) },
        ];
    };
    // ---- 자리 ----
    const people = () => window.HemiPeople;
    const govOf = (pid) => { const p = P.partyById(pid); return !!p && P.isGov(p); };
    function seats(ch) {
        return arr(people()?.seats()).filter((s) => (s.kind === 'district' || s.kind === 'list') && (!ch || s.key.split(':')[1] === ch)).map((s) => {
            const [kind, at, ...rest] = s.key.split(':');
            return { id: s.key, kind: kind === 'd' ? 'district' : 'list', ch: at, key: rest.join(':'), pid: s.partyId, name: s.name(), person: s.obj.personId != null ? String(s.obj.personId) : '', label: s.label, government: govOf(s.partyId), margin: 30 };
        });
    }
    function add(s, kind, o) {
        const c = V.newCase(newId('v'), kind, { government: s.government, ...o }, gameSession.random);
        Object.assign(c, { ch: s.ch || '', at: s.key || '', seat: s.kind, seatId: s.id || '', pid: s.pid, name: s.name || '', person: s.person || '', label: s.label, key: P.nowKey() });
        D().cases.unshift(c);
        trim();
        if (c.stage !== 'hidden')
            M.log('suspicion', L('lSuspicion', { n: c.label, k: L('k_' + kind) }));
        return c;
    }
    // 끝난 사건은 오래된 것부터 지운다
    function trim() {
        const done = D().cases.filter((c) => c.stage === 'final' || c.stage === 'closed');
        if (D().cases.length > 120) {
            const old = new Set(done.slice(-(D().cases.length - 120)));
            D().cases = D().cases.filter((c) => !old.has(c));
        }
    }
    // 반영된 총선의 당선자들 — 득표 차는 그 선거의 개표 기록에서
    function margins(ch) {
        const r = simState.elecRecords.find((x) => x.chamberType === ch), out = new Map();
        arr(r?.review?.returns?.districts).forEach((d) => {
            const v = arr(d.votes).map((x) => Number(x.w) || 0).sort((a, b) => b - a), all = sum(v);
            if (all > 0)
                out.set(d.key, (100 * (v[0] - (v[1] || 0))) / all);
        });
        return out;
    }
    function inspect(ch) {
        const gap = margins(ch), list = seats(ch).map((s) => ({ ...s, margin: s.kind === 'district' ? gap.get(districtBaseKey(ch, s.key)) ?? 30 : 30 }));
        const by = new Map(list.map((s) => [s.id, s]));
        V.intake(list, { corruption: num(links()?.integrity?.assembly?.level, 15), freedom: E.api.conditions().freedom, whistle: D().law.whistle }, gameSession.random)
            .forEach((x) => add(by.get(x.id), x.kind, x));
    }
    // 부정선거 시도의 결과 — 발각되면 수사가 시작되고, 들키지 않았으면 숨은 사건으로 남아 나중에 드러날 수 있다
    P.wrap('HemiFraudOutcome', function (o, a) {
        const r = o.apply(this, a);
        arr(a[0]?.ops).forEach((x) => {
            const p = P.partyById(x.partyId);
            if (!p || !(x.boostPct > 0 || x.rigged > 0))
                return;
            const s = { kind: 'party', ch: a[0].chamber, pid: p.id, name: '', label: L('partyCase', { p: p.name }), government: P.isGov(p) };
            add(s, 'tamper', x.caught ? { truth: true, proof: 70, severity: 9, stage: 'investigation' } : { truth: true, proof: 25, severity: 9, stage: 'hidden' });
        });
        return r;
    });
    // ---- 확정판결의 결과 ----
    const yearsOn = (n) => (P.nowKey() && n > 0 ? P.keyAdd(P.nowKey(), Math.round(n * 365.25)) : null);
    function punish(c) {
        const s = V.sanction(c, D().law), party = P.partyById(c.pid), text = [];
        if (s.jail)
            text.push(L('sJail', { n: s.jail }));
        if (s.fine)
            text.push(L('sFine', { n: Math.round(s.fine) }));
        if (s.annul && c.seat !== 'party') {
            if (removeSeat(c))
                text.push(L('sAnnul'));
            if (c.name || c.person) {
                const b = { id: newId('b'), name: c.name, person: c.person, party: String(c.pid ?? ''), from: P.nowKey(), until: yearsOn(s.years), office: yearsOn(s.office), reason: c.kind, severity: c.severity, caseId: c.id, status: 'active' };
                if (s.years > 0) {
                    D().bans.unshift(b);
                    text.push(L('sBan', { n: r1(s.years) }));
                }
                if (s.office > 0)
                    leaveOffice(b, text);
            }
        }
        if (s.party && party) {
            const rec = window.HemiPartyPolitics?.rec?.(party.id);
            if (rec && rec.funds > 0) {
                const fine = Math.round((rec.funds * s.party) / 100);
                rec.funds -= fine;
                text.push(L('sParty', { n: fine.toLocaleString() }));
            }
            P.addProb(party.id, -r1(c.severity / 6));
        }
        if (c.kind === 'officials' || c.kind === 'tamper')
            E.api.commissionShift(-2, -3);
        if (c.government)
            P.addAppr(-r1(c.severity / 5));
        E.api.emit({ kind: 'conviction', actor: 'court', target: c.government ? 'cabinet' : 'assembly', weight: c.severity / 10 });
        window.HemiNews?.publishNew?.({ outlet: L('press'), title: L('nConvict', { n: c.label }), body: L('k_' + c.kind) + '\n' + text.join(' · ') });
        M.log('final', L('lFinal', { n: c.label }), text.join(' · '));
    }
    const sitting = (c) => seats(c.ch).find((s) => s.id === c.seatId && same(s.pid, c.pid) && (!c.name || !s.name || s.name === c.name));
    function removeSeat(c) {
        const s = sitting(c);
        if (!s)
            return false;
        if (s.kind === 'list') {
            // 비례대표는 같은 명부의 다음 사람이 잇는다 — 의석은 정당에 남고 사람만 바뀐다
            people().unassign(s.id);
            return true;
        }
        try {
            gameSession.send({ type: 'member.vacate', ref: { type: 'district', chamber: s.ch, key: s.key } });
        }
        catch (e) {
            return false;
        }
        D().vacant.push({ ch: s.ch, key: s.key, days: D().law.byElection, caseId: c.id });
        districtSyncSeatResultFromMembers(s.ch, districtBaseKey(s.ch, s.key));
        simulate();
        refreshUI();
        return true;
    }
    function leaveOffice(b, text) {
        const now = P.nowKey();
        arr(people()?.seats()).filter((s) => s.kind === 'cabinet' && V.unfitForOffice([b], { name: s.name(), person: s.obj.personId }, now)).forEach((s) => {
            people().unassign(s.key);
            text.push(L('sOffice', { t: s.label }));
        });
    }
    // 재보궐선거 — 선거 › 총선의 보궐선거와 같은 공식을 쓴다. 기다리는 날수가 0이면 사람이 직접 치른다
    function byElections(now) {
        const due = D().vacant.filter((v) => simState.districtMembers[v.ch]?.[v.key]?.vacant && (now || (D().law.byElection > 0 && v.days <= 0)));
        for (const ch of new Set(due.map((v) => v.ch))) {
            const keys = due.filter((v) => v.ch === ch).map((v) => ({ key: v.key, base: districtBaseKey(ch, v.key) }));
            const filled = HemiElection.constituencies.fillVacancies(simState, ch, keys, window.elecSimulateDistricts(ch));
            if (!filled.length)
                continue;
            new Set(filled.map((f) => f.base)).forEach((base) => districtSyncSeatResultFromMembers(ch, base));
            M.log('by', L('lBy', { ch: P.chName(ch) }), filled.map((f) => districtMemberLabel(ch, f.key) + ': ' + f.party.name).join(' · '));
            simulate();
            refreshUI();
        }
        D().vacant = D().vacant.filter((v) => simState.districtMembers[v.ch]?.[v.key]?.vacant);
    }
    // ---- 사면 · 복권 ----
    const cost = (b) => V.mercyCost(num(b.severity, 5), govOf(b.party), E.api.conditions().freedom);
    const costText = (id) => {
        const b = D().bans.find((x) => same(x.id, id)), c = b ? cost(b) : { approval: 0, courts: 0, trust: 0 };
        return { n: b?.name || '', a: signed(c.approval), c: signed(c.courts), t: signed(c.trust) };
    };
    function mercy(id, how) {
        const b = D().bans.find((x) => same(x.id, id));
        if (!b || !D().law.pardon || (how === 'pardoned' ? b.status !== 'active' : !['active', 'pardoned'].includes(b.status)))
            return false;
        const c = cost(b), court = mod('court')?.D;
        b.status = how;
        P.addAppr(r1(c.approval));
        if (court?.judges?.length)
            court.indep = r1(clamp(num(court.indep, 50) + c.courts));
        E.api.commissionShift(0, c.trust);
        E.api.emit({ kind: 'pardon', actor: 'cabinet', target: 'court', weight: num(b.severity, 5) / 10 });
        M.log('mercy', L(how === 'pardoned' ? 'lPardon' : 'lRestore', { n: b.name }), L('costLine', costText(id)));
        return true;
    }
    // ---- 후보 등록 심사 ----
    const ineligible = (who) => V.barred(D().bans, who, P.nowKey());
    // 총선 지역구 후보 명단에서 피선거권이 없는 사람을 뺀다
    function screen(ch) {
        const list = obj(people()?.candidates?.[ch]), out = [];
        Object.entries(list).forEach(([key, ids]) => {
            const ok = arr(ids).filter((id) => {
                const p = people().people.find((x) => same(x.id, id));
                if (!p || !ineligible({ name: p.name, person: p.id }))
                    return true;
                out.push(p.name);
                return false;
            });
            if (ok.length !== arr(ids).length)
                list[key] = ok;
        });
        if (out.length)
            M.log('screen', L('lScreen', { n: out.join(', ') }));
    }
    // 대선 · 총리 선거 — 등록이 거부되면 정당은 이름 없는 대체 후보로 나선다
    P.wrap('resolveElectionCandidate', function (o, a) {
        const r = o.apply(this, a);
        return r && r.name && ineligible({ name: r.name }) ? { name: '', photo: '', barred: r.name } : r;
    });
    function elected(chs) { chs.forEach((ch) => { D().elected[ch] = P.nowKey() || 1; }); }
    // ---- 날짜 ----
    // 선거와 무관한 중한 유죄(국가 › 정치인)도 법이 정하면 피선거권을 막는다. 처음 켰을 때 있던 유죄는 소급하지 않는다
    function general(first) {
        const ex = mod('politicians')?.D?.ex;
        if (!ex)
            return;
        Object.entries(ex).forEach(([id, e]) => arr(e.cases).forEach((c) => {
            if (c.status !== 'guilty' || D().general.includes(String(c.id)))
                return;
            D().general.push(String(c.id));
            if (D().general.length > 400)
                D().general.shift();
            if (first || !D().law.general || !(c.sev >= 5))
                return;
            const p = people()?.people.find((x) => same(x.id, id));
            if (!p?.name || !(D().law.ban > 0))
                return;
            D().bans.unshift({ id: newId('b'), name: p.name, person: String(id), party: String(p.partyId ?? ''), from: P.nowKey(), until: yearsOn(D().law.ban), office: yearsOn(D().law.office), reason: 'general', severity: c.sev, caseId: '', status: 'active' });
            M.log('general', L('lGeneral', { n: p.name }), c.title);
        }));
    }
    function day(c) {
        const law = D().law, state = E.api.conditions();
        if (!D().began) {
            D().began = c.before;
            general(true);
        }
        else
            general();
        Object.keys(D().elected).forEach((ch) => { delete D().elected[ch]; inspect(ch); });
        const j = justice();
        D().cases.slice().forEach((x) => {
            if (x.stage === 'final' || x.stage === 'closed')
                return;
            for (const s of V.progress(x, c.days, law, j, gameSession.random)) {
                if (s === 'charge')
                    E.api.emit({ kind: 'charge', actor: 'prosecution', target: x.government ? 'cabinet' : 'assembly', weight: x.severity / 10 });
                if (s === 'final' && x.outcome === 'convicted')
                    punish(x);
                else if (s === 'final') {
                    E.api.emit({ kind: 'acquittal', actor: 'court', target: x.government ? 'cabinet' : 'assembly', weight: x.severity / 10 });
                    M.log('final', L('lAcquit', { n: x.label }));
                }
                else
                    M.log(s, L(s === 'closed' ? 'lClosed' : 'lStage', { n: x.label, s: L('st_' + s), o: L('o_' + (x.outcome || 'none')) }));
            }
        });
        if (c.months > 0) {
            const chance = 1 - (1 - V.exposure({ freedom: state.freedom, courts: state.courts, whistle: law.whistle, collusion: body().ties })) ** c.months;
            D().cases.filter((x) => x.stage === 'hidden').forEach((x) => {
                if (gameSession.random() >= chance)
                    return;
                x.stage = 'suspicion';
                x.days = 30;
                x.proof = clamp(x.proof + 15);
                E.api.emit({ kind: 'commission-whistle', actor: 'election', target: 'cabinet', weight: 0.6 });
                M.log('whistle', L('lWhistle', { n: x.label }));
            });
            const com = links()?.commission;
            if (com && law.appoint) {
                const before = com.independence;
                com.independence = C.appointmentDrift(num(com.independence, 75), law.appoint, state.courts, state.freedom, c.months);
                if (before >= 35 && com.independence < 35)
                    E.api.emit({ kind: 'commission-capture', actor: 'cabinet', target: 'election', weight: 0.8 });
            }
            // 견제가 약한 정부는 제 편을 사면한다 — 플레이어가 사면권을 직접 쓰는 단계에서는 하지 않는다
            if (law.pardon && depth() === 'auto')
                D().bans.filter((b) => b.status === 'active' && govOf(b.party)).forEach((b) => {
                    if (gameSession.random() < 0.05 * c.months * (1 - state.courts / 100) * (1 - state.freedom / 200))
                        mercy(b.id, 'restored');
                });
        }
        V.expire(D().bans, c.now).forEach((b) => M.log('expire', L('lExpire', { n: b.name })));
        D().vacant.forEach((v) => { v.days -= c.days; });
        byElections();
    }
    // ---- 화면 ----
    const stageLine = (c) => {
        const order = ['suspicion', 'investigation', 'charge', 'trial', 'appeal', 'final'], at = c.stage === 'closed' ? -1 : order.indexOf(c.stage);
        return HemiGameUI.jsx("ol", { className: "dt-steps" }, order.map((s, i) => HemiGameUI.jsx("li", { "aria-current": i === at ? 'step' : undefined }, L('st_' + s))));
    };
    function caseCard(c) {
        const s = V.sanction(c, D().law), ended = c.stage === 'final' || c.stage === 'closed';
        return H.card(HemiGameUI.jsx(HemiGameUI.Fragment, null,
            HemiGameUI.jsx("div", { className: "nw-row" },
                HemiGameUI.jsx("b", null, c.label),
                H.badge(c.stage === 'final' ? L('o_' + c.outcome) : c.stage === 'closed' ? L('o_' + c.outcome) : L('notProven'), c.outcome === 'convicted' ? 'bad' : ended ? 'good' : '')),
            H.dim(L('k_' + c.kind) + ' · ' + L('severity', { n: c.severity }) + ' · ' + P.dateText(c.key)),
            c.stage === 'closed' ? '' : stageLine(c),
            !ended ? H.meter(c.proof, L('proof'), '') : '',
            !ended ? H.dim(L('sth_' + c.stage) + ' ' + L('left', { n: c.days })) : '',
            c.verdicts.length ? H.table([L('court'), L('verdict')], c.verdicts.map((v) => [L('courtN', { n: v.court }), v.guilty ? (v.jail ? L('sJail', { n: v.jail }) : L('sFine', { n: Math.round(v.fine) })) : L('o_acquitted')])) : '',
            s.annul ? H.dim(L('effect') + ' ' + [c.seat !== 'party' ? L('sAnnul') : '', s.years ? L('sBan', { n: r1(s.years) }) : ''].filter(Boolean).join(' · ')) : '',
            H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                c.stage === 'suspicion' && !c.asked && depth() !== 'auto' ? H.btn('probe', L('probe'), '', c.id) : '',
                ended ? H.btn('drop', L('hide'), '', c.id) : ''))));
    }
    function viewCases() {
        const open = live().filter((c) => c.stage !== 'hidden'), done = D().cases.filter((c) => c.stage === 'final' || c.stage === 'closed'), list = depth() === 'full' ? seats() : [];
        return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            H.dim(L('casesH')),
            D().vacant.length ? H.card(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                HemiGameUI.jsx("b", null, L('vacantT', { n: D().vacant.length })),
                H.dim(D().vacant.map((v) => districtMemberLabel(v.ch, v.key) + (D().law.byElection > 0 ? ' · ' + L('left', { n: Math.max(0, v.days) }) : '')).join(', ')),
                H.row(H.btn('byNow', L('byNow'), 'nw-primary')))) : '',
            open.length ? open.map(caseCard) : H.empty(L('noCases')),
            list.length ? HemiGameUI.jsx("details", { className: "nw-card", "data-k": "file" },
                HemiGameUI.jsx("summary", null, L('fileT')),
                H.dim(L('fileH')),
                H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    HemiGameUI.jsx("label", { className: "pvk-f pvk-wide" },
                        HemiGameUI.jsx("span", null, L('seat')),
                        HemiGameUI.jsx("select", { id: "elSeat", className: "nw-in", "aria-label": L('seat') }, list.map((s) => HemiGameUI.jsx("option", { value: s.id },
                            s.label,
                            s.name ? ' · ' + s.name : '')))),
                    HemiGameUI.jsx("label", { className: "pvk-f" },
                        HemiGameUI.jsx("span", null, L('kind')),
                        HemiGameUI.jsx("select", { id: "elKind", className: "nw-in", "aria-label": L('kind') }, V.kinds.map((k) => HemiGameUI.jsx("option", { value: k }, L('k_' + k))))))),
                H.row(H.btn('file', L('file')))) : '',
            done.length ? HemiGameUI.jsx("details", { className: "nw-card", "data-k": "done" },
                HemiGameUI.jsx("summary", null, L('doneT', { n: done.length })),
                HemiGameUI.jsx("div", { className: "pvk-list" }, done.slice(0, 40).map(caseCard))) : ''));
    }
    function viewBans() {
        const l = D().bans, can = D().law.pardon && depth() !== 'auto';
        return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            H.dim(L('bansH')),
            l.length ? l.map((b) => H.card(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                HemiGameUI.jsx("div", { className: "nw-row" },
                    HemiGameUI.jsx("b", null, b.name || L('unnamed')),
                    H.badge(L('b_' + b.status), b.status === 'active' ? 'bad' : 'good')),
                H.dim((P.partyById(b.party)?.name ? P.partyById(b.party).name + ' · ' : '') + L(b.reason === 'general' ? 'k_general' : 'k_' + b.reason)),
                H.stat([[L('electBan'), b.status === 'restored' ? L('none') : b.until ? P.dateText(b.until) : L('forever')], [L('officeBan'), b.status !== 'active' ? L('none') : b.office ? P.dateText(b.office) : L('forever')]]),
                can && ['active', 'pardoned'].includes(b.status) ? H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    b.status === 'active' ? H.btn('pardon', L('pardon'), '', b.id) : '',
                    H.btn('restore', L('restore'), '', b.id))) : ''))) : H.empty(L('noBans'))));
    }
    function viewBody() {
        const b = body(), state = E.api.conditions(), records = simState.elecRecords.slice(0, 6), last = records[0] ? C.classify(records[0]) : { fraud: 'none', error: 'none', doubt: 0 };
        const t = C.publicTrust(b, last, state.freedom), q = C.evidenceQuality(b, D().law.custody), a = obj(links()?.integrity?.election);
        const why = [['tBase', t.base], ['tDoubt', t.doubts], ['tError', t.error], ['tFraud', t.fraud]].filter(([, v], i) => !i || Math.abs(v) >= 0.1);
        return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            H.stat([[L('independence'), r1(b.independence)], [L('capacity'), r1(C.capacity(b))], [L('evidence'), r1(q)], [L('corruption'), a.checked || a.published || depth() === 'full' ? r1(b.corruption) : L('unchecked')], [L('staff'), r1(b.staff)], [L('funds'), r1(b.funds)]]),
            H.meter(t.value, L('believe'), t.value < 40 ? 'bad' : t.value < 60 ? 'mid' : 'good'),
            H.table([L('cause'), L('effect')], why.map(([k, v], i) => [L(k), i ? signed(v) : r1(v)])),
            H.sec(L('splitT'), records.length ? H.table([L('election'), L('cFraud'), L('cError'), L('cDoubt')], records.map((r) => { const f = C.classify(r); return [`${r.title} ${r.year} · ${r.chamber}`, L('f_' + f.fraud), L('e_' + f.error), `${f.doubt}/40`]; })) : H.dim(L('noRecords')), L('splitH')),
            H.sec(L('auditT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                a.pending ? H.dim(L('auditing', { n: a.pending })) : a.finding && a.finding !== 'none' ? H.dim(i18n('sim.integrity.' + a.finding)) : '',
                H.row(H.btn('audit', L('audit'), 'nw-primary', null, !!a.pending || a.finding === 'breach' || !links())),
                H.dim(L('auditH'))))));
    }
    function viewLaw() {
        const l = D().law, n = (k, a, b, u) => H.num('d/law/' + k, l[k], a, b, 1, L('l_' + k), u);
        return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            H.dim(L('lawH')),
            H.sec(L('penaltyT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    n('fine', 1, 365, L('dayFine')),
                    n('ban', 0, 50, L('years')),
                    n('jailBan', 0, 50, L('years')),
                    n('office', 0, 50, L('years')))),
                H.dim(L('fineH')),
                ['party', 'general', 'pardon'].map((k) => H.check('d/law/' + k, l[k], L('l_' + k))))),
            H.sec(L('courtT'), H.grid(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                n('courts', 1, 3),
                n('limit', 30, 3650, L('days')),
                n('byElection', 0, 730, L('days')))), L('byH')),
            H.sec(L('bodyT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.grid(H.sel('d/law/appoint', l.appoint, ['', 'government', 'legislature', 'mixed'].map((k) => [k, L('ap_' + (k || 'same'))]), L('l_appoint'))),
                H.slide('d/law/custody', L('l_custody'), l.custody, L('custodyH')),
                H.check('d/law/whistle', l.whistle, L('l_whistle'))))));
    }
    function viewLog() {
        const l = D().log.slice().reverse().slice(0, 150);
        return l.length ? H.log(l) : H.empty(L('noLog'));
    }
    M.api = { screen, elected, agencies, ineligible, justice, body, seats, add, mercy, punish, byElections };
})();
