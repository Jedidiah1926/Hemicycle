// 실행 취소 기록(js/game/undo.js makeUndoHistory) — 바뀐 부분만 남겨도 원래 글자가 그대로 돌아오는지, 오래 써도 커지기만 하지 않는지
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../js/game/undo.js'), 'utf8');
// 파일 앞부분(기록 보관)만 읽는다 — 뒤는 화면이 있어야 한다
const head = source.slice(0, source.indexOf('localState.undoStack = makeUndoHistory();'));
const { makeUndoHistory, LIMIT, BUDGET } = vm.runInNewContext(head + ';({ makeUndoHistory, LIMIT: UNDO_HISTORY_LIMIT, BUDGET: UNDO_CHAR_BUDGET })', {});

// 시드가 있는 난수 — 실패하면 그대로 다시 볼 수 있게
function rng(seed) { let c = seed >>> 0; return n => { c = (Math.imul(c, 1664525) + 1013904223) >>> 0; return Math.floor(c / 4294967296 * n); }; }
const word = (R, n) => Array.from({ length: n }, () => 'abcdefghij0123456789",{}:한글'[R(29)]).join('');
function makeState(R, step, body) {
    return `{"meta":{"app":"HEMICYCLE","savedAt":"2026-01-01T00:00:${String(step % 60).padStart(2, '0')}.000Z"},"body":"${body}"}`;
}
function mutate(R, body) {
    let s = body;
    for (let k = 0, n = 1 + R(4); k < n; k++) {
        const at = R(s.length + 1), kind = R(4);
        if (kind === 0) s = s.slice(0, at) + word(R, R(300)) + s.slice(at);                 // 넣기
        else if (kind === 1) s = s.slice(0, at) + s.slice(at + R(300));                     // 지우기
        else if (kind === 2) s = s.slice(0, at) + word(R, R(40)) + s.slice(at + R(40));     // 바꾸기
        else { const from = R(s.length + 1); s = s.slice(0, at) + s.slice(from, from + R(2000)) + s.slice(at); } // 옮겨 붙이기
    }
    return s;
}

test('여러 곳이 바뀌는 긴 기록도 순서대로 정확히 돌아온다', () => {
    for (let seed = 1; seed <= 30; seed++) {
        const R = rng(seed), history = makeUndoHistory(), mirror = [];
        let body = word(R, 2000 + R(200000));
        for (let step = 0; step < 80; step++) {
            body = R(40) === 0 ? word(R, R(5000)) : mutate(R, body); // 가끔은 통째로 바뀜 (다른 지도 불러오기)
            const text = makeState(R, step, body);
            history.push(text); mirror.push(text);
            if (history.length > LIMIT) { history.shift(); mirror.shift(); }
            if (R(5) === 0) assert.equal(history.pop(), mirror.pop(), `seed ${seed} step ${step}`);
            assert.equal(history.length, mirror.length);
        }
        while (mirror.length) assert.equal(history.pop(), mirror.pop(), `seed ${seed}`);
        assert.equal(history.pop(), undefined);
        assert.equal(history.storedChars, 0, '비우면 남는 것이 없다');
    }
});

test('큰 상태를 오래 고쳐도 보관량이 온전한 글자 몇 벌을 넘지 않는다', () => {
    const R = rng(99), history = makeUndoHistory();
    let body = word(R, 1000000);
    for (let step = 0; step < 500; step++) {
        const at = R(body.length);
        body = body.slice(0, at) + word(R, 20) + body.slice(at + 20);
        history.push(makeState(R, step, body));
        if (history.length > LIMIT) history.shift();
    }
    assert.equal(history.length, LIMIT);
    assert.ok(history.storedChars < body.length * 1.1, `보관 ${history.storedChars}자`);
    assert.ok(history.storedChars < BUDGET);
});
