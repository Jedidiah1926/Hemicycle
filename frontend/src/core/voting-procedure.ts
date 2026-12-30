// Scenario sensitivity, not empirical fraud rates. No election or RNG inputs.
export const procedures = ['early', 'machine', 'opaque', 'mail'] as const
type Method = (typeof procedures)[number]
type Flag = Method | `${Method}Check`
export type Procedure = Partial<Record<Flag, boolean>>
export function votingPerception(input?: Procedure | null) {
  const settings: Procedure = {}
  const factors = procedures.map((method) => {
    const check = `${method}Check` as const
    const used = (settings[method] = input?.[method] === true)
    const verified = (settings[check] = input?.[check] === true)
    return { method, verified, points: used && !verified ? 10 : 0 }
  })
  return { settings, factors, score: factors.reduce((n, f) => n + f.points, 0) }
}
export type Perception = ReturnType<typeof votingPerception> & {
  ballotId?:string
  voided?:boolean
  commission?: {trust:number;independence:number}
  incident?: { kind: 'roll' | 'shortage'; loss: number }
}
