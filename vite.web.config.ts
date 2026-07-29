import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// @ts-expect-error Tailwind publishes ESM-only .d.mts types under classic resolution.
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  root: 'src/renderer',
  plugins: [react(), tailwindcss()],
  server: { host: '127.0.0.1', port: 4173, strictPort: true }
})
