// ─────────────────────────────────────────
// 성향 맵
// ─────────────────────────────────────────
simState.tendencyData = {}; // { partyId: { "q,r": 0|25|50|75|100 } }
simState.tendencyStrength = 50;

// 성향 %에 따라 정당 색을 흰색↔원래 색 사이로 보간 — 100%면 원래 색 그대로, 낮을수록 점점 연해짐(밝아짐)
// 성향(%) → 당색을 흰색과 섞은 색. 0%에 가까워도 당색이 알아볼 만큼 남도록 35%부터 시작한다
// (예전엔 %를 그대로 섞어 지지율이 낮은 정당 지도는 거의 흰색이었다)
function tendencyColorForPct(baseColor, pct) {
    const ratio = 0.35 + (0.65 * Math.max(0, Math.min(100, pct))) / 100;
    const hex = baseColor.replace('#', '');
    const r = parseInt(hex.substr(0, 2), 16) || 0;
    const g = parseInt(hex.substr(2, 2), 16) || 0;
    const b = parseInt(hex.substr(4, 2), 16) || 0;
    const mix = (c) => Math.round(255 - (255 - c) * ratio);
    const toHex = (c) => c.toString(16).padStart(2, '0');
    return `#${toHex(mix(r))}${toHex(mix(g))}${toHex(mix(b))}`;
}

// 여러 정당이 최고 %로 동률(경합)일 때 그 색들을 겹친 대각 빗금 캔버스 패턴을 만듦
function tendencyMakeStripePattern(ctx, colors) {
    const stripeW = 8;
    const size = stripeW * colors.length;
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const octx = off.getContext('2d');
    colors.forEach((c, i) => {
        octx.fillStyle = c;
        octx.fillRect(i * stripeW, 0, stripeW, size);
    });
    const pattern = ctx.createPattern(off, 'repeat');
    if (pattern && pattern.setTransform) {
        try {
            pattern.setTransform(new DOMMatrix().rotate(-45));
        } catch (e) {}
    }
    return pattern;
}
viewState.tendencySvgChamber = 'house'; // 지도(SVG) 지역구의 성향을 편집 중인 원 — 원별로 성향 데이터가 다르므로 필요

function tendencySetSvgChamber(ch) {
    viewState.tendencySvgChamber = ch;
    tendencyRenderMaps();
}

// 성향 탭에서 지도를 직접 클릭하는 것 외에, 이름으로 골라 선택 지역구를 바꿀 때 사용
// 선택 상태(selectedDistrictKey)는 지역구 탭과 공유되므로, 여기서 선택해도 지역구 탭의
// 노란색 선택 표시·편집 패널에 그대로 반영되고 그 반대도 마찬가지다
function tendencySvgSelectDistrict(key) {
    viewState.selectedDistrictKey = key || null;
    tendencyRenderMaps(true);
}

function tendencySetStrength(v) {
    simState.tendencyStrength = v;
    [0, 25, 50, 75, 100].forEach((s) => {
        document.getElementById(`tendStrBtn${s}`)?.classList.toggle('active', s === v);
    });
}

function tendencyGetBounds() {
    const keys = tendencyAllKeys();
    if (keys.length === 0) return null;
    let minQ = Infinity,
        maxQ = -Infinity,
        minR = Infinity,
        maxR = -Infinity;
    keys.forEach((k) => {
        const [q, r] = k.split(',').map(Number);
        if (q < minQ) minQ = q;
        if (q > maxQ) maxQ = q;
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
    });
    return { minQ, maxQ, minR, maxR };
}

function tendencyAllKeys() {
    // SVG 지도(뉴 지역구)의 키는 육각형 좌표("q,r")가 아니므로, 성향/육각형 렌더링에 섞이지 않도록 육각형 모드일 때만 포함
    if (simState.districtMapMode === 'svg') return [];
    return [...new Set(['house', 'senate', 'third'].flatMap((c) => Object.keys(simState.districtGrid[c])))];
}

function tendencyDrawMap(cvs, partyId) {
    // partyId === '__all__' 이면 종합 지도
    const isAll = partyId === '__all__';
    const w = cvs.clientWidth || 260;
    const bounds = tendencyGetBounds();
    if (!bounds) {
        cvs.width = w;
        cvs.height = 60;
        const c = cvs.getContext('2d');
        c.fillStyle = tc('#333', '--m-text-3');
        c.font = '12px monospace';
        c.fillText(i18n('sim.district.35'), 8, 35);
        return;
    }

    const { minQ, maxQ, minR, maxR } = bounds;
    // flat-top: x방향은 q, y방향은 r
    const spanQ = maxQ - minQ + 1;
    const spanR = maxR - minR + 1;
    // flat-top 픽셀 범위 계산
    const sizeByW = w / (spanQ * 1.5 + 0.5);
    const sizeByH = (w * 1.2) / (spanR * Math.sqrt(3) + Math.sqrt(3) / 2 + 1);
    const size = Math.min(sizeByW, sizeByH, 20);
    const totalH = Math.ceil(size * (spanR * Math.sqrt(3) + Math.sqrt(3)) + size * 2);
    cvs.width = w;
    cvs.height = Math.max(totalH, 60);

    // 중심 칸을 캔버스 중앙에 맞추기
    const cq = (minQ + maxQ) / 2;
    const cr = (minR + maxR) / 2;
    const offX = cvs.width / 2 - size * ((3 / 2) * cq);
    const offY = cvs.height / 2 - size * ((Math.sqrt(3) / 2) * cq + Math.sqrt(3) * cr);

    const ctx = cvs.getContext('2d');
    ctx.clearRect(0, 0, cvs.width, cvs.height);
    const neon = getComputedStyle(document.documentElement).getPropertyValue('--tno-neon').trim() || '#00ffff';

    tendencyAllKeys().forEach((key) => {
        const [q, r] = key.split(',').map(Number);
        const [cx, cy] = districtAxialToPixel(q, r, size, offX, offY);
        const corners = districtHexCorners(cx, cy, size * 0.93);
        const isHouse = !!simState.districtGrid.house[key];
        const isSenate = !!simState.districtGrid.senate[key];
        const isThird = !!simState.districtGrid.third[key];

        ctx.beginPath();
        ctx.moveTo(...corners[0]);
        corners.slice(1).forEach((c) => ctx.lineTo(...c));
        ctx.closePath();

        if (isAll) {
            let bestParty = null,
                bestVal = -1;
            livingParties().forEach((p) => {
                const val = simState.tendencyData[p.id]?.[key] || 0;
                if (val > bestVal) {
                    bestVal = val;
                    bestParty = p;
                }
            });
            if (bestParty && bestVal > 0) {
                ctx.fillStyle = tendencyColorForPct(bestParty.color, bestVal);
                ctx.fill();
                ctx.strokeStyle = bestParty.color;
                ctx.lineWidth = 1;
                ctx.stroke();
                if (size > 12) {
                    ctx.fillStyle = '#fff';
                    ctx.font = `${Math.round(size * 0.55)}px monospace`;
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(bestVal + '%', cx, cy);
                }
            } else {
                ctx.fillStyle = tc('#111', '--m-surface-3');
                ctx.fill();
                ctx.strokeStyle = tc('#222', '--m-border');
                ctx.lineWidth = 0.8;
                ctx.stroke();
            }
        } else {
            const val = simState.tendencyData[partyId]?.[key] || 0;
            const p = simState.parties.find((x) => x.id === partyId);
            if (p && val > 0) {
                ctx.fillStyle = tendencyColorForPct(p.color, val);
                ctx.fill();
                ctx.strokeStyle = p.color;
                ctx.lineWidth = 1;
                ctx.stroke();
                if (size > 12) {
                    ctx.fillStyle = '#fff';
                    ctx.font = `${Math.round(size * 0.55)}px monospace`;
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(val + '%', cx, cy);
                }
            } else {
                ctx.fillStyle = tc('#111', '--m-surface-3');
                ctx.fill();
                ctx.strokeStyle = tc('#1a1d22', '--m-border');
                ctx.lineWidth = 0.8;
                ctx.stroke();
            }
        }
        // 지역구 구분 테두리 오버레이 (하원=네온, 상원=골드, 삼원=보라)
        if (isHouse || isSenate || isThird) {
            const innerCorners = districtHexCorners(cx, cy, size * 0.82);
            ctx.beginPath();
            ctx.moveTo(...innerCorners[0]);
            innerCorners.slice(1).forEach((c) => ctx.lineTo(...c));
            ctx.closePath();
            const flags = [isHouse, isSenate, isThird].filter(Boolean).length;
            if (flags > 1) {
                // 둘 이상 겹치면: 네온 실선 + 나머지는 점선으로 겹쳐 그림
                if (isHouse) {
                    ctx.strokeStyle = neon;
                    ctx.lineWidth = 1.5;
                    ctx.stroke();
                }
                if (isSenate) {
                    ctx.strokeStyle = 'rgba(255,200,0,0.85)';
                    ctx.lineWidth = 1;
                    ctx.setLineDash([3, 3]);
                    ctx.stroke();
                    ctx.setLineDash([]);
                }
                if (isThird) {
                    ctx.strokeStyle = 'rgba(204,51,255,0.85)';
                    ctx.lineWidth = 1;
                    ctx.setLineDash([2, 2]);
                    ctx.stroke();
                    ctx.setLineDash([]);
                }
            } else if (isHouse) {
                ctx.strokeStyle = neon;
                ctx.lineWidth = 1.5;
                ctx.stroke();
            } else if (isSenate) {
                ctx.strokeStyle = 'rgba(255,200,0,0.9)';
                ctx.lineWidth = 1.5;
                ctx.stroke();
            } else if (isThird) {
                ctx.strokeStyle = 'rgba(204,51,255,0.9)';
                ctx.lineWidth = 1.5;
                ctx.stroke();
            }
        }
    });
}

