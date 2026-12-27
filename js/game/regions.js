// ─────────────────────────────────────────
// 권역(region) 배정 UI — 국가 > 권역 탭: 지역구를 클릭해 권역으로 묶고, 권역별 득표율(자동/수동)을 관리
// ─────────────────────────────────────────
function regionSetChamber(ch) {
    viewState.regionPaintChamber = ch;
    renderRegionTab();
}

function regionAddRegion() {
    const ch = viewState.regionPaintChamber;
    if(!simState.regions[ch]) simState.regions[ch] = [];
    const palette = ['#00ffff','#ff00ff','#ffcc00','#66ff66','#ff6666','#6699ff','#ff9933','#cc66ff'];
    const color = palette[simState.regions[ch].length % palette.length];
    const r = { id: 'rg_'+Date.now()+'_'+Math.floor(Math.random()*1000), name: i18n('sim.district.123', { ch: simState.regions[ch].length+1 }), color };
    simState.regions[ch].push(r);
    viewState.regionActiveId = r.id;
    renderRegionTab();
}

function regionRemoveRegion(ch, id) {
    const removed = (simState.regions[ch]||[]).find(r => r.id === id);
    if(removed && removed.seatResults) {
        const seatKey = seatKeyFor(ch);
        Object.entries(removed.seatResults).forEach(([pid, n]) => {
            const party = simState.parties.find(p => String(p.id) === String(pid));
            if(party) party[seatKey] = Math.max(0, (party[seatKey] || 0) - (n || 0));
        });
        simulate(); refreshUI();
    }
    simState.regions[ch] = (simState.regions[ch]||[]).filter(r => r.id !== id);
    Object.keys(simState.districtRegionMap[ch]||{}).forEach(k => { if(simState.districtRegionMap[ch][k] === id) delete simState.districtRegionMap[ch][k]; });
    if(simState.regionVoteStore[ch]) delete simState.regionVoteStore[ch][id];
    if(viewState.regionActiveId === id) viewState.regionActiveId = (simState.regions[ch][0]||{}).id || null;
    renderRegionTab();
}

function regionUpdateField(ch, id, field, val) {
    const r = (simState.regions[ch]||[]).find(x => x.id === id);
    if(r) r[field] = val;
    renderRegionTab();
}

function regionSetActiveId(id) {
    viewState.regionActiveId = id;
    renderRegionTab();
}

function regionSetVoteMode(mode) {
    simState.regionVoteMode[viewState.regionPaintChamber] = mode;
    renderRegionTab();
}

// 지도/그리드에서 지역구를 클릭했을 때: 이미 선택된(칠하기) 권역에 속해 있으면 해제, 아니면 배정
function regionAssignDistrict(chamber, key) {
    if(!viewState.regionActiveId) return;
    if(!simState.districtRegionMap[chamber]) simState.districtRegionMap[chamber] = {};
    if(simState.districtRegionMap[chamber][key] === viewState.regionActiveId) delete simState.districtRegionMap[chamber][key];
    else simState.districtRegionMap[chamber][key] = viewState.regionActiveId;
}

function renderRegionTab() {
    const chambers = chamberList();
    ['house','senate','third'].forEach(c => {
        const btn = document.getElementById('innerTabRegion'+c.charAt(0).toUpperCase()+c.slice(1));
        if(btn) { btn.style.display = chambers.includes(c) ? '' : 'none'; btn.textContent = chamberDisplayName(c); }
    });
    if(!chambers.includes(viewState.regionPaintChamber)) viewState.regionPaintChamber = chambers[0] || 'house';
    ['house','senate','third'].forEach(c => {
        document.getElementById('innerTabRegion'+c.charAt(0).toUpperCase()+c.slice(1))?.classList.toggle('active', c===viewState.regionPaintChamber);
    });
    const ch = viewState.regionPaintChamber;
    if(!simState.regions[ch]) simState.regions[ch] = [];
    if(viewState.regionActiveId && !simState.regions[ch].some(r => r.id === viewState.regionActiveId)) viewState.regionActiveId = null;
    if(!viewState.regionActiveId && simState.regions[ch].length > 0) viewState.regionActiveId = simState.regions[ch][0].id;

    document.getElementById('regionVoteModeAutoBtn')?.classList.toggle('active', simState.regionVoteMode[ch] !== 'manual');
    document.getElementById('regionVoteModeManualBtn')?.classList.toggle('active', simState.regionVoteMode[ch] === 'manual');

    renderRegionList();
    renderRegionSeatPanel();
    renderRegionManualVotePanel();
    renderRegionMap();
}

