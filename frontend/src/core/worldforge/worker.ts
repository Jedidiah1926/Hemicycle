// 묶음(js/world-forge.js)의 시작점. 같은 코드가 화면과 Worker에서 돈다.
// 화면은 client.ts로 일을 보내고, 취소는 Worker를 끝내는 것으로 한다 — 반쯤 된 결과가 남지 않는다.
import { runOp } from './ops'
import { GRIDS } from './project'
import { ForgeError, type World } from './types'
export * from './index'

export interface Job { op: string; args: Record<string, unknown>; world: World | null }
export type Reply = { type: 'progress'; done: number; stage: string } | { type: 'done'; value: Record<string, unknown>; same: string[] } | { type: 'error'; code: string; values: Record<string, string | number>; text: string }
export function serve(port: { onmessage: ((e: MessageEvent<Job>) => void) | null; postMessage(m: Reply, t?: Transferable[]): void }) {
  port.onmessage = async (e) => {
    const { op, args, world } = e.data
    let last = 0
    try {
      const value = await runOp(op, world, args, (done, stage = '') => { const now = Date.now(); if (now - last > 80) { last = now; port.postMessage({ type: 'progress', done: Math.max(0, Math.min(1, done)), stage }) } })
      // 바뀌지 않은 격자는 돌려보내지 않는다. 화면이 가진 것을 그대로 써서 되돌리기 기록이 메모리를 덜 쓴다
      const same: string[] = [], move: Transferable[] = [], out = { ...value }
      if (value.world) { const w = { ...value.world as World }; for (const g of GRIDS) if (world && w[g] === world[g]) { same.push(g); (w as Record<string, unknown>)[g] = null } else move.push(w[g].buffer as ArrayBuffer); if (world && w.base && w.base === world.base) { same.push('base'); w.base = null } if (world && w.vector && w.vector === world.vector) { same.push('vector'); w.vector = null } out.world = w }
      const thumb = (value.seen as { thumb?: { rgba: Uint8ClampedArray<ArrayBuffer> } } | undefined)?.thumb; if (thumb) move.push(thumb.rgba.buffer)
      port.postMessage({ type: 'done', value: out, same }, [...new Set(move)])
    } catch (err) {
      port.postMessage(err instanceof ForgeError ? { type: 'error', code: err.code, values: err.values, text: '' } : { type: 'error', code: err instanceof RangeError && /alloc|length|size/i.test(err.message) ? 'memory' : 'broken', values: {}, text: String((err as Error)?.message ?? err) })
    }
  }
}
