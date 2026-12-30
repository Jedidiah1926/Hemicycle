// 정식판 저장소에 체험판 전용 분기가 다시 들어오지 않게 한다. 체험판은 Hemicycle-demo 저장소에서 만든다.
const fs = require('fs'), path = require('path'), assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
const files = [];
for (const dir of ['js', 'css', 'lang', 'electron', 'frontend', 'tools', '.github']) (function walk(d) {
    for (const f of fs.readdirSync(path.join(root, d), { withFileTypes: true })) {
        const rel = path.join(d, f.name);
        if (f.isDirectory()) { if (f.name !== 'node_modules') walk(rel); }
        else if (/\.(js|mjs|cjs|jsx|tsx?|css|yml|json)$/.test(f.name)) files.push(rel);
    }
})(dir);
files.push(...fs.readdirSync(root).filter(f => /\.(html|js|json)$/.test(f)));
const found = files.filter(f => /HEMI_BUILD|data-build=|hemi-full-only|demoLocked|build-demo|STEAM_DEMO|체험판/.test(fs.readFileSync(path.join(root, f), 'utf8')));
assert.deepEqual(found.filter(f => !/roadmap-data\.js$|release-notes\.ts$/.test(f)), []);
console.log(`PASS: no demo build branches in ${files.length} files`);
