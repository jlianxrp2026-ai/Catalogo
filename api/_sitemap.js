// Público: /sitemap.xml, la lista de páginas para Google (la sirve api/perfume.js: el plan gratuito de Vercel permite 12 funciones y ya están las 12)
import { dbConfigured } from './_db.js'
import { allProducts, BASE } from './_catalogo.js'
import { perfumePath } from '../src/lib/links.js'
import { TEMAS } from '../src/data/temas.js'

export async function sitemap(request) {
  const { origin } = new URL(request.url)
  const productos = dbConfigured() ? await allProducts().catch(() => BASE) : BASE
  const urls = ['/', '/revendedoras', ...TEMAS.map((t) => `/${t.ruta}`), ...productos.map(perfumePath)].map((p) => `<url><loc>${origin}${p}</loc></url>`).join('\n')
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=3600' },
  })
}
