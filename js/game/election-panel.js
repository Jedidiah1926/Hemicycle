// ─────────────────────────────────────────
// 선거 결과 view 전환
// ─────────────────────────────────────────
function elecSetView(view, chamber) {
    const suf = chamber.charAt(0).toUpperCase() + chamber.slice(1);
    const arcDiv  = document.getElementById('elecViewArc'+suf);
    const distDiv = document.getElementById('elecViewDistrict'+suf);
    const arcBtn  = document.getElementById('elecViewArcBtn'+suf);
    const distBtn = document.getElementById('elecViewDistrictBtn'+suf);
    if(!arcDiv) return;
    if(view === 'arc') {
        arcDiv.style.display=''; distDiv.style.display='none';
        arcBtn.style.background='var(--tno-neon)'; arcBtn.style.color='#000'; arcBtn.style.borderColor='var(--tno-neon)';
        distBtn.style.background='transparent'; distBtn.style.color='#555'; distBtn.style.borderColor='#333';
    } else {
        arcDiv.style.display='none'; distDiv.style.display='';
        distBtn.style.background='var(--tno-neon)'; distBtn.style.color='#000'; distBtn.style.borderColor='var(--tno-neon)';
        arcBtn.style.background='transparent'; arcBtn.style.color='#555'; arcBtn.style.borderColor='#333';
    }
}

// ─────────────────────────────────────────
// 선거 하위탭 전환
// ─────────────────────────────────────────
// 여론 하위 탭 (성향 · 지지율). 지역구 · 권역은 1.6.0부터 국가 › 지역구 지도 · 국가 › 권역 — 예전 호출은 그쪽으로 보낸다
function elecSwitchSub(sub) {
    if(sub === 'district') { switchSubTab('nation', 'territory'); return; }
    if(sub === 'region') { switchSubTab('nation', 'regions'); return; }
    // 종합 · 시민 성향(tendency) · 시민 지지율(prob) · 이민자 성향(mtendency) · 이민자 지지율(mprob)
    // 이민자 탭은 시민 탭과 같은 화면을 쓰고, 그 화면이 이민자 성향을 고치도록 js/people.js가 데이터를 바꿔 끼운다 (HemiOpinionLayer)
    const OPINION_SUBS = ['overview','tendency','prob','mtendency','mprob'];
    if(!OPINION_SUBS.includes(sub)) sub = 'overview';
    const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
    const view = sub === 'mtendency' ? 'tendency' : sub === 'mprob' ? 'prob' : sub;
    if(typeof window.HemiOpinionLayer === 'function') window.HemiOpinionLayer(sub === 'mtendency' || sub === 'mprob' ? 'migrant' : 'citizen', sub);
    OPINION_SUBS.forEach(s => document.getElementById(`elecSubTab${cap(s)}`)?.classList.toggle('active', s===sub));
    ['overview','tendency','prob'].forEach(s => document.getElementById(`elecSub${cap(s)}`)?.classList.toggle('active', s===view));
    sub = view;
    if(sub === 'overview') {
        if(typeof window.HemiOpinionOverview === 'function') window.HemiOpinionOverview();
        const activeDispTab = document.querySelector('.disp-tab-btn.active')?.dataset.tab;
        if(activeDispTab === 'district' || activeDispTab === 'tendency' || activeDispTab === 'region') switchDispTab('house');
    }
    if(sub === 'prob') elecRenderList();
    if(sub === 'tendency') {
        document.getElementById('dispTabTendency').style.display = '';
        switchDispTab('tendency');
        setTimeout(() => { tendencyRenderMaps(); }, 80);
    }
    if(sub === 'prob') {
        // 지지율 탭은 지역구/성향 지도와 무관하므로, 그 지도들이 우측 패널에 남아 보이던 상태였다면 다른 탭으로 전환
        const activeDispTab = document.querySelector('.disp-tab-btn.active')?.dataset.tab;
        if(activeDispTab === 'district' || activeDispTab === 'tendency' || activeDispTab === 'region') switchDispTab('house');
    }
}
// 여론 탭을 열 때 지금 고른 하위 탭(처음엔 성향)의 화면을 그린다
function elecActiveSub() {
    const btn = document.querySelector('#mainContentElection > .sub-tab-container .sub-tab-btn.active');
    return btn ? btn.id.replace(/^elecSubTab/, '').toLowerCase() : 'overview';
}
// 국가 › 지역구 지도: 오른쪽에 지역구 지도, 왼쪽에 지역구 편집 (성향 탭에서 골라 둔 지역구가 있으면 그 편집 칸을 이어서 보여 준다)
function showTerritoryTab() {
    document.getElementById('dispTabDistrict').style.display = '';
    switchDispTab('district');
    districtUpdateModeUI();
    setTimeout(() => { districtInitCanvas(); }, 80);
    renderDistrictListPanel();
    districtRenderNamePanel();
}
// 국가 › 권역: 오른쪽에 권역 지도
function showRegionsTab() {
    document.getElementById('dispTabRegion').style.display = '';
    switchDispTab('region');
    setTimeout(() => { renderRegionTab(); }, 80);
}

