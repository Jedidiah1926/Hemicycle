// 모드를 어디서 가져오는지. 게임은 이 모양만 알고 Steam이나 파일 시스템을 직접 부르지 않는다.

/** 모드 하나. data는 JSON 값이며 실행할 코드를 담을 수 없다. */
export type ModPackage = {
  source: string
  data: unknown
  /** hemicycle-item.json의 내용 */
  item?: unknown
  title?: string
  folder?: string
  itemId?: string
}
export type ModSource = { id: string; list(): ModPackage[] }

/**
 * 창작마당 연결 지점. 플랫폼 SDK를 부르는 코드는 앱(Electron) 쪽에서 이 모양으로 구현한다.
 * installed()는 이미 내려받은 구독 항목만 돌려주고, 게임은 다운로드나 업로드를 시키지 않는다.
 */
export type WorkshopAdapter = {
  platform: string
  available(): boolean
  installed(): Omit<ModPackage, 'source'>[]
}

export const noWorkshop: WorkshopAdapter = {
  platform: 'none',
  available: () => false,
  installed: () => [],
}

export const workshopSource = (adapter: WorkshopAdapter): ModSource => ({
  id: 'workshop',
  list: () =>
    adapter.available()
      ? adapter.installed().map((p) => ({ ...p, source: 'workshop' }))
      : [],
})

/** 한 곳을 읽지 못해도 다른 곳의 모드는 그대로 불러온다. */
export function collectMods(sources: readonly ModSource[]) {
  const packages: ModPackage[] = []
  const failed: { source: string; message: string }[] = []
  for (const source of sources) {
    try {
      packages.push(...source.list().filter((p) => p && typeof p === 'object'))
    } catch (e) {
      failed.push({
        source: source.id,
        message: e instanceof Error ? e.message : String(e),
      })
    }
  }
  return { packages, failed }
}

/** 파일로 불러온 모드를 두는 자리. 게임의 모드 화면과 시대 메이커가 함께 쓴다 */
export const IMPORTED_KEY = 'hemicycleScriptMods'
/** 같은 id의 모드가 있으면 바꾸고 없으면 더한다 */
export const withImported = <T extends { data?: unknown }>(list: unknown, data: { id?: unknown }, now: number) => [
  ...(Array.isArray(list) ? (list as T[]) : []).filter((m) => m && (m.data as { id?: unknown } | undefined)?.id !== data.id),
  { data, importedAt: now },
]
