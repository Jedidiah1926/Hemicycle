export default {
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: '../js',
    emptyOutDir: false,
    copyPublicDir: false,
    lib: {
      entry: 'src/save-ui.tsx',
      name: 'HemiSaveUI',
      formats: ['iife'],
      fileName: () => 'save-ui.js',
    },
  },
}
