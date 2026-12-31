// ===== 떠 있는 창의 순서 — Esc · Tab · Enter가 맨 위 창에만 가게 =====
// 창마다 키 처리를 따로 두고 있어, 두 창이 겹치면 Esc 한 번에 둘 다 닫히거나 Tab이 뒤 화면으로 빠졌다. 순서는 여기 한 곳에서 정한다.
//  - HemiLayers.top(e)          키를 누른 순간 맨 위에 있던 창 (없으면 null). 처리 도중 창이 닫혀도 같은 키 입력에서는 답이 바뀌지 않는다
//  - HemiLayers.covered(el, e)  el이 아닌 다른 창이 맨 위면 true — 각 창의 onKey가 맨 앞에서 확인한다
//  - HemiLayers.enter(el)       창을 열었을 때 포커스를 안으로. 포커스가 있던 곳은 leave(el)이 되돌린다
//  - HemiLayers.keyboard        지금 포커스를 Tab으로 옮기는 중인지 (마우스로 누른 뒤의 Enter는 예전처럼 실행 단축키)
// 고르기 목록(js/pickers.js)은 이 파일보다 먼저 키를 받아 스스로 처리한다.
(function () {
    'use strict';
    if (window.HemiLayers) return;
    // 튜토리얼 층은 함께 돌 곳을 스스로 알려 준다
    type Layer = HTMLElement & { hemiTabRoots?: () => HTMLElement[] };
    const SELECTOR = '[aria-modal="true"], .save-panel-overlay, .save-select-overlay, .hemi-off-overlay, .tut-layer, #exportDialogOverlay, #partyMergeOverlay, dialog[open]';
    const FOCUSABLE = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, iframe, [tabindex], [contenteditable="true"]';
    const shown = (el: Element) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    // 창 상자에 표시가 있어도 순서(z-index)는 화면을 덮은 바깥 층에 있다
    function layerOf(el: HTMLElement): HTMLElement {
        for (let n: HTMLElement | null = el; n && n !== document.body; n = n.parentElement) if (getComputedStyle(n).position === 'fixed') return n;
        return el;
    }
    const inTopLayer = (el: Element) => { try { return el.matches(':modal'); } catch (e) { return false; } };
    const rank = (el: Element) => inTopLayer(el) ? Infinity : parseInt(getComputedStyle(el).zIndex, 10) || 0;
    function find(): Layer | null {
        const layers = [...new Set([...document.querySelectorAll<HTMLElement>(SELECTOR)].filter(shown).map(layerOf))];
        // 같은 높이면 나중에 붙은 것이 위
        return layers.reduce<Layer | null>((best, el) => !best || rank(el) >= rank(best) ? el : best, null);
    }
    let lastEvent: Event | null = null, lastTop: Layer | null = null, keyboard = false;
    function top(e?: Event) { return e && e === lastEvent ? lastTop : find(); }
    function covered(el: Element | null, e?: Event) { const t = top(e); return !!t && t !== el && !t.contains(el) && !el?.contains(t); }

    const stops = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement & { disabled?: boolean }>(FOCUSABLE)].filter(el => !el.disabled && el.tabIndex >= 0 && shown(el) && !el.closest('[inert]'));
    const back = new WeakMap<HTMLElement, HTMLElement | null>();
    function enter(el: HTMLElement, first?: HTMLElement | null) {
        if (!back.has(el)) back.set(el, document.activeElement as HTMLElement | null);
        const target = first || stops(el)[0];
        if (target) target.focus({ preventScroll: true });
        else { el.tabIndex = -1; el.focus({ preventScroll: true }); }
    }
    function leave(el: HTMLElement) {
        const from = back.get(el);
        back.delete(el);
        // 창에서 고른 일이 이미 다른 곳으로 포커스를 옮겼으면 그대로 둔다
        const now = document.activeElement;
        if (from && from !== document.body && from.isConnected && (!now || now === document.body || el.contains(now))) from.focus({ preventScroll: true });
    }

    function cycle(e: KeyboardEvent, layer: Layer) {
        if (inTopLayer(layer)) return; // <dialog>는 브라우저가 가둔다
        // 튜토리얼 실습 — 말풍선과, 지금 누를 수 있게 허용한 곳을 함께 돈다 (js/tutorial.js)
        const roots = layer.hemiTabRoots ? layer.hemiTabRoots() : [layer];
        const list = roots.flatMap(stops), at = list.indexOf(document.activeElement as HTMLElement);
        if (!list.length) { e.preventDefault(); return; }
        const edge = at < 0 || (e.shiftKey ? at === 0 : at === list.length - 1);
        if (!edge && roots.length === 1) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        list[at < 0 ? (e.shiftKey ? list.length - 1 : 0) : (at + (e.shiftKey ? -1 : 1) + list.length) % list.length].focus();
    }
    window.addEventListener('keydown', e => {
        // 한글 조합 중의 Enter · Esc는 글자를 확정하거나 취소하는 키다 — 항목 추가 · 창 닫기로 쓰지 않는다
        if (e.isComposing || e.keyCode === 229) { if (e.key === 'Enter' || e.key === 'Escape') e.stopImmediatePropagation(); return; }
        lastEvent = e;
        lastTop = e.key === 'Escape' || e.key === 'Tab' || e.key === 'Enter' ? find() : null;
        if (e.key === 'Escape' && e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); return; } // 누르고 있어도 한 번에 한 창만
        if (e.key === 'Tab') { keyboard = true; if (lastTop) cycle(e, lastTop); }
    }, true);
    window.addEventListener('pointerdown', () => { keyboard = false; }, true);
    // iframe(설정 · 로드맵 창) 안에서 Tab으로 빠져나오면 뒤 화면이 아니라 그 창으로 되돌린다 — 안쪽의 Tab은 이 화면에 오지 않는다
    document.addEventListener('focusin', e => {
        const frame = document.querySelector<HTMLElement>('.settings-frame-overlay[data-open="true"]');
        if (!frame || frame.contains(e.target as Node | null) || find() !== frame) return;
        stops(frame)[0]?.focus({ preventScroll: true });
    }, true);

    window.HemiLayers = { top, covered, enter, leave, get keyboard() { return keyboard; } };
})();
