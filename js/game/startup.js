function restoreStartup() {
    let restored = false;
    let bootNewSaveName = null;
    let bootPresetId = null;
    let bootImportName = null;
    let bootImported = false;
    let bootEmpty = false;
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
                sessionStorage.removeItem('hemiBootImportPending');
                // 큰 세이브는 IndexedDB에 맡겨져 있다 — 화면이 다 준비된 뒤 "파일 불러오기"와 같은 방법으로 새 탭에 연다
                setTimeout(async () => {
                    try {
                        const v = await window.HemiFile.take('bootImport');
                        if(v && v.text) {
                            // 새 게임 — 시나리오에 담긴 난수 위치를 잇지 않는다
                            try { const st = JSON.parse(v.text); delete st.simulationClock; v.text = JSON.stringify(st); } catch(e) { /* 압축 파일은 그대로 */ }
                            await loadJSONFromFile(new File([v.text], (v.name || i18n('sim.run.1')) + '.json'));
                        }
                    } catch(e) { HemiGameUI.recordFault('file', e, 'boot import'); showCustomAlert(i18n('sim.run.2') + (e && e.message ? '\n\n' + e.message : '')); }
                }, 0);
            }
        } catch(e) { /* sessionStorage 접근 불가 — 일반 부팅으로 진행 */ }
        // 새로 만들기 · 프리셋 · 파일 불러오기는 새 세이브가 생기기 전까지 어느 세이브에도 저장하지 않는다
        // (그 사이 자동저장이 돌면 이전에 열려 있던 세이브를 엉뚱한 상태로 덮어쓰게 됨)
        if(bootImportedJSON || bootNewSaveName || bootPresetId) localState.activeSlotId = null;
        if(bootImportedJSON) {
            try { const st = JSON.parse(bootImportedJSON); delete st.simulationClock; applyStateSafely(st); if(!st.ui?.menuMode) setSaveView(HemiNewSave); restored = true; bootImported = true; }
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
    return { restored, bootNewSaveName, bootPresetId, bootImportName, bootImported, bootEmpty };
}
