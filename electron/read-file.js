// ===== 사용자가 넣은 파일 읽기 — 크기 · 압축 해제 한도 · 글자 형식 · 폴더 밖 파일 =====
// 모드 · 메이커 · 세이브 파일은 누가 만들었는지 모르는 자료다. 읽기 전에 크기를 보고, 압축은 한도 안에서만 푼다.
// 문제가 있으면 code와 values가 붙은 오류를 던진다. 글은 화면이 만든다 (frontend/src/core/content-format.ts messageKey).
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { files } = require('../js/content-core.js');

const { LIMITS, decodeText, megabytes, jsonErrorAt } = files;
const fail = (code, values = {}) => Object.assign(new Error(code), { contentCode: code, values });

// .hemi는 gzip, 나머지는 그냥 글자
function unzip(buf, max = LIMITS.text) {
    if (!(buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b)) return buf;
    try { return zlib.gunzipSync(buf, { maxOutputLength: max }); }
    catch (e) { throw e && e.code === 'ERR_BUFFER_TOO_LARGE' ? fail('tooBigText', { max: megabytes(max) }) : fail('unreadable'); }
}
/** 읽기 전에 크기부터 — 한도를 넘으면 메모리에 올리지 않는다 */
function checkSize(file, max) {
    const stat = fs.statSync(file);
    if (!stat.isFile()) throw fail('noFile');
    if (stat.size > max) throw fail('tooBig', { size: megabytes(stat.size), max: megabytes(max) });
}
/** 파일 → { text, damaged } */
function readText(file, max = LIMITS.file, maxText = LIMITS.text) {
    checkSize(file, max);
    const r = decodeText(unzip(fs.readFileSync(file), maxText));
    return { text: r.text.replace(/^\ufeff/, ''), damaged: r.damaged };
}
/** 파일 → { value, damaged } */
function readJson(file, max, maxText) {
    const { text, damaged } = readText(file, max, maxText);
    if (!text.trim()) throw fail('empty');
    try { return { value: JSON.parse(text), damaged }; }
    catch (e) { throw fail('json', jsonErrorAt(text) || { line: 1, column: 1 }); }
}
/** 잡은 오류 → { code, values } */
function reason(e) {
    if (e && e.contentCode) return { code: e.contentCode, values: e.values };
    return { code: ['EACCES', 'EPERM', 'EBUSY'].includes(e && e.code) ? 'noPermission' : e && e.code === 'ENOENT' ? 'noFile' : 'unreadable', values: {} };
}

const inside = (folder, file) => { const rel = path.relative(folder, file); return !!rel && rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel); };
/**
 * 폴더 안의 파일 자리. 폴더 밖이면(바로가기 · 심볼릭 링크 포함) outside, 없으면 noFile을 던진다.
 * 맥에서 만든 한글 파일 이름은 자모가 풀려 있어(NFD) 적힌 이름과 글자가 다르다 — 그대로 없으면 같은 이름을 찾는다
 */
function locate(folder, name) {
    const text = String(name || ''), direct = path.join(folder, text);
    if (!text || text.includes('\0') || !inside(folder, direct)) throw fail('outside');
    let file = direct;
    if (!fs.existsSync(file)) {
        file = folder;
        for (const part of path.relative(folder, direct).split(path.sep)) {
            let names = [];
            try { names = fs.readdirSync(file); } catch (e) { /* 아래에서 없는 파일로 */ }
            const found = names.find(n => n === part) || names.find(n => n.normalize('NFC') === part.normalize('NFC'));
            if (!found) throw fail('noFile');
            file = path.join(file, found);
        }
    }
    if (!inside(fs.realpathSync(folder), fs.realpathSync(file))) throw fail('outside');
    return file;
}

module.exports = { LIMITS, fail, unzip, checkSize, readText, readJson, reason, inside, locate };