viewState.tendencyView = 'all'; // 'all'=전체, 'overall'=종합만, 그 외에는 정당 id (해당 정당만)

function tendencyRenderViewButtons() {
    const box = document.getElementById('tendencyViewButtons');
    if (!box) return;
    if (
        viewState.tendencyView !== 'all' &&
        viewState.tendencyView !== 'overall' &&
        !livingParties().some((p) => p.id === viewState.tendencyView)
    ) {
        viewState.tendencyView = 'all'; // 선택돼 있던 정당이 삭제 · 해산된 경우 대비
    }
    HemiGameUI.clearView(box);
    const opts = [
        { key: 'all', label: i18n('sim.contentVote.21') },
        { key: 'overall', label: i18n('sim.mainContentElection.1') },
        ...livingParties().map((p) => ({ key: p.id, label: p.name })),
    ];
    opts.forEach((o) => {
        const btn = document.createElement('button');
        btn.textContent = o.label;
        btn.className = 'sub-tab-btn-3' + (viewState.tendencyView === o.key ? ' active' : '');
        btn.onclick = () => {
            viewState.tendencyView = o.key;
            tendencyRenderMaps();
        };
        box.appendChild(btn);
    });
}

// 정당 하나의 성향 맵(캔버스+편집 이벤트)을 만들어 반환.
// allCvs가 있으면 이 맵을 칠할 때 종합 맵도 같이 갱신한다 (전체 뷰에서만 필요).
function tendencyBuildPartyWrap(p, allCvs) {
    if (!simState.tendencyData[p.id]) simState.tendencyData[p.id] = {};
    const wrap = document.createElement('div');
    wrap.style.cssText = 'margin-bottom:12px;';
    HemiGameUI.surface(
        wrap,
        <>
            {'\n                '}
            <div style={HemiGameUI.style('display:flex;align-items:center;gap:6px;margin-bottom:4px;')}>
                {'\n                    '}
                <span
                    style={HemiGameUI.style(
                        'width:10px;height:10px;background:' + p.color + ';border-radius:50%;flex-shrink:0;'
                    )}
                ></span>
                {'\n                    '}
                <span style={HemiGameUI.style('color:#aaa;font-size:0.8rem;')}>{HemiGameUI.content(p.name)}</span>
                {'\n                '}
            </div>
        </>
    );
    const cvs = document.createElement('canvas');
    cvs.style.cssText = 'width:100%;display:block;background:#0a0c10;border:1px solid #222;cursor:crosshair;';
    cvs.dataset.partyId = p.id;

    // 이벤트: 클릭/드래그로 칠하기, 휠클릭드래그로 이동
    let painting = false,
        middleDrag = false,
        mx = 0,
        my = 0;
    // 각 지도 자체 오프셋 저장
    if (!p._tendOffset) p._tendOffset = { x: null, y: null };

    function getTendOffset(c) {
        if (p._tendOffset.x === null) {
            const w2 = c.clientWidth || c.offsetWidth || 260;
            const bounds = tendencyGetBounds();
            if (!bounds) return;
            const { minQ, maxQ, minR, maxR } = bounds;
            const spanQ = maxQ - minQ + 1,
                spanR = maxR - minR + 1;
            const sizeByW = w2 / (spanQ * 1.5 + 0.5);
            const sizeByH = (w2 * 1.2) / (spanR * Math.sqrt(3) + Math.sqrt(3) / 2 + 1);
            const sz = Math.min(sizeByW, sizeByH, 20);
            const cq = (minQ + maxQ) / 2,
                cr = (minR + maxR) / 2;
            p._tendOffset.x = w2 / 2 - sz * ((3 / 2) * cq);
            p._tendOffset.y =
                (c.offsetHeight || w2 * 0.6) / 2 - sz * ((Math.sqrt(3) / 2) * cq + Math.sqrt(3) * cr);
            p._tendOffset.size = sz;
        }
        return p._tendOffset;
    }

    cvs.addEventListener('mousedown', (e) => {
        if (e.button === 1) {
            middleDrag = true;
            mx = e.offsetX;
            my = e.offsetY;
            e.preventDefault();
            return;
        }
        if (e.button === 0) {
            painting = true;
            const off = getTendOffset(cvs);
            if (!off) return;
            const [q, r] = districtPixelToAxial(e.offsetX, e.offsetY, off.size, off.x, off.y);
            const key = `${q},${r}`;
            if (
                simState.districtGrid.house[key] ||
                simState.districtGrid.senate[key] ||
                simState.districtGrid.third[key]
            ) {
                if (simState.tendencyStrength === 0) delete simState.tendencyData[p.id][key];
                else simState.tendencyData[p.id][key] = simState.tendencyStrength;
                tendencyDrawMap(cvs, p.id);
                if (allCvs) tendencyDrawMap(allCvs, '__all__');
            }
        }
    });
    cvs.addEventListener('mousemove', (e) => {
        if (middleDrag) {
            const off = getTendOffset(cvs);
            if (!off) return;
            off.x += e.offsetX - mx;
            off.y += e.offsetY - my;
            mx = e.offsetX;
            my = e.offsetY;
            tendencyDrawMap(cvs, p.id);
            return;
        }
        if (painting) {
            const off = getTendOffset(cvs);
            if (!off) return;
            const [q, r] = districtPixelToAxial(e.offsetX, e.offsetY, off.size, off.x, off.y);
            const key = `${q},${r}`;
            if (
                simState.districtGrid.house[key] ||
                simState.districtGrid.senate[key] ||
                simState.districtGrid.third[key]
            ) {
                if (simState.tendencyStrength === 0) delete simState.tendencyData[p.id][key];
                else simState.tendencyData[p.id][key] = simState.tendencyStrength;
                tendencyDrawMap(cvs, p.id);
                if (allCvs) tendencyDrawMap(allCvs, '__all__');
            }
            return;
        }
        // 호버 툴팁
        const off = getTendOffset(cvs);
        const tip = document.getElementById('tooltipBox');
        if (off && tip) {
            const [hq, hr] = districtPixelToAxial(e.offsetX, e.offsetY, off.size, off.x, off.y);
            const hkey = `${hq},${hr}`;
            const nm = districtNameFor(hkey);
            if (nm !== null) {
                const hCh = ['house', 'senate', 'third'].find((c) => simState.districtGrid[c][hkey]);
                const text = (nm || `(${hkey})`) + (hCh ? districtMembersTooltipSuffix(hCh, hkey) : '');
                positionTooltip(tip, text, e.clientX, e.clientY);
            } else {
                tip.style.display = 'none';
            }
        }
    });
    cvs.addEventListener('mouseup', () => {
        painting = false;
        middleDrag = false;
    });
    cvs.addEventListener('mouseleave', () => {
        painting = false;
        middleDrag = false;
        document.getElementById('tooltipBox').style.display = 'none';
    });

    wrap.appendChild(cvs);
    requestAnimationFrame(() => {
        tendencyDrawMap(cvs, p.id);
    });
    return wrap;
}

