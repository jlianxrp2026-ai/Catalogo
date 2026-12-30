import { combos, descuentoOriginales, regaloOriginal } from '../data/promos.js'

// % que se suma al pagar contra entrega
export const CARGO_CONTRA_ENTREGA = 5

export const isQuote = (price) => typeof price !== 'number'
export const formatQ = (n) => `Q${n.toLocaleString('es-GT')}`
export const priceLabel = (price) => (isQuote(price) ? 'Cotizar' : formatQ(price))

// Nombre corto de la presentación, solo para mostrar: en el celular la tarjeta es angosta
export const CORTOS = { 'DECANTS 10ML': 'Decant 10 ML', '60 ML (Genérico)': '60 ML genérico', '100 ML (Genérico)': '100 ML genérico', 'Botella Completa (Original)': 'Botella original', 'Relleno (Genérico)': 'Relleno genérico' }

export const genderLabel = (p) => p.subcategory || 'Unisex'
export const brandLabel = (p) => p.brand || p.category

const ORIGINAL = 'Botella Completa (Original)'
const unitsOf = (cart, size) => cart.reduce((s, i) => s + (i.variant === size ? i.quantity : 0), 0)
const sum = (list) => list.reduce((a, b) => a + b, 0)

// Descuento en originales: cuántas botellas hay y si ya aplica
function originalStatus(cart, promo) {
  const items = cart.filter((i) => i.variant === ORIGINAL)
  const units = unitsOf(cart, ORIGINAL)
  const qualifies = Boolean(promo) && units >= promo.minQty
  const priced = sum(items.map((i) => (isQuote(i.price) ? 0 : i.price * i.quantity)))
  return {
    promo, units, qualifies,
    missing: promo ? Math.max(0, promo.minQty - units) : 0,
    saving: qualifies ? Math.round(priced * promo.percent / 100) : 0,
    hasQuoted: items.some((i) => isQuote(i.price)),
  }
}

// La mejor mezcla de combos para el cliente. `prices`: precio de cada unidad, de mayor a menor.
function bestCombos(prices, promos) {
  if (!promos.length) return { saving: 0, applied: [] }
  const [promo, ...rest] = promos
  const { qty } = promo.bundle
  let best = null
  for (let times = Math.floor(prices.length / qty); times >= 0; times--) {
    const saving = sum(prices.slice(0, times * qty)) - promo.price * times
    if (times && saving <= 0) continue
    const other = bestCombos(prices.slice(times * qty), rest)
    const total = saving + other.saving
    if (!best || total > best.saving) best = { saving: total, applied: [...(times ? [{ id: promo.id, title: promo.title, times, saving }] : []), ...other.applied] }
  }
  return best
}

// Calcula subtotal, descuentos de las promos vigentes y total (también lo usa el servidor: api/pedido-web.js)
export function computeTotals(cart, now = new Date()) {
  const subtotal = sum(cart.map((i) => (isQuote(i.price) ? 0 : i.price * i.quantity)))
  const hasQuote = cart.some((i) => isQuote(i.price))
  const count = sum(cart.map((i) => i.quantity))
  const original = originalStatus(cart, descuentoOriginales(now))
  const applied = []

  const pricesOf = (size) => cart
    .filter((i) => i.variant === size && !isQuote(i.price))
    .flatMap((i) => Array(i.quantity).fill(i.price))
    .sort((a, b) => b - a)

  // Regalo: un decant por botella original (los de menor precio); esos decants ya no cuentan para combos
  const regalo = regaloOriginal(now)
  const gifts = regalo && !original.qualifies ? original.units : 0
  const free = gifts ? pricesOf(regalo.giftSize).slice(-gifts) : []
  if (free.length) applied.push({ id: regalo.id, title: `${regalo.title}: decant de regalo`, times: free.length, saving: sum(free) })

  const promos = combos(now)
  for (const size of new Set(promos.map((p) => p.bundle.size))) {
    const prices = pricesOf(size)
    const usable = size === regalo?.giftSize ? prices.slice(0, prices.length - free.length) : prices
    applied.push(...bestCombos(usable, promos.filter((p) => p.bundle.size === size)).applied)
  }
  if (original.saving > 0) {
    applied.push({ id: original.promo.id, title: `${original.promo.title} · ${original.promo.percent}% en originales`, times: 1, saving: original.saving })
  }
  const discount = sum(applied.map((a) => a.saving))
  return { subtotal, discount, total: subtotal - discount, applied, hasQuote, count, original, giftsPending: gifts - free.length }
}

