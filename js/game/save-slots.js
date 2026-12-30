// ===== 저장 슬롯 (localStorage) =====
// 탭 하나 = 세이브 하나, 세이브 하나 = 가장 최근 상태 하나. 자동저장(켜져 있으면 주기마다 · 탭을 옮기거나 닫을 때)과
// 지금 저장(Ctrl+S)이 모두 열려 있는 세이브 자체에 덮어쓴다. 시점을 따로 남기고 싶으면 "다른 이름으로 저장"으로 사본을 만든다.
// 예전 형식은 읽을 때 바꿔 둔다 — 세이브마다 따로 있던 "OO 자동저장"은 더 최근이면 세이브에 합치고,
// 어느 세이브에도 속하지 않던 전역 자동저장("새 의회 (1)", 그 전엔 "기존 저장" · "자동저장")은 "이전 자동저장"이라는 보통 세이브로.
// (세이브와 자동저장을 둘 다 보관하던 때는 큰 지도가 든 세이브 하나가 저장 공간을 두 배로 써서 금방 가득 찼다)
// Safari의 file:// 접근 차단, 프라이빗 모드, 저장소 차단 설정 등에서는
// localStorage 자체에 접근하는 것만으로도 예외가 발생할 수 있으므로
// 모든 접근을 반드시 try/catch로 감싼다 — 그렇지 않으면 window.onload 안에서
// 예외가 나는 순간 이후의 전체 초기화 코드가 실행되지 않아 앱 자체가 먹통이 된다.
const SAVE_SLOTS_KEY = 'hemiParliamentSaveSlots';
const LEGACY_AUTOSAVE_KEY = 'hemiParliamentAutosave'; // 세이브 슬롯 통합 이전, 단일 키에 저장하던 구버전 자동저장
const ACTIVE_SLOT_KEY = 'hemiParliamentActiveSlotId'; // 지금(마지막으로) 열려 있던 세이브의 id
const AUTOSAVE_ENABLED_KEY = 'hemiParliamentAutosaveEnabled';
const AUTOSAVE_INTERVAL_KEY = 'hemiParliamentAutosaveIntervalSec';
const AUTOSAVE_INTERVAL_OPTIONS = [15, 30, 60, 180, 300, 600]; // 초 단위 — 15초/30초/1분/3분/5분/10분
const AUTOSAVE_INTERVAL_DEFAULT = 15;
const MAX_SAVE_SLOTS = 20;
localState.autosaveEnabled = true;
localState.autosaveIntervalSec = AUTOSAVE_INTERVAL_DEFAULT;
localState.autosaveTimer = null;
localState.localStorageAvailable = true;
localState.activeSlotId = null;

function checkLocalStorageAvailable() {
    try {
        const testKey = '__dno_ls_test__';
        localStorage.setItem(testKey, '1');
        localStorage.removeItem(testKey);
        return true;
    } catch(e) { return false; }
}

function normalizeSaveMeta(state) {
    if(!state || typeof state !== 'object') return false;
    if(!state.meta || typeof state.meta !== 'object') { state.meta = { app: SAVE_APP_ID }; return true; }
    if(state.meta.app === SAVE_APP_ID) return false;
    state.meta.app = SAVE_APP_ID;
    return true;
}

