// The coefficient register: every number that can change a result, with its evidence grade.
//   node frontend/audit-coefficients.mjs            rewrite docs/evidence/coefficients.csv and COEFFICIENTS.md
//   node frontend/audit-coefficients.mjs --check    fail when the committed register is out of date
// Grades come from tools/empirical/grades.json. What no rule covers is U: nobody has recorded a basis.
import ts from 'typescript'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const plan = JSON.parse(readFileSync('tools/empirical/grades.json', 'utf8'))
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'frontend/src', 'frontend/screens', 'js'], { encoding: 'utf8' }).split('\n').filter((f) => f && existsSync(f)).sort()
const match = (rule, x) => Object.entries(rule.when).every(([k, v]) => new RegExp(v, 'u').test(x[k] ?? ''))
const first = (rules, x) => rules.find((r) => match(r, x))

// Calls whose numbers format, schedule or address things rather than set an outcome.
const housekeeping = /(^|\.)(toFixed|toPrecision|slice|substring|substr|padStart|padEnd|splice|at|charCodeAt|charAt|repeat|setTimeout|setInterval|requestAnimationFrame|r1|r2|round1|round2|toString|parseInt|indexOf|i18n|L|fill|arc|lineTo|moveTo|rotate|translate|scale|fillRect|hash|imul|stringify)$/
const views = /^(render|draw|paint|view|show|open|close|css|style|icon|chart|svg|panel|tab|label|format|fmt|bar|legend|tooltip|scroll|resize|bind|on[A-Z]|set[A-Z]?UI|export|html|body|list|restore|load|save|migrate|clean|sanitize|valid|normalize|parse)/i
const textNumbers = /(?<![\w.#-])-?(?:\d+\.\d+|\.\d+|\d+)(?![\w.%-])/g

function name(node, tree) {
  for (let n = node.parent; n; n = n.parent) {
    if (ts.isPropertyAssignment(n) || ts.isVariableDeclaration(n) || ts.isParameter(n) || ts.isPropertyDeclaration(n)) return n.name.getText(tree)
    if (ts.isBinaryExpression(n) && n.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && n.operatorToken.kind <= ts.SyntaxKind.LastAssignment) return n.left.getText(tree)
    if (ts.isReturnStatement(n) || ts.isArrowFunction(n)) return 'return'
    if (ts.isStatement(n)) return ts.isIfStatement(n) ? 'condition' : 'argument'
  }
  return '-'
}
/** Why a literal is not a coefficient, or '' when it is one. */
function skip(node, value, tree, file, scope) {
  const p = node.parent
  for (let n = p; n; n = n.parent) {
    if (ts.isJsxElement(n) || ts.isJsxAttribute(n) || ts.isJsxSelfClosingElement(n) || ts.isJsxExpression(n)) return 'display'
    if (ts.isTypeNode(n) || ts.isEnumDeclaration(n)) return 'structure'
    if (ts.isCallExpression(n) && housekeeping.test(n.expression.getText(tree)) && n.arguments.some((a) => a.pos <= node.pos && a.end >= node.end && (a === node || /^-?\d/.test(a.getText(tree))))) return 'display'
  }
  if (!file.includes('/core/') && views.test(scope)) return 'display'
  if (ts.isElementAccessExpression(p) && p.argumentExpression === node) return 'structure'
  if (ts.isPropertyAssignment(p) && p.name === node) return 'structure'
  if (/\.length\b/.test(p.getText(tree)) && ts.isBinaryExpression(p)) return 'structure'
  if ([0, 1].includes(value)) return 'structure'
  if (value === 100 && !(ts.isPropertyAssignment(p))) return 'structure' // percent conversion and the top of a 0-100 scale
  return ''
}
const rows = [], other = {}, seen = new Map()
for (const file of files) {
  const area = plan.files.find((f) => new RegExp(f.file).test(file))
  if (!area || /\.test\.|testing\.ts|fixtures\.ts/.test(file)) continue
  const tree = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, /x$/.test(file) ? ts.ScriptKind.TSX : undefined)
  const strings = plan.stringTables.includes(file)
  const add = (node, value, scope, text) => {
    const call = (() => { for (let n = node.parent; n && !ts.isStatement(n); n = n.parent) if (ts.isCallExpression(n) && /^(evidence|design)$/.test(n.expression.getText(tree))) return n; return null })()
    const near = (call ?? (ts.isNumericLiteral(node) && ts.isPrefixUnaryExpression(node.parent) ? node.parent.parent : node.parent)).getText(tree).replace(/\s+/g, ' ')
    const variable = text ? text.key : name(node, tree).replace(/\s+/g, ' ')
    const x = { file, scope, variable, expression: (text ? text.part : near).trim().slice(0, 140), value: String(value), source: near }
    const base = [file.replace(/^frontend\/(src|screens)\//, '').replace(/^core\//, '').replace(/\.[jt]sx?$/, '').replaceAll('/', '.'), scope, variable].join(':').replace(/\s+/g, '').slice(0, 110)
    const n = (seen.get(base) ?? 0) + 1; seen.set(base, n)
    const g = first(plan.grades, x) ?? { grade: area.grade ?? 'U', reason: area.reason ?? plan.unknown, source: area.source ?? '' }
    const ref = call && /^evidence/.test(near) ? near.match(/'([\w-]+)'\s*\)$/)?.[1] ?? '' : ''
    rows.push({
      id: `${base}#${n}`, area: first(plan.areas, x)?.area ?? area.area, file, line: tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1, function: scope, variable, expression: x.expression,
      unit: first(plan.units, x)?.unit ?? plan.defaultUnit, value: x.value, grade: g.grade, source: (ref ? `${g.source}#${ref}` : g.source) ?? '', applies: g.applies ?? area.applies ?? plan.applies, result: g.result ?? '', reason: g.reason ?? '',
    })
  }
  const walk = (node, scope) => {
    if (ts.isFunctionLike(node)) scope = node.name?.getText(tree) || node.parent?.name?.getText(tree) || scope
    else if (ts.isVariableDeclaration(node) && scope === '-' && node.initializer && !ts.isFunctionLike(node.initializer)) scope = node.name.getText(tree).slice(0, 40)
    if (ts.isNumericLiteral(node)) {
      const sign = ts.isPrefixUnaryExpression(node.parent) && node.parent.operator === ts.SyntaxKind.MinusToken ? -1 : 1
      const value = sign * Number(node.text.replaceAll('_', '')), why = skip(node, Math.abs(value), tree, file, scope)
      if (why) other[why] = (other[why] ?? 0) + 1; else add(node, value, scope)
    } else if (strings && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))) {
      // Era and technology tables write their coefficients inside text: "rail.manuf 0.4, literacy -0.2"
      for (const line of node.text.split('\n')) for (const m of line.matchAll(textNumbers)) {
        const before = line.slice(0, m.index), part = (before.match(/[^,;|]*$/)?.[0] ?? '') + m[0]
        add(node, Number(m[0]), scope, { key: part.replace(m[0], '').trim().slice(0, 40) || scope, part })
      }
    }
    ts.forEachChild(node, (child) => walk(child, scope))
  }
  walk(tree, '-')
}
const columns = ['id', 'area', 'file', 'line', 'function', 'variable', 'expression', 'unit', 'value', 'grade', 'source', 'applies', 'result', 'reason']
// Long repeated notes live once in the legend. Lines move with every edit, so the check ignores them.
const notes = [...new Set(rows.flatMap((r) => [r.applies, r.result, r.reason]).filter((t) => t.length > 12))].sort()
const key = new Map(notes.map((t, i) => [t, `N${i + 1}`]))
const cell = (v) => /[",\n]/.test(v) ? `"${String(v).replaceAll('"', '""')}"` : String(v)
const csv = [columns.join(','), ...rows.map((r) => columns.map((c) => cell(key.get(r[c]) ?? r[c])).join(','))].join('\n') + '\n'
const grades = ['A', 'B', 'C', 'D', 'U'], count = (list) => grades.map((g) => list.filter((r) => r.grade === g).length)
const percent = (n, of) => `${(100 * n / of).toFixed(1)}%`
const total = count(rows), areas = [...new Set([...plan.order, ...rows.map((r) => r.area)])].filter((a) => rows.some((r) => r.area === a))
const md = plan.page.intro.join('\n').replace('{display}', (other.display ?? 0).toLocaleString('en')).replace('{structure}', (other.structure ?? 0).toLocaleString('en')) + `

## 증거 수준별 개수와 비율

|수준|뜻|개수|비율|
|---|---|---:|---:|
${grades.map((g, i) => `|${g}|${plan.page.grades[g]}|${total[i].toLocaleString('en')}|${percent(total[i], rows.length)}|`).join('\n')}
|합계||${rows.length.toLocaleString('en')}|100%|

## 영역별

|영역|A|B|C|D|U|합계|
|---|---:|---:|---:|---:|---:|---:|
${areas.map((a) => { const r = rows.filter((x) => x.area === a); return `|${a}|${count(r).join('|')}|${r.length}|` }).join('\n')}

## 근거가 있는 항목 (A · B)

|식별자|값|단위|수준|검증 결과|
|---|---:|---|---|---|
${rows.filter((r) => 'AB'.includes(r.grade) && !r.file.endsWith('state-samples.ts')).map((r) => `|\`${r.id.replaceAll('|', '/')}\`|${r.value}|${r.unit}|${r.grade}|${r.result}|`).join('\n')}

