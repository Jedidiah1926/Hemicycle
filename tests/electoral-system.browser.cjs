// 선거 › 선거구 획정 · 선거법 · 선거관리 — 획정안 편집 → 절차 → 총선 → 재판 → 재보궐 → 사면, 세이브, 긴 시간
//   node tools/run-tests.cjs electoral-system.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true }), errors = [];
    const open = async (preset, lang) => {
        const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
        await ctx.route('https://fonts.g*/**', (r) => r.abort());
        const p = await ctx.newPage();
        p.on('pageerror', (e) => errors.push(preset + ' ' + e.stack.slice(0, 500)));
        await p.goto(base + '/index.html');
        await p.evaluate(([id, code]) => { if (code) setLang(code); sessionStorage.setItem('hemiBootPresetId', id); }, [preset, lang]);
        await p.goto(base + '/main.html');
        await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && (activeSlotId || unsavedPlay) && !document.getElementById('hemiLoad'), null, { timeout: 60000 });
        await p.evaluate(() => {
            [['nationDateYear', 2024], ['nationDateMonth', 1], ['nationDateDay', 1]].forEach(([i, v]) => { document.getElementById(i).value = v; });
            updateDispInfoBar();
            HemiEconomy.ensureInit();
            document.querySelectorAll('.hemi-dialog-overlay button').forEach((b) => b.click());
            // 세이브에 적히는 모든 수가 유한한지 — JSON은 NaN · Infinity를 null로 바꾸므로 그 전에 본다
            window.badNumbers = (root) => {
                const out = [], walk = (v, at) => { if (typeof v === 'number') { if (!Number.isFinite(v)) out.push(at); } else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => walk(x, at + '/' + k)); };
                walk(root, '');
                return out;
            };
            window.runGeneral = async () => {
                document.querySelectorAll('[name=elecTarget]').forEach((el) => { el.checked = el.value === 'house'; });
                document.getElementById('elecModeDistrict').checked = true;
                setElecCountMode('auto');
                const job = elecRun(false);
                elecFinishNow();
                await job;
                const r = simState.elecLastResults.house, seen = { districts: r.districtResults.length, seats: r.seatMap.reduce((n, x) => n + x.n, 0), keys: r.districtResults.map((x) => x.key) };
                elecApplyToParliament();
                return seen;
            };
        });
        return { ctx, p };
    };

    const play = async () => {
        const { ctx, p } = await open('builtin:korea2024');
        // 아무것도 하지 않은 나라의 세이브에는 새 칸이 비어 있다
        assert.deepEqual(await p.evaluate(() => { const s = getAppState(); return [s.pvDistricting ?? null, s.pvElectionlaw ?? null]; }), [null, null]);

        // 획정안 만들기 — 실제 단추로
        await p.evaluate(() => { const M = HemiKit.mods.districting; M.D.rule.min = 2; M.D.rule.max = 4; M.go('plan'); });
        const box = p.locator('#contentDistricting');
        await box.locator('[data-a="generate"][data-v="redraw"]').click();
        const made = await p.evaluate(() => {
            const M = HemiKit.mods.districting, a = M.api.assess('house', M.D.drafts[0].plan);
            return { n: a.rows.length, seats: a.seats, units: a.units.length, parts: a.rows.filter((r) => r.parts > 1).length, size: a.rows.every((r) => r.seats >= 2 && r.seats <= 4), covered: a.rows.reduce((n, r) => n + r.units.length, 0), region: a.issues.filter((i) => i.kind === 'region').length, fit: Object.fromEntries(a.fairness.metrics.map((m) => [m.id, [m.value, m.fit]])) };
        });
        assert.equal(made.seats, 254);
        assert.ok(made.n > 60 && made.n < 128 && made.size, JSON.stringify(made));
        assert.equal(made.covered, made.units);
        // 중대선거구에는 양당 · 1인 선거구용 지표를 계산하지 않는다
        for (const id of ['efficiency', 'median', 'bias']) assert.deepEqual(made.fit[id], [null, 'no'], id);

        // 지도에서 고르고, 이웃 단위를 눌러 옮긴다
        const map = p.locator('#dtMap');
        await map.waitFor();
        const pair = await p.evaluate(() => {
            const M = HemiKit.mods.districting, d = M.D.drafts[0], a = M.api.assess('house', d.plan), of = d.plan.of, ids = a.units.map((u) => u.id);
            const size = (id) => Object.values(of).filter((x) => x === id).length;
            for (let i = 0; i < ids.length; i++) for (const [j] of a.graph.border[i]) if (of[ids[i]] !== of[ids[j]] && size(of[ids[j]]) > 1) return [ids[i], ids[j]];
            return null;
        });
        assert.ok(pair, '맞닿은 두 선거구');
        const hit = (k) => p.evaluate((key) => {
            const sign = (x) => ['d', 'points', 'transform'].map((k) => x.getAttribute(k)).join('|'), want = sign(districtShapeNode(districtSvgMapFor('house').shapes.find((x) => x.key === key)));
            const el = [...document.querySelectorAll('#dtMap svg > *')].find((x) => x.style.cursor === 'pointer' && sign(x) === want);
            if (!el) throw Error('지도에 ' + key + ' 도형이 없다');
            el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        }, k);
        await hit(pair[0]);
        assert.equal(await p.evaluate((k) => { const M = HemiKit.mods.districting; return M.ui.sel === M.D.drafts[0].plan.of[k]; }, pair[0]), true);
        await box.locator('[data-a="tool"][data-v="paint"]').click();
        await hit(pair[1]);
        assert.equal(await p.evaluate(([a, b]) => { const of = HemiKit.mods.districting.D.drafts[0].plan.of; return of[a] === of[b]; }, pair), true);
        await box.locator('[data-a="tool"][data-v="pick"]').click();
        // 나누기 · 합치기 · 의석 · 이름
        const edit = await p.evaluate(() => {
            const M = HemiKit.mods.districting, on = M.def.on, n = () => Object.keys(M.D.drafts[0].plan.seats).length, seats = () => Object.values(M.D.drafts[0].plan.seats).reduce((a, b) => a + b, 0), plan = () => M.D.drafts[0].plan, o = { n0: n() };
            const big = Object.keys(plan().seats).find((id) => Object.values(plan().of).filter((x) => x === id).length >= 3 && plan().seats[id] >= 2);
            M.ui.sel = big; on.split(); o.n1 = n(); o.seats = seats();
            const a = M.api.assess('house', plan()), next = HemiElection.electoral.districting.neighbours(plan(), a.units, a.graph, M.ui.sel)[0];
            on.merge(next); o.n2 = n(); o.seats2 = seats();
            on.even(); o.seats3 = seats();
            return o;
        });
        assert.deepEqual(edit, { n0: edit.n0, n1: edit.n0 + 1, seats: 254, n2: edit.n0, seats2: 254, seats3: 254 });

        // 제출 → 공람 → 확정 → 다음 총선부터
        await p.evaluate(() => { HemiKit.mods.districting.D.rule.authority = 'commission'; HemiKit.mods.districting.D.rule.ratify = false; HemiKit.mods.districting.go('plan'); });
        await box.locator('[data-a="submit"]').click();
        assert.equal(await p.evaluate(() => HemiKit.mods.districting.D.proc[0].stage), 'hearing');
        const live = await p.evaluate(() => { const M = HemiKit.mods.districting; advanceNationDate(60); return { next: !!M.D.next.house, active: !!M.D.active.house, log: M.D.log.map((e) => e.kind) }; });
        assert.ok(live.next && !live.active && live.log.includes('enact'), JSON.stringify(live)); // 확정됐어도 선거 전에는 지금 선거구 그대로
        const vote = await p.evaluate(async () => {
            const M = HemiKit.mods.districting, want = Object.keys(M.D.next.house.seats).filter((k) => M.D.next.house.seats[k] > 0).sort(), r = await runGeneral();
            const live = [...new Set(r.keys)].sort(), members = Object.entries(simState.districtMembers.house).filter(([, m]) => m && m.partyId != null), records = simState.elecRecords[0];
            return { same: JSON.stringify(live) === JSON.stringify(want), want: want.length, got: live.length, seats: r.seats, total: Number(document.getElementById('houseTotal').value), members: members.length, stray: members.filter(([k]) => !want.includes(k.replace(/#\d+$/, ''))).length, active: !!M.D.active.house, next: !!M.D.next.house, record: !!records, parl: parties.reduce((n, x) => n + (x.seatsHouse || 0), 0) };
        });
        assert.ok(vote.same && vote.active && !vote.next && vote.record, JSON.stringify(vote));
        assert.equal(vote.seats, vote.total);
        assert.equal(vote.parl, vote.total);
        assert.equal(vote.members, 254);
        assert.equal(vote.stray, 0);

        // 선거법 — 의혹만으로는 자리 · 피선거권이 그대로다. 확정판결에서만 바뀐다
        const law = await p.evaluate(() => {
            const E = HemiKit.mods.electionlaw, s = E.api.seats('house').find((x) => x.kind === 'district'), o = {};
            const member = () => simState.districtMembers.house[s.key];
            member().name = s.name = '시험 의원';
            const c = E.api.add(s, 'bribery', { truth: true, proof: 95, severity: 9 }), seen = [];
            E.D.law.pardon = true; E.D.law.byElection = 30;
            for (let i = 0; i < 400 && c.stage !== 'final' && c.stage !== 'closed'; i++) {
                seen.push([c.stage, !member().vacant, !E.api.ineligible({ name: '시험 의원' })]);
                E.def.day({ days: 10, months: 0, now: HemiKit.nowKey(), before: HemiKit.nowKey() });
            }
            o.early = seen.every((x) => x[1] && x[2]); o.stages = [...new Set(seen.map((x) => x[0]))];
            o.outcome = c.outcome; o.key = s.key;
            return o;
        });
        assert.ok(law.early, JSON.stringify(law));
        const fall = await p.evaluate((key) => {
            // 재판 결과는 확률이라 확정판결의 결과는 직접 세워 확인한다
            const E = HemiKit.mods.electionlaw, o = {}, had = E.D.vacant.length, s = E.api.seats('house').find((x) => x.kind === 'district' && x.key !== key), m = simState.districtMembers.house[s.key], party = m.partyId, seats = parties.find((x) => String(x.id) === String(party)).seatsHouse;
            m.name = s.name = '확정 의원';
            const c = E.api.add(s, 'bribery', { truth: true, proof: 95, severity: 9 });
            Object.assign(c, { stage: 'final', outcome: 'convicted', verdicts: [{ court: 1, guilty: true, jail: 12, fine: 0 }] });
            E.api.punish(c);
            o.vacant = !!simState.districtMembers.house[s.key].vacant; o.seats = seats - parties.find((x) => String(x.id) === String(party)).seatsHouse;
            o.barred = E.api.ineligible({ name: '확정 의원' }); o.list = E.D.vacant.length - had; o.log = E.D.log.at(-1).kind; o.key = s.key;
            E.api.byElections(true); o.filled = !simState.districtMembers.house[s.key].vacant; o.left = E.D.vacant.length; o.who = simState.districtMembers.house[s.key].name;
            const b = E.D.bans[0], ok = E.api.mercy(b.id, 'restored'); o.back = ok && !E.api.ineligible({ name: '확정 의원' }); o.status = b.status;
            return o;
        }, law.key);
        assert.ok(fall.vacant && fall.barred && fall.filled && fall.back, JSON.stringify(fall));
        assert.deepEqual([fall.seats, fall.list, fall.left, fall.status], [1, 1, 0, 'restored']);

        // 후보 등록 심사 — 제한 기간에만 막고, 기간이 끝나면 다시 나올 수 있다
        assert.deepEqual(await p.evaluate(() => {
            const E = HemiKit.mods.electionlaw, K = HemiKit, now = K.nowKey(), ban = { id: 'bx', name: '막힌 후보', person: 'px', party: '', from: now, until: K.keyAdd(now, 40), office: null, reason: 'finance', severity: 5, caseId: '', status: 'active' };
            HemiPeople.people.push({ id: 'px', name: '막힌 후보', partyId: parties[0].id });
            HemiPeople.candidates.house = HemiPeople.candidates.house || {}; const k = Object.keys(simState.districtGrid.house || {})[0] || 'x';
            HemiPeople.candidates.house[k] = ['px']; E.D.bans.unshift(ban); E.api.screen('house'); const cut = HemiPeople.candidates.house[k].length;
            advanceNationDate(45); HemiPeople.candidates.house[k] = ['px']; E.api.screen('house'); const after = HemiPeople.candidates.house[k].length; delete HemiPeople.candidates.house[k];
            return [cut, after, ban.status];
        }), [0, 1, 'expired']);

        // 사전투표 · 우편투표 · 개표기는 의심만 키우고 부정이나 오류로 분류하지 않는다
        assert.deepEqual(await p.evaluate(() => { const C = HemiElection.electoral.commission, x = C.classify({ perception: { score: 40 } }); return [x.fraud, x.error, x.doubt]; }), ['none', 'none', 40]);

        // 세이브 왕복 · 실행 취소 · 이 기능을 모르는 옛 세이브
        const save = await p.evaluate(() => {
            const o = {}, M = HemiKit.mods, pack = () => JSON.stringify([M.districting.dump(), M.electionlaw.dump(), simState.districtSeatCounts], (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)), before = pack(), st = JSON.parse(JSON.stringify(getAppState()));
            setAppState(st); o.keep = pack() === before; 
                        const old = JSON.parse(JSON.stringify(st)); delete old.pvDistricting; delete old.pvElectionlaw;
            setAppState(old); o.old = [M.districting.dump() ?? null, M.electionlaw.dump() ?? null, Object.keys(M.districting.D.active).length];
            M.districting.go('now'); M.electionlaw.go('body'); advanceNationDate(40);
            const broken = JSON.parse(JSON.stringify(st)); Object.assign(broken.pvDistricting, { climate: 'x', proc: [null, { id: 1 }], active: { house: 5 }, growth: { a: [null, 'b'] }, rule: { min: -4, max: 'q' } }); Object.assign(broken.pvElectionlaw, { cases: [3, {}], bans: 'no', law: { fine: 'x' } });
            setAppState(broken); advanceNationDate(40); M.districting.go('now'); o.broken = badNumbers([M.districting.dump(), M.electionlaw.dump()]);
            setAppState(st); o.again = pack() === before;
            return o;
        });
        assert.ok(save.keep && save.again, JSON.stringify(save));
        assert.deepEqual(save.old, [null, null, 0]);
        assert.deepEqual(save.broken, []);

        // 실행 취소 — 단추로 만든 안이 하나의 되돌리기로 사라진다
        const count = () => p.evaluate(() => HemiKit.mods.districting.D.drafts.length), had = await count();
        await p.evaluate(() => { commitUndoBatch(); HemiKit.mods.districting.go('plan'); });
        await box.locator('[data-a="copy"]').click();
        assert.equal(await count(), had + 1);
        await p.evaluate(() => { commitUndoBatch(); performUndo(); });
        assert.equal(await count(), had);

        // 복잡도 세 단계 · 두 언어 · 세 테마에서 모든 화면이 열리고 번역이 빠지지 않는다
        for (const level of ['auto', 'guided', 'full']) assert.deepEqual(await p.evaluate((d) => {
            const old = HemiPlay.depth; HemiPlay.depth = (k) => (k === 'politics' ? d : old.call(HemiPlay, k));
            try {
                return ['districting', 'electionlaw'].flatMap((k) => HemiKit.mods[k].def.views.filter((v) => { HemiKit.mods[k].go(v); const b = document.getElementById(k === 'districting' ? 'contentDistricting' : 'contentElectionlaw'), t = b.innerText; return b.scrollWidth > b.clientWidth + 1 || t.length < 8 || /sim\.(districting|elaw)|undefined|NaN|\[object/.test(t); }).map((v) => k + '/' + v));
            } finally { HemiPlay.depth = old; }
        }, level), [], level);
        await ctx.close();
    };

    // 게리맨더링 — 정부가 그린 안은 이득 · 반발이 있고, 법원이 막을 수 있다
    const power = async () => {
        const { ctx, p } = await open('builtin:korea2024');
        const r = await p.evaluate(() => {
            const M = HemiKit.mods.districting, E = M.api, o = {}, ids = HemiKit.rulers().map((x) => String(x.id));
            M.D.rule.min = M.D.rule.max = 2; M.D.rule.tolerance = 25;
            const fair = E.make('house', 'redraw'), push = E.make('house', 'redraw', { bloc: ids, push: 1 }), a = E.assess('house', fair), b = E.assess('house', push), own = (x) => ids.reduce((n, id) => n + (x.fairness.seats[id] || 0), 0);
            o.fair = [own(a), a.unfair.score]; o.push = [own(b), b.unfair.score];
            const com = HemiKit.mods.links.D.commission, trust = com.trust, heard = []; HemiElectoral.bridge.listen((e) => heard.push(e.kind));
            M.D.rule.authority = 'government'; M.D.rule.auto = false;
            const p = E.submit('house', push, 'order'); p.merit = 95; p.days = 1; advanceNationDate(2); o.trust = com.trust - trust; o.grievance0 = M.D.climate.grievance;
            M.D.unfair.house = 80; HemiKit.mods.court.def.on.fill?.(); M.def.on.sue(p.id); for (let i = 0; i < 12 && M.D.proc.length; i++) advanceNationDate(30);
            o.past = M.D.past[0].how; o.heard = [...new Set(heard)]; o.next = !!M.D.next.house; o.bodies = HemiElectoral.bridge.list().map((x) => x.id);
            return o;
        });
        assert.ok(r.push[0] > r.fair[0], JSON.stringify(r));
        assert.ok(r.trust < 0 && r.heard.includes('plan-enacted'), JSON.stringify(r));
        assert.ok(['struck', 'adopted'].includes(r.past));
        assert.equal(r.next, r.past === 'adopted');
        assert.deepEqual(r.bodies, ['election', 'police', 'prosecution', 'court']);
        await ctx.close();
    };

    // 긴 시간 — 플레이어가 아무것도 하지 않아도 30년 동안 돌고, 수가 깨지거나 한쪽 끝에 붙지 않는다
    const long = async () => {
        const { ctx, p } = await open('builtin:tutorial');
        const r = await p.evaluate(() => {
            const M = HemiKit.mods.districting, E = HemiKit.mods.electionlaw, bad = new Set(), size = [];
            const from = performance.now();
            for (let y = 0; y < 30; y++) {
                for (let m = 0; m < 4; m++) advanceNationDate(91);
                badNumbers([M.D, E.D, HemiKit.mods.links.D.commission]).forEach((x) => bad.add(x));
                size.push(JSON.stringify(getAppState().pvDistricting || '').length);
            }
            const g = Object.keys(M.D.growth).map((k) => HemiElection.electoral.population.scale(M.D.growth, k));
            return { chambers: M.api.chambers().length, bad: [...bad], lo: Math.min(...g), hi: Math.max(...g), size: [size[4], size.at(-1)], past: M.D.past.length, log: M.D.log.length, climate: M.D.climate, ms: Math.round(performance.now() - from) };
        });
        console.log('long', JSON.stringify(r));
        assert.deepEqual(r.bad, []);
        if (r.chambers) { assert.ok(r.lo > 0.34 && r.hi < 2.91 && r.hi > r.lo, JSON.stringify(r)); assert.ok(r.past > 0 || r.log > 0); }
        assert.ok(r.size[1] < 400000);
        await ctx.close();
    };

    // 영어 화면과 지역구가 없는 나라
    const other = async () => {
        const { ctx, p } = await open('builtin:usa', 'en');
        // 지도에 인구가 없으면 의석에 비례한다고 보아, 의석이 많은 주를 과대대표라고 하지 않는다
        assert.ok(await p.evaluate(() => HemiKit.mods.districting.api.assess('house', HemiKit.mods.districting.api.current('house')).rows.every((r) => Math.abs(r.deviation) < 0.01)));
        const r = await p.evaluate(() => {
            return ['districting', 'electionlaw'].flatMap((k) => HemiKit.mods[k].def.views.map((v) => { HemiKit.mods[k].go(v); return [k + '/' + v, document.getElementById(k === 'districting' ? 'contentDistricting' : 'contentElectionlaw').innerText]; }));
        });
        for (const [at, text] of r) assert.ok(text.length > 8 && !/[가-힣]/.test(text.replace(/미합중국/g, '')) && !/sim\.(districting|elaw)|undefined|NaN|\[object/.test(text), at + ' ' + text.slice(0, 200));
        await ctx.close();
    };
    try {
        const failed = (await Promise.allSettled([play(), power(), long(), other()])).filter((x) => x.status === 'rejected').map((x) => x.reason);
        failed.forEach((e) => console.error(e));
        assert.equal(failed.length, 0);
        assert.deepEqual(errors, []);
        console.log('ok electoral-system');
    } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
