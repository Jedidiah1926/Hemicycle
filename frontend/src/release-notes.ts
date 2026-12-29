export type Entry = {
  id: string
  title: string
  summary: string
  lines: string[]
  stage: string
  date?: string
  clue?: string
  expansion?: string
}
export type Historical = Omit<Entry, 'stage'> & {
  era: string
  original: string
  aliases?: string[]
  build?: string
  originalDate?: string
}
export type Milestone = Historical & { stage: string; patches: Milestone[] }

export function history(records: Historical[], label: string) {
  const groups: Milestone[] = []
  for (const record of records) {
    const item = { ...record, stage: label, patches: [] }
    if (record.id.endsWith('.0')) groups.push(item)
    else groups[groups.length - 1].patches.push(item)
  }
  return groups.reverse()
}

export function releaseNotes(en: boolean, shipping: boolean): Entry[] {
  const l = (ko: string, eng: string) => (en ? eng : ko)
  const launch: Entry = {
    id: '1.0.0',
    stage: shipping ? l('출시', 'Released') : l('출시 준비', 'In development'),
    title: 'No Majority, No Compromise',
    summary: l(
      'Hemicycle 첫 정식판 · 의회 운영과 현대 정치 시뮬레이션',
      'First release · Parliament and modern politics',
    ),
    lines: shipping
      ? [
          l(
            '- 정당과 의원 관리부터 선거, 입법과 표결, 내각 운영까지 한 게임에서 진행합니다.',
            '- Manage parties, elections, legislation, votes and government in a single game.',
          ),
        ]
      : [
          l('의회 운영과 편집', 'Parliament and editing'),
          l(
            '- 법안 발의부터 위원회 심사와 본회의 표결까지 진행 단계를 쉽게 파악하도록 화면을 개편합니다.',
            '- Follow bills from introduction through committee to a floor vote.',
          ),
          l(
            '- 시나리오의 외교와 목표를 연결하고 자동 검사, 시험 플레이 기록과 편집 잠금을 확장합니다.',
            '- Connect scenario diplomacy and objectives, and extend validation, test logs and editing restrictions.',
          ),
          l('현대 정치와 국가 운영', 'Modern politics and government'),
          l(
            '- 독재자도 군부와 집권당의 지지가 필요합니다. 법적 권한과 실질 장악력을 구분하고, 행정력과 정보 신뢰도가 계엄 집행과 정변에 미치는 영향을 반영합니다.',
            '- Even dictators depend on military and party support. Legal authority and effective control differ, and administrative capacity and information quality affect martial law and coups.',
          ),
          l(
            '- 한국을 포함한 각국 선거 자료와 연구를 바탕으로 정책·지지율·투표 사이의 관계를 검증합니다.',
            '- Test policy, approval and voting relationships against national data including South Korea.',
          ),
          l(
            '- 선택형 대전략에서 프로빈스 이동과 전선·보급을 시험합니다.',
            '- Test province movement, fronts and supply for optional grand strategy.',
          ),
          l('Steam 멀티플레이', 'Steam multiplayer'),
          l(
            '- 두 계정으로 로비·초대, 국가와 역할 선택, 정보 공개 범위, 공동 저장과 재접속을 확인합니다.',
            '- Test invitations, roles, visibility, shared saves and reconnects using two Steam accounts.',
          ),
          l(
            '- 턴제와 실시간 진행의 동기화, 대형 지도와 장기 플레이 성능, 기존 세이브 호환성을 검증합니다.',
            '- Check synchronisation, large maps, long sessions and save compatibility.',
          ),
        ],
  }
  function expansion(
    number: number,
    title: string,
    summary: string,
    free: string,
    early: string,
    exclusive: string,
    theme: string,
    branch: string[] = [],
  ): Entry {
    return {
      id: '1.' + number + '.0',
      title,
      summary,
      expansion: 'Expansion ' + number,
      stage: l('가제', 'Working title'),
      lines: [
        'Deluxe Pack I · Expansion ' + number,
        '- ' + summary,
        l('무료 업데이트', 'Free update'),
        '- ' + free,
        l('선제 콘텐츠', 'Early access'),
        '- ' + early,
        l(
          '- 구매자에게 먼저 제공하고 이후 본편에 무료로 추가합니다.',
          '- Owners get early access. This content will later be free for all players.',
        ),
        l('독점 콘텐츠', 'Exclusive content'),
        '- ' + exclusive,
        ...branch,
        l('무료 테마', 'Free theme'),
        '- ' + theme,
      ],
    }
  }
  function teaser(number: number, clue: string, summary: string): Entry {
    return {
      id: '1.' + number + '.0',
      title: 'Expansion ' + number + ' · ???',
      summary,
      clue,
      stage: l('미공개', 'Unrevealed'),
      lines: [],
    }
  }
  return [
    launch,
    expansion(
      1,
      l('광장의 시민들', 'Citizens of the Agora'),
      l(
        '고대 도시국가의 민회에서 누가 시민으로 인정받고 투표할지 결정하세요.',
        'Decide who can vote in the assembly of an ancient city-state.',
      ),
      l(
        '시민권과 투표 자격 조건을 따로 설정합니다.',
        'Set citizenship and voting eligibility separately.',
      ),
      l(
        '추첨으로 평의회를 구성하고 임기를 교대로 운영합니다.',
        'Select councillors by lot and rotate their terms.',
      ),
      l(
        '항구 도시의 시민권 분쟁을 다룬 캠페인과 고대 도시 지도',
        'A port-city citizenship campaign and an ancient city map',
      ),
      l('대리석과 청동', 'Marble and Bronze'),
    ),
    expansion(
      2,
      l('왕관과 헌장', 'Crown and Charter'),
      l(
        '중세 신분 의회에서 왕실의 전쟁 자금과 도시의 자치권을 놓고 협상하세요.',
        'Negotiate war funds and town charters in a medieval assembly.',
      ),
      l(
        '신분별 의석과 안건별 동의 요건을 설정합니다.',
        'Set seats by estate and consent rules by motion.',
      ),
      l(
        '과세 동의와 특권 보장을 한 협정에 묶습니다.',
        'Trade consent to taxation for guaranteed privileges.',
      ),
      l(
        '왕위 계승 위기 캠페인과 봉신 가문별 사건',
        'A succession crisis campaign and events for vassal houses',
      ),
      l('양피지와 봉랍', 'Parchment and Wax'),
    ),
    expansion(
      3,
      l('증기와 참정권', 'Steam and Suffrage'),
      l(
        '선거법을 개정하거나 증기 자동인형을 도입해 스팀펑크 시대를 여세요.',
        'Reform voting rights or introduce steam automatons to open a steampunk era.',
      ),
      l(
        '인구 변화에 맞춰 선거구별 의석을 재배분합니다.',
        'Reallocate seats as district populations change.',
      ),
      l(
        '노동조합과 고용주가 의회에 집단 청원을 제출합니다.',
        'Unions and employers petition parliament.',
      ),
      l(
        '산업도시 총파업 캠페인과 개혁 운동 사건',
        'A general strike campaign and reform movement events',
      ),
      l('활판과 황동', 'Ink and Brass'),
      [
        l('선택형 대체 역사 · 스팀펑크', 'Optional alternate history · Steampunk'),
        l(
          '- 증기 자동인형 특허를 승인하면 무인 방직기가 야간조를 대체합니다. 기존 산업화 경로에서는 선거법 개혁을 이어갑니다.',
          '- Approve a steam automaton patent to replace the night shift with automated looms, or keep pursuing electoral reform.',
        ),
        l(
          '- 시의원 3분의 1을 지명하는 조합에서 누가 표를 가져야 할까요? 생산량에 따라 공장주에게 표를 주거나, 시 예산으로 특허를 사들여 노동자의 투표권을 지키세요.',
          '- The guild appoints a third of the council. Give factory owners votes based on output or buy the patent with city funds to protect workers’ votes.',
        ),
      ],
    ),
    teaser(
      4,
      'M2 6h2V4h2V3h4v1h2v2h2v2H2zM0 8h16v1H0zM4 9h1v2h2v1H5v-1H4z',
      l('모든 전쟁을 끝내기 위한 전쟁.', 'The war to end all wars.'),
    ),
    teaser(
      5,
      'M1 3h4v1h1v1H5v1H3v1H1zM6 6h1v1h2V6h1v2H9v4H7V8H6zM11 3h4v4h-2V6h-2V5h-1V4h1z',
      l(
        '두 수도를 잇는 전화가 울린다.',
        'A hotline rings between two capitals.',
      ),
    ),
    teaser(
      6,
      'M7 0h2v2h1v2h1v5H5V4h1V2h1zM4 6h1v5H2V9h1V7h1zM11 6h1v1h1v2h1v2h-3zM7 10h2v2H7z',
      l(
        '지구 밖 첫 투표소는 어디에 세울까?',
        'Where will the first polling station beyond Earth open?',
      ),
    ),
  ]
}
