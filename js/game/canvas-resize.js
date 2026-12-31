// ===== MAIN SIMULATE =====
window.addEventListener('resize', () => { simulate(); });

// 캔버스는 CSS 폭(100%)만 컨테이너를 따라가고 비트맵은 마지막으로 그린 크기 그대로라, 창 크기·패널 폭이
// 바뀌면 다시 그리기 전까지 가로로 찌그러진다. simulate()가 다시 그리지 않는 선거 결과·지역구 캔버스까지
// 포함해, 화면 비율과 비트맵 비율이 어긋난 캔버스만 마지막으로 그렸던 데이터로 다시 그린다
viewState.lastChamberDraw = {};
viewState.lastElecDistrictDraw = {};
function redrawCanvasForCurrentSize(cvs) {
    const id = cvs.id;
    if(viewState.lastChamberDraw[id]) {
        const a = viewState.lastChamberDraw[id];
        drawChamber(id, a.map, a.total, a.chamber);
        return;
    }
    let m = id.match(/^(house|senate|third)DistrictCanvas$/);
    if(m) { drawChamberDistrict(m[1]); return; }
    m = id.match(/^elecDistrictResultCanvas(House|Senate|Third)$/);
    if(m) {
        const chamber = m[1].toLowerCase();
        const a = viewState.lastElecDistrictDraw[chamber];
        if(a) elecDrawDistrictResult(a.districtResults, a.progress, chamber);
        return;
    }
    if(id === 'districtCanvas') districtDrawCanvas();
}
function isCanvasDistorted(cvs) {
    if(!cvs.offsetParent || !cvs.width || !cvs.height || !cvs.clientWidth || !cvs.clientHeight) return false;
    return Math.abs((cvs.clientWidth / cvs.clientHeight) / (cvs.width / cvs.height) - 1) > 0.01;
}
viewState.pendingCanvasRedraws = new Set();
viewState.staleCanvases = new Set(); // 테마 · 폰트가 바뀔 때 숨어 있던 캔버스 — 보이게 되면 다시 그린다
const canvasResizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(entries => {
    entries.forEach(e => viewState.pendingCanvasRedraws.add(e.target));
    requestAnimationFrame(flushCanvasRedraws);
});
// 사이드바를 접고 펴는 동안에는 캔버스가 이미지처럼 함께 늘어나기만 하고, 끝나면 한 번 다시 그린다 (js/sidenav.js applyCollapsed)
window.addEventListener('hemi-side-nav-settled', () => { viewState.sideNavSettled = true; flushCanvasRedraws(); viewState.sideNavSettled = false; });
viewState.sideNavSettled = false;
function flushCanvasRedraws() {
    if(!viewState.sideNavSettled && document.body.classList.contains('side-nav-moving')) return;
    const targets = Array.from(viewState.pendingCanvasRedraws);
    viewState.pendingCanvasRedraws.clear();
    let resized = false;
    targets.forEach(cvs => {
        const distorted = isCanvasDistorted(cvs);
        if((cvs.offsetParent && viewState.staleCanvases.delete(cvs)) || distorted) redrawCanvasForCurrentSize(cvs);
        resized = resized || distorted;
    });
    // 패널 폭이 바뀌면(메뉴 방식 · 접기) 글 줄 수도 달라진다 — 사진을 새 줄 높이에 맞춘다
    if(resized && typeof refitDynPhotos === 'function') refitDynPhotos();
}
window.addEventListener('load', () => {
    if(!canvasResizeObserver) return;
    ['house', 'senate', 'third'].forEach(ch => {
        const suf = ch.charAt(0).toUpperCase() + ch.slice(1);
        [ch + 'Canvas', ch + 'DistrictCanvas', 'elecCanvas' + suf, 'elecDistrictResultCanvas' + suf].forEach(id => {
            const el = document.getElementById(id);
            if(el) canvasResizeObserver.observe(el);
        });
    });
    const districtCvs = document.getElementById('districtCanvas');
    if(districtCvs) canvasResizeObserver.observe(districtCvs);
});

// 다른 탭(설정 화면)에서 테마를 바꾸면, 캔버스에 직접 그린 색(좌석 수 글씨·빈 지역구 칸 등)도 새 테마로 다시 그린다
// 폰트를 바꿨을 때(js/fonts.js)도 마찬가지 — 캔버스 글자는 저절로 바뀌지 않는다
['thememodechange', 'hemi-font-changed'].forEach(type => window.addEventListener(type, () => {
    localState.canvasTokenCache = null;
    // 의석 계산(simulate)은 다시 하지 않는다 — 상태는 그대로이고 색 · 글꼴 · 칸 크기만 바뀌었다
    fitCabinetDisplay();
    refitDynPhotos();
    document.querySelectorAll('canvas').forEach(cvs => { if(cvs.offsetParent) { viewState.staleCanvases.delete(cvs); redrawCanvasForCurrentSize(cvs); } else viewState.staleCanvases.add(cvs); });
    if(document.getElementById('regionMapWrap')?.offsetParent) renderRegionMap(); // 권역 지도 바탕색(라이트/다크)
    if(simState.districtSvgMap) { districtUpdateModeUI(); withHiddenMapsLater(districtRenderMap); } // 지역구 테두리 색(라이트/다크 고정색) — 숨은 지도는 열 때
}));

// 웹 글꼴이 화면보다 늦게 들어오면 줄 수가 달라진다 — 임시 글꼴로 잰 사진 크기를 다시 맞춘다
if(document.fonts && document.fonts.addEventListener) {
    let timer = 0;
    document.fonts.addEventListener('loadingdone', () => { clearTimeout(timer); timer = setTimeout(() => { if(typeof refitDynPhotos === 'function') refitDynPhotos(); }, 100); });
}
