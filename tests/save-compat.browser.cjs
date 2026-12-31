// 세이브 하위 호환성 · 손상 자료 · 자동 백업 (docs/qa/SAVE_COMPATIBILITY.md)
//   STUDIO_TEST_URL=http://127.0.0.1:8201 CHROMIUM_PATH=/opt/pw-browsers/chromium node tests/save-compat.browser.cjs
// 자료: tests/fixtures/saves/ = 예전 커밋의 코드를 그대로 실행해 만든 세이브(실제 형식 · 기본 정당, 사용자 자료 아님),
//       presets/ = 저장소에 든 제작 세이브, docs/example-scenario = 예제 시나리오, 손상 자료는 이 파일에서 만든 합성 자료
const { chromium } = require('playwright'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
const root = path.join(__dirname, '..'), dir = path.join(__dirname, 'fixtures', 'saves');
const fixtures = fs.readdirSync(dir).map(name => ({ name, text: fs.readFileSync(path.join(dir, name), 'utf8') }));
const scenario = name => { let b = fs.readFileSync(path.join(root, 'docs/example-scenario', name)); if (b[0] === 31) b = zlib.gunzipSync(b); return JSON.parse(b); };
const KEY = 'hemiParliamentSaveSlots';

// 페이지 안에서 쓰는 도구: 키 순서 · 저장 시각 · 화면에만 있는 값을 빼고 견준다
const tools = () => {
    window.canon = v => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => [k, canon(v[k])])) : v;
    window.snap = () => { const s = JSON.parse(JSON.stringify(getAppState())); delete s.meta.savedAt; delete s.meta.dataLang; delete s.ui; return JSON.stringify(canon(s)); };
    window.differs = (a, b) => { const out = []; const walk = (x, y, p) => { if (out.length > 5 || JSON.stringify(x) === JSON.stringify(y)) return; if (!x || !y || typeof x !== 'object' || typeof y !== 'object') return out.push(p); new Set([...Object.keys(x), ...Object.keys(y)]).forEach(k => walk(x[k], y[k], p + '.' + k)); }; walk(JSON.parse(a), JSON.parse(b), ''); return out; };
};

