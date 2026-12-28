// ===== 정당 순서 =====
simState.manualSort = false; // false: 이념 자동정렬, true: 수동정렬

function autoSortParties() {
    simState.manualSort = false;
    simState.parties.sort((a,b) => {
        const ia = ideologySortKey(a.ideologyId);
        const ib = ideologySortKey(b.ideologyId);
        if(a.ideologyId===IND_IDEOLOGY_ID && b.ideologyId!==IND_IDEOLOGY_ID) return 1;
        if(b.ideologyId===IND_IDEOLOGY_ID && a.ideologyId!==IND_IDEOLOGY_ID) return -1;
        return ia - ib;
    });
    simulate(); refreshUI();
}

function moveParty(idx, dir) {
    if(!simState.parties[idx] || !simState.parties[idx+dir]) return;
    gameSession.send({type:'party.move',index:idx,delta:dir});
    simulate(); refreshUI();
}

function renderIdeologyList() {
    const container = document.getElementById('ideologyList');
    container.innerHTML = '';
    simState.ideologies.forEach((ide, index) => {
        const div = document.createElement('div');
        div.className = 'drag-card-ideology';
        div.style.display='flex'; div.style.gap='5px'; div.style.marginBottom='5px'; div.style.alignItems='center';
        div.style.flexWrap = 'wrap';
        const isInd = ide.id === IND_IDEOLOGY_ID;
        const subs = ide.subs || [];
        // 서브 이념: 부모 카드 안에 들여 써서 표시 — 서브끼리도 드래그 핸들로 순서를 바꾼다
        const subsHtml = subs.length ? `<div id="subIdeoList_${ide.id}" style="width:100%;display:flex;flex-direction:column;gap:5px;">${subs.map(sub => `
                    <div class="drag-card-subideo" style="display:flex;gap:5px;align-items:center;width:100%;padding-left:22px;box-sizing:border-box;">
                        <span style="color:#555;flex-shrink:0;">└</span>
                        <span class="drag-handle subideo-drag-handle" title="${escapeHtmlText(i18n('sim.party.1'))}">⋮⋮</span>
                        <input type="text" value="${sub.name}" style="flex:1;min-width:0;font-size:0.9rem;" onchange="updateSubIdeology(${ide.id}, ${sub.id}, this.value)">
                        <button data-ic class="remove-btn" onclick="removeSubIdeology(${ide.id}, ${sub.id})">✕</button>
                    </div>`).join('')}</div>` : '';
        div.innerHTML = `
                    <span class="drag-handle">⋮⋮</span>
                    <input type="text" value="${ide.name}" style="flex:1;min-width:0;${isInd && ide.disabled ? 'opacity:0.45;' : ''}" onchange="updateIdeology(${index}, 'name', this.value)">
                    ${isInd ? `<label class="ind-toggle" title="${escapeHtmlText(i18n('sim.party.2'))}" style="display:flex;align-items:center;gap:4px;font-size:0.8rem;color:#888;cursor:pointer;white-space:nowrap;"><input type="checkbox" ${ide.disabled ? '' : 'checked'} onchange="setIndependentEnabled(this.checked)"> ${escapeHtmlText(i18n('sim.party.3'))}</label>` : ''}
                    ${isInd ? '' : `<button class="dup-btn" title="${escapeHtmlText(i18n('sim.party.4'))}" onclick="addSubIdeology(${ide.id})">${escapeHtmlText(i18n('sim.party.5'))}</button>`}
                    ${isInd ? '' : `<button data-ic class="remove-btn" onclick="removeIdeology(${index})">✕</button>`}
                    ${subsHtml}
                `;
        container.appendChild(div);
        startDragReorder(div.querySelector('.drag-handle'), 'ideologyList', '.drag-card-ideology', simState.ideologies, renderIdeologyList);
        div.querySelectorAll('.subideo-drag-handle').forEach(h => startDragReorder(h, `subIdeoList_${ide.id}`, '.drag-card-subideo', ide.subs, () => { renderIdeologyList(); refreshUI(); }));
    });
}

