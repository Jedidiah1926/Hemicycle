export default {
  build: {
    outDir: '../js',
    emptyOutDir: false,
    copyPublicDir: false,
    minify: false,
    lib: { entry: 'src/runtime.ts', name: 'HemiElection', formats: ['iife'], fileName: () => 'election-core.js' }
  }
}
