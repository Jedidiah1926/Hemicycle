// ===== 실행 취소 / 다시 실행 (Ctrl+Z / Ctrl+Shift+Z) =====
// 개별 변경마다 undo 지점을 만들지 않고, 전체 상태 스냅샷 방식으로 구현.
// mousedown/focusin 시점(실제 값이 바뀌기 전)에 "이전 상태"를 잡아두고,
// 짧은 시간 안에 이어지는 조작(연속 타이핑 등)은 하나의 undo 단위로 묶는다.
const UNDO_HISTORY_LIMIT = 50;
const UNDO_BATCH_DEBOUNCE_MS = 600;
// 기록 한 칸은 세이브 전체 글자(큰 프리셋은 6~10MB)라 50칸이면 0.5~1GB가 된다.
// 그래서 맨 위 한 칸만 온전한 글자로 두고, 그 아래는 바로 위 칸과 다른 부분만 남긴다. push · pop · shift · length는 배열과 같다
const UNDO_CHAR_BUDGET = 100e6; // 다른 부분만 모아도 이보다 커지면 가장 오래된 칸부터 버린다 (글자 수)
function undoHeadEnd(t) { const i = t.indexOf('"savedAt":"'); return i < 0 || i > 200 ? 0 : Math.max(0, t.indexOf('"', i + 11)); } // 만든 시각은 늘 달라서 따로 둔다
const undoOwnText = t => (t ? JSON.parse(JSON.stringify(t)) : ''); // slice는 원래 큰 글자를 붙잡으므로 따로 복사
// text를 base에서 베낄 구간 [시작, 길이]과 새 글자로 적는다. 어긋나면 base의 조금 뒤 글자(48자)를 text에서 찾아 다시 맞춘다 — 여러 곳이 바뀌어도 바뀐 곳만 남게
function undoDiff(text, base) {
    const STEP = 65536, h = undoHeadEnd(text), ops = [undoOwnText(text.slice(0, h))];
    let i = h, j = undoHeadEnd(base);
    while(i < text.length) {
        const max = Math.min(text.length - i, base.length - j);
        let n = 0;
        while(n + STEP <= max && text.slice(i + n, i + n + STEP) === base.slice(j + n, j + n + STEP)) n += STEP;
        while(n < max && text.charCodeAt(i + n) === base.charCodeAt(j + n)) n++;
        if(n) { ops.push([j, n]); i += n; j += n; }
        if(i >= text.length) break;
        let ni = text.length, nj = base.length; // 못 맞추면 나머지는 모두 새 글자
        for(let off = 0; off <= 4194304; off = off ? off * 4 : 16) {
            const probe = base.slice(j + off, j + off + 48);
            if(probe.length < 48) break;
            const at = text.slice(i, i + off * 4 + 65536).indexOf(probe);
            if(at < 0) continue;
            ni = i + at; nj = j + off;
            while(ni > i && nj > j && text.charCodeAt(ni - 1) === base.charCodeAt(nj - 1)) { ni--; nj--; }
            break;
        }
        ops.push(undoOwnText(text.slice(i, ni)));
        i = ni; j = nj;
    }
    return { ops, size: ops.reduce((n, o) => n + (typeof o === 'string' ? o.length : 4), 0) };
}
const undoPatch = (d, base) => d.ops.map(o => (typeof o === 'string' ? o : base.slice(o[0], o[0] + o[1]))).join('');
function makeUndoHistory() {
    let top = null, below = [], size = 0; // below: 오래된 것부터
    const weigh = d => d.size;
    return {
        get length() { return below.length + (top === null ? 0 : 1); },
        get storedChars() { return size + (top === null ? 0 : top.length); },
        push(text) {
            if(top !== null) { const d = undoDiff(top, text); below.push(d); size += weigh(d); }
            top = text;
            while(below.length && size > UNDO_CHAR_BUDGET) size -= weigh(below.shift());
        },
        pop() {
            if(top === null) return undefined;
            const text = top, d = below.pop();
            if(d) { size -= weigh(d); top = undoPatch(d, text); } else top = null;
            return text;
        },
        shift() { if(below.length) size -= weigh(below.shift()); else top = null; }
    };
}
localState.undoStack = makeUndoHistory();
localState.redoStack = makeUndoHistory();
localState.pendingUndoSnapshot = null;
localState.undoBatchTimer = null;
localState.isApplyingHistory = false;

