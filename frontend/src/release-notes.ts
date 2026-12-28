export type Entry = {
  id: string
  title: string
  summary: string
  lines: string[]
  stage: string
  date?: string
}
export type Legacy = { title: string; desc: string; summary?: string[] }

export function history(cards: Legacy[], label: string): Entry[] {
  return cards
    .map((card) => {
      const [id, ...rest] = card.title.split(/\s+-\s+/)
      const [date, ...lines] = card.desc
        .split(/<br\s*\/?>/i)
        .map((s) => s.trim())
        .filter(Boolean)
      return {
        id,
        title: rest.join(' – ') || card.title,
        stage: label,
        date: date.includes('X') ? '' : date,
        summary: (card.summary?.[0] || lines[0] || '')
          .replace(/^- /, '')
          .replace(/<\/?a\b[^>]*>/g, ''),
        lines,
      }
    })
    .reverse()
    .sort((a, b) => b.date.localeCompare(a.date))
}

export function releaseNotes(en: boolean, target: string) {
  const l = (ko: string, eng: string) => (en ? eng : ko)
  const now = l('진행 중', 'In progress'),
    planned = l('예정', 'Planned'),
    goal = l('출시 목표', 'Launch target')
  const plans: Entry[] = [
    {
      id: '01',
      stage: now,
      title: l('의회 운영 화면 개편', 'Parliament interface'),
      summary: l(
        '정당과 의원 편집에 이어 입법·표결 화면을 다듬습니다.',
        'From party and member editing to bills and votes.',
      ),
      lines: [
        l('정당과 의원', 'Parties and members'),
        l(
          '- 정당 기본 정보와 의석 배분, 의원 이적을 편집하는 흐름을 정리합니다.',
          '- Streamline party details, seat allocation and member transfers.',
        ),
        l(
          '- 긴 명단에서 필터와 스크롤 위치를 유지하고 키보드로 편집할 수 있게 합니다.',
          '- Preserve filters and scroll position and support keyboard editing.',
        ),
        l('다음 작업', 'Next steps'),
        l(
          '- 법안 발의부터 위원회 심사, 본회의 표결까지 진행 단계를 한눈에 보여줍니다.',
          '- Show each bill’s progress from introduction through committee and plenary vote.',
        ),
      ],
    },
    {
      id: '02',
      stage: planned,
      title: l('현대 정치와 국가 운영', 'Modern politics and government'),
      summary: l(
        '한국을 비롯한 여러 나라의 선거와 경제 변화를 실제 자료와 비교합니다.',
        'Compare simulated elections and economic changes with historical data.',
      ),
      lines: [
        l(
          '- 국가별 선거 자료와 연구를 바탕으로 정책, 지지율, 투표 결과의 관계를 검증합니다.',
          '- Compare policies, approval and votes with national election data and research.',
        ),
        l(
          '- 관찰된 상관관계와 인과 근거를 구분해 시뮬레이션 가중치를 조정합니다.',
          '- Distinguish correlations from causal evidence when calibrating the simulation.',
        ),
        l(
          '- 선택형 대전략에서는 프로빈스 이동, 전선과 보급 규칙을 시험합니다.',
          '- Test province movement, fronts and supply for optional grand strategy.',
        ),
      ],
    },
    {
      id: '03',
      stage: planned,
      title: l('Steam 멀티플레이', 'Steam multiplayer'),
      summary: l(
        '친구 초대부터 공동 저장과 재접속까지 두 계정으로 검증합니다.',
        'Test invitations, shared saves and reconnects with two Steam accounts.',
      ),
      lines: [
        l(
          '- 로비에서 국가와 역할을 선택하고 공개 정보와 비공개 정보를 구분합니다.',
          '- Choose countries and roles in a lobby and separate public and private information.',
        ),
        l(
          '- 턴제와 실시간 진행에서 배속, 일시정지와 동기화를 확인합니다.',
          '- Check speed, pause and synchronisation in turn-based and real-time play.',
        ),
        l(
          '- 연결이 끊겨도 같은 진행 시점으로 돌아올 수 있는지 시험합니다.',
          '- Verify that players can resume the same session after disconnecting.',
        ),
      ],
    },
    {
      id: '04',
      stage: goal,
      title: l(
        'Hemicycle ' + target + ' 정식 출시',
        'Hemicycle ' + target + ' launch',
      ),
      summary: l(
        '저장 호환성, 장기 플레이 성능, 시나리오와 모드를 최종 점검합니다.',
        'Verify save compatibility, long sessions, scenarios and mods.',
      ),
      lines: [
        l(
          '- 기존 저장 파일을 불러와 진행한 뒤 다시 저장하고 복원하는 과정을 검증합니다.',
          '- Verify loading, playing, saving and restoring previous saves.',
        ),
        l(
          '- 대형 지도와 장기 플레이 환경에서 성능과 안정성을 확인합니다.',
          '- Check performance and stability on large maps and in long sessions.',
        ),
        l(
          '- 출시일은 검증을 마친 뒤 안내합니다.',
          '- The release date will be announced after testing.',
        ),
      ],
    },
  ]
  const updates: Entry[] = [
    {
      id: 'UI',
      stage: l('개선', 'Improvement'),
      title: l('정당과 의원 편집', 'Party and member editing'),
      summary: l(
        '의석 조정, 의원 검색과 이적을 같은 흐름으로 정리했습니다.',
        'Edit seats, filter members and manage transfers.',
      ),
      lines: [
        l(
          '- 의석 수를 입력하면 상한과 플레이 제한을 적용한 실제 값이 표시됩니다.',
          '- Seat inputs reflect the actual allocation after caps and play restrictions.',
        ),
        l(
          '- 지역구와 비례대표 의원을 정당과 이념으로 필터링할 수 있습니다.',
          '- Filter district and list members by party and ideology.',
        ),
        l(
          '- 같은 의원 목록을 다시 그릴 때 펼친 카드 수와 스크롤 위치를 유지합니다.',
          '- Retain the number of loaded cards and scroll position on refresh.',
        ),
      ],
    },
    {
      id: 'SAVE',
      stage: l('개선', 'Improvement'),
      title: l('세이브 관리', 'Save management'),
      summary: l(
        '탭과 목록에서 이름을 고치고, 검색과 즐겨찾기로 저장 파일을 찾습니다.',
        'Rename saves and find them with search and favourites.',
      ),
      lines: [
        l(
          '- 탭에서 이름을 두 번 눌러 편집하고 Enter로 확정하거나 Esc로 취소합니다.',
          '- Double-click a tab name to edit. Press Enter to confirm or Esc to cancel.',
        ),
        l(
          '- 즐겨찾기는 최근 저장 시각 순으로 목록 위에 표시됩니다.',
          '- Favourites appear first, ordered by last save time.',
        ),
      ],
    },
    {
      id: 'SIM',
      stage: l('조정', 'Balance'),
      title: l('혁명 이후 경제 체제', 'Economic transitions'),
      summary: l(
        '혁명 직후에는 혼합경제를 거치도록 조정했습니다.',
        'Revolutions now lead into a mixed economic system.',
      ),
      lines: [
        l(
          '- 공산혁명은 혼합(계획), 민주혁명은 혼합(시장) 체제로 이행합니다.',
          '- Communist revolutions move toward a planned mixed economy, democratic ones toward a market-oriented mixed economy.',
        ),
      ],
    },
    {
      id: 'FIX',
      stage: l('버그 수정', 'Fix'),
      title: l('저장 파일 간 기록 분리', 'Separate save histories'),
      summary: l(
        '다른 저장 파일을 열 때 이전 게임의 재생 기록을 비웁니다.',
        'Opening a different save clears the previous replay history.',
      ),
      lines: [
        l(
          '- 로컬 체크포인트가 이전 게임의 상태를 덮어쓰는 일을 막았습니다.',
          '- Prevented stale checkpoints from being restored into another game.',
        ),
      ],
    },
  ]
  return { plans, updates }
}
