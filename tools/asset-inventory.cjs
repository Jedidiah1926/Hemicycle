#!/usr/bin/env node
// 내장 프리셋에 든 그림(사진 · 로고 · 국기)의 목록을 만든다 — 상업 출시 전에 출처와 이용 허락을 하나씩 확인하기 위한 표.
//   node tools/asset-inventory.cjs            docs/qa/preset-images.csv를 새로 쓴다
//   node tools/asset-inventory.cjs --check    프리셋이 바뀌었는데 표를 새로 만들지 않았으면 오류 (CI)
// 같은 그림은 한 줄로 묶는다. source · license · cleared 칸은 사람이 적는 칸이고, 다시 만들어도 같은 그림(sha256)이면 그대로 남는다.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'docs', 'qa', 'preset-images.csv');
const COLS = ['sha256', 'kind', 'label', 'format', 'bytes', 'presets', 'where', 'source', 'license', 'cleared'];
const HUMAN = ['source', 'license', 'cleared'];

const cell = v => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
function parseCsv(text) {
    const rows = [[]]; let cur = '', quoted = false;
    const s = text.replace(/^\ufeff/, '');
    for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (quoted) { if (c === '"' && s[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') quoted = false; else cur += c; }
        else if (c === '"') quoted = true;
        else if (c === ',') { rows[rows.length - 1].push(cur); cur = ''; }
        else if (c === '\n') { rows[rows.length - 1].push(cur); cur = ''; rows.push([]); }
        else cur += c;
    }
    if (cur || rows[rows.length - 1].length) rows[rows.length - 1].push(cur); else rows.pop();
    const [head, ...body] = rows;
    return body.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] || ''])));
}
// 칸 이름으로 무엇의 그림인지: 국기 · 로고 · 인물 사진
function kindOf(key, trail = []) {
    if (/logos$/i.test(trail[trail.length - 1] || '')) return 'logo';
    if (/flag/i.test(key)) return 'flag';
    if (/logo|emblem|seal/i.test(key)) return 'logo';
    if (/photo|portrait|face/i.test(key)) return 'photo';
    return 'other';
}
function labelOf(owner, key) {
    if (!owner || typeof owner !== 'object') return '';
    const who = /^(.*?)_?(?:photo|image|img)$/i.exec(key);
    const own = who && who[1] && owner[who[1] + 'Name'];
    return String(own || owner.name || owner.title || owner.nationName || '').replace(/\s+/g, ' ').trim().slice(0, 80);
}
function collect() {
    // presets-archive/는 앱에 싣지 않는 보관본 — presets 칸에 'archive/'를 붙여 구분한다
    const found = new Map(), files = ['presets', 'presets-archive'].flatMap(d => fs.readdirSync(path.join(ROOT, d)).filter(f => f.endsWith('.js') && f !== 'list.js').sort().map(f => [d, f]));
    for (const [d, f] of files) {
        const box = { window: {} };
        vm.runInNewContext(fs.readFileSync(path.join(ROOT, d, f), 'utf8'), box, { filename: f });
        // 여러 번 나오는 긴 글자는 $same 목록에 한 번만 있고 쓰는 자리에는 "\u0001번호"가 적혀 있다 (tools/pack-presets.js)
        let same = [];
        const walk = (v, owner, key, trail) => {
            if (typeof v === 'string') {
                if (/^\u0001\d+$/.test(v)) v = String(same[+v.slice(1)] || '');
                for (const m of v.matchAll(/data:(image\/[a-z+.-]+);base64,([A-Za-z0-9+/=]+)/g)) {
                    const data = Buffer.from(m[2], 'base64'), sha = crypto.createHash('sha256').update(data).digest('hex').slice(0, 16);
                    const x = found.get(sha) || { sha256: sha, kind: kindOf(key, trail.concat(key).slice(0, -1)), label: labelOf(owner, key), format: m[1].slice(6), bytes: data.length, presets: new Set(), where: trail.concat(key).slice(1).join('.') };
                    x.presets.add((d === 'presets' ? '' : 'archive/') + f.replace(/\.js$/, '')); found.set(sha, x);
                }
                return;
            }
            if (!v || typeof v !== 'object') return;
            if (Array.isArray(v.$same)) same = v.$same;
            for (const k of Object.keys(v)) if (k !== '$same') walk(v[k], Array.isArray(v) ? owner : v, k, trail.concat(key));
        };
        walk(box.window, null, '', []);
    }
    return [...found.values()].map(x => ({ ...x, presets: [...x.presets].join(' ') })).sort((a, b) => (a.presets + a.kind + a.where < b.presets + b.kind + b.where ? -1 : 1));
}
function main() {
    const old = fs.existsSync(OUT) ? parseCsv(fs.readFileSync(OUT, 'utf8')) : [], keep = new Map(old.map(r => [r.sha256, r]));
    const rows = collect().map(x => ({ ...x, ...Object.fromEntries(HUMAN.map(k => [k, (keep.get(x.sha256) || {})[k] || ''])) }));
    const text = '\ufeff' + [COLS, ...rows.map(r => COLS.map(c => r[c]))].map(r => r.map(cell).join(',')).join('\n') + '\n';
    const by = k => rows.filter(r => r.kind === k).length, shipped = rows.filter(r => r.presets.split(' ').some(x => !x.startsWith('archive/'))), open = shipped.filter(r => !/^(yes|y|o|예)$/i.test(r.cleared)).length;
    console.log(`그림 ${rows.length}개 (인물 사진 ${by('photo')} · 로고 ${by('logo')} · 국기 ${by('flag')} · 기타 ${by('other')}) — 앱에 싣는 것 ${shipped.length}개, 그 가운데 이용 허락을 확인하지 않은 것 ${open}개`);
    if (process.argv.includes('--check')) {
        if (!fs.existsSync(OUT) || fs.readFileSync(OUT, 'utf8') !== text) { console.error('docs/qa/preset-images.csv가 프리셋과 다릅니다 — node tools/asset-inventory.cjs로 다시 만드세요'); process.exit(1); }
        // 출시 판정: --cleared까지 주면 앱에 싣는 그림 가운데 확인하지 않은 것이 하나라도 있을 때 실패한다
        if (process.argv.includes('--cleared') && open) process.exit(1);
        return;
    }
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, text);
}
module.exports = { parseCsv, kindOf };
if (require.main === module) main();
