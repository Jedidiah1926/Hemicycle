// ── 내각 > 내각(국무위원) ──────────────
function renderCabinetMembersList() {
    const container = document.getElementById('cabinetMembersList');
    if(!container) return;
    container.innerHTML = simState.cabinetMembers.map(m => {
        if(m.linkedSeat && !resolveLinkedSeat(m.linkedSeat)) m.linkedSeat = null;
        const resolved = m.linkedSeat ? resolveLinkedSeat(m.linkedSeat) : null;
        const effName = resolved ? resolved.name : m.name;
        const effPhoto = resolved ? resolved.photo : m.photo;
        const effPartyId = resolved ? resolved.partyId : m.partyId;
        return `
                <div class="card-item drag-card-cabinetmember" data-cm-id="${m.id}" style="border-left-color:#888;margin-bottom:8px;">
                    <div class="dyn-row" style="display:flex;gap:10px;align-items:stretch;">
                        <span class="drag-handle" style="align-self:center;">⋮⋮</span>
                        <div class="leader-photo-box dyn-photo" data-ratio="0.8" style="width:52px;height:65px;flex-shrink:0;">
                            ${effPhoto?`<img src="${effPhoto}" alt="">`:'<div class="photo-ph">👤</div>'}
                            <input type="file" accept="image/*" onchange="uploadCabinetMemberPhoto(this,'${m.id}')">
                        </div>
                        <div class="dyn-ref" style="flex:1;display:flex;flex-direction:column;gap:6px;min-width:0;">
                            <input type="text" value="${effName||''}" placeholder="${escapeHtmlText(i18n('sim.contentDate.11'))}"
                                style="background:#000;border:1px solid #2a2a2a;color:#e0e0e0;font-family:inherit;font-size:0.95rem;padding:5px 8px;width:100%;box-sizing:border-box;"
                                onchange="updateCabinetMember('${m.id}','name',this.value)">
                            <input type="text" value="${m.position||''}" placeholder="${escapeHtmlText(i18n('sim.core.40'))}"
                                style="background:#000;border:1px solid #2a2a2a;color:#aaa;font-family:inherit;font-size:0.85rem;padding:5px 8px;width:100%;box-sizing:border-box;"
                                onchange="updateCabinetMember('${m.id}','position',this.value)">
                            <div style="display:flex;align-items:center;gap:6px;">
                                <span style="width:9px;height:9px;border-radius:50%;flex-shrink:0;background:${partyDotColor(effPartyId)};"></span>
                                <select ${resolved?'disabled':''} onchange="updateCabinetMember('${m.id}','partyId',this.value?parseInt(this.value):null)"
                                    style="flex:1;min-width:0;background:#000;border:1px solid #333;color:var(--tno-gold);font-family:inherit;font-size:0.85rem;padding:4px;">
                                    ${partySelectOptionsHtml(effPartyId)}
                                </select>
                            </div>
                            ${resolved ? `
                            <div style="display:flex;align-items:center;gap:6px;color:#6cf;font-size:0.72rem;">
                                ${escapeHtmlText(i18n('sim.contentPresident.5'))}
                                <button onclick="unlinkCabinetMember('${m.id}')" style="background:transparent;border:1px solid #333;color:#888;font-family:inherit;font-size:0.7rem;padding:2px 6px;cursor:pointer;">${escapeHtmlText(i18n('sim.contentPresident.4'))}</button>
                            </div>` : `
                            <select ${memberPickerLazyAttr()} onchange="linkCabinetMemberToSeat('${m.id}',this.value)"
                                style="width:100%;box-sizing:border-box;background:#000;border:1px solid #333;color:#888;font-family:inherit;font-size:0.75rem;padding:4px;">
                                ${memberPickerLazyHtml()}
                            </select>`}
                            <div style="display:flex;justify-content:space-between;align-items:center;">
                                ${effPhoto?`<button onclick="removeCabinetMemberPhoto('${m.id}')" style="background:transparent;border:1px solid #333;color:#555;font-family:inherit;font-size:0.75rem;padding:2px 8px;cursor:pointer;">${escapeHtmlText(i18n('sim.contentPresident.6'))}</button>`:'<span></span>'}
                                <button onclick="removeCabinetMember('${m.id}')" style="background:transparent;border:1px solid #333;color:#a55;font-family:inherit;font-size:0.75rem;padding:2px 8px;cursor:pointer;">${escapeHtmlText(i18n('common.delete'))}</button>
                            </div>
                        </div>
                    </div>
                </div>
            `;
    }).join('');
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
            simState.cabinetMembers.sort((a,b) => idList.indexOf(a.id) - idList.indexOf(b.id));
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

function addCabinetMember() {
    simState.cabinetMembers.push({ id: 'cm_'+Date.now()+'_'+Math.floor(Math.random()*1000), name: '', position: '', photo: '', partyId: null, linkedSeat: null });
    renderCabinetMembersList();
    renderCabinetDisplay();
}

function linkCabinetMemberToSeat(id, val) {
    const parsed = parseMemberPickerValue(val);
    if(!parsed) return;
    const m = simState.cabinetMembers.find(x => x.id === id);
    if(!m) return;
    m.linkedSeat = parsed;
    renderCabinetMembersList();
    renderCabinetDisplay();
}

function unlinkCabinetMember(id) {
    const m = simState.cabinetMembers.find(x => x.id === id);
    if(!m) return;
    m.linkedSeat = null;
    renderCabinetMembersList();
    renderCabinetDisplay();
}

function removeCabinetMember(id) {
    simState.cabinetMembers = simState.cabinetMembers.filter(m => m.id !== id);
    renderCabinetMembersList();
    renderCabinetDisplay();
}

function updateCabinetMember(id, key, val) {
    const m = simState.cabinetMembers.find(x => x.id === id);
    if(!m) return;
    m[key] = val;
    syncPostToSeat(m, key);
    if(key === 'partyId') renderCabinetMembersList();
    renderCabinetDisplay();
}

function uploadCabinetMemberPhoto(input, id) {
    const file = input.files?.[0]; if(!file) return;
    const reader = new FileReader();
    reader.onload = e => {
        const m = simState.cabinetMembers.find(x => x.id === id);
        if(m) { m.photo = e.target.result; syncPostToSeat(m, 'photo'); renderCabinetMembersList(); renderCabinetDisplay(); }
    };
    reader.readAsDataURL(file);
}

function removeCabinetMemberPhoto(id) {
    const m = simState.cabinetMembers.find(x => x.id === id);
    if(m) { m.photo = ''; syncPostToSeat(m, 'photo'); renderCabinetMembersList(); renderCabinetDisplay(); }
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
    if(simState.cabinetCouncilVote[voteKey] === vote) delete simState.cabinetCouncilVote[voteKey]; // 같은 표를 다시 누르면 취소
    else simState.cabinetCouncilVote[voteKey] = vote;
    renderCabinetDisplay();
}
function setAllCabinetCouncilVote(vote) {
    getCabinetDisplayRows().flat().forEach(c => { if(!c.vacant) simState.cabinetCouncilVote[c.voteKey] = vote; });
    renderCabinetDisplay();
}
function clearCabinetCouncilVote() {
    simState.cabinetCouncilVote = {};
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
    const cardHtml = ({ voteKey, label, photo, name, partyId, vacant }) => {
        const councilVacant = councilMode && vacant;
        const party = simState.parties.find(p => p.id === partyId);
        const partyName = councilVacant ? i18n('sim.core.41') : (party ? party.name : '무소속');
        const partyColor = councilVacant ? '#555' : (party ? party.color : '#666');
        const vote = councilVacant ? null : simState.cabinetCouncilVote[voteKey];
        const voteColor = getVoteColor(vote);
        const photoBoxVoteStyle = voteColor ? `box-shadow:0 0 10px ${voteColor}, 0 0 18px ${voteColor};border:2px solid ${voteColor};` : (councilVacant ? 'opacity:0.4;' : '');
        const voteBtn = (v, txt, c) => `<button onclick="setCabinetCouncilVote('${voteKey}','${v}')" style="flex:1;background:${vote===v?c:'transparent'};color:${vote===v?'#000':c};border:1px solid ${c};font-size:0.65rem;padding:2px 0;cursor:pointer;font-family:inherit;">${txt}</button>`;
        const voteButtonsHtml = !councilMode ? '' : councilVacant
            ? `<div style="margin-top:4px;color:#555;font-size:0.68rem;">${escapeHtmlText(i18n('sim.core.42'))}</div>`
            : `<div style="display:flex;gap:2px;margin-top:4px;justify-content:center;">
                        ${voteBtn('yea',i18n('sim.contentVote.23'),'#00ff88')}
                        ${voteBtn('nay',i18n('sim.contentVote.24'),'#ff2244')}
                        ${voteBtn('abs',i18n('sim.contentVote.25'),'#888888')}
                    </div>`;
        return `
                    <div style="text-align:center;width:130px;">
                        <div style="color:#e0e0e0;font-size:0.85rem;margin-bottom:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${label}">${label}</div>
                        <div class="leader-photo-box" style="width:70px;height:88px;margin:0 auto;pointer-events:none;${photoBoxVoteStyle}">
                            ${photo ? `<img src="${photo}" alt="">` : '<div class="photo-ph">👤</div>'}
                        </div>
                        <div style="color:#ccc;font-size:0.82rem;margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${name||''}">${councilVacant ? i18n('sim.core.41') : (name || i18n('sim.core.43'))}</div>
                        <div style="display:inline-block;margin-top:4px;padding:1px 8px;border:1px solid ${partyColor};color:${partyColor};font-size:0.7rem;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;box-sizing:border-box;${councilVacant?'':`box-shadow:0 0 6px ${partyColor};text-shadow:0 0 4px ${partyColor};`}">${partyName}</div>
                        ${voteButtonsHtml}
                    </div>
                `;
    };
    const rowHtml = row => `<div style="display:flex;flex-wrap:wrap;gap:22px;">${row.map(cardHtml).join('')}</div>`;
    container.innerHTML = getCabinetDisplayRows().map(rowHtml).join('<div style="height:20px;"></div>');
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
            const partyName = party ? party.name : '무소속';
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
    simState.vetoHolder = holder;
    document.getElementById('vetoHolderNoneBtn')?.classList.toggle('active', holder==='none');
    document.getElementById('vetoHolderPresidentBtn')?.classList.toggle('active', holder==='president');
    document.getElementById('vetoHolderPmBtn')?.classList.toggle('active', holder==='pm');
    document.getElementById('vetoHolderCabinetBtn')?.classList.toggle('active', holder==='cabinet');
}
