// ── 당선 정당 직접 지정 — 선거를 돌리지 않고 이 지역구의 의석을 정당에 바로 배정 ──
// 의석 칸마다 정당을 고르면 정당 의석 수(의석 · 원 구성)도 바뀐 만큼 함께 늘거나 줄고, 지역구 의원 · 지도 색 · 숫자 박스에 반영된다
function districtSeatList(ch, key) {
    return districtSeatListFrom(districtEffectiveBreakdown(ch)[key] || {});
}
function districtManualSeatsHtml(key, chambers, chLabel) {
    const opts = (sel) => (
        <>
            {HemiGameUI.content(<option value={''}>{i18n('sim.district.24')}</option>)}
            {HemiGameUI.content(
                livingParties([sel]).map((p) => (
                    <option
                        {...HemiGameUI.fields('option', {
                            value: p.id,
                            ...HemiGameUI.props(String(p.id) === String(sel) ? 'selected' : ''),
                        })}
                    >
                        {p.name}
                    </option>
                ))
            )}
        </>
    );
    return (
        <>
            {'\n                '}
            <div
                className={'dist-manual'}
                style={HemiGameUI.style(
                    'margin-bottom:10px;padding:8px;background:#0a0c10;border:1px solid #222;'
                )}
            >
                {'\n                    '}
                <div style={HemiGameUI.style('color:#888;font-size:0.75rem;margin-bottom:6px;')}>
                    {i18n('sim.district.25')}{' '}
                    <span style={HemiGameUI.style('color:#555;')}>{i18n('sim.district.26')}</span>
                </div>
                {'\n                    '}
                {chambers.map((ch) => {
                    const n = simState.districtSeatCounts[key]?.[ch] || 0;
                    const cur = districtSeatList(ch, key);
                    return (
                        <>
                            {'\n                            '}
                            <div style={HemiGameUI.style('margin-bottom:6px;')}>
                                {'\n                                '}
                                <div style={HemiGameUI.style('font-size:0.72rem;color:#666;margin-bottom:3px;')}>
                                    {chLabel[ch]}
                                    {' ('}
                                    {HemiGameUI.content(n)}
                                    {i18n('sim.bill.46')}
                                </div>
                                {'\n                                '}
                                <div
                                    style={HemiGameUI.style(
                                        'display:grid;grid-template-columns:repeat(' +
                                            Math.min(n, 2) +
                                            ',1fr);gap:4px;'
                                    )}
                                >
                                    {'\n                                    '}
                                    {HemiGameUI.joinViews(
                                        Array.from({ length: n }, (_, i) => (
                                            <>
                                                {'\n                                        '}
                                                <select
                                                    {...HemiGameUI.fields('select', {
                                                        ...HemiGameUI.props(
                                                            HemiGameUI.bindControl('change', (field) =>
                                                                districtManualSetSeat(key, ch, i, field.value)
                                                            )
                                                        ),
                                                        style: 'width:100%;min-width:0;background:#000;border:1px solid #333;color:var(--tno-text);font-family:inherit;font-size:0.8rem;padding:4px;',
                                                    })}
                                                >
                                                    {opts(cur[i])}
                                                </select>
                                                {'\n                                    '}
                                            </>
                                        )),
                                        ''
                                    )}
                                    {'\n                                '}
                                </div>
                                {'\n                            '}
                            </div>
                        </>
                    );
                })}
                {'\n                '}
            </div>
        </>
    );
}
function districtManualSetSeat(key, ch, idx, pid) {
    const n = simState.districtSeatCounts[key]?.[ch] || 0;
    const list = districtSeatList(ch, key);
    while (list.length < n) list.push('');
    list[idx] = pid || '';
    const next = {};
    list.slice(0, n).forEach((id) => {
        if (id) next[id] = (next[id] || 0) + 1;
    });
    districtApplyManualResult(ch, key, next);
}
function districtApplyManualResult(ch, key, next) {
    const results = { ...districtEffectiveBreakdown(ch) };
    const prev = results[key] || {};
    const seatKey = seatKeyFor(ch),
        inKey = inKeyFor(ch);
    new Set([...Object.keys(prev), ...Object.keys(next)]).forEach((pid) => {
        const party = simState.parties.find((p) => String(p.id) === String(pid));
        if (!party) return;
        const delta = (next[pid] || 0) - (prev[pid] || 0);
        if (!delta) return;
        party[seatKey] = Math.max(0, (party[seatKey] || 0) + delta);
        if (delta > 0) party[inKey] = true;
    });
    if (Object.keys(next).length) results[key] = next;
    else delete results[key];
    simState.districtSeatResults[ch] = results;
    // 지역구 의원은 의석 하나에 한 명씩 — 같은 정당이 지키는 자리의 이름 · 사진은 그대로 둔다
    districtSetSeatMembers(ch, key, districtSeatListFrom(next), true);
    simulate();
    refreshUI();
    districtRenderNamePanel();
    renderDistrictListPanel();
    districtRedrawAllMaps();
}

