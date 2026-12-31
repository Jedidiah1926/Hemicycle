// 게임 · 모드 버전 비교. 모드 제작자가 "1.0"처럼 줄여 쓰는 경우가 많아 빠진 자리는 0으로 본다.
export type Version = { nums: [number, number, number]; pre: string[] }

const VERSION =
  /^v?(\d{1,9})(?:\.(\d{1,9}))?(?:\.(\d{1,9}))?(?:-([0-9a-z.-]+))?$/i

export function parseVersion(text: unknown): Version | null {
  const m = VERSION.exec(String(text ?? '').trim())
  return m
    ? {
        nums: [+m[1], +(m[2] ?? 0), +(m[3] ?? 0)],
        pre: m[4] ? m[4].split('.') : [],
      }
    : null
}

export function compareVersions(a: Version, b: Version): number {
  for (let i = 0; i < 3; i++)
    if (a.nums[i] !== b.nums[i]) return a.nums[i] - b.nums[i]
  // 사전 출시(-rc.1)는 같은 번호의 정식판보다 앞선다
  if (!a.pre.length || !b.pre.length) return b.pre.length - a.pre.length
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    const x = a.pre[i],
      y = b.pre[i]
    if (x === undefined) return -1
    if (y === undefined) return 1
    if (x === y) continue
    const nx = /^\d+$/.test(x),
      ny = /^\d+$/.test(y)
    if (nx && ny) return Number(x) - Number(y)
    if (nx !== ny) return nx ? -1 : 1
    return x < y ? -1 : 1
  }
  return 0
}

type Test = (v: Version) => boolean

function comparator(text: string): Test | null {
  const m = /^(>=|<=|>|<|=)?(.+)$/.exec(text)
  const v = m && parseVersion(m[2])
  if (!m || !v) return null
  switch (m[1]) {
    case '>=':
      return (x) => compareVersions(x, v) >= 0
    case '<=':
      return (x) => compareVersions(x, v) <= 0
    case '>':
      return (x) => compareVersions(x, v) > 0
    case '<':
      return (x) => compareVersions(x, v) < 0
    case '=':
      return (x) => compareVersions(x, v) === 0
  }
  // 부호가 없으면 적은 자리까지만 견준다: "1.2"는 1.2.0 · 1.2.9에 맞고 1.3.0에는 맞지 않는다
  if (v.pre.length) return (x) => compareVersions(x, v) === 0
  const places = m[2].split('.').length
  return (x) => v.nums.slice(0, places).every((n, i) => x.nums[i] === n)
}

/** ">=0.73 <2 || 3.1" 꼴. 형식이 틀리면 null. 빈 글자와 "*"는 모든 버전. */
export function parseRange(text: unknown): Test | null {
  const source = String(text ?? '').trim()
  if (!source || source === '*') return () => true
  const groups: Test[][] = []
  for (const part of source.split('||')) {
    const tokens = part
      .trim()
      .replace(/(>=|<=|>|<|=)\s+/g, '$1')
      .split(/\s+/)
    const tests = tokens.map(comparator)
    if (tests.some((t) => !t)) return null
    groups.push(tests as Test[])
  }
  return (v) => groups.some((tests) => tests.every((t) => t(v)))
}
