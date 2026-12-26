// teaserNN.html(다음 업데이트 미리보기)은 본 게임 세이브와 섞이지 않도록 저장 키에 따로 접두어를 붙인다
const IS_TEASER_MODE = document.documentElement.getAttribute('data-app-mode') === 'teaser';
// 티저는 번호(data-teaser)마다 따로 — 버전 번호를 다시 매긴 뒤(사람 = 1.6.1)로는 예전 티저 저장 공간과 섞이지 않게 새 이름(V2)을 쓴다
const TEASER_ID = document.documentElement.getAttribute('data-teaser') || '';
const LS_PREFIX = IS_TEASER_MODE ? `hemicycleTeaserV2-${TEASER_ID || '69'}:` : '';
function safeLsGet(key) {
    try { return localStorage.getItem(LS_PREFIX + key); } catch(e) { return null; }
}
function safeLsSet(key, value) {
    try { localStorage.setItem(LS_PREFIX + key, value); return true; } catch(e) { return false; }
}
function safeLsRemove(key) {
    try { localStorage.removeItem(LS_PREFIX + key); } catch(e) { /* 무시 */ }
}
