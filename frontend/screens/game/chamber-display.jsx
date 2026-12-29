// ===== 의원실 중앙 표시 (의석 수 / 로고) — 국가>설정에서 의원실별로 선택 =====
simState.chamberLogos = { house: '', senate: '', third: '' };
simState.chamberCenterMode = { house: 'seats', senate: 'seats', third: 'seats' }; // 'seats' | 'logo'
localState.chamberLogoImgCache = { house: null, senate: null, third: null }; // { src, img } — 매 프레임 새로 디코딩하지 않도록 캐시

// ── 의회 > 의회 설정: 각 원의 의장/부의장 ──────────────
// deputies: 부의장 — 여러 명 추가/삭제 가능 (기본 0명), 부총리(deputyPms)와 동일한 패턴
simState.chamberLeaders = {
    house: { speaker: { name: '', photo: '' }, deputies: [] },
    senate: { speaker: { name: '', photo: '' }, deputies: [] },
    third: { speaker: { name: '', photo: '' }, deputies: [] },
};

function renderChamberLeaders() {
    const container = document.getElementById('chamberLeadersList');
    if (!container) return;
    const chambers = chamberList();
    const chamberLabel = {
        house: document.getElementById('houseNameInput')?.value || i18n('sim.contentSettings.5'),
        senate: document.getElementById('senateNameInput')?.value || i18n('sim.contentSettings.6'),
        third: document.getElementById('thirdNameInput')?.value || i18n('sim.contentSettings.7'),
    };
    HemiGameUI.surface(
        container,
        chambers.map((ch) => {
            const deputies = simState.chamberLeaders[ch].deputies || [];
            return (
                <>
                    {'\n                '}
                    <div style={HemiGameUI.style('margin-bottom:16px;')}>
                        {'\n                    '}
                        <div
                            style={HemiGameUI.style(
                                'color:#666;font-size:0.8rem;margin-bottom:8px;letter-spacing:1px;'
                            )}
                        >
                            {'▌ '}
                            {HemiGameUI.content(chamberLabel[ch])}
                        </div>
                        {'\n                    '}
                        <div
                            className={'dyn-row'}
                            style={HemiGameUI.style(
                                'display:flex;gap:10px;align-items:stretch;margin-bottom:8px;'
                            )}
                        >
                            {'\n                        '}
                            <div
                                className={'leader-photo-box dyn-photo'}
                                data-ratio={'0.8'}
                                style={HemiGameUI.style('width:44px;height:55px;flex-shrink:0;')}
                                title={i18n('sim.contentPresident.1')}
                            >
                                {'\n                            '}
                                {simState.chamberLeaders[ch].speaker.photo ? (
                                    <img
                                        src={HemiGameUI.label(simState.chamberLeaders[ch].speaker.photo)}
                                        alt={''}
                                    />
                                ) : (
                                    <div className={'photo-ph'} style={HemiGameUI.style('font-size:1.3rem;')}>
                                        👤
                                    </div>
                                )}
                                {'\n                            '}
                                <input
                                    {...HemiGameUI.fields('input', {
                                        type: 'file',
                                        accept: 'image/*',
                                        ...HemiGameUI.props(
                                            HemiGameUI.bindControl('change', (field) =>
                                                uploadChamberLeaderPhoto(field, ch)
                                            )
                                        ),
                                    })}
                                />
                                {'\n                        '}
                            </div>
                            {'\n                        '}
                            <div
                                className={'dyn-ref'}
                                style={HemiGameUI.style(
                                    'flex:1;display:flex;flex-direction:column;gap:4px;min-width:0;'
                                )}
                            >
                                {'\n                            '}
                                <span style={HemiGameUI.style('color:#888;font-size:0.78rem;')}>
                                    {i18n('sim.contentSystem.13')}
                                </span>
                                {'\n                            '}
                                <input
                                    {...HemiGameUI.fields('input', {
                                        type: 'text',
                                        value: simState.chamberLeaders[ch].speaker.name || '',
                                        placeholder: escapeHtmlText(i18n('sim.contentCabinetmembers.1')),
                                        style: 'background:#000;border:1px solid #2a2a2a;color:#e0e0e0;font-family:inherit;font-size:0.9rem;padding:4px 8px;width:100%;box-sizing:border-box;',
                                        ...HemiGameUI.props(
                                            HemiGameUI.bindControl('change', (field) =>
                                                updateChamberLeader(ch, 'name', field.value)
                                            )
                                        ),
                                    })}
                                />
                                {'\n                        '}
                            </div>
                            {'\n                    '}
                        </div>
                        {'\n                    '}
                        {deputies.map((d, i) => (
                            <>
                                {'\n                        '}
                                <div
                                    className={'dyn-row'}
                                    style={HemiGameUI.style(
                                        'display:flex;gap:10px;align-items:stretch;margin-bottom:8px;'
                                    )}
                                >
                                    {'\n                            '}
                                    <div
                                        className={'leader-photo-box dyn-photo'}
                                        data-ratio={'0.8'}
                                        style={HemiGameUI.style('width:44px;height:55px;flex-shrink:0;')}
                                        title={i18n('sim.contentPresident.1')}
                                    >
                                        {'\n                                '}
                                        {d.photo ? (
                                            <img src={HemiGameUI.label(d.photo)} alt={''} />
                                        ) : (
                                            <div
                                                className={'photo-ph'}
                                                style={HemiGameUI.style('font-size:1.3rem;')}
                                            >
                                                👤
                                            </div>
                                        )}
                                        {'\n                                '}
                                        <input
                                            {...HemiGameUI.fields('input', {
                                                type: 'file',
                                                accept: 'image/*',
                                                ...HemiGameUI.props(
                                                    HemiGameUI.bindControl('change', (field) =>
                                                        uploadChamberDeputyPhoto(field, ch, d.id)
                                                    )
                                                ),
                                            })}
                                        />
                                        {'\n                            '}
                                    </div>
                                    {'\n                            '}
                                    <div
                                        className={'dyn-ref'}
                                        style={HemiGameUI.style(
                                            'flex:1;display:flex;flex-direction:column;gap:4px;min-width:0;'
                                        )}
                                    >
                                        {'\n                                '}
                                        <span style={HemiGameUI.style('color:#888;font-size:0.78rem;')}>
                                            {HemiGameUI.content(
                                                deputies.length > 1
                                                    ? escapeHtmlText(i18n('sim.center.1')) + (i + 1)
                                                    : escapeHtmlText(i18n('sim.center.1'))
                                            )}
                                        </span>
                                        {'\n                                '}
                                        <input
                                            {...HemiGameUI.fields('input', {
                                                type: 'text',
                                                value: d.name || '',
                                                placeholder: escapeHtmlText(i18n('sim.center.2')),
                                                style: 'background:#000;border:1px solid #2a2a2a;color:#e0e0e0;font-family:inherit;font-size:0.9rem;padding:4px 8px;width:100%;box-sizing:border-box;',
                                                ...HemiGameUI.props(
                                                    HemiGameUI.bindControl('change', (field) =>
                                                        updateChamberDeputy(ch, d.id, 'name', field.value)
                                                    )
                                                ),
                                            })}
                                        />
                                        {'\n                            '}
                                    </div>
                                    {'\n                            '}
                                    <button
                                        {...HemiGameUI.fields('button', {
                                            ...HemiGameUI.props(
                                                HemiGameUI.bindControl('click', () =>
                                                    removeChamberDeputy(ch, d.id)
                                                )
                                            ),
                                            style: 'align-self:center;background:transparent;border:1px solid #333;color:#a55;font-family:inherit;font-size:0.75rem;padding:4px 8px;cursor:pointer;flex-shrink:0;',
                                        })}
                                    >
                                        {i18n('common.delete')}
                                    </button>
                                    {'\n                        '}
                                </div>
                                {'\n                    '}
                            </>
                        ))}
                        {'\n                    '}
                        <button
                            {...HemiGameUI.fields('button', {
                                class: 'add-btn',
                                style: 'margin-top:0;',
                                ...HemiGameUI.props(HemiGameUI.bindControl('click', () => addChamberDeputy(ch))),
                            })}
                        >
                            {i18n('sim.center.3')}
                        </button>
                        {'\n                '}
                    </div>
                    {'\n            '}
                </>
            );
        })
    );
    fitDynPhotos(container);
    renderAllChamberLeaderDisplays();
}

