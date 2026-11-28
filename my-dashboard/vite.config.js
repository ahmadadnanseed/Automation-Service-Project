import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: {
    allowedHosts: ['cornhusk-dab-jiffy.ngrok-free.dev'],
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
      // Product photos live under backend/public/uploads and are served by
      // Express there — without this, requests for them (e.g. through the
      // ngrok tunnel, which points at this dev server) fall through to the
      // SPA's index.html instead of reaching the backend.
      '/uploads': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
})