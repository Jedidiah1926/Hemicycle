// 캔버스/SVG 우클릭 → 내보내기 메뉴 → 내보내기 옵션 창 (앱 전체 canvas·svg 요소 공용, 사이트 전역에서 한 번만 등록)
viewState.canvasExportTarget = null;
document.addEventListener('contextmenu', e => {
    // 계엄령으로 의회가 정지되면 .chamber-box 위에 클릭을 가로채는 shade가 덮이므로,
    // 우클릭 대상이 shade여도 그 안의 실제 캔버스/svg를 찾아 내보내기 대상으로 삼는다
    let el = e.target.closest?.('canvas, svg');
    if(!el) {
        const shade = e.target.closest?.('.martial-law-shade');
        el = shade?.closest('.chamber-box')?.querySelector('canvas, svg') || null;
    }
    if(!el) return;
    e.preventDefault();
    viewState.canvasExportTarget = el;
    const menu = document.getElementById('canvasExportMenu');
    if(!menu) return;
    menu.style.display = 'block';
    positionFloatingBox(menu, e.clientX, e.clientY);
});
document.addEventListener('click', () => {
    const menu = document.getElementById('canvasExportMenu');
    if(menu) menu.style.display = 'none';
});

viewState.exportDialogTarget = null;
viewState.exportFormat = 'png';

function setExportFormat(fmt) {
    viewState.exportFormat = fmt;
    document.querySelectorAll('#exportDialogOverlay .sub-tab-btn-3[data-format]').forEach(b => b.classList.toggle('active', b.dataset.format === fmt));
    const sec = document.getElementById('exportScaleSection');
    if(sec) sec.style.display = fmt === 'svg' ? 'none' : '';
}
// ===== 내보내기 해상도 (1× · 2× · 3×) =====
// 화면 배율과 상관없이 고른 배율로 다시 그려 내보낸다 (예: 배율 100% 모니터에서도 2×면 두 배 크기로 선명하게).
// 마지막으로 고른 값을 기억하고, 처음엔 2×
const EXPORT_SCALE_KEY = 'hemiExportScale';
viewState.exportScale = (() => { const v = parseInt(safeLsGet(EXPORT_SCALE_KEY), 10); return [1, 2, 3].includes(v) ? v : 2; })();
function setExportScale(v) {
    if(![1, 2, 3].includes(v)) return;
    viewState.exportScale = v;
    safeLsSet(EXPORT_SCALE_KEY, String(v));
    document.querySelectorAll('#exportDialogOverlay .sub-tab-btn-3[data-scale]').forEach(b => b.classList.toggle('active', +b.dataset.scale === v));
    const hint = document.getElementById('exportScaleHint');
    const t = viewState.exportDialogTarget;
    if(hint && t) {
        const r = t.getBoundingClientRect();
        const w = Math.round((t.clientWidth || r.width) * v), h = Math.round((t.clientHeight || r.height) * v);
        hint.textContent = w > 0 && h > 0 ? i18n('sim.export.1', { w, h }) : '';
    }
}
// 그림을 그릴 때 쓰는 픽셀 배율 — 평소엔 화면 배율, 내보내는 동안만 고른 해상도
viewState.exportDprOverride = null;
function renderDpr() { return viewState.exportDprOverride || window.devicePixelRatio || 1; }

function onExportIncludeStatsChange() {
    const show = document.getElementById('exportIncludeStats').checked;
    document.getElementById('exportStatsSubOptions').style.display = show ? 'block' : 'none';
}

function openExportDialog() {
    document.getElementById('canvasExportMenu').style.display = 'none';
    if(!viewState.canvasExportTarget) return;
    viewState.exportDialogTarget = viewState.canvasExportTarget;
    document.getElementById('exportIncludeFlag').checked = false;
    document.getElementById('exportIncludeName').checked = false;
    document.getElementById('exportIncludeDate').checked = false;
    document.getElementById('exportIncludeSession').checked = false;
    document.getElementById('exportIncludeStats').checked = false;
    document.getElementById('exportIncludePhotos').checked = true;
    document.getElementById('exportExpandIndependents').checked = false;
    document.getElementById('exportIncludeExtraParties').checked = false;
    onExportIncludeStatsChange();
    setExportFormat('png');
    setExportScale(viewState.exportScale);
    // 내각 카드 그리드는 통계/헤더 옵션이 적용되지 않으므로 해당 섹션을 숨긴다
    const headerStatsSection = document.getElementById('exportHeaderStatsSection');
    if(headerStatsSection) headerStatsSection.style.display = viewState.canvasExportTarget.dataset?.exportKind === 'cabinet' ? 'none' : '';
    const ov = document.getElementById('exportDialogOverlay');
    ov.style.display = 'flex';
    HemiLayers.enter(ov);
}

function closeExportDialog() {
    const ov = document.getElementById('exportDialogOverlay');
    HemiLayers.leave(ov);
    ov.style.display = 'none';
}

// id 규칙이 두 가지라 정규식도 둘 다 잡아야 함: 반원(houseStats)은 Stats로 끝나지만,
// 선거 결과(elecResultStatsHouse)는 원 이름이 뒤에 더 붙어 Stats가 중간에 옴
function findStatsElementIn(box) {
    return Array.from(box.querySelectorAll('[id]')).find(n => /Stats(House|Senate|Third)?$/.test(n.id)) || null;
}

// 대상 요소(캔버스/svg)를 담고 있는 .chamber-box 안에서, 그 아래 표시되는 의석 통계 블록(있다면)을 찾음
function findExportStatsBlock(el) {
    const box = el.closest('.chamber-box');
    if(!box) return null;
    const stats = findStatsElementIn(box);
    return (stats && stats.children.length > 0) ? box : null;
}

