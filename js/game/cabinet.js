// ── 내각 > 내각(국무위원) ──────────────
function renderCabinetMembersList() {
    const container = document.getElementById('cabinetMembersList');
    if(!container) return;
    HemiGameUI.offices(container, {
        t: i18n, deputy: false, items: simState.cabinetMembers.map(officeEditorModel),
        update: updateCabinetMember, upload: uploadCabinetMemberPhoto, link: linkCabinetMemberToSeat,
        unlink: unlinkCabinetMember, removePhoto: removeCabinetMemberPhoto, remove: removeCabinetMember
    });
    fitDynPhotos(container);
    container.querySelectorAll('.drag-card-cabinetmember').forEach(card => {
        startCabinetMemberDragReorder(card.querySelector('.drag-handle'), 'cabinetMembersList', '.drag-card-cabinetmember');
    });
}

// 국무위원/장관 순서 변경 — 배열 순서 자체를 바꾼다 (독립 의원의 seatIndex 방식과 달리 별도 정렬 키가 필요 없음)
function startCabinetMemberDragReorder(handleEl, containerId, cardSelector) {
    if(!handleEl) return;
    handleEl.addEventListener('pointerdown', e => {
        e.preventDefault();
        const container = document.getElementById(containerId);
        if(!container) return;
        const card = handleEl.closest(cardSelector);
        if(!card) return;
        let idList = Array.from(container.querySelectorAll(cardSelector)).map(c => c.dataset.cmId);
        let idx = idList.indexOf(card.dataset.cmId);
        card.classList.add('drag-lifted');

        function applyOrder() {
            if(simState.cabinetMembers.some((p,i)=>String(p.id)!==idList[i])) changeGovernment({kind:'order',group:'cm',ids:idList});
        }
        function onMove(ev) {
            const cards = Array.from(document.getElementById(containerId)?.querySelectorAll(cardSelector) || []);
            const mouseY = ev.clientY;
            let newIdx = idx;
            for(let i=0; i<cards.length; i++) {
                const rect = cards[i].getBoundingClientRect();
                const mid = rect.top + rect.height/2;
                if(mouseY < mid) { newIdx = i; break; }
                newIdx = i+1;
            }
            newIdx = Math.max(0, Math.min(newIdx, idList.length-1));
            if(newIdx !== idx) {
                const [moved] = idList.splice(idx, 1);
                idList.splice(newIdx, 0, moved);
                idx = newIdx;
                applyOrder();
                renderCabinetMembersList();
                renderCabinetDisplay();
                requestAnimationFrame(() => {
                    const newCards = document.getElementById(containerId)?.querySelectorAll(cardSelector);
                    if(newCards && newCards[idx]) newCards[idx].classList.add('drag-lifted');
                });
            }
        }
        function onUp() {
            document.removeEventListener('pointermove', onMove);
            document.removeEventListener('pointerup', onUp);
            document.querySelectorAll('.drag-lifted').forEach(el => el.classList.remove('drag-lifted'));
            applyOrder();
            renderCabinetMembersList();
            renderCabinetDisplay();
        }
        document.addEventListener('pointermove', onMove);
        document.addEventListener('pointerup', onUp);
    });
}

function addCabinetMember(link = null) {
    changeGovernment({kind:'add',group:'cm',id:'cm_'+Date.now()+'_'+Math.floor(Math.random()*1000),link});
    renderCabinetMembersList();
    renderCabinetDisplay();
}

function linkCabinetMemberToSeat(id, val) {
    const parsed = parseMemberPickerValue(val);
    if(!parsed) return;
    const m = simState.cabinetMembers.find(x => x.id === id);
    if(!m) return;
    changeGovernment({kind:'link',post:'cm:'+id,link:parsed});
    renderCabinetMembersList();
    renderCabinetDisplay();
}

function unlinkCabinetMember(id) {
    const m = simState.cabinetMembers.find(x => x.id === id);
    if(!m) return;
    changeGovernment({kind:'link',post:'cm:'+id,link:null});
    renderCabinetMembersList();
    renderCabinetDisplay();
}

function removeCabinetMember(id) {
    changeGovernment({kind:'remove',group:'cm',id});
    renderCabinetMembersList();
    renderCabinetDisplay();
}

function updateCabinetMember(id, key, val) {
    const m = simState.cabinetMembers.find(x => x.id === id);
    if(!m) return;
    editOffice('cm:'+id, m, key, val);
    if(key === 'partyId') renderCabinetMembersList();
    renderCabinetDisplay();
}