// 지도(뉴 지역구) 방식일 때 성향 탭에서 쓸 원(하원/상원/삼원) 탭 버튼 + 육각형 전용 UI 표시 여부를 갱신
function tendencyUpdateSvgChamberTabs() {
    const isSvg = simState.districtMapMode === 'svg';
    const strBtns = document.getElementById('tendencyStrengthButtons');
    const hexHint = document.getElementById('tendencyHexHint');
    const viewBtns = document.getElementById('tendencyViewButtons');
    const svgPanel = document.getElementById('tendencySvgDistrictPanel');
    const syncAllRow = document.getElementById('tendencySvgSyncAllRow');
    if (strBtns) strBtns.style.display = isSvg ? 'none' : '';
    if (hexHint) hexHint.style.display = isSvg ? 'none' : '';
    if (viewBtns) viewBtns.style.display = isSvg ? 'none' : '';
    if (svgPanel) svgPanel.style.display = isSvg ? '' : 'none';
    if (syncAllRow) syncAllRow.style.display = isSvg ? 'flex' : 'none';
    const box = document.getElementById('tendencySvgChamberTabs');
    if (!box) return;
    box.style.display = isSvg ? '' : 'none';
    if (!isSvg) return;
    const chambers = chamberList();
    if (!chambers.includes(viewState.tendencySvgChamber)) viewState.tendencySvgChamber = chambers[0] || 'house';
    ['house', 'senate', 'third'].forEach((c) => {
        const btn = document.getElementById('tendencySvgChamber' + c.charAt(0).toUpperCase() + c.slice(1) + 'Btn');
        if (!btn) return;
        btn.style.display = chambers.includes(c) ? '' : 'none';
        btn.classList.toggle('active', c === viewState.tendencySvgChamber);
        btn.textContent = chamberDisplayName(c);
    });
}

// 여러 정당이 최고 %로 동률(경합)일 때 겹쳐 표시할 빗금 패턴의 고유 id
// scope: 지도 한 장마다 다른 값 — 하원 · 상원 지도가 한 화면(숨긴 탭 포함)에 같이 있을 때 id가 겹치면
// fill="url(#..)"이 먼저 나온(숨겨진) 지도의 패턴을 가리켜 경합 지역구가 색칠되지 않던 문제 방지
viewState.tieScopeSeq = 0; // var: 스크립트를 읽는 도중 지도가 먼저 그려져도 쓸 수 있게
function newTieScope() {
    return 's' + ++viewState.tieScopeSeq;
}
function tendencySvgTiePatternId(colors, scope) {
    return 'tendTie_' + (scope ? scope + '_' : '') + colors.map((c) => c.replace('#', '')).join('_');
}

// 동률(경합) 빗금 <pattern>을 patternDefs Map에 등록(이미 있으면 재사용)하고 fill="url(#..)" 값을 반환
function tendencyRegisterTiePattern(patternDefs, colors, scope) {
    const id = tendencySvgTiePatternId(colors, scope);
    if (!patternDefs.has(id)) {
        // patternUnits를 도형 자신의 경계상자 기준(objectBoundingBox)으로 잡아, 지도의 좌표 규모가
        // 크든 작든(예: viewBox "0 0 2000 1600") 줄무늬가 항상 도형 크기에 비례해 또렷하게 보이도록 함
        // (고정 픽셀 크기로 하면 좌표 규모가 큰 지도에서 줄무늬가 너무 가늘어져 회색으로 뭉개져 보임)
        const n = colors.length;
        const tile = 0.3; // 도형 경계상자 대비 패턴 한 칸의 비율 — 작을수록 줄무늬가 촘촘해짐
        const bandW = tile / n;
        const rects = colors.map((c, i) => (
            <rect
                x={HemiGameUI.label(i * bandW)}
                y={'0'}
                width={HemiGameUI.label(bandW)}
                height={HemiGameUI.label(tile)}
                fill={HemiGameUI.label(c)}
            ></rect>
        ));
        patternDefs.set(
            id,
            <pattern
                {...HemiGameUI.fields('pattern', {
                    id: id,
                    width: tile,
                    height: tile,
                    patternUnits: 'objectBoundingBox',
                    patternContentUnits: 'objectBoundingBox',
                    patternTransform: 'rotate(-45)',
                })}
            >
                {rects}
            </pattern>
        );
    }
    return `url(#${id})`;
}

