// ===== 프리셋에서 새 세이브 만들기 =====
// 프리셋을 고르면 그 상태 그대로 새 탭(세이브)에 담아 즉시 전환한다.
// (목록·불러오기는 js/presets.js의 HemiPresets가 담당 — 내장 프리셋 + 모드 · 창작마당 프리셋)
localState.presetListCache = null;
localState.pendingPresetId = null;

async function loadPresetList() {
    if(!localState.presetListCache) localState.presetListCache = window.HemiPresets ? await HemiPresets.list() : [];
    return localState.presetListCache;
}

async function showSaveTabPresetList() {
    hideSaveTabAllPopups();
    const wrap = document.getElementById('saveTabPresetList');
    wrap.style.display = 'flex';
    HemiGameUI.surface(wrap, `<div class="save-tab-preset-empty">${escapeHtmlText(i18n('common.loading'))}</div>`);
    const list = await loadPresetList();
    if(wrap.style.display === 'none') return; // 로딩 중 닫혔으면 무시
    if(list.length === 0) {
        HemiGameUI.surface(wrap, `<div class="save-tab-preset-empty">${escapeHtmlText(i18n('sim.preset.1'))}</div>`);
        return;
    }
    HemiGameUI.surface(wrap, list.map((p, i) => p.comingSoon
        ? `<div class="save-tab-preset-item save-tab-preset-soon" title="${p.demoLocked ? i18n('sim.preset.2') : i18n('sim.preset.3')}">${escapeHtmlText(p.title)} <span class="save-tab-preset-date">${p.demoLocked ? i18n('sim.preset.4') : i18n('sim.preset.3')}</span></div>`
        : `<div class="save-tab-preset-item" ${HemiGameUI.bindControl('click', () => selectPresetForNewTab(i))}>${escapeHtmlText(p.title)}${p.badge === 'new' || p.badge === 'updated' ? ` <span class="save-tab-preset-badge ${p.badge}">${p.badge === 'new' ? i18n('sim.preset.5') : i18n('sim.preset.6')}</span>` : ''}${p.date ? ` <span class="save-tab-preset-date">${escapeHtmlText(p.date)}</span>` : ''}</div>`).join(''));
}

// 닫아 둔 탭(세이브) 다시 열기 — 목록에서 고르면 그 탭을 다시 띄우고 바로 전환
function showSaveTabOpenList() {
    hideSaveTabAllPopups();
    const wrap = document.getElementById('saveTabPresetList');
    const all = loadSaveMetas();
    const openIds = new Set(loadOpenTabs(all));
    const closed = all.filter(s => !s.isAutosave && !openIds.has(s.id)).sort((a,b) => new Date(b.savedAt||0) - new Date(a.savedAt||0));
    wrap.style.display = 'flex';
    HemiGameUI.surface(wrap, closed.length
        ? closed.map(s => `<div class="save-tab-preset-item" ${HemiGameUI.bindControl('click', () => reopenSaveTab(s.id))}>${escapeHtmlText(s.name)}</div>`).join('')
        : `<div class="save-tab-preset-empty">${escapeHtmlText(i18n('sim.preset.7'))}</div>`);
}
function reopenSaveTab(id) {
    hideSaveTabAllPopups();
    ensureTabOpen(id);
    if(localState.noOpenTab || id !== currentTabId()) switchToSaveTab(id);
    else renderSaveTabBar();
}

function selectPresetForNewTab(index) {
    const preset = (localState.presetListCache || [])[index];
    if(!preset) return;
    localState.pendingPresetId = preset.id;
    showSaveTabNewInput();
    const input = document.getElementById('saveTabNewInput');
    input.value = uniqueSaveName(preset.title);
}

