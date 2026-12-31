#!/usr/bin/env node
// 테스트 묶음 실행기 — 이 컴퓨터와 GitHub Actions(.github/workflows/ci.yml · long-tests.yml)가 같은 명령을 쓴다.
//   node tools/run-tests.cjs core                 묶음 하나 (묶음 구성은 tests/suites.json)
//   node tools/run-tests.cjs full --jobs 3        모든 브라우저 테스트 (한꺼번에 3개씩)
//   node tools/run-tests.cjs full --shard 1/3     셋으로 나눈 것 가운데 첫째
//   node tools/run-tests.cjs tests/roadmap.browser.cjs   파일을 직접 고르기
//   --list 실행하지 않고 목록만 · --timeout 초 (파일 하나) · --logs 폴더 (파일마다 출력 저장)
// 브라우저 테스트가 쓰는 정적 서버를 직접 띄우고 주소를 환경 변수로 넘긴다. 실패한 테스트를 다시 돌려 통과로 바꾸지 않는다.
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const TESTS = path.join(ROOT, 'tests');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2' };

const ARCHIVE = ['presets-archive/list.js'];
const globRe = g => new RegExp('^' + g.split('*').map(s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
// 묶음 이름 → tests/ 안의 파일 이름들. 아직 없는 파일을 가리키는 무늬(다른 작업이 더할 테스트)는 빈 채로 둔다
function filesOf(name, suites, all) {
    const s = suites[name];
    if (!s) throw new Error(`모르는 묶음: ${name} (있는 것: ${Object.keys(suites).join(', ')})`);
    const out = new Set();
    for (const g of s.files) {
        const hit = all.filter(f => globRe(g).test(f));
        if (!hit.length && !g.includes('*')) throw new Error(`tests/suites.json의 ${name}: tests/${g} 파일이 없습니다`);
        hit.forEach(f => out.add(f));
    }
    for (const g of s.except || []) for (const f of [...out]) if (globRe(g).test(f)) out.delete(f);
    return [...out].sort();
}

function serve(root) {
    const server = http.createServer((req, res) => {
        let rel;
        try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400).end(); return; }
        let file = path.join(root, rel);
        if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
        if (rel.endsWith('/')) file = path.join(file, 'index.html');
        // 보관한 프리셋(presets-archive)으로 만든 테스트가 많아, 테스트 서버에서는 그 목록을 함께 읽힌다. 본편 목록 그대로는 js/presets.js?release
        if (rel === '/js/presets.js' && !/[?&]release\b/.test(req.url)) {
            const body = ARCHIVE.concat(rel.slice(1)).map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
            res.writeHead(200, { 'Content-Type': MIME['.js'] }).end(body); return;
        }
        fs.stat(file, (err, st) => {
            if (err || !st.isFile()) { res.writeHead(404).end(); return; }
            // 브라우저가 다시 물어볼 수 있게 (python3 -m http.server와 같은 동작)
            const at = new Date(Math.floor(st.mtimeMs / 1000) * 1000);
            if (Date.parse(req.headers['if-modified-since']) >= at.getTime()) { res.writeHead(304).end(); return; }
            res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Last-Modified': at.toUTCString() });
            if (req.method === 'HEAD') res.end(); else fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
        });
    });
    return new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', () => resolve(server)); });
}

