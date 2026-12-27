export type Method = 'cutoff' | 'trial' | 'survey'
type Row = { block: number; group: number; events: number; total: number }
export interface Estimate {
  effect: number
  se: number | null
  units: number
  sample: number
}
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0)
const mean = (v: number[]) => sum(v) / v.length
const rate = (r: Row) => (100 * r.events) / r.total

export function parse(csv: string): Row[] {
  const [header, ...lines] = csv.trim().split(/\r?\n/)
  if (
    header !== 'block,group,events,total' ||
    !lines.length ||
    lines.length > 50000
  )
    throw Error(
      '첫 행은 block,group,events,total 형식이고 자료는 1~50,000행이어야 합니다.',
    )
  return lines.map((line, i) => {
    const cols = line.split(',').map((x) => x.trim())
    const [block, group, events, total] = cols.map(Number)
    if (
      cols.length !== 4 ||
      cols.some(
        (x) => !/^[-]?\d+$/.test(x) || !Number.isSafeInteger(Number(x)),
      ) ||
      ![0, 1].includes(group) ||
      events < 0 ||
      total <= 0 ||
      events > total
    )
      throw Error(
        `${i + 2}행의 정수, 집단(0·1), 발생 수와 전체 수를 확인하세요.`,
      )
    return { block, group, events, total }
  })
}

// Local linear probability fit at x=0. Each distance is a cluster.
// Triangular kernel times cell count. CR1 corrects the intercept variance.
function side(rows: Row[], width: number) {
  const n = rows.length
  if (n < 10)
    throw Error('경계 양쪽에 각각 10개 이상의 서로 다른 거리 값이 필요합니다.')
  const w = rows.map((r) => r.total * (1 - Math.abs(r.block) / width))
  const sw = sum(w)
  const x = sum(rows.map((r, i) => w[i] * r.block)) / sw
  const y = sum(rows.map((r, i) => w[i] * rate(r))) / sw
  const xx = sum(rows.map((r, i) => w[i] * (r.block - x) ** 2))
  const slope =
    sum(rows.map((r, i) => w[i] * (r.block - x) * (rate(r) - y))) / xx
  const intercept = y - slope * x
  const variance =
    (n / (n - 2)) *
    sum(
      rows.map((r, i) => {
        const leverage = w[i] * (1 / sw - (x * (r.block - x)) / xx)
        return (leverage * (rate(r) - intercept - slope * r.block)) ** 2
      }),
    )
  return { intercept, variance }
}
export function estimate(rows: Row[], method: Method, width = 60): Estimate {
  const sample = (rs: Row[]) => sum(rs.map((r) => r.total))
  const groups = [0, 1].map((g) => rows.filter((r) => r.group === g))
  if (groups.some((g) => !g.length))
    throw Error('비교할 두 집단이 모두 필요합니다.')
  if (method === 'survey') {
    const [a, b] = groups.map(
      (rs) => (100 * sum(rs.map((r) => r.events))) / sample(rs),
    )
    return { effect: b - a, se: null, units: rows.length, sample: sample(rows) }
  }
  if (method === 'trial') {
    const blocks = new Map<number, number[][]>()
    for (const r of rows) {
      const pair = blocks.get(r.block) ?? [[], []]
      pair[r.group].push(rate(r))
      blocks.set(r.block, pair)
    }
    if (blocks.size < 2) throw Error('독립된 층이 두 개 이상 필요합니다.')
    const effects = Array.from(blocks.values(), ([a, b]) => {
      if (!a.length || !b.length)
        throw Error('각 층 안에 실험군과 대조군이 모두 있어야 합니다.')
      return mean(b) - mean(a)
    })
    const effect = mean(effects),
      n = effects.length
    return {
      effect,
      se: Math.sqrt(sum(effects.map((x) => (x - effect) ** 2)) / (n * (n - 1))),
      units: n,
      sample: sample(rows),
    }
  }
  if (!Number.isSafeInteger(width) || width < 11 || width > 3650)
    throw Error('대역폭은 11~3650일 정수로 지정하세요.')
  if (
    new Set(rows.map((r) => r.block)).size !== rows.length ||
    rows.some((r) => Number(r.block >= 0) !== r.group)
  )
    throw Error('거리별로 한 행씩 입력하세요. 음수는 0, 경계 이상은 1입니다.')
  const window = rows.filter((r) => Math.abs(r.block) < width)
  const [a, b] = [0, 1].map((g) =>
    side(
      window.filter((r) => r.group === g),
      width,
    ),
  )
  return {
    effect: b.intercept - a.intercept,
    se: Math.sqrt(a.variance + b.variance),
    units: window.length,
    sample: sample(window),
  }
}
