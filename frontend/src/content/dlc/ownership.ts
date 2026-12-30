// 소유권 확인. 화면은 OwnershipProvider만 안다. 상점에 묻고 마지막 답을 기억하는 일은
// 화면이 고칠 수 없도록 앱의 메인 프로세스가 한다 (electron/ownership.js).

export type OwnershipAnswer =
  /** lastCheck: 지금 상점에 연결할 수 없어 전에 확인한 기록으로 답함 */
  | { status: 'ok'; owned: string[]; lastCheck?: boolean }
  /** 상점에 연결할 수 없고 전에 확인한 기록도 없음 */
  | { status: 'offline' }
  /** 상점이 없는 실행 환경 (브라우저 · 개발 실행) */
  | { status: 'none' }
export type OwnershipProvider = {
  platform: string
  read(): Promise<OwnershipAnswer>
}

export const noStore: OwnershipProvider = {
  platform: 'none',
  read: async () => ({ status: 'none' }),
}

/** 테스트에서 소유 상태와 연결 상태를 바꿔 볼 때 쓴다. */
export function testOwnership(owned: string[] = []) {
  let answer: OwnershipAnswer | Error = { status: 'ok', owned }
  return {
    platform: 'test',
    async read() {
      if (answer instanceof Error) throw answer
      return answer
    },
    set(next: OwnershipAnswer | Error) {
      answer = next
    },
  } satisfies OwnershipProvider & {
    set(next: OwnershipAnswer | Error): void
  }
}