function buildParliamentMap(chamberType) {
    const total = parseInt(document.getElementById(chamberType==='senate'?'senateTotal':chamberType==='third'?'thirdTotal':'houseTotal').value)||0;
    const highlightGov = document.getElementById('chkGovHighlight').checked;
    const seatKey = seatKeyFor(chamberType);
    const rulingCoal = simState.coalitions.find(c=>c.isRuling);
    let map = [];
    simState.parties.filter(p => p[inKeyFor(chamberType)]).forEach(p => {
        const cnt = p[seatKey];
        const coal = simState.coalitions.find(c=>c.members.includes(p.id));
        const isPartyRuling = p.isRuling;
        const isCoalRuling  = !isPartyRuling && (coal && coal.isRuling);
        const isGov = isPartyRuling || isCoalRuling;
        const isExtSupport = !isGov && rulingCoal && rulingCoal.externalSupporters?.includes(p.id);
        // 각외협력 정당은 (다른 연정 소속이더라도) 그 연정 카드가 아니라 각외협력 항목으로 별도 집계
        const effectiveCoal = (isExtSupport || (isPartyRuling && !(coal && coal.isRuling))) ? null : coal;
        let stroke = highlightGov&&isGov ? govHl('var(--tno-gold)') : (effectiveCoal?effectiveCoal.color:null);
        let strokeDashed = false;
        if(isExtSupport && rulingCoal) { stroke = highlightGov ? govHl('#ffd700') : rulingCoal.color; strokeDashed = true; }

        // 파벌 의석 배분
        const factions = (p.factions||[]).filter(f=>(f[seatKey]||0)>0);
        if(factions.length > 0) {
            let placed = 0;
            factions.forEach(f => {
                const fc = factionSeatColor(p, f);
                const fKey = `${p.id}__${f.id}`;
                const fCoal = simState.coalitions.find(c=>c.members.includes(fKey));
                const fCoalRuling = !isPartyRuling && (fCoal && fCoal.isRuling);
                const fIsGov = isPartyRuling || fCoalRuling;
                const fEffCoal = (isPartyRuling && !(fCoal && fCoal.isRuling)) ? null : fCoal;
                const fStroke = highlightGov&&fIsGov ? govHl('var(--tno-gold)') : (fEffCoal?fEffCoal.color:null);
                for(let k=0; k<(f[seatKey]||0); k++){
                    if(map.length>=total) break;
                    map.push({color:fc, partyName:p.name, factionName:f.name, partyStatus:p.status||'active',
                        ideology:ideologyName(f.ideologyId)||ideologyName(p.ideologyId)||'?',
                        coalitionName:fEffCoal?.name, strokeColor:fStroke, isRuling:fIsGov, externalSupport:isExtSupport?(rulingCoal.externalSupportLabel||i18n('sim.auto.23')):false});
                }
                placed += f[seatKey]||0;
            });
            // 파벌 합계 < 당 의석이면 나머지는 당 색으로
            for(let k=placed; k<cnt; k++){
                if(map.length>=total) break;
                map.push({color:p.color, partyName:p.name, factionName:null, partyStatus:p.status||'active',
                    ideology:ideologyName(p.ideologyId)||'?',
                    coalitionName:effectiveCoal?.name, strokeColor:stroke, strokeDashed, isRuling:isGov, externalSupport:isExtSupport?(rulingCoal.externalSupportLabel||i18n('sim.auto.23')):false});
            }
        } else {
            for(let k=0;k<cnt;k++){
                if(map.length>=total) break;
                map.push({color:p.color, partyName:p.name, factionName:null, partyStatus:p.status||'active',
                    ideology:ideologyName(p.ideologyId)||'?',
                    coalitionName:effectiveCoal?.name, strokeColor:stroke, strokeDashed, isRuling:isGov, externalSupport:isExtSupport?(rulingCoal.externalSupportLabel||i18n('sim.auto.23')):false});
            }
        }
    });
    while(map.length<total) map.push({color:'#222',partyName:'Vacant',factionName:null,ideology:'-',strokeColor:'#333',isRuling:false,externalSupport:false});
    return map;
}

// ── 이름 반영 ───────────────────────────
function elecUpdateLabels() {
    const hName = document.getElementById('houseNameInput')?.value || i18n('sim.contentSettings.5');
    const sName = document.getElementById('senateNameInput')?.value || i18n('sim.contentSettings.6');
    const tName = document.getElementById('thirdNameInput')?.value || i18n('sim.contentSettings.7');
    const isBi  = hasSenateChamber();
    const isTri = hasThirdChamber();
    const hBtn  = document.getElementById('dispTabHouse');
    const sBtn  = document.getElementById('dispTabSenate');
    const tBtn  = document.getElementById('dispTabThird');
    const hl    = document.getElementById('elecHouseLabel');
    const sl    = document.getElementById('elecSenateLabel');
    const tl    = document.getElementById('elecThirdLabel');
    const bl    = document.getElementById('elecBothLabel');
    const sw    = document.getElementById('elecSenateWrap');
    const tw    = document.getElementById('elecThirdWrap');
    const bw    = document.getElementById('elecBothWrap');
    if(hBtn) hBtn.textContent = hName;
    if(sBtn) sBtn.textContent = sName;
    if(tBtn) tBtn.textContent = tName;
    if(hl)   hl.textContent   = hName;
    if(sl)   sl.textContent   = sName;
    if(tl)   tl.textContent   = tName;
    if(bl)   bl.textContent   = i18n('sim.contentVote.21');
    const probH = document.getElementById('innerTabElecProbHouse');
    const probS = document.getElementById('innerTabElecProbSenate');
    const probT = document.getElementById('innerTabElecProbThird');
    if(probH) probH.textContent = hName;
    if(probS) probS.textContent = sName;
    if(probT) probT.textContent = tName;
    const dcH = document.getElementById('districtChamberHouseLabel');
    const dcS = document.getElementById('districtChamberSenateLabel');
    const dcT = document.getElementById('districtChamberThirdLabel');
    if(dcH) dcH.textContent = hName;
    if(dcS) dcS.textContent = sName;
    if(dcT) dcT.textContent = tName;
    if(sw)   sw.style.display = isBi ? '' : 'none';
    if(tw)   tw.style.display = isTri ? '' : 'none';
    if(bw)   bw.style.display = isBi ? '' : 'none';
    // 단원제: 선거 대상 선택 그룹 자체를 숨김 (선택할 게 없으므로)
    const elecGroup = document.getElementById('elecChamberSelectGroup');
    if(elecGroup) elecGroup.style.display = isBi ? '' : 'none';
    if(!isBi) {
        document.querySelector('input[name="elecTarget"][value="house"]').checked = true;
        const senateChk = document.querySelector('input[name="elecTarget"][value="senate"]');
        if(senateChk) senateChk.checked = false;
        const thirdChk = document.querySelector('input[name="elecTarget"][value="third"]');
        if(thirdChk) thirdChk.checked = false;
        const allChk = document.getElementById('elecTargetAll');
        if(allChk) allChk.checked = false;
    }
}

