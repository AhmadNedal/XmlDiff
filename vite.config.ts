import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // xmllint-wasm starts its own module worker and loads xmllint.wasm next to it,
  // so it must not be pre-bundled by Vite.
  optimizeDeps: { exclude: ['xmllint-wasm'] },
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
})