function uploadCabinetMemberPhoto(input, id) {
    const file = input.files?.[0]; if(!file) return;
    const reader = new FileReader();
    reader.onload = e => {
        const m = simState.cabinetMembers.find(x => x.id === id);
        if(m) { editOffice('cm:'+id, m, 'photo', e.target.result); renderCabinetMembersList(); renderCabinetDisplay(); }
    };
    reader.readAsDataURL(file);
}

function removeCabinetMemberPhoto(id) {
    const m = simState.cabinetMembers.find(x => x.id === id);
    if(m) { editOffice('cm:'+id, m, 'photo', ''); renderCabinetMembersList(); renderCabinetDisplay(); }
}

// ── 우측 디스플레이 패널의 "내각" 탭 (하원/상원/삼원처럼 항상 표시) — 대통령·총리·국무위원 읽기 전용 그리드 ──────────────
// 내각 디스플레이(HTML)와 내보내기(canvas)가 공유하는 카드 데이터 목록
// 행 단위로 묶어서 반환 — 집단지도체제가 아니면 1행 대통령 / 2행 총리·부총리 / 3행 장관(국무위원),
// 집단지도체제면 1행 의장 / 2행 장관(국무위원)
function getCabinetDisplayRows() {
    const rows = [];
    if(simState.govType === 'collective') {
        const chairResolved = simState.collectiveChair.linkedSeat ? resolveLinkedSeat(simState.collectiveChair.linkedSeat) : null;
        rows.push([{ voteKey: 'chair', label: effRoleLabel('chair'), photo: chairResolved ? chairResolved.photo : simState.collectiveChair.photo, name: chairResolved ? chairResolved.name : simState.collectiveChair.name, partyId: chairResolved ? chairResolved.partyId : simState.collectiveChair.partyId }]);
    } else {
        const presResolved = simState.president.linkedSeat ? resolveLinkedSeat(simState.president.linkedSeat) : null;
        rows.push([{ voteKey: 'president', label: effRoleLabel('president'), photo: presResolved ? presResolved.photo : simState.president.photo, name: presResolved ? presResolved.name : simState.president.name, partyId: presResolved ? presResolved.partyId : simState.president.partyId }]);

        const pmResolved = pmAutoSource();
        rows.push([
            { voteKey: 'pm', label: effRoleLabel('pm'), photo: pmResolved ? pmResolved.photo : simState.pm.photo, name: pmResolved ? pmResolved.name : simState.pm.name, partyId: pmResolved ? pmResolved.partyId : simState.pm.partyId },
            ...simState.deputyPms.map((d, i) => {
                const resolved = d.linkedSeat ? resolveLinkedSeat(d.linkedSeat) : null;
                const numberedLabel = simState.deputyPms.length > 1 ? `${effRoleLabel('deputyPm')}${i+1}` : effRoleLabel('deputyPm');
                return { voteKey: 'deputyPm_'+d.id, label: d.position || numberedLabel, photo: resolved ? resolved.photo : d.photo, name: resolved ? resolved.name : d.name, partyId: resolved ? resolved.partyId : d.partyId };
            }),
        ]);
    }
    rows.push(simState.cabinetMembers.map((m, i) => {
        const resolved = m.linkedSeat ? resolveLinkedSeat(m.linkedSeat) : null;
        return { voteKey: 'cm_'+m.id, label: m.position || `${effRoleLabel('cabinetMember')}${i+1}`, photo: resolved ? resolved.photo : m.photo, name: resolved ? resolved.name : m.name, partyId: resolved ? resolved.partyId : m.partyId };
    }));
    // 이름이 없는 자리는 공석으로 취급 — 불신임 가결 등으로 재직자 정보가 비워진 경우 포함
    rows.forEach(row => row.forEach(c => { c.vacant = !c.name; }));
    return rows.filter(row => row.length > 0);
}

// 계엄령으로 의회가 정지되어, 내각 디스플레이에서 국무회의 표결(찬성/반대/기권)을 받을 수 있는 상태인지
function isCouncilVotingMode() {
    return simState.emergencyPowers.martialLaw.active && simState.emergencyPowers.martialLaw.suspendParliament;
}

