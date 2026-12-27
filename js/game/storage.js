const STUDIO_FRAME = typeof window !== 'undefined' && window.parent !== window && new URLSearchParams(location.search).get('live') === '1';
const LS_PREFIX = STUDIO_FRAME ? 'hemicycleStudio:' : '';
function safeLsGet(key) {
    try { return localStorage.getItem(LS_PREFIX + key); } catch(e) { return null; }
}
function safeLsSet(key, value) {
    try { localStorage.setItem(LS_PREFIX + key, value); return true; } catch(e) { return false; }
}
function safeLsRemove(key) {
    try { localStorage.removeItem(LS_PREFIX + key); } catch(e) { /* 무시 */ }
}
