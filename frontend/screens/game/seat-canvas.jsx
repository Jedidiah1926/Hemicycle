// 좌석 강조 — 원래보다 20%쯤 크게, 같은 색으로 떠오르게(그림자) + 맞붙은 테두리. 카드를 연 좌석은 테두리를 굵게
function drawSeatFocus(ctx, x, y, r, fill, strong) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r * 1.02, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 8;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = strong ? 2.5 : 1.5;
    ctx.strokeStyle = tc('#fff', '--m-text');
    ctx.stroke();
    ctx.restore();
}
const seatIsSelected = (chamber, i) =>
    !!viewState.seatInfoCardTarget &&
    viewState.seatInfoCardTarget.chamber === chamber &&
    viewState.seatInfoCardTarget.hit === i;
// 마우스를 올린 좌석의 짧은 미리보기 — #번호 · 의원 · 정당 (자세한 정보는 눌러서 카드로)
function seatHoverText(chamber, i) {
    const d = localState.dotCache[chamber]?.[i];
    if (!d) return '';
    const seated = seatMemberInfo(chamber, i);
    const who = d.partyName === '무소속' ? d.independentName || '무소속' : seated?.name || '';
    return [`#${i + 1}`, who, d.partyName === '무소속' ? '무소속' : d.partyName].filter(Boolean).join(' · ');
}
// 정보 카드는 바깥을 누르거나 Esc로 닫힘 (× 없이도) — 좌석을 누르는 건 캔버스 클릭이 처리 (다른 좌석이면 바꿔 열기, 같은 좌석이면 닫기)
document.addEventListener(
    'pointerdown',
    (e) => {
        const card = document.getElementById('seatInfoCard');
        if (!card || card.style.display !== 'block') return;
        if (card.contains(e.target)) return;
        if (e.target.closest && e.target.closest('#houseCanvas, #senateCanvas, #thirdCanvas')) return;
        closeSeatInfoCard();
    },
    true
);

// 본원(하원/상원/삼원) 좌석 캔버스는 더 이상 호버 툴팁을 띄우지 않는다 —
// 클릭 시 좌석 정보 카드(showSeatInfoCard)로 대체되었으므로, 호버는 커서 힌트 + 흰색 고리(토성 고리처럼 좌석과 떨어진)로 표시한다.
function handleCanvasMouseMove(e, chamber) {
    const cvs = e.target;
    const rect = cvs.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const scaleX = cvs.width / dpr / rect.width;
    const scaleY = cvs.height / dpr / rect.height;
    const mx = (e.clientX - rect.left) * scaleX;
    const my = (e.clientY - rect.top) * scaleY;

    const dots = localState.dotCache[chamber];
    let hit = -1;
    dots.forEach((d, i) => {
        if (Math.hypot(mx - d.x, my - d.y) <= d.r * 1.5) hit = i;
    });
    cvs.style.cursor = hit !== -1 ? 'pointer' : 'default';
    const tip = document.getElementById('tooltipBox');
    if (tip) {
        if (hit !== -1 && !seatIsSelected(chamber, hit))
            positionTooltip(tip, seatHoverText(chamber, hit), e.clientX, e.clientY);
        else if (tip.dataset.seatTip || hit === -1) tip.style.display = 'none';
        tip.dataset.seatTip = hit !== -1 ? '1' : '';
    }

    if (viewState.hoveredSeat[chamber] !== hit) {
        viewState.hoveredSeat[chamber] = hit;
        redrawChamber(cvs.id, chamber);
    }
}

function handleCanvasMouseLeave(e, chamber) {
    if (e?.target) e.target.style.cursor = 'default';
    const tip = document.getElementById('tooltipBox');
    if (tip && tip.dataset.seatTip) {
        tip.style.display = 'none';
        tip.dataset.seatTip = '';
    }
    if (viewState.hoveredSeat[chamber] !== -1) {
        viewState.hoveredSeat[chamber] = -1;
        redrawChamber(e.target.id, chamber);
    }
}

