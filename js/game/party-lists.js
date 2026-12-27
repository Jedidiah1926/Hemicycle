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
    m[field] = value;
    if(field === 'name') renderCabinetDisplay(); // 목록은 다시 그리지 않음 (updateDistrictMember와 같은 이유)
    else simulate();
}

// 비례 의원 당적 변경 — 기존 정당 의석 -1, 새 정당 의석 +1 (이름은 새 소속의 빈 슬롯으로 이어받음)
function updateListMemberParty(ch, oldPartyId, memberId, newPartyId) {
    const arr = simState.listMembers[ch]?.[oldPartyId];
    const idx = arr?.findIndex(x=>String(x.id)===String(memberId));
    if(idx === undefined || idx === -1) return;
    const movedName = arr[idx].name;
    const movedPhoto = arr[idx].photo;
    const oldParty = simState.parties.find(p=>String(p.id)===String(oldPartyId));
    const newParty = simState.parties.find(p=>String(p.id)===String(newPartyId));
    if(!newParty || String(newParty.id)===String(oldPartyId)) return;
    // 이 의원이 맡은 내각 자리 — 옮긴 뒤 새 자리로 다시 잇는다 (정당이 바뀌면 연결 정보가 달라져 끊어졌다)
    const heldPosts = cabinetPostList().map(x => x.post).filter(o => sameSeatLink(o.linkedSeat, { type:'list', chamber: ch, partyId: oldPartyId, memberId }));
    heldPosts.forEach(o => { o.linkedSeat = null; });
    arr.splice(idx, 1);
    const seatKey = seatKeyFor(ch);
    if(oldParty) oldParty[seatKey] = Math.max(0, (oldParty[seatKey]||0) - 1);
    newParty[seatKey] = (newParty[seatKey]||0) + 1;
    simulate();
    refreshUI();
    if(movedName || movedPhoto || heldPosts.length) {
        let newLink = null;
        if(newParty.ideologyId === IND_IDEOLOGY_ID) {
            const freeInd = simState.independents.find(x=>x.chamber===ch && !x.districtKey && !x.name && !x.photo);
            if(freeInd) { if(movedName) freeInd.name = movedName; if(movedPhoto) freeInd.photo = movedPhoto; newLink = { type:'independent', memberId: freeInd.id }; }
        } else {
            const newArr = simState.listMembers[ch]?.[newParty.id] || [];
            const target = [...newArr].reverse().find(x => !x.name && !x.photo);
            if(target) { if(movedName) target.name = movedName; if(movedPhoto) target.photo = movedPhoto; newLink = { type:'list', chamber: ch, partyId: newParty.id, memberId: target.id }; }
        }
        if(newLink) heldPosts.forEach(o => { o.linkedSeat = { ...newLink }; });
        renderListMemberList();
        if(heldPosts.length) rerenderCabinetEditors();
    }
}

function uploadListMemberPhoto(input, ch, partyId, memberId) {
    const file = input.files?.[0]; if(!file) return;
    const reader = new FileReader();
    reader.onload = e => {
        const arr = simState.listMembers[ch]?.[partyId];
        const m = arr?.find(x=>String(x.id)===String(memberId));
        if(m) { m.photo = e.target.result; renderListMemberList(); renderCabinetDisplay(); }
    };
    reader.readAsDataURL(file);
}
function removeListMemberPhoto(ch, partyId, memberId) {
    const arr = simState.listMembers[ch]?.[partyId];
    const m = arr?.find(x=>String(x.id)===String(memberId));
    if(m) { m.photo = ''; renderListMemberList(); renderCabinetDisplay(); }
}

// 의원 목록은 수백 장이 될 수 있어서, 탭이 안 보일 때(refreshUI 등)는 건너뛰고 탭을 열 때 그린다
function isSetupSubTabShown(sub) {
    return viewState.currentMainTab === 'setup' && !!document.getElementById('content' + sub)?.classList.contains('active');
}

