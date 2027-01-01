// 세계 제작 엔진. 화면과 Worker가 같은 글을 쓰도록 함수 하나로 감싼다 (Electron의 file://에서도 작동한다)
const wrap = {
  name: 'hemi-forge-wrap',
  enforce: 'post',
  generateBundle(_, bundle) {
    for (const f of Object.values(bundle)) if (f.type === 'chunk') f.code = '// Generated from frontend/src/core/worldforge — do not edit.\nvar hemiForgeSource = function () {\n' + f.code + '\nreturn HemiForgeLib;\n};\nvar HemiForge = hemiForgeSource();\n'
  },
}
export default {
  plugins: [wrap],
  build: {
    outDir: '../js',
    emptyOutDir: false,
    copyPublicDir: false,
    minify: false,
    lib: { entry: 'src/core/worldforge/worker.ts', name: 'HemiForgeLib', formats: ['iife'], fileName: () => 'world-forge.js' },
  },
}