// 모든 세이브를 상태까지 통째로 — 예전 형식을 고칠 때 말고는 쓰지 말 것 (세이브가 많으면 화면이 멈춘다). 목록은 loadSaveMetas, 하나는 loadSlotState
function loadSaveSlots() {
    if(!localState.localStorageAvailable) return [];
    let slots;
    try { slots = JSON.parse(safeLsGet(SAVE_SLOTS_KEY) || '[]'); }
    catch(e) {
        // 깨진 목록 — 원본을 옮겨 두고 살릴 수 있는 세이브만 (js/slotstore.js)
        if(!HemiSlotStore.rescue(LS_PREFIX + SAVE_SLOTS_KEY)) return [];
        try { slots = JSON.parse(safeLsGet(SAVE_SLOTS_KEY) || '[]'); } catch(e2) { return []; }
    }
    if(!Array.isArray(slots)) return [];
    localState.saveSlotsChecked = true;
    // 예전 자동저장 칸(js/slotstore.js tidy)과 예전 형식(DATANET) 세이브는 Hemicycle 형식으로 바꿔 한 번 다시 저장
    let changed = HemiSlotStore.tidy(slots);
    slots.forEach(sl => { if(sl && normalizeSaveMeta(sl.state)) changed = true; });
    if(changed) persistSaveSlots(slots);
    return slots;
}
// 세이브 하나의 상태 — 없거나 읽지 못하면 null
function loadSlotState(id) {
    try {
        const state = JSON.parse(HemiSlotStore.stateJson(LS_PREFIX + SAVE_SLOTS_KEY, id) || 'null');
        normalizeSaveMeta(state);
        return state;
    } catch(e) { return null; }
}
const namedSaves = () => loadSaveMetas().filter(s => !s.isAutosave);
const findSave = id => namedSaves().find(s => s.id === id);
// 세이브 하나를 목록 끝에 더한다 (상태는 JSON 글자로). 저장하지 못하면 false
function addSaveSlot(id, name, json) {
    if(!saveStateSound()) return false;
    const now = new Date().toISOString();
    loadSaveMetas(); // 예전 형식 고치기를 먼저 거치게
    try { return !!HemiSlotStore.addSlot(LS_PREFIX + SAVE_SLOTS_KEY, { id, name, isAutosave: false, createdAt: now, savedAt: now }, json); }
    catch(e) { return false; }
}
// 새 세이브 id — 같은 1ms에 두 번 만들어도 겹치지 않게
function newSlotId() {
    const have = new Set(loadSaveMetas().map(s => s.id)), base = 'slot' + Date.now();
    let id = base;
    for(let i = 2; have.has(id); i++) id = `${base}-${i}`;
    return id;
}
// 저장 직전 검사 — 지금 상태의 뼈대가 깨져 있으면 쓰지 않고 마지막 저장을 그대로 둔다
function saveStateSound() {
    const issues = HemiElection.saveGuard.liveIssues({ parties: simState.parties, ideologies: simState.ideologies, coalitions: simState.coalitions });
    if(!issues.length) return true;
    console.error('[세이브] 저장하지 않음:', issues);
    showCustomAlert(i18n('sim.backup.unsound'));
    return false;
}

