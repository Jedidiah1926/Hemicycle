export default {
  build: {
    outDir: '../js',
    emptyOutDir: false,
    copyPublicDir: false,
    minify: false,
    lib: {
      entry: 'src/content/index.ts',
      name: 'HemiContent',
      formats: ['iife'],
      fileName: () => 'content-core.js',
    },
  },
}
