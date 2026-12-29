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
    const counts = new Map();
    for (const id of Object.values(simState.districtRegionMap[ch] || {})) counts.set(id, (counts.get(id) || 0) + 1);
    HemiGameUI.regionList(container, {
        items: list.map(r => ({ id:r.id, color:r.color, name:r.name, count:counts.get(r.id) || 0 })),
        active: viewState.regionActiveId, t:i18n, select:regionSetActiveId,
        update: (id, field, value) => regionUpdateField(ch, id, field, value),
        remove: id => regionRemoveRegion(ch, id)
    });
}

function renderRegionManualVotePanel() {
    const ch = viewState.regionPaintChamber;
    const panel = document.getElementById('regionVoteManualPanel');
    if(!panel) return;
    const hidden = simState.regionVoteMode[ch] !== 'manual';
    const list = hidden ? [] : simState.regions[ch] || [];
    const parties = livingParties().filter(p => p.ideologyId !== IND_IDEOLOGY_ID && p[inKeyFor(ch)]);
    HemiGameUI.regionValues(panel, { hidden, t:i18n,
        rows: list.map(r => ({ id:r.id, color:r.color, name:r.name,
            parties: parties.map(p => ({ id:p.id, color:p.color, name:p.name,
                value:simState.regionVoteStore[ch]?.[r.id]?.[p.id]?.prob || 0 })) })),
        change: (id, party, v) => regionSetManualVote(ch, id, party, parseFloat(v) || 0)
    });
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
        if(!districtSvgMapFor(ch)) { HemiGameUI.surface(wrap, `<div style="text-align:center;color:#444;font-size:0.85rem;padding:30px 10px;">${escapeHtmlText(i18n('sim.district.52'))}</div>`); return; }
        HemiGameUI.surface(wrap, '');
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
    HemiGameUI.surface(wrap, '<canvas id="regionHexCanvas" style="width:100%;display:block;background:#0a0c10;border:1px solid #222;cursor:crosshair;"></canvas>');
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
