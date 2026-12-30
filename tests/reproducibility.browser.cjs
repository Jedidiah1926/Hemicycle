// 실행 취소 · 다시 실행과 난수 재현성 (docs/qa/REPRODUCIBILITY.md)
//   python3 -m http.server 8000 --bind 127.0.0.1 & node tests/reproducibility.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';

// 화면에 심는 도움 함수 — 세이브 상태 비교는 만든 시각과 화면 위치(ui)를 빼고
const helpers = () => {
    window.__state = () => { const s = JSON.parse(JSON.stringify(getAppState())); delete s.meta.savedAt; delete s.ui; return s; };
    window.__diff = (a, b, path = '', out = []) => {
        if (out.length > 8 || Object.is(a, b)) return out;
        if (a && b && typeof a === 'object' && typeof b === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) __diff(a[k], b[k], path + '.' + k, out); return out; }
        out.push(`${path}: ${String(JSON.stringify(a)).slice(0, 80)} -> ${String(JSON.stringify(b)).slice(0, 80)}`); return out;
    };
    // 총선 → 대선(결선) 한 번. 결과만 돌려준다 (기록의 id · 시각은 뺀다)
    window.__elect = async () => {
        document.querySelectorAll('[name=elecTarget]').forEach(el => { el.checked = el.value === 'house'; });
        document.getElementById('elecModeDistrict').checked = true;
        document.getElementById('elecModeProportional').checked = true;
        parties.filter(p => partyRunsInChamber(p, 'house')).forEach((p, i) => { simState.elecStore.house[p.id] = { prob: [34, 33, 20][i] || 3, err: 5 }; });
        const count = elecRun(false); elecFinishNow(); await count;
        const r = simState.elecLastResults.house;
        simState.presElectionMode = 'runoff'; runPresidentialElection();
        const pres = simState.presElectionLastResult;
        return JSON.stringify({ districts: r.districtResults, seats: r.seatMap.map(x => [x.id, x.n]), round1: pres.round1, round2: pres.round2, winner: pres.winnerPartyId, cursor: gameSession.timeline.cursor });
    };
};