// 의회 › 이념의 무소속 "사용" — 끄면 무소속 정당이 모든 원에서 빠지고(참여 해제), 켜면 끄기 전 참여 상태로 되돌린다.
// 무소속 의석이 남아 있으면 끌 수 없다 (지역구 당선자 · 비례 명단이 무소속을 가리키고 있으므로)
function setIndependentEnabled(on) {
    const ide = simState.ideologies.find(i => i.id === IND_IDEOLOGY_ID);
    if(!ide) return;
    const p = getIndependentParty();
    if(!on) {
        const held = chamberList().reduce((a, ch) => a + (p[seatKeyFor(ch)] || 0), 0);
        if(held > 0) {
            showCustomAlert(i18n('sim.party.6', { held }));
            renderIdeologyList();
            return;
        }
        p.indPrevIn = { inHouse: !!p.inHouse, inSenate: !!p.inSenate, inThird: !!p.inThird };
        p.inHouse = p.inSenate = p.inThird = false;
        ide.disabled = true;
    } else {
        Object.assign(p, p.indPrevIn || { inHouse: true, inSenate: true, inThird: true });
        delete p.indPrevIn;
        delete ide.disabled;
    }
    renderIdeologyList();
    simulate(); refreshUI();
}

function renderPartyList(type) {
    const containerId = type==='house' ? 'partyListHouse' : type==='senate' ? 'partyListSenate' : 'partyListThird';
    const container = document.getElementById(containerId);
    if(!container) return;


    const hName = document.getElementById('houseNameInput')?.value || i18n('sim.contentSettings.5');
    const sName = document.getElementById('senateNameInput')?.value || i18n('sim.contentSettings.6');
    const tNameEl = document.getElementById('thirdNameInput');
    const tName = tNameEl ? tNameEl.value : i18n('sim.contentSettings.7');
    const thisChamberName = type === 'house' ? hName : type === 'senate' ? sName : tName;
    const inKey = inKeyFor(type);

    const visibleParties = simState.parties.map((p,idx)=>({...p,originalIdx:idx}))
        .filter(p => p[inKey] && (p.status !== 'dissolved' || p[seatKeyFor(type)] > 0));

    const seatKey = seatKeyFor(type);
    HemiGameUI.chamber(container, {
        type, seatKey, t: i18n, label: thisChamberName + ' ' + i18n('sim.party.9'),
        parties: visibleParties.map(p => ({
            id: p.id, index: p.originalIdx, name: p.name, color: p.color, status: p.status,
            seats: p[seatKey] || 0, ruling: !!p.isRuling, ideology: ideologyName(p.ideologyId) || '',
            photo: p.logoPhoto || '', background: p.logoPhoto ? logoBgColor(p) : '',
            max: Math.max(p[seatKey] || 0, chamberTotalSeats(type) - chamberSeatSum(type, p.id)),
            factions: (p.factions || []).map(f => ({
                id: f.id, name: f.name, color: f.usePartyColor ? p.color : f.color, seats: f[seatKey] || 0
            }))
        })),
        fill: node => fillSeatSumLine(node, type),
        drag: node => startPartyListDragReorder(node, containerId, '.drag-card-partylist-' + type, type),
        logo: id => openPartyLogoTab(id),
        commit(id, value, faction) {
            const index = simState.parties.findIndex(p => p.id === id);
            if(index < 0) return 0;
            if(faction === undefined) setPartySeats(index, type, value);
            else updateFactionById(id, faction, seatKey, value);
            const party = simState.parties.find(p => p.id === id);
            const target = faction === undefined ? party : party?.factions?.find(f => f.id === faction);
            return target?.[seatKey] || 0;
        }
    });
}