// 국무회의 표결 UI(전원찬성/전원반대/초기화, 인물별 찬성·반대·기권 버튼, "국무회의로 의결" 패널)는
// 계엄령으로 의회가 정지된 것만으로는 부족하고, 실제로 아직 결론나지 않은 법안이 선택되어 있어야 표시됨 —
// 그 법안이 가결/부결로 확정되거나 다른 법안으로 바뀌면 다시 사라짐
function hasActivePendingCouncilBill() {
    if(!isCouncilVotingMode()) return false;
    if(!simState.activeCouncilBillId) return false;
    const bill = simState.bills.find(b => b.id === simState.activeCouncilBillId);
    if(!bill) return false;
    return getBillOverallStatus(bill) === 'pending';
}

function setCabinetCouncilVote(voteKey, vote) {
    changeGovernment({kind:'vote',keys:[voteKey],vote,toggle:true});
    renderCabinetDisplay();
}
function setAllCabinetCouncilVote(vote) {
    const keys = getCabinetDisplayRows().flat().filter(c=>!c.vacant).map(c=>c.voteKey);
    changeGovernment({kind:'vote',keys,vote,toggle:false});
    renderCabinetDisplay();
}
function clearCabinetCouncilVote() {
    changeGovernment({kind:'clear'});
    renderCabinetDisplay();
}

function renderCabinetDisplay() {
    const container = document.getElementById('cabinetDisplayGrid');
    if(!container) return;
    const councilMode = hasActivePendingCouncilBill();
    const controls = document.getElementById('cabinetCouncilControls');
    if(controls) controls.style.display = councilMode ? 'flex' : 'none';
    const councilPanel = document.getElementById('cabinetCouncilPanel');
    if(councilPanel) councilPanel.style.display = councilMode ? '' : 'none';
    const councilResult = document.getElementById('councilVoteResult');
    if(councilResult) councilResult.style.display = councilMode ? '' : 'none';
    if(councilMode) renderCouncilVoteResult();
    const rows = getCabinetDisplayRows().map(row => row.map(seat => {
        const vacant = !!(councilMode && seat.vacant);
        const party = simState.parties.find(p => p.id === seat.partyId);
        const vote = vacant ? null : simState.cabinetCouncilVote[seat.voteKey];
        return { ...seat, vacant, vote, voteColor: getVoteColor(vote),
            partyName: vacant ? i18n('sim.core.41') : party?.name ?? i18n('sim.core.4'),
            partyColor: vacant ? '#555' : party?.color ?? '#666' };
    }));
    HemiGameUI.cabinetGrid(container, { rows, councilMode, t: i18n, cast: setCabinetCouncilVote });
    // <svg>는 div처럼 내용에 맞춰 자동으로 높이가 늘어나지 않으므로, 우클릭 내보내기가
    // 실제 화면과 동일한 벡터를 담도록 렌더 후 실측한 높이를 svg에 직접 반영한다
    requestAnimationFrame(fitCabinetDisplay);
}
function fitCabinetDisplay() {
    const svg = document.getElementById('cabinetDisplaySvg'), container = document.getElementById('cabinetDisplayGrid');
    if(svg && container) svg.setAttribute('height', container.scrollHeight + 'px');
}

