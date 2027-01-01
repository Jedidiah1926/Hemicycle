// 사용자가 넣은 파일 읽기 (electron/read-file.js · js/savefile.js · electron/mods.js problems) — 한도 · 글자 형식 · 폴더 밖 · 건너뛴 까닭
const Module = require('module'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), zlib = require('node:zlib'), vm = require('node:vm');
const { test, after } = require('node:test'), assert = require('node:assert/strict');
const root = path.join(__dirname, '..'), home = fs.mkdtempSync(path.join(os.tmpdir(), 'hemi-read-'));
const load = Module._load;
Module._load = function (id, ...rest) { return id === 'electron' ? { app: { getPath: () => home } } : load.call(this, id, ...rest); };
const warn = console.warn; console.warn = () => {};
after(() => { console.warn = warn; Module._load = load; fs.rmSync(home, { recursive: true, force: true }); });
const R = require('../electron/read-file'), mods = require('../electron/mods');
const code = fn => { try { fn(); return 'ok'; } catch (e) { return R.reason(e).code; } };
const bomb = () => zlib.gzipSync(Buffer.alloc(3 * 1024 * 1024, 0x20));

test('크기와 압축 해제 한도를 넘으면 읽지 않고, 깨진 압축 · JSON은 까닭을 준다', () => {
    const f = (name, body) => { const p = path.join(home, name); fs.writeFileSync(p, body); return p; };
    assert.equal(code(() => R.readText(f('big', 'x'.repeat(2000)), 1000)), 'tooBig');
    assert.equal(code(() => R.readText(f('bomb', bomb()), 1e6, 1e6)), 'tooBigText');
    assert.equal(code(() => R.readText(f('cut', zlib.gzipSync('{"a":1}').subarray(0, 15)))), 'unreadable');
    assert.equal(code(() => R.readJson(f('empty', ' \n'))), 'empty');
    try { R.readJson(f('bad', '{\n "a": ,}')); assert.fail(); } catch (e) { assert.deepEqual(R.reason(e), { code: 'json', values: { line: 2, column: 7 } }); }
    assert.equal(code(() => R.readText(path.join(home, 'none'))), 'noFile'); assert.equal(code(() => R.readText(home)), 'noFile');
    assert.deepEqual(R.readJson(f('ok.hemi', zlib.gzipSync('\ufeff{"가":1}'))), { value: { 가: 1 }, damaged: false });
});
test('폴더 밖은 이름으로도 링크로도 읽지 않고, 자모가 풀린 한글 이름은 찾는다', () => {
    const dir = path.join(home, '모드 é'), sub = path.join(dir, 'in'); fs.mkdirSync(sub, { recursive: true });
    fs.writeFileSync(path.join(home, 'secret.json'), '{}'); fs.writeFileSync(path.join(dir, '한국어.json'.normalize('NFD')), '{}'); fs.writeFileSync(path.join(dir, '..점.json'), '{}');
    for (const bad of ['../secret.json', '', '.', 'in/../../secret.json', 'a\0b']) assert.equal(code(() => R.locate(dir, bad)), 'outside', bad);
    assert.equal(code(() => R.locate(dir, path.join(home, 'secret.json'))), 'noFile', '절대 경로도 폴더 안에서만 찾는다');
    assert.equal(fs.readFileSync(R.locate(dir, '한국어.json'.normalize('NFC')), 'utf8'), '{}');
    assert.equal(path.basename(R.locate(dir, '..점.json')), '..점.json', '점 두 개로 시작하는 이름은 폴더 밖이 아니다');
    assert.equal(code(() => R.locate(dir, 'none.json')), 'noFile');
    let linked = true;
    try { fs.symlinkSync(path.join(home, 'secret.json'), path.join(dir, 'link.json')); } catch (e) { linked = false; } // 윈도우에서는 권한이 필요하다
    if (linked) assert.equal(code(() => R.locate(dir, 'link.json')), 'outside');
});
test('모드 폴더: 하나가 깨져도 나머지는 읽고, 무엇을 왜 건너뛰었는지 모두 적는다', () => {
    const base = path.join(home, 'mods'), lang = { format: 'hemicycle-lang@2', code: 'fr', name: 'FR', keys: { a: 'b' } }, theme = { format: 'hemicycle-theme@1', id: 'sea', name: 'Sea', base: 'dark', colors: {} };
    const put = (name, files) => { for (const [f, v] of Object.entries(files)) { const p = path.join(base, name, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, Buffer.isBuffer(v) || typeof v === 'string' ? v : JSON.stringify(v)); } };
    put('좋은 팩 日本', { '한글 이름.json': lang }); put('z-theme', { 't.json': theme, 'hemicycle-item.json': '{ "id": ' }); put('a-script', { 's.json': { format: 'hemicycle-script@1', id: 'x.y', name: 'n' }, 'notes.json': { any: 1 } });
    put('json', { 'a.json': '{"format":' }); put('newer', { 'a.json': { ...lang, format: 'hemicycle-lang@9' } }); put('type', { 'hemicycle-item.json': { type: 'hologram' }, 'a.json': lang });
    put('gone', { 'hemicycle-item.json': { file: 'none.json' } }); put('escape', { 'hemicycle-item.json': { file: '../json/a.json' } }); put('wrong', { 'hemicycle-item.json': { type: 'theme', file: 'a.json' }, 'a.json': lang });
    put('preset', { 'a.hemi': zlib.gzipSync('{"hello":1}') }); put('nested', { 'inner/a.json': lang }); put('blank', { 'readme.txt': 'x' }); put('odd', { 'a.json': { foo: 1 } });
    put('font', { 'a.ttf': 'not a font' }); put('cp949', { 'a.json': Buffer.concat([Buffer.from('{"format":"hemicycle-lang@2","code":"de","name":"'), Buffer.from([0xb0, 0xa1]), Buffer.from('","keys":{"a":"b"}}')]) });
    put('.git', { 'x.json': '{' }); put('__MACOSX', { 'x.json': '{' }); fs.writeFileSync(path.join(base, 'loose.hemi'), 'x'); fs.writeFileSync(path.join(base, 'memo.txt'), 'x');
    const r = mods.listMods(), found = Object.fromEntries(r.problems.map(p => [`${p.folder}/${p.file}`, p.code + (p.level === 'warning' ? '?' : '')]));
    assert.deepEqual(found, {
        '/loose.hemi': 'looseFile', 'blank/': 'noContent', 'cp949/a.json': 'encodingLoaded?', 'escape/../json/a.json': 'outside', 'font/a.ttf': 'badFont', 'gone/none.json': 'noFile',
        'json/a.json': 'json', 'nested/': 'nested', 'newer/a.json': 'newer', 'odd/a.json': 'unknown', 'preset/a.hemi': 'notPreset', 'type/hemicycle-item.json': 'unknownType', 'wrong/a.json': 'typeMismatch', 'z-theme/hemicycle-item.json': 'json?',
    });
    assert.deepEqual(r.languages.map(l => l.folder), ['cp949', '좋은 팩 日本']); assert.deepEqual([r.themes.length, r.scripts.length], [1, 1]);
    assert.ok(r.problems.every(p => !JSON.stringify(p).includes(home)), '화면에는 내 컴퓨터의 경로를 넘기지 않는다');
    assert.ok(fs.existsSync(path.join(base, 'json', 'a.json')), '깨진 파일을 지우지 않는다');
    const again = mods.listMods(); assert.equal(again, r, '바뀐 것이 없으면 다시 읽지 않는다');
    fs.writeFileSync(path.join(base, 'json', 'a.json'), JSON.stringify({ ...theme, id: 'sky' }));
    assert.ok(!mods.listMods().problems.some(p => p.folder === 'json'), '고치면 바로 사라진다');
});
test('끈 목록이 깨지면 원래 기록을 옆에 남긴다', () => {
    const f = path.join(home, 'mods-off.json'), items = require('../electron/mod-items'); fs.writeFileSync(f, '["a",');
    assert.equal(items.readOff(f).size, 0); items.writeOff(f, new Set(['b'])); assert.equal(fs.readFileSync(f + '.broken', 'utf8'), '["a",'); assert.deepEqual([...items.readOff(f)], ['b']);
});
test('웹의 파일 열기: 한도 · 글자 형식 · 종류를 까닭과 함께 알린다', async () => {
    const w = { Blob, Response, TextDecoder, Uint8Array, CompressionStream, DecompressionStream, Error, JSON, Object, document: { readyState: 'complete', querySelectorAll: () => [] }, navigator: { userAgent: '' }, matchMedia: () => ({ matches: false }), i18n: (k, v) => k + (v && Object.keys(v).length ? JSON.stringify(v) : '') };
    w.window = w; w.HemiContent = require('../js/content-core.js'); let answer = false; w.HemiUI = { confirm: async () => answer };
    vm.createContext(w); vm.runInContext(fs.readFileSync(path.join(root, 'js/savefile.js'), 'utf8'), w);
    const why = p => p.then(() => 'ok', e => e.contentCode), F = w.HemiFile, b = (...x) => new Blob(x);
    assert.equal(await F.readText(await F.encode({ 가: 1 })), '{"가":1}');
    assert.equal(await why(F.read(b(bomb()), { text: 1e6 })), 'tooBigText'); assert.equal(await why(F.read(b('x'.repeat(50)), { file: 10 })), 'tooBig');
    assert.equal(await why(F.read(b(zlib.gzipSync('abcdefgh').subarray(0, 14)))), 'unreadable');
    const cp949 = b('{"format":"hemicycle-script@1","name":"', new Uint8Array([0xb0, 0xa1]), '"}');
    assert.equal(await why(F.readContent(cp949, 'script')), 'encoding'); answer = true; assert.equal(await why(F.readContent(cp949, 'script')), 'ok');
    assert.equal(await why(F.readContent(b('{"format":"hemicycle-theme@1"}'), 'script')), 'wrongKind'); assert.equal(await why(F.readContent(b('{"format":"hemicycle-script@4"}'), 'script')), 'newer');
    assert.equal(await why(F.readContent(b('{"a":'), ['script'])), 'json'); assert.equal(await why(F.readContent(b(''), 'script')), 'empty');
    assert.match(F.problemText({ source: 'local', folder: 'f', file: 'a.json', code: 'json', values: { line: 1, column: 2 } }), /f › a\.json: maker\.content\.json/);
});
test('모든 오류 코드에 한국어와 영어 글이 있다', () => {
    const w = { window: {} }; vm.createContext(w); for (const l of ['kr', 'en']) vm.runInContext(fs.readFileSync(path.join(root, `lang/${l}.js`), 'utf8'), w);
    const src = ['electron/read-file.js', 'electron/mods.js', 'electron/fonts.js', 'frontend/shared/savefile.ts', 'frontend/shared/thememode.ts', 'js/lang.js', 'frontend/src/content/files/script.ts', 'frontend/src/content/files/language.ts', 'frontend/src/core/content-format.ts'].map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
    const used = new Set([...src.matchAll(/(?:fail|reject|note|add)\([^'\n]*?'([a-zA-Z]+)'|code: '([a-zA-Z]+)'/g)].map(m => m[1] || m[2]).filter(c => !['folder', 'keys', 'events', 'variables', 'warning', 'error', 'kr', 'en'].includes(c)));
    const { messageKey } = require('../js/content-core.js').files, packs = w.window.HemiLangPacks; assert.ok(used.size > 30);
    for (const c of used) for (const l of ['kr', 'en']) assert.ok(packs[l].keys[messageKey(c)], `${l} ${messageKey(c)}`);
});
