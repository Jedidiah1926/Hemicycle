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
