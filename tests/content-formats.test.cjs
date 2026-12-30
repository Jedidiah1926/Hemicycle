// 사용자 제작 콘텐츠의 형식별 검증 · 왕복 — 화면 없이 확인할 수 있는 것 (공통 규칙은 frontend/src/core/content-format.test.ts)
require('./fixtures/i18n-node.cjs');
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), zlib = require('node:zlib');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
global.HemiElection = vm.runInThisContext(read('js/election-core.js') + ';HemiElection');
const World = require('../js/world-map-data.js'), Tools = require('../js/campaign-tools.js');
const plain = x => JSON.parse(JSON.stringify(x));
const example = f => { const b = fs.readFileSync(path.join(root, 'docs/example-scenario', f)); return JSON.parse(b[0] === 0x1f ? zlib.gunzipSync(b) : b); };

test('세계지도 .hemimap은 게임을 거쳐도 모르는 칸 · 나라 · 경제권 자료를 잃지 않는다', () => {
    const map = example('border-map.hemimap'), key = map.district.svgMap.shapes[0].key;
    map.future = { a: 1 }; map.district.svgMap.shapes[0].terrain = 'hill'; map.district.svgMap.shapes[0].attrs.onclick = 'bad()';
    map.worldMap = { version: 1, climate: 'cold', countries: [{ id: 'c', name: '나라', flag: '🏳', self: false, motto: '하나' }], owners: { [key]: 'c' }, colors: { c: '#112233' } };
    map.economicRegions = { version: 1, note: 'n', zones: [{ id: 'z', name: '권', abbr: '', color: '#445566', desc: '', port: true }], regions: { [key]: 'z' } };
    const state = World.read(plain(map));
    state.kept = World.countryExtras(state.countries);
    const saved = World.normalize(plain({ ...state, countries: state.countries.map(({ id, name, flag, self }) => ({ id, name, flag, self })) })); // 게임의 나라 목록은 네 칸만 안다
    const out = plain(World.write(saved, null, state.economic));
    delete map.district.svgMap.shapes[0].attrs.onclick; // 화면에 넣지 않는 이벤트 속성만 빠진다
    assert.deepEqual(out, map);
    assert.deepEqual(plain(World.write(World.read(plain(out)), null, World.read(plain(out)).economic)), out);
});
test("예전 지도의 'ns0:path' 도형도 세계지도로 읽는다", () => {
    const map = example('border-map.hemimap'); Object.assign(map.district.svgMap.shapes[0], { tag: 'ns0:path', attrs: { d: 'M0 0H9V9Z' } });
    assert.equal(World.read(map).preset.district.svgMap.shapes[0].tag, 'path');
});
test('시나리오 예제는 읽고 검사해도 바뀌지 않으며, 깨진 값이 어디에 있어도 검사가 멈추지 않는다', () => {
    for (const f of ['border-agreement', 'industrialization', 'steam']) {
        const d = example(f + '.hemicmp'), before = JSON.stringify(d);
        assert.deepEqual(Tools.validate(d).filter(x => x.level === 'error'), []); assert.equal(JSON.stringify(d), before);
    }
    const base = Tools.starter('t'), paths = [];
    (function walk(o, p) { for (const k in o) { paths.push([...p, k]); if (o[k] && typeof o[k] === 'object') walk(o[k], [...p, k]); } })(base, []);
    for (const p of paths) for (const bad of [null, 0, 'x', [], {}, [null], [1]]) {
        const d = Tools.clone(base); p.slice(0, -1).reduce((a, k) => a[k], d)[p.at(-1)] = bad;
        assert.doesNotThrow(() => Tools.validate(d), p.join('.') + ' = ' + JSON.stringify(bad));
    }
});
test('격변 안에서 겹친 이벤트 ID는 빈 항목이 앞에 있어도 제자리를 가리킨다', () => {
    const d = Tools.starter('t'); d.crises[0].events = [null, { id: 'new_dawn' }];
    assert.ok(Tools.validate(d).some(x => x.path === 'crises.0.events.1.id'));
});
test('챌린지: 이벤트 · 목표 안쪽 오류를 챌린지의 자리로 알리고, 정상 파일은 통과한다', () => {
    const ok = { format: 'hemicycle-challenge@1', id: 'c', title: 't', start: { kind: 'preset', preset: 'builtin:tutorial' }, goals: [{ id: 'g', condition: { ruling: '가' } }], failures: [{ id: 'f', condition: { date_after: '1990' } }], variables: {}, events: [], decisions: [] };
    assert.deepEqual(Tools.validateChallenge(ok), []);
    const d = plain(ok); d.failures[0].condition = { event_fired: 'gone' }; d.events = [{ id: 'e' }, { id: 'e', options: [{ effects: [{ fire_event: 'nope' }] }] }];
    const at = Tools.validateChallenge(d).filter(x => x.level === 'error').map(x => x.path);
    assert.deepEqual(at.sort(), ['events.1.id', 'events.1.options.0.effects.0.fire_event', 'failures.0.condition.event_fired']);
    assert.deepEqual(Tools.validateChallenge({ ...ok, goals: 'x' }).map(x => x.path), ['goals']);
    assert.deepEqual(Tools.validateChallenge({ ...ok, goals: [{ id: 'g', condition: {} }] }).map(x => [x.path, x.level]), [['goals.0', 'warning']]);
});

