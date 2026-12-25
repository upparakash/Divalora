import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
const apiProxy = {
  '/api': {
    target: 'http://localhost:4001',
    changeOrigin: true,
  },
  '/sitemap.xml': {
    target: 'http://localhost:4001',
    changeOrigin: true,
    rewrite: () => '/api/sitemap.xml',
  },
  '/robots.txt': {
    target: 'http://localhost:4001',
    changeOrigin: true,
    rewrite: () => '/api/robots.txt',
  },
}

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: apiProxy,
    // The API, its uploads and import tooling aren't part of the website bundle;
    // watching them only adds churn (and crashed the watcher on Windows).
    watch: { ignored: ['**/server/**', '**/product-import/**', '**/dist/**', '**/backups/**'] },
  },
  preview: {
    proxy: apiProxy,
  },
})