// 종합(전체) 맵의 도형별 채우기를 한 번에 계산 — 최고 %가 여러 정당에 걸쳐 동률(경합)이면
// 그 정당들의 색을 겹친 빗금 패턴(<pattern>, defs로 등록)으로 표시
function tendencySvgBuildOverallFill() {
    const patternDefs = new Map();
    const tieScope = newTieScope();
    const fillMap = {};
    const titleMap = {};
    const living = livingParties();
    (districtSvgMapFor(viewState.tendencySvgChamber)?.shapes || []).forEach((s) => {
        const key = s.key;
        const nm = simState.districtNames.house[key] || key;
        const seats = simState.districtSeatCounts[key]?.[viewState.tendencySvgChamber] || 0;
        if (seats <= 0) {
            fillMap[key] = '#141414';
            titleMap[key] = i18n('sim.district.36', { nm });
            return;
        }
        let bestVal = -1,
            tied = [];
        const eff = districtTendencyFor(key, viewState.tendencySvgChamber);
        const fromRegion = eff.source === 'region' ? ' ' + i18n('sim.district.37', { name: eff.region.name }) : '';
        living.forEach((p) => {
            const val = Number(eff.values[p.id]) || 0;
            if (val > bestVal) {
                bestVal = val;
                tied = [p];
            } else if (val === bestVal && val > 0) tied.push(p);
        });
        // 툴팁에는 값이 매겨진 모든 정당의 %를 높은 순으로 나열 (경합이면 몇 당이 동률인지도 표시)
        const breakdown = living
            .map((p) => ({ p, val: Number(eff.values[p.id]) || 0 }))
            .filter((e) => e.val > 0)
            .sort((a, b) => b.val - a.val)
            .map((e) => `${e.p.name} ${e.val}%`)
            .join(' · ');
        if (tied.length === 0 || bestVal <= 0) {
            fillMap[key] = 'rgba(255,255,255,0.05)';
            titleMap[key] = i18n('sim.district.38', { nm });
            return;
        }
        const undT = districtUndecidedFor(key, viewState.tendencySvgChamber);
        const breakdownU = undT > 0 ? i18n('sim.district.39', { breakdown, undT }) : breakdown;
        if (tied.length === 1) {
            fillMap[key] = tendencyColorForPct(tied[0].color, bestVal);
            titleMap[key] = `${nm}${fromRegion}: ${breakdownU}`;
            return;
        }
        const colors = tied.map((p) => tendencyColorForPct(p.color, bestVal));
        fillMap[key] = tendencyRegisterTiePattern(patternDefs, colors, tieScope);
        titleMap[key] = i18n('sim.district.40', { nm, fromRegion, breakdownU });
    });
    return {
        getFill: (key) => fillMap[key] || 'rgba(255,255,255,0.05)',
        getTitle: (key) => titleMap[key] || simState.districtNames.house[key] || key,
        defs: HemiGameUI.joinViews(Array.from(patternDefs.values()), ''),
    };
}

// 특정 정당 하나의 성향(%) 값만으로 도형별 채우기를 계산 — 종합 지도 밑에 정당별로 나열되는 보조 지도용
function tendencySvgBuildPartyFill(p) {
    const fillMap = {};
    const titleMap = {};
    // 정당별 지도는 그 정당이 가장 강한 지역구를 가장 진하게 — 지지율이 낮은 정당도 강세 · 약세 지역이 보이게
    const shapes = districtSvgMapFor(viewState.tendencySvgChamber)?.shapes || [];
    const maxVal = Math.max(
        0,
        ...shapes.map((s) =>
            (simState.districtSeatCounts[s.key]?.[viewState.tendencySvgChamber] || 0) > 0
                ? Number(districtTendencyFor(s.key, viewState.tendencySvgChamber).values[p.id]) || 0
                : 0
        )
    );
    shapes.forEach((s) => {
        const key = s.key;
        const nm = simState.districtNames.house[key] || key;
        const seats = simState.districtSeatCounts[key]?.[viewState.tendencySvgChamber] || 0;
        if (seats <= 0) {
            fillMap[key] = '#141414';
            titleMap[key] = i18n('sim.district.36', { nm });
            return;
        }
        const eff = districtTendencyFor(key, viewState.tendencySvgChamber);
        const val = Number(eff.values[p.id]) || 0;
        fillMap[key] =
            val > 0
                ? tendencyColorForPct(p.color, maxVal > 0 ? (val / maxVal) * 100 : 0)
                : 'rgba(255,255,255,0.05)';
        titleMap[key] =
            `${nm}: ${p.name} ${val}%${eff.source === 'region' ? ' ' + i18n('sim.district.37', { name: eff.region.name }) : ''}`;
    });
    return {
        getFill: (key) => fillMap[key] || 'rgba(255,255,255,0.05)',
        getTitle: (key) => titleMap[key] || simState.districtNames.house[key] || key,
        maxVal,
    };
}

