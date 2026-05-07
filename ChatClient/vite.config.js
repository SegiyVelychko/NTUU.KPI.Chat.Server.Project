import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: {
      // Dev only: forwards /chat WebSocket to the backend.
      // In production nginx handles this proxy (see nginx.conf).
      '/chat': {
        target: process.env.VITE_CHAT_SERVER_URL || 'http://localhost:5000',
        ws: true,
        changeOrigin: true,
      }
    }
  }
})