// 지역구/성향 탭이 공유하는 선택 상태(selectedDistrictKey)를 해제 — 양쪽 탭에 모두 반영
function clearSelectedDistrict() {
    viewState.selectedDistrictKey = null;
    districtRenderNamePanel();
    districtRenderMap();
    if (simState.districtMapMode === 'svg') tendencyRenderMaps();
}

function districtSetName(name) {
    if (!viewState.selectedDistrictKey) return;
    if (name.trim())
        simState.districtNames[viewState.districtChamber][viewState.selectedDistrictKey] = name.trim();
    else delete simState.districtNames[viewState.districtChamber][viewState.selectedDistrictKey];
    renderDistrictListPanel();
}

// ── 지역구 목록 패널 (하원/상원/삼원 3차 탭 + 드래그 정렬) ──
viewState.districtListInnerTab = 'house';
function switchDistrictListInnerTab(ch) {
    viewState.districtListInnerTab = ch;
    ['house', 'senate', 'third'].forEach((c) => {
        document
            .getElementById('innerTabDistList' + c.charAt(0).toUpperCase() + c.slice(1))
            ?.classList.toggle('active', c === ch);
    });
    renderDistrictListPanel();
}

function renderDistrictListPanel() {
    const container = document.getElementById('districtListPanel');
    if (!container || drawMapLater('districtListPanel')) return;
    HemiGameUI.clearView(container);

    const chambers = chamberList();
    ['house', 'senate', 'third'].forEach((c) => {
        const btn = document.getElementById('innerTabDistList' + c.charAt(0).toUpperCase() + c.slice(1));
        if (btn) btn.style.display = chambers.includes(c) ? '' : 'none';
    });
    if (!chambers.includes(viewState.districtListInnerTab))
        viewState.districtListInnerTab = chambers[0] || 'house';
    ['house', 'senate', 'third'].forEach((c) => {
        document
            .getElementById('innerTabDistList' + c.charAt(0).toUpperCase() + c.slice(1))
            ?.classList.toggle('active', c === viewState.districtListInnerTab);
    });

    const ch = viewState.districtListInnerTab;
    const keys = districtSortedKeys(ch);

    if (keys.length === 0) {
        HemiGameUI.emptyNotice(container, i18n('sim.district.27'));
        return;
    }

    const totalPop = keys.reduce((sum, k) => sum + (simState.districtPopulation[ch][k] || 0), 0);
    if (totalPop > 0) {
        const sumEl = document.createElement('div');
        sumEl.style.cssText = 'color:#666;font-size:0.75rem;text-align:right;margin-bottom:5px;';
        sumEl.textContent = i18n('sim.district.28', { totalPop: totalPop.toLocaleString() });
        container.appendChild(sumEl);
    }

    keys.forEach((key) => {
        const div = document.createElement('div');
        div.className = 'drag-card-district';
        div.style.cssText =
            'display:flex;align-items:center;gap:6px;padding:6px 8px;background:#0a0c10;border:1px solid #222;margin-bottom:5px;';
        const name = simState.districtNames[ch][key] || '';
        HemiGameUI.surface(
            div,
            <>
                {'\n                    '}
                <span className={'drag-handle'}>⋮⋮</span>
                {'\n                    '}
                <span
                    style={HemiGameUI.style(
                        'color:#555;font-size:0.75rem;flex-shrink:0;width:56px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;'
                    )}
                    title={districtShapeLabel(key)}
                >
                    {districtShapeLabel(key)}
                </span>
                {'\n                    '}
                <input
                    {...HemiGameUI.fields('input', {
                        type: 'text',
                        value: name,
                        placeholder: escapeHtmlText(i18n('sim.core.7')),
                        style: 'flex:1;min-width:0;background:#000;border:1px solid #2a2a2a;color:#ddd;font-family:inherit;font-size:0.85rem;padding:4px 6px;',
                        ...HemiGameUI.props(
                            HemiGameUI.bindControl('change', (field) => districtSetNameByKey(ch, key, field.value))
                        ),
                    })}
                />
                {'\n                    '}
                <input
                    {...HemiGameUI.fields('input', {
                        type: 'number',
                        min: '0',
                        step: '1',
                        value: simState.districtPopulation[ch][key] ?? '',
                        placeholder: escapeHtmlText(i18n('sim.district.29')),
                        title: escapeHtmlText(i18n('sim.district.29')),
                        style: 'width:96px;flex-shrink:0;background:#000;border:1px solid #2a2a2a;color:#aaa;font-family:inherit;font-size:0.8rem;padding:4px 6px;text-align:right;',
                        'data-ch': escapeHtmlText(ch),
                        'data-key': escapeHtmlText(key),
                        ...HemiGameUI.props(
                            HemiGameUI.bindControl('change', (field) =>
                                districtSetPopulation(ch, key, field.value)
                            )
                        ),
                    })}
                />
                {'\n                '}
            </>
        );
        container.appendChild(div);
        startDragReorder(
            div.querySelector('.drag-handle'),
            'districtListPanel',
            '.drag-card-district',
            simState.districtOrder[ch],
            renderDistrictListPanel
        );
    });
}

