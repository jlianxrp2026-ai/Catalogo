// Público: /perfume/<nombre>-<id> y las páginas por tema (/perfumes-arabes, /decants…; ver "rewrites" en vercel.json).
// Es la misma página del catálogo, con los datos que muestran WhatsApp y Facebook al compartir el link
// y con el texto ya escrito dentro de #root para los buscadores: al cargar, el catálogo lo reemplaza.
import { dbConfigured } from './_db.js'
import { sitemap } from './_sitemap.js'
import { allProducts, BASE } from './_catalogo.js'
import { brandLabel, genderLabel, isQuote, priceLabel } from '../src/lib/catalog.js'
import { idFromPath, perfumePath } from '../src/lib/links.js'
import { conRef, normalizarRef } from '../src/lib/referido.js'
import { enTema, TEMAS, temaFromPath } from '../src/data/temas.js'

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const enlace = (href, texto) => `<a href="${esc(href)}">${esc(texto)}</a>`
const lista = (items) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`
const preciosDe = (p) => p.options.map((o) => o.price).filter((x) => !isQuote(x))
const nombre = (p) => `${p.name}${p.brand ? ` de ${p.brand}` : ''}`
const enlacePerfume = (p) => enlace(perfumePath(p), nombre(p))
const NOTAS = { top: 'Notas de salida', heart: 'Notas de corazón', base: 'Notas de fondo' }

function paginaPerfume(p, productos, sitio) {
  const link = sitio + perfumePath(p)
  const image = sitio + (p.image ? encodeURI(p.image) : '/logo.jpg')
  const prices = preciosDe(p)
  const description = [prices.length && `Desde Q${Math.min(...prices)}. Envíos a toda Guatemala.`, p.description].filter(Boolean).join(' ').slice(0, 200)
  const parecidos = productos.filter((x) => x.id !== p.id && x.category === p.category)
    .sort((a, b) => Number(b.brand === p.brand) - Number(a.brand === p.brand)).slice(0, 8)
  const notas = Object.entries(NOTAS).filter(([k]) => p.notes?.[k]?.length).map(([k, t]) => `<strong>${t}:</strong> ${esc(p.notes[k].join(', '))}`)
  return {
    title: `${nombre(p)} | World Fragance`, description, link, image, type: 'product', card: 'summary_large_image',
    data: {
      '@context': 'https://schema.org', '@type': 'Product', name: p.name, image, description: p.description || description,
      ...(p.brand && { brand: { '@type': 'Brand', name: p.brand } }),
      ...(prices.length && { offers: { '@type': 'AggregateOffer', priceCurrency: 'GTQ', lowPrice: Math.min(...prices), highPrice: Math.max(...prices), offerCount: prices.length, url: link } }),
    },
    body: `<p>${esc(brandLabel(p))} · ${esc(genderLabel(p))}</p>
      <h1>${esc(nombre(p))}</h1>
      ${p.image ? `<img src="${esc(encodeURI(p.image))}" alt="${esc(nombre(p))}" width="280" height="280" />` : ''}
      ${p.description ? `<p>${esc(p.description)}</p>` : ''}
      <h2>Precios</h2>${lista(p.options.map((o) => `${esc(o.size)}: ${esc(priceLabel(o.price))}`))}
      ${notas.length ? `<h2>Notas</h2>${lista(notas)}` : ''}
      <h2>También te puede gustar</h2>${lista(parecidos.map(enlacePerfume))}`,
  }
}

function paginaTema(tema, productos, sitio) {
  const items = productos.filter((p) => enTema(p, tema))
  return {
    title: `${tema.titulo} | World Fragance`, description: tema.texto, link: `${sitio}/${tema.ruta}`, image: `${sitio}/logo.jpg`, type: 'website', card: 'summary',
    body: `<h1>${esc(tema.titulo)}</h1>
      <p>${esc(tema.texto)}</p>
      ${lista(items.map((p) => {
    const prices = tema.size ? p.options.filter((o) => o.size === tema.size && !isQuote(o.price)).map((o) => o.price) : preciosDe(p)
    return enlacePerfume(p) + (prices.length ? ` · ${tema.size ? '' : 'desde '}Q${Math.min(...prices)}` : '')
  }))}`,
  }
}

export async function GET(request) {
  const url = new URL(request.url)
  if (url.searchParams.has('sitemap')) return sitemap(request)
  const inicio = () => new Response(null, { status: 302, headers: { Location: conRef('/', normalizarRef(url.searchParams.get('ref'))), 'Cache-Control': 'no-store' } })
  const productos = dbConfigured() ? await allProducts().catch(() => BASE) : BASE
  const tema = temaFromPath(`/${url.searchParams.get('tema') || ''}`)
  const id = idFromPath(`/perfume/${url.searchParams.get('slug') || ''}`)
  const p = !tema && productos.find((x) => x.id === id)
  if (!tema && !p) return inicio()

  const res = await fetch(`${url.origin}/index.html`)
  const html = await res.text()
  if (!res.ok || !html.includes('<!--compartir-->')) return inicio()

  // La dirección principal es la de la portada, aunque entren por la dirección vieja de Vercel
  const sitio = /rel="canonical" href="(https?:\/\/[^/"]+)/.exec(html)?.[1] || url.origin
  const pag = tema ? paginaTema(tema, productos, sitio) : paginaPerfume(p, productos, sitio)
  const head = `<title>${esc(pag.title)}</title>
    <meta name="description" content="${esc(pag.description)}" />
    <link rel="canonical" href="${esc(pag.link)}" />
    <meta property="og:type" content="${pag.type}" />
    <meta property="og:site_name" content="World Fragance" />
    <meta property="og:title" content="${esc(pag.title)}" />
    <meta property="og:description" content="${esc(pag.description)}" />
    <meta property="og:url" content="${esc(pag.link)}" />
    <meta property="og:image" content="${esc(pag.image)}" />
    <meta name="twitter:card" content="${pag.card}" />${pag.data ? `
    <script type="application/ld+json">${JSON.stringify(pag.data).replace(/</g, '\\u003c')}</script>` : ''}`
  const body = `<div id="root"><main class="previa">
      <p>${enlace('/', 'World Fragance')}</p>
      ${pag.body}
      <nav>${lista(TEMAS.map((t) => enlace(`/${t.ruta}`, t.nombre)))}</nav>
    </main></div>`
  return new Response(html.replace(/<!--compartir-->[\s\S]*?<!--\/compartir-->/, () => head).replace('<div id="root"></div>', () => body), {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=3600' },
  })
}
