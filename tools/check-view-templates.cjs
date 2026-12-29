// Run after installing frontend dependencies. Static HTML documents, JSX and
// SVG assets are not runtime HTML templates. Inspect inline scripts as well.
const ts = require('../frontend/node_modules/typescript')
const fs = require('node:fs')
const path = require('node:path')
process.chdir(path.join(__dirname, '..'))
const errors = []
const html =
  /<\/?(?:a|article|aside|blockquote|br|button|canvas|cite|code|datalist|details|dialog|div|em|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|i|img|input|kbd|label|legend|li|main|nav|ol|option|optgroup|output|p|pre|section|select|small|span|strong|style|summary|table|tbody|td|textarea|th|thead|time|tr|ul)(?=[\s/>]|$)/i
function inspect(file, source) {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true)
  function visit(node) {
    // These two serializers produce downloadable reports and vector files.
    if (
      ts.isFunctionDeclaration(node) &&
      ((['js/features/annals.js', 'frontend/screens/features/annals.jsx'].includes(file) && node.name?.text === 'html') ||
        (file === 'js/game/canvas-export.js' &&
          node.name?.text === 'buildStatsForeignObjectSvg'))
    )
      return
    let reason
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === 'nodes' &&
      node.expression.expression.getText(sf) === 'HemiGameUI'
    ) reason = 'structured screen nodes'
    const literal =
      ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)
    if (literal && html.test(node.text)) reason = 'HTML literal'
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      /\.(innerHTML|outerHTML)$/.test(node.left.getText(sf))
    )
      reason = 'HTML assignment'
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ['insertAdjacentHTML', 'createContextualFragment'].includes(
        node.expression.name.text,
      )
    )
      reason = 'HTML insertion'
    if (reason) {
      const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1
      errors.push(
        file + ':' + line + ' ' + reason + ' ' + node.getText(sf).slice(0, 55),
      )
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
}
for (const dir of ['js', 'frontend/src', 'frontend/screens', 'electron']) {
  for (const rel of fs.readdirSync(dir, { recursive: true })) {
    const file = dir + '/' + rel
    if (
      !/\.[jt]sx?$/.test(file) ||
      /\.test\./.test(file) ||
      ['js/game-ui.js', 'js/election-core.js'].includes(file)
    )
      continue
    inspect(file, fs.readFileSync(file, 'utf8'))
  }
}
for (const file of fs.readdirSync('.').filter((f) => f.endsWith('.html'))) {
  for (const [, code] of fs
    .readFileSync(file, 'utf8')
    .matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))
    if (code.trim()) inspect(file + '.js', code)
}
if (errors.length) {
  console.error(errors.join('\n'))
  process.exitCode = 1
} else console.log('No runtime screen HTML templates found')
