// ===== 이름 붙여 저장 =====
// "민주화 이전", "2차 총선 직후"처럼 여러 시점을 따로 보관하고 언제든 전환하고 싶을 때 쓰는
// 이름 붙는 저장 슬롯 — 파일로 저장(.json)과 달리 다운로드 없이 브라우저(localStorage)에만
// 보관되므로 다른 브라우저/기기에서는 보이지 않는다. 저장하는 순간 그 세이브가 "활성" 상태가
// 되어 이후 자동저장은 이 슬롯이 아니라 "{이름} 자동저장"이라는 전용 슬롯에 계속 덮어써진다.
function saveNamedSlot() {
    if (!localState.localStorageAvailable) {
        alert(i18n('sim.saveAs.1'));
        return;
    }
    const input = document.getElementById('saveSlotNameInput');
    const name = (input?.value || '').trim();
    if (!name) {
        alert(i18n('sim.saveAs.2'));
        return;
    }
    const namedSlots = namedSaves();
    const doSave = () => {
        const existing = namedSaves().find((s) => s.name === name),
            savedId = existing ? existing.id : newSlotId();
        let ok = false;
        try {
            if (existing) {
                if (!saveStateSound()) return;
                backupBeforeOverwrite(savedId, true);
            }
            ok = existing
                ? HemiSlotStore.updateSlot(
                      LS_PREFIX + SAVE_SLOTS_KEY,
                      savedId,
                      { savedAt: new Date().toISOString() },
                      currentStateJSON()
                  ) === 'ok'
                : addSaveSlot(savedId, name, currentStateJSON());
        } catch (e) {
            /* 저장 공간이 모자람 */
        }
        if (ok) {
            if (localState.activeSlotId && localState.activeSlotId !== savedId) autosaveNow(); // 원래 있던 세이브에도 지금까지의 진행 상황을 남겨둠 (자동저장이 켜져 있으면)
            setActiveSlotId(savedId);
            input.value = '';
            markSavedBaseline();
            renderSaveTabUI();
        } else alert(i18n('sim.saveAs.3'));
    };
    const existing = namedSlots.find((s) => s.name === name);
    if (existing) showCustomConfirm(i18n('sim.saveAs.4', { name }), doSave);
    else if (namedSlots.length >= MAX_SAVE_SLOTS) alert(i18n('sim.saveAs.5', { MAX_SAVE_SLOTS }));
    else doSave();
}

// 새 세이브 생성 흐름(index.html)에서 넘어온 이름으로, 방금 초기화된 현재 상태를 그대로 첫 저장으로 등록
// id · json: 미리 압축해 둔 것이 있으면 그 번호와 글자 (startFromPresetOnBoot)
function createNamedSlotFromCurrentState(name, id = newSlotId(), json = null) {
    if (!localState.localStorageAvailable || !name) return;
    if (!viewState.dataLang && typeof getLang === 'function' && getLang() === 'kr') viewState.dataLang = 'kr';
    if (loadSaveMetas().some((s) => !s.isAutosave && s.name === name)) return; // 이미 있으면 조용히 건너뜀
    if (!addSaveSlot(id, name, json || currentStateJSON())) {
        // 미리보기는 저장할 자리가 없어도 열어서 볼 수 있게 — 저장만 안 된다 (큰 지도 세이브 하나가 웹 저장 공간의 대부분을 쓴다)
        // 앱의 저장 폴더에 쓰지 못했을 때도 — 까닭은 이미 알렸다
        if (STUDIO_FRAME || folderFailed()) {
            localState.unsavedPlay = true;
            localState.activeSlotId = null;
            setNoOpenTab(false);
            renderSaveTabUI();
            if (!folderFailed()) showCustomAlert(i18n('sim.emptyWs.unsaved'));
            return;
        }
        warnStorageFull(name);
        return;
    }
    setActiveSlotId(id);
    markSavedBaseline();
    renderSaveTabUI();
}