// ── 정당 목록 렌더 ─────────────────────
// 색상이 어두운지 판단 (HSP 밝기)
function elecIsColorDark(hex) {
    const r = parseInt(hex.slice(1,3),16);
    const g = parseInt(hex.slice(3,5),16);
    const b = parseInt(hex.slice(5,7),16);
    const hsp = Math.sqrt(0.299*r*r + 0.587*g*g + 0.114*b*b);
    return hsp < 128;
}

// 통합 바 업데이트 — 존재하는 모든 원의 바 인스턴스를 전부 갱신한다
// (지지율 탭의 설정용 바 + 선거 탭의 읽기전용 바가 동시에 DOM에 있을 수 있음)
function elecUpdateAllBars() {
    chamberList().forEach(c => updateProbBar(c));
    elecRenderFactionSplits(viewState.elecProbChamber);
}

// 특정 원(chamber)의 지지율 바 세그먼트/오차/레이블을 갱신한다.
// 같은 chamber를 가리키는 바 인스턴스가 여러 개 동시에 존재할 수 있어(설정용+읽기전용),
// document 전역이 아니라 [data-chamber] 컨테이너 단위로 찾아 전부 갱신한다.
function updateProbBar(chamber) {
    const store = simState.elecStore[chamber] || {};
    const inKey = inKeyFor(chamber);
    // 활동 금지된 정당은 저장된 수치와 무관하게 실제 반영(막대·계산)에서는 0으로 취급
    const allEntries = [
        ...livingParties().filter(p => p[inKey]).map(p => ({ id: p.id, prob: p.status==='banned' ? 0 : Math.max(0, store[p.id]?.prob||0), color: p.color })),
        { id: '__swing__', prob: Math.max(0, store['__swing__']?.prob||0), color: null }
    ];
    const total = allEntries.reduce((s,e)=>s+e.prob,0) || 1;

    // 각 세그먼트 위치/너비 계산 — 정당이 많으면 작은 정당의 칸이 구분선에 가려 사라지므로, 지지율이 있으면 막대의 1%는 차지하게 한다
    const MIN_SEG = 1;
    const isTiny = e => e.prob > 0 && e.prob / total * 100 < MIN_SEG;
    const tiny = allEntries.filter(isTiny);
    const rest = total - tiny.reduce((s,e)=>s+e.prob,0), room = 100 - tiny.length * MIN_SEG;
    let cursor = 0;
    const segs = allEntries.map(e => {
        const pct = isTiny(e) ? MIN_SEG : e.prob > 0 ? e.prob / rest * room : 0;
        const pos = cursor;
        cursor += pct;
        return { ...e, pct, pos };
    });

    document.querySelectorAll(`.elec-prob-bar[data-chamber="${chamber}"]`).forEach(barEl => {
        // 막대 안에 숫자가 들어가지 않는 정당도 지지율을 볼 수 있게 범례에 모두 적는다
        barEl.querySelectorAll('.elec-legend-pct').forEach(lg => {
            const seg = segs.find(x => String(x.id) === lg.dataset.id);
            lg.textContent = seg && seg.prob > 0 ? +seg.prob.toFixed(seg.prob < 0.1 ? 2 : 1) + '%' : '';
        });
        barEl.querySelectorAll('.elec-legend-split').forEach(lg => {
            const seg = segs.find(x => String(x.id) === lg.dataset.id);
            const fs = seg && factionSupportShares(simState.parties.find(p => p.id === seg.id), chamber);
            lg.textContent = fs ? '(' + fs.map(f => `${f.name} ${(seg.prob * f.share).toFixed(1)}%`).join(' · ') + ')' : '';
        });
        segs.forEach(seg => {
            const errRaw = Math.max(0, store[seg.id]?.err||0);
            const errPct = errRaw / total * 100;

            // 세그먼트 바
            const el = barEl.querySelector(`.elec-seg[data-id="${seg.id}"]`);
            if(el) {
                el.style.left = seg.pos + '%'; el.style.width = seg.pct + '%';
                el.style.borderRightWidth = seg.pct > 0 ? '1px' : '0'; // 0%인 정당의 구분선이 겹쳐 보이지 않게
                // 파벌 나눠서: 정당 칸 안을 파벌 몫대로 나눠 칠한다
                const fs = seg.id !== '__swing__' ? factionSupportShares(simState.parties.find(p => p.id === seg.id), chamber) : null;
                el.style.display = fs ? 'flex' : '';
                el.innerHTML = fs ? fs.map((f, i) => `<span title="${escapeHtmlText(f.name)} ${(seg.prob * f.share).toFixed(1)}%" style="height:100%;width:${f.share * 100}%;background:${f.color};${i ? 'border-left:1px dashed rgba(0,0,0,0.55);' : ''}box-sizing:border-box;"></span>`).join('') : '';
            }

            // 레이블 색상: 어두운 색이면 흰색, 밝으면 검정
            const lbl = barEl.querySelector(`.elec-seg-lbl[data-id="${seg.id}"]`);
            if(lbl) {
                const isDark = seg.color ? elecIsColorDark(seg.color) : true;
                lbl.style.color = isDark ? '#fff' : '#000';
                lbl.style.textShadow = isDark ? '0 0 3px rgba(0,0,0,0.8)' : 'none';
                if(seg.pct > 4) {
                    lbl.style.left = seg.pos + '%';
                    lbl.style.width = seg.pct + '%';
                    lbl.textContent = seg.prob.toFixed(1) + '%';
                    lbl.style.opacity = '1';
                } else {
                    lbl.style.opacity = '0';
                }
            }

            // 오차범위: 절반씩 양옆, 한쪽 공간 부족하면 반대편으로 넘김
            const half       = errPct / 2;
            const leftSpace  = seg.pos;                    // 왼쪽 가용 공간
            const rightSpace = 100 - (seg.pos + seg.pct);  // 오른쪽 가용 공간

            let errLeft  = Math.min(half, leftSpace);
            let errRight = Math.min(half, rightSpace);
            // 부족분 반대편으로
            errLeft  = Math.min(errLeft  + Math.max(0, half - errRight), leftSpace);
            errRight = Math.min(errRight + Math.max(0, half - Math.min(half, leftSpace)), rightSpace);

            const elL = barEl.querySelector(`.elec-seg-err-l[data-id="${seg.id}"]`);
            const elR = barEl.querySelector(`.elec-seg-err-r[data-id="${seg.id}"]`);

            if(elL) {
                const lo = seg.pos - errLeft;
                elL.style.left  = lo + '%';
                elL.style.width = errLeft + '%';
                elL.style.display = '';
            }
            if(elR) {
                elR.style.left  = (seg.pos + seg.pct) + '%';
                elR.style.width = errRight + '%';
                elR.style.display = '';
            }
        });
    });
}

