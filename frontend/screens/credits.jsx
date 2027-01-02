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

    // 참고문헌 한 줄 = [저자(연도). 제목., 기울임(학술지와 권 · 책 · 보고서 · 자료 이름), 나머지, doi, url]. doi가 없으면 url을 적는다 (core/regimes/의 Reference와 같은 순서)
    // 같은 자료는 한 번만, 저자 순서로. APA 7판은 저자 이름만 비교하므로 '& '는 빼고 견준다
    const byAuthor = (r) => (r[0] + r[1]).replace('& ', '');
    const merge = (more, base) => [...new Map([...more, ...base].map((r) => [r[3] || r[4] || r[0] + r[1], r])).values()].sort((a, b) => byAuthor(a).localeCompare(byAuthor(b), 'en'));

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
        const f = [...box.querySelectorAll('button, a[href], input')],
            i = f.indexOf(document.activeElement);
        if (e.shiftKey ? i <= 0 : i === f.length - 1) {
            e.preventDefault();
            f[e.shiftKey ? f.length - 1 : 0].focus();
        }
    }
    // 시작 화면에서는 크레딧을 열 때 연구 자료를 불러온다.
    const regimeWorks = () => new Promise((resolve) => {
        const works = () => {
            const api = window.HemiElection;
            const refs = [api?.regimeProfiles, api?.powerNetwork, api?.warfare, api?.eras?.base, api?.empirical]
                .flatMap(source => source?.references || []);
            resolve([...refs.map(r => [r.entry, r.journal, r.pages, r.doi, r.url]), ...(api?.electoral?.references || [])]);
        };
        if (window.HemiElection) return works();
        const s = document.createElement('script');
        s.src = 'js/election-core.js';
        s.onload = s.onerror = works;
        document.head.appendChild(s);
    });
    // 자료로 확인한 계산식과 그 출처 (core/empirical.ts의 findings)
    const evidence = () => {
        const api = window.HemiElection?.empirical;
        if (!api) return '';
        const names = {
            jobsReturn: T('empv.jobsReturn'),
            okun: T('empv.okun'),
            moneyPrices: T('empv.moneyPrices'),
            economicVote: T('empv.economicVote'),
            responsibility: T('empv.responsibility'),
            ageGrowth: T('empv.ageGrowth'),
            cycle: T('empv.cycle'),
            coupSuccess: T('empv.coupSuccess'),
        };
        const grades = { A: T('empv.gradeA'), B: T('empv.gradeB'), C: T('empv.gradeC') };
        return (
            <section id={'empvCredits'}>
                <h4>{T('empv.title')}</h4>
                <p>{T('empv.intro')}</p>
                <ul className={'credits-list'}>
                    {api.findings.map((f) => (
                        <li key={f.id}>
                            <b>{names[f.id]}</b>
                            <span style={{ flexBasis: '100%' }}>
                                {grades[f.grade]} · {f.refs.map((id) => api.citations[id]).join('; ')}
                            </span>
                        </li>
                    ))}
                </ul>
            </section>
        );
    };
    function assembly() {
        const seen = new Set();
        const members = (Array.isArray(window.HemiFoundingAssembly) ? window.HemiFoundingAssembly : [])
            .filter(row => {
                if (row?.publish !== true || !Number.isSafeInteger(row.seat) || row.seat < 1 || seen.has(row.seat)) return false;
                if (typeof row.name !== 'string' || !row.name.trim() || row.name.length > 64) return false;
                seen.add(row.seat);
                return true;
            })
            .sort((a, b) => a.seat - b.seat);
        // Allocate concentric rows in proportion to arc length. Seat IDs stay fixed across releases.
        const rows = Math.max(1, Math.ceil(Math.sqrt(members.length / 5)));
        const spacing = 100 / rows;
        const dots = [];
        let cursor = 0;
        for (let row = 0; row < rows; row++) {
            const radius = 48 + (row + 0.5) * spacing;
            const end = Math.round(members.length * (row + 1) * (rows + row + 1) / (2 * rows * rows));
            const size = Math.min(8, spacing * .37, Math.PI * radius / Math.max(1, end - cursor) * .37);
            const start = cursor;
            for (; cursor < end; cursor++) {
                const angle = Math.PI * (cursor - start + .5) / (end - start);
                const { seat, name } = members[cursor];
                dots.push(<circle key={seat} data-seat={seat} cx={160 - Math.cos(angle) * radius}
                    cy={154 - Math.sin(angle) * radius} r={size}>
                    <title>{seat} · {name}</title>
                </circle>);
            }
        }
        const search = e => {
            const host = e.currentTarget.closest('section');
            const q = e.currentTarget.value.normalize('NFC').trim().toLowerCase();
            let count = 0;
            const seats = host.querySelectorAll('[data-seat]');
            host.querySelectorAll('[data-plaque]').forEach((el, i) => {
                el.hidden = !el.dataset.plaque.includes(q);
                seats[i].classList.toggle('seat-muted', el.hidden);
                if (!el.hidden) count++;
            });
            host.querySelector('output').textContent = count ? String(count) : T('credits.none');
        };
        return (
            <section id="foundingAssembly" aria-labelledby="assemblyTitle">
                <h3 id="assemblyTitle">{T('credits.assembly')}</h3>
                <p className="credits-dim">{T('credits.thanks')}</p>
                {members.length ? <>
                    <svg viewBox="0 0 320 160" className="assembly-seats" aria-hidden="true">
                        {dots}
                        <rect x="142" y="150" width="36" height="4" fill="currentColor" />
                    </svg>
                    <div className="assembly-search">
                        <input type="search" aria-label={T('credits.find')} placeholder={T('credits.find')} onInput={search} />
                        <output aria-live="polite">{members.length}</output>
                    </div>
                    <ol className="assembly-plaques">
                        {members.map(({ seat, name }) => (
                            <li key={seat} data-plaque={('#' + seat + ' ' + name).normalize('NFC').toLowerCase()}>
                                <small>{T('credits.seat')} № {seat}</small>
                                <bdi>{name.trim()}</bdi>
                            </li>
                        ))}
                    </ol>
                </> : <p className="credits-dim">{T('credits.vacant')}</p>}
            </section>
        );
    }
    async function open(part) {
        const [makers, regimes] = await Promise.all([presetPeople(), regimeWorks()]);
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
                    {assembly()}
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
                        {evidence()}
                        <div lang="en" style={{ overflowWrap: 'anywhere', lineHeight: 1.6 }}>
                            {merge(regimes, [
                                ['Anderson, J. E., & van Wincoop, E. (2003). Gravity with gravitas: A solution to the border puzzle.', 'American Economic Review, 93', '(1), 170–192.', '10.1257/000282803321455214'],
                                ['Bailey, M. A., Strezhnev, A., & Voeten, E. (2017). Estimating dynamic state preferences from United Nations voting data.', 'Journal of Conflict Resolution, 61', '(2), 430–456.', '10.1177/0022002715595700'],
                                ['Ball, L., Leigh, D., & Loungani, P. (2017). Okun’s law: Fit at 50?', 'Journal of Money, Credit and Banking, 49', '(7), 1413–1441.', '10.1111/jmcb.12420'],
                                ['Barrot, J.-N., & Sauvagnat, J. (2016). Input specificity and the propagation of idiosyncratic shocks in production networks.', 'The Quarterly Journal of Economics, 131', '(3), 1543–1592.', '10.1093/qje/qjw018'],
                                ['Di Tella, R., MacCulloch, R. J., & Oswald, A. J. (2001). Preferences over inflation and unemployment: Evidence from surveys of happiness.', 'American Economic Review, 91', '(1), 335–341.', '10.1257/aer.91.1.335'],
                                ['Donaldson, D. (2018). Railroads of the Raj: Estimating the impact of transportation infrastructure.', 'American Economic Review, 108', '(4–5), 899–934.', '10.1257/aer.20101199'],
                                ['Eaton, J., & Kortum, S. (2002). Technology, geography, and trade.', 'Econometrica, 70', '(5), 1741–1779.', '10.1111/1468-0262.00352'],
                                ['Enikolopov, R., Petrova, M., & Zhuravskaya, E. (2011). Media and political persuasion: Evidence from Russia.', 'American Economic Review, 101', '(7), 3253–3285.', '10.1257/aer.101.7.3253'],
                                ['Felbermayr, G., Kirilakha, A., Syropoulos, C., Yalcin, E., & Yotov, Y. V. (2020). The global sanctions data base.', 'European Economic Review, 129', ', Article 103561.', '10.1016/j.euroecorev.2020.103561'],
                                ['Grauvogel, J., & von Soest, C. (2014). Claims to legitimacy count: Why sanctions fail to instigate democratisation in authoritarian regimes.', 'European Journal of Political Research, 53', '(4), 635–653.', '10.1111/1475-6765.12065'],
                                ['Green, D. P., & Vavreck, L. (2008). Analysis of cluster-randomized experiments: A comparison of alternative estimation approaches.', 'Political Analysis, 16', '(2), 138–152.', '10.1093/pan/mpm025'],
                                ['Hummels, D. L., & Schaur, G. (2013). Time as a trade barrier.', 'American Economic Review, 103', '(7), 2935–2959.', '10.1257/aer.103.7.2935'],
                                ['Jung, H. (2026). Does national voting experience during high school form a voting habit? Evidence from a natural experiment in South Korea.', 'Political Studies Review, 24', '(1), 167–180.', '10.1177/14789299251393102'],
                                ['Kang, W. C. (2016). Local economic voting and residence-based regionalism in South Korea: Evidence from the 2007 presidential election.', 'Journal of East Asian Studies, 16', '(3), 349–369.', '10.1017/jea.2016.19'],
                                ['Lee, A.-R., & Glasure, Y. U. (2012). Economic voting in South Korea: Pocketbook or sociotropic?', 'Japanese Journal of Political Science, 13', '(3), 337–353.', '10.1017/S1468109912000138'],
                                ['Leeds, B. A. (2003). Alliance reliability in times of war: Explaining state decisions to violate treaties.', 'International Organization, 57', '(4), 801–827.', '10.1017/S0020818303574057'],
                                ['Madestam, A., Shoag, D., Veuger, S., & Yanagizawa-Drott, D. (2013). Do political protests matter? Evidence from the Tea Party movement.', 'The Quarterly Journal of Economics, 128', '(4), 1633–1685.', '10.1093/qje/qjt021'],
                                ['Martínez, L. R. (2022). How much should we trust the dictator’s GDP growth estimates?', 'Journal of Political Economy, 130', '(10), 2731–2769.', '10.1086/720458'],
                                ['Neuenkirch, M., & Neumeier, F. (2015). The impact of UN and US economic sanctions on GDP growth.', 'European Journal of Political Economy, 40', ', 110–125.', '10.1016/j.ejpoleco.2015.09.001'],
                                ['Olken, B. A. (2007). Monitoring corruption: Evidence from a field experiment in Indonesia.', 'Journal of Political Economy, 115', '(2), 200–249.', '10.1086/517935'],
                                ['Powell, G. B., Jr., & Whitten, G. D. (1993). A cross-national analysis of economic voting: Taking account of the political context.', 'American Journal of Political Science, 37', '(2), 391–414.', '10.2307/2111378'],
                                ['Putnam, R. D. (1988). Diplomacy and domestic politics: The logic of two-level games.', 'International Organization, 42', '(3), 427–460.', '10.1017/S0020818300027697'],
                                ['Ramey, V. A., & Zubairy, S. (2018). Government spending multipliers in good times and in bad: Evidence from US historical data.', 'Journal of Political Economy, 126', '(2), 850–901.', '10.1086/696277'],
                                ['Romer, C. D., & Romer, D. H. (2004). A new measure of monetary shocks: Derivation and implications.', 'American Economic Review, 94', '(4), 1055–1084.', '10.1257/0002828042002651'],
                                ['Romer, C. D., & Romer, D. H. (2010). The macroeconomic effects of tax changes: Estimates based on a new measure of fiscal shocks.', 'American Economic Review, 100', '(3), 763–801.', '10.1257/aer.100.3.763'],
                                ['Šavrič, B., Patterson, T., & Jenny, B. (2019). The Equal Earth map projection.', 'International Journal of Geographical Information Science, 33', '(3), 454–465.', '10.1080/13658816.2018.1504949'],
                                ['Svolik, M. W. (2009). Power sharing and leadership dynamics in authoritarian regimes.', 'American Journal of Political Science, 53', '(2), 477–494.', '10.1111/j.1540-5907.2009.00382.x'],
                                ['Taylor, J. B. (1993). Discretion versus policy rules in practice.', 'Carnegie-Rochester Conference Series on Public Policy, 39', ', 195–214.', '10.1016/0167-2231(93)90009-L'],
                                ['Thompson, D. M., Wu, J. A., Yoder, J., & Hall, A. B. (2020). Universal vote-by-mail has no impact on partisan turnout or vote share.', 'Proceedings of the National Academy of Sciences, 117', '(25), 14052–14056.', '10.1073/pnas.2007249117'],
                                // 책 · 작업논문 · 통계 자료
                                ['Bueno de Mesquita, B., Smith, A., Siverson, R. M., & Morrow, J. D. (2003).', 'The logic of political survival', '. MIT Press.', '10.7551/mitpress/4292.001.0001'],
                                ['CEPII. (2022).', 'Gravity', ' (Version 202211) [Data set].', '', 'https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=8'],
                                ['Conte, M., Cotterlaz, P., & Mayer, T. (2022).', 'The CEPII Gravity database', ' (CEPII Working Paper No. 2022-05). CEPII.', '', 'https://www.cepii.fr/PDF_PUB/wp/2022/wp2022-05.pdf'],
                                ['Cracknell, R., Baker, C., & Pollock, L. (2026).', 'General election 2024 results', ' (Research Briefing No. CBP-10009). House of Commons Library.', '', 'https://commonslibrary.parliament.uk/research-briefings/cbp-10009/'],
                                ['Cracknell, R., Uberoi, E., & Burton, M. (2023).', 'UK election statistics: 1918–2023: A century of elections', ' (Research Briefing No. CBP-7529). House of Commons Library.', '', 'https://commonslibrary.parliament.uk/research-briefings/cbp-7529/'],
                                ['Die Bundeswahlleiterin. (n.d.).', 'Bundestagswahlen', ' [Bundestag elections]. Retrieved December 30, 2026, from', '', 'https://www.bundeswahlleiterin.de/bundestagswahlen.html'],
                                ['Federal Election Commission. (n.d.).', 'Election results and voting information', '. Retrieved December 30, 2026, from', '', 'https://www.fec.gov/introduction-campaign-finance/election-results-and-voting-information/'],
                                ['Fox, J., Weisberg, S., & Price, B. (2026).', 'carData: Companion to applied regression data sets', ' (Version 3.0-6) [R package; BEPS data set]. Comprehensive R Archive Network.', '10.32614/CRAN.package.carData'],
                                ['Head, K., & Mayer, T. (2013).', 'Gravity equations: Workhorse, toolkit, and cookbook', ' (CEPII Working Paper No. 2013-27). CEPII.', '', 'https://www.cepii.fr/PDF_PUB/wp/2013/wp2013-27.pdf'],
                                ['Integrated Values Surveys. (2024).', 'Trust in institutions', ' [Data set]. Our World in Data. Retrieved December 30, 2026, from', '', 'https://ourworldindata.org/grapher/trust-state-institutions-wvs'],
                                ['Jackman, S. (2024).', 'pscl: Classes and methods for R developed in the Political Science Computational Laboratory', ' (Version 1.5.9) [R package; RockTheVote data set]. University of Sydney.', '', 'https://github.com/atahk/pscl/'],
                                ['Ministry of Internal Affairs and Communications. (n.d.).', 'Shūgiin giin sōsenkyo, saikō saibansho saibankan kokumin shinsa kekka shirabe', ' [Results of House of Representatives general elections and Supreme Court justice reviews]. Retrieved December 30, 2026, from', '', 'https://www.soumu.go.jp/senkyo/senkyo_s/data/shugiin/'],
                                ['National Election Commission. (n.d.).', 'Seongeo tonggye siseutem', ' [Election statistics system]. Retrieved December 30, 2026, from', '', 'https://info.nec.go.kr/'],
                                ['R Core Team. (n.d.).', 'Quarterly approval ratings of US presidents', ' [Data set]. In The R datasets package. Retrieved December 30, 2026, from', '', 'https://stat.ethz.ch/R-manual/R-devel/library/datasets/html/presidents.html'],
                                ['Snyder, J. P. (1987).', 'Map projections: A working manual', ' (U.S. Geological Survey Professional Paper No. 1395). U.S. Government Printing Office.', '10.3133/pp1395'],
                                ['Svolik, M. W. (2012).', 'The politics of authoritarian rule', '. Cambridge University Press.', '10.1017/CBO9781139176040'],
                                ['Syropoulos, C., Felbermayr, G., Kirilakha, A., Yalcin, E., & Yotov, Y. V. (2022).', 'The Global Sanctions Data Base – Release 3: COVID-19, Russia, and multilateral sanctions', ' (CESifo Working Paper No. 10101). CESifo.', '', 'https://www.cesifo.org/DocDL/cesifo1_wp10101.pdf'],
                                ['Wellbeing Research Centre. (2026).', 'Self-reported life satisfaction', ' [Data set]. Our World in Data. Retrieved December 30, 2026, from', '', 'https://ourworldindata.org/grapher/happiness-cantril-ladder'],
                                ['World Bank. (2026).', 'World development indicators', ' [Data set]. Retrieved December 30, 2026, from', '', 'https://databank.worldbank.org/source/world-development-indicators'],
                            ]).map(([entry,title,rest,doi,url])=>{
                                const link=doi?'https://doi.org/'+doi:url;
                                return <p key={link||entry+title} style={{paddingLeft:'2em',textIndent:'-2em'}}>
                                    {entry} <em>{title}</em>{rest}{link?<> <a href={link} target="_blank" rel="noopener noreferrer">{link}</a></>:''}
                                </p>;
                            })}
                        </div>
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