// ===== 자동 백업 — 덮어쓰기 직전의 내용을 따로 둔다 =====
// 웹: IndexedDB (frontend/src/save-backups.ts) · 앱: 세이브 폴더의 backup/ (electron/saves.js가 저장할 때 알아서)
const BACKUP_KEEP_KEY = 'hemiParliamentBackupKeep';
localState.backupKeep = HemiElection.saveBackups.BACKUP_KEEP_DEFAULT;
const folderBackups = () => !!(window.HemiSaveFolder && HemiSaveFolder.backups && HemiSlotStore.inFolder(LS_PREFIX + SAVE_SLOTS_KEY));
const backupOwner = id => `${LS_PREFIX + SAVE_SLOTS_KEY}|${id}`;
function loadBackupPreference() {
    const stored = parseInt(safeLsGet(BACKUP_KEEP_KEY), 10);
    if(HemiElection.saveBackups.BACKUP_KEEP_OPTIONS.includes(stored)) localState.backupKeep = stored;
    window.HemiSaveFolder?.setBackupKeep?.(localState.backupKeep);
}
function setBackupKeep(n) {
    n = parseInt(n, 10);
    if(!HemiElection.saveBackups.BACKUP_KEEP_OPTIONS.includes(n)) return;
    localState.backupKeep = n;
    safeLsSet(BACKUP_KEEP_KEY, String(n));
    window.HemiSaveFolder?.setBackupKeep?.(n);
}
// force: 다른 내용으로 갈아 끼우는 저장(같은 이름으로 덮기)은 간격과 상관없이
function backupBeforeOverwrite(id, force) {
    if(folderBackups()) return;
    try { HemiElection.saveBackups.webBackups.capture(backupOwner(id), HemiSlotStore.stateJson(LS_PREFIX + SAVE_SLOTS_KEY, id), localState.backupKeep, force); }
    catch(e) { console.warn('[세이브 백업] 실패:', e); }
}
async function listSaveBackups(id) {
    try { return folderBackups() ? HemiSaveFolder.backups(LS_PREFIX + SAVE_SLOTS_KEY, id) : await HemiElection.saveBackups.webBackups.list(backupOwner(id)); }
    catch(e) { return []; }
}
// 백업은 지금 세이브를 덮지 않고 새 세이브로 만들어 연다
async function restoreSaveBackup(id, backupId) {
    const slot = findSave(id);
    if(!slot) return false;
    if(namedSaves().length >= MAX_SAVE_SLOTS) { showCustomAlert(i18n('sim.saveAs.5', { MAX_SAVE_SLOTS })); return false; }
    let state = null;
    try {
        const text = folderBackups() ? HemiSaveFolder.backupText(LS_PREFIX + SAVE_SLOTS_KEY, id, backupId) : await HemiElection.saveBackups.webBackups.read(backupId);
        state = JSON.parse(text || 'null');
        HemiElection.saveGuard.prepareSave(state);
    } catch(e) { showCustomAlert(i18n('sim.backup.restoreFailed')); return false; }
    autosaveNow();
    const newId = newSlotId(), name = uniqueSaveName(i18n('sim.backup.restoredName', { name: slot.name }));
    const now = new Date().toISOString();
    try { if(!HemiSlotStore.addSlot(LS_PREFIX + SAVE_SLOTS_KEY, { id: newId, name, isAutosave: false, createdAt: now, savedAt: now }, JSON.stringify(state))) throw Error('not added'); }
    catch(e) { showCustomAlert(i18n('sim.backup.restoreFailed')); return false; }
    ensureTabOpen(newId);
    switchToSaveTab(newId);
    renderSaveTabUI();
    return true;
}
// 세이브를 읽지 못할 때 — 백업이 있으면 가장 최근 것을 새 세이브로 복구할지 묻는다
function reportUnreadableSave(id) {
    listSaveBackups(id).then(list => {
        if(!list.length) { showCustomAlert(i18n('sim.tabs.8')); return; }
        showCustomConfirm(i18n('sim.backup.offer', { time: new Date(list[0].at).toLocaleString(document.documentElement.lang || 'ko') }), () => restoreSaveBackup(id, list[0].id));
    });
}

// 저장이 안 된 까닭이 저장 폴더(앱)면 그 까닭을 이미 알렸다 (js/desktopsaves.js) — "저장 공간이 가득" 안내는 브라우저 저장소일 때만
const folderFailed = () => !!(window.HemiSaveFolder && HemiSaveFolder.lastErrorCode() && HemiSlotStore.inFolder(LS_PREFIX + SAVE_SLOTS_KEY));
function persistSaveSlots(slots) { return safeLsSet(SAVE_SLOTS_KEY, JSON.stringify(slots)); }
// 세이브 목록의 정보만 (이름 · 시각 · 색 등, 상태 빼고) — 목록 · 탭 바 · 지금 세이브 카드를 그릴 때.
// 목록 전체를 읽으면 모든 세이브의 상태까지 풀어야 해서 큰 세이브에서 저장 · 탭 전환마다 화면이 멈췄다 (v1.7.1)
localState.saveSlotsChecked = false; // 예전 형식 고치기(loadSaveSlots)를 한 번은 거친 뒤에만 빠른 길을 쓴다
function loadSaveMetas() {
    if(!localState.localStorageAvailable) return [];
    const key = LS_PREFIX + SAVE_SLOTS_KEY;
    if(!localState.saveSlotsChecked && HemiSlotStore.inFolder && HemiSlotStore.inFolder(key)) localState.saveSlotsChecked = true; // 앱의 저장 폴더 — 목록만 읽으면 된다
    return (localState.saveSlotsChecked && HemiSlotStore.metas(key)) || loadSaveSlots();
}

