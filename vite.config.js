import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  server: {
    // En desarrollo, Vite reenvía el WebSocket al servidor del juego
    proxy: { '/red': { target: 'ws://localhost:8787', ws: true } },
  },
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
})
