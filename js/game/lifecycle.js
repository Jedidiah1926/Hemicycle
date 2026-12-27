// 본편과 티저의 시작 및 종료 처리. 기능별 스크립트 목록은 main.html에서 관리한다.
localState.suppressAutosaveOnUnload = false;

window.addEventListener('pagehide', () => { if(!localState.suppressAutosaveOnUnload) flushSaveSoon(); });
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'hidden' && !localState.suppressAutosaveOnUnload) flushSaveSoon(); });
window.addEventListener('beforeunload', (e) => {
    if(localState.suppressAutosaveOnUnload) return;
    flushSaveSoon();
    if(localState.autosaveEnabled) { autosaveNow(); return; }
    // 자동저장이 꺼져 있는데 저장하지 않은 변경사항이 있으면 브라우저가 한 번 묻게 한다
    if(localState.saveDirty && localState.activeSlotId && !localState.noOpenTab) { e.preventDefault(); e.returnValue = ''; }
});
