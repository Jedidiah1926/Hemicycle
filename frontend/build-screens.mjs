// Browser entry points remain classic scripts. No bundling or scope isolation:
// other scripts and older saves depend on the same global function names.
import ts from 'typescript'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('.', import.meta.url))
const dir = join(root, 'screens')
for (const file of readdirSync(dir, { recursive: true }).sort()) {
  if (!file.endsWith('.jsx')) continue
  const source = readFileSync(join(dir, file), 'utf8')
  const result = ts.transpileModule(source, {
    fileName: file,
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ESNext,
      module: ts.ModuleKind.None,
      jsx: ts.JsxEmit.React,
      jsxFactory: 'HemiGameUI.jsx',
      jsxFragmentFactory: 'HemiGameUI.Fragment',
      newLine: ts.NewLineKind.LineFeed,
    },
  })
  if (result.diagnostics.length)
    throw Error(
      file + ': ' + result.diagnostics.map((d) => d.messageText).join('\n'),
    )
  const target = join(root, '../js', file.slice(0, -1))
  writeFileSync(
    target,
    '// Generated from frontend/screens/' +
      file +
      ' by npm run build.\n' +
      result.outputText,
  )
}

// shared/*.ts — 화면보다 먼저 읽히는 공용 스크립트(달력 · 설정 · 저장 · 지도 자료). 형식만 지우고 같은 이름의 전역 스크립트로 둔다.
const shared = join(root, 'shared')
for (const file of readdirSync(shared).sort()) {
  if (!file.endsWith('.ts') || file.endsWith('.d.ts')) continue
  const result = ts.transpileModule(readFileSync(join(shared, file), 'utf8'), {
    fileName: file,
    reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None, newLine: ts.NewLineKind.LineFeed, moduleDetection: 'legacy' },
  })
  if (result.diagnostics.length) throw Error(file + ': ' + result.diagnostics.map((d) => d.messageText).join('\n'))
  writeFileSync(
    join(root, '../js', file.slice(0, -2) + 'js'),
    '// Generated from frontend/shared/' + file + ' by npm run build.\n' + result.outputText,
  )
}