// 좌석 클릭 시 뜨는 정보 카드 (호버 대신 클릭으로 열고 닫음)
viewState.seatInfoCardTarget = null;
function showSeatInfoCard(chamber, hit, clientX, clientY) {
    const card = document.getElementById('seatInfoCard');
    const body = document.getElementById('seatInfoCardBody');
    if (!card || !body) return;

    // 같은 좌석을 다시 클릭하면 닫기
    if (
        viewState.seatInfoCardTarget &&
        viewState.seatInfoCardTarget.chamber === chamber &&
        viewState.seatInfoCardTarget.hit === hit &&
        card.style.display === 'block'
    ) {
        closeSeatInfoCard();
        return;
    }

    const d = localState.dotCache[chamber][hit];
    if (!d) return;
    const nameLabel = d.independentName ? d.independentName : d.partyName;
    // 좌석 번호는 반원 좌석 순서 하나로 통일 — 의원 카드의 #번호와 같다
    const seatLabel = `#${hit + 1}`;
    const seated = seatMemberInfo(chamber, hit);

    const titleEl = document.getElementById('seatInfoCardTitle');
    if (titleEl) {
        const baseTitle =
            d.partyName === '무소속'
                ? `${d.independentName || '무소속'} ${seatLabel}`
                : i18n('sim.export.5', { seatLabel });
        titleEl.textContent = d.isRuling ? `★ ${baseTitle}` : baseTitle;
    }

    const rows = [];
    if (seated && seated.name && d.partyName !== '무소속')
        rows.push(i18n('sim.export.6', { name: escapeHtmlText(seated.name) }));
    if (seated)
        rows.push(
            seated.kind === 'district'
                ? i18n('sim.export.7', { place: escapeHtmlText(seated.place) })
                : i18n('sim.mainContentSetup.6')
        );
    if (d.partyName !== '무소속') rows.push(i18n('sim.export.8', { nameLabel }));
    if (d.factionName) rows.push(i18n('sim.export.9', { factionName: d.factionName }));
    rows.push(i18n('sim.export.10', { ideology: d.ideology }));
    if (d.coalitionName) rows.push(i18n('sim.export.11', { coalitionName: d.coalitionName }));
    else if (d.externalSupport)
        rows.push(
            <>
                {i18n('sim.export.13')}{' '}
                <span
                    style={HemiGameUI.style(
                        'color:var(--tno-gold);font-weight:bold;border-bottom:2px dashed var(--tno-gold);'
                    )}
                    title={i18n('sim.export.12')}
                >
                    {HemiGameUI.content(d.externalSupport)}
                    {' (C&S)'}
                </span>
            </>
        );
    if (d.partyStatus === 'dissolved')
        rows.push(
            <>
                {i18n('sim.export.14')}{' '}
                <span className={'party-status-badge status-dissolved'}>{i18n('sim.export.3')}</span>
            </>
        );
    if (d.partyStatus === 'banned')
        rows.push(
            <>
                {i18n('sim.export.14')}{' '}
                <span className={'party-status-badge status-banned'}>{i18n('sim.vote.32')}</span>
            </>
        );
    HemiGameUI.surface(
        body,
        <>
            {HemiGameUI.content(rows.map((r) => <div>{HemiGameUI.content(r)}</div>))}
            {HemiGameUI.content(seatCabinetHtml(chamber, hit))}
        </>
    );

    viewState.lastSeatCardPos = { x: clientX, y: clientY };
    const prevTarget = viewState.seatInfoCardTarget;
    viewState.seatInfoCardTarget = { chamber, hit };
    card.style.display = 'block';
    positionFloatingBox(card, clientX, clientY);
    const tip = document.getElementById('tooltipBox');
    if (tip) tip.style.display = 'none';
    redrawSeatChambers(prevTarget ? [prevTarget.chamber, chamber] : [chamber]);
}