// 계엄령으로 하원/상원/삼원 화면이 가려진 상태에서 우클릭 내보내기를 해도, 화면에 보이는
// "! 계엄령 선포 중 !" 경고 문구가 그대로 이미지에 담기도록 캔버스/SVG 양쪽에 오버레이를 합성한다.
// (통계 포함 SVG 내보내기는 .chamber-box 전체를 그대로 복제하므로 이미 자동으로 포함됨 — 그 외 경로에만 필요)
const MARTIAL_LAW_SHADE_TEXT = i18n('sim.core.61');
function isMartialLawShadedTarget(target) {
    const box = target.closest?.('.chamber-box');
    return !!box?.querySelector('.martial-law-shade');
}
function measureTextWidth(text, font) {
    const c = measureTextWidth._c || (measureTextWidth._c = document.createElement('canvas'));
    const ctx = c.getContext('2d');
    ctx.font = font;
    return ctx.measureText(text).width;
}
function drawMartialLawShadeOnCanvas(ctx, x, y, w, h, scale = 1) {
    const alertColor = getComputedStyle(document.documentElement).getPropertyValue('--tno-alert').trim() || '#ff0055';
    const fontSize = Math.round(18 * scale);
    const font = `${fontSize}px 'NeoDunggeunmo','VT323',monospace`;
    const textW = measureTextWidth(MARTIAL_LAW_SHADE_TEXT, font);
    const padX = 18 * scale, padY = 10 * scale;
    const boxW = textW + padX * 2, boxH = fontSize + padY * 2;
    const cx = x + w / 2, cy = y + h / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(20,0,0,0.72)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(cx - boxW / 2, cy - boxH / 2, boxW, boxH);
    ctx.strokeStyle = alertColor;
    ctx.lineWidth = Math.max(1, scale);
    ctx.strokeRect(cx - boxW / 2 + 0.5, cy - boxH / 2 + 0.5, boxW - 1, boxH - 1);
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = alertColor;
    ctx.shadowBlur = 8 * scale;
    ctx.fillStyle = alertColor;
    ctx.fillText(MARTIAL_LAW_SHADE_TEXT, cx, cy + 1);
    ctx.restore();
}
function martialLawShadeSvgMarkup(w, h) {
    const alertColor = getComputedStyle(document.documentElement).getPropertyValue('--tno-alert').trim() || '#ff0055';
    const font = `18px 'NeoDunggeunmo','VT323',monospace`;
    const textW = measureTextWidth(MARTIAL_LAW_SHADE_TEXT, font);
    const boxW = textW + 36, boxH = 38;
    const cx = w / 2, cy = h / 2;
    return `<g>`
        + `<rect x="0" y="0" width="${w}" height="${h}" fill="rgba(20,0,0,0.72)"/>`
        + `<rect x="${cx - boxW / 2}" y="${cy - boxH / 2}" width="${boxW}" height="${boxH}" fill="rgba(0,0,0,0.6)" stroke="${alertColor}"/>`
        + `<text x="${cx}" y="${cy}" fill="${alertColor}" font-family="'NeoDunggeunmo','VT323',monospace" font-size="18" text-anchor="middle" dominant-baseline="middle">${escapeXml(MARTIAL_LAW_SHADE_TEXT)}</text>`
        + `</g>`;
}

// 최상단 정보(국기/국가 이름/날짜/회기) 체크박스 상태 + 실제 국가 데이터를 조합해,
// 그릴 내용이 실제로 하나라도 있을 때만 헤더 정보 객체를 반환(전부 비어있으면 null → 헤더 자체를 생략)
function buildExportHeaderInfo(headerOptions = {}) {
    const flag = headerOptions.includeFlag && simState.nationFlag ? simState.nationFlag : null;
    const name = headerOptions.includeName ? (document.getElementById('nationNameInput')?.value?.trim() || '') : '';
    const date = headerOptions.includeDate ? formatNationDate() : '';
    const session = headerOptions.includeSession ? formatNationSession() : '';
    if(!flag && !name && !date && !session) return null;
    return { flag, name, date, session };
}

const EXPORT_HEADER_H = 60; // 헤더 높이(css px 기준, 캔버스에서는 배율(scale)을 곱해 사용)

function escapeXml(str) {
    return String(str).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;' }[c]));
}

function loadImageAsync(src) {
    return new Promise(resolve => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null); // 실패해도 헤더 자체는 계속 그림(국기만 생략)
        img.src = src;
    });
}

// 실제 화면의 object-fit:cover와 동일하게, 원본 비율을 유지한 채 대상 박스를 꽉 채우도록(넘치는 부분은 크롭) 그림
// 로고 그림: 잘리지 않게(contain) 로고 바탕(당색 · 흰 바탕) 위에 — #fefefe는 테마가 인라인 #fff를 바꾸지 않게
function logoBgColor(p) { return p && p.logoBg === 'white' ? '#fefefe' : p && p.logoBg === 'none' ? 'transparent' : ((p && p.color) || '#888888'); }
function logoImgStyle(p) { return { width: '100%', height: '100%', objectFit: 'contain', display: 'block', background: logoBgColor(p), padding: '3px', boxSizing: 'border-box' }; }
function drawImageContain(ctx, img, x, y, w, h, pad = 0) {
    const iw = w - pad * 2, ih = h - pad * 2;
    const k = Math.min(iw / img.width, ih / img.height);
    const dw = img.width * k, dh = img.height * k;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}