// 지역구 시스템이 지도(SVG)일 때의 성향 탭 렌더링 — 우측엔 (구 지역구 방식의 "전체" 보기와 같은 구성으로)
// 맨 위에 종합 지도, 그 아래 정당별 지도를 나열하고(모두 클릭해서 지역구 선택 가능),
// 좌측 패널에 선택된 지역구의 의석 수 + 정당별 성향(%)을 목록(정당명 + 입력칸)으로 편집 — 지지율 탭과 같은 방식
// 성향 입력 방식 — 'district'(지역구마다) | 'region'(권역마다, 그 권역의 지역구 중 따로 정하지 않은 곳에 쓰임)
viewState.tendencySvgMode = 'district';
viewState.tendencyRegionSelected = null;
function tendencySetSvgMode(mode) {
    viewState.tendencySvgMode = mode === 'region' ? 'region' : 'district';
    tendencyRenderMaps();
}
function tendencySelectRegion(id) {
    viewState.tendencyRegionSelected = id || null;
    tendencyRenderMaps();
}
function tendencyRegionPanelHtml() {
    const ch = viewState.tendencySvgChamber;
    const regs = simState.regions[ch] || [];
    if (!regs.length)
        return (
            <div
                style={HemiGameUI.style(
                    'color:#666;font-size:0.8rem;padding:12px;border:1px solid #222;background:#0a0c10;line-height:1.6;'
                )}
            >
                {chamberDisplayName(ch)}
                {i18n('sim.district.41')}
            </div>
        );
    if (!regs.some((r) => String(r.id) === String(viewState.tendencyRegionSelected)))
        viewState.tendencyRegionSelected = regs[0].id;
    const r = regs.find((x) => String(x.id) === String(viewState.tendencyRegionSelected));
    const keys = Object.keys(simState.districtRegionMap[ch] || {}).filter(
        (k) => String(simState.districtRegionMap[ch][k]) === String(r.id) && simState.districtGrid[ch]?.[k]
    );
    const own = keys.filter((k) => tendencyHasAny(simState.districtSvgTendency[k]?.[ch]));
    const rt = simState.regionTendency[ch]?.[r.id] || {};
    const total = simState.parties.reduce((a, p) => a + (Number(rt[p.id]) || 0), 0);
    return (
        <>
            {'\n                '}
            <select
                {...HemiGameUI.fields('select', {
                    ...HemiGameUI.props(
                        HemiGameUI.bindControl('change', (field) => tendencySelectRegion(field.value))
                    ),
                    style: 'width:100%;box-sizing:border-box;background:#000;border:1px solid #333;color:var(--tno-neon);font-family:inherit;font-size:0.85rem;padding:6px;margin-bottom:8px;',
                })}
            >
                {'\n                    '}
                {regs.map((x) => (
                    <option
                        {...HemiGameUI.fields('option', {
                            value: escapeHtmlText(x.id),
                            ...HemiGameUI.props(String(x.id) === String(r.id) ? 'selected' : ''),
                        })}
                    >
                        {x.name}
                    </option>
                ))}
                {'\n                '}
            </select>
            {'\n                '}
            <div style={HemiGameUI.style('color:#888;font-size:0.76rem;margin-bottom:8px;line-height:1.5;')}>
                {'\n                    '}
                <span
                    style={HemiGameUI.style(
                        'display:inline-block;width:10px;height:10px;background:' +
                            r.color +
                            ';border-radius:2px;margin-right:4px;vertical-align:-1px;'
                    )}
                ></span>
                {r.name} {i18n('sim.district.42', { count: keys.length })}
                {'\n                    '}
                {HemiGameUI.content(
                    own.length
                        ? escapeHtmlText(' ' + i18n('sim.district.44', { own: own.length }))
                        : escapeHtmlText(' ' + i18n('sim.district.45'))
                )}
                {'\n                '}
            </div>
            {'\n                '}
            <div
                style={HemiGameUI.style(
                    'display:grid;grid-template-columns:1fr 75px;gap:6px;padding:0 2px;margin-bottom:4px;color:#555;font-size:0.8rem;'
                )}
            >
                {'\n                    '}
                <span>{i18n('sim.fraud.33')}</span>
                <span style={HemiGameUI.style('text-align:center;')}>{i18n('sim.district.46')}</span>
                {'\n                '}
            </div>
            {'\n                '}
            {livingParties().map((p) => (
                <>
                    {'\n                    '}
                    <div
                        style={HemiGameUI.style(
                            'display:grid;grid-template-columns:1fr 75px;gap:6px;margin-bottom:7px;align-items:center;'
                        )}
                    >
                        {'\n                        '}
                        <div style={HemiGameUI.style('display:flex;align-items:center;gap:6px;min-width:0;')}>
                            {'\n                            '}
                            <span
                                style={HemiGameUI.style(
                                    'width:10px;height:10px;background:' +
                                        p.color +
                                        ';border-radius:50%;flex-shrink:0;'
                                )}
                            ></span>
                            {'\n                            '}
                            <span
                                style={HemiGameUI.style(
                                    'font-size:0.85rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;'
                                )}
                                title={p.name}
                            >
                                {p.name}
                            </span>
                            {'\n                        '}
                        </div>
                        {'\n                        '}
                        <input
                            {...HemiGameUI.fields('input', {
                                type: 'number',
                                min: '0',
                                max: '100',
                                value: Number(rt[p.id]) || 0,
                                style: 'width:100%;box-sizing:border-box;background:#000;border:1px solid #333;color:var(--tno-neon);font-family:inherit;font-size:0.9rem;padding:6px 4px;text-align:center;',
                                ...HemiGameUI.props(
                                    HemiGameUI.bindControl('change', (field) => {
                                        regionSetTendency(ch, r.id, p.id, field.value);
                                        tendencyRenderMaps();
                                    })
                                ),
                            })}
                        />
                        {'\n                    '}
                    </div>
                </>
            ))}
            {'\n                '}
            {undecidedRowHtml({
                value: Number(simState.regionUndecided[ch]?.[r.id]) || 0,
                onchange: (field) => {
                    regionSetUndecided(ch, r.id, field.value);
                    tendencyRenderMaps();
                },
            })}
            {'\n                '}
            <div
                style={HemiGameUI.style(
                    'color:' +
                        (total + (Number(simState.regionUndecided[ch]?.[r.id]) || 0) > 0 &&
                        Math.abs(total + (Number(simState.regionUndecided[ch]?.[r.id]) || 0) - 100) > 0.01
                            ? '#a07a3a'
                            : '#555') +
                        ';font-size:0.74rem;margin:2px 0 8px;'
                )}
            >
                {i18n('sim.party.10')}{' '}
                {HemiGameUI.content(
                    Math.round((total + (Number(simState.regionUndecided[ch]?.[r.id]) || 0)) * 10) / 10
                )}
                %
            </div>
            {'\n                '}
            {own.length ? (
                <button
                    {...HemiGameUI.fields('button', {
                        ...HemiGameUI.props(
                            HemiGameUI.bindControl('click', () => regionClearDistrictTendencies(ch, r.id))
                        ),
                        style: 'width:100%;background:transparent;border:1px solid #333;color:#888;padding:5px;font-family:inherit;font-size:0.78rem;cursor:pointer;',
                    })}
                >
                    {i18n('sim.district.47', { count: own.length })}
                </button>
            ) : (
                ''
            )}
            {'\n                '}
            <div style={HemiGameUI.style('color:#555;font-size:0.72rem;margin-top:8px;line-height:1.5;')}>
                {i18n('sim.district.48')}
            </div>
        </>
    );
}

// 성향 입력 칸 아래 무당층 줄 — opts: { value, placeholder?, onchange }, partyTotal을 주면 합계(정당 + 무당층)도 보여 줌
function undecidedRowHtml(opts, partyTotal) {
    const und = opts.value === '' ? Number(opts.placeholder) || 0 : Number(opts.value) || 0;
    const sum = partyTotal != null ? partyTotal + und : null;
    return (
        <>
            {'\n                '}
            <div
                style={HemiGameUI.style(
                    'display:grid;grid-template-columns:1fr 75px;gap:6px;margin-bottom:4px;align-items:center;border-top:1px dashed #333;padding-top:8px;margin-top:4px;'
                )}
            >
                {'\n                    '}
                <div style={HemiGameUI.style('display:flex;align-items:center;gap:6px;min-width:0;')}>
                    {'\n                        '}
                    <span
                        style={HemiGameUI.style(
                            'width:10px;height:10px;border:1px dashed #888;border-radius:50%;flex-shrink:0;box-sizing:border-box;'
                        )}
                    ></span>
                    {'\n                        '}
                    <span style={HemiGameUI.style('font-size:0.85rem;color:#aaa;')}>
                        {i18n('sim.district.49')}
                    </span>
                    {'\n                    '}
                </div>
                {'\n                    '}
                <input
                    {...HemiGameUI.fields('input', {
                        type: 'number',
                        min: '0',
                        max: '100',
                        value: opts.value,
                        ...HemiGameUI.props(
                            opts.value === '' ? `placeholder="${und}" data-region-fallback="1"` : ''
                        ),
                        style: 'width:100%;box-sizing:border-box;background:#000;border:1px dashed #555;color:#ccc;font-family:inherit;font-size:0.9rem;padding:6px 4px;text-align:center;',
                        ...HemiGameUI.props(HemiGameUI.bindControl('change', opts.onchange)),
                    })}
                />
                {'\n                '}
            </div>
            {'\n                '}
            <div style={HemiGameUI.style('color:#555;font-size:0.72rem;margin-bottom:6px;line-height:1.5;')}>
                {i18n('sim.district.50')}
                {HemiGameUI.content(
                    sum != null && sum > 0
                        ? escapeHtmlText(' ' + i18n('sim.district.51', { sum: Math.round(sum * 10) / 10 }))
                        : ''
                )}
            </div>
        </>
    );
}

