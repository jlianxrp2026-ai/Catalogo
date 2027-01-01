import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { tiendaParaGoogle } from './src/data/tienda.js'

// Dirección pública (en Vercel es el dominio propio cuando exista): las fotos al compartir la necesitan completa
const SITIO = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || 'catalogo-neon-two.vercel.app'}`

// https://vite.dev/config/
// Tres páginas: el catálogo (/), la convocatoria de revendedoras (/revendedoras) y el listado de pedidos del negocio (/pedidos/)
export default defineConfig({
  plugins: [react(), { name: 'sitio', transformIndexHtml: (html) => html.replaceAll('%SITIO%', SITIO).replace('%TIENDA%', () => JSON.stringify(tiendaParaGoogle(SITIO))) }],
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        revendedoras: resolve(import.meta.dirname, 'revendedoras/index.html'),
        pedidos: resolve(import.meta.dirname, 'pedidos/index.html'),
      },
    },
  },
})