function loadActiveSlotId() { localState.activeSlotId = safeLsGet(ACTIVE_SLOT_KEY) || null; }
function setActiveSlotId(id) {
    localState.activeSlotId = id || null;
    if(localState.activeSlotId) safeLsSet(ACTIVE_SLOT_KEY, localState.activeSlotId);
    else safeLsRemove(ACTIVE_SLOT_KEY);
    // 무엇이든 열면(탭 전환·세이브 열기·새로 만들기) 그 탭을 탭 바에 띄우고 빈 화면 상태를 끝낸다.
    // 아무 세이브도 열려 있지 않으면 빈 화면
    if(localState.activeSlotId) { ensureTabOpen(localState.activeSlotId); setNoOpenTab(false); }
    else setNoOpenTab(true);
}

// 구버전(단일 AUTOSAVE_KEY) 자동저장 데이터를 새 통합 슬롯 배열로 옮김 —
// 그렇지 않으면 이전 버전을 쓰던 사용자가 업데이트 후 "저장이 사라졌다"고 느끼게 됨.
function migrateLegacyAutosave() {
    const legacyRaw = safeLsGet(LEGACY_AUTOSAVE_KEY);
    if(!legacyRaw) return;
    const slots = loadSaveSlots();
    let legacyState;
    // 읽지 못하는 기록은 버리지 않고 따로 보관한 뒤에만 지운다
    try { legacyState = JSON.parse(legacyRaw); } catch(e) { if(HemiSlotStore.quarantine(LS_PREFIX + LEGACY_AUTOSAVE_KEY, legacyRaw)) safeLsRemove(LEGACY_AUTOSAVE_KEY); return; }
    slots.unshift({ id: 'autosave', isAutosave: true, savedAt: legacyState?.meta?.savedAt || new Date().toISOString(), state: legacyState });
    HemiSlotStore.tidy(slots);
    if(persistSaveSlots(slots)) safeLsRemove(LEGACY_AUTOSAVE_KEY); // 옮겨 쓰지 못했으면 예전 기록을 그대로
}

// ===== 열린 탭 목록 (진짜 프로그램처럼) — 탭을 닫아도 세이브는 지워지지 않는다(삭제는 저장 목록에서) =====
// 저장값이 없으면(이전 버전) 기본 세션 + 모든 세이브가 열린 것으로 본다. 탭을 모두 닫으면 아래 화면은 빈다.
const OPEN_TABS_KEY = 'hemiOpenSaveTabs';
localState.noOpenTab = false;
localState.unsavedPlay = false; // 미리보기를 저장 없이 연 상태
function currentTabId() { return localState.activeSlotId; }
function loadOpenTabs(slots = loadSaveMetas()) {
    const named = slots.filter(s => !s.isAutosave).sort((a,b) => new Date(a.createdAt||a.savedAt||0) - new Date(b.createdAt||b.savedAt||0));
    let ids = null;
    try { ids = JSON.parse(safeLsGet(OPEN_TABS_KEY) || 'null'); } catch(e) { ids = null; }
    if(!Array.isArray(ids)) ids = named.map(n => n.id);
    const valid = new Set(named.map(n => n.id));
    return ids.filter((id, i) => valid.has(id) && ids.indexOf(id) === i);
}
function saveOpenTabs(ids) { if(localState.localStorageAvailable) safeLsSet(OPEN_TABS_KEY, JSON.stringify(ids)); }
function ensureTabOpen(id) {
    const ids = loadOpenTabs();
    if(!ids.includes(id)) { ids.push(id); saveOpenTabs(ids); }
}
function setNoOpenTab(on) {
    localState.noOpenTab = !!on;
    document.body?.classList.toggle('no-open-tab', localState.noOpenTab);
    if(localState.noOpenTab) renderEmptyWorkspace();
}
// 열린 세이브가 없을 때 — 텅 빈 화면에 갇히지 않게 다음에 할 일을 보여 준다
function renderEmptyWorkspace() {
    let box = document.getElementById('emptyWorkspace');
    if(!box) { box = document.createElement('div'); box.id = 'emptyWorkspace'; document.body.appendChild(box); }
    const full = localState.storageFull;
    HemiGameUI.emptyWorkspace(box, i18n, full);
    box.querySelector('[data-ws="saves"]').addEventListener('click', () => HemiLoad.home(full ? 'index.html#saves-continue' : 'index.html#saves'));
    box.querySelector('[data-ws="home"]').addEventListener('click', () => HemiLoad.home());
}
// 탭 닫기 — 지금 탭을 닫으면 오른쪽(없으면 왼쪽) 탭으로 옮겨 가고, 남은 탭이 없으면 빈 화면
function closeSaveTab(id) {
    const ids = loadOpenTabs();
    const idx = ids.indexOf(id);
    if(idx < 0) return;
    const isCurrent = !localState.noOpenTab && id === currentTabId();
    const doClose = () => {
        ids.splice(idx, 1);
        saveOpenTabs(ids);
        if(!isCurrent) { renderSaveTabBar(); return; }
        const next = ids[idx] || ids[idx - 1];
        setNoOpenTab(true);
        if(next) switchToSaveTab(next);
        else { hideSaveTabNewInput(); renderSaveTabUI(); }
    };
    if(isCurrent) confirmSaveBeforeLeaving(i18n('sim.tabs.1'), doClose);
    else doClose();
}