// 지역구 인구 — 비우면 삭제. SVG 지역구는 이름처럼 세 원이 한 도형을 공유하므로 세 원에 함께 저장
function districtSetPopulation(ch, key, value) {
    const n = Math.max(0, Math.floor(Number(String(value).replace(/,/g, ''))));
    const chs = simState.districtMapMode === 'svg' ? ['house', 'senate', 'third'] : [ch];
    chs.forEach((c) => {
        if (String(value).trim() === '' || !isFinite(n)) delete simState.districtPopulation[c][key];
        else simState.districtPopulation[c][key] = n;
    });
    renderDistrictListPanel();
    if (key === viewState.selectedDistrictKey) districtRenderNamePanel();
}

function districtPopulationInputHtml(ch, key, extraStyle) {
    return (
        <div style={HemiGameUI.style('display:flex;align-items:center;gap:6px;' + (extraStyle || ''))}>
            {'\n                    '}
            <span style={HemiGameUI.style('color:#666;font-size:0.75rem;flex-shrink:0;')}>
                {i18n('sim.district.29')}
            </span>
            {'\n                    '}
            <input
                {...HemiGameUI.fields('input', {
                    type: 'number',
                    min: '0',
                    step: '1',
                    placeholder: escapeHtmlText(i18n('sim.district.30')),
                    value: simState.districtPopulation[ch]?.[key] ?? '',
                    style: 'flex:1;min-width:0;box-sizing:border-box;background:#000;border:1px solid #333;color:var(--tno-text);font-family:inherit;font-size:0.85rem;padding:6px;',
                    'data-ch': escapeHtmlText(ch),
                    'data-key': escapeHtmlText(key),
                    ...HemiGameUI.props(
                        HemiGameUI.bindControl('change', (field) => districtSetPopulation(ch, key, field.value))
                    ),
                })}
            />
            {'\n                '}
        </div>
    );
}