// 의회>설정 하원/상원/삼원 리스트는 전체 정당 중 필터링된 부분집합만 보여주므로,
// 화면상 순서를 전역 parties 배열에 정확히 반영하는 전용 드래그 유틸리티
function reorderGlobalPartiesForChamber(type, newOrderIds) {
    const shown = new Set(newOrderIds); // 목록에 없는 정당(그 원에 없거나 해산됨)은 제자리에
    let insertAt = -1;
    const remaining = [];
    simState.parties.forEach(p => {
        if(shown.has(p.id)) {
            if(insertAt === -1) insertAt = remaining.length;
        } else {
            remaining.push(p);
        }
    });
    if(insertAt === -1) insertAt = remaining.length;
    const reordered = newOrderIds.map(id => simState.parties.find(p=>p.id===id)).filter(Boolean);
    remaining.splice(insertAt, 0, ...reordered);
    simState.parties = remaining;
    simState.manualSort = true;
}

// 무소속 의원 순서 변경: 배열 위치가 아니라 seatIndex를 재할당 (getMap이 seatIndex 기준 정렬로 좌석 배정하므로)
function startIndependentDragReorder(handleEl, containerId, cardSelector, chamber, renderFn) {
    if(!handleEl) return;
    handleEl.addEventListener('pointerdown', e => {
        e.preventDefault();
        const container = document.getElementById(containerId);
        if(!container) return;
        const card = handleEl.closest(cardSelector);
        if(!card) return;
        let idList = Array.from(container.querySelectorAll(cardSelector)).map(c => c.dataset.indId);
        let idx = idList.indexOf(card.dataset.indId);
        card.classList.add('drag-lifted');

        function applyOrder() {
            idList.forEach((id, i) => {
                const ind = simState.independents.find(x=>x.id===id);
                if(ind) ind.seatIndex = i+1;
            });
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
                renderFn();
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
            renderFn();
            simulate();
        }
        document.addEventListener('pointermove', onMove);
        document.addEventListener('pointerup', onUp);
    });
}

function startPartyListDragReorder(handleEl, containerId, cardSelector, type) {
    if(!handleEl) return;
    handleEl.addEventListener('pointerdown', e => {
        e.preventDefault();
        const container = document.getElementById(containerId);
        if(!container) return;
        const card = handleEl.closest(cardSelector);
        if(!card) return;
        let idList = Array.from(container.querySelectorAll(cardSelector)).map(c => parseInt(c.dataset.pid));
        let idx = idList.indexOf(parseInt(card.dataset.pid));
        card.classList.add('drag-lifted');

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
                reorderGlobalPartiesForChamber(type, idList);
                renderPartyList(type);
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
            renderPartyList(type);
            simulate();
        }
        document.addEventListener('pointermove', onMove);
        document.addEventListener('pointerup', onUp);
    });
}

function moveCoalition(idx, dir) {
    const target = idx + dir;
    if(target < 0 || target >= simState.coalitions.length) return;
    changeCoalition({kind:'move',id:simState.coalitions[idx].id,delta:dir});
    renderCoalitions();
}

function toggleCoalitionSection(cid, section) {
    const coal = simState.coalitions.find(c=>String(c.id)===String(cid));
    if(!coal) return;
    if(section === 'members') coal._membersCollapsed = !(coal._membersCollapsed ?? false);
    else coal._extCollapsed = !(coal._extCollapsed ?? true);
    renderCoalitions();
}