function renderRegionList() {
    const ch = viewState.regionPaintChamber;
    const container = document.getElementById('regionList');
    if(!container) return;
    const list = simState.regions[ch] || [];
    if(list.length === 0) {
        container.innerHTML = `<div style="color:#444;font-size:0.8rem;padding:10px;text-align:center;border:1px solid #222;background:#0a0c10;">${escapeHtmlText(i18n('sim.district.124'))}</div>`;
        return;
    }
    container.innerHTML = list.map(r => {
        const count = Object.values(simState.districtRegionMap[ch]||{}).filter(v => v === r.id).length;
        const active = r.id === viewState.regionActiveId;
        return `
                <div class="card-item${active ? ' region-active' : ''}" style="--region-color:${r.color};border-left-color:${r.color};display:flex;align-items:center;gap:8px;margin-bottom:6px;padding:6px 8px;cursor:pointer;" onclick="regionSetActiveId('${r.id}')" title="${active ? escapeHtmlText(i18n('sim.district.125')) : escapeHtmlText(i18n('sim.district.126'))}">
                    <input type="color" value="${r.color}" onclick="event.stopPropagation()" onchange="regionUpdateField('${ch}','${r.id}','color',this.value)" style="width:28px;height:28px;padding:0;border:1px solid #333;background:none;cursor:pointer;flex-shrink:0;">
                    <input type="text" value="${r.name}" onclick="event.stopPropagation()" onchange="regionUpdateField('${ch}','${r.id}','name',this.value)"
                        style="flex:1;min-width:0;background:#000;border:1px solid #2a2a2a;color:#e0e0e0;font-family:inherit;font-size:0.9rem;padding:5px 8px;box-sizing:border-box;">
                    ${active ? `<span class="region-active-badge" style="flex-shrink:0;">${escapeHtmlText(i18n('sim.district.127'))}</span>` : ''}
                    <span style="color:#666;font-size:0.75rem;flex-shrink:0;">${escapeHtmlText(i18n('sim.district.128', { count }))}</span>
                    <button onclick="event.stopPropagation();regionRemoveRegion('${ch}','${r.id}')" style="background:transparent;border:1px solid #333;color:#a55;font-family:inherit;font-size:0.75rem;padding:3px 8px;cursor:pointer;flex-shrink:0;">${escapeHtmlText(i18n('common.delete'))}</button>
                </div>`;
    }).join('');
}

function renderRegionManualVotePanel() {
    const ch = viewState.regionPaintChamber;
    const panel = document.getElementById('regionVoteManualPanel');
    if(!panel) return;
    if(simState.regionVoteMode[ch] !== 'manual') { panel.innerHTML = ''; return; }
    const list = simState.regions[ch] || [];
    if(list.length === 0) { panel.innerHTML = `<div style="color:#444;font-size:0.78rem;">${escapeHtmlText(i18n('sim.union.46'))}</div>`; return; }
    if(!simState.regionVoteStore[ch]) simState.regionVoteStore[ch] = {};
    const inKey = inKeyFor(ch);
    const votingParties = livingParties().filter(p => p.ideologyId !== IND_IDEOLOGY_ID && p[inKey]);
    panel.innerHTML = list.map(r => {
        if(!simState.regionVoteStore[ch][r.id]) simState.regionVoteStore[ch][r.id] = {};
        const store = simState.regionVoteStore[ch][r.id];
        return `
                <div style="margin-bottom:10px;padding:8px;background:#0a0c10;border:1px solid #222;">
                    <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;">
                        <span style="width:9px;height:9px;background:${r.color};border-radius:50%;flex-shrink:0;"></span>
                        <span style="color:#aaa;font-size:0.85rem;">${r.name}</span>
                    </div>
                    ${votingParties.map(p => `
                        <div style="display:grid;grid-template-columns:1fr 75px;gap:6px;margin-bottom:5px;align-items:center;">
                            <div style="display:flex;align-items:center;gap:6px;min-width:0;">
                                <span style="width:8px;height:8px;background:${p.color};border-radius:50%;flex-shrink:0;"></span>
                                <span style="font-size:0.82rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${p.name}">${p.name}</span>
                            </div>
                            <input type="number" min="0" max="100" value="${store[p.id]?.prob||0}"
                                style="width:100%;box-sizing:border-box;background:#000;border:1px solid var(--tno-border);color:var(--tno-neon);font-family:inherit;font-size:0.85rem;padding:4px;text-align:center;"
                                onchange="regionSetManualVote('${ch}','${r.id}','${p.id}', parseFloat(this.value)||0)">
                        </div>
                    `).join('')}
                </div>`;
    }).join('');
}