// ── 실행 취소 기준점 캐시 ──
// 예전에는 클릭(mousedown)·포커스마다 전체 상태를 JSON으로 바꿨다 — 대한민국 같은 큰 프리셋은 6~10MB라 클릭마다 0.1초씩 멈췄다.
// 마지막으로 상태를 글자로 바꾼 뒤(묶음 확정 · 저장 · 세이브 열기) 화면이 하나도 안 바뀌었고 입력도 없었다면 상태도 그대로라서,
// 그때 만든 글자를 "이전 상태"로 그대로 쓴다. 화면이 바뀌었으면(=무언가 다시 그려졌으면) 예전처럼 새로 만든다.
localState.undoBaseJson = null;   // 마지막으로 만든 상태 글자
localState.undoBaseGen = -1;      // 그때의 화면 변경 번호
localState.undoBaseCursor = null; // 그때의 난수 위치 — 화면이 안 바뀌어도 난수를 뽑았으면 글자를 새로 만든다
localState.undoDomGen = 0;        // 화면(DOM)이 바뀌거나 입력이 있을 때마다 1씩
localState.undoDomObserver = null;
localState.undoGesture = 0;
localState.undoGestureAt = 0;
localState.undoPendingGesture = -1;
localState.undoPointerDown = false;
// 상태와 상관없이 늘 바뀌는 화면 조각 — 말풍선 · 커서 · 토스트 · 시계
const UNDO_DOM_NOISE = '.hemi-tip, #kbdToast, .kbd-toast, #hemi-cursor-style, [data-undo-ignore]';
function undoNoiseNode(n) {
    const el = n && (n.nodeType === 1 ? n : n.parentElement);
    return !!(el && el.closest && el.closest(UNDO_DOM_NOISE));
}
function undoRealMutation(m) {
    if(undoNoiseNode(m.target) && m.target !== document.body) return false;
    // 이모지를 글자 모양으로 고정하는 보정(U+FE0E 덧붙이기)만 한 변경은 무시
    // 모던 테마 클래스(hs숫자 — js/modern-style-index.js)만 붙거나 빠진 class 변경은 무시
    if(m.type === 'attributes' && m.attributeName === 'class') {
        const noHs = v => String(v || '').replace(/(^|\s)hs\d+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
        if(noHs(m.target.getAttribute('class')) === noHs(m.oldValue)) return false;
    }
    // 마우스 모양(cursor)만 바뀐 style 변경도 무시 — 의석 그림 위를 지나가기만 해도 생긴다
    if(m.type === 'attributes' && m.attributeName === 'style') {
        const noCursor = v => String(v || '').replace(/(^|;)\s*cursor\s*:[^;]*;?/g, '$1').replace(/\s+/g, '');
        if(noCursor(m.target.getAttribute('style')) === noCursor(m.oldValue)) return false;
    }
    if(m.type === 'characterData' && m.oldValue != null && String(m.target.data).replace(/\uFE0E/g, '') === String(m.oldValue).replace(/\uFE0E/g, '')) return false;
    if(m.type === 'childList') {
        const nodes = [...m.addedNodes, ...m.removedNodes];
        if(nodes.length && nodes.every(n => n.nodeType === 1 ? undoNoiseNode(n) || n.matches?.(UNDO_DOM_NOISE) : !String(n.textContent || '').trim())) return false;
    }
    return true;
}
function undoFlushDomGen() {
    if(localState.undoDomObserver && localState.undoDomObserver.takeRecords().some(undoRealMutation)) localState.undoDomGen++;
}
function rememberUndoBase(json) {
    undoFlushDomGen();
    localState.undoBaseJson = json;
    localState.undoBaseGen = localState.undoDomGen;
    localState.undoBaseCursor = gameSession.timeline.cursor;
}
function undoBaseFresh() {
    return localState.undoBaseJson != null && localState.undoBaseGen === localState.undoDomGen && localState.undoBaseCursor === gameSession.timeline.cursor;
}
function forgetUndoBase() { localState.undoBaseJson = null; localState.undoBaseGen = -1; }
// 상태를 바꾸는 중심 함수(setAppState · refreshUI · simulate)와 키 입력이 부른다 — 화면이 안 바뀌는 변경(숨은 탭의 목록 등)도 놓치지 않게
function noteStateTouched() {
    gameSession.timeline.touch();
    localState.undoDomGen = (localState.undoDomGen || 0) + 1;
    if(typeof scheduleUndoBaseRefresh === 'function') scheduleUndoBaseRefresh();
}
function undoEditable(el) {
    return !!(el && el.nodeType === 1 && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)));
}
// 화면이 바뀐 뒤 1.2초 동안 조용하면, 한가한 틈에 상태 글자를 미리 만들어 둔다 — 다음 클릭이 기다리지 않게.
// 캠페인 실시간 진행처럼 화면이 계속 바뀌는 동안에는 조용해지지 않으니 만들지 않는다
localState.undoRefreshTimer = null;
function scheduleUndoBaseRefresh() {
    clearTimeout(localState.undoRefreshTimer);
    localState.undoRefreshTimer = setTimeout(() => {
        localState.undoRefreshTimer = null;
        const run = () => {
            if(localState.undoRefreshTimer || localState.isApplyingHistory || localState.pendingUndoSnapshot !== null || !localState.activeSlotId) return;
            undoFlushDomGen();
            if(undoBaseFresh()) return;
            try { currentStateJSON(); } catch(e) { /* 다음 클릭 때 만든다 */ }
        };
        if(typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 3000 }); else run();
    }, 1200);
}
// 상태는 그대로 두고 화면 장식만 바꾸는 일(저장 표시 ● · 저장 카드) 뒤에도 캐시를 그대로 쓰게
function keepUndoBaseThrough(json, fn) {
    undoFlushDomGen();
    const fresh = localState.undoBaseJson === json && undoBaseFresh();
    const r = fn();
    if(fresh) rememberUndoBase(json);
    return r;
}
// 지금 상태 글자 — 캐시가 아직 맞으면 그대로, 아니면 새로 만들어 캐시에 넣는다
function currentStateJSON() {
    undoFlushDomGen();
    if(undoBaseFresh()) return localState.undoBaseJson;
    const json = appStateJSON();
    rememberUndoBase(json);
    return json;
}