function districtSetNameByKey(ch, key, name) {
    if (name.trim()) simState.districtNames[ch][key] = name.trim();
    else delete simState.districtNames[ch][key];
    if (ch === viewState.districtChamber && key === viewState.selectedDistrictKey) districtRenderNamePanel();
    districtRenderMap();
}

// 좌표가 어느 의원실 소속인지 찾아 이름(또는 빈 문자열) 반환, 활성 지역구가 아니면 null
function districtNameFor(key) {
    for (const ch of ['house', 'senate', 'third']) {
        if (simState.districtGrid[ch][key]) return simState.districtNames[ch][key] || '';
    }
    return null;
}

function districtHexCorners(cx, cy, size) {
    return Array.from({ length: 6 }, (_, i) => {
        const a = (Math.PI / 180) * (60 * i); // flat-top: 0°부터 시작
        return [cx + size * Math.cos(a), cy + size * Math.sin(a)];
    });
}

function districtAxialToPixel(q, r, size, panX, panY) {
    // flat-top axial → pixel
    const x = size * ((3 / 2) * q) + panX;
    const y = size * ((Math.sqrt(3) / 2) * q + Math.sqrt(3) * r) + panY;
    return [x, y];
}

function districtPixelToAxial(px, py, size, panX, panY) {
    // flat-top pixel → axial
    const x = (px - panX) / size;
    const y = (py - panY) / size;
    const q = (2 / 3) * x;
    const r = (-1 / 3) * x + (Math.sqrt(3) / 3) * y;
    return districtHexRound(q, r);
}

function districtHexRound(q, r) {
    const s = -q - r;
    let rq = Math.round(q),
        rr = Math.round(r),
        rs = Math.round(s);
    const dq = Math.abs(rq - q),
        dr = Math.abs(rr - r),
        ds = Math.abs(rs - s);
    if (dq > dr && dq > ds) rq = -rr - rs;
    else if (dr > ds) rr = -rq - rs;
    return [rq, rr];
}

function districtDrawCanvas() {
    const cvs = document.getElementById('districtCanvas');
    if (!cvs) return;
    const w = cvs.offsetWidth || cvs.parentElement?.offsetWidth || 500;
    const h = cvs.offsetHeight || cvs.parentElement?.offsetHeight || 400;
    if (w < 10 || h < 10) return;
    cvs.width = w;
    cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.clearRect(0, 0, cvs.width, cvs.height);

    const size = HEX_SIZE * viewState.districtView.zoom;
    const { panX, panY } = viewState.districtView;
    const neonColor =
        getComputedStyle(document.documentElement).getPropertyValue('--tno-neon').trim() || '#00ffff';

    // 화면 네 모서리의 axial 좌표를 모두 구해서 그리드 범위 결정
    const corners4 = [
        districtPixelToAxial(0, 0, size, panX, panY),
        districtPixelToAxial(cvs.width, 0, size, panX, panY),
        districtPixelToAxial(0, cvs.height, size, panX, panY),
        districtPixelToAxial(cvs.width, cvs.height, size, panX, panY),
    ];
    const qs = corners4.map((c) => c[0]);
    const rs = corners4.map((c) => c[1]);
    const minQ = Math.min(...qs) - 2;
    const maxQ = Math.max(...qs) + 2;
    const minR = Math.min(...rs) - 2;
    const maxR = Math.max(...rs) + 2;

    for (let r = minR; r <= maxR; r++) {
        for (let q = minQ; q <= maxQ; q++) {
            const [cx, cy] = districtAxialToPixel(q, r, size, panX, panY);
            if (cx < -size * 2 || cx > cvs.width + size * 2 || cy < -size * 2 || cy > cvs.height + size * 2)
                continue;

            const key = `${q},${r}`;
            const activeHouse = !!simState.districtGrid.house[key];
            const activeSenate = !!simState.districtGrid.senate[key];
            const activeThird = !!simState.districtGrid.third[key];
            const active = activeHouse || activeSenate || activeThird;
            const corners = districtHexCorners(cx, cy, size * 0.95);

            ctx.beginPath();
            ctx.moveTo(...corners[0]);
            corners.slice(1).forEach((c) => ctx.lineTo(...c));
            ctx.closePath();
            ctx.fillStyle = activeHouse
                ? '#0a2020'
                : activeSenate
                  ? '#1a1500'
                  : activeThird
                    ? '#1a0022'
                    : '#0a0c10';
            ctx.fill();

            if (activeHouse) {
                ctx.strokeStyle = neonColor;
                ctx.lineWidth = 2;
                ctx.shadowColor = neonColor;
                ctx.shadowBlur = 6;
                ctx.stroke();
                ctx.shadowBlur = 0;
            } else if (activeSenate) {
                ctx.strokeStyle = '#ffd700';
                ctx.lineWidth = 2;
                ctx.shadowColor = '#ffd700';
                ctx.shadowBlur = 6;
                ctx.stroke();
                ctx.shadowBlur = 0;
            } else if (activeThird) {
                ctx.strokeStyle = '#cc33ff';
                ctx.lineWidth = 2;
                ctx.shadowColor = '#cc33ff';
                ctx.shadowBlur = 6;
                ctx.stroke();
                ctx.shadowBlur = 0;
            } else {
                ctx.strokeStyle = tc('#1a1d22', '--m-border');
                ctx.lineWidth = 0.8;
                ctx.stroke();
            }
        }
    }

    const cntH = Object.keys(simState.districtGrid.house).length;
    const cntS = Object.keys(simState.districtGrid.senate).length;
    const cntT = Object.keys(simState.districtGrid.third).length;
    const isBi = hasSenateChamber();
    const isTri = hasThirdChamber();
    const el = document.getElementById('districtCount');
    if (el) {
        let txt = i18n('sim.district.31', { cntH });
        if (isBi) txt += ' ' + i18n('sim.district.32', { cntS });
        if (isTri) txt += ' ' + i18n('sim.district.33', { cntT });
        el.textContent = txt;
    }
}

