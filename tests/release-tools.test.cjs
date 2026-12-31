// 출시 검증 도구 — 테스트 묶음이 실제 파일과 맞는지, 배포 파일에 고지가 들어가는지, 성능 비교 판정, 그림 표 읽기, 외부 주소가 다시 들어오지 않는지
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
test('테스트 묶음 — 브라우저 테스트는 full과 long 가운데 정확히 한 곳에 든다', () => {
    const { filesOf } = require('../tools/run-tests.cjs'), suites = JSON.parse(read('tests/suites.json')), all = fs.readdirSync(__dirname).filter(f => /\.(browser|electron|test)\.cjs$/.test(f));
    const full = filesOf('full', suites, all), long = filesOf('long', suites, all), core = filesOf('core', suites, all);
    assert.deepEqual([...full, ...long].sort(), all.filter(f => f.endsWith('.browser.cjs')).sort());
    assert.ok(core.length >= 10 && core.every(f => full.includes(f)));
    assert.deepEqual(filesOf('core', suites, all.concat('mods-x.browser.cjs', 'dlc-x.browser.cjs', 'save-x.browser.cjs')).filter(f => /-x\./.test(f)), ['dlc-x.browser.cjs', 'mods-x.browser.cjs', 'save-x.browser.cjs']);
    assert.throws(() => filesOf('core', { core: { files: ['없음.browser.cjs'] } }, all), /없습니다/);
});
test('배포 설정 — 고지 파일과 보안 설정이 들어간다', () => {
    const { build: c } = require('../package.json');
    assert.ok(c.extraFiles.includes('THIRD_PARTY_NOTICES.txt')); assert.equal(c.electronFuses.runAsNode, false); assert.equal(c.electronFuses.enableNodeCliInspectArguments, false);
    const text = read('THIRD_PARTY_NOTICES.txt'); for (const s of ['react-dom', 'electron-updater', 'MicroPython', 'Lua.org', 'Eunbin Jeong', 'Kil Hyung-jin', 'NAVER Corp', 'Natural Earth']) assert.ok(text.includes(s), s);
});
test('화면은 바깥 스크립트 · 스타일 · 글꼴을 쓰지 않는다', () => {
    const files = fs.readdirSync(root).filter(f => f.endsWith('.html')).concat(fs.readdirSync(path.join(root, 'css')).map(f => 'css/' + f), fs.readdirSync(path.join(root, 'js/game')).map(f => 'js/game/' + f), 'js/fonts.js', 'fonts/neodgm/style.css', 'fonts/hemi-icons/style.css');
    for (const f of files) assert.doesNotMatch(read(f), /<(?:script|link|img|iframe)\b[^>]*\b(?:src|href)=["'](?:https?:)?\/\/|@import\s+(?:url\()?["']?(?:https?:)?\/\/|url\(\s*["']?(?:https?:)?\/\/|(?:jsdelivr|unpkg|googleapis|gstatic|cdnjs)\./i, f);
});
test('성능 비교 — 회차마다 들쭉날쭉한 것은 빼고, 늘 느려진 것만 회귀', () => {
    const { regressions } = require('../tools/perf-compare.cjs'), m = median => ({ median });
    const side = (a, noisy, tiny, small) => ({ a: m(a), noisy: m(noisy), tiny: m(tiny), small: m(small), none: null });
    const r = regressions([{ base: side(100, 32, 2, 100), now: side(150, 108, 6, 115) }, { base: side(105, 125, 2, 100), now: side(140, 166, 6, 115) }]);
    assert.equal(r.compared, 4); assert.deepEqual(r.slow.map(s => s.name), ['a']);
});
test('그림 표 — 사람이 적은 칸의 쉼표 · 따옴표 · 줄 바꿈을 그대로 읽는다', () => {
    const { parseCsv } = require('../tools/asset-inventory.cjs');
    assert.deepEqual(parseCsv('\ufeffa,b\n1,"x, ""y""\nz"\n2,\n'), [{ a: '1', b: 'x, "y"\nz' }, { a: '2', b: '' }]);
});
