export type Entry = {
  id: string
  title: string
  summary: string
  lines: string[]
  stage: string
  date?: string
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
  const proposed = l('잠정안', 'Proposed')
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
  const stability: Entry = {
    id: '1.0.1',
    stage: proposed,
    title: l('출시 후 안정화', 'Post-launch fixes'),
    summary: l(
      '출시 직후 접수된 오류와 성능 문제를 우선 점검합니다.',
      'Review bugs and performance reports from the launch build.',
    ),
    lines: [
      l(
        '- 진행을 막는 오류와 저장·불러오기 문제를 먼저 확인합니다.',
        '- Prioritise progress blockers and save issues.',
      ),
      l(
        '- 밸런스 조정과 오류 수정은 변경 유형을 구분해 안내합니다.',
        '- Distinguish balance changes from bug fixes in patch notes.',
      ),
    ],
  }
  function pack(start: number): Entry {
    const end = start + 2,
      deluxe = 'Deluxe Pack ' + (start === 1 ? 'I' : 'II')
    return {
      id: '1.' + start + '.0',
      stage: proposed,
      title: l(
        '확장팩 ' + start + '~' + end + '과 무료 업데이트',
        'Expansions ' + start + '–' + end + ' and free updates',
      ),
      summary: l(
        '1.' +
          start +
          '부터 1.' +
          end +
          '까지 확장팩 세 편과 ' +
          deluxe +
          ' 구성을 검토합니다.',
        'Versions 1.' +
          start +
          '–1.' +
          end +
          ' · Three expansions and ' +
          deluxe +
          '.',
      ),
      lines: [
        l(
          '- 핵심 시스템 일부는 본편 무료 업데이트로 제공합니다.',
          '- Introduce selected core systems in free updates.',
        ),
        l(
          '- 선제 콘텐츠는 일정 기간 후 무료로 전환하고 독점 콘텐츠는 별도 표시합니다.',
          '- Timed content becomes free later. Exclusive content is labelled separately.',
        ),
        l(
          '- 각 시대에 맞는 무료 테마를 확장팩과 함께 제공할 계획입니다.',
          '- Release free period themes alongside expansions.',
        ),
        l(
          '- 확장팩 출시 순서와 버전은 개발 상황에 따라 달라질 수 있습니다.',
          '- Expansion order and version numbers may change.',
        ),
      ],
    }
  }
  return [
    launch,
    stability,
    pack(1),
    pack(4),
    {
      id: '1.7.0',
      stage: l('검토 중', 'Under review'),
      title: l('추가 기능과 확장팩', 'Further features and expansions'),
      summary: l(
        '여섯 번째 확장팩 이후에는 플레이어 의견을 바탕으로 방향을 정합니다.',
        'Player feedback will guide development after the sixth expansion.',
      ),
      lines: [
        l(
          '- 새 기능과 기존 시스템 개선 수요를 비교해 다음 업데이트의 범위를 결정합니다.',
          '- Compare requests for new features with improvements to existing systems.',
        ),
      ],
    },
  ]
}