function drawImageCover(ctx, img, x, y, w, h) {
    const srcRatio = img.width / img.height, dstRatio = w / h;
    let sx = 0, sy = 0, sw = img.width, sh = img.height;
    if(srcRatio > dstRatio) { sw = img.height * dstRatio; sx = (img.width - sw) / 2; }
    else { sh = img.width / dstRatio; sy = (img.height - sh) / 2; }
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

// 캔버스에 헤더 행(국기+국가 이름 좌측, 날짜/회기 우측)을 직접 그림
async function drawExportHeader(ctx, info, width, headerH, scale, font) {
    const pal = exportPalette();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, width, headerH);
    ctx.strokeStyle = pal.rule;
    ctx.lineWidth = Math.max(1, Math.round(scale));
    ctx.beginPath();
    ctx.moveTo(0, headerH - 0.5);
    ctx.lineTo(width, headerH - 0.5);
    ctx.stroke();

    const pad = Math.round(14 * scale);
    const midY = headerH / 2;
    let x = pad;

    if(info.flag) {
        const img = await loadImageAsync(info.flag);
        if(img && img.width && img.height) {
            const fh = Math.round(36 * scale);
            const fw = Math.round(fh * (img.width / img.height));
            ctx.drawImage(img, x, midY - fh / 2, fw, fh);
            x += fw + Math.round(10 * scale);
        }
    }
    if(info.name) {
        ctx.font = `${Math.round(22 * scale)}px ${font}`;
        ctx.fillStyle = pal.text;
        ctx.fillText(info.name, x, midY);
    }

    if(info.date || info.session) {
        ctx.textAlign = 'right';
        const rightX = width - pad;
        if(info.date && info.session) {
            ctx.font = `${Math.round(16 * scale)}px ${font}`;
            ctx.fillStyle = pal.text2;
            ctx.fillText(info.date, rightX, midY - Math.round(9 * scale));
            ctx.font = `${Math.round(14 * scale)}px ${font}`;
            ctx.fillStyle = pal.text3;
            ctx.fillText(info.session, rightX, midY + Math.round(9 * scale));
        } else {
            ctx.font = `${Math.round(16 * scale)}px ${font}`;
            ctx.fillStyle = pal.text2;
            ctx.fillText(info.date || info.session, rightX, midY);
        }
        ctx.textAlign = 'left';
    }
}

// SVG 헤더는 <foreignObject> 없는 순수 SVG 도형(<image>/<text>)으로 직접 그림 —
// 통계 영역의 <style> 배치 문제와 무관하게 항상 안전하게 렌더링됨
function buildExportHeaderSvgMarkup(info, width, headerH) {
    if(!info) return '';
    const pal = exportPalette();
    const font = pal.svgFont;
    const pad = 14, midY = headerH / 2;
    let x = pad;
    let markup = `<rect x="0" y="0" width="${width}" height="${headerH}" fill="${pal.bg}"/>`
               + `<line x1="0" y1="${headerH}" x2="${width}" y2="${headerH}" stroke="${pal.rule}" stroke-width="1"/>`;
    if(info.flag) {
        const fh = 36, fw = 54;
        markup += `<image href="${info.flag}" x="${x}" y="${midY - fh / 2}" width="${fw}" height="${fh}" preserveAspectRatio="xMidYMid slice"/>`;
        x += fw + 10;
    }
    if(info.name) {
        markup += `<text x="${x}" y="${midY}" fill="${pal.text}" font-family="${font}" font-size="22" dominant-baseline="middle">${escapeXml(info.name)}</text>`;
    }
    if(info.date || info.session) {
        const rightX = width - pad;
        if(info.date && info.session) {
            markup += `<text x="${rightX}" y="${midY - 9}" fill="${pal.text2}" font-family="${font}" font-size="16" text-anchor="end" dominant-baseline="middle">${escapeXml(info.date)}</text>`;
            markup += `<text x="${rightX}" y="${midY + 9}" fill="${pal.text3}" font-family="${font}" font-size="14" text-anchor="end" dominant-baseline="middle">${escapeXml(info.session)}</text>`;
        } else {
            markup += `<text x="${rightX}" y="${midY}" fill="${pal.text2}" font-family="${font}" font-size="16" text-anchor="end" dominant-baseline="middle">${escapeXml(info.date || info.session)}</text>`;
        }
    }
    return markup;
}

function downloadDataUrl(dataUrl, filename) {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
}

// 이름을 downloadBlob으로 두면 뒤에 읽는 save-state.js의 같은 이름 함수(인자 순서가 반대)에 가려진다
function downloadExportBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    downloadDataUrl(url, filename);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// svg 요소를 그 자체(비트맵 아님, <foreignObject> 없는 순수 벡터 마크업)만으로 캔버스에 래스터화
// — foreignObject로 임의 HTML을 담으면 Chromium이 교차출처 리소스 여부와 무관하게 캔버스를
// "오염(tainted)"시켜 toDataURL을 막아버리므로, 통계 영역은 별도로 캔버스/SVG 기본 도형으로 직접 그린다
function rasterizeSvgElement(svgEl, mime) {
    return new Promise((resolve, reject) => {
        const rect = svgEl.getBoundingClientRect();
        const clone = svgEl.cloneNode(true);
        clone.setAttribute('width', rect.width);
        clone.setAttribute('height', rect.height);
        const blob = new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
            const scale = renderDpr();
            const cvs = document.createElement('canvas');
            cvs.width = Math.max(1, Math.round(rect.width * scale));
            cvs.height = Math.max(1, Math.round(rect.height * scale));
            const ctx = cvs.getContext('2d');
            ctx.fillStyle = exportPalette().bg;
            ctx.fillRect(0, 0, cvs.width, cvs.height);
            ctx.drawImage(img, 0, 0, cvs.width, cvs.height);
            URL.revokeObjectURL(url);
            try { resolve(cvs); } catch(e) { reject(e); }
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(i18n('sim.export.2'))); };
        img.src = url;
    });
}