function districtFitView() {
    if (simState.districtMapMode === 'svg') return; // SVG는 뷰포트에 맞춰 자동으로 표시됨
    const cvs = document.getElementById('districtCanvas');
    if (!cvs) return;
    const allKeys = [
        ...new Set([...Object.keys(simState.districtGrid.house), ...Object.keys(simState.districtGrid.senate)]),
    ];
    if (allKeys.length === 0) return; // 활성 칸 없으면 그대로

    const w = cvs.offsetWidth || 500;
    const h = cvs.offsetHeight || 400;

    // 활성 칸의 axial bounding box
    let minQ = Infinity,
        maxQ = -Infinity,
        minR = Infinity,
        maxR = -Infinity;
    allKeys.forEach((k) => {
        const [q, r] = k.split(',').map(Number);
        if (q < minQ) minQ = q;
        if (q > maxQ) maxQ = q;
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
    });

    // padding: 활성 칸 주변 2칸 여백
    const PAD = 2;
    minQ -= PAD;
    maxQ += PAD;
    minR -= PAD;
    maxR += PAD;

    // 이 범위가 캔버스에 딱 맞는 size 계산 (flat-top)
    const spanX = (maxQ - minQ + 1) * 1.5 + 0.5;
    const spanY = (maxR - minR + 1) * Math.sqrt(3) + Math.sqrt(3) / 2;
    const sizeByW = w / spanX;
    const sizeByH = h / spanY;
    const newSize = Math.min(sizeByW, sizeByH, HEX_SIZE * 3); // 너무 크지 않게 캡

    // 중심 axial 좌표 → 화면 중앙에 맞추기
    const cq = (minQ + maxQ) / 2;
    const cr = (minR + maxR) / 2;
    const [px, py] = [newSize * ((3 / 2) * cq), newSize * ((Math.sqrt(3) / 2) * cq + Math.sqrt(3) * cr)];
    viewState.districtView.zoom = newSize / HEX_SIZE;
    viewState.districtView.panX = w / 2 - px;
    viewState.districtView.panY = h / 2 - py;
    districtDrawCanvas();
}

