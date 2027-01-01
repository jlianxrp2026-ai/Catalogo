import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import './index.css'
import './landing.css'
import './landing-catalog.css'
import './landing-checkout.css'
import './landing-mobile.css'
import './xmas.css'
import { productosBase, useExistencias, useProductos } from './lib/existencias'
import { track } from '@vercel/analytics'
import { Analytics } from '@vercel/analytics/react'
import ProductCard from './components/ProductCard'
import PerfumeModal from './components/PerfumeModal'
import { ResenasSection } from './components/Resenas'
import CartDrawer from './components/CartDrawer'
import PromoIntro from './components/PromoIntro'
import { Bag, Search, SOCIALS } from './components/Icons'
import { BrandMarquee, CollectionsSection, FAQ, Footer, HowToBuy, OffersSection, RevendedorasBand } from './components/Sections'
import { isXmasThemeActive, SHOW_PROMO_INTRO } from './data/promos'
import XmasBackdrop from './components/XmasBackdrop'
import CatalogPromos from './components/CatalogPromos'
import { HERO_CAPS, HERO_ROTATION, HERO_SPRITES, TOP_GENERICOS, TOP_ORIGINALES } from './data/bestsellers'
import SpriteSpinner from './components/SpriteSpinner'
import { catalogPromos, computeTotals, isQuote } from './lib/catalog'
import { idFromPath } from './lib/links'
import { temaFromPath } from './data/temas'
import { prefersReducedMotion, useReveal } from './lib/motion'

const Hero3D = lazy(() => import('./components/Hero3D'))

const GENDERS = ['Todos', 'Damas', 'Caballeros', 'Unisex']
const AROMAS = ['Todos', 'Dulces', 'Cítricos', 'Amaderados', 'Florales', 'Especiados', 'Acuáticos', 'Avainillados']
const SORTS = { destacados: 'Destacados', az: 'Nombre A-Z', za: 'Nombre Z-A', nuevos: 'Nuevos primero' }
const PAGE = 24
// Sectores del catálogo (cada uno se abre por separado)
const SECTORS = ['Árabes', 'Diseñador', 'Nicho', 'Todas']
const SECTOR_TITLES = { 'Árabes': 'Perfumería Árabe', 'Diseñador': 'Diseñador', 'Nicho': 'Nicho', 'Todas': 'Todo el catálogo' }
const ORIGINAL = 'Botella Completa (Original)'
const hasOriginalPrice = (p) => p.options.some((o) => o.size === ORIGINAL && !isQuote(o.price))
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

const resolveTop = (list, productos) => list
  .map(({ name, size }) => ({ product: productos.find((p) => p.name === name), size }))
  .filter((t) => t.product)

function useStoredCart() {
  const [cart, setCart] = useState(() => {
    try { return JSON.parse(localStorage.getItem('wf-cart') || '[]') } catch { return [] }
  })
  useEffect(() => { localStorage.setItem('wf-cart', JSON.stringify(cart)) }, [cart])
  return [cart, setCart]
}

