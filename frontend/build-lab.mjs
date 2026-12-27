import { build } from 'vite'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
const target = process.argv[2] || 'dist'
const result = await build({
  configFile: false,
  build: {
    write: false,
    cssCodeSplit: false,
    rollupOptions: {
      input: 'src/research/standalone.tsx',
      output: { inlineDynamicImports: true, format: 'iife' },
    },
  },
})
const js = result.output.find((x) => x.type === 'chunk').code
const css = result.output.find((x) => x.fileName.endsWith('.css')).source
const head = (await readFile('index.html', 'utf8'))
  .split('<main')[0]
  .replace(
    /<title>.*?<\/title>/,
    '<title>Hemicycle 1.8 · 국가별 정치 효과 검증</title>',
  )
await mkdir(target, { recursive: true })
await writeFile(
  target + '/hemicycle-lab.html',
  head +
    '<style>' +
    css +
    '</style><main id="root"></main><script>' +
    js.replace(/<\/script/gi, '<\\/script') +
    '</script>',
)
