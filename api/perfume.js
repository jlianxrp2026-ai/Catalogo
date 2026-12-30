// Público: /perfume/<nombre>-<id> → la misma página del catálogo, con la foto, el nombre y el precio
// que muestran WhatsApp, Facebook y Google al compartir el link (ver "rewrites" en vercel.json).
import { dbConfigured } from './_db.js'
import { allProducts, BASE } from './_catalogo.js'
import { isQuote } from '../src/lib/catalog.js'
import { idFromPath, perfumePath } from '../src/lib/links.js'

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

export async function GET(request) {
  const url = new URL(request.url)
  const id = idFromPath(`/perfume/${url.searchParams.get('slug') || ''}`)
  const productos = dbConfigured() ? await allProducts().catch(() => BASE) : BASE
  const p = productos.find((x) => x.id === id)
  if (!p) return new Response(null, { status: 302, headers: { Location: '/', 'Cache-Control': 'no-store' } })

  const page = await fetch(`${url.origin}/index.html`)
  const html = await page.text()
  if (!page.ok || !html.includes('<!--compartir-->')) return new Response(null, { status: 302, headers: { Location: '/', 'Cache-Control': 'no-store' } })

  const link = url.origin + perfumePath(p)
  const image = url.origin + (p.image ? encodeURI(p.image) : '/logo.jpg')
  const prices = p.options.map((o) => o.price).filter((x) => !isQuote(x))
  const title = `${p.name}${p.brand ? ` de ${p.brand}` : ''} | World Fragance`
  const description = [prices.length && `Desde Q${Math.min(...prices)}. Envíos a toda Guatemala.`, p.description].filter(Boolean).join(' ').slice(0, 200)
  const data = {
    '@context': 'https://schema.org', '@type': 'Product', name: p.name, image, description: p.description || description,
    ...(p.brand && { brand: { '@type': 'Brand', name: p.brand } }),
    ...(prices.length && { offers: { '@type': 'AggregateOffer', priceCurrency: 'GTQ', lowPrice: Math.min(...prices), highPrice: Math.max(...prices), offerCount: prices.length, url: link } }),
  }
  const head = `<title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}" />
    <link rel="canonical" href="${esc(link)}" />
    <meta property="og:type" content="product" />
    <meta property="og:site_name" content="World Fragance" />
    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(description)}" />
    <meta property="og:url" content="${esc(link)}" />
    <meta property="og:image" content="${esc(image)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`
  return new Response(html.replace(/<!--compartir-->[\s\S]*?<!--\/compartir-->/, () => head), {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=3600' },
  })
}
