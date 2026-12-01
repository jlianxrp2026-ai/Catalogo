// ============================================================
// PROMOCIONES — edita aquí precios y textos de las ofertas.
// Se muestran en la pantalla de entrada y en la sección "Ofertas".
// `bundle`: cuántos productos de `size` entran en el combo y su precio total.
// Si el carrito cumple el combo, el descuento se aplica automáticamente.
// ============================================================
export const PROMOS = [
  {
    id: 'trio-decants',
    tag: 'Más vendida',
    title: '3 Decants 10 ML',
    price: 90,
    regular: 105,
    detail: 'Elige 3 decants cualesquiera del catálogo y pruébalos antes de comprar la botella.',
    bundle: { size: 'DECANTS 10ML', qty: 3 },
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

// Mostrar la pantalla de promociones al entrar (una vez por sesión del navegador)
export const SHOW_PROMO_INTRO = true

// ============================================================
// PROMO NAVIDEÑA — botellas originales.
// Al llevar `minQty` o más botellas originales, se descuenta `percent`%
// SOLO sobre las botellas originales del carrito (no sobre decants ni genéricos).
// `validUntil`: último día de la promo (AAAA-MM-DD). Después se desactiva sola.
// ============================================================
export const PROMO_ORIGINALES = {
  id: 'navidad-originales',
  title: 'Promo Navideña',
  size: 'Botella Completa (Original)',
  minQty: 2,
  percent: 15,
  validUntil: '2026-12-31',
  image: '/images/promos/promo-navidena.webp',
}

export const isPromoOriginalesActive = (now = new Date()) =>
  now <= new Date(`${PROMO_ORIGINALES.validUntil}T23:59:59`)

// Fondo navideño de la portada: se muestra hasta `until` (AAAA-MM-DD) y luego se quita solo
export const XMAS_THEME = { until: '2026-12-31' }
export const isXmasThemeActive = (now = new Date()) => now <= new Date(`${XMAS_THEME.until}T23:59:59`)
