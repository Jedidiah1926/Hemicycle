export default {
  build: {
    outDir: '../js',
    emptyOutDir: false,
    copyPublicDir: false,
    lib: {
      entry: 'src/cartography/index.ts',
      name: 'HemiCartography',
      formats: ['iife'],
      fileName: () => 'map-engine.js',
    },
  },
}
