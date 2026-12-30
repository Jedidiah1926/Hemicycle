// Candidate inventory, not a claim that every literal is a regression parameter.
// Run from any directory. TSV columns: file, line, enclosing function, number, expression.
import ts from 'typescript'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const paths=execFileSync('git',['ls-files','frontend/src','frontend/screens','js'],{encoding:'utf8'}).split('\n')
const generated=new Set(paths.filter(p=>p.endsWith('.jsx')).map(p=>p.replace('frontend/screens','js').replace('.jsx','.js')))
for(const file of paths){
  if(!/\.[jt]sx?$/.test(file)||generated.has(file)||/\.test\.|\/vendor\/|\.min\.|\/game-ui.js|\/election-core.js/.test(file)) continue
  const tree=ts.createSourceFile(file,readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true)
  function walk(node,scope){
    if(ts.isFunctionLike(node)) scope=node.name?.getText(tree) || node.parent?.name?.getText(tree) || scope
    if(ts.isNumericLiteral(node)){
      const line=tree.getLineAndCharacterOfPosition(node.getStart(tree)).line+1
      const expr=node.parent.getText(tree).replace(/\s+/g,' ').slice(0,130)
      console.log([file,line,scope,node.text,expr].join('\t'))
    }
    ts.forEachChild(node,child=>walk(child,scope))
  }
  walk(tree,'-')
}