// 지지율 입력 목록의 "파벌 나눠서" 정당 아래 줄 — 파벌별 지지율
function elecRenderFactionSplits(ch) {
    document.querySelectorAll('.elec-faction-split').forEach(el => {
        const p = simState.parties.find(x => String(x.id) === el.dataset.id);
        const fs = factionSupportShares(p, ch);
        if(!fs) { el.innerHTML = ''; return; }
        const prob = p.status === 'banned' ? 0 : Math.max(0, simState.elecStore[ch]?.[p.id]?.prob || 0);
        el.innerHTML = `<span>${escapeHtmlText(i18n('sim.district.65'))}</span>` + fs.map(f => `<span style="display:inline-flex;align-items:center;gap:4px;"><span style="width:7px;height:7px;border-radius:50%;background:${f.color};"></span>${escapeHtmlText(f.name)} <b style="color:#aaa;">${(prob * f.share).toFixed(1)}%</b></span>`).join('');
    });
}

// 특정 원의 "지지율 분포" 바 HTML — 지지율 탭의 설정용 바와 선거 탭의 읽기전용 바가 함께 사용
function buildProbBarHtml(chamber, opts = {}) {
    const inKey = inKeyFor(chamber);
    const chamberParties = livingParties().filter(p => p[inKey]);

    let lblHtml = '';
    chamberParties.forEach(p => {
        lblHtml += `<div class="elec-seg-lbl" data-id="${p.id}"
                    style="position:absolute;top:0;bottom:0;display:flex;align-items:center;justify-content:center;
                    font-size:0.7rem;font-weight:bold;overflow:hidden;white-space:nowrap;pointer-events:none;opacity:0;z-index:3;"></div>`;
    });
    lblHtml += `<div class="elec-seg-lbl" data-id="__swing__"
                style="position:absolute;top:0;bottom:0;display:flex;align-items:center;justify-content:center;
                font-size:0.7rem;font-weight:bold;overflow:hidden;white-space:nowrap;pointer-events:none;opacity:0;z-index:3;"></div>`;

    let errHtml = '', segHtml = '';
    chamberParties.forEach(p => {
        const hatch = `repeating-linear-gradient(45deg,${p.color}99,${p.color}99 2.5px,transparent 2.5px,transparent 5px)`;
        errHtml += `
                    <div class="elec-seg-err-l" data-id="${p.id}" style="position:absolute;top:0;bottom:0;background:${hatch};pointer-events:none;z-index:2;"></div>
                    <div class="elec-seg-err-r" data-id="${p.id}" style="position:absolute;top:0;bottom:0;background:${hatch};pointer-events:none;z-index:2;"></div>`;
        segHtml += `<div class="elec-seg" data-id="${p.id}" style="position:absolute;top:0;bottom:0;background:${p.color};border-right:1px solid #101218;box-sizing:border-box;z-index:1;"></div>`;
    });
    // 무당파 (오차는 왼쪽으로만 — err-r은 숨김)
    const swHatch = `repeating-linear-gradient(45deg,#88888899,#88888899 2.5px,transparent 2.5px,transparent 5px)`;
    errHtml += `
                <div class="elec-seg-err-l" data-id="__swing__" style="position:absolute;top:0;bottom:0;background:${swHatch};pointer-events:none;z-index:2;"></div>
                <div class="elec-seg-err-r" data-id="__swing__" style="position:absolute;top:0;bottom:0;background:${swHatch};pointer-events:none;z-index:2;"></div>`;
    segHtml += `<div class="elec-seg" data-id="__swing__" style="position:absolute;top:0;bottom:0;background:repeating-linear-gradient(45deg,#333,#333 3px,#444 3px,#444 6px);border-right:1px solid #101218;z-index:1;"></div>`;

    const store = simState.elecStore[chamber] || {};
    const elecFactionSplitText = (fs, prob) => fs.map(f => `${escapeHtmlText(f.name)} ${(prob * f.share).toFixed(1)}%`).join(' · ');
    const legend = chamberParties.map(p=>{
            const fs = factionSupportShares(p, chamber);
            const prob = p.status === 'banned' ? 0 : Math.max(0, store[p.id]?.prob || 0);
            return `<span style="display:inline-flex;align-items:center;gap:3px;font-size:0.75rem;color:#aaa;">
                        <span style="width:8px;height:8px;background:${p.color};display:inline-block;flex-shrink:0;"></span>${escapeHtmlText(p.name)} <b class="elec-legend-pct" data-id="${p.id}" style="font-weight:600;"></b>${fs ? ` <span class="elec-legend-split" data-id="${p.id}" style="color:#777;">(${elecFactionSplitText(fs, prob)})</span>` : ''}</span>`;
        }).join('')
        + `<span style="display:inline-flex;align-items:center;gap:3px;font-size:0.75rem;color:#aaa;">
                        <span style="width:8px;height:8px;background:repeating-linear-gradient(45deg,#333,#333 2px,#444 2px,#444 4px);display:inline-block;flex-shrink:0;"></span>${escapeHtmlText(i18n('sim.district.66'))} <b class="elec-legend-pct" data-id="__swing__" style="font-weight:600;"></b></span>`;

    const titleHtml = opts.title ? `<div style="font-size:0.75rem;color:#555;margin-bottom:4px;letter-spacing:1px;">▌ ${opts.title}</div>` : '';

    return `
                <div class="elec-prob-bar" data-chamber="${chamber}" style="${opts.wrapStyle || 'margin-bottom:14px;'}">
                    ${titleHtml}
                    <div style="position:relative;height:22px;background:#111;border:1px solid #333;overflow:visible;">
                        ${errHtml}${segHtml}${lblHtml}
                    </div>
                    <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:5px;">
                        ${legend}
                    </div>
                </div>`;
}