// 통계 블록(.stat-block들) 각각에서 좌측 띠 색·이름줄(이름:의석수(%))·상태 태그(색 포함)·
// 정당별 legend-pill(점 색+텍스트)을 구조째로 뽑아냄 — 실제 카드 디자인에 최대한 가깝게
// 캔버스/SVG 기본 도형으로 다시 그리기 위함(사진 박스·복잡한 파벌 서식 등은 생략).
// expandIndependents: 무소속 카드의 숨겨진 개별 의원 패널(indPanel_*)도 함께 뽑아 sub-line으로 붙임.
// includeExtraParties: 화면에서 접혀 있어(원외정당 접기) DOM에 아예 없는 원외정당도 데이터에서 직접 행을 만들어 덧붙임.
function extractStatsRows(statsEl, chamber, statsOptions = {}) {
    const rows = Array.from(statsEl.querySelectorAll('.stat-block')).map(block => {
        const barColor = getComputedStyle(block).borderLeftColor || '#888';
        const ref = block.querySelector('.dyn-ref');
        const headerRow = ref?.children?.[0];
        const nameSpan = headerRow?.children?.[0];
        const statusSpan = headerRow?.children?.[1];
        const nameText = (nameSpan ? nameSpan.textContent : block.textContent).replace(/\s+/g, ' ').trim();
        const nameSegments = nameSpan ? extractColoredTextSegments(nameSpan) : null;
        const statusTags = statusSpan
            ? Array.from(statusSpan.children).map(s => ({ text: s.textContent.trim(), color: getComputedStyle(s).color })).filter(t => t.text)
            : [];
        const pills = Array.from(block.querySelectorAll('.legend-pill')).map(p => ({
            dotColor: getComputedStyle(p.querySelector('span')).backgroundColor || '#888',
            text: p.textContent.trim(),
        }));
        let independentMembers = [];
        if(statsOptions.expandIndependents) {
            const panel = block.querySelector('[id^="indPanel_"]:not([id$="_arrow"])');
            if(panel) {
                independentMembers = Array.from(panel.children).map(row => {
                    const kids = Array.from(row.children);
                    if(kids.length >= 4) {
                        return `${kids[1].textContent.trim()} ${kids[2].textContent.trim()} (${kids[3].textContent.trim()})`;
                    }
                    return row.textContent.replace(/\s+/g, ' ').trim();
                }).filter(Boolean);
            }
        }
        const photoEl = block.querySelector('.leader-photo-box img');
        const photoSrc = statsOptions.includePhotos ? (photoEl?.src || null) : null;
        const photoLogo = !!photoEl && photoEl.dataset.logo === '1';
        const photoBg = photoLogo ? (photoEl.style.backgroundColor || null) : null;
        return { barColor, nameText, nameSegments, statusTags, pills, independentMembers, photoSrc, photoLogo, photoBg };
    }).filter(r => r.nameText);

    if(statsOptions.includeExtraParties && chamber) rows.push(...extractExtraPartyRows(chamber, statsOptions));
    return rows;
}

// 이름 줄을 색상별 조각으로 나눔 — 인라인 색이 지정된 span(비율 회색, 의석 변동 ▲초록/▼빨강 등)은
// 화면과 같은 색·굵기를 유지하고, 나머지 일반 텍스트는 color:null(기본색)로 둔다
function extractColoredTextSegments(el) {
    const segs = [];
    el.childNodes.forEach(node => {
        const text = node.textContent.replace(/\s+/g, ' ');
        if(!text.trim()) return;
        const isStyledEl = node.nodeType === Node.ELEMENT_NODE && node.style?.color;
        const cs = isStyledEl ? getComputedStyle(node) : null;
        segs.push({ text, color: cs ? cs.color : null, bold: cs ? parseInt(cs.fontWeight, 10) >= 600 : false });
    });
    if(!segs.length) return null;
    segs[0].text = segs[0].text.trimStart();
    segs[segs.length - 1].text = segs[segs.length - 1].text.trimEnd();
    // 화면에선 flex gap이 조각 사이를 띄워주므로, 공백 없이 맞붙는 조각 사이엔 한 칸을 넣어준다
    for(let i = 1; i < segs.length; i++) {
        if(!/\s$/.test(segs[i - 1].text) && !/^\s/.test(segs[i].text)) segs[i].text = ' ' + segs[i].text;
    }
    return segs;
}

// 원외정당(의석 0)은 화면에서 접혀 있으면 DOM에 카드 자체가 없으므로, 데이터에서 직접
// 같은 모양의 행을 만들어 통계 내보내기에 추가한다 (실제 화면 접기 상태는 건드리지 않음)
function extractExtraPartyRows(chamber, statsOptions = {}) {
    return extraParliamentaryPartyList(chamber).map(p => {
        const ideoName = ideologyName(p.ideologyId) || '';
        const statusTags = p.status === 'dissolved' ? [{ text: i18n('sim.export.3'), color: '#999' }]
                          : p.status === 'banned' ? [{ text: i18n('sim.vote.32'), color: '#ff0055' }] : [];
        const isLogo = p.showLogoInStats ?? false;
        const photoSrc = (statsOptions.includePhotos && !p.hideStatsPhoto) ? ((isLogo ? (p.logoPhoto||p.leaderPhoto) : (p.leaderPhoto||p.logoPhoto)) || null) : null;
        const photoLogo = !!photoSrc && photoSrc === p.logoPhoto;
        return {
            photoLogo, photoBg: photoLogo ? logoBgColor(p) : null,
            barColor: p.color,
            nameText: `${p.name}${p.abbr ? ` (${p.abbr})` : ''}`,
            statusTags,
            pills: ideoName ? [{ dotColor: p.color, text: ideoName }] : [],
            independentMembers: [],
            photoSrc,
        };
    });
}