// 내각 카드 그리드 PNG/JPG 내보내기 — 반원 내보내기와 달리 base canvas가 없으므로 처음부터 직접 그림
async function renderCabinetExportCanvas() {
    await ensureExportFontsLoaded();
    const pal = exportPalette();
    const font = pal.font;
    const displayRows = getCabinetDisplayRows();
    const allCards = displayRows.flat();
    const photoMap = new Map();
    await Promise.all(allCards.map(async c => { if(c.photo) photoMap.set(c, await loadImageAsync(c.photo)); }));

    const scale = renderDpr();
    const pad = Math.round(16*scale), cardW = Math.round(130*scale), cardGap = Math.round(22*scale), rowGap = Math.round(20*scale);
    const photoW = Math.round(70*scale), photoH = Math.round(88*scale);
    const labelH = Math.round(20*scale), gapSm = Math.round(6*scale), nameH = Math.round(18*scale), badgeH = Math.round(18*scale);
    const cardH = labelH + gapSm + photoH + gapSm + nameH + gapSm + badgeH;

    const containerEl = document.getElementById('cabinetDisplayGrid');
    const maxRowLen = Math.max(1, ...displayRows.map(r => r.length));
    const containerWidth = (containerEl?.clientWidth || 0) * scale || (cardW + cardGap) * maxRowLen;
    const perRow = Math.max(1, Math.floor((containerWidth + cardGap) / (cardW + cardGap)));

    // 화면과 동일하게, 각 행(대통령/총리·부총리/장관)이 컨테이너 폭에 맞춰 줄바꿈되는 줄 수를 미리 계산
    const lineCounts = displayRows.map(row => Math.max(1, Math.ceil(row.length / perRow)));
    const totalLines = lineCounts.reduce((a,b) => a+b, 0);
    const totalW = perRow*cardW + (perRow-1)*cardGap;
    const totalH = totalLines*cardH + Math.max(0, totalLines-1)*cardGap + Math.max(0, displayRows.length-1)*rowGap;

    const cvs = document.createElement('canvas');
    cvs.width = totalW + pad*2;
    cvs.height = totalH + pad*2;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = tc('#000', '--m-surface');
    ctx.fillRect(0, 0, cvs.width, cvs.height);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';

    let cursorY = pad;
    displayRows.forEach((row, rIdx) => {
        row.forEach((c, i) => {
            const col = i % perRow, lineIdx = Math.floor(i / perRow);
            const x = pad + col * (cardW + cardGap);
            let cy = cursorY + lineIdx * (cardH + cardGap);
            const cx = x + cardW/2;

            ctx.font = `${Math.round(labelH*0.75)}px ${font}`;
            ctx.fillStyle = pal.text;
            ctx.fillText(c.label, cx, cy + labelH/2, cardW);
            cy += labelH + gapSm;

            const photoX = x + (cardW - photoW)/2;
            ctx.fillStyle = tc('#000', '--m-surface-2');
            ctx.fillRect(photoX, cy, photoW, photoH);
            const img = photoMap.get(c);
            if(img) drawImageCover(ctx, img, photoX, cy, photoW, photoH);
            else {
                ctx.fillStyle = tc('#2a3a3a', '--m-text-4');
                ctx.font = `${Math.round(photoH*0.4)}px ${font}`;
                ctx.fillText('👤', cx, cy + photoH/2, photoW);
            }
            ctx.strokeStyle = tc('#2a2a2a', '--m-border');
            ctx.lineWidth = Math.max(1, Math.round(scale));
            ctx.strokeRect(photoX + 0.5, cy + 0.5, photoW - 1, photoH - 1);
            cy += photoH + gapSm;

            ctx.font = `${Math.round(nameH*0.8)}px ${font}`;
            ctx.fillStyle = pal.text2;
            ctx.fillText(c.name || i18n('sim.core.43'), cx, cy + nameH/2, cardW);
            cy += nameH + gapSm;

            const party = simState.parties.find(p => p.id === c.partyId);
            const partyName = party ? party.name : i18n('sim.core.4');
            const partyColor = party ? party.color : '#666';
            ctx.font = `${Math.round(badgeH*0.6)}px ${font}`;
            const textW = ctx.measureText(partyName).width;
            const badgeW = Math.min(cardW, textW + Math.round(16*scale));
            const badgeX = x + (cardW - badgeW)/2;
            ctx.strokeStyle = partyColor;
            ctx.lineWidth = Math.max(1, Math.round(scale));
            ctx.strokeRect(badgeX + 0.5, cy + 0.5, badgeW - 1, badgeH - 1);
            ctx.fillStyle = partyColor;
            ctx.shadowColor = partyColor;
            ctx.shadowBlur = isModernTheme() ? 0 : Math.round(8*scale);
            ctx.fillText(partyName, cx, cy + badgeH/2, badgeW - Math.round(8*scale));
            ctx.shadowBlur = 0;
            ctx.shadowColor = 'transparent';
        });
        cursorY += lineCounts[rIdx] * (cardH + cardGap) - cardGap + rowGap;
    });
    ctx.textAlign = 'left';
    return cvs;
}

// ── 법안 거부권(veto) 주체 설정 ──────────────
function setVetoHolder(holder) {
    if(!['none','president','pm','cabinet'].includes(holder)) return;
    if(simState.vetoHolder !== holder) changeGovernment({kind:'veto',value:holder});
    document.getElementById('vetoHolderNoneBtn')?.classList.toggle('active', holder==='none');
    document.getElementById('vetoHolderPresidentBtn')?.classList.toggle('active', holder==='president');
    document.getElementById('vetoHolderPmBtn')?.classList.toggle('active', holder==='pm');
    document.getElementById('vetoHolderCabinetBtn')?.classList.toggle('active', holder==='cabinet');
}