(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    try {
        const errors = [];
        const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } }), p = await ctx.newPage();
        p.setDefaultTimeout(30000); p.on('pageerror', e => errors.push(e.message)); await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
        await ctx.addInitScript(`window.addEventListener('DOMContentLoaded', ${helpers.toString()});`);
        await p.goto(base + '/main.html'); await p.waitForFunction(() => typeof startFromPresetOnBoot === 'function');
        await p.evaluate(() => startFromPresetOnBoot('builtin:tutorial')); await p.waitForFunction(() => !!activeSlotId && parties.length > 3); await p.waitForTimeout(1500);
        const settle = () => p.waitForTimeout(150).then(() => p.waitForFunction(() => pendingUndoSnapshot === null && !undoBatchTimer, null, { timeout: 10000 })).then(() => p.waitForTimeout(50));
        const state = () => p.evaluate(() => __state());
        const same = async (a, b, message) => assert.deepEqual(await p.evaluate(([x, y]) => __diff(x, y), [a, b]), [], message);
        const undo = async () => { await p.keyboard.press('Control+z'); await settle(); };
        const redo = async () => { await p.keyboard.press('Control+Shift+z'); await settle(); };

        // 1) 새 게임에는 시드가 있고 세이브에 담긴다
        assert.ok(await p.evaluate(() => Number.isInteger(getAppState().simulationClock?.cursor)), '새 게임의 난수 위치');

        // 2) 사용자 조작 — 되돌리면 이전 상태, 다시 실행하면 이후 상태와 정확히 같다 (삭제한 대상을 가리키던 참조 포함)
        const ops = {
            '정당 추가': () => gameSession.send({ type: 'party.add', party: { ...JSON.parse(JSON.stringify(parties[1])), id: 'undo_p', name: '새 당', factions: [] } }),
            '정당 이름': () => gameSession.send({ type: 'party.change', id: parties[0].id, field: 'name', value: '바꾼 이름' }),
            '정당 순서': () => gameSession.send({ type: 'party.move', index: 0, delta: 1 }),
            '연정 · 내각 정당 삭제': () => gameSession.send({ type: 'party.remove', id: (coalitions[0]?.leadPartyId ?? parties[0].id) }),
            '정당 활동 금지': () => gameSession.send({ type: 'party.status', id: parties[1].id, status: 'banned', label: '금지' }),
            '의안 등록': () => gameSession.send({ type: 'bill.add', bill: HemiElection.restoreBills([{ id: 'undo_bill', title: '예산안', content: '', articles: [] }])[0] }),
        };
        for (const [name, op] of Object.entries(ops)) {
            await settle();
            const before = await state(), depth = await p.evaluate(() => undoStack.length);
            await p.evaluate(op); await p.evaluate(() => { refreshUI(); simulate(); }); await settle();
            const after = await state();
            assert.notDeepEqual(after, before, name + ': 조작이 상태를 바꾼다');
            assert.equal(await p.evaluate(() => undoStack.length), depth + 1, name + ': 기록 한 칸');
            await undo(); await same(before, await state(), name + ': 되돌리기');
            await redo(); await same(after, await state(), name + ': 다시 실행');
        }

        // 3) 포커스만 두고 한참 뒤에 쳐도 기록에 남고, 잇따라 친 글자는 한 단위
        await p.evaluate(() => switchMainTab('nation'));
        await p.evaluate(() => document.getElementById('nationNameInput').focus()); await p.waitForTimeout(1500);
        const nation = () => p.evaluate(() => document.getElementById('nationNameInput').value);
        const name0 = await nation(), depth0 = await p.evaluate(() => undoStack.length);
        await p.keyboard.press('End'); await p.keyboard.type('ABC', { delay: 80 }); await settle();
        await p.evaluate(() => document.getElementById('nationNameInput').blur()); await settle();
        assert.equal(await nation(), name0 + 'ABC');
        assert.equal(await p.evaluate(() => undoStack.length), depth0 + 1, '연속 입력은 한 칸');
        await undo(); assert.equal(await nation(), name0, '입력 되돌리기');
        await redo(); assert.equal(await nation(), name0 + 'ABC');

        // 4) 난수 — 화면 표시용 계산은 게임 난수를 움직이지 않는다
        const moved = await p.evaluate(() => {
            const before = gameSession.timeline.cursor;
            HemiScriptMods.decisionBlock('none', 'none'); renderSaveTabUI(); simulate(); refreshUI();
            return [before, gameSession.timeline.cursor];
        });
        assert.equal(moved[0], moved[1], '다시 그려도 난수 위치 그대로');

        // 4-1) 시나리오 스크립트의 game.chance · game.random — 같은 시드면 같은 값
        const rolls = await p.evaluate(async () => {
            const code = 'function on_day() { print([0,1,2,3,4].map(() => game.random(1, 1000000)).join(",")); print(String(game.chance(50))); }';
            await HemiSandbox.boot('repro', 'js', code);
            const snap = seed => ({ date: { y: 2000, m: 1, d: 1, text: '2000-01-01' }, vars: {}, flags: {}, parties: [], approval: {}, economy: {}, seed });
            const out = [];
            for (const seed of [7, 7, 8]) out.push((await HemiSandbox.call('repro', 'on_day', [1], snap(seed))).logs.join('|'));
            HemiSandbox.stop('repro');
            return out;
        });
        assert.ok(rolls[0]); assert.equal(rolls[0], rolls[1]); assert.notEqual(rolls[0], rolls[2]);

        // 5) 같은 세이브 + 난수 위치 + 조작 순서 = 같은 결과 (되돌린 뒤 다시, 그리고 저장 · 새로고침 뒤에)
        await p.evaluate(() => saveActiveNow(true)); await settle();
        const slotA = await p.evaluate(() => activeSlotId), savedA = await state();
        const first = await p.evaluate(() => __elect()); await settle();
        await p.evaluate(() => { applyStateSafely(JSON.parse(JSON.stringify(loadSlotState(activeSlotId)))); simulate(); refreshUI(); });
        const again = await p.evaluate(() => __elect()); await settle();
        assert.equal(again, first, '같은 세이브를 다시 열면 같은 선거 결과');
        await p.evaluate(() => setAutosaveEnabled(false));
        await p.evaluate(() => { applyStateSafely(loadSlotState(activeSlotId)); markSavedBaseline(); });
        await p.reload(); await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && !!activeSlotId && parties.length > 3); await p.waitForTimeout(1500);
        assert.equal(await p.evaluate(() => activeSlotId), slotA);
        await same(savedA, await state(), '저장 → 새로고침 뒤 같은 상태');
        assert.equal(await p.evaluate(() => __elect()), first, '새로고침 뒤에도 같은 선거 결과');
        await settle();

        // 6) 되돌리면 난수 위치도 함께 — 같은 조작을 다시 하면 같은 결과
        await p.evaluate(() => { applyStateSafely(loadSlotState(activeSlotId)); simulate(); refreshUI(); });
        await p.evaluate(() => { captureUndoSnapshot(); });
        const one = await p.evaluate(() => __elect()); await p.evaluate(() => commitUndoBatch());
        await undo();
        assert.equal(await p.evaluate(() => __elect()), one, '선거를 되돌리고 다시 해도 같은 결과');
        await settle();

        // 7) 다른 세이브로 옮기면 이전 세이브의 실행 취소 기록이 따라오지 않는다
        await p.evaluate(() => { gameSession.send({ type: 'party.change', id: parties[0].id, field: 'name', value: 'A에서 바꿈' }); }); await settle();
        assert.ok(await p.evaluate(() => undoStack.length) > 0);
        await p.evaluate(() => saveActiveNow(true));
        await p.evaluate(() => { startFromPresetOnBoot('builtin:tutorial', 'B 세이브'); });
        await p.waitForFunction(a => activeSlotId && activeSlotId !== a, slotA); await p.waitForTimeout(1500);
        const slotB = await p.evaluate(() => activeSlotId);
        const cursorOf = id => p.evaluate(x => loadSlotState(x).simulationClock?.cursor, id);
        assert.notEqual(await cursorOf(slotB), await cursorOf(slotA), '새 게임은 새 시드');
        assert.notEqual(await p.evaluate(() => gameSession.timeline.cursor), null);
        for (const id of [slotA, slotB]) {
            await p.evaluate(x => switchToSaveTab(x), id); await p.waitForTimeout(300); await settle();
            const before = await state();
            assert.equal(await p.evaluate(() => undoStack.length + localState.redoStack.length), 0, '옮긴 직후 기록 없음');
            await undo(); await redo();
            await same(before, await state(), '다른 세이브의 상태가 덮어쓰이지 않는다');
        }

        // 8) 편집 잠금이 거부한 실행 취소는 기록을 잃지 않는다
        await p.evaluate(() => { gameSession.send({ type: 'party.change', id: parties[0].id, field: 'name', value: '잠금 시험' }); }); await settle();
        const locked = await p.evaluate(() => {
            const real = window.setAppState, depth = [undoStack.length, localState.redoStack.length];
            window.setAppState = () => false;
            performUndo();
            window.setAppState = real;
            return [depth, [undoStack.length, localState.redoStack.length]];
        });
        assert.deepEqual(locked[1], locked[0]);

        // 9) 오래 고쳐도 기록은 50칸을 넘지 않고, 보관 글자는 상태 몇 벌 안쪽
        const load = await p.evaluate(() => {
            const t0 = performance.now();
            for (let i = 0; i < 80; i++) { captureUndoSnapshot(); gameSession.send({ type: 'party.change', id: parties[0].id, field: 'name', value: '긴 플레이 ' + i }); commitUndoBatch(); }
            const t1 = performance.now();
            performUndo();
            return { steps: undoStack.length, stored: undoStack.storedChars, size: appStateJSON().length, perStep: Math.round((t1 - t0) / 80), undo: Math.round(performance.now() - t1) };
        });
        console.log('load', load);
        assert.ok(load.steps <= 50);
        assert.ok(load.stored < load.size * 2, '보관 ' + load.stored);

        assert.deepEqual(errors, []);
        console.log('reproducibility: ok');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