// 캔버스에 텍스트를 그리기 전, 사이트 웹폰트(NeoDunggeunmo)가 실제로 로드되길 기다림 —
// 링크된 폰트라도 canvas 2D는 자동으로 기다려주지 않아 그냥 그리면 기본 폰트로 그려짐.
// 네트워크 문제 등으로 로드가 안 되는 경우를 대비해 시간 제한을 둠(넘으면 기본 폰트로 진행)
async function ensureExportFontsLoaded() {
    try {
        await Promise.race([
            Promise.all([
                document.fonts.load("15px 'NeoDunggeunmo'"),
                document.fonts.load("bold 11px 'NeoDunggeunmo'"),
            ]),
            new Promise((_, reject) => setTimeout(() => reject(new Error('font-timeout')), 3000)),
        ]);
    } catch(e) { /* 실패해도 기본 폰트로 계속 진행 */ }
}

// 시각화(canvas 또는 svg)를 캔버스에 그린 뒤, includeStats면 그 아래에 통계 행을 이어서 그려
// 최종 캔버스를 반환. 통계는 <foreignObject> 없이 canvas 2D 도형(rect+text)으로 직접 그림
// (foreignObject로 그리면 Chromium이 래스터화 시 캔버스를 오염시켜 toDataURL이 막힘)
async function renderExportCanvas(target, box, statsOptions = {}, headerOptions = {}, baseOverride = null) {
    const baseCanvas = baseOverride || (target.tagName === 'CANVAS' ? target : await rasterizeSvgElement(target, 'image/png'));
    const statsEl = box ? findStatsElementIn(box) : null;
    const chamber = statsEl ? inferChamberFromStatsId(statsEl.id) : null;
    const rows = statsEl ? extractStatsRows(statsEl, chamber, statsOptions) : [];
    const headerInfo = buildExportHeaderInfo(headerOptions);
    if(rows.length === 0 && !headerInfo) return baseCanvas;

    await ensureExportFontsLoaded();
    await Promise.all(rows.map(async row => { if(row.photoSrc) row.photoImg = await loadImageAsync(row.photoSrc); }));
    const pal = exportPalette();
    const font = pal.font;

    const scale = (baseCanvas.width / (target.clientWidth || target.getBoundingClientRect().width || baseCanvas.width)) || 1;
    const pad = Math.round(10 * scale), barW = Math.round(4 * scale);
    const nameSize = Math.round(15 * scale), tagSize = Math.round(11 * scale), pillSize = Math.round(11 * scale);
    const indLineSize = Math.round(11 * scale), indLineH = Math.round(15 * scale);
    const photoW = Math.round(40 * scale), photoH = Math.round(44 * scale), photoGap = Math.round(8 * scale);
    const baseRowH = Math.round(56 * scale);
    const rowHeights = rows.map(row => baseRowH + row.independentMembers.length * indLineH);
    const statsH = rows.length ? pad + rowHeights.reduce((a, b) => a + b, 0) + pad : 0;
    const headerH = headerInfo ? Math.round(EXPORT_HEADER_H * scale) : 0;

    const out = document.createElement('canvas');
    out.width = baseCanvas.width;
    out.height = headerH + baseCanvas.height + statsH;
    const ctx = out.getContext('2d');
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, out.width, out.height);
    if(headerInfo) await drawExportHeader(ctx, headerInfo, out.width, headerH, scale, font);
    ctx.drawImage(baseCanvas, 0, headerH);
    if(isMartialLawShadedTarget(target)) drawMartialLawShadeOnCanvas(ctx, 0, headerH, baseCanvas.width, baseCanvas.height, scale);
    ctx.textBaseline = 'middle';

    let cursorY = headerH + baseCanvas.height + pad;
    rows.forEach((row, i) => {
        const y = cursorY;
        const rowH = rowHeights[i];
        const innerH = rowH - Math.round(4 * scale);
        ctx.fillStyle = pal.card;
        ctx.fillRect(pad, y, out.width - pad * 2, innerH);
        if(pal.cardBorder) {
            ctx.strokeStyle = pal.cardBorder;
            ctx.lineWidth = Math.max(1, Math.round(scale));
            ctx.strokeRect(pad + 0.5, y + 0.5, out.width - pad * 2 - 1, innerH - 1);
        }
        ctx.fillStyle = row.barColor;
        ctx.fillRect(pad, y, barW, innerH);

        const photoX = pad + barW + Math.round(6 * scale);
        if(row.photoImg) {
            const photoY = y + Math.round(4 * scale);
            ctx.fillStyle = row.photoLogo && row.photoBg ? row.photoBg : pal.photoBg;
            ctx.fillRect(photoX, photoY, photoW, photoH);
            if(row.photoLogo) drawImageContain(ctx, row.photoImg, photoX, photoY, photoW, photoH, Math.round(3 * scale));
            else drawImageCover(ctx, row.photoImg, photoX, photoY, photoW, photoH);
            ctx.strokeStyle = pal.photoStroke;
            ctx.lineWidth = Math.max(1, Math.round(scale));
            ctx.strokeRect(photoX + 0.5, photoY + 0.5, photoW - 1, photoH - 1);
        }
        const textX = photoX + (row.photoImg ? photoW + photoGap : Math.round(4 * scale));
        const nameY = y + Math.round(18 * scale);

        // 우측 정렬 상태 태그 먼저 배치(자리를 먼저 차지해야 이름 줄 최대폭을 계산할 수 있음)
        ctx.font = `bold ${tagSize}px ${font}`;
        let tagX = out.width - pad - Math.round(8 * scale);
        for(let t = row.statusTags.length - 1; t >= 0; t--) {
            const tag = row.statusTags[t];
            const w = ctx.measureText(tag.text).width;
            tagX -= w;
            ctx.fillStyle = tag.color || pal.tag;
            ctx.fillText(tag.text, tagX, nameY);
            tagX -= Math.round(8 * scale);
        }

        // 이름 줄은 조각별로 화면과 같은 색으로 그림(의석 변동 ▲초록/▼빨강 등) — 전체 폭이 넘치면 같은 비율로 압축
        const nameMaxW = Math.max(10, tagX - textX - Math.round(6 * scale));
        const segs = row.nameSegments || [{ text: row.nameText, color: null, bold: false }];
        const segFont = s => `${s.bold ? 'bold ' : ''}${nameSize}px ${font}`;
        const segWidths = segs.map(s => { ctx.font = segFont(s); return ctx.measureText(s.text).width; });
        const fit = Math.min(1, nameMaxW / (segWidths.reduce((a, b) => a + b, 0) || 1));
        let segX = textX;
        segs.forEach((s, si) => {
            const w = segWidths[si] * fit;
            ctx.font = segFont(s);
            ctx.fillStyle = s.color || pal.text;
            ctx.fillText(s.text, segX, nameY, Math.max(1, w));
            segX += w;
        });

        if(row.pills.length) {
            let px = textX;
            const py = y + Math.round(40 * scale);
            const dotR = Math.round(3 * scale);
            ctx.font = `${pillSize}px ${font}`;
            for(const pill of row.pills) {
                if(px > out.width - pad * 2) break;
                ctx.fillStyle = pill.dotColor;
                ctx.beginPath();
                ctx.arc(px + dotR, py, dotR, 0, Math.PI * 2);
                ctx.fill();
                px += dotR * 2 + Math.round(4 * scale);
                ctx.fillStyle = pal.pill;
                ctx.fillText(pill.text, px, py);
                px += ctx.measureText(pill.text).width + Math.round(10 * scale);
            }
        }

        // 무소속 개별 의원 목록 (펼치기 체크 시) — 카드 하단에 작은 글씨로 한 줄씩 추가
        if(row.independentMembers.length) {
            ctx.font = `${indLineSize}px ${font}`;
            ctx.fillStyle = pal.text3;
            row.independentMembers.forEach((line, li) => {
                const ly = y + Math.round(52 * scale) + li * indLineH + indLineH / 2;
                ctx.fillText('· ' + line, textX, ly, out.width - pad * 2 - (textX - pad));
            });
        }

        cursorY += rowH;
    });
    return out;
}