function loadAutosavePreference() {
    localState.localStorageAvailable = checkLocalStorageAvailable();
    if(!localState.localStorageAvailable) { localState.autosaveEnabled = false; return; }
    loadBackupPreference();
    migrateLegacyAutosave();
    loadActiveSlotId(); // 탭으로 띄우는 건 부팅 때 (탭을 모두 닫아 두었으면 다시 띄우지 않음)
    const stored = safeLsGet(AUTOSAVE_ENABLED_KEY);
    localState.autosaveEnabled = stored === null ? true : stored === 'true';
    const storedInterval = parseInt(safeLsGet(AUTOSAVE_INTERVAL_KEY), 10);
    localState.autosaveIntervalSec = AUTOSAVE_INTERVAL_OPTIONS.includes(storedInterval) ? storedInterval : AUTOSAVE_INTERVAL_DEFAULT;
}

function autosaveIntervalLabel() {
    return localState.autosaveIntervalSec >= 60 ? i18n('sim.tabs.2', { autosaveIntervalSec: localState.autosaveIntervalSec / 60 }) : i18n('sim.tabs.3', { autosaveIntervalSec: localState.autosaveIntervalSec });
}
function setAutosaveInterval(sec) {
    sec = parseInt(sec, 10);
    if(!AUTOSAVE_INTERVAL_OPTIONS.includes(sec)) return;
    localState.autosaveIntervalSec = sec;
    safeLsSet(AUTOSAVE_INTERVAL_KEY, String(sec));
    if(localState.autosaveEnabled) startAutosaveTimer();
    renderSaveTabUI();
}

function setAutosaveEnabled(enabled) {
    if(!localState.localStorageAvailable) {
        showCustomAlert(i18n('sim.tabs.4'));
        renderSaveTabUI();
        return;
    }
    localState.autosaveEnabled = enabled;
    safeLsSet(AUTOSAVE_ENABLED_KEY, String(enabled));
    if(enabled) { autosaveNow(); startAutosaveTimer(); }
    else stopAutosaveTimer();
    renderSaveTabUI();
}

