// ===== 모드(창작마당) 불러오기 — 언어 팩 · 테마 · 폰트 · 프리셋 · 스크립트 모드 =====
// 모드 하나 = 폴더 하나 (Steam 창작마당 아이템 하나와 같은 구조):
//   <폴더>/
//     hemicycle-item.json   (선택) { "type": "language" | "theme" | "font" | "preset" | "preset-language" | "script", "file": "...", "title", "description", "tags", ... }
//     <내용 파일>            언어 팩(.json) · 테마(.json) · 프리셋(세이브 파일 .hemi 또는 .json)
//     preview.png           (선택) 창작마당 미리보기 그림 — 올릴 때만 쓰임
// hemicycle-item.json이 없으면 폴더 안 파일을 보고 알아서 판단한다:
//   - "format": "hemicycle-lang@2"      → 언어 팩 (예전 @1도 읽음)
//   - "format": "hemicycle-theme@1"    → 테마
//   - "format": "hemicycle-script@1"   → 스크립트 모드 (이벤트 · 결정 · 변수 — js/scriptmods.js, docs/MODDING.md)
//   - .hemi 파일, 또는 세이브 형식(.json) → 프리셋 (제목은 폴더 이름)
//   - 그런 파일은 없고 폰트 파일(.ttf · .otf · .woff · .woff2)만 있으면 → 폰트 (electron/fonts.js)
//
// 언어별 프리셋 파일 (1.6.0) — 프리셋은 언어마다 따로 만든 파일을 쓴다 (그 언어 파일이 없으면 기본 파일 그대로)
//   - 프리셋 폴더에 usa.hemi(기본)와 usa.en.hemi(영어)처럼 "이름.언어코드.hemi"를 함께 두거나,
//     hemicycle-item.json에 "langs": { "en": { "file": "usa.en.hemi", "title": "...", "description": "..." } }
//   - 언어 팩 폴더의 hemicycle-item.json에 "presets": { "builtin:tutorial": "tutorial.fr.hemi" } — 그 언어로 내장 프리셋을 열 때 쓰임
//   - "type": "preset-language", "preset": "builtin:tutorial", "lang": "fr", "file": "tutorial.fr.hemi" — 다른 프리셋에 언어 파일만 더함
//
// 모드끼리의 관계(의존성 · 충돌 · 지원 버전)와 켜고 끄기는 electron/mod-items.js — 켜지지 않은 모드의 내용은 화면에 넘기지 않는다
//
// 읽어 오는 곳
//   1) 모드 폴더: <사용자 데이터>/mods/<폴더>  — 직접 넣은 모드, 창작마당에 올리기 전 시험용
//   2) Steam 창작마당: 구독한 아이템의 설치 폴더 — electron/steam.json에 appId가 있고 steamworks.js가 설치돼 있을 때만
//      (Steam에 출시되기 전에는 appId가 비어 있어 이 부분은 조용히 건너뛴다)
const { app, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const { files: content } = require('../js/content-core.js');
const { readJson, reason, inside, locate, fail } = require('./read-file');
const fonts = require('./fonts');
const items = require('./mod-items');
const { createOwnership } = require('./ownership');
const ownership = createOwnership({
    file: () => path.join(app.getPath('userData'), 'dlc-owned.bin'),
    crypt: { available: () => safeStorage.isEncryptionAvailable(), encrypt: text => safeStorage.encryptString(text), decrypt: buf => safeStorage.decryptString(buf) },
});

const ITEM_MANIFEST = 'hemicycle-item.json';
const LANG_FORMAT = 'hemicycle-lang@2';
const LANG_FORMATS = ['dno-lang-pack@1', LANG_FORMAT]; // @1: 사전만 · @2: 키도 (js/lang.js)
const THEME_FORMAT = 'hemicycle-theme@1';
const SCRIPT_FORMAT = 'hemicycle-script@1';
const MAX_JSON_BYTES = 3000000;      // 언어 팩 · 테마
const MAX_PRESET_BYTES = 30000000;   // 프리셋(세이브) — 사진이 들어가면 커질 수 있음
const MAX_FILES = 200;               // 폴더 하나에서 읽어 볼 파일 수
const TYPES = ['language', 'theme', 'font', 'preset', 'preset-language', 'script'];
// 폴더에 그냥 놓인 것 가운데 모드 파일로 보이는 것. 그 밖의 파일(메모 · 그림)은 말하지 않는다
const LOOSE_RE = /\.(json|hemi|zip|7z|rar|ttf|otf|woff2?)$/i;
const ignored = name => name.startsWith('.') || name === '__MACOSX';
// 읽는 순서가 컴퓨터마다 달라지지 않게 (윈도우 탐색기처럼 대소문자를 가리지 않고)
const byName = (a, b) => { const x = a.toUpperCase(), y = b.toUpperCase(); return x < y ? -1 : x > y ? 1 : a < b ? -1 : a > b ? 1 : 0; };
const LANG_FILE_RE = /^(.+)\.([a-z]{2,3}(?:-[a-z0-9]+)?)\.(hemi|json)$/i; // 이름.언어코드.hemi

function modsDir() {
    const dir = path.join(app.getPath('userData'), 'mods');
    try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { /* 못 만들어도 계속 */ }
    return dir;
}

// ---- Steam (선택) ----
let steamClient = null;
let steamTried = false;
function steamConfig() {
    try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'steam.json'), 'utf8')) || {}; }
    catch (e) { return {}; }
}
function steam() {
    if (steamTried) return steamClient;
    steamTried = true;
    const appId = Number(process.env.HEMICYCLE_STEAM_APP_ID || steamConfig().appId) || 0;
    if (!appId) return null;
    try {
        // eslint-disable-next-line global-require
        const steamworks = require('steamworks.js');
        steamClient = steamworks.init(appId);
        if (typeof steamworks.electronEnableSteamOverlay === 'function') steamworks.electronEnableSteamOverlay();
    } catch (e) {
        console.warn('Steam 창작마당을 쓸 수 없습니다 (Steam 미실행 또는 steamworks.js 없음):', e && e.message);
        steamClient = null;
    }
    return steamClient;
}
function steamItemFolders() {
    const client = steam();
    if (!client || !client.workshop) return [];
    try {
        return (client.workshop.getSubscribedItems() || []).map(id => {
            const info = client.workshop.installInfo(id);
            return info && info.folder ? { itemId: String(id), folder: info.folder } : null;
        }).filter(Boolean);
    } catch (e) {
        console.warn('창작마당 구독 목록을 읽지 못했습니다:', e && e.message);
        return [];
    }
}

