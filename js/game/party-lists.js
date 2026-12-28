// ===== 의회 > 비례 탭: 정당별 비례(지역구 외) 의석 개별 관리 (구 무소속 탭) =====
// 무소속 정당의 비례 인원은 independents[] 중 지역구에 연결되지 않은 인원을 그대로 사용하고,
// 그 외 정당은 listMembers[ch][partyId] 배열(총 의석 - 지역구 당선자 수만큼 자동 동기화)을 사용한다.
viewState.listMemberInnerTab = 'house';
function switchListMemberInnerTab(ch) {
    viewState.listMemberInnerTab = ch;
    ['house','senate','third'].forEach(c => {
        document.getElementById('innerTabList'+c.charAt(0).toUpperCase()+c.slice(1))?.classList.toggle('active', c===ch);
    });
    renderListMemberList();
}

function updateListMember(ch, partyId, memberId, field, value) {
    const arr = simState.listMembers[ch]?.[partyId];
    const m = arr?.find(x=>String(x.id)===String(memberId));
    if(!m) return;
    gameSession.send({type:'member.change',ref:{type:'list',chamber:ch,partyId,memberId},field,value});
    if(field === 'name') renderCabinetDisplay(); // 목록은 다시 그리지 않음 (updateDistrictMember와 같은 이유)
    else simulate();
}

// 의원 ID를 유지하고 내각의 연결 정보도 같은 사건에서 옮긴다.
function updateListMemberParty(ch, oldPartyId, memberId, newPartyId) {
    if(String(oldPartyId) === String(newPartyId)) return;
    const ref = {type:'list',chamber:ch,partyId:oldPartyId,memberId};
    gameSession.send({type:'member.transfer',ref,to:newPartyId});
    simulate(); refreshUI();
    renderListMemberList(); rerenderCabinetEditors();
}

function uploadListMemberPhoto(input, ch, partyId, memberId) {
    const file = input.files?.[0]; if(!file) return;
    const reader = new FileReader();
    reader.onload = e => {
        const arr = simState.listMembers[ch]?.[partyId];
        const m = arr?.find(x=>String(x.id)===String(memberId));
        if(m) { gameSession.send({type:'member.change',ref:{type:'list',chamber:ch,partyId,memberId},field:'photo',value:e.target.result}); renderListMemberList(); renderCabinetDisplay(); }
    };
    reader.readAsDataURL(file);
}
function removeListMemberPhoto(ch, partyId, memberId) {
    const arr = simState.listMembers[ch]?.[partyId];
    const m = arr?.find(x=>String(x.id)===String(memberId));
    if(m) { gameSession.send({type:'member.change',ref:{type:'list',chamber:ch,partyId,memberId},field:'photo',value:''}); renderListMemberList(); renderCabinetDisplay(); }
}

// 의원 목록은 수백 장이 될 수 있어서, 탭이 안 보일 때(refreshUI 등)는 건너뛰고 탭을 열 때 그린다
function isSetupSubTabShown(sub) {
    return viewState.currentMainTab === 'setup' && !!document.getElementById('content' + sub)?.classList.contains('active');
}