// ── 저장하지 않은 변경사항 ──
// saveDirty: 마지막 저장 뒤로 바뀐 게 있는지 (탭 이름 옆 ● 표시). 실행 취소 기록이 쌓일 때 켜지고, 저장하면 꺼진다.
// lastSavedJSON: 마지막으로 저장하거나 연 상태 — 자동저장 주기마다 비교해서 바뀐 게 없으면 저장소에 다시 쓰지 않는다
localState.saveDirty = false;
localState.lastSavedJSON = null;
localState.storageFull = false;
localState.saveDirtyMarks = 0; // "바뀜" 표시가 켜진 횟수 — 뒤에서 저장하는 동안 새로 바뀐 게 있었는지 알아보려고
function setSaveDirty(v) {
    v = !!v;
    if(v) localState.saveDirtyMarks++;
    if(localState.saveDirty === v) return;
    localState.saveDirty = v;
    renderSaveTabBar();
    renderSaveCurrentCard();
}
// 세이브를 열거나 새로 만든 직후 — 지금 상태를 "저장된 상태"로 기억
function markSavedBaseline() {
    try { localState.lastSavedJSON = saveCompareText(currentStateJSON()); } catch(e) { localState.lastSavedJSON = null; }
    setSaveDirty(false);
}
// 상태 JSON에서 저장 시각(meta.savedAt)만 뺀 글자 — "바뀐 게 없음" 비교용.
// 그 시각은 getAppState를 부를 때마다 새로 찍혀서, 넣고 비교하면 한 번도 같지 않았다 — 가만히 둬도 자동저장 주기마다 세이브 전체를 다시 썼다 (v1.7.1에서 고침)
function saveCompareText(json) {
    const i = json.indexOf('"savedAt":"');
    if(i < 0 || i > 200) return json;
    const end = json.indexOf('"', i + 11);
    return end < 0 ? json : json.slice(0, i) + json.slice(end + 1);
}
// 저장할 글자를 만들지 못하면(어느 기능의 자료가 깨짐) 마지막 저장을 그대로 두고 한 번만 알린다. 못 만들면 null
localState.saveStateFailed = false;
function stateJSONForSave() {
    try { const json = currentStateJSON(); localState.saveStateFailed = false; return json; }
    catch(e) {
        HemiGameUI.recordFault('save', e, 'state');
        console.error('[세이브] 상태를 만들지 못함:', e);
        setSaveDirty(true);
        if(!localState.saveStateFailed) { localState.saveStateFailed = true; HemiGameUI.faultDialog(i18n('fault.save')); }
        return null;
    }
}
// 열려 있는 세이브에 지금 상태를 저장 — 자동저장 · 지금 저장(Ctrl+S) · 탭 전환이 모두 여기로. 열린 세이브가 없으면 저장할 것도 없다
function saveActiveNow(force) {
    if(!localState.localStorageAvailable || localState.noOpenTab || !localState.activeSlotId) return false;
    cancelSaveSoon(); // 곧 하려던 저장은 이 저장이 대신한다
    // 화면이 그대로면 마지막에 만든 상태 글자를 다시 쓴다 (자동저장 주기마다 6~10MB를 새로 만들지 않게)
    const json = stateJSONForSave();
    if(json === null) return false;
    if(!force && saveCompareText(json) === localState.lastSavedJSON) { keepUndoBaseThrough(json, () => setSaveDirty(false)); return true; } // 바뀐 게 없음
    return keepUndoBaseThrough(json, () => commitSave(json));
}
function commitSave(json) {
    // 이 세이브의 상태 글자만 갈아 끼운다 (목록 전체를 다시 읽고 쓰지 않음)
    let done = null;
    if(!saveStateSound()) { setSaveDirty(true); return false; }
    loadSaveMetas(); // 예전 형식 고치기를 먼저 거치게
    backupBeforeOverwrite(localState.activeSlotId);
    try { done = HemiSlotStore.updateSlot(LS_PREFIX + SAVE_SLOTS_KEY, localState.activeSlotId, { savedAt: new Date().toISOString() }, json); }
    catch(e) { HemiGameUI.recordFault('save', e, 'write'); warnStorageFull((findSave(localState.activeSlotId) || {}).name || ''); return false; }
    if(done !== 'ok') { setActiveSlotId(null); renderSaveTabUI(); return false; } // 세이브가 (다른 창에서) 삭제됨 — 빈 화면으로
    localState.storageFull = false;
    localState.lastSavedJSON = saveCompareText(json);
    setSaveDirty(false);
    renderSaveTabUI();
    return true;
}
// 곧 저장 — 연달아 오는 저장 요청(지도 칠하기 · 실시간 시계)을 하나로 묶고, 큰 세이브는 압축을 먼저 뒤에서 해 둔 다음 쓴다.
// 세이브를 떠나거나(탭 옮기기 · 닫기) 창을 닫을 때는 기다리던 저장을 그 자리에서 마친다 (flushSaveSoon)
localState.saveSoonTimer = null;
localState.saveSoonSeq = 0;
localState.saveSoonWaiting = false;
function cancelSaveSoon() {
    if(localState.saveSoonTimer) { clearTimeout(localState.saveSoonTimer); localState.saveSoonTimer = null; }
    localState.saveSoonSeq++;
    localState.saveSoonWaiting = false;
}
function saveActiveSoon(delay) {
    if(!localState.localStorageAvailable || localState.noOpenTab || !localState.activeSlotId) return;
    if(localState.saveSoonTimer) clearTimeout(localState.saveSoonTimer);
    localState.saveSoonWaiting = true;
    localState.saveSoonTimer = setTimeout(runSaveSoon, delay == null ? 250 : delay);
}
async function runSaveSoon() {
    localState.saveSoonTimer = null;
    const seq = ++localState.saveSoonSeq, slotId = localState.activeSlotId;
    if(!localState.localStorageAvailable || localState.noOpenTab || !slotId) { localState.saveSoonWaiting = false; return; }
    const marks = localState.saveDirtyMarks;
    const json = stateJSONForSave();
    if(json === null) { localState.saveSoonWaiting = false; return; }
    try { if(window.HemiSlotStore && HemiSlotStore.prepack) await HemiSlotStore.prepack(LS_PREFIX + SAVE_SLOTS_KEY, slotId, json); }
    catch(e) { /* 압축을 미리 못 해도 저장은 한다 */ }
    if(seq !== localState.saveSoonSeq || localState.saveSoonTimer) return; // 그새 바로 저장했거나 새 요청이 왔다 — 그쪽이 더 새 상태를 저장한다
    localState.saveSoonWaiting = false;
    if(slotId !== localState.activeSlotId || localState.noOpenTab) return;
    keepUndoBaseThrough(json, () => commitSave(json));
    if(marks !== localState.saveDirtyMarks) setSaveDirty(true); // 압축하는 사이 바뀐 것은 아직 저장 전
}
function flushSaveSoon() { if(localState.saveSoonWaiting) saveActiveNow(true); }
// 자동저장이 켜져 있을 때만 저장 (주기 타이머 · 탭 옮기기 · 페이지 닫기)
function autosaveNow() {
    if(localState.autosaveEnabled) saveActiveNow();
}
// 저장 공간이 가득 차 저장에 실패 — 한 번만 알리고, 저장 창에도 빨갛게 표시
function warnStorageFull(name) {
    setSaveDirty(true);
    if(localState.storageFull) { renderSaveCurrentCard(); return; }
    if(folderFailed()) { renderSaveCurrentCard(); return; }
    localState.storageFull = true;
    renderSaveCurrentCard();
    showCustomAlert(i18n('sim.tabs.5', { name }));
}
// 앱이 뒤에서 하던 저장이 실패했다 (js/desktopsaves.js가 까닭을 알린다) — 아직 저장 전으로 되돌려 다음 자동저장이 다시 쓰게
window.addEventListener('hemi-save-failed', e => { if(e.detail.id === localState.activeSlotId) { localState.lastSavedJSON = null; setSaveDirty(true); } });
function saveStorageUsageText() {
    // 실제로 저장소에 쓰인 크기 (js/slotstore.js가 세이브를 압축해 둠)
    const len = HemiSlotStore.storedLength(LS_PREFIX + SAVE_SLOTS_KEY), n = namedSaves().length;
    if(len == null) return i18n('sim.tabs.count', { v: n }); // 앱 — 폴더라 한도가 없다
    const size = len >= 1024 * 1024 ? `${(len / 1024 / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round(len / 1024))}KB`;
    return i18n('sim.tabs.6', { v: n, size });
}