// 선거 > 선거 탭에 표시되는 읽기전용 지지율 바 묶음 — 존재하는 원만, 하원→상원→삼원 순으로 표시
function elecRenderProbBars() {
    const container = document.getElementById('elecProbBars');
    if(!container) return;
    const chamberNames = {
        house:  document.getElementById('houseNameInput')?.value  || i18n('sim.contentSettings.5'),
        senate: document.getElementById('senateNameInput')?.value || i18n('sim.contentSettings.6'),
        third:  document.getElementById('thirdNameInput')?.value  || i18n('sim.contentSettings.7')
    };
    container.innerHTML = chamberList()
        .map(c => buildProbBarHtml(c, { title: i18n('sim.district.67', { chamberNames: chamberNames[c] }) }))
        .join('');
    chamberList().forEach(c => updateProbBar(c)); // 칸의 자리와 숫자는 여기서 채운다 (원 이름만 바꿔도 다시 그린다)
}

// "전체에 반영" (지지율 탭) — 켜져 있으면 한 원에서 값을 바꿀 때 그 정당이 속한 다른 원에도 그대로 반영
viewState.elecProbSyncAll = false;

function elecPropagateProb(fromChamber, partyId, entry) {
    const party = partyId === '__swing__' ? null : simState.parties.find(p=>String(p.id)===String(partyId));
    chamberList().forEach(c => {
        if(c === fromChamber) return;
        if(party && !party[inKeyFor(c)]) return; // 그 원에 없는 정당이면 건너뜀
        if(!simState.elecStore[c]) simState.elecStore[c] = {};
        simState.elecStore[c][partyId] = { ...(simState.elecStore[c][partyId] || {}), prob: entry.prob, err: entry.err };
    });
}

function elecSetProb(chamber, partyId, val) {
    const store = simState.elecStore[chamber] || (simState.elecStore[chamber] = {});
    if(!store[partyId]) store[partyId] = { prob:0, err:0 };
    store[partyId].prob = val;
    if(viewState.elecProbSyncAll) elecPropagateProb(chamber, partyId, store[partyId]);
    elecUpdateAllBars();
}

// 비례 득표율 따로 정하기 — 켤 때는 지금 지지율을 복사해 두고 시작
function elecToggleListVote(chamber, on) {
    if(on) {
        const st = simState.elecStore[chamber] || {};
        simState.elecListVote[chamber] = Object.fromEntries(simState.parties.filter(p => p.ideologyId !== IND_IDEOLOGY_ID).map(p => [p.id, Number(st[p.id]?.prob) || 0]));
    } else simState.elecListVote[chamber] = null;
    elecRenderList();
}
function elecSetListVote(chamber, partyId, val) {
    if(!simState.elecListVote[chamber]) return;
    simState.elecListVote[chamber][partyId] = Math.max(0, Math.min(100, Number(val) || 0));
}
function elecSetErr(chamber, partyId, val) {
    const store = simState.elecStore[chamber] || (simState.elecStore[chamber] = {});
    if(!store[partyId]) store[partyId] = { prob:0, err:0 };
    store[partyId].err = val;
    if(viewState.elecProbSyncAll) elecPropagateProb(chamber, partyId, store[partyId]);
    elecUpdateAllBars();
}

// "전체에 반영" 체크박스 — 켜는 순간 현재 탭(원)의 값을 다른 모든 원에 즉시 동기화
function onElecProbSyncAllChange(checked) {
    viewState.elecProbSyncAll = checked;
    if(checked) {
        const store = simState.elecStore[viewState.elecProbChamber] || {};
        Object.keys(store).forEach(partyId => elecPropagateProb(viewState.elecProbChamber, partyId, store[partyId]));
        elecUpdateAllBars();
    }
}

// 현재 화면에 표시된 지지율 입력 DOM 값을 지금의 elecProbChamber 저장소로 흘려보냄
// (탭을 바꾸기 "직전"에 호출해야 함 — elecProbChamber가 바뀐 뒤 호출하면 이전 탭 값이 새 탭 저장소를 덮어씀)
function elecSyncCurrentProbDom() {
    const container = document.getElementById('elecInputList');
    if(!container) return;
    const store = simState.elecStore[viewState.elecProbChamber] || (simState.elecStore[viewState.elecProbChamber] = {});
    container.querySelectorAll('.elec-prob').forEach(el => {
        const id = el.dataset.id;
        if(!store[id]) store[id]={prob:0,err:0};
        store[id].prob = parseFloat(el.value)||0;
    });
    container.querySelectorAll('.elec-err').forEach(el => {
        const id = el.dataset.id;
        if(!store[id]) store[id]={prob:0,err:0};
        store[id].err = parseFloat(el.value)||0;
    });
}

// 지지율 입력 탭(하원/상원/삼원) 전환 — 의원실마다 정당 구성이 다를 수 있어 지지율을 독립적으로 관리
function switchElecProbChamber(ch) {
    elecSyncCurrentProbDom(); // 이전 탭에서 입력 중이던 값을 먼저 그 탭의 저장소에 반영
    viewState.elecProbChamber = ch;
    elecRenderList();
}