function regionSetManualVote(ch, regionId, partyId, val) {
    if(!simState.regionVoteStore[ch]) simState.regionVoteStore[ch] = {};
    if(!simState.regionVoteStore[ch][regionId]) simState.regionVoteStore[ch][regionId] = {};
    simState.regionVoteStore[ch][regionId][partyId] = { prob: val };
}

// 지도(맵) 렌더링 — 지역구 시스템에 따라 SVG 지도 또는 육각형 그리드로 분기
function renderRegionMap() {
    const wrap = document.getElementById('regionMapWrap');
    if(!wrap) return;
    const ch = viewState.regionPaintChamber;
    if(simState.districtMapMode === 'svg') {
        if(!districtSvgMapFor(ch)) { wrap.innerHTML = `<div style="text-align:center;color:#444;font-size:0.85rem;padding:30px 10px;">${escapeHtmlText(i18n('sim.district.52'))}</div>`; return; }
        wrap.innerHTML = '';
        renderDistrictSvgInto(wrap, {
            chamber: ch,
            clickable: true,
            innerGlow: true,
            getFill: key => {
                if(!simState.districtGrid[ch][key]) return 'transparent';
                const regionId = simState.districtRegionMap[ch]?.[key];
                const region = (simState.regions[ch]||[]).find(r => r.id === regionId);
                // 미배정 칸: 라이트 모드는 흰 바탕에서 보이도록 어두운 회색, 다크/네온은 밝은 회색
                return region ? region.color : (document.documentElement.getAttribute('data-theme-mode') === 'light' ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.25)');
            },
            // 미배정 칸도 권역과 같은 결로 — 빛 효과 없는 단색 + 옅은 경계선 (어느 칸인지는 보이게)
            ungroupedFill: key => !simState.districtGrid[ch][key] ? 'transparent'
                : (document.documentElement.getAttribute('data-theme-mode') === 'light' ? '#e4e6ea' : '#2b2f3a'),
            ungroupedStroke: document.documentElement.getAttribute('data-theme-mode') === 'light' ? '#b8bcc4' : '#4d5462',
            // 같은 권역의 지역구끼리는 경계선을 지우고 권역 둘레만 그린다
            groupOf: key => {
                if(!simState.districtGrid[ch][key]) return null;
                const regionId = simState.districtRegionMap[ch]?.[key];
                return (simState.regions[ch]||[]).some(r => r.id === regionId) ? regionId : null;
            },
            title: key => {
                const nm = simState.districtNames.house[key] || key;
                if(!simState.districtGrid[ch][key]) return i18n('sim.district.129', { nm });
                const regionId = simState.districtRegionMap[ch]?.[key];
                const region = (simState.regions[ch]||[]).find(r => r.id === regionId);
                return `${nm}${region ? ' — '+region.name : (" " + i18n('sim.district.130'))}`;
            },
            onClickKey: key => {
                if(!simState.districtGrid[ch][key]) return;
                regionAssignDistrict(ch, key);
                renderRegionTab();
            }
        });
        return;
    }
    // 육각형 그리드 모드
    wrap.innerHTML = '<canvas id="regionHexCanvas" style="width:100%;display:block;background:#0a0c10;border:1px solid #222;cursor:crosshair;"></canvas>';
    const cvs = document.getElementById('regionHexCanvas');
    regionDrawHexMap(cvs, ch);
    regionBindHexMapEvents(cvs, ch);
}

function regionChamberKeys(chamber) {
    return Object.keys(simState.districtGrid[chamber] || {});
}
function regionGetBounds(chamber) {
    const keys = regionChamberKeys(chamber);
    if(keys.length === 0) return null;
    let minQ=Infinity, maxQ=-Infinity, minR=Infinity, maxR=-Infinity;
    keys.forEach(k => {
        const [q,r] = k.split(',').map(Number);
        if(q<minQ) minQ=q; if(q>maxQ) maxQ=q;
        if(r<minR) minR=r; if(r>maxR) maxR=r;
    });
    return { minQ, maxQ, minR, maxR };
}