// 하원/상원/삼원 표시 패널(제목바 아래, 반원 캔버스 위)에 의장/부의장을 사진+이름으로 표시
// — 의장·부의장 둘 다 비어 있으면(아직 지정 안 함) 자리 자체를 만들지 않고 숨김
function renderChamberLeaderDisplay(ch) {
    const container = document.getElementById(ch + 'LeadersDisplay');
    if (!container) return;
    const speaker = simState.chamberLeaders[ch]?.speaker || { name: '', photo: '' };
    const deputies = simState.chamberLeaders[ch]?.deputies || [];
    if (!speaker.name && !speaker.photo && deputies.length === 0) {
        HemiGameUI.clearView(container);
        return;
    }
    const chip = (label, name, photo, small) => (
        <>
            {'\n                '}
            <div style={HemiGameUI.style('display:flex;align-items:center;gap:6px;')}>
                {'\n                    '}
                <div
                    className={'leader-photo-box'}
                    style={HemiGameUI.style(
                        'width:' +
                            (small ? 26 : 32) +
                            'px;height:' +
                            (small ? 33 : 40) +
                            'px;flex-shrink:0;pointer-events:none;'
                    )}
                >
                    {'\n                        '}
                    {photo ? (
                        <img src={HemiGameUI.label(photo)} alt={''} />
                    ) : (
                        <div
                            className={'photo-ph'}
                            style={HemiGameUI.style('font-size:' + (small ? 0.7 : 0.8) + 'rem;')}
                        >
                            👤
                        </div>
                    )}
                    {'\n                    '}
                </div>
                {'\n                    '}
                <div style={HemiGameUI.style('display:flex;flex-direction:column;line-height:1.25;min-width:0;')}>
                    {'\n                        '}
                    <span style={HemiGameUI.style('color:#555;font-size:0.62rem;')}>
                        {HemiGameUI.content(label)}
                    </span>
                    {'\n                        '}
                    <span
                        style={HemiGameUI.style(
                            'color:#ccc;font-size:0.8rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:140px;'
                        )}
                    >
                        {HemiGameUI.content(name || i18n('sim.center.4'))}
                    </span>
                    {'\n                    '}
                </div>
                {'\n                '}
            </div>
        </>
    );
    HemiGameUI.surface(
        container,
        <div
            style={HemiGameUI.style('display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:8px;')}
        >
            {'\n                '}
            {chip(i18n('sim.contentSystem.13'), speaker.name, speaker.photo, false)}
            {'\n                '}
            {HemiGameUI.content(
                HemiGameUI.joinViews(
                    deputies.map((d, i) =>
                        chip(
                            deputies.length > 1 ? i18n('sim.center.5', { v: i + 1 }) : i18n('sim.center.1'),
                            d.name,
                            d.photo,
                            true
                        )
                    ),
                    ''
                )
            )}
            {'\n            '}
        </div>
    );
}