// 자동저장/이름 붙은 슬롯 공용 — 인게임에서도 이 목록의 "불러오기"로 바로 다른 세이브로 전환 가능.
// 어떤 슬롯을 불러오든 그 세이브(전용 자동저장을 불러온 경우 그 부모 세이브)가 활성 상태가 됨.
function loadNamedSlot(id) {
    const slot = findSave(id),
        state = slot && loadSlotState(id);
    if (!slot) return;
    if (!state) {
        reportUnreadableSave(id);
        return;
    }
    showCustomConfirm(i18n('sim.saveAs.6', { name: slot.name }), () => {
        autosaveNow(); // 지금 탭의 진행 상황을 먼저 그 세이브에 남겨둠 (자동저장이 켜져 있으면)
        try {
            applyStateSafely(state);
        } catch (e) {
            reportUnreadableSave(id);
            return;
        }
        setActiveSlotId(slot.id);
        simulate();
        refreshUI();
        markSavedBaseline();
        renderSaveTabUI();
        showCustomAlert(i18n('sim.saveAs.7', { name: slot.name }));
    });
}

// 이름 붙은 세이브를 지우면 그 세이브 전용 자동저장("OO 자동저장")도 함께 정리됨
function deleteNamedSlot(id) {
    const slot = findSave(id);
    if (!slot) return;
    showCustomConfirm(i18n('sim.saveAs.8', { name: slot.name }), () => {
        const openIds = loadOpenTabs();
        const idx = openIds.indexOf(id);
        try {
            if (!HemiSlotStore.removeSlot(LS_PREFIX + SAVE_SLOTS_KEY, id)) return;
        } catch (e) {
            return;
        }
        if (localState.activeSlotId === id) {
            // 지금 열려 있던 세이브를 지우면 그 탭을 닫고 옆 탭으로 — 남은 탭이 없으면 빈 화면
            const rest = loadOpenTabs();
            const next = rest[Math.min(Math.max(idx, 0), rest.length - 1)];
            setActiveSlotId(null);
            if (next) switchToSaveTab(next);
        }
        renderSaveTabUI();
    });
}

// ===== 국가 > 저장: 현재 세이브 카드 · 세이브 목록 =====
// 즐겨찾기는 시작 화면(index.html)과 같은 저장소를 쓴다 — 어느 쪽에서 ★를 눌러도 양쪽에 반영
const SAVE_FAVORITES_KEY = 'hemiSaveFavorites';
function loadSaveFavorites() {
    try {
        return new Set(JSON.parse(localStorage.getItem(SAVE_FAVORITES_KEY) || '[]'));
    } catch (e) {
        return new Set();
    }
}
function toggleSaveFavorite(id) {
    const fav = loadSaveFavorites();
    if (fav.has(id)) fav.delete(id);
    else fav.add(id);
    try {
        localStorage.setItem(SAVE_FAVORITES_KEY, JSON.stringify(Array.from(fav)));
    } catch (e) {}
    renderSaveSlotList();
}

