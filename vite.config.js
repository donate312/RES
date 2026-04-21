import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: '/static/projects/resume-editor-suite/',
  plugins: [react()],
  server: { port: 5173 }
})
