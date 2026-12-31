// Campaign-only informational articles. No news effects, decisions or crisis state.
(function (root) {
    'use strict';
    const dateKey = s => { const m = /^(-?\d{1,5})-(\d{1,2})-(\d{1,2})$/.exec(String(s || '')); return m ? +m[1] * 10000 + +m[2] * 100 + +m[3] : null; };
    function due(data, state, evaluate, date) {
        return (data.articles || []).filter(a => {
            if (Object.hasOwn(state.articles.published, a.id)) return false;
            const eligible = a.when === 'start' || a.when === 'focus' && !!state.focus.done[a.focus]
                || a.when === 'date' && dateKey(a.date) != null && date != null && date >= dateKey(a.date)
                || a.when === 'condition' && a.trigger != null;
            return !!eligible && (a.trigger == null || evaluate(a.trigger));
        });
    }
    function publish(state, article, date) {
        if (!article || Object.hasOwn(state.articles.published, article.id)) return false;
        Object.defineProperty(state.articles.published, article.id, {value:{at:date,read:false},enumerable:true,writable:true,configurable:true});
        state.articles.queue.push(article.id);
        return true;
    }
    let current = null;
    function show(article, options = {}) {
        if (current) current.close(false);
        const fill = options.fill || (v => v || '');
        const overlay = document.createElement('div');
        overlay.className = 'ca-overlay';
        HemiGameUI.campaignPaper(overlay, i18n, article, options, fill);
        const before = document.activeElement;
        let closed = false;
        const close = (notify = true) => {
            if (closed) return; closed = true; overlay.remove(); document.removeEventListener('keydown', onKey, true);
            if (current?.element === overlay) current = null;
            if (before?.isConnected) before.focus();
            if (notify) options.onClose?.();
        };
        const onKey = e => {
            if (HemiLayers.covered(overlay, e)) return;
            if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); }
            e.stopPropagation();
            if (e.key === 'Tab') {
                const buttons = [...overlay.querySelectorAll('button')], i = buttons.indexOf(document.activeElement);
                e.preventDefault(); e.stopImmediatePropagation(); buttons[(i + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
            }
        };
        overlay.querySelector('.ca-close').onclick = () => close();
        overlay.querySelector('.ca-confirm').onclick = () => close();
        document.addEventListener('keydown', onKey, true); document.body.appendChild(overlay);
        overlay.querySelector('.ca-confirm').focus();
        current = { element: overlay, close }; return current;
    }
    const api = { due, publish, show, dismiss: () => current?.close(false) };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.HemiCampaignArticles = api;
})(typeof window === 'undefined' ? globalThis : window);