// 지도 모양은 그대로이고 성향 값이나 고른 지역구만 바뀌었을 때 — 지도(종합 + 정당 수만큼)를 새로 만들지 않고 색 · 선택 표시만 고친다.
// 지역구 250곳 · 정당 20개면 도형 5천 개를 값 하나 고칠 때마다 새로 만들던 것. 조건이 조금이라도 다르면 false → 처음부터 그린다
viewState.tendencyDrawn = null; // { chamber, map, partyKey, maps: [{ wrap, party, getFill, live, label }] }
const tendencyPartyKey = () =>
    livingParties()
        .map((p) => p.id + p.color + p.name)
        .join('|');
function tendencyQuickRepaint() {
    const d = viewState.tendencyDrawn;
    if (
        !d ||
        viewState.tendencySvgMode === 'region' ||
        d.chamber !== viewState.tendencySvgChamber ||
        d.map !== districtSvgMapFor(viewState.tendencySvgChamber) ||
        d.partyKey !== tendencyPartyKey()
    )
        return false;
    // 미수복 · 종속국 표시처럼 다른 기능이 색을 바꿔 그린 지도면 처음부터
    if (d.maps.some((m) => !m.wrap.isConnected || !m.wrap._distDraw || m.wrap._distDraw.getFill !== m.getFill))
        return false;
    d.maps.forEach((m) => {
        const f = m.party ? tendencySvgBuildPartyFill(m.party) : tendencySvgBuildOverallFill(),
            { svg, shapeEls } = m.wrap._distDraw;
        m.live.title = f.getTitle;
        if (!m.party) {
            svg.querySelectorAll(':scope > pattern').forEach((x) => x.remove());
            if (f.defs) svg.prepend(HemiGameUI.nativeNodes(f.defs, true));
        }
        svg.querySelectorAll(':scope > [data-selected]').forEach((x) => x.remove());
        shapeEls.forEach(({ s, el }) => {
            const c = f.getFill(s.key) || 'transparent';
            if (el.getAttribute('fill') !== c) el.setAttribute('fill', c);
            if (viewState.selectedDistrictKey && s.key === viewState.selectedDistrictKey)
                svg.insertBefore(districtSelectedOverlay(s, '1.5'), svg.querySelector(':scope > text'));
        });
        if (m.label)
            m.label.textContent =
                f.maxVal > 0 ? `${i18n('sim.district.54')} ${Math.round(f.maxVal * 10) / 10}%` : '';
    });
    return true;
}

