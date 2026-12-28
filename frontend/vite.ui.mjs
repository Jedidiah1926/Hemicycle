export default {
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: '../js',
    emptyOutDir: false,
    copyPublicDir: false,
    lib: {
      entry: 'src/game-ui.ts',
      name: 'HemiGameUI',
      formats: ['iife'],
      fileName: () => 'game-ui.js',
    },
  },
}
