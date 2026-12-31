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
    const FORM = 'https://forms.gle/RukfKjvj6YkCtdNZ6';
    const T = (key) => i18n(key);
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
        if (HemiLayers.covered(box, e)) return;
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
            typeof window.downloadLangTemplate === 'function' && !(window.HemiOfficial && HemiOfficial.playBlocked());
        box = document.createElement('div');
        box.className = 'credits-overlay';
        HemiGameUI.surface(
            box,
            <div className={'credits-modal'} role={'dialog'} aria-modal={'true'} aria-labelledby={'creditsTitle'}>
                {'\n            '}
                <div className={'credits-head'}>
                    <h2 id={'creditsTitle'}>{T('credits.title')}</h2>
                    <button
                        data-ic={''}
                        type={'button'}
                        className={'credits-x'}
                        data-close={''}
                        aria-label={T('credits.close')}
                    >
                        ✕
                    </button>
                </div>
                {'\n            '}
                <div className={'credits-body'}>
                    {'\n                '}
                    <h3>{T('credits.made')}</h3>
                    {people([{ name: 'Pilcrow1926' }])}
                    {'\n                '}
                    <h3>{T('credits.presets')}</h3>
                    {people(makers)}
                    {'\n                '}
                    <h3>{T('credits.text')}</h3>
                    {TEXT_CONTRIBUTORS.length ? (
                        people(TEXT_CONTRIBUTORS)
                    ) : (
                        <p className={'credits-dim'}>{T('credits.textEmpty')}</p>
                    )}
                    {'\n                '}
                    <section className="credits-join" id="researchCredits">
                        <h3>{i18n('credits.research')}</h3>
                        <p>{i18n('credits.method')}</p>
                        <div lang="en" style={{ overflowWrap: 'anywhere', lineHeight: 1.6 }}>
                            {[
                                [
                                    'Ball, L., Leigh, D., & Loungani, P. (2017). Okun’s law: Fit at 50?',
                                    'Journal of Money, Credit and Banking, 49',
                                    '(7), 1413–1441.',
                                    '10.1111/jmcb.12420',
                                ],
                                [
                                    'Di Tella, R., MacCulloch, R. J., & Oswald, A. J. (2001). Preferences over inflation and unemployment: Evidence from surveys of happiness.',
                                    'American Economic Review, 91',
                                    '(1), 335–341.',
                                    '10.1257/aer.91.1.335',
                                ],
                                [
                                    'Donaldson, D. (2018). Railroads of the Raj: Estimating the impact of transportation infrastructure.',
                                    'American Economic Review, 108',
                                    '(4–5), 899–934.',
                                    '10.1257/aer.20101199',
                                ],
                                [
                                    'Enikolopov, R., Petrova, M., & Zhuravskaya, E. (2011). Media and political persuasion: Evidence from Russia.',
                                    'American Economic Review, 101',
                                    '(7), 3253–3285.',
                                    '10.1257/aer.101.7.3253',
                                ],
                                [
                                    'Green, D. P., & Vavreck, L. (2008). Analysis of cluster-randomized experiments: A comparison of alternative estimation approaches.',
                                    'Political Analysis, 16',
                                    '(2), 138–152.',
                                    '10.1093/pan/mpm025',
                                ],
                                [
                                    'Hummels, D. L., & Schaur, G. (2013). Time as a trade barrier.',
                                    'American Economic Review, 103',
                                    '(7), 2935–2959.',
                                    '10.1257/aer.103.7.2935',
                                ],
                                [
                                    'Jung, H. (2026). Does national voting experience during high school form a voting habit? Evidence from a natural experiment in South Korea.',
                                    'Political Studies Review, 24',
                                    '(1), 167–180.',
                                    '10.1177/14789299251393102',
                                ],
                                [
                                    'Kang, W. C. (2016). Local economic voting and residence-based regionalism in South Korea: Evidence from the 2007 presidential election.',
                                    'Journal of East Asian Studies, 16',
                                    '(3), 349–369.',
                                    '10.1017/jea.2016.19',
                                ],
                                [
                                    'Lee, A.-R., & Glasure, Y. U. (2012). Economic voting in South Korea: Pocketbook or sociotropic?',
                                    'Japanese Journal of Political Science, 13',
                                    '(3), 337–353.',
                                    '10.1017/S1468109912000138',
                                ],
                                [
                                    'Madestam, A., Shoag, D., Veuger, S., & Yanagizawa-Drott, D. (2013). Do political protests matter? Evidence from the Tea Party movement.',
                                    'The Quarterly Journal of Economics, 128',
                                    '(4), 1633–1685.',
                                    '10.1093/qje/qjt021',
                                ],
                                [
                                    'Martínez, L. R. (2022). How much should we trust the dictator’s GDP growth estimates?',
                                    'Journal of Political Economy, 130',
                                    '(10), 2731–2769.',
                                    '10.1086/720458',
                                ],
                                [
                                    'Olken, B. A. (2007). Monitoring corruption: Evidence from a field experiment in Indonesia.',
                                    'Journal of Political Economy, 115',
                                    '(2), 200–249.',
                                    '10.1086/517935',
                                ],
                                [
                                    'Powell, G. B., Jr., & Whitten, G. D. (1993). A cross-national analysis of economic voting: Taking account of the political context.',
                                    'American Journal of Political Science, 37',
                                    '(2), 391–414.',
                                    '10.2307/2111378',
                                ],
                                [
                                    'Ramey, V. A., & Zubairy, S. (2018). Government spending multipliers in good times and in bad: Evidence from US historical data.',
                                    'Journal of Political Economy, 126',
                                    '(2), 850–901.',
                                    '10.1086/696277',
                                ],
                                [
                                    'Romer, C. D., & Romer, D. H. (2004). A new measure of monetary shocks: Derivation and implications.',
                                    'American Economic Review, 94',
                                    '(4), 1055–1084.',
                                    '10.1257/0002828042002651',
                                ],
                                [
                                    'Romer, C. D., & Romer, D. H. (2010). The macroeconomic effects of tax changes: Estimates based on a new measure of fiscal shocks.',
                                    'American Economic Review, 100',
                                    '(3), 763–801.',
                                    '10.1257/aer.100.3.763',
                                ],
                                [
                                    'Svolik, M. W. (2009). Power sharing and leadership dynamics in authoritarian regimes.',
                                    'American Journal of Political Science, 53',
                                    '(2), 477–494.',
                                    '10.1111/j.1540-5907.2009.00382.x',
                                ],
                                [
                                    'Taylor, J. B. (1993). Discretion versus policy rules in practice.',
                                    'Carnegie-Rochester Conference Series on Public Policy, 39',
                                    ', 195–214.',
                                    '10.1016/0167-2231(93)90009-L',
                                ],
                                [
                                    'Thompson, D. M., Wu, J. A., Yoder, J., & Hall, A. B. (2020). Universal vote-by-mail has no impact on partisan turnout or vote share.',
                                    'Proceedings of the National Academy of Sciences, 117',
                                    '(25), 14052–14056.',
                                    '10.1073/pnas.2007249117',
                                ],
                            ].map(([entry, journal, pages, doi]) => (
                                <p key={doi} style={{ paddingLeft: '2em', textIndent: '-2em' }}>
                                    {entry} <em>{journal}</em>
                                    {pages}{' '}
                                    <a href={'https://doi.org/' + doi} target="_blank" rel="noopener noreferrer">
                                        https://doi.org/{doi}
                                    </a>
                                </p>
                            ))}
                        </div>
                        <p>
                            {[
                                [
                                    'Integrated Values Surveys (2024) · Our World in Data',
                                    'https://ourworldindata.org/grapher/trust-state-institutions-wvs',
                                ],
                                [
                                    'World Bank · WDI',
                                    'https://databank.worldbank.org/source/world-development-indicators',
                                ],
                                [
                                    'World Happiness Report · Our World in Data',
                                    'https://ourworldindata.org/grapher/happiness-cantril-ladder',
                                ],
                                ['중앙선거관리위원회', 'https://info.nec.go.kr/'],
                                [
                                    'FEC',
                                    'https://www.fec.gov/introduction-campaign-finance/election-results-and-voting-information/',
                                ],
                                [
                                    'House of Commons Library',
                                    'https://commonslibrary.parliament.uk/research-briefings/cbp-7529/',
                                ],
                                ['Die Bundeswahlleiterin', 'https://www.bundeswahlleiterin.de/bundestagswahlen.html'],
                                ['総務省', 'https://www.soumu.go.jp/senkyo/senkyo_s/data/shugiin/'],
                            ].map(([title, url]) => (
                                <a
                                    key={url}
                                    style={{ display: 'inline-block', marginRight: '1em' }}
                                    href={url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    {title}
                                </a>
                            ))}
                        </p>
                    </section>
                    <section className={'credits-join'} id={'creditsJoin'}>
                        <h3>{T('credits.join')}</h3>
                        {'\n                    '}
                        <p>{T('credits.joinText')}</p>
                        {'\n                    '}
                        <ol>
                            <li>{T('credits.step1')}</li>
                            <li>{T('credits.step2')}</li>
                            <li>{T('credits.step3')}</li>
                            <li>{T('credits.step4')}</li>
                        </ol>
                        {'\n                    '}
                        <p className={'credits-dim'}>{T('credits.terms')}</p>
                        {'\n                    '}
                        <div className={'credits-btns'}>
                            {canTemplate ? (
                                <>
                                    <button type={'button'} data-tpl={'kr'}>
                                        {T('credits.tplKo')}
                                    </button>
                                    <button type={'button'} data-tpl={'en'}>
                                        {T('credits.tplEn')}
                                    </button>
                                </>
                            ) : (
                                ''
                            )}
                            {'\n                        '}
                            <a href={FORM} target={'_blank'} rel={'noopener noreferrer'}>
                                {T('credits.form')}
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
