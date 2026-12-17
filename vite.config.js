import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' permite publicar no GitHub Pages (harleyqnnx.github.io/neveris)
export default defineConfig({
  plugins: [react()],
  base: './',
})