// 지금 진행 중인 세이브 — 이름, 마지막 저장 시각, 지금 저장(Ctrl+S와 같음), 이름 변경
function renderSaveCurrentCard() {
    const card = document.getElementById('saveCurrentCard');
    if (!card) return;
    const available = localState.localStorageAvailable;
    const slot =
        available && localState.activeSlotId
            ? loadSaveMetas().find((s) => s.id === localState.activeSlotId && !s.isAutosave)
            : undefined;
    HemiGameUI.card(card, {
        t: i18n,
        available,
        slot,
        current: localState.activeSlotId,
        full: localState.storageFull,
        dirty: localState.saveDirty,
        auto: localState.autosaveEnabled,
        usage: slot ? saveStorageUsageText() : '',
        rename: renameNamedSlot,
        revert: revertToLastSave,
        save: saveCurrentNow,
    });
}
function saveCurrentNow() {
    if (!localState.activeSlotId) return;
    const ok = saveActiveNow(true);
    if (ok && typeof showKbdToast === 'function') showKbdToast(i18n('sim.saveList.11'));
    renderSaveTabUI();
}
// 목록에서 고른 저장 지점을 그대로 연다 (시작 화면의 "이어하기"와 같음) — 지금 진행 상황은 먼저 자동저장에 남겨 두고,
// 세이브(수동 저장 지점)를 고르면 그 시점, "OO 자동저장"을 고르면 가장 최근 상태가 열린다
function openSaveSlot(id) {
    const slot = findSave(id),
        state = slot && loadSlotState(id);
    if (!slot) return;
    if (!state) {
        reportUnreadableSave(id);
        return;
    }
    const go = () => {
        autosaveNow();
        try {
            applyStateSafely(state);
        } catch (e) {
            reportUnreadableSave(id);
            return;
        }
        setActiveSlotId(slot.id);
        simulate();
        refreshUI();
        markSavedBaseline();
        renderSaveTabUI();
        if (typeof showKbdToast === 'function') showKbdToast(i18n('sim.districtPreset.8', { name: slot.name }));
    };
    // 자동저장이 꺼져 있고 저장하지 않은 변경사항이 있으면 한 번 묻는다
    flushSaveSoon();
    if (localState.autosaveEnabled || !localState.saveDirty) go();
    else showCustomConfirm(i18n('sim.saveAs.6', { name: slot.name }), go);
}

function renderSaveSlotList() {
    const container = document.getElementById('saveSlotList');
    if (!container) return;
    const available = localState.localStorageAvailable;
    HemiGameUI.list(container, {
        t: i18n,
        available,
        slots: available ? loadSaveMetas().filter((s) => !s.isAutosave) : [],
        current: localState.activeSlotId,
        favorites: available ? loadSaveFavorites() : new Set(),
        query: document.getElementById('saveSlotSearchInput')?.value || '',
        ago: HemiSaveList.ago,
        open: openSaveSlot,
        favorite: toggleSaveFavorite,
        rename: renameNamedSlot,
        remove: deleteNamedSlot,
    });
}

// ===== 세이브 이름 바꾸기 =====
// 이름 붙은 세이브만 바꿀 수 있고, 연결된 전용 자동저장("{이름} 자동저장")도 함께 바뀐다.
// 세이브 id는 그대로라 즐겨찾기·활성 탭 등 id로 연결된 정보는 유지된다.
function renameNamedSlot(id, newName) {
    const name = (newName || '').trim();
    const slot = findSave(id);
    if (!slot) return false;
    if (!name || name === slot.name) return true;
    if (namedSaves().some((s) => s.id !== id && s.name === name)) {
        showCustomAlert(i18n('sim.saveList.17', { name }));
        return false;
    }
    let ok = false;
    try {
        ok = HemiSlotStore.renameSlot(LS_PREFIX + SAVE_SLOTS_KEY, id, name);
    } catch (e) {
        /* 저장 공간이 모자람 */
    }
    if (!ok) {
        if (!folderFailed()) showCustomAlert(i18n('sim.saveList.18'));
        return false;
    }
    renderSaveTabUI();
    return true;
}

