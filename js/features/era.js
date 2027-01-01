// Generated from frontend/screens/features/era.jsx by npm run build.
// ===== 시대와 체제 (시대 확장 아키텍처) — 국가 › 역사와 시대 =====
// 계산은 모두 frontend/src/core/eras(TypeScript)에 있고, 여기서는 게임의 다른 화면과 잇고 조작을 받는다.
//   켜기 전에는 세이브에 칸을 만들지 않고 경제 · 메뉴 · 글자 어디에도 영향을 주지 않는다. 현대 시나리오와 예전 세이브는 그대로다.
//   내용(시대 · 제도 · 기술 …)은 기본 자료에 켜진 모드와 시나리오의 era 칸을 불러오는 순서대로 얹는다 (js/scriptmods.js). DLC 몫은 HemiDlc가 연다.
/* global i18n, showCustomConfirm, updateDispInfoBar, advanceNationDate */
(function () {
    'use strict';
    const P = window.HemiKit;
    if (!P)
        return;
    const { H, num, arr, obj, sum, clamp, r1, same } = P;
    const E = HemiElection.eras;
    const VIEWS = ['overview', 'order', 'economy', 'tech', 'paths', 'record', 'content'];
    const fresh = () => ({ on: false, state: null, mods: [], market: false, sectors: false, goods: null, seated: 0, bill: '', log: [] });
    const D = () => M.D, S = () => M.D.state, on = () => !!(M.D.on && M.D.state), me = () => S()?.countries[S().home];
    let revision = 0;
    // ---- 자료 ----
    let packs = [], merged = null, owned = '';
    const access = () => [...HemiDlc.catalog.content.keys()].map((id) => id + HemiDlc.available(id)).join();
    function load() {
        const list = window.HemiScriptMods?.eraPacks?.() || [], now = access();
        if (merged && owned === now && list.length === packs.length && list.every((m, i) => m.pack === packs[i].pack))
            return merged;
        packs = list;
        owned = now;
        merged = E.mergePacks(E.sourcesOf(list), HemiDlc.available);
        revision++;
        if (on())
            settleIn();
        return merged;
    }
    const content = () => load().content;
    const lang = () => HemiLang.lang;
    const names = E.namer({ lang, has: HemiLang.has, t: i18n }), { text, builtIn } = names, nameOf = (section, id) => names.name(content(), section, id), textOf = (section, id) => names.describe(content(), section, id);
    const actorName = () => nameOf('actors', content().bodies.get(content().governments.get(me().government)?.body)?.actor || '');
    const body = () => content().bodies.get(content().governments.get(me()?.government)?.body || '') || null;
    const metric = (k) => L('m_' + k);
    // ---- 다른 화면 읽기 ----
    const rows = () => window.HemiHistory?.ranking?.rows || [];
    const homeId = () => String(rows().find((r) => r.self)?.id ?? 'home');
    const nationName = () => document.getElementById('nationNameInput')?.value.trim() || L('ourCountry');
    const countryName = (id) => (id === S().home ? nationName() : rows().find((r) => same(r.id, id))?.name || id);
    const depth = () => HemiPlay.depth('politics');
    const external = () => {
        const press = window.HemiMedia?.state?.press, e = window.HemiEconomy?.ready ? window.HemiEconomy.state.nat : null;
        return {
            legitimacy: P.appr(),
            ...(press && allowed('press') ? { information: 100 - num(press.freedom, 50) } : {}),
            ...(e ? { commerce: clamp(50 + 4 * (num(e.growth, 2) - 2), 20, 80) } : {}),
        };
    };
    function others() {
        const list = rows().filter((r) => !r.self), world = window.HemiForeign?.world, own = world?.countries[world.home]?.profile;
        return list.slice(0, E.LIMITS.countries - 1).map((r) => {
            const p = world?.countries[String(r.id)]?.profile;
            return { id: String(r.id), name: r.name, gap: p && own ? clamp(6 * Math.log2(Math.max(0.05, p.percapita) / Math.max(0.05, own.percapita)), -18, 18) : 0 };
        });
    }
    // ---- 시작과 끝 ----
    function starts() {
        return [...content().starts.values()];
    }
    function begin(id, o = {}) {
        const c = content(), start = c.starts.get(id);
        if (!start)
            return false;
        D().state = null;
        const metrics = obj(start.metrics), shift = (g) => Object.fromEntries(['schooling', 'commerce', 'industry', 'transport', 'literacy'].map((k) => [k, clamp(num(metrics[k], 50) + g)]));
        const s = E.createState(c, { ...start, alternate: o.alternate ?? start.alternate }, {
            seed: Math.floor(gameSession.random() * 2 ** 31), home: homeId(),
            others: others().map((x) => ({ id: x.id, name: x.name, ...(x.gap ? { start: { metrics: shift(x.gap) } } : {}) })),
        });
        Object.assign(D(), { on: true, state: s, mods: packs.map((m) => m.id), market: !!o.market, sectors: !!o.sectors, seated: P.nowKey() || 0, bill: '' });
        if (o.date !== false && start.date)
            setDate(start.date);
        applySystem();
        // 지금 게임의 지지율 · 경기 · 언론을 시작 상태의 일부로 삼아, 가만히 두면 움직이지 않게 한다
        E.settle(c, me(), external());
        if (D().sectors)
            shapeEconomy(1);
        M.log('start', L('e_start', { a: nameOf('starts', id) }), '');
        settleIn();
        M.touched = true;
        return true;
    }
    function setDate(d) {
        [['nationDateYear', d.year], ['nationDateMonth', d.month || 1], ['nationDateDay', d.day || 1]].forEach(([id, v]) => {
            const e = document.getElementById(id);
            if (e)
                e.value = v;
        });
        updateDispInfoBar();
    }
    function stop() {
        if (D().goods && window.HemiForeign?.world)
            HemiElection.international.setGoods(window.HemiForeign.world, D().goods.list, D().goods.inputs);
        M.D = { ...fresh(), log: D().log };
        settleIn();
    }
    // 정부 형태 — 기존 정부 형태 화면 가운데 맞는 것을 쓴다 (군주정은 군주제로)
    function applySystem() {
        const sys = content().governments.get(me().government)?.system;
        if (sys && typeof window.setGovType === 'function' && simState.govType !== sys)
            window.setGovType(sys);
    }
    // 세계 시장의 품목을 지금 있는 품목과 생산 방식으로 바꾼다
    let goodsKey = '';
    function market() {
        const w = window.HemiForeign?.world;
        if (!on() || !D().market || !w)
            return;
        const X = HemiElection.international, r = E.read(me()), list = E.goodsOf(content(), r).map((g) => ({ storable: true, strategic: false, essential: false, source: 'manuf', final: 1, elasticity: 0.5, bulk: 1, tradable: 0.9, loss: 0.002, specific: 0.5, ...g, name: nameOf('goods', g.id) })), key = list.map((g) => g.id).join();
        if (key === goodsKey && w.goods.map((g) => g.id).join() === key)
            return;
        if (!D().goods)
            D().goods = { list: P.copy(w.goods), inputs: P.copy(w.inputs) };
        goodsKey = key;
        if (w.goods.map((g) => g.id).join() === key)
            return;
        const ids = new Set(list.map((g) => g.id)), best = E.production(content(), r).best;
        X.setGoods(w, list, Object.fromEntries(list.map((g) => [g.id, Object.fromEntries(Object.entries(best.get(g.id)?.inputs || {}).filter(([k]) => ids.has(k)))])));
    }
    // 산업 구조 — 지역마다의 차이는 두고 전국 평균만 경제 형태에 맞춘다
    function shapeEconomy(rate) {
        const t = content().economies.get(me().economy)?.sectors, e = window.HemiEconomy?.ready ? window.HemiEconomy.state : null;
        if (!t || !e)
            return;
        const list = Object.values(e.dist || {}).filter((d) => d.ind && d.gdp > 0), all = sum(list.map((d) => d.gdp)) || 1, goal = [t.agri, t.manuf, num(t.services) + num(t.information)].map((v) => num(v) / (sum(Object.values(t)) || 1)), now = [0, 1, 2].map((i) => sum(list.map((d) => d.gdp * d.ind[i])) / all);
        list.forEach((d) => {
            const v = d.ind.map((x, i) => x * Math.pow(Math.max(0.002, goal[i]) / Math.max(0.002, now[i]), rate)), n = sum(v) || 1;
            d.ind = v.map((x) => x / n);
        });
    }
    // ---- 메뉴 · 글자 · 날짜 ----
    const TABS = {
        elections: ['mainTabVote'],
        campaigning: ['elecSubTabCampaigning', 'elecSubTabIssues'],
        referendum: ['subTabReferendum'],
        polls: ['elecSubTabPolls'],
        press: ['elecSubTabArticles', 'elecSubTabOutlets'],
        constitution: ['subTabConstitution'],
        courts: ['mainTabCourt'],
        'economic-zones': ['subTabEconblocs'],
    };
    const allowed = (id) => {
        if (!on())
            return true;
        const f = content().features.get(id);
        return !(content().eras.get(me().era)?.deny || []).includes(id) && (!f || E.holds(E.read(me()), f.requires));
    };
    let gated = '';
    function gate() {
        const shut = Object.keys(TABS).filter((k) => !allowed(k)), key = shut.join();
        if (key === gated)
            return;
        gated = key;
        Object.entries(TABS).forEach(([k, ids]) => ids.forEach((id) => {
            const b = document.getElementById(id);
            if (!b)
                return;
            if (shut.includes(k)) {
                if (!b.hidden)
                    b.dataset.era = '1';
                b.hidden = true;
                b.style.setProperty('display', 'none', 'important');
            }
            else if (b.dataset.era) {
                delete b.dataset.era;
                b.hidden = false;
                b.style.removeProperty('display');
            }
        }));
        window.HemiSideNav?.refresh();
    }
    let worded = '';
    function words() {
        const w = on() ? E.wordsOf(content(), me(), { text, builtIn }) : {}, labels = on() ? Object.fromEntries(Object.entries(content().eras.get(me().era)?.labels || {}).map(([k, v]) => [k, text(v)]).filter((x) => x[1])) : {}, key = JSON.stringify([w, labels]);
        if (key === worded)
            return;
        const first = worded === '';
        worded = key;
        if (first && !on())
            return;
        const swap = on() ? E.rewriter(lang(), w, labels) : null;
        // 시대 자료의 이름과 설명은 이미 그 시대의 말이라 다시 바꾸지 않는다
        HemiLang.setTerms(swap && ((t, k) => (k.startsWith('era.') ? t : swap(t, k))));
        if (typeof window.refreshUI === 'function' && !applying) {
            applying = true;
            try {
                window.refreshUI();
            }
            finally {
                applying = false;
            }
        }
    }
    let applying = false;
    function dates() {
        HemiCalendar.style(!on() ? null : (y, m, d, era) => {
            if (!Number.isFinite(y))
                return '';
            const t = E.yearOf(content(), me(), y), month = HemiCalendar.monthName(m) || (lang() === 'kr' ? i18n('era.date.month', { m }) : HemiLang.month(m)), label = t.reign && !era ? i18n('era.date.reign', { name: text(t.reign.name), y: t.reign.year })
                : t.before ? text(t.calendar?.before) ? `${text(t.calendar.before)} ${t.year}` : i18n('era.date.before', { y: t.year })
                    : text(t.calendar?.after) ? `${text(t.calendar.after)} ${t.year}` : '';
            return label ? i18n('era.date.full', { era: era ? era + ' ' : '', y: label, month, d }) : '';
        });
        const box = document.getElementById('dispDateControls'), step = on() ? content().eras.get(me().era)?.step || 'month' : 'month', n = { season: Math.max(1, Math.round(HemiCalendar.months() / 4)), year: HemiCalendar.months() }[step];
        let b = document.getElementById('eraStepBtn');
        if (!n || !box)
            return b?.remove();
        if (!b) {
            b = document.createElement('button');
            b.type = 'button';
            b.id = 'eraStepBtn';
            b.className = 'dib-btn dib-word';
            b.onclick = () => advanceNationDate(+b.dataset.n, 'month');
            box.appendChild(b);
        }
        b.dataset.n = n;
        b.textContent = L('step_' + step);
        b.title = L('stepTip', { n });
        updateDispInfoBar();
    }
    // 한 번에 맞추기 — 시작 · 불러오기 · 자료가 바뀐 뒤 · 달이 지난 뒤
    function settleIn() {
        revision++;
        gate();
        dates();
        words();
        market();
        arm();
    }
    // 이 시대의 달력이 따로 있으면 시작할 때 쓴다 — 쓰던 달력을 바꾸므로 물어본다
    function calendar() {
        const cal = content().calendars.get(content().eras.get(me().era)?.calendar || '');
        if (cal?.config && window.HemiCalendarPanel?.apply)
            window.HemiCalendarPanel.apply(structuredClone(cal.config));
    }
    // ---- 전쟁 시스템(프로젝트 C)에 병종과 기술 수준을 넘긴다 ----
    const unitNames = (id) => {
        const n = content().units.get(id)?.name, t = nameOf('units', id);
        return n && typeof n === 'object' ? { ...n } : { [lang()]: t };
    };
    const army = { ...E.military(E.emptyContent(), () => null, () => undefined) };
    const provider = { id: 'era', catalog: () => live().catalog(), access: (id) => live().access(id), modifiers: (id) => live().modifiers(id) };
    const live = () => (on() ? E.military(content(), S, unitNames) : army);
    let armed = false;
    function arm() {
        const use = window.HemiWar?.useCatalog;
        if (!use || (!on() && !armed))
            return;
        use(on() && content().units.size ? provider : null);
        armed = on();
    }
    // ---- 진행 ----
    function tell(events) {
        events.filter((e) => e.country === S().home).forEach((e) => {
            const big = ['era', 'reform-done', 'reform-failed', 'path-up', 'economy'].includes(e.kind) || (e.kind === 'tech' && depth() === 'full'), title = eventText(e);
            M.log(e.kind, title, '', { major: big });
            if (big)
                window.HemiHistory?.record(title);
            if (e.kind === 'incident')
                P.toast(title);
            if (e.kind === 'reform-done' && content().governments.has(e.ref))
                applySystem();
        });
    }
    const eventText = (e) => {
        const sec = { tech: 'techs', era: 'eras', economy: 'economies', 'path-up': 'paths', 'path-down': 'paths', incident: 'rivalries', 'incident-auto': 'rivalries' }[e.kind] || (content().governments.has(e.ref) ? 'governments' : 'institutions');
        return L('e_' + e.kind.replace('-', '_'), { a: sec === 'rivalries' ? rivalName(e.ref) : nameOf(sec, e.ref) });
    };
    const rivalName = (id) => {
        for (const p of content().paths.values()) {
            const r = (p.rivalries || []).find((x) => x.id === id);
            if (r)
                return text(r.name) || builtIn('rivalries', id) || id;
        }
        return id;
    };
    const shock = (x) => {
        // 분쟁의 결과는 국정 지지율에도 남는다
        if (Math.abs(x.legitimacy) > 0.2)
            P.addAppr(r1(x.legitimacy * 0.4));
        if (x.cost)
            D().state.passed += x.cost / 25;
    };
    function month() {
        const s = S();
        others().forEach((x) => { if (!s.countries[x.id])
            E.addCountry(content(), s, x); });
        tell(E.advance(content(), s, { auto: (id) => id !== s.home || depth() === 'auto', external: external() }));
        if (D().sectors)
            shapeEconomy(1 - Math.exp(-1 / 240));
    }
    // ---- 의회 구성 ----
    const CH = 'house';
    function term() {
        const b = body();
        return b && !allowed('elections') && P.totalSeats(CH) > 0 ? b : null;
    }
    function seat(why) {
        const b = body();
        if (!b || !P.totalSeats(CH))
            return false;
        const list = P.realParties().filter((p) => p.status !== 'banned'), key = window.seatKeyFor(CH), total = sum(list.map((p) => num(p[key])));
        const out = E.compose(b.selection, list.map((p) => ({ id: String(p.id), support: P.probOf(p, CH), seats: num(p[key]), government: P.isGov(p) })), total, gameSession.random);
        list.forEach((p) => { p[key] = out[String(p.id)] || 0; });
        D().seated = P.nowKey() || D().seated;
        M.log('seat', L('e_seat', { a: nameOf('bodies', b.id), b: builtIn('selections', b.selection) }), why || '');
        window.refreshUI?.();
        return true;
    }
    function renew() {
        const b = term();
        if (!b || !(b.term > 0) || !D().seated)
            return;
        if (P.nowKey() >= HemiCalendar.addMonths(D().seated, b.term * HemiCalendar.months()))
            seat();
    }
    // ---- 개혁 ----
    const government = (id) => content().governments.has(id);
    function propose(id) {
        const c = me(), o = E.option(content(), c, id, government(id));
        if (!o || o.missing.length || c.reform)
            return false;
        const b = body();
        // 법을 정하는 의회가 있으면 의회를 거친다. 최소 단계에서는 만들지 않는다
        if (b && b.lawmaking !== 'advisory' && P.totalSeats(CH) > 0 && depth() !== 'auto') {
            const old = P.billOf(D().bill);
            if (old?.pv && !old.pv.done) {
                P.toast(L('billOpen'));
                return false;
            }
            D().bill = P.bill('era', 'reform', { id }, {
                title: L('billTitle', { a: nameOf(government(id) ? 'governments' : 'institutions', id) }),
                content: L('billText', { a: nameOf(government(id) ? 'governments' : 'institutions', id), n: o.months }),
                threshold: government(id) ? 2 / 3 : 1 / 2, kind: government(id) ? 'constitution' : 'law',
            }).id;
            return;
        }
        start(id);
    }
    function start(id) {
        if (E.beginReform(content(), me(), id, government(id), 'player'))
            M.log('reform', L('e_reform_start', { a: nameOf(government(id) ? 'governments' : 'institutions', id) }), '');
    }
    // ---- 조작 ----
    const act = {
        begin() {
            const o = M.ui.start || {}, id = o.id || starts()[0]?.id;
            if (!id)
                return false;
            begin(id, { alternate: o.alternate, market: o.market, sectors: o.sectors, date: o.date });
            if (o.calendar)
                calendar();
        },
        stop() {
            showCustomConfirm(L('stopAsk'), () => {
                stop();
                M.done();
            });
            return false;
        },
        disp() {
            M.showDisp();
            return false;
        },
        propose,
        cancel() {
            me().reform = null;
            me().metrics.legitimacy = clamp(me().metrics.legitimacy - 2, 1, 99);
        },
        focus(id) {
            me().focus = me().focus === id ? '' : id;
        },
        answer(v) {
            const [id, side] = v.split('|'), i = S().incidents.find((x) => x.id === id);
            if (!i)
                return false;
            const name = rivalName(i.rivalry);
            shock(E.resolve(S(), me(), i, side));
            M.log('incident', L('e_answer', { a: name, b: side === 'both' ? L('both') : nameOf('groups', i[side]) }), '');
        },
        audit() {
            S().audit = 6;
            S().passed += 0.1 / 25;
            M.log('audit', L('e_audit'), '');
        },
        seat() {
            if (!seat(L('early')))
                return false;
            me().metrics.legitimacy = clamp(me().metrics.legitimacy - 3, 1, 99);
        },
        tech(id) {
            M.ui.tech = id;
            M.render();
            return false;
        },
        other(id) {
            M.ui.at = id;
            M.render();
            return false;
        },
    };
    // ---- 왼쪽 화면 ----
    const pc = (v) => Math.round(100 * v) + '%';
    const shown = (k, v, m) => E.reported(me(), k, S().seed, m ?? S().month, S().audit > 0, v);
    const board = () => H.btn('disp', L('board'), 'nw-primary');
    const need = (c) => {
        const one = (x) => {
            if (x.all)
                return x.all.map(one).join(', ');
            if (x.any)
                return x.any.map(one).join(L('or'));
            if (x.not)
                return L('not', { a: one(x.not) });
            const k = Object.keys(x).find((y) => E.conditionSections[y] || y === 'metric'), t = k === 'metric' ? metric(x.metric) : nameOf(E.conditionSections[k], x[k]), scale = k === 'metric' ? 1 : 100;
            return [t, x.gte != null ? L('atLeast', { n: Math.round(x.gte * scale) }) : '', x.lte != null ? L('atMost', { n: Math.round(x.lte * scale) }) : ''].filter(Boolean).join(' ');
        };
        return arr(c).map(one).join(', ');
    };
    const effects = (e) => Object.entries(obj(e?.effects)).filter(([, v]) => Math.abs(v) >= 0.05).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).map(([k, v]) => `${metric(k)} ${v > 0 ? '▲' : '▼'}`).join(' · ');
    const tone = (k, v) => (['unrest', 'inequality'].includes(k) ? (v > 65 ? 'bad' : v > 45 ? 'mid' : 'good') : k === 'legitimacy' ? (v < 35 ? 'bad' : v < 50 ? 'mid' : 'good') : '');
    const causes = (k) => {
        const parts = E.pushes(content(), E.read(me()), k, external()), sec = { tech: 'techs', institution: 'institutions', government: 'governments', path: 'paths' };
        return parts.filter((x) => Math.abs(x.value) >= 0.04).sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, 7)
            .map((x) => `${x.value > 0 ? '▲' : '▼'} ${x.from === 'metric' ? metric(x.id) : x.from === 'policy' ? L('p_' + x.id) : sec[x.from] ? nameOf(sec[x.from], x.id) : L('c_' + x.from)}`).join(' · ') || '—';
    };
    const heading = () => {
        const c = me(), lead = Object.entries(c.paths).filter(([, p]) => p.stage === 2).map(([id]) => nameOf('paths', id));
        return (HemiGameUI.jsx("div", { className: 'nw-row era-head' },
            HemiGameUI.jsx("b", null, nameOf('eras', c.era)),
            H.badge(nameOf('governments', c.government)),
            H.badge(nameOf('economies', c.economy)),
            lead.map((x) => H.badge(x, 'good')),
            board()));
    };
    function incidents() {
        return S().incidents.map((i) => (HemiGameUI.jsx("div", { key: i.id, className: 'pp-card pvk-card', "data-incident": i.id },
            HemiGameUI.jsx("b", null, rivalName(i.rivalry)),
            HemiGameUI.jsx("div", { className: 'nw-dim' }, builtIn('rivalries', i.rivalry + '_t')),
            H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.btn('answer', L('sideWith', { a: nameOf('groups', i.a) }), '', i.id + '|a'),
                H.btn('answer', L('sideWith', { a: nameOf('groups', i.b) }), '', i.id + '|b'),
                H.btn('answer', L('mediate'), 'nw-primary', i.id + '|both'))),
            H.dim(L('incidentHint')))));
    }
    function reformCard() {
        const f = me().reform;
        if (!f)
            return null;
        const g = f.slot === 'government', o = E.option(content(), me(), f.id, g);
        return o ? (HemiGameUI.jsx("div", { className: 'pp-card pvk-card', "data-reform": f.id },
            HemiGameUI.jsx("div", { className: 'nw-row' },
                HemiGameUI.jsx("b", null, L('reforming', { a: nameOf(g ? 'governments' : 'institutions', f.id) }))),
            H.meter(clamp((100 * f.done) / o.months), L('monthsLeft', { n: Math.max(0, o.months - f.done) })),
            H.dim(L('reformRisk')),
            depth() === 'auto' ? null : H.btn('cancel', L('cancelReform')))) : null;
    }
    function optionCard(o) {
        const g = o.slot === 'government', sec = g ? 'governments' : 'institutions', e = content()[sec].get(o.id), s = o.support;
        return (HemiGameUI.jsx("details", { key: o.id, className: 'pp-card pvk-card', "data-k": 'opt-' + o.id, "data-option": o.id },
            HemiGameUI.jsx("summary", null,
                nameOf(sec, o.id),
                " ",
                HemiGameUI.jsx("small", { className: 'nw-dim' }, o.missing.length ? L('locked') : `${L('support')} ${s > 0.15 ? '▲' : s < -0.15 ? '▼' : ''} ${Math.round(100 * s)}`)),
            textOf(sec, o.id) ? H.dim(textOf(sec, o.id)) : null,
            effects(e) ? HemiGameUI.jsx("div", null, effects(e)) : null,
            HemiGameUI.jsx("div", { className: 'nw-dim' },
                L('takes', { n: o.months }),
                e.cost ? ' · ' + L('costs', { n: e.cost }) : '',
                g && e.institutions?.length ? ' · ' + L('brings', { a: e.institutions.map((i) => nameOf('institutions', i)).join(', ') }) : ''),
            o.missing.length ? H.dim(L('needs', { a: need(o.missing) })) : depth() === 'auto' ? null : H.btn('propose', L(body()?.lawmaking !== 'advisory' && P.totalSeats(CH) > 0 ? 'toAssembly' : 'decree'), 'nw-primary', o.id, !!me().reform)));
    }
    const view = {
        overview() {
            const c = me(), s = S(), lost = E.missing(content(), s), main = ['legitimacy', 'unrest', 'admin', 'central', 'industry', 'commerce', 'literacy', 'inequality'], list = depth() === 'full' || M.ui.all ? E.metricIds : main;
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                heading(),
                lost.length ? H.card(H.dim(L('lost', { n: lost.length, a: lost.slice(0, 6).map((x) => x.id).join(', ') }))) : null,
                incidents(),
                reformCard(),
                H.sec(L('reportT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    HemiGameUI.jsx("div", { className: 'nw-dim' },
                        L('accuracy', { n: pc(E.accuracy(c, s.audit > 0)) }),
                        s.audit > 0 ? ' · ' + L('auditing', { n: s.audit }) : ''),
                    list.map((k) => (HemiGameUI.jsx("details", { key: k, "data-k": 'm-' + k, className: 'era-metric', "data-metric": k },
                        HemiGameUI.jsx("summary", null, H.meter(shown(k), metric(k), tone(k, shown(k)))),
                        HemiGameUI.jsx("div", { className: 'nw-dim' }, L('mh_' + k)),
                        HemiGameUI.jsx("div", { className: 'nw-dim' },
                            L('why'),
                            " ",
                            causes(k))))),
                    H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        depth() !== 'full' ? H.check('u/all', M.ui.all, L('showAll')) : null,
                        depth() === 'auto' ? null : H.btn('audit', L('audit'), '', null, s.audit > 0)))), L('reportHint')),
                H.sec(L('policyT'), depth() === 'auto' ? H.dim(L('autoNote')) : HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    E.policyIds.filter((k) => depth() === 'full' || ['education', 'transport', 'welfare', 'control'].includes(k)).map((k) => H.slide('d/state/countries/' + s.home + '/policies/' + k, L('p_' + k), c.policies[k], L('ph_' + k))),
                    HemiGameUI.jsx("div", { className: 'nw-dim' }, L('policySum', { c: r1(E.budgetCost(content(), s)), d: pc(sum(Object.values(E.delivered(c))) / Math.max(0.01, sum(E.policyIds.map((k) => c.policies[k])) / 100) || 0) }))), L('policyHint')),
                HemiGameUI.jsx("details", { className: 'pp-card pvk-card', "data-k": 'set' },
                    HemiGameUI.jsx("summary", null, L('settings')),
                    H.check('d/state/lock', s.lock, L('lock')),
                    H.check('d/state/alternate', s.alternate, L('alternate')),
                    H.check('d/sectors', D().sectors, L('sectors')),
                    H.check('d/market', D().market, L('market')),
                    H.dim(L('alternateHint')),
                    H.btn('stop', L('stop')))));
        },
        order() {
            const c = me(), b = body(), list = E.options(content(), c), slot = M.ui.slot || 'government', old = c.institutions.find((i) => content().institutions.get(i)?.slot === slot), mine = list.filter((o) => o.slot === slot && (M.ui.locked || !o.missing.length)).sort((a, x) => a.missing.length - x.missing.length || x.support - a.support);
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                heading(),
                H.card(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    HemiGameUI.jsx("b", null, nameOf('governments', c.government)),
                    H.dim(textOf('governments', c.government)),
                    b ? H.stat([[L('bodyT'), nameOf('bodies', b.id)], [L('selectT'), builtIn('selections', b.selection)], [L('lawT'), L('law_' + (b.lawmaking || 'binding'))], [L('actorT'), actorName()]]) : null,
                    term() ? HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        H.dim(b.term > 0 ? L('termNote', { n: b.term, a: builtIn('selections', b.selection) }) : L('noTerm')),
                        depth() === 'auto' ? null : H.btn('seat', L('reseat', { a: nameOf('bodies', b.id) }))) : null)),
                reformCard(),
                H.sec(L('inForce'), HemiGameUI.jsx("div", { className: 'era-chips' }, c.institutions.map((i) => HemiGameUI.jsx("span", { key: i, className: 'pp-badge', title: effects(content().institutions.get(i)) },
                    L('slot_' + (content().institutions.get(i)?.slot || 'other')),
                    ": ",
                    nameOf('institutions', i))))),
                H.sec(L('reformT'), HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    H.row(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        H.sel('u/slot', slot, [['government', L('slot_government')], ...E.slots.map((k) => [k, L('slot_' + k)])], L('area')),
                        H.check('u/locked', M.ui.locked, L('showLocked')))),
                    old && slot !== 'other' ? H.dim(L('nowIs', { a: nameOf('institutions', old) })) : null,
                    mine.length ? mine.map(optionCard) : H.dim(L('noOption'))), L(depth() === 'auto' ? 'autoNote' : 'reformHint'))));
        },
        economy() {
            const c = me(), r = E.read(c), p = E.production(content(), r), x = E.economyInput(content(), S(), 1), e = content().economies.get(c.economy);
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                heading(),
                H.stat([[L('economyT'), nameOf('economies', c.economy)], [L('push'), `${x.level > 0 ? '+' : ''}${r1(x.level)}%`, L('pushHint')], [L('displacedT'), pc(c.displaced), L('displacedHint')]]),
                e?.sectors ? H.dim(Object.entries(e.sectors).map(([k, v]) => `${L('sec_' + k)} ${v}%`).join(' · ')) : null,
                H.sec(L('goodsT'), H.table([L('good'), L('method'), L('inputs'), L('output'), L('labor')], [...p.best].map(([id, b]) => [nameOf('goods', id), nameOf('methods', b.id), Object.keys(b.inputs).map((k) => nameOf('goods', k)).join(', ') || '—', b.value.toFixed(2), b.labor.toFixed(1)])), L('goodsHint'))));
        },
        tech() {
            const c = me(), r = E.read(c), known = E.adoption(S()), list = E.agenda(content(), r, S().alternate).map((x) => ({ ...x, done: c.progress[x.t.id] || 0, pace: E.pace(r, x, known.get(x.t.id) || 0) })).sort((a, b) => b.pace - a.pace), id = M.ui.tech || list[0]?.t.id, t = content().techs.get(id), has = c.techs.includes(id);
            const years = (x) => r1((1 - x.done) / Math.max(1e-6, x.pace) / 12);
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                heading(),
                H.stat([[L('known'), c.techs.filter((x) => content().techs.has(x)).length + ' / ' + content().techs.size], [L('research'), E.research(r).toFixed(2), L('researchHint')], [L('focusT'), c.focus ? nameOf('techs', c.focus) : L('none')]]),
                t ? H.card(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    HemiGameUI.jsx("div", { className: 'nw-row' },
                        HemiGameUI.jsx("b", null, nameOf('techs', id)),
                        H.badge(L(t.kind === 'fictional' ? 'fictional' : 'historical')),
                        t.power ? H.badge(nameOf('powers', t.power)) : null),
                    HemiGameUI.jsx("div", null, effects(t) || '—'),
                    t.requires ? H.dim(L('needs', { a: need([t.requires]) })) : null,
                    H.dim(L('spread', { n: pc(known.get(id) || 0) })),
                    !has && depth() !== 'auto' && E.holds(r, t.requires) ? H.btn('focus', L(c.focus === id ? 'unfocus' : 'focus'), 'nw-primary', id) : null)) : null,
                H.sec(L('agendaT'), list.length ? H.table([L('tech'), L('progress'), L('years'), L('share')], list.map((x) => [
                    HemiGameUI.jsx("button", { type: 'button', className: 'fx-link', "data-a": 'tech', "data-v": x.t.id },
                        nameOf('techs', x.t.id),
                        c.focus === x.t.id ? ' ★' : ''),
                    pc(x.done), years(x) > 300 ? '300+' : years(x), pc(x.share)
                ])) : H.dim(L('noTech')), L('agendaHint'))));
        },
        paths() {
            const c = me();
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                heading(),
                H.dim(L('pathsHint')),
                [...content().paths.values()].filter((p) => S().alternate || p.kind !== 'fictional').map((p) => {
                    const now = c.paths[p.id] || { z: 0, stage: 0 }, r = E.read(c), miss = E.unmet(r, p.requires);
                    return (HemiGameUI.jsx("div", { key: p.id, className: 'pp-card pvk-card', "data-path": p.id },
                        HemiGameUI.jsx("div", { className: 'nw-row' },
                            HemiGameUI.jsx("b", null, nameOf('paths', p.id)),
                            H.badge(L(p.kind)),
                            H.badge(L('stage_' + now.stage), now.stage === 2 ? 'good' : '')),
                        H.meter(100 * now.z, L('strength')),
                        H.dim(textOf('paths', p.id)),
                        miss.length ? H.dim(L('needs', { a: need(miss) })) : H.dim(L('factors', { a: E.reasons(r, p.score).slice(0, 5).map((x) => `${x.value > 0 ? '▲' : '▼'} ${x.on.map(sourceName).join(' × ') || L('basisLine')}`).join(' · ') }))));
                }),
                S().alternate ? null : H.dim(L('noAlternate'))));
        },
        record() {
            const ids = Object.keys(S().countries).filter((id) => id !== S().home);
            return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                heading(),
                ids.length ? H.sec(L('worldT'), H.table([L('country'), L('eraT'), L('govT'), L('economyT'), L('techN')], ids.slice(0, 60).map((id) => {
                    const c = S().countries[id];
                    return [countryName(id), nameOf('eras', c.era), nameOf('governments', c.government), nameOf('economies', c.economy), c.techs.length];
                })), L('worldHint')) : null,
                H.sec(L('logT'), D().log.length ? HemiGameUI.jsx("div", { className: 'pvk-list' }, H.log(D().log.slice(-80).reverse())) : H.dim(L('noLog')))));
        },
        content: contentView,
    };
    const sourceName = (s) => {
        const [k, ...rest] = s.replace(/[+-]$/, '').split('.'), id = rest.join('.');
        return k === 'metric' ? metric(id) : k === 'policy' ? L('p_' + id) : nameOf(E.sourceSections[k], id);
    };
    const issueText = names.issue;
    function contentView() {
        const r = load(), c = r.content;
        return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            H.dim(L('contentHint')),
            H.table([L('sectionT'), L('countT')], E.sections.map((s) => [i18n('era.sec.' + s), c[s].size])),
            H.sec(L('packsT'), packs.length ? packs.map((m) => HemiGameUI.jsx("div", { key: m.id }, m.name)) : H.dim(L('noPacks'))),
            r.locked.length ? H.sec(L('lockedT'), H.dim(r.locked.map((x) => text(x.name) || x.id).join(', ')), L('lockedHint')) : null,
            r.issues.length ? H.sec(L('issuesT', { n: r.issues.length }), r.issues.slice(0, 80).map((x, i) => HemiGameUI.jsx("div", { key: i, className: 'nw-dim' },
                HemiGameUI.jsx("b", null, x.path),
                " \u2014 ",
                issueText(x)))) : H.dim(L('noIssues')),
            H.row(HemiGameUI.jsx("a", { className: 'nw-btn', href: 'era.html' }, L('openMaker')))));
    }
    function setup() {
        const list = starts(), o = M.ui.start || (M.ui.start = { id: list.some((x) => x.id === 'modern') ? 'modern' : list[0]?.id, alternate: null, market: true, sectors: true, date: true, calendar: false }), s = content().starts.get(o.id) || list[0];
        if (!s)
            return HemiGameUI.jsx(HemiGameUI.Fragment, null,
                H.empty(L('noStart')),
                contentView());
        return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            H.dim(L('setupHint')),
            H.sel('u/start/id', s.id, list.map((x) => [x.id, nameOf('starts', x.id)]), L('startT')),
            H.card(HemiGameUI.jsx(HemiGameUI.Fragment, null,
                HemiGameUI.jsx("b", null,
                    nameOf('eras', s.era || ''),
                    " \u00B7 ",
                    nameOf('governments', s.government || '')),
                H.dim(text(s.text) || textOf('governments', s.government || '')))),
            H.check('u/start/alternate', o.alternate ?? !!s.alternate, L('alternate')),
            H.dim(L('alternateHint')),
            H.check('u/start/sectors', o.sectors, L('sectors')),
            H.check('u/start/market', o.market, L('market')),
            s.date ? H.check('u/start/date', o.date, L('useDate')) : null,
            content().calendars.get(content().eras.get(s.era)?.calendar || '')?.config ? H.check('u/start/calendar', o.calendar, L('useCalendar')) : null,
            H.row(H.btn('begin', L('begin'), 'nw-primary')),
            H.dim(L('saveHint'))));
    }
    const M = P.module({
        key: 'era',
        text: 'era.',
        main: 'nation',
        sub: 'era',
        after: 'subTabAnnals',
        fresh,
        views: VIEWS,
        view: Object.fromEntries(VIEWS.map((v) => [v, () => (on() || v === 'content' ? view[v]() : setup())])),
        on: act,
        play: () => true,
        clean(d, f) {
            d.state = E.restore(d.state);
            d.on = d.on === true && !!d.state;
            d.mods = arr(d.mods).filter((x) => typeof x === 'string').slice(0, 200);
            d.market = d.market === true;
            d.sectors = d.sectors === true;
            d.seated = num(d.seated);
            d.goods = obj(d.goods).list ? d.goods : null;
            d.log = arr(d.log);
            d.bill = d.bill || '';
            if (!d.state)
                Object.assign(d, { ...f, log: d.log });
            goodsKey = '';
        },
        loaded() {
            load();
            settleIn();
            // 시작 조건을 스스로 갖춘 시나리오 — 처음 여는 세이브에서만 한 번
            auto();
        },
        count: (v) => (on() && v === 'overview' && depth() !== 'auto' ? S().incidents.length : 0),
        changed(path, v) {
            if (path === 'u/start/id')
                M.ui.start.alternate = null;
            if (path === 'd/state/alternate' && !v)
                M.ui.tech = '';
            if (path.startsWith('d/'))
                settleIn();
            if (path === 'd/market' && !v && D().goods && window.HemiForeign?.world) {
                HemiElection.international.setGoods(window.HemiForeign.world, D().goods.list, D().goods.inputs);
                D().goods = null;
                goodsKey = '';
            }
        },
        day(c) {
            if (!on() || !c.months)
                return;
            for (let i = 0; i < Math.min(c.months, 120); i++)
                month();
            renew();
            settleIn();
            M.touched = true;
        },
        bill: {
            reform(a, passed) {
                D().bill = '';
                if (!on())
                    return;
                if (passed)
                    start(a.id);
                else
                    M.log('reform', L('e_bill_lost', { a: nameOf(government(a.id) ? 'governments' : 'institutions', a.id) }), '');
            },
        },
        disp: {
            draw(box) {
                if (!on())
                    return HemiGameUI.surface(box, H.empty(L('offT')));
                HemiGameUI.eraBoard(box, {
                    content: content(), state: S(), stamp: ++stamp, view: M.ui.view, country: S().home, tech: M.ui.tech || me().focus || '', t: L, name: nameOf, shown,
                    pickTech: (id) => { M.ui.tech = id; M.render(); M.drawDisp(); },
                    date: (m) => { const k = P.nowKey(); return k ? P.dateText(HemiCalendar.addMonths(k, m - S().month)) : L('monthN', { n: m }); },
                });
            },
        },
    });
    const L = M.L;
    let stamp = 0;
    // 시나리오가 가져온 자료만. 따로 넣은 모드가 다른 세이브를 스스로 바꾸지 못하게 한다
    const autoStart = () => {
        load();
        const own = packs.filter((m) => m.scenario).map((m) => m.id);
        return own.length ? starts().find((s) => s.auto && own.includes(content().origin.get('starts:' + s.id))) : null;
    };
    function auto() {
        if (D().state || D().log.length)
            return;
        const s = autoStart();
        if (s && begin(s.id, { market: true, sectors: true, date: !!s.date && !P.nowKey() }))
            calendar();
    }
    HemiPlay.listen((id) => {
        if (id === 'depth_politics')
            M.render();
    });
    window.HemiEra = {
        get revision() {
            return revision;
        },
        get state() {
            return on() ? S() : null;
        },
        content,
        load,
        issueText,
        nameOf,
        on,
        begin,
        stop,
        uses: (id) => !!D().state && D().mods.includes(id),
        economy: (dt) => (on() ? E.economyInput(content(), S(), dt) : null),
        cost: () => (on() ? E.budgetCost(content(), S()) : 0),
        afterTurn(dt) {
            if (!on())
                return;
            E.afterEconomy(content(), S(), dt);
            revision++;
        },
        // 다른 시스템이 읽는 값 — 꺼져 있으면 null이고, 부르는 쪽은 평소처럼 계산하면 된다
        allowed,
        // 자료에 적힌 기능이면 쓸 수 있는지, 적히지 않았거나 시대 체계가 꺼져 있으면 null
        gate: (id) => (on() && content().features.has(id) ? allowed(id) : null),
        groups: () => (on() ? Object.entries(me().groups).map(([id, g]) => ({ id, name: nameOf('groups', id), ...g })) : null),
        assembly: () => (on() && body() ? { ...body(), name: nameOf('bodies', body().id), actorName: actorName() } : null),
        metrics: (id) => (on() ? { ...(S().countries[id || S().home]?.metrics || {}) } : null),
        military: () => (on() ? provider : null),
        advance(n) {
            if (!on())
                return;
            for (let i = 0; i < n; i++)
                month();
            settleIn();
            M.render();
        },
        // 모드 목록이 바뀌었을 때 (js/scriptmods.js)
        refresh: () => {
            load();
            settleIn();
            auto();
            M.render();
        },
    };
    M.api = { begin, stop, month, seat, propose, external };
    const byId = (v) => String(v.id || '').trim();
    P.rule('era', {
        cond: {
            era_is: (v) => on() && me().era === byId(v),
            era_has: (v) => on() && (me().techs.includes(byId(v)) || me().institutions.includes(byId(v)) || me().government === byId(v)),
            era_metric: (v) => on() && P.cmp(me().metrics[v.of || 'legitimacy'], v),
            era_path: (v) => on() && P.cmp(100 * (me().paths[byId(v)]?.z || 0), v),
        },
        eff: {
            era_begin: (v) => { if (!on())
                begin(byId(v) || starts()[0]?.id, { market: true, sectors: true }); M.done(); },
            era_metric: (v) => { if (on() && v.of in me().metrics)
                me().metrics[v.of] = clamp(me().metrics[v.of] + num(v.value), 1, 99); M.done(); },
            era_grant: (v) => {
                const id = byId(v);
                if (on()) {
                    if (content().techs.has(id) && !me().techs.includes(id))
                        me().techs.push(id);
                    else if (content().institutions.has(id))
                        E.place(content(), me(), id);
                    else if (content().governments.has(id)) {
                        me().government = id;
                        applySystem();
                    }
                    settleIn();
                }
                M.done();
            },
        },
    });
    P.css('.era-board { --era-1: #338ced; --era-2: #e76624; --era-3: #00a888; display: flex; flex-direction: column; gap: 12px; color: var(--pv-text); } html[data-theme-mode="light"] .era-board { --era-1: #257de0; --era-2: #f47230; --era-3: #00b894; }' +
        '.era-svg { width: 100%; height: auto; display: block; touch-action: pan-y; } .era-svg text { fill: var(--pv-dim); font-size: 11px; font-family: inherit; } .era-svg .grid { stroke: var(--pv-line); } .era-svg .cross { stroke: var(--pv-dim); } .era-svg .ring { stroke: var(--pv-line); stroke-width: 2; }' +
        '.era-pick { display: inline-flex; align-items: center; gap: 6px; } .era-pick > i { width: 14px; height: 3px; } .era-pick b { font-variant-numeric: tabular-nums; min-width: 24px; }' +
        '.era-bars { display: flex; flex-direction: column; gap: 6px; font-size: .8rem; } .era-bars > div { display: grid; grid-template-columns: minmax(96px, 200px) 1fr 48px; gap: 10px; align-items: center; } .era-bars i { height: 10px; background: var(--pv-soft); border: 1px solid var(--pv-line); } .era-bars b { display: block; height: 100%; background: var(--era-1); } .era-bars em { font-style: normal; text-align: right; font-variant-numeric: tabular-nums; }' +
        '.era-tree { overflow: auto; scrollbar-gutter: stable; max-height: 68vh; border: 1px solid var(--pv-line); padding: 10px; } .era-tree > div { position: relative; } .era-tree svg { position: absolute; inset: 0; } .era-tree path { fill: none; stroke: var(--pv-line); stroke-width: 1.5; } .era-tree path.on { stroke: var(--era-1); stroke-width: 2; }' +
        '.era-tech { position: absolute; display: flex; flex-direction: column; justify-content: center; gap: 2px; padding: 3px 8px; text-align: left; background: var(--pv-soft); border: 1px solid var(--pv-line); color: var(--pv-text); font: inherit; font-size: .76rem; cursor: pointer; overflow: hidden; } .era-tech span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .era-tech small { color: var(--pv-dim); font-size: .66rem; white-space: nowrap; } .era-tech.known { border-left: 4px solid var(--era-3); } .era-tech.open { border-left: 4px solid var(--era-1); } .era-tech.shut { border-style: dashed; } .era-tech.near { outline: 1px solid var(--pv-text); }' +
        '.era-why { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: .76rem; color: var(--pv-dim); margin-top: 6px; } .era-chips { display: flex; flex-wrap: wrap; gap: 5px; } #contentEra .pp-badge:not(.good):not(.bad) { color: var(--pv-text); } .era-metric > summary { list-style: none; } .era-head .nw-btn { margin-left: auto; }');
    load();
})();
