// Stocks are remaining contributions to the GDP level, in percentage points.
// Two serial exponential stages have an exact solution even for annual turns.
type Stock = [number, number]
export type PolicyMemory = {
  spending: Stock
  taxation: Stock
  rate: number
  taxBase: number
}

function release(
  stock: Stock | undefined,
  impulse: number,
  years: number,
  meanMonths: number,
) {
  const [start, pending] = stock ?? [0, 0]
  const first = start + impulse
  const t = (years * 24) / meanMonths
  const survival = Math.exp(-t)
  const next: Stock = [first * survival, (pending + first * t) * survival]
  return { next, realized: first + pending - next[0] - next[1] }
}

export function policyStep(
  previous: PolicyMemory | undefined,
  years: number,
  spendingChange: number,
  taxBase: number,
  confidence: number,
  rateTarget: number,
  gain = 1,
) {
  // Design bounds, not cross-country causal estimates. See docs/evidence/POLICY.md.
  const multiplier = gain * (0.7 + 0.002 * Math.max(0, Math.min(100, confidence)))
  const spend = release(
    previous?.spending,
    spendingChange * multiplier,
    years,
    6,
  )
  const tax = release(
    previous?.taxation,
    ((previous?.taxBase ?? taxBase) - taxBase) * 0.8,
    years,
    12,
  )
  // Integrate a persistent annual demand rate. The interest bill itself is immediate.
  const gap = (previous?.rate ?? 0) - rateTarget
  const decay = Math.exp(-years / 0.75)
  const monetary = rateTarget * years + gap * 0.75 * (1 - decay)
  const state: PolicyMemory = {
    spending: spend.next,
    taxation: tax.next,
    taxBase,
    rate: rateTarget + gap * decay,
  }
  return { state, fiscal: spend.realized + tax.realized, monetary }
}