function renderAllChamberLeaderDisplays() {
    ['house', 'senate', 'third'].forEach(renderChamberLeaderDisplay);
}

function updateChamberLeader(ch, key, val) {
    if (!simState.chamberLeaders[ch]) return;
    simState.chamberLeaders[ch].speaker[key] = val;
    renderChamberLeaderDisplay(ch);
}

function uploadChamberLeaderPhoto(input, ch) {
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        simState.chamberLeaders[ch].speaker.photo = e.target.result;
        renderChamberLeaders();
    };
    reader.readAsDataURL(file);
}

function addChamberDeputy(ch) {
    if (!simState.chamberLeaders[ch]) return;
    simState.chamberLeaders[ch].deputies.push({
        id: 'cd_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        name: '',
        photo: '',
    });
    renderChamberLeaders();
}

function removeChamberDeputy(ch, id) {
    if (!simState.chamberLeaders[ch]) return;
    simState.chamberLeaders[ch].deputies = simState.chamberLeaders[ch].deputies.filter((d) => d.id !== id);
    renderChamberLeaders();
}

function updateChamberDeputy(ch, id, key, val) {
    const d = simState.chamberLeaders[ch]?.deputies.find((x) => x.id === id);
    if (d) d[key] = val;
    renderChamberLeaderDisplay(ch);
}