실업률 반응의 중심점과 기울기(\`state-samples.ts\`) ${rows.filter((r) => r.file.endsWith('state-samples.ts')).length}개는 한 모형이 함께 만든 값이라 표에 펼치지 않았다.

## 주석 번호

CSV의 \`applies\`(적용할 수 있는 국가 상태), \`result\`(검증 결과), \`reason\`(미검증 사유) 칸에 적힌 번호의 뜻이다.

|번호|내용|
|---|---|
${notes.map((t) => `|${key.get(t)}|${t.replaceAll('|', '/')}|`).join('\n')}
`
const targets = { 'docs/evidence/coefficients.csv': csv, 'docs/evidence/COEFFICIENTS.md': md }
if (process.argv.includes('--check')) {
  const plain = (t) => t.replace(/^((?:"(?:[^"]|"")*"|[^,\n]*),(?:"(?:[^"]|"")*"|[^,\n]*),[^,\n]*),\d+,/gm, '$1,,')
  for (const [f, t] of Object.entries(targets)) if (!existsSync(f) || plain(readFileSync(f, 'utf8')) !== plain(t)) { console.error(`${f} is out of date. Run: node frontend/audit-coefficients.mjs`); process.exitCode = 1 }
} else for (const [f, t] of Object.entries(targets)) writeFileSync(f, t)
console.log(rows.length, 'coefficients', Object.fromEntries(grades.map((g, i) => [g, total[i]])), 'left out', other)