// SVG 파일에 넣을 스타일 — 화면의 규칙 전부와 네온 글꼴. 글꼴은 파일 안에 담아 인터넷이 없는 곳에서도 그대로 보인다.
// (이 함수는 SVG 형식 내보내기에만 쓰여 래스터화하지 않으므로, 캔버스 오염 문제와 무관함)
viewState.cachedInlineCss = null;
function getExportInlineCss() {
    if(viewState.cachedInlineCss !== null) return viewState.cachedInlineCss;
    const src = "local('NeoDunggeunmo')" + (window.HemiExportFont ? `, url('${window.HemiExportFont}') format('woff2')` : '');
    let css = `@font-face { font-family: 'NeoDunggeunmo'; src: ${src}; }\n`;
    for(const sheet of document.styleSheets) {
        try {
            // 화면의 글꼴 규칙은 게임 폴더 안의 파일을 가리켜서 내보낸 파일에서는 쓸 수 없다
            for(const rule of sheet.cssRules) if(!(rule instanceof CSSFontFaceRule)) css += rule.cssText + '\n';
        } catch(e) { /* 읽을 수 없는 스타일시트 — 건너뜀 */ }
    }
    if(window.HemiExportFont) viewState.cachedInlineCss = css;
    return css;
}
// 글꼴 자료(js/export-font.js)는 SVG로 처음 내보낼 때만 읽는다. 못 읽어도 내보내기는 계속한다
function loadExportFont() {
    if(window.HemiExportFont) return Promise.resolve();
    return new Promise(resolve => {
        const el = document.createElement('script');
        el.src = 'js/export-font.js';
        el.onload = el.onerror = () => { el.remove(); resolve(); };
        document.head.appendChild(el);
    });
}

