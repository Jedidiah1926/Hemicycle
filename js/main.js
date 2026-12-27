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

window.onload = function() {
    // 아무것도 불러오기 전의 깨끗한 기본 상태를 기억해 둔다 — 새 세이브·프리셋은 여기서부터 시작
    try { localState.FRESH_STATE_JSON = JSON.stringify(getAppState()); } catch(e) { localState.FRESH_STATE_JSON = null; }
    let restored = false;
    let bootNewSaveName = null;
    let bootPresetId = null;
    let bootImportName = null;
    let bootImported = false;
    let bootEmpty = false, bootPending = false;
    try {
        loadAutosavePreference();
        let bootSlotId = null;
        let bootImportedJSON = null;
        try {
            bootImportedJSON = sessionStorage.getItem('hemiBootImportedStateJSON');
            sessionStorage.removeItem('hemiBootImportedStateJSON');
            bootSlotId = sessionStorage.getItem('hemiBootLoadSlotId');
            sessionStorage.removeItem('hemiBootLoadSlotId');
            bootNewSaveName = sessionStorage.getItem('hemiBootNewSaveName');
            sessionStorage.removeItem('hemiBootNewSaveName');
            bootPresetId = sessionStorage.getItem('hemiBootPresetId');
            sessionStorage.removeItem('hemiBootPresetId');
            bootImportName = sessionStorage.getItem('hemiBootImportedName');
            sessionStorage.removeItem('hemiBootImportedName');
            if(sessionStorage.getItem('hemiBootImportPending')) {
                sessionStorage.removeItem('hemiBootImportPending'); bootPending = true;
                // 큰 세이브는 IndexedDB에 맡겨져 있다 — 화면이 다 준비된 뒤 "파일 불러오기"와 같은 방법으로 새 탭에 연다
                setTimeout(async () => {
                    try {
                        const v = await window.HemiFile.take('bootImport');
                        if(v && v.text) await loadJSONFromFile(new File([v.text], (v.name || i18n('sim.run.1')) + '.json'));
                    } catch(e) { showCustomAlert(i18n('sim.run.2')); }
                }, 0);
            }
        } catch(e) { /* sessionStorage 접근 불가 — 일반 부팅으로 진행 */ }
        // 새로 만들기 · 프리셋 · 파일 불러오기는 새 세이브가 생기기 전까지 어느 세이브에도 저장하지 않는다
        // (그 사이 자동저장이 돌면 이전에 열려 있던 세이브를 엉뚱한 상태로 덮어쓰게 됨)
        if(bootImportedJSON || bootNewSaveName || bootPresetId) localState.activeSlotId = null;
        if(bootImportedJSON) {
            try { const st = JSON.parse(bootImportedJSON); applyStateSafely(st); if(!st.ui?.menuMode) setSaveView(HemiNewSave); restored = true; bootImported = true; }
            catch(e) { restored = false; }
        } else if(bootNewSaveName || bootPresetId) {
            restored = false;
        } else {
            // 이어하기: 고른 세이브 → 지난번에 보던 탭 → 열린 탭 중 첫 번째. 탭을 모두 닫아 두었으면 빈 화면
            const openIds = loadOpenTabs();
            const exists = id => !!id && !!findSave(id);
            const target = exists(bootSlotId) ? bootSlotId : openIds.includes(localState.activeSlotId) ? localState.activeSlotId : (openIds[0] || null);
            if(target) { setActiveSlotId(target); restored = loadFromAutosave(); }
            // 고른 세이브를 읽지 못했으면 아무 세이브도 열지 않는다 — 빈 화면을 그 세이브에 자동저장하지 않게
            if(!restored && target) { localState.activeSlotId = null; safeLsRemove(ACTIVE_SLOT_KEY); bootEmpty = true; setTimeout(() => showCustomAlert(i18n('sim.tabs.8')), 0); }
            if(!target) { localState.activeSlotId = null; safeLsRemove(ACTIVE_SLOT_KEY); bootEmpty = true; }
        }
    } catch(e) { /* 자동저장 초기화 실패 — 기본 상태로 계속 진행 */ }
    if(!restored) { toggleSystem(); simulate(); refreshUI(); renderBillList(); renderArchiveList(); syncBillSelect(); elecRenderList(); elecRenderRecords(); updateNationIdBar(); updateDispInfoBar(); renderCabinetRoleLabelInputs(); }
    // 프리셋으로 시작: 프리셋을 불러와 적용한 뒤에 프리셋 제목으로 새 세이브를 만든다
    if(bootPresetId) { startFromPresetOnBoot(bootPresetId, bootNewSaveName); return; }
    try {
        if(bootNewSaveName) { HemiPlay.load(HemiNewSave.takePlay()); createNamedSlotFromCurrentState(uniqueSaveName(bootNewSaveName)); }
        // 파일에서 불러온 세이브도 새 세이브로 (이름: 파일 이름 → 국가 이름 → "불러온 세이브")
        else if(bootImported) createNamedSlotFromCurrentState(uniqueSaveName((bootImportName || '').trim() || document.getElementById('nationNameInput')?.value?.trim() || i18n('sim.run.1')));
        else if(bootEmpty) {
            // 미리보기(티저)는 저장 공간이 따로라 처음에는 늘 비어 있다 — 막힌 화면 대신 세이브를 고르는 창으로
            if(IS_TEASER_MODE && !bootPending && window.HemiDev && HemiDev.canOpen()) { location.replace(HemiDev.pickUrl(TEASER_ID)); return; }
            // 열 세이브가 하나도 없음 — 빈 화면(탭 바의 "+"로 시작)
            setNoOpenTab(true);
        }
        if(localState.activeSlotId && restored) markSavedBaseline();
        if(localState.autosaveEnabled) startAutosaveTimer();
        renderSaveTabUI();
    } catch(e) { /* 자동저장 UI 갱신 실패는 앱 동작에 영향 없음 */ }
};
