export default {
  build: {
    outDir: '../js',
    emptyOutDir: false,
    copyPublicDir: false,
    minify: false,
    lib: {
      entry: 'src/content/index.ts',
      name: 'HemiContent',
      // 화면에서는 전역 HemiContent, 앱(electron/mod-items.js)에서는 require
      formats: ['umd'],
      fileName: () => 'content-core.js',
    },
  },
}