const page = (extra = {}) => {
    const store = new Map(), w = { window: null, console: { warn() {} }, URLSearchParams, Intl, CustomEvent: class {}, addEventListener() {}, dispatchEvent() {},
        localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
        document: { readyState: 'complete', documentElement: { setAttribute() {}, removeAttribute() {}, getAttribute: () => null }, head: { appendChild() {} }, addEventListener() {}, getElementById: () => null, createElement: () => ({}), querySelectorAll: () => [] },
        MutationObserver: class { observe() {} }, ...extra };
    w.window = w; vm.createContext(w); w.store = store; return w;
};
test('언어 팩: 예전 형식 이름을 읽고, 저장한 것을 다시 넣어도 같으며, 틀린 팩은 까닭을 준다', () => {
    const w = page(); vm.runInContext(read('lang/kr.js'), w); vm.runInContext(read('js/lang.js'), w);
    const pack = { format: 'dno-lang-pack@1', code: 'JP', name: '日本語', author: 'a', version: '3', keys: { 'home.menu.start': 'はじめる', 'a.b': { one: '{count}', other: '{count}s' }, 'bad key!': 'x' } };
    assert.deepEqual(plain(w.HemiLang.install(pack)), { ok: true, code: 'jp', name: '日本語' });
    const first = JSON.parse(w.store.get('hemiLangPacks')).jp;
    assert.equal(first.format, 'hemicycle-lang@2'); assert.deepEqual(first.keys, { 'home.menu.start': 'はじめる', 'a.b': { one: '{count}', other: '{count}s' } });
    assert.equal(w.HemiLang.install(first).ok, true); assert.deepEqual(JSON.parse(w.store.get('hemiLangPacks')).jp, first);
    for (const bad of [null, [], { ...pack, format: 'hemicycle-lang@3' }, { ...pack, code: 'en' }, { ...pack, name: '' }, { ...pack, keys: {} }]) { const r = w.HemiLang.install(bad); assert.equal(r.ok, false); assert.ok(r.error); }
    assert.deepEqual(Object.keys(JSON.parse(w.store.get('hemiLangPacks'))), ['jp']);
});
test('테마: 올바른 것만 목록에 넣고, 건너뛴 것은 까닭을 기록하며, 위험한 CSS는 빼고 읽는다', () => {
    const warned = [], theme = { format: 'hemicycle-theme@1', id: 'sea', name: '바다', base: 'dark', colors: { '--m-bg': '#001122' }, css: '@import "x"; a{background:url(http://x)}' };
    const entry = (t, folder) => ({ theme: t, folder, source: 'local' });
    const w = page({ console: { warn: (...a) => warned.push(a.join(' ')) }, hemicycleDesktop: { modThemes: [entry(theme, 'ok'), entry({ ...theme, name: '둘' }, 'same'), entry({ ...theme, id: 'dark' }, 'reserved'), entry({ ...theme, format: 'hemicycle-theme@2', id: 'new' }, 'newer'), entry(null, 'null')] } });
    vm.runInContext(read('js/thememode.js'), w);
    assert.deepEqual(plain(w.listModThemes()).map(t => [t.id, t.name]), [['sea', '바다']]);
    assert.deepEqual(['same', 'reserved', 'newer', 'null'].map(f => warned.filter(x => x.includes(f)).length), [1, 1, 1, 1]);
});