function tendencySvgRenderMaps(quick) {
    const container = document.getElementById('tendencyMaps');
    const panel = document.getElementById('tendencySvgDistrictPanel');
    if (!container) return;
    const tendencyMap = districtSvgMapFor(viewState.tendencySvgChamber);
    const reuse = !!quick && tendencyQuickRepaint();
    if (!reuse) {
        HemiGameUI.clearView(container);
        viewState.tendencyDrawn = null;
    }
    if (!tendencyMap) {
        HemiGameUI.emptyNotice(container, i18n('sim.district.52'), true);
        if (panel) HemiGameUI.clearView(panel);
        return;
    }

    // 권역별 입력 중에는 지역구를 누르면 그 지역구가 속한 권역을 고르고, 지도는 권역 둘레로 묶어 보여 준다
    const regionMode = viewState.tendencySvgMode === 'region';
    const regionOf = (key) => simState.districtRegionMap[viewState.tendencySvgChamber]?.[key] ?? null;
    const onSelect = (key) => {
        if (regionMode) {
            const rid = regionOf(key);
            if (rid != null) viewState.tendencyRegionSelected = rid;
        }
        viewState.selectedDistrictKey = key;
        tendencyRenderMaps(true);
    };
    // 지도 바탕(지역구 아닌 곳)을 누르면 선택 해제
    const onDeselect = () => {
        if (viewState.selectedDistrictKey) clearSelectedDistrict();
    };

    if (!reuse) {
        const drawn = {
            chamber: viewState.tendencySvgChamber,
            map: tendencyMap,
            partyKey: tendencyPartyKey(),
            maps: [],
        };
        const overall = tendencySvgBuildOverallFill(),
            overallLive = { title: overall.getTitle };
        const overallWrap = document.createElement('div');
        overallWrap.style.cssText = 'margin-bottom:12px;';
        HemiGameUI.surface(
            overallWrap,
            <div style={HemiGameUI.style('color:#888;font-size:0.8rem;margin-bottom:4px;letter-spacing:1px;')}>
                {i18n('sim.district.53')}
            </div>
        );
        const overallMapDiv = document.createElement('div');
        overallWrap.appendChild(overallMapDiv);
        container.appendChild(overallWrap);
        renderDistrictSvgInto(overallMapDiv, {
            chamber: viewState.tendencySvgChamber,
            zoomKey: 'tendency:overall:' + viewState.tendencySvgChamber,
            clickable: true,
            getFill: overall.getFill,
            title: (k) => overallLive.title(k),
            defs: overall.defs,
            groupOf: regionMode ? regionOf : undefined,
            selectedKey: regionMode ? null : viewState.selectedDistrictKey,
            onClickKey: onSelect,
            onClickBackground: onDeselect,
        });

        drawn.maps.push({
            wrap: overallMapDiv,
            party: null,
            getFill: overall.getFill,
            live: overallLive,
            label: null,
        });

        const partyGroup = document.createElement('div');
        partyGroup.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:8px;';
        container.appendChild(partyGroup);
        livingParties().forEach((p) => {
            const pf = tendencySvgBuildPartyFill(p),
                live = { title: pf.getTitle };
            const pWrap = document.createElement('div');
            pWrap.style.cssText = 'margin-bottom:12px;';
            HemiGameUI.surface(
                pWrap,
                <div style={HemiGameUI.style('display:flex;align-items:center;gap:6px;margin-bottom:4px;')}>
                    {'\n                    '}
                    <span
                        style={HemiGameUI.style(
                            'width:10px;height:10px;background:' + p.color + ';border-radius:50%;flex-shrink:0;'
                        )}
                    ></span>
                    {'\n                    '}
                    <span style={HemiGameUI.style('color:#aaa;font-size:0.8rem;')}>
                        {HemiGameUI.content(p.name)}
                    </span>
                    {'\n                    '}
                    <span data-max={''} style={HemiGameUI.style('color:#666;font-size:0.72rem;margin-left:auto;')}>
                        {HemiGameUI.content(
                            pf.maxVal > 0
                                ? `${escapeHtmlText(i18n('sim.district.54'))} ${Math.round(pf.maxVal * 10) / 10}%`
                                : ''
                        )}
                    </span>
                    {'\n                '}
                </div>
            );
            const pMapDiv = document.createElement('div');
            pWrap.appendChild(pMapDiv);
            partyGroup.appendChild(pWrap);
            renderDistrictSvgInto(pMapDiv, {
                chamber: viewState.tendencySvgChamber,
                zoomKey: 'tendency:party:' + viewState.tendencySvgChamber + ':' + p.id,
                clickable: true,
                hideAbbr: true,
                getFill: pf.getFill,
                title: (k) => live.title(k),
                groupOf: regionMode ? regionOf : undefined,
                selectedKey: regionMode ? null : viewState.selectedDistrictKey,
                onClickKey: onSelect,
                onClickBackground: onDeselect,
            });
            drawn.maps.push({
                wrap: pMapDiv,
                party: p,
                getFill: pf.getFill,
                live,
                label: pWrap.querySelector('[data-max]'),
            });
        });
        if (!regionMode) viewState.tendencyDrawn = drawn;
    }

    if (!panel) return;
    const modeHtml = (
        <div className={'sub-tab-container-3'} style={HemiGameUI.style('margin-bottom:8px;')}>
            {'\n                    '}
            <button
                {...HemiGameUI.fields('button', {
                    class: 'sub-tab-btn-3 ' + (regionMode ? '' : 'active'),
                    ...HemiGameUI.props(HemiGameUI.bindControl('click', () => tendencySetSvgMode('district'))),
                })}
            >
                {i18n('sim.district.55')}
            </button>
            {'\n                    '}
            <button
                {...HemiGameUI.fields('button', {
                    class: 'sub-tab-btn-3 ' + (regionMode ? 'active' : ''),
                    ...HemiGameUI.props(HemiGameUI.bindControl('click', () => tendencySetSvgMode('region'))),
                })}
            >
                {i18n('sim.district.56')}
            </button>
            {'\n                '}
        </div>
    );
    if (regionMode) {
        HemiGameUI.surface(
            panel,
            <>
                {HemiGameUI.content(modeHtml)}
                {HemiGameUI.content(tendencyRegionPanelHtml())}
            </>
        );
        return;
    }
    const key = viewState.selectedDistrictKey;
    // 지도에서 직접 클릭하는 것 외에, 이름으로 바로 찾아 바꿀 수 있는 선택 목록 — 항상 표시
    const pickerHtml = (
        <>
            {'\n                '}
            <select
                {...HemiGameUI.fields('select', {
                    ...HemiGameUI.props(
                        HemiGameUI.bindControl('change', (field) => tendencySvgSelectDistrict(field.value))
                    ),
                    style: 'width:100%;box-sizing:border-box;background:#000;border:1px solid #333;color:var(--tno-neon);font-family:inherit;font-size:0.85rem;padding:6px;margin-bottom:8px;',
                })}
            >
                {'\n                    '}
                <option value={''}>{i18n('sim.district.57')}</option>
                {'\n                    '}
                {tendencyMap.shapes.map((s) => (
                    <option
                        {...HemiGameUI.fields('option', {
                            value: s.key,
                            ...HemiGameUI.props(s.key === key ? ' selected' : ''),
                        })}
                    >
                        {HemiGameUI.content(simState.districtNames.house[s.key] || s.key)}
                    </option>
                ))}
                {'\n                '}
            </select>
            {'\n            '}
        </>
    );
    if (!key || !tendencyMap.shapes.some((s) => s.key === key)) {
        HemiGameUI.surface(
            panel,
            <>
                {HemiGameUI.content(
                    <>
                        {HemiGameUI.content(modeHtml)}
                        {HemiGameUI.content(pickerHtml)}
                    </>
                )}
                {HemiGameUI.content(
                    <div
                        style={HemiGameUI.style(
                            'color:#444;font-size:0.78rem;text-align:center;padding:14px;border:1px solid #222;background:#0a0c10;'
                        )}
                    >
                        {i18n('sim.district.58')}
                    </div>
                )}
            </>
        );
        return;
    }
    const nm = simState.districtNames.house[key] || key;
    const seats = simState.districtSeatCounts[key]?.[viewState.tendencySvgChamber] || 0;
    const chLabel = {
        house: document.getElementById('houseNameInput')?.value || i18n('sim.contentSettings.5'),
        senate: document.getElementById('senateNameInput')?.value || i18n('sim.contentSettings.6'),
        third: document.getElementById('thirdNameInput')?.value || i18n('sim.contentSettings.7'),
    };
    const effT = districtTendencyFor(key, viewState.tendencySvgChamber);
    const regionHint =
        effT.source === 'region' ? (
            <div style={HemiGameUI.style('color:#8a8a5a;font-size:0.74rem;margin-bottom:6px;line-height:1.5;')}>
                {i18n('sim.district.59')} <b>{effT.region.name}</b>
                {i18n('sim.district.60')}
            </div>
        ) : effT.source === 'district' &&
          effT.region &&
          tendencyHasAny(simState.regionTendency[viewState.tendencySvgChamber]?.[effT.region.id]) ? (
            <div style={HemiGameUI.style('color:#666;font-size:0.74rem;margin-bottom:6px;')}>
                {i18n('sim.district.61', { region: effT.region.name })}
            </div>
        ) : (
            ''
        );
    HemiGameUI.surface(
        panel,
        <>
            {HemiGameUI.content(
                <>
                    {HemiGameUI.content(modeHtml)}
                    {HemiGameUI.content(pickerHtml)}
                </>
            )}
            {HemiGameUI.content(
                <>
                    {'\n                '}
                    <div
                        style={HemiGameUI.style(
                            'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;'
                        )}
                    >
                        {'\n                    '}
                        <span style={HemiGameUI.style('color:#888;font-size:0.78rem;')}>
                            {i18n('sim.district.16')}{' '}
                            <span style={HemiGameUI.style('color:var(--tno-neon);')}>
                                {HemiGameUI.content(nm)}
                            </span>
                        </span>
                        {'\n                    '}
                        <button
                            {...HemiGameUI.fields('button', {
                                ...HemiGameUI.props(
                                    HemiGameUI.bindControl('click', () => clearSelectedDistrict())
                                ),
                                style: 'background:transparent;border:1px solid #333;color:#888;padding:3px 8px;font-family:inherit;font-size:0.72rem;cursor:pointer;flex-shrink:0;',
                            })}
                        >
                            {i18n('sim.fraud.15')}
                        </button>
                        {'\n                '}
                    </div>
                    {'\n                '}
                    {seats <= 0 ? (
                        <div style={HemiGameUI.style('color:#664444;font-size:0.75rem;margin-bottom:6px;')}>
                            {i18n('sim.district.63', { ch: chLabel[viewState.tendencySvgChamber] })}
                        </div>
                    ) : (
                        ''
                    )}
                    {'\n                '}
                    {regionHint}
                    {'\n                '}
                    <div
                        style={HemiGameUI.style(
                            'display:grid;grid-template-columns:1fr 75px;gap:6px;padding:0 2px;margin-bottom:4px;color:#555;font-size:0.8rem;'
                        )}
                    >
                        {'\n                    '}
                        <span>{i18n('sim.fraud.33')}</span>
                        <span style={HemiGameUI.style('text-align:center;')}>{i18n('sim.district.46')}</span>
                        {'\n                '}
                    </div>
                    {'\n                '}
                    {livingParties().map((p) => (
                        <>
                            {'\n                    '}
                            <div
                                style={HemiGameUI.style(
                                    'display:grid;grid-template-columns:1fr 75px;gap:6px;margin-bottom:7px;align-items:center;'
                                )}
                            >
                                {'\n                        '}
                                <div
                                    style={HemiGameUI.style(
                                        'display:flex;align-items:center;gap:6px;min-width:0;'
                                    )}
                                >
                                    {'\n                            '}
                                    <span
                                        style={HemiGameUI.style(
                                            'width:10px;height:10px;background:' +
                                                p.color +
                                                ';border-radius:50%;flex-shrink:0;'
                                        )}
                                    ></span>
                                    {'\n                            '}
                                    <span
                                        style={HemiGameUI.style(
                                            'font-size:0.85rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;'
                                        )}
                                        title={HemiGameUI.label(p.name)}
                                    >
                                        {HemiGameUI.content(p.name)}
                                    </span>
                                    {'\n                        '}
                                </div>
                                {'\n                        '}
                                <input
                                    {...HemiGameUI.fields('input', {
                                        type: 'number',
                                        min: '0',
                                        max: '100',
                                        value:
                                            effT.source === 'region'
                                                ? ''
                                                : simState.districtSvgTendency[key]?.[
                                                      viewState.tendencySvgChamber
                                                  ]?.[p.id] || 0,
                                        ...HemiGameUI.props(
                                            effT.source === 'region'
                                                ? `placeholder="${Number(effT.values[p.id]) || 0}" data-region-fallback="1"`
                                                : ''
                                        ),
                                        style: 'width:100%;box-sizing:border-box;background:#000;border:1px solid #333;color:var(--tno-neon);font-family:inherit;font-size:0.9rem;padding:6px 4px;text-align:center;',
                                        ...HemiGameUI.props(
                                            HemiGameUI.bindControl('change', (field) => {
                                                districtSvgSetTendency(
                                                    key,
                                                    viewState.tendencySvgChamber,
                                                    p.id,
                                                    field.value
                                                );
                                                tendencyRenderMaps(true);
                                            })
                                        ),
                                    })}
                                />
                                {'\n                    '}
                            </div>
                            {'\n                '}
                        </>
                    ))}
                    {'\n                '}
                    {undecidedRowHtml(
                        simState.districtUndecided[key]?.[viewState.tendencySvgChamber] == null &&
                            effT.source === 'region'
                            ? {
                                  value: '',
                                  placeholder:
                                      Number(
                                          simState.regionUndecided[viewState.tendencySvgChamber]?.[effT.region.id]
                                      ) || 0,
                                  onchange: (field) => {
                                      districtSetUndecided(key, viewState.tendencySvgChamber, field.value);
                                      tendencyRenderMaps(true);
                                  },
                              }
                            : {
                                  value:
                                      Number(simState.districtUndecided[key]?.[viewState.tendencySvgChamber]) || 0,
                                  onchange: (field) => {
                                      districtSetUndecided(key, viewState.tendencySvgChamber, field.value);
                                      tendencyRenderMaps(true);
                                  },
                              },
                        simState.parties.reduce((a, p) => a + (Number(effT.values[p.id]) || 0), 0)
                    )}
                    {'\n            '}
                </>
            )}
        </>
    );
}

