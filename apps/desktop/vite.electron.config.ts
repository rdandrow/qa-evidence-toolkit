import { defineConfig } from 'vite'

// Builds the Electron side (`electron/`) into dist-electron/, as two bundles with nothing
// left to install beside them: `--mode main` (the main process, an ES module) and
// `--mode preload` (CommonJS in one file, which is all a sandboxed preload script can be).
// The page itself is built by vite.config.ts.
export default defineConfig(({ mode }) => {
  const preload = mode === 'preload'
  return {
    publicDir: false,
    build: {
      ssr: preload ? 'electron/preload.ts' : 'electron/main.ts',
      outDir: 'dist-electron',
      emptyOutDir: !preload,
      // The Node version in Electron 45.
      target: 'node24',
      rollupOptions: {
        external: ['electron'],
        output: preload
          ? { format: 'cjs' as const, entryFileNames: 'preload.cjs' }
          : { format: 'es' as const, entryFileNames: 'main.js' },
      },
    },
    ssr: { noExternal: true as const },
  }
})
