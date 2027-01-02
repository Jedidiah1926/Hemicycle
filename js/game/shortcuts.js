// ===== 키보드 단축키 (Ctrl+S 저장 / Enter 실행 / Esc 닫기) =====
// 화면 하단에 잠깐 떴다 사라지는 토스트 — showCustomAlert처럼 확인 클릭을 요구하면
// Ctrl+S 같은 빈번한 단축키에는 너무 무거우므로 가볍게 자동 소멸되는 알림을 별도로 둔다
localState.kbdToastTimer = null;
function showKbdToast(message, ms = 1500) {
    let el = document.getElementById('kbdToast');
    if(!el) {
        el = document.createElement('div');
        el.id = 'kbdToast';
        el.className = 'kbd-toast';
        document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(localState.kbdToastTimer);
    localState.kbdToastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

// Esc로 닫을 대상 중 실제로 열려 있는 것 하나만(우선순위대로) 닫는다
// 다른 창(테마 알림창 · 시나리오 창 등)이 맨 위에 있으면 그 창이 닫힐 차례다 (js/modal-layers.js)
function handleGlobalEscape(e) {
    const isVisible = el => el && getComputedStyle(el).display !== 'none';
    const top = HemiLayers.top(e);
    if(top && !top.matches('.save-panel-overlay, .save-panel, .tut-layer, #exportDialogOverlay, #partyMergeOverlay')) return;
    const mergeOverlay = document.getElementById('partyMergeOverlay');
    if(isVisible(mergeOverlay)) { closePartyMergeDialog(); return; }
    const exportOverlay = document.getElementById('exportDialogOverlay');
    if(isVisible(exportOverlay)) { closeExportDialog(); return; }
    if(isVisible(document.getElementById('canvasExportMenu'))) { document.getElementById('canvasExportMenu').style.display = 'none'; return; }
    if(isSavePanelOpen()) { closeSavePanel(); return; }
    if(isDatePanelOpen()) { closeDatePanel(); return; }
    const seatCard = document.getElementById('seatInfoCard');
    if(isVisible(seatCard)) { closeSeatInfoCard(); return; }
    if(!top && !e.repeat) window.hemiWorkspace?.escape();
}

function initKeyboardShortcuts() {
    window.addEventListener('keydown', (e) => {
        const key = e.key.toLowerCase();
        const tag = document.activeElement?.tagName;
        const isFormField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!document.activeElement?.isContentEditable;
        // Tab으로 옮겨 온 버튼의 Enter는 그 버튼을 누르는 것 (마우스로 누른 뒤의 Enter는 실행)
        const onControl = HemiLayers.keyboard && !!document.activeElement?.closest('button, a[href], summary, [role="button"], [tabindex]:not([tabindex="-1"])');

        if((e.ctrlKey || e.metaKey) && key === 's') {
            e.preventDefault();
            saveCurrentNow();
            return;
        }
        if(key === 'escape') {
            if(!e.defaultPrevented) handleGlobalEscape(e);
            return;
        }
        // 입력창/선택 상자에 포커스가 있을 때는 Enter의 기본 동작(줄바꿈 등)을 건드리지 않음
        if(key === 'enter' && !e.defaultPrevented && !e.repeat && !isFormField && !onControl && !HemiLayers.top(e) && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            simulate();
            showKbdToast('>> PROTOCOL EXECUTE <<');
        }
    });
}

// ── 조작 탭(.controls)/시각 탭(.display-area) 사이 경계를 드래그해 폭 조절 ──────────────
const PANEL_RESIZER_WIDTH_KEY = 'hemiControlsPanelWidth';
const PANEL_RESIZER_DEFAULT_WIDTH = 400; // .controls의 CSS 기본값(flex: 0 0 400px)과 일치시켜야 "초기화"가 실제 기본 폭으로 돌아감
function safeGetLocal(k) { try { return localStorage.getItem(k); } catch(e) { return null; } }
function safeSetLocal(k, v) { try { localStorage.setItem(k, v); return true; } catch(e) { return false; } }

function applyControlsPanelWidth(px) {
    const controls = document.querySelector('.controls');
    if(controls) controls.style.flexBasis = px + 'px';
}

// 패널 폭이 바뀌면 반원 좌석 캔버스는 부모 컨테이너 폭에 맞춰 다시 그려줘야
// 기존 해상도가 늘어난/줄어든 박스에 그대로 늘려져 찌그러지지 않음 — 드래그 중 매 프레임 다시
// 그리면 버벅이므로 requestAnimationFrame으로 한 프레임당 한 번만 실행되게 묶는다
localState.panelResizeRedrawScheduled = false;
function schedulePanelResizeRedraw() {
    if(localState.panelResizeRedrawScheduled) return;
    localState.panelResizeRedrawScheduled = true;
    requestAnimationFrame(() => { localState.panelResizeRedrawScheduled = false; simulate(); });
}

function initPanelResizer() {
    const resizer = document.getElementById('panelResizer');
    const controls = document.querySelector('.controls');
    if(!resizer || !controls) return;

    const MIN_WIDTH = 280, MIN_DISPLAY_WIDTH = 300;
    const saved = parseInt(safeGetLocal(PANEL_RESIZER_WIDTH_KEY), 10);
    if(saved) applyControlsPanelWidth(Math.max(MIN_WIDTH, saved));

    let dragging = false;
    resizer.addEventListener('pointerdown', e => {
        if(e.button || e.target.closest('button') || !controls.offsetWidth) return;
        dragging = true;
        resizer.classList.add('dragging');
        resizer.setPointerCapture(e.pointerId);
        e.preventDefault();
    });
    resizer.addEventListener('pointermove', e => {
        if(!dragging) return;
        // 패널 왼쪽 끝 기준으로 폭을 잰다 — 모던 모드에선 왼쪽에 세로 탭 사이드바가 있어 body 왼쪽과 다름
        const controlsLeft = controls.getBoundingClientRect().left;
        const maxWidth = window.innerWidth - controlsLeft - MIN_DISPLAY_WIDTH - Math.round(resizer.getBoundingClientRect().width);
        const width = Math.max(MIN_WIDTH, Math.min(maxWidth, e.clientX - controlsLeft));
        applyControlsPanelWidth(width);
        schedulePanelResizeRedraw();
    });
    function endDrag(e) {
        if(!dragging) return;
        dragging = false;
        resizer.classList.remove('dragging');
        if(resizer.hasPointerCapture?.(e.pointerId)) resizer.releasePointerCapture(e.pointerId);
        safeSetLocal(window.hemiWorkspace?.widthKey() || PANEL_RESIZER_WIDTH_KEY, Math.round(controls.getBoundingClientRect().width));
        schedulePanelResizeRedraw();
    }
    resizer.addEventListener('dblclick', e => {
        if(e.target.closest('button')) return;
        applyControlsPanelWidth(PANEL_RESIZER_DEFAULT_WIDTH);
        safeSetLocal(window.hemiWorkspace?.widthKey() || PANEL_RESIZER_WIDTH_KEY, PANEL_RESIZER_DEFAULT_WIDTH);
        schedulePanelResizeRedraw();
    });
    resizer.addEventListener('pointerup', endDrag);
    resizer.addEventListener('pointercancel', endDrag);
}

window.addEventListener("load", () => {
    initUndoRedoTracking();
    initPanelResizer();
    initKeyboardShortcuts();
    const fileInputTab = document.getElementById("fileLoadJsonTab");
    if(fileInputTab) {
        fileInputTab.addEventListener("change", async () => {
            const file = fileInputTab.files?.[0];
            if(!file) return;
            try { await loadJSONFromFile(file); }
            catch(e) { HemiGameUI.recordFault('file', e, 'import'); showCustomAlert(i18n('sim.keys.1') + '\n\n' + file.name + ': ' + e.message); }
            finally { fileInputTab.value = ""; }
        });
    }

    // Canvas event binding
    document.getElementById('houseCanvas').addEventListener('click', e => handleCanvasClick(e, 'house'));
    document.getElementById('senateCanvas').addEventListener('click', e => handleCanvasClick(e, 'senate'));
    document.getElementById('thirdCanvas').addEventListener('click', e => handleCanvasClick(e, 'third'));
    document.getElementById('houseCanvas').addEventListener('mousemove', e => handleCanvasMouseMove(e, 'house'));
    document.getElementById('senateCanvas').addEventListener('mousemove', e => handleCanvasMouseMove(e, 'senate'));
    document.getElementById('thirdCanvas').addEventListener('mousemove', e => handleCanvasMouseMove(e, 'third'));
    document.getElementById('houseCanvas').addEventListener('mouseleave', e => handleCanvasMouseLeave(e, 'house'));
    document.getElementById('senateCanvas').addEventListener('mouseleave', e => handleCanvasMouseLeave(e, 'senate'));
    document.getElementById('thirdCanvas').addEventListener('mouseleave', e => handleCanvasMouseLeave(e, 'third'));
});