function renderListMemberList() {
    const container = document.getElementById('listMemberList');
    if(!container) return;
    if(!isSetupSubTabShown('List')) return;
    memberPagerStop(container);
    container.innerHTML = '';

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
    const chamberPartyOptions = simState.parties.filter(p=>p[inKeyFor(ch)]);
    const buildCard = e => {
        const party = simState.parties.find(p=>p.id===e.partyId);
        const div = document.createElement('div');

        if(e.kind === 'ind') {
            const ind = e.ind;
            div.className = 'card-item dyn-row drag-card-indmember';
            div.dataset.indId = ind.id;
            div.style.cssText = 'display:flex;gap:10px;align-items:stretch;border-left-color:#999;margin-bottom:8px;';
            div.innerHTML = `<span class="drag-handle" style="align-self:center;">⋮⋮</span>` + buildIndependentCardBody(ind, { seatNo: e.seatNo, extraHtml: memberCabinetHtml({ type:'independent', memberId: ind.id }) });
            startIndependentDragReorder(div.querySelector('.drag-handle'), 'listMemberList', '.drag-card-indmember', ch, renderListMemberList);
        } else {
            const m = e.member;
            div.className = 'card-item dyn-row';
            div.style.cssText = `display:flex;gap:10px;align-items:stretch;border-left-color:${party?.color||'#666'};margin-bottom:8px;`;
            div.innerHTML = `
                        <div class="leader-photo-box dyn-photo" data-ratio="0.8" style="width:52px;height:65px;flex-shrink:0;">
                            ${m.photo?`<img src="${m.photo}" alt="">`:'<div class="photo-ph">👤</div>'}
                            <input type="file" accept="image/*" onchange="uploadListMemberPhoto(this,'${ch}','${e.partyId}','${m.id}')">
                        </div>
                        <div class="dyn-ref" style="flex:1;display:flex;flex-direction:column;gap:6px;min-width:0;">
                            <div style="display:flex;align-items:center;gap:8px;">
                                <span style="color:#555;font-size:0.75rem;flex-shrink:0;" title="${escapeHtmlText(i18n('sim.member.6'))}">#${e.seatNo ?? '—'}</span>
                                <span style="width:9px;height:9px;background:${party?.color||'#666'};border-radius:50%;flex-shrink:0;"></span>
                                <span style="color:#888;font-size:0.8rem;">${escapeHtmlText(i18n('sim.contentElecGeneral.5'))}</span>
                            </div>
                            <input type="text" value="${m.name||''}" placeholder="${escapeHtmlText(i18n('sim.indep.8'))}"
                                style="width:100%;box-sizing:border-box;background:#000;border:1px solid #2a2a2a;color:#e0e0e0;font-family:inherit;font-size:0.9rem;padding:5px 8px;"
                                onchange="updateListMember('${ch}','${e.partyId}','${m.id}','name',this.value)">
                            <select onchange="updateListMemberParty('${ch}','${e.partyId}','${m.id}',parseInt(this.value))"
                                style="width:100%;background:#000;border:1px solid #333;color:var(--tno-gold);font-family:inherit;font-size:0.85rem;padding:4px;">
                                ${chamberPartyOptions.map(p=>`<option value="${p.id}" ${String(e.partyId)===String(p.id)?'selected':''}>${p.name}</option>`).join('')}
                            </select>
                            ${(party?.factions||[]).length>0?`
                            <select onchange="updateListMember('${ch}','${e.partyId}','${m.id}','factionId',this.value||null)"
                                style="width:100%;background:#000;border:1px solid #333;color:#aaa;font-family:inherit;font-size:0.85rem;padding:4px;">
                                <option value="">${escapeHtmlText(i18n('sim.member.7'))}</option>
                                ${party.factions.map(f=>`<option value="${f.id}" ${m.factionId===f.id?'selected':''}>${f.name}</option>`).join('')}
                            </select>`:''}
                            ${memberCabinetHtml({ type:'list', chamber: ch, partyId: e.partyId, memberId: m.id })}
                            ${m.photo?`<button onclick="removeListMemberPhoto('${ch}','${e.partyId}','${m.id}')" style="background:transparent;border:1px solid #333;color:#555;font-family:inherit;font-size:0.75rem;padding:2px 8px;cursor:pointer;text-align:left;">${escapeHtmlText(i18n('sim.contentPresident.6'))}</button>`:''}
                            ${!isPartyLeaderMatch(e.partyId, m.name, m.photo)?`<button onclick="designatePartyLeaderFromListSeat('${ch}','${e.partyId}','${m.id}')" style="background:transparent;border:1px solid #443300;color:#c9a227;font-family:inherit;font-size:0.75rem;padding:2px 8px;cursor:pointer;text-align:left;">${escapeHtmlText(i18n('sim.indep.9'))}</button>`:''}
                        </div>
                    `;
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
        const divs = [];
        const frag = document.createDocumentFragment();
        for(let i = drawn; i < end; i++) { const d = buildCard(items[i]); divs.push(d); frag.appendChild(d); }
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