function districtZoom(factor) {
    if (simState.districtMapMode === 'svg') return;
    const cvs = document.getElementById('districtCanvas');
    if (!cvs) return;
    const cx = viewState.districtView.panX,
        cy = viewState.districtView.panY;
    viewState.districtView.panX = cx + (viewState.districtView.panX - cx) * factor;
    viewState.districtView.panY = cy + (viewState.districtView.panY - cy) * factor;
    viewState.districtView.zoom = Math.max(0.3, Math.min(5, viewState.districtView.zoom * factor));
    districtDrawCanvas();
}

function districtResetView() {
    if (simState.districtMapMode === 'svg') return;
    const cvs = document.getElementById('districtCanvas');
    if (!cvs) return;
    const w = cvs.offsetWidth || 500;
    const h = cvs.offsetHeight || 400;
    viewState.districtView = { zoom: 1, panX: w / 2, panY: h / 2 };
    districtDrawCanvas();
}

function districtClearAll() {
    if (simState.districtMapMode === 'svg') {
        // SVG 지도의 도형 자체는 업로드된 파일에서 오므로 유지하고, 이름만 초기화 (세 원 공유이므로 전부 초기화)
        const hasAnyName = ['house', 'senate', 'third'].some(
            (ch) => Object.keys(simState.districtNames[ch] || {}).length > 0
        );
        if (!hasAnyName) return;
        showCustomConfirm(i18n('sim.district.34'), () => {
            ['house', 'senate', 'third'].forEach((ch) => {
                simState.districtNames[ch] = {};
            });
            viewState.selectedDistrictKey = null;
            const namePanel = document.getElementById('districtNamePanel');
            if (namePanel) namePanel.style.display = 'none';
            districtRenderMap();
            renderDistrictListPanel();
        });
        return;
    }
    simState.districtGrid[viewState.districtChamber] = {};
    simState.districtNames[viewState.districtChamber] = {};
    simState.districtPopulation[viewState.districtChamber] = {};
    simState.districtOrder[viewState.districtChamber] = [];
    viewState.selectedDistrictKey = null;
    const namePanel = document.getElementById('districtNamePanel');
    if (namePanel) namePanel.style.display = 'none';
    districtRenderMap();
    renderDistrictListPanel();
}

