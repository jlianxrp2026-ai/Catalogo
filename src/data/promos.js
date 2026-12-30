// ============================================================
// PROMOCIONES — edita aquí precios, textos y fechas de las ofertas.
// Se muestran en la pantalla de entrada, en la sección "Ofertas" y en el catálogo,
// y el descuento se aplica solo en el carrito (cálculo en src/lib/catalog.js).
// `from` / `until`: primer y último día (AAAA-MM-DD, hora de Guatemala). Sin fechas = siempre.
// Fuera de sus fechas, cada promo aparece y desaparece sola.
// ============================================================
const DECANT = 'DECANTS 10ML'
const ORIGINAL = 'Botella Completa (Original)'
const ENERO = { from: '2027-01-01', until: '2027-01-31', temporada: true }

const vigente = (p, now) =>
  (!p.from || now >= new Date(`${p.from}T00:00:00-06:00`)) && (!p.until || now <= new Date(`${p.until}T23:59:59-06:00`))

// ---------- Combos: `bundle.qty` productos de `bundle.size` por `price` ----------
const COMBOS = [
  {
    id: 'cuarteto-enero',
    tag: 'Solo enero',
    title: '4 Decants 10 ML',
    price: 110,
    regular: 140,
    detail: 'Descubre tu aroma 2027: elige 4 decants cualesquiera del catálogo.',
    bundle: { size: DECANT, qty: 4 },
    ...ENERO,
  },
  {
    id: 'trio-decants',
    tag: 'Más vendida',
    title: '3 Decants 10 ML',
    price: 90,
    regular: 105,
    detail: 'Elige 3 decants cualesquiera del catálogo y pruébalos antes de comprar la botella.',
    bundle: { size: DECANT, qty: 3 },
  },
  {
    id: 'duo-50',
    tag: 'Combo',
    title: '2 Perfumes 60 ML',
    price: 250,
    regular: 270,
    detail: 'Dos fragancias de 60 ML en versión genérica. Elige cualquier perfume del catálogo: árabe, diseñador o nicho.',
    bundle: { size: '60 ML (Genérico)', qty: 2 },
  },
  {
    id: 'duo-100',
    tag: 'Ahorro',
    title: '2 Perfumes 100 ML',
    price: 340,
    regular: 370,
    detail: 'Dos fragancias de 100 ML en versión genérica, cualquiera del catálogo. Para ti y para regalar.',
    bundle: { size: '100 ML (Genérico)', qty: 2 },
  },
]
export const combos = (now = new Date()) => COMBOS.filter((p) => vigente(p, now))

// ---------- Descuento en botellas originales ----------
// Al llevar `minQty` o más, se descuenta `percent`% SOLO sobre las botellas originales del carrito.
const DESCUENTOS_ORIGINALES = [
  {
    id: 'navidad-originales',
    tag: '🎄 Navidad',
    title: 'Promo Navideña',
    size: ORIGINAL,
    minQty: 2,
    percent: 15,
    until: '2026-12-31',
    banner: {
      image: '/images/promos/promo-navidena.webp',
      alt: 'Promo Navideña: lleva 2 y obtén precio especial. Combina Lattafa, Armaf, Afnan, Rasasi y más. Pide el tuyo al 3115-8711. Válido del 1 al 31 de diciembre o hasta agotar existencias.',
    },
  },
  {
    id: 'duo-original-enero',
    tag: 'Solo enero',
    title: 'Dúo Original',
    size: ORIGINAL,
    minQty: 2,
    percent: 10,
    ...ENERO,
  },
]
export const descuentoOriginales = (now = new Date()) => DESCUENTOS_ORIGINALES.find((p) => vigente(p, now)) || null

// ---------- Decant de regalo con cada botella original ----------
// No se junta con el descuento de originales: con 1 botella va el decant; con 2 o más, el descuento.
const REGALO = {
  id: 'regalo-enero',
  tag: 'Solo enero',
  title: 'Año nuevo, aroma nuevo',
  size: ORIGINAL,
  giftSize: DECANT,
  detail: 'Compra una botella original y elige 1 decant de 10 ML gratis.',
  ...ENERO,
}
export const regaloOriginal = (now = new Date()) => (vigente(REGALO, now) ? REGALO : null)

// Mostrar la pantalla de promociones al entrar (una vez por sesión del navegador)
export const SHOW_PROMO_INTRO = true

// Fondo navideño de la portada: se muestra hasta `until` y luego se quita solo
export const XMAS_THEME = { until: '2026-12-31' }
export const isXmasThemeActive = (now = new Date()) => vigente(XMAS_THEME, now)
