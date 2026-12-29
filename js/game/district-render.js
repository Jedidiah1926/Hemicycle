function districtLabelSpot(el, enclaveEls) {
    const key = shapeKeyOf(el) + (enclaveEls || []).map(o => '&' + shapeKeyOf(o)).join('');
    if(viewState.labelSpots.has(key)) return viewState.labelSpots.get(key);
    const spot = findLabelSpot(el, enclaveEls);
    if(spot) { if(viewState.labelSpots.size > 1500) viewState.labelSpots.clear(); viewState.labelSpots.set(key, spot); } // 안 보여서 못 잰 것은 기억하지 않는다
    return spot;
}
function findLabelSpot(el, enclaveEls) {
    try {
        if(typeof el.isPointInFill !== 'function') return null;
        const lb = el.getBBox();
        if(!lb.width || !lb.height) return null;
        const list = el.transform && el.transform.baseVal;
        const m = list && list.numberOfItems ? list.consolidate().matrix : null;
        const encl = m ? [] : (enclaveEls || []).filter(o => !(o.transform && o.transform.baseVal && o.transform.baseVal.numberOfItems));
        const N = 16, cw = lb.width / N, ch = lb.height / N;
        const inside = [];
        for(let j = 0; j < N; j++) for(let i = 0; i < N; i++) {
            const pt = { x: lb.x + (i + 0.5) * cw, y: lb.y + (j + 0.5) * ch };
            inside.push(el.isPointInFill(pt) && !encl.some(o => o.isPointInFill(pt)) ? 1 : 0);
        }
        if(!inside.some(Boolean)) return null;
        // 칸마다 바깥까지의 거리 (두 번 훑는 체스판 거리) — 가장 먼 칸이 가장 넉넉한 곳
        const d = inside.map(v => v ? 1e9 : 0), at = (i, j) => (i < 0 || j < 0 || i >= N || j >= N) ? 0 : d[j * N + i];
        for(let j = 0; j < N; j++) for(let i = 0; i < N; i++) if(d[j*N+i]) d[j*N+i] = Math.min(d[j*N+i], at(i-1,j)+1, at(i,j-1)+1, at(i-1,j-1)+1, at(i+1,j-1)+1);
        for(let j = N-1; j >= 0; j--) for(let i = N-1; i >= 0; i--) if(d[j*N+i]) d[j*N+i] = Math.min(d[j*N+i], at(i+1,j)+1, at(i,j+1)+1, at(i+1,j+1)+1, at(i-1,j+1)+1);
        let best = -1, bi = 0, bj = 0;
        for(let j = 0; j < N; j++) for(let i = 0; i < N; i++) {
            const v = d[j*N+i] - (Math.abs(i - N/2) + Math.abs(j - N/2)) * 0.01; // 같으면 가운데 쪽
            if(v > best) { best = v; bi = i; bj = j; }
        }
        // 그 칸을 지나는 가로 · 세로로 이어진 안쪽 길이 = 글자가 들어갈 수 있는 폭 · 높이
        let l = bi, r = bi; while(l > 0 && inside[bj*N+l-1]) l--; while(r < N-1 && inside[bj*N+r+1]) r++;
        let t = bj, bo = bj; while(t > 0 && inside[(t-1)*N+bi]) t--; while(bo < N-1 && inside[(bo+1)*N+bi]) bo++;
        let x = lb.x + (l + r + 1) / 2 * cw, y = lb.y + (bj + 0.5) * ch;
        let runW = (r - l + 1) * cw, runH = Math.min((bo - t + 1) * ch, d[bj*N+bi] * 2 * ch);
        if(m) {
            const sx = Math.hypot(m.a, m.b), sy = Math.hypot(m.c, m.d);
            [x, y] = [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
            runW *= sx; runH *= sy;
        }
        return { x, y, runW, runH };
    } catch(e) { return null; }
}
const districtLabelMeasure = (() => { const c = document.createElement('canvas').getContext('2d'); return (text, px, family) => { c.font = `${px}px ${family}`; return c.measureText(text).width; }; })();
const DISTRICT_LABEL_PX = 15; // 화면에서 이름 글자 크기 (의회 › 지역 "약칭 크기"로 배율 조절)
function districtLayoutLabels(svg, items) {
    if(!svg || !svg.isConnected || !items.length) return;
    const rect = svg.getBoundingClientRect();
    const vb = svg.viewBox && svg.viewBox.baseVal;
    if(!rect.width || !rect.height || !vb || !vb.width) return;
    const upp = Math.max(vb.width / rect.width, vb.height / rect.height); // 지도 좌표 1px당
    const px = DISTRICT_LABEL_PX * (typeof viewState.districtLabelScale === 'number' ? viewState.districtLabelScale : 1);
    const fu = px * upp;
    const family = getComputedStyle(svg).fontFamily || 'sans-serif';
    const placed = [];
    items.forEach(it => {
        const w = districtLabelMeasure(it.text, px, family) * upp, h = fu;
        const fits = w <= it.spot.runW * 0.94 && h <= it.spot.runH * 0.8;
        const box = { x1: it.spot.x - w / 2, x2: it.spot.x + w / 2, y1: it.spot.y - h / 2, y2: it.spot.y + h / 2 };
        const pad = fu * 0.2;
        const hit = placed.some(o => box.x1 < o.x2 + pad && box.x2 > o.x1 - pad && box.y1 < o.y2 + pad && box.y2 > o.y1 - pad);
        const show = fits && !hit;
        it.el.setAttribute('font-size', fu);
        it.el.setAttribute('stroke-width', fu * 0.14);
        it.el.style.display = show ? '' : 'none';
        if(show) placed.push(box);
    });
}
// 고른 지역구 위에 겹치는 노란 표시
function districtSelectedOverlay(s, strokeWidth) {
    const overlay = document.createElementNS('http://www.w3.org/2000/svg', s.tag);
    Object.entries(s.attrs||{}).forEach(([k,v]) => overlay.setAttribute(k, v));
    overlay.setAttribute('fill', 'rgba(255,215,0,0.3)');
    overlay.setAttribute('stroke', 'rgba(255,215,0,0.9)');
    overlay.setAttribute('stroke-width', strokeWidth * 1.6 || '2.4');
    overlay.setAttribute('vector-effect', 'non-scaling-stroke');
    overlay.setAttribute('pointer-events', 'none');
    overlay.setAttribute('data-decor', '1');
    overlay.setAttribute('data-selected', '1');
    return overlay;
}
function renderDistrictSvgInto(wrapEl, opts = {}) {
    if(!wrapEl) return;
    const map = districtSvgMapFor(opts.chamber || 'house');
    HemiGameUI.surface(wrapEl, '');
    // 확대 · 축소 상태 — 모든 지도 공용 (opts.noZoom이면 끔). 다시 그려도 같은 지도면 확대한 위치를 그대로 유지
    const pz = opts.noZoom ? null : mapZoomState(wrapEl, opts);
    if(!map || !Array.isArray(map.shapes) || map.shapes.length === 0) {
        HemiGameUI.surface(wrapEl, `<div style="text-align:center;color:#444;font-size:0.85rem;padding:30px 10px;">${escapeHtmlText(i18n('sim.union.51'))}</div>`);
        return;
    }
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', map.viewBox || '0 0 100 100');
    svg.style.width = '100%';
    svg.style.height = '100%';
    svg.style.display = 'block';
    // onClickBackground: 지역구가 아닌 지도 바탕을 누르면 (예: 선택 해제) — 도형 위 클릭은 도형이 먼저 받는다
    if(opts.onClickBackground) svg.addEventListener('click', e => { if(e.target === svg) opts.onClickBackground(); });
    // 정당 동률(경합) 빗금 패턴 등, getFill이 fill="url(#...)"로 참조할 <defs>가 필요할 때 사용
    if(opts.defs) {
        const defsWrap = document.createElementNS(svgNS, 'g');
        defsWrap.innerHTML = opts.defs;
        Array.from(defsWrap.childNodes).forEach(n => svg.appendChild(n));
    }
    const shapeEls = [];
    let selectedOverlayEl = null;
    // innerGlow 바탕: 라이트 모드는 흰 바탕에 옅게, 다크/네온은 어두운 바탕에 옅게 섞는다
    const glowOnLight = document.documentElement.getAttribute('data-theme-mode') === 'light';
    const glowMix = c => glowOnLight ? `color-mix(in srgb, ${c} 38%, #ffffff)` : `color-mix(in srgb, ${c} 22%, #06070a)`;
    // groupOf(key): 같은 묶음(예: 권역)끼리는 지역구 사이 경계선을 지우고 묶음 바깥 테두리만 그린다
    const groups = new Map(); // groupId → { color, shapes: [] }
    map.shapes.forEach(s => {
        const el = document.createElementNS(svgNS, s.tag);
        Object.entries(s.attrs||{}).forEach(([k,v]) => el.setAttribute(k, v));
        const fillColor = (opts.getFill ? opts.getFill(s.key) : null) || 'transparent';
        const groupId = opts.groupOf ? opts.groupOf(s.key) : null;
        if(groupId != null) {
            if(!groups.has(groupId)) groups.set(groupId, { color: fillColor, shapes: [], els: [] });
            groups.get(groupId).shapes.push(s);
            groups.get(groupId).els.push(el);
        }
        // innerGlow: 도형 전체를 단색으로 칠하는 대신, 어두운 바탕 위에 경계 안쪽에서
        // 옅어지는 네온 광원만 보이도록 함 (권역 지도 등에서 사용)
        // ungroupedFill/ungroupedStroke: 묶음에 속하지 않은 칸(예: 권역 미배정)은 빛 효과 없이 단색 + 옅은 경계선으로
        const plainUngrouped = opts.groupOf && groupId == null && opts.ungroupedFill;
        const shownFill = plainUngrouped ? opts.ungroupedFill(s.key)
            : (opts.innerGlow && fillColor !== 'transparent' ? glowMix(fillColor) : fillColor);
        el.setAttribute('fill', shownFill);
        // 묶음에 속한 지역구는 테두리를 채움색과 같게 해 이웃한 같은 묶음 지역구와의 경계선이 보이지 않게 한다
        el.setAttribute('stroke', groupId != null ? shownFill : (plainUngrouped && opts.ungroupedStroke ? opts.ungroupedStroke : districtSvgEffectiveStroke(map)));
        // 묶음 지역구의 같은 색 테두리는 이웃 지역구 사이 안티앨리어싱 틈만 메우도록 가늘게 (바깥 둘레 선은 아래에서 따로 그림)
        el.setAttribute('stroke-width', groupId != null ? GROUP_SEAM_W : (opts.strokeWidth || '1.5'));
        // 지도 좌표 규모(viewBox)가 저장된 값과 다르거나 매우 클 수 있어, 테두리가 화면 픽셀
        // 기준 두께를 유지하도록 함 (확대해도 실선이 얇아지거나 안 보이지 않게)
        el.setAttribute('vector-effect', 'non-scaling-stroke');
        el.style.transition = 'fill 200ms, filter 120ms';
        if(opts.clickable) {
            el.style.cursor = 'pointer';
            el.addEventListener('click', () => opts.onClickKey?.(s.key));
            if(opts.groupOf && shownFill !== 'transparent') {
                // 권역 지도: 마우스를 올리면 채움색만 밝게 — 경계선은 그대로 둬서 옆 권역·지역구 경계가 계속 보이게
                // 라이트는 어둡게(밝히면 흰 바탕에 묻힘), 다크·네온은 밝게
                const hoverFill = glowOnLight ? `color-mix(in srgb, ${shownFill} 80%, #000000)` : `color-mix(in srgb, ${shownFill} 70%, #ffffff)`;
                el.addEventListener('mouseenter', () => { el.setAttribute('fill', hoverFill); if(groupId != null) el.setAttribute('stroke', hoverFill); });
                el.addEventListener('mouseleave', () => { el.setAttribute('fill', shownFill); if(groupId != null) el.setAttribute('stroke', shownFill); });
            } else {
                // 라이트 모드는 밝히면 흰 바탕과 구분이 안 되므로 어둡게
                el.addEventListener('mouseenter', () => { el.style.filter = glowOnLight ? 'brightness(0.8)' : 'brightness(1.5)'; });
                el.addEventListener('mouseleave', () => { el.style.filter = ''; });
            }
        }
        // 브라우저 기본 <title> 툴팁 대신, 앱 전체에서 쓰는 네온 스타일 툴팁 박스(#tooltipBox)를 사용
        if(opts.title) {
            el.addEventListener('mousemove', e => {
                const tip = document.getElementById('tooltipBox');
                if(tip) positionTooltip(tip, opts.title(s.key) || s.key, e.clientX, e.clientY);
            });
            el.addEventListener('mouseleave', () => {
                const tip = document.getElementById('tooltipBox');
                if(tip) tip.style.display = 'none';
            });
        }
        svg.appendChild(el);
        shapeEls.push({ s, el });
        // innerGlow: 도형과 동일한 모양을 클립으로 삼아, 그 안에서만 보이는 흐린 네온 테두리를
        // 겹쳐 그림 — 경계 쪽은 밝고 중앙으로 갈수록 옅어지는 광원 느낌을 줌
        if(opts.innerGlow && fillColor !== 'transparent' && groupId == null && !plainUngrouped) {
            const clipId = 'clip_' + Math.random().toString(36).slice(2, 10);
            const clipPath = document.createElementNS(svgNS, 'clipPath');
            clipPath.setAttribute('id', clipId);
            const clipShape = document.createElementNS(svgNS, s.tag);
            Object.entries(s.attrs||{}).forEach(([k,v]) => clipShape.setAttribute(k, v));
            clipPath.appendChild(clipShape);
            svg.appendChild(clipPath);
            const glowG = document.createElementNS(svgNS, 'g');
            glowG.setAttribute('clip-path', `url(#${clipId})`);
            glowG.setAttribute('pointer-events', 'none');
            glowG.setAttribute('data-decor', '1');
            const glowShape = document.createElementNS(svgNS, s.tag);
            Object.entries(s.attrs||{}).forEach(([k,v]) => glowShape.setAttribute(k, v));
            glowShape.setAttribute('fill', 'none');
            glowShape.setAttribute('stroke', fillColor);
            glowShape.setAttribute('stroke-width', opts.innerGlowWidth || 8);
            glowShape.setAttribute('vector-effect', 'non-scaling-stroke');
            glowShape.setAttribute('opacity', '0.8');
            glowShape.style.filter = 'blur(3px)';
            glowG.appendChild(glowShape);
            svg.appendChild(glowG);
        }
        // 선택된 지역구는 (지역구 탭과 동일하게) 노란색 반투명 박스를 겹쳐 표시 — 지역구/성향 탭이
        // selectedDistrictKey를 공유하므로 어느 쪽에서 선택해도 다른 탭에도 그대로 반영됨.
        // 다른 도형들에 가려지지 않도록 맨 위에 그려야 해서, 지금 만들지만 나중에 append한다
        if(opts.selectedKey && s.key === opts.selectedKey) selectedOverlayEl = districtSelectedOverlay(s, opts.strokeWidth || '1.5');
    });
    // 묶음(권역): 안쪽(같은 묶음 지역구 사이) 경계선은 없애고, 묶음 바깥 둘레만 지도 기본 선으로 그린다.
    // 묶음마다 [둘레 선 층 → 그 묶음의 지역구] 순서로 맨 위에 다시 쌓는다 — 둘레 선 층은 묶음 지역구를 기본 선 색 · 두 배 굵기로
    // 그린 것이라, 위에 얹히는 지역구 채움이 안쪽 절반을 덮어 안쪽 경계는 사라지고 바깥 절반만 기본 굵기로 남는다.
    // (예전엔 SVG 필터로 둘레를 깎아 그렸는데, 필터 영역이 저장된 viewBox 기준이라 그 밖으로 나간 도형은 선이 끊겨 보였다)
    const lineColor = districtSvgEffectiveStroke(map);
    const lineW = (parseFloat(opts.strokeWidth) || 1.5) * 2 + parseFloat(GROUP_SEAM_W);
    groups.forEach(g => {
        const outline = document.createElementNS(svgNS, 'g');
        outline.setAttribute('pointer-events', 'none');
        outline.setAttribute('data-decor', '1');
        g.shapes.forEach(s => {
            const c = document.createElementNS(svgNS, s.tag);
            Object.entries(s.attrs||{}).forEach(([k,v]) => c.setAttribute(k, v));
            c.setAttribute('fill', 'none');
            c.setAttribute('stroke', lineColor);
            c.setAttribute('stroke-width', lineW);
            c.setAttribute('stroke-linejoin', 'round');
            c.setAttribute('vector-effect', 'non-scaling-stroke');
            c.setAttribute('data-decor', '1');
            outline.appendChild(c);
        });
        svg.appendChild(outline);
        g.els.forEach(el => svg.appendChild(el));
    });
    if(selectedOverlayEl) svg.appendChild(selectedOverlayEl);
    wrapEl.appendChild(svg);
    wrapEl._distDraw = { svg, shapeEls, getFill: opts.getFill }; // 색만 다시 칠할 때 (tendencyQuickRepaint)

    // 약칭 표시 + (선거 결과 지도라면) 정당별 획득 의석 수 배지 — 도형이 실제로 배치된 뒤에만
    // getBBox로 중심을 구할 수 있으므로 여기서 처리. 배지가 있으면 약칭은 위로, 배지는 아래로 배치
    if(!opts.hideAbbr || opts.seatBadges) {
        // 각 지역구 도형마다 크기가 달라 글씨·배지 크기가 제각각이 되지 않도록,
        // 전체 도형 크기의 중앙값을 기준 크기로 삼아 지도 전체에 일괄 적용함
        // (슬라이더로 사용자가 배율을 조정할 수 있음: districtLabelScale)
        let refSize = 10;
        try {
            const sizes = shapeEls
                .map(({ el }) => { try { const bb = districtShapeBBox(el); return Math.min(bb.width, bb.height); } catch(e) { return 0; } })
                .filter(v => v > 0)
                .sort((a,b) => a-b);
            if(sizes.length > 0) refSize = sizes[Math.floor(sizes.length/2)];
        } catch(e) {}
        refSize *= (typeof viewState.districtLabelScale === 'number' ? viewState.districtLabelScale : 1);
        const labelItems = [];
        const shapeBoxes = shapeEls.map(({ el }) => { try { return districtShapeBBox(el); } catch(e) { return null; } });
        shapeEls.forEach(({ s, el }, si) => {
            const abbr = (opts.hideAbbr || !viewState.districtLabelsOn) ? null : simState.districtAbbr[s.key];
            const badges = (opts.seatBadges && viewState.districtSeatBadgesOn) ? opts.seatBadges(s.key) : null;
            if(!abbr && !(badges && badges.length)) return;
            try {
                const b = shapeBoxes[si];
                if(!b || (b.width === 0 && b.height === 0)) return;
                if(abbr && !(badges && badges.length)) {
                    // 이 도형 안에 들어앉은 더 작은 도형(월경지 · 안쪽 도시 구역)은 이름 자리에서 뺀다
                    const enclaves = shapeEls.filter((o, oi) => {
                        const ob = shapeBoxes[oi];
                        return oi !== si && ob && ob.width * ob.height < b.width * b.height
                            && ob.x >= b.x && ob.y >= b.y && ob.x + ob.width <= b.x + b.width && ob.y + ob.height <= b.y + b.height;
                    }).map(o => o.el);
                    const spot = districtLabelSpot(el, enclaves) || { x: b.x + b.width / 2, y: b.y + b.height / 2, runW: b.width, runH: b.height };
                    const textEl = document.createElementNS(svgNS, 'text');
                    textEl.setAttribute('x', spot.x);
                    textEl.setAttribute('y', spot.y);
                    textEl.setAttribute('text-anchor', 'middle');
                    textEl.setAttribute('dominant-baseline', 'central');
                    textEl.setAttribute('fill', '#fff');
                    textEl.setAttribute('paint-order', 'stroke');
                    textEl.setAttribute('stroke', districtSvgEffectiveAbbrStroke(map));
                    textEl.setAttribute('pointer-events', 'none');
                    textEl.setAttribute('data-key', s.key);
                    textEl.textContent = abbr;
                    svg.appendChild(textEl);
                    labelItems.push({ el: textEl, text: abbr, spot, area: b.width * b.height });
                    return;
                }
                const cx = b.x + b.width/2;
                const cy = b.y + b.height/2;
                let abbrY = cy, badgeY = cy;
                if(abbr && badges && badges.length) { abbrY = cy - b.height*0.16; badgeY = cy + b.height*0.16; }
                if(abbr) {
                    // 지도 전체 기준 크기(refSize)를 우선 사용하되, 글자 수만큼 가로로 넓게
                    // 차지하는 경우나(가로 기준: 도형 너비 ÷ 글자 수) 도형 자체가 유난히 작은
                    // 경우(세로 기준: 도형 높이)엔 그 도형 밖으로 넘치지 않도록 상한을 둠
                    const fontSize = Math.max(Math.min(refSize * 0.32, b.height * 0.45, (b.width / Math.max(abbr.length, 1)) * 0.62), 0.1) * 0.9;
                    const textEl = document.createElementNS(svgNS, 'text');
                    textEl.setAttribute('x', cx);
                    textEl.setAttribute('y', abbrY);
                    textEl.setAttribute('text-anchor', 'middle');
                    textEl.setAttribute('dominant-baseline', 'central');
                    textEl.setAttribute('font-size', fontSize);
                    textEl.setAttribute('fill', '#fff');
                    textEl.setAttribute('paint-order', 'stroke');
                    textEl.setAttribute('stroke', districtSvgEffectiveAbbrStroke(map));
                    textEl.setAttribute('stroke-width', fontSize * 0.12);
                    textEl.setAttribute('pointer-events', 'none');
                    textEl.textContent = abbr;
                    svg.appendChild(textEl);
                }
                if(badges && badges.length) {
                    const shown = badges.slice(0, 5);
                    const badgeSize = Math.max(Math.min(refSize * 0.2, Math.min(b.width, b.height) * 0.45), 0.1);
                    const gap = badgeSize * 0.25;
                    const totalW = shown.length * badgeSize + (shown.length-1) * gap;
                    let bx = cx - totalW/2;
                    shown.forEach(entry => {
                        const rect = document.createElementNS(svgNS, 'rect');
                        rect.setAttribute('data-decor', '1'); // 실제 지역구 도형이 아니므로 아래 경계상자 자동보정 계산에서 제외되어야 함
                        rect.setAttribute('x', bx);
                        rect.setAttribute('y', badgeY - badgeSize/2);
                        rect.setAttribute('width', badgeSize);
                        rect.setAttribute('height', badgeSize);
                        rect.setAttribute('fill', entry.party.color);
                        rect.setAttribute('stroke', '#000');
                        rect.setAttribute('stroke-width', badgeSize*0.06);
                        rect.setAttribute('pointer-events', 'none');
                        svg.appendChild(rect);
                        const numEl = document.createElementNS(svgNS, 'text');
                        numEl.setAttribute('x', bx + badgeSize/2);
                        numEl.setAttribute('y', badgeY);
                        numEl.setAttribute('text-anchor', 'middle');
                        numEl.setAttribute('dominant-baseline', 'central');
                        numEl.setAttribute('font-size', badgeSize*0.62);
                        numEl.setAttribute('font-weight', 'bold');
                        numEl.setAttribute('font-family', "'NeoDunggeunmo','VT323',monospace");
                        numEl.setAttribute('fill', '#fff');
                        numEl.setAttribute('pointer-events', 'none');
                        numEl.textContent = entry.n;
                        svg.appendChild(numEl);
                        bx += badgeSize + gap;
                    });
                }
            } catch(e) {}
        });
        if(labelItems.length) {
            labelItems.sort((a, b) => b.area - a.area); // 큰 지역 이름부터 자리를 잡는다
            const relayout = () => districtLayoutLabels(svg, labelItems);
            svg._labelLayout = relayout;
            requestAnimationFrame(relayout);
            new MutationObserver(relayout).observe(svg, { attributes: true, attributeFilter: ['viewBox'] });
            if(window.ResizeObserver) new ResizeObserver(relayout).observe(svg);
        }
    }

    // 저장된 viewBox가 실제 도형 좌표와 맞지 않으면(오래된 캐시로 내보낸 파일 등) 도형이 화면
    // 밖이나 점 하나 크기로 그려져 안 보일 수 있으므로, 실제 렌더링된 도형들의 경계 상자로 보정.
    // 배경/틀로 쓰인 거대한 사각형 하나가 섞여 있으면 그 도형이 경계 상자를 지배해 정작 실제
    // 지역구들은 한쪽 구석에 작게 몰리므로, 중간값보다 훨씬 큰 이상치 도형은 제외하고 계산
    try {
        const boxes = [];
        svg.querySelectorAll('path,circle,rect,polygon,polyline,ellipse').forEach(el => {
            if(el.hasAttribute('data-decor')) return; // 약칭/의석 배지 장식용 rect는 실제 도형이 아니므로 제외
            if(el.closest('pattern')) return; // 경합 빗금 <pattern> 안의 rect도 실제 도형이 아니며, 좌표가 0~1 사이라 경계상자를 심하게 왜곡시킴
            const b = districtShapeBBox(el);
            if(!b || (b.width === 0 && b.height === 0)) return;
            boxes.push(b);
        });
        let useBoxes = boxes;
        if(boxes.length >= 4) {
            const areas = boxes.map(b => b.width * b.height).sort((a,b) => a-b);
            const median = areas[Math.floor(areas.length/2)];
            if(median > 0) {
                const filtered = boxes.filter(b => (b.width*b.height) <= median * 20);
                if(filtered.length > 0) useBoxes = filtered;
            }
        }
        let bbox = null;
        useBoxes.forEach(b => {
            if(!bbox) bbox = { x: b.x, y: b.y, x2: b.x+b.width, y2: b.y+b.height };
            else {
                bbox.x  = Math.min(bbox.x,  b.x);
                bbox.y  = Math.min(bbox.y,  b.y);
                bbox.x2 = Math.max(bbox.x2, b.x+b.width);
                bbox.y2 = Math.max(bbox.y2, b.y+b.height);
            }
        });
        let naturalViewBox = null;
        if(bbox) {
            const w = bbox.x2 - bbox.x, h = bbox.y2 - bbox.y;
            const pad = Math.max(w, h, 1) * 0.04;
            naturalViewBox = { x: bbox.x-pad, y: bbox.y-pad, w: w+pad*2, h: h+pad*2 };
            svg.setAttribute('viewBox', `${naturalViewBox.x} ${naturalViewBox.y} ${naturalViewBox.w} ${naturalViewBox.h}`);
        }
        // 팬/줌 적용 — 위에서 구한 자연 크기(naturalViewBox, 실제 도형 전체가 꼭 맞게 보이는 기본 위치)를 기준으로 계산
        if(pz && naturalViewBox) {
            pz.baseViewBox = naturalViewBox;
            const zoom = pz.zoom || 1;
            const w = naturalViewBox.w / zoom, h = naturalViewBox.h / zoom;
            const cx = pz.cx ?? (naturalViewBox.x + naturalViewBox.w/2);
            const cy = pz.cy ?? (naturalViewBox.y + naturalViewBox.h/2);
            svg.setAttribute('viewBox', `${cx - w/2} ${cy - h/2} ${w} ${h}`);
        }
    } catch(e) { /* getBBox 미지원 환경 등에서는 저장된 viewBox 그대로 사용 */ }
    if(pz) mapZoomAttach(wrapEl, pz, opts);
}