(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
    const errors = [];
    const open = async () => {
        const context = await browser.newContext({ acceptDownloads: true });
        await context.route(u => u.hostname !== new URL(base).hostname, r => r.abort());
        const page = await context.newPage();
        page.on('pageerror', e => errors.push(e.message));
        await page.goto(base + '/main.html');
        await page.waitForFunction(() => typeof localState !== 'undefined' && localState.FRESH_STATE_JSON);
        await page.evaluate(tools);
        return page;
    };
    const pass = name => console.log('PASS', name);
    try {
        // ---- 예전 형식 ----
        let page = await open();
        for (const f of fixtures) {
            const r = await page.evaluate(([text, KEY]) => {
                const src = JSON.parse(text), before = JSON.stringify(src), p = src.parliament || src.data;
                applyStateSafely(src);
                const out = getAppState(), q = out.parliament, one = snap();
                createNamedSlotFromCurrentState('slot ' + Math.random());
                const stored = loadSlotState(localState.activeSlotId);
                applyStateSafely(stored);
                return {
                    untouched: JSON.stringify(src) === before,
                    parties: JSON.stringify(q.parties.map(a => [a.id, a.name, a.seatsHouse, a.seatsSenate])) === JSON.stringify(p.parties.map(a => [a.id, a.name, a.seatsHouse, a.seatsSenate])),
                    counts: [q.ideologies.length, q.coalitions.length, (out.legislation.bills || []).length],
                    want: [p.ideologies.length, p.coalitions.length, (src.legislation?.bills || []).length],
                    app: out.meta.app, schema: stored.meta.schema, resave: differs(one, snap()),
                    defaults: [typeof out.config.govType, Array.isArray(out.election.elecRecords), typeof out.election.regionSystem, typeof out.config.emergencyPowers],
                };
            }, [f.text, KEY]);
            assert.deepEqual([r.untouched, r.parties, r.app, r.schema], [true, true, 'HEMICYCLE', 1], f.name);
            assert.deepEqual(r.counts, r.want, f.name);
            assert.deepEqual(r.resave, [], f.name + ' 저장 → 불러오기 → 다시 저장');
            assert.deepEqual(r.defaults, ['string', true, 'object', 'object'], f.name);
            pass('예전 형식 ' + f.name);
        }

        // ---- 내장 프리셋 (제작 자료) · 예제 시나리오: 저장 → 불러오기, 파일 내보내기 → 가져오기 ----
        page = await open();
        const ids = await page.evaluate(async () => (await HemiPresets.list()).filter(p => !p.comingSoon && p.id.startsWith('builtin:')).map(p => p.id));
        const cases = ids.map(id => ({ id })).concat({ id: 'builtin:tutorial', scn: 'border-agreement.hemicmp' }, { id: 'builtin:tutorial', map: 'border-map.hemimap' });
        const covered = new Set();
        const roundTrip = async c => {
            const page = await open();
            const r = await page.evaluate(async ([c, data, map]) => {
                const meta = await HemiPresets.find(c.id);
                applyStateFromScratch(await HemiPresets.loadState(meta));
                if (data) { HemiCampaign.attach(data, data.starts[0].id); document.querySelectorAll('.cp-overlay').forEach(e => e.remove()); }
                if (map) await HemiWorldMap.importData(map);
                simulate(); refreshUI();
                // 처음 한 번은 빠진 칸을 채운다 — 그 뒤로는 그대로여야 한다
                applyStateSafely(JSON.parse(JSON.stringify(getAppState())));
                const one = snap(), keys = Object.keys(JSON.parse(one));
                const issues = HemiElection.saveGuard.inspectSave(getAppState());
                createNamedSlotFromCurrentState(c.id);
                applyStateFromScratch(null);
                applyStateSafely(loadSlotState(localState.activeSlotId));
                window.one = one; return { keys, slot: differs(one, snap()), issues: issues.map(i => i.code + ' ' + i.path), chars: one.length };
            }, [c, c.scn ? scenario(c.scn) : null, c.map ? scenario(c.map) : null]);
            r.keys.forEach(k => covered.add(k));
            assert.deepEqual(r.slot, [], c.id + ' 슬롯 저장');
            assert.deepEqual(r.issues.filter(i => /^(notFinite|duplicateId|badNumber)/.test(i)), [], c.id);
            if (r.issues.length) console.log('  참조 경고', c.id, r.issues.length, r.issues.slice(0, 3).join(', '));
            const [download] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => saveJSON())]);
            const file = fs.readFileSync(await download.path()).toString('base64');
            const back = await page.evaluate(async b64 => {
                applyStateFromScratch(null);
                await loadJSONFromFile(new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], 'export.hemi'));
                return { diff: differs(window.one, snap()), slots: namedSaves().length };
            }, file);
            assert.equal(back.slots, 2, c.id + ' 가져오기는 새 세이브');
            assert.deepEqual(back.diff, [], c.id + ' 내보내기 → 가져오기');
            pass(`${c.id}${c.scn || c.map ? ' + ' + (c.scn || c.map) : ''} (${(r.chars / 1e6).toFixed(1)}M자)`);
            await page.context().close();
        };
        // 경우마다 창이 따로라 셋씩 함께 돌린다
        const queue = [...cases];
        await Promise.all([0, 1, 2].map(async () => { for (let c; (c = queue.shift());) await roundTrip(c); }));
        console.log('  확인한 저장 칸:', [...covered].sort().join(' '));
        for (const k of ['campaign', 'worldMap', 'economy', 'news', 'people', 'coup', 'vassals', 'fraudLedger']) assert.ok(covered.has(k), k + ' 칸');

        // ---- 손상 자료 (합성) ----
        page = await open();
        const sample = fixtures.find(f => f.name.startsWith('v1.3-hemicycle')).text;
        const damaged = await page.evaluate(text => {
            const make = f => { const s = JSON.parse(text); f(s); return s; };
            const cases = {
                seatText: s => s.parliament.parties[0].seatsHouse = 'abc', seatNegative: s => s.parliament.parties[0].seatsHouse = -5,
                seatNull: s => s.parliament.parties[0].seatsHouse = null, seatInfinite: s => s.parliament.parties[0].seatsHouse = Infinity,
                nanEverywhere: s => { s.config.houseTotal = NaN; s.election.district.noise = Infinity; },
                emptyEntries: s => { s.parliament.parties.push(null); s.parliament.coalitions.push(null); s.legislation.bills.push(null); },
                duplicate: s => s.parliament.parties.push(JSON.parse(JSON.stringify(s.parliament.parties[0]))),
                dangling: s => s.parliament.coalitions[0].members.push(9999),
                wrongTypes: s => { s.legislation.bills = {}; s.parliament.independents = {}; s.election.elecStore = 'x'; s.config = 'x'; },
                noParties: s => delete s.parliament.parties, noParliament: s => delete s.parliament, breaksLate: s => { s.election.candidateUnions = [{ partyIds: [1] }]; s.election.district.order = 5; s.election.district.names = 3; s.election.regionSystem = { regions: 1, electionSystem: 1 }; s.config.cabinetMembers = [null]; },
            };
            const out = {};
            applyStateSafely(JSON.parse(text));
            for (const [name, f] of Object.entries(cases)) {
                applyStateSafely(JSON.parse(text));
                const before = snap();
                try {
                    applyStateSafely(make(f));
                    const state = getAppState();
                    const bad = HemiElection.saveGuard.inspectSave(state).filter(i => /^(notFinite|badNumber)/.test(i.code));
                    out[name] = bad.length ? 'loaded with ' + bad.map(i => i.path) : 'loaded';
                } catch (e) { out[name] = snap() === before ? 'rejected' : 'rejected, state changed ' + differs(before, snap()); }
            }
            return out;
        }, sample);
        for (const [name, result] of Object.entries(damaged)) assert.ok(result === 'loaded' || result === 'rejected', name + ': ' + result);
        assert.equal(damaged.noParties, 'rejected'); assert.equal(damaged.noParliament, 'rejected');
        assert.equal(damaged.seatText, 'loaded'); assert.equal(damaged.emptyEntries, 'loaded');
        pass('손상 자료: ' + JSON.stringify(damaged));

        // 가져오기에서 깨진 파일은 지금 세이브를 바꾸지 않는다
        const bad = await page.evaluate(async () => {
            applyStateFromScratch(null); createNamedSlotFromCurrentState('keep');
            const raw = localStorage.getItem('hemiParliamentSaveSlots');
            const results = [];
            for (const text of ['{', 'null', '{"parliament":{"parties":[]}}']) { try { await loadJSONFromFile(new File([text], 'x.json')); results.push('loaded'); } catch (e) { results.push('rejected'); } }
            return { results, same: localStorage.getItem('hemiParliamentSaveSlots') === raw };
        });
        assert.deepEqual(bad, { results: ['rejected', 'rejected', 'rejected'], same: true });
        pass('깨진 파일 가져오기 거부 · 저장 그대로');

        // 더 새 형식
        const newer = await page.evaluate(text => { const s = JSON.parse(text); s.meta.schema = 9; s.meta.future = 1; s.futureSystem = { a: 1 }; applyStateSafely(s); return { parties: parties.length, source: s.meta.schema }; }, sample);
        assert.deepEqual(newer, { parties: 5, source: 9 });
        await page.getByText('더 새 버전에서 저장했습니다').waitFor();
        pass('더 새 형식은 아는 부분을 읽고 알린다');

        // ---- 자동 백업 · 복구 ----
        page = await open();
        const first = await page.evaluate(async text => {
            localStorage.setItem('hemiParliamentSaveSlots', JSON.stringify([{ id: 'old', name: '예전 세이브', createdAt: '2026-01-01', savedAt: '2026-01-01', state: JSON.parse(text) }]));
            localState.saveSlotsChecked = false;
            switchToSaveTab('old');
            document.getElementById('nationNameInput').value = '바꿈 1'; noteStateTouched(); saveActiveNow(true);
            document.getElementById('nationNameInput').value = '바꿈 2'; noteStateTouched(); saveActiveNow(true);
            const list = await listSaveBackups('old');
            const original = JSON.parse(await HemiElection.saveBackups.webBackups.read(list[0].id));
            return { kinds: list.map(b => b.kind), schema: original.meta.schema ?? null, nation: original.config.nationName ?? '', keep: document.getElementById('backupKeepSelect').value };
        }, sample);
        assert.deepEqual(first, { kinds: ['upgrade'], schema: null, nation: '', keep: '3' });
        pass('예전 형식 세이브를 처음 덮기 전에 원본을 백업 (간격 안에서는 한 번)');

        await page.evaluate(() => openSavePanel());
        await page.locator('#saveBackupButton').click();
        await page.locator('#saveBackupList button[data-backup]').first().click();
        await page.locator('.hemi-dlg button, [class*=dialog] button').filter({ hasText: /^(확인|예|OK)$/ }).first().click();
        await page.waitForFunction(() => namedSaves().length === 2);
        const restored = await page.evaluate(() => ({ names: namedSaves().map(s => s.name), old: loadSlotState('old').config.nationName, nation: document.getElementById('nationNameInput').value }));
        assert.deepEqual(restored, { names: ['예전 세이브', '예전 세이브 (백업 복구)'], old: '바꿈 2', nation: '' });
        pass('백업에서 복구는 새 세이브로 (원래 세이브 그대로)');

        // 보관 개수
        const kept = await page.evaluate(async () => {
            setBackupKeep(1);
            const id = localState.activeSlotId, W = HemiElection.saveBackups.webBackups, owner = 'test|x';
            for (let i = 0; i < 4; i++) await W.capture(owner, JSON.stringify({ meta: { schema: 1 }, i }), 2, true);
            const two = await W.list(owner);
            await W.capture(owner, JSON.stringify({ meta: { schema: 1 }, i: 9 }), 0, true);
            return { n: two.length, newest: JSON.parse(await W.read(two[0].id)).i, after0: (await W.list(owner)).length, pref: localStorage.getItem('hemiParliamentBackupKeep') };
        });
        assert.deepEqual(kept, { n: 2, newest: 3, after0: 2, pref: '1' });
        pass('보관 개수 · 끄기');

        // ---- 저장 실패 · 깨진 목록 ----
        const full = await page.evaluate(() => {
            const before = localStorage.getItem('hemiParliamentSaveSlots');
            const real = Storage.prototype.setItem;
            const put = HemiSlotStore.updateSlot;
            HemiSlotStore.updateSlot = () => { throw new DOMException('full', 'QuotaExceededError'); };
            document.getElementById('nationNameInput').value = '못 쓰는 값'; noteStateTouched();
            const ok = saveActiveNow(true);
            HemiSlotStore.updateSlot = put;
            const same = localStorage.getItem('hemiParliamentSaveSlots') === before;
            const parties0 = simState.parties; simState.parties = [null];
            const unsound = saveActiveNow(true); simState.parties = parties0;
            return { ok, same, unsound, unsoundSame: localStorage.getItem('hemiParliamentSaveSlots') === before, dirty: localState.saveDirty };
        });
        assert.deepEqual(full, { ok: false, same: true, unsound: false, unsoundSame: true, dirty: true });
        pass('공간 부족 · 손상된 상태에서는 마지막 저장을 그대로 둔다');

        const context = await browser.newContext();
        await context.route(u => u.hostname !== new URL(base).hostname, r => r.abort());
        const broken = JSON.stringify([{ id: 'a', name: '온전', createdAt: '2026-01-01', state: JSON.parse(sample) }, { id: 'b', name: '잘림', state: JSON.parse(sample) }]).slice(0, -500);
        await context.addInitScript(([KEY, v]) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem(KEY, v); localStorage.setItem('hemiParliamentAutosave', '{깨짐'); } }, [KEY, broken]);
        page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
        await page.goto(base + '/index.html');
        const menu = await page.evaluate(() => ({ names: loadSaveSlotsForMenu().map(s => s.name), kept: Object.keys(localStorage).filter(k => k.startsWith('hemiQuarantine:')).sort(), legacy: localStorage.getItem('hemiParliamentAutosave') }));
        assert.deepEqual(menu, { names: ['온전'], kept: ['hemiQuarantine:hemiParliamentAutosave', 'hemiQuarantine:hemiParliamentSaveSlots'], legacy: null });
        await page.getByText('세이브 목록이 깨져 있어').waitFor();
        pass('깨진 목록: 온전한 세이브는 살리고 원본은 보관');

        // ---- 성능 (가장 큰 프리셋) ----
        page = await open();
        const perf = await page.evaluate(async () => {
            applyStateFromScratch(await HemiPresets.loadState(await HemiPresets.find('builtin:korea2024')));
            createNamedSlotFromCurrentState('perf');
            const time = f => { const t = performance.now(); f(); return Math.round((performance.now() - t) * 10) / 10; };
            const state = getAppState(), json = JSON.stringify(state);
            return {
                chars: json.length,
                prepareMs: time(() => HemiElection.saveGuard.prepareSave(state)),
                inspectMs: time(() => HemiElection.saveGuard.inspectSave(state)),
                commitMs: time(() => { document.getElementById('nationNameInput').value = 'p'; noteStateTouched(); saveActiveNow(true); }),
                backupStartMs: time(() => { window.job = HemiElection.saveBackups.webBackups.capture('perf|x', json, 3, true); }),
                backupDoneMs: await (async () => { const t = performance.now(); await window.job; return Math.round(performance.now() - t); })(),
            };
        });
        console.log('  성능', JSON.stringify(perf));
        assert.ok(perf.prepareMs < 500 && perf.backupStartMs < 100, JSON.stringify(perf));
        pass('큰 세이브 시간');
        assert.deepEqual(errors, []);
        console.log('모두 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