function isSaveState(obj) {
    const parl = obj && (obj.parliament || obj.data);
    return !!(parl && Array.isArray(parl.parties));
}
// 프리셋은 목록(제목 등)만 먼저 넘기고, 실제 상태는 고를 때 key로 읽는다
const presetFiles = new Map(); // key → 파일 경로

// ---- 폴더 하나 읽기 → { languages, themes, presets, …, problems } ----
// problems: 읽지 못했거나 일부만 쓴 것과 그 까닭 [{ source, itemId, folder, file, level, code, values }].
// 파일 하나가 잘못돼도 나머지는 그대로 읽고, 무엇을 건너뛰었는지는 설정 › 모드가 보여 준다
function readItemFolder(folder, source, itemId) {
    const out = { languages: [], themes: [], presets: [], presetLangs: [], scripts: [], fonts: [], item: {}, problems: [] };
    const base = { source, itemId: itemId || null, folder: path.basename(folder) };
    const note = (file, code, values = {}, level = 'error') => {
        if (!out.problems.some(p => p.file === file && p.code === code)) out.problems.push({ ...base, file: String(file || '').slice(0, 200), level, code, values });
    };
    const failed = (file, e) => { const why = reason(e); note(file, why.code, why.values); console.warn('모드 파일을 읽지 못했습니다:', path.join(folder, String(file || '')), why.code); };
    // 글자가 깨졌어도 JSON으로 읽히면 쓴다. 깨진 글자가 어디 있는지는 만든 사람만 안다
    const json = (file, name, max) => {
        const { value, damaged } = readJson(file, max);
        if (damaged) note(name, 'encodingLoaded', {}, 'warning');
        return value;
    };
    let manifest = null;
    if (fs.existsSync(path.join(folder, ITEM_MANIFEST))) {
        // 모드 정보가 깨졌으면 없는 것으로 보고 내용 파일을 찾는다 (예전부터 그랬다)
        try { manifest = json(locate(folder, ITEM_MANIFEST), ITEM_MANIFEST, MAX_JSON_BYTES); if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) throw fail('notObject'); }
        catch (e) { const why = reason(e); note(ITEM_MANIFEST, why.code, why.values, 'warning'); manifest = null; }
    }
    manifest = manifest || {};
    out.item = manifest;
    const type = manifest.type ? String(manifest.type) : '';
    if (type && !TYPES.includes(type)) { note(ITEM_MANIFEST, 'unknownType', { type: type.slice(0, 40) }); return out; } // 나중에 생길 다른 종류의 모드
    // 다른 프리셋에 더하는 언어 파일
    const addPresetLang = (target, lang, f, title, description) => {
        if (!target || !lang || !f) return note(ITEM_MANIFEST, 'noFile', { file: String(f || '') });
        let file;
        try { file = locate(folder, f); if (!isSaveState(json(file, f, MAX_PRESET_BYTES))) throw fail('notPreset'); } catch (e) { return failed(f, e); }
        const key = `${source}:${itemId || base.folder}:${f}`;
        presetFiles.set(key, file);
        out.presetLangs.push({ ...base, target: String(target), lang: String(lang), key, title: String(title || ''), description: String(description || '') });
    };
    const addFont = () => {
        const from = out.problems.length, f = fonts.readFontFolder(folder, base, manifest, note);
        if (f) out.fonts.push(f); else out.problems.slice(from).forEach(p => { p.level = 'error'; }); // 쓸 수 있는 굵기가 하나도 없다
    };
    if (type === 'font') { addFont(); if (!out.fonts.length && !out.problems.some(p => p.level === 'error')) note('', 'noFont'); return out; }
    if (type === 'preset-language') {
        addPresetLang(manifest.preset, manifest.lang, manifest.file, manifest.title, manifest.description);
        return out;
    }

    const variants = []; // 언어 파일 (이름.언어코드.hemi)
    let files;
    if (manifest.file) files = [String(manifest.file)];
    else {
        try { files = fs.readdirSync(folder).filter(f => /\.(json|hemi)$/i.test(f) && f !== ITEM_MANIFEST && !ignored(f)).sort(byName); }
        catch (e) { failed('', e); return out; }
        if (files.length > MAX_FILES) { note('', 'tooManyFiles', { n: files.length, max: MAX_FILES }); files = files.slice(0, MAX_FILES); }
    }
    const other = []; // 모드 파일이 아닌 .json. 다른 내용이 하나도 없을 때만 말한다
    files.forEach(f => {
        try {
            const file = locate(folder, f); // 폴더 밖 파일은 읽지 않음
            const isHemi = /\.hemi$/i.test(f);
            if (!isHemi && type !== 'preset') {
                const obj = json(file, f, MAX_PRESET_BYTES);
                const found = content.identify(obj);
                if (found && found.newer && found.kind !== 'save') throw fail('newer', { version: found.version });
                if (obj && LANG_FORMATS.includes(obj.format) && (!type || type === 'language')) {
                    out.languages.push({ ...base, pack: obj });
                    // 언어 팩과 함께 올린 프리셋 언어 파일
                    if (manifest.presets && typeof manifest.presets === 'object' && obj.code) {
                        Object.entries(manifest.presets).forEach(([target, pf]) => addPresetLang(target, obj.code, pf));
                    }
                    return;
                }
                if (obj && obj.format === THEME_FORMAT && (!type || type === 'theme')) { out.themes.push({ ...base, theme: obj }); return; }
                // 스크립트 모드 — JSON 데이터만 (코드는 담지 않으므로 그대로 페이지에 넘긴다)
                if (obj && obj.format === SCRIPT_FORMAT && (!type || type === 'script')) { out.scripts.push({ ...base, title: String(manifest.title || obj.name || base.folder).slice(0, 80), data: obj, item: manifest }); return; }
                if (type) throw fail('typeMismatch', { type });
                if (!isSaveState(obj)) { other.push(f); return; }
            }
            if (type && type !== 'preset') throw fail('typeMismatch', { type });
            // 프리셋: 목록에는 제목 등만 — 세이브 형식인지는 여기서 한 번 확인
            if (isHemi || type === 'preset') {
                if (!isSaveState(json(file, f, MAX_PRESET_BYTES))) throw fail('notPreset');
            }
            const key = `${source}:${itemId || base.folder}:${f}`;
            presetFiles.set(key, file);
            // "이름.언어코드.hemi"는 같은 이름 프리셋의 언어 파일 — 아래에서 기본 파일에 붙인다
            const lm = LANG_FILE_RE.exec(f);
            if (lm && !(manifest.file && manifest.file === f)) { variants.push({ stem: lm[1].toLowerCase(), lang: lm[2].toLowerCase(), key }); return; }
            out.presets.push({
                stem: f.replace(/\.(hemi|json)$/i, '').toLowerCase(),
                ...base,
                key,
                title: String(manifest.title || base.folder).slice(0, 80),
                description: String(manifest.description || ''),
                date: String(manifest.date || ''),
                author: String(manifest.author || ''),
                langs: {},
            });
        } catch (e) { failed(f, e); }
    });
    // 언어 파일을 기본 프리셋에 붙인다 (기본 파일이 하나뿐이면 이름이 달라도 그 프리셋의 언어 파일로)
    variants.forEach(v => {
        const target = out.presets.find(p => p.stem === v.stem) || (out.presets.length === 1 ? out.presets[0] : null);
        if (target) target.langs[v.lang] = { key: v.key };
        else out.presets.push({ ...base, stem: v.stem, key: v.key, title: String(manifest.title || base.folder).slice(0, 80), description: String(manifest.description || ''), date: String(manifest.date || ''), author: String(manifest.author || ''), langs: {} });
    });
    // hemicycle-item.json의 "langs" — 언어별 파일 · 제목 · 설명 (프리셋이 하나일 때)
    if (manifest.langs && typeof manifest.langs === 'object' && out.presets.length === 1) {
        const target = out.presets[0];
        Object.entries(manifest.langs).forEach(([lang, v]) => {
            const spec = typeof v === 'string' ? { file: v } : (v || {});
            const entry = { ...(target.langs[lang] || {}) };
            if (spec.file) {
                try {
                    const key = `${source}:${itemId || base.folder}:${spec.file}`;
                    presetFiles.set(key, locate(folder, spec.file));
                    entry.key = key;
                } catch (e) { failed(spec.file, e); }
            }
            if (spec.title) entry.title = String(spec.title).slice(0, 80);
            if (spec.description) entry.description = String(spec.description);
            if (entry.key || entry.title || entry.description) target.langs[String(lang).toLowerCase()] = entry;
        });
    }
    out.presets.forEach(p => { delete p.stem; });
    const empty = () => !['languages', 'themes', 'presets', 'presetLangs', 'scripts', 'fonts'].some(k => out[k].length);
    const lost = () => out.problems.some(p => p.level === 'error'); // 까닭을 이미 적었다
    if (!type && empty() && !lost()) addFont(); // 폰트 파일만 든 폴더
    if (empty() && !lost()) {
        const inner = innerFolder(folder);
        if (inner) note('', 'nested', { name: inner });
        else if (other.length) other.slice(0, 5).forEach(f => note(f, 'unknown'));
        else note('', 'noContent');
    }
    return out;
}

