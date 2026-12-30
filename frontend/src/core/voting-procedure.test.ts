import { expect, test } from 'vitest'
import { procedures, votingPerception } from './voting-procedure'

test.each(procedures)(
  '%s changes perception only with a missing check',
  (method) => {
    const input = { [method]: true }
    const report = votingPerception(input)
    expect(report.score).toBe(10)
    expect(votingPerception({ ...input, [method + 'Check']: true }).score).toBe(
      0,
    )
    expect(votingPerception({ [method + 'Check']: true }).score).toBe(0)
    input[method] = false
    expect(report.settings[method]).toBe(true)
  },
)
test('legacy saves and all combinations of verification steps', () => {
  expect(votingPerception().score).toBe(0)
  for (let n = 0; n < 256; n++) {
    const methods = procedures.flatMap((k, i) => [
      [k, !!(n & (1 << i))],
      [k + 'Check', !!(n & (16 << i))],
    ])
    const { settings, score } = votingPerception(Object.fromEntries(methods))
    expect(score).toBe(
      procedures.filter((k) => settings[k] && !settings[`${k}Check`]).length *
        10,
    )
  }
})
