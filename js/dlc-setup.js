// DLC 소유권과 콘텐츠 활성화 (frontend/src/content/dlc). 상점 연동은 아직 없어 noStore를 쓴다.
// 실제 연동은 provider에 steamOwnership · stoveOwnership를 넣는 것으로 시작한다.
window.HemiDlc = (() => {
    const { dlc } = window.HemiContent;
    const runtime = dlc.createDlc({
        catalog: dlc.createCatalog(dlc.CURRENT),
        provider: dlc.noStore,
        release: window.HemiRelease.current,
        store: { get: k => localStorage.getItem(k), set: (k, v) => localStorage.setItem(k, v) },
    });
    runtime.ready = runtime.refresh();
    return runtime;
})();