function districtInitCanvas() {
    const cvs = document.getElementById('districtCanvas');
    if (!cvs) return;

    if (simState.districtMapMode === 'svg') {
        districtRenderMap();
        return;
    }

    // 실제 너비 확보 (탭이 숨겨졌다 열려도 올바르게)
    let w = cvs.offsetWidth || cvs.parentElement?.offsetWidth || 500;
    const h = cvs.offsetHeight || cvs.parentElement?.offsetHeight || 400;

    if (viewState.districtView.panX === 0) {
        viewState.districtView.panX = w / 2;
        viewState.districtView.panY = h / 2;
        // 활성 칸 있으면 자동으로 맞추기
        const allKeys = [
            ...Object.keys(simState.districtGrid.house),
            ...Object.keys(simState.districtGrid.senate),
        ];
        if (allKeys.length > 0) {
            setTimeout(() => districtFitView(), 0);
        }
    }

    // 이벤트는 한 번만 바인딩
    if (!cvs._districtInited) {
        cvs._districtInited = true;
        let isMiddle = false,
            isPainting = false;
        let lastX = 0,
            lastY = 0;

        cvs.addEventListener('mousedown', (e) => {
            if (e.button === 1) {
                isMiddle = true;
                lastX = e.offsetX;
                lastY = e.offsetY;
                e.preventDefault();
                return;
            }
            if (e.button === 0) {
                if (viewState.districtMode === 'none') {
                    // 선택 해제 모드: 좌클릭 드래그로 이동만 가능
                    isMiddle = true;
                    lastX = e.offsetX;
                    lastY = e.offsetY;
                    return;
                }
                const size = HEX_SIZE * viewState.districtView.zoom;
                const [q, r] = districtPixelToAxial(
                    e.offsetX,
                    e.offsetY,
                    size,
                    viewState.districtView.panX,
                    viewState.districtView.panY
                );
                const key = `${q},${r}`;
                if (viewState.districtMode === 'name') {
                    // 이름 모드: 클릭으로 칸 선택 (드래그 아님)
                    if (simState.districtGrid[viewState.districtChamber][key]) {
                        viewState.selectedDistrictKey = key;
                        districtRenderNamePanel();
                        districtDrawCanvas();
                    }
                    return;
                }
                isPainting = true;
                const others = ['house', 'senate', 'third'].filter((c) => c !== viewState.districtChamber);
                if (viewState.districtMode === 'add') {
                    // 다른 의원실에 이미 있으면 추가 불가
                    if (!others.some((o) => simState.districtGrid[o][key])) {
                        simState.districtGrid[viewState.districtChamber][key] = true;
                        districtOrderSync(viewState.districtChamber);
                    }
                } else {
                    delete simState.districtGrid[viewState.districtChamber][key];
                    if (viewState.selectedDistrictKey === key) viewState.selectedDistrictKey = null;
                    districtOrderSync(viewState.districtChamber);
                }
                districtDrawCanvas();
            }
        });
        cvs.addEventListener('mousemove', (e) => {
            if (isMiddle) {
                viewState.districtView.panX += e.offsetX - lastX;
                viewState.districtView.panY += e.offsetY - lastY;
                lastX = e.offsetX;
                lastY = e.offsetY;
                districtDrawCanvas();
                return;
            }
            if (isPainting && viewState.districtMode !== 'none' && viewState.districtMode !== 'name') {
                const size = HEX_SIZE * viewState.districtView.zoom;
                const [q, r] = districtPixelToAxial(
                    e.offsetX,
                    e.offsetY,
                    size,
                    viewState.districtView.panX,
                    viewState.districtView.panY
                );
                const key = `${q},${r}`;
                const others2 = ['house', 'senate', 'third'].filter((c) => c !== viewState.districtChamber);
                if (viewState.districtMode === 'add') {
                    if (!others2.some((o) => simState.districtGrid[o][key])) {
                        simState.districtGrid[viewState.districtChamber][key] = true;
                        districtOrderSync(viewState.districtChamber);
                    }
                } else {
                    delete simState.districtGrid[viewState.districtChamber][key];
                    districtOrderSync(viewState.districtChamber);
                }
                districtDrawCanvas();
                return;
            }
            // 호버 툴팁 (그리기/이동 중이 아닐 때)
            const size = HEX_SIZE * viewState.districtView.zoom;
            const [hq, hr] = districtPixelToAxial(
                e.offsetX,
                e.offsetY,
                size,
                viewState.districtView.panX,
                viewState.districtView.panY
            );
            const hkey = `${hq},${hr}`;
            const tip = document.getElementById('tooltipBox');
            if (tip && simState.districtGrid[viewState.districtChamber][hkey]) {
                const nm = simState.districtNames[viewState.districtChamber][hkey];
                const text =
                    (nm ? nm : `(${hkey})`) + districtMembersTooltipSuffix(viewState.districtChamber, hkey);
                positionTooltip(tip, text, e.clientX, e.clientY);
            } else if (tip) {
                tip.style.display = 'none';
            }
        });
        cvs.addEventListener('mouseup', () => {
            isMiddle = false;
            isPainting = false;
        });
        cvs.addEventListener('mouseleave', () => {
            isMiddle = false;
            isPainting = false;
            document.getElementById('tooltipBox').style.display = 'none';
        });
        cvs.addEventListener(
            'wheel',
            (e) => {
                e.preventDefault();
                const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
                viewState.districtView.panX = e.offsetX + (viewState.districtView.panX - e.offsetX) * factor;
                viewState.districtView.panY = e.offsetY + (viewState.districtView.panY - e.offsetY) * factor;
                viewState.districtView.zoom = Math.max(0.3, Math.min(5, viewState.districtView.zoom * factor));
                districtDrawCanvas();
            },
            { passive: false }
        );
    }

    districtDrawCanvas();
}