function uploadChamberDeputyPhoto(input, ch, id) {
    const file = input.files?.[0];
    if (!file) return;
    const d = simState.chamberLeaders[ch]?.deputies.find((x) => x.id === id);
    if (!d) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        d.photo = e.target.result;
        renderChamberLeaders();
    };
    reader.readAsDataURL(file);
}

// 이미지가 준비되어 있으면 반환, 아직 로딩 중이면 null (로딩 완료 시 onReady로 재요청)
function getChamberLogoImage(chamber, onReady) {
    const src = simState.chamberLogos[chamber];
    if (!src) return null;
    const cache = localState.chamberLogoImgCache[chamber];
    if (cache && cache.src === src) return cache.img.complete && cache.img.naturalWidth > 0 ? cache.img : null;
    const img = new Image();
    img.onload = () => {
        onReady && onReady();
    };
    img.src = src;
    localState.chamberLogoImgCache[chamber] = { src, img };
    return null;
}

// 국가>설정에서 고른 모드(의석 수/로고)에 따라 반원 중앙에 표시할 내용을 그림
// width: 반원 캔버스 전체 너비 — 중앙 빈 공간 크기에 비례해서 로고 크기를 정하기 위해 사용
function drawChamberCenter(ctx, CX, CY, total, chamber, cvsId, width) {
    const useLogo = simState.chamberCenterMode[chamber] === 'logo' && simState.chamberLogos[chamber];
    const img = useLogo ? getChamberLogoImage(chamber, () => redrawChamber(cvsId, chamber)) : null;
    if (img) {
        const boxSize = Math.max(34, Math.min((width || 0) * 0.132, 156));
        // 로고 하단이 기존 "SEATS" 글씨 하단부(CY+27 부근)를 넘지 않도록, 그 지점에 맞춰 위로 배치
        const centerY = CY + 27 - boxSize / 2;
        const ratio = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1;
        if (Math.abs(ratio - 1) < 0.05) {
            // 정사각형(=대개 원형 로고)에 가까우면 기존과 동일하게 원형 클립 + 꽉 채우기
            // (정사각형을 정사각형 박스에 그리는 것이므로 늘어남 없이 예전과 같은 결과)
            ctx.save();
            ctx.beginPath();
            ctx.arc(CX, centerY, boxSize / 2, 0, Math.PI * 2);
            ctx.clip();
            ctx.drawImage(img, CX - boxSize / 2, centerY - boxSize / 2, boxSize, boxSize);
            ctx.restore();
        } else {
            // 직사각형 로고: 원형으로 강제 크롭·왜곡하지 않고, 원본 비율 그대로 boxSize 안에 맞춰(contain) 그림
            const drawW = ratio >= 1 ? boxSize : boxSize * ratio;
            const drawH = ratio >= 1 ? boxSize / ratio : boxSize;
            ctx.drawImage(img, CX - drawW / 2, centerY - drawH / 2, drawW, drawH);
        }
        return;
    }
    const modernFont = isModernTheme() ? tc('', '--m-font') : null;
    ctx.fillStyle = tc('#fff', '--m-text');
    ctx.font = modernFont ? `700 30px ${modernFont}` : "30px 'NeoDunggeunmo'";
    ctx.textAlign = 'center';
    ctx.fillText(total, CX, CY);
    ctx.font = modernFont ? `500 13px ${modernFont}` : "16px 'NeoDunggeunmo'";
    ctx.fillStyle = tc('#fff', '--m-text-3');
    ctx.fillText('SEATS', CX, CY + 25);
}

