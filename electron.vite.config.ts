import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
// @ts-expect-error Tailwind publishes ESM-only .d.mts types while the Electron toolkit
// config currently type-checks this file with classic Node module resolution.
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  // Native modules must stay in node_modules so electron-builder can rebuild them
  // for Electron's Node ABI instead of Vite copying host-Node binaries into out/.
  main: { build: { rollupOptions: { external: ['keytar', 'ssh2'] } } },
  preload: {},
  renderer: { plugins: [react(), tailwindcss()] }
})
