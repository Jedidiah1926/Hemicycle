// 자동 생성 단계의 등록표. 확장팩(고급 판타지 지형 등)은 registerGenerator로 단계를 더한다.
// 기본 게임의 생성기에는 requires가 없다. requires가 있는 생성기는 화면이 HemiDlc로 소유를 확인한 뒤에만 보여 준다.
import { makeClimate, makeGround, makeRivers } from './climate'
import { makeAdmin, makePeople, partition } from './society'
import { makeRelief } from './terrain'
import { fail, type Report, type World } from './types'

export const STAGES = ['relief', 'climate', 'rivers', 'ground', 'provinces', 'admin', 'people'] as const
export type Stage = (typeof STAGES)[number]
export interface Generator {
  id: string
  stage: Stage
  /** 같은 세계와 씨앗, 설정이면 늘 같은 결과를 새 세계로 돌려준다. 불러왔거나 고친 값은 바꾸지 않는다 */
  run(world: World, options: Record<string, unknown>, report: Report): World
  /** 이 생성기를 쓸 수 있는 DLC의 ID. 없으면 기본 기능 */
  requires?: string
  names?: Record<string, string>
}
const all = new Map<string, Generator>()
export function registerGenerator(g: Generator) {
  if (!/^[\w.-]{1,64}$/.test(g?.id) || !STAGES.includes(g.stage) || typeof g.run !== 'function' || all.has(g.id)) fail('badGenerator', { id: String(g?.id) })
  all.set(g.id, g)
}
export const generators = (stage?: Stage) => [...all.values()].filter((g) => !stage || g.stage === stage).map(({ run: _, ...g }) => g)
export function generate(id: string, W: World, o: Record<string, unknown>, report: Report): World {
  const g = all.get(id)
  if (!g) return fail('unknownGenerator', { id })
  return g.run(typeof o.seed === 'number' ? { ...W, seed: o.seed } : W, o, report)
}
for (const [id, stage, run] of [
  ['relief', 'relief', makeRelief], ['climate', 'climate', makeClimate], ['rivers', 'rivers', makeRivers], ['ground', 'ground', makeGround], ['provinces', 'provinces', partition], ['admin', 'admin', makeAdmin], ['people', 'people', makePeople],
] as [string, Stage, Generator['run']][]) registerGenerator({ id, stage, run })
/** 빈 세계를 처음부터 끝까지. 설정은 단계마다 나눠 받는다 */
export function generateAll(W: World, o: Partial<Record<Stage, Record<string, unknown>>>, report: Report): World {
  const order: Stage[] = W.origin.label === 'imported' || W.origin.label === 'edited' ? ['relief', 'climate', 'rivers', 'ground', 'admin', 'people'] : ['relief', 'climate', 'rivers', 'ground', 'provinces', 'ground', 'admin', 'people']
  order.forEach((s, i) => { W = generate(String(o[s]?.generator ?? s), W, o[s] ?? {}, (d, stage) => report((i + d) / order.length, stage ?? s)) })
  return W
}
