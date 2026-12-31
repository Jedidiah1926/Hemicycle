// DLC 소유권과 콘텐츠 활성화 (frontend/src/content/dlc). 소유권은 앱이 상점에 묻는다 (electron/ownership.js).
// 브라우저에는 상점이 없어 noStore를 쓴다. 게임 화면과 설정 화면이 함께 쓴다.
window.HemiDlc = (() => {
    const { dlc } = window.HemiContent, app = window.hemicycleDesktop;
    const runtime = dlc.createDlc({
        catalog: dlc.createCatalog(dlc.CURRENT),
        provider: app?.readOwnership ? { platform: 'desktop', read: () => app.readOwnership() } : dlc.noStore,
        release: window.HemiRelease.current,
        store: { get: k => localStorage.getItem(k), set: (k, v) => localStorage.setItem(k, v) },
    });
    runtime.ready = runtime.refresh();
    window.addEventListener('storage', e => { if (e.key === dlc.OFF) runtime.syncChoices(); }); // 설정 창에서 켜고 끈 것
    return runtime;
})();
