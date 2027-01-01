// 무거운 계산을 맡는 쪽. 보통은 일꾼(worker)에서 돌고, 일꾼을 만들 수 없으면 화면 쪽에서 같은 코드가 돈다.
import type { Shape } from '../core/geography/types'
import { buildMesh, readRings, transfers, type Mesh } from './mesh'
import { createPainter, emptyFacets, type Scene } from './painter'
import { fromProvinces, type Height } from './relief'
import type { Style } from './style'

export interface Want { key: string; scale: number; x: number; y: number }
export type Ask =
  | { t: 'map'; id: number; shapes: Shape[]; viewBox: number[]; full: boolean }
  | { t: 'style'; style: Style; facets: Uint16Array | null }
  | { t: 'elevation'; id: number; values: Float32Array | null; height: Height | null; longest: number }
  | { t: 'image'; bitmap: ImageBitmap | null; box: [number, number, number, number] }
  | { t: 'want'; id: number; revision: number; size: number; ratio: number; tiles: Want[] }
export type Answer =
  | { t: 'mesh'; id: number; mesh: Mesh; ms: number }
  | { t: 'height'; id: number; height: Height | null }
  | { t: 'tile'; id: number; revision: number; key: string; bitmap: ImageBitmap; ms: number }
  | { t: 'error'; message: string }
export function createServer(post: (a: Answer, move?: Transferable[]) => void) {
  const scene: Scene = { mesh: null, style: null, facets: emptyFacets(0), height: null, image: null }, painter = createPainter(scene)
  let queue: Extract<Ask, { t: 'want' }> | null = null, running = false, board: OffscreenCanvas | null = null
  // 한 칸을 그릴 때마다 쉬어서, 그사이 온 새 요청이 오래된 요청을 대신하게 한다
  const channel = new MessageChannel()
  channel.port1.onmessage = () => {
    const q = queue, w = q?.tiles.shift()
    if (!q || !w) { running = false; return }
    try {
      const from = performance.now()
      if (board?.width !== q.size) board = new OffscreenCanvas(q.size, q.size)
      painter.paint(board.getContext('2d')!, w.scale, w.x, w.y, q.size, q.size, q.ratio)
      const bitmap = board.transferToImageBitmap()
      post({ t: 'tile', id: q.id, revision: q.revision, key: w.key, bitmap, ms: performance.now() - from }, [bitmap])
    } catch (e) { post({ t: 'error', message: String((e as Error)?.stack || e) }) }
    channel.port2.postMessage(0)
  }
  const handle = (m: Ask) => {
    if (m.t === 'map') {
      queue = null; painter.clear(); scene.height = null
      const from = performance.now(), mesh = buildMesh(m.shapes, m.viewBox, readRings(m.shapes, [m.viewBox[0], m.viewBox[1]]))
      scene.mesh = mesh; scene.style = null; scene.facets = emptyFacets(mesh.count)
      if (m.full) {
        // 면과 선은 그리는 쪽이 갖고, 여기에는 고도 면을 만들 고리만 남긴다
        const last = mesh.levels[mesh.levels.length - 1], none = new Float32Array(0), zero = new Uint32Array(0)
        scene.mesh = { ...mesh, sites: mesh.sites.slice(), near: zero, cellBox: none, levels: [{ ...last, pos: none, prov: zero, index: zero, seg: none, pair: zero, cells: zero, ringStart: last.ringStart.slice(), ringOf: last.ringOf.slice(), ringPos: last.ringPos.slice() }] }
        post({ t: 'mesh', id: m.id, mesh, ms: performance.now() - from }, [...new Set(transfers(mesh))] as Transferable[])
      } else {
        const l = mesh.levels[0], none = new Float32Array(0), zero = new Uint32Array(0)
        post({ t: 'mesh', id: m.id, mesh: { ...mesh, cellBox: none, levels: [{ ...l, pos: none, prov: zero, index: zero, seg: none, pair: zero, cells: zero }] }, ms: performance.now() - from })
      }
    } else if (m.t === 'style') { scene.style = m.style; if (m.facets) scene.facets = m.facets }
    else if (m.t === 'elevation') {
      scene.height = m.height ?? (m.values && scene.mesh ? fromProvinces(scene.mesh, m.values, m.longest) : null)
      post({ t: 'height', id: m.id, height: scene.height })
    } else if (m.t === 'image') { scene.image?.bitmap.close(); scene.image = m.bitmap ? { bitmap: m.bitmap, box: m.box } : null }
    else { queue = { ...m, tiles: [...m.tiles] }; if (!running) { running = true; channel.port2.postMessage(0) } }
  }
  return {
    handle: (m: Ask) => { try { handle(m) } catch (e) { post({ t: 'error', message: String((e as Error)?.stack || e) }) } },
    close() { queue = null; channel.port1.close(); channel.port2.close(); scene.image?.bitmap.close(); scene.mesh = scene.height = scene.image = null; painter.clear() },
  }
}