function setChamberCenterMode(chamber, mode) {
    simState.chamberCenterMode[chamber] = mode;
    updateChamberCenterModeUI(chamber);
    simulate();
}
function updateChamberCenterModeUI(chamber) {
    const suf = chamber.charAt(0).toUpperCase() + chamber.slice(1);
    const mode = simState.chamberCenterMode[chamber] || 'seats';
    document.getElementById('chamberCenterModeSeatsBtn' + suf)?.classList.toggle('active', mode === 'seats');
    document.getElementById('chamberCenterModeLogoBtn' + suf)?.classList.toggle('active', mode === 'logo');
}

function uploadChamberLogo(input, chamber) {
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        simState.chamberLogos[chamber] = e.target.result;
        localState.chamberLogoImgCache[chamber] = null;
        updateChamberLogoUI(chamber);
        simulate();
    };
    reader.readAsDataURL(file);
}
function removeChamberLogo(chamber) {
    simState.chamberLogos[chamber] = '';
    localState.chamberLogoImgCache[chamber] = null;
    updateChamberLogoUI(chamber);
    simulate();
}
function updateChamberLogoUI(chamber) {
    const suf = chamber.charAt(0).toUpperCase() + chamber.slice(1);
    const box = document.getElementById('chamberLogoPreview' + suf);
    const removeBtn = document.getElementById('chamberLogoRemoveBtn' + suf);
    const src = simState.chamberLogos[chamber];
    // 파일 input을 함께 다시 그려야 함 — 이미지/플레이스홀더만 교체하면 업로드용 input이 사라져
    // 이후 클릭해도 파일 선택창이 뜨지 않게 되는 문제가 있었음
    if (box)
        HemiGameUI.surface(
            box,
            <>
                {HemiGameUI.content(
                    src ? <img src={HemiGameUI.label(src)} alt={''} /> : <div className={'photo-ph'}>⚑</div>
                )}
                {HemiGameUI.content(
                    <input
                        {...HemiGameUI.fields('input', {
                            type: 'file',
                            accept: 'image/*',
                            ...HemiGameUI.props(
                                HemiGameUI.bindControl('change', (field) => uploadChamberLogo(field, chamber))
                            ),
                        })}
                    />
                )}
            </>
        );
    if (removeBtn) removeBtn.style.display = src ? '' : 'none';
}

// ===== REDRAW (vote state aware) =====
function redrawAll() {
    const isBi = hasSenateChamber();
    const isTri = hasThirdChamber();
    if (isBi) redrawChamber('senateCanvas', 'senate');
    if (isTri) redrawChamber('thirdCanvas', 'third');
    redrawChamber('houseCanvas', 'house');
}

