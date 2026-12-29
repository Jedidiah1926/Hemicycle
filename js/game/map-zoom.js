// ── 지도 확대 · 축소 · 이동 (renderDistrictSvgInto로 그리는 모든 지도 공용) ──────────────
// 지도 오른쪽 위 + / − / ⟲ 버튼, Shift(또는 Ctrl)+스크롤로 커서 위치 기준 확대 · 축소,
// 휠클릭(가운데 버튼) 드래그로 이동 — 지역구를 누르는 지도가 아니면 확대한 뒤 왼쪽 드래그로도 이동.
// 상태 { zoom, cx, cy, baseViewBox }: opts.panZoom(지역구 편집 지도) → opts.zoomKey · 지도 칸 id(다시 만들어지는 지도도 유지) → 지도 칸 자체
const MAP_ZOOM_MAX = 12;
viewState.mapZoomStates = {};
function mapZoomState(wrapEl, opts) {
    if(opts.panZoom) return opts.panZoom;
    const key = opts.zoomKey || wrapEl.id;
    const fresh = () => ({ zoom: 1, cx: null, cy: null, baseViewBox: null });
    if(key) return viewState.mapZoomStates[key] || (viewState.mapZoomStates[key] = fresh());
    return wrapEl._mapZoom || (wrapEl._mapZoom = fresh());
}
function mapZoomView(pz) {
    const b = pz.baseViewBox;
    if(!b) return null;
    const z = pz.zoom || 1, w = b.w / z, h = b.h / z;
    const cx = pz.cx ?? (b.x + b.w / 2), cy = pz.cy ?? (b.y + b.h / 2);
    return { x: cx - w / 2, y: cy - h / 2, w, h };
}
function mapZoomApply(wrapEl) {
    const cur = wrapEl._mapZoomCur;
    if(!cur) return;
    const svg = wrapEl.querySelector(':scope > svg');
    const v = mapZoomView(cur.pz);
    if(svg && v) svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`);
    wrapEl.classList.toggle('map-zoomed', (cur.pz.zoom || 1) > 1.001);
    const lvl = wrapEl.querySelector(':scope > .map-zoom .map-zoom-level');
    if(lvl) lvl.textContent = `${Math.round((cur.pz.zoom || 1) * 100)}%`;
}
// fx, fy(0~1): 지도 칸 안에서 고정할 지점의 위치 비율
function mapZoomBy(wrapEl, factor, fx = 0.5, fy = 0.5) {
    const pz = wrapEl._mapZoomCur?.pz, v = pz && mapZoomView(pz);
    if(!v) return;
    const b = pz.baseViewBox;
    const px = v.x + fx * v.w, py = v.y + fy * v.h;
    pz.zoom = Math.max(1, Math.min(MAP_ZOOM_MAX, (pz.zoom || 1) * factor));
    const w = b.w / pz.zoom, h = b.h / pz.zoom;
    pz.cx = Math.max(b.x, Math.min(b.x + b.w, px - (fx - 0.5) * w));
    pz.cy = Math.max(b.y, Math.min(b.y + b.h, py - (fy - 0.5) * h));
    if(pz.zoom === 1) { pz.cx = null; pz.cy = null; }
    mapZoomApply(wrapEl);
}
function mapZoomReset(wrapEl) {
    const pz = wrapEl._mapZoomCur?.pz;
    if(!pz) return;
    pz.zoom = 1; pz.cx = null; pz.cy = null;
    mapZoomApply(wrapEl);
}
function mapPanBy(wrapEl, dxPx, dyPx) {
    const pz = wrapEl._mapZoomCur?.pz, v = pz && mapZoomView(pz);
    const svg = wrapEl.querySelector(':scope > svg');
    if(!v || !svg) return;
    const r = svg.getBoundingClientRect();
    if(r.width <= 0 || r.height <= 0) return;
    const b = pz.baseViewBox;
    const upp = Math.max(v.w / r.width, v.h / r.height); // 화면 1px이 지도 좌표로 얼마인지 (가운데 맞춤 배치 기준)
    pz.cx = Math.max(b.x, Math.min(b.x + b.w, v.x + v.w / 2 - dxPx * upp));
    pz.cy = Math.max(b.y, Math.min(b.y + b.h, v.y + v.h / 2 - dyPx * upp));
    mapZoomApply(wrapEl);
}
function mapZoomAttach(wrapEl, pz, opts) {
    wrapEl._mapZoomCur = { pz, clickable: !!opts.clickable };
    if(getComputedStyle(wrapEl).position === 'static') wrapEl.style.position = 'relative';
    const ctl = document.createElement('div');
    ctl.className = 'map-zoom';
    ctl.title = i18n('sim.union.52');
    HemiGameUI.surface(ctl, `<button data-ic type="button" data-z="in" aria-label="${escapeHtmlText(i18n('sim.union.53'))}">➕</button><span class="map-zoom-level">100%</span>`
        + `<button data-ic type="button" data-z="out" aria-label="${escapeHtmlText(i18n('sim.union.54'))}">➖</button><button data-ic type="button" data-z="reset" aria-label="${escapeHtmlText(i18n('sim.union.55'))}">⟲</button>`);
    ctl.addEventListener('click', e => {
        e.stopPropagation();
        const z = e.target.closest('button')?.dataset.z;
        if(z === 'in') mapZoomBy(wrapEl, 1.4);
        else if(z === 'out') mapZoomBy(wrapEl, 1 / 1.4);
        else if(z === 'reset') mapZoomReset(wrapEl);
    });
    ctl.addEventListener('mousedown', e => e.stopPropagation());
    wrapEl.appendChild(ctl);
    mapZoomApply(wrapEl);
    if(wrapEl._mapZoomBound) return;
    wrapEl._mapZoomBound = true;
    wrapEl.addEventListener('wheel', e => {
        if(!e.shiftKey && !e.ctrlKey) return; // 그냥 스크롤은 화면 스크롤 그대로
        if(!wrapEl._mapZoomCur?.pz.baseViewBox) return;
        e.preventDefault();
        const r = wrapEl.getBoundingClientRect();
        mapZoomBy(wrapEl, (e.deltaY || e.deltaX) < 0 ? 1.15 : 1 / 1.15, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    }, { passive: false });
    let drag = null, suppressClick = false;
    wrapEl.addEventListener('mousedown', e => {
        const cur = wrapEl._mapZoomCur;
        if(!cur?.pz.baseViewBox) return;
        // 휠클릭은 언제나, 왼쪽 버튼은 지역구를 누르지 않는 지도를 확대했을 때만 이동
        const left = e.button === 0 && !cur.clickable && (cur.pz.zoom || 1) > 1.001;
        if(e.button !== 1 && !left) return;
        e.preventDefault(); // 휠클릭 자동 스크롤 막기
        drag = { x: e.clientX, y: e.clientY, button: e.button, moved: false };
        wrapEl.classList.add('map-dragging');
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
    });
    // 창(window)에는 끄는 동안만 등록한다 — 지도 칸은 다시 그릴 때마다 새로 만들어져서, 늘 등록해 두면
    // 버린 지도가 모두 메모리에 남았다 (성향을 수십 번 고치면 몇 GB가 되어 화면이 까맣게 꺼짐)
    const onMove = e => {
        if(!drag) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if(dx || dy) drag.moved = true;
        drag.x = e.clientX; drag.y = e.clientY;
        mapPanBy(wrapEl, dx, dy);
    };
    const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        if(!drag) return;
        // 왼쪽 버튼으로 끌어 옮긴 직후의 클릭은 지역구 선택 · 바탕 클릭으로 치지 않는다 (클릭은 mouseup 바로 뒤에 온다)
        if(drag.button === 0 && drag.moved) { suppressClick = true; setTimeout(() => { suppressClick = false; }, 0); }
        drag = null;
        wrapEl.classList.remove('map-dragging');
    };
    wrapEl.addEventListener('click', e => { if(suppressClick) { suppressClick = false; e.stopPropagation(); e.preventDefault(); } }, true);
}

// 지역구 지도(SVG) 편집 화면의 팬/줌 상태 (확대 · 이동은 모든 지도 공용 mapZoomAttach가 처리).
// cx/cy는 뷰박스 좌표계 기준 현재 보기의 중심점(null=기본 위치=전체 보기)
viewState.districtSvgView = { zoom: 1, cx: null, cy: null, baseViewBox: null };

function districtSvgResetView() {
    viewState.districtSvgView.zoom = 1;
    viewState.districtSvgView.cx = null;
    viewState.districtSvgView.cy = null;
    districtRenderMap();
}

// 지역구 맵 패널을 지역구 시스템 전체 방식(육각형/SVG)에 맞춰 다시 그림 — 지역구 편집 관련 갱신은 모두 이 함수를 거친다
function districtRenderMap() {
    const cvs = document.getElementById('districtCanvas');
    const svgWrap = document.getElementById('districtSvgWrap');
    if(!cvs || !svgWrap) return;
    const isSvg = simState.districtMapMode === 'svg';
    cvs.style.display = isSvg ? 'none' : '';
    svgWrap.style.display = isSvg ? '' : 'none';
    const zoomControls = document.getElementById('districtZoomControls');
    if(zoomControls) zoomControls.style.display = isSvg ? 'none' : '';
    const svgViewControls = document.getElementById('districtSvgViewControls');
    if(svgViewControls) svgViewControls.style.display = isSvg ? 'inline-flex' : 'none';
    const svgViewHint = document.getElementById('districtSvgViewHint');
    if(svgViewHint) svgViewHint.style.display = isSvg ? '' : 'none';
    if(isSvg) {
        if(drawMapLater('districtSvgWrap')) return;
        // SVG 지역구는 도형이 파일에서 이미 정해져 있으므로 추가/제거 모드가 없고, 클릭하면 항상 편집 패널이 열림
        renderDistrictSvgInto(svgWrap, {
            chamber: viewState.districtChamber,
            clickable: true,
            getFill: key => key === viewState.selectedDistrictKey ? 'rgba(255,215,0,0.25)' : 'transparent',
            title: key => (simState.districtNames.house[key] || key) + (simState.districtPopulation.house[key] != null ? (" " + i18n('sim.union.56', { key: simState.districtPopulation.house[key].toLocaleString() })) : ''),
            onClickKey: key => {
                viewState.selectedDistrictKey = key;
                districtRenderNamePanel();
                districtRenderMap();
            },
            onClickBackground: () => { if(viewState.selectedDistrictKey) clearSelectedDistrict(); },
            panZoom: viewState.districtSvgView
        });
        const cntEl = document.getElementById('districtCount');
        if(cntEl) cntEl.textContent = i18n('sim.union.57', { shapes: districtSvgMapFor(viewState.districtChamber)?.shapes?.length||0 });
    } else {
        districtDrawCanvas();
    }
}

function districtSetChamber(ch) {
    viewState.districtChamber = ch;
    const hBtn = document.getElementById('districtChamberHouseBtn');
    const sBtn = document.getElementById('districtChamberSenateBtn');
    const tBtn = document.getElementById('districtChamberThirdBtn');
    const neon = getComputedStyle(document.documentElement).getPropertyValue('--tno-neon').trim()||'#00ffff';
    if(hBtn) {
        hBtn.style.background   = ch==='house' ? '#0a1a2a' : 'transparent';
        hBtn.style.color        = ch==='house' ? neon : '#335533';
        hBtn.style.borderColor  = ch==='house' ? neon : '#335533';
    }
    if(sBtn) {
        sBtn.style.background   = ch==='senate' ? '#1a1200' : 'transparent';
        sBtn.style.color        = ch==='senate' ? 'var(--tno-gold)' : '#664400';
        sBtn.style.borderColor  = ch==='senate' ? 'var(--tno-gold)' : '#664400';
    }
    if(tBtn) {
        tBtn.style.background   = ch==='third' ? '#1a0022' : 'transparent';
        tBtn.style.color        = ch==='third' ? '#cc33ff' : '#6a0080';
        tBtn.style.borderColor  = ch==='third' ? '#cc33ff' : '#6a0080';
    }
    viewState.selectedDistrictKey = null;
    const namePanel = document.getElementById('districtNamePanel');
    if(namePanel) namePanel.style.display = 'none';
    districtUpdateModeUI();
    districtRenderMap();
}

// "구 지역구"/"뉴 지역구" 탭의 표시를 지역구 시스템 전체 방식(육각형/SVG)에 맞춰 동기화
function districtUpdateModeUI() {
    const isSvg = simState.districtMapMode === 'svg';
    const hexUI = document.getElementById('districtHexEditUI');
    const svgUI = document.getElementById('districtSvgEditUI');
    if(hexUI) hexUI.style.display = isSvg ? 'none' : '';
    if(svgUI) svgUI.style.display = isSvg ? '' : 'none';
    // 지도(SVG) 방식에서도 원이 둘 이상이면 원을 골라 그 원이 쓸 지도(하원과 공유 · 따로)를 정한다
    const multi = chamberList().length > 1;
    if(isSvg && !chamberList().includes(viewState.districtChamber)) viewState.districtChamber = 'house';
    const chamberSelectRow = document.getElementById('districtChamberSelectRow');
    if(chamberSelectRow) chamberSelectRow.style.display = (!isSvg || multi) ? 'flex' : 'none';
    const shareRow = document.getElementById('districtMapShareRow');
    if(shareRow) {
        const showShare = isSvg && viewState.districtChamber !== 'house';
        shareRow.style.display = showShare ? '' : 'none';
        if(showShare) {
            const sharedBtn = document.getElementById('districtMapShareBtnShared');
            if(sharedBtn) sharedBtn.textContent = i18n('sim.union.58', { house: chamberDisplayName('house') });
            const split = !!simState.districtSvgSplit[viewState.districtChamber];
            document.getElementById('districtMapShareBtnShared')?.classList.toggle('active', !split);
            document.getElementById('districtMapShareBtnSplit')?.classList.toggle('active', split);
        }
    }
    const districtSvgMap = districtSvgMapFor(viewState.districtChamber); // 아래 표시는 지금 고른 원이 쓰는 지도 기준


    const info = document.getElementById('districtSvgInfo');
    const fileName = document.getElementById('districtSvgFileName');
    const shapeCount = document.getElementById('districtSvgShapeCount');
    const strokeInput = document.getElementById('districtSvgStrokeColorInput');
    const strokeHexInput = document.getElementById('districtSvgStrokeColorHexInput');
    const abbrStrokeInput = document.getElementById('districtSvgAbbrStrokeColorInput');
    const abbrStrokeHexInput = document.getElementById('districtSvgAbbrStrokeColorHexInput');
    if(info) info.style.display = districtSvgMap ? '' : 'none';
    if(fileName) fileName.textContent = districtSvgMap ? i18n('sim.union.59') : i18n('sim.contentTerritory.21');
    if(shapeCount) shapeCount.textContent = districtSvgMap ? String(districtSvgMap.shapes.length) : '0';
    if(districtSvgMap) {
        const color = districtSvgEffectiveStroke(districtSvgMap);
        const locked = districtStrokeLocked();
        if(strokeInput) { strokeInput.value = color.toLowerCase(); strokeInput.disabled = locked; }
        if(strokeHexInput) { strokeHexInput.value = color.toUpperCase(); strokeHexInput.disabled = locked; }
        const syncBtn = document.getElementById('districtSvgStrokeSyncBtn');
        if(syncBtn) syncBtn.style.display = locked ? 'none' : '';
        const abbrColor = districtSvgEffectiveAbbrStroke(districtSvgMap);
        if(abbrStrokeInput) abbrStrokeInput.value = abbrColor.toLowerCase();
        if(abbrStrokeHexInput) abbrStrokeHexInput.value = abbrColor.toUpperCase();
        // 직접 지정 / 테마 색 비례 — 비례면 지금 비율을 옆에 보여 줌
        [['stroke', districtSvgMap.strokeMode, districtSvgMap.strokeRel], ['abbr', districtSvgMap.abbrStrokeMode, districtSvgMap.abbrStrokeRel]].forEach(([which, mode, rel]) => {
            const id = which === 'abbr' ? 'districtSvgAbbrStroke' : 'districtSvgStroke';
            const sel = document.getElementById(id + 'ModeSel');
            const relEl = document.getElementById(id + 'RelText');
            const isTheme = mode === 'theme' && !!rel;
            if(sel) sel.value = isTheme ? 'theme' : 'custom';
            if(relEl) { relEl.textContent = isTheme ? districtStrokeRelText(rel) : ''; relEl.style.display = isTheme ? '' : 'none'; }
        });
    }
}

// 맵 메이커(map.html)가 내보낸 .jsx 텍스트에서 도형 정보와 viewBox를 추출
function parseDistrictJsx(text) {
    const vbMatch = text.match(/\/\/\s*VIEWBOX:\s*(.+)/);
    const viewBox = vbMatch ? vbMatch[1].trim() : '0 0 100 100';
    const shapes = [];
    const usedKeys = new Set();
    const compRe = /export const (\w+)\s*=\s*\([^)]*\)\s*=>\s*\(\s*<(\w+)\s*([^>]*?)\/?>\s*\)/g;
    let m;
    while((m = compRe.exec(text))) {
        const [, name, tag, attrStr] = m;
        const attrs = {};
        let dataKey = null;
        const attrRe = /([a-zA-Z0-9_-]+)="([^"]*)"/g;
        let am;
        while((am = attrRe.exec(attrStr))) {
            const [, k, v] = am;
            const decoded = v.replace(/&quot;/g, '"');
            if(k === 'data-key') dataKey = decoded;
            else if(['d','points','cx','cy','r','x','y','width','height','rx','ry','transform'].includes(k)) attrs[k] = decoded;
        }
        // data-key(원본 지역구 이름, 한글 등 포함)가 있으면 우선 사용 — 컴포넌트 이름(name)은
        // 한글이면 겹치기 쉬운 JS 식별자라 표시용으로 부적합함. 그래도 서로 겹치면 번호를 붙여 구분
        let key = dataKey || name;
        while(usedKeys.has(key)) key = `${key}_${shapes.length+1}`;
        usedKeys.add(key);
        shapes.push({ key, tag, attrs });
    }
    return { viewBox, shapes };
}
