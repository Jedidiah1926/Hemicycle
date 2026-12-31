// 메인 프로세스가 직접 띄우는 창(닫기 확인 · 필수 업데이트 …)의 글자 — 게임과 같은 언어 팩(lang/kr.js · lang/en.js)에서 읽는다.
// 모드로 넣은 다른 언어를 쓰면 영어로 보인다 (그 팩은 화면 쪽에만 있다)
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const cache = new Map();
function keysOf(code) {
    if (!cache.has(code)) {
        let keys = {};
        try {
            const box = { window: {} };
            vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'lang', code + '.js'), 'utf8'), box);
            keys = box.window.HemiLangPacks[code].keys;
        } catch (e) { console.error('language pack failed:', code, e && e.message); }
        // 팩 전체(1MB 남짓)를 붙들고 있지 않게 앱 창 글자만 남긴다
        cache.set(code, Object.fromEntries(Object.entries(keys).filter(([k]) => k.startsWith('desktop.'))));
    }
    return cache.get(code);
}
const codeOf = (lang, locale) => (lang ? (lang === 'kr' ? 'kr' : 'en') : (/^ko/i.test(locale || '') ? 'kr' : 'en'));
function i18n(code, key, vars) {
    const v = keysOf(code)[key] || keysOf('kr')[key] || key;
    return String(v).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m));
}
module.exports = { codeOf, i18n };
