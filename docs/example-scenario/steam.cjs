// node docs/example-scenario/steam.cjs
// Each route owns its event and endings. Technology is independent of the calendar.
function campaign({id, title, startDate, lore, routes}) {
    const focus = [], events = [], endings = [];
    for (const route of routes) {
        const event = route.id + '_debate';
        focus.push({
            id: route.id, title: route.title, desc: route.desc, icon: route.icon,
            x: focus.length * 2, y: 0, days: 1, prereq: [], any: [], effects: [],
            exclusive: routes.filter(r => r !== route).map(r => r.id), event
        });
        const options = route.choices.map(([key, text, title, outcome]) => {
            const flag = route.id + '_' + key;
            endings.push({ id: flag, title, text: outcome, condition: { flag } });
            return { text, effects: [{ set_flag: flag }] };
        });
        events.push({ id: event, title: route.debate, desc: route.question,
            presentation: 'narrative', trigger_only: true, options });
    }
    return {
        format: 'hemicycle-campaign@1', id, title, author: 'Hemicycle', version: '1.0',
        description: routes.map(r => r.title).join(' / '), lore,
        starts: [{ id: 's1', name: '공화국', kind: 'preset', preset: 'builtin:tutorial' }],
        time: { mode: 'turn', startDate, startHour: 0, defaultSpeed: 1 },
        variables: {}, decisions: [], crises: [], focus, events, endings
    };
}
const steam = {
    id: 'steam_suffrage', title: '증기와 참정권 · 마지막 교대', startDate: '1890-05-01',
    lore: '새벽 여섯 시. 방직공들이 공장 정문에 선거인 명부를 붙였습니다. 교대조 800명 중 투표권자는 12명입니다. 같은 시각, 시청에는 무인 방직기를 실은 비행선이 도착했습니다.\n\n방향성에서 첫 의제를 고르고 한 턴을 진행하세요. 의회 결정을 내린 뒤 다음 턴에 결말이 나옵니다.',
    routes: [
        {
            id: 'reform', title: '선거법 개정', icon: '🗳', desc: '산업화 경로 · 자동화 특허를 보류하고 참정권 청원을 먼저 심의합니다.',
            debate: '누구의 주소가 선거구를 정하는가', question: '재산 요건 폐지는 합의됐습니다. 기숙사에 머무는 계절 노동자는 고향과 공장 도시 중 어디서 투표해야 할까요?',
            choices: [
                ['residence', '실거주지에서 투표한다', '기숙사 투표소', '시 의회에 노동자 의원이 처음 입성했습니다. 인구가 빠져나간 농촌 의원들은 다음 선거구 개편에 반대합니다.'],
                ['home', '고향에 우편으로 투표한다', '우편 가방 속 한 표', '농촌의 의석은 유지됐습니다. 도시에서 일하는 유권자들의 편지가 고향 후보들에게 산재 보상 공약을 받아냈습니다.']
            ]
        },
        {
            id: 'steampunk', title: '증기 자동인형 특허', icon: '⚙', desc: '스팀펑크 경로 · 증기 연산기관이 조종하는 무인 방직기를 승인합니다.',
            debate: '교대 종이 울리지 않는 날', question: '자동인형이 야간조를 대체했습니다. 공장주는 무인 생산량도 조합의 의결권 산정에 포함하라고 요구합니다. 조합은 시 의석의 3분의 1을 지명합니다.',
            choices: [
                ['owners', '생산량에 따라 공장주에게 표를 준다', '황동 의회', '특허를 사들인 세 가문이 조합을 장악했습니다. 의회는 비행선 부두 예산을 통과시켰고, 실직한 야간조는 부두로 가는 석탄 열차를 멈춰 세웠습니다.'],
                ['workers', '노동자에게만 투표권을 주고 특허를 공동 매입한다', '태엽을 감는 사람들', '시가 비행선 부두 건설을 미뤄 특허를 매입했습니다. 야간조는 정비 협동조합을 세우고 첫 배당금으로 직업학교를 열었습니다.']
            ]
        }
    ]
};
module.exports = { campaign, steam };
if (require.main === module) {
    const data = JSON.stringify(campaign(steam));
    require('node:fs').writeFileSync(__dirname + '/steam.hemicmp', require('node:zlib').gzipSync(data));
}
