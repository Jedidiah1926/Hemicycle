#!/usr/bin/env node
// 성능 회귀 감지 — 같은 컴퓨터에서 기준 코드와 지금 코드를 번갈아 재고(tests/perf/measure.cjs), 눈에 띄게 느려진 항목이 있으면 실패한다.
//   git worktree add /tmp/base <기준 커밋> && node tools/perf-compare.cjs /tmp/base [--rounds 2]
// 실행 환경마다 빠르기가 달라 절대 시간으로는 판정하지 않는다. 같은 코드도 회차마다 몇 배씩 다르게 나오는 항목이 있어, 지금 코드의 가장 빠른 회차가
// 기준 코드의 가장 느린 회차보다 30%와 15ms를 함께 넘게 느릴 때만 회귀로 본다 (작은 회귀는 놓칠 수 있다).
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process'), { serve } = require('./run-tests.cjs');
const RATIO = 1.3, MS = 15, ROOT = path.join(__dirname, '..');
const slower = (base, now) => now > base * RATIO && now - base > MS;
// rounds: [{ base, now }] — 항목 이름 → { median } → 느려진 항목
function regressions(rounds) {
    const names = Object.keys(rounds[0].base).filter(k => rounds.every(r => [r.base[k], r.now[k]].every(x => x && Number.isFinite(x.median))));
    return { compared: names.length, slow: names.filter(k => slower(Math.max(...rounds.map(r => r.base[k].median)), Math.min(...rounds.map(r => r.now[k].median)))).map(k => ({ name: k, rounds: rounds.map(r => [r.base[k].median, r.now[k].median]) })) };
}
async function measure(root, out) {
    const server = await serve(root), url = `http://127.0.0.1:${server.address().port}`;
    // 재는 방법은 두 쪽이 같아야 하므로 늘 지금 코드의 measure.cjs를 쓴다
    const code = await new Promise(r => spawn(process.execPath, [path.join(ROOT, 'tests', 'perf', 'measure.cjs'), '--out', out], { env: { ...process.env, STUDIO_TEST_URL: url }, stdio: ['ignore', 'ignore', 'inherit'] }).on('close', r));
    server.closeAllConnections(); server.close();
    if (code) throw new Error(`측정 실패: ${root}`);
    return JSON.parse(fs.readFileSync(out, 'utf8')).results;
}
async function main() {
    const base = path.resolve(process.argv[2] || ''), i = process.argv.indexOf('--rounds'), n = i > 0 ? Number(process.argv[i + 1]) : 2;
    if (!process.argv[2] || !fs.existsSync(path.join(base, 'main.html'))) throw new Error('기준 코드 폴더를 적어 주세요');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hemi-perf-')), rounds = [];
    try {
        for (let k = 0; k < n; k++) {
            const r = {};
            for (const side of k % 2 ? ['now', 'base'] : ['base', 'now']) r[side] = await measure(side === 'base' ? base : ROOT, path.join(tmp, side + k + '.json')); // 순서를 바꿔 가며
            rounds.push(r);
        }
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
    const { compared, slow } = regressions(rounds);
    console.log(`비교한 항목 ${compared}개 · 느려진 항목 ${slow.length}개`);
    slow.forEach(s => console.log(`  ${s.name}: ${s.rounds.map(([a, b]) => `${a} → ${b}ms`).join(', ')}`));
    if (!compared) throw new Error('비교할 항목이 없습니다');
    return slow.length ? 1 : 0;
}
module.exports = { regressions };
if (require.main === module) main().then(c => { process.exitCode = c; }, e => { console.error(e.message); process.exitCode = 2; });
