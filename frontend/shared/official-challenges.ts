// ===== 공식 챌린지 — 시작하기 › 시나리오 · 챌린지에 처음부터 들어 있는 도전 =====
// 형식은 챌린지 메이커가 만드는 것과 같다 (hemicycle-challenge@1, docs/CHALLENGE.md). 여기에는 규칙만 적고 글은 lang/*.js의 och.<챌린지>.* 키에 둔다.
// 정당은 프리셋의 언어마다 이름이 달라서 약칭이나 번호로 가리킨다. 숫자(지지율 몇 %p 등)는 모두 게임 설계값이며 실제 통계가 아니다.
// 챌린지 안에서는 이슈가 저절로 생기지 않으므로 start_issue로 넣는다 (frontend/screens/features/issues.jsx).
(function () {
    'use strict';
    type Effect = Record<string, unknown>;
    type Condition = Record<string, unknown>;
    interface Goal { condition: Condition; required?: boolean; hold?: boolean }
    interface GameEvent { id: string; trigger?: Condition; hidden?: boolean; immediate?: Effect[]; options: Effect[][] }
    interface Decision { id: string; once?: boolean; cooldown_days?: number; available?: Condition; effects: Effect[] }
    interface Rules {
        id: string; level: 1 | 2 | 3; preset: string; deadline: string; survive: boolean; locks: string[]
        goals: Goal[]; failures: Condition[]; events: GameEvent[]; decisions?: Decision[]
    }

    const VERSION = '1.0', PREFIX = 'official_', WINS = 'hemiOfficialChallengeWins';
    const ALL_LOCKS = ['parties', 'seats', 'elections', 'government', 'opinion', 'economy'];
    const appr = (add: number, of = 'cabinet'): Effect => ({ approval: { of, add } });
    const sup = (party: string, add: number): Effect => ({ support: { party, add } });
    const econ = (indicator: string, add: number): Effect => ({ economy: { indicator, add } });
    const mood = (value: number): Effect => ({ protest_mood: { value } });
    const court = (value: number): Effect => ({ court_independence: { value } });
    const maybe = (weight: number, then: Effect[], other: Effect[] = []): Effect => ({ random_list: [{ weight, effects: then }, { weight: 100 - weight, effects: other }] });
    const at = (id: string, date: string, options: Effect[][], immediate?: Effect[]): GameEvent => ({ id, trigger: { date_after: date }, options, ...(immediate ? { immediate } : {}) });
    const issue = (kind: string, date: string): GameEvent => ({ id: 'issue_' + kind, trigger: { date_after: date }, hidden: true, options: [[{ start_issue: { id: kind } }]] });
    // 시위 이름은 글이라 시작할 때 채운다 — '@키'는 och.<챌린지>.<키>로 바뀐다
    const protest = (name: string, kind: string, value: number): Effect => ({ start_protest: { name: '@' + name, kind, goal: 'policy', value } });

    const SPD = 'SPD', CDU = 'CDU/CSU', FDP = 'FDP', GREEN = 'GRÜNE';
    const LIST: Rules[] = [
        {
            id: 'hundred', level: 1, preset: 'builtin:tutorial', deadline: '1983-07-07', survive: true, locks: ALL_LOCKS,
            goals: [
                { condition: { pact: { of: 'coalition', gte: 1 } }, hold: true },
                { condition: { approval: { of: 'cabinet', gte: 50 } }, hold: true },
            ],
            failures: [{ approval: { of: 'cabinet', lt: 35 } }],
            events: [
                at('speech', '1983-04-10', [[appr(2), sup(FDP, -0.5)], [appr(-1), sup(FDP, 0.5)]]),
                issue('layoffs', '1983-04-20'),
                at('leak', '1983-05-20', [[appr(-1)], [maybe(40, [appr(1)], [appr(-5)])]]),
                issue('housing', '1983-06-01'),
            ],
        },
        {
            id: 'autumn', level: 2, preset: 'builtin:tutorial', deadline: '1984-06-30', survive: true, locks: ALL_LOCKS,
            goals: [
                { condition: { approval: { of: 'cabinet', gte: 45 } }, hold: true },
                { condition: { civil_law: { of: 'assembly', lte: 1 } }, hold: true },
                { condition: { protest: { of: 'risk', lte: 15 } }, hold: true },
            ],
            failures: [{ approval: { of: 'cabinet', lt: 20 } }, { protest: { of: 'risk', gte: 50 } }],
            events: [
                at('schedule', '1983-06-15', [[appr(-3), sup(CDU, 0.5)], [appr(1), sup(CDU, -1.5)]]),
                issue('housing', '1983-08-20'),
                at('march', '1983-10-15', [[mood(-12), appr(-1)], [mood(10), appr(-2), sup(CDU, 1)]], [protest('march.p', 'march', 65)]),
                at('deploy', '1983-11-22', [
                    [appr(-5), mood(15), sup(CDU, 1.5)],
                    [appr(-2), mood(5)],
                    [appr(3), mood(-20), sup(CDU, -2), sup(FDP, -1), { set_flag: 'deferred' }],
                ]),
                issue('press', '1984-01-10'),
                { id: 'allies', trigger: { all: [{ flag: 'deferred' }, { date_after: '1984-02-15' }] }, options: [[appr(-7)], [appr(-4), mood(15)]] },
                issue('layoffs', '1984-03-05'),
                at('strike', '1984-05-14', [[mood(-10), econ('growth', -0.1)], [appr(-2), econ('growth', -0.3)], [mood(15), appr(-3)]], [protest('strike.p', 'strike', 60)]),
            ],
        },
        {
            id: 'jobs', level: 2, preset: 'builtin:tutorial', deadline: '1985-09-30', survive: false, locks: ALL_LOCKS,
            goals: [
                { condition: { economy: { indicator: 'unemp', lte: 5 } }, hold: true },
                { condition: { economy: { indicator: 'infl', lte: 4 } }, hold: true },
                { condition: { economy: { indicator: 'debt', lte: 45 } }, hold: true },
            ],
            failures: [{ economy: { indicator: 'infl', gt: 8 } }, { approval: { of: 'cabinet', lt: 15 } }],
            events: [
                at('wages', '1983-09-15', [[econ('infl', 0.5), appr(2)], [econ('infl', -0.2), appr(-2)]]),
                issue('layoffs', '1983-11-10'),
                at('yard', '1984-03-20', [[econ('debt', 1), econ('unemp', -0.2), appr(2)], [econ('unemp', 0.3), appr(-3)], [econ('debt', 0.5), appr(-1)]]),
                issue('minwage', '1984-09-05'),
                at('dollar', '1985-02-20', [[econ('infl', 0.4)], [econ('infl', 0.1), econ('growth', -0.3)]]),
                issue('tuition', '1985-05-10'),
            ],
        },
        {
            id: 'line', level: 2, preset: 'builtin:usa', deadline: '2028-11-07', survive: true, locks: ALL_LOCKS,
            goals: [
                { condition: { approval: { of: 'president', gte: 45 } }, hold: true },
                { condition: { court_independence: { gte: 55 } }, hold: true },
                { condition: { economy: { indicator: 'infl', lte: 5 } }, hold: true },
            ],
            failures: [{ approval: { of: 'president', lt: 20 } }, { court_independence: { lt: 30 } }, { impeached: { of: 'president', gte: 1 } }],
            events: [
                at('order', '2027-01-20', [[appr(-3, 'president'), court(3)], [appr(3, 'president'), court(-8)], [appr(-1, 'president')]]),
                issue('fuel', '2027-03-10'),
                at('watchdog', '2027-05-15', [[appr(-3, 'president'), court(2)], [appr(2, 'president'), court(-7)]]),
                issue('flood', '2027-07-20'),
                at('budget', '2027-09-25', [[appr(2, 'president'), econ('debt', 0.6), econ('infl', 0.2)], [appr(-4, 'president'), econ('growth', -0.3)]]),
                issue('platform', '2027-12-05'),
                at('money', '2028-02-15', [[appr(4, 'president'), court(-10)], [maybe(60, [appr(3, 'president')], [appr(-3, 'president')])]]),
                issue('accident', '2028-04-20'),
                at('judges', '2028-07-10', [[appr(-2, 'president'), court(4)], [appr(3, 'president'), court(-12)]]),
                issue('housing', '2028-08-20'),
            ],
        },
        {
            // 야당으로 시작한다. 의석과 지지율은 잠그고 연정만 열어 둔다 — 총선을 이긴 뒤 연정을 꾸려야 하므로
            id: 'comeback', level: 3, preset: 'builtin:tutorial', deadline: '1987-01-25', survive: false, locks: ALL_LOCKS.filter(x => x !== 'government'),
            goals: [
                { condition: { ruling: SPD }, hold: true },
                { condition: { not: { ruling: CDU } }, hold: true },
                { condition: { ruling_seats: { share: true, gt: 50 } }, hold: true },
                { condition: { party_seats: { party: SPD, chamber: 'house', gte: 230 } }, required: false, hold: true },
            ],
            failures: [{ party_support: { party: SPD, lt: 30 } }],
            events: [
                at('course', '1983-09-10', [[sup(SPD, 1.5), sup(CDU, -1), sup(GREEN, 0.8)], [sup(SPD, 0.8), sup(GREEN, -1)]]),
                at('donations', '1984-02-10', [[sup(CDU, -1.5), sup(FDP, -1), maybe(30, [sup(SPD, -1)])], [sup(CDU, -0.3)]]),
                at('hours', '1984-06-05', [[sup(SPD, 1), sup(FDP, 0.5)], [sup(SPD, 0.4)]]),
                at('state', '1985-05-12', [[sup(SPD, 1)], [maybe(50, [sup(SPD, 2)], [sup(SPD, -0.5)])]], [sup(SPD, 1)]),
                at('reactor', '1986-05-05', [[sup(SPD, 1), sup(CDU, -1), sup(GREEN, -1)], [sup(GREEN, 1.5), sup(CDU, -0.5)]]),
            ],
            decisions: [
                { id: 'tour', once: false, cooldown_days: 150, available: { campaign_funds: { party: SPD, gte: 300 } }, effects: [{ campaign_funds: { party: SPD, value: -300 } }, sup(SPD, 0.5), sup(CDU, -0.3)] },
                { id: 'program', available: { date_after: '1985-01-01' }, effects: [maybe(70, [sup(SPD, 1.5), sup(FDP, -0.5)], [sup(SPD, -0.5)])] },
                { id: 'greens', available: { date_after: '1985-10-01' }, effects: [sup(GREEN, 1.5), sup(CDU, 0.4)] },
            ],
        },
    ];

    const text = (key: string) => i18n(`och.${key}`);
    const paragraphs = (key: string) => text(key).replace(/ \/\/ /g, '\n\n');
    function build(r: Rules) {
        const say = (key: string) => text(r.id + '.' + key);
        const filled = (effects: Effect[]): Effect[] => JSON.parse(JSON.stringify(effects), (_, v) => (typeof v === 'string' && v[0] === '@' ? say(v.slice(1)) : v));
        return {
            format: 'hemicycle-challenge@1', id: PREFIX + r.id, title: say('title'), author: text('author'), version: VERSION,
            description: say('desc'), briefing: paragraphs(r.id + '.brief'), winText: say('win'), loseText: say('lose'),
            start: { kind: 'preset', preset: r.preset }, deadline: r.deadline, surviveToDeadline: r.survive,
            playRules: { locks: Object.fromEntries(r.locks.map(k => [k, true])) },
            goals: r.goals.map((g, i) => ({ id: 'g' + (i + 1), text: say('g' + (i + 1)), condition: g.condition, required: g.required !== false, hold: !!g.hold })),
            failures: r.failures.map((condition, i) => ({ id: 'f' + (i + 1), text: say('f' + (i + 1)), condition })),
            menuMode: 'full', variables: {},
            events: r.events.map(({ options, immediate, ...e }) => e.hidden
                ? { ...e, title: say('title'), options: options.map(effects => ({ text: '', effects })) }
                : { ...e, title: say(e.id + '.t'), desc: say(e.id + '.d'), ...(immediate ? { immediate: filled(immediate) } : {}), options: options.map((effects, i) => ({ text: say(`${e.id}.o${i + 1}`), effects: filled(effects) })) }),
            decisions: (r.decisions || []).map(d => ({ ...d, category: say('title'), title: say(d.id + '.t'), desc: say(d.id + '.d'), requirement_text: say(d.id + '.need') })),
        };
    }

    // 이긴 챌린지 — 시작 화면의 "달성" 표시. 세이브를 지워도 남게 이 컴퓨터에 따로 적는다
    function wins(): Record<string, string> {
        try { const v: unknown = JSON.parse(localStorage.getItem(WINS) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, string> : {}; } catch { return {}; }
    }
    function won(id: string) {
        if (!LIST.some(r => PREFIX + r.id === id)) return;
        try { localStorage.setItem(WINS, JSON.stringify({ ...wins(), [id]: VERSION })); } catch { /* 저장소를 쓸 수 없으면 표시만 남지 않는다 */ }
    }
    const list = () => { const done = wins(); return LIST.map(r => { const data = build(r); return { id: data.id, title: data.title, official: true, level: r.level, preset: r.preset, deadline: r.deadline, won: !!done[data.id], data }; }); };

    window.HemiOfficialChallenges = { list, won };
})();
