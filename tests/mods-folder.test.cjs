// 앱의 모드 폴더 읽기 (electron/mods.js) — hemicycle-item.json의 모드 정보가 화면까지 전달되는지. 실제 Steam은 부르지 않는다.
const Module = require('module'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('node:assert/strict');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hemi-mods-'));
const load = Module._load;
Module._load = function (id, ...rest) { return id === 'electron' ? { app: { getPath: () => dir } } : load.call(this, id, ...rest); };
try {
    fs.cpSync(path.join(__dirname, '../docs/example-mods'), path.join(dir, 'mods'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'mods', 'broken')); fs.writeFileSync(path.join(dir, 'mods', 'broken', 'script.json'), '{ "format": ');
    fs.writeFileSync(path.join(dir, 'mods', 'addon', 'hemicycle-item.json'), JSON.stringify({ type: 'script', file: 'script.json', loadAfter: ['x.y'] }));
    const mods = require('../electron/mods'), { scripts } = mods.listMods();
    assert.deepEqual(scripts.map(s => s.data.id).sort(), ['example.closed-house', 'example.forum', 'example.forum-plus']);
    assert.deepEqual(scripts.find(s => s.folder === 'addon').item.loadAfter, ['x.y']);

    // 언어 팩 · 테마 · 프리셋 모드 — 의존성 · 충돌 · 켜고 끄기. 문제가 있는 모드의 내용은 화면에 넘기지 않는다
    const add = (name, content, item) => { const d = path.join(dir, 'mods', name); fs.mkdirSync(d); fs.writeFileSync(path.join(d, 'data.json'), JSON.stringify(content)); if (item) fs.writeFileSync(path.join(d, 'hemicycle-item.json'), JSON.stringify(item)); };
    const theme = id => ({ format: 'hemicycle-theme@1', id, name: id, base: 'dark', colors: {} }), lang = code => ({ format: 'hemicycle-lang@2', code, name: code, keys: { a: 'b' } });
    add('t-old', theme('old')); // 모드 정보가 없는 예전 모드
    add('t-base', theme('base'), { id: 'look.base', version: '1.0' });
    add('t-child', theme('child'), { id: 'look.child', dependencies: [{ id: 'look.base', version: '>=1' }] });
    add('t-rival', theme('rival'), { id: 'look.rival', conflicts: ['look.base'] });
    add('t-twin', theme('twin'), { id: 'look.base' });
    add('l-forum', lang('fr'), { id: 'lang.fr', dependencies: ['example.forum'] });
    add('l-lost', lang('de'), { id: 'lang.de', dependencies: ['no.such'] });
    add('p-one', { parliament: { parties: [] } }, { type: 'preset', id: 'preset.one', title: 'One' });
    let list = mods.listMods();
    const themes = l => l.themes.map(t => t.theme.id).sort(), codes = id => list.items.filter(m => m.meta.id === id).flatMap(m => m.issues.map(i => i.code));
    assert.deepEqual(themes(list), ['base', 'child', 'old']);
    assert.deepEqual(list.languages.map(l => l.pack.code), ['fr'], '스크립트 모드에 기대는 언어 팩은 켜지고, 없는 모드에 기대면 켜지지 않는다');
    assert.deepEqual([codes('look.rival'), codes('look.base'), codes('lang.de')], [['conflict'], ['duplicate-id'], ['dependency-missing']]);
    assert.equal(list.presets.length, 1); assert.equal(list.scripts.length, 3);
    mods.setItemOn('look.base', false); list = mods.listMods();
    assert.deepEqual(themes(list), ['old', 'rival'], '끈 모드와 그 모드가 필요한 모드가 함께 꺼지고, 충돌하던 모드가 켜진다');
    mods.setItemOn('preset.one', false); assert.equal(mods.listMods().presets.length, 0);
    assert.throws(() => mods.setItemOn('nope', false));
    mods.setItemOn('look.base', true); assert.deepEqual(themes(mods.listMods()), ['base', 'child', 'old']);
    fs.writeFileSync(path.join(dir, 'mods-off.json'), '{'); fs.writeFileSync(path.join(dir, 'mods', 'touch.txt'), ''); add('t-new', theme('new'));
    assert.equal(mods.listMods().presets.length, 1, '설정 파일이 깨지면 모두 켠다');
    console.log('PASS: mod folder, item details, broken folder skipped, asset mod dependencies and switches');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