function runOne(file, env, timeout) {
    return new Promise(resolve => {
        const from = Date.now(), electron = /\.electron\.cjs$/.test(file);
        // Electron 테스트는 사용자 폴더(세이브 · 설정)를 쓰므로 늘 빈 임시 HOME에서 돌린다
        const home = electron ? fs.mkdtempSync(path.join(os.tmpdir(), 'hemi-electron-test-')) : null;
        const e = home ? { ...env, HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'AppData'), XDG_CONFIG_HOME: path.join(home, '.config') } : env;
        const needsX = electron && process.platform === 'linux' && !process.env.DISPLAY;
        const args = /\.test\.cjs$/.test(file) ? ['--test', path.join(TESTS, file)] : [path.join(TESTS, file)];
        const child = needsX ? spawn('xvfb-run', ['-a', process.execPath, ...args], { cwd: ROOT, env: e, detached: true }) : spawn(process.execPath, args, { cwd: ROOT, env: e, detached: process.platform !== 'win32' });
        let out = '', late = false;
        const add = c => { out += c; if (out.length > 4e6) out = out.slice(-3e6); };
        child.stdout.on('data', add); child.stderr.on('data', add);
        const timer = setTimeout(() => { late = true; try { if (process.platform === 'win32') child.kill('SIGKILL'); else process.kill(-child.pid, 'SIGKILL'); } catch (x) { /* 이미 끝남 */ } }, timeout * 1000);
        const done = code => { clearTimeout(timer); if (home) fs.rmSync(home, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }); resolve({ file, ok: code === 0 && !late, late, code, sec: (Date.now() - from) / 1000, out }); };
        child.once('error', x => { add(String(x)); done(1); });
        child.once('close', done);
    });
}

async function main() {
    const argv = process.argv.slice(2), take = k => { const i = argv.indexOf(k); return i < 0 ? null : argv.splice(i, 2)[1]; };
    const jobs = Number(take('--jobs')) || Math.max(1, Math.min(3, os.cpus().length - 1)), shard = take('--shard'), timeout = Number(take('--timeout')) || 300, logs = take('--logs');
    const list = argv.includes('--list'), names = argv.filter(a => !a.startsWith('--'));
    const suites = JSON.parse(fs.readFileSync(path.join(TESTS, 'suites.json'), 'utf8')), all = fs.readdirSync(TESTS).filter(f => /\.(browser|electron|test)\.cjs$/.test(f));
    let files = [...new Set((names.length ? names : ['core']).flatMap(n => (/\.cjs$/.test(n) ? [path.basename(n)] : filesOf(n, suites, all))))];
    if (shard) {
        const [i, n] = shard.split('/').map(Number);
        if (!(i >= 1 && i <= n)) throw new Error('--shard는 1/3처럼 적습니다');
        files = files.filter((f, k) => k % n === i - 1);
    }
    if (list) { console.log(files.join('\n')); return 0; }
    if (!files.length) { console.log('실행할 테스트가 없습니다 (이 묶음의 테스트가 아직 없음).'); return 0; }
    if (logs) fs.mkdirSync(logs, { recursive: true });
    const server = await serve(ROOT), url = `http://127.0.0.1:${server.address().port}`;
    const chromium = process.env.CHROMIUM_PATH || (() => { const f = require('playwright').chromium.executablePath(); return fs.existsSync(f) ? f : '/opt/pw-browsers/chromium'; })();
    const env = { ...process.env, STUDIO_TEST_URL: url, HEMI_BASE: url, BASE_URL: url, CHROMIUM_PATH: chromium };
    console.log(`테스트 ${files.length}개 · 한꺼번에 ${jobs}개 · ${url}`);
    const results = [], queue = files.slice();
    await Promise.all(Array.from({ length: Math.min(jobs, queue.length) }, async () => {
        while (queue.length) {
            const r = await runOne(queue.shift(), env, timeout);
            results.push(r);
            console.log(`${r.ok ? '통과' : r.late ? '시간 초과' : '실패'}  ${r.sec.toFixed(1).padStart(6)}s  ${r.file}`);
            if (logs) fs.writeFileSync(path.join(logs, r.file + '.log'), r.out);
            if (!r.ok) console.log(r.out.trim().split('\n').slice(-30).map(l => '    ' + l.slice(0, 400)).join('\n'));
        }
    }));
    server.closeAllConnections(); server.close();
    const bad = results.filter(r => !r.ok);
    console.log(`\n통과 ${results.length - bad.length} · 실패 ${bad.length}${bad.length ? '\n  ' + bad.map(r => r.file).join('\n  ') : ''}`);
    return bad.length ? 1 : 0;
}
module.exports = { filesOf, serve };
if (require.main === module) main().then(code => { process.exitCode = code; }, e => { console.error(e.message); process.exitCode = 2; });
