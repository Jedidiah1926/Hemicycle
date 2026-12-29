// Generated from frontend/screens/game/nation-offices.jsx by npm run build.
const IND_IDEOLOGY_ID = 9999;
// ── 국가명·국기 (v1.4.8) ──────────────
simState.nationFlag = ''; // dataURL
function updateNationIdBar() {
    const name = document.getElementById('nationNameInput')?.value?.trim() || '';
    const nameEl = document.getElementById('nationNameDisp');
    if (nameEl)
        nameEl.textContent = name || i18n('sim.main.31');
    const banner = document.getElementById('nationFlagBanner');
    const bannerImg = document.getElementById('nationFlagBannerImg');
    if (simState.nationFlag) {
        // 국기가 있으면 좌측 탭 폭에 맞춘 큰 배너로 표시
        if (bannerImg)
            bannerImg.src = simState.nationFlag;
        if (banner)
            banner.style.display = '';
    }
    else if (banner) {
        banner.style.display = 'none';
    }
}
function renderNationConfig() {
    const img = document.getElementById('nationFlagImg');
    const ph = document.getElementById('nationFlagPh');
    if (img && ph) {
        if (simState.nationFlag) {
            img.src = simState.nationFlag;
            img.style.display = '';
            ph.style.display = 'none';
        }
        else {
            img.style.display = 'none';
            ph.style.display = '';
        }
    }
    const removeBtn = document.getElementById('nationFlagRemoveBtn');
    if (removeBtn)
        removeBtn.style.display = simState.nationFlag ? '' : 'none';
    updateNationIdBar();
    updateDispInfoBar();
}
function uploadNationFlag(input) {
    const file = input.files?.[0];
    if (!file)
        return;
    const reader = new FileReader();
    reader.onload = (e) => {
        simState.nationFlag = e.target.result;
        renderNationConfig();
    };
    reader.readAsDataURL(file);
}
function removeNationFlag() {
    simState.nationFlag = '';
    renderNationConfig();
}
// ── 날짜/회기 (v1.4.8) ──────────────
// 날짜는 연호(선택) + 연 · 월 · 일, 회기는 대수 · 이름 · 회기 번호 · 종류 하나로만 (예전의 글자 직접 입력 · 단순형은 1.5.7에서 삭제 — 불러올 때 변환)
const nationDateMode = 'progressive';
const nationSessionMode = 'individual';
simState.nationSessionType = 'regular'; // 'regular'(정기회) | 'extraordinary'(임시회) — 개별형에서만 사용
simState.nationNextSessionType = 'regular'; // 다음 회기의 종류 — 날짜 줄의 토글로 고르고, "다음 회기"를 누를 때 적용 (지금 회기 종류는 국가 › 날짜에서만 바꿈)
// ── 내각 > 설정: 정부 형태 (v1.5.P) ──────────────
simState.govType = 'parliamentary'; // 'presidential'(대통령제) | 'semi'(이원집정부제) | 'parliamentary'(의원내각제) | 'collective'(집단지도체제)
simState.president = { name: '', photo: '', partyId: null, linkedSeat: null }; // 대통령(+대선 == 행정부 선거)
simState.pm = { name: '', photo: '', partyId: null, linkedSeat: null }; // 총리/국무총리
simState.deputyPms = []; // 부총리 — 여러 명 추가 가능(기본 0명) { id, name, position, photo, partyId, linkedSeat }
simState.cabinetMembers = []; // 국무위원/내각 구성원(집단지도체제에서는 "장관") { id, name, position, photo, partyId, linkedSeat }
simState.collectiveChair = { name: '', photo: '', partyId: null, linkedSeat: null }; // 집단지도체제: 의장
// 이원집정부제 + 양원제 전용: 의회 해산권을 원별로 나눠 대통령=상원 해산, 총리=하원 해산으로 지정 가능
// (기본은 꺼짐 — 켜면 기존 단일 "의회 해산" 권한 주체 설정 대신 이 두 개별 권한을 사용)
simState.splitDissolutionHolders = false;
// 건설적 불신임제(독일·이스라엘식): 켜면 내각 불신임안에 후임 총리를 함께 지명해야 하고,
// 가결되면 공석 없이 그 후임이 바로 총리가 된다 (끄면 기존처럼 가결 시 총리 공석)
simState.constructiveNoConfidence = false;
// ── 총리 선출 과정 ──────────────
simState.pmDirectElectionEnabled = false; // 총리직선제 체크박스 — 켜면 국가>선거>총선에서 "총리 선거" 실행 가능
// 다수당 방식(pmSelectionMethod()==='majority')일 때, 기본은 매번 현재 다수당 대표를 실시간으로
// 따라가지만(소수정부 불신임안이 의미 있으려면 의석 변동만으로 총리가 바뀌면 안 되므로), "고정"하면
// 그 시점의 총리 정보를 그대로 유지하고 의석 변동에 더 이상 반응하지 않음 — 내각 불신임이 가결되면 자동 해제됨
simState.pmMajorityLocked = false;
simState.pmNominee = { name: '', photo: '', partyId: null, linkedSeat: null }; // 대통령 임명제: 심의 상정 전 후보
simState.pmNomineeBillId = null; // 현재 의회 심의 중인 임명동의안 bill id (있으면 심의 진행 중)
// 국무위원/장관 카드에 기본 표시할 라벨 — 집단지도체제에서는 "장관", 그 외에는 "국무위원"
function cabinetMemberRoleLabel() {
    return simState.govType === 'collective' ? i18n('sim.core.1') : i18n('sim.contentSystem.15');
}
// 대통령제에서는 관례상 총리를 "국무총리"라 부르므로, 정부 형태에 따라 탭/라벨 표기를 바꾼다
function pmRoleLabel() {
    return simState.govType === 'presidential' ? i18n('sim.core.2') : i18n('sim.mainContentCabinet.3');
}
// 입헌군주제에서는 "대통령" 자리가 상징적 국가원수인 "국왕"으로 바뀐다 (실권은 총리에게 있음)
function presidentRoleLabel() {
    return simState.govType === 'monarchy' ? i18n('sim.core.3') : i18n('sim.mainContentCabinet.2');
}
// 내각 디스플레이의 직책 이름(대통령/총리·국무총리/부총리/의장/장관·국무위원)을 사용자가 직접 바꿀 수 있게 함 —
// 비워두면(기본값) 정부 형태에 따른 자동 라벨(pmRoleLabel/cabinetMemberRoleLabel)을 그대로 사용
simState.cabinetRoleLabels = { president: '', pm: '', deputyPm: '', chair: '', cabinetMember: '', cabinet: '' };
function cabinetRoleLabelDefault(key) {
    return {
        president: presidentRoleLabel(),
        pm: pmRoleLabel(),
        deputyPm: i18n('sim.contentSystem.11'),
        chair: i18n('sim.contentSystem.13'),
        cabinetMember: cabinetMemberRoleLabel(),
        cabinet: i18n('sim.contentSystem.9'),
    }[key];
}
function effRoleLabel(key) {
    return simState.cabinetRoleLabels[key] || cabinetRoleLabelDefault(key);
}
function updateCabinetRoleLabel(key, val) {
    simState.cabinetRoleLabels[key] = val;
    updatePmRoleLabels();
    updatePresidentRoleLabels();
    updateHolderButtonLabels();
    applyGovTypeTabVisibility();
    renderPmSection();
    renderPresidentSection();
    renderCabinetDisplay();
    applyCabinetDisplayName();
}
// 내각 디스플레이 탭 · 패널 제목에 뜨는 이름 (예: Bundeskabinett) — 비워두면 "내각"
function applyCabinetDisplayName() {
    const name = effRoleLabel('cabinet');
    const tab = document.getElementById('dispTabCabinet');
    if (tab)
        tab.textContent = name;
    const title = document.getElementById('cabinetDispTitle');
    if (title)
        setPromptText(title, name);
}
function renderCabinetRoleLabelInputs() {
    applyCabinetDisplayName();
    ['president', 'pm', 'deputyPm', 'chair', 'cabinetMember', 'cabinet'].forEach((key) => {
        const input = document.getElementById('roleLabel' + key.charAt(0).toUpperCase() + key.slice(1) + 'Input');
        if (!input)
            return;
        input.placeholder = cabinetRoleLabelDefault(key);
        if (document.activeElement !== input)
            input.value = simState.cabinetRoleLabels[key] || '';
    });
}
// 대통령/총리/국무위원의 당적 선택 <select> 옵션 — 무소속 가상 정당은 목록에서 제외하고
// 빈 값("")을 기본 "무소속"으로 취급한다 (의석에 영향 없는 표시 전용 소속이므로)
function officeEditorModel(office) {
    const link = office.linkedSeat && resolveLinkedSeat(office.linkedSeat);
    if (office.linkedSeat && !link)
        office.linkedSeat = null;
    const { name, photo, partyId } = link || office;
    return {
        id: office.id,
        position: office.position,
        name,
        photo,
        partyId,
        linked: !!link,
        parties: livingParties([partyId]).filter((p) => p.ideologyId !== IND_IDEOLOGY_ID),
        color: partyDotColor(partyId),
    };
}
function renderPartyOptions(node, selected) {
    const items = livingParties([selected])
        .filter((p) => p.ideologyId !== IND_IDEOLOGY_ID)
        .map((p) => ({ id: p.id, label: p.name }));
    HemiGameUI.selectOptions(node, { items, selected, empty: i18n('sim.core.4') });
}
function partyDotColor(partyId) {
    if (partyId === null || partyId === undefined || partyId === '')
        return '#666';
    const p = simState.parties.find((x) => x.id === partyId);
    return p ? p.color : '#666';
}
// ── 집권 정당 강조 색 — 비어 있으면 기본 금색(#ffd700 / 테마의 금색) ──
simState.govHighlightColor = '';
function normalizeHexColor(v) {
    let t = String(v || '')
        .trim()
        .replace(/^#?/, '#');
    if (/^#[0-9a-f]{3}$/i.test(t))
        t =
            '#' +
                HemiGameUI.joinViews(t
                    .slice(1)
                    .split('')
                    .map((c) => c + c), '');
    return /^#[0-9a-f]{6}$/i.test(t) ? t.toUpperCase() : '';
}
function govHl(fallback) {
    return simState.govHighlightColor || fallback;
}
// 네온식 빛번짐(글로우) 켜기/끄기 — 끄면 테두리 선만 남는다
simState.govHighlightGlow = true;
function govHlGlow(fallback) {
    if (!simState.govHighlightGlow)
        return 'rgba(0, 0, 0, 0)';
    if (!simState.govHighlightColor)
        return fallback;
    const n = parseInt(simState.govHighlightColor.slice(1), 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, 0.8)`;
}
// ── 대통령/총리/국무위원을 실제 의원(지역구·비례·무소속)과 연결 — 이름·사진·당적 자동 반영 ──────────────
function chamberDisplayName(ch) {
    return (document.getElementById(ch + 'NameInput')?.value ||
        {
            house: i18n('sim.contentSettings.5'),
            senate: i18n('sim.contentSettings.6'),
            third: i18n('sim.contentSettings.7'),
        }[ch] ||
        ch);
}
// linkedSeat: { type:'district', chamber, key } | { type:'list', chamber, partyId, memberId } | { type:'independent', memberId }
// 연결이 끊어진(의원이 삭제된) 경우 null을 반환 — 호출부에서 자동으로 연결 해제 처리
function resolveLinkedSeat(link) {
    if (!link)
        return null;
    if (link.type === 'district') {
        const m = simState.districtMembers[link.chamber]?.[link.key];
        if (!m || m.vacant)
            return null;
        const party = simState.parties.find((p) => p.id === m.partyId);
        if (party?.ideologyId === IND_IDEOLOGY_ID) {
            const ind = simState.independents.find((x) => x.chamber === link.chamber && x.districtKey === link.key);
            return { name: ind?.name || '', photo: ind?.photo || '', partyId: m.partyId };
        }
        return { name: m.name || '', photo: m.photo || '', partyId: m.partyId };
    }
    if (link.type === 'independent') {
        const ind = simState.independents.find((x) => x.id === link.memberId);
        if (!ind)
            return null;
        const indParty = simState.parties.find((p) => p.ideologyId === IND_IDEOLOGY_ID);
        return { name: ind.name || '', photo: ind.photo || '', partyId: indParty ? indParty.id : null };
    }
    if (link.type === 'list') {
        const m = simState.listMembers[link.chamber]?.[link.partyId]?.find((x) => x.id === link.memberId);
        if (!m || m.vacant)
            return null;
        return { name: m.name || '', photo: m.photo || '', partyId: link.partyId };
    }
    return null;
}
// ── 의석 ↔ 내각 양방향 연동 ──
// 내각 자리(대통령 · 총리 · 부총리 · 의장 · 국무위원 · 총리 후보)가 의원과 연결돼 있으면, 그 카드에서 고친 이름 · 사진을
// 의원에게도 쓴다 (정당은 의원 쪽을 따름). 반대로 좌석 정보 카드에서 그 의원을 내각 자리에 임명하거나 연결을 끊을 수 있다.
function changeGovernment(action) {
    gameSession.send({ type: 'government.change', action });
}
function editOffice(key, post, field, value) {
    if (field === 'partyId')
        value = simState.parties.find((p) => String(p.id) === String(value))?.id ?? null;
    const action = { kind: 'edit', post: key, field, value };
    const link = post.linkedSeat;
    if (link && (field === 'name' || field === 'photo')) {
        if (!HemiPlay.on('seat'))
            action.detach = resolveLinkedSeat(link);
        else
            action.sync = !!resolveLinkedSeat(link);
    }
    changeGovernment(action);
    if (action.sync) {
        renderMembersList();
        renderListMemberList();
    }
    if (action.detach === undefined)
        return;
    const f = document.activeElement;
    if (field === 'name' && f?.matches('input'))
        f.addEventListener('blur', () => setTimeout(rerenderCabinetEditors, 0), { once: true });
    else
        setTimeout(rerenderCabinetEditors, 0);
}
const sameSeatLink = (a, b) => !!a &&
    !!b &&
    a.type === b.type &&
    (a.type === 'district'
        ? a.chamber === b.chamber && a.key === b.key
        : a.type === 'list'
            ? a.chamber === b.chamber &&
                String(a.partyId) === String(b.partyId) &&
                String(a.memberId) === String(b.memberId)
            : String(a.memberId) === String(b.memberId));
// 반원 좌석 → 연결 정보 (좌석 배정 키 'd:지역구' · 'l:정당:의원' · 'i:무소속')
function seatLinkFromSeat(ch, i) {
    const key = seatAssignments(ch).bySeat[i];
    if (!key)
        return null;
    if (key.startsWith('d:'))
        return { type: 'district', chamber: ch, key: key.slice(2) };
    if (key.startsWith('l:')) {
        const [, pid, mid] = key.split(':');
        return {
            type: 'list',
            chamber: ch,
            partyId: simState.parties.find((p) => String(p.id) === pid)?.id ?? pid,
            memberId: mid,
        };
    }
    return { type: 'independent', memberId: key.slice(2) };
}
// 지금 정부 형태에서 있는 내각 자리 — { id, label, post }
function cabinetPostList() {
    const out = [];
    if (simState.govType === 'collective')
        out.push({ id: 'chair', label: effRoleLabel('chair'), post: simState.collectiveChair });
    else {
        out.push({ id: 'president', label: effRoleLabel('president'), post: simState.president });
        out.push({ id: 'pm', label: effRoleLabel('pm'), post: simState.pm });
        simState.deputyPms.forEach((d, i) => out.push({
            id: 'dpm:' + d.id,
            label: d.position ||
                (simState.deputyPms.length > 1
                    ? `${effRoleLabel('deputyPm')}${i + 1}`
                    : effRoleLabel('deputyPm')),
            post: d,
        }));
    }
    simState.cabinetMembers.forEach((m, i) => out.push({ id: 'cm:' + m.id, label: m.position || `${effRoleLabel('cabinetMember')}${i + 1}`, post: m }));
    return out;
}
const postHolderName = (post) => {
    const r = post.linkedSeat ? resolveLinkedSeat(post.linkedSeat) : null;
    return r ? r.name : post.name;
};
// 의원 연결 정보 → "의원에서 불러오기"와 같은 글자 (parseMemberPickerValue로 되돌림)
const seatLinkValue = (l) => l.type === 'district'
    ? `district:${l.chamber}:${l.key}`
    : l.type === 'list'
        ? `list:${l.chamber}:${l.partyId}:${l.memberId}`
        : `independent:${l.memberId}`;
// 의원 · 비례 탭 카드의 내각 칸 — 임명하거나 끊으면 보이는 카드의 이 칸만 고친다 (다른 의원이 맡던 자리를 넘겨받을 수 있어 모두)
function memberCabinetHtml(link) {
    return linkCabinetHtml(link, `data-seat-link="${escapeHtmlText(seatLinkValue(link)).replace(/"/g, '&quot;')}"`, (field) => appointLinkToPost(link, field.value));
}
function refreshMemberCabinetChips() {
    HemiGameUI.refreshMemberCabinets();
}
function rerenderCabinetEditors() {
    refreshMemberCabinetChips();
    [
        renderPresidentSection,
        renderChairSection,
        renderPmSection,
        renderDeputyPmsList,
        renderCabinetMembersList,
    ].forEach((fn) => {
        try {
            fn();
        }
        catch (e) {
            /* 그 자리 화면 없음 */
        }
    });
    renderCabinetDisplay();
}
// 좌석 정보 카드의 "내각에 임명" — 그 자리를 이 의원과 연결 (같은 의원이 다른 자리에 있어도 그대로 둠)
function appointSeatToPost(ch, i, postId) {
    appointLinkToPost(seatLinkFromSeat(ch, i), postId);
}
function appointLinkToPost(link, postId) {
    if (!link || !postId)
        return;
    let post = null;
    if (postId === 'dpm:new') {
        addDeputyPm(link);
        post = simState.deputyPms[simState.deputyPms.length - 1];
    }
    else if (postId === 'cm:new') {
        addCabinetMember(link);
        post = simState.cabinetMembers[simState.cabinetMembers.length - 1];
    }
    else
        post = cabinetPostList().find((x) => x.id === postId)?.post;
    if (!post)
        return;
    if (postId !== 'dpm:new' && postId !== 'cm:new')
        changeGovernment({ kind: 'link', post: postId, link });
    rerenderCabinetEditors();
    const label = cabinetPostList().find((x) => x.post === post)?.label || '';
    const r = resolveLinkedSeat(link);
    if (typeof showKbdToast === 'function')
        showKbdToast(`${r?.name || i18n('sim.core.5')} → ${label}`);
    if (viewState.seatInfoCardTarget) {
        const t = viewState.seatInfoCardTarget;
        viewState.seatInfoCardTarget = null;
        showSeatInfoCard(t.chamber, t.hit, viewState.lastSeatCardPos.x, viewState.lastSeatCardPos.y);
    }
}
function unlinkPostFromSeat(postId) {
    const post = cabinetPostList().find((x) => x.id === postId)?.post;
    if (!post)
        return;
    // 연결을 끊어도 지금 이름 · 사진은 자리에 남긴다
    const r = post.linkedSeat ? resolveLinkedSeat(post.linkedSeat) : null;
    changeGovernment({ kind: 'link', post: postId, link: null, identity: r });
    rerenderCabinetEditors();
    if (viewState.seatInfoCardTarget) {
        const t = viewState.seatInfoCardTarget;
        viewState.seatInfoCardTarget = null;
        showSeatInfoCard(t.chamber, t.hit, viewState.lastSeatCardPos.x, viewState.lastSeatCardPos.y);
    }
}
viewState.lastSeatCardPos = { x: 0, y: 0 };
// 대통령/총리/국무위원 카드에 넣을 "의원에서 불러오기" 드롭다운의 옵션 목록 —
// 원별 지역구 당선자 → 비례 의원 → 비례·무소속 순으로 나열.
// filterPartyId를 지정하면 그 정당(무소속 항목이면 무소속 의원) 소속 의원만 보여준다 —
// 대선/총리선거 후보 설정처럼 특정 정당의 후보 슬롯에 다른 정당 의원이 섞여 나오면 안 되는 곳에서 사용.
function memberPickerOptionsHtml(filterPartyId) {
    const filterIsInd = filterPartyId !== undefined &&
        simState.parties.find((p) => p.id === filterPartyId)?.ideologyId === IND_IDEOLOGY_ID;
    const opts = [HemiGameUI.jsx("option", { value: '' }, i18n('sim.core.6'))];
    chamberList().forEach((ch) => {
        const chLabel = chamberDisplayName(ch);
        districtMemberKeys(ch).forEach((key) => {
            const m = simState.districtMembers[ch][key];
            if (!m || m.vacant)
                return;
            const seatNo = memberSeatNo(ch, 'd:' + key);
            if (filterPartyId !== undefined && m.partyId !== filterPartyId)
                return;
            const party = simState.parties.find((p) => p.id === m.partyId);
            const isInd = party?.ideologyId === IND_IDEOLOGY_ID;
            const ind = isInd
                ? simState.independents.find((x) => x.chamber === ch && x.districtKey === key)
                : null;
            const nm = isInd ? ind?.name || '무소속' : m.name || i18n('sim.core.7');
            opts.push(HemiGameUI.jsx("option", { value: HemiGameUI.label('district:' + ch + ':' + key) },
                "[",
                HemiGameUI.content(chLabel),
                "] #",
                HemiGameUI.content(seatNo ?? '—'),
                " ",
                HemiGameUI.content(nm),
                ' (',
                HemiGameUI.content(party?.name || ''),
                ")"));
        });
        simState.parties
            .filter((p) => p.ideologyId !== IND_IDEOLOGY_ID && (filterPartyId === undefined || p.id === filterPartyId))
            .forEach((p) => {
            (simState.listMembers[ch]?.[p.id] || []).forEach((m) => {
                if (m.vacant)
                    return;
                opts.push(HemiGameUI.jsx("option", { value: HemiGameUI.label('list:' + ch + ':' + p.id + ':' + m.id) },
                    "[",
                    HemiGameUI.content(chLabel),
                    " ",
                    i18n('sim.core.8'),
                    ' ',
                    HemiGameUI.content(m.name || escapeHtmlText(i18n('sim.core.7'))),
                    ' (',
                    HemiGameUI.content(p.name),
                    ")"));
            });
        });
        if (filterPartyId === undefined || filterIsInd) {
            simState.independents
                .filter((x) => x.chamber === ch && !x.districtKey)
                .forEach((ind) => {
                const label = ind.name || `#${independentSeatNo(ind) ?? '—'}`;
                opts.push(HemiGameUI.jsx("option", { value: HemiGameUI.label('independent:' + ind.id) },
                    "[",
                    HemiGameUI.content(chLabel),
                    " ",
                    i18n('sim.core.9'),
                    " ",
                    HemiGameUI.content(label)));
            });
        }
    });
    return HemiGameUI.joinViews(opts, '');
}
// "의원에서 불러오기" 목록은 의원 수(수백 명) × 카드 수만큼 <option>이 생겨 탭을 열 때 1초 넘게 걸렸다.
// 처음엔 빈 줄 하나만 그려 두고, 목록을 실제로 열거나(마우스 · 키보드) 포커스할 때 채운다
function memberPickerLazyHtml(filterPartyId) {
    return HemiGameUI.jsx("option", { value: '' }, i18n('sim.core.6'));
}
function memberPickerLazyAttr(filterPartyId) {
    return `data-member-picker="${filterPartyId === undefined ? '*' : filterPartyId}"`;
}
function setLazyMemberPicker(picker, filterPartyId) {
    if (!picker)
        return;
    HemiGameUI.surface(picker, memberPickerLazyHtml());
    picker.setAttribute('data-member-picker', filterPartyId === undefined ? '*' : String(filterPartyId));
}
function fillMemberPicker(sel) {
    if (!sel || !sel.hasAttribute('data-member-picker'))
        return;
    const f = sel.getAttribute('data-member-picker');
    sel.removeAttribute('data-member-picker');
    const keep = sel.value;
    HemiGameUI.surface(sel, memberPickerOptionsHtml(f === '*' ? undefined : isNaN(+f) ? f : +f));
    sel.value = keep;
}
['mousedown', 'focusin', 'keydown', 'touchstart'].forEach((ev) => document.addEventListener(ev, (e) => {
    const sel = e.target && e.target.closest ? e.target.closest('select[data-member-picker]') : null;
    if (sel)
        fillMemberPicker(sel);
    const seat = e.target.closest && e.target.closest('select[data-seat-pick]');
    if (seat)
        fillSeatPick(seat);
    const cab = e.target.closest && e.target.closest('select[data-cab-link]');
    if (cab)
        fillCabinetPicker(cab);
}, { capture: true, passive: true }));
function parseMemberPickerValue(val) {
    if (!val)
        return null;
    const parts = val.split(':');
    if (parts[0] === 'district')
        return { type: 'district', chamber: parts[1], key: parts.slice(2).join(':') };
    if (parts[0] === 'list')
        return {
            type: 'list',
            chamber: parts[1],
            partyId: simState.parties.find((p) => String(p.id) === parts[2])?.id ?? parts[2],
            memberId: parts[3],
        };
    if (parts[0] === 'independent')
        return { type: 'independent', memberId: parts[1] };
    return null;
}