// 원별 비례대표 방식(전국형/권역형, 병립~연동 절충 비율) 설정 UI
function setElectionSystemField(chamber, field, val) {
    getElectionSystem(chamber)[field] = val;
    elecRenderList();
}
function renderElecSystemSettings() {
    const container = document.getElementById('elecSystemSettings');
    if(!container) return;
    const ch = viewState.elecProbChamber;
    const sys = getElectionSystem(ch);
    const chName = document.getElementById(ch==='senate'?'senateNameInput':ch==='third'?'thirdNameInput':'houseNameInput')?.value
        || ({house:i18n('sim.contentSettings.5'),senate:i18n('sim.contentSettings.6'),third:i18n('sim.contentSettings.7')}[ch]);
    const pctLabel = sys.compensationPct <= 0 ? i18n('sim.district.68') : sys.compensationPct >= 100 ? i18n('sim.district.69') : i18n('sim.district.70', { compensationPct: sys.compensationPct });
    container.innerHTML = `
                <div style="margin-bottom:10px;padding:8px;background:#0a0c10;border:1px solid #2a2a2a;">
                    <div style="color:#666;font-size:0.8rem;margin-bottom:6px;">${escapeHtmlText(i18n('sim.district.71'))}${chName}) — <span style="color:var(--tno-neon);">${pctLabel}</span></div>
                    <div style="display:flex;gap:6px;margin-bottom:8px;">
                        <button class="sub-tab-btn-3 ${sys.listScope==='national'?'active':''}" onclick="setElectionSystemField('${ch}','listScope','national')" style="flex:1;">${escapeHtmlText(i18n('sim.district.72'))}</button>
                        <button class="sub-tab-btn-3 ${sys.listScope==='regional'?'active':''}" onclick="setElectionSystemField('${ch}','listScope','regional')" style="flex:1;">${escapeHtmlText(i18n('sim.district.73'))}</button>
                    </div>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                        <span style="color:#888;font-size:0.85rem;">${escapeHtmlText(i18n('sim.district.74'))}</span>
                        <input type="number" min="0" max="100" value="${sys.compensationPct}"
                            style="width:70px;background:#000;border:1px solid #333;color:var(--tno-neon);font-family:inherit;font-size:0.9rem;padding:4px;text-align:center;"
                            onchange="setElectionSystemField('${ch}','compensationPct', Math.max(0,Math.min(100,parseFloat(this.value)||0)))">
                        <button style="background:transparent;border:1px solid #333;color:#888;padding:4px 8px;font-family:inherit;font-size:0.75rem;cursor:pointer;" onclick="setElectionSystemField('${ch}','compensationPct',0)">${escapeHtmlText(i18n('sim.district.75'))}</button>
                        <button style="background:transparent;border:1px solid #333;color:#888;padding:4px 8px;font-family:inherit;font-size:0.75rem;cursor:pointer;" onclick="setElectionSystemField('${ch}','compensationPct',100)">${escapeHtmlText(i18n('sim.district.76'))}</button>
                    </div>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px;">
                        <span style="color:#888;font-size:0.85rem;">${escapeHtmlText(i18n('sim.district.77'))}</span>
                        <input type="number" min="0" max="50" step="0.1" value="${parseFloat(sys.threshold) || 0}"
                            style="width:70px;background:#000;border:1px solid #333;color:var(--tno-neon);font-family:inherit;font-size:0.9rem;padding:4px;text-align:center;"
                            onchange="setElectionSystemField('${ch}','threshold', Math.max(0,Math.min(50,parseFloat(this.value)||0)))">
                        <span style="color:#888;font-size:0.85rem;">${escapeHtmlText(i18n('sim.district.78'))}</span>
                        <input type="number" min="0" max="99" value="${parseInt(sys.thresholdSeats) || 0}" title="${escapeHtmlText(i18n('sim.district.79'))}"
                            style="width:56px;background:#000;border:1px solid #333;color:var(--tno-neon);font-family:inherit;font-size:0.9rem;padding:4px;text-align:center;"
                            onchange="setElectionSystemField('${ch}','thresholdSeats', Math.max(0,parseInt(this.value)||0))">
                        <span style="color:#888;font-size:0.85rem;">${escapeHtmlText(i18n('sim.district.80'))}</span>
                        <button style="background:transparent;border:1px solid #333;color:#888;padding:4px 8px;font-family:inherit;font-size:0.75rem;cursor:pointer;" onclick="setElectionSystemField('${ch}','threshold',5)">5%</button>
                        <button style="background:transparent;border:1px solid #333;color:#888;padding:4px 8px;font-family:inherit;font-size:0.75rem;cursor:pointer;" onclick="setElectionSystemField('${ch}','threshold',0)">${escapeHtmlText(i18n('sim.contentVote.16'))}</button>
                    </div>
                    <label style="display:flex;align-items:center;gap:8px;margin-top:8px;cursor:pointer;color:#888;font-size:0.85rem;" title="${escapeHtmlText(i18n('sim.district.capTotalTip'))}">
                        <input type="checkbox" ${sys.capTotal ? 'checked' : ''} onchange="setElectionSystemField('${ch}','capTotal', this.checked)">
                        <span>${escapeHtmlText(i18n('sim.district.capTotal'))}</span>
                    </label>
                    <div style="font-size:0.72rem;color:#555;margin-top:6px;">${escapeHtmlText(i18n('sim.district.81'))}${parseFloat(sys.threshold) > 0 ? ` ${escapeHtmlText(i18n('sim.district.82'))} <b style="color:var(--tno-neon);">${parseFloat(sys.threshold)}%</b>${parseInt(sys.thresholdSeats) > 0 ? escapeHtmlText(i18n('sim.district.83', { thresholdSeats: parseInt(sys.thresholdSeats) })) : ''}` : ''}</div>
                    <div style="font-size:0.72rem;color:#555;margin-top:6px;">${escapeHtmlText(i18n('sim.district.mixHint'))}${sys.listScope==='regional' ? ` ${escapeHtmlText(i18n('sim.district.84'))} <b style="color:var(--tno-neon);">${escapeHtmlText(i18n('sim.district.85'))}</b> ${escapeHtmlText(i18n('sim.district.86'))}` : ''}</div>
                </div>
            `;
}

