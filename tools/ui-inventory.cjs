// Source-level review aid. Counts assignments, not screens or React coverage.
const { readFileSync, readdirSync } = require('node:fs')
const { join } = require('node:path')
const root = join(__dirname, '..')
const rows = []
const surfaceCalls = []
const parsers = []
function visit(dir) {
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) visit(path)
    else if (entry.name.endsWith('.tsx')) {
      if (/from ['"]html-react-parser['"]/.test(readFileSync(join(root, path), 'utf8'))) parsers.push(path)
    } else if (entry.name.endsWith('.js') && !['game-ui.js', 'election-core.js'].includes(entry.name)) {
      const src = readFileSync(join(root, path), 'utf8')
      const count = (src.match(/\.innerHTML\s*\+?=(?!=)/g) || []).length
      const calls = (src.match(/\bHemiGameUI\.surface\s*\(/g) || []).length
      if (calls) surfaceCalls.push({ path, count: calls })
      if (count) rows.push({ path, count })
    }
  }
}
visit('js')
for (const { path, count } of rows.sort((a, b) => b.count - a.count)) console.log(count, path)
console.log(rows.length, 'files,', rows.reduce((n, row) => n + row.count, 0), 'innerHTML assignments')

visit('frontend/src')
console.log('Runtime HTML parsers:', parsers.join(', ') || 'none')
for (const {path,count} of surfaceCalls.sort((a,b)=>b.count-a.count)) console.log(count, path)
console.log(surfaceCalls.length, 'files,', surfaceCalls.reduce((sum,r)=>sum+r.count,0), 'surface calls')
