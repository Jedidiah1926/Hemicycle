// 화면을 닫기 전에 저장을 마친다. Electron의 win.destroy()는 화면의 beforeunload를 부르지 않아서, 그냥 닫으면 마지막 변경이 사라진다.
// 화면마다 이미 있는 beforeunload(js/game/lifecycle.js · js/map-projects.js …)를 직접 불러 기다리던 저장을 마치게 하고,
// 그 화면이 막으면(자동 저장이 꺼져 있고 저장하지 않은 변경이 있음) 사용자에게 묻는다.
// 방금 고쳐서 아직 "바뀜"으로 표시되지 않은 것(실행 취소로 묶는 중)도 먼저 마무리한다
const CHECK = `(() => { if (typeof commitUndoBatch === 'function') commitUndoBatch(); const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; })()`;
// 맵 메이커는 고치면 곧 스스로 저장한다 — 그 저장이 끝나기를 기다려 보고, 그래도 남으면 묻는다
const SAVES_ITSELF = `typeof saveActiveNow !== 'function' && !!document.getElementById('btnSaveProject')`;
// 게임은 열린 세이브에, 맵 메이커는 저장 단추로. 저장했는지는 다시 CHECK로 확인한다
const SAVE = `(async () => {
    if (typeof saveActiveNow === 'function') return saveActiveNow(true) !== false;
    const map = document.getElementById('btnSaveProject');
    if (!map) return false;
    map.click();
    for (let i = 0; i < 15 && ${CHECK}; i++) await new Promise(r => setTimeout(r, 200));
    return true;
})()`;
const TIMEOUT = {};
const within = (promise, ms) => { let t; return Promise.race([promise, new Promise(r => { t = setTimeout(() => r(TIMEOUT), ms); })]).finally(() => clearTimeout(t)); };

// ask() → 'save' | 'discard' | 'cancel', failed() → 저장하지 못했다고 알림. 닫아도 되면 true
async function leave(contents, { ask, failed, timeout = 8000 }) {
    const run = code => within(contents.executeJavaScript(code, true).catch(() => TIMEOUT), timeout);
    if (contents.isDestroyed() || contents.isCrashed()) return true;
    const blocked = await run(CHECK);
    if (blocked !== true) return true; // 저장을 마쳤거나, 화면이 멈춰 답이 없음 — 끌 수는 있어야 한다
    if ((await run(SAVES_ITSELF)) === true) { await run(SAVE); if ((await run(CHECK)) !== true) return true; }
    const answer = await ask();
    if (answer !== 'save') return answer === 'discard';
    const ok = await run(SAVE);
    if (ok === true && (await run(CHECK)) !== true) return true;
    await failed();
    return false;
}
module.exports = { leave, CHECK, SAVE, SAVES_ITSELF };