export default function App() {
  // Si entran por el link de un perfume, se abre directo su ficha (sin pantalla de entrada)
  const [linkId, setLinkId] = useState(() => idFromPath(window.location.pathname))
  // Página por tema (/perfumes-arabes…): abre el catálogo ya filtrado
  const [tema, setTema] = useState(() => temaFromPath(window.location.pathname))
  const [showSplash, setShowSplash] = useState(!linkId && !tema)
  const [promoOpen, setPromoOpen] = useState(false)
  // Colección abierta (null = catálogo cerrado; solo se ven las tarjetas de colecciones)
  const [category, setCategory] = useState(tema?.category || null)
  const [gender, setGender] = useState(tema?.gender || 'Todos')
  const [aroma, setAroma] = useState('Todos')
  const [brand, setBrand] = useState('Todas')
  const [sort, setSort] = useState('destacados')
  const [query, setQuery] = useState('')
  const [soloStock, setSoloStock] = useState(false)
  const stock = useExistencias()
  const productosData = useProductos()
  const [limit, setLimit] = useState(PAGE)
  const [cart, setCart] = useStoredCart()
  const [cartOpen, setCartOpen] = useState(false)
  const [selected, setSelected] = useState(null)
  // Promo elegida en el catálogo (null = ninguna): las tarjetas muestran su presentación, y las de originales filtran solo esas
  const [promoId, setPromoId] = useState(null)
  const promo = promoId ? catalogPromos(cart).find((p) => p.id === promoId) : undefined
  const promoSize = promo?.size
  const promoMode = promoSize === ORIGINAL
  const [scrolled, setScrolled] = useState(false)
  const [bump, setBump] = useState(false)
  const catalogRef = useReveal()

  // Splash → luego la entrada de promociones (una vez por sesión)
  useEffect(() => {
    if (idFromPath(window.location.pathname) || temaFromPath(window.location.pathname)) return
    const t = setTimeout(() => {
      setShowSplash(false)
      if (SHOW_PROMO_INTRO && !sessionStorage.getItem('wf-promo-seen')) setPromoOpen(true)
    }, 2200)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    document.body.classList.toggle('modal-open', Boolean(selected || cartOpen || promoOpen || category))
  }, [selected, cartOpen, promoOpen, category])

  // El botón "atrás" del celular cierra el catálogo y regresa a la página principal
  useEffect(() => {
    const onPop = () => { setCategory(null); setPromoId(null); setTema(null) }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      setSelected(null); setCartOpen(false); closePromo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => { setLimit(PAGE) }, [category, gender, aroma, brand, query, sort, soloStock])

  useEffect(() => {
    const p = linkId && productosData.find((x) => x.id === linkId)
    if (p) { setSelected(p); setLinkId(null) }
  }, [linkId, productosData])
  // Al cerrar esa ficha, la dirección vuelve a ser la de la página
  useEffect(() => {
    if (!selected && !linkId && idFromPath(window.location.pathname)) window.history.replaceState(null, '', '/')
  }, [selected, linkId])

  // Igual al salir de una página por tema
  useEffect(() => {
    if (!tema && temaFromPath(window.location.pathname)) window.history.replaceState(null, '', '/')
  }, [tema])

  // Si un precio o foto cambió en el panel, el carrito guardado se pone al día
  useEffect(() => {
    if (productosData === productosBase) return
    const byId = new Map(productosData.map((p) => [p.id, p]))
    setCart((prev) => prev.map((i) => {
      const p = byId.get(i.id)
      const option = p?.options.find((o) => o.size === i.variant)
      return option ? { ...i, name: p.name, image: p.image, price: option.price } : i
    }))
  }, [productosData, setCart])

  const closePromo = () => { setPromoOpen(false); sessionStorage.setItem('wf-promo-seen', '1') }

  const counts = useMemo(() => productosData.reduce((m, p) => ({ ...m, [p.category]: (m[p.category] || 0) + 1 }), {}), [productosData])
  const brands = useMemo(() => {
    const c = {}
    productosData.forEach((p) => { if (p.brand) c[p.brand] = (c[p.brand] || 0) + 1 })
    return Object.keys(c).sort((a, b) => c[b] - c[a])
  }, [productosData])
  // La portada 3D está hecha a la medida de las fotos originales: no usa las que se cambian en el panel
  const heroItems = useMemo(() => HERO_ROTATION
    .map((n) => productosBase.find((p) => p.name === n && p.image))
    .filter(Boolean), [])
  const [heroFront, setHeroFront] = useState(0)
  const [heroHold, setHeroHold] = useState(false)
  const hero3dItems = useMemo(() => heroItems.map((p) => ({ image: p.image, cap: HERO_SPRITES[p.name] ? null : HERO_CAPS[p.name] || null, sprite: HERO_SPRITES[p.name] || null })), [heroItems])
  const [capOpen, setCapOpen] = useState(false)
  const heroHasCap = Boolean(hero3dItems[heroFront]?.cap)
  useEffect(() => { setCapOpen(false) }, [heroFront])
  const heroGo = (dir) => setHeroFront((i) => (i + dir + heroItems.length) % heroItems.length)
  // Pasa al siguiente perfume cada 7 s, salvo mientras el cliente lo está girando
  useEffect(() => {
    if (heroHold || capOpen || heroItems.length < 2) return
    const t = setTimeout(() => setHeroFront((i) => (i + 1) % heroItems.length), 7000)
    return () => clearTimeout(t)
  }, [heroFront, heroHold, capOpen, heroItems.length])
  const topGenericos = useMemo(() => resolveTop(TOP_GENERICOS, productosData), [productosData])
  const topOriginales = useMemo(() => resolveTop(TOP_ORIGINALES, productosData), [productosData])

  const filtered = useMemo(() => {
    const q = norm(query.trim())
    const list = productosData.filter((p) => {
      if (promoMode && !p.options.some((o) => o.size === ORIGINAL)) return false
      if (soloStock && !stock.has(p.name)) return false
      if (category && category !== 'Todas' && p.category !== category) return false
      if (gender === 'Unisex' && p.subcategory) return false
      if (gender !== 'Todos' && gender !== 'Unisex' && p.subcategory && p.subcategory !== gender) return false
      if (aroma !== 'Todos' && !p.aromaFamilies?.includes(aroma)) return false
      if (brand !== 'Todas' && p.brand !== brand) return false
      if (q) {
        const hay = norm(`${p.name} ${p.brand || ''} ${(p.accords || []).join(' ')} ${Object.values(p.notes || {}).flat().join(' ')}`)
        if (!q.split(/\s+/).every((w) => hay.includes(w))) return false
      }
      return true
    })
    if (sort === 'az') list.sort((a, b) => a.name.localeCompare(b.name))
    if (sort === 'za') list.sort((a, b) => b.name.localeCompare(a.name))
    if (sort === 'nuevos') list.sort((a, b) => b.id - a.id)
    if (sort === 'destacados') list.sort((a, b) => Number(stock.has(b.name)) - Number(stock.has(a.name)) || Number(Boolean(b.image)) - Number(Boolean(a.image)))
    // en la promo, primero las botellas originales que ya tienen precio
    if (promoMode) list.sort((a, b) => Number(hasOriginalPrice(b)) - Number(hasOriginalPrice(a)))
    return list
  }, [category, gender, aroma, brand, query, sort, promoMode, soloStock, stock, productosData])

  const inSector = useMemo(() => productosData.filter((p) => !category || category === 'Todas' || p.category === category), [category, productosData])
  const sectorCount = inSector.length
  const sectorBrands = useMemo(() => {
    const c = {}
    inSector.forEach((p) => { if (p.brand) c[p.brand] = (c[p.brand] || 0) + 1 })
    return Object.keys(c).sort((a, b) => c[b] - c[a])
  }, [inSector])

  const resetFilters = () => { setGender('Todos'); setAroma('Todos'); setBrand('Todas'); setQuery(''); setSoloStock(false); setTema(null) }
  const scrollToId = (id) => document.getElementById(id)?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  const goCatalog = () => scrollToId('colecciones')
  // Catálogo en pantalla aparte: la página principal queda intacta detrás (misma posición al volver)
  const catalogViewRef = useRef(null)
  const pickCollection = (c, promo = null) => {
    if (!category) window.history.pushState({ catalog: true }, '', '#catalogo')
    resetFilters()
    setPromoId(promo)
    setCategory(c)
    requestAnimationFrame(() => catalogViewRef.current?.scrollTo({ top: 0 }))
  }
  const closeSector = () => {
    if (window.history.state?.catalog) window.history.back() // dispara popstate → cierra
    else setCategory(null)
    resetFilters()
    setPromoId(null)
  }

  const addToCart = (product, option) => {
    setCart((prev) => {
      const found = prev.find((i) => i.id === product.id && i.variant === option.size)
      if (found) return prev.map((i) => (i === found ? { ...i, quantity: i.quantity + 1 } : i))
      return [...prev, { id: product.id, name: product.name, brand: product.brand, image: product.image, category: product.category, variant: option.size, price: option.price, quantity: 1 }]
    })
    setBump(true); setTimeout(() => setBump(false), 450)
    try { track('AddToCart', { name: product.name, size: option.size }) } catch { /* local */ }
  }
  const setQty = (item, qty) => setCart((prev) => (qty <= 0
    ? prev.filter((i) => !(i.id === item.id && i.variant === item.variant))
    : prev.map((i) => (i.id === item.id && i.variant === item.variant ? { ...i, quantity: qty } : i))))
  const removeItem = (item) => setQty(item, 0)

  const shopPromo = (promo) => {
    closePromo()
    // abre todo el catálogo con la presentación de esa promo ya elegida
    pickCollection('Todas', promo.id)
    try { track('PromoClick', { promo: promo.id }) } catch { /* local */ }
  }

  const handleSearchBlur = () => {
    if (query.trim().length > 2) { try { track('Search', { query: query.trim() }) } catch { /* local */ } }
  }

  const { count } = computeTotals(cart)
  const xmasOn = isXmasThemeActive()

  return (
    <div className={`app-container ${xmasOn ? 'xmas' : ''}`}>
      <div className={`splash-screen ${showSplash ? 'active' : 'hidden'}`} onClick={() => setShowSplash(false)}>
        <div className="splash-logo-wrapper">
          {/* Logo 3D: entra girando, flota y le pasa un brillo metálico */}
          <div className="splash-logo3d">
            <div className="splash-logo3d-spin">
              {/* Monograma WF en metal: capas de grosor + cara plateada + brillo (nítido a cualquier tamaño) */}
              <div className="splash-logo3d-mark" role="img" aria-label="World Fragance">
                <span className="wf-shadow" aria-hidden="true" />
                {[8, 7, 6, 5, 4, 3, 2, 1].map((z) => <span key={z} className="wf-depth" style={{ '--z': z }} aria-hidden="true" />)}
                <span className="wf-face" aria-hidden="true" />
                <span className="splash-logo3d-shine" aria-hidden="true" />
              </div>
              <span className="splash-logo3d-by">By mia shoes</span>
            </div>
          </div>
          <h1 className="splash-title">World Fragance</h1>
          <p className="splash-subtitle">Lujo que se lleva en la piel</p>
        </div>
      </div>

      <PromoIntro open={promoOpen && !showSplash} onClose={closePromo} onShopPromo={shopPromo} />

      <header className={`nav ${scrolled ? 'is-scrolled' : ''}`}>
        <a href="#inicio" className="nav-brand" onClick={resetFilters}>
          <img src="/logo.jpg" alt="" />
          <span><strong>World Fragance</strong><small>World of MIA</small></span>
        </a>
        <nav className="nav-links">
          <a href="#mas-vendidos">Más vendidos</a>
          <a href="#ofertas">Ofertas</a>
          <a href="#colecciones">Colecciones</a>
          <a href="#resenas">Reseñas</a>
          <a href="#como-comprar">Cómo comprar</a>
          <a href="/revendedoras">Revendedoras</a>
        </nav>
        <div className="nav-actions">
          {SOCIALS.map(({ name, href, Icon }) => (
            <a key={name} className="icon-btn hide-sm" href={href} target="_blank" rel="noopener noreferrer" aria-label={name}><Icon /></a>
          ))}
          <button className={`icon-btn cart-btn ${bump ? 'bump' : ''}`} onClick={() => setCartOpen(true)} aria-label={`Abrir carrito (${count})`}>
            <Bag />
            {count > 0 && <span className="cart-count">{count}</span>}
          </button>
        </div>
      </header>

      <main>
        <section id="inicio" className={`hero ${xmasOn ? 'is-xmas' : ''}`}>
          {xmasOn && <XmasBackdrop />}
          <div className="hero-copy">
            <span className="eyebrow">Perfumería árabe · diseñador · nicho</span>
            <h1 className="hero-headline">El arte de<br /><em>oler inolvidable</em></h1>
            <p className="hero-lead">{productosData.length}+ fragancias con su pirámide olfativa completa. Pruébalas en decant, llévalas en 60 o 100 ML, o cotiza la botella original.</p>
            <div className="hero-ctas">
              <button className="btn btn-solid" onClick={goCatalog}>Comprar ahora</button>
              <a className="btn btn-ghost" href="#ofertas">Ver ofertas</a>
            </div>
            <dl className="hero-stats">
              <div><dt>{counts['Árabes']}</dt><dd>Árabes</dd></div>
              <div><dt>{counts['Diseñador']}</dt><dd>Diseñador</dd></div>
              <div><dt>{brands.length}</dt><dd>Marcas</dd></div>
            </dl>
          </div>
          <div className={`hero-visual ${heroHold ? 'is-grabbing' : ''}`}>
            <div className="hero-halo" key={`halo-${heroFront}`} aria-hidden="true" />
            {/* la librería 3D solo se carga si hay frascos 3D en la portada (los videos no la necesitan) */}
            {hero3dItems.some((it) => !it.sprite) && (
              <Suspense fallback={<div className="hero-fallback" />}>
                <Hero3D items={hero3dItems} index={heroFront} onInteract={setHeroHold} capOpen={capOpen} onToggleCap={() => setCapOpen((o) => !o)} />
              </Suspense>
            )}
            {hero3dItems[heroFront]?.sprite && (
              <SpriteSpinner key={heroFront} src={hero3dItems[heroFront].sprite.src} meta={hero3dItems[heroFront].sprite.meta}
                mode={hero3dItems[heroFront].sprite.mode} onInteract={setHeroHold} />
            )}
            <span className="hero-drag-hint" aria-hidden="true">{heroHasCap ? '↻ Arrastra para girar · toca para destapar' : '↻ Arrastra para girar'}</span>
            {heroHasCap && (
              <button className={`hero-cap-btn ${capOpen ? 'on' : ''}`} onClick={() => setCapOpen((o) => !o)}>
                {capOpen ? 'Tapar' : 'Destapar'}
              </button>
            )}
            {heroItems.length > 1 && (
              <>
                <button className="hero-arrow prev" onClick={() => heroGo(-1)} aria-label="Perfume anterior">‹</button>
                <button className="hero-arrow next" onClick={() => heroGo(1)} aria-label="Perfume siguiente">›</button>
                <div className="hero-dots" role="tablist" aria-label="Perfumes destacados">
                  {heroItems.map((p, i) => (
                    <button key={p.id} role="tab" aria-selected={i === heroFront} aria-label={p.name} className={i === heroFront ? 'on' : ''} onClick={() => setHeroFront(i)} />
                  ))}
                </div>
              </>
            )}
            {heroItems[heroFront] && (
              <button key={heroItems[heroFront].id} className="hero-caption" onClick={() => setSelected(heroItems[heroFront])}>
                <span>{heroItems[heroFront].brand || heroItems[heroFront].category}</span>
                <strong>{heroItems[heroFront].name}</strong>
                <em>Ver notas →</em>
              </button>
            )}
          </div>
          <a href="#mas-vendidos" className="scroll-cue" aria-label="Bajar"><span /></a>
        </section>

        <section className="section" id="mas-vendidos">
          <header className="section-head">
            <span className="eyebrow">Más vendidos · Perfumería genérica</span>
            <h2 className="section-title">Lo que prefieren nuestros clientes</h2>
          </header>
          <div className="top-grid">
            {topGenericos.map(({ product, size }, i) => (
              <ProductCard key={product.id} product={product} rank={i + 1} defaultSize={size} onAdd={addToCart} onOpen={setSelected} />
            ))}
          </div>
          <p className="rail-hint">Desliza para ver más →</p>

          <header className="section-head section-head-sub">
            <span className="eyebrow">Más vendidos · Perfumes originales</span>
            <h3 className="section-title section-title-sm">Botellas originales favoritas</h3>
          </header>
          <div className="top-grid">
            {topOriginales.map(({ product, size }, i) => (
              <ProductCard key={product.id} product={product} rank={i + 1} defaultSize={size} onAdd={addToCart} onOpen={setSelected} />
            ))}
          </div>
          <p className="rail-hint">Desliza para ver más →</p>
        </section>

        <OffersSection onShop={shopPromo} />

        <BrandMarquee brands={brands.slice(0, 18)} />

        <CollectionsSection counts={counts} onPick={pickCollection} />

        {category && (
        <div className="catalog-view" ref={catalogViewRef} role="dialog" aria-modal="true" aria-label={SECTOR_TITLES[category]}>
          <div className="catalog-bar">
            <button className="btn btn-ghost catalog-back" onClick={closeSector}>← Volver</button>
            <span className="catalog-bar-brand"><img src="/logo.jpg" alt="" /> World Fragance</span>
            <button className={`icon-btn cart-btn ${bump ? 'bump' : ''}`} onClick={() => setCartOpen(true)} aria-label={`Abrir carrito (${count})`}>
              <Bag />
              {count > 0 && <span className="cart-count">{count}</span>}
            </button>
          </div>
        <section id="catalogo" className="section catalog sector-catalog" ref={catalogRef} key={category}>
          <header className="sector-head">
            <div>
              <span className="eyebrow">{promoMode ? `${promo.title} · ${filtered.length} originales` : `Catálogo · ${tema ? filtered.length : sectorCount} fragancias`}</span>
              <h2 className="section-title">{promoMode ? 'Botellas originales' : tema ? tema.titulo : SECTOR_TITLES[category] || category}</h2>
              {tema && !promoMode && <p className="sector-text">{tema.texto}</p>}
            </div>
          </header>
          <CatalogPromos cart={cart} activeId={promoId} onSelect={setPromoId} onOpenCart={() => setCartOpen(true)} />
          <div className="sector-tabs" role="tablist" aria-label="Cambiar de colección">
            {SECTORS.map((s) => (
              <button key={s} role="tab" aria-selected={category === s} className={`sector-tab ${category === s ? 'on' : ''}`} onClick={() => pickCollection(s, promoId)}>
                {SECTOR_TITLES[s]}
              </button>
            ))}
          </div>

          <div className="toolbar">
            <div className="search">
              <Search />
              <input
                type="search"
                placeholder={`Buscar en ${SECTOR_TITLES[category] || 'el catálogo'} (nombre, marca o nota)…`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onBlur={handleSearchBlur}
                aria-label="Buscar perfumes"
              />
              {query && <button className="search-x" onClick={() => setQuery('')} aria-label="Limpiar">✕</button>}
            </div>
            <div className="selects">
              <select value={brand} onChange={(e) => setBrand(e.target.value)} aria-label="Marca">
                <option value="Todas">Todas las marcas</option>
                {sectorBrands.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
              <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Ordenar">
                {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          </div>

          <div className="chips-row" role="group" aria-label="Género">
            {stock.size > 0 && <button className={`chip ${soloStock ? 'on' : ''}`} aria-pressed={soloStock} onClick={() => setSoloStock((v) => !v)}>En existencia</button>}
            {GENDERS.map((g) => <button key={g} className={`chip ${gender === g ? 'on' : ''}`} onClick={() => { setGender(g); if (tema?.gender) setTema(null) }}>{g}</button>)}
          </div>
          <div className="chips-row" role="group" aria-label="Familia olfativa">
            {AROMAS.map((a) => <button key={a} className={`chip chip-sm ${aroma === a ? 'on' : ''}`} onClick={() => setAroma(a)}>{a === 'Todos' ? 'Todas las familias' : a}</button>)}
          </div>

          <p className="results-count" id="resultados">{filtered.length} {filtered.length === 1 ? 'fragancia' : 'fragancias'} · toca una para ver sus notas</p>

          {filtered.length === 0 ? (
            <div className="empty">
              <p>{query ? `No encontramos “${query}”.` : 'No hay fragancias con esos filtros.'}</p>
              <button className="btn btn-ghost" onClick={resetFilters}>Quitar filtros</button>
            </div>
          ) : (
            <>
              <div className="grid">
                {filtered.slice(0, limit).map((p, i) => (
                  <ProductCard key={`${p.id}-${promoId}-${promoSize}`} product={p} onAdd={addToCart} onOpen={setSelected} style={{ '--i': i % 4 }} defaultSize={promoSize || tema?.size} />
                ))}
              </div>
              {limit < filtered.length && (
                <div className="load-more">
                  <button className="btn btn-ghost" onClick={() => setLimit((l) => l + PAGE)}>
                    Cargar más ({filtered.length - limit} restantes)
                  </button>
                </div>
              )}
            </>
          )}
          <div className="sector-foot">
            <button className="btn btn-ghost" onClick={closeSector}>← Volver a la página principal</button>
          </div>
        </section>
        </div>
        )}

        <ResenasSection onOpen={setSelected} />
        <HowToBuy />
        <RevendedorasBand />
        <FAQ />
      </main>

      <Footer />

      <button className={`fab-cart ${count > 0 ? 'show' : ''} ${bump ? 'bump' : ''}`} onClick={() => setCartOpen(true)} aria-label="Ver carrito">
        <Bag /> <span>{count}</span>
      </button>

      {selected && <PerfumeModal key={selected.id} product={productosData.find((p) => p.id === selected.id) || selected} onClose={() => setSelected(null)} onAdd={addToCart} defaultSize={category ? promoSize || tema?.size : undefined} />}
      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} cart={cart} setQty={setQty} remove={removeItem} clear={() => setCart([])} />

      <Analytics />
    </div>
  )
}