// 상태를 만들지 못하면 이번 조작만 되돌리기에서 빠진다. 누른 단추의 일은 그대로 이어진다
function undoStateJSON() {
    try { return currentStateJSON(); }
    catch(e) { HemiGameUI.recordFault('save', e, 'undo'); setSaveDirty(true); return null; }
}
function captureUndoSnapshot() {
    if(localState.isApplyingHistory) return;
    if(localState.pendingUndoSnapshot === null) { localState.pendingUndoSnapshot = undoStateJSON(); if(localState.pendingUndoSnapshot === null) return; localState.undoPendingGesture = localState.undoGesture; }
    scheduleUndoCommit();
}
// 묶음 확정은 조작이 멎은 뒤 브라우저가 한가할 때 — 연속 클릭 사이에 끼어 멈추지 않게
function scheduleUndoCommit() {
    clearTimeout(localState.undoBatchTimer);
    localState.undoBatchTimer = setTimeout(() => {
        localState.undoBatchTimer = null;
        if(typeof requestIdleCallback === 'function') requestIdleCallback(() => { if(!localState.undoBatchTimer) commitUndoBatch(); }, { timeout: 300 });
        else commitUndoBatch();
    }, UNDO_BATCH_DEBOUNCE_MS);
}

function undoCompareText(json) {
    const t = saveCompareText(json), i = t.lastIndexOf('"simulationClock":{');
    if(i < 0) return t;
    const end = t.indexOf('}', i);
    return t.slice(0, i) + t.slice(end + 1);
}

