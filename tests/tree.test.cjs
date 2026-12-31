// 폴더 복사 · 옮기기 (electron/tree.js) — 한글 경로, 다른 드라이브, 실패해도 원본이 남는지
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { copyTree, moveTree } = require('../electron/tree.js');
function make() {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hemi-tree-')), src = path.join(base, '겨울 1부');
    fs.mkdirSync(path.join(src, '그림', '빈 폴더'), { recursive: true }); fs.writeFileSync(path.join(src, '그림', '국기.png'), 'PNG'); fs.writeFileSync(path.join(src, 'save.json'), '{}');
    fs.utimesSync(path.join(src, 'save.json'), 1.7e9, 1.7e9);
    return { base, src, dst: path.join(base, '새 곳', '봄'), done: () => fs.rmSync(base, { recursive: true, force: true }) };
}
const otherDrive = (t, copy) => { t.mock.method(fs, 'renameSync', () => { throw Object.assign(new Error('EXDEV'), { code: 'EXDEV' }); }); if (copy) t.mock.method(fs, 'copyFileSync', copy); };

test('복사 — 한글 이름, 빈 폴더, 고친 시각이 그대로고 이미 있는 파일은 덮지 않는다', () => {
    const { src, dst, done } = make();
    try {
        fs.mkdirSync(dst, { recursive: true }); fs.writeFileSync(path.join(dst, 'save.json'), '내 것'); copyTree(src, dst);
        assert.equal(fs.readFileSync(path.join(dst, '그림', '국기.png'), 'utf8'), 'PNG'); assert.ok(fs.existsSync(path.join(dst, '그림', '빈 폴더'))); assert.equal(fs.readFileSync(path.join(dst, 'save.json'), 'utf8'), '내 것');
        fs.unlinkSync(path.join(dst, 'save.json')); copyTree(src, dst); assert.equal(fs.statSync(path.join(dst, 'save.json')).mtimeMs, 1.7e12); assert.ok(fs.existsSync(path.join(src, 'save.json')));
    } finally { done(); }
});
test('다른 드라이브로 옮기기 — 다 복사한 뒤 원본을 지운다', t => {
    const { src, dst, done } = make();
    try { otherDrive(t); moveTree(src, dst); assert.ok(!fs.existsSync(src)); assert.equal(fs.readFileSync(path.join(dst, '그림', '국기.png'), 'utf8'), 'PNG'); } finally { done(); }
});
test('다른 드라이브로 옮기다 실패하면 원본이 남는다', t => {
    const { src, dst, done } = make();
    try { otherDrive(t, () => { throw Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' }); }); assert.throws(() => moveTree(src, dst), /ENOSPC/); assert.equal(fs.readFileSync(path.join(src, '그림', '국기.png'), 'utf8'), 'PNG'); assert.ok(fs.existsSync(path.join(src, 'save.json'))); } finally { done(); }
});
