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

// 앱(electron/main.js)은 창을 바로 없애서 beforeunload · pagehide가 오지 않는다 — 닫기 전에 여기로 묻는다
window.HemiQuit = {
    // 자동저장이 켜져 있으면 저장하고 null. 꺼져 있고 바뀐 게 있으면 앱이 띄울 확인 창의 글
    prepare() {
        if(localState.suppressAutosaveOnUnload) return null;
        flushSaveSoon();
        commitUndoBatch();
        if(localState.autosaveEnabled) { autosaveNow(); return null; }
        if(!localState.saveDirty || !localState.activeSlotId || localState.noOpenTab) return null;
        return { message: i18n('sim.backup.quit'), buttons: [i18n('sim.backup.quitSave'), i18n('sim.backup.quitDiscard'), i18n('common.cancel')] };
    },
    save: () => saveActiveNow(true),
};
