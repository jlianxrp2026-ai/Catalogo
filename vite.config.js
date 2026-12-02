import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
// Dos páginas: el catálogo (/) y el listado de pedidos del negocio (/pedidos/)
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        pedidos: resolve(import.meta.dirname, 'pedidos/index.html'),
      },
    },
  },
})