// 통계 포함 SVG 내보내기 — 실제 화면과 동일하게 보이도록 .chamber-box 전체를 <foreignObject>로
// 그대로 담는다. SVG 형식은 래스터화(canvas 변환)하지 않고 파일로만 저장하므로, PNG/JPG와 달리
// Chromium의 foreignObject 캔버스 오염 제약에 걸리지 않아 실제 카드 디자인·폰트를 온전히 담을 수 있다
function buildStatsForeignObjectSvg(box, statsOptions = {}, headerInfo = null) {
    const rect = box.getBoundingClientRect();
    const clone = box.cloneNode(true);
    const origCanvases = Array.from(box.querySelectorAll('canvas'));
    const cloneCanvases = Array.from(clone.querySelectorAll('canvas'));
    origCanvases.forEach((orig, i) => {
        const img = document.createElement('img');
        img.src = orig.toDataURL('image/png');
        const w = orig.clientWidth || orig.width, h = orig.clientHeight || orig.height;
        img.style.cssText = `display:block;width:${w}px;height:${h}px;`;
        cloneCanvases[i]?.replaceWith(img);
    });

    // 무소속 펼치기: 화면에는 이미 렌더링돼 있지만 display:none으로 숨겨진 개별 의원
    // 패널을 복제본에서만 강제로 펼침(실제 화면 상태는 건드리지 않음)
    if(statsOptions.expandIndependents) {
        clone.querySelectorAll('[id^="indPanel_"]:not([id$="_arrow"])').forEach(panel => {
            panel.style.display = '';
            const arrow = clone.querySelector(`#${CSS.escape(panel.id)}_arrow`);
            if(arrow) arrow.textContent = '▼';
        });
    }
    // 원외정당 포함하기: 접혀 있으면 카드 자체가 DOM에 없으므로, 전역 접기 상태를
    // 순간적으로(동기적으로) 펼침 상태로 바꿔 마크업만 새로 뽑아낸 뒤 즉시 원복한다
    // — 화면 리렌더링을 거치지 않으므로 실제 화면에는 아무 영향이 없다
    if(statsOptions.includeExtraParties) {
        const statsElOrig = findStatsElementIn(box);
        const chamber = statsElOrig ? inferChamberFromStatsId(statsElOrig.id) : 'house';
        const header = clone.querySelector('[data-extra-parties]');
        if(header) {
            const prevCollapsed = viewState.extraPartiesCollapsed;
            viewState.extraPartiesCollapsed = false;
            const expandedHtml = renderExtraPartiesSection(chamber);
            viewState.extraPartiesCollapsed = prevCollapsed;
            header.replaceWith(HemiGameUI.nativeNodes(expandedHtml));
        }
    }
    // 당수/로고 사진 포함 체크가 꺼져 있으면 사진만 비우고(박스 자체는 남겨 레이아웃 유지) 내보냄
    if(!statsOptions.includePhotos) {
        clone.querySelectorAll('.leader-photo-box img').forEach(img => img.remove());
    }

    // 모던(라이트/다크) 테마일 땐 html[data-theme-*] 선택자를 래퍼 div의 클래스로 바꿔,
    // SVG 안(html 요소 없음)에서도 화면과 같은 테마 규칙이 적용되게 한다
    const modern = isModernTheme();
    const themeMode = document.documentElement.getAttribute('data-theme-mode');
    let css = getExportInlineCss();
    if(modern) {
        css = css.replaceAll('html[data-theme-family="modern"]', '.export-theme-modern')
                 .replaceAll('html[data-theme-mode="light"]', '.export-theme-light')
                 .replaceAll('html[data-theme-mode="dark"]', '.export-theme-dark');
    }
    const pal = exportPalette();
    const wrapClass = modern ? ` class="export-theme-modern export-theme-${themeMode}"` : '';
    const html = new XMLSerializer().serializeToString(clone);
    const headerH = headerInfo ? EXPORT_HEADER_H : 0;
    const totalH = rect.height + headerH;
    // <style>은 foreignObject 안(xhtml 문서)이 아니라 <svg> 바로 아래(형제)에 둬야 한다.
    // xhtml div 안에 넣으면 file://로 직접 열었을 때 <style> 내용이 그대로 텍스트로 노출되는데,
    // SVG 루트 레벨에 두면 동일한 CDATA로도 foreignObject 내부 요소까지 스타일이 정상 적용된다
    // (직접 만든 격리 테스트로 확인됨). CSS 본문은 XML 특수문자(&) 문제를 피하려 CDATA로 감싼다.
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${rect.width}" height="${totalH}" viewBox="0 0 ${rect.width} ${totalH}">`
        + `<style><![CDATA[${css}]]></style>`
        + buildExportHeaderSvgMarkup(headerInfo, rect.width, headerH)
        + `<foreignObject y="${headerH}" width="100%" height="${rect.height}"><div xmlns="http://www.w3.org/1999/xhtml"${wrapClass} style="width:${rect.width}px;background:${pal.bg};font-family:${pal.font.replace(/"/g, "'")};">`
        + `${html}</div></foreignObject></svg>`;
}

// 시각화(svg 요소)만 담은 SVG 문자열을 만듦 — 통계 미포함 canvas→svg 변환용(간단히 이미지로 임베드)
function buildExportSvgMarkup(target, box, statsOptions = {}, headerOptions = {}) {
    const headerInfo = buildExportHeaderInfo(headerOptions);
    if(box) return buildStatsForeignObjectSvg(box, statsOptions, headerInfo);
    const rect = target.getBoundingClientRect();
    const vizMarkup = (target.tagName === 'CANVAS'
        ? `<image href="${target.toDataURL('image/png')}" width="${rect.width}" height="${rect.height}"/>`
        : (() => { const c = target.cloneNode(true); c.setAttribute('width', rect.width); c.setAttribute('height', rect.height); return c.outerHTML; })())
        + (isMartialLawShadedTarget(target) ? martialLawShadeSvgMarkup(rect.width, rect.height) : '');
    const headerH = headerInfo ? EXPORT_HEADER_H : 0;
    const totalH = rect.height + headerH;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${rect.width}" height="${totalH}" viewBox="0 0 ${rect.width} ${totalH}">`
        + `<rect x="0" y="0" width="${rect.width}" height="${totalH}" fill="${exportPalette().bg}"/>`
        + buildExportHeaderSvgMarkup(headerInfo, rect.width, headerH)
        + `<g transform="translate(0, ${headerH})">${vizMarkup}</g></svg>`;
}

async function performExport() {
    const target = viewState.exportDialogTarget;
    const includeStats = document.getElementById('exportIncludeStats').checked;
    const statsOptions = {
        includePhotos: document.getElementById('exportIncludePhotos').checked,
        expandIndependents: document.getElementById('exportExpandIndependents').checked,
        includeExtraParties: document.getElementById('exportIncludeExtraParties').checked,
    };
    const headerOptions = {
        includeFlag: document.getElementById('exportIncludeFlag').checked,
        includeName: document.getElementById('exportIncludeName').checked,
        includeDate: document.getElementById('exportIncludeDate').checked,
        includeSession: document.getElementById('exportIncludeSession').checked,
    };
    const format = viewState.exportFormat;
    closeExportDialog();
    if(!target) return;
    try {
        await exportVisualElement(target, includeStats, format, statsOptions, headerOptions);
    } catch(e) {
        showCustomAlert((i18n('sim.export.4') + " ") + e.message);
    }
}

