// 화면이 부르는 일의 목록. Worker와 화면 쪽이 같은 표를 쓴다. 모든 일은 새 세계를 돌려주고 받은 세계를 바꾸지 않는다
import { fromHemimap, toHemimap, type ExportOptions } from './export'
import { colorsInto, inspect, take, type Input, type IntakeOptions } from './files'
import { generate, generateAll, type Stage } from './generators'
import { connect, type Columns } from './intake'
import { openWorld, packWorld } from './project'
import { absorbTiny, classify, merge, separate, setKind, settle, tidyBorders, toGrid, type SeaRule } from './provinces'
import { fail, type Kind, type Report, type World } from './types'
import { validate } from './validate'

export type Done = { world?: World } & Record<string, unknown>
const need = (W: World | null): World => W ?? fail('needWorld')
type Args = Record<string, unknown>
export const OPS: Record<string, (W: World | null, a: Args, report: Report) => Done | Promise<Done>> = {
  inspect: async (_, a, r) => ({ seen: await inspect(a.files as Input[], r) }),
  take: async (W, a, r) => ({ ...(await take(W, a.files as Input[], a.options as IntakeOptions, r)) }),
  colors: async (W, a, r) => ({ ...(await colorsInto(need(W), a.files as Input[], a.options as never, r)) }),
  sea: (W, a) => ({ world: classify(need(W), null, a.rule as SeaRule) }),
  generate: (W, a, r) => ({ world: generate(a.id as string, need(W), (a.options ?? {}) as Args, r) }),
  all: (W, a, r) => ({ world: generateAll(need(W), (a.options ?? {}) as Partial<Record<Stage, Args>>, r) }),
  columns: (W, a) => ({ world: connect(need(W), a.columns as Columns) }),
  grid: (W) => ({ world: toGrid(need(W)) }),
  merge: (W, a) => ({ world: merge(need(W), a.keys as string[], a.into as string) }),
  separate: (W, a) => ({ ...separate(need(W), a.keys as string[], a.smallest as number | undefined) }),
  tiny: (W, a) => ({ ...absorbTiny(need(W), a.below as number) }),
  tidy: (W) => ({ world: tidyBorders(need(W)) }),
  settle: (W) => ({ world: settle(need(W)) }),
  kind: (W, a) => ({ world: setKind(need(W), a.keys as string[], a.kind as Kind) }),
  check: (W) => ({ issues: validate(need(W)) }),
  map: (W, a) => ({ map: toHemimap(need(W), a as ExportOptions) }),
  open: async (_, a) => ({ world: await openWorld(a.file) }),
  fromMap: (_, a) => ({ ...fromHemimap(a.map, a.seed as number, a.size as number | undefined) }),
  pack: async (W) => ({ file: await packWorld(need(W)) }),
}
export const runOp = async (op: string, W: World | null, a: Args, report: Report): Promise<Done> => (Object.hasOwn(OPS, op) ? OPS[op](W, a, report) : fail('unknownOp', { op }))
