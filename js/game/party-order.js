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
    HemiGameUI.ideologies(container, {
        t: i18n, items: simState.ideologies, ind: IND_IDEOLOGY_ID,
        change: (index, name) => updateIdeology(index, 'name', name),
        rename: updateSubIdeology, add: addSubIdeology, drop: removeSubIdeology,
        enable: setIndependentEnabled, remove: removeIdeology
    });
    container.querySelectorAll('.drag-card-ideology').forEach((div, index) => {
        const ide = simState.ideologies[index];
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
    container.querySelectorAll('[data-seat-sum]').forEach(node => fillSeatSumLine(node, type)); // 합계 줄은 따로 그리는 화면이라 목록이 다 그려진 뒤에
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
    HemiGameUI.coalitions(container, {
        t: i18n,
        items: simState.coalitions.map(coal => ({
            coal: { ...coal, externalSupporters: coal.externalSupporters || [] },
            parties: livingParties([...coal.members, ...(coal.externalSupporters || [])])
                .filter(p => p.ideologyId !== IND_IDEOLOGY_ID)
        })),
        single: simState.parties.filter(p => p.status !== 'dissolved' || p.isRuling),
        independent(key) {
            const ind = simState.independents.find(x => 'ind__' + x.id === key);
            return ind ? ind.name || '#' + (independentSeatNo(ind) ?? '—') : key;
        },
        toggle: toggleCoalitionSection, change: updateCoalition, remove: removeCoalition, rule: setRuling,
        color: (el, id, picker) => (picker ? updateCoalitionColorPicker : updateCoalitionColorText)(el, id),
        assign: (id, member, on, external) => (external ? toggleCoalitionExternalSupport : toggleCoalitionMember)(id, member, on)
    });
    container.querySelectorAll('.drag-card-coalition .drag-handle').forEach(handle =>
        startDragReorder(handle, 'coalitionList', '.drag-card-coalition', simState.coalitions, renderCoalitions));
}
