// 웹 버전의 세이브 자동 백업 — 덮어쓰기 직전의 내용을 IndexedDB에 따로 둔다 (localStorage 한도 약 5MB를 쓰지 않게).
// 데스크톱 앱은 세이브 폴더 안 backup/에 둔다 (electron/saves.js).
import { SAVE_SCHEMA } from './core/save-guard'

export const BACKUP_GAP_MS = 10 * 60 * 1000
export const BACKUP_KEEP_OPTIONS = [0, 1, 3, 5, 10]
export const BACKUP_KEEP_DEFAULT = 3

export interface BackupInfo {
  id: string
  at: number
  kind: 'auto' | 'upgrade'
}
interface Row extends BackupInfo {
  owner: string
  packed: boolean
  text: string
}
interface Zip {
  zipText(text: string): Promise<string>
  unzipText(text: string): string
}

/** 지금 덮어쓰기 전에 백업할 때인가 — 이 화면에서 처음이거나, 마지막 백업에서 충분히 지났을 때 */
export const backupDue = (last: number | undefined, now: number, force = false) =>
  force || last === undefined || now - last >= BACKUP_GAP_MS

/** 이 세이브가 지금 형식이 아닌가 — 형식을 바꿔 덮기 전의 원본은 따로 남긴다 */
export const otherSchema = (json: string) => !new RegExp(`"schema":${SAVE_SCHEMA}[,}]`).test(json.slice(0, 400))

// 같은 밀리초에 저장된 백업은 생성 순번으로 구분한다.
const sequenceOf = (id: string) => Number(id.match(/-(\d+)$/)?.[1] ?? 0)
const newestFirst = (a: BackupInfo, b: BackupInfo) => b.at - a.at || sequenceOf(b.id) - sequenceOf(a.id)

/** 지울 백업 id — 보통 백업은 최근 keep개만, 형식 변환 전 원본(upgrade)은 지우지 않는다 */
export const pruneList = (list: BackupInfo[], keep: number) =>
  list
    .filter((b) => b.kind === 'auto')
    .sort(newestFirst)
    .slice(Math.max(0, keep))
    .map((b) => b.id)

const zip = () => (globalThis as unknown as { HemiSlotStore?: Zip }).HemiSlotStore
let opening: Promise<IDBDatabase> | null = null
function db() {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('hemicycleBackups', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('b', { keyPath: 'id' }).createIndex('owner', 'owner')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => {
      opening = null
      reject(req.error)
    }
  })
  return opening
}
async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const tx = (await db()).transaction('b', mode)
  return new Promise<T>((resolve, reject) => {
    const req = work(tx.objectStore('b'))
    tx.oncomplete = () => resolve(req.result)
    tx.onerror = tx.onabort = () => reject(tx.error)
  })
}
const rowsOf = (owner: string) => run<Row[]>('readonly', (s) => s.index('owner').getAll(owner))

const taken = new Map<string, number>() // 세이브 → 이 화면에서 마지막으로 백업한 시각
let queue: Promise<unknown> = Promise.resolve()
let sequence = 0

export const webBackups = {
  /** 덮어쓰기 직전의 내용을 백업한다. 저장을 기다리게 하지 않는다. 돌려주는 약속은 백업이 끝났는지 (실패해도 저장은 계속) */
  capture(owner: string, previous: string | null, keep: number, force = false): Promise<boolean> {
    if (!previous || typeof indexedDB === 'undefined') return Promise.resolve(false)
    const upgrade = otherSchema(previous)
    const now = Date.now()
    if (!upgrade && (keep <= 0 || !backupDue(taken.get(owner), now, force))) return Promise.resolve(false)
    const before = taken.get(owner)
    taken.set(owner, now)
    const job = queue.then(async () => {
      try {
        const have = await rowsOf(owner)
        // 형식 변환 전 원본은 세이브마다 한 번만
        const kind = upgrade && !have.some((r) => r.kind === 'upgrade') ? 'upgrade' : 'auto'
        if (kind === 'auto' && keep <= 0) return false
        let text = previous
        let packed = false
        const z = zip()
        if (z && typeof CompressionStream === 'function') {
          text = await z.zipText(previous)
          packed = true
        }
        const id = `${owner}|${now}-${sequence++}`
        await run('readwrite', (s) => s.put({ id, owner, at: now, kind, packed, text } satisfies Row))
        for (const old of pruneList([...have, { id, at: now, kind }], keep)) await run('readwrite', (s) => s.delete(old))
        return true
      } catch (error) {
        console.warn('[세이브 백업] 실패:', error)
        if (before === undefined) taken.delete(owner)
        else taken.set(owner, before)
        return false
      }
    })
    queue = job
    return job
  },
  /** 새것부터 */
  async list(owner: string): Promise<BackupInfo[]> {
    await queue
    return (await rowsOf(owner)).map(({ id, at, kind }) => ({ id, at, kind })).sort(newestFirst)
  },
  async read(id: string): Promise<string | null> {
    await queue
    const row = await run<Row | undefined>('readonly', (s) => s.get(id))
    if (!row) return null
    return row.packed ? (zip()?.unzipText(row.text) ?? null) : row.text
  },
}