// 자동저장 주기 — 바뀐 게 있을 때만, 그리고 미리 압축하는 뒤쪽 저장(saveActiveSoon)으로.
// 바로 저장(saveActiveNow)은 큰 프리셋(6~10MB)에서 압축 없이 통째로 써서 15초마다 화면이 0.3~0.5초 멈췄다
function autosaveTick() {
    if(!localState.autosaveEnabled || !localState.localStorageAvailable || localState.noOpenTab || !localState.activeSlotId || localState.saveSoonWaiting) return;
    if(localState.pendingUndoSnapshot !== null) return; // 조작 중 — 끝난 뒤 다음 주기에
    const json = stateJSONForSave();
    if(json === null) return;
    if(saveCompareText(json) === localState.lastSavedJSON) { keepUndoBaseThrough(json, () => setSaveDirty(false)); return; }
    saveActiveSoon(0);
}
function startAutosaveTimer() {
    stopAutosaveTimer();
    localState.autosaveTimer = setInterval(autosaveTick, localState.autosaveIntervalSec * 1000);
}
function stopAutosaveTimer() {
    if(localState.autosaveTimer) { clearInterval(localState.autosaveTimer); localState.autosaveTimer = null; }
}

// 열려 있는 세이브를 다시 불러온다
function loadFromAutosave() {
    if(!localState.localStorageAvailable || !localState.activeSlotId) return false;
    const state = loadSlotState(localState.activeSlotId);
    if(!state) return false;
    try { applyStateSafely(state); return true; }
    catch(e) { HemiGameUI.recordFault('save', e, 'open'); console.error('[세이브] 열지 못함:', e); return false; }
}

