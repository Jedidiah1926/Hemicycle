const { test } = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')
const window = {}
for (const file of ['roadmap-data', 'release'])
  vm.runInNewContext(
    fs.readFileSync(require.resolve('../js/' + file + '.js'), 'utf8'),
    { window },
  )
const rows = window.roadmapData
test('development timeline has consecutive numeric versions and dated entries', () => {
  let minor = 0,
    patch = 0
  for (const row of rows) {
    if (row.id.endsWith('.0')) {
      minor++
      patch = 0
    } else patch++
    assert.equal(row.id, [0, minor, patch].join('.'))
    assert.ok(row.lines.length && row.title && row.era && row.original)
    assert.match(row.date, /^\d{4}\.\d\d\.\d\d/)
  }
  assert.equal(minor, 66)
  assert.equal(rows.length - minor, 61)
  assert.equal(rows.at(-1).id, window.HemiRelease.development)
})
test('source builds are distinct from numbered updates and scenarios share a timeline', () => {
  const row = rows.find((e) => e.build === '1.7.8-obt.12')
  assert.equal(row.id, '0.55.11')
  assert.match(row.original, /업데이트 11/)
  const originals = rows.flatMap((e) =>
    [e.original, ...(e.aliases || [])].map((a) => a.split(' · ')[0]),
  )
  for (const v of [
    '0.3.0',
    '0.3.1',
    '0.3.2',
    '1.5.M',
    '1.5.A',
    '1.5.P',
    '1.5.S',
  ])
    assert.equal(originals.filter((x) => x === v).length, 1)
  assert.ok(!originals.includes('2.0.0'))
})