function renderListMemberList() {
    const container = document.getElementById('listMemberList');
    if(!container) return;
    if(!isSetupSubTabShown('List')) return;
    clearMemberCards(container);

    const chambers = chamberList();
    ['house','senate','third'].forEach(c => {
        const btn = document.getElementById('innerTabList'+c.charAt(0).toUpperCase()+c.slice(1));
        if(btn) btn.style.display = chambers.includes(c) ? '' : 'none';
    });
    if(!chambers.includes(viewState.listMemberInnerTab)) viewState.listMemberInnerTab = chambers[0] || 'house';
    ['house','senate','third'].forEach(c => {
        document.getElementById('innerTabList'+c.charAt(0).toUpperCase()+c.slice(1))?.classList.toggle('active', c===viewState.listMemberInnerTab);
    });

    const ch = viewState.listMemberInnerTab;
    updateMemberFilterPopup('list', ch);

    const chamberParties = simState.parties.filter(p=>p[inKeyFor(ch)]);
    const raw = [];
    chamberParties.forEach(p => {
        if(p.ideologyId === IND_IDEOLOGY_ID) {
            simState.independents.filter(x=>x.chamber===ch && !x.districtKey).sort((a,b)=>a.seatIndex-b.seatIndex)
                .forEach(ind => raw.push({ kind:'ind', ind, partyId:p.id }));
        } else {
            (simState.listMembers[ch]?.[p.id]||[]).forEach(m => raw.push({ kind:'list', member:m, partyId:p.id }));
        }
    });

    if(raw.length === 0) {
        container.innerHTML = `<div style="text-align:center;color:#555;padding:20px;">${escapeHtmlText(i18n('sim.list.1'))}</div>`;
        return;
    }

    const entries = raw.map(e => {
        const party = simState.parties.find(p=>p.id===e.partyId);
        const personName = e.kind==='ind' ? e.ind.name : e.member.name;
        const effectiveIdeologyId = e.kind==='ind' ? (e.ind.ideologyId ?? null) : memberEffectiveIdeologyId(e.member, party);
        const seatNo = memberSeatNo(ch, e.kind === 'ind' ? 'i:' + e.ind.id : 'l:' + e.partyId + ':' + e.member.id);
        return { ...e, seatNo, name:null, personName, effectiveIdeologyId };
    });

    const filtered = applyMemberFilters('list', entries, ch);
    if(filtered.length === 0) {
        container.innerHTML = `<div style="text-align:center;color:#555;padding:20px;">${escapeHtmlText(i18n('sim.member.2'))}</div>`;
        return;
    }

    // 비례 의원이 수백 명이어도 버벅이지 않게 앞쪽 카드만 그리고, 목록 끝에 가까워지면 이어서 그린다 (renderMemberCardsPaged)
    const chamberPartyOptions = livingParties().filter(p=>p[inKeyFor(ch)]);
    const buildCard = (e, cards) => {
        const party = simState.parties.find(p=>p.id===e.partyId);
        const div = document.createElement('div');

        if(e.kind === 'ind') {
            const ind = e.ind;
            queueIndependentCard(cards, div, ind, e.seatNo, {type:'independent', memberId:ind.id});
            div.classList.add('drag-card-indmember');
            div.dataset.indId = ind.id;
            const handle = document.createElement('span');
            handle.className = 'drag-handle';
            handle.style.alignSelf = 'center';
            handle.textContent = '⋮⋮';
            div.appendChild(handle);
            startIndependentDragReorder(div.querySelector('.drag-handle'), 'listMemberList', '.drag-card-indmember', ch, renderListMemberList);
        } else {
            const pid = String(e.partyId), mid = String(e.member.id);
            const link = { type:'list', chamber:ch, partyId:e.partyId, memberId:e.member.id };
            queueMemberCard(cards, div, party, e.member, e.partyId, e.seatNo, link, {
                parties: chamberPartyOptions,
                change: (field, value) => updateListMember(ch, pid, mid, field, value),
                transfer: id => updateListMemberParty(ch, pid, mid, id),
                upload: el => uploadListMemberPhoto(el, ch, pid, mid),
                remove: () => removeListMemberPhoto(ch, pid, mid),
                leader: () => designatePartyLeaderFromListSeat(ch, pid, mid)
            });
        }
        return div;
    };
    renderMemberCardsPaged('list', container, filtered, buildCard, ch);
}