// Sugerencia de lo que falta para la siguiente promo
export function nextPromoHint(cart, now = new Date()) {
  const totals = computeTotals(cart, now)
  const { original } = totals
  if (totals.giftsPending > 0) return `Agrega ${totals.giftsPending} decant${totals.giftsPending > 1 ? 's' : ''} de 10 ML: va${totals.giftsPending > 1 ? 'n' : ''} de regalo con tu botella original`
  if (original.promo && original.units > 0 && original.missing > 0) {
    const s = original.missing > 1 ? 's' : ''
    return `Agrega ${original.missing} botella${s} original${s && 'es'} más y activa ${original.promo.title}: ${original.promo.percent}% de descuento en tus originales${regaloOriginal(now) ? ', en vez del decant de regalo' : ''}`
  }
  for (const { bundle } of combos(now)) {
    const item = cart.find((i) => i.variant === bundle.size && !isQuote(i.price))
    if (!item) continue
    for (let more = 1; more < bundle.qty; more++) {
      const next = computeTotals([...cart, { ...item, quantity: more }], now)
      if (next.discount > totals.discount) return `Agrega ${more} más de ${bundle.size} y ahorra ${formatQ(next.discount)} con las promos`
    }
  }
  return null
}

// Tarjetas de las promos vigentes para la portada (la que tiene banner propio se muestra aparte)
export function promoCards(now = new Date()) {
  const regalo = regaloOriginal(now)
  const duo = descuentoOriginales(now)
  return [
    regalo && { ...regalo, priceText: 'Decant gratis', cta: 'Elegir mi botella' },
    duo && !duo.banner && { ...duo, priceText: `-${duo.percent}%`, detail: `Lleva ${duo.minQty} o más botellas originales y ahorra ${duo.percent}% en ellas. Con ${duo.minQty} botellas se aplica este descuento en lugar del decant de regalo.`, cta: 'Elegir mis botellas' },
    ...combos(now).map((p) => ({ ...p, size: p.bundle.size, priceText: formatQ(p.price), regularText: p.regular > p.price ? formatQ(p.regular) : null, cta: 'Armar combo' })),
  ].filter(Boolean)
}

// Promos vigentes para el catálogo, con el avance de cada una según el carrito.
// `size`: presentación que muestran las tarjetas al elegirla.
export function catalogPromos(cart, now = new Date()) {
  const { applied, original, giftsPending } = computeTotals(cart, now)
  const falta = (units, qty) => `Llevas ${units}, te falta${qty - units > 1 ? 'n' : ''} ${qty - units}`
  return promoCards(now).concat(original.promo?.banner ? [{ ...original.promo, priceText: `-${original.promo.percent}%`, detail: `${original.promo.percent}% de descuento en botellas originales al llevar ${original.promo.minQty} o más.` }] : [])
    .map((p) => {
      const on = applied.find((a) => a.id === p.id)
      const base = { ...p, price: p.priceText, regular: p.regularText, featured: !p.bundle }
      if (p.giftSize) {
        // Primero se elige la botella; ya con ella en el carrito, el decant de regalo
        const state = on ? { filled: 2, done: true, label: `¡Activada! ${on.times > 1 ? `${on.times} decants` : 'Decant'} de regalo` }
          : giftsPending ? { filled: 1, done: false, label: 'Ahora elige tu decant gratis' }
          : original.qualifies ? { filled: 0, done: false, label: `Ya llevas el ${original.promo.percent}% en originales` }
          : { filled: 0, done: false, label: 'Elige tu botella original' }
        return { ...base, ...state, qty: 2, size: giftsPending || on ? p.giftSize : p.size }
      }
      if (!p.bundle) {
        return { ...base, qty: p.minQty, filled: Math.min(original.units, p.minQty), done: original.qualifies,
          label: original.qualifies ? (original.saving ? `¡Activada! Ahorras ${formatQ(original.saving)}` : '¡Activada! Se aplica al cotizar') : original.units ? falta(original.units, p.minQty) : 'Toca para elegir' }
      }
      const { qty } = p.bundle
      const units = unitsOf(cart, p.size)
      return { ...base, qty, done: Boolean(on), filled: on ? qty : units < qty ? units : 0,
        label: on ? `¡Activada${on.times > 1 ? ` ×${on.times}` : ''}!` : units >= qty ? 'Ya llevas un combo mejor' : units ? falta(units, qty) : 'Toca para elegir' }
    })
    .sort((a, b) => Number(b.featured) - Number(a.featured))
}