function commitUndoBatch() {
    clearTimeout(localState.undoBatchTimer);
    localState.undoBatchTimer = null;
    if(localState.pendingUndoSnapshot === null) return;
    const current = undoStateJSON();
    if(current === null) { localState.pendingUndoSnapshot = null; return; }
    // savedAt(만든 시각)은 매번 달라서 빼고 비교 — 안 그러면 아무 데나 눌러도 "바뀜"이 되고 실행 취소 기록이 쌓였다.
    // 난수 위치만 바뀐 것도 되돌릴 것이 없으니 기록하지 않는다
    if(current !== localState.pendingUndoSnapshot && undoCompareText(current) !== undoCompareText(localState.pendingUndoSnapshot)) {
        keepUndoBaseThrough(current, () => setSaveDirty(true));
        localState.undoStack.push(localState.pendingUndoSnapshot);
        if(localState.undoStack.length > UNDO_HISTORY_LIMIT) localState.undoStack.shift();
        localState.redoStack = makeUndoHistory();
    }
    localState.pendingUndoSnapshot = null;
}

// 적용하지 못했으면(편집 잠금이 거부 · 손상된 스냅샷) false — 부른 쪽이 기록을 되돌려 놓는다
function applyHistorySnapshot(json) {
    localState.isApplyingHistory = true;
    forgetUndoBase();
    try {
        let result;
        withHiddenMapsLater(() => { result = setAppState(JSON.parse(json)); });
        if(result === false) return false;
        setSaveDirty(true);
        return true;
    }
    catch(e) { return false; }
    finally { localState.isApplyingHistory = false; forgetUndoBase(); }
}

// 다른 세이브 · 프리셋 · 파일을 열면 이전 게임의 실행 취소 기록을 버린다 — 남겨 두면 Ctrl+Z가 다른 세이브의 상태를 지금 세이브에 덮어쓴다
function resetUndoHistory() {
    clearTimeout(localState.undoBatchTimer);
    localState.undoBatchTimer = null;
    localState.pendingUndoSnapshot = null;
    localState.undoStack = makeUndoHistory();
    localState.redoStack = makeUndoHistory();
    forgetUndoBase();
}
for(const name of ['applyStateSafely', 'applyStateFromScratch']) {
    const apply = window[name];
    window[name] = function () { const r = apply.apply(this, arguments); resetUndoHistory(); return r; };
}

function performUndo() {
    if(localState.noOpenTab) return; // 열린 세이브가 없는 빈 화면
    commitUndoBatch();
    if(localState.undoStack.length === 0) return;
    const prev = localState.undoStack.pop(), current = currentStateJSON();
    if(!applyHistorySnapshot(prev)) { localState.undoStack.push(prev); return; }
    localState.redoStack.push(current);
    if(localState.redoStack.length > UNDO_HISTORY_LIMIT) localState.redoStack.shift();
}

function performRedo() {
    if(localState.noOpenTab) return;
    commitUndoBatch();
    if(localState.redoStack.length === 0) return;
    const next = localState.redoStack.pop(), current = currentStateJSON();
    if(!applyHistorySnapshot(next)) { localState.redoStack.push(next); return; }
    localState.undoStack.push(current);
    if(localState.undoStack.length > UNDO_HISTORY_LIMIT) localState.undoStack.shift();
}