function tendencyRenderMaps(quick) {
    // quick: 성향 값 · 고른 지역구만 바뀜
    tendencyUpdateSvgChamberTabs();
    if (simState.districtMapMode === 'svg') {
        if (!drawMapLater('tendencyMaps')) tendencySvgRenderMaps(quick === true);
        return;
    }
    tendencyRenderViewButtons();
    const container = document.getElementById('tendencyMaps');
    if (!container) return;
    HemiGameUI.clearView(container);
    // 오프셋 캐시 초기화 (맵 크기가 바뀔 수 있으니)
    simState.parties.forEach((p) => {
        p._tendOffset = { x: null, y: null };
    });

    if (viewState.tendencyView === 'overall') {
        // 종합 지도만
        const allWrap = document.createElement('div');
        HemiGameUI.surface(
            allWrap,
            <div style={HemiGameUI.style('color:#888;font-size:0.8rem;margin-bottom:4px;letter-spacing:1px;')}>
                {i18n('sim.district.53')}
            </div>
        );
        const allCvs = document.createElement('canvas');
        allCvs.style.cssText = 'width:100%;display:block;background:#0a0c10;border:1px solid #222;cursor:default;';
        allWrap.appendChild(allCvs);
        container.appendChild(allWrap);
        requestAnimationFrame(() => {
            tendencyDrawMap(allCvs, '__all__');
        });
        return;
    }

    if (viewState.tendencyView !== 'all') {
        // 특정 정당 지도만
        const p = simState.parties.find((x) => x.id === viewState.tendencyView);
        if (p) {
            container.appendChild(tendencyBuildPartyWrap(p, null));
            return;
        }
        viewState.tendencyView = 'all'; // 대상 정당이 없으면 전체로 폴백
    }

    // 전체 뷰: 종합(전체 너비) + 당별 지도(2열 그리드)
    const allWrap = document.createElement('div');
    allWrap.style.cssText = 'margin-bottom:12px;';
    HemiGameUI.surface(
        allWrap,
        <div style={HemiGameUI.style('color:#888;font-size:0.8rem;margin-bottom:4px;letter-spacing:1px;')}>
            {i18n('sim.district.53')}
        </div>
    );
    const allCvs = document.createElement('canvas');
    allCvs.style.cssText = 'width:100%;display:block;background:#0a0c10;border:1px solid #222;cursor:default;';
    allWrap.appendChild(allCvs);
    container.appendChild(allWrap);

    const partyGroup = document.createElement('div');
    partyGroup.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:8px;';
    container.appendChild(partyGroup);

    livingParties().forEach((p) => {
        partyGroup.appendChild(tendencyBuildPartyWrap(p, allCvs));
    });

    requestAnimationFrame(() => {
        tendencyDrawMap(allCvs, '__all__');
    });
}
