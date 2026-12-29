import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  esbuild: {

    jsx: 'automatic'
  },
  resolve: {
    alias: {
      '@': '/src'
    }
  },
  test: {
    include: [
      'Test/*/*.ts',
      'Test/*/*.tsx'
    ]
  }
})
