// Generated from frontend/screens/campaign-events.jsx by npm run build.
// Shared event reader for gameplay and maker previews. Choice effects stay in the caller.
(function () {
    'use strict';
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const paragraphs = (s) => String(s)
        .split(/\n{2,}/)
        .map((p) => HemiGameUI.jsx("p", null, HemiGameUI.content(HemiGameUI.joinViews(esc(p).split(/\n/), HemiGameUI.jsx("br", null)))));
    let current = null;
    function show(ev, options = {}) {
        current?.close();
        const fill = options.fill || String, sup = !!ev.super, narrative = !sup && ev.presentation === 'narrative';
        const opts = options.choices || (ev.options || []).map((o, i) => ({ o, i }));
        const choices = opts.length ? opts : [{ o: { text: i18n('common.ok') }, i: -1 }];
        const img = typeof ev.image === 'string' &&
            /^(data:image\/|https?:\/\/|[\w./-]+\.(png|jpe?g|webp|gif|svg)$)/i.test(ev.image)
            ? ev.image
            : '';
        const ov = document.createElement('div');
        ov.className = 'sm-overlay' + (sup ? ' sm-super-ov' : '') + (narrative ? ' sm-narrative-ov' : '');
        HemiGameUI.surface(ov, HemiGameUI.jsx("article", { className: HemiGameUI.label('sm-event ' + (sup ? 'sm-super' : '') + ' ' + (narrative ? 'sm-narrative' : '')), role: 'dialog', "aria-modal": 'true', "aria-labelledby": 'smEvTitle' },
            '\n        ',
            options.preview ? (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                HemiGameUI.jsx("button", { "data-ic": '', type: 'button', className: 'ce-preview-close', "aria-label": i18n('sim.campaignEvents.1') }, "\u2715"),
                HemiGameUI.jsx("div", { className: 'ce-preview-note' }, i18n('sim.campaignEvents.2')))) : (''),
            '\n        ',
            !narrative && img ? HemiGameUI.jsx("img", { className: 'sm-ev-img', src: img, alt: '' }) : '',
            '\n        ',
            !narrative ? (HemiGameUI.jsx("div", { className: 'sm-ev-mod' }, ev.kicker || options.modName || i18n('sim.campaignEvents.3'))) : (''),
            '\n        ',
            HemiGameUI.jsx("h1", { className: 'sm-ev-title', id: 'smEvTitle' }, fill(ev.title || ev.id || i18n('sim.scriptmods.5'))),
            '\n        ',
            sup && ev.quote ? (HemiGameUI.jsx("blockquote", { className: 'sm-ev-quote' },
                fill(ev.quote),
                ev.quote_author ? (HemiGameUI.jsx("cite", null,
                    '— ',
                    ev.quote_author)) : (''))) : (''),
            '\n        ',
            HemiGameUI.jsx("div", { className: 'sm-ev-desc' }, paragraphs(fill(ev.desc || ev.description || ''))),
            '\n        ',
            HemiGameUI.jsx("footer", { className: HemiGameUI.label('ce-event-footer ' + (img ? 'ce-has-image' : '')) },
                narrative && img ? HemiGameUI.jsx("img", { className: 'ce-portrait', src: img, alt: '' }) : '',
                HemiGameUI.jsx("div", { className: 'sm-ev-opts' }, choices.map(({ o, i }) => (HemiGameUI.jsx("button", { type: 'button', className: 'sm-ev-opt', "data-i": HemiGameUI.label(i) }, fill(o.text || i18n('common.ok')))))))));
        const before = document.activeElement;
        let closed = false;
        function close() {
            if (closed)
                return;
            closed = true;
            ov.remove();
            document.removeEventListener('keydown', onKey, true);
            if (current?.element === ov)
                current = null;
            if (before?.isConnected)
                before.focus();
        }
        function onKey(e) {
            e.stopPropagation();
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopImmediatePropagation();
                if (options.preview)
                    close();
            }
            if (e.key === 'Tab') {
                const buttons = [...ov.querySelectorAll('button')], i = buttons.indexOf(document.activeElement);
                e.preventDefault();
                buttons[(i + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
            }
        }
        // canChoose(i)가 이유(글자)를 돌려주면 그 선택은 지금 실행할 수 없다 — 창과 선택지를 그대로 두고 이유를 보여 준다 (고친 뒤 다시 고를 수 있게)
        function refuse(text) {
            let n = ov.querySelector('.sm-ev-error');
            if (!n) {
                n = document.createElement('p');
                n.className = 'sm-ev-error';
                n.setAttribute('role', 'alert');
                ov.querySelector('.sm-ev-opts').before(n);
            }
            n.textContent = text;
        }
        ov.querySelectorAll('.sm-ev-opt').forEach((b) => (b.onclick = () => {
            if (closed)
                return;
            const i = +b.dataset.i;
            if (!options.preview && options.canChoose) {
                const why = options.canChoose(i);
                if (why) {
                    refuse(String(why));
                    return;
                }
            }
            close();
            if (!options.preview)
                options.onChoose?.(i);
        }));
        ov.querySelector('.ce-preview-close')?.addEventListener('click', close);
        document.body.appendChild(ov);
        document.addEventListener('keydown', onKey, true);
        ov.querySelector('.sm-ev-opt').focus({ preventScroll: true });
        current = { element: ov, close };
        return current;
    }
    window.HemiCampaignEvents = { show, dismiss: () => current?.close() };
})();
