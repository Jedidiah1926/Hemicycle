// 소유권 확인. 게임은 OwnershipProvider만 알고, 상점 SDK는 클라이언트를 넘겨받아 쓴다.
// 이 저장소에는 실제 Steam · STOVE 호출이 없다.

export type OwnershipAnswer =
  | { status: 'ok'; owned: string[] }
  /** 상점에 연결할 수 없음. 전에 확인한 기록을 쓴다. */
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

/** 게임의 DLC id와 상점 상품 번호의 짝 */
export type ProductIds<T> = Readonly<Record<string, T>>

export type SteamClient = {
  isDlcInstalled(appId: number): boolean | Promise<boolean>
}
export function steamOwnership(
  client: SteamClient,
  products: ProductIds<number>,
): OwnershipProvider {
  return {
    platform: 'steam',
    async read() {
      const owned = await Promise.all(
        Object.entries(products).map(async ([id, appId]) =>
          (await client.isDlcInstalled(appId)) ? id : null,
        ),
      )
      return { status: 'ok', owned: owned.filter((id) => id !== null) }
    },
  }
}

export type StoveClient = {
  isOnline(): boolean
  ownedProducts(): Promise<string[]>
}
export function stoveOwnership(
  client: StoveClient,
  products: ProductIds<string>,
): OwnershipProvider {
  return {
    platform: 'stove',
    async read() {
      if (!client.isOnline()) return { status: 'offline' }
      const has = new Set(await client.ownedProducts())
      return {
        status: 'ok',
        owned: Object.keys(products).filter((id) => has.has(products[id])),
      }
    },
  }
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
