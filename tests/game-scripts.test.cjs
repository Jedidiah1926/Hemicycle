const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
function scripts(page) {
    return Array.from(read(page).matchAll(/<script\s+src="(js\/(?:game\/[^"]+|main|election-core|legis)\.js)"/g), m => m[1]);
}

test('main and teaser load every game script once in the same order', () => {
    const files = scripts('main.html');
    const game = fs.readdirSync(path.join(root, 'js/game')).filter(f => f.endsWith('.js'));
    assert.deepEqual(files.filter(f => f.startsWith('js/game/')).sort(), game.map(f => 'js/game/' + f).sort());
    assert.deepEqual(scripts('teaser79.html'), files);
    assert.equal(files[0], 'js/election-core.js');
    assert.equal(files[1], 'js/game/storage.js');
    assert.equal(files.at(-1), 'js/legis.js');
    assert.equal(files.filter(f => f === 'js/main.js').length, 1);
    for (const file of files) new vm.Script(read(file), { filename:file });
    // Classic scripts share global lexical declarations.
    new vm.Script(files.map(read).join('\n;\n'));
});

test('export settings use separate main and teaser storage during initialization', () => {
    const db = new Map();
    function load(teaser) {
        const ctx = vm.createContext({
            i18n:key => key, viewState:{}, localState:{}, simState:{},
            document: {documentElement:{getAttribute:key => teaser ? (key === 'data-teaser' ? '79' : 'teaser') : null},
                addEventListener() {}},
            localStorage:{getItem:k=>db.get(k), setItem:(k,v)=>db.set(k,v)}
        });
        for (const name of ['storage','canvas-export']) vm.runInContext(read('js/game/'+name+'.js'),ctx);
        return ctx;
    }
    const main = load(false);
    vm.runInContext("safeLsSet(EXPORT_SCALE_KEY,'3')",main);
    assert.equal(vm.runInContext('viewState.exportScale', load(true)), 2);
    assert.equal(vm.runInContext('viewState.exportScale', load(false)), 3);
});

test('session is established before feature initialization and legacy bindings follow replacement', () => {
    const files = scripts('main.html');
    assert.equal(files[2], 'js/game/session.js');
    const ctx = vm.createContext({
        window:{}, structuredClone, captureUndoSnapshot(){}, noteStateTouched(){}
    });
    for (const file of ['js/election-core.js','js/game/session.js']) vm.runInContext(read(file),ctx);
    const list = [{ id:1, name:'New party' }];
    ctx.window.parties = list;
    assert.equal(vm.runInContext('simState.parties',ctx),list);
    vm.runInContext('simState.parties = []',ctx);
    assert.equal(ctx.window.parties.length,0);
    assert.equal(list.length,1);
    for (const file of files.filter(f=>f!=='js/election-core.js'))
        assert.doesNotMatch(read(file), /^(?:let|var)\s+/m, file);
});