// 저장하지 않은 변경사항을 버리고 마지막으로 저장한 상태로 되돌린다
function revertToLastSave() {
    if(!localState.activeSlotId) return;
    showCustomConfirm(i18n('sim.tabs.7'), () => {
        if(!loadFromAutosave()) { showCustomAlert(i18n('sim.tabs.8')); return; }
        simulate(); refreshUI();
        markSavedBaseline();
        renderSaveTabUI();
    });
}

function renderSaveTabUI() {
    renderSaveSlotList();
    renderSaveTabBar();
    renderSaveCurrentCard();
    const toggle = document.getElementById('autosaveToggle');
    const info = document.getElementById('autosaveStatusText');
    const intervalSelect = document.getElementById('autosaveIntervalSelect');
    if(intervalSelect) intervalSelect.value = String(localState.autosaveIntervalSec);
    const keepSelect = document.getElementById('backupKeepSelect');
    if(keepSelect) keepSelect.value = String(localState.backupKeep);
    window.HemiSaveBackupList?.close();
    if(!localState.localStorageAvailable) {
        if(toggle) { toggle.checked = false; toggle.disabled = true; }
        if(intervalSelect) intervalSelect.disabled = true;
        if(info) info.textContent = i18n('sim.tabs.9');
        return;
    }
    if(toggle) { toggle.checked = localState.autosaveEnabled; toggle.disabled = false; }
    if(intervalSelect) intervalSelect.disabled = false;
    if(!info) return;
    if(!localState.autosaveEnabled) { info.textContent = i18n('sim.tabs.10'); return; }
    const slots = loadSaveMetas();
    const cur = localState.activeSlotId ? slots.find(s => s.id === localState.activeSlotId && !s.isAutosave) : null;
    info.textContent = cur ? i18n('sim.tabs.11', { autosaveIntervalLabel: autosaveIntervalLabel(), name: cur.name }) : i18n('sim.tabs.12');
}

// 이름이 겹치면 " (2)", " (3)"...을 붙여 비어 있는 이름을 만든다
function uniqueSaveName(base) {
    const names = new Set(namedSaves().map(s => s.name));
    if(!names.has(base)) return base;
    for(let i = 2; ; i++) { const n = `${base} (${i})`; if(!names.has(n)) return n; }
}
