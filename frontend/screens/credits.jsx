// ===== 크레딧 · 문구 참여 (시작 화면) =====
// 문구를 고치거나 번역해 준 분은 아래 TEXT_CONTRIBUTORS에 한 줄씩 더한다.
//   { name: '표시할 이름', what: '한국어 문구' }   — what은 비워도 된다 (예: '日本語', 'Français')
// 프리셋 · 지도 제작자는 js/presets.js 목록에서 저절로 모은다.
(function () {
    'use strict';
    const TEXT_CONTRIBUTORS = [];
    // 커뮤니티 지도 (presets/maps-community.js와 같게 — 그 파일은 커서 시작 화면에서 읽지 않는다. tests/stability.browser.cjs가 맞는지 본다)
    const MAPS = [
        { author: '델리델리델리만쥬', ko: '2024 대한민국 총선', en: '2024 South Korean legislative election' },
        { author: '사세공', ko: '2000 대한민국 총선', en: '2000 South Korean legislative election' },
    ];
    const FORM = 'https://forms.gle/RukfKjvj6YkCtdNZ6'; // 프리셋 · 지도 · 언어 팩 보내기 (구글 폼)
    const esc = (s) =>
        String(s == null ? '' : s).replace(
            /[&<>"]/g,
            (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]
        );
    const T = (key) => esc(i18n(key));
    let box = null,
        back = null;

    // 프리셋 목록에서 이름 → 만든 것들. "제작자: 왕조명 & ttorri"처럼 함께 만든 것은 credits로 나눈다
    async function presetPeople() {
        const map = new Map(),
            add = (n, t) => {
                n = String(n || '').trim();
                if (!n) return;
                if (!map.has(n)) map.set(n, new Set());
                map.get(n).add(t);
            };
        let presets = [];
        try {
            presets = (await HemiPresets.list()).filter((p) => /^builtin:/.test(p.id));
        } catch (e) {
            /* 목록을 못 읽으면 지도 제작자만 */
        }
        presets.forEach((p) => {
            if (Array.isArray(p.credits) && p.credits.length) p.credits.forEach((c) => add(c.name, p.title));
            else add(p.author, p.title);
        });
        const kr = getLang() === 'kr';
        MAPS.forEach((m) => add(m.author, kr ? m.ko : m.en));
        return [...map].map(([name, set]) => ({ name, what: [...set].join(' · ') }));
    }
    const people = (list) => (
        <ul className={'credits-list'}>
            {list.map((p) => (
                <li>
                    <b>{p.name}</b>
                    {p.what ? <span>{p.what}</span> : ''}
                </li>
            ))}
        </ul>
    );

    function close() {
        if (!box) return;
        box.remove();
        box = null;
        document.removeEventListener('keydown', onKey, true);
        if (back && back.isConnected) back.focus();
    }
    function onKey(e) {
        if (e.key === 'Escape') {
            e.stopPropagation();
            close();
            return;
        }
        if (e.key !== 'Tab' || !box) return;
        const f = [...box.querySelectorAll('button, a[href]')],
            i = f.indexOf(document.activeElement);
        if (e.shiftKey ? i <= 0 : i === f.length - 1) {
            e.preventDefault();
            f[e.shiftKey ? f.length - 1 : 0].focus();
        }
    }
    async function open(part) {
        const makers = await presetPeople();
        close();
        back = document.activeElement;
        const menu = document.getElementById('homeLangMenu');
        if (menu) menu.style.display = 'none';
        const canTemplate =
            typeof window.downloadLangTemplate === 'function' &&
            !(window.HemiOfficial && HemiOfficial.playBlocked());
        box = document.createElement('div');
        box.className = 'credits-overlay';
        HemiGameUI.surface(
            box,
            <div className={'credits-modal'} role={'dialog'} aria-modal={'true'} aria-labelledby={'creditsTitle'}>
                {'\n            '}
                <div className={'credits-head'}>
                    <h2 id={'creditsTitle'}>{HemiGameUI.content(T('credits.title'))}</h2>
                    <button
                        data-ic={''}
                        type={'button'}
                        className={'credits-x'}
                        data-close={''}
                        aria-label={HemiGameUI.label(T('credits.close'))}
                    >
                        ✕
                    </button>
                </div>
                {'\n            '}
                <div className={'credits-body'}>
                    {'\n                '}
                    <h3>{HemiGameUI.content(T('credits.made'))}</h3>
                    {people([{ name: 'Pilcrow1926' }])}
                    {'\n                '}
                    <h3>{HemiGameUI.content(T('credits.presets'))}</h3>
                    {people(makers)}
                    {'\n                '}
                    <h3>{HemiGameUI.content(T('credits.text'))}</h3>
                    {TEXT_CONTRIBUTORS.length ? (
                        people(TEXT_CONTRIBUTORS)
                    ) : (
                        <p className={'credits-dim'}>{HemiGameUI.content(T('credits.textEmpty'))}</p>
                    )}
                    {'\n                '}
                    <section className={'credits-join'} id={'creditsJoin'}>
                        <h3>{HemiGameUI.content(T('credits.join'))}</h3>
                        {'\n                    '}
                        <p>{HemiGameUI.content(T('credits.joinText'))}</p>
                        {'\n                    '}
                        <ol>
                            <li>{HemiGameUI.content(T('credits.step1'))}</li>
                            <li>{HemiGameUI.content(T('credits.step2'))}</li>
                            <li>{HemiGameUI.content(T('credits.step3'))}</li>
                            <li>{HemiGameUI.content(T('credits.step4'))}</li>
                        </ol>
                        {'\n                    '}
                        <p className={'credits-dim'}>{HemiGameUI.content(T('credits.terms'))}</p>
                        {'\n                    '}
                        <div className={'credits-btns'}>
                            {canTemplate ? (
                                <>
                                    <button type={'button'} data-tpl={'kr'}>
                                        {HemiGameUI.content(T('credits.tplKo'))}
                                    </button>
                                    <button type={'button'} data-tpl={'en'}>
                                        {HemiGameUI.content(T('credits.tplEn'))}
                                    </button>
                                </>
                            ) : (
                                ''
                            )}
                            {'\n                        '}
                            <a href={HemiGameUI.label(FORM)} target={'_blank'} rel={'noopener noreferrer'}>
                                {HemiGameUI.content(T('credits.form'))}
                            </a>
                        </div>
                        {'\n                '}
                    </section>
                    {'\n            '}
                </div>
            </div>
        );
        document.body.appendChild(box);
        box.addEventListener('mousedown', (e) => {
            if (e.target === box) close();
        });
        box.addEventListener('click', (e) => {
            if (e.target.closest('[data-close]')) close();
            const t = e.target.closest('[data-tpl]');
            if (t) window.downloadLangTemplate(t.dataset.tpl);
        });
        document.addEventListener('keydown', onKey, true);
        box.querySelector('[data-close]').focus();
        if (part === 'join') box.querySelector('#creditsJoin').scrollIntoView();
    }
    window.HemiCredits = { open, close, MAPS };
})();
