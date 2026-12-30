import {defineConfig} from 'vite'

export default defineConfig({
  base: './',
  esbuild: { jsxImportSource: 'preact', jsx: 'automatic' },
  build: {
    target: 'es2022',
    assetsInlineLimit: 60000,
    chunkSizeWarningLimit: 780,
    cssCodeSplit: false
  },
  server: { host: '127.0.0.1', port: 5182, strictPort: true }
})
