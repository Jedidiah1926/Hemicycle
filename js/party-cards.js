// ===== 의회 › 정당 — 기존 카드 =====
// 정당마다 카드 한 장(정보), 당수 · 원내대표(당수), 로고(로고)를 모두 펼쳐 보이는 화면. 세이브의 partyUi가 'cards'일 때 쓴다 (기본값).
// 'file'이면 한 줄 목록과 정당 파일(js/party-file.js, 베타)이 대신한다. 어느 쪽을 그릴지는 party-file.js가 정하고,
// 정보 · 당수 · 로고는 사이드바의 하위 폴더로 고른다 (window.HemiSideViews.subTabParty).
(function () {
    'use strict';
    let dissolvedPartiesCollapsed = true; // 목록 맨 아래 "해산된 정당" 묶음
    const partyCardCollapsed = p => p._collapsed ?? (p.status === 'dissolved'); // 해산된 정당은 한 줄로 접혀 있는 게 기본
    function togglePartyCollapse(pid) {
        const p = simState.parties.find(x => x.id === pid);
        if (!p) return;
        p._collapsed = !partyCardCollapsed(p);
        renderPartyInfoList();
    }

    function draw(box, view, { baseModel, peopleModel, factionModel }) {
        box.className = '';
        const info = view === 'info';
        const canonicalIndParty = info ? simState.parties.find(p => p.ideologyId === IND_IDEOLOGY_ID) : null;
        // 끌어서 옮길 때는 화면에 보이는 정당끼리만 자리를 바꾸고, 무소속 · 해산된 정당은 제자리에 둔다
        const order = simState.parties.filter(p => p !== canonicalIndParty && p.status !== 'dissolved');
        const commitOrder = () => {
            const moving = new Set(order);
            const slots = simState.parties.map((p, i) => moving.has(p) ? i : -1).filter(i => i >= 0);
            if(slots.some((at, i) => simState.parties[at] !== order[i])) { slots.forEach((at, i) => { simState.parties[at] = order[i]; }); simState.manualSort = true; }
            renderPartyInfoList();
        };
        const gone = info ? simState.parties.filter(p => p !== canonicalIndParty && p.status === 'dissolved') : [];
        const indices = new Map(simState.parties.map((p, i) => [p, i]));
        const model = p => {
            const idx = indices.get(p);
            return {
                id: p.id, base: baseModel(p, idx, true), ruling: p.isRuling,
                people: info ? undefined : peopleModel(p), factions: factionModel(p, idx, true),
                collapsed: partyCardCollapsed(p), toggle: () => togglePartyCollapse(p.id)
            };
        };
        const dispose = HemiGameUI.partyCards(box, {
            view, t: i18n, active: order.map(model), gone: dissolvedPartiesCollapsed ? [] : gone.map(model),
            manual: simState.manualSort, sort: () => autoSortParties(),
            group: gone.length ? i18n('sim.extraParl.dissolved', { n: gone.length }) : '',
            expanded: !dissolvedPartiesCollapsed,
            toggle() { dissolvedPartiesCollapsed = !dissolvedPartiesCollapsed; renderPartyInfoList(); }
        });
        if (info) {
            const byId = new Map(simState.parties.map(p => [String(p.id), p]));
            box.querySelectorAll('.drag-card-party > div:first-child > .drag-handle').forEach(handle =>
                startDragReorder(handle, 'partyInfoList', '.drag-card-party', order, commitOrder));
            box.querySelectorAll('.faction-drag-handle').forEach(handle => {
                const p = byId.get(handle.closest('[data-party-card]').dataset.partyCard);
                startDragReorder(handle, handle.closest('.pf-facs').id, '.drag-card-faction', p.factions, renderPartyInfoList);
            });
        } else fitDynPhotos(box);
        return dispose;
    }

    // 정당별 소속 의원실 "전체" 체크박스 동기화
    function syncPartyChamberAll(idx) {
        const p = simState.parties[idx];
        if(!p) return;
        const chambers = chamberList();
        const allBox = document.getElementById('partyChamberAll_'+idx);
        if(!allBox) return;
        const inKeys = { house:'inHouse', senate:'inSenate', third:'inThird' };
        allBox.checked = chambers.every(c => p[inKeys[c]]);
    }

    Object.assign(window, { togglePartyCollapse, syncPartyChamberAll });
    window.HemiPartyCards = {
        draw,
        // 그 정당의 카드가 보이게 — 접혀 있으면 펼친다
        reveal(p) { if (p.status === 'dissolved') dissolvedPartiesCollapsed = false; if (partyCardCollapsed(p)) p._collapsed = false; },
    };
})();
