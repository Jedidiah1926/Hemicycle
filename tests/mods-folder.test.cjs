// 앱의 모드 폴더 읽기 (electron/mods.js) — hemicycle-item.json의 모드 정보가 화면까지 전달되는지. 실제 Steam은 부르지 않는다.
const Module = require('module'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('node:assert/strict');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hemi-mods-'));
const load = Module._load;
Module._load = function (id, ...rest) { return id === 'electron' ? { app: { getPath: () => dir } } : load.call(this, id, ...rest); };
try {
    fs.cpSync(path.join(__dirname, '../docs/example-mods'), path.join(dir, 'mods'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'mods', 'broken')); fs.writeFileSync(path.join(dir, 'mods', 'broken', 'script.json'), '{ "format": ');
    fs.writeFileSync(path.join(dir, 'mods', 'addon', 'hemicycle-item.json'), JSON.stringify({ type: 'script', file: 'script.json', loadAfter: ['x.y'] }));
    const { scripts } = require('../electron/mods').listMods();
    assert.deepEqual(scripts.map(s => s.data.id).sort(), ['example.closed-house', 'example.forum', 'example.forum-plus']);
    assert.deepEqual(scripts.find(s => s.folder === 'addon').item.loadAfter, ['x.y']);
    console.log('PASS: mod folder, item details, broken folder skipped');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