// "+" 탭에서 새 이름을 입력해 확인 — saveNamedSlot()과 동일한 검증(예약어/중복/최대 개수)을
// 거친 뒤, 프리셋이 선택되어 있으면 그 프리셋 상태로, 아니면 현재 화면 상태 그대로
// 새 탭을 등록하고 그 탭으로 전환한다.
async function confirmSaveTabNew() {
    const input = document.getElementById('saveTabNewInput');
    const name = (input?.value || '').trim();
    if(!name) return;
    const namedSlotsCheck = namedSaves();
    if(namedSlotsCheck.some(s => s.name === name)) { showCustomAlert(i18n('sim.saveList.17', { name })); return; }
    if(namedSlotsCheck.length >= MAX_SAVE_SLOTS) { showCustomAlert(i18n('sim.saveAs.5', { MAX_SAVE_SLOTS })); return; }

    const presetId = localState.pendingPresetId;
    let presetState = null, presetMeta = null;
    if(presetId) {
        try {
            presetMeta = await HemiPresets.find(presetId);
            HemiLoad.begin(name); HemiLoad.reading(HemiPresets.sizeOf(presetMeta));
            presetState = await HemiPresets.loadState(presetMeta, HemiLoad.download);
        } catch(e) { HemiLoad.done(); showCustomAlert(i18n('sim.run.3')); return; }
        // 여기서만 틈을 준다 — 아래는 새 세이브가 생길 때까지 이어서 해야 지금 세이브에 섞이지 않는다
        HemiLoad.set(45, 'sim.load.apply'); HemiLoad.creep(97, HemiLoad.guess(HemiPresets.sizeOf(presetMeta)));
        await HemiLoad.paint();
        setTimeout(HemiLoad.done, 0); // 아래 준비가 끝나면(어디서 끝나든) 사라진다
    }

    autosaveNow(); // 지금 탭(있다면)의 진행 상황을 먼저 그 세이브에 남겨둠 (자동저장이 켜져 있으면)
    // 새 세이브는 지금 화면을 복사하지 않고 완전히 처음(기본 상태)부터 — 프리셋이면 기본 상태 위에 프리셋을 적용
    const prevState = getAppState();
    try { applyStateFromScratch(presetId ? presetState : null); setSaveView(HemiNewSave); HemiPlay.load(HemiNewSave.takePlay()); }
    catch(e) {
        try { setAppState(prevState); } catch(e2) { /* 되돌리기 실패 — 아래 안내만 */ }
        showCustomAlert(presetId ? i18n('sim.preset.8') : i18n('sim.preset.9'));
        return;
    }
    simulate(); refreshUI();
    const id = 'slot'+Date.now();
    if(!addSaveSlot(id, name, currentStateJSON())) {
        // 저장 공간이 없어 새 세이브를 만들지 못함 — 원래 탭으로 되돌린다
        try { setAppState(prevState); simulate(); refreshUI(); } catch(e) { /* 되돌리기 실패 */ }
        hideSaveTabNewInput();
        warnStorageFull(name);
        return;
    }
    setActiveSlotId(id);
    markSavedBaseline();
    hideSaveTabNewInput();
    renderSaveTabUI();
    // 새 탭의 프리셋 목록에서 고른 서독도 프리셋으로만 (튜토리얼은 시작 화면의 튜토리얼 탭에서)
}

function deleteSaveTab(id) {
    deleteNamedSlot(id);
}

// 탭 클릭 시 즉시 전환 — 나가는 탭의 상태는 자동저장으로 남기고, 확인창 없이 대상 탭으로 교체
function switchToSaveTab(id) {
    if(!localState.noOpenTab && localState.activeSlotId === id) return;
    const go = () => {
        if(!findSave(id)) return;
        const state = loadSlotState(id);
        if(!state) { showCustomAlert(i18n('sim.tabs.8')); return; }
        try { applyStateSafely(state); }
        catch(e) { showCustomAlert(i18n('sim.tabs.8')); return; }
        setActiveSlotId(id);
        simulate(); refreshUI();
        markSavedBaseline();
        renderSaveTabUI();
    };
    // 자동저장이 꺼져 있어도 옮기기 전에 지금 세이브를 저장할지 묻는다 (취소하면 그대로 머문다)
    confirmSaveBeforeLeaving(i18n('sim.preset.10'), go);
}
// 지금 세이브를 떠나기 전(탭 옮기기 · 닫기 · 메인 화면) — 자동저장이 켜져 있으면 저장하고 바로, 꺼져 있고 바뀐 게 있으면 저장할지 묻고
function confirmSaveBeforeLeaving(message, go) {
    if(localState.noOpenTab || !localState.activeSlotId) { go(); return; }
    flushSaveSoon();
    if(localState.autosaveEnabled) { saveActiveNow(); go(); return; }
    if(!localState.saveDirty) { go(); return; }
    showCustomConfirm(message, () => { if(saveActiveNow()) go(); });
}