function initUndoRedoTracking() {
    // 조작 번호 — 누르기 · 키 입력마다 1씩. 묶음이 어느 조작에서 시작됐는지 기억해, 같은 클릭 안의 포커스 이동(창 열기 등)은 묶음을 닫지 않는다
    document.addEventListener('mousedown', () => { localState.undoGesture++; localState.undoGestureAt = performance.now(); localState.undoPointerDown = true; captureUndoSnapshot(); }, true);
    document.addEventListener('click', () => { localState.undoGestureAt = performance.now(); }, true);
    document.addEventListener('focusin', captureUndoSnapshot, true);
    // 입력 칸은 값이 바뀌기 직전에도 잡는다 — 포커스만 두고 한참 뒤에 치면 focusin 때 연 묶음이 이미 닫혀 그 입력이 기록에 남지 않았다.
    // 잇따라 치는 동안은 묶음 확정이 미뤄져 한 단위가 된다
    document.addEventListener('beforeinput', e => { if(undoEditable(e.target)) captureUndoSnapshot(); }, true);
    // 포커스가 떠나면 묶음을 닫는다 — 단, 이번 클릭이 연 묶음에서 버튼이 포커스를 잃는 건(▶ → 날짜 창 같은 창 열기) 같은 조작이라 닫지 않는다.
    // 입력하다가 바로 버튼을 누르면 mousedown → (입력 묶음 닫힘) → click 순서라, 닫은 뒤 그 버튼 조작을 위해 새 묶음을 바로 연다 (방금 만든 글자를 쓰니 공짜)
    window.addEventListener('mouseup', () => { localState.undoPointerDown = false; }, true);
    document.addEventListener('focusout', e => {
        // 이번 클릭이 연 묶음에서 버튼의 포커스가 다른 요소로 옮겨 가는 것(▶ → 날짜 창처럼 창을 열며 그 안으로)은 같은 조작.
        // 탭 전환 · 숨김으로 포커스가 그냥 풀린 경우(relatedTarget 없음)는 묶음을 닫는다
        if(!undoEditable(e.target) && e.relatedTarget && localState.undoPendingGesture === localState.undoGesture && performance.now() - localState.undoGestureAt < 400) return;
        commitUndoBatch();
        if(localState.undoPointerDown) captureUndoSnapshot();
    }, true);
    // 상태가 바뀌었을 수 있는 신호 — 화면 변경 · 값 입력 · 캠페인 시간 흐름. 이 뒤로는 캐시를 안 쓴다
    if(typeof MutationObserver === 'function') {
        localState.undoDomObserver = new MutationObserver(records => { if(records.some(undoRealMutation)) { localState.undoDomGen++; scheduleUndoBaseRefresh(); } });
        localState.undoDomObserver.observe(document.documentElement, { childList: true, subtree: true, characterData: true, characterDataOldValue: true, attributes: true, attributeOldValue: true, attributeFilter: ['value', 'checked', 'selected', 'class', 'style', 'hidden', 'disabled'] });
    }
    const bump = () => { localState.undoDomGen++; scheduleUndoBaseRefresh(); };
    document.addEventListener('input', bump, true);
    document.addEventListener('change', bump, true);
    document.addEventListener('keydown', e => {
        localState.undoGesture++; localState.undoGestureAt = performance.now();
        if(['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
        // 고르기 칸(select · 슬라이더)은 beforeinput이 없어 키를 누를 때 잡는다
        if(undoEditable(e.target) && !e.ctrlKey && !e.metaKey && e.key !== 'Tab' && e.key !== 'Escape') captureUndoSnapshot();
        bump();
    }, true);
    window.addEventListener('hemi-campaign-ticked', bump);
    window.addEventListener('keydown', (e) => {
        const key = e.key.toLowerCase();
        if(!(e.ctrlKey || e.metaKey) || key !== 'z') return;
        e.preventDefault();
        if(e.shiftKey) performRedo(); else performUndo();
    });
}