// 압축을 풀면 폴더가 한 겹 더 생기는 일이 잦다 — 안쪽 폴더에 모드 파일이 있으면 그 이름
function innerFolder(folder) {
    try {
        return fs.readdirSync(folder, { withFileTypes: true }).filter(d => d.isDirectory() && !ignored(d.name)).sort((a, b) => byName(a.name, b.name))
            .map(d => d.name).find(name => fs.readdirSync(path.join(folder, name)).some(f => LOOSE_RE.test(f) && !ignored(f))) || '';
    } catch (e) { return ''; }
}

// 폴더 구성 · 파일 수정 시각이 그대로면 지난번 결과를 다시 쓴다 (페이지를 옮길 때마다 불리므로)
function folderSignature(folders) {
    return folders.map(({ folder }) => {
        let files = [];
        try { files = fs.readdirSync(folder).map(f => { try { const st = fs.statSync(path.join(folder, f)); return `${f}:${st.size}:${st.mtimeMs}`; } catch (e) { return f; } }); }
        catch (e) { files = []; }
        return folder + '|' + files.sort().join(',');
    }).join('\n');
}
let cache = null;
const offFile = () => path.join(app.getPath('userData'), 'mods-off.json');

// 모드 폴더 + 창작마당에서 찾은 모드 전부 (같은 코드/아이디가 여러 개면 페이지 쪽에서 먼저 온 것을 씀)
function listMods() {
    const base = modsDir();
    let dirs = [];
    const loose = []; // 모드 폴더에 바로 놓인 파일 — 폴더 안에 넣어야 읽는다
    const place = file => ({ source: 'local', itemId: null, folder: '', file, level: 'error' });
    try {
        const all = fs.readdirSync(base, { withFileTypes: true }).filter(d => !ignored(d.name)).sort((a, b) => byName(a.name, b.name));
        dirs = all.filter(d => d.isDirectory()).map(d => ({ source: 'local', folder: path.join(base, d.name) }));
        all.filter(d => d.isFile() && LOOSE_RE.test(d.name)).slice(0, 50).forEach(d => loose.push({ ...place(d.name), code: 'looseFile', values: {} }));
    } catch (e) { const why = reason(e); loose.push({ ...place(''), code: why.code === 'noPermission' ? 'noPermission' : 'scanFailed', values: {} }); }
    const folders = dirs.concat(steamItemFolders().map(({ itemId, folder }) => ({ source: 'workshop', itemId, folder })));
    const sig = folderSignature(folders) + JSON.stringify([ownership.last(), loose]);
    if (cache && cache.sig === sig) return cache.result;
    presetFiles.clear();
    const packs = folders.map(({ source, itemId, folder }) => ({ source, itemId, folder: path.basename(folder), ...readSafely(folder, source, itemId) }));
    cache = { sig, packs, result: items.pick(packs, { off: items.readOff(offFile()), gameVersion: app.isPackaged ? app.getVersion() : '', hasContent: id => ownership.hasContent(id, app.getVersion()) }) };
    cache.result.problems = loose.concat(packs.flatMap(p => p.problems));
    return cache.result;
}
// 폴더 하나에서 생긴 뜻밖의 오류가 다른 모드까지 막지 않게
function readSafely(folder, source, itemId) {
    try { return readItemFolder(folder, source, itemId); }
    catch (e) {
        console.error('모드 폴더를 읽지 못했습니다:', folder, e);
        return { languages: [], themes: [], presets: [], presetLangs: [], scripts: [], fonts: [], item: {}, problems: [{ source, itemId: itemId || null, folder: path.basename(folder), file: '', level: 'error', ...reason(e) }] };
    }
}
// 언어 팩 · 테마 · 폰트 · 프리셋 모드 켜고 끄기 (스크립트 모드는 게임 화면이 따로 정한다 — js/scriptmods.js)
function setItemOn(id, on) {
    if (!listMods().items.some(m => m.meta.id === id)) throw new Error('unknown mod: ' + id);
    const off = items.readOff(offFile());
    if (on) off.delete(id); else off.add(id);
    items.writeOff(offFile(), off);
    cache = null;
    return listMods().items;
}

function loadPreset(key) {
    const file = presetFiles.get(String(key));
    if (!file) throw new Error('preset not found: ' + key);
    const { value } = readJson(file, MAX_PRESET_BYTES);
    if (!isSaveState(value)) throw new Error('not a save file: ' + key);
    return value;
}

// ---- 설정 › 폰트 ----
const listFonts = () => listMods().fonts;
function importFonts(files) {
    const r = fonts.importFiles(files.map(String), modsDir(), ITEM_MANIFEST);
    return { ...r, fonts: listFonts() };
}
// 직접 넣은 폰트의 폴더 (지우기용) — 창작마당 것이나 폰트가 아닌 모드는 돌려주지 않는다
function fontFolder(id) {
    const f = listFonts().find(x => x.id === String(id) && x.source === 'local');
    const dir = f && path.join(modsDir(), f.folder);
    return dir && inside(modsDir(), dir) && fs.existsSync(dir) ? dir : null;
}

module.exports = { ownership, listFonts, importFonts, fontFolder, modsDir, listMods, setItemOn, loadPreset, steam, ITEM_MANIFEST, LANG_FORMAT, LANG_FORMATS, THEME_FORMAT, SCRIPT_FORMAT };