// 탭 바 바깥을 클릭하면 "+" 드롭다운(메뉴/프리셋 목록)을 닫음 — 이름 입력 중인 상자는
// 실수로 날아가지 않도록 그대로 둔다.
document.addEventListener('click', (e) => {
    const bar = document.getElementById('saveTabBar');
    if(!bar || bar.contains(e.target)) return;
    hideSaveTabAllPopups();
});

// 온보딩(index.html)에서 프리셋을 골라 들어온 경우 — 프리셋을 복제해 새 세이브로 만들고 그 세이브로 시작
async function startFromPresetOnBoot(presetId, name) {
    let preset = null;
    try {
        preset = await HemiPresets.find(presetId);
        HemiLoad.begin(name || (preset && preset.title));
        HemiLoad.reading(HemiPresets.sizeOf(preset));
        const state = await HemiPresets.loadState(preset, HemiLoad.download);
        // 화면 준비 — 단계 사이에 막대를 그릴 틈을 준다 (아직 어느 세이브도 열려 있지 않아 그 사이 저장될 것이 없다)
        const bytes = HemiPresets.sizeOf(preset), t0 = performance.now();
        const est = HemiLoad.guess(bytes);
        HemiLoad.set(45, 'sim.load.apply'); HemiLoad.creep(85, est * .7);
        await HemiLoad.paint();
        applyStateFromScratch(state); // 프리셋에 없는 값은 이전 세이브가 아니라 기본값으로
        setSaveView(HemiNewSave); HemiPlay.load(HemiNewSave.takePlay());
        // 여기서는 쉬지 않는다 — 쉬면 막대 뒤에 가려진 화면을 통째로 그렸다가 아래에서 다시 그린다 (막대는 CSS로 스스로 움직인다)
        simulate(); refreshUI();
        HemiLoad.set(85, 'sim.load.save'); HemiLoad.creep(99, est * .3);
        // 첫 저장은 뒤에서 미리 압축해 두고(브라우저 내장 압축 — 화면이 멈추지 않음) 그 글자를 그대로 쓴다
        if(!viewState.dataLang && typeof getLang === 'function' && getLang() === 'kr') viewState.dataLang = 'kr';
        const id = 'slot' + Date.now(), json = currentStateJSON();
        try { if(window.HemiSlotStore && HemiSlotStore.prepack) await HemiSlotStore.prepack(LS_PREFIX + SAVE_SLOTS_KEY, id, json); }
        catch(e) { /* 미리 못 해도 저장은 한다 */ }
        createNamedSlotFromCurrentState(uniqueSaveName(name || preset.title), id, json);
        HemiLoad.learn(bytes, performance.now() - t0);
    } catch(e) {
        showCustomAlert(i18n('sim.run.3'));
    } finally { HemiLoad.done(); }
    try {
        // 프리셋을 못 불러왔거나 세이브를 만들지 못했으면 빈 화면 (아무 세이브에도 저장하지 않음)
        if(!localState.activeSlotId && !localState.unsavedPlay) setNoOpenTab(true);
        if(localState.autosaveEnabled) startAutosaveTimer();
        renderSaveTabUI();
    } catch(e) { /* 자동저장 UI 갱신 실패는 앱 동작에 영향 없음 */ }
    // 튜토리얼은 시작 화면의 "튜토리얼" 탭에서 과정을 고른 경우에만 연다 (프리셋 목록의 서독은 프리셋으로만)
    let tutLesson = null;
    try { tutLesson = sessionStorage.getItem('hemiTutorialStartLesson'); } catch(e) {}
    if(preset && preset.tutorial && tutLesson && window.HemiTutorial) window.HemiTutorial.start();
}