function elecRenderList() {
    elecUpdateLabels();
    elecToggleMode();
    elecUpdateDistrictInfo();

    // 탭 가시성/활성 상태 동기화 (존재하지 않는 의원실 탭은 숨김)
    const chambers = chamberList();
    ['house','senate','third'].forEach(c => {
        const btn = document.getElementById('innerTabElecProb'+c.charAt(0).toUpperCase()+c.slice(1));
        if(btn) btn.style.display = chambers.includes(c) ? '' : 'none';
    });
    if(!chambers.includes(viewState.elecProbChamber)) viewState.elecProbChamber = chambers[0] || 'house';
    ['house','senate','third'].forEach(c => {
        document.getElementById('innerTabElecProb'+c.charAt(0).toUpperCase()+c.slice(1))?.classList.toggle('active', c===viewState.elecProbChamber);
    });

    renderElecSystemSettings();

    const container = document.getElementById('elecInputList');
    if(!container) return;
    const store = simState.elecStore[viewState.elecProbChamber] || (simState.elecStore[viewState.elecProbChamber] = {});
    const inKey = inKeyFor(viewState.elecProbChamber);

    // (DOM → store 동기화는 oninput으로 매 입력마다 즉시 반영되고, 탭 전환 시에는
    //  elecSyncCurrentProbDom()이 전환 "직전"에 처리하므로 여기서는 다시 읽지 않는다 —
    //  전환 직후 이 시점의 DOM은 아직 재빌드 전, 이전 탭의 값을 그대로 담고 있어 여기서 읽으면 잘못 덮어써진다.)
    if(!store['__swing__']) store['__swing__']={prob:0,err:0};

    container.innerHTML = '';

    // ── 통합 바 (설정 탭용 + 선거 탭 읽기전용 바 공통 렌더러) ──
    container.insertAdjacentHTML('beforeend', buildProbBarHtml(viewState.elecProbChamber, { title: i18n('sim.district.87') }));
    elecRenderProbBars(); // 선거 탭의 읽기전용 바 묶음도 함께 최신화

    // ── 비례 득표율 따로 정하기 (위성정당 등) ──
    const listOn = !!simState.elecListVote[viewState.elecProbChamber];
    const listBox = document.createElement('div');
    listBox.style.cssText = 'margin:2px 0 8px;font-size:0.78rem;color:#888;';
    listBox.innerHTML = `<label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" ${listOn ? 'checked' : ''} onchange="elecToggleListVote('${viewState.elecProbChamber}', this.checked)"> ${escapeHtmlText(i18n('sim.district.88'))}</label>
                ${listOn ? `<div style="color:#666;font-size:0.72rem;margin-top:3px;line-height:1.5;">${escapeHtmlText(i18n('sim.district.89'))}</div>` : ''}`;
    container.appendChild(listBox);
    const COLS = listOn ? '1fr 60px 60px 50px' : '1fr 75px 60px';
    const listCell = id => `<input type="number" class="elec-list" data-id="${id}" value="${simState.elecListVote[viewState.elecProbChamber][id] ?? 0}" min="0" max="100" placeholder="0" title="${escapeHtmlText(i18n('sim.district.90'))}"
                style="background:#000;border:1px solid #6a5acd;color:#b9a8ff;font-family:inherit;font-size:0.9rem;padding:4px;text-align:center;width:100%;box-sizing:border-box;"
                oninput="elecSetListVote('${viewState.elecProbChamber}','${id}', parseFloat(this.value)||0)">`;

    // ── 헤더 (정당명/지지율/오차) — 지지율 분포 바로 아래, 입력 행 바로 위 ──
    const headerRow = document.createElement('div');
    headerRow.style.cssText = `display:grid;grid-template-columns:${COLS};gap:6px;padding:0 2px;margin-bottom:4px;color:#555;font-size:0.8rem;`;
    headerRow.innerHTML = `<span>${escapeHtmlText(i18n('sim.fraud.33'))}</span><span style="text-align:center;">${escapeHtmlText(i18n('sim.district.46'))}</span>${listOn ? `<span style="text-align:center;">${escapeHtmlText(i18n('sim.district.91'))}</span>` : ''}<span style="text-align:center;">${escapeHtmlText(i18n('sim.district.92'))}</span>`;
    container.appendChild(headerRow);

    // ── 정당 행 (무소속 제외, 현재 탭 의원실에 참여하는 정당만) ──────────────
    const regularParties = livingParties().filter(p => p.ideologyId !== IND_IDEOLOGY_ID && p[inKey]);
    const indPartiesForElec = livingParties().filter(p => p.ideologyId === IND_IDEOLOGY_ID && p[inKey]); // 이념이 무소속인 정당은 여럿일 수 있다
    const ch = viewState.elecProbChamber;
    regularParties.forEach(p => {
        const st = store[p.id]||{prob:0,err:0};
        const banned = p.status === 'banned';
        const dim = banned ? 'opacity:0.45;' : '';
        const row = document.createElement('div');
        row.style.cssText = `display:grid;grid-template-columns:${COLS};gap:6px;margin-bottom:7px;align-items:center;`;
        row.innerHTML = `
                    <div style="display:flex;align-items:center;gap:6px;min-width:0;">
                        <span style="width:10px;height:10px;background:${p.color};border-radius:50%;flex-shrink:0;border:1px solid #444;${dim}"></span>
                        <span style="font-size:0.85rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;${dim}" title="${p.name}">${p.name}</span>
                        ${banned ? `<span class="party-status-badge status-banned" style="flex-shrink:0;">${escapeHtmlText(i18n('sim.vote.32'))}</span>` : ''}
                    </div>
                    <input type="number" class="elec-prob" data-id="${p.id}" value="${st.prob}"
                        min="0" max="100" placeholder="0" ${banned?`disabled title="${escapeHtmlText(i18n('sim.district.93'))}"`:''}
                        style="background:#000;border:1px solid var(--tno-border);color:var(--tno-neon);font-family:inherit;font-size:0.9rem;padding:4px;text-align:center;width:100%;box-sizing:border-box;${dim}"
                        oninput="elecSetProb('${ch}','${p.id}', parseFloat(this.value)||0)">
                    ${listOn ? listCell(p.id) : ''}
                    <input type="number" class="elec-err" data-id="${p.id}" value="${st.err}"
                        min="0" max="50" placeholder="0" ${banned?'disabled':''}
                        style="background:#000;border:1px solid #444;color:#888;font-family:inherit;font-size:0.9rem;padding:4px;text-align:center;width:100%;box-sizing:border-box;${dim}"
                        oninput="elecSetErr('${ch}','${p.id}', parseFloat(this.value)||0)">
                `;
        container.appendChild(row);
        // 파벌 나눠서: 정당 지지율이 파벌별로 어떻게 나뉘는지 (정당 지지율을 바꾸면 함께 바뀜)
        if(factionSupportShares(p, ch)) {
            const sub = document.createElement('div');
            sub.className = 'elec-faction-split';
            sub.dataset.id = p.id;
            sub.style.cssText = `margin:-3px 0 8px 16px;font-size:0.74rem;color:#777;display:flex;flex-wrap:wrap;gap:2px 10px;${dim}`;
            container.appendChild(sub);
        }
    });
    elecRenderFactionSplits(ch);

    // ── 구분선 (무소속 위) + 무소속 행  ──
    indPartiesForElec.forEach((p, i) => {
        const st = store[p.id]||{prob:0,err:0};
        const row = document.createElement('div');
        row.style.cssText = `display:grid;grid-template-columns:${COLS};gap:6px;margin-bottom:7px;align-items:center;${i ? '' : 'border-top:1px dashed #333;padding-top:8px;margin-top:4px;'}`;
        row.innerHTML = `
                    <div style="display:flex;align-items:center;gap:6px;">
                        <span style="width:10px;height:10px;background:${p.color || '#888'};border-radius:50%;flex-shrink:0;border:1px solid #444;"></span>
                        <span style="font-size:0.85rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${p.name}">${p.name}</span>
                    </div>
                    <input type="number" class="elec-prob" data-id="${p.id}" value="${st.prob}"
                        min="0" max="100" placeholder="0"
                        style="background:#000;border:1px solid var(--tno-border);color:var(--tno-neon);font-family:inherit;font-size:0.9rem;padding:4px;text-align:center;width:100%;box-sizing:border-box;"
                        oninput="elecSetProb('${ch}','${p.id}', parseFloat(this.value)||0)">
                    ${listOn ? listCell(p.id) : ''}
                    <input type="number" class="elec-err" data-id="${p.id}" value="${st.err}"
                        min="0" max="50" placeholder="0"
                        style="background:#000;border:1px solid #444;color:#888;font-family:inherit;font-size:0.9rem;padding:4px;text-align:center;width:100%;box-sizing:border-box;"
                        oninput="elecSetErr('${ch}','${p.id}', parseFloat(this.value)||0)">
                `;
        container.appendChild(row);
    });

    // ── 무당파 행 (구분선 없이 무소속 바로 아래) ──
    const sw = store['__swing__'];
    const swRow = document.createElement('div');
    swRow.style.cssText = `display:grid;grid-template-columns:${COLS};gap:6px;margin-bottom:7px;align-items:center;`;
    swRow.innerHTML = `
                <div style="display:flex;align-items:center;gap:6px;">
                    <span style="width:10px;height:10px;background:repeating-linear-gradient(45deg,#555,#555 2px,#333 2px,#333 4px);border-radius:50%;flex-shrink:0;border:1px solid #666;"></span>
                    <span style="font-size:0.85rem;color:#aaa;">${escapeHtmlText(i18n('sim.district.66'))}</span>
                </div>
                <input type="number" class="elec-prob" data-id="__swing__" value="${sw.prob}"
                    min="0" max="100" placeholder="0"
                    style="background:#000;border:1px solid #555;color:#aaa;font-family:inherit;font-size:0.9rem;padding:4px;text-align:center;width:100%;box-sizing:border-box;"
                    oninput="elecSetProb('${ch}','__swing__', parseFloat(this.value)||0)">
                ${listOn ? '<span></span>' : ''}
                <input type="number" class="elec-err" data-id="__swing__" value="${sw.err}"
                    min="0" max="50" placeholder="0"
                    style="background:#000;border:1px solid #444;color:#555;font-family:inherit;font-size:0.9rem;padding:4px;text-align:center;width:100%;box-sizing:border-box;"
                    oninput="elecSetErr('${ch}','__swing__', parseFloat(this.value)||0)">
            `;
    container.appendChild(swRow);

    // ── 무소속 포함하기 (무당파 칸 바로 아래) — 끄면 무당파 표가 무소속에게는 가지 않는다 ──
    // (켜져 있으면 무소속 지지율이 0이어도 무당파 표 중 무작위 몫을 받아 무소속이 당선될 수 있음)
    const indParty = simState.parties.find(p => p.ideologyId === IND_IDEOLOGY_ID && p[inKeyFor(ch)]);
    if(indParty) {
        const incRow = document.createElement('label');
        incRow.className = 'elec-swing-ind';
        incRow.style.cssText = 'display:flex;align-items:center;gap:6px;margin:-2px 0 9px 16px;font-size:0.78rem;color:#888;cursor:pointer;';
        incRow.title = i18n('sim.district.94');
        incRow.innerHTML = `<input type="checkbox" ${sw.includeInd ? 'checked' : ''} onchange="elecSetSwingIncludeInd('${ch}', this.checked)"> ${escapeHtmlText(i18n('sim.district.95'))}`;
        container.appendChild(incRow);
    }

    elecUpdateAllBars();
}
function elecSetSwingIncludeInd(chamber, on) {
    const store = simState.elecStore[chamber] || (simState.elecStore[chamber] = {});
    if(!store['__swing__']) store['__swing__'] = { prob:0, err:0 };
    store['__swing__'].includeInd = !!on;
    // "전체에 반영"이 켜져 있으면 다른 원의 무당파 설정도 같이
    if(viewState.elecProbSyncAll) chamberList().forEach(c => {
        if(c === chamber) return;
        const st = simState.elecStore[c] || (simState.elecStore[c] = {});
        st['__swing__'] = { ...(st['__swing__'] || { prob:0, err:0 }), includeInd: !!on };
    });
}

// ── 개표 일시정지 / 재개 ───────────────
function elecTogglePause() {
    viewState.elecPaused = !viewState.elecPaused;
    const btn = document.getElementById('elecPauseBtn');
    if(btn) btn.textContent = viewState.elecPaused ? i18n('sim.district.96') : i18n('sim.contentElecGeneral.20');
}

// ── 즉시 완료 ──────────────────────────
function elecFinishNow() {
    viewState.elecSkipToEnd = true;
    viewState.elecPaused = false;
}
