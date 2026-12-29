// ===== TOOLTIP / 좌석 정보 카드 =====
// 화면 오른쪽/아래 끝에서도 잘리지 않도록 실제 렌더 크기를 측정해 위치를 보정
function positionFloatingBox(el, clientX, clientY) {
    const margin = 8;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    let left = clientX + 14;
    let top = clientY - 8;
    if(left + w > window.innerWidth - margin) left = clientX - w - 14;
    if(left < margin) left = margin;
    if(top + h > window.innerHeight - margin) top = window.innerHeight - h - margin;
    if(top < margin) top = margin;
    el.style.left = left + 'px';
    el.style.top = top + 'px';
}

function positionTooltip(tip, text, clientX, clientY) {
    tip.textContent = text;
    tip.style.display = 'block';
    positionFloatingBox(tip, clientX, clientY);
}

function escapeHtmlText(text) {
    // Escaped fragments are also used in quoted input attributes.
    return String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
