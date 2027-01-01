// ===== 설정 화면 (settings.html) — 왼쪽 분류 목록 · 오른쪽 설정. 메인 메뉴와 게임 화면이 창으로 띄운다 (js/settings-window.js) =====
const $id = id => document.getElementById(id);

const desktopApi = window.hemicycleDesktop || null;
const lifetime = new AbortController();
window.addEventListener('pagehide', () => lifetime.abort(), {once:true});
function disposeWithSettings(unsubscribe) {
    if (typeof unsubscribe === 'function') lifetime.signal.addEventListener('abort', unsubscribe, {once:true});
}
HemiGameUI.settingsShell(document.querySelector('.set-shell'), {
    submit:submitDevCode,
    actions:{
        'onThemeColorChange': field => onThemeColorChange(field.value),
        'onThemeColorHexChange': field => onThemeColorHexChange(field.value),
        'onThemeColorReset': () => onThemeColorReset(),
        'selectTipGray-neon': () => selectTipGray('neon'),
        'selectTipGray-gray': () => selectTipGray('gray'),
        'downloadThemeTemplate': () => downloadThemeTemplate(),
        'openMods': () => openMods(),
        'pickFontFamily-modern': () => pickFontFamily('modern'),
        'pickFontFamily-neon': () => pickFontFamily('neon'),
        'previewFontAdjust': field => previewFontAdjust(field.value),
        'commitFontAdjust': field => commitFontAdjust(field.value),
        'resetFontAdjust': () => resetFontAdjust(),
        'importFont': () => importFont(),
        'showSystemFonts': () => showSystemFonts(),
        'renderSystemFonts': () => renderSystemFonts(),
        'selectDisplayMode-windowed': () => selectDisplayMode('windowed'),
        'selectDisplayMode-fullscreen': () => selectDisplayMode('fullscreen'),
        'selectDisplayMode-borderless': () => selectDisplayMode('borderless'),
        'selectResolution': field => selectResolution(field.value),
        'stepZoom--1': () => stepZoom(-1),
        'stepZoom-1': () => stepZoom(1),
        'setPlayScope-game': () => setPlayScope('game'),
        'setPlayScope-base': () => setPlayScope('base'),
        'pickPlay-time-turn': () => pickPlay('time','turn'),
        'pickPlay-time-realtime': () => pickPlay('time','realtime'),
        'pickMenuMode-simple': () => pickMenuMode('simple'),
        'pickMenuMode-full': () => pickMenuMode('full'),
        'pickPlay-vote-new': () => pickPlay('vote','new'),
        'pickPlay-vote-classic': () => pickPlay('vote','classic'),
        'pickPlay-count-seq': () => pickPlay('count','seq'),
        'pickPlay-count-random': () => pickPlay('count','random'),
        'selectExecButton': () => selectExecButton(!getExecButton()),
        'selectSnow': () => selectSnow(!getSnow()),
        'toggleAutosaveSetting': () => toggleAutosaveSetting(),
        'selectAutosaveInterval': field => selectAutosaveInterval(field.value),
        'openSaveDir': () => openSaveDir(),
        'chooseSaveDir': () => chooseSaveDir(),
        'resetSaveDir': () => resetSaveDir(),
        'loadLanguage': () => document.getElementById('langPackInput').click(),
        'importSettingsLangPack': field => importSettingsLangPack(field),
        'installUpdateNow': () => installUpdateNow(),
        'checkUpdateNow': () => checkUpdateNow(),
        'openReleases': () => hemicycleDesktop.openReleases(),
        'turnOffDevMode': () => turnOffDevMode(),
        'selectDebugHiddenGov': () => selectDebugHiddenGov(!HemiDev.debug.hiddenGov()),
    }
});
// 키 번역(js/lang.js) — data-i18n이 달린 요소의 글자를 바꿀 때는 키도 함께 바꾼다 (안 그러면 페이지를 다 읽을 때 원래 키 글자로 돌아감)
function setKey(el, key, vars, attr) {
    if (!el) return;
    el.setAttribute(attr ? 'data-i18n-' + attr : 'data-i18n', key);
    if (vars) el.setAttribute('data-i18n-vars', JSON.stringify(vars)); else el.removeAttribute('data-i18n-vars');
    if (attr) el.setAttribute(attr, i18n(key, vars)); else el.textContent = i18n(key, vars);
}
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 저장 불가 환경 */ } }
// 나란한 버튼 가운데 고른 것 · 켜고 끄는 스위치
function pickSeg(states) { Object.entries(states).forEach(([id, on]) => { const b = $id(id); if (!b) return; b.classList.toggle('active', !!on); b.setAttribute('aria-pressed', String(!!on)); }); }
function setSwitch(id, on) { const b = $id(id); if (b) b.setAttribute('aria-checked', String(!!on)); }
function openMods() { if (desktopApi && desktopApi.openModsFolder) desktopApi.openModsFolder(); }
document.querySelectorAll('[data-desktop]').forEach(b => { b.hidden = !(desktopApi && desktopApi.openModsFolder); });
// 스위치 · 보기 묶음에 이름을 붙인다 (화면 낭독기) — 같은 줄의 설정 이름
document.querySelectorAll('.set-row').forEach((row, i) => {
    const name = row.querySelector('.set-name');
    if (!name) return;
    name.id = name.id || 'setName' + i;
    row.querySelectorAll('.set-switch, .set-seg').forEach(c => c.setAttribute('aria-labelledby', name.id));
});