// 카드를 열고 닫을 때 그 원의 반원을 다시 그려 고른 좌석 강조를 맞춘다
function redrawSeatChambers(chs) {
    [...new Set(chs)].forEach((ch) => {
        const id = ch === 'senate' ? 'senateCanvas' : ch === 'third' ? 'thirdCanvas' : 'houseCanvas';
        try {
            if (document.getElementById(id)) redrawChamber(id, ch);
        } catch (e) {
            /* 아직 안 그려짐 */
        }
    });
}

// 좌석 정보 카드 아래 — 이 의원이 맡은 내각 자리 (끊기 ×) · "내각에 임명" 고르기
function seatCabinetHtml(chamber, hit) {
    return linkCabinetHtml(seatLinkFromSeat(chamber, hit), '', (field) =>
        appointSeatToPost(chamber, hit, field.value)
    );
}
function linkCabinetHtml(link, attrs, appointCall) {
    if (!link || !resolveLinkedSeat(link)) return '';
    const posts = cabinetPostList();
    const held = posts.filter((x) => sameSeatLink(x.post.linkedSeat, link));
    const esc = escapeHtmlText;
    const heldHtml = held.length ? (
        <div className={'seat-cab-held'}>
            {i18n('sim.export.15')}{' '}
            {HemiGameUI.joinViews(
                held.map((x) => (
                    <span className={'seat-cab-chip'}>
                        {x.label}
                        <button
                            {...HemiGameUI.fields('button', {
                                'data-ic': '',
                                type: 'button',
                                title: escapeHtmlText(i18n('sim.export.16')),
                                ...HemiGameUI.props(
                                    HemiGameUI.bindControl('click', () => unlinkPostFromSeat(x.id))
                                ),
                            })}
                        >
                            ✕
                        </button>
                    </span>
                )),
                ' '
            )}
        </div>
    ) : (
        ''
    );
    return (
        <div {...HemiGameUI.fields('div', { class: 'seat-cab', ...HemiGameUI.props(attrs) })}>
            {heldHtml}
            <select
                {...HemiGameUI.fields('select', {
                    'data-cab-link': esc(seatLinkValue(link)).replace(/"/g, '&quot;'),
                    ...HemiGameUI.props(HemiGameUI.bindControl('change', appointCall)),
                })}
            >
                <option value={''}>{i18n('sim.export.20')}</option>
            </select>
        </div>
    );
}
// 내각 자리 목록은 누를 때 채운다 (fillMemberPicker와 같은 때) — 의원 카드마다 자리 수십 개를 미리 만들면 의원 탭이 느려진다
function fillCabinetPicker(sel) {
    const link = parseMemberPickerValue(sel.dataset.cabLink),
        esc = escapeHtmlText;
    sel.removeAttribute('data-cab-link');
    const posts = cabinetPostList();
    const held = posts.filter((x) => sameSeatLink(x.post.linkedSeat, link));
    const opts = (
        <>
            {HemiGameUI.content(
                <>
                    {HemiGameUI.content(
                        posts
                            .filter((x) => !held.includes(x))
                            .map((x) => (
                                <option value={x.id}>
                                    {x.label}
                                    {HemiGameUI.content(
                                        postHolderName(x.post)
                                            ? ' ' + i18n('sim.export.17', { post: esc(postHolderName(x.post)) })
                                            : ' ' + i18n('sim.export.18')
                                    )}
                                </option>
                            ))
                    )}
                    {HemiGameUI.content(
                        simState.govType !== 'collective' ? (
                            <option value={'dpm:new'}>
                                {i18n('sim.export.19')} {effRoleLabel('deputyPm')}
                            </option>
                        ) : (
                            ''
                        )
                    )}
                </>
            )}
            {HemiGameUI.content(
                <option value={'cm:new'}>
                    {i18n('sim.export.19')} {effRoleLabel('cabinetMember')}
                </option>
            )}
        </>
    );
    sel.append(HemiGameUI.nativeNodes(opts));
}

function closeSeatInfoCard() {
    const prev = viewState.seatInfoCardTarget;
    viewState.seatInfoCardTarget = null;
    const card = document.getElementById('seatInfoCard');
    if (card) card.style.display = 'none';
    if (prev) redrawSeatChambers([prev.chamber]);
}
