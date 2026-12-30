function bootGame() {
    // Capture the complete adapter chain after all extensions have registered.
    const { timeline } = gameSession;
    const get = window.getAppState, set = window.setAppState;
    timeline.bind(() => get.call(window), state => set.call(window, state));
    window.getAppState = timeline.snapshot;
    // 난수 위치(simulationClock)가 없는 세이브 · 프리셋 · 기본 상태는 여는 순간 새 시드를 정한다 — 이후의 게임 난수는 세이브에 남는다
    window.setAppState = state => { timeline.restore(state); timeline.ensureSeed(); };
    // 새 게임의 의회 이름도 정당 이름처럼 화면 언어로 시작한다. 세이브를 열면 거기 적힌 이름으로 바뀐다
    for(const [id, key] of [['houseNameInput', 'sim.contentDate.12'], ['senateNameInput', 'sim.contentSettings.6'], ['thirdNameInput', 'sim.contentSettings.7']]) {
        const el = document.getElementById(id);
        if(el && el.value === el.defaultValue) el.value = i18n(key);
    }
    // 아무것도 불러오기 전의 깨끗한 기본 상태를 기억해 둔다 — 새 세이브·프리셋은 여기서부터 시작
    try { localState.FRESH_STATE_JSON = JSON.stringify(getAppState()); } catch(e) { localState.FRESH_STATE_JSON = null; }
    const { restored, bootNewSaveName, bootPresetId, bootImportName, bootImported, bootEmpty } = restoreStartup();
    timeline.ensureSeed();
    if(!restored) { toggleSystem(); simulate(); refreshUI(); renderBillList(); renderArchiveList(); syncBillSelect(); elecRenderList(); elecRenderRecords(); updateNationIdBar(); updateDispInfoBar(); renderCabinetRoleLabelInputs(); }
    // 프리셋으로 시작: 프리셋을 불러와 적용한 뒤에 프리셋 제목으로 새 세이브를 만든다
    if(bootPresetId) { startFromPresetOnBoot(bootPresetId, bootNewSaveName); return; }
    try {
        if(STUDIO_FRAME) { localState.unsavedPlay = true; localState.activeSlotId = null; setNoOpenTab(false); renderSaveTabUI(); return; }
        if(bootNewSaveName) { HemiPlay.load(HemiNewSave.takePlay()); createNamedSlotFromCurrentState(uniqueSaveName(bootNewSaveName)); }
        // 파일에서 불러온 세이브도 새 세이브로 (이름: 파일 이름 → 국가 이름 → "불러온 세이브")
        else if(bootImported) createNamedSlotFromCurrentState(uniqueSaveName((bootImportName || '').trim() || document.getElementById('nationNameInput')?.value?.trim() || i18n('sim.run.1')));
        else if(bootEmpty) {
            // 열 세이브가 하나도 없음 — 빈 화면(탭 바의 "+"로 시작)
            setNoOpenTab(true);
        }
        if(localState.activeSlotId && restored) markSavedBaseline();
        if(localState.autosaveEnabled) startAutosaveTimer();
        renderSaveTabUI();
    } catch(e) { /* 자동저장 UI 갱신 실패는 앱 동작에 영향 없음 */ }
}