function renderCoalitions() {
    const container = document.getElementById('coalitionList');
    container.innerHTML = '';
    simState.coalitions.forEach((coal, cIdx) => {
        const div = document.createElement('div');
        div.className = `card-item drag-card-coalition ${coal.isRuling?'is-ruling':''}`;
        div.style.borderLeftColor = coal.color;
        // "무소속" 정당은 여러 무소속 의원을 뭉뚱그린 가상 정당이라 연정 체크박스 목록에서는 제외 —
        // 개별 무소속 의원 배정은 아래 memberIndRows/extIndRows(무소속 탭 관리)로만 표시한다.
        // 해산된 정당은 빼되, 예전 세이브에서 이미 들어 있던 것은 체크를 풀 수 있게 남긴다
        const nonIndParties = livingParties([...coal.members, ...(coal.externalSupporters || [])]).filter(p => p.ideologyId !== IND_IDEOLOGY_ID);
        const memberParties = nonIndParties.filter(p=>coal.members.includes(p.id));
        let memberChecks = nonIndParties.map(p=>{
            const hasFactions = (p.factions||[]).length > 0;
            const partyCheck = `
                    <div style="display:flex;align-items:center;border-bottom:1px solid #222;padding:3px 0;">
                        <span style="width:9px;height:9px;background:${p.color};border-radius:50%;display:inline-block;margin-right:6px;flex-shrink:0;"></span>
                        <label style="flex:1;margin:0;cursor:pointer;font-size:0.9rem;" for="c${cIdx}_p${p.id}">${p.name}</label>
                        <input type="checkbox" id="c${cIdx}_p${p.id}" value="${p.id}" ${coal.members.includes(p.id)?'checked':''} onchange="toggleCoalitionMember('${coal.id}',this.value,this.checked)">
                    </div>`;
            const factionChecks = hasFactions ? (p.factions||[]).map(f=>{
                const fKey = `${p.id}__${f.id}`;
                const fColor = f.usePartyColor ? p.color : f.color;
                return `<div style="display:flex;align-items:center;padding:2px 0 2px 16px;border-bottom:1px solid #111;">
                            <span style="width:6px;height:6px;background:${fColor};border-radius:50%;display:inline-block;margin-right:6px;flex-shrink:0;"></span>
                            <label style="flex:1;margin:0;cursor:pointer;font-size:0.82rem;color:#888;" for="c${cIdx}_f${fKey}">${p.name} — ${f.name}</label>
                            <input type="checkbox" id="c${cIdx}_f${fKey}" ${coal.members.includes(fKey)?'checked':''} onchange="toggleCoalitionMember('${coal.id}','${fKey}',this.checked)">
                        </div>`;
            }).join('') : '';
            return partyCheck + factionChecks;
        }).join('');
        if(!coal.externalSupporters) coal.externalSupporters = [];
        const extChecks = nonIndParties
            .filter(p => !coal.members.includes(p.id))
            .map(p => `
                    <div style="display:flex;align-items:center;border-bottom:1px solid #222;padding:3px 0;">
                        <span style="width:9px;height:9px;background:${p.color};border-radius:50%;display:inline-block;margin-right:6px;flex-shrink:0;"></span>
                        <label style="flex:1;margin:0;cursor:pointer;font-size:0.9rem;color:#aaa;" for="c${cIdx}_ext${p.id}">${p.name}</label>
                        <input type="checkbox" id="c${cIdx}_ext${p.id}" value="${p.id}" ${coal.externalSupporters.includes(p.id)?'checked':''} onchange="toggleCoalitionExternalSupport('${coal.id}',this.value,this.checked)">
                    </div>`).join('');

        // 무소속 탭에서 개별 배정된 의원(indKey) — 정당 체크박스로는 안 잡히므로 이름/좌석번호로 별도 표시
        const indLabelFor = (indKey) => {
            const ind = simState.independents.find(x => 'ind__'+x.id === indKey);
            if(!ind) return indKey;
            return ind.name ? ind.name : `#${independentSeatNo(ind) ?? '—'}`;
        };
        const memberIndKeys = coal.members.filter(m => typeof m === 'string' && m.startsWith('ind__'));
        const extIndKeys = coal.externalSupporters.filter(m => typeof m === 'string' && m.startsWith('ind__'));
        const memberIndRows = memberIndKeys.map(k => `
                    <div style="display:flex;align-items:center;border-bottom:1px solid #222;padding:3px 0;">
                        <span style="width:9px;height:9px;background:#999;border-radius:50%;display:inline-block;margin-right:6px;flex-shrink:0;"></span>
                        <label style="flex:1;margin:0;font-size:0.9rem;color:#ccc;">${indLabelFor(k)}</label>
                        <span style="color:#555;font-size:0.75rem;" title="${escapeHtmlText(i18n('sim.party.12'))}">${escapeHtmlText(i18n('sim.core.4'))}</span>
                    </div>`).join('');
        const extIndRows = extIndKeys.map(k => `
                    <div style="display:flex;align-items:center;border-bottom:1px solid #222;padding:3px 0;">
                        <span style="width:9px;height:9px;background:#999;border-radius:50%;display:inline-block;margin-right:6px;flex-shrink:0;"></span>
                        <label style="flex:1;margin:0;font-size:0.9rem;color:#aaa;">${indLabelFor(k)}</label>
                        <span style="color:#555;font-size:0.75rem;" title="${escapeHtmlText(i18n('sim.party.12'))}">${escapeHtmlText(i18n('sim.core.4'))}</span>
                    </div>`).join('');
        const memberCount = memberParties.length + memberIndKeys.length;
        const membersCollapsed = coal._membersCollapsed ?? false;
        const extCollapsed = coal._extCollapsed ?? true; // 각외협력은 기본 접힘
        // 각외협력(신임과 보완)은 정부 지지를 의미하므로 집권 연정에만 실제 효과가 있다.
        // 비집권 연정에서 체크해도 아무 데도 반영되지 않아 혼란을 주므로, 아예 노출하지 않는다.
        const extSectionHtml = coal.isRuling ? `
                    <!-- 각외협력 (접기 가능) -->
                    <div onclick="toggleCoalitionSection('${coal.id}','ext')" style="display:flex;align-items:center;gap:6px;margin-top:10px;cursor:pointer;user-select:none;">
                        <span style="color:#888;font-size:0.8rem;">${extCollapsed?'▶':'▼'}</span>
                        <span style="color:#555;font-size:0.78rem;letter-spacing:1px;" title="${escapeHtmlText(i18n('sim.party.13'))}">▌ ${coal.externalSupportLabel ?? escapeHtmlText(i18n('sim.auto.23'))} (${coal.externalSupporters.length})</span>
                    </div>
                    <div style="display:${extCollapsed?'none':'block'};">
                        <div style="display:flex;align-items:center;gap:6px;margin-top:6px;" onclick="event.stopPropagation()">
                            <span style="color:#555;font-size:0.78rem;letter-spacing:1px;white-space:nowrap;">${escapeHtmlText(i18n('sim.party.14'))}</span>
                            <input type="text" value="${coal.externalSupportLabel ?? escapeHtmlText(i18n('sim.auto.23'))}" placeholder="${escapeHtmlText(i18n('sim.auto.23'))}"
                                style="flex:1;background:#000;border:1px solid #443300;color:#cc9900;font-family:inherit;font-size:0.78rem;padding:2px 6px;"
                                title="${escapeHtmlText(i18n('sim.party.15'))}"
                                onchange="updateCoalition('${coal.id}','externalSupportLabel',this.value.trim()||'각외협력')">
                        </div>
                        <div class="coalition-members" style="border-color:#443300;margin-top:6px;">${extChecks}${extIndRows}${(!extChecks && !extIndRows) ? `<div style="color:#333;font-size:0.8rem;padding:4px 0;">${escapeHtmlText(i18n('sim.party.16'))}</div>` : ''}</div>
                    </div>` : `
                    <div style="margin-top:10px;color:#444;font-size:0.75rem;letter-spacing:0.5px;" title="${escapeHtmlText(i18n('sim.party.17'))}">${escapeHtmlText(i18n('sim.party.18'))}</div>`;
        div.innerHTML = `
                    <div style="display:flex;gap:8px;align-items:center;">
                        <!-- 햄버거 드래그 핸들 -->
                        <span class="drag-handle" title="${escapeHtmlText(i18n('sim.party.1'))}">⋮⋮</span>
                        <!-- 연정명 색상 X -->
                        <div style="flex:1;display:flex;gap:4px;align-items:center;min-width:0;">
                            <input type="text" value="${coal.name}" onchange="updateCoalition('${coal.id}','name',this.value)" style="flex:1;min-width:0;">
                            <div class="color-input-group" style="flex-shrink:0;">
                                <input type="text" class="hex-input" value="${coal.color}" onchange="updateCoalitionColorText(this,'${coal.id}')">
                                <input type="color" value="${coal.color}" oninput="updateCoalitionColorPicker(this,'${coal.id}')">
                            </div>
                            <button data-ic class="remove-btn" onclick="removeCoalition('${coal.id}')">✕</button>
                        </div>
                    </div>
                    <!-- 대표당 + 집권 -->
                    <div style="display:flex;gap:6px;align-items:center;margin-top:6px;">
                        ${memberParties.length>0?`<select onchange="updateCoalition('${coal.id}','leadPartyId',this.value||null)"
                            style="flex:1;background:#000;border:1px solid #333;color:var(--tno-gold);font-family:inherit;font-size:0.85rem;padding:3px;min-width:0;">
                            <option value="">${escapeHtmlText(i18n('sim.party.19'))}</option>
                            ${memberParties.map(p=>`<option value="${p.id}" ${coal.leadPartyId===p.id?'selected':''}>${p.name}</option>`).join('')}
                        </select>`:`<span style="flex:1;color:#444;font-size:0.8rem;">${escapeHtmlText(i18n('sim.party.20'))}</span>`}
                        <div class="ruling-selector ${coal.isRuling?'active':''}" onclick="setRuling('coalition','${coal.id}')" style="padding:3px 8px;white-space:nowrap;flex-shrink:0;font-size:0.85rem;">
                            ${coal.isRuling?escapeHtmlText(i18n('sim.party.21')):escapeHtmlText(i18n('sim.party.22'))}
                        </div>
                    </div>
                    <!-- 멤버 (접기 가능) -->
                    <div onclick="toggleCoalitionSection('${coal.id}','members')" style="display:flex;align-items:center;gap:6px;margin-top:10px;cursor:pointer;user-select:none;">
                        <span style="color:#888;font-size:0.8rem;">${membersCollapsed?'▶':'▼'}</span>
                        <span style="color:#555;font-size:0.78rem;letter-spacing:1px;">${escapeHtmlText(i18n('sim.party.23'))}${memberCount})</span>
                    </div>
                    <div class="coalition-members" style="display:${membersCollapsed?'none':'block'};">${memberChecks}${memberIndRows}</div>
                    ${extSectionHtml}`;
        container.appendChild(div);
        startDragReorder(div.querySelector('.drag-handle'), 'coalitionList', '.drag-card-coalition', simState.coalitions, renderCoalitions);
    });
    const singleHeader = document.createElement('div');
    singleHeader.style.cssText = 'margin-top:20px;border-top:1px dashed #444;color:#666;padding-top:8px;';
    singleHeader.innerText = i18n('sim.party.24');
    container.appendChild(singleHeader);
    simState.parties.filter(p => p.status !== 'dissolved' || p.isRuling).forEach(p => {
        const div = document.createElement('div');
        div.className = `ruling-selector ${p.isRuling?'active':''}`;
        div.onclick = () => setRuling('party', p.id);
        div.innerHTML = `<span style="background:${p.color};width:8px;height:8px;display:inline-block;border-radius:50%;"></span> ${p.name}`;
        container.appendChild(div);
    });
    fitDynPhotos(container);
}