// ===== 분류 전환 — 고른 분류는 주소(#display 등)에 남겨 새로고침해도 그대로 =====
function toneCrumbs() { const g = document.querySelector('.mn-group.active'); if (g) $id('setCrumbs').style.setProperty('--tone', getComputedStyle(g).getPropertyValue('--tone')); }
const SECTION_ALIAS = { etc: 'dev' }; // 예전 주소 (js/devmode.js 등)
const navItems = [...document.querySelectorAll('.mn-item[data-section]')];
function showSettingsSection(key) {
    key = SECTION_ALIAS[key] || key;
    let item = navItems.find(b => b.dataset.section === key && !b.hidden);
    if (!item) { item = navItems[0]; key = item.dataset.section; }
    document.querySelectorAll('.set-section').forEach(sec => sec.classList.toggle('active', sec.dataset.section === key));
    navItems.forEach(b => { b.classList.toggle('active', b === item); if (b === item) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    document.querySelectorAll('.mn-group').forEach(g => g.classList.toggle('active', g.contains(item)));
    const group = item.closest('.mn-group');
    group.classList.remove('closed');
    HemiGameUI.crumbs($id('setCrumbs'), {
        group: i18n(group.querySelector('.mn-label').dataset.i18n), title: i18n(item.querySelector('.mn-text').dataset.i18n)
    });
    toneCrumbs();
    if (location.hash !== '#' + key) history.replaceState(null, '', '#' + key);
    $id('setPanel').scrollTo(0, 0);
    if (key === 'font') renderFonts();
}
navItems.forEach(b => b.addEventListener('click', () => showSettingsSection(b.dataset.section)));
document.querySelectorAll('.mn-group-head').forEach(h => h.addEventListener('click', () => { const g = h.parentElement; g.classList.toggle('closed'); h.setAttribute('aria-expanded', String(!g.classList.contains('closed'))); }));

// ===== 설정 찾기 — 게임 화면 사이드바의 기능 검색과 같은 자리 =====
(function () {
    const input = $id('settingsSearch'), box = $id('settingsSearchResults');
    let found = [], sel = 0;
    const norm = s => String(s).toLowerCase().replace(/\s+/g, '');
    function render() {
        const q = norm(input.value);
        box.hidden = !q;
        if (!q) return;
        found = [];
        document.querySelectorAll('.set-section').forEach(sec => {
            const item = navItems.find(b => b.dataset.section === sec.dataset.section);
            if (!item || item.hidden) return;
            const path = item.textContent.trim();
            if (norm(path).includes(q)) found.push({ key: sec.dataset.section, path, note: '' });
            sec.querySelectorAll('.set-row, .set-card-title').forEach(row => {
                if (row.closest('[hidden]')) return;
                const name = (row.querySelector('.set-name') || row).textContent.trim();
                if (norm(name).includes(q) || (row.matches('.set-row') && norm(row.textContent).includes(q))) found.push({ key: sec.dataset.section, path: name, note: path, el: row });
            });
        });
        found = found.slice(0, 8);
        sel = 0;
        HemiGameUI.searchResults(box, { items: found, selected: 0, empty: i18n('settings.searchEmpty') });
    }
    function go(f) {
        if (!f) return;
        input.value = ''; render();
        showSettingsSection(f.key);
        if (f.el) { f.el.scrollIntoView({ block: 'center' }); f.el.classList.add('mn-search-flash'); setTimeout(() => f.el.classList.remove('mn-search-flash'), 1400); }
    }
    input.addEventListener('input', render);
    input.addEventListener('keydown', e => {
        if (e.key === 'Escape' && input.value) { e.preventDefault(); e.stopPropagation(); input.value = ''; render(); return; }
        if (e.key === 'Enter') { e.preventDefault(); go(found[sel]); return; }
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        sel = Math.max(0, Math.min(found.length - 1, sel + (e.key === 'ArrowDown' ? 1 : -1)));
        box.querySelectorAll('.mn-search-item').forEach((b, i) => b.classList.toggle('sel', i === sel));
    });
    box.addEventListener('click', e => { const b = e.target.closest('.mn-search-item'); if (b) go(found[+b.dataset.i]); });
    document.addEventListener('mousedown', e => { if (!e.target.closest('.mn-search')) box.hidden = true; });
})();

// ===== 테마 =====
const THEME_CARDS = [['light', 'themeModeBtnLight', 'settings.theme.light'], ['dark', 'themeModeBtnDark', 'settings.theme.dark'], ['tno', 'themeModeBtnTno', 'settings.theme.neon']];
// 테마 카드 안의 작은 화면 — 사이드바 · 반원 · 글줄만 그린다 (색은 css/settings.css의 data-look)
function renderThemeModeButtons() {
    const mod = window.getThemeMod ? getThemeMod() : '', cur = mod ? '' : getThemeMode();
    HemiGameUI.themeCards($id('themeCards'), { items: THEME_CARDS.map(([mode, id, key]) =>
        ({ id, mode, look: mode, active: cur === mode, label: i18n(key) })) });
    const mods = window.listModThemes ? listModThemes() : [];
    $id('themeModGroup').hidden = !mods.length;
    HemiGameUI.themeCards($id('themeModList'), { items: mods.map(t => ({
        mod: t.id, look: t.base, active: t.id === mod, label: t.name,
        note: i18n(t.source === 'workshop' ? 'common.source.workshop' : 'common.source.mods') + (t.author ? ' · ' + t.author : '')
    })) });
}
document.addEventListener('click', e => {
    const c = e.target.closest('.theme-card');
    if (!c) return;
    if (c.dataset.mod) selectThemeMod(c.dataset.mod); else selectThemeMode(c.dataset.mode);
});
// 고른 카드 표시만 옮긴다 — 다시 그리면 누른 카드의 초점이 사라진다
function markTheme(mode, mod) {
    document.querySelectorAll('.theme-card').forEach(c => { const on = mod ? c.dataset.mod === mod : c.dataset.mode === mode; c.classList.toggle('active', on); c.setAttribute('aria-checked', String(on)); });
}
// 바꾸는 순서: 카드 표시 → 새 테마의 글꼴 기다리기(이미 읽었으면 바로) → 연출과 함께 이 창과 뒤의 화면을 한꺼번에 (js/theme-show.js)
let themeTurn = 0;
async function switchTheme(mode, mod) {
    const from = document.documentElement.getAttribute('data-theme-family'), to = (mod ? themeModBase(mod) : mode) === 'tno' ? 'tno' : 'modern';
    if (mod ? getThemeMod() === mod : !getThemeMod() && getThemeMode() === mode) { themeTurn++; markTheme(mode, mod); return; }
    markTheme(mode, mod);
    const turn = ++themeTurn;
    const outer = document.documentElement.classList.contains('settings-embed') && window.parent.syncTheme ? window.parent : null;
    const family = to === 'tno' ? 'neon' : 'modern';
    await Promise.race([Promise.all([window, outer].filter(w => w && w.HemiFont).map(w => w.HemiFont.ready(family))), new Promise(r => setTimeout(r, 400))]);
    if (turn !== themeTurn) return; // 기다리는 사이 다른 테마를 골랐다
    const change = () => {
        if (turn !== themeTurn) return; // 늦게 도착한 이전 전환이 마지막 선택을 덮지 않는다.
        if (mod) setThemeMod(mod); else setThemeMode(mode);
        if (outer) outer.syncTheme();
        renderThemeColorInputs();
        toneCrumbs();
    };
    const show = (outer || window).HemiThemeShow;
    if (show) await show.run(change, { from, to, docs: outer ? [document, outer.document] : [document] }); else change();
}
function selectThemeMode(mode) { return switchTheme(mode, ''); }
function selectThemeMod(id) { return switchTheme('', id); }
// 테마 템플릿(hemicycle-theme@1) — 지금 보이는 테마의 색 변수를 그대로 채워 둔다
function downloadThemeTemplate() {
    const mode = getThemeMode(), cs = getComputedStyle(document.documentElement);
    const names = mode === 'tno'
        ? ['--tno-bg', '--tno-panel', '--tno-neon', '--tno-text', '--tno-border', '--tno-alert', '--tno-gold']
        : ['--m-bg', '--m-surface', '--m-surface-2', '--m-surface-3', '--m-border', '--m-border-strong', '--m-text', '--m-text-2', '--m-text-3', '--m-text-4',
           '--m-accent', '--m-on-accent', '--m-danger', '--m-success', '--m-info', '--m-gold', '--m-purple'];
    const colors = {};
    names.forEach(n => { const v = cs.getPropertyValue(n).trim(); if (v) colors[n] = v; });
    const tpl = { format: 'hemicycle-theme@1', id: 'my-theme', name: i18n('settings.theme.templateName'), author: '', base: mode === 'tno' ? 'neon' : mode, colors, css: '', _help: i18n('settings.theme.templateHelp') };
    const url = URL.createObjectURL(new Blob([JSON.stringify(tpl, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'hemicycle-theme-template.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function renderThemeColorInputs() {
    const cur = getThemeColor();
    $id('themeNeonGroup').hidden = getThemeMode() !== 'tno'; // 네온에만 있는 설정
    $id('themeColorInput').value = cur;
    $id('themeColorHexInput').value = cur.toUpperCase();
}
function onThemeColorChange(hex) { setThemeColor(hex); renderThemeColorInputs(); }
function onThemeColorHexChange(hex) {
    const v = hex.trim().startsWith('#') ? hex.trim() : '#' + hex.trim();
    if (isValidHexColor(v)) setThemeColor(v); // 잘못된 값이면 원래 값으로 되돌림
    renderThemeColorInputs();
}
function onThemeColorReset() { resetThemeColor(); renderThemeColorInputs(); }
renderThemeModeButtons();
renderThemeColorInputs();

// ===== 폰트 (js/fonts.js · electron/fonts.js) =====
let fontFamily = getThemeMode() === 'tno' ? 'neon' : 'modern';
let systemFonts = null; // [{ family, faces }]
const fontPreviewStyle = document.head.appendChild(document.createElement('style'));
const fontTitle = f => (f.source === 'builtin' ? i18n(f.id.replace('builtin:', 'settings.font.name.')) : f.title);
const fontSource = f => (f.source === 'builtin' ? i18n('settings.font.builtin') : f.source === 'system' ? i18n('settings.font.fromSystem') : i18n(f.source === 'workshop' ? 'common.source.workshop' : 'common.source.mods'));
function pickFontFamily(k) { fontFamily = k; renderFonts(); }
function renderFonts() {
    pickSeg({ fontForModern: fontFamily === 'modern', fontForNeon: fontFamily === 'neon' });
    const baseId = HemiFont.defaultId(fontFamily), builtins = HemiFont.builtins(), base = builtins.find(f => f.id === baseId);
    const cur = HemiFont.get(fontFamily), now = cur || base;
    const list = [base, ...builtins.filter(f => f !== base), ...HemiFont.list()]; // 기본 폰트가 맨 앞
    if (!list.some(f => f.id === now.id)) list.push(now); // PC 폰트는 고른 것만 목록에
    fontPreviewStyle.textContent = list.map(f => HemiFont.css(f)).join('\n');
    HemiGameUI.fontList($id('fontList'), { t: i18n, selected: now.id, items: list.map(f => ({
        id: f.id, title: fontTitle(f), css: HemiFont.previewFamily(f), del: f.source === 'local',
        note: f === base ? i18n('settings.font.default') : fontSource(f) + (f.author ? ' · ' + f.author : '')
    })) });
    $id('fontPreview').style.setProperty('--fp', HemiFont.previewFamily(now) + ', ' + HemiFont.previewFamily(base));
    $id('fontPreview').style.setProperty('--fs', (cur ? cur.adjust : 100) / 100);
    $id('fontPreview').dataset.look = fontFamily === 'neon' ? 'tno' : (getThemeMode() === 'light' ? 'light' : 'dark');
    $id('fontPreviewName').textContent = fontTitle(now);
    const size = cur ? cur.adjust : 100;
    $id('fontAdjust').value = size; $id('fontAdjustNum').textContent = size + '%';
    $id('fontAdjustReset').disabled = size === ownSize(now);
}
const ownSize = f => (HemiFont.builtins().find(x => x.id === f.id) || { adjust: 100 }).adjust; // 손대지 않았을 때의 크기
function chooseFont(font) { HemiFont.set(fontFamily, font); renderFonts(); }
$id('fontList').addEventListener('click', async e => {
    const del = e.target.closest('[data-del]'), pick = e.target.closest('[data-font]');
    if (del) {
        const f = HemiFont.list().find(x => x.id === del.dataset.del);
        if (!f || !(await HemiUI.confirm(i18n('settings.font.removeConfirm', { name: f.title }), { tone: 'danger', okText: i18n('common.delete') }))) return;
        const r = await desktopApi.removeFont(f.id);
        HemiFont.setList(r.fonts);
        ['modern', 'neon'].forEach(k => { if (!HemiFont.get(k)) HemiFont.set(k, null); });
        renderFonts();
        fontMessage(r.failed ? 'settings.font.removeFailed' : 'settings.font.removed', { name: f.title }, r.failed);
    } else if (pick) {
        const id = pick.dataset.font, cur = HemiFont.get(fontFamily);
        if (cur ? cur.id === id : id === HemiFont.defaultId(fontFamily)) return; // 이미 쓰는 폰트 — 맞춰 둔 글자 크기를 지우지 않는다
        if (id === HemiFont.defaultId(fontFamily)) chooseFont(null); // 기본 폰트 — 언어를 바꾸면 그 언어의 기본으로 따라간다
        else chooseFont([...HemiFont.builtins(), ...HemiFont.list()].find(f => f.id === id));
    }
});
function fontMessage(key, vars, bad) { const m = $id('fontFileMsg'); setKey(m, key, vars); m.classList.toggle('is-error', !!bad); }
async function importFont() {
    if (!desktopApi || !desktopApi.importFonts) return;
    const r = await desktopApi.importFonts(i18n('settings.font.fileTitle'));
    if (!r || r.canceled) return;
    HemiFont.setList(r.fonts);
    const added = HemiFont.list().find(f => r.ids.includes(f.id));
    if (added) chooseFont(added); else renderFonts();
    fontMessage(added ? (r.skipped ? 'settings.font.addedSome' : 'settings.font.added') : 'settings.font.addFailed', { name: added ? added.title : '', n: r.skipped }, !added);
}
function previewFontAdjust(v) { $id('fontAdjustNum').textContent = v + '%'; $id('fontPreview').style.setProperty('--fs', v / 100); }
function commitFontAdjust(v) {
    const cur = HemiFont.get(fontFamily), base = !cur || cur.id === HemiFont.defaultId(fontFamily);
    chooseFont(base ? { id: 'default', adjust: Number(v) } : { ...cur, adjust: Number(v) });
}
function resetFontAdjust() { const cur = HemiFont.get(fontFamily); commitFontAdjust(cur ? ownSize(cur) : 100); }
// PC에 깔린 폰트 — 브라우저 엔진의 목록 (queryLocalFonts). 굵기는 스타일 이름으로 정한다
const STYLE_WEIGHT = [[/thin|hairline/i, 100], [/(extra|ultra) ?light/i, 200], [/(demi|semi) ?light/i, 350], [/light/i, 300], [/(semi|demi) ?bold/i, 600], [/(extra|ultra) ?bold/i, 800], [/black|heavy/i, 900], [/bold/i, 700], [/medium/i, 500]];
async function showSystemFonts() {
    const box = $id('fontSystemBox');
    if (!box.hidden) { box.hidden = true; return; }
    if (!systemFonts) {
        try {
            const map = new Map();
            // 창(iframe) 안에서는 막혀 있어 뒤의 화면에게 물어본다 (file:// 화면은 허용을 물려주지 않는다)
            const asker = document.documentElement.classList.contains('settings-embed') ? window.parent : window;
            (await asker.queryLocalFonts()).forEach(f => {
                if (!map.has(f.family)) map.set(f.family, []);
                const w = STYLE_WEIGHT.find(([re]) => re.test(f.style));
                map.get(f.family).push({ local: f.postscriptName || f.fullName, weight: String(w ? w[1] : 400), style: /italic|oblique/i.test(f.style) ? 'italic' : 'normal' });
            });
            systemFonts = [...map].map(([family, faces]) => ({ id: 'system:' + family, source: 'system', title: family, faces: faces.slice(0, 24) })).sort((a, b) => a.title.localeCompare(b.title));
        } catch (e) { systemFonts = null; }
        if (!systemFonts || !systemFonts.length) { systemFonts = null; setKey($id('fontSystemMsg'), 'settings.font.systemFailed'); return; }
    }
    box.hidden = false;
    renderSystemFonts();
    $id('fontSystemSearch').focus();
}
function renderSystemFonts() {
    const q = $id('fontSystemSearch').value.trim().toLowerCase();
    const hit = systemFonts.filter(f => f.title.toLowerCase().includes(q)), cur = HemiFont.get(fontFamily);
    HemiGameUI.fontList($id('fontSystemList'), { t: i18n, selected: cur?.id, system: true,
        items: hit.map(f => ({ id: f.id, title: f.title, css: "'" + f.title.replace(/['\\]/g, '') + "'", note: '가나다 ABC 123' })) });
}
$id('fontSystemList').addEventListener('click', e => { const b = e.target.closest('[data-sys]'); if (b) { chooseFont(systemFonts.find(f => f.id === b.dataset.sys)); renderSystemFonts(); } });
if (!desktopApi || !desktopApi.importFonts) { $id('fontImportBtn').disabled = true; setKey($id('fontFileMsg'), 'settings.display.desktopOnly'); }

// ===== 표결 연출 · 개표 연출 · 실행 버튼 — main.html이 같은 localStorage 키를 읽는다 =====
function selectTipGray(v) { lsSet('hemiTipNeonGray', v === 'gray' ? 'gray' : 'neon'); renderPlayStyleButtons(); }
function selectExecButton(on) { setExecButton(on); renderPlayStyleButtons(); }
function selectSnow(on) { setSnow(on); renderPlayStyleButtons(); }
function renderPlayStyleButtons() {
    const gray = lsGet('hemiTipNeonGray') === 'gray';
    pickSeg({ tipGrayGray: gray, tipGrayNeon: !gray });
    setSwitch('execSwitch', getExecButton());
    setSwitch('snowSwitch', getSnow());
}
renderPlayStyleButtons();

// ===== 진행 방식 · 표결과 개표 연출 · 연동 (js/play-prefs.js) =====
// 무엇을 고치는 중인지 — 'base' 모든 게임의 기본값 · 'game' 열려 있는 게임만 (settings.html?for=game) · 'new' 새로 시작할 게임만 (?for=new, 이 분류만 보인다)
const playFor = new URLSearchParams(location.search).get('for'), playOuter = (() => { try { return window.parent !== window ? window.parent : null; } catch (e) { return null; } })();
const fromOuter = name => { try { return playOuter && playOuter[name] || null; } catch (e) { return null; } }, gamePlay = playFor === 'game' ? fromOuter('HemiPlay') : null, newSave = playFor === 'new' ? fromOuter('HemiNewSave') : null;
let playScope = newSave ? 'new' : gamePlay ? 'game' : 'base';
const PLAY = {
    base: { get: id => HemiPlay.base(id), set: (id, v) => HemiPlay.setBase(id, v), own: () => false },
    game: { get: id => gamePlay.get(id), set: (id, v) => gamePlay.setOwn(id, v), own: id => gamePlay.isOwn(id) },
    new: { get: id => { const p = newSave.play; return id in p ? p[id] : HemiPlay.base(id); }, set(id, v) { const p = { ...newSave.play }; if (v == null || v === HemiPlay.base(id)) delete p[id]; else p[id] = v; newSave.play = p; }, own: id => id in newSave.play },
};
function pickPlay(id, v) { PLAY[playScope].set(id, v); renderPlayPrefs(); }
// 메뉴 간단 / 전체 — 이 게임의 세이브에 (js/main.js menuMode)
const sideNav = gamePlay && fromOuter('HemiSideNav');
function pickMenuMode(m) { playOuter.changeSaveView({ menuMode: m }); renderPlayPrefs(); }
function setPlayScope(s) { playScope = s; renderPlayPrefs(); }
function renderPlayPrefs() {
    const now = PLAY[playScope], get = now.get;
    const badge = id => ({ own: now.own(id), reset: () => pickPlay(id, null),
        badge: i18n(playScope === 'new' ? 'settings.scope.ownNew' : 'settings.scope.own'),
        resetLabel: i18n('settings.scope.reset') });
    pickSeg({ timeModeTurnBtn: get('time') !== 'realtime', timeModeRealtimeBtn: get('time') === 'realtime', voteStyleNew: get('vote') !== 'classic', voteStyleClassic: get('vote') === 'classic', seatFillSeq: get('count') !== 'random', seatFillRandom: get('count') === 'random', playScopeGame: playScope === 'game', playScopeBase: playScope === 'base' });
    $id('playScopeBlock').hidden = !gamePlay && !newSave; $id('playScope').hidden = !gamePlay; $id('playScopeHint').textContent = i18n('settings.scope.hint.' + playScope);
    $id('menuModeBlock').hidden = !sideNav || playScope !== 'game'; if (sideNav) pickSeg({ menuModeSimple: sideNav.mode() === 'simple', menuModeFull: sideNav.mode() !== 'simple' });
    document.querySelectorAll('[data-base-only]').forEach(r => { r.hidden = playScope !== 'base'; });
    document.querySelectorAll('[data-own]').forEach(e => HemiGameUI.overrideBadge(e, badge(e.dataset.own)));
    HemiGameUI.playLinks($id('linkPrefList'), {
        note:i18n('depth.note'),
        heading:i18n('settings.link'),
        depths:HemiPlay.fields.map(field=>{
            const id='depth_'+field, value=get(id);
            return {...badge(id),field,value,name:i18n('depth.'+field),hint:i18n('depth.'+field+'.'+value),
                choices:HemiPlay.levels.map(k=>({id:k,label:i18n('depth.'+k)})), select:v=>pickPlay(id,v)};
        }),
        items: HemiPlay.LINKS.map(({id}) => ({
        ...badge(id), id, name: i18n('settings.link.' + id), hint: i18n('settings.link.' + id + 'Hint'),
        enabled: get(id), toggle: () => pickPlay(id, !get(id))
    })) });
}
HemiPlay.listen(renderPlayPrefs);
if (newSave) document.documentElement.classList.add('settings-new-game');

// ===== 자동 저장 — 게임 화면(js/main.js)이 storage 이벤트로 바로 따라온다 =====
const AUTOSAVE_KEY = 'hemiParliamentAutosaveEnabled', AUTOSAVE_EVERY = 'hemiParliamentAutosaveIntervalSec';
function renderAutosave() {
    const on = lsGet(AUTOSAVE_KEY) !== 'false', sec = [15, 30, 60, 180, 300, 600].includes(Number(lsGet(AUTOSAVE_EVERY))) ? Number(lsGet(AUTOSAVE_EVERY)) : 15;
    setSwitch('autosaveSwitch', on);
    $id('autosaveIntervalRow').classList.toggle('is-off', !on);
    $id('autosaveInterval').disabled = !on;
    const interval = $id('autosaveInterval');
    HemiGameUI.choices(interval, { items: [15, 30, 60, 180, 300, 600].map(n => ({
        value: n, label: i18n(n >= 60 ? 'sim.tabs.2' : 'sim.tabs.3', { autosaveIntervalSec: n >= 60 ? n / 60 : n })
    })) });
    interval.value = String(sec);
}
function toggleAutosaveSetting() { lsSet(AUTOSAVE_KEY, String(lsGet(AUTOSAVE_KEY) === 'false')); renderAutosave(); }
function selectAutosaveInterval(v) { lsSet(AUTOSAVE_EVERY, String(Number(v) || 15)); renderAutosave(); }
renderAutosave();

// ===== 저장 위치 (데스크톱 앱만 — electron/saves.js) =====
const saveApi = desktopApi && desktopApi.saves ? desktopApi.saves : null;
function renderSaveDir(info, msg) {
    if (!info) return;
    $id('saveDirGroup').hidden = false;
    $id('saveDirPath').textContent = info.dir + (info.isDefault ? '  ' + i18n('settings.etc.defaultDir') : '');
    $id('saveDirResetBtn').hidden = !!info.isDefault;
    const box = $id('saveDirMsg');
    box.textContent = msg || '';
    box.classList.toggle('is-error', !!(info.ok === false && msg));
}
// 앱이 넘긴 오류 code → 고른 언어의 글자 (common.saveFolder.<code>)
function saveDirError(r) {
    const key = c => 'common.saveFolder.' + c;
    const text = c => i18n(window.HemiLang && HemiLang.has(key(c)) ? key(c) : key('failed'));
    if (r && r.code === 'moveFailed') return i18n('common.saveFolder.moveFailed', { reason: text(r.cause || 'failed') });
    return text((r && r.code) || 'failed');
}
async function openSaveDir() { if (saveApi) await saveApi.openDir(); }
async function chooseSaveDir() {
    if (!saveApi) return;
    const r = await saveApi.chooseDir(i18n('common.saveFolder.chooseTitle'));
    if (r && !r.canceled) renderSaveDir(r, r.ok ? i18n('settings.etc.movedNew') : saveDirError(r));
}
async function resetSaveDir() {
    if (!saveApi) return;
    const r = await saveApi.resetDir();
    renderSaveDir(r, r.ok ? i18n('settings.etc.movedDefault') : saveDirError(r));
}
if (saveApi) saveApi.info().then(info => renderSaveDir(info));

// ===== 언어 — 고르면 뒤의 화면을 다시 불러와 적용한다 (게임 화면은 저장한 뒤 — js/main.js HemiSettingsHooks) =====
function renderLanguages() {
    const cur = getLang();
    HemiGameUI.languages($id('langList'), { cur, items: HemiLang.list().map(l => ({
        ...l, note: l.external ? i18n(l.external === 'workshop' ? 'common.source.workshop' : 'common.source.mods') : ''
    })) });
}
function changeLanguage(code) {
    const outer = document.documentElement.classList.contains('settings-embed') ? window.parent : null;
    if (outer && outer.HemiSettingsHooks && outer.HemiSettingsHooks.language) { outer.HemiSettingsHooks.language(code); return; }
    setLang(code);
    const w = outer || window;
    if (w.HemiLoad) w.HemiLoad.reload((HemiLang.list().find(l => l.code === code) || {}).name); else w.location.reload(); // 로딩 막대 (js/loadbar.js)
}
$id('langList').addEventListener('click', e => { const b = e.target.closest('[data-lang]'); if (b && b.dataset.lang !== getLang()) changeLanguage(b.dataset.lang); });
// ===== 모드 — 언어 팩 · 테마 · 폰트 · 프리셋 모드 켜고 끄기 (데스크톱 앱만, electron/mod-items.js) =====
const modApi = desktopApi && desktopApi.setModOn ? desktopApi : null;
function renderMods(list, changed) {
    HemiGameUI.switchList($id('modItems'), {
        empty: i18n('settings.mods.empty'),
        items: list.map((m, i) => ({
            id: m.duplicate ? m.meta.id + ':' + i : m.meta.id, name: m.meta.name, desc: m.meta.description, on: m.status !== 'off', locked: m.duplicate,
            note: [m.kinds.map(k => i18n('settings.mods.kind.' + k)).join(' · '), m.meta.version, m.meta.author, i18n(m.source === 'workshop' ? 'common.source.workshop' : 'common.source.mods')].filter(Boolean).join(' · '),
            problems: m.issues.map(x => i18n(x.code === 'conflict' ? 'settings.mods.conflict' : 'mods.issue.' + x.code, x.code === 'content' && !HemiDlc.available(x.vars.id) ? { id: HemiDlc.explain(x.vars.id) } : x.vars))
        })),
        change: async (id, on) => {
            try { renderMods(await modApi.setModOn(id, on), true); }
            catch (e) { console.warn('mod switch failed:', e); alert(i18n('settings.mods.failed')); }
        },
        apply: changed ? { note: i18n('settings.mods.reload'), label: i18n('settings.mods.apply'), run: () => changeLanguage(getLang()) } : undefined
    });
}
// 읽지 못한 모드 파일 — 앱이 폴더를 읽을 때, 화면이 언어 팩과 테마를 검사할 때 생긴 것을 함께 보여 준다
function renderModProblems(found) {
    const items = [...(found || []), ...HemiLang.problems(), ...window.themeModProblems()];
    HemiGameUI.problemList($id('modProblems'), {
        title: i18n('compat.list.title'), hint: i18n('compat.list.hint'),
        items: items.map(p => ({ text: HemiFile.problemText(p), error: p.level !== 'warning' }))
    });
}
if (modApi) {
    $id('navMods').hidden = false;
    modApi.listModItems().then(list => renderMods(list));
    renderModProblems(desktopApi.modProblems);
    if (modApi.listModProblems) modApi.listModProblems().then(renderModProblems);
}
// ===== DLC — 등록된 DLC가 있을 때만 보인다 (frontend/src/content/dlc/current.ts) =====
function renderDlc() {
    const list = HemiDlc.list(), name = d => HemiContent.dlc.localName(d.name, getLang(), d.id);
    $id('navDlc').hidden = !list.length;
    if (!list.length) return;
    HemiGameUI.switchList($id('dlcItems'), {
        empty: '',
        items: list.map(d => ({
            id: d.id, name: name(d), on: d.owned && !d.off, locked: !d.owned,
            note: [i18n('settings.dlc.kind.' + d.kind), i18n('settings.dlc.' + (d.owned ? 'owned' : !d.known ? 'unverified' : d.free ? 'notClaimed' : 'notOwned'))].join(' · '),
            desc: d.content.length ? i18n('settings.dlc.contains', { names: d.content.map(name).join(', ') }) : '',
            problems: d.owned && !d.off && d.missing.length ? [i18n('settings.dlc.needs', { names: d.missing.map(id => name(HemiDlc.catalog.dlcs.get(id))).join(', ') })] : []
        })),
        change: (id, on) => HemiDlc.setEnabled(id, on)
    });
}
renderDlc();
disposeWithSettings(HemiDlc.onChange(renderDlc));
async function importSettingsLangPack(input) {
    const file = input.files && input.files[0];
    input.value = '';
    if (!file) return;
    let raw;
    try { raw = await HemiFile.readContent(file, 'language'); }
    catch (e) { alert(i18n('home.lang.importFailed', { error: file.name + ': ' + e.message })); return; }
    const notes = HemiLang.review(raw).map(x => i18n(HemiContent.files.messageKey(x.code), x.values));
    const r = HemiLang.install(raw);
    if (!r.ok) { alert(i18n('home.lang.importFailed', { error: r.error })); return; }
    renderLanguages();
    if (await HemiUI.confirm([i18n('home.lang.imported', { name: r.name }), ...notes].join('\n\n'))) changeLanguage(r.code);
}
renderLanguages();

// ===== 자동 업데이트 (데스크톱 앱만 — electron/updater.js) =====
// 설치 프로그램으로 깐 앱은 GitHub Release의 새 버전을 뒤에서 받아 두었다가 다시 시작할 때 설치, 압축판은 알려 주고 릴리스 페이지를 연다
const updApi = desktopApi && desktopApi.getUpdateState ? desktopApi : null;
$id('navUpdate').hidden = !updApi;
function renderUpdate(st) {
    if (!st) return;
    const noteKey = { notify: 'settings.etc.modeNotify', steam: 'settings.etc.modeSteam', off: 'settings.etc.modeOff' }[st.mode];
    $id('updateVersion').textContent = i18n('settings.etc.version', { version: st.version });
    const latest = st.latest || '';
    const msg = {
        idle: '', off: '', checking: i18n('settings.etc.checking'), none: st.latest ? i18n('settings.etc.upToDateV', { latest }) : i18n('settings.etc.upToDate'),
        downloading: i18n('settings.etc.downloading', { latest, percent: st.percent || 0 }),
        downloaded: i18n('settings.etc.downloaded', { latest }),
        installing: i18n('settings.etc.installing', { latest }),
        available: i18n('settings.etc.available', { latest }),
        error: i18n('settings.etc.updateError', { error: st.error || i18n('settings.etc.unknownError') }),
    }[st.status] || '';
    $id('updateStatus').textContent = [msg, noteKey ? i18n(noteKey) : ''].filter(Boolean).join(' · ');
    $id('updateBarWrap').hidden = st.status !== 'downloading';
    $id('updateBar').style.width = (st.percent || 0) + '%';
    $id('updateInstallBtn').hidden = st.status !== 'downloaded';
    $id('updateCheckBtn').disabled = st.mode === 'off' || st.status === 'checking' || st.status === 'downloading';
}
async function checkUpdateNow() { if (updApi) { await updApi.checkForUpdates(); renderUpdate(await updApi.getUpdateState()); } }
async function installUpdateNow() { if (updApi) await updApi.installUpdate(); }
if (updApi) { disposeWithSettings(updApi.onUpdateStatus(renderUpdate)); updApi.getUpdateState().then(renderUpdate); }

// ===== 개발자 모드 — 코드를 넣으면 티저(미리보기) 화면을 열 수 있다 (js/devmode.js) =====
function renderDevMode(msgKey) {
    renderPlayPrefs(); // 초기화 및 개발자 모드 변경 시 한 번 갱신
    const on = HemiDev.anyOn(), full = HemiDev.isOn();
    $id('devCodeForm').hidden = full;
    $id('devOnBox').hidden = !on;
    $id('devCodeMsg').textContent = i18n(msgKey || (full ? 'settings.etc.devIsOn' : 'settings.etc.devHint'));
    $id('devCodeMsg').classList.toggle('is-error', msgKey === 'settings.etc.devWrong');
    const note = $id('devLockedNote'), locked = new URLSearchParams(location.search).get('locked');
    note.hidden = !locked || HemiDev.canOpen(locked);
    if (locked) note.textContent = i18n('settings.etc.devLocked', { id: String(locked).replace(/[^\w]/g, '') });
}
function submitDevCode(e) {
    e.preventDefault();
    const ok = HemiDev.unlock($id('devCodeInput').value);
    $id('devCodeInput').value = '';
    renderDevMode(ok ? 'settings.etc.devTurnedOn' : 'settings.etc.devWrong');
}
function turnOffDevMode() { HemiDev.lock(); renderDevMode('settings.etc.devTurnedOff'); }
renderDevMode();
function selectDebugHiddenGov(on) { HemiDev.debug.setHiddenGov(on); setSwitch('debugHiddenGovSwitch', HemiDev.debug.hiddenGov()); }
setSwitch('debugHiddenGovSwitch', HemiDev.debug.hiddenGov());

// ===== 창 표시 방식 — 앱에서는 창 모드 · 전체 화면 · 테두리 없는 전체 화면, 앱이 아닌 화면(개발용)에서는 앞의 둘만 =====
let displayMode = 'windowed';
const renderDisplayModeButtons = () => pickSeg({ displayModeBtnWindowed: displayMode === 'windowed', displayModeBtnFullscreen: displayMode === 'fullscreen', displayModeBtnBorderless: displayMode === 'borderless' });
// 창(iframe)으로 열렸으면 창 안이 아니라 뒤의 화면 전체를 전체 화면으로
const fsDoc = (() => { try { if (window.parent !== window && window.parent.document) return window.parent.document; } catch (e) { /* 다른 출처 */ } return document; })();
async function selectDisplayMode(mode) {
    if (desktopApi) displayMode = await desktopApi.setDisplayMode(mode);
    else {
        if (mode === 'borderless') return;
        try {
            if (mode === 'fullscreen' && !fsDoc.fullscreenElement) await fsDoc.documentElement.requestFullscreen();
            else if (mode === 'windowed' && fsDoc.fullscreenElement) await fsDoc.exitFullscreen();
        } catch (e) { /* 전체 화면을 허용하지 않는 환경 */ }
        displayMode = fsDoc.fullscreenElement ? 'fullscreen' : 'windowed';
    }
    renderDisplayModeButtons();
    renderResolution();
}
// 해상도 (데스크톱 앱만 — electron/main.js) — 창 모드의 화면 크기를 실제 픽셀로 고른다
async function renderResolution(info) {
    const sel = $id('resolutionSelect'), hint = $id('resolutionHint');
    if (!desktopApi || !desktopApi.getResolution) {
        HemiGameUI.choices(sel, { items: [{ value: '', label: i18n('settings.display.resDesktopOnly') }] });
        sel.disabled = true;
        hint.textContent = i18n('settings.display.resBrowser');
        return;
    }
    info = info || await desktopApi.getResolution();
    if (!info) return;
    const cur = info.current, ch = info.chosen, isCur = o => cur && o.width === cur.width && o.height === cur.height;
    const picked = info.mode === 'windowed' ? (info.options.find(isCur) || null) : (ch ? info.options.find(o => o.width === ch.width && o.height === ch.height) : null);
    sel.disabled = false;
    const dimensions = o => o.width + 'x' + o.height;
    const items = info.options.map(o => ({
        value: dimensions(o), disabled: !o.fits,
        label: o.width + ' × ' + o.height
            + (dimensions(o) === dimensions(info.monitor) ? ' (' + i18n('settings.display.resMonitor') + ')' : '')
            + (o.fits ? '' : ' — ' + i18n('settings.display.resTooBig'))
    }));
    if (!picked) items.unshift({ value: '', label: info.mode === 'windowed'
        ? i18n(info.maximized ? 'settings.display.resCurrentMax' : 'settings.display.resCurrent', { w: cur.width, h: cur.height })
        : i18n('settings.display.resPick') });
    HemiGameUI.choices(sel, { items });
    sel.value = picked ? dimensions(picked) : '';
    hint.textContent = info.mode === 'windowed'
        ? i18n('settings.display.resWindowedHint', { w: info.monitor.width, h: info.monitor.height, scale: info.scale !== 1 ? ' · ' + i18n('settings.display.resScale', { pct: Math.round(info.scale * 100) }) : '' })
        : i18n('settings.display.resFullHint', { w: info.monitor.width, h: info.monitor.height });
}
async function selectResolution(v) {
    const m = /^(\d+)x(\d+)$/.exec(v || '');
    if (m && desktopApi && desktopApi.setResolution) renderResolution(await desktopApi.setResolution(Number(m[1]), Number(m[2])));
}
// 화면 배율 (데스크톱 앱만) — Ctrl + · Ctrl − 와 같은 값
let zoomLevel = 0;
function renderZoom(z) { zoomLevel = Number(z) || 0; $id('zoomValue').textContent = Math.round(Math.pow(1.2, zoomLevel) * 100) + '%'; }
async function stepZoom(dir) { if (desktopApi && desktopApi.setZoom) renderZoom(await desktopApi.setZoom(zoomLevel + dir * 0.5)); }
if (desktopApi && desktopApi.getZoom) {
    $id('zoomRow').hidden = false;
    const readZoom = () => desktopApi.getZoom().then(renderZoom);
    readZoom(); window.addEventListener('resize', readZoom); // 단축키로 바꿔도 숫자가 따라온다
}
if (desktopApi) {
    disposeWithSettings(desktopApi.onDisplayModeChange(mode => { displayMode = mode; renderDisplayModeButtons(); setTimeout(() => renderResolution(), 300); }));
    desktopApi.getDisplayMode().then(mode => { displayMode = mode; renderDisplayModeButtons(); });
} else {
    const bl = $id('displayModeBtnBorderless');
    bl.disabled = true;
    setKey(bl, 'settings.display.desktopOnly', null, 'title');
    if (!fsDoc.fullscreenEnabled) { $id('displayModeBtnFullscreen').disabled = true; setKey($id('displayModeHint'), 'settings.display.noFullscreen'); }
    fsDoc.addEventListener('fullscreenchange', () => { displayMode = fsDoc.fullscreenElement ? 'fullscreen' : 'windowed'; renderDisplayModeButtons(); }, {signal:lifetime.signal});
    displayMode = fsDoc.fullscreenElement ? 'fullscreen' : 'windowed';
}
renderDisplayModeButtons();
renderResolution();

showSettingsSection((location.hash || '').slice(1));
window.addEventListener('hashchange', () => showSettingsSection((location.hash || '').slice(1)));
