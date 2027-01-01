// 계수 목록(docs/evidence/coefficients.csv)과 등급 규칙(tools/empirical/grades.json)의 형식을 확인한다.
// 목록이 지금 소스와 같은지는 node frontend/audit-coefficients.mjs --check로 따로 본다. 다른 작업이 숫자를 고칠 때마다 이 테스트가 깨지지 않게 여기서는 보지 않는다.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')
test('근거 등급 규칙에는 출처와 남은 한계가, A · B에는 검증 결과도 있다', () => {
  for (const r of JSON.parse(read('tools/empirical/grades.json')).grades) {
    if (/[ABC]/.test(r.grade)) assert.ok(r.source && r.reason, JSON.stringify(r.when))
    if (/[AB]/.test(r.grade)) assert.ok(r.result, JSON.stringify(r.when))
  }
})
test('계수의 식별자는 겹치지 않고 미검증 항목에는 사유가 있다', () => {
  const rows = read('docs/evidence/coefficients.csv').trim().split('\n').slice(1), ids = rows.map((r) => r.match(/^(?:"(?:[^"]|"")*"|[^,]*)/)[0])
  assert.ok(rows.length > 5000)
  assert.equal(new Set(ids).size, ids.length)
  for (const r of rows) if (r.includes(',U,')) assert.match(r, /N\d+$/)
})