// ── 의원 카드 목록 나눠 그리기 (지역구 의원 · 비례대표 공용) ──
// 수백 장을 한 번에(또는 뒤에서 계속) 그리면 탭을 열거나 고칠 때마다 화면이 멈춘다. 처음엔 MEMBER_PAGE장만 그리고,
// 목록 끝(“더 보기” 줄)이 화면에 가까워지면 다음 MEMBER_PAGE장을 붙인다. 이미 펼친 장수와 스크롤 위치는
// 같은 목록(원 · 검색 · 필터가 같음)을 다시 그릴 때 그대로 유지하고, 원이나 검색 · 필터가 바뀌면 처음부터.
const MEMBER_PAGE = 40;
viewState.memberPagerView = { members: { key: null, shown: MEMBER_PAGE }, list: { key: null, shown: MEMBER_PAGE } };
// 다시 그리기 직전(목록을 비우기 전)에 부름 — 이어 그리기를 멈추고 지금 스크롤 위치를 기억해 둔다
function memberPagerStop(container) {
    if(!container) return;
    if(container._memberPager) { container._memberPager.disconnect(); container._memberPager = null; }
    if(container.childElementCount) {
        const scroller = memberScrollParent(container);
        container._memberKeepTop = scroller ? scroller.scrollTop : null;
    }
}
function memberScrollParent(el) {
    for(let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const oy = getComputedStyle(p).overflowY;
        if(oy === 'auto' || oy === 'scroll') return p;
    }
    return null;
}
function queueMemberCard(cards, node, party, member, id, seat, link, actions) {
    const color = party?.color || '#666', vacant = !!member.vacant;
    node.className = 'card-item dyn-row';
    Object.assign(node.style, { display:'flex', gap:'10px', alignItems:'stretch',
        borderLeftColor: vacant ? '#663333' : color, marginBottom:'8px', opacity: vacant ? '0.6' : '' });
    cards.push({
        ...actions, node, seat, color, vacant, t:i18n, name:member.name || '', photo:member.photo,
        party:id, factions:party?.factions || [], faction:member.factionId,
        leader: vacant || isPartyLeaderMatch(id, member.name, member.photo) ? undefined : actions.leader,
        cabinet: host => { host.innerHTML = memberCabinetHtml(link); }
    });
}
function clearMemberCards(container) {
    memberPagerStop(container);
    for (const dispose of container._memberRoots || []) dispose();
    container._memberRoots = [];
    container.replaceChildren();
}
function renderMemberCardsPaged(ns, container, items, buildCard, ch) {
    const st = viewState.memberFilterState[ns];
    const viewKey = [ch, st.query || '', [...st.partyIds].sort().join(','), [...st.ideologyIds].sort().join(',')].join('|');
    const view = viewState.memberPagerView[ns];
    const sameView = view.key === viewKey;
    if(!sameView) { view.key = viewKey; view.shown = MEMBER_PAGE; }
    const scroller = memberScrollParent(container);
    const keepTop = sameView ? container._memberKeepTop : null; // 같은 목록이면 보던 자리 그대로
    container._memberKeepTop = null;
    if(container._memberPager) { container._memberPager.disconnect(); container._memberPager = null; }

    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'member-list-more';
    container.appendChild(more);
    let drawn = 0;
    const drawUpTo = n => {
        const end = Math.min(n, items.length);
        if(end <= drawn) return;
        const divs = [], cards = [];
        const frag = document.createDocumentFragment();
        for(let i = drawn; i < end; i++) { const d = buildCard(items[i], cards); divs.push(d); frag.appendChild(d); }
        if (cards.length) container._memberRoots.push(HemiGameUI.memberPage(cards));
        container.insertBefore(frag, more);
        fitDynPhotos(container, divs.filter(d => d.classList.contains('dyn-row')));
        drawn = end;
        view.shown = Math.max(view.shown, drawn);
        more.style.display = drawn < items.length ? '' : 'none';
        more.textContent = i18n('sim.list.2', { drawn, items: items.length });
    };
    more.onclick = () => drawUpTo(drawn + MEMBER_PAGE);
    drawUpTo(view.shown);
    if(scroller && keepTop != null) scroller.scrollTop = keepTop;
    if(drawn >= items.length || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(es => {
        if(!es.some(e => e.isIntersecting) || drawn >= items.length) return;
        drawUpTo(drawn + MEMBER_PAGE);
        if(drawn >= items.length) { memberPagerStop(container); return; }
        // 붙인 카드가 짧아 "더 보기"가 여전히 가까이 있으면 다시 확인하도록 관찰을 새로 건다
        io.unobserve(more); io.observe(more);
    }, { root: scroller, rootMargin: '0px 0px 800px 0px' });
    io.observe(more);
    container._memberPager = io;
}