function regionDrawHexMap(cvs, chamber) {
    const keys = regionChamberKeys(chamber);
    const w = cvs.clientWidth || 260;
    const bounds = regionGetBounds(chamber);
    if(!bounds) { cvs.width=w; cvs.height=60; const c=cvs.getContext('2d'); c.fillStyle=tc('#333', '--m-text-3'); c.font='12px monospace'; c.fillText(i18n('sim.district.35'),8,35); return; }
    const { minQ, maxQ, minR, maxR } = bounds;
    const spanQ = maxQ - minQ + 1, spanR = maxR - minR + 1;
    const sizeByW = w / (spanQ * 1.5 + 0.5);
    const sizeByH = (w * 1.2) / (spanR * Math.sqrt(3) + Math.sqrt(3)/2 + 1);
    const size = Math.min(sizeByW, sizeByH, 20);
    const totalH = Math.ceil(size * (spanR * Math.sqrt(3) + Math.sqrt(3)) + size * 2);
    cvs.width = w; cvs.height = Math.max(totalH, 60);
    const cq = (minQ + maxQ) / 2, cr = (minR + maxR) / 2;
    const offX = cvs.width/2  - size * (3/2 * cq);
    const offY = cvs.height/2 - size * (Math.sqrt(3)/2 * cq + Math.sqrt(3) * cr);
    cvs._regionOffset = { x: offX, y: offY, size };

    const ctx = cvs.getContext('2d');
    ctx.clearRect(0,0,cvs.width,cvs.height);
    keys.forEach(key => {
        const [q,r] = key.split(',').map(Number);
        const [cx,cy] = districtAxialToPixel(q, r, size, offX, offY);
        const corners = districtHexCorners(cx, cy, size*0.93);
        ctx.beginPath();
        ctx.moveTo(...corners[0]);
        corners.slice(1).forEach(c=>ctx.lineTo(...c));
        ctx.closePath();
        const regionId = simState.districtRegionMap[chamber]?.[key];
        const region = (simState.regions[chamber]||[]).find(r => r.id === regionId);
        if(region) {
            ctx.fillStyle = region.color;
            ctx.fill();
            const isActive = region.id === viewState.regionActiveId;
            ctx.strokeStyle = isActive ? '#fff' : region.color;
            ctx.lineWidth = isActive ? 2 : 1;
            ctx.stroke();
        } else {
            ctx.fillStyle = tc('#111', '--m-surface-3'); ctx.fill();
            ctx.strokeStyle = tc('#333', '--m-border'); ctx.lineWidth = 0.8; ctx.stroke();
        }
    });
}

function regionBindHexMapEvents(cvs, chamber) {
    if(!cvs || cvs._regionBound) return;
    cvs._regionBound = true;
    let painting = false, middleDrag = false, mx=0, my=0, paintMode = 'assign';
    cvs.addEventListener('mousedown', e => {
        if(e.button===1) { middleDrag=true; mx=e.offsetX; my=e.offsetY; e.preventDefault(); return; }
        if(e.button===0 && viewState.regionActiveId) {
            const off = cvs._regionOffset; if(!off) return;
            const [q,r] = districtPixelToAxial(e.offsetX, e.offsetY, off.size, off.x, off.y);
            const key = `${q},${r}`;
            if(!simState.districtGrid[chamber][key]) return;
            painting = true;
            paintMode = (simState.districtRegionMap[chamber]?.[key] === viewState.regionActiveId) ? 'erase' : 'assign';
            if(paintMode === 'erase') delete simState.districtRegionMap[chamber][key];
            else { if(!simState.districtRegionMap[chamber]) simState.districtRegionMap[chamber]={}; simState.districtRegionMap[chamber][key] = viewState.regionActiveId; }
            regionDrawHexMap(cvs, chamber);
        }
    });
    cvs.addEventListener('mousemove', e => {
        if(middleDrag) {
            const off = cvs._regionOffset; if(!off) return;
            off.x += e.offsetX-mx; off.y += e.offsetY-my;
            mx = e.offsetX; my = e.offsetY;
            regionDrawHexMap(cvs, chamber);
            return;
        }
        if(painting && viewState.regionActiveId) {
            const off = cvs._regionOffset; if(!off) return;
            const [q,r] = districtPixelToAxial(e.offsetX, e.offsetY, off.size, off.x, off.y);
            const key = `${q},${r}`;
            if(!simState.districtGrid[chamber][key]) return;
            if(paintMode === 'erase') { if(simState.districtRegionMap[chamber]?.[key]===viewState.regionActiveId) delete simState.districtRegionMap[chamber][key]; }
            else { if(!simState.districtRegionMap[chamber]) simState.districtRegionMap[chamber]={}; simState.districtRegionMap[chamber][key] = viewState.regionActiveId; }
            regionDrawHexMap(cvs, chamber);
        }
    });
    cvs.addEventListener('mouseup', () => { if(painting) { painting=false; renderRegionList(); } middleDrag=false; });
    cvs.addEventListener('mouseleave', () => { if(painting) { painting=false; renderRegionList(); } middleDrag=false; });
}