function redrawChamber(cvsId, chamber) {
    const dots = localState.dotCache[chamber];
    if (!dots || dots.length === 0) return;
    // 투표를 마친 결과 화면(찬성 · 반대 · 기권 순으로 모음)은 표결 탭에서만
    if (viewState.voteSortView[chamber] && (onVoteSubTab() || viewState.voteAnim[chamber])) {
        drawVoteSortView(cvsId, chamber);
        return;
    }
    const cvs = document.getElementById(cvsId);
    const dpr = renderDpr();
    const ctx = cvs.getContext('2d');
    const W = cvs.width / dpr;
    const H = cvs.height / dpr;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'transparent';

    const highlightGov = document.getElementById('chkGovHighlight').checked;

    dots.forEach((d, i) => {
        const look = seatVoteLook(chamber, i, d);
        const voteColor = look.fill;

        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r * 0.85, 0, Math.PI * 2);

        // Fill: vote color if voted, else party color
        if (voteColor) {
            ctx.fillStyle = voteColor;
        } else {
            ctx.fillStyle = d.color;
        }
        ctx.fill();

        // Stroke: always party/coalition/gov color (투표 중 미투표 좌석은 공석처럼)
        if (look.blank || look.ring) {
            // 투표 연출 중에는 정당 · 여당 테두리 없이
            ctx.strokeStyle = look.ring || VOTE_BLANK_STROKE;
            ctx.lineWidth = 1;
            ctx.stroke();
        } else if (d.partyStatus === 'banned') {
            ctx.shadowColor = 'rgba(255, 0, 85, 0.8)';
            ctx.shadowBlur = 10;
            ctx.strokeStyle = '#ff0055';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.shadowBlur = 0;
        } else if (d.isRuling && highlightGov) {
            ctx.shadowColor = govHlGlow('rgba(255, 215, 0, 0.8)');
            ctx.shadowBlur = 10;
            ctx.strokeStyle = govHl('#ffd700');
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.shadowBlur = 0;
        } else if (d.strokeColor) {
            ctx.strokeStyle = d.strokeColor;
            ctx.lineWidth = d.strokeDashed ? 1.5 : 1;
            if (d.strokeDashed) ctx.setLineDash([2, 2]);
            ctx.stroke();
            if (d.strokeDashed) ctx.setLineDash([]);
        }

        // If voted, draw inner border using party color so border stays visible (투표 연출 중에는 표결 색 계열)
        if (voteColor && !look.blank) {
            ctx.beginPath();
            ctx.arc(d.x, d.y, d.r * 0.85, 0, Math.PI * 2);
            ctx.strokeStyle = look.ring || d.color;
            ctx.lineWidth = 2.5;
            ctx.stroke();
        }

        // 마우스를 올린 좌석 · 정보 카드를 연 좌석: 살짝 커지며 떠오름 (예전의 떨어진 흰 고리 대신)
        if (viewState.hoveredSeat[chamber] === i || seatIsSelected(chamber, i))
            drawSeatFocus(ctx, d.x, d.y, d.r, voteColor || d.color, seatIsSelected(chamber, i));
    });

    // Center text
    const total = dots.length;
    const CX = dots[0]?.cx ?? W / 2;
    const CY = dots[0]?.cy ?? H - 40;
    drawChamberCenter(ctx, CX, CY, total, chamber, cvsId, W);
}

// ===== 캔버스 테마 색 =====
// 캔버스는 CSS 변수를 못 쓰므로, 모던(라이트/다크) 모드일 때만 디자인 토큰의 실제 값을 읽어 쓰고
// 네온 모드에서는 넘겨받은 기존 색을 그대로 돌려준다 (네온 모드 화면·내보내기는 픽셀 단위로 그대로)
localState.canvasTokenCache = null;
function isModernTheme() {
    return document.documentElement.getAttribute('data-theme-family') === 'modern';
}
function tc(tnoColor, token) {
    if (!isModernTheme()) return tnoColor;
    const mode = document.documentElement.getAttribute('data-theme-mode');
    if (!localState.canvasTokenCache || localState.canvasTokenCache.mode !== mode)
        localState.canvasTokenCache = { mode, vals: {} };
    const vals = localState.canvasTokenCache.vals;
    if (!(token in vals)) vals[token] = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
    return vals[token] || tnoColor;
}
// 내보내기(PNG/JPG/SVG) 색·폰트 — 화면과 같은 테마로 내보낸다
function exportPalette() {
    return {
        bg: tc('#0a0c10', '--m-surface'),
        card: tc('#000', '--m-surface'),
        cardBorder: isModernTheme() ? tc('', '--m-border') : null,
        photoBg: tc('#0a0c10', '--m-surface-2'),
        photoStroke: tc('#222', '--m-border'),
        rule: tc('#333', '--m-border'),
        text: tc('#eee', '--m-text'),
        text2: tc('#ccc', '--m-text-2'),
        text3: tc('#888', '--m-text-3'),
        pill: tc('#aaa', '--m-text-2'),
        tag: tc('#fff', '--m-text'),
        font: isModernTheme() ? tc('', '--m-font') : "'NeoDunggeunmo','VT323',monospace",
        svgFont: isModernTheme() ? tc('', '--m-font').replace(/"/g, "'") : 'NeoDunggeunmo, VT323, monospace',
    };
}