// ===== 최상단 세이브 탭 바 (데스크톱 앱: 크롬 탭처럼 클릭으로 즉시 전환) =====
// 이름 붙은 세이브마다 탭 하나씩. 탭을 클릭하면 지금 탭의 상태를 그 탭 전용 자동저장에 즉시
// 남겨두고(autosaveNow), 목적지 탭의 최신 상태(전용 자동저장이 있으면 그것, 없으면
// 수동 저장 지점)를 그대로 불러온다 — 확인창 없이 즉시 전환되는 게 핵심.
function renderSaveTabBar() {
    const bar = document.getElementById('saveTabBar');
    if (!bar) return;
    const all = loadSaveMetas();
    const openIds = loadOpenTabs(all);
    const cur = localState.noOpenTab ? null : currentTabId();
    if (!bar.querySelector('.save-tab-list'))
        HemiGameUI.surface(
            bar,
            <>
                {'\n                '}
                <a
                    {...HemiGameUI.fields('a', {
                        class: 'save-tab-home',
                        href: 'index.html',
                        ...HemiGameUI.props(
                            HemiGameUI.bindControl('click', () => {
                                return goHomeScreen();
                            })
                        ),
                        title: escapeHtmlText(i18n('sim.tabBar.2')),
                        'aria-label': escapeHtmlText(i18n('sim.tabBar.2')),
                    })}
                >
                    {'\n                    '}
                    <svg
                        {...HemiGameUI.fields('svg', {
                            'data-px': 'home',
                            viewBox: '0 0 20 20',
                            width: '17',
                            height: '17',
                            'aria-hidden': 'true',
                            fill: 'none',
                            stroke: 'currentColor',
                            'stroke-width': '1.7',
                            'stroke-linecap': 'round',
                            'stroke-linejoin': 'round',
                        })}
                    >
                        {'\n                        '}
                        <path d={'M2.8 9.6 10 3.4l7.2 6.2'}></path>
                        <path d={'M4.9 8v8.6h3.6v-4.7h3v4.7h3.6V8'}></path>
                        {'\n                    '}
                    </svg>
                    {'\n                '}
                </a>
                {'\n                '}
                <div className={'save-tab-list'}></div>
                {'\n                '}
                <div className={'save-tab-new-wrap'}>
                    {'\n                '}
                    <div
                        {...HemiGameUI.fields('div', {
                            'data-ic': '',
                            class: 'save-tab-new',
                            id: 'saveTabNewBtn',
                            ...HemiGameUI.props(HemiGameUI.bindControl('click', () => showSaveTabNewMenu())),
                            title: escapeHtmlText(i18n('sim.tabBar.3')),
                        })}
                    >
                        ➕
                    </div>
                    {'\n                '}
                    <div
                        className={'save-tab-new-menu'}
                        id={'saveTabNewMenu'}
                        style={HemiGameUI.style('display:none;')}
                    >
                        {'\n                    '}
                        <div
                            {...HemiGameUI.fields('div', {
                                class: 'save-tab-new-menu-item',
                                ...HemiGameUI.props(
                                    HemiGameUI.bindControl('click', () => {
                                        pendingPresetId = null;
                                        showSaveTabNewInput();
                                    })
                                ),
                            })}
                        >
                            {i18n('sim.tabBar.7')}
                        </div>
                        {'\n                    '}
                        <div
                            {...HemiGameUI.fields('div', {
                                class: 'save-tab-new-menu-item',
                                ...HemiGameUI.props(
                                    HemiGameUI.bindControl('click', () => showSaveTabPresetList())
                                ),
                            })}
                        >
                            {i18n('sim.tabBar.8')}
                        </div>
                        {'\n                    '}
                        <div
                            {...HemiGameUI.fields('div', {
                                class: 'save-tab-new-menu-item',
                                ...HemiGameUI.props(HemiGameUI.bindControl('click', () => showSaveTabOpenList())),
                            })}
                        >
                            {i18n('sim.tabBar.9')}
                        </div>
                        {'\n                '}
                    </div>
                    {'\n                '}
                    <div
                        className={'save-tab-preset-list'}
                        id={'saveTabPresetList'}
                        style={HemiGameUI.style('display:none;')}
                    ></div>
                    {'\n                '}
                    <div
                        className={'save-tab-new-input-wrap'}
                        id={'saveTabNewInputWrap'}
                        style={HemiGameUI.style('display:none;')}
                    >
                        {'\n                    '}
                        <input
                            {...HemiGameUI.fields('input', {
                                type: 'text',
                                id: 'saveTabNewInput',
                                maxlength: '40',
                                placeholder: escapeHtmlText(i18n('sim.tabBar.4')),
                                ...HemiGameUI.props(
                                    HemiGameUI.bindControl('keydown', (field, event) => {
                                        if (event.key === 'Enter') {
                                            confirmSaveTabNew();
                                        } else if (event.key === 'Escape') {
                                            hideSaveTabNewInput();
                                        }
                                    })
                                ),
                            })}
                        />
                        {'\n                    '}
                        <button
                            {...HemiGameUI.fields('button', {
                                'data-ic': '',
                                ...HemiGameUI.props(HemiGameUI.bindControl('click', () => confirmSaveTabNew())),
                            })}
                        >
                            ✓
                        </button>
                        {'\n                    '}
                        <button
                            {...HemiGameUI.fields('button', {
                                'data-ic': '',
                                ...HemiGameUI.props(HemiGameUI.bindControl('click', () => hideSaveTabNewInput())),
                            })}
                        >
                            ✕
                        </button>
                        {'\n                '}
                    </div>
                    {'\n                '}
                </div>
                {'\n                '}
                <div className={'save-tab-spacer'}></div>
                {'\n                '}
                <button
                    {...HemiGameUI.fields('button', {
                        type: 'button',
                        class: 'save-tab-save',
                        id: 'saveTabSaveBtn',
                        ...HemiGameUI.props(
                            HemiGameUI.bindControl('click', (field, event) => {
                                event.stopPropagation();
                                toggleSavePanel();
                            })
                        ),
                        title: escapeHtmlText(i18n('sim.tabBar.5')),
                        'aria-haspopup': 'dialog',
                    })}
                >
                    {'\n                    '}
                    <svg
                        {...HemiGameUI.fields('svg', {
                            'data-px': 'save',
                            viewBox: '0 0 20 20',
                            width: '15',
                            height: '15',
                            'aria-hidden': 'true',
                            fill: 'none',
                            stroke: 'currentColor',
                            'stroke-width': '1.6',
                            'stroke-linejoin': 'round',
                        })}
                    >
                        <path d={'M3.5 4.5a1 1 0 0 1 1-1h9l3 3v9a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z'}></path>
                        <path d={'M6.5 3.5v4h6v-4M6 16.5v-5h8v5'}></path>
                    </svg>
                    {'\n                    '}
                    <span>{i18n('sim.main.3')}</span>
                    {'\n                '}
                </button>
                {'\n                '}
                <button
                    {...HemiGameUI.fields('button', {
                        type: 'button',
                        class: 'save-tab-save',
                        id: 'saveTabSettingsBtn',
                        ...HemiGameUI.props(
                            HemiGameUI.bindControl('click', (field, event) => {
                                event.stopPropagation();
                                openSettingsPanel();
                            })
                        ),
                        title: escapeHtmlText(i18n('sim.tabBar.6')),
                        'aria-haspopup': 'dialog',
                    })}
                >
                    {'\n                    '}
                    <svg
                        {...HemiGameUI.fields('svg', {
                            'data-px': 'gear',
                            viewBox: '0 0 24 24',
                            width: '15',
                            height: '15',
                            'aria-hidden': 'true',
                            fill: 'none',
                            stroke: 'currentColor',
                            'stroke-width': '1.8',
                            'stroke-linecap': 'round',
                            'stroke-linejoin': 'round',
                        })}
                    >
                        <circle cx={'12'} cy={'12'} r={'3'}></circle>
                        <path
                            d={
                                'M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z'
                            }
                        ></path>
                    </svg>
                    {'\n                    '}
                    <span>{i18n('sim.tabBar.10')}</span>
                    {'\n                '}
                </button>
                {'\n            '}
            </>
        );
    // 다시 그려도 스크롤한 자리는 그대로, 보고 있는 세이브가 바뀌었을 때만 그 탭이 보이게 옮긴다
    const list = bar.querySelector('.save-tab-list');
    const byId = new Map(all.map((slot) => [slot.id, slot]));
    HemiGameUI.tabs(list, {
        t: i18n,
        slots: openIds.map((id) => byId.get(id)).filter(Boolean),
        current: cur,
        dirty: localState.saveDirty,
        select: switchToSaveTab,
        rename: renameNamedSlot,
        close: closeSaveTab,
    });
    if (viewState.shownSaveTab !== cur) {
        viewState.shownSaveTab = cur;
        revealActiveSaveTab();
    }
}
viewState.shownSaveTab = null;
function revealActiveSaveTab() {
    const list = document.querySelector('#saveTabBar .save-tab-list'),
        tab = list?.querySelector('.save-tab.active');
    if (!tab) return;
    const l = list.getBoundingClientRect(),
        t = tab.getBoundingClientRect(),
        pad = 24; // 옆 탭이 조금 보이게
    if (t.left < l.left + pad) list.scrollLeft += t.left - l.left - pad;
    else if (t.right > l.right - pad) list.scrollLeft += t.right - l.right + pad;
}
window.addEventListener('resize', revealActiveSaveTab);
window.addEventListener('load', () => setTimeout(revealActiveSaveTab, 0)); // 글꼴 · 창 크기가 정해진 뒤에 한 번 더
// 세로 휠로도 옆으로 넘긴다
document.addEventListener(
    'wheel',
    (e) => {
        const list = e.target.closest?.('.save-tab-list');
        if (!list || list.scrollWidth <= list.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
        e.preventDefault();
        list.scrollLeft += e.deltaY;
    },
    { passive: false }
);

// ===== 설정 창 (탭 바 오른쪽 "설정" 버튼) — 창 자체는 js/settings-window.js, 여기는 게임 화면에서 할 일만 =====
// 디버그 모드처럼 바로 따라오지 않는 것은 창을 닫을 때 다시 반영한다
// 창을 닫을 때 다시 그리는 것은 설정이 실제로 바뀌었을 때만 — 그냥 열었다 닫아도 refreshUI()가 화면 전체를 다시 그려 멈칫했다.
// 설정 창(다른 문서)이 저장소에 쓰면 storage 이벤트가 오고, 이 게임의 진행 · 보기 설정은 저장소를 거치지 않으므로 따로 견준다
localState.settingsStorageTouched = false;
window.addEventListener('storage', () => (localState.settingsStorageTouched = true));
const settingsViewSignature = () => JSON.stringify([HemiPlay.dump(), viewState.menuMode, viewState.partyUi]);
localState.settingsOpenSignature = null;
window.HemiSettingsHooks = {
    open() {
        if (typeof closeSavePanel === 'function') closeSavePanel();
        if (typeof closeDatePanel === 'function') closeDatePanel();
        hideSaveTabAllPopups();
        const button = document.getElementById('saveTabSettingsBtn');
        // 눌린 표시만 바뀐다 — 실행 취소 감시에서 뺀다
        button?.setAttribute('data-undo-ignore', '');
        button?.classList.add('active');
        localState.settingsStorageTouched = false;
        localState.settingsOpenSignature = settingsViewSignature();
    },
    close() {
        document.getElementById('saveTabSettingsBtn')?.classList.remove('active');
        if (window.HemiDev && HemiDev.hiddenGov) HemiDev.hiddenGov.render();
        if (!localState.settingsStorageTouched && localState.settingsOpenSignature === settingsViewSignature()) return;
        try {
            refreshUI();
        } catch (e) {
            /* 화면 준비 전 */
        }
    },
    // 언어를 바꾸면 저장한 뒤 같은 세이브로 다시 연다
    language(code) {
        confirmSaveBeforeLeaving(i18n('settings.lang.confirm'), () => {
            setLang(code);
            try {
                if (localState.activeSlotId && !localState.noOpenTab)
                    sessionStorage.setItem('hemiBootLoadSlotId', localState.activeSlotId);
            } catch (e) {
                /* 저장 불가 */
            }
            localState.suppressAutosaveOnUnload = true;
            HemiLoad.reload((HemiLang.list().find((l) => l.code === code) || {}).name);
        });
    },
};
// 자동 저장 켜기 · 간격은 설정 창(다른 문서)에서도 바꾼다
window.addEventListener('storage', (e) => {
    if (e.key === AUTOSAVE_ENABLED_KEY && (e.newValue !== 'false') !== localState.autosaveEnabled)
        setAutosaveEnabled(e.newValue !== 'false');
    if (e.key === AUTOSAVE_INTERVAL_KEY && Number(e.newValue) !== localState.autosaveIntervalSec)
        setAutosaveInterval(e.newValue);
});

// ===== 저장 창 (탭 바 오른쪽 "저장" 버튼) — 구 국가 > 저장을 떠 있는 창으로 =====
function openSavePanel() {
    const ov = document.getElementById('savePanelLayer');
    if (!ov) return;
    if (typeof closeDatePanel === 'function') closeDatePanel();
    hideSaveTabAllPopups();
    renderSaveTabUI();
    ov.style.display = '';
    document.getElementById('saveTabSaveBtn')?.classList.add('active');
    ov.querySelector('.save-panel-close')?.focus({ preventScroll: true });
}
function closeSavePanel() {
    const ov = document.getElementById('savePanelLayer');
    if (ov) ov.style.display = 'none';
    document.getElementById('saveTabSaveBtn')?.classList.remove('active');
}
function isSavePanelOpen() {
    const ov = document.getElementById('savePanelLayer');
    return !!ov && ov.style.display !== 'none';
}
function toggleSavePanel() {
    isSavePanelOpen() ? closeSavePanel() : openSavePanel();
}

// 상단 탭 바 맨 왼쪽 집 아이콘 — 지금 상태를 바로 저장한 뒤 메인 화면(index.html)으로 돌아간다
function goHomeScreen() {
    const go = () => {
        localState.suppressAutosaveOnUnload = true;
        HemiLoad.home();
    };
    if (localState.autosaveEnabled && localState.activeSlotId && !localState.noOpenTab) {
        HemiLoad.home(undefined, () => {
            flushSaveSoon();
            saveActiveNow();
            localState.suppressAutosaveOnUnload = true;
        });
        return false;
    } // 묻지 않는 경우 — 막대를 띄운 다음 저장
    try {
        confirmSaveBeforeLeaving(i18n('sim.panels.2'), go);
    } catch (e) {
        go();
    } // 저장 중 오류가 나도 이동은 계속
    return false;
}

function hideSaveTabAllPopups() {
    const menu = document.getElementById('saveTabNewMenu');
    const presetList = document.getElementById('saveTabPresetList');
    if (menu) menu.style.display = 'none';
    if (presetList) presetList.style.display = 'none';
}

function showSaveTabNewMenu() {
    hideSaveTabAllPopups();
    localState.pendingPresetId = null;
    const menu = document.getElementById('saveTabNewMenu');
    if (menu) menu.style.display = 'flex';
}

function showSaveTabNewInput() {
    hideSaveTabAllPopups();
    document.getElementById('saveTabNewBtn').style.display = 'none';
    const wrap = document.getElementById('saveTabNewInputWrap');
    wrap.style.display = 'flex';
    const input = document.getElementById('saveTabNewInput');
    if (!localState.pendingPresetId) input.value = '';
    input.focus();
    input.select();
}

function hideSaveTabNewInput() {
    localState.pendingPresetId = null;
    hideSaveTabAllPopups();
    const btn = document.getElementById('saveTabNewBtn');
    const wrap = document.getElementById('saveTabNewInputWrap');
    if (btn) btn.style.display = '';
    if (wrap) wrap.style.display = 'none';
}