// 고른 해상도로 다시 그린 뒤 내보내고, 끝나면 화면 배율로 되돌려 다시 그린다.
// 캔버스는 마지막으로 그린 데이터로 다시 그리고, 해상도를 따르지 않는 캔버스는 부드럽게 확대한 사본을 쓴다
async function exportVisualElement(target, includeStats, format, statsOptions = {}, headerOptions = {}) {
    if(format === 'svg') {
        await loadExportFont();
        return exportVisualElementAt(target, includeStats, format, statsOptions, headerOptions, null);
    }
    const isCanvas = target.tagName === 'CANVAS';
    viewState.exportDprOverride = viewState.exportScale;
    try {
        let base = null;
        if(isCanvas) {
            redrawCanvasForCurrentSize(target);
            const cssW = target.clientWidth || target.getBoundingClientRect().width;
            const wantW = Math.round(cssW * viewState.exportScale);
            if(cssW > 0 && target.width < wantW * 0.9) {
                // 이 캔버스는 해상도를 따르지 않음 — 원하는 크기로 확대한 사본
                base = document.createElement('canvas');
                base.width = wantW;
                base.height = Math.round(target.height * wantW / target.width);
                const bctx = base.getContext('2d');
                bctx.imageSmoothingEnabled = true;
                bctx.imageSmoothingQuality = 'high';
                bctx.drawImage(target, 0, 0, base.width, base.height);
            } else {
                // 되돌려 다시 그리기 전에 지금 픽셀을 복사해 둔다
                base = document.createElement('canvas');
                base.width = target.width; base.height = target.height;
                base.getContext('2d').drawImage(target, 0, 0);
            }
            base.__cssWidth = cssW;
        }
        return await exportVisualElementAt(target, includeStats, format, statsOptions, headerOptions, base);
    } finally {
        viewState.exportDprOverride = null;
        if(isCanvas) redrawCanvasForCurrentSize(target);
    }
}

async function exportVisualElementAt(target, includeStats, format, statsOptions = {}, headerOptions = {}, baseCanvas = null) {
    // 내각 카드 그리드는 반원/지역구와 구조가 전혀 달라(의석 통계 없음) 별도 경로로 처리
    if(target.dataset?.exportKind === 'cabinet') {
        const filenameBase = `cabinet_${formatKstTimestampCompact()}`;
        if(format === 'svg') {
            downloadExportBlob(new Blob([new XMLSerializer().serializeToString(target)], { type: 'image/svg+xml' }), `${filenameBase}.svg`);
            return;
        }
        const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
        const cvs = await renderCabinetExportCanvas();
        downloadDataUrl(cvs.toDataURL(mime, 0.95), `${filenameBase}.${format}`);
        return;
    }
    const box = includeStats ? findExportStatsBlock(target) : null;
    const headerInfo = buildExportHeaderInfo(headerOptions);
    // 지도용 <svg>는 자체 id가 없고 감싸는 div만 id를 가지므로(예: districtSvgWrap) 그쪽으로 대체
    const nameSource = target.id || target.closest('[id]')?.id || 'export';
    const filenameBase = `${nameSource}_${formatKstTimestampCompact()}`;

    // 통계·헤더 모두 미포함 + 캔버스 + png/jpg → 캔버스를 배경색 위에 합성해서 변환
    // (반원 등은 ctx.clearRect로 그려 실제 픽셀은 투명이라, 그대로 내보내면 PNG는 배경이
    // 비어 보이고 JPG는 알파를 지원하지 않아 검게 나옴 — 통계 포함 경로와 배경을 통일)
    if(!box && !headerInfo && target.tagName === 'CANVAS' && format !== 'svg') {
        const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
        const src = baseCanvas || target;
        const opaque = document.createElement('canvas');
        opaque.width = src.width;
        opaque.height = src.height;
        const octx = opaque.getContext('2d');
        octx.fillStyle = exportPalette().bg;
        octx.fillRect(0, 0, opaque.width, opaque.height);
        octx.drawImage(src, 0, 0);
        if(isMartialLawShadedTarget(target)) {
            const scale = opaque.width / (target.clientWidth || target.getBoundingClientRect().width || opaque.width) || 1;
            drawMartialLawShadeOnCanvas(octx, 0, 0, opaque.width, opaque.height, scale);
        }
        downloadDataUrl(opaque.toDataURL(mime, 0.95), `${filenameBase}.${format}`);
        return;
    }
    // 통계·헤더 모두 미포함 + svg + svg 형식 → 마크업 그대로 직렬화(가장 흔한 경우, 벡터 그대로 보존)
    if(!box && !headerInfo && target.tagName !== 'CANVAS' && format === 'svg') {
        downloadExportBlob(new Blob([new XMLSerializer().serializeToString(target)], { type: 'image/svg+xml' }), `${filenameBase}.svg`);
        return;
    }

    if(format === 'svg') {
        downloadExportBlob(new Blob([buildExportSvgMarkup(target, box, statsOptions, headerOptions)], { type: 'image/svg+xml' }), `${filenameBase}.svg`);
        return;
    }
    const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
    const cvs = await renderExportCanvas(target, box, statsOptions, headerOptions, baseCanvas);
    downloadDataUrl(cvs.toDataURL(mime, 0.95), `${filenameBase}.${format}`);
}
